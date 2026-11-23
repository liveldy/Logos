import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Cloud,
  Columns,
  MessageSquare,
  Moon,
  Settings,
  ShieldAlert,
  Sun,
  UserCheck,
  Wrench,
} from 'lucide-react';
import logosIcon from './assets/logos.png';
import { api, getAuthToken, getDefaultServerUrl, isLocalServerUrl, setAuthToken } from './api';
import { browserLocalStore } from './services/localStore';
import {
  Book,
  CloudUser,
  DocSummary,
  Document,
  Proposal,
  ToolResult,
  ToolWorkbenchTab,
} from './types';
import { KnowledgeEditorPane, KnowledgeSidebar } from './components/KnowledgeBasePane';
import { ToolWorkbenchPane } from './components/ToolWorkbenchPane';
import { ChatAssistantPane } from './components/ChatAssistantPane';
import { ApprovalQueueModal } from './components/ApprovalQueuePanel';
import { SettingsModal } from './components/SettingsModal';
import { AuthModal } from './components/AuthModal';

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('logos_theme') as 'dark' | 'light') || 'dark';
  });
  const [centerMode, setCenterMode] = useState<'kb' | 'tools'>('kb');
  const [toolTab, setToolTab] = useState<ToolWorkbenchTab>('doc_convert');
  const [mobilePane, setMobilePane] = useState<'sidebar' | 'center' | 'chat'>('center');

  const [leftWidth, setLeftWidth] = useState<number>(() => Number(localStorage.getItem('logos_left_w') || 275));
  const [rightWidth, setRightWidth] = useState<number>(() => Number(localStorage.getItem('logos_right_w') || 390));

  const [books, setBooks] = useState<Book[]>([]);
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDoc, setActiveDoc] = useState<Document | null>(null);
  const [docRefs, setDocRefs] = useState<DocSummary[]>([]);

  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [showApprovals, setShowApprovals] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [serverCloudOnly, setServerCloudOnly] = useState(false);

  const [prefillTool, setPrefillTool] = useState<{
    toolId: string;
    input: Record<string, any>;
    output?: ToolResult;
  } | null>(null);
  const [externalPrompt, setExternalPrompt] = useState<string | null>(null);
  const [connError, setConnError] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('logos_theme', theme);
  }, [theme]);

  const refreshAccount = useCallback(async () => {
    if (!getAuthToken()) {
      setCloudUser(null);
      return null;
    }
    try {
      const u = await api.cloudMe();
      setCloudUser(u);
      return u;
    } catch {
      setAuthToken('');
      setCloudUser(null);
      return null;
    }
  }, []);

  const refreshBooks = useCallback(async (isCloudOnly = serverCloudOnly, hasUser = !!cloudUser) => {
    try {
      let localBooks: Book[] = [];
      if (isCloudOnly) {
        localBooks = browserLocalStore.listBooks();
      } else {
        localBooks = (await api.listBooks()).map((b) => ({ ...b, storage: 'local' as const }));
      }
      let cloudBooks: Book[] = [];
      if (hasUser && getAuthToken()) {
        try {
          cloudBooks = await api.listCloudBooks();
        } catch {
          cloudBooks = [];
        }
      }
      const merged = [...cloudBooks, ...localBooks];
      setBooks(merged);
      return merged;
    } catch {
      const fallback = browserLocalStore.listBooks();
      setBooks(fallback);
      return fallback;
    }
  }, [serverCloudOnly, cloudUser]);

  const refreshDocs = useCallback(
    async (q = searchQuery, isCloudOnly = serverCloudOnly, hasUser = !!cloudUser) => {
      try {
        let localDocs: DocSummary[] = [];
        if (isCloudOnly) {
          localDocs = browserLocalStore.listDocs(q);
        } else {
          localDocs = (await api.listDocs(q)).map((d) => ({ ...d, storage: 'local' as const }));
        }
        let cloudDocs: DocSummary[] = [];
        if (hasUser && getAuthToken()) {
          try {
            cloudDocs = await api.listCloudDocs(q);
          } catch {
            cloudDocs = [];
          }
        }
        const merged = [...cloudDocs, ...localDocs];
        setDocs(merged);
        setConnError('');
        return merged;
      } catch (e: any) {
        setConnError(e.message || '连接服务端失败');
        const fallback = browserLocalStore.listDocs(q);
        setDocs(fallback);
        return fallback;
      }
    },
    [searchQuery, serverCloudOnly, cloudUser],
  );

  const refreshProposals = useCallback(async (isCloudOnly = serverCloudOnly, hasUser = !!cloudUser) => {
    if (isCloudOnly && !hasUser) {
      setProposals([]);
      return;
    }
    try {
      const list = await api.listProposals('all');
      setProposals(list);
    } catch {
      // ignore
    }
  }, [serverCloudOnly, cloudUser]);

  const selectDoc = useCallback(async (id: string, storage: 'local' | 'cloud' = 'local') => {
    try {
      let doc: Document;
      if (storage === 'cloud') {
        doc = await api.getCloudDoc(id);
      } else if (serverCloudOnly) {
        doc = browserLocalStore.getDoc(id);
      } else {
        doc = { ...(await api.getDoc(id)), storage: 'local' };
      }
      setActiveDoc(doc);
      setCenterMode('kb');
      setMobilePane('center');
    } catch {
      // ignore
    }
  }, [serverCloudOnly]);

  const initialLoad = useCallback(async () => {
    let isCloudOnly = false;
    try {
      const st = await api.status();
      isCloudOnly = !!st.cloud_mode;
      setServerCloudOnly(isCloudOnly);
      setConnError('');
    } catch (e: any) {
      setConnError(e?.message || '离线模式');
      isCloudOnly = true;
      setServerCloudOnly(true);
    }
    const u = await refreshAccount();
    await refreshBooks(isCloudOnly, !!u);
    const list = await refreshDocs('', isCloudOnly, !!u);
    await refreshProposals(isCloudOnly, !!u);
    if (list.length > 0 && !activeDoc) {
      await selectDoc(list[0].id, list[0].storage || 'local');
    }
  }, []);

  useEffect(() => {
    initialLoad();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      refreshDocs(searchQuery);
    }, 180);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Real-time SSE sync across Desktop & Android clients
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      const tok = getAuthToken();
      const qs = tok ? `?token=${encodeURIComponent(tok)}` : '';
      es = new EventSource(`${getDefaultServerUrl()}/api/events${qs}`);
      es.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          if (parsed.type === 'kb_updated') {
            refreshBooks();
            refreshDocs();
            const updatedDoc = parsed.data?.doc as Document | undefined;
            if (updatedDoc && activeDoc?.id === updatedDoc.id) {
              setActiveDoc({ ...updatedDoc, storage: activeDoc.storage || 'local' });
            }
          } else if (parsed.type === 'proposal_created' || parsed.type === 'proposal_resolved') {
            refreshProposals();
            refreshBooks();
            refreshDocs();
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore
    }
    return () => es?.close();
  }, [activeDoc?.id, refreshBooks, refreshDocs, refreshProposals]);

  const startResizeLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftWidth;
    const onMove = (mv: MouseEvent) => {
      const w = Math.min(480, Math.max(200, startW + (mv.clientX - startX)));
      setLeftWidth(w);
      localStorage.setItem('logos_left_w', String(Math.round(w)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeRight = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    const onMove = (mv: MouseEvent) => {
      const w = Math.min(620, Math.max(280, startW - (mv.clientX - startX)));
      setRightWidth(w);
      localStorage.setItem('logos_right_w', String(Math.round(w)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleNewDoc = async (bookId?: string, storage: 'local' | 'cloud' = 'local') => {
    if (storage === 'cloud' && !cloudUser) {
      setShowAuth(true);
      return;
    }
    const stamp = new Date().toLocaleTimeString('zh-CN', { hour12: false }).replace(/:/g, '');
    const payload = {
      book_id: bookId || '',
      path: `新建笔记_${stamp}.md`,
      title: '未命名笔记',
      content: '# 未命名笔记\n\n在这里输入 Markdown 与公式 $E = mc^2$。\n',
    };
    let created: Document;
    try {
      if (storage === 'cloud') {
        created = await api.createCloudDoc(payload);
        await refreshAccount();
      } else if (serverCloudOnly) {
        created = browserLocalStore.createDoc(payload);
      } else {
        created = { ...(await api.createDoc(payload)), storage: 'local' };
      }
      await refreshBooks();
      await refreshDocs('');
      setActiveDoc(created);
      setCenterMode('kb');
      setMobilePane('center');
    } catch (e: any) {
      window.alert(e.message || '新建文档失败');
    }
  };

  const handleSaveDoc = async (id: string, bookId: string, title: string, path: string, content: string, storage: 'local' | 'cloud' = 'local') => {
    try {
      let updated: Document;
      if (storage === 'cloud') {
        updated = await api.updateCloudDoc(id, { book_id: bookId, title, path, content, summary: '用户保存编辑' });
        await refreshAccount();
      } else if (serverCloudOnly) {
        updated = browserLocalStore.updateDoc(id, { book_id: bookId, title, path, content });
      } else {
        updated = { ...(await api.updateDoc(id, { book_id: bookId, title, path, content, summary: '用户保存编辑' })), storage: 'local' };
      }
      setActiveDoc(updated);
      await refreshBooks();
      await refreshDocs();
    } catch (e: any) {
      window.alert(e.message || '保存失败');
    }
  };

  const handleDeleteDoc = async (id: string, storage: 'local' | 'cloud' = 'local') => {
    if (storage === 'cloud') {
      await api.deleteCloudDoc(id);
      await refreshAccount();
    } else if (serverCloudOnly) {
      browserLocalStore.deleteDoc(id);
    } else {
      await api.deleteDoc(id);
    }
    await refreshBooks();
    const list = await refreshDocs();
    if (activeDoc?.id === id) {
      if (list.length > 0) await selectDoc(list[0].id, list[0].storage || 'local');
      else setActiveDoc(null);
    }
  };

  const handleCreateBook = async (payload: { title: string; author: string; cover: string; description: string; storage: 'local' | 'cloud' }) => {
    if (payload.storage === 'cloud') {
      await api.createCloudBook(payload);
      await refreshAccount();
    } else if (serverCloudOnly) {
      browserLocalStore.createBook(payload);
    } else {
      await api.createBook(payload);
    }
    await refreshBooks();
  };

  const handleUpdateBook = async (id: string, payload: { title: string; author: string; cover: string; description: string }, storage: 'local' | 'cloud' = 'local') => {
    if (storage === 'cloud') {
      await api.updateCloudBook(id, payload);
      await refreshAccount();
    } else if (serverCloudOnly) {
      browserLocalStore.updateBook(id, payload);
    } else {
      await api.updateBook(id, payload);
    }
    await refreshBooks();
  };

  const handleDeleteBook = async (id: string, deleteDocs: boolean, storage: 'local' | 'cloud' = 'local') => {
    if (storage === 'cloud') {
      await api.deleteCloudBook(id, deleteDocs);
      await refreshAccount();
    } else if (serverCloudOnly) {
      browserLocalStore.deleteBook(id, deleteDocs);
    } else {
      await api.deleteBook(id, deleteDocs);
    }
    await refreshBooks();
    await refreshDocs();
  };

  const handleSyncDocStorage = async (doc: Document, target: 'local' | 'cloud') => {
    if (target === 'cloud' && !cloudUser) {
      setShowAuth(true);
      return;
    }
    try {
      const payload = { path: doc.path, title: doc.title, content: doc.content, tags: doc.tags };
      let created: Document;
      if (target === 'cloud') {
        created = await api.createCloudDoc(payload);
        await refreshAccount();
      } else if (serverCloudOnly) {
        created = browserLocalStore.createDoc(payload);
      } else {
        created = { ...(await api.createDoc(payload)), storage: 'local' };
      }
      await refreshBooks();
      await refreshDocs();
      setActiveDoc(created);
    } catch (e: any) {
      window.alert(e.message || '同步失败');
    }
  };

  const handleRevealBook = async (b: Book) => {
    try {
      await api.revealPath({ kind: 'book', id: b.id });
    } catch (e: any) {
      window.alert(e.message || '无法打开本地目录');
    }
  };

  const handleRevealDoc = async (d: Document) => {
    try {
      await api.revealPath({ kind: 'doc', id: d.id });
    } catch (e: any) {
      window.alert(e.message || '无法打开本地文件路径');
    }
  };

  const handleApproveProposal = async (id: string, edited?: string) => {
    const res = await api.approveProposal(id, edited);
    await refreshProposals();
    await refreshBooks();
    await refreshDocs();
    if (res.doc) {
      setActiveDoc(res.doc);
    }
  };

  const handleRejectProposal = async (id: string) => {
    await api.rejectProposal(id);
    await refreshProposals();
  };

  const handleInsertToActiveDoc = async (snippet: string) => {
    if (!activeDoc) return;
    const nextContent = activeDoc.content.trimEnd() + '\n' + snippet;
    await handleSaveDoc(activeDoc.id, activeDoc.book_id, activeDoc.title, activeDoc.path, nextContent, activeDoc.storage || 'local');
    setCenterMode('kb');
    setMobilePane('center');
  };

  const handleCreateDocFromTool = async (title: string, markdown: string) => {
    const payload = {
      path: `转换与输出/${title || '新文档'}.md`,
      title: title || '工具生成文档',
      content: markdown,
    };
    let created: Document;
    if (serverCloudOnly && cloudUser) {
      created = await api.createCloudDoc(payload);
      await refreshAccount();
    } else if (serverCloudOnly) {
      created = browserLocalStore.createDoc(payload);
    } else {
      created = { ...(await api.createDoc(payload)), storage: 'local' };
    }
    await refreshDocs('');
    setActiveDoc(created);
    setCenterMode('kb');
    setMobilePane('center');
  };

  const handleOpenWikiLink = async (target: string) => {
    const match = docs.find((d) => d.title === target || d.path === target || d.path.endsWith(`/${target}.md`));
    if (match) {
      await selectDoc(match.id, match.storage || 'local');
    } else {
      const payload = { path: `${target}.md`, title: target, content: `# ${target}\n\n` };
      const created = serverCloudOnly && !cloudUser
        ? browserLocalStore.createDoc(payload)
        : serverCloudOnly && cloudUser
          ? await api.createCloudDoc(payload)
          : { ...(await api.createDoc(payload)), storage: 'local' as const };
      await refreshDocs('');
      setActiveDoc(created);
    }
  };

  const pendingCount = proposals.filter((p) => p.status === 'pending').length;
  const canRevealLocal = !serverCloudOnly && isLocalServerUrl();

  return (
    <div className="logos-shell">
      <header className="topbar">
        <div className="brand">
          <img src={logosIcon} alt="Logos" />
          <div>
            <div className="brand-title">Logos</div>
            <div className="brand-sub">文档 · 助手 · 工具一体化</div>
          </div>
          {connError && (
            <span className="badge badge-danger" style={{ marginLeft: 8 }}>
              离线 ({connError})
            </span>
          )}
        </div>

        <div className="topbar-center">
          <button
            className={`mode-tab ${centerMode === 'kb' ? 'active' : ''}`}
            onClick={() => setCenterMode('kb')}
          >
            <BookOpen size={14} /> 知识库 (书籍 · MD+LaTeX)
          </button>
          <button
            className={`mode-tab ${centerMode === 'tools' ? 'active' : ''}`}
            onClick={() => setCenterMode('tools')}
          >
            <Wrench size={14} /> 共享工具台
          </button>
        </div>

        <div className="topbar-actions">
          <button
            className={`btn btn-sm ${cloudUser ? 'badge-ok' : ''}`}
            onClick={() => setShowAuth(true)}
            title="账密 / 邮密注册登录与 64MB 云端空间配额"
          >
            {cloudUser ? <UserCheck size={14} /> : <Cloud size={14} />}
            <span>
              {cloudUser
                ? `${cloudUser.username || cloudUser.email} (${(cloudUser.used_bytes / (1024 * 1024)).toFixed(1)}/64MB)`
                : '登录云端'}
            </span>
          </button>
          <button
            className={`btn btn-sm ${pendingCount > 0 ? 'btn-primary' : ''}`}
            onClick={() => setShowApprovals(true)}
            title="审阅 AI 助手提交的书籍与知识库写入请求"
          >
            <ShieldAlert size={14} />
            <span>审批</span>
            {pendingCount > 0 && <span className="badge badge-danger">{pendingCount}</span>}
          </button>
          <button
            className="btn btn-icon"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title="切换深/浅阅读主题"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button className="btn btn-icon" onClick={() => setShowSettings(true)} title="设置与多端连接">
            <Settings size={16} />
          </button>
        </div>
      </header>

      <main className="workspace">
        {/* Left: Bookshelf & Knowledge Base Tree */}
        <aside
          className={`pane pane-sidebar ${mobilePane === 'sidebar' ? 'mobile-active' : ''}`}
          style={{ width: leftWidth }}
        >
          <KnowledgeSidebar
            books={books}
            docs={docs}
            activeId={activeDoc?.id || ''}
            searchQuery={searchQuery}
            cloudUser={cloudUser}
            canRevealLocal={canRevealLocal}
            onRequireAuth={() => setShowAuth(true)}
            onSearchChange={setSearchQuery}
            onSelectDoc={selectDoc}
            onNewDoc={handleNewDoc}
            onCreateBook={handleCreateBook}
            onUpdateBook={handleUpdateBook}
            onDeleteBook={handleDeleteBook}
            onRevealBook={handleRevealBook}
          />
        </aside>

        <div className="resizer-v" onMouseDown={startResizeLeft} title="拖动调整左侧栏宽度" />

        {/* Center: Knowledge Editor/Preview OR Shared Tool Workbench */}
        <section className={`pane center-pane ${mobilePane === 'center' ? 'mobile-active' : ''}`}>
          {centerMode === 'kb' ? (
            <KnowledgeEditorPane
              doc={activeDoc}
              books={books}
              theme={theme}
              canRevealLocal={canRevealLocal}
              onSave={handleSaveDoc}
              onDelete={handleDeleteDoc}
              onRevealDoc={handleRevealDoc}
              onSyncDocStorage={handleSyncDocStorage}
              onReferenceInChat={(doc) => {
                setDocRefs((prev) => (prev.some((x) => x.id === doc.id) ? prev : [...prev, doc]));
                setMobilePane('chat');
              }}
              onOpenWikiLink={handleOpenWikiLink}
            />
          ) : (
            <ToolWorkbenchPane
              activeTab={toolTab}
              onTabChange={setToolTab}
              theme={theme}
              prefillTool={prefillTool}
              hasActiveDoc={!!activeDoc}
              activeDocContent={activeDoc?.content}
              activeDocTitle={activeDoc?.title}
              onInsertToDoc={handleInsertToActiveDoc}
              onCreateDocFromTool={handleCreateDocFromTool}
              onSendToAssistant={(prompt) => {
                setExternalPrompt(prompt);
                setMobilePane('chat');
              }}
            />
          )}
        </section>

        <div className="resizer-v" onMouseDown={startResizeRight} title="拖动调整右侧助手栏宽度" />

        {/* Right: Conversational AI Assistant */}
        <aside
          className={`pane pane-chat ${mobilePane === 'chat' ? 'mobile-active' : ''}`}
          style={{ width: rightWidth }}
        >
          <ChatAssistantPane
            docs={docs}
            docRefs={docRefs}
            onRemoveDocRef={(id) => setDocRefs((prev) => prev.filter((d) => d.id !== id))}
            onAddDocRef={(doc) => setDocRefs((prev) => (prev.some((x) => x.id === doc.id) ? prev : [...prev, doc]))}
            proposals={proposals}
            onApproveProposal={handleApproveProposal}
            onRejectProposal={handleRejectProposal}
            onOpenInToolWorkbench={(toolId, input, output) => {
              setPrefillTool({ toolId, input, output });
              setCenterMode('tools');
              setMobilePane('center');
            }}
            externalPrompt={externalPrompt}
            onConsumeExternalPrompt={() => setExternalPrompt(null)}
            theme={theme}
          />
        </aside>
      </main>

      {/* Mobile Android Bottom Navigation */}
      <nav className="mobile-nav">
        <button
          className={`mobile-nav-btn ${mobilePane === 'sidebar' ? 'active' : ''}`}
          onClick={() => setMobilePane('sidebar')}
        >
          <Columns size={18} />
          <span>书籍目录</span>
        </button>
        <button
          className={`mobile-nav-btn ${mobilePane === 'center' && centerMode === 'kb' ? 'active' : ''}`}
          onClick={() => {
            setCenterMode('kb');
            setMobilePane('center');
          }}
        >
          <BookOpen size={18} />
          <span>知识库</span>
        </button>
        <button
          className={`mobile-nav-btn ${mobilePane === 'center' && centerMode === 'tools' ? 'active' : ''}`}
          onClick={() => {
            setCenterMode('tools');
            setMobilePane('center');
          }}
        >
          <Wrench size={18} />
          <span>工具台</span>
        </button>
        <button
          className={`mobile-nav-btn ${mobilePane === 'chat' ? 'active' : ''}`}
          onClick={() => setMobilePane('chat')}
        >
          <MessageSquare size={18} />
          <span>助手</span>
          {pendingCount > 0 && (
            <span
              className="badge badge-danger"
              style={{ position: 'absolute', top: 4, right: 12, padding: '1px 5px', fontSize: 10 }}
            >
              {pendingCount}
            </span>
          )}
        </button>
      </nav>

      {showApprovals && (
        <ApprovalQueueModal
          proposals={proposals}
          theme={theme}
          onClose={() => setShowApprovals(false)}
          onApprove={handleApproveProposal}
          onReject={handleRejectProposal}
        />
      )}

      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          onReconnected={initialLoad}
        />
      )}

      {showAuth && (
        <AuthModal
          user={cloudUser}
          onClose={() => setShowAuth(false)}
          onAuthenticated={(u) => {
            setCloudUser(u);
            refreshBooks(serverCloudOnly, !!u);
            refreshDocs('', serverCloudOnly, !!u);
            refreshProposals(serverCloudOnly, !!u);
          }}
        />
      )}
    </div>
  );
};
