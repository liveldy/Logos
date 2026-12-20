import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FileText,
  Highlighter,
  Image as ImageIcon,
  Loader2,
  PenTool,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, loadFeatureModelRoutesPrefs, loadModelLibraryPrefs, saveDataUrlToDevice, saveTextToDevice } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import {
  createLHWId,
  LHWDocument,
  LHWPaper,
  LHWPoint,
  LHWStroke,
  LHWTool,
  parseHandwritingDoc,
  renderLHWPageToDataURL,
  serializeHandwritingDoc,
  strokePointsToSvgPath,
} from '../utils/handwritingDocModel';
import { getDefaultProfileFromList } from '../utils/modelLibrary';
import { useDialog } from './DialogContext';

interface Props {
  title: string;
  content: string;
  ownerKey?: string;
  onChangeContent: (nextJson: string) => void;
  onConvertToMarkdown?: (mdTitle: string, markdown: string) => Promise<boolean | void> | boolean | void;
}

const INK_COLORS = [
  { hex: '#0f172a', label: '墨黑' },
  { hex: '#1d4ed8', label: '钴蓝' },
  { hex: '#dc2626', label: '朱红' },
  { hex: '#059669', label: '翠绿' },
  { hex: '#475569', label: '石板灰' },
] as const;

const WIDTH_PRESETS = [
  { label: '细', val: 2.5 },
  { label: '中', val: 4.5 },
  { label: '粗', val: 8 },
] as const;

function pointNearStroke(x: number, y: number, stroke: LHWStroke, radius: number): boolean {
  const r2 = radius * radius;
  for (const [sx, sy] of stroke.points) {
    const dx = sx - x;
    const dy = sy - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}

export const HandwritingDocEditor: React.FC<Props> = ({
  title,
  content,
  ownerKey = 'guest',
  onChangeContent,
  onConvertToMarkdown,
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const [lhw, setLhw] = useState<LHWDocument>(() => parseHandwritingDoc(content, title));
  const [pageIdx, setPageIdx] = useState(0);
  const [tool, setTool] = useState<LHWTool | 'eraser'>('pen');
  const [color, setColor] = useState('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(4.5);
  const [zoom, setZoom] = useState(1);
  const [converting, setConverting] = useState(false);

  const [activeStroke, setActiveStroke] = useState<LHWStroke | null>(null);
  const activeStrokeRef = useRef<LHWStroke | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const undoStackRef = useRef<Record<string, LHWStroke[][]>>({});
  const redoStackRef = useRef<Record<string, LHWStroke[][]>>({});
  const svgRef = useRef<SVGSVGElement>(null);
  const lastEmittedRef = useRef<string>(content);

  // Sync when switching to another .lhw document externally
  useEffect(() => {
    if (content === lastEmittedRef.current) return;
    lastEmittedRef.current = content;
    const parsed = parseHandwritingDoc(content, title);
    setLhw(parsed);
    setPageIdx(0);
  }, [content, title]);

  const commitDoc = useCallback(
    (updater: (prev: LHWDocument) => LHWDocument) => {
      setLhw((prev) => {
        const next = updater(prev);
        const serialized = serializeHandwritingDoc(next);
        lastEmittedRef.current = serialized;
        onChangeContent(serialized);
        return next;
      });
    },
    [onChangeContent],
  );

  const safeIdx = Math.max(0, Math.min(lhw.pages.length - 1, pageIdx));
  const currentPage = lhw.pages[safeIdx] || lhw.pages[0];

  const getLogicalPoint = (e: React.PointerEvent<SVGSVGElement> | PointerEvent): LHWPoint => {
    const svg = svgRef.current;
    if (!svg) return [0, 0, 0.5];
    const rect = svg.getBoundingClientRect();
    const scaleX = lhw.page.width / Math.max(1, rect.width);
    const scaleY = lhw.page.height / Math.max(1, rect.height);
    const x = Math.max(0, Math.min(lhw.page.width, (e.clientX - rect.left) * scaleX));
    const y = Math.max(0, Math.min(lhw.page.height, (e.clientY - rect.top) * scaleY));
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(pressure * 100) / 100];
  };

  const pushUndo = (pageId: string, strokesSnap: LHWStroke[]) => {
    const stack = undoStackRef.current[pageId] || [];
    undoStackRef.current[pageId] = [...stack.slice(-39), strokesSnap];
    redoStackRef.current[pageId] = [];
  };

  const handleEraseAt = (x: number, y: number) => {
    const hitIdx = currentPage.strokes.findIndex((s) => pointNearStroke(x, y, s, Math.max(14, s.width * 2)));
    if (hitIdx < 0) return;
    pushUndo(currentPage.id, currentPage.strokes);
    commitDoc((prev) => ({
      ...prev,
      pages: prev.pages.map((p, idx) =>
        idx === safeIdx ? { ...p, strokes: p.strokes.filter((_, i) => i !== hitIdx) } : p,
      ),
    }));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    activePointerRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const pt = getLogicalPoint(e);
    if (tool === 'eraser') {
      handleEraseAt(pt[0], pt[1]);
      return;
    }
    const isHi = tool === 'highlighter';
    const nextStroke: LHWStroke = {
      id: createLHWId('s'),
      tool,
      color,
      width: isHi ? strokeWidth * 3.2 : strokeWidth,
      opacity: isHi ? 0.28 : 1,
      points: [pt],
    };
    activeStrokeRef.current = nextStroke;
    setActiveStroke(nextStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.preventDefault();
    if (tool === 'eraser') {
      const pt = getLogicalPoint(e);
      handleEraseAt(pt[0], pt[1]);
      return;
    }
    if (!activeStrokeRef.current) return;
    const native = e.nativeEvent as PointerEvent;
    const coalesced = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const added = coalesced.length > 0 ? coalesced.map((ce) => getLogicalPoint(ce)) : [getLogicalPoint(e)];
    const updated: LHWStroke = {
      ...activeStrokeRef.current,
      points: [...activeStrokeRef.current.points, ...added],
    };
    activeStrokeRef.current = updated;
    setActiveStroke(updated);
  };

  const finishStroke = useCallback(
    (pointerId?: number) => {
      if (pointerId !== undefined && activePointerRef.current !== pointerId) return;
      activePointerRef.current = null;
      const done = activeStrokeRef.current;
      activeStrokeRef.current = null;
      setActiveStroke(null);
      if (done && done.points.length > 0) {
        pushUndo(currentPage.id, currentPage.strokes);
        commitDoc((prev) => ({
          ...prev,
          pages: prev.pages.map((p, idx) =>
            idx === safeIdx ? { ...p, strokes: [...p.strokes, done] } : p,
          ),
        }));
      }
    },
    [commitDoc, currentPage, safeIdx],
  );

  useEffect(() => {
    const onUp = () => finishStroke();
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [finishStroke]);

  const handleUndo = () => {
    const stack = undoStackRef.current[currentPage.id] || [];
    if (!stack.length) return;
    const prevStrokes = stack[stack.length - 1];
    undoStackRef.current[currentPage.id] = stack.slice(0, -1);
    redoStackRef.current[currentPage.id] = [...(redoStackRef.current[currentPage.id] || []), currentPage.strokes];
    commitDoc((prev) => ({
      ...prev,
      pages: prev.pages.map((p, idx) => (idx === safeIdx ? { ...p, strokes: prevStrokes } : p)),
    }));
  };

  const handleRedo = () => {
    const stack = redoStackRef.current[currentPage.id] || [];
    if (!stack.length) return;
    const nextStrokes = stack[stack.length - 1];
    redoStackRef.current[currentPage.id] = stack.slice(0, -1);
    undoStackRef.current[currentPage.id] = [...(undoStackRef.current[currentPage.id] || []), currentPage.strokes];
    commitDoc((prev) => ({
      ...prev,
      pages: prev.pages.map((p, idx) => (idx === safeIdx ? { ...p, strokes: nextStrokes } : p)),
    }));
  };

  const handleClearPage = async () => {
    if (!currentPage.strokes.length) return;
    const ok = await dialog.confirm({
      title: tx('清空当前页', 'Clear Page'),
      message: tx('确定清空当前手写页的全部笔迹吗？清空后仍可通过撤销恢复。', 'Clear all strokes on this page?'),
      danger: true,
    });
    if (!ok) return;
    pushUndo(currentPage.id, currentPage.strokes);
    commitDoc((prev) => ({
      ...prev,
      pages: prev.pages.map((p, idx) => (idx === safeIdx ? { ...p, strokes: [] } : p)),
    }));
  };

  const handleAddPage = () => {
    const newPageId = createLHWId('p');
    commitDoc((prev) => ({
      ...prev,
      pages: [...prev.pages, { id: newPageId, strokes: [] }],
    }));
    setPageIdx(lhw.pages.length);
  };

  const handleDeletePage = async () => {
    if (lhw.pages.length <= 1) {
      dialog.toast(tx('至少保留 1 页', 'Keep at least 1 page'), 'warn');
      return;
    }
    const ok = await dialog.confirm({
      title: tx('删除当前页', 'Delete Page'),
      message: tx(`确定删除第 ${safeIdx + 1} 页吗？`, `Delete page ${safeIdx + 1}?`),
      danger: true,
    });
    if (!ok) return;
    commitDoc((prev) => ({
      ...prev,
      pages: prev.pages.filter((_, idx) => idx !== safeIdx),
    }));
    setPageIdx(Math.max(0, safeIdx - 1));
  };

  const handleExportPagePNG = async () => {
    const dataUrl = renderLHWPageToDataURL(currentPage, lhw.page.width, lhw.page.height, lhw.page.paper, {
      includePaperPattern: true,
      scale: 2,
    });
    if (!dataUrl) return;
    const res = await saveDataUrlToDevice(dataUrl, `${lhw.title || title}_第${safeIdx + 1}页.png`);
    if (!res.cancelled) {
      dialog.toast(
        res.savedPath ? tx(`已保存至：${res.savedPath}`, `Saved to: ${res.savedPath}`) : tx('已导出 PNG', 'Exported PNG'),
        'success',
      );
    }
  };

  const handleExportLHW = async () => {
    const res = await saveTextToDevice(
      serializeHandwritingDoc(lhw),
      `${lhw.title || title}.lhw`,
      'application/vnd.logos.handwriting+json;charset=utf-8',
    );
    if (!res.cancelled) {
      dialog.toast(
        res.savedPath ? tx(`已保存至：${res.savedPath}`, `Saved to: ${res.savedPath}`) : tx('已导出 .lhw 文件', 'Exported .lhw'),
        'success',
      );
    }
  };

  const handleConvertToMarkdown = async () => {
    if (IS_PORTABLE_EDITION) {
      dialog.toast(tx('离线版暂不支持云端手写转 Markdown', 'Offline edition does not support cloud handwriting conversion'), 'warn');
      return;
    }
    const nonEmptyPages = lhw.pages
      .map((p, idx) => ({ page: p, num: idx + 1 }))
      .filter((x) => x.page.strokes.length > 0);
    if (nonEmptyPages.length === 0) {
      dialog.toast(tx('当前文档没有任何笔迹', 'No strokes to convert'), 'warn');
      return;
    }
    setConverting(true);
    try {
      const uid = ownerKey === 'guest' ? '' : ownerKey;
      const routes = loadFeatureModelRoutesPrefs(null, uid);
      const libs = loadModelLibraryPrefs(null, uid);
      const visionRoute = routes.diagram_vision || routes.assistant;
      const pickedProf =
        (visionRoute?.profile_id ? libs.find((x) => x.id === visionRoute.profile_id) : undefined) ||
        getDefaultProfileFromList(libs);

      const pageMds: string[] = [];
      for (const { page, num } of nonEmptyPages) {
        const pngUrl = renderLHWPageToDataURL(page, lhw.page.width, lhw.page.height, lhw.page.paper, {
          includePaperPattern: false,
          scale: 1.75,
        });
        const res = await api.recognizeHandwriting(pngUrl, 'document', {
          profile_id: visionRoute?.profile_id || pickedProf?.id,
          model: visionRoute?.model || pickedProf?.model,
          provider: pickedProf?.provider,
          base_url: pickedProf?.base_url,
          api_key: pickedProf?.api_key && !pickedProf.api_key.includes('****') ? pickedProf.api_key : undefined,
          context_hint: `手写文档 .lhw 第 ${num}/${lhw.pages.length} 页`,
        });
        const md = (res.markdown || res.text || '').trim();
        if (md) {
          pageMds.push(nonEmptyPages.length > 1 ? `<!-- Page ${num} -->\n\n${md}` : md);
        }
      }
      if (pageMds.length === 0) {
        dialog.toast(tx('未识别到有效文字或公式内容', 'No recognizable content found'), 'warn');
        return;
      }
      const cleanTitle = (lhw.title || title).replace(/\.lhw$/i, '').trim() || '手写文档';
      const fullMd = `# ${cleanTitle}\n\n${pageMds.join('\n\n---\n\n')}\n`;
      if (onConvertToMarkdown) {
        await onConvertToMarkdown(`${cleanTitle}`, fullMd);
        dialog.toast(tx('已转换为 Markdown 文档并保存到知识库', 'Converted to Markdown doc'), 'success');
      } else {
        await saveTextToDevice(fullMd, `${cleanTitle}.md`, 'text/markdown;charset=utf-8');
        dialog.toast(tx('已导出转换后的 Markdown 文件', 'Exported Markdown file'), 'success');
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('转换 Markdown 失败', 'Failed to convert to Markdown'), 'error');
    } finally {
      setConverting(false);
    }
  };

  const renderedStrokes = useMemo(() => {
    const all = activeStroke ? [...currentPage.strokes, activeStroke] : currentPage.strokes;
    return all.map((s) => ({
      id: s.id,
      d: strokePointsToSvgPath(s.points, s.width, s.tool === 'highlighter'),
      color: s.color,
      opacity: s.opacity,
    }));
  }, [currentPage.strokes, activeStroke]);

  return (
    <div className="lhw-editor-root" data-ime-ignore="true">
      <div className="lhw-toolbar">
        <div className="lhw-tool-group">
          <button type="button" className={`btn btn-sm ${tool === 'pen' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTool('pen')} title={tx('钢笔', 'Pen')}>
            <PenTool size={13} />
          </button>
          <button type="button" className={`btn btn-sm ${tool === 'highlighter' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTool('highlighter')} title={tx('荧光笔', 'Highlighter')}>
            <Highlighter size={13} />
          </button>
          <button type="button" className={`btn btn-sm ${tool === 'eraser' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTool('eraser')} title={tx('橡皮擦（按笔迹擦除）', 'Stroke Eraser')}>
            <Eraser size={13} />
          </button>
        </div>

        <div className="lhw-color-group">
          {INK_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              className={`lhw-color-dot${color === c.hex ? ' is-active' : ''}`}
              style={{ background: c.hex }}
              title={c.label}
              onClick={() => {
                setColor(c.hex);
                if (tool === 'eraser') setTool('pen');
              }}
            />
          ))}
        </div>

        <div className="lhw-tool-group">
          {WIDTH_PRESETS.map((w) => (
            <button
              key={w.val}
              type="button"
              className={`btn btn-sm ${strokeWidth === w.val ? 'btn-primary' : 'btn-ghost'}`}
              style={{ padding: '0 7px', fontSize: 11.5 }}
              onClick={() => setStrokeWidth(w.val)}
            >
              {w.label}
            </button>
          ))}
        </div>

        <div className="lhw-tool-group">
          {([
            ['blank', tx('白', 'Blank')],
            ['ruled', tx('横', 'Ruled')],
            ['grid', tx('格', 'Grid')],
            ['dot', tx('点', 'Dot')],
          ] as Array<[LHWPaper, string]>).map(([pKey, label]) => (
            <button
              key={pKey}
              type="button"
              className={`btn btn-sm ${lhw.page.paper === pKey ? 'btn-primary' : 'btn-ghost'}`}
              style={{ padding: '0 7px', fontSize: 11.5 }}
              onClick={() => commitDoc((prev) => ({ ...prev, page: { ...prev.page, paper: pKey } }))}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="lhw-tool-group">
          <button type="button" className="btn btn-sm btn-icon" onClick={handleUndo} title={tx('撤销', 'Undo')}><Undo2 size={13} /></button>
          <button type="button" className="btn btn-sm btn-icon" onClick={handleRedo} title={tx('重做', 'Redo')}><Redo2 size={13} /></button>
          <button type="button" className="btn btn-sm btn-icon" onClick={() => void handleClearPage()} title={tx('清空当前页', 'Clear Page')}><Trash2 size={13} /></button>
        </div>

        <div className="lhw-tool-group">
          <button type="button" className="btn btn-sm btn-icon" onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))}><ZoomOut size={13} /></button>
          <span className="mono" style={{ fontSize: 11.5, minWidth: 38, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
          <button type="button" className="btn btn-sm btn-icon" onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.15) * 100) / 100))}><ZoomIn size={13} /></button>
        </div>

        <div style={{ display: 'inline-flex', gap: 6, marginLeft: 'auto', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={() => void handleExportPagePNG()} title={tx('导出当前页 PNG', 'Export PNG')}>
            <ImageIcon size={13} /> PNG
          </button>
          <button type="button" className="btn btn-sm" onClick={() => void handleExportLHW()} title={tx('导出 .lhw 手写文档', 'Export .lhw')}>
            <Download size={13} /> .lhw
          </button>
          <button type="button" className="btn btn-sm btn-primary" disabled={converting} onClick={() => void handleConvertToMarkdown()}>
            {converting ? <Loader2 size={13} className="spin" /> : <FileText size={13} />}
            <span>{converting ? tx('转换中…', 'Converting…') : tx('转为 Markdown', 'To Markdown')}</span>
          </button>
        </div>
      </div>

      <div className="lhw-stage">
        <div
          className={`lhw-paper is-${lhw.page.paper}`}
          style={{
            width: Math.round(lhw.page.width * zoom),
            height: Math.round(lhw.page.height * zoom),
          }}
        >
          <svg
            ref={svgRef}
            className={`lhw-svg${tool === 'eraser' ? ' is-eraser' : ''}`}
            viewBox={`0 0 ${lhw.page.width} ${lhw.page.height}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => finishStroke(e.pointerId)}
            onPointerCancel={(e) => finishStroke(e.pointerId)}
          >
            {renderedStrokes.map((s) => (
              <path key={s.id} d={s.d} fill={s.color} fillOpacity={s.opacity} />
            ))}
          </svg>
        </div>
      </div>

      <div className="lhw-pager">
        <button type="button" className="btn btn-sm btn-icon" disabled={safeIdx <= 0} onClick={() => setPageIdx((i) => Math.max(0, i - 1))}>
          <ChevronLeft size={14} />
        </button>
        <span className="mono" style={{ fontSize: 12 }}>
          {safeIdx + 1} / {lhw.pages.length}
        </span>
        <button type="button" className="btn btn-sm btn-icon" disabled={safeIdx >= lhw.pages.length - 1} onClick={() => setPageIdx((i) => Math.min(lhw.pages.length - 1, i + 1))}>
          <ChevronRight size={14} />
        </button>
        <button type="button" className="btn btn-sm" onClick={handleAddPage}>
          <Plus size={12} /> {tx('新增页', 'Add Page')}
        </button>
        {lhw.pages.length > 1 && (
          <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleDeletePage()}>
            <Trash2 size={12} /> {tx('删页', 'Delete')}
          </button>
        )}
        <span className="badge" style={{ marginLeft: 'auto', fontSize: 11 }}>
          .lhw · {lhw.pages.reduce((n, p) => n + p.strokes.length, 0)} {tx('笔', 'strokes')}
        </span>
      </div>
    </div>
  );
};
