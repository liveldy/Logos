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
import { useI18n } from '../i18n';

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
  const { tx } = useI18n();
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
      dialog.toast(e?.message || tx('加载好友列表失败', 'Failed to load friends list'), 'error');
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
      dialog.toast(e?.message || tx('加载好友聊天记录失败', 'Failed to load chat history'), 'error');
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
      setSearchErr(err?.message || tx('未找到该二维码对应用户', 'User not found for QR code'));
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
      setSearchErr(err?.message || tx('未找到匹配用户', 'No matching users found'));
    } finally {
      setSearching(false);
    }
  };

  const handleSendReq = async (toUid: string) => {
    setSendingTo(toUid);
    try {
      await api.sendFriendRequest(toUid, greeting.trim() || tx('请求添加你为 Logos 好友', 'Logos friend request'));
      dialog.toast(tx('好友申请已发送', 'Friend request sent'), 'success');
      setGreeting('');
      await load();
    } catch (e: any) {
      dialog.toast(e?.message || tx('发送申请失败', 'Failed to send request'), 'error');
    } finally {
      setSendingTo('');
    }
  };

  const handleRespond = async (reqId: string, action: 'accept' | 'reject') => {
    try {
      await api.respondFriendRequest(reqId, action);
      dialog.toast(action === 'accept' ? tx('已接受好友申请', 'Friend request accepted') : tx('已拒绝申请', 'Request declined'), action === 'accept' ? 'success' : 'info');
      await load();
    } catch (e: any) {
      dialog.toast(e?.message || tx('处理申请失败', 'Failed to respond to request'), 'error');
    }
  };

  const handleEditRemark = async (f: FriendEntry) => {
    const next = await dialog.prompt({
      title: tx('设置好友备注', 'Set Friend Alias'),
      message: tx('为 {{name}} ({{id}}) 设置备注名称：', 'Set alias for {{name}} ({{id}}):', { name: f.display_name, id: f.friend_id }),
      defaultValue: f.remark || '',
    });
    if (next === null) return;
    try {
      await api.updateFriendRemark(f.friend_id, next.trim());
      dialog.toast(tx('备注已更新', 'Alias updated'), 'success');
      await load();
    } catch (e: any) {
      dialog.toast(e?.message || tx('更新备注失败', 'Failed to update alias'), 'error');
    }
  };

  const handleRemove = async (f: FriendEntry) => {
    const ok = await dialog.confirm({
      title: tx('删除好友', 'Remove Friend'),
      message: tx('确认解除与 {{name}} 的好友关系？', 'Remove {{name}} from friends?', { name: f.remark || f.display_name }),
      confirmText: tx('确认解除', 'Remove'),
      danger: true,
    });
    if (!ok) return;
    try {
      await api.removeFriend(f.friend_id);
      dialog.toast(tx('已解除好友关系', 'Friend removed'), 'info');
      await load();
    } catch (e: any) {
      dialog.toast(e?.message || tx('操作失败', 'Operation failed'), 'error');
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
      dialog.toast(err?.message || tx('发送消息失败', 'Failed to send message'), 'error');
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
            <span>{chatFriend ? tx('与 {{name}} 对话', 'Chat with {{name}}', { name: chatFriend.remark || chatFriend.display_name }) : tx('好友与协作圈', 'Friends & Collaboration')}</span>
            {!chatFriend && totalUnread > 0 && (
              <span className="badge badge-danger" style={{ fontSize: 10.5 }}>{totalUnread} {tx('未读', 'unread')}</span>
            )}
          </h3>
          <div style={{ display: 'flex', gap: 6 }}>
            {user && !chatFriend && (
              <button className="btn btn-icon" disabled={loading} onClick={() => void load()} title={tx('刷新', 'Refresh')}>
                <RefreshCw size={15} className={loading ? 'spin' : ''} />
              </button>
            )}
            <button className="btn btn-icon" onClick={onClose} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}>
              <X size={16} />
            </button>
          </div>
        </div>

        {!user ? (
          <div style={{ textAlign: 'center', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '26px 12px' }}>
            <Users size={34} color="var(--accent)" />
            <div style={{ fontWeight: 600 }}>{tx('登录后启用好友系统', 'Sign In to Enable Friends')}</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', maxWidth: 360 }}>
              {tx('通过用户 ID 或扫描好友名片二维码互加好友，即可收发 Logos Markdown 消息、发起 1 对 1 教学或人机协作。', 'Add friends via ID or QR card to exchange Markdown messages, 1-on-1 teaching, or collaborative editing.')}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose();
                onRequireAuth();
              }}
            >
              {tx('前往 Holos 登录', 'Sign In with Holos')}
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
                      <ArrowLeft size={13} /> {tx('返回好友列表', 'Back to Friends')}
                    </button>
                    <div style={{ flex: 1, minWidth: 0, fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      @{chatFriend.username} · <span className="mono">{chatFriend.friend_id}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      disabled={loadingChat}
                      onClick={() => void openChatWithFriend(chatFriend)}
                      title={tx('刷新消息', 'Refresh Messages')}
                    >
                      <RefreshCw size={13} className={loadingChat ? 'spin' : ''} />
                    </button>
                  </div>

                  <div className="friend-chat-thread">
                    {loadingChat && chatMsgs.length === 0 ? (
                      <div className="storage-empty-row">{tx('正在加载聊天记录...', 'Loading chat history...')}</div>
                    ) : chatMsgs.length === 0 ? (
                      <div className="storage-empty-row">
                        {tx('暂无消息记录，支持发送 Logos Markdown 与 LaTeX 公式；你的 Logos 助手也可代你发送消息。', 'No messages yet. Markdown & LaTeX supported; your Assistant can also send messages on your behalf.')}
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
                                    <span>{m.assistant_label || tx('Logos AI 助手', 'Logos Assistant')}</span>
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
                      placeholder={tx('输入消息（支持 Logos Markdown / $LaTeX$ 公式 / 代码块，Enter 发送，Shift+Enter 换行）', 'Message (Markdown / LaTeX supported, Enter to send)')}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {tx('支持标准 Markdown 与公式渲染；Logos 助手也可按需代发好友消息', 'Supports Markdown & LaTeX; your AI Assistant can also send messages')}
                      </span>
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={sendingChat || !chatInput.trim()}
                      >
                        <Send size={13} /> {sendingChat ? tx('发送中...', 'Sending...') : tx('发送', 'Send')}
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <>
                  {/* My User ID bar */}
                  <div className="friends-my-id-bar">
                    <div className="friends-my-id-text">
                      <span className="friends-my-id-label">{tx('我的用户 ID', 'My User ID')}</span>
                      <code className="mono friends-my-id-code" title={myId}>{myId}</code>
                    </div>
                    <div className="friends-my-id-actions">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          void navigator.clipboard.writeText(myId).then(() => {
                            setCopiedId(true);
                            dialog.toast(tx('已复制用户 ID', 'User ID copied'), 'success');
                            setTimeout(() => setCopiedId(false), 1500);
                          });
                        }}
                      >
                        {copiedId ? <Check size={12} /> : <Copy size={12} />} {copiedId ? tx('已复制', 'Copied') : tx('复制 ID', 'Copy ID')}
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm friends-mobile-qr-toggle ${showMobileQr ? 'btn-primary' : ''}`}
                        onClick={() => setShowMobileQr((v) => !v)}
                        aria-expanded={showMobileQr}
                      >
                        <QrCode size={12} /> {showMobileQr ? tx('收起名片', 'Hide Card') : tx('我的名片', 'My Card')}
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
                      {tx('我的好友', 'My Friends')} ({friends.length})
                    </button>
                    <button
                      type="button"
                      className={`settings-tab-btn ${tab === 'requests' ? 'active' : ''}`}
                      onClick={() => setTab('requests')}
                    >
                      {tx('好友申请', 'Requests')} {incoming.length > 0 && <span className="badge badge-danger" style={{ marginLeft: 4 }}>{incoming.length}</span>}
                    </button>
                    <button
                      type="button"
                      className={`settings-tab-btn ${tab === 'add' ? 'active' : ''}`}
                      onClick={() => setTab('add')}
                    >
                      <UserPlus size={13} /> {tx('通过 ID 添加', 'Add by ID')}
                    </button>
                  </div>

                  <div style={{ overflowY: 'auto', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {tab === 'list' && (
                      friends.length === 0 ? (
                        <div className="storage-empty-row">
                          {tx('暂无好友，可通过左侧 ID 添加或让好友扫描右侧二维码名片发起连接', 'No friends yet. Add by ID or share your QR card.')}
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
                              title={tx('点击复制完整 ID：{{id}}', 'Click to copy ID: {{id}}', { id: f.friend_id })}
                              onClick={() => {
                                void navigator.clipboard.writeText(f.friend_id).then(() => {
                                  dialog.toast(tx('已复制好友 ID', 'Friend ID copied'), 'success');
                                });
                              }}
                            >
                              {f.friend_id.length > 10 ? `${f.friend_id.slice(0, 8)}…` : f.friend_id}
                            </button>
                            {(f.unread_count || 0) > 0 && (
                              <span className="badge badge-danger" style={{ fontSize: 10 }}>{f.unread_count} {tx('未读', 'unread')}</span>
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
                          title={tx('发送 Markdown 消息', 'Send Markdown Message')}
                          onClick={() => void openChatWithFriend(f)}
                        >
                          <MessageSquare size={12} /> {tx('消息', 'Chat')}
                        </button>
                        {onStartTeachingWithFriend && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            title={tx('发起 1 对 1 教学课程', 'Start 1-on-1 Teaching')}
                            onClick={() => {
                              onClose();
                              onStartTeachingWithFriend(f);
                            }}
                          >
                            <GraduationCap size={12} /> {tx('教学', 'Teach')}
                          </button>
                        )}
                        {onStartCollabWithFriend && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            title={tx('邀请加入协同文档/书籍创作', 'Start Collaboration')}
                            onClick={() => {
                              onClose();
                              onStartCollabWithFriend(f);
                            }}
                          >
                            <UserCheck size={12} /> {tx('协作', 'Collab')}
                          </button>
                        )}
                        <button type="button" className="btn btn-sm" onClick={() => void handleEditRemark(f)} title={tx('改备注', 'Set Alias')}>
                          {tx('备注', 'Alias')}
                        </button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleRemove(f)} title={tx('删除好友', 'Remove Friend')} aria-label={tx('删除好友', 'Remove Friend')}>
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
                      {tx('收到的好友申请', 'Incoming Requests')} ({incoming.length})
                    </div>
                    {incoming.length === 0 ? (
                      <div className="storage-empty-row">{tx('暂无待处理的好友申请', 'No pending incoming requests')}</div>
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
                            {r.message && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{tx('附言：', 'Note: ')}{r.message}</div>}
                          </div>
                          <div className="storage-row-actions">
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleRespond(r.id, 'accept')}>
                              {tx('同意', 'Accept')}
                            </button>
                            <button type="button" className="btn btn-sm" onClick={() => void handleRespond(r.id, 'reject')}>
                              {tx('拒绝', 'Decline')}
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                      {tx('我发出的申请', 'Sent Requests')} ({outgoing.length})
                    </div>
                    {outgoing.length === 0 ? (
                      <div className="storage-empty-row">{tx('暂无待对方同意的申请', 'No outgoing pending requests')}</div>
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
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx('等待对方确认', 'Waiting for confirmation')}</div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={async () => {
                              await api.cancelFriendRequest(r.id);
                              await load();
                            }}
                          >
                            {tx('撤回', 'Cancel')}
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
                      placeholder={tx('输入对方完整用户 ID（或用户名关键词）', 'Enter exact User ID or username')}
                    />
                    <button type="submit" className="btn btn-primary" disabled={searching}>
                      <Search size={14} /> {searching ? tx('查找中', 'Searching') : tx('查找', 'Search')}
                    </button>
                  </form>

                  <input
                    className="input"
                    value={greeting}
                    onChange={(e) => setGreeting(e.target.value)}
                    placeholder={tx('验证消息（可选，如：你好，一起协同编辑文档）', 'Greeting note (optional)')}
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
                          <span className="badge">{tx('当前账号', 'You')}</span>
                        ) : already ? (
                          <span className="badge badge-ok">{tx('已是好友', 'Friends')}</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={sendingTo === u.id}
                            onClick={() => void handleSendReq(u.id)}
                          >
                            <UserPlus size={12} /> {sendingTo === u.id ? tx('发送中', 'Sending') : tx('加好友', 'Add Friend')}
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
            <aside className={`friends-qr-aside ${showMobileQr ? 'is-mobile-open' : ''}`} aria-label={tx('我的好友二维码名片', 'My Friend QR Card')}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>{tx('我的好友二维码名片', 'My Friend QR Card')}</div>
              <LogosQRCardContent
                compact
                subtitle={tx('好友连接名片', 'Friend Connect Card')}
                pillLabel={tx('好友名片', 'Friend Card')}
                title={user.display_name || user.username}
                metaLine={`@${user.username} · ID: ${myId}`}
                qrValue={resolvePublicAddFriendUrl(myId)}
                footLeft={tx('Logos 扫码即可添加好友', 'Scan in Logos to add friend')}
                footRight={`ID:${myId.slice(0, 10)}`}
                cardFilename={`${(user.display_name || user.username || 'logos').replace(/[<>:"/\\|?*]+/g, '_')}-${tx('好友名片', 'friend-card')}.png`}
                shareTitle={tx('添加 {{name}} 为 Logos 好友', 'Add {{name}} on Logos', { name: user.display_name || user.username })}
                shareText={tx('来 Logos 加我为好友：{{name}}\n{{url}}', 'Add me on Logos: {{name}}\n{{url}}', { name: user.display_name || user.username, url: resolvePublicAddFriendUrl(myId) })}
              />
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
