import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Shield,
  X,
} from 'lucide-react';
import { getDefaultServerUrl } from '../api';
import { useI18n } from '../i18n';
import { isPreviewableFileHref } from './FilePreviewModal';

export const OPEN_WEB_PREVIEW_EVENT = 'logos:open-web-preview';

export interface WebPreviewTarget {
  url: string;
  title?: string;
  mode?: 'proxy' | 'direct';
}

export function dispatchOpenWebPreview(target: WebPreviewTarget) {
  if (typeof window === 'undefined' || !target?.url) return;
  window.dispatchEvent(new CustomEvent<WebPreviewTarget>(OPEN_WEB_PREVIEW_EVENT, { detail: target }));
}

interface WebPreviewContextValue {
  openWebPreview: (target: WebPreviewTarget) => void;
  closeWebPreview: () => void;
}

const WebPreviewContext = createContext<WebPreviewContextValue>({
  openWebPreview: (target) => dispatchOpenWebPreview(target),
  closeWebPreview: () => {},
});

export const useWebPreview = () => useContext(WebPreviewContext);

function normalizeInputUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('//')) return `https:${s}`;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(s)) return `https://${s}`;
  return s;
}

function shouldInterceptAnchor(anchor: HTMLAnchorElement): string | null {
  if (anchor.dataset.allowExternal === 'true' || anchor.hasAttribute('download')) {
    return null;
  }
  const rawHref = (anchor.getAttribute('href') || '').trim();
  if (
    !rawHref ||
    rawHref.startsWith('#') ||
    /^(javascript|mailto|tel|sms|blob|data):/i.test(rawHref)
  ) {
    return null;
  }
  if (isPreviewableFileHref(rawHref)) {
    return null;
  }
  try {
    const resolved = new URL(rawHref, window.location.href);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    if (resolved.pathname.startsWith('/api/')) {
      return null;
    }
    if (resolved.origin === window.location.origin) {
      if (resolved.pathname === window.location.pathname && resolved.search === window.location.search) {
        return null;
      }
      return null;
    }
    return resolved.href;
  } catch {
    return null;
  }
}

export const WebPreviewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { tx } = useI18n();
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [urlInput, setUrlInput] = useState('');
  const [pageTitle, setPageTitle] = useState('');
  const [renderMode, setRenderMode] = useState<'proxy' | 'direct'>('proxy');
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [srcHtml, setSrcHtml] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const reqSeqRef = useRef(0);

  const activeUrl = histIdx >= 0 && histIdx < history.length ? history[histIdx] : '';

  const navigateTo = useCallback((rawUrl: string, titleHint?: string, modeOverride?: 'proxy' | 'direct') => {
    const clean = normalizeInputUrl(rawUrl);
    if (!clean) return;
    setOpen(true);
    setUrlInput(clean);
    if (titleHint) setPageTitle(titleHint);
    if (modeOverride) setRenderMode(modeOverride);
    setHistory((prev) => {
      const sliced = histIdx >= 0 ? prev.slice(0, histIdx + 1) : [];
      if (sliced.length > 0 && sliced[sliced.length - 1] === clean) {
        setHistIdx(sliced.length - 1);
        setReloadNonce((n) => n + 1);
        return sliced;
      }
      const next = [...sliced, clean];
      setHistIdx(next.length - 1);
      return next;
    });
  }, [histIdx]);

  const openWebPreview = useCallback((target: WebPreviewTarget) => {
    navigateTo(target.url, target.title, target.mode || 'proxy');
  }, [navigateTo]);

  const closeWebPreview = useCallback(() => {
    setOpen(false);
    setLoading(false);
    setErrMsg('');
    setSrcHtml('');
    setHistory([]);
    setHistIdx(-1);
  }, []);

  // Listen to custom event dispatchOpenWebPreview
  useEffect(() => {
    const onOpenEvt = (e: Event) => {
      const ce = e as CustomEvent<WebPreviewTarget>;
      if (ce.detail?.url) {
        navigateTo(ce.detail.url, ce.detail.title, ce.detail.mode || 'proxy');
      }
    };
    window.addEventListener(OPEN_WEB_PREVIEW_EVENT, onOpenEvt as EventListener);
    return () => window.removeEventListener(OPEN_WEB_PREVIEW_EVENT, onOpenEvt as EventListener);
  }, [navigateTo]);

  // Global bubble-phase link interceptor so clicking external links opens in-app window instead of navigating/overwriting main WebView
  useEffect(() => {
    const onDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl || !targetEl.closest) return;
      const anchor = targetEl.closest('a') as HTMLAnchorElement | null;
      if (!anchor) return;
      const interceptedUrl = shouldInterceptAnchor(anchor);
      if (!interceptedUrl) return;
      e.preventDefault();
      e.stopPropagation();
      const titleHint = (anchor.getAttribute('title') || anchor.textContent || '').trim().slice(0, 120);
      navigateTo(interceptedUrl, titleHint || undefined, 'proxy');
    };
    document.addEventListener('click', onDocumentClick, false);
    return () => document.removeEventListener('click', onDocumentClick, false);
  }, [navigateTo]);

  // Listen for bridge messages from sandboxed proxy iframe
  useEffect(() => {
    if (!open) return;
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'logos:web_preview:navigate' && typeof data.url === 'string') {
        navigateTo(data.url, typeof data.title === 'string' ? data.title : undefined);
      } else if (data.type === 'logos:web_preview:meta' && typeof data.title === 'string' && data.title.trim()) {
        setPageTitle(data.title.trim());
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, navigateTo]);

  // ESC closes WebPreviewModal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeWebPreview();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, closeWebPreview]);

  // Load page content whenever activeUrl, renderMode, or reloadNonce changes
  useEffect(() => {
    if (!open || !activeUrl) return;
    setUrlInput(activeUrl);
    if (renderMode === 'direct') {
      setLoading(false);
      setErrMsg('');
      setSrcHtml('');
      return;
    }

    const seq = ++reqSeqRef.current;
    let cancelled = false;
    setLoading(true);
    setErrMsg('');
    setSrcHtml('');

    const run = async () => {
      try {
        let result: { final_url?: string; title?: string; content_type?: string; html?: string; is_direct_embed?: boolean } | null = null;
        if (window.go?.main?.App?.FetchWebPreview) {
          result = await window.go.main.App.FetchWebPreview(activeUrl);
        } else {
          const base = getDefaultServerUrl().replace(/\/+$/, '');
          const resp = await fetch(`${base}/api/web_preview?format=json&url=${encodeURIComponent(activeUrl)}`);
          const json = await resp.json().catch(() => null);
          if (!resp.ok) {
            throw new Error(json?.error || `HTTP ${resp.status}`);
          }
          result = json;
        }
        if (cancelled || seq !== reqSeqRef.current) return;
        if (!result) throw new Error(tx('未获取到网页内容', 'No webpage content returned'));
        if (result.final_url) {
          setUrlInput(result.final_url);
        }
        if (result.title) {
          setPageTitle(result.title);
        }
        if (result.is_direct_embed) {
          setRenderMode('direct');
          setLoading(false);
          return;
        }
        setSrcHtml(result.html || '');
      } catch (e: any) {
        if (cancelled || seq !== reqSeqRef.current) return;
        setErrMsg(e?.message || tx('网页代理加载失败', 'Failed to load webpage via compat proxy'));
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [open, activeUrl, renderMode, reloadNonce]);

  const handleOpenExternal = () => {
    if (!activeUrl) return;
    if (window.LogosAndroidBridge?.openExternalUrl) {
      window.LogosAndroidBridge.openExternalUrl(activeUrl);
      return;
    }
    window.open(activeUrl, '_blank', 'noopener');
  };

  const canGoBack = histIdx > 0;
  const canGoForward = histIdx >= 0 && histIdx < history.length - 1;

  return (
    <WebPreviewContext.Provider value={{ openWebPreview, closeWebPreview }}>
      {children}
      {open && (
        <div
          className="modal-backdrop web-preview-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={tx('程序内网页浏览', 'In-App Web Browser')}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeWebPreview();
          }}
        >
          <div className="modal-card web-preview-modal">
            <div className="web-preview-head">
              <div className="web-preview-title-wrap">
                <Globe size={15} color="var(--accent)" style={{ flexShrink: 0 }} />
                <strong className="web-preview-title">{pageTitle || activeUrl || tx('网页窗口', 'Web Window')}</strong>
              </div>
              <div className="web-preview-head-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${renderMode === 'proxy' ? 'btn-primary' : ''}`}
                  onClick={() => setRenderMode((m) => (m === 'proxy' ? 'direct' : 'proxy'))}
                  title={
                    renderMode === 'proxy'
                      ? tx('当前为兼容代理模式（可绕过多数站点禁止内嵌限制），点击切换直连框架', 'Compat Proxy active; click for Direct iframe')
                      : tx('当前为直连框架模式，点击切换兼容代理模式', 'Direct iframe active; click for Compat Proxy')
                  }
                >
                  <Shield size={13} />
                  <span>{renderMode === 'proxy' ? tx('兼容模式', 'Compat') : tx('直连模式', 'Direct')}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleOpenExternal}
                  title={tx('在系统默认浏览器中打开', 'Open in system browser')}
                >
                  <ExternalLink size={13} />
                  <span className="hide-xs">{tx('外部打开', 'External')}</span>
                </button>
                <button type="button" className="icon-btn" onClick={closeWebPreview} title={tx('关闭网页窗口', 'Close')}>
                  <X size={16} />
                </button>
              </div>
            </div>

            <form
              className="web-preview-nav"
              onSubmit={(e) => {
                e.preventDefault();
                if (urlInput.trim()) navigateTo(urlInput.trim());
              }}
            >
              <button
                type="button"
                className="icon-btn"
                disabled={!canGoBack}
                onClick={() => canGoBack && setHistIdx((i) => Math.max(0, i - 1))}
                title={tx('后退', 'Back')}
              >
                <ArrowLeft size={14} />
              </button>
              <button
                type="button"
                className="icon-btn"
                disabled={!canGoForward}
                onClick={() => canGoForward && setHistIdx((i) => Math.min(history.length - 1, i + 1))}
                title={tx('前进', 'Forward')}
              >
                <ArrowRight size={14} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setReloadNonce((n) => n + 1)}
                title={tx('刷新页面', 'Reload')}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} />
              </button>
              <input
                className="input mono web-preview-url-input"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://..."
                aria-label={tx('网页地址', 'Webpage URL')}
              />
              <button type="submit" className="btn btn-sm btn-primary">
                {tx('前往', 'Go')}
              </button>
            </form>

            <div className="web-preview-stage">
              {loading ? (
                <div className="file-preview-center-state">
                  <Loader2 size={26} className="spin" color="var(--accent)" />
                  <span>{tx('正在程序内加载网页…', 'Loading webpage in window…')}</span>
                </div>
              ) : errMsg ? (
                <div className="file-preview-center-state">
                  <Globe size={34} color="var(--accent)" />
                  <div style={{ fontWeight: 600, color: 'var(--danger)', maxWidth: 460 }}>{errMsg}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', maxWidth: 460 }}>
                    {tx(
                      '部分网站启用了人机校验或安全策略限制代理抓取，您可以尝试切换「直连模式」或在系统浏览器打开。',
                      'Some sites restrict proxy fetches via anti-bot or network rules. Try Direct mode or open in your external browser.',
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => setRenderMode('direct')}>
                      {tx('尝试直连加载', 'Try Direct Frame')}
                    </button>
                    <button type="button" className="btn btn-sm" onClick={handleOpenExternal}>
                      <ExternalLink size={13} /> {tx('外部浏览器打开', 'Open Externally')}
                    </button>
                  </div>
                </div>
              ) : renderMode === 'proxy' ? (
                <iframe
                  key={`proxy-${activeUrl}-${reloadNonce}`}
                  title={pageTitle || activeUrl}
                  srcDoc={srcHtml}
                  sandbox="allow-scripts allow-forms allow-popups-to-escape-sandbox"
                  className="web-preview-frame"
                />
              ) : (
                <iframe
                  key={`direct-${activeUrl}-${reloadNonce}`}
                  title={pageTitle || activeUrl}
                  src={activeUrl}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="web-preview-frame"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </WebPreviewContext.Provider>
  );
};
