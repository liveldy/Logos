import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import getStroke from 'perfect-freehand';
import { CornerDownLeft, Loader2, PenTool, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { api, loadFeatureModelRoutesPrefs, loadModelLibraryPrefs } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import { getDefaultProfileFromList } from '../utils/modelLibrary';
import { IMEAreaKey } from '../utils/imePrefs';

type InkPoint = [number, number, number];
export type HandwritingRecognizeMode = 'auto' | 'text' | 'mongolian' | 'formula' | 'code' | 'diagram';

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

const DIAGRAM_FENCE_RE = /```\s*(mermaid|d2|svg|mathplot|plot3d|vectorfield|geometry|mechanics|circuit|chemistry|sfg|block|wavedrom|vega-lite|geology|draw)\b[\s\S]*?```/i;

function detectDiagramLanguage(raw: string): string {
  const s = raw.trim();
  if (/<svg[\s>]/i.test(s)) return 'svg';
  if (/^\s*(flowchart|graph)\s+(LR|RL|TD|TB|BT)\b|^\s*(sequenceDiagram|classDiagram|stateDiagram|erDiagram)\b/im.test(s)) return 'mermaid';
  if (/^\s*nodes\s*:/im.test(s) && s.includes('->')) return 'sfg';
  if (/@\(\s*-?\d+\s*,\s*-?\d+\s*\)/.test(s) && s.includes('->')) return 'block';
  if (/^\s*grid\s+\d+\s+\d+\b/im.test(s) && /^\s*(point|triangle|circle|segment)\b/im.test(s)) return 'geometry';
  if (/^\s*canvas\s+\d+\s+\d+\b/im.test(s) && /^\s*(pen|polyline|polygon|line|arrow|rect|circle|ellipse|triangle|diamond|star|text)\b/im.test(s)) return 'draw';
  if (/^\s*(rbox|resistor|inductor|capacitor|diode|opamp|voltage|ac_source|current|dep_source|terminal|spring|damper|mass|ceiling|ground)\b/im.test(s) && s.includes('(')) return 'mechanics';
  if (/^\s*(beaker|flask|round_flask|test_tube|burette|burner|water_bath|gas_jar|stand|clamp|condenser|chem_eq)\b/im.test(s) && s.includes('(')) return 'chemistry';
  if (s.startsWith('{') && s.endsWith('}')) {
    const low = s.toLowerCase();
    if (low.includes('"xdomain"') && low.includes('"data"')) return 'mathplot';
    if (low.includes('"vector_field"')) return 'vectorfield';
    if (low.includes('"kind"') && low.includes('"3d"')) return 'plot3d';
    if (low.includes('"signal"') && low.includes('"wave"')) return 'wavedrom';
    if (low.includes('"encoding"') && low.includes('"mark"')) return 'vega-lite';
  }
  if (/->|--/.test(s) && !/\bx\s*\^|\bsin\(|\bcos\(/.test(s)) return 'd2';
  if (/\b(plot|curve|axis|function)\b/i.test(s)) return 'mathplot';
  return 'mermaid';
}

function looksLikeFormulaLine(raw: string): boolean {
  const s = raw.trim();
  if (!s || s.includes('```') || s.includes('$')) return false;
  if (/^(https?:\/\/|www\.|[\w.+-]+@)/i.test(s) || /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(s)) return false;
  if (/^\s*(const|let|var|def|func|function|import|for|while|if|return|class|SELECT)\b/i.test(s)) return false;
  // Never treat Traditional Mongolian Unicode text (U+1800–U+18AF), arrows (->, <-, =>), Windows paths, escaped \n/\t/\r tokens, or JSON envelopes as formulas
  if (/[\u1800-\u18AF]/.test(s) || s.includes('->') || s.includes('<-') || s.includes('=>') || /[A-Za-z]:\\|\\[nrt][a-zA-Z]/.test(s) || /^\s*\{\s*"(?:kind|engine|text|markdown)"\s*:/.test(s)) {
    return false;
  }
  const cjkCount = (s.match(/[\u4e00-\u9fff]/g) || []).length;
  const hasLatexCmd = KNOWN_LATEX_TEST_RE.test(s);
  if (hasLatexCmd) return cjkCount <= 2;
  if (cjkCount > 0 || s.length > 120) return false;
  if (/^[#>\-*]|\d+\.\s/.test(s)) return false;
  if ((s.match(/\b[a-zA-Z]{4,}\b/g) || []).length >= 3) return false;
  if (/[=<>≤≥≠≈∫∑∏√∞±×÷^_∂∇α-ωΑ-Ω]/.test(s) && /[a-zA-Z0-9]/.test(s)) return true;
  if (
    /^[A-Za-z0-9()+\-*/.,\s]{2,64}$/.test(s) &&
    /[+\-*/]/.test(s) &&
    /[A-Za-z]/.test(s) &&
    !/^[A-Za-z]+(\s+[A-Za-z]+)+$/.test(s) &&
    !(/^[A-Za-z]+-[A-Za-z]+$/.test(s))
  ) {
    return true;
  }
  return /^[fghyFuUvV]\s*\(\s*[A-Za-z0-9,\s]+\s*\)$/.test(s);
}

function looksLikeFormula(raw: string): boolean {
  const s = stripOuterMathOrFence(raw);
  if (!s || raw.includes('```')) return false;
  const cjkCount = (s.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjkCount >= 3) return false;
  const lines = s.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return false;
  if (lines.length === 1) return looksLikeFormulaLine(lines[0]);
  return lines.every((l) => looksLikeFormulaLine(l) || l.includes('\\\\') || l.includes('&'));
}

const RAW_JSON_ENVELOPE_RE = /^\s*\{\s*"(?:kind|engine|text|markdown)"\s*:/s;
const INLINE_LATEX_CMD_RE = /(^|[\s,;:(\[（])(\\(?:frac|dfrac|tfrac|int|iint|oint|sum|prod|lim|sqrt|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|varphi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|partial|nabla|infty|approx|neq|leq|geq|le|ge|ll|gg|cdot|times|div|pm|mp|in|notin|subset|subseteq|cup|cap|forall|exists|rightarrow|leftarrow|Rightarrow|Leftrightarrow|to|mapsto|left|right|begin|end|vec|hat|bar|overline|underline|tilde|sin|cos|tan|cot|sec|csc|log|ln|exp|max|min|det|rank|tr|dim)(?:\{[^{}]*\}|\^\{[^{}]*\}|_\{[^{}]*\}|[_^][A-Za-z0-9])*)/g;
const KNOWN_LATEX_TEST_RE = /\\(?:frac|dfrac|tfrac|int|iint|oint|sum|prod|lim|sqrt|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|varphi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|partial|nabla|infty|approx|neq|leq|geq|le|ge|ll|gg|cdot|times|div|pm|mp|in|notin|subset|subseteq|cup|cap|forall|exists|rightarrow|leftarrow|Rightarrow|Leftrightarrow|to|mapsto|left|right|begin|end|vec|hat|bar|overline|underline|tilde|sin|cos|tan|cot|sec|csc|log|ln|exp|max|min|det|rank|tr|dim)\b/;

function autoTypesetMixedMarkdown(raw: string): string {
  // Never run Markdown/LaTeX auto-wrapping on a raw/truncated JSON envelope
  if (RAW_JSON_ENVELOPE_RE.test(raw)) return raw.trim();
  const lines = normalizeMarkdownSpacing(raw).split('\n');
  const out: string[] = [];
  let inFence = false;
  let inDisplayMath = false;
  for (const rawLine of lines) {
    const trim = rawLine.trim();
    if (/^(`{3,}|~{3,})/.test(trim)) {
      inFence = !inFence;
      out.push(rawLine);
      continue;
    }
    if (inFence) {
      out.push(rawLine);
      continue;
    }
    if (trim === '$$') {
      inDisplayMath = !inDisplayMath;
      out.push(trim);
      continue;
    }
    if (inDisplayMath) {
      out.push(rawLine);
      continue;
    }
    if (!trim) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      continue;
    }
    if ((trim.startsWith('$$') && trim.endsWith('$$')) || (trim.startsWith('$') && trim.endsWith('$') && trim.length >= 2)) {
      out.push(trim);
      continue;
    }
    let line = rawLine
      .replace(/^(\s*)[•·▪◦●]\s*/, '$1- ')
      .replace(/^(\s*)(\d+)[、．]\s*/, '$1$2. ')
      .replace(/^(\s*)[(（](\d+)[)）]\s*/, '$1$2. ');
    const trimNorm = line.trim();
    if (looksLikeFormulaLine(trimNorm)) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      out.push('$$', trimNorm, '$$', '');
      continue;
    }
    // Strict LaTeX command whitelist only — NEVER wrap JSON escapes like \n, \ncanvas, \narrow, \ntext, \nline!
    if (!line.includes('$') && KNOWN_LATEX_TEST_RE.test(line)) {
      line = line.replace(INLINE_LATEX_CMD_RE, '$1$$$2$$');
    }
    out.push(line.replace(/[ \t]+$/, ''));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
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
  // Hard safety guard: never insert a raw/truncated JSON envelope into the user's document
  if (RAW_JSON_ENVELOPE_RE.test(rawMd) || RAW_JSON_ENVELOPE_RE.test(rawText)) {
    return '';
  }

  // Only strip math/code delimiters for genuine single-line <input> fields or Memory/InfoVault slots.
  // Any <textarea> (including main KB editor, chat, comments, quiz) or contentEditable ALWAYS preserves full Logos Markdown!
  const isSingleLineInput =
    targetEl instanceof HTMLInputElement ||
    area === 'memory' ||
    area === 'infovault';

  if (isSingleLineInput && area !== 'assistant' && area !== 'editor' && area !== 'teaching') {
    return stripOuterMathOrFence(rawText || rawMd);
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
  } else if (requestedMode === 'mongolian') {
    return (rawMd || rawText).trim();
  } else if (requestedMode === 'formula') {
    kind = 'formula';
  } else if (requestedMode === 'code') {
    kind = 'code';
  } else if (DIAGRAM_FENCE_RE.test(rawMd) && !rawMd.replace(DIAGRAM_FENCE_RE, '').trim()) {
    kind = 'diagram';
  } else if (kind === 'text' && looksLikeCodeSnippet(rawMd)) {
    kind = 'code';
  } else if ((kind === 'text' || kind === 'mixed') && !rawMd.includes('```') && looksLikeFormula(rawMd)) {
    kind = 'formula';
  } else if ((kind === 'text' || kind === 'mixed') && !rawMd.includes('$') && !rawMd.includes('```') && looksLikeFormula(rawText)) {
    kind = 'formula';
  }

  if (kind === 'formula') {
    const inner = stripOuterMathOrFence(rawText || rawMd);
    if (!inner) return '';
    if (insideMath) return inner;
    const isBlock =
      inner.includes('\n') ||
      /\\begin\{|\\int|\\sum|\\prod|\\lim|\\matrix|\\cases|\\frac|\\\\/.test(inner) ||
      atLineStart;
    if (isBlock) {
      return `${blockLead}$$\n${inner}\n$$\n\n`;
    }
    return `$${inner}$`;
  }

  if (kind === 'code') {
    if (rawMd.includes('```')) {
      return `${blockLead}${rawMd}\n\n`;
    }
    const body = stripOuterMathOrFence(rawText || rawMd);
    const lang = detectCodeLanguage(body);
    return `${blockLead}\`\`\`${lang}\n${body}\n\`\`\`\n\n`;
  }

  if (kind === 'diagram') {
    if (DIAGRAM_FENCE_RE.test(rawMd)) {
      return `${blockLead}${rawMd}\n\n`;
    }
    if (DIAGRAM_FENCE_RE.test(rawText)) {
      return `${blockLead}${rawText}\n\n`;
    }
    // Reject unclosed partial diagram fences instead of double-wrapping them in ```mermaid!
    if (/^\s*```/.test(rawMd) || /^\s*```/.test(rawText)) {
      return '';
    }
    const body = stripOuterMathOrFence(rawMd || rawText);
    const langTag = detectDiagramLanguage(body);
    return `${blockLead}\`\`\`${langTag}\n${body}\n\`\`\`\n\n`;
  }

  const typeset = autoTypesetMixedMarkdown(rawMd);
  if (kind === 'mixed' || typeset.includes('\n') || typeset.includes('```') || typeset.includes('$$')) {
    const lead = typeset.includes('\n') || typeset.includes('```') || typeset.includes('$$') ? blockLead : '';
    return `${lead}${typeset}${typeset.includes('```') || typeset.endsWith('$$') ? '\n\n' : typeset.includes('\n') ? '\n' : ''}`;
  }
  return typeset;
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
            ['mongolian', tx('蒙文', 'Hudum')],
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
                    : lastResult.engine === 'local_latex_ocr'
                      ? tx('公式识别', 'LaTeX OCR')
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
