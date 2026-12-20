import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileWarning, Move, RotateCcw } from 'lucide-react';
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
  const outerRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState<number>(FIXED_A4_WIDTH_PX);
  const [paperHeight, setPaperHeight] = useState<number>(FIXED_A4_MIN_HEIGHT_PX);
  const [zoomMode, setZoomMode] = useState<'fit' | 'custom'>('fit');
  const [customScale, setCustomScale] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<boolean>(false);
  const [pinching, setPinching] = useState<boolean>(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{
    startDist: number;
    startScale: number;
    startMidX: number;
    startMidY: number;
    origPanX: number;
    origPanY: number;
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

  const pageDims = useMemo(() => {
    const pg = resolved.spec?.meta.page;
    if (pg === 'A4-landscape') return { w: 1123, h: 794 };
    if (pg === 'card') return { w: 640, h: 400 };
    return { w: FIXED_A4_WIDTH_PX, h: FIXED_A4_MIN_HEIGHT_PX };
  }, [resolved.spec?.meta.page]);

  useEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;
    const measure = () => {
      const h = Math.max(pageDims.h, paper.scrollHeight);
      setPaperHeight(h);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(paper);
    return () => ro.disconnect();
  }, [sheetHTML, pageDims.h]);

  const availableW = Math.max(240, frameWidth - (compactPreview ? 8 : 16));
  const fitScale = Math.min(1, availableW / pageDims.w);
  const scale = zoomMode === 'fit' ? fitScale : customScale;
  const scaledW = Math.round(pageDims.w * scale);
  const scaledH = Math.round(paperHeight * scale);
  const isPanned = Math.abs(pan.x) > 1 || Math.abs(pan.y) > 1;
  const isZoomed = zoomMode === 'custom' && Math.abs(scale - fitScale) > 0.015;

  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const panRef = useRef(pan);
  panRef.current = pan;

  const clampScale = (v: number) => Math.min(2.4, Math.max(0.35, Number(v.toFixed(3))));

  useEffect(() => {
    const outerEl = outerRef.current;
    if (!outerEl) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const clampedDelta = Math.max(-140, Math.min(140, e.deltaY));
      if (Math.abs(clampedDelta) < 0.01) return;
      const factor = Math.exp(-clampedDelta * 0.0018);
      const next = clampScale(scaleRef.current * factor);
      setZoomMode('custom');
      setCustomScale(next);
    };

    const getTouchPair = (touches: TouchList) => {
      const a = touches[0];
      const b = touches[1];
      const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      const midX = (a.clientX + b.clientX) / 2;
      const midY = (a.clientY + b.clientY) / 2;
      return { dist: Math.max(12, dist), midX, midY };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        dragRef.current = null;
        setDragging(false);
        setPinching(true);
        const { dist, midX, midY } = getTouchPair(e.touches);
        pinchRef.current = {
          startDist: dist,
          startScale: scaleRef.current,
          startMidX: midX,
          startMidY: midY,
          origPanX: panRef.current.x,
          origPanY: panRef.current.y,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2 && pinchRef.current) {
        e.preventDefault();
        e.stopPropagation();
        const st = pinchRef.current;
        const { dist, midX, midY } = getTouchPair(e.touches);
        const nextScale = clampScale(st.startScale * (dist / st.startDist));
        setZoomMode('custom');
        setCustomScale(nextScale);
        setPan({
          x: st.origPanX + (midX - st.startMidX),
          y: st.origPanY + (midY - st.startMidY),
        });
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2 && pinchRef.current) {
        pinchRef.current = null;
        setPinching(false);
      }
    };

    outerEl.addEventListener('wheel', onWheel, { passive: false });
    outerEl.addEventListener('touchstart', onTouchStart, { passive: false });
    outerEl.addEventListener('touchmove', onTouchMove, { passive: false });
    outerEl.addEventListener('touchend', onTouchEnd);
    outerEl.addEventListener('touchcancel', onTouchEnd);
    return () => {
      outerEl.removeEventListener('wheel', onWheel);
      outerEl.removeEventListener('touchstart', onTouchStart);
      outerEl.removeEventListener('touchmove', onTouchMove);
      outerEl.removeEventListener('touchend', onTouchEnd);
      outerEl.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [sheetHTML]);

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
    if (pinchRef.current || pinching) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch' && !isZoomed && !isPanned) return;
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
    if (pinchRef.current || pinching) return;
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
          {tx(
            `固定${resolved.spec?.meta.page === 'A4-landscape' ? '横版 A4' : resolved.spec?.meta.page === 'card' ? '卡片' : ' A4'} · ${Math.round(scale * 100)}%（滚轮/双指缩放 · 拖动平移）`,
            `Fixed ${resolved.spec?.meta.page === 'A4-landscape' ? 'Landscape A4' : resolved.spec?.meta.page === 'card' ? 'Card' : 'A4'} · ${Math.round(scale * 100)}% (Wheel / Pinch · Drag)`,
          )}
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
        ref={outerRef}
        className={`resume-paper-scroll-outer ${isZoomed ? 'is-zoomed' : ''} ${dragging ? 'is-dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={resetView}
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
            className={`resume-paper-a4${
              resolved.spec?.meta.page === 'A4-landscape'
                ? ' is-landscape'
                : resolved.spec?.meta.page === 'card'
                  ? ' is-card'
                  : ''
            }${
              resolved.spec?.meta.header_style === 'cn_invoice' ||
              resolved.spec?.meta.header_style === 'cn_certificate' ||
              resolved.spec?.meta.template === 'honor_certificate' ||
              resolved.spec?.meta.page === 'card'
                ? ' is-full-bleed'
                : ''
            }`}
            style={{
              width: pageDims.w,
              minHeight: pageDims.h,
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
