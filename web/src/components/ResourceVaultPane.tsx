import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatChinaDateTime } from '../utils/chinaTime';
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Check,
  CheckSquare,
  ChevronDown,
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
  FolderInput,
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
  X,
} from 'lucide-react';
import { api, downloadUrlAsFile, getDefaultServerUrl, isMobileViewportOrDevice } from '../api';
import { formatCooldownRemaining, parseLockError } from '../services/localLock';
import { CloudStorageDoc, CloudStorageFile, CloudStorageOverview, CloudUser } from '../types';
import { taskStatus } from '../utils/taskStatus';
import { claimContextMenu, registerContextMenu } from '../utils/contextMenuBus';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { useFilePreview } from './FilePreviewModal';
import { PasswordModal, PasswordModalMode } from './PasswordModal';
import { useI18n } from '../i18n';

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
  const { tx, lang } = useI18n();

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
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? (window.innerWidth <= 768 || isMobileViewportOrDevice()) : false,
  );
  const [topCollapsed, setTopCollapsed] = useState(false);

  // Move folder picker modal state
  const [moveModal, setMoveModal] = useState<{
    items: CloudStorageFile[];
    destScope: 'uploads' | 'artifacts';
    destDir: string;
    moving: boolean;
  } | null>(null);

  const lastSelectedKeyRef = useRef<string | null>(null);
  const lastScrollTopRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);
  const lastCollapseToggleAtRef = useRef(0);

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
      setErr(e?.message || tx('加载资源仓失败', 'Failed to load Vault'));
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
    setMultiSelectMode(false);
    lastSelectedKeyRef.current = null;
    setTopCollapsed(false);
    lastScrollTopRef.current = 0;
  }, [fileScope, currentDir, section]);

  useEffect(() => {
    const syncMobile = () => {
      const mobile = window.innerWidth <= 768 || isMobileViewportOrDevice();
      setIsMobile(mobile);
      if (!mobile) setTopCollapsed(false);
    };
    window.addEventListener('resize', syncMobile);
    window.addEventListener('orientationchange', syncMobile);
    return () => {
      window.removeEventListener('resize', syncMobile);
      window.removeEventListener('orientationchange', syncMobile);
    };
  }, []);

  useEffect(() => {
    if (!moveModal) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !moveModal.moving) setMoveModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moveModal]);

  const setCollapsedSafe = useCallback((next: boolean) => {
    const now = Date.now();
    if (now - lastCollapseToggleAtRef.current < 260) return;
    setTopCollapsed((prev) => {
      if (prev === next) return prev;
      lastCollapseToggleAtRef.current = now;
      return next;
    });
  }, []);

  const handleListScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    if (!isMobile) return;
    const st = e.currentTarget.scrollTop;
    const delta = st - lastScrollTopRef.current;
    lastScrollTopRef.current = st;
    if (Date.now() - lastCollapseToggleAtRef.current < 260) return;
    if (st <= 4) {
      setCollapsedSafe(false);
    } else if (delta > 10 && st > 18) {
      setCollapsedSafe(true);
    } else if (delta < -14) {
      setCollapsedSafe(false);
    }
  }, [isMobile, setCollapsedSafe]);

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (!isMobile) return;
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  }, [isMobile]);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (!isMobile || touchStartYRef.current === null) return;
    const currentY = e.touches[0]?.clientY;
    if (typeof currentY !== 'number') return;
    const dy = touchStartYRef.current - currentY; // > 0 means finger swiping up (scrolling down)
    if (Date.now() - lastCollapseToggleAtRef.current < 260) return;
    if (dy > 26 && !topCollapsed) {
      setCollapsedSafe(true);
      touchStartYRef.current = currentY;
    } else if (dy < -30 && topCollapsed && e.currentTarget.scrollTop <= 12) {
      setCollapsedSafe(false);
      touchStartYRef.current = currentY;
    }
  }, [isMobile, topCollapsed, setCollapsedSafe]);

  const handleTouchEnd = useCallback(() => {
    touchStartYRef.current = null;
  }, []);

  useEffect(() => {
    if (!ctxMenu) return;
    const unregister = registerContextMenu('rv_file_ctx', () => setCtxMenu(null));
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
      unregister();
      window.removeEventListener('mousedown', closeOnMouse);
      window.removeEventListener('keydown', closeOnKey);
    };
  }, [ctxMenu]);

  const applyOverview = (ov?: CloudStorageOverview) => {
    if (!ov) return;
    setOverview(ov);
    onStorageChanged?.(ov.user);
    window.dispatchEvent(new CustomEvent('logos-vault-changed'));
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
      dialog.toast(
        r.savedPath
          ? tx('已保存：{{path}}', 'Saved: {{path}}', { path: r.savedPath })
          : tx('已下载：{{name}}', 'Downloaded: {{name}}', { name: r.filename }),
        'success',
      );
    };
    try {
      await runDl();
    } catch (er: any) {
      if (!handleVaultLockError(er, item, runDl)) {
        dialog.toast(er?.message || tx('下载失败', 'Download failed'), 'error');
      }
    }
  };

  const handleRelockItem = async (item: CloudStorageFile) => {
    try {
      const res = await api.securityRelock({ target_type: 'vault', scope: item.scope, path: item.rel_path });
      applyOverview(res.storage);
      dialog.toast(tx('已立即锁定「{{name}}」', 'Locked "{{name}}"', { name: item.name }), 'info');
    } catch (er: any) {
      dialog.toast(er?.message || tx('锁定失败', 'Lock failed'), 'error');
    }
  };

  const handleUploadFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    let cancelled = false;
    const taskId = taskStatus.start({
      title: tx('上传文件至资源仓', 'Upload Files to Vault'),
      detail: `0/${list.length}`,
      current: 0,
      total: list.length,
      onCancel: () => {
        cancelled = true;
      },
    });
    let uploadedOk = 0;
    for (let i = 0; i < list.length; i++) {
      if (cancelled) break;
      const f = list[i];
      taskStatus.update(taskId, {
        current: i,
        total: list.length,
        detail: tx('正在上传 {{name}} ({{cur}}/{{total}})', 'Uploading {{name}} ({{cur}}/{{total}})', { name: f.name, cur: i + 1, total: list.length }),
      });
      try {
        const ov = await api.uploadCloudStorageFile(f, fileScope, currentDir);
        applyOverview(ov);
        uploadedOk += 1;
        taskStatus.update(taskId, { current: i + 1, total: list.length });
        dialog.toast(tx('已上传 {{name}}', 'Uploaded {{name}}', { name: f.name }), 'success');
      } catch (e: any) {
        if (handleVaultLockError(e, null, () => handleUploadFiles(list.slice(i)))) {
          taskStatus.fail(taskId, tx('当前目录已锁定，请先解锁后再上传', 'Directory locked. Unlock before uploading.'));
          break;
        }
        dialog.toast(tx('上传 {{name}} 失败：{{err}}', 'Failed to upload {{name}}: {{err}}', { name: f.name, err: e?.message || tx('超出配额或网络异常', 'Quota exceeded or network error') }), 'error');
      }
    }
    if (cancelled) {
      taskStatus.cancel(taskId, tx('已停止上传', 'Upload stopped'));
    } else if (uploadedOk > 0) {
      taskStatus.finish(taskId, tx('资源仓已上传 {{ok}}/{{total}} 个文件', 'Uploaded {{ok}}/{{total}} file(s) to Vault', { ok: uploadedOk, total: list.length }));
    } else {
      taskStatus.fail(taskId, tx('资源仓文件上传失败', 'Vault upload failed'));
    }
    if (uploadInputRef.current) uploadInputRef.current.value = '';
  };

  const handleCreateDir = async () => {
    const name = await dialog.prompt({
      title: tx('在 /{{scope}}{{dir}} 新建文件夹', 'New Folder in /{{scope}}{{dir}}', { scope: fileScope, dir: currentDir ? '/' + currentDir : '' }),
      message: tx('请输入新文件夹名称：', 'Enter folder name:'),
      placeholder: tx('例如：参考论文', 'e.g., Reference Papers'),
    });
    if (!name || !name.trim()) return;
    const target = currentDir ? `${currentDir}/${name.trim()}` : name.trim();
    try {
      const ov = await api.createCloudStorageDir(fileScope, target);
      applyOverview(ov);
      dialog.toast(tx('文件夹已创建', 'Folder created'), 'success');
    } catch (e: any) {
      if (!handleVaultLockError(e, null, async () => {
        const ov2 = await api.createCloudStorageDir(fileScope, target);
        applyOverview(ov2);
        dialog.toast(tx('文件夹已创建', 'Folder created'), 'success');
      })) {
        dialog.toast(e?.message || tx('创建文件夹失败', 'Failed to create folder'), 'error');
      }
    }
  };

  const handleRenameOnly = async (item: CloudStorageFile) => {
    const next = await dialog.prompt({
      title: item.is_dir ? tx('重命名文件夹', 'Rename Folder') : tx('重命名文件', 'Rename File'),
      message: tx('当前所在目录：/{{scope}}{{dir}}\n仅修改名称，如需调整位置请使用菜单中的「移动到...」。', 'Location: /{{scope}}{{dir}}\nName only. Use "Move to..." to change folder.', {
        scope: item.scope,
        dir: item.dir ? `/${item.dir}` : '',
      }),
      defaultValue: item.name,
      placeholder: item.name,
      confirmText: tx('重命名', 'Rename'),
    });
    if (next === null) return;
    const trimmed = next.trim();
    if (!trimmed || trimmed === item.name) return;
    if (trimmed.includes('/') || trimmed.includes('\\') || trimmed === '.' || trimmed === '..') {
      dialog.toast(tx('重命名只能修改名称，不能包含路径分隔符（请使用「移动到...」）', 'Rename cannot contain path separators. Use "Move to..." instead.'), 'error');
      return;
    }
    const targetRel = item.dir ? `${item.dir}/${trimmed}` : trimmed;
    const oldKey = `${item.scope}:${item.rel_path}`;
    const newKey = `${item.scope}:${targetRel}`;
    const runRename = async () => {
      const ov = await api.moveCloudStorageFile(item.scope, item.rel_path, targetRel, item.scope, true);
      applyOverview(ov);
      setSelectedKeys((prev) => {
        if (!prev.has(oldKey)) return prev;
        const n = new Set(prev);
        n.delete(oldKey);
        n.add(newKey);
        return n;
      });
      dialog.toast(tx('已重命名为「{{name}}」', 'Renamed to "{{name}}"', { name: trimmed }), 'success');
    };
    try {
      await runRename();
    } catch (e: any) {
      if (!handleVaultLockError(e, item, runRename)) {
        dialog.toast(e?.message || tx('重命名失败', 'Rename failed'), 'error');
      }
    }
  };

  const openMoveModal = (targets: CloudStorageFile[]) => {
    if (!targets.length) return;
    const first = targets[0];
    setMoveModal({
      items: targets,
      destScope: first.scope,
      destDir: targets.length === 1 ? (first.dir || '') : currentDir,
      moving: false,
    });
  };

  const isInvalidMoveTarget = (
    items: CloudStorageFile[],
    destScope: 'uploads' | 'artifacts',
    destDir: string,
  ): 'self_or_child' | 'same_dir' | null => {
    for (const it of items) {
      if (it.is_dir && it.scope === destScope && (destDir === it.rel_path || destDir.startsWith(`${it.rel_path}/`))) {
        return 'self_or_child';
      }
    }
    if (items.length === 1 && items[0].scope === destScope && (items[0].dir || '') === destDir) {
      return 'same_dir';
    }
    return null;
  };

  const handleCreateDirInMoveModal = async () => {
    if (!moveModal || moveModal.moving) return;
    if (isInvalidMoveTarget(moveModal.items, moveModal.destScope, moveModal.destDir) === 'self_or_child') {
      dialog.toast(tx('请先选择一个有效的父目录', 'Select a valid parent folder first'), 'warn');
      return;
    }
    const name = await dialog.prompt({
      title: tx('在 /{{scope}}{{dir}} 新建文件夹', 'New Folder in /{{scope}}{{dir}}', {
        scope: moveModal.destScope,
        dir: moveModal.destDir ? '/' + moveModal.destDir : '',
      }),
      message: tx('创建后将自动选中为移动目标：', 'The created folder will be selected automatically:'),
      placeholder: tx('例如：归档资料', 'e.g., Archive'),
      confirmText: tx('创建', 'Create'),
    });
    const trimmed = (name || '').trim();
    if (!trimmed) return;
    if (trimmed.includes('/') || trimmed.includes('\\') || trimmed === '.' || trimmed === '..') {
      dialog.toast(tx('文件夹名称不能包含路径分隔符', 'Folder name cannot contain path separators'), 'error');
      return;
    }
    const newRel = moveModal.destDir ? `${moveModal.destDir}/${trimmed}` : trimmed;
    try {
      const ov = await api.createCloudStorageDir(moveModal.destScope, newRel);
      applyOverview(ov);
      setMoveModal((prev) => (prev ? { ...prev, destDir: newRel } : prev));
      dialog.toast(tx('已创建并选中「{{name}}」', 'Created and selected "{{name}}"', { name: trimmed }), 'success');
    } catch (e: any) {
      if (!handleVaultLockError(e, null, async () => {
        const ov2 = await api.createCloudStorageDir(moveModal.destScope, newRel);
        applyOverview(ov2);
        setMoveModal((prev) => (prev ? { ...prev, destDir: newRel } : prev));
      })) {
        dialog.toast(e?.message || tx('创建文件夹失败', 'Failed to create folder'), 'error');
      }
    }
  };

  const handleConfirmMove = async () => {
    if (!moveModal || moveModal.moving) return;
    const { items, destScope, destDir } = moveModal;
    const invalid = isInvalidMoveTarget(items, destScope, destDir);
    if (invalid) {
      dialog.toast(
        invalid === 'self_or_child'
          ? tx('不能将文件夹移动到自身或其子目录下', 'Cannot move a folder into itself or a subfolder')
          : tx('文件已在当前目录中，请选择其他目标目录', 'Item is already in this folder'),
        'warn',
      );
      return;
    }
    setMoveModal((prev) => (prev ? { ...prev, moving: true } : prev));
    let movedOk = 0;
    let skipped = 0;
    let failed = 0;
    let firstErr = '';
    let lastOv: CloudStorageOverview | null = null;
    for (const item of items) {
      const destRel = destDir ? `${destDir}/${item.name}` : item.name;
      if (item.scope === destScope && item.rel_path === destRel) {
        skipped += 1;
        continue;
      }
      try {
        lastOv = await api.moveCloudStorageFile(item.scope, item.rel_path, destRel, destScope, false);
        movedOk += 1;
      } catch (e: any) {
        if (items.length === 1 && handleVaultLockError(e, item, () => handleConfirmMove())) {
          setMoveModal(null);
          return;
        }
        failed += 1;
        if (!firstErr) firstErr = e?.message || tx('移动失败', 'Move failed');
      }
    }
    if (lastOv) applyOverview(lastOv);
    setMoveModal(null);
    if (movedOk > 0) {
      setSelectedKeys(new Set());
      setMultiSelectMode(false);
      lastSelectedKeyRef.current = null;
    }
    if (failed === 0 && movedOk > 0) {
      dialog.toast(
        skipped > 0
          ? tx('已移动 {{ok}} 项（跳过 {{skip}} 项同位置文件）', 'Moved {{ok}} item(s) ({{skip}} skipped)', { ok: movedOk, skip: skipped })
          : tx('已移动 {{ok}} 项至 /{{scope}}{{dir}}', 'Moved {{ok}} item(s) to /{{scope}}{{dir}}', {
              ok: movedOk,
              scope: destScope,
              dir: destDir ? `/${destDir}` : '',
            }),
        'success',
      );
    } else if (movedOk > 0 && failed > 0) {
      dialog.toast(
        tx('已移动 {{ok}} 项，{{fail}} 项失败：{{err}}', 'Moved {{ok}}, {{fail}} failed: {{err}}', { ok: movedOk, fail: failed, err: firstErr }),
        'warn',
      );
    } else if (failed > 0) {
      dialog.toast(firstErr || tx('移动失败', 'Move failed'), 'error');
    } else {
      dialog.toast(tx('所选文件均已在目标目录中', 'Selected items are already in target folder'), 'info');
    }
  };

  const handleDeleteFile = async (item: CloudStorageFile) => {
    const ok = await dialog.confirm({
      title: item.is_dir ? tx('删除文件夹', 'Delete Folder') : tx('删除资源文件', 'Delete File'),
      message: item.is_dir
        ? tx('确认删除文件夹「{{path}}」及其全部内容？', 'Delete folder "{{path}}" and all contents?', { path: `${item.scope}/${item.rel_path}` })
        : tx('确认删除「{{name}}」({{size}})？', 'Delete "{{name}}" ({{size}})?', { name: item.name, size: formatBytes(item.size_bytes) }),
      confirmText: tx('确认删除', 'Delete'),
      danger: true,
    });
    if (!ok) return;
    const runDel = async () => {
      const ov = await api.deleteCloudStorageFile(item.scope, item.rel_path);
      applyOverview(ov);
      dialog.toast(tx('已删除并释放云端空间', 'Deleted and freed space'), 'success');
    };
    try {
      await runDel();
    } catch (e: any) {
      if (!handleVaultLockError(e, item, runDel)) {
        dialog.toast(e?.message || tx('删除失败', 'Delete failed'), 'error');
      }
    }
  };

  const handleBatchDeleteSelected = async () => {
    const targets = selectedItems;
    if (targets.length === 0) return;
    const ok = await dialog.confirm({
      title: tx('批量删除 {{count}} 项资源', 'Delete {{count}} Selected Items', { count: targets.length }),
      message: tx('确认永久删除所选的 {{count}} 项文件或目录？', 'Permanently delete {{count}} selected item(s)?', { count: targets.length }),
      confirmText: tx('全部删除', 'Delete All'),
      danger: true,
    });
    if (!ok) return;
    let deletedOk = 0;
    let failed = 0;
    let firstErr = '';
    let lastOv: CloudStorageOverview | null = null;
    for (const item of targets) {
      try {
        lastOv = await api.deleteCloudStorageFile(item.scope, item.rel_path);
        deletedOk += 1;
      } catch (e: any) {
        failed += 1;
        if (!firstErr) firstErr = e?.message || tx('删除失败', 'Delete failed');
      }
    }
    if (lastOv) applyOverview(lastOv);
    setSelectedKeys(new Set());
    setMultiSelectMode(false);
    lastSelectedKeyRef.current = null;
    if (failed === 0) {
      dialog.toast(tx('已删除 {{ok}} 项资源', 'Deleted {{ok}} item(s)', { ok: deletedOk }), 'success');
    } else if (deletedOk > 0) {
      dialog.toast(tx('已删除 {{ok}} 项，{{fail}} 项失败：{{err}}', 'Deleted {{ok}}, {{fail}} failed: {{err}}', { ok: deletedOk, fail: failed, err: firstErr }), 'warn');
    } else {
      dialog.toast(firstErr || tx('删除失败', 'Delete failed'), 'error');
    }
  };

  const handleClearScope = async (scope: 'uploads' | 'artifacts') => {
    const label = scope === 'uploads' ? tx('上传资源 (uploads)', 'Uploads (uploads)') : tx('导出与绘图产物 (artifacts)', 'Artifacts (artifacts)');
    const ok = await dialog.confirm({
      title: scope === 'uploads' ? tx('一键清空上传目录', 'Clear Uploads Directory') : tx('一键清空产物目录', 'Clear Artifacts Directory'),
      message: tx('确认清空云端「{{label}}」中的全部文件与子文件夹？此操作不可撤销。', 'Clear all files and folders in "{{label}}"? This cannot be undone.', { label }),
      confirmText: tx('确认清空', 'Clear'),
      danger: true,
    });
    if (!ok) return;
    const runClear = async () => {
      const res = await api.clearCloudStorageScope(scope);
      setCurrentDir('');
      applyOverview(res.storage);
      dialog.toast(tx('已清空 {{label}}（释放 {{size}}）', 'Cleared {{label}} (freed {{size}})', { label, size: formatBytes(res.freed_bytes) }), 'success');
    };
    try {
      await runClear();
    } catch (e: any) {
      if (!handleVaultLockError(e, null, runClear)) {
        dialog.toast(e?.message || tx('清空失败', 'Clear failed'), 'error');
      }
    }
  };

  const handlePruneVersions = async (docId = '', title = '') => {
    const ok = await dialog.confirm({
      title: tx('清理历史快照', 'Prune Version History'),
      message: docId
        ? tx('确认清理《{{title}}》的历史版本快照以释放空间？', 'Prune version snapshots for "{{title}}" to free space?', { title })
        : tx('确认清理云端所有知识库文档的历史快照以释放空间？（当前正文完整保留）', 'Prune version snapshots for all cloud documents to free space? (Latest content is kept.)'),
      confirmText: tx('确认清理', 'Prune'),
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await api.pruneCloudVersions(docId);
      applyOverview(res.storage);
      dialog.toast(tx('已清理 {{count}} 份快照，释放 {{size}}', 'Pruned {{count}} snapshot(s), freed {{size}}', { count: res.removed_count, size: formatBytes(res.freed_bytes) }), 'success');
    } catch (e: any) {
      dialog.toast(e?.message || tx('清理失败', 'Prune failed'), 'error');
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
      dialog.toast(tx('文档归属与路径已更新', 'Document book and path updated'), 'success');
      await loadStorage();
    } catch (e: any) {
      dialog.toast(e?.message || tx('更新失败', 'Update failed'), 'error');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleDeleteDoc = async (d: CloudStorageDoc) => {
    const ok = await dialog.confirm({
      title: tx('删除云端文档', 'Delete Cloud Document'),
      message: tx('确认删除《{{title}}》({{size}})？', 'Delete "{{title}}" ({{size}})?', { title: d.title, size: formatBytes(d.size_bytes + d.versions_bytes) }),
      confirmText: tx('删除', 'Delete'),
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteCloudDoc(d.id);
      dialog.toast(tx('已删除文档', 'Document deleted'), 'success');
      await loadStorage();
    } catch (e: any) {
      dialog.toast(e?.message || tx('删除失败', 'Delete failed'), 'error');
    }
  };

  const copyVaultInternalLink = async (item: CloudStorageFile) => {
    const uri = `vault://${item.scope}/${item.rel_path}`;
    try {
      await navigator.clipboard.writeText(uri);
      dialog.toast(tx(`已复制内部链接：${uri}`, `Copied internal link: ${uri}`), 'success');
    } catch {
      dialog.toast(tx('复制失败', 'Copy failed'), 'error');
    }
  };

  const copyFileLink = async (item: CloudStorageFile) => {
    const rawUrl = item.download_url
      ? `${getDefaultServerUrl()}${item.download_url}`
      : api.getCloudStorageDownloadUrl(item.scope, item.rel_path, false);
    try {
      await navigator.clipboard.writeText(rawUrl);
      dialog.toast(tx('已复制外部访问链接', 'Copied HTTP link'), 'success');
    } catch {
      dialog.toast(tx('复制失败', 'Copy failed'), 'error');
    }
  };

  const openFileMenuAt = (e: React.MouseEvent, item: CloudStorageFile | null) => {
    e.preventDefault();
    e.stopPropagation();
    claimContextMenu('rv_file_ctx');
    const x = Math.min(e.clientX, Math.max(8, window.innerWidth - 236));
    const y = Math.min(e.clientY, Math.max(8, window.innerHeight - 310));
    setCtxMenu({ x, y, item });
  };

  const effectiveUser = overview?.user || user;
  const bd = overview?.breakdown;
  const usedBytes = bd ? bd.total_bytes : effectiveUser?.used_bytes || 0;
  const quotaUnlimited = Boolean(bd?.quota_unlimited || effectiveUser?.quota_unlimited || effectiveUser?.is_admin || effectiveUser?.is_top_admin);
  const quotaBytes = bd ? bd.quota_bytes : effectiveUser?.quota_bytes || 64 * 1024 * 1024;
  const quotaPct = effectiveUser && !quotaUnlimited ? Math.min(100, Math.round((usedBytes / Math.max(1, quotaBytes)) * 100)) : 0;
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
      if (sortBy === 'name') return a.name.localeCompare(b.name, lang === 'en' ? 'en' : 'zh-CN');
      if (sortBy === 'size') return b.size_bytes - a.size_bytes;
      return new Date(b.modified_at).getTime() - new Date(a.modified_at).getTime();
    });
  }, [overview?.files, fileScope, currentDir, searchQuery, typeFilter, sortBy]);

  const allDirsForScope = useMemo(() => {
    const targetScope = moveModal?.destScope || fileScope;
    return (overview?.files || [])
      .filter((f) => f.scope === targetScope && f.is_dir)
      .sort((a, b) => a.rel_path.localeCompare(b.rel_path, lang === 'en' ? 'en' : 'zh-CN'));
  }, [overview?.files, moveModal?.destScope, fileScope, lang]);

  const selectedItems = useMemo(() => {
    if (selectedKeys.size === 0) return [];
    return scopeFiles.filter((f) => selectedKeys.has(`${f.scope}:${f.rel_path}`));
  }, [scopeFiles, selectedKeys]);

  const toggleSelectItem = (key: string, shiftKey = false) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastSelectedKeyRef.current) {
        const keys = scopeFiles.map((f) => `${f.scope}:${f.rel_path}`);
        const a = keys.indexOf(lastSelectedKeyRef.current);
        const b = keys.indexOf(key);
        if (a >= 0 && b >= 0) {
          const [start, end] = a <= b ? [a, b] : [b, a];
          for (let i = start; i <= end; i++) {
            next.add(keys[i]);
          }
          return next;
        }
      }
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    lastSelectedKeyRef.current = key;
  };

  const allVisibleSelected = scopeFiles.length > 0 && scopeFiles.every((f) => selectedKeys.has(`${f.scope}:${f.rel_path}`));
  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(scopeFiles.map((f) => `${f.scope}:${f.rel_path}`)));
    }
  };
  const invertSelectionVisible = () => {
    setSelectedKeys((prev) => {
      const next = new Set<string>();
      for (const f of scopeFiles) {
        const k = `${f.scope}:${f.rel_path}`;
        if (!prev.has(k)) next.add(k);
      }
      return next;
    });
  };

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
          <h2 style={{ margin: '8px 0 4px', fontSize: 18 }}>{tx('个人云端资源仓', 'Personal Cloud Vault')}</h2>
          <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            {tx('集中管理 PDF、文档资料、实验数据、音视频、图表产物与知识库存储空间，支持右键程序内直接预览与一键传入 AI 对话及工作台。', 'Manage PDFs, files, media, exported diagrams, and Library quota in one place, with in-app preview and quick AI/Workbench handoff.')}
          </p>
          <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
            <ShieldCheck size={15} /> {tx('通过 Holos 登录启用资源仓', 'Sign In with Holos for Vault')}
          </button>
        </div>
      </div>
    );
  }

  const breadcrumbs = currentDir ? currentDir.split('/').filter(Boolean) : [];
  const hasScopeFiles = (overview?.files || []).some((f) => f.scope === fileScope);

  const isMobileCollapsed = isMobile && topCollapsed;

  return (
    <div className={`resource-vault-pane ${isMobile ? 'is-mobile-vault' : ''} ${isMobileCollapsed ? 'is-mobile-top-collapsed' : ''}`}>
      {/* Collapsible top section on mobile (everything above the search bar) */}
      <div className={`vault-collapsible-top ${isMobileCollapsed ? 'is-collapsed' : ''}`} aria-hidden={isMobileCollapsed}>
        <div className="vault-collapsible-inner">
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
                    {quotaUnlimited
                      ? tx('已用 {{used}} MB / 无限制', 'Used {{used}} MB / Unlimited', { used: formatMB(usedBytes) })
                      : tx('已用 {{used}} MB / {{quota}} MB ({{pct}}%)', 'Used {{used}} MB / {{quota}} MB ({{pct}}%)', { used: formatMB(usedBytes), quota: formatMB(quotaBytes), pct: quotaPct })}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {onOpenMembership && (
                  <button type="button" className="btn btn-sm" onClick={onOpenMembership}>
                    {tx('会员扩容', 'Upgrade')}
                  </button>
                )}
                {bd && bd.version_count > 0 && (
                  <button type="button" className="btn btn-sm" onClick={() => void handlePruneVersions()}>
                    <History size={13} /> {tx('清理快照 ({{size}})', 'Prune Snapshots ({{size}})', { size: formatBytes(bd.versions_bytes) })}
                  </button>
                )}
                <button type="button" className="btn btn-sm" disabled={loading} onClick={() => void loadStorage()}>
                  <RefreshCw size={13} className={loading ? 'spin' : ''} /> {tx('刷新', 'Refresh')}
                </button>
              </div>
            </div>

            <div className="quota-bar-track" style={{ marginTop: 10 }}>
              {bd ? (
                <>
                  <div className="quota-seg docs" style={{ width: `${(bd.docs_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={tx('知识库正文: {{size}}', 'Docs: {{size}}', { size: formatBytes(bd.docs_bytes) })} />
                  <div className="quota-seg versions" style={{ width: `${(bd.versions_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={tx('历史快照: {{size}}', 'Snapshots: {{size}}', { size: formatBytes(bd.versions_bytes) })} />
                  <div className="quota-seg uploads" style={{ width: `${(bd.uploads_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={tx('上传资源: {{size}}', 'Uploads: {{size}}', { size: formatBytes(bd.uploads_bytes) })} />
                  <div className="quota-seg artifacts" style={{ width: `${(bd.artifacts_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={tx('导出产物: {{size}}', 'Artifacts: {{size}}', { size: formatBytes(bd.artifacts_bytes) })} />
                  <div className="quota-seg books" style={{ width: `${(bd.books_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={tx('书籍信息: {{size}}', 'Books: {{size}}', { size: formatBytes(bd.books_bytes) })} />
                </>
              ) : (
                <div style={{ width: `${quotaPct}%`, height: '100%', background: 'var(--accent)' }} />
              )}
            </div>

            {bd && (
              <div className="quota-breakdown-grid" style={{ marginTop: 8 }}>
                <span className="quota-pill"><i className="dot uploads" />uploads {bd.upload_count} {tx('项', 'items')} ({formatBytes(bd.uploads_bytes)})</span>
                <span className="quota-pill"><i className="dot artifacts" />artifacts {bd.artifact_count} {tx('项', 'items')} ({formatBytes(bd.artifacts_bytes)})</span>
                <span className="quota-pill"><i className="dot docs" />{tx('知识库', 'Library')} {bd.doc_count} {tx('篇', 'docs')} ({formatBytes(bd.docs_bytes)})</span>
                <span className="quota-pill"><i className="dot versions" />{tx('历史快照', 'Snapshots')} {bd.version_count} {tx('份', 'vers')} ({formatBytes(bd.versions_bytes)})</span>
              </div>
            )}
          </div>

          {/* Scope Tabs */}
          <div className="vault-scope-tabs">
            <button
              type="button"
              className={`btn btn-sm ${section === 'files' && fileScope === 'uploads' ? 'btn-primary' : ''}`}
              onClick={() => {
                setSection('files');
                setFileScope('uploads');
                setCurrentDir('');
              }}
            >
              <Folder size={13} /> {tx('上传文件 (uploads)', 'Uploads')}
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
              <Archive size={13} /> {tx('生成产物 (artifacts)', 'Artifacts')}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${section === 'kb' ? 'btn-primary' : ''}`}
              onClick={() => setSection('kb')}
            >
              <BookOpen size={13} /> {tx('知识库目录', 'Library Tree')} ({overview?.docs.length ?? 0})
            </button>
          </div>
        </div>
      </div>

      {/* Pinned Search & Controls Bar */}
      <div className="vault-toolbar vault-search-toolbar">
        <div className="vault-search-row">
          {isMobileCollapsed && (
            <button
              type="button"
              className="btn btn-sm vault-expand-top-btn"
              onClick={() => setCollapsedSafe(false)}
              title={tx('展开存储概览与分类', 'Show storage & tabs')}
              aria-label={tx('展开存储概览与分类', 'Show storage & tabs')}
            >
              <ChevronDown size={14} />
            </button>
          )}
          <div className="vault-search-input-wrap">
            <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
            <input
              className="input"
              style={{ paddingLeft: 28, fontSize: 12.5 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={section === 'files' ? tx('搜索文件名或路径...', 'Search filename or path...') : tx('搜索书名、标题或路径...', 'Search book, title, or path...')}
            />
          </div>
        </div>

        {section === 'files' && (
          <div className="vault-actions-row">
            <CustomSelect
              className="select"
              style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}
              sheetTitle={tx('筛选文件类型', 'Filter File Type')}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as FileTypeFilter)}
            >
              <option value="all">{tx('全部类型', 'All Types')}</option>
              <option value="docs">{tx('PDF / 文档 / 代码', 'PDF / Docs / Code')}</option>
              <option value="images">{tx('图片图表', 'Images & Charts')}</option>
              <option value="media">{tx('音频 / 视频', 'Audio / Video')}</option>
              <option value="other">{tx('其他文件', 'Other')}</option>
            </CustomSelect>
            <CustomSelect
              className="select"
              style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}
              sheetTitle={tx('排序方式', 'Sort By')}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'time' | 'name' | 'size')}
            >
              <option value="time">{tx('最新修改', 'Modified')}</option>
              <option value="name">{tx('名称排序', 'Name')}</option>
              <option value="size">{tx('文件大小', 'Size')}</option>
            </CustomSelect>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setViewLayout((v) => (v === 'list' ? 'grid' : 'list'))}
              title={viewLayout === 'list' ? tx('切换图标网格', 'Switch to Grid') : tx('切换详细列表', 'Switch to List')}
            >
              {viewLayout === 'list' ? <LayoutGrid size={13} /> : <ListIcon size={13} />}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${multiSelectMode || selectedKeys.size > 0 ? 'btn-primary' : ''}`}
              onClick={() => {
                if (multiSelectMode || selectedKeys.size > 0) {
                  setMultiSelectMode(false);
                  setSelectedKeys(new Set());
                  lastSelectedKeyRef.current = null;
                } else {
                  setMultiSelectMode(true);
                }
              }}
            >
              <CheckSquare size={13} /> {tx('多选', 'Select')}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void handleCreateDir()}>
              <FolderPlus size={13} /> {tx('新建文件夹', 'New Folder')}
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => uploadInputRef.current?.click()}>
              <Upload size={13} /> {tx('上传文件', 'Upload')}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              disabled={!hasScopeFiles}
              onClick={() => void handleClearScope(fileScope)}
            >
              <Trash2 size={13} /> {tx('清空目录', 'Clear')}
            </button>
            <input
              ref={uploadInputRef}
              type="file"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => void handleUploadFiles(e.target.files)}
            />
          </div>
        )}
      </div>

      {/* Multi-select Bulk Action Bar */}
      {section === 'files' && (multiSelectMode || selectedKeys.size > 0) && (
        <div className="vault-selection-bar">
          <div className="vault-selection-left">
            <span className="vault-selection-count">
              {tx('已选 {{count}} 项', '{{count}} selected', { count: selectedItems.length })}
            </span>
            <button type="button" className="btn btn-sm" onClick={toggleSelectAllVisible} disabled={scopeFiles.length === 0}>
              {allVisibleSelected ? tx('取消全选', 'Deselect All') : tx('全选', 'Select All')}
            </button>
            <button type="button" className="btn btn-sm" onClick={invertSelectionVisible} disabled={scopeFiles.length === 0}>
              {tx('反选', 'Invert')}
            </button>
          </div>
          <div className="vault-selection-right">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={selectedItems.length === 0}
              onClick={() => openMoveModal(selectedItems)}
            >
              <FolderInput size={13} /> {tx('移动', 'Move')}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              disabled={selectedItems.length === 0}
              onClick={() => void handleBatchDeleteSelected()}
            >
              <Trash2 size={13} /> {tx('删除', 'Delete')}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSelectedKeys(new Set());
                setMultiSelectMode(false);
                lastSelectedKeyRef.current = null;
              }}
            >
              <X size={13} /> {tx('完成', 'Done')}
            </button>
          </div>
        </div>
      )}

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
                <ArrowLeft size={12} /> {tx('上级', 'Up')}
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
              {tx('{{count}} 项 · 支持右键菜单及拖拽文件上传', '{{count}} item(s) · Right-click or drop files', { count: scopeFiles.length })}
            </span>
          </div>

          {scopeFiles.length === 0 ? (
            <div className="vault-empty-drop" onClick={() => uploadInputRef.current?.click()}>
              <Upload size={26} color="var(--accent)" strokeWidth={1.6} />
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>{tx('暂无资源文件', 'No files yet')}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('拖拽任意非 Markdown 资料（PDF、Word、Excel、音视频、图片）到此处或点击上传', 'Drop PDF, Office docs, media, or images here, or click to upload')}</div>
            </div>
          ) : viewLayout === 'grid' ? (
            <div
              className="vault-grid"
              onScroll={handleListScroll}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              {scopeFiles.map((item) => {
                const key = `${item.scope}:${item.rel_path}`;
                const checked = selectedKeys.has(key);
                const ext = getFileExtension(item.name).toUpperCase();
                const isImage = !item.is_dir && classifyFileKind(item.name) === 'images';
                return (
                  <div
                    key={key}
                    className={`vault-grid-card ${checked ? 'is-selected' : ''}`}
                    onClick={(e) => {
                      if (multiSelectMode || e.shiftKey) {
                        toggleSelectItem(key, e.shiftKey);
                      } else {
                        openPreviewItem(item);
                      }
                    }}
                    onContextMenu={(e) => openFileMenuAt(e, item)}
                  >
                    <div className="vault-grid-top">
                      <button
                        type="button"
                        className="btn btn-icon"
                        style={{ width: 26, height: 26 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectItem(key, e.shiftKey);
                        }}
                      >
                        {checked ? <CheckSquare size={14} color="var(--accent)" /> : <Square size={14} />}
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon"
                        style={{ width: 26, height: 26 }}
                        onClick={(e) => openFileMenuAt(e, item)}
                        title={tx('更多操作', 'More Actions')}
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
                          title={item.locked ? tx('已设密码锁定', 'Password locked') : formatCooldownRemaining(item.unlocked_until) || tx('1小时内免密', 'Unlocked (1h)')}
                          style={{ position: 'absolute', bottom: 4, right: 4 }}
                        >
                          {item.locked ? <Lock size={10} /> : <Unlock size={10} />}
                        </span>
                      )}
                    </div>
                    <div className="vault-grid-name" title={item.name}>{item.name}</div>
                    <div className="vault-grid-meta mono">
                      {item.is_dir ? tx('文件夹', 'Folder') : `${ext || 'FILE'} · ${formatBytes(item.size_bytes)}`}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className="vault-list-scroll"
              onScroll={handleListScroll}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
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
                      style={{ width: 28, height: 28, flexShrink: 0 }}
                      onClick={(e) => toggleSelectItem(key, e.shiftKey)}
                    >
                      {checked ? <CheckSquare size={15} color="var(--accent)" /> : <Square size={15} />}
                    </button>
                    <div
                      style={{ minWidth: 0, flex: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}
                      onClick={(e) => {
                        if (multiSelectMode || e.shiftKey) {
                          toggleSelectItem(key, e.shiftKey);
                        } else {
                          openPreviewItem(item);
                        }
                      }}
                    >
                      {renderFileGlyph(item, 18)}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="storage-item-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                          {item.has_password && (
                            <span
                              className={`logos-lock-pill ${item.locked ? 'is-locked' : 'is-unlocked'}`}
                              title={item.locked ? tx('已设密码锁定', 'Password locked') : formatCooldownRemaining(item.unlocked_until) || tx('1小时内免密', 'Unlocked (1h)')}
                            >
                              {item.locked ? <Lock size={10} /> : <Unlock size={10} />}
                              {item.locked ? tx('已锁定', 'Locked') : tx('已解锁', 'Unlocked')}
                            </span>
                          )}
                        </div>
                        <div className="storage-item-meta mono">
                          {item.is_dir ? tx('文件夹', 'Folder') : formatBytes(item.size_bytes)} · {item.rel_path} · {formatChinaDateTime(item.modified_at)}
                        </div>
                      </div>
                    </div>
                    <div className="storage-row-actions">
                      {!item.is_dir && (
                        <>
                          <button type="button" className="btn btn-sm" title={tx('复制 vault:// 内部链接', 'Copy vault:// link')} onClick={() => void copyVaultInternalLink(item)}>
                            <Copy size={12} /> vault://
                          </button>
                          <button type="button" className="btn btn-sm" title={tx('程序内预览', 'Preview')} onClick={() => openPreviewItem(item)}>
                            <Eye size={13} /> {tx('预览', 'Preview')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title={tx('下载', 'Download')}
                            onClick={() => void handleDownloadItem(item)}
                          >
                            <Download size={13} />
                          </button>
                        </>
                      )}
                      <button type="button" className="btn btn-sm" title={tx('更多操作', 'More Actions')} onClick={(e) => openFileMenuAt(e, item)}>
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
                <strong style={{ fontSize: 12.5 }}>{tx('编辑云端文档归属与路径', 'Edit Cloud Document Book & Path')}</strong>
                <button type="button" className="btn btn-sm" onClick={() => setEditingDoc(null)}>{tx('取消', 'Cancel')}</button>
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="storage-label">{tx('所属书籍', 'Book')}</label>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('选择所属书籍', 'Select Book')}
                    value={editBookId}
                    onChange={(e) => {
                      setEditBookId(e.target.value);
                      if (!e.target.value) setEditGroup('');
                    }}
                  >
                    <option value="">{tx('无所属书籍', 'No Book')}</option>
                    {(overview?.books || []).map((b) => (
                      <option key={b.id} value={b.id}>{b.title}</option>
                    ))}
                  </CustomSelect>
                </div>
                <div>
                  <label className="storage-label">{tx('分组目录', 'Group')}</label>
                  <input className="input" value={editGroup} disabled={!editBookId} onChange={(e) => setEditGroup(e.target.value)} />
                </div>
                <div>
                  <label className="storage-label">{tx('文档标题', 'Title')}</label>
                  <input className="input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
                </div>
                <div>
                  <label className="storage-label">{tx('逻辑路径', 'Path')}</label>
                  <input className="input mono" value={editPath} onChange={(e) => setEditPath(e.target.value)} required />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                <button type="submit" className="btn btn-sm btn-primary" disabled={savingDoc}>
                  {savingDoc ? tx('保存中...', 'Saving...') : tx('保存变更', 'Save Changes')}
                </button>
              </div>
            </form>
          )}

          <div
            className="vault-list-scroll"
            onScroll={handleListScroll}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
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
                        <span className="logos-lock-pill is-locked" title={tx('已设密码保护', 'Password protected')}>
                          <Lock size={10} />
                        </span>
                      )}
                      <span className="badge mono" style={{ fontSize: 10.5 }}>{b.doc_count} {tx('篇', 'docs')} · {formatBytes(b.total_bytes)}</span>
                    </button>
                  </div>
                  {!isCollapsed &&
                    bDocs.map((d) => (
                      <div key={d.id} className="storage-item-row">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="storage-item-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <FileText size={13} /> {d.title}
                            {(d.has_password || d.book_has_password) && (
                              <span className="logos-lock-pill is-locked" title={tx('已设密码保护', 'Password protected')}>
                                <Lock size={10} />
                              </span>
                            )}
                          </div>
                          <div className="storage-item-meta mono">
                            {d.path} · {tx('正文', 'Content')} {formatBytes(d.size_bytes)}
                            {d.version_count > 0 ? ` · ${tx('快照', 'Snapshots')} ${d.version_count} (${formatBytes(d.versions_bytes)})` : ''}
                          </div>
                        </div>
                        <div className="storage-row-actions">
                          {onOpenKBDoc && (
                            <button type="button" className="btn btn-sm" onClick={() => onOpenKBDoc(d.id)}>
                              <ExternalLink size={12} /> {tx('打开', 'Open')}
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
                <div className="storage-book-head"><strong>{tx('独立文档', 'Standalone Documents')}</strong></div>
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
                            <ExternalLink size={12} /> {tx('打开', 'Open')}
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
      {ctxMenu && typeof document !== 'undefined' && createPortal(
        <div
          ref={ctxMenuRef}
          className="doc-ctx-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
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
                  {ctxMenu.item.is_dir ? tx('打开文件夹', 'Open Folder') : tx('程序内预览', 'Preview')}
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
                    <span className="doc-ctx-item-left"><Download size={13} /> {tx('下载到本地', 'Download')}</span>
                  </button>
                  <button
                    type="button"
                    className="doc-ctx-item"
                    onClick={() => {
                      const target = ctxMenu.item!;
                      setCtxMenu(null);
                      void copyVaultInternalLink(target);
                    }}
                  >
                    <span className="doc-ctx-item-left"><Copy size={13} /> {tx('复制内部链接 (vault://)', 'Copy Internal Link (vault://)')}</span>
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
                    <span className="doc-ctx-item-left"><ExternalLink size={13} /> {tx('复制外部下载链接', 'Copy HTTP Link')}</span>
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
                      <span className="doc-ctx-item-left"><MessageSquarePlus size={13} /> {tx('交给 Logos 助手处理', 'Send to Assistant')}</span>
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
                        {classifyFileKind(ctxMenu.item.name) === 'images' ? tx('送入图形识别重绘', 'Send to Image-to-Diagram') : tx('送入文档转换解析', 'Send to Doc Converter')}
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
                  <span className="doc-ctx-item-left"><Unlock size={13} /> {tx('输入密码解锁', 'Unlock with Password')}</span>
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
                  <span className="doc-ctx-item-left"><Lock size={13} /> {tx('立即锁定', 'Lock Now')}</span>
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
                  {ctxMenu.item.own_has_password ? tx('修改访问密码', 'Change Password') : tx('设置访问密码', 'Set Password')}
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
                  <span className="doc-ctx-item-left"><ShieldOff size={13} /> {tx('移除访问密码', 'Remove Password')}</span>
                </button>
              )}
              <div className="doc-ctx-sep" />
              {(() => {
                const target = ctxMenu.item!;
                const targetKey = `${target.scope}:${target.rel_path}`;
                const isSelected = selectedKeys.has(targetKey);
                const moveTargets = isSelected && selectedItems.length > 1 ? selectedItems : [target];
                return (
                  <>
                    <button
                      type="button"
                      className="doc-ctx-item"
                      onClick={() => {
                        setCtxMenu(null);
                        setMultiSelectMode(true);
                        toggleSelectItem(targetKey, false);
                      }}
                    >
                      <span className="doc-ctx-item-left">
                        {isSelected ? <Square size={13} /> : <CheckSquare size={13} />}
                        {isSelected ? tx('取消选中此项', 'Deselect Item') : tx('多选此项', 'Select Item')}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="doc-ctx-item"
                      onClick={() => {
                        setCtxMenu(null);
                        openMoveModal(moveTargets);
                      }}
                    >
                      <span className="doc-ctx-item-left">
                        <FolderInput size={13} />
                        {moveTargets.length > 1
                          ? tx('移动已选 ({{count}} 项)...', 'Move Selected ({{count}})...', { count: moveTargets.length })
                          : tx('移动到...', 'Move to...')}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="doc-ctx-item"
                      onClick={() => {
                        setCtxMenu(null);
                        void handleRenameOnly(target);
                      }}
                    >
                      <span className="doc-ctx-item-left"><Edit3 size={13} /> {tx('重命名', 'Rename')}</span>
                    </button>
                    <button
                      type="button"
                      className="doc-ctx-item danger"
                      onClick={() => {
                        setCtxMenu(null);
                        void handleDeleteFile(target);
                      }}
                    >
                      <span className="doc-ctx-item-left"><Trash2 size={13} /> {tx('删除', 'Delete')}</span>
                    </button>
                  </>
                );
              })()}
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
                <span className="doc-ctx-item-left"><Upload size={13} /> {tx('上传文件到当前目录', 'Upload to Current Folder')}</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  setCtxMenu(null);
                  void handleCreateDir();
                }}
              >
                <span className="doc-ctx-item-left"><FolderPlus size={13} /> {tx('新建文件夹', 'New Folder')}</span>
              </button>
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  setCtxMenu(null);
                  void loadStorage();
                }}
              >
                <span className="doc-ctx-item-left"><RefreshCw size={13} /> {tx('刷新列表', 'Refresh')}</span>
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
                  {viewLayout === 'list' ? tx('切换为图标网格视图', 'Switch to Grid View') : tx('切换为列表视图', 'Switch to List View')}
                </span>
              </button>
            </>
          )}
        </div>,
        document.body,
      )}

      {/* Move Folder Picker Modal */}
      {moveModal && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!moveModal.moving) setMoveModal(null);
          }}
        >
          <div className="modal-card vault-move-modal" onClick={(e) => e.stopPropagation()}>
            <div className="vault-move-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <FolderInput size={17} color="var(--accent)" />
                <strong style={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {moveModal.items.length === 1
                    ? tx('移动「{{name}}」', 'Move "{{name}}"', { name: moveModal.items[0].name })
                    : tx('移动 {{count}} 项资源', 'Move {{count}} Items', { count: moveModal.items.length })}
                </strong>
              </div>
              <button
                type="button"
                className="btn btn-icon"
                disabled={moveModal.moving}
                onClick={() => setMoveModal(null)}
                aria-label={tx('关闭', 'Close')}
              >
                <X size={16} />
              </button>
            </div>

            <div className="vault-move-scope-row">
              <button
                type="button"
                className={`btn btn-sm ${moveModal.destScope === 'uploads' ? 'btn-primary' : ''}`}
                disabled={moveModal.moving}
                onClick={() => setMoveModal((prev) => (prev ? { ...prev, destScope: 'uploads', destDir: '' } : prev))}
              >
                <Folder size={13} /> {tx('上传文件 (uploads)', 'Uploads')}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${moveModal.destScope === 'artifacts' ? 'btn-primary' : ''}`}
                disabled={moveModal.moving}
                onClick={() => setMoveModal((prev) => (prev ? { ...prev, destScope: 'artifacts', destDir: '' } : prev))}
              >
                <Archive size={13} /> {tx('生成产物 (artifacts)', 'Artifacts')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ marginLeft: 'auto' }}
                disabled={moveModal.moving}
                onClick={() => void handleCreateDirInMoveModal()}
              >
                <FolderPlus size={13} /> {tx('新建文件夹', 'New Folder')}
              </button>
            </div>

            <div className="vault-move-tree">
              {(() => {
                const rootReason = isInvalidMoveTarget(moveModal.items, moveModal.destScope, '');
                const rootSelected = moveModal.destDir === '';
                return (
                  <button
                    type="button"
                    className={`vault-move-dir-item ${rootSelected ? 'is-selected' : ''} ${rootReason === 'self_or_child' ? 'is-disabled' : ''}`}
                    disabled={moveModal.moving || rootReason === 'self_or_child'}
                    onClick={() => setMoveModal((prev) => (prev ? { ...prev, destDir: '' } : prev))}
                  >
                    <FolderOpen size={15} color={rootSelected ? 'var(--accent)' : 'var(--text-muted)'} />
                    <span className="vault-move-dir-name mono">/{moveModal.destScope}</span>
                    <span className="vault-move-dir-tag">
                      {rootReason === 'same_dir' ? tx('当前位置', 'Current') : rootSelected ? <Check size={13} color="var(--accent)" /> : tx('根目录', 'Root')}
                    </span>
                  </button>
                );
              })()}
              {allDirsForScope.map((dir) => {
                const depth = dir.rel_path.split('/').length;
                const invalidReason = isInvalidMoveTarget(moveModal.items, moveModal.destScope, dir.rel_path);
                const selected = moveModal.destDir === dir.rel_path;
                const disabled = moveModal.moving || invalidReason === 'self_or_child';
                return (
                  <button
                    key={dir.rel_path}
                    type="button"
                    className={`vault-move-dir-item ${selected ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}`}
                    style={{ paddingLeft: 12 + Math.min(depth, 6) * 18 }}
                    disabled={disabled}
                    onClick={() => setMoveModal((prev) => (prev ? { ...prev, destDir: dir.rel_path } : prev))}
                  >
                    <Folder size={15} color={selected ? 'var(--accent)' : 'var(--accent)'} />
                    <span className="vault-move-dir-name" title={dir.rel_path}>{dir.name}</span>
                    {dir.locked && <Lock size={11} color="var(--text-muted)" />}
                    <span className="vault-move-dir-tag">
                      {invalidReason === 'self_or_child'
                        ? tx('不可移入', 'Invalid')
                        : invalidReason === 'same_dir'
                        ? tx('当前位置', 'Current')
                        : selected
                        ? <Check size={13} color="var(--accent)" />
                        : null}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="vault-move-footer">
              <div className="vault-move-dest-preview mono">
                {tx('目标', 'Target')}: /{moveModal.destScope}{moveModal.destDir ? `/${moveModal.destDir}` : ''}
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={moveModal.moving}
                  onClick={() => setMoveModal(null)}
                >
                  {tx('取消', 'Cancel')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={moveModal.moving || isInvalidMoveTarget(moveModal.items, moveModal.destScope, moveModal.destDir) !== null}
                  onClick={() => void handleConfirmMove()}
                >
                  <FolderInput size={13} /> {moveModal.moving ? tx('移动中...', 'Moving...') : tx('移动到此处', 'Move Here')}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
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
              ? tx('资源已解锁（1 小时内免密）', 'Resource unlocked (1h cooldown)')
              : res.mode === 'remove'
              ? tx('已移除密码保护', 'Password protection removed')
              : tx('已设置密码并立即锁定', 'Password set and locked');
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
