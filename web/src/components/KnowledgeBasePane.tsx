import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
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
  Folder,
  FolderOpen,
  FolderPlus,
  GripVertical,
  HardDrive,
  History,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api, handlePDFExportDelivery } from '../api';
import { Book, CloudUser, DocSummary, Document, DocVersion } from '../types';
import { browserLocalStore } from '../services/localStore';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';

const COVER_PRESETS = [
  { id: 'obsidian-gold', label: '曜石鎏金' },
  { id: 'astral-cobalt', label: '星辰钴蓝' },
  { id: 'forest-emerald', label: '深林翠玉' },
  { id: 'crimson-ink', label: '朱砂绛红' },
  { id: 'amber-parchment', label: '琥珀典籍' },
];

export function sortDocsList(docs: DocSummary[], mode: 'manual' | 'name' | 'date'): DocSummary[] {
  const copy = [...docs];
  if (mode === 'name') {
    copy.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
  } else if (mode === 'date') {
    copy.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  } else {
    copy.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  }
  return copy;
}

export function groupAndOrderBookDocs(book: Book, bookDocs: DocSummary[]): {
  groups: { name: string; docs: DocSummary[] }[];
  orderedAll: DocSummary[];
} {
  const mode = book.sort_mode || 'manual';
  const sorted = sortDocsList(bookDocs, mode);
  const groupOrder: string[] = [];
  const map = new Map<string, DocSummary[]>();
  for (const d of sorted) {
    const g = (d.group_name || '').trim();
    if (!map.has(g)) {
      map.set(g, []);
      groupOrder.push(g);
    }
    map.get(g)!.push(d);
  }
  // Keep ungrouped ('') before named groups unless named group docs appear earlier manually
  if (mode !== 'manual') {
    groupOrder.sort((a, b) => {
      if (a === '' && b !== '') return -1;
      if (b === '' && a !== '') return 1;
      return a.localeCompare(b, 'zh-CN');
    });
  }
  const groups = groupOrder.map((name) => ({ name, docs: map.get(name) || [] }));
  const orderedAll = groups.flatMap((g) => g.docs);
  return { groups, orderedAll };
}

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
  const dialog = useDialog();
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

  const askDeleteBook = async () => {
    if (!book || !onDelete) return;
    const picked = await dialog.choice({
      title: '删除书籍',
      message: `删除《${book.title}》时，如何处理书籍内的文档？`,
      options: [
        { label: '仅删除书籍，保留内部文档', value: 'keep' },
        { label: '递归删除书籍及所有内部文档', value: 'recursive', variant: 'danger' },
      ],
    });
    if (picked === 'keep') {
      await onDelete(false);
      onClose();
    } else if (picked === 'recursive') {
      await onDelete(true);
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>{book ? '书籍属性' : '新建书籍'}</h3>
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
                  <HardDrive size={13} /> 本地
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
                  <Cloud size={13} /> 云端 {cloudUser ? `(${cloudUser.username || cloudUser.email})` : ''}
                </button>
              </div>
            </div>
          )}
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>书名</label>
            <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="书籍名称" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>作者</label>
            <input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="作者名称" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>封面</label>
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
            <input className="input mono" value={cover} onChange={(e) => setCover(e.target.value)} placeholder="主题名或图片链接" />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>简介</label>
            <textarea className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="书籍简介" />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            {book && onDelete ? (
              <button type="button" className="btn btn-sm btn-danger" onClick={askDeleteBook}>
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
  onNewDoc: (bookId?: string, storage?: 'local' | 'cloud', groupName?: string) => void;
  onCreateBook: (p: { title: string; author: string; cover: string; description: string; storage: 'local' | 'cloud' }) => Promise<void>;
  onUpdateBook: (id: string, p: { title: string; author: string; cover: string; description: string }, storage?: 'local' | 'cloud') => Promise<void>;
  onDeleteBook: (id: string, deleteDocs: boolean, storage?: 'local' | 'cloud') => Promise<void>;
  onReorderBookDocs: (bookId: string, docIds: string[], sortMode: 'manual' | 'name' | 'date', storage?: 'local' | 'cloud') => Promise<void>;
  onRenameBookGroup: (bookId: string, oldGroup: string, newGroup: string, storage?: 'local' | 'cloud') => Promise<void>;
  onExportBookPDF: (book: Book, orderedDocs: DocSummary[]) => Promise<void>;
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
  onReorderBookDocs,
  onRenameBookGroup,
  onExportBookPDF,
  onRevealBook,
}) => {
  const dialog = useDialog();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [groupCollapsed, setGroupCollapsed] = useState<Record<string, boolean>>({});
  const [scope, setScope] = useState<'all' | 'local' | 'cloud'>('all');
  const [showNewBook, setShowNewBook] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [dragDoc, setDragDoc] = useState<{ bookId: string; docId: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<string>('');
  const [exportingBookId, setExportingBookId] = useState<string>('');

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

  const handleDropReorder = async (book: Book, orderedAll: DocSummary[], targetDocId: string) => {
    setDragOverId('');
    if (!dragDoc || dragDoc.bookId !== book.id || dragDoc.docId === targetDocId) {
      setDragDoc(null);
      return;
    }
    const ids = orderedAll.map((d) => d.id);
    const fromIdx = ids.indexOf(dragDoc.docId);
    const toIdx = ids.indexOf(targetDocId);
    setDragDoc(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    await onReorderBookDocs(book.id, ids, 'manual', book.storage || 'local');
  };

  const handleStepMove = async (book: Book, orderedAll: DocSummary[], docId: string, dir: -1 | 1) => {
    const ids = orderedAll.map((d) => d.id);
    const idx = ids.indexOf(docId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= ids.length) return;
    const [moved] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, moved);
    await onReorderBookDocs(book.id, ids, 'manual', book.storage || 'local');
  };

  const handleCreateGroupInBook = async (b: Book) => {
    const g = await dialog.prompt({
      title: '新建文档分组',
      placeholder: '输入分组名称，如：第一章 绪论',
      confirmText: '新建分组并创建文档',
    });
    if (g && g.trim()) {
      onNewDoc(b.id, b.storage || 'local', g.trim());
    }
  };

  const handleRenameGroup = async (b: Book, oldName: string) => {
    const next = await dialog.prompt({
      title: '重命名分组',
      defaultValue: oldName,
      placeholder: '留空则取消分组归为散篇章节',
    });
    if (next === null) return;
    await onRenameBookGroup(b.id, oldName, next.trim(), b.storage || 'local');
  };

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

  const renderDocBtn = (d: DocSummary, bookCtx?: { book: Book; orderedAll: DocSummary[]; idx: number }) => {
    const isManual = bookCtx && (bookCtx.book.sort_mode || 'manual') === 'manual';
    return (
      <div
        key={`${d.storage || 'local'}:${d.id}`}
        draggable={!!bookCtx}
        onDragStart={(e) => {
          if (!bookCtx) return;
          e.dataTransfer.effectAllowed = 'move';
          setDragDoc({ bookId: bookCtx.book.id, docId: d.id });
        }}
        onDragOver={(e) => {
          if (!bookCtx || !dragDoc || dragDoc.bookId !== bookCtx.book.id) return;
          e.preventDefault();
          setDragOverId(d.id);
        }}
        onDragLeave={() => {
          if (dragOverId === d.id) setDragOverId('');
        }}
        onDrop={(e) => {
          if (!bookCtx) return;
          e.preventDefault();
          handleDropReorder(bookCtx.book, bookCtx.orderedAll, d.id);
        }}
        onDragEnd={() => {
          setDragDoc(null);
          setDragOverId('');
        }}
        className={`doc-row-wrap ${dragOverId === d.id ? 'drag-over' : ''}`}
      >
        <button
          className={`doc-item ${d.id === activeId ? 'active' : ''}`}
          onClick={() => onSelectDoc(d.id, d.storage || 'local')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, flex: 1 }}>
              {bookCtx && <GripVertical size={12} className="drag-grip" />}
              <div className="doc-item-title">{d.title}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
              {isManual && bookCtx && (
                <>
                  <span
                    role="button"
                    tabIndex={0}
                    className="mini-order-btn"
                    title="上移"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStepMove(bookCtx.book, bookCtx.orderedAll, d.id, -1);
                    }}
                  >
                    <ArrowUp size={10} />
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="mini-order-btn"
                    title="下移"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStepMove(bookCtx.book, bookCtx.orderedAll, d.id, 1);
                    }}
                  >
                    <ArrowDown size={10} />
                  </span>
                </>
              )}
              <span style={{ fontSize: 10, color: d.storage === 'cloud' ? 'var(--accent)' : 'var(--text-faint)' }}>
                {d.storage === 'cloud' ? '☁️' : '💻'}
              </span>
            </div>
          </div>
          {d.snippet && (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.4 }}>
              {d.snippet}
            </div>
          )}
        </button>
      </div>
    );
  };

  const targetStorage: 'local' | 'cloud' = scope === 'cloud' ? 'cloud' : 'local';

  return (
    <>
      <div className="pane-head">
        <div className="pane-title">
          <BookOpen size={15} color="var(--accent)" />
          <span>知识库</span>
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button className="btn btn-sm" onClick={() => setShowNewBook(true)} title="新建书籍">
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
            title="新建文档"
          >
            <FilePlus size={14} /> 文档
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
            placeholder="搜索..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className={`btn btn-sm ${scope === 'all' ? 'btn-primary' : ''}`} style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }} onClick={() => setScope('all')}>
            全部
          </button>
          <button className={`btn btn-sm ${scope === 'local' ? 'btn-primary' : ''}`} style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }} onClick={() => setScope('local')}>
            本地
          </button>
          <button className={`btn btn-sm ${scope === 'cloud' ? 'btn-primary' : ''}`} style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }} onClick={() => setScope('cloud')}>
            云端
          </button>
        </div>
      </div>

      <div className="doc-list">
        {filteredBooks.map((b) => {
          const rawList = docsByBook.get(b.id) || [];
          const { groups, orderedAll } = groupAndOrderBookDocs(b, rawList);
          const sortMode = b.sort_mode || 'manual';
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
                    {b.author ? `${b.author} · ` : ''}{orderedAll.length} 篇
                  </div>
                </div>
                {bStorage === 'local' && canRevealLocal && (
                  <button
                    className="btn btn-icon"
                    style={{ width: 24, height: 24, padding: 3 }}
                    title="打开目录"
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
                  title="新建分组"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCreateGroupInBook(b);
                  }}
                >
                  <FolderPlus size={12.5} />
                </button>
                <button
                  className="btn btn-icon"
                  style={{ width: 24, height: 24, padding: 3 }}
                  title="新建章节"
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
                  title="导出书籍 PDF"
                  disabled={exportingBookId === b.id || orderedAll.length === 0}
                  onClick={async (e) => {
                    e.stopPropagation();
                    setExportingBookId(b.id);
                    try {
                      await onExportBookPDF(b, orderedAll);
                    } finally {
                      setExportingBookId('');
                    }
                  }}
                >
                  <FileDown size={12.5} />
                </button>
                <button
                  className="btn btn-icon"
                  style={{ width: 24, height: 24, padding: 3 }}
                  title="编辑书籍"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingBook(b);
                  }}
                >
                  <Edit3 size={12.5} />
                </button>
              </div>

              {open && (
                <>
                  {/* Book sort bar (#18) */}
                  <div className="book-sort-bar">
                    <span style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>排序:</span>
                    {(['manual', 'name', 'date'] as const).map((m) => (
                      <button
                        key={m}
                        className={`sort-pill ${sortMode === m ? 'active' : ''}`}
                        onClick={() =>
                          onReorderBookDocs(
                            b.id,
                            sortDocsList(rawList, m).map((x) => x.id),
                            m,
                            bStorage,
                          )
                        }
                      >
                        {m === 'manual' ? '手动' : m === 'name' ? '名称' : '日期'}
                      </button>
                    ))}
                  </div>

                  <div className="book-docs">
                    {orderedAll.length === 0 ? (
                      <div style={{ padding: '6px 8px', fontSize: 11.5, color: 'var(--text-faint)' }}>暂无文档</div>
                    ) : (
                      groups.map((grp) => {
                        const gKey = `${b.id}::${grp.name}`;
                        const gClosed = !!groupCollapsed[gKey] && !searchQuery.trim();
                        if (!grp.name) {
                          return grp.docs.map((d, idx) => renderDocBtn(d, { book: b, orderedAll, idx }));
                        }
                        return (
                          <div key={grp.name} className="doc-group">
                            <div
                              className="doc-group-head"
                              onClick={() => setGroupCollapsed((p) => ({ ...p, [gKey]: !gClosed }))}
                            >
                              {gClosed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                              <Folder size={12} color="var(--accent)" />
                              <span style={{ flex: 1, fontSize: 11.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {grp.name}
                              </span>
                              <button
                                className="mini-order-btn"
                                title="重命名分组"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRenameGroup(b, grp.name);
                                }}
                              >
                                <Edit3 size={10} />
                              </button>
                              <button
                                className="mini-order-btn"
                                title="在该分组新建文档"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onNewDoc(b.id, bStorage, grp.name);
                                }}
                              >
                                <FilePlus size={10} />
                              </button>
                            </div>
                            {!gClosed && (
                              <div className="doc-group-items">
                                {grp.docs.map((d, idx) => renderDocBtn(d, { book: b, orderedAll, idx }))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}

        {standaloneDocs.length > 0 && (
          <div style={{ marginTop: 4 }}>
            <div style={{ fontSize: 11, color: 'var(--text-faint)', padding: '4px 8px' }}>未归属文档</div>
            {standaloneDocs.map((d) => renderDocBtn(d))}
          </div>
        )}

        {filteredBooks.length === 0 && filteredDocs.length === 0 && (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
            {scope === 'cloud' && !cloudUser ? (
              <button className="btn btn-sm btn-primary" onClick={onRequireAuth}>
                登录开启云端书库
              </button>
            ) : (
              '暂无文档'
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
  allDocs: DocSummary[];
  theme: 'dark' | 'light';
  canRevealLocal: boolean;
  syncedSplitPct?: number;
  onSplitCommit?: (pct: number) => void;
  onSave: (id: string, bookId: string, groupName: string, title: string, path: string, content: string, storage: 'local' | 'cloud') => Promise<void>;
  onDelete: (id: string, storage: 'local' | 'cloud') => Promise<void>;
  onRevealDoc: (doc: Document) => void;
  onSyncDocStorage?: (doc: Document, target: 'local' | 'cloud') => Promise<void>;
  onReferenceInChat: (doc: Document) => void;
  onOpenWikiLink: (target: string) => void;
}

export const KnowledgeEditorPane: React.FC<EditorProps> = ({
  doc,
  books,
  allDocs,
  theme,
  canRevealLocal,
  syncedSplitPct,
  onSplitCommit,
  onSave,
  onDelete,
  onRevealDoc,
  onSyncDocStorage,
  onReferenceInChat,
  onOpenWikiLink,
}) => {
  const dialog = useDialog();
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [bookId, setBookId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [title, setTitle] = useState('');
  const [path, setPath] = useState('');
  const [content, setContent] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [versions, setVersions] = useState<DocVersion[]>([]);
  const [splitPct, setSplitPct] = useState<number>(() => Number(localStorage.getItem('logos_editor_split') || 50));
  const splitRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof syncedSplitPct === 'number' && syncedSplitPct >= 22 && syncedSplitPct <= 78) {
      setSplitPct(syncedSplitPct);
    }
  }, [syncedSplitPct]);

  useEffect(() => {
    if (doc) {
      setBookId(doc.book_id || '');
      setGroupName(doc.group_name || '');
      setTitle(doc.title);
      setPath(doc.path);
      setContent(doc.content);
      setDirty(false);
      setShowVersions(false);
    }
  }, [doc?.id, doc?.updated_at, doc?.content]);

  if (!doc) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', padding: 20, textAlign: 'center' }}>
        选择或新建文档开始编辑
      </div>
    );
  }

  const docStorage: 'local' | 'cloud' = doc.storage || 'local';
  const sameStorageBooks = books.filter((b) => (b.storage || 'local') === docStorage);
  const existingGroups = Array.from(
    new Set(
      allDocs
        .filter((x) => x.book_id === bookId && (x.storage || 'local') === docStorage && (x.group_name || '').trim() !== '')
        .map((x) => (x.group_name || '').trim()),
    ),
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(doc.id, bookId, bookId ? groupName.trim() : '', title, path, content, docStorage);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExportPDF = async () => {
    setExporting(true);
    try {
      const book = books.find((b) => b.id === bookId);
      const res = await api.exportPDF({
        title: title || doc.title,
        author: book?.author || 'Logos',
        markdown: content,
      });
      const note = await handlePDFExportDelivery(res);
      dialog.toast(note, 'success');
    } catch (e: any) {
      dialog.toast('导出 PDF 失败: ' + (e.message || '未知错误'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const loadVersions = async () => {
    const next = !showVersions;
    setShowVersions(next);
    if (next) {
      try {
        const list =
          docStorage === 'cloud'
            ? await api.listCloudVersions(doc.id)
            : await browserLocalStore.listVersions(doc.id);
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
    let latestPct = splitPct;
    const onMove = (mv: MouseEvent) => {
      const rect = box.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = Math.min(78, Math.max(22, ((mv.clientX - rect.left) / rect.width) * 100));
      latestPct = Math.round(pct);
      setSplitPct(pct);
      localStorage.setItem('logos_editor_split', String(latestPct));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      onSplitCommit?.(latestPct);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const askDeleteDoc = async () => {
    const ok = await dialog.confirm({
      title: '删除文档',
      message: `确认删除《${doc.title}》？此操作不可撤销。`,
      confirmText: '删除',
      danger: true,
    });
    if (ok) {
      await onDelete(doc.id, docStorage);
    }
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div className="pane-head editor-head-bar">
        <div className="editor-meta-row">
          <span className={`badge ${docStorage === 'cloud' ? 'badge-ok' : ''}`} style={{ fontSize: 11 }}>
            {docStorage === 'cloud' ? '云端' : '本地'}
          </span>
          <select
            className="select editor-book-select"
            value={bookId}
            onChange={(e) => {
              const nextB = e.target.value;
              setBookId(nextB);
              if (!nextB) setGroupName('');
              setDirty(true);
            }}
            title="所属书籍"
          >
            <option value="">无所属书籍</option>
            {sameStorageBooks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
          {bookId && (
            <>
              <input
                className="input editor-group-input"
                list="logos-book-groups"
                value={groupName}
                onChange={(e) => {
                  setGroupName(e.target.value);
                  setDirty(true);
                }}
                placeholder="分组"
              />
              <datalist id="logos-book-groups">
                {existingGroups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </>
          )}
          <input
            className="input editor-title-input"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
            placeholder="标题"
          />
          <input
            className="input mono editor-path-input"
            value={path}
            onChange={(e) => {
              setPath(e.target.value);
              setDirty(true);
            }}
            placeholder="路径"
          />
        </div>

        <div className="editor-actions-row">
          <div className="editor-action-group">
            {docStorage === 'local' && canRevealLocal && (
              <button className="btn btn-sm" onClick={() => onRevealDoc(doc)} title="打开本地路径">
                <FolderOpen size={13} />
              </button>
            )}
            {onSyncDocStorage && (
              <button
                className="btn btn-sm"
                onClick={() => onSyncDocStorage(doc, docStorage === 'cloud' ? 'local' : 'cloud')}
                title={docStorage === 'cloud' ? '保存到本地' : '上传云端'}
              >
                {docStorage === 'cloud' ? '存本地' : '存云端'}
              </button>
            )}
            <div className="editor-view-switch">
              <button className={`btn btn-sm ${viewMode === 'edit' ? 'btn-primary' : ''}`} onClick={() => setViewMode('edit')} title="编辑">
                <Edit size={13} />
              </button>
              <button className={`btn btn-sm ${viewMode === 'split' ? 'btn-primary' : ''}`} onClick={() => setViewMode('split')} title="双栏">
                <Columns size={13} />
              </button>
              <button className={`btn btn-sm ${viewMode === 'preview' ? 'btn-primary' : ''}`} onClick={() => setViewMode('preview')} title="预览">
                <Eye size={13} />
              </button>
            </div>
          </div>

          <div className="editor-action-group">
            <button className="btn btn-sm" onClick={() => onReferenceInChat(doc)} title="引用到对话">
              <AtSign size={13} /> 引用
            </button>
            <button className="btn btn-sm" disabled={exporting} onClick={handleExportPDF} title="导出 PDF">
              <FileDown size={13} /> {exporting ? '导出中' : '导出 PDF'}
            </button>
            <button className="btn btn-sm" onClick={loadVersions} title="版本历史">
              <History size={13} />
            </button>
            <button className={`btn btn-sm ${dirty ? 'btn-primary' : ''}`} disabled={!dirty || saving} onClick={handleSave}>
              <Save size={13} /> {saving ? '保存中' : dirty ? '保存' : '已保存'}
            </button>
            <button className="btn btn-sm btn-danger" onClick={askDeleteDoc} title="删除文档">
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      </div>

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
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>版本历史</div>
          {versions.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>暂无历史快照</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {versions.map((v) => (
                <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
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
                    恢复
                  </button>
                </div>
              ))}
            </div>
          )}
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
              placeholder="输入 Markdown 与 LaTeX 公式..."
            />
          </div>
        )}
        {viewMode === 'split' && (
          <div className="resizer-v" onMouseDown={startSplitDrag} />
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
