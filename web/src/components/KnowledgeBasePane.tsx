import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  AtSign,
  Bold,
  BookOpen,
  BookPlus,
  BookType,
  Calculator,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clipboard,
  ClipboardCheck,
  Clock,
  Cloud,
  CloudUpload,
  Code,
  Columns,
  Columns3,
  Copy,
  Edit,
  Edit3,
  Eye,
  FileDown,
  FilePlus,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  FileText,
  GripVertical,
  HardDrive,
  HardDriveDownload,
  Heading2,
  History,
  Italic,
  Languages,
  Laptop,
  ListTree,
  Loader2,
  Lock,
  MoreVertical,
  PenLine,
  PenTool,
  Quote,
  Redo2,
  RefreshCw,
  Rows3,
  Save,
  Scissors,
  ScrollText,
  Search,
  Share2,
  ShieldOff,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { api, DEFAULT_ARCHIVE_POLICY, loadReadingPrefs, loadUserLinguisticsPrefs, resolveArtifactUrl, saveTextToDevice } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { formatCooldownRemaining } from '../services/localLock';
import { ArchivePolicy, Book, CloudUser, Collection, DiagramEditTarget, DocSummary, Document, DocVersion, LinguisticsDisplayMode, ShareItem } from '../types';
import { CustomSelect } from './CustomSelect';
import { ReadingInfoTarget } from './ReadingInfoModal';
import {
  countReadableWords,
  estimateReadingMinutes,
  flushPendingReadingProgress,
  formatImmersiveStatusText,
  getReadingRecord,
  READING_INSIGHTS_CHANGED_EVENT,
  recordReadingActivity,
} from '../utils/readingStore';
import { dispatchOpenFilePreview } from './FilePreviewModal';
import { isDesktopCustomPickerAvailable, pickDesktopPreviewFile } from '../utils/desktopFilePicker';
import { claimContextMenu, registerContextMenu } from '../utils/contextMenuBus';
import { UIVisibilityConfig } from '../utils/uiVisibility';
import { useI18n } from '../i18n';
import { taskStatus } from '../utils/taskStatus';
import { browserLocalStore } from '../services/localStore';
import {
  deriveUnifiedDocMeta,
  groupAndOrderBookDocs,
  hasFDocSuffix,
  hasHandwritingDocSuffix,
  hasLegacyResumeDocSuffix,
  hasPlanDocSuffix,
  hasQuotesDocSuffix,
  hasResumeDocSuffix,
  hasSheetDocSuffix,
  isCustomImageCover,
  isDocEffectivelyArchived,
  nextUntitledDocTitle,
  sortDocsList,
} from '../utils/bookUtils';
import { parsePlanDocument } from '../utils/plannerModel';
import { HandwritingDocEditor, HandwritingDocEditorHandle } from './HandwritingDocEditor';
import { QuotesPlayerView } from './QuotesPlayerView';
import { SheetDocEditor } from './SheetDocEditor';
import { parseQuotesDoc } from '../utils/quotesDocModel';
import { sheetDocToMarkdownPreview } from '../utils/sheetDocModel';
import { findLinkedPublishedShare, hasRemoteShareUpdate } from '../utils/shareSync';
import { BookCoverPicker, BookCoverThumb } from './BookCoverPicker';
import { useDialog } from './DialogContext';
import { ActiveLinguisticsBubble, LinguisticsBubblePanel } from './LinguisticsOverlay';
import { buildBilingualTranslationMarkdown, generatePhoneticAnnotation } from '../utils/linguistics';
import { ttsPlayer } from '../utils/ttsPlayer';
import { MarkdownLatexView } from './MarkdownLatexView';
import { extractDocLanguage, isDocVerticalMongolian, setDocLanguageDirective } from '../i18n/mn_mong';
import { ResumeRenderer } from './ResumeRenderer';
import { VisualMarkdownEditor, VisualMarkdownEditorHandle } from './VisualMarkdownEditor';
import {
  inlineResumeImagesForDesktopPDF,
  isResumeMarkdownDoc,
  parseResumeDSL,
  renderResumeStandaloneHTML,
  validateStrictResumeDoc,
} from '../utils/resumeModel';
import {
  clearDocDraft,
  DocDraftRecord,
  DRAFTS_UPDATED_EVENT,
  EditorViewMode,
  getDocDraft,
  getDocScroll,
  listDraftFlags,
  loadCollapsedGroupsMap,
  loadEditorViewMode,
  loadExpandedBooksMap,
  makeDocMemoryKey,
  loadArchivedDrawerOpen,
  saveArchivedDrawerOpen,
  saveCollapsedGroupsMap,
  saveDocDraft,
  saveDocScroll,
  saveEditorViewMode,
  saveExpandedBooksMap,
} from '../utils/kbPersistence';

export { groupAndOrderBookDocs, sortDocsList } from '../utils/bookUtils';

export function downloadMarkdownFile(title: string, docPath: string, content: string): string {
  const pathBase = (docPath || '').replace(/\\/g, '/').split('/').pop() || '';
  const rawName = (pathBase || title || '未命名笔记').trim();
  const safeBase = rawName.replace(/[<>:"/\\|?*]+/g, '_');
  const filename = /\.(md|markdown)$/i.test(safeBase) ? safeBase : `${safeBase}.md`;
  void saveTextToDevice(content || '', filename, 'text/markdown;charset=utf-8');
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
  const { tx } = useI18n();
  const first = files[0];
  const mergedPreview = files.map((f) => f.content).join('\n\n').slice(0, 260);
  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={17} color="var(--accent)" />
            <h3 style={{ margin: 0, fontSize: 15 }}>{tx('导入 Markdown 文档', 'Import Markdown Document')}</h3>
          </div>
          <button className="btn btn-icon" disabled={busy} onClick={onClose} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}>
            <X size={16} />
          </button>
        </div>

        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10 }}>
          {files.length === 1 ? (
            <>
              {tx('已识别文件：', 'Detected file: ')}
              <strong style={{ color: 'var(--text-primary)' }}>{first.name}</strong>
              {tx('（{{count}} 字符）', ' ({{count}} chars)', { count: first.content.length })}
            </>
          ) : (
            <>
              {tx('已识别 {{count}} 个 Markdown 文件：{{names}}', 'Detected {{count}} Markdown files: {{names}}', {
                count: files.length,
                names: files.map((f) => f.name).join(', '),
              })}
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
          {mergedPreview || tx('（空文档）', '(Empty document)')}
          {files.map((f) => f.content).join('\n\n').length > 260 ? '…' : ''}
        </pre>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            className="btn"
            style={{ justifyContent: 'flex-start', padding: '10px 12px', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
            disabled={!hasActiveDoc || busy}
            onClick={() => onChoose('append')}
          >
            <span style={{ fontWeight: 600, fontSize: 13 }}>{tx('补充到当前文档末尾', 'Append to current document')}</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
              {hasActiveDoc
                ? tx('追加到《{{title}}》正文末尾', 'Append to the end of "{{title}}"', { title: activeDocTitle || tx('当前文档', 'Current document') })
                : tx('当前未打开任何文档，不可用', 'Unavailable: no open document')}
            </span>
          </button>

          <button
            className="btn"
            style={{ justifyContent: 'flex-start', padding: '10px 12px', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
            disabled={!hasActiveDoc || busy}
            onClick={() => onChoose('replace')}
          >
            <span style={{ fontWeight: 600, fontSize: 13 }}>{tx('替换当前文档的内容', 'Replace current document')}</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
              {hasActiveDoc
                ? tx('覆盖《{{title}}》的正文内容', 'Overwrite the body of "{{title}}"', { title: activeDocTitle || tx('当前文档', 'Current document') })
                : tx('当前未打开任何文档，不可用', 'Unavailable: no open document')}
            </span>
          </button>

          <button
            className="btn btn-primary"
            style={{ justifyContent: 'flex-start', padding: '10px 12px', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
            disabled={busy}
            onClick={() => onChoose('new')}
          >
            <span style={{ fontWeight: 600, fontSize: 13 }}>{tx('保存为新建文档', 'Save as new document')}</span>
            <span style={{ fontSize: 11.5, opacity: 0.9 }}>
              {webCloudOnly
                ? cloudUser
                  ? tx('保存至你的云端知识库并打开编辑', 'Save to your Cloud Library and open')
                  : tx('需要先登录 Holos 账号才可保存至云端', 'Sign in with Holos first to save to Cloud')
                : cloudUser
                  ? tx('保存至云端知识库并打开编辑', 'Save to Cloud Library and open')
                  : tx('保存为本地新建文档并打开编辑', 'Save as a new local document and open')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface BookModalProps {
  entityKind?: 'book' | 'collection';
  book?: Book | Collection | null;
  cloudUser?: CloudUser | null;
  defaultStorage?: 'local' | 'cloud';
  webCloudOnly?: boolean;
  onRequireAuth?: () => void;
  onClose: () => void;
  onSave: (payload: { title: string; author: string; cover: string; description: string; storage: 'local' | 'cloud' }) => Promise<void>;
  onDelete?: (deleteDocs: boolean) => Promise<void>;
}

const BookModal: React.FC<BookModalProps> = ({
  entityKind = 'book',
  book,
  cloudUser,
  defaultStorage = 'local',
  webCloudOnly,
  onRequireAuth,
  onClose,
  onSave,
  onDelete,
}) => {
  const isCol = entityKind === 'collection';
  const dialog = useDialog();
  const { tx } = useI18n();
  const [title, setTitle] = useState(book?.title || '');
  const [author, setAuthor] = useState(book?.author || 'Logos');
  const [cover, setCover] = useState(isCustomImageCover(book?.cover) ? book!.cover! : '');
  const [description, setDescription] = useState(book?.description || '');
  const [storage, setStorage] = useState<'local' | 'cloud'>(webCloudOnly ? 'cloud' : book?.storage || defaultStorage);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if ((webCloudOnly || (!book && storage === 'cloud')) && !cloudUser) {
      dialog.toast(tx('网页端游客无法保存，请先登录 Holos 账号', 'Web guests cannot save. Please sign in with Holos first.'), 'warn');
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
      title: isCol ? tx('删除合集', 'Delete Collection') : tx('删除书籍', 'Delete Book'),
      message: isCol
        ? tx('删除合集《{{title}}》时，如何处理其中的书籍与文档？', 'How should books and documents inside "{{title}}" be handled?', { title: book.title })
        : tx('删除《{{title}}》时，如何处理书籍内的文档？', 'How should documents inside "{{title}}" be handled?', { title: book.title }),
      options: [
        {
          label: isCol ? tx('仅删除合集，保留内部书籍与文档（移至根目录）', 'Delete collection only and move contents to root') : tx('仅删除书籍，保留内部文档', 'Delete book only and keep documents'),
          value: 'keep',
        },
        {
          label: isCol ? tx('递归删除合集及所有内部书籍与文档', 'Delete collection and all its books/docs') : tx('递归删除书籍及所有内部文档', 'Delete book and all its documents'),
          value: 'recursive',
          variant: 'danger',
        },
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
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>
            {book
              ? isCol
                ? tx('合集属性', 'Collection Properties')
                : tx('书籍属性', 'Book Properties')
              : isCol
                ? tx('新建合集', 'New Collection')
                : tx('新建书籍', 'New Book')}
          </h3>
          <button className="btn btn-icon" onClick={onClose} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          {!book && !webCloudOnly && (
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('存储位置', 'Storage')}</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${storage === 'local' ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setStorage('local')}
                >
                  <HardDrive size={13} /> {tx('本地', 'Local')}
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
                  <Cloud size={13} /> {tx('云端', 'Cloud')} {cloudUser ? `(${cloudUser.username || cloudUser.email})` : ''}
                </button>
              </div>
            </div>
          )}
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{isCol ? tx('合集名称', 'Collection Name') : tx('书名', 'Title')}</label>
            <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isCol ? tx('合集名称', 'Collection name') : tx('书籍名称', 'Book title')} />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('作者', 'Author')}</label>
            <input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder={tx('作者名称', 'Author name')} />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('封面', 'Cover')}</label>
            <BookCoverPicker cover={cover} title={title || (isCol ? tx('合集', 'Collection') : tx('书籍', 'Book'))} onChange={setCover} />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('简介', 'Description')}</label>
            <textarea className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={isCol ? tx('合集简介', 'Collection description') : tx('书籍简介', 'Book description')} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            {book && onDelete ? (
              <button type="button" className="btn btn-sm btn-danger" onClick={askDeleteBook}>
                <Trash2 size={13} /> {isCol ? tx('删除合集', 'Delete Collection') : tx('删除书籍', 'Delete Book')}
              </button>
            ) : (
              <span />
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Save size={14} /> {busy ? tx('保存中...', 'Saving...') : tx('保存', 'Save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface SidebarProps {
  collections?: Collection[];
  books: Book[];
  docs: DocSummary[];
  activeId: string;
  searchQuery: string;
  cloudUser: CloudUser | null;
  canRevealLocal: boolean;
  webCloudOnly?: boolean;
  myShares?: ShareItem[];
  shareItemsById?: Map<string, ShareItem>;
  syncingCollectionId?: string;
  syncingBookId?: string;
  archivePolicy?: ArchivePolicy;
  onRequireAuth: () => void;
  onSearchChange: (q: string) => void;
  onSelectDoc: (id: string, storage?: 'local' | 'cloud') => void;
  onNewDoc: (bookId?: string, storage?: 'local' | 'cloud', groupName?: string, docKind?: 'markdown' | 'fdoc' | 'resume' | 'sheet' | 'quotes' | 'plan' | 'handwriting', collectionId?: string) => void;
  onCreateCollection?: (p: { title: string; author: string; cover: string; description: string; storage: 'local' | 'cloud' }) => Promise<void>;
  onUpdateCollection?: (id: string, p: { title: string; author: string; cover: string; description: string }, storage?: 'local' | 'cloud') => Promise<void>;
  onDeleteCollection?: (id: string, deleteContents: boolean, storage?: 'local' | 'cloud') => Promise<void>;
  onArchiveCollection?: (id: string, archived: boolean, storage?: 'local' | 'cloud') => Promise<void>;
  onMoveBookToCollection?: (bookId: string, collectionId: string, storage?: 'local' | 'cloud') => Promise<void>;
  onBatchMoveDocsToCollection?: (docs: DocSummary[], collectionId: string) => Promise<void>;
  onManageCollectionPassword?: (col: Collection, mode: 'unlock' | 'set' | 'remove' | 'relock') => void;
  onShareCollection?: (col: Collection) => void;
  onPullCollectionShareUpdate?: (col: Collection) => Promise<void>;
  onPushCollectionShareUpdate?: (col: Collection, linkedShare: ShareItem) => Promise<void>;
  onCreateBook: (p: { collection_id?: string; title: string; author: string; cover: string; description: string; storage: 'local' | 'cloud' }) => Promise<void>;
  onUpdateBook: (id: string, p: { title: string; author: string; cover: string; description: string }, storage?: 'local' | 'cloud') => Promise<void>;
  onDeleteBook: (id: string, deleteDocs: boolean, storage?: 'local' | 'cloud') => Promise<void>;
  onReorderBookDocs: (bookId: string, docIds: string[], sortMode: 'manual' | 'name' | 'date', storage?: 'local' | 'cloud') => Promise<void>;
  onRenameBookGroup: (bookId: string, oldGroup: string, newGroup: string, storage?: 'local' | 'cloud') => Promise<void>;
  onExportBookPDF: (book: Book, orderedDocs: DocSummary[]) => Promise<void>;
  onShareBook?: (book: Book, orderedDocs: DocSummary[]) => void;
  onPullBookShareUpdate?: (book: Book) => Promise<void>;
  onPushBookShareUpdate?: (book: Book, orderedDocs: DocSummary[], share: ShareItem) => Promise<void>;
  onRevealBook: (book: Book) => void;
  onDeleteDoc?: (id: string, storage?: 'local' | 'cloud') => Promise<void>;
  onArchiveDoc?: (id: string, archived: boolean, storage?: 'local' | 'cloud') => Promise<void>;
  onBatchMoveDocs?: (docs: DocSummary[], targetBookId: string | undefined, targetGroupName: string | undefined) => Promise<void>;
  onBatchRenameDocs?: (items: { doc: DocSummary; title: string }[]) => Promise<void>;
  onBatchDeleteDocs?: (docs: DocSummary[]) => Promise<void>;
  onBatchArchiveDocs?: (docs: DocSummary[], archived: boolean) => Promise<void>;
  onArchiveBook?: (id: string, archived: boolean, storage?: 'local' | 'cloud') => Promise<void>;
  onBatchRenameBooks?: (items: { book: Book; title: string }[]) => Promise<void>;
  onBatchDeleteBooks?: (books: Book[], deleteDocs: boolean) => Promise<void>;
  onBatchArchiveBooks?: (books: Book[], archived: boolean) => Promise<void>;
  onShareDoc?: (doc: DocSummary) => void;
  onPullDocShareUpdate?: (doc: DocSummary) => Promise<void>;
  onPushDocShareUpdate?: (doc: DocSummary, linkedShare: ShareItem) => Promise<void>;
  onRevealDoc?: (doc: DocSummary) => void;
  onManageBookPassword?: (book: Book, mode: 'unlock' | 'set' | 'remove' | 'relock') => void;
  onManageDocPassword?: (doc: DocSummary, mode: 'unlock' | 'set' | 'remove' | 'relock') => void;
  onOpenReadingInfo?: (target: ReadingInfoTarget) => void;
  uiVis?: UIVisibilityConfig;
  onRefreshKB?: () => void;
}

export const KnowledgeSidebar: React.FC<SidebarProps> = ({
  collections = [],
  books,
  docs,
  activeId,
  searchQuery,
  cloudUser,
  canRevealLocal,
  webCloudOnly,
  myShares = [],
  shareItemsById,
  syncingCollectionId,
  syncingBookId,
  archivePolicy = DEFAULT_ARCHIVE_POLICY,
  onRequireAuth,
  onSearchChange,
  onSelectDoc,
  onNewDoc,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
  onArchiveCollection,
  onMoveBookToCollection,
  onBatchMoveDocsToCollection,
  onManageCollectionPassword,
  onShareCollection,
  onPullCollectionShareUpdate,
  onPushCollectionShareUpdate,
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
  onDeleteDoc,
  onArchiveDoc,
  onBatchMoveDocs,
  onBatchRenameDocs,
  onBatchDeleteDocs,
  onBatchArchiveDocs,
  onArchiveBook,
  onBatchRenameBooks,
  onBatchDeleteBooks,
  onBatchArchiveBooks,
  onShareDoc,
  onPullDocShareUpdate,
  onPushDocShareUpdate,
  onRevealDoc,
  onManageBookPassword,
  onManageDocPassword,
  onOpenReadingInfo,
  uiVis,
  onRefreshKB,
}) => {
  const dialog = useDialog();
  const accountKey = cloudUser?.id || 'guest';
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => loadExpandedBooksMap());
  const [groupCollapsed, setGroupCollapsed] = useState<Record<string, boolean>>(() => loadCollapsedGroupsMap());
  const [archivedOpen, setArchivedOpen] = useState<boolean>(() => loadArchivedDrawerOpen());
  const [draftFlags, setDraftFlags] = useState<Record<string, boolean>>(() => listDraftFlags());
  const [scope, setScope] = useState<'all' | 'local' | 'cloud'>(webCloudOnly ? 'cloud' : 'all');
  const [showNewCollection, setShowNewCollection] = useState(false);
  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [collectionCtxMenu, setCollectionCtxMenu] = useState<{ x: number; y: number; col: Collection } | null>(null);
  const [newBookCollectionId, setNewBookCollectionId] = useState<string>('');
  const [moveBookTarget, setMoveBookTarget] = useState<{ book: Book; collectionId: string } | null>(null);
  const [moveCollectionChoice, setMoveCollectionChoice] = useState<string>('');
  const [showNewBook, setShowNewBook] = useState(false);
  const [newDocMenuOpen, setNewDocMenuOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [dragDoc, setDragDoc] = useState<{ bookId: string; docId: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<string>('');
  const [exportingBookId, setExportingBookId] = useState<string>('');
  const [bookCtxMenu, setBookCtxMenu] = useState<{ x: number; y: number; book: Book; orderedAll: DocSummary[] } | null>(null);
  const [groupCtxMenu, setGroupCtxMenu] = useState<{ x: number; y: number; book: Book; groupName: string } | null>(null);
  const [docCtxMenu, setDocCtxMenu] = useState<{ x: number; y: number; doc: DocSummary } | null>(null);
  const [kbBlankCtxMenu, setKbBlankCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [kbBlankSubOpen, setKbBlankSubOpen] = useState(false);
  const blankCtxTimerRef = useRef<number | null>(null);
  const [sortingBookId, setSortingBookId] = useState<string>('');
  const [sortDragDocId, setSortDragDocId] = useState<string>('');
  const [sortOverDocId, setSortOverDocId] = useState<string>('');
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedBookKeys, setSelectedBookKeys] = useState<Record<string, boolean>>({});
  const [selectedDocKeys, setSelectedDocKeys] = useState<Record<string, boolean>>({});
  const [moveTargetDocs, setMoveTargetDocs] = useState<DocSummary[] | null>(null);
  const [moveBookChoice, setMoveBookChoice] = useState<string>('__KEEP__');
  const [moveGroupName, setMoveGroupName] = useState<string>('');
  const [batchRenameOpen, setBatchRenameOpen] = useState(false);
  const [renameFind, setRenameFind] = useState('');
  const [renameReplace, setRenameReplace] = useState('');
  const [renamePrefix, setRenamePrefix] = useState('');
  const [renameSuffix, setRenameSuffix] = useState('');
  const [renameBookDrafts, setRenameBookDrafts] = useState<Record<string, string>>({});
  const [renameDocDrafts, setRenameDocDrafts] = useState<Record<string, string>>({});
  const [batchBusy, setBatchBusy] = useState(false);
  const { tx } = useI18n();
  const docListRef = useRef<HTMLDivElement>(null);
  const localPreviewInputRef = useRef<HTMLInputElement>(null);
  const previewBusyRef = useRef(false);
  const bookCtxTimerRef = useRef<number | null>(null);
  const docCtxTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const close = () => {
      setCollectionCtxMenu(null);
      setBookCtxMenu(null);
      setGroupCtxMenu(null);
      setDocCtxMenu(null);
      setKbBlankCtxMenu(null);
    };
    const unregister = registerContextMenu('kb_sidebar_ctx', close);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      unregister();
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    setExpanded(loadExpandedBooksMap());
    setGroupCollapsed(loadCollapsedGroupsMap());
    setArchivedOpen(loadArchivedDrawerOpen());
    setDraftFlags(listDraftFlags());
  }, [accountKey]);

  useEffect(() => {
    const syncDrafts = () => setDraftFlags(listDraftFlags());
    window.addEventListener(DRAFTS_UPDATED_EVENT, syncDrafts);
    return () => window.removeEventListener(DRAFTS_UPDATED_EVENT, syncDrafts);
  }, []);

  const isExpanded = (bookId: string) => expanded[bookId] !== false;
  const toggleBook = (bookId: string) => {
    setExpanded((p) => {
      const next = { ...p, [bookId]: !isExpanded(bookId) };
      saveExpandedBooksMap(next);
      return next;
    });
  };

  const effectiveScope = IS_PORTABLE_EDITION ? 'local' : scope;
  const searching = !!searchQuery.trim();
  const baseCollections = webCloudOnly ? collections : collections.filter((c) => effectiveScope === 'all' || (c.storage || 'local') === effectiveScope);
  const baseBooks = webCloudOnly ? books : books.filter((b) => effectiveScope === 'all' || (b.storage || 'local') === effectiveScope);
  const baseDocs = webCloudOnly ? docs : docs.filter((d) => effectiveScope === 'all' || (d.storage || 'local') === effectiveScope);
  const filteredCollections = searching && !archivePolicy.allow_search ? baseCollections.filter((c) => !c.archived) : baseCollections;
  const filteredBooks = searching && !archivePolicy.allow_search ? baseBooks.filter((b) => !b.archived) : baseBooks;
  const filteredDocs = searching && !archivePolicy.allow_search ? baseDocs.filter((d) => !isDocEffectivelyArchived(d, books, collections)) : baseDocs;

  const itemKey = (storage: string | undefined, id: string) => `${storage || 'local'}:${id}`;
  const selectedBooks = books.filter((b) => selectedBookKeys[itemKey(b.storage, b.id)]);
  const selectedDocs = docs.filter((d) => selectedDocKeys[itemKey(d.storage, d.id)]);
  const selectedCount = selectedBooks.length + selectedDocs.length;
  const allSelectedArchived =
    selectedCount > 0 &&
    selectedBooks.every((b) => !!b.archived) &&
    selectedDocs.every((d) => !!d.archived);

  const toggleBookSelection = (b: Book) => {
    const k = itemKey(b.storage, b.id);
    setSelectedBookKeys((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const toggleDocSelection = (d: DocSummary) => {
    const k = itemKey(d.storage, d.id);
    setSelectedDocKeys((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const clearSelection = () => {
    setSelectedBookKeys({});
    setSelectedDocKeys({});
  };

  const selectAllVisible = () => {
    const nextB: Record<string, boolean> = {};
    const nextD: Record<string, boolean> = {};
    for (const b of filteredBooks) nextB[itemKey(b.storage, b.id)] = true;
    for (const d of filteredDocs) nextD[itemKey(d.storage, d.id)] = true;
    setSelectedBookKeys(nextB);
    setSelectedDocKeys(nextD);
  };

  const openMoveDocsModal = (targets: DocSummary[]) => {
    if (targets.length === 0) return;
    setMoveTargetDocs(targets);
    if (targets.length === 1) {
      setMoveBookChoice(targets[0].book_id || '');
      setMoveGroupName(targets[0].group_name || '');
    } else {
      const sameBook = targets.every((d) => (d.book_id || '') === (targets[0].book_id || ''));
      setMoveBookChoice(sameBook ? (targets[0].book_id || '') : '__KEEP__');
      setMoveGroupName('');
    }
  };

  const openRenameSelectionModal = (targetsDocs: DocSummary[], targetsBooks: Book[]) => {
    setRenameFind('');
    setRenameReplace('');
    setRenamePrefix('');
    setRenameSuffix('');
    const dDrafts: Record<string, string> = {};
    for (const d of targetsDocs) dDrafts[itemKey(d.storage, d.id)] = d.title;
    const bDrafts: Record<string, string> = {};
    for (const b of targetsBooks) bDrafts[itemKey(b.storage, b.id)] = b.title;
    setRenameDocDrafts(dDrafts);
    setRenameBookDrafts(bDrafts);
    setBatchRenameOpen(true);
  };

  const applyPatternToRenameDrafts = () => {
    const applyStr = (src: string) => {
      let s = src;
      if (renameFind) s = s.split(renameFind).join(renameReplace);
      return `${renamePrefix}${s}${renameSuffix}`;
    };
    setRenameDocDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const d of selectedDocs) {
        const k = itemKey(d.storage, d.id);
        next[k] = applyStr(prev[k] ?? d.title);
      }
      return next;
    });
    setRenameBookDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const b of selectedBooks) {
        const k = itemKey(b.storage, b.id);
        next[k] = applyStr(prev[k] ?? b.title);
      }
      return next;
    });
  };

  const handleBatchDeleteSelection = async () => {
    if (selectedCount === 0 || batchBusy) return;
    if (selectedBooks.length > 0 && onBatchDeleteBooks) {
      const picked = await dialog.choice({
        title: tx('批量删除所选项目', 'Batch Delete Selected Items'),
        message: tx('已选择 {{books}} 本书籍、{{docs}} 篇文档。删除书籍时如何处理书籍内的文档？', 'Selected {{books}} book(s) and {{docs}} document(s). Keep inner documents or delete recursively?', { books: selectedBooks.length, docs: selectedDocs.length }),
        options: [
          { label: tx('仅删除书籍并删除单独选中的文档（保留书内其他文档）', 'Delete books and selected docs only (keep other docs)'), value: 'keep' },
          { label: tx('删除所选书籍及其全部内部文档', 'Delete selected books and all inner docs'), value: 'recursive', variant: 'danger' },
        ],
      });
      if (!picked) return;
      setBatchBusy(true);
      try {
        await onBatchDeleteBooks(selectedBooks, picked === 'recursive');
        const selBookIds = new Set(selectedBooks.map((b) => itemKey(b.storage, b.id)));
        const remainingDocs =
          picked === 'recursive'
            ? selectedDocs.filter((d) => !d.book_id || !selBookIds.has(itemKey(d.storage, d.book_id)))
            : selectedDocs;
        if (remainingDocs.length > 0 && onBatchDeleteDocs) {
          await onBatchDeleteDocs(remainingDocs);
        }
        clearSelection();
      } finally {
        setBatchBusy(false);
      }
      return;
    }
    if (selectedDocs.length > 0 && onBatchDeleteDocs) {
      const ok = await dialog.confirm({
        title: tx('批量删除文档', 'Batch Delete Documents'),
        message: tx('确认永久删除所选的 {{count}} 篇文档？此操作不可恢复。', 'Permanently delete {{count}} selected document(s)? This cannot be undone.', { count: selectedDocs.length }),
        confirmText: tx('确认删除', 'Delete'),
        danger: true,
      });
      if (!ok) return;
      setBatchBusy(true);
      try {
        await onBatchDeleteDocs(selectedDocs);
        clearSelection();
      } finally {
        setBatchBusy(false);
      }
    }
  };

  const handleBatchArchiveSelection = async () => {
    if (selectedCount === 0 || batchBusy) return;
    const nextArchived = !allSelectedArchived;
    setBatchBusy(true);
    try {
      if (selectedBooks.length > 0 && onBatchArchiveBooks) {
        await onBatchArchiveBooks(selectedBooks, nextArchived);
      }
      if (selectedDocs.length > 0 && onBatchArchiveDocs) {
        await onBatchArchiveDocs(selectedDocs, nextArchived);
      }
      clearSelection();
    } finally {
      setBatchBusy(false);
    }
  };

  const allColsByKey = new Map<string, Collection>();
  for (const c of filteredCollections) {
    allColsByKey.set(itemKey(c.storage, c.id), c);
  }
  const activeCollections = filteredCollections.filter((c) => !c.archived);
  const archivedCollections = filteredCollections.filter((c) => !!c.archived);

  const allBooksByKey = new Map<string, Book>();
  for (const b of filteredBooks) {
    allBooksByKey.set(itemKey(b.storage, b.id), b);
  }
  const booksByCollection = new Map<string, Book[]>();
  const activeBooks: Book[] = [];
  const archivedBooks: Book[] = [];
  for (const b of filteredBooks) {
    if (b.archived) {
      archivedBooks.push(b);
      continue;
    }
    const parentCol = b.collection_id ? allColsByKey.get(itemKey(b.storage, b.collection_id)) : undefined;
    if (parentCol && !parentCol.archived) {
      const ck = itemKey(parentCol.storage, parentCol.id);
      const arr = booksByCollection.get(ck) || [];
      arr.push(b);
      booksByCollection.set(ck, arr);
    } else if (!parentCol) {
      activeBooks.push(b);
    }
  }

  const docsByBook = new Map<string, DocSummary[]>();
  const docsByCollection = new Map<string, DocSummary[]>();
  const standaloneDocs: DocSummary[] = [];
  const archivedLooseDocs: DocSummary[] = [];
  for (const d of filteredDocs) {
    const parentBook = d.book_id ? allBooksByKey.get(itemKey(d.storage, d.book_id)) : undefined;
    if (parentBook) {
      if (parentBook.archived) {
        const arr = docsByBook.get(parentBook.id) || [];
        arr.push(d);
        docsByBook.set(parentBook.id, arr);
      } else if (d.archived) {
        archivedLooseDocs.push(d);
      } else {
        const arr = docsByBook.get(parentBook.id) || [];
        arr.push(d);
        docsByBook.set(parentBook.id, arr);
      }
    } else if (d.archived) {
      archivedLooseDocs.push(d);
    } else {
      const parentCol = d.collection_id ? allColsByKey.get(itemKey(d.storage, d.collection_id)) : undefined;
      if (parentCol) {
        if (!parentCol.archived) {
          const ck = itemKey(parentCol.storage, parentCol.id);
          const arr = docsByCollection.get(ck) || [];
          arr.push(d);
          docsByCollection.set(ck, arr);
        }
      } else {
        standaloneDocs.push(d);
      }
    }
  }
  const archivedTotalCount = archivedCollections.length + archivedBooks.length + archivedLooseDocs.length;

  const commitReorderMove = async (book: Book, orderedAll: DocSummary[], fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return;
    const ids = orderedAll.map((d) => d.id);
    const fromIdx = ids.indexOf(fromId);
    const toIdx = ids.indexOf(toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    await onReorderBookDocs(book.id, ids, 'manual', book.storage || 'local');
  };

  const handleDropReorder = async (book: Book, orderedAll: DocSummary[], targetDocId: string) => {
    setDragOverId('');
    if (!dragDoc || dragDoc.bookId !== book.id || dragDoc.docId === targetDocId) {
      setDragDoc(null);
      return;
    }
    const fromId = dragDoc.docId;
    setDragDoc(null);
    await commitReorderMove(book, orderedAll, fromId, targetDocId);
  };

  const startSortPointerDrag = (
    e: React.PointerEvent,
    book: Book,
    orderedAll: DocSummary[],
    docId: string,
  ) => {
    if (e.pointerType === 'mouse') return; // Mouse uses native HTML5 draggable cleanly
    e.preventDefault();
    e.stopPropagation();
    setSortDragDocId(docId);
    setSortOverDocId(docId);
    let latestTarget = docId;

    const onMove = (mv: PointerEvent) => {
      const el = document.elementFromPoint(mv.clientX, mv.clientY)?.closest('[data-sort-doc-id]') as HTMLElement | null;
      const hoverId = el?.dataset?.sortDocId;
      if (hoverId) {
        latestTarget = hoverId;
        setSortOverDocId(hoverId);
      }
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onCancel);
      setSortDragDocId('');
      setSortOverDocId('');
    };
    const onEnd = () => {
      const target = latestTarget;
      cleanup();
      if (target && target !== docId) {
        void commitReorderMove(book, orderedAll, docId, target);
      }
    };
    const onCancel = () => cleanup();

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onCancel);
  };

  const handleCreateGroupInBook = async (b: Book) => {
    const g = await dialog.prompt({
      title: tx('新建文档分组', 'New Group'),
      placeholder: tx('输入分组名称，如：第一章 绪论', 'Enter group name, e.g., Chapter 1'),
      confirmText: tx('新建分组并创建文档', 'Create Group & Doc'),
    });
    if (g && g.trim()) {
      onNewDoc(b.id, b.storage || 'local', g.trim());
    }
  };

  const handleRenameGroup = async (b: Book, oldName: string) => {
    const next = await dialog.prompt({
      title: tx('重命名分组', 'Rename Group'),
      defaultValue: oldName,
      placeholder: tx('留空则取消分组归为散篇章节', 'Leave empty to ungroup chapters'),
    });
    if (next === null) return;
    await onRenameBookGroup(b.id, oldName, next.trim(), b.storage || 'local');
  };

  const renderCover = (book: { cover?: string; title: string }) =>
    isCustomImageCover(book.cover) ? <BookCoverThumb cover={book.cover!} title={book.title} /> : null;

  const renderDocBtn = (
    d: DocSummary,
    bookCtx?: { book: Book; orderedAll: DocSummary[] },
    archivedOpts?: { showRestore?: boolean; parentBookTitle?: string },
  ) => {
    const dStorage = d.storage || 'local';
    const dKey = itemKey(dStorage, d.id);
    const isChecked = !!selectedDocKeys[dKey];
    const openDocMenuAt = (cx: number, cy: number) => {
      const menuW = 216;
      const menuH = 340;
      claimContextMenu('kb_sidebar_ctx');
      setBookCtxMenu(null);
      setGroupCtxMenu(null);
      setDocCtxMenu({
        x: Math.min(cx, Math.max(8, window.innerWidth - menuW - 8)),
        y: Math.min(cy, Math.max(8, window.innerHeight - menuH - 8)),
        doc: d,
      });
    };
    const dLocked = isDocEffectivelyArchived(d, books) && !archivePolicy.allow_read_edit;
    return (
      <div
        key={dKey}
        draggable={!!bookCtx && !multiSelect && !dLocked}
        onDragStart={(e) => {
          if (!bookCtx || multiSelect || dLocked) return;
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
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          openDocMenuAt(e.clientX, e.clientY);
        }}
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (!touch) return;
          const touchX = touch.clientX;
          const touchY = touch.clientY;
          if (docCtxTimerRef.current) window.clearTimeout(docCtxTimerRef.current);
          docCtxTimerRef.current = window.setTimeout(() => {
            openDocMenuAt(touchX, touchY);
          }, 520);
        }}
        onTouchEnd={() => {
          if (docCtxTimerRef.current) {
            window.clearTimeout(docCtxTimerRef.current);
            docCtxTimerRef.current = null;
          }
        }}
        onTouchMove={() => {
          if (docCtxTimerRef.current) {
            window.clearTimeout(docCtxTimerRef.current);
            docCtxTimerRef.current = null;
          }
        }}
        className={`doc-row-wrap ${dragOverId === d.id ? 'drag-over' : ''} ${isChecked ? 'kb-doc-row-selected' : ''}`}
      >
        <button
          className={`doc-item ${d.id === activeId && !isChecked ? 'active' : ''}`}
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              if (!multiSelect) setMultiSelect(true);
              toggleDocSelection(d);
              return;
            }
            if (multiSelect) {
              toggleDocSelection(d);
              return;
            }
            if (dLocked) {
              dialog.toast(tx('已归档文档禁止浏览或修改，请先点击「取消归档」恢复', 'Archived document cannot be viewed or edited. Unarchive it first.'), 'warn');
              return;
            }
            onSelectDoc(d.id, dStorage);
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
              {(multiSelect || isChecked) && (
                <span
                  className={`kb-select-check ${isChecked ? 'checked' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleDocSelection(d);
                  }}
                >
                  {isChecked && <Check size={11} strokeWidth={3} />}
                </span>
              )}
              <div className="doc-item-title">
                {d.title}
                {hasFDocSuffix(d.path) && (
                  <span className="badge badge-ok" style={{ fontSize: 9.5, padding: '0 4px', marginLeft: 5 }}>{tx('格式', 'FD')}</span>
                )}
                {hasLegacyResumeDocSuffix(d.path) && (
                  <span className="badge badge-ok" style={{ fontSize: 9.5, padding: '0 4px', marginLeft: 5 }}>{tx('简历', 'CV')}</span>
                )}
                {hasSheetDocSuffix(d.path) && (
                  <span className="badge" style={{ fontSize: 9.5, padding: '0 4px', marginLeft: 5 }}>{tx('表格', 'TBL')}</span>
                )}
                {hasQuotesDocSuffix(d.path) && (
                  <span className="badge" style={{ fontSize: 9.5, padding: '0 4px', marginLeft: 5 }}>{tx('语录', 'QT')}</span>
                )}
                {hasPlanDocSuffix(d.path) && (
                  <span className="badge" style={{ fontSize: 9.5, padding: '0 4px', marginLeft: 5 }}>{tx('计划', 'Plan')}</span>
                )}
                {hasHandwritingDocSuffix(d.path) && (
                  <span className="badge" style={{ fontSize: 9.5, padding: '0 4px', marginLeft: 5 }}>{tx('手写', 'LHW')}</span>
                )}
                {draftFlags[dKey] && <span className="doc-draft-dot" title={tx('存在未保存内容', 'Unsaved changes')} />}
              </div>
            </div>
            {archivedOpts?.showRestore && onArchiveDoc ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                {archivedOpts.parentBookTitle && (
                  <span className="doc-archived-tag" title={tx('所属书籍：{{title}}', 'Book: {{title}}', { title: archivedOpts.parentBookTitle })}>
                    {archivedOpts.parentBookTitle}
                  </span>
                )}
                <span
                  role="button"
                  tabIndex={0}
                  className="kb-inline-restore-btn"
                  title={tx('取消归档', 'Unarchive')}
                  aria-label={tx('取消归档', 'Unarchive')}
                  onClick={(e) => {
                    e.stopPropagation();
                    void onArchiveDoc(d.id, false, dStorage);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      void onArchiveDoc(d.id, false, dStorage);
                    }
                  }}
                >
                  <ArchiveRestore size={12} />
                </span>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                {(d.has_password || d.book_has_password) && (
                  <span
                    className={`logos-lock-pill ${d.locked ? 'is-locked' : 'is-unlocked'}`}
                    title={
                      d.locked
                        ? tx('文档已设密码锁定', 'Document password locked')
                        : formatCooldownRemaining(d.unlocked_until) || tx('已解锁（1小时内免密）', 'Unlocked (1h cooldown)')
                    }
                  >
                    {d.locked ? <Lock size={10} /> : <Unlock size={10} />}
                  </span>
                )}
                {!webCloudOnly && !IS_PORTABLE_EDITION && (
                  <span style={{ fontSize: 10, color: d.storage === 'cloud' ? 'var(--accent)' : 'var(--text-faint)', display: 'inline-flex', alignItems: 'center' }}>
                    {d.storage === 'cloud' ? <Cloud size={11} /> : <Laptop size={11} />}
                  </span>
                )}
              </div>
            )}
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

  useEffect(() => {
    const input = localPreviewInputRef.current;
    if (!input) return;
    const onCancel = () => {
      input.value = '';
    };
    input.addEventListener('cancel', onCancel);
    return () => input.removeEventListener('cancel', onCancel);
  }, []);

  const handleOpenPreviewFiles = (files: FileList | null) => {
    try {
      const first = files?.[0];
      if (!first) return;
      dispatchOpenFilePreview({
        filename: first.name,
        file: first,
        mimeType: first.type,
        sizeBytes: first.size,
      });
    } catch {
    }
  };

  const handleTriggerLocalPreview = async () => {
    if (previewBusyRef.current) return;
    if (isDesktopCustomPickerAvailable()) {
      previewBusyRef.current = true;
      try {
        const res = await pickDesktopPreviewFile();
        if (res && !res.cancelled && res.url && res.filename) {
          dispatchOpenFilePreview({
            filename: String(res.filename),
            url: String(res.url),
            mimeType: typeof res.mimeType === 'string' ? res.mimeType : undefined,
            sizeBytes: typeof res.sizeBytes === 'number' ? res.sizeBytes : undefined,
          });
        }
      } catch {
      } finally {
        previewBusyRef.current = false;
      }
      return;
    }
    if (localPreviewInputRef.current) {
      localPreviewInputRef.current.value = '';
      localPreviewInputRef.current.click();
    }
  };

  return (
    <>
      <div className="pane-head">
        <div className="pane-title" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
          <BookOpen size={15} color="var(--accent)" />
          <span>{tx('知识库', 'Library')}</span>
        </div>
        {(!uiVis || uiVis.kb_top_menu) && (
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <button
            type="button"
            className={`btn btn-sm btn-icon ${multiSelect ? 'btn-primary' : ''}`}
            onClick={() => {
              if (multiSelect) {
                setMultiSelect(false);
                clearSelection();
              } else {
                setMultiSelect(true);
              }
            }}
            title={multiSelect ? tx('退出多选（点击完成）', 'Exit Multi-Select') : tx('开启/退出多选批量操作（也可按住 Ctrl 点击多选）', 'Toggle Multi-Select (or Ctrl+Click)')}
            aria-label={multiSelect ? tx('退出多选', 'Exit Multi-Select') : tx('开启/退出多选批量操作', 'Toggle Multi-Select')}
            aria-pressed={multiSelect}
          >
            <CheckSquare size={14} />
          </button>
          {onCreateCollection && (
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={() => {
                if (webCloudOnly && !cloudUser) {
                  dialog.toast(tx('网页端游客无法新建合集，请先登录 Holos 账号', 'Web guests cannot create collections. Please sign in with Holos.'), 'warn');
                  onRequireAuth();
                  return;
                }
                setShowNewCollection(true);
              }}
              title={tx('新建合集', 'New Collection')}
              aria-label={tx('新建合集', 'New Collection')}
            >
              <FolderPlus size={14} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-icon"
            onClick={() => {
              if (webCloudOnly && !cloudUser) {
                dialog.toast(tx('网页端游客无法新建书籍，请先登录 Holos 账号', 'Web guests cannot create books. Please sign in with Holos.'), 'warn');
                onRequireAuth();
                return;
              }
              setNewBookCollectionId('');
              setShowNewBook(true);
            }}
            title={tx('新建书籍', 'New Book')}
            aria-label={tx('新建书籍', 'New Book')}
          >
            <BookPlus size={14} />
          </button>
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-sm btn-icon btn-primary"
              onClick={() => {
                if ((webCloudOnly || targetStorage === 'cloud') && !cloudUser) {
                  if (webCloudOnly) dialog.toast(tx('网页端游客无法新建或保存文档，请先登录 Holos 账号', 'Web guests cannot create or save documents. Please sign in with Holos.'), 'warn');
                  onRequireAuth();
                  return;
                }
                setNewDocMenuOpen((v) => !v);
              }}
              title={tx('新建文档（常规 / 格式化 / 表格 / 语录 / 计划表 / 手写）', 'New Document (.md / .fdoc.md / .sheet.md / .quotes.md / .plan.md / .lhw)')}
              aria-label={tx('新建文档', 'New Document')}
            >
              <FilePlus size={14} />
            </button>
            {newDocMenuOpen && (
              <div
                className="doc-ctx-menu"
                style={{ position: 'absolute', right: 0, top: 'calc(100% + 4px)', minWidth: 196, zIndex: 80 }}
                onMouseLeave={() => setNewDocMenuOpen(false)}
              >
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    onNewDoc('', targetStorage, '', 'markdown');
                  }}
                >
                  <span className="doc-ctx-item-left"><FileText size={13} /> {tx('常规文档 (.md)', 'Markdown (.md)')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    onNewDoc('', targetStorage, '', 'plan');
                  }}
                >
                  <span className="doc-ctx-item-left"><CalendarDays size={13} /> {tx('计划表 (.plan.md)', 'Planner (.plan.md)')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    onNewDoc('', targetStorage, '', 'fdoc');
                  }}
                >
                  <span className="doc-ctx-item-left"><ScrollText size={13} /> {tx('格式化文档 (.fdoc.md)', 'Formatted Doc (.fdoc.md)')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    onNewDoc('', targetStorage, '', 'sheet');
                  }}
                >
                  <span className="doc-ctx-item-left"><Columns size={13} /> {tx('表格文档 (.sheet.md)', 'Sheet (.sheet.md)')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    onNewDoc('', targetStorage, '', 'quotes');
                  }}
                >
                  <span className="doc-ctx-item-left"><Quote size={13} /> {tx('语录文档 (.quotes.md)', 'Quotes (.quotes.md)')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    onNewDoc('', targetStorage, '', 'handwriting');
                  }}
                >
                  <span className="doc-ctx-item-left"><PenTool size={13} /> {tx('手写文档 (.lhw)', 'Handwriting (.lhw)')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      <div className="kb-search-box" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
            />
            <input
              className="input"
              style={{ paddingLeft: 29 }}
              placeholder={tx('搜索...', 'Search...')}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-sm btn-icon"
            style={{ flexShrink: 0 }}
            onClick={() => void handleTriggerLocalPreview()}
            title={tx('在程序内打开本地文件预览 (PDF / Word / PPT / Excel / Markdown / 图片 / 文本)', 'Preview local file (PDF / Word / PPT / Excel / Markdown / Image / Text)')}
            aria-label={tx('打开文件预览', 'Open File Preview')}
          >
            <Eye size={14} />
          </button>
          <input
            ref={localPreviewInputRef}
            type="file"
            tabIndex={-1}
            aria-hidden="true"
            style={{ position: 'fixed', left: -9999, top: -9999, width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.md,.markdown,.txt,.csv,.json,.log,.yaml,.yml,.xml,.tex,.png,.jpg,.jpeg,.webp,.svg,.gif,.mp3,.mp4,application/pdf,text/*,image/*,audio/*,video/*"
            onChange={(e) => {
              handleOpenPreviewFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
        {!webCloudOnly && !IS_PORTABLE_EDITION && (
          <div style={{ display: 'flex', gap: 4 }}>
            <button className={`btn btn-sm ${scope === 'all' ? 'btn-primary' : ''}`} style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }} onClick={() => setScope('all')}>
              {tx('全部', 'All')}
            </button>
            <button className={`btn btn-sm ${scope === 'local' ? 'btn-primary' : ''}`} style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }} onClick={() => setScope('local')}>
              {tx('本地', 'Local')}
            </button>
            <button className={`btn btn-sm ${scope === 'cloud' ? 'btn-primary' : ''}`} style={{ flex: 1, padding: '3px 6px', fontSize: 11.5 }} onClick={() => setScope('cloud')}>
              {tx('云端', 'Cloud')}
            </button>
          </div>
        )}
        {(multiSelect || selectedCount > 0) && (
          <div className="kb-batch-bar">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11.5 }}>
              <span style={{ fontWeight: 600, color: 'var(--accent)' }}>
                已选 {selectedBooks.length > 0 ? `${selectedBooks.length} 书 ` : ''}{selectedDocs.length} 篇
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="btn btn-sm" style={{ padding: '2px 6px', fontSize: 11 }} onClick={selectAllVisible}>
                  {tx('全选', 'Select All')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '2px 6px', fontSize: 11 }}
                  onClick={() => {
                    clearSelection();
                    setMultiSelect(false);
                  }}
                >
                  {tx('退出', 'Exit')}
                </button>
              </div>
            </div>
            {selectedCount > 0 && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {selectedDocs.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={batchBusy}
                    style={{ flex: 1, fontSize: 11.5, padding: '4px 6px' }}
                    onClick={() => openMoveDocsModal(selectedDocs)}
                  >
                    <FolderInput size={12} /> {tx('移动', 'Move')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={batchBusy}
                  style={{ flex: 1, fontSize: 11.5, padding: '4px 6px' }}
                  onClick={() => openRenameSelectionModal(selectedDocs, selectedBooks)}
                >
                  <Edit3 size={12} /> {tx('重命名', 'Rename')}
                </button>
                {(onBatchArchiveDocs || onBatchArchiveBooks) && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={batchBusy}
                    style={{ flex: 1, fontSize: 11.5, padding: '4px 6px' }}
                    onClick={() => void handleBatchArchiveSelection()}
                  >
                    {allSelectedArchived ? <ArchiveRestore size={12} /> : <Archive size={12} />} {allSelectedArchived ? tx('取消归档', 'Unarchive') : tx('归档', 'Archive')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={batchBusy}
                  style={{ flex: 1, fontSize: 11.5, padding: '4px 6px', color: 'var(--danger)' }}
                  onClick={() => void handleBatchDeleteSelection()}
                >
                  <Trash2 size={12} /> {tx('删除', 'Delete')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div
        className="doc-list"
        ref={docListRef}
        onContextMenu={(e) => {
          const hit = e.target as HTMLElement | null;
          if (hit?.closest('.collection-card, .book-card, .doc-item, .kb-group-head, .kb-archived-drawer, button, input, select, textarea, a')) {
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          claimContextMenu('kb_sidebar_ctx');
          setCollectionCtxMenu(null);
          setBookCtxMenu(null);
          setGroupCtxMenu(null);
          setDocCtxMenu(null);
          const menuW = 212;
          const menuH = 440;
          setKbBlankCtxMenu({
            x: Math.min(e.clientX, Math.max(8, window.innerWidth - menuW - 8)),
            y: Math.min(e.clientY, Math.max(8, window.innerHeight - menuH - 8)),
          });
        }}
        onTouchStart={(e) => {
          if (e.touches.length !== 1) return;
          const hit = e.target as HTMLElement | null;
          if (hit?.closest('.collection-card, .book-card, .doc-item, .kb-group-head, .kb-archived-drawer, button, input, select, textarea, a')) {
            return;
          }
          const t = e.touches[0];
          const cx = t.clientX;
          const cy = t.clientY;
          if (blankCtxTimerRef.current) window.clearTimeout(blankCtxTimerRef.current);
          blankCtxTimerRef.current = window.setTimeout(() => {
            blankCtxTimerRef.current = null;
            setCollectionCtxMenu(null);
            setBookCtxMenu(null);
            setGroupCtxMenu(null);
            setDocCtxMenu(null);
            setKbBlankCtxMenu({
              x: Math.min(cx, Math.max(8, window.innerWidth - 212 - 8)),
              y: Math.min(cy, Math.max(8, window.innerHeight - 440 - 8)),
            });
          }, 520);
        }}
        onTouchMove={() => {
          if (blankCtxTimerRef.current) {
            window.clearTimeout(blankCtxTimerRef.current);
            blankCtxTimerRef.current = null;
          }
        }}
        onTouchEnd={() => {
          if (blankCtxTimerRef.current) {
            window.clearTimeout(blankCtxTimerRef.current);
            blankCtxTimerRef.current = null;
          }
        }}
      >
        {(() => {
          const renderBookCard = (b: Book) => {
            const rawList = docsByBook.get(b.id) || [];
            const { orderedAll, groups } = groupAndOrderBookDocs(b, rawList);
            const open = isExpanded(b.id) || searching;
            const bStorage = b.storage || 'local';
            const remoteSourceShare = b.source_share_id ? shareItemsById?.get(b.source_share_id) : undefined;
            const remoteBookHasUpdate =
              !!b.source_share_id &&
              !!remoteSourceShare &&
              hasRemoteShareUpdate(b.source_share_updated_at, remoteSourceShare.updated_at);
            const bKey = itemKey(bStorage, b.id);
            const isBookChecked = !!selectedBookKeys[bKey];
            const openBookMenuAt = (cx: number, cy: number) => {
              claimContextMenu('kb_sidebar_ctx');
              const menuW = 210;
              const menuH = 340;
              setGroupCtxMenu(null);
              setDocCtxMenu(null);
              setBookCtxMenu({
                x: Math.min(cx, Math.max(8, window.innerWidth - menuW - 8)),
                y: Math.min(cy, Math.max(8, window.innerHeight - menuH - 8)),
                book: b,
                orderedAll,
              });
            };
            return (
              <div key={bKey} className={`book-card ${isBookChecked ? 'kb-book-selected' : ''} ${b.archived ? 'kb-book-archived' : ''}`}>
                <div
                  className="book-card-head"
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey) {
                      e.preventDefault();
                      if (!multiSelect) setMultiSelect(true);
                      toggleBookSelection(b);
                      return;
                    }
                    if (multiSelect) {
                      toggleBookSelection(b);
                      return;
                    }
                    if (b.archived && !archivePolicy.allow_read_edit) {
                      dialog.toast(tx('已归档书籍禁止浏览或修改，可在设置允许或点击「取消归档」恢复', 'Archived book cannot be opened. Allow in Settings or unarchive it first.'), 'warn');
                      return;
                    }
                    toggleBook(b.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openBookMenuAt(e.clientX, e.clientY);
                  }}
                  onTouchStart={(e) => {
                    const touch = e.touches[0];
                    if (!touch) return;
                    const touchX = touch.clientX;
                    const touchY = touch.clientY;
                    if (bookCtxTimerRef.current) window.clearTimeout(bookCtxTimerRef.current);
                    bookCtxTimerRef.current = window.setTimeout(() => {
                      openBookMenuAt(touchX, touchY);
                    }, 520);
                  }}
                  onTouchEnd={() => {
                    if (bookCtxTimerRef.current) {
                      window.clearTimeout(bookCtxTimerRef.current);
                      bookCtxTimerRef.current = null;
                    }
                  }}
                  onTouchMove={() => {
                    if (bookCtxTimerRef.current) {
                      window.clearTimeout(bookCtxTimerRef.current);
                      bookCtxTimerRef.current = null;
                    }
                  }}
                >
                  {(multiSelect || isBookChecked) && (
                    <span
                      className={`kb-select-check ${isBookChecked ? 'checked' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleBookSelection(b);
                      }}
                    >
                      {isBookChecked && <Check size={11} strokeWidth={3} />}
                    </span>
                  )}
                  {open ? <ChevronDown size={14} style={{ flexShrink: 0 }} /> : <ChevronRight size={14} style={{ flexShrink: 0 }} />}
                  {renderCover(b)}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {b.title}
                      </span>
                      {remoteBookHasUpdate && (
                        <span
                          title={tx('共享区有新版本可同步（右键菜单更新）', 'Update available from Shared Zone (right-click to sync)')}
                          style={{ width: 6, height: 6, borderRadius: 99, background: 'var(--accent)', flexShrink: 0 }}
                        />
                      )}
                      {b.has_password && (
                        <span
                          className={`logos-lock-pill ${b.locked ? 'is-locked' : 'is-unlocked'}`}
                          title={b.locked ? tx('书籍已设密码锁定', 'Book password locked') : formatCooldownRemaining(b.unlocked_until) || tx('已解锁（1小时内免密）', 'Unlocked (1h cooldown)')}
                        >
                          {b.locked ? <Lock size={10} /> : <Unlock size={10} />}
                        </span>
                      )}
                      {!webCloudOnly && !IS_PORTABLE_EDITION && (
                        <span style={{ fontSize: 10, color: bStorage === 'cloud' ? 'var(--accent)' : 'var(--text-faint)', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                          {bStorage === 'cloud' ? <Cloud size={11} /> : <Laptop size={11} />}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-faint)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {b.author ? `${b.author} · ` : ''}{tx('{{count}} 篇', '{{count}} docs', { count: orderedAll.length })}
                    </div>
                  </div>
                  {b.archived && onArchiveBook && (
                    <span
                      role="button"
                      tabIndex={0}
                      className="kb-inline-restore-btn"
                      title={tx('取消归档', 'Unarchive')}
                      aria-label={tx('取消归档', 'Unarchive')}
                      onClick={(e) => {
                        e.stopPropagation();
                        void onArchiveBook(b.id, false, bStorage);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          void onArchiveBook(b.id, false, bStorage);
                        }
                      }}
                    >
                      <ArchiveRestore size={13} />
                    </span>
                  )}
                </div>

                {!b.archived && open && (
                  <div className="book-docs">
                    {orderedAll.length === 0 ? (
                      <div style={{ padding: '6px 8px', fontSize: 11.5, color: 'var(--text-faint)' }}>{tx('暂无文档', 'No documents')}</div>
                    ) : (
                      groups.map((grp, grpIdx) => {
                        const gKey = `${b.id}::${grp.name}`;
                        const isCollapsed = !searching && !!grp.name && !!groupCollapsed[gKey];
                        if (!grp.name) {
                          return grp.docs.map((d) => renderDocBtn(d, { book: b, orderedAll }));
                        }
                        return (
                          <div key={`${grp.name}_${grpIdx}`} className="doc-group">
                            <div
                              className="doc-group-head"
                              onClick={() => {
                                setGroupCollapsed((p) => {
                                  const next = { ...p, [gKey]: !p[gKey] };
                                  saveCollapsedGroupsMap(next);
                                  return next;
                                });
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                claimContextMenu('kb_sidebar_ctx');
                                setBookCtxMenu(null);
                                setGroupCtxMenu({
                                  x: Math.min(e.clientX, Math.max(8, window.innerWidth - 190)),
                                  y: Math.min(e.clientY, Math.max(8, window.innerHeight - 160)),
                                  book: b,
                                  groupName: grp.name,
                                });
                              }}
                            >
                              {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                              <Folder size={12} color="var(--accent)" />
                              <span style={{ flex: 1, fontSize: 11.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {grp.name}
                              </span>
                              <span style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{grp.docs.length}</span>
                            </div>
                            {!isCollapsed && (
                              <div className="doc-group-items">
                                {grp.docs.map((d) => renderDocBtn(d, { book: b, orderedAll }))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          };
          const renderCollectionCard = (c: Collection) => {
            const cStorage = c.storage || 'local';
            const cKey = itemKey(cStorage, c.id);
            const colBooks = booksByCollection.get(cKey) || [];
            const colDocs = docsByCollection.get(cKey) || [];
            const open = isExpanded(`col:${c.id}`) || searching;
            const remoteColShare = c.source_share_id ? shareItemsById?.get(c.source_share_id) : undefined;
            const remoteColHasUpdate =
              !!c.source_share_id &&
              !!remoteColShare &&
              hasRemoteShareUpdate(c.source_share_updated_at, remoteColShare.updated_at);
            const openColMenuAt = (cx: number, cy: number) => {
              const menuW = 220;
              const menuH = 360;
              claimContextMenu('kb_sidebar_ctx');
              setBookCtxMenu(null);
              setGroupCtxMenu(null);
              setDocCtxMenu(null);
              setCollectionCtxMenu({
                x: Math.min(cx, Math.max(8, window.innerWidth - menuW - 8)),
                y: Math.min(cy, Math.max(8, window.innerHeight - menuH - 8)),
                col: c,
              });
            };
            return (
              <div key={`col_${cKey}`} className={`book-card kb-collection-card ${c.archived ? 'kb-book-archived' : ''}`}>
                <div
                  className="book-card-head"
                  onClick={() => {
                    if (c.archived && !archivePolicy.allow_read_edit) {
                      dialog.toast(tx('已归档合集禁止浏览或修改，请先取消归档', 'Archived collection cannot be opened. Unarchive it first.'), 'warn');
                      return;
                    }
                    toggleBook(`col:${c.id}`);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openColMenuAt(e.clientX, e.clientY);
                  }}
                >
                  {open ? <ChevronDown size={14} style={{ flexShrink: 0 }} /> : <ChevronRight size={14} style={{ flexShrink: 0 }} />}
                  {isCustomImageCover(c.cover) ? renderCover(c) : <FolderOpen size={15} color="var(--accent)" style={{ flexShrink: 0 }} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.title}
                      </span>
                      {remoteColHasUpdate && (
                        <span
                          title={tx('共享区有新版本可同步（右键菜单更新）', 'Update available from Shared Zone (right-click to sync)')}
                          style={{ width: 6, height: 6, borderRadius: 99, background: 'var(--accent)', flexShrink: 0 }}
                        />
                      )}
                      {c.has_password && (
                        <span
                          className={`logos-lock-pill ${c.locked ? 'is-locked' : 'is-unlocked'}`}
                          title={c.locked ? tx('合集已设密码锁定', 'Collection password locked') : formatCooldownRemaining(c.unlocked_until) || tx('已解锁（1小时内免密）', 'Unlocked (1h cooldown)')}
                        >
                          {c.locked ? <Lock size={10} /> : <Unlock size={10} />}
                        </span>
                      )}
                      {!webCloudOnly && !IS_PORTABLE_EDITION && (
                        <span style={{ fontSize: 10, color: cStorage === 'cloud' ? 'var(--accent)' : 'var(--text-faint)', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                          {cStorage === 'cloud' ? <Cloud size={11} /> : <Laptop size={11} />}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-faint)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tx('合集 · {{b}} 书 {{d}} 篇', 'Collection · {{b}} books {{d}} docs', { b: colBooks.length || c.book_count || 0, d: colDocs.length || c.doc_count || 0 })}
                    </div>
                  </div>
                  {c.archived && onArchiveCollection && (
                    <span
                      role="button"
                      tabIndex={0}
                      className="kb-inline-restore-btn"
                      title={tx('取消归档', 'Unarchive')}
                      aria-label={tx('取消归档', 'Unarchive')}
                      onClick={(e) => {
                        e.stopPropagation();
                        void onArchiveCollection(c.id, false, cStorage);
                      }}
                    >
                      <ArchiveRestore size={12} />
                    </span>
                  )}
                </div>
                {open && (
                  <div className="kb-collection-children" style={{ paddingLeft: 12, paddingBottom: 4 }}>
                    {colBooks.map((cb) => renderBookCard(cb))}
                    {colDocs.map((cd) => renderDocBtn(cd))}
                    {colBooks.length === 0 && colDocs.length === 0 && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-faint)', padding: '6px 10px' }}>
                        {tx('空合集（右键可新建书籍或文档）', 'Empty collection (right-click to add book/doc)')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          };

          const showArchivedDrawer = archivedTotalCount > 0;
          const isArchiveExpanded = archivedOpen || (searching && archivedTotalCount > 0);
          return (
            <>
              {activeCollections.map((c) => renderCollectionCard(c))}
              {activeBooks.map((b) => renderBookCard(b))}

              {standaloneDocs.length > 0 && (
                <div className="kb-standalone-section" style={{ marginTop: 2 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-faint)', padding: '4px 8px' }}>{tx('未归属文档', 'Standalone Documents')}</div>
                  {standaloneDocs.map((d) => renderDocBtn(d))}
                </div>
              )}

              {activeCollections.length === 0 && activeBooks.length === 0 && standaloneDocs.length === 0 && archivedTotalCount === 0 && (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
                  {(webCloudOnly || scope === 'cloud') && !cloudUser ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                      <span>{webCloudOnly ? tx('网页端仅支持云端知识库，游客无法保存', 'Web edition supports Cloud Library only. Sign in to save.') : tx('未登录云端账号', 'Not signed in to Cloud')}</span>
                      <button className="btn btn-sm btn-primary" onClick={onRequireAuth}>
                        {tx('登录开启云端书库', 'Sign In for Cloud Library')}
                      </button>
                    </div>
                  ) : (
                    tx('暂无文档', 'No documents')
                  )}
                </div>
              )}

              {showArchivedDrawer && (
                <div className="kb-archived-drawer">
                  <button
                    type="button"
                    className="kb-archived-toggle"
                    onClick={() => {
                      const next = !archivedOpen;
                      setArchivedOpen(next);
                      saveArchivedDrawerOpen(next);
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {isArchiveExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      <Archive size={13} color="var(--text-muted)" />
                      <span>{tx('已归档', 'Archived')}</span>
                    </span>
                    <span className="kb-archived-count">{archivedTotalCount}</span>
                  </button>
                  {isArchiveExpanded && (
                    <div className="kb-archived-list">
                      {archivedCollections.map((c) => renderCollectionCard(c))}
                      {archivedBooks.map((b) => renderBookCard(b))}
                      {archivedLooseDocs.map((d) => {
                        const pb = d.book_id ? allBooksByKey.get(itemKey(d.storage, d.book_id)) : undefined;
                        return renderDocBtn(d, undefined, {
                          showRestore: true,
                          parentBookTitle: pb?.title,
                        });
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          );
        })()}
      </div>

      {collectionCtxMenu && (() => {
        const c = collectionCtxMenu.col;
        const cStorage = c.storage || 'local';
        const cKey = itemKey(cStorage, c.id);
        const colBooks = booksByCollection.get(cKey) || [];
        const colDocs = docsByCollection.get(cKey) || [];
        const hasAnyContent = colBooks.length > 0 || colDocs.length > 0;
        const linkedShare = findLinkedPublishedShare(myShares, cStorage, 'collection', c.id);
        const colShareProtected = !!(
          c.has_password ||
          colBooks.some((cb) => cb.has_password || (docsByBook.get(cb.id) || []).some((ch) => ch.has_password)) ||
          colDocs.some((cd) => cd.has_password)
        );
        const closeColMenu = () => setCollectionCtxMenu(null);
        return (
          <div
            className="doc-ctx-menu"
            style={{ position: 'fixed', left: collectionCtxMenu.x, top: collectionCtxMenu.y, zIndex: 1200 }}
            onClick={(e) => e.stopPropagation()}
          >
            {!c.archived && (
              <>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeColMenu();
                    setNewBookCollectionId(c.id);
                    setShowNewBook(true);
                  }}
                >
                  <span className="doc-ctx-item-left"><BookPlus size={13} /> {tx('新建书籍到此合集', 'New Book in Collection')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeColMenu();
                    onNewDoc('', cStorage, '', 'markdown', c.id);
                  }}
                >
                  <span className="doc-ctx-item-left"><FilePlus size={13} /> {tx('新建文档到此合集', 'New Doc in Collection')}</span>
                </button>
                {onUpdateCollection && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeColMenu();
                      setEditingCollection(c);
                    }}
                  >
                    <span className="doc-ctx-item-left"><Edit3 size={13} /> {tx('编辑合集', 'Edit Collection')}</span>
                  </button>
                )}
              </>
            )}
            {onArchiveCollection && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeColMenu();
                  void onArchiveCollection(c.id, !c.archived, cStorage);
                }}
              >
                <span className="doc-ctx-item-left">
                  {c.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                  {c.archived ? ` ${tx('取消归档', 'Unarchive')}` : ` ${tx('归档合集', 'Archive Collection')}`}
                </span>
              </button>
            )}
            {!c.archived && !colShareProtected && onShareCollection && hasAnyContent && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeColMenu();
                  onShareCollection(c);
                }}
              >
                <span className="doc-ctx-item-left"><Share2 size={13} /> {linkedShare ? tx('发布 / 更新共享', 'Publish / Update Share') : tx('发布共享', 'Share Collection')}</span>
              </button>
            )}
            {!c.archived && !colShareProtected && linkedShare && onPushCollectionShareUpdate && hasAnyContent && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeColMenu();
                  void onPushCollectionShareUpdate(c, linkedShare);
                }}
              >
                <span className="doc-ctx-item-left"><Upload size={13} /> {tx('同步更新原共享', 'Push Share Update')}</span>
              </button>
            )}
            {onManageCollectionPassword && (
              <>
                <div className="doc-ctx-sep" />
                {c.locked && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeColMenu();
                      onManageCollectionPassword(c, 'unlock');
                    }}
                  >
                    <span className="doc-ctx-item-left"><Unlock size={13} /> {tx('输入密码解锁', 'Unlock Collection')}</span>
                  </button>
                )}
                {c.has_password && !c.locked && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeColMenu();
                      onManageCollectionPassword(c, 'relock');
                    }}
                  >
                    <span className="doc-ctx-item-left"><Lock size={13} /> {tx('立即锁定', 'Lock Now')}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeColMenu();
                    onManageCollectionPassword(c, 'set');
                  }}
                >
                  <span className="doc-ctx-item-left"><Lock size={13} /> {c.has_password ? tx('修改合集密码', 'Change Collection Password') : tx('设置合集密码', 'Set Collection Password')}</span>
                </button>
                {c.has_password && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeColMenu();
                      onManageCollectionPassword(c, 'remove');
                    }}
                  >
                    <span className="doc-ctx-item-left"><ShieldOff size={13} /> {tx('移除合集密码', 'Remove Collection Password')}</span>
                  </button>
                )}
              </>
            )}
            {!c.archived && c.source_share_id && onPullCollectionShareUpdate && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeColMenu();
                  void onPullCollectionShareUpdate(c);
                }}
              >
                <span className="doc-ctx-item-left"><RefreshCw size={13} /> {tx('从共享区拉取更新', 'Pull Update from Share')}</span>
              </button>
            )}
          </div>
        );
      })()}

      {bookCtxMenu && (() => {
        const b = bookCtxMenu.book;
        const bStorage = b.storage || 'local';
        const orderedAll = bookCtxMenu.orderedAll;
        const linkedShare = findLinkedPublishedShare(myShares, bStorage, 'book', b.id);
        const bookShareProtected = !!(b.has_password || b.collection_has_password || orderedAll.some((ch) => ch.has_password));
        const closeMenu = () => setBookCtxMenu(null);
        return (
          <div
            className="doc-ctx-menu"
            style={{ position: 'fixed', left: bookCtxMenu.x, top: bookCtxMenu.y, zIndex: 1200 }}
            onClick={(e) => e.stopPropagation()}
          >
            {!b.archived && (
              <>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeMenu();
                    onNewDoc(b.id, bStorage);
                  }}
                >
                  <span className="doc-ctx-item-left"><FilePlus size={13} /> {tx('新建章节', 'New Chapter')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeMenu();
                    handleCreateGroupInBook(b);
                  }}
                >
                  <span className="doc-ctx-item-left"><FolderPlus size={13} /> {tx('新增分组', 'New Group')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeMenu();
                    setEditingBook(b);
                  }}
                >
                  <span className="doc-ctx-item-left"><Edit3 size={13} /> {tx('编辑书籍', 'Edit Book')}</span>
                </button>
                {onMoveBookToCollection && collections.some((c) => !c.archived && (c.storage || 'local') === bStorage) || b.collection_id ? (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeMenu();
                      setMoveBookTarget({ book: b, collectionId: b.collection_id || '' });
                    }}
                  >
                    <span className="doc-ctx-item-left"><FolderInput size={13} /> {tx('移动到合集', 'Move to Collection')}</span>
                  </button>
                ) : null}
              </>
            )}
            {onArchiveBook && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeMenu();
                  void onArchiveBook(b.id, !b.archived, bStorage);
                }}
              >
                <span className="doc-ctx-item-left">
                  {b.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                  {b.archived ? ` ${tx('取消归档', 'Unarchive')}` : ` ${tx('归档书籍', 'Archive Book')}`}
                </span>
              </button>
            )}
            {!b.archived && orderedAll.length > 0 && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeMenu();
                  setSortingBookId(b.id);
                }}
              >
                <span className="doc-ctx-item-left"><SlidersHorizontal size={13} /> {tx('排序管理', 'Sort Chapters')}</span>
              </button>
            )}
            {!b.archived && orderedAll.length > 0 && (
              <button
                type="button"
                className="doc-ctx-item"
                disabled={exportingBookId === b.id}
                onClick={async () => {
                  closeMenu();
                  setExportingBookId(b.id);
                  try {
                    await onExportBookPDF(b, orderedAll);
                  } finally {
                    setExportingBookId('');
                  }
                }}
              >
                <span className="doc-ctx-item-left"><FileDown size={13} /> {tx('导出 PDF', 'Export PDF')}</span>
              </button>
            )}
            {onOpenReadingInfo && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeMenu();
                  onOpenReadingInfo({ type: 'book', book: b, orderedDocs: orderedAll });
                }}
              >
                <span className="doc-ctx-item-left"><Clock size={13} /> {tx('阅读信息', 'Reading Info')}</span>
              </button>
            )}
            {!b.archived && !bookShareProtected && onShareBook && orderedAll.length > 0 && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeMenu();
                  onShareBook(b, orderedAll);
                }}
              >
                <span className="doc-ctx-item-left"><Share2 size={13} /> {linkedShare ? tx('发布 / 更新共享', 'Publish / Update Share') : tx('发布共享', 'Share')}</span>
              </button>
            )}
            {!b.archived && !bookShareProtected && linkedShare && onPushBookShareUpdate && orderedAll.length > 0 && (
              <button
                type="button"
                className="doc-ctx-item"
                disabled={syncingBookId === b.id}
                onClick={() => {
                  closeMenu();
                  void onPushBookShareUpdate(b, orderedAll, linkedShare);
                }}
              >
                <span className="doc-ctx-item-left"><Upload size={13} /> {tx('同步更新原共享', 'Push Share Update')}</span>
              </button>
            )}
            {onManageBookPassword && (
              <>
                <div className="doc-ctx-sep" />
                {b.locked && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeMenu();
                      onManageBookPassword(b, 'unlock');
                    }}
                  >
                    <span className="doc-ctx-item-left"><Unlock size={13} /> {tx('输入密码解锁', 'Unlock with Password')}</span>
                  </button>
                )}
                {b.has_password && !b.locked && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeMenu();
                      onManageBookPassword(b, 'relock');
                    }}
                  >
                    <span className="doc-ctx-item-left"><Lock size={13} /> {tx('立即锁定', 'Lock Now')}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeMenu();
                    onManageBookPassword(b, 'set');
                  }}
                >
                  <span className="doc-ctx-item-left"><Lock size={13} /> {b.has_password ? tx('修改书籍密码', 'Change Book Password') : tx('设置书籍密码', 'Set Book Password')}</span>
                </button>
                {b.has_password && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeMenu();
                      onManageBookPassword(b, 'remove');
                    }}
                  >
                    <span className="doc-ctx-item-left"><ShieldOff size={13} /> {tx('移除书籍密码', 'Remove Book Password')}</span>
                  </button>
                )}
              </>
            )}
            {!b.archived && b.source_share_id && onPullBookShareUpdate && (
              <button
                type="button"
                className="doc-ctx-item"
                disabled={syncingBookId === b.id}
                onClick={() => {
                  closeMenu();
                  void onPullBookShareUpdate(b);
                }}
              >
                <span className="doc-ctx-item-left"><RefreshCw size={13} /> {tx('从共享区拉取更新', 'Pull Update from Share')}</span>
              </button>
            )}
            {!b.archived && bStorage === 'local' && canRevealLocal && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeMenu();
                  onRevealBook(b);
                }}
              >
                <span className="doc-ctx-item-left"><FolderOpen size={13} /> {tx('打开所在目录', 'Reveal in Folder')}</span>
              </button>
            )}
          </div>
        );
      })()}

      {groupCtxMenu && (
        <div
          className="doc-ctx-menu"
          style={{ position: 'fixed', left: groupCtxMenu.x, top: groupCtxMenu.y, zIndex: 1200 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="doc-ctx-item"
            onClick={() => {
              const target = groupCtxMenu;
              setGroupCtxMenu(null);
              onNewDoc(target.book.id, target.book.storage || 'local', target.groupName);
            }}
          >
            <span className="doc-ctx-item-left"><FilePlus size={13} /> {tx('在该分组新建章节', 'New Chapter in Group')}</span>
          </button>
          <button
            type="button"
            className="doc-ctx-item"
            onClick={() => {
              const target = groupCtxMenu;
              setGroupCtxMenu(null);
              handleRenameGroup(target.book, target.groupName);
            }}
          >
            <span className="doc-ctx-item-left"><Edit3 size={13} /> {tx('重命名分组', 'Rename Group')}</span>
          </button>
        </div>
      )}

      {sortingBookId && (() => {
        const sortBook = filteredBooks.find((x) => x.id === sortingBookId);
        if (!sortBook) return null;
        const rawList = docsByBook.get(sortBook.id) || [];
        const { orderedAll } = groupAndOrderBookDocs(sortBook, rawList);
        const sMode = sortBook.sort_mode || 'manual';
        const sStorage = sortBook.storage || 'local';
        return (
          <div className="modal-backdrop">
            <div className="modal-card" style={{ width: 'min(480px, 92vw)', maxHeight: '78vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <span className="modal-title">{tx('章节排序 · {{title}}', 'Sort Chapters · {{title}}', { title: sortBook.title })}</span>
                <button className="btn btn-icon" onClick={() => setSortingBookId('')} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}><X size={16} /></button>
              </div>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('排序模式：', 'Sort Mode:')}</span>
                  {(['manual', 'name', 'date'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`btn btn-sm ${sMode === m ? 'btn-primary' : ''}`}
                      onClick={() =>
                        onReorderBookDocs(
                          sortBook.id,
                          sortDocsList(rawList, m).map((x) => x.id),
                          m,
                          sStorage,
                        )
                      }
                    >
                      {m === 'manual' ? tx('手动顺序', 'Manual') : m === 'name' ? tx('按名称', 'By Name') : tx('按日期', 'By Date')}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
                  {tx('直接拖拽任意章节行即可调整顺序并自动切换为手动排序', 'Drag any chapter row to reorder and switch to Manual mode')}
                </div>
                <div style={{ flex: 1, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {orderedAll.map((d, idx) => (
                    <div
                      key={d.id}
                      data-sort-doc-id={d.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', d.id);
                        setSortDragDocId(d.id);
                        setSortOverDocId('');
                      }}
                      onDragOver={(e) => {
                        if (!sortDragDocId || sortDragDocId === d.id) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (sortOverDocId !== d.id) setSortOverDocId(d.id);
                      }}
                      onDragLeave={() => {
                        if (sortOverDocId === d.id) setSortOverDocId('');
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const fromId = sortDragDocId || e.dataTransfer.getData('text/plain');
                        setSortDragDocId('');
                        setSortOverDocId('');
                        void commitReorderMove(sortBook, orderedAll, fromId, d.id);
                      }}
                      onDragEnd={() => {
                        setSortDragDocId('');
                        setSortOverDocId('');
                      }}
                      className={`kb-sort-row ${sortDragDocId === d.id ? 'is-dragging' : ''} ${sortOverDocId === d.id && sortDragDocId !== d.id ? 'is-drop-target' : ''}`}
                    >
                      <span
                        className="kb-sort-handle"
                        title={tx('按住拖动排序', 'Drag to reorder')}
                        onPointerDown={(e) => startSortPointerDrag(e, sortBook, orderedAll, d.id)}
                      >
                        <GripVertical size={14} />
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-faint)', minWidth: 22 }}>{idx + 1}.</span>
                      <span style={{ flex: 1, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {d.group_name ? `[${d.group_name}] ` : ''}{d.title}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {showNewCollection && onCreateCollection && (
        <BookModal
          entityKind="collection"
          cloudUser={cloudUser}
          defaultStorage={targetStorage}
          webCloudOnly={webCloudOnly}
          onRequireAuth={onRequireAuth}
          onClose={() => setShowNewCollection(false)}
          onSave={onCreateCollection}
        />
      )}
      {editingCollection && onUpdateCollection && (
        <BookModal
          entityKind="collection"
          book={editingCollection}
          cloudUser={cloudUser}
          webCloudOnly={webCloudOnly}
          onRequireAuth={onRequireAuth}
          onClose={() => setEditingCollection(null)}
          onSave={(p) => onUpdateCollection(editingCollection.id, p, editingCollection.storage || 'local')}
          onDelete={onDeleteCollection ? (delContents) => onDeleteCollection(editingCollection.id, delContents, editingCollection.storage || 'local') : undefined}
        />
      )}
      {showNewBook && (
        <BookModal
          cloudUser={cloudUser}
          defaultStorage={targetStorage}
          webCloudOnly={webCloudOnly}
          onRequireAuth={onRequireAuth}
          onClose={() => {
            setShowNewBook(false);
            setNewBookCollectionId('');
          }}
          onSave={(p) => onCreateBook({ ...p, collection_id: newBookCollectionId || undefined })}
        />
      )}
      {moveBookTarget && onMoveBookToCollection && (() => {
        const mb = moveBookTarget.book;
        const mbStorage = mb.storage || 'local';
        const candCols = collections.filter((c) => !c.archived && (webCloudOnly ? 'cloud' : c.storage || 'local') === mbStorage);
        return (
          <div className="modal-backdrop">
            <div className="modal-card" style={{ width: 'min(420px, 92vw)' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <span className="modal-title">{tx('移动书籍到合集', 'Move Book to Collection')}</span>
                <button className="btn btn-icon" onClick={() => setMoveBookTarget(null)} aria-label={tx('关闭', 'Close')}><X size={16} /></button>
              </div>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('目标合集', 'Target Collection')}</label>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('选择目标合集', 'Select Collection')}
                    value={moveBookTarget.collectionId}
                    onChange={(e) => setMoveBookTarget({ book: mb, collectionId: e.target.value })}
                  >
                    <option value="">{tx('移出合集（根目录）', 'Remove from Collection (Root)')}</option>
                    {candCols.map((c) => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </CustomSelect>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn" onClick={() => setMoveBookTarget(null)}>{tx('取消', 'Cancel')}</button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      await onMoveBookToCollection(mb.id, moveBookTarget.collectionId, mbStorage);
                      setMoveBookTarget(null);
                    }}
                  >
                    {tx('确认移动', 'Confirm Move')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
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

      {docCtxMenu && (() => {
        const d = docCtxMenu.doc;
        const dStorage = d.storage || 'local';
        const dLocked = isDocEffectivelyArchived(d, books, collections) && !archivePolicy.allow_read_edit;
        const docShareProtected = !!(d.has_password || d.book_has_password || d.collection_has_password);
        const linkedShare = findLinkedPublishedShare(myShares, dStorage, 'doc', d.id);
        const closeDocMenu = () => setDocCtxMenu(null);
        return (
          <div
            className="doc-ctx-menu"
            style={{ position: 'fixed', left: docCtxMenu.x, top: docCtxMenu.y, zIndex: 1200 }}
            onClick={(e) => e.stopPropagation()}
          >
            {!dLocked && (
              <>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeDocMenu();
                    onSelectDoc(d.id, dStorage);
                  }}
                >
                  <span className="doc-ctx-item-left"><FileText size={13} /> {tx('打开文档', 'Open Document')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={async () => {
                    closeDocMenu();
                    const next = await dialog.prompt({
                      title: tx('重命名文档', 'Rename Document'),
                      defaultValue: d.title,
                      placeholder: tx('输入新文档名称（同步更新一级标题与文件名）', 'New title (updates H1 and filename)'),
                    });
                    if (!next || !next.trim() || next.trim() === d.title) return;
                    await onBatchRenameDocs?.([{ doc: d, title: next.trim() }]);
                  }}
                >
                  <span className="doc-ctx-item-left"><Edit3 size={13} /> {tx('重命名', 'Rename')}</span>
                </button>
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeDocMenu();
                    openMoveDocsModal([d]);
                  }}
                >
                  <span className="doc-ctx-item-left"><FolderInput size={13} /> {tx('移动到书籍 / 分组', 'Move to Book / Group')}</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="doc-ctx-item"
              onClick={() => {
                closeDocMenu();
                setMultiSelect(true);
                setSelectedDocKeys((prev) => ({ ...prev, [itemKey(dStorage, d.id)]: true }));
              }}
            >
              <span className="doc-ctx-item-left"><CheckSquare size={13} /> {tx('多选此项', 'Select Item')}</span>
            </button>
            {onOpenReadingInfo && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeDocMenu();
                  onOpenReadingInfo({ type: 'doc', doc: d });
                }}
              >
                <span className="doc-ctx-item-left"><Clock size={13} /> {tx('阅读信息', 'Reading Info')}</span>
              </button>
            )}
            {!dLocked && !docShareProtected && onShareDoc && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeDocMenu();
                  onShareDoc(d);
                }}
              >
                <span className="doc-ctx-item-left"><Share2 size={13} /> {linkedShare ? tx('发布 / 更新共享', 'Publish / Update Share') : tx('发布共享', 'Share')}</span>
              </button>
            )}
            {!dLocked && !docShareProtected && linkedShare && onPushDocShareUpdate && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeDocMenu();
                  void onPushDocShareUpdate(d, linkedShare);
                }}
              >
                <span className="doc-ctx-item-left"><Upload size={13} /> {tx('同步更新原共享', 'Push Share Update')}</span>
              </button>
            )}
            {onManageDocPassword && (
              <>
                <div className="doc-ctx-sep" />
                {d.locked && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeDocMenu();
                      onManageDocPassword(d, 'unlock');
                    }}
                  >
                    <span className="doc-ctx-item-left"><Unlock size={13} /> {tx('输入密码解锁', 'Unlock with Password')}</span>
                  </button>
                )}
                {(d.has_password || d.book_has_password) && !d.locked && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeDocMenu();
                      onManageDocPassword(d, 'relock');
                    }}
                  >
                    <span className="doc-ctx-item-left"><Lock size={13} /> {tx('立即锁定', 'Lock Now')}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    closeDocMenu();
                    onManageDocPassword(d, 'set');
                  }}
                >
                  <span className="doc-ctx-item-left"><Lock size={13} /> {d.has_password ? tx('修改文档密码', 'Change Doc Password') : tx('设置文档密码', 'Set Doc Password')}</span>
                </button>
                {d.has_password && (
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      closeDocMenu();
                      onManageDocPassword(d, 'remove');
                    }}
                  >
                    <span className="doc-ctx-item-left"><ShieldOff size={13} /> {tx('移除文档密码', 'Remove Doc Password')}</span>
                  </button>
                )}
              </>
            )}
            {!dLocked && d.source_share_id && onPullDocShareUpdate && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeDocMenu();
                  void onPullDocShareUpdate(d);
                }}
              >
                <span className="doc-ctx-item-left"><RefreshCw size={13} /> {tx('从共享区拉取更新', 'Pull Update from Share')}</span>
              </button>
            )}
            {!dLocked && dStorage === 'local' && canRevealLocal && onRevealDoc && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeDocMenu();
                  onRevealDoc(d);
                }}
              >
                <span className="doc-ctx-item-left"><FolderOpen size={13} /> {tx('打开所在目录', 'Reveal in Folder')}</span>
              </button>
            )}
            {onArchiveDoc && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeDocMenu();
                  void onArchiveDoc(d.id, !d.archived, dStorage);
                }}
              >
                <span className="doc-ctx-item-left">
                  {d.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                  {d.archived ? ` ${tx('取消归档', 'Unarchive')}` : ` ${tx('归档文档', 'Archive Doc')}`}
                </span>
              </button>
            )}
            {onDeleteDoc && (
              <button
                type="button"
                className="doc-ctx-item"
                style={{ color: 'var(--danger)' }}
                onClick={async () => {
                  closeDocMenu();
                  const ok = await dialog.confirm({
                    title: tx('删除文档', 'Delete Document'),
                    message: tx('确认删除《{{title}}》？', 'Delete "{{title}}"?', { title: d.title }),
                    confirmText: tx('确认删除', 'Delete'),
                    danger: true,
                  });
                  if (ok) await onDeleteDoc(d.id, dStorage);
                }}
              >
                <span className="doc-ctx-item-left"><Trash2 size={13} /> {tx('删除文档', 'Delete Doc')}</span>
              </button>
            )}
          </div>
        );
      })()}

      {kbBlankCtxMenu && (() => {
        const closeBlank = () => {
          setKbBlankCtxMenu(null);
          setKbBlankSubOpen(false);
        };
        const requireAuthIfWebGuest = () => {
          if ((webCloudOnly || targetStorage === 'cloud') && !cloudUser) {
            if (webCloudOnly) {
              dialog.toast(tx('网页端游客无法创建内容，请先登录 Holos 账号', 'Web guests cannot create items. Please sign in with Holos.'), 'warn');
            }
            onRequireAuth();
            return false;
          }
          return true;
        };
        const toggleExpandAll = (expandVal: boolean) => {
          const next: Record<string, boolean> = {};
          books.forEach((bk) => { next[bk.id] = expandVal; });
          collections.forEach((col) => { next[col.id] = expandVal; });
          setExpanded(next);
          saveExpandedBooksMap(next);
        };
        const subLeft = Math.min(kbBlankCtxMenu.x + 196, Math.max(8, window.innerWidth - 222));
        const subTop = Math.min(kbBlankCtxMenu.y, Math.max(8, window.innerHeight - 280));
        return (
          <>
          <div
            className="doc-ctx-menu"
            style={{ position: 'fixed', left: kbBlankCtxMenu.x, top: kbBlankCtxMenu.y, zIndex: 1200, minWidth: 204, maxHeight: 'calc(100vh - 28px)', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="doc-ctx-item"
              onMouseEnter={() => setKbBlankSubOpen(true)}
              onClick={() => setKbBlankSubOpen((v) => !v)}
            >
              <span className="doc-ctx-item-left"><FilePlus size={13} /> {tx('创建文档……', 'Create Document…')}</span>
              <ChevronRight size={13} style={{ color: 'var(--text-faint)' }} />
            </button>
            <div className="doc-ctx-sep" />
            <button
              type="button"
              className="doc-ctx-item"
              onClick={() => {
                closeBlank();
                if (webCloudOnly && !cloudUser) {
                  dialog.toast(tx('网页端游客无法新建书籍，请先登录 Holos 账号', 'Web guests cannot create books. Please sign in with Holos.'), 'warn');
                  onRequireAuth();
                  return;
                }
                setNewBookCollectionId('');
                setShowNewBook(true);
              }}
            >
              <span className="doc-ctx-item-left"><BookPlus size={13} /> {tx('新建书籍', 'New Book')}</span>
            </button>
            {onCreateCollection && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeBlank();
                  if (webCloudOnly && !cloudUser) {
                    dialog.toast(tx('网页端游客无法新建合集，请先登录 Holos 账号', 'Web guests cannot create collections. Please sign in with Holos.'), 'warn');
                    onRequireAuth();
                    return;
                  }
                  setShowNewCollection(true);
                }}
              >
                <span className="doc-ctx-item-left"><FolderPlus size={13} /> {tx('新建合集', 'New Collection')}</span>
              </button>
            )}
            <div className="doc-ctx-sep" />
            <button
              type="button"
              className="doc-ctx-item"
              onClick={() => {
                closeBlank();
                void handleTriggerLocalPreview();
              }}
            >
              <span className="doc-ctx-item-left"><Eye size={13} /> {tx('打开本地文件预览', 'Preview Local File')}</span>
            </button>
            <button
              type="button"
              className="doc-ctx-item"
              onClick={() => {
                closeBlank();
                if (multiSelect) {
                  setMultiSelect(false);
                  clearSelection();
                } else {
                  setMultiSelect(true);
                }
              }}
            >
              <span className="doc-ctx-item-left"><CheckSquare size={13} /> {multiSelect ? tx('退出多选模式', 'Exit Multi-Select') : tx('开启多选模式', 'Multi-Select Mode')}</span>
            </button>
            <button
              type="button"
              className="doc-ctx-item"
              onClick={() => {
                closeBlank();
                toggleExpandAll(true);
              }}
            >
              <span className="doc-ctx-item-left"><ChevronDown size={13} /> {tx('展开全部目录', 'Expand All')}</span>
            </button>
            <button
              type="button"
              className="doc-ctx-item"
              onClick={() => {
                closeBlank();
                toggleExpandAll(false);
              }}
            >
              <span className="doc-ctx-item-left"><ChevronRight size={13} /> {tx('折叠全部目录', 'Collapse All')}</span>
            </button>
            <button
              type="button"
              className="doc-ctx-item"
              onClick={() => {
                closeBlank();
                const next = !archivedOpen;
                setArchivedOpen(next);
                saveArchivedDrawerOpen(next);
              }}
            >
              <span className="doc-ctx-item-left"><Archive size={13} /> {archivedOpen ? tx('隐藏已归档区域', 'Hide Archived') : tx('显示已归档区域', 'Show Archived')}</span>
            </button>
            {onRefreshKB && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeBlank();
                  onRefreshKB();
                }}
              >
                <span className="doc-ctx-item-left"><RefreshCw size={13} /> {tx('刷新知识库', 'Refresh Library')}</span>
              </button>
            )}
          </div>
          {kbBlankSubOpen && (
            <div
              className="doc-ctx-menu"
              style={{ position: 'fixed', left: subLeft, top: subTop, zIndex: 1210, minWidth: 208 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeBlank();
                  if (!requireAuthIfWebGuest()) return;
                  onNewDoc('', targetStorage, '', 'markdown');
                }}
              >
                <span className="doc-ctx-item-left"><FileText size={13} /> {tx('常规文档 (.md)', 'Markdown (.md)')}</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeBlank();
                  if (!requireAuthIfWebGuest()) return;
                  onNewDoc('', targetStorage, '', 'plan');
                }}
              >
                <span className="doc-ctx-item-left"><CalendarDays size={13} /> {tx('计划表 (.plan.md)', 'Planner (.plan.md)')}</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeBlank();
                  if (!requireAuthIfWebGuest()) return;
                  onNewDoc('', targetStorage, '', 'fdoc');
                }}
              >
                <span className="doc-ctx-item-left"><ScrollText size={13} /> {tx('格式化文档 (.fdoc.md)', 'Formatted Doc (.fdoc.md)')}</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeBlank();
                  if (!requireAuthIfWebGuest()) return;
                  onNewDoc('', targetStorage, '', 'sheet');
                }}
              >
                <span className="doc-ctx-item-left"><Columns size={13} /> {tx('表格文档 (.sheet.md)', 'Sheet (.sheet.md)')}</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeBlank();
                  if (!requireAuthIfWebGuest()) return;
                  onNewDoc('', targetStorage, '', 'quotes');
                }}
              >
                <span className="doc-ctx-item-left"><Quote size={13} /> {tx('语录文档 (.quotes.md)', 'Quotes (.quotes.md)')}</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  closeBlank();
                  if (!requireAuthIfWebGuest()) return;
                  onNewDoc('', targetStorage, '', 'handwriting');
                }}
              >
                <span className="doc-ctx-item-left"><PenTool size={13} /> {tx('手写文档 (.lhw)', 'Handwriting (.lhw)')}</span>
              </button>
            </div>
          )}
          </>
        );
      })()}

      {moveTargetDocs && (() => {
        const storages = new Set(moveTargetDocs.map((d) => (webCloudOnly ? 'cloud' : d.storage || 'local')));
        const mixedStorage = storages.size > 1;
        const singleStorage = storages.size === 1 ? Array.from(storages)[0] : '';
        const candidateBooks = mixedStorage
          ? []
          : books.filter((b) => !b.archived && (webCloudOnly ? 'cloud' : b.storage || 'local') === singleStorage);
        const selectedTargetBook = candidateBooks.find((b) => b.id === moveBookChoice);
        const existingGroups = selectedTargetBook
          ? Array.from(
              new Set(
                docs
                  .filter((d) => d.book_id === selectedTargetBook.id && (d.group_name || '').trim())
                  .map((d) => (d.group_name || '').trim()),
              ),
            )
          : [];
        return (
          <div className="modal-backdrop">
            <div className="modal-card" style={{ width: 'min(440px, 92vw)' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <span className="modal-title">
                  {moveTargetDocs.length === 1
                    ? tx('移动《{{title}}》', 'Move "{{title}}"', { title: moveTargetDocs[0].title })
                    : tx('批量移动 {{count}} 篇文档', 'Move {{count}} Documents', { count: moveTargetDocs.length })}
                </span>
                <button className="btn btn-icon" disabled={batchBusy} onClick={() => setMoveTargetDocs(null)} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}><X size={16} /></button>
              </div>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {mixedStorage && (
                  <div className="badge" style={{ alignSelf: 'flex-start', fontSize: 11.5 }}>
                    {tx('所选文档同时包含本地与云端项，仅支持统一移出书籍至未归属，或请按存储范围分开移动', 'Mixed local & cloud selection can only be ungrouped, or move by storage scope separately.')}
                  </div>
                )}
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('目标书籍', 'Target Book')}</label>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('选择目标书籍', 'Select Target Book')}
                    value={moveBookChoice}
                    onChange={(e) => {
                      setMoveBookChoice(e.target.value);
                      if (e.target.value === '') setMoveGroupName('');
                    }}
                  >
                    {moveTargetDocs.length > 1 && <option value="__KEEP__">{tx('保持原所属书籍', 'Keep Current Book')}</option>}
                    <option value="">{tx('移出书籍（未归属文档）', 'Remove from Book (Standalone)')}</option>
                    {candidateBooks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </CustomSelect>
                </div>
                {moveBookChoice !== '' ? (
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                      {tx('目标分组（留空表示散篇章节，不填或保留则输入分组名）', 'Target group (leave empty for ungrouped chapters)')}
                    </label>
                    <input
                      className="input"
                      list="kb-move-group-list"
                      placeholder={tx('例如：第一章、核心笔记...', 'e.g., Chapter 1, Core Notes...')}
                      value={moveGroupName}
                      onChange={(e) => setMoveGroupName(e.target.value)}
                    />
                    <datalist id="kb-move-group-list">
                      {existingGroups.map((g) => (
                        <option key={g} value={g} />
                      ))}
                    </datalist>
                  </div>
                ) : onBatchMoveDocsToCollection && !mixedStorage && (
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                      {tx('所属合集（可选）', 'Target Collection (Optional)')}
                    </label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择目标合集', 'Select Target Collection')}
                      value={moveCollectionChoice}
                      onChange={(e) => setMoveCollectionChoice(e.target.value)}
                    >
                      <option value="">{tx('根目录（不放入合集）', 'Root (No Collection)')}</option>
                      {collections
                        .filter((c) => !c.archived && (webCloudOnly ? 'cloud' : c.storage || 'local') === singleStorage)
                        .map((c) => (
                          <option key={c.id} value={c.id}>{c.title}</option>
                        ))}
                    </CustomSelect>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                  <button type="button" className="btn" disabled={batchBusy} onClick={() => setMoveTargetDocs(null)}>
                    {tx('取消', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={batchBusy}
                    onClick={async () => {
                      setBatchBusy(true);
                      try {
                        if (moveBookChoice === '' && onBatchMoveDocsToCollection) {
                          await onBatchMoveDocsToCollection(moveTargetDocs, moveCollectionChoice);
                          setMoveTargetDocs(null);
                          setMoveCollectionChoice('');
                        } else if (onBatchMoveDocs) {
                          const targetBookArg = moveBookChoice === '__KEEP__' ? undefined : moveBookChoice;
                          const targetGroupArg = moveBookChoice === '' ? '' : moveGroupName.trim();
                          await onBatchMoveDocs(moveTargetDocs, targetBookArg, targetGroupArg);
                          setMoveTargetDocs(null);
                        }
                      } finally {
                        setBatchBusy(false);
                      }
                    }}
                  >
                    {batchBusy ? tx('移动中...', 'Moving...') : tx('确认移动', 'Confirm Move')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {batchRenameOpen && (
        <div className="modal-backdrop">
          <div
            className="modal-card"
            style={{ width: 'min(540px, 94vw)', maxHeight: '84vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
              <div className="modal-head">
                <span className="modal-title">
                  {tx('批量重命名（{{books}}{{docs}} 篇文档）', 'Batch Rename ({{books}}{{docs}} docs)', {
                    books: selectedBooks.length > 0 ? tx('{{n}} 本书籍 ', '{{n}} books, ', { n: selectedBooks.length }) : '',
                    docs: selectedDocs.length,
                  })}
                </span>
                <button className="btn btn-icon" disabled={batchBusy} onClick={() => setBatchRenameOpen(false)} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}><X size={16} /></button>
              </div>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input className="input" placeholder={tx('查找文本', 'Find text')} value={renameFind} onChange={(e) => setRenameFind(e.target.value)} />
                  <input className="input" placeholder={tx('替换为', 'Replace with')} value={renameReplace} onChange={(e) => setRenameReplace(e.target.value)} />
                  <input className="input" placeholder={tx('统一添加前缀', 'Add prefix')} value={renamePrefix} onChange={(e) => setRenamePrefix(e.target.value)} />
                  <input className="input" placeholder={tx('统一添加后缀', 'Add suffix')} value={renameSuffix} onChange={(e) => setRenameSuffix(e.target.value)} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-sm" onClick={applyPatternToRenameDrafts}>
                    {tx('应用规则预览到列表', 'Preview Pattern')}
                  </button>
                </div>
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, border: '1px solid var(--border)', borderRadius: 8, padding: 8 }}>
                  {selectedBooks.map((b) => {
                    const k = itemKey(b.storage, b.id);
                    return (
                      <div key={`rb_${k}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="badge" style={{ fontSize: 10.5, flexShrink: 0 }}>{tx('书籍', 'Book')}</span>
                        <input
                          className="input"
                          value={renameBookDrafts[k] ?? b.title}
                          onChange={(e) => setRenameBookDrafts((p) => ({ ...p, [k]: e.target.value }))}
                        />
                      </div>
                    );
                  })}
                  {selectedDocs.map((d) => {
                    const k = itemKey(d.storage, d.id);
                    return (
                      <div key={`rd_${k}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="badge badge-ok" style={{ fontSize: 10.5, flexShrink: 0 }}>{tx('文档', 'Doc')}</span>
                        <input
                          className="input"
                          value={renameDocDrafts[k] ?? d.title}
                          onChange={(e) => setRenameDocDrafts((p) => ({ ...p, [k]: e.target.value }))}
                        />
                      </div>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn" disabled={batchBusy} onClick={() => setBatchRenameOpen(false)}>
                    {tx('取消', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={batchBusy}
                    onClick={async () => {
                      setBatchBusy(true);
                      try {
                        const bookChanges = selectedBooks
                          .map((b) => ({ book: b, title: (renameBookDrafts[itemKey(b.storage, b.id)] ?? b.title).trim() }))
                          .filter((it) => it.title && it.title !== it.book.title);
                        const docChanges = selectedDocs
                          .map((d) => ({ doc: d, title: (renameDocDrafts[itemKey(d.storage, d.id)] ?? d.title).trim() }))
                          .filter((it) => it.title && it.title !== it.doc.title);
                        if (bookChanges.length > 0 && onBatchRenameBooks) {
                          await onBatchRenameBooks(bookChanges);
                        }
                        if (docChanges.length > 0 && onBatchRenameDocs) {
                          await onBatchRenameDocs(docChanges);
                        }
                        setBatchRenameOpen(false);
                      } finally {
                        setBatchBusy(false);
                      }
                    }}
                  >
                    {batchBusy ? tx('保存中...', 'Saving...') : tx('确认重命名', 'Confirm Rename')}
                  </button>
                </div>
              </div>
          </div>
        </div>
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

function cleanOutlineTitle(raw: string): string {
  return (raw || '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~]/g, '')
    .trim();
}

function measureTextareaCharYs(ta: HTMLTextAreaElement, text: string, charOffsets: number[]): number[] {
  if (charOffsets.length === 0) return [];
  const edMax = Math.max(0, ta.scrollHeight - ta.clientHeight);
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
  for (const off of charOffsets) {
    const safeOff = Math.max(prevChar, Math.min(off, text.length));
    if (safeOff > prevChar) {
      mirror.appendChild(document.createTextNode(text.slice(prevChar, safeOff)));
    }
    const sp = document.createElement('span');
    sp.textContent = '\u200b';
    mirror.appendChild(sp);
    spans.push(sp);
    prevChar = safeOff;
  }
  mirror.appendChild(document.createTextNode(text.slice(prevChar)));
  document.body.appendChild(mirror);
  const ys = spans.map((sp) => Math.max(0, Math.min(edMax, sp.offsetTop - padTop)));
  mirror.remove();
  return ys;
}

function findHeadingElementInContainer(
  container: HTMLElement,
  selector: string,
  headings: HeadingEntry[],
  targetIdx: number,
): HTMLElement | null {
  const domHeadings = Array.from(container.querySelectorAll(selector)).filter((el) => !el.closest('svg')) as HTMLElement[];
  if (domHeadings.length === 0) return null;
  if (domHeadings.length === headings.length && domHeadings[targetIdx]) {
    return domHeadings[targetIdx];
  }
  const target = headings[targetIdx];
  if (!target) return null;
  let domCursor = 0;
  for (let i = 0; i <= targetIdx; i++) {
    let matched: HTMLElement | null = null;
    for (let j = domCursor; j < domHeadings.length; j++) {
      const lvl = Number(domHeadings[j].tagName.slice(1));
      if (lvl === headings[i].level) {
        matched = domHeadings[j];
        domCursor = j + 1;
        break;
      }
    }
    if (i === targetIdx && matched) return matched;
  }
  const wantedClean = cleanOutlineTitle(target.title);
  return domHeadings.find((el) => (el.textContent || '').trim() === wantedClean) || domHeadings[targetIdx] || null;
}

interface EditorProps {
  doc: Document | null;
  books: Book[];
  allDocs: DocSummary[];
  accountKey?: string;
  cloudUser?: CloudUser | null;
  isReadingActive?: boolean;
  theme: 'dark' | 'light';
  canRevealLocal: boolean;
  webCloudOnly?: boolean;
  visualEditorEnabled?: boolean;
  archivePolicy?: ArchivePolicy;
  syncedSplitPct?: number;
  onSplitCommit?: (pct: number) => void;
  onSave: (id: string, bookId: string, groupName: string, title: string, path: string, content: string, storage: 'local' | 'cloud') => Promise<boolean | void>;
  onDelete: (id: string, storage: 'local' | 'cloud') => Promise<void>;
  onToggleArchive?: (id: string, archived: boolean, storage?: 'local' | 'cloud') => Promise<void>;
  onRevealDoc: (doc: Document) => void;
  onSyncDocStorage?: (doc: Document, target: 'local' | 'cloud') => Promise<void>;
  onReferenceInChat: (doc: Document) => void;
  onAskAssistant?: (prompt: string, doc?: Document, featureKey?: 'doc_context' | 'assistant') => void;
  onOpenToolWithDoc?: (toolId: 'quiz' | 'doc_convert' | 'resume' | 'planner', doc: Document) => void;
  onConvertHandwritingToMarkdown?: (mdTitle: string, markdown: string) => Promise<void> | void;
  quizEnabled?: boolean;
  onEditDiagramInWorkbench?: (target: DiagramEditTarget) => void;
  onCalculateFormulaInWorkbench?: (latex: string) => void;
  onShareDoc?: (doc: Document) => void;
  myShares?: ShareItem[];
  shareItemsById?: Map<string, ShareItem>;
  syncingDocShare?: boolean;
  onSyncDocFromShare?: (doc: Document) => Promise<void>;
  onPushDocShareUpdate?: (doc: Document, share: ShareItem) => Promise<void>;
  onManageDocPassword?: (doc: Document, mode: 'unlock' | 'set' | 'remove' | 'relock') => void;
  onOpenReadingInfo?: (target: ReadingInfoTarget) => void;
  onReadingStatusChange?: (statusText: string) => void;
  immersiveEligible?: boolean;
  immersiveActive?: boolean;
  immersiveExitSeq?: number;
  onEnterImmersive?: () => void;
  mobileShowBack?: boolean;
  onMobileBack?: () => void;
  onOpenWikiLink: (target: string) => void;
  uiVis?: UIVisibilityConfig;
}

function isCoarseOrMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)').matches ||
    window.innerWidth <= 900 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''),
  );
}

function isPointInRectWithPad(x: number, y: number, r: DOMRect, padX = 12, padY = 8): boolean {
  return (
    (r.width > 0 || r.height > 0) &&
    x >= r.left - padX &&
    x <= r.right + padX &&
    y >= r.top - padY &&
    y <= r.bottom + padY
  );
}

function isTextareaPointOnText(textarea: HTMLTextAreaElement, clientX: number, clientY: number): boolean {
  const val = textarea.value;
  if (!val || !/\S/.test(val)) return false;
  const taRect = textarea.getBoundingClientRect();
  if (clientX < taRect.left || clientX > taRect.right || clientY < taRect.top || clientY > taRect.bottom) {
    return false;
  }
  const cs = window.getComputedStyle(textarea);
  const mirror = document.createElement('div');
  mirror.style.position = 'fixed';
  mirror.style.left = '0px';
  mirror.style.top = '0px';
  mirror.style.visibility = 'hidden';
  mirror.style.pointerEvents = 'none';
  mirror.style.zIndex = '-9999';
  mirror.style.margin = '0';
  mirror.style.boxSizing = 'border-box';
  mirror.style.width = `${textarea.clientWidth}px`;
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.wordBreak = cs.wordBreak || 'normal';
  mirror.style.overflowWrap = cs.overflowWrap || 'break-word';
  mirror.style.fontFamily = cs.fontFamily;
  mirror.style.fontSize = cs.fontSize;
  mirror.style.fontWeight = cs.fontWeight;
  mirror.style.fontStyle = cs.fontStyle;
  mirror.style.lineHeight = cs.lineHeight;
  mirror.style.letterSpacing = cs.letterSpacing;
  mirror.style.wordSpacing = cs.wordSpacing;
  mirror.style.tabSize = cs.tabSize;
  mirror.style.paddingTop = cs.paddingTop;
  mirror.style.paddingRight = cs.paddingRight;
  mirror.style.paddingBottom = cs.paddingBottom;
  mirror.style.paddingLeft = cs.paddingLeft;
  const tn = document.createTextNode(val);
  mirror.appendChild(tn);
  document.body.appendChild(mirror);
  try {
    const mRect = mirror.getBoundingClientRect();
    const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
    const borderTop = parseFloat(cs.borderTopWidth) || 0;
    const targetX = mRect.left + (clientX - taRect.left - borderLeft) + textarea.scrollLeft;
    const targetY = mRect.top + (clientY - taRect.top - borderTop) + textarea.scrollTop;
    const probe = document.createRange();
    let lo = 0;
    let hi = val.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      probe.setStart(tn, mid);
      probe.setEnd(tn, mid + 1);
      const r = probe.getBoundingClientRect();
      if (r.bottom < targetY - 8) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    const startIdx = Math.max(0, lo - 180);
    const endIdx = Math.min(val.length - 1, lo + 180);
    for (let i = startIdx; i <= endIdx; i += 1) {
      if (/\s/.test(val[i])) continue;
      probe.setStart(tn, i);
      probe.setEnd(tn, i + 1);
      const rects = probe.getClientRects();
      for (let j = 0; j < rects.length; j += 1) {
        if (isPointInRectWithPad(targetX, targetY, rects[j], 12, 8)) {
          return true;
        }
      }
    }
    return false;
  } finally {
    mirror.remove();
  }
}

function isDomContainerPointOnText(container: HTMLElement, clientX: number, clientY: number): boolean {
  const hitEl = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
  if (!hitEl || !container.contains(hitEl)) return false;
  if (hitEl.closest('img, [data-diagram-lang], svg, hr, video, audio')) return false;
  let node: Node | null = null;
  let offset = 0;
  const docAny = document as unknown as {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  if (typeof document.caretRangeFromPoint === 'function') {
    const cr = document.caretRangeFromPoint(clientX, clientY);
    if (cr) {
      node = cr.startContainer;
      offset = cr.startOffset;
    }
  } else if (typeof docAny.caretPositionFromPoint === 'function') {
    const cp = docAny.caretPositionFromPoint(clientX, clientY);
    if (cp) {
      node = cp.offsetNode;
      offset = cp.offset;
    }
  }
  if (!node || node.nodeType !== Node.TEXT_NODE || !container.contains(node)) return false;
  const txt = node.textContent || '';
  if (!/\S/.test(txt)) return false;
  const candidates: Array<[number, number]> = [];
  if (offset > 0) candidates.push([offset - 1, offset]);
  if (offset < txt.length) candidates.push([offset, offset + 1]);
  const r = document.createRange();
  for (const [s, e] of candidates) {
    if (!/\S/.test(txt.slice(s, e))) continue;
    r.setStart(node, s);
    r.setEnd(node, e);
    const rects = r.getClientRects();
    for (let i = 0; i < rects.length; i += 1) {
      if (isPointInRectWithPad(clientX, clientY, rects[i], 12, 8)) {
        return true;
      }
    }
  }
  return false;
}

export const KnowledgeEditorPane: React.FC<EditorProps> = ({
  doc,
  books,
  allDocs,
  accountKey = 'guest',
  cloudUser = null,
  isReadingActive = true,
  theme,
  canRevealLocal,
  webCloudOnly,
  visualEditorEnabled = true,
  archivePolicy = DEFAULT_ARCHIVE_POLICY,
  syncedSplitPct,
  onSplitCommit,
  onSave,
  onDelete,
  onToggleArchive,
  onRevealDoc,
  onSyncDocStorage,
  onReferenceInChat,
  onAskAssistant,
  onOpenToolWithDoc,
  onConvertHandwritingToMarkdown,
  quizEnabled = true,
  onEditDiagramInWorkbench,
  onCalculateFormulaInWorkbench,
  onShareDoc,
  myShares = [],
  shareItemsById,
  syncingDocShare,
  onSyncDocFromShare,
  onPushDocShareUpdate,
  onManageDocPassword,
  onOpenReadingInfo,
  onReadingStatusChange,
  immersiveEligible = false,
  immersiveActive = false,
  immersiveExitSeq = 0,
  onEnterImmersive,
  mobileShowBack,
  onMobileBack,
  onOpenWikiLink,
  uiVis,
}) => {
  const dialog = useDialog();
  const resolveDefaultViewMode = (): EditorViewMode => {
    const saved = loadEditorViewMode();
    if (saved) return saved;
    return typeof window !== 'undefined' && window.innerWidth <= 900 ? 'preview' : 'split';
  };
  const [viewMode, setViewMode] = useState<EditorViewMode>(resolveDefaultViewMode);
  const userPickedViewModeRef = useRef(false);
  const changeViewMode = useCallback((mode: EditorViewMode) => {
    userPickedViewModeRef.current = true;
    saveEditorViewMode(mode);
    setViewMode(mode);
  }, []);
  useEffect(() => {
    if (userPickedViewModeRef.current) return;
    const saved = loadEditorViewMode();
    if (saved) setViewMode(saved);
  }, [accountKey]);
  useEffect(() => {
    const dp = doc?.path || '';
    if (hasSheetDocSuffix(dp)) {
      setViewMode('visual');
    } else if (hasQuotesDocSuffix(dp)) {
      setViewMode('preview');
    }
  }, [doc?.id, doc?.path]);
  // mobile meta moved into action toolbar
  const [syncScrollLocked, setSyncScrollLocked] = useState<boolean>(() => localStorage.getItem('logos_editor_sync_lock') !== '0');
  const [bookId, setBookId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [title, setTitle] = useState('');
  const [path, setPath] = useState('');
  const [content, setContent] = useState('');
  const deferredContent = useDeferredValue(content);
  const contentRef = useRef(content);
  contentRef.current = content;
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const lastTypingSnapTimeRef = useRef(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const mobileMoreRef = useRef<HTMLDivElement>(null);
  const [versions, setVersions] = useState<DocVersion[]>([]);
  const [splitPct, setSplitPct] = useState<number>(() => Number(localStorage.getItem('logos_editor_split') || 50));
  const [outlineOpen, setOutlineOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('logos_doc_outline_open');
      if (saved === '0' || saved === '1') return saved === '1';
    } catch {}
    return typeof window === 'undefined' ? true : window.innerWidth > 768;
  });
  const [activeOutlineIdx, setActiveOutlineIdx] = useState<number>(0);
  const outlineHeadings = useMemo(() => extractMarkdownHeadings(deferredContent), [deferredContent]);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    source: 'editor' | 'visual' | 'preview';
    selectedText: string;
    selStart: number;
    selEnd: number;
    diagramTarget?: DiagramEditTarget;
    formulaLatex?: string;
  } | null>(null);
  const [subMenu, setSubMenu] = useState<{ kind: 'insert' | 'translate' | 'phonetic'; x: number; y: number } | null>(null);
  const [thirdMenu, setThirdMenu] = useState<{ kind: 'translate-free' | 'translate-ai'; x: number; y: number } | null>(null);
  const [lingBubble, setLingBubble] = useState<ActiveLinguisticsBubble | null>(null);
  const lingTargetRef = useRef<{
    source: 'editor' | 'visual' | 'preview';
    selectedText: string;
    selStart: number;
    selEnd: number;
    isGlobal: boolean;
  } | null>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const visualEditorRef = useRef<VisualMarkdownEditorHandle>(null);
  const lhwEditorRef = useRef<HandwritingDocEditorHandle>(null);
  const [lhwHist, setLhwHist] = useState<{ canUndo: boolean; canRedo: boolean }>({ canUndo: false, canRedo: false });
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const visualScrollRef = useRef<HTMLDivElement>(null);
  const ctxMenuRef = useRef<HTMLDivElement>(null);
  const ctxSubMenuRef = useRef<HTMLDivElement>(null);
  const ctxThirdMenuRef = useRef<HTMLDivElement>(null);
  const insertAnchorRef = useRef<HTMLDivElement>(null);
  const translateAnchorRef = useRef<HTMLDivElement>(null);
  const phoneticAnchorRef = useRef<HTMLDivElement>(null);
  const translateFreeAnchorRef = useRef<HTMLDivElement>(null);
  const translateAiAnchorRef = useRef<HTMLDivElement>(null);
  const subCloseTimerRef = useRef<number | null>(null);
  const thirdCloseTimerRef = useRef<number | null>(null);
  const anchorsRef = useRef<ScrollAnchor[]>([]);
  const anchorMetaRef = useRef<{ w: number; sh: number; ph: number; contentLen: number }>({ w: 0, sh: 0, ph: 0, contentLen: -1 });
  const syncBlockRef = useRef<'editor' | 'preview' | null>(null);
  const syncClearTimerRef = useRef<number | null>(null);
  const prevLoadedDocKeyRef = useRef<string>('');
  const prevBaseUpdatedRef = useRef<string>('');
  const dirtyRef = useRef<boolean>(dirty);
  dirtyRef.current = dirty;
  const pendingDraftRef = useRef<{ docKey: string; rec: DocDraftRecord } | null>(null);
  const draftFlushTimerRef = useRef<number | null>(null);
  const scrollSaveTimerRef = useRef<number | null>(null);
  const restoringScrollRef = useRef<boolean>(false);
  const ignoreScrollUntilRef = useRef<number>(0);
  const dirtyScrollModesRef = useRef<Set<'editor' | 'preview' | 'visual'>>(new Set());
  const reapplyScrollRef = useRef<(() => void) | null>(null);
  const lastDocTouchRef = useRef<{ ts: number; x: number; y: number; source: 'editor' | 'visual' | 'preview' } | null>(null);
  const pendingTouchSelRef = useRef<{
    source: 'editor' | 'visual' | 'preview';
    armedAt: number;
    initialKey: string;
    sawInitialWord: boolean;
  } | null>(null);
  const touchSelTimerRef = useRef<number | null>(null);
  const handleVisualReady = useCallback(() => {
    reapplyScrollRef.current?.();
  }, []);

  const activeDocKey = doc ? makeDocMemoryKey(doc.id, doc.storage || 'local') : '';
  const activeDocKeyRef = useRef<string>(activeDocKey);
  activeDocKeyRef.current = activeDocKey;

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onDown = (ev: MouseEvent | TouchEvent) => {
      if (mobileMoreRef.current && !mobileMoreRef.current.contains(ev.target as Node)) {
        setMobileMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [mobileMoreOpen]);

  const flushPendingDraft = useCallback(() => {
    if (draftFlushTimerRef.current) {
      window.clearTimeout(draftFlushTimerRef.current);
      draftFlushTimerRef.current = null;
    }
    const pending = pendingDraftRef.current;
    if (!pending) return;
    pendingDraftRef.current = null;
    saveDocDraft(pending.docKey, pending.rec);
  }, []);

  const normalizeForDirtyCheck = useCallback((raw: string, docPath?: string): string => {
    const norm = String(raw || '').replace(/\r\n/g, '\n');
    if (hasHandwritingDocSuffix(docPath)) {
      try {
        const obj = JSON.parse(norm);
        if (obj && typeof obj === 'object' && obj.meta && typeof obj.meta === 'object') {
          const { updated_at: _omit, ...restMeta } = obj.meta;
          return JSON.stringify({ ...obj, meta: restMeta });
        }
      } catch {
        // fall through
      }
    }
    if (hasSheetDocSuffix(docPath)) {
      // Ignore pure active-tab viewing state when checking substantive changes
      return norm.replace(/(@sheet\b[^\n]*?)\s+active="[^"]*"/i, '$1');
    }
    return norm;
  }, []);

  const computeIsDirty = useCallback(
    (nextBook: string, nextGroup: string, nextContent: string): boolean => {
      if (!doc) return false;
      const docPath = doc.path || path;
      return (
        nextBook !== (doc.book_id || '') ||
        (nextBook ? nextGroup.trim() : '') !== (doc.group_name || '').trim() ||
        normalizeForDirtyCheck(nextContent, docPath) !== normalizeForDirtyCheck(doc.content || '', docPath)
      );
    },
    [doc, path, normalizeForDirtyCheck],
  );

  const scheduleDraftPersistence = useCallback(
    (nextBook: string, nextGroup: string, nextContent: string) => {
      if (!doc) return;
      const docKey = makeDocMemoryKey(doc.id, doc.storage || 'local');
      const isCleanMatch = !computeIsDirty(nextBook, nextGroup, nextContent);
      setDirty(!isCleanMatch);
      if (isCleanMatch) {
        if (draftFlushTimerRef.current) {
          window.clearTimeout(draftFlushTimerRef.current);
          draftFlushTimerRef.current = null;
        }
        pendingDraftRef.current = null;
        clearDocDraft(docKey);
        return;
      }
      pendingDraftRef.current = {
        docKey,
        rec: {
          bookId: nextBook,
          groupName: nextGroup,
          content: nextContent,
          baseUpdatedAt: doc.updated_at || '',
          updatedAtMs: Date.now(),
        },
      };
      if (draftFlushTimerRef.current) {
        window.clearTimeout(draftFlushTimerRef.current);
      }
      draftFlushTimerRef.current = window.setTimeout(() => {
        draftFlushTimerRef.current = null;
        const cur = pendingDraftRef.current;
        if (cur) {
          pendingDraftRef.current = null;
          saveDocDraft(cur.docKey, cur.rec);
        }
      }, 180);
    },
    [doc, computeIsDirty],
  );

  const captureDocScrollNow = useCallback((docKey: string, allowAll = false) => {
    if (!docKey || restoringScrollRef.current) return;
    const patch: Partial<{ editorTop: number; previewTop: number; visualTop: number; ratio: number }> = {};
    const dirtySet = dirtyScrollModesRef.current;
    const ta = editorRef.current;
    if (ta && ta.offsetParent && ta.scrollHeight > ta.clientHeight + 2 && (allowAll || dirtySet.has('editor'))) {
      patch.editorTop = ta.scrollTop;
      const max = Math.max(0, ta.scrollHeight - ta.clientHeight);
      if (max > 0) patch.ratio = ta.scrollTop / max;
    }
    const pv = previewScrollRef.current;
    if (pv && pv.offsetParent && pv.scrollHeight > pv.clientHeight + 2 && (allowAll || dirtySet.has('preview'))) {
      patch.previewTop = pv.scrollTop;
      const max = Math.max(0, pv.scrollHeight - pv.clientHeight);
      if (max > 0) patch.ratio = pv.scrollTop / max;
    }
    const vs = visualScrollRef.current;
    if (vs && vs.offsetParent && vs.scrollHeight > vs.clientHeight + 2 && (allowAll || dirtySet.has('visual'))) {
      patch.visualTop = vs.scrollTop;
      const max = Math.max(0, vs.scrollHeight - vs.clientHeight);
      if (max > 0) patch.ratio = vs.scrollTop / max;
    }
    if (Object.keys(patch).length > 0) {
      saveDocScroll(docKey, patch);
    }
  }, []);

  const cloudUserRef = useRef<CloudUser | null>(cloudUser);
  cloudUserRef.current = cloudUser;
  const isReadingActiveRef = useRef<boolean>(isReadingActive);
  isReadingActiveRef.current = isReadingActive;
  const immersiveEligibleRef = useRef<boolean>(immersiveEligible);
  immersiveEligibleRef.current = immersiveEligible;
  const immersiveActiveRef = useRef<boolean>(immersiveActive);
  immersiveActiveRef.current = immersiveActive;
  const onEnterImmersiveRef = useRef(onEnterImmersive);
  onEnterImmersiveRef.current = onEnterImmersive;
  const kbEditorRootRef = useRef<HTMLDivElement>(null);
  const docFocusedRef = useRef<boolean>(false);
  const lastDocFocusActivityRef = useRef<number>(Date.now());
  const immersiveScrollAnchorRef = useRef<{ docId: string; mode: EditorViewMode; top: number | null }>({
    docId: '',
    mode: 'split',
    top: null,
  });
  const ctxMenuOpenRef = useRef<boolean>(false);
  ctxMenuOpenRef.current = Boolean(ctxMenu || subMenu || thirdMenu || lingBubble);
  const lastUserActivityRef = useRef<number>(Date.now());
  const bookDocsMetaRef = useRef<{ bookId: string; totalChapters: number; chapterIdx: number }>({
    bookId: '',
    totalChapters: 0,
    chapterIdx: 0,
  });

  useEffect(() => {
    if (!doc?.book_id) {
      bookDocsMetaRef.current = { bookId: '', totalChapters: 0, chapterIdx: 0 };
      return;
    }
    const dStorage = doc.storage || 'local';
    const bObj = books.find((b) => b.id === doc.book_id && (b.storage || 'local') === dStorage);
    const sameBook = allDocs.filter((d) => d.book_id === doc.book_id && (d.storage || 'local') === dStorage);
    const { orderedAll } = bObj ? groupAndOrderBookDocs(bObj, sameBook) : { orderedAll: sameBook };
    const idx = orderedAll.findIndex((d) => d.id === doc.id);
    bookDocsMetaRef.current = {
      bookId: doc.book_id,
      totalChapters: orderedAll.length,
      chapterIdx: idx >= 0 ? idx : 0,
    };
  }, [doc?.id, doc?.book_id, doc?.storage, books, allDocs]);

  const computeCurrentDocProgress = useCallback((): number => {
    const pickContainer = (): HTMLElement | null => {
      if (viewMode === 'preview') return previewScrollRef.current;
      if (viewMode === 'visual') return visualScrollRef.current;
      if (viewMode === 'edit') return editorRef.current;
      const pv = previewScrollRef.current;
      if (pv && pv.offsetParent) return pv;
      return editorRef.current;
    };
    const el = pickContainer();
    if (!el || !el.offsetParent) return 0;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 16) return 100;
    return Math.min(100, Math.max(0, Math.round((el.scrollTop / maxScroll) * 100)));
  }, [viewMode]);

  const emitReadingStatusLine = useCallback(() => {
    if (!onReadingStatusChange) return;
    if (!doc?.id) {
      onReadingStatusChange('');
      return;
    }
    const words = countReadableWords(contentRef.current || '');
    const wpm = loadReadingPrefs(null, accountKey).words_per_minute;
    const estMin = estimateReadingMinutes(words, wpm);
    const rec = getReadingRecord('doc', doc.id, accountKey);
    const pct = Math.max(rec?.progress_pct || 0, computeCurrentDocProgress());
    const secs = rec?.read_seconds || 0;
    onReadingStatusChange(formatImmersiveStatusText(words, pct, estMin, secs));
  }, [doc?.id, accountKey, onReadingStatusChange, computeCurrentDocProgress]);

  useEffect(() => {
    emitReadingStatusLine();
  }, [emitReadingStatusLine, content, doc?.id]);

  useEffect(() => {
    const onChanged = () => emitReadingStatusLine();
    window.addEventListener(READING_INSIGHTS_CHANGED_EVENT, onChanged);
    window.addEventListener('logos-reading-prefs-changed', onChanged);
    return () => {
      window.removeEventListener(READING_INSIGHTS_CHANGED_EVENT, onChanged);
      window.removeEventListener('logos-reading-prefs-changed', onChanged);
    };
  }, [emitReadingStatusLine]);

  // Passive reading time + progress accumulator
  useEffect(() => {
    if (!doc?.id) return;
    const blockedByLock =
      Boolean(doc.locked) ||
      (isDocEffectivelyArchived(doc, books) && !archivePolicy.allow_read_edit);
    if (blockedByLock) return;

    lastUserActivityRef.current = Date.now();
    const markActivity = () => {
      lastUserActivityRef.current = Date.now();
    };
    window.addEventListener('mousemove', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity, { passive: true });
    window.addEventListener('touchstart', markActivity, { passive: true });
    window.addEventListener('wheel', markActivity, { passive: true });

    const docId = doc.id;
    const meta = bookDocsMetaRef.current;
    // Initial scroll progress snapshot shortly after layout settles
    const initTimer = window.setTimeout(() => {
      if (!isReadingActiveRef.current) return;
      const docPct = computeCurrentDocProgress();
      const bookPct =
        meta.bookId && meta.totalChapters > 0
          ? Math.round(((meta.chapterIdx + docPct / 100) / meta.totalChapters) * 100)
          : undefined;
      recordReadingActivity({
        docId,
        bookId: meta.bookId || undefined,
        docProgressPct: docPct,
        bookProgressPct: bookPct,
        deltaSeconds: 0,
        chapterIdx: meta.chapterIdx + 1,
        accountKey,
        cloudUser: cloudUserRef.current,
      });
    }, 650);

    const tickTimer = window.setInterval(() => {
      if (!isReadingActiveRef.current || document.visibilityState !== 'visible') return;
      if (Date.now() - lastUserActivityRef.current > 120000) return;
      const docPct = computeCurrentDocProgress();
      const m = bookDocsMetaRef.current;
      const bookPct =
        m.bookId && m.totalChapters > 0
          ? Math.round(((m.chapterIdx + docPct / 100) / m.totalChapters) * 100)
          : undefined;
      recordReadingActivity({
        docId,
        bookId: m.bookId || undefined,
        docProgressPct: docPct,
        bookProgressPct: bookPct,
        deltaSeconds: 1,
        chapterIdx: m.chapterIdx + 1,
        accountKey,
        cloudUser: cloudUserRef.current,
      });
    }, 1000);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingReadingProgress(Boolean(!IS_PORTABLE_EDITION && cloudUserRef.current));
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(tickTimer);
      window.removeEventListener('mousemove', markActivity);
      window.removeEventListener('keydown', markActivity);
      window.removeEventListener('touchstart', markActivity);
      window.removeEventListener('wheel', markActivity);
      document.removeEventListener('visibilitychange', onVisibility);
      void flushPendingReadingProgress(Boolean(!IS_PORTABLE_EDITION && cloudUserRef.current));
    };
  }, [doc?.id, doc?.locked, books, archivePolicy.allow_read_edit, accountKey, computeCurrentDocProgress]);

  const getActiveScrollElement = useCallback((): HTMLElement | null => {
    if (viewMode === 'preview') return previewScrollRef.current;
    if (viewMode === 'visual') return visualScrollRef.current;
    if (viewMode === 'edit') return editorRef.current;
    const pv = previewScrollRef.current;
    if (pv && pv.offsetParent) return pv;
    return editorRef.current;
  }, [viewMode]);

  const immersiveReadyAtRef = useRef<number>(Date.now() + 3000);

  useEffect(() => {
    const el = getActiveScrollElement();
    immersiveScrollAnchorRef.current = {
      docId: doc?.id || '',
      mode: viewMode,
      top: el ? el.scrollTop : null,
    };
    docFocusedRef.current = false;
    lastDocFocusActivityRef.current = Date.now();
    immersiveReadyAtRef.current = Date.now() + 3000;
  }, [doc?.id, viewMode, immersiveExitSeq, getActiveScrollElement]);

  // Relaxed dwell trigger: enter immersive reading only on mobile after 35s of calm focused reading
  useEffect(() => {
    const onGlobalActivity = (ev: Event) => {
      const root = kbEditorRootRef.current;
      const target = ev.target as Node | null;
      if (root && target && root.contains(target)) {
        docFocusedRef.current = true;
        lastDocFocusActivityRef.current = Date.now();
      } else if (ev.type === 'focusin' || ev.type === 'pointerdown') {
        docFocusedRef.current = false;
      }
    };
    document.addEventListener('focusin', onGlobalActivity, true);
    document.addEventListener('pointerdown', onGlobalActivity, true);
    document.addEventListener('touchstart', onGlobalActivity, true);
    document.addEventListener('touchmove', onGlobalActivity, true);
    document.addEventListener('keydown', onGlobalActivity, true);

    const dwellTimer = window.setInterval(() => {
      if (!immersiveEligibleRef.current || immersiveActiveRef.current || !isReadingActiveRef.current) return;
      if (ctxMenuOpenRef.current || !docFocusedRef.current) return;
      if (Date.now() < immersiveReadyAtRef.current) return;
      if (editorRef.current && document.activeElement === editorRef.current) return;
      if (Date.now() - lastDocFocusActivityRef.current >= 35000) {
        onEnterImmersiveRef.current?.();
      }
    }, 1000);

    return () => {
      window.clearInterval(dwellTimer);
      document.removeEventListener('focusin', onGlobalActivity, true);
      document.removeEventListener('pointerdown', onGlobalActivity, true);
      document.removeEventListener('touchstart', onGlobalActivity, true);
      document.removeEventListener('touchmove', onGlobalActivity, true);
      document.removeEventListener('keydown', onGlobalActivity, true);
    };
  }, []);

  const scheduleScrollSave = useCallback((kind: 'editor' | 'preview' | 'visual') => {
    lastUserActivityRef.current = Date.now();
    lastDocFocusActivityRef.current = Date.now();
    if (restoringScrollRef.current || performance.now() < ignoreScrollUntilRef.current) return;
    dirtyScrollModesRef.current.add(kind);
    const key = activeDocKeyRef.current;
    if (!key) return;
    if (
      immersiveEligibleRef.current &&
      !immersiveActiveRef.current &&
      !ctxMenuOpenRef.current &&
      doc?.id &&
      Date.now() >= immersiveReadyAtRef.current
    ) {
      const scrollEl =
        kind === 'preview'
          ? previewScrollRef.current
          : kind === 'visual'
          ? visualScrollRef.current
          : editorRef.current;
      if (scrollEl) {
        const curTop = scrollEl.scrollTop;
        const anchor = immersiveScrollAnchorRef.current;
        if (anchor.docId !== doc.id || anchor.mode !== viewMode || anchor.top === null) {
          immersiveScrollAnchorRef.current = { docId: doc.id, mode: viewMode, top: curTop };
        } else if (curTop < anchor.top) {
          anchor.top = curTop;
        } else if (curTop >= 200 && curTop - anchor.top >= 560) {
          anchor.top = curTop;
          onEnterImmersiveRef.current?.();
        }
      }
    }
    if (scrollSaveTimerRef.current) window.clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = window.setTimeout(() => {
      scrollSaveTimerRef.current = null;
      captureDocScrollNow(key);
      if (doc?.id && isReadingActiveRef.current) {
        const docPct = computeCurrentDocProgress();
        const m = bookDocsMetaRef.current;
        const bookPct =
          m.bookId && m.totalChapters > 0
            ? Math.round(((m.chapterIdx + docPct / 100) / m.totalChapters) * 100)
            : undefined;
        recordReadingActivity({
          docId: doc.id,
          bookId: m.bookId || undefined,
          docProgressPct: docPct,
          bookProgressPct: bookPct,
          deltaSeconds: 0,
          chapterIdx: m.chapterIdx + 1,
          accountKey,
          cloudUser: cloudUserRef.current,
        });
      }
    }, 120);
  }, [captureDocScrollNow, doc?.id, accountKey, computeCurrentDocProgress]);

  useEffect(() => {
    const onBeforeUnload = () => {
      flushPendingDraft();
      if (activeDocKeyRef.current) captureDocScrollNow(activeDocKeyRef.current);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      onBeforeUnload();
    };
  }, [flushPendingDraft, captureDocScrollNow]);

  useEffect(() => {
    if (typeof syncedSplitPct === 'number' && syncedSplitPct >= 22 && syncedSplitPct <= 78) {
      setSplitPct(syncedSplitPct);
    }
  }, [syncedSplitPct]);

  const resetEditorHistory = useCallback(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    lastTypingSnapTimeRef.current = 0;
    setHistoryVersion((n) => n + 1);
  }, []);

  const pushUndoSnapshot = useCallback((prevText: string) => {
    const stack = undoStackRef.current;
    if (stack.length > 0 && stack[stack.length - 1] === prevText) {
      redoStackRef.current = [];
      return;
    }
    stack.push(prevText);
    if (stack.length > 80) stack.shift();
    redoStackRef.current = [];
    setHistoryVersion((n) => n + 1);
  }, []);

  const applyContentWithHistory = useCallback(
    (nextContent: string, bId = bookId, gName = groupName) => {
      const prevText = contentRef.current;
      if (nextContent === prevText) return;
      pushUndoSnapshot(prevText);
      setContent(nextContent);
      contentRef.current = nextContent;
      scheduleDraftPersistence(bId, gName, nextContent);
    },
    [bookId, groupName, pushUndoSnapshot, scheduleDraftPersistence],
  );
  const { tx } = useI18n();

  const handleUndo = useCallback(() => {
    if (viewMode === 'visual' && visualEditorRef.current?.undo()) {
      dialog.toast(tx('已撤销修改', 'Undid change'), 'info');
      return;
    }
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const prev = stack.pop()!;
    redoStackRef.current.push(contentRef.current);
    setContent(prev);
    contentRef.current = prev;
    scheduleDraftPersistence(bookId, groupName, prev);
    setHistoryVersion((n) => n + 1);
  }, [bookId, dialog, groupName, scheduleDraftPersistence, tx, viewMode]);

  const handleRedo = useCallback(() => {
    if (viewMode === 'visual' && visualEditorRef.current?.redo()) {
      dialog.toast(tx('已重做修改', 'Redid change'), 'info');
      return;
    }
    const rStack = redoStackRef.current;
    if (rStack.length === 0) return;
    const next = rStack.pop()!;
    undoStackRef.current.push(contentRef.current);
    setContent(next);
    contentRef.current = next;
    scheduleDraftPersistence(bookId, groupName, next);
    setHistoryVersion((n) => n + 1);
  }, [bookId, dialog, groupName, scheduleDraftPersistence, viewMode]);

  useEffect(() => {
    if (!doc) return;
    const onGlobalKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      const target = e.target as HTMLElement | null;
      const inOtherInput =
        target &&
        (target.tagName === 'INPUT' || (target.tagName === 'TEXTAREA' && target !== editorRef.current));
      if (inOtherInput) return;
      if (viewMode === 'visual' && target?.closest('.ProseMirror')) return;
      const isRedo = key === 'y' || (key === 'z' && e.shiftKey);
      if (isRedo && redoStackRef.current.length > 0) {
        e.preventDefault();
        handleRedo();
      } else if (!isRedo && undoStackRef.current.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [doc, handleRedo, handleUndo, viewMode]);

  useEffect(() => {
    if (!doc) {
      prevLoadedDocKeyRef.current = '';
      prevBaseUpdatedRef.current = '';
      return;
    }
    const docKey = makeDocMemoryKey(doc.id, doc.storage || 'local');
    const isNewDoc = prevLoadedDocKeyRef.current !== docKey;
    const updatedAt = doc.updated_at || '';

    if (isNewDoc) {
      flushPendingDraft();
      prevLoadedDocKeyRef.current = docKey;
      prevBaseUpdatedRef.current = updatedAt;
      const draft = getDocDraft(docKey);
      const hasUsefulDraft =
        !!draft &&
        (draft.content !== doc.content ||
          draft.bookId !== (doc.book_id || '') ||
          draft.groupName !== (doc.group_name || ''));
      if (hasUsefulDraft && draft) {
        const derived = deriveUnifiedDocMeta(draft.content, doc.path, undefined, doc.title);
        setBookId(draft.bookId);
        setGroupName(draft.groupName);
        setTitle(derived.title);
        setPath(doc.path);
        setContent(draft.content);
        setDirty(true);
      } else {
        setBookId(doc.book_id || '');
        setGroupName(doc.group_name || '');
        setTitle(doc.title);
        setPath(doc.path);
        setContent(doc.content);
        setDirty(false);
      }
      resetEditorHistory();
      setShowVersions(false);
      setCtxMenu(null);
      setSubMenu(null);
    } else if (updatedAt !== prevBaseUpdatedRef.current && !dirtyRef.current) {
      prevBaseUpdatedRef.current = updatedAt;
      clearDocDraft(docKey);
      setBookId(doc.book_id || '');
      setGroupName(doc.group_name || '');
      setTitle(doc.title);
      setPath(doc.path);
      setContent(doc.content);
      setDirty(false);
    }
  }, [doc?.id, doc?.storage, doc?.updated_at, doc?.content, flushPendingDraft]);

  // Restore saved scroll position per document & viewMode and save current position before switching away
  useEffect(() => {
    if (!activeDocKey) return;
    dirtyScrollModesRef.current.clear();
    const saved = getDocScroll(activeDocKey);
    let cancelled = false;
    const settleTimers: number[] = [];
    let unlockTimer: number | null = null;
    let resizeObs: ResizeObserver | null = null;
    let raf = 0;

    const applySavedScroll = () => {
      if (cancelled || !saved) return;
      restoringScrollRef.current = true;
      ignoreScrollUntilRef.current = performance.now() + 240;
      const applyEl = (el: HTMLElement | null, exact?: number) => {
        if (!el || !el.offsetParent) return;
        const max = Math.max(0, el.scrollHeight - el.clientHeight);
        if (max <= 0) return;
        if (typeof exact === 'number') {
          el.scrollTop = Math.min(max, exact);
        } else if (typeof saved.ratio === 'number' && saved.ratio > 0) {
          el.scrollTop = Math.round(saved.ratio * max);
        }
      };
      syncBlockRef.current = 'preview';
      applyEl(editorRef.current, saved.editorTop);
      applyEl(previewScrollRef.current, saved.previewTop);
      applyEl(visualScrollRef.current, saved.visualTop);
      if (unlockTimer) window.clearTimeout(unlockTimer);
      unlockTimer = window.setTimeout(() => {
        restoringScrollRef.current = false;
        syncBlockRef.current = null;
      }, 200);
    };

    reapplyScrollRef.current = () => {
      applySavedScroll();
      if (typeof ResizeObserver !== 'undefined' && resizeObs) {
        for (const el of [
          visualScrollRef.current,
          visualScrollRef.current?.firstElementChild as HTMLElement | null,
          previewScrollRef.current,
          previewScrollRef.current?.firstElementChild as HTMLElement | null,
          editorRef.current,
        ]) {
          if (el) {
            try {
              resizeObs.observe(el);
            } catch {}
          }
        }
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(() => {
        if (!cancelled) applySavedScroll();
      });
    }

    raf = requestAnimationFrame(() => {
      reapplyScrollRef.current?.();
      for (const delay of [60, 160, 320, 520]) {
        settleTimers.push(window.setTimeout(() => reapplyScrollRef.current?.(), delay));
      }
    });

    const cancelOnUserScroll = () => {
      cancelled = true;
      restoringScrollRef.current = false;
      ignoreScrollUntilRef.current = 0;
      reapplyScrollRef.current = null;
      if (resizeObs) {
        resizeObs.disconnect();
        resizeObs = null;
      }
    };
    const els = [editorRef.current, previewScrollRef.current, visualScrollRef.current, splitRef.current].filter(Boolean) as HTMLElement[];
    for (const el of els) {
      el.addEventListener('wheel', cancelOnUserScroll, { passive: true, once: true });
      el.addEventListener('touchstart', cancelOnUserScroll, { passive: true, once: true });
      el.addEventListener('mousedown', cancelOnUserScroll, { passive: true, once: true });
      el.addEventListener('keydown', cancelOnUserScroll, { passive: true, once: true });
    }

    return () => {
      cancelled = true;
      reapplyScrollRef.current = null;
      cancelAnimationFrame(raf);
      for (const t of settleTimers) window.clearTimeout(t);
      if (unlockTimer) window.clearTimeout(unlockTimer);
      if (resizeObs) resizeObs.disconnect();
      for (const el of els) {
        el.removeEventListener('wheel', cancelOnUserScroll);
        el.removeEventListener('touchstart', cancelOnUserScroll);
        el.removeEventListener('mousedown', cancelOnUserScroll);
        el.removeEventListener('keydown', cancelOnUserScroll);
      }
      if (scrollSaveTimerRef.current) {
        window.clearTimeout(scrollSaveTimerRef.current);
        scrollSaveTimerRef.current = null;
      }
      captureDocScrollNow(activeDocKey);
    };
  }, [activeDocKey, viewMode, accountKey, captureDocScrollNow]);

  // Rebuild H1..H6 scroll anchors pairing textarea heading offsets and preview DOM heading offsets
  const refreshAnchors = useCallback((): ScrollAnchor[] => {
    const ta = editorRef.current;
    const pv = previewScrollRef.current;
    if (!ta || !pv || !ta.offsetParent || !pv.offsetParent || ta.clientWidth <= 0 || pv.clientHeight <= 0) {
      anchorsRef.current = [];
      return [];
    }
    const edMax = Math.max(0, ta.scrollHeight - ta.clientHeight);
    const pvMax = Math.max(0, pv.scrollHeight - pv.clientHeight);
    const mdHeadings = extractMarkdownHeadings(content);
    const result: ScrollAnchor[] = [{ editorY: 0, previewY: 0 }];

    if (mdHeadings.length > 0 && edMax > 0 && pvMax > 0) {
      const editorYs = measureTextareaCharYs(ta, content, mdHeadings.map((h) => h.charOffset));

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
    let resizeRaf = 0;
    const debounceTimer = window.setTimeout(() => {
      refreshAnchors();
    }, 150);
    const ta = editorRef.current;
    const pv = previewScrollRef.current;
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && (ta || pv)) {
      ro = new ResizeObserver(() => {
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
        resizeRaf = requestAnimationFrame(() => refreshAnchors());
      });
      if (ta) ro.observe(ta);
      if (pv) ro.observe(pv);
    }
    return () => {
      window.clearTimeout(debounceTimer);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro?.disconnect();
    };
  }, [viewMode, splitPct, content, doc?.id, refreshAnchors]);

  const toggleOutlinePanel = useCallback(() => {
    setOutlineOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('logos_doc_outline_open', next ? '1' : '0');
      } catch {}
      return next;
    });
  }, []);

  const jumpToOutlineHeading = useCallback(
    (idx: number) => {
      const h = outlineHeadings[idx];
      if (!h) return;
      setActiveOutlineIdx(idx);
      if (viewMode === 'preview') {
        const pv = previewScrollRef.current;
        if (!pv) return;
        const el = findHeadingElementInContainer(
          pv,
          '.md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6',
          outlineHeadings,
          idx,
        );
        if (el) {
          const top = Math.max(0, el.getBoundingClientRect().top - pv.getBoundingClientRect().top + pv.scrollTop - 16);
          pv.scrollTo({ top, behavior: 'smooth' });
        }
        return;
      }
      if (viewMode === 'visual') {
        const vs = visualScrollRef.current;
        if (!vs) return;
        const el = findHeadingElementInContainer(
          vs,
          '.ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror h4, .ProseMirror h5, .ProseMirror h6',
          outlineHeadings,
          idx,
        );
        if (el) {
          const top = Math.max(0, el.getBoundingClientRect().top - vs.getBoundingClientRect().top + vs.scrollTop - 16);
          vs.scrollTo({ top, behavior: 'smooth' });
        }
        return;
      }
      if (viewMode === 'edit') {
        const ta = editorRef.current;
        if (!ta) return;
        const [y] = measureTextareaCharYs(ta, content, [h.charOffset]);
        ta.focus();
        try {
          ta.setSelectionRange(h.charOffset, h.charOffset);
        } catch {}
        ta.scrollTo({ top: Math.max(0, (y || 0) - 16), behavior: 'smooth' });
      }
    },
    [outlineHeadings, viewMode, content],
  );

  const isDocVertical = isDocVerticalMongolian(content);

  // Map vertical mouse-wheel deltas to horizontal scroll inside vertical-lr editor textarea
  useEffect(() => {
    if (!isDocVertical || (viewMode !== 'edit' && viewMode !== 'split')) return;
    const ta = editorRef.current;
    if (!ta) return;
    const onWheel = (e: WheelEvent) => {
      if (ta.scrollWidth <= ta.clientWidth + 1) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 32;
      else if (e.deltaMode === 2) dy *= ta.clientWidth * 0.85;
      const prev = ta.scrollLeft;
      ta.scrollLeft += dy;
      if (ta.scrollLeft !== prev) {
        e.preventDefault();
      }
    };
    ta.addEventListener('wheel', onWheel, { passive: false });
    return () => ta.removeEventListener('wheel', onWheel);
  }, [isDocVertical, viewMode, doc?.path, path]);

  const syncScrollTo = useCallback(
    (source: 'editor' | 'preview') => {
      if (restoringScrollRef.current || performance.now() < ignoreScrollUntilRef.current) return;
      if (!syncScrollLocked || viewMode !== 'split') return;
      if (syncBlockRef.current === source) return;
      const ta = editorRef.current;
      const pv = previewScrollRef.current;
      if (!ta || !pv) return;

      const mdVert = pv.querySelector('.md-body.mongolian-vertical') as HTMLElement | null;
      const isVertEditor = ta.classList.contains('mongolian-vertical');
      if (isVertEditor && mdVert) {
        const targetSide = source === 'editor' ? 'preview' : 'editor';
        syncBlockRef.current = targetSide;
        if (syncClearTimerRef.current !== null) {
          window.clearTimeout(syncClearTimerRef.current);
        }
        const edMax = Math.max(0, ta.scrollWidth - ta.clientWidth);
        const pvMax = Math.max(0, mdVert.scrollWidth - mdVert.clientWidth);
        if (source === 'editor') {
          const ratio = edMax > 0 ? ta.scrollLeft / edMax : 0;
          mdVert.scrollLeft = Math.round(ratio * pvMax);
        } else {
          const ratio = pvMax > 0 ? mdVert.scrollLeft / pvMax : 0;
          ta.scrollLeft = Math.round(ratio * edMax);
        }
        syncClearTimerRef.current = window.setTimeout(() => {
          if (syncBlockRef.current === targetSide) {
            syncBlockRef.current = null;
          }
        }, 90);
        return;
      }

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
          const mdVert = pv.querySelector('.md-body.mongolian-vertical') as HTMLElement | null;
          syncBlockRef.current = 'preview';
          if (ta.classList.contains('mongolian-vertical') && mdVert) {
            const edMax = Math.max(0, ta.scrollWidth - ta.clientWidth);
            const pvMax = Math.max(0, mdVert.scrollWidth - mdVert.clientWidth);
            const ratio = edMax > 0 ? ta.scrollLeft / edMax : 0;
            mdVert.scrollLeft = Math.round(ratio * pvMax);
          } else {
            pv.scrollTop = mapScrollWithAnchors(ta.scrollTop, anchorsRef.current, 'editor');
          }
          window.setTimeout(() => {
            if (syncBlockRef.current === 'preview') syncBlockRef.current = null;
          }, 90);
        }
      });
    }
    dialog.toast(next ? tx('已锁定双栏同频滚动（按 H1–H6 标题自动校准对齐）', 'Split scroll sync locked (aligned by headings)') : tx('已解锁双栏滚动（左右栏可独立浏览）', 'Split scroll sync unlocked'), 'info');
  };

  // Close document context menu on outside click, Escape, or window blur
  useEffect(() => {
    if (!ctxMenu) {
      setSubMenu(null);
      setThirdMenu(null);
      return;
    }
    const closeAll = () => {
      setCtxMenu(null);
      setSubMenu(null);
      setThirdMenu(null);
    };
    const unregister = registerContextMenu('kb_editor_ctx', closeAll);
    const onDown = (ev: MouseEvent | TouchEvent) => {
      const tgt = ev.target as Node;
      if (
        ctxMenuRef.current?.contains(tgt) ||
        ctxSubMenuRef.current?.contains(tgt) ||
        ctxThirdMenuRef.current?.contains(tgt)
      ) {
        return;
      }
      closeAll();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        closeAll();
      }
    };
    const onBlur = () => {
      closeAll();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      unregister();
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('touchstart', onDown);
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

  const clearThirdCloseTimer = () => {
    if (thirdCloseTimerRef.current !== null) {
      window.clearTimeout(thirdCloseTimerRef.current);
      thirdCloseTimerRef.current = null;
    }
  };

  const openSubMenu = (
    kind: 'insert' | 'translate' | 'phonetic',
    anchorEl: HTMLElement | null,
    subW = 224,
    subH = 236,
  ) => {
    clearSubCloseTimer();
    clearThirdCloseTimer();
    setThirdMenu(null);
    const menuEl = ctxMenuRef.current;
    if (!anchorEl || !menuEl) return;
    const aRect = anchorEl.getBoundingClientRect();
    const mRect = menuEl.getBoundingClientRect();
    let x = mRect.right + 4;
    if (x + subW > window.innerWidth - 8) {
      const leftAlt = mRect.left - subW - 4;
      x = leftAlt >= 8 ? leftAlt : Math.max(8, window.innerWidth - subW - 8);
    }
    const y = Math.max(8, Math.min(aRect.top, window.innerHeight - subH - 8));
    setSubMenu({ kind, x, y });
  };

  const openThirdMenu = (
    kind: 'translate-free' | 'translate-ai',
    anchorEl: HTMLElement | null,
    thirdW = 198,
    thirdH = 140,
  ) => {
    clearSubCloseTimer();
    clearThirdCloseTimer();
    const subEl = ctxSubMenuRef.current;
    if (!anchorEl || !subEl) return;
    const aRect = anchorEl.getBoundingClientRect();
    const sRect = subEl.getBoundingClientRect();
    let x = sRect.right + 4;
    if (x + thirdW > window.innerWidth - 8) {
      const leftAlt = sRect.left - thirdW - 4;
      x = leftAlt >= 8 ? leftAlt : Math.max(8, window.innerWidth - thirdW - 8);
    }
    const y = Math.max(8, Math.min(aRect.top, window.innerHeight - thirdH - 8));
    setThirdMenu({ kind, x, y });
  };

  const scheduleCloseSubMenu = () => {
    clearSubCloseTimer();
    subCloseTimerRef.current = window.setTimeout(() => {
      setSubMenu(null);
      setThirdMenu(null);
    }, 160);
  };

  const scheduleCloseThirdMenu = () => {
    clearThirdCloseTimer();
    thirdCloseTimerRef.current = window.setTimeout(() => {
      setThirdMenu(null);
    }, 160);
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

  const readCurrentSelection = useCallback((source: 'editor' | 'visual' | 'preview') => {
    if (source === 'editor' && editorRef.current) {
      const s = editorRef.current.selectionStart ?? 0;
      const e = editorRef.current.selectionEnd ?? s;
      return {
        selectedText: editorRef.current.value.slice(s, e),
        selStart: s,
        selEnd: e,
      };
    }
    if (source === 'visual') {
      const info = visualEditorRef.current?.getSelectionInfo?.();
      if (info) {
        return {
          selectedText: info.selectedText,
          selStart: info.from,
          selEnd: info.to,
        };
      }
      return {
        selectedText: window.getSelection()?.toString() || '',
        selStart: 0,
        selEnd: 0,
      };
    }
    return {
      selectedText: window.getSelection()?.toString() || '',
      selStart: 0,
      selEnd: 0,
    };
  }, []);

  useEffect(() => {
    if (!isCoarseOrMobileViewport()) return;
    const clearTimer = () => {
      if (touchSelTimerRef.current !== null) {
        window.clearTimeout(touchSelTimerRef.current);
        touchSelTimerRef.current = null;
      }
    };
    const onSelectionChange = () => {
      const innerMode = uiVis?.doc_inner_menu ?? 'all';
      if (innerMode === 'off' || innerMode === 'blank_only') {
        pendingTouchSelRef.current = null;
        clearTimer();
        return;
      }
      const pending = pendingTouchSelRef.current;
      if (!pending) return;
      if (Date.now() - pending.armedAt > 15000) {
        pendingTouchSelRef.current = null;
        clearTimer();
        return;
      }
      const cur = readCurrentSelection(pending.source);
      if (!cur.selectedText.trim()) {
        clearTimer();
        if (pending.sawInitialWord && Date.now() - pending.armedAt > 400) {
          pendingTouchSelRef.current = null;
        }
        return;
      }
      const curKey = `${pending.source}:${cur.selStart}:${cur.selEnd}:${cur.selectedText}`;
      if (!pending.sawInitialWord && Date.now() - pending.armedAt < 280) {
        pending.initialKey = curKey;
        pending.sawInitialWord = true;
        return;
      }
      if (curKey === pending.initialKey) {
        return;
      }
      clearTimer();
      touchSelTimerRef.current = window.setTimeout(() => {
        touchSelTimerRef.current = null;
        const active = pendingTouchSelRef.current;
        if (!active) return;
        const finalSel = readCurrentSelection(active.source);
        if (!finalSel.selectedText.trim()) {
          pendingTouchSelRef.current = null;
          return;
        }
        pendingTouchSelRef.current = null;
        let anchorX = lastDocTouchRef.current?.x ?? Math.round(window.innerWidth * 0.2);
        let anchorY = lastDocTouchRef.current?.y ?? Math.round(window.innerHeight * 0.35);
        if (active.source !== 'editor') {
          const domSel = window.getSelection();
          if (domSel && domSel.rangeCount > 0) {
            const rect = domSel.getRangeAt(0).getBoundingClientRect();
            if (rect.width > 0 || rect.height > 0) {
              anchorX = rect.left;
              anchorY = rect.bottom + 10 <= window.innerHeight - 280 ? rect.bottom + 10 : rect.top - 260;
            }
          }
        } else if (editorRef.current) {
          const taRect = editorRef.current.getBoundingClientRect();
          anchorX = Math.max(taRect.left + 16, anchorX);
          anchorY = Math.max(taRect.top + 24, Math.min(taRect.bottom - 120, anchorY + 24));
        }
        claimContextMenu('kb_editor_ctx');
        setCtxMenu({
          x: Math.max(8, Math.min(anchorX, Math.max(8, window.innerWidth - 260))),
          y: Math.max(8, Math.min(anchorY, Math.max(8, window.innerHeight - 380))),
          source: active.source,
          selectedText: finalSel.selectedText,
          selStart: finalSel.selStart,
          selEnd: finalSel.selEnd,
        });
      }, 420);
    };
    const ta = editorRef.current;
    document.addEventListener('selectionchange', onSelectionChange);
    ta?.addEventListener('selectionchange', onSelectionChange);
    return () => {
      clearTimer();
      document.removeEventListener('selectionchange', onSelectionChange);
      ta?.removeEventListener('selectionchange', onSelectionChange);
    };
  }, [doc?.id, viewMode, readCurrentSelection]);

  if (!doc) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', padding: 20, textAlign: 'center', gap: 10 }}>
        <BookOpen size={30} color="var(--accent)" strokeWidth={1.6} />
        <div style={{ fontWeight: 600 }}>{webCloudOnly ? tx('选择或新建云端文档开始编辑', 'Select or create a cloud document to edit') : tx('选择或新建文档开始编辑', 'Select or create a document to edit')}</div>
        {mobileShowBack && onMobileBack && (
          <button type="button" className="btn btn-primary btn-sm mobile-only-btn" onClick={onMobileBack}>
            <ArrowLeft size={14} /> {tx('打开文档目录', 'Open Document List')}
          </button>
        )}
      </div>
    );
  }

  const docStorage: 'local' | 'cloud' = doc.storage || 'local';
  const sameStorageBooks = books.filter((b) => !b.archived && (b.storage || 'local') === docStorage);
  const existingGroups = Array.from(
    new Set(
      allDocs
        .filter((x) => x.book_id === bookId && (x.storage || 'local') === docStorage && (x.group_name || '').trim() !== '')
        .map((x) => (x.group_name || '').trim()),
    ),
  );

  const handleSave = async () => {
    const curDocPath = doc.path || path;
    const resumeCheck = validateStrictResumeDoc(content, curDocPath);
    if (!resumeCheck.valid) {
      dialog.toast(resumeCheck.error || tx('简历文档格式不正确（.resume.md）', 'Invalid resume document format (.resume.md)'), 'error');
      return;
    }
    if (isResumeMarkdownDoc(doc.content || '', curDocPath) && !isResumeMarkdownDoc(content, curDocPath)) {
      dialog.toast(tx('简历文档（.resume.md）必须保留有效的简历指令', 'Resume documents (.resume.md) must keep valid resume directives.'), 'error');
      return;
    }
    const savedContentSnap = content;
    const savedBookSnap = bookId;
    const savedGroupSnap = bookId ? groupName.trim() : '';
    setSaving(true);
    try {
      const unified = deriveUnifiedDocMeta(savedContentSnap, doc.path || path, undefined, title || doc.title);
      setTitle(unified.title);
      setPath(unified.path);
      const ok = await onSave(doc.id, savedBookSnap, savedGroupSnap, unified.title, unified.path, savedContentSnap, docStorage);
      if (ok !== false) {
        const stillSame =
          normalizeForDirtyCheck(contentRef.current, unified.path) ===
          normalizeForDirtyCheck(savedContentSnap, unified.path);
        if (stillSame) {
          if (draftFlushTimerRef.current) {
            window.clearTimeout(draftFlushTimerRef.current);
            draftFlushTimerRef.current = null;
          }
          pendingDraftRef.current = null;
          clearDocDraft(makeDocMemoryKey(doc.id, docStorage));
          setDirty(false);
        } else {
          setDirty(true);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadLocalFile = () => {
    const unified = deriveUnifiedDocMeta(content, doc.path || path, undefined, title || doc.title);
    const fname = downloadMarkdownFile(unified.title, unified.path, content);
    dialog.toast(tx('已下载 {{name}}', 'Downloaded {{name}}', { name: fname }), 'success');
  };

  const handleExportPDF = async () => {
    const curDocPath = doc.path || path;
    const resumeCheck = validateStrictResumeDoc(content, curDocPath);
    if (!resumeCheck.valid) {
      dialog.toast(resumeCheck.error || tx('简历语法不合法，无法导出 PDF', 'Invalid resume format'), 'error');
      return;
    }
    setExporting(true);
    const unified = deriveUnifiedDocMeta(content, doc.path || path, undefined, title || doc.title);
    const taskId = taskStatus.start({ title: tx('导出 PDF《{{title}}》', 'Export PDF "{{title}}"', { title: unified.title }), detail: tx('正在排版生成 PDF…', 'Typesetting PDF...') });
    try {
      if (!webCloudOnly && !cloudUser && isResumeMarkdownDoc(content, curDocPath) && resumeCheck.body && window.go?.main?.App?.DesktopExportHTMLToPDF) {
        const p = parseResumeDSL(resumeCheck.body, true);
        if (p.spec) {
          const resolvedHtml = await inlineResumeImagesForDesktopPDF(renderResumeStandaloneHTML(unified.title, p.spec));
          const outPath = await window.go.main.App.DesktopExportHTMLToPDF(`${unified.title || 'resume'}.pdf`, resolvedHtml);
          taskStatus.finish(taskId, tx('本地简历 PDF《{{title}}》导出完成', 'Local Resume PDF "{{title}}" exported', { title: unified.title }));
          dialog.toast(tx(`已导出至本地：${outPath}`, `Saved locally: ${outPath}`), 'success');
          return;
        }
      }
      const book = books.find((b) => b.id === bookId);
      const res = await api.exportPDF({
        title: unified.title,
        author: book?.author || 'Logos',
        markdown: content,
      });
      if (res?.pdf_url) {
        dispatchOpenFilePreview({
          filename: res.filename || `${unified.title || 'logos_export'}.pdf`,
          url: resolveArtifactUrl(res.pdf_url),
          mimeType: 'application/pdf',
          exportPdfMeta: {
            pdf_url: res.pdf_url,
            pdf_path: res.pdf_path,
            filename: res.filename || `${unified.title || 'logos_export'}.pdf`,
          },
        });
        taskStatus.finish(taskId, tx('PDF《{{title}}》导出完成', 'PDF "{{title}}" exported', { title: unified.title }));
        dialog.toast(tx('已生成排版 PDF，已在窗口内打开', 'PDF exported and opened in preview'), 'success');
      } else {
        taskStatus.finish(taskId);
      }
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || tx('导出 PDF 失败', 'PDF export failed'));
      dialog.toast(tx('导出 PDF 失败: ', 'PDF export failed: ') + (e.message || tx('未知错误', 'Unknown error')), 'error');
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
      title: tx('删除文档', 'Delete Document'),
      message: tx('确认删除《{{title}}》？此操作不可撤销。', 'Delete "{{title}}"? This cannot be undone.', { title: doc.title }),
      confirmText: tx('删除', 'Delete'),
      danger: true,
    });
    if (ok) {
      await onDelete(doc.id, docStorage);
    }
  };

  const recordDocSurfaceTouchStart = (
    e: React.TouchEvent,
    source: 'editor' | 'visual' | 'preview',
  ) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    lastDocTouchRef.current = {
      ts: Date.now(),
      x: t.clientX,
      y: t.clientY,
      source,
    };
  };

  const clearDocTouchState = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') {
      lastDocTouchRef.current = null;
      pendingTouchSelRef.current = null;
      if (touchSelTimerRef.current !== null) {
        window.clearTimeout(touchSelTimerRef.current);
        touchSelTimerRef.current = null;
      }
    }
  };

  const openDocContextMenu = (
    e: React.MouseEvent,
    source: 'editor' | 'visual' | 'preview',
    overrideSelectedText?: string,
    visualRange?: { from: number; to: number },
  ) => {
    const nativePtrType = (e.nativeEvent as PointerEvent | undefined)?.pointerType || '';
    const recentTouch = lastDocTouchRef.current;
    const touchRecent = Boolean(recentTouch && Date.now() - recentTouch.ts < 2500);
    const isMobileTouch =
      nativePtrType === 'touch' ||
      nativePtrType === 'pen' ||
      (nativePtrType !== 'mouse' && touchRecent && isCoarseOrMobileViewport()) ||
      (touchRecent && isCoarseOrMobileViewport() && e.button === 0);

    if (isMobileTouch) {
      const innerMode = uiVis?.doc_inner_menu ?? 'all';
      if (innerMode === 'off') {
        pendingTouchSelRef.current = null;
        return;
      }
      const ptX = e.clientX || recentTouch?.x || 0;
      const ptY = e.clientY || recentTouch?.y || 0;
      let onText = false;
      if (source === 'editor' && editorRef.current) {
        onText = isTextareaPointOnText(editorRef.current, ptX, ptY);
      } else if (source === 'visual' && visualScrollRef.current) {
        onText = isDomContainerPointOnText(visualScrollRef.current, ptX, ptY);
      } else if (source === 'preview' && previewScrollRef.current) {
        onText = isDomContainerPointOnText(previewScrollRef.current, ptX, ptY);
      }
      const hasSel = Boolean(readCurrentSelection(source).selectedText.trim());
      if (innerMode === 'blank_only' && (onText || hasSel)) {
        pendingTouchSelRef.current = null;
        return;
      }
      if (onText) {
        // Mobile long-press over text: allow native word selection & handles; show menu only after handle drag.
        const initialSel = readCurrentSelection(source);
        const initialKey = initialSel.selectedText
          ? `${source}:${initialSel.selStart}:${initialSel.selEnd}:${initialSel.selectedText}`
          : '';
        if (touchSelTimerRef.current !== null) {
          window.clearTimeout(touchSelTimerRef.current);
          touchSelTimerRef.current = null;
        }
        pendingTouchSelRef.current = {
          source,
          armedAt: Date.now(),
          initialKey,
          sawInitialWord: Boolean(initialSel.selectedText),
        };
        return;
      }
      pendingTouchSelRef.current = null;
    }

    e.preventDefault();
    e.stopPropagation();
    let selectedText = '';
    let selStart = 0;
    let selEnd = 0;
    let diagramTarget: DiagramEditTarget | undefined;
    let formulaLatex: string | undefined;
    if (source === 'editor' && editorRef.current) {
      selStart = editorRef.current.selectionStart ?? 0;
      selEnd = editorRef.current.selectionEnd ?? selStart;
      selectedText = editorRef.current.value.slice(selStart, selEnd);
    } else if (source === 'visual') {
      selectedText = (overrideSelectedText ?? window.getSelection()?.toString()) || '';
      if (visualRange) {
        selStart = visualRange.from;
        selEnd = visualRange.to;
      }
    } else {
      selectedText = window.getSelection()?.toString() || '';
      const hitEl = e.target as HTMLElement | null;
      const formulaEl = hitEl?.closest?.('.katex, .katex-display') as HTMLElement | null;
      if (formulaEl) {
        const texAnn = formulaEl.querySelector('annotation[encoding="application/x-tex"]');
        const rawTex = (texAnn?.textContent || '').trim();
        if (rawTex) {
          formulaLatex = rawTex;
        }
      }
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
    claimContextMenu('kb_editor_ctx');
    setCtxMenu({
      x: Math.max(8, Math.min(e.clientX, Math.max(8, window.innerWidth - 260))),
      y: Math.max(8, Math.min(e.clientY, Math.max(8, window.innerHeight - 480))),
      source,
      selectedText,
      selStart,
      selEnd,
      diagramTarget,
      formulaLatex,
    });
  };

  const applyLinguisticsTextUpdate = (replacement: string) => {
    const meta = lingTargetRef.current;
    const curText = contentRef.current;
    if (!meta || meta.isGlobal) {
      if (viewMode === 'visual' && visualEditorRef.current) {
        visualEditorRef.current.replaceAllWithHistory(replacement);
        dialog.toast(tx('已更新全文内容（可 Ctrl+Z 撤销）', 'Updated document content (Ctrl+Z to undo)'), 'success');
        return;
      }
      applyContentWithHistory(replacement);
      dialog.toast(tx('已更新全文内容（可 Ctrl+Z 撤销）', 'Updated document content (Ctrl+Z to undo)'), 'success');
      return;
    }
    if (meta.source === 'editor' && meta.selEnd > meta.selStart) {
      const nextContent = curText.slice(0, meta.selStart) + replacement + curText.slice(meta.selEnd);
      applyContentWithHistory(nextContent);
      dialog.toast(tx('已应用到选中文本（可 Ctrl+Z 撤销）', 'Applied to selection (Ctrl+Z to undo)'), 'success');
      return;
    }
    if (meta.source === 'visual' && meta.selEnd > meta.selStart && visualEditorRef.current) {
      visualEditorRef.current.replaceRange(meta.selStart, meta.selEnd, replacement);
      dialog.toast(tx('已精确替换可视化选中文本（可 Ctrl+Z 撤销）', 'Replaced visual selection (Ctrl+Z to undo)'), 'success');
      return;
    }
    const sel = meta.selectedText.trim();
    if (sel) {
      const idx = curText.indexOf(sel);
      if (idx >= 0) {
        const nextContent = curText.slice(0, idx) + replacement + curText.slice(idx + sel.length);
        if (viewMode === 'visual' && visualEditorRef.current) {
          visualEditorRef.current.replaceAllWithHistory(nextContent);
        } else {
          applyContentWithHistory(nextContent);
        }
        dialog.toast(tx('已精准替换选中片段（可 Ctrl+Z 撤销）', 'Replaced selected snippet (Ctrl+Z to undo)'), 'success');
        return;
      }
    }
    const fallbackNext = `${curText.trimEnd()}\n\n${replacement}\n`;
    if (viewMode === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.replaceAllWithHistory(fallbackNext);
    } else {
      applyContentWithHistory(fallbackNext);
    }
    dialog.toast(tx('选中区因包含富文本格式，已附加到文档末尾（可 Ctrl+Z 撤销）', 'Appended to document end due to rich formatting (Ctrl+Z to undo)'), 'info');
  };

  const runDocTranslation = async (overrideMode?: 'free' | 'ai', overrideDisplay?: LinguisticsDisplayMode) => {
    const snap = ctxMenu;
    setCtxMenu(null);
    setSubMenu(null);
    setThirdMenu(null);
    const hasSel = !!(snap?.selectedText && snap.selectedText.trim().length > 0);
    const sourceText = hasSel ? snap!.selectedText : content;
    if (!sourceText.trim()) {
      dialog.toast(tx('当前没有可翻译的内容', 'No content to translate'), 'warn');
      return;
    }
    const prefs = loadUserLinguisticsPrefs(null, accountKey === 'guest' ? '' : accountKey);
    const mode = overrideMode || prefs.translate_mode;
    const display = overrideDisplay || prefs.translate_display;
    const isGlobal = !hasSel;
    lingTargetRef.current = {
      source: snap?.source || 'editor',
      selectedText: snap?.selectedText || '',
      selStart: snap?.selStart || 0,
      selEnd: snap?.selEnd || 0,
      isGlobal,
    };

    const scopeLabel = isGlobal ? tx('全文', 'Full Doc') : tx('选中片段', 'Selection');
    const titleLabel = mode === 'ai' ? tx('AI 智能翻译', 'AI Translate') : tx('快速翻译（机翻）', 'Quick Machine Translate');
    const taskId = taskStatus.start({ title: titleLabel, detail: tx('正在处理{{scope}}…', 'Processing {{scope}}...', { scope: scopeLabel }) });

    if (display === 'bubble') {
      setLingBubble({
        kind: 'translate',
        title: titleLabel,
        scopeLabel,
        sourceText,
        loading: true,
      });
    } else {
      dialog.toast(tx('正在进行{{title}}（{{scope}}）…', 'Running {{title}} ({{scope}})...', { title: titleLabel, scope: scopeLabel }), 'info');
    }

    try {
      const res = await api.translateText({
        text: sourceText,
        mode,
        engine: mode === 'free' ? prefs.translate_free_provider : 'ai',
        target_lang: prefs.translate_target_lang,
        context: title || doc?.title || '',
      });
      if (display === 'bubble') {
        setLingBubble({
          kind: 'translate',
          title: titleLabel,
          scopeLabel,
          sourceText,
          translation: res,
          loading: false,
        });
      } else if (display === 'bilingual') {
        applyLinguisticsTextUpdate(buildBilingualTranslationMarkdown(sourceText, res.pairs));
      } else {
        applyLinguisticsTextUpdate(res.translated_text);
      }
      taskStatus.finish(taskId, tx('{{title}}完成（{{scope}}）', '{{title}} completed ({{scope}})', { title: titleLabel, scope: scopeLabel }));
    } catch (err: any) {
      const msg = err?.message || tx('翻译失败', 'Translation failed');
      taskStatus.fail(taskId, msg);
      if (display === 'bubble') {
        setLingBubble({
          kind: 'translate',
          title: titleLabel,
          scopeLabel,
          sourceText,
          error: msg,
          loading: false,
        });
      } else {
        dialog.toast(msg, 'error');
      }
    }
  };

  const runDocPhonetics = async (overrideDisplay?: LinguisticsDisplayMode) => {
    const snap = ctxMenu;
    setCtxMenu(null);
    setSubMenu(null);
    const hasSel = !!(snap?.selectedText && snap.selectedText.trim().length > 0);
    const sourceText = hasSel ? snap!.selectedText : content;
    if (!sourceText.trim()) {
      dialog.toast(tx('当前没有可标音的内容', 'No content to annotate phonetics'), 'warn');
      return;
    }
    const prefs = loadUserLinguisticsPrefs(null, accountKey === 'guest' ? '' : accountKey);
    const display = overrideDisplay || prefs.phonetic_display;
    const isGlobal = !hasSel;
    lingTargetRef.current = {
      source: snap?.source || 'editor',
      selectedText: snap?.selectedText || '',
      selStart: snap?.selStart || 0,
      selEnd: snap?.selEnd || 0,
      isGlobal,
    };

    const scopeLabel = isGlobal ? tx('全文', 'Full Doc') : tx('选中片段', 'Selection');
    const titleLabel = tx('拼音与音标标注', 'Pinyin & IPA Phonetics');
    const taskId = taskStatus.start({ title: titleLabel, detail: tx('正在标注{{scope}}…', 'Annotating {{scope}}...', { scope: scopeLabel }) });
    if (display === 'bubble') {
      setLingBubble({
        kind: 'phonetic',
        title: titleLabel,
        scopeLabel,
        sourceText,
        loading: true,
      });
    }
    try {
      const res = await generatePhoneticAnnotation(sourceText, prefs);
      if (display === 'bubble') {
        setLingBubble({
          kind: 'phonetic',
          title: titleLabel,
          scopeLabel,
          sourceText,
          phonetic: res,
          loading: false,
        });
      } else if (display === 'bilingual') {
        applyLinguisticsTextUpdate(res.bilingualText);
      } else {
        applyLinguisticsTextUpdate(res.replacedText);
      }
      taskStatus.finish(taskId, tx('注音标注完成（{{scope}}）', 'Phonetics completed ({{scope}})', { scope: scopeLabel }));
    } catch (err: any) {
      const msg = err?.message || tx('标音处理失败', 'Phonetics failed');
      taskStatus.fail(taskId, msg);
      if (display === 'bubble') {
        setLingBubble({
          kind: 'phonetic',
          title: titleLabel,
          scopeLabel,
          sourceText,
          error: msg,
          loading: false,
        });
      } else {
        dialog.toast(msg, 'error');
      }
    }
  };

  const runDocReadAloud = () => {
    const snap = ctxMenu;
    setCtxMenu(null);
    setSubMenu(null);
    const hasSel = !!(snap?.selectedText && snap.selectedText.trim().length > 0);
    const sourceText = hasSel ? snap!.selectedText : content;
    if (!sourceText.trim()) {
      dialog.toast(tx('没有可朗读的文本', 'No text to read aloud'), 'warn');
      return;
    }
    const prefs = loadUserLinguisticsPrefs(null, accountKey === 'guest' ? '' : accountKey);
    const label = hasSel ? tx('{{title}}（选区）', '{{title}} (Selection)', { title: title || doc?.title || tx('选中内容', 'Selection') }) : title || doc?.title || tx('全文朗读', 'Read Aloud');
    void ttsPlayer.speak(sourceText, prefs, label).catch((err: any) => {
      dialog.toast(err?.message || tx('朗读启动失败', 'Failed to start read aloud'), 'error');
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
    applyContentWithHistory(nextContent);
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
    const label = ctxMenu.selectedText ? tx('已复制选中内容', 'Copied selection') : tx('已复制全文 Markdown', 'Copied full Markdown');
    setCtxMenu(null);
    if (await writeClipboardText(text)) {
      dialog.toast(label, 'success');
    } else {
      dialog.toast(tx('复制失败，请使用快捷键 Ctrl+C', 'Copy failed, please press Ctrl+C'), 'error');
    }
  };

  const handleCtxCut = async () => {
    if (!ctxMenu || ctxMenu.source !== 'editor' || ctxMenu.selEnd <= ctxMenu.selStart) return;
    const { selStart, selEnd, selectedText } = ctxMenu;
    setCtxMenu(null);
    await writeClipboardText(selectedText);
    const nextContent = content.slice(0, selStart) + content.slice(selEnd);
    applyContentWithHistory(nextContent);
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
      applyContentWithHistory(nextContent);
      requestAnimationFrame(() => {
        editorRef.current?.focus();
        editorRef.current?.setSelectionRange(pos, pos);
      });
    } catch {
      dialog.toast(tx('请按快捷键 Ctrl+V 粘贴', 'Please press Ctrl+V to paste'), 'info');
      editorRef.current?.focus();
    }
  };

  const handleCtxSelectAll = () => {
    if (!ctxMenu) return;
    const src = ctxMenu.source;
    setCtxMenu(null);
    setSubMenu(null);
    setThirdMenu(null);
    if (src === 'editor' && editorRef.current) {
      editorRef.current.focus();
      editorRef.current.setSelectionRange(0, content.length);
    } else if (src === 'visual' && visualEditorRef.current) {
      visualEditorRef.current.selectAll();
    } else if (previewScrollRef.current) {
      const range = document.createRange();
      range.selectNodeContents(previewScrollRef.current);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  };

  return (
    <div
      ref={kbEditorRootRef}
      className="kb-editor-root"
      onPointerDownCapture={() => {
        docFocusedRef.current = true;
        lastDocFocusActivityRef.current = Date.now();
      }}
      onTouchStartCapture={() => {
        docFocusedRef.current = true;
        lastDocFocusActivityRef.current = Date.now();
      }}
      onFocusCapture={() => {
        docFocusedRef.current = true;
        lastDocFocusActivityRef.current = Date.now();
      }}
      style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
    >
      <div className="pane-head editor-head-bar">
        <div className="editor-actions-row">
          <div className="editor-action-group">
            {mobileShowBack && onMobileBack && (
              <button
                type="button"
                className="btn btn-sm mobile-only-btn"
                onClick={onMobileBack}
                aria-label={tx('返回目录', 'Back to Library')}
                title={tx('返回目录', 'Back to Library')}
              >
                <ArrowLeft size={14} />
              </button>
            )}
            {(!uiVis || uiVis.doc_top_menu) && docStorage === 'local' && canRevealLocal && (
              <button
                className="btn btn-sm btn-icon-only icon-tip-btn desktop-only-control"
                data-tip={tx('打开所在目录', 'Reveal in Folder')}
                data-tip-align="left"
                aria-label={tx('打开所在目录', 'Reveal in Folder')}
                onClick={() => onRevealDoc(doc)}
              >
                <FolderOpen size={13} />
              </button>
            )}
            {(!uiVis || uiVis.doc_top_menu) && (webCloudOnly || (!IS_PORTABLE_EDITION && onSyncDocStorage)) && (
              <button
                className="btn btn-sm btn-icon-only icon-tip-btn desktop-only-control"
                data-tip={webCloudOnly ? tx('存本地（下载 .md）', 'Download .md') : docStorage === 'cloud' ? tx('存本地', 'Save to Local') : tx('存云端', 'Upload to Cloud')}
                data-tip-align="left"
                aria-label={webCloudOnly ? tx('存本地', 'Save to Local') : docStorage === 'cloud' ? tx('存本地', 'Save to Local') : tx('存云端', 'Upload to Cloud')}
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
              {!hasHandwritingDocSuffix(doc.path || path) && (
                <>
                  <button
                    className={`btn btn-sm btn-icon-only icon-tip-btn ${viewMode === 'edit' ? 'btn-primary' : ''}`}
                    data-tip={tx('编辑', 'Edit')}
                    data-tip-align="left"
                    aria-label={tx('编辑', 'Edit')}
                    onClick={() => changeViewMode('edit')}
                  >
                    <Edit size={13} />
                  </button>
                  <button
                    className={`btn btn-sm btn-icon-only icon-tip-btn desktop-only-control ${viewMode === 'split' ? 'btn-primary' : ''}`}
                    data-tip={tx('双栏', 'Split')}
                    aria-label={tx('双栏', 'Split')}
                    onClick={() => changeViewMode('split')}
                  >
                    <Columns size={13} />
                  </button>
                  <button
                    className={`btn btn-sm btn-icon-only icon-tip-btn ${viewMode === 'preview' ? 'btn-primary' : ''}`}
                    data-tip={tx('预览', 'Preview')}
                    aria-label={tx('预览', 'Preview')}
                    onClick={() => changeViewMode('preview')}
                  >
                    <Eye size={13} />
                  </button>
                  {visualEditorEnabled && (
                    <button
                      className={`btn btn-sm btn-icon-only icon-tip-btn ${viewMode === 'visual' ? 'btn-primary' : ''}`}
                      data-tip={tx('可视化', 'Visual')}
                      aria-label={tx('可视化', 'Visual')}
                      onClick={() => changeViewMode('visual')}
                    >
                      <PenLine size={13} />
                    </button>
                  )}
                  {viewMode !== 'split' && (
                    <button
                      type="button"
                      className={`btn btn-sm btn-icon-only icon-tip-btn ${outlineOpen ? 'btn-primary' : ''}`}
                      data-tip={outlineOpen ? tx('隐藏大纲', 'Hide Outline') : tx('显示大纲', 'Show Outline')}
                      aria-label={tx('文档大纲', 'Outline')}
                      onClick={toggleOutlinePanel}
                    >
                      <ListTree size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn btn-sm btn-icon-only icon-tip-btn ${isDocVertical ? 'btn-primary' : ''}`}
                    data-tip={tx('切换排版', 'Toggle Layout')}
                    aria-label={tx('切换排版', 'Toggle Layout')}
                    onClick={() => {
                      const cur = extractDocLanguage(content);
                      const isVert = isDocVerticalMongolian(content);
                      const next = isVert ? 'horizontal' : 'mn-Mong';
                      if (cur === next) return;
                      const updated = setDocLanguageDirective(content, next);
                      setContent(updated);
                      contentRef.current = updated;
                      scheduleDraftPersistence(bookId, groupName, updated);
                    }}
                  >
                    {isDocVertical ? <Columns3 size={13} /> : <Rows3 size={13} />}
                  </button>
                  <button
                    className={`btn btn-sm btn-icon-only icon-tip-btn desktop-only-control ${syncScrollLocked ? 'btn-primary' : ''}`}
                    data-testid="sync-scroll-lock"
                    data-tip={tx('锁定', 'Lock Scroll')}
                    aria-label={tx('锁定', 'Lock Scroll')}
                    onClick={toggleSyncScrollLock}
                  >
                    {syncScrollLocked ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                </>
              )}
              <button
                type="button"
                className={`btn btn-sm btn-icon-only icon-tip-btn ${!hasHandwritingDocSuffix(doc.path || path) && viewMode === 'preview' ? 'desktop-only-control' : ''}`}
                data-tip={tx('撤销 (Ctrl+Z)', 'Undo (Ctrl+Z)')}
                aria-label={tx('撤销', 'Undo')}
                disabled={
                  hasHandwritingDocSuffix(doc.path || path)
                    ? !lhwHist.canUndo
                    : viewMode !== 'visual' && undoStackRef.current.length === 0 && historyVersion >= 0
                }
                onClick={() => {
                  if (hasHandwritingDocSuffix(doc.path || path)) lhwEditorRef.current?.undo();
                  else handleUndo();
                }}
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                className={`btn btn-sm btn-icon-only icon-tip-btn ${!hasHandwritingDocSuffix(doc.path || path) && viewMode === 'preview' ? 'desktop-only-control' : ''}`}
                data-tip={tx('前进 / 重做 (Ctrl+Y)', 'Redo (Ctrl+Y)')}
                aria-label={tx('前进', 'Redo')}
                disabled={
                  hasHandwritingDocSuffix(doc.path || path)
                    ? !lhwHist.canRedo
                    : viewMode !== 'visual' && redoStackRef.current.length === 0 && historyVersion >= 0
                }
                onClick={() => {
                  if (hasHandwritingDocSuffix(doc.path || path)) lhwEditorRef.current?.redo();
                  else handleRedo();
                }}
              >
                <Redo2 size={13} />
              </button>
            </div>
          </div>

          <div className="editor-book-group-mid">
            <CustomSelect
              className="select editor-book-select"
              sheetTitle={tx('选择所属书籍', 'Select Book')}
              value={bookId}
              onChange={(e) => {
                const nextB = e.target.value;
                const nextG = nextB ? groupName : '';
                setBookId(nextB);
                if (!nextB) setGroupName('');
                scheduleDraftPersistence(nextB, nextG, content);
              }}
              title={tx('所属书籍', 'Book')}
            >
              <option value="">{tx('无所属书籍', 'No Book')}</option>
              {sameStorageBooks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </CustomSelect>
            {bookId && (
              <>
                <input
                  className="input editor-group-input"
                  list="logos-book-groups"
                  value={groupName}
                  onChange={(e) => {
                    const nextG = e.target.value;
                    setGroupName(nextG);
                    scheduleDraftPersistence(bookId, nextG, content);
                  }}
                  placeholder={tx('分组', 'Group')}
                />
                <datalist id="logos-book-groups">
                  {existingGroups.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </>
            )}
          </div>

          <div className="editor-action-group" style={{ position: 'relative' }}>
            {(!uiVis || uiVis.doc_top_menu) && (
            <div className="editor-secondary-desktop">
              {doc.source_share_id && onSyncDocFromShare && (() => {
                const remoteShare = shareItemsById?.get(doc.source_share_id);
                const hasUpd = !!remoteShare && hasRemoteShareUpdate(doc.source_share_updated_at, remoteShare.updated_at);
                return (
                  <button
                    className={`btn btn-sm btn-icon-only icon-tip-btn ${hasUpd ? 'btn-primary' : ''}`}
                    data-tip={hasUpd ? tx('共享源文档已有更新，点击同步', 'Source share updated, click to sync') : tx('从共享区同步更新', 'Sync from Shared Zone')}
                    aria-label={tx('从共享区同步更新', 'Sync from Shared Zone')}
                    disabled={syncingDocShare}
                    onClick={() => void onSyncDocFromShare(doc)}
                  >
                    <RefreshCw size={13} className={syncingDocShare ? 'spin' : ''} />
                  </button>
                );
              })()}
              {(() => {
                const parentLocked = !!books.find((b) => b.id === (bookId || doc.book_id))?.has_password;
                const docProtected = !!(doc.has_password || doc.book_has_password || parentLocked);
                if (docProtected) return null;
                const linked = findLinkedPublishedShare(myShares, docStorage, 'doc', doc.id);
                if (!linked || !onPushDocShareUpdate) return null;
                const unified = deriveUnifiedDocMeta(content, doc.path || path, undefined, title || doc.title);
                return (
                  <button
                    className="btn btn-sm btn-icon-only icon-tip-btn"
                    data-tip={tx('同步改动更新到原共享链接', 'Push changes to linked share')}
                    aria-label={tx('更新已共享文档', 'Update Linked Share')}
                    style={{ color: 'var(--accent)' }}
                    disabled={syncingDocShare}
                    onClick={() =>
                      void onPushDocShareUpdate(
                        {
                          ...doc,
                          book_id: bookId,
                          group_name: groupName,
                          title: unified.title,
                          path: unified.path,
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
              {!IS_PORTABLE_EDITION && onShareDoc && !doc.has_password && !doc.book_has_password && !doc.collection_has_password && !books.find((b) => b.id === (bookId || doc.book_id))?.has_password && !books.find((b) => b.id === (bookId || doc.book_id))?.collection_has_password && (
                <button
                  className="btn btn-sm btn-icon-only icon-tip-btn"
                  data-tip={tx('发布共享', 'Share')}
                  aria-label={tx('发布共享', 'Share')}
                  onClick={() => {
                    const unified = deriveUnifiedDocMeta(content, doc.path || path, undefined, title || doc.title);
                    onShareDoc({
                      ...doc,
                      book_id: bookId,
                      group_name: groupName,
                      title: unified.title,
                      path: unified.path,
                      content,
                    });
                  }}
                >
                  <Share2 size={13} />
                </button>
              )}
              {onManageDocPassword && (
                <>
                  <button
                    className={`btn btn-sm btn-icon-only icon-tip-btn ${doc.has_password ? 'btn-primary' : ''}`}
                    data-tip={doc.has_password ? tx('修改文档密码', 'Change Doc Password') : tx('设置文档密码', 'Set Doc Password')}
                    aria-label={doc.has_password ? tx('修改文档密码', 'Change Doc Password') : tx('设置文档密码', 'Set Doc Password')}
                    onClick={() => onManageDocPassword(doc, 'set')}
                  >
                    <Lock size={13} />
                  </button>
                  {(doc.has_password || doc.book_has_password) && !doc.locked && (
                    <button
                      className="btn btn-sm btn-icon-only icon-tip-btn"
                      data-tip={formatCooldownRemaining(doc.unlocked_until) ? tx('点击立即锁定 ({{rem}})', 'Click to lock ({{rem}})', { rem: formatCooldownRemaining(doc.unlocked_until) }) : tx('立即锁定', 'Lock Now')}
                      aria-label={tx('立即锁定', 'Lock Now')}
                      onClick={() => onManageDocPassword(doc, 'relock')}
                    >
                      <Unlock size={13} />
                    </button>
                  )}
                  {doc.has_password && (
                    <button
                      className="btn btn-sm btn-icon-only icon-tip-btn"
                      data-tip={tx('移除文档密码', 'Remove Doc Password')}
                      aria-label={tx('移除文档密码', 'Remove Doc Password')}
                      onClick={() => onManageDocPassword(doc, 'remove')}
                    >
                      <ShieldOff size={13} />
                    </button>
                  )}
                </>
              )}
              {(!isDocEffectivelyArchived(doc, books) || archivePolicy.allow_reference) && (
                <button
                  className="btn btn-sm btn-icon-only icon-tip-btn"
                  data-tip={tx('引用', 'Reference')}
                  aria-label={tx('引用', 'Reference')}
                  onClick={() => onReferenceInChat(doc)}
                >
                  <AtSign size={13} />
                </button>
              )}
              <button
                className={`btn btn-sm btn-icon-only icon-tip-btn ${exporting ? 'is-muted' : ''}`}
                data-tip={tx('导出PDF', 'Export PDF')}
                data-tip-align="right"
                aria-label={tx('导出PDF', 'Export PDF')}
                aria-disabled={exporting}
                onClick={() => {
                  if (!exporting) void handleExportPDF();
                }}
              >
                {exporting ? <Loader2 size={13} className="spin" /> : <FileDown size={13} />}
              </button>
              <button
                className={`btn btn-sm btn-icon-only icon-tip-btn ${showVersions ? 'btn-primary' : ''}`}
                data-tip={tx('版本历史', 'Version History')}
                data-tip-align="right"
                aria-label={tx('版本历史', 'Version History')}
                onClick={loadVersions}
              >
                <History size={13} />
              </button>
            </div>
            )}
            <button
              className={`btn btn-sm btn-icon-only icon-tip-btn ${dirty ? 'btn-primary' : 'is-muted'}`}
              data-tip={dirty ? tx('保存', 'Save') : tx('已保存', 'Saved')}
              data-tip-align="right"
              aria-label={dirty ? tx('保存', 'Save') : tx('已保存', 'Saved')}
              aria-disabled={!dirty || saving}
              onClick={() => {
                if (dirty && !saving) void handleSave();
              }}
            >
              {saving ? <Loader2 size={13} className="spin" /> : <Save size={13} />}
            </button>
            {(!uiVis || uiVis.doc_top_menu) && (
            <div className="editor-secondary-desktop">
              {onToggleArchive && (
                <button
                  className={`btn btn-sm btn-icon-only icon-tip-btn ${doc.archived ? 'btn-primary' : ''}`}
                  data-tip={doc.archived ? tx('取消归档', 'Unarchive') : tx('归档', 'Archive')}
                  data-tip-align="right"
                  aria-label={doc.archived ? tx('取消归档', 'Unarchive') : tx('归档', 'Archive')}
                  onClick={() => void onToggleArchive(doc.id, !doc.archived, docStorage)}
                >
                  {doc.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                </button>
              )}
              <button
                className="btn btn-sm btn-danger btn-icon-only icon-tip-btn"
                data-tip={tx('删除', 'Delete')}
                data-tip-align="right"
                aria-label={tx('删除', 'Delete')}
                onClick={askDeleteDoc}
              >
                <Trash2 size={13} />
              </button>
            </div>
            )}

            {(!uiVis || uiVis.doc_top_menu) && (
            <div ref={mobileMoreRef} className="mobile-only-btn" style={{ position: 'relative' }}>
              <button
                type="button"
                className={`btn btn-sm btn-icon-only ${mobileMoreOpen ? 'btn-primary' : ''}`}
                onClick={() => setMobileMoreOpen((v) => !v)}
                aria-label={tx('更多操作', 'More Actions')}
                title={tx('更多操作', 'More Actions')}
              >
                <MoreVertical size={14} />
              </button>
              {mobileMoreOpen && (
                <div className="editor-mobile-more-menu" onClick={(e) => e.stopPropagation()}>
                  {(!uiVis || uiVis.doc_top_menu) && docStorage === 'local' && canRevealLocal && (
                    <button type="button" onClick={() => { setMobileMoreOpen(false); onRevealDoc(doc); }}>
                      <FolderOpen size={14} /> {tx('打开所在目录', 'Reveal in Folder')}
                    </button>
                  )}
                  {(!uiVis || uiVis.doc_top_menu) && (webCloudOnly || (!IS_PORTABLE_EDITION && onSyncDocStorage)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMoreOpen(false);
                        if (webCloudOnly) {
                          handleDownloadLocalFile();
                        } else if (onSyncDocStorage) {
                          void onSyncDocStorage(doc, docStorage === 'cloud' ? 'local' : 'cloud');
                        }
                      }}
                    >
                      {webCloudOnly || docStorage === 'cloud' ? <HardDriveDownload size={14} /> : <CloudUpload size={14} />}
                      {webCloudOnly ? tx('存本地（下载 .md）', 'Download .md') : docStorage === 'cloud' ? tx('保存到本地', 'Save to Local') : tx('上传至云端', 'Upload to Cloud')}
                    </button>
                  )}
                  {(!isDocEffectivelyArchived(doc, books) || archivePolicy.allow_reference) && (
                    <button type="button" onClick={() => { setMobileMoreOpen(false); onReferenceInChat(doc); }}>
                      <AtSign size={14} /> {tx('引用至助手', 'Reference in Chat')}
                    </button>
                  )}
                  {!IS_PORTABLE_EDITION && onShareDoc && !doc.has_password && !doc.book_has_password && !doc.collection_has_password && !books.find((b) => b.id === (bookId || doc.book_id))?.has_password && !books.find((b) => b.id === (bookId || doc.book_id))?.collection_has_password && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMoreOpen(false);
                        const unified = deriveUnifiedDocMeta(content, doc.path || path, undefined, title || doc.title);
                        onShareDoc({ ...doc, book_id: bookId, group_name: groupName, title: unified.title, path: unified.path, content });
                      }}
                    >
                      <Share2 size={14} /> {tx('发布共享', 'Share')}
                    </button>
                  )}
                  {onManageDocPassword && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMoreOpen(false);
                          onManageDocPassword(doc, 'set');
                        }}
                      >
                        <Lock size={14} /> {doc.has_password ? tx('修改文档密码', 'Change Doc Password') : tx('设置文档密码', 'Set Doc Password')}
                      </button>
                      {(doc.has_password || doc.book_has_password) && !doc.locked && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMoreOpen(false);
                            onManageDocPassword(doc, 'relock');
                          }}
                        >
                          <Unlock size={14} /> {tx('立即锁定', 'Lock Now')}
                        </button>
                      )}
                      {doc.has_password && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMoreOpen(false);
                            onManageDocPassword(doc, 'remove');
                          }}
                        >
                          <ShieldOff size={14} /> {tx('移除文档密码', 'Remove Doc Password')}
                        </button>
                      )}
                    </>
                  )}
                  <button type="button" onClick={() => { setMobileMoreOpen(false); if (!exporting) void handleExportPDF(); }}>
                    <FileDown size={14} /> {tx('导出 PDF', 'Export PDF')}
                  </button>
                  <button type="button" onClick={() => { setMobileMoreOpen(false); loadVersions(); }}>
                    <History size={14} /> {tx('版本历史', 'Version History')}
                  </button>
                  {onToggleArchive && (
                    <button type="button" onClick={() => { setMobileMoreOpen(false); void onToggleArchive(doc.id, !doc.archived, docStorage); }}>
                      {doc.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                      {doc.archived ? tx('取消归档', 'Unarchive') : tx('归档文档', 'Archive Doc')}
                    </button>
                  )}
                  <button type="button" style={{ color: 'var(--danger)' }} onClick={() => { setMobileMoreOpen(false); askDeleteDoc(); }}>
                    <Trash2 size={14} /> {tx('删除文档', 'Delete Doc')}
                  </button>
                </div>
              )}
            </div>
            )}
          </div>
        </div>
      </div>

      {doc.archived && onToggleArchive && (
        <div className="editor-archived-bar">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Archive size={13} />
            {tx('当前文档已归档', 'This document is archived')}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void onToggleArchive(doc.id, false, docStorage)}
          >
            <ArchiveRestore size={12} /> {tx('恢复至知识库', 'Restore to Library')}
          </button>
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
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>{tx('版本历史', 'Version History')}</div>
          {versions.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>{tx('暂无历史快照', 'No history snapshots')}</div>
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
                      applyContentWithHistory(v.content);
                    }}
                  >
                    {tx('恢复', 'Restore')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {hasHandwritingDocSuffix(doc.path || path) ? (
        <HandwritingDocEditor
          ref={lhwEditorRef}
          title={title || doc.title}
          content={content}
          ownerKey={accountKey}
          onChangeContent={(nextJson) => {
            setContent(nextJson);
            contentRef.current = nextJson;
            scheduleDraftPersistence(bookId, groupName, nextJson);
          }}
          onHistoryStateChange={(canUndo, canRedo) => setLhwHist({ canUndo, canRedo })}
          onConvertToMarkdown={onConvertHandwritingToMarkdown}
        />
      ) : (
      <div ref={splitRef} className={`editor-split mode-${viewMode}`}>
        {viewMode !== 'split' &&
          outlineOpen &&
          !hasSheetDocSuffix(doc.path || path) &&
          !hasQuotesDocSuffix(doc.path || path) &&
          !isResumeMarkdownDoc(content, doc.path || path) && (
          <aside className="doc-outline-pane" aria-label={tx('文档大纲', 'Outline')}>
            <div className="doc-outline-head">
              <span className="doc-outline-title">
                <ListTree size={13} color="var(--accent)" />
                <span>{tx('大纲', 'Outline')}</span>
                <span className="badge mono" style={{ fontSize: 10, padding: '1px 5px' }}>
                  {outlineHeadings.length}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-sm btn-icon-only"
                title={tx('收起大纲', 'Collapse Outline')}
                aria-label={tx('收起大纲', 'Collapse Outline')}
                onClick={toggleOutlinePanel}
              >
                <X size={12} />
              </button>
            </div>
            <div className="doc-outline-list">
              {outlineHeadings.length === 0 ? (
                <div className="doc-outline-empty">{tx('暂无标题（支持 # 至 ###### 一到六级标题）', 'No headings (# to ######)')}</div>
              ) : (
                outlineHeadings.map((h, idx) => {
                  const label = cleanOutlineTitle(h.title) || tx('标题 H{{level}}', 'Heading H{{level}}', { level: h.level });
                  return (
                    <button
                      key={`${h.charOffset}-${idx}`}
                      type="button"
                      className={`doc-outline-item level-${h.level} ${activeOutlineIdx === idx ? 'is-active' : ''}`}
                      style={{ paddingLeft: 10 + (h.level - 1) * 11 }}
                      title={label}
                      onClick={() => jumpToOutlineHeading(idx)}
                    >
                      <span className="doc-outline-level">H{h.level}</span>
                      <span className="doc-outline-text">{label}</span>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}
        {viewMode !== 'preview' && (
          <div
            className="editor-col"
            style={viewMode === 'split' ? { width: `${splitPct}%` } : { flex: '1 1 0%', minWidth: 0 }}
          >
            {viewMode === 'visual' ? (
              hasSheetDocSuffix(doc.path || path) ? (
                <SheetDocEditor
                  title={title || doc.title}
                  content={content}
                  onChangeContent={(nextRaw) => {
                    setContent(nextRaw);
                    contentRef.current = nextRaw;
                    scheduleDraftPersistence(bookId, groupName, nextRaw);
                  }}
                />
              ) : hasQuotesDocSuffix(doc.path || path) ? (
                <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 14 }}>
                  <QuotesPlayerView spec={parseQuotesDoc(content).spec} />
                </div>
              ) : isResumeMarkdownDoc(content, doc.path || path) ? (
                <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                  <div className="resume-kb-guard-bar">
                    <span>
                      {tx('专用格式化文档（.fdoc.md · 仅解析 @doc 指令协议）', 'Dedicated Formatted Doc (.fdoc.md · @doc protocol only)')}
                    </span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {onOpenToolWithDoc && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => onOpenToolWithDoc('resume', { ...doc, title: title || doc.title, content })}
                        >
                          {tx('在格式化文档工坊编辑', 'Edit in Formatted Docs')}
                        </button>
                      )}
                      <button type="button" className="btn btn-sm" onClick={() => setViewMode('edit')}>
                        {tx('源码模式', 'Source Code')}
                      </button>
                    </div>
                  </div>
                  <div ref={visualScrollRef} className="preview-scroll" style={{ flex: 1, minHeight: 0, padding: 14 }}>
                    <ResumeRenderer code={content} />
                  </div>
                </div>
              ) : (
                <div
                  style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
                  onPointerDown={clearDocTouchState}
                >
                  <VisualMarkdownEditor
                    ref={visualEditorRef}
                    docId={doc?.id}
                    value={content}
                    scrollContainerRef={visualScrollRef}
                    onScrollChange={() => scheduleScrollSave('visual')}
                    onReady={handleVisualReady}
                    onTouchStartSurface={(e) => recordDocSurfaceTouchStart(e, 'visual')}
                    onContextMenuRequest={(e, sel, range) => openDocContextMenu(e, 'visual', sel, range)}
                    onChange={(nextMd) => {
                      setContent(nextMd);
                      contentRef.current = nextMd;
                      scheduleDraftPersistence(bookId, groupName, nextMd);
                    }}
                    onSaveShortcut={() => {
                      if (dirty && !saving) void handleSave();
                    }}
                  />
                </div>
              )
            ) : (
              <textarea
                ref={editorRef}
                className={`editor-area${isDocVerticalMongolian(content) ? ' mongolian-vertical' : ''}`}
                spellCheck={false}
                value={content}
                onPointerDown={clearDocTouchState}
                onTouchStart={(e) => recordDocSurfaceTouchStart(e, 'editor')}
                onChange={(e) => {
                  const nextMd = e.target.value;
                  const nowMs = Date.now();
                  if (nowMs - lastTypingSnapTimeRef.current > 450 || Math.abs(nextMd.length - contentRef.current.length) > 4 || nextMd.endsWith('\n')) {
                    pushUndoSnapshot(contentRef.current);
                    lastTypingSnapTimeRef.current = nowMs;
                  }
                  setContent(nextMd);
                  contentRef.current = nextMd;
                  scheduleDraftPersistence(bookId, groupName, nextMd);
                }}
                onScroll={() => {
                  if (ctxMenu) setCtxMenu(null);
                  syncScrollTo('editor');
                  scheduleScrollSave('editor');
                }}
                onContextMenu={(e) => openDocContextMenu(e, 'editor')}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    if (dirty && !saving) void handleSave();
                    return;
                  }
                  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
                    const k = e.key.toLowerCase();
                    if (k === 'z' && !e.shiftKey && undoStackRef.current.length > 0) {
                      e.preventDefault();
                      handleUndo();
                    } else if ((k === 'y' || (k === 'z' && e.shiftKey)) && redoStackRef.current.length > 0) {
                      e.preventDefault();
                      handleRedo();
                    }
                  }
                }}
                placeholder={tx('输入 Markdown 与 LaTeX 公式...', 'Type Markdown & LaTeX formulas...')}
              />
            )}
          </div>
        )}
        {viewMode === 'split' && (
          <div className="resizer-v" onMouseDown={startSplitDrag} />
        )}
        {(viewMode === 'split' || viewMode === 'preview') && (
          <div className="preview-col">
            <div
              ref={previewScrollRef}
              className="preview-scroll"
              onPointerDown={clearDocTouchState}
              onTouchStart={(e) => recordDocSurfaceTouchStart(e, 'preview')}
              onScrollCapture={(e) => {
                const target = e.target as HTMLElement | null;
                const isMainScroll = target === e.currentTarget || !!target?.classList?.contains('mongolian-vertical');
                if (!isMainScroll) return;
                if (ctxMenu) setCtxMenu(null);
                syncScrollTo('preview');
                scheduleScrollSave('preview');
              }}
              onContextMenu={(e) => openDocContextMenu(e, 'preview')}
            >
              {hasPlanDocSuffix(doc.path || path) && (
                <div className="resume-kb-guard-bar" style={{ marginBottom: 10, borderRadius: 8 }}>
                  <span>
                    {(() => {
                      const items = parsePlanDocument(deferredContent);
                      const doneCount = items.filter((x) => x.status === 'done').length;
                      return tx(`计划表衍生文档（.plan.md）· 共 ${items.length} 项计划（已完成 ${doneCount} 项）`, `Planner (.plan.md) · ${doneCount}/${items.length} completed`);
                    })()}
                  </span>
                  {onOpenToolWithDoc && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => onOpenToolWithDoc('planner', { ...doc, title: title || doc.title, content })}
                    >
                      {tx('在计划表工坊管理日程', 'Open in Planner')}
                    </button>
                  )}
                </div>
              )}
              {hasQuotesDocSuffix(doc.path || path) ? (
                <QuotesPlayerView spec={parseQuotesDoc(deferredContent).spec} compact />
              ) : hasSheetDocSuffix(doc.path || path) ? (
                <MarkdownLatexView content={sheetDocToMarkdownPreview(deferredContent)} theme={theme} onOpenWikiLink={onOpenWikiLink} />
              ) : isResumeMarkdownDoc(deferredContent, doc.path || path) ? (
                <ResumeRenderer code={deferredContent} />
              ) : (
                <MarkdownLatexView content={deferredContent} theme={theme} onOpenWikiLink={onOpenWikiLink} />
              )}
            </div>
          </div>
        )}
      </div>
      )}

      {ctxMenu && (
        <>
          <div
            ref={ctxMenuRef}
            className="doc-ctx-menu"
            style={{ left: ctxMenu.x, top: ctxMenu.y }}
            onContextMenu={(e) => e.preventDefault()}
            onMouseOver={(e) => {
              const tgt = e.target as Node;
              const insideAny =
                insertAnchorRef.current?.contains(tgt) ||
                translateAnchorRef.current?.contains(tgt) ||
                phoneticAnchorRef.current?.contains(tgt);
              if (!insideAny) {
                scheduleCloseSubMenu();
              }
            }}
          >
            {ctxMenu.source === 'editor' && (
              <button
                className="doc-ctx-item"
                disabled={!ctxMenu.selectedText}
                onMouseEnter={() => setSubMenu(null)}
                onClick={() => void handleCtxCut()}
              >
                <span className="doc-ctx-item-left"><Scissors size={13} /> {tx('剪切', 'Cut')}</span>
                <span className="doc-ctx-shortcut">Ctrl+X</span>
              </button>
            )}
            <button
              className="doc-ctx-item"
              onMouseEnter={() => setSubMenu(null)}
              onClick={() => void handleCtxCopy()}
            >
              <span className="doc-ctx-item-left"><Copy size={13} /> {ctxMenu.selectedText ? tx('复制选中内容', 'Copy Selection') : tx('复制全文 Markdown', 'Copy Full Markdown')}</span>
              <span className="doc-ctx-shortcut">Ctrl+C</span>
            </button>
            {ctxMenu.source === 'editor' && (
              <button
                className="doc-ctx-item"
                onMouseEnter={() => setSubMenu(null)}
                onClick={() => void handleCtxPaste()}
              >
                <span className="doc-ctx-item-left"><Clipboard size={13} /> {tx('粘贴', 'Paste')}</span>
                <span className="doc-ctx-shortcut">Ctrl+V</span>
              </button>
            )}
            <button
              className="doc-ctx-item"
              onMouseEnter={() => setSubMenu(null)}
              onClick={handleCtxSelectAll}
            >
              <span className="doc-ctx-item-left"><Edit3 size={13} /> {tx('全选', 'Select All')}</span>
              <span className="doc-ctx-shortcut">Ctrl+A</span>
            </button>

            <div className="doc-ctx-sep" />
            <div
              ref={translateAnchorRef}
              onMouseEnter={() => openSubMenu('translate', translateAnchorRef.current, 186, 92)}
              onMouseLeave={scheduleCloseSubMenu}
            >
              <button
                type="button"
                className={`doc-ctx-item ${subMenu?.kind === 'translate' ? 'submenu-open' : ''}`}
                onClick={() => void runDocTranslation()}
              >
                <span className="doc-ctx-item-left">
                  <Languages size={13} /> {ctxMenu.selectedText.trim() ? tx('翻译选中内容', 'Translate Selection') : tx('全文翻译', 'Translate Document')}
                </span>
                <ChevronRight size={13} style={{ color: 'var(--text-faint)' }} />
              </button>
            </div>
            <div
              ref={phoneticAnchorRef}
              onMouseEnter={() => openSubMenu('phonetic', phoneticAnchorRef.current, 212, 160)}
              onMouseLeave={scheduleCloseSubMenu}
            >
              <button
                type="button"
                className={`doc-ctx-item ${subMenu?.kind === 'phonetic' ? 'submenu-open' : ''}`}
                onClick={() => void runDocPhonetics()}
              >
                <span className="doc-ctx-item-left">
                  <BookType size={13} /> {ctxMenu.selectedText.trim() ? tx('为选中内容标音', 'Phonetics for Selection') : tx('全文标音', 'Phonetics for Document')}
                </span>
                <ChevronRight size={13} style={{ color: 'var(--text-faint)' }} />
              </button>
            </div>
            <button
              type="button"
              className="doc-ctx-item"
              onMouseEnter={() => setSubMenu(null)}
              onClick={() => runDocReadAloud()}
            >
              <span className="doc-ctx-item-left">
                <Volume2 size={13} /> {ctxMenu.selectedText.trim() ? tx('朗读选中内容', 'Read Selection') : tx('朗读全文', 'Read Aloud')}
              </span>
            </button>

            {ctxMenu.source === 'editor' && (
              <>
                <div className="doc-ctx-sep" />
                <button
                  className="doc-ctx-item"
                  onMouseEnter={() => setSubMenu(null)}
                  onClick={() => applyEditorSnippet('**', '**', tx('加粗文本', 'Bold text'))}
                >
                  <span className="doc-ctx-item-left"><Bold size={13} /> {tx('加粗', 'Bold')}</span>
                  <span className="doc-ctx-shortcut">**...**</span>
                </button>
                <button
                  className="doc-ctx-item"
                  onMouseEnter={() => setSubMenu(null)}
                  onClick={() => applyEditorSnippet('*', '*', tx('斜体文本', 'Italic text'))}
                >
                  <span className="doc-ctx-item-left"><Italic size={13} /> {tx('斜体', 'Italic')}</span>
                  <span className="doc-ctx-shortcut">*...*</span>
                </button>
                <div
                  ref={insertAnchorRef}
                  onMouseEnter={() => openSubMenu('insert', insertAnchorRef.current, 216, 228)}
                  onMouseLeave={scheduleCloseSubMenu}
                >
                  <button
                    type="button"
                    className={`doc-ctx-item ${subMenu?.kind === 'insert' ? 'submenu-open' : ''}`}
                    aria-haspopup="menu"
                    aria-expanded={subMenu?.kind === 'insert'}
                    onFocus={() => openSubMenu('insert', insertAnchorRef.current, 216, 228)}
                    onClick={() => openSubMenu('insert', insertAnchorRef.current, 216, 228)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openSubMenu('insert', insertAnchorRef.current, 216, 228);
                      } else if (e.key === 'ArrowLeft') {
                        setSubMenu(null);
                      }
                    }}
                  >
                    <span className="doc-ctx-item-left"><Sigma size={13} /> {tx('插入公式与模块', 'Insert Formula / Block')}</span>
                    <ChevronRight size={13} style={{ color: 'var(--text-faint)' }} />
                  </button>
                </div>
              </>
            )}

          {ctxMenu.source === 'preview' && ctxMenu.formulaLatex && onCalculateFormulaInWorkbench && (
            <>
              <div className="doc-ctx-sep" />
              <button
                className="doc-ctx-item"
                onClick={() => {
                  const tex = ctxMenu.formulaLatex!;
                  setCtxMenu(null);
                  onCalculateFormulaInWorkbench(tex);
                }}
              >
                <span className="doc-ctx-item-left"><Calculator size={13} /> {tx('跳转到工作台计算', 'Calculate in Workbench')}</span>
              </button>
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
                <span className="doc-ctx-item-left"><PenTool size={13} /> {tx('跳转到工作台编辑', 'Edit in Workbench')}</span>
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
                onAskAssistant(prompt, doc, 'doc_context');
              } else {
                onReferenceInChat(doc);
              }
            }}
          >
            <span className="doc-ctx-item-left"><Sparkles size={13} /> {ctxMenu.selectedText ? tx('让 AI 解析/润色选中片段', 'Ask AI about Selection') : tx('让 AI 总结/审校本文档', 'Ask AI to Summarize / Review')}</span>
          </button>
          <button
            className="doc-ctx-item"
            onClick={() => {
              setCtxMenu(null);
              onReferenceInChat(doc);
            }}
          >
            <span className="doc-ctx-item-left"><AtSign size={13} /> {tx('引用到对话', 'Reference in Chat')}</span>
          </button>
          {onOpenToolWithDoc && isResumeMarkdownDoc(content, doc.path || path) && (
            <button
              className="doc-ctx-item"
              onClick={() => {
                setCtxMenu(null);
                onOpenToolWithDoc('resume', { ...doc, title: title || doc.title, content });
              }}
            >
              <span className="doc-ctx-item-left"><FileText size={13} /> {tx('在简历工坊填写/定制', 'Open in Resume Studio')}</span>
            </button>
          )}
          {onOpenToolWithDoc && quizEnabled && (
            <button
              className="doc-ctx-item"
              onClick={() => {
                setCtxMenu(null);
                onOpenToolWithDoc('quiz', { ...doc, title: title || doc.title, content });
              }}
            >
              <span className="doc-ctx-item-left"><ClipboardCheck size={13} /> {tx('导入到测验工具', 'Send to Quiz Tool')}</span>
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
            <span className="doc-ctx-item-left"><Save size={13} /> {dirty ? tx('保存文档', 'Save Document') : tx('已保存', 'Saved')}</span>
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
            <span className="doc-ctx-item-left"><FileDown size={13} /> {tx('导出 PDF', 'Export PDF')}</span>
          </button>
          {onOpenReadingInfo && (
            <button
              className="doc-ctx-item"
              onMouseEnter={() => setSubMenu(null)}
              onClick={() => {
                setCtxMenu(null);
                onOpenReadingInfo({ type: 'doc', doc, liveContent: contentRef.current });
              }}
            >
              <span className="doc-ctx-item-left"><Clock size={13} /> {tx('阅读信息', 'Reading Info')}</span>
            </button>
          )}
          <button
            className="doc-ctx-item"
            onClick={() => {
              setCtxMenu(null);
              void loadVersions();
            }}
          >
            <span className="doc-ctx-item-left"><History size={13} /> {tx('版本历史', 'Version History')}</span>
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
                {webCloudOnly ? tx('存本地（下载 Markdown）', 'Save Local (.md)') : docStorage === 'cloud' ? tx('保存到本地', 'Save to Local') : tx('上传至云端', 'Upload to Cloud')}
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
              <span className="doc-ctx-item-left"><FolderOpen size={13} /> {tx('打开所在目录', 'Reveal in Folder')}</span>
            </button>
          )}
          <div className="doc-ctx-sep" />
          <button
            className="doc-ctx-item danger"
            onMouseEnter={() => setSubMenu(null)}
            onClick={() => {
              setCtxMenu(null);
              void askDeleteDoc();
            }}
          >
            <span className="doc-ctx-item-left"><Trash2 size={13} /> {tx('删除文档', 'Delete Doc')}</span>
          </button>
        </div>

        {subMenu && (
          <div
            ref={ctxSubMenuRef}
            className="doc-ctx-menu doc-ctx-submenu"
            role="menu"
            style={{ left: subMenu.x, top: subMenu.y }}
            onMouseEnter={clearSubCloseTimer}
            onMouseLeave={scheduleCloseSubMenu}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setSubMenu(null);
            }}
          >
            {subMenu.kind === 'insert' && (
              <>
                <button className="doc-ctx-item" onClick={() => { setSubMenu(null); applyEditorSnippet('$', '$', 'E = mc^2'); }}>
                  <span className="doc-ctx-item-left"><Sigma size={13} /> {tx('插入行内公式', 'Inline Formula')}</span>
                  <span className="doc-ctx-shortcut">$...$</span>
                </button>
                <button className="doc-ctx-item" onClick={() => { setSubMenu(null); applyEditorSnippet('\n$$\n', '\n$$\n', '\\int_{a}^{b} f(x)\\,\\mathrm{d}x'); }}>
                  <span className="doc-ctx-item-left"><Sigma size={13} /> {tx('插入块级公式', 'Block Formula')}</span>
                  <span className="doc-ctx-shortcut">$$...$$</span>
                </button>
                <button className="doc-ctx-item" onClick={() => { setSubMenu(null); applyEditorSnippet('## ', '', tx('二级标题', 'Heading 2'), true); }}>
                  <span className="doc-ctx-item-left"><Heading2 size={13} /> {tx('插入二级标题', 'Insert Heading 2')}</span>
                  <span className="doc-ctx-shortcut">##</span>
                </button>
                <button className="doc-ctx-item" onClick={() => { setSubMenu(null); applyEditorSnippet('> ', '', tx('引用说明内容', 'Blockquote text'), true); }}>
                  <span className="doc-ctx-item-left"><Quote size={13} /> {tx('插入引用块', 'Insert Blockquote')}</span>
                  <span className="doc-ctx-shortcut">&gt;</span>
                </button>
                <button
                  className="doc-ctx-item"
                  onClick={() => { setSubMenu(null); applyEditorSnippet('\n```circuit\ntitle: 电路图\n', '\n```\n', 'terminal (60,70)\nrbox (64,70) -> (240,70) : R\nterminal (244,70)'); }}
                >
                  <span className="doc-ctx-item-left"><PenTool size={13} /> {tx('插入科学绘图块', 'Insert Diagram Block')}</span>
                  <span className="doc-ctx-shortcut">```</span>
                </button>
                <button className="doc-ctx-item" onClick={() => { setSubMenu(null); applyEditorSnippet('\n```\n', '\n```\n', tx('// 代码片段', '// code snippet')); }}>
                  <span className="doc-ctx-item-left"><Code size={13} /> {tx('插入代码块', 'Insert Code Block')}</span>
                  <span className="doc-ctx-shortcut">```</span>
                </button>
              </>
            )}

            {subMenu.kind === 'translate' && (
              <>
                <div
                  ref={translateFreeAnchorRef}
                  onMouseEnter={() => openThirdMenu('translate-free', translateFreeAnchorRef.current, 198, 140)}
                  onMouseLeave={scheduleCloseThirdMenu}
                >
                  <button
                    type="button"
                    className={`doc-ctx-item ${thirdMenu?.kind === 'translate-free' ? 'submenu-open' : ''}`}
                    onClick={() => void runDocTranslation('free')}
                  >
                    <span className="doc-ctx-item-left"><Languages size={13} /> {tx('机器翻译', 'Machine Translate')}</span>
                    <ChevronRight size={13} style={{ color: 'var(--text-faint)' }} />
                  </button>
                </div>
                <div
                  ref={translateAiAnchorRef}
                  onMouseEnter={() => openThirdMenu('translate-ai', translateAiAnchorRef.current, 198, 140)}
                  onMouseLeave={scheduleCloseThirdMenu}
                >
                  <button
                    type="button"
                    className={`doc-ctx-item ${thirdMenu?.kind === 'translate-ai' ? 'submenu-open' : ''}`}
                    onClick={() => void runDocTranslation('ai')}
                  >
                    <span className="doc-ctx-item-left"><Sparkles size={13} /> {tx('AI 翻译', 'AI Translate')}</span>
                    <ChevronRight size={13} style={{ color: 'var(--text-faint)' }} />
                  </button>
                </div>
              </>
            )}

            {subMenu.kind === 'phonetic' && (
              <>
                <button className="doc-ctx-item" onClick={() => void runDocPhonetics('bubble')}>
                  <span className="doc-ctx-item-left"><BookType size={13} /> {tx('提示气泡注音', 'Bubble Phonetics')}</span>
                </button>
                <button className="doc-ctx-item" onClick={() => void runDocPhonetics('bilingual')}>
                  <span className="doc-ctx-item-left"><BookType size={13} /> {tx('逐行对照标音', 'Interlinear Phonetics')}</span>
                </button>
                <button className="doc-ctx-item" onClick={() => void runDocPhonetics('replace')}>
                  <span className="doc-ctx-item-left"><BookType size={13} /> {tx('直接覆盖原文本', 'Replace In-Place')}</span>
                </button>
              </>
            )}
          </div>
        )}

        {subMenu?.kind === 'translate' && thirdMenu && (
          <div
            ref={ctxThirdMenuRef}
            className="doc-ctx-menu doc-ctx-thirdmenu"
            role="menu"
            style={{ left: thirdMenu.x, top: thirdMenu.y }}
            onMouseEnter={() => {
              clearSubCloseTimer();
              clearThirdCloseTimer();
            }}
            onMouseLeave={() => {
              scheduleCloseThirdMenu();
              scheduleCloseSubMenu();
            }}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setThirdMenu(null);
            }}
          >
            <button
              className="doc-ctx-item"
              onClick={() => void runDocTranslation(thirdMenu.kind === 'translate-ai' ? 'ai' : 'free', 'bubble')}
            >
              <span className="doc-ctx-item-left">
                {thirdMenu.kind === 'translate-ai' ? <Sparkles size={13} /> : <Languages size={13} />} {tx('提示气泡', 'Bubble')}
              </span>
            </button>
            <button
              className="doc-ctx-item"
              onClick={() => void runDocTranslation(thirdMenu.kind === 'translate-ai' ? 'ai' : 'free', 'bilingual')}
            >
              <span className="doc-ctx-item-left">
                {thirdMenu.kind === 'translate-ai' ? <Sparkles size={13} /> : <Languages size={13} />} {tx('双语对照', 'Bilingual')}
              </span>
            </button>
            <button
              className="doc-ctx-item"
              onClick={() => void runDocTranslation(thirdMenu.kind === 'translate-ai' ? 'ai' : 'free', 'replace')}
            >
              <span className="doc-ctx-item-left">
                {thirdMenu.kind === 'translate-ai' ? <Sparkles size={13} /> : <Languages size={13} />} {tx('直接覆盖', 'Replace')}
              </span>
            </button>
          </div>
        )}
        </>
      )}

      <LinguisticsBubblePanel
        bubble={lingBubble}
        accountKey={accountKey === 'guest' ? '' : accountKey}
        onClose={() => setLingBubble(null)}
        onSwitchTranslateEngine={(nextEngine) => {
          if (!lingBubble) return;
          void (async () => {
            setLingBubble((prev) => (prev ? { ...prev, loading: true, error: undefined } : null));
            try {
              const prefs = loadUserLinguisticsPrefs(null, accountKey === 'guest' ? '' : accountKey);
              const res = await api.translateText({
                text: lingBubble.sourceText,
                mode: nextEngine,
                engine: nextEngine === 'free' ? prefs.translate_free_provider : 'ai',
                target_lang: prefs.translate_target_lang,
                context: title || doc?.title || '',
              });
              setLingBubble((prev) =>
                prev
                  ? {
                      ...prev,
                      title: nextEngine === 'ai' ? tx('AI 智能翻译', 'AI Translate') : tx('快速翻译（机翻）', 'Quick Machine Translate'),
                      translation: res,
                      loading: false,
                    }
                  : null,
              );
            } catch (e: any) {
              setLingBubble((prev) => (prev ? { ...prev, error: e?.message || tx('切换翻译失败', 'Failed to switch engine'), loading: false } : null));
            }
          })();
        }}
        onApplyMode={(mode) => {
          if (!lingBubble) return;
          if (lingBubble.kind === 'translate' && lingBubble.translation) {
            const textToApply =
              mode === 'bilingual'
                ? buildBilingualTranslationMarkdown(lingBubble.sourceText, lingBubble.translation.pairs)
                : lingBubble.translation.translated_text;
            applyLinguisticsTextUpdate(textToApply);
            setLingBubble(null);
          } else if (lingBubble.kind === 'phonetic' && lingBubble.phonetic) {
            const textToApply = mode === 'bilingual' ? lingBubble.phonetic.bilingualText : lingBubble.phonetic.replacedText;
            applyLinguisticsTextUpdate(textToApply);
            setLingBubble(null);
          }
        }}
      />
    </div>
  );
};
