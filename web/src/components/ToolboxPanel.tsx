import React, { useMemo, useState } from 'react';
import {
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
  onRequireAuth,
}) => {
  const { tx, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string>('');

  const categories = [
    { id: 'all', label: tx('全部', 'All') },
    { id: 'science', label: tx('科学与计算', 'Science & Math') },
    { id: 'productivity', label: tx('效率与创作', 'Productivity') },
    { id: 'automation', label: tx('自动化', 'Automation') },
    { id: 'learning', label: tx('学习与记忆', 'Learning') },
    ...(!IS_PORTABLE_EDITION ? [{ id: 'collaboration', label: tx('协同创作', 'Collaboration') }] : []),
  ];

  const qNorm = query.trim().toLowerCase();

  const coreTools = useMemo(
    () =>
      catalog.filter((it) => {
        if (!it.preset) return false;
        if (!qNorm) return true;
        return `${it.id} ${it.name} ${it.name_en} ${it.description} ${it.description_en}`.toLowerCase().includes(qNorm);
      }),
    [catalog, qNorm],
  );

  const optionalTools = useMemo(
    () =>
      catalog.filter((it) => {
        if (it.preset) return false;
        if (IS_PORTABLE_EDITION && it.requires_network) return false;
        if (catFilter !== 'all' && it.category !== catFilter) return false;
        if (!qNorm) return true;
        return `${it.id} ${it.name} ${it.name_en} ${it.description} ${it.description_en}`.toLowerCase().includes(qNorm);
      }),
    [catalog, catFilter, qNorm],
  );

  const triggerAction = async (item: ToolboxCatalogItem) => {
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 16 }}>
      <div
        className="msg-bubble"
        style={{
          alignSelf: 'stretch',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Package size={18} color="var(--accent)" />
            <strong style={{ fontSize: 15 }}>{tx('百宝箱 · 工具生态中心', 'Toolbox · Modular Tool Center')}</strong>
            {IS_PORTABLE_EDITION ? (
              <span className="badge badge-ok">{tx('离线便携内置模式', 'Portable Built-in')}</span>
            ) : (
              <span className="badge">{tx('云端按需分发 · 账号同步', 'Cloud On-Demand · Account Sync')}</span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
              <input
                className="input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tx('搜索工具名称或功能…', 'Search tools…')}
                style={{ paddingLeft: 28, height: 30, fontSize: 12.5, width: 190 }}
              />
            </div>
            <button type="button" className="btn btn-sm" disabled={loading} onClick={onRefresh}>
              <RefreshCw size={13} className={loading ? 'spin' : ''} /> {tx('刷新', 'Refresh')}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`btn btn-sm ${catFilter === cat.id ? 'btn-primary' : ''}`}
              onClick={() => setCatFilter(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Preset core tools */}
      {catFilter === 'all' && coreTools.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)', paddingLeft: 2 }}>
            {tx('预设核心工具（内置，不可卸载）', 'Core Preset Tools (Built-in)')}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
            {coreTools.map((it) => (
              <div
                key={it.id}
                className="msg-bubble"
                style={{
                  alignSelf: 'stretch',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 9,
                      background: 'var(--bg-hover)',
                      color: 'var(--accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getToolIcon(it.id)}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 13.5 }}>{lang === 'en' ? it.name_en : it.name}</strong>
                      <span className="badge badge-ok" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                        {tx('内置核心', 'Core')}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.45 }}>
                      {lang === 'en' ? it.description_en : it.description}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-sm" onClick={() => onOpenTool(it.id as ToolWorkbenchTab)}>
                    {tx('打开使用', 'Open')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Optional decoupled tools */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)', paddingLeft: 2 }}>
          {IS_PORTABLE_EDITION
            ? tx('扩展工具模块（离线内置，按需启用/禁用）', 'Extension Modules (Built-in Offline Toggle)')
            : tx('扩展工具模块（按需下载安装 · 随账号自动跨端同步）', 'Decoupled Extension Modules (On-Demand Install & Account Sync)')}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 10 }}>
          {optionalTools.map((it) => {
            const busy = busyId === it.id;
            const localPkg = localStatus[it.id];
            const sizeLabel = !IS_PORTABLE_EDITION && it.size_bytes > 0 ? formatSize(it.size_bytes) : '';
            return (
              <div
                key={it.id}
                className="msg-bubble"
                style={{
                  alignSelf: 'stretch',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 10,
                  borderColor: it.installed ? 'var(--accent)' : undefined,
                }}
              >
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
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
                    }}
                  >
                    {getToolIcon(it.id)}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 13.5 }}>{lang === 'en' ? it.name_en : it.name}</strong>
                      {it.installed && (
                        <span className="badge badge-ok" style={{ fontSize: 10.5, padding: '1px 6px', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <CheckCircle2 size={10} /> {IS_PORTABLE_EDITION ? tx('已启用', 'Enabled') : tx('已安装', 'Installed')}
                        </span>
                      )}
                      {sizeLabel && (
                        <span className="badge mono" style={{ fontSize: 10, padding: '1px 5px' }}>
                          {sizeLabel}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.45 }}>
                      {lang === 'en' ? it.description_en : it.description}
                    </div>
                    {!IS_PORTABLE_EDITION && it.installed && localPkg?.installed && (
                      <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <HardDriveDownload size={11} /> {tx(`本机已缓存包 v${localPkg.version || it.version}`, `Cached locally v${localPkg.version || it.version}`)}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                  {it.installed && (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => onOpenTool(it.id as ToolWorkbenchTab)}>
                      {tx('打开', 'Open')}
                    </button>
                  )}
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
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
