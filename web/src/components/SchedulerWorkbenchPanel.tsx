import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  History,
  Play,
  Plus,
  Power,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { api, getAuthToken, loadModelLibraryPrefs, resolveLLMForFeature } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import {
  Book,
  ChatSession,
  CloudUser,
  DocSummary,
  ModelLibraryProfile,
  SchedulerActionType,
  SchedulerEventType,
  SchedulerLogEntry,
  SchedulerRingtone,
  SchedulerScheduleMode,
  SchedulerTask,
  SchedulerTriggerType,
} from '../types';
import { RINGTONE_META, playRingtone, unlockRingtoneAudio } from '../utils/ringtone';
import {
  appendLocalSchedulerLog,
  clearSchedulerStoppedFlag,
  computeLocalNextRunAt,
  isSchedulerStoppedByUser,
  loadLocalSchedulerLogs,
  loadLocalSchedulerTasks,
  removeLocalSchedulerTask,
  syncTasksToNativeHost,
  triggerCompleteProgramExit,
  upsertLocalSchedulerTask,
  validateCronExpr,
} from '../utils/schedulerLocal';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import { browserLocalStore } from '../services/localStore';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';

interface Props {
  ownerKey?: string;
  cloudUser?: CloudUser | null;
  docs: DocSummary[];
  books: Book[];
  allowArchivedTools?: boolean;
  plannerInstalled?: boolean;
  onOpenKBDoc?: (docId: string, bookId?: string, storage?: 'cloud' | 'local') => void;
  onSendToAssistant?: (prompt: string) => void;
  prefill?: Record<string, any>;
}

const WEEKDAY_LABELS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const WEEKDAY_LABELS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const EVENT_LABELS: Array<{ id: SchedulerEventType; zh: string; en: string }> = [
  { id: 'assistant_done', zh: 'Logos AI 助手完成工作时', en: 'When Logos Assistant Finishes' },
  { id: 'doc_convert_done', zh: '文档转换任务完成时', en: 'When Document Conversion Completes' },
  { id: 'diagram_render_done', zh: '科学绘图渲染完成时', en: 'When Diagram Render Completes' },
  { id: 'planner_due', zh: '计划表关联项目到期时', en: 'When Linked Plan Item Is Due' },
];

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Shanghai', label: 'Asia/Shanghai (UTC+8)' },
  { value: 'UTC', label: 'UTC (GMT+0)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (UTC+9)' },
  { value: 'America/New_York', label: 'America/New_York' },
  { value: 'Europe/London', label: 'Europe/London' },
];

const DEFAULT_DRAFT = (): Partial<SchedulerTask> => ({
  title: '',
  description: '',
  enabled: true,
  trigger_type: 'time',
  schedule_mode: 'daily',
  cron_expr: '0 9 * * *',
  run_at: '',
  time_of_day: '09:00',
  weekdays: [1, 2, 3, 4, 5],
  interval_minutes: 60,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai',
  event_type: 'assistant_done',
  event_filter: '',
  action_type: 'notify_only',
  action_config: {
    session_mode: 'new',
    session_id: '',
    prompt: '',
    model_profile_id: '',
    doc_target: '',
    doc_operation: 'summarize',
    save_back: true,
  },
  notify_enabled: true,
  notify_title: '',
  notify_body: '',
  sound_enabled: true,
  ringtone: 'chime',
});

function formatLocalTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SchedulerWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  cloudUser,
  docs,
  books,
  allowArchivedTools = false,
  onOpenKBDoc,
  onSendToAssistant,
}) => {
  const { lang } = useI18n();
  const tx = useCallback((zh: string, en: string) => (lang === 'zh-CN' ? zh : en), [lang]);
  const dialog = useDialog();

  const useCloud = !IS_PORTABLE_EDITION && Boolean(cloudUser?.id);
  const [subTab, setSubTab] = useState<'tasks' | 'logs'>('tasks');
  const [tasks, setTasks] = useState<SchedulerTask[]>([]);
  const [logs, setLogs] = useState<SchedulerLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [runningTaskId, setRunningTaskId] = useState<string>('');
  const [logFilterTaskId, setLogFilterTaskId] = useState<string>('');
  const [stoppedByUser, setStoppedByUser] = useState<boolean>(() => isSchedulerStoppedByUser());

  const [editingTask, setEditingTask] = useState<Partial<SchedulerTask> | null>(null);
  const [saving, setSaving] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [modelProfiles, setModelProfiles] = useState<ModelLibraryProfile[]>([]);
  const [expandedLogId, setExpandedLogId] = useState<string>('');

  const isAndroid = typeof window !== 'undefined' && Boolean(window.LogosAndroidBridge?.syncSchedulerTasks);
  const isDesktop = typeof window !== 'undefined' && Boolean(window.go?.main?.App?.SyncDesktopSchedulerTasks);

  const visibleDocs = useMemo(
    () =>
      docs.filter((d) => {
        if (!allowArchivedTools && isDocEffectivelyArchived(d, books)) return false;
        return true;
      }),
    [allowArchivedTools, books, docs],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      let nextTasks: SchedulerTask[] = [];
      let nextLogs: SchedulerLogEntry[] = [];
      if (useCloud) {
        const [tRes, lRes] = await Promise.all([
          api.listSchedulerTasks(),
          api.listSchedulerLogs(logFilterTaskId, 100),
        ]);
        nextTasks = tRes;
        nextLogs = lRes;
      } else {
        nextTasks = loadLocalSchedulerTasks(ownerKey);
        const allLocalLogs = loadLocalSchedulerLogs(ownerKey);
        nextLogs = logFilterTaskId ? allLocalLogs.filter((x) => x.task_id === logFilterTaskId) : allLocalLogs;
      }

      // Merge any background native logs reported by Desktop daemon or Android receiver
      const nativeLogStrs: string[] = [];
      try {
        if (window.go?.main?.App?.GetDesktopSchedulerLogs) {
          const raw = await window.go.main.App.GetDesktopSchedulerLogs();
          if (raw) nativeLogStrs.push(raw);
        }
        if (window.LogosAndroidBridge?.getAndroidSchedulerLogs) {
          const raw = window.LogosAndroidBridge.getAndroidSchedulerLogs();
          if (raw) nativeLogStrs.push(raw);
        }
      } catch {}
      const extraNativeLogs: SchedulerLogEntry[] = [];
      for (const s of nativeLogStrs) {
        try {
          const arr = JSON.parse(s);
          if (Array.isArray(arr)) {
            for (const row of arr) {
              if (!row?.id) continue;
              if (logFilterTaskId && row.task_id !== logFilterTaskId) continue;
              if (!nextLogs.some((x) => x.id === row.id || (row.occurrence_key && x.occurrence_key === row.occurrence_key))) {
                extraNativeLogs.push(row);
              }
            }
          }
        } catch {}
      }
      const mergedLogs = [...extraNativeLogs, ...nextLogs].sort((a, b) =>
        String(b.triggered_at || '').localeCompare(String(a.triggered_at || '')),
      );
      setTasks(nextTasks);
      setLogs(mergedLogs.slice(0, 150));
      syncTasksToNativeHost(nextTasks, useCloud ? getAuthToken() : '', stoppedByUser);
    } catch (e: any) {
      dialog.toast(e?.message || tx('读取定时任务失败', 'Failed to load scheduler'), 'error');
    } finally {
      setLoading(false);
    }
  }, [dialog, logFilterTaskId, ownerKey, stoppedByUser, tx, useCloud]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const onCmd = () => {
      void loadData();
    };
    window.addEventListener('logos-scheduler-command', onCmd as EventListener);
    return () => window.removeEventListener('logos-scheduler-command', onCmd as EventListener);
  }, [loadData]);

  const loadAuxLists = useCallback(async () => {
    try {
      setModelProfiles(loadModelLibraryPrefs());
    } catch {}
    if (useCloud) {
      try {
        const sList = await api.listSessions();
        setSessions(sList || []);
      } catch {}
    }
  }, [useCloud]);

  const openEditor = (existing?: SchedulerTask) => {
    unlockRingtoneAudio();
    void loadAuxLists();
    if (existing) {
      setEditingTask({
        ...existing,
        action_config: {
          session_mode: 'new',
          doc_operation: 'summarize',
          save_back: true,
          ...(existing.action_config || {}),
        },
      });
    } else {
      const def = DEFAULT_DRAFT();
      if (visibleDocs[0]?.id) {
        def.action_config = { ...(def.action_config || {}), doc_target: visibleDocs[0].id };
      }
      setEditingTask(def);
    }
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask) return;
    if (!String(editingTask.title || '').trim()) {
      dialog.toast(tx('请填写任务名称', 'Task title is required'), 'warn');
      return;
    }
    if (editingTask.trigger_type === 'time' && editingTask.schedule_mode === 'cron') {
      const res = validateCronExpr(editingTask.cron_expr || '');
      if (!res.valid) {
        dialog.toast(tx(`Cron 表达式无效: ${res.error}`, `Invalid Cron: ${res.error}`), 'error');
        return;
      }
    }
    if (editingTask.action_type === 'process_doc' && !editingTask.action_config?.doc_target) {
      dialog.toast(tx('请选择需要处理的知识库文档', 'Please pick a target KB document'), 'warn');
      return;
    }

    setSaving(true);
    try {
      clearSchedulerStoppedFlag();
      setStoppedByUser(false);
      if (useCloud) {
        await api.saveSchedulerTask(editingTask);
      } else {
        upsertLocalSchedulerTask(ownerKey, editingTask);
      }
      dialog.toast(tx('定时任务已保存', 'Scheduled task saved'), 'success');
      setEditingTask(null);
      await loadData();
    } catch (err: any) {
      dialog.toast(err?.message || tx('保存失败', 'Failed to save'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (t: SchedulerTask) => {
    try {
      clearSchedulerStoppedFlag();
      setStoppedByUser(false);
      if (useCloud) {
        await api.toggleSchedulerTask(t.id, !t.enabled);
      } else {
        upsertLocalSchedulerTask(ownerKey, { ...t, enabled: !t.enabled });
      }
      await loadData();
    } catch (err: any) {
      dialog.toast(err?.message || tx('切换状态失败', 'Failed to toggle task'), 'error');
    }
  };

  const handleDelete = async (t: SchedulerTask) => {
    const ok = await dialog.confirm({
      title: tx('删除定时任务', 'Delete Scheduled Task'),
      message: tx(`确定删除「${t.title}」吗？相关执行记录仍将保留用于追溯。`, `Delete "${t.title}"?`),
      danger: true,
    });
    if (!ok) return;
    try {
      if (useCloud) {
        await api.deleteSchedulerTask(t.id);
      } else {
        removeLocalSchedulerTask(ownerKey, t.id);
      }
      dialog.toast(tx('已删除任务', 'Task deleted'), 'success');
      await loadData();
    } catch (err: any) {
      dialog.toast(err?.message || tx('删除失败', 'Failed to delete'), 'error');
    }
  };

  const executeLocalTask = useCallback(
    async (t: SchedulerTask, triggerSource: string) => {
      const start = Date.now();
      const now = new Date().toISOString();
      let summary = t.notify_title || t.title;
      let output = t.notify_body || t.description || '';
      let errorText = '';
      let status: 'success' | 'failed' = 'success';

      try {
        if (t.action_type === 'run_assistant') {
          const prompt = t.action_config?.prompt?.trim() || `请执行定时任务「${t.title}」`;
          onSendToAssistant?.(prompt);
          summary = tx(`已投递指令至 AI 助手：${prompt.slice(0, 60)}`, `Dispatched to AI Assistant: ${prompt.slice(0, 60)}`);
        } else if (t.action_type === 'process_doc') {
          const targetId = t.action_config?.doc_target || '';
          const doc = await browserLocalStore.getDoc(targetId);
          if (!doc) throw new Error(tx('未找到目标本地文档', 'Local document not found'));
          const llm = resolveLLMForFeature('assistant', t.action_config?.model_profile_id ? { profile_id: t.action_config.model_profile_id } : undefined);
          if (!llm?.api_key || !llm?.base_url) {
            throw new Error(tx('尚未配置本地模型 API 密钥', 'No AI API key configured'));
          }
          const op = t.action_config?.doc_operation || 'summarize';
          const sysPrompt =
            op === 'translate'
              ? '请高质量翻译以下 Markdown 文档并保留结构与数学/图表块，直接输出译文。'
              : op === 'polish'
              ? '请润色以下 Markdown 文档逻辑与表达并直接输出全文。'
              : op === 'custom'
              ? '请按要求处理下列 Markdown 文档并输出最终内容。'
              : '请提炼下列 Markdown 文档的核心要点与待办清单，输出精炼摘要。';
          const userContent = (t.action_config?.prompt ? `附加指令：${t.action_config.prompt}\n\n` : '') + doc.content;
          const resp = await fetch(`${llm.base_url.replace(/\/+$/, '')}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${llm.api_key}`,
            },
            body: JSON.stringify({
              model: llm.model,
              messages: [
                { role: 'system', content: sysPrompt },
                { role: 'user', content: userContent },
              ],
              stream: false,
            }),
          });
          if (!resp.ok) throw new Error(`LLM HTTP ${resp.status}`);
          const data = await resp.json();
          const generated = String(data?.choices?.[0]?.message?.content || '').trim();
          if (!generated) throw new Error('模型未返回有效内容');
          output = generated;
          if (t.action_config?.save_back !== false) {
            const updatedContent =
              op === 'summarize'
                ? `${doc.content.trimEnd()}\n\n---\n\n> **定时任务 AI 摘要（${new Date().toLocaleString()} · ${t.title}）**\n\n${generated}\n`
                : generated;
            await browserLocalStore.updateDoc(doc.id, {
              content: updatedContent,
              title: doc.title,
              summary: `定时任务处理(${op}): ${t.title}`,
            });
          }
          summary = tx(`已处理文档《${doc.title}》(${op})`, `Processed doc "${doc.title}" (${op})`);
        }
      } catch (err: any) {
        status = 'failed';
        errorText = err?.message || String(err);
        summary = tx(`执行失败：${t.title}`, `Failed: ${t.title}`);
      }

      const logEntry: SchedulerLogEntry = {
        id: `slog_${Date.now().toString(36)}`,
        task_id: t.id,
        task_title: t.title,
        trigger_source: triggerSource,
        status,
        summary,
        output_text: output,
        error_text: errorText,
        duration_ms: Date.now() - start,
        executed_by: 'local_web',
        triggered_at: now,
        finished_at: new Date().toISOString(),
      };
      appendLocalSchedulerLog(ownerKey, logEntry);
      upsertLocalSchedulerTask(ownerKey, {
        ...t,
        last_run_at: now,
        last_status: status,
        run_count: (t.run_count || 0) + 1,
        next_run_at: t.schedule_mode === 'once' ? '' : computeLocalNextRunAt({ ...t, enabled: t.enabled }),
        enabled: t.schedule_mode === 'once' && triggerSource !== 'manual' ? false : t.enabled,
      });

      if (t.notify_enabled) {
        if (t.sound_enabled && t.ringtone !== 'silent') {
          playRingtone(t.ringtone);
        }
        const nTitle = t.notify_title || t.title;
        const nBody = errorText || summary || output;
        dialog.toast(`${nTitle}: ${nBody}`, status === 'failed' ? 'error' : 'info');
        try {
          if (window.go?.main?.App?.TestDesktopAlert) {
            void window.go.main.App.TestDesktopAlert(nTitle, nBody, t.sound_enabled ? t.ringtone : 'silent');
          } else if (window.LogosAndroidBridge?.testAndroidRingtone) {
            window.LogosAndroidBridge.testAndroidRingtone(t.sound_enabled ? t.ringtone : 'silent', nTitle, nBody);
          }
        } catch {}
      }
      return logEntry;
    },
    [dialog, onSendToAssistant, ownerKey, tx],
  );

  const handleRunNow = async (t: SchedulerTask) => {
    unlockRingtoneAudio();
    setRunningTaskId(t.id);
    try {
      if (useCloud) {
        const entry = await api.runSchedulerTask(t.id);
        if (t.notify_enabled && t.sound_enabled && t.ringtone !== 'silent') {
          playRingtone(t.ringtone);
        }
        dialog.toast(
          entry?.status === 'failed'
            ? tx(`任务执行异常：${entry.error_text || entry.summary}`, `Task failed: ${entry.error_text}`)
            : tx(`已立即触发：${t.title}`, `Executed: ${t.title}`),
          entry?.status === 'failed' ? 'error' : 'success',
        );
      } else {
        await executeLocalTask(t, 'manual');
      }
      await loadData();
    } catch (err: any) {
      dialog.toast(err?.message || tx('立即运行失败', 'Failed to run task'), 'error');
    } finally {
      setRunningTaskId('');
    }
  };

  const handleCompleteExitProgram = async () => {
    const ok = await dialog.confirm({
      title: tx('完全退出程序与后台守护', 'Completely Exit Program & Background Scheduler'),
      message: tx(
        '平常关闭桌面窗口/托盘图标或划掉移动端后台时，定时任务仍会持续在后台运行。\n\n点击确定「完全退出程序」后，将彻底停止所有后台定时守护进程并退出应用，直到您下次手动打开 Logos 为止。确认继续吗？',
        'Closing the window/tray or swiping away the mobile card keeps scheduled tasks running in the background. Completely exiting terminates the background daemon and closes the app until next launch. Continue?',
      ),
      danger: true,
    });
    if (!ok) return;
    setStoppedByUser(true);
    dialog.toast(tx('正在停止后台定时守护并退出程序…', 'Stopping background daemon and exiting…'), 'info');
    await triggerCompleteProgramExit();
  };

  const renderTriggerBadge = (t: SchedulerTask) => {
    if (t.trigger_type === 'event') {
      const ev = EVENT_LABELS.find((x) => x.id === t.event_type);
      return ev ? tx(ev.zh, ev.en) : t.event_type;
    }
    const map: Record<string, string> = {
      once: tx(`单次 (${formatLocalTime(t.run_at)})`, `Once (${formatLocalTime(t.run_at)})`),
      daily: tx(`每天 ${t.time_of_day}`, `Daily ${t.time_of_day}`),
      weekdays: tx(`工作日 ${t.time_of_day}`, `Weekdays ${t.time_of_day}`),
      weekly: tx(`每周 ${t.time_of_day}`, `Weekly ${t.time_of_day}`),
      monthly: tx(`每月 ${t.weekdays?.[0] || 1} 日 ${t.time_of_day}`, `Monthly ${t.weekdays?.[0] || 1} ${t.time_of_day}`),
      interval: tx(`每 ${t.interval_minutes} 分钟`, `Every ${t.interval_minutes}m`),
      cron: `Cron: ${t.cron_expr}`,
    };
    return map[t.schedule_mode] || t.schedule_mode;
  };

  const renderActionLabel = (a: SchedulerActionType) => {
    if (a === 'run_assistant') return tx('自动运行 AI 助手', 'Run AI Assistant');
    if (a === 'process_doc') return tx('自动处理文档', 'Process Document');
    return tx('消息弹出与响铃', 'Alert & Ringtone');
  };

  const ringtoneLabel = (id: string) => {
    const f = RINGTONE_META.find((x) => x.id === id);
    return f ? tx(f.zh, f.en) : id;
  };

  const sessionOptions = useMemo(
    () => [
      { value: '', label: tx('请选择历史对话…', 'Select a session…') },
      ...sessions.slice(0, 60).map((s) => ({
        value: s.id,
        label: s.title || s.id,
      })),
    ],
    [sessions, tx],
  );

  const docOptions = useMemo(
    () => [
      { value: '', label: tx('请选择知识库文档…', 'Select a document…') },
      ...visibleDocs.slice(0, 120).map((d) => ({
        value: d.id,
        label: `${d.title}${d.path ? ` (${d.path})` : ''}`,
      })),
    ],
    [tx, visibleDocs],
  );

  const modelOptions = useMemo(
    () => [
      { value: '', label: tx('使用当前默认模型配置', 'Use default model config') },
      ...modelProfiles.map((m) => ({
        value: m.id,
        label: `${m.name} (${m.model})`,
      })),
    ],
    [modelProfiles, tx],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 24 }}>
      {/* Top Status & Control Header */}
      <div
        className="msg-bubble"
        style={{
          alignSelf: 'stretch',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className={`badge ${stoppedByUser ? '' : 'badge-ok'}`}>
              {stoppedByUser
                ? tx('已完全停止', 'Stopped')
                : useCloud
                ? tx('云端 + 本地双端守护中', 'Cloud + Device Guarded')
                : tx('本地定时引擎守护中', 'Local Guarded')}
            </span>
            <span className="badge">{tx(`${tasks.filter((x) => x.enabled).length}/${tasks.length} 启用`, `${tasks.filter((x) => x.enabled).length}/${tasks.length} Active`)}</span>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => void loadData()} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'spin' : ''} /> {tx('刷新', 'Refresh')}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openEditor()}>
              <Plus size={14} /> {tx('新建定时任务', 'New Task')}
            </button>
            {(isDesktop || isAndroid) && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ color: '#dc2626', borderColor: 'rgba(220,38,38,0.35)' }}
                onClick={() => void handleCompleteExitProgram()}
                title={tx('停止所有后台定时任务守护并彻底退出程序', 'Stop background scheduler daemon and completely exit')}
              >
                <Power size={13} /> {tx('完全退出程序', 'Exit Completely')}
              </button>
            )}
          </div>
        </div>

        {/* Sub-tabs + Native Persistence Hints */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm ${subTab === 'tasks' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('tasks')}
            >
              <Clock size={13} /> {tx('任务列表', 'Tasks')} ({tasks.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${subTab === 'logs' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('logs')}
            >
              <History size={13} /> {tx('执行日志', 'Execution Logs')} ({logs.length})
            </button>
          </div>

          {isAndroid && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => window.LogosAndroidBridge?.requestBatteryOptimizationExemption?.()}
            >
              <ShieldAlert size={13} /> {tx('允许 Android 后台保活与精确闹钟', 'Allow Background & Exact Alarm')}
            </button>
          )}
        </div>
      </div>

      {/* Tasks Tab */}
      {subTab === 'tasks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {tasks.length === 0 ? (
            <div
              className="msg-bubble"
              style={{ alignSelf: 'stretch', textAlign: 'center', padding: '28px 16px', color: 'var(--text-muted)' }}
            >
              <AlarmClock size={28} style={{ opacity: 0.45, marginBottom: 8 }} />
              <div style={{ fontSize: 13, marginBottom: 10 }}>
                {tx('暂无定时任务。支持按时间周期或“助手完成/文档转换/科学绘图”事件自动触发工作与响铃提醒。', 'No scheduled tasks yet. Create time or event triggers with alerts, ringtones, assistant prompts or doc tasks.')}
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openEditor()}>
                <Plus size={14} /> {tx('创建第一个定时任务', 'Create First Task')}
              </button>
            </div>
          ) : (
            tasks.map((t) => (
              <div
                key={t.id}
                className="msg-bubble"
                style={{
                  alignSelf: 'stretch',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  opacity: t.enabled ? 1 : 0.72,
                  borderLeft: `3px solid ${t.enabled ? 'var(--accent)' : 'var(--border)'}`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14 }}>{t.title}</strong>
                      <span className="badge">{renderTriggerBadge(t)}</span>
                      <span className="badge">{renderActionLabel(t.action_type)}</span>
                      {t.notify_enabled && (
                        <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          {t.sound_enabled && t.ringtone !== 'silent' ? <Volume2 size={11} /> : <Bell size={11} />}
                          {t.sound_enabled && t.ringtone !== 'silent' ? ringtoneLabel(t.ringtone) : tx('静音弹窗', 'Popup')}
                        </span>
                      )}
                      {t.linked_plan_doc_id && onOpenKBDoc && (
                        <button
                          type="button"
                          className="badge"
                          style={{ cursor: 'pointer', border: '1px solid var(--border)' }}
                          onClick={() => onOpenKBDoc(t.linked_plan_doc_id!)}
                        >
                          <FileText size={11} /> {tx('关联计划表', 'Linked Plan')}
                        </button>
                      )}
                    </div>
                    {t.description && (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t.description}</div>
                    )}
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                      {t.trigger_type === 'time' && (
                        <span>{tx('下次触发：', 'Next: ')}{formatLocalTime(t.next_run_at)}</span>
                      )}
                      {t.last_run_at && (
                        <span>
                          {tx('上次运行：', 'Last: ')}{formatLocalTime(t.last_run_at)} ({t.last_status || 'ok'})
                        </span>
                      )}
                      <span>{tx('累计执行：', 'Runs: ')}{t.run_count || 0}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void handleToggle(t)}
                      title={t.enabled ? tx('点击暂停', 'Pause') : tx('点击启用', 'Enable')}
                    >
                      {t.enabled ? <Bell size={13} color="var(--accent)" /> : <BellOff size={13} />}
                      {t.enabled ? tx('启用中', 'On') : tx('已暂停', 'Off')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void handleRunNow(t)}
                      disabled={runningTaskId === t.id}
                      title={tx('立即运行一次并测试提醒/工作', 'Run once now')}
                    >
                      <Play size={13} /> {runningTaskId === t.id ? tx('运行中…', 'Running…') : tx('立即测试', 'Run Now')}
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => openEditor(t)}>
                      <Edit3 size={13} /> {tx('编辑', 'Edit')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ color: '#dc2626' }}
                      onClick={() => void handleDelete(t)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Logs Tab */}
      {subTab === 'logs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ minWidth: 220 }}>
              <CustomSelect
                className="select"
                value={logFilterTaskId}
                onValueChange={setLogFilterTaskId}
                options={[
                  { value: '', label: tx('全部任务执行记录', 'All task logs') },
                  ...tasks.map((t) => ({ value: t.id, label: t.title })),
                ]}
              />
            </div>
          </div>

          {logs.length === 0 ? (
            <div className="msg-bubble" style={{ alignSelf: 'stretch', textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
              {tx('暂无执行记录日志', 'No execution logs yet')}
            </div>
          ) : (
            logs.map((l) => {
              const isExpanded = expandedLogId === l.id;
              return (
                <div
                  key={l.id}
                  className="msg-bubble"
                  style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 6, cursor: 'pointer' }}
                  onClick={() => setExpandedLogId(isExpanded ? '' : l.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <CheckCircle2
                        size={14}
                        color={l.status === 'failed' ? '#dc2626' : l.status === 'running' ? '#2563eb' : '#16a34a'}
                      />
                      <strong style={{ fontSize: 13 }}>{l.task_title || l.task_id}</strong>
                      <span className="badge">{l.trigger_source}</span>
                      <span className="badge">{l.executed_by}</span>
                      {l.duration_ms > 0 && <span className="badge">{l.duration_ms}ms</span>}
                    </div>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{formatLocalTime(l.triggered_at)}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: l.status === 'failed' ? '#dc2626' : 'var(--text-main)' }}>
                    {l.summary || l.error_text || '—'}
                  </div>
                  {isExpanded && (l.output_text || l.error_text) && (
                    <pre
                      style={{
                        margin: '4px 0 0',
                        padding: 10,
                        borderRadius: 8,
                        background: 'var(--bg-soft)',
                        fontSize: 12,
                        whiteSpace: 'pre-wrap',
                        maxHeight: 260,
                        overflow: 'auto',
                      }}
                    >
                      {l.error_text ? `[ERROR] ${l.error_text}\n` : ''}
                      {l.output_text || ''}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Task Editor Modal */}
      {editingTask && (
        <div
          className="modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: 'rgba(15,23,42,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 14,
          }}
          onClick={() => setEditingTask(null)}
        >
          <form
            onSubmit={handleSaveTask}
            onClick={(e) => e.stopPropagation()}
            className="modal-card"
            style={{
              width: 'min(640px, 100%)',
              maxHeight: '90dvh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 15 }}>
                {editingTask.id ? tx('编辑定时任务', 'Edit Scheduled Task') : tx('新建定时任务', 'New Scheduled Task')}
              </strong>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setEditingTask(null)}
                title={tx('关闭', 'Close')}
                aria-label={tx('关闭', 'Close')}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'end' }}>
              <div>
                <div className="field-label">{tx('任务名称', 'Task Title')}</div>
                <input
                  className="input"
                  value={editingTask.title || ''}
                  onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                  placeholder={tx('如：每日论文速览 / 转换后自动总结', 'e.g. Daily paper summary')}
                  required
                />
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, paddingBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={editingTask.enabled !== false}
                  onChange={(e) => setEditingTask({ ...editingTask, enabled: e.target.checked })}
                />
                {tx('启用任务', 'Enabled')}
              </label>
            </div>

            <div>
              <div className="field-label">{tx('任务备注（可选）', 'Description (Optional)')}</div>
              <input
                className="input"
                value={editingTask.description || ''}
                onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })}
                placeholder={tx('备注说明或提醒详情', 'Task notes')}
              />
            </div>

            {/* Trigger Condition */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{tx('1. 触发条件', '1. Trigger Condition')}</div>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['time', 'event'] as SchedulerTriggerType[]).map((tt) => (
                  <button
                    key={tt}
                    type="button"
                    className={`btn btn-sm ${editingTask.trigger_type === tt ? 'btn-primary' : ''}`}
                    onClick={() => setEditingTask({ ...editingTask, trigger_type: tt })}
                  >
                    {tt === 'time' ? tx('时间条件触发', 'Time Schedule') : tx('任务完成事件触发', 'Task Event')}
                  </button>
                ))}
              </div>

              {editingTask.trigger_type !== 'event' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                    <div>
                      <div className="field-label">{tx('重复频率', 'Frequency')}</div>
                      <CustomSelect
                        className="select"
                        value={editingTask.schedule_mode || 'daily'}
                        onValueChange={(v) => setEditingTask({ ...editingTask, schedule_mode: v as SchedulerScheduleMode })}
                        options={[
                          { value: 'once', label: tx('单次定时（指定日期时间）', 'Once') },
                          { value: 'daily', label: tx('每天定时', 'Daily') },
                          { value: 'weekdays', label: tx('每个工作日 (周一至周五)', 'Weekdays') },
                          { value: 'weekly', label: tx('每周指定日期', 'Weekly') },
                          { value: 'monthly', label: tx('每月指定几号', 'Monthly') },
                          { value: 'interval', label: tx('固定间隔（每 N 分钟）', 'Every N Minutes') },
                          { value: 'cron', label: tx('自定义 Cron 表达式', 'Cron Expression') },
                        ]}
                      />
                    </div>

                    {editingTask.schedule_mode === 'once' ? (
                      <div>
                        <div className="field-label">{tx('执行时间', 'Run At')}</div>
                        <input
                          type="datetime-local"
                          className="input"
                          value={
                            editingTask.run_at
                              ? editingTask.run_at.includes('T')
                                ? editingTask.run_at.slice(0, 16)
                                : editingTask.run_at.replace(' ', 'T').slice(0, 16)
                              : ''
                          }
                          onChange={(e) => setEditingTask({ ...editingTask, run_at: e.target.value })}
                        />
                      </div>
                    ) : editingTask.schedule_mode === 'interval' ? (
                      <div>
                        <div className="field-label">{tx('间隔分钟数', 'Interval (minutes)')}</div>
                        <input
                          type="number"
                          min={1}
                          className="input"
                          value={editingTask.interval_minutes || 60}
                          onChange={(e) => setEditingTask({ ...editingTask, interval_minutes: Math.max(1, Number(e.target.value) || 1) })}
                        />
                      </div>
                    ) : editingTask.schedule_mode === 'cron' ? (
                      <div>
                        <div className="field-label">{tx('5 段 Cron（分 时 日 月 周）', '5-field Cron')}</div>
                        <input
                          className="input"
                          value={editingTask.cron_expr || ''}
                          onChange={(e) => setEditingTask({ ...editingTask, cron_expr: e.target.value })}
                          placeholder="0 9 * * *"
                        />
                      </div>
                    ) : (
                      <div>
                        <div className="field-label">{tx('时间点 (HH:MM)', 'Time (HH:MM)')}</div>
                        <input
                          type="time"
                          className="input"
                          value={editingTask.time_of_day || '09:00'}
                          onChange={(e) => setEditingTask({ ...editingTask, time_of_day: e.target.value })}
                        />
                      </div>
                    )}

                    <div>
                      <div className="field-label">{tx('时区', 'Timezone')}</div>
                      <CustomSelect
                        className="select"
                        value={editingTask.timezone || 'Asia/Shanghai'}
                        onValueChange={(v) => setEditingTask({ ...editingTask, timezone: v })}
                        options={TIMEZONE_OPTIONS}
                      />
                    </div>
                  </div>

                  {editingTask.schedule_mode === 'weekly' && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {WEEKDAY_LABELS_ZH.map((lbl, idx) => {
                        const active = (editingTask.weekdays || []).includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                            onClick={() => {
                              const prev = new Set(editingTask.weekdays || []);
                              if (prev.has(idx)) prev.delete(idx);
                              else prev.add(idx);
                              setEditingTask({ ...editingTask, weekdays: Array.from(prev).sort() });
                            }}
                          >
                            {tx(lbl, WEEKDAY_LABELS_EN[idx])}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {editingTask.schedule_mode === 'monthly' && (
                    <div>
                      <div className="field-label">{tx('每月第几天 (1-31)', 'Day of Month (1-31)')}</div>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        className="input"
                        style={{ maxWidth: 130 }}
                        value={editingTask.weekdays?.[0] || 1}
                        onChange={(e) =>
                          setEditingTask({
                            ...editingTask,
                            weekdays: [Math.min(31, Math.max(1, Number(e.target.value) || 1))],
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
                  <div>
                    <div className="field-label">{tx('触发事件条件', 'Event Trigger')}</div>
                    <CustomSelect
                      className="select"
                      value={editingTask.event_type || 'assistant_done'}
                      onValueChange={(v) => setEditingTask({ ...editingTask, event_type: v as SchedulerEventType })}
                      options={EVENT_LABELS.map((x) => ({ value: x.id, label: tx(x.zh, x.en) }))}
                    />
                  </div>
                  <div>
                    <div className="field-label">{tx('关键字/会话/文档过滤（可选）', 'Filter Keyword (Optional)')}</div>
                    <input
                      className="input"
                      value={editingTask.event_filter || ''}
                      onChange={(e) => setEditingTask({ ...editingTask, event_filter: e.target.value })}
                      placeholder={tx('留空匹配所有此类型完成事件', 'Empty matches all events of this type')}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Action Work */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{tx('2. 满足条件后执行的工作', '2. Action to Run')}</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(['notify_only', 'run_assistant', 'process_doc'] as SchedulerActionType[]).map((act) => (
                  <button
                    key={act}
                    type="button"
                    className={`btn btn-sm ${editingTask.action_type === act ? 'btn-primary' : ''}`}
                    onClick={() => setEditingTask({ ...editingTask, action_type: act })}
                  >
                    {act === 'run_assistant' && <Sparkles size={13} />}
                    {act === 'process_doc' && <FileText size={13} />}
                    {act === 'notify_only' && <Bell size={13} />}
                    {renderActionLabel(act)}
                  </button>
                ))}
              </div>

              {editingTask.action_type === 'run_assistant' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                    <div>
                      <div className="field-label">{tx('对话目标', 'Target Session')}</div>
                      <CustomSelect
                        className="select"
                        value={editingTask.action_config?.session_mode || 'new'}
                        onValueChange={(v) =>
                          setEditingTask({
                            ...editingTask,
                            action_config: { ...(editingTask.action_config || {}), session_mode: v as 'new' | 'existing' },
                          })
                        }
                        options={[
                          { value: 'new', label: tx('每次自动开启新对话', 'Start New Conversation') },
                          { value: 'existing', label: tx('追加到指定已有对话', 'Append to Existing Session') },
                        ]}
                      />
                    </div>
                    {editingTask.action_config?.session_mode === 'existing' && (
                      <div>
                        <div className="field-label">{tx('选择对话', 'Select Session')}</div>
                        <CustomSelect
                          className="select"
                          value={editingTask.action_config?.session_id || ''}
                          onValueChange={(v) =>
                            setEditingTask({
                              ...editingTask,
                              action_config: { ...(editingTask.action_config || {}), session_id: v },
                            })
                          }
                          options={sessionOptions}
                        />
                      </div>
                    )}
                    <div>
                      <div className="field-label">{tx('指定模型（可选）', 'Model Profile (Optional)')}</div>
                      <CustomSelect
                        className="select"
                        value={editingTask.action_config?.model_profile_id || ''}
                        onValueChange={(v) =>
                          setEditingTask({
                            ...editingTask,
                            action_config: { ...(editingTask.action_config || {}), model_profile_id: v },
                          })
                        }
                        options={modelOptions}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="field-label">{tx('自动发送给 AI 助手的提示词', 'Prompt to Send to AI Assistant')}</div>
                    <textarea
                      className="input"
                      rows={3}
                      value={editingTask.action_config?.prompt || ''}
                      onChange={(e) =>
                        setEditingTask({
                          ...editingTask,
                          action_config: { ...(editingTask.action_config || {}), prompt: e.target.value },
                        })
                      }
                      placeholder={tx('例如：检索今天的待办计划表并生成优先级建议', 'e.g. Review my planner and suggest top priorities')}
                    />
                  </div>
                </div>
              )}

              {editingTask.action_type === 'process_doc' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                    <div>
                      <div className="field-label">{tx('目标知识库文档', 'Target KB Document')}</div>
                      <CustomSelect
                        className="select"
                        value={editingTask.action_config?.doc_target || ''}
                        onValueChange={(v) =>
                          setEditingTask({
                            ...editingTask,
                            action_config: { ...(editingTask.action_config || {}), doc_target: v },
                          })
                        }
                        options={docOptions}
                      />
                    </div>
                    <div>
                      <div className="field-label">{tx('处理操作', 'Operation')}</div>
                      <CustomSelect
                        className="select"
                        value={editingTask.action_config?.doc_operation || 'summarize'}
                        onValueChange={(v) =>
                          setEditingTask({
                            ...editingTask,
                            action_config: {
                              ...(editingTask.action_config || {}),
                              doc_operation: v as 'summarize' | 'translate' | 'polish' | 'custom',
                            },
                          })
                        }
                        options={[
                          { value: 'summarize', label: tx('AI 摘要整理并追加至文末', 'AI Summary') },
                          { value: 'translate', label: tx('AI 翻译整篇文档', 'AI Translate') },
                          { value: 'polish', label: tx('AI 润色校对全文', 'AI Polish') },
                          { value: 'custom', label: tx('自定义文档处理指令', 'Custom Prompt') },
                        ]}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
                    <input
                      className="input"
                      value={editingTask.action_config?.prompt || ''}
                      onChange={(e) =>
                        setEditingTask({
                          ...editingTask,
                          action_config: { ...(editingTask.action_config || {}), prompt: e.target.value },
                        })
                      }
                      placeholder={tx('可选补充处理指令（如目标语言/输出要求）', 'Optional processing instructions')}
                    />
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                      <input
                        type="checkbox"
                        checked={editingTask.action_config?.save_back !== false}
                        onChange={(e) =>
                          setEditingTask({
                            ...editingTask,
                            action_config: { ...(editingTask.action_config || {}), save_back: e.target.checked },
                          })
                        }
                      />
                      {tx('自动回写知识库', 'Save back to KB')}
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Notification & Ringtone */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{tx('3. 提醒弹窗与同步响铃', '3. Notification & Ringtone')}</div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={editingTask.notify_enabled !== false}
                      onChange={(e) => setEditingTask({ ...editingTask, notify_enabled: e.target.checked })}
                    />
                    {tx('消息弹出提醒（通知中心+桌面右下角/移动通知栏）', 'Enable Popup Alerts')}
                  </label>
                </div>
              </div>

              {editingTask.notify_enabled !== false && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
                    <input
                      className="input"
                      value={editingTask.notify_title || ''}
                      onChange={(e) => setEditingTask({ ...editingTask, notify_title: e.target.value })}
                      placeholder={tx('通知标题（默认使用任务名称）', 'Notification title (defaults to task title)')}
                    />
                    <input
                      className="input"
                      value={editingTask.notify_body || ''}
                      onChange={(e) => setEditingTask({ ...editingTask, notify_body: e.target.value })}
                      placeholder={tx('通知正文摘要（可选）', 'Notification body (optional)')}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5 }}>
                      <input
                        type="checkbox"
                        checked={editingTask.sound_enabled !== false}
                        onChange={(e) =>
                          setEditingTask({
                            ...editingTask,
                            sound_enabled: e.target.checked,
                            ringtone: e.target.checked ? (editingTask.ringtone === 'silent' ? 'chime' : editingTask.ringtone || 'chime') : 'silent',
                          })
                        }
                      />
                      {tx('同步响铃', 'Play Ringtone')}
                    </label>
                    {editingTask.sound_enabled !== false && (
                      <>
                        <div style={{ minWidth: 190 }}>
                          <CustomSelect
                            className="select"
                            value={editingTask.ringtone && editingTask.ringtone !== 'silent' ? editingTask.ringtone : 'chime'}
                            onValueChange={(v) => setEditingTask({ ...editingTask, ringtone: v as SchedulerRingtone })}
                            options={RINGTONE_META.map((r) => ({ value: r.id, label: tx(r.zh, r.en) }))}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            unlockRingtoneAudio();
                            playRingtone(editingTask.ringtone && editingTask.ringtone !== 'silent' ? editingTask.ringtone : 'chime');
                          }}
                        >
                          <Volume2 size={13} />
                          {tx('试听铃声', 'Preview')}
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 6 }}>
              <button type="button" className="btn" onClick={() => setEditingTask(null)}>
                {tx('取消', 'Cancel')}
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? tx('保存中…', 'Saving…') : tx('保存定时任务', 'Save Task')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
