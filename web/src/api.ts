import {
  Book,
  ChatMessage,
  ChatSession,
  CloudUser,
  DocSummary,
  Document,
  DocVersion,
  Proposal,
  SystemConfig,
  SystemStatus,
  ToolExecutionRecord,
  ToolResult,
} from './types';

declare global {
  interface Window {
    LogosAndroidBridge?: {
      getServerUrl?: () => string;
      setServerUrl?: (url: string) => void;
      pickFile?: (accept: string) => void;
      takePhoto?: () => void;
    };
    go?: {
      main?: {
        App?: {
          GetServerURL?: () => Promise<string>;
          SetServerURL?: (url: string) => Promise<void>;
          PickFilePath?: () => Promise<string>;
          GetLocalIPs?: () => Promise<string[]>;
          SaveAndRevealPDF?: (filename: string, b64Data: string) => Promise<string>;
        };
      };
    };
  }
}

const STORAGE_SERVER_KEY = 'logos_server_url';
const STORAGE_CLOUD_URL_KEY = 'logos_cloud_url';
const STORAGE_TOKEN_KEY = 'logos_cloud_token';
const STORAGE_USER_LLM_KEY = 'logos_user_llm_cfg';
const CACHE_DOCS_KEY = 'logos_offline_docs_v1';

export const DEFAULT_PUBLIC_CLOUD_URL = 'http://110.42.63.153:7788';

export function getDefaultServerUrl(): string {
  const saved = localStorage.getItem(STORAGE_SERVER_KEY);
  if (saved) return saved.replace(/\/+$/, '');
  if (window.LogosAndroidBridge?.getServerUrl) {
    const bridged = window.LogosAndroidBridge.getServerUrl();
    if (bridged) return bridged.replace(/\/+$/, '');
  }
  const { protocol, hostname, port } = window.location;
  if ((protocol === 'http:' || protocol === 'https:') && hostname && !hostname.includes('wails') && port !== '5173') {
    return window.location.origin;
  }
  if (window.LogosAndroidBridge) {
    return 'http://10.0.2.2:8780';
  }
  return 'http://127.0.0.1:8780';
}

export function setServerUrl(url: string) {
  const clean = url.trim().replace(/\/+$/, '');
  if (clean) localStorage.setItem(STORAGE_SERVER_KEY, clean);
  else localStorage.removeItem(STORAGE_SERVER_KEY);
  if (window.LogosAndroidBridge?.setServerUrl) {
    window.LogosAndroidBridge.setServerUrl(clean);
  }
  if (window.go?.main?.App?.SetServerURL) {
    window.go.main.App.SetServerURL(clean).catch(() => {});
  }
}

export function getCloudServerUrl(): string {
  const saved = localStorage.getItem(STORAGE_CLOUD_URL_KEY);
  if (saved) return saved.replace(/\/+$/, '');
  const { protocol, hostname, port } = window.location;
  if ((protocol === 'http:' || protocol === 'https:') && hostname && !hostname.includes('wails') && hostname !== '127.0.0.1' && hostname !== 'localhost' && port !== '5173') {
    return window.location.origin;
  }
  return DEFAULT_PUBLIC_CLOUD_URL;
}

export function setCloudServerUrl(url: string) {
  const clean = url.trim().replace(/\/+$/, '');
  if (clean) localStorage.setItem(STORAGE_CLOUD_URL_KEY, clean);
  else localStorage.removeItem(STORAGE_CLOUD_URL_KEY);
}

export function getAuthToken(): string {
  return localStorage.getItem(STORAGE_TOKEN_KEY) || '';
}

export function setAuthToken(tok: string) {
  if (tok) localStorage.setItem(STORAGE_TOKEN_KEY, tok);
  else localStorage.removeItem(STORAGE_TOKEN_KEY);
}

export interface LocalLLMConfig {
  provider?: string;
  base_url?: string;
  api_key?: string;
  model?: string;
}

export function getSavedUserLLM(): LocalLLMConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_USER_LLM_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveUserLLM(cfg: LocalLLMConfig) {
  localStorage.setItem(STORAGE_USER_LLM_KEY, JSON.stringify(cfg));
}

export function isLocalServerUrl(base = getDefaultServerUrl()): boolean {
  try {
    const u = new URL(base);
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname.startsWith('192.168.') || u.hostname.startsWith('10.');
  } catch {
    return base.includes('127.0.0.1') || base.includes('localhost');
  }
}

export function resolveArtifactUrl(relOrAbs: string, base = getDefaultServerUrl()): string {
  if (!relOrAbs) return '';
  if (/^https?:\/\//i.test(relOrAbs)) return relOrAbs;
  return base.replace(/\/+$/, '') + (relOrAbs.startsWith('/') ? '' : '/') + relOrAbs;
}

async function reqWithBase<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  const tok = getAuthToken();
  const headers: Record<string, string> = {
    ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (tok && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${tok}`;
  }
  const res = await fetch(`${base.replace(/\/+$/, '')}${path}`, {
    ...init,
    headers,
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data as T;
}

function req<T>(path: string, init?: RequestInit): Promise<T> {
  return reqWithBase<T>(getDefaultServerUrl(), path, init);
}

function cloudReq<T>(path: string, init?: RequestInit): Promise<T> {
  return reqWithBase<T>(getCloudServerUrl(), path, init);
}

export async function handlePDFExportDelivery(res: { pdf_url: string; pdf_path?: string; filename?: string }): Promise<string> {
  const filename = res.filename || 'logos_export.pdf';
  const base = getDefaultServerUrl();
  // On local Windows backend, open Windows File Explorer directly at the exported PDF (no preview window)
  if (res.pdf_path && isLocalServerUrl(base)) {
    try {
      await api.revealPath({ kind: 'path', path: res.pdf_path });
      return `已导出 PDF 并打开所在位置：${res.pdf_path}`;
    } catch {
      // fall through to Wails/browser download if server is non-Windows
    }
  }
  const fullUrl = resolveArtifactUrl(res.pdf_url, base);
  if (window.go?.main?.App?.SaveAndRevealPDF) {
    const resp = await fetch(fullUrl);
    const buf = await resp.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const localOut = await window.go.main.App.SaveAndRevealPDF(filename, btoa(binary));
    return `已导出 PDF 并打开所在位置：${localOut}`;
  }
  // Remote browser download (does not pop preview tab)
  const a = document.createElement('a');
  a.href = fullUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return `已下载导出 PDF：${filename}`;
}

export const api = {
  async status(): Promise<SystemStatus> {
    return req<SystemStatus>('/api/system/status');
  },
  async revealPath(payload: { kind: 'book' | 'doc' | 'path'; id?: string; path?: string }): Promise<{ revealed_path: string }> {
    return req('/api/system/reveal', { method: 'POST', body: JSON.stringify(payload) });
  },
  async getConfig(): Promise<SystemConfig> {
    const res = await req<{ config: SystemConfig }>('/api/config');
    return res.config;
  },
  async updateConfig(payload: Record<string, any>): Promise<SystemConfig> {
    const res = await req<{ config: SystemConfig }>('/api/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.config;
  },

  // Cloud Auth & 64MB Space Quota
  async sendEmailCode(email: string): Promise<{ message: string }> {
    return cloudReq('/api/auth/send-code', { method: 'POST', body: JSON.stringify({ email }) });
  },
  async registerCloud(payload: { mode: 'username' | 'email'; username?: string; email?: string; code?: string; password: string }): Promise<{ token: string; user: CloudUser }> {
    const res = await cloudReq<{ token: string; user: CloudUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    return res;
  },
  async loginCloud(account: string, password: string): Promise<{ token: string; user: CloudUser }> {
    const res = await cloudReq<{ token: string; user: CloudUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ account, password }),
    });
    setAuthToken(res.token);
    return res;
  },
  async cloudMe(): Promise<CloudUser> {
    const res = await cloudReq<{ user: CloudUser }>('/api/auth/me');
    return res.user;
  },

  // Local/Active Server Books & Docs
  async listBooks(): Promise<Book[]> {
    const res = await req<{ books: Book[] }>('/api/kb/books');
    return res.books;
  },
  async createBook(payload: { title: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Book> {
    const res = await req<{ book: Book }>('/api/kb/books', { method: 'POST', body: JSON.stringify(payload) });
    return res.book;
  },
  async updateBook(id: string, payload: { title?: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Book> {
    const res = await req<{ book: Book }>(`/api/kb/books/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
    return res.book;
  },
  async deleteBook(id: string, deleteDocs = false): Promise<void> {
    await req(`/api/kb/books/${encodeURIComponent(id)}?delete_docs=${deleteDocs}`, { method: 'DELETE' });
  },

  async listDocs(q = ''): Promise<DocSummary[]> {
    try {
      const qs = q ? `?q=${encodeURIComponent(q)}` : '';
      const res = await req<{ docs: DocSummary[] }>(`/api/kb/docs${qs}`);
      if (!q) localStorage.setItem(CACHE_DOCS_KEY + '_list', JSON.stringify(res.docs));
      return res.docs;
    } catch (e) {
      if (!q) {
        const cached = localStorage.getItem(CACHE_DOCS_KEY + '_list');
        if (cached) return JSON.parse(cached);
      }
      throw e;
    }
  },
  async getDoc(id: string): Promise<Document> {
    const res = await req<{ doc: Document }>(`/api/kb/docs/${encodeURIComponent(id)}`);
    return res.doc;
  },
  async createDoc(payload: { book_id?: string; path: string; title?: string; content: string; tags?: string[] }): Promise<Document> {
    const res = await req<{ doc: Document }>('/api/kb/docs', { method: 'POST', body: JSON.stringify(payload) });
    return res.doc;
  },
  async updateDoc(id: string, payload: { book_id?: string; path?: string; title?: string; content: string; tags?: string[]; summary?: string }): Promise<Document> {
    const res = await req<{ doc: Document }>(`/api/kb/docs/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
    return res.doc;
  },
  async deleteDoc(id: string): Promise<void> {
    await req(`/api/kb/docs/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async listVersions(id: string): Promise<DocVersion[]> {
    const res = await req<{ versions: DocVersion[] }>(`/api/kb/docs/${encodeURIComponent(id)}/versions`);
    return res.versions;
  },

  // Explicit Cloud Space Books & Docs (64MB remote vault)
  async listCloudBooks(): Promise<Book[]> {
    const res = await cloudReq<{ books: Book[] }>('/api/kb/books');
    return res.books.map((b) => ({ ...b, storage: 'cloud' as const }));
  },
  async createCloudBook(payload: { title: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Book> {
    const res = await cloudReq<{ book: Book }>('/api/kb/books', { method: 'POST', body: JSON.stringify(payload) });
    return { ...res.book, storage: 'cloud' };
  },
  async updateCloudBook(id: string, payload: { title?: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Book> {
    const res = await cloudReq<{ book: Book }>(`/api/kb/books/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
    return { ...res.book, storage: 'cloud' };
  },
  async deleteCloudBook(id: string, deleteDocs = false): Promise<void> {
    await cloudReq(`/api/kb/books/${encodeURIComponent(id)}?delete_docs=${deleteDocs}`, { method: 'DELETE' });
  },
  async listCloudDocs(q = ''): Promise<DocSummary[]> {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    const res = await cloudReq<{ docs: DocSummary[] }>(`/api/kb/docs${qs}`);
    return res.docs.map((d) => ({ ...d, storage: 'cloud' as const }));
  },
  async getCloudDoc(id: string): Promise<Document> {
    const res = await cloudReq<{ doc: Document }>(`/api/kb/docs/${encodeURIComponent(id)}`);
    return { ...res.doc, storage: 'cloud' };
  },
  async createCloudDoc(payload: { book_id?: string; path: string; title?: string; content: string; tags?: string[] }): Promise<Document> {
    const res = await cloudReq<{ doc: Document }>('/api/kb/docs', { method: 'POST', body: JSON.stringify(payload) });
    return { ...res.doc, storage: 'cloud' };
  },
  async updateCloudDoc(id: string, payload: { book_id?: string; path?: string; title?: string; content: string; tags?: string[]; summary?: string }): Promise<Document> {
    const res = await cloudReq<{ doc: Document }>(`/api/kb/docs/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
    return { ...res.doc, storage: 'cloud' };
  },
  async deleteCloudDoc(id: string): Promise<void> {
    await cloudReq(`/api/kb/docs/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async listCloudVersions(id: string): Promise<DocVersion[]> {
    const res = await cloudReq<{ versions: DocVersion[] }>(`/api/kb/docs/${encodeURIComponent(id)}/versions`);
    return res.versions;
  },

  async exportPDF(payload: { doc_id?: string; title?: string; author?: string; markdown?: string }): Promise<{ pdf_url: string; pdf_path?: string; filename: string }> {
    return req('/api/export/pdf', { method: 'POST', body: JSON.stringify(payload) });
  },

  // Proposals
  async listProposals(status = 'all'): Promise<Proposal[]> {
    const res = await req<{ proposals: Proposal[] }>(`/api/proposals?status=${encodeURIComponent(status)}`);
    return res.proposals;
  },
  async approveProposal(id: string, content?: string, note = ''): Promise<{ proposal: Proposal; doc?: Document }> {
    return req(`/api/proposals/${encodeURIComponent(id)}/approve`, { method: 'POST', body: JSON.stringify({ content, note }) });
  },
  async rejectProposal(id: string, note = ''): Promise<Proposal> {
    const res = await req<{ proposal: Proposal }>(`/api/proposals/${encodeURIComponent(id)}/reject`, { method: 'POST', body: JSON.stringify({ note }) });
    return res.proposal;
  },

  // Unified Tools
  async executeTool(toolId: string, params: Record<string, any>, caller: 'user' | 'assistant' = 'user'): Promise<ToolResult> {
    const userLLM = getSavedUserLLM();
    const bodyParams = toolId === 'quiz_engine' && userLLM?.api_key && !params.llm ? { ...params, llm: userLLM } : params;
    const res = await req<{ result: ToolResult }>(`/api/tools/${encodeURIComponent(toolId)}/execute`, {
      method: 'POST',
      headers: { 'X-Caller': caller },
      body: JSON.stringify(bodyParams),
    });
    return res.result;
  },
  async toolHistory(): Promise<ToolExecutionRecord[]> {
    const res = await req<{ history: ToolExecutionRecord[] }>('/api/tools/history');
    return res.history;
  },
  async uploadFile(file: File): Promise<{ filename: string; file_path: string; size: number }> {
    const form = new FormData();
    form.append('file', file);
    return req('/api/upload', { method: 'POST', body: form });
  },

  // Assistant Sessions & Chat Stream
  async listSessions(): Promise<ChatSession[]> {
    const res = await req<{ sessions: ChatSession[] }>('/api/sessions');
    return res.sessions;
  },
  async createSession(title = '新对话', policy?: string): Promise<ChatSession> {
    const res = await req<{ session: ChatSession }>('/api/sessions', { method: 'POST', body: JSON.stringify({ title, policy }) });
    return res.session;
  },
  async renameSession(id: string, title: string): Promise<ChatSession> {
    const res = await req<{ session: ChatSession }>(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    });
    return res.session;
  },
  async updateSessionPolicy(id: string, policy: ChatSession['permission_policy']): Promise<void> {
    await req(`/api/sessions/${encodeURIComponent(id)}/policy`, { method: 'PATCH', body: JSON.stringify({ policy }) });
  },
  async deleteSession(id: string): Promise<void> {
    await req(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async getMessages(sessionId: string): Promise<ChatMessage[]> {
    const res = await req<{ messages: ChatMessage[] }>(`/api/sessions/${encodeURIComponent(sessionId)}/messages`);
    return res.messages;
  },
  async streamChat(
    payload: { session_id?: string; message: string; doc_refs?: string[]; attachments?: string[] },
    onEvent: (evt: { type: string; data: any }) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const base = getDefaultServerUrl();
    const tok = getAuthToken();
    const userLLM = getSavedUserLLM();
    const body = userLLM?.api_key ? { ...payload, llm: userLLM } : payload;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (tok) headers['Authorization'] = `Bearer ${tok}`;

    const res = await fetch(`${base}/api/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok || !res.body) {
      let errMsg = `对话连接失败: HTTP ${res.status}`;
      try {
        const j = await res.json();
        if (j?.error) errMsg = j.error;
      } catch {}
      throw new Error(errMsg);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    const emitLine = (line: string) => {
      const trim = line.replace(/\r$/, '').trim();
      if (!trim.startsWith('data:')) return;
      const raw = trim.slice(5).trim();
      if (!raw || raw === '[DONE]') return;
      try {
        onEvent(JSON.parse(raw));
      } catch {
        // ignore partial JSON line
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) emitLine(line);
    }
    buffer += decoder.decode();
    if (buffer) {
      for (const line of buffer.split('\n')) emitLine(line);
    }
  },
};
