import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileWarning, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  buildResumeSheetHTML,
  extractResumeBlock,
  parseResumeDSL,
  ResumeSpec,
} from '../utils/resumeModel';

const FIXED_A4_WIDTH_PX = 794;
const FIXED_A4_MIN_HEIGHT_PX = 1123;

interface Props {
  code?: string;
  spec?: ResumeSpec | null;
  compactPreview?: boolean;
  className?: string;
}

export const ResumeRenderer: React.FC<Props> = ({ code, spec: specProp, compactPreview, className }) => {
  const { tx } = useI18n();
  const frameRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState<number>(FIXED_A4_WIDTH_PX);
  const [paperHeight, setPaperHeight] = useState<number>(FIXED_A4_MIN_HEIGHT_PX);
  const [zoomMode, setZoomMode] = useState<'fit' | 'custom'>('fit');
  const [customScale, setCustomScale] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<boolean>(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const resolved = useMemo(() => {
    if (specProp) {
      return { spec: specProp, error: '' };
    }
    const raw = String(code || '').trim();
    if (!raw) {
      return { spec: null, error: tx('简历内容为空', 'Resume content is empty') };
    }
    const ex = extractResumeBlock(raw);
    if (ex.isResume) {
      if (ex.error) return { spec: null, error: ex.error };
      const parsed = parseResumeDSL(ex.body, true);
      return { spec: parsed.spec, error: parsed.error || '' };
    }
    const parsed = parseResumeDSL(raw, true);
    return { spec: parsed.spec, error: parsed.error || '' };
  }, [code, specProp, tx]);

  const sheetHTML = useMemo(() => {
    if (!resolved.spec) return '';
    return buildResumeSheetHTML(resolved.spec);
  }, [resolved.spec]);

  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setFrameWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;
    const measure = () => {
      const h = Math.max(FIXED_A4_MIN_HEIGHT_PX, paper.scrollHeight);
      setPaperHeight(h);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(paper);
    return () => ro.disconnect();
  }, [sheetHTML]);

  const availableW = Math.max(240, frameWidth - (compactPreview ? 8 : 16));
  const fitScale = Math.min(1, availableW / FIXED_A4_WIDTH_PX);
  const scale = zoomMode === 'fit' ? fitScale : customScale;
  const scaledW = Math.round(FIXED_A4_WIDTH_PX * scale);
  const scaledH = Math.round(paperHeight * scale);
  const isPanned = Math.abs(pan.x) > 1 || Math.abs(pan.y) > 1;

  const setStepScale = useCallback(
    (delta: number) => {
      const base = zoomMode === 'fit' ? fitScale : customScale;
      const next = Math.min(2.2, Math.max(0.35, Number((base + delta).toFixed(2))));
      setZoomMode('custom');
      setCustomScale(next);
    },
    [zoomMode, fitScale, customScale],
  );

  const resetView = useCallback(() => {
    setZoomMode('fit');
    setPan({ x: 0, y: 0 });
  }, []);

  if (resolved.error || !resolved.spec) {
    return (
      <div className={`resume-error-box ${className || ''}`}>
        <FileWarning size={16} color="var(--danger)" style={{ flexShrink: 0 }} />
        <span>{resolved.error || tx('无法渲染简历模板', 'Failed to render resume template')}</span>
      </div>
    );
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('a, button, input')) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) >= 3) {
      st.moved = true;
      setDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }
    if (st.moved) {
      setPan({ x: st.origX + dx, y: st.origY + dy });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (st && st.pointerId === e.pointerId) {
      if (st.moved) {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {}
      }
      dragRef.current = null;
      setDragging(false);
    }
  };

  return (
    <div ref={frameRef} className={`resume-paper-frame ${compactPreview ? 'is-compact' : ''} ${className || ''}`}>
      <div className="resume-paper-zoom-bar">
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Move size={12} />
          {tx(`固定 A4 · ${Math.round(scale * 100)}%（支持拖动与放缩）`, `Fixed A4 · ${Math.round(scale * 100)}% (Drag & Zoom)`)}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${zoomMode === 'fit' && !isPanned ? 'btn-primary' : ''}`}
            onClick={resetView}
            title={tx('恢复自适应宽度与居中位置', 'Fit width & reset position')}
          >
            {tx('适应', 'Fit')}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-icon"
            onClick={() => setStepScale(-0.15)}
            title={tx('缩小', 'Zoom out')}
            aria-label={tx('缩小', 'Zoom out')}
          >
            <ZoomOut size={13} />
          </button>
          <input
            type="range"
            min={35}
            max={220}
            step={5}
            value={Math.round(scale * 100)}
            onChange={(e) => {
              setZoomMode('custom');
              setCustomScale(Number(e.target.value) / 100);
            }}
            style={{ width: 76, accentColor: 'var(--accent)', cursor: 'pointer' }}
            aria-label={tx('简历缩放比例', 'Resume zoom percentage')}
          />
          <button
            type="button"
            className="btn btn-sm btn-icon"
            onClick={() => setStepScale(0.15)}
            title={tx('放大', 'Zoom in')}
            aria-label={tx('放大', 'Zoom in')}
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${zoomMode === 'custom' && Math.abs(customScale - 1) < 0.02 ? 'btn-primary' : ''}`}
            onClick={() => {
              setZoomMode('custom');
              setCustomScale(1);
            }}
          >
            1:1
          </button>
          {isPanned && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setPan({ x: 0, y: 0 })}
              title={tx('重置拖动位置', 'Reset pan')}
            >
              <RotateCcw size={12} /> {tx('归位', 'Center')}
            </button>
          )}
        </div>
      </div>

      <div
        className={`resume-paper-scroll-outer ${zoomMode === 'custom' && scaledW > availableW ? 'is-scrollable' : ''} ${dragging ? 'is-dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => setPan({ x: 0, y: 0 })}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setStepScale(e.deltaY < 0 ? 0.1 : -0.1);
          }
        }}
      >
        <div
          className="resume-paper-viewport"
          style={{
            width: Math.max(scaledW, 200),
            height: scaledH,
            transform: `translate(${pan.x}px, ${pan.y}px)`,
          }}
        >
          <div
            ref={paperRef}
            className="resume-paper-a4"
            style={{
              width: FIXED_A4_WIDTH_PX,
              minHeight: FIXED_A4_MIN_HEIGHT_PX,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
            dangerouslySetInnerHTML={{ __html: sheetHTML }}
          />
        </div>
      </div>
    </div>
  );
};
