import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Edit3, Eye, Loader2, MessageSquare, Send, Trash2 } from 'lucide-react';
import { api } from '../api';
import { formatChinaDateTime } from '../utils/chinaTime';
import { CloudUser, ShareComment, ShareItem } from '../types';
import { useI18n } from '../i18n';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';

interface ShareCommentsSectionProps {
  item: ShareItem;
  chapterIdx?: number;
  theme: 'dark' | 'light';
  cloudUser: CloudUser | null;
  refreshSignal?: number;
  onRequireAuth: () => void;
  onCommentCountChange?: (count: number) => void;
}

export const ShareCommentsSection: React.FC<ShareCommentsSectionProps> = ({
  item,
  chapterIdx = -1,
  theme,
  cloudUser,
  refreshSignal = 0,
  onRequireAuth,
  onCommentCountChange,
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const [comments, setComments] = useState<ShareComment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [draft, setDraft] = useState<string>('');
  const [composerTab, setComposerTab] = useState<'write' | 'preview'>('write');
  const [bindChapter, setBindChapter] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const countCbRef = useRef(onCommentCountChange);
  countCbRef.current = onCommentCountChange;

  const chapterTitle =
    item.kind === 'book' && chapterIdx >= 0
      ? item.book_meta?.chapters?.[chapterIdx]?.title || `第 ${chapterIdx + 1} 章`
      : '';

  const loadComments = useCallback(
    async (silent = false, signal?: AbortSignal) => {
      if (!item.id) return;
      if (!silent) setLoading(true);
      try {
        const list = await api.listShareComments(item.id, signal);
        setComments(list);
        countCbRef.current?.(list.length);
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
        if (!silent) {
          dialog.toast(e?.message || '加载评论列表失败', 'error');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [item.id, dialog],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadComments(false, ctrl.signal);
    return () => ctrl.abort();
  }, [item.id, loadComments]);

  useEffect(() => {
    if (refreshSignal <= 0) return;
    const ctrl = new AbortController();
    void loadComments(true, ctrl.signal);
    return () => ctrl.abort();
  }, [refreshSignal, loadComments]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!cloudUser) {
      onRequireAuth();
      return;
    }
    const content = draft.trim();
    if (!content) {
      dialog.toast('请输入评论内容', 'warn');
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.addShareComment(item.id, {
        content,
        chapter_idx: item.kind === 'book' && bindChapter && chapterIdx >= 0 ? chapterIdx : -1,
      });
      setComments((prev) => {
        const next = [...prev, created];
        countCbRef.current?.(next.length);
        return next;
      });
      setDraft('');
      setComposerTab('write');
      dialog.toast('评论已发布', 'success');
    } catch (err: any) {
      dialog.toast(err?.message || '发表评论失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (comment: ShareComment) => {
    const ok = await dialog.confirm({
      title: '删除评论',
      message: '确认永久删除这条评论吗？',
      danger: true,
      confirmText: '确认删除',
    });
    if (!ok) return;
    setDeletingId(comment.id);
    try {
      await api.deleteShareComment(item.id, comment.id);
      setComments((prev) => {
        const next = prev.filter((c) => c.id !== comment.id);
        countCbRef.current?.(next.length);
        return next;
      });
      dialog.toast('已删除评论', 'success');
    } catch (err: any) {
      dialog.toast(err?.message || '删除评论失败', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const formatCommentTime = (ts: string) => {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return ts;
    return formatChinaDateTime(d, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <section className="share-comments-section" aria-label={tx('评论讨论区', 'Comments')}>
      <div className="share-comments-head">
        <div className="share-comments-title">
          <MessageSquare size={15} color="var(--accent)" />
          <span>{tx('评论讨论', 'Comments')}</span>
          <span className="share-comments-count">{comments.length}</span>
        </div>
        <span className="share-comments-spec-chip">{tx('支持 Logos Markdown', 'Logos Markdown Supported')}</span>
      </div>

      {cloudUser ? (
        <form className="share-comment-composer" onSubmit={(e) => void handleSubmit(e)}>
          <div className="share-comment-composer-bar">
            <div className="share-comment-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={composerTab === 'write'}
                className={`share-comment-tab ${composerTab === 'write' ? 'active' : ''}`}
                onClick={() => setComposerTab('write')}
              >
                <Edit3 size={12} /> {tx('编辑', 'Write')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={composerTab === 'preview'}
                className={`share-comment-tab ${composerTab === 'preview' ? 'active' : ''}`}
                onClick={() => setComposerTab('preview')}
              >
                <Eye size={12} /> {tx('预览', 'Preview')}
              </button>
            </div>
            {item.kind === 'book' && chapterTitle && (
              <label className="share-comment-chapter-toggle">
                <input
                  type="checkbox"
                  checked={bindChapter}
                  onChange={(e) => setBindChapter(e.target.checked)}
                />
                <span>{tx('关联章节：', 'Chapter: ')}{chapterTitle}</span>
              </label>
            )}
          </div>

          {composerTab === 'write' ? (
            <textarea
              className="share-comment-input"
              data-ime-area="editor"
              rows={4}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !submitting) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder={tx(
                '输入 Logos 规范的 Markdown 评论（支持 LaTeX 公式 $...$ / $$...$$、表格、代码块与 Mermaid / MathPlot 图表），Ctrl+Enter 发送...',
                'Write a comment in Logos Markdown ($...$, tables, code blocks, diagrams), Ctrl+Enter to post...',
              )}
            />
          ) : (
            <div className="share-comment-preview">
              {draft.trim() ? (
                <MarkdownLatexView content={draft} theme={theme} />
              ) : (
                <div className="share-comment-preview-empty">{tx('暂无预览内容', 'Nothing to preview')}</div>
              )}
            </div>
          )}

          <div className="share-comment-composer-foot">
            <span className="share-comment-shortcut">{tx('Ctrl + Enter 快速发送', 'Ctrl + Enter to post')}</span>
            <button
              type="submit"
              className="btn btn-sm btn-primary"
              disabled={submitting || !draft.trim()}
            >
              {submitting ? <Loader2 size={13} className="spin" /> : <Send size={13} />}
              <span>{submitting ? tx('发送中...', 'Posting...') : tx('发表评论', 'Post Comment')}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="share-comment-auth-cta">
          <span>{tx('登录后即可使用 Logos Markdown 发表评论与学术讨论', 'Sign in to post Markdown & LaTeX comments')}</span>
          <button type="button" className="btn btn-sm btn-primary" onClick={onRequireAuth}>
            {tx('登录账号', 'Sign In')}
          </button>
        </div>
      )}

      {loading ? (
        <div className="share-comments-loading">
          <Loader2 size={16} className="spin" color="var(--accent)" />
          <span>{tx('加载评论中...', 'Loading comments...')}</span>
        </div>
      ) : comments.length === 0 ? (
        <div className="share-comments-empty">{tx('暂无评论', 'No comments yet')}</div>
      ) : (
        <div className="share-comments-list">
          {comments.map((c) => {
            const canDelete =
              !!cloudUser && (cloudUser.id === c.author_id || cloudUser.id === item.author_id);
            const chLabel =
              item.kind === 'book' && c.chapter_idx >= 0
                ? item.book_meta?.chapters?.[c.chapter_idx]?.title || `Ch. ${c.chapter_idx + 1}`
                : '';
            const initial = (c.author_name || 'U').trim().slice(0, 1).toUpperCase();
            return (
              <article key={c.id} className="share-comment-card">
                <header className="share-comment-meta">
                  <div className="share-comment-author">
                    <span className="share-comment-avatar">{initial}</span>
                    <span className="share-comment-name">{c.author_name || tx('Logos 用户', 'Logos User')}</span>
                    {c.author_id === item.author_id && (
                      <span className="share-comment-owner-pill">{tx('作者', 'Author')}</span>
                    )}
                    {chLabel && <span className="badge">{chLabel}</span>}
                  </div>
                  <div className="share-comment-right">
                    <time className="share-comment-time">{formatCommentTime(c.created_at)}</time>
                    {canDelete && (
                      <button
                        type="button"
                        className="btn btn-xs btn-icon"
                        title={tx('删除评论', 'Delete comment')}
                        aria-label={tx('删除评论', 'Delete comment')}
                        disabled={deletingId === c.id}
                        onClick={() => void handleDelete(c)}
                      >
                        {deletingId === c.id ? (
                          <Loader2 size={12} className="spin" />
                        ) : (
                          <Trash2 size={12} />
                        )}
                      </button>
                    )}
                  </div>
                </header>
                <div className="share-comment-body">
                  <MarkdownLatexView content={c.content} theme={theme} />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
