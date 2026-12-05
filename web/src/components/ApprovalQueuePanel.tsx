import React, { useState } from 'react';
import { Check, Edit3, Eye, ShieldAlert, X } from 'lucide-react';
import { Proposal } from '../types';
import { MarkdownLatexView } from './MarkdownLatexView';

interface CardProps {
  proposal: Proposal;
  theme: 'dark' | 'light';
  onApprove: (id: string, editedContent?: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
}

const ACTION_LABELS: Record<string, { label: string; cls: string }> = {
  create: { label: '创建文档', cls: 'badge-ok' },
  update: { label: '修改文档', cls: 'badge-warn' },
  move: { label: '移动 / 重命名', cls: 'badge-ok' },
  batch_move: { label: '批量移动 / 重命名', cls: 'badge-ok' },
  delete: { label: '删除文档', cls: 'badge-danger' },
  book_create: { label: '创建书籍', cls: 'badge-ok' },
  book_update: { label: '修改书籍', cls: 'badge-warn' },
  book_delete: { label: '删除书籍', cls: 'badge-danger' },
  archive: { label: '文档归档', cls: 'badge-warn' },
  book_archive: { label: '书籍归档', cls: 'badge-warn' },
};

interface MovePreviewItem {
  doc_id?: string;
  old_path?: string;
  old_title?: string;
  book_id?: string;
  group_name?: string;
  new_path?: string;
  title?: string;
}

function parseMoveProposalItems(raw: string): MovePreviewItem[] {
  try {
    const parsed = JSON.parse(raw || '{}');
    if (Array.isArray(parsed?.items)) return parsed.items;
    if (parsed && typeof parsed === 'object' && (parsed.doc_id || parsed.new_path || parsed.title || parsed.book_id !== undefined)) {
      return [parsed];
    }
  } catch {
    // ignore malformed preview JSON
  }
  return [];
}

class ProposalCardBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="proposal-card" style={{ padding: 10, fontSize: 12.5, color: 'var(--text-muted)' }}>
          变更提案渲染异常，已自动隔离保护页面其余功能。
        </div>
      );
    }
    return this.props.children;
  }
}

const ProposalCardInner: React.FC<CardProps> = ({ proposal, theme, onApprove, onReject }) => {
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'diff' | 'preview' | 'edit'>('diff');
  const [draft, setDraft] = useState(proposal.new_content || '');
  const meta = ACTION_LABELS[proposal.action] || { label: proposal.action || '文档变更', cls: 'badge-warn' };
  const isMoveAction = proposal.action === 'move' || proposal.action === 'batch_move';
  const moveItems = isMoveAction ? parseMoveProposalItems(proposal.new_content || '') : [];

  const handleApprove = async () => {
    setBusy(true);
    try {
      await onApprove(proposal.id, mode === 'edit' ? draft : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    try {
      await onReject(proposal.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="proposal-card">
      <div className="tool-card-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <ShieldAlert size={15} color="var(--accent)" />
          <span className={`badge ${meta.cls}`}>{meta.label}</span>
          <span className="mono" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {proposal.path}
          </span>
        </div>
        <span
          className={`badge ${
            proposal.status === 'approved'
              ? 'badge-ok'
              : proposal.status === 'rejected'
                ? 'badge-danger'
                : 'badge-warn'
          }`}
        >
          {proposal.status === 'pending' ? '等待允许' : proposal.status === 'approved' ? '已允许执行' : '已拒绝'}
        </span>
      </div>

      <div style={{ padding: '8px 12px', fontSize: 12.5, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>
        <strong style={{ color: 'var(--text)' }}>说明：</strong>
        {proposal.reason || '助手请求变更知识库'}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderBottom: '1px solid var(--border)' }}>
        <button className={`btn btn-sm ${mode === 'diff' ? 'btn-primary' : ''}`} onClick={() => setMode('diff')}>
          源码 Diff
        </button>
        {proposal.action !== 'delete' && proposal.action !== 'book_delete' && (
          <>
            <button className={`btn btn-sm ${mode === 'preview' ? 'btn-primary' : ''}`} onClick={() => setMode('preview')}>
              <Eye size={13} /> 渲染预览
            </button>
            {proposal.status === 'pending' && (
              <button className={`btn btn-sm ${mode === 'edit' ? 'btn-primary' : ''}`} onClick={() => setMode('edit')}>
                <Edit3 size={13} /> 编辑后执行
              </button>
            )}
          </>
        )}
      </div>

      {mode === 'diff' && (
        <div className="proposal-diff">
          {(proposal.diff_preview || '').split('\n').map((line, i) => (
            <div
              key={i}
              className={line.startsWith('+ ') ? 'diff-add' : line.startsWith('- ') ? 'diff-del' : undefined}
            >
              {line || ' '}
            </div>
          ))}
        </div>
      )}

      {mode === 'preview' && (
        <div style={{ padding: 12, maxHeight: 260, overflowY: 'auto' }}>
          {isMoveAction && moveItems.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
              {moveItems.map((it, idx) => (
                <div key={idx} style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-panel)' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text)' }}>
                    {it.old_title || it.old_path || it.doc_id || `文档 #${idx + 1}`}
                    {it.title && it.title !== it.old_title ? ` → ${it.title}` : ''}
                  </div>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                    {it.old_path || '(原路径)'} → {it.new_path || (it.book_id === '' ? '未归属独立目录' : it.book_id === '__KEEP__' ? '保持原路径' : `书籍 ${it.book_id}`)}
                    {it.group_name && it.group_name !== '__KEEP__' ? ` · 分组 [${it.group_name}]` : ''}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <MarkdownLatexView content={proposal.new_content || ''} theme={theme} />
          )}
        </div>
      )}

      {mode === 'edit' && (
        <div style={{ padding: 10 }}>
          <textarea
            className="textarea mono"
            rows={9}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </div>
      )}

      {proposal.status === 'pending' && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '8px 12px', borderTop: '1px solid var(--border)' }}>
          <button className="btn btn-sm btn-danger" disabled={busy} onClick={handleReject}>
            <X size={14} /> 拒绝
          </button>
          <button className="btn btn-sm btn-ok" disabled={busy} onClick={handleApprove}>
            <Check size={14} /> {mode === 'edit' ? '保存编辑并允许' : '允许执行'}
          </button>
        </div>
      )}
    </div>
  );
};

export const ProposalCard: React.FC<CardProps> = (props) => (
  <ProposalCardBoundary>
    <ProposalCardInner {...props} />
  </ProposalCardBoundary>
);

interface ModalProps {
  proposals: Proposal[];
  theme: 'dark' | 'light';
  onClose: () => void;
  onApprove: (id: string, editedContent?: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
}

export const ApprovalQueueModal: React.FC<ModalProps> = ({
  proposals,
  theme,
  onClose,
  onApprove,
  onReject,
}) => {
  return (
    <div className="modal-backdrop">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldAlert size={18} color="var(--accent)" />
            <h3 style={{ margin: 0 }}>变更审批</h3>
          </div>
          <button className="btn btn-icon" onClick={onClose} title="关闭" aria-label="关闭">
            <X size={16} />
          </button>
        </div>
        {proposals.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>暂无变更提案记录</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {proposals.map((p) => (
              <ProposalCard
                key={p.id}
                proposal={p}
                theme={theme}
                onApprove={onApprove}
                onReject={onReject}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
