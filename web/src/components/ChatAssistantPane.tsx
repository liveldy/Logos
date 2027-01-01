import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatChinaTime } from '../utils/chinaTime';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  AtSign,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Copy,
  CornerDownLeft,
  Download,
  Edit3,
  FileText,
  FileUp,
  Gauge,
  Image as ImageIcon,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Play,
  Plus,
  Send,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Unlock,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  api,
  DEFAULT_WORKBENCH_TOOLS,
  downloadUrlAsFile,
  loadAssistantSkills,
  loadFeatureModelRoutesPrefs,
  resolveArtifactUrl,
} from '../api';
import { applyAssistantMemoryCommand, buildMemoryDecksAISnapshot } from '../utils/memoryStore';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { translateText, useI18n } from '../i18n';
import { copyTextReliable } from '../utils/clipboard';
import { UIVisibilityConfig } from '../utils/uiVisibility';
import { browserLocalStore } from '../services/localStore';
import { taskStatus } from '../utils/taskStatus';
import { appendTranscriptText } from '../utils/recorderStore';
import { CustomSelect } from './CustomSelect';
import { dispatchOpenFilePreview } from './FilePreviewModal';
import { VoiceInputButton } from './VoiceInputButton';
import {
  AskUserPrompt,
  AssistantSkill,
  Book,
  ChatMessage,
  ChatRunSnapshot,
  ChatSegment,
  ChatSession,
  ChatSessionStats,
  ChatSessionsStatsOverview,
  DocSummary,
  Document,
  FeatureModelKey,
  FeatureModelRoute,
  PasswordPrompt,
  Proposal,
  ShareItem,
  ShareRefItem,
  ToolCallRecord,
  ToolResult,
  TurnMetrics,
  WorkbenchToolsConfig,
} from '../types';
import { ProposalCard } from './ApprovalQueuePanel';
import { PasswordModal } from './PasswordModal';
import { ModelRoutePicker } from './ModelRoutePicker';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';

interface PendingAttachment {
  filename: string;
  file_path: string;
  rel_path?: string;
  size_bytes?: number;
  is_image?: boolean;
  mime_type?: string;
  localFile?: File;
}

function cleanAttDisplayName(raw: string): string {
  const base = raw.replace(/\\/g, '/').split('/').pop() || raw;
  return base.replace(/^[0-9a-f]{8}_(?=.+)/i, '');
}

function isImageFilename(name: string): boolean {
  return /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(name.trim());
}

function formatAttSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatCompactMetricsDate(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hh = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, '0');
  return translateText(`${m}月${day}日 ${hh}:${mm}`, `${m}/${day} ${hh}:${mm}`);
}

function formatCompactTokens(n?: number): string {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return String(Math.round(v));
}

function formatCompactDuration(ms?: number): string {
  const v = Number(ms || 0);
  if (v <= 0) return '0.1s';
  if (v < 1000) return `${Math.round(v)}ms`;
  const sec = v / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}m${rem}s`;
}

function extractMessageAttachments(m: ChatMessage): PendingAttachment[] {
  const meta = m.metadata;
  if (!meta) return [];
  const rawItems = meta.attachment_items;
  if (Array.isArray(rawItems) && rawItems.length > 0) {
    return rawItems
      .map((item: any) => {
        const fp = String(item?.file_path || '');
        const fn = String(item?.filename || cleanAttDisplayName(fp));
        const rel = item?.rel_path ? String(item.rel_path) : fp.replace(/\\/g, '/').split('/').pop() || '';
        return {
          filename: fn,
          file_path: fp,
          rel_path: rel || undefined,
          size_bytes: typeof item?.size_bytes === 'number' ? item.size_bytes : undefined,
          is_image: typeof item?.is_image === 'boolean' ? item.is_image : isImageFilename(fn || fp),
        };
      })
      .filter((x) => x.filename || x.file_path);
  }
  const rawPaths = meta.attachments;
  if (Array.isArray(rawPaths) && rawPaths.length > 0) {
    return rawPaths
      .map((p: any) => String(p || '').trim())
      .filter(Boolean)
      .map((fp) => {
        const clean = cleanAttDisplayName(fp);
        return {
          filename: clean,
          file_path: fp,
          rel_path: fp.replace(/\\/g, '/').split('/').pop() || undefined,
          is_image: isImageFilename(clean),
        };
      });
  }
  return [];
}

function extractMessageRefs(m: ChatMessage): { id: string; title: string; kind?: string }[] {
  const meta = m.metadata;
  if (!meta) return [];
  const out: { id: string; title: string; kind?: string }[] = [];
  for (const key of ['doc_ref_items', 'local_doc_ref_items']) {
    const arr = meta[key];
    if (Array.isArray(arr)) {
      for (const item of arr) {
        const title = String(item?.title || '').trim();
        if (title) out.push({ id: String(item?.id || title), title });
      }
    }
  }
  if (out.length === 0 && Array.isArray(meta.doc_refs)) {
    for (const id of meta.doc_refs) {
      const s = String(id || '').trim();
      if (s) out.push({ id: s, title: s });
    }
  }
  return out;
}

interface Props {
  ownerKey?: string;
  books?: Book[];
  docs: DocSummary[];
  docRefs: DocSummary[];
  onRefreshKnowledge?: () => Promise<void> | void;
  onRemoveDocRef: (id: string) => void;
  onAddDocRef: (doc: DocSummary) => void;
  shareRefs?: ShareRefItem[];
  onRemoveShareRef?: (id: string) => void;
  onAddShareRef?: (item: ShareRefItem) => void;
  shareCatalog?: ShareItem[];
  onLoadDocContent: (doc: DocSummary) => Promise<Document | null>;
  proposals: Proposal[];
  onApproveProposal: (id: string, edited?: string) => Promise<void>;
  onRejectProposal: (id: string) => Promise<void>;
  onOpenInToolWorkbench: (toolId: string, input: Record<string, any>, output?: ToolResult) => void;
  onBeforeTurnStart?: () => Promise<void> | void;
  onTurnRollback?: () => Promise<void> | void;
  onTurnFinished?: () => Promise<void> | void;
  onAssistantSettingsPatch?: (patch: Record<string, any>) => void;
  onAssistantMemoryCommand?: (cmd: Record<string, any>) => void;
  onAssistantResumeCommand?: (cmd: Record<string, any>) => void;
  externalPrompt?: string | null;
  externalPromptFeatureKey?: FeatureModelKey | null;
  onConsumeExternalPrompt?: () => void;
  externalSessionId?: string | null;
  onConsumeExternalSession?: () => void;
  workbenchTools?: WorkbenchToolsConfig;
  uiVis?: UIVisibilityConfig;
  onMobileBack?: () => void;
  theme: 'dark' | 'light';
}

export const ChatAssistantPane: React.FC<Props> = ({
  ownerKey = 'guest',
  books = [],
  docs,
  docRefs,
  onRefreshKnowledge,
  onRemoveDocRef,
  onAddDocRef,
  shareRefs = [],
  onRemoveShareRef,
  onAddShareRef,
  shareCatalog = [],
  onLoadDocContent,
  proposals,
  onApproveProposal,
  onRejectProposal,
  onOpenInToolWorkbench,
  onBeforeTurnStart,
  onTurnRollback,
  onTurnFinished,
  onAssistantSettingsPatch,
  onAssistantMemoryCommand,
  onAssistantResumeCommand,
  externalPrompt,
  externalPromptFeatureKey,
  onConsumeExternalPrompt,
  externalSessionId,
  onConsumeExternalSession,
  workbenchTools = DEFAULT_WORKBENCH_TOOLS,
  uiVis,
  onMobileBack,
  theme,
}) => {
  const dialog = useDialog();
  const { t, tx } = useI18n();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamSegments, setStreamSegments] = useState<ChatSegment[]>([]);
  const [livePlan, setLivePlan] = useState<Array<{ id?: string; title: string; status: string }>>([]);
  const [attachmentsBySess, setAttachmentsBySess] = useState<Record<string, PendingAttachment[]>>({});
  const [showDocPicker, setShowDocPicker] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [draftPolicy, setDraftPolicy] = useState<ChatSession['permission_policy']>('ask_always');
  const [pickerTab, setPickerTab] = useState<'kb' | 'share'>('kb');

  const bottomRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const pendingPolicyRef = useRef<ChatSession['permission_policy'] | null>(null);
  const abortCtrlRef = useRef<AbortController | null>(null);
  const activeTaskIdRef = useRef<string>('');
  const abortedRef = useRef(false);
  const unmountedRef = useRef(false);
  const streamingRef = useRef(false);
  const liveSessionIdRef = useRef<string>('');
  const activeRunIdRef = useRef<string>('');
  const lastSeqRef = useRef<number>(0);
  const activeSessionRef = useRef<ChatSession | null>(null);
  const runEpochRef = useRef(0);
  const dragCounterRef = useRef(0);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const touchStartYRef = useRef<number | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState('');
  const [recallingId, setRecallingId] = useState('');
  const [interjecting, setInterjecting] = useState(false);
  const [suspendedRun, setSuspendedRun] = useState<ChatRunSnapshot | null>(null);
  const suspendedNotifiedIdsRef = useRef<Set<string>>(new Set());
  const suspendedDismissedIdsRef = useRef<Set<string>>(new Set());
  const applySuspendedRunOnce = useCallback((run: ChatRunSnapshot | null) => {
    if (!run || !run.id) {
      setSuspendedRun(null);
      return;
    }
    if (suspendedDismissedIdsRef.current.has(run.id)) {
      setSuspendedRun(null);
      return;
    }
    if (suspendedNotifiedIdsRef.current.has(run.id)) {
      setSuspendedRun((prev) => (prev?.id === run.id ? prev : run));
      return;
    }
    suspendedNotifiedIdsRef.current.add(run.id);
    setSuspendedRun(run);
  }, []);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsSessions, setStatsSessions] = useState<ChatSessionStats[]>([]);
  const [statsOverview, setStatsOverview] = useState<ChatSessionsStatsOverview | null>(null);
  const [statsTab, setStatsTab] = useState<'active' | 'archived'>('active');
  const [modalRenameId, setModalRenameId] = useState('');
  const [modalRenameVal, setModalRenameVal] = useState('');
  const [installedSkills, setInstalledSkills] = useState<AssistantSkill[]>(() =>
    loadAssistantSkills(null, ownerKey === 'guest' ? '' : ownerKey),
  );
  const [slashIdx, setSlashIdx] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [askMultiSel, setAskMultiSel] = useState<Record<string, string[]>>({});
  const [askCustomText, setAskCustomText] = useState<Record<string, string>>({});
  const [askSubmittingId, setAskSubmittingId] = useState('');
  const [modelRoute, setModelRoute] = useState<FeatureModelRoute>(() => ({}));
  const [activePasswordPrompt, setActivePasswordPrompt] = useState<PasswordPrompt | null>(null);
  const [pwdSubmittingId, setPwdSubmittingId] = useState('');
  const autoOpenedPromptIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const uid = ownerKey === 'guest' ? '' : ownerKey;
    setInstalledSkills(loadAssistantSkills(null, uid));
    const onSkills = () => setInstalledSkills(loadAssistantSkills(null, uid));
    window.addEventListener('logos-assistant-skills-changed', onSkills);
    return () => window.removeEventListener('logos-assistant-skills-changed', onSkills);
  }, [ownerKey]);

  const sessKey = activeSession?.id || '__draft__';
  const attachments = attachmentsBySess[sessKey] || [];

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  useEffect(() => {
    streamingRef.current = streaming;
  }, [streaming]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      // Unmount / page refresh only closes local HTTP reader; cloud run continues uninterrupted!
      unmountedRef.current = true;
      runEpochRef.current += 1;
      abortCtrlRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const onSSE = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type: string; data?: { run_id?: string; session_id?: string; status?: string } }>).detail;
      if (detail?.type !== 'ai_run_updated' || !detail.data?.session_id) return;
      const { session_id, status, run_id } = detail.data;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === session_id ? { ...s, active_run_id: status === 'running' ? (run_id || s.active_run_id || 'running') : '' } : s,
        ),
      );
      if (session_id === activeSessionRef.current?.id && !streamingRef.current && (status === 'completed' || status === 'error')) {
        void api.getMessages(session_id).then((msgs) => {
          if (activeSessionRef.current?.id === session_id) setMessages(msgs);
        }).catch(() => {});
        void onTurnFinished?.();
      }
    };
    window.addEventListener('logos-sse-event', onSSE);
    return () => window.removeEventListener('logos-sse-event', onSSE);
  }, []);

  const messagesCacheRef = useRef<Map<string, ChatMessage[]>>(new Map());

  useEffect(() => {
    let cancelled = false;
    runEpochRef.current += 1;
    abortCtrlRef.current?.abort();
    abortCtrlRef.current = null;
    activeRunIdRef.current = '';
    lastSeqRef.current = 0;
    streamingRef.current = false;
    setStreaming(false);
    setStreamSegments([]);
    setSessions([]);
    setActiveSession(null);
    activeSessionRef.current = null;
    setMessages([]);
    messagesCacheRef.current.clear();
    setAttachmentsBySess({});
    setRenaming(false);
    (async () => {
      try {
        const list = await api.listSessions();
        if (cancelled) return;
        setSessions(list);
        if (list.length > 0) {
          setActiveSession(list[0]);
          activeSessionRef.current = list[0];
          const [msgs, activeRun] = await Promise.all([
            api.getMessages(list[0].id),
            api.getActiveChatRun(list[0].id).catch(() => null),
          ]);
          if (cancelled) return;
          messagesCacheRef.current.set(list[0].id, msgs);
          setMessages(msgs);
          if (activeRun && activeRun.status === 'running') {
            setSuspendedRun(null);
            void executeCloudRunStream({ mode: 'attach', session: list[0], resumeRun: activeRun });
          } else if (activeRun && activeRun.status === 'suspended') {
            applySuspendedRunOnce(activeRun);
          } else {
            setSuspendedRun(null);
          }
        }
      } catch {
        // ignore until connected
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ownerKey]);

  useEffect(() => {
    const sid = activeSessionRef.current?.id;
    if (sid && messages.length > 0) {
      messagesCacheRef.current.set(sid, messages);
    }
  }, [messages]);

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const el = messagesScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, streamSegments]);

  const scrollChatToBottom = () => {
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
    const el = messagesScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  };

  const handleChatScroll = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (dist > 44) {
      stickToBottomRef.current = false;
      setShowScrollBottom(true);
    } else if (dist <= 16) {
      stickToBottomRef.current = true;
      setShowScrollBottom(false);
    }
  };

  const handleChatWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY < 0) {
      stickToBottomRef.current = false;
      setShowScrollBottom(true);
    }
  };

  const handleChatTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleChatTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || !e.touches[0]) return;
    if (e.touches[0].clientY - touchStartYRef.current > 8) {
      stickToBottomRef.current = false;
      setShowScrollBottom(true);
    }
  };

  useEffect(() => {
    if (externalPrompt) {
      setInput(externalPrompt);
      if (externalPromptFeatureKey && externalPromptFeatureKey !== 'assistant') {
        const uid = ownerKey === 'guest' ? '' : ownerKey;
        const featRoute = loadFeatureModelRoutesPrefs(null, uid)[externalPromptFeatureKey];
        if (featRoute && (featRoute.profile_id || featRoute.model || featRoute.thinking_level)) {
          setModelRoute(featRoute);
        }
      }
      onConsumeExternalPrompt?.();
    }
  }, [externalPrompt, externalPromptFeatureKey, ownerKey]);

  useEffect(() => {
    if (!externalSessionId) return;
    const hit = sessions.find((s) => s.id === externalSessionId);
    if (hit) {
      void selectSession(hit);
      onConsumeExternalSession?.();
      return;
    }
    void api.listSessions().then((list) => {
      setSessions(list);
      const found = list.find((s) => s.id === externalSessionId);
      if (found) void selectSession(found);
    }).catch(() => {}).finally(() => {
      onConsumeExternalSession?.();
    });
  }, [externalSessionId, sessions.length]);

  const selectSession = async (s: ChatSession) => {
    runEpochRef.current += 1;
    const myEpoch = runEpochRef.current;
    abortCtrlRef.current?.abort();
    abortCtrlRef.current = null;
    activeRunIdRef.current = '';
    lastSeqRef.current = 0;
    streamingRef.current = false;
    setStreaming(false);
    setStreamSegments([]);

    setActiveSession(s);
    activeSessionRef.current = s;
    const cachedMsgs = messagesCacheRef.current.get(s.id);
    if (cachedMsgs) {
      setMessages(cachedMsgs);
    }
    try {
      const [msgs, activeRun] = await Promise.all([
        api.getMessages(s.id),
        api.getActiveChatRun(s.id).catch(() => null),
      ]);
      if (unmountedRef.current || myEpoch !== runEpochRef.current) return;
      messagesCacheRef.current.set(s.id, msgs);
      setMessages(msgs);
      if (activeRun && activeRun.status === 'running') {
        setSuspendedRun(null);
        void executeCloudRunStream({ mode: 'attach', session: s, resumeRun: activeRun });
      } else if (activeRun && activeRun.status === 'suspended') {
        applySuspendedRunOnce(activeRun);
      } else {
        setSuspendedRun(null);
      }
    } catch {
      if (!cachedMsgs && !unmountedRef.current && myEpoch === runEpochRef.current) {
        setMessages([]);
      }
    }
  };

  const newSession = async () => {
    try {
      const s = await api.createSession(tx('新对话', 'New Chat'));
      setSessions((prev) => [s, ...prev]);
      setActiveSession(s);
      setMessages([]);
      setRenaming(false);
    } catch (e: any) {
      dialog.toast(tx('新建对话失败: ', 'Failed to create chat: ') + (e?.message || tx('网络错误', 'Network error')), 'error');
    }
  };

  const commitRename = async () => {
    const tVal = renameVal.trim();
    if (!activeSession || !tVal) {
      setRenaming(false);
      return;
    }
    try {
      const updated = await api.renameSession(activeSession.id, tVal);
      setActiveSession(updated);
      setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (e: any) {
      dialog.toast(tx('重命名失败: ', 'Rename failed: ') + (e?.message || tx('未知错误', 'Unknown error')), 'error');
    } finally {
      setRenaming(false);
    }
  };

  const removeSession = async () => {
    if (!activeSession) return;
    const ok = await dialog.confirm({
      title: tx('删除对话', 'Delete Chat'),
      message: tx('确认删除对话《{{title}}》？该对话关联的临时上传附件也会一并清理。', 'Delete chat "{{title}}"? Temporary attachments for this chat will also be removed.', { title: activeSession.title }),
      confirmText: tx('确认删除', 'Delete'),
      danger: true,
    });
    if (!ok) return;

    const deletedId = activeSession.id;
    try {
      await api.deleteSession(deletedId);
      messagesCacheRef.current.delete(deletedId);
      setAttachmentsBySess((prev) => {
        const next = { ...prev };
        delete next[deletedId];
        return next;
      });
      const nextList = sessions.filter((s) => s.id !== deletedId);
      setSessions(nextList);
      if (nextList.length > 0) {
        await selectSession(nextList[0]);
      } else {
        setActiveSession(null);
        setMessages([]);
      }
      dialog.toast(tx('已删除对话及关联临时附件', 'Chat and temporary attachments deleted'), 'info');
    } catch (e: any) {
      dialog.toast(tx('删除失败: ', 'Delete failed: ') + (e?.message || tx('未知错误', 'Unknown error')), 'error');
    }
  };

  const changePolicy = async (policy: ChatSession['permission_policy']) => {
    setDraftPolicy(policy);
    pendingPolicyRef.current = policy;
    const targetSess = activeSessionRef.current || activeSession;
    if (!targetSess) return;
    const prevPolicy = targetSess.permission_policy;
    const updated = { ...targetSess, permission_policy: policy };
    activeSessionRef.current = updated;
    setActiveSession(updated);
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    try {
      await api.updateSessionPolicy(targetSess.id, policy);
      pendingPolicyRef.current = null;
      dialog.toast(tx('写入权限已实时更新', 'Write permission updated'), 'info');
    } catch (e: any) {
      const reverted = { ...updated, permission_policy: prevPolicy };
      activeSessionRef.current = reverted;
      setActiveSession(reverted);
      setSessions((prev) => prev.map((s) => (s.id === reverted.id ? reverted : s)));
      dialog.toast(e?.message || tx('更新写入权限失败', 'Failed to update write permission'), 'error');
    }
  };

  const handleUploadAttachment = async (file: File) => {
    try {
      let targetSess = activeSession;
      if (!targetSess) {
        targetSess = await api.createSession(tx('新对话', 'New Chat'));
        setSessions((prev) => [targetSess!, ...prev]);
        setActiveSession(targetSess);
      }
      const key = targetSess.id;
      const up = await api.uploadFile(file, key);
      const item: PendingAttachment = {
        filename: up.filename || file.name,
        file_path: up.file_path,
        rel_path: up.rel_path || up.file_path.replace(/\\/g, '/').split('/').pop(),
        size_bytes: up.size || file.size,
        is_image: file.type.startsWith('image/') || isImageFilename(up.filename || file.name),
        localFile: file,
      };
      setAttachmentsBySess((prev) => ({
        ...prev,
        [key]: [...(prev[key] || []), item],
      }));
      dialog.toast(tx(`已添加附件：${item.filename}`, `Attachment added: ${item.filename}`), 'success');
    } catch (e: any) {
      dialog.toast(tx(`上传附件失败: ${e?.message || '未知错误'}`, `Failed to upload attachment: ${e?.message || 'Unknown error'}`), 'error');
    }
  };

  const handleAbort = async () => {
    abortedRef.current = true;
    runEpochRef.current += 1;
    abortCtrlRef.current?.abort();
    abortCtrlRef.current = null;
    const sid = liveSessionIdRef.current || activeSessionRef.current?.id || activeSession?.id;
    if (sid) {
      try {
        await api.abortChat(sid);
      } catch {
        // ignore abort endpoint failure after stream cancellation
      }
    }
    setStreamSegments([]);
    setStreaming(false);
    streamingRef.current = false;
    activeRunIdRef.current = '';
    await onTurnRollback?.();
    dialog.toast(tx('已中断对话，变更中的文件已回退到编辑前状态', 'Generation stopped; pending file edits rolled back'), 'warn');
  };

  const closeOpenThinking = (segs: ChatSegment[]): ChatSegment[] => {
    if (segs.length === 0) return segs;
    const last = segs[segs.length - 1];
    if (last.type === 'thinking' && !last.done) {
      return [...segs.slice(0, -1), { ...last, done: true }];
    }
    return segs;
  };

  const appendTextSegment = (segs: ChatSegment[], chunk: string): ChatSegment[] => {
    if (!chunk) return segs;
    const closed = closeOpenThinking(segs);
    const last = closed[closed.length - 1];
    if (last && last.type === 'text') {
      return [...closed.slice(0, -1), { ...last, content: (last.content || '') + chunk, done: true }];
    }
    return [...closed, { type: 'text', content: chunk, done: true }];
  };

  const segmentsFromSnapshot = (snap: ChatRunSnapshot): ChatSegment[] => {
    if (Array.isArray(snap.segments) && snap.segments.length > 0) return snap.segments;
    const list: ChatSegment[] = [];
    if (snap.reasoning) list.push({ type: 'thinking', content: snap.reasoning, done: false });
    if (Array.isArray(snap.tool_calls) && snap.tool_calls.length > 0) {
      for (const tc of snap.tool_calls) {
        list.push({ type: 'tool', tool: tc, done: !!tc.result || !!tc.error });
      }
    }
    if (snap.content) list.push({ type: 'text', content: snap.content, done: true });
    return list;
  };

  const executeCloudRunStream = async (opts: {
    mode: 'start' | 'attach';
    session?: ChatSession | null;
    startPayload?: {
      session_id?: string;
      message: string;
      doc_refs?: string[];
      local_doc_refs?: {
        id: string;
        title: string;
        path: string;
        content: string;
        archived?: boolean;
        locked?: boolean;
        has_password?: boolean;
        book_has_password?: boolean;
      }[];
      local_catalog?: {
        kind: 'doc' | 'book';
        id: string;
        title: string;
        path?: string;
        book_id?: string;
        has_password?: boolean;
        locked?: boolean;
        archived?: boolean;
      }[];
      share_refs?: { id: string; chapter_index?: number }[];
      attachments?: string[];
      workbench_tools?: WorkbenchToolsConfig;
      memory_decks?: Record<string, any>[];
      model_route?: FeatureModelRoute;
    };
    resumeRun?: ChatRunSnapshot;
  }) => {
    const myEpoch = ++runEpochRef.current;
    const isDetached = () => unmountedRef.current || myEpoch !== runEpochRef.current;

    abortedRef.current = false;
    setStreaming(true);
    streamingRef.current = true;

    let currentSess = opts.session || activeSessionRef.current;
    liveSessionIdRef.current = currentSess?.id || opts.startPayload?.session_id || '';
    activeRunIdRef.current = opts.resumeRun?.id || '';
    lastSeqRef.current = opts.resumeRun?.last_seq || 0;

    let accText = opts.resumeRun?.content || '';
    let accReason = opts.resumeRun?.reasoning || '';
    let accTools: ToolCallRecord[] = Array.isArray(opts.resumeRun?.tool_calls) ? [...opts.resumeRun!.tool_calls!] : [];
    let accSegments: ChatSegment[] = opts.resumeRun ? segmentsFromSnapshot(opts.resumeRun) : [];
    let gotDone = false;
    let wasSuspended = false;

    const aiTaskId = taskStatus.start({
      title: tx('Logos 助手处理中', 'Logos Assistant working'),
      detail: opts.resumeRun ? tx('恢复后台对话任务…', 'Resuming background chat…') : tx('正在分析上下文与思考…', 'Analyzing context & thinking…'),
      onCancel: () => {
        if (activeTaskIdRef.current === aiTaskId) {
          void handleAbort();
        }
      },
    });
    activeTaskIdRef.current = aiTaskId;

    setStreamSegments(accSegments);

    const handleEvt = (evt: { type: string; data: any; seq?: number }) => {
      if (isDetached()) return;
      if (typeof evt.seq === 'number' && evt.seq > lastSeqRef.current) {
        lastSeqRef.current = evt.seq;
      }
      if (evt.type === 'run') {
        const rid = evt.data?.id;
        if (rid) activeRunIdRef.current = String(rid);
        if (evt.data?.session_id) liveSessionIdRef.current = String(evt.data.session_id);
      } else if (evt.type === 'session') {
        currentSess = evt.data as ChatSession;
        const queuedPolicy = pendingPolicyRef.current;
        if (queuedPolicy && currentSess.permission_policy !== queuedPolicy) {
          currentSess = { ...currentSess, permission_policy: queuedPolicy };
          void api.updateSessionPolicy(currentSess.id, queuedPolicy).then(() => {
            if (pendingPolicyRef.current === queuedPolicy) pendingPolicyRef.current = null;
          }).catch(() => {});
        }
        liveSessionIdRef.current = currentSess.id;
        activeSessionRef.current = currentSess;
        setActiveSession(currentSess);
        setSessions((prev) => {
          const exists = prev.some((x) => x.id === currentSess!.id);
          return exists ? prev.map((x) => (x.id === currentSess!.id ? currentSess! : x)) : [currentSess!, ...prev];
        });
      } else if (evt.type === 'reasoning') {
        const chunk = typeof evt.data === 'string' ? evt.data : evt.data?.content || '';
        if (chunk) {
          taskStatus.update(aiTaskId, { detail: tx('深度思考推理中…', 'Deep reasoning…') });
          accReason += chunk;
          const last = accSegments[accSegments.length - 1];
          if (last && last.type === 'thinking' && !last.done) {
            accSegments = [...accSegments.slice(0, -1), { ...last, content: (last.content || '') + chunk }];
          } else {
            accSegments = [...accSegments, { type: 'thinking', content: chunk, done: false }];
          }
          setStreamSegments(accSegments);
        }
      } else if (evt.type === 'delta') {
        const chunk = typeof evt.data === 'string' ? evt.data : evt.data?.content || '';
        if (chunk) {
          taskStatus.update(aiTaskId, { detail: tx('正在流式生成回复…', 'Streaming reply…') });
          accText += chunk;
          accSegments = appendTextSegment(accSegments, chunk);
          setStreamSegments(accSegments);
        }
      } else if (evt.type === 'tool_start') {
        const tc = evt.data as ToolCallRecord;
        taskStatus.update(aiTaskId, { detail: tx('正在调用工具：{{name}}', 'Calling tool: {{name}}', { name: tc.name }) });
        accTools = [...accTools, tc];
        accSegments = [...closeOpenThinking(accSegments), { type: 'tool', tool: tc, done: false }];
        setStreamSegments(accSegments);
      } else if (evt.type === 'tool_progress') {
        const tc = evt.data as ToolCallRecord;
        taskStatus.update(aiTaskId, {
          detail: tx('执行工具 {{name}}{{stage}}', 'Running tool {{name}}{{stage}}', { name: tc.name, stage: tc.stage ? ` · ${tc.stage}` : '' }),
          ...(typeof tc.progress === 'number' && tc.progress >= 0 ? { progress: tc.progress } : {}),
        });
        accTools = accTools.map((t) => (t.id === tc.id ? { ...t, ...tc } : t));
        accSegments = accSegments.map((seg) =>
          seg.type === 'tool' && seg.tool && seg.tool.id === tc.id ? { ...seg, tool: { ...seg.tool, ...tc } } : seg,
        );
        setStreamSegments(accSegments);
      } else if (evt.type === 'tool_result') {
        const tc = evt.data as ToolCallRecord;
        taskStatus.update(aiTaskId, { detail: tx('工具 {{name}} 执行完毕', 'Tool {{name}} completed', { name: tc.name }), progress: undefined });
        accTools = accTools.map((item) => (item.id === tc.id ? tc : item));
        let matched = false;
        accSegments = accSegments.map((seg) => {
          if (seg.type === 'tool' && seg.tool?.id === tc.id) {
            matched = true;
            return { ...seg, tool: tc, done: true };
          }
          return seg;
        });
        if (!matched) {
          accSegments = [...accSegments, { type: 'tool', tool: tc, done: true }];
        }
        setStreamSegments(accSegments);
      } else if (evt.type === 'plan_updated') {
        const steps = Array.isArray((evt.data as any)?.steps) ? (evt.data as any).steps : [];
        if (steps.length > 0) setLivePlan(steps);
      } else if (evt.type === 'ask_user') {
        const prompt = evt.data as AskUserPrompt;
        if (prompt && prompt.id) {
          taskStatus.update(aiTaskId, { detail: tx('等待您的提问回复…', 'Waiting for your answer…'), progress: undefined });
          accSegments = [...closeOpenThinking(accSegments), { type: 'ask_user', ask: prompt, done: false }];
          setStreamSegments(accSegments);
        }
      } else if (evt.type === 'ask_resolved') {
        const prompt = evt.data as AskUserPrompt;
        if (prompt && prompt.id) {
          taskStatus.update(aiTaskId, { detail: tx('已收到您的回答，继续处理…', 'Answer received, continuing…') });
          accSegments = accSegments.map((seg) =>
            seg.type === 'ask_user' && seg.ask?.id === prompt.id ? { ...seg, ask: prompt, done: true } : seg,
          );
          setStreamSegments(accSegments);
        }
      } else if (evt.type === 'password_prompt') {
        const prompt = evt.data as PasswordPrompt;
        if (prompt && prompt.id) {
          taskStatus.update(aiTaskId, { detail: tx('等待密码验证…', 'Waiting for password verification…'), progress: undefined });
          accSegments = [...closeOpenThinking(accSegments), { type: 'password_prompt', password_prompt: prompt, done: false }];
          setStreamSegments(accSegments);
          if (!prompt.resolved && !autoOpenedPromptIdsRef.current.has(prompt.id)) {
            autoOpenedPromptIdsRef.current.add(prompt.id);
            setActivePasswordPrompt(prompt);
          }
        }
      } else if (evt.type === 'password_resolved') {
        const prompt = evt.data as PasswordPrompt;
        if (prompt && prompt.id) {
          taskStatus.update(aiTaskId, { detail: tx('密码验证已响应，继续处理…', 'Password verified, continuing…') });
          accSegments = accSegments.map((seg) =>
            seg.type === 'password_prompt' && seg.password_prompt?.id === prompt.id
              ? { ...seg, password_prompt: prompt, done: true }
              : seg,
          );
          setStreamSegments(accSegments);
          setActivePasswordPrompt((cur) => (cur?.id === prompt.id ? null : cur));
          void onRefreshKnowledge?.();
        }
      } else if (evt.type === 'security_command') {
        const cmd = evt.data as Record<string, any>;
        if (cmd?.action === 'relock' && cmd?.storage === 'local' && cmd?.target_id) {
          if (cmd.target_type === 'book') {
            void browserLocalStore.relockBook(String(cmd.target_id)).then(() => onRefreshKnowledge?.()).catch(() => {});
          } else {
            void browserLocalStore.relockDoc(String(cmd.target_id)).then(() => onRefreshKnowledge?.()).catch(() => {});
          }
        }
      } else if (evt.type === 'settings_updated') {
        if (evt.data && typeof evt.data === 'object') {
          onAssistantSettingsPatch?.(evt.data);
          window.dispatchEvent(new CustomEvent('logos-assistant-settings-patch', { detail: evt.data }));
        }
      } else if (evt.type === 'toolbox_changed') {
        if (evt.data && typeof evt.data === 'object') {
          window.dispatchEvent(new CustomEvent('logos-toolbox-changed', { detail: evt.data }));
        }
      } else if (evt.type === 'planner_command') {
        if (evt.data && typeof evt.data === 'object') {
          window.dispatchEvent(new CustomEvent('logos-planner-command', { detail: evt.data }));
        }
      } else if (evt.type === 'scheduler_command') {
        if (evt.data && typeof evt.data === 'object') {
          window.dispatchEvent(new CustomEvent('logos-scheduler-command', { detail: evt.data }));
        }
      } else if (evt.type === 'memory_command') {
        if (evt.data && typeof evt.data === 'object') {
          const cmd = evt.data as Record<string, any>;
          applyAssistantMemoryCommand(ownerKey, cmd);
          onAssistantMemoryCommand?.(cmd);
        }
      } else if (evt.type === 'resume_command') {
        if (evt.data && typeof evt.data === 'object') {
          onAssistantResumeCommand?.(evt.data as Record<string, any>);
        }
      } else if (evt.type === 'interject_turn') {
        const d = evt.data as { assistant_msg?: ChatMessage; user_msg?: ChatMessage };
        setMessages((prev) => {
          const next = [...prev];
          if (d?.assistant_msg) next.push(d.assistant_msg);
          if (d?.user_msg) next.push(d.user_msg);
          return next;
        });
        accText = '';
        accReason = '';
        accTools = [];
        accSegments = [];
        setStreamSegments([]);
      } else if (evt.type === 'suspended') {
        gotDone = true;
        if (!wasSuspended) {
          wasSuspended = true;
          const runKey = activeRunIdRef.current || `suspend_${liveSessionIdRef.current || currentSess?.id || 'active'}`;
          applySuspendedRunOnce({
            id: runKey,
            session_id: liveSessionIdRef.current || currentSess?.id || '',
            status: 'suspended',
            last_seq: lastSeqRef.current,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            error: typeof evt.data === 'string' && evt.data.trim() ? evt.data : tx('服务端正在更新维护，当前对话进度已安全挂起保存', 'Server is updating; chat progress has been safely suspended.'),
          });
          const sid = liveSessionIdRef.current || currentSess?.id;
          if (sid) {
            void api.getMessages(sid).then((msgs) => {
              if (!isDetached()) setMessages(msgs);
            }).catch(() => {});
          }
        }
        accText = '';
        accReason = '';
        accTools = [];
        accSegments = [];
        setStreamSegments([]);
      } else if (evt.type === 'rollback') {
        void onTurnRollback?.();
        const note = `\n\n> ↩️ ${tx('已回退编辑前文档状态。', 'Rolled back document to pre-edit state.')}`;
        accText += note;
        accSegments = appendTextSegment(accSegments, note);
        setStreamSegments(accSegments);
      } else if (evt.type === 'done') {
        gotDone = true;
        const finalMsg = evt.data as ChatMessage;
        const metaSegs = Array.isArray(finalMsg.metadata?.segments) ? (finalMsg.metadata!.segments as ChatSegment[]) : [];
        const resolvedSegs = (finalMsg.segments && finalMsg.segments.length > 0)
          ? finalMsg.segments
          : metaSegs.length > 0
            ? metaSegs
            : accSegments.map((s) => ({ ...s, done: true }));
        const merged: ChatMessage = {
          ...finalMsg,
          content: finalMsg.content || accText,
          reasoning: finalMsg.reasoning || accReason,
          tool_calls: finalMsg.tool_calls && finalMsg.tool_calls.length > 0 ? finalMsg.tool_calls : accTools,
          segments: resolvedSegs,
        };
        setMessages((prev) => {
          if (prev.some((m) => m.id === merged.id)) {
            return prev.map((m) => (m.id === merged.id ? merged : m));
          }
          return [...prev, merged];
        });
        accText = '';
        accReason = '';
        accTools = [];
        accSegments = [];
        setStreamSegments([]);
      } else if (evt.type === 'error') {
        const errChunk = `\n\n> ⚠️ ${tx('错误', 'Error')}: ${evt.data}`;
        accText += errChunk;
        accSegments = appendTextSegment(accSegments, errChunk);
        setStreamSegments(accSegments);
      }
    };

    try {
      const controller = new AbortController();
      abortCtrlRef.current = controller;
      if (opts.mode === 'start' && opts.startPayload) {
        await api.streamChat(opts.startPayload, handleEvt, controller.signal);
      } else if (opts.resumeRun) {
        await api.attachChatRunStream(opts.resumeRun.id, lastSeqRef.current, handleEvt, controller.signal);
      }
    } catch (err: any) {
      if (abortedRef.current) {
        const note = `${accText ? '\n\n' : ''}> ⏹️ ${tx('已中断输出，涉及修改中的文件已回退至编辑前状态。', 'Output stopped; pending file edits rolled back.')}`;
        accText += note;
        accSegments = appendTextSegment(accSegments, note);
      } else if (!isDetached() && !activeRunIdRef.current && !liveSessionIdRef.current) {
        const note = `${accText ? '\n\n' : ''}> ⚠️ ${tx('请求中断', 'Request interrupted')}: ${err?.message || tx('连接断开', 'Disconnected')}`;
        accText += note;
        accSegments = appendTextSegment(accSegments, note);
      }
    }

    // If connection dropped without user abort and before `done` or `suspended`, automatically reconnect to background cloud run!
    if (!gotDone && !wasSuspended && !abortedRef.current && !isDetached()) {
      if (!activeRunIdRef.current && liveSessionIdRef.current) {
        try {
          const active = await api.getActiveChatRun(liveSessionIdRef.current);
          if (active?.id) activeRunIdRef.current = active.id;
        } catch {
          // ignore lookup failure
        }
      }
      let idleFailures = 0;
      while (activeRunIdRef.current && !gotDone && !wasSuspended && !abortedRef.current && !isDetached() && idleFailures < 360) {
        const prevSeq = lastSeqRef.current;
        const attemptStart = Date.now();
        try {
          const snap = await api.getChatRun(activeRunIdRef.current);
          if (isDetached() || abortedRef.current) break;
          if (snap.status === 'suspended') {
            gotDone = true;
            if (!wasSuspended) {
              wasSuspended = true;
              applySuspendedRunOnce(snap);
              const sid = liveSessionIdRef.current || snap.session_id;
              if (sid) {
                const msgs = await api.getMessages(sid);
                if (!isDetached()) setMessages(msgs);
              }
            }
            accText = '';
            accReason = '';
            accTools = [];
            accSegments = [];
            setStreamSegments([]);
            break;
          }
          if (snap.status === 'completed') {
            gotDone = true;
            const sid = liveSessionIdRef.current || snap.session_id;
            if (sid) {
              const msgs = await api.getMessages(sid);
              if (!isDetached()) setMessages(msgs);
            }
            accText = '';
            accReason = '';
            accTools = [];
            accSegments = [];
            setStreamSegments([]);
            break;
          }
          if (snap.status === 'aborted') {
            abortedRef.current = true;
            await onTurnRollback?.();
            const note = `${accText ? '\n\n' : ''}> ⏹️ ${tx('已中断输出，涉及修改中的文件已回退至编辑前状态。', 'Output stopped; pending file edits rolled back.')}`;
            accText += note;
            accSegments = appendTextSegment(accSegments, note);
            break;
          }
          if (snap.status === 'error') {
            const note = `${accText ? '\n\n' : ''}> ⚠️ ${tx('云端执行中断', 'Cloud run error')}: ${snap.error || tx('任务终止', 'Task stopped')}`;
            accText += note;
            accSegments = appendTextSegment(accSegments, note);
            break;
          }
          const delayMs = idleFailures === 0 ? 450 : Math.min(5000, 900 + idleFailures * 350);
          await new Promise((r) => setTimeout(r, delayMs));
          if (isDetached() || abortedRef.current) break;
          const retryCtrl = new AbortController();
          abortCtrlRef.current = retryCtrl;
          await api.attachChatRunStream(activeRunIdRef.current, lastSeqRef.current, handleEvt, retryCtrl.signal);
          if (lastSeqRef.current > prevSeq || Date.now() - attemptStart > 3000) {
            idleFailures = 0;
          } else {
            idleFailures += 1;
          }
        } catch {
          idleFailures += 1;
          await new Promise((r) => setTimeout(r, Math.min(5000, 1200 + idleFailures * 300)));
        }
      }
    }

    if (!isDetached()) {
      abortCtrlRef.current = null;
      activeRunIdRef.current = '';
      if (activeTaskIdRef.current === aiTaskId) activeTaskIdRef.current = '';
      if (abortedRef.current) {
        taskStatus.cancel(aiTaskId, tx('Logos 助手任务已中断', 'Logos Assistant aborted'));
      } else if (gotDone) {
        taskStatus.finish(aiTaskId, tx('Logos 助手回复完成', 'Logos Assistant reply complete'));
        await onTurnFinished?.();
      } else {
        taskStatus.finish(aiTaskId);
      }
      if (!gotDone && !wasSuspended && (accText.trim() || accReason.trim() || accTools.length > 0 || accSegments.length > 0)) {
        setMessages((prev) => [
          ...prev,
          {
            id: 'partial_' + Date.now(),
            session_id: currentSess?.id || activeSessionRef.current?.id || '',
            role: 'assistant',
            content: accText || tx('（已保存部分生成内容）', '(Partial output saved)'),
            reasoning: accReason,
            tool_calls: accTools,
            segments: accSegments.map((s) => ({ ...s, done: true })),
            created_at: new Date().toISOString(),
          },
        ]);
      }
      setStreamSegments([]);
      setStreaming(false);
      streamingRef.current = false;
    } else {
      if (activeTaskIdRef.current === aiTaskId) activeTaskIdRef.current = '';
      taskStatus.finish(aiTaskId);
    }
  };

  const sendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = input.trim();
    const curKey = activeSession?.id || '__draft__';
    const curPending = attachmentsBySess[curKey] || [];
    if ((!text && curPending.length === 0) || streaming) return;

    await onBeforeTurnStart?.();

    stickToBottomRef.current = true;
    setShowScrollBottom(false);
    setInput('');

    const curAttachments = curPending.map((a) => a.file_path);
    setAttachmentsBySess((prev) => ({ ...prev, [curKey]: [] }));

    // Resolve cloud IDs vs inline local doc contents (redacted when password-locked)
    const cloudRefIds: string[] = [];
    const localDocPayloads: {
      id: string;
      title: string;
      path: string;
      content: string;
      archived?: boolean;
      locked?: boolean;
      has_password?: boolean;
      book_has_password?: boolean;
    }[] = [];
    for (const ref of docRefs) {
      if (ref.storage === 'local') {
        if (ref.locked) {
          localDocPayloads.push({
            id: ref.id,
            title: ref.title,
            path: ref.path,
            content: '',
            archived: ref.archived,
            locked: true,
            has_password: ref.has_password,
            book_has_password: ref.book_has_password,
          });
        } else {
          const full = await onLoadDocContent(ref);
          if (full) {
            localDocPayloads.push({
              id: full.id,
              title: full.title,
              path: full.path,
              content: full.content,
              archived: full.archived,
              locked: !!full.locked,
              has_password: full.has_password,
              book_has_password: full.book_has_password,
            });
          } else {
            localDocPayloads.push({
              id: ref.id,
              title: ref.title,
              path: ref.path,
              content: '',
              archived: ref.archived,
              locked: true,
              has_password: ref.has_password,
              book_has_password: ref.book_has_password,
            });
          }
        }
      } else {
        cloudRefIds.push(ref.id);
      }
    }

    const localCatalog = [
      ...books
        .filter((b) => (b.storage || 'local') === 'local')
        .map((b) => ({
          kind: 'book' as const,
          id: b.id,
          title: b.title,
          has_password: !!b.has_password,
          locked: !!b.locked,
          archived: !!b.archived,
        })),
      ...docs
        .filter((d) => (d.storage || 'local') === 'local')
        .map((d) => ({
          kind: 'doc' as const,
          id: d.id,
          title: d.title,
          path: d.path,
          book_id: d.book_id,
          has_password: !!(d.has_password || d.book_has_password),
          locked: !!d.locked,
          archived: !!d.archived,
        })),
    ];

    const outgoingText = text || tx('请查看随附附件内容并给予协助', 'Please inspect the attached files and assist me.');
    const tempUser: ChatMessage = {
      id: 'tmp_' + Date.now(),
      session_id: activeSession?.id || '',
      role: 'user',
      content: outgoingText,
      metadata: {
        ...(curPending.length > 0 ? { attachments: curAttachments, attachment_items: curPending } : {}),
        ...(docRefs.length > 0
          ? { doc_ref_items: docRefs.map((d) => ({ id: d.id, title: d.title })) }
          : {}),
      },
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUser]);

    await executeCloudRunStream({
      mode: 'start',
      session: activeSession,
      startPayload: {
        session_id: activeSession?.id,
        message: outgoingText,
        doc_refs: cloudRefIds,
        local_doc_refs: localDocPayloads,
        local_catalog: localCatalog,
        share_refs: shareRefs.map((sr) => ({
          id: sr.id,
          ...(sr.chapter_idx !== undefined ? { chapter_index: sr.chapter_idx } : {}),
        })),
        attachments: curAttachments,
        workbench_tools: workbenchTools,
        memory_decks: buildMemoryDecksAISnapshot(ownerKey),
        model_route: modelRoute,
      },
    });
  };

  const handleCopyMessage = async (id: string, content: string) => {
    const ok = await copyTextReliable(content || '');
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 1500);
    } else {
      dialog.toast(tx('复制失败，请手动选中复制', 'Copy failed, please copy manually'), 'error');
    }
  };

  const handleRecallMessage = async (msg: ChatMessage) => {
    const sid = activeSessionRef.current?.id || msg.session_id;
    if (!sid || !msg.id) return;
    setRecallingId(msg.id);
    try {
      const res = await api.recallMessage(sid, msg.id);
      const msgs = await api.getMessages(sid);
      setMessages(msgs);
      messagesCacheRef.current.set(sid, msgs);
      if (res?.content) setInput(res.content);
      setSuspendedRun(null);
      dialog.toast(tx('已撤回本轮对话并恢复提示词到输入框', 'Recalled turn and restored prompt to input'), 'info');
    } catch (e: any) {
      dialog.toast(e?.message || tx('撤回失败', 'Recall failed'), 'error');
    } finally {
      setRecallingId('');
    }
  };

  const handleInterject = async () => {
    const sid = liveSessionIdRef.current || activeSessionRef.current?.id;
    const text = input.trim();
    if (!sid || !text || interjecting) return;
    setInterjecting(true);
    try {
      await api.interjectSession(sid, text);
      setInput('');
      stickToBottomRef.current = true;
    } catch (e: any) {
      dialog.toast(e?.message || tx('插话发送失败', 'Failed to send interjection'), 'error');
    } finally {
      setInterjecting(false);
    }
  };

  const handleResumeSuspended = async () => {
    if (!suspendedRun?.id || streaming) return;
    const prevRunId = suspendedRun.id;
    const curSess = activeSessionRef.current;
    suspendedDismissedIdsRef.current.add(prevRunId);
    setSuspendedRun(null);
    stickToBottomRef.current = true;
    setStreaming(true);
    streamingRef.current = true;
    setStreamSegments([]);
    activeRunIdRef.current = '';
    lastSeqRef.current = 0;
    let resumeSuspended = false;
    try {
      await api.resumeChatRun(prevRunId, (evt) => {
        if (evt.type === 'run' && evt.data?.id) activeRunIdRef.current = String(evt.data.id);
        if (evt.type === 'reasoning') {
          setStreamSegments((prev) => {
            const last = prev[prev.length - 1];
            const chunk = typeof evt.data === 'string' ? evt.data : evt.data?.content || '';
            if (last && last.type === 'thinking' && !last.done) {
              return [...prev.slice(0, -1), { ...last, content: (last.content || '') + chunk }];
            }
            return [...prev, { type: 'thinking', content: chunk, done: false }];
          });
        } else if (evt.type === 'delta') {
          const chunk = typeof evt.data === 'string' ? evt.data : evt.data?.content || '';
          setStreamSegments((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.type === 'text') return [...prev.slice(0, -1), { ...last, content: (last.content || '') + chunk }];
            return [...prev, { type: 'text', content: chunk, done: true }];
          });
        } else if (evt.type === 'suspended') {
          if (!resumeSuspended) {
            resumeSuspended = true;
            const rk = activeRunIdRef.current || `suspend_resume_${Date.now()}`;
            applySuspendedRunOnce({
              id: rk,
              session_id: curSess?.id || '',
              status: 'suspended',
              last_seq: lastSeqRef.current,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              error: typeof evt.data === 'string' && evt.data.trim() ? evt.data : tx('服务端正在更新维护，当前对话进度已安全挂起保存', 'Server is updating; chat progress has been safely suspended.'),
            });
          }
          setStreamSegments([]);
        } else if (evt.type === 'password_prompt') {
          const prompt = evt.data as PasswordPrompt;
          if (prompt && prompt.id) {
            setStreamSegments((prev) => [...prev, { type: 'password_prompt', password_prompt: prompt, done: false }]);
            if (!prompt.resolved && !autoOpenedPromptIdsRef.current.has(prompt.id)) {
              autoOpenedPromptIdsRef.current.add(prompt.id);
              setActivePasswordPrompt(prompt);
            }
          }
        } else if (evt.type === 'password_resolved') {
          const prompt = evt.data as PasswordPrompt;
          if (prompt && prompt.id) {
            setStreamSegments((prev) =>
              prev.map((seg) =>
                seg.type === 'password_prompt' && seg.password_prompt?.id === prompt.id
                  ? { ...seg, password_prompt: prompt, done: true }
                  : seg,
              ),
            );
            setActivePasswordPrompt((cur) => (cur?.id === prompt.id ? null : cur));
            void onRefreshKnowledge?.();
          }
        } else if (evt.type === 'security_command') {
          const cmd = evt.data as Record<string, any>;
          if (cmd?.action === 'relock' && cmd?.storage === 'local' && cmd?.target_id) {
            if (cmd.target_type === 'book') {
              void browserLocalStore.relockBook(String(cmd.target_id)).then(() => onRefreshKnowledge?.()).catch(() => {});
            } else {
              void browserLocalStore.relockDoc(String(cmd.target_id)).then(() => onRefreshKnowledge?.()).catch(() => {});
            }
          }
        } else if (evt.type === 'toolbox_changed') {
          if (evt.data && typeof evt.data === 'object') {
            window.dispatchEvent(new CustomEvent('logos-toolbox-changed', { detail: evt.data }));
          }
        } else if (evt.type === 'planner_command') {
          if (evt.data && typeof evt.data === 'object') {
            window.dispatchEvent(new CustomEvent('logos-planner-command', { detail: evt.data }));
          }
        } else if (evt.type === 'scheduler_command') {
          if (evt.data && typeof evt.data === 'object') {
            window.dispatchEvent(new CustomEvent('logos-scheduler-command', { detail: evt.data }));
          }
        } else if (evt.type === 'memory_command') {
          if (evt.data && typeof evt.data === 'object') {
            const cmd = evt.data as Record<string, any>;
            applyAssistantMemoryCommand(ownerKey, cmd);
            onAssistantMemoryCommand?.(cmd);
          }
        } else if (evt.type === 'resume_command') {
          if (evt.data && typeof evt.data === 'object') {
            onAssistantResumeCommand?.(evt.data as Record<string, any>);
          }
        } else if (evt.type === 'done' && evt.data) {
          const finalMsg = evt.data as ChatMessage;
          setMessages((prev) => [...prev, finalMsg]);
          setStreamSegments([]);
        }
      }, undefined, workbenchTools, buildMemoryDecksAISnapshot(ownerKey));
      if (!resumeSuspended) {
        await onTurnFinished?.();
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('续写恢复失败', 'Failed to resume turn'), 'error');
      if (curSess) {
        void api.getMessages(curSess.id).then(setMessages).catch(() => {});
      }
    } finally {
      setStreaming(false);
      streamingRef.current = false;
    }
  };

  const loadSessionStats = async () => {
    setStatsLoading(true);
    try {
      const res = await api.listSessionsStats();
      setStatsSessions((res.sessions || []) as ChatSessionStats[]);
      setStatsOverview((res.overview || null) as ChatSessionsStatsOverview | null);
    } catch (e: any) {
      dialog.toast(e?.message || tx('加载对话统计失败', 'Failed to load session stats'), 'error');
    } finally {
      setStatsLoading(false);
    }
  };

  const openInfoManager = () => {
    setShowInfoModal(true);
    void loadSessionStats();
  };

  const handleArchiveInModal = async (s: ChatSessionStats, archived: boolean) => {
    try {
      await api.archiveSession(s.id, archived);
      const list = await api.listSessions();
      setSessions(list);
      if (archived && activeSession?.id === s.id) {
        if (list.length > 0) await selectSession(list[0]);
        else {
          setActiveSession(null);
          setMessages([]);
        }
      }
      await loadSessionStats();
    } catch (e: any) {
      dialog.toast(e?.message || tx('操作失败', 'Operation failed'), 'error');
    }
  };

  const handleRenameInModal = async (s: ChatSessionStats) => {
    const nextTitle = modalRenameVal.trim();
    if (!nextTitle) {
      setModalRenameId('');
      return;
    }
    try {
      const upd = await api.renameSession(s.id, nextTitle);
      setSessions((prev) => prev.map((x) => (x.id === upd.id ? upd : x)));
      if (activeSession?.id === upd.id) setActiveSession(upd);
      setModalRenameId('');
      await loadSessionStats();
    } catch (e: any) {
      dialog.toast(e?.message || tx('重命名失败', 'Rename failed'), 'error');
    }
  };

  const handleDeleteInModal = async (s: ChatSessionStats) => {
    const ok = await dialog.confirm({
      title: tx('删除对话', 'Delete Chat'),
      message: tx('确认彻底删除对话《{{title}}》及其附件记录？', 'Permanently delete chat "{{title}}" and its attachment records?', { title: s.title }),
      confirmText: tx('确认删除', 'Delete'),
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteSession(s.id);
      const list = await api.listSessions();
      setSessions(list);
      if (activeSession?.id === s.id) {
        if (list.length > 0) await selectSession(list[0]);
        else {
          setActiveSession(null);
          setMessages([]);
        }
      }
      await loadSessionStats();
    } catch (e: any) {
      dialog.toast(e?.message || tx('删除失败', 'Delete failed'), 'error');
    }
  };

  const getMessageSegments = (m: ChatMessage): ChatSegment[] => {
    if (m.segments && m.segments.length > 0) return m.segments;
    const metaSegs = m.metadata?.segments;
    if (Array.isArray(metaSegs) && metaSegs.length > 0) return metaSegs as ChatSegment[];
    const list: ChatSegment[] = [];
    if (m.reasoning) list.push({ type: 'thinking', content: m.reasoning, done: true });
    if (m.tool_calls && m.tool_calls.length > 0) {
      for (const tc of m.tool_calls) list.push({ type: 'tool', tool: tc, done: true });
    }
    if (m.content) list.push({ type: 'text', content: m.content, done: true });
    return list;
  };

  const renderToolCallCard = (tc: ToolCallRecord, isLive = false, keyPrefix = '') => {
    let parsedIn: Record<string, any> = {};
    try {
      const rawParsed = JSON.parse(typeof tc.arguments === 'string' ? tc.arguments || '{}' : '{}');
      parsedIn = rawParsed && typeof rawParsed === 'object' ? rawParsed : {};
    } catch {
      parsedIn = {};
    }
    const prop = tc.extra?.proposal as Proposal | undefined;
    const matchedProp = prop ? proposals.find((p) => p.id === prop.id) || prop : undefined;
    const isMemoryTool = tc.name.startsWith('memory_');
    const isSharedTool =
      isMemoryTool ||
      ['doc_convert', 'meta_search', 'diagram_render', 'quiz_engine', 'control_diagram_transform', 'image_to_diagram'].includes(tc.name);
    const isRunning = isLive && !tc.error && !tc.result;
    const hasPct = typeof tc.progress === 'number' && tc.progress >= 0;
    const clampedPct = hasPct ? Math.max(0, Math.min(100, Math.round(tc.progress!))) : null;
    const formatCount = (n?: number) => {
      if (!n || n <= 0) return '0';
      if (tc.name === 'web_download') {
        if (n < 1024) return `${n} B`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
        return `${(n / (1024 * 1024)).toFixed(2)} MB`;
      }
      return String(n);
    };
    const progressCounter =
      typeof tc.processed === 'number' && tc.total && tc.total > 0
        ? ` (${formatCount(tc.processed)} / ${formatCount(tc.total)})`
        : typeof tc.processed === 'number' && tc.processed > 0
          ? ` (${formatCount(tc.processed)})`
          : '';
    const urlArtifacts = Array.isArray(tc.result?.artifacts)
      ? tc.result.artifacts.filter((a) => a && a.type === 'url' && a.url)
      : [];

    return (
      <div key={`${keyPrefix}${tc.id}`} className="tool-card">
        <div className="tool-card-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Wrench size={13} color="var(--accent)" />
            <span>{tc.name}</span>
            {tc.result?.duration_ms !== undefined && (
              <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{tc.result.duration_ms}ms</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {isSharedTool && !isRunning && (
              <button
                className="btn btn-sm"
                onClick={() =>
                  onOpenInToolWorkbench(
                    isMemoryTool ? 'memory' : tc.name,
                    isMemoryTool ? { action: tc.name.replace(/^memory_/, ''), ...parsedIn } : parsedIn,
                    tc.result,
                  )
                }
                title={tx('在工具台打开', 'Open in Workbench')}
              >
                {tx('在工具台打开', 'Open in Workbench')}
              </button>
            )}
            <span className={`badge ${tc.error ? 'badge-danger' : tc.result ? 'badge-ok' : 'badge-warn'}`}>
              {tc.error ? tx('失败', 'Failed') : tc.result ? tx('完成', 'Done') : tx('执行中', 'Running')}
            </span>
            {isRunning && <Loader2 size={13} className="logos-spin" style={{ color: 'var(--accent)', flexShrink: 0 }} />}
          </div>
        </div>
        <div style={{ padding: '8px 11px', fontSize: 12.5, color: 'var(--text-muted)' }}>
          {tc.error || tc.result?.summary || tc.stage || tx('正在执行...', 'Running...')}
          {isRunning && (
            <div className="tool-progress-block">
              <div className="tool-progress-meta">
                <span>{(tc.stage || tx('处理中...', 'Processing...')) + progressCounter}</span>
                <span>{clampedPct !== null ? `${clampedPct}%` : tx('进行中', 'In progress')}</span>
              </div>
              <div className="tool-progress-track">
                <div
                  className={`tool-progress-fill${clampedPct === null ? ' indeterminate' : ''}`}
                  style={clampedPct !== null ? { width: `${Math.max(4, clampedPct)}%` } : undefined}
                />
              </div>
            </div>
          )}
          {!isRunning && !tc.error && urlArtifacts.length > 0 && (
            <div className="tool-artifact-links">
              {urlArtifacts.map((art, i) => {
                const rawUrl = art.url || '';
                const artName = art.title || rawUrl.split('/').pop()?.split('?')[0] || tx('查看产物', 'View Output');
                return (
                  <button
                    key={i}
                    type="button"
                    className="tool-artifact-link"
                    onClick={() =>
                      dispatchOpenFilePreview({
                        filename: artName,
                        url: resolveArtifactUrl(rawUrl),
                        mimeType: art.mime_type,
                      })
                    }
                  >
                    <Download size={12} /> {art.title || tx('查看产物', 'View Output')}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {matchedProp && (
          <div style={{ padding: '0 8px 8px 8px' }}>
            <ProposalCard
              proposal={matchedProp}
              theme={theme}
              onApprove={onApproveProposal}
              onReject={onRejectProposal}
            />
          </div>
        )}
      </div>
    );
  };

  const submitAskUserAnswer = async (ask: AskUserPrompt, selected: string[], custom: string) => {
    const sid = liveSessionIdRef.current || activeSessionRef.current?.id || activeSession?.id;
    if (!sid || !ask.id || askSubmittingId) return;
    if (selected.length === 0 && !custom.trim()) {
      dialog.toast(tx('请选择一个选项或输入自定义回答', 'Please select an option or enter a custom reply'), 'warn');
      return;
    }
    setAskSubmittingId(ask.id);
    try {
      await api.replyAssistantAsk(sid, {
        ask_id: ask.id,
        selected_options: selected,
        custom_text: custom.trim(),
      });
    } catch (e: any) {
      dialog.toast(e?.message || tx('提交回复失败', 'Failed to submit reply'), 'error');
    } finally {
      setAskSubmittingId('');
    }
  };

  const cancelPasswordPrompt = async (prompt: PasswordPrompt) => {
    const sid = liveSessionIdRef.current || activeSessionRef.current?.id || activeSession?.id;
    if (!sid || !prompt.id || pwdSubmittingId) return;
    setPwdSubmittingId(prompt.id);
    try {
      await api.replyAssistantPassword(sid, {
        prompt_id: prompt.id,
        unlocked: false,
        cancelled: true,
        message: tx('用户取消密码验证', 'User cancelled password prompt'),
      });
      setActivePasswordPrompt((cur) => (cur?.id === prompt.id ? null : cur));
    } catch (e: any) {
      dialog.toast(e?.message || tx('发送取消状态失败', 'Failed to send cancel status'), 'error');
    } finally {
      setPwdSubmittingId('');
    }
  };

  const completePasswordPrompt = async (prompt: PasswordPrompt, unlockedDoc?: Document | null) => {
    const sid = liveSessionIdRef.current || activeSessionRef.current?.id || activeSession?.id;
    if (!sid || !prompt.id) return;
    setPwdSubmittingId(prompt.id);
    try {
      let localDocPayload:
        | {
            id: string;
            title: string;
            path: string;
            content: string;
            archived?: boolean;
            locked?: boolean;
            has_password?: boolean;
            book_has_password?: boolean;
          }
        | undefined;
      if (prompt.storage === 'local' && prompt.mode === 'unlock') {
        if (unlockedDoc) {
          localDocPayload = {
            id: unlockedDoc.id,
            title: unlockedDoc.title,
            path: unlockedDoc.path,
            content: unlockedDoc.content,
            archived: unlockedDoc.archived,
            locked: false,
            has_password: unlockedDoc.has_password,
            book_has_password: unlockedDoc.book_has_password,
          };
        } else if (prompt.target_type === 'doc' && prompt.target_id) {
          const fresh = await browserLocalStore.getDoc(prompt.target_id).catch(() => null);
          if (fresh) {
            localDocPayload = {
              id: fresh.id,
              title: fresh.title,
              path: fresh.path,
              content: fresh.content,
              archived: fresh.archived,
              locked: false,
              has_password: fresh.has_password,
              book_has_password: fresh.book_has_password,
            };
          }
        }
      }
      await api.replyAssistantPassword(sid, {
        prompt_id: prompt.id,
        unlocked: true,
        cancelled: false,
        message: 'ok',
        ...(localDocPayload ? { local_doc: localDocPayload } : {}),
      });
      await onRefreshKnowledge?.();
      setActivePasswordPrompt(null);
    } catch (e: any) {
      dialog.toast(e?.message || tx('同步解锁状态至助手失败', 'Failed to sync unlock status to assistant'), 'error');
    } finally {
      setPwdSubmittingId('');
    }
  };

  const renderSegments = (segs: ChatSegment[], isLive = false, keyPrefix = 'seg') => {
    return segs.map((seg, i) => {
      if (seg.type === 'thinking') {
        const isActiveThink = isLive && !seg.done;
        const thinkKey = `${keyPrefix}-t-${i}`;
        const hasContent = !!(seg.content && seg.content.trim());
        const isOpen = !!expandedThinking[thinkKey];
        return (
          <div key={thinkKey} className="reasoning-wrap">
            <button
              type="button"
              className={`reasoning-pill ${isActiveThink ? 'is-thinking' : 'is-done'} ${hasContent ? 'is-clickable' : ''}`}
              onClick={() => {
                if (!hasContent) return;
                setExpandedThinking((prev) => ({ ...prev, [thinkKey]: !prev[thinkKey] }));
              }}
              title={hasContent ? (isOpen ? tx('点击收起思考内容', 'Click to hide thinking') : tx('点击展开思考内容', 'Click to show thinking')) : undefined}
            >
              {isActiveThink ? (
                <>
                  <Loader2 size={13} className="logos-spin" style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <span>{tx('思考中', 'Thinking')}</span>
                </>
              ) : (
                <span>{tx('思考完成', 'Thought complete')}</span>
              )}
              {hasContent && (isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />)}
            </button>
            {isOpen && hasContent && (
              <div className="reasoning-body">{seg.content}</div>
            )}
          </div>
        );
      }
      if (seg.type === 'tool' && seg.tool) {
        return renderToolCallCard(seg.tool, isLive, `${keyPrefix}-${i}-`);
      }
      if (seg.type === 'ask_user' && seg.ask) {
        const ask = seg.ask;
        const selectedArr = askMultiSel[ask.id] || [];
        const customVal = askCustomText[ask.id] || '';
        const busyThis = askSubmittingId === ask.id;
        return (
          <div key={`${keyPrefix}-ask-${ask.id}-${i}`} className={`ask-user-card ${ask.answered ? 'is-answered' : ''}`}>
            <div className="ask-user-q">
              <Sparkles size={14} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{ask.question}</span>
            </div>
            {ask.answered ? (
              <div className="ask-user-done-badge">
                <Check size={12} /> {t('chat.askAnswered')}：{ask.answer_summary || [...(ask.selected_options || []), ask.custom_text].filter(Boolean).join('；')}
              </div>
            ) : (
              <div className="ask-user-controls">
                {ask.options && ask.options.length > 0 && (
                  <div className="ask-user-options">
                    {ask.options.map((opt, oi) => {
                      const activeOpt = selectedArr.includes(opt);
                      return (
                        <button
                          key={oi}
                          type="button"
                          disabled={busyThis || !isLive}
                          className={`btn btn-sm ${activeOpt ? 'btn-primary' : ''} ask-option-btn`}
                          onClick={() => {
                            if (ask.allow_multiple) {
                              setAskMultiSel((prev) => {
                                const cur = prev[ask.id] || [];
                                return {
                                  ...prev,
                                  [ask.id]: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt],
                                };
                              });
                            } else {
                              void submitAskUserAnswer(ask, [opt], '');
                            }
                          }}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="ask-user-custom-row">
                  <input
                    className="input"
                    disabled={busyThis || !isLive}
                    placeholder={t('chat.askCustomPlaceholder')}
                    value={customVal}
                    onChange={(e) => setAskCustomText((prev) => ({ ...prev, [ask.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void submitAskUserAnswer(ask, selectedArr, customVal);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={busyThis || !isLive || (selectedArr.length === 0 && !customVal.trim())}
                    className="btn btn-sm btn-primary"
                    onClick={() => void submitAskUserAnswer(ask, selectedArr, customVal)}
                  >
                    {busyThis ? <Loader2 size={13} className="spin" /> : t('chat.askConfirm')}
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      }
      if (seg.type === 'password_prompt' && seg.password_prompt) {
        const pp = seg.password_prompt;
        const busyThis = pwdSubmittingId === pp.id;
        const modeTitle =
          pp.mode === 'set_password'
            ? tx('设置密码保护', 'Set Password Lock')
            : pp.mode === 'remove_password'
            ? tx('验证以移除密码', 'Verify to Remove Lock')
            : tx('需要密码解锁访问', 'Password Required');
        const targetDisplay = pp.title || pp.rel_path || pp.target_id || tx('受保护内容', 'Protected Item');
        return (
          <div key={`${keyPrefix}-pwd-${pp.id}-${i}`} className={`password-prompt-card ${pp.resolved ? 'is-resolved' : ''}`}>
            <div className="password-prompt-head">
              {pp.mode === 'remove_password' ? (
                <ShieldOff size={14} color="var(--accent)" />
              ) : pp.mode === 'set_password' ? (
                <Lock size={14} color="var(--accent)" />
              ) : (
                <KeyRound size={14} color="var(--accent)" />
              )}
              <span>
                {modeTitle}：<strong>{targetDisplay}</strong>
              </span>
            </div>
            {pp.resolved ? (
              <div className="password-prompt-status">
                {pp.success ? <Check size={12} color="var(--accent)" /> : <X size={12} color="var(--danger)" />}
                <span>
                  {pp.success
                    ? pp.mode === 'unlock'
                      ? tx('已验证解锁（1 小时内免密）', 'Unlocked (cached for 1 hour)')
                      : pp.mode === 'remove_password'
                      ? tx('已移除密码保护', 'Password removed')
                      : tx('已设置访问密码', 'Password lock enabled')
                    : pp.message || tx('用户已取消密码验证', 'User cancelled password prompt')}
                </span>
              </div>
            ) : (
              <div className="password-prompt-actions">
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={busyThis || !isLive}
                  onClick={() => setActivePasswordPrompt(pp)}
                >
                  {busyThis ? <Loader2 size={12} className="spin" /> : <KeyRound size={12} />}
                  {pp.mode === 'set_password' ? tx('输入并设密', 'Set Password') : pp.mode === 'remove_password' ? tx('验证移除', 'Verify & Remove') : tx('输入密码解锁', 'Unlock')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busyThis || !isLive}
                  onClick={() => void cancelPasswordPrompt(pp)}
                >
                  {tx('取消', 'Cancel')}
                </button>
              </div>
            )}
          </div>
        );
      }
      if (seg.type === 'text' && seg.content) {
        const isLastLive = isLive && i === segs.length - 1;
        return <MarkdownLatexView key={`${keyPrefix}-x-${i}`} content={seg.content} theme={theme} isStreaming={isLastLive} />;
      }
      return null;
    });
  };

  return (
    <div
      style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}
      onDragEnter={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
          dragCounterRef.current += 1;
          setDragOver(true);
        }
      }}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
        }
      }}
      onDragLeave={() => {
        dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
        if (dragCounterRef.current === 0) setDragOver(false);
      }}
      onDrop={async (e) => {
        dragCounterRef.current = 0;
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files || []);
        if (files.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        for (const f of files) {
          await handleUploadAttachment(f);
        }
      }}
    >
      {dragOver && (
        <div className="chat-drop-overlay">
          <FileUp size={28} color="var(--accent)" />
          <div style={{ fontWeight: 600 }}>{tx('松开添加为助手待上传附件', 'Drop to attach to assistant message')}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('附件将随当前对话保存并在删除对话时一并清理', 'Attachments stay with this conversation')}</div>
        </div>
      )}

      <div className="pane-head" style={{ gap: 6 }}>
        <div className="pane-title">
          <Bot size={15} color="var(--accent)" />
          <span>{tx('Logos 助手', 'Logos Assistant')}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {renaming && activeSession ? (
            <>
              <input
                className="input"
                style={{ width: 120, padding: '3px 6px', fontSize: 12 }}
                value={renameVal}
                autoFocus
                onChange={(e) => setRenameVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void commitRename();
                  if (e.key === 'Escape') setRenaming(false);
                }}
              />
              <button className="btn btn-sm btn-primary" onClick={() => void commitRename()} title={tx('保存新名称', 'Save Name')}>
                <Check size={13} />
              </button>
              <button className="btn btn-sm" onClick={() => setRenaming(false)} title={tx('取消', 'Cancel')}>
                <X size={13} />
              </button>
            </>
          ) : (
            <>
              <CustomSelect
                className="select"
                style={{ width: 128, padding: '4px 6px', fontSize: 12 }}
                sheetTitle={tx('切换助手对话', 'Switch Chat')}
                value={activeSession?.id || ''}
                onChange={(e) => {
                  const found = sessions.find((s) => s.id === e.target.value);
                  if (found) void selectSession(found);
                }}
              >
                {sessions.length === 0 && <option value="">{tx('新对话', 'New Chat')}</option>}
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.active_run_id ? `● ${s.title}` : s.title}
                  </option>
                ))}
              </CustomSelect>
              {activeSession && (
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setRenameVal(activeSession.title);
                    setRenaming(true);
                  }}
                  title={tx('重命名对话', 'Rename Chat')}
                >
                  <Edit3 size={13} />
                </button>
              )}
              {activeSession && (
                <button className="btn btn-sm" onClick={() => void removeSession()} title={tx('删除对话', 'Delete Chat')}>
                  <Trash2 size={13} />
                </button>
              )}
              <button className="btn btn-sm" onClick={() => void newSession()} title={tx('新对话', 'New Chat')}>
                <Plus size={14} />
              </button>
              <button
                className="btn btn-sm"
                onClick={openInfoManager}
                title={tx('对话统计与管理', 'Session Stats & Manager')}
                aria-label={tx('对话统计与管理', 'Session Stats & Manager')}
              >
                <Info size={14} />
              </button>
              {onMobileBack && (
                <button
                  className="btn btn-sm mobile-only-btn"
                  onClick={onMobileBack}
                  title={tx('返回工作区', 'Back to Workspace')}
                >
                  <X size={14} />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div
        style={{
          padding: '6px 12px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          fontSize: 11.5,
          background: 'var(--bg-elevated)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)' }}>
          <ShieldCheck size={13} color="var(--accent)" /> {tx('写入权限', 'Write Policy')}
        </span>
        <CustomSelect
          className="select"
          style={{ width: 'auto', padding: '3px 7px', fontSize: 11.5 }}
          sheetTitle={tx('助手写入权限策略', 'Assistant Write Policy')}
          value={activeSession?.permission_policy || draftPolicy}
          onChange={(e) => void changePolicy(e.target.value as ChatSession['permission_policy'])}
        >
          <option value="ask_always">{tx('每次确认', 'Ask Every Time')}</option>
          <option value="ask_modify">{tx('修改/删除确认', 'Ask on Edit/Delete')}</option>
          <option value="session_auto">{tx('本会话自动允许', 'Auto in Session')}</option>
        </CustomSelect>
      </div>

      <div className="chat-messages-wrap">
        <div
          className="chat-messages"
          ref={messagesScrollRef}
          onScroll={handleChatScroll}
          onWheel={handleChatWheel}
          onTouchStart={handleChatTouchStart}
          onTouchMove={handleChatTouchMove}
        >
          {messages.length === 0 && !streaming && (
            <div style={{ margin: 'auto', textAlign: 'center', padding: 20, maxWidth: 340 }}>
              <Sparkles size={26} color="var(--accent)" style={{ marginBottom: 8 }} />
              <div style={{ fontWeight: 600, marginBottom: 6 }}>{tx('Logos 协同助手', 'Logos AI Assistant')}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                {tx(
                  '支持引用知识库文档，或拖入/粘贴图片、PDF、Word。知识库修改操作受写入权限审批保护。',
                  'Reference library docs or drop/paste images, PDFs & Office files. All library edits go through approval.',
                )}
              </div>
            </div>
          )}

          {messages.map((m) => {
            const msgAtts = m.role === 'user' ? extractMessageAttachments(m) : [];
            const msgRefs = m.role === 'user' ? extractMessageRefs(m) : [];
            const metrics = m.metadata?.metrics as TurnMetrics | undefined;
            const toolCount = metrics?.tool_calls_count ?? (m.tool_calls?.length || 0);
            const isInterjected = !!m.metadata?.interjected;
            return (
              <div key={m.id} className={`msg-bubble ${m.role}`}>
                <div className="msg-role">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span>{m.role === 'user' ? tx('你', 'You') : 'Logos'}</span>
                    {isInterjected && <span className="badge" style={{ padding: '1px 6px', fontSize: 10 }}>{tx('插话', 'Interject')}</span>}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                    <span>{formatChinaTime(m.created_at, { hour: '2-digit', minute: '2-digit' })}</span>
                    {m.role === 'user' && (
                      <span className="msg-user-actions">
                        <button
                          type="button"
                          className="msg-action-icon"
                          onClick={() => void handleCopyMessage(m.id, m.content)}
                          title={tx('复制提示词', 'Copy Prompt')}
                          aria-label={tx('复制提示词', 'Copy Prompt')}
                        >
                          {copiedId === m.id ? <Check size={12} /> : <Copy size={12} />}
                        </button>
                        {!m.id.startsWith('tmp_') && (
                          <button
                            type="button"
                            className="msg-action-icon is-danger"
                            disabled={recallingId === m.id}
                            onClick={() => void handleRecallMessage(m)}
                            title={tx('撤回本轮提问及回答', 'Recall this turn')}
                            aria-label={tx('撤回', 'Recall')}
                          >
                            <Undo2 size={12} />
                          </button>
                        )}
                      </span>
                    )}
                  </span>
                </div>
                {(msgAtts.length > 0 || msgRefs.length > 0) && (
                  <div className="msg-attachments">
                    {msgRefs.map((ref) => (
                      <span key={`ref-${ref.id}`} className="msg-att-chip is-ref">
                        <AtSign size={12} />
                        <span className="msg-att-name">{ref.title}</span>
                      </span>
                    ))}
                    {msgAtts.map((att, idx) => {
                      const previewUrl = att.rel_path ? api.getCloudStorageDownloadUrl('uploads', att.rel_path, false) : '';
                      const dlUrl = att.rel_path ? api.getCloudStorageDownloadUrl('uploads', att.rel_path, true) : '';
                      const sizeStr = formatAttSize(att.size_bytes);
                      if (att.is_image && previewUrl) {
                        return (
                          <button
                            key={`att-${idx}`}
                            type="button"
                            className="msg-att-img-card"
                            title={tx(`查看 ${att.filename}`, `View ${att.filename}`)}
                            onClick={() =>
                              dispatchOpenFilePreview({
                                filename: att.filename,
                                url: previewUrl,
                                scope: att.rel_path ? 'uploads' : undefined,
                                relPath: att.rel_path,
                                sizeBytes: att.size_bytes,
                                mimeType: att.mime_type,
                              })
                            }
                          >
                            <img src={previewUrl} alt={att.filename} loading="lazy" />
                            <span className="msg-att-img-caption">
                              <ImageIcon size={11} />
                              <span className="msg-att-name">{att.filename}</span>
                              {sizeStr && <span className="msg-att-size">{sizeStr}</span>}
                            </span>
                          </button>
                        );
                      }
                      return (
                        <button
                          key={`att-${idx}`}
                          type="button"
                          onClick={() => {
                            if (!previewUrl && !dlUrl) return;
                            dispatchOpenFilePreview({
                              filename: att.filename,
                              url: previewUrl || dlUrl,
                              scope: att.rel_path ? 'uploads' : undefined,
                              relPath: att.rel_path,
                              sizeBytes: att.size_bytes,
                              mimeType: att.mime_type,
                            });
                          }}
                          className="msg-att-chip"
                          title={tx('查看 {{name}}', 'View {{name}}', { name: att.filename })}
                        >
                          {att.is_image ? <ImageIcon size={13} /> : <FileText size={13} />}
                          <span className="msg-att-name">{att.filename}</span>
                          {sizeStr && <span className="msg-att-size">{sizeStr}</span>}
                          {dlUrl && (
                            <span
                              role="button"
                              tabIndex={0}
                              title={tx('下载文件', 'Download file')}
                              style={{ display: 'inline-flex', alignItems: 'center' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                void downloadUrlAsFile(dlUrl, att.filename).catch(() => {});
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  void downloadUrlAsFile(dlUrl, att.filename).catch(() => {});
                                }
                              }}
                            >
                              <Download size={11} className="msg-att-dl" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
                {renderSegments(getMessageSegments(m), false, m.id)}
                {m.role === 'assistant' && !m.id.startsWith('partial_') && (
                  <div className="msg-metrics-bar">
                    <span className="msg-metric-item">{formatCompactMetricsDate(m.created_at)}</span>
                    <span className="msg-metric-item" aria-label={tx('输入 Token', 'Input tokens')}>
                      <ArrowUp size={12} /> {formatCompactTokens(metrics?.prompt_tokens)}
                    </span>
                    <span className="msg-metric-item" aria-label={tx('输出 Token', 'Output tokens')}>
                      <ArrowDown size={12} /> {formatCompactTokens(metrics?.completion_tokens)}
                    </span>
                    {typeof metrics?.cache_hit_rate === 'number' && metrics.cache_hit_rate >= 0 && (
                      <span
                        className="msg-metric-item"
                        title={tx(
                          `提示词缓存命中：${formatCompactTokens(metrics.cached_prompt_tokens)} / ${formatCompactTokens(metrics.prompt_tokens)} tokens`,
                          `Prompt cache hit: ${formatCompactTokens(metrics.cached_prompt_tokens)} / ${formatCompactTokens(metrics.prompt_tokens)} tokens`,
                        )}
                        aria-label={tx('缓存命中率', 'Cache hit rate')}
                      >
                        <Zap size={12} /> {metrics.cache_hit_rate.toFixed(1)}%
                      </span>
                    )}
                    <span className="msg-metric-item" aria-label={tx('生成速度', 'Throughput')}>
                      <Gauge size={12} /> {(metrics?.tokens_per_sec || 0).toFixed(1)} tok/s
                    </span>
                    <span className="msg-metric-item" aria-label={tx('估算费用', 'Estimated cost')}>
                      <CircleDollarSign size={12} /> ¥{(metrics?.cost || 0).toFixed(4)}
                    </span>
                    <span className="msg-metric-item" aria-label={tx('总耗时', 'Total duration')}>
                      <Clock size={12} /> {formatCompactDuration(metrics?.duration_ms)}
                    </span>
                    <span className="msg-metric-item" aria-label={tx('工具调用次数', 'Tool calls')}>
                      <Wrench size={12} /> {toolCount}
                    </span>
                    <button
                      type="button"
                      className="msg-metric-copy"
                      onClick={() => void handleCopyMessage(m.id, m.content)}
                      title={tx('复制回复内容', 'Copy reply')}
                      aria-label={tx('复制回复内容', 'Copy reply')}
                    >
                      {copiedId === m.id ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {suspendedRun && !streaming && (
            <div className="msg-bubble" style={{ borderColor: 'var(--accent)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)', flex: 1 }}>
                {suspendedRun.error || tx('服务端正在更新维护，当前对话进度已安全挂起保存', 'Server is updating; chat progress has been safely suspended.')}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleResumeSuspended()}>
                  <Play size={12} /> {tx('继续生成', 'Resume')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  title={tx('关闭此提示', 'Dismiss')}
                  onClick={() => {
                    if (suspendedRun?.id) suspendedDismissedIdsRef.current.add(suspendedRun.id);
                    setSuspendedRun(null);
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            </div>
          )}

          {streaming && (
            <div className="msg-bubble assistant">
              <div className="msg-role">
                <span>{tx('Logos · 生成中', 'Logos · Generating')}</span>
                {streamSegments.length === 0 && (
                  <Loader2 size={13} className="logos-spin" style={{ color: 'var(--accent)' }} />
                )}
              </div>
              {renderSegments(streamSegments, true, 'live')}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
        {showScrollBottom && (
          <button
            type="button"
            className="btn btn-sm chat-scroll-bottom-btn"
            onClick={scrollChatToBottom}
            title={tx('回到最新消息底部', 'Scroll to bottom')}
          >
            <ArrowDown size={13} /> {tx('回到底部', 'Bottom')}
          </button>
        )}
      </div>

      {livePlan.length > 0 && (
        <div
          className="chat-live-plan"
          style={{
            margin: '0 10px 6px',
            padding: '7px 10px',
            borderRadius: 10,
            border: '1px solid var(--border)',
            background: 'var(--bg-elevated)',
            fontSize: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 600, fontSize: 11.5, color: 'var(--text-muted)' }}>
            <span>{tx('执行步骤', 'Execution Plan')} · {livePlan.filter((s) => s.status === 'completed').length}/{livePlan.length}</span>
            <button type="button" className="btn btn-sm btn-icon" style={{ width: 18, height: 18, padding: 0 }} onClick={() => setLivePlan([])} title={tx('收起', 'Dismiss')}>
              <X size={11} />
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px' }}>
            {livePlan.map((step, i) => (
              <span
                key={step.id || i}
                style={{
                  fontSize: 11.5,
                  color: step.status === 'completed' ? 'var(--ok, #16a34a)' : step.status === 'in_progress' ? 'var(--accent)' : 'var(--text-muted)',
                  fontWeight: step.status === 'in_progress' ? 600 : 400,
                }}
              >
                {step.status === 'completed' ? '✓' : step.status === 'in_progress' ? '●' : step.status === 'skipped' ? '−' : '○'} {step.title}
              </span>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={(e) => void sendMessage(e)} className="chat-composer">
        {(docRefs.length > 0 || shareRefs.length > 0 || attachments.length > 0) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {docRefs.map((d) => (
              <span key={d.id} className="badge">
                @{d.title}
                <X size={11} style={{ cursor: 'pointer' }} onClick={() => onRemoveDocRef(d.id)} />
              </span>
            ))}
            {shareRefs.map((sr) => (
              <span
                key={`shr_${sr.id}`}
                className="badge badge-ok"
                title={sr.kind === 'book' ? tx('共享书籍', 'Shared Book') : sr.kind === 'doc' ? tx('共享文档', 'Shared Doc') : tx('共享图像', 'Shared Diagram')}
              >
                {tx('共享', 'Shared')} · {sr.title}{sr.chapter_title ? ` / ${sr.chapter_title}` : ''}
                {onRemoveShareRef && (
                  <X size={11} style={{ cursor: 'pointer' }} onClick={() => onRemoveShareRef(sr.id)} />
                )}
              </span>
            ))}
            {attachments.map((a, idx) => (
              <span key={idx} className="badge badge-ok">
                <span
                  style={{ cursor: 'pointer', textDecoration: 'underline dotted' }}
                  title={tx('点击预览待发送附件', 'Preview attachment')}
                  onClick={() =>
                    dispatchOpenFilePreview({
                      filename: a.filename,
                      file: a.localFile,
                      scope: a.rel_path ? 'uploads' : undefined,
                      relPath: a.rel_path,
                      url: a.rel_path ? api.getCloudStorageDownloadUrl('uploads', a.rel_path, false) : undefined,
                      sizeBytes: a.size_bytes,
                    })
                  }
                >
                  {a.filename}
                </span>
                <X
                  size={11}
                  style={{ cursor: 'pointer' }}
                  onClick={() =>
                    setAttachmentsBySess((prev) => ({
                      ...prev,
                      [sessKey]: (prev[sessKey] || []).filter((_, i) => i !== idx),
                    }))
                  }
                />
              </span>
            ))}
          </div>
        )}

        {showDocPicker && (
          <div
            style={{
              maxHeight: 170,
              overflowY: 'auto',
              border: '1px solid var(--border)',
              borderRadius: 8,
              background: 'var(--bg-elevated)',
              padding: 6,
            }}
          >
            {!IS_PORTABLE_EDITION && shareCatalog.length > 0 && onAddShareRef && (
              <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${pickerTab === 'kb' ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '2px 6px', fontSize: 11.5 }}
                  onClick={() => setPickerTab('kb')}
                >
                  {tx('知识库文档', 'KB Docs')} ({docs.length})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${pickerTab === 'share' ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '2px 6px', fontSize: 11.5 }}
                  onClick={() => setPickerTab('share')}
                >
                  {tx('共享区', 'Shared')} ({shareCatalog.length})
                </button>
              </div>
            )}
            {!IS_PORTABLE_EDITION && pickerTab === 'share' && onAddShareRef ? (
              shareCatalog.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="doc-item"
                  style={{ padding: '5px 8px' }}
                  onClick={() => {
                    onAddShareRef({
                      id: item.id,
                      kind: item.kind,
                      title: item.title,
                      author_name: item.author_name,
                    });
                    setShowDocPicker(false);
                  }}
                >
                  <div style={{ fontSize: 12.5 }}>
                    [{item.kind === 'book' ? tx('书籍', 'Book') : item.kind === 'doc' ? tx('文档', 'Doc') : tx('图像', 'Diagram')}] {item.title}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{item.author_name}</div>
                </button>
              ))
            ) : (
              docs.map((d) => (
                <button
                  type="button"
                  key={d.id}
                  className="doc-item"
                  style={{ padding: '5px 8px' }}
                  onClick={() => {
                    onAddDocRef(d);
                    setShowDocPicker(false);
                  }}
                >
                  <div style={{ fontSize: 12.5 }}>{d.title}</div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{d.path}</div>
                </button>
              ))
            )}
          </div>
        )}

        {(() => {
          const slashMatch = !streaming && !slashDismissed ? /(?:^|\s)\/([^\s]*)$/.exec(input) : null;
          if (!slashMatch) return null;
          const q = slashMatch[1].toLowerCase();
          const builtinItems = [
            { id: 'builtin_search', command: 'search', name: tx('聚合搜索', 'Meta-Search'), description: tx('使用多引擎联网搜索实时资料', 'Search the web using multiple engines'), kind: 'builtin' },
            { id: 'builtin_kb', command: 'kb', name: tx('知识库检索', 'KB Search'), description: tx('搜索本地及云端知识库文档', 'Search local & cloud Knowledge Base docs'), kind: 'builtin' },
            { id: 'builtin_diagram', command: 'diagram', name: tx('科学绘图', 'Scientific Diagram'), description: tx('调用 D2/Mermaid/MathPlot/Chemistry/SFG 绘图', 'Render D2/Mermaid/MathPlot/Chemistry/SFG diagrams'), kind: 'builtin' },
            { id: 'builtin_settings', command: 'settings', name: tx('修改设置', 'Update Settings'), description: tx('向助手要求读取或更改应用设置项', 'Ask Assistant to read or change app settings'), kind: 'builtin' },
          ];
          const skillItems = installedSkills
            .filter((s) => s.enabled)
            .map((s) => ({
              id: s.id,
              command: s.command.replace(/^\/+/, ''),
              name: s.name,
              description: s.description || s.name,
              kind: 'skill',
            }));
          const allSlash = [...skillItems, ...builtinItems].filter(
            (it) =>
              !q ||
              it.command.toLowerCase().includes(q) ||
              it.name.toLowerCase().includes(q) ||
              it.description.toLowerCase().includes(q),
          );
          if (allSlash.length === 0) return null;
          const safeIdx = Math.min(slashIdx, allSlash.length - 1);
          const pickSlashItem = (cmd: string) => {
            const prefix = input.slice(0, input.length - slashMatch[1].length - 1);
            const nextText = `${prefix}/${cmd} `;
            setInput(nextText);
            setSlashIdx(0);
          };
          return (
            <div className="slash-suggest-menu" role="listbox" aria-label={tx('指令与技能提示', 'Commands & skills suggestions')}>
              {allSlash.map((it, idx) => (
                <button
                  key={it.id}
                  type="button"
                  role="option"
                  aria-selected={idx === safeIdx}
                  className={`slash-suggest-item ${idx === safeIdx ? 'is-active' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pickSlashItem(it.command);
                  }}
                >
                  <span className="slash-suggest-cmd mono">/{it.command}</span>
                  <span className="slash-suggest-name">{it.name}</span>
                  <span className="slash-suggest-desc">{it.description}</span>
                </button>
              ))}
            </div>
          );
        })()}

        <textarea
          ref={composerInputRef}
          className="textarea"
          rows={3}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setSlashDismissed(false);
            setSlashIdx(0);
          }}
          onPaste={async (e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of Array.from(items)) {
              if (item.kind === 'file') {
                const file = item.getAsFile();
                if (file) {
                  e.preventDefault();
                  await handleUploadAttachment(file);
                }
              }
            }
          }}
          onKeyDown={(e) => {
            const slashMatch = !streaming && !slashDismissed ? /(?:^|\s)\/([^\s]*)$/.exec(input) : null;
            if (slashMatch) {
              const q = slashMatch[1].toLowerCase();
              const allSlash = [
                ...installedSkills.filter((s) => s.enabled).map((s) => ({
                  command: s.command.replace(/^\/+/, ''),
                  name: s.name,
                  description: s.description || s.name,
                })),
                { command: 'search', name: tx('聚合搜索', 'Meta-Search'), description: tx('使用多引擎联网搜索实时资料', 'Search the web using multiple engines') },
                { command: 'kb', name: tx('知识库检索', 'KB Search'), description: tx('搜索本地及云端知识库文档', 'Search local & cloud Knowledge Base docs') },
                { command: 'diagram', name: tx('科学绘图', 'Scientific Diagram'), description: tx('调用 D2/Mermaid/MathPlot/Chemistry/SFG 绘图', 'Render D2/Mermaid/MathPlot/Chemistry/SFG diagrams') },
                { command: 'settings', name: tx('修改设置', 'Update Settings'), description: tx('向助手要求读取或更改应用设置项', 'Ask Assistant to read or change app settings') },
              ].filter(
                (it) =>
                  !q ||
                  it.command.toLowerCase().includes(q) ||
                  it.name.toLowerCase().includes(q) ||
                  it.description.toLowerCase().includes(q),
              );
              if (allSlash.length > 0) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSlashIdx((idx) => (idx + 1) % allSlash.length);
                  return;
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSlashIdx((idx) => (idx - 1 + allSlash.length) % allSlash.length);
                  return;
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setSlashDismissed(true);
                  return;
                }
                if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) {
                  e.preventDefault();
                  const chosen = allSlash[Math.min(slashIdx, allSlash.length - 1)];
                  const prefix = input.slice(0, input.length - slashMatch[1].length - 1);
                  setInput(`${prefix}/${chosen.command === 'settings' ? `settings ${tx('请帮我', 'Please help me ')}` : `${chosen.command} `}`);
                  setSlashDismissed(true);
                  return;
                }
              }
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (streaming) {
                if (input.trim()) void handleInterject();
              } else {
                void sendMessage();
              }
            }
          }}
          placeholder={streaming ? t('chat.interjectPlaceholder') : t('chat.placeholder')}
        />

        {(!uiVis || uiVis.assistant_model_picker) && (
          <div className="chat-composer-model-row">
            <ModelRoutePicker
              compact
              ownerKey={ownerKey}
              featureKey="assistant"
              value={modelRoute}
              onChange={setModelRoute}
            />
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm icon-tip-btn"
              data-tip={tx('引用', 'Cite')}
              data-tip-pos="top"
              data-tip-align="left"
              aria-label={tx('引用', 'Cite')}
              onClick={() => setShowDocPicker((s) => !s)}
            >
              <AtSign size={14} />
            </button>
            <label
              className="btn btn-sm icon-tip-btn"
              style={{ cursor: 'pointer' }}
              data-tip={tx('附件', 'Attach')}
              data-tip-pos="top"
              data-tip-align="left"
              aria-label={tx('附件', 'Attach')}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  (e.currentTarget.querySelector('input[type="file"]') as HTMLInputElement | null)?.click();
                }
              }}
            >
              <FileUp size={14} />
              <input
                type="file"
                hidden
                multiple
                accept=".png,.jpg,.jpeg,.webp,.bmp,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  files.forEach((f) => void handleUploadAttachment(f));
                  e.target.value = '';
                }}
              />
            </label>
            <VoiceInputButton
              ownerKey={ownerKey}
              disabled={interjecting}
              onTranscript={(text) => {
                setInput((prev) => appendTranscriptText(prev, text));
                setSlashDismissed(false);
                window.setTimeout(() => composerInputRef.current?.focus({ preventScroll: false }), 25);
              }}
            />
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {streaming ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!input.trim() || interjecting}
                  onClick={() => void handleInterject()}
                  title={tx('向当前运行中的对话实时插话', 'Send live follow-up')}
                >
                  <CornerDownLeft size={12} /> {interjecting ? tx('发送中', 'Sending') : tx('插话', 'Interject')}
                </button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleAbort()}>
                  <Square size={12} /> {tx('中断', 'Stop')}
                </button>
              </>
            ) : (
              <button className="btn btn-primary btn-sm" type="submit" disabled={!input.trim() && attachments.length === 0}>
                <Send size={13} /> {tx('发送', 'Send')}
              </button>
            )}
          </div>
        </div>
      </form>

      {showInfoModal && (
        <div className="modal-backdrop">
          <div className="modal-card session-stats-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Info size={17} color="var(--accent)" />
                <span className="modal-title">{tx('对话统计与会话管理', 'Chat Stats & Sessions')}</span>
              </div>
              <button type="button" className="btn btn-icon" onClick={() => setShowInfoModal(false)} aria-label={tx('关闭', 'Close')}>
                <X size={16} />
              </button>
            </div>

            {statsOverview && (
              <div className="session-stats-overview">
                <div className="session-stat-box">
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tx('会话 / 轮次', 'Sessions / Turns')}</span>
                  <span className="session-stat-val">{statsOverview.total_sessions} / {statsOverview.turn_count}</span>
                </div>
                <div className="session-stat-box">
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tx('输入 / 输出 Token', 'Input / Output Tokens')}</span>
                  <span className="session-stat-val">
                    {formatCompactTokens(statsOverview.prompt_tokens)} / {formatCompactTokens(statsOverview.completion_tokens)}
                  </span>
                </div>
                <div className="session-stat-box">
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tx('均速', 'Avg Speed')}</span>
                  <span className="session-stat-val">{(statsOverview.avg_tokens_per_sec || 0).toFixed(1)} tok/s</span>
                </div>
                <div className="session-stat-box">
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tx('累计费用', 'Total Cost')}</span>
                  <span className="session-stat-val">¥{(statsOverview.total_cost || 0).toFixed(4)}</span>
                </div>
                <div className="session-stat-box">
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tx('总耗时 / 工具数', 'Total Time / Tools')}</span>
                  <span className="session-stat-val">
                    {formatCompactDuration(statsOverview.total_duration_ms)} / {statsOverview.tool_calls_count}
                  </span>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              <button
                type="button"
                className={`btn btn-sm ${statsTab === 'active' ? 'btn-primary' : ''}`}
                onClick={() => setStatsTab('active')}
              >
                {tx('进行中', 'Active')} ({statsSessions.filter((x) => !x.archived).length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${statsTab === 'archived' ? 'btn-primary' : ''}`}
                onClick={() => setStatsTab('archived')}
              >
                {tx('已归档', 'Archived')} ({statsSessions.filter((x) => x.archived).length})
              </button>
            </div>

            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {statsLoading ? (
                <div style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                  <Loader2 size={18} className="logos-spin" />
                </div>
              ) : (
                statsSessions
                  .filter((x) => (statsTab === 'archived' ? !!x.archived : !x.archived))
                  .map((s) => (
                    <div
                      key={s.id}
                      className={`session-stat-row ${activeSession?.id === s.id ? 'is-active' : ''}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        {modalRenameId === s.id ? (
                          <div style={{ display: 'flex', gap: 6, flex: 1 }}>
                            <input
                              className="input"
                              style={{ padding: '3px 7px', fontSize: 12.5 }}
                              value={modalRenameVal}
                              onChange={(e) => setModalRenameVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleRenameInModal(s);
                                if (e.key === 'Escape') setModalRenameId('');
                              }}
                              autoFocus
                            />
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleRenameInModal(s)}>
                              <Check size={12} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!s.archived) {
                                void selectSession(s);
                                setShowInfoModal(false);
                              }
                            }}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--text)',
                              fontWeight: 600,
                              fontSize: 13,
                              textAlign: 'left',
                              cursor: s.archived ? 'default' : 'pointer',
                              flex: 1,
                              minWidth: 0,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              padding: 0,
                            }}
                          >
                            {s.title}
                          </button>
                        )}
                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title={tx('重命名', 'Rename')}
                            onClick={() => {
                              setModalRenameId(s.id);
                              setModalRenameVal(s.title);
                            }}
                          >
                            <Edit3 size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title={s.archived ? tx('取消归档', 'Unarchive') : tx('归档对话', 'Archive Chat')}
                            onClick={() => void handleArchiveInModal(s, !s.archived)}
                          >
                            {s.archived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title={tx('删除对话', 'Delete Chat')}
                            onClick={() => void handleDeleteInModal(s)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                      <div className="msg-metrics-bar" style={{ marginTop: 0, paddingTop: 4 }}>
                        <span className="msg-metric-item">{formatCompactMetricsDate(s.updated_at)}</span>
                        <span className="msg-metric-item"><ArrowUp size={11} /> {formatCompactTokens(s.prompt_tokens)}</span>
                        <span className="msg-metric-item"><ArrowDown size={11} /> {formatCompactTokens(s.completion_tokens)}</span>
                        <span className="msg-metric-item"><Gauge size={11} /> {(s.avg_tokens_per_sec || 0).toFixed(1)} tok/s</span>
                        <span className="msg-metric-item"><CircleDollarSign size={11} /> ¥{(s.total_cost || 0).toFixed(4)}</span>
                        <span className="msg-metric-item"><Clock size={11} /> {formatCompactDuration(s.total_duration_ms)}</span>
                        <span className="msg-metric-item"><Wrench size={11} /> {s.tool_calls_count}</span>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      <PasswordModal
        open={!!activePasswordPrompt}
        mode={
          activePasswordPrompt?.mode === 'set_password'
            ? 'set'
            : activePasswordPrompt?.mode === 'remove_password'
            ? 'remove'
            : 'unlock'
        }
        targetType={activePasswordPrompt?.target_type || 'doc'}
        targetId={activePasswordPrompt?.target_id || ''}
        scope={activePasswordPrompt?.scope || ''}
        relPath={activePasswordPrompt?.rel_path || ''}
        title={activePasswordPrompt?.title || activePasswordPrompt?.rel_path || ''}
        storage={activePasswordPrompt?.storage || 'cloud'}
        description={
          activePasswordPrompt?.mode === 'unlock'
            ? tx('Logos 助手需要访问该受保护条目；验证密码直接提交安全后端，明文密码不会发送给 AI 模型（1 小时内免密）。', 'Logos Assistant needs access to this locked item. Your password is verified locally/backend and never sent to AI (cached for 1 hour).')
            : activePasswordPrompt?.mode === 'set_password'
            ? tx('请设置访问密码，明文密码直接保存至安全存储，不会暴露给 AI 对话上下文。', 'Set a lock password. Plaintext is stored securely and never exposed to AI chat context.')
            : tx('请输入当前密码以确认移除访问密码，明文密码仅提交安全后端校验。', 'Enter current password to remove lock protection. Plaintext is only verified by secure backend.')
        }
        onClose={() => setActivePasswordPrompt(null)}
        onSuccess={async (res) => {
          if (activePasswordPrompt) {
            await completePasswordPrompt(activePasswordPrompt, res.doc || null);
          }
        }}
      />
    </div>
  );
};
