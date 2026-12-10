import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Check,
  CheckSquare,
  Cloud,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  History,
  LayoutGrid,
  List as ListIcon,
  Lock,
  MessageSquarePlus,
  MoreVertical,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Square,
  Trash2,
  Unlock,
  Upload,
  Wrench,
} from 'lucide-react';
import { api, downloadUrlAsFile, getDefaultServerUrl } from '../api';
import { formatCooldownRemaining, parseLockError } from '../services/localLock';
import { CloudStorageDoc, CloudStorageFile, CloudStorageOverview, CloudUser } from '../types';
import { taskStatus } from '../utils/taskStatus';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { useFilePreview } from './FilePreviewModal';
import { PasswordModal, PasswordModalMode } from './PasswordModal';

interface Props {
  user: CloudUser | null;
  onRequireAuth: () => void;
  onStorageChanged?: (u?: CloudUser) => void;
  onOpenKBDoc?: (docId: string) => void;
  onOpenMembership?: () => void;
  onSendToAssistant?: (prompt: string) => void;
  onSendFileToTool?: (toolId: 'doc_convert' | 'image_to_diagram', file: CloudStorageFile) => void;
}

type FileTypeFilter = 'all' | 'docs' | 'images' | 'media' | 'other';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function classifyFileKind(name: string): Exclude<FileTypeFilter, 'all'> {
  const ext = getFileExtension(name);
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'avif'].includes(ext)) return 'images';
  if (['mp3', 'wav', 'm4a', 'ogg', 'flac', 'mp4', 'webm', 'mov', 'mkv'].includes(ext)) return 'media';
  if (['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'csv', 'txt', 'md', 'rtf', 'json', 'yaml', 'yml'].includes(ext)) {
    return 'docs';
  }
  return 'other';
}

function renderFileGlyph(item: CloudStorageFile, size = 18) {
  if (item.is_dir) return <Folder size={size} color="var(--accent)" />;
  const ext = getFileExtension(item.name);
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp'].includes(ext)) {
    return <FileImage size={size} color="#0284c7" />;
  }
  if (['mp3', 'wav', 'm4a', 'ogg', 'flac'].includes(ext)) {
    return <FileAudio size={size} color="#4f46e5" />;
  }
  if (['mp4', 'webm', 'mov', 'mkv'].includes(ext)) {
    return <FileVideo size={size} color="#7c3aed" />;
  }
  if (['xls', 'xlsx', 'csv'].includes(ext)) {
    return <FileSpreadsheet size={size} color="#059669" />;
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return <FileArchive size={size} color="#475569" />;
  }
  if (['py', 'go', 'ts', 'tsx', 'js', 'json', 'yaml', 'yml', 'sql', 'sh', 'html', 'css'].includes(ext)) {
    return <FileCode2 size={size} color="#2563eb" />;
  }
  return <FileText size={size} color="var(--accent)" />;
}

export const ResourceVaultPane: React.FC<Props> = ({
  user,
  onRequireAuth,
  onStorageChanged,
  onOpenKBDoc,
  onOpenMembership,
  onSendToAssistant,
  onSendFileToTool,
}) => {
  const dialog = useDialog();
  const { openFilePreview } = useFilePreview();

  const [overview, setOverview] = useState<CloudStorageOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const [section, setSection] = useState<'files' | 'kb'>('files');
  const [fileScope, setFileScope] = useState<'uploads' | 'artifacts'>('uploads');
  const [currentDir, setCurrentDir] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<FileTypeFilter>('all');
  const [viewLayout, setViewLayout] = useState<'list' | 'grid'>('list');
  const [sortBy, setSortBy] = useState<'time' | 'name' | 'size'>('time');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [dragOver, setDragOver] = useState(false);

  // KB Directory editor state
  const [collapsedBookIds, setCollapsedBookIds] = useState<Record<string, boolean>>({});
  const [editingDoc, setEditingDoc] = useState<CloudStorageDoc | null>(null);
  const [editBookId, setEditBookId] = useState('');
  const [editGroup, setEditGroup] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editPath, setEditPath] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);

  // Context menu & Password lock state
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; item: CloudStorageFile | null } | null>(null);
  const [pwdModal, setPwdModal] = useState<{
    mode: PasswordModalMode;
    item: CloudStorageFile;
    hasExisting?: boolean;
    retryAction?: () => Promise<void> | void;
  } | null>(null);
  const ctxMenuRef = useRef<HTMLDivElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const loadStorage = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErr('');
    try {
      const ov = await api.getCloudStorage();
      setOverview(ov);
      onStorageChanged?.(ov.user);
    } catch (e: any) {
      setErr(e?.message || '加载资源仓失败');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (user) {
      void loadStorage();
    } else {
      setOverview(null);
    }
  }, [user?.id, loadStorage]);

  useEffect(() => {
    setSelectedKeys(new Set());
  }, [fileScope, currentDir, section]);

  useEffect(() => {
    if (!ctxMenu) return;
    const closeOnMouse = (ev: MouseEvent) => {
      if (ctxMenuRef.current?.contains(ev.target as Node)) return;
      setCtxMenu(null);
    };
    const closeOnKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setCtxMenu(null);
    };
    window.addEventListener('mousedown', closeOnMouse);
    window.addEventListener('keydown', closeOnKey);
    return () => {
      window.removeEventListener('mousedown', closeOnMouse);
      window.removeEventListener('keydown', closeOnKey);
    };
  }, [ctxMenu]);

  const applyOverview = (ov?: CloudStorageOverview) => {
    if (!ov) return;
    setOverview(ov);
    onStorageChanged?.(ov.user);
  };

  const handleVaultLockError = (
    errObj: unknown,
    fallbackItem: CloudStorageFile | null,
    retryAction?: () => Promise<void> | void,
  ): boolean => {
    const lock = parseLockError(errObj, 'cloud');
    if (!lock) return false;
    const targetPath = lock.rel_path || lock.target_id || fallbackItem?.rel_path || currentDir || '';
    const targetScope = (lock.scope === 'artifacts' ? 'artifacts' : lock.scope === 'uploads' ? 'uploads' : fallbackItem?.scope || fileScope) as 'uploads' | 'artifacts';
    const synthetic: CloudStorageFile = fallbackItem || {
      scope: targetScope,
      name: lock.title || targetPath.split('/').pop() || targetScope,
      rel_path: targetPath,
      dir: currentDir || '',
      is_dir: !targetPath,
      size_bytes: 0,
      modified_at: '',
      has_password: true,
      locked: true,
    };
    setPwdModal({ mode: 'unlock', item: synthetic, retryAction });
    return true;
  };

  const launchPreviewDirect = (item: CloudStorageFile) => {
    openFilePreview({
      filename: item.name,
      scope: item.scope,
      relPath: item.rel_path,
      url: api.getCloudStorageDownloadUrl(item.scope, item.rel_path, false),
      sizeBytes: item.size_bytes,
    });
  };

  const openPreviewItem = (item: CloudStorageFile) => {
    if (item.locked) {
      setPwdModal({
        mode: 'unlock',
        item,
        retryAction: () => {
          if (item.is_dir) setCurrentDir(item.rel_path);
          else launchPreviewDirect(item);
        },
      });
      return;
    }
    if (item.is_dir) {
      setCurrentDir(item.rel_path);
      return;
    }
    launchPreviewDirect(item);
  };

  const handleDownloadItem = async (item: CloudStorageFile) => {
    const runDl = async () => {
      const r = await downloadUrlAsFile(api.getCloudStorageDownloadUrl(item.scope, item.rel_path, true), item.name);
      dialog.toast(r.savedPath ? `已保存：${r.savedPath}` : `已下载：${r.filename}`, 'success');
    };
    try {
      await runDl();
    } catch (er: any) {
      if (!handleVaultLockError(er, item, runDl)) {
        dialog.toast(er?.message || '下载失败', 'error');
      }
    }
  };

  const handleRelockItem = async (item: CloudStorageFile) => {
    try {
      const res = await api.securityRelock({ target_type: 'vault', scope: item.scope, path: item.rel_path });
      applyOverview(res.storage);
      dialog.toast(`已立即锁定「${item.name}」`, 'info');
    } catch (er: any) {
      dialog.toast(er?.message || '锁定失败', 'error');
    }
  };

  const handleUploadFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    const taskId = taskStatus.start({
      title: '上传文件至资源仓',
      detail: `0/${list.length}`,
      current: 0,
      total: list.length,
    });
    let uploadedOk = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      taskStatus.update(taskId, {
        current: i,
        total: list.length,
        detail: `正在上传 ${f.name} (${i + 1}/${list.length})`,
      });
      try {
        const ov = await api.uploadCloudStorageFile(f, fileScope, currentDir);
        applyOverview(ov);
        uploadedOk += 1;
        taskStatus.update(taskId, { current: i + 1, total: list.length });
        dialog.toast(`已上传 ${f.name}`, 'success');
      } catch (e: any) {
        if (handleVaultLockError(e, null, () => handleUploadFiles(list.slice(i)))) {
          taskStatus.fail(taskId, '当前目录已锁定，请先解锁后再上传');
          break;
        }
        dialog.toast(`上传 ${f.name} 失败：${e?.message || '超出配额或网络异常'}`, 'error');
      }
    }
    if (uploadedOk > 0) {
      taskStatus.finish(taskId, `资源仓已上传 ${uploadedOk}/${list.length} 个文件`);
    } else {
      taskStatus.fail(taskId, '资源仓文件上传失败');
    }
    if (uploadInputRef.current) uploadInputRef.current.value = '';
  };

  const handleCreateDir = async () => {
    const name = await dialog.prompt({
      title: `在 /${fileScope}${currentDir ? '/' + currentDir : ''} 新建文件夹`,
      message: '请输入新文件夹名称：',
      placeholder: '例如：参考论文',
    });
    if (!name || !name.trim()) return;
    const target = currentDir ? `${currentDir}/${name.trim()}` : name.trim();
    try {
      const ov = await api.createCloudStorageDir(fileScope, target);
      applyOverview(ov);
      dialog.toast('文件夹已创建', 'success');
    } catch (e: any) {
      if (!handleVaultLockError(e, null, async () => {
        const ov2 = await api.createCloudStorageDir(fileScope, target);
        applyOverview(ov2);
        dialog.toast('文件夹已创建', 'success');
      })) {
        dialog.toast(e?.message || '创建文件夹失败', 'error');
      }
    }
  };

  const handleMoveOrRename = async (item: CloudStorageFile) => {
    const next = await dialog.prompt({
      title: item.is_dir ? '重命名或移动文件夹' : '重命名或移动文件',
      message: `当前路径：${item.scope}/${item.rel_path}\n可输入新文件名或跨目录路径：`,
      defaultValue: item.rel_path,
    });
    if (!next || !next.trim() || next.trim() === item.rel_path) return;
    const runMove = async () => {
      const ov = await api.moveCloudStorageFile(item.scope, item.rel_path, next.trim(), item.scope);
      applyOverview(ov);
      dialog.toast('路径已更新', 'success');
    };
    try {
      await runMove();
    } catch (e: any) {
      if (!handleVaultLockError(e, item, runMove)) {
        dialog.toast(e?.message || '重命名或移动失败', 'error');
      }
    }
  };

  const handleDeleteFile = async (item: CloudStorageFile) => {
    const ok = await dialog.confirm({
      title: item.is_dir ? '删除文件夹' : '删除资源文件',
      message: item.is_dir
        ? `确认删除文件夹「${item.scope}/${item.rel_path}」及其全部内容？`
        : `确认删除「${item.name}」(${formatBytes(item.size_bytes)})？`,
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    const runDel = async () => {
      const ov = await api.deleteCloudStorageFile(item.scope, item.rel_path);
      applyOverview(ov);
      dialog.toast('已删除并释放云端空间', 'success');
    };
    try {
      await runDel();
    } catch (e: any) {
      if (!handleVaultLockError(e, item, runDel)) {
        dialog.toast(e?.message || '删除失败', 'error');
      }
    }
  };

  const handleBatchDeleteSelected = async () => {
    const keys = Array.from(selectedKeys);
    if (keys.length === 0) return;
    const targets = scopeFiles.filter((f) => keys.includes(`${f.scope}:${f.rel_path}`));
    if (targets.length === 0) return;
    const ok = await dialog.confirm({
      title: `批量删除 ${targets.length} 项资源`,
      message: `确认永久删除所选的 ${targets.length} 项文件或目录？`,
      confirmText: '全部删除',
      danger: true,
    });
    if (!ok) return;
    let lastOv: CloudStorageOverview | null = null;
    for (const item of targets) {
      try {
        lastOv = await api.deleteCloudStorageFile(item.scope, item.rel_path);
      } catch {
        // continue deleting rest
      }
    }
    if (lastOv) applyOverview(lastOv);
    setSelectedKeys(new Set());
    dialog.toast('已清理所选资源', 'success');
  };

  const handleClearScope = async (scope: 'uploads' | 'artifacts') => {
    const label = scope === 'uploads' ? '上传资源 (uploads)' : '导出与绘图产物 (artifacts)';
    const ok = await dialog.confirm({
      title: `一键清空${scope === 'uploads' ? '上传目录' : '产物目录'}`,
      message: `确认清空云端「${label}」中的全部文件与子文件夹？此操作不可撤销。`,
      confirmText: '确认清空',
      danger: true,
    });
    if (!ok) return;
    const runClear = async () => {
      const res = await api.clearCloudStorageScope(scope);
      setCurrentDir('');
      applyOverview(res.storage);
      dialog.toast(`已清空 ${label}（释放 ${formatBytes(res.freed_bytes)}）`, 'success');
    };
    try {
      await runClear();
    } catch (e: any) {
      if (!handleVaultLockError(e, null, runClear)) {
        dialog.toast(e?.message || '清空失败', 'error');
      }
    }
  };

  const handlePruneVersions = async (docId = '', title = '') => {
    const ok = await dialog.confirm({
      title: '清理历史快照',
      message: docId
        ? `确认清理《${title}》的历史版本快照以释放空间？`
        : '确认清理云端所有知识库文档的历史快照以释放空间？（当前正文完整保留）',
      confirmText: '确认清理',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await api.pruneCloudVersions(docId);
      applyOverview(res.storage);
      dialog.toast(`已清理 ${res.removed_count} 份快照，释放 ${formatBytes(res.freed_bytes)}`, 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '清理失败', 'error');
    }
  };

  const startEditDoc = (d: CloudStorageDoc) => {
    setEditingDoc(d);
    setEditBookId(d.book_id || '');
    setEditGroup(d.group_name || '');
    setEditTitle(d.title);
    setEditPath(d.path);
  };

  const saveEditedDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    setSavingDoc(true);
    try {
      const full = await api.getCloudDoc(editingDoc.id);
      await api.updateCloudDoc(editingDoc.id, {
        book_id: editBookId,
        group_name: editBookId ? editGroup.trim() : '',
        title: editTitle.trim() || full.title,
        path: editPath.trim() || full.path,
        content: full.content,
        tags: full.tags,
      });
      setEditingDoc(null);
      dialog.toast('文档归属与路径已更新', 'success');
      await loadStorage();
    } catch (e: any) {
      dialog.toast(e?.message || '更新失败', 'error');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleDeleteDoc = async (d: CloudStorageDoc) => {
    const ok = await dialog.confirm({
      title: '删除云端文档',
      message: `确认删除《${d.title}》(${formatBytes(d.size_bytes + d.versions_bytes)})？`,
      confirmText: '删除',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteCloudDoc(d.id);
      dialog.toast('已删除文档', 'success');
      await loadStorage();
    } catch (e: any) {
      dialog.toast(e?.message || '删除失败', 'error');
    }
  };

  const copyFileLink = async (item: CloudStorageFile) => {
    const rawUrl = item.download_url
      ? `${getDefaultServerUrl()}${item.download_url}`
      : api.getCloudStorageDownloadUrl(item.scope, item.rel_path, false);
    try {
      await navigator.clipboard.writeText(rawUrl);
      dialog.toast('已复制云端资源链接', 'success');
    } catch {
      dialog.toast('复制失败', 'error');
    }
  };

  const openFileMenuAt = (e: React.MouseEvent, item: CloudStorageFile | null) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, Math.max(8, window.innerWidth - 236));
    const y = Math.min(e.clientY, Math.max(8, window.innerHeight - 310));
    setCtxMenu({ x, y, item });
  };

  const effectiveUser = overview?.user || user;
  const bd = overview?.breakdown;
  const usedBytes = bd ? bd.total_bytes : effectiveUser?.used_bytes || 0;
  const quotaBytes = bd ? bd.quota_bytes : effectiveUser?.quota_bytes || 64 * 1024 * 1024;
  const quotaPct = effectiveUser ? Math.min(100, Math.round((usedBytes / Math.max(1, quotaBytes)) * 100)) : 0;
  const currentTier = effectiveUser?.membership?.current_tier;
  const formatMB = (b: number) => (b / (1024 * 1024)).toFixed(2);

  const scopeFiles = useMemo(() => {
    const all = overview?.files || [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = all.filter((f) => {
      if (f.scope !== fileScope) return false;
      if (!q && (f.dir || '') !== currentDir) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.rel_path.toLowerCase().includes(q)) return false;
      if (typeFilter !== 'all' && !f.is_dir && classifyFileKind(f.name) !== typeFilter) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'zh-CN');
      if (sortBy === 'size') return b.size_bytes - a.size_bytes;
      return new Date(b.modified_at).getTime() - new Date(a.modified_at).getTime();
    });
  }, [overview?.files, fileScope, currentDir, searchQuery, typeFilter, sortBy]);

  const filteredDocs = useMemo(() => {
    const list = overview?.docs || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.path.toLowerCase().includes(q) ||
        (d.group_name || '').toLowerCase().includes(q),
    );
  }, [overview?.docs, searchQuery]);

  if (!user) {
    return (
      <div className="vault-unauth-state">
        <div className="vault-unauth-card">
          <HardDrive size={36} color="var(--accent)" strokeWidth={1.6} />
          <h2 style={{ margin: '8px 0 4px', fontSize: 18 }}>个人云端资源仓</h2>
          <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            集中管理 PDF、文档资料、实验数据、音视频、图表产物与知识库存储空间，支持右键程序内直接预览与一键传入 AI 对话及工作台。
          </p>
          <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
            <ShieldCheck size={15} /> 通过 Holos 登录启用资源仓
          </button>
        </div>
      </div>
    );
  }

  const breadcrumbs = currentDir ? currentDir.split('/').filter(Boolean) : [];
  const hasScopeFiles = (overview?.files || []).some((f) => f.scope === fileScope);

  return (
    <div className="resource-vault-pane">
      {/* Top Storage & Account Quota Header */}
      <div className="vault-header-card">
        <div className="vault-header-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {effectiveUser?.avatar_url ? (
              <img
                src={effectiveUser.avatar_url}
                alt=""
                style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border)' }}
              />
            ) : (
              <div className="vault-avatar-fallback">
                {(effectiveUser?.display_name || effectiveUser?.username || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 15 }}>{effectiveUser?.display_name || effectiveUser?.username}</strong>
                {currentTier && <span className="tier-pill">{currentTier.full_name}</span>}
                <span className="badge mono" style={{ fontSize: 10.5 }}>ID: {effectiveUser?.id}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                已用 {formatMB(usedBytes)} MB / {formatMB(quotaBytes)} MB ({quotaPct}%)
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {onOpenMembership && (
              <button type="button" className="btn btn-sm" onClick={onOpenMembership}>
                会员扩容
              </button>
            )}
            {bd && bd.version_count > 0 && (
              <button type="button" className="btn btn-sm" onClick={() => void handlePruneVersions()}>
                <History size={13} /> 清理快照 ({formatBytes(bd.versions_bytes)})
              </button>
            )}
            <button type="button" className="btn btn-sm" disabled={loading} onClick={() => void loadStorage()}>
              <RefreshCw size={13} className={loading ? 'spin' : ''} /> 刷新
            </button>
          </div>
        </div>

        <div className="quota-bar-track" style={{ marginTop: 10 }}>
          {bd ? (
            <>
              <div className="quota-seg docs" style={{ width: `${(bd.docs_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`知识库正文: ${formatBytes(bd.docs_bytes)}`} />
              <div className="quota-seg versions" style={{ width: `${(bd.versions_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`历史快照: ${formatBytes(bd.versions_bytes)}`} />
              <div className="quota-seg uploads" style={{ width: `${(bd.uploads_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`上传资源: ${formatBytes(bd.uploads_bytes)}`} />
              <div className="quota-seg artifacts" style={{ width: `${(bd.artifacts_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`导出产物: ${formatBytes(bd.artifacts_bytes)}`} />
              <div className="quota-seg books" style={{ width: `${(bd.books_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`书籍信息: ${formatBytes(bd.books_bytes)}`} />
            </>
          ) : (
            <div style={{ width: `${quotaPct}%`, height: '100%', background: 'var(--accent)' }} />
          )}
        </div>

        {bd && (
          <div className="quota-breakdown-grid" style={{ marginTop: 8 }}>
            <span className="quota-pill"><i className="dot uploads" />uploads {bd.upload_count} 项 ({formatBytes(bd.uploads_bytes)})</span>
            <span className="quota-pill"><i className="dot artifacts" />artifacts {bd.artifact_count} 项 ({formatBytes(bd.artifacts_bytes)})</span>
            <span className="quota-pill"><i className="dot docs" />知识库 {bd.doc_count} 篇 ({formatBytes(bd.docs_bytes)})</span>
            <span className="quota-pill"><i className="dot versions" />历史快照 {bd.version_count} 份 ({formatBytes(bd.versions_bytes)})</span>
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="vault-toolbar">
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${section === 'files' && fileScope === 'uploads' ? 'btn-primary' : ''}`}
            onClick={() => {
              setSection('files');
              setFileScope('uploads');
              setCurrentDir('');
            }}
          >
            <Folder size={13} /> 上传文件 (uploads)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${section === 'files' && fileScope === 'artifacts' ? 'btn-primary' : ''}`}
            onClick={() => {
              setSection('files');
              setFileScope('artifacts');
              setCurrentDir('');
            }}
          >
            <Archive size={13} /> 生成产物 (artifacts)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${section === 'kb' ? 'btn-primary' : ''}`}
            onClick={() => setSection('kb')}
          >
            <BookOpen size={13} /> 知识库目录 ({overview?.docs.length ?? 0})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
          <div style={{ position: 'relative', minWidth: 160, maxWidth: 240, flex: '1 1 160px' }}>
            <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
            <input
              className="input"
              style={{ paddingLeft: 28, fontSize: 12.5 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={section === 'files' ? '搜索文件名或路径...' : '搜索书名、标题或路径...'}
            />
          </div>

          {section === 'files' && (
            <>
              <CustomSelect
                className="select"
                style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}
                sheetTitle="筛选文件类型"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as FileTypeFilter)}
              >
                <option value="all">全部类型</option>
                <option value="docs">PDF / 文档 / 代码</option>
                <option value="images">图片图表</option>
                <option value="media">音频 / 视频</option>
                <option value="other">其他文件</option>
              </CustomSelect>
              <CustomSelect
                className="select"
                style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}
                sheetTitle="排序方式"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'time' | 'name' | 'size')}
              >
                <option value="time">最新修改</option>
                <option value="name">名称排序</option>
                <option value="size">文件大小</option>
              </CustomSelect>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setViewLayout((v) => (v === 'list' ? 'grid' : 'list'))}
                title={viewLayout === 'list' ? '切换图标网格' : '切换详细列表'}
              >
                {viewLayout === 'list' ? <LayoutGrid size={13} /> : <ListIcon size={13} />}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void handleCreateDir()}>
                <FolderPlus size={13} /> 新建文件夹
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => uploadInputRef.current?.click()}>
                <Upload size={13} /> 上传文件
              </button>
              {selectedKeys.size > 0 && (
                <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleBatchDeleteSelected()}>
                  <Trash2 size={13} /> 删除已选 ({selectedKeys.size})
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={!hasScopeFiles}
                onClick={() => void handleClearScope(fileScope)}
              >
                <Trash2 size={13} /> 清空目录
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => void handleUploadFiles(e.target.files)}
              />
            </>
          )}
        </div>
      </div>

      {err && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}

      {/* Section 1: Cloud File Vault */}
      {section === 'files' && (
        <div
          className={`vault-drop-surface ${dragOver ? 'is-drag-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer?.files?.length) {
              void handleUploadFiles(e.dataTransfer.files);
            }
          }}
          onContextMenu={(e) => openFileMenuAt(e, null)}
        >
          {/* Breadcrumbs */}
          <div className="storage-breadcrumb" style={{ marginBottom: 8 }}>
            {currentDir && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const parts = currentDir.split('/').filter(Boolean);
                  parts.pop();
                  setCurrentDir(parts.join('/'));
                }}
              >
                <ArrowLeft size={12} /> 上级
              </button>
            )}
            <button type="button" className="crumb-btn mono" onClick={() => setCurrentDir('')}>
              /{fileScope}
            </button>
            {breadcrumbs.map((seg, idx) => {
              const target = breadcrumbs.slice(0, idx + 1).join('/');
              return (
                <React.Fragment key={target}>
                  <span>/</span>
                  <button type="button" className="crumb-btn mono" onClick={() => setCurrentDir(target)}>
                    {seg}
                  </button>
                </React.Fragment>
              );
            })}
            <span style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-faint)' }}>
              {scopeFiles.length} 项 · 支持右键菜单及拖拽文件上传
            </span>
          </div>

          {scopeFiles.length === 0 ? (
            <div className="vault-empty-drop" onClick={() => uploadInputRef.current?.click()}>
              <Upload size={26} color="var(--accent)" strokeWidth={1.6} />
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>暂无资源文件</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>拖拽任意非 Markdown 资料（PDF、Word、Excel、音视频、图片）到此处或点击上传</div>
            </div>
          ) : viewLayout === 'grid' ? (
            <div className="vault-grid">
              {scopeFiles.map((item) => {
                const key = `${item.scope}:${item.rel_path}`;
                const checked = selectedKeys.has(key);
                const ext = getFileExtension(item.name).toUpperCase();
                const isImage = !item.is_dir && classifyFileKind(item.name) === 'images';
                return (
                  <div
                    key={key}
                    className={`vault-grid-card ${checked ? 'is-selected' : ''}`}
                    onClick={() => openPreviewItem(item)}
                    onContextMenu={(e) => openFileMenuAt(e, item)}
                  >
                    <div className="vault-grid-top">
                      <button
                        type="button"
                        className="btn btn-icon"
                        style={{ width: 24, height: 24 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedKeys((prev) => {
                            const next = new Set(prev);
                            if (next.has(key)) next.delete(key);
                            else next.add(key);
                            return next;
                          });
                        }}
                      >
                        {checked ? <CheckSquare size={14} color="var(--accent)" /> : <Square size={14} />}
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon"
                        style={{ width: 24, height: 24 }}
                        onClick={(e) => openFileMenuAt(e, item)}
                        title="更多操作"
                      >
                        <MoreVertical size={14} />
                      </button>
                    </div>
                    <div className="vault-grid-thumb" style={{ position: 'relative' }}>
                      {isImage && !item.locked ? (
                        <img src={api.getCloudStorageDownloadUrl(item.scope, item.rel_path, false)} alt={item.name} />
                      ) : (
                        renderFileGlyph(item, 32)
                      )}
                      {item.has_password && (
                        <span
                          className={`logos-lock-pill ${item.locked ? 'is-locked' : 'is-unlocked'}`}
                          title={item.locked ? '已设密码锁定' : formatCooldownRemaining(item.unlocked_until) || '1小时内免密'}
                          style={{ position: 'absolute', bottom: 4, right: 4 }}
                        >
                          {item.locked ? <Lock size={10} /> : <Unlock size={10} />}
                        </span>
                      )}
                    </div>
                    <div className="vault-grid-name" title={item.name}>{item.name}</div>
                    <div className="vault-grid-meta mono">
                      {item.is_dir ? '文件夹' : `${ext || 'FILE'} · ${formatBytes(item.size_bytes)}`}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="vault-list-scroll">
              {scopeFiles.map((item) => {
                const key = `${item.scope}:${item.rel_path}`;
                const checked = selectedKeys.has(key);
                return (
                  <div
                    key={key}
                    className={`storage-item-row ${checked ? 'is-selected' : ''}`}
                    onContextMenu={(e) => openFileMenuAt(e, item)}
                  >
                    <button
                      type="button"
                      className="btn btn-icon"
                      style={{ width: 26, height: 26, flexShrink: 0 }}
                      onClick={() =>
                        setSelectedKeys((prev) => {
                          const next = new Set(prev);
                          if (next.has(key)) next.delete(key);
                          else next.add(key);
                          return next;
                        })
                      }
                    >
                      {checked ? <CheckSquare size={14} color="var(--accent)" /> : <Square size={14} />}
                    </button>
                    <div
                      style={{ minWidth: 0, flex: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}
                      onClick={() => openPreviewItem(item)}
                    >
                      {renderFileGlyph(item, 18)}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="storage-item-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                          {item.has_password && (
                            <span
                              className={`logos-lock-pill ${item.locked ? 'is-locked' : 'is-unlocked'}`}
                              title={item.locked ? '已设密码锁定' : formatCooldownRemaining(item.unlocked_until) || '1小时内免密'}
                            >
                              {item.locked ? <Lock size={10} /> : <Unlock size={10} />}
                              {item.locked ? '已锁定' : '已解锁'}
                            </span>
                          )}
                        </div>
                        <div className="storage-item-meta mono">
                          {item.is_dir ? '文件夹' : formatBytes(item.size_bytes)} · {item.rel_path} · {new Date(item.modified_at).toLocaleString()}
                        </div>
                      </div>
                    </div>
                    <div className="storage-row-actions">
                      {!item.is_dir && (
                        <>
                          <button type="button" className="btn btn-sm" title="程序内预览" onClick={() => openPreviewItem(item)}>
                            <Eye size={13} /> 预览
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="下载"
                            onClick={() => void handleDownloadItem(item)}
                          >
                            <Download size={13} />
                          </button>
                        </>
                      )}
                      <button type="button" className="btn btn-sm" title="更多操作" onClick={(e) => openFileMenuAt(e, item)}>
                        <MoreVertical size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Section 2: Cloud Knowledge Base Directory Manager */}
      {section === 'kb' && (
        <div className="vault-drop-surface">
          {editingDoc && (
            <form onSubmit={saveEditedDoc} className="storage-edit-drawer" style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 12.5 }}>编辑云端文档归属与路径</strong>
                <button type="button" className="btn btn-sm" onClick={() => setEditingDoc(null)}>取消</button>
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="storage-label">所属书籍</label>
                  <CustomSelect
                    className="select"
                    sheetTitle="选择所属书籍"
                    value={editBookId}
                    onChange={(e) => {
                      setEditBookId(e.target.value);
                      if (!e.target.value) setEditGroup('');
                    }}
                  >
                    <option value="">无所属书籍</option>
                    {(overview?.books || []).map((b) => (
                      <option key={b.id} value={b.id}>{b.title}</option>
                    ))}
                  </CustomSelect>
                </div>
                <div>
                  <label className="storage-label">分组目录</label>
                  <input className="input" value={editGroup} disabled={!editBookId} onChange={(e) => setEditGroup(e.target.value)} />
                </div>
                <div>
                  <label className="storage-label">文档标题</label>
                  <input className="input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
                </div>
                <div>
                  <label className="storage-label">逻辑路径</label>
                  <input className="input mono" value={editPath} onChange={(e) => setEditPath(e.target.value)} required />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                <button type="submit" className="btn btn-sm btn-primary" disabled={savingDoc}>
                  {savingDoc ? '保存中...' : '保存变更'}
                </button>
              </div>
            </form>
          )}

          <div className="vault-list-scroll">
            {(overview?.books || []).map((b) => {
              const bDocs = filteredDocs.filter((d) => d.book_id === b.id);
              if (searchQuery.trim() && bDocs.length === 0 && !b.title.toLowerCase().includes(searchQuery.trim().toLowerCase())) {
                return null;
              }
              const isCollapsed = !!collapsedBookIds[b.id] && !searchQuery.trim();
              return (
                <div key={b.id} className="storage-book-section">
                  <div className="storage-book-head">
                    <button
                      type="button"
                      className="storage-book-toggle"
                      onClick={() => setCollapsedBookIds((p) => ({ ...p, [b.id]: !p[b.id] }))}
                    >
                      <span className="storage-caret">{isCollapsed ? '▸' : '▾'}</span>
                      <BookOpen size={14} color="var(--accent)" />
                      <strong>{b.title}</strong>
                      {b.has_password && (
                        <span className="logos-lock-pill is-locked" title="已设密码保护">
                          <Lock size={10} />
                        </span>
                      )}
                      <span className="badge mono" style={{ fontSize: 10.5 }}>{b.doc_count} 篇 · {formatBytes(b.total_bytes)}</span>
                    </button>
                  </div>
                  {!isCollapsed &&
                    bDocs.map((d) => (
                      <div key={d.id} className="storage-item-row">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="storage-item-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <FileText size={13} /> {d.title}
                            {(d.has_password || d.book_has_password) && (
                              <span className="logos-lock-pill is-locked" title="已设密码保护">
                                <Lock size={10} />
                              </span>
                            )}
                          </div>
                          <div className="storage-item-meta mono">
                            {d.path} · 正文 {formatBytes(d.size_bytes)}
                            {d.version_count > 0 ? ` · 快照 ${d.version_count} (${formatBytes(d.versions_bytes)})` : ''}
                          </div>
                        </div>
                        <div className="storage-row-actions">
                          {onOpenKBDoc && (
                            <button type="button" className="btn btn-sm" onClick={() => onOpenKBDoc(d.id)}>
                              <ExternalLink size={12} /> 打开
                            </button>
                          )}
                          <button type="button" className="btn btn-sm" onClick={() => startEditDoc(d)}>
                            <Edit3 size={12} />
                          </button>
                          {d.version_count > 0 && (
                            <button type="button" className="btn btn-sm" onClick={() => void handlePruneVersions(d.id, d.title)}>
                              <History size={12} />
                            </button>
                          )}
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleDeleteDoc(d)}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              );
            })}

            {filteredDocs.some((d) => !d.book_id) && (
              <div className="storage-book-section">
                <div className="storage-book-head"><strong>独立文档</strong></div>
                {filteredDocs
                  .filter((d) => !d.book_id)
                  .map((d) => (
                    <div key={d.id} className="storage-item-row">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="storage-item-title"><FileText size={13} /> {d.title}</div>
                        <div className="storage-item-meta mono">{d.path} · {formatBytes(d.size_bytes + d.versions_bytes)}</div>
                      </div>
                      <div className="storage-row-actions">
                        {onOpenKBDoc && (
                          <button type="button" className="btn btn-sm" onClick={() => onOpenKBDoc(d.id)}>
                            <ExternalLink size={12} /> 打开
                          </button>
                        )}
                        <button type="button" className="btn btn-sm" onClick={() => startEditDoc(d)}><Edit3 size={12} /></button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleDeleteDoc(d)}><Trash2 size={12} /></button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {ctxMenu && (
        <div
          ref={ctxMenuRef}
          className="doc-ctx-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y, zIndex: 1300 }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {ctxMenu.item ? (
            <>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  const target = ctxMenu.item!;
                  setCtxMenu(null);
                  openPreviewItem(target);
                }}
              >
                <span className="doc-ctx-item-left">
                  {ctxMenu.item.is_dir ? <FolderOpen size={13} /> : <Eye size={13} />}
                  {ctxMenu.item.is_dir ? '打开文件夹' : '程序内预览'}
                </span>
              </button>
              {!ctxMenu.item.is_dir && (
                <>
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      const target = ctxMenu.item!;
                      setCtxMenu(null);
                      void handleDownloadItem(target);
                    }}
                  >
                    <span className="doc-ctx-item-left"><Download size={13} /> 下载到本地</span>
                  </button>
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      const target = ctxMenu.item!;
                      setCtxMenu(null);
                      void copyFileLink(target);
                    }}
                  >
                    <span className="doc-ctx-item-left"><Copy size={13} /> 复制访问链接</span>
                  </button>
                  {onSendToAssistant && (
                    <button
                      type="button"
                      className="doc-ctx-item"
                      onClick={() => {
                        const target = ctxMenu.item!;
                        setCtxMenu(null);
                        onSendToAssistant(`请阅读并帮我分析处理资源仓中的文件：\`${target.scope}/${target.rel_path}\`（文件名：${target.name}）`);
                      }}
                    >
                      <span className="doc-ctx-item-left"><MessageSquarePlus size={13} /> 交给 Logos 助手处理</span>
                    </button>
                  )}
                  {onSendFileToTool && (
                    <button
                      type="button"
                      className="doc-ctx-item"
                      onClick={() => {
                        const target = ctxMenu.item!;
                        setCtxMenu(null);
                        const kind = classifyFileKind(target.name) === 'images' ? 'image_to_diagram' : 'doc_convert';
                        onSendFileToTool(kind, target);
                      }}
                    >
                      <span className="doc-ctx-item-left">
                        <Wrench size={13} />
                        {classifyFileKind(ctxMenu.item.name) === 'images' ? '送入图形识别重绘' : '送入文档转换解析'}
                      </span>
                    </button>
                  )}
                </>
              )}
              <div className="doc-ctx-sep" />
              {ctxMenu.item.locked && (
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    const target = ctxMenu.item!;
                    setCtxMenu(null);
                    setPwdModal({ mode: 'unlock', item: target });
                  }}
                >
                  <span className="doc-ctx-item-left"><Unlock size={13} /> 输入密码解锁</span>
                </button>
              )}
              {ctxMenu.item.has_password && !ctxMenu.item.locked && (
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    const target = ctxMenu.item!;
                    setCtxMenu(null);
                    void handleRelockItem(target);
                  }}
                >
                  <span className="doc-ctx-item-left"><Lock size={13} /> 立即锁定</span>
                </button>
              )}
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  const target = ctxMenu.item!;
                  setCtxMenu(null);
                  setPwdModal({ mode: 'set', item: target, hasExisting: !!target.own_has_password });
                }}
              >
                <span className="doc-ctx-item-left">
                  <Lock size={13} />
                  {ctxMenu.item.own_has_password ? '修改访问密码' : '设置访问密码'}
                </span>
              </button>
              {ctxMenu.item.own_has_password && (
                <button
                  type="button"
                  className="doc-ctx-item"
                  onClick={() => {
                    const target = ctxMenu.item!;
                    setCtxMenu(null);
                    setPwdModal({ mode: 'remove', item: target });
                  }}
                >
                  <span className="doc-ctx-item-left"><ShieldOff size={13} /> 移除访问密码</span>
                </button>
              )}
              <div className="doc-ctx-sep" />
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  const target = ctxMenu.item!;
                  setCtxMenu(null);
                  void handleMoveOrRename(target);
                }}
              >
                <span className="doc-ctx-item-left"><Edit3 size={13} /> 重命名 / 移动</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item danger"
                onClick={() => {
                  const target = ctxMenu.item!;
                  setCtxMenu(null);
                  void handleDeleteFile(target);
                }}
              >
                <span className="doc-ctx-item-left"><Trash2 size={13} /> 删除</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  setCtxMenu(null);
                  uploadInputRef.current?.click();
                }}
              >
                <span className="doc-ctx-item-left"><Upload size={13} /> 上传文件到当前目录</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  setCtxMenu(null);
                  void handleCreateDir();
                }}
              >
                <span className="doc-ctx-item-left"><FolderPlus size={13} /> 新建文件夹</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  setCtxMenu(null);
                  void loadStorage();
                }}
              >
                <span className="doc-ctx-item-left"><RefreshCw size={13} /> 刷新列表</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  setCtxMenu(null);
                  setViewLayout((v) => (v === 'list' ? 'grid' : 'list'));
                }}
              >
                <span className="doc-ctx-item-left">
                  {viewLayout === 'list' ? <LayoutGrid size={13} /> : <ListIcon size={13} />}
                  切换为{viewLayout === 'list' ? '图标网格' : '列表'}视图
                </span>
              </button>
            </>
          )}
        </div>
      )}

      <PasswordModal
        open={!!pwdModal}
        mode={pwdModal?.mode || 'unlock'}
        targetType="vault"
        scope={pwdModal?.item.scope || fileScope}
        relPath={pwdModal?.item.rel_path || ''}
        title={pwdModal?.item.name || ''}
        storage="cloud"
        hasExistingPassword={pwdModal?.hasExisting}
        onClose={() => setPwdModal(null)}
        onSuccess={async (res) => {
          applyOverview(res.storageOverview);
          const msg =
            res.mode === 'unlock'
              ? '资源已解锁（1 小时内免密）'
              : res.mode === 'remove'
              ? '已移除密码保护'
              : '已设置密码并立即锁定';
          dialog.toast(msg, 'success');
          const retry = pwdModal?.retryAction;
          setPwdModal(null);
          if (retry) {
            await retry();
          }
        }}
      />
    </div>
  );
};
