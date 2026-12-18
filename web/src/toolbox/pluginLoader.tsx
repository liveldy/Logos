import React, { useEffect, useState } from 'react';
import builtinPlugins from '@logos-toolbox-builtin';
import { ensureNativeToolboxPackages, getLocalToolboxStatusMap, hasNativeToolboxCache } from '../api';
import { EDITION_APP_VERSION, IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import { ToolboxCatalogItem } from '../types';

export interface ToolboxMountProps {
  toolId: string;
  catalog: ToolboxCatalogItem[];
  pluginProps: Record<string, any>;
  keepMounted?: boolean;
  active?: boolean;
  onRefreshCatalog?: () => Promise<ToolboxCatalogItem[] | void> | void;
}

const loadedCache = new Map<string, React.ComponentType<any>>();
const inflightCache = new Map<string, Promise<React.ComponentType<any>>>();

function cacheKeyFor(toolId: string, item?: ToolboxCatalogItem): string {
  const ver = item?.version || EDITION_APP_VERSION;
  const hash = (item?.sha256 || '').slice(0, 12);
  return `${toolId}@${ver}:${hash}`;
}

export function clearLoadedToolboxPlugin(toolId: string) {
  for (const key of Array.from(loadedCache.keys())) {
    if (key.startsWith(`${toolId}@`)) {
      loadedCache.delete(key);
    }
  }
}

async function resolveAndImportPlugin(
  toolId: string,
  catalog: ToolboxCatalogItem[],
): Promise<React.ComponentType<any>> {
  if (IS_PORTABLE_EDITION) {
    const mod = builtinPlugins[toolId];
    if (!mod) {
      throw new Error(`Offline plugin "${toolId}" is not available in portable build.`);
    }
    return mod;
  }

  const item = catalog.find((c) => c.id === toolId);
  const ck = cacheKeyFor(toolId, item);
  const cached = loadedCache.get(ck);
  if (cached) return cached;

  const existingPromise = inflightCache.get(ck);
  if (existingPromise) return existingPromise;

  const loaderPromise = (async () => {
    let url = `/toolbox-plugins/${toolId}/index.js?v=${encodeURIComponent(item?.version || EDITION_APP_VERSION)}`;
    if (item?.sha256) {
      url += `&h=${encodeURIComponent(item.sha256.slice(0, 12))}`;
    }

    if (hasNativeToolboxCache()) {
      const localMap = await getLocalToolboxStatusMap();
      const localInfo = localMap[toolId];
      const needsSync =
        !localInfo?.installed ||
        (item?.sha256 && localInfo.sha256 && localInfo.sha256 !== item.sha256) ||
        (item?.version && localInfo.version && localInfo.version !== item.version);
      if (needsSync && item) {
        await ensureNativeToolboxPackages([toolId], catalog);
      }
      const afterMap = await getLocalToolboxStatusMap();
      if (afterMap[toolId]?.installed) {
        const localVer = afterMap[toolId]?.version || item?.version || EDITION_APP_VERSION;
        url = `/__local_toolbox/${toolId}/index.js?v=${encodeURIComponent(localVer)}&h=${encodeURIComponent((afterMap[toolId]?.sha256 || '').slice(0, 12))}`;
      }
    }

    const ns: any = await import(/* @vite-ignore */ url);
    const Comp: React.ComponentType<any> | undefined = ns?.default || ns?.Plugin;
    if (!Comp) {
      throw new Error(`Plugin "${toolId}" did not export a default React component.`);
    }
    loadedCache.set(ck, Comp);
    return Comp;
  })().finally(() => {
    inflightCache.delete(ck);
  });

  inflightCache.set(ck, loaderPromise);
  return loaderPromise;
}

export const ToolboxPluginMount: React.FC<ToolboxMountProps> = ({
  toolId,
  catalog,
  pluginProps,
  keepMounted = false,
  active = true,
  onRefreshCatalog,
}) => {
  const { tx } = useI18n();
  const [Comp, setComp] = useState<React.ComponentType<any> | null>(() => {
    if (IS_PORTABLE_EDITION) {
      return builtinPlugins[toolId] || null;
    }
    const item = catalog.find((c) => c.id === toolId);
    return loadedCache.get(cacheKeyFor(toolId, item)) || null;
  });
  const [loading, setLoading] = useState<boolean>(!Comp);
  const [err, setErr] = useState<string>('');
  const [nonce, setNonce] = useState(0);

  const item = catalog.find((c) => c.id === toolId);
  const ck = cacheKeyFor(toolId, item);

  useEffect(() => {
    let cancelled = false;
    const syncLoad = async () => {
      const hit = IS_PORTABLE_EDITION ? builtinPlugins[toolId] : loadedCache.get(ck);
      if (hit) {
        setComp(() => hit);
        setLoading(false);
        setErr('');
        return;
      }
      setLoading(true);
      setErr('');
      try {
        const resolved = await resolveAndImportPlugin(toolId, catalog);
        if (!cancelled) {
          setComp(() => resolved);
        }
      } catch (e: any) {
        if (!cancelled) {
          setErr(e?.message || tx(`加载工具模块 "${toolId}" 失败`, `Failed to load tool "${toolId}"`));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void syncLoad();
    return () => {
      cancelled = true;
    };
  }, [toolId, ck, nonce]);

  const fillHeightTool = toolId === 'teaching' || toolId === 'scheduler';
  const wrapperStyle: React.CSSProperties | undefined = keepMounted
    ? {
        display: active ? 'flex' : 'none',
        flexDirection: 'column',
        gap: 14,
        width: '100%',
        ...(fillHeightTool ? { flex: 1, minHeight: 0 } : { flex: '0 0 auto' }),
      }
    : undefined;

  if (loading && !Comp) {
    return (
      <div style={wrapperStyle || { display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-muted)', fontSize: 13 }}>
          <span className="spinner-dot" />
          <span>{tx(`正在加载「${item?.name || toolId}」模块…`, `Loading ${item?.name_en || toolId}…`)}</span>
        </div>
      </div>
    );
  }

  if (err && !Comp) {
    return (
      <div style={wrapperStyle || { display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <div className="msg-bubble" style={{ maxWidth: 420, textAlign: 'center', padding: 18 }}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>{tx('模块加载未就绪', 'Module Failed to Load')}</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 12 }}>{err}</div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              clearLoadedToolboxPlugin(toolId);
              void onRefreshCatalog?.();
              setNonce((n) => n + 1);
            }}
          >
            {tx('重新下载并加载', 'Retry Download & Load')}
          </button>
        </div>
      </div>
    );
  }

  if (!Comp) return null;

  if (keepMounted) {
    return (
      <div style={wrapperStyle}>
        <Comp {...pluginProps} />
      </div>
    );
  }

  return <Comp {...pluginProps} />;
};
