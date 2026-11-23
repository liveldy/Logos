import { Book, DocSummary, Document } from '../types';

const LOCAL_BOOKS_KEY = 'logos_local_books_v1';
const LOCAL_DOCS_KEY = 'logos_local_docs_v1';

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

export const browserLocalStore = {
  seedIfEmpty() {
    if (readDocs().length > 0) return;
    const now = new Date().toISOString();
    const book: Book = {
      id: 'local_book_default',
      slug: '本地随手笔记',
      title: '本地随手笔记',
      author: '本地用户',
      cover: 'obsidian-gold',
      description: '离线保存在当前浏览器本地的书籍与 Markdown + LaTeX 笔记',
      tags: ['本地'],
      doc_count: 1,
      storage: 'local',
      created_at: now,
      updated_at: now,
    };
    const doc: Document = {
      id: 'local_doc_welcome',
      book_id: book.id,
      path: '本地随手笔记/快速草稿.md',
      title: '本地快速草稿',
      content: `# 本地快速草稿

这篇文档保存于 **本地空间**（不占用云端 64MB 配额）；登录后可自由切换或上传至云端书库。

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
  },

  listBooks(): Book[] {
    this.seedIfEmpty();
    const docs = readDocs();
    return readBooks().map((b) => ({
      ...b,
      storage: 'local' as const,
      doc_count: docs.filter((d) => d.book_id === b.id).length,
    }));
  },

  createBook(payload: { title: string; author?: string; cover?: string; description?: string; tags?: string[] }): Book {
    const now = new Date().toISOString();
    const books = readBooks();
    const title = (payload.title || '').trim() || '未命名本地书籍';
    const b: Book = {
      id: 'local_book_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      slug: title.replace(/[<>:"/\\|?*]+/g, '_'),
      title,
      author: (payload.author || '本地用户').trim(),
      cover: payload.cover || 'obsidian-gold',
      description: (payload.description || '').trim(),
      tags: payload.tags || [],
      doc_count: 0,
      storage: 'local',
      created_at: now,
      updated_at: now,
    };
    writeBooks([b, ...books]);
    return b;
  },

  updateBook(id: string, payload: { title?: string; author?: string; cover?: string; description?: string }): Book {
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

  deleteBook(id: string, deleteDocs: boolean) {
    writeBooks(readBooks().filter((b) => b.id !== id));
    const docs = readDocs();
    if (deleteDocs) {
      writeDocs(docs.filter((d) => d.book_id !== id));
    } else {
      writeDocs(docs.map((d) => (d.book_id === id ? { ...d, book_id: '' } : d)));
    }
  },

  listDocs(q = ''): DocSummary[] {
    this.seedIfEmpty();
    const low = q.trim().toLowerCase();
    return readDocs()
      .filter((d) => !low || d.title.toLowerCase().includes(low) || d.content.toLowerCase().includes(low) || d.path.toLowerCase().includes(low))
      .map((d) => ({ ...d, storage: 'local' as const }));
  },

  getDoc(id: string): Document {
    const found = readDocs().find((d) => d.id === id);
    if (!found) throw new Error('本地文档不存在');
    return { ...found, storage: 'local' };
  },

  createDoc(payload: { book_id?: string; path: string; title?: string; content: string; tags?: string[] }): Document {
    const now = new Date().toISOString();
    const docs = readDocs();
    const books = readBooks();
    const bk = books.find((b) => b.id === payload.book_id);
    let cleanPath = (payload.path || '未命名笔记.md').trim();
    if (bk && !cleanPath.includes('/')) cleanPath = `${bk.slug}/${cleanPath}`;
    if (!cleanPath.endsWith('.md')) cleanPath += '.md';
    const d: Document = {
      id: 'local_doc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      book_id: payload.book_id || '',
      path: cleanPath,
      title: (payload.title || cleanPath.replace(/\.md$/i, '')).trim(),
      content: payload.content || '',
      tags: payload.tags || [],
      word_count: (payload.content || '').length,
      updated_by: 'local',
      storage: 'local',
      created_at: now,
      updated_at: now,
    };
    writeDocs([d, ...docs]);
    return d;
  },

  updateDoc(id: string, payload: { book_id?: string; path?: string; title?: string; content: string; tags?: string[] }): Document {
    const docs = readDocs();
    const idx = docs.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('本地文档不存在');
    const updated: Document = {
      ...docs[idx],
      book_id: payload.book_id !== undefined ? payload.book_id : docs[idx].book_id,
      path: payload.path || docs[idx].path,
      title: payload.title || docs[idx].title,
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

  deleteDoc(id: string) {
    writeDocs(readDocs().filter((d) => d.id !== id));
  },
};
