import React, { useState } from 'react';
import { Cloud, LogOut, Mail, ShieldCheck, X } from 'lucide-react';
import { api, setAuthToken } from '../api';
import { CloudUser } from '../types';

interface Props {
  user: CloudUser | null;
  onClose: () => void;
  onAuthenticated: (u: CloudUser | null) => void;
}

export const AuthModal: React.FC<Props> = ({ user, onClose, onAuthenticated }) => {
  // #8 Registration only supports email+code+password; Login accepts account(username) OR email + password
  const [tab, setTab] = useState<'login' | 'register'>('login');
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
    setBusy(true);
    try {
      if (tab === 'login') {
        const res = await api.loginCloud(account.trim(), password);
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await api.registerCloud({
          mode: 'email',
          email: email.trim(),
          code: code.trim(),
          username: username.trim() || undefined,
          password,
        });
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
      <div className="modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cloud size={18} color="var(--accent)" /> 云端账户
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

              <div style={{ marginTop: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                  <span>存储配额</span>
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
              <LogOut size={14} /> 退出登录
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
                <ShieldCheck size={13} /> 登录
              </button>
              <button
                type="button"
                className={`btn btn-sm ${tab === 'register' ? 'btn-primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => { setTab('register'); setErr(''); setMsg(''); }}
              >
                <Mail size={13} /> 邮箱注册
              </button>
            </div>

            {tab === 'login' ? (
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>用户名或邮箱</label>
                <input
                  className="input"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  placeholder="输入用户名或邮箱"
                  required
                />
              </div>
            ) : (
              <>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>邮箱</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      required
                    />
                    <button type="button" className="btn btn-sm" disabled={codeBusy} onClick={sendCode} style={{ whiteSpace: 'nowrap' }}>
                      {codeBusy ? '发送中...' : '发送验证码'}
                    </button>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>验证码</label>
                  <input className="input mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder="6 位邮箱验证码" required />
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>用户名（可选，便于账密登录）</label>
                  <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="3~32 位用户名" />
                </div>
              </>
            )}

            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>密码</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="至少 6 位密码" required />
            </div>

            {err && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}
            {msg && <div style={{ color: 'var(--ok)', fontSize: 12.5 }}>{msg}</div>}

            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? '处理中...' : tab === 'login' ? '登录' : '注册'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
