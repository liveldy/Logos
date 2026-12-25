import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileAudio, FileImage, FileText, HardDrive, Link2 } from 'lucide-react';
import { api } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import { CloudStorageFile } from '../types';

export type VaultLinkAcceptKind = 'all' | 'image' | 'audio' | 'doc';

const IMG_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'avif']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a', 'ogg', 'flac', 'aac', 'webm']);
const DOC_EXTS = new Set(['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'csv', 'txt', 'md', 'json', 'zip']);

let cachedFiles: CloudStorageFile[] | null = null;
let cachedAt = 0;
let inflightFetch: Promise<CloudStorageFile[]> | null = null;
const CACHE_TTL_MS = 20_000;

export function invalidateVaultLinkCache() {
  cachedFiles = null;
  cachedAt = 0;
}

if (typeof window !== 'undefined') {
  window.addEventListener('logos-vault-changed', () => {
    invalidateVaultLinkCache();
  });
}

async function fetchVaultFilesCached(): Promise<CloudStorageFile[]> {
  if (IS_PORTABLE_EDITION) return [];
  const now = Date.now();
  if (cachedFiles && now - cachedAt < CACHE_TTL_MS) return cachedFiles;
  if (inflightFetch) return inflightFetch;
  inflightFetch = api
    .getCloudStorage()
    .then((ov) => {
      const files = (ov?.files || []).filter((f) => !f.is_dir);
      cachedFiles = files;
      cachedAt = Date.now();
      return files;
    })
    .catch(() => cachedFiles || [])
    .finally(() => {
      inflightFetch = null;
    });
  return inflightFetch;
}

function fileExt(name: string): string {
  const idx = (name || '').lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function matchesKind(name: string, kind: VaultLinkAcceptKind): boolean {
  if (kind === 'all') return true;
  const ext = fileExt(name);
  if (kind === 'image') return IMG_EXTS.has(ext);
  if (kind === 'audio') return AUDIO_EXTS.has(ext);
  if (kind === 'doc') return DOC_EXTS.has(ext);
  return true;
}

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface VaultLinkInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string;
  onValueChange: (nextVal: string) => void;
  acceptKind?: VaultLinkAcceptKind;
  wrapperClassName?: string;
  wrapperStyle?: React.CSSProperties;
}

export const VaultLinkInput: React.FC<VaultLinkInputProps> = ({
  value,
  onValueChange,
  acceptKind = 'all',
  className = 'input mono',
  style,
  wrapperClassName = '',
  wrapperStyle,
  placeholder,
  onFocus,
  onBlur,
  onKeyDown,
  ...rest
}) => {
  const { tx } = useI18n();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<CloudStorageFile[]>(cachedFiles || []);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [flipUp, setFlipUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const ensureLoaded = useCallback(() => {
    if (IS_PORTABLE_EDITION) return;
    if (cachedFiles && Date.now() - cachedAt < CACHE_TTL_MS) {
      setFiles(cachedFiles);
      return;
    }
    setLoading(true);
    void fetchVaultFilesCached()
      .then((list) => setFiles(list))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onVaultChange = () => {
      if (open) ensureLoaded();
    };
    window.addEventListener('logos-vault-changed', onVaultChange);
    return () => window.removeEventListener('logos-vault-changed', onVaultChange);
  }, [open, ensureLoaded]);

  const checkPlacement = useCallback(() => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const spaceBelow = window.innerHeight - rect.bottom;
    setFlipUp(spaceBelow < 240 && rect.top > 240);
  }, []);

  const suggestions = useMemo(() => {
    if (IS_PORTABLE_EDITION) return [];
    const raw = (value || '').trim();
    const low = raw.toLowerCase();
    // Hide popover if user is explicitly typing an external URL
    if (/^https?:\/\//i.test(raw) || low.startsWith('data:')) return [];

    let query = low;
    if (low.startsWith('vault://')) {
      query = low.slice('vault://'.length).replace(/^\/+/, '');
    } else if (low.startsWith('logos-vault://')) {
      query = low.slice('logos-vault://'.length).replace(/^\/+/, '');
    } else if (low.startsWith('/')) {
      query = low.slice(1);
    }

    const matching = files.filter((f) => {
      const uri = `${f.scope}/${f.rel_path}`.toLowerCase();
      if (query && !uri.includes(query) && !f.name.toLowerCase().includes(query)) return false;
      return true;
    });

    // Prioritize matching acceptKind first, then recent modified
    matching.sort((a, b) => {
      const am = matchesKind(a.name, acceptKind) ? 0 : 1;
      const bm = matchesKind(b.name, acceptKind) ? 0 : 1;
      if (am !== bm) return am - bm;
      return new Date(b.modified_at).getTime() - new Date(a.modified_at).getTime();
    });

    return matching.slice(0, 10);
  }, [files, value, acceptKind]);

  useEffect(() => {
    setActiveIdx(0);
  }, [value, suggestions.length]);

  const pickFile = (f: CloudStorageFile) => {
    onValueChange(`vault://${f.scope}/${f.rel_path}`);
    setOpen(false);
  };

  const showPopover = !IS_PORTABLE_EDITION && open && !/^https?:\/\//i.test((value || '').trim()) && !(value || '').trim().toLowerCase().startsWith('data:');

  return (
    <div
      ref={wrapRef}
      className={`vault-link-wrap ${wrapperClassName}`.trim()}
      style={{ position: 'relative', flex: style?.flex, minWidth: style?.minWidth, ...wrapperStyle }}
    >
      <input
        {...rest}
        className={className}
        style={{ width: '100%', ...style }}
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          onValueChange(e.target.value);
          if (!open) {
            ensureLoaded();
            checkPlacement();
            setOpen(true);
          }
        }}
        onFocus={(e) => {
          ensureLoaded();
          checkPlacement();
          setOpen(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          // Delay briefly so touch/click selection fires first
          window.setTimeout(() => setOpen(false), 140);
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (showPopover && suggestions.length > 0) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIdx((i) => (i + 1) % suggestions.length);
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
              return;
            }
            if (e.key === 'Enter') {
              e.preventDefault();
              pickFile(suggestions[activeIdx] || suggestions[0]);
              return;
            }
            if (e.key === 'Escape') {
              setOpen(false);
              return;
            }
          }
          onKeyDown?.(e);
        }}
      />

      {showPopover && (
        <div
          className={`vault-link-popover ${flipUp ? 'is-up' : ''}`}
          role="listbox"
          aria-label={tx('资源仓 vault:// 内部链接提示', 'Vault internal link suggestions')}
        >
          <div className="vault-link-pop-head">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <HardDrive size={11} />
              {tx('资源仓内部链接 · vault://', 'Vault Links · vault://')}
            </span>
            {loading && <span style={{ color: 'var(--text-faint)' }}>{tx('加载中…', 'Loading…')}</span>}
          </div>

          {suggestions.length === 0 ? (
            <div className="vault-link-pop-empty">
              {loading
                ? tx('正在读取资源仓文件列表…', 'Loading Vault files…')
                : files.length === 0
                  ? tx('资源仓暂无文件，可先在「资源仓」上传或输入 https:// 外链', 'Vault is empty. Upload files or enter an https:// URL.')
                  : tx('未匹配到资源仓文件（支持输入文件名或 vault://uploads/...）', 'No matching Vault files.')}
            </div>
          ) : (
            <div className="vault-link-pop-list">
              {suggestions.map((f, idx) => {
                const uri = `vault://${f.scope}/${f.rel_path}`;
                const ext = fileExt(f.name);
                const isImg = IMG_EXTS.has(ext);
                const isAudio = AUDIO_EXTS.has(ext);
                const kindMatch = matchesKind(f.name, acceptKind);
                return (
                  <button
                    key={`${f.scope}:${f.rel_path}`}
                    type="button"
                    role="option"
                    aria-selected={idx === activeIdx}
                    className={`vault-link-pop-item ${idx === activeIdx ? 'is-active' : ''} ${!kindMatch ? 'is-dim' : ''}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pickFile(f);
                    }}
                  >
                    <span className="vault-link-pop-ico">
                      {isImg ? (
                        <img
                          src={api.getCloudStorageDownloadUrl(f.scope, f.rel_path, false)}
                          alt=""
                          loading="lazy"
                        />
                      ) : isAudio ? (
                        <FileAudio size={14} />
                      ) : acceptKind === 'image' ? (
                        <FileImage size={14} />
                      ) : (
                        <FileText size={14} />
                      )}
                    </span>
                    <span className="vault-link-pop-meta">
                      <span className="vault-link-pop-name">{f.name}</span>
                      <span className="vault-link-pop-uri mono">{uri}</span>
                    </span>
                    {f.size_bytes > 0 && (
                      <span className="vault-link-pop-sz mono">{formatSize(f.size_bytes)}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {!((value || '').trim().toLowerCase().startsWith('vault://')) && (
            <div className="vault-link-pop-foot">
              <Link2 size={10} />
              <span>{tx('输入 vault:// 或文件名关键词筛选，点击即可填入', 'Type vault:// or filename to filter & insert')}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default VaultLinkInput;
