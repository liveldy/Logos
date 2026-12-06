import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  Volume2,
} from 'lucide-react';
import { api, loadUserLinguisticsPrefs } from '../api';
import {
  Book,
  CloudStorageFile,
  CloudUser,
  DocSummary,
  FriendEntry,
  TeachingCourse,
  TeachingCourseDetail,
  TeachingLesson,
  TeachingResource,
} from '../types';
import { ttsPlayer } from '../utils/ttsPlayer';
import { useDialog } from './DialogContext';
import { useFilePreview } from './FilePreviewModal';
import { MarkdownLatexView } from './MarkdownLatexView';

interface Props {
  cloudUser: CloudUser | null;
  theme: 'dark' | 'light';
  docs: DocSummary[];
  books: Book[];
  prefillFriendId?: string;
  onConsumePrefillFriend?: () => void;
  onRequireAuth: () => void;
  onOpenFriends?: () => void;
  onOpenQuizDoc?: (docId: string) => void;
  onOpenKBDoc?: (docId: string) => void;
  onKBRefresh?: () => void;
}

export const TeachingPanel: React.FC<Props> = ({
  cloudUser,
  theme,
  docs,
  books,
  prefillFriendId,
  onConsumePrefillFriend,
  onRequireAuth,
  onOpenFriends,
  onOpenQuizDoc,
  onOpenKBDoc,
  onKBRefresh,
}) => {
  const dialog = useDialog();
  const { openFilePreview } = useFilePreview();

  const [courses, setCourses] = useState<TeachingCourse[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [activeId, setActiveId] = useState('');
  const [detail, setDetail] = useState<TeachingCourseDetail | null>(null);
  const [subTab, setSubTab] = useState<'classroom' | 'syllabus' | 'plan' | 'resources'>('classroom');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDet, setLoadingDet] = useState(false);

  // Create course state
  const [showCreate, setShowCreate] = useState(false);
  const [newMode, setNewMode] = useState<'ai_to_human' | 'human_to_human'>('ai_to_human');
  const [newPeerId, setNewPeerId] = useState('');
  const [newRoleOwner, setNewRoleOwner] = useState<'student' | 'teacher'>('student');
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newLevel, setNewLevel] = useState('进阶');
  const [newGoal, setNewGoal] = useState('');
  const [creating, setCreating] = useState(false);

  // Classroom & Lesson state
  const [activeLessonId, setActiveLessonId] = useState('');
  const [msgDraft, setMsgDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);

  // Plan edit state
  const [planDraft, setPlanDraft] = useState('');
  const [summaryDraft, setSummaryDraft] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);

  // Lesson edit drawer
  const [editingLesson, setEditingLesson] = useState<Partial<TeachingLesson> | null>(null);

  // Add resource state
  const [resKind, setResKind] = useState<'kb_doc' | 'kb_book' | 'vault_file' | 'note'>('kb_doc');
  const [resRefId, setResRefId] = useState('');
  const [resTitle, setResTitle] = useState('');
  const [resSummary, setResSummary] = useState('');
  const [vaultFiles, setVaultFiles] = useState<CloudStorageFile[]>([]);

  const loadCoursesAndFriends = useCallback(async () => {
    if (!cloudUser) return;
    setLoadingList(true);
    try {
      const [cList, fOv, st] = await Promise.all([
        api.listTeachingCourses(),
        api.getFriendsOverview().catch(() => null),
        api.getCloudStorage().catch(() => null),
      ]);
      setCourses(cList);
      if (fOv?.friends) setFriends(fOv.friends);
      if (st?.files) setVaultFiles(st.files.filter((f) => !f.is_dir));
      if (!activeId && cList.length > 0) {
        setActiveId(cList[0].id);
      }
    } catch (e: any) {
      dialog.toast(e?.message || '加载教学课程失败', 'error');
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
      setLoadingDet(true);
      try {
        const d = await api.getTeachingCourse(id);
        setDetail(d);
        setPlanDraft(d.course.lesson_plan_md || '');
        setSummaryDraft(d.course.syllabus_summary || '');
        if (!d.lessons.some((l) => l.id === activeLessonId)) {
          const cur = d.lessons.find((l) => l.status === 'in_progress') || d.lessons[0];
          setActiveLessonId(cur?.id || '');
        }
      } catch (e: any) {
        dialog.toast(e?.message || '读取课程详情失败', 'error');
      } finally {
        setLoadingDet(false);
      }
    },
    [cloudUser?.id, activeLessonId],
  );

  useEffect(() => {
    if (cloudUser) {
      void loadCoursesAndFriends();
    } else {
      setCourses([]);
      setDetail(null);
    }
  }, [cloudUser?.id, loadCoursesAndFriends]);

  useEffect(() => {
    if (activeId) void loadDetail(activeId);
  }, [activeId]);

  useEffect(() => {
    if (prefillFriendId) {
      setShowCreate(true);
      setNewMode('human_to_human');
      setNewPeerId(prefillFriendId);
      onConsumePrefillFriend?.();
    }
  }, [prefillFriendId]);

  useEffect(() => {
    const onSSE = (ev: Event) => {
      const detailEvt = (ev as CustomEvent<{ type?: string; data?: { course_id?: string } }>).detail;
      if (detailEvt?.type === 'teaching_updated') {
        void loadCoursesAndFriends();
        if (detailEvt.data?.course_id && detailEvt.data.course_id === activeId) {
          void loadDetail(activeId);
        }
      } else if (detailEvt?.type === 'friends_updated') {
        void api.getFriendsOverview().then((ov) => setFriends(ov.friends || [])).catch(() => {});
      }
    };
    window.addEventListener('logos-sse-event', onSSE);
    return () => window.removeEventListener('logos-sse-event', onSSE);
  }, [activeId, loadCoursesAndFriends, loadDetail]);

  if (!cloudUser) {
    return (
      <div style={{ padding: 30, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <GraduationCap size={34} color="var(--accent)" />
        <strong style={{ fontSize: 16 }}>1 对 1 教学体系</strong>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', maxWidth: 420, lineHeight: 1.6 }}>
          支持「AI 专属导师 1 对 1」与「好友间 1 对 1 教学 + AI 助教」，串联大纲生成、教案演进、随堂测验与知识库沉淀。请先登录账号启用云端课程同步。
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          通过 Holos 登录启用
        </button>
      </div>
    );
  }

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    if (newMode === 'human_to_human' && !newPeerId) {
      dialog.toast('好友 1 对 1 课程需要先选择一名好友', 'warn');
      return;
    }
    setCreating(true);
    try {
      const det = await api.createTeachingCourse({
        title: newTitle.trim(),
        subject: newSubject.trim(),
        goal: newGoal.trim(),
        level: newLevel,
        mode: newMode,
        role_owner: newRoleOwner,
        peer_user_id: newMode === 'human_to_human' ? newPeerId : '',
      });
      setShowCreate(false);
      setNewTitle('');
      setNewSubject('');
      setNewGoal('');
      await loadCoursesAndFriends();
      setActiveId(det.course.id);
      setDetail(det);
      dialog.toast('教学课程已创建', 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '创建课程失败', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleGeneratePlan = async () => {
    if (!detail || planBusy) return;
    setPlanBusy(true);
    try {
      const updated = await api.generateTeachingPlan(detail.course.id);
      setDetail(updated);
      setPlanDraft(updated.course.lesson_plan_md || '');
      setSummaryDraft(updated.course.syllabus_summary || '');
      dialog.toast('已生成结构化教学大纲与分课时教案', 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '生成教学大纲失败', 'error');
    } finally {
      setPlanBusy(false);
    }
  };

  const handleSendChat = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!detail || !msgDraft.trim() || sendingMsg) return;
    const text = msgDraft.trim();
    setMsgDraft('');
    setSendingMsg(true);
    try {
      await api.postTeachingMessage(detail.course.id, text, activeLessonId);
      await loadDetail(detail.course.id);
    } catch (err: any) {
      setMsgDraft(text);
      dialog.toast(err?.message || '发送失败', 'error');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleAITurn = async (action: 'teach' | 'socratic' | 'check_answer' | 'generate_quiz') => {
    if (!detail || aiBusy) return;
    setAiBusy(true);
    const promptToSend = msgDraft.trim();
    if (promptToSend) setMsgDraft('');
    try {
      const res = await api.invokeTeachingAITurn(detail.course.id, {
        action,
        lesson_id: activeLessonId,
        prompt: promptToSend,
      });
      await loadDetail(detail.course.id);
      if (action === 'generate_quiz' && res.quiz_doc) {
        onKBRefresh?.();
        dialog.toast(`已生成随堂测验《${res.quiz_doc.title}》，可直接跳转测验工坊作答`, 'success');
      }
    } catch (err: any) {
      dialog.toast(err?.message || 'AI 教学助手响应失败', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSavePlan = async () => {
    if (!detail || savingPlan) return;
    setSavingPlan(true);
    try {
      await api.updateTeachingCourse(detail.course.id, {
        syllabus_summary: summaryDraft,
        lesson_plan_md: planDraft,
      });
      dialog.toast('教学方案已保存', 'success');
      await loadDetail(detail.course.id);
    } catch (e: any) {
      dialog.toast(e?.message || '保存失败', 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !editingLesson?.title?.trim()) return;
    try {
      await api.upsertTeachingLesson(detail.course.id, editingLesson as TeachingLesson & { title: string });
      setEditingLesson(null);
      dialog.toast('课时教案已保存', 'success');
      await loadDetail(detail.course.id);
      await loadCoursesAndFriends();
    } catch (err: any) {
      dialog.toast(err?.message || '保存课时失败', 'error');
    }
  };

  const handleCycleLessonStatus = async (l: TeachingLesson) => {
    if (!detail) return;
    const nextStatus: TeachingLesson['status'] =
      l.status === 'pending' ? 'in_progress' : l.status === 'in_progress' ? 'mastered' : 'pending';
    try {
      await api.upsertTeachingLesson(detail.course.id, { ...l, status: nextStatus });
      await loadDetail(detail.course.id);
      await loadCoursesAndFriends();
    } catch (e: any) {
      dialog.toast(e?.message || '状态更新失败', 'error');
    }
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    let payload: Partial<TeachingResource> = {
      kind: resKind,
      ref_id: resRefId,
      title: resTitle.trim(),
      summary: resSummary.trim(),
    };
    if (resKind === 'vault_file') {
      const f = vaultFiles.find((x) => `${x.scope}:${x.rel_path}` === resRefId);
      if (!f) {
        dialog.toast('请选择一个资源仓文件', 'warn');
        return;
      }
      payload.title = resTitle.trim() || f.name;
      payload.ref_id = `${f.scope}:${f.rel_path}`;
      payload.url = api.getCloudStorageDownloadUrl(f.scope, f.rel_path, false);
      payload.summary = resSummary.trim() || `资源仓文件 · ${f.scope}/${f.rel_path}`;
    } else if (resKind === 'kb_doc' && !resRefId) {
      dialog.toast('请选择一篇知识库文档', 'warn');
      return;
    } else if (resKind === 'kb_book' && !resRefId) {
      dialog.toast('请选择一本知识库书籍', 'warn');
      return;
    } else if (resKind === 'note' && !resTitle.trim()) {
      dialog.toast('请输入资源标题', 'warn');
      return;
    }

    try {
      await api.addTeachingResource(detail.course.id, payload);
      setResTitle('');
      setResSummary('');
      dialog.toast('已添加到教学资源库', 'success');
      await loadDetail(detail.course.id);
    } catch (err: any) {
      dialog.toast(err?.message || '添加教学资源失败', 'error');
    }
  };

  const cloudDocs = docs.filter((d) => d.storage === 'cloud');
  const cloudBooks = books.filter((b) => b.storage === 'cloud');
  const activeLesson = detail?.lessons.find((l) => l.id === activeLessonId) || detail?.lessons[0];

  return (
    <div className="split-studio-grid">
      {/* Left Course Column */}
      <aside className="split-studio-side">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <strong style={{ fontSize: 13 }}>1 对 1 教学课程 ({courses.length})</strong>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="btn btn-sm" onClick={() => void loadCoursesAndFriends()} title="刷新">
              <RefreshCw size={12} className={loadingList ? 'spin' : ''} />
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowCreate((v) => !v)}>
              <Plus size={13} /> 新建
            </button>
          </div>
        </div>

        {showCreate && (
          <form onSubmit={handleCreateCourse} className="studio-inline-form">
            <div style={{ fontWeight: 600, fontSize: 12.5 }}>创建 1 对 1 教学课程</div>
            <select
              className="select"
              value={newMode}
              onChange={(e) => setNewMode(e.target.value as 'ai_to_human' | 'human_to_human')}
            >
              <option value="ai_to_human">AI 1 对 1（AI 教师授课）</option>
              <option value="human_to_human">好友 1 对 1（真人结对 + AI 助教）</option>
            </select>

            {newMode === 'human_to_human' && (
              <>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select
                    className="select"
                    value={newPeerId}
                    onChange={(e) => setNewPeerId(e.target.value)}
                    style={{ flex: 1 }}
                  >
                    <option value="">选择教学好友…</option>
                    {friends.map((f) => (
                      <option key={f.friend_id} value={f.friend_id}>
                        {f.remark || f.display_name} (@{f.username})
                      </option>
                    ))}
                  </select>
                  {onOpenFriends && (
                    <button type="button" className="btn btn-sm" onClick={onOpenFriends}>
                      好友管理
                    </button>
                  )}
                </div>
                <select
                  className="select"
                  value={newRoleOwner}
                  onChange={(e) => setNewRoleOwner(e.target.value as 'student' | 'teacher')}
                >
                  <option value="student">我的身份：学生（请好友指导）</option>
                  <option value="teacher">我的身份：教师（辅导好友）</option>
                </select>
              </>
            )}

            <input
              className="input"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="课程名称，如：矩阵分析专题精讲"
            />
            <div className="form-grid-2">
              <input className="input" value={newSubject} onChange={(e) => setNewSubject(e.target.value)} placeholder="学科方向" />
              <select className="select" value={newLevel} onChange={(e) => setNewLevel(e.target.value)}>
                <option value="零基础">零基础</option>
                <option value="进阶">进阶提升</option>
                <option value="冲刺研究">冲刺研究</option>
              </select>
            </div>
            <textarea
              className="input"
              rows={2}
              value={newGoal}
              onChange={(e) => setNewGoal(e.target.value)}
              placeholder="学习目标与期望达成效果..."
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowCreate(false)}>取消</button>
              <button type="submit" className="btn btn-sm btn-primary" disabled={creating}>
                {creating ? '创建中...' : '创建课程'}
              </button>
            </div>
          </form>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', flex: 1 }}>
          {courses.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`studio-list-card ${activeId === c.id ? 'is-active' : ''}`}
              onClick={() => setActiveId(c.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="badge" style={{ fontSize: 10 }}>
                  {c.mode === 'human_to_human' ? '好友 1对1' : 'AI 1对1'}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--accent)' }}>{Math.round(c.progress_pct)}%</span>
              </div>
              <div style={{ fontWeight: 600, fontSize: 13, marginTop: 4 }}>{c.title}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                {c.subject} · {c.mastered_count ?? 0}/{c.lesson_count ?? 0} 讲已掌握
              </div>
            </button>
          ))}
          {courses.length === 0 && !showCreate && (
            <div className="storage-empty-row">点击上方「+ 新建」开设你的第一门 1 对 1 课程</div>
          )}
        </div>
      </aside>

      {/* Main Course Workspace */}
      <div className="split-studio-main">
        {!detail ? (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
            <GraduationCap size={30} color="var(--accent)" />
            <div style={{ marginTop: 8, fontWeight: 600 }}>{loadingDet ? '正在加载课程...' : '选择或新建一门教学课程'}</div>
          </div>
        ) : (
          <>
            {/* Course Header */}
            <div className="studio-header-bar">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15.5 }}>{detail.course.title}</strong>
                  <span className="badge badge-ok" style={{ fontSize: 10.5 }}>
                    {detail.course.mode === 'human_to_human'
                      ? `1对1好友：${detail.course.owner_id === cloudUser.id ? detail.course.peer_user?.display_name || '好友' : detail.course.owner_user?.display_name || '好友'}`
                      : 'AI 导师 1 对 1'}
                  </span>
                  <span className="badge">{detail.course.level}</span>
                  <span className="badge mono">掌握进度 {Math.round(detail.course.progress_pct)}%</span>
                </div>
                {detail.course.syllabus_summary && (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                    {detail.course.syllabus_summary}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" disabled={planBusy} onClick={() => void handleGeneratePlan()}>
                  {planBusy ? <Loader2 size={13} className="logos-spin" /> : <Sparkles size={13} />} AI 生成大纲与方案
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    void api.exportTeachingCourseBook(detail.course.id).then(
                      (bk) => {
                        onKBRefresh?.();
                        dialog.toast(`已沉淀至知识库书籍《${bk.title}》`, 'success');
                      },
                      (e: any) => dialog.toast(e?.message || '导出失败', 'error'),
                    )
                  }
                >
                  <BookOpen size={13} /> 沉淀为知识库书籍
                </button>
                {detail.course.owner_id === cloudUser.id && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={async () => {
                      const ok = await dialog.confirm({
                        title: '删除课程',
                        message: `确认删除《${detail.course.title}》？`,
                        confirmText: '确认删除',
                        danger: true,
                      });
                      if (!ok) return;
                      await api.deleteTeachingCourse(detail.course.id);
                      setActiveId('');
                      setDetail(null);
                      await loadCoursesAndFriends();
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Course Sub-tabs */}
            <div className="settings-tabs-bar" style={{ marginBottom: 8 }}>
              <button type="button" className={`settings-tab-btn ${subTab === 'classroom' ? 'active' : ''}`} onClick={() => setSubTab('classroom')}>
                1对1 互动课堂
              </button>
              <button type="button" className={`settings-tab-btn ${subTab === 'syllabus' ? 'active' : ''}`} onClick={() => setSubTab('syllabus')}>
                大纲与课时 ({detail.lessons.length})
              </button>
              <button type="button" className={`settings-tab-btn ${subTab === 'plan' ? 'active' : ''}`} onClick={() => setSubTab('plan')}>
                教学方案
              </button>
              <button type="button" className={`settings-tab-btn ${subTab === 'resources' ? 'active' : ''}`} onClick={() => setSubTab('resources')}>
                教学资源 ({detail.resources.length})
              </button>
            </div>

            {/* Tab 1: Live 1-on-1 Classroom */}
            {subTab === 'classroom' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '6px 10px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>当前讲次：</span>
                  <select
                    className="select"
                    style={{ width: 'auto', minWidth: 200, padding: '4px 8px', fontSize: 12.5 }}
                    value={activeLesson?.id || ''}
                    onChange={(e) => setActiveLessonId(e.target.value)}
                  >
                    {detail.lessons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.sort_order}. {l.title} ({l.status === 'mastered' ? '已掌握' : l.status === 'in_progress' ? '学习中' : '待学习'})
                      </option>
                    ))}
                  </select>
                  {activeLesson && (
                    <>
                      <button type="button" className="btn btn-sm" onClick={() => void handleCycleLessonStatus(activeLesson)}>
                        <CheckCircle2 size={12} /> 切换掌握状态
                      </button>
                      {activeLesson.quiz_doc_id && onOpenQuizDoc && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => onOpenQuizDoc(activeLesson.quiz_doc_id)}>
                          <ClipboardCheck size={12} /> 前往本讲测验
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div className="studio-chat-scroll">
                  {detail.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`msg-bubble ${m.sender_type === 'human' && m.sender_id === cloudUser.id ? 'user' : 'assistant'}`}
                      style={{ maxWidth: '92%' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4, fontSize: 11.5, color: 'var(--text-muted)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                          {m.sender_type === 'ai' ? <Bot size={12} color="var(--accent)" /> : <UserCheck size={12} />}
                          {m.sender_name}
                          <span className="badge" style={{ fontSize: 10 }}>
                            {m.role === 'teacher' ? '教师' : m.role === 'ai_tutor' ? 'AI 导师' : m.role === 'system' ? '系统' : '学生'}
                          </span>
                        </span>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          {typeof m.metadata?.quiz_doc_id === 'string' && m.metadata.quiz_doc_id && onOpenQuizDoc && (
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => onOpenQuizDoc(m.metadata!.quiz_doc_id)}>
                              去测验工坊作答
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '2px 6px' }}
                            title="朗读本段"
                            onClick={() => {
                              const prefs = loadUserLinguisticsPrefs(null, cloudUser.id);
                              void ttsPlayer.speak(m.content, prefs, m.sender_name).catch(() => {});
                            }}
                          >
                            <Volume2 size={11} />
                          </button>
                        </div>
                      </div>
                      <MarkdownLatexView content={m.content} theme={theme} />
                    </div>
                  ))}
                </div>

                {/* Classroom Input & AI Co-Teaching Action Bar */}
                <form onSubmit={handleSendChat} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAITurn('teach')}>
                      <Sparkles size={12} /> {detail.course.mode === 'ai_to_human' ? 'AI 导师精讲本讲' : '请 AI 助教讲解'}
                    </button>
                    <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAITurn('socratic')}>
                      <HelpCircle size={12} /> 苏格拉底启发追问
                    </button>
                    <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAITurn('check_answer')}>
                      <Check size={12} /> AI 批改并点评
                    </button>
                    <button type="button" className="btn btn-sm btn-primary" disabled={aiBusy} onClick={() => void handleAITurn('generate_quiz')}>
                      {aiBusy ? <Loader2 size={12} className="logos-spin" /> : <ClipboardCheck size={12} />} 生成随堂测验卷
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <textarea
                      className="input"
                      rows={2}
                      value={msgDraft}
                      onChange={(e) => setMsgDraft(e.target.value)}
                      placeholder={
                        detail.course.mode === 'human_to_human'
                          ? '向好友发送课堂发言或讲解要点（也可配合上方按钮召唤 AI 助教）…'
                          : '输入你的疑问、解题思路或作答内容…'
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          if (detail.course.mode === 'ai_to_human') {
                            void handleAITurn('teach');
                          } else {
                            void handleSendChat();
                          }
                        }
                      }}
                    />
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={sendingMsg || !msgDraft.trim()}
                      title="发送纯文本课堂发言"
                    >
                      <Send size={14} /> 发送
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Tab 2: Syllabus & Lessons */}
            {subTab === 'syllabus' && (
              <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>点击课时状态徽章可快速标记「待学习 → 学习中 → 已掌握」</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => setEditingLesson({ title: '', objectives: '', outline_md: '', exercises_md: '', status: 'pending' })}
                  >
                    <Plus size={12} /> 新增课时
                  </button>
                </div>

                {editingLesson && (
                  <form onSubmit={handleSaveLesson} className="studio-inline-form">
                    <strong>{editingLesson.id ? '编辑课时教案' : '新增课时'}</strong>
                    <input
                      className="input"
                      required
                      value={editingLesson.title || ''}
                      onChange={(e) => setEditingLesson((p) => ({ ...p, title: e.target.value }))}
                      placeholder="课时标题"
                    />
                    <input
                      className="input"
                      value={editingLesson.objectives || ''}
                      onChange={(e) => setEditingLesson((p) => ({ ...p, objectives: e.target.value }))}
                      placeholder="学习目标"
                    />
                    <textarea
                      className="input mono"
                      rows={4}
                      value={editingLesson.outline_md || ''}
                      onChange={(e) => setEditingLesson((p) => ({ ...p, outline_md: e.target.value }))}
                      placeholder="授课提纲 Markdown"
                    />
                    <textarea
                      className="input mono"
                      rows={3}
                      value={editingLesson.exercises_md || ''}
                      onChange={(e) => setEditingLesson((p) => ({ ...p, exercises_md: e.target.value }))}
                      placeholder="随堂练习题目"
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => setEditingLesson(null)}>取消</button>
                      <button type="submit" className="btn btn-sm btn-primary">保存课时</button>
                    </div>
                  </form>
                )}

                {detail.lessons.map((l) => (
                  <div key={l.id} className="msg-bubble" style={{ alignSelf: 'stretch' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 13.5 }}>{l.sort_order}. {l.title}</strong>
                        <button
                          type="button"
                          className={`badge ${l.status === 'mastered' ? 'badge-ok' : ''}`}
                          style={{ cursor: 'pointer', border: '1px solid var(--border)' }}
                          onClick={() => void handleCycleLessonStatus(l)}
                        >
                          {l.status === 'mastered' ? '已掌握' : l.status === 'in_progress' ? '学习中' : '待学习'}
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            setActiveLessonId(l.id);
                            setSubTab('classroom');
                          }}
                        >
                          进入讲课
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => setEditingLesson(l)}>
                          编辑
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={async () => {
                            await api.deleteTeachingLesson(detail.course.id, l.id);
                            await loadDetail(detail.course.id);
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    {l.objectives && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>目标：{l.objectives}</div>}
                    {l.outline_md && (
                      <div style={{ marginTop: 6, fontSize: 12.5 }}>
                        <MarkdownLatexView content={l.outline_md} theme={theme} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Tab 3: Pedagogical Plan */}
            {subTab === 'plan' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
                <input
                  className="input"
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  placeholder="教学大纲一句话总览"
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, flex: 1, minHeight: 0 }}>
                  <textarea
                    className="editor-area"
                    style={{ border: '1px solid var(--border)', borderRadius: 10 }}
                    value={planDraft}
                    onChange={(e) => setPlanDraft(e.target.value)}
                    placeholder="# 教学方案 Markdown..."
                  />
                  <div style={{ overflowY: 'auto', padding: 12, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-elevated)' }}>
                    <MarkdownLatexView content={planDraft} theme={theme} />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-primary" disabled={savingPlan} onClick={() => void handleSavePlan()}>
                    <Check size={14} /> {savingPlan ? '保存中...' : '保存教学方案'}
                  </button>
                </div>
              </div>
            )}

            {/* Tab 4: Linked Cross-Workspace Resources */}
            {subTab === 'resources' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, overflowY: 'auto' }}>
                <form onSubmit={handleAddResource} className="studio-inline-form">
                  <strong style={{ fontSize: 12.5 }}>关联跨工作区教学资源（知识库 / 资源仓 / 笔记）</strong>
                  <div className="form-grid-2">
                    <select
                      className="select"
                      value={resKind}
                      onChange={(e) => {
                        setResKind(e.target.value as any);
                        setResRefId('');
                      }}
                    >
                      <option value="kb_doc">知识库文档</option>
                      <option value="kb_book">知识库书籍</option>
                      <option value="vault_file">资源仓文件 (PDF/音视频/图片等)</option>
                      <option value="note">自定义教学笔记</option>
                    </select>

                    {resKind === 'kb_doc' && (
                      <select className="select" value={resRefId} onChange={(e) => setResRefId(e.target.value)}>
                        <option value="">选择云端知识库文档…</option>
                        {cloudDocs.map((d) => (
                          <option key={d.id} value={d.id}>{d.title}</option>
                        ))}
                      </select>
                    )}
                    {resKind === 'kb_book' && (
                      <select className="select" value={resRefId} onChange={(e) => setResRefId(e.target.value)}>
                        <option value="">选择云端知识库书籍…</option>
                        {cloudBooks.map((b) => (
                          <option key={b.id} value={b.id}>{b.title}</option>
                        ))}
                      </select>
                    )}
                    {resKind === 'vault_file' && (
                      <select className="select" value={resRefId} onChange={(e) => setResRefId(e.target.value)}>
                        <option value="">选择资源仓云端文件…</option>
                        {vaultFiles.map((f) => (
                          <option key={`${f.scope}:${f.rel_path}`} value={`${f.scope}:${f.rel_path}`}>
                            [{f.scope}] {f.rel_path}
                          </option>
                        ))}
                      </select>
                    )}
                    {resKind === 'note' && (
                      <input className="input" value={resTitle} onChange={(e) => setResTitle(e.target.value)} placeholder="笔记/资料标题" />
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input"
                      value={resSummary}
                      onChange={(e) => setResSummary(e.target.value)}
                      placeholder="补充说明（可选）"
                    />
                    <button type="submit" className="btn btn-sm btn-primary">
                      <Plus size={12} /> 关联到课程
                    </button>
                  </div>
                </form>

                {detail.resources.length === 0 ? (
                  <div className="storage-empty-row">暂未绑定教学资源，可从上方选取知识库文档或资源仓资料</div>
                ) : (
                  detail.resources.map((r) => (
                    <div key={r.id} className="storage-item-row">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="storage-item-title">
                          {r.kind === 'vault_file' ? <FolderOpen size={14} color="var(--accent)" /> : <FileText size={14} color="var(--accent)" />}
                          <span>{r.title}</span>
                          <span className="badge" style={{ fontSize: 10 }}>{r.kind}</span>
                        </div>
                        {r.summary && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{r.summary}</div>}
                      </div>
                      <div className="storage-row-actions">
                        {r.kind === 'quiz' && r.ref_id && onOpenQuizDoc && (
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => onOpenQuizDoc(r.ref_id)}>
                            去测验
                          </button>
                        )}
                        {r.kind === 'kb_doc' && r.ref_id && onOpenKBDoc && (
                          <button type="button" className="btn btn-sm" onClick={() => onOpenKBDoc(r.ref_id)}>
                            打开文档
                          </button>
                        )}
                        {r.kind === 'vault_file' && r.url && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openFilePreview({ filename: r.title, url: r.url })}
                          >
                            程序内预览
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={async () => {
                            await api.deleteTeachingResource(detail.course.id, r.id);
                            await loadDetail(detail.course.id);
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
