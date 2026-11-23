import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  Bot,
  Check,
  Edit3,
  FileUp,
  Layers,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../api';
import {
  ChatMessage,
  ChatSession,
  DocSummary,
  Proposal,
  ToolCallRecord,
  ToolResult,
} from '../types';
import { MarkdownLatexView } from './MarkdownLatexView';
import { ProposalCard } from './ApprovalQueuePanel';

interface Props {
  docs: DocSummary[];
  docRefs: DocSummary[];
  onRemoveDocRef: (id: string) => void;
  onAddDocRef: (doc: DocSummary) => void;
  proposals: Proposal[];
  onApproveProposal: (id: string, edited?: string) => Promise<void>;
  onRejectProposal: (id: string) => Promise<void>;
  onOpenInToolWorkbench: (toolId: string, input: Record<string, any>, output?: ToolResult) => void;
  externalPrompt?: string | null;
  onConsumeExternalPrompt?: () => void;
  theme: 'dark' | 'light';
}

export const ChatAssistantPane: React.FC<Props> = ({
  docs,
  docRefs,
  onRemoveDocRef,
  onAddDocRef,
  proposals,
  onApproveProposal,
  onRejectProposal,
  onOpenInToolWorkbench,
  externalPrompt,
  onConsumeExternalPrompt,
  theme,
}) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [streamReason, setStreamReason] = useState('');
  const [streamTools, setStreamTools] = useState<ToolCallRecord[]>([]);
  const [attachments, setAttachments] = useState<{ filename: string; file_path: string }[]>([]);
  const [showDocPicker, setShowDocPicker] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const list = await api.listSessions();
        setSessions(list);
        if (list.length > 0) {
          setActiveSession(list[0]);
          const msgs = await api.getMessages(list[0].id);
          setMessages(msgs);
        }
      } catch {
        // ignore until connected
      }
    })();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamText, streamTools]);

  useEffect(() => {
    if (externalPrompt) {
      setInput(externalPrompt);
      onConsumeExternalPrompt?.();
    }
  }, [externalPrompt]);

  const selectSession = async (s: ChatSession) => {
    setActiveSession(s);
    try {
      const msgs = await api.getMessages(s.id);
      setMessages(msgs);
    } catch {
      setMessages([]);
    }
  };

  const newSession = async () => {
    const s = await api.createSession('新对话');
    setSessions((prev) => [s, ...prev]);
    setActiveSession(s);
    setMessages([]);
    setRenaming(false);
  };

  const commitRename = async () => {
    const t = renameVal.trim();
    if (!activeSession || !t) {
      setRenaming(false);
      return;
    }
    try {
      const updated = await api.renameSession(activeSession.id, t);
      setActiveSession(updated);
      setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (e: any) {
      window.alert('重命名失败: ' + (e?.message || '未知错误'));
    } finally {
      setRenaming(false);
    }
  };

  const removeSession = async () => {
    if (!activeSession) return;
    if (!window.confirm(`确认删除对话《${activeSession.title}》？`)) return;
    await api.deleteSession(activeSession.id);
    const nextList = sessions.filter((s) => s.id !== activeSession.id);
    setSessions(nextList);
    if (nextList.length > 0) {
      await selectSession(nextList[0]);
    } else {
      setActiveSession(null);
      setMessages([]);
    }
  };

  const changePolicy = async (policy: ChatSession['permission_policy']) => {
    if (!activeSession) return;
    await api.updateSessionPolicy(activeSession.id, policy);
    const updated = { ...activeSession, permission_policy: policy };
    setActiveSession(updated);
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleUploadAttachment = async (file: File) => {
    const up = await api.uploadFile(file);
    setAttachments((prev) => [...prev, { filename: up.filename, file_path: up.file_path }]);
  };

  const sendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || streaming) return;

    setInput('');
    setStreaming(true);
    setStreamText('');
    setStreamReason('');
    setStreamTools([]);

    const tempUser: ChatMessage = {
      id: 'tmp_' + Date.now(),
      session_id: activeSession?.id || '',
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUser]);

    const curAttachments = attachments.map((a) => a.file_path);
    setAttachments([]);

    let currentSess = activeSession;
    let accText = '';
    let accReason = '';
    let accTools: ToolCallRecord[] = [];
    let gotDone = false;

    try {
      await api.streamChat(
        {
          session_id: activeSession?.id,
          message: text,
          doc_refs: docRefs.map((d) => d.id),
          attachments: curAttachments,
        },
        (evt) => {
          if (evt.type === 'session') {
            currentSess = evt.data as ChatSession;
            setActiveSession(currentSess);
            setSessions((prev) => {
              const exists = prev.some((x) => x.id === currentSess!.id);
              return exists ? prev.map((x) => (x.id === currentSess!.id ? currentSess! : x)) : [currentSess!, ...prev];
            });
          } else if (evt.type === 'reasoning') {
            const chunk = typeof evt.data === 'string' ? evt.data : evt.data?.content || '';
            accReason += chunk;
            setStreamReason(accReason);
          } else if (evt.type === 'delta') {
            const chunk = typeof evt.data === 'string' ? evt.data : evt.data?.content || '';
            accText += chunk;
            setStreamText(accText);
          } else if (evt.type === 'tool_start') {
            const tc = evt.data as ToolCallRecord;
            accTools = [...accTools, tc];
            setStreamTools(accTools);
          } else if (evt.type === 'tool_result') {
            const tc = evt.data as ToolCallRecord;
            accTools = accTools.map((item) => (item.id === tc.id ? tc : item));
            setStreamTools(accTools);
          } else if (evt.type === 'done') {
            gotDone = true;
            const finalMsg = evt.data as ChatMessage;
            const merged: ChatMessage = {
              ...finalMsg,
              content: finalMsg.content || accText,
              reasoning: finalMsg.reasoning || accReason,
              tool_calls: finalMsg.tool_calls && finalMsg.tool_calls.length > 0 ? finalMsg.tool_calls : accTools,
            };
            setMessages((prev) => [...prev, merged]);
            accText = '';
            accReason = '';
            accTools = [];
            setStreamText('');
            setStreamReason('');
            setStreamTools([]);
          } else if (evt.type === 'error') {
            accText += `\n\n> ⚠️ 错误: ${evt.data}`;
            setStreamText(accText);
          }
        },
      );
    } catch (err: any) {
      accText += `${accText ? '\n\n' : ''}> ⚠️ 请求中断: ${err.message}`;
    } finally {
      if (!gotDone && (accText.trim() || accReason.trim() || accTools.length > 0)) {
        setMessages((prev) => [
          ...prev,
          {
            id: 'partial_' + Date.now(),
            session_id: currentSess?.id || activeSession?.id || '',
            role: 'assistant',
            content: accText || '（已保存部分生成内容）',
            reasoning: accReason,
            tool_calls: accTools,
            created_at: new Date().toISOString(),
          },
        ]);
      }
      setStreamText('');
      setStreamReason('');
      setStreamTools([]);
      setStreaming(false);
    }
  };

  const renderToolCallCard = (tc: ToolCallRecord) => {
    let parsedIn: Record<string, any> = {};
    try {
      parsedIn = JSON.parse(tc.arguments || '{}');
    } catch {
      parsedIn = {};
    }
    const prop = tc.extra?.proposal as Proposal | undefined;
    const matchedProp = prop ? proposals.find((p) => p.id === prop.id) || prop : undefined;
    const isSharedTool = ['doc_convert', 'meta_search', 'diagram_render', 'quiz_engine'].includes(tc.name);

    return (
      <div key={tc.id} className="tool-card">
        <div className="tool-card-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Wrench size={13} color="var(--accent)" />
            <span>{tc.name}</span>
            {tc.result?.duration_ms !== undefined && (
              <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{tc.result.duration_ms}ms</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {isSharedTool && (
              <button
                className="btn btn-sm"
                onClick={() => onOpenInToolWorkbench(tc.name, parsedIn, tc.result)}
                title="在用户工具台打开并复现编辑"
              >
                在工具台复现
              </button>
            )}
            <span className={`badge ${tc.error ? 'badge-danger' : tc.result ? 'badge-ok' : 'badge-warn'}`}>
              {tc.error ? '失败' : tc.result ? '完成' : '执行中'}
            </span>
          </div>
        </div>
        <div style={{ padding: '8px 11px', fontSize: 12.5, color: 'var(--text-muted)' }}>
          {tc.error || tc.result?.summary || '正在执行...'}
        </div>
        {matchedProp && (
          <div style={{ padding: '0 8px 8px 8px' }}>
            <ProposalCard
              proposal={matchedProp}
              theme={theme}
              onApprove={onApproveProposal}
              onReject={onRejectProposal}
            />
          </div>
        )}
      </div>
    );
  };

    return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div className="pane-head" style={{ gap: 6 }}>
        <div className="pane-title">
          <Bot size={15} color="var(--accent)" />
          <span>Logos 助手</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {renaming && activeSession ? (
            <>
              <input
                className="input"
                style={{ width: 120, padding: '3px 6px', fontSize: 12 }}
                value={renameVal}
                autoFocus
                onChange={(e) => setRenameVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setRenaming(false);
                }}
              />
              <button className="btn btn-sm btn-primary" onClick={commitRename} title="保存新名称">
                <Check size={13} />
              </button>
              <button className="btn btn-sm" onClick={() => setRenaming(false)} title="取消">
                <X size={13} />
              </button>
            </>
          ) : (
            <>
              <select
                className="select"
                style={{ width: 128, padding: '4px 6px', fontSize: 12 }}
                value={activeSession?.id || ''}
                onChange={(e) => {
                  const found = sessions.find((s) => s.id === e.target.value);
                  if (found) selectSession(found);
                }}
              >
                {sessions.length === 0 && <option value="">新对话</option>}
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              {activeSession && (
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setRenameVal(activeSession.title);
                    setRenaming(true);
                  }}
                  title="重命名当前对话"
                >
                  <Edit3 size={13} />
                </button>
              )}
              {activeSession && (
                <button className="btn btn-sm" onClick={removeSession} title="删除当前对话">
                  <Trash2 size={13} />
                </button>
              )}
              <button className="btn btn-sm" onClick={newSession} title="开启新对话">
                <Plus size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Permission Policy Strip */}
      <div
        style={{
          padding: '6px 12px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          fontSize: 11.5,
          background: 'rgba(231, 200, 115, 0.04)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)' }}>
          <ShieldCheck size={13} color="var(--accent)" /> 知识库写入权限：
        </span>
        <select
          className="select"
          style={{ width: 'auto', padding: '3px 7px', fontSize: 11.5 }}
          value={activeSession?.permission_policy || 'ask_always'}
          onChange={(e) => changePolicy(e.target.value as ChatSession['permission_policy'])}
        >
          <option value="ask_always">每次均需我允许 (推荐)</option>
          <option value="ask_modify">修改/删除需允许，新建自动</option>
          <option value="session_auto">本会话自动允许读写</option>
        </select>
      </div>

      <div className="chat-messages">
        {messages.length === 0 && !streaming && (
          <div style={{ margin: 'auto', textAlign: 'center', padding: 20, maxWidth: 360 }}>
            <Sparkles size={26} color="var(--accent)" style={{ marginBottom: 8 }} />
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Logos 协同助手</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
              支持引用知识库书籍/文档，也可直接粘贴截图或上传图片/PDF/Word（助手会调用文档转换器解析图像与公式后再理解回答）。对书籍与文档的任何增删改均受您的权限审批保护。
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`msg-bubble ${m.role}`}>
            <div className="msg-role">
              <span>{m.role === 'user' ? '你' : 'Logos'}</span>
              <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            {m.reasoning && (
              <details className="reasoning-box">
                <summary style={{ cursor: 'pointer', fontWeight: 600 }}>思考过程</summary>
                <div style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{m.reasoning}</div>
              </details>
            )}
            {m.tool_calls && m.tool_calls.length > 0 && (
              <div style={{ marginBottom: 8 }}>{m.tool_calls.map(renderToolCallCard)}</div>
            )}
            {m.content && <MarkdownLatexView content={m.content} theme={theme} />}
          </div>
        ))}

        {streaming && (
          <div className="msg-bubble assistant">
            <div className="msg-role">
              <span>Logos（生成中...）</span>
            </div>
            {streamReason && (
              <div className="reasoning-box" style={{ whiteSpace: 'pre-wrap' }}>
                {streamReason}
              </div>
            )}
            {streamTools.map(renderToolCallCard)}
            {streamText && <MarkdownLatexView content={streamText} theme={theme} isStreaming={true} />}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form onSubmit={sendMessage} className="chat-composer">
        {(docRefs.length > 0 || attachments.length > 0) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {docRefs.map((d) => (
              <span key={d.id} className="badge">
                @{d.title}
                <X size={11} style={{ cursor: 'pointer' }} onClick={() => onRemoveDocRef(d.id)} />
              </span>
            ))}
            {attachments.map((a, idx) => (
              <span key={idx} className="badge badge-ok">
                📎 {a.filename}
                <X
                  size={11}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                />
              </span>
            ))}
          </div>
        )}

        {showDocPicker && (
          <div
            style={{
              maxHeight: 140,
              overflowY: 'auto',
              border: '1px solid var(--border)',
              borderRadius: 8,
              background: 'var(--bg-elevated)',
              padding: 6,
            }}
          >
            {docs.map((d) => (
              <button
                type="button"
                key={d.id}
                className="doc-item"
                style={{ padding: '5px 8px' }}
                onClick={() => {
                  onAddDocRef(d);
                  setShowDocPicker(false);
                }}
              >
                <div style={{ fontSize: 12.5 }}>{d.title}</div>
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{d.path}</div>
              </button>
            ))}
          </div>
        )}

        <textarea
          className="textarea"
          rows={3}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onPaste={async (e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of Array.from(items)) {
              if (item.kind === 'file') {
                const file = item.getAsFile();
                if (file) {
                  e.preventDefault();
                  await handleUploadAttachment(file);
                }
              }
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder="向 Logos 提问，可直接粘贴截图（AI 会自动调用转换工具识图）或输入 /search /diagram /kb"
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowDocPicker((s) => !s)}
              title="引用知识库文档作为上下文"
            >
              <AtSign size={13} /> 引用文档
            </button>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }} title="上传图片/PDF/Word供助手调用转换器解析">
              <FileUp size={13} /> 附件
              <input
                type="file"
                hidden
                accept=".png,.jpg,.jpeg,.webp,.pdf,.doc,.docx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadAttachment(f);
                }}
              />
            </label>
          </div>
          <button className="btn btn-primary btn-sm" type="submit" disabled={streaming || !input.trim()}>
            <Send size={13} /> {streaming ? '思考中' : '发送'}
          </button>
        </div>
      </form>
    </div>
  );
};
