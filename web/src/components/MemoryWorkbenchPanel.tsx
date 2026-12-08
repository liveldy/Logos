import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  FileUp,
  HelpCircle,
  Keyboard,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import { storagePrefix } from '../config/edition';
import { Book, DocSummary, Document } from '../types';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import { taskStatus } from '../utils/taskStatus';
import { useDialog } from './DialogContext';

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

const CURVE_DAYS = [1, 2, 4, 7, 15, 30];

const SAMPLE_VOCAB_RAW = `| 汉译 | 音标 | 词汇 |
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

function localDateKey(offsetDays = 0): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (offsetDays !== 0) d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysToDateKey(baseKey: string, days: number): string {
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

function detectMeaningColIndex(headers: string[]): number {
  const infoLen = Math.max(1, headers.length - 1);
  for (let i = 0; i < infoLen; i++) {
    const low = (headers[i] || '').toLowerCase();
    if (/汉译|中文|释义|词义|意思|含义|翻译|meaning|trans|chinese/.test(low)) {
      return i;
    }
  }
  return 0;
}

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

  const dataRows = rawRows.slice(startIdx);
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
    const word = (row[row.length - 1] || '').trim();
    const infoRaw = row.slice(0, row.length - 1);
    while (infoRaw.length < colCount - 1) {
      infoRaw.push('');
    }
    if (!word || infoRaw.every((v) => !v.trim())) {
      skipped++;
      continue;
    }
    const slug = `${word.toLowerCase()}__${i}`;
    cards.push({
      id: `mc_${i}_${slug.replace(/[^a-z0-9_\u4e00-\u9fa5]/gi, '').slice(0, 24)}`,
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

function decksStorageKey(ownerKey: string): string {
  return storagePrefix(`logos_memory_decks_v1_${ownerKey || 'guest'}`);
}

function makeDefaultSampleDeck(): MemoryDeck {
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

function loadDecks(ownerKey: string): MemoryDeck[] {
  try {
    const raw = localStorage.getItem(decksStorageKey(ownerKey));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {}
  const sample = makeDefaultSampleDeck();
  saveDecks(ownerKey, [sample]);
  return [sample];
}

function saveDecks(ownerKey: string, decks: MemoryDeck[]) {
  try {
    localStorage.setItem(decksStorageKey(ownerKey), JSON.stringify(decks));
  } catch {}
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function speakWord(word: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !word.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(word);
    u.lang = /[\u4e00-\u9fa5]/.test(word) ? 'zh-CN' : 'en-US';
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  } catch {}
}

interface ActiveSession {
  deckId: string;
  deckTitle: string;
  selectionMode: MemorySelectionMode;
  method: MemoryPracticeMethod;
  queue: MemoryCard[];
  index: number;
  roundResults: Array<{ card: MemoryCard; ok: boolean }>;
  finished: boolean;
}

interface Props {
  ownerKey?: string;
  docs: DocSummary[];
  books: Book[];
  allowArchivedTools?: boolean;
  onLoadDocContent: (doc: DocSummary) => Promise<Document | null>;
}

export const MemoryWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  docs,
  books,
  allowArchivedTools = false,
  onLoadDocContent,
}) => {
  const dialog = useDialog();
  const [decks, setDecks] = useState<MemoryDeck[]>(() => loadDecks(ownerKey));
  const [activeDeckId, setActiveDeckId] = useState<string>(() => loadDecks(ownerKey)[0]?.id || '');

  // Create / Import modal or drawer toggle
  const [showImport, setShowImport] = useState(false);
  const [importTitle, setImportTitle] = useState('');
  const [importText, setImportText] = useState('');
  const [importDocId, setImportDocId] = useState('');
  const [importingDoc, setImportingDoc] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Study preferences
  const [selectionMode, setSelectionMode] = useState<MemorySelectionMode>('plan');
  const [randomCount, setRandomCount] = useState<number>(15);
  const [practiceMethod, setPracticeMethod] = useState<MemoryPracticeMethod>('dictation');
  const [autoFocusMode, setAutoFocusMode] = useState<boolean>(false);
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [showWordTable, setShowWordTable] = useState<boolean>(false);

  // Active Practice Session state
  const [session, setSession] = useState<ActiveSession | null>(null);
  // Dictation & Copy typing state (letter-by-letter positions in target word)
  const [typedChars, setTypedChars] = useState<string>('');
  const [wrongPulse, setWrongPulse] = useState<boolean>(false);
  const [revealedHintCount, setRevealedHintCount] = useState<number>(0);
  const [cardHadError, setCardHadError] = useState<boolean>(false);
  const [cardSolvedNotice, setCardSolvedNotice] = useState<'ok' | 'revealed' | null>(null);
  const dictationInputRef = useRef<HTMLInputElement>(null);

  // 4-option choice state
  const [choiceOptions, setChoiceOptions] = useState<Array<{ label: string; isCorrect: boolean }>>([]);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState<number | null>(null);

  useEffect(() => {
    const nextDecks = loadDecks(ownerKey);
    setDecks(nextDecks);
    setActiveDeckId(nextDecks[0]?.id || '');
    setSession(null);
  }, [ownerKey]);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === activeDeckId) || decks[0] || null,
    [decks, activeDeckId],
  );

  const availableDocs = useMemo(
    () => (allowArchivedTools ? docs : docs.filter((d) => !isDocEffectivelyArchived(d, books))),
    [docs, books, allowArchivedTools],
  );

  const updateDeck = (deckId: string, updater: (d: MemoryDeck) => MemoryDeck) => {
    setDecks((prev) => {
      const next = prev.map((d) => (d.id === deckId ? updater(d) : d));
      saveDecks(ownerKey, next);
      return next;
    });
  };

  // Ebbinghaus forgetting-curve analytics for active deck
  const planStats = useMemo(() => {
    if (!activeDeck) return null;
    const today = localDateKey(0);
    const total = activeDeck.cards.length;
    const quota = Math.max(1, activeDeck.plan?.dailyQuota || 10);
    let dueCount = 0;
    let newCount = 0;
    let masteredCount = 0;
    let learningCount = 0;

    const forecastMap: Record<string, number> = {};
    for (let i = 0; i < 7; i++) {
      forecastMap[localDateKey(i)] = 0;
    }

    for (const c of activeDeck.cards) {
      const p = activeDeck.progress[c.id];
      if (!p || !p.lastReviewedAt) {
        newCount++;
      } else {
        if (p.stage >= CURVE_DAYS.length) {
          masteredCount++;
        } else {
          learningCount++;
        }
        if (p.nextReviewDate <= today) {
          dueCount++;
          forecastMap[today] = (forecastMap[today] || 0) + 1;
        } else if (forecastMap[p.nextReviewDate] !== undefined) {
          forecastMap[p.nextReviewDate] += 1;
        }
      }
    }

    const totalNewDays = Math.max(1, Math.ceil(total / quota));
    const newTodayCount = Math.min(newCount, quota);
    const schedule7Days = Array.from({ length: 7 }, (_, i) => {
      const dk = localDateKey(i);
      const projectedNew = Math.max(0, Math.min(quota, newCount - i * quota));
      return {
        dayOffset: i,
        dateKey: dk,
        label: i === 0 ? '今天' : i === 1 ? '明天' : `+${i}天`,
        reviewDue: forecastMap[dk] || 0,
        newPlanned: projectedNew,
      };
    });

    return {
      today,
      total,
      quota,
      totalNewDays,
      dueCount,
      newCount,
      newTodayCount,
      masteredCount,
      learningCount,
      schedule7Days,
    };
  }, [activeDeck]);

  const parsedPreview = useMemo(() => {
    if (!importText.trim()) return null;
    return parseVocabularyMultiColumn(importText);
  }, [importText]);

  const handleLoadFromKBDoc = async (docId: string) => {
    setImportDocId(docId);
    if (!docId) return;
    const summary = availableDocs.find((d) => d.id === docId);
    if (!summary) return;
    setImportingDoc(true);
    const tid = taskStatus.start({ title: '导入记忆词表', detail: `正在读取文档《${summary.title}》…` });
    try {
      const full = await onLoadDocContent(summary);
      if (full) {
        if (!importTitle.trim()) setImportTitle(full.title);
        setImportText(full.content || '');
        const parsed = parseVocabularyMultiColumn(full.content || '');
        taskStatus.finish(tid, `已解析 ${parsed.cards.length} 条词汇`);
      } else {
        taskStatus.fail(tid, '无法加载文档正文');
      }
    } catch (e: any) {
      taskStatus.fail(tid, e?.message || '读取文档失败');
      dialog.toast(e?.message || '读取文档失败', 'error');
    } finally {
      setImportingDoc(false);
    }
  };

  const handleImportFile = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const tid = taskStatus.start({ title: '导入词表文件', detail: f.name });
    try {
      const text = await f.text();
      if (!importTitle.trim()) {
        setImportTitle(f.name.replace(/\.(md|markdown|csv|tsv|txt)$/i, ''));
      }
      setImportText(text);
      const parsed = parseVocabularyMultiColumn(text);
      taskStatus.finish(tid, `已解析 ${parsed.cards.length} 条词卡`);
    } catch (e: any) {
      taskStatus.fail(tid, e?.message || '读取文件失败');
      dialog.toast(e?.message || '读取文件失败', 'error');
    }
  };

  const handleSaveNewDeck = () => {
    const parsed = parseVocabularyMultiColumn(importText);
    if (parsed.cards.length === 0) {
      dialog.toast('未解析到有效的双列或多列词汇行（每行至少 2 列，最后一列为词汇）', 'warn');
      return;
    }
    const title = importTitle.trim() || `词表_${new Date().toLocaleDateString()}`;
    const now = new Date().toISOString();
    const newDeck: MemoryDeck = {
      id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      headers: parsed.headers,
      meaningColIdx: parsed.meaningColIdx,
      cards: parsed.cards,
      plan: { dailyQuota: Math.min(20, Math.max(5, Math.min(15, parsed.cards.length))), startDate: localDateKey(0) },
      progress: {},
      createdAt: now,
      updatedAt: now,
    };
    setDecks((prev) => {
      const next = [newDeck, ...prev];
      saveDecks(ownerKey, next);
      return next;
    });
    setActiveDeckId(newDeck.id);
    setShowImport(false);
    setImportTitle('');
    setImportText('');
    setImportDocId('');
    dialog.toast(`已创建词表《${newDeck.title}》（${newDeck.cards.length} 词）`, 'success');
  };

  const handleDeleteDeck = async (deck: MemoryDeck) => {
    if (decks.length <= 1) {
      dialog.toast('至少保留一个词表，可先导入新词表后再删除旧词表', 'warn');
      return;
    }
    const ok = await dialog.confirm({
      title: '删除记忆词表',
      message: `确认删除《${deck.title}》及其全部记忆进度记录？`,
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    setDecks((prev) => {
      const next = prev.filter((d) => d.id !== deck.id);
      saveDecks(ownerKey, next);
      if (activeDeckId === deck.id && next[0]) setActiveDeckId(next[0].id);
      return next;
    });
    if (session?.deckId === deck.id) setSession(null);
  };

  // Helper to build 4 random Chinese translation choices for a target card
  const buildChoiceOptions = (deck: MemoryDeck, target: MemoryCard) => {
    const colIdx = Math.min(deck.meaningColIdx || 0, Math.max(0, target.infoCols.length - 1));
    const correctLabel = (target.infoCols[colIdx] || target.infoCols.join(' · ')).trim() || '(无释义)';
    const pool = Array.from(
      new Set(
        deck.cards
          .filter((c) => c.id !== target.id)
          .map((c) => (c.infoCols[colIdx] || c.infoCols.join(' · ')).trim())
          .filter((txt) => txt && txt !== correctLabel),
      ),
    );
    const distractors = shuffleArray(pool).slice(0, 3);
    return shuffleArray([
      { label: correctLabel, isCorrect: true },
      ...distractors.map((d) => ({ label: d, isCorrect: false })),
    ]);
  };

  const enterFocusFullscreen = (enable: boolean) => {
    setFocusMode(enable);
    if (enable) {
      try {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          void document.documentElement.requestFullscreen().catch(() => {});
        }
      } catch {}
    } else {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          void document.exitFullscreen().catch(() => {});
        }
      } catch {}
    }
  };

  // Sync Escape key exiting focus mode neatly
  useEffect(() => {
    if (!focusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        enterFocusFullscreen(false);
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement && focusMode) {
        // Keep in-app fullscreen overlay if user pressed Esc once from OS fullscreen, or allow clicking exit button
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [focusMode]);

  const prepareCardState = (deck: MemoryDeck, card: MemoryCard | undefined, method: MemoryPracticeMethod) => {
    setTypedChars('');
    setWrongPulse(false);
    setRevealedHintCount(0);
    setCardHadError(false);
    setCardSolvedNotice(null);
    setSelectedChoiceIdx(null);
    if (card && method === 'choice') {
      setChoiceOptions(buildChoiceOptions(deck, card));
    } else {
      setChoiceOptions([]);
    }
    if (card && (method === 'dictation' || method === 'copy')) {
      setTimeout(() => dictationInputRef.current?.focus(), 40);
    }
  };

  const startPracticeSession = (customQueue?: MemoryCard[]) => {
    if (!activeDeck || activeDeck.cards.length === 0) {
      dialog.toast('当前词表为空，请先导入多列词表', 'warn');
      return;
    }

    let queue: MemoryCard[] = [];
    if (customQueue && customQueue.length > 0) {
      queue = [...customQueue];
    } else if (selectionMode === 'random') {
      const cnt = Math.min(activeDeck.cards.length, Math.max(1, randomCount));
      queue = shuffleArray(activeDeck.cards).slice(0, cnt);
    } else {
      const today = localDateKey(0);
      const quota = Math.max(1, activeDeck.plan?.dailyQuota || 10);
      const dueCards = activeDeck.cards.filter((c) => {
        const p = activeDeck.progress[c.id];
        return p && p.lastReviewedAt && p.nextReviewDate <= today;
      });
      // Earliest due & lower stage first
      dueCards.sort((a, b) => {
        const pa = activeDeck.progress[a.id];
        const pb = activeDeck.progress[b.id];
        return (pa.stage || 0) - (pb.stage || 0);
      });
      const newCards = activeDeck.cards.filter((c) => {
        const p = activeDeck.progress[c.id];
        return !p || !p.lastReviewedAt;
      });
      const selectedNew = newCards.slice(0, quota);
      queue = [...dueCards, ...selectedNew];
      if (queue.length === 0) {
        // Fallback when all cards are reviewed ahead of schedule: offer early review batch
        const upcoming = [...activeDeck.cards].sort((a, b) => {
          const da = activeDeck.progress[a.id]?.nextReviewDate || '9999';
          const db = activeDeck.progress[b.id]?.nextReviewDate || '9999';
          return da.localeCompare(db);
        });
        queue = upcoming.slice(0, Math.min(quota, upcoming.length));
        dialog.toast(`今日计划已完成，已自动加载最近待巩固的 ${queue.length} 词`, 'info');
      }
    }

    const nextSess: ActiveSession = {
      deckId: activeDeck.id,
      deckTitle: activeDeck.title,
      selectionMode,
      method: practiceMethod,
      queue,
      index: 0,
      roundResults: [],
      finished: false,
    };
    setSession(nextSess);
    prepareCardState(activeDeck, queue[0], practiceMethod);
    if (autoFocusMode) {
      enterFocusFullscreen(true);
    }
  };

  const recordCardOutcome = (card: MemoryCard, isCorrect: boolean) => {
    if (!activeDeck) return;
    const today = localDateKey(0);
    updateDeck(activeDeck.id, (deck) => {
      const prev = deck.progress[card.id] || { stage: 0, nextReviewDate: today, correct: 0, wrong: 0 };
      const nextStage = isCorrect ? Math.min(CURVE_DAYS.length, (prev.stage || 0) + 1) : 0;
      const intervalDays = isCorrect ? CURVE_DAYS[Math.max(0, nextStage - 1)] : 1;
      return {
        ...deck,
        updatedAt: new Date().toISOString(),
        progress: {
          ...deck.progress,
          [card.id]: {
            stage: nextStage,
            nextReviewDate: addDaysToDateKey(today, intervalDays),
            lastReviewedAt: new Date().toISOString(),
            correct: prev.correct + (isCorrect ? 1 : 0),
            wrong: prev.wrong + (isCorrect ? 0 : 1),
          },
        },
      };
    });
  };

  const advanceNextCard = (passedOk: boolean) => {
    if (!session || !activeDeck) return;
    const curCard = session.queue[session.index];
    if (!curCard) return;

    recordCardOutcome(curCard, passedOk);
    const nextResults = [...session.roundResults, { card: curCard, ok: passedOk }];
    const nextIdx = session.index + 1;
    if (nextIdx >= session.queue.length) {
      setSession({
        ...session,
        roundResults: nextResults,
        finished: true,
      });
      return;
    }
    const nextSess: ActiveSession = {
      ...session,
      index: nextIdx,
      roundResults: nextResults,
    };
    setSession(nextSess);
    prepareCardState(activeDeck, session.queue[nextIdx], session.method);
  };

  // Auto-skip separator chars (space/hyphen/apostrophe) for dictation & copy convenience
  const normalizeTypingChar = (targetWord: string, currentTyped: string, inputChar: string): { nextTyped: string; matched: boolean; completed: boolean } => {
    let pos = currentTyped.length;
    let built = currentTyped;
    while (pos < targetWord.length && /[\s\-']/u.test(targetWord[pos])) {
      built += targetWord[pos];
      pos++;
    }
    if (pos >= targetWord.length) {
      return { nextTyped: built, matched: true, completed: true };
    }
    const expected = targetWord[pos];
    if (inputChar.toLowerCase() === expected.toLowerCase()) {
      built += expected;
      pos++;
      while (pos < targetWord.length && /[\s\-']/u.test(targetWord[pos])) {
        built += targetWord[pos];
        pos++;
      }
      return { nextTyped: built, matched: true, completed: built.length >= targetWord.length };
    }
    return { nextTyped: built, matched: false, completed: false };
  };

  const handleTypingChange = (nextVal: string) => {
    if (!session || session.finished || cardSolvedNotice) return;
    const card = session.queue[session.index];
    if (!card) return;
    if (nextVal.length < typedChars.length) {
      setTypedChars(nextVal);
      return;
    }
    const added = nextVal.slice(typedChars.length);
    let working = typedChars;
    for (const ch of added) {
      if (ch === ' ' && /[\s\-']/.test(card.word[working.length] || '')) continue;
      const step = normalizeTypingChar(card.word, working, ch);
      if (step.matched) {
        working = step.nextTyped;
        setTypedChars(working);
        if (step.completed) {
          setCardSolvedNotice('ok');
          speakWord(card.word);
          const cleanPass = !cardHadError && revealedHintCount === 0;
          setTimeout(() => advanceNextCard(cleanPass), 520);
          break;
        }
      } else {
        setCardHadError(true);
        setWrongPulse(true);
        setTimeout(() => setWrongPulse(false), 320);
        break;
      }
    }
  };

  const handleRevealFullWord = () => {
    if (!session || session.finished || cardSolvedNotice) return;
    const card = session.queue[session.index];
    if (!card) return;
    setCardHadError(true);
    setTypedChars(card.word);
    setCardSolvedNotice('revealed');
    speakWord(card.word);
  };

  const handleSelectChoice = (idx: number) => {
    if (!session || session.finished || selectedChoiceIdx !== null) return;
    const card = session.queue[session.index];
    const opt = choiceOptions[idx];
    if (!card || !opt) return;
    setSelectedChoiceIdx(idx);
    speakWord(card.word);
    setTimeout(() => {
      advanceNextCard(opt.isCorrect);
    }, opt.isCorrect ? 520 : 1200);
  };

  // Numeric shortcuts 1..4 in Choice mode
  useEffect(() => {
    if (!session || session.finished || session.method !== 'choice' || selectedChoiceIdx !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= choiceOptions.length) {
        e.preventDefault();
        handleSelectChoice(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, choiceOptions, selectedChoiceIdx]);

  const currentCard = session && !session.finished ? session.queue[session.index] : null;
  const infoHeaders = activeDeck ? activeDeck.headers.slice(0, Math.max(1, activeDeck.headers.length - 1)) : [];

  const renderPracticeContent = () => {
    if (!session || !activeDeck) return null;

    if (session.finished) {
      const okCount = session.roundResults.filter((r) => r.ok).length;
      const wrongCards = session.roundResults.filter((r) => !r.ok).map((r) => r.card);
      const pct = session.roundResults.length > 0 ? Math.round((okCount / session.roundResults.length) * 100) : 0;
      return (
        <div className="memory-stage-card">
          <CheckCircle2 size={38} color="var(--ok)" />
          <h3 style={{ margin: '8px 0 4px' }}>本轮记忆完成</h3>
          <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
            共练习 <strong>{session.roundResults.length}</strong> 词 · 一次通过 <strong>{okCount}</strong> 词 · 准确率{' '}
            <strong style={{ color: 'var(--accent)' }}>{pct}%</strong>
          </div>
          {wrongCards.length > 0 && (
            <div className="memory-wrong-summary">
              <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 6 }}>需加强词汇（{wrongCards.length} 词）</div>
              <div className="memory-wrong-list">
                {wrongCards.map((c) => (
                  <div key={c.id} className="memory-wrong-item">
                    <strong className="mono">{c.word}</strong>
                    <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                      {c.infoCols[activeDeck.meaningColIdx || 0] || c.infoCols.join(' · ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 10 }}>
            {wrongCards.length > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => startPracticeSession(wrongCards)}
              >
                <RotateCcw size={14} /> 错词再练一轮 ({wrongCards.length})
              </button>
            )}
            <button type="button" className="btn" onClick={() => startPracticeSession()}>
              <RefreshCw size={14} /> 再来一轮
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setSession(null);
                if (focusMode) enterFocusFullscreen(false);
              }}
            >
              返回词表设置
            </button>
          </div>
        </div>
      );
    }

    if (!currentCard) return null;

    const methodLabel =
      session.method === 'dictation' ? '词汇默写' : session.method === 'copy' ? '词汇复写' : '汉译选择';

    return (
      <div className="memory-practice-wrap">
        <div className="memory-practice-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-ok">{methodLabel}</span>
            <span className="badge">{session.selectionMode === 'plan' ? '计划曲线' : '随机选词'}</span>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              第 <strong>{session.index + 1}</strong> / {session.queue.length} 词
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => enterFocusFullscreen(!focusMode)}
              title={focusMode ? '退出专注模式 (Esc)' : '进入全屏专注模式'}
            >
              {focusMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              <span>{focusMode ? '退出专注' : '专注模式'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSession(null);
                if (focusMode) enterFocusFullscreen(false);
              }}
            >
              结束本轮
            </button>
          </div>
        </div>

        <div className="memory-progress-bar">
          <div
            className="memory-progress-fill"
            style={{ width: `${Math.round(((session.index + (cardSolvedNotice ? 1 : 0)) / Math.max(1, session.queue.length)) * 100)}%` }}
          />
        </div>

        <div className="memory-stage-card">
          {(session.method === 'dictation' || session.method === 'copy') && (
            <>
              <div className="memory-info-grid">
                {currentCard.infoCols.map((val, cIdx) => (
                  <div key={cIdx} className="memory-info-row">
                    <span className="memory-info-label">{infoHeaders[cIdx] || `信息 ${cIdx + 1}`}</span>
                    <span className="memory-info-val">{val || '—'}</span>
                  </div>
                ))}
              </div>

              {session.method === 'copy' && (
                <div className="memory-copy-prompt">
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>提示词汇（请照写一遍）</span>
                  <strong className="mono memory-copy-word">{currentCard.word}</strong>
                  <button
                    type="button"
                    className="btn btn-xs btn-icon-only"
                    onClick={() => speakWord(currentCard.word)}
                    title="朗读词汇"
                  >
                    <Volume2 size={13} />
                  </button>
                </div>
              )}

              <div
                className={`memory-letter-slots ${wrongPulse ? 'is-shake' : ''} ${cardSolvedNotice === 'ok' ? 'is-ok' : ''}`}
                onClick={() => dictationInputRef.current?.focus()}
                title="点击后直接键盘逐字母输入"
              >
                {Array.from(currentCard.word).map((targetCh, idx) => {
                  const isSep = /[\s\-']/u.test(targetCh);
                  const typedCh = typedChars[idx];
                  const isActive = idx === typedChars.length && !cardSolvedNotice;
                  const showHint = !typedCh && idx < revealedHintCount;
                  return (
                    <span
                      key={idx}
                      className={`memory-letter-slot ${isSep ? 'is-sep' : ''} ${typedCh ? 'is-filled' : ''} ${isActive ? 'is-active' : ''} ${cardSolvedNotice === 'revealed' ? 'is-revealed' : ''}`}
                    >
                      {isSep ? targetCh : typedCh || (showHint ? targetCh : '')}
                    </span>
                  );
                })}
              </div>

              <div style={{ width: 'min(420px, 100%)', display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
                <input
                  ref={dictationInputRef}
                  className="input mono memory-hidden-input"
                  value={typedChars}
                  onChange={(e) => handleTypingChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && cardSolvedNotice === 'revealed') {
                      e.preventDefault();
                      advanceNextCard(false);
                    }
                  }}
                  placeholder={session.method === 'dictation' ? '依次打出字母进行默写…' : '照上方提示逐字母复写…'}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {session.method === 'dictation' && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setCardHadError(true);
                          setRevealedHintCount((c) => Math.min(currentCard.word.length, Math.max(c + 1, typedChars.length + 1)));
                          dictationInputRef.current?.focus();
                        }}
                      >
                        <HelpCircle size={13} /> 提示一个字母
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => speakWord(currentCard.word)}
                      >
                        <Volume2 size={13} /> 发音提示
                      </button>
                    </>
                  )}
                  {!cardSolvedNotice ? (
                    <button type="button" className="btn btn-sm" onClick={handleRevealFullWord}>
                      <Eye size={13} /> 查看完整拼写
                    </button>
                  ) : cardSolvedNotice === 'revealed' ? (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => advanceNextCard(false)}>
                      记住并进入下一词 →
                    </button>
                  ) : null}
                </div>
              </div>
            </>
          )}

          {session.method === 'choice' && (
            <>
              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>请选择对应的正确汉译（支持键盘按 1–4 选择）</div>
                <div className="memory-choice-word-row">
                  <strong className="mono memory-choice-word">{currentCard.word}</strong>
                  <button
                    type="button"
                    className="btn btn-sm btn-icon-only"
                    onClick={() => speakWord(currentCard.word)}
                    title="发音"
                  >
                    <Volume2 size={14} />
                  </button>
                </div>
                {currentCard.infoCols.length > 1 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                    {currentCard.infoCols.map((val, cIdx) => {
                      if (cIdx === (activeDeck.meaningColIdx || 0) || !val.trim()) return null;
                      return (
                        <span key={cIdx} className="badge">
                          {infoHeaders[cIdx]}: {val}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="memory-choice-grid">
                {choiceOptions.map((opt, idx) => {
                  const chosen = selectedChoiceIdx === idx;
                  const showState = selectedChoiceIdx !== null;
                  const stateCls = showState
                    ? opt.isCorrect
                      ? 'is-correct'
                      : chosen
                        ? 'is-wrong'
                        : 'is-dim'
                    : '';
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={selectedChoiceIdx !== null}
                      className={`memory-choice-btn ${stateCls}`}
                      onClick={() => handleSelectChoice(idx)}
                    >
                      <span className="memory-choice-key">{idx + 1}</span>
                      <span style={{ flex: 1, textAlign: 'left' }}>{opt.label}</span>
                      {showState && opt.isCorrect && <Check size={15} color="var(--ok)" />}
                      {showState && chosen && !opt.isCorrect && <XCircle size={15} color="var(--danger)" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={focusMode ? 'memory-focus-fullscreen' : 'memory-panel-root'}>
      {session ? (
        renderPracticeContent()
      ) : (
        <div className="memory-setup-layout">
          <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Brain size={16} color="var(--accent)" />
                <strong>词汇记忆库</strong>
                {activeDeck && <span className="badge">{activeDeck.cards.length} 词</span>}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={() => setShowWordTable((v) => !v)}>
                  <Eye size={13} /> {showWordTable ? '收起词表' : '查看词表'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setShowImport((v) => !v)}
                >
                  <Plus size={13} /> {showImport ? '关闭导入' : '导入/新建词表'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="select"
                style={{ flex: 1, minWidth: 200 }}
                value={activeDeck?.id || ''}
                onChange={(e) => setActiveDeckId(e.target.value)}
              >
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.cards.length} 词)
                  </option>
                ))}
              </select>
              {activeDeck && activeDeck.headers.length >= 3 && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>汉译列：</span>
                  <select
                    className="select"
                    style={{ width: 'auto', minWidth: 110 }}
                    value={activeDeck.meaningColIdx || 0}
                    onChange={(e) => {
                      const idx = Number(e.target.value) || 0;
                      updateDeck(activeDeck.id, (d) => ({ ...d, meaningColIdx: idx }));
                    }}
                  >
                    {infoHeaders.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {activeDeck && decks.length > 1 && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => void handleDeleteDeck(activeDeck)}
                  title="删除当前词表"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>

            {showImport && (
              <div className="memory-import-box">
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                  支持 <strong>Markdown 表格 / TSV / CSV / 竖线分隔</strong> 的多列列表（至少两列）：前若干列为信息列（汉译、音标等），
                  <strong>最后一列必须为词汇列</strong>。
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 180 }}
                    value={importTitle}
                    onChange={(e) => setImportTitle(e.target.value)}
                    placeholder="词表名称（例如：四级核心词表）"
                  />
                  <select
                    className="select"
                    style={{ flex: 1, minWidth: 180 }}
                    value={importDocId}
                    disabled={importingDoc}
                    onChange={(e) => void handleLoadFromKBDoc(e.target.value)}
                  >
                    <option value="">从知识库文档导入…</option>
                    {availableDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <FileUp size={13} /> 上传文件
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      if (!importTitle.trim()) setImportTitle('学术词汇演示表');
                      setImportText(SAMPLE_VOCAB_RAW);
                    }}
                  >
                    <Sparkles size={13} /> 填入示例
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    hidden
                    accept=".md,.markdown,.csv,.tsv,.txt"
                    onChange={(e) => {
                      void handleImportFile(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>
                <textarea
                  className="textarea mono"
                  rows={6}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder={`| 汉译 | 音标 | 词汇 |\n| --- | --- | --- |\n| 实证的 | /ɪmˈpɪrɪkəl/ | empirical |\n| 范式 | /ˈpærədaɪm/ | paradigm |`}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {parsedPreview
                      ? `已识别 ${parsedPreview.cards.length} 条词卡 · ${parsedPreview.headers.length} 列（信息列：${parsedPreview.headers.slice(0, -1).join(' / ')} → 词汇列：${parsedPreview.headers[parsedPreview.headers.length - 1]}）`
                      : '粘贴或导入文本后将实时预览解析结果'}
                  </span>
                  <button type="button" className="btn btn-sm btn-primary" onClick={handleSaveNewDeck}>
                    <Check size={13} /> 确认保存词表
                  </button>
                </div>
              </div>
            )}

            {showWordTable && activeDeck && (
              <div className="memory-table-preview">
                <table>
                  <thead>
                    <tr>
                      {activeDeck.headers.map((h, i) => (
                        <th key={i}>{h}</th>
                      ))}
                      <th>记忆阶段</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeDeck.cards.slice(0, 80).map((c) => {
                      const pr = activeDeck.progress[c.id];
                      const stageTxt = !pr || !pr.lastReviewedAt ? '新词' : pr.stage >= CURVE_DAYS.length ? '已掌握' : `阶段 ${pr.stage}`;
                      return (
                        <tr key={c.id}>
                          {c.infoCols.map((v, i) => (
                            <td key={i}>{v}</td>
                          ))}
                          <td className="mono" style={{ fontWeight: 600 }}>{c.word}</td>
                          <td><span className="badge">{stageTxt}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {activeDeck.cards.length > 80 && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '6px 8px' }}>
                    仅预览前 80 词（共 {activeDeck.cards.length} 词）
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Selection Strategy + Multi-Day Memory Curve Plan */}
          <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong>1. 选词方法与多天记忆计划</strong>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${selectionMode === 'plan' ? 'btn-primary' : ''}`}
                onClick={() => setSelectionMode('plan')}
              >
                <Calendar size={14} /> 计划选词（记忆曲线）
              </button>
              <button
                type="button"
                className={`btn btn-sm ${selectionMode === 'random' ? 'btn-primary' : ''}`}
                onClick={() => setSelectionMode('random')}
              >
                <Shuffle size={14} /> 随机选词
              </button>
            </div>

            {selectionMode === 'random' ? (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>每轮随机抽取数量：</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, activeDeck?.cards.length || 200)}
                  className="input"
                  style={{ width: 92 }}
                  value={randomCount}
                  onChange={(e) => setRandomCount(Math.max(1, Number(e.target.value) || 10))}
                />
                {[5, 10, 20, 30].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`btn btn-xs ${randomCount === n ? 'btn-primary' : ''}`}
                    onClick={() => setRandomCount(n)}
                  >
                    {n} 词
                  </button>
                ))}
              </div>
            ) : activeDeck && planStats ? (
              <div className="memory-plan-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                    <span style={{ color: 'var(--text-muted)' }}>每次/每日计划新学数量：</span>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, activeDeck.cards.length)}
                      className="input"
                      style={{ width: 88 }}
                      value={planStats.quota}
                      onChange={(e) => {
                        const q = Math.max(1, Math.min(500, Number(e.target.value) || 10));
                        updateDeck(activeDeck.id, (d) => ({
                          ...d,
                          plan: { ...d.plan, dailyQuota: q, startDate: d.plan?.startDate || localDateKey(0) },
                        }));
                      }}
                    />
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      预计新词完成周期：{planStats.totalNewDays} 天 · 曲线间隔 1/2/4/7/15/30 天
                    </span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => {
                      updateDeck(activeDeck.id, (d) => ({
                        ...d,
                        progress: {},
                        plan: { ...d.plan, startDate: localDateKey(0) },
                      }));
                      dialog.toast('已重置本词表记忆曲线进度，今天将重新开始第 1 天计划', 'info');
                    }}
                  >
                    <RotateCcw size={12} /> 重置计划进度
                  </button>
                </div>

                <div className="memory-plan-metrics">
                  <div className="memory-metric">
                    <span className="memory-metric-num" style={{ color: 'var(--accent)' }}>{planStats.dueCount}</span>
                    <span className="memory-metric-label">今日到期复习</span>
                  </div>
                  <div className="memory-metric">
                    <span className="memory-metric-num">{planStats.newTodayCount}</span>
                    <span className="memory-metric-label">今日计划新学</span>
                  </div>
                  <div className="memory-metric">
                    <span className="memory-metric-num">{planStats.newCount}</span>
                    <span className="memory-metric-label">剩余未学新词</span>
                  </div>
                  <div className="memory-metric">
                    <span className="memory-metric-num" style={{ color: 'var(--ok)' }}>{planStats.masteredCount}</span>
                    <span className="memory-metric-label">已完成记忆曲线</span>
                  </div>
                </div>

                <div className="memory-curve-days">
                  {planStats.schedule7Days.map((day) => (
                    <div key={day.dateKey} className={`memory-curve-day ${day.dayOffset === 0 ? 'is-today' : ''}`}>
                      <div style={{ fontWeight: 600, fontSize: 11.5 }}>{day.label}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{day.dateKey.slice(5)}</div>
                      <div style={{ fontSize: 11.5, marginTop: 3 }}>
                        复 <strong>{day.reviewDue}</strong> · 新 <strong>{day.newPlanned}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Memory Practice Mode & Launch */}
          <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong>2. 记忆方法与专注模式</strong>
            <div className="memory-method-cards">
              <button
                type="button"
                className={`memory-method-card ${practiceMethod === 'dictation' ? 'active' : ''}`}
                onClick={() => setPracticeMethod('dictation')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
                  <Keyboard size={14} /> 词汇默写
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'left' }}>
                  根据信息列内容（汉译、音标等）逐字母输入拼写默写
                </div>
              </button>
              <button
                type="button"
                className={`memory-method-card ${practiceMethod === 'copy' ? 'active' : ''}`}
                onClick={() => setPracticeMethod('copy')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
                  <BookOpen size={14} /> 词汇复写
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'left' }}>
                  展示信息列与目标词汇提示，逐字母对照抄写强化记忆
                </div>
              </button>
              <button
                type="button"
                className={`memory-method-card ${practiceMethod === 'choice' ? 'active' : ''}`}
                onClick={() => setPracticeMethod('choice')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
                  <Sparkles size={14} /> 汉译选择
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'left' }}>
                  显示目标词汇，从 4 个随机选项中选择正确的汉译释义
                </div>
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 4 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoFocusMode}
                  onChange={(e) => setAutoFocusMode(e.target.checked)}
                />
                <Maximize2 size={14} color="var(--accent)" />
                <span>开启专注模式（进入全屏无干扰记忆界面）</span>
              </label>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => startPracticeSession()}
                disabled={!activeDeck || activeDeck.cards.length === 0}
              >
                <Play size={14} /> 开始记忆练习
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
