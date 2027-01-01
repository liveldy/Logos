import { api, getAuthToken } from '../api';
import { formatChinaDate } from './chinaTime';
import { IS_PORTABLE_EDITION, storagePrefix } from '../config/edition';

export type MemorySelectionMode = 'random' | 'plan';
export type MemoryPracticeMethod = 'dictation' | 'copy' | 'choice';

export interface MemoryCard {
  id: string;
  word: string;
  infoCols: string[];
}

export interface MemoryWordProgress {
  stage: number; // 0 = new/reset, 1..6 = Ebbinghaus intervals [1, 2, 4, 7, 15, 30] days
  nextReviewDate: string; // YYYY-MM-DD
  lastReviewedAt?: string;
  correct: number;
  wrong: number;
}

export interface MemoryPlanConfig {
  dailyQuota: number;
  startDate: string; // YYYY-MM-DD
}

export interface MemoryDeck {
  id: string;
  title: string;
  headers: string[]; // length = infoCols.length + 1 (last is target word column)
  meaningColIdx: number; // index in infoCols used for 4-option Chinese translation choice
  cards: MemoryCard[];
  plan: MemoryPlanConfig;
  progress: Record<string, MemoryWordProgress>;
  createdAt: string;
  updatedAt: string;
}

export const CURVE_DAYS = [1, 2, 4, 7, 15, 30];
export const MEMORY_DECKS_CHANGED_EVENT = 'logos-memory-decks-changed';

export const SAMPLE_VOCAB_RAW = `| 汉译 | 音标 | 词汇 |
| --- | --- | --- |
| 短暂的；瞬息的 | /ɪˈfemərəl/ | ephemeral |
| 无处不在的 | /juːˈbɪkwɪtəs/ | ubiquitous |
| 实证的；以实验为依据的 | /ɪmˈpɪrɪkəl/ | empirical |
| 连贯的；条理清晰的 | /kəʊˈhɪərənt/ | coherent |
| 前提；假定 | /ˈpremɪs/ | premise |
| 综合；合成 | /ˈsɪnθəsɪs/ | synthesis |
| 范式；典范 | /ˈpærədaɪm/ | paradigm |
| 有形的；切实的 | /ˈtændʒəbəl/ | tangible |
| 缓解；减轻 | /ˈmɪtɪɡeɪt/ | mitigate |
| 推断；推导 | /dɪˈdjuːs/ | deduce |
| 精确的；严谨的 | /ˈrɪɡərəs/ | rigorous |
| 隐含的；不言明的 | /ɪmˈplɪsɪt/ | implicit |
| 分歧；差异 | /daɪˈvɜːdʒəns/ | divergence |
| 收敛；趋同 | /kənˈvɜːdʒəns/ | convergence |
| 稳健的；强健的 | /rəʊˈbʌst/ | robust |
| 冗余的；多余的 | /rɪˈdʌndənt/ | redundant |
| 阐明；解释 | /ɪˈluːsɪdeɪt/ | elucidate |
| 启发式的 | /hjʊəˈrɪstɪk/ | heuristic |`;

export function localDateKey(offsetDays = 0): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (offsetDays !== 0) d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysToDateKey(baseKey: string, days: number): string {
  const parts = baseKey.split('-').map((n) => parseInt(n, 10));
  const d =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function isMarkdownSeparatorRow(rawCols: string[]): boolean {
  return rawCols.length >= 2 && rawCols.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

function parseRowCells(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  if (trimmed.includes('|')) {
    let raw = trimmed;
    if (raw.startsWith('|')) raw = raw.slice(1);
    if (raw.endsWith('|')) raw = raw.slice(0, -1);
    return raw.split('|').map((s) => s.trim());
  }
  if (trimmed.includes('\t')) {
    return trimmed.split('\t').map((s) => s.trim());
  }
  if (trimmed.includes(',') && !trimmed.includes('，')) {
    return splitCsvLine(trimmed);
  }
  if (trimmed.includes('；')) {
    return trimmed.split('；').map((s) => s.trim());
  }
  if (/\s{2,}/.test(trimmed)) {
    return trimmed.split(/\s{2,}/).map((s) => s.trim());
  }
  if (trimmed.includes(',')) {
    return splitCsvLine(trimmed);
  }
  return [];
}

function looksLikeHeaderRow(cols: string[]): boolean {
  if (cols.length < 2) return false;
  const last = cols[cols.length - 1].toLowerCase();
  const first = cols[0].toLowerCase();
  const headerLastHints = ['词汇', '单词', '词条', 'word', 'term', 'vocab', 'vocabulary', '英文', 'target'];
  const headerFirstHints = ['汉译', '中文', '释义', '词义', '意思', '含义', 'translation', 'meaning', 'chinese', '信息'];
  return (
    headerLastHints.some((k) => last.includes(k)) ||
    headerFirstHints.some((k) => first.includes(k))
  );
}

export function detectMeaningColIndex(headers: string[]): number {
  const infoLen = Math.max(1, headers.length - 1);
  for (let i = 0; i < infoLen; i++) {
    const low = (headers[i] || '').toLowerCase();
    if (/汉译|中文|释义|词义|意思|含义|翻译|meaning|trans|chinese/.test(low)) {
      return i;
    }
  }
  return 0;
}

/** Normalize multi-column headers and row tuples (last column = target word) into MemoryCards. */
export function buildMemoryCardsFromRows(
  headers: string[] | null | undefined,
  dataRows: string[][],
  idOffset = 0,
): {
  headers: string[];
  meaningColIdx: number;
  cards: MemoryCard[];
  skipped: number;
} {
  if (dataRows.length === 0) {
    const fallbackHeaders = headers && headers.length >= 2 ? headers : ['汉译/释义', '词汇'];
    return {
      headers: fallbackHeaders,
      meaningColIdx: detectMeaningColIndex(fallbackHeaders),
      cards: [],
      skipped: 0,
    };
  }

  const maxCols = Math.max(
    headers ? headers.length : 0,
    ...dataRows.map((r) => r.length),
  );
  const colCount = Math.max(2, maxCols);

  const normalizedHeaders: string[] = [];
  for (let c = 0; c < colCount; c++) {
    const custom = headers?.[c]?.trim();
    if (custom) {
      normalizedHeaders.push(custom);
    } else if (c === colCount - 1) {
      normalizedHeaders.push('词汇');
    } else if (colCount === 2) {
      normalizedHeaders.push('汉译/释义');
    } else if (c === 0) {
      normalizedHeaders.push('汉译');
    } else if (c === 1) {
      normalizedHeaders.push('音标');
    } else {
      normalizedHeaders.push(`信息 ${c + 1}`);
    }
  }

  const cards: MemoryCard[] = [];
  let skipped = 0;
  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    if (row.length < 2) {
      skipped++;
      continue;
    }
    const word = String(row[row.length - 1] || '').trim();
    const infoRaw = row.slice(0, row.length - 1).map((v) => String(v ?? '').trim());
    while (infoRaw.length < colCount - 1) {
      infoRaw.push('');
    }
    if (!word || infoRaw.every((v) => !v)) {
      skipped++;
      continue;
    }
    const idx = idOffset + i;
    const slug = `${word.toLowerCase()}__${idx}`;
    cards.push({
      id: `mc_${idx}_${slug.replace(/[^a-z0-9_\u4e00-\u9fa5]/gi, '').slice(0, 24)}`,
      word,
      infoCols: infoRaw.slice(0, colCount - 1),
    });
  }

  return {
    headers: normalizedHeaders,
    meaningColIdx: detectMeaningColIndex(normalizedHeaders),
    cards,
    skipped,
  };
}

/** Parse Markdown table / CSV / TSV / pipe-separated vocabulary text into normalized columns & cards. */
export function parseVocabularyMultiColumn(rawText: string): {
  headers: string[];
  meaningColIdx: number;
  cards: MemoryCard[];
  skipped: number;
} {
  const lines = (rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rawRows: string[][] = [];
  let mdSeparatorIdx = -1;

  for (const line of lines) {
    const cells = parseRowCells(line);
    if (cells.length < 2) continue;
    if (isMarkdownSeparatorRow(cells)) {
      if (rawRows.length > 0 && mdSeparatorIdx < 0) {
        mdSeparatorIdx = rawRows.length - 1;
      }
      continue;
    }
    rawRows.push(cells);
  }

  if (rawRows.length === 0) {
    return { headers: ['汉译/信息', '词汇'], meaningColIdx: 0, cards: [], skipped: 0 };
  }

  let startIdx = 0;
  let headers: string[] | null = null;
  if (mdSeparatorIdx === 0 || (rawRows.length >= 2 && looksLikeHeaderRow(rawRows[0]))) {
    headers = rawRows[0];
    startIdx = 1;
  }

  return buildMemoryCardsFromRows(headers, rawRows.slice(startIdx), 0);
}

export function decksStorageKey(ownerKey: string): string {
  return storagePrefix(`logos_memory_decks_v1_${ownerKey || 'guest'}`);
}

export function deletedDecksStorageKey(ownerKey: string): string {
  return storagePrefix(`logos_memory_deleted_v1_${ownerKey || 'guest'}`);
}

export interface MemoryDeletedTombstone {
  id: string;
  deleted_at: string;
}

export function loadDeletedTombstones(ownerKey: string): MemoryDeletedTombstone[] {
  try {
    const raw = localStorage.getItem(deletedDecksStorageKey(ownerKey));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((x) => x && typeof x.id === 'string');
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function saveDeletedTombstones(ownerKey: string, list: MemoryDeletedTombstone[]): void {
  try {
    localStorage.setItem(deletedDecksStorageKey(ownerKey), JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function recordDeletedDecks(ownerKey: string, ids: string[]): void {
  if (!ids || ids.length === 0) return;
  const now = new Date().toISOString();
  const map = new Map<string, string>();
  for (const t of loadDeletedTombstones(ownerKey)) {
    map.set(t.id, t.deleted_at || now);
  }
  for (const id of ids) {
    if (id) map.set(id, now);
  }
  saveDeletedTombstones(
    ownerKey,
    Array.from(map.entries()).map(([id, deleted_at]) => ({ id, deleted_at })),
  );
}

export function makeDefaultSampleDeck(): MemoryDeck {
  const parsed = parseVocabularyMultiColumn(SAMPLE_VOCAB_RAW);
  const now = new Date().toISOString();
  return {
    id: 'deck_sample_academic',
    title: '学术科研高频核心词（示例）',
    headers: parsed.headers,
    meaningColIdx: parsed.meaningColIdx,
    cards: parsed.cards,
    plan: { dailyQuota: 8, startDate: localDateKey(0) },
    progress: {},
    createdAt: now,
    updatedAt: now,
  };
}

const pushTimers = new Map<string, number>();
const syncInFlight = new Map<string, Promise<MemoryDeck[]>>();

function canCloudSyncMemory(ownerKey: string): boolean {
  return Boolean(!IS_PORTABLE_EDITION && ownerKey && ownerKey !== 'guest' && getAuthToken());
}

function mergeProgressMaps(
  a: Record<string, MemoryWordProgress> = {},
  b: Record<string, MemoryWordProgress> = {},
): Record<string, MemoryWordProgress> {
  const out: Record<string, MemoryWordProgress> = { ...a };
  for (const [cardId, pb] of Object.entries(b)) {
    const pa = out[cardId];
    if (!pa) {
      out[cardId] = pb;
      continue;
    }
    const ta = pa.lastReviewedAt || '';
    const tb = pb.lastReviewedAt || '';
    if (tb > ta || (tb === ta && pb.stage > pa.stage)) {
      out[cardId] = pb;
    }
  }
  return out;
}

function isUntouchedDefaultSample(d: MemoryDeck): boolean {
  return (
    d.id === 'deck_sample_academic' &&
    Object.keys(d.progress || {}).length === 0 &&
    (d.updatedAt || '') === (d.createdAt || '')
  );
}

export function schedulePushMemoryDecks(ownerKey: string): void {
  if (!canCloudSyncMemory(ownerKey)) return;
  const existingTimer = pushTimers.get(ownerKey);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }
  const t = window.setTimeout(() => {
    pushTimers.delete(ownerKey);
    if (!canCloudSyncMemory(ownerKey)) return;
    const decks = loadLocalDecksRaw(ownerKey);
    const deleted_ids = loadDeletedTombstones(ownerKey);
    void api
      .putMemoryDecks({ decks, deleted_ids })
      .then((res) => {
        if (Array.isArray(res.deleted_ids)) {
          saveDeletedTombstones(ownerKey, res.deleted_ids);
        }
        if (Array.isArray(res.decks) && res.decks.length > 0) {
          saveDecks(ownerKey, res.decks as MemoryDeck[], true, false);
        }
      })
      .catch(() => {
        // Retry automatically on next sync or mutation
      });
  }, 550);
  pushTimers.set(ownerKey, t);
}

export function loadLocalDecksRaw(ownerKey: string): MemoryDeck[] {
  try {
    const raw = localStorage.getItem(decksStorageKey(ownerKey));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((d) => d && typeof d.id === 'string');
      }
    }
  } catch {
    // ignore corrupted data
  }
  return [];
}

export function saveDecks(
  ownerKey: string,
  decks: MemoryDeck[],
  emitEvent = true,
  pushRemote = true,
): void {
  try {
    localStorage.setItem(decksStorageKey(ownerKey), JSON.stringify(decks));
    if (emitEvent && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEMORY_DECKS_CHANGED_EVENT, { detail: { ownerKey } }));
    }
    if (pushRemote && canCloudSyncMemory(ownerKey)) {
      schedulePushMemoryDecks(ownerKey);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadDecks(ownerKey: string): MemoryDeck[] {
  const existing = loadLocalDecksRaw(ownerKey);
  if (existing.length > 0) {
    return existing;
  }
  const sample = makeDefaultSampleDeck();
  saveDecks(ownerKey, [sample], false, false);
  return [sample];
}

export async function syncMemoryDecksWithServer(ownerKey: string): Promise<MemoryDeck[]> {
  if (!canCloudSyncMemory(ownerKey)) {
    return loadDecks(ownerKey);
  }
  const running = syncInFlight.get(ownerKey);
  if (running) return running;

  const job = (async (): Promise<MemoryDeck[]> => {
    try {
      const srv = await api.getMemoryDecks();
      const localDecks = loadLocalDecksRaw(ownerKey);
      const localDeleted = loadDeletedTombstones(ownerKey);
      const remoteDecks = Array.isArray(srv.decks) ? (srv.decks as MemoryDeck[]) : [];
      const remoteDeleted = Array.isArray(srv.deleted_ids) ? srv.deleted_ids : [];

      const delMap = new Map<string, string>();
      for (const td of [...remoteDeleted, ...localDeleted]) {
        if (!td?.id) continue;
        const prev = delMap.get(td.id) || '';
        if ((td.deleted_at || '') >= prev) {
          delMap.set(td.id, td.deleted_at || new Date().toISOString());
        }
      }

      const deckMap = new Map<string, MemoryDeck>();
      const acceptDeck = (d: MemoryDeck, fromRemote: boolean) => {
        if (!d?.id) return;
        const delAt = delMap.get(d.id);
        if (delAt && (d.updatedAt || '') <= delAt) {
          return;
        }
        if (!fromRemote && srv.initialized && isUntouchedDefaultSample(d) && remoteDecks.length > 0) {
          return;
        }
        const cur = deckMap.get(d.id);
        if (!cur) {
          deckMap.set(d.id, d);
          return;
        }
        const dNewer = (d.updatedAt || '') >= (cur.updatedAt || '');
        const base = dNewer ? d : cur;
        const mergedProgress = mergeProgressMaps(cur.progress, d.progress);
        deckMap.set(d.id, { ...base, progress: mergedProgress });
      };

      for (const rd of remoteDecks) acceptDeck(rd, true);
      for (const ld of localDecks) acceptDeck(ld, false);

      let mergedDecks = Array.from(deckMap.values()).sort((a, b) =>
        (b.updatedAt || '').localeCompare(a.updatedAt || ''),
      );
      const mergedTombstones: MemoryDeletedTombstone[] = Array.from(delMap.entries()).map(
        ([id, deleted_at]) => ({ id, deleted_at }),
      );

      if (mergedDecks.length === 0 && !srv.initialized) {
        mergedDecks = [makeDefaultSampleDeck()];
      }

      const remoteById = new Map<string, MemoryDeck>(remoteDecks.map((d) => [d.id, d]));
      const needsPush =
        !srv.initialized ||
        mergedDecks.some((d) => {
          const r = remoteById.get(d.id);
          return !r || (d.updatedAt || '') > (r.updatedAt || '') || JSON.stringify(d.progress) !== JSON.stringify(r.progress);
        }) ||
        mergedTombstones.length > remoteDeleted.length;

      saveDeletedTombstones(ownerKey, mergedTombstones);
      if (needsPush && mergedDecks.length + mergedTombstones.length > 0) {
        const pushed = await api.putMemoryDecks({ decks: mergedDecks, deleted_ids: mergedTombstones });
        if (Array.isArray(pushed.deleted_ids)) {
          saveDeletedTombstones(ownerKey, pushed.deleted_ids);
        }
        if (Array.isArray(pushed.decks) && pushed.decks.length > 0) {
          mergedDecks = pushed.decks as MemoryDeck[];
        }
      }
      if (mergedDecks.length > 0) {
        saveDecks(ownerKey, mergedDecks, true, false);
      }
      return mergedDecks.length > 0 ? mergedDecks : loadDecks(ownerKey);
    } catch {
      return loadDecks(ownerKey);
    } finally {
      syncInFlight.delete(ownerKey);
    }
  })();

  syncInFlight.set(ownerKey, job);
  return job;
}

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Build practice queue from a deck using either Ebbinghaus plan, random sampling, or explicit target words. */
export function buildPracticeQueue(
  deck: MemoryDeck,
  selectionMode: MemorySelectionMode,
  randomCount: number,
  filterWords?: string[],
): { queue: MemoryCard[]; usedFallbackEarlyReview: boolean } {
  if (!deck || deck.cards.length === 0) {
    return { queue: [], usedFallbackEarlyReview: false };
  }
  if (Array.isArray(filterWords) && filterWords.length > 0) {
    const wanted = new Set(filterWords.map((w) => String(w || '').trim().toLowerCase()).filter(Boolean));
    const matched = deck.cards.filter((c) => wanted.has(c.word.trim().toLowerCase()));
    if (matched.length > 0) {
      return { queue: matched, usedFallbackEarlyReview: false };
    }
  }
  if (selectionMode === 'random') {
    const cnt = Math.min(deck.cards.length, Math.max(1, randomCount || 15));
    return { queue: shuffleArray(deck.cards).slice(0, cnt), usedFallbackEarlyReview: false };
  }
  const today = localDateKey(0);
  const quota = Math.max(1, deck.plan?.dailyQuota || 10);
  const dueCards = deck.cards.filter((c) => {
    const p = deck.progress[c.id];
    return p && p.lastReviewedAt && p.nextReviewDate <= today;
  });
  dueCards.sort((a, b) => {
    const pa = deck.progress[a.id];
    const pb = deck.progress[b.id];
    return (pa?.stage || 0) - (pb?.stage || 0);
  });
  const newCards = deck.cards.filter((c) => {
    const p = deck.progress[c.id];
    return !p || !p.lastReviewedAt;
  });
  const queue = [...dueCards, ...newCards.slice(0, quota)];
  if (queue.length > 0) {
    return { queue, usedFallbackEarlyReview: false };
  }
  const upcoming = [...deck.cards].sort((a, b) => {
    const da = deck.progress[a.id]?.nextReviewDate || '9999';
    const db = deck.progress[b.id]?.nextReviewDate || '9999';
    return da.localeCompare(db);
  });
  return {
    queue: upcoming.slice(0, Math.min(quota, upcoming.length)),
    usedFallbackEarlyReview: true,
  };
}

/** Find a deck by explicit ID or case-insensitive title match. */
export function resolveTargetDeck(
  decks: MemoryDeck[],
  deckId?: string,
  deckTitle?: string,
): MemoryDeck | undefined {
  const idTrim = String(deckId || '').trim();
  if (idTrim) {
    const exact = decks.find((d) => d.id === idTrim);
    if (exact) return exact;
  }
  const titleTrim = String(deckTitle || '').trim().toLowerCase();
  if (titleTrim) {
    const exactTitle = decks.find((d) => d.title.trim().toLowerCase() === titleTrim);
    if (exactTitle) return exactTitle;
    const partialTitle = decks.find((d) => d.title.trim().toLowerCase().includes(titleTrim));
    if (partialTitle) return partialTitle;
  }
  return undefined;
}

/** Build a compact snapshot of user vocabulary decks for AI Assistant context injection. */
export function buildMemoryDecksAISnapshot(ownerKey: string): Record<string, any>[] {
  const decks = loadDecks(ownerKey);
  const today = localDateKey(0);
  return decks.map((deck) => {
    let dueCount = 0;
    let newCount = 0;
    let masteredCount = 0;
    const wrongEntries: Array<{ word: string; meaning: string; wrong: number; correct: number }> = [];
    const colIdx = Math.min(deck.meaningColIdx || 0, Math.max(0, deck.headers.length - 2));

    for (const c of deck.cards) {
      const p = deck.progress[c.id];
      if (!p || !p.lastReviewedAt) {
        newCount++;
      } else {
        if (p.stage >= CURVE_DAYS.length) masteredCount++;
        if (p.nextReviewDate <= today) dueCount++;
        if (p.wrong > 0) {
          wrongEntries.push({
            word: c.word,
            meaning: c.infoCols[colIdx] || c.infoCols.join(' · '),
            wrong: p.wrong,
            correct: p.correct,
          });
        }
      }
    }
    wrongEntries.sort((a, b) => b.wrong - a.wrong || a.correct - b.correct);

    return {
      id: deck.id,
      title: deck.title,
      headers: deck.headers,
      total_words: deck.cards.length,
      daily_quota: Math.max(1, deck.plan?.dailyQuota || 10),
      due_today: dueCount,
      new_remaining: newCount,
      mastered_count: masteredCount,
      wrong_words: wrongEntries.slice(0, 25),
      sample_cards: deck.cards.slice(0, 15).map((c) => ({
        word: c.word,
        info: c.infoCols,
      })),
    };
  });
}

/** Apply a `memory_command` SSE event from Logos AI Assistant into local persistent storage. */
export function applyAssistantMemoryCommand(
  ownerKey: string,
  cmd: Record<string, any>,
): {
  decks: MemoryDeck[];
  targetDeckId?: string;
  shouldOpenTool: boolean;
} {
  const decks = loadDecks(ownerKey);
  const action = String(cmd?.action || '').trim();
  const now = new Date().toISOString();

  if (action === 'create_deck') {
    const title = String(cmd.title || '').trim() || `AI 词表_${formatChinaDate()}`;
    const rawHeaders = Array.isArray(cmd.headers) ? cmd.headers.map((h: any) => String(h || '').trim()) : null;
    const rawRows: string[][] = Array.isArray(cmd.rows)
      ? cmd.rows.map((r: any) => (Array.isArray(r) ? r.map((v: any) => String(v ?? '')) : []))
      : [];
    const parsed = buildMemoryCardsFromRows(rawHeaders, rawRows, 0);
    if (parsed.cards.length === 0) {
      return { decks, shouldOpenTool: false };
    }
    const rawQuota = Number(cmd.daily_quota);
    const quota =
      Number.isFinite(rawQuota) && rawQuota > 0
        ? Math.round(rawQuota)
        : Math.min(20, Math.max(5, Math.min(15, parsed.cards.length)));

    const existing = cmd.overwrite ? resolveTargetDeck(decks, undefined, title) : undefined;
    let next: MemoryDeck[];
    let targetId: string;
    if (existing) {
      targetId = existing.id;
      const updatedDeck: MemoryDeck = {
        ...existing,
        title,
        headers: parsed.headers,
        meaningColIdx: parsed.meaningColIdx,
        cards: parsed.cards,
        plan: { ...existing.plan, dailyQuota: quota },
        progress: {},
        updatedAt: now,
      };
      next = decks.map((d) => (d.id === existing.id ? updatedDeck : d));
    } else {
      targetId = `deck_ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newDeck: MemoryDeck = {
        id: targetId,
        title,
        headers: parsed.headers,
        meaningColIdx: parsed.meaningColIdx,
        cards: parsed.cards,
        plan: { dailyQuota: quota, startDate: localDateKey(0) },
        progress: {},
        createdAt: now,
        updatedAt: now,
      };
      next = [newDeck, ...decks];
    }
    saveDecks(ownerKey, next, true);
    return {
      decks: next,
      targetDeckId: targetId,
      shouldOpenTool: cmd.open_tool !== false,
    };
  }

  if (action === 'update_plan') {
    const target = resolveTargetDeck(decks, cmd.deck_id, cmd.deck_title) || decks[0];
    if (!target) return { decks, shouldOpenTool: false };

    const quotaNum = Number(cmd.daily_quota);
    const nextQuota = Number.isFinite(quotaNum) && quotaNum > 0 ? Math.round(quotaNum) : target.plan.dailyQuota;
    let nextCards = target.cards;

    if (Array.isArray(cmd.append_rows) && cmd.append_rows.length > 0) {
      const parsedExtra = buildMemoryCardsFromRows(target.headers, cmd.append_rows, target.cards.length);
      if (parsedExtra.cards.length > 0) {
        const seen = new Set(target.cards.map((c) => c.word.trim().toLowerCase()));
        const uniqueAdditions = parsedExtra.cards.filter((c) => !seen.has(c.word.trim().toLowerCase()));
        nextCards = [...target.cards, ...uniqueAdditions];
      }
    }

    const updated: MemoryDeck = {
      ...target,
      cards: nextCards,
      plan: {
        ...target.plan,
        dailyQuota: nextQuota,
        ...(cmd.reset_progress ? { startDate: localDateKey(0) } : {}),
      },
      progress: cmd.reset_progress ? {} : target.progress,
      updatedAt: now,
    };
    const next = decks.map((d) => (d.id === target.id ? updated : d));
    saveDecks(ownerKey, next, true);
    return { decks: next, targetDeckId: target.id, shouldOpenTool: false };
  }

  if (action === 'start_practice') {
    const target = resolveTargetDeck(decks, cmd.deck_id, cmd.deck_title) || decks[0];
    return {
      decks,
      targetDeckId: target?.id,
      shouldOpenTool: true,
    };
  }

  return { decks, shouldOpenTool: false };
}

function escapePipeCell(raw: string): string {
  return String(raw || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function serializeDeckToMarkdown(headers: string[], cards: MemoryCard[]): string {
  const safeHeaders = headers.length >= 2 ? headers : ['汉译/释义', '词汇'];
  const headerLine = `| ${safeHeaders.map(escapePipeCell).join(' | ')} |`;
  const sepLine = `| ${safeHeaders.map(() => '---').join(' | ')} |`;
  const rows = cards.map((c) => {
    const infoCount = Math.max(1, safeHeaders.length - 1);
    const cells: string[] = [];
    for (let i = 0; i < infoCount; i++) {
      cells.push(escapePipeCell(c.infoCols[i] || ''));
    }
    cells.push(escapePipeCell(c.word));
    return `| ${cells.join(' | ')} |`;
  });
  return [headerLine, sepLine, ...rows].join('\n');
}

export function mergeEditedDeckContent(
  baseDeck: MemoryDeck,
  nextTitle: string,
  nextHeaders: string[],
  nextMeaningColIdx: number,
  nextCards: MemoryCard[],
): MemoryDeck {
  const cleanHeaders = nextHeaders.map((h, idx) => {
    const t = h.trim();
    if (t) return t;
    return idx === nextHeaders.length - 1 ? '词汇' : `信息 ${idx + 1}`;
  });
  const infoCount = Math.max(1, cleanHeaders.length - 1);
  const clampedMeaningIdx = Math.max(0, Math.min(infoCount - 1, nextMeaningColIdx || 0));

  const oldById = new Map<string, MemoryCard>();
  const oldQueueByWord = new Map<string, MemoryCard[]>();
  for (const c of baseDeck.cards) {
    oldById.set(c.id, c);
    const wk = c.word.trim().toLowerCase();
    if (wk) {
      const list = oldQueueByWord.get(wk) || [];
      list.push(c);
      oldQueueByWord.set(wk, list);
    }
  }

  const usedIds = new Set<string>();
  const finalCards: MemoryCard[] = [];
  const nextProgress: Record<string, MemoryWordProgress> = {};

  nextCards.forEach((raw, idx) => {
    const word = (raw.word || '').trim();
    const infoCols = Array.from({ length: infoCount }, (_, ci) => String(raw.infoCols[ci] || '').trim());
    if (!word || infoCols.every((v) => !v)) return;

    let finalId = '';
    if (raw.id && oldById.has(raw.id) && !usedIds.has(raw.id)) {
      finalId = raw.id;
    } else {
      const matches = oldQueueByWord.get(word.toLowerCase()) || [];
      const unusedMatch = matches.find((m) => !usedIds.has(m.id));
      if (unusedMatch) {
        finalId = unusedMatch.id;
      }
    }
    if (!finalId) {
      const baseSlug = `${word.toLowerCase()}__${idx}`.replace(/[^a-z0-9_\u4e00-\u9fa5]/gi, '').slice(0, 24);
      finalId = `mc_${idx}_${baseSlug}_${Date.now().toString(36).slice(-3)}`;
    }
    usedIds.add(finalId);
    finalCards.push({ id: finalId, word, infoCols });
    if (baseDeck.progress[finalId]) {
      nextProgress[finalId] = baseDeck.progress[finalId];
    }
  });

  return {
    ...baseDeck,
    title: nextTitle.trim() || baseDeck.title,
    headers: cleanHeaders,
    meaningColIdx: clampedMeaningIdx,
    cards: finalCards,
    progress: nextProgress,
    updatedAt: new Date().toISOString(),
  };
}
