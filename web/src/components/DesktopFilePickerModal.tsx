import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  File as FileIcon,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Home,
  Image as ImageIcon,
  Music,
  Monitor,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import {
  DesktopFilePickerRequest,
  DesktopPickerEntry,
  DesktopPickerRoot,
  getDesktopPickerApp,
  parseAcceptExtensions,
  resolveActiveDesktopPicker,
  subscribeDesktopFilePicker,
} from '../utils/desktopFilePicker';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatModTime(ms: number): string {
  if (!ms || ms <= 0) return '';
  try {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

function getSep(p: string): string {
  return p.includes('\\') || /^[A-Za-z]:/.test(p) ? '\\' : '/';
}

function joinLocalPath(dir: string, name: string): string {
  const sep = getSep(dir);
  const cleanDir = dir.endsWith(sep) ? dir : dir + sep;
  return cleanDir + name;
}

function splitBreadcrumbs(dir: string): { label: string; path: string }[] {
  if (!dir) return [];
  const sep = getSep(dir);
  if (sep === '\\') {
    const match = /^([A-Za-z]:\\?)(.*)$/.exec(dir);
    if (!match) return [{ label: dir, path: dir }];
    const root = match[1].endsWith('\\') ? match[1] : match[1] + '\\';
    const rest = match[2].split('\\').filter(Boolean);
    const crumbs = [{ label: match[1].replace(/\\$/, ''), path: root }];
    let acc = root;
    for (const seg of rest) {
      acc = joinLocalPath(acc, seg);
      crumbs.push({ label: seg, path: acc });
    }
    return crumbs;
  }
  const rest = dir.split('/').filter(Boolean);
  const crumbs = [{ label: '/', path: '/' }];
  let acc = '/';
  for (const seg of rest) {
    acc = acc === '/' ? `/${seg}` : `${acc}/${seg}`;
    crumbs.push({ label: seg, path: acc });
  }
  return crumbs;
}

function rootIcon(id: string, kind: 'quick' | 'drive') {
  if (kind === 'drive') return <HardDrive size={14} />;
  switch (id) {
    case 'desktop':
      return <Monitor size={14} />;
    case 'downloads':
      return <Download size={14} />;
    case 'documents':
      return <FileText size={14} />;
    case 'pictures':
      return <ImageIcon size={14} />;
    case 'music':
      return <Music size={14} />;
    default:
      return <Home size={14} />;
  }
}

function entryIcon(entry: DesktopPickerEntry) {
  if (entry.isDir) return <Folder size={16} className="dfp-ico-folder" />;
  const ext = (entry.ext || '').toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.avif'].includes(ext)) {
    return <FileImage size={16} className="dfp-ico-img" />;
  }
  if (['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac', '.webm', '.opus'].includes(ext)) {
    return <FileAudio size={16} className="dfp-ico-media" />;
  }
  if (['.mp4', '.mov', '.mkv', '.avi'].includes(ext)) {
    return <Film size={16} className="dfp-ico-media" />;
  }
  if (['.xls', '.xlsx', '.csv'].includes(ext)) {
    return <FileSpreadsheet size={16} className="dfp-ico-sheet" />;
  }
  if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(ext)) {
    return <FileArchive size={16} className="dfp-ico-arc" />;
  }
  if (['.js', '.ts', '.tsx', '.jsx', '.go', '.py', '.json', '.xml', '.yaml', '.yml', '.html', '.css', '.md', '.tex'].includes(ext)) {
    return <FileCode size={16} className="dfp-ico-code" />;
  }
  if (['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.log'].includes(ext)) {
    return <FileText size={16} className="dfp-ico-doc" />;
  }
  return <FileIcon size={16} className="dfp-ico-generic" />;
}

export const DesktopFilePickerModal: React.FC = () => {
  const { tx } = useI18n();
  const [req, setReq] = useState<DesktopFilePickerRequest | null>(null);
  const [roots, setRoots] = useState<DesktopPickerRoot[]>([]);
  const [currentDir, setCurrentDir] = useState('');
  const [parentDir, setParentDir] = useState('');
  const [entries, setEntries] = useState<DesktopPickerEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [search, setSearch] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [filterEnabled, setFilterEnabled] = useState(true);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [editingPath, setEditingPath] = useState(false);
  const [pathDraft, setPathDraft] = useState('');
  const [saveName, setSaveName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [confirmOverwrite, setConfirmOverwrite] = useState<string | null>(null);
  const lastDirRef = useRef('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const saveInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribeDesktopFilePicker((next) => {
      setReq(next);
    });
  }, []);

  const acceptInfo = useMemo(() => parseAcceptExtensions(req?.accept), [req?.accept]);

  const loadDirectory = useCallback(
    async (targetPath: string, opts?: { pushHistory?: boolean; hidden?: boolean }) => {
      const app = getDesktopPickerApp();
      if (!app || typeof app.ListLocalDir !== 'function') return;
      setLoading(true);
      setErrorMsg('');
      setConfirmOverwrite(null);
      try {
        const res = await app.ListLocalDir(targetPath, opts?.hidden ?? showHidden);
        const cur = String(res?.currentPath || targetPath || '');
        const par = String(res?.parentPath || '');
        const list = Array.isArray(res?.entries) ? (res.entries as DesktopPickerEntry[]) : [];
        if (res?.error) {
          setErrorMsg(String(res.error));
        }
        setCurrentDir(cur);
        setPathDraft(cur);
        setParentDir(par);
        setEntries(list);
        setSelectedPaths([]);
        setFocusedIdx(-1);
        lastDirRef.current = cur;
        if (opts?.pushHistory !== false && cur) {
          setHistory((prev) => {
            const trimmed = prev.slice(0, historyIdx + 1);
            if (trimmed[trimmed.length - 1] === cur) return trimmed;
            const next = [...trimmed, cur];
            setHistoryIdx(next.length - 1);
            return next;
          });
        }
      } catch (err: any) {
        setErrorMsg(err?.message || tx('读取目录失败', 'Failed to list directory'));
      } finally {
        setLoading(false);
      }
    },
    [historyIdx, showHidden, tx],
  );

  useEffect(() => {
    if (!req) return;
    const app = getDesktopPickerApp();
    if (!app || typeof app.ListLocalRoots !== 'function') {
      resolveActiveDesktopPicker(null);
      return;
    }
    setSearch('');
    setErrorMsg('');
    setCreatingFolder(false);
    setNewFolderName('');
    setConfirmOverwrite(null);
    setEditingPath(false);
    setFilterEnabled(Boolean(req.accept && acceptInfo.exts.size > 0));
    setSaveName(req.mode === 'save' ? req.defaultFilename || 'logos_export.bin' : '');
    setHistory([]);
    setHistoryIdx(-1);

    let alive = true;
    void (async () => {
      try {
        const res = await app.ListLocalRoots();
        if (!alive) return;
        const rList = Array.isArray(res?.roots) ? (res.roots as DesktopPickerRoot[]) : [];
        setRoots(rList);
        const startDir = lastDirRef.current || String(res?.defaultDir || rList[0]?.path || '');
        if (startDir) {
          await loadDirectory(startDir, { pushHistory: true, hidden: false });
          setShowHidden(false);
        }
      } catch (err: any) {
        if (alive) setErrorMsg(err?.message || tx('无法读取磁盘列表', 'Failed to read local drives'));
      }
    })();

    const t = window.setTimeout(() => {
      if (req.mode === 'save') {
        saveInputRef.current?.focus();
        saveInputRef.current?.select();
      } else {
        searchInputRef.current?.focus();
      }
    }, 60);

    return () => {
      alive = false;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req?.id]);

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (q && !e.name.toLowerCase().includes(q)) return false;
      if (e.isDir) return true;
      if (req?.mode === 'open' && filterEnabled && acceptInfo.exts.size > 0) {
        return acceptInfo.exts.has((e.ext || '').toLowerCase());
      }
      return true;
    });
  }, [entries, search, req?.mode, filterEnabled, acceptInfo.exts]);

  const handleCancel = useCallback(() => {
    resolveActiveDesktopPicker(null);
  }, []);

  const handleConfirmSave = useCallback(
    async (bypassOverwrite = false) => {
      if (!req || !currentDir) return;
      let name = saveName.trim();
      if (!name) {
        setErrorMsg(tx('请输入文件名', 'Please enter a file name'));
        return;
      }
      if (/[<>:"/\\|?*]/.test(name)) {
        setErrorMsg(tx('文件名包含非法字符', 'File name contains invalid characters'));
        return;
      }
      const defExtMatch = req.defaultFilename?.match(/(\.[A-Za-z0-9]{1,10})$/);
      if (defExtMatch && !/\.[A-Za-z0-9]{1,10}$/.test(name)) {
        name += defExtMatch[1];
      }
      const fullPath = joinLocalPath(currentDir, name);
      if (!bypassOverwrite) {
        const app = getDesktopPickerApp();
        if (typeof app?.StatLocalPath === 'function') {
          try {
            const st = await app.StatLocalPath(fullPath);
            if (st?.exists && !st?.isDir) {
              setConfirmOverwrite(fullPath);
              return;
            }
          } catch {}
        }
      }
      resolveActiveDesktopPicker([fullPath]);
    },
    [req, currentDir, saveName, tx],
  );

  const handleConfirmOpen = useCallback(() => {
    if (!req) return;
    if (selectedPaths.length === 0) return;
    resolveActiveDesktopPicker(selectedPaths);
  }, [req, selectedPaths]);

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name || !currentDir) return;
    const app = getDesktopPickerApp();
    if (typeof app?.CreateLocalDir !== 'function') return;
    const res = await app.CreateLocalDir(currentDir, name);
    if (res?.error) {
      setErrorMsg(String(res.error));
      return;
    }
    setCreatingFolder(false);
    setNewFolderName('');
    await loadDirectory(currentDir, { pushHistory: false });
  };

  const handleEntryClick = (entry: DesktopPickerEntry, idx: number, ev: React.MouseEvent) => {
    setFocusedIdx(idx);
    if (entry.isDir) {
      setSelectedPaths([]);
      return;
    }
    if (req?.mode === 'save') {
      setSaveName(entry.name);
      setSelectedPaths([entry.path]);
      return;
    }
    if (req?.multiple && (ev.ctrlKey || ev.metaKey)) {
      setSelectedPaths((prev) =>
        prev.includes(entry.path) ? prev.filter((p) => p !== entry.path) : [...prev, entry.path],
      );
      return;
    }
    if (req?.multiple && ev.shiftKey && focusedIdx >= 0) {
      const lo = Math.min(focusedIdx, idx);
      const hi = Math.max(focusedIdx, idx);
      const range = visibleEntries
        .slice(lo, hi + 1)
        .filter((x) => !x.isDir)
        .map((x) => x.path);
      setSelectedPaths(range);
      return;
    }
    setSelectedPaths([entry.path]);
  };

  const handleEntryDoubleClick = (entry: DesktopPickerEntry) => {
    if (entry.isDir) {
      void loadDirectory(entry.path, { pushHistory: true });
      return;
    }
    if (req?.mode === 'save') {
      setSaveName(entry.name);
      void handleConfirmSave(false);
    } else {
      resolveActiveDesktopPicker([entry.path]);
    }
  };

  useEffect(() => {
    if (!req) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (confirmOverwrite) {
          setConfirmOverwrite(null);
        } else if (creatingFolder) {
          setCreatingFolder(false);
        } else if (editingPath) {
          setEditingPath(false);
        } else {
          handleCancel();
        }
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea';
      if (inInput) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIdx((prev) => {
          const next = Math.min(visibleEntries.length - 1, prev + 1);
          const item = visibleEntries[next];
          if (item && !item.isDir && req.mode === 'open') setSelectedPaths([item.path]);
          return next;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIdx((prev) => {
          const next = Math.max(0, prev - 1);
          const item = visibleEntries[next];
          if (item && !item.isDir && req.mode === 'open') setSelectedPaths([item.path]);
          return next;
        });
      } else if (e.key === 'Enter' && focusedIdx >= 0 && visibleEntries[focusedIdx]) {
        e.preventDefault();
        handleEntryDoubleClick(visibleEntries[focusedIdx]);
      } else if (e.key === 'Backspace' && parentDir) {
        e.preventDefault();
        void loadDirectory(parentDir, { pushHistory: true });
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req, visibleEntries, focusedIdx, parentDir, confirmOverwrite, creatingFolder, editingPath, handleCancel, loadDirectory]);

  if (!req) return null;

  const quickRoots = roots.filter((r) => r.kind === 'quick');
  const driveRoots = roots.filter((r) => r.kind === 'drive');
  const crumbs = splitBreadcrumbs(currentDir);
  const canGoBack = historyIdx > 0;
  const canGoForward = historyIdx >= 0 && historyIdx < history.length - 1;

  return (
    <div
      className="modal-backdrop dfp-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={req.title || tx('文件选择器', 'File Picker')}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
    >
      <div className="dfp-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dfp-header">
          <div className="dfp-title">
            <FolderOpen size={17} />
            <span>{req.title || (req.mode === 'save' ? tx('选择保存位置', 'Save As') : tx('选择文件', 'Open File'))}</span>
            {req.multiple && req.mode === 'open' && (
              <span className="badge">{tx('多选', 'Multi')}</span>
            )}
          </div>
          <button
            type="button"
            className="btn btn-icon btn-sm"
            aria-label={tx('关闭', 'Close')}
            onClick={handleCancel}
          >
            <X size={16} />
          </button>
        </div>

        <div className="dfp-nav">
          <div className="dfp-nav-btns">
            <button
              type="button"
              className="btn btn-icon btn-sm"
              disabled={!canGoBack}
              title={tx('后退', 'Back')}
              onClick={() => {
                if (!canGoBack) return;
                const nextIdx = historyIdx - 1;
                setHistoryIdx(nextIdx);
                void loadDirectory(history[nextIdx], { pushHistory: false });
              }}
            >
              <ArrowLeft size={14} />
            </button>
            <button
              type="button"
              className="btn btn-icon btn-sm"
              disabled={!canGoForward}
              title={tx('前进', 'Forward')}
              onClick={() => {
                if (!canGoForward) return;
                const nextIdx = historyIdx + 1;
                setHistoryIdx(nextIdx);
                void loadDirectory(history[nextIdx], { pushHistory: false });
              }}
            >
              <ArrowRight size={14} />
            </button>
            <button
              type="button"
              className="btn btn-icon btn-sm"
              disabled={!parentDir}
              title={tx('上一级', 'Up')}
              onClick={() => parentDir && void loadDirectory(parentDir, { pushHistory: true })}
            >
              <ArrowUp size={14} />
            </button>
            <button
              type="button"
              className="btn btn-icon btn-sm"
              title={tx('刷新', 'Refresh')}
              onClick={() => currentDir && void loadDirectory(currentDir, { pushHistory: false })}
            >
              <RefreshCw size={13} className={loading ? 'spin' : ''} />
            </button>
          </div>

          <div
            className="dfp-pathbar"
            onClick={() => {
              if (!editingPath) {
                setPathDraft(currentDir);
                setEditingPath(true);
              }
            }}
          >
            {editingPath ? (
              <form
                style={{ display: 'flex', width: '100%' }}
                onSubmit={(e) => {
                  e.preventDefault();
                  setEditingPath(false);
                  if (pathDraft.trim()) void loadDirectory(pathDraft.trim(), { pushHistory: true });
                }}
              >
                <input
                  className="dfp-path-input mono"
                  autoFocus
                  value={pathDraft}
                  onChange={(e) => setPathDraft(e.target.value)}
                  onBlur={() => setEditingPath(false)}
                />
              </form>
            ) : (
              <div className="dfp-crumbs">
                {crumbs.map((c, i) => (
                  <React.Fragment key={c.path}>
                    {i > 0 && <ChevronRight size={12} className="dfp-crumb-sep" />}
                    <button
                      type="button"
                      className="dfp-crumb"
                      onClick={(e) => {
                        e.stopPropagation();
                        void loadDirectory(c.path, { pushHistory: true });
                      }}
                    >
                      {c.label}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          <div className="dfp-tools">
            <div className="dfp-search-wrap">
              <Search size={13} />
              <input
                ref={searchInputRef}
                className="dfp-search-input"
                placeholder={tx('筛选当前目录…', 'Filter...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-icon btn-sm"
              title={tx('新建文件夹', 'New folder')}
              onClick={() => {
                setCreatingFolder((v) => !v);
                setNewFolderName('');
              }}
            >
              <FolderPlus size={14} />
            </button>
            <button
              type="button"
              className={`btn btn-icon btn-sm ${showHidden ? 'btn-primary' : ''}`}
              title={showHidden ? tx('隐藏点文件', 'Hide dotfiles') : tx('显示隐藏文件', 'Show hidden')}
              onClick={() => {
                const next = !showHidden;
                setShowHidden(next);
                void loadDirectory(currentDir, { pushHistory: false, hidden: next });
              }}
            >
              {showHidden ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
          </div>
        </div>

        <div className="dfp-body">
          <aside className="dfp-sidebar">
            {quickRoots.length > 0 && (
              <div className="dfp-root-group">
                <div className="dfp-root-label">{tx('快速访问', 'Quick Access')}</div>
                {quickRoots.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`dfp-root-item ${currentDir.toLowerCase() === r.path.toLowerCase() ? 'is-active' : ''}`}
                    onClick={() => void loadDirectory(r.path, { pushHistory: true })}
                  >
                    {rootIcon(r.id, r.kind)}
                    <span>{r.label}</span>
                  </button>
                ))}
              </div>
            )}
            {driveRoots.length > 0 && (
              <div className="dfp-root-group">
                <div className="dfp-root-label">{tx('此电脑', 'Drives')}</div>
                {driveRoots.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`dfp-root-item ${currentDir.toLowerCase() === r.path.toLowerCase() ? 'is-active' : ''}`}
                    onClick={() => void loadDirectory(r.path, { pushHistory: true })}
                  >
                    {rootIcon(r.id, r.kind)}
                    <span>{r.label}</span>
                  </button>
                ))}
              </div>
            )}
          </aside>

          <div className="dfp-main">
            {creatingFolder && (
              <form
                className="dfp-new-folder"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleCreateFolder();
                }}
              >
                <FolderPlus size={14} />
                <input
                  className="input"
                  autoFocus
                  placeholder={tx('输入新文件夹名称', 'New folder name')}
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                />
                <button type="submit" className="btn btn-sm btn-primary">
                  {tx('创建', 'Create')}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => setCreatingFolder(false)}>
                  {tx('取消', 'Cancel')}
                </button>
              </form>
            )}

            {errorMsg && <div className="dfp-error">{errorMsg}</div>}

            {confirmOverwrite && (
              <div className="dfp-overwrite">
                <span>
                  {tx('目标文件已存在，是否覆盖？', 'File already exists. Overwrite?')}
                  <code className="mono" style={{ marginLeft: 6 }}>{confirmOverwrite.split(/[\\/]/).pop()}</code>
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleConfirmSave(true)}>
                    {tx('覆盖保存', 'Overwrite')}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setConfirmOverwrite(null)}>
                    {tx('取消', 'Cancel')}
                  </button>
                </div>
              </div>
            )}

            <div className="dfp-list-head">
              <span>{tx('名称', 'Name')}</span>
              <span>{tx('修改时间', 'Modified')}</span>
              <span style={{ textAlign: 'right' }}>{tx('大小', 'Size')}</span>
            </div>

            <div className="dfp-list">
              {loading && visibleEntries.length === 0 ? (
                <div className="dfp-empty">{tx('正在读取目录…', 'Loading...')}</div>
              ) : visibleEntries.length === 0 ? (
                <div className="dfp-empty">{tx('当前目录没有匹配项', 'No matching items')}</div>
              ) : (
                visibleEntries.map((entry, idx) => {
                  const selected = selectedPaths.includes(entry.path);
                  const focused = focusedIdx === idx;
                  return (
                    <button
                      key={entry.path}
                      type="button"
                      className={`dfp-row ${selected ? 'is-selected' : ''} ${focused ? 'is-focused' : ''}`}
                      onClick={(e) => handleEntryClick(entry, idx, e)}
                      onDoubleClick={() => handleEntryDoubleClick(entry)}
                    >
                      <span className="dfp-row-name">
                        {req.multiple && req.mode === 'open' && !entry.isDir && (
                          <span className={`dfp-check ${selected ? 'is-checked' : ''}`}>
                            {selected && <Check size={11} />}
                          </span>
                        )}
                        {entryIcon(entry)}
                        <span className="dfp-name-text">{entry.name}</span>
                      </span>
                      <span className="dfp-row-meta mono">{formatModTime(entry.modTimeMs)}</span>
                      <span className="dfp-row-size mono">{entry.isDir ? '—' : formatBytes(entry.sizeBytes)}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="dfp-footer">
          <div className="dfp-footer-left">
            {req.mode === 'save' ? (
              <label className="dfp-save-field">
                <span>{tx('文件名', 'File name')}</span>
                <input
                  ref={saveInputRef}
                  className="input"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleConfirmSave(false);
                    }
                  }}
                />
              </label>
            ) : (
              <div className="dfp-footer-info">
                {selectedPaths.length > 0 ? (
                  <span>
                    {req.multiple && selectedPaths.length > 1
                      ? tx(`已选择 ${selectedPaths.length} 个文件`, `${selectedPaths.length} files selected`)
                      : selectedPaths[0].split(/[\\/]/).pop()}
                  </span>
                ) : (
                  <span style={{ color: 'var(--text-faint)' }}>
                    {tx('双击文件夹打开，选择文件后确认', 'Double-click folder to open, select file to confirm')}
                  </span>
                )}
                {acceptInfo.exts.size > 0 && (
                  <button
                    type="button"
                    className={`dfp-filter-pill ${filterEnabled ? 'is-active' : ''}`}
                    onClick={() => setFilterEnabled((v) => !v)}
                    title={acceptInfo.label}
                  >
                    {filterEnabled
                      ? tx(`已筛: ${acceptInfo.label}`, `Filtered: ${acceptInfo.label}`)
                      : tx('显示所有文件', 'All files')}
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="dfp-footer-actions">
            <button type="button" className="btn" onClick={handleCancel}>
              {tx('取消', 'Cancel')}
            </button>
            {req.mode === 'save' ? (
              <button type="button" className="btn btn-primary" onClick={() => void handleConfirmSave(false)}>
                {tx('保存', 'Save')}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={selectedPaths.length === 0}
                onClick={handleConfirmOpen}
              >
                {tx('打开', 'Open')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
