import React, { useEffect, useState } from 'react';
import { BookOpen, Clock, Copy, FileText, GraduationCap, RefreshCw, Sparkles, X } from 'lucide-react';
import { api, loadReadingPrefs } from '../api';
import { browserLocalStore } from '../services/localStore';
import { Book, DocSummary, Document, ReadingInsightRecord } from '../types';
import { useDialog } from './DialogContext';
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
  const [wordsPerMinute, setWordsPerMinute] = useState<number>(
    () => loadReadingPrefs(null, accountKey).words_per_minute,
  );
  const [liveWords, setLiveWords] = useState<number>(0);
  const [loadedChapters, setLoadedChapters] = useState<Array<{ title: string; group_name?: string; content: string }>>([]);
  const [loadingContent, setLoadingContent] = useState<boolean>(false);
  const [estimating, setEstimating] = useState<boolean>(false);
  const [errMsg, setErrMsg] = useState<string>('');

  // Load persisted record + react to live passive tracking & WPM speed setting changes
  useEffect(() => {
    if (!target) return;
    const refresh = () => {
      setRecord(getReadingRecord(targetType, targetId, accountKey));
      setWordsPerMinute(loadReadingPrefs(null, accountKey).words_per_minute);
    };
    refresh();
    window.addEventListener(READING_INSIGHTS_CHANGED_EVENT, refresh);
    window.addEventListener('logos-reading-prefs-changed', refresh);
    return () => {
      window.removeEventListener(READING_INSIGHTS_CHANGED_EVENT, refresh);
      window.removeEventListener('logos-reading-prefs-changed', refresh);
    };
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
  const estMinutes = estimateReadingMinutes(displayWords, wordsPerMinute);
  const progressPct = Math.max(0, Math.min(100, Math.round(Number(record?.progress_pct || 0))));
  const readSeconds = Math.max(0, Math.round(Number(record?.read_seconds || 0)));
  const studyMinutes = Math.max(0, Math.round(Number(record?.study_minutes || 0)));
  const studyNote = (record?.study_note || '').trim();
  const compactBarLine = formatImmersiveStatusText(displayWords, progressPct, estMinutes, readSeconds);

  const handleEstimateStudyTime = async (force: boolean) => {
    if (isLocked) {
      dialog.toast('对象已设置密码锁定，请先解锁后再评估学习时间', 'warn');
      return;
    }
    if (!force && studyMinutes > 0) return;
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
    setEstimating(true);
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
              words_per_minute: wordsPerMinute,
              force,
            }
          : {
              target_type: 'book' as const,
              target_id: targetId,
              storage,
              title,
              chapters: loadedChapters,
              words_per_minute: wordsPerMinute,
              force,
            };
      const res = await api.estimateStudyTime(payload);
      const saved = upsertLocalReadingRecord(
        {
          ...res.item,
          progress_pct: Math.max(progressPct, res.item.progress_pct || 0),
          read_seconds: Math.max(readSeconds, res.item.read_seconds || 0),
        },
        accountKey,
      );
      setRecord(saved);
      dialog.toast(res.cached ? '已加载持久化的 AI 学习时间评估' : '已生成并保存 AI 学习时间评估', 'success');
    } catch (e: any) {
      const msg = e?.message || 'AI 学习时间评估失败';
      setErrMsg(msg);
      dialog.toast(msg, 'error');
    } finally {
      setEstimating(false);
    }
  };

  const handleCopyReport = async () => {
    const lines = [
      `# ${title} · 阅读信息`,
      `- **阅读量**：${formatReadingVolumeLabel(displayWords)}`,
      `- **阅读进度**：${progressPct}%`,
      `- **时间估计**：${formatEstReadingTime(estMinutes)}（按 ${wordsPerMinute} 字/分钟）`,
      `- **阅读时间**：${formatElapsedSeconds(readSeconds)}`,
      `- **学习时间**：${studyMinutes > 0 ? formatEstReadingTime(studyMinutes) : '尚未 AI 评估'}`,
    ];
    if (studyNote) {
      lines.push(`- **评估依据**：${studyNote}`);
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
                {targetType === 'book'
                  ? `书籍阅读信息 · ${(target as Extract<ReadingInfoTarget, { type: 'book' }>).orderedDocs.length} 章`
                  : '文档阅读信息'}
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
            <span className="reading-info-stat-label">时间估计（{wordsPerMinute} 字/分）</span>
            <strong className="reading-info-stat-value">{formatEstReadingTime(estMinutes)}</strong>
          </div>
          <div className="reading-info-stat">
            <span className="reading-info-stat-label">阅读时间</span>
            <strong className="reading-info-stat-value">{formatElapsedSeconds(readSeconds)}</strong>
          </div>
        </div>

        <div className="reading-info-compact-preview" title="阅读量/阅读进度 时间估计/阅读时间">
          <Clock size={13} />
          <span className="mono">{compactBarLine}</span>
        </div>

        <div className="reading-info-summary-box">
          <div className="reading-info-summary-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <GraduationCap size={15} color="var(--accent)" />
              <span style={{ fontWeight: 600, fontSize: 13.5 }}>学习时间</span>
              {studyMinutes > 0 && record?.study_generated_at && (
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
              {studyMinutes > 0 ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={estimating || loadingContent || isLocked}
                  onClick={() => void handleEstimateStudyTime(true)}
                >
                  <RefreshCw size={12} className={estimating ? 'spin' : undefined} />
                  {estimating ? '重新评估中…' : '重新评估'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={estimating || loadingContent || isLocked}
                  onClick={() => void handleEstimateStudyTime(false)}
                >
                  <Sparkles size={12} />
                  {estimating ? 'AI 评估中…' : 'AI 评估学习时间'}
                </button>
              )}
            </div>
          </div>

          {errMsg && <div className="reading-info-error">{errMsg}</div>}

          {studyMinutes > 0 ? (
            <div className="reading-info-study-result">
              <div className="reading-info-study-value">{formatEstReadingTime(studyMinutes)}</div>
              {studyNote && <div className="reading-info-study-note">{studyNote}</div>}
            </div>
          ) : (
            <div className="reading-info-summary-empty">
              {isLocked
                ? '当前条目处于密码锁定状态，解锁后即可由 AI 评估学习时间。'
                : '由 AI 结合正文深度、公式/代码密度及消化吸收成本，判断完整学完这部分内容所需的总学习时间，生成后自动保存。'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
