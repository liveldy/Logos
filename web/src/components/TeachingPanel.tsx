import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Edit3,
  Eye,
  FileText,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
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
  TeachingCourseBook,
  TeachingCourseDetail,
  TeachingCourseDoc,
  TeachingLesson,
  TeachingLessonSwitch,
  TeachingQuizLaunch,
  TeachingResource,
  TeachingStudentPerformance,
} from '../types';
import { ttsPlayer } from '../utils/ttsPlayer';
import { appendTranscriptText } from '../utils/recorderStore';
import { taskStatus } from '../utils/taskStatus';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import { translateText, useI18n } from '../i18n';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { useFilePreview } from './FilePreviewModal';
import { MarkdownLatexView } from './MarkdownLatexView';
import { MathFormulaKeyboard } from './MathFormulaKeyboard';
import { ModelRoutePicker } from './ModelRoutePicker';
import { VoiceInputButton } from './VoiceInputButton';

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

const getLevelLabel = (lvl: string) => {
  switch (lvl) {
    case 'beginner':
      return translateText('初学起步', 'Beginner');
    case 'developing':
      return translateText('稳步提升', 'Developing');
    case 'proficient':
      return translateText('熟练掌握', 'Proficient');
    case 'mastered':
      return translateText('融会贯通', 'Mastered');
    default:
      return translateText('稳步提升', 'Developing');
  }
};

const getPacingLabel = (pacing: string) => {
  switch (pacing) {
    case 'slow_down':
      return translateText('放慢巩固', 'Slow & Reinforce');
    case 'steady':
      return translateText('稳步推进', 'Steady Pace');
    case 'accelerate':
      return translateText('加速进阶', 'Accelerate');
    default:
      return translateText('稳步推进', 'Steady Pace');
  }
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
  const { tx } = useI18n();
  const { openFilePreview } = useFilePreview();

  const [courses, setCourses] = useState<TeachingCourse[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [activeId, setActiveId] = useState('');
  const [detail, setDetail] = useState<TeachingCourseDetail | null>(null);
  const [subTab, setSubTab] = useState<'classroom' | 'syllabus' | 'plan' | 'resources'>('classroom');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDet, setLoadingDet] = useState(false);

  const [showPerfModal, setShowPerfModal] = useState(false);
  const [sideCollapsed, setSideCollapsed] = useState(false);
  const [courseHeaderCollapsed, setCourseHeaderCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 900,
  );
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');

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
  const activeLessonIdRef = useRef('');
  const [msgDraft, setMsgDraft] = useState('');
  const [adjustDraft, setAdjustDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [planBusy, setPlanBusy] = useState(false);
  const [modelRoute, setModelRoute] = useState<FeatureModelRoute>(() => ({}));
  const [composerOpen, setComposerOpen] = useState(true);
  const [mathImeTarget, setMathImeTarget] = useState<'classroom' | 'plan' | null>(null);
  const [mathImeSuppressOS, setMathImeSuppressOS] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 900,
  );
  const streamAbortRef = useRef<AbortController | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const msgInputRef = useRef<HTMLTextAreaElement | null>(null);
  const adjustInputRef = useRef<HTMLInputElement | null>(null);
  const lastAnalyzeSeqRef = useRef<number>(0);
  const handleAITurnRef = useRef<((action: 'teach' | 'socratic' | 'check_answer' | 'generate_quiz' | 'generate_plan' | 'adjust_plan' | 'analyze_quiz', overridePrompt?: string, overrideCourseId?: string, overrideLessonId?: string) => Promise<void>) | null>(null);

  // Plan edit state
  const [planDraft, setPlanDraft] = useState('');
  const [summaryDraft, setSummaryDraft] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);

  // Lesson edit drawer
  const [editingLesson, setEditingLesson] = useState<Partial<TeachingLesson> | null>(null);

  // Add resource & Course Books/Docs library state
  const [resKind, setResKind] = useState<'kb_doc' | 'kb_book' | 'vault_file' | 'note'>('kb_doc');
  const [resRefId, setResRefId] = useState('');
  const [resTitle, setResTitle] = useState('');
  const [resSummary, setResSummary] = useState('');
  const [vaultFiles, setVaultFiles] = useState<CloudStorageFile[]>([]);
  const [expandedBookIds, setExpandedBookIds] = useState<Record<string, boolean>>({});
  const [showNewBookForm, setShowNewBookForm] = useState(false);
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookSection, setNewBookSection] = useState('notes');
  const [newBookDesc, setNewBookDesc] = useState('');
  const [editingCourseDoc, setEditingCourseDoc] = useState<{
    id?: string;
    book_id: string;
    lesson_id: string;
    doc_kind: string;
    title: string;
    content_md: string;
    summary: string;
    mode: 'preview' | 'edit';
  } | null>(null);
  const [savingCourseDoc, setSavingCourseDoc] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportStatusDraft, setReportStatusDraft] = useState<'pending' | 'in_progress' | 'mastered'>('in_progress');
  const [reportScoreDraft, setReportScoreDraft] = useState<number>(80);
  const [reportSummaryDraft, setReportSummaryDraft] = useState('');
  const [reportAdjustDraft, setReportAdjustDraft] = useState('');
  const [sendingReport, setSendingReport] = useState(false);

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
        setMobileView('detail');
      } else if (cList.length === 0) {
        setMobileView('list');
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('加载教学课程失败', 'Failed to load teaching courses'), 'error');
    } finally {
      setLoadingList(false);
    }
  }, [cloudUser?.id]);

  const updateActiveLessonId = useCallback((nextId: string) => {
    activeLessonIdRef.current = nextId;
    setActiveLessonId(nextId);
  }, []);

  const openChatDialog = useCallback(
    (opts?: { prefill?: string; openMathIme?: boolean }) => {
      setSubTab('classroom');
      setMobileView('detail');
      setComposerOpen(true);
      if (typeof window !== 'undefined' && window.innerWidth <= 900) {
        setCourseHeaderCollapsed(true);
      }
      if (opts?.prefill !== undefined) {
        setMsgDraft(opts.prefill);
      }
      if (opts?.openMathIme !== undefined) {
        setMathImeTarget(opts.openMathIme ? 'classroom' : null);
      }
      window.setTimeout(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
        msgInputRef.current?.focus({ preventScroll: false });
        msgInputRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 40);
    },
    [],
  );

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
        const curLid = activeLessonIdRef.current;
        if (curLid && !d.lessons.some((l) => l.id === curLid)) {
          updateActiveLessonId('');
        }
        setExpandedBookIds((prev) => {
          if (Object.keys(prev).length > 0 || !(d.books && d.books.length > 0)) return prev;
          const initMap: Record<string, boolean> = {};
          d.books.forEach((b) => {
            initMap[b.id] = true;
          });
          return initMap;
        });
      } catch (e: any) {
        dialog.toast(e?.message || tx('读取课程详情失败', 'Failed to load course details'), 'error');
      } finally {
        setLoadingDet(false);
      }
    },
    [cloudUser?.id, updateActiveLessonId],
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
  }, [cloudUser, detail?.messages?.length, streamingText, activeLessonId, composerOpen, mathImeTarget]);

  useEffect(() => {
    if (!cloudUser || !autoAnalyzeTrigger || !autoAnalyzeTrigger.seq) return;
    if (autoAnalyzeTrigger.seq === lastAnalyzeSeqRef.current) return;
    lastAnalyzeSeqRef.current = autoAnalyzeTrigger.seq;
    setActiveId(autoAnalyzeTrigger.courseId);
    setMobileView('detail');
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
        <strong style={{ fontSize: 16 }}>{tx('1 对 1 教学体系', '1-on-1 Teaching Studio')}</strong>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', maxWidth: 420, lineHeight: 1.6 }}>
          {tx('支持「AI 专属导师 1 对 1」与「好友间 1 对 1 教学 + AI 助教」，串联大纲生成、教案演进、随堂测验与课程书籍沉淀。请先登录账号启用云端课程同步。', 'Supports 1-on-1 AI Tutor and Peer Tutoring + AI Assistant, integrating syllabus generation, lessons, quizzes, and course books. Sign in to enable cloud sync.')}
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          {tx('通过 Holos 登录启用', 'Sign in with Holos')}
        </button>
      </div>
    );
  }

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    if (newMode === 'human_to_human' && !newPeerId) {
      dialog.toast(tx('好友 1 对 1 课程需要先选择一名好友', 'Select a friend first for 1-on-1 Peer course'), 'warn');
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
      updateActiveLessonId('');
      setDetail(det);
      setMobileView('detail');
      dialog.toast(
        shouldAutoGen
          ? tx('课程已创建，总控规划智能体正在生成大纲与课程书籍...', 'Course created; Coordinator Agent is generating syllabus & course books...')
          : tx('教学课程已创建', 'Teaching course created'),
        'success'
      );
      if (shouldAutoGen) {
        void handleAITurn('generate_plan', '', det.course.id, '');
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('创建课程失败', 'Failed to create course'), 'error');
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
      dialog.toast(err?.message || tx('发送失败', 'Failed to send'), 'error');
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
    const targetCourseTitle = detail?.course.id === targetCourseId ? detail.course.title : tx('1对1课程', '1-on-1 Course');
    const isGlobalPlanAction = action === 'generate_plan' || action === 'adjust_plan';
    const targetLessonId = isGlobalPlanAction
      ? ''
      : (overrideLessonId !== undefined ? overrideLessonId : activeLessonId);
    const promptToSend = (overridePrompt !== undefined ? overridePrompt : msgDraft).trim();
    if (overridePrompt === undefined && promptToSend) {
      setMsgDraft('');
    }
    setAiBusy(true);
    setStreamingText('');
    setSubTab('classroom');
    const ctrl = new AbortController();
    streamAbortRef.current = ctrl;
    const teachingTaskId = taskStatus.start({
      title: tx(`教学导师：${targetCourseTitle}`, `Teaching Tutor: ${targetCourseTitle}`),
      detail: tx('正在生成教学回复…', 'Generating lesson reply…'),
      onCancel: () => ctrl.abort(),
    });
    let launchedQuiz: TeachingQuizLaunch | null = null;
    let switchedLesson: TeachingLessonSwitch | null = null;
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
          } else if (evt.type === 'teaching_lesson_switch' && evt.data) {
            switchedLesson = evt.data as TeachingLessonSwitch;
          }
        },
        ctrl.signal,
      );
      setStreamingText('');
      const sw = doneRes?.switch_lesson || switchedLesson;
      if (sw?.to_lesson_id) {
        updateActiveLessonId(sw.to_lesson_id);
      }
      if (doneRes?.detail) {
        setDetail(doneRes.detail);
        setPlanDraft(doneRes.detail.course.lesson_plan_md || '');
        setSummaryDraft(doneRes.detail.course.syllabus_summary || '');
      } else {
        await loadDetail(targetCourseId);
      }
      if (sw?.to_lesson_id) {
        updateActiveLessonId(sw.to_lesson_id);
        setSubTab('classroom');
        setMobileView('detail');
        dialog.toast(
          tx(`已协同切换至第 ${sw.to_sort_order} 讲《${sw.to_lesson_title}》`, `Switched to Lesson ${sw.to_sort_order}: ${sw.to_lesson_title}`),
          'success',
        );
      }
      await loadCoursesAndFriends();
      onKBRefresh?.();

      const ql = doneRes?.quiz_launch || launchedQuiz;
      if (ql) {
        if (onLaunchTeachingQuiz) {
          onLaunchTeachingQuiz(ql, doneRes?.detail?.course.title || targetCourseTitle);
          dialog.toast(tx(`AI 导师已生成测验《${ql.title}》并拉起测验工坊`, `AI Tutor generated quiz "${ql.title}" and opened Quiz Workbench`), 'success');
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
      taskStatus.finish(teachingTaskId, tx('教学回复完成', 'Teaching reply complete'));
    } catch (err: any) {
      if (isAbortError(err)) {
        taskStatus.cancel(teachingTaskId, tx('已停止教学回复', 'Teaching reply stopped'));
      } else {
        taskStatus.fail(teachingTaskId, err?.message || tx('AI 教学导师响应失败', 'AI Teaching Tutor response failed'));
        dialog.toast(err?.message || tx('AI 教学导师响应失败', 'AI Teaching Tutor response failed'), 'error');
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
      dialog.toast(tx('教学方案已保存', 'Teaching plan saved'), 'success');
      await loadDetail(detail.course.id);
    } catch (e: any) {
      dialog.toast(e?.message || tx('保存失败', 'Failed to save'), 'error');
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
      dialog.toast(tx('课时教案已保存', 'Lesson plan saved'), 'success');
      await loadDetail(detail.course.id);
      await loadCoursesAndFriends();
    } catch (err: any) {
      dialog.toast(err?.message || tx('保存课时失败', 'Failed to save lesson'), 'error');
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
      dialog.toast(e?.message || tx('状态更新失败', 'Failed to update status'), 'error');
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
        dialog.toast(tx('请选择一个资源仓文件', 'Please select a Vault file'), 'warn');
        return;
      }
      payload.title = resTitle.trim() || f.name;
      payload.ref_id = `${f.scope}:${f.rel_path}`;
      payload.url = api.getCloudStorageDownloadUrl(f.scope, f.rel_path, false);
      payload.summary = resSummary.trim() || tx('资源仓文件 · {{scope}}/{{path}}', 'Vault file · {{scope}}/{{path}}', { scope: f.scope, path: f.rel_path });
    } else if (resKind === 'kb_doc' && !resRefId) {
      dialog.toast(tx('请选择一篇知识库文档', 'Please select a Knowledge Base document'), 'warn');
      return;
    } else if (resKind === 'kb_book' && !resRefId) {
      dialog.toast(tx('请选择一本知识库书籍', 'Please select a Knowledge Base book'), 'warn');
      return;
    } else if (resKind === 'note' && !resTitle.trim()) {
      dialog.toast(tx('请输入资源标题', 'Please enter a resource title'), 'warn');
      return;
    }

    try {
      await api.addTeachingResource(detail.course.id, payload);
      setResTitle('');
      setResSummary('');
      dialog.toast(tx('已添加到教学资源库', 'Added to teaching resources'), 'success');
      await loadDetail(detail.course.id);
    } catch (err: any) {
      dialog.toast(err?.message || tx('添加教学资源失败', 'Failed to add teaching resource'), 'error');
    }
  };

  const cloudBooks = books.filter((b) => b.storage === 'cloud' && !b.archived);
  const cloudDocs = docs.filter((d) => d.storage === 'cloud' && !isDocEffectivelyArchived(d, books));
  const activeLesson = activeLessonId ? detail?.lessons.find((l) => l.id === activeLessonId) || null : null;
  const isCoordinatorThread = !activeLesson;
  const threadMessages = useMemo(() => {
    if (!detail) return [];
    return detail.messages.filter((m) =>
      isCoordinatorThread ? m.thread_type === 'coordinator' || !m.lesson_id : m.lesson_id === activeLesson?.id,
    );
  }, [detail, isCoordinatorThread, activeLesson?.id]);
  const courseBooks: TeachingCourseBook[] = detail?.books || [];
  const courseDocs: TeachingCourseDoc[] = detail?.docs || [];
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
    <div
      className={`split-studio-grid teaching-studio-grid ${sideCollapsed ? 'is-side-collapsed' : ''} ${
        mobileView === 'detail' && (activeId || detail) ? 'is-mobile-detail' : 'is-mobile-list'
      }`}
    >
      {/* Left Course Column */}
      <aside className="split-studio-side">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <strong style={{ fontSize: 13 }}>{tx(`1 对 1 教学课程 (${courses.length})`, `1-on-1 Courses (${courses.length})`)}</strong>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="btn btn-sm" onClick={() => void loadCoursesAndFriends()} title={tx('刷新', 'Refresh')}>
              <RefreshCw size={12} className={loadingList ? 'spin' : ''} />
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowCreate(true)}>
              <Plus size={13} /> {tx('新建课程', 'New Course')}
            </button>
            <button
              type="button"
              className="btn btn-sm teaching-desktop-collapse-btn"
              onClick={() => setSideCollapsed(true)}
              title={tx('收起课程列表', 'Collapse course list')}
            >
              <PanelLeftClose size={13} />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', flex: 1 }}>
          {courses.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`studio-list-card ${activeId === c.id ? 'is-active' : ''}`}
              onClick={() => {
                setActiveId(c.id);
                updateActiveLessonId('');
                setMobileView('detail');
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="badge" style={{ fontSize: 10 }}>
                  {c.mode === 'human_to_human' ? tx('好友 1对1', 'Peer 1-on-1') : tx('AI 1对1', 'AI 1-on-1')}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--accent)' }}>{Math.round(c.progress_pct)}%</span>
              </div>
              <div style={{ fontWeight: 600, fontSize: 13, marginTop: 4 }}>{c.title}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                {c.subject} · {c.metadata?.course_config?.lesson_count_mode === 'auto' && (!c.lesson_count || c.lesson_count <= 1) ? tx('AI 自动规划课时中', 'AI planning...') : tx(`${c.mastered_count ?? 0}/${c.lesson_count ?? 0} 讲已掌握`, `${c.mastered_count ?? 0}/${c.lesson_count ?? 0} mastered`)}
              </div>
            </button>
          ))}
          {courses.length === 0 && !showCreate && (
            <div className="storage-empty-row">{tx('点击上方「+ 新建」开设你的第一门 1 对 1 课程', 'Click "+ New Course" above to start a 1-on-1 course')}</div>
          )}
        </div>
      </aside>

      {/* Main Course Workspace */}
      <div className="split-studio-main">
        {sideCollapsed && !detail && (
          <div className="teaching-course-topbar">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSideCollapsed(false)}
            >
              <PanelLeftOpen size={13} /> {tx('展开课程列表', 'Show Courses')} ({courses.length})
            </button>
          </div>
        )}
        {!detail ? (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
            <GraduationCap size={30} color="var(--accent)" />
            <div style={{ marginTop: 8, fontWeight: 600 }}>{loadingDet ? tx('正在加载课程...', 'Loading course...') : tx('选择或新建一门教学课程', 'Select or create a course')}</div>
          </div>
        ) : (
          <>
            {/* Course Header */}
            <div className="teaching-course-topbar">
              <div className="teaching-course-topbar-left">
                <button
                  type="button"
                  className="btn btn-sm teaching-mobile-back-btn"
                  onClick={() => setMobileView('list')}
                  title={tx('返回课程列表', 'Back to courses')}
                >
                  <ArrowLeft size={13} /> {tx('课程', 'Courses')} ({courses.length})
                </button>
                {sideCollapsed && (
                  <button
                    type="button"
                    className="btn btn-sm teaching-desktop-expand-btn"
                    onClick={() => setSideCollapsed(false)}
                    title={tx('展开左侧课程列表', 'Expand course list')}
                  >
                    <PanelLeftOpen size={13} /> {tx('课程列表', 'Courses')} ({courses.length})
                  </button>
                )}
                <span className="teaching-course-topbar-title">{detail.course.title}</span>
                <span className="pill" style={{ fontSize: 10.5, padding: '1px 7px' }}>
                  {detail.course.progress_pct}%
                </span>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setCourseHeaderCollapsed((v) => !v)}
                title={courseHeaderCollapsed ? tx('展开课程详情与操作', 'Expand course details & actions') : tx('收起课程详情以扩大空间', 'Collapse course details')}
              >
                {courseHeaderCollapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                <span>{courseHeaderCollapsed ? tx('展开详情', 'Details') : tx('收起', 'Collapse')}</span>
              </button>
            </div>
            <div className={`studio-header-bar${courseHeaderCollapsed ? ' is-collapsed' : ''}`}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15.5 }}>{detail.course.title}</strong>
                  <span className="badge badge-ok" style={{ fontSize: 10.5 }}>
                    {detail.course.mode === 'human_to_human'
                      ? `${tx('1对1好友：', 'Peer 1-on-1: ')}${detail.course.owner_id === cloudUser.id ? detail.course.peer_user?.display_name || tx('好友', 'Peer') : detail.course.owner_user?.display_name || tx('好友', 'Peer')}`
                      : tx('AI 导师 1 对 1', 'AI Tutor 1-on-1')}
                  </span>
                  <span className="badge">{detail.course.level}</span>
                  <span className="badge mono">{tx(`掌握进度 ${Math.round(detail.course.progress_pct)}%`, `Mastery ${Math.round(detail.course.progress_pct)}%`)}</span>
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
                    {isAIControlled ? tx('AI 导师学情掌控与评价', 'AI Mastery & Evaluation') : tx('教师/助教评估看板', 'Tutor Evaluation')}
                    <span className="badge badge-ok" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                      {Math.round(studentPerf.overall_mastery || 0)}%
                    </span>
                  </button>
                )}
                <button type="button" className="btn btn-sm" disabled={planBusy} onClick={() => void handleGeneratePlan()}>
                  {planBusy ? <Loader2 size={13} className="logos-spin" /> : <Sparkles size={13} />} {tx('AI 生成大纲与方案', 'AI Plan Syllabus')}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => setSubTab('resources')}>
                  <BookOpen size={13} /> {tx(`课程书籍库 (${courseBooks.length})`, `Course Books (${courseBooks.length})`)}
                </button>
                {detail.course.owner_id === cloudUser.id && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={async () => {
                      const ok = await dialog.confirm({
                        title: tx('删除课程', 'Delete Course'),
                        message: tx('确认删除《{{title}}》？', 'Delete "{{title}}"?', { title: detail.course.title }),
                        confirmText: tx('确认删除', 'Delete'),
                        danger: true,
                      });
                      if (!ok) return;
                      await api.deleteTeachingCourse(detail.course.id);
                      setActiveId('');
                      setMobileView('list');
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
                {tx('1对1 互动课堂', 'Classroom')}
              </button>
              <button type="button" className={`settings-tab-btn ${subTab === 'syllabus' ? 'active' : ''}`} onClick={() => setSubTab('syllabus')}>
                {tx(`大纲与课时 (${detail.lessons.length})`, `Syllabus (${detail.lessons.length})`)}
              </button>
              <button type="button" className={`settings-tab-btn ${subTab === 'plan' ? 'active' : ''}`} onClick={() => setSubTab('plan')}>
                {tx('教学方案', 'Plan')}
              </button>
              <button type="button" className={`settings-tab-btn ${subTab === 'resources' ? 'active' : ''}`} onClick={() => setSubTab('resources')}>
                {tx(`课程书籍与资料 (${courseDocs.length})`, `Books & Docs (${courseDocs.length})`)}
              </button>
            </div>

            {/* Tab 1: Live 1-on-1 Classroom */}
            {subTab === 'classroom' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
                <div className="teaching-agent-bar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1, minWidth: 200 }}>
                    <span className={`badge ${isCoordinatorThread ? 'badge-ok' : ''}`} style={{ fontSize: 11 }}>
                      {isCoordinatorThread
                        ? tx('🎯 总控规划智能体', '🎯 Coordinator Agent')
                        : tx(`📖 第 ${activeLesson?.sort_order || '?'} 讲 · 授课子智能体`, `📖 Lesson ${activeLesson?.sort_order || '?'} · Sub-Agent`)}
                    </span>
                    <CustomSelect
                      className="select"
                      style={{ width: 'auto', flex: 1, minWidth: 165, maxWidth: 320, padding: '4px 8px', fontSize: 12.5 }}
                      sheetTitle={tx('切换教学智能体对话（总控 / 各讲子智能体）', 'Switch Agent Thread')}
                      value={activeLesson?.id || ''}
                      onChange={(e) => updateActiveLessonId(e.target.value)}
                    >
                      <option value="">{tx('🎯 总控规划智能体（统筹大纲与方案）', '🎯 Coordinator Agent (Syllabus & Planning)')}</option>
                      {detail.lessons.map((l) => (
                        <option key={l.id} value={l.id}>
                          📖 {l.sort_order}. {l.title} ({l.status === 'mastered' ? tx('已掌握', 'Mastered') : l.status === 'in_progress' ? tx('学习中', 'In Progress') : tx('待学习', 'Pending')})
                        </option>
                      ))}
                    </CustomSelect>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {isCoordinatorThread ? (
                      <span className="teaching-agent-coord-hint" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {tx('统筹大纲、全局方案与各分讲子智能体情况汇报', 'Manages syllabus, plan & receives reports from lesson sub-agents')}
                      </span>
                    ) : (
                      activeLesson && (
                        <>
                          {canHumanEditCurriculum ? (
                            <button type="button" className="btn btn-sm" onClick={() => void handleCycleLessonStatus(activeLesson)}>
                              {tx('切换掌握状态', 'Cycle Status')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm"
                              title={tx('进度由 AI 导师掌控，点击可向总控或本讲提出调整请求', 'AI tracks progress; click to request pacing adjustment')}
                              onClick={() =>
                                openChatDialog({
                                  prefill: tx(`我希望调整当前课时《${activeLesson.title}》的进度/节奏：`, `I would like to adjust the pacing for "${activeLesson.title}": `),
                                })
                              }
                            >
                              <Lock size={12} /> {tx(`掌握度 ${Math.round(activeLesson.grasp_score || 0)}%`, `Mastery ${Math.round(activeLesson.grasp_score || 0)}%`)}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setReportStatusDraft(activeLesson.status);
                              setReportScoreDraft(Math.round(activeLesson.grasp_score || 75));
                              setReportSummaryDraft('');
                              setReportAdjustDraft('');
                              setShowReportModal(true);
                            }}
                          >
                            <Layers size={12} /> {tx('汇报情况给总控', 'Report to Coordinator')}
                          </button>
                          <button type="button" className="btn btn-sm" onClick={() => updateActiveLessonId('')}>
                            {tx('返回总控对话', 'Back to Coordinator')}
                          </button>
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
                              <ClipboardCheck size={12} /> {tx('前往本讲测验', 'Take Quiz')}
                            </button>
                          )}
                        </>
                      )
                    )}
                  </div>
                </div>

                <div ref={chatScrollRef} className="studio-chat-scroll">
                  {threadMessages.length === 0 && !aiBusy && (
                    <div className="storage-empty-row">
                      {isCoordinatorThread
                        ? tx('这里是总控规划智能体对话区，用于制定课程大纲、整体方案与查看各分讲子智能体汇报。', 'Coordinator Agent thread: plans syllabus, overall study roadmap, and reviews lesson sub-agent reports.')
                        : tx('这里是《{{title}}》专属子智能体对话区，可针对本讲深入讲解、出题或向总控反映学习情况。', 'Dedicated sub-agent thread for "{{title}}": deep explanations, exercises, and progress reporting.', { title: activeLesson?.title || '' })}
                    </div>
                  )}
                  {threadMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`msg-bubble ${m.sender_type === 'human' && m.sender_id === cloudUser.id ? 'user' : 'assistant'}`}
                      style={{ maxWidth: '94%', borderColor: m.metadata?.subagent_report ? 'var(--accent)' : undefined }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4, fontSize: 11.5, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                          {m.sender_type === 'ai' ? <Bot size={12} color="var(--accent)" /> : <UserCheck size={12} />}
                          {m.sender_name}
                          <span className="badge" style={{ fontSize: 10 }}>
                            {m.metadata?.subagent_report
                              ? tx('子智能体汇报', 'Sub-Agent Report')
                              : m.role === 'teacher'
                                ? tx('教师', 'Teacher')
                                : m.role === 'ai_tutor'
                                  ? (isCoordinatorThread ? tx('总控智能体', 'Coordinator') : tx('分讲子智能体', 'Lesson Sub-Agent'))
                                  : m.role === 'system'
                                    ? tx('系统', 'System')
                                    : tx('学生', 'Student')}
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
                              {tx('去测验工坊作答', 'Open Quiz')}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '2px 6px' }}
                            title={tx('朗读本段', 'Read aloud')}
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
                    <div className="msg-bubble assistant" style={{ maxWidth: '94%', borderColor: 'var(--accent)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4, fontSize: 11.5, color: 'var(--accent)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                          <Bot size={12} /> {isCoordinatorThread ? tx('总控规划智能体', 'Coordinator Agent') : tx('分讲授课子智能体', 'Lesson Sub-Agent')} · {tx('实时讲授中…', 'Teaching live…')}
                        </span>
                      </div>
                      {streamingText ? (
                        <MarkdownLatexView content={streamingText} theme={theme} />
                      ) : (
                        <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{tx('正在结合课程大纲与课程内资料组织内容…', 'Organizing content from course syllabus & materials…')}</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Classroom Input & AI Co-Teaching Action Bar */}
                {!composerOpen ? (
                  <div className="teaching-mobile-composer-bar">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1, justifyContent: 'center' }}
                      onClick={() => openChatDialog()}
                    >
                      <MessageSquare size={14} /> {tx('呼出教学对话框 / 提问与交流', 'Open Teaching Dialog / Ask Tutor')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => openChatDialog({ openMathIme: true })}
                    >
                      Σ {tx('公式键盘', 'Math')}
                    </button>
                    <VoiceInputButton
                      ownerKey={cloudUser?.id || 'guest'}
                      disabled={sendingMsg}
                      onTranscript={(text) => {
                        setMsgDraft((prev) => appendTranscriptText(prev, text));
                        openChatDialog();
                      }}
                    />
                    {aiBusy && (
                      <button type="button" className="btn btn-sm btn-danger" onClick={handleStopAIStream}>
                        <Square size={11} /> {tx('停止', 'Stop')}
                      </button>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSendChat} className={`teaching-chat-composer ${mathImeTarget === 'classroom' ? 'has-math-ime' : ''}`}>
                    <div className="teaching-composer-head-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <div className="teaching-composer-model-wrap">
                        <ModelRoutePicker
                          compact
                          ownerKey={cloudUser?.id || 'guest'}
                          featureKey="teaching"
                          value={modelRoute}
                          onChange={setModelRoute}
                        />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className={`btn btn-xs ${mathImeTarget === 'classroom' ? 'btn-primary' : ''}`}
                          onClick={() => {
                            const nextOpen = mathImeTarget !== 'classroom';
                            setMathImeTarget(nextOpen ? 'classroom' : null);
                            if (nextOpen && typeof window !== 'undefined' && window.innerWidth <= 900) {
                              setCourseHeaderCollapsed(true);
                            }
                            window.setTimeout(() => msgInputRef.current?.focus({ preventScroll: false }), 25);
                          }}
                          title={tx('打开或收起数学公式与符号专用输入法', 'Toggle Math Formula & Symbol IME')}
                        >
                          Σ {mathImeTarget === 'classroom' ? tx('收起公式', 'Hide Math') : tx('公式键盘', 'Math IME')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={() => {
                            setMathImeTarget(null);
                            setComposerOpen(false);
                          }}
                          title={tx('收起输入栏以扩大消息阅读区', 'Collapse dialog bar to expand message reader')}
                        >
                          <ChevronDown size={12} /> {tx('收起', 'Hide')}
                        </button>
                      </div>
                    </div>
                    <div className="teaching-ai-action-strip" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      {isCoordinatorThread ? (
                        <>
                          <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAITurn('teach')}>
                            <Sparkles size={12} /> {tx('AI 总控规划与解答', 'Ask Coordinator')}
                          </button>
                          <button type="button" className="btn btn-sm btn-primary" disabled={aiBusy} onClick={() => void handleAITurn('generate_plan')}>
                            <Layers size={12} /> {tx('重新生成/优化总纲与方案', 'Regenerate Syllabus & Plan')}
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAITurn('teach')}>
                            <Sparkles size={12} /> {detail.course.mode === 'ai_to_human' ? tx('子智能体精讲本讲', 'Explain Lesson') : tx('请 AI 助教讲解', 'Ask AI TA')}
                          </button>
                          <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAITurn('socratic')}>
                            <HelpCircle size={12} /> {tx('苏格拉底启发追问', 'Socratic Prompt')}
                          </button>
                          <button type="button" className="btn btn-sm" disabled={aiBusy} onClick={() => void handleAITurn('check_answer')}>
                            <Check size={12} /> {tx('AI 批改并点评', 'Check Work')}
                          </button>
                          <button type="button" className="btn btn-sm btn-primary" disabled={aiBusy} onClick={() => void handleAITurn('generate_quiz')}>
                            <ClipboardCheck size={12} /> {tx('生成随堂测验（存课内卷集）', 'Create Lesson Quiz')}
                          </button>
                        </>
                      )}
                      {aiBusy && (
                        <button type="button" className="btn btn-sm btn-danger" onClick={handleStopAIStream}>
                          <Square size={11} /> {tx('停止输出', 'Stop')}
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
                      <textarea
                        ref={msgInputRef}
                        className="input"
                        style={{ flex: 1, minWidth: 0 }}
                        rows={2}
                        inputMode={mathImeTarget === 'classroom' && mathImeSuppressOS ? 'none' : 'text'}
                        value={msgDraft}
                        onFocus={() => {
                          if (typeof window !== 'undefined' && window.innerWidth <= 900) {
                            setCourseHeaderCollapsed(true);
                          }
                          window.setTimeout(() => {
                            if (chatScrollRef.current) {
                              chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
                            }
                          }, 60);
                        }}
                        onChange={(e) => setMsgDraft(e.target.value)}
                        placeholder={
                          detail.course.mode === 'human_to_human'
                            ? tx('向好友发送课堂发言或讲解要点（也可配合上方按钮召唤 AI 助教）…', 'Send a message to your study partner (or invoke AI Assistant above)…')
                            : tx('输入你的疑问、公式解题思路，或向 AI 导师沟通推进/调整节奏…', 'Ask a question, enter formulas, or advance/adjust pacing…')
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
                      <VoiceInputButton
                        ownerKey={cloudUser?.id || 'guest'}
                        disabled={sendingMsg}
                        onTranscript={(text) => {
                          setMsgDraft((prev) => appendTranscriptText(prev, text));
                          window.setTimeout(() => msgInputRef.current?.focus({ preventScroll: false }), 25);
                        }}
                      />
                      <button
                        type="submit"
                        className="btn btn-primary"
                        style={{ flexShrink: 0, height: 'fit-content', minHeight: 38 }}
                        disabled={sendingMsg || aiBusy || !msgDraft.trim()}
                        title={detail.course.mode === 'ai_to_human' ? tx('发送并由 AI 导师实时回复', 'Send to AI Tutor') : tx('发送纯文本课堂发言', 'Send message')}
                        onClick={(e) => {
                          if (detail.course.mode === 'ai_to_human') {
                            e.preventDefault();
                            void handleAITurn('teach');
                          }
                        }}
                      >
                        <Send size={14} /> {tx('发送', 'Send')}
                      </button>
                    </div>
                    <MathFormulaKeyboard
                      open={mathImeTarget === 'classroom'}
                      compact
                      value={msgDraft}
                      onChange={setMsgDraft}
                      targetRef={msgInputRef}
                      defaultOutputMode="latex"
                      allowMultiline
                      suppressSystemKeyboard={mathImeSuppressOS}
                      onToggleSuppressSystemKeyboard={() => setMathImeSuppressOS((v) => !v)}
                      onClose={() => setMathImeTarget(null)}
                      onSubmit={() => {
                        if (!msgDraft.trim() || sendingMsg || aiBusy) return;
                        if (detail.course.mode === 'ai_to_human') {
                          void handleAITurn('teach');
                        } else {
                          void handleSendChat();
                        }
                      }}
                    />
                  </form>
                )}
              </div>
            )}

            {/* Tab 2: Syllabus & Lessons */}
            {subTab === 'syllabus' && (
              <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    {canHumanEditCurriculum ? (
                      tx('点击课时状态徽章可切换「待学习 → 学习中 → 已掌握」', 'Click lesson status badge to cycle Pending → In Progress → Mastered')
                    ) : (
                      <>
                        <Lock size={12} /> {tx('课时状态、大纲节奏与掌握度由 AI 导师统一评测掌控；如需调整，请在课堂中与 AI 沟通。', 'Lesson status, pacing, and mastery are managed by AI Tutor; chat in class to adjust.')}
                      </>
                    )}
                  </span>
                  {canHumanEditCurriculum ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => setEditingLesson({ title: '', objectives: '', outline_md: '', exercises_md: '', status: 'pending' })}
                    >
                      <Plus size={12} /> {tx('新增课时', 'Add Lesson')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        setSubTab('classroom');
                        setMsgDraft(tx('我想结合当前情况与你商量调整大纲与课时安排：', 'I would like to adjust the current syllabus and lesson schedule: '));
                      }}
                    >
                      <Sparkles size={12} /> {tx('与 AI 沟通调整大纲', 'Adjust Syllabus with AI')}
                    </button>
                  )}
                </div>

                {canHumanEditCurriculum && editingLesson && (
                  <form onSubmit={handleSaveLesson} className="studio-inline-form">
                    <strong>{editingLesson.id ? tx('编辑课时教案', 'Edit Lesson Plan') : tx('新增课时', 'New Lesson')}</strong>
                    <input
                      className="input"
                      required
                      value={editingLesson.title || ''}
                      onChange={(e) => setEditingLesson((p) => ({ ...p, title: e.target.value }))}
                      placeholder={tx('课时标题', 'Lesson title')}
                    />
                    <input
                      className="input"
                      value={editingLesson.objectives || ''}
                      onChange={(e) => setEditingLesson((p) => ({ ...p, objectives: e.target.value }))}
                      placeholder={tx('学习目标', 'Learning objectives')}
                    />
                    <textarea
                      className="input mono"
                      rows={4}
                      value={editingLesson.outline_md || ''}
                      onChange={(e) => setEditingLesson((p) => ({ ...p, outline_md: e.target.value }))}
                      placeholder={tx('授课提纲 Markdown', 'Lesson outline Markdown')}
                    />
                    <textarea
                      className="input mono"
                      rows={3}
                      value={editingLesson.exercises_md || ''}
                      onChange={(e) => setEditingLesson((p) => ({ ...p, exercises_md: e.target.value }))}
                      placeholder={tx('随堂练习题目', 'Practice exercises')}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => setEditingLesson(null)}>{tx('取消', 'Cancel')}</button>
                      <button type="submit" className="btn btn-sm btn-primary">{tx('保存课时', 'Save Lesson')}</button>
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
                            {l.status === 'mastered' ? tx('已掌握', 'Mastered') : l.status === 'in_progress' ? tx('学习中', 'In Progress') : tx('待学习', 'Pending')}
                          </button>
                        ) : (
                          <span className={`badge ${l.status === 'mastered' ? 'badge-ok' : ''}`}>
                            {l.status === 'mastered' ? tx('已掌握', 'Mastered') : l.status === 'in_progress' ? tx('学习中', 'In Progress') : tx('待学习', 'Pending')}
                            {l.grasp_score > 0 ? tx(' · {{score}}分', ' · {{score}} pts', { score: Math.round(l.grasp_score) }) : ''}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            updateActiveLessonId(l.id);
                            setSubTab('classroom');
                            setMobileView('detail');
                            setComposerOpen(true);
                          }}
                        >
                          {tx('进入讲课', 'Teach Lesson')}
                        </button>
                        {canHumanEditCurriculum && (
                          <>
                            <button type="button" className="btn btn-sm" onClick={() => setEditingLesson(l)}>
                              {tx('编辑', 'Edit')}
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
                    {l.objectives && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{tx('目标：', 'Goal: ')}{l.objectives}</div>}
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
                      placeholder={tx('教学大纲一句话总览', 'One-line syllabus overview')}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, flex: 1, minHeight: 0 }}>
                      <textarea
                        className="editor-area"
                        style={{ border: '1px solid var(--border)', borderRadius: 10 }}
                        value={planDraft}
                        onChange={(e) => setPlanDraft(e.target.value)}
                        placeholder={tx('# 教学方案 Markdown...', '# Study Plan Markdown...')}
                      />
                      <div style={{ overflowY: 'auto', padding: 12, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-elevated)' }}>
                        <MarkdownLatexView content={planDraft} theme={theme} />
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button type="button" className="btn btn-primary" disabled={savingPlan} onClick={() => void handleSavePlan()}>
                        <Check size={14} /> {savingPlan ? tx('保存中...', 'Saving...') : tx('保存教学方案', 'Save Study Plan')}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                      <Lock size={12} /> {tx('教学方案由 AI 导师根据你的测验表现与课堂沟通统一演进调整，不支持手动覆写。', 'Study plan evolves automatically from AI Tutor assessments & class feedback.')}
                    </div>
                    <div style={{ overflowY: 'auto', flex: 1, padding: 14, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-elevated)' }}>
                      <MarkdownLatexView content={planDraft || detail.course.lesson_plan_md} theme={theme} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div className="teaching-plan-adjust-row" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          ref={adjustInputRef}
                          className="input"
                          style={{ flex: 1, minWidth: 0 }}
                          inputMode={mathImeTarget === 'plan' && mathImeSuppressOS ? 'none' : 'text'}
                          value={adjustDraft}
                          onChange={(e) => setAdjustDraft(e.target.value)}
                          placeholder={tx('向 AI 导师提出方案调整意见（例如：增加几何直观例题、把第3讲拆细）…', 'Suggest plan adjustments to AI Tutor (e.g. add more examples, split Lesson 3)...')}
                        />
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            className={`btn btn-sm ${mathImeTarget === 'plan' ? 'btn-primary' : ''}`}
                            onClick={() => {
                              const nextOpen = mathImeTarget !== 'plan';
                              setMathImeTarget(nextOpen ? 'plan' : null);
                              if (nextOpen) {
                                window.setTimeout(() => adjustInputRef.current?.focus({ preventScroll: false }), 25);
                              }
                            }}
                          >
                            Σ {tx('公式', 'Math')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={aiBusy || !adjustDraft.trim()}
                            onClick={() => {
                              const req = adjustDraft.trim();
                              setAdjustDraft('');
                              setMathImeTarget(null);
                              void handleAITurn('adjust_plan', req);
                            }}
                          >
                            <Sparkles size={13} /> {tx('请 AI 调整方案', 'Ask AI to Adjust')}
                          </button>
                        </div>
                      </div>
                      <MathFormulaKeyboard
                        open={mathImeTarget === 'plan'}
                        compact
                        value={adjustDraft}
                        onChange={setAdjustDraft}
                        targetRef={adjustInputRef}
                        defaultOutputMode="latex"
                        allowMultiline={false}
                        suppressSystemKeyboard={mathImeSuppressOS}
                        onToggleSuppressSystemKeyboard={() => setMathImeSuppressOS((v) => !v)}
                        onClose={() => setMathImeTarget(null)}
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Tab 4: Course-Internal Books -> Docs & Read-Only External Refs */}
            {subTab === 'resources' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, overflowY: 'auto' }}>
                <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div>
                      <strong style={{ fontSize: 13 }}>{tx('课程内部书籍与文档（严格隔离，不写入外部知识库）', 'Course Internal Books & Docs (Isolated from External Library)')}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {tx('按课程、书籍与章节自动整洁划分：大纲方案 / 分讲讲义与练习 / 测验卷集 / 课堂笔记与汇报', 'Neatly organized per course into Syllabus, Lectures & Exercises, Quizzes, and Notes & Reports')}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setShowNewBookForm((v) => !v)}
                      >
                        <BookOpen size={12} /> {tx('新建课程书籍', 'New Course Book')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          setEditingCourseDoc({
                            book_id: courseBooks[0]?.id || '',
                            lesson_id: activeLesson?.id || '',
                            doc_kind: 'note',
                            title: '',
                            content_md: tx('# 课程笔记\n\n', '# Course Notes\n\n'),
                            summary: '',
                            mode: 'edit',
                          })
                        }
                      >
                        <Plus size={12} /> {tx('新建课程文档', 'New Course Doc')}
                      </button>
                    </div>
                  </div>

                  {showNewBookForm && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!newBookTitle.trim()) return;
                        try {
                          const bk = await api.upsertTeachingBook(detail.course.id, {
                            section: newBookSection,
                            title: newBookTitle.trim(),
                            description: newBookDesc.trim(),
                          });
                          setNewBookTitle('');
                          setNewBookDesc('');
                          setShowNewBookForm(false);
                          setExpandedBookIds((p) => ({ ...p, [bk.id]: true }));
                          await loadDetail(detail.course.id);
                          dialog.toast(tx(`已创建课程书籍《${bk.title}》`, `Course book "${bk.title}" created`), 'success');
                        } catch (err: any) {
                          dialog.toast(err?.message || tx('创建失败', 'Failed to create'), 'error');
                        }
                      }}
                      className="studio-inline-form"
                    >
                      <div className="form-grid-2">
                        <input
                          className="input"
                          required
                          value={newBookTitle}
                          onChange={(e) => setNewBookTitle(e.target.value)}
                          placeholder={tx('课程书籍名称（例如：错题专攻手册）', 'Course book title (e.g., Mistake Notebook)')}
                        />
                        <CustomSelect
                          className="select"
                          sheetTitle={tx('选择书籍分区', 'Select Book Section')}
                          value={newBookSection}
                          onChange={(e) => setNewBookSection(e.target.value)}
                        >
                          <option value="syllabus">{tx('大纲与方案 (syllabus)', 'Syllabus & Plan (syllabus)')}</option>
                          <option value="lectures">{tx('分讲讲义与练习 (lectures)', 'Lectures & Exercises (lectures)')}</option>
                          <option value="quizzes">{tx('测验卷集 (quizzes)', 'Quiz Collection (quizzes)')}</option>
                          <option value="notes">{tx('课堂笔记与汇报 (notes)', 'Notes & Reports (notes)')}</option>
                          <option value="custom">{tx('专题资料 (custom)', 'Topic Materials (custom)')}</option>
                        </CustomSelect>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <input
                          className="input"
                          style={{ flex: 1, minWidth: 180 }}
                          value={newBookDesc}
                          onChange={(e) => setNewBookDesc(e.target.value)}
                          placeholder={tx('书籍说明（可选）', 'Book description (optional)')}
                        />
                        <button type="button" className="btn btn-sm" onClick={() => setShowNewBookForm(false)}>{tx('取消', 'Cancel')}</button>
                        <button type="submit" className="btn btn-sm btn-primary">{tx('创建书籍', 'Create Book')}</button>
                      </div>
                    </form>
                  )}

                  {courseBooks.length === 0 ? (
                    <div className="storage-empty-row">{tx('正在初始化课程内部书籍结构…', 'Initializing internal course book structure…')}</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {courseBooks.map((bk) => {
                        const bkDocs = courseDocs.filter((d) => d.book_id === bk.id);
                        const isOpen = Boolean(expandedBookIds[bk.id]);
                        return (
                          <div key={bk.id} className="teaching-book-card">
                            <div
                              className="teaching-book-head"
                              onClick={() => setExpandedBookIds((p) => ({ ...p, [bk.id]: !isOpen }))}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                                {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                <BookOpen size={14} color="var(--accent)" />
                                <strong style={{ fontSize: 13 }}>{bk.title}</strong>
                                <span className="badge" style={{ fontSize: 10 }}>{bk.section}</span>
                                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>({tx(`${bkDocs.length} 篇`, `${bkDocs.length} docs`)})</span>
                              </div>
                              <div style={{ display: 'flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() =>
                                    setEditingCourseDoc({
                                      book_id: bk.id,
                                      lesson_id: activeLesson?.id || '',
                                      doc_kind: bk.section === 'quizzes' ? 'quiz' : bk.section === 'lectures' ? 'lecture' : 'note',
                                      title: '',
                                      content_md: '# ',
                                      summary: '',
                                      mode: 'edit',
                                    })
                                  }
                                >
                                  <Plus size={11} /> {tx('添加文档', 'Add Doc')}
                                </button>
                                {!['syllabus', 'lectures', 'quizzes', 'notes'].includes(bk.section) && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger"
                                    onClick={async () => {
                                      await api.deleteTeachingBook(detail.course.id, bk.id);
                                      await loadDetail(detail.course.id);
                                    }}
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                )}
                              </div>
                            </div>
                            {isOpen && (
                              <div className="teaching-book-docs">
                                {bkDocs.length === 0 ? (
                                  <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 8px' }}>
                                    {tx('该书目下暂无文档，可点击右上角「添加文档」或让 AI 智能体在授课时自动创建。', 'No documents in this book yet. Click "Add Doc" above or let the AI agent create one during teaching.')}
                                  </div>
                                ) : (
                                  bkDocs.map((cd) => (
                                    <div key={cd.id} className="teaching-doc-row">
                                      <div
                                        style={{ minWidth: 0, flex: 1, cursor: 'pointer' }}
                                        onClick={() =>
                                          setEditingCourseDoc({
                                            id: cd.id,
                                            book_id: cd.book_id,
                                            lesson_id: cd.lesson_id,
                                            doc_kind: cd.doc_kind,
                                            title: cd.title,
                                            content_md: cd.content_md,
                                            summary: cd.summary,
                                            mode: 'preview',
                                          })
                                        }
                                      >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                          <FileText size={13} color="var(--accent)" />
                                          <span style={{ fontWeight: 500, fontSize: 12.5 }}>{cd.title}</span>
                                          <span className="badge" style={{ fontSize: 10 }}>{cd.doc_kind}</span>
                                        </div>
                                        {cd.summary && (
                                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{cd.summary}</div>
                                        )}
                                      </div>
                                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                        {cd.doc_kind === 'quiz' && onOpenQuizDoc && (
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-primary"
                                            onClick={() =>
                                              onOpenQuizDoc(cd.id, {
                                                courseId: detail.course.id,
                                                courseTitle: detail.course.title,
                                                lessonId: cd.lesson_id || activeLesson?.id,
                                                lessonTitle: detail.lessons.find((l) => l.id === cd.lesson_id)?.title,
                                                quizTitle: cd.title,
                                              })
                                            }
                                          >
                                            {tx('去测验', 'Take Quiz')}
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          className="btn btn-sm"
                                          onClick={() =>
                                            setEditingCourseDoc({
                                              id: cd.id,
                                              book_id: cd.book_id,
                                              lesson_id: cd.lesson_id,
                                              doc_kind: cd.doc_kind,
                                              title: cd.title,
                                              content_md: cd.content_md,
                                              summary: cd.summary,
                                              mode: 'preview',
                                            })
                                          }
                                        >
                                          <Eye size={11} /> {tx('查看', 'View')}
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-danger"
                                          onClick={async () => {
                                            await api.deleteTeachingDoc(detail.course.id, cd.id);
                                            await loadDetail(detail.course.id);
                                          }}
                                        >
                                          <Trash2 size={11} />
                                        </button>
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <form onSubmit={handleAddResource} className="studio-inline-form">
                  <strong style={{ fontSize: 12.5 }}>{tx('绑定外部只读参考资料（知识库 / 资源仓 — 仅作参考读取，不写入外部）', 'Link External Read-Only References (KB / Vault — read-only, never writes outside)')}</strong>
                  <div className="form-grid-2">
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择教学资源类型', 'Select Resource Type')}
                      value={resKind}
                      onChange={(e) => {
                        setResKind(e.target.value as any);
                        setResRefId('');
                      }}
                    >
                      <option value="kb_doc">{tx('知识库文档', 'Knowledge Base Doc')}</option>
                      <option value="kb_book">{tx('知识库书籍', 'Knowledge Base Book')}</option>
                      <option value="vault_file">{tx('资源仓文件 (PDF/音视频/图片等)', 'Vault File (PDF/Media/Image, etc.)')}</option>
                      <option value="note">{tx('自定义教学笔记', 'Custom Teaching Note')}</option>
                    </CustomSelect>

                    {resKind === 'kb_doc' && (
                      <CustomSelect className="select" sheetTitle={tx('选择云端知识库文档', 'Select Cloud KB Document')} value={resRefId} onChange={(e) => setResRefId(e.target.value)}>
                        <option value="">{tx('选择云端知识库文档…', 'Select Cloud KB Document…')}</option>
                        {cloudDocs.map((d) => (
                          <option key={d.id} value={d.id}>{d.title}</option>
                        ))}
                      </CustomSelect>
                    )}
                    {resKind === 'kb_book' && (
                      <CustomSelect className="select" sheetTitle={tx('选择云端知识库书籍', 'Select Cloud KB Book')} value={resRefId} onChange={(e) => setResRefId(e.target.value)}>
                        <option value="">{tx('选择云端知识库书籍…', 'Select Cloud KB Book…')}</option>
                        {cloudBooks.map((b) => (
                          <option key={b.id} value={b.id}>{b.title}</option>
                        ))}
                      </CustomSelect>
                    )}
                    {resKind === 'vault_file' && (
                      <CustomSelect className="select" sheetTitle={tx('选择资源仓云端文件', 'Select Vault Cloud File')} value={resRefId} onChange={(e) => setResRefId(e.target.value)}>
                        <option value="">{tx('选择资源仓云端文件…', 'Select Vault Cloud File…')}</option>
                        {vaultFiles.map((f) => (
                          <option key={`${f.scope}:${f.rel_path}`} value={`${f.scope}:${f.rel_path}`}>
                            [{f.scope}] {f.rel_path}
                          </option>
                        ))}
                      </CustomSelect>
                    )}
                    {resKind === 'note' && (
                      <input className="input" value={resTitle} onChange={(e) => setResTitle(e.target.value)} placeholder={tx('笔记/资料标题', 'Note/Material title')} />
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input"
                      value={resSummary}
                      onChange={(e) => setResSummary(e.target.value)}
                      placeholder={tx('补充说明（可选）', 'Additional notes (optional)')}
                    />
                    <button type="submit" className="btn btn-sm btn-primary">
                      <Plus size={12} /> {tx('关联到课程', 'Link to Course')}
                    </button>
                  </div>
                </form>

                {detail.resources.length === 0 ? (
                  <div className="storage-empty-row">{tx('暂未绑定教学资源，可从上方选取知识库文档或资源仓资料', 'No external teaching resources linked yet. Pick a KB doc or vault file above.')}</div>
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
                            {tx('去测验', 'Take Quiz')}
                          </button>
                        )}
                        {r.kind === 'kb_doc' && r.ref_id && onOpenKBDoc && (
                          <button type="button" className="btn btn-sm" onClick={() => onOpenKBDoc(r.ref_id)}>
                            {tx('打开文档', 'Open Doc')}
                          </button>
                        )}
                        {r.kind === 'vault_file' && r.url && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openFilePreview({ filename: r.title, url: r.url })}
                          >
                            {tx('程序内预览', 'Preview in App')}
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
            aria-label={isAIControlled ? tx('AI 导师学情掌控与评价', 'AI Tutor Mastery & Evaluation') : tx('教师/助教评估看板', 'Instructor / TA Evaluation Board')}
          >
            <div className="modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
                <Bot size={18} color="var(--accent)" />
                <span className="modal-title">{isAIControlled ? tx('AI 导师学情掌控与评价', 'AI Tutor Mastery & Evaluation') : tx('教师/助教评估看板', 'Instructor / TA Evaluation Board')}</span>
                <span className="badge mono" style={{ fontSize: 11 }}>{detail.course.title}</span>
              </div>
              <button type="button" className="btn btn-icon" onClick={() => setShowPerfModal(false)} aria-label={tx('关闭', 'Close')}>
                <X size={16} />
              </button>
            </div>

            <div className="teach-perf-body">
              <div className="teach-perf-metrics">
                <div className="teach-perf-metric-card">
                  <span className="teach-perf-metric-label">{tx('综合掌握度', 'Overall Mastery')}</span>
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
                  <span className="teach-perf-metric-label">{tx('理解层次', 'Understanding Level')}</span>
                  <strong className="teach-perf-metric-val">
                    {getLevelLabel(studentPerf.understanding_level || 'solid')}
                  </strong>
                </div>

                <div className="teach-perf-metric-card">
                  <span className="teach-perf-metric-label">{tx('推荐节奏', 'Recommended Pacing')}</span>
                  <strong className="teach-perf-metric-val">
                    {getPacingLabel(studentPerf.pacing || 'steady')}
                  </strong>
                </div>
              </div>

              {studentPerf.next_focus && (
                <div className="teach-perf-focus-box">
                  <span className="teach-perf-section-title">{tx('下步聚焦', 'Next Focus')}</span>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.55 }}>
                    {studentPerf.next_focus}
                  </div>
                </div>
              )}

              {studentPerf.teacher_note && (
                <div className="teach-perf-section">
                  <span className="teach-perf-section-title">{tx('导师评价与学情诊断', 'Tutor Evaluation & Diagnosis')}</span>
                  <div className="teach-perf-note-box">
                    <MarkdownLatexView content={studentPerf.teacher_note} theme={theme} />
                  </div>
                </div>
              )}

              {((studentPerf.strengths?.length || 0) > 0 || (studentPerf.weaknesses?.length || 0) > 0) && (
                <div className="teach-perf-grid-2">
                  {(studentPerf.strengths?.length || 0) > 0 && (
                    <div className="teach-perf-section">
                      <span className="teach-perf-section-title">{tx(`优势亮点 (${studentPerf.strengths.length})`, `Strengths (${studentPerf.strengths.length})`)}</span>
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
                      <span className="teach-perf-section-title">{tx(`待攻克项 (${studentPerf.weaknesses.length})`, `To Improve (${studentPerf.weaknesses.length})`)}</span>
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
                  <span className="teach-perf-section-title">{tx(`随堂测验记录 (${studentPerf.quiz_history!.length})`, `In-Class Quiz History (${studentPerf.quiz_history!.length})`)}</span>
                  <div className="teach-perf-quiz-list">
                    {[...studentPerf.quiz_history!].reverse().map((rec, idx) => (
                      <div key={`${rec.quiz_doc_id}-${idx}`} className="teach-perf-quiz-row">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{rec.quiz_title || tx('随堂测验', 'In-Class Quiz')}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                            {tx(
                              `对 ${rec.correct_count} / 共 ${rec.total_questions} 题 · ${rec.submitted_at ? rec.submitted_at.slice(0, 16).replace('T', ' ') : ''}`,
                              `${rec.correct_count} / ${rec.total_questions} correct · ${rec.submitted_at ? rec.submitted_at.slice(0, 16).replace('T', ' ') : ''}`
                            )}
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
                    openChatDialog({
                      prefill: tx('我想结合当前表现与你沟通调整后续学习节奏和重点：', 'Based on my current performance, I would like to adjust our upcoming pacing and focus: '),
                    });
                  }}
                >
                  <Sparkles size={14} /> {tx('与 AI 协商调整', 'Negotiate Adjustment with AI')}
                </button>
              )}
              <button type="button" className="btn" onClick={() => setShowPerfModal(false)}>
                {tx('关闭', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showReportModal && detail && activeLesson && (
        <div className="modal-backdrop" onClick={() => setShowReportModal(false)}>
          <div
            className="modal-card"
            style={{ width: 'min(520px, 95vw)', display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Layers size={17} color="var(--accent)" />
                <span className="modal-title">{tx('向总控规划智能体汇报本讲情况', 'Report Lesson Status to Coordinator Agent')}</span>
              </div>
              <button type="button" className="btn btn-icon" onClick={() => setShowReportModal(false)} aria-label={tx('关闭', 'Close')}>
                <X size={16} />
              </button>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              {tx('当前讲次：', 'Current Lesson: ')}<strong>{activeLesson.sort_order}. {activeLesson.title}</strong>
            </div>
            <div className="form-grid-2">
              <div>
                <label className="field-label">{tx('掌握状态判断', 'Mastery Status')}</label>
                <CustomSelect
                  className="select"
                  sheetTitle={tx('选择当前讲次状态', 'Select Lesson Status')}
                  value={reportStatusDraft}
                  onChange={(e) => setReportStatusDraft(e.target.value as any)}
                >
                  <option value="pending">{tx('待学习 (pending)', 'Pending (pending)')}</option>
                  <option value="in_progress">{tx('学习中 (in_progress)', 'In Progress (in_progress)')}</option>
                  <option value="mastered">{tx('已掌握 (mastered)', 'Mastered (mastered)')}</option>
                </CustomSelect>
              </div>
              <div>
                <label className="field-label">{tx('自评/当前掌握度 (0-100)', 'Self / Current Mastery (0-100)')}</label>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={100}
                  value={reportScoreDraft}
                  onChange={(e) => setReportScoreDraft(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                />
              </div>
            </div>
            <div>
              <label className="field-label">{tx('本讲学习与反映情况摘要 *', 'Lesson Study & Progress Summary *')}</label>
              <textarea
                className="input"
                rows={3}
                value={reportSummaryDraft}
                onChange={(e) => setReportSummaryDraft(e.target.value)}
                placeholder={tx('描述已完成内容、遇到的重难点卡点或解题困惑…', 'Describe completed topics, key bottlenecks, or problem-solving questions…')}
              />
            </div>
            <div>
              <label className="field-label">{tx('给总控方案的调整建议（可选）', 'Adjustment Suggestions for Coordinator Plan (Optional)')}</label>
              <input
                className="input"
                value={reportAdjustDraft}
                onChange={(e) => setReportAdjustDraft(e.target.value)}
                placeholder={tx('例如：希望下一讲拆细一点、增加同类证明例题', 'e.g., Break down next lecture further, add similar proof examples')}
              />
            </div>
            <div className="modal-actions-end">
              <button type="button" className="btn" onClick={() => setShowReportModal(false)}>{tx('取消', 'Cancel')}</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={sendingReport || !reportSummaryDraft.trim()}
                onClick={async () => {
                  setSendingReport(true);
                  try {
                    await api.reportTeachingToCoordinator(detail.course.id, {
                      lesson_id: activeLesson.id,
                      status: reportStatusDraft,
                      grasp_score: reportScoreDraft,
                      summary: reportSummaryDraft.trim(),
                      suggested_plan_adjust: reportAdjustDraft.trim(),
                    });
                    setShowReportModal(false);
                    await loadDetail(detail.course.id);
                    dialog.toast(tx('已向总控规划智能体汇报并存档至课程汇报集', 'Reported to Coordinator Agent and archived in course reports'), 'success');
                  } catch (err: any) {
                    dialog.toast(err?.message || tx('汇报失败', 'Report failed'), 'error');
                  } finally {
                    setSendingReport(false);
                  }
                }}
              >
                {sendingReport ? <Loader2 size={14} className="logos-spin" /> : <Send size={14} />}
                {tx('发送汇报至总控', 'Send Report to Coordinator')}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingCourseDoc && detail && (
        <div className="modal-backdrop" onClick={() => setEditingCourseDoc(null)}>
          <div
            className="modal-card"
            style={{ width: 'min(780px, 95vw)', maxHeight: '88dvh', display: 'flex', flexDirection: 'column', gap: 10 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <FileText size={17} color="var(--accent)" />
                <span className="modal-title">{editingCourseDoc.id ? editingCourseDoc.title || tx('课程文档', 'Course Document') : tx('新建课程内部文档', 'New Internal Course Document')}</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setEditingCourseDoc((p) => p ? { ...p, mode: p.mode === 'preview' ? 'edit' : 'preview' } : p)}
                >
                  {editingCourseDoc.mode === 'preview' ? <><Edit3 size={12} /> {tx('编辑', 'Edit')}</> : <><Eye size={12} /> {tx('预览', 'Preview')}</>}
                </button>
                <button type="button" className="btn btn-icon" onClick={() => setEditingCourseDoc(null)} aria-label={tx('关闭', 'Close')}>
                  <X size={16} />
                </button>
              </div>
            </div>

            {editingCourseDoc.mode === 'edit' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0, overflowY: 'auto' }}>
                <div className="form-grid-2">
                  <input
                    className="input"
                    value={editingCourseDoc.title}
                    onChange={(e) => setEditingCourseDoc((p) => p ? { ...p, title: e.target.value } : p)}
                    placeholder={tx('文档标题 *', 'Document title *')}
                  />
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('所属课程书籍', 'Course Book')}
                    value={editingCourseDoc.book_id}
                    onChange={(e) => setEditingCourseDoc((p) => p ? { ...p, book_id: e.target.value } : p)}
                  >
                    {courseBooks.map((b) => (
                      <option key={b.id} value={b.id}>{b.title}</option>
                    ))}
                  </CustomSelect>
                </div>
                <div className="form-grid-2">
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('文档类型', 'Document Type')}
                    value={editingCourseDoc.doc_kind}
                    onChange={(e) => setEditingCourseDoc((p) => p ? { ...p, doc_kind: e.target.value } : p)}
                  >
                    <option value="lecture">{tx('讲义 (lecture)', 'Lecture (lecture)')}</option>
                    <option value="exercise">{tx('练习 (exercise)', 'Exercise (exercise)')}</option>
                    <option value="quiz">{tx('测验卷 (quiz)', 'Quiz (quiz)')}</option>
                    <option value="note">{tx('笔记 (note)', 'Note (note)')}</option>
                    <option value="plan">{tx('教学方案 (plan)', 'Teaching Plan (plan)')}</option>
                    <option value="report">{tx('学情汇报 (report)', 'Progress Report (report)')}</option>
                  </CustomSelect>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('关联讲次', 'Linked Lesson')}
                    value={editingCourseDoc.lesson_id}
                    onChange={(e) => setEditingCourseDoc((p) => p ? { ...p, lesson_id: e.target.value } : p)}
                  >
                    <option value="">{tx('不限定讲次（全局）', 'All Lessons (Global)')}</option>
                    {detail.lessons.map((l) => (
                      <option key={l.id} value={l.id}>{l.sort_order}. {l.title}</option>
                    ))}
                  </CustomSelect>
                </div>
                <textarea
                  className="input mono"
                  rows={12}
                  style={{ flex: 1, minHeight: 220 }}
                  value={editingCourseDoc.content_md}
                  onChange={(e) => setEditingCourseDoc((p) => p ? { ...p, content_md: e.target.value } : p)}
                  placeholder={tx('支持标准 Logos Markdown + LaTeX 公式...', 'Supports standard Logos Markdown + LaTeX math...')}
                />
                <div className="modal-actions-end">
                  <button type="button" className="btn" onClick={() => setEditingCourseDoc(null)}>{tx('关闭', 'Close')}</button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={savingCourseDoc || !editingCourseDoc.title.trim()}
                    onClick={async () => {
                      setSavingCourseDoc(true);
                      try {
                        await api.upsertTeachingDoc(detail.course.id, {
                          id: editingCourseDoc.id,
                          book_id: editingCourseDoc.book_id,
                          lesson_id: editingCourseDoc.lesson_id,
                          doc_kind: editingCourseDoc.doc_kind,
                          title: editingCourseDoc.title.trim(),
                          content_md: editingCourseDoc.content_md,
                          summary: editingCourseDoc.summary,
                        });
                        setEditingCourseDoc(null);
                        await loadDetail(detail.course.id);
                        dialog.toast(tx('课程文档已保存（仅存课程内部）', 'Course document saved (course-internal only)'), 'success');
                      } catch (err: any) {
                        dialog.toast(err?.message || tx('保存失败', 'Failed to save'), 'error');
                      } finally {
                        setSavingCourseDoc(false);
                      }
                    }}
                  >
                    <Check size={14} /> {tx('保存课程文档', 'Save Course Document')}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
                <MarkdownLatexView content={editingCourseDoc.content_md || ''} theme={theme} />
              </div>
            )}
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
                <span className="modal-title">{tx('新建 1 对 1 教学课程', 'New 1-on-1 Teaching Course')}</span>
              </div>
              <button type="button" className="btn btn-icon" onClick={() => setShowCreate(false)} aria-label={tx('关闭', 'Close')}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateCourse} style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', paddingRight: 2 }}>
              <div className="form-grid-2">
                <div>
                  <label className="field-label">{tx('教学模式', 'Teaching Mode')}</label>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('选择教学模式', 'Select Teaching Mode')}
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
                    <option value="ai_to_human">{tx('AI 1 对 1（AI 教师全权授课与考核）', 'AI 1-on-1 (AI Tutor teaches & assesses)')}</option>
                    <option value="human_to_human">{tx('好友 1 对 1（真人结对 + AI 助教）', 'Peer 1-on-1 (Human pair + AI assistant)')}</option>
                  </CustomSelect>
                </div>
                <div>
                  <label className="field-label">{tx('难度层次', 'Difficulty Level')}</label>
                  <CustomSelect className="select" sheetTitle={tx('选择难度层次', 'Select Difficulty Level')} value={newLevel} onChange={(e) => setNewLevel(e.target.value)}>
                    <option value="零基础">{tx('零基础', 'Beginner')}</option>
                    <option value="进阶提升">{tx('进阶提升', 'Intermediate')}</option>
                    <option value="冲刺研究">{tx('冲刺研究', 'Advanced')}</option>
                  </CustomSelect>
                </div>
              </div>

              {newMode === 'human_to_human' && (
                <div className="form-grid-2">
                  <div>
                    <label className="field-label">{tx('选择好友', 'Select Friend')}</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <CustomSelect
                        className="select"
                        sheetTitle={tx('选择教学好友', 'Select Study Partner')}
                        value={newPeerId}
                        onChange={(e) => setNewPeerId(e.target.value)}
                        style={{ flex: 1 }}
                      >
                        <option value="">{tx('选择教学好友…', 'Select study partner…')}</option>
                        {friends.map((f) => (
                          <option key={f.friend_id} value={f.friend_id}>
                            {f.remark || f.display_name} (@{f.username})
                          </option>
                        ))}
                      </CustomSelect>
                      {onOpenFriends && (
                        <button type="button" className="btn btn-sm" onClick={onOpenFriends}>
                          {tx('管理', 'Manage')}
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="field-label">{tx('我在课程中的身份', 'My Role in Course')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择课程身份', 'Select Course Role')}
                      value={newRoleOwner}
                      onChange={(e) => setNewRoleOwner(e.target.value as 'student' | 'teacher')}
                    >
                      <option value="student">{tx('学生（请好友指导）', 'Student (learn from friend)')}</option>
                      <option value="teacher">{tx('教师（辅导好友）', 'Instructor (tutor friend)')}</option>
                    </CustomSelect>
                  </div>
                </div>
              )}

              <div className="form-grid-2">
                <div>
                  <label className="field-label">{tx('课程名称', 'Course Title')}</label>
                  <input
                    className="input"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={tx('如：矩阵分析专题精讲', 'e.g., Matrix Analysis Intensive')}
                  />
                </div>
                <div>
                  <label className="field-label">{tx('学科方向', 'Subject')}</label>
                  <input
                    className="input"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder={tx('如：数学 / 机器学习 / 英语', 'e.g., Math / Machine Learning / English')}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div>
                  <label className="field-label">{tx('课时数安排', 'Lesson Schedule')}</label>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('选择课时数安排', 'Select Lesson Count')}
                    value={String(newLessonCount)}
                    onChange={(e) => setNewLessonCount(Number(e.target.value))}
                  >
                    {newMode === 'ai_to_human' && (
                      <option value={0}>{tx('自动（由 AI 导师自主规划最佳课时）', 'Auto (planned dynamically by AI Tutor)')}</option>
                    )}
                    {[2, 3, 4, 5, 6, 8, 10, 12, 16].map((cnt) => (
                      <option key={cnt} value={cnt}>{tx(`${cnt} 讲课时`, `${cnt} lessons`)}</option>
                    ))}
                  </CustomSelect>
                </div>
                <div>
                  <label className="field-label">{tx('教学重点偏好（可选）', 'Focus Preference (Optional)')}</label>
                  <input
                    className="input"
                    value={newFocusNote}
                    onChange={(e) => setNewFocusNote(e.target.value)}
                    placeholder={tx('如：侧重推导证明与易错辨析', 'e.g., Focus on proofs and common pitfalls')}
                  />
                </div>
              </div>

              <div>
                <label className="field-label">{tx('学习目标与期望达成效果', 'Learning Goals & Outcomes')}</label>
                <textarea
                  className="input"
                  rows={2}
                  value={newGoal}
                  onChange={(e) => setNewGoal(e.target.value)}
                  placeholder={tx('描述希望掌握的核心能力、前置基础或考核目标...', 'Describe core skills, prerequisites, or assessment goals...')}
                />
              </div>

              <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong style={{ fontSize: 12.5 }}>
                  {tx(`引用知识库参考资料（已选 ${newRefBookIds.length} 本书 · ${newRefDocIds.length} 篇文档）`, `Referenced KB Materials (${newRefBookIds.length} books · ${newRefDocIds.length} docs selected)`)}
                </strong>
                <div className="form-grid-2">
                  <div>
                    <label className="field-label">{tx('从云端书籍添加', 'Add from Cloud Books')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('添加云端书籍作为参考', 'Add Cloud Book as Reference')}
                      value=""
                      onChange={(e) => {
                        const id = e.target.value;
                        if (id && !newRefBookIds.includes(id)) {
                          setNewRefBookIds((p) => [...p, id]);
                        }
                      }}
                    >
                      <option value="">
                        {cloudBooks.length === 0 ? tx('暂无可选云端书籍', 'No cloud books available') : tx('选择知识库书籍添加到参考...', 'Select KB book to reference...')}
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
                    <label className="field-label">{tx('从云端文档添加', 'Add from Cloud Documents')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('添加云端文档作为参考', 'Add Cloud Document as Reference')}
                      value=""
                      onChange={(e) => {
                        const id = e.target.value;
                        if (id && !newRefDocIds.includes(id)) {
                          setNewRefDocIds((p) => [...p, id]);
                        }
                      }}
                    >
                      <option value="">
                        {cloudDocs.length === 0 ? tx('暂无可选云端文档', 'No cloud docs available') : tx('选择知识库文档添加到参考...', 'Select KB doc to reference...')}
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
                            aria-label={tx('移除参考书籍', 'Remove reference book')}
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
                            aria-label={tx('移除参考文档', 'Remove reference document')}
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
                <span>{tx('创建后立即自动根据课程信息与参考资料生成大纲、课时编排与教案', 'Auto-generate syllabus, schedule & lesson plans right after creation')}</span>
              </label>

              <div className="modal-actions-end">
                <button type="button" className="btn" onClick={() => setShowCreate(false)}>{tx('取消', 'Cancel')}</button>
                <button type="submit" className="btn btn-primary" disabled={creating || !newTitle.trim()}>
                  {creating ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                  {creating ? tx('创建中...', 'Creating...') : tx('创建教学课程', 'Create Course')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
