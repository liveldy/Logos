import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import getStroke from 'perfect-freehand';
import { CornerDownLeft, Loader2, PenTool, RotateCcw, Trash2 } from 'lucide-react';
import { api } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';

type InkPoint = [number, number, number];
type RecognizeMode = 'auto' | 'text' | 'formula';

interface Props {
  onInsert: (text: string) => void;
  onRecognized?: (text: string, kind: string) => void;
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

export const HandwritingPadIME: React.FC<Props> = ({ onInsert, onRecognized, compact = false }) => {
  const { tx } = useI18n();
  const svgRef = useRef<SVGSVGElement>(null);
  const [strokes, setStrokes] = useState<InkPoint[][]>([]);
  const [activeStroke, setActiveStroke] = useState<InkPoint[] | null>(null);
  const activeStrokeRef = useRef<InkPoint[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [mode, setMode] = useState<RecognizeMode>('auto');
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<{ text: string; kind: string } | null>(null);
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

    // Compute tight bounding box with generous margin for crisp OCR accuracy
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
    const pad = 28;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.max(80, Math.min(w, maxX + pad) - cropX);
    const cropH = Math.max(60, Math.min(h, maxY + pad) - cropY);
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
      const p2d = new Path2D(d);
      ctx.fill(p2d);
    }
    ctx.restore();
    return canvas.toDataURL('image/png');
  };

  const handleRecognize = async () => {
    if (strokes.length === 0 || busy) return;
    if (IS_PORTABLE_EDITION) {
      setErrMsg(tx('离线版暂未内置手写 OCR 模型，请切换至公式或字母输入法', 'Offline edition does not bundle handwriting OCR. Use Formula or Alpha mode.'));
      return;
    }
    const dataUrl = exportCanvasDataUrl();
    if (!dataUrl) return;
    setBusy(true);
    setErrMsg('');
    try {
      const res = await api.recognizeHandwriting(dataUrl, mode);
      const txt = (res?.text || '').trim();
      if (!txt) {
        setErrMsg(tx('未识别到清晰内容，请放大书写后重试', 'No clear characters detected. Write larger and retry.'));
        return;
      }
      setLastResult({ text: txt, kind: res.kind || mode });
      onInsert(txt);
      onRecognized?.(txt, res.kind || mode);
      setStrokes([]);
      setActiveStroke(null);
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
          ] as Array<[RecognizeMode, string]>).map(([m, label]) => (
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
            <span>{tx('鼠标、触控笔或手指在此书写文字、英文或数学公式', 'Write Chinese, English, or math formulas with mouse, stylus, or touch')}</span>
          </div>
        )}
      </div>

      {(errMsg || lastResult) && (
        <div className="hw-ime-status">
          {errMsg ? (
            <span className="hw-ime-err">{errMsg}</span>
          ) : lastResult ? (
            <span className="hw-ime-ok">
              {tx('已插入：', 'Inserted: ')}<code className="mono">{lastResult.text}</code>
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
};
