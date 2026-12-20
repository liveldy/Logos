import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
  Calculator,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Globe,
  GraduationCap,
  HardDriveDownload,
  IdCard,
  Package,
  PenTool,
  RefreshCw,
  ScrollText,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import { getCanonicalToolName } from '../toolbox/toolNames';
import { CloudUser, LocalToolboxPackageStatus, ToolboxCatalogItem, ToolWorkbenchTab } from '../types';

interface Props {
  cloudUser: CloudUser | null;
  catalog: ToolboxCatalogItem[];
  localStatus: Record<string, LocalToolboxPackageStatus>;
  loading: boolean;
  onRefresh: () => void;
  onInstall: (toolId: string) => Promise<void>;
  onUninstall: (toolId: string) => Promise<void>;
  onOpenTool: (tab: ToolWorkbenchTab) => void;
  onOpenDocs?: (item: ToolboxCatalogItem) => void;
  onRequireAuth?: () => void;
}

function getToolIcon(id: string) {
  switch (id) {
    case 'doc_convert':
      return <FileText size={18} />;
    case 'diagram_render':
      return <PenTool size={18} />;
    case 'meta_search':
      return <Globe size={18} />;
    case 'calculator':
      return <Calculator size={18} />;
    case 'planner':
      return <CalendarDays size={18} />;
    case 'scheduler':
      return <CalendarClock size={18} />;
    case 'infovault':
      return <IdCard size={18} />;
    case 'resume':
      return <ScrollText size={18} />;
    case 'quiz':
      return <ClipboardCheck size={18} />;
    case 'memory':
      return <Brain size={18} />;
    case 'teaching':
      return <GraduationCap size={18} />;
    case 'collab':
      return <Users size={18} />;
    default:
      return <Package size={18} />;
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

  const qNorm = query.trim().toLowerCase();

  const visibleTools = useMemo(() => {
    const filtered = catalog.filter((it) => {
      if (IS_PORTABLE_EDITION && it.requires_network) return false;
      if (!qNorm) return true;
      return `${it.id} ${it.name} ${it.name_en} ${it.description} ${it.description_en}`.toLowerCase().includes(qNorm);
    });
    return filtered.sort((a, b) => Number(b.preset) - Number(a.preset));
  }, [catalog, qNorm]);

  const triggerAction = async (item: ToolboxCatalogItem) => {
    if (item.preset) return;
    if (!IS_PORTABLE_EDITION && !cloudUser && !item.installed) {
      onRequireAuth?.();
      return;
    }
    setBusyId(item.id);
    try {
      if (item.installed) {
        await onUninstall(item.id);
      } else {
        await onInstall(item.id);
      }
    } finally {
      setBusyId('');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 16 }}>
      {/* Search + Refresh bar without inner header title */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
          />
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder={tx('搜索工具名称或功能…', 'Search tools...')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button type="button" className="btn btn-sm" disabled={loading} onClick={onRefresh}>
          <RefreshCw size={13} className={loading ? 'spin' : ''} /> {tx('刷新', 'Refresh')}
        </button>
      </div>

      {/* Unified flat list of all tools */}
      {visibleTools.length === 0 ? (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
          {tx('未找到匹配的工具模块', 'No matching tool found')}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {visibleTools.map((it) => {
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
              >
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flex: '1 1 280px', minWidth: 0 }}>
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
                            return tx(`依赖: ${depLabels.join('、')}`, `Requires: ${depLabels.join(', ')}`);
                          })()}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.5 }}>
                      {lang === 'en' ? it.description_en : it.description}
                    </div>
                    {!IS_PORTABLE_EDITION && !it.preset && it.installed && localPkg?.installed && (
                      <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <HardDriveDownload size={11} /> {tx(`本机已缓存包 v${localPkg.version || it.version}`, `Cached v${localPkg.version || it.version}`)}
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
                      title={it.doc_title || tx('前往共享区查看官方说明文档', 'Open official documentation in Shared Zone')}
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
                      onClick={() => void triggerAction(it)}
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
      )}
    </div>
  );
};
