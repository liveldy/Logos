import React, { useEffect, useState } from 'react';
import { Check, Cloud, Copy, ExternalLink, HardDrive, LogOut, RefreshCw, ShieldCheck, X } from 'lucide-react';
import {
  api,
  clearHolosOAuthTx,
  createHolosPKCE,
  getAuthToken,
  peekHolosOAuthTx,
  resolveWebOAuthRedirectUri,
  saveHolosOAuthTx,
} from '../api';
import { CloudUser } from '../types';
import { useDialog } from './DialogContext';

interface Props {
  user: CloudUser | null;
  onClose: () => void;
  onAuthenticated: (u: CloudUser | null) => void;
  onOpenResourceVault?: () => void;
  onOpenMembership?: () => void;
}

export const AuthModal: React.FC<Props> = ({
  user,
  onClose,
  onAuthenticated,
  onOpenResourceVault,
  onOpenMembership,
}) => {
  const dialog = useDialog();
  const [holosBaseUrl, setHolosBaseUrl] = useState('https://holos.lmliheng.work');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [copiedId, setCopiedId] = useState(false);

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
    setErr('');
    setMsg('');
  }, [user?.id]);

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
        // fallback will retry on click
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
      let exchangeInFlight = false;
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
            // ignore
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
            // ignore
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
          exchangeInFlight = true;
          if (closeGraceTimer !== null) {
            clearTimeout(closeGraceTimer);
            closeGraceTimer = null;
          }
          setMsg('已收到 Holos 授权确认，正在完成账户同步...');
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
          exchangeInFlight = false;
          finishError(ex?.message || 'Holos 授权换取令牌失败');
        }
      };

      const pollTimer = window.setInterval(() => {
        if (settled || exchangeInFlight) return;
        if (authTab.closed && closeGraceTimer === null) {
          closeGraceTimer = window.setTimeout(async () => {
            if (settled || exchangeInFlight) return;
            await trySyncFromReadyEvent(null);
            if (!settled && !exchangeInFlight) {
              finishError('新打开的 Holos 授权标签页已关闭');
            }
          }, 1500);
        }
      }, 400);

      window.addEventListener('message', onMessage);
      window.addEventListener('storage', onStorage);
    });
  };

  const handleHolosLogin = async () => {
    setErr('');
    setMsg('');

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
      setPreparedWebAuth({
        baseUrl,
        clientId: cfg.client_id,
        scopes: cfg.scopes || 'openid profile email',
        redirectUri,
        state,
        verifier,
        challenge,
        tabAuthorizeUrl,
        redirectAuthorizeUrl: `${baseUrl}/oauth2/authorize?${redirectParams.toString()}`,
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

  const formatMB = (b: number) => (b / (1024 * 1024)).toFixed(2);
  const quotaBytes = user?.quota_bytes && user.quota_bytes > 0 ? user.quota_bytes : 64 * 1024 * 1024;
  const usedBytes = user?.used_bytes || 0;
  const currentTier = user?.membership?.current_tier;

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cloud size={18} color="var(--accent)" /> {user ? 'Holos 云端账号' : 'Holos 统一登录'}
          </h3>
          <button className="btn btn-icon" onClick={onClose} title="关闭" aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        {user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt=""
                    style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border)' }}
                  />
                ) : (
                  <div className="vault-avatar-fallback" style={{ width: 42, height: 42 }}>
                    {(user.display_name || user.username || 'U').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span>{user.display_name || user.username || user.email}</span>
                    {currentTier && <span className="tier-pill">{currentTier.full_name}</span>}
                  </div>
                  {user.email && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{user.email}</div>}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 10px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  好友用户 ID：<code className="mono" style={{ color: 'var(--text)' }}>{user.id}</code>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(user.id).then(() => {
                      setCopiedId(true);
                      dialog.toast('已复制用户 ID，可发给好友添加', 'success');
                      setTimeout(() => setCopiedId(false), 1500);
                    });
                  }}
                >
                  {copiedId ? <Check size={12} /> : <Copy size={12} />} {copiedId ? '已复制' : '复制'}
                </button>
              </div>

              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                <span>云端资源仓已用空间</span>
                <strong className="mono">{formatMB(usedBytes)} MB / {formatMB(quotaBytes)} MB</strong>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {onOpenResourceVault && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ justifyContent: 'center' }}
                  onClick={() => {
                    onClose();
                    onOpenResourceVault();
                  }}
                >
                  <HardDrive size={15} /> 进入「资源仓」管理云端文件与空间
                </button>
              )}
              <div style={{ display: 'flex', gap: 8 }}>
                {onOpenMembership && (
                  <button
                    type="button"
                    className="btn"
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => {
                      onClose();
                      onOpenMembership();
                    }}
                  >
                    会员权益
                  </button>
                )}
                <a className="btn" style={{ flex: 1, justifyContent: 'center' }} href={holosBaseUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} /> 管理 Holos 账号
                </a>
                <button type="button" className="btn btn-danger" onClick={() => void handleLogout()}>
                  <LogOut size={14} /> 退出登录
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 4 }}>
            <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
                <ShieldCheck size={17} color="var(--accent)" />
                <span>Holos 统一身份认证（三端通行）</span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                使用月印万川 Holos 账号一键登录 Logos，同步个人知识库、云端资源仓、好友协同、1 对 1 教学与加密模型配置。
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
