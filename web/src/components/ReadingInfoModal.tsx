import React, { useEffect, useState } from 'react';
import { BookOpen, Clock, Copy, FileText, RefreshCw, Sparkles, X } from 'lucide-react';
import { api } from '../api';
import { browserLocalStore } from '../services/localStore';
import { Book, DocSummary, Document, ReadingInsightRecord } from '../types';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';
import {
  countReadableWords,
  estimateReadingMinutes,
  formatElapsedSeconds,
  formatEstReadingTime,
  formatImmersiveStatusText,
  formatReadingVolumeLabel,
  getReadingRecord,
  READING_INSIGHTS_CHANGED_EVENT,
  upsertLocalReadingRecord,
} from '../utils/readingStore';

export type ReadingInfoTarget =
  | { type: 'doc'; doc: DocSummary; liveContent?: string }
  | { type: 'book'; book: Book; orderedDocs: DocSummary[] };

interface ReadingInfoModalProps {
  target: ReadingInfoTarget | null;
  activeDocId?: string;
  activeDocContent?: string;
  accountKey?: string;
  theme: 'dark' | 'light';
  onClose: () => void;
}

export const ReadingInfoModal: React.FC<ReadingInfoModalProps> = ({
  target,
  activeDocId,
  activeDocContent,
  accountKey,
  theme,
  onClose,
}) => {
  const dialog = useDialog();
  const targetType = target?.type || 'doc';
  const targetId = target ? (target.type === 'doc' ? target.doc.id : target.book.id) : '';
  const storage: 'local' | 'cloud' = target
    ? ((target.type === 'doc' ? target.doc.storage : target.book.storage) || 'local')
    : 'local';
  const isLocked = target
    ? Boolean(target.type === 'doc' ? target.doc.locked : target.book.locked)
    : false;
  const title = target
    ? target.type === 'doc'
      ? target.doc.title
      : target.book.title
    : '';

  const [record, setRecord] = useState<ReadingInsightRecord | null>(null);
  const [liveWords, setLiveWords] = useState<number>(0);
  const [loadedChapters, setLoadedChapters] = useState<Array<{ title: string; group_name?: string; content: string }>>([]);
  const [loadingContent, setLoadingContent] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [errMsg, setErrMsg] = useState<string>('');

  // Load persisted record + react to live passive tracking updates
  useEffect(() => {
    if (!target) return;
    const refresh = () => {
      setRecord(getReadingRecord(targetType, targetId, accountKey));
    };
    refresh();
    window.addEventListener(READING_INSIGHTS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(READING_INSIGHTS_CHANGED_EVENT, refresh);
  }, [target, targetType, targetId, accountKey]);

  // Compute accurate readable word count across target doc or book chapters
  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    setErrMsg('');
    if (isLocked) {
      setLiveWords(0);
      setLoadedChapters([]);
      setLoadingContent(false);
      return;
    }

    const fetchDocByStorage = async (id: string, docStorage: 'local' | 'cloud'): Promise<Document> => {
      return docStorage === 'cloud' ? api.getCloudDoc(id) : browserLocalStore.getDoc(id);
    };

    if (target.type === 'doc') {
      if (typeof target.liveContent === 'string') {
        const w = countReadableWords(target.liveContent);
        setLiveWords(w);
        setLoadedChapters([{ title: target.doc.title, group_name: target.doc.group_name, content: target.liveContent }]);
        setLoadingContent(false);
        return;
      }
      if (target.doc.id === activeDocId && typeof activeDocContent === 'string') {
        const w = countReadableWords(activeDocContent);
        setLiveWords(w);
        setLoadedChapters([{ title: target.doc.title, group_name: target.doc.group_name, content: activeDocContent }]);
        setLoadingContent(false);
        return;
      }
      setLiveWords(Math.max(0, Number(target.doc.word_count || 0)));
      setLoadingContent(true);
      void fetchDocByStorage(target.doc.id, storage)
        .then((full) => {
          if (cancelled) return;
          const w = countReadableWords(full.content || '');
          setLiveWords(w);
          setLoadedChapters([{ title: full.title || target.doc.title, group_name: full.group_name, content: full.content || '' }]);
        })
        .catch(() => {
          if (!cancelled) {
            setLiveWords(Math.max(0, Number(target.doc.word_count || 0)));
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingContent(false);
        });
      return () => {
        cancelled = true;
      };
    }

    // Book: compute sum baseline first then fetch chapters concurrently
    const list = target.orderedDocs || [];
    const fallbackTotal = list.reduce((acc, d) => acc + Math.max(0, Number(d.word_count || 0)), 0);
    setLiveWords(fallbackTotal);
    if (list.length === 0) {
      setLoadedChapters([]);
      setLoadingContent(false);
      return;
    }
    setLoadingContent(true);
    const loadAllChapters = async () => {
      const results: Array<{ title: string; group_name?: string; content: string }> = new Array(list.length);
      let cursor = 0;
      const workers = Array.from({ length: Math.min(4, list.length) }, async () => {
        while (cursor < list.length && !cancelled) {
          const idx = cursor;
          cursor += 1;
          const item = list[idx];
          if (item.id === activeDocId && typeof activeDocContent === 'string') {
            results[idx] = { title: item.title, group_name: item.group_name, content: activeDocContent };
            continue;
          }
          try {
            const full = await fetchDocByStorage(item.id, item.storage || storage);
            results[idx] = { title: full.title || item.title, group_name: full.group_name || item.group_name, content: full.content || '' };
          } catch {
            results[idx] = { title: item.title, group_name: item.group_name, content: '' };
          }
        }
      });
      await Promise.all(workers);
      if (cancelled) return;
      const valid = results.filter(Boolean);
      const exactWords = valid.reduce((acc, ch) => acc + countReadableWords(ch.content || ''), 0);
      setLoadedChapters(valid);
      if (exactWords > 0 || fallbackTotal === 0) {
        setLiveWords(exactWords);
      }
      setLoadingContent(false);
    };
    void loadAllChapters();
    return () => {
      cancelled = true;
    };
  }, [target, activeDocId, activeDocContent, isLocked, storage]);

  if (!target) return null;

  const displayWords = liveWords > 0 ? liveWords : Number(record?.summary_words || 0);
  const estMinutes = displayWords > 0 ? estimateReadingMinutes(displayWords) : Number(record?.summary_est_minutes || 1);
  const progressPct = Math.max(0, Math.min(100, Math.round(Number(record?.progress_pct || 0))));
  const readSeconds = Math.max(0, Math.round(Number(record?.read_seconds || 0)));
  const summaryText = (record?.ai_summary || '').trim();
  const compactBarLine = formatImmersiveStatusText(displayWords, progressPct, estMinutes, readSeconds);

  const handleGenerate = async (force: boolean) => {
    if (isLocked) {
      dialog.toast('对象已设置密码锁定，请先解锁后再生成阅读摘要', 'warn');
      return;
    }
    if (!force && summaryText) return;
    if (loadingContent) {
      dialog.toast('正在统计正文内容，请稍候', 'info');
      return;
    }
    if (targetType === 'book' && loadedChapters.length === 0) {
      dialog.toast('当前书籍暂无可分析章节正文', 'warn');
      return;
    }
    if (targetType === 'doc' && loadedChapters.length === 0 && displayWords === 0) {
      dialog.toast('当前文档暂无正文内容', 'warn');
      return;
    }
    setGenerating(true);
    setErrMsg('');
    try {
      const payload =
        targetType === 'doc'
          ? {
              target_type: 'doc' as const,
              target_id: targetId,
              storage,
              title,
              content: loadedChapters[0]?.content ?? activeDocContent ?? '',
              force,
            }
          : {
              target_type: 'book' as const,
              target_id: targetId,
              storage,
              title,
              chapters: loadedChapters,
              force,
            };
      const res = await api.generateReadingSummary(payload);
      const saved = upsertLocalReadingRecord(
        {
          ...res.item,
          progress_pct: Math.max(progressPct, res.item.progress_pct || 0),
          read_seconds: Math.max(readSeconds, res.item.read_seconds || 0),
        },
        accountKey,
      );
      setRecord(saved);
      dialog.toast(res.cached ? '已加载持久化 AI 阅读摘要' : '已生成并保存 AI 阅读摘要', 'success');
    } catch (e: any) {
      const msg = e?.message || 'AI 阅读摘要生成失败';
      setErrMsg(msg);
      dialog.toast(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyReport = async () => {
    const lines = [
      `# ${title} · 阅读信息`,
      `- **阅读量**：${formatReadingVolumeLabel(displayWords)}`,
      `- **阅读进度**：${progressPct}%`,
      `- **时间估计**：${formatEstReadingTime(estMinutes)}`,
      `- **阅读时间**：${formatElapsedSeconds(readSeconds)}`,
    ];
    if (summaryText) {
      lines.push('', summaryText);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      dialog.toast('已复制固定格式阅读信息', 'success');
    } catch {
      dialog.toast('复制失败，请手动选中复制', 'error');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card reading-info-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reading-info-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span className="reading-info-icon">
              {targetType === 'book' ? <BookOpen size={17} /> : <FileText size={17} />}
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="reading-info-kicker">
                {targetType === 'book' ? `书籍阅读信息 · ${(target as Extract<ReadingInfoTarget, { type: 'book' }>).orderedDocs.length} 章` : '文档阅读信息'}
              </div>
              <h3 className="reading-info-title" title={title}>{title}</h3>
            </div>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} title="关闭" aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <div className="reading-info-grid">
          <div className="reading-info-stat">
            <span className="reading-info-stat-label">阅读量</span>
            <strong className="reading-info-stat-value">
              {loadingContent && displayWords === 0 ? '统计中…' : formatReadingVolumeLabel(displayWords)}
            </strong>
          </div>
          <div className="reading-info-stat">
            <span className="reading-info-stat-label">阅读进度</span>
            <strong className="reading-info-stat-value">{progressPct}%</strong>
            <div className="reading-info-progress-track" aria-hidden="true">
              <div className="reading-info-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
          <div className="reading-info-stat">
            <span className="reading-info-stat-label">时间估计</span>
            <strong className="reading-info-stat-value">{formatEstReadingTime(estMinutes)}</strong>
          </div>
          <div className="reading-info-stat">
            <span className="reading-info-stat-label">阅读时间</span>
            <strong className="reading-info-stat-value">{formatElapsedSeconds(readSeconds)}</strong>
          </div>
        </div>

        <div className="reading-info-compact-preview" title="沉浸模式底部状态栏显示格式：阅读量/阅读进度 时间估计/阅读时间">
          <Clock size={13} />
          <span className="mono">{compactBarLine}</span>
        </div>

        <div className="reading-info-summary-box">
          <div className="reading-info-summary-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={14} color="var(--accent)" />
              <span style={{ fontWeight: 600, fontSize: 13 }}>AI 阅读摘要</span>
              {summaryText && record?.summary_generated_at && (
                <span className="reading-info-saved-tag">已自动保存</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void handleCopyReport()}
                title="复制固定格式阅读信息"
              >
                <Copy size={12} /> 复制
              </button>
              {summaryText ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={generating || loadingContent || isLocked}
                  onClick={() => void handleGenerate(true)}
                >
                  <RefreshCw size={12} className={generating ? 'spin' : undefined} />
                  {generating ? '重新生成中…' : '重新生成'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={generating || loadingContent || isLocked}
                  onClick={() => void handleGenerate(false)}
                >
                  <Sparkles size={12} />
                  {generating ? '生成中…' : '生成 AI 摘要'}
                </button>
              )}
            </div>
          </div>

          {errMsg && <div className="reading-info-error">{errMsg}</div>}

          {summaryText ? (
            <div className="reading-info-summary-body">
              <MarkdownLatexView content={summaryText} theme={theme} />
            </div>
          ) : (
            <div className="reading-info-summary-empty">
              {isLocked
                ? '当前条目处于密码锁定状态，解锁后即可查看完整字数统计并生成 AI 阅读摘要。'
                : '点击「生成 AI 摘要」将按固定结构生成并自动持久化保存，后续打开直接秒开无需重复生成。'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
