import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  AtSign,
  Bold,
  BookOpen,
  BookPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  ClipboardCheck,
  Cloud,
  CloudUpload,
  Code,
  Columns,
  Copy,
  Edit,
  Edit3,
  Eye,
  FileDown,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  FileText,
  GripVertical,
  HardDrive,
  HardDriveDownload,
  Heading2,
  History,
  Italic,
  Laptop,
  Loader2,
  Lock,
  PenTool,
  Quote,
  RefreshCw,
  Save,
  Scissors,
  Search,
  Share2,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { api, handlePDFExportDelivery } from '../api';
import { Book, CloudUser, DiagramEditTarget, DocSummary, Document, DocVersion, ShareItem } from '../types';
import { browserLocalStore } from '../services/localStore';
import {
  BOOK_DOC_PAGE_SIZE,
  SIDEBAR_PAGE_SIZE,
  groupAndOrderBookDocs,
  paginateOrderedDocs,
  sortDocsList,
} from '../utils/bookUtils';
import { findLinkedPublishedShare, hasRemoteShareUpdate } from '../utils/shareSync';
import { BookCoverPicker, BookCoverThumb } from './BookCoverPicker';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';

export { groupAndOrderBookDocs, sortDocsList } from '../utils/bookUtils';

export function downloadMarkdownFile(title: string, docPath: string, content: string): string {
  const pathBase = (docPath || '').replace(/\\/g, '/').split('/').pop() || '';
  const rawName = (pathBase || title || '未命名笔记').trim();
  const safeBase = rawName.replace(/[<>:"/\\|?*]+/g, '_');
  const filename = /\.(md|markdown)$/i.test(safeBase) ? safeBase : `${safeBase}.md`;
  const blob = new Blob([content || ''], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export interface DroppedMarkdownFile {
  name: string;
  title: string;
  content: string;
}

interface MdDropImportModalProps {
  files: DroppedMarkdownFile[];
  activeDocTitle?: string;
  hasActiveDoc: boolean;
  webCloudOnly?: boolean;
  cloudUser?: CloudUser | null;
  busy?: boolean;
  onClose: () => void;
  onChoose: (action: 'append' | 'replace' | 'new') => void;
}

export const MdDropImportModal: React.FC<MdDropImportModalProps> = ({
  files,
  activeDocTitle,
  hasActiveDoc,
  webCloudOnly,
  cloudUser,
  busy,
  onClose,
  onChoose,
}) => {
  const first = files[0];
  const mergedPreview = files.map((f) => f.content).join('\n\n').slice(0, 260);
  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={17} color="var(--accent)" />
            <h3 style={{ margin: 0, fontSize: 15 }}>导入 Markdown 文档</h3>
          </div>
          <button className="btn btn-icon" disabled={busy} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10 }}>
          {files.length === 1 ? (
            <>
              已识别文件：<strong style={{ color: 'var(--text-primary)' }}>{first.name}</strong>（{first.content.length} 字符）
            </>
          ) : (
            <>
              已识别 <strong>{files.length}</strong> 个 Markdown 文件：{files.map((f) => f.name).join('、')}
            </>
          )}
        </div>

        <pre
          className="mono"
          style={{
            margin: '0 0 14px',
            padding: '8px 10px',
            borderRadius: 8,
            border: '1px solid var(--border)',
            background: 'var(--bg-elevated)',
            fontSize: 11.5,
            maxHeight: 110,
            overflow: 'hidden',
            whiteSpace: 'pre-wrap',
            color: 'var(--text-muted)',
          }}
        >
          {mergedPreview || '（空文档）'}
          {files.map((f) => f.content).join('\n\n').length > 260 ? '…' : ''}
        </pre>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            className="btn"
            style={{ justifyContent: 'flex-start', padding: '10px 12px', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
            disabled={!hasActiveDoc || busy}
            onClick={() => onChoose('append')}
          >
            <span style={{ fontWeight: 600, fontSize: 13 }}>补充到当前文档末尾</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
              {hasActiveDoc ? `追加到《${activeDocTitle || '当前文档'}》正文末尾` : '当前未打开任何文档，不可用'}
            </span>
          </button>

          <button
            className="btn"
            style={{ justifyContent: 'flex-start', padding: '10px 12px', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
            disabled={!hasActiveDoc || busy}
            onClick={() => onChoose('replace')}
          >
            <span style={{ fontWeight: 600, fontSize: 13 }}>替换当前文档的内容</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
              {hasActiveDoc ? `覆盖《${activeDocTitle || '当前文档'}》的正文内容` : '当前未打开任何文档，不可用'}
            </span>
          </button>

          <button
            className="btn btn-primary"
            style={{ justifyContent: 'flex-start', padding: '10px 12px', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
            disabled={busy}
            onClick={() => onChoose('new')}
          >
            <span style={{ fontWeight: 600, fontSize: 13 }}>保存为新建文档</span>
            <span style={{ fontSize: 11.5, opacity: 0.9 }}>
              {webCloudOnly
                ? cloudUser
                  ? '保存至你的云端知识库并打开编辑'
                  : '需要先登录 Holos 账号才可保存至云端'
                : cloudUser
                  ? '保存至云端知识库并打开编辑'
                  : '保存为本地新建文档并打开编辑'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface BookModalProps {
  book?: Book | null;
  cloudUser?: CloudUser | null;
  defaultStorage?: 'local' | 'cloud';
  webCloudOnly?: boolean;
  onRequireAuth?: () => void;
  onClose: () => void;
  onSave: (payload: { title: string; author: string; cover: string; description: string; storage: 'local' | 'cloud' }) => Promise<void>;
  onDelete?: (deleteDocs: boolean) => Promise<void>;
}

const BookModal: React.FC<BookModalProps> = ({
  book,
  cloudUser,
  defaultStorage = 'local',
  webCloudOnly,
  onRequireAuth,
  onClose,
  onSave,
  onDelete,
}) => {
  const dialog = useDialog();
  const [title, setTitle] = useState(book?.title || '');
  const [author, setAuthor] = useState(book?.author || 'Logos');
  const [cover, setCover] = useState(book?.cover || 'slate-cobalt');
  const [description, setDescription] = useState(book?.description || '');
  const [storage, setStorage] = useState<'local' | 'cloud'>(webCloudOnly ? 'cloud' : book?.storage || defaultStorage);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if ((webCloudOnly || (!book && storage === 'cloud')) && !cloudUser) {
      dialog.toast('网页端游客无法保存，请先登录 Holos 账号', 'warn');
      onRequireAuth?.();
      return;
    }
    setBusy(true);
    try {
      await onSave({ title: title.trim(), author: author.trim(), cover, description: description.trim(), storage: webCloudOnly ? 'cloud' : storage });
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
          {!book && !webCloudOnly && (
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
            <BookCoverPicker cover={cover} title={title || '书籍'} onChange={setCover} />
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
  webCloudOnly?: boolean;
  myShares?: ShareItem[];
  shareItemsById?: Map<string, ShareItem>;
  syncingBookId?: string;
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
  onShareBook?: (book: Book, orderedDocs: DocSummary[]) => void;
  onPullBookShareUpdate?: (book: Book) => Promise<void>;
  onPushBookShareUpdate?: (book: Book, orderedDocs: DocSummary[], share: ShareItem) => Promise<void>;
  onRevealBook: (book: Book) => void;
}

export const KnowledgeSidebar: React.FC<SidebarProps> = ({
  books,
  docs,
  activeId,
  searchQuery,
  cloudUser,
  canRevealLocal,
  webCloudOnly,
  myShares = [],
  shareItemsById,
  syncingBookId,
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
  onShareBook,
  onPullBookShareUpdate,
  onPushBookShareUpdate,
  onRevealBook,
}) => {
  const dialog = useDialog();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [groupCollapsed, setGroupCollapsed] = useState<Record<string, boolean>>({});
  const [scope, setScope] = useState<'all' | 'local' | 'cloud'>(webCloudOnly ? 'cloud' : 'all');
  const [showNewBook, setShowNewBook] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [dragDoc, setDragDoc] = useState<{ bookId: string; docId: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<string>('');
  const [exportingBookId, setExportingBookId] = useState<string>('');
  const [sidebarPage, setSidebarPage] = useState(0);
  const [sidebarShowAll, setSidebarShowAll] = useState(false);
  const [bookPages, setBookPages] = useState<Record<string, number>>({});
  const [bookShowAll, setBookShowAll] = useState<Record<string, boolean>>({});
  const docListRef = useRef<HTMLDivElement>(null);

  const isExpanded = (bookId: string) => expanded[bookId] !== false;
  const toggleBook = (bookId: string) => setExpanded((p) => ({ ...p, [bookId]: !isExpanded(bookId) }));

  const filteredBooks = webCloudOnly ? books : books.filter((b) => scope === 'all' || (b.storage || 'local') === scope);
  const filteredDocs = webCloudOnly ? docs : docs.filter((d) => scope === 'all' || (d.storage || 'local') === scope);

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

  const searching = !!searchQuery.trim();
  const directoryEntries: ({ kind: 'book'; book: Book } | { kind: 'doc'; doc: DocSummary })[] = [
    ...filteredBooks.map((book) => ({ kind: 'book' as const, book })),
    ...standaloneDocs.map((doc) => ({ kind: 'doc' as const, doc })),
  ];
  const totalDirectoryEntries = directoryEntries.length;
  const useSidebarPagination = !searching && !sidebarShowAll && totalDirectoryEntries > SIDEBAR_PAGE_SIZE;
  const totalSidebarPages = useSidebarPagination ? Math.max(1, Math.ceil(totalDirectoryEntries / SIDEBAR_PAGE_SIZE)) : 1;
  const safeSidebarPage = Math.max(0, Math.min(sidebarPage, totalSidebarPages - 1));
  const visibleEntries = useSidebarPagination
    ? directoryEntries.slice(safeSidebarPage * SIDEBAR_PAGE_SIZE, (safeSidebarPage + 1) * SIDEBAR_PAGE_SIZE)
    : directoryEntries;

  // Auto-follow newly selected active document across directory & chapter pages
  useEffect(() => {
    if (!activeId || searching) return;
    const activeDoc = filteredDocs.find((d) => d.id === activeId);
    if (!activeDoc) return;
    if (activeDoc.book_id) {
      const ownerBook = filteredBooks.find(
        (b) => b.id === activeDoc.book_id && (b.storage || 'local') === (activeDoc.storage || 'local'),
      );
      if (ownerBook) {
        const entryIdx = directoryEntries.findIndex(
          (e) => e.kind === 'book' && e.book.id === ownerBook.id && (e.book.storage || 'local') === (ownerBook.storage || 'local'),
        );
        if (entryIdx >= 0 && totalDirectoryEntries > SIDEBAR_PAGE_SIZE && !sidebarShowAll) {
          setSidebarPage(Math.floor(entryIdx / SIDEBAR_PAGE_SIZE));
        }
        const rawList = docsByBook.get(ownerBook.id) || [];
        const { orderedAll } = groupAndOrderBookDocs(ownerBook, rawList);
        const chIdx = orderedAll.findIndex((x) => x.id === activeId);
        if (chIdx >= 0 && orderedAll.length > BOOK_DOC_PAGE_SIZE && !bookShowAll[ownerBook.id]) {
          const targetPage = Math.floor(chIdx / BOOK_DOC_PAGE_SIZE);
          setBookPages((prev) => (prev[ownerBook.id] === targetPage ? prev : { ...prev, [ownerBook.id]: targetPage }));
        }
        return;
      }
    }
    const standaloneIdx = directoryEntries.findIndex((e) => e.kind === 'doc' && e.doc.id === activeId);
    if (standaloneIdx >= 0 && totalDirectoryEntries > SIDEBAR_PAGE_SIZE && !sidebarShowAll) {
      setSidebarPage(Math.floor(standaloneIdx / SIDEBAR_PAGE_SIZE));
    }
  }, [activeId]);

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

  const renderCover = (book: Book) => <BookCoverThumb cover={book.cover} title={book.title} />;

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
              {!webCloudOnly && (
                <span style={{ fontSize: 10, color: d.storage === 'cloud' ? 'var(--accent)' : 'var(--text-faint)', display: 'inline-flex', alignItems: 'center' }}>
                  {d.storage === 'cloud' ? <Cloud size={11} /> : <Laptop size={11} />}
                </span>
              )}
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

  const targetStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : scope === 'cloud' ? 'cloud' : 'local';

  return (
    <>
      <div className="pane-head">
        <div className="pane-title">
          <BookOpen size={15} color="var(--accent)" />
          <span>知识库</span>
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button
            className="btn btn-sm"
            onClick={() => {
              if (webCloudOnly && !cloudUser) {
                dialog.toast('网页端游客无法新建书籍，请先登录 Holos 账号', 'warn');
                onRequireAuth();
                return;
              }
              setShowNewBook(true);
            }}
            title="新建书籍"
          >
            <BookPlus size={14} /> 书籍
          </button>
          <button
            className="btn btn-sm btn-primary"
            onClick={() => {
              if ((webCloudOnly || targetStorage === 'cloud') && !cloudUser) {
                if (webCloudOnly) dialog.toast('网页端游客无法新建或保存文档，请先登录 Holos 账号', 'warn');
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
        {!webCloudOnly && (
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
        )}
      </div>

      <div className="doc-list" ref={docListRef}>
        {(() => {
          const visibleBooks = visibleEntries.filter((e): e is { kind: 'book'; book: Book } => e.kind === 'book').map((e) => e.book);
          const visibleStandalone = visibleEntries.filter((e): e is { kind: 'doc'; doc: DocSummary } => e.kind === 'doc').map((e) => e.doc);
          return (
            <>
              {visibleBooks.map((b) => {
                const rawList = docsByBook.get(b.id) || [];
                const { orderedAll } = groupAndOrderBookDocs(b, rawList);
                const paged = paginateOrderedDocs(orderedAll, bookPages[b.id] || 0, BOOK_DOC_PAGE_SIZE, searching || !!bookShowAll[b.id]);
                const sortMode = b.sort_mode || 'manual';
                const open = isExpanded(b.id) || searching;
                const bStorage = b.storage || 'local';
                const linkedShare = findLinkedPublishedShare(myShares, bStorage, 'book', b.id);
                const remoteSourceShare = b.source_share_id ? shareItemsById?.get(b.source_share_id) : undefined;
                const remoteBookHasUpdate =
                  !!b.source_share_id &&
                  !!remoteSourceShare &&
                  hasRemoteShareUpdate(b.source_share_updated_at, remoteSourceShare.updated_at);
                return (
                  <div key={`${bStorage}:${b.id}`} className="book-card">
                    <div className="book-card-head" onClick={() => toggleBook(b.id)}>
                      {open ? <ChevronDown size={14} style={{ flexShrink: 0 }} /> : <ChevronRight size={14} style={{ flexShrink: 0 }} />}
                      {renderCover(b)}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {b.title}
                          </span>
                          {!webCloudOnly && (
                            <span style={{ fontSize: 10, color: bStorage === 'cloud' ? 'var(--accent)' : 'var(--text-faint)', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                              {bStorage === 'cloud' ? <Cloud size={11} /> : <Laptop size={11} />}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-faint)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {b.author ? `${b.author} · ` : ''}{orderedAll.length} 篇
                        </div>
                      </div>
                      <div className="book-card-actions">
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
                        {b.source_share_id && onPullBookShareUpdate && (
                          <button
                            className={`btn btn-icon ${remoteBookHasUpdate ? 'btn-primary' : ''}`}
                            style={{ width: 24, height: 24, padding: 3 }}
                            title={remoteBookHasUpdate ? '共享区书籍已有更新，点击同步覆盖更新本地章节' : '从共享区同步更新本书'}
                            disabled={syncingBookId === b.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onPullBookShareUpdate(b);
                            }}
                          >
                            <RefreshCw size={12.5} className={syncingBookId === b.id ? 'spin' : ''} />
                          </button>
                        )}
                        {linkedShare && onPushBookShareUpdate && orderedAll.length > 0 && (
                          <button
                            className="btn btn-icon"
                            style={{ width: 24, height: 24, padding: 3, color: 'var(--accent)' }}
                            title="将本书改动直接更新到已发布的共享区原项目（保留原链接和二维码）"
                            disabled={syncingBookId === b.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onPushBookShareUpdate(b, orderedAll, linkedShare);
                            }}
                          >
                            <Upload size={12.5} />
                          </button>
                        )}
                        {onShareBook && orderedAll.length > 0 && (
                          <button
                            className="btn btn-icon"
                            style={{ width: 24, height: 24, padding: 3 }}
                            title={linkedShare ? '发布到共享区（可更新已共享项）' : '发布书籍到共享区'}
                            onClick={(e) => {
                              e.stopPropagation();
                              onShareBook(b, orderedAll);
                            }}
                          >
                            <Share2 size={12.5} />
                          </button>
                        )}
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
                            paged.groups.map((grp, grpIdx) => {
                              const gKey = `${b.id}::${grp.name}`;
                              const gClosed = !!groupCollapsed[gKey] && !searching;
                              if (!grp.name) {
                                return grp.docs.map((d, idx) => renderDocBtn(d, { book: b, orderedAll, idx: paged.startIndex + idx }));
                              }
                              return (
                                <div key={`${grp.name}_${grpIdx}`} className="doc-group">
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
                                      {grp.docs.map((d, idx) => renderDocBtn(d, { book: b, orderedAll, idx: paged.startIndex + idx }))}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>

                        {!searching && orderedAll.length > BOOK_DOC_PAGE_SIZE && (
                          <div className="book-page-bar">
                            <span>
                              {bookShowAll[b.id]
                                ? `已展开全部 ${orderedAll.length} 篇`
                                : `第 ${paged.page + 1}/${paged.totalPages} 页 · ${orderedAll.length} 篇`}
                            </span>
                            <div className="kb-page-nav">
                              {!bookShowAll[b.id] && (
                                <>
                                  <button
                                    type="button"
                                    className="kb-page-btn"
                                    title="上一页"
                                    disabled={paged.page <= 0}
                                    onClick={() => setBookPages((p) => ({ ...p, [b.id]: Math.max(0, paged.page - 1) }))}
                                  >
                                    <ChevronLeft size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    className="kb-page-btn"
                                    title="下一页"
                                    disabled={paged.page >= paged.totalPages - 1}
                                    onClick={() => setBookPages((p) => ({ ...p, [b.id]: Math.min(paged.totalPages - 1, paged.page + 1) }))}
                                  >
                                    <ChevronRight size={12} />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                className={`kb-page-btn ${bookShowAll[b.id] ? 'active' : ''}`}
                                onClick={() => setBookShowAll((p) => ({ ...p, [b.id]: !p[b.id] }))}
                              >
                                {bookShowAll[b.id] ? '分页' : '全部'}
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {visibleStandalone.length > 0 && (
                <div className="kb-standalone-section" style={{ marginTop: 2 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-faint)', padding: '4px 8px' }}>未归属文档</div>
                  {visibleStandalone.map((d) => renderDocBtn(d))}
                </div>
              )}
            </>
          );
        })()}

        {filteredBooks.length === 0 && filteredDocs.length === 0 && (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
            {(webCloudOnly || scope === 'cloud') && !cloudUser ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <span>{webCloudOnly ? '网页端仅支持云端知识库，游客无法保存' : '未登录云端账号'}</span>
                <button className="btn btn-sm btn-primary" onClick={onRequireAuth}>
                  登录开启云端书库
                </button>
              </div>
            ) : (
              '暂无文档'
            )}
          </div>
        )}
      </div>

      {!searching && totalDirectoryEntries > SIDEBAR_PAGE_SIZE && (
        <div className="kb-pagination-bar">
          <span>
            {sidebarShowAll
              ? `目录全部 · 共 ${totalDirectoryEntries} 项`
              : `目录第 ${safeSidebarPage + 1}/${totalSidebarPages} 页 · ${totalDirectoryEntries} 项`}
          </span>
          <div className="kb-page-nav">
            {!sidebarShowAll && (
              <>
                <button
                  type="button"
                  className="kb-page-btn"
                  title="上一页"
                  disabled={safeSidebarPage <= 0}
                  onClick={() => {
                    setSidebarPage((p) => Math.max(0, p - 1));
                    docListRef.current?.scrollTo({ top: 0 });
                  }}
                >
                  <ChevronLeft size={12} />
                </button>
                <button
                  type="button"
                  className="kb-page-btn"
                  title="下一页"
                  disabled={safeSidebarPage >= totalSidebarPages - 1}
                  onClick={() => {
                    setSidebarPage((p) => Math.min(totalSidebarPages - 1, p + 1));
                    docListRef.current?.scrollTo({ top: 0 });
                  }}
                >
                  <ChevronRight size={12} />
                </button>
              </>
            )}
            <button
              type="button"
              className={`kb-page-btn ${sidebarShowAll ? 'active' : ''}`}
              onClick={() => setSidebarShowAll((v) => !v)}
            >
              {sidebarShowAll ? '分页' : '全部'}
            </button>
          </div>
        </div>
      )}

      {showNewBook && (
        <BookModal
          cloudUser={cloudUser}
          defaultStorage={targetStorage}
          webCloudOnly={webCloudOnly}
          onRequireAuth={onRequireAuth}
          onClose={() => setShowNewBook(false)}
          onSave={onCreateBook}
        />
      )}
      {editingBook && (
        <BookModal
          book={editingBook}
          cloudUser={cloudUser}
          webCloudOnly={webCloudOnly}
          onRequireAuth={onRequireAuth}
          onClose={() => setEditingBook(null)}
          onSave={(p) => onUpdateBook(editingBook.id, p, editingBook.storage || 'local')}
          onDelete={(delDocs) => onDeleteBook(editingBook.id, delDocs, editingBook.storage || 'local')}
        />
      )}
    </>
  );
};

interface HeadingEntry {
  level: number;
  charOffset: number;
  title: string;
}

interface ScrollAnchor {
  editorY: number;
  previewY: number;
}

export function extractMarkdownHeadings(markdown: string): HeadingEntry[] {
  const out: HeadingEntry[] = [];
  const lines = (markdown || '').split('\n');
  let offset = 0;
  let inFence = false;
  let fenceChar = '';
  for (const raw of lines) {
    const line = raw.replace(/\r$/, '');
    const fenceMatch = /^\s*(```|~~~)/.exec(line);
    if (fenceMatch) {
      const ch = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = ch;
      } else if (ch === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
    } else if (!inFence) {
      const hm = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
      if (hm) {
        out.push({ level: hm[1].length, charOffset: offset, title: hm[2].trim() });
      }
    }
    offset += raw.length + 1;
  }
  return out;
}

export function mapScrollWithAnchors(srcY: number, anchors: ScrollAnchor[], from: 'editor' | 'preview'): number {
  if (anchors.length < 2) return srcY;
  const getSrc = (a: ScrollAnchor) => (from === 'editor' ? a.editorY : a.previewY);
  const getDst = (a: ScrollAnchor) => (from === 'editor' ? a.previewY : a.editorY);
  if (srcY <= getSrc(anchors[0])) return getDst(anchors[0]);
  const last = anchors[anchors.length - 1];
  if (srcY >= getSrc(last)) return getDst(last);
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    const sA = getSrc(a);
    const sB = getSrc(b);
    if (srcY >= sA && srcY <= sB) {
      const span = sB - sA;
      if (span <= 0.5) return getDst(a);
      const ratio = (srcY - sA) / span;
      return getDst(a) + ratio * (getDst(b) - getDst(a));
    }
  }
  return getDst(last);
}

interface EditorProps {
  doc: Document | null;
  books: Book[];
  allDocs: DocSummary[];
  theme: 'dark' | 'light';
  canRevealLocal: boolean;
  webCloudOnly?: boolean;
  syncedSplitPct?: number;
  onSplitCommit?: (pct: number) => void;
  onSave: (id: string, bookId: string, groupName: string, title: string, path: string, content: string, storage: 'local' | 'cloud') => Promise<boolean | void>;
  onDelete: (id: string, storage: 'local' | 'cloud') => Promise<void>;
  onRevealDoc: (doc: Document) => void;
  onSyncDocStorage?: (doc: Document, target: 'local' | 'cloud') => Promise<void>;
  onReferenceInChat: (doc: Document) => void;
  onAskAssistant?: (prompt: string, doc?: Document) => void;
  onOpenToolWithDoc?: (toolId: 'quiz' | 'doc_convert', doc: Document) => void;
  onEditDiagramInWorkbench?: (target: DiagramEditTarget) => void;
  onShareDoc?: (doc: Document) => void;
  myShares?: ShareItem[];
  shareItemsById?: Map<string, ShareItem>;
  syncingDocShare?: boolean;
  onSyncDocFromShare?: (doc: Document) => Promise<void>;
  onPushDocShareUpdate?: (doc: Document, share: ShareItem) => Promise<void>;
  mobileShowBack?: boolean;
  onMobileBack?: () => void;
  onOpenWikiLink: (target: string) => void;
}

export const KnowledgeEditorPane: React.FC<EditorProps> = ({
  doc,
  books,
  allDocs,
  theme,
  canRevealLocal,
  webCloudOnly,
  syncedSplitPct,
  onSplitCommit,
  onSave,
  onDelete,
  onRevealDoc,
  onSyncDocStorage,
  onReferenceInChat,
  onAskAssistant,
  onOpenToolWithDoc,
  onEditDiagramInWorkbench,
  onShareDoc,
  myShares = [],
  shareItemsById,
  syncingDocShare,
  onSyncDocFromShare,
  onPushDocShareUpdate,
  mobileShowBack,
  onMobileBack,
  onOpenWikiLink,
}) => {
  const dialog = useDialog();
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 900 ? 'preview' : 'split',
  );
  const [mobileMetaOpen, setMobileMetaOpen] = useState(false);
  const [syncScrollLocked, setSyncScrollLocked] = useState<boolean>(() => localStorage.getItem('logos_editor_sync_lock') !== '0');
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
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    source: 'editor' | 'preview';
    selectedText: string;
    selStart: number;
    selEnd: number;
    diagramTarget?: DiagramEditTarget;
  } | null>(null);
  const [insertSubMenuPos, setInsertSubMenuPos] = useState<{ x: number; y: number } | null>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const ctxMenuRef = useRef<HTMLDivElement>(null);
  const ctxSubMenuRef = useRef<HTMLDivElement>(null);
  const insertAnchorRef = useRef<HTMLDivElement>(null);
  const subCloseTimerRef = useRef<number | null>(null);
  const anchorsRef = useRef<ScrollAnchor[]>([]);
  const anchorMetaRef = useRef<{ w: number; sh: number; ph: number; contentLen: number }>({ w: 0, sh: 0, ph: 0, contentLen: -1 });
  const syncBlockRef = useRef<'editor' | 'preview' | null>(null);
  const syncClearTimerRef = useRef<number | null>(null);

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
      setCtxMenu(null);
      setInsertSubMenuPos(null);
    }
  }, [doc?.id, doc?.updated_at, doc?.content]);

  // Rebuild H1..H6 scroll anchors pairing textarea heading offsets and preview DOM heading offsets
  const refreshAnchors = useCallback((): ScrollAnchor[] => {
    const ta = editorRef.current;
    const pv = previewScrollRef.current;
    if (!ta || !pv || ta.clientWidth <= 0 || pv.clientHeight <= 0) {
      anchorsRef.current = [];
      return [];
    }
    const edMax = Math.max(0, ta.scrollHeight - ta.clientHeight);
    const pvMax = Math.max(0, pv.scrollHeight - pv.clientHeight);
    const mdHeadings = extractMarkdownHeadings(content);
    const result: ScrollAnchor[] = [{ editorY: 0, previewY: 0 }];

    if (mdHeadings.length > 0 && edMax > 0 && pvMax > 0) {
      // Measure exact textarea pixel Y of each H1..H6 line via a styled offscreen mirror
      const cs = window.getComputedStyle(ta);
      const padTop = parseFloat(cs.paddingTop) || 0;
      const mirror = document.createElement('div');
      mirror.style.position = 'fixed';
      mirror.style.left = '-99999px';
      mirror.style.top = '0';
      mirror.style.visibility = 'hidden';
      mirror.style.pointerEvents = 'none';
      mirror.style.boxSizing = 'border-box';
      mirror.style.width = `${ta.clientWidth}px`;
      mirror.style.fontFamily = cs.fontFamily;
      mirror.style.fontSize = cs.fontSize;
      mirror.style.fontWeight = cs.fontWeight;
      mirror.style.lineHeight = cs.lineHeight;
      mirror.style.letterSpacing = cs.letterSpacing;
      mirror.style.paddingTop = cs.paddingTop;
      mirror.style.paddingRight = cs.paddingRight;
      mirror.style.paddingBottom = cs.paddingBottom;
      mirror.style.paddingLeft = cs.paddingLeft;
      mirror.style.whiteSpace = 'pre-wrap';
      mirror.style.wordWrap = 'break-word';
      mirror.style.overflowWrap = 'break-word';

      let prevChar = 0;
      const spans: HTMLSpanElement[] = [];
      for (const h of mdHeadings) {
        if (h.charOffset > prevChar) {
          mirror.appendChild(document.createTextNode(content.slice(prevChar, h.charOffset)));
        }
        const sp = document.createElement('span');
        sp.textContent = '\u200b';
        mirror.appendChild(sp);
        spans.push(sp);
        prevChar = h.charOffset;
      }
      mirror.appendChild(document.createTextNode(content.slice(prevChar)));
      document.body.appendChild(mirror);

      const editorYs = spans.map((sp) => Math.max(0, Math.min(edMax, sp.offsetTop - padTop)));
      mirror.remove();

      const domHeadings = Array.from(
        pv.querySelectorAll('.md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6'),
      ).filter((el) => !el.closest('svg')) as HTMLElement[];

      const pvRect = pv.getBoundingClientRect();
      let domCursor = 0;
      for (let i = 0; i < mdHeadings.length; i++) {
        let matchedEl: HTMLElement | undefined;
        if (domHeadings.length === mdHeadings.length) {
          matchedEl = domHeadings[i];
        } else {
          for (let j = domCursor; j < domHeadings.length; j++) {
            const lvl = Number(domHeadings[j].tagName.slice(1));
            if (lvl === mdHeadings[i].level) {
              matchedEl = domHeadings[j];
              domCursor = j + 1;
              break;
            }
          }
        }
        if (!matchedEl) continue;
        const pY = Math.max(
          0,
          Math.min(pvMax, matchedEl.getBoundingClientRect().top - pvRect.top + pv.scrollTop - 14),
        );
        const eY = editorYs[i];
        const prevAnchor = result[result.length - 1];
        if (eY > prevAnchor.editorY + 2 && pY > prevAnchor.previewY + 2) {
          result.push({ editorY: eY, previewY: pY });
        }
      }
    }

    if (edMax > result[result.length - 1].editorY || pvMax > result[result.length - 1].previewY) {
      result.push({ editorY: edMax, previewY: pvMax });
    }
    anchorsRef.current = result;
    anchorMetaRef.current = {
      w: ta.clientWidth,
      sh: ta.scrollHeight,
      ph: pv.scrollHeight,
      contentLen: content.length,
    };
    return result;
  }, [content]);

  useEffect(() => {
    if (viewMode !== 'split') return;
    const raf = requestAnimationFrame(() => {
      refreshAnchors();
    });
    const ta = editorRef.current;
    const pv = previewScrollRef.current;
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && (ta || pv)) {
      ro = new ResizeObserver(() => {
        refreshAnchors();
      });
      if (ta) ro.observe(ta);
      if (pv) ro.observe(pv);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [viewMode, splitPct, content, doc?.id, refreshAnchors]);

  const syncScrollTo = useCallback(
    (source: 'editor' | 'preview') => {
      if (!syncScrollLocked || viewMode !== 'split') return;
      if (syncBlockRef.current === source) return;
      const ta = editorRef.current;
      const pv = previewScrollRef.current;
      if (!ta || !pv) return;

      const meta = anchorMetaRef.current;
      if (
        anchorsRef.current.length < 2 ||
        meta.w !== ta.clientWidth ||
        meta.sh !== ta.scrollHeight ||
        meta.ph !== pv.scrollHeight ||
        meta.contentLen !== content.length
      ) {
        refreshAnchors();
      }
      const anchors = anchorsRef.current;
      const targetSide = source === 'editor' ? 'preview' : 'editor';
      syncBlockRef.current = targetSide;
      if (syncClearTimerRef.current !== null) {
        window.clearTimeout(syncClearTimerRef.current);
      }
      if (source === 'editor') {
        pv.scrollTop = mapScrollWithAnchors(ta.scrollTop, anchors, 'editor');
      } else {
        ta.scrollTop = mapScrollWithAnchors(pv.scrollTop, anchors, 'preview');
      }
      syncClearTimerRef.current = window.setTimeout(() => {
        if (syncBlockRef.current === targetSide) {
          syncBlockRef.current = null;
        }
      }, 90);
    },
    [syncScrollLocked, viewMode, content.length, refreshAnchors],
  );

  const toggleSyncScrollLock = () => {
    const next = !syncScrollLocked;
    setSyncScrollLocked(next);
    localStorage.setItem('logos_editor_sync_lock', next ? '1' : '0');
    if (next && viewMode === 'split') {
      requestAnimationFrame(() => {
        refreshAnchors();
        const ta = editorRef.current;
        const pv = previewScrollRef.current;
        if (ta && pv) {
          syncBlockRef.current = 'preview';
          pv.scrollTop = mapScrollWithAnchors(ta.scrollTop, anchorsRef.current, 'editor');
          window.setTimeout(() => {
            if (syncBlockRef.current === 'preview') syncBlockRef.current = null;
          }, 90);
        }
      });
    }
    dialog.toast(next ? '已锁定双栏同频滚动（按 H1–H6 标题自动校准对齐）' : '已解锁双栏滚动（左右栏可独立浏览）', 'info');
  };

  // Close document context menu on outside click, Escape, or window blur
  useEffect(() => {
    if (!ctxMenu) {
      setInsertSubMenuPos(null);
      return;
    }
    const onDown = (ev: MouseEvent) => {
      const tgt = ev.target as Node;
      if (ctxMenuRef.current?.contains(tgt) || ctxSubMenuRef.current?.contains(tgt)) return;
      setCtxMenu(null);
      setInsertSubMenuPos(null);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setCtxMenu(null);
        setInsertSubMenuPos(null);
      }
    };
    const onBlur = () => {
      setCtxMenu(null);
      setInsertSubMenuPos(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [ctxMenu]);

  const clearSubCloseTimer = () => {
    if (subCloseTimerRef.current !== null) {
      window.clearTimeout(subCloseTimerRef.current);
      subCloseTimerRef.current = null;
    }
  };

  const openInsertSubmenu = () => {
    clearSubCloseTimer();
    const anchorEl = insertAnchorRef.current;
    const menuEl = ctxMenuRef.current;
    if (!anchorEl || !menuEl) return;
    const aRect = anchorEl.getBoundingClientRect();
    const mRect = menuEl.getBoundingClientRect();
    const subW = 216;
    const subH = 228;
    let x = mRect.right + 4;
    if (x + subW > window.innerWidth - 8) {
      const leftAlt = mRect.left - subW - 4;
      x = leftAlt >= 8 ? leftAlt : Math.max(8, window.innerWidth - subW - 8);
    }
    const y = Math.max(8, Math.min(aRect.top, window.innerHeight - subH - 8));
    setInsertSubMenuPos({ x, y });
  };

  const scheduleCloseInsertSubmenu = () => {
    clearSubCloseTimer();
    subCloseTimerRef.current = window.setTimeout(() => {
      setInsertSubMenuPos(null);
    }, 150);
  };

  useLayoutEffect(() => {
    if (!ctxMenu || !ctxMenuRef.current) return;
    const rect = ctxMenuRef.current.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - rect.width - 10);
    const maxY = Math.max(8, window.innerHeight - rect.height - 10);
    if (ctxMenu.x > maxX || ctxMenu.y > maxY) {
      setCtxMenu((prev) => (prev ? { ...prev, x: Math.min(prev.x, maxX), y: Math.min(prev.y, maxY) } : null));
    }
  }, [ctxMenu]);

  if (!doc) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', padding: 20, textAlign: 'center', gap: 10 }}>
        <BookOpen size={30} color="var(--accent)" strokeWidth={1.6} />
        <div style={{ fontWeight: 600 }}>{webCloudOnly ? '选择或新建云端文档开始编辑' : '选择或新建文档开始编辑'}</div>
        {mobileShowBack && onMobileBack && (
          <button type="button" className="btn btn-primary btn-sm mobile-only-btn" onClick={onMobileBack}>
            <ArrowLeft size={14} /> 打开文档目录
          </button>
        )}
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
      const ok = await onSave(doc.id, bookId, bookId ? groupName.trim() : '', title, path, content, docStorage);
      if (ok !== false) setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadLocalFile = () => {
    const fname = downloadMarkdownFile(title || doc.title, path || doc.path, content);
    dialog.toast(`已下载 ${fname}`, 'success');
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

  const openDocContextMenu = (e: React.MouseEvent, source: 'editor' | 'preview') => {
    e.preventDefault();
    e.stopPropagation();
    let selectedText = '';
    let selStart = 0;
    let selEnd = 0;
    let diagramTarget: DiagramEditTarget | undefined;
    if (source === 'editor' && editorRef.current) {
      selStart = editorRef.current.selectionStart ?? 0;
      selEnd = editorRef.current.selectionEnd ?? selStart;
      selectedText = content.slice(selStart, selEnd);
    } else {
      selectedText = window.getSelection()?.toString() || '';
      const hitEl = e.target as HTMLElement | null;
      const diagFig = hitEl?.closest?.('[data-diagram-lang]') as HTMLElement | null;
      const pvRoot = previewScrollRef.current;
      if (diagFig?.dataset?.diagramLang) {
        const allFigs = pvRoot ? Array.from(pvRoot.querySelectorAll('[data-diagram-lang]')) : [];
        const occurrenceIndex = allFigs.indexOf(diagFig);
        diagramTarget = {
          engine: diagFig.dataset.diagramLang,
          code: diagFig.dataset.diagramCode || '',
          occurrenceIndex,
          sourceContent: content,
        };
      } else {
        const imgEl = hitEl?.closest?.('img') as HTMLImageElement | null;
        const rawSrc = imgEl?.getAttribute('src') || '';
        const src = imgEl?.currentSrc || rawSrc;
        if (src) {
          const allImgs = pvRoot ? Array.from(pvRoot.querySelectorAll('img')) : [];
          const imgOccurrenceIndex = allImgs.indexOf(imgEl!);
          diagramTarget = {
            imageSrc: src,
            rawImageSrc: rawSrc || src,
            imgOccurrenceIndex,
            sourceContent: content,
          };
        }
      }
    }
    setCtxMenu({
      x: Math.min(e.clientX, Math.max(8, window.innerWidth - 260)),
      y: Math.min(e.clientY, Math.max(8, window.innerHeight - 420)),
      source,
      selectedText,
      selStart,
      selEnd,
      diagramTarget,
    });
  };

  const writeClipboardText = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      return true;
    } catch {
      const tmp = document.createElement('textarea');
      tmp.value = txt;
      tmp.style.position = 'fixed';
      tmp.style.left = '-99999px';
      document.body.appendChild(tmp);
      tmp.select();
      const ok = document.execCommand('copy');
      tmp.remove();
      return ok;
    }
  };

  const applyEditorSnippet = (prefix: string, suffix: string, fallbackText: string, linePrefix = false) => {
    if (!ctxMenu) return;
    const { selStart, selEnd } = ctxMenu;
    setCtxMenu(null);
    const before = content.slice(0, selStart);
    const sel = content.slice(selStart, selEnd);
    const after = content.slice(selEnd);
    const insertCore = sel || fallbackText;
    let nextContent = '';
    let nextCursorStart = selStart;
    let nextCursorEnd = selStart;
    if (linePrefix) {
      const needNL = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
      nextContent = before + needNL + prefix + insertCore + after;
      nextCursorStart = before.length + needNL.length + prefix.length;
      nextCursorEnd = nextCursorStart + insertCore.length;
    } else {
      nextContent = before + prefix + insertCore + suffix + after;
      nextCursorStart = before.length + prefix.length;
      nextCursorEnd = nextCursorStart + insertCore.length;
    }
    setContent(nextContent);
    setDirty(true);
    requestAnimationFrame(() => {
      const ta = editorRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(nextCursorStart, nextCursorEnd);
      }
    });
  };

  const handleCtxCopy = async () => {
    if (!ctxMenu) return;
    const text = ctxMenu.selectedText || content;
    const label = ctxMenu.selectedText ? '已复制选中内容' : '已复制全文 Markdown';
    setCtxMenu(null);
    if (await writeClipboardText(text)) {
      dialog.toast(label, 'success');
    } else {
      dialog.toast('复制失败，请使用快捷键 Ctrl+C', 'error');
    }
  };

  const handleCtxCut = async () => {
    if (!ctxMenu || ctxMenu.source !== 'editor' || ctxMenu.selEnd <= ctxMenu.selStart) return;
    const { selStart, selEnd, selectedText } = ctxMenu;
    setCtxMenu(null);
    await writeClipboardText(selectedText);
    const nextContent = content.slice(0, selStart) + content.slice(selEnd);
    setContent(nextContent);
    setDirty(true);
    requestAnimationFrame(() => {
      editorRef.current?.focus();
      editorRef.current?.setSelectionRange(selStart, selStart);
    });
  };

  const handleCtxPaste = async () => {
    if (!ctxMenu || ctxMenu.source !== 'editor') return;
    const { selStart, selEnd } = ctxMenu;
    setCtxMenu(null);
    try {
      const clip = await navigator.clipboard.readText();
      if (clip === undefined || clip === null) return;
      const nextContent = content.slice(0, selStart) + clip + content.slice(selEnd);
      const pos = selStart + clip.length;
      setContent(nextContent);
      setDirty(true);
      requestAnimationFrame(() => {
        editorRef.current?.focus();
        editorRef.current?.setSelectionRange(pos, pos);
      });
    } catch {
      dialog.toast('请按快捷键 Ctrl+V 粘贴', 'info');
      editorRef.current?.focus();
    }
  };

  const handleCtxSelectAll = () => {
    if (!ctxMenu) return;
    const src = ctxMenu.source;
    setCtxMenu(null);
    if (src === 'editor' && editorRef.current) {
      editorRef.current.focus();
      editorRef.current.setSelectionRange(0, content.length);
    } else if (previewScrollRef.current) {
      const range = document.createRange();
      range.selectNodeContents(previewScrollRef.current);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div className="pane-head editor-head-bar">
        <div className="editor-meta-row">
          {mobileShowBack && onMobileBack && (
            <button
              type="button"
              className="btn btn-sm mobile-only-btn"
              onClick={onMobileBack}
              aria-label="返回目录"
              title="返回目录"
            >
              <ArrowLeft size={14} />
            </button>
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
          <button
            type="button"
            className={`btn btn-sm mobile-only-btn ${mobileMetaOpen ? 'btn-primary' : ''}`}
            onClick={() => setMobileMetaOpen((v) => !v)}
            aria-label="文档属性"
            title="书籍、分组与路径"
          >
            <SlidersHorizontal size={13} />
          </button>
          <div className={`editor-meta-extra ${mobileMetaOpen ? 'mobile-open' : ''}`}>
            {!webCloudOnly && (
              <span className={`badge ${docStorage === 'cloud' ? 'badge-ok' : ''}`} style={{ fontSize: 11 }}>
                {docStorage === 'cloud' ? '云端' : '本地'}
              </span>
            )}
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
              className="input mono editor-path-input"
              value={path}
              onChange={(e) => {
                setPath(e.target.value);
                setDirty(true);
              }}
              placeholder="路径"
            />
          </div>
        </div>

        <div className="editor-actions-row">
          <div className="editor-action-group">
            {docStorage === 'local' && canRevealLocal && (
              <button
                className="btn btn-sm btn-icon-only icon-tip-btn"
                data-tip="打开所在目录"
                data-tip-align="left"
                aria-label="打开所在目录"
                onClick={() => onRevealDoc(doc)}
              >
                <FolderOpen size={13} />
              </button>
            )}
            {(webCloudOnly || onSyncDocStorage) && (
              <button
                className="btn btn-sm btn-icon-only icon-tip-btn"
                data-tip={webCloudOnly ? '存本地（下载 .md）' : docStorage === 'cloud' ? '存本地' : '存云端'}
                data-tip-align="left"
                aria-label={webCloudOnly ? '存本地' : docStorage === 'cloud' ? '存本地' : '存云端'}
                onClick={() => {
                  if (webCloudOnly) {
                    handleDownloadLocalFile();
                  } else if (onSyncDocStorage) {
                    void onSyncDocStorage(doc, docStorage === 'cloud' ? 'local' : 'cloud');
                  }
                }}
              >
                {webCloudOnly || docStorage === 'cloud' ? <HardDriveDownload size={13} /> : <CloudUpload size={13} />}
              </button>
            )}
            <div className="editor-view-switch">
              <button
                className={`btn btn-sm btn-icon-only icon-tip-btn ${viewMode === 'edit' ? 'btn-primary' : ''}`}
                data-tip="编辑"
                data-tip-align="left"
                aria-label="编辑"
                onClick={() => setViewMode('edit')}
              >
                <Edit size={13} />
              </button>
              <button
                className={`btn btn-sm btn-icon-only icon-tip-btn desktop-only-control ${viewMode === 'split' ? 'btn-primary' : ''}`}
                data-tip="双栏"
                aria-label="双栏"
                onClick={() => setViewMode('split')}
              >
                <Columns size={13} />
              </button>
              <button
                className={`btn btn-sm btn-icon-only icon-tip-btn ${viewMode === 'preview' ? 'btn-primary' : ''}`}
                data-tip="预览"
                aria-label="预览"
                onClick={() => setViewMode('preview')}
              >
                <Eye size={13} />
              </button>
              <button
                className={`btn btn-sm btn-icon-only icon-tip-btn desktop-only-control ${syncScrollLocked ? 'btn-primary' : ''}`}
                data-testid="sync-scroll-lock"
                data-tip="锁定"
                aria-label="锁定"
                onClick={toggleSyncScrollLock}
              >
                {syncScrollLocked ? <Lock size={13} /> : <Unlock size={13} />}
              </button>
            </div>
          </div>

          <div className="editor-action-group">
            {doc.source_share_id && onSyncDocFromShare && (() => {
              const remoteShare = shareItemsById?.get(doc.source_share_id);
              const hasUpd = !!remoteShare && hasRemoteShareUpdate(doc.source_share_updated_at, remoteShare.updated_at);
              return (
                <button
                  className={`btn btn-sm btn-icon-only icon-tip-btn ${hasUpd ? 'btn-primary' : ''}`}
                  data-tip={hasUpd ? '共享源文档已有更新，点击同步' : '从共享区同步更新'}
                  aria-label="从共享区同步更新"
                  disabled={syncingDocShare}
                  onClick={() => void onSyncDocFromShare(doc)}
                >
                  <RefreshCw size={13} className={syncingDocShare ? 'spin' : ''} />
                </button>
              );
            })()}
            {(() => {
              const linked = findLinkedPublishedShare(myShares, docStorage, 'doc', doc.id);
              if (!linked || !onPushDocShareUpdate) return null;
              return (
                <button
                  className="btn btn-sm btn-icon-only icon-tip-btn"
                  data-tip="同步改动更新到原共享链接"
                  aria-label="更新已共享文档"
                  style={{ color: 'var(--accent)' }}
                  disabled={syncingDocShare}
                  onClick={() =>
                    void onPushDocShareUpdate(
                      {
                        ...doc,
                        book_id: bookId,
                        group_name: groupName,
                        title,
                        path,
                        content,
                      },
                      linked,
                    )
                  }
                >
                  <Upload size={13} />
                </button>
              );
            })()}
            {onShareDoc && (
              <button
                className="btn btn-sm btn-icon-only icon-tip-btn"
                data-tip="发布共享"
                aria-label="发布共享"
                onClick={() =>
                  onShareDoc({
                    ...doc,
                    book_id: bookId,
                    group_name: groupName,
                    title,
                    path,
                    content,
                  })
                }
              >
                <Share2 size={13} />
              </button>
            )}
            <button
              className="btn btn-sm btn-icon-only icon-tip-btn"
              data-tip="引用"
              aria-label="引用"
              onClick={() => onReferenceInChat(doc)}
            >
              <AtSign size={13} />
            </button>
            <button
              className={`btn btn-sm btn-icon-only icon-tip-btn ${exporting ? 'is-muted' : ''}`}
              data-tip="导出PDF"
              data-tip-align="right"
              aria-label="导出PDF"
              aria-disabled={exporting}
              onClick={() => {
                if (!exporting) void handleExportPDF();
              }}
            >
              {exporting ? <Loader2 size={13} className="spin" /> : <FileDown size={13} />}
            </button>
            <button
              className={`btn btn-sm btn-icon-only icon-tip-btn ${showVersions ? 'btn-primary' : ''}`}
              data-tip="版本历史"
              data-tip-align="right"
              aria-label="版本历史"
              onClick={loadVersions}
            >
              <History size={13} />
            </button>
            <button
              className={`btn btn-sm btn-icon-only icon-tip-btn ${dirty ? 'btn-primary' : 'is-muted'}`}
              data-tip={dirty ? '保存' : '已保存'}
              data-tip-align="right"
              aria-label={dirty ? '保存' : '已保存'}
              aria-disabled={!dirty || saving}
              onClick={() => {
                if (dirty && !saving) void handleSave();
              }}
            >
              {saving ? <Loader2 size={13} className="spin" /> : <Save size={13} />}
            </button>
            <button
              className="btn btn-sm btn-danger btn-icon-only icon-tip-btn"
              data-tip="删除"
              data-tip-align="right"
              aria-label="删除"
              onClick={askDeleteDoc}
            >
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
              ref={editorRef}
              className="editor-area"
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setDirty(true);
              }}
              onScroll={() => {
                if (ctxMenu) setCtxMenu(null);
                syncScrollTo('editor');
              }}
              onContextMenu={(e) => openDocContextMenu(e, 'editor')}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                  e.preventDefault();
                  if (dirty && !saving) void handleSave();
                }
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
            <div
              ref={previewScrollRef}
              className="preview-scroll"
              onScroll={() => {
                if (ctxMenu) setCtxMenu(null);
                syncScrollTo('preview');
              }}
              onContextMenu={(e) => openDocContextMenu(e, 'preview')}
            >
              <MarkdownLatexView content={content} theme={theme} onOpenWikiLink={onOpenWikiLink} />
            </div>
          </div>
        )}
      </div>

      {ctxMenu && (
        <>
          <div
            ref={ctxMenuRef}
            className="doc-ctx-menu"
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
            onContextMenu={(e) => e.preventDefault()}
            onMouseOver={(e) => {
              if (insertAnchorRef.current && !insertAnchorRef.current.contains(e.target as Node)) {
                scheduleCloseInsertSubmenu();
              }
            }}
          >
            {ctxMenu.source === 'editor' && (
              <button
                className="doc-ctx-item"
                disabled={!ctxMenu.selectedText}
                onMouseEnter={() => setInsertSubMenuPos(null)}
                onClick={() => void handleCtxCut()}
              >
                <span className="doc-ctx-item-left"><Scissors size={13} /> 剪切</span>
                <span className="doc-ctx-shortcut">Ctrl+X</span>
              </button>
            )}
            <button
              className="doc-ctx-item"
              onMouseEnter={() => setInsertSubMenuPos(null)}
              onClick={() => void handleCtxCopy()}
            >
              <span className="doc-ctx-item-left"><Copy size={13} /> {ctxMenu.selectedText ? '复制选中内容' : '复制全文 Markdown'}</span>
              <span className="doc-ctx-shortcut">Ctrl+C</span>
            </button>
            {ctxMenu.source === 'editor' && (
              <button
                className="doc-ctx-item"
                onMouseEnter={() => setInsertSubMenuPos(null)}
                onClick={() => void handleCtxPaste()}
              >
                <span className="doc-ctx-item-left"><Clipboard size={13} /> 粘贴</span>
                <span className="doc-ctx-shortcut">Ctrl+V</span>
              </button>
            )}
            <button
              className="doc-ctx-item"
              onMouseEnter={() => setInsertSubMenuPos(null)}
              onClick={handleCtxSelectAll}
            >
              <span className="doc-ctx-item-left"><Edit3 size={13} /> 全选</span>
              <span className="doc-ctx-shortcut">Ctrl+A</span>
            </button>

            {ctxMenu.source === 'editor' && (
              <>
                <div className="doc-ctx-sep" />
                <button
                  className="doc-ctx-item"
                  onMouseEnter={() => setInsertSubMenuPos(null)}
                  onClick={() => applyEditorSnippet('**', '**', '加粗文本')}
                >
                  <span className="doc-ctx-item-left"><Bold size={13} /> 加粗</span>
                  <span className="doc-ctx-shortcut">**...**</span>
                </button>
                <button
                  className="doc-ctx-item"
                  onMouseEnter={() => setInsertSubMenuPos(null)}
                  onClick={() => applyEditorSnippet('*', '*', '斜体文本')}
                >
                  <span className="doc-ctx-item-left"><Italic size={13} /> 斜体</span>
                  <span className="doc-ctx-shortcut">*...*</span>
                </button>
                <div
                  ref={insertAnchorRef}
                  onMouseEnter={openInsertSubmenu}
                  onMouseLeave={scheduleCloseInsertSubmenu}
                >
                  <button
                    type="button"
                    className={`doc-ctx-item ${insertSubMenuPos ? 'submenu-open' : ''}`}
                    aria-haspopup="menu"
                    aria-expanded={Boolean(insertSubMenuPos)}
                    onFocus={openInsertSubmenu}
                    onClick={() => openInsertSubmenu()}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openInsertSubmenu();
                      } else if (e.key === 'ArrowLeft') {
                        setInsertSubMenuPos(null);
                      }
                    }}
                  >
                    <span className="doc-ctx-item-left"><Sigma size={13} /> 插入公式与模块</span>
                    <ChevronRight size={13} style={{ color: 'var(--text-faint)' }} />
                  </button>
                </div>
              </>
            )}

          {ctxMenu.source === 'preview' && ctxMenu.diagramTarget && onEditDiagramInWorkbench && (
            <>
              <div className="doc-ctx-sep" />
              <button
                className="doc-ctx-item"
                onClick={() => {
                  const target = ctxMenu.diagramTarget!;
                  setCtxMenu(null);
                  onEditDiagramInWorkbench(target);
                }}
              >
                <span className="doc-ctx-item-left"><PenTool size={13} /> 跳转到工具台编辑</span>
              </button>
            </>
          )}
          <div className="doc-ctx-sep" />
          <button
            className="doc-ctx-item"
            onClick={() => {
              const sel = ctxMenu.selectedText.trim();
              setCtxMenu(null);
              if (onAskAssistant) {
                const prompt = sel
                  ? `请结合文档《${title || doc.title}》，解析或优化以下选中内容：\n\n${sel}`
                  : `请阅读并总结文档《${title || doc.title}》的核心知识点与待完善之处。`;
                onAskAssistant(prompt, doc);
              } else {
                onReferenceInChat(doc);
              }
            }}
          >
            <span className="doc-ctx-item-left"><Sparkles size={13} /> {ctxMenu.selectedText ? '让 AI 解析/润色选中片段' : '让 AI 总结/审校本文档'}</span>
          </button>
          <button
            className="doc-ctx-item"
            onClick={() => {
              setCtxMenu(null);
              onReferenceInChat(doc);
            }}
          >
            <span className="doc-ctx-item-left"><AtSign size={13} /> 引用到对话</span>
          </button>
          {onOpenToolWithDoc && (
            <button
              className="doc-ctx-item"
              onClick={() => {
                setCtxMenu(null);
                onOpenToolWithDoc('quiz', { ...doc, title: title || doc.title, content });
              }}
            >
              <span className="doc-ctx-item-left"><ClipboardCheck size={13} /> 导入到测验工具</span>
            </button>
          )}

          <div className="doc-ctx-sep" />
          <button
            className="doc-ctx-item"
            disabled={!dirty || saving}
            onClick={() => {
              setCtxMenu(null);
              void handleSave();
            }}
          >
            <span className="doc-ctx-item-left"><Save size={13} /> {dirty ? '保存文档' : '已保存'}</span>
            <span className="doc-ctx-shortcut">Ctrl+S</span>
          </button>
          <button
            className="doc-ctx-item"
            disabled={exporting}
            onClick={() => {
              setCtxMenu(null);
              void handleExportPDF();
            }}
          >
            <span className="doc-ctx-item-left"><FileDown size={13} /> 导出 PDF</span>
          </button>
          <button
            className="doc-ctx-item"
            onClick={() => {
              setCtxMenu(null);
              void loadVersions();
            }}
          >
            <span className="doc-ctx-item-left"><History size={13} /> 版本历史</span>
          </button>
          {(webCloudOnly || onSyncDocStorage) && (
            <button
              className="doc-ctx-item"
              onClick={() => {
                setCtxMenu(null);
                if (webCloudOnly) {
                  handleDownloadLocalFile();
                } else if (onSyncDocStorage) {
                  void onSyncDocStorage(doc, docStorage === 'cloud' ? 'local' : 'cloud');
                }
              }}
            >
              <span className="doc-ctx-item-left">
                {webCloudOnly || docStorage === 'cloud' ? <HardDrive size={13} /> : <Cloud size={13} />}
                {webCloudOnly ? '存本地（下载 Markdown）' : docStorage === 'cloud' ? '保存到本地' : '上传至云端'}
              </span>
            </button>
          )}
          {docStorage === 'local' && canRevealLocal && (
            <button
              className="doc-ctx-item"
              onClick={() => {
                setCtxMenu(null);
                onRevealDoc(doc);
              }}
            >
              <span className="doc-ctx-item-left"><FolderOpen size={13} /> 打开所在目录</span>
            </button>
          )}
          <div className="doc-ctx-sep" />
          <button
            className="doc-ctx-item danger"
            onMouseEnter={() => setInsertSubMenuPos(null)}
            onClick={() => {
              setCtxMenu(null);
              void askDeleteDoc();
            }}
          >
            <span className="doc-ctx-item-left"><Trash2 size={13} /> 删除文档</span>
          </button>
        </div>

        {ctxMenu.source === 'editor' && insertSubMenuPos && (
          <div
            ref={ctxSubMenuRef}
            className="doc-ctx-menu doc-ctx-submenu"
            role="menu"
            style={{ left: insertSubMenuPos.x, top: insertSubMenuPos.y }}
            onMouseEnter={clearSubCloseTimer}
            onMouseLeave={scheduleCloseInsertSubmenu}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setInsertSubMenuPos(null);
            }}
          >
            <button className="doc-ctx-item" onClick={() => { setInsertSubMenuPos(null); applyEditorSnippet('$', '$', 'E = mc^2'); }}>
              <span className="doc-ctx-item-left"><Sigma size={13} /> 插入行内公式</span>
              <span className="doc-ctx-shortcut">$...$</span>
            </button>
            <button className="doc-ctx-item" onClick={() => { setInsertSubMenuPos(null); applyEditorSnippet('\n$$\n', '\n$$\n', '\\int_{a}^{b} f(x)\\,\\mathrm{d}x'); }}>
              <span className="doc-ctx-item-left"><Sigma size={13} /> 插入块级公式</span>
              <span className="doc-ctx-shortcut">$$...$$</span>
            </button>
            <button className="doc-ctx-item" onClick={() => { setInsertSubMenuPos(null); applyEditorSnippet('## ', '', '二级标题', true); }}>
              <span className="doc-ctx-item-left"><Heading2 size={13} /> 插入二级标题</span>
              <span className="doc-ctx-shortcut">##</span>
            </button>
            <button className="doc-ctx-item" onClick={() => { setInsertSubMenuPos(null); applyEditorSnippet('> ', '', '引用说明内容', true); }}>
              <span className="doc-ctx-item-left"><Quote size={13} /> 插入引用块</span>
              <span className="doc-ctx-shortcut">&gt;</span>
            </button>
            <button
              className="doc-ctx-item"
              onClick={() => { setInsertSubMenuPos(null); applyEditorSnippet('\n```circuit\ntitle: 电路图\n', '\n```\n', 'terminal (60,70)\nrbox (64,70) -> (240,70) : R\nterminal (244,70)'); }}
            >
              <span className="doc-ctx-item-left"><PenTool size={13} /> 插入科学绘图块</span>
              <span className="doc-ctx-shortcut">```</span>
            </button>
            <button className="doc-ctx-item" onClick={() => { setInsertSubMenuPos(null); applyEditorSnippet('\n```\n', '\n```\n', '// 代码片段'); }}>
              <span className="doc-ctx-item-left"><Code size={13} /> 插入代码块</span>
              <span className="doc-ctx-shortcut">```</span>
            </button>
          </div>
        )}
        </>
      )}
    </div>
  );
};
