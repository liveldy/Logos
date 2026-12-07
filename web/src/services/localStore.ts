import { Book, DocSummary, Document, DocVersion } from '../types';
import { storagePrefix } from '../config/edition';
import { deriveUnifiedDocMeta, sanitizeCoverValue } from '../utils/bookUtils';

const LOCAL_BOOKS_KEY = storagePrefix('logos_local_books_v1');
const LOCAL_DOCS_KEY = storagePrefix('logos_local_docs_v1');
const LOCAL_SEEDED_KEY = storagePrefix('logos_local_seeded_v1');

function replacePrimaryH1(content: string, newTitle: string): string {
  const clean = (newTitle || '').trim();
  if (!clean) return content;
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  let fenceChar = '';
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const fm = /^(\s*)(```|~~~)/.exec(lines[i]);
    if (fm) {
      const ch = fm[2][0];
      if (!inFence) {
        inFence = true;
        fenceChar = ch;
      } else if (ch === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (!inFence && /^#\s+/.test(trimmed)) {
      lines[i] = `# ${clean}`;
      return lines.join('\n');
    }
  }
  return content;
}

function readBooks(): Book[] {
  try {
    const raw = localStorage.getItem(LOCAL_BOOKS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeBooks(books: Book[]) {
  localStorage.setItem(LOCAL_BOOKS_KEY, JSON.stringify(books));
}

function readDocs(): Document[] {
  try {
    const raw = localStorage.getItem(LOCAL_DOCS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeDocs(docs: Document[]) {
  localStorage.setItem(LOCAL_DOCS_KEY, JSON.stringify(docs));
}

function getWailsApp() {
  return window.go?.main?.App;
}

export const hasDesktopNativeVault = (): boolean => !!getWailsApp()?.LocalListBooks;

export const isWebCloudOnlyClient = (): boolean => !hasDesktopNativeVault() && !window.LogosAndroidBridge;

export const browserLocalStore = {
  seedIfEmpty() {
    if (isWebCloudOnlyClient()) return;
    // #2 Seed strictly once so deleting all starter notes never regenerates them
    if (localStorage.getItem(LOCAL_SEEDED_KEY) === '1') return;
    if (readDocs().length > 0 || readBooks().length > 0) {
      localStorage.setItem(LOCAL_SEEDED_KEY, '1');
      return;
    }
    const now = new Date().toISOString();
    const book: Book = {
      id: 'local_book_default',
      slug: '本地随手笔记',
      title: '本地随手笔记',
      author: '本地用户',
      cover: '',
      description: '本地书籍与 Markdown + LaTeX 笔记',
      tags: ['本地'],
      sort_mode: 'manual',
      doc_count: 1,
      storage: 'local',
      created_at: now,
      updated_at: now,
    };
    const doc: Document = {
      id: 'local_doc_welcome',
      book_id: book.id,
      group_name: '入门',
      sort_order: 1,
      path: '本地随手笔记/快速草稿.md',
      title: '快速草稿',
      content: `# 快速草稿

这篇文档保存于本地知识库；支持 Markdown、LaTeX 公式与工程绘图：

$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\,\\mathrm{d}x = \\sqrt{\\pi}
$$
`,
      tags: ['本地', 'LaTeX'],
      word_count: 86,
      updated_by: 'local',
      storage: 'local',
      created_at: now,
      updated_at: now,
    };
    writeBooks([book]);
    writeDocs([doc]);
    localStorage.setItem(LOCAL_SEEDED_KEY, '1');
  },

  async listBooks(): Promise<Book[]> {
    const native = getWailsApp();
    if (native?.LocalListBooks) {
      const list = await native.LocalListBooks();
      return list.map((b) => ({ ...b, storage: 'local' as const }));
    }
    if (isWebCloudOnlyClient()) return [];
    this.seedIfEmpty();
    const docs = readDocs();
    return readBooks().map((b) => ({
      ...b,
      sort_mode: b.sort_mode || 'manual',
      storage: 'local' as const,
      doc_count: docs.filter((d) => d.book_id === b.id).length,
    }));
  },

  async createBook(payload: { title: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Book> {
    const cleanCover = sanitizeCoverValue(payload.cover, '');
    const native = getWailsApp();
    if (native?.LocalCreateBook) {
      const b = await native.LocalCreateBook(payload.title, payload.author || '', cleanCover, payload.description || '');
      return { ...b, storage: 'local' };
    }
    const now = new Date().toISOString();
    const books = readBooks();
    const title = (payload.title || '').trim() || '未命名书籍';
    const b: Book = {
      id: 'local_book_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      slug: title.replace(/[<>:"/\\|?*]+/g, '_'),
      title,
      author: (payload.author || '本地用户').trim(),
      cover: cleanCover,
      description: (payload.description || '').trim(),
      tags: payload.tags || [],
      sort_mode: 'manual',
      doc_count: 0,
      storage: 'local',
      created_at: now,
      updated_at: now,
    };
    writeBooks([b, ...books]);
    localStorage.setItem(LOCAL_SEEDED_KEY, '1');
    return b;
  },

  async updateBook(id: string, payload: { title?: string; author?: string; cover?: string; description?: string }): Promise<Book> {
    const native = getWailsApp();
    if (native?.LocalUpdateBook) {
      const b = await native.LocalUpdateBook(id, payload.title || '', payload.author || '', payload.cover || '', payload.description || '');
      return { ...b, storage: 'local' };
    }
    const books = readBooks();
    const idx = books.findIndex((b) => b.id === id);
    if (idx < 0) throw new Error('本地书籍不存在');
    const updated: Book = {
      ...books[idx],
      title: payload.title !== undefined ? payload.title : books[idx].title,
      author: payload.author !== undefined ? payload.author : books[idx].author,
      cover: payload.cover !== undefined ? payload.cover : books[idx].cover,
      description: payload.description !== undefined ? payload.description : books[idx].description,
      updated_at: new Date().toISOString(),
      storage: 'local',
    };
    books[idx] = updated;
    writeBooks(books);
    return updated;
  },

  async deleteBook(id: string, deleteDocs: boolean): Promise<void> {
    const native = getWailsApp();
    if (native?.LocalDeleteBook) {
      await native.LocalDeleteBook(id, deleteDocs);
      return;
    }
    writeBooks(readBooks().filter((b) => b.id !== id));
    const docs = readDocs();
    if (deleteDocs) {
      writeDocs(docs.filter((d) => d.book_id !== id));
    } else {
      writeDocs(docs.map((d) => (d.book_id === id ? { ...d, book_id: '', group_name: '', sort_order: 0 } : d)));
    }
  },

  async reorderBookDocs(bookId: string, docIds: string[], sortMode: 'manual' | 'name' | 'date'): Promise<void> {
    const native = getWailsApp();
    if (native?.LocalReorderBookDocs) {
      await native.LocalReorderBookDocs(bookId, docIds, sortMode);
      return;
    }
    const now = new Date().toISOString();
    const books = readBooks().map((b) => (b.id === bookId ? { ...b, sort_mode: sortMode, updated_at: now } : b));
    writeBooks(books);
    const ordMap = new Map<string, number>();
    docIds.forEach((did, idx) => ordMap.set(did, idx + 1));
    const docs = readDocs().map((d) =>
      d.book_id === bookId && ordMap.has(d.id) ? { ...d, sort_order: ordMap.get(d.id)! } : d,
    );
    writeDocs(docs);
  },

  async renameBookGroup(bookId: string, oldGroup: string, newGroup: string): Promise<void> {
    const native = getWailsApp();
    if (native?.LocalRenameBookGroup) {
      await native.LocalRenameBookGroup(bookId, oldGroup, newGroup);
      return;
    }
    const cleanNew = newGroup.trim();
    writeDocs(
      readDocs().map((d) => (d.book_id === bookId && (d.group_name || '') === oldGroup ? { ...d, group_name: cleanNew } : d)),
    );
  },

  async listDocs(q = ''): Promise<DocSummary[]> {
    const native = getWailsApp();
    if (native?.LocalListDocs) {
      const list = await native.LocalListDocs(q);
      return list.map((d) => ({ ...d, storage: 'local' as const }));
    }
    if (isWebCloudOnlyClient()) return [];
    this.seedIfEmpty();
    const low = q.trim().toLowerCase();
    return readDocs()
      .filter(
        (d) =>
          !low ||
          d.title.toLowerCase().includes(low) ||
          d.content.toLowerCase().includes(low) ||
          d.path.toLowerCase().includes(low),
      )
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .map((d) => ({ ...d, storage: 'local' as const }));
  },

  async getDoc(id: string): Promise<Document> {
    const native = getWailsApp();
    if (native?.LocalGetDoc) {
      const d = await native.LocalGetDoc(id);
      return { ...d, storage: 'local' };
    }
    const found = readDocs().find((d) => d.id === id);
    if (!found) throw new Error('本地文档不存在');
    return { ...found, storage: 'local' };
  },

  async createDoc(payload: {
    book_id?: string;
    group_name?: string;
    path: string;
    title?: string;
    content: string;
    tags?: string[];
  }): Promise<Document> {
    const books = await this.listBooks().catch(() => readBooks());
    const targetBook = books.find((b) => b.id === payload.book_id);
    const derived = deriveUnifiedDocMeta(payload.content || '', payload.path || '', targetBook ? targetBook.slug : '', payload.title || '');

    const native = getWailsApp();
    if (native?.LocalCreateDoc) {
      const d = await native.LocalCreateDoc(
        payload.book_id || '',
        payload.group_name || '',
        derived.path,
        derived.title,
        payload.content || '',
        payload.tags || [],
      );
      return { ...d, storage: 'local' };
    }
    const now = new Date().toISOString();
    const docs = readDocs();
    let cleanPath = derived.path;
    if (docs.some((ex) => ex.path === cleanPath)) {
      cleanPath = cleanPath.replace(/\.md$/i, `-${Date.now().toString(36).slice(-4)}.md`);
    }
    const maxOrd = docs.reduce((mx, d) => (d.book_id === (payload.book_id || '') ? Math.max(mx, d.sort_order || 0) : mx), 0);
    const d: Document = {
      id: 'local_doc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      book_id: targetBook ? targetBook.id : '',
      group_name: targetBook ? (payload.group_name || '').trim() : '',
      sort_order: maxOrd + 1,
      path: cleanPath,
      title: derived.title,
      content: payload.content || '',
      tags: payload.tags || [],
      word_count: (payload.content || '').length,
      updated_by: 'local',
      storage: 'local',
      created_at: now,
      updated_at: now,
    };
    writeDocs([d, ...docs]);
    localStorage.setItem(LOCAL_SEEDED_KEY, '1');
    return d;
  },

  async updateDoc(
    id: string,
    payload: { book_id?: string; group_name?: string; path?: string; title?: string; content: string; tags?: string[]; summary?: string },
  ): Promise<Document> {
    const existingList = await this.listDocs('').catch(() => []);
    const existingDoc = existingList.find((d) => d.id === id);
    const books = await this.listBooks().catch(() => readBooks());
    const effBookId = payload.book_id !== undefined ? payload.book_id : existingDoc?.book_id || '';
    const effBook = books.find((b) => b.id === effBookId);
    const derived = deriveUnifiedDocMeta(
      payload.content,
      payload.path || existingDoc?.path || '',
      effBookId ? (effBook?.slug || undefined) : '',
      payload.title || existingDoc?.title || '',
    );

    const native = getWailsApp();
    if (native?.LocalUpdateDoc) {
      const d = await native.LocalUpdateDoc(
        id,
        payload.book_id !== undefined ? payload.book_id : '__KEEP__',
        payload.group_name !== undefined ? payload.group_name : '__KEEP__',
        derived.path,
        derived.title,
        payload.content,
        payload.tags || [],
        payload.summary || '更新文档',
      );
      return { ...d, storage: 'local' };
    }
    const docs = readDocs();
    const idx = docs.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('本地文档不存在');
    const nextBookId = payload.book_id !== undefined ? payload.book_id : docs[idx].book_id;
    const nextGroup = nextBookId ? (payload.group_name !== undefined ? payload.group_name.trim() : docs[idx].group_name || '') : '';
    let finalPath = derived.path;
    if (docs.some((ex, i) => i !== idx && ex.path === finalPath)) {
      finalPath = finalPath.replace(/\.md$/i, `-${docs[idx].id.slice(-4)}.md`);
    }
    const updated: Document = {
      ...docs[idx],
      book_id: nextBookId,
      group_name: nextGroup,
      path: finalPath,
      title: derived.title,
      content: payload.content,
      tags: payload.tags || docs[idx].tags,
      word_count: payload.content.length,
      updated_at: new Date().toISOString(),
      storage: 'local',
    };
    docs[idx] = updated;
    writeDocs(docs);
    return updated;
  },

  async deleteDoc(id: string): Promise<void> {
    const native = getWailsApp();
    if (native?.LocalDeleteDoc) {
      await native.LocalDeleteDoc(id);
      return;
    }
    writeDocs(readDocs().filter((d) => d.id !== id));
  },

  async batchMoveDocs(docIds: string[], bookId?: string, groupName?: string): Promise<Document[]> {
    const out: Document[] = [];
    for (const id of docIds) {
      const full = await this.getDoc(id);
      const updated = await this.updateDoc(id, {
        ...(bookId !== undefined ? { book_id: bookId } : {}),
        ...(groupName !== undefined ? { group_name: groupName } : {}),
        title: full.title,
        content: full.content,
        tags: full.tags,
        summary: '批量移动文档',
      });
      out.push(updated);
    }
    return out;
  },

  async batchRenameDocs(items: { id: string; title: string }[]): Promise<Document[]> {
    const out: Document[] = [];
    for (const it of items) {
      const cleanTitle = (it.title || '').trim();
      if (!cleanTitle) continue;
      const full = await this.getDoc(it.id);
      const nextContent = replacePrimaryH1(full.content, cleanTitle);
      const updated = await this.updateDoc(it.id, {
        book_id: full.book_id,
        group_name: full.group_name,
        title: cleanTitle,
        content: nextContent,
        tags: full.tags,
        summary: '批量重命名文档',
      });
      out.push(updated);
    }
    return out;
  },

  async batchDeleteDocs(docIds: string[]): Promise<number> {
    let count = 0;
    for (const id of docIds) {
      await this.deleteDoc(id);
      count++;
    }
    return count;
  },

  async batchRenameBooks(items: { id: string; title: string }[]): Promise<Book[]> {
    const out: Book[] = [];
    for (const it of items) {
      const cleanTitle = (it.title || '').trim();
      if (!cleanTitle) continue;
      const updated = await this.updateBook(it.id, { title: cleanTitle });
      out.push(updated);
    }
    return out;
  },

  async batchDeleteBooks(bookIds: string[], deleteDocs: boolean): Promise<number> {
    let count = 0;
    for (const id of bookIds) {
      await this.deleteBook(id, deleteDocs);
      count++;
    }
    return count;
  },

  async setBookArchived(id: string, archived: boolean): Promise<Book> {
    const native = getWailsApp();
    if (native?.LocalSetBookArchived) {
      const b = await native.LocalSetBookArchived(id, archived);
      return { ...b, storage: 'local' };
    }
    const books = readBooks();
    const idx = books.findIndex((b) => b.id === id);
    if (idx < 0) throw new Error('本地书籍不存在');
    const now = new Date().toISOString();
    const updated: Book = {
      ...books[idx],
      archived,
      archived_at: archived ? now : '',
      updated_at: now,
      storage: 'local',
    };
    books[idx] = updated;
    writeBooks(books);
    return updated;
  },

  async batchArchiveBooks(bookIds: string[], archived: boolean): Promise<Book[]> {
    const native = getWailsApp();
    if (native?.LocalBatchSetBooksArchived) {
      const list = await native.LocalBatchSetBooksArchived(bookIds, archived);
      return (list || []).map((b) => ({ ...b, storage: 'local' as const }));
    }
    const targets = new Set(bookIds);
    const now = new Date().toISOString();
    const books = readBooks();
    const out: Book[] = [];
    const nextBooks = books.map((b) => {
      if (!targets.has(b.id)) return b;
      const upd: Book = {
        ...b,
        archived,
        archived_at: archived ? now : '',
        updated_at: now,
        storage: 'local',
      };
      out.push(upd);
      return upd;
    });
    writeBooks(nextBooks);
    return out;
  },

  async setDocArchived(id: string, archived: boolean): Promise<Document> {
    const native = getWailsApp();
    if (native?.LocalSetDocArchived) {
      const d = await native.LocalSetDocArchived(id, archived);
      return { ...d, storage: 'local' };
    }
    const docs = readDocs();
    const idx = docs.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('本地文档不存在');
    const now = new Date().toISOString();
    const updated: Document = {
      ...docs[idx],
      archived,
      archived_at: archived ? now : '',
      updated_at: now,
      storage: 'local',
    };
    docs[idx] = updated;
    writeDocs(docs);
    return updated;
  },

  async batchArchiveDocs(docIds: string[], archived: boolean): Promise<Document[]> {
    const native = getWailsApp();
    if (native?.LocalBatchSetDocsArchived) {
      const list = await native.LocalBatchSetDocsArchived(docIds, archived);
      return (list || []).map((d) => ({ ...d, storage: 'local' as const }));
    }
    const targets = new Set(docIds);
    const now = new Date().toISOString();
    const docs = readDocs();
    const out: Document[] = [];
    const nextDocs = docs.map((d) => {
      if (!targets.has(d.id)) return d;
      const upd: Document = {
        ...d,
        archived,
        archived_at: archived ? now : '',
        updated_at: now,
        storage: 'local',
      };
      out.push(upd);
      return upd;
    });
    writeDocs(nextDocs);
    return out;
  },

  async linkBookShare(bookId: string, shareId: string, shareUpdatedAt: string): Promise<Book> {
    const native = getWailsApp();
    if (native?.LocalLinkBookShare) {
      const b = await native.LocalLinkBookShare(bookId, shareId, shareUpdatedAt);
      return { ...b, storage: 'local' };
    }
    const books = readBooks();
    const idx = books.findIndex((b) => b.id === bookId);
    if (idx < 0) throw new Error('本地书籍不存在');
    const updated: Book = {
      ...books[idx],
      source_share_id: shareId,
      source_share_updated_at: shareUpdatedAt,
      storage: 'local',
    };
    books[idx] = updated;
    writeBooks(books);
    return updated;
  },

  async linkDocShare(docId: string, shareId: string, shareUpdatedAt: string): Promise<Document> {
    const native = getWailsApp();
    if (native?.LocalLinkDocShare) {
      const d = await native.LocalLinkDocShare(docId, shareId, shareUpdatedAt);
      return { ...d, storage: 'local' };
    }
    const docs = readDocs();
    const idx = docs.findIndex((d) => d.id === docId);
    if (idx < 0) throw new Error('本地文档不存在');
    const updated: Document = {
      ...docs[idx],
      source_share_id: shareId,
      source_share_updated_at: shareUpdatedAt,
      storage: 'local',
    };
    docs[idx] = updated;
    writeDocs(docs);
    return updated;
  },

  async listVersions(id: string): Promise<DocVersion[]> {
    const native = getWailsApp();
    if (native?.LocalListVersions) {
      return native.LocalListVersions(id);
    }
    return [];
  },

  async restoreSnapshot(docsSnap: Document[]): Promise<void> {
    const native = getWailsApp();
    if (native?.LocalUpdateDoc && native?.LocalCreateDoc) {
      const cur = await this.listDocs('');
      const curIds = new Set(cur.map((d) => d.id));
      for (const s of docsSnap) {
        if (curIds.has(s.id)) {
          await native.LocalUpdateDoc(s.id, s.book_id || '', s.group_name || '', s.path, s.title, s.content, s.tags || [], '中断自动回退');
        }
      }
      return;
    }
    writeDocs(docsSnap);
  },
};
