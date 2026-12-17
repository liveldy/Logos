import { Book, DocSummary, Document, DocVersion } from '../types';
import { storagePrefix } from '../config/edition';
import { deriveUnifiedDocMeta, sanitizeCoverValue, splitDerivedDocExt } from '../utils/bookUtils';
import { isResumeMarkdownDoc, validateStrictResumeDoc } from '../utils/resumeModel';
import {
  LogosLockError,
  getBrowserLocalCooldownUntil,
  grantBrowserLocalCooldown,
  hashBrowserLocalPassword,
  revokeBrowserLocalCooldown,
  throwIfLockErrorMsg,
  verifyBrowserLocalPassword,
} from './localLock';

type LocalBookRecord = Book & { password_hash?: string };
type LocalDocRecord = Document & { password_hash?: string };

async function wrapWails<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    return throwIfLockErrorMsg(err, 'local');
  }
}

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

function readBooks(): LocalBookRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_BOOKS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeBooks(books: LocalBookRecord[]) {
  localStorage.setItem(LOCAL_BOOKS_KEY, JSON.stringify(books));
}

function readDocs(): LocalDocRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_DOCS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeDocs(docs: LocalDocRecord[]) {
  localStorage.setItem(LOCAL_DOCS_KEY, JSON.stringify(docs));
}

function sanitizeBook(b: LocalBookRecord, docs: LocalDocRecord[]): Book {
  const hasPwd = !!(b.password_hash || '').trim();
  const until = hasPwd ? getBrowserLocalCooldownUntil('book', b.id) : 0;
  const { password_hash: _ph, ...rest } = b;
  return {
    ...rest,
    sort_mode: rest.sort_mode || 'manual',
    storage: 'local' as const,
    doc_count: docs.filter((d) => d.book_id === b.id).length,
    has_password: hasPwd,
    locked: hasPwd ? until === 0 : false,
    unlocked_until: hasPwd ? until : 0,
  };
}

function sanitizeDoc(d: LocalDocRecord, books: LocalBookRecord[], stripLockedContent: boolean): Document {
  const docHasPwd = !!(d.password_hash || '').trim();
  const parentBook = books.find((b) => b.id === d.book_id);
  const bookHasPwd = !!(parentBook?.password_hash || '').trim();
  let locked = false;
  let minUntil = 0;

  if (bookHasPwd && parentBook) {
    const bu = getBrowserLocalCooldownUntil('book', parentBook.id);
    if (!bu) {
      locked = true;
    } else {
      minUntil = bu;
    }
  }
  if (docHasPwd) {
    const du = getBrowserLocalCooldownUntil('doc', d.id);
    if (!du) {
      locked = true;
      minUntil = 0;
    } else if (!locked && (!minUntil || du < minUntil)) {
      minUntil = du;
    }
  }

  const { password_hash: _ph, ...rest } = d;
  return {
    ...rest,
    content: locked && stripLockedContent ? '' : rest.content,
    storage: 'local' as const,
    has_password: docHasPwd,
    book_has_password: bookHasPwd,
    locked,
    unlocked_until: locked ? 0 : minUntil,
  };
}

function checkBrowserBookUnlocked(book: LocalBookRecord | undefined) {
  if (!book || !(book.password_hash || '').trim()) return;
  if (!getBrowserLocalCooldownUntil('book', book.id)) {
    throw new LogosLockError(`「${book.title}」已设置密码锁定，请先输入密码解锁（解锁后 1 小时内免密）`, {
      target_type: 'book',
      target_id: book.id,
      title: book.title,
      storage: 'local',
    });
  }
}

function checkBrowserDocUnlocked(doc: LocalDocRecord, books: LocalBookRecord[]) {
  const parentBook = books.find((b) => b.id === doc.book_id);
  checkBrowserBookUnlocked(parentBook);
  if ((doc.password_hash || '').trim() && !getBrowserLocalCooldownUntil('doc', doc.id)) {
    throw new LogosLockError(`「${doc.title}」已设置密码锁定，请先输入密码解锁（解锁后 1 小时内免密）`, {
      target_type: 'doc',
      target_id: doc.id,
      title: doc.title,
      storage: 'local',
    });
  }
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
      const list = await wrapWails(() => native.LocalListBooks!());
      return list.map((b) => ({ ...b, storage: 'local' as const }));
    }
    if (isWebCloudOnlyClient()) return [];
    this.seedIfEmpty();
    const docs = readDocs();
    return readBooks().map((b) => sanitizeBook(b, docs));
  },

  async createBook(payload: { title: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Book> {
    const cleanCover = sanitizeCoverValue(payload.cover, '');
    const native = getWailsApp();
    if (native?.LocalCreateBook) {
      const b = await wrapWails(() => native.LocalCreateBook!(payload.title, payload.author || '', cleanCover, payload.description || ''));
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
      const b = await wrapWails(() => native.LocalUpdateBook!(id, payload.title || '', payload.author || '', payload.cover || '', payload.description || ''));
      return { ...b, storage: 'local' };
    }
    const books = readBooks();
    const idx = books.findIndex((b) => b.id === id);
    if (idx < 0) throw new Error('本地书籍不存在');
    checkBrowserBookUnlocked(books[idx]);
    const updated: LocalBookRecord = {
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
    return sanitizeBook(updated, readDocs());
  },

  async deleteBook(id: string, deleteDocs: boolean): Promise<void> {
    const native = getWailsApp();
    if (native?.LocalDeleteBook) {
      await wrapWails(() => native.LocalDeleteBook!(id, deleteDocs));
      return;
    }
    const books = readBooks();
    const target = books.find((b) => b.id === id);
    checkBrowserBookUnlocked(target);
    const docs = readDocs();
    for (const d of docs) {
      if (d.book_id === id && deleteDocs && (d.password_hash || '').trim() && !getBrowserLocalCooldownUntil('doc', d.id)) {
        checkBrowserDocUnlocked(d, books);
      }
    }
    writeBooks(books.filter((b) => b.id !== id));
    revokeBrowserLocalCooldown('book', id);
    if (deleteDocs) {
      docs.filter((d) => d.book_id === id).forEach((d) => revokeBrowserLocalCooldown('doc', d.id));
      writeDocs(docs.filter((d) => d.book_id !== id));
    } else {
      writeDocs(docs.map((d) => (d.book_id === id ? { ...d, book_id: '', group_name: '', sort_order: 0 } : d)));
    }
  },

  async reorderBookDocs(bookId: string, docIds: string[], sortMode: 'manual' | 'name' | 'date'): Promise<void> {
    const native = getWailsApp();
    if (native?.LocalReorderBookDocs) {
      await wrapWails(() => native.LocalReorderBookDocs!(bookId, docIds, sortMode));
      return;
    }
    const now = new Date().toISOString();
    const rawBooks = readBooks();
    const target = rawBooks.find((b) => b.id === bookId);
    checkBrowserBookUnlocked(target);
    const books = rawBooks.map((b) => (b.id === bookId ? { ...b, sort_mode: sortMode, updated_at: now } : b));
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
      await wrapWails(() => native.LocalRenameBookGroup!(bookId, oldGroup, newGroup));
      return;
    }
    const rawBooks = readBooks();
    checkBrowserBookUnlocked(rawBooks.find((b) => b.id === bookId));
    const cleanNew = newGroup.trim();
    writeDocs(
      readDocs().map((d) => (d.book_id === bookId && (d.group_name || '') === oldGroup ? { ...d, group_name: cleanNew } : d)),
    );
  },

  async listDocs(q = ''): Promise<DocSummary[]> {
    const native = getWailsApp();
    if (native?.LocalListDocs) {
      const list = await wrapWails(() => native.LocalListDocs!(q));
      return list.map((d) => ({ ...d, storage: 'local' as const }));
    }
    if (isWebCloudOnlyClient()) return [];
    this.seedIfEmpty();
    const low = q.trim().toLowerCase();
    const books = readBooks();
    return readDocs()
      .map((d) => sanitizeDoc(d, books, true))
      .filter((d) => {
        if (!low) return true;
        if (d.title.toLowerCase().includes(low) || d.path.toLowerCase().includes(low)) return true;
        return !d.locked && d.content.toLowerCase().includes(low);
      })
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  },

  async getDoc(id: string): Promise<Document> {
    const native = getWailsApp();
    if (native?.LocalGetDoc) {
      const d = await wrapWails(() => native.LocalGetDoc!(id));
      return { ...d, storage: 'local' };
    }
    const books = readBooks();
    const found = readDocs().find((d) => d.id === id);
    if (!found) throw new Error('本地文档不存在');
    checkBrowserDocUnlocked(found, books);
    return sanitizeDoc(found, books, true);
  },

  async createDoc(payload: {
    book_id?: string;
    group_name?: string;
    path: string;
    title?: string;
    content: string;
    tags?: string[];
  }): Promise<Document> {
    const check = validateStrictResumeDoc(payload.content || '', payload.path);
    if (!check.valid) {
      throw new Error(check.error || '简历文档（.resume.md）格式不完整');
    }
    const books = await this.listBooks().catch(() => readBooks());
    const targetBook = books.find((b) => b.id === payload.book_id);
    const derived = deriveUnifiedDocMeta(payload.content || '', payload.path || '', targetBook ? targetBook.slug : '', payload.title || '');

    const native = getWailsApp();
    if (native?.LocalCreateDoc) {
      const d = await wrapWails(() =>
        native.LocalCreateDoc!(
          payload.book_id || '',
          payload.group_name || '',
          derived.path,
          derived.title,
          payload.content || '',
          payload.tags || [],
        ),
      );
      return { ...d, storage: 'local' };
    }
    const rawBooks = readBooks();
    if (payload.book_id) {
      checkBrowserBookUnlocked(rawBooks.find((b) => b.id === payload.book_id));
    }
    const now = new Date().toISOString();
    const docs = readDocs();
    let cleanPath = derived.path;
    if (docs.some((ex) => ex.path === cleanPath)) {
      const sp = splitDerivedDocExt(cleanPath);
      cleanPath = `${sp.stem}-${Date.now().toString(36).slice(-4)}${sp.ext}`;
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
    return sanitizeDoc(d, rawBooks, true);
  },

  async updateDoc(
    id: string,
    payload: { book_id?: string; group_name?: string; path?: string; title?: string; content: string; tags?: string[]; summary?: string },
  ): Promise<Document> {
    const existingList = await this.listDocs('').catch(() => []);
    const existingDoc = existingList.find((d) => d.id === id);
    const targetDocPath = payload.path || existingDoc?.path || '';
    const check = validateStrictResumeDoc(payload.content || '', targetDocPath);
    if (!check.valid) {
      throw new Error(check.error || '简历文档（.resume.md）格式不完整');
    }
    if (!getWailsApp()?.LocalUpdateDoc) {
      const rawExisting = readDocs().find((d) => d.id === id);
      if (rawExisting && isResumeMarkdownDoc(rawExisting.content || '', rawExisting.path) && !isResumeMarkdownDoc(payload.content || '', targetDocPath)) {
        throw new Error('简历文档（.resume.md）必须保留有效的简历指令');
      }
    }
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
      const d = await wrapWails(() =>
        native.LocalUpdateDoc!(
          id,
          payload.book_id !== undefined ? payload.book_id : '__KEEP__',
          payload.group_name !== undefined ? payload.group_name : '__KEEP__',
          derived.path,
          derived.title,
          payload.content,
          payload.tags || [],
          payload.summary || '更新文档',
        ),
      );
      return { ...d, storage: 'local' };
    }
    const rawBooks = readBooks();
    const docs = readDocs();
    const idx = docs.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('本地文档不存在');
    checkBrowserDocUnlocked(docs[idx], rawBooks);
    const nextBookId = payload.book_id !== undefined ? payload.book_id : docs[idx].book_id;
    if (nextBookId && nextBookId !== docs[idx].book_id) {
      checkBrowserBookUnlocked(rawBooks.find((b) => b.id === nextBookId));
    }
    const nextGroup = nextBookId ? (payload.group_name !== undefined ? payload.group_name.trim() : docs[idx].group_name || '') : '';
    let finalPath = derived.path;
    if (docs.some((ex, i) => i !== idx && ex.path === finalPath)) {
      const sp = splitDerivedDocExt(finalPath);
      finalPath = `${sp.stem}-${docs[idx].id.slice(-4)}${sp.ext}`;
    }
    const updated: LocalDocRecord = {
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
    return sanitizeDoc(updated, rawBooks, true);
  },

  async deleteDoc(id: string): Promise<void> {
    const native = getWailsApp();
    if (native?.LocalDeleteDoc) {
      await wrapWails(() => native.LocalDeleteDoc!(id));
      return;
    }
    const rawBooks = readBooks();
    const docs = readDocs();
    const found = docs.find((d) => d.id === id);
    if (found) checkBrowserDocUnlocked(found, rawBooks);
    revokeBrowserLocalCooldown('doc', id);
    writeDocs(docs.filter((d) => d.id !== id));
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
      const b = await wrapWails(() => native.LocalSetBookArchived!(id, archived));
      return { ...b, storage: 'local' };
    }
    const books = readBooks();
    const idx = books.findIndex((b) => b.id === id);
    if (idx < 0) throw new Error('本地书籍不存在');
    checkBrowserBookUnlocked(books[idx]);
    const now = new Date().toISOString();
    const updated: LocalBookRecord = {
      ...books[idx],
      archived,
      archived_at: archived ? now : '',
      updated_at: now,
      storage: 'local',
    };
    books[idx] = updated;
    writeBooks(books);
    return sanitizeBook(updated, readDocs());
  },

  async batchArchiveBooks(bookIds: string[], archived: boolean): Promise<Book[]> {
    const native = getWailsApp();
    if (native?.LocalBatchSetBooksArchived) {
      const list = await wrapWails(() => native.LocalBatchSetBooksArchived!(bookIds, archived));
      return (list || []).map((b) => ({ ...b, storage: 'local' as const }));
    }
    const targets = new Set(bookIds);
    const now = new Date().toISOString();
    const books = readBooks();
    for (const b of books) {
      if (targets.has(b.id)) checkBrowserBookUnlocked(b);
    }
    const docs = readDocs();
    const out: Book[] = [];
    const nextBooks = books.map((b) => {
      if (!targets.has(b.id)) return b;
      const upd: LocalBookRecord = {
        ...b,
        archived,
        archived_at: archived ? now : '',
        updated_at: now,
        storage: 'local',
      };
      out.push(sanitizeBook(upd, docs));
      return upd;
    });
    writeBooks(nextBooks);
    return out;
  },

  async setDocArchived(id: string, archived: boolean): Promise<Document> {
    const native = getWailsApp();
    if (native?.LocalSetDocArchived) {
      const d = await wrapWails(() => native.LocalSetDocArchived!(id, archived));
      return { ...d, storage: 'local' };
    }
    const books = readBooks();
    const docs = readDocs();
    const idx = docs.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('本地文档不存在');
    checkBrowserDocUnlocked(docs[idx], books);
    const now = new Date().toISOString();
    const updated: LocalDocRecord = {
      ...docs[idx],
      archived,
      archived_at: archived ? now : '',
      updated_at: now,
      storage: 'local',
    };
    docs[idx] = updated;
    writeDocs(docs);
    return sanitizeDoc(updated, books, true);
  },

  async batchArchiveDocs(docIds: string[], archived: boolean): Promise<Document[]> {
    const native = getWailsApp();
    if (native?.LocalBatchSetDocsArchived) {
      const list = await wrapWails(() => native.LocalBatchSetDocsArchived!(docIds, archived));
      return (list || []).map((d) => ({ ...d, storage: 'local' as const }));
    }
    const targets = new Set(docIds);
    const now = new Date().toISOString();
    const books = readBooks();
    const docs = readDocs();
    for (const d of docs) {
      if (targets.has(d.id)) checkBrowserDocUnlocked(d, books);
    }
    const out: Document[] = [];
    const nextDocs = docs.map((d) => {
      if (!targets.has(d.id)) return d;
      const upd: LocalDocRecord = {
        ...d,
        archived,
        archived_at: archived ? now : '',
        updated_at: now,
        storage: 'local',
      };
      out.push(sanitizeDoc(upd, books, true));
      return upd;
    });
    writeDocs(nextDocs);
    return out;
  },

  async linkBookShare(bookId: string, shareId: string, shareUpdatedAt: string): Promise<Book> {
    const native = getWailsApp();
    if (native?.LocalLinkBookShare) {
      const b = await wrapWails(() => native.LocalLinkBookShare!(bookId, shareId, shareUpdatedAt));
      return { ...b, storage: 'local' };
    }
    const books = readBooks();
    const idx = books.findIndex((b) => b.id === bookId);
    if (idx < 0) throw new Error('本地书籍不存在');
    const updated: LocalBookRecord = {
      ...books[idx],
      source_share_id: shareId,
      source_share_updated_at: shareUpdatedAt,
      storage: 'local',
    };
    books[idx] = updated;
    writeBooks(books);
    return sanitizeBook(updated, readDocs());
  },

  async linkDocShare(docId: string, shareId: string, shareUpdatedAt: string): Promise<Document> {
    const native = getWailsApp();
    if (native?.LocalLinkDocShare) {
      const d = await wrapWails(() => native.LocalLinkDocShare!(docId, shareId, shareUpdatedAt));
      return { ...d, storage: 'local' };
    }
    const books = readBooks();
    const docs = readDocs();
    const idx = docs.findIndex((d) => d.id === docId);
    if (idx < 0) throw new Error('本地文档不存在');
    const updated: LocalDocRecord = {
      ...docs[idx],
      source_share_id: shareId,
      source_share_updated_at: shareUpdatedAt,
      storage: 'local',
    };
    docs[idx] = updated;
    writeDocs(docs);
    return sanitizeDoc(updated, books, true);
  },

  async listVersions(id: string): Promise<DocVersion[]> {
    const native = getWailsApp();
    if (native?.LocalListVersions) {
      return wrapWails(() => native.LocalListVersions!(id));
    }
    return [];
  },

  async setBookPassword(id: string, password: string, currentPassword = ''): Promise<Book> {
    const native = getWailsApp();
    if (native?.LocalSetBookPassword) {
      const b = await wrapWails(() => native.LocalSetBookPassword!(id, password, currentPassword));
      return { ...b, storage: 'local' };
    }
    const books = readBooks();
    const idx = books.findIndex((b) => b.id === id);
    if (idx < 0) throw new Error('本地书籍不存在');
    const existingHash = (books[idx].password_hash || '').trim();
    if (existingHash && !(await verifyBrowserLocalPassword(currentPassword, existingHash))) {
      throw new Error('原密码错误，无法修改书籍密码');
    }
    const newHash = await hashBrowserLocalPassword(password);
    revokeBrowserLocalCooldown('book', id);
    const updated: LocalBookRecord = { ...books[idx], password_hash: newHash, updated_at: new Date().toISOString() };
    books[idx] = updated;
    writeBooks(books);
    return sanitizeBook(updated, readDocs());
  },

  async removeBookPassword(id: string, password: string): Promise<Book> {
    const native = getWailsApp();
    if (native?.LocalRemoveBookPassword) {
      const b = await wrapWails(() => native.LocalRemoveBookPassword!(id, password));
      return { ...b, storage: 'local' };
    }
    const books = readBooks();
    const idx = books.findIndex((b) => b.id === id);
    if (idx < 0) throw new Error('本地书籍不存在');
    const existingHash = (books[idx].password_hash || '').trim();
    if (existingHash && !(await verifyBrowserLocalPassword(password, existingHash))) {
      throw new Error('密码错误，无法移除书籍密码');
    }
    revokeBrowserLocalCooldown('book', id);
    const updated: LocalBookRecord = { ...books[idx], password_hash: '', updated_at: new Date().toISOString() };
    books[idx] = updated;
    writeBooks(books);
    return sanitizeBook(updated, readDocs());
  },

  async unlockBook(id: string, password: string): Promise<{ book: Book; unlocked_until: number }> {
    const native = getWailsApp();
    if (native?.LocalUnlockBook) {
      const res = await wrapWails(() => native.LocalUnlockBook!(id, password));
      return { book: { ...res.book, storage: 'local' }, unlocked_until: res.unlocked_until };
    }
    const books = readBooks();
    const b = books.find((x) => x.id === id);
    if (!b) throw new Error('本地书籍不存在');
    const docs = readDocs();
    const existingHash = (b.password_hash || '').trim();
    if (!existingHash) return { book: sanitizeBook(b, docs), unlocked_until: 0 };
    if (!(await verifyBrowserLocalPassword(password, existingHash))) {
      throw new Error('密码错误');
    }
    const until = grantBrowserLocalCooldown('book', id);
    return { book: sanitizeBook(b, docs), unlocked_until: until };
  },

  async relockBook(id: string): Promise<Book> {
    const native = getWailsApp();
    if (native?.LocalRelockBook) {
      const b = await wrapWails(() => native.LocalRelockBook!(id));
      return { ...b, storage: 'local' };
    }
    revokeBrowserLocalCooldown('book', id);
    const b = readBooks().find((x) => x.id === id);
    if (!b) throw new Error('本地书籍不存在');
    return sanitizeBook(b, readDocs());
  },

  async setDocPassword(id: string, password: string, currentPassword = ''): Promise<Document> {
    const native = getWailsApp();
    if (native?.LocalSetDocPassword) {
      const d = await wrapWails(() => native.LocalSetDocPassword!(id, password, currentPassword));
      return { ...d, storage: 'local' };
    }
    const books = readBooks();
    const docs = readDocs();
    const idx = docs.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('本地文档不存在');
    const existingHash = (docs[idx].password_hash || '').trim();
    if (existingHash) {
      if (!(await verifyBrowserLocalPassword(currentPassword, existingHash))) {
        throw new Error('原密码错误，无法修改文档密码');
      }
    } else {
      checkBrowserBookUnlocked(books.find((b) => b.id === docs[idx].book_id));
    }
    const newHash = await hashBrowserLocalPassword(password);
    revokeBrowserLocalCooldown('doc', id);
    const updated: LocalDocRecord = { ...docs[idx], password_hash: newHash, updated_at: new Date().toISOString() };
    docs[idx] = updated;
    writeDocs(docs);
    return sanitizeDoc(updated, books, true);
  },

  async removeDocPassword(id: string, password: string): Promise<Document> {
    const native = getWailsApp();
    if (native?.LocalRemoveDocPassword) {
      const d = await wrapWails(() => native.LocalRemoveDocPassword!(id, password));
      return { ...d, storage: 'local' };
    }
    const books = readBooks();
    const docs = readDocs();
    const idx = docs.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('本地文档不存在');
    const existingHash = (docs[idx].password_hash || '').trim();
    if (existingHash && !(await verifyBrowserLocalPassword(password, existingHash))) {
      throw new Error('密码错误，无法移除文档密码');
    }
    revokeBrowserLocalCooldown('doc', id);
    const updated: LocalDocRecord = { ...docs[idx], password_hash: '', updated_at: new Date().toISOString() };
    docs[idx] = updated;
    writeDocs(docs);
    return sanitizeDoc(updated, books, true);
  },

  async unlockDoc(id: string, password: string): Promise<{ doc: Document; unlocked_until: number }> {
    const native = getWailsApp();
    if (native?.LocalUnlockDoc) {
      const res = await wrapWails(() => native.LocalUnlockDoc!(id, password));
      return { doc: { ...res.doc, storage: 'local' }, unlocked_until: res.unlocked_until };
    }
    const books = readBooks();
    const docs = readDocs();
    const d = docs.find((x) => x.id === id);
    if (!d) throw new Error('本地文档不存在');
    const existingHash = (d.password_hash || '').trim();
    if (existingHash && (await verifyBrowserLocalPassword(password, existingHash))) {
      const until = grantBrowserLocalCooldown('doc', id);
      return { doc: sanitizeDoc(d, books, true), unlocked_until: until };
    }
    const parentBook = books.find((b) => b.id === d.book_id);
    if (parentBook && (parentBook.password_hash || '').trim() && (await verifyBrowserLocalPassword(password, parentBook.password_hash || ''))) {
      const until = grantBrowserLocalCooldown('book', parentBook.id);
      return { doc: sanitizeDoc(d, books, true), unlocked_until: until };
    }
    if (!existingHash && !(parentBook?.password_hash || '').trim()) {
      return { doc: sanitizeDoc(d, books, true), unlocked_until: 0 };
    }
    throw new Error('密码错误');
  },

  async relockDoc(id: string): Promise<Document> {
    const native = getWailsApp();
    if (native?.LocalRelockDoc) {
      const d = await wrapWails(() => native.LocalRelockDoc!(id));
      return { ...d, storage: 'local' };
    }
    revokeBrowserLocalCooldown('doc', id);
    const books = readBooks();
    const d = readDocs().find((x) => x.id === id);
    if (!d) throw new Error('本地文档不存在');
    return sanitizeDoc(d, books, true);
  },

  async isDocShareProtected(id: string): Promise<boolean> {
    const native = getWailsApp();
    if (native?.LocalIsShareProtected) {
      return wrapWails(() => native.LocalIsShareProtected!('doc', id));
    }
    const books = readBooks();
    const d = readDocs().find((x) => x.id === id);
    if (!d) return false;
    if ((d.password_hash || '').trim()) return true;
    const parent = books.find((b) => b.id === d.book_id);
    return !!(parent?.password_hash || '').trim();
  },

  async isBookShareProtected(id: string): Promise<boolean> {
    const native = getWailsApp();
    if (native?.LocalIsShareProtected) {
      return wrapWails(() => native.LocalIsShareProtected!('book', id));
    }
    const b = readBooks().find((x) => x.id === id);
    if (b && (b.password_hash || '').trim()) return true;
    return readDocs().some((d) => d.book_id === id && !!(d.password_hash || '').trim());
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
