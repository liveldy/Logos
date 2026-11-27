import { getActiveAccountId } from '../api';
import { browserLocalStore } from '../services/localStore';
import { Book, DocSummary, Document, ShareItem } from '../types';

const PUBLISHED_LINK_MAP_KEY = 'logos_published_share_map_v1';

type PublishedShareMap = Record<string, string>;

function scopeKey(accountId: string, storage: 'local' | 'cloud', kind: 'book' | 'doc', entityId: string): string {
  return `${accountId || 'anon'}::${storage}::${kind}::${entityId}`;
}

function readPublishedMap(): PublishedShareMap {
  try {
    const raw = localStorage.getItem(PUBLISHED_LINK_MAP_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function rememberPublishedShareLink(
  storage: 'local' | 'cloud',
  kind: 'book' | 'doc',
  entityId: string,
  shareId: string,
): void {
  if (!entityId || !shareId) return;
  const map = readPublishedMap();
  map[scopeKey(getActiveAccountId(), storage, kind, entityId)] = shareId;
  try {
    localStorage.setItem(PUBLISHED_LINK_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage limits
  }
}

export function findLinkedPublishedShare(
  myShares: ShareItem[],
  storage: 'local' | 'cloud',
  kind: 'book' | 'doc',
  entityId: string,
): ShareItem | undefined {
  if (!entityId || !myShares.length) return undefined;
  // 1) Exact match via server source_book_id / source_doc_id
  const direct = myShares.find((it) => {
    if (it.kind !== kind) return false;
    return kind === 'book' ? it.source_book_id === entityId : it.source_doc_id === entityId;
  });
  if (direct) return direct;

  // 2) Fallback match via persisted local publishing map (covers legacy local shares)
  const map = readPublishedMap();
  const mappedId = map[scopeKey(getActiveAccountId(), storage, kind, entityId)];
  if (!mappedId) return undefined;
  return myShares.find((it) => it.id === mappedId && it.kind === kind);
}

export function hasRemoteShareUpdate(
  localSourceUpdatedAt: string | undefined,
  remoteUpdatedAt: string | undefined,
): boolean {
  if (!remoteUpdatedAt) return false;
  if (!localSourceUpdatedAt) return true;
  const localMs = Date.parse(localSourceUpdatedAt);
  const remoteMs = Date.parse(remoteUpdatedAt);
  if (!Number.isNaN(localMs) && !Number.isNaN(remoteMs)) {
    return remoteMs > localMs;
  }
  return remoteUpdatedAt !== localSourceUpdatedAt;
}

export async function syncShareToLocalBook(localBook: Book, full: ShareItem): Promise<{ book: Book; firstDocId?: string }> {
  const updatedBook = await browserLocalStore.updateBook(localBook.id, {
    title: full.title,
    author: full.book_meta?.author || full.author_name,
    cover: full.cover || 'slate-cobalt',
    description: full.description || '',
  });
  const allLocalDocs = await browserLocalStore.listDocs('');
  const bookDocs = allLocalDocs.filter((d) => d.book_id === localBook.id);
  const tracked = bookDocs.filter((d) => d.source_share_id === full.id);
  const candidateDocs = tracked.length > 0 ? [...tracked] : bookDocs.filter((d) => !d.source_share_id);

  const takeMatch = (chPath: string, chTitle: string): DocSummary | undefined => {
    const base = (chPath || '').replace(/\\/g, '/').split('/').pop() || '';
    const idx = candidateDocs.findIndex((d) => {
      const dBase = (d.path || '').replace(/\\/g, '/').split('/').pop() || '';
      return (
        (chPath && d.path === chPath) ||
        (base && dBase === base) ||
        (tracked.length > 0 && d.title === chTitle)
      );
    });
    if (idx >= 0) {
      return candidateDocs.splice(idx, 1)[0];
    }
    return undefined;
  };

  const orderedIds: string[] = [];
  let firstDocId = '';
  for (const ch of full.book_meta?.chapters || []) {
    const match = takeMatch(ch.path || '', ch.title);
    let savedDoc: Document;
    if (match) {
      savedDoc = await browserLocalStore.updateDoc(match.id, {
        book_id: localBook.id,
        group_name: ch.group_name || '',
        path: match.path,
        title: ch.title,
        content: ch.content || '',
        tags: ch.tags || [],
        summary: '从共享区同步更新章节',
      });
    } else {
      savedDoc = await browserLocalStore.createDoc({
        book_id: localBook.id,
        group_name: ch.group_name || '',
        path: ch.path || `${ch.title}.md`,
        title: ch.title,
        content: ch.content || '',
        tags: ch.tags || [],
      });
    }
    await browserLocalStore.linkDocShare(savedDoc.id, full.id, full.updated_at);
    orderedIds.push(savedDoc.id);
    if (!firstDocId) firstDocId = savedDoc.id;
  }

  for (const orphan of candidateDocs) {
    if (orphan.source_share_id === full.id) {
      await browserLocalStore.deleteDoc(orphan.id);
    }
  }
  const keptSet = new Set(orderedIds);
  for (const d of bookDocs) {
    if (d.source_share_id !== full.id && !keptSet.has(d.id)) {
      orderedIds.push(d.id);
    }
  }

  await browserLocalStore.reorderBookDocs(localBook.id, orderedIds, 'manual');
  const linked = await browserLocalStore.linkBookShare(updatedBook.id, full.id, full.updated_at);
  return { book: linked, firstDocId: firstDocId || undefined };
}

export async function syncShareToLocalDoc(localDoc: Document | DocSummary, full: ShareItem): Promise<Document> {
  const nextContent =
    full.kind === 'image'
      ? `# ${full.title}\n\n![${full.title}](/api/share/items/${encodeURIComponent(full.id)}/file)\n\n${full.description ? `${full.description}\n\n` : ''}> 移入自共享区 · 作者：${full.author_name}\n`
      : full.content || '';
  const updated = await browserLocalStore.updateDoc(localDoc.id, {
    book_id: localDoc.book_id || '',
    group_name: localDoc.group_name || '',
    path: localDoc.path,
    title: full.title,
    content: nextContent,
    tags: full.tags || [],
    summary: '从共享区同步更新',
  });
  return browserLocalStore.linkDocShare(updated.id, full.id, full.updated_at);
}
