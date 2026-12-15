import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  ClipboardCheck,
  FileText,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import { api, isAbortError, loadUserLinguisticsPrefs } from '../api';
import {
  Book,
  CloudStorageFile,
  CloudUser,
  DocSummary,
  FeatureModelRoute,
  FriendEntry,
  TeachingCourse,
  TeachingCourseDetail,
  TeachingLesson,
  TeachingQuizLaunch,
  TeachingResource,
  TeachingStudentPerformance,
} from '../types';
import { ttsPlayer } from '../utils/ttsPlayer';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { useFilePreview } from './FilePreviewModal';
import { MarkdownLatexView } from './MarkdownLatexView';
import { ModelRoutePicker } from './ModelRoutePicker';

interface Props {
  cloudUser: CloudUser | null;
  theme: 'dark' | 'light';
  docs: DocSummary[];
  books: Book[];
  prefillFriendId?: string;
  onConsumePrefillFriend?: () => void;
  onRequireAuth: () => void;
  onOpenFriends?: () => void;
  onOpenQuizDoc?: (docId: string, ctx?: { courseId: string; courseTitle: string; lessonId?: string; lessonTitle?: string; quizTitle?: string }) => void;
  onLaunchTeachingQuiz?: (launch: TeachingQuizLaunch, courseTitle: string) => void;
  autoAnalyzeTrigger?: { courseId: string; lessonId?: string; prompt: string; seq: number } | null;
  onOpenKBDoc?: (docId: string) => void;
  onKBRefresh?: () => void;
}

const LEVEL_LABELS: Record<string, string> = {
  beginner: '初学起步',
  developing: '稳步提升',
  proficient: '熟练掌握',
  mastered: '融会贯通',
};

const PACING_LABELS: Record<string, string> = {
  slow_down: '放慢巩固',
  steady: '稳步推进',
  accelerate: '加速进阶',
};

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
  onLaunchTeachingQuiz,
  autoAnalyzeTrigger,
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

  const [showPerfModal, setShowPerfModal] = useState(false);

  // Create course state
  const [showCreate, setShowCreate] = useState(false);
  const [newMode, setNewMode] = useState<'ai_to_human' | 'human_to_human'>('ai_to_human');
  const [newPeerId, setNewPeerId] = useState('');
  const [newRoleOwner, setNewRoleOwner] = useState<'student' | 'teacher'>('student');
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newLevel, setNewLevel] = useState('进阶提升');
  const [newGoal, setNewGoal] = useState('');
  const [newLessonCount, setNewLessonCount] = useState(0);
  const [newFocusNote, setNewFocusNote] = useState('');
  const [newRefDocIds, setNewRefDocIds] = useState<string[]>([]);
  const [newRefBookIds, setNewRefBookIds] = useState<string[]>([]);
  const [newAutoGen, setNewAutoGen] = useState(true);
  const [creating, setCreating] = useState(false);

  // Classroom & Lesson state
  const [activeLessonId, setActiveLessonId] = useState('');
  const [msgDraft, setMsgDraft] = useState('');
  const [adjustDraft, setAdjustDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [planBusy, setPlanBusy] = useState(false);
  const [modelRoute, setModelRoute] = useState<FeatureModelRoute>(() => ({}));
  const streamAbortRef = useRef<AbortController | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const msgInputRef = useRef<HTMLTextAreaElement | null>(null);
  const lastAnalyzeSeqRef = useRef<number>(0);
  const handleAITurnRef = useRef<((action: 'teach' | 'socratic' | 'check_answer' | 'generate_quiz' | 'generate_plan' | 'adjust_plan' | 'analyze_quiz', overridePrompt?: string, overrideCourseId?: string, overrideLessonId?: string) => Promise<void>) | null>(null);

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
    setShowPerfModal(false);
  }, [activeId]);

  useEffect(() => {
    if (!showPerfModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPerfModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPerfModal]);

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

  useEffect(() => {
    if (!cloudUser || !chatScrollRef.current) return;
    chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [cloudUser, detail?.messages?.length, streamingText]);

  useEffect(() => {
    if (!cloudUser || !autoAnalyzeTrigger || !autoAnalyzeTrigger.seq) return;
    if (autoAnalyzeTrigger.seq === lastAnalyzeSeqRef.current) return;
    lastAnalyzeSeqRef.current = autoAnalyzeTrigger.seq;
    setActiveId(autoAnalyzeTrigger.courseId);
    setSubTab('classroom');
    void handleAITurnRef.current?.(
      'analyze_quiz',
      autoAnalyzeTrigger.prompt,
      autoAnalyzeTrigger.courseId,
      autoAnalyzeTrigger.lessonId || '',
    );
  }, [cloudUser, autoAnalyzeTrigger?.seq]);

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
        ref_doc_ids: newRefDocIds,
        ref_book_ids: newRefBookIds,
        lesson_count: newLessonCount,
        focus_note: newFocusNote.trim(),
        auto_generate_plan: newAutoGen,
      });
      const firstLessonId = det.lessons?.[0]?.id || '';
      const shouldAutoGen = newAutoGen;
      setShowCreate(false);
      setNewTitle('');
      setNewSubject('');
      setNewGoal('');
      setNewFocusNote('');
      setNewRefDocIds([]);
      setNewRefBookIds([]);
      setNewLessonCount(newMode === 'ai_to_human' ? 0 : 5);
      await loadCoursesAndFriends();
      setActiveId(det.course.id);
      setDetail(det);
      dialog.toast(shouldAutoGen ? '课程已创建，正在为您流式生成大纲与方案...' : '教学课程已创建', 'success');
      if (shouldAutoGen) {
        void handleAITurn('generate_plan', '', det.course.id, firstLessonId);
      }
    } catch (e: any) {
      dialog.toast(e?.message || '创建课程失败', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleGeneratePlan = async () => {
    if (!detail || planBusy || aiBusy) return;
    setPlanBusy(true);
    try {
      await handleAITurn('generate_plan');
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

  const handleStopAIStream = () => {
    streamAbortRef.current?.abort();
  };

  const handleAITurn = async (
    action: 'teach' | 'socratic' | 'check_answer' | 'generate_quiz' | 'generate_plan' | 'adjust_plan' | 'analyze_quiz',
    overridePrompt?: string,
    overrideCourseId?: string,
    overrideLessonId?: string,
  ) => {
    const targetCourseId = overrideCourseId || detail?.course.id || '';
    if (!targetCourseId || aiBusy) return;
    const targetCourseTitle = detail?.course.id === targetCourseId ? detail.course.title : '1对1课程';
    const targetLessonId = overrideLessonId !== undefined ? overrideLessonId : activeLessonId;
    const promptToSend = (overridePrompt !== undefined ? overridePrompt : msgDraft).trim();
    if (overridePrompt === undefined && promptToSend) {
      setMsgDraft('');
    }
    setAiBusy(true);
    setStreamingText('');
    setSubTab('classroom');
    const ctrl = new AbortController();
    streamAbortRef.current = ctrl;
    let launchedQuiz: TeachingQuizLaunch | null = null;
    try {
      const doneRes = await api.streamTeachingAITurn(
        targetCourseId,
        {
          action,
          lesson_id: targetLessonId,
          prompt: promptToSend,
          model_route: modelRoute,
        },
        (evt) => {
          if (evt.type === 'user_message' && evt.data) {
            setDetail((prev) =>
              prev && prev.course.id === targetCourseId
                ? {
                    ...prev,
                    messages: prev.messages.some((m) => m.id === evt.data.id)
                      ? prev.messages
                      : [...prev.messages, evt.data],
                  }
                : prev,
            );
          } else if (evt.type === 'delta' && typeof evt.data === 'string') {
            setStreamingText((prev) => prev + evt.data);
          } else if (evt.type === 'teaching_quiz' && evt.data) {
            launchedQuiz = evt.data as TeachingQuizLaunch;
          }
        },
        ctrl.signal,
      );
      setStreamingText('');
      if (doneRes?.detail) {
        setDetail(doneRes.detail);
        setPlanDraft(doneRes.detail.course.lesson_plan_md || '');
        setSummaryDraft(doneRes.detail.course.syllabus_summary || '');
      } else {
        await loadDetail(targetCourseId);
      }
      await loadCoursesAndFriends();
      onKBRefresh?.();

      const ql = doneRes?.quiz_launch || launchedQuiz;
      if (ql) {
        if (onLaunchTeachingQuiz) {
          onLaunchTeachingQuiz(ql, doneRes?.detail?.course.title || targetCourseTitle);
          dialog.toast(`AI 导师已生成测验《${ql.title}》并拉起测验工坊`, 'success');
        } else if (ql.quiz_doc_id && onOpenQuizDoc) {
          onOpenQuizDoc(ql.quiz_doc_id, {
            courseId: targetCourseId,
            courseTitle: doneRes?.detail?.course.title || targetCourseTitle,
            lessonId: ql.lesson_id,
            lessonTitle: ql.lesson_title,
            quizTitle: ql.title,
          });
        }
      }
    } catch (err: any) {
      if (!isAbortError(err)) {
        dialog.toast(err?.message || 'AI 教学导师响应失败', 'error');
      }
    } finally {
      if (streamAbortRef.current === ctrl) {
        streamAbortRef.current = null;
      }
      setStreamingText('');
      setAiBusy(false);
    }
  };

  handleAITurnRef.current = handleAITurn;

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

  const cloudBooks = books.filter((b) => b.storage === 'cloud' && !b.archived);
  const cloudDocs = docs.filter((d) => d.storage === 'cloud' && !isDocEffectivelyArchived(d, books));
  const activeLesson = detail?.lessons.find((l) => l.id === activeLessonId) || detail?.lessons[0];
  const isAIControlled = !detail || detail.course.mode === 'ai_to_human';
  const canHumanEditCurriculum = Boolean(
    detail &&
      cloudUser &&
      detail.course.mode === 'human_to_human' &&
      ((detail.course.owner_id === cloudUser.id && detail.course.role_owner === 'teacher') ||
        (detail.course.peer_user_id === cloudUser.id && detail.course.role_owner === 'student')),
  );
  const studentPerf: TeachingStudentPerformance | undefined = detail?.course.metadata?.student_performance;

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
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowCreate(true)}>
              <Plus size={13} /> 新建课程
            </button>
          </div>
        </div>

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
                {c.subject} · {c.metadata?.course_config?.lesson_count_mode === 'auto' && (!c.lesson_count || c.lesson_count <= 1) ? 'AI 自动规划课时中' : `${c.mastered_count ?? 0}/${c.lesson_count ?? 0} 讲已掌握`}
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
                {studentPerf && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setShowPerfModal(true)}
                  >
                    <Bot size={13} color="var(--accent)" />
                    {isAIControlled ? 'AI 导师学情掌控与评价' : '教师/助教评估看板'}
                    <span className="badge badge-ok" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                      {Math.round(studentPerf.overall_mastery || 0)}%
                    </span>
                  </button>
                )}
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
                  <CustomSelect
                    className="select"
                    style={{ width: 'auto', minWidth: 200, padding: '4px 8px', fontSize: 12.5 }}
                    sheetTitle="切换当前讲次"
                    value={activeLesson?.id || ''}
                    onChange={(e) => setActiveLessonId(e.target.value)}
                  >
                    {detail.lessons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.sort_order}. {l.title} ({l.status === 'mastered' ? '已掌握' : l.status === 'in_progress' ? '学习中' : '待学习'})
                      </option>
                    ))}
                  </CustomSelect>
                  {activeLesson && (
                    <>
                      {canHumanEditCurriculum ? (
                        <button type="button" className="btn btn-sm" onClick={() => void handleCycleLessonStatus(activeLesson)}>
                          切换掌握状态
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm"
                          title="进度由 AI 导师掌控，点击可向 AI 提出进度或难度调整请求"
                          onClick={() => {
                            setMsgDraft(`我希望调整当前课时《${activeLesson.title}》的进度/节奏：`);
                            msgInputRef.current?.focus();
                          }}
                        >
                          <Lock size={12} /> 掌握度 {Math.round(activeLesson.grasp_score || 0)}% · 申请 AI 调整进度
                        </button>
                      )}
                      {activeLesson.quiz_doc_id && onOpenQuizDoc && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            onOpenQuizDoc(activeLesson.quiz_doc_id, {
                              courseId: detail.course.id,
                              courseTitle: detail.course.title,
                              lessonId: activeLesson.id,
                              lessonTitle: activeLesson.title,
                            })
                          }
                        >
                          <ClipboardCheck size={12} /> 前往本讲测验
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div ref={chatScrollRef} className="studio-chat-scroll">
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
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() =>
                                onOpenQuizDoc(m.metadata!.quiz_doc_id, {
                                  courseId: detail.course.id,
                                  courseTitle: detail.course.title,
                                  lessonId: m.lesson_id || activeLesson?.id,
                                  lessonTitle: activeLesson?.title,
                                })
                              }
                            >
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
                  {aiBusy && (
                    <div className="msg-bubble assistant" style={{ maxWidth: '92%', borderColor: 'var(--accent)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4, fontSize: 11.5, color: 'var(--accent)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                          <Bot size={12} /> AI 教学导师 · 实时讲授中…
                        </span>
                      </div>
                      {streamingText ? (
                        <MarkdownLatexView content={streamingText} theme={theme} />
                      ) : (
                        <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>正在结合课程大纲与工具组织授课内容…</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Classroom Input & AI Co-Teaching Action Bar */}
                <form onSubmit={handleSendChat} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <ModelRoutePicker
                      compact
                      ownerKey={cloudUser?.id || 'guest'}
                      featureKey="teaching"
                      value={modelRoute}
                      onChange={setModelRoute}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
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
                      <ClipboardCheck size={12} /> 生成测验并立即做题
                    </button>
                    {aiBusy && (
                      <button type="button" className="btn btn-sm btn-danger" onClick={handleStopAIStream}>
                        <Square size={11} /> 停止输出
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <textarea
                      ref={msgInputRef}
                      className="input"
                      rows={2}
                      value={msgDraft}
                      onChange={(e) => setMsgDraft(e.target.value)}
                      placeholder={
                        detail.course.mode === 'human_to_human'
                          ? '向好友发送课堂发言或讲解要点（也可配合上方按钮召唤 AI 助教）…'
                          : '输入你的疑问、解题思路，或向 AI 导师沟通调整进度与难度…'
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
                      disabled={sendingMsg || aiBusy || !msgDraft.trim()}
                      title={detail.course.mode === 'ai_to_human' ? '发送并由 AI 导师实时回复' : '发送纯文本课堂发言'}
                      onClick={(e) => {
                        if (detail.course.mode === 'ai_to_human') {
                          e.preventDefault();
                          void handleAITurn('teach');
                        }
                      }}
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    {canHumanEditCurriculum ? (
                      '点击课时状态徽章可切换「待学习 → 学习中 → 已掌握」'
                    ) : (
                      <>
                        <Lock size={12} /> 课时状态、大纲节奏与掌握度由 AI 导师统一评测掌控；如需调整，请在课堂中与 AI 沟通。
                      </>
                    )}
                  </span>
                  {canHumanEditCurriculum ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => setEditingLesson({ title: '', objectives: '', outline_md: '', exercises_md: '', status: 'pending' })}
                    >
                      <Plus size={12} /> 新增课时
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        setSubTab('classroom');
                        setMsgDraft('我想结合当前情况与你商量调整大纲与课时安排：');
                      }}
                    >
                      <Sparkles size={12} /> 与 AI 沟通调整大纲
                    </button>
                  )}
                </div>

                {canHumanEditCurriculum && editingLesson && (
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 13.5 }}>{l.sort_order}. {l.title}</strong>
                        {canHumanEditCurriculum ? (
                          <button
                            type="button"
                            className={`badge ${l.status === 'mastered' ? 'badge-ok' : ''}`}
                            style={{ cursor: 'pointer', border: '1px solid var(--border)' }}
                            onClick={() => void handleCycleLessonStatus(l)}
                          >
                            {l.status === 'mastered' ? '已掌握' : l.status === 'in_progress' ? '学习中' : '待学习'}
                          </button>
                        ) : (
                          <span className={`badge ${l.status === 'mastered' ? 'badge-ok' : ''}`}>
                            {l.status === 'mastered' ? '已掌握' : l.status === 'in_progress' ? '学习中' : '待学习'}
                            {l.grasp_score > 0 ? ` · ${Math.round(l.grasp_score)}分` : ''}
                          </span>
                        )}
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
                        {canHumanEditCurriculum && (
                          <>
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
                          </>
                        )}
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
                {canHumanEditCurriculum ? (
                  <>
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
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                      <Lock size={12} /> 教学方案由 AI 导师根据你的测验表现与课堂沟通统一演进调整，不支持手动覆写。
                    </div>
                    <div style={{ overflowY: 'auto', flex: 1, padding: 14, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-elevated)' }}>
                      <MarkdownLatexView content={planDraft || detail.course.lesson_plan_md} theme={theme} />
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input"
                        value={adjustDraft}
                        onChange={(e) => setAdjustDraft(e.target.value)}
                        placeholder="向 AI 导师提出方案调整意见（例如：增加几何直观例题、把第3讲拆细）…"
                      />
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={aiBusy || !adjustDraft.trim()}
                        onClick={() => {
                          const req = adjustDraft.trim();
                          setAdjustDraft('');
                          void handleAITurn('adjust_plan', req);
                        }}
                      >
                        <Sparkles size={13} /> 请 AI 调整方案
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Tab 4: Linked Cross-Workspace Resources */}
            {subTab === 'resources' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, overflowY: 'auto' }}>
                <form onSubmit={handleAddResource} className="studio-inline-form">
                  <strong style={{ fontSize: 12.5 }}>关联跨工作区教学资源（知识库 / 资源仓 / 笔记）</strong>
                  <div className="form-grid-2">
                    <CustomSelect
                      className="select"
                      sheetTitle="选择教学资源类型"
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
                    </CustomSelect>

                    {resKind === 'kb_doc' && (
                      <CustomSelect className="select" sheetTitle="选择云端知识库文档" value={resRefId} onChange={(e) => setResRefId(e.target.value)}>
                        <option value="">选择云端知识库文档…</option>
                        {cloudDocs.map((d) => (
                          <option key={d.id} value={d.id}>{d.title}</option>
                        ))}
                      </CustomSelect>
                    )}
                    {resKind === 'kb_book' && (
                      <CustomSelect className="select" sheetTitle="选择云端知识库书籍" value={resRefId} onChange={(e) => setResRefId(e.target.value)}>
                        <option value="">选择云端知识库书籍…</option>
                        {cloudBooks.map((b) => (
                          <option key={b.id} value={b.id}>{b.title}</option>
                        ))}
                      </CustomSelect>
                    )}
                    {resKind === 'vault_file' && (
                      <CustomSelect className="select" sheetTitle="选择资源仓云端文件" value={resRefId} onChange={(e) => setResRefId(e.target.value)}>
                        <option value="">选择资源仓云端文件…</option>
                        {vaultFiles.map((f) => (
                          <option key={`${f.scope}:${f.rel_path}`} value={`${f.scope}:${f.rel_path}`}>
                            [{f.scope}] {f.rel_path}
                          </option>
                        ))}
                      </CustomSelect>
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
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() =>
                              onOpenQuizDoc(r.ref_id, {
                                courseId: detail.course.id,
                                courseTitle: detail.course.title,
                                lessonId: activeLesson?.id,
                                lessonTitle: activeLesson?.title,
                                quizTitle: r.title,
                              })
                            }
                          >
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

      {showPerfModal && studentPerf && detail && (
        <div className="modal-backdrop" onClick={() => setShowPerfModal(false)}>
          <div
            className="modal-card teach-perf-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={isAIControlled ? 'AI 导师学情掌控与评价' : '教师/助教评估看板'}
          >
            <div className="modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
                <Bot size={18} color="var(--accent)" />
                <span className="modal-title">{isAIControlled ? 'AI 导师学情掌控与评价' : '教师/助教评估看板'}</span>
                <span className="badge mono" style={{ fontSize: 11 }}>{detail.course.title}</span>
              </div>
              <button type="button" className="btn btn-icon" onClick={() => setShowPerfModal(false)} aria-label="关闭">
                <X size={16} />
              </button>
            </div>

            <div className="teach-perf-body">
              <div className="teach-perf-metrics">
                <div className="teach-perf-metric-card">
                  <span className="teach-perf-metric-label">综合掌握度</span>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                    <strong className="teach-perf-metric-val" style={{ color: 'var(--ok)' }}>
                      {Math.round(studentPerf.overall_mastery || 0)}%
                    </strong>
                  </div>
                  <div className="teach-perf-bar-track">
                    <div
                      className="teach-perf-bar-fill"
                      style={{ width: `${Math.min(100, Math.max(0, Math.round(studentPerf.overall_mastery || 0)))}%` }}
                    />
                  </div>
                </div>

                <div className="teach-perf-metric-card">
                  <span className="teach-perf-metric-label">理解层次</span>
                  <strong className="teach-perf-metric-val">
                    {LEVEL_LABELS[studentPerf.understanding_level] || '稳步提升'}
                  </strong>
                </div>

                <div className="teach-perf-metric-card">
                  <span className="teach-perf-metric-label">推荐节奏</span>
                  <strong className="teach-perf-metric-val">
                    {PACING_LABELS[studentPerf.pacing] || '稳步推进'}
                  </strong>
                </div>
              </div>

              {studentPerf.next_focus && (
                <div className="teach-perf-focus-box">
                  <span className="teach-perf-section-title">下步聚焦</span>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.55 }}>
                    {studentPerf.next_focus}
                  </div>
                </div>
              )}

              {studentPerf.teacher_note && (
                <div className="teach-perf-section">
                  <span className="teach-perf-section-title">导师评价与学情诊断</span>
                  <div className="teach-perf-note-box">
                    <MarkdownLatexView content={studentPerf.teacher_note} theme={theme} />
                  </div>
                </div>
              )}

              {((studentPerf.strengths?.length || 0) > 0 || (studentPerf.weaknesses?.length || 0) > 0) && (
                <div className="teach-perf-grid-2">
                  {(studentPerf.strengths?.length || 0) > 0 && (
                    <div className="teach-perf-section">
                      <span className="teach-perf-section-title">优势亮点 ({studentPerf.strengths.length})</span>
                      <div className="teach-perf-tags">
                        {studentPerf.strengths.map((s, idx) => (
                          <span key={`st-${idx}`} className="badge badge-ok" style={{ whiteSpace: 'normal', textAlign: 'left', lineHeight: 1.45 }}>
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {(studentPerf.weaknesses?.length || 0) > 0 && (
                    <div className="teach-perf-section">
                      <span className="teach-perf-section-title">待攻克项 ({studentPerf.weaknesses.length})</span>
                      <div className="teach-perf-tags">
                        {studentPerf.weaknesses.map((wk, idx) => (
                          <span key={`wk-${idx}`} className="badge badge-warn" style={{ whiteSpace: 'normal', textAlign: 'left', lineHeight: 1.45 }}>
                            {wk}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(studentPerf.quiz_history?.length || 0) > 0 && (
                <div className="teach-perf-section">
                  <span className="teach-perf-section-title">随堂测验记录 ({studentPerf.quiz_history!.length})</span>
                  <div className="teach-perf-quiz-list">
                    {[...studentPerf.quiz_history!].reverse().map((rec, idx) => (
                      <div key={`${rec.quiz_doc_id}-${idx}`} className="teach-perf-quiz-row">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{rec.quiz_title || '随堂测验'}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                            对 {rec.correct_count} / 共 {rec.total_questions} 题 · {rec.submitted_at ? rec.submitted_at.slice(0, 16).replace('T', ' ') : ''}
                          </div>
                        </div>
                        <span className={`badge mono ${rec.percent >= 80 ? 'badge-ok' : rec.percent >= 60 ? '' : 'badge-warn'}`}>
                          {Math.round(rec.percent)}% ({rec.earned_score}/{rec.total_score})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="modal-actions-end" style={{ marginTop: 14, flexShrink: 0 }}>
              {!canHumanEditCurriculum && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setShowPerfModal(false);
                    setSubTab('classroom');
                    setMsgDraft('我想结合当前表现与你沟通调整后续学习节奏和重点：');
                    window.setTimeout(() => msgInputRef.current?.focus(), 30);
                  }}
                >
                  <Sparkles size={14} /> 与 AI 协商调整
                </button>
              )}
              <button type="button" className="btn" onClick={() => setShowPerfModal(false)}>
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreate && (
        <div className="modal-backdrop">
          <div
            className="modal-card"
            style={{ maxWidth: 660, maxHeight: '90dvh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <GraduationCap size={18} color="var(--accent)" />
                <span className="modal-title">新建 1 对 1 教学课程</span>
              </div>
              <button type="button" className="btn btn-icon" onClick={() => setShowCreate(false)} aria-label="关闭">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateCourse} style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', paddingRight: 2 }}>
              <div className="form-grid-2">
                <div>
                  <label className="field-label">教学模式</label>
                  <CustomSelect
                    className="select"
                    sheetTitle="选择教学模式"
                    value={newMode}
                    onChange={(e) => {
                      const nextMode = e.target.value as 'ai_to_human' | 'human_to_human';
                      setNewMode(nextMode);
                      if (nextMode === 'human_to_human' && newLessonCount <= 0) {
                        setNewLessonCount(5);
                      } else if (nextMode === 'ai_to_human') {
                        setNewLessonCount(0);
                      }
                    }}
                  >
                    <option value="ai_to_human">AI 1 对 1（AI 教师全权授课与考核）</option>
                    <option value="human_to_human">好友 1 对 1（真人结对 + AI 助教）</option>
                  </CustomSelect>
                </div>
                <div>
                  <label className="field-label">难度层次</label>
                  <CustomSelect className="select" sheetTitle="选择难度层次" value={newLevel} onChange={(e) => setNewLevel(e.target.value)}>
                    <option value="零基础">零基础</option>
                    <option value="进阶提升">进阶提升</option>
                    <option value="冲刺研究">冲刺研究</option>
                  </CustomSelect>
                </div>
              </div>

              {newMode === 'human_to_human' && (
                <div className="form-grid-2">
                  <div>
                    <label className="field-label">选择好友</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <CustomSelect
                        className="select"
                        sheetTitle="选择教学好友"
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
                      </CustomSelect>
                      {onOpenFriends && (
                        <button type="button" className="btn btn-sm" onClick={onOpenFriends}>
                          管理
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="field-label">我在课程中的身份</label>
                    <CustomSelect
                      className="select"
                      sheetTitle="选择课程身份"
                      value={newRoleOwner}
                      onChange={(e) => setNewRoleOwner(e.target.value as 'student' | 'teacher')}
                    >
                      <option value="student">学生（请好友指导）</option>
                      <option value="teacher">教师（辅导好友）</option>
                    </CustomSelect>
                  </div>
                </div>
              )}

              <div className="form-grid-2">
                <div>
                  <label className="field-label">课程名称</label>
                  <input
                    className="input"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="如：矩阵分析专题精讲"
                  />
                </div>
                <div>
                  <label className="field-label">学科方向</label>
                  <input
                    className="input"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="如：数学 / 机器学习 / 英语"
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div>
                  <label className="field-label">课时数安排</label>
                  <CustomSelect
                    className="select"
                    sheetTitle="选择课时数安排"
                    value={String(newLessonCount)}
                    onChange={(e) => setNewLessonCount(Number(e.target.value))}
                  >
                    {newMode === 'ai_to_human' && (
                      <option value={0}>自动（由 AI 导师自主规划最佳课时）</option>
                    )}
                    {[2, 3, 4, 5, 6, 8, 10, 12, 16].map((cnt) => (
                      <option key={cnt} value={cnt}>{cnt} 讲课时</option>
                    ))}
                  </CustomSelect>
                </div>
                <div>
                  <label className="field-label">教学重点偏好（可选）</label>
                  <input
                    className="input"
                    value={newFocusNote}
                    onChange={(e) => setNewFocusNote(e.target.value)}
                    placeholder="如：侧重推导证明与易错辨析"
                  />
                </div>
              </div>

              <div>
                <label className="field-label">学习目标与期望达成效果</label>
                <textarea
                  className="input"
                  rows={2}
                  value={newGoal}
                  onChange={(e) => setNewGoal(e.target.value)}
                  placeholder="描述希望掌握的核心能力、前置基础或考核目标..."
                />
              </div>

              <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong style={{ fontSize: 12.5 }}>
                  引用知识库参考资料（已选 {newRefBookIds.length} 本书 · {newRefDocIds.length} 篇文档）
                </strong>
                <div className="form-grid-2">
                  <div>
                    <label className="field-label">从云端书籍添加</label>
                    <CustomSelect
                      className="select"
                      sheetTitle="添加云端书籍作为参考"
                      value=""
                      onChange={(e) => {
                        const id = e.target.value;
                        if (id && !newRefBookIds.includes(id)) {
                          setNewRefBookIds((p) => [...p, id]);
                        }
                      }}
                    >
                      <option value="">
                        {cloudBooks.length === 0 ? '暂无可选云端书籍' : '选择知识库书籍添加到参考...'}
                      </option>
                      {cloudBooks
                        .filter((b) => !newRefBookIds.includes(b.id))
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title}
                          </option>
                        ))}
                    </CustomSelect>
                  </div>
                  <div>
                    <label className="field-label">从云端文档添加</label>
                    <CustomSelect
                      className="select"
                      sheetTitle="添加云端文档作为参考"
                      value=""
                      onChange={(e) => {
                        const id = e.target.value;
                        if (id && !newRefDocIds.includes(id)) {
                          setNewRefDocIds((p) => [...p, id]);
                        }
                      }}
                    >
                      <option value="">
                        {cloudDocs.length === 0 ? '暂无可选云端文档' : '选择知识库文档添加到参考...'}
                      </option>
                      {cloudDocs
                        .filter((d) => !newRefDocIds.includes(d.id))
                        .map((d) => {
                          const bk = d.book_id ? cloudBooks.find((b) => b.id === d.book_id) : null;
                          return (
                            <option key={d.id} value={d.id}>
                              {bk ? `${bk.title} / ` : ''}{d.title}
                            </option>
                          );
                        })}
                    </CustomSelect>
                  </div>
                </div>
                {(newRefBookIds.length > 0 || newRefDocIds.length > 0) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {newRefBookIds.map((id) => {
                      const b = cloudBooks.find((x) => x.id === id);
                      if (!b) return null;
                      return (
                        <span key={`sel_b_${id}`} className="ref-picker-chip is-selected">
                          <BookOpen size={12} />
                          <span>{b.title}</span>
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ padding: 0, width: 16, height: 16 }}
                            aria-label="移除参考书籍"
                            onClick={() => setNewRefBookIds((p) => p.filter((x) => x !== id))}
                          >
                            <X size={11} />
                          </button>
                        </span>
                      );
                    })}
                    {newRefDocIds.map((id) => {
                      const d = cloudDocs.find((x) => x.id === id);
                      if (!d) return null;
                      return (
                        <span key={`sel_d_${id}`} className="ref-picker-chip is-selected">
                          <FileText size={12} />
                          <span>{d.title}</span>
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ padding: 0, width: 16, height: 16 }}
                            aria-label="移除参考文档"
                            onClick={() => setNewRefDocIds((p) => p.filter((x) => x !== id))}
                          >
                            <X size={11} />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={newAutoGen}
                  onChange={(e) => setNewAutoGen(e.target.checked)}
                />
                <span>创建后立即自动根据课程信息与参考资料生成大纲、课时编排与教案</span>
              </label>

              <div className="modal-actions-end">
                <button type="button" className="btn" onClick={() => setShowCreate(false)}>取消</button>
                <button type="submit" className="btn btn-primary" disabled={creating || !newTitle.trim()}>
                  {creating ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                  {creating ? '创建中...' : '创建教学课程'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
