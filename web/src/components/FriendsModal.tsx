import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  GraduationCap,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import { CloudUser, FriendEntry, FriendsOverview, FriendUserProfile } from '../types';
import { useDialog } from './DialogContext';

interface Props {
  user: CloudUser | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onPendingCountChange?: (count: number) => void;
  onStartTeachingWithFriend?: (friend: FriendEntry) => void;
  onStartCollabWithFriend?: (friend: FriendEntry) => void;
}

export const FriendsModal: React.FC<Props> = ({
  user,
  onClose,
  onRequireAuth,
  onPendingCountChange,
  onStartTeachingWithFriend,
  onStartCollabWithFriend,
}) => {
  const dialog = useDialog();
  const [overview, setOverview] = useState<FriendsOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'list' | 'requests' | 'add'>('list');
  const [copiedId, setCopiedId] = useState(false);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<FriendUserProfile[]>([]);
  const [searchErr, setSearchErr] = useState('');
  const [greeting, setGreeting] = useState('');
  const [sendingTo, setSendingTo] = useState('');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const ov = await api.getFriendsOverview();
      setOverview(ov);
      onPendingCountChange?.(ov.pending_count || 0);
    } catch (e: any) {
      dialog.toast(e?.message || '加载好友列表失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (user) {
      void load();
    }
  }, [user?.id, load]);

  useEffect(() => {
    const onSSE = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type?: string }>).detail;
      if (detail?.type === 'friends_updated') {
        void load();
      }
    };
    window.addEventListener('logos-sse-event', onSSE);
    return () => window.removeEventListener('logos-sse-event', onSSE);
  }, [load]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setSearchErr('');
    try {
      const res = await api.searchFriendUsers(q);
      setSearchResults(res.users || (res.user ? [res.user] : []));
    } catch (err: any) {
      setSearchResults([]);
      setSearchErr(err?.message || '未找到匹配用户');
    } finally {
      setSearching(false);
    }
  };

  const handleSendReq = async (toUid: string) => {
    setSendingTo(toUid);
    try {
      await api.sendFriendRequest(toUid, greeting.trim() || '请求添加你为 Logos 好友');
      dialog.toast('好友申请已发送', 'success');
      setGreeting('');
      await load();
    } catch (e: any) {
      dialog.toast(e?.message || '发送申请失败', 'error');
    } finally {
      setSendingTo('');
    }
  };

  const handleRespond = async (reqId: string, action: 'accept' | 'reject') => {
    try {
      await api.respondFriendRequest(reqId, action);
      dialog.toast(action === 'accept' ? '已接受好友申请' : '已拒绝申请', action === 'accept' ? 'success' : 'info');
      await load();
    } catch (e: any) {
      dialog.toast(e?.message || '处理申请失败', 'error');
    }
  };

  const handleEditRemark = async (f: FriendEntry) => {
    const next = await dialog.prompt({
      title: `设置好友备注`,
      message: `为 ${f.display_name} (${f.friend_id}) 设置备注名称：`,
      defaultValue: f.remark || '',
    });
    if (next === null) return;
    try {
      await api.updateFriendRemark(f.friend_id, next.trim());
      dialog.toast('备注已更新', 'success');
      await load();
    } catch (e: any) {
      dialog.toast(e?.message || '更新备注失败', 'error');
    }
  };

  const handleRemove = async (f: FriendEntry) => {
    const ok = await dialog.confirm({
      title: '删除好友',
      message: `确认解除与 ${f.remark || f.display_name} 的好友关系？`,
      confirmText: '确认解除',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.removeFriend(f.friend_id);
      dialog.toast('已解除好友关系', 'info');
      await load();
    } catch (e: any) {
      dialog.toast(e?.message || '操作失败', 'error');
    }
  };

  const myId = overview?.me?.id || user?.id || '';
  const friends = overview?.friends || [];
  const incoming = overview?.incoming_requests || [];
  const outgoing = overview?.outgoing_requests || [];
  const friendIds = new Set(friends.map((f) => f.friend_id));

  return (
    <div className="modal-backdrop">
      <div
        className="modal-card"
        style={{ maxWidth: 600, maxHeight: '88dvh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} color="var(--accent)" /> 好友与协作圈
          </h3>
          <div style={{ display: 'flex', gap: 6 }}>
            {user && (
              <button className="btn btn-icon" disabled={loading} onClick={() => void load()} title="刷新">
                <RefreshCw size={15} className={loading ? 'spin' : ''} />
              </button>
            )}
            <button className="btn btn-icon" onClick={onClose} title="关闭" aria-label="关闭">
              <X size={16} />
            </button>
          </div>
        </div>

        {!user ? (
          <div style={{ textAlign: 'center', padding: '26px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <Users size={34} color="var(--accent)" />
            <div style={{ fontWeight: 600 }}>登录后启用好友系统</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', maxWidth: 360 }}>
              通过用户 ID 互加好友后，即可开展 1 对 1 教学课程及好友与各自 AI 联合创作协作。
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose();
                onRequireAuth();
              }}
            >
              前往 Holos 登录
            </button>
          </div>
        ) : (
          <>
            {/* My User ID bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
                padding: '8px 12px',
                borderRadius: 10,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                marginBottom: 10,
              }}
            >
              <div style={{ fontSize: 12.5 }}>
                我的用户 ID：<code className="mono" style={{ fontWeight: 600 }}>{myId}</code>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  void navigator.clipboard.writeText(myId).then(() => {
                    setCopiedId(true);
                    dialog.toast('已复制用户 ID', 'success');
                    setTimeout(() => setCopiedId(false), 1500);
                  });
                }}
              >
                {copiedId ? <Check size={12} /> : <Copy size={12} />} {copiedId ? '已复制' : '复制我的 ID'}
              </button>
            </div>

            {/* Sub-tabs */}
            <div className="settings-tabs-bar" style={{ marginBottom: 10 }}>
              <button
                type="button"
                className={`settings-tab-btn ${tab === 'list' ? 'active' : ''}`}
                onClick={() => setTab('list')}
              >
                我的好友 ({friends.length})
              </button>
              <button
                type="button"
                className={`settings-tab-btn ${tab === 'requests' ? 'active' : ''}`}
                onClick={() => setTab('requests')}
              >
                好友申请 {incoming.length > 0 && <span className="badge badge-danger" style={{ marginLeft: 4 }}>{incoming.length}</span>}
              </button>
              <button
                type="button"
                className={`settings-tab-btn ${tab === 'add' ? 'active' : ''}`}
                onClick={() => setTab('add')}
              >
                <UserPlus size={13} /> 通过 ID 添加
              </button>
            </div>

            <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {tab === 'list' && (
                friends.length === 0 ? (
                  <div className="storage-empty-row">
                    暂无好友，点击「通过 ID 添加」输入好友用户 ID 发起连接
                  </div>
                ) : (
                  friends.map((f) => (
                    <div key={f.id} className="storage-item-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                        <div className="vault-avatar-fallback" style={{ width: 34, height: 34, fontSize: 13 }}>
                          {(f.remark || f.display_name || f.username || 'F').slice(0, 1).toUpperCase()}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 600, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span>{f.remark || f.display_name}</span>
                            {f.remark && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>({f.display_name})</span>}
                            <span className="badge mono" style={{ fontSize: 10 }}>{f.friend_id}</span>
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>@{f.username}</div>
                        </div>
                      </div>
                      <div className="storage-row-actions">
                        {onStartTeachingWithFriend && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="发起 1 对 1 教学课程"
                            onClick={() => {
                              onClose();
                              onStartTeachingWithFriend(f);
                            }}
                          >
                            <GraduationCap size={12} /> 教学
                          </button>
                        )}
                        {onStartCollabWithFriend && (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            title="邀请加入协同文档/书籍创作"
                            onClick={() => {
                              onClose();
                              onStartCollabWithFriend(f);
                            }}
                          >
                            <UserCheck size={12} /> 协作
                          </button>
                        )}
                        <button type="button" className="btn btn-sm" onClick={() => void handleEditRemark(f)} title="改备注">
                          备注
                        </button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleRemove(f)} title="删除好友">
                          <UserMinus size={12} />
                        </button>
                      </div>
                    </div>
                  ))
                )
              )}

              {tab === 'requests' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                      收到的好友申请 ({incoming.length})
                    </div>
                    {incoming.length === 0 ? (
                      <div className="storage-empty-row">暂无待处理的好友申请</div>
                    ) : (
                      incoming.map((r) => (
                        <div key={r.id} className="storage-item-row" style={{ marginBottom: 6 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 600, fontSize: 13 }}>
                              {r.from_user?.display_name || r.from_user_id}
                              <span className="badge mono" style={{ marginLeft: 6, fontSize: 10 }}>{r.from_user_id}</span>
                            </div>
                            {r.message && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>附言：{r.message}</div>}
                          </div>
                          <div className="storage-row-actions">
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleRespond(r.id, 'accept')}>
                              同意
                            </button>
                            <button type="button" className="btn btn-sm" onClick={() => void handleRespond(r.id, 'reject')}>
                              拒绝
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                      我发出的申请 ({outgoing.length})
                    </div>
                    {outgoing.length === 0 ? (
                      <div className="storage-empty-row">暂无待对方同意的申请</div>
                    ) : (
                      outgoing.map((r) => (
                        <div key={r.id} className="storage-item-row" style={{ marginBottom: 6 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 600, fontSize: 13 }}>
                              {r.to_user?.display_name || r.to_user_id}
                              <span className="badge mono" style={{ marginLeft: 6, fontSize: 10 }}>{r.to_user_id}</span>
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>等待对方确认</div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={async () => {
                              await api.cancelFriendRequest(r.id);
                              await load();
                            }}
                          >
                            撤回
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'add' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <form onSubmit={handleSearch} style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input mono"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="输入对方完整用户 ID（或用户名关键词）"
                    />
                    <button type="submit" className="btn btn-primary" disabled={searching}>
                      <Search size={14} /> {searching ? '查找中' : '查找'}
                    </button>
                  </form>

                  <input
                    className="input"
                    value={greeting}
                    onChange={(e) => setGreeting(e.target.value)}
                    placeholder="验证消息（可选，如：你好，一起协同编辑文档）"
                  />

                  {searchErr && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{searchErr}</div>}

                  {searchResults.map((u) => {
                    const already = friendIds.has(u.id);
                    const isSelf = u.id === myId;
                    return (
                      <div key={u.id} className="storage-item-row">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 600, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span>{u.display_name || u.username}</span>
                            <span className="badge mono" style={{ fontSize: 10.5 }}>{u.id}</span>
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>@{u.username}</div>
                        </div>
                        {isSelf ? (
                          <span className="badge">当前账号</span>
                        ) : already ? (
                          <span className="badge badge-ok">已是好友</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={sendingTo === u.id}
                            onClick={() => void handleSendReq(u.id)}
                          >
                            <UserPlus size={12} /> {sendingTo === u.id ? '发送中' : '加好友'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
