import { api, getActiveAccountId } from '../api';
import { IS_PORTABLE_EDITION, storagePrefix } from '../config/edition';
import { CloudUser, ReadingInsightRecord } from '../types';

export const READING_INSIGHTS_CHANGED_EVENT = 'logos-reading-insights-changed';

const STORAGE_BASE = 'logos_reading_insights_v1';

function resolveAccountKey(accountKey?: string): string {
  const k = (accountKey ?? getActiveAccountId() ?? '').trim();
  return k || 'guest';
}

function readingStorageKey(accountKey?: string): string {
  return `${storagePrefix(STORAGE_BASE)}:${resolveAccountKey(accountKey)}`;
}

export function readingRecordKey(targetType: 'doc' | 'book', targetId: string): string {
  return `${targetType}:${targetId}`;
}

export function loadReadingMap(accountKey?: string): Record<string, ReadingInsightRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(readingStorageKey(accountKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, ReadingInsightRecord>;
    }
  } catch {
    // ignore corrupted local cache
  }
  return {};
}

export function saveReadingMap(map: Record<string, ReadingInsightRecord>, accountKey?: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(readingStorageKey(accountKey), JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
  window.dispatchEvent(new CustomEvent(READING_INSIGHTS_CHANGED_EVENT));
}

export function getReadingRecord(
  targetType: 'doc' | 'book',
  targetId: string,
  accountKey?: string,
): ReadingInsightRecord | null {
  if (!targetId) return null;
  const map = loadReadingMap(accountKey);
  return map[readingRecordKey(targetType, targetId)] || null;
}

export function upsertLocalReadingRecord(
  rec: ReadingInsightRecord,
  accountKey?: string,
): ReadingInsightRecord {
  const key = readingRecordKey(rec.target_type, rec.target_id);
  const map = loadReadingMap(accountKey);
  const prev = map[key];
  const merged: ReadingInsightRecord = {
    target_type: rec.target_type,
    target_id: rec.target_id,
    progress_pct: Math.max(0, Math.min(100, Number(rec.progress_pct ?? prev?.progress_pct ?? 0) || 0)),
    read_seconds: Math.max(prev?.read_seconds || 0, Math.round(Number(rec.read_seconds || 0))),
    last_doc_id: rec.last_doc_id || prev?.last_doc_id || '',
    last_chapter_idx: rec.last_chapter_idx ?? prev?.last_chapter_idx ?? 0,
    summary_words: rec.summary_words ?? prev?.summary_words ?? 0,
    summary_est_minutes: rec.summary_est_minutes ?? prev?.summary_est_minutes ?? 0,
    study_minutes: rec.study_minutes ?? prev?.study_minutes ?? 0,
    study_note: rec.study_note || prev?.study_note || '',
    study_generated_at: rec.study_generated_at || prev?.study_generated_at || '',
    updated_at: rec.updated_at || new Date().toISOString(),
  };
  map[key] = merged;
  saveReadingMap(map, accountKey);
  return merged;
}

interface PendingDeltaEntry {
  accountKey: string;
  targetType: 'doc' | 'book';
  targetId: string;
  progressPct?: number;
  deltaSeconds: number;
  lastDocId?: string;
  lastChapterIdx?: number;
}

const pendingDeltas = new Map<string, PendingDeltaEntry>();
let syncFlushTimer: number | null = null;
let flushingInFlight = false;

export async function flushPendingReadingProgress(canSyncCloud: boolean): Promise<void> {
  if (IS_PORTABLE_EDITION || !canSyncCloud || flushingInFlight || pendingDeltas.size === 0) {
    return;
  }
  flushingInFlight = true;
  const batch = Array.from(pendingDeltas.entries());
  pendingDeltas.clear();
  if (syncFlushTimer !== null) {
    window.clearTimeout(syncFlushTimer);
    syncFlushTimer = null;
  }
  try {
    for (const [entryKey, item] of batch) {
      if (item.deltaSeconds <= 0 && item.progressPct === undefined) continue;
      try {
        const saved = await api.updateReadingProgress({
          target_type: item.targetType,
          target_id: item.targetId,
          progress_pct: item.progressPct,
          delta_seconds: Math.max(0, Math.round(item.deltaSeconds)),
          last_doc_id: item.lastDocId,
          last_chapter_idx: item.lastChapterIdx,
        });
        if (saved) {
          upsertLocalReadingRecord(saved, item.accountKey);
        }
      } catch {
        // Re-queue unsynced delta cleanly for retry
        const existing = pendingDeltas.get(entryKey);
        if (existing) {
          existing.deltaSeconds += item.deltaSeconds;
          if (item.progressPct !== undefined) existing.progressPct = item.progressPct;
        } else {
          pendingDeltas.set(entryKey, item);
        }
      }
    }
  } finally {
    flushingInFlight = false;
  }
}

export function recordReadingActivity(params: {
  docId: string;
  bookId?: string;
  docProgressPct?: number;
  bookProgressPct?: number;
  deltaSeconds: number;
  chapterIdx?: number;
  accountKey?: string;
  cloudUser?: CloudUser | null;
}): void {
  const acct = resolveAccountKey(params.accountKey);
  const canSyncCloud = Boolean(!IS_PORTABLE_EDITION && params.cloudUser && params.cloudUser.id);
  const delta = Math.max(0, Math.round(params.deltaSeconds));
  const nowIso = new Date().toISOString();

  const applyOne = (
    targetType: 'doc' | 'book',
    targetId: string,
    nextPct: number | undefined,
    chIdx: number,
  ) => {
    if (!targetId) return;
    const key = readingRecordKey(targetType, targetId);
    const map = loadReadingMap(acct);
    const prev = map[key];
    const prevPct = prev?.progress_pct ?? 0;
    const resolvedPct =
      typeof nextPct === 'number' && !Number.isNaN(nextPct)
        ? Math.max(prevPct, Math.max(0, Math.min(100, Math.round(nextPct))))
        : prevPct;
    const nextRec: ReadingInsightRecord = {
      target_type: targetType,
      target_id: targetId,
      progress_pct: resolvedPct,
      read_seconds: (prev?.read_seconds || 0) + delta,
      last_doc_id: params.docId || prev?.last_doc_id || '',
      last_chapter_idx: chIdx > 0 ? chIdx : prev?.last_chapter_idx || 0,
      summary_words: prev?.summary_words || 0,
      summary_est_minutes: prev?.summary_est_minutes || 0,
      study_minutes: prev?.study_minutes || 0,
      study_note: prev?.study_note || '',
      study_generated_at: prev?.study_generated_at || '',
      updated_at: nowIso,
    };
    map[key] = nextRec;
    saveReadingMap(map, acct);

    if (canSyncCloud && (delta > 0 || (typeof nextPct === 'number' && resolvedPct !== prevPct))) {
      const qKey = `${acct}:${key}`;
      const existing = pendingDeltas.get(qKey);
      if (existing) {
        existing.deltaSeconds += delta;
        existing.progressPct = resolvedPct;
        existing.lastDocId = params.docId;
        existing.lastChapterIdx = chIdx;
      } else {
        pendingDeltas.set(qKey, {
          accountKey: acct,
          targetType,
          targetId,
          progressPct: resolvedPct,
          deltaSeconds: delta,
          lastDocId: params.docId,
          lastChapterIdx: chIdx,
        });
      }
    }
  };

  applyOne('doc', params.docId, params.docProgressPct, params.chapterIdx || 0);
  if (params.bookId) {
    applyOne('book', params.bookId, params.bookProgressPct, params.chapterIdx || 0);
  }

  if (canSyncCloud && pendingDeltas.size > 0 && syncFlushTimer === null) {
    syncFlushTimer = window.setTimeout(() => {
      syncFlushTimer = null;
      void flushPendingReadingProgress(true);
    }, 5000);
  }
}

export async function pullReadingInsightsFromServer(accountKey?: string): Promise<void> {
  if (IS_PORTABLE_EDITION) return;
  const acct = resolveAccountKey(accountKey);
  if (!acct || acct === 'guest') return;
  try {
    const items = await api.listReadingInsights();
    const map = loadReadingMap(acct);
    for (const srv of items) {
      const key = readingRecordKey(srv.target_type, srv.target_id);
      const cur = map[key];
      if (!cur) {
        map[key] = srv;
        continue;
      }
      const srvHasNewerStudy =
        Boolean(srv.study_minutes && srv.study_minutes > 0) &&
        (!cur.study_minutes || (srv.study_generated_at || '') >= (cur.study_generated_at || ''));
      map[key] = {
        target_type: srv.target_type,
        target_id: srv.target_id,
        progress_pct: Math.max(cur.progress_pct || 0, srv.progress_pct || 0),
        read_seconds: Math.max(cur.read_seconds || 0, srv.read_seconds || 0),
        last_doc_id: srv.last_doc_id || cur.last_doc_id || '',
        last_chapter_idx: srv.last_chapter_idx || cur.last_chapter_idx || 0,
        summary_words: Math.max(cur.summary_words || 0, srv.summary_words || 0),
        summary_est_minutes: srv.summary_est_minutes || cur.summary_est_minutes || 0,
        study_minutes: srvHasNewerStudy ? srv.study_minutes : cur.study_minutes,
        study_note: srvHasNewerStudy ? srv.study_note : cur.study_note,
        study_generated_at: srvHasNewerStudy ? srv.study_generated_at : cur.study_generated_at,
        updated_at:
          (srv.updated_at || '') > (cur.updated_at || '') ? srv.updated_at : cur.updated_at,
      };
    }
    saveReadingMap(map, acct);
  } catch {
    // ignore transient offline fetch failures
  }
}

export function countReadableWords(markdown: string): number {
  if (!markdown) return 0;
  const stripped = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_>\[\]()|`~$-]+/g, ' ');
  let cjk = 0;
  let words = 0;
  let inWord = false;
  for (const ch of stripped) {
    const cp = ch.codePointAt(0) || 0;
    const isCjk =
      (cp >= 0x4e00 && cp <= 0x9fff) ||
      (cp >= 0x3400 && cp <= 0x4dbf) ||
      (cp >= 0x3040 && cp <= 0x30ff) ||
      (cp >= 0xac00 && cp <= 0xd7af);
    if (isCjk) {
      cjk += 1;
      if (inWord) {
        words += 1;
        inWord = false;
      }
      continue;
    }
    if (/[\p{L}\p{N}]/u.test(ch)) {
      inWord = true;
    } else if (inWord) {
      words += 1;
      inWord = false;
    }
  }
  if (inWord) words += 1;
  return cjk + words;
}

export function estimateReadingMinutes(words: number, wordsPerMinute = 380): number {
  if (words <= 0) return 1;
  const raw = Math.round(Number(wordsPerMinute));
  const wpm = Number.isFinite(raw) && raw > 0 ? Math.max(50, Math.min(5000, raw)) : 380;
  return Math.max(1, Math.ceil(words / wpm));
}

export function formatReadingVolumeLabel(words: number): string {
  return `${Math.max(0, words).toLocaleString('en-US')} 字`;
}

export function formatReadingVolumeCompact(words: number): string {
  return `${Math.max(0, words).toLocaleString('en-US')}字`;
}

export function formatEstReadingTime(minutes: number): string {
  const mTotal = Math.max(1, Math.round(minutes));
  if (mTotal < 60) return `约 ${mTotal} 分钟`;
  const h = Math.floor(mTotal / 60);
  const m = mTotal % 60;
  return m > 0 ? `约 ${h} 小时 ${m} 分钟` : `约 ${h} 小时`;
}

export function formatCompactEstTime(minutes: number): string {
  const mTotal = Math.max(1, Math.round(minutes));
  if (mTotal < 60) return `约${mTotal}分钟`;
  const h = Math.floor(mTotal / 60);
  const m = mTotal % 60;
  return m > 0 ? `约${h}小时${m}分` : `约${h}小时`;
}

export function formatElapsedSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s} 秒`;
  if (s < 3600) {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return secs > 0 ? `${mins} 分 ${secs} 秒` : `${mins} 分钟`;
  }
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return m > 0 ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

export function formatCompactElapsedSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}秒`;
  if (s < 3600) {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return secs > 0 ? `${mins}分${secs}秒` : `${mins}分`;
  }
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return m > 0 ? `${h}小时${m}分` : `${h}小时`;
}

export function formatImmersiveStatusText(
  words: number,
  progressPct: number,
  estMinutes: number,
  readSeconds: number,
): string {
  const pct = Math.max(0, Math.min(100, Math.round(progressPct)));
  return `${formatReadingVolumeCompact(words)}/${pct}% ${formatCompactEstTime(estMinutes)}/${formatCompactElapsedSeconds(readSeconds)}`;
}
