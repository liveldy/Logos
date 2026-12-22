import { useSyncExternalStore } from 'react';

export type TaskState = 'running' | 'success' | 'error' | 'canceled';

export interface AppTask {
  id: string;
  title: string;
  detail?: string;
  progress?: number;
  current?: number;
  total?: number;
  state: TaskState;
  canCancel?: boolean;
  startedAt: number;
  updatedAt: number;
}

export interface TaskStatusSnapshot {
  active: AppTask[];
  recent: AppTask | null;
}

export interface StartTaskInput {
  id?: string;
  title: string;
  detail?: string;
  progress?: number;
  current?: number;
  total?: number;
  onCancel?: () => void | Promise<void>;
}

export interface UpdateTaskPatch {
  title?: string;
  detail?: string;
  progress?: number;
  current?: number;
  total?: number;
  onCancel?: () => void | Promise<void>;
}

type Listener = () => void;

function computeProgress(
  explicit?: number,
  current?: number,
  total?: number,
): number | undefined {
  if (typeof explicit === 'number' && !Number.isNaN(explicit)) {
    return Math.max(0, Math.min(100, Math.round(explicit)));
  }
  if (typeof current === 'number' && typeof total === 'number' && total > 0) {
    return Math.max(0, Math.min(100, Math.round((current / total) * 100)));
  }
  return undefined;
}

class TaskStatusBus {
  private tasks = new Map<string, AppTask>();
  private cancelHandlers = new Map<string, () => void | Promise<void>>();
  private recentTask: AppTask | null = null;
  private clearTimer: number | null = null;
  private listeners = new Set<Listener>();
  private seq = 0;
  private snapshotCache: TaskStatusSnapshot = { active: [], recent: null };

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = (): TaskStatusSnapshot => this.snapshotCache;

  private rebuildSnapshot() {
    const active = Array.from(this.tasks.values()).sort((a, b) => a.startedAt - b.startedAt);
    this.snapshotCache = {
      active,
      recent: this.recentTask,
    };
    for (const fn of this.listeners) {
      fn();
    }
  }

  private scheduleRecentClear(ms: number) {
    if (this.clearTimer !== null) {
      window.clearTimeout(this.clearTimer);
      this.clearTimer = null;
    }
    this.clearTimer = window.setTimeout(() => {
      this.clearTimer = null;
      this.recentTask = null;
      this.rebuildSnapshot();
    }, ms);
  }

  private invokeCancel(id: string) {
    const handler = this.cancelHandlers.get(id);
    this.cancelHandlers.delete(id);
    if (!handler) return;
    try {
      const maybePromise = handler();
      if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
        (maybePromise as Promise<void>).catch(() => {});
      }
    } catch {
      // never break UI cleanup if a cancel callback throws
    }
  }

  start(opts: StartTaskInput): string {
    const id = (opts.id || '').trim() || `task_${Date.now()}_${++this.seq}`;
    const now = Date.now();
    if (this.clearTimer !== null) {
      window.clearTimeout(this.clearTimer);
      this.clearTimer = null;
    }
    this.recentTask = null;
    const progress = computeProgress(opts.progress, opts.current, opts.total);
    if (opts.onCancel) {
      this.cancelHandlers.set(id, opts.onCancel);
    } else {
      this.cancelHandlers.delete(id);
    }
    this.tasks.set(id, {
      id,
      title: opts.title,
      detail: opts.detail,
      progress,
      current: opts.current,
      total: opts.total,
      state: 'running',
      canCancel: Boolean(opts.onCancel),
      startedAt: now,
      updatedAt: now,
    });
    this.rebuildSnapshot();
    return id;
  }

  setCancelHandler(id: string, handler?: () => void | Promise<void>) {
    const cur = this.tasks.get(id);
    if (!cur) return;
    if (handler) {
      this.cancelHandlers.set(id, handler);
    } else {
      this.cancelHandlers.delete(id);
    }
    this.tasks.set(id, { ...cur, canCancel: Boolean(handler), updatedAt: Date.now() });
    this.rebuildSnapshot();
  }

  update(id: string, patch: UpdateTaskPatch) {
    const cur = this.tasks.get(id);
    if (!cur) return;
    if (patch.onCancel !== undefined) {
      this.cancelHandlers.set(id, patch.onCancel);
    }
    const nextCurrent = patch.current !== undefined ? patch.current : cur.current;
    const nextTotal = patch.total !== undefined ? patch.total : cur.total;
    const nextProgress =
      patch.progress !== undefined || patch.current !== undefined || patch.total !== undefined
        ? computeProgress(patch.progress, nextCurrent, nextTotal)
        : cur.progress;
    this.tasks.set(id, {
      ...cur,
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.detail !== undefined ? { detail: patch.detail } : {}),
      current: nextCurrent,
      total: nextTotal,
      progress: nextProgress,
      canCancel: this.cancelHandlers.has(id),
      updatedAt: Date.now(),
    });
    this.rebuildSnapshot();
  }

  finish(id: string, summary?: string) {
    const cur = this.tasks.get(id);
    if (!cur) return;
    this.tasks.delete(id);
    this.cancelHandlers.delete(id);
    this.recentTask = {
      ...cur,
      title: summary || cur.title,
      detail: summary ? undefined : cur.detail,
      progress: 100,
      state: 'success',
      canCancel: false,
      updatedAt: Date.now(),
    };
    this.rebuildSnapshot();
    this.scheduleRecentClear(3200);
  }

  fail(id: string, errMsg?: string) {
    const cur = this.tasks.get(id);
    if (!cur) return;
    this.tasks.delete(id);
    this.cancelHandlers.delete(id);
    this.recentTask = {
      ...cur,
      detail: errMsg || cur.detail || '执行失败',
      state: 'error',
      canCancel: false,
      updatedAt: Date.now(),
    };
    this.rebuildSnapshot();
    this.scheduleRecentClear(4500);
  }

  cancel(id: string, summary?: string) {
    const cur = this.tasks.get(id);
    if (!cur) return;
    this.tasks.delete(id);
    this.invokeCancel(id);
    this.recentTask = {
      ...cur,
      title: summary || cur.title,
      detail: summary ? undefined : '已停止',
      state: 'canceled',
      canCancel: false,
      updatedAt: Date.now(),
    };
    this.rebuildSnapshot();
    this.scheduleRecentClear(2800);
  }

  remove(id: string) {
    const cur = this.tasks.get(id);
    if (cur) {
      this.tasks.delete(id);
      this.invokeCancel(id);
      this.rebuildSnapshot();
      return;
    }
    if (this.recentTask && this.recentTask.id === id) {
      this.dismissRecent();
    }
  }

  dismissRecent() {
    if (this.clearTimer !== null) {
      window.clearTimeout(this.clearTimer);
      this.clearTimer = null;
    }
    this.recentTask = null;
    this.rebuildSnapshot();
  }
}

export const taskStatus = new TaskStatusBus();

export function useTaskStatus(): TaskStatusSnapshot {
  return useSyncExternalStore(taskStatus.subscribe, taskStatus.getSnapshot, taskStatus.getSnapshot);
}
