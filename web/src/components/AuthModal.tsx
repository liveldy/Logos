import React, { useState } from 'react';
import { Cloud, LogOut, Mail, ShieldCheck, User, X } from 'lucide-react';
import { api, getCloudServerUrl, setAuthToken, setCloudServerUrl } from '../api';
import { CloudUser } from '../types';

interface Props {
  user: CloudUser | null;
  onClose: () => void;
  onAuthenticated: (u: CloudUser | null) => void;
}

export const AuthModal: React.FC<Props> = ({ user, onClose, onAuthenticated }) => {
  const [tab, setTab] = useState<'login' | 'reg_user' | 'reg_email'>('login');
  const [cloudUrl, setCloudUrlInput] = useState(getCloudServerUrl());
  const [account, setAccount] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const formatMB = (b: number) => (b / (1024 * 1024)).toFixed(2);

  const sendCode = async () => {
    setErr('');
    setMsg('');
    if (!email.trim()) {
      setErr('请先输入邮箱地址');
      return;
    }
    setCloudServerUrl(cloudUrl);
    setCodeBusy(true);
    try {
      const res = await api.sendEmailCode(email.trim());
      setMsg(res.message || '验证码已发送，请查收邮件');
    } catch (e: any) {
      setErr(e.message || '发送验证码失败');
    } finally {
      setCodeBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    setCloudServerUrl(cloudUrl);
    setBusy(true);
    try {
      if (tab === 'login') {
        const res = await api.loginCloud(account.trim(), password);
        onAuthenticated(res.user);
        onClose();
      } else if (tab === 'reg_user') {
        const res = await api.registerCloud({ mode: 'username', username: username.trim(), password });
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await api.registerCloud({ mode: 'email', email: email.trim(), code: code.trim(), username: username.trim() || undefined, password });
        onAuthenticated(res.user);
        onClose();
      }
    } catch (e: any) {
      setErr(e.message || '操作失败');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    setAuthToken('');
    onAuthenticated(null);
    onClose();
  };

  const quotaPct = user ? Math.min(100, Math.round((user.used_bytes / Math.max(1, user.quota_bytes)) * 100)) : 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cloud size={18} color="var(--accent)" /> Logos 云端账户 (64MB 配额)
          </h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="msg-bubble" style={{ alignSelf: 'stretch' }}>
              <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 4 }}>
                {user.username || user.email}
              </div>
              {user.email && <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>邮箱：{user.email}</div>}
              <div style={{ fontSize: 12, color: 'var(--text-faint)', marginTop: 4 }}>云端地址：{getCloudServerUrl()}</div>

              <div style={{ marginTop: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                  <span>云端空间用量</span>
                  <strong>
                    {formatMB(user.used_bytes)} MB / {formatMB(user.quota_bytes)} MB ({quotaPct}%)
                  </strong>
                </div>
                <div style={{ height: 8, background: 'var(--bg-input)', borderRadius: 99, overflow: 'hidden', border: '1px solid var(--border)' }}>
                  <div
                    style={{
                      width: `${quotaPct}%`,
                      height: '100%',
                      background: quotaPct > 85 ? 'var(--danger)' : 'var(--accent)',
                      transition: 'width 0.25s',
                    }}
                  />
                </div>
              </div>
            </div>

            <button className="btn btn-danger" onClick={handleLogout}>
              <LogOut size={14} /> 退出云端登录（保留本地书库）
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${tab === 'login' ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => { setTab('login'); setErr(''); setMsg(''); }}
              >
                <ShieldCheck size={13} /> 登录 (账密/邮密)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${tab === 'reg_user' ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => { setTab('reg_user'); setErr(''); setMsg(''); }}
              >
                <User size={13} /> 账密注册
              </button>
              <button
                type="button"
                className={`btn btn-sm ${tab === 'reg_email' ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => { setTab('reg_email'); setErr(''); setMsg(''); }}
              >
                <Mail size={13} /> 邮密注册
              </button>
            </div>

            <div>
              <label style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>云端服务器地址</label>
              <input
                className="input mono"
                value={cloudUrl}
                onChange={(e) => setCloudUrlInput(e.target.value)}
                placeholder="http://110.42.63.153:7788"
              />
            </div>

            {tab === 'login' && (
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>用户名或邮箱</label>
                <input className="input" value={account} onChange={(e) => setAccount(e.target.value)} placeholder="输入用户名或绑定邮箱" required />
              </div>
            )}

            {tab === 'reg_user' && (
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>用户名（3~32 位）</label>
                <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="例如: logos_user" required />
              </div>
            )}

            {tab === 'reg_email' && (
              <>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>邮箱地址</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" required />
                    <button type="button" className="btn btn-sm" disabled={codeBusy} onClick={sendCode} style={{ whiteSpace: 'nowrap' }}>
                      {codeBusy ? '发送中...' : '发送验证码'}
                    </button>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>邮箱验证码（通过 SMTP 7781 发送）</label>
                  <input className="input mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder="6 位数字验证码" />
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>可选用户名（便于账密双登录）</label>
                  <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="留空则仅使用邮箱登录" />
                </div>
              </>
            )}

            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>密码（至少 6 位）</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" required />
            </div>

            {err && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}
            {msg && <div style={{ color: 'var(--ok)', fontSize: 12.5 }}>{msg}</div>}

            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? '处理中...' : tab === 'login' ? '立即登录云端' : '注册并领取 64MB 云端空间'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
