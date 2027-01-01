import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatChinaDateTime } from '../utils/chinaTime';
import {
  Bot,
  Check,
  FileDown,
  FilePlus,
  GitPullRequest,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api, handlePDFExportDelivery } from '../api';
import {
  Book,
  CloudUser,
  CollabProject,
  CollabProjectDetail,
  DocSummary,
  FeatureModelRoute,
  FriendEntry,
} from '../types';
import { useDialog } from './DialogContext';
import { CustomSelect } from './CustomSelect';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import { MarkdownLatexView } from './MarkdownLatexView';
import { ModelRoutePicker } from './ModelRoutePicker';
import { useI18n } from '../i18n';

interface Props {
  cloudUser: CloudUser | null;
  theme: 'dark' | 'light';
  docs: DocSummary[];
  books: Book[];
  prefillFriendId?: string;
  onConsumePrefillFriend?: () => void;
  onRequireAuth: () => void;
  onOpenFriends?: () => void;
  onKBRefresh?: () => void;
}

function renderSimpleDiff(baseText: string, proposedText: string): Array<{ kind: 'same' | 'add' | 'del'; text: string }> {
  const baseLines = baseText.replace(/\r\n/g, '\n').split('\n');
  const nextLines = proposedText.replace(/\r\n/g, '\n').split('\n');
  const baseSet = new Set(baseLines);
  const nextSet = new Set(nextLines);
  const out: Array<{ kind: 'same' | 'add' | 'del'; text: string }> = [];
  for (const l of baseLines) {
    if (!nextSet.has(l)) out.push({ kind: 'del', text: l });
  }
  for (const l of nextLines) {
    if (baseSet.has(l)) out.push({ kind: 'same', text: l });
    else out.push({ kind: 'add', text: l });
  }
  return out;
}

export const CollabPanel: React.FC<Props> = ({
  cloudUser,
  theme,
  docs,
  books,
  prefillFriendId,
  onConsumePrefillFriend,
  onRequireAuth,
  onOpenFriends,
  onKBRefresh,
}) => {
  const dialog = useDialog();
  const { tx } = useI18n();

  const [projects, setProjects] = useState<CollabProject[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [activeId, setActiveId] = useState('');
  const [detail, setDetail] = useState<CollabProjectDetail | null>(null);
  const [subTab, setSubTab] = useState<'editor' | 'proposals' | 'comments' | 'ai_room'>('editor');
  const [loadingList, setLoadingList] = useState(false);

  // Create Project form
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [targetKind, setTargetKind] = useState<'new_book' | 'book' | 'doc'>('new_book');
  const [targetId, setTargetId] = useState('');
  const [newAiPolicy, setNewAiPolicy] = useState<'all_members' | 'editors_only' | 'owner_only'>('all_members');
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Collaborative editor state
  const [activeDocId, setActiveDocId] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftDirty, setDraftDirty] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);

  // Invite friend inside active project
  const [inviteFriendId, setInviteFriendId] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'reviewer' | 'viewer'>('editor');

  // Discussion & Multi-AI state
  const [msgDraft, setMsgDraft] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [modelRoute, setModelRoute] = useState<FeatureModelRoute>(() => ({}));
  const [commentDraft, setCommentDraft] = useState('');
  const [anchorDraft, setAnchorDraft] = useState('');

  const loadAll = useCallback(async () => {
    if (!cloudUser) return;
    setLoadingList(true);
    try {
      const [pList, fOv] = await Promise.all([
        api.listCollabProjects(),
        api.getFriendsOverview().catch(() => null),
      ]);
      setProjects(pList);
      if (fOv?.friends) setFriends(fOv.friends);
      if (!activeId && pList.length > 0) setActiveId(pList[0].id);
    } catch (e: any) {
      dialog.toast(e?.message || tx('加载协作项目失败', 'Failed to load collaboration projects'), 'error');
    } finally {
      setLoadingList(false);
    }
  }, [cloudUser?.id]);

  const loadDetail = useCallback(
    async (id: string) => {
      if (!cloudUser || !id) {
        setDetail(null);
        return;
      }
      try {
        const d = await api.getCollabProject(id);
        setDetail(d);
        const curDoc = d.docs.find((x) => x.id === activeDocId) || d.docs[0];
        if (curDoc) {
          if (curDoc.id !== activeDocId || !draftDirty) {
            setActiveDocId(curDoc.id);
            setDraftTitle(curDoc.title);
            setDraftContent(curDoc.content);
            setDraftDirty(false);
          }
        }
      } catch (e: any) {
        dialog.toast(e?.message || tx('加载协作详情失败', 'Failed to load collaboration details'), 'error');
      }
    },
    [cloudUser?.id, activeDocId, draftDirty],
  );

  useEffect(() => {
    if (cloudUser) void loadAll();
    else {
      setProjects([]);
      setDetail(null);
    }
  }, [cloudUser?.id, loadAll]);

  useEffect(() => {
    if (activeId) {
      setDraftDirty(false);
      void loadDetail(activeId);
    }
  }, [activeId]);

  useEffect(() => {
    if (prefillFriendId) {
      setShowCreate(true);
      setSelectedFriends((prev) => (prev.includes(prefillFriendId) ? prev : [...prev, prefillFriendId]));
      onConsumePrefillFriend?.();
    }
  }, [prefillFriendId]);

  useEffect(() => {
    const onSSE = (ev: Event) => {
      const d = (ev as CustomEvent<{ type?: string; data?: { project_id?: string } }>).detail;
      if (d?.type === 'collab_updated') {
        void loadAll();
        if (d.data?.project_id && d.data.project_id === activeId) {
          void loadDetail(activeId);
        }
      } else if (d?.type === 'friends_updated') {
        void api.getFriendsOverview().then((ov) => setFriends(ov.friends || [])).catch(() => {});
      }
    };
    window.addEventListener('logos-sse-event', onSSE);
    return () => window.removeEventListener('logos-sse-event', onSSE);
  }, [activeId, loadAll, loadDetail]);

  if (!cloudUser) {
    return (
      <div style={{ padding: 30, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <Users size={34} color="var(--accent)" />
        <strong style={{ fontSize: 16 }}>{tx('多人与多 AI 协作工坊', 'Multi-User & Multi-AI Collaboration')}</strong>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', maxWidth: 440, lineHeight: 1.6 }}>
          {tx('邀请好友共同编写知识库书籍与文档，各位好友配置的大模型 AI 也可作为团队协作者加入讨论、审校一致性、并生成可对比合并的章节提案。', 'Collaborate with friends and each member\'s configured AI to co-author Library books, review consistency, and merge diff proposals.')}
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          {tx('通过 Holos 登录启用', 'Sign In with Holos')}
        </button>
      </div>
    );
  }

  const cloudBooks = books.filter((b) => b.storage === 'cloud' && !b.archived);
  const cloudDocs = docs.filter((d) => d.storage === 'cloud' && !isDocEffectivelyArchived(d, books));

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const det = await api.createCollabProject({
        title: newTitle.trim(),
        description: newDesc.trim(),
        target_kind: targetKind === 'doc' ? 'doc' : 'book',
        target_id: targetKind === 'new_book' ? '' : targetId,
        friend_ids: selectedFriends,
        ai_policy: newAiPolicy,
      });
      setShowCreate(false);
      setNewTitle('');
      setNewDesc('');
      setSelectedFriends([]);
      onKBRefresh?.();
      await loadAll();
      setActiveId(det.project.id);
      setDetail(det);
      dialog.toast(tx('协作空间已创建并通知受邀好友', 'Workspace created and invitations sent'), 'success');
    } catch (err: any) {
      dialog.toast(err?.message || tx('创建协作项目失败', 'Failed to create project'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const activeDoc = detail?.docs.find((d) => d.id === activeDocId) || detail?.docs[0];
  const activeLock = detail?.locks.find((l) => activeDoc && l.doc_id === activeDoc.id);
  const lockedByOther = !!(activeLock && activeLock.holder_id !== cloudUser.id);
  const myMember = detail?.members.find((m) => m.user_id === cloudUser.id);
  const canDirectEdit = (detail?.project.my_role === 'owner' || detail?.project.my_role === 'editor') && detail?.project.my_status === 'active';
  const pendingPropsCount = (detail?.proposals || []).filter((p) => p.status === 'pending').length;

  const handleSaveOrPropose = async (asProposal = false) => {
    if (!detail || !activeDoc) return;
    if (asProposal || !canDirectEdit || lockedByOther) {
      const summary = await dialog.prompt({
        title: tx('提交变更提案', 'Submit Proposal'),
        message: tx('请输入本次协同修订摘要：', 'Describe your revision:'),
        defaultValue: `${cloudUser.display_name || cloudUser.username} - ${tx('协同修订', 'Revision')}`,
      });
      if (summary === null) return;
      try {
        await api.createCollabProposal(detail.project.id, {
          doc_id: activeDoc.id,
          proposed_content: draftContent,
          summary,
        });
        setDraftDirty(false);
        dialog.toast(tx('已提交变更提案，等待创建者或编辑审核合并', 'Proposal submitted for review'), 'success');
        await loadDetail(detail.project.id);
      } catch (e: any) {
        dialog.toast(e?.message || tx('提交提案失败', 'Failed to submit proposal'), 'error');
      }
      return;
    }

    setSavingDoc(true);
    try {
      await api.saveCollabDoc(detail.project.id, {
        doc_id: activeDoc.id,
        title: draftTitle,
        content: draftContent,
        summary: `Collab save (${cloudUser.display_name || cloudUser.username})`,
      });
      setDraftDirty(false);
      onKBRefresh?.();
      dialog.toast(tx('正文已同步保存并记录版本快照', 'Saved & synced snapshot'), 'success');
      await loadDetail(detail.project.id);
    } catch (e: any) {
      dialog.toast(e?.message || tx('保存失败', 'Save failed'), 'error');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleAIAction = async (action: 'discuss' | 'coordinate' | 'draft_chapter' | 'review_consistency') => {
    if (!detail || aiBusy) return;
    setAiBusy(true);
    const p = msgDraft.trim();
    if (p && action === 'discuss') setMsgDraft('');
    try {
      const res = await api.invokeCollabAITurn(detail.project.id, {
        action,
        doc_id: activeDoc?.id || '',
        prompt: p,
        model_route: modelRoute,
      });
      await loadDetail(detail.project.id);
      if (res.proposal) {
        setSubTab('proposals');
        dialog.toast(tx('你的 AI 协作者已提交章节变更提案，可前往对比合并！', 'AI submitted a chapter proposal! Check Proposals to merge.'), 'success');
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('AI 协作者执行失败', 'AI collaborator failed'), 'error');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="split-studio-grid">
      {/* Left Column: Collab Projects */}
      <aside className="split-studio-side">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ fontSize: 13 }}>{tx('协作项目 ({{count}})', 'Projects ({{count}})', { count: projects.length })}</strong>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="btn btn-sm" onClick={() => void loadAll()} title={tx('刷新', 'Refresh')}>
              <RefreshCw size={12} className={loadingList ? 'spin' : ''} />
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowCreate(true)}>
              <Plus size={13} /> {tx('新建协作', 'New')}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', flex: 1 }}>
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`studio-list-card ${activeId === p.id ? 'is-active' : ''}`}
              onClick={() => setActiveId(p.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="badge" style={{ fontSize: 10 }}>
                  {p.my_status === 'invited' ? tx('待接受邀请', 'Invited') : p.target_kind === 'book' ? tx('书籍协作', 'Book Collab') : tx('文档协作', 'Doc Collab')}
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.member_count ?? 1} {tx('人', 'members')}</span>
              </div>
              <div style={{ fontWeight: 600, fontSize: 13, marginTop: 4 }}>{p.title}</div>
            </button>
          ))}
          {projects.length === 0 && !showCreate && (
            <div className="storage-empty-row">{tx('点击上方「+ 新建」邀请好友共创书籍或文档', 'Click "+ New" above to invite friends')}</div>
          )}
        </div>
      </aside>

      {/* Main Collaboration Studio */}
      <div className="split-studio-main">
        {!detail ? (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
            <Users size={30} color="var(--accent)" />
            <div style={{ marginTop: 8, fontWeight: 600 }}>{tx('选择或新建协作项目', 'Select or Create a Collab Project')}</div>
          </div>
        ) : (
          <>
            {detail.project.my_status === 'invited' && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'var(--accent-dim)',
                  border: '1px solid var(--border-strong)',
                  marginBottom: 8,
                }}
              >
                <span style={{ fontSize: 12.5 }}>
                  <strong>{detail.project.owner_user?.display_name || tx('好友', 'Friend')}</strong>{' '}
                  {tx('邀请你加入《{{title}}》共同创作与调度 AI 协助', 'invited you to collaborate on "{{title}}"', { title: detail.project.title })}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={async () => {
                      await api.respondCollabInvite(detail.project.id, true);
                      await loadAll();
                      await loadDetail(detail.project.id);
                    }}
                  >
                    {tx('接受加入', 'Accept')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      await api.respondCollabInvite(detail.project.id, false);
                      setActiveId('');
                      setDetail(null);
                      await loadAll();
                    }}
                  >
                    {tx('婉拒', 'Decline')}
                  </button>
                </div>
              </div>
            )}

            {/* Header & Member Strip */}
            <div className="studio-header-bar">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15.5 }}>{detail.project.title}</strong>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {detail.members.map((m) => (
                      <span
                        key={m.id}
                        className={`badge ${m.status === 'active' ? 'badge-ok' : ''}`}
                        style={{ fontSize: 10.5 }}
                        title={`${m.role} · AI: ${m.ai_enabled ? m.ai_alias : tx('关闭', 'Off')}`}
                      >
                        {m.user?.display_name || m.user_id}
                        {m.ai_enabled ? ' + AI' : ''}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {canDirectEdit && (
                  <div style={{ display: 'flex', gap: 4 }}>
                    <CustomSelect
                      className="select"
                      style={{ width: 'auto', fontSize: 11.5, padding: '4px 6px' }}
                      sheetTitle={tx('邀请好友加入协作', 'Invite Friend')}
                      value={inviteFriendId}
                      onChange={(e) => setInviteFriendId(e.target.value)}
                    >
                      <option value="">{tx('邀请好友…', 'Invite Friend...')}</option>
                      {friends
                        .filter((f) => !detail.members.some((m) => m.user_id === f.friend_id))
                        .map((f) => (
                          <option key={f.friend_id} value={f.friend_id}>{f.remark || f.display_name}</option>
                        ))}
                    </CustomSelect>
                    {inviteFriendId && (
                      <>
                        <CustomSelect
                          className="select"
                          style={{ width: 'auto', fontSize: 11.5, padding: '4px 6px' }}
                          sheetTitle={tx('选择成员权限', 'Member Role')}
                          value={inviteRole}
                          onChange={(e) => setInviteRole(e.target.value as any)}
                        >
                          <option value="editor">{tx('编辑', 'Editor')}</option>
                          <option value="reviewer">{tx('审阅', 'Reviewer')}</option>
                        </CustomSelect>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={async () => {
                            await api.inviteCollabMember(detail.project.id, { friend_id: inviteFriendId, role: inviteRole });
                            setInviteFriendId('');
                            dialog.toast(tx('已发送协作邀请', 'Invitation sent'), 'success');
                            await loadDetail(detail.project.id);
                          }}
                        >
                          <UserPlus size={12} />
                        </button>
                      </>
                    )}
                  </div>
                )}

                {detail.book && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      void api
                        .exportBookPDF({ book_id: detail.book!.id, title: detail.book!.title })
                        .then((r) => handlePDFExportDelivery(r))
                        .catch((e: any) => dialog.toast(e?.message || tx('导出 PDF 失败', 'PDF export failed'), 'error'))
                    }
                  >
                    <FileDown size={13} /> {tx('导出 PDF', 'Export PDF')}
                  </button>
                )}
              </div>
            </div>

            {/* Workspace Sub-tabs */}
            <div className="settings-tabs-bar" style={{ marginBottom: 8 }}>
              <button type="button" className={`settings-tab-btn ${subTab === 'editor' ? 'active' : ''}`} onClick={() => setSubTab('editor')}>
                {tx('协同正文 ({{count}} 章)', 'Editor ({{count}})', { count: detail.docs.length })}
              </button>
              <button type="button" className={`settings-tab-btn ${subTab === 'proposals' ? 'active' : ''}`} onClick={() => setSubTab('proposals')}>
                {tx('变更提案与 Diff', 'Proposals & Diff')} {pendingPropsCount > 0 && <span className="badge badge-danger" style={{ marginLeft: 4 }}>{pendingPropsCount}</span>}
              </button>
              <button type="button" className={`settings-tab-btn ${subTab === 'comments' ? 'active' : ''}`} onClick={() => setSubTab('comments')}>
                {tx('审阅批注', 'Comments')} ({detail.comments.length})
              </button>
              <button type="button" className={`settings-tab-btn ${subTab === 'ai_room' ? 'active' : ''}`} onClick={() => setSubTab('ai_room')}>
                {tx('好友与多 AI 协同室', 'Team & AI Room')} ({detail.messages.length})
              </button>
            </div>

            {/* Sub-tab 1: Collaborative Editor */}
            {subTab === 'editor' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <CustomSelect
                    className="select"
                    style={{ width: 'auto', minWidth: 180, fontSize: 12.5, padding: '5px 8px' }}
                    sheetTitle={tx('切换协同章节', 'Switch Chapter')}
                    value={activeDoc?.id || ''}
                    onChange={(e) => {
                      const next = detail.docs.find((d) => d.id === e.target.value);
                      if (next) {
                        setActiveDocId(next.id);
                        setDraftTitle(next.title);
                        setDraftContent(next.content);
                        setDraftDirty(false);
                      }
                    }}
                  >
                    {detail.docs.map((d) => (
                      <option key={d.id} value={d.id}>{d.title}</option>
                    ))}
                  </CustomSelect>

                  {detail.project.target_kind === 'book' && canDirectEdit && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={async () => {
                        const t = await dialog.prompt({ title: tx('新建协同章节', 'New Chapter'), message: tx('请输入新章节标题：', 'Chapter title:'), placeholder: tx('第 X 章 ...', 'Chapter ...') });
                        if (!t?.trim()) return;
                        const doc = await api.createCollabChapter(detail.project.id, t.trim(), `# ${t.trim()}\n\n`);
                        setActiveDocId(doc.id);
                        setDraftTitle(doc.title);
                        setDraftContent(doc.content);
                        setDraftDirty(false);
                        await loadDetail(detail.project.id);
                      }}
                    >
                      <FilePlus size={12} /> {tx('新建章节', 'New Chapter')}
                    </button>
                  )}

                  {activeDoc && canDirectEdit && (
                    activeLock?.holder_id === cloudUser.id ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={async () => {
                          await api.toggleCollabDocLock(detail.project.id, activeDoc.id, 'release');
                          await loadDetail(detail.project.id);
                        }}
                      >
                        <Unlock size={12} /> {tx('释放编辑锁', 'Unlock')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={lockedByOther}
                        onClick={async () => {
                          try {
                            await api.toggleCollabDocLock(detail.project.id, activeDoc.id, 'acquire');
                            dialog.toast(tx('已独占锁定当前章节，其他成员将提交提案而不覆盖你的正文', 'Chapter locked for exclusive editing'), 'info');
                            await loadDetail(detail.project.id);
                          } catch (e: any) {
                            dialog.toast(e?.message || tx('加锁失败', 'Lock failed'), 'error');
                          }
                        }}
                      >
                        <Lock size={12} /> {lockedByOther ? tx('{{name}} 锁定编辑中', 'Locked by {{name}}', { name: activeLock?.holder_name || '' }) : tx('锁定本章', 'Lock Chapter')}
                      </button>
                    )
                  )}

                  <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!activeDoc}
                      onClick={() => void handleSaveOrPropose(true)}
                    >
                      <GitPullRequest size={12} /> {tx('提交为修改提案', 'Submit Proposal')}
                    </button>
                    {canDirectEdit && !lockedByOther && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={savingDoc || !draftDirty}
                        onClick={() => void handleSaveOrPropose(false)}
                      >
                        <Save size={12} /> {savingDoc ? tx('保存中...', 'Saving...') : draftDirty ? tx('保存并同步知识库', 'Save & Sync') : tx('已同步', 'Synced')}
                      </button>
                    )}
                  </div>
                </div>

                {activeDoc && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, flex: 1, minHeight: 0 }}>
                    <textarea
                      className="editor-area"
                      style={{ border: '1px solid var(--border)', borderRadius: 10 }}
                      value={draftContent}
                      onChange={(e) => {
                        setDraftContent(e.target.value);
                        setDraftDirty(true);
                      }}
                    />
                    <div style={{ overflowY: 'auto', padding: 12, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-elevated)' }}>
                      <MarkdownLatexView content={draftContent} theme={theme} />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab 2: Proposals & Diff Merge */}
            {subTab === 'proposals' && (
              <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {detail.proposals.length === 0 ? (
                  <div className="storage-empty-row">{tx('暂无协作变更提案，可在正文编辑或「多 AI 协同室」中生成章节修订提案', 'No proposals yet. Create one in Editor or Team & AI Room.')}</div>
                ) : (
                  detail.proposals.map((pr) => {
                    const diffLines = renderSimpleDiff(pr.base_content, pr.proposed_content);
                    return (
                      <div key={pr.id} className="msg-bubble" style={{ alignSelf: 'stretch' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13.5 }}>{pr.summary}</strong>
                            <span className="badge" style={{ fontSize: 10.5 }}>
                              {pr.author_type === 'ai' ? tx('AI 提案', 'AI Proposal') : tx('人工提案', 'Manual Proposal')} · {pr.author_name}
                            </span>
                            <span className="badge" style={{ fontSize: 10.5 }}>《{pr.doc_title}》</span>
                            <span className={`badge ${pr.status === 'merged' ? 'badge-ok' : pr.status === 'rejected' ? 'badge-danger' : ''}`}>
                              {pr.status === 'merged' ? tx('已合并', 'Merged') : pr.status === 'rejected' ? tx('已驳回', 'Rejected') : tx('待审阅', 'Pending')}
                            </span>
                          </div>
                          {pr.status === 'pending' && canDirectEdit && (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={async () => {
                                  await api.resolveCollabProposal(detail.project.id, pr.id, 'merge');
                                  onKBRefresh?.();
                                  dialog.toast(tx('已将提案内容合并到知识库正文', 'Merged proposal into document'), 'success');
                                  setDraftDirty(false);
                                  await loadDetail(detail.project.id);
                                }}
                              >
                                <Check size={12} /> {tx('合并入正文', 'Merge')}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                onClick={async () => {
                                  await api.resolveCollabProposal(detail.project.id, pr.id, 'reject');
                                  await loadDetail(detail.project.id);
                                }}
                              >
                                <X size={12} /> {tx('驳回', 'Reject')}
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="collab-diff-box">
                          {diffLines.slice(0, 60).map((d, idx) => (
                            <div key={idx} className={`collab-diff-line is-${d.kind}`}>
                              <span className="mono">{d.kind === 'add' ? '+ ' : d.kind === 'del' ? '- ' : '  '}</span>
                              <span>{d.text || ' '}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Sub-tab 3: Inline Comments */}
            {subTab === 'comments' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, overflowY: 'auto' }}>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!commentDraft.trim()) return;
                    await api.addCollabComment(detail.project.id, {
                      doc_id: activeDoc?.id,
                      anchor_text: anchorDraft.trim(),
                      content: commentDraft.trim(),
                    });
                    setCommentDraft('');
                    setAnchorDraft('');
                    await loadDetail(detail.project.id);
                  }}
                  className="studio-inline-form"
                >
                  <input
                    className="input"
                    value={anchorDraft}
                    onChange={(e) => setAnchorDraft(e.target.value)}
                    placeholder={tx('引用的原文句段（可选）', 'Quoted excerpt (optional)')}
                  />
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input"
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder={tx('输入针对当前章节的审阅批注或修改建议...', 'Enter review comment or suggestion...')}
                    />
                    <button type="submit" className="btn btn-sm btn-primary">{tx('发表批注', 'Comment')}</button>
                  </div>
                </form>

                {detail.comments.map((cm) => (
                  <div key={cm.id} className="storage-item-row" style={{ opacity: cm.resolved ? 0.65 : 1 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                        {cm.author_name} · <span style={{ color: 'var(--text-faint)', fontWeight: 400 }}>{formatChinaDateTime(cm.created_at)}</span>
                      </div>
                      {cm.anchor_text && (
                        <div style={{ fontSize: 11.5, color: 'var(--accent)', marginTop: 2 }}>{tx('引用：“{{text}}”', 'Quote: "{{text}}"', { text: cm.anchor_text })}</div>
                      )}
                      <div style={{ fontSize: 13, marginTop: 4 }}>{cm.content}</div>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${cm.resolved ? 'badge-ok' : ''}`}
                      onClick={async () => {
                        await api.resolveCollabComment(detail.project.id, cm.id, !cm.resolved);
                        await loadDetail(detail.project.id);
                      }}
                    >
                      {cm.resolved ? tx('已解决', 'Resolved') : tx('标为已解决', 'Resolve')}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Sub-tab 4: Friend & Multi-AI Coordination Room */}
            {subTab === 'ai_room' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '6px 10px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--border)', fontSize: 12 }}>
                  <span>
                    {tx('每位协作者调用各自配置的 AI 加入共识协作（我方 AI 别名：', 'Each collaborator brings their own AI (My AI: ')}<strong>{myMember?.ai_alias || tx('我的 AI', 'My AI')}</strong>)
                  </span>
                  {myMember && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={myMember.ai_enabled}
                        onChange={async (e) => {
                          await api.updateCollabMember(detail.project.id, cloudUser.id, { ai_enabled: e.target.checked });
                          await loadDetail(detail.project.id);
                        }}
                      />
                      {tx('允许我的 AI 参与本项目', 'Enable my AI in this project')}
                    </label>
                  )}
                </div>

                <div className="studio-chat-scroll">
                  {detail.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`msg-bubble ${m.sender_type === 'human' && m.sender_id === cloudUser.id ? 'user' : 'assistant'}`}
                      style={{ maxWidth: '92%' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {m.sender_type === 'ai' ? <Bot size={12} color="var(--accent)" /> : <MessageSquare size={12} />}
                        <strong>{m.sender_name}</strong>
                        {m.ai_model && <span className="badge mono" style={{ fontSize: 10 }}>{m.ai_model}</span>}
                      </div>
                      <MarkdownLatexView content={m.content} theme={theme} />
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <ModelRoutePicker
                    compact
                    ownerKey={cloudUser?.id || 'guest'}
                    featureKey="collab"
                    value={modelRoute}
                    onChange={setModelRoute}
                  />
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAIAction('discuss')}>
                      <Bot size={12} /> {tx('让我的 AI 发言讨论', 'My AI Discuss')}
                    </button>
                    <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAIAction('coordinate')}>
                      <Users size={12} /> {tx('协调多方意见与分工', 'Coordinate Team')}
                    </button>
                    <button type="button" className="btn btn-sm btn-primary" disabled={aiBusy} onClick={() => void handleAIAction('draft_chapter')}>
                      <Sparkles size={12} /> {tx('AI 撰稿并提交变更提案', 'AI Draft Proposal')}
                    </button>
                    <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAIAction('review_consistency')}>
                      <Check size={12} /> {tx('全书一致性审校', 'Consistency Review')}
                    </button>
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!msgDraft.trim()) return;
                      await api.postCollabMessage(detail.project.id, msgDraft.trim());
                      setMsgDraft('');
                      await loadDetail(detail.project.id);
                    }}
                    style={{ display: 'flex', gap: 6 }}
                  >
                    <input
                      className="input"
                      value={msgDraft}
                      onChange={(e) => setMsgDraft(e.target.value)}
                      placeholder={tx('在多方协同讨论室发言（或输入给我的 AI 的协同指令）...', 'Discuss in room or instruct your AI...')}
                    />
                    <button type="submit" className="btn btn-primary" disabled={!msgDraft.trim()}>
                      <Send size={14} /> {tx('发送', 'Send')}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {showCreate && (
        <div className="modal-backdrop">
          <div
            className="modal-card"
            style={{ maxWidth: 620, maxHeight: '88dvh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={18} color="var(--accent)" />
                <span className="modal-title">{tx('新建协同文档 / 书籍项目', 'New Collaborative Project')}</span>
              </div>
              <button type="button" className="btn btn-icon" onClick={() => setShowCreate(false)} aria-label={tx('关闭', 'Close')}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateProject} style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', paddingRight: 2 }}>
              <div className="form-grid-2">
                <div>
                  <label className="field-label">{tx('协作载体类型', 'Target Type')}</label>
                  <CustomSelect className="select" sheetTitle={tx('选择协作载体类型', 'Select Target Type')} value={targetKind} onChange={(e) => { setTargetKind(e.target.value as any); setTargetId(''); }}>
                    <option value="new_book">{tx('新建协同书籍（推荐）', 'New Collaborative Book (Recommended)')}</option>
                    <option value="book">{tx('关联已有云端书籍', 'Existing Cloud Book')}</option>
                    <option value="doc">{tx('关联已有云端文档', 'Existing Cloud Doc')}</option>
                  </CustomSelect>
                </div>
                <div>
                  <label className="field-label">{tx('团队 AI 协作权限策略', 'Team AI Policy')}</label>
                  <CustomSelect className="select" sheetTitle={tx('选择 AI 协作权限策略', 'Select AI Policy')} value={newAiPolicy} onChange={(e) => setNewAiPolicy(e.target.value as any)}>
                    <option value="all_members">{tx('全员 AI 协同（所有成员及其 AI 可参与）', 'All Members & Their AIs')}</option>
                    <option value="editors_only">{tx('仅编辑权限成员 AI 参与', 'Editors\' AIs Only')}</option>
                    <option value="owner_only">{tx('仅发起者 AI 协调参与', 'Owner\'s AI Only')}</option>
                  </CustomSelect>
                </div>
              </div>

              {targetKind === 'book' && (
                <div>
                  <label className="field-label">{tx('选择云端书籍', 'Select Cloud Book')}</label>
                  <CustomSelect className="select" sheetTitle={tx('选择云端书籍', 'Select Cloud Book')} required value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                    <option value="">{tx('请选择云端书籍…', 'Select a Cloud book...')}</option>
                    {cloudBooks.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
                  </CustomSelect>
                </div>
              )}

              {targetKind === 'doc' && (
                <div>
                  <label className="field-label">{tx('选择云端文档', 'Select Cloud Doc')}</label>
                  <CustomSelect className="select" sheetTitle={tx('选择云端文档', 'Select Cloud Doc')} required value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                    <option value="">{tx('请选择云端文档…', 'Select a Cloud doc...')}</option>
                    {cloudDocs.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                  </CustomSelect>
                </div>
              )}

              <div>
                <label className="field-label">{targetKind === 'new_book' ? tx('协同书籍标题（必填）', 'Book Title (Required)') : tx('协作项目名称（可选）', 'Project Title (Optional)')}</label>
                <input
                  className="input"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={targetKind === 'new_book' ? tx('如：《非线性动力学研究合集》', 'e.g., Nonlinear Dynamics Study') : tx('留空将沿用所选书籍/文档原标题', 'Leave blank to use selected title')}
                  required={targetKind === 'new_book'}
                />
              </div>

              <div>
                <label className="field-label">{tx('协作目标与分工说明', 'Goals & Division of Work')}</label>
                <textarea
                  className="input"
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder={tx('描述整体结构约定、各协作者与 AI 助手负责章节及审校标准...', 'Outline structure, roles, and review standards...')}
                />
              </div>

              <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 12.5 }}>{tx('邀请好友加入（已选 {{count}} 位）', 'Invite Friends ({{count}} selected)', { count: selectedFriends.length })}</strong>
                  {onOpenFriends && (
                    <button type="button" className="btn btn-sm" onClick={onOpenFriends}>
                      {tx('好友列表管理', 'Manage Friends')}
                    </button>
                  )}
                </div>
                <div className="ref-picker-list">
                  {friends.length === 0 ? (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('暂无好友，可先在「好友」中添加或创建后单独邀请', 'No friends yet. Add friends first or invite later.')}</span>
                  ) : (
                    friends.map((f) => {
                      const sel = selectedFriends.includes(f.friend_id);
                      return (
                        <button
                          key={f.friend_id}
                          type="button"
                          className={`ref-picker-chip ${sel ? 'is-selected' : ''}`}
                          onClick={() =>
                            setSelectedFriends((p) => (p.includes(f.friend_id) ? p.filter((x) => x !== f.friend_id) : [...p, f.friend_id]))
                          }
                        >
                          {sel ? <Check size={12} /> : <Plus size={12} />}
                          <span>{f.remark || f.display_name} (@{f.username})</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="modal-actions-end">
                <button type="button" className="btn" onClick={() => setShowCreate(false)}>{tx('取消', 'Cancel')}</button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? tx('创建中...', 'Creating...') : tx('创建协作空间', 'Create Workspace')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
