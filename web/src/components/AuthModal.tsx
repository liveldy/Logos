import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Cloud,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  History,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  api,
  clearHolosOAuthTx,
  createHolosPKCE,
  getAuthToken,
  peekHolosOAuthTx,
  resolveWebOAuthRedirectUri,
  saveHolosOAuthTx,
} from '../api';
import { CloudStorageDoc, CloudStorageFile, CloudStorageOverview, CloudUser } from '../types';
import { useDialog } from './DialogContext';

interface Props {
  user: CloudUser | null;
  onClose: () => void;
  onAuthenticated: (u: CloudUser | null) => void;
  onStorageChanged?: (u?: CloudUser) => void;
  onOpenDoc?: (docId: string) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AuthModal: React.FC<Props> = ({
  user,
  onClose,
  onAuthenticated,
  onStorageChanged,
  onOpenDoc,
}) => {
  const dialog = useDialog();

  // Holos Unified SSO state
  const [holosBaseUrl, setHolosBaseUrl] = useState('https://holos.lmliheng.work');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Cloud storage explorer state
  const [overview, setOverview] = useState<CloudStorageOverview | null>(null);
  const [loadingStorage, setLoadingStorage] = useState(false);
  const [storageErr, setStorageErr] = useState('');
  const [storageTab, setStorageTab] = useState<'kb' | 'files'>('kb');
  const [kbFilter, setKbFilter] = useState('');
  const [collapsedBookIds, setCollapsedBookIds] = useState<Record<string, boolean>>({});
  const [showAllTiers, setShowAllTiers] = useState(false);
  const [editingDoc, setEditingDoc] = useState<CloudStorageDoc | null>(null);
  const [editBookId, setEditBookId] = useState('');
  const [editGroup, setEditGroup] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editPath, setEditPath] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);

  // Disk file manager state (uploads | artifacts)
  const [fileScope, setFileScope] = useState<'uploads' | 'artifacts'>('uploads');
  const [currentDir, setCurrentDir] = useState('');
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const formatMB = (b: number) => (b / (1024 * 1024)).toFixed(2);

  const loadStorage = useCallback(async () => {
    if (!user) return;
    setLoadingStorage(true);
    setStorageErr('');
    try {
      const ov = await api.getCloudStorage();
      setOverview(ov);
      onStorageChanged?.(ov.user);
    } catch (e: any) {
      setStorageErr(e.message || '加载云端存储信息失败');
    } finally {
      setLoadingStorage(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (user) {
      void loadStorage();
    } else {
      setOverview(null);
    }
  }, [user?.id, loadStorage]);

  const applyStorageOverview = (ov: CloudStorageOverview) => {
    setOverview(ov);
    onStorageChanged?.(ov.user);
  };

  const [preparedWebAuth, setPreparedWebAuth] = useState<{
    baseUrl: string;
    clientId: string;
    scopes: string;
    redirectUri: string;
    state: string;
    verifier: string;
    challenge: string;
    tabAuthorizeUrl: string;
    redirectAuthorizeUrl: string;
  } | null>(null);
  const [manualTabUrl, setManualTabUrl] = useState('');
  const [prepNonce, setPrepNonce] = useState(0);

  useEffect(() => {
    if (user) {
      setPreparedWebAuth(null);
      setManualTabUrl('');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const cfg = await api.holosConfig();
        if (cancelled) return;
        const baseUrl = (cfg?.holos_base_url || 'https://holos.lmliheng.work').replace(/\/+$/, '');
        setHolosBaseUrl(baseUrl);
        if (!cfg?.enabled || !cfg.client_id) return;
        const pkce = await createHolosPKCE();
        if (cancelled) return;
        const redirectUri = resolveWebOAuthRedirectUri();
        const baseQuery = {
          client_id: cfg.client_id,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: cfg.scopes || 'openid profile email',
          state: pkce.state,
          code_challenge: pkce.challenge,
          code_challenge_method: 'S256',
          client_type: 'web',
        };
        const tabParams = new URLSearchParams({ ...baseQuery, response_mode: 'web_message' });
        const redirectParams = new URLSearchParams(baseQuery);
        setPreparedWebAuth({
          baseUrl,
          clientId: cfg.client_id,
          scopes: cfg.scopes || 'openid profile email',
          redirectUri,
          state: pkce.state,
          verifier: pkce.verifier,
          challenge: pkce.challenge,
          tabAuthorizeUrl: `${baseUrl}/oauth2/authorize?${tabParams.toString()}`,
          redirectAuthorizeUrl: `${baseUrl}/oauth2/authorize?${redirectParams.toString()}`,
        });
      } catch {
        // fallback will retry on explicit click
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, prepNonce]);

  const waitForWebTabCompletion = async (
    authTab: Window | null,
    expectedOrigin: string,
    tabUrl: string,
  ): Promise<void> => {
    if (!authTab) {
      setManualTabUrl(tabUrl);
      throw new Error('浏览器拦截了新标签页打开，请点击下方链接在新标签页完成 Holos 授权');
    }
    setManualTabUrl(tabUrl);
    setMsg('已在新标签页打开 Holos 授权页面，请在新标签页中确认登录...');

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let bc: BroadcastChannel | null = null;
      let closeGraceTimer: number | null = null;

      const cleanup = () => {
        window.removeEventListener('message', onMessage);
        window.removeEventListener('storage', onStorage);
        clearInterval(pollTimer);
        if (closeGraceTimer !== null) clearTimeout(closeGraceTimer);
        try {
          bc?.close();
        } catch {
          // ignore
        }
      };
      const finishSuccess = (u: CloudUser) => {
        if (settled) return;
        settled = true;
        cleanup();
        clearHolosOAuthTx();
        setManualTabUrl('');
        try {
          if (!authTab.closed) authTab.close();
        } catch {
          // ignore
        }
        onAuthenticated(u);
        onClose();
        resolve();
      };
      const finishError = (message: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        clearHolosOAuthTx();
        setPrepNonce((n) => n + 1);
        reject(new Error(message));
      };

      // Handle /oauth/callback tab finishing & broadcasting ready session
      const trySyncFromReadyEvent = async (maybeUser?: CloudUser | null) => {
        if (settled) return;
        if (maybeUser && maybeUser.id && getAuthToken()) {
          finishSuccess(maybeUser);
          return;
        }
        if (getAuthToken()) {
          try {
            const me = await api.cloudMe();
            finishSuccess(me);
          } catch {
            // ignore until final settle
          }
        }
      };

      if (typeof BroadcastChannel !== 'undefined') {
        try {
          bc = new BroadcastChannel('logos_holos_auth');
          bc.onmessage = (ev) => {
            if (ev.data?.type === 'logos:holos:session_ready') {
              void trySyncFromReadyEvent(ev.data.user);
            } else if (ev.data?.type === 'logos:holos:session_error') {
              finishError(ev.data.error || 'Holos 授权失败');
            }
          };
        } catch {
          // ignore
        }
      }

      const onStorage = (ev: StorageEvent) => {
        if (ev.key === 'logos_holos_auth_done' && ev.newValue) {
          try {
            const parsed = JSON.parse(ev.newValue);
            if (parsed?.error) {
              finishError(parsed.error);
              return;
            }
            void trySyncFromReadyEvent(parsed?.user);
          } catch {
            void trySyncFromReadyEvent(null);
          }
        } else if (ev.key === 'logos_cloud_token' && ev.newValue) {
          void trySyncFromReadyEvent(null);
        }
      };

      const onMessage = async (ev: MessageEvent) => {
        const isHolosOrigin = ev.origin === expectedOrigin;
        const isSameOrigin = ev.origin === window.location.origin;
        if (!isHolosOrigin && !isSameOrigin) return;

        const payload = ev.data;
        if (!payload) return;
        if (payload.type === 'logos:holos:session_ready') {
          void trySyncFromReadyEvent(payload.user);
          return;
        }
        if (payload.type !== 'holos_oauth_result' && payload.type !== 'holos:oauth:callback') return;

        let errCode = String(payload.error || '');
        let errDesc = String(payload.error_description || '');
        let code = String(payload.code || '');
        let state = String(payload.state || '');

        if ((!code || !errCode) && typeof payload.callback_url === 'string' && payload.callback_url) {
          try {
            const cbUrl = new URL(payload.callback_url);
            if (!code) code = cbUrl.searchParams.get('code') || '';
            if (!state) state = cbUrl.searchParams.get('state') || '';
            if (!errCode) errCode = cbUrl.searchParams.get('error') || '';
            if (!errDesc) errDesc = cbUrl.searchParams.get('error_description') || '';
          } catch {
            // ignore malformed callback_url
          }
        }

        if (errCode) {
          finishError(errDesc || errCode || 'Holos 授权已取消');
          return;
        }
        const tx = peekHolosOAuthTx();
        if (!code || !tx || state !== tx.state) {
          finishError('Holos 授权状态校验失败，请重试');
          return;
        }
        try {
          clearHolosOAuthTx();
          const res = await api.exchangeHolosCode({
            code,
            redirect_uri: tx.redirectUri,
            code_verifier: tx.verifier,
            client_type: 'web',
          });
          try {
            bc?.postMessage({ type: 'logos:holos:session_ready', user: res.user });
          } catch {
            // ignore
          }
          finishSuccess(res.user);
        } catch (ex: any) {
          finishError(ex?.message || 'Holos 授权换取令牌失败');
        }
      };

      const pollTimer = window.setInterval(() => {
        if (settled) return;
        if (authTab.closed && closeGraceTimer === null) {
          // Give callback tab BroadcastChannel / localStorage 900ms to deliver session before declaring cancel
          closeGraceTimer = window.setTimeout(async () => {
            if (settled) return;
            await trySyncFromReadyEvent(null);
            if (!settled) {
              finishError('新打开的 Holos 授权标签页已关闭');
            }
          }, 900);
        }
      }, 400);

      window.addEventListener('message', onMessage);
      window.addEventListener('storage', onStorage);
    });
  };

  const handleHolosLogin = async () => {
    setErr('');
    setMsg('');

    // Synchronous path on Web Browser when config + PKCE are already prepared:
    // passing no windowFeatures string opens a NEW BROWSER TAB without leaving the current page.
    const isDesktop = !!window.go?.main?.App?.HolosDesktopLogin;
    const isAndroid = !!window.LogosAndroidBridge?.launchHolosAuth;
    if (!isDesktop && !isAndroid && preparedWebAuth) {
      setBusy(true);
      try {
        saveHolosOAuthTx({
          state: preparedWebAuth.state,
          verifier: preparedWebAuth.verifier,
          redirectUri: preparedWebAuth.redirectUri,
          createdAt: Date.now(),
        });
        const authTab = window.open(preparedWebAuth.tabAuthorizeUrl, '_blank');
        const expectedOrigin = new URL(preparedWebAuth.baseUrl).origin;
        await waitForWebTabCompletion(authTab, expectedOrigin, preparedWebAuth.tabAuthorizeUrl);
      } catch (e: any) {
        setErr(e?.message || 'Holos 统一登录失败');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const cfg = await api.holosConfig();
      if (!cfg?.enabled || !cfg.client_id) {
        throw new Error('服务端尚未配置 Holos 统一登录应用凭证');
      }
      const baseUrl = (cfg.holos_base_url || 'https://holos.lmliheng.work').replace(/\/+$/, '');
      setHolosBaseUrl(baseUrl);
      const { state, verifier, challenge } = await createHolosPKCE();

      // 1. Windows Desktop (Wails): loopback callback + HKCU\Software\Classes\holos detection
      if (window.go?.main?.App?.HolosDesktopLogin) {
        setMsg('正在拉起 Holos 授权页，请在弹出窗口或浏览器中确认登录...');
        const cb = await window.go.main.App.HolosDesktopLogin(baseUrl, cfg.client_id, challenge, state);
        if (!cb?.code) {
          throw new Error('未获取到 Holos 授权码');
        }
        const res = await api.exchangeHolosCode({
          code: cb.code,
          redirect_uri: cb.redirect_uri,
          code_verifier: verifier,
          client_type: 'desktop',
        });
        onAuthenticated(res.user);
        onClose();
        return;
      }

      // 2. Android App: launch Holos identity app (or system browser fallback), deep-link returns logos://oauth/callback
      if (window.LogosAndroidBridge?.launchHolosAuth) {
        const redirectUri = 'logos://oauth/callback';
        saveHolosOAuthTx({ state, verifier, redirectUri, createdAt: Date.now() });
        const params = new URLSearchParams({
          client_id: cfg.client_id,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: cfg.scopes || 'openid profile email',
          state,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          client_type: 'android',
        });
        const mode = window.LogosAndroidBridge.launchHolosAuth(baseUrl, params.toString());
        setMsg(mode === 'holos_app' ? '已调起 Holos 客户端，等待授权返回...' : '正在前往浏览器完成 Holos 授权...');
        return;
      }

      // 3. Web Browser (clicked before pre-prepare finished): prepare URL, open new tab (never replace current page!)
      const redirectUri = resolveWebOAuthRedirectUri();
      const baseQuery = {
        client_id: cfg.client_id,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: cfg.scopes || 'openid profile email',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        client_type: 'web',
      };
      const tabParams = new URLSearchParams({ ...baseQuery, response_mode: 'web_message' });
      const redirectParams = new URLSearchParams(baseQuery);
      const tabAuthorizeUrl = `${baseUrl}/oauth2/authorize?${tabParams.toString()}`;
      const redirectAuthorizeUrl = `${baseUrl}/oauth2/authorize?${redirectParams.toString()}`;
      setPreparedWebAuth({
        baseUrl,
        clientId: cfg.client_id,
        scopes: cfg.scopes || 'openid profile email',
        redirectUri,
        state,
        verifier,
        challenge,
        tabAuthorizeUrl,
        redirectAuthorizeUrl,
      });
      saveHolosOAuthTx({ state, verifier, redirectUri, createdAt: Date.now() });
      const authTab = window.open(tabAuthorizeUrl, '_blank');
      const expectedOrigin = new URL(baseUrl).origin;
      await waitForWebTabCompletion(authTab, expectedOrigin, tabAuthorizeUrl);
    } catch (e: any) {
      setErr(e?.message || 'Holos 统一登录失败');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await api.logoutCloud();
    onAuthenticated(null);
    onClose();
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
      dialog.toast('云端文档目录信息已更新', 'success');
      await loadStorage();
    } catch (errAny: any) {
      dialog.toast('更新失败：' + (errAny.message || '未知错误'), 'error');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleDeleteDoc = async (d: CloudStorageDoc) => {
    const ok = await dialog.confirm({
      title: '删除云端文档',
      message: `确认从云端删除《${d.title}》(${formatBytes(d.size_bytes + d.versions_bytes)})？此操作不可撤销。`,
      confirmText: '删除',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteCloudDoc(d.id);
      if (editingDoc?.id === d.id) setEditingDoc(null);
      dialog.toast('已删除云端文档', 'success');
      await loadStorage();
    } catch (e: any) {
      dialog.toast(e.message || '删除失败', 'error');
    }
  };

  const handlePruneVersions = async (docId = '', title = '') => {
    const ok = await dialog.confirm({
      title: '清理历史版本快照',
      message: docId
        ? `确认清空《${title}》的所有历史版本快照以释放云端配额？（当前正文不受影响）`
        : '确认清空云端所有文档的历史版本快照以释放空间？（所有文档当前正文不受影响）',
      confirmText: '确认清理',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await api.pruneCloudVersions(docId);
      applyStorageOverview(res.storage);
      dialog.toast(`已清理 ${res.removed_count} 条快照，释放 ${formatBytes(res.freed_bytes)}`, 'success');
    } catch (e: any) {
      dialog.toast(e.message || '清理快照失败', 'error');
    }
  };

  const handleRenameBookGroup = async (bookId: string, oldGroup: string) => {
    const next = await dialog.prompt({
      title: '重命名目录分组',
      message: `请输入原分组「${oldGroup}」的新名称（留空可取消分组）：`,
      defaultValue: oldGroup,
    });
    if (next === null || next.trim() === oldGroup) return;
    try {
      await api.renameCloudBookGroup(bookId, oldGroup, next.trim());
      dialog.toast('分组已更新', 'success');
      await loadStorage();
    } catch (e: any) {
      dialog.toast(e.message || '重命名分组失败', 'error');
    }
  };

  const handleDeleteBook = async (bookId: string, title: string, docCount: number) => {
    const ok = await dialog.confirm({
      title: '删除云端书籍',
      message: docCount > 0
        ? `书籍《${title}》内含 ${docCount} 篇云端文档。确认删除书籍并一并删除内部文档？`
        : `确认删除空书籍《${title}》？`,
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteCloudBook(bookId, docCount > 0);
      dialog.toast('书籍已删除', 'success');
      await loadStorage();
    } catch (e: any) {
      dialog.toast(e.message || '删除书籍失败', 'error');
    }
  };

  const handleCreateDir = async () => {
    const name = await dialog.prompt({
      title: `在 ${fileScope}/${currentDir || '根目录'} 新建文件夹`,
      message: '请输入新文件夹名称：',
      placeholder: '例如: notes',
    });
    if (!name || !name.trim()) return;
    const target = currentDir ? `${currentDir}/${name.trim()}` : name.trim();
    try {
      const ov = await api.createCloudStorageDir(fileScope, target);
      applyStorageOverview(ov);
      dialog.toast('文件夹已创建', 'success');
    } catch (e: any) {
      dialog.toast(e.message || '创建文件夹失败', 'error');
    }
  };

  const handleUploadToDir = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const f of Array.from(files)) {
      try {
        const ov = await api.uploadCloudStorageFile(f, fileScope, currentDir);
        applyStorageOverview(ov);
        dialog.toast(`已上传 ${f.name}`, 'success');
      } catch (e: any) {
        dialog.toast(`上传 ${f.name} 失败：${e.message || '超出配额或网络异常'}`, 'error');
      }
    }
    if (uploadInputRef.current) uploadInputRef.current.value = '';
  };

  const handleMoveOrRenameFile = async (item: CloudStorageFile) => {
    const next = await dialog.prompt({
      title: item.is_dir ? '重命名/移动文件夹' : '重命名/移动文件',
      message: `当前路径：${item.scope}/${item.rel_path}\n可修改文件名或相对路径（如 subdir/newname）：`,
      defaultValue: item.rel_path,
    });
    if (!next || !next.trim() || next.trim() === item.rel_path) return;
    try {
      const ov = await api.moveCloudStorageFile(item.scope, item.rel_path, next.trim(), item.scope);
      applyStorageOverview(ov);
      dialog.toast('路径已更新', 'success');
    } catch (e: any) {
      dialog.toast(e.message || '移动或重命名失败', 'error');
    }
  };

  const handleDeleteFile = async (item: CloudStorageFile) => {
    const ok = await dialog.confirm({
      title: item.is_dir ? '删除文件夹' : '删除云端文件',
      message: item.is_dir
        ? `确认删除文件夹「${item.scope}/${item.rel_path}」及其内部全部内容？`
        : `确认删除文件「${item.name}」(${formatBytes(item.size_bytes)})？`,
      confirmText: '删除',
      danger: true,
    });
    if (!ok) return;
    try {
      const ov = await api.deleteCloudStorageFile(item.scope, item.rel_path);
      applyStorageOverview(ov);
      dialog.toast('已删除并释放云端空间', 'success');
    } catch (e: any) {
      dialog.toast(e.message || '删除失败', 'error');
    }
  };

  const handleClearScope = async (scope: 'uploads' | 'artifacts') => {
    const scopeLabel = scope === 'uploads' ? '上传目录 (uploads)' : '产物目录 (artifacts)';
    const ok = await dialog.confirm({
      title: `一键清空${scope === 'uploads' ? '上传目录' : '产物目录'}`,
      message: `确认一键清空云端「${scopeLabel}」内的全部文件与子文件夹以释放空间？此操作不可撤销。`,
      confirmText: '确认清空',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await api.clearCloudStorageScope(scope);
      setCurrentDir('');
      applyStorageOverview(res.storage);
      dialog.toast(`已清空 ${scopeLabel}（清理 ${res.removed_count} 项，释放 ${formatBytes(res.freed_bytes)}）`, 'success');
    } catch (e: any) {
      dialog.toast(e.message || '清空目录失败', 'error');
    }
  };

  const effectiveUser = overview?.user || user;
  const bd = overview?.breakdown;
  const usedBytes = bd ? bd.total_bytes : effectiveUser?.used_bytes || 0;
  const quotaBytes = bd ? bd.quota_bytes : effectiveUser?.quota_bytes || 64 * 1024 * 1024;
  const quotaPct = effectiveUser ? Math.min(100, Math.round((usedBytes / Math.max(1, quotaBytes)) * 100)) : 0;
  const membership = effectiveUser?.membership;
  const currentTier = membership?.current_tier;
  const memStats = membership?.stats;
  const toolLimit = currentTier?.daily_tool_limit ?? 500;
  const todayTools = memStats?.today_tool_calls ?? 0;
  const toolPct = toolLimit > 0 ? Math.min(100, Math.round((todayTools / toolLimit) * 100)) : 100;

  const toggleBookCollapsed = (bookId: string) => {
    setCollapsedBookIds((prev) => ({ ...prev, [bookId]: !prev[bookId] }));
  };

  const filteredDocs = useMemo(() => {
    const list = overview?.docs || [];
    const q = kbFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.path.toLowerCase().includes(q) ||
        (d.group_name || '').toLowerCase().includes(q),
    );
  }, [overview?.docs, kbFilter]);

  const scopeFiles = useMemo(() => {
    const all = overview?.files || [];
    return all.filter((f) => f.scope === fileScope && (f.dir || '') === currentDir);
  }, [overview?.files, fileScope, currentDir]);

  const hasCurrentScopeItems = useMemo(() => {
    return (overview?.files || []).some((f) => f.scope === fileScope);
  }, [overview?.files, fileScope]);

  const breadcrumbs = currentDir ? currentDir.split('/').filter(Boolean) : [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card cloud-storage-modal"
        style={{ maxWidth: user ? 780 : 440, maxHeight: '90dvh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexShrink: 0 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cloud size={18} color="var(--accent)" /> {user ? '云端账户与存储空间' : '云端账户'}
          </h3>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {user && (
              <button className="btn btn-icon" title="刷新空间详情" disabled={loadingStorage} onClick={() => void loadStorage()}>
                <RefreshCw size={15} className={loadingStorage ? 'spin' : ''} />
              </button>
            )}
            <button className="btn btn-icon" onClick={onClose} title="关闭">
              <X size={16} />
            </button>
          </div>
        </div>

        {user ? (
          <div className="cloud-storage-body">
            {/* Account + Quota Overview */}
            <div className="msg-bubble" style={{ alignSelf: 'stretch' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {effectiveUser?.avatar_url ? (
                    <img
                      src={effectiveUser.avatar_url}
                      alt={effectiveUser.display_name || effectiveUser.username || '头像'}
                      style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border)' }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '50%',
                        background: 'var(--accent)',
                        color: 'var(--accent-ink)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: 15,
                      }}
                    >
                      {(effectiveUser?.display_name || effectiveUser?.username || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>{effectiveUser?.display_name || effectiveUser?.username || effectiveUser?.email}</span>
                      {effectiveUser?.username && effectiveUser?.display_name && effectiveUser.display_name !== effectiveUser.username && (
                        <span className="badge mono" style={{ fontSize: 10.5 }}>@{effectiveUser.username}</span>
                      )}
                      <span className="badge badge-ok" style={{ fontSize: 10.5 }}>Holos 统一账号</span>
                      {currentTier && (
                        <span className="tier-pill">{currentTier.full_name}</span>
                      )}
                    </div>
                    {effectiveUser?.email && (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>邮箱：{effectiveUser.email}</div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <a
                    className="btn btn-sm"
                    href={holosBaseUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="打开 Holos 统一账号管理台"
                  >
                    <ExternalLink size={13} /> 管理账号
                  </a>
                  <button className="btn btn-sm btn-danger" onClick={() => void handleLogout()}>
                    <LogOut size={13} /> 退出登录
                  </button>
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                  <span>总配额占用</span>
                  <strong>
                    {formatMB(usedBytes)} MB / {formatMB(quotaBytes)} MB ({quotaPct}%)
                  </strong>
                </div>
                <div className="quota-bar-track">
                  {bd ? (
                    <>
                      <div className="quota-seg docs" style={{ width: `${(bd.docs_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`文档正文: ${formatBytes(bd.docs_bytes)}`} />
                      <div className="quota-seg versions" style={{ width: `${(bd.versions_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`历史快照: ${formatBytes(bd.versions_bytes)}`} />
                      <div className="quota-seg uploads" style={{ width: `${(bd.uploads_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`上传附件: ${formatBytes(bd.uploads_bytes)}`} />
                      <div className="quota-seg artifacts" style={{ width: `${(bd.artifacts_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`导出产物: ${formatBytes(bd.artifacts_bytes)}`} />
                      <div className="quota-seg books" style={{ width: `${(bd.books_bytes / Math.max(1, quotaBytes)) * 100}%` }} title={`书籍信息: ${formatBytes(bd.books_bytes)}`} />
                    </>
                  ) : (
                    <div
                      style={{
                        width: `${quotaPct}%`,
                        height: '100%',
                        background: quotaPct > 85 ? 'var(--danger)' : 'var(--accent)',
                      }}
                    />
                  )}
                </div>

                {bd && (
                  <div className="quota-breakdown-grid">
                    <span className="quota-pill"><i className="dot docs" />文档正文 {bd.doc_count} 篇 ({formatBytes(bd.docs_bytes)})</span>
                    <span className="quota-pill"><i className="dot versions" />历史快照 {bd.version_count} 份 ({formatBytes(bd.versions_bytes)})</span>
                    <span className="quota-pill"><i className="dot uploads" />上传目录 {bd.upload_count} 项 ({formatBytes(bd.uploads_bytes)})</span>
                    <span className="quota-pill"><i className="dot artifacts" />产物目录 {bd.artifact_count} 项 ({formatBytes(bd.artifacts_bytes)})</span>
                  </div>
                )}

                {membership && currentTier && memStats && (
                  <div className="tier-summary-box">
                    <div className="tier-summary-top">
                      <div className="tier-summary-metrics">
                        <span className="tier-stat-chip">
                          当前会员：<strong>{currentTier.full_name}</strong>
                        </span>
                        <span className="tier-stat-chip">
                          今日工具调用：<strong>{todayTools}</strong> / {toolLimit < 0 ? '无限制' : `${toolLimit} 次`}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setShowAllTiers((v) => !v)}
                      >
                        {showAllTiers ? '收起套餐特权 ▴' : '会员套餐与解锁进度 ▾'}
                      </button>
                    </div>
                    {toolLimit > 0 && (
                      <div className="tier-tool-bar-track">
                        <div
                          className="tier-tool-bar-fill"
                          style={{
                            width: `${toolPct}%`,
                            background: toolPct >= 90 ? 'var(--danger)' : 'var(--accent)',
                          }}
                        />
                      </div>
                    )}
                    <div className="tier-progress-strip">
                      <span>累计登录 <b>{memStats.login_days}</b> 天</span>
                      <span>累计编辑 <b>{memStats.edited_chars_total.toLocaleString()}</b> 字</span>
                      <span>已共享书籍 <b>{memStats.shared_books_total}</b> 本 / 文档 <b>{memStats.shared_docs_total}</b> 篇 / <b>{memStats.shared_chars_total.toLocaleString()}</b> 字</span>
                    </div>

                    {showAllTiers && (
                      <div className="tier-matrix">
                        {membership.tiers.map((tier) => (
                          <div
                            key={tier.id}
                            className={`tier-row ${tier.current ? 'is-current' : tier.unlocked ? 'is-unlocked' : 'is-locked'}`}
                          >
                            <div className="tier-row-main">
                              <div className="tier-row-title">
                                <strong>{tier.full_name}</strong>
                                <span className={`tier-row-badge ${tier.current ? 'current' : tier.unlocked ? 'unlocked' : ''}`}>
                                  {tier.current ? '当前生效' : tier.unlocked ? '已解锁' : '未解锁'}
                                </span>
                              </div>
                              <div className="tier-row-rule">{tier.unlock_rule}</div>
                            </div>
                            <div className="tier-row-perks mono">
                              <span>{Math.round(tier.storage_bytes / (1024 * 1024)) >= 1024 ? `${(tier.storage_bytes / (1024 * 1024 * 1024)).toFixed(0)} GB` : `${Math.round(tier.storage_bytes / (1024 * 1024))} MB`} 空间</span>
                              <span>{tier.daily_tool_limit < 0 ? '日工具调用无限制' : `日工具调用 ${tier.daily_tool_limit} 次`}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {storageErr && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{storageErr}</div>}

            {/* Explorer Tabs */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className={`btn btn-sm ${storageTab === 'kb' ? 'btn-primary' : ''}`}
                  onClick={() => setStorageTab('kb')}
                >
                  <BookOpen size={13} /> 知识库目录 ({overview?.docs.length ?? 0})
                </button>
                <button
                  className={`btn btn-sm ${storageTab === 'files' ? 'btn-primary' : ''}`}
                  onClick={() => setStorageTab('files')}
                >
                  <Folder size={13} /> 云端文件目录 ({overview?.files.filter((f) => !f.is_dir).length ?? 0})
                </button>
              </div>
              {bd && bd.version_count > 0 && (
                <button className="btn btn-sm" onClick={() => void handlePruneVersions()} title="清空所有文档历史快照以释放空间">
                  <History size={13} /> 清理全部快照 ({formatBytes(bd.versions_bytes)})
                </button>
              )}
            </div>

            {/* Tab 1: Knowledge Base Directory Tree */}
            {storageTab === 'kb' && (
              <div className="storage-explorer-box">
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    className="input"
                    value={kbFilter}
                    onChange={(e) => setKbFilter(e.target.value)}
                    placeholder="按书名、分组、标题或路径过滤..."
                  />
                </div>

                {editingDoc && (
                  <form onSubmit={saveEditedDoc} className="storage-edit-drawer">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 12.5 }}>编辑云端文档目录与路径</strong>
                      <button type="button" className="btn btn-sm" onClick={() => setEditingDoc(null)}>取消</button>
                    </div>
                    <div className="form-grid-2">
                      <div>
                        <label className="storage-label">所属书籍</label>
                        <select
                          className="select"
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
                        </select>
                      </div>
                      <div>
                        <label className="storage-label">分组目录</label>
                        <input
                          className="input"
                          value={editGroup}
                          disabled={!editBookId}
                          onChange={(e) => setEditGroup(e.target.value)}
                          placeholder={editBookId ? '输入或清空分组名' : '需先选择书籍'}
                        />
                      </div>
                      <div>
                        <label className="storage-label">文档标题</label>
                        <input className="input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
                      </div>
                      <div>
                        <label className="storage-label">逻辑文件路径</label>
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

                <div className="storage-list-scroll">
                  {(overview?.books || []).map((b) => {
                    const bDocs = filteredDocs.filter((d) => d.book_id === b.id);
                    if (kbFilter.trim() && bDocs.length === 0 && !b.title.toLowerCase().includes(kbFilter.trim().toLowerCase())) {
                      return null;
                    }
                    const groupNames = Array.from(new Set(bDocs.map((d) => d.group_name || '')));
                    const isCollapsed = !!collapsedBookIds[b.id] && !kbFilter.trim();
                    return (
                      <div key={b.id} className="storage-book-section">
                        <div className="storage-book-head">
                          <button
                            type="button"
                            className="storage-book-toggle"
                            onClick={() => toggleBookCollapsed(b.id)}
                          >
                            <span className="storage-caret">{isCollapsed ? '▸' : '▾'}</span>
                            <BookOpen size={14} color="var(--accent)" />
                            <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.title}</strong>
                            <span className="badge mono" style={{ fontSize: 10.5 }}>{b.doc_count} 篇 · {formatBytes(b.total_bytes)}</span>
                          </button>
                          <button
                            className="btn btn-sm btn-danger"
                            onClick={() => void handleDeleteBook(b.id, b.title, b.doc_count)}
                            title="删除书籍"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>

                        {!isCollapsed && (
                          bDocs.length === 0 ? (
                            <div className="storage-empty-row">此书籍下暂无匹配文档</div>
                          ) : (
                            groupNames.map((gName) => {
                              const gDocs = bDocs.filter((d) => (d.group_name || '') === gName);
                              return (
                                <div key={gName || '__ungrouped__'} className="storage-group-block">
                                  {gName && (
                                    <div className="storage-group-row">
                                      <span><Folder size={12} /> {gName}</span>
                                      <button className="btn btn-sm" onClick={() => void handleRenameBookGroup(b.id, gName)}>
                                        <Edit3 size={11} /> 改组名
                                      </button>
                                    </div>
                                  )}
                                  {gDocs.map((d) => (
                                    <div key={d.id} className="storage-item-row">
                                      <div style={{ minWidth: 0, flex: 1 }}>
                                        <div className="storage-item-title">
                                          <FileText size={13} /> {d.title}
                                        </div>
                                        <div className="storage-item-meta mono">
                                          {d.path} · 正文 {formatBytes(d.size_bytes)}
                                          {d.version_count > 0 ? ` · 快照 ${d.version_count} (${formatBytes(d.versions_bytes)})` : ''}
                                        </div>
                                      </div>
                                      <div className="storage-row-actions">
                                        {onOpenDoc && (
                                          <button
                                            className="btn btn-sm"
                                            title="在编辑器中打开"
                                            onClick={() => {
                                              onOpenDoc(d.id);
                                              onClose();
                                            }}
                                          >
                                            <ExternalLink size={12} />
                                          </button>
                                        )}
                                        <button className="btn btn-sm" title="编辑路径与分组" onClick={() => startEditDoc(d)}>
                                          <Edit3 size={12} />
                                        </button>
                                        {d.version_count > 0 && (
                                          <button
                                            className="btn btn-sm"
                                            title="清理历史快照"
                                            onClick={() => void handlePruneVersions(d.id, d.title)}
                                          >
                                            <History size={12} />
                                          </button>
                                        )}
                                        <button className="btn btn-sm btn-danger" title="删除文档" onClick={() => void handleDeleteDoc(d)}>
                                          <Trash2 size={12} />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              );
                            })
                          )
                        )}
                      </div>
                    );
                  })}

                  {filteredDocs.some((d) => !d.book_id) && (
                    <div className="storage-book-section">
                      <div className="storage-book-head">
                        <strong>未归属书籍文档</strong>
                      </div>
                      {filteredDocs
                        .filter((d) => !d.book_id)
                        .map((d) => (
                          <div key={d.id} className="storage-item-row">
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className="storage-item-title">
                                <FileText size={13} /> {d.title}
                              </div>
                              <div className="storage-item-meta mono">
                                {d.path} · {formatBytes(d.size_bytes + d.versions_bytes)}
                              </div>
                            </div>
                            <div className="storage-row-actions">
                              {onOpenDoc && (
                                <button
                                  className="btn btn-sm"
                                  title="打开编辑"
                                  onClick={() => {
                                    onOpenDoc(d.id);
                                    onClose();
                                  }}
                                >
                                  <ExternalLink size={12} />
                                </button>
                              )}
                              <button className="btn btn-sm" title="归类或改路径" onClick={() => startEditDoc(d)}>
                                <Edit3 size={12} />
                              </button>
                              <button className="btn btn-sm btn-danger" title="删除" onClick={() => void handleDeleteDoc(d)}>
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}

                  {!loadingStorage && (overview?.docs.length ?? 0) === 0 && (overview?.books.length ?? 0) === 0 && (
                    <div className="storage-empty-row">云端知识库暂无书籍与文档</div>
                  )}
                </div>
              </div>
            )}

            {/* Tab 2: Cloud Disk File & Directory Manager */}
            {storageTab === 'files' && (
              <div className="storage-explorer-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className={`btn btn-sm ${fileScope === 'uploads' ? 'btn-primary' : ''}`}
                      onClick={() => { setFileScope('uploads'); setCurrentDir(''); }}
                    >
                      uploads (上传目录)
                    </button>
                    <button
                      className={`btn btn-sm ${fileScope === 'artifacts' ? 'btn-primary' : ''}`}
                      onClick={() => { setFileScope('artifacts'); setCurrentDir(''); }}
                    >
                      artifacts (产物目录)
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button className="btn btn-sm" onClick={() => void handleCreateDir()}>
                      <FolderPlus size={13} /> 新建文件夹
                    </button>
                    <button className="btn btn-sm btn-primary" onClick={() => uploadInputRef.current?.click()}>
                      <Upload size={13} /> 上传文件
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      disabled={!hasCurrentScopeItems}
                      onClick={() => void handleClearScope(fileScope)}
                      title={fileScope === 'uploads' ? '一键清空上传目录' : '一键清空产物目录'}
                    >
                      <Trash2 size={13} /> 一键清空
                    </button>
                    <input
                      ref={uploadInputRef}
                      type="file"
                      multiple
                      style={{ display: 'none' }}
                      onChange={(e) => void handleUploadToDir(e.target.files)}
                    />
                  </div>
                </div>

                {/* Directory breadcrumbs */}
                <div className="storage-breadcrumb">
                  {currentDir && (
                    <button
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
                  <button className="crumb-btn mono" onClick={() => setCurrentDir('')}>
                    /{fileScope}
                  </button>
                  {breadcrumbs.map((seg, idx) => {
                    const target = breadcrumbs.slice(0, idx + 1).join('/');
                    return (
                      <React.Fragment key={target}>
                        <span>/</span>
                        <button className="crumb-btn mono" onClick={() => setCurrentDir(target)}>
                          {seg}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>

                <div className="storage-list-scroll">
                  {scopeFiles.length === 0 ? (
                    <div className="storage-empty-row">当前目录为空</div>
                  ) : (
                    scopeFiles.map((item) => (
                      <div key={`${item.scope}:${item.rel_path}`} className="storage-item-row">
                        <div
                          style={{ minWidth: 0, flex: 1, cursor: item.is_dir ? 'pointer' : 'default' }}
                          onClick={() => {
                            if (item.is_dir) setCurrentDir(item.rel_path);
                          }}
                        >
                          <div className="storage-item-title">
                            {item.is_dir ? <Folder size={14} color="var(--accent)" /> : <FileText size={14} />}
                            <span>{item.name}</span>
                          </div>
                          <div className="storage-item-meta mono">
                            {item.is_dir ? '文件夹' : formatBytes(item.size_bytes)} · {new Date(item.modified_at).toLocaleString()}
                          </div>
                        </div>
                        <div className="storage-row-actions">
                          {!item.is_dir && (
                            <a
                              className="btn btn-sm"
                              href={api.getCloudStorageDownloadUrl(item.scope, item.rel_path, true)}
                              target="_blank"
                              rel="noreferrer"
                              title="下载文件"
                            >
                              <Download size={12} />
                            </a>
                          )}
                          <button className="btn btn-sm" title="重命名/移动" onClick={() => void handleMoveOrRenameFile(item)}>
                            <Edit3 size={12} />
                          </button>
                          <button className="btn btn-sm btn-danger" title="删除" onClick={() => void handleDeleteFile(item)}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 4 }}>
            <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
                <ShieldCheck size={17} color="var(--accent)" />
                <span>Holos 统一身份认证（三端通行）</span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                使用月印万川 Holos 账号一键登录 Logos，自动关联您在云端的个人知识库书籍、文档版本与个人加密模型配置。
              </div>
            </div>

            {err && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}
            {msg && <div style={{ color: 'var(--ok)', fontSize: 12.5 }}>{msg}</div>}

            <button
              className="btn btn-primary"
              type="button"
              disabled={busy}
              onClick={() => void handleHolosLogin()}
              style={{ justifyContent: 'center', padding: '10px 16px', fontSize: 14 }}
            >
              {busy ? <RefreshCw size={15} className="spin" /> : <ShieldCheck size={15} />}
              <span>{busy ? '正在等待新标签页完成授权...' : '通过 Holos 统一登录 / 注册'}</span>
            </button>

            {manualTabUrl && (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <a
                  href={manualTabUrl}
                  target="_blank"
                  rel="opener"
                  style={{ fontSize: 12.5, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  点此在新标签页打开 Holos 授权页 <ExternalLink size={12} />
                </a>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <a
                href={`${holosBaseUrl}/app/#/register`}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                还没有 Holos 账号？前往 Holos 注册 <ExternalLink size={11} />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
