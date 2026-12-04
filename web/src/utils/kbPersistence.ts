import { getActiveAccountId } from '../api';
import { DocSummary } from '../types';

export interface DocDraftRecord {
  bookId: string;
  groupName: string;
  content: string;
  baseUpdatedAt: string;
  updatedAtMs: number;
}

export type EditorViewMode = 'split' | 'edit' | 'visual' | 'preview';

export interface DocScrollRecord {
  editorTop?: number;
  previewTop?: number;
  visualTop?: number;
  ratio?: number;
  updatedAtMs?: number;
}

const EXPANDED_PREFIX = 'logos_kb_expanded_v1:';
const GROUP_COLLAPSED_PREFIX = 'logos_kb_group_collapsed_v1:';
const DRAFTS_PREFIX = 'logos_kb_drafts_v1:';
const SCROLL_PREFIX = 'logos_kb_scroll_v1:';
const LAST_DOC_PREFIX = 'logos_kb_last_doc_v1:';
const VIEW_MODE_PREFIX = 'logos_kb_view_mode_v1:';
const ARCHIVED_OPEN_PREFIX = 'logos_kb_archived_open_v1:';

export const DRAFTS_UPDATED_EVENT = 'logos-drafts-updated';

function accountSuffix(): string {
  return getActiveAccountId() || 'guest';
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors cleanly
  }
}

export function makeDocMemoryKey(id: string, storage?: 'local' | 'cloud'): string {
  return `${storage || 'local'}:${id}`;
}

export function loadExpandedBooksMap(): Record<string, boolean> {
  return readJSON<Record<string, boolean>>(EXPANDED_PREFIX + accountSuffix(), {});
}

export function saveExpandedBooksMap(map: Record<string, boolean>): void {
  writeJSON(EXPANDED_PREFIX + accountSuffix(), map);
}

export function loadCollapsedGroupsMap(): Record<string, boolean> {
  return readJSON<Record<string, boolean>>(GROUP_COLLAPSED_PREFIX + accountSuffix(), {});
}

export function saveCollapsedGroupsMap(map: Record<string, boolean>): void {
  writeJSON(GROUP_COLLAPSED_PREFIX + accountSuffix(), map);
}

export function loadArchivedDrawerOpen(): boolean {
  try {
    return localStorage.getItem(ARCHIVED_OPEN_PREFIX + accountSuffix()) === '1';
  } catch {
    return false;
  }
}

export function saveArchivedDrawerOpen(open: boolean): void {
  try {
    localStorage.setItem(ARCHIVED_OPEN_PREFIX + accountSuffix(), open ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function loadLastOpenedDoc(): { id: string; storage: 'local' | 'cloud' } | null {
  const raw = readJSON<{ id?: string; storage?: string } | null>(LAST_DOC_PREFIX + accountSuffix(), null);
  if (!raw?.id) return null;
  return {
    id: raw.id,
    storage: raw.storage === 'cloud' ? 'cloud' : 'local',
  };
}

export function saveLastOpenedDoc(id: string, storage: 'local' | 'cloud' = 'local'): void {
  if (!id) return;
  writeJSON(LAST_DOC_PREFIX + accountSuffix(), { id, storage });
}

export function pickInitialDoc(list: DocSummary[]): DocSummary | undefined {
  if (!list || list.length === 0) return undefined;
  const activePool = list.filter((d) => !d.archived);
  const pool = activePool.length > 0 ? activePool : list;
  const saved = loadLastOpenedDoc();
  if (saved) {
    const found = pool.find((d) => d.id === saved.id && (d.storage || 'local') === saved.storage)
      || pool.find((d) => d.id === saved.id);
    if (found) return found;
  }
  return pool[0];
}

function readDraftsMap(): Record<string, DocDraftRecord> {
  return readJSON<Record<string, DocDraftRecord>>(DRAFTS_PREFIX + accountSuffix(), {});
}

export function getDocDraft(docKey: string): DocDraftRecord | null {
  if (!docKey) return null;
  const map = readDraftsMap();
  return map[docKey] || null;
}

export function saveDocDraft(docKey: string, rec: DocDraftRecord): void {
  if (!docKey) return;
  const map = readDraftsMap();
  map[docKey] = rec;
  const keys = Object.keys(map);
  if (keys.length > 40) {
    keys.sort((a, b) => (map[a]?.updatedAtMs || 0) - (map[b]?.updatedAtMs || 0));
    for (let i = 0; i < keys.length - 40; i++) {
      delete map[keys[i]];
    }
  }
  writeJSON(DRAFTS_PREFIX + accountSuffix(), map);
  window.dispatchEvent(new CustomEvent(DRAFTS_UPDATED_EVENT));
}

export function clearDocDraft(docKey: string): void {
  if (!docKey) return;
  const map = readDraftsMap();
  if (!(docKey in map)) return;
  delete map[docKey];
  writeJSON(DRAFTS_PREFIX + accountSuffix(), map);
  window.dispatchEvent(new CustomEvent(DRAFTS_UPDATED_EVENT));
}

export function listDraftFlags(): Record<string, boolean> {
  const map = readDraftsMap();
  const out: Record<string, boolean> = {};
  for (const k of Object.keys(map)) {
    out[k] = true;
  }
  return out;
}

export function getDocScroll(docKey: string): DocScrollRecord | null {
  if (!docKey) return null;
  const map = readJSON<Record<string, DocScrollRecord>>(SCROLL_PREFIX + accountSuffix(), {});
  return map[docKey] || null;
}

export function saveDocScroll(docKey: string, patch: Partial<DocScrollRecord>): void {
  if (!docKey) return;
  const key = SCROLL_PREFIX + accountSuffix();
  const map = readJSON<Record<string, DocScrollRecord>>(key, {});
  map[docKey] = {
    ...(map[docKey] || {}),
    ...patch,
    updatedAtMs: Date.now(),
  };
  const keys = Object.keys(map);
  if (keys.length > 200) {
    keys.sort((a, b) => (map[a]?.updatedAtMs || 0) - (map[b]?.updatedAtMs || 0));
    for (let i = 0; i < keys.length - 200; i++) {
      delete map[keys[i]];
    }
  }
  writeJSON(key, map);
}

export function loadEditorViewMode(): EditorViewMode | null {
  try {
    const raw = localStorage.getItem(VIEW_MODE_PREFIX + accountSuffix());
    if (raw === 'split' || raw === 'edit' || raw === 'visual' || raw === 'preview') {
      if (raw === 'split' && typeof window !== 'undefined' && window.innerWidth <= 900) {
        return 'preview';
      }
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveEditorViewMode(mode: EditorViewMode): void {
  try {
    localStorage.setItem(VIEW_MODE_PREFIX + accountSuffix(), mode);
  } catch {
    // ignore storage errors
  }
}
