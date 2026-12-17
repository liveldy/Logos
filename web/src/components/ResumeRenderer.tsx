import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileWarning } from 'lucide-react';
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
  const [zoomMode, setZoomMode] = useState<'fit' | 'actual'>('fit');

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

  if (resolved.error || !resolved.spec) {
    return (
      <div className={`resume-error-box ${className || ''}`}>
        <FileWarning size={16} color="var(--danger)" style={{ flexShrink: 0 }} />
        <span>{resolved.error || tx('无法渲染简历模板', 'Failed to render resume template')}</span>
      </div>
    );
  }

  const availableW = Math.max(240, frameWidth - (compactPreview ? 8 : 16));
  const fitScale = Math.min(1, availableW / FIXED_A4_WIDTH_PX);
  const scale = zoomMode === 'fit' ? fitScale : 1;
  const needsScaleBar = fitScale < 0.98;
  const scaledW = Math.round(FIXED_A4_WIDTH_PX * scale);
  const scaledH = Math.round(paperHeight * scale);

  return (
    <div ref={frameRef} className={`resume-paper-frame ${compactPreview ? 'is-compact' : ''} ${className || ''}`}>
      {needsScaleBar && (
        <div className="resume-paper-zoom-bar">
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            {tx(`固定 A4 排版 · ${Math.round(scale * 100)}%`, `Fixed A4 Layout · ${Math.round(scale * 100)}%`)}
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className={`btn btn-sm ${zoomMode === 'fit' ? 'btn-primary' : ''}`}
              onClick={() => setZoomMode('fit')}
            >
              {tx('适应屏幕', 'Fit')}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${zoomMode === 'actual' ? 'btn-primary' : ''}`}
              onClick={() => setZoomMode('actual')}
            >
              1:1
            </button>
          </div>
        </div>
      )}
      <div className={`resume-paper-scroll-outer ${zoomMode === 'actual' ? 'is-scrollable' : ''}`}>
        <div
          className="resume-paper-viewport"
          style={{ width: scaledW, height: scaledH }}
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
