import React, { useMemo } from 'react';
import { FileWarning } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  buildResumeSheetHTML,
  extractResumeBlock,
  parseResumeDSL,
  ResumeSpec,
} from '../utils/resumeModel';

interface Props {
  code?: string;
  spec?: ResumeSpec | null;
  compactPreview?: boolean;
  className?: string;
}

export const ResumeRenderer: React.FC<Props> = ({ code, spec: specProp, compactPreview, className }) => {
  const { tx } = useI18n();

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

  if (resolved.error || !resolved.spec) {
    return (
      <div className={`resume-error-box ${className || ''}`}>
        <FileWarning size={16} color="var(--danger)" style={{ flexShrink: 0 }} />
        <span>{resolved.error || tx('无法渲染简历模板', 'Failed to render resume template')}</span>
      </div>
    );
  }

  return (
    <div className={`resume-paper-frame ${compactPreview ? 'is-compact' : ''} ${className || ''}`}>
      <div
        className="resume-paper-a4"
        dangerouslySetInnerHTML={{ __html: sheetHTML }}
      />
    </div>
  );
};
