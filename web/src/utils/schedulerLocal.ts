import { Cron } from 'croner';
import type { SchedulerLogEntry, SchedulerTask } from '../types';
import { getDefaultServerUrl } from '../api';
import { IS_PORTABLE_EDITION, storagePrefix } from '../config/edition';

const TASKS_KEY_PREFIX = storagePrefix('logos_local_scheduler_tasks_v1:');
const LOGS_KEY_PREFIX = storagePrefix('logos_local_scheduler_logs_v1:');
const EXITED_KEY = storagePrefix('logos_scheduler_exited_v1');

function parseTimeOfDay(raw: string): { hour: number; minute: number } {
  const m = String(raw || '09:00').trim().match(/^(\d{1,2}):(\d{1,2})/);
  if (!m) return { hour: 9, minute: 0 };
  const hour = Math.max(0, Math.min(23, Number(m[1]) || 0));
  const minute = Math.max(0, Math.min(59, Number(m[2]) || 0));
  return { hour, minute };
}

export function deriveCronExprFromTask(task: Partial<SchedulerTask>): string {
  const mode = task.schedule_mode || 'daily';
  if (mode === 'cron') return String(task.cron_expr || '').trim();
  const { hour, minute } = parseTimeOfDay(task.time_of_day || '09:00');
  if (mode === 'daily') return `${minute} ${hour} * * *`;
  if (mode === 'weekdays') return `${minute} ${hour} * * 1-5`;
  if (mode === 'weekly') {
    const days = Array.isArray(task.weekdays) && task.weekdays.length > 0 ? task.weekdays : [1];
    return `${minute} ${hour} * * ${days.join(',')}`;
  }
  if (mode === 'monthly') {
    const dom = Array.isArray(task.weekdays) && task.weekdays[0] >= 1 && task.weekdays[0] <= 31 ? task.weekdays[0] : 1;
    return `${minute} ${hour} ${dom} * *`;
  }
  return '';
}

export function validateCronExpr(expr: string): { valid: boolean; error?: string } {
  const cleaned = String(expr || '').trim();
  if (!cleaned) return { valid: false, error: 'Cron expression cannot be empty' };
  try {
    new Cron(cleaned);
    return { valid: true };
  } catch (e: any) {
    return { valid: false, error: e?.message || 'Invalid Cron expression' };
  }
}

export function computeLocalNextRunAt(task: Partial<SchedulerTask>, fromDate = new Date()): string {
  if (!task.enabled || task.trigger_type === 'event') return '';
  const mode = task.schedule_mode || 'daily';
  if (mode === 'once') {
    const raw = String(task.run_at || '').trim();
    if (!raw) return '';
    const d = new Date(raw.includes('T') || raw.includes('Z') ? raw : raw.replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return '';
    if (d.getTime() < fromDate.getTime() - 180_000) return '';
    return d.toISOString();
  }
  if (mode === 'interval') {
    const mins = Math.max(1, Number(task.interval_minutes) || 60);
    const next = new Date(Math.floor(fromDate.getTime() / 60_000) * 60_000 + mins * 60_000);
    return next.toISOString();
  }
  const expr = mode === 'cron' ? String(task.cron_expr || '').trim() : deriveCronExprFromTask(task);
  if (!expr) return '';
  try {
    const job = new Cron(expr, { timezone: task.timezone || 'Asia/Shanghai' });
    const next = job.nextRun(fromDate);
    return next ? next.toISOString() : '';
  } catch {
    return '';
  }
}

export function normalizeLocalTask(input: Partial<SchedulerTask>): SchedulerTask {
  const now = new Date().toISOString();
  const mode = (input.schedule_mode || 'daily') as SchedulerTask['schedule_mode'];
  const soundEnabled = input.sound_enabled !== false;
  const ringtone = (soundEnabled ? input.ringtone || 'chime' : 'silent') as SchedulerTask['ringtone'];
  const base: SchedulerTask = {
    id: input.id?.trim() || `sch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    owner_id: input.owner_id,
    title: String(input.title || '').trim() || '未命名定时任务',
    description: String(input.description || '').trim(),
    enabled: input.enabled !== false,
    trigger_type: input.trigger_type === 'event' ? 'event' : 'time',
    schedule_mode: mode,
    cron_expr: mode === 'cron' ? String(input.cron_expr || '').trim() : deriveCronExprFromTask({ ...input, schedule_mode: mode }),
    run_at: String(input.run_at || '').trim(),
    time_of_day: String(input.time_of_day || '09:00').trim() || '09:00',
    weekdays: Array.isArray(input.weekdays) ? input.weekdays : [],
    interval_minutes: Math.max(1, Number(input.interval_minutes) || 60),
    timezone: String(input.timezone || 'Asia/Shanghai').trim() || 'Asia/Shanghai',
    event_type: (input.event_type || '') as SchedulerTask['event_type'],
    event_filter: String(input.event_filter || '').trim(),
    action_type: (input.action_type || 'notify_only') as SchedulerTask['action_type'],
    action_config: input.action_config || {},
    notify_enabled: input.notify_enabled !== false,
    notify_title: String(input.notify_title || '').trim(),
    notify_body: String(input.notify_body || '').trim(),
    sound_enabled: soundEnabled,
    ringtone,
    linked_plan_doc_id: input.linked_plan_doc_id,
    linked_plan_item_id: input.linked_plan_item_id,
    next_run_at: '',
    last_run_at: input.last_run_at || '',
    last_status: input.last_status || '',
    run_count: Number(input.run_count) || 0,
    created_at: input.created_at || now,
    updated_at: now,
  };
  base.next_run_at = computeLocalNextRunAt(base);
  return base;
}

export function loadLocalSchedulerTasks(ownerKey: string): SchedulerTask[] {
  try {
    const raw = localStorage.getItem(TASKS_KEY_PREFIX + (ownerKey || 'guest'));
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveLocalSchedulerTasks(ownerKey: string, tasks: SchedulerTask[]): void {
  try {
    localStorage.setItem(TASKS_KEY_PREFIX + (ownerKey || 'guest'), JSON.stringify(tasks));
  } catch {}
}

export function upsertLocalSchedulerTask(ownerKey: string, input: Partial<SchedulerTask>): SchedulerTask {
  const prev = loadLocalSchedulerTasks(ownerKey);
  const existing = input.id ? prev.find((t) => t.id === input.id) : undefined;
  const merged = normalizeLocalTask(existing ? { ...existing, ...input } : input);
  const next = existing ? prev.map((t) => (t.id === merged.id ? merged : t)) : [merged, ...prev];
  saveLocalSchedulerTasks(ownerKey, next);
  return merged;
}

export function removeLocalSchedulerTask(ownerKey: string, taskId: string): void {
  const prev = loadLocalSchedulerTasks(ownerKey);
  saveLocalSchedulerTasks(
    ownerKey,
    prev.filter((t) => t.id !== taskId),
  );
}

export function loadLocalSchedulerLogs(ownerKey: string): SchedulerLogEntry[] {
  try {
    const raw = localStorage.getItem(LOGS_KEY_PREFIX + (ownerKey || 'guest'));
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function appendLocalSchedulerLog(ownerKey: string, entry: SchedulerLogEntry): void {
  const prev = loadLocalSchedulerLogs(ownerKey);
  const filtered = entry.occurrence_key
    ? prev.filter((x) => x.occurrence_key !== entry.occurrence_key)
    : prev;
  const next = [entry, ...filtered].slice(0, 120);
  try {
    localStorage.setItem(LOGS_KEY_PREFIX + (ownerKey || 'guest'), JSON.stringify(next));
  } catch {}
}

export function buildTaskFromPlanBindDetail(detail: any): Partial<SchedulerTask> {
  const rawTime = String(detail?.time || '').trim();
  const timeMatch = rawTime.match(/(\d{1,2}:\d{2})/);
  const timeOfDay = timeMatch ? timeMatch[1].padStart(5, '0') : '09:00';
  const rep = String(detail?.repeat || 'once').toLowerCase();
  let mode: SchedulerTask['schedule_mode'] = 'once';
  if (rep === 'daily' || rep === 'weekdays' || rep === 'weekly' || rep === 'monthly') {
    mode = rep;
  } else if (rep === 'hourly') {
    mode = 'interval';
  }
  return {
    id: detail?.id || undefined,
    title: String(detail?.title || '计划提醒'),
    description: String(detail?.note || ''),
    enabled: true,
    trigger_type: 'time',
    schedule_mode: mode,
    run_at: rawTime,
    time_of_day: timeOfDay,
    interval_minutes: 60,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai',
    action_type: 'notify_only',
    notify_enabled: true,
    notify_title: String(detail?.title || '计划提醒'),
    notify_body: String(detail?.note || ''),
    sound_enabled: true,
    ringtone: 'chime',
    linked_plan_doc_id: String(detail?.plan_doc_id || ''),
    linked_plan_item_id: String(detail?.plan_item_id || ''),
  };
}

export function isSchedulerStoppedByUser(): boolean {
  try {
    return localStorage.getItem(EXITED_KEY) === '1';
  } catch {
    return false;
  }
}

export function clearSchedulerStoppedFlag(): void {
  try {
    localStorage.removeItem(EXITED_KEY);
  } catch {}
}

export function syncTasksToNativeHost(tasks: SchedulerTask[], authToken = '', stopped = false): void {
  const apiBase = getDefaultServerUrl() || (typeof window !== 'undefined' ? window.location.origin : '');
  const json = JSON.stringify(tasks || []);
  try {
    if (window.go?.main?.App?.SyncDesktopSchedulerTasks && !IS_PORTABLE_EDITION) {
      void window.go.main.App.SyncDesktopSchedulerTasks(json, apiBase, authToken);
    } else if (window.go?.main?.App?.SyncDesktopSchedulerTasks) {
      void window.go.main.App.SyncDesktopSchedulerTasks(json, '', '');
    }
  } catch {}
  try {
    window.LogosAndroidBridge?.syncSchedulerTasks?.(json, IS_PORTABLE_EDITION ? '' : apiBase, IS_PORTABLE_EDITION ? '' : authToken, stopped);
  } catch {}
}

export async function triggerCompleteProgramExit(): Promise<void> {
  try {
    localStorage.setItem(EXITED_KEY, '1');
  } catch {}
  syncTasksToNativeHost([], '', true);
  if (window.go?.main?.App?.CompleteShutdownProgram) {
    await window.go.main.App.CompleteShutdownProgram();
    return;
  }
  if (window.LogosAndroidBridge?.completeExitProgram) {
    window.LogosAndroidBridge.completeExitProgram();
  }
}
