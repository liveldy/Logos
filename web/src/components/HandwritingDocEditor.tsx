import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  FileText,
  Highlighter,
  Image as ImageIcon,
  Loader2,
  PenTool,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, loadFeatureModelRoutesPrefs, loadModelLibraryPrefs, saveDataUrlToDevice, saveTextToDevice } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import {
  createLHWId,
  LHW_DEFAULT_HEIGHT,
  LHW_DEFAULT_WIDTH,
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

export interface HandwritingDocEditorHandle {
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

interface Props {
  title: string;
  content: string;
  ownerKey?: string;
  onChangeContent: (nextJson: string) => void;
  onHistoryStateChange?: (canUndo: boolean, canRedo: boolean) => void;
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
  { label: '细', val: 2.5, r: 2.1 },
  { label: '中', val: 4.5, r: 3.6 },
  { label: '粗', val: 8, r: 5.4 },
] as const;

function PaperIcon({ paper }: { paper: LHWPaper }) {
  if (paper === 'blank') {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
        <rect x="2" y="1.5" width="10" height="11" rx="1.5" />
      </svg>
    );
  }
  if (paper === 'ruled') {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
        <rect x="2" y="1.5" width="10" height="11" rx="1.5" />
        <path d="M4 5h6M4 7.5h6M4 10h6" strokeWidth="1" />
      </svg>
    );
  }
  if (paper === 'grid') {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
        <rect x="2" y="1.5" width="10" height="11" rx="1.5" />
        <path d="M2 5.2h10M2 8.8h10M5.5 1.5v11M8.5 1.5v11" strokeWidth="0.9" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" stroke="currentColor" strokeWidth="1.2">
      <rect x="2" y="1.5" width="10" height="11" rx="1.5" fill="none" />
      <circle cx="5" cy="4.8" r="0.7" stroke="none" />
      <circle cx="9" cy="4.8" r="0.7" stroke="none" />
      <circle cx="5" cy="7.5" r="0.7" stroke="none" />
      <circle cx="9" cy="7.5" r="0.7" stroke="none" />
      <circle cx="5" cy="10.2" r="0.7" stroke="none" />
      <circle cx="9" cy="10.2" r="0.7" stroke="none" />
    </svg>
  );
}

function flattenToContinuousDoc(doc: LHWDocument): LHWDocument {
  if (doc.pages.length <= 1) {
    const p0 = doc.pages[0] || { id: createLHWId('p'), strokes: [] };
    let maxY = 0;
    for (const s of p0.strokes) {
      for (const [, y] of s.points) {
        if (y > maxY) maxY = y;
      }
    }
    const h = Math.max(LHW_DEFAULT_HEIGHT, doc.page.height || LHW_DEFAULT_HEIGHT, Math.ceil((maxY + 460) / 200) * 200);
    return {
      ...doc,
      page: { ...doc.page, width: Math.max(400, doc.page.width || LHW_DEFAULT_WIDTH), height: h },
      pages: [p0],
    };
  }
  // Backward compat: stack legacy multi-page strokes vertically into one seamless canvas
  const stepH = Math.max(LHW_DEFAULT_HEIGHT, doc.page.height || LHW_DEFAULT_HEIGHT);
  const merged: LHWStroke[] = [];
  doc.pages.forEach((p, idx) => {
    const yOff = idx * stepH;
    for (const s of p.strokes) {
      merged.push({
        ...s,
        points: s.points.map(([x, y, pr]): LHWPoint => [x, y + yOff, pr]),
      });
    }
  });
  let maxY = 0;
  for (const s of merged) {
    for (const [, y] of s.points) {
      if (y > maxY) maxY = y;
    }
  }
  return {
    ...doc,
    page: { ...doc.page, width: Math.max(400, doc.page.width || LHW_DEFAULT_WIDTH), height: Math.max(stepH, Math.ceil((maxY + 460) / 200) * 200) },
    pages: [{ id: doc.pages[0]?.id || createLHWId('p'), strokes: merged }],
  };
}

function pointNearStroke(x: number, y: number, stroke: LHWStroke, radius: number): boolean {
  const r2 = radius * radius;
  for (const [sx, sy] of stroke.points) {
    const dx = sx - x;
    const dy = sy - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}

export const HandwritingDocEditor = forwardRef<HandwritingDocEditorHandle, Props>(({
  title,
  content,
  ownerKey = 'guest',
  onChangeContent,
  onHistoryStateChange,
  onConvertToMarkdown,
}, ref) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const [lhw, setLhw] = useState<LHWDocument>(() => flattenToContinuousDoc(parseHandwritingDoc(content, title)));
  const [tool, setTool] = useState<LHWTool | 'eraser'>('pen');
  const [color, setColor] = useState('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(4.5);
  const [zoom, setZoom] = useState(1);
  const [converting, setConverting] = useState(false);

  const [activeStroke, setActiveStroke] = useState<LHWStroke | null>(null);
  const activeStrokeRef = useRef<LHWStroke | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const undoStackRef = useRef<LHWStroke[][]>([]);
  const redoStackRef = useRef<LHWStroke[][]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lhwRef = useRef<LHWDocument>(lhw);
  lhwRef.current = lhw;
  const onHistoryStateChangeRef = useRef(onHistoryStateChange);
  onHistoryStateChangeRef.current = onHistoryStateChange;
  const onChangeContentRef = useRef(onChangeContent);
  onChangeContentRef.current = onChangeContent;
  const lastEmittedRef = useRef<string>(content);

  const emitHistoryState = useCallback(() => {
    onHistoryStateChangeRef.current?.(undoStackRef.current.length > 0, redoStackRef.current.length > 0);
  }, []);

  useEffect(() => {
    if (content === lastEmittedRef.current) return;
    lastEmittedRef.current = content;
    undoStackRef.current = [];
    redoStackRef.current = [];
    const parsed = flattenToContinuousDoc(parseHandwritingDoc(content, title));
    lhwRef.current = parsed;
    setLhw(parsed);
    emitHistoryState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  const commitDoc = useCallback((updater: (prev: LHWDocument) => LHWDocument) => {
    const next = updater(lhwRef.current);
    if (next === lhwRef.current) return;
    lhwRef.current = next;
    const serialized = serializeHandwritingDoc(next);
    lastEmittedRef.current = serialized;
    setLhw(next);
    onChangeContentRef.current(serialized);
  }, []);

  const currentPage = lhw.pages[0] || { id: 'p_main', strokes: [] };

  const getLogicalPoint = (e: React.PointerEvent<SVGSVGElement> | PointerEvent): LHWPoint => {
    const svg = svgRef.current;
    if (!svg) return [0, 0, 0.5];
    const rect = svg.getBoundingClientRect();
    const scaleX = lhw.page.width / Math.max(1, rect.width);
    const scaleY = displayHeight / Math.max(1, rect.height);
    const x = Math.max(0, Math.min(lhw.page.width, (e.clientX - rect.left) * scaleX));
    const y = Math.max(0, (e.clientY - rect.top) * scaleY);
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(pressure * 100) / 100];
  };

  const pushUndo = useCallback((strokesSnap: LHWStroke[]) => {
    undoStackRef.current = [...undoStackRef.current.slice(-49), strokesSnap];
    redoStackRef.current = [];
    emitHistoryState();
  }, [emitHistoryState]);

  const handleEraseAt = (x: number, y: number) => {
    const strokesNow = (lhwRef.current.pages[0] || { strokes: [] }).strokes;
    const hitIdx = strokesNow.findIndex((s) => pointNearStroke(x, y, s, Math.max(14, s.width * 2)));
    if (hitIdx < 0) return;
    pushUndo(strokesNow);
    commitDoc((prev) => ({
      ...prev,
      pages: [{ ...prev.pages[0], strokes: prev.pages[0].strokes.filter((_, i) => i !== hitIdx) }],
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
        const strokesBefore = (lhwRef.current.pages[0] || { strokes: [] }).strokes;
        pushUndo(strokesBefore);
        let maxY = 0;
        for (const [, y] of done.points) {
          if (y > maxY) maxY = y;
        }
        commitDoc((prev) => {
          const curH = prev.page.height || LHW_DEFAULT_HEIGHT;
          const nextH = maxY > curH - 320 ? Math.max(curH + 560, Math.ceil((maxY + 560) / 200) * 200) : curH;
          return {
            ...prev,
            page: { ...prev.page, height: nextH },
            pages: [{ ...prev.pages[0], strokes: [...prev.pages[0].strokes, done] }],
          };
        });
      }
    },
    [commitDoc, pushUndo],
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

  // Visual-only expansion when scrolling near the bottom (never mutates/dirties saved .lhw until a stroke is drawn)
  const [scrollExtraH, setScrollExtraH] = useState(0);
  const displayHeight = Math.max(lhw.page.height || LHW_DEFAULT_HEIGHT, scrollExtraH);
  const handleStageScroll = () => {
    const el = stageRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 160) {
      setScrollExtraH((prev) => {
        const base = Math.max(lhwRef.current.page.height || LHW_DEFAULT_HEIGHT, prev);
        return base > 20000 ? base : base + 520;
      });
    }
  };

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (!stack.length) return;
    const prevStrokes = stack[stack.length - 1];
    const strokesNow = (lhwRef.current.pages[0] || { strokes: [] }).strokes;
    undoStackRef.current = stack.slice(0, -1);
    redoStackRef.current = [...redoStackRef.current, strokesNow];
    emitHistoryState();
    commitDoc((prev) => ({
      ...prev,
      pages: [{ ...prev.pages[0], strokes: prevStrokes }],
    }));
  }, [commitDoc, emitHistoryState]);

  const handleRedo = useCallback(() => {
    const stack = redoStackRef.current;
    if (!stack.length) return;
    const nextStrokes = stack[stack.length - 1];
    const strokesNow = (lhwRef.current.pages[0] || { strokes: [] }).strokes;
    redoStackRef.current = stack.slice(0, -1);
    undoStackRef.current = [...undoStackRef.current, strokesNow];
    emitHistoryState();
    commitDoc((prev) => ({
      ...prev,
      pages: [{ ...prev.pages[0], strokes: nextStrokes }],
    }));
  }, [commitDoc, emitHistoryState]);

  useImperativeHandle(
    ref,
    () => ({
      undo: handleUndo,
      redo: handleRedo,
      canUndo: () => undoStackRef.current.length > 0,
      canRedo: () => redoStackRef.current.length > 0,
    }),
    [handleUndo, handleRedo],
  );

  const handleClearCanvas = async () => {
    if (!currentPage.strokes.length) return;
    const ok = await dialog.confirm({
      title: tx('清空画布', 'Clear Canvas'),
      message: tx('确定清空全部笔迹吗？清空后仍可通过顶部撤销恢复。', 'Clear all strokes? You can undo from the top toolbar.'),
      danger: true,
    });
    if (!ok) return;
    pushUndo(currentPage.strokes);
    commitDoc((prev) => ({
      ...prev,
      page: { ...prev.page, height: LHW_DEFAULT_HEIGHT },
      pages: [{ ...prev.pages[0], strokes: [] }],
    }));
  };

  const handleExportPNG = async () => {
    const dataUrl = renderLHWPageToDataURL(currentPage, lhw.page.width, lhw.page.height, lhw.page.paper, {
      includePaperPattern: true,
      scale: 2,
    });
    if (!dataUrl) return;
    const res = await saveDataUrlToDevice(dataUrl, `${lhw.title || title}.png`);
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
    if (currentPage.strokes.length === 0) {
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

      // Slice continuous vertical canvas into readable horizontal bands
      const bandH = LHW_DEFAULT_HEIGHT;
      const maxY = Math.max(...currentPage.strokes.flatMap((s) => s.points.map((pt) => pt[1])), 0);
      const totalBands = Math.max(1, Math.ceil((maxY + 40) / bandH));
      const bandMds: string[] = [];

      for (let b = 0; b < totalBands; b += 1) {
        const y0 = b * bandH;
        const y1 = y0 + bandH;
        const bandStrokes = currentPage.strokes
          .filter((s) => s.points.some(([, y]) => y >= y0 && y <= y1))
          .map((s) => ({
            ...s,
            points: s.points.map(([x, y, pr]): LHWPoint => [x, y - y0, pr]),
          }));
        if (bandStrokes.length === 0) continue;
        const pngUrl = renderLHWPageToDataURL(
          { id: `${currentPage.id}_b${b}`, strokes: bandStrokes },
          lhw.page.width,
          bandH,
          lhw.page.paper,
          { includePaperPattern: false, scale: 1.75 },
        );
        const res = await api.recognizeHandwriting(pngUrl, 'document', {
          profile_id: visionRoute?.profile_id || pickedProf?.id,
          model: visionRoute?.model || pickedProf?.model,
          provider: pickedProf?.provider,
          base_url: pickedProf?.base_url,
          api_key: pickedProf?.api_key && !pickedProf.api_key.includes('****') ? pickedProf.api_key : undefined,
          context_hint: `手写文档 .lhw 第 ${b + 1}/${totalBands} 段`,
        });
        const md = (res.markdown || res.text || '').trim();
        if (md) bandMds.push(md);
      }

      if (bandMds.length === 0) {
        dialog.toast(tx('未识别到有效文字或公式内容', 'No recognizable content found'), 'warn');
        return;
      }
      const cleanTitle = (lhw.title || title).replace(/\.lhw$/i, '').trim() || '手写文档';
      const fullMd = `# ${cleanTitle}\n\n${bandMds.join('\n\n')}\n`;
      if (onConvertToMarkdown) {
        await onConvertToMarkdown(cleanTitle, fullMd);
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
          <button type="button" className={`btn btn-sm btn-icon ${tool === 'pen' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTool('pen')} title={tx('钢笔', 'Pen')}>
            <PenTool size={13} />
          </button>
          <button type="button" className={`btn btn-sm btn-icon ${tool === 'highlighter' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTool('highlighter')} title={tx('荧光笔', 'Highlighter')}>
            <Highlighter size={13} />
          </button>
          <button type="button" className={`btn btn-sm btn-icon ${tool === 'eraser' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTool('eraser')} title={tx('橡皮擦（按笔迹擦除）', 'Stroke Eraser')}>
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

        <div className="lhw-tool-group" aria-label={tx('笔锋粗细', 'Stroke Width')}>
          {WIDTH_PRESETS.map((w) => (
            <button
              key={w.val}
              type="button"
              className={`btn btn-sm btn-icon ${strokeWidth === w.val ? 'btn-primary' : 'btn-ghost'}`}
              title={w.label}
              aria-label={w.label}
              onClick={() => setStrokeWidth(w.val)}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r={w.r} fill="currentColor" />
              </svg>
            </button>
          ))}
        </div>

        <div className="lhw-tool-group" aria-label={tx('纸张样式', 'Paper Style')}>
          {([
            ['blank', tx('空白', 'Blank')],
            ['ruled', tx('横线', 'Ruled')],
            ['grid', tx('方格', 'Grid')],
            ['dot', tx('点阵', 'Dot')],
          ] as Array<[LHWPaper, string]>).map(([pKey, label]) => (
            <button
              key={pKey}
              type="button"
              className={`btn btn-sm btn-icon ${lhw.page.paper === pKey ? 'btn-primary' : 'btn-ghost'}`}
              title={label}
              aria-label={label}
              onClick={() => commitDoc((prev) => ({ ...prev, page: { ...prev.page, paper: pKey } }))}
            >
              <PaperIcon paper={pKey} />
            </button>
          ))}
        </div>

        <div className="lhw-tool-group">
          <button type="button" className="btn btn-sm btn-icon" onClick={() => void handleClearCanvas()} title={tx('清空画布', 'Clear Canvas')}>
            <Trash2 size={13} />
          </button>
          <button type="button" className="btn btn-sm btn-icon" onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))} title={tx('缩小', 'Zoom Out')}>
            <ZoomOut size={13} />
          </button>
          <span className="mono" style={{ fontSize: 11.5, minWidth: 38, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
          <button type="button" className="btn btn-sm btn-icon" onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.15) * 100) / 100))} title={tx('放大', 'Zoom In')}>
            <ZoomIn size={13} />
          </button>
        </div>

        <div style={{ display: 'inline-flex', gap: 6, marginLeft: 'auto', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="badge mono" style={{ fontSize: 10.5 }}>
            {currentPage.strokes.length} {tx('笔', 'strokes')}
          </span>
          <button type="button" className="btn btn-sm" onClick={() => void handleExportPNG()} title={tx('导出 PNG', 'Export PNG')}>
            <ImageIcon size={13} /> PNG
          </button>
          <button type="button" className="btn btn-sm" onClick={() => void handleExportLHW()} title={tx('导出 .lhw', 'Export .lhw')}>
            <Download size={13} /> .lhw
          </button>
          <button type="button" className="btn btn-sm btn-primary" disabled={converting} onClick={() => void handleConvertToMarkdown()}>
            {converting ? <Loader2 size={13} className="spin" /> : <FileText size={13} />}
            <span>{converting ? tx('转换中…', 'Converting…') : tx('转为 Markdown', 'To Markdown')}</span>
          </button>
        </div>
      </div>

      <div ref={stageRef} className="lhw-stage" onScroll={handleStageScroll}>
        <div
          className={`lhw-paper is-${lhw.page.paper}`}
          style={{
            width: Math.round(lhw.page.width * zoom),
            height: Math.round(displayHeight * zoom),
          }}
        >
          <svg
            ref={svgRef}
            className={`lhw-svg${tool === 'eraser' ? ' is-eraser' : ''}`}
            viewBox={`0 0 ${lhw.page.width} ${displayHeight}`}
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
    </div>
  );
});
