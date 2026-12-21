import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import getStroke from 'perfect-freehand';
import { CornerDownLeft, Loader2, PenTool, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { api, loadFeatureModelRoutesPrefs, loadModelLibraryPrefs } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import { getDefaultProfileFromList } from '../utils/modelLibrary';
import { IMEAreaKey } from '../utils/imePrefs';

type InkPoint = [number, number, number];
export type HandwritingRecognizeMode = 'auto' | 'text' | 'formula' | 'code' | 'diagram';

interface Props {
  onInsert: (text: string) => void;
  onRecognized?: (text: string, kind: string) => void;
  targetEl?: HTMLElement | null;
  area?: IMEAreaKey;
  ownerKey?: string;
  compact?: boolean;
}

function getSvgPathFromStroke(stroke: number[][]): string {
  if (!stroke.length) return '';
  const d = stroke.reduce<Array<string | number>>(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...stroke[0], 'Q'],
  );
  d.push('Z');
  return d.join(' ');
}

const STROKE_OPTS = {
  size: 5.5,
  thinning: 0.45,
  smoothing: 0.55,
  streamline: 0.5,
  simulatePressure: true,
};

function stripOuterMathOrFence(raw: string): string {
  let s = raw.trim();
  if (s.startsWith('```') && s.endsWith('```')) {
    const nl = s.indexOf('\n');
    if (nl >= 0) s = s.slice(nl + 1, -3).trim();
  }
  if (s.startsWith('$$') && s.endsWith('$$') && s.length >= 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith('$') && s.endsWith('$') && s.length >= 2) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function isCaretInsideMath(prefix: string): boolean {
  // Check unclosed $$ blocks first
  const ddMatches = prefix.match(/\$\$/g);
  if (ddMatches && ddMatches.length % 2 === 1) return true;
  // Strip $$ pairs then count lone unescaped $
  const cleaned = prefix.replace(/\$\$/g, '');
  let count = 0;
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '$' && cleaned[i - 1] !== '\\') count++;
  }
  return count % 2 === 1;
}

function isCaretInsideCodeFence(prefix: string): boolean {
  let inFence = false;
  let fenceChar = '';
  for (const raw of prefix.split('\n')) {
    const m = /^\s*(`{3,}|~{3,})/.exec(raw);
    if (!m) continue;
    const ch = m[1][0];
    if (!inFence) {
      inFence = true;
      fenceChar = ch;
    } else if (ch === fenceChar) {
      inFence = false;
      fenceChar = '';
    }
  }
  return inFence;
}

function detectCodeLanguage(raw: string): string {
  const s = raw.trim();
  if (/^\s*(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram)\b/m.test(s)) return 'mermaid';
  if (/<svg[\s>]/i.test(s)) return 'svg';
  if (/\bconsole\.(log|error|warn|info)\s*\(|\b(for|while)\s*\(\s*(let|const|var)\s+|^\s*(export\s+)?(const|let|var|async\s+function|function)\s+|=>/m.test(s) || /^\s*import\s+[\w{},\s*]+\s+from\s+['"]/m.test(s)) return 'javascript';
  if (/^\s*def\s+\w+\s*\(|^\s*import\s+\w+|^\s*from\s+\w+\s+import\b|\bprint\s*\(/m.test(s)) return 'python';
  if (/^\s*#include\s*<|std::/m.test(s)) return 'cpp';
  if (/^\s*package\s+\w+|^\s*func\s+\w+\s*\(|fmt\.Print/m.test(s)) return 'go';
  if (/^\s*public\s+class\s+|System\.out\.print/m.test(s)) return 'java';
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE\s+TABLE)\b/im.test(s)) return 'sql';
  return '';
}

function looksLikeCodeSnippet(raw: string): boolean {
  const s = raw.trim();
  if (!s || s.includes('```')) return false;
  return /^\s*(def|class|func|function|const|let|var|import|#include|package|public\s+class|SELECT|CREATE\s+TABLE)\b/im.test(s) ||
    (s.includes('\n') && /[{};]\s*$/m.test(s) && !/[\u4e00-\u9fff]{4,}/.test(s));
}

function normalizeMarkdownSpacing(md: string): string {
  return md
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function looksLikeFormula(raw: string): boolean {
  const s = raw.trim();
  if (!s || s.includes('```') || /^\$\$[\s\S]*\$\$$/.test(s) || /^\$[^$\n]+\$$/.test(s)) return false;
  const cjkCount = (s.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjkCount >= 4 && !/\\[a-zA-Z]+/.test(s)) return false;
  const hasLatexCmd = /\\(frac|dfrac|tfrac|int|iint|oint|sum|prod|lim|sqrt|alpha|beta|gamma|delta|epsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|psi|omega|partial|nabla|infty|approx|neq|leq|geq|ll|gg|cdot|times|div|pm|mp|in|notin|subset|cup|cap|forall|exists|rightarrow|leftarrow|Rightarrow|Leftrightarrow|left|right|begin|vec|hat|bar|overline|underline|tilde|sin|cos|tan|cot|sec|csc|log|ln|exp|max|min)\b/.test(s);
  if (hasLatexCmd) return true;
  const hasMathShape =
    cjkCount === 0 &&
    s.length <= 120 &&
    !s.includes('\n') &&
    (/[=<>≤≥≠≈∫∑∏√∞±×÷^_]/.test(s) && /[a-zA-Z0-9]/.test(s)) &&
    !/^(https?:\/\/|www\.|[\w.+-]+@)/i.test(s) &&
    !/^\s*(const|let|var|def|func|function|import|for|while|if|return|class|SELECT)\b/i.test(s);
  return hasMathShape;
}

export function formatHandwritingForTarget(
  res: { text: string; markdown?: string; kind?: string },
  targetEl?: HTMLElement | null,
  area?: IMEAreaKey,
  requestedMode?: HandwritingRecognizeMode,
): string {
  const rawText = (res.text || '').trim();
  const rawMd = normalizeMarkdownSpacing(res.markdown || rawText);
  let kind = (res.kind || 'text').toLowerCase();
  if (!rawText && !rawMd) return '';

  const isSingleLineInput =
    targetEl instanceof HTMLInputElement ||
    area === 'memory' ||
    area === 'infovault' ||
    area === 'general';

  // In single-line inputs (search, quiz short input, calculator, InfoVault), emit clean un-fenced text/LaTeX
  if (isSingleLineInput && area !== 'assistant' && area !== 'editor' && area !== 'teaching') {
    return stripOuterMathOrFence(rawText);
  }

  let before = '';
  if (targetEl instanceof HTMLInputElement || targetEl instanceof HTMLTextAreaElement) {
    const pos = typeof targetEl.selectionStart === 'number' ? targetEl.selectionStart : targetEl.value.length;
    before = targetEl.value.slice(0, pos);
  } else if (targetEl && targetEl.isContentEditable) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      try {
        const range = sel.getRangeAt(0).cloneRange();
        const pre = document.createRange();
        pre.selectNodeContents(targetEl);
        pre.setEnd(range.startContainer, range.startOffset);
        before = pre.toString();
      } catch {
        before = sel.anchorNode?.textContent?.slice(0, sel.anchorOffset) || '';
      }
    }
  }

  const insideMath = isCaretInsideMath(before);
  const insideCode = isCaretInsideCodeFence(before);
  const trimmedBeforeLine = before.split('\n').pop() || '';
  const atLineStart = trimmedBeforeLine.trim().length === 0;
  const blockLead = !before ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';

  // If already inside a fenced code block, never nest another ``` fence inside it
  if (insideCode) {
    return stripOuterMathOrFence(rawText || rawMd);
  }

  if (requestedMode === 'diagram') {
    kind = 'diagram';
  } else if (requestedMode === 'formula') {
    kind = 'formula';
  } else if (kind === 'text' && looksLikeCodeSnippet(rawMd)) {
    kind = 'code';
  } else if (kind === 'text' && looksLikeFormula(rawText)) {
    kind = 'formula';
  } else if (kind === 'mixed' && !rawMd.includes('$') && !rawMd.includes('```') && looksLikeFormula(rawText)) {
    kind = 'formula';
  }

  if (kind === 'formula') {
    const inner = stripOuterMathOrFence(rawText);
    if (!inner) return '';
    if (insideMath) return inner;
    const isBlock =
      inner.includes('\n') ||
      /\\begin\{|\\int|\\sum|\\prod|\\lim|\\matrix|\\cases|\\\\/.test(inner) ||
      (atLineStart && inner.length > 22);
    if (isBlock) {
      return `${blockLead}$$\n${inner}\n$$\n\n`;
    }
    return `$${inner}$`;
  }

  if (kind === 'code') {
    if (rawMd.includes('```')) {
      return `${blockLead}${rawMd}\n\n`;
    }
    const lang = detectCodeLanguage(rawText);
    return `${blockLead}\`\`\`${lang}\n${rawText}\n\`\`\`\n\n`;
  }

  if (kind === 'diagram') {
    if (rawMd.includes('```')) {
      return `${blockLead}${rawMd}\n\n`;
    }
    const langTag = /<svg/i.test(rawMd)
      ? 'svg'
      : /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram)\b/m.test(rawMd)
        ? 'mermaid'
        : /->|--/.test(rawMd) && !/\bx\s*\^|\bsin\(|\bcos\(/.test(rawMd)
          ? 'd2'
          : /\b(plot|curve|axis|function)\b/i.test(rawMd)
            ? 'mathplot'
            : 'mermaid';
    return `${blockLead}\`\`\`${langTag}\n${rawMd}\n\`\`\`\n\n`;
  }

  if (kind === 'mixed') {
    const lead = rawMd.includes('\n') || rawMd.includes('```') || rawMd.includes('$$') ? blockLead : '';
    return `${lead}${rawMd}`;
  }

  // Plain multi-line text
  return rawMd.includes('\n') ? `${blockLead}${rawMd}\n` : rawMd;
}

export const HandwritingPadIME: React.FC<Props> = ({
  onInsert,
  onRecognized,
  targetEl,
  area = 'general',
  ownerKey = 'guest',
  compact = false,
}) => {
  const { tx } = useI18n();
  const svgRef = useRef<SVGSVGElement>(null);
  const [strokes, setStrokes] = useState<InkPoint[][]>([]);
  const [activeStroke, setActiveStroke] = useState<InkPoint[] | null>(null);
  const activeStrokeRef = useRef<InkPoint[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [mode, setMode] = useState<HandwritingRecognizeMode>('auto');
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<{ text: string; kind: string; engine?: string; note?: string } | null>(null);
  const [errMsg, setErrMsg] = useState('');

  const allStrokes = useMemo(
    () => (activeStroke && activeStroke.length > 0 ? [...strokes, activeStroke] : strokes),
    [strokes, activeStroke],
  );

  const renderedPaths = useMemo(
    () =>
      allStrokes.map((pts, idx) => ({
        key: idx,
        d: getSvgPathFromStroke(getStroke(pts, STROKE_OPTS)),
      })),
    [allStrokes],
  );

  const getRelativePoint = (e: React.PointerEvent<SVGSVGElement>): InkPoint => {
    const rect = svgRef.current?.getBoundingClientRect();
    const x = rect ? e.clientX - rect.left : e.clientX;
    const y = rect ? e.clientY - rect.top : e.clientY;
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return [x, y, pressure];
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    setErrMsg('');
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const init: InkPoint[] = [getRelativePoint(e)];
    activeStrokeRef.current = init;
    setActiveStroke(init);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    e.preventDefault();
    const native = e.nativeEvent as PointerEvent;
    const coalesced = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const rect = svgRef.current?.getBoundingClientRect();
    let added: InkPoint[];
    if (coalesced.length > 0 && rect) {
      added = coalesced.map((ce) => [
        ce.clientX - rect.left,
        ce.clientY - rect.top,
        ce.pointerType === 'pen' && ce.pressure > 0 ? ce.pressure : 0.5,
      ]);
    } else {
      added = [getRelativePoint(e)];
    }
    const next = [...activeStrokeRef.current, ...added];
    activeStrokeRef.current = next;
    setActiveStroke(next);
  };

  const commitActiveStroke = useCallback((pointerId?: number) => {
    if (pointerId !== undefined && activePointerIdRef.current !== pointerId) return;
    activePointerIdRef.current = null;
    const cur = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (cur && cur.length > 0) {
      setStrokes((prev) => [...prev, cur]);
    }
    setActiveStroke(null);
  }, []);

  useEffect(() => {
    const onWinUp = () => commitActiveStroke();
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    return () => {
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
    };
  }, [commitActiveStroke]);

  const exportCanvasDataUrl = (): string | null => {
    const svgEl = svgRef.current;
    if (!svgEl || strokes.length === 0) return null;
    const rect = svgEl.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(140, Math.round(rect.height));

    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (const s of strokes) {
      for (const [x, y] of s) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    const pad = 32;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.max(100, Math.min(w, maxX + pad) - cropX);
    const cropH = Math.max(80, Math.min(h, maxY + pad) - cropY);
    const scale = 2;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(cropW * scale);
    canvas.height = Math.round(cropH * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-cropX, -cropY);
    ctx.fillStyle = '#0f172a';
    for (const s of strokes) {
      const d = getSvgPathFromStroke(getStroke(s, { ...STROKE_OPTS, size: 6 }));
      if (!d) continue;
      ctx.fill(new Path2D(d));
    }
    ctx.restore();
    return canvas.toDataURL('image/png');
  };

  const handleRecognize = async () => {
    if (strokes.length === 0 || busy) return;
    if (IS_PORTABLE_EDITION) {
      setErrMsg(tx('离线版暂未内置云端视觉识别，请切换至公式或字母输入法', 'Offline edition does not include handwriting recognition.'));
      return;
    }
    const dataUrl = exportCanvasDataUrl();
    if (!dataUrl) return;
    setBusy(true);
    setErrMsg('');
    try {
      const uid = ownerKey === 'guest' ? '' : ownerKey;
      const routes = loadFeatureModelRoutesPrefs(null, uid);
      const libs = loadModelLibraryPrefs(null, uid);
      const visionRoute = routes.diagram_vision || routes.assistant;
      const pickedProf =
        (visionRoute?.profile_id ? libs.find((x) => x.id === visionRoute.profile_id) : undefined) ||
        getDefaultProfileFromList(libs);

      const isSingle = targetEl instanceof HTMLInputElement && area !== 'editor' && area !== 'assistant';
      const contextHint = `位置=${area}; 单行输入=${isSingle ? '是' : '否'}`;

      const res = await api.recognizeHandwriting(dataUrl, mode, {
        profile_id: visionRoute?.profile_id || pickedProf?.id,
        model: visionRoute?.model || pickedProf?.model,
        provider: pickedProf?.provider,
        base_url: pickedProf?.base_url,
        api_key: pickedProf?.api_key && !pickedProf.api_key.includes('****') ? pickedProf.api_key : undefined,
        context_hint: contextHint,
      });

      const formatted = formatHandwritingForTarget(res, targetEl, area, mode);
      if (!formatted) {
        setErrMsg(tx('未识别到清晰内容，请放大书写后重试', 'No clear content detected. Write larger and retry.'));
        return;
      }
      setLastResult({
        text: formatted,
        kind: res.kind || mode,
        engine: res.engine,
        note: res.note,
      });
      onInsert(formatted);
      onRecognized?.(formatted, res.kind || mode);
      setStrokes([]);
      setActiveStroke(null);
      activeStrokeRef.current = null;
    } catch (e: any) {
      setErrMsg(e?.message || tx('手写识别失败，请检查网络连接', 'Handwriting recognition failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`hw-ime-root${compact ? ' is-compact' : ''}`} data-ime-ignore="true">
      <div className="hw-ime-toolbar">
        <div className="hw-ime-mode-pills">
          {([
            ['auto', tx('智能', 'Auto')],
            ['text', tx('文字', 'Text')],
            ['formula', tx('公式', 'Formula')],
            ['code', tx('代码', 'Code')],
            ['diagram', tx('简图', 'Diagram')],
          ] as Array<[HandwritingRecognizeMode, string]>).map(([m, label]) => (
            <button
              key={m}
              type="button"
              className={`hw-ime-pill${mode === m ? ' is-active' : ''}`}
              onClick={() => setMode(m)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="hw-ime-actions">
          <button
            type="button"
            className="hw-ime-btn"
            disabled={strokes.length === 0 || busy}
            onClick={() => setStrokes((prev) => prev.slice(0, -1))}
            title={tx('撤销上一笔', 'Undo stroke')}
          >
            <RotateCcw size={13} /> {tx('撤销', 'Undo')}
          </button>
          <button
            type="button"
            className="hw-ime-btn"
            disabled={strokes.length === 0 || busy}
            onClick={() => {
              setStrokes([]);
              setActiveStroke(null);
              activeStrokeRef.current = null;
              setErrMsg('');
            }}
            title={tx('清空画布', 'Clear pad')}
          >
            <Trash2 size={13} /> {tx('清空', 'Clear')}
          </button>
          <button
            type="button"
            className="hw-ime-btn is-primary"
            disabled={strokes.length === 0 || busy}
            onClick={() => void handleRecognize()}
          >
            {busy ? <Loader2 size={13} className="spin" /> : <CornerDownLeft size={13} />}
            <span>{busy ? tx('识别中', 'Recognizing') : tx('识别并插入', 'Insert')}</span>
          </button>
        </div>
      </div>

      <div className="hw-ime-canvas-wrap">
        <svg
          ref={svgRef}
          className="hw-ime-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => commitActiveStroke(e.pointerId)}
          onPointerCancel={(e) => commitActiveStroke(e.pointerId)}
        >
          {renderedPaths.map((p) => (
            <path key={p.key} d={p.d} className="hw-ime-stroke" />
          ))}
        </svg>
        {allStrokes.length === 0 && (
          <div className="hw-ime-placeholder">
            <PenTool size={16} />
            <span>{tx('支持多行文字、公式、代码与手绘简图，智能识别并自动排版插入', 'Write multi-line text, formulas, code, or sketches for smart layout insertion')}</span>
          </div>
        )}
      </div>

      {(errMsg || lastResult) && (
        <div className="hw-ime-status">
          {errMsg ? (
            <span className="hw-ime-err">{errMsg}</span>
          ) : lastResult ? (
            <span className="hw-ime-ok" title={lastResult.note || ''}>
              {lastResult.engine === 'vision_llm' && <Sparkles size={11} />}
              <span>
                {lastResult.engine === 'vision_llm'
                ? tx('视觉识别', 'Vision')
                : lastResult.engine === 'image_to_diagram'
                  ? tx('绘图逆向', 'Diagram')
                  : tx('本地 OCR', 'Local OCR')}
                {' · '}
              </span>
              <code className="mono">{lastResult.text.replace(/\n/g, ' ↵ ')}</code>
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
};
