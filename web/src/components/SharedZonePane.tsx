import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderInput,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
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
  X,
  XCircle,
} from 'lucide-react';
import {
  api,
  downloadSharedItemFile,
  getDefaultServerUrl,
  MAX_SHARE_BYTES,
  resolvePublicShareUrl,
} from '../api';
import { browserLocalStore } from '../services/localStore';
import { Book, CloudUser, DocSummary, Document, ShareChapter, ShareItem, ShareKind } from '../types';
import { isCustomImageCover, groupAndOrderBookDocs, buildSmartGroupedPages, computeSmartRowBudget } from '../utils/bookUtils';
import {
  findLinkedPublishedShare,
  hasRemoteShareUpdate,
  rememberPublishedShareLink,
  syncShareToLocalBook,
  syncShareToLocalDoc,
} from '../utils/shareSync';
import { BookCoverPicker, BookCoverThumb } from './BookCoverPicker';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';

export interface SharePrefill {
  kind: ShareKind;
  title?: string;
  author?: string;
  cover?: string;
  description?: string;
  tags?: string[];
  sourceBookId?: string;
  sourceDocId?: string;
  sourceStorage?: 'local' | 'cloud';
  content?: string;
  chapters?: ShareChapter[];
  imageFile?: File | null;
  imagePreviewUrl?: string;
}

interface SharePublishModalProps {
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

export const SharePublishModal: React.FC<SharePublishModalProps> = ({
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
  const [kind, setKind] = useState<ShareKind>(prefill?.kind || 'doc');
  const [title, setTitle] = useState(prefill?.title || '');
  const [author, setAuthor] = useState(
    prefill?.author || cloudUser?.display_name || cloudUser?.username || '',
  );
  const [cover, setCover] = useState(prefill?.cover || '');
  const [description, setDescription] = useState(prefill?.description || '');
  const [tagsRaw, setTagsRaw] = useState((prefill?.tags || []).join(', '));

  const defaultSourceStorage: 'local' | 'cloud' = prefill?.sourceStorage || (cloudUser ? 'cloud' : 'local');
  const [selectedBookKey, setSelectedBookKey] = useState(
    prefill?.sourceBookId ? `${defaultSourceStorage}:${prefill.sourceBookId}` : '',
  );
  const [selectedDocKey, setSelectedDocKey] = useState(
    prefill?.sourceDocId ? `${defaultSourceStorage}:${prefill.sourceDocId}` : '',
  );
  const [docContent, setDocContent] = useState(prefill?.content || '');
  const [customChapters, setCustomChapters] = useState<ShareChapter[]>(prefill?.chapters || []);

  const [imageFile, setImageFile] = useState<File | null>(prefill?.imageFile || null);
  const [imagePreview, setImagePreview] = useState<string>(prefill?.imagePreviewUrl || '');
  const [submitting, setSubmitting] = useState(false);
  const [loadingSource, setLoadingSource] = useState(false);
  const [estBytes, setEstBytes] = useState(0);
  const [updateExisting, setUpdateExisting] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [srcStorage, srcEntityId] = useMemo(() => {
    const rawKey = kind === 'book' ? selectedBookKey : kind === 'doc' ? selectedDocKey : '';
    if (!rawKey) return ['cloud' as const, ''];
    const [st, id] = rawKey.split(':');
    return [(st === 'local' ? 'local' : 'cloud') as 'local' | 'cloud', id || ''];
  }, [kind, selectedBookKey, selectedDocKey]);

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
    } else {
      if (customChapters.length > 0) {
        const sum = customChapters.reduce((acc, c) => acc + enc.encode(c.content || '').length + enc.encode(c.title || '').length, 0);
        setEstBytes(sum);
      } else {
        setEstBytes(0);
      }
    }
  }, [kind, imageFile, docContent, customChapters]);

  const handlePickKBBook = async (compoundKey: string) => {
    setSelectedBookKey(compoundKey);
    if (!compoundKey) {
      setCustomChapters([]);
      return;
    }
    const [storage, bookId] = compoundKey.split(':');
    const found = books.find((b) => b.id === bookId && (b.storage || 'local') === storage);
    if (!found) return;
    setTitle(found.title);
    setAuthor(found.author || author);
    setCover(found.cover || '');
    setDescription(found.description || '');
    setTagsRaw((found.tags || []).join(', '));

    const bookDocs = docs.filter((d) => d.book_id === found.id && (d.storage || 'local') === storage);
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
      dialog.toast(e?.message || '读取书籍章节失败', 'error');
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
      dialog.toast(e?.message || '读取文档正文失败', 'error');
    } finally {
      setLoadingSource(false);
    }
  };

  const handleSelectImageFile = (file?: File | null) => {
    if (!file) return;
    if (file.size > MAX_SHARE_BYTES) {
      dialog.toast(`所选图像 ${formatBytes(file.size)} 超出 32MB 共享上限`, 'error');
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
      dialog.toast('请先登录 Holos 账号再发布内容到共享区', 'warn');
      onRequireAuth();
      return;
    }
    if (!cloudUser) {
      dialog.toast('发布共享内容需要关联 Holos 统一账号，请先登录', 'warn');
      onRequireAuth();
      return;
    }
    if (overLimit) {
      dialog.toast('共享内容超出 32MB 大小限制，请精简后再发布', 'error');
      return;
    }

    const parsedTags = tagsRaw
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      let created: ShareItem;
      if (kind === 'image') {
        if (!imageFile) {
          dialog.toast('请选择要发布的图像文件', 'warn');
          setSubmitting(false);
          return;
        }
        const fd = new FormData();
        fd.append('file', imageFile);
        fd.append('title', title.trim() || imageFile.name.replace(/\.[^.]+$/, ''));
        fd.append('description', description.trim());
        fd.append('tags', parsedTags.join(','));
        created = await api.createImageShare(fd);
        dialog.toast('已提交至 Holos 审核队列，审核通过后将在共享区公开展示', 'success');
      } else if (kind === 'doc') {
        if (!docContent.trim()) {
          dialog.toast('请输入或选择文档内容', 'warn');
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
          dialog.toast('已在原共享位置同步更新文档（链接与二维码保持不变）', 'success');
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
          dialog.toast('已提交至 Holos 审核队列，审核通过后将在共享区公开展示', 'success');
        }
      } else {
        const [bStorage, bId] = selectedBookKey ? selectedBookKey.split(':') : ['', ''];
        if (!title.trim()) {
          dialog.toast('请填写书籍标题', 'warn');
          setSubmitting(false);
          return;
        }
        if (customChapters.length === 0 && !(bStorage === 'cloud' && bId)) {
          dialog.toast('请选择或载入至少包含 1 个章节的书籍', 'warn');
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
              ? '已更新共享书籍并提交 Holos 审核，审核通过后对所有人可见（原链接与二维码保持不变）'
              : '已在原共享位置同步更新书籍（链接与二维码保持不变）',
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
          dialog.toast('已提交至 Holos 审核队列，审核通过后将在共享区公开展示', 'success');
        }
      }
      onPublished(created);
      onClose();
    } catch (err: any) {
      dialog.toast(err?.message || '发布到共享区失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card share-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Share2 size={18} color="var(--accent)" />
            <span className="modal-title">发布到共享区</span>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="share-form-stack">
          <div className="share-kind-switch">
            {([
              { id: 'book', label: '书籍', icon: <BookOpen size={14} /> },
              { id: 'doc', label: '文档', icon: <FileText size={14} /> },
              { id: 'image', label: '图像', icon: <ImageIcon size={14} /> },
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

          {kind === 'book' && (
            <>
              <div className="share-field">
                <label>从知识库选取书籍（可选）</label>
                <select
                  className="select"
                  value={selectedBookKey}
                  onChange={(e) => void handlePickKBBook(e.target.value)}
                >
                  <option value="">{customChapters.length > 0 && !selectedBookKey ? `已载入书籍（${customChapters.length} 章）` : '-- 请选择知识库书籍 --'}</option>
                  {books.map((b) => {
                    const st = b.storage || 'local';
                    return (
                      <option key={`${st}:${b.id}`} value={`${st}:${b.id}`}>
                        {b.title} ({st === 'cloud' ? '云端' : '本地'})
                      </option>
                    );
                  })}
                </select>
                {loadingSource && <div className="share-inline-hint"><Loader2 size={13} className="spin" /> 正在读取书籍章节...</div>}
                {!loadingSource && customChapters.length > 0 && (
                  <div className="share-inline-hint">已就绪 {customChapters.length} 个章节</div>
                )}
              </div>
              <div className="share-field">
                <label>书籍封面（可选，上传自定义图片）</label>
                <BookCoverPicker cover={cover} title={title || '书籍'} onChange={setCover} />
              </div>
            </>
          )}

          {linkedExistingShare && kind !== 'image' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderRadius: 9, border: '1px solid var(--border-strong)', background: 'var(--accent-dim)' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                检测到该{kind === 'book' ? '书籍' : '文档'}已有共享记录：《{linkedExistingShare.title}》
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${updateExisting ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setUpdateExisting(true)}
                >
                  更新原共享（保留原链接和二维码）
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${!updateExisting ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setUpdateExisting(false)}
                >
                  发布为新共享
                </button>
              </div>
            </div>
          )}

          {kind === 'doc' && (
            <>
              <div className="share-field">
                <label>从知识库导入文档（或下方直接编辑）</label>
                <select
                  className="select"
                  value={selectedDocKey}
                  onChange={(e) => void handlePickKBDoc(e.target.value)}
                >
                  <option value="">-- 手动填写或从已有文档载入 --</option>
                  {docs.map((d) => {
                    const st = d.storage || 'local';
                    return (
                      <option key={`${st}:${d.id}`} value={`${st}:${d.id}`}>
                        {d.title} ({st === 'cloud' ? '云端' : '本地'})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="share-field">
                <label>Markdown / LaTeX 正文</label>
                <textarea
                  className="textarea mono"
                  rows={6}
                  placeholder="# 文档标题&#10;&#10;输入需要共享的知识笔记、推导公式或图文内容..."
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                />
              </div>
            </>
          )}

          {kind === 'image' && (
            <div className="share-field">
              <label>选择共享图像（PNG / JPG / WebP / SVG，≤ 32MB）</label>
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
                  <img src={imagePreview} alt="预览" className="share-upload-preview" />
                ) : (
                  <div className="share-upload-placeholder">
                    <Upload size={22} color="var(--accent)" />
                    <span>点击选取图像文件</span>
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
              <label>标题</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="输入清晰直观的标题"
                required
              />
            </div>
            <div className="share-field">
              <label>标签（逗号分隔）</label>
              <input
                className="input"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="如：物理, 讲义, 图解"
              />
            </div>
          </div>

          <div className="share-field">
            <label>简介说明（可选）</label>
            <textarea
              className="textarea"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="简要说明内容范围、适用对象或引用来源..."
            />
          </div>

          <div className={`share-size-bar ${overLimit ? 'over' : ''}`}>
            <span>单次共享限制 32 MB · 当前估测体积 {formatBytes(estBytes)}</span>
            <span className="share-audit-chip">需经 Holos 审核公开</span>
          </div>

          <div className="modal-actions-end">
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || loadingSource || overLimit}
            >
              {submitting ? <Loader2 size={14} className="spin" /> : <Share2 size={14} />}
              {submitting ? '提交中...' : linkedExistingShare && updateExisting ? '同步更新原共享' : '提交审核并发布'}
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
  const dialog = useDialog();
  const [copied, setCopied] = useState(false);
  const qrWrapRef = useRef<HTMLDivElement>(null);
  const shareUrl = useMemo(() => resolvePublicShareUrl(item.id), [item.id]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      dialog.toast('浏览链接已复制到剪贴板', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      dialog.toast('复制失败，请手动长按或选中复制链接', 'warn');
    }
  };

  const handleNativeShare = async () => {
    if (window.LogosAndroidBridge?.shareText) {
      window.LogosAndroidBridge.shareText(item.title, `${item.title}\n${shareUrl}`);
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: item.title, text: item.description || item.title, url: shareUrl });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    await handleCopy();
  };

  const handleDownloadQR = () => {
    const svgEl = qrWrapRef.current?.querySelector('svg');
    if (!svgEl) return;
    const xml = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const size = 600;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, 40, 40, size - 80, size - 80);
        canvas.toBlob((png) => {
          if (!png) return;
          const pu = URL.createObjectURL(png);
          const a = document.createElement('a');
          a.href = pu;
          a.download = `${item.title || 'logos-share'}-qrcode.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(pu), 1200);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card share-qr-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <QrCode size={18} color="var(--accent)" />
            <span className="modal-title">浏览链接与二维码</span>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <div className="share-qr-stage" ref={qrWrapRef}>
          <div className="share-qr-frame">
            <QRCodeSVG
              value={shareUrl}
              size={196}
              level="M"
              bgColor="#ffffff"
              fgColor="#0f172a"
              includeMargin={false}
            />
          </div>
          <div className="share-qr-caption">{item.title}</div>
          {item.status !== 'approved' && (
            <div className="share-warn-note">
              当前内容尚未通过 Holos 审核，仅提交者本人可预览，通过后访客扫码即可直接访问。
            </div>
          )}
        </div>

        <div className="share-link-row">
          <input className="input mono" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn btn-primary" onClick={() => void handleCopy()}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? '已复制' : '复制'}
          </button>
        </div>

        <div className="share-qr-actions">
          <button type="button" className="btn" onClick={handleDownloadQR}>
            <Download size={14} /> 保存二维码 PNG
          </button>
          <button type="button" className="btn" onClick={() => void handleNativeShare()}>
            <ExternalLink size={14} /> 系统分享 / 转发
          </button>
        </div>
      </div>
    </div>
  );
};

interface SharedZonePaneProps {
  onReferenceInChat?: (item: ShareItem, chapterIdx?: number) => void;
  theme: 'dark' | 'light';
  cloudUser: CloudUser | null;
  webCloudOnly: boolean;
  books: Book[];
  docs: DocSummary[];
  myShares?: ShareItem[];
  initialShareId?: string;
  externalPublishPrefill?: SharePrefill | null;
  onConsumeExternalPublish?: () => void;
  onRequireAuth: () => void;
  onKBUpdated: (createdTarget?: { kind: 'doc' | 'book'; bookId?: string; docId?: string; storage: 'local' | 'cloud' }) => void;
  refreshSignal?: number;
}

export const SharedZonePane: React.FC<SharedZonePaneProps> = ({
  onReferenceInChat,
  theme,
  cloudUser,
  webCloudOnly,
  books,
  docs,
  myShares = [],
  initialShareId,
  externalPublishPrefill,
  onConsumeExternalPublish,
  onRequireAuth,
  onKBUpdated,
  refreshSignal,
}) => {
  const dialog = useDialog();
  const [items, setItems] = useState<ShareItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [kindFilter, setKindFilter] = useState<ShareKind | 'all'>('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedItem, setSelectedItem] = useState<ShareItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [tocPage, setTocPage] = useState(0);
  const [tocGroupCollapsed, setTocGroupCollapsed] = useState<Record<string, boolean>>({});
  const [tocPageCapacity, setTocPageCapacity] = useState(14);
  const tocBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = tocBodyRef.current;
    if (!el) return;
    const recalc = () => {
      setTocPageCapacity(computeSmartRowBudget(el.clientHeight || 420));
    };
    recalc();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => recalc());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', recalc);
    return () => window.removeEventListener('resize', recalc);
  }, [selectedItem?.id, selectedItem?.kind]);

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishPrefill, setPublishPrefill] = useState<SharePrefill | null>(null);
  const [qrItem, setQrItem] = useState<ShareItem | null>(null);
  const [importingId, setImportingId] = useState('');
  const [syncingToShare, setSyncingToShare] = useState(false);
  const [downloadingId, setDownloadingId] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listShareItems({
        kind: kindFilter,
        q: searchQuery.trim() || undefined,
        mine: mineOnly && !!cloudUser,
      });
      setItems(res.items || []);
    } catch (e: any) {
      dialog.toast(e?.message || '加载共享区列表失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [kindFilter, searchQuery, mineOnly, cloudUser?.id]);

  useEffect(() => {
    void loadList();
  }, [loadList, refreshSignal]);

  const openItemDetail = useCallback(async (id: string) => {
    setLoadingDetail(true);
    setChapterIdx(0);
    setTocPage(0);
    setTocGroupCollapsed({});
    try {
      const full = await api.getShareItem(id);
      setSelectedItem(full);
    } catch (e: any) {
      dialog.toast(e?.message || '无法加载共享内容详情', 'error');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (initialShareId) {
      void openItemDetail(initialShareId);
    }
  }, [initialShareId, openItemDetail]);

  useEffect(() => {
    if (externalPublishPrefill) {
      setPublishPrefill(externalPublishPrefill);
      setPublishOpen(true);
      onConsumeExternalPublish?.();
    }
  }, [externalPublishPrefill, onConsumeExternalPublish]);

  const handleOpenPublish = () => {
    if (!cloudUser) {
      dialog.toast('请先登录 Holos 账号后再发布内容至共享区', 'warn');
      onRequireAuth();
      return;
    }
    setPublishPrefill(null);
    setPublishOpen(true);
  };

  const handleDownload = async (item: ShareItem) => {
    setDownloadingId(item.id);
    try {
      const ext = item.kind === 'book' ? '.zip' : item.kind === 'doc' ? '.md' : item.file_ext || '.png';
      const res = await downloadSharedItemFile(item.id, `${item.title}${ext}`);
      dialog.toast(res.savedPath ? `已保存：${res.savedPath}` : `已开始下载 ${res.filename}`, 'success');
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, downloads: it.downloads + 1 } : it)));
      if (selectedItem?.id === item.id) {
        setSelectedItem((prev) => (prev ? { ...prev, downloads: prev.downloads + 1 } : prev));
      }
    } catch (e: any) {
      dialog.toast(e?.message || '下载共享项目失败', 'error');
    } finally {
      setDownloadingId('');
    }
  };

  const handleImportToLocalKB = async (full: ShareItem, existingTarget?: { book?: Book; doc?: DocSummary }) => {
    if (full.kind === 'doc') {
      if (existingTarget?.doc) {
        const updated = await syncShareToLocalDoc(existingTarget.doc, full);
        dialog.toast(`已在本地知识库更新文档《${updated.title}》`, 'success');
        onKBUpdated({ kind: 'doc', docId: updated.id, storage: 'local' });
        return;
      }
      const created = await browserLocalStore.createDoc({
        book_id: '',
        group_name: '共享区收藏',
        path: `${full.title}.md`,
        title: full.title,
        content: full.content || '',
        tags: full.tags || [],
      });
      await browserLocalStore.linkDocShare(created.id, full.id, full.updated_at);
      dialog.toast(`文档《${created.title}》已移入本地知识库`, 'success');
      onKBUpdated({ kind: 'doc', docId: created.id, storage: 'local' });
      return;
    }
    if (full.kind === 'book') {
      if (existingTarget?.book) {
        const res = await syncShareToLocalBook(existingTarget.book, full);
        dialog.toast(`已在本地知识库更新书籍《${res.book.title}》`, 'success');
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
      dialog.toast(`书籍《${book.title}》已移入本地知识库`, 'success');
      onKBUpdated({ kind: 'book', bookId: book.id, docId: firstDocId || undefined, storage: 'local' });
      return;
    }
    if (full.kind === 'image') {
      if (existingTarget?.doc) {
        const updated = await syncShareToLocalDoc(existingTarget.doc, full);
        dialog.toast(`已在本地知识库更新图像笔记《${updated.title}》`, 'success');
        onKBUpdated({ kind: 'doc', docId: updated.id, storage: 'local' });
        return;
      }
      const fileUrl = `${getDefaultServerUrl().replace(/\/+$/, '')}/api/share/items/${encodeURIComponent(full.id)}/file`;
      const md = `# ${full.title}\n\n![${full.title}](${fileUrl})\n\n${full.description ? `${full.description}\n\n` : ''}> 移入自共享区 · 作者：${full.author_name}\n`;
      const doc = await browserLocalStore.createDoc({
        book_id: '',
        group_name: '共享区收藏',
        path: `${full.title}.md`,
        title: full.title,
        content: md,
        tags: full.tags || [],
      });
      await browserLocalStore.linkDocShare(doc.id, full.id, full.updated_at);
      dialog.toast(`图像笔记《${doc.title}》已移入本地知识库`, 'success');
      onKBUpdated({ kind: 'doc', docId: doc.id, storage: 'local' });
    }
  };

  const handleImportToKB = async (item: ShareItem, existingTarget?: { book?: Book; doc?: DocSummary }) => {
    setImportingId(item.id);
    try {
      const targetStorage: 'local' | 'cloud' | undefined = existingTarget?.book
        ? existingTarget.book.storage || 'local'
        : existingTarget?.doc
          ? existingTarget.doc.storage || 'local'
          : undefined;
      if (targetStorage === 'cloud' || (!targetStorage && cloudUser)) {
        const res = await api.importShareItem(
          item.id,
          existingTarget?.book
            ? { target_book_id: existingTarget.book.id }
            : existingTarget?.doc
              ? { target_doc_id: existingTarget.doc.id }
              : undefined,
        );
        dialog.toast(
          existingTarget ? `已同步更新知识库副本《${item.title}》` : `已成功将《${item.title}》移入云端知识库`,
          'success',
        );
        onKBUpdated({
          kind: item.kind === 'book' ? 'book' : 'doc',
          bookId: res.imported?.book?.id || existingTarget?.book?.id,
          docId: res.imported?.doc?.id || existingTarget?.doc?.id,
          storage: 'cloud',
        });
        return;
      }
      if (!webCloudOnly) {
        const full = item.content || item.book_meta ? item : await api.getShareItem(item.id);
        await handleImportToLocalKB(full, existingTarget);
        return;
      }
      dialog.toast('请先登录 Holos 账号以移入您的云端知识库（游客可直接下载保存）', 'warn');
      onRequireAuth();
    } catch (e: any) {
      dialog.toast(e?.message || '移入知识库失败', 'error');
    } finally {
      setImportingId('');
    }
  };

  const handleSyncFromKBToShare = async (item: ShareItem, sourceBook?: Book, sourceDoc?: DocSummary) => {
    setSyncingToShare(true);
    try {
      let updated: ShareItem;
      if (item.kind === 'book' && sourceBook) {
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
          ? '已同步更新并提交 Holos 审核，审核通过后对所有人可见（原链接与二维码保持不变）'
          : '已从知识库同步更新至原共享位置（链接与二维码保持不变）',
        'success'
      );
    } catch (e: any) {
      dialog.toast(e?.message || '从知识库同步更新失败', 'error');
    } finally {
      setSyncingToShare(false);
    }
  };

  const handleDelete = async (item: ShareItem) => {
    const ok = await dialog.confirm({
      title: '确认删除共享内容',
      message: `删除后「${item.title}」将从共享区与审核列表永久移除，外部分享链接将失效。`,
      danger: true,
      confirmText: '确认删除',
    });
    if (!ok) return;
    try {
      await api.deleteShareItem(item.id);
      dialog.toast('已删除该共享内容', 'success');
      if (selectedItem?.id === item.id) setSelectedItem(null);
      void loadList();
    } catch (e: any) {
      dialog.toast(e?.message || '删除失败', 'error');
    }
  };

  const renderStatusPill = (item: ShareItem) => {
    if (item.status === 'pending') {
      return (
        <span className="badge badge-warn">
          <Clock size={11} /> 待审核
        </span>
      );
    }
    if (item.status === 'rejected') {
      return (
        <span className="badge badge-danger" title={item.review_note}>
          <XCircle size={11} /> 已驳回
        </span>
      );
    }
    return mineOnly ? (
      <span className="badge badge-ok">
        <Globe size={11} /> 已公开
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
              { id: 'all', label: '全部', icon: <Layers size={13} /> },
              { id: 'book', label: '书籍', icon: <BookOpen size={13} /> },
              { id: 'doc', label: '文档', icon: <FileText size={13} /> },
              { id: 'image', label: '图像', icon: <ImageIcon size={13} /> },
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
                <span>我的发布</span>
              </button>
            )}
          </div>

          <div className="share-header-actions">
            <div className="share-search-wrap">
              <Search size={14} className="share-search-icon" />
              <input
                className="input share-search-input"
                placeholder="搜索共享书籍、文档或图像..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <button className="btn btn-icon" onClick={() => void loadList()} title="刷新列表" aria-label="刷新">
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
            </button>
            <button className="btn btn-primary share-publish-btn" onClick={handleOpenPublish}>
              <Plus size={15} />
              <span>发布共享</span>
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
                ← 返回共享列表
              </button>
              {selectedItem && (() => {
                const importedBook = selectedItem.kind === 'book' ? books.find((b) => b.source_share_id === selectedItem.id) : undefined;
                const importedDoc = selectedItem.kind !== 'book' ? docs.find((d) => d.source_share_id === selectedItem.id) : undefined;
                const existingCopy = importedBook || importedDoc ? { book: importedBook, doc: importedDoc } : undefined;
                const copyOutdated = importedBook
                  ? hasRemoteShareUpdate(importedBook.source_share_updated_at, selectedItem.updated_at)
                  : importedDoc
                    ? hasRemoteShareUpdate(importedDoc.source_share_updated_at, selectedItem.updated_at)
                    : false;

                const isOwner = !!cloudUser && cloudUser.id === selectedItem.author_id;
                const linkedKBBook = isOwner && selectedItem.kind === 'book'
                  ? books.find((b) =>
                    selectedItem.source_book_id
                      ? b.id === selectedItem.source_book_id
                      : findLinkedPublishedShare(myShares, b.storage || 'local', 'book', b.id)?.id === selectedItem.id,
                  )
                  : undefined;
                const linkedKBDoc = isOwner && selectedItem.kind === 'doc'
                  ? docs.find((d) =>
                    selectedItem.source_doc_id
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
                        title="将当前共享资源引用到 Logos 助手对话中"
                      >
                        <AtSign size={14} /> 引用到助手
                      </button>
                    )}
                    <button className="btn btn-sm" onClick={() => setQrItem(selectedItem)}>
                      <QrCode size={14} /> 链接 / 二维码
                    </button>
                    <button
                      className="btn btn-sm"
                      disabled={downloadingId === selectedItem.id}
                      onClick={() => void handleDownload(selectedItem)}
                    >
                      {downloadingId === selectedItem.id ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                      <span>下载{selectedItem.kind === 'book' ? ' ZIP' : selectedItem.kind === 'doc' ? ' MD' : ''}</span>
                    </button>
                    {(linkedKBBook || linkedKBDoc) && (
                      <button
                        className="btn btn-sm"
                        disabled={syncingToShare}
                        onClick={() => void handleSyncFromKBToShare(selectedItem, linkedKBBook, linkedKBDoc)}
                        title="从知识库推送最新改动覆盖当前共享内容（保留原链接和二维码）"
                      >
                        {syncingToShare ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                        <span>同步知识库改动</span>
                      </button>
                    )}
                    {existingCopy ? (
                      <>
                        <button
                          className="btn btn-sm btn-primary"
                          disabled={importingId === selectedItem.id}
                          onClick={() => void handleImportToKB(selectedItem, existingCopy)}
                          title="按当前共享最新版本更新知识库中已导入的副本"
                        >
                          {importingId === selectedItem.id ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                          <span>{copyOutdated ? '同步更新知识库副本' : '覆盖更新知识库副本'}</span>
                        </button>
                        <button
                          className="btn btn-sm"
                          disabled={importingId === selectedItem.id}
                          onClick={() => void handleImportToKB(selectedItem)}
                          title="在知识库另存一份新副本"
                        >
                          <FolderInput size={14} /> 另存新副本
                        </button>
                      </>
                    ) : (
                      <button
                        className="btn btn-sm btn-primary"
                        disabled={importingId === selectedItem.id}
                        onClick={() => void handleImportToKB(selectedItem)}
                      >
                        {importingId === selectedItem.id ? <Loader2 size={14} className="spin" /> : <FolderInput size={14} />}
                        <span>移入知识库</span>
                      </button>
                    )}
                    {isOwner && (
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => void handleDelete(selectedItem)}
                        title="删除我的共享"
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
                <span>正在加载共享内容...</span>
              </div>
            ) : (
              <div className="share-viewer-content">
                <div className="share-detail-meta">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {selectedItem.kind === 'book' && (
                      <BookCoverThumb cover={selectedItem.cover} title={selectedItem.title} className="share-detail-cover" />
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0, flex: 1 }}>
                      <span className="badge">{selectedItem.kind === 'book' ? '书籍' : selectedItem.kind === 'doc' ? '文档' : '图像'}</span>
                      {renderStatusPill(selectedItem)}
                      <h2 className="share-detail-title">{selectedItem.title}</h2>
                    </div>
                  </div>
                  <div className="share-detail-sub">
                    <span>{selectedItem.author_name}</span>
                    <span>·</span>
                    <span>{formatBytes(selectedItem.size_bytes)}</span>
                    <span>·</span>
                    <span>下载 {selectedItem.downloads}</span>
                    {selectedItem.kind === 'book' && (
                      <>
                        <span>·</span>
                        <span>{selectedItem.chapter_count} 章</span>
                      </>
                    )}
                  </div>
                  {selectedItem.description && (
                    <p className="share-detail-desc">{selectedItem.description}</p>
                  )}
                  {selectedItem.status === 'rejected' && selectedItem.review_note && (
                    <div className="share-warn-note">
                      Holos 驳回原因：{selectedItem.review_note}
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
                      const smart = buildSmartGroupedPages(
                        tocGroups,
                        (groupName) => !!groupName && !!tocGroupCollapsed[groupName],
                        tocPageCapacity,
                        tocPage,
                      );
                      const totalTocPages = smart.totalPages;
                      const safeTocPage = smart.page;
                      const pageSlices = smart.slices;
                      return (
                        <>
                          <aside className="share-book-toc" ref={tocBodyRef}>
                            <div className="share-toc-title">目录 ({allChapters.length})</div>
                            <div className="share-toc-list">
                              {pageSlices.map((slice, grpIdx) => {
                                if (!slice.name) {
                                  return slice.items.map(({ idx, ch }) => (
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
                                return (
                                  <div key={`${slice.name}_${safeTocPage}_${grpIdx}`} className="share-toc-group">
                                    <button
                                      type="button"
                                      className="share-toc-group-head"
                                      onClick={() => {
                                        setTocGroupCollapsed((prev) => ({
                                          ...prev,
                                          [slice.name]: !prev[slice.name],
                                        }));
                                      }}
                                    >
                                      <span>
                                        {slice.collapsed ? '▸' : '▾'} {slice.name}
                                        {slice.continued ? '（续）' : ''}
                                      </span>
                                      <span className="share-toc-num">{slice.totalCount}</span>
                                    </button>
                                    {!slice.collapsed && slice.items.map(({ idx, ch }) => (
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
                            {totalTocPages > 1 && (
                              <div className="book-page-bar" style={{ padding: '6px 0 0', background: 'transparent', marginTop: 6 }}>
                                <span>{safeTocPage + 1}/{totalTocPages}</span>
                                <div className="kb-page-nav">
                                  <button
                                    type="button"
                                    className="kb-page-btn"
                                    disabled={safeTocPage <= 0}
                                    onClick={() => setTocPage((p) => Math.max(0, p - 1))}
                                  >
                                    <ChevronLeft size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    className="kb-page-btn"
                                    disabled={safeTocPage >= totalTocPages - 1}
                                    onClick={() => setTocPage((p) => Math.min(totalTocPages - 1, p + 1))}
                                  >
                                    <ChevronRight size={12} />
                                  </button>
                                </div>
                              </div>
                            )}
                          </aside>
                          <div className="share-book-chapter-select-mobile">
                            <select
                              className="select"
                              value={chapterIdx}
                              onChange={(e) => setChapterIdx(Number(e.target.value))}
                            >
                              {allChapters.map((ch, idx) => (
                                <option key={`${idx}_${ch.title}`} value={idx}>
                                  {idx + 1}. {ch.group_name ? `[${ch.group_name}] ` : ''}{ch.title}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="share-book-article">
                            {currentChapter && (
                              <MarkdownLatexView content={currentChapter.content || ''} theme={theme} />
                            )}
                          </div>
                        </>
                      );
                    })() : (
                      <div className="share-empty-state">本书暂无可读章节</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : items.length === 0 && !loading ? (
          <div className="share-empty-state">
            <Globe size={34} color="var(--accent)" strokeWidth={1.6} />
            <div style={{ fontWeight: 600, fontSize: 15 }}>
              {mineOnly ? '您尚未发布任何共享项目' : '当前筛选条件下暂无已公开共享项目'}
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              可点击右上角「发布共享」，将 32MB 以内的书籍、文档或图像提交审核后公开共享。
            </div>
          </div>
        ) : (
          <div className="share-grid">
            {items.map((item) => (
              <article key={item.id} className="share-card" onClick={() => void openItemDetail(item.id)}>
                <div className={`share-card-visual kind-${item.kind}`}>
                  {item.kind === 'image' ? (
                    <img
                      src={api.getShareFileUrl(item.id)}
                      alt={item.title}
                      loading="lazy"
                    />
                  ) : item.kind === 'book' ? (
                    isCustomImageCover(item.cover) ? (
                      <BookCoverThumb cover={item.cover} title={item.title} className="share-book-cover" />
                    ) : (
                      <div className="share-doc-glyph">
                        <BookOpen size={26} color="var(--accent)" />
                      </div>
                    )
                  ) : (
                    <div className="share-doc-glyph">
                      <FileText size={26} color="var(--accent)" />
                    </div>
                  )}
                  <span className="share-kind-tag">
                    {item.kind === 'book' ? `${item.chapter_count} 章书籍` : item.kind === 'doc' ? '文档' : '图像'}
                  </span>
                </div>

                <div className="share-card-body">
                  <div className="share-card-top">
                    <h3 className="share-card-title">{item.title}</h3>
                    {renderStatusPill(item)}
                  </div>
                  {item.description && <p className="share-card-desc">{item.description}</p>}
                  {item.status === 'rejected' && item.review_note && (
                    <div className="share-card-reject">驳回：{item.review_note}</div>
                  )}
                  <div className="share-card-meta">
                    <span>{item.author_name} · {formatBytes(item.size_bytes)}</span>
                    <span>{item.downloads} 次下载</span>
                  </div>
                </div>

                <div className="share-card-footer" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="btn btn-sm"
                    onClick={() => setQrItem(item)}
                    title="生成浏览链接或二维码"
                  >
                    <Link2 size={13} /> 分享
                  </button>
                  <button
                    className="btn btn-sm"
                    disabled={downloadingId === item.id}
                    onClick={() => void handleDownload(item)}
                    title="下载到本地"
                  >
                    {downloadingId === item.id ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
                  </button>
                  <button
                    className="btn btn-sm btn-primary"
                    disabled={importingId === item.id}
                    onClick={() => void handleImportToKB(item)}
                    title="移入知识库"
                  >
                    {importingId === item.id ? <Loader2 size={13} className="spin" /> : <FolderInput size={13} />}
                    <span>移入知识库</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {publishOpen && (
        <SharePublishModal
          books={books}
          docs={docs}
          cloudUser={cloudUser}
          webCloudOnly={webCloudOnly}
          prefill={publishPrefill}
          onRequireAuth={onRequireAuth}
          onClose={() => setPublishOpen(false)}
          onPublished={() => {
            setMineOnly(true);
            void loadList();
          }}
        />
      )}

      {qrItem && (
        <ShareLinkModal item={qrItem} onClose={() => setQrItem(null)} />
      )}
    </div>
  );
};
