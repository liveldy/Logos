import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  FileUp,
  Keyboard,
  Maximize2,
  Minimize2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import { CustomSelect } from './CustomSelect';
import { DictionaryLookupView } from './DictionaryLookupView';
import { Book, DocSummary, Document } from '../types';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import {
  addDaysToDateKey,
  buildPracticeQueue,
  CURVE_DAYS,
  loadDecks,
  localDateKey,
  MEMORY_DECKS_CHANGED_EVENT,
  MemoryCard,
  MemoryDeck,
  MemoryPlanConfig,
  MemoryPracticeMethod,
  MemorySelectionMode,
  MemoryWordProgress,
  mergeEditedDeckContent,
  parseVocabularyMultiColumn,
  recordDeletedDecks,
  resolveTargetDeck,
  SAMPLE_VOCAB_RAW,
  saveDecks,
  serializeDeckToMarkdown,
  shuffleArray,
  syncMemoryDecksWithServer,
} from '../utils/memoryStore';
import { taskStatus } from '../utils/taskStatus';
import { playWordPronunciation } from '../utils/wordAudio';
import { useDialog } from './DialogContext';
import { useI18n } from '../i18n';

export type {
  MemoryCard,
  MemoryDeck,
  MemoryPlanConfig,
  MemoryPracticeMethod,
  MemorySelectionMode,
  MemoryWordProgress,
};
export { parseVocabularyMultiColumn };

function speakWord(word: string) {
  playWordPronunciation(word);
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
  isMobileDevice?: boolean;
  docs: DocSummary[];
  books: Book[];
  allowArchivedTools?: boolean;
  onLoadDocContent: (doc: DocSummary) => Promise<Document | null>;
  aiCommand?: { cmd: Record<string, any>; nonce: number } | null;
  onSendToAssistant?: (prompt: string) => void;
}

const MOBILE_ALPHA_ROWS: readonly string[][] = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

const SEPARATOR_CHAR_RE = /[\s\-'\.,/()]/u;

function stripLatinAccents(ch: string): string {
  return ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function detectMobileKeyboardNeeded(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 768 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches && window.innerWidth <= 960);
}

export const MemoryWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  isMobileDevice,
  docs,
  books,
  allowArchivedTools = false,
  onLoadDocContent,
  aiCommand,
  onSendToAssistant,
}) => {
  const dialog = useDialog();
  const { tx } = useI18n();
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
  const [showEditDeck, setShowEditDeck] = useState<boolean>(false);
  const [editMode, setEditMode] = useState<'table' | 'text'>('table');
  const [editTitle, setEditTitle] = useState<string>('');
  const [editHeaders, setEditHeaders] = useState<string[]>(() => [tx('汉译', 'Meaning'), tx('词汇', 'Word')]);
  const [editMeaningColIdx, setEditMeaningColIdx] = useState<number>(0);
  const [editCards, setEditCards] = useState<MemoryCard[]>([]);
  const [editBulkText, setEditBulkText] = useState<string>('');
  const [editFilter, setEditFilter] = useState<string>('');

  // Active Practice Session state
  const [session, setSession] = useState<ActiveSession | null>(null);
  // Single word box typing state (positions in target word)
  const [typedChars, setTypedChars] = useState<string>('');
  const typedCharsRef = useRef<string>('');
  const [wrongPulse, setWrongPulse] = useState<boolean>(false);
  const [flashHint, setFlashHint] = useState<{ index: number; char: string; nonce: number } | null>(null);
  const flashHintTimerRef = useRef<number | null>(null);
  const cardMistakeCountRef = useRef<number>(0);
  const [cardSolvedNotice, setCardSolvedNotice] = useState<'ok' | 'revealed' | null>(null);

  // Mobile custom 26-letter keyboard visibility
  const [detectedMobile, setDetectedMobile] = useState<boolean>(() => detectMobileKeyboardNeeded());
  const useCustomAlphaKeyboard = Boolean(isMobileDevice ?? detectedMobile);

  // 4-option choice state
  const [choiceOptions, setChoiceOptions] = useState<Array<{ label: string; isCorrect: boolean }>>([]);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState<number | null>(null);
  const [wrongChoiceIndices, setWrongChoiceIndices] = useState<number[]>([]);

  // Oxford & Collins Dictionary Lookup Drawer/Modal state
  const [dictModalOpen, setDictModalOpen] = useState<boolean>(false);
  const [dictQueryWord, setDictQueryWord] = useState<string>('');
  const [quickDictInput, setQuickDictInput] = useState<string>('');

  useEffect(() => {
    const syncMob = () => setDetectedMobile(detectMobileKeyboardNeeded());
    window.addEventListener('resize', syncMob);
    return () => {
      window.removeEventListener('resize', syncMob);
      if (flashHintTimerRef.current) {
        window.clearTimeout(flashHintTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const nextDecks = loadDecks(ownerKey);
    setDecks(nextDecks);
    setActiveDeckId(nextDecks[0]?.id || '');
    setSession(null);
    if (ownerKey && ownerKey !== 'guest') {
      void syncMemoryDecksWithServer(ownerKey);
    }
  }, [ownerKey]);

  const lastAiNonceRef = useRef<number>(0);

  // Sync external mutations dispatched from Logos Assistant tool events
  useEffect(() => {
    const onChanged = (e: Event) => {
      const ev = e as CustomEvent<{ ownerKey?: string }>;
      if (ev.detail?.ownerKey && ev.detail.ownerKey !== ownerKey) return;
      const latest = loadDecks(ownerKey);
      setDecks(latest);
      setActiveDeckId((prev) => (latest.some((d) => d.id === prev) ? prev : latest[0]?.id || ''));
    };
    window.addEventListener(MEMORY_DECKS_CHANGED_EVENT, onChanged as EventListener);
    return () => window.removeEventListener(MEMORY_DECKS_CHANGED_EVENT, onChanged as EventListener);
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
        label: i === 0 ? tx('今天', 'Today') : i === 1 ? tx('明天', 'Tomorrow') : tx('+{{n}}天', '+{{n}}d', { n: i }),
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

  const parsedEditBulkPreview = useMemo(() => {
    if (!editBulkText.trim()) return null;
    return parseVocabularyMultiColumn(editBulkText);
  }, [editBulkText]);

  const openEditDeck = (deck: MemoryDeck) => {
    setEditTitle(deck.title);
    setEditHeaders([...deck.headers]);
    setEditMeaningColIdx(deck.meaningColIdx || 0);
    setEditCards(deck.cards.map((c) => ({ ...c, infoCols: [...c.infoCols] })));
    setEditBulkText(serializeDeckToMarkdown(deck.headers, deck.cards));
    setEditFilter('');
    setEditMode('table');
    setShowImport(false);
    setShowWordTable(false);
    setShowEditDeck(true);
  };

  const switchDeckEditMode = (nextMode: 'table' | 'text') => {
    if (nextMode === editMode) return;
    if (nextMode === 'text') {
      setEditBulkText(serializeDeckToMarkdown(editHeaders, editCards));
      setEditMode('text');
    } else {
      const parsed = parseVocabularyMultiColumn(editBulkText);
      if (parsed.cards.length > 0 || !editBulkText.trim()) {
        if (parsed.headers.length >= 2) {
          setEditHeaders(parsed.headers);
          setEditMeaningColIdx(parsed.meaningColIdx);
          setEditCards(parsed.cards);
        }
      }
      setEditMode('table');
    }
  };

  const handleAddEditInfoCol = () => {
    const insertAt = Math.max(0, editHeaders.length - 1);
    const nextHeaders = [...editHeaders];
    nextHeaders.splice(insertAt, 0, tx('信息 {{n}}', 'Info {{n}}', { n: insertAt + 1 }));
    setEditHeaders(nextHeaders);
    setEditCards((prev) =>
      prev.map((c) => {
        const nextCols = [...c.infoCols];
        nextCols.splice(insertAt, 0, '');
        return { ...c, infoCols: nextCols };
      }),
    );
  };

  const handleRemoveEditInfoCol = (colIdx: number) => {
    if (editHeaders.length <= 2 || colIdx >= editHeaders.length - 1) return;
    setEditHeaders((prev) => prev.filter((_, i) => i !== colIdx));
    setEditCards((prev) => prev.map((c) => ({ ...c, infoCols: c.infoCols.filter((_, i) => i !== colIdx) })));
    setEditMeaningColIdx((prev) => {
      if (prev === colIdx) return 0;
      return prev > colIdx ? prev - 1 : prev;
    });
  };

  const handleAddEditRow = () => {
    const infoLen = Math.max(1, editHeaders.length - 1);
    const id = `new_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    setEditFilter('');
    setEditCards((prev) => [...prev, { id, word: '', infoCols: Array(infoLen).fill('') }]);
  };

  const handleSaveEditedDeck = () => {
    if (!activeDeck) return;
    let nextHeaders = editHeaders;
    let nextMeaning = editMeaningColIdx;
    let nextCards = editCards;
    if (editMode === 'text') {
      const parsed = parseVocabularyMultiColumn(editBulkText);
      if (parsed.cards.length === 0) {
        dialog.toast(tx('批量文本中未识别到有效的双列或多列词汇行（每行至少 2 列，最后一列为词汇）', 'No valid multi-column word rows found (at least 2 columns per row, word in last column)'), 'warn');
        return;
      }
      nextHeaders = parsed.headers;
      nextMeaning = parsed.meaningColIdx;
      nextCards = parsed.cards;
    }
    const merged = mergeEditedDeckContent(activeDeck, editTitle, nextHeaders, nextMeaning, nextCards);
    if (merged.cards.length === 0) {
      dialog.toast(tx('至少需要保留一条同时包含信息列和目标词汇的词条', 'At least one entry with both info and word is required'), 'warn');
      return;
    }
    updateDeck(activeDeck.id, () => merged);
    setShowEditDeck(false);
    dialog.toast(tx('已保存词表《{{title}}》（共 {{count}} 词）', 'Saved deck "{{title}}" ({{count}} words)', { title: merged.title, count: merged.cards.length }), 'success');
  };

  const handleLoadFromKBDoc = async (docId: string) => {
    setImportDocId(docId);
    if (!docId) return;
    const summary = availableDocs.find((d) => d.id === docId);
    if (!summary) return;
    setImportingDoc(true);
    const tid = taskStatus.start({ title: tx('导入记忆词表', 'Import Memory Deck'), detail: tx('正在读取文档《{{title}}》…', 'Reading "{{title}}"...', { title: summary.title }) });
    try {
      const full = await onLoadDocContent(summary);
      if (full) {
        if (!importTitle.trim()) setImportTitle(full.title);
        setImportText(full.content || '');
        const parsed = parseVocabularyMultiColumn(full.content || '');
        taskStatus.finish(tid, tx('已解析 {{count}} 条词汇', 'Parsed {{count}} words', { count: parsed.cards.length }));
      } else {
        taskStatus.fail(tid, summary.locked ? tx('文档已设置密码锁定，请先解锁', 'Document is password locked; unlock first') : tx('无法加载文档正文', 'Failed to load document'));
      }
    } catch (e: any) {
      taskStatus.fail(tid, e?.message || tx('读取文档失败', 'Failed to read document'));
      dialog.toast(e?.message || tx('读取文档失败', 'Failed to read document'), 'error');
    } finally {
      setImportingDoc(false);
    }
  };

  const handleImportFile = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const tid = taskStatus.start({ title: tx('导入词表文件', 'Import Deck File'), detail: f.name });
    try {
      const text = await f.text();
      if (!importTitle.trim()) {
        setImportTitle(f.name.replace(/\.(md|markdown|csv|tsv|txt)$/i, ''));
      }
      setImportText(text);
      const parsed = parseVocabularyMultiColumn(text);
      taskStatus.finish(tid, tx('已解析 {{count}} 条词卡', 'Parsed {{count}} cards', { count: parsed.cards.length }));
    } catch (e: any) {
      taskStatus.fail(tid, e?.message || tx('读取文件失败', 'Failed to read file'));
      dialog.toast(e?.message || tx('读取文件失败', 'Failed to read file'), 'error');
    }
  };

  const handleSaveNewDeck = () => {
    const parsed = parseVocabularyMultiColumn(importText);
    if (parsed.cards.length === 0) {
      dialog.toast(tx('未解析到有效的双列或多列词汇行（每行至少 2 列，最后一列为词汇）', 'No valid multi-column word rows found (min 2 columns, word last)'), 'warn');
      return;
    }
    const title = importTitle.trim() || `${tx('词表', 'Deck')}_${new Date().toLocaleDateString()}`;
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
    dialog.toast(tx('已创建词表《{{title}}》（{{count}} 词）', 'Created deck "{{title}}" ({{count}} words)', { title: newDeck.title, count: newDeck.cards.length }), 'success');
  };

  const handleDeleteDeck = async (deck: MemoryDeck) => {
    if (decks.length <= 1) {
      dialog.toast(tx('至少保留一个词表，可先导入新词表后再删除旧词表', 'Keep at least one deck; import a new deck before deleting this one'), 'warn');
      return;
    }
    const ok = await dialog.confirm({
      title: tx('删除记忆词表', 'Delete Deck'),
      message: tx('确认删除《{{title}}》及其全部记忆进度记录？', 'Delete "{{title}}" and all its study progress?', { title: deck.title }),
      confirmText: tx('确认删除', 'Delete'),
      danger: true,
    });
    if (!ok) return;
    setDecks((prev) => {
      recordDeletedDecks(ownerKey, [deck.id]);
      const next = prev.filter((d) => d.id !== deck.id);
      saveDecks(ownerKey, next);
      if (activeDeckId === deck.id && next[0]) setActiveDeckId(next[0].id);
      return next;
    });
    if (session?.deckId === deck.id) setSession(null);
  };

  // Helper to build 4 random translation choices for a target card
  const buildChoiceOptions = (deck: MemoryDeck, target: MemoryCard) => {
    const colIdx = Math.min(deck.meaningColIdx || 0, Math.max(0, target.infoCols.length - 1));
    const correctLabel = (target.infoCols[colIdx] || target.infoCols.join(' · ')).trim() || tx('(无释义)', '(No definition)');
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
    if (flashHintTimerRef.current) {
      window.clearTimeout(flashHintTimerRef.current);
      flashHintTimerRef.current = null;
    }
    typedCharsRef.current = '';
    cardMistakeCountRef.current = 0;
    setTypedChars('');
    setWrongPulse(false);
    setFlashHint(null);
    setCardSolvedNotice(null);
    setSelectedChoiceIdx(null);
    setWrongChoiceIndices([]);
    if (card && method === 'choice') {
      setChoiceOptions(buildChoiceOptions(deck, card));
    } else {
      setChoiceOptions([]);
    }
  };

  const startPracticeForDeck = (
    deck: MemoryDeck,
    selMode: MemorySelectionMode,
    meth: MemoryPracticeMethod,
    count: number,
    wantFocus: boolean,
    customQueue?: MemoryCard[],
    filterWords?: string[],
  ) => {
    if (!deck || deck.cards.length === 0) {
      dialog.toast(tx('当前词表为空，请先导入多列词表', 'Deck is empty. Import words first.'), 'warn');
      return;
    }

    let queue: MemoryCard[] = [];
    let usedFallback = false;
    if (customQueue && customQueue.length > 0) {
      queue = [...customQueue];
    } else {
      const built = buildPracticeQueue(deck, selMode, count, filterWords);
      queue = built.queue;
      usedFallback = built.usedFallbackEarlyReview;
      if (usedFallback && queue.length > 0) {
        dialog.toast(tx('今日计划已完成，已自动加载最近待巩固的 {{count}} 词', 'Today\'s plan complete! Loaded {{count}} review word(s).', { count: queue.length }), 'info');
      }
    }

    if (queue.length === 0) {
      dialog.toast(tx('未匹配到可练习词汇', 'No practice words matched'), 'warn');
      return;
    }

    const nextSess: ActiveSession = {
      deckId: deck.id,
      deckTitle: deck.title,
      selectionMode: selMode,
      method: meth,
      queue,
      index: 0,
      roundResults: [],
      finished: false,
    };
    setActiveDeckId(deck.id);
    setSelectionMode(selMode);
    setPracticeMethod(meth);
    setSession(nextSess);
    prepareCardState(deck, queue[0], meth);
    if (wantFocus) {
      enterFocusFullscreen(true);
    }
  };

  const startPracticeSession = (customQueue?: MemoryCard[]) => {
    if (!activeDeck) {
      dialog.toast(tx('当前词表为空，请先导入多列词表', 'Deck is empty. Import words first.'), 'warn');
      return;
    }
    startPracticeForDeck(activeDeck, selectionMode, practiceMethod, randomCount, autoFocusMode, customQueue);
  };

  useEffect(() => {
    if (!aiCommand || !aiCommand.nonce || aiCommand.nonce === lastAiNonceRef.current) return;
    lastAiNonceRef.current = aiCommand.nonce;
    const cmd = aiCommand.cmd || {};
    const action = String(cmd.action || '').trim();
    const latestDecks = loadDecks(ownerKey);
    setDecks(latestDecks);

    if (action === 'create_deck') {
      const created = resolveTargetDeck(latestDecks, undefined, String(cmd.title || ''));
      if (created) {
        setActiveDeckId(created.id);
        setSession(null);
      }
      return;
    }
    if (action === 'update_plan') {
      const updated = resolveTargetDeck(latestDecks, cmd.deck_id, cmd.deck_title);
      if (updated) {
        setActiveDeckId(updated.id);
      }
      return;
    }
    if (action === 'start_practice') {
      const target =
        resolveTargetDeck(latestDecks, cmd.deck_id, cmd.deck_title) ||
        latestDecks.find((d) => d.id === activeDeckId) ||
        latestDecks[0];
      if (!target) return;
      const sel: MemorySelectionMode = cmd.selection_mode === 'random' ? 'random' : 'plan';
      const meth: MemoryPracticeMethod =
        cmd.method === 'copy' || cmd.method === 'choice' ? cmd.method : 'dictation';
      const cnt = Number(cmd.count) > 0 ? Math.round(Number(cmd.count)) : randomCount;
      if (Number(cmd.count) > 0) setRandomCount(cnt);
      const wantFocus = typeof cmd.focus_mode === 'boolean' ? cmd.focus_mode : autoFocusMode;
      const words = Array.isArray(cmd.words) ? cmd.words.map((w: any) => String(w || '')) : undefined;
      startPracticeForDeck(target, sel, meth, cnt, wantFocus, undefined, words);
    }
  }, [aiCommand, ownerKey]);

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

  // Auto-skip separator chars (space/hyphen/apostrophe/punctuation) for dictation & copy convenience
  const normalizeTypingChar = (
    targetWord: string,
    currentTyped: string,
    inputChar: string,
  ): { nextTyped: string; matched: boolean; completed: boolean; expectedPos: number; expectedChar: string } => {
    let pos = currentTyped.length;
    let built = currentTyped;
    while (pos < targetWord.length && SEPARATOR_CHAR_RE.test(targetWord[pos])) {
      built += targetWord[pos];
      pos++;
    }
    if (pos >= targetWord.length) {
      return { nextTyped: built, matched: true, completed: true, expectedPos: pos, expectedChar: '' };
    }
    const expected = targetWord[pos];
    const normInput = stripLatinAccents(inputChar).toLowerCase();
    const normExp = stripLatinAccents(expected).toLowerCase();
    if (normInput === normExp) {
      built += expected;
      pos++;
      while (pos < targetWord.length && SEPARATOR_CHAR_RE.test(targetWord[pos])) {
        built += targetWord[pos];
        pos++;
      }
      return {
        nextTyped: built,
        matched: true,
        completed: built.length >= targetWord.length,
        expectedPos: pos,
        expectedChar: expected,
      };
    }
    return {
      nextTyped: built,
      matched: false,
      completed: false,
      expectedPos: pos,
      expectedChar: expected,
    };
  };

  const triggerSlotFlashHint = (slotIndex: number, expectedChar: string) => {
    if (flashHintTimerRef.current) {
      window.clearTimeout(flashHintTimerRef.current);
      flashHintTimerRef.current = null;
    }
    setFlashHint({ index: slotIndex, char: expectedChar, nonce: Date.now() });
    flashHintTimerRef.current = window.setTimeout(() => {
      setFlashHint(null);
      flashHintTimerRef.current = null;
    }, 700);
  };

  const handleLetterInput = (rawChar: string) => {
    if (!session || session.finished || cardSolvedNotice) return;
    if (session.method !== 'dictation' && session.method !== 'copy') return;
    const card = session.queue[session.index];
    if (!card) return;

    const currentTyped = typedCharsRef.current;
    if (rawChar === ' ' && SEPARATOR_CHAR_RE.test(card.word[currentTyped.length] || '')) return;

    const step = normalizeTypingChar(card.word, currentTyped, rawChar);
    if (step.matched) {
      typedCharsRef.current = step.nextTyped;
      setTypedChars(step.nextTyped);
      setFlashHint(null);
      if (flashHintTimerRef.current) {
        window.clearTimeout(flashHintTimerRef.current);
        flashHintTimerRef.current = null;
      }
      if (step.completed) {
        setCardSolvedNotice('ok');
        speakWord(card.word);
        const passedOk = cardMistakeCountRef.current < 2;
        setTimeout(() => advanceNextCard(passedOk), 520);
      }
    } else {
      cardMistakeCountRef.current += 1;
      setWrongPulse(true);
      window.setTimeout(() => setWrongPulse(false), 320);
      triggerSlotFlashHint(step.expectedPos, step.expectedChar);
    }
  };

  // Physical keyboard typing directly into the single top word box (desktop / external keyboard)
  useEffect(() => {
    if (!session || session.finished || dictModalOpen) return;
    if (session.method !== 'dictation' && session.method !== 'copy') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tgt = e.target as HTMLElement | null;
      if (
        tgt instanceof HTMLInputElement ||
        tgt instanceof HTMLTextAreaElement ||
        tgt?.isContentEditable
      ) {
        return;
      }
      if (cardSolvedNotice === 'revealed') {
        if (e.key === 'Enter') {
          e.preventDefault();
          advanceNextCard(false);
        }
        return;
      }
      if (cardSolvedNotice) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        let next = typedCharsRef.current.slice(0, -1);
        const curCard = session.queue[session.index];
        while (next.length > 0 && curCard && SEPARATOR_CHAR_RE.test(curCard.word[next.length - 1] || '')) {
          next = next.slice(0, -1);
        }
        typedCharsRef.current = next;
        setTypedChars(next);
        return;
      }

      if (/^[a-zA-Z0-9]$/.test(e.key)) {
        e.preventDefault();
        handleLetterInput(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleRevealFullWord = () => {
    if (!session || session.finished || cardSolvedNotice) return;
    const card = session.queue[session.index];
    if (!card) return;
    cardMistakeCountRef.current = Math.max(2, cardMistakeCountRef.current + 1);
    typedCharsRef.current = card.word;
    setTypedChars(card.word);
    setFlashHint(null);
    setCardSolvedNotice('revealed');
    speakWord(card.word);
  };

  const handleSelectChoice = (idx: number) => {
    if (!session || session.finished || selectedChoiceIdx !== null) return;
    if (wrongChoiceIndices.includes(idx)) return;
    const card = session.queue[session.index];
    const opt = choiceOptions[idx];
    if (!card || !opt) return;

    if (opt.isCorrect) {
      setSelectedChoiceIdx(idx);
      speakWord(card.word);
      const passedOk = cardMistakeCountRef.current < 2;
      window.setTimeout(() => {
        advanceNextCard(passedOk);
      }, 520);
      return;
    }

    cardMistakeCountRef.current += 1;
    setWrongChoiceIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));

    if (cardMistakeCountRef.current < 2) {
      // First wrong choice gets a forgiveness pass: highlight wrong option and let user retry once
      setWrongPulse(true);
      window.setTimeout(() => setWrongPulse(false), 320);
      return;
    }

    // 2nd+ wrong choice counts as wrong word
    setSelectedChoiceIdx(idx);
    speakWord(card.word);
    window.setTimeout(() => {
      advanceNextCard(false);
    }, 1200);
  };

  const openDictionaryForWord = (w: string) => {
    const clean = (w || '').trim();
    setDictQueryWord(clean);
    setDictModalOpen(true);
  };

  const handleAddWordFromDictionary = (word: string, meaning: string, phonetic: string) => {
    if (!activeDeck) return;
    const cleanWord = word.trim();
    if (!cleanWord) return;
    if (activeDeck.cards.some((c) => c.word.toLowerCase() === cleanWord.toLowerCase())) {
      dialog.toast(tx('词汇「{{word}}」已在《{{title}}》词表中', '"{{word}}" is already in "{{title}}"', { word: cleanWord, title: activeDeck.title }), 'info');
      return;
    }
    const infoLen = Math.max(1, activeDeck.headers.length - 1);
    const infoCols = Array.from({ length: infoLen }, (_, i) => {
      if (i === (activeDeck.meaningColIdx || 0)) return meaning || '—';
      const hdr = (activeDeck.headers[i] || '').toLowerCase();
      if (/音标|phon|ipa/.test(hdr)) return phonetic || '';
      return '';
    });
    if (!infoCols.some((x) => x.trim()) && infoLen > 0) {
      infoCols[0] = meaning || cleanWord;
    }
    const newCard: MemoryCard = {
      id: `dict_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      word: cleanWord,
      infoCols,
    };
    updateDeck(activeDeck.id, (d) => ({
      ...d,
      updatedAt: new Date().toISOString(),
      cards: [newCard, ...d.cards],
    }));
    dialog.toast(tx('已将「{{word}}」加入词表《{{title}}》', 'Added "{{word}}" to "{{title}}"', { word: cleanWord, title: activeDeck.title }), 'success');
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
          <h3 style={{ margin: '8px 0 4px' }}>{tx('本轮记忆完成', 'Session Complete')}</h3>
          <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
            {tx('共练习 ', 'Practiced ')}<strong>{session.roundResults.length}</strong>{tx(' 词 · 一次通过 ', ' words · First-try ')}<strong>{okCount}</strong>{tx(' 词 · 准确率 ', ' · Accuracy ')}
            <strong style={{ color: 'var(--accent)' }}>{pct}%</strong>
          </div>
          {wrongCards.length > 0 && (
            <div className="memory-wrong-summary">
              <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 6 }}>{tx('需加强词汇（{{count}} 词）', 'Needs Review ({{count}})', { count: wrongCards.length })}</div>
              <div className="memory-wrong-list">
                {wrongCards.map((c) => (
                  <div key={c.id} className="memory-wrong-item">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong className="mono">{c.word}</strong>
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => openDictionaryForWord(c.word)}
                        title={tx('在牛津与柯林斯词典中查询', 'Look up in Oxford & Collins')}
                      >
                        <BookOpen size={11} /> {tx('词典', 'Dict')}
                      </button>
                    </div>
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
                <RotateCcw size={14} /> {tx('错词再练一轮 ({{count}})', 'Retry Missed ({{count}})', { count: wrongCards.length })}
              </button>
            )}
            {wrongCards.length > 0 && onSendToAssistant && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const list = wrongCards
                    .map((c) => `- ${c.word}（${c.infoCols[activeDeck.meaningColIdx || 0] || c.infoCols.join(' · ')}）`)
                    .join('\n');
                  if (focusMode) enterFocusFullscreen(false);
                  onSendToAssistant(
                    `我在记忆词表《${activeDeck.title}》本轮练习中错记了以下 ${wrongCards.length} 个词汇，请为我梳理词根词缀或高效助记法，并可根据需要帮我安排一轮错词专项练习：\n${list}`,
                  );
                }}
              >
                <Sparkles size={14} /> {tx('AI 错词助记', 'AI Mnemonic Review')}
              </button>
            )}
            <button type="button" className="btn" onClick={() => startPracticeSession()}>
              <RefreshCw size={14} /> {tx('再来一轮', 'Practice Again')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setSession(null);
                if (focusMode) enterFocusFullscreen(false);
              }}
            >
              {tx('返回词表设置', 'Back to Setup')}
            </button>
          </div>
        </div>
      );
    }

    if (!currentCard) return null;

    const methodLabel =
      session.method === 'dictation' ? tx('词汇默写', 'Dictation') : session.method === 'copy' ? tx('词汇复写', 'Copy Spelling') : tx('汉译选择', 'Meaning Choice');

    return (
      <div className="memory-practice-wrap">
        <div className="memory-practice-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-ok">{methodLabel}</span>
            <span className="badge">{session.selectionMode === 'plan' ? tx('计划曲线', 'Spaced Plan') : tx('随机选词', 'Random')}</span>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              {tx('第 {{cur}} / {{total}} 词', 'Word {{cur}} / {{total}}', { cur: session.index + 1, total: session.queue.length })}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => enterFocusFullscreen(!focusMode)}
              title={focusMode ? tx('退出专注模式 (Esc)', 'Exit Focus Mode (Esc)') : tx('进入全屏专注模式', 'Enter Focus Mode')}
            >
              {focusMode ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              <span>{focusMode ? tx('退出专注', 'Exit Focus') : tx('专注模式', 'Focus Mode')}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSession(null);
                if (focusMode) enterFocusFullscreen(false);
              }}
            >
              {tx('结束本轮', 'End Session')}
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
                    <span className="memory-info-label">{infoHeaders[cIdx] || tx('信息 {{n}}', 'Info {{n}}', { n: cIdx + 1 })}</span>
                    <span className="memory-info-val">{val || '—'}</span>
                  </div>
                ))}
              </div>

              {session.method === 'copy' && (
                <div className="memory-copy-prompt">
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('提示词汇（请照写一遍）', 'Reference Word (type below)')}</span>
                  <strong className="mono memory-copy-word">{currentCard.word}</strong>
                  <button
                    type="button"
                    className="btn btn-xs btn-icon-only"
                    onClick={() => speakWord(currentCard.word)}
                    title={tx('朗读词汇', 'Pronounce')}
                  >
                    <Volume2 size={13} />
                  </button>
                </div>
              )}

              <div
                className={`memory-letter-slots ${wrongPulse ? 'is-shake' : ''} ${cardSolvedNotice === 'ok' ? 'is-ok' : ''}`}
                aria-label={tx('当前词汇输入格', 'Word spelling input')}
              >
                {Array.from(currentCard.word).map((targetCh, idx) => {
                  const isSep = SEPARATOR_CHAR_RE.test(targetCh);
                  const typedCh = typedChars[idx];
                  const isActive = idx === typedChars.length && !cardSolvedNotice;
                  const isFlash = !typedCh && flashHint?.index === idx;
                  return (
                    <span
                      key={isFlash ? `${idx}-f-${flashHint?.nonce}` : idx}
                      className={`memory-letter-slot ${isSep ? 'is-sep' : ''} ${typedCh ? 'is-filled' : ''} ${isActive ? 'is-active' : ''} ${isFlash ? 'is-flash-hint' : ''} ${cardSolvedNotice === 'revealed' ? 'is-revealed' : ''}`}
                    >
                      {isSep ? targetCh : typedCh || (isFlash ? flashHint?.char : '')}
                    </span>
                  );
                })}
              </div>

              <div className="memory-practice-controls">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {session.method === 'dictation' && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => speakWord(currentCard.word)}
                    >
                      <Volume2 size={13} /> {tx('发音提示', 'Pronounce')}
                    </button>
                  )}
                  {(session.method === 'copy' || Boolean(cardSolvedNotice)) && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => openDictionaryForWord(currentCard.word)}
                    >
                      <BookOpen size={13} /> {tx('牛津·柯林斯词典', 'Dictionary')}
                    </button>
                  )}
                  {!cardSolvedNotice ? (
                    <button type="button" className="btn btn-sm" onClick={handleRevealFullWord}>
                      <Eye size={13} /> {tx('查看完整拼写', 'Reveal Spelling')}
                    </button>
                  ) : cardSolvedNotice === 'revealed' ? (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => advanceNextCard(false)}>
                      {tx('记住并进入下一词 →', 'Got it, Next →')}
                    </button>
                  ) : null}
                </div>

                {useCustomAlphaKeyboard && !cardSolvedNotice && (
                  <div className="memory-alpha-keyboard" role="group" aria-label={tx('26字母拼写键盘', 'A-Z Letter Keyboard')}>
                    {MOBILE_ALPHA_ROWS.map((row, rIdx) => (
                      <div key={rIdx} className="memory-alpha-row">
                        {row.map((letter) => (
                          <button
                            key={letter}
                            type="button"
                            className="memory-alpha-key"
                            onPointerDown={(e) => {
                              if (e.pointerType === 'mouse' && e.button !== 0) return;
                              e.preventDefault();
                              handleLetterInput(letter);
                            }}
                            onClick={(e) => {
                              if (e.detail === 0) handleLetterInput(letter);
                            }}
                          >
                            {letter.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {session.method === 'choice' && (
            <>
              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('请选择对应的正确汉译（支持键盘按 1–4 选择）', 'Choose the matching meaning (keys 1-4)')}</div>
                <div className="memory-choice-word-row">
                  <strong className="mono memory-choice-word">{currentCard.word}</strong>
                  <button
                    type="button"
                    className="btn btn-sm btn-icon-only"
                    onClick={() => speakWord(currentCard.word)}
                    title={tx('发音', 'Pronounce')}
                  >
                    <Volume2 size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => openDictionaryForWord(currentCard.word)}
                    title={tx('查询牛津与柯林斯词典释义', 'Look up in Oxford & Collins')}
                  >
                    <BookOpen size={13} /> {tx('词典', 'Dict')}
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

              <div className={`memory-choice-grid ${wrongPulse ? 'is-shake' : ''}`}>
                {choiceOptions.map((opt, idx) => {
                  const chosen = selectedChoiceIdx === idx;
                  const triedWrong = wrongChoiceIndices.includes(idx);
                  const showState = selectedChoiceIdx !== null;
                  const stateCls = showState
                    ? opt.isCorrect
                      ? 'is-correct'
                      : chosen || triedWrong
                        ? 'is-wrong'
                        : 'is-dim'
                    : triedWrong
                      ? 'is-wrong'
                      : '';
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={selectedChoiceIdx !== null || triedWrong}
                      className={`memory-choice-btn ${stateCls}`}
                      onClick={() => handleSelectChoice(idx)}
                    >
                      <span className="memory-choice-key">{idx + 1}</span>
                      <span style={{ flex: 1, textAlign: 'left' }}>{opt.label}</span>
                      {showState && opt.isCorrect && <Check size={15} color="var(--ok)" />}
                      {(triedWrong || (showState && chosen && !opt.isCorrect)) && <XCircle size={15} color="var(--danger)" />}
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
                <strong>{tx('词汇记忆库', 'Vocabulary Memory')}</strong>
                {activeDeck && <span className="badge">{activeDeck.cards.length} {tx('词', 'words')}</span>}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {onSendToAssistant && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      onSendToAssistant(
                        activeDeck
                          ? `请查看我的记忆词表（当前词表《${activeDeck.title}》，共 ${activeDeck.cards.length} 词）。帮我分析学习进度、生成新的多列词汇表（如需要可先询问我主题和每日计划量），或帮我启动今日记忆练习。`
                          : '请用记忆工具为我生成一份多列词汇表并制定多天记忆计划（请先询问我目标语言、主题和每日词数）。',
                      )
                    }
                    title={tx('让 Logos AI 助手帮你生成多列词表、调整记忆曲线或分析错词', 'Ask AI to generate word lists or adjust study plan')}
                  >
                    <Sparkles size={13} /> {tx('AI 制表与规划', 'AI Deck & Plan')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setShowEditDeck(false);
                    setShowWordTable((v) => !v);
                  }}
                >
                  <Eye size={13} /> {showWordTable ? tx('收起词表', 'Hide Words') : tx('查看词表', 'View Words')}
                </button>
                {activeDeck && (
                  <button
                    type="button"
                    className={`btn btn-sm ${showEditDeck ? 'btn-primary' : ''}`}
                    onClick={() => {
                      if (showEditDeck) setShowEditDeck(false);
                      else openEditDeck(activeDeck);
                    }}
                  >
                    <Pencil size={13} /> {showEditDeck ? tx('收起编辑', 'Close Editor') : tx('编辑词表', 'Edit Deck')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    setShowEditDeck(false);
                    setShowImport((v) => !v);
                  }}
                >
                  <Plus size={13} /> {showImport ? tx('关闭导入', 'Close Import') : tx('导入/新建词表', 'Import / New')}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <CustomSelect
                className="select"
                style={{ flex: 1, minWidth: 200 }}
                sheetTitle={tx('选择记忆词表', 'Select Deck')}
                value={activeDeck?.id || ''}
                onChange={(e) => {
                  setActiveDeckId(e.target.value);
                  setShowEditDeck(false);
                }}
              >
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.cards.length} {tx('词', 'words')})
                  </option>
                ))}
              </CustomSelect>
              {activeDeck && activeDeck.headers.length >= 3 && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{tx('汉译列：', 'Meaning Col:')}</span>
                  <CustomSelect
                    className="select"
                    style={{ width: 'auto', minWidth: 110 }}
                    sheetTitle={tx('选择汉译列', 'Select Meaning Column')}
                    value={String(activeDeck.meaningColIdx || 0)}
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
                  </CustomSelect>
                </label>
              )}
              {activeDeck && decks.length > 1 && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => void handleDeleteDeck(activeDeck)}
                  title={tx('删除当前词表', 'Delete Current Deck')}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>

            {/* Oxford & Collins Quick Dictionary Bar */}
            <form
              className="memory-dict-bar"
              onSubmit={(e) => {
                e.preventDefault();
                openDictionaryForWord(quickDictInput || activeDeck?.cards[0]?.word || '');
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 220px', minWidth: 0 }}>
                <BookOpen size={14} color="var(--accent)" style={{ flexShrink: 0 }} />
                <input
                  type="text"
                  className="input"
                  value={quickDictInput}
                  onChange={(e) => setQuickDictInput(e.target.value)}
                  placeholder={tx('牛津 · 柯林斯词典查词（输入单词回车全面解析）…', 'Search Oxford & Collins dictionary (press Enter)...')}
                />
              </div>
              <button type="submit" className="btn btn-sm btn-primary">
                <Search size={13} /> {tx('词典查询', 'Look Up')}
              </button>
            </form>

            {showImport && (
              <div className="memory-import-box">
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                  {tx('支持 Markdown 表格 / TSV / CSV / 竖线分隔 的多列列表（至少两列）：前若干列为信息列（汉译、音标等），最后一列必须为词汇列。', 'Supports Markdown tables / TSV / CSV / pipe-delimited multi-column lists (at least 2 columns; target word in the last column).')}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 180 }}
                    value={importTitle}
                    onChange={(e) => setImportTitle(e.target.value)}
                    placeholder={tx('词表名称（例如：四级核心词表）', 'Deck title (e.g., Core Academic Vocabulary)')}
                  />
                  <CustomSelect
                    className="select"
                    style={{ flex: 1, minWidth: 180 }}
                    sheetTitle={tx('从知识库文档导入词表', 'Import Deck from Library Doc')}
                    value={importDocId}
                    disabled={importingDoc}
                    onChange={(e) => void handleLoadFromKBDoc(e.target.value)}
                  >
                    <option value="">{tx('从知识库文档导入…', 'Import from Library doc...')}</option>
                    {availableDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </CustomSelect>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <FileUp size={13} /> {tx('上传文件', 'Upload File')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      if (!importTitle.trim()) setImportTitle(tx('学术词汇演示表', 'Academic Sample Deck'));
                      setImportText(SAMPLE_VOCAB_RAW);
                    }}
                  >
                    <Sparkles size={13} /> {tx('填入示例', 'Load Sample')}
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
                  placeholder={`| ${tx('汉译', 'Meaning')} | ${tx('音标', 'IPA')} | ${tx('词汇', 'Word')} |\n| --- | --- | --- |\n| 实证的 | /ɪmˈpɪrɪkəl/ | empirical |\n| 范式 | /ˈpærədaɪm/ | paradigm |`}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {parsedPreview
                      ? tx('已识别 {{cards}} 条词卡 · {{cols}} 列（信息列：{{info}} → 词汇列：{{word}}）', 'Detected {{cards}} cards · {{cols}} columns ({{info}} -> {{word}})', {
                          cards: parsedPreview.cards.length,
                          cols: parsedPreview.headers.length,
                          info: parsedPreview.headers.slice(0, -1).join(' / '),
                          word: parsedPreview.headers[parsedPreview.headers.length - 1],
                        })
                      : tx('粘贴或导入文本后将实时预览解析结果', 'Paste or import text to preview')}
                  </span>
                  <button type="button" className="btn btn-sm btn-primary" onClick={handleSaveNewDeck}>
                    <Check size={13} /> {tx('确认保存词表', 'Save Deck')}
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
                      <th>{tx('记忆阶段', 'Stage')}</th>
                      <th style={{ width: 62 }}>{tx('词典', 'Dict')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeDeck.cards.slice(0, 80).map((c) => {
                      const pr = activeDeck.progress[c.id];
                      const stageTxt = !pr || !pr.lastReviewedAt ? tx('新词', 'New') : pr.stage >= CURVE_DAYS.length ? tx('已掌握', 'Mastered') : tx('阶段 {{n}}', 'Stage {{n}}', { n: pr.stage });
                      return (
                        <tr key={c.id}>
                          {c.infoCols.map((v, i) => (
                            <td key={i}>{v}</td>
                          ))}
                          <td className="mono" style={{ fontWeight: 600 }}>{c.word}</td>
                          <td><span className="badge">{stageTxt}</span></td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-xs"
                              onClick={() => openDictionaryForWord(c.word)}
                              title={tx('在牛津与柯林斯词典中查询 {{word}}', 'Look up {{word}}', { word: c.word })}
                            >
                              {tx('查询', 'Look up')}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {activeDeck.cards.length > 80 && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '6px 8px' }}>
                    {tx('仅预览前 80 词（共 {{count}} 词）', 'Showing first 80 of {{count}} words', { count: activeDeck.cards.length })}
                  </div>
                )}
              </div>
            )}

            {showEditDeck && activeDeck && (
              <div className="memory-edit-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6, flex: '1 1 220px', alignItems: 'center' }}>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{tx('词表名称', 'Deck Name')}</span>
                    <input
                      className="input"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder={tx('词表名称', 'Deck Name')}
                    />
                  </div>
                  <div style={{ display: 'inline-flex', background: 'var(--bg)', padding: 2, borderRadius: 8, border: '1px solid var(--border)' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${editMode === 'table' ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => switchDeckEditMode('table')}
                    >
                      {tx('表格逐行编辑', 'Table Editor')}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${editMode === 'text' ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => switchDeckEditMode('text')}
                    >
                      {tx('批量文本编辑', 'Bulk Text')}
                    </button>
                  </div>
                </div>

                {editMode === 'table' ? (
                  <>
                    <div className="memory-edit-cols-bar">
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('列结构（末列为目标词汇）：', 'Columns (target word last):')}</span>
                      {editHeaders.map((hdr, ci) => {
                        const isLast = ci === editHeaders.length - 1;
                        return (
                          <div key={ci} className="memory-edit-col-pill">
                            <input
                              className="input"
                              style={{ width: 90, padding: '3px 6px', fontSize: 12 }}
                              value={hdr}
                              onChange={(e) =>
                                setEditHeaders((prev) => prev.map((x, idx) => (idx === ci ? e.target.value : x)))
                              }
                              aria-label={isLast ? tx('词汇列名', 'Word column') : tx('信息列 {{n}}', 'Info col {{n}}', { n: ci + 1 })}
                            />
                            {isLast ? (
                              <span className="badge badge-ok" style={{ fontSize: 10 }}>{tx('词汇列', 'Word')}</span>
                            ) : (
                              <>
                                {editHeaders.length >= 3 && (
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${editMeaningColIdx === ci ? 'btn-primary' : ''}`}
                                    style={{ padding: '1px 5px', fontSize: 10 }}
                                    onClick={() => setEditMeaningColIdx(ci)}
                                    title={tx('设为汉译选择依据列', 'Set as meaning column for choices')}
                                  >
                                    {editMeaningColIdx === ci ? tx('汉译列', 'Meaning') : tx('设汉译', 'Set Meaning')}
                                  </button>
                                )}
                                {editHeaders.length > 2 && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger"
                                    style={{ padding: '1px 5px', fontSize: 10 }}
                                    onClick={() => handleRemoveEditInfoCol(ci)}
                                    title={tx('移除该信息列', 'Remove column')}
                                  >
                                    ×
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                      <button type="button" className="btn btn-sm" onClick={handleAddEditInfoCol}>
                        <Plus size={12} /> {tx('信息列', 'Add Col')}
                      </button>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 200px', maxWidth: 300 }}>
                        <Search size={13} color="var(--text-muted)" />
                        <input
                          className="input"
                          style={{ padding: '4px 8px', fontSize: 12 }}
                          value={editFilter}
                          onChange={(e) => setEditFilter(e.target.value)}
                          placeholder={tx('筛选词条…', 'Filter entries...')}
                        />
                      </div>
                      <button type="button" className="btn btn-sm" onClick={handleAddEditRow}>
                        <Plus size={13} /> {tx('添加词条', 'Add Row')}
                      </button>
                    </div>

                    <div className="memory-table-preview memory-edit-table-wrap">
                      <table>
                        <thead>
                          <tr>
                            {editHeaders.map((h, i) => (
                              <th key={i}>{h || (i === editHeaders.length - 1 ? tx('词汇', 'Word') : tx('信息 {{n}}', 'Info {{n}}', { n: i + 1 }))}</th>
                            ))}
                            <th style={{ width: 52 }}>{tx('操作', 'Action')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {editCards.map((card, rowIdx) => {
                            const q = editFilter.trim().toLowerCase();
                            if (
                              q &&
                              !card.word.toLowerCase().includes(q) &&
                              !card.infoCols.some((c) => c.toLowerCase().includes(q))
                            ) {
                              return null;
                            }
                            const infoCount = Math.max(1, editHeaders.length - 1);
                            return (
                              <tr key={card.id}>
                                {Array.from({ length: infoCount }, (_, ci) => (
                                  <td key={ci}>
                                    <input
                                      className="input memory-cell-input"
                                      value={card.infoCols[ci] || ''}
                                      placeholder={editHeaders[ci] || tx('释义/信息', 'Meaning/Info')}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setEditCards((prev) =>
                                          prev.map((r, rIdx) => {
                                            if (rIdx !== rowIdx) return r;
                                            const cols = Array.from({ length: infoCount }, (_, k) => r.infoCols[k] || '');
                                            cols[ci] = val;
                                            return { ...r, infoCols: cols };
                                          }),
                                        );
                                      }}
                                    />
                                  </td>
                                ))}
                                <td>
                                  <input
                                    className="input mono memory-cell-input"
                                    style={{ fontWeight: 600 }}
                                    value={card.word}
                                    placeholder={editHeaders[editHeaders.length - 1] || tx('词汇', 'Word')}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setEditCards((prev) =>
                                        prev.map((r, rIdx) => (rIdx === rowIdx ? { ...r, word: val } : r)),
                                      );
                                    }}
                                  />
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger"
                                    style={{ padding: '2px 6px' }}
                                    onClick={() =>
                                      setEditCards((prev) => prev.filter((_, rIdx) => rIdx !== rowIdx))
                                    }
                                    title={tx('删除此词条', 'Delete Row')}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {tx('可直接编辑下方多列列表（Markdown 表格 / CSV / TSV / 竖线分隔），保存时会自动保留已有词汇的记忆阶段进度。', 'Edit multi-column rows directly; existing progress will be preserved.')}
                    </div>
                    <textarea
                      className="textarea mono"
                      rows={9}
                      value={editBulkText}
                      onChange={(e) => setEditBulkText(e.target.value)}
                    />
                  </>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {editMode === 'table'
                      ? tx('当前共 {{valid}} 条有效词条（共 {{total}} 行）', '{{valid}} valid entries ({{total}} rows)', {
                          valid: editCards.filter((c) => c.word.trim() && c.infoCols.some((x) => x.trim())).length,
                          total: editCards.length,
                        })
                      : parsedEditBulkPreview
                        ? tx('已解析 {{cards}} 条词卡 · {{cols}} 列', 'Parsed {{cards}} cards · {{cols}} columns', {
                            cards: parsedEditBulkPreview.cards.length,
                            cols: parsedEditBulkPreview.headers.length,
                          })
                        : tx('请输入多列词表文本', 'Enter multi-column word list')}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-sm" onClick={() => setShowEditDeck(false)}>
                      {tx('取消', 'Cancel')}
                    </button>
                    <button type="button" className="btn btn-sm btn-primary" onClick={handleSaveEditedDeck}>
                      <Check size={13} /> {tx('保存词表修改', 'Save Changes')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Selection Strategy + Multi-Day Memory Curve Plan */}
          <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong>{tx('1. 选词方法与多天记忆计划', '1. Word Selection & Study Plan')}</strong>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${selectionMode === 'plan' ? 'btn-primary' : ''}`}
                onClick={() => setSelectionMode('plan')}
              >
                <Calendar size={14} /> {tx('计划选词（记忆曲线）', 'Spaced Plan (Memory Curve)')}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${selectionMode === 'random' ? 'btn-primary' : ''}`}
                onClick={() => setSelectionMode('random')}
              >
                <Shuffle size={14} /> {tx('随机选词', 'Random')}
              </button>
            </div>

            {selectionMode === 'random' ? (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{tx('每轮随机抽取数量：', 'Words per session:')}</span>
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
                    {n} {tx('词', 'words')}
                  </button>
                ))}
              </div>
            ) : activeDeck && planStats ? (
              <div className="memory-plan-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                    <span style={{ color: 'var(--text-muted)' }}>{tx('每次/每日计划新学数量：', 'Daily new words target:')}</span>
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
                      {tx('预计新词完成周期：{{days}} 天 · 曲线间隔 1/2/4/7/15/30 天', 'Est. {{days}} days to cover new words · Curve: 1/2/4/7/15/30d', { days: planStats.totalNewDays })}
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
                      dialog.toast(tx('已重置本词表记忆曲线进度，今天将重新开始第 1 天计划', 'Plan progress reset to Day 1'), 'info');
                    }}
                  >
                    <RotateCcw size={12} /> {tx('重置计划进度', 'Reset Progress')}
                  </button>
                </div>

                <div className="memory-plan-metrics">
                  <div className="memory-metric">
                    <span className="memory-metric-num" style={{ color: 'var(--accent)' }}>{planStats.dueCount}</span>
                    <span className="memory-metric-label">{tx('今日到期复习', 'Due Review')}</span>
                  </div>
                  <div className="memory-metric">
                    <span className="memory-metric-num">{planStats.newTodayCount}</span>
                    <span className="memory-metric-label">{tx('今日计划新学', 'New Today')}</span>
                  </div>
                  <div className="memory-metric">
                    <span className="memory-metric-num">{planStats.newCount}</span>
                    <span className="memory-metric-label">{tx('剩余未学新词', 'Unseen')}</span>
                  </div>
                  <div className="memory-metric">
                    <span className="memory-metric-num" style={{ color: 'var(--ok)' }}>{planStats.masteredCount}</span>
                    <span className="memory-metric-label">{tx('已完成记忆曲线', 'Mastered')}</span>
                  </div>
                </div>

                <div className="memory-curve-days">
                  {planStats.schedule7Days.map((day) => (
                    <div key={day.dateKey} className={`memory-curve-day ${day.dayOffset === 0 ? 'is-today' : ''}`}>
                      <div style={{ fontWeight: 600, fontSize: 11.5 }}>{day.label}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{day.dateKey.slice(5)}</div>
                      <div style={{ fontSize: 11.5, marginTop: 3 }}>
                        {tx('复', 'R')} <strong>{day.reviewDue}</strong> · {tx('新', 'N')} <strong>{day.newPlanned}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Memory Practice Mode & Launch */}
          <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong>{tx('2. 记忆方法与专注模式', '2. Practice Mode & Focus')}</strong>
            <div className="memory-method-cards">
              <button
                type="button"
                className={`memory-method-card ${practiceMethod === 'dictation' ? 'active' : ''}`}
                onClick={() => setPracticeMethod('dictation')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
                  <Keyboard size={14} /> {tx('词汇默写', 'Dictation')}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'left' }}>
                  {tx('根据信息列内容（汉译、音标等）逐字母输入拼写默写', 'Type spelling from meaning & phonetics hints')}
                </div>
              </button>
              <button
                type="button"
                className={`memory-method-card ${practiceMethod === 'copy' ? 'active' : ''}`}
                onClick={() => setPracticeMethod('copy')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
                  <BookOpen size={14} /> {tx('词汇复写', 'Copy Spelling')}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'left' }}>
                  {tx('展示信息列与目标词汇提示，逐字母对照抄写强化记忆', 'Copy the shown target word letter-by-letter')}
                </div>
              </button>
              <button
                type="button"
                className={`memory-method-card ${practiceMethod === 'choice' ? 'active' : ''}`}
                onClick={() => setPracticeMethod('choice')}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
                  <Sparkles size={14} /> {tx('汉译选择', 'Meaning Choice')}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'left' }}>
                  {tx('显示目标词汇，从 4 个随机选项中选择正确的汉译释义', 'Pick the matching meaning from 4 options')}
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
                <span>{tx('开启专注模式（进入全屏无干扰记忆界面）', 'Enable Focus Mode (fullscreen distraction-free)')}</span>
              </label>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => startPracticeSession()}
                disabled={!activeDeck || activeDeck.cards.length === 0}
              >
                <Play size={14} /> {tx('开始记忆练习', 'Start Practice')}
              </button>
            </div>
          </div>
        </div>
      )}

      {dictModalOpen && (
        <div
          className="modal-overlay"
          style={{ zIndex: 1400 }}
          onClick={() => setDictModalOpen(false)}
        >
          <div
            className="modal-card dict-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <DictionaryLookupView
              initialWord={dictQueryWord}
              hasActiveDeck={Boolean(activeDeck)}
              deckTitle={activeDeck?.title}
              onAddWordToDeck={handleAddWordFromDictionary}
              onClose={() => setDictModalOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
