import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  Calculator,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  HardDriveDownload,
  History,
  IdCard,
  LayoutGrid,
  List as ListIcon,
  Mic,
  Package,
  PenTool,
  Quote,
  RefreshCw,
  ScrollText,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import { MN_TOOL_DESCRIPTIONS } from '../i18n/mn_mong';
import { getCanonicalToolName } from '../toolbox/toolNames';
import { CloudUser, LocalToolboxPackageStatus, ToolboxCatalogItem, ToolWorkbenchTab } from '../types';
import { claimContextMenu, registerContextMenu } from '../utils/contextMenuBus';

interface Props {
  cloudUser: CloudUser | null;
  catalog: ToolboxCatalogItem[];
  localStatus: Record<string, LocalToolboxPackageStatus>;
  loading: boolean;
  onRefresh: () => void;
  onInstall: (toolId: string) => Promise<void>;
  onUninstall: (toolId: string, clearData?: boolean) => Promise<void>;
  onOpenTool: (tab: ToolWorkbenchTab) => void;
  onOpenDocs?: (item: ToolboxCatalogItem) => void;
  onRequireAuth?: () => void;
}

const VIEW_MODE_KEY = 'logos_workbench_view_mode_v1';

function getToolIcon(id: string, size = 18) {
  switch (id) {
    case 'doc_convert':
      return <FileText size={size} />;
    case 'diagram_render':
      return <PenTool size={size} />;
    case 'meta_search':
      return <Globe size={size} />;
    case 'calculator':
      return <Calculator size={size} />;
    case 'planner':
      return <CalendarDays size={size} />;
    case 'scheduler':
      return <CalendarClock size={size} />;
    case 'infovault':
      return <IdCard size={size} />;
    case 'resume':
      return <ScrollText size={size} />;
    case 'sage_quotes':
      return <Quote size={size} />;
    case 'recorder':
      return <Mic size={size} />;
    case 'quiz':
      return <ClipboardCheck size={size} />;
    case 'memory':
      return <Brain size={size} />;
    case 'teaching':
      return <GraduationCap size={size} />;
    case 'collab':
      return <Users size={size} />;
    case 'history':
      return <History size={size} />;
    default:
      return <Package size={size} />;
  }
}

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ToolboxPanel: React.FC<Props> = ({
  cloudUser,
  catalog,
  localStatus,
  loading,
  onRefresh,
  onInstall,
  onUninstall,
  onOpenTool,
  onOpenDocs,
  onRequireAuth,
}) => {
  const { tx, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem(VIEW_MODE_KEY) === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; item: ToolboxCatalogItem } | null>(null);
  const [uninstallTarget, setUninstallTarget] = useState<ToolboxCatalogItem | null>(null);
  const [clearDataOnUninstall, setClearDataOnUninstall] = useState(false);
  const touchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unregister = registerContextMenu('workbench_tool_ctx', () => setCtxMenu(null));
    const onWinClick = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    window.addEventListener('click', onWinClick);
    window.addEventListener('keydown', onKey);
    return () => {
      unregister();
      window.removeEventListener('click', onWinClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const changeViewMode = (next: 'grid' | 'list') => {
    setViewMode(next);
    try {
      localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {}
  };

  const qNorm = query.trim().toLowerCase();

  const { installedTools, uninstalledTools } = useMemo(() => {
    const historyItem: ToolboxCatalogItem = {
      id: 'history',
      name: '调用记录',
      name_en: 'History',
      category: 'core',
      description: '查看工具与自动化任务的执行历史、耗时与调用状态',
      description_en: 'Inspect execution logs, timing, and statuses for all tools',
      version: '1.0.0',
      preset: true,
      uninstallable: false,
      installed: true,
      size_bytes: 0,
      package_available: true,
    };
    const merged = catalog.some((x) => x.id === 'history') ? catalog : [...catalog, historyItem];
    const filtered = merged.filter((it) => {
      if (IS_PORTABLE_EDITION && it.requires_network) return false;
      if (!qNorm) return true;
      return `${it.id} ${it.name} ${it.name_en} ${getCanonicalToolName(it.id, 'mn-Mong')} ${it.description} ${it.description_en} ${MN_TOOL_DESCRIPTIONS[it.id] || ''}`.toLowerCase().includes(qNorm);
    });
    const sortFn = (a: ToolboxCatalogItem, b: ToolboxCatalogItem) => {
      if (a.id === 'history') return 1;
      if (b.id === 'history') return -1;
      return Number(b.preset) - Number(a.preset);
    };
    return {
      installedTools: filtered.filter((it) => it.installed).sort(sortFn),
      uninstalledTools: filtered.filter((it) => !it.installed).sort(sortFn),
    };
  }, [catalog, qNorm]);

  const triggerInstallOrAskUninstall = async (item: ToolboxCatalogItem) => {
    if (item.preset) return;
    if (!IS_PORTABLE_EDITION && !cloudUser && !item.installed) {
      onRequireAuth?.();
      return;
    }
    if (item.installed) {
      setClearDataOnUninstall(false);
      setUninstallTarget(item);
      return;
    }
    setBusyId(item.id);
    try {
      await onInstall(item.id);
    } finally {
      setBusyId('');
    }
  };

  const confirmUninstall = async () => {
    const target = uninstallTarget;
    if (!target) return;
    setUninstallTarget(null);
    setBusyId(target.id);
    try {
      await onUninstall(target.id, clearDataOnUninstall);
    } finally {
      setBusyId('');
      setClearDataOnUninstall(false);
    }
  };

  const openMenuAt = (cx: number, cy: number, item: ToolboxCatalogItem) => {
    claimContextMenu('workbench_tool_ctx');
    const menuW = 196;
    const menuH = 210;
    setCtxMenu({
      x: Math.min(cx, Math.max(8, window.innerWidth - menuW - 8)),
      y: Math.min(cy, Math.max(8, window.innerHeight - menuH - 8)),
      item,
    });
  };

  const renderGridGroup = (items: ToolboxCatalogItem[]) => (
    <div className="wb-home-grid">
      {items.map((it) => {
        const busy = busyId === it.id;
        const title = getCanonicalToolName(it.id, lang);
        return (
          <button
            key={it.id}
            type="button"
            className={`wb-grid-tile ${it.installed ? 'is-installed' : 'is-uninstalled'}`}
            onClick={() => {
              if (busy) return;
              if (it.installed) {
                onOpenTool(it.id as ToolWorkbenchTab);
              } else {
                void triggerInstallOrAskUninstall(it);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openMenuAt(e.clientX, e.clientY, it);
            }}
            onTouchStart={(e) => {
              if (e.touches.length !== 1) return;
              const t = e.touches[0];
              const cx = t.clientX;
              const cy = t.clientY;
              if (touchTimerRef.current) window.clearTimeout(touchTimerRef.current);
              touchTimerRef.current = window.setTimeout(() => {
                touchTimerRef.current = null;
                openMenuAt(cx, cy, it);
              }, 520);
            }}
            onTouchMove={() => {
              if (touchTimerRef.current) {
                window.clearTimeout(touchTimerRef.current);
                touchTimerRef.current = null;
              }
            }}
            onTouchEnd={() => {
              if (touchTimerRef.current) {
                window.clearTimeout(touchTimerRef.current);
                touchTimerRef.current = null;
              }
            }}
          >
            <span className={`wb-grid-icon ${it.installed ? 'is-active' : ''}`}>
              {busy ? <RefreshCw size={24} className="spin" /> : getToolIcon(it.id, 24)}
            </span>
            <span className="wb-grid-label">{title}</span>
          </button>
        );
      })}
    </div>
  );

  const renderListGroup = (items: ToolboxCatalogItem[]) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {items.map((it) => {
        const busy = busyId === it.id;
        const localPkg = localStatus[it.id];
        const sizeLabel = !IS_PORTABLE_EDITION && !it.preset && it.size_bytes > 0 ? formatSize(it.size_bytes) : '';
        const statusText = it.preset
          ? tx('内置', 'Built-in')
          : it.installed
            ? IS_PORTABLE_EDITION
              ? tx('已启用', 'Enabled')
              : tx('已安装', 'Installed')
            : IS_PORTABLE_EDITION
              ? tx('未启用', 'Disabled')
              : tx('未安装', 'Not Installed');
        return (
          <div
            key={it.id}
            className="msg-bubble"
            style={{
              alignSelf: 'stretch',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              borderColor: !it.preset && it.installed ? 'var(--accent)' : undefined,
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openMenuAt(e.clientX, e.clientY, it);
            }}
          >
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flex: '1 1 260px', minWidth: 0 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 9,
                  background: it.installed ? 'var(--accent)' : 'var(--bg-hover)',
                  color: it.installed ? '#ffffff' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: 2,
                }}
              >
                {getToolIcon(it.id)}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13.5 }}>{getCanonicalToolName(it.id, lang)}</strong>
                  <span className="badge mono" style={{ fontSize: 10.5 }}>v{it.version}</span>
                  <span className={`badge ${it.installed ? 'badge-ok' : ''}`} style={{ fontSize: 10.5 }}>
                    {it.installed ? <><CheckCircle2 size={10} /> {statusText}</> : statusText}
                  </span>
                  {sizeLabel && <span className="badge mono" style={{ fontSize: 10.5 }}>{sizeLabel}</span>}
                  {it.dependencies && it.dependencies.length > 0 && (
                    <span className="badge" style={{ fontSize: 10.5 }}>
                      {(() => {
                        const depLabels = it.dependencies.map((d) => getCanonicalToolName(d, lang));
                        return tx('依赖: {{deps}}', 'Requires: {{deps}}', {
                          deps: depLabels.join(lang === 'zh-CN' ? '、' : ', '),
                        });
                      })()}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.5 }}>
                  {lang === 'mn-Mong'
                    ? (MN_TOOL_DESCRIPTIONS[it.id] || it.description_en || it.description)
                    : lang === 'en'
                      ? it.description_en
                      : it.description}
                </div>
                {!IS_PORTABLE_EDITION && !it.preset && it.installed && localPkg?.installed && (
                  <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <HardDriveDownload size={11} /> {tx('本机已缓存包 v{{ver}}', 'Cached v{{ver}}', { ver: localPkg.version || it.version })}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flexShrink: 0, marginLeft: 'auto' }}>
              {!IS_PORTABLE_EDITION && it.doc_slug && onOpenDocs && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onOpenDocs(it)}
                  title={it.doc_title || tx('查看说明文档', 'Open documentation')}
                >
                  <BookOpen size={13} /> {tx('说明文档', 'Docs')}
                </button>
              )}
              {it.installed && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => onOpenTool(it.id as ToolWorkbenchTab)}
                >
                  {tx('打开', 'Open')}
                </button>
              )}
              {!it.preset && (
                <button
                  type="button"
                  className={`btn btn-sm ${it.installed ? '' : 'btn-primary'}`}
                  disabled={busy}
                  onClick={() => void triggerInstallOrAskUninstall(it)}
                >
                  {busy ? (
                    <>
                      <RefreshCw size={12} className="spin" /> {tx('处理中…', 'Working…')}
                    </>
                  ) : it.installed ? (
                    <>
                      <Trash2 size={12} /> {IS_PORTABLE_EDITION ? tx('禁用', 'Disable') : tx('卸载', 'Uninstall')}
                    </>
                  ) : (
                    <>
                      <Download size={12} /> {IS_PORTABLE_EDITION ? tx('启用', 'Enable') : tx('安装并加载', 'Install')}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const hasAny = installedTools.length > 0 || uninstalledTools.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 160 }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
          />
          <input
            className="input"
            style={{ paddingLeft: 30, height: 34 }}
            placeholder={tx('搜索工具…', 'Search tools...')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="workbench-view-switch" role="group" aria-label={tx('视图切换', 'View mode')}>
          <button
            type="button"
            className={`btn btn-sm btn-icon ${viewMode === 'grid' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => changeViewMode('grid')}
            title={tx('网格视图', 'Grid View')}
            aria-label={tx('网格视图', 'Grid View')}
          >
            <LayoutGrid size={14} />
          </button>
          <button
            type="button"
            className={`btn btn-sm btn-icon ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => changeViewMode('list')}
            title={tx('列表视图', 'List View')}
            aria-label={tx('列表视图', 'List View')}
          >
            <ListIcon size={14} />
          </button>
        </div>
        <button type="button" className="btn btn-sm btn-icon" style={{ height: 34, width: 34 }} disabled={loading} onClick={onRefresh} title={tx('刷新工具列表', 'Refresh')} aria-label={tx('刷新', 'Refresh')}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
        </button>
      </div>

      {!hasAny ? (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
          {tx('未找到匹配的工具', 'No matching tool found')}
        </div>
      ) : (
        <>
          {installedTools.length > 0 && (
            <section className="wb-group-section">
              <div className="wb-group-heading">
                <span>{IS_PORTABLE_EDITION ? tx('已启用', 'Enabled') : tx('已安装', 'Installed')}</span>
                <span className="badge mono" style={{ fontSize: 10.5 }}>{installedTools.length}</span>
              </div>
              {viewMode === 'grid' ? renderGridGroup(installedTools) : renderListGroup(installedTools)}
            </section>
          )}
          {uninstalledTools.length > 0 && (
            <section className="wb-group-section">
              <div className="wb-group-heading">
                <span>{IS_PORTABLE_EDITION ? tx('未启用', 'Disabled') : tx('未安装', 'Not Installed')}</span>
                <span className="badge mono" style={{ fontSize: 10.5 }}>{uninstalledTools.length}</span>
              </div>
              {viewMode === 'grid' ? renderGridGroup(uninstalledTools) : renderListGroup(uninstalledTools)}
            </section>
          )}
        </>
      )}

      {ctxMenu && (() => {
        const it = ctxMenu.item;
        const busy = busyId === it.id;
        return (
          <div
            className="doc-ctx-menu"
            style={{ position: 'fixed', left: ctxMenu.x, top: ctxMenu.y, zIndex: 1300, minWidth: 186 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '6px 10px', fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)' }}>
              {getCanonicalToolName(it.id, lang)} <span className="mono" style={{ opacity: 0.7 }}>v{it.version}</span>
            </div>
            <div className="doc-ctx-sep" />
            {it.installed && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  setCtxMenu(null);
                  onOpenTool(it.id as ToolWorkbenchTab);
                }}
              >
                <span className="doc-ctx-item-left"><ExternalLink size={13} /> {tx('启动工具', 'Open Tool')}</span>
              </button>
            )}
            {!IS_PORTABLE_EDITION && it.doc_slug && onOpenDocs && (
              <button
                type="button"
                className="doc-ctx-item"
                onClick={() => {
                  setCtxMenu(null);
                  onOpenDocs(it);
                }}
              >
                <span className="doc-ctx-item-left"><BookOpen size={13} /> {tx('查看说明文档', 'View Docs')}</span>
              </button>
            )}
            {!it.preset && (
              <button
                type="button"
                className="doc-ctx-item"
                disabled={busy}
                style={it.installed ? { color: 'var(--danger)' } : undefined}
                onClick={() => {
                  setCtxMenu(null);
                  void triggerInstallOrAskUninstall(it);
                }}
              >
                <span className="doc-ctx-item-left">
                  {it.installed ? <Trash2 size={13} /> : <Download size={13} />}
                  {it.installed
                    ? IS_PORTABLE_EDITION ? tx('禁用工具', 'Disable') : tx('卸载工具', 'Uninstall')
                    : IS_PORTABLE_EDITION ? tx('启用工具', 'Enable') : tx('安装并加载', 'Install')}
                </span>
              </button>
            )}
          </div>
        );
      })()}

      {uninstallTarget && (
        <div className="modal-backdrop" onClick={() => setUninstallTarget(null)}>
          <div className="modal-card" style={{ maxWidth: 410 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>
                {IS_PORTABLE_EDITION
                  ? tx('禁用「{{name}}」', 'Disable {{name}}', { name: getCanonicalToolName(uninstallTarget.id, lang) })
                  : tx('卸载「{{name}}」', 'Uninstall {{name}}', { name: getCanonicalToolName(uninstallTarget.id, lang) })}
              </strong>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setUninstallTarget(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                {IS_PORTABLE_EDITION
                  ? tx('禁用后将隐藏入口，随时可重新启用。', 'Disabling hides the entry; you can re-enable anytime.')
                  : tx('卸载后将移除工具程序包，随时可重新安装。', 'Uninstalling removes the package; you can reinstall anytime.')}
              </div>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, cursor: 'pointer', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)' }}>
                <input
                  type="checkbox"
                  style={{ marginTop: 2 }}
                  checked={clearDataOnUninstall}
                  onChange={(e) => setClearDataOnUninstall(e.target.checked)}
                />
                <span>
                  {tx('同时删除该工具的用户数据（不可恢复）', 'Also delete this tool\'s user data (cannot be undone)')}
                </span>
              </label>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-sm" onClick={() => setUninstallTarget(null)}>{tx('取消', 'Cancel')}</button>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => void confirmUninstall()}>
                {IS_PORTABLE_EDITION ? tx('确认禁用', 'Confirm Disable') : tx('确认卸载', 'Confirm Uninstall')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
