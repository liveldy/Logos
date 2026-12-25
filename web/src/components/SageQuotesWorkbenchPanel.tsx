import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cloud,
  CloudOff,
  Edit3,
  FilePlus,
  Image as ImageIcon,
  List as ListIcon,
  Loader2,
  Mic,
  Play,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { CloudUser, DocSummary } from '../types';
import { hasQuotesDocSuffix } from '../utils/bookUtils';
import {
  createEmptyQuotesDoc,
  parseQuotesDoc,
  QUOTE_THEMES,
  QuoteEntry,
  QuotesDocSpec,
  QuoteThemeId,
  serializeQuotesDoc,
} from '../utils/quotesDocModel';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { QuotesPlayerView } from './QuotesPlayerView';
import { VaultLinkInput } from './VaultLinkInput';

interface StoredQuotesState {
  version: 1;
  content: string;
  boundDocId: string;
  docUpdatedAt?: string;
  updatedAt: number;
  dirty?: boolean;
}

const MAX_CLOUD_PREF_BYTES = 120 * 1024;

function loadLocalQuotesState(storageKey: string): StoredQuotesState {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      try {
        const obj = JSON.parse(raw) as Partial<StoredQuotesState>;
        if (obj && typeof obj === 'object' && typeof obj.content === 'string') {
          return {
            version: 1,
            content: obj.content,
            boundDocId: typeof obj.boundDocId === 'string' ? obj.boundDocId : '',
            docUpdatedAt: typeof obj.docUpdatedAt === 'string' ? obj.docUpdatedAt : '',
            updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0,
            dirty: Boolean(obj.dirty),
          };
        }
      } catch {
        // Backward compatibility with v2.3.0 raw .quotes.md text stored directly
        return {
          version: 1,
          content: raw,
          boundDocId: '',
          docUpdatedAt: '',
          updatedAt: Date.now(),
          dirty: true,
        };
      }
    }
  } catch {}
  return {
    version: 1,
    content: serializeQuotesDoc(createEmptyQuotesDoc('智者知明')),
    boundDocId: '',
    docUpdatedAt: '',
    updatedAt: 0,
    dirty: false,
  };
}

function saveLocalQuotesState(storageKey: string, state: StoredQuotesState) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {}
}

function parseRemoteQuotesState(raw: unknown): StoredQuotesState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const content = typeof obj.content === 'string' ? obj.content : '';
  if (!content) return null;
  const parsed = parseQuotesDoc(content);
  if (parsed.error) return null;
  return {
    version: 1,
    content,
    boundDocId: typeof obj.boundDocId === 'string' ? obj.boundDocId : '',
    docUpdatedAt: typeof obj.docUpdatedAt === 'string' ? obj.docUpdatedAt : '',
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : 0,
    dirty: Boolean(obj.dirty),
  };
}

export interface SageQuotesProps {
  ownerKey?: string;
  cloudUser?: CloudUser | null;
  docs: DocSummary[];
  onLoadDocContent?: (doc: DocSummary) => Promise<string | null>;
  onCreateDocFromTool?: (title: string, content: string) => Promise<boolean | void> | boolean | void;
  onUpdateKBDoc?: (docId: string, title: string, content: string) => Promise<void>;
  onOpenKBDoc?: (docId: string) => void;
  prefill?: { action?: string; doc_id?: string; title?: string; content?: string; updated_at?: string };
}

export const SageQuotesWorkbenchPanel: React.FC<SageQuotesProps> = ({
  ownerKey = 'guest',
  cloudUser = null,
  docs,
  onLoadDocContent,
  onCreateDocFromTool,
  onUpdateKBDoc,
  onOpenKBDoc,
  prefill,
}) => {
  const { tx, lang } = useI18n();
  const dialog = useDialog();
  const storageKey = `logos_sage_quotes_draft_${ownerKey}`;
  const isCloudLoggedIn = Boolean(cloudUser?.id);

  const quoteDocs = useMemo(() => docs.filter((d) => hasQuotesDocSuffix(d.path)), [docs]);
  const [mode, setMode] = useState<'stage' | 'edit' | 'list'>('stage');
  const [activeIdx, setActiveIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [syncState, setSyncState] = useState<'local' | 'syncing' | 'synced' | 'dirty'>(() =>
    isCloudLoggedIn ? 'syncing' : 'local',
  );

  const initialStateRef = useRef<StoredQuotesState | null>(null);
  if (!initialStateRef.current) {
    initialStateRef.current = loadLocalQuotesState(storageKey);
  }
  const [boundDocId, setBoundDocId] = useState<string>(initialStateRef.current.boundDocId);
  const [spec, setSpec] = useState<QuotesDocSpec>(() => {
    const parsed = parseQuotesDoc(initialStateRef.current!.content);
    return parsed.error ? createEmptyQuotesDoc('智者知明') : parsed.spec;
  });

  const metaRef = useRef<{
    ownerKey: string;
    boundDocId: string;
    docUpdatedAt: string;
    updatedAt: number;
    dirty: boolean;
    hydrated: boolean;
  }>({
    ownerKey,
    boundDocId: initialStateRef.current.boundDocId,
    docUpdatedAt: initialStateRef.current.docUpdatedAt || '',
    updatedAt: initialStateRef.current.updatedAt,
    dirty: Boolean(initialStateRef.current.dirty),
    hydrated: true,
  });

  const pushTimerRef = useRef<number | null>(null);
  const applyingRemoteRef = useRef(false);

  const pushCloudState = useCallback(
    async (state: StoredQuotesState) => {
      if (!isCloudLoggedIn) {
        setSyncState('local');
        return;
      }
      const payloadStr = JSON.stringify(state);
      if (payloadStr.length > MAX_CLOUD_PREF_BYTES) {
        // Too large for account prefs; rely on bound .quotes.md KB document sync.
        setSyncState(state.boundDocId ? 'synced' : 'local');
        return;
      }
      setSyncState('syncing');
      try {
        await api.updateUserSettings({
          prefs: {
            sage_quotes_state: state,
          },
        });
        setSyncState(state.dirty ? 'dirty' : 'synced');
      } catch {
        setSyncState('dirty');
      }
    },
    [isCloudLoggedIn],
  );

  const applyExternalState = useCallback(
    (next: StoredQuotesState) => {
      const parsed = parseQuotesDoc(next.content);
      if (parsed.error) return;
      applyingRemoteRef.current = true;
      metaRef.current.boundDocId = next.boundDocId;
      metaRef.current.docUpdatedAt = next.docUpdatedAt || '';
      metaRef.current.updatedAt = next.updatedAt;
      metaRef.current.dirty = Boolean(next.dirty);
      setBoundDocId(next.boundDocId);
      setSpec(parsed.spec);
      saveLocalQuotesState(storageKey, next);
      window.setTimeout(() => {
        applyingRemoteRef.current = false;
      }, 0);
    },
    [storageKey],
  );

  const pullCloudState = useCallback(async () => {
    if (!isCloudLoggedIn) {
      setSyncState('local');
      return;
    }
    setSyncState('syncing');
    try {
      const us = await api.getUserSettings();
      const remote = parseRemoteQuotesState(us?.prefs?.sage_quotes_state);
      const local = loadLocalQuotesState(storageKey);
      if (remote && remote.updatedAt > local.updatedAt) {
        applyExternalState(remote);
        setSyncState(remote.dirty ? 'dirty' : 'synced');
      } else if (local.updatedAt > (remote?.updatedAt || 0) && local.content) {
        await pushCloudState(local);
      } else {
        setSyncState(local.dirty ? 'dirty' : 'synced');
      }
    } catch {
      setSyncState('dirty');
    }
  }, [isCloudLoggedIn, storageKey, applyExternalState, pushCloudState]);

  // Reload state cleanly when switching user / account (Holos login/logout)
  useEffect(() => {
    if (metaRef.current.ownerKey !== ownerKey) {
      const local = loadLocalQuotesState(storageKey);
      metaRef.current.ownerKey = ownerKey;
      applyExternalState(local);
      setActiveIdx(0);
    }
    if (isCloudLoggedIn) {
      void pullCloudState();
    } else {
      setSyncState('local');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKey, isCloudLoggedIn]);

  // Persist local edits & debounce cloud prefs sync
  const persistLocalMutation = useCallback(
    (nextSpec: QuotesDocSpec, nextBoundDocId: string, nextDirty: boolean, nextDocUpdatedAt?: string) => {
      if (applyingRemoteRef.current) return;
      const now = Date.now();
      const content = serializeQuotesDoc(nextSpec);
      const state: StoredQuotesState = {
        version: 1,
        content,
        boundDocId: nextBoundDocId,
        docUpdatedAt: nextDocUpdatedAt ?? metaRef.current.docUpdatedAt,
        updatedAt: now,
        dirty: nextDirty,
      };
      metaRef.current.boundDocId = nextBoundDocId;
      metaRef.current.docUpdatedAt = state.docUpdatedAt || '';
      metaRef.current.updatedAt = now;
      metaRef.current.dirty = nextDirty;
      saveLocalQuotesState(storageKey, state);

      if (isCloudLoggedIn) {
        setSyncState('syncing');
        if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = window.setTimeout(() => {
          void pushCloudState(state);
        }, 800);
      } else {
        setSyncState('local');
      }
    },
    [storageKey, isCloudLoggedIn, pushCloudState],
  );

  useEffect(() => {
    return () => {
      if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
    };
  }, []);

  // Sync from SSE events (`user_settings_updated`, `kb_updated`) & window focus
  useEffect(() => {
    const onSSE = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const type = String(detail?.type || '');
      if (type === 'user_settings_updated') {
        const keys = Array.isArray(detail?.data?.keys) ? detail.data.keys : [];
        if (keys.length === 0 || keys.includes('sage_quotes_state')) {
          void pullCloudState();
        }
      } else if (type === 'kb_updated' && metaRef.current.boundDocId && !metaRef.current.dirty && onLoadDocContent) {
        const bound = quoteDocs.find((d) => d.id === metaRef.current.boundDocId);
        if (bound) {
          void onLoadDocContent(bound).then((txt) => {
            if (!txt) return;
            const parsed = parseQuotesDoc(txt);
            if (!parsed.error) {
              applyExternalState({
                version: 1,
                content: txt,
                boundDocId: bound.id,
                docUpdatedAt: bound.updated_at || '',
                updatedAt: Date.now(),
                dirty: false,
              });
              setSyncState('synced');
            }
          });
        }
      }
    };
    const onFocus = () => {
      if (isCloudLoggedIn) void pullCloudState();
    };
    window.addEventListener('logos-sse-event', onSSE);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('logos-sse-event', onSSE);
      window.removeEventListener('focus', onFocus);
    };
  }, [isCloudLoggedIn, pullCloudState, quoteDocs, onLoadDocContent, applyExternalState]);

  // Keep bound .quotes.md document synchronized with KB updates from other devices
  useEffect(() => {
    const curBound = metaRef.current.boundDocId;
    if (!curBound) return;
    const match = quoteDocs.find((d) => d.id === curBound);
    if (!match) {
      // Only clear binding if docs list is already populated (avoid wiping during initial load)
      if (docs.length > 0) {
        setBoundDocId('');
        metaRef.current.boundDocId = '';
        metaRef.current.docUpdatedAt = '';
        const local = loadLocalQuotesState(storageKey);
        saveLocalQuotesState(storageKey, { ...local, boundDocId: '', docUpdatedAt: '' });
      }
      return;
    }
    const remoteStamp = match.updated_at || '';
    if (
      remoteStamp &&
      remoteStamp !== metaRef.current.docUpdatedAt &&
      !metaRef.current.dirty &&
      onLoadDocContent
    ) {
      void onLoadDocContent(match).then((txt) => {
        if (!txt) return;
        const parsed = parseQuotesDoc(txt);
        if (!parsed.error) {
          applyExternalState({
            version: 1,
            content: txt,
            boundDocId: match.id,
            docUpdatedAt: remoteStamp,
            updatedAt: Date.now(),
            dirty: false,
          });
          setSyncState(isCloudLoggedIn ? 'synced' : 'local');
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteDocs, docs.length, isCloudLoggedIn]);

  // Handle explicit prefill or post-create binding (`action: 'saved_kb'`)
  useEffect(() => {
    if (!prefill) return;
    if (prefill.action === 'saved_kb' && prefill.doc_id) {
      setBoundDocId(prefill.doc_id);
      persistLocalMutation(spec, prefill.doc_id, false, prefill.updated_at || '');
      return;
    }
    if (prefill.content) {
      const parsed = parseQuotesDoc(prefill.content);
      if (!parsed.error) {
        const nextBound = prefill.doc_id || '';
        applyExternalState({
          version: 1,
          content: prefill.content,
          boundDocId: nextBound,
          docUpdatedAt: prefill.updated_at || '',
          updatedAt: Date.now(),
          dirty: false,
        });
        setActiveIdx(0);
      }
    } else if (prefill.doc_id) {
      const target = docs.find((d) => d.id === prefill.doc_id);
      if (target && onLoadDocContent) {
        void onLoadDocContent(target).then((txt) => {
          if (!txt) return;
          const parsed = parseQuotesDoc(txt);
          if (!parsed.error) {
            applyExternalState({
              version: 1,
              content: txt,
              boundDocId: target.id,
              docUpdatedAt: target.updated_at || '',
              updatedAt: Date.now(),
              dirty: false,
            });
            setActiveIdx(0);
          }
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill?.action, prefill?.doc_id, prefill?.content, prefill?.updated_at]);

  const mutateSpec = (updater: (prev: QuotesDocSpec) => QuotesDocSpec) => {
    setSpec((prev) => {
      const next = updater(prev);
      if (next !== prev) {
        persistLocalMutation(next, metaRef.current.boundDocId, true);
      }
      return next;
    });
  };

  const safeIdx = spec.quotes.length > 0 ? Math.max(0, Math.min(activeIdx, spec.quotes.length - 1)) : 0;
  const currentQuote = spec.quotes[safeIdx];

  const handleLoadDoc = async (docId: string) => {
    if (!docId || !onLoadDocContent) return;
    const doc = quoteDocs.find((d) => d.id === docId);
    if (!doc) return;
    const txt = await onLoadDocContent(doc);
    if (txt == null) {
      dialog.toast(tx('读取语录文档失败', 'Failed to load quote document'), 'error');
      return;
    }
    const parsed = parseQuotesDoc(txt);
    if (parsed.error) {
      dialog.toast(parsed.error, 'error');
      return;
    }
    const nextState: StoredQuotesState = {
      version: 1,
      content: txt,
      boundDocId: doc.id,
      docUpdatedAt: doc.updated_at || '',
      updatedAt: Date.now(),
      dirty: false,
    };
    applyExternalState(nextState);
    if (isCloudLoggedIn) {
      void pushCloudState(nextState);
    }
    setActiveIdx(0);
    dialog.toast(tx(`已加载「${doc.title}」`, `Loaded ${doc.title}`), 'success');
  };

  const handleSaveToKB = async (asNew = false) => {
    setSaving(true);
    try {
      const raw = serializeQuotesDoc(spec);
      const title = (spec.title || '智者知明').trim();
      if (!asNew && boundDocId && onUpdateKBDoc) {
        await onUpdateKBDoc(boundDocId, title, raw);
        const now = Date.now();
        const freshDoc = quoteDocs.find((d) => d.id === boundDocId);
        const syncedState: StoredQuotesState = {
          version: 1,
          content: raw,
          boundDocId,
          docUpdatedAt: freshDoc?.updated_at || new Date(now).toISOString(),
          updatedAt: now,
          dirty: false,
        };
        metaRef.current.docUpdatedAt = syncedState.docUpdatedAt || '';
        metaRef.current.updatedAt = now;
        metaRef.current.dirty = false;
        saveLocalQuotesState(storageKey, syncedState);
        if (isCloudLoggedIn) {
          void pushCloudState(syncedState);
        }
        dialog.toast(tx('已保存并同步到知识库语录文档', 'Saved & synced to Knowledge Base'), 'success');
      } else if (onCreateDocFromTool) {
        const res = await onCreateDocFromTool(`${title}.quotes.md`, raw);
        if (res !== false) {
          dialog.toast(tx('已新建 .quotes.md 语录文档', 'Created .quotes.md document'), 'success');
        }
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('保存失败', 'Save failed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateQuoteAt = (idx: number, patch: Partial<QuoteEntry>) => {
    mutateSpec((prev) => ({
      ...prev,
      quotes: prev.quotes.map((q, i) => (i === idx ? { ...q, ...patch } : q)),
    }));
  };

  const addQuote = () => {
    const newItem: QuoteEntry = {
      id: `q_${Date.now().toString(36)}`,
      text: tx('在此写下值得铭记的箴言。', 'Write a quote worth remembering.'),
      author: '',
      source: '',
    };
    mutateSpec((prev) => {
      const next = [...prev.quotes, newItem];
      setActiveIdx(next.length - 1);
      return { ...prev, quotes: next };
    });
    setMode('edit');
  };

  const deleteQuoteAt = (idx: number) => {
    mutateSpec((prev) => {
      const next = prev.quotes.filter((_, i) => i !== idx);
      setActiveIdx(Math.max(0, Math.min(idx, next.length - 1)));
      return { ...prev, quotes: next };
    });
  };

  const moveQuote = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    mutateSpec((prev) => {
      if (target < 0 || target >= prev.quotes.length) return prev;
      const copy = [...prev.quotes];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      setActiveIdx(target);
      return { ...prev, quotes: copy };
    });
  };

  const themeOptions = (Object.keys(QUOTE_THEMES) as QuoteThemeId[]).map((k) => ({
    value: k,
    label: lang === 'en' ? QUOTE_THEMES[k].labelEn : QUOTE_THEMES[k].label,
  }));

  const syncLabel =
    syncState === 'syncing'
      ? tx('同步中', 'Syncing')
      : syncState === 'synced'
        ? tx('已同步', 'Synced')
        : syncState === 'dirty'
          ? tx('待同步', 'Pending')
          : tx('仅本地', 'Local');

  return (
    <div className="quotes-wb-root">
      <div className="quotes-wb-toolbar">
        <div className="quotes-wb-modes">
          <button
            type="button"
            className={`btn btn-sm ${mode === 'stage' ? 'btn-primary' : ''}`}
            onClick={() => setMode('stage')}
          >
            <Play size={13} /> {tx('浏览', 'Stage')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'list' ? 'btn-primary' : ''}`}
            onClick={() => setMode('list')}
          >
            <ListIcon size={13} /> {tx('目录', 'Index')}
            <span className="badge mono" style={{ fontSize: 10 }}>{spec.quotes.length}</span>
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'edit' ? 'btn-primary' : ''}`}
            onClick={() => setMode('edit')}
          >
            <Edit3 size={13} /> {tx('编辑', 'Edit')}
          </button>
          <span
            className={`badge ${syncState === 'synced' ? 'badge-ok' : syncState === 'dirty' ? 'badge-warn' : ''}`}
            style={{ fontSize: 10.5 }}
            title={isCloudLoggedIn ? tx('已开启云端与知识库自动同步', 'Cloud & KB sync enabled') : tx('登录后自动跨设备同步', 'Sign in to sync across devices')}
          >
            {syncState === 'syncing' ? (
              <Loader2 size={11} className="spin" />
            ) : syncState === 'local' ? (
              <CloudOff size={11} />
            ) : (
              <Cloud size={11} />
            )}
            {syncLabel}
          </span>
        </div>

        <div className="quotes-wb-actions">
          {quoteDocs.length > 0 && (
            <div style={{ minWidth: 165 }}>
              <CustomSelect
                value={boundDocId}
                placeholder={tx('加载语录文档...', 'Load .quotes.md...')}
                options={quoteDocs.map((d) => ({ value: d.id, label: d.title }))}
                onChange={(e) => void handleLoadDoc(e.target.value)}
              />
            </div>
          )}
          <button type="button" className="btn btn-sm" onClick={addQuote}>
            <Plus size={13} /> {tx('新增', 'Add')}
          </button>
          <button type="button" className="btn btn-sm btn-primary" disabled={saving} onClick={() => void handleSaveToKB(false)}>
            <Save size={13} /> {boundDocId ? tx('保存', 'Save') : tx('存入知识库', 'Save to KB')}
          </button>
          {boundDocId && (
            <button type="button" className="btn btn-sm" disabled={saving} title={tx('另存为新文档', 'Save as New')} onClick={() => void handleSaveToKB(true)}>
              <FilePlus size={13} />
            </button>
          )}
          {boundDocId && onOpenKBDoc && (
            <button type="button" className="btn btn-sm" onClick={() => onOpenKBDoc(boundDocId)}>
              {tx('在知识库打开', 'Open')}
            </button>
          )}
        </div>
      </div>

      {mode === 'stage' && (
        <div className="quotes-wb-stage-wrap">
          <QuotesPlayerView
            spec={spec}
            activeIndex={safeIdx}
            onActiveIndexChange={setActiveIdx}
            emptyAction={
              <button type="button" className="btn btn-sm btn-primary" onClick={addQuote}>
                <Plus size={14} /> {tx('添加第一条语录', 'Add First Quote')}
              </button>
            }
          />
        </div>
      )}

      {mode === 'list' && (
        <div className="quotes-wb-list">
          {spec.quotes.map((q, idx) => (
            <div
              key={`${q.id}-${idx}`}
              className={`quotes-list-row ${idx === safeIdx ? 'is-active' : ''}`}
              onClick={() => {
                setActiveIdx(idx);
                setMode('stage');
              }}
            >
              <span className="quotes-list-num mono">{String(idx + 1).padStart(2, '0')}</span>
              <div className="quotes-list-main">
                <div className="quotes-list-text">{q.text}</div>
                <div className="quotes-list-meta">
                  {q.author && <span>{q.author}</span>}
                  {q.source && <span>《{q.source}》</span>}
                  {q.audio && <span className="badge" style={{ fontSize: 10 }}><Mic size={10} /> {tx('语音', 'Audio')}</span>}
                  {q.image && <span className="badge" style={{ fontSize: 10 }}><ImageIcon size={10} /> {tx('图像', 'Image')}</span>}
                </div>
              </div>
              <div className="quotes-list-ops" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="btn btn-sm btn-icon-only" disabled={idx === 0} onClick={() => moveQuote(idx, -1)}>
                  <ArrowUp size={12} />
                </button>
                <button type="button" className="btn btn-sm btn-icon-only" disabled={idx === spec.quotes.length - 1} onClick={() => moveQuote(idx, 1)}>
                  <ArrowDown size={12} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-icon-only"
                  onClick={() => {
                    setActiveIdx(idx);
                    setMode('edit');
                  }}
                >
                  <Edit3 size={12} />
                </button>
                <button type="button" className="btn btn-sm btn-icon-only" style={{ color: 'var(--danger)' }} onClick={() => deleteQuoteAt(idx)}>
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {mode === 'edit' && (
        <div className="quotes-wb-editor">
          <div className="quotes-meta-card">
            <div className="quotes-form-grid">
              <label className="quotes-field">
                <span>{tx('语录集标题', 'Collection Title')}</span>
                <input
                  className="input"
                  value={spec.title}
                  onChange={(e) => mutateSpec((prev) => ({ ...prev, title: e.target.value }))}
                />
              </label>
              <label className="quotes-field">
                <span>{tx('副标题', 'Subtitle')}</span>
                <input
                  className="input"
                  value={spec.subtitle || ''}
                  onChange={(e) => mutateSpec((prev) => ({ ...prev, subtitle: e.target.value }))}
                />
              </label>
              <label className="quotes-field">
                <span>{tx('意境主题', 'Theme')}</span>
                <CustomSelect
                  value={spec.theme}
                  options={themeOptions}
                  onChange={(e) => mutateSpec((prev) => ({ ...prev, theme: e.target.value as QuoteThemeId }))}
                />
              </label>
              <label className="quotes-field">
                <span>{tx('轮播间隔（秒）', 'Interval (s)')}</span>
                <input
                  type="number"
                  min={3}
                  max={60}
                  className="input"
                  value={spec.interval}
                  onChange={(e) => mutateSpec((prev) => ({ ...prev, interval: Math.max(3, Math.min(60, Number(e.target.value) || 8)) }))}
                />
              </label>
            </div>
          </div>

          {currentQuote ? (
            <div className="quotes-entry-editor">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                  {tx(`当前条目 ${safeIdx + 1} / ${spec.quotes.length}`, `Quote ${safeIdx + 1} / ${spec.quotes.length}`)}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-sm" disabled={safeIdx === 0} onClick={() => setActiveIdx(safeIdx - 1)}>
                    {tx('上一条', 'Prev')}
                  </button>
                  <button type="button" className="btn btn-sm" disabled={safeIdx >= spec.quotes.length - 1} onClick={() => setActiveIdx(safeIdx + 1)}>
                    {tx('下一条', 'Next')}
                  </button>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => deleteQuoteAt(safeIdx)}>
                    <Trash2 size={12} /> {tx('删除', 'Delete')}
                  </button>
                </div>
              </div>

              <label className="quotes-field" style={{ marginBottom: 10 }}>
                <span>{tx('正文', 'Text')}</span>
                <textarea
                  className="textarea"
                  rows={4}
                  value={currentQuote.text}
                  onChange={(e) => updateQuoteAt(safeIdx, { text: e.target.value })}
                />
              </label>

              <div className="quotes-form-grid">
                <label className="quotes-field">
                  <span>{tx('作者', 'Author')}</span>
                  <input
                    className="input"
                    value={currentQuote.author || ''}
                    onChange={(e) => updateQuoteAt(safeIdx, { author: e.target.value })}
                  />
                </label>
                <label className="quotes-field">
                  <span>{tx('来源/著作', 'Source')}</span>
                  <input
                    className="input"
                    value={currentQuote.source || ''}
                    onChange={(e) => updateQuoteAt(safeIdx, { source: e.target.value })}
                  />
                </label>
                <label className="quotes-field">
                  <span>{tx('语音链接（可选 · vault:// 或外链）', 'Audio URL (optional)')}</span>
                  <VaultLinkInput
                    className="input mono"
                    acceptKind="audio"
                    placeholder="vault://uploads/quotes/a.mp3"
                    value={currentQuote.audio || ''}
                    onValueChange={(nextVal) => updateQuoteAt(safeIdx, { audio: nextVal })}
                  />
                </label>
                <label className="quotes-field">
                  <span>{tx('图像链接（可选 · vault:// 或外链）', 'Image URL (optional)')}</span>
                  <VaultLinkInput
                    className="input mono"
                    acceptKind="image"
                    placeholder="vault://uploads/quotes/bg.jpg"
                    value={currentQuote.image || ''}
                    onValueChange={(nextVal) => updateQuoteAt(safeIdx, { image: nextVal })}
                  />
                </label>
                <label className="quotes-field">
                  <span>{tx('标签（逗号分隔）', 'Tags (comma separated)')}</span>
                  <input
                    className="input"
                    value={(currentQuote.tags || []).join(', ')}
                    onChange={(e) =>
                      updateQuoteAt(safeIdx, {
                        tags: e.target.value
                          .split(/[,，]/)
                          .map((t) => t.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                </label>
                <label className="quotes-field">
                  <span>{tx('批注（可选）', 'Note (optional)')}</span>
                  <input
                    className="input"
                    value={currentQuote.note || ''}
                    onChange={(e) => updateQuoteAt(safeIdx, { note: e.target.value })}
                  />
                </label>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
              <button type="button" className="btn btn-sm btn-primary" onClick={addQuote}>
                <Plus size={13} /> {tx('新增语录', 'Add Quote')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
