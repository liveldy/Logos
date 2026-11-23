import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  BookOpen,
  BookPlus,
  ChevronDown,
  ChevronRight,
  Cloud,
  Columns,
  Edit,
  Edit3,
  Eye,
  FileDown,
  FilePlus,
  FolderOpen,
  HardDrive,
  History,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api, handlePDFExportDelivery } from '../api';
import { Book, CloudUser, DocSummary, Document, DocVersion } from '../types';
import { MarkdownLatexView } from './MarkdownLatexView';

const COVER_PRESETS = [
  { id: 'obsidian-gold', label: '曜石鎏金' },
  { id: 'astral-cobalt', label: '星辰钴蓝' },
  { id: 'forest-emerald', label: '深林翠玉' },
  { id: 'crimson-ink', label: '朱砂绛红' },
  { id: 'amber-parchment', label: '琥珀典籍' },
];

interface BookModalProps {
  book?: Book | null;
  cloudUser?: CloudUser | null;
  defaultStorage?: 'local' | 'cloud';
  onRequireAuth?: () => void;
  onClose: () => void;
  onSave: (payload: { title: string; author: string; cover: string; description: string; storage: 'local' | 'cloud' }) => Promise<void>;
  onDelete?: (deleteDocs: boolean) => Promise<void>;
}

const BookModal: React.FC<BookModalProps> = ({
  book,
  cloudUser,
  defaultStorage = 'local',
  onRequireAuth,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState(book?.title || '');
  const [author, setAuthor] = useState(book?.author || 'Logos');
  const [cover, setCover] = useState(book?.cover || 'obsidian-gold');
  const [description, setDescription] = useState(book?.description || '');
  const [storage, setStorage] = useState<'local' | 'cloud'>(book?.storage || defaultStorage);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (!book && storage === 'cloud' && !cloudUser) {
      onRequireAuth?.();
      return;
    }
    setBusy(true);
    try {
      await onSave({ title: title.trim(), author: author.trim(), cover, description: description.trim(), storage });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>{book ? '编辑书籍元信息' : '新建书籍'}</h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          {!book && (
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>存储位置</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${storage === 'local' ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setStorage('local')}
                >
                  <HardDrive size={13} /> 本地存储
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${storage === 'cloud' ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    if (!cloudUser) onRequireAuth?.();
                    setStorage('cloud');
                  }}
                >
                  <Cloud size={13} /> 云端空间 {cloudUser ? `(${cloudUser.username || cloudUser.email})` : '(需登录)'}
                </button>
              </div>
            </div>
          )}
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>书名 *</label>
            <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="如：自动控制原理与工程实践" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>作者</label>
            <input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="作者署名" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>封面样式或图片 URL</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4, marginBottom: 6 }}>
              {COVER_PRESETS.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  className={`btn btn-sm ${cover === c.id ? 'btn-primary' : ''}`}
                  onClick={() => setCover(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <input className="input mono" value={cover} onChange={(e) => setCover(e.target.value)} placeholder="preset 或 https://..." />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>书籍简介</label>
            <textarea className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="描述本书主题与目录方向..." />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            {book && onDelete ? (
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={async () => {
                  if (window.confirm(`确认删除书籍《${book.title}》？（章节保留为散篇笔记）`)) {
                    await onDelete(false);
                    onClose();
                  }
                }}
              >
                <Trash2 size={13} /> 删除书籍
              </button>
            ) : (
              <span />
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Save size={14} /> {busy ? '保存中...' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface SidebarProps {
  books: Book[];
  docs: DocSummary[];
  activeId: string;
  searchQuery: string;
  cloudUser: CloudUser | null;
  canRevealLocal: boolean;
  onRequireAuth: () => void;
  onSearchChange: (q: string) => void;
  onSelectDoc: (id: string, storage?: 'local' | 'cloud') => void;
  onNewDoc: (bookId?: string, storage?: 'local' | 'cloud') => void;
  onCreateBook: (p: { title: string; author: string; cover: string; description: string; storage: 'local' | 'cloud' }) => Promise<void>;
  onUpdateBook: (id: string, p: { title: string; author: string; cover: string; description: string }, storage?: 'local' | 'cloud') => Promise<void>;
  onDeleteBook: (id: string, deleteDocs: boolean, storage?: 'local' | 'cloud') => Promise<void>;
  onRevealBook: (book: Book) => void;
}

export const KnowledgeSidebar: React.FC<SidebarProps> = ({
  books,
  docs,
  activeId,
  searchQuery,
  cloudUser,
  canRevealLocal,
  onRequireAuth,
  onSearchChange,
  onSelectDoc,
  onNewDoc,
  onCreateBook,
  onUpdateBook,
  onDeleteBook,
  onRevealBook,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [scope, setScope] = useState<'all' | 'local' | 'cloud'>('all');
  const [showNewBook, setShowNewBook] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);

  const isExpanded = (bookId: string) => expanded[bookId] !== false;
  const toggleBook = (bookId: string) => setExpanded((p) => ({ ...p, [bookId]: !isExpanded(bookId) }));

  const filteredBooks = books.filter((b) => scope === 'all' || (b.storage || 'local') === scope);
  const filteredDocs = docs.filter((d) => scope === 'all' || (d.storage || 'local') === scope);

  const docsByBook = new Map<string, DocSummary[]>();
  const standaloneDocs: DocSummary[] = [];
  for (const d of filteredDocs) {
    if (d.book_id && filteredBooks.some((b) => b.id === d.book_id && (b.storage || 'local') === (d.storage || 'local'))) {
      const arr = docsByBook.get(d.book_id) || [];
      arr.push(d);
      docsByBook.set(d.book_id, arr);
    } else {
      standaloneDocs.push(d);
    }
  }

  const renderCover = (book: Book) => {
    const isUrl = /^https?:\/\//i.test(book.cover) || book.cover.startsWith('/');
    if (isUrl) {
      return (
        <div className="book-cover">
          <img src={book.cover} alt={book.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      );
    }
    return (
      <div className={`book-cover cover-${book.cover || 'obsidian-gold'}`}>
        {book.title.slice(0, 1)}
      </div>
    );
  };

  const renderDocBtn = (d: DocSummary) => (
    <button
      key={`${d.storage || 'local'}:${d.id}`}
      className={`doc-item ${d.id === activeId ? 'active' : ''}`}
      onClick={() => onSelectDoc(d.id, d.storage || 'local')}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
        <div className="doc-item-title">{d.title}</div>
        <span style={{ fontSize: 10, color: d.storage === 'cloud' ? 'var(--accent)' : 'var(--text-faint)' }}>
          {d.storage === 'cloud' ? '☁️' : '💻'}
        </span>
      </div>
      <div className="doc-item-path mono">{d.path}</div>
      {d.snippet && (
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.4 }}>
          {d.snippet}
        </div>
      )}
      {d.tags && d.tags.length > 0 && (
        <div className="doc-item-tags">
          {d.tags.slice(0, 3).map((t) => (
            <span key={t} className="badge" style={{ fontSize: 10 }}>
              #{t}
            </span>
          ))}
        </div>
      )}
    </button>
  );

  const targetStorage: 'local' | 'cloud' = scope === 'cloud' ? 'cloud' : 'local';

  return (
    <>
      <div className="pane-head">
        <div className="pane-title">
          <BookOpen size={15} color="var(--accent)" />
          <span>知识库 ({filteredBooks.length} 书 / {filteredDocs.length} 篇)</span>
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button className="btn btn-sm" onClick={() => setShowNewBook(true)} title="新建书籍（支持云端/本地）">
            <BookPlus size={14} /> 书籍
          </button>
          <button
            className="btn btn-sm btn-primary"
            onClick={() => {
              if (targetStorage === 'cloud' && !cloudUser) {
                onRequireAuth();
                return;
              }
              onNewDoc('', targetStorage);
            }}
            title={`新建${targetStorage === 'cloud' ? '云端' : '本地'}文档`}
          >
            <FilePlus size={14} /> 新建
          </button>
        </div>
      </div>

      <div className="kb-search-box" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ position: 'relative' }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
          />
          <input
            className="input"
            style={{ paddingLeft: 29 }}
            placeholder="全文检索书籍、标题、公式..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className={`btn btn-sm ${scope === 'all' ? 'btn-primary' : ''}`} style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }} onClick={() => setScope('all')}>
            全部
          </button>
          <button className={`btn btn-sm ${scope === 'local' ? 'btn-primary' : ''}`} style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }} onClick={() => setScope('local')}>
            💻 本地
          </button>
          <button className={`btn btn-sm ${scope === 'cloud' ? 'btn-primary' : ''}`} style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }} onClick={() => setScope('cloud')}>
            ☁️ 云端
          </button>
        </div>
      </div>

      <div className="doc-list">
        {filteredBooks.map((b) => {
          const list = docsByBook.get(b.id) || [];
          const open = isExpanded(b.id) || !!searchQuery.trim();
          const bStorage = b.storage || 'local';
          return (
            <div key={`${bStorage}:${b.id}`} className="book-card">
              <div className="book-card-head" onClick={() => toggleBook(b.id)}>
                {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                {renderCover(b)}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {b.title}
                    </span>
                    <span style={{ fontSize: 10, color: bStorage === 'cloud' ? 'var(--accent)' : 'var(--text-faint)' }}>
                      {bStorage === 'cloud' ? '☁️' : '💻'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-faint)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {b.author ? `${b.author} · ` : ''}{list.length} 篇
                  </div>
                </div>
                {bStorage === 'local' && canRevealLocal && (
                  <button
                    className="btn btn-icon"
                    style={{ width: 24, height: 24, padding: 3 }}
                    title="打开书籍本地目录"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRevealBook(b);
                    }}
                  >
                    <FolderOpen size={12.5} />
                  </button>
                )}
                <button
                  className="btn btn-icon"
                  style={{ width: 24, height: 24, padding: 3 }}
                  title="在该书籍内新建章节"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNewDoc(b.id, bStorage);
                  }}
                >
                  <FilePlus size={12.5} />
                </button>
                <button
                  className="btn btn-icon"
                  style={{ width: 24, height: 24, padding: 3 }}
                  title="编辑书籍元信息"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingBook(b);
                  }}
                >
                  <Edit3 size={12.5} />
                </button>
              </div>
              {b.description && open && (
                <div style={{ padding: '0 10px 6px 10px', fontSize: 11, color: 'var(--text-muted)' }}>
                  {b.description}
                </div>
              )}
              {open && (
                <div className="book-docs">
                  {list.length === 0 ? (
                    <div style={{ padding: '6px 8px', fontSize: 11.5, color: 'var(--text-faint)' }}>暂无章节</div>
                  ) : (
                    list.map(renderDocBtn)
                  )}
                </div>
              )}
            </div>
          );
        })}

        {standaloneDocs.length > 0 && (
          <div style={{ marginTop: 4 }}>
            <div style={{ fontSize: 11, color: 'var(--text-faint)', padding: '4px 8px' }}>散篇文档</div>
            {standaloneDocs.map(renderDocBtn)}
          </div>
        )}

        {filteredBooks.length === 0 && filteredDocs.length === 0 && (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
            {scope === 'cloud' && !cloudUser ? (
              <button className="btn btn-sm btn-primary" onClick={onRequireAuth}>
                登录开启 64MB 云端书库
              </button>
            ) : (
              '暂无匹配书籍或文档'
            )}
          </div>
        )}
      </div>

      {showNewBook && (
        <BookModal
          cloudUser={cloudUser}
          defaultStorage={targetStorage}
          onRequireAuth={onRequireAuth}
          onClose={() => setShowNewBook(false)}
          onSave={onCreateBook}
        />
      )}
      {editingBook && (
        <BookModal
          book={editingBook}
          cloudUser={cloudUser}
          onClose={() => setEditingBook(null)}
          onSave={(p) => onUpdateBook(editingBook.id, p, editingBook.storage || 'local')}
          onDelete={(delDocs) => onDeleteBook(editingBook.id, delDocs, editingBook.storage || 'local')}
        />
      )}
    </>
  );
};

interface EditorProps {
  doc: Document | null;
  books: Book[];
  theme: 'dark' | 'light';
  canRevealLocal: boolean;
  onSave: (id: string, bookId: string, title: string, path: string, content: string, storage: 'local' | 'cloud') => Promise<void>;
  onDelete: (id: string, storage: 'local' | 'cloud') => Promise<void>;
  onRevealDoc: (doc: Document) => void;
  onSyncDocStorage?: (doc: Document, target: 'local' | 'cloud') => Promise<void>;
  onReferenceInChat: (doc: Document) => void;
  onOpenWikiLink: (target: string) => void;
}

export const KnowledgeEditorPane: React.FC<EditorProps> = ({
  doc,
  books,
  theme,
  canRevealLocal,
  onSave,
  onDelete,
  onRevealDoc,
  onSyncDocStorage,
  onReferenceInChat,
  onOpenWikiLink,
}) => {
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [bookId, setBookId] = useState('');
  const [title, setTitle] = useState('');
  const [path, setPath] = useState('');
  const [content, setContent] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pdfMsg, setPdfMsg] = useState('');
  const [showVersions, setShowVersions] = useState(false);
  const [versions, setVersions] = useState<DocVersion[]>([]);
  const [splitPct, setSplitPct] = useState<number>(() => Number(localStorage.getItem('logos_editor_split') || 50));
  const splitRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (doc) {
      setBookId(doc.book_id || '');
      setTitle(doc.title);
      setPath(doc.path);
      setContent(doc.content);
      setDirty(false);
      setShowVersions(false);
      setPdfMsg('');
    }
  }, [doc?.id, doc?.updated_at]);

  if (!doc) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
        请在左侧选择或新建书籍与 Markdown + LaTeX 文档
      </div>
    );
  }

  const docStorage: 'local' | 'cloud' = doc.storage || 'local';
  const sameStorageBooks = books.filter((b) => (b.storage || 'local') === docStorage);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(doc.id, bookId, title, path, content, docStorage);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExportPDF = async () => {
    setExporting(true);
    setPdfMsg('');
    try {
      const book = books.find((b) => b.id === bookId);
      const res = await api.exportPDF({
        title: title || doc.title,
        author: book?.author || 'Logos',
        markdown: content,
      });
      const note = await handlePDFExportDelivery(res);
      setPdfMsg(note);
    } catch (e: any) {
      window.alert('导出 PDF 失败: ' + (e.message || '未知错误'));
    } finally {
      setExporting(false);
    }
  };

  const loadVersions = async () => {
    const next = !showVersions;
    setShowVersions(next);
    if (next) {
      try {
        const list = docStorage === 'cloud' ? await api.listCloudVersions(doc.id) : await api.listVersions(doc.id);
        setVersions(list);
      } catch {
        setVersions([]);
      }
    }
  };

  const startSplitDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const box = splitRef.current;
    if (!box) return;
    const onMove = (mv: MouseEvent) => {
      const rect = box.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = Math.min(78, Math.max(22, ((mv.clientX - rect.left) / rect.width) * 100));
      setSplitPct(pct);
      localStorage.setItem('logos_editor_split', String(Math.round(pct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div className="pane-head" style={{ gap: 8, flexWrap: 'wrap', height: 'auto', padding: '7px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 200, flexWrap: 'wrap' }}>
          <span className={`badge ${docStorage === 'cloud' ? 'badge-ok' : ''}`} style={{ fontSize: 11 }}>
            {docStorage === 'cloud' ? '☁️ 云端' : '💻 本地'}
          </span>
          <select
            className="select"
            style={{ width: 'auto', maxWidth: 150, padding: '5px 7px', fontSize: 12 }}
            value={bookId}
            onChange={(e) => {
              setBookId(e.target.value);
              setDirty(true);
            }}
            title="所属书籍"
          >
            <option value="">(散篇文档)</option>
            {sameStorageBooks.map((b) => (
              <option key={b.id} value={b.id}>
                📚 {b.title}
              </option>
            ))}
          </select>
          <input
            className="input"
            style={{ fontWeight: 600, maxWidth: 190, padding: '5px 8px' }}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
            placeholder="文档标题"
          />
          <input
            className="input mono"
            style={{ fontSize: 12, maxWidth: 185, padding: '5px 8px', color: 'var(--text-muted)' }}
            value={path}
            onChange={(e) => {
              setPath(e.target.value);
              setDirty(true);
            }}
            placeholder="路径.md"
          />
          {docStorage === 'local' && canRevealLocal && (
            <button
              className="btn btn-sm"
              onClick={() => onRevealDoc(doc)}
              title={`在文件资源管理器中打开本地路径: ${path}`}
            >
              <FolderOpen size={13} /> 打开本地路径
            </button>
          )}
          {onSyncDocStorage && (
            <button
              className="btn btn-sm"
              onClick={() => onSyncDocStorage(doc, docStorage === 'cloud' ? 'local' : 'cloud')}
              title={docStorage === 'cloud' ? '保存副本到本地' : '上传备份到 64MB 云端'}
            >
              {docStorage === 'cloud' ? '保存到本地' : '上传云端'}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          <button
            className={`btn btn-sm ${viewMode === 'edit' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('edit')}
            title="仅编辑源码"
          >
            <Edit size={13} />
          </button>
          <button
            className={`btn btn-sm ${viewMode === 'split' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('split')}
            title="分栏实时预览（可拖动中间线）"
          >
            <Columns size={13} />
          </button>
          <button
            className={`btn btn-sm ${viewMode === 'preview' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('preview')}
            title="阅读模式"
          >
            <Eye size={13} />
          </button>

          <button className="btn btn-sm" onClick={() => onReferenceInChat(doc)} title="在 AI 对话中引用此文档">
            <AtSign size={13} /> 引用
          </button>
          <button className="btn btn-sm" disabled={exporting} onClick={handleExportPDF} title="将当前 MD+LaTeX 文档导出为 PDF">
            <FileDown size={13} /> {exporting ? '导出中' : '导出 PDF'}
          </button>
          <button className="btn btn-sm" onClick={loadVersions} title="查看版本历史">
            <History size={13} />
          </button>
          <button
            className={`btn btn-sm ${dirty ? 'btn-primary' : ''}`}
            disabled={!dirty || saving}
            onClick={handleSave}
          >
            <Save size={13} /> {saving ? '保存中' : dirty ? '保存*' : '已保存'}
          </button>
          <button
            className="btn btn-sm btn-danger"
            onClick={() => {
              if (window.confirm(`确认删除文档《${doc.title}》？`)) {
                onDelete(doc.id, docStorage);
              }
            }}
            title="删除文档"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {pdfMsg && (
        <div
          style={{
            padding: '6px 14px',
            background: 'rgba(231, 200, 115, 0.08)',
            borderBottom: '1px solid var(--border)',
            fontSize: 12,
            color: 'var(--accent)',
          }}
        >
          {pdfMsg}
        </div>
      )}

      {showVersions && (
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-elevated)',
            maxHeight: 160,
            overflowY: 'auto',
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>版本历史快照（点击恢复到编辑区）</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {versions.map((v) => (
              <div
                key={v.id}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}
              >
                <span>
                  <span className="badge" style={{ marginRight: 6 }}>{v.author}</span>
                  {v.summary} · <span style={{ color: 'var(--text-faint)' }}>{new Date(v.created_at).toLocaleString()}</span>
                </span>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setContent(v.content);
                    setDirty(true);
                  }}
                >
                  恢复此版
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div ref={splitRef} className={`editor-split mode-${viewMode}`}>
        {viewMode !== 'preview' && (
          <div className="editor-col" style={{ width: viewMode === 'split' ? `${splitPct}%` : '100%' }}>
            <textarea
              className="editor-area"
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setDirty(true);
              }}
              placeholder="编写 Markdown + LaTeX（行内 $...$ / 块级 $$...$$）以及 sfg / block / mechanics / d2 / mermaid / mathplot / tikz / circuitikz / schemdraw 代码块..."
            />
          </div>
        )}
        {viewMode === 'split' && (
          <div className="resizer-v" onMouseDown={startSplitDrag} title="拖动调整编辑区与预览区宽度" />
        )}
        {viewMode !== 'edit' && (
          <div className="preview-col">
            <div className="preview-scroll">
              <MarkdownLatexView content={content} theme={theme} onOpenWikiLink={onOpenWikiLink} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
