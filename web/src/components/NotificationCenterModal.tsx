import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, MessageSquare, RefreshCw, Sparkles, Trash2, UserPlus, Users, X } from 'lucide-react';
import { api } from '../api';
import { CloudUser, UserNotification } from '../types';
import { useI18n } from '../i18n';
import { useDialog } from './DialogContext';

interface Props {
  user: CloudUser | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onUnreadCountChange?: (count: number) => void;
  onSelectNotification?: (n: UserNotification) => void;
}

export const NotificationCenterModal: React.FC<Props> = ({
  user,
  onClose,
  onRequireAuth,
  onUnreadCountChange,
  onSelectNotification,
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const [items, setItems] = useState<UserNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.listNotifications(50);
      const filtered = (res.notifications || []).filter((x) => x.kind !== 'assistant_done' && !x.payload?.system_only);
      setItems(filtered);
      setUnreadCount(filtered.filter((x) => !x.is_read).length);
      onUnreadCountChange?.(filtered.filter((x) => !x.is_read).length);
    } catch (e: any) {
      dialog.toast(e?.message || tx('加载通知列表失败', 'Failed to load notifications'), 'error');
    } finally {
      setLoading(false);
    }
  }, [user?.id, onUnreadCountChange]);

  useEffect(() => {
    if (user) void load();
  }, [user?.id, load]);

  useEffect(() => {
    const onSSE = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type?: string }>).detail;
      if (detail?.type === 'notification' || detail?.type === 'friend_message') {
        void load();
      }
    };
    window.addEventListener('logos-sse-event', onSSE);
    return () => window.removeEventListener('logos-sse-event', onSSE);
  }, [load]);

  const handleMarkAllRead = async () => {
    try {
      await api.markNotificationsRead();
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
      setUnreadCount(0);
      onUnreadCountChange?.(0);
      dialog.toast(tx('已全部标为已读', 'All marked as read'), 'success');
    } catch (e: any) {
      dialog.toast(e?.message || tx('操作失败', 'Operation failed'), 'error');
    }
  };

  const handleClear = async () => {
    try {
      await api.clearNotifications();
      setItems([]);
      setUnreadCount(0);
      onUnreadCountChange?.(0);
      dialog.toast(tx('通知记录已清空', 'Notifications cleared'), 'info');
    } catch (e: any) {
      dialog.toast(e?.message || tx('清空失败', 'Failed to clear'), 'error');
    }
  };

  const renderIcon = (kind: string) => {
    if (kind === 'assistant_done') return <Sparkles size={14} color="var(--accent)" />;
    if (kind === 'scheduler_alert') return <Bell size={14} color="var(--accent)" />;
    if (kind === 'friend_message') return <MessageSquare size={14} color="var(--ok)" />;
    if (kind === 'friend_request' || kind === 'friend_accepted') return <UserPlus size={14} color="var(--accent)" />;
    if (kind === 'collab_update') return <Users size={14} color="var(--accent)" />;
    return <Bell size={14} color="var(--text-muted)" />;
  };

  const handleClickItem = async (item: UserNotification) => {
    if (!item.is_read) {
      try {
        await api.markNotificationsRead([item.id]);
        setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, is_read: true } : x)));
        const nextUnread = Math.max(0, unreadCount - 1);
        setUnreadCount(nextUnread);
        onUnreadCountChange?.(nextUnread);
      } catch {}
    }
    onSelectNotification?.(item);
  };

  return (
    <div className="modal-backdrop">
      <div
        className="modal-card"
        style={{ maxWidth: 560, maxHeight: '86dvh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bell size={18} color="var(--accent)" />
            <span>{tx('通知中心', 'Notifications')}</span>
            {unreadCount > 0 && (
              <span className="badge badge-danger" style={{ fontSize: 10.5 }}>{unreadCount} {tx('未读', 'unread')}</span>
            )}
          </h3>
          <div style={{ display: 'flex', gap: 6 }}>
            {user && items.length > 0 && (
              <>
                <button type="button" className="btn btn-sm" onClick={() => void handleMarkAllRead()} title={tx('全部标为已读', 'Mark all read')}>
                  <CheckCheck size={13} /> {tx('已读', 'Read All')}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => void handleClear()} title={tx('清空通知', 'Clear all')}>
                  <Trash2 size={13} />
                </button>
              </>
            )}
            {user && (
              <button type="button" className="btn btn-icon" disabled={loading} onClick={() => void load()} title={tx('刷新', 'Refresh')}>
                <RefreshCw size={15} className={loading ? 'spin' : ''} />
              </button>
            )}
            <button type="button" className="btn btn-icon" onClick={onClose} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}>
              <X size={16} />
            </button>
          </div>
        </div>

        {!user ? (
          <div style={{ textAlign: 'center', padding: '26px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <Bell size={34} color="var(--accent)" />
            <div style={{ fontWeight: 600 }}>{tx('登录后同步云端通知中心', 'Sign in to sync cloud notifications')}</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', maxWidth: 360 }}>
              {tx(
                '登录 Holos 账号后，Logos 助手长任务完成、好友消息与好友申请将跨桌面端/移动端实时推送提醒。',
                'Sign in with Holos to receive real-time cross-device alerts for friend messages, requests, and updates.',
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose();
                onRequireAuth();
              }}
            >
              {tx('前往 Holos 登录', 'Sign in with Holos')}
            </button>
          </div>
        ) : (
          <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {loading && items.length === 0 ? (
              <div className="storage-empty-row">{tx('正在同步最新通知...', 'Syncing notifications...')}</div>
            ) : items.length === 0 ? (
              <div className="storage-empty-row">{tx('暂无通知记录，收到好友消息或系统动态时会在此实时呈现', 'No notifications yet')}</div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className={`notify-item-card ${!n.is_read ? 'is-unread' : ''}`}
                  onClick={() => void handleClickItem(n)}
                >
                  <div className="notify-item-icon">{renderIcon(n.kind)}</div>
                  <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{n.title}</span>
                      {!n.is_read && <span className="notify-unread-dot" />}
                    </div>
                    {n.body && (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.45 }}>
                        {n.body}
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      {n.created_at ? n.created_at.slice(0, 19).replace('T', ' ') : ''}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
