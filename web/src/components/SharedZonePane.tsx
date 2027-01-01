import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatChinaDate } from '../utils/chinaTime';
import {
  BookOpen,
  Check,
  Clock,
  Download,
  Edit3,
  Eye,
  FileDown,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  Globe,
  Heart,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Link2,
  List as ListIcon,
  Loader2,
  Plus,
  AtSign,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  Upload,
  User,
  UserCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import {
  api,
  downloadSharedItemFile,
  getDefaultServerUrl,
  isAbortError,
  MAX_SHARE_BYTES,
  resolveArtifactUrl,
  resolvePublicShareUrl,
} from '../api';
import { dispatchOpenFilePreview } from './FilePreviewModal';
import { claimContextMenu, registerContextMenu } from '../utils/contextMenuBus';
import { browserLocalStore } from '../services/localStore';
import {
  Book,
  CloudUser,
  Collection,
  DocSummary,
  Document,
  ShareChapter,
  ShareCollectionBook,
  ShareCollectionDoc,
  ShareCollectionMeta,
  ShareItem,
  ShareKind,
} from '../types';
import { isCustomImageCover, isDocEffectivelyArchived, groupAndOrderBookDocs } from '../utils/bookUtils';
import { taskStatus } from '../utils/taskStatus';
import {
  findLinkedPublishedShare,
  hasRemoteShareUpdate,
  rememberPublishedShareLink,
  syncShareToLocalBook,
  syncShareToLocalDoc,
} from '../utils/shareSync';
import { BookCoverPicker, BookCoverThumb } from './BookCoverPicker';
import { CustomSelect } from './CustomSelect';
import { LogosQRCardModal } from './LogosQRCard';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';
import { ShareCommentsSection } from './ShareCommentsSection';
import { translateText, useI18n } from '../i18n';

export interface SharePrefill {
  kind: ShareKind;
  title?: string;
  author?: string;
  cover?: string;
  description?: string;
  tags?: string[];
  sourceCollectionId?: string;
  sourceBookId?: string;
  sourceDocId?: string;
  sourceStorage?: 'local' | 'cloud';
  content?: string;
  chapters?: ShareChapter[];
  collectionBooks?: ShareCollectionBook[];
  collectionDocs?: ShareCollectionDoc[];
  imageFile?: File | null;
  imagePreviewUrl?: string;
  overwriteShareId?: string;
  overwriteShareTitle?: string;
}

interface SharePublishModalProps {
  collections?: Collection[];
  books: Book[];
  docs: DocSummary[];
  cloudUser: CloudUser | null;
  webCloudOnly: boolean;
  myShares?: ShareItem[];
  prefill?: SharePrefill | null;
  onRequireAuth: () => void;
  onClose: () => void;
  onPublished: (item: ShareItem) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getPublisherName(item: Pick<ShareItem, 'publisher_name' | 'author_name'>): string {
  return (item.publisher_name || item.author_name || translateText('Logos 用户', 'Logos User')).trim();
}

export const SharePublishModal: React.FC<SharePublishModalProps> = ({
  collections = [],
  books,
  docs,
  cloudUser,
  webCloudOnly,
  myShares = [],
  prefill,
  onRequireAuth,
  onClose,
  onPublished,
}) => {
  const dialog = useDialog();
  const { tx } = useI18n();
  const [kind, setKind] = useState<ShareKind>(prefill?.kind || 'doc');
  const [title, setTitle] = useState(prefill?.title || '');
  const [author, setAuthor] = useState(
    prefill?.author || cloudUser?.display_name || cloudUser?.username || '',
  );
  const [cover, setCover] = useState(prefill?.cover || '');
  const [description, setDescription] = useState(prefill?.description || '');
  const [tagsRaw, setTagsRaw] = useState((prefill?.tags || []).join(', '));

  const defaultSourceStorage: 'local' | 'cloud' = prefill?.sourceStorage || (cloudUser ? 'cloud' : 'local');
  const [selectedCollectionKey, setSelectedCollectionKey] = useState(
    prefill?.sourceCollectionId ? `${defaultSourceStorage}:${prefill.sourceCollectionId}` : '',
  );
  const [selectedBookKey, setSelectedBookKey] = useState(
    prefill?.sourceBookId ? `${defaultSourceStorage}:${prefill.sourceBookId}` : '',
  );
  const [selectedDocKey, setSelectedDocKey] = useState(
    prefill?.sourceDocId ? `${defaultSourceStorage}:${prefill.sourceDocId}` : '',
  );
  const [docContent, setDocContent] = useState(prefill?.content || '');
  const [customChapters, setCustomChapters] = useState<ShareChapter[]>(prefill?.chapters || []);
  const [collectionBooks, setCollectionBooks] = useState<ShareCollectionBook[]>(prefill?.collectionBooks || []);
  const [collectionDocs, setCollectionDocs] = useState<ShareCollectionDoc[]>(prefill?.collectionDocs || []);
  const [overwriteShareId, setOverwriteShareId] = useState(prefill?.overwriteShareId || '');
  const [overwriteEnabled, setOverwriteEnabled] = useState(Boolean(prefill?.overwriteShareId));

  const [imageFile, setImageFile] = useState<File | null>(prefill?.imageFile || null);
  const [imagePreview, setImagePreview] = useState<string>(prefill?.imagePreviewUrl || '');
  const [submitting, setSubmitting] = useState(false);
  const [loadingSource, setLoadingSource] = useState(false);
  const [estBytes, setEstBytes] = useState(0);
  const [updateExisting, setUpdateExisting] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isPrivilegedPublisher = Boolean(
    cloudUser?.is_admin ||
      cloudUser?.is_top_admin ||
      cloudUser?.role === 'admin' ||
      cloudUser?.role === 'top_admin',
  );

  const [srcStorage, srcEntityId] = useMemo(() => {
    const rawKey =
      kind === 'collection'
        ? selectedCollectionKey
        : kind === 'book'
          ? selectedBookKey
          : kind === 'doc'
            ? selectedDocKey
            : '';
    if (!rawKey) return ['cloud' as const, ''];
    const [st, id] = rawKey.split(':');
    return [(st === 'local' ? 'local' : 'cloud') as 'local' | 'cloud', id || ''];
  }, [kind, selectedCollectionKey, selectedBookKey, selectedDocKey]);

  const linkedExistingShare = useMemo(() => {
    if (kind === 'image' || !srcEntityId) return undefined;
    return findLinkedPublishedShare(myShares, srcStorage, kind, srcEntityId);
  }, [myShares, kind, srcStorage, srcEntityId]);

  useEffect(() => {
    const enc = new TextEncoder();
    if (kind === 'image') {
      setEstBytes(imageFile ? imageFile.size : 0);
    } else if (kind === 'doc') {
      setEstBytes(enc.encode(docContent || '').length);
    } else if (kind === 'collection') {
      let sum = 0;
      for (const b of collectionBooks) {
        for (const c of b.chapters || []) {
          sum += enc.encode(c.content || '').length + enc.encode(c.title || '').length;
        }
      }
      for (const d of collectionDocs) {
        sum += enc.encode(d.content || '').length + enc.encode(d.title || '').length;
      }
      setEstBytes(sum);
    } else {
      if (customChapters.length > 0) {
        const sum = customChapters.reduce((acc, c) => acc + enc.encode(c.content || '').length + enc.encode(c.title || '').length, 0);
        setEstBytes(sum);
      } else {
        setEstBytes(0);
      }
    }
  }, [kind, imageFile, docContent, customChapters, collectionBooks, collectionDocs]);

  const handlePickKBCollection = async (compoundKey: string) => {
    setSelectedCollectionKey(compoundKey);
    if (!compoundKey) {
      setCollectionBooks([]);
      setCollectionDocs([]);
      return;
    }
    const [storage, colId] = compoundKey.split(':');
    const found = collections.find((c) => c.id === colId && (c.storage || 'local') === storage && !c.archived);
    if (!found) return;
    setTitle(found.title);
    setAuthor(found.author || author);
    setCover(found.cover || '');
    setDescription(found.description || '');
    setTagsRaw((found.tags || []).join(', '));

    setLoadingSource(true);
    try {
      const childBooks = books.filter((b) => b.collection_id === found.id && (b.storage || 'local') === storage && !b.archived);
      const outBooks: ShareCollectionBook[] = [];
      for (const cb of childBooks) {
        const bDocs = docs.filter((d) => d.book_id === cb.id && (d.storage || 'local') === storage && !isDocEffectivelyArchived(d, books, collections));
        const { orderedAll } = groupAndOrderBookDocs(cb, bDocs);
        const chaps: ShareChapter[] = [];
        for (const ds of orderedAll) {
          const full = storage === 'local' ? await browserLocalStore.getDoc(ds.id) : await api.getCloudDoc(ds.id);
          chaps.push({
            title: full.title,
            group_name: full.group_name,
            path: full.path,
            content: full.content,
            tags: full.tags,
            word_count: full.word_count,
          });
        }
        outBooks.push({
          title: cb.title,
          author: cb.author,
          cover: cb.cover,
          description: cb.description,
          tags: cb.tags,
          chapters: chaps,
        });
      }
      const soloList = docs.filter(
        (d) => !d.book_id && d.collection_id === found.id && (d.storage || 'local') === storage && !isDocEffectivelyArchived(d, books, collections),
      );
      const outDocs: ShareCollectionDoc[] = [];
      for (const sd of soloList) {
        const full = storage === 'local' ? await browserLocalStore.getDoc(sd.id) : await api.getCloudDoc(sd.id);
        outDocs.push({
          title: full.title,
          path: full.path,
          content: full.content,
          tags: full.tags,
          word_count: full.word_count,
        });
      }
      setCollectionBooks(outBooks);
      setCollectionDocs(outDocs);
    } catch (e: any) {
      dialog.toast(e?.message || tx('读取合集内容失败', 'Failed to read collection contents'), 'error');
    } finally {
      setLoadingSource(false);
    }
  };

  const handlePickKBBook = async (compoundKey: string) => {
    setSelectedBookKey(compoundKey);
    if (!compoundKey) {
      setCustomChapters([]);
      return;
    }
    const [storage, bookId] = compoundKey.split(':');
    const found = books.find((b) => b.id === bookId && (b.storage || 'local') === storage && !b.archived);
    if (!found) return;
    setTitle(found.title);
    setAuthor(found.author || author);
    setCover(found.cover || '');
    setDescription(found.description || '');
    setTagsRaw((found.tags || []).join(', '));

    const bookDocs = docs.filter((d) => d.book_id === found.id && (d.storage || 'local') === storage && !isDocEffectivelyArchived(d, books));
    const { orderedAll } = groupAndOrderBookDocs(found, bookDocs);
    if (storage === 'cloud' && !orderedAll.some((d) => !d.id)) {
      // Load full chapters upfront for exact 32MB feedback & universal snapshot submission
    }
    setLoadingSource(true);
    try {
      const chapters: ShareChapter[] = [];
      for (const ds of orderedAll) {
        const full =
          storage === 'local'
            ? await browserLocalStore.getDoc(ds.id)
            : await api.getCloudDoc(ds.id);
        chapters.push({
          title: full.title,
          group_name: full.group_name,
          path: full.path,
          content: full.content,
          tags: full.tags,
          word_count: full.word_count,
        });
      }
      setCustomChapters(chapters);
    } catch (e: any) {
      dialog.toast(e?.message || tx('读取书籍章节失败', 'Failed to read book chapters'), 'error');
    } finally {
      setLoadingSource(false);
    }
  };

  const handlePickKBDoc = async (compoundKey: string) => {
    setSelectedDocKey(compoundKey);
    if (!compoundKey) return;
    const [storage, docId] = compoundKey.split(':');
    setLoadingSource(true);
    try {
      const full =
        storage === 'local'
          ? await browserLocalStore.getDoc(docId)
          : await api.getCloudDoc(docId);
      setTitle(full.title);
      setTagsRaw((full.tags || []).join(', '));
      setDocContent(full.content);
    } catch (e: any) {
      dialog.toast(e?.message || tx('读取文档正文失败', 'Failed to read document'), 'error');
    } finally {
      setLoadingSource(false);
    }
  };

  const handleSelectImageFile = (file?: File | null) => {
    if (!file) return;
    if (file.size > MAX_SHARE_BYTES) {
      dialog.toast(tx('所选图像 {{size}} 超出 32MB 共享上限', 'Image ({{size}}) exceeds 32MB limit', { size: formatBytes(file.size) }), 'error');
      return;
    }
    setImageFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    const reader = new FileReader();
    reader.onload = () => setImagePreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const overLimit = estBytes > MAX_SHARE_BYTES;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudUser && webCloudOnly) {
      dialog.toast(tx('请先登录 Holos 账号再发布内容到共享区', 'Sign in with Holos before publishing to Shared Zone'), 'warn');
      onRequireAuth();
      return;
    }
    if (!cloudUser) {
      dialog.toast(tx('发布共享内容需要关联 Holos 统一账号，请先登录', 'Holos account is required to publish shares'), 'warn');
      onRequireAuth();
      return;
    }
    if (overLimit) {
      dialog.toast(tx('共享内容超出 32MB 大小限制，请精简后再发布', 'Content exceeds 32MB limit'), 'error');
      return;
    }

    const parsedTags = tagsRaw
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      let created: ShareItem;
      const adminTargetId = isPrivilegedPublisher && overwriteEnabled ? overwriteShareId.trim() : '';
      if (adminTargetId && kind !== 'image') {
        if (kind === 'doc') {
          if (!docContent.trim()) {
            dialog.toast(tx('请输入或选择文档内容', 'Enter or select document content'), 'warn');
            setSubmitting(false);
            return;
          }
          const [, dId] = selectedDocKey ? selectedDocKey.split(':') : ['', ''];
          created = await api.updateShareItem(adminTargetId, {
            kind: 'doc',
            title: title.trim() || undefined,
            description: description.trim(),
            tags: parsedTags,
            content: docContent,
            source_doc_id: dId || undefined,
          });
        } else if (kind === 'book') {
          const [bStorage, bId] = selectedBookKey ? selectedBookKey.split(':') : ['', ''];
          if (!title.trim()) {
            dialog.toast(tx('请填写书籍标题', 'Please enter book title'), 'warn');
            setSubmitting(false);
            return;
          }
          if (customChapters.length === 0 && !(bStorage === 'cloud' && bId)) {
            dialog.toast(tx('请选择或载入至少包含 1 个章节的书籍', 'Select a book with at least 1 chapter'), 'warn');
            setSubmitting(false);
            return;
          }
          created = await api.updateShareItem(adminTargetId, {
            kind: 'book',
            title: title.trim(),
            author: author.trim(),
            cover: cover.trim(),
            description: description.trim(),
            tags: parsedTags,
            chapters: customChapters,
            source_book_id: bId || undefined,
          });
        } else {
          const [cStorage, cId] = selectedCollectionKey ? selectedCollectionKey.split(':') : ['', ''];
          if (!title.trim()) {
            dialog.toast(tx('请填写合集标题', 'Please enter collection title'), 'warn');
            setSubmitting(false);
            return;
          }
          if (collectionBooks.length === 0 && collectionDocs.length === 0 && !(cStorage === 'cloud' && cId)) {
            dialog.toast(tx('请选择或载入包含书籍或文档的合集', 'Select a collection with books or docs'), 'warn');
            setSubmitting(false);
            return;
          }
          created = await api.updateShareItem(adminTargetId, {
            kind: 'collection',
            title: title.trim(),
            author: author.trim(),
            cover: cover.trim(),
            description: description.trim(),
            tags: parsedTags,
            collection_meta:
              collectionBooks.length > 0 || collectionDocs.length > 0
                ? { cover: cover.trim(), author: author.trim(), tags: parsedTags, books: collectionBooks, docs: collectionDocs }
                : undefined,
            source_collection_id: cId || undefined,
          });
        }
        dialog.toast(tx('管理员已直接覆盖修改该共享内容（含结构与资源）', 'Admin overwrite applied directly'), 'success');
      } else if (kind === 'image') {
        if (!imageFile) {
          dialog.toast(tx('请选择要发布的图像文件', 'Please select an image file'), 'warn');
          setSubmitting(false);
          return;
        }
        const fd = new FormData();
        fd.append('file', imageFile);
        fd.append('title', title.trim() || imageFile.name.replace(/\.[^.]+$/, ''));
        fd.append('description', description.trim());
        fd.append('tags', parsedTags.join(','));
        created = await api.createImageShare(fd);
        dialog.toast(
          created.status === 'approved'
            ? tx('管理员直通发布，图像已在共享区公开展示', 'Published directly (admin bypass)')
            : tx('已提交至 Holos 审核队列，审核通过后将在共享区公开展示', 'Submitted for Holos review'),
          'success',
        );
      } else if (kind === 'doc') {
        if (!docContent.trim()) {
          dialog.toast(tx('请输入或选择文档内容', 'Enter or select document content'), 'warn');
          setSubmitting(false);
          return;
        }
        const [dStorage, dId] = selectedDocKey ? selectedDocKey.split(':') : ['', ''];
        if (linkedExistingShare && updateExisting) {
          created = await api.updateShareItem(linkedExistingShare.id, {
            title: title.trim(),
            description: description.trim(),
            tags: parsedTags,
            content: docContent,
          });
          if (dId) {
            rememberPublishedShareLink(dStorage === 'local' ? 'local' : 'cloud', 'doc', dId, created.id);
          }
          dialog.toast(
            created.status === 'pending'
              ? tx('已更新共享文档并提交 Holos 审核，审核通过后对所有人可见（原链接与二维码保持不变）', 'Share updated and submitted for review (link & QR kept)')
              : tx('已在原共享位置同步更新文档（链接与二维码保持不变）', 'Share updated in-place (link & QR kept)'),
            'success',
          );
        } else {
          created = await api.createDocShare({
            source_doc_id: dId || undefined,
            title: title.trim(),
            description: description.trim(),
            tags: parsedTags,
            content: docContent,
          });
          if (dId) {
            rememberPublishedShareLink(dStorage === 'local' ? 'local' : 'cloud', 'doc', dId, created.id);
          }
          dialog.toast(
            created.status === 'approved'
              ? tx('管理员直通发布，文档已在共享区公开展示', 'Published directly (admin bypass)')
              : tx('已提交至 Holos 审核队列，审核通过后将在共享区公开展示', 'Submitted for Holos review'),
            'success',
          );
        }
      } else if (kind === 'collection') {
        const [cStorage, cId] = selectedCollectionKey ? selectedCollectionKey.split(':') : ['', ''];
        if (!title.trim()) {
          dialog.toast(tx('请填写合集标题', 'Please enter collection title'), 'warn');
          setSubmitting(false);
          return;
        }
        if (collectionBooks.length === 0 && collectionDocs.length === 0 && !(cStorage === 'cloud' && cId)) {
          dialog.toast(tx('请选择至少包含 1 本书或 1 篇文档的合集', 'Select a collection with at least 1 book or doc'), 'warn');
          setSubmitting(false);
          return;
        }
        if (linkedExistingShare && updateExisting) {
          created = await api.updateShareItem(linkedExistingShare.id, {
            title: title.trim(),
            author: author.trim(),
            cover: cover.trim(),
            description: description.trim(),
            tags: parsedTags,
            collection_meta: {
              cover: cover.trim(),
              author: author.trim(),
              tags: parsedTags,
              books: collectionBooks,
              docs: collectionDocs,
            },
            source_collection_id: cId || undefined,
          });
          if (cId) {
            rememberPublishedShareLink(cStorage === 'local' ? 'local' : 'cloud', 'collection', cId, created.id);
          }
          dialog.toast(
            created.status === 'pending'
              ? tx('已更新共享合集并提交 Holos 审核（原链接与二维码保持不变）', 'Collection share updated and submitted for review')
              : tx('已在原共享位置同步更新合集（链接与二维码保持不变）', 'Collection share updated in-place'),
            'success',
          );
        } else {
          created = await api.createCollectionShare({
            source_collection_id: cId || undefined,
            title: title.trim(),
            author: author.trim(),
            cover: cover.trim(),
            description: description.trim(),
            tags: parsedTags,
            books: collectionBooks,
            docs: collectionDocs,
          });
          if (cId) {
            rememberPublishedShareLink(cStorage === 'local' ? 'local' : 'cloud', 'collection', cId, created.id);
          }
          dialog.toast(
            created.status === 'approved'
              ? tx('管理员直通发布，合集已在共享区公开展示', 'Published directly (admin bypass)')
              : tx('已提交至 Holos 审核队列，审核通过后将在共享区公开展示', 'Submitted for Holos review'),
            'success',
          );
        }
      } else {
        const [bStorage, bId] = selectedBookKey ? selectedBookKey.split(':') : ['', ''];
        if (!title.trim()) {
          dialog.toast(tx('请填写书籍标题', 'Please enter book title'), 'warn');
          setSubmitting(false);
          return;
        }
        if (customChapters.length === 0 && !(bStorage === 'cloud' && bId)) {
          dialog.toast(tx('请选择或载入至少包含 1 个章节的书籍', 'Select a book with at least 1 chapter'), 'warn');
          setSubmitting(false);
          return;
        }
        if (linkedExistingShare && updateExisting) {
          created = await api.updateShareItem(linkedExistingShare.id, {
            title: title.trim(),
            author: author.trim(),
            cover: cover.trim(),
            description: description.trim(),
            tags: parsedTags,
            chapters: customChapters,
          });
          if (bId) {
            rememberPublishedShareLink(bStorage === 'local' ? 'local' : 'cloud', 'book', bId, created.id);
          }
          dialog.toast(
            created.status === 'pending'
              ? tx('已更新共享书籍并提交 Holos 审核，审核通过后对所有人可见（原链接与二维码保持不变）', 'Book share updated and submitted for review (link & QR kept)')
              : tx('已在原共享位置同步更新书籍（链接与二维码保持不变）', 'Book share updated in-place (link & QR kept)'),
            'success',
          );
        } else {
          created = await api.createBookShare({
            source_book_id: bId || undefined,
            title: title.trim(),
            author: author.trim(),
            cover: cover.trim(),
            description: description.trim(),
            tags: parsedTags,
            chapters: customChapters,
          });
          if (bId) {
            rememberPublishedShareLink(bStorage === 'local' ? 'local' : 'cloud', 'book', bId, created.id);
          }
          dialog.toast(
            created.status === 'approved'
              ? tx('管理员直通发布，书籍已在共享区公开展示', 'Published directly (admin bypass)')
              : tx('已提交至 Holos 审核队列，审核通过后将在共享区公开展示', 'Submitted for Holos review'),
            'success',
          );
        }
      }
      onPublished(created);
      onClose();
    } catch (err: any) {
      dialog.toast(err?.message || tx('发布到共享区失败', 'Failed to publish to Shared Zone'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card share-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Share2 size={18} color="var(--accent)" />
            <span className="modal-title">{tx('发布到共享区', 'Publish to Shared Zone')}</span>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label={tx('关闭', 'Close')}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="share-form-stack">
          <div className="share-kind-switch">
            {([
              { id: 'collection', label: tx('合集', 'Collection'), icon: <Folder size={14} /> },
              { id: 'book', label: tx('书籍', 'Book'), icon: <BookOpen size={14} /> },
              { id: 'doc', label: tx('文档', 'Doc'), icon: <FileText size={14} /> },
              { id: 'image', label: tx('图像', 'Image'), icon: <ImageIcon size={14} /> },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`share-kind-btn ${kind === tab.id ? 'active' : ''}`}
                onClick={() => setKind(tab.id)}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {isPrivilegedPublisher && kind !== 'image' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderRadius: 9, border: '1px solid var(--border-strong)', background: 'var(--bg-elevated)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={overwriteEnabled}
                  onChange={(e) => setOverwriteEnabled(e.target.checked)}
                />
                <span>{tx('管理员模式：覆盖已有共享项目（支持修改非本人发布项及文件结构）', 'Admin Mode: Overwrite Existing Share (cross-author & structure changes allowed)')}</span>
              </label>
              {overwriteEnabled && (
                <input
                  className="input"
                  value={overwriteShareId}
                  onChange={(e) => setOverwriteShareId(e.target.value)}
                  placeholder={tx('目标共享 ID（如 shr_xxxx）', 'Target Share ID (e.g. shr_xxxx)')}
                />
              )}
              {prefill?.overwriteShareTitle && overwriteEnabled && (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {tx('当前目标：{{title}}', 'Target: {{title}}', { title: prefill.overwriteShareTitle })}
                </div>
              )}
            </div>
          )}

          {kind === 'collection' && (
            <>
              <div className="share-field">
                <label>{tx('从知识库选取合集', 'Pick Collection from Library')}</label>
                <CustomSelect
                  className="select"
                  sheetTitle={tx('选取知识库合集', 'Select Library Collection')}
                  value={selectedCollectionKey}
                  onChange={(e) => void handlePickKBCollection(e.target.value)}
                >
                  <option value="">
                    {collectionBooks.length > 0 || collectionDocs.length > 0
                      ? tx('已载入合集（{{b}} 书 · {{d}} 篇独立文档）', 'Loaded ({{b}} books, {{d}} standalone docs)', { b: collectionBooks.length, d: collectionDocs.length })
                      : tx('-- 请选择知识库合集 --', '-- Select a collection --')}
                  </option>
                  {collections.filter((c) => !c.archived).map((c) => {
                    const st = c.storage || 'local';
                    return (
                      <option key={`${st}:${c.id}`} value={`${st}:${c.id}`}>
                        {c.title} ({st === 'cloud' ? tx('云端', 'Cloud') : tx('本地', 'Local')})
                      </option>
                    );
                  })}
                </CustomSelect>
                {loadingSource && <div className="share-inline-hint"><Loader2 size={13} className="spin" /> {tx('正在读取合集全部书籍与文档...', 'Loading collection items...')}</div>}
                {!loadingSource && (collectionBooks.length > 0 || collectionDocs.length > 0) && (
                  <div className="share-inline-hint">
                    {tx('已就绪 {{b}} 本书籍、{{d}} 篇独立文档', '{{b}} book(s), {{d}} standalone doc(s) ready', { b: collectionBooks.length, d: collectionDocs.length })}
                  </div>
                )}
              </div>
              <div className="share-field">
                <label>{tx('合集封面（可选，上传自定义图片）', 'Collection Cover (Optional)')}</label>
                <BookCoverPicker cover={cover} title={title || tx('合集', 'Collection')} onChange={setCover} />
              </div>
            </>
          )}

          {kind === 'book' && (
            <>
              <div className="share-field">
                <label>{tx('从知识库选取书籍（可选）', 'Pick Book from Library (Optional)')}</label>
                <CustomSelect
                  className="select"
                  sheetTitle={tx('选取知识库书籍', 'Select Library Book')}
                  value={selectedBookKey}
                  onChange={(e) => void handlePickKBBook(e.target.value)}
                >
                  <option value="">
                    {customChapters.length > 0 && !selectedBookKey
                      ? tx('已载入书籍（{{count}} 章）', 'Loaded book ({{count}} chapters)', { count: customChapters.length })
                      : tx('-- 请选择知识库书籍 --', '-- Select a book --')}
                  </option>
                  {books.filter((b) => !b.archived).map((b) => {
                    const st = b.storage || 'local';
                    return (
                      <option key={`${st}:${b.id}`} value={`${st}:${b.id}`}>
                        {b.title} ({st === 'cloud' ? tx('云端', 'Cloud') : tx('本地', 'Local')})
                      </option>
                    );
                  })}
                </CustomSelect>
                {loadingSource && <div className="share-inline-hint"><Loader2 size={13} className="spin" /> {tx('正在读取书籍章节...', 'Loading chapters...')}</div>}
                {!loadingSource && customChapters.length > 0 && (
                  <div className="share-inline-hint">{tx('已就绪 {{count}} 个章节', '{{count}} chapter(s) ready', { count: customChapters.length })}</div>
                )}
              </div>
              <div className="share-field">
                <label>{tx('书籍封面（可选，上传自定义图片）', 'Book Cover (Optional)')}</label>
                <BookCoverPicker cover={cover} title={title || tx('书籍', 'Book')} onChange={setCover} />
              </div>
            </>
          )}

          {linkedExistingShare && kind !== 'image' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderRadius: 9, border: '1px solid var(--border-strong)', background: 'var(--accent-dim)' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                {tx('检测到该{{kind}}已有共享记录：《{{title}}》', 'Existing share found for this {{kind}}: "{{title}}"', {
                  kind: kind === 'book' ? tx('书籍', 'book') : tx('文档', 'document'),
                  title: linkedExistingShare.title,
                })}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${updateExisting ? 'btn-primary' : ''}`}
                  style={{ flex: '1 1 180px', whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.35 }}
                  onClick={() => setUpdateExisting(true)}
                >
                  {tx('更新原共享（保留原链接和二维码）', 'Update Existing Share (Keep Link & QR)')}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${!updateExisting ? 'btn-primary' : ''}`}
                  style={{ flex: '1 1 120px', whiteSpace: 'normal', textAlign: 'center' }}
                  onClick={() => setUpdateExisting(false)}
                >
                  {tx('发布为新共享', 'Publish as New Share')}
                </button>
              </div>
            </div>
          )}

          {kind === 'doc' && (
            <>
              <div className="share-field">
                <label>{tx('从知识库导入文档（或下方直接编辑）', 'Import from Library (or Edit Below)')}</label>
                <CustomSelect
                  className="select"
                  sheetTitle={tx('导入知识库文档', 'Select Library Document')}
                  value={selectedDocKey}
                  onChange={(e) => void handlePickKBDoc(e.target.value)}
                >
                  <option value="">{tx('-- 手动填写或从已有文档载入 --', '-- Enter manually or load document --')}</option>
                  {docs.filter((d) => !isDocEffectivelyArchived(d, books)).map((d) => {
                    const st = d.storage || 'local';
                    return (
                      <option key={`${st}:${d.id}`} value={`${st}:${d.id}`}>
                        {d.title} ({st === 'cloud' ? tx('云端', 'Cloud') : tx('本地', 'Local')})
                      </option>
                    );
                  })}
                </CustomSelect>
              </div>
              <div className="share-field">
                <label>{tx('Markdown / LaTeX 正文', 'Markdown / LaTeX Content')}</label>
                <textarea
                  className="textarea mono"
                  rows={6}
                  placeholder={tx('# 文档标题\n\n输入需要共享的知识笔记、推导公式或图文内容...', '# Title\n\nEnter Markdown notes, formulas, or diagrams...')}
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                />
              </div>
            </>
          )}

          {kind === 'image' && (
            <div className="share-field">
              <label>{tx('选择共享图像（PNG / JPG / WebP / SVG，≤ 32MB）', 'Select Image (PNG / JPG / WebP / SVG, ≤ 32MB)')}</label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.gif,.webp,.svg,.bmp,image/*"
                style={{ display: 'none' }}
                onChange={(e) => handleSelectImageFile(e.target.files?.[0])}
              />
              <div
                className="share-upload-box"
                onClick={() => fileInputRef.current?.click()}
              >
                {imagePreview ? (
                  <img src={imagePreview} alt={tx('预览', 'Preview')} className="share-upload-preview" />
                ) : (
                  <div className="share-upload-placeholder">
                    <Upload size={22} color="var(--accent)" />
                    <span>{tx('点击选取图像文件', 'Click to choose image')}</span>
                  </div>
                )}
              </div>
              {imageFile && (
                <div className="share-inline-hint">
                  {imageFile.name} · {formatBytes(imageFile.size)}
                </div>
              )}
            </div>
          )}

          <div className="form-grid-2">
            <div className="share-field">
              <label>{tx('标题', 'Title')}</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tx('输入清晰直观的标题', 'Clear, descriptive title')}
                required
              />
            </div>
            <div className="share-field">
              <label>{tx('标签（逗号分隔）', 'Tags (comma-separated)')}</label>
              <input
                className="input"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder={tx('如：物理, 讲义, 图解', 'e.g., Physics, Notes, Diagrams')}
              />
            </div>
          </div>

          <div className="share-field">
            <label>{tx('简介说明（可选）', 'Description (Optional)')}</label>
            <textarea
              className="textarea"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tx('简要说明内容范围、适用对象或引用来源...', 'Brief summary of scope, audience, or sources...')}
            />
          </div>

          <div className={`share-size-bar ${overLimit ? 'over' : ''}`}>
            <span>{tx('单次共享限制 32 MB · 当前估测体积 {{size}}', '32 MB limit · Est. {{size}}', { size: formatBytes(estBytes) })}</span>
            <span className="share-audit-chip">
              {isPrivilegedPublisher
                ? cloudUser?.is_top_admin || cloudUser?.role === 'top_admin'
                  ? tx('顶级管理员直通公开（免审）', 'Top Admin Direct Publish')
                  : tx('管理员直通公开（免审）', 'Admin Direct Publish')
                : tx('需经 Holos 审核公开', 'Requires Holos Review')}
            </span>
          </div>

          <div className="modal-actions-end">
            <button type="button" className="btn" onClick={onClose}>
              {tx('取消', 'Cancel')}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || loadingSource || overLimit}
            >
              {submitting ? <Loader2 size={14} className="spin" /> : <Share2 size={14} />}
              {submitting
                ? tx('提交中...', 'Submitting...')
                : linkedExistingShare && updateExisting
                  ? tx('同步更新原共享', 'Update Share')
                  : isPrivilegedPublisher
                    ? tx('立即发布并公开', 'Publish Now')
                    : tx('提交审核并发布', 'Submit & Publish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ShareLinkModalProps {
  item: ShareItem;
  onClose: () => void;
}

const ShareLinkModal: React.FC<ShareLinkModalProps> = ({ item, onClose }) => {
  const { tx } = useI18n();
  const shareUrl = useMemo(() => resolvePublicShareUrl(item.id), [item.id]);
  const kindLabel =
    item.kind === 'collection'
      ? tx('知识库合集', 'Collection')
      : item.kind === 'book'
        ? tx('知识库书籍', 'Book')
        : item.kind === 'image'
          ? tx('科研图像', 'Image')
          : tx('知识库文档', 'Document');
  const metaSummary = useMemo(() => {
    if (item.kind === 'collection') {
      const bCount = item.book_count || item.collection_meta?.books?.length || 0;
      return tx('{{b}} 本书 · {{d}} 篇内容', '{{b}} books · {{d}} items', { b: bCount, d: item.chapter_count || 0 });
    }
    if (item.kind === 'book') {
      const chCount = item.chapter_count || item.book_meta?.chapters?.length || 0;
      return chCount > 0 ? tx('{{count}} 章节', '{{count}} chapters', { count: chCount }) : tx('书籍合集', 'Book Collection');
    }
    if (item.size_bytes && item.size_bytes > 0) {
      return item.size_bytes >= 1024 * 1024
        ? `${(item.size_bytes / 1024 / 1024).toFixed(1)} MB`
        : `${Math.max(1, Math.round(item.size_bytes / 1024))} KB`;
    }
    return item.kind === 'image' ? tx('高清图像', 'HD Image') : 'Markdown + LaTeX';
  }, [item, tx]);

  const cardFilename = `${(item.title || 'logos-share').replace(/[<>:"/\\|?*]+/g, '_')}-${tx('分享卡片', 'share-card')}.png`;

  return (
    <LogosQRCardModal
      modalTitle={tx('分享卡片与二维码', 'Share Card & QR')}
      subtitle={tx('知识共享空间', 'Knowledge Shared Zone')}
      pillLabel={kindLabel}
      title={item.title}
      metaLine={tx('发布者：{{name}} · {{meta}}', 'Publisher: {{name}} · {{meta}}', { name: getPublisherName(item), meta: metaSummary })}
      description={item.description}
      qrValue={shareUrl}
      footLeft={tx('扫码直达阅读与导入', 'Scan to view & import')}
      footRight={`#${item.id.slice(0, 10)}`}
      cardFilename={cardFilename}
      warningNote={
        item.status !== 'approved'
          ? tx('当前内容尚未通过 Holos 审核，仅提交者本人可预览，通过后访客扫码即可直接访问。', 'Pending Holos approval: only you can preview this until approved.')
          : undefined
      }
      shareTitle={item.title}
      shareText={`${item.title}\n${shareUrl}`}
      onClose={onClose}
    />
  );
};

export interface ShareJumpTarget {
  shareId?: string;
  fallbackTitle?: string;
  entryTitle?: string;
  nonce: number;
}

function flattenCollectionEntries(meta?: ShareCollectionMeta) {
  const colBooks = meta?.books || [];
  const colDocs = meta?.docs || [];
  const flatEntries: { idx: number; label: string; title: string; content: string; colKey?: string }[] = [];
  const bookSections: { colKey: string; bookTitle: string; items: { idx: number; title: string }[] }[] = [];
  colBooks.forEach((bk, sIdx) => {
    const colKey = `colbk:${sIdx}:${bk.title}`;
    const secItems: { idx: number; title: string }[] = [];
    (bk.chapters || []).forEach((ch) => {
      const idx = flatEntries.length;
      flatEntries.push({ idx, label: `${bk.title} / ${ch.title}`, title: ch.title, content: ch.content || '', colKey });
      secItems.push({ idx, title: ch.title });
    });
    bookSections.push({ colKey, bookTitle: bk.title, items: secItems });
  });
  const soloStart = flatEntries.length;
  colDocs.forEach((dm) => {
    const idx = flatEntries.length;
    flatEntries.push({ idx, label: dm.title, title: dm.title, content: dm.content || '' });
  });
  return { colBooks, colDocs, flatEntries, bookSections, soloStart };
}

interface SharedZonePaneProps {
  onReferenceInChat?: (item: ShareItem, chapterIdx?: number) => void;
  theme: 'dark' | 'light';
  cloudUser: CloudUser | null;
  webCloudOnly: boolean;
  collections?: Collection[];
  books: Book[];
  docs: DocSummary[];
  myShares?: ShareItem[];
  initialShareId?: string;
  jumpTarget?: ShareJumpTarget | null;
  externalPublishPrefill?: SharePrefill | null;
  onConsumeExternalPublish?: () => void;
  onRequireAuth: () => void;
  onOpenFriendChat?: (friendId: string) => void;
  onKBUpdated: (createdTarget?: { kind: 'collection' | 'doc' | 'book'; collectionId?: string; bookId?: string; docId?: string; storage: 'local' | 'cloud' }) => void;
  refreshSignal?: number;
}

export const SharedZonePane: React.FC<SharedZonePaneProps> = ({
  onReferenceInChat,
  theme,
  cloudUser,
  webCloudOnly,
  collections = [],
  books,
  docs,
  myShares = [],
  initialShareId,
  jumpTarget,
  externalPublishPrefill,
  onConsumeExternalPublish,
  onRequireAuth,
  onOpenFriendChat,
  onKBUpdated,
  refreshSignal,
}) => {
  const dialog = useDialog();
  const { tx } = useI18n();
  const [items, setItems] = useState<ShareItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [kindFilter, setKindFilter] = useState<ShareKind | 'all'>('all');
  const [sortBy, setSortBy] = useState<'time' | 'views' | 'downloads' | 'shares' | 'likes'>('time');
  const [mineOnly, setMineOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [viewLayout, setViewLayout] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('logos_share_view_layout_v1') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const [selectedItem, setSelectedItem] = useState<ShareItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [tocGroupCollapsed, setTocGroupCollapsed] = useState<Record<string, boolean>>({});

  const listCacheRef = useRef<Map<string, ShareItem[]>>(new Map());
  const detailCacheRef = useRef<Map<string, ShareItem>>(new Map());
  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const lastRefreshSigRef = useRef(refreshSignal);
  const pendingJumpRef = useRef<{ targetId?: string; entryTitle?: string } | null>(null);
  const [jumpApplySeq, setJumpApplySeq] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 220);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishPrefill, setPublishPrefill] = useState<SharePrefill | null>(null);
  const [qrItem, setQrItem] = useState<ShareItem | null>(null);
  const [importingId, setImportingId] = useState('');
  const [syncingToShare, setSyncingToShare] = useState(false);
  const [downloadingId, setDownloadingId] = useState('');
  const [exportingPdfId, setExportingPdfId] = useState('');
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});
  const [friendIds, setFriendIds] = useState<Set<string>>(() => new Set());
  const [publisherCtxMenu, setPublisherCtxMenu] = useState<{ x: number; y: number; item: ShareItem } | null>(null);

  const loadFriendsIndex = useCallback(async () => {
    if (!cloudUser) {
      setFriendIds(new Set());
      return;
    }
    try {
      const ov = await api.getFriendsOverview();
      setFriendIds(new Set((ov.friends || []).map((f) => f.friend_id)));
    } catch {
      // Non-blocking: right-click add-friend works cleanly even if overview fails
    }
  }, [cloudUser?.id]);

  useEffect(() => {
    void loadFriendsIndex();
  }, [loadFriendsIndex]);

  useEffect(() => {
    const onSSE = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type?: string }>).detail;
      if (detail?.type === 'friends_updated') {
        void loadFriendsIndex();
      }
    };
    window.addEventListener('logos-sse-event', onSSE);
    return () => window.removeEventListener('logos-sse-event', onSSE);
  }, [loadFriendsIndex]);

  useEffect(() => {
    const close = () => setPublisherCtxMenu(null);
    const unregister = registerContextMenu('share_pub_ctx', close);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPublisherCtxMenu(null);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      unregister();
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const loadList = useCallback(async (forceRefresh = false) => {
    const qNorm = debouncedQuery.trim();
    const cacheKey = `${kindFilter}|${sortBy}|${mineOnly && !!cloudUser ? cloudUser.id : 'pub'}|${qNorm}`;
    if (forceRefresh) {
      listCacheRef.current.clear();
      detailCacheRef.current.clear();
    }
    const cached = listCacheRef.current.get(cacheKey);
    if (cached) {
      setItems(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    listAbortRef.current?.abort();
    const ctrl = new AbortController();
    listAbortRef.current = ctrl;
    try {
      const res = await api.listShareItems({
        kind: kindFilter,
        sort: sortBy,
        q: qNorm || undefined,
        mine: mineOnly && !!cloudUser,
      }, ctrl.signal);
      if (ctrl.signal.aborted) return;
      const nextItems = res.items || [];
      listCacheRef.current.set(cacheKey, nextItems);
      setItems(nextItems);
    } catch (e: any) {
      if (isAbortError(e) || ctrl.signal.aborted) return;
      if (!cached) {
        dialog.toast(e?.message || tx('加载共享区列表失败', 'Failed to load Shared Zone'), 'error');
      }
    } finally {
      if (!ctrl.signal.aborted) {
        setLoading(false);
      }
    }
  }, [kindFilter, sortBy, debouncedQuery, mineOnly, cloudUser?.id]);

  const handleToggleLike = async (item: ShareItem) => {
    if (!cloudUser) {
      dialog.toast(tx('请先登录 Holos 账号后再点赞', 'Please sign in with Holos to like items'), 'warn');
      onRequireAuth();
      return;
    }
    try {
      const res = await api.toggleShareLike(item.id);
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, liked_by_me: res.liked, likes: res.likes } : it)),
      );
      setSelectedItem((prev) =>
        prev && prev.id === item.id ? { ...prev, liked_by_me: res.liked, likes: res.likes } : prev,
      );
      listCacheRef.current.clear();
    } catch (e: any) {
      dialog.toast(e?.message || tx('点赞失败', 'Failed to like'), 'error');
    }
  };

  const openShareAndTrack = (item: ShareItem) => {
    setQrItem(item);
    void api.trackShareEvent(item.id, 'share');
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, shares: (it.shares ?? 0) + 1 } : it)),
    );
    setSelectedItem((prev) =>
      prev && prev.id === item.id ? { ...prev, shares: (prev.shares ?? 0) + 1 } : prev,
    );
  };

  useEffect(() => {
    const forced = lastRefreshSigRef.current !== refreshSignal;
    lastRefreshSigRef.current = refreshSignal;
    void loadList(forced);
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadList, refreshSignal]);

  const openItemDetail = useCallback(async (id: string) => {
    detailAbortRef.current?.abort();
    const ctrl = new AbortController();
    detailAbortRef.current = ctrl;
    setChapterIdx(0);
    setTocGroupCollapsed({});
    const cached = detailCacheRef.current.get(id);
    if (cached) {
      setSelectedItem(cached);
      setLoadingDetail(false);
    } else {
      setLoadingDetail(true);
    }
    try {
      const full = await api.getShareItem(id, ctrl.signal);
      if (ctrl.signal.aborted) return;
      detailCacheRef.current.set(id, full);
      setSelectedItem(full);
    } catch (e: any) {
      if (isAbortError(e) || ctrl.signal.aborted) return;
      if (!cached) {
        dialog.toast(e?.message || tx('无法加载共享内容详情', 'Failed to load share details'), 'error');
      }
    } finally {
      if (!ctrl.signal.aborted) {
        setLoadingDetail(false);
      }
    }
  }, []);

  useEffect(() => {
    if (initialShareId) {
      void openItemDetail(initialShareId);
    }
  }, [initialShareId, openItemDetail]);

  useEffect(() => {
    if (!jumpTarget) return;
    let cancelled = false;
    void (async () => {
      let targetId = (jumpTarget.shareId || '').trim();
      if (!targetId) {
        try {
          const res = await api.listShareItems({
            kind: 'collection',
            q: jumpTarget.fallbackTitle || 'Logos 官方文档',
          });
          const hit =
            res.items.find((x) => x.kind === 'collection' && x.title === (jumpTarget.fallbackTitle || 'Logos 官方文档')) ||
            res.items.find((x) => x.kind === 'collection');
          if (hit) targetId = hit.id;
        } catch {
          // ignore
        }
      }
      if (cancelled || !targetId) return;
      pendingJumpRef.current = { targetId, entryTitle: (jumpTarget.entryTitle || '').trim() };
      await openItemDetail(targetId);
      if (!cancelled) {
        setJumpApplySeq((n) => n + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [jumpTarget?.nonce, openItemDetail]);

  useEffect(() => {
    const req = pendingJumpRef.current;
    if (!req || !selectedItem) return;
    if (req.targetId && selectedItem.id !== req.targetId) return;
    if (selectedItem.kind !== 'collection' || !selectedItem.collection_meta) return;
    const { flatEntries } = flattenCollectionEntries(selectedItem.collection_meta);
    if (flatEntries.length === 0) return;
    const want = (req.entryTitle || '').trim().toLowerCase();
    let hit = want ? flatEntries.find((e) => e.title.trim().toLowerCase() === want) : undefined;
    if (!hit && want) {
      hit = flatEntries.find((e) => e.title.toLowerCase().includes(want) || e.label.toLowerCase().includes(want));
    }
    if (hit) {
      setChapterIdx(hit.idx);
      if (hit.colKey) {
        setTocGroupCollapsed((prev) => ({ ...prev, [hit!.colKey!]: false }));
      }
    }
    pendingJumpRef.current = null;
  }, [selectedItem, jumpApplySeq]);

  useEffect(() => {
    if (externalPublishPrefill) {
      setPublishPrefill(externalPublishPrefill);
      setPublishOpen(true);
      onConsumeExternalPublish?.();
    }
  }, [externalPublishPrefill, onConsumeExternalPublish]);

  const handleOpenPublish = () => {
    if (!cloudUser) {
      dialog.toast(tx('请先登录 Holos 账号后再发布内容至共享区', 'Sign in with Holos to publish to Shared Zone'), 'warn');
      onRequireAuth();
      return;
    }
    setPublishPrefill(null);
    setPublishOpen(true);
  };

  const handleExportPDF = async (item: ShareItem) => {
    if (item.kind !== 'collection' && item.kind !== 'book' && item.kind !== 'doc') return;
    setExportingPdfId(item.id);
    const taskId = taskStatus.start({
      title: tx('导出 PDF《{{title}}》', 'Export PDF "{{title}}"', { title: item.title }),
      detail:
        item.kind === 'collection'
          ? tx('正在排版生成合集 PDF…', 'Typesetting collection PDF...')
          : item.kind === 'book'
            ? tx('正在排版生成书籍 PDF…', 'Typesetting book PDF...')
            : tx('正在排版生成文档 PDF…', 'Typesetting document PDF...'),
    });
    try {
      const res = await api.exportSharePDF(item.id);
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, downloads: it.downloads + 1 } : it)));
      if (selectedItem?.id === item.id) {
        setSelectedItem((prev) => (prev ? { ...prev, downloads: prev.downloads + 1 } : prev));
      }
      if (res?.pdf_url) {
        dispatchOpenFilePreview({
          filename: res.filename || `${item.title || 'logos_share'}.pdf`,
          url: resolveArtifactUrl(res.pdf_url),
          mimeType: 'application/pdf',
          exportPdfMeta: {
            pdf_url: res.pdf_url,
            pdf_path: res.pdf_path,
            filename: res.filename || `${item.title || 'logos_share'}.pdf`,
          },
        });
        taskStatus.finish(taskId, tx('PDF《{{title}}》导出完成', 'PDF "{{title}}" exported', { title: item.title }));
        dialog.toast(tx('已生成 PDF，已在窗口内打开', 'PDF generated and opened'), 'success');
      } else {
        taskStatus.finish(taskId);
      }
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || tx('导出 PDF 失败', 'PDF export failed'));
      dialog.toast(e?.message || tx('导出 PDF 失败', 'PDF export failed'), 'error');
    } finally {
      setExportingPdfId('');
    }
  };

  const openPublisherContextMenu = (e: React.MouseEvent, item: ShareItem) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(Math.max(8, e.clientX), Math.max(8, window.innerWidth - 236));
    const y = Math.min(Math.max(8, e.clientY), Math.max(8, window.innerHeight - 150));
    claimContextMenu('share_pub_ctx');
    setPublisherCtxMenu({ x, y, item });
  };

  const handleAddPublisherFriend = async (item: ShareItem) => {
    setPublisherCtxMenu(null);
    const targetId = (item.author_id || '').trim();
    const publisherName = getPublisherName(item);
    if (!cloudUser) {
      dialog.toast(tx('请先登录 Holos 账号后再添加好友', 'Sign in with Holos to add friends'), 'warn');
      onRequireAuth();
      return;
    }
    if (!targetId || targetId === 'api_publisher' || targetId === 'local_user' || targetId.startsWith('client_')) {
      dialog.toast(tx('该发布者暂无可用于添加好友的云端账号', 'No cloud account available for this publisher'), 'warn');
      return;
    }
    if (targetId === cloudUser.id) {
      dialog.toast(tx('不能添加自己为好友', 'Cannot add yourself as a friend'), 'info');
      return;
    }
    if (friendIds.has(targetId)) {
      if (onOpenFriendChat) {
        onOpenFriendChat(targetId);
      } else {
        dialog.toast(tx('您与 {{name}} 已经是好友了', 'You and {{name}} are already friends', { name: publisherName }), 'info');
      }
      return;
    }
    const greeting = await dialog.prompt({
      title: tx('添加好友：{{name}}', 'Add Friend: {{name}}', { name: publisherName }),
      message: tx('向共享区发布者「{{name}}」发送好友申请：', 'Send friend request to "{{name}}":', { name: publisherName }),
      defaultValue: tx('你好，在共享区看到了《{{title}}》，想加你为好友！', 'Hi! I saw "{{title}}" in Shared Zone and would like to add you as a friend.', { title: item.title }),
      placeholder: tx('输入好友验证附言（可选）', 'Verification note (optional)'),
      confirmText: tx('发送好友申请', 'Send Request'),
    });
    if (greeting === null) return;
    try {
      await api.sendFriendRequest(targetId, greeting.trim() || tx('请求添加你为 Logos 好友', 'Logos friend request'));
      dialog.toast(tx('已向「{{name}}」发送好友申请', 'Friend request sent to "{{name}}"', { name: publisherName }), 'success');
      void loadFriendsIndex();
    } catch (e: any) {
      dialog.toast(e?.message || tx('发送好友申请失败', 'Failed to send friend request'), 'error');
    }
  };

  const handleDownload = async (item: ShareItem) => {
    setDownloadingId(item.id);
    try {
      const ext = item.kind === 'book' || item.kind === 'collection' ? '.zip' : item.kind === 'doc' ? '.md' : item.file_ext || '.png';
      const res = await downloadSharedItemFile(item.id, `${item.title}${ext}`);
      dialog.toast(
        res.savedPath
          ? tx('已保存：{{path}}', 'Saved: {{path}}', { path: res.savedPath })
          : tx('已开始下载 {{name}}', 'Downloading {{name}}', { name: res.filename }),
        'success',
      );
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, downloads: it.downloads + 1 } : it)));
      if (selectedItem?.id === item.id) {
        setSelectedItem((prev) => (prev ? { ...prev, downloads: prev.downloads + 1 } : prev));
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('下载共享项目失败', 'Failed to download shared item'), 'error');
    } finally {
      setDownloadingId('');
    }
  };

  const handleImportToLocalKB = async (full: ShareItem, existingTarget?: { collection?: Collection; book?: Book; doc?: DocSummary }) => {
    const shareGroupName = tx('共享区收藏', 'Shared Imports');
    if (full.kind === 'collection') {
      let col: Collection;
      if (existingTarget?.collection) {
        col = await browserLocalStore.updateCollection(existingTarget.collection.id, {
          title: full.title,
          author: full.collection_meta?.author || full.author_name,
          cover: full.cover || '',
          description: full.description || '',
        });
      } else {
        col = await browserLocalStore.createCollection({
          title: full.title,
          author: full.collection_meta?.author || full.author_name,
          cover: full.cover || '',
          description: full.description || '',
          tags: full.tags || [],
        });
      }
      let firstDocId = '';
      for (const bMeta of full.collection_meta?.books || []) {
        const bk = await browserLocalStore.createBook({
          collection_id: col.id,
          title: bMeta.title,
          author: bMeta.author || full.author_name,
          cover: bMeta.cover || full.cover || '',
          description: bMeta.description || '',
          tags: bMeta.tags || [],
        });
        await browserLocalStore.linkBookShare(bk.id, full.id, full.updated_at);
        for (const ch of bMeta.chapters || []) {
          const d = await browserLocalStore.createDoc({
            collection_id: col.id,
            book_id: bk.id,
            group_name: ch.group_name || '',
            path: ch.path || `${ch.title}.md`,
            title: ch.title,
            content: ch.content || '',
            tags: ch.tags || [],
          });
          await browserLocalStore.linkDocShare(d.id, full.id, full.updated_at);
          if (!firstDocId) firstDocId = d.id;
        }
      }
      for (const dm of full.collection_meta?.docs || []) {
        const d = await browserLocalStore.createDoc({
          collection_id: col.id,
          book_id: '',
          path: dm.path || `${dm.title}.md`,
          title: dm.title,
          content: dm.content || '',
          tags: dm.tags || [],
        });
        await browserLocalStore.linkDocShare(d.id, full.id, full.updated_at);
        if (!firstDocId) firstDocId = d.id;
      }
      dialog.toast(tx('合集《{{title}}》已移入本地知识库', 'Imported collection "{{title}}" to Local Library', { title: col.title }), 'success');
      onKBUpdated({ kind: 'collection', collectionId: col.id, docId: firstDocId || undefined, storage: 'local' });
      return;
    }
    if (full.kind === 'doc') {
      if (existingTarget?.doc) {
        const updated = await syncShareToLocalDoc(existingTarget.doc, full);
        dialog.toast(tx('已在本地知识库更新文档《{{title}}》', 'Updated document "{{title}}" in Local Library', { title: updated.title }), 'success');
        onKBUpdated({ kind: 'doc', docId: updated.id, storage: 'local' });
        return;
      }
      const created = await browserLocalStore.createDoc({
        book_id: '',
        group_name: shareGroupName,
        path: `${full.title}.md`,
        title: full.title,
        content: full.content || '',
        tags: full.tags || [],
      });
      await browserLocalStore.linkDocShare(created.id, full.id, full.updated_at);
      dialog.toast(tx('文档《{{title}}》已移入本地知识库', 'Imported "{{title}}" to Local Library', { title: created.title }), 'success');
      onKBUpdated({ kind: 'doc', docId: created.id, storage: 'local' });
      return;
    }
    if (full.kind === 'book') {
      if (existingTarget?.book) {
        const res = await syncShareToLocalBook(existingTarget.book, full);
        dialog.toast(tx('已在本地知识库更新书籍《{{title}}》', 'Updated book "{{title}}" in Local Library', { title: res.book.title }), 'success');
        onKBUpdated({ kind: 'book', bookId: res.book.id, docId: res.firstDocId, storage: 'local' });
        return;
      }
      const book = await browserLocalStore.createBook({
        title: full.title,
        author: full.book_meta?.author || full.author_name,
        cover: full.cover || '',
        description: full.description || '',
        tags: full.tags || [],
      });
      await browserLocalStore.linkBookShare(book.id, full.id, full.updated_at);
      let firstDocId = '';
      for (const ch of full.book_meta?.chapters || []) {
        const d = await browserLocalStore.createDoc({
          book_id: book.id,
          group_name: ch.group_name || '',
          path: ch.path || `${ch.title}.md`,
          title: ch.title,
          content: ch.content || '',
          tags: ch.tags || [],
        });
        await browserLocalStore.linkDocShare(d.id, full.id, full.updated_at);
        if (!firstDocId) firstDocId = d.id;
      }
      dialog.toast(tx('书籍《{{title}}》已移入本地知识库', 'Imported book "{{title}}" to Local Library', { title: book.title }), 'success');
      onKBUpdated({ kind: 'book', bookId: book.id, docId: firstDocId || undefined, storage: 'local' });
      return;
    }
    if (full.kind === 'image') {
      if (existingTarget?.doc) {
        const updated = await syncShareToLocalDoc(existingTarget.doc, full);
        dialog.toast(tx('已在本地知识库更新图像笔记《{{title}}》', 'Updated image note "{{title}}" in Local Library', { title: updated.title }), 'success');
        onKBUpdated({ kind: 'doc', docId: updated.id, storage: 'local' });
        return;
      }
      const fileUrl = `${getDefaultServerUrl().replace(/\/+$/, '')}/api/share/items/${encodeURIComponent(full.id)}/file`;
      const md = `# ${full.title}\n\n![${full.title}](${fileUrl})\n\n${full.description ? `${full.description}\n\n` : ''}> ${tx('移入自共享区 · 作者：{{author}}', 'Imported from Shared Zone · Author: {{author}}', { author: full.author_name })}\n`;
      const doc = await browserLocalStore.createDoc({
        book_id: '',
        group_name: shareGroupName,
        path: `${full.title}.md`,
        title: full.title,
        content: md,
        tags: full.tags || [],
      });
      await browserLocalStore.linkDocShare(doc.id, full.id, full.updated_at);
      dialog.toast(tx('图像笔记《{{title}}》已移入本地知识库', 'Imported image note "{{title}}" to Local Library', { title: doc.title }), 'success');
      onKBUpdated({ kind: 'doc', docId: doc.id, storage: 'local' });
    }
  };

  const handleImportToKB = async (item: ShareItem, existingTarget?: { collection?: Collection; book?: Book; doc?: DocSummary }) => {
    setImportingId(item.id);
    const taskId = taskStatus.start({ title: tx('移入知识库《{{title}}》', 'Import "{{title}}" to Library', { title: item.title }), detail: tx('正在同步共享内容…', 'Syncing shared item...') });
    try {
      const targetStorage: 'local' | 'cloud' | undefined = existingTarget?.collection
        ? existingTarget.collection.storage || 'local'
        : existingTarget?.book
          ? existingTarget.book.storage || 'local'
          : existingTarget?.doc
            ? existingTarget.doc.storage || 'local'
            : undefined;
      if (targetStorage === 'cloud' || (!targetStorage && cloudUser)) {
        const res = await api.importShareItem(
          item.id,
          existingTarget?.collection
            ? { target_collection_id: existingTarget.collection.id }
            : existingTarget?.book
              ? { target_book_id: existingTarget.book.id }
              : existingTarget?.doc
                ? { target_doc_id: existingTarget.doc.id }
                : undefined,
        );
        taskStatus.finish(taskId, tx('已移入云端知识库《{{title}}》', 'Imported "{{title}}" to Cloud Library', { title: item.title }));
        dialog.toast(
          existingTarget
            ? tx('已同步更新知识库副本《{{title}}》', 'Updated copy "{{title}}" in Library', { title: item.title })
            : tx('已成功将《{{title}}》移入云端知识库', 'Imported "{{title}}" to Cloud Library', { title: item.title }),
          'success',
        );
        onKBUpdated({
          kind: item.kind === 'collection' ? 'collection' : item.kind === 'book' ? 'book' : 'doc',
          collectionId: res.imported?.collection?.id || existingTarget?.collection?.id,
          bookId: res.imported?.book?.id || existingTarget?.book?.id,
          docId: res.imported?.doc?.id || existingTarget?.doc?.id,
          storage: 'cloud',
        });
        return;
      }
      if (!webCloudOnly) {
        const full = item.content || item.book_meta || item.collection_meta ? item : await api.getShareItem(item.id);
        await handleImportToLocalKB(full, existingTarget);
        taskStatus.finish(taskId, tx('已移入本地知识库《{{title}}》', 'Imported "{{title}}" to Local Library', { title: item.title }));
        return;
      }
      taskStatus.dismissRecent();
      dialog.toast(tx('请先登录 Holos 账号以移入您的云端知识库（游客可直接导出 PDF 保存）', 'Sign in with Holos to import to Cloud Library (or export PDF instead)'), 'warn');
      onRequireAuth();
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || tx('移入知识库失败', 'Import to Library failed'));
      dialog.toast(e?.message || tx('移入知识库失败', 'Import to Library failed'), 'error');
    } finally {
      setImportingId('');
    }
  };

  const handleSyncFromKBToShare = async (item: ShareItem, sourceBook?: Book, sourceDoc?: DocSummary, sourceCollection?: Collection) => {
    setSyncingToShare(true);
    try {
      let updated: ShareItem;
      if (item.kind === 'collection' && sourceCollection) {
        const st = sourceCollection.storage || 'local';
        if (st === 'cloud') {
          updated = await api.updateShareItem(item.id, {
            kind: 'collection',
            title: sourceCollection.title,
            author: sourceCollection.author || item.author_name,
            cover: sourceCollection.cover || item.cover,
            description: sourceCollection.description || '',
            tags: sourceCollection.tags || item.tags,
            source_collection_id: sourceCollection.id,
          });
        } else {
          const childBooks = books.filter((b) => b.collection_id === sourceCollection.id && (b.storage || 'local') === st && !b.archived);
          const outBooks: ShareCollectionBook[] = [];
          for (const cb of childBooks) {
            const bDocs = docs.filter((d) => d.book_id === cb.id && (d.storage || 'local') === st);
            const { orderedAll } = groupAndOrderBookDocs(cb, bDocs);
            const chaps: ShareChapter[] = await Promise.all(
              orderedAll.map(async (ds) => {
                const full = await browserLocalStore.getDoc(ds.id);
                return {
                  title: full.title,
                  group_name: full.group_name,
                  path: full.path,
                  content: full.content,
                  tags: full.tags,
                  word_count: full.word_count,
                };
              }),
            );
            outBooks.push({ title: cb.title, author: cb.author, cover: cb.cover, description: cb.description, tags: cb.tags, chapters: chaps });
          }
          const soloList = docs.filter((d) => !d.book_id && d.collection_id === sourceCollection.id && (d.storage || 'local') === st && !d.archived);
          const outDocs: ShareCollectionDoc[] = await Promise.all(
            soloList.map(async (sd) => {
              const full = await browserLocalStore.getDoc(sd.id);
              return { title: full.title, path: full.path, content: full.content, tags: full.tags, word_count: full.word_count };
            }),
          );
          updated = await api.updateShareItem(item.id, {
            kind: 'collection',
            title: sourceCollection.title,
            author: sourceCollection.author || item.author_name,
            cover: sourceCollection.cover || item.cover,
            description: sourceCollection.description || '',
            tags: sourceCollection.tags || item.tags,
            collection_meta: {
              cover: sourceCollection.cover || item.cover,
              author: sourceCollection.author || item.author_name,
              tags: sourceCollection.tags || item.tags,
              books: outBooks,
              docs: outDocs,
            },
          });
        }
      } else if (item.kind === 'book' && sourceBook) {
        const st = sourceBook.storage || 'local';
        const bookDocs = docs.filter((d) => d.book_id === sourceBook.id && (d.storage || 'local') === st);
        const { orderedAll } = groupAndOrderBookDocs(sourceBook, bookDocs);
        const chapters: ShareChapter[] = await Promise.all(
          orderedAll.map(async (ds) => {
            const full: Document =
              st === 'local' ? await browserLocalStore.getDoc(ds.id) : await api.getCloudDoc(ds.id);
            return {
              title: full.title,
              group_name: full.group_name,
              path: full.path,
              content: full.content,
              tags: full.tags,
              word_count: full.word_count,
            };
          }),
        );
        updated = await api.updateShareItem(item.id, {
          title: sourceBook.title,
          author: sourceBook.author || item.author_name,
          cover: sourceBook.cover || item.cover,
          description: sourceBook.description || '',
          tags: sourceBook.tags || item.tags,
          chapters,
        });
      } else if (item.kind === 'doc' && sourceDoc) {
        const st = sourceDoc.storage || 'local';
        const full: Document =
          st === 'local' ? await browserLocalStore.getDoc(sourceDoc.id) : await api.getCloudDoc(sourceDoc.id);
        updated = await api.updateShareItem(item.id, {
          title: full.title,
          tags: full.tags,
          content: full.content,
        });
      } else {
        return;
      }
      setSelectedItem(updated);
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      dialog.toast(
        updated.status === 'pending'
          ? tx('已同步更新并提交 Holos 审核，审核通过后对所有人可见（原链接与二维码保持不变）', 'Share updated and submitted for review (link & QR kept)')
          : tx('已从知识库同步更新至原共享位置（链接与二维码保持不变）', 'Share updated from Library (link & QR kept)'),
        'success'
      );
    } catch (e: any) {
      dialog.toast(e?.message || tx('从知识库同步更新失败', 'Failed to sync update from Library'), 'error');
    } finally {
      setSyncingToShare(false);
    }
  };

  const handleDelete = async (item: ShareItem) => {
    const ok = await dialog.confirm({
      title: tx('确认删除共享内容', 'Delete Shared Item'),
      message: tx('删除后「{{title}}」将从共享区与审核列表永久移除，外部分享链接将失效。', 'Delete "{{title}}"? Public share links will stop working.', { title: item.title }),
      danger: true,
      confirmText: tx('确认删除', 'Delete'),
    });
    if (!ok) return;
    try {
      await api.deleteShareItem(item.id);
      dialog.toast(tx('已删除该共享内容', 'Shared item deleted'), 'success');
      if (selectedItem?.id === item.id) setSelectedItem(null);
      void loadList();
    } catch (e: any) {
      dialog.toast(e?.message || tx('删除失败', 'Delete failed'), 'error');
    }
  };

  const renderStatusPill = (item: ShareItem) => {
    if (item.status === 'pending') {
      return (
        <span className="badge badge-warn">
          <Clock size={11} /> {tx('待审核', 'Pending')}
        </span>
      );
    }
    if (item.status === 'rejected') {
      return (
        <span className="badge badge-danger" title={item.review_note}>
          <XCircle size={11} /> {tx('已驳回', 'Rejected')}
        </span>
      );
    }
    return mineOnly ? (
      <span className="badge badge-ok">
        <Globe size={11} /> {tx('已公开', 'Public')}
      </span>
    ) : null;
  };

  const currentChapter =
    selectedItem?.kind === 'book' && selectedItem.book_meta?.chapters?.length
      ? selectedItem.book_meta.chapters[Math.min(chapterIdx, selectedItem.book_meta.chapters.length - 1)]
      : null;

  return (
    <div className="share-zone-root">
      <div className="share-zone-header">
        <div className="share-filter-row">
          <div className="share-filter-chips">
            {([
              { id: 'all', label: tx('全部', 'All'), icon: <Layers size={13} /> },
              { id: 'collection', label: tx('合集', 'Collections'), icon: <Folder size={13} /> },
              { id: 'book', label: tx('书籍', 'Books'), icon: <BookOpen size={13} /> },
              { id: 'doc', label: tx('文档', 'Docs'), icon: <FileText size={13} /> },
              { id: 'image', label: tx('图像', 'Images'), icon: <ImageIcon size={13} /> },
            ] as const).map((chip) => (
              <button
                key={chip.id}
                className={`share-chip ${!mineOnly && kindFilter === chip.id ? 'active' : ''}`}
                onClick={() => {
                  setMineOnly(false);
                  setKindFilter(chip.id);
                }}
              >
                {chip.icon}
                <span>{chip.label}</span>
              </button>
            ))}
            {cloudUser && (
              <button
                className={`share-chip ${mineOnly ? 'active' : ''}`}
                onClick={() => setMineOnly((v) => !v)}
              >
                <User size={13} />
                <span>{tx('我的发布', 'Mine')}</span>
              </button>
            )}
          </div>

          <div className="share-header-actions">
            <div className="share-search-wrap">
              <Search size={14} className="share-search-icon" />
              <input
                className="input share-search-input"
                placeholder={tx('搜索共享书籍、文档或图像...', 'Search shared books, docs, images...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <CustomSelect
              className="select"
              style={{ width: 'auto', minWidth: 108, height: 32, fontSize: 12.5 }}
              sheetTitle={tx('共享区排序', 'Sort Shared Zone')}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'time' | 'views' | 'downloads' | 'shares' | 'likes')}
            >
              <option value="time">{tx('最新时间', 'Newest')}</option>
              <option value="views">{tx('最多浏览', 'Most Viewed')}</option>
              <option value="downloads">{tx('最多下载', 'Most Downloaded')}</option>
              <option value="shares">{tx('最多分享', 'Most Shared')}</option>
              <option value="likes">{tx('最多点赞', 'Most Liked')}</option>
            </CustomSelect>
            <button
              type="button"
              className="btn btn-icon"
              onClick={() =>
                setViewLayout((v) => {
                  const next = v === 'grid' ? 'list' : 'grid';
                  try {
                    localStorage.setItem('logos_share_view_layout_v1', next);
                  } catch {}
                  return next;
                })
              }
              title={viewLayout === 'list' ? tx('切换图标网格', 'Switch to Grid') : tx('切换详细列表', 'Switch to List')}
              aria-label={viewLayout === 'list' ? tx('切换图标网格', 'Switch to Grid') : tx('切换详细列表', 'Switch to List')}
            >
              {viewLayout === 'list' ? <LayoutGrid size={15} /> : <ListIcon size={15} />}
            </button>
            <button className="btn btn-icon" onClick={() => void loadList()} title={tx('刷新列表', 'Refresh')} aria-label={tx('刷新', 'Refresh')}>
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
            </button>
            <button className="btn btn-primary share-publish-btn" onClick={handleOpenPublish}>
              <Plus size={15} />
              <span>{tx('发布共享', 'Share')}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="share-zone-body">
        {selectedItem || loadingDetail ? (
          <div className="share-viewer-shell">
            <div className="share-viewer-bar">
              <button
                className="btn btn-sm"
                onClick={() => setSelectedItem(null)}
              >
                {tx('← 返回共享列表', '← Back to Shared Zone')}
              </button>
              {selectedItem && (() => {
                const importedCollection =
                  selectedItem.kind === 'collection' ? collections.find((c) => c.source_share_id === selectedItem.id) : undefined;
                const importedBook = selectedItem.kind === 'book' ? books.find((b) => b.source_share_id === selectedItem.id) : undefined;
                const importedDoc =
                  selectedItem.kind === 'doc' || selectedItem.kind === 'image'
                    ? docs.find((d) => d.source_share_id === selectedItem.id)
                    : undefined;
                const existingCopy =
                  importedCollection || importedBook || importedDoc
                    ? { collection: importedCollection, book: importedBook, doc: importedDoc }
                    : undefined;
                const copyOutdated = importedCollection
                  ? hasRemoteShareUpdate(importedCollection.source_share_updated_at, selectedItem.updated_at)
                  : importedBook
                    ? hasRemoteShareUpdate(importedBook.source_share_updated_at, selectedItem.updated_at)
                    : importedDoc
                      ? hasRemoteShareUpdate(importedDoc.source_share_updated_at, selectedItem.updated_at)
                      : false;

                const isOwner = !!cloudUser && cloudUser.id === selectedItem.author_id;
                const isPrivilegedAdmin = Boolean(
                  cloudUser?.is_admin ||
                    cloudUser?.is_top_admin ||
                    cloudUser?.role === 'admin' ||
                    cloudUser?.role === 'top_admin',
                );
                const canModifyShare = isOwner || isPrivilegedAdmin;
                const linkedKBCollection =
                  canModifyShare && selectedItem.kind === 'collection'
                    ? importedCollection ||
                      collections.find((c) =>
                        selectedItem.source_collection_id && isOwner
                          ? c.id === selectedItem.source_collection_id
                          : findLinkedPublishedShare(myShares, c.storage || 'local', 'collection', c.id)?.id === selectedItem.id,
                      )
                    : undefined;
                const linkedKBBook =
                  canModifyShare && selectedItem.kind === 'book'
                    ? importedBook ||
                      books.find((b) =>
                        selectedItem.source_book_id && isOwner
                          ? b.id === selectedItem.source_book_id
                          : findLinkedPublishedShare(myShares, b.storage || 'local', 'book', b.id)?.id === selectedItem.id,
                      )
                    : undefined;
                const linkedKBDoc =
                  canModifyShare && selectedItem.kind === 'doc'
                    ? importedDoc ||
                      docs.find((d) =>
                        selectedItem.source_doc_id && isOwner
                          ? d.id === selectedItem.source_doc_id
                          : findLinkedPublishedShare(myShares, d.storage || 'local', 'doc', d.id)?.id === selectedItem.id,
                      )
                    : undefined;

                return (
                  <div className="share-viewer-actions">
                    {onReferenceInChat && (
                      <button
                        className="btn btn-sm"
                        onClick={() => onReferenceInChat(
                          selectedItem,
                          selectedItem.kind === 'book' ? chapterIdx : undefined,
                        )}
                        title={tx('将当前共享资源引用到 Logos 助手对话中', 'Reference in Assistant Chat')}
                      >
                        <AtSign size={14} /> {tx('引用到助手', 'Reference in Chat')}
                      </button>
                    )}
                    <button
                      type="button"
                      className={`btn btn-sm ${selectedItem.liked_by_me ? 'btn-primary' : ''}`}
                      onClick={() => void handleToggleLike(selectedItem)}
                      title={selectedItem.liked_by_me ? tx('取消点赞', 'Unlike') : tx('点赞', 'Like')}
                    >
                      <Heart size={14} fill={selectedItem.liked_by_me ? 'currentColor' : 'none'} />
                      <span>{selectedItem.likes ?? 0}</span>
                    </button>
                    <button className="btn btn-sm" onClick={() => openShareAndTrack(selectedItem)}>
                      <QrCode size={14} /> {tx('链接 / 二维码', 'Link / QR')}
                    </button>
                    {selectedItem.kind === 'collection' || selectedItem.kind === 'book' || selectedItem.kind === 'doc' ? (
                      <button
                        className="btn btn-sm"
                        disabled={exportingPdfId === selectedItem.id}
                        onClick={() => void handleExportPDF(selectedItem)}
                        title={tx('导出为 PDF', 'Export as PDF')}
                      >
                        {exportingPdfId === selectedItem.id ? <Loader2 size={14} className="spin" /> : <FileDown size={14} />}
                        <span>{tx('导出 PDF', 'Export PDF')}</span>
                      </button>
                    ) : (
                      <button
                        className="btn btn-sm"
                        disabled={downloadingId === selectedItem.id}
                        onClick={() => void handleDownload(selectedItem)}
                      >
                        {downloadingId === selectedItem.id ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                        <span>{tx('下载', 'Download')}</span>
                      </button>
                    )}
                    {isPrivilegedAdmin && selectedItem.kind !== 'image' && (
                      <button
                        className="btn btn-sm"
                        onClick={() => {
                          setPublishPrefill({
                            kind: importedCollection ? 'collection' : importedBook ? 'book' : importedDoc ? 'doc' : selectedItem.kind,
                            sourceCollectionId: importedCollection?.id,
                            sourceBookId: importedBook?.id,
                            sourceDocId: importedDoc?.id,
                            sourceStorage: (importedCollection?.storage || importedBook?.storage || importedDoc?.storage || 'cloud') as 'local' | 'cloud',
                            title: selectedItem.title,
                            author: selectedItem.collection_meta?.author || selectedItem.book_meta?.author || selectedItem.author_name,
                            cover: selectedItem.cover,
                            description: selectedItem.description,
                            tags: selectedItem.tags,
                            content: selectedItem.content,
                            chapters: selectedItem.book_meta?.chapters,
                            collectionBooks: selectedItem.collection_meta?.books,
                            collectionDocs: selectedItem.collection_meta?.docs,
                            overwriteShareId: selectedItem.id,
                            overwriteShareTitle: selectedItem.title,
                          });
                          setPublishOpen(true);
                        }}
                        title={tx('管理员可直接选用知识库内容覆盖修改此共享（支持变更文档/书籍/合集结构）', 'Admin: overwrite share (supports structural changes)')}
                      >
                        <Edit3 size={14} />
                        <span>{tx('管理员修改覆盖', 'Admin Overwrite')}</span>
                      </button>
                    )}
                    {(linkedKBCollection || linkedKBBook || linkedKBDoc) && (
                      <button
                        className="btn btn-sm"
                        disabled={syncingToShare}
                        onClick={() => void handleSyncFromKBToShare(selectedItem, linkedKBBook, linkedKBDoc, linkedKBCollection)}
                        title={tx('从知识库推送最新改动覆盖当前共享内容（保留原链接和二维码）', 'Push Library changes to overwrite this share (keep link & QR)')}
                      >
                        {syncingToShare ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                        <span>{tx('同步知识库改动', 'Sync Library Changes')}</span>
                      </button>
                    )}
                    {existingCopy ? (
                      <>
                        <button
                          className="btn btn-sm btn-primary"
                          disabled={importingId === selectedItem.id}
                          onClick={() => void handleImportToKB(selectedItem, existingCopy)}
                          title={tx('按当前共享最新版本更新知识库中已导入的副本', 'Update imported Library copy')}
                        >
                          {importingId === selectedItem.id ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                          <span>{copyOutdated ? tx('同步更新知识库副本', 'Sync Copy Update') : tx('覆盖更新知识库副本', 'Overwrite Library Copy')}</span>
                        </button>
                        <button
                          className="btn btn-sm"
                          disabled={importingId === selectedItem.id}
                          onClick={() => void handleImportToKB(selectedItem)}
                          title={tx('在知识库另存一份新副本', 'Save as a new copy in Library')}
                        >
                          <FolderInput size={14} /> {tx('另存新副本', 'Save New Copy')}
                        </button>
                      </>
                    ) : (
                      <button
                        className="btn btn-sm btn-primary"
                        disabled={importingId === selectedItem.id}
                        onClick={() => void handleImportToKB(selectedItem)}
                      >
                        {importingId === selectedItem.id ? <Loader2 size={14} className="spin" /> : <FolderInput size={14} />}
                        <span>{tx('移入知识库', 'Import to Library')}</span>
                      </button>
                    )}
                    {canModifyShare && (
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => void handleDelete(selectedItem)}
                        title={tx('删除共享', 'Delete Share')}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>

            {loadingDetail || !selectedItem ? (
              <div className="share-empty-state">
                <Loader2 size={24} className="spin" color="var(--accent)" />
                <span>{tx('正在加载共享内容...', 'Loading shared content...')}</span>
              </div>
            ) : (
              <div className="share-viewer-content">
                <div className="share-detail-meta">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {selectedItem.kind !== 'image' && isCustomImageCover(selectedItem.cover) && (
                      <BookCoverThumb cover={selectedItem.cover} title={selectedItem.title} className="share-detail-cover" />
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0, flex: 1 }}>
                      <span className="badge">
                        {selectedItem.kind === 'collection'
                          ? tx('合集', 'Collection')
                          : selectedItem.kind === 'book'
                            ? tx('书籍', 'Book')
                            : selectedItem.kind === 'doc'
                              ? tx('文档', 'Doc')
                              : tx('图像', 'Image')}
                      </span>
                      {renderStatusPill(selectedItem)}
                      <h2 className="share-detail-title">{selectedItem.title}</h2>
                    </div>
                  </div>
                  <div className="share-detail-sub">
                    <span
                      className="share-publisher-chip"
                      onContextMenu={(e) => openPublisherContextMenu(e, selectedItem)}
                      title={tx('右键发布者名称可添加好友', 'Right-click publisher to add friend')}
                    >
                      <User size={12} />
                      <span>{tx('发布者：{{name}}', 'Publisher: {{name}}', { name: getPublisherName(selectedItem) })}</span>
                    </span>
                    {selectedItem.kind === 'book' &&
                      selectedItem.book_meta?.author &&
                      selectedItem.book_meta.author !== getPublisherName(selectedItem) && (
                        <>
                          <span>·</span>
                          <span>{tx('作者：{{name}}', 'Author: {{name}}', { name: selectedItem.book_meta.author })}</span>
                        </>
                      )}
                    <span>·</span>
                    <span>{formatBytes(selectedItem.size_bytes)}</span>
                    <span>·</span>
                    <span><Eye size={11} style={{ verticalAlign: -1, marginRight: 2 }} />{selectedItem.views ?? 0}</span>
                    <span>·</span>
                    <span>{selectedItem.kind === 'image' ? tx('下载', 'DL') : tx('下载/导出', 'DL/PDF')} {selectedItem.downloads}</span>
                    <span>·</span>
                    <span>{tx('分享', 'Shares')} {selectedItem.shares ?? 0}</span>
                    <span>·</span>
                    <span>{tx('点赞', 'Likes')} {selectedItem.likes ?? 0}</span>
                    {selectedItem.kind === 'collection' && (
                      <>
                        <span>·</span>
                        <span>{tx('{{b}} 本书 · {{d}} 篇', '{{b}} books · {{d}} items', { b: selectedItem.book_count || selectedItem.collection_meta?.books?.length || 0, d: selectedItem.chapter_count })}</span>
                      </>
                    )}
                    {selectedItem.kind === 'book' && (
                      <>
                        <span>·</span>
                        <span>{tx('{{count}} 章', '{{count}} chapters', { count: selectedItem.chapter_count })}</span>
                      </>
                    )}
                  </div>
                  {selectedItem.description && (
                    <p className="share-detail-desc">{selectedItem.description}</p>
                  )}
                  {selectedItem.status === 'rejected' && selectedItem.review_note && (
                    <div className="share-warn-note">
                      {tx('Holos 驳回原因：', 'Holos rejection reason: ')}{selectedItem.review_note}
                    </div>
                  )}
                </div>

                {selectedItem.kind === 'image' && (
                  <div className="share-image-stage">
                    <img
                      src={api.getShareFileUrl(selectedItem.id)}
                      alt={selectedItem.title}
                    />
                  </div>
                )}

                {selectedItem.kind === 'doc' && (
                  <div className="share-doc-reader">
                    <MarkdownLatexView content={selectedItem.content || ''} theme={theme} />
                  </div>
                )}

                {selectedItem.kind === 'collection' && (
                  <div className="share-book-reader">
                    {(() => {
                      const { colDocs, flatEntries, bookSections, soloStart } = flattenCollectionEntries(selectedItem.collection_meta);
                      if (flatEntries.length === 0) {
                        return <div className="share-empty-state">{tx('该合集暂无可读内容', 'No readable items in this collection')}</div>;
                      }
                      const activeEntry = flatEntries[Math.min(chapterIdx, flatEntries.length - 1)];
                      return (
                        <>
                          <aside className="share-book-toc">
                            <div className="share-toc-title">{tx('合集目录 ({{count}})', 'Collection ({{count}})', { count: flatEntries.length })}</div>
                            <div className="share-toc-list">
                              {bookSections.map((sec) => {
                                const colKey = sec.colKey;
                                const collapsed = !!tocGroupCollapsed[colKey];
                                return (
                                  <div key={colKey} className="share-toc-group">
                                    <button
                                      type="button"
                                      className="share-toc-group-head"
                                      onClick={() => setTocGroupCollapsed((prev) => ({ ...prev, [colKey]: !prev[colKey] }))}
                                    >
                                      <span>{collapsed ? '▸' : '▾'} {sec.bookTitle}</span>
                                      <span className="share-toc-num">{sec.items.length}</span>
                                    </button>
                                    {!collapsed && sec.items.map((it) => (
                                      <button
                                        key={`${it.idx}_${it.title}`}
                                        className={`share-toc-item ${it.idx === activeEntry.idx ? 'active' : ''}`}
                                        onClick={() => setChapterIdx(it.idx)}
                                      >
                                        <span className="share-toc-num">{it.idx + 1}.</span>
                                        <span className="share-toc-name">{it.title}</span>
                                      </button>
                                    ))}
                                  </div>
                                );
                              })}
                              {colDocs.length > 0 && (
                                <div className="share-toc-group">
                                  {bookSections.length > 0 && (
                                    <div className="share-toc-group-head" style={{ cursor: 'default' }}>
                                      <span>{tx('独立文档', 'Standalone Docs')}</span>
                                      <span className="share-toc-num">{colDocs.length}</span>
                                    </div>
                                  )}
                                  {colDocs.map((dm, dIdx) => {
                                    const idx = soloStart + dIdx;
                                    return (
                                      <button
                                        key={`${idx}_${dm.title}`}
                                        className={`share-toc-item ${idx === activeEntry.idx ? 'active' : ''}`}
                                        onClick={() => setChapterIdx(idx)}
                                      >
                                        <span className="share-toc-num">{idx + 1}.</span>
                                        <span className="share-toc-name">{dm.title}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </aside>
                          <div className="share-book-chapter-select-mobile">
                            <CustomSelect
                              className="select"
                              sheetTitle={tx('选择合集条目', 'Select Item')}
                              value={String(activeEntry.idx)}
                              onChange={(e) => setChapterIdx(Number(e.target.value))}
                            >
                              {flatEntries.map((ent) => (
                                <option key={`${ent.idx}_${ent.title}`} value={ent.idx}>
                                  {ent.idx + 1}. {ent.label}
                                </option>
                              ))}
                            </CustomSelect>
                          </div>
                          <div className="share-book-article">
                            <MarkdownLatexView content={activeEntry.content} theme={theme} />
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                {selectedItem.kind === 'book' && (
                  <div className="share-book-reader">
                    {selectedItem.book_meta?.chapters?.length ? (() => {
                      const allChapters = selectedItem.book_meta!.chapters;
                      const tocGroups: { name: string; items: { idx: number; ch: ShareChapter }[] }[] = [];
                      const tocGroupIdx = new Map<string, number>();
                      allChapters.forEach((ch, idx) => {
                        const name = (ch.group_name || '').trim();
                        let gi = tocGroupIdx.get(name);
                        if (gi === undefined) {
                          gi = tocGroups.length;
                          tocGroupIdx.set(name, gi);
                          tocGroups.push({ name, items: [] });
                        }
                        tocGroups[gi].items.push({ idx, ch });
                      });
                      return (
                        <>
                          <aside className="share-book-toc">
                            <div className="share-toc-title">{tx('目录 ({{count}})', 'Contents ({{count}})', { count: allChapters.length })}</div>
                            <div className="share-toc-list">
                              {tocGroups.map((grp, grpIdx) => {
                                if (!grp.name) {
                                  return grp.items.map(({ idx, ch }) => (
                                    <button
                                      key={`${idx}_${ch.title}`}
                                      className={`share-toc-item ${idx === chapterIdx ? 'active' : ''}`}
                                      onClick={() => setChapterIdx(idx)}
                                    >
                                      <span className="share-toc-num">{idx + 1}.</span>
                                      <span className="share-toc-name">{ch.title}</span>
                                    </button>
                                  ));
                                }
                                const isCollapsed = !!tocGroupCollapsed[grp.name];
                                return (
                                  <div key={`${grp.name}_${grpIdx}`} className="share-toc-group">
                                    <button
                                      type="button"
                                      className="share-toc-group-head"
                                      onClick={() => {
                                        setTocGroupCollapsed((prev) => ({
                                          ...prev,
                                          [grp.name]: !prev[grp.name],
                                        }));
                                      }}
                                    >
                                      <span>
                                        {isCollapsed ? '▸' : '▾'} {grp.name}
                                      </span>
                                      <span className="share-toc-num">{grp.items.length}</span>
                                    </button>
                                    {!isCollapsed && grp.items.map(({ idx, ch }) => (
                                      <button
                                        key={`${idx}_${ch.title}`}
                                        className={`share-toc-item ${idx === chapterIdx ? 'active' : ''}`}
                                        onClick={() => setChapterIdx(idx)}
                                      >
                                        <span className="share-toc-num">{idx + 1}.</span>
                                        <span className="share-toc-name">{ch.title}</span>
                                      </button>
                                    ))}
                                  </div>
                                );
                              })}
                            </div>
                          </aside>
                          <div className="share-book-chapter-select-mobile">
                            <CustomSelect
                              className="select"
                              sheetTitle={tx('选择章节目录', 'Select Chapter')}
                              value={String(chapterIdx)}
                              onChange={(e) => setChapterIdx(Number(e.target.value))}
                            >
                              {allChapters.map((ch, idx) => (
                                <option key={`${idx}_${ch.title}`} value={idx}>
                                  {idx + 1}. {ch.group_name ? `[${ch.group_name}] ` : ''}{ch.title}
                                </option>
                              ))}
                            </CustomSelect>
                          </div>
                          <div className="share-book-article">
                            {currentChapter && (
                              <MarkdownLatexView content={currentChapter.content || ''} theme={theme} />
                            )}
                          </div>
                        </>
                      );
                    })() : (
                      <div className="share-empty-state">{tx('本书暂无可读章节', 'No readable chapters in this book')}</div>
                    )}
                  </div>
                )}

                <ShareCommentsSection
                  item={selectedItem}
                  chapterIdx={selectedItem.kind === 'book' ? chapterIdx : -1}
                  theme={theme}
                  cloudUser={cloudUser}
                  refreshSignal={refreshSignal}
                  onRequireAuth={onRequireAuth}
                  onCommentCountChange={(nextCount) => {
                    setSelectedItem((prev) =>
                      prev && prev.id === selectedItem.id ? { ...prev, comment_count: nextCount } : prev,
                    );
                    setItems((prev) =>
                      prev.map((it) =>
                        it.id === selectedItem.id ? { ...it, comment_count: nextCount } : it,
                      ),
                    );
                  }}
                />
              </div>
            )}
          </div>
        ) : items.length === 0 && !loading ? (
          <div className="share-empty-state">
            <Globe size={34} color="var(--accent)" strokeWidth={1.6} />
            <div style={{ fontWeight: 600, fontSize: 15 }}>
              {mineOnly ? tx('您尚未发布任何共享项目', 'You have not shared any items yet') : tx('当前筛选条件下暂无已公开共享项目', 'No public shared items matching filters')}
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              {tx('可点击右上角「发布共享」，将 32MB 以内的书籍、文档或图像提交审核后公开共享。', 'Click "Share" above to publish books, docs, or images up to 32 MB.')}
            </div>
          </div>
        ) : viewLayout === 'list' ? (
          <div className="share-list">
            {items.map((item) => (
              <article key={item.id} className="share-list-row" onClick={() => void openItemDetail(item.id)}>
                <div className="share-list-thumb">
                  {item.kind === 'image' && !failedCovers[item.id] ? (
                    <img
                      src={api.getShareFileUrl(item.id)}
                      alt={item.title}
                      loading="lazy"
                      onError={() => setFailedCovers((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  ) : isCustomImageCover(item.cover) && !failedCovers[item.id] ? (
                    <img
                      src={(item.cover || '').trim()}
                      alt={item.title}
                      loading="lazy"
                      onError={() => setFailedCovers((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  ) : item.kind === 'collection' ? (
                    <FolderOpen size={20} color="var(--accent)" />
                  ) : item.kind === 'book' ? (
                    <BookOpen size={20} color="var(--accent)" />
                  ) : (
                    <FileText size={20} color="var(--accent)" />
                  )}
                </div>

                <div className="share-list-main">
                  <div className="share-list-title-row">
                    <h3 className="share-card-title">{item.title}</h3>
                    <span className="badge">
                      {item.kind === 'collection'
                        ? tx('{{b}} 书合集', '{{b}}-book Col.', { b: item.book_count || 0 })
                        : item.kind === 'book'
                          ? tx('{{count}} 章书籍', '{{count}}-ch Book', { count: item.chapter_count })
                          : item.kind === 'doc'
                            ? tx('文档', 'Doc')
                            : tx('图像', 'Image')}
                    </span>
                    {renderStatusPill(item)}
                  </div>
                  {item.description && <p className="share-list-desc">{item.description}</p>}
                  {item.status === 'rejected' && item.review_note && (
                    <div className="share-card-reject">{tx('驳回：', 'Rejected: ')}{item.review_note}</div>
                  )}
                  <div className="share-list-meta">
                    <span
                      className="share-publisher-chip"
                      onContextMenu={(e) => openPublisherContextMenu(e, item)}
                      title={tx('右键发布者名称可添加好友', 'Right-click publisher to add friend')}
                    >
                      <User size={11} />
                      <span>{tx('发布者：{{name}}', 'Publisher: {{name}}', { name: getPublisherName(item) })}</span>
                    </span>
                    <span>·</span>
                    <span>{formatBytes(item.size_bytes)}</span>
                    <span>·</span>
                    <span>{item.views ?? 0} {tx('浏览', 'views')}</span>
                    <span>·</span>
                    <span>{item.downloads} {tx('下载', 'DL')}</span>
                    <span>·</span>
                    <span>{item.shares ?? 0} {tx('分享', 'shares')}</span>
                    <span>·</span>
                    <span>{item.likes ?? 0} {tx('点赞', 'likes')}</span>
                    <span>·</span>
                    <span>{tx('{{count}} 条评论', '{{count}} comments', { count: item.comment_count ?? 0 })}</span>
                    <span>·</span>
                    <span>{formatChinaDate(item.updated_at)}</span>
                  </div>
                </div>

                <div className="share-list-actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className={`btn btn-sm ${item.liked_by_me ? 'btn-primary' : ''}`}
                    onClick={() => void handleToggleLike(item)}
                    title={item.liked_by_me ? tx('取消点赞', 'Unlike') : tx('点赞', 'Like')}
                  >
                    <Heart size={13} fill={item.liked_by_me ? 'currentColor' : 'none'} /> {item.likes ?? 0}
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => openShareAndTrack(item)}
                    title={tx('生成浏览链接或二维码', 'View link or QR code')}
                  >
                    <Link2 size={13} /> {tx('分享', 'Share')}
                  </button>
                  {item.kind === 'collection' || item.kind === 'book' || item.kind === 'doc' ? (
                    <button
                      className="btn btn-sm"
                      disabled={exportingPdfId === item.id}
                      onClick={() => void handleExportPDF(item)}
                      title={tx('导出为 PDF', 'Export as PDF')}
                    >
                      {exportingPdfId === item.id ? <Loader2 size={13} className="spin" /> : <FileDown size={13} />}
                      <span>{tx('导出 PDF', 'Export PDF')}</span>
                    </button>
                  ) : (
                    <button
                      className="btn btn-sm"
                      disabled={downloadingId === item.id}
                      onClick={() => void handleDownload(item)}
                      title={tx('下载到本地', 'Download')}
                    >
                      {downloadingId === item.id ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
                    </button>
                  )}
                  <button
                    className="btn btn-sm btn-primary"
                    disabled={importingId === item.id}
                    onClick={() => void handleImportToKB(item)}
                    title={tx('移入知识库', 'Import to Library')}
                  >
                    {importingId === item.id ? <Loader2 size={13} className="spin" /> : <FolderInput size={13} />}
                    <span>{tx('移入知识库', 'Import to Library')}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="share-grid">
            {items.map((item) => (
              <article key={item.id} className="share-card" onClick={() => void openItemDetail(item.id)}>
                <div className={`share-card-visual kind-${item.kind}`}>
                  {item.kind === 'image' && !failedCovers[item.id] ? (
                    <img
                      src={api.getShareFileUrl(item.id)}
                      alt={item.title}
                      loading="lazy"
                      className="share-card-cover-img"
                      onError={() => setFailedCovers((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  ) : isCustomImageCover(item.cover) && !failedCovers[item.id] ? (
                    <img
                      src={(item.cover || '').trim()}
                      alt={item.title}
                      loading="lazy"
                      className="share-card-cover-img"
                      onError={() => setFailedCovers((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  ) : item.kind === 'collection' ? (
                    <div className="share-doc-glyph">
                      <FolderOpen size={26} color="var(--accent)" />
                    </div>
                  ) : item.kind === 'book' ? (
                    <div className="share-doc-glyph">
                      <BookOpen size={26} color="var(--accent)" />
                    </div>
                  ) : (
                    <div className="share-doc-glyph">
                      <FileText size={26} color="var(--accent)" />
                    </div>
                  )}
                  <span className="share-kind-tag">
                    {item.kind === 'collection'
                      ? tx('{{b}} 书合集', '{{b}}-book Col.', { b: item.book_count || 0 })
                      : item.kind === 'book'
                        ? tx('{{count}} 章书籍', '{{count}}-ch Book', { count: item.chapter_count })
                        : item.kind === 'doc'
                          ? tx('文档', 'Doc')
                          : tx('图像', 'Image')}
                  </span>
                </div>

                <div className="share-card-body">
                  <div className="share-card-top">
                    <h3 className="share-card-title">{item.title}</h3>
                    {renderStatusPill(item)}
                  </div>
                  {item.description && <p className="share-card-desc">{item.description}</p>}
                  {item.status === 'rejected' && item.review_note && (
                    <div className="share-card-reject">{tx('驳回：', 'Rejected: ')}{item.review_note}</div>
                  )}
                  <div className="share-card-meta">
                    <span
                      className="share-publisher-chip"
                      onContextMenu={(e) => openPublisherContextMenu(e, item)}
                      title={tx('右键发布者名称可添加好友', 'Right-click publisher to add friend')}
                    >
                      <User size={11} />
                      <span>{tx('发布者：{{name}}', 'Publisher: {{name}}', { name: getPublisherName(item) })}</span>
                    </span>
                    <span>
                      {formatBytes(item.size_bytes)} · {item.views ?? 0} {tx('浏览', 'views')} · {item.downloads} {tx('下载', 'DL')} · {item.likes ?? 0} {tx('赞', 'likes')} · {item.comment_count ?? 0} {tx('评', 'cmts')}
                    </span>
                  </div>
                </div>

                <div className="share-card-footer" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className={`btn btn-sm ${item.liked_by_me ? 'btn-primary' : ''}`}
                    onClick={() => void handleToggleLike(item)}
                    title={item.liked_by_me ? tx('取消点赞', 'Unlike') : tx('点赞', 'Like')}
                  >
                    <Heart size={13} fill={item.liked_by_me ? 'currentColor' : 'none'} /> {item.likes ?? 0}
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => openShareAndTrack(item)}
                    title={tx('生成浏览链接或二维码', 'View link or QR code')}
                  >
                    <Link2 size={13} /> {tx('分享', 'Share')}
                  </button>
                  {item.kind === 'collection' || item.kind === 'book' || item.kind === 'doc' ? (
                    <button
                      className="btn btn-sm"
                      disabled={exportingPdfId === item.id}
                      onClick={() => void handleExportPDF(item)}
                      title={tx('导出为 PDF', 'Export as PDF')}
                      aria-label={tx('导出为 PDF', 'Export as PDF')}
                    >
                      {exportingPdfId === item.id ? <Loader2 size={13} className="spin" /> : <FileDown size={13} />}
                      <span>{tx('导出 PDF', 'Export PDF')}</span>
                    </button>
                  ) : (
                    <button
                      className="btn btn-sm"
                      disabled={downloadingId === item.id}
                      onClick={() => void handleDownload(item)}
                      title={tx('下载到本地', 'Download')}
                    >
                      {downloadingId === item.id ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
                    </button>
                  )}
                  <button
                    className="btn btn-sm btn-primary"
                    disabled={importingId === item.id}
                    onClick={() => void handleImportToKB(item)}
                    title={tx('移入知识库', 'Import to Library')}
                  >
                    {importingId === item.id ? <Loader2 size={13} className="spin" /> : <FolderInput size={13} />}
                    <span>{tx('移入知识库', 'Import to Library')}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {publishOpen && (
        <SharePublishModal
          collections={collections}
          books={books}
          docs={docs}
          cloudUser={cloudUser}
          webCloudOnly={webCloudOnly}
          myShares={myShares}
          prefill={publishPrefill}
          onRequireAuth={onRequireAuth}
          onClose={() => setPublishOpen(false)}
          onPublished={() => {
            setMineOnly(true);
            void loadList(true);
          }}
        />
      )}

      {qrItem && (
        <ShareLinkModal item={qrItem} onClose={() => setQrItem(null)} />
      )}

      {publisherCtxMenu && (() => {
        const target = publisherCtxMenu.item;
        const publisherName = getPublisherName(target);
        const targetUid = (target.author_id || '').trim();
        const isSelf = !!cloudUser && cloudUser.id === targetUid;
        const hasCloudIdentity =
          !!targetUid &&
          targetUid !== 'api_publisher' &&
          targetUid !== 'local_user' &&
          !targetUid.startsWith('client_');
        const alreadyFriend = hasCloudIdentity && friendIds.has(targetUid);
        return (
          <div
            className="doc-ctx-menu share-publisher-ctx-menu"
            style={{ position: 'fixed', left: publisherCtxMenu.x, top: publisherCtxMenu.y }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="share-publisher-ctx-head">
              <User size={12} />
              <span>{tx('发布者：{{name}}', 'Publisher: {{name}}', { name: publisherName })}</span>
            </div>
            <div className="doc-ctx-sep" />
            {isSelf ? (
              <button type="button" className="doc-ctx-item" disabled>
                <span className="doc-ctx-item-left"><User size={13} /> {tx('这是您本人发布的内容', 'Published by you')}</span>
              </button>
            ) : !hasCloudIdentity ? (
              <button type="button" className="doc-ctx-item" disabled>
                <span className="doc-ctx-item-left"><User size={13} /> {tx('暂无可添加的好友账号', 'No cloud account available')}</span>
              </button>
            ) : alreadyFriend ? (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => void handleAddPublisherFriend(target)}
              >
                <span className="doc-ctx-item-left"><UserCheck size={13} /> {tx('已是好友 · 发起私聊', 'Friends · Message')}</span>
              </button>
            ) : (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => void handleAddPublisherFriend(target)}
              >
                <span className="doc-ctx-item-left"><UserPlus size={13} /> {tx('添加为好友', 'Add Friend')}</span>
              </button>
            )}
          </div>
        );
      })()}
    </div>
  );
};
