import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldOff, X } from 'lucide-react';
import { api } from '../api';
import { browserLocalStore } from '../services/localStore';
import type { LockDescriptor } from '../types';

export type PasswordModalMode = 'unlock' | 'set' | 'remove';

export interface PasswordModalProps {
  open: boolean;
  mode: PasswordModalMode;
  targetType: LockDescriptor['target_type'];
  targetId?: string;
  scope?: string;
  relPath?: string;
  title?: string;
  storage?: 'cloud' | 'local';
  hasExistingPassword?: boolean;
  description?: string;
  onClose: () => void;
  onSuccess?: (result: {
    mode: PasswordModalMode;
    targetType: LockDescriptor['target_type'];
    targetId?: string;
    scope?: string;
    relPath?: string;
    unlockedUntil?: number;
    book?: any;
    doc?: any;
    storageOverview?: any;
  }) => void | Promise<void>;
}

const TARGET_LABEL: Record<LockDescriptor['target_type'], string> = {
  doc: '文档',
  book: '书籍',
  vault: '资源仓条目',
};

export const PasswordModal: React.FC<PasswordModalProps> = ({
  open,
  mode,
  targetType,
  targetId = '',
  scope = '',
  relPath = '',
  title = '',
  storage = 'cloud',
  hasExistingPassword = false,
  description,
  onClose,
  onSuccess,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');
  const firstInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setCurrentPassword('');
    setPassword('');
    setConfirmPassword('');
    setShowPwd(false);
    setErr('');
    setSubmitting(false);
    const t = window.setTimeout(() => firstInputRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [open, mode, targetType, targetId, scope, relPath]);

  if (!open) return null;

  const effStorage: 'cloud' | 'local' = targetType === 'vault' ? 'cloud' : storage;
  const displayName = (title || relPath || targetId || TARGET_LABEL[targetType]).trim();
  const typeLabel = TARGET_LABEL[targetType] || '资源';

  const heading =
    mode === 'unlock'
      ? `解锁${typeLabel}`
      : mode === 'remove'
      ? `移除${typeLabel}密码`
      : hasExistingPassword
      ? `修改${typeLabel}密码`
      : `设置${typeLabel}密码`;

  const hintText =
    description ||
    (mode === 'unlock'
      ? '输入密码解锁后，1 小时内本人与 Logos 助手均可免密访问该条目。'
      : mode === 'remove'
      ? '验证当前密码后将彻底取消该条目的密码保护。'
      : '设置密码后将立即锁定生效，且受密码保护的资源无法发布至共享区。');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErr('');

    if (mode === 'set') {
      if (hasExistingPassword && !currentPassword.trim()) {
        setErr('请输入原密码');
        return;
      }
      if (!password.trim()) {
        setErr('请输入新密码');
        return;
      }
      if (password !== confirmPassword) {
        setErr('两次输入的新密码不一致');
        return;
      }
    } else if (!password.trim()) {
      setErr('请输入密码');
      return;
    }

    setSubmitting(true);
    try {
      let result: any = {};
      if (effStorage === 'local' && (targetType === 'doc' || targetType === 'book')) {
        if (mode === 'unlock') {
          if (targetType === 'book') {
            const r = await browserLocalStore.unlockBook(targetId, password);
            result = { book: r.book, unlockedUntil: r.unlocked_until };
          } else {
            const r = await browserLocalStore.unlockDoc(targetId, password);
            result = { doc: r.doc, unlockedUntil: r.unlocked_until };
          }
        } else if (mode === 'set') {
          if (targetType === 'book') {
            const b = await browserLocalStore.setBookPassword(targetId, password, currentPassword);
            result = { book: b };
          } else {
            const d = await browserLocalStore.setDocPassword(targetId, password, currentPassword);
            result = { doc: d };
          }
        } else {
          if (targetType === 'book') {
            const b = await browserLocalStore.removeBookPassword(targetId, password);
            result = { book: b };
          } else {
            const d = await browserLocalStore.removeDocPassword(targetId, password);
            result = { doc: d };
          }
        }
      } else {
        const reqPayload = {
          target_type: targetType,
          target_id: targetId,
          scope,
          path: relPath,
          password,
          current_password: currentPassword,
        };
        if (mode === 'unlock') {
          const r = await api.securityUnlock(reqPayload);
          result = { book: r.book, doc: r.doc, storageOverview: r.storage, unlockedUntil: r.unlocked_until };
        } else if (mode === 'set') {
          const r = await api.securityLock(reqPayload);
          result = { book: r.book, doc: r.doc, storageOverview: r.storage };
        } else {
          const r = await api.securityRemovePassword(reqPayload);
          result = { book: r.book, doc: r.doc, storageOverview: r.storage };
        }
      }

      if (onSuccess) {
        await onSuccess({
          mode,
          targetType,
          targetId,
          scope,
          relPath,
          ...result,
        });
      }
      onClose();
    } catch (e2: any) {
      setErr(e2?.message || '密码验证或设置失败');
    } finally {
      setSubmitting(false);
    }
  };

  const IconComp = mode === 'unlock' ? KeyRound : mode === 'remove' ? ShieldOff : Lock;

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 1120 }}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget && !submitting) onClose();
      }}
    >
      <div className="modal-card" style={{ maxWidth: 420, width: '92vw', padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
              background: 'var(--accent-dim)',
              color: 'var(--accent)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <IconComp size={16} />
          </span>
          <div>
            <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text)' }}>{heading}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 290, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {displayName}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          aria-label="关闭"
          disabled={submitting}
          onClick={onClose}
          style={{ border: 'none', background: 'transparent' }}
        >
          <X size={16} />
        </button>
      </div>

      <p style={{ margin: '0 0 12px', fontSize: 12.5, lineHeight: 1.5, color: 'var(--text-muted)' }}>
        {hintText}
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {mode === 'set' && hasExistingPassword && (
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 500, marginBottom: 4, color: 'var(--text-muted)' }}>
              原密码
            </label>
            <input
              ref={firstInputRef}
              type={showPwd ? 'text' : 'password'}
              className="input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="请输入原密码"
              autoComplete="current-password"
            />
          </div>
        )}

        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 500, marginBottom: 4, color: 'var(--text-muted)' }}>
            {mode === 'set' ? '新密码' : '密码'}
          </label>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              ref={mode === 'set' && hasExistingPassword ? undefined : firstInputRef}
              type={showPwd ? 'text' : 'password'}
              className="input"
              style={{ paddingRight: 36, width: '100%' }}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'set' ? '输入访问密码' : '请输入密码'}
              autoComplete={mode === 'set' ? 'new-password' : 'current-password'}
            />
            <button
              type="button"
              aria-label={showPwd ? '隐藏密码' : '显示密码'}
              onClick={() => setShowPwd((v) => !v)}
              style={{
                position: 'absolute',
                right: 8,
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'inline-flex',
                padding: 4,
              }}
            >
              {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        {mode === 'set' && (
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 500, marginBottom: 4, color: 'var(--text-muted)' }}>
              确认密码
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              className="input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="请再次输入密码"
              autoComplete="new-password"
            />
          </div>
        )}

        {err && (
          <div
            style={{
              padding: '7px 10px',
              borderRadius: 8,
              fontSize: 12.5,
              color: 'var(--danger)',
              background: 'var(--danger-dim)',
              border: '1px solid var(--danger)',
            }}
          >
            {err}
          </div>
        )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn-sm" disabled={submitting} onClick={onClose}>
              取消
            </button>
            <button
              type="submit"
              className={`btn btn-sm ${mode === 'remove' ? 'btn-danger' : 'btn-primary'}`}
              disabled={submitting}
            >
              {submitting ? '处理中...' : mode === 'unlock' ? '解锁（1 小时有效）' : mode === 'remove' ? '确认移除' : '确认设密'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
