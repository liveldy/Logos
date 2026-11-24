import {
  Book,
  ChatMessage,
  ChatSession,
  CloudUser,
  CloudUserSettings,
  CloudStorageOverview,
  DocSummary,
  Document,
  DocVersion,
  LLMModelInfo,
  Proposal,
  SystemConfig,
  SystemStatus,
  ToolExecutionRecord,
  ToolResult,
  UpdateManifest,
} from './types';

declare global {
  interface Window {
    __LOGOS_TEST_API__?: string;
    LogosAndroidBridge?: {
      getServerUrl?: () => string;
      openExternalUrl?: (url: string) => void;
      pickFile?: (accept: string) => void;
      takePhoto?: () => void;
    };
    go?: {
      main?: {
        App?: {
          GetServerURL?: () => Promise<string>;
          SaveAndRevealPDF?: (filename: string, b64Data: string) => Promise<string>;
          DownloadAndOpenUpdate?: (url: string, filename: string) => Promise<string>;
          LocalListBooks?: () => Promise<Book[]>;
          LocalCreateBook?: (title: string, author: string, cover: string, description: string) => Promise<Book>;
          LocalUpdateBook?: (id: string, title: string, author: string, cover: string, description: string) => Promise<Book>;
          LocalDeleteBook?: (id: string, deleteDocs: boolean) => Promise<void>;
          LocalReorderBookDocs?: (bookId: string, docIds: string[], sortMode: string) => Promise<void>;
          LocalRenameBookGroup?: (bookId: string, oldGroup: string, newGroup: string) => Promise<void>;
          LocalListDocs?: (query: string) => Promise<Document[]>;
          LocalGetDoc?: (id: string) => Promise<Document>;
          LocalCreateDoc?: (bookId: string, groupName: string, docPath: string, title: string, content: string, tags: string[]) => Promise<Document>;
          LocalUpdateDoc?: (id: string, bookId: string, groupName: string, docPath: string, title: string, content: string, tags: string[], summary: string) => Promise<Document>;
          LocalDeleteDoc?: (id: string) => Promise<void>;
          LocalListVersions?: (docId: string) => Promise<DocVersion[]>;
          LocalRevealPath?: (kind: string, id: string) => Promise<string>;
          LocalReadClipboardImage?: () => Promise<string>;
        };
      };
    };
  }
}

const STORAGE_TOKEN_KEY = 'logos_cloud_token';
const STORAGE_USER_LLM_KEY = 'logos_user_llm_cfg';
const STORAGE_CLIENT_ID_KEY = 'logos_client_id_v1';
const CACHE_DOCS_KEY = 'logos_offline_docs_v1';

let activeAccountId = '';

export function setActiveAccountId(uid: string) {
  activeAccountId = (uid || '').trim();
}

export function getActiveAccountId(): string {
  return activeAccountId;
}

export const UNIFIED_SERVER_URL = 'https://logos.lmliheng.work';
export const CLIENT_APP_VERSION = '1.2.1';

export function getClientId(): string {
  let cid = localStorage.getItem(STORAGE_CLIENT_ID_KEY) || '';
  if (!cid) {
    cid = 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(STORAGE_CLIENT_ID_KEY, cid);
  }
  return cid;
}

export function getDefaultServerUrl(): string {
  if (typeof window !== 'undefined' && window.__LOGOS_TEST_API__) {
    return window.__LOGOS_TEST_API__.replace(/\/+$/, '');
  }
  const { protocol, hostname, port } = window.location;
  // When loaded directly from deployed Web Portal/Server (e.g. https://logos.lmliheng.work, 64.83.0.75:7789, or 127.0.0.1:8780)
  if ((protocol === 'http:' || protocol === 'https:') && hostname && !hostname.includes('wails') && hostname !== 'logos.local' && port !== '5173') {
    return window.location.origin;
  }
  if (window.LogosAndroidBridge?.getServerUrl) {
    const bridged = window.LogosAndroidBridge.getServerUrl();
    if (bridged) return bridged.replace(/\/+$/, '');
  }
  return UNIFIED_SERVER_URL;
}

export function getAuthToken(): string {
  return localStorage.getItem(STORAGE_TOKEN_KEY) || '';
}

export function setAuthToken(tok: string) {
  if (tok) localStorage.setItem(STORAGE_TOKEN_KEY, tok);
  else {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    setActiveAccountId('');
  }
}

export interface LocalLLMConfig {
  provider?: string;
  base_url?: string;
  api_key?: string;
  api_key_set?: boolean;
  api_key_masked?: string;
  model?: string;
  default_policy?: string;
}

function scopedLLMStorageKey(uid = activeAccountId): string {
  return uid ? `${STORAGE_USER_LLM_KEY}_u_${uid}` : `${STORAGE_USER_LLM_KEY}_guest`;
}

export function getLegacyGuestLLM(): LocalLLMConfig | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_USER_LLM_KEY}_guest`) || localStorage.getItem(STORAGE_USER_LLM_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getSavedUserLLM(uid = activeAccountId): LocalLLMConfig | null {
  try {
    const key = scopedLLMStorageKey(uid);
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
    if (!uid) {
      const legacy = localStorage.getItem(STORAGE_USER_LLM_KEY);
      return legacy ? JSON.parse(legacy) : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveUserLLM(cfg: LocalLLMConfig, uid = activeAccountId) {
  const key = scopedLLMStorageKey(uid);
  // Do not persist plaintext secret API keys for cloud-synced accounts in shared browser storage
  const toStore = uid ? { ...cfg, api_key: undefined } : cfg;
  localStorage.setItem(key, JSON.stringify(toStore));
  if (!uid) {
    localStorage.setItem(STORAGE_USER_LLM_KEY, JSON.stringify(cfg));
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
    'X-Client-ID': getClientId(),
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

export async function handlePDFExportDelivery(res: { pdf_url: string; pdf_path?: string; filename?: string }): Promise<string> {
  const filename = res.filename || 'logos_export.pdf';
  const fullUrl = resolveArtifactUrl(res.pdf_url);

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

  if (window.LogosAndroidBridge?.openExternalUrl) {
    window.LogosAndroidBridge.openExternalUrl(fullUrl);
    return `正在下载 PDF：${filename}`;
  }

  const a = document.createElement('a');
  a.href = fullUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return `已下载 PDF：${filename}`;
}

export const api = {
  async status(): Promise<SystemStatus> {
    return req<SystemStatus>('/api/system/status');
  },
  async checkUpdate(): Promise<UpdateManifest> {
    return req<UpdateManifest>('/api/system/update');
  },
  async revealPath(payload: { kind: 'book' | 'doc' | 'path'; id?: string; path?: string }): Promise<{ revealed_path: string }> {
    if (window.go?.main?.App?.LocalRevealPath && (payload.kind === 'book' || payload.kind === 'doc') && payload.id) {
      const rp = await window.go.main.App.LocalRevealPath(payload.kind, payload.id);
      return { revealed_path: rp };
    }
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
  async fetchModels(baseUrl: string, apiKey: string): Promise<LLMModelInfo[]> {
    const res = await req<{ models: LLMModelInfo[] }>('/api/llm/models', {
      method: 'POST',
      body: JSON.stringify({ base_url: baseUrl, api_key: apiKey }),
    });
    return res.models || [];
  },

  // Cloud Auth (#8: Email+Code+Password Register only; Username/Email Login)
  async sendEmailCode(email: string): Promise<{ message: string }> {
    return req('/api/auth/send-code', { method: 'POST', body: JSON.stringify({ email }) });
  },
  async registerCloud(payload: { mode: 'email'; email: string; code: string; username?: string; password: string }): Promise<{ token: string; user: CloudUser }> {
    const res = await req<{ token: string; user: CloudUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    setActiveAccountId(res.user?.id || '');
    return res;
  },
  async loginCloud(account: string, password: string): Promise<{ token: string; user: CloudUser }> {
    const res = await req<{ token: string; user: CloudUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ account, password }),
    });
    setAuthToken(res.token);
    setActiveAccountId(res.user?.id || '');
    return res;
  },
  async cloudMe(): Promise<CloudUser> {
    const res = await req<{ user: CloudUser }>('/api/auth/me');
    setActiveAccountId(res.user?.id || '');
    return res.user;
  },
  async getUserSettings(): Promise<CloudUserSettings> {
    const res = await req<{ settings: CloudUserSettings }>('/api/auth/settings');
    return res.settings;
  },
  async updateUserSettings(payload: {
    llm_provider?: string;
    llm_base_url?: string;
    llm_api_key?: string;
    clear_api_key?: boolean;
    llm_model?: string;
    temperature?: number;
    default_policy?: string;
    theme?: 'dark' | 'light';
    prefs?: Record<string, any>;
  }): Promise<{ settings: CloudUserSettings; config: SystemConfig }> {
    return req('/api/auth/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  async getCloudStorage(): Promise<CloudStorageOverview> {
    const res = await req<{ storage: CloudStorageOverview }>('/api/auth/storage');
    return res.storage;
  },
  async createCloudStorageDir(scope: 'uploads' | 'artifacts', path: string): Promise<CloudStorageOverview> {
    const res = await req<{ storage: CloudStorageOverview }>('/api/auth/storage/mkdir', {
      method: 'POST',
      body: JSON.stringify({ scope, path }),
    });
    return res.storage;
  },
  async uploadCloudStorageFile(file: File, scope: 'uploads' | 'artifacts', dir = ''): Promise<CloudStorageOverview> {
    const form = new FormData();
    form.append('file', file);
    form.append('scope', scope);
    if (dir) {
      form.append('dir', dir);
    }
    const res = await req<{ storage: CloudStorageOverview }>('/api/auth/storage/upload', {
      method: 'POST',
      body: form,
    });
    return res.storage;
  },
  async moveCloudStorageFile(
    scope: 'uploads' | 'artifacts',
    path: string,
    newPath: string,
    newScope?: 'uploads' | 'artifacts',
  ): Promise<CloudStorageOverview> {
    const res = await req<{ storage: CloudStorageOverview }>('/api/auth/storage/files', {
      method: 'PATCH',
      body: JSON.stringify({ scope, path, new_scope: newScope || scope, new_path: newPath }),
    });
    return res.storage;
  },
  async deleteCloudStorageFile(scope: 'uploads' | 'artifacts', path: string): Promise<CloudStorageOverview> {
    const q = new URLSearchParams({ scope, path }).toString();
    const res = await req<{ storage: CloudStorageOverview }>(`/api/auth/storage/files?${q}`, {
      method: 'DELETE',
    });
    return res.storage;
  },
  getCloudStorageDownloadUrl(scope: 'uploads' | 'artifacts', path: string, download = false): string {
    const q = new URLSearchParams({ scope, path });
    if (download) q.set('download', '1');
    const tok = getAuthToken();
    if (tok) q.set('token', tok);
    return `${getDefaultServerUrl()}/api/auth/storage/download?${q.toString()}`;
  },
  async pruneCloudVersions(docId = ''): Promise<{ removed_count: number; freed_bytes: number; storage: CloudStorageOverview }> {
    return req('/api/auth/storage/prune-versions', {
      method: 'POST',
      body: JSON.stringify({ doc_id: docId }),
    });
  },
  async clearCloudStorageScope(scope: 'uploads' | 'artifacts'): Promise<{ removed_count: number; freed_bytes: number; storage: CloudStorageOverview }> {
    return req('/api/auth/storage/clear', {
      method: 'POST',
      body: JSON.stringify({ scope }),
    });
  },

  // Cloud Books & Docs (64MB remote vault)
  async listCloudBooks(): Promise<Book[]> {
    const res = await req<{ books: Book[] }>('/api/kb/books');
    return res.books.map((b) => ({ ...b, storage: 'cloud' as const }));
  },
  async createCloudBook(payload: { title: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Book> {
    const res = await req<{ book: Book }>('/api/kb/books', { method: 'POST', body: JSON.stringify(payload) });
    return { ...res.book, storage: 'cloud' };
  },
  async updateCloudBook(id: string, payload: { title?: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Book> {
    const res = await req<{ book: Book }>(`/api/kb/books/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
    return { ...res.book, storage: 'cloud' };
  },
  async deleteCloudBook(id: string, deleteDocs = false): Promise<void> {
    await req(`/api/kb/books/${encodeURIComponent(id)}?delete_docs=${deleteDocs}`, { method: 'DELETE' });
  },
  async reorderCloudBookDocs(bookId: string, docIds: string[], sortMode: 'manual' | 'name' | 'date'): Promise<void> {
    await req(`/api/kb/books/${encodeURIComponent(bookId)}/reorder`, {
      method: 'POST',
      body: JSON.stringify({ doc_ids: docIds, sort_mode: sortMode }),
    });
  },
  async renameCloudBookGroup(bookId: string, oldGroup: string, newGroup: string): Promise<void> {
    await req(`/api/kb/books/${encodeURIComponent(bookId)}/groups/rename`, {
      method: 'POST',
      body: JSON.stringify({ old_group: oldGroup, new_group: newGroup }),
    });
  },
  async listCloudDocs(q = ''): Promise<DocSummary[]> {
    const cacheKey = `${CACHE_DOCS_KEY}_cloud_${activeAccountId || 'anon'}`;
    try {
      const qs = q ? `?q=${encodeURIComponent(q)}` : '';
      const res = await req<{ docs: DocSummary[] }>(`/api/kb/docs${qs}`);
      if (!q && activeAccountId) localStorage.setItem(cacheKey, JSON.stringify(res.docs));
      return res.docs.map((d) => ({ ...d, storage: 'cloud' as const }));
    } catch (e) {
      if (!q && activeAccountId) {
        const cached = localStorage.getItem(cacheKey);
        if (cached) return JSON.parse(cached);
      }
      throw e;
    }
  },
  async getCloudDoc(id: string): Promise<Document> {
    const res = await req<{ doc: Document }>(`/api/kb/docs/${encodeURIComponent(id)}`);
    return { ...res.doc, storage: 'cloud' };
  },
  async createCloudDoc(payload: { book_id?: string; group_name?: string; path: string; title?: string; content: string; tags?: string[] }): Promise<Document> {
    const res = await req<{ doc: Document }>('/api/kb/docs', { method: 'POST', body: JSON.stringify(payload) });
    return { ...res.doc, storage: 'cloud' };
  },
  async updateCloudDoc(id: string, payload: { book_id?: string; group_name?: string; path?: string; title?: string; content: string; tags?: string[]; summary?: string }): Promise<Document> {
    const res = await req<{ doc: Document }>(`/api/kb/docs/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
    return { ...res.doc, storage: 'cloud' };
  },
  async deleteCloudDoc(id: string): Promise<void> {
    await req(`/api/kb/docs/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async listCloudVersions(id: string): Promise<DocVersion[]> {
    const res = await req<{ versions: DocVersion[] }>(`/api/kb/docs/${encodeURIComponent(id)}/versions`);
    return res.versions;
  },

  async exportPDF(payload: { doc_id?: string; title?: string; author?: string; markdown?: string }): Promise<{ pdf_url: string; pdf_path?: string; filename: string }> {
    return req('/api/export/pdf', { method: 'POST', body: JSON.stringify(payload) });
  },
  async exportBookPDF(payload: {
    book_id?: string;
    title?: string;
    author?: string;
    description?: string;
    docs?: { title: string; group_name?: string; markdown: string }[];
  }): Promise<{ pdf_url: string; pdf_path?: string; filename: string }> {
    return req('/api/export/book-pdf', { method: 'POST', body: JSON.stringify(payload) });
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
    const needsLLM = toolId === 'quiz_engine' || toolId === 'image_to_diagram' || (toolId === 'diagram_render' && (params.mode === 'from_image' || params.file_path || params.image_path));
    const hasCustomLLM = userLLM && (userLLM.api_key || userLLM.base_url || userLLM.model);
    const bodyParams = needsLLM && hasCustomLLM && !params.llm ? { ...params, llm: userLLM } : params;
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
  async uploadFile(file: File, sessionId?: string): Promise<{ filename: string; file_path: string; size: number }> {
    const form = new FormData();
    form.append('file', file);
    if (sessionId) {
      form.append('session_id', sessionId);
    }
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
  async abortChat(sessionId: string): Promise<void> {
    await req('/api/chat/abort', { method: 'POST', body: JSON.stringify({ session_id: sessionId }) });
  },
  async streamChat(
    payload: {
      session_id?: string;
      message: string;
      doc_refs?: string[];
      local_doc_refs?: { id: string; title: string; path: string; content: string }[];
      attachments?: string[];
    },
    onEvent: (evt: { type: string; data: any }) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const base = getDefaultServerUrl();
    const tok = getAuthToken();
    const userLLM = getSavedUserLLM();
    const body = userLLM && (userLLM.api_key || userLLM.base_url || userLLM.model)
      ? { ...payload, llm: userLLM, default_policy: userLLM.default_policy }
      : payload;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Client-ID': getClientId(),
    };
    if (tok) headers['Authorization'] = `Bearer ${tok}`;

    const res = await fetch(`${base}/api/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok || !res.body) {
      let errMsg = `连接失败: HTTP ${res.status}`;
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
