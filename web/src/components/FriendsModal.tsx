import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  GraduationCap,
  MessageSquare,
  QrCode,
  RefreshCw,
  Search,
  Send,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api, resolvePublicAddFriendUrl } from '../api';
import { CloudUser, FriendDirectMessage, FriendEntry, FriendsOverview, FriendUserProfile } from '../types';
import { useDialog } from './DialogContext';
import { LogosQRCardContent } from './LogosQRCard';
import { MarkdownLatexView } from './MarkdownLatexView';

interface Props {
  user: CloudUser | null;
  theme?: 'dark' | 'light';
  initialAddFriendId?: string;
  initialChatFriendId?: string;
  onClose: () => void;
  onRequireAuth: () => void;
  onPendingCountChange?: (count: number) => void;
  onUnreadCountChange?: (count: number) => void;
  onStartTeachingWithFriend?: (friend: FriendEntry) => void;
  onStartCollabWithFriend?: (friend: FriendEntry) => void;
}

export const FriendsModal: React.FC<Props> = ({
  user,
  theme = 'dark',
  initialAddFriendId,
  initialChatFriendId,
  onClose,
  onRequireAuth,
  onPendingCountChange,
  onUnreadCountChange,
  onStartTeachingWithFriend,
  onStartCollabWithFriend,
}) => {
  const dialog = useDialog();
  const [overview, setOverview] = useState<FriendsOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'list' | 'requests' | 'add'>(initialAddFriendId ? 'add' : 'list');
  const [copiedId, setCopiedId] = useState(false);
  const [showMobileQr, setShowMobileQr] = useState(false);

  const [query, setQuery] = useState(initialAddFriendId || '');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<FriendUserProfile[]>([]);
  const [searchErr, setSearchErr] = useState('');
  const [greeting, setGreeting] = useState('');
  const [sendingTo, setSendingTo] = useState('');

  // Direct Markdown Chat state
  const [chatFriend, setChatFriend] = useState<FriendEntry | null>(null);
  const [chatMsgs, setChatMsgs] = useState<FriendDirectMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const autoOpenedChatRef = useRef<string>('');
  const autoSearchedRef = useRef<string>('');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const ov = await api.getFriendsOverview();
      setOverview(ov);
      onPendingCountChange?.(ov.pending_count || 0);
      onUnreadCountChange?.(ov.total_unread_messages || 0);
    } catch (e: any) {
      dialog.toast(e?.message || '加载好友列表失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [user?.id, onPendingCountChange, onUnreadCountChange]);

  useEffect(() => {
    if (user) {
      void load();
    }
  }, [user?.id, load]);

  const openChatWithFriend = useCallback(async (f: FriendEntry) => {
    setChatFriend(f);
    setLoadingChat(true);
    try {
      const msgs = await api.listFriendMessages(f.friend_id, 100);
      setChatMsgs(msgs);
      void load();
    } catch (e: any) {
      dialog.toast(e?.message || '加载好友聊天记录失败', 'error');
    } finally {
      setLoadingChat(false);
    }
  }, [load]);

  useEffect(() => {
    if (!user || !initialAddFriendId || autoSearchedRef.current === initialAddFriendId) return;
    autoSearchedRef.current = initialAddFriendId;
    setTab('add');
    setQuery(initialAddFriendId);
    setChatFriend(null);
    setSearching(true);
    setSearchErr('');
    void api.searchFriendUsers(initialAddFriendId).then((res) => {
      setSearchResults(res.users || (res.user ? [res.user] : []));
    }).catch((err: any) => {
      setSearchResults([]);
      setSearchErr(err?.message || '未找到该二维码对应用户');
    }).finally(() => {
      setSearching(false);
    });
  }, [user?.id, initialAddFriendId]);

  useEffect(() => {
    if (!overview || !initialChatFriendId || autoOpenedChatRef.current === initialChatFriendId) return;
    const hit = overview.friends.find((f) => f.friend_id === initialChatFriendId);
    if (hit) {
      autoOpenedChatRef.current = initialChatFriendId;
      void openChatWithFriend(hit);
    }
  }, [overview, initialChatFriendId, openChatWithFriend]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMsgs.length, chatFriend?.friend_id]);

  useEffect(() => {
    const onSSE = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type?: string; data?: any }>).detail;
      if (detail?.type === 'friends_updated') {
        void load();
        return;
      }
      if (detail?.type === 'friend_message') {
        const msgObj = detail?.data?.message as FriendDirectMessage | undefined;
        if (chatFriend && msgObj && (msgObj.sender_id === chatFriend.friend_id || msgObj.recipient_id === chatFriend.friend_id)) {
          void openChatWithFriend(chatFriend);
        } else {
          void load();
        }
      }
    };
    window.addEventListener('logos-sse-event', onSSE);
    return () => window.removeEventListener('logos-sse-event', onSSE);
  }, [load, chatFriend, openChatWithFriend]);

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

  const handleSendDirectMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const content = chatInput.trim();
    if (!chatFriend || !content || sendingChat) return;
    setSendingChat(true);
    setChatInput('');
    try {
      const sent = await api.sendFriendMessage(chatFriend.friend_id, content);
      setChatMsgs((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      void load();
    } catch (err: any) {
      setChatInput(content);
      dialog.toast(err?.message || '发送消息失败', 'error');
    } finally {
      setSendingChat(false);
    }
  };

  const myId = overview?.me?.id || user?.id || '';
  const friends = overview?.friends || [];
  const incoming = overview?.incoming_requests || [];
  const outgoing = overview?.outgoing_requests || [];
  const friendIds = new Set(friends.map((f) => f.friend_id));
  const totalUnread = overview?.total_unread_messages || 0;

  return (
    <div className="modal-backdrop">
      <div
        className="modal-card friends-modal-fixed"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexShrink: 0 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} color="var(--accent)" />
            <span>{chatFriend ? `与 ${chatFriend.remark || chatFriend.display_name} 对话` : '好友与协作圈'}</span>
            {!chatFriend && totalUnread > 0 && (
              <span className="badge badge-danger" style={{ fontSize: 10.5 }}>{totalUnread} 未读</span>
            )}
          </h3>
          <div style={{ display: 'flex', gap: 6 }}>
            {user && !chatFriend && (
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
          <div style={{ textAlign: 'center', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '26px 12px' }}>
            <Users size={34} color="var(--accent)" />
            <div style={{ fontWeight: 600 }}>登录后启用好友系统</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', maxWidth: 360 }}>
              通过用户 ID 或扫描好友名片二维码互加好友，即可收发 Logos Markdown 消息、发起 1 对 1 教学或人机协作。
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
          <div className="friends-modal-body-grid">
            <div className="friends-main-col">
              {chatFriend ? (
                <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="friend-chat-topbar">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setChatFriend(null)}
                    >
                      <ArrowLeft size={13} /> 返回好友列表
                    </button>
                    <div style={{ flex: 1, minWidth: 0, fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      @{chatFriend.username} · <span className="mono">{chatFriend.friend_id}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      disabled={loadingChat}
                      onClick={() => void openChatWithFriend(chatFriend)}
                      title="刷新消息"
                    >
                      <RefreshCw size={13} className={loadingChat ? 'spin' : ''} />
                    </button>
                  </div>

                  <div className="friend-chat-thread">
                    {loadingChat && chatMsgs.length === 0 ? (
                      <div className="storage-empty-row">正在加载聊天记录...</div>
                    ) : chatMsgs.length === 0 ? (
                      <div className="storage-empty-row">
                        暂无消息记录，支持发送 Logos Markdown 与 LaTeX 公式；你的 Logos 助手也可代你发送消息。
                      </div>
                    ) : (
                      chatMsgs.map((m) => {
                        const isMine = m.sender_id === myId;
                        const isAI = m.sender_type === 'ai_assistant';
                        return (
                          <div
                            key={m.id}
                            className={`friend-chat-bubble-row ${isMine ? 'mine' : 'peer'}`}
                          >
                            <div className={`friend-chat-bubble ${isMine ? 'mine' : 'peer'} ${isAI ? 'ai-sent' : ''}`}>
                              <div className="friend-chat-meta">
                                <span style={{ fontWeight: 600 }}>
                                  {m.sender_name || (isMine ? user.display_name || user.username : chatFriend.remark || chatFriend.display_name)}
                                </span>
                                {isAI && (
                                  <span className="friend-ai-badge">
                                    <Bot size={11} />
                                    <span>{m.assistant_label || 'Logos AI 助手'}</span>
                                  </span>
                                )}
                                <span style={{ color: 'var(--text-muted)', fontSize: 10.5, marginLeft: 'auto' }}>
                                  {m.created_at ? m.created_at.slice(5, 16).replace('T', ' ') : ''}
                                </span>
                              </div>
                              <div className="friend-chat-md">
                                <MarkdownLatexView content={m.content} theme={theme} />
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form onSubmit={handleSendDirectMessage} className="friend-chat-composer">
                    <textarea
                      className="input friend-chat-textarea"
                      rows={3}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendDirectMessage();
                        }
                      }}
                      placeholder="输入消息（支持 Logos Markdown / $LaTeX$ 公式 / 代码块，Enter 发送，Shift+Enter 换行）"
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        支持标准 Markdown 与公式渲染；Logos 助手也可按需代发好友消息
                      </span>
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={sendingChat || !chatInput.trim()}
                      >
                        <Send size={13} /> {sendingChat ? '发送中...' : '发送'}
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <>
                  {/* My User ID bar */}
                  <div className="friends-my-id-bar">
                    <div className="friends-my-id-text">
                      <span className="friends-my-id-label">我的用户 ID</span>
                      <code className="mono friends-my-id-code" title={myId}>{myId}</code>
                    </div>
                    <div className="friends-my-id-actions">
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
                        {copiedId ? <Check size={12} /> : <Copy size={12} />} {copiedId ? '已复制' : '复制 ID'}
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm friends-mobile-qr-toggle ${showMobileQr ? 'btn-primary' : ''}`}
                        onClick={() => setShowMobileQr((v) => !v)}
                        aria-expanded={showMobileQr}
                      >
                        <QrCode size={12} /> {showMobileQr ? '收起名片' : '我的名片'}
                      </button>
                    </div>
                  </div>

                  {/* Sub-tabs */}
                  <div className="settings-tabs-bar" style={{ marginBottom: 10, flexShrink: 0 }}>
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

                  <div style={{ overflowY: 'auto', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {tab === 'list' && (
                      friends.length === 0 ? (
                        <div className="storage-empty-row">
                          暂无好友，可通过左侧 ID 添加或让好友扫描右侧二维码名片发起连接
                        </div>
                      ) : (
                  friends.map((f) => (
                    <div key={f.id} className="friend-item-card">
                      <div className="friend-item-main">
                        <div className="vault-avatar-fallback friend-item-avatar">
                          {(f.remark || f.display_name || f.username || 'F').slice(0, 1).toUpperCase()}
                        </div>
                        <div className="friend-item-info">
                          <div className="friend-item-head">
                            <span className="friend-item-name">{f.remark || f.display_name}</span>
                            {f.remark && <span className="friend-item-subname">({f.display_name})</span>}
                            <button
                              type="button"
                              className="badge mono friend-id-pill"
                              title={`点击复制完整 ID：${f.friend_id}`}
                              onClick={() => {
                                void navigator.clipboard.writeText(f.friend_id).then(() => {
                                  dialog.toast('已复制好友 ID', 'success');
                                });
                              }}
                            >
                              {f.friend_id.length > 10 ? `${f.friend_id.slice(0, 8)}…` : f.friend_id}
                            </button>
                            {(f.unread_count || 0) > 0 && (
                              <span className="badge badge-danger" style={{ fontSize: 10 }}>{f.unread_count} 未读</span>
                            )}
                          </div>
                          {f.last_message?.content ? (
                            <div className="friend-item-preview">
                              {f.last_message.sender_type === 'ai_assistant' ? '[AI] ' : ''}
                              {f.last_message.content.replace(/\s+/g, ' ')}
                            </div>
                          ) : (
                            <div className="friend-item-preview">@{f.username}</div>
                          )}
                        </div>
                      </div>
                      <div className="friend-item-actions">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          title="发送 Markdown 消息"
                          onClick={() => void openChatWithFriend(f)}
                        >
                          <MessageSquare size={12} /> 消息
                        </button>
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
                            className="btn btn-sm"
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
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleRemove(f)} title="删除好友" aria-label="删除好友">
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
                            <div style={{ fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span>{r.from_user?.display_name || r.from_user_id}</span>
                              <span className="badge mono friend-id-pill" title={r.from_user_id}>
                                {r.from_user_id.length > 10 ? `${r.from_user_id.slice(0, 8)}…` : r.from_user_id}
                              </span>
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
                            <div style={{ fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span>{r.to_user?.display_name || r.to_user_id}</span>
                              <span className="badge mono friend-id-pill" title={r.to_user_id}>
                                {r.to_user_id.length > 10 ? `${r.to_user_id.slice(0, 8)}…` : r.to_user_id}
                              </span>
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
                            <span className="badge mono friend-id-pill" title={u.id}>
                              {u.id.length > 10 ? `${u.id.slice(0, 8)}…` : u.id}
                            </span>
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

            {/* Permanent embedded Friend QR Card on desktop; collapsible toggle on mobile */}
            <aside className={`friends-qr-aside ${showMobileQr ? 'is-mobile-open' : ''}`} aria-label="我的好友二维码名片">
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>我的好友二维码名片</div>
              <LogosQRCardContent
                compact
                subtitle="好友连接名片"
                pillLabel="好友名片"
                title={user.display_name || user.username}
                metaLine={`@${user.username} · ID: ${myId}`}
                qrValue={resolvePublicAddFriendUrl(myId)}
                footLeft="Logos 扫码即可添加好友"
                footRight={`ID:${myId.slice(0, 10)}`}
                cardFilename={`${(user.display_name || user.username || 'logos').replace(/[<>:"/\\|?*]+/g, '_')}-好友名片.png`}
                shareTitle={`添加 ${user.display_name || user.username} 为 Logos 好友`}
                shareText={`来 Logos 加我为好友：${user.display_name || user.username}\n${resolvePublicAddFriendUrl(myId)}`}
              />
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
