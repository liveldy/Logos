import {
  ArchivePolicy,
  AssistantSkill,
  Book,
  ChatMessage,
  ChatRunSnapshot,
  ChatSession,
  CloudUser,
  CloudUserSettings,
  CloudStorageOverview,
  CollabComment,
  Collection,
  CollabDocLock,
  CollabMember,
  CollabMessage,
  CollabProject,
  CollabProjectDetail,
  CollabProposal,
  DictionaryLookupResult,
  DocSummary,
  Document,
  DocVersion,
  FeatureModelKey,
  FeatureModelRoute,
  FeatureModelRoutes,
  FriendDirectMessage,
  FriendEntry,
  FriendsOverview,
  FriendUserProfile,
  HolosPublicConfig,
  LLMModelInfo,
  LocalToolboxPackageStatus,
  LockDescriptor,
  MetaSearchEngineId,
  MetaSearchEngineSpec,
  MetaSearchPrefs,
  MetaSearchPreset,
  MetaSearchPresetSpec,
  ModelBalanceInfo,
  ModelLibraryProfile,
  NotificationSettings,
  Proposal,
  ReadingInsightRecord,
  ReadingPrefs,
  SchedulerLogEntry,
  SchedulerTask,
  ShareChapter,
  ShareCollectionBook,
  ShareCollectionDoc,
  ShareCollectionMeta,
  ShareItem,
  ShareKind,
  SystemConfig,
  SystemStatus,
  TeachingCourse,
  TeachingCourseBook,
  TeachingCourseDetail,
  TeachingCourseDoc,
  TeachingLesson,
  TeachingLessonSwitch,
  TeachingMessage,
  TeachingQuizCallbackPayload,
  TeachingQuizLaunch,
  TeachingResource,
  ToolExecutionRecord,
  ToolJob,
  ToolResult,
  ThinkingLevel,
  ToolboxCatalogItem,
  TranslateResult,
  UpdateManifest,
  UserLinguisticsPrefs,
  UserNotification,
  WorkbenchToolsConfig,
} from './types';
import { EDITION_APP_VERSION, IS_PORTABLE_EDITION, storagePrefix } from './config/edition';
import { translateText } from './i18n';
import { getStoredLocale } from './i18n';
import { LogosLockError } from './services/localLock';
import {
  getDefaultProfileFromList,
  loadFeatureModelRoutes as loadFeatureRoutesRaw,
  loadModelLibrary as loadModelLibraryRaw,
  normalizeThinkingLevel,
  saveLocalFeatureModelRoutes as saveFeatureRoutesRaw,
  saveLocalModelLibrary as saveModelLibraryRaw,
} from './utils/modelLibrary';
import {
  lookupPortableDictionaryWithLLM,
  readCachedDictionaryResult,
  saveCachedDictionaryResult,
} from './utils/offlineStarterDict';
import { taskStatus } from './utils/taskStatus';

declare global {
  interface Window {
    __LOGOS_TEST_API__?: string;
    LogosAndroidBridge?: {
      getServerUrl?: () => string;
      openExternalUrl?: (url: string) => void;
      downloadAndInstallUpdate?: (url: string, filename: string) => void;
      pickFile?: (accept: string) => void;
      takePhoto?: () => void;
      launchHolosAuth?: (holosBaseUrl: string, query: string) => string;
      consumePendingOAuthCallback?: () => string;
      downloadBase64File?: (filename: string, mimeType: string, b64Data: string) => string;
      shareText?: (title: string, text: string) => void;
      shareImage?: (title: string, linkText: string, filename: string, b64Data: string) => boolean;
      setThemeMode?: (isDark: boolean) => void;
      hasTts?: () => boolean;
      speakText?: (text: string, lang: string, rate: number) => boolean;
      stopSpeak?: () => void;
      supportsLiveScanner?: () => boolean;
      consumePendingNotifyTap?: () => string;
      requestNotificationPermission?: () => void;
      syncNotificationSession?: (notifyEnabled: boolean, bgEnabled: boolean, serverUrl: string, authToken: string) => void;
      showNativeNotification?: (title: string, body: string, kind: string, targetId: string) => void;
      getLocalToolboxStatus?: () => string;
      installToolboxPackage?: (toolId: string, downloadUrl: string, version: string, expectedSha256: string, authToken: string) => string;
      uninstallToolboxPackage?: (toolId: string) => boolean;
      completeExitProgram?: () => void;
      syncSchedulerTasks?: (tasksJson: string, serverUrl: string, authToken: string, stoppedFlag: boolean) => void;
      getAndroidSchedulerLogs?: () => string;
      getUpdateDownloadDir?: () => string;
      requestBatteryOptimizationExemption?: () => void;
      testAndroidRingtone?: (ringtone: string, title: string, body: string) => void;
    };
    go?: {
      main?: {
        App?: {
          GetServerURL?: () => Promise<string>;
          HolosDesktopLogin?: (holosBaseUrl: string, clientId: string, codeChallenge: string, state: string) => Promise<Record<string, string>>;
          SaveAndRevealPDF?: (filename: string, b64Data: string) => Promise<string>;
          DesktopExportHTMLToPDF?: (filename: string, htmlDoc: string) => Promise<string>;
          SaveFileAndReveal?: (filename: string, b64Data: string) => Promise<string>;
          ListLocalRoots?: () => Promise<{ roots: any[]; defaultDir: string }>;
          ListLocalDir?: (dirPath: string, showHidden: boolean) => Promise<{ currentPath: string; parentPath: string; entries: any[]; error?: string }>;
          CreateLocalDir?: (parentPath: string, folderName: string) => Promise<{ path?: string; name?: string; error?: string }>;
          StatLocalPath?: (filePath: string) => Promise<{ exists: boolean; isDir?: boolean; sizeBytes?: number; path?: string }>;
          OpenLocalFileAsPreview?: (filePath: string) => Promise<{ cancelled: boolean; id?: string; filename?: string; mimeType?: string; sizeBytes?: number; url?: string; error?: string }>;
          ReadLocalFileBase64?: (filePath: string, maxBytes: number) => Promise<{ filename?: string; mimeType?: string; sizeBytes?: number; base64?: string; dataUrl?: string; error?: string }>;
          WriteLocalFileBase64?: (filePath: string, b64Data: string) => Promise<{ savedPath?: string; error?: string }>;
          IsBystanderOverlaySupported?: () => Promise<boolean>;
          ShowBystanderOverlay?: (payload: Record<string, any>) => Promise<void>;
          UpdateBystanderOverlay?: (payload: Record<string, any>) => Promise<void>;
          HideBystanderOverlay?: () => Promise<void>;
          DownloadAndOpenUpdate?: (url: string, filename: string) => Promise<string>;
          GetUpdateDownloadDir?: () => Promise<string>;
          SetBackgroundMode?: (enabled: boolean) => Promise<void>;
          GetBackgroundMode?: () => Promise<boolean>;
          ShowMainWindow?: () => Promise<void>;
          IsWindowBackgroundOrUnfocused?: () => Promise<boolean>;
          SendDesktopNotification?: (title: string, body: string) => Promise<boolean>;
          PushDesktopAlertIfUnseen?: (alertID: string, title: string, body: string) => Promise<boolean>;
          SyncDesktopNotifySession?: (
            notifyEnabled: boolean,
            assistantDoneEnabled: boolean,
            friendMsgEnabled: boolean,
            bgEnabled: boolean,
            serverURL: string,
            authToken: string,
          ) => Promise<void>;
          LocalListCollections?: () => Promise<Collection[]>;
          LocalCreateCollection?: (title: string, author: string, cover: string, description: string) => Promise<Collection>;
          LocalUpdateCollection?: (id: string, title: string, author: string, cover: string, description: string) => Promise<Collection>;
          LocalDeleteCollection?: (id: string, deleteContents: boolean) => Promise<void>;
          LocalSetCollectionArchived?: (id: string, archived: boolean) => Promise<Collection>;
          LocalLinkCollectionShare?: (colId: string, shareId: string, shareUpdatedAt: string) => Promise<Collection>;
          LocalCreateBookInCollection?: (collectionId: string, title: string, author: string, cover: string, description: string) => Promise<Book>;
          LocalMoveBookToCollection?: (bookId: string, collectionId: string) => Promise<Book>;
          LocalCreateDocInCollection?: (collectionId: string, bookId: string, groupName: string, docPath: string, title: string, content: string, tags: string[]) => Promise<Document>;
          LocalMoveDocsToCollection?: (docIds: string[], collectionId: string) => Promise<Document[]>;
          LocalSetCollectionPassword?: (id: string, password: string, currentPassword: string) => Promise<Collection>;
          LocalRemoveCollectionPassword?: (id: string, password: string) => Promise<Collection>;
          LocalUnlockCollection?: (id: string, password: string) => Promise<Collection>;
          LocalRelockCollection?: (id: string) => Promise<Collection>;
          LocalListBooks?: () => Promise<Book[]>;
          LocalCreateBook?: (title: string, author: string, cover: string, description: string) => Promise<Book>;
          LocalUpdateBook?: (id: string, title: string, author: string, cover: string, description: string) => Promise<Book>;
          LocalSetBookArchived?: (id: string, archived: boolean) => Promise<Book>;
          LocalBatchSetBooksArchived?: (bookIds: string[], archived: boolean) => Promise<Book[]>;
          LocalDeleteBook?: (id: string, deleteDocs: boolean) => Promise<void>;
          LocalReorderBookDocs?: (bookId: string, docIds: string[], sortMode: string) => Promise<void>;
          LocalRenameBookGroup?: (bookId: string, oldGroup: string, newGroup: string) => Promise<void>;
          LocalLinkBookShare?: (bookId: string, shareId: string, shareUpdatedAt: string) => Promise<Book>;
          LocalListDocs?: (query: string) => Promise<Document[]>;
          LocalGetDoc?: (id: string) => Promise<Document>;
          LocalCreateDoc?: (bookId: string, groupName: string, docPath: string, title: string, content: string, tags: string[]) => Promise<Document>;
          LocalUpdateDoc?: (id: string, bookId: string, groupName: string, docPath: string, title: string, content: string, tags: string[], summary: string) => Promise<Document>;
          LocalLinkDocShare?: (docId: string, shareId: string, shareUpdatedAt: string) => Promise<Document>;
          LocalSetDocArchived?: (id: string, archived: boolean) => Promise<Document>;
          LocalBatchSetDocsArchived?: (docIds: string[], archived: boolean) => Promise<Document[]>;
          LocalDeleteDoc?: (id: string) => Promise<void>;
          LocalListVersions?: (docId: string) => Promise<DocVersion[]>;
          LocalRevealPath?: (kind: string, id: string) => Promise<string>;
          LocalReadClipboardImage?: () => Promise<string>;
          LocalCopyClipboardImage?: (b64Data: string) => Promise<void>;
          FetchWebPreview?: (url: string) => Promise<{
            final_url: string;
            title: string;
            content_type: string;
            html?: string;
            is_direct_embed?: boolean;
          }>;
          LocalSetArchivePolicy?: (allowSearch: boolean, allowRef: boolean, allowReadEdit: boolean, allowTools: boolean) => Promise<void>;
          LocalSetBookPassword?: (id: string, password: string, currentPassword: string) => Promise<Book>;
          LocalRemoveBookPassword?: (id: string, password: string) => Promise<Book>;
          LocalUnlockBook?: (id: string, password: string) => Promise<{ book: Book; unlocked_until: number }>;
          LocalRelockBook?: (id: string) => Promise<Book>;
          LocalSetDocPassword?: (id: string, password: string, currentPassword: string) => Promise<Document>;
          LocalRemoveDocPassword?: (id: string, password: string) => Promise<Document>;
          LocalUnlockDoc?: (id: string, password: string) => Promise<{ doc: Document; unlocked_until: number }>;
          LocalRelockDoc?: (id: string) => Promise<Document>;
          LocalIsShareProtected?: (kind: string, id: string) => Promise<boolean>;
          GetEditionInfo?: () => Promise<{ edition: string; portable: boolean; version: string; data_dir: string }>;
          GetLocalToolboxStatus?: () => Promise<Record<string, LocalToolboxPackageStatus>>;
          InstallToolboxPackage?: (toolId: string, downloadUrl: string, version: string, expectedSha256: string, authToken: string) => Promise<Record<string, any>>;
          UninstallToolboxPackage?: (toolId: string) => Promise<void>;
          CompleteShutdownProgram?: () => Promise<void>;
          SyncDesktopSchedulerTasks?: (tasksJson: string, serverUrl: string, authToken: string) => Promise<void>;
          GetDesktopSchedulerLogs?: () => Promise<string>;
          TestDesktopAlert?: (title: string, body: string, ringtone: string) => Promise<void>;
        };
      };
    };
  }
}

const STORAGE_TOKEN_KEY = storagePrefix('logos_cloud_token');
const STORAGE_USER_LLM_KEY = storagePrefix('logos_user_llm_cfg');
const STORAGE_CLIENT_ID_KEY = storagePrefix('logos_client_id_v1');
const CACHE_DOCS_KEY = storagePrefix('logos_offline_docs_v1');
const CACHE_BOOKS_KEY = storagePrefix('logos_offline_books_v1');

let activeAccountId = '';

export function setActiveAccountId(uid: string) {
  activeAccountId = (uid || '').trim();
}

export function getActiveAccountId(): string {
  return activeAccountId;
}

export const UNIFIED_SERVER_URL = 'https://logos.lmliheng.work';
export const CLIENT_APP_VERSION = EDITION_APP_VERSION;
export const MAX_SHARE_BYTES = 32 * 1024 * 1024;

export function compareSemver(a: string, b: string): number {
  const pa = (a || '').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = (b || '').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function resolvePublicOrigin(): string {
  const base = getDefaultServerUrl();
  try {
    const u = new URL(base);
    if (
      u.hostname &&
      u.hostname !== '127.0.0.1' &&
      u.hostname !== 'localhost' &&
      u.hostname !== 'logos.local' &&
      !u.hostname.endsWith('.localhost') &&
      u.protocol.startsWith('http')
    ) {
      return u.origin;
    }
  } catch {
    // fallback to canonical server URL
  }
  return UNIFIED_SERVER_URL;
}

export function resolvePublicShareUrl(shareId: string): string {
  return `${resolvePublicOrigin()}/?share=${encodeURIComponent(shareId)}`;
}

export function resolvePublicAddFriendUrl(userId: string): string {
  return `${resolvePublicOrigin()}/?add_friend=${encodeURIComponent(userId)}`;
}

export function parseQrActionValue(
  rawValue: string,
): { kind: 'share'; shareId: string } | { kind: 'friend'; userId: string } | null {
  const raw = (rawValue || '').trim();
  if (!raw) return null;

  const extractFromUrl = (u: URL): { kind: 'share'; shareId: string } | { kind: 'friend'; userId: string } | null => {
    const friendQ = (u.searchParams.get('add_friend') || u.searchParams.get('friend') || '').trim();
    if (friendQ) return { kind: 'friend', userId: friendQ };
    const shareQ = (u.searchParams.get('share') || '').trim();
    if (shareQ) return { kind: 'share', shareId: shareQ };

    if (u.protocol === 'logos:') {
      const host = (u.hostname || '').toLowerCase();
      const seg = u.pathname.replace(/^\/+/, '').trim();
      if (host === 'add_friend') {
        const id = seg || (u.searchParams.get('user_id') || u.searchParams.get('id') || '').trim();
        if (id) return { kind: 'friend', userId: id };
      }
      if (host === 'share') {
        const id = seg || (u.searchParams.get('id') || '').trim();
        if (id) return { kind: 'share', shareId: id };
      }
    }

    const sharePathMatch = /^\/share\/([^/?#]+)/i.exec(u.pathname);
    if (sharePathMatch?.[1]) return { kind: 'share', shareId: decodeURIComponent(sharePathMatch[1]) };
    const friendPathMatch = /^\/add_friend\/([^/?#]+)/i.exec(u.pathname);
    if (friendPathMatch?.[1]) return { kind: 'friend', userId: decodeURIComponent(friendPathMatch[1]) };
    return null;
  };

  try {
    const u = new URL(raw);
    const hit = extractFromUrl(u);
    if (hit) return hit;
  } catch {
    // try normalizing protocol-relative or bare path
    try {
      const u = new URL(raw.startsWith('/') ? `${UNIFIED_SERVER_URL}${raw}` : `https://logos.local/${raw}`);
      const hit = extractFromUrl(u);
      if (hit) return hit;
    } catch {
      // ignore
    }
  }
  return null;
}

const STORAGE_HOLOS_TX_KEY = storagePrefix('logos_holos_oauth_tx');

function randomUrlSafeString(byteLen = 32): string {
  const arr = new Uint8Array(byteLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Pure-JS SHA-256 fallback ensures PKCE S256 works even over plain HTTP IP (where crypto.subtle is unavailable).
function sha256BytesFallback(data: Uint8Array): Uint8Array {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) outView.setUint32(i * 4, H[i], false);
  return out;
}

export async function createHolosPKCE(): Promise<{ state: string; verifier: string; challenge: string }> {
  const state = randomUrlSafeString(18);
  const verifier = randomUrlSafeString(32);
  const enc = new TextEncoder().encode(verifier);
  let digestBytes: Uint8Array;
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const ab = await crypto.subtle.digest('SHA-256', enc);
    digestBytes = new Uint8Array(ab);
  } else {
    digestBytes = sha256BytesFallback(enc);
  }
  let bin = '';
  for (let i = 0; i < digestBytes.length; i++) bin += String.fromCharCode(digestBytes[i]);
  const challenge = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { state, verifier, challenge };
}

export interface HolosOAuthTx {
  state: string;
  verifier: string;
  redirectUri: string;
  createdAt: number;
  returnTo?: string;
}

export function saveHolosOAuthTx(tx: HolosOAuthTx) {
  const normalized: HolosOAuthTx = {
    ...tx,
    returnTo:
      tx.returnTo ??
      (typeof window !== 'undefined' && !window.location.pathname.startsWith('/oauth/')
        ? `${window.location.pathname}${window.location.search}${window.location.hash}`
        : '/'),
  };
  const payload = JSON.stringify(normalized);
  try {
    localStorage.setItem(STORAGE_HOLOS_TX_KEY, payload);
  } catch {
    // ignore storage errors
  }
  try {
    sessionStorage.setItem(STORAGE_HOLOS_TX_KEY, payload);
  } catch {
    // ignore storage errors
  }
}

export function peekHolosOAuthTx(): HolosOAuthTx | null {
  try {
    const raw = localStorage.getItem(STORAGE_HOLOS_TX_KEY) || sessionStorage.getItem(STORAGE_HOLOS_TX_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HolosOAuthTx;
    if (!parsed?.state || Date.now() - Number(parsed.createdAt || 0) > 15 * 60 * 1000) {
      clearHolosOAuthTx();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearHolosOAuthTx() {
  try {
    localStorage.removeItem(STORAGE_HOLOS_TX_KEY);
  } catch {
    // ignore
  }
  try {
    sessionStorage.removeItem(STORAGE_HOLOS_TX_KEY);
  } catch {
    // ignore
  }
}

export function resolveWebOAuthRedirectUri(): string {
  return `${window.location.origin}/oauth/callback`;
}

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
  // When loaded directly on port 4005 (decoupled Web), API server sits on port 4006.
  if ((protocol === 'http:' || protocol === 'https:') && port === '4005' && hostname) {
    return `${protocol}//${hostname}:4006`;
  }
  // When loaded directly from deployed Web/Server (e.g. https://logos.lmliheng.work, 64.83.0.75:4006, or 127.0.0.1:4006)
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
  profile_id?: string;
  provider?: string;
  base_url?: string;
  api_key?: string;
  api_key_set?: boolean;
  api_key_masked?: string;
  model?: string;
  thinking_level?: string;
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

export function loadModelLibraryPrefs(serverPrefs?: Record<string, any> | null, uid = activeAccountId): ModelLibraryProfile[] {
  return loadModelLibraryRaw(serverPrefs, uid, getSavedUserLLM(uid));
}

export function saveLocalModelLibraryPrefs(libs: ModelLibraryProfile[], uid = activeAccountId): ModelLibraryProfile[] {
  return saveModelLibraryRaw(libs, uid);
}

export function loadFeatureModelRoutesPrefs(serverPrefs?: Record<string, any> | null, uid = activeAccountId): FeatureModelRoutes {
  return loadFeatureRoutesRaw(serverPrefs, uid);
}

export function saveLocalFeatureModelRoutesPrefs(routes: FeatureModelRoutes, uid = activeAccountId): FeatureModelRoutes {
  return saveFeatureRoutesRaw(routes, uid);
}

export function resolveLLMForFeature(
  featureKey?: FeatureModelKey,
  adhoc?: FeatureModelRoute | null,
  uid = activeAccountId,
): LocalLLMConfig | null {
  const legacy = getSavedUserLLM(uid);
  const libs = loadModelLibraryPrefs(null, uid);
  const featureRoutes = loadFeatureModelRoutesPrefs(null, uid);
  const featureRoute = featureKey ? featureRoutes[featureKey] : undefined;

  const targetProfileId = adhoc?.profile_id || featureRoute?.profile_id || '';
  const profile = (targetProfileId ? libs.find((x) => x.id === targetProfileId) : undefined) || getDefaultProfileFromList(libs);

  const model = (adhoc?.model || (!adhoc?.profile_id ? featureRoute?.model : '') || profile?.model || legacy?.model || '').trim();
  const thinking_level = normalizeThinkingLevel(
    adhoc?.thinking_level || (!adhoc?.profile_id ? featureRoute?.thinking_level : '') || profile?.thinking_level || legacy?.thinking_level || 'auto',
  );

  if (!profile && !legacy) return null;
  return {
    ...(profile?.id ? { profile_id: profile.id } : {}),
    provider: profile?.provider || legacy?.provider,
    base_url: profile?.base_url || legacy?.base_url,
    ...(profile?.api_key ? { api_key: profile.api_key } : legacy?.api_key ? { api_key: legacy.api_key } : {}),
    ...(profile?.api_key_set !== undefined ? { api_key_set: profile.api_key_set } : {}),
    ...(profile?.api_key_masked ? { api_key_masked: profile.api_key_masked } : {}),
    model,
    thinking_level,
    default_policy: legacy?.default_policy || 'ask_always',
  };
}

export const DEFAULT_LINGUISTICS_PREFS: UserLinguisticsPrefs = {
  translate_mode: 'free',
  translate_free_provider: 'auto',
  translate_display: 'bubble',
  translate_target_lang: 'auto',
  phonetic_display: 'bubble',
  phonetic_cn_style: 'symbol',
  phonetic_en_oov_ai: false,
  tts_engine: 'system',
  tts_voice: '',
  tts_ai_voice: 'alloy',
  tts_rate: 1.0,
  tts_pitch: 1.0,
  tts_skip_code: true,
};

function scopedLingPrefsKey(uid = activeAccountId): string {
  return storagePrefix(uid ? `logos_ling_prefs_v1_u_${uid}` : 'logos_ling_prefs_v1_guest');
}

export function loadUserLinguisticsPrefs(serverPrefs?: Record<string, any> | null, uid = activeAccountId): UserLinguisticsPrefs {
  let local: Partial<UserLinguisticsPrefs> = {};
  try {
    const raw = localStorage.getItem(scopedLingPrefsKey(uid));
    if (raw) local = JSON.parse(raw);
  } catch {
    // ignore storage parse failure
  }
  const merged = { ...DEFAULT_LINGUISTICS_PREFS, ...local };
  if (serverPrefs && typeof serverPrefs === 'object') {
    for (const k of Object.keys(DEFAULT_LINGUISTICS_PREFS) as (keyof UserLinguisticsPrefs)[]) {
      if (serverPrefs[k] !== undefined && serverPrefs[k] !== null) {
        (merged as any)[k] = serverPrefs[k];
      }
    }
  }
  return merged;
}

export function saveLocalLinguisticsPrefs(prefs: Partial<UserLinguisticsPrefs>, uid = activeAccountId): UserLinguisticsPrefs {
  const cur = loadUserLinguisticsPrefs(null, uid);
  const next = { ...cur, ...prefs };
  try {
    localStorage.setItem(scopedLingPrefsKey(uid), JSON.stringify(next));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-linguistics-prefs-changed', { detail: next }));
  }
  return next;
}

export const OPTIONAL_TOOL_KEYS: Array<keyof WorkbenchToolsConfig> = [
  'calculator',
  'planner',
  'scheduler',
  'infovault',
  'resume',
  'sage_quotes',
  'recorder',
  'quiz',
  'memory',
  'teaching',
  'collab',
];

export const DEFAULT_WORKBENCH_TOOLS: WorkbenchToolsConfig = IS_PORTABLE_EDITION
  ? {
      calculator: true,
      planner: true,
      scheduler: true,
      infovault: true,
      resume: true,
      sage_quotes: true,
      recorder: true,
      quiz: true,
      memory: true,
      teaching: false,
      collab: false,
    }
  : {
      calculator: false,
      planner: false,
      scheduler: false,
      infovault: false,
      resume: false,
      sage_quotes: false,
      recorder: false,
      quiz: false,
      memory: false,
      teaching: false,
      collab: false,
    };

export const PORTABLE_BUILTIN_CATALOG: ToolboxCatalogItem[] = [
  { id: 'doc_convert', name: '文档转换器', name_en: 'Doc Converter', category: 'core', description: '本地文档转换、图文混排编辑与 PDF 导出', description_en: 'Local document conversion and PDF export', version: '1.0.0', preset: true, uninstallable: false, installed: true, size_bytes: 0, package_available: true, doc_slug: 'logos_markdown', doc_title: 'Logos Markdown 完整语法与文档规范' },
  { id: 'diagram_render', name: '科学绘图', name_en: 'Scientific Diagrams', category: 'core', description: 'D2、物理电学、几何、函数图像与控制流图即时渲染', description_en: 'Instant D2, physics, circuits, geometry, 2D/3D plots & control diagrams', version: '1.0.0', preset: true, uninstallable: false, installed: true, size_bytes: 0, package_available: true, doc_slug: 'diagram_syntax', doc_title: 'Logos 科学绘图语法指南' },
  { id: 'meta_search', name: '聚合搜索', name_en: 'MetaSearch', category: 'core', description: '多引擎聚合检索（需外部网络环境）', description_en: 'Concurrent multi-engine search when connected', version: '1.0.0', preset: true, uninstallable: false, installed: true, size_bytes: 0, package_available: true },
  { id: 'calculator', name: '科学计算器', name_en: 'Scientific Calculator', category: 'science', description: '统一单页 LaTeX 计算引擎：融合物理单位与常数、微积分与方程 CAS、矩阵分析、统计回归、分步推导与绘图联动', description_en: 'Unified single-page LaTeX calculator: units/constants, CAS, matrices, stats, steps & plot linkage', version: '1.0.3', preset: false, uninstallable: true, installed: true, size_bytes: 0, package_available: true, doc_slug: 'calculator_guide', doc_title: '科学计算器、符号 CAS 与绘图联动指南' },
  { id: 'planner', name: '计划表', name_en: 'Planner', category: 'productivity', description: '使用 .plan.md 衍生格式混合笔记与日程，支持长文本计划说明、农历/节气/法定节假日日历视图与定时任务联动提醒', description_en: 'Mix Markdown notes with schedules in .plan.md files; long descriptions, rich lunar/solar-term/holiday calendar & Scheduler alerts', version: '1.1.0', preset: false, uninstallable: true, dependencies: ['scheduler'], installed: true, size_bytes: 0, package_available: true, doc_slug: 'planner_spec', doc_title: '计划表 (.plan.md) 规范与语法指南' },
  { id: 'scheduler', name: '定时任务', name_en: 'Scheduled Tasks', category: 'automation', description: '时间与事件触发器、后台独立运行提醒、响铃与自动执行工作流', description_en: 'Time & task triggers with persistent alerts, ringtones and workflows', version: '1.0.1', preset: false, uninstallable: true, installed: true, size_bytes: 0, package_available: true },
  { id: 'infovault', name: '信息匣', name_en: 'InfoVault', category: 'productivity', description: '安全管理个人资料、证件卡片与证书奖项，支持 AI 识图填表、预设条目、透视扫描矫正、移动端横屏全图、浏览快拷与格式化文档填充', description_en: 'Secure personal info, cards/IDs, AI OCR auto-fill, presets, perspective document scanner, mobile landscape viewer & auto-fill', version: '1.2.0', preset: false, uninstallable: true, installed: true, size_bytes: 0, package_available: true },
  { id: 'resume', name: '格式化文档', name_en: 'Formatted Docs', category: 'productivity', description: '专用 .fdoc.md 独立格式：内置简历、电子发票、荣誉证书、证件卡片与正式函件模板，支持 vault:// 即时提示与固定版面 PDF 导出', description_en: 'Dedicated .fdoc.md DSL with presets, adaptive editor panel, vault:// autocomplete & fixed-layout PDF export', version: '1.3.1', preset: false, uninstallable: true, installed: true, size_bytes: 0, package_available: true, doc_slug: 'fdoc_spec', doc_title: '格式化文档 (.fdoc.md) 协议规范与版式指南' },
  { id: 'sage_quotes', name: '智者知明', name_en: 'Sage Quotes', category: 'learning', description: '专用 .quotes.md 语录格式：支持文本、可选语音与图像（支持 vault:// 内部链接即时提示）、跟随应用深浅主题配色、沉浸播放浏览与精美卡片编辑', description_en: 'Dedicated .quotes.md format for curated quotes with optional audio/image (vault:// autocomplete), app-theme sync & immersive playback', version: '1.3.0', preset: false, uninstallable: true, installed: true, size_bytes: 0, package_available: true, doc_slug: 'quotes_spec', doc_title: '智者知明 (.quotes.md) 语录格式规范' },
  { id: 'recorder', name: '旁听者', name_en: 'Bystander', category: 'productivity', description: '实时旁听系统声音或麦克风，支持双 AI 独立配置（音频处理 AI + 翻译/回答语言 AI）、接口动态拉取音频模型列表、多角色音色区分、同步流式 AI 回答与可选录音存档', description_en: 'Live listener with dual AI config, dynamic API model list fetching, speaker diarization, streaming AI Q&A & optional recording', version: '1.5.0', preset: false, uninstallable: true, installed: true, size_bytes: 0, package_available: true },
  { id: 'quiz', name: '互动测验', name_en: 'Interactive Quiz', category: 'learning', description: '多题型互动测验练习、即时批改、AI 解析与页面清空', description_en: 'Multi-type interactive quizzes with instant grading, AI review & quick clear', version: '1.0.3', preset: false, uninstallable: true, installed: true, size_bytes: 0, package_available: true, doc_slug: 'quiz_spec', doc_title: '互动测验 Markdown 出题规范' },
  { id: 'memory', name: '词汇记忆', name_en: 'Vocabulary Memory', category: 'learning', description: '多列词表、艾宾浩斯遗忘曲线、专用键盘、专注模式与词典查询', description_en: 'Spaced-repetition vocabulary decks, focus mode & Oxford/Collins lookup', version: '1.0.2', preset: false, uninstallable: true, installed: true, size_bytes: 0, package_available: true, doc_slug: 'memory_spec', doc_title: '词汇记忆多列词表规范与曲线说明' },
];

function scopedWorkbenchToolsKey(uid = activeAccountId): string {
  return storagePrefix(uid ? `logos_workbench_tools_v2_u_${uid}` : 'logos_workbench_tools_v2_guest');
}

export function workbenchFromInstalledIDs(ids: string[]): WorkbenchToolsConfig {
  const set = new Set((ids || []).map((x) => String(x || '').toLowerCase().trim()));
  return {
    calculator: set.has('calculator'),
    planner: set.has('planner'),
    scheduler: set.has('scheduler'),
    infovault: set.has('infovault'),
    resume: set.has('resume'),
    sage_quotes: set.has('sage_quotes'),
    recorder: set.has('recorder'),
    quiz: set.has('quiz'),
    memory: set.has('memory'),
    teaching: IS_PORTABLE_EDITION ? false : set.has('teaching'),
    collab: IS_PORTABLE_EDITION ? false : set.has('collab'),
  };
}

export function workbenchToInstalledIDs(tools: Partial<WorkbenchToolsConfig>): string[] {
  return OPTIONAL_TOOL_KEYS.filter((k) => Boolean(tools[k]));
}

export function loadWorkbenchToolsPrefs(serverPrefs?: Record<string, any> | null, uid = activeAccountId): WorkbenchToolsConfig {
  let local: Partial<WorkbenchToolsConfig> = {};
  try {
    const raw = localStorage.getItem(scopedWorkbenchToolsKey(uid));
    if (raw) local = JSON.parse(raw);
  } catch {
    // ignore storage parse error
  }
  const merged: WorkbenchToolsConfig = { ...DEFAULT_WORKBENCH_TOOLS };
  for (const k of OPTIONAL_TOOL_KEYS) {
    if (typeof local[k] === 'boolean') merged[k] = Boolean(local[k]);
  }

  if (serverPrefs && typeof serverPrefs === 'object') {
    if (Array.isArray(serverPrefs.installed_tools)) {
      const fromList = workbenchFromInstalledIDs(serverPrefs.installed_tools as string[]);
      for (const k of OPTIONAL_TOOL_KEYS) merged[k] = fromList[k];
    } else if (serverPrefs.workbench_tools && typeof serverPrefs.workbench_tools === 'object') {
      const srvObj = serverPrefs.workbench_tools as Record<string, unknown>;
      for (const k of OPTIONAL_TOOL_KEYS) {
        if (typeof srvObj[k] === 'boolean') merged[k] = Boolean(srvObj[k]);
      }
    }
  }
  if (IS_PORTABLE_EDITION) {
    merged.teaching = false;
    merged.collab = false;
  }
  return merged;
}

export function saveLocalWorkbenchToolsPrefs(tools: Partial<WorkbenchToolsConfig>, uid = activeAccountId): WorkbenchToolsConfig {
  const cur = loadWorkbenchToolsPrefs(null, uid);
  const next: WorkbenchToolsConfig = { ...cur };
  for (const k of OPTIONAL_TOOL_KEYS) {
    if (typeof tools[k] === 'boolean') next[k] = Boolean(tools[k]);
  }
  if (IS_PORTABLE_EDITION) {
    next.teaching = false;
    next.collab = false;
  }
  try {
    localStorage.setItem(scopedWorkbenchToolsKey(uid), JSON.stringify(next));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-workbench-tools-changed', { detail: next }));
  }
  return next;
}

export const DEFAULT_ARCHIVE_POLICY: ArchivePolicy = {
  allow_search: false,
  allow_reference: false,
  allow_read_edit: false,
  allow_tools: false,
};

function scopedArchivePolicyKey(uid = activeAccountId): string {
  return storagePrefix(uid ? `logos_archive_policy_v1_u_${uid}` : 'logos_archive_policy_v1_guest');
}

export function loadArchivePolicyPrefs(serverPrefs?: Record<string, any> | null, uid = activeAccountId): ArchivePolicy {
  let local: Partial<ArchivePolicy> = {};
  try {
    const raw = localStorage.getItem(scopedArchivePolicyKey(uid));
    if (raw) local = JSON.parse(raw);
  } catch {}
  const merged: ArchivePolicy = { ...DEFAULT_ARCHIVE_POLICY };
  if (typeof local.allow_search === 'boolean') merged.allow_search = local.allow_search;
  if (typeof local.allow_reference === 'boolean') merged.allow_reference = local.allow_reference;
  if (typeof local.allow_read_edit === 'boolean') merged.allow_read_edit = local.allow_read_edit;
  if (typeof local.allow_tools === 'boolean') merged.allow_tools = local.allow_tools;

  const srvObj = serverPrefs && typeof serverPrefs === 'object' ? serverPrefs.archive_policy : null;
  if (srvObj && typeof srvObj === 'object') {
    if (typeof srvObj.allow_search === 'boolean') merged.allow_search = srvObj.allow_search;
    if (typeof srvObj.allow_reference === 'boolean') merged.allow_reference = srvObj.allow_reference;
    if (typeof srvObj.allow_read_edit === 'boolean') merged.allow_read_edit = srvObj.allow_read_edit;
    if (typeof srvObj.allow_tools === 'boolean') merged.allow_tools = srvObj.allow_tools;
  }
  if (typeof window !== 'undefined' && window.go?.main?.App?.LocalSetArchivePolicy) {
    void window.go.main.App.LocalSetArchivePolicy(
      merged.allow_search,
      merged.allow_reference,
      merged.allow_read_edit,
      merged.allow_tools,
    ).catch(() => {});
  }
  return merged;
}

export function saveLocalArchivePolicyPrefs(pol: Partial<ArchivePolicy>, uid = activeAccountId): ArchivePolicy {
  const cur = loadArchivePolicyPrefs(null, uid);
  const next: ArchivePolicy = {
    allow_search: typeof pol.allow_search === 'boolean' ? pol.allow_search : cur.allow_search,
    allow_reference: typeof pol.allow_reference === 'boolean' ? pol.allow_reference : cur.allow_reference,
    allow_read_edit: typeof pol.allow_read_edit === 'boolean' ? pol.allow_read_edit : cur.allow_read_edit,
    allow_tools: typeof pol.allow_tools === 'boolean' ? pol.allow_tools : cur.allow_tools,
  };
  try {
    localStorage.setItem(scopedArchivePolicyKey(uid), JSON.stringify(next));
  } catch {}
  if (typeof window !== 'undefined') {
    if (window.go?.main?.App?.LocalSetArchivePolicy) {
      void window.go.main.App.LocalSetArchivePolicy(
        next.allow_search,
        next.allow_reference,
        next.allow_read_edit,
        next.allow_tools,
      ).catch(() => {});
    }
    window.dispatchEvent(new CustomEvent('logos-archive-policy-changed', { detail: next }));
  }
  return next;
}

export const DEFAULT_READING_PREFS: ReadingPrefs = {
  immersive_enabled: true,
  words_per_minute: 380,
};

export function isMobileViewportOrDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.LogosAndroidBridge ||
    window.innerWidth <= 900 ||
    window.matchMedia?.('(pointer: coarse)').matches ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''),
  );
}

export function sanitizeReadingWPM(raw: any): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_READING_PREFS.words_per_minute;
  return Math.max(50, Math.min(5000, n));
}

function scopedReadingPrefsKey(uid = activeAccountId): string {
  return storagePrefix(uid ? `logos_reading_prefs_v1_u_${uid}` : 'logos_reading_prefs_v1_guest');
}

export function loadReadingPrefs(serverPrefs?: Record<string, any> | null, uid = activeAccountId): ReadingPrefs {
  let local: Partial<ReadingPrefs> = {};
  try {
    const raw = localStorage.getItem(scopedReadingPrefsKey(uid));
    if (raw) {
      local = JSON.parse(raw) || {};
    }
  } catch {}
  const merged: ReadingPrefs = { ...DEFAULT_READING_PREFS };
  if (typeof local.immersive_enabled === 'boolean') {
    merged.immersive_enabled = local.immersive_enabled;
  }
  if (typeof local.words_per_minute === 'number') {
    merged.words_per_minute = sanitizeReadingWPM(local.words_per_minute);
  }
  const srvImm =
    serverPrefs && typeof serverPrefs === 'object'
      ? serverPrefs.immersive_reading || serverPrefs.reading
      : null;
  if (srvImm && typeof srvImm === 'object') {
    if (typeof srvImm.enabled === 'boolean') {
      merged.immersive_enabled = srvImm.enabled;
    } else if (typeof srvImm.immersive_enabled === 'boolean') {
      merged.immersive_enabled = srvImm.immersive_enabled;
    }
    if (typeof srvImm.words_per_minute === 'number') {
      merged.words_per_minute = sanitizeReadingWPM(srvImm.words_per_minute);
    }
  }
  return merged;
}

export function saveLocalReadingPrefs(
  rp: Partial<ReadingPrefs> & { enabled?: boolean },
  uid = activeAccountId,
): ReadingPrefs {
  const cur = loadReadingPrefs(null, uid);
  const nextVal =
    typeof rp.immersive_enabled === 'boolean'
      ? rp.immersive_enabled
      : typeof rp.enabled === 'boolean'
      ? rp.enabled
      : cur.immersive_enabled;
  const nextWPM =
    typeof rp.words_per_minute === 'number'
      ? sanitizeReadingWPM(rp.words_per_minute)
      : cur.words_per_minute;
  const next: ReadingPrefs = {
    immersive_enabled: nextVal,
    words_per_minute: nextWPM,
  };
  try {
    localStorage.setItem(scopedReadingPrefsKey(uid), JSON.stringify(next));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-reading-prefs-changed', { detail: next }));
  }
  return next;
}

function scopedAssistantPromptKey(uid = activeAccountId): string {
  return storagePrefix(uid ? `logos_assistant_global_prompt_v1_u_${uid}` : 'logos_assistant_global_prompt_v1_guest');
}

export function loadAssistantGlobalPrompt(serverPrefs?: Record<string, any> | null, uid = activeAccountId): string {
  let local = '';
  try {
    local = localStorage.getItem(scopedAssistantPromptKey(uid)) || '';
  } catch {}
  if (serverPrefs && typeof serverPrefs.assistant_global_prompt === 'string') {
    return serverPrefs.assistant_global_prompt;
  }
  return local;
}

export function saveLocalAssistantGlobalPrompt(prompt: string, uid = activeAccountId): string {
  try {
    localStorage.setItem(scopedAssistantPromptKey(uid), prompt);
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-assistant-rules-changed', { detail: { prompt } }));
  }
  return prompt;
}

function scopedAssistantSkillsKey(uid = activeAccountId): string {
  return storagePrefix(uid ? `logos_assistant_skills_v1_u_${uid}` : 'logos_assistant_skills_v1_guest');
}

export function loadAssistantSkills(serverPrefs?: Record<string, any> | null, uid = activeAccountId): AssistantSkill[] {
  let list: AssistantSkill[] = [];
  try {
    const raw = localStorage.getItem(scopedAssistantSkillsKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch {}
  if (serverPrefs && Array.isArray(serverPrefs.assistant_skills)) {
    list = serverPrefs.assistant_skills;
  }
  return list.filter((x) => x && typeof x === 'object' && x.name);
}

export function saveLocalAssistantSkills(skills: AssistantSkill[], uid = activeAccountId): AssistantSkill[] {
  try {
    localStorage.setItem(scopedAssistantSkillsKey(uid), JSON.stringify(skills));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-assistant-skills-changed', { detail: skills }));
  }
  return skills;
}

export function parseSkillFileToItems(filename: string, rawText: string): AssistantSkill[] {
  const trimmed = (rawText || '').trim();
  const baseName = filename.replace(/\.(md|markdown|json|txt)$/i, '').trim() || 'custom-skill';
  if (filename.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      return arr
        .filter((x) => x && typeof x === 'object')
        .map((x: any, idx: number) => ({
          id: String(x.id || `sk_${Date.now()}_${idx}`),
          name: String(x.name || baseName).trim(),
          command: String(x.command || x.name || baseName).trim().replace(/^\/+/, '').replace(/\s+/g, '-').toLowerCase(),
          description: String(x.description || '').trim(),
          prompt: String(x.prompt || x.content || '').trim(),
          enabled: x.enabled !== false,
          updated_at: new Date().toISOString(),
        }));
    } catch {}
  }
  let name = baseName;
  let description = '';
  let command = baseName.replace(/\s+/g, '-').toLowerCase();
  let body = trimmed;
  const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(trimmed);
  if (fmMatch) {
    const yaml = fmMatch[1];
    body = fmMatch[2].trim();
    for (const line of yaml.split(/\r?\n/)) {
      const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.+)$/.exec(line.trim());
      if (!kv) continue;
      const k = kv[1].toLowerCase();
      const v = kv[2].replace(/^['"]|['"]$/g, '').trim();
      if (k === 'name' && v) name = v;
      if (k === 'description' && v) description = v;
      if ((k === 'command' || k === 'trigger' || k === 'slash') && v) {
        command = v.replace(/^\/+/, '').replace(/\s+/g, '-').toLowerCase();
      }
    }
    if (!/^(command|trigger|slash)\s*:/im.test(yaml) && name) {
      command = name.replace(/\s+/g, '-').toLowerCase();
    }
  }
  if (!description) {
    const firstLine = body.split(/\r?\n/).find((l) => l.trim() && !l.trim().startsWith('#')) || '';
    description = firstLine.trim().slice(0, 80) || name;
  }
  return [
    {
      id: `sk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      command: command || `skill-${Date.now()}`,
      description,
      prompt: body || trimmed,
      enabled: true,
      updated_at: new Date().toISOString(),
    },
  ];
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationSettings = {
  enabled: true,
  assistant_done: true,
  friend_messages: true,
  background_run: true,
};

function scopedNotificationPrefsKey(uid = activeAccountId): string {
  return storagePrefix(uid ? `logos_notification_prefs_v1_u_${uid}` : 'logos_notification_prefs_v1_guest');
}

export function loadNotificationPrefs(serverPrefs?: Record<string, any> | null, uid = activeAccountId): NotificationSettings {
  let local: Partial<NotificationSettings> = {};
  try {
    const raw = localStorage.getItem(scopedNotificationPrefsKey(uid));
    if (raw) local = JSON.parse(raw);
  } catch {
    // ignore
  }
  const merged: NotificationSettings = { ...DEFAULT_NOTIFICATION_PREFS };
  if (typeof local.enabled === 'boolean') merged.enabled = local.enabled;
  if (typeof local.assistant_done === 'boolean') merged.assistant_done = local.assistant_done;
  if (typeof local.friend_messages === 'boolean') merged.friend_messages = local.friend_messages;
  if (typeof local.background_run === 'boolean') merged.background_run = local.background_run;

  const srvObj = serverPrefs && typeof serverPrefs === 'object' ? serverPrefs.notifications : null;
  if (srvObj && typeof srvObj === 'object') {
    if (typeof srvObj.enabled === 'boolean') merged.enabled = srvObj.enabled;
    if (typeof srvObj.assistant_done === 'boolean') merged.assistant_done = srvObj.assistant_done;
    if (typeof srvObj.friend_messages === 'boolean') merged.friend_messages = srvObj.friend_messages;
    if (typeof srvObj.background_run === 'boolean') merged.background_run = srvObj.background_run;
  }
  return merged;
}

export function saveLocalNotificationPrefs(prefs: Partial<NotificationSettings>, uid = activeAccountId): NotificationSettings {
  const cur = loadNotificationPrefs(null, uid);
  const next: NotificationSettings = {
    enabled: typeof prefs.enabled === 'boolean' ? prefs.enabled : cur.enabled,
    assistant_done: typeof prefs.assistant_done === 'boolean' ? prefs.assistant_done : cur.assistant_done,
    friend_messages: typeof prefs.friend_messages === 'boolean' ? prefs.friend_messages : cur.friend_messages,
    background_run: typeof prefs.background_run === 'boolean' ? prefs.background_run : cur.background_run,
  };
  try {
    localStorage.setItem(scopedNotificationPrefsKey(uid), JSON.stringify(next));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-notification-prefs-changed', { detail: next }));
  }
  return next;
}

export const ALL_METASEARCH_ENGINES: Array<{ id: string; label: string; group: string; default_url?: string }> = [
  { id: 'searxng', label: 'SearXNG 实例', group: '聚合节点' },
  { id: 'bing', label: 'Bing 网页', group: '通用检索' },
  { id: 'baidu', label: '百度搜索', group: '通用检索' },
  { id: 'sogou', label: '搜狗搜索', group: '通用检索' },
  { id: 'wikipedia', label: 'Wikipedia 百科', group: '知识百科' },
  { id: 'github', label: 'GitHub 开源仓库', group: '代码技术' },
  { id: 'openalex', label: 'OpenAlex 学术', group: '学术论文' },
  { id: 'arxiv', label: 'arXiv 预印本', group: '学术论文' },
];

const METASEARCH_LABEL_EN: Record<string, string> = {
  'SearXNG 实例': 'SearXNG Instance',
  'Bing 网页': 'Bing Web',
  '百度搜索': 'Baidu Search',
  '搜狗搜索': 'Sogou Search',
  'Wikipedia 百科': 'Wikipedia',
  'GitHub 开源仓库': 'GitHub Repos',
  'OpenAlex 学术': 'OpenAlex Scholar',
  'arXiv 预印本': 'arXiv Preprints',
  '聚合节点': 'Aggregator Node',
  '通用检索': 'General Web',
  '知识百科': 'Encyclopedia',
  '代码技术': 'Code & Tech',
  '学术论文': 'Academic Papers',
  '全引擎聚合': 'All Engines',
  '通用网页检索': 'General Web Search',
  '学术论文与百科': 'Academic & Wiki',
  'GitHub 与技术': 'GitHub & Tech',
};

export function localizeMetaSearchLabel(raw: string): string {
  const s = (raw || '').trim();
  const en = METASEARCH_LABEL_EN[s];
  return en ? translateText(s, en) : raw;
}

export const DEFAULT_METASEARCH_ENGINE_SPECS: MetaSearchEngineSpec[] = ALL_METASEARCH_ENGINES.map((e) => ({
  id: e.id,
  name: e.label,
  group: e.group,
  kind: 'builtin',
  enabled: true,
  builtin: true,
}));

export const DEFAULT_METASEARCH_PRESETS: MetaSearchPresetSpec[] = [
  { id: 'all', name: '全引擎聚合', engines: ALL_METASEARCH_ENGINES.map((e) => e.id), limit: 12 },
  { id: 'web', name: '通用网页检索', engines: ['searxng', 'bing', 'baidu', 'sogou', 'wikipedia'], limit: 12 },
  { id: 'academic', name: '学术论文与百科', engines: ['openalex', 'arxiv', 'wikipedia'], limit: 12 },
  { id: 'code', name: 'GitHub 与技术', engines: ['github', 'bing', 'searxng'], limit: 12 },
];

const METASEARCH_ID_RE = /^[a-z0-9_-]{1,48}$/;

export function getEffectiveMetaSearchEngines(prefs?: Partial<MetaSearchPrefs> | null): MetaSearchEngineSpec[] {
  if (prefs?.custom_engines && Array.isArray(prefs.custom_engines) && prefs.custom_engines.length > 0) {
    return prefs.custom_engines.map((e) => ({ ...e }));
  }
  const enabledSet = new Set((prefs?.enabled_engines || ALL_METASEARCH_ENGINES.map((x) => x.id)).map((x) => x.toLowerCase()));
  return DEFAULT_METASEARCH_ENGINE_SPECS.map((e) => ({
    ...e,
    enabled: enabledSet.has(e.id),
  }));
}

export function getEffectiveMetaSearchPresets(prefs?: Partial<MetaSearchPrefs> | null): MetaSearchPresetSpec[] {
  if (prefs?.presets && Array.isArray(prefs.presets) && prefs.presets.length > 0) {
    return prefs.presets.map((p) => ({ ...p, engines: [...(p.engines || [])] }));
  }
  return DEFAULT_METASEARCH_PRESETS.map((p) => ({ ...p, engines: [...p.engines] }));
}

export const DEFAULT_METASEARCH_PREFS: MetaSearchPrefs = {
  enabled_engines: ALL_METASEARCH_ENGINES.map((e) => e.id),
  default_preset: 'all',
  default_limit: 12,
  searxng_url: '',
};

function scopedMetaSearchPrefsKey(uid = activeAccountId): string {
  return storagePrefix(uid ? `logos_metasearch_prefs_v1_u_${uid}` : 'logos_metasearch_prefs_v1_guest');
}

function normalizeMetaSearchRaw(raw: any, base: MetaSearchPrefs): MetaSearchPrefs {
  if (!raw || typeof raw !== 'object') return base;
  const next: MetaSearchPrefs = {
    ...base,
    enabled_engines: [...base.enabled_engines],
    ...(base.custom_engines ? { custom_engines: base.custom_engines.map((e) => ({ ...e })) } : {}),
    ...(base.presets ? { presets: base.presets.map((p) => ({ ...p, engines: [...p.engines] })) } : {}),
  };

  const allowedSet = new Set<string>(ALL_METASEARCH_ENGINES.map((e) => e.id));
  if (Array.isArray(raw.custom_engines) && raw.custom_engines.length > 0) {
    const cleanedCustom: MetaSearchEngineSpec[] = [];
    const seen = new Set<string>();
    for (const item of raw.custom_engines) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id || '').trim().toLowerCase();
      if (!METASEARCH_ID_RE.test(id) || seen.has(id)) continue;
      seen.add(id);
      allowedSet.add(id);
      const rawKind = String(item.kind || (item.builtin ? 'builtin' : 'html_generic')).trim().toLowerCase();
      const kind = (['builtin', 'searxng', 'json_api', 'rss', 'html_generic'].includes(rawKind)
        ? rawKind
        : 'html_generic') as MetaSearchEngineSpec['kind'];
      cleanedCustom.push({
        id,
        name: String(item.name || id).trim() || id,
        group: String(item.group || '').trim(),
        kind,
        url_template: String(item.url_template || '').trim(),
        enabled: item.enabled !== false,
        builtin: Boolean(item.builtin),
        json_results_path: String(item.json_results_path || '').trim() || undefined,
        json_title_field: String(item.json_title_field || '').trim() || undefined,
        json_url_field: String(item.json_url_field || '').trim() || undefined,
        json_snippet_field: String(item.json_snippet_field || '').trim() || undefined,
      });
    }
    if (cleanedCustom.length > 0) {
      next.custom_engines = cleanedCustom;
      next.enabled_engines = cleanedCustom.filter((e) => e.enabled).map((e) => e.id);
    }
  } else if (next.custom_engines) {
    for (const ce of next.custom_engines) allowedSet.add(ce.id);
  }

  if (Array.isArray(raw.enabled_engines)) {
    const cleaned = Array.from(
      new Set<string>(
        raw.enabled_engines
          .map((x: unknown) => String(x || '').trim().toLowerCase())
          .filter((x: string) => METASEARCH_ID_RE.test(x) && allowedSet.has(x)),
      ),
    );
    if (cleaned.length > 0) {
      next.enabled_engines = cleaned;
    }
  }

  if (Array.isArray(raw.presets) && raw.presets.length > 0) {
    const cleanedPresets: MetaSearchPresetSpec[] = [];
    const seenP = new Set<string>();
    for (const item of raw.presets) {
      if (!item || typeof item !== 'object') continue;
      const pid = String(item.id || '').trim().toLowerCase();
      if (!METASEARCH_ID_RE.test(pid) || seenP.has(pid)) continue;
      seenP.add(pid);
      const engList = Array.isArray(item.engines)
        ? Array.from(
            new Set<string>(
              item.engines
                .map((x: unknown) => String(x || '').trim().toLowerCase())
                .filter((x: string) => METASEARCH_ID_RE.test(x)),
            ),
          )
        : [];
      const plim = Number(item.limit);
      cleanedPresets.push({
        id: pid,
        name: String(item.name || pid).trim() || pid,
        engines: engList,
        limit: Number.isFinite(plim) && plim >= 1 && plim <= 50 ? Math.round(plim) : undefined,
      });
    }
    if (cleanedPresets.length > 0) {
      next.presets = cleanedPresets;
    }
  }

  if (typeof raw.default_preset === 'string') {
    const p = raw.default_preset.trim().toLowerCase();
    if (METASEARCH_ID_RE.test(p)) {
      next.default_preset = p;
    }
  }
  const lim = Number(raw.default_limit);
  if (Number.isFinite(lim) && lim >= 1 && lim <= 50) {
    next.default_limit = Math.round(lim);
  }
  if (typeof raw.searxng_url === 'string') {
    next.searxng_url = raw.searxng_url.trim().replace(/\/+$/, '');
  }
  return next;
}

export function loadMetaSearchPrefs(serverPrefs?: Record<string, any> | null, uid = activeAccountId): MetaSearchPrefs {
  let merged: MetaSearchPrefs = { ...DEFAULT_METASEARCH_PREFS, enabled_engines: [...DEFAULT_METASEARCH_PREFS.enabled_engines] };
  try {
    const raw = localStorage.getItem(scopedMetaSearchPrefsKey(uid));
    if (raw) {
      merged = normalizeMetaSearchRaw(JSON.parse(raw), merged);
    }
  } catch {
    // ignore storage parse error
  }
  const srvObj = serverPrefs && typeof serverPrefs === 'object' ? serverPrefs.metasearch : null;
  if (srvObj && typeof srvObj === 'object') {
    merged = normalizeMetaSearchRaw(srvObj, merged);
  }
  return merged;
}

export function saveLocalMetaSearchPrefs(prefs: Partial<MetaSearchPrefs>, uid = activeAccountId): MetaSearchPrefs {
  const cur = loadMetaSearchPrefs(null, uid);
  const next = normalizeMetaSearchRaw(prefs, cur);
  try {
    localStorage.setItem(scopedMetaSearchPrefsKey(uid), JSON.stringify(next));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-metasearch-prefs-changed', { detail: next }));
  }
  return next;
}

export function resolveArtifactUrl(relOrAbs: string, base = getDefaultServerUrl()): string {
  const raw = (relOrAbs || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || /^data:/i.test(raw)) return raw;
  const low = raw.toLowerCase();
  if (low.startsWith('vault://') || low.startsWith('logos-vault://')) {
    const prefixLen = low.startsWith('logos-vault://') ? 'logos-vault://'.length : 'vault://'.length;
    const rest = raw.slice(prefixLen).replace(/^\/+/, '');
    const slash = rest.indexOf('/');
    if (slash > 0) {
      const first = rest.slice(0, slash).toLowerCase();
      const scope: 'uploads' | 'artifacts' = first === 'artifacts' ? 'artifacts' : 'uploads';
      const rel = rest.slice(slash + 1);
      if (rel) return api.getCloudStorageDownloadUrl(scope, rel, false);
    }
    return '';
  }
  return base.replace(/\/+$/, '') + (raw.startsWith('/') ? '' : '/') + raw;
}

export function isAbortError(err: unknown): boolean {
  return !!err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'AbortError';
}

async function reqWithBase<T>(
  base: string,
  path: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<T> {
  const tok = getAuthToken();
  const headers: Record<string, string> = {
    ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    'X-Client-ID': getClientId(),
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (tok && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${tok}`;
  }
  const { timeoutMs = 15000, signal: callerSignal, ...fetchInit } = init || {};
  const ctrl = timeoutMs > 0 ? new AbortController() : null;
  let timer: number | undefined;
  let timedOut = false;
  let onCallerAbort: (() => void) | undefined;

  let effectiveSignal: AbortSignal | undefined = callerSignal || undefined;
  if (ctrl) {
    if (callerSignal) {
      if (callerSignal.aborted) {
        ctrl.abort(callerSignal.reason);
      } else {
        onCallerAbort = () => ctrl.abort(callerSignal.reason);
        callerSignal.addEventListener('abort', onCallerAbort, { once: true });
      }
    }
    timer = window.setTimeout(() => {
      timedOut = true;
      ctrl.abort(new DOMException('请求超时，请检查网络连接', 'TimeoutError'));
    }, timeoutMs);
    effectiveSignal = ctrl.signal;
  }

  try {
    const res = await fetch(`${base.replace(/\/+$/, '')}${path}`, {
      ...fetchInit,
      signal: effectiveSignal,
      headers,
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) {
      if (data?.maintenance && data?.status && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logos-server-maintenance', { detail: data.status }));
      }
      if (res.status === 423 || data?.locked) {
        throw new LogosLockError(
          data.error || '资源已设置密码锁定，请先输入密码解锁',
          data.lock || { target_type: 'doc', target_id: '', storage: 'cloud' },
        );
      }
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data as T;
  } catch (err: any) {
    if (timedOut) {
      const tErr = new Error('请求超时，请检查网络或稍后重试');
      tErr.name = 'TimeoutError';
      throw tErr;
    }
    throw err;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
    if (callerSignal && onCallerAbort) callerSignal.removeEventListener('abort', onCallerAbort);
  }
}

function req<T>(path: string, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
  return reqWithBase<T>(getDefaultServerUrl(), path, init);
}

async function consumeChatSSE(
  res: Response,
  onEvent: (evt: { type: string; data: any; seq?: number }) => void,
): Promise<void> {
  if (!res.ok || !res.body) {
    let errMsg = `连接失败: HTTP ${res.status}`;
    try {
      const j = await res.json();
      if (j?.maintenance && j?.status && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logos-server-maintenance', { detail: j.status }));
      }
      if (j?.error) errMsg = j.error;
    } catch {}
    throw new Error(errMsg);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let pendingId: number | undefined;

  const emitLine = (line: string) => {
    const trim = line.replace(/\r$/, '').trim();
    if (!trim) {
      pendingId = undefined;
      return;
    }
    if (trim.startsWith('id:')) {
      const n = Number(trim.slice(3).trim());
      if (Number.isFinite(n)) pendingId = n;
      return;
    }
    if (!trim.startsWith('data:')) return;
    const raw = trim.slice(5).trim();
    if (!raw || raw === '[DONE]') return;
    try {
      const parsed = JSON.parse(raw);
      if (pendingId !== undefined) parsed.seq = pendingId;
      onEvent(parsed);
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
}

export function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'X-Client-ID': getClientId() };
  const tok = getAuthToken();
  if (tok) headers['Authorization'] = `Bearer ${tok}`;
  return headers;
}

export async function saveBlobToDevice(blob: Blob, filename: string): Promise<{ savedPath?: string; cancelled?: boolean; filename: string }> {
  const cleanName = filename || 'logos_file';
  const mimeType = blob.type || 'application/octet-stream';
  const arrayBufToBase64 = (buf: ArrayBuffer): string => {
    const bytes = new Uint8Array(buf);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  };

  if (window.go?.main?.App?.WriteLocalFileBase64 && window.go?.main?.App?.ListLocalRoots) {
    const { pickDesktopSavePath } = await import('./utils/desktopFilePicker');
    const chosenPath = await pickDesktopSavePath(cleanName);
    if (!chosenPath) {
      return { cancelled: true, filename: cleanName };
    }
    const b64 = arrayBufToBase64(await blob.arrayBuffer());
    const writeRes = await window.go.main.App.WriteLocalFileBase64(chosenPath, b64);
    if (writeRes?.error) {
      throw new Error(String(writeRes.error));
    }
    return { savedPath: writeRes?.savedPath || chosenPath, filename: cleanName };
  }
  if (window.go?.main?.App?.SaveFileAndReveal) {
    const b64 = arrayBufToBase64(await blob.arrayBuffer());
    const savedPath = await window.go.main.App.SaveFileAndReveal(cleanName, b64);
    if (!savedPath) {
      return { cancelled: true, filename: cleanName };
    }
    return { savedPath, filename: cleanName };
  }
  if (window.LogosAndroidBridge?.downloadBase64File) {
    const b64 = arrayBufToBase64(await blob.arrayBuffer());
    const savedPath = window.LogosAndroidBridge.downloadBase64File(cleanName, mimeType, b64);
    return { savedPath, filename: cleanName };
  }
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = cleanName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  return { filename: cleanName };
}

export async function saveDataUrlToDevice(
  dataUrl: string,
  filename: string,
): Promise<{ savedPath?: string; cancelled?: boolean; filename: string }> {
  const resp = await fetch(dataUrl);
  const blob = await resp.blob();
  return saveBlobToDevice(blob, filename);
}

export async function saveTextToDevice(
  text: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8',
): Promise<{ savedPath?: string; cancelled?: boolean; filename: string }> {
  const blob = new Blob([text], { type: mimeType });
  return saveBlobToDevice(blob, filename);
}

export async function downloadUrlAsFile(url: string, fallbackFilename: string): Promise<{ savedPath?: string; cancelled?: boolean; filename: string }> {
  const res = await fetch(url, { headers: getAuthHeaders() });
  if (!res.ok) {
    let errBody: any = null;
    try {
      errBody = await res.json();
    } catch {}
    if (res.status === 423 || errBody?.locked) {
      throw new LogosLockError(
        errBody?.error || '资源已设置密码锁定，请先输入密码解锁',
        errBody?.lock || { target_type: 'vault', target_id: '', storage: 'cloud' },
      );
    }
    throw new Error(errBody?.error || `下载失败 (${res.status})`);
  }
  const cd = res.headers.get('Content-Disposition') || '';
  let filename = fallbackFilename;
  const m = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (m && m[1]) {
    try {
      filename = decodeURIComponent(m[1]);
    } catch {}
  }
  const blob = await res.blob();
  return saveBlobToDevice(blob, filename);
}

export async function handlePDFExportDelivery(res: { pdf_url: string; pdf_path?: string; filename?: string }): Promise<string> {
  const filename = res.filename || 'logos_export.pdf';
  const fullUrl = resolveArtifactUrl(res.pdf_url);

  if (window.go?.main?.App?.WriteLocalFileBase64 && window.go?.main?.App?.ListLocalRoots) {
    const { pickDesktopSavePath, arrayBufferToBase64 } = await import('./utils/desktopFilePicker');
    const chosenPath = await pickDesktopSavePath(filename, '选择 PDF 导出位置');
    if (!chosenPath) {
      return '已取消保存 PDF';
    }
    const resp = await fetch(fullUrl, { headers: getAuthHeaders() });
    const buf = await resp.arrayBuffer();
    const writeRes = await window.go.main.App.WriteLocalFileBase64(chosenPath, arrayBufferToBase64(buf));
    if (writeRes?.error) {
      throw new Error(String(writeRes.error));
    }
    return `已导出 PDF 至：${writeRes?.savedPath || chosenPath}`;
  }

  if (window.go?.main?.App?.SaveAndRevealPDF) {
    const resp = await fetch(fullUrl, { headers: getAuthHeaders() });
    const buf = await resp.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const localOut = await window.go.main.App.SaveAndRevealPDF(filename, btoa(binary));
    if (!localOut) {
      return '已取消保存 PDF';
    }
    return `已导出 PDF 至：${localOut}`;
  }

  const saved = await downloadUrlAsFile(fullUrl, filename);
  if (saved.cancelled) return '已取消保存 PDF';
  return saved.savedPath ? `已保存 PDF：${saved.savedPath}` : `已下载 PDF：${saved.filename}`;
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
  async fetchModels(baseUrl: string, apiKey: string, profileId?: string): Promise<LLMModelInfo[]> {
    const res = await req<{ models: LLMModelInfo[] }>('/api/llm/models', {
      method: 'POST',
      body: JSON.stringify({
        base_url: baseUrl,
        api_key: apiKey,
        ...(profileId ? { profile_id: profileId } : {}),
      }),
    });
    return res.models || [];
  },
  async checkModelBalance(params: {
    profileId?: string;
    provider?: string;
    baseUrl?: string;
    apiKey?: string;
  }): Promise<ModelBalanceInfo> {
    try {
      const res = await req<{ balance: ModelBalanceInfo }>('/api/llm/balance', {
        method: 'POST',
        body: JSON.stringify({
          ...(params.profileId ? { profile_id: params.profileId } : {}),
          ...(params.provider ? { provider: params.provider } : {}),
          ...(params.baseUrl ? { base_url: params.baseUrl } : {}),
          ...(params.apiKey ? { api_key: params.apiKey } : {}),
        }),
      });
      if (res.balance) return res.balance;
    } catch (err: any) {
      if (!IS_PORTABLE_EDITION) throw err;
    }
    const base = (params.baseUrl || '').trim().replace(/\/+$/, '');
    const key = (params.apiKey || '').trim();
    const prov = (params.provider || '').toLowerCase();
    const checkedAt = new Date().toISOString();
    if (!base || !key) {
      return {
        supported: false,
        provider: prov,
        available: false,
        message: translateText('请先填写 Base URL 与 API Key', 'Enter Base URL and API Key first'),
        checked_at: checkedAt,
      };
    }
    const root = base.replace(/\/v1$/i, '');
    const ep =
      prov === 'deepseek' || base.toLowerCase().includes('deepseek.com')
        ? `${root}/user/balance`
        : prov === 'kimi' || base.toLowerCase().includes('moonshot')
          ? `${root}/v1/users/me/balance`
          : `${root}/user/balance`;
    try {
      const r = await fetch(ep, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } });
      if (!r.ok) {
        return {
          supported: false,
          provider: prov,
          available: false,
          message: `HTTP ${r.status}`,
          checked_at: checkedAt,
        };
      }
      const d = (await r.json()) as any;
      if (Array.isArray(d?.balance_infos) && d.balance_infos.length > 0) {
        const first = d.balance_infos[0];
        return {
          supported: true,
          provider: prov,
          available: Boolean(d.is_available),
          currency: String(first.currency || ''),
          total: String(first.total_balance ?? ''),
          granted: String(first.granted_balance ?? ''),
          topped_up: String(first.topped_up_balance ?? ''),
          checked_at: checkedAt,
          infos: d.balance_infos,
        };
      }
      if (d?.data?.available_balance !== undefined) {
        return {
          supported: true,
          provider: prov,
          available: true,
          currency: 'CNY',
          total: String(d.data.available_balance),
          checked_at: checkedAt,
        };
      }
    } catch {
      // Fall through cleanly
    }
    return {
      supported: false,
      provider: prov,
      available: false,
      message: translateText('该平台暂未提供浏览器端直连余额查询接口', 'Balance endpoint unavailable for direct check'),
      checked_at: checkedAt,
    };
  },

  // Cloud Auth (Holos Unified OAuth2/OIDC SSO)
  async holosConfig(): Promise<HolosPublicConfig> {
    const res = await req<{ config: HolosPublicConfig }>('/api/auth/holos/config');
    return res.config;
  },
  async exchangeHolosCode(payload: {
    code: string;
    redirect_uri: string;
    code_verifier?: string;
    client_type?: string;
  }): Promise<{ token: string; user: CloudUser }> {
    const res = await req<{ token: string; user: CloudUser }>('/api/auth/holos/exchange', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 30000,
    });
    setAuthToken(res.token);
    setActiveAccountId(res.user?.id || '');
    return res;
  },
  async logoutCloud(): Promise<void> {
    try {
      if (getAuthToken()) {
        await req('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore offline logout failures
    } finally {
      setAuthToken('');
      setActiveAccountId('');
    }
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
    renameOnly = false,
  ): Promise<CloudStorageOverview> {
    const res = await req<{ storage: CloudStorageOverview }>('/api/auth/storage/files', {
      method: 'PATCH',
      body: JSON.stringify({
        scope,
        path,
        new_scope: newScope || scope,
        new_path: newPath,
        ...(renameOnly ? { rename_only: true } : {}),
      }),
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
    else q.set('client_id', getClientId());
    return `${getDefaultServerUrl()}/api/auth/storage/download?${q.toString()}`;
  },
  async previewFile(payload: {
    scope?: 'uploads' | 'artifacts';
    path?: string;
    artifact_url?: string;
    file_base64?: string;
    filename?: string;
  }): Promise<{
    ok: boolean;
    kind: 'markdown' | 'text' | 'binary';
    filename: string;
    markdown?: string;
    content?: string;
    summary?: string;
    truncated?: boolean;
    size_bytes?: number;
  }> {
    return req('/api/files/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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

  async listCloudCollections(signal?: AbortSignal): Promise<Collection[]> {
    const res = await req<{ collections: Collection[] }>('/api/kb/collections', { signal });
    return (res.collections || []).map((c) => ({ ...c, storage: 'cloud' as const }));
  },
  async createCloudCollection(payload: { title: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Collection> {
    const res = await req<{ collection: Collection }>('/api/kb/collections', { method: 'POST', body: JSON.stringify(payload) });
    return { ...res.collection, storage: 'cloud' };
  },
  async updateCloudCollection(id: string, payload: { title?: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Collection> {
    const res = await req<{ collection: Collection }>(`/api/kb/collections/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
    return { ...res.collection, storage: 'cloud' };
  },
  async deleteCloudCollection(id: string, deleteContents = false): Promise<void> {
    await req(`/api/kb/collections/${encodeURIComponent(id)}?delete_contents=${deleteContents}`, { method: 'DELETE' });
  },
  async setCloudCollectionArchived(id: string, archived: boolean): Promise<Collection> {
    const res = await req<{ collection: Collection }>(`/api/kb/collections/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify({ archived }),
    });
    return { ...res.collection, storage: 'cloud' };
  },
  async batchArchiveCloudCollections(collectionIds: string[], archived: boolean): Promise<Collection[]> {
    const res = await req<{ collections: Collection[] }>('/api/kb/collections/batch-archive', {
      method: 'POST',
      body: JSON.stringify({ collection_ids: collectionIds, archived }),
    });
    return (res.collections || []).map((c) => ({ ...c, storage: 'cloud' as const }));
  },
  async moveCloudBookToCollection(bookId: string, collectionId: string): Promise<Book> {
    const res = await req<{ book: Book }>(`/api/kb/books/${encodeURIComponent(bookId)}/collection`, {
      method: 'POST',
      body: JSON.stringify({ collection_id: collectionId }),
    });
    return { ...res.book, storage: 'cloud' };
  },
  async batchMoveCloudDocsToCollection(docIds: string[], collectionId: string): Promise<DocSummary[]> {
    const res = await req<{ docs: DocSummary[] }>('/api/kb/docs/batch-move-collection', {
      method: 'POST',
      body: JSON.stringify({ doc_ids: docIds, collection_id: collectionId }),
    });
    return (res.docs || []).map((d) => ({ ...d, storage: 'cloud' as const }));
  },
  // Cloud Books & Docs (per-user Holos quota remote vault)
  async listCloudBooks(signal?: AbortSignal): Promise<Book[]> {
    const cacheKey = `${CACHE_BOOKS_KEY}_cloud_${activeAccountId || 'anon'}`;
    try {
      const res = await req<{ books: Book[] }>('/api/kb/books', { signal });
      if (activeAccountId) localStorage.setItem(cacheKey, JSON.stringify(res.books));
      return res.books.map((b) => ({ ...b, storage: 'cloud' as const }));
    } catch (e) {
      if (!isAbortError(e) && activeAccountId) {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          return (JSON.parse(cached) as Book[]).map((b) => ({ ...b, storage: 'cloud' as const }));
        }
      }
      throw e;
    }
  },
  async createCloudBook(payload: { collection_id?: string; title: string; author?: string; cover?: string; description?: string; tags?: string[] }): Promise<Book> {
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
  async listCloudDocs(q = '', signal?: AbortSignal): Promise<DocSummary[]> {
    const cacheKey = `${CACHE_DOCS_KEY}_cloud_${activeAccountId || 'anon'}`;
    try {
      const qs = q ? `?q=${encodeURIComponent(q)}` : '';
      const res = await req<{ docs: DocSummary[] }>(`/api/kb/docs${qs}`, { signal });
      if (!q && activeAccountId) localStorage.setItem(cacheKey, JSON.stringify(res.docs));
      return res.docs.map((d) => ({ ...d, storage: 'cloud' as const }));
    } catch (e) {
      if (!isAbortError(e) && !q && activeAccountId) {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          return (JSON.parse(cached) as DocSummary[]).map((d) => ({ ...d, storage: 'cloud' as const }));
        }
      }
      throw e;
    }
  },
  async getCloudDoc(id: string, signal?: AbortSignal): Promise<Document> {
    const res = await req<{ doc: Document }>(`/api/kb/docs/${encodeURIComponent(id)}`, { signal });
    return { ...res.doc, storage: 'cloud' };
  },
  async createCloudDoc(payload: { collection_id?: string; book_id?: string; group_name?: string; path: string; title?: string; content: string; tags?: string[] }): Promise<Document> {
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
  async batchMoveCloudDocs(docIds: string[], bookId?: string, groupName?: string): Promise<Document[]> {
    const body: Record<string, any> = { doc_ids: docIds };
    if (bookId !== undefined) body.book_id = bookId;
    if (groupName !== undefined) body.group_name = groupName;
    const res = await req<{ docs: Document[] }>('/api/kb/docs/batch-move', { method: 'POST', body: JSON.stringify(body) });
    return (res.docs || []).map((d) => ({ ...d, storage: 'cloud' as const }));
  },
  async batchRenameCloudDocs(items: { id: string; title: string }[]): Promise<Document[]> {
    const res = await req<{ docs: Document[] }>('/api/kb/docs/batch-rename', { method: 'POST', body: JSON.stringify({ items }) });
    return (res.docs || []).map((d) => ({ ...d, storage: 'cloud' as const }));
  },
  async batchDeleteCloudDocs(docIds: string[]): Promise<number> {
    const res = await req<{ deleted: number }>('/api/kb/docs/batch-delete', { method: 'POST', body: JSON.stringify({ doc_ids: docIds }) });
    return res.deleted || 0;
  },
  async batchRenameCloudBooks(items: { id: string; title: string }[]): Promise<Book[]> {
    const res = await req<{ books: Book[] }>('/api/kb/books/batch-rename', { method: 'POST', body: JSON.stringify({ items }) });
    return (res.books || []).map((b) => ({ ...b, storage: 'cloud' as const }));
  },
  async batchDeleteCloudBooks(bookIds: string[], deleteDocs = false): Promise<number> {
    const res = await req<{ deleted: number }>('/api/kb/books/batch-delete', {
      method: 'POST',
      body: JSON.stringify({ book_ids: bookIds, delete_docs: deleteDocs }),
    });
    return res.deleted || 0;
  },
  async setCloudBookArchived(id: string, archived: boolean): Promise<Book> {
    const res = await req<{ book: Book }>(`/api/kb/books/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify({ archived }),
    });
    return { ...res.book, storage: 'cloud' };
  },
  async batchArchiveCloudBooks(bookIds: string[], archived: boolean): Promise<Book[]> {
    const res = await req<{ books: Book[] }>('/api/kb/books/batch-archive', {
      method: 'POST',
      body: JSON.stringify({ book_ids: bookIds, archived }),
    });
    return (res.books || []).map((b) => ({ ...b, storage: 'cloud' as const }));
  },
  async setCloudDocArchived(id: string, archived: boolean): Promise<Document> {
    const res = await req<{ doc: Document }>(`/api/kb/docs/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify({ archived }),
    });
    return { ...res.doc, storage: 'cloud' };
  },
  async batchArchiveCloudDocs(docIds: string[], archived: boolean): Promise<Document[]> {
    const res = await req<{ docs: Document[] }>('/api/kb/docs/batch-archive', {
      method: 'POST',
      body: JSON.stringify({ doc_ids: docIds, archived }),
    });
    return (res.docs || []).map((d) => ({ ...d, storage: 'cloud' as const }));
  },
  async listCloudVersions(id: string): Promise<DocVersion[]> {
    const res = await req<{ versions: DocVersion[] }>(`/api/kb/docs/${encodeURIComponent(id)}/versions`);
    return res.versions;
  },

  async exportPDF(payload: { doc_id?: string; title?: string; author?: string; markdown?: string }): Promise<{ pdf_url: string; pdf_path?: string; filename: string }> {
    return req('/api/export/pdf', { method: 'POST', timeoutMs: 0, body: JSON.stringify(payload) });
  },
  async exportBookPDF(payload: {
    book_id?: string;
    title?: string;
    author?: string;
    cover?: string;
    description?: string;
    docs?: { title: string; group_name?: string; markdown: string }[];
  }): Promise<{ pdf_url: string; pdf_path?: string; filename: string }> {
    return req('/api/export/book-pdf', { method: 'POST', timeoutMs: 0, body: JSON.stringify(payload) });
  },

  // Proposals
  async listProposals(status = 'all', signal?: AbortSignal): Promise<Proposal[]> {
    const res = await req<{ proposals: Proposal[] }>(`/api/proposals?status=${encodeURIComponent(status)}`, { signal });
    return res.proposals;
  },
  async approveProposal(id: string, content?: string, note = ''): Promise<{ proposal: Proposal; doc?: Document }> {
    return req(`/api/proposals/${encodeURIComponent(id)}/approve`, { method: 'POST', timeoutMs: 0, body: JSON.stringify({ content, note }) });
  },
  async rejectProposal(id: string, note = ''): Promise<Proposal> {
    const res = await req<{ proposal: Proposal }>(`/api/proposals/${encodeURIComponent(id)}/reject`, { method: 'POST', body: JSON.stringify({ note }) });
    return res.proposal;
  },

  // Unified Tools
  async listTools(): Promise<{ id: string; name: string; zh_name: string; description: string; category: string; kind?: string; enabled?: boolean; schema?: Record<string, any> }[]> {
    const res = await req<{ tools: any[] }>('/api/tools');
    return res.tools || [];
  },
  async getEngines(): Promise<{ engines: any[]; capabilities: Record<string, boolean> }> {
    return req('/api/tools/engines');
  },
  async getMaintenanceStatus(): Promise<{ state: 'normal' | 'draining' | 'updating'; message?: string; estimated_sec?: number; active_ai_runs?: number; active_tool_jobs?: number; server_version?: string }> {
    return req('/api/system/maintenance', { timeoutMs: 4000 });
  },
  async executeTool(
    toolId: string,
    params: Record<string, any>,
    caller: 'user' | 'assistant' = 'user',
    signal?: AbortSignal,
  ): Promise<ToolResult> {
    const featureKey: FeatureModelKey | undefined =
      toolId === 'quiz_engine'
        ? 'quiz'
        : toolId === 'image_to_diagram' || (toolId === 'diagram_render' && (params.mode === 'from_image' || params.file_path || params.image_path))
          ? 'diagram_vision'
          : undefined;
    const bodyParams: Record<string, any> = { ...params };
    if (featureKey) {
      const adhoc = params.llm && typeof params.llm === 'object' ? (params.llm as FeatureModelRoute) : undefined;
      const resolvedLLM = resolveLLMForFeature(featureKey, adhoc);
      if (resolvedLLM && (resolvedLLM.profile_id || resolvedLLM.api_key || resolvedLLM.base_url || resolvedLLM.model || (resolvedLLM.thinking_level && resolvedLLM.thinking_level !== 'auto'))) {
        bodyParams.llm = { ...resolvedLLM, ...(adhoc || {}) };
      }
    }
    if (toolId === 'meta_search' && !bodyParams.metasearch) {
      bodyParams.metasearch = loadMetaSearchPrefs();
    }
    const res = await req<{ result: ToolResult }>(`/api/tools/${encodeURIComponent(toolId)}/execute`, {
      method: 'POST',
      timeoutMs: 0,
      signal,
      headers: { 'X-Caller': caller },
      body: JSON.stringify(bodyParams),
    });
    if (typeof window !== 'undefined' && res.result?.ok) {
      if (toolId === 'doc_convert') {
        window.dispatchEvent(new CustomEvent('logos-local-task-event', { detail: { event_type: 'doc_convert_done', summary: res.result.summary } }));
      } else if (toolId === 'diagram_render') {
        window.dispatchEvent(new CustomEvent('logos-local-task-event', { detail: { event_type: 'diagram_render_done', summary: res.result.summary } }));
      }
    }
    return res.result;
  },
  async toolHistory(signal?: AbortSignal): Promise<ToolExecutionRecord[]> {
    const res = await req<{ history: ToolExecutionRecord[] }>('/api/tools/history', { signal });
    return res.history;
  },
  async uploadFile(
    file: File,
    sessionId?: string,
    onProgress?: (pct: number) => void,
    signal?: AbortSignal,
  ): Promise<{ filename: string; file_path: string; rel_path?: string; size: number }> {
    const form = new FormData();
    form.append('file', file);
    if (sessionId) {
      form.append('session_id', sessionId);
    }
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    const tok = getAuthToken();

    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('文件上传已取消', 'AbortError'));
        return;
      }
      const xhr = new XMLHttpRequest();
      const onAbort = () => {
        xhr.abort();
      };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      const cleanup = () => {
        if (signal) signal.removeEventListener('abort', onAbort);
      };
      xhr.open('POST', `${base}/api/upload`, true);
      xhr.timeout = 0; // Allow arbitrarily large files over slow uplinks without artificial XHR timeouts
      xhr.setRequestHeader('X-Client-ID', getClientId());
      if (tok) xhr.setRequestHeader('Authorization', `Bearer ${tok}`);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress?.(Math.min(99, Math.round((ev.loaded * 100) / ev.total)));
        }
      };
      xhr.onload = () => {
        cleanup();
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status < 200 || xhr.status >= 300 || data.ok === false) {
            if (xhr.status === 423 || data?.locked) {
              reject(
                new LogosLockError(
                  data.error || '资源已设置密码锁定，请先输入密码解锁',
                  data.lock || { target_type: 'vault', target_id: '', storage: 'cloud' },
                ),
              );
              return;
            }
            reject(new Error(data.error || `HTTP ${xhr.status}`));
            return;
          }
          onProgress?.(100);
          resolve(data);
        } catch {
          reject(new Error(`上传响应解析失败 (HTTP ${xhr.status})`));
        }
      };
      xhr.onerror = () => {
        cleanup();
        reject(new Error('文件上传网络连接中断'));
      };
      xhr.onabort = () => {
        cleanup();
        reject(new DOMException('文件上传已取消', 'AbortError'));
      };
      xhr.send(form);
    });
  },

  async startConvertJob(params: Record<string, any>): Promise<ToolJob> {
    const res = await req<{ job: ToolJob }>('/api/tools/doc_convert/jobs', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return res.job;
  },
  async getActiveConvertJob(): Promise<ToolJob | null> {
    const res = await req<{ job: ToolJob | null }>('/api/tools/doc_convert/jobs/active');
    return res.job || null;
  },
  async getConvertJob(jobId: string): Promise<ToolJob> {
    const res = await req<{ job: ToolJob }>(`/api/tools/doc_convert/jobs/${encodeURIComponent(jobId)}`);
    return res.job;
  },
  async cancelConvertJob(jobId: string): Promise<boolean> {
    const res = await req<{ canceled: boolean }>(`/api/tools/doc_convert/jobs/${encodeURIComponent(jobId)}/cancel`, {
      method: 'POST',
    });
    return !!res.canceled;
  },

  // Assistant Sessions & Cloud-Persistent SSE Stream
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
  async listSessionsStats(): Promise<{ sessions: any[]; overview: any }> {
    return req('/api/sessions/stats');
  },
  async archiveSession(id: string, archived: boolean): Promise<ChatSession> {
    const res = await req<{ session: ChatSession }>(`/api/sessions/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify({ archived }),
    });
    return res.session;
  },
  async recallMessage(sessionId: string, messageId: string): Promise<{ session_id: string; content: string; deleted_ids: string[]; attachments?: string[] }> {
    const res = await req<{ recall: any }>(`/api/sessions/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(messageId)}/recall`, {
      method: 'POST',
    });
    return res.recall;
  },
  async interjectSession(sessionId: string, content: string): Promise<ChatMessage> {
    const res = await req<{ message: ChatMessage }>(`/api/sessions/${encodeURIComponent(sessionId)}/interject`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
    return res.message;
  },
  async replyAssistantAsk(
    sessionId: string,
    payload: { ask_id: string; selected_options: string[]; custom_text: string },
  ): Promise<void> {
    await req(`/api/sessions/${encodeURIComponent(sessionId)}/ask-reply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async replyAssistantPassword(
    sessionId: string,
    payload: {
      prompt_id: string;
      unlocked: boolean;
      cancelled?: boolean;
      message?: string;
      local_doc?: {
        id: string;
        title: string;
        path: string;
        content: string;
        archived?: boolean;
        locked?: boolean;
        has_password?: boolean;
        book_has_password?: boolean;
      };
    },
  ): Promise<void> {
    await req(`/api/sessions/${encodeURIComponent(sessionId)}/password-reply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async securityLock(payload: {
    target_type: LockDescriptor['target_type'];
    target_id?: string;
    scope?: string;
    path?: string;
    password: string;
    current_password?: string;
  }): Promise<{ collection?: Collection; book?: Book; doc?: Document; storage?: CloudStorageOverview }> {
    return req('/api/security/lock', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async securityUnlock(payload: {
    target_type: LockDescriptor['target_type'];
    target_id?: string;
    scope?: string;
    path?: string;
    password: string;
  }): Promise<{ collection?: Collection; book?: Book; doc?: Document; unlocked_until?: number; storage?: CloudStorageOverview }> {
    return req('/api/security/unlock', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async securityRemovePassword(payload: {
    target_type: LockDescriptor['target_type'];
    target_id?: string;
    scope?: string;
    path?: string;
    password: string;
  }): Promise<{ collection?: Collection; book?: Book; doc?: Document; storage?: CloudStorageOverview }> {
    return req('/api/security/remove-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async securityRelock(payload: {
    target_type: LockDescriptor['target_type'];
    target_id?: string;
    scope?: string;
    path?: string;
  }): Promise<{ collection?: Collection; book?: Book; doc?: Document; storage?: CloudStorageOverview }> {
    return req('/api/security/relock', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async resumeChatRun(
    runId: string,
    onEvent: (evt: { type: string; data: any; seq?: number }) => void,
    signal?: AbortSignal,
    workbenchTools?: WorkbenchToolsConfig,
    memoryDecks?: Record<string, any>[],
  ): Promise<void> {
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    const tok = getAuthToken();
    const userLLM = getSavedUserLLM();
    const body: Record<string, any> = {
      workbench_tools: workbenchTools || loadWorkbenchToolsPrefs(),
      metasearch: loadMetaSearchPrefs(),
      archive_policy: loadArchivePolicyPrefs(),
      global_prompt: loadAssistantGlobalPrompt(),
      skills: loadAssistantSkills().filter((s) => s.enabled),
      ...(Array.isArray(memoryDecks) && memoryDecks.length > 0 ? { memory_decks: memoryDecks } : {}),
    };
    if (userLLM && (userLLM.api_key || userLLM.base_url || userLLM.model)) {
      body.llm = userLLM;
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Client-ID': getClientId(),
    };
    if (tok) headers['Authorization'] = `Bearer ${tok}`;
    const res = await fetch(`${base}/api/chat/runs/${encodeURIComponent(runId)}/resume`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });
    await consumeChatSSE(res, onEvent);
  },
  async getMessages(sessionId: string): Promise<ChatMessage[]> {
    const res = await req<{ messages: ChatMessage[] }>(`/api/sessions/${encodeURIComponent(sessionId)}/messages`);
    return res.messages;
  },
  async getActiveChatRun(sessionId: string): Promise<ChatRunSnapshot | null> {
    const res = await req<{ run: ChatRunSnapshot | null }>(`/api/sessions/${encodeURIComponent(sessionId)}/active-run`);
    return res.run || null;
  },
  async getChatRun(runId: string): Promise<ChatRunSnapshot> {
    const res = await req<{ run: ChatRunSnapshot }>(`/api/chat/runs/${encodeURIComponent(runId)}`);
    return res.run;
  },
  async abortChat(sessionId: string): Promise<void> {
    await req('/api/chat/abort', { method: 'POST', body: JSON.stringify({ session_id: sessionId }) });
  },
  async attachChatRunStream(
    runId: string,
    afterSeq: number,
    onEvent: (evt: { type: string; data: any; seq?: number }) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    const tok = getAuthToken();
    const headers: Record<string, string> = {
      'X-Client-ID': getClientId(),
    };
    if (tok) headers['Authorization'] = `Bearer ${tok}`;
    const res = await fetch(`${base}/api/chat/runs/${encodeURIComponent(runId)}/stream?after=${afterSeq}`, {
      method: 'GET',
      headers,
      signal,
    });
    await consumeChatSSE(res, onEvent);
  },
  async streamChat(
    payload: {
      session_id?: string;
      message: string;
      doc_refs?: string[];
      local_doc_refs?: {
        id: string;
        title: string;
        path: string;
        content: string;
        archived?: boolean;
        locked?: boolean;
        has_password?: boolean;
        book_has_password?: boolean;
      }[];
      local_catalog?: {
        kind: 'doc' | 'book';
        id: string;
        title: string;
        path?: string;
        book_id?: string;
        has_password?: boolean;
        locked?: boolean;
        archived?: boolean;
      }[];
      share_refs?: { id: string; chapter_index?: number }[];
      attachments?: string[];
      workbench_tools?: WorkbenchToolsConfig;
      memory_decks?: Record<string, any>[];
      model_route?: FeatureModelRoute;
      llm?: LocalLLMConfig;
    },
    onEvent: (evt: { type: string; data: any; seq?: number }) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const base = getDefaultServerUrl();
    const tok = getAuthToken();
    const { model_route, llm: explicitLLM, ...restPayload } = payload;
    const userLLM = explicitLLM || resolveLLMForFeature('assistant', model_route);
    const wbTools = payload.workbench_tools || loadWorkbenchToolsPrefs();
    const msCfg = loadMetaSearchPrefs();
    const archivePol = loadArchivePolicyPrefs();
    const globalPrompt = loadAssistantGlobalPrompt();
    const skills = loadAssistantSkills().filter((s) => s.enabled);
    const clientSettings = {
      language: getStoredLocale(),
      linguistics: loadUserLinguisticsPrefs(),
      metasearch: msCfg,
      workbench_tools: wbTools,
      notifications: loadNotificationPrefs(),
      archive_policy: archivePol,
      immersive_reading: (() => {
        const rp = loadReadingPrefs();
        return { enabled: rp.immersive_enabled, words_per_minute: rp.words_per_minute };
      })(),
      assistant_global_prompt: globalPrompt,
      llm: userLLM ? { profile_id: userLLM.profile_id, provider: userLLM.provider, base_url: userLLM.base_url, model: userLLM.model, thinking_level: userLLM.thinking_level, default_policy: userLLM.default_policy } : undefined,
    };
    const commonExtras = {
      workbench_tools: wbTools,
      metasearch: msCfg,
      archive_policy: archivePol,
      global_prompt: globalPrompt,
      skills,
      client_settings: clientSettings,
    };
    const body = userLLM && (userLLM.profile_id || userLLM.api_key || userLLM.base_url || userLLM.model || (userLLM.thinking_level && userLLM.thinking_level !== 'auto'))
      ? { ...restPayload, ...commonExtras, llm: userLLM, default_policy: userLLM.default_policy }
      : { ...restPayload, ...commonExtras };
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
    await consumeChatSSE(res, onEvent);
  },

  // --- Shared Zone (Public & Holos-Moderated <= 32MB) ---
  async listShareItems(params?: {
    kind?: ShareKind | 'all';
    q?: string;
    mine?: boolean;
    status?: string;
    sort?: 'time' | 'views' | 'downloads' | 'shares' | 'likes';
    limit?: number;
  }, signal?: AbortSignal): Promise<{ items: ShareItem[]; max_share_bytes: number }> {
    const sp = new URLSearchParams();
    if (params?.kind && params.kind !== 'all') sp.set('kind', params.kind);
    if (params?.q) sp.set('q', params.q);
    if (params?.mine) sp.set('mine', '1');
    if (params?.status) sp.set('status', params.status);
    if (params?.sort) sp.set('sort', params.sort);
    if (params?.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return req<{ items: ShareItem[]; max_share_bytes: number }>(`/api/share/items${qs ? `?${qs}` : ''}`, { signal });
  },

  async toggleShareLike(id: string): Promise<{ ok: boolean; liked: boolean; likes: number }> {
    return req<{ ok: boolean; liked: boolean; likes: number }>(`/api/share/items/${encodeURIComponent(id)}/like`, {
      method: 'POST',
    });
  },

  async trackShareEvent(id: string, event: 'share' | 'download' | 'view'): Promise<void> {
    try {
      await req(`/api/share/items/${encodeURIComponent(id)}/track`, {
        method: 'POST',
        body: JSON.stringify({ event }),
      });
    } catch {
      // Telemetry failures should never break sharing UX.
    }
  },

  async getInfoVault(): Promise<import('./utils/infovaultModel').InfoVaultStatusView> {
    const res = await req<{ ok: boolean; vault: import('./utils/infovaultModel').InfoVaultStatusView }>('/api/infovault', {
      timeoutMs: 30000,
    });
    return res.vault;
  },

  async saveInfoVault(data: import('./utils/infovaultModel').InfoVaultData): Promise<import('./utils/infovaultModel').InfoVaultStatusView> {
    const res = await req<{ ok: boolean; vault: import('./utils/infovaultModel').InfoVaultStatusView }>('/api/infovault', {
      method: 'PUT',
      body: JSON.stringify({ data }),
      timeoutMs: 60000,
    });
    return res.vault;
  },

  async unlockInfoVault(password: string): Promise<import('./utils/infovaultModel').InfoVaultStatusView> {
    const res = await req<{ ok: boolean; vault: import('./utils/infovaultModel').InfoVaultStatusView }>('/api/infovault/unlock', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    return res.vault;
  },

  async setInfoVaultPassword(oldPassword: string, newPassword: string): Promise<import('./utils/infovaultModel').InfoVaultStatusView> {
    const res = await req<{ ok: boolean; vault: import('./utils/infovaultModel').InfoVaultStatusView }>('/api/infovault/password', {
      method: 'POST',
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });
    return res.vault;
  },

  async removeInfoVaultPassword(password: string): Promise<import('./utils/infovaultModel').InfoVaultStatusView> {
    const res = await req<{ ok: boolean; vault: import('./utils/infovaultModel').InfoVaultStatusView }>('/api/infovault/password', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    });
    return res.vault;
  },

  async lockInfoVault(): Promise<void> {
    await req('/api/infovault/lock', { method: 'POST' });
  },

  async queryInfoVaultLiveAPI(payload: {
    endpoint: string;
    method?: 'GET' | 'POST';
    auth_token?: string;
    json_path?: string;
  }): Promise<{ ok: boolean; status: number; value: string; data?: any }> {
    return req('/api/infovault/live-api', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async recorderGetSTTStatus(): Promise<import('./utils/recorderStore').RecorderSTTStatus> {
    return req('/api/recorder/stt-status', { timeoutMs: 10000 });
  },

  async recorderListItems(): Promise<import('./utils/recorderStore').RecorderItem[]> {
    const res = await req<{ ok: boolean; items: import('./utils/recorderStore').RecorderItem[] }>('/api/recorder/items', {
      timeoutMs: 20000,
    });
    return res.items || [];
  },

  async recorderCreateItem(params: {
    title: string;
    blob?: Blob | null;
    filename?: string;
    mimeType?: string;
    durationSec?: number;
    language?: string;
    transcript?: string;
    segments?: import('./utils/recorderStore').RecorderSegment[];
    notes?: string;
    tags?: string[];
    sttEngine?: string;
  }): Promise<import('./utils/recorderStore').RecorderItem> {
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    const fd = new FormData();
    fd.append('title', params.title || '');
    if (params.durationSec !== undefined) fd.append('duration_sec', String(params.durationSec));
    if (params.language) fd.append('language', params.language);
    if (params.transcript) fd.append('transcript', params.transcript);
    if (params.segments && params.segments.length > 0) fd.append('segments_json', JSON.stringify(params.segments));
    if (params.notes) fd.append('notes', params.notes);
    if (params.tags && params.tags.length > 0) fd.append('tags_json', JSON.stringify(params.tags));
    if (params.sttEngine) fd.append('stt_engine', params.sttEngine);
    if (params.mimeType) fd.append('mime_type', params.mimeType);
    if (params.blob) {
      fd.append('audio', params.blob, params.filename || 'recording.webm');
    }
    const resp = await fetch(`${base}/api/recorder/items`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: fd,
    });
    const j = await resp.json().catch(() => ({}));
    if (!resp.ok || !j?.ok) {
      throw new Error(j?.error || `上传录音失败 (${resp.status})`);
    }
    return j.item;
  },

  async recorderUpdateItem(
    id: string,
    patch: Partial<import('./utils/recorderStore').RecorderItem>,
  ): Promise<import('./utils/recorderStore').RecorderItem> {
    const res = await req<{ ok: boolean; item: import('./utils/recorderStore').RecorderItem }>(
      `/api/recorder/items/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(patch),
        timeoutMs: 25000,
      },
    );
    return res.item;
  },

  async recorderDeleteItem(id: string): Promise<void> {
    await req(`/api/recorder/items/${encodeURIComponent(id)}`, { method: 'DELETE', timeoutMs: 15000 });
  },

  async recorderFetchAudioBlob(id: string): Promise<Blob> {
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    const resp = await fetch(`${base}/api/recorder/audio/${encodeURIComponent(id)}`, {
      headers: getAuthHeaders(),
    });
    if (!resp.ok) throw new Error(`音频加载失败 (${resp.status})`);
    return resp.blob();
  },

  async recorderTranscribe(
    payload: import('./utils/recorderStore').RecorderTranscribeRequest,
    signal?: AbortSignal,
  ): Promise<{
    ok: boolean;
    engine: string;
    text: string;
    language: string;
    duration: number;
    segments: import('./utils/recorderStore').RecorderSegment[];
  }> {
    return req('/api/recorder/transcribe', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 300000,
      signal,
    });
  },

  async recorderSpeakerReset(sessionId: string): Promise<void> {
    if (!sessionId) return;
    await req('/api/recorder/speaker-reset', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
      timeoutMs: 6000,
    }).catch(() => {});
  },

  async recorderLiveChunk(
    payload: import('./utils/recorderStore').RecorderTranscribeRequest,
    signal?: AbortSignal,
  ): Promise<{
    ok: boolean;
    engine: string;
    text: string;
    language?: string;
    speaker_id?: string;
    speaker_label?: string;
    speaker_color_idx?: number;
    speaker_changed?: boolean;
    speaker_similarity?: number;
    diarization_engine?: string;
  }> {
    return req('/api/recorder/live-chunk', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 20000,
      signal,
    });
  },

  async bystanderAssist(
    payload: {
      mode: 'translate' | 'answer';
      text: string;
      source_lang?: string;
      target_lang?: string;
      context_lines?: string[];
      reply_style?: 'bullets' | 'direct' | 'detailed';
      force?: boolean;
      llm?: { base_url?: string; api_key?: string; model?: string; profile_id?: string; provider?: string };
    },
    signal?: AbortSignal,
  ): Promise<{
    ok: boolean;
    mode: string;
    translation?: string;
    skipped_same_lang?: boolean;
    is_question?: boolean;
    answer?: string;
    key_points?: string[];
    model?: string;
  }> {
    return req('/api/recorder/bystander-assist', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 26000,
      signal,
    });
  },

  async bystanderAssistStream(
    payload: {
      text: string;
      source_lang?: string;
      target_lang?: string;
      context_lines?: string[];
      reply_style?: 'bullets' | 'direct' | 'detailed';
      force?: boolean;
      llm?: { base_url?: string; api_key?: string; model?: string; profile_id?: string; provider?: string };
    },
    onDelta: (accumText: string) => void,
    signal?: AbortSignal,
  ): Promise<{ is_question: boolean; answer: string; model?: string }> {
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    const resp = await fetch(`${base}/api/recorder/bystander-assist`, {
      method: 'POST',
      headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, mode: 'answer', stream: true }),
      signal,
    });
    if (!resp.ok) {
      let errText = '';
      try {
        const j = await resp.json();
        errText = j?.error || '';
      } catch {
        errText = await resp.text().catch(() => '');
      }
      throw new Error(errText || `AI 流式请求失败 (${resp.status})`);
    }
    const ctype = (resp.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('text/event-stream') || !resp.body) {
      const data = (await resp.json()) as { is_question?: boolean; answer?: string; model?: string };
      const ans = (data?.answer || '').trim();
      if (ans) onDelta(ans);
      return { is_question: Boolean(data?.is_question), answer: ans, model: data?.model };
    }
    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let accum = '';
    let doneMeta: { is_question: boolean; answer: string; model?: string } | null = null;
    const processBlock = (block: string) => {
      let evt = 'message';
      const dataLines: string[] = [];
      for (const rawLn of block.split(/\r?\n/)) {
        const ln = rawLn.trim();
        if (ln.startsWith('event:')) evt = ln.slice(6).trim();
        else if (ln.startsWith('data:')) dataLines.push(ln.slice(5).trim());
      }
      const dataRaw = dataLines.join('\n');
      if (!dataRaw) return;
      try {
        const parsed = JSON.parse(dataRaw);
        if (evt === 'delta' && typeof parsed.text === 'string' && parsed.text) {
          accum += parsed.text;
          onDelta(accum);
        } else if (evt === 'done') {
          doneMeta = {
            is_question: Boolean(parsed.is_question),
            answer: typeof parsed.answer === 'string' ? parsed.answer : accum,
            model: typeof parsed.model === 'string' ? parsed.model : undefined,
          };
        }
      } catch {}
    };
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() || '';
      for (const part of parts) {
        if (part.trim()) processBlock(part);
      }
    }
    if (buffer.trim()) processBlock(buffer);
    if (doneMeta) return doneMeta;
    return { is_question: accum.trim().length > 0, answer: accum.trim() };
  },

  async getOfficialAIStatus(): Promise<{
    enabled: boolean;
    configured: boolean;
    provider: string;
    models: string[];
    default_model: string;
    thinking_level: string;
    tier_id: string;
    tier_name: string;
    multiplier: number;
    base_daily_tokens: number;
    daily_limit_tokens: number;
    used_tokens: number;
    remaining_tokens: number;
    requests_today: number;
    is_unlimited?: boolean;
    day_date: string;
    message?: string;
  }> {
    const res = await req<{ ok: boolean; official: any }>('/api/official-ai/status');
    return res.official;
  },

  async recognizeHandwriting(
    imageDataUrl: string,
    mode: 'auto' | 'text' | 'formula' | 'code' | 'diagram' | 'document' = 'auto',
    opts?: {
      profile_id?: string;
      model?: string;
      provider?: string;
      base_url?: string;
      api_key?: string;
      context_hint?: string;
    },
  ): Promise<{ ok: boolean; text: string; markdown?: string; kind: string; engine?: string; note?: string }> {
    return req('/api/tools/handwriting/recognize', {
      method: 'POST',
      body: JSON.stringify({
        image_data_url: imageDataUrl,
        mode,
        ...(opts || {}),
      }),
      timeoutMs: 105000,
    });
  },

  async getShareItem(id: string, signal?: AbortSignal): Promise<ShareItem> {
    const res = await req<{ item: ShareItem }>(`/api/share/items/${encodeURIComponent(id)}`, { signal });
    return res.item;
  },

  async createDocShare(payload: {
    source_doc_id?: string;
    title: string;
    description?: string;
    tags?: string[];
    content: string;
  }): Promise<ShareItem> {
    const res = await req<{ item: ShareItem }>('/api/share/items', {
      method: 'POST',
      body: JSON.stringify({ kind: 'doc', ...payload }),
    });
    return res.item;
  },

  async createCollectionShare(payload: {
    source_collection_id?: string;
    title: string;
    author?: string;
    cover?: string;
    description?: string;
    tags?: string[];
    books?: ShareCollectionBook[];
    docs?: ShareCollectionDoc[];
  }): Promise<ShareItem> {
    const res = await req<{ item: ShareItem }>('/api/share/items', {
      method: 'POST',
      body: JSON.stringify({ kind: 'collection', ...payload }),
    });
    return res.item;
  },

  async createBookShare(payload: {
    source_book_id?: string;
    title: string;
    author?: string;
    cover?: string;
    description?: string;
    tags?: string[];
    chapters?: ShareChapter[];
  }): Promise<ShareItem> {
    const res = await req<{ item: ShareItem }>('/api/share/items', {
      method: 'POST',
      body: JSON.stringify({ kind: 'book', ...payload }),
    });
    return res.item;
  },

  async createImageShare(formData: FormData): Promise<ShareItem> {
    const res = await req<{ item: ShareItem }>('/api/share/items', {
      method: 'POST',
      body: formData,
    });
    return res.item;
  },

  async updateShareItem(
    id: string,
    payload: {
      kind?: ShareKind;
      title?: string;
      author?: string;
      cover?: string;
      description?: string;
      tags?: string[];
      content?: string;
      chapters?: ShareChapter[];
      collection_meta?: ShareCollectionMeta;
      source_collection_id?: string;
      source_book_id?: string;
      source_doc_id?: string;
    },
  ): Promise<ShareItem> {
    const res = await req<{ item: ShareItem }>(`/api/share/items/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.item;
  },

  async deleteShareItem(id: string): Promise<void> {
    await req(`/api/share/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async exportSharePDF(id: string): Promise<{ pdf_url: string; pdf_path?: string; filename: string }> {
    return req(`/api/share/items/${encodeURIComponent(id)}/export-pdf`, {
      method: 'POST',
      timeoutMs: 0,
    });
  },

  async listShareComments(id: string, signal?: AbortSignal): Promise<import('./types').ShareComment[]> {
    const res = await req<{ ok: boolean; comments: import('./types').ShareComment[] }>(
      `/api/share/items/${encodeURIComponent(id)}/comments`,
      { signal },
    );
    return Array.isArray(res.comments) ? res.comments : [];
  },

  async addShareComment(
    id: string,
    payload: { content: string; chapter_idx?: number },
  ): Promise<import('./types').ShareComment> {
    const res = await req<{ ok: boolean; comment: import('./types').ShareComment }>(
      `/api/share/items/${encodeURIComponent(id)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return res.comment;
  },

  async deleteShareComment(id: string, commentId: string): Promise<void> {
    await req(
      `/api/share/items/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' },
    );
  },

  async importShareItem(
    id: string,
    target?: { target_collection_id?: string; target_book_id?: string; target_doc_id?: string },
  ): Promise<Record<string, any>> {
    return req<Record<string, any>>(`/api/share/items/${encodeURIComponent(id)}/import`, {
      method: 'POST',
      body: target ? JSON.stringify(target) : undefined,
    });
  },

  async syncKBCollectionFromShare(colId: string): Promise<Record<string, any>> {
    return req<Record<string, any>>(`/api/kb/collections/${encodeURIComponent(colId)}/sync-share`, {
      method: 'POST',
    });
  },

  async syncKBBookFromShare(bookId: string): Promise<Record<string, any>> {
    return req<Record<string, any>>(`/api/kb/books/${encodeURIComponent(bookId)}/sync-share`, {
      method: 'POST',
    });
  },

  async syncKBDocFromShare(docId: string): Promise<Record<string, any>> {
    return req<Record<string, any>>(`/api/kb/docs/${encodeURIComponent(docId)}/sync-share`, {
      method: 'POST',
    });
  },

  getShareFileUrl(id: string): string {
    const tok = getAuthToken();
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    return `${base}/api/share/items/${encodeURIComponent(id)}/file${tok ? `?token=${encodeURIComponent(tok)}` : ''}`;
  },

  getShareDownloadUrl(id: string): string {
    const tok = getAuthToken();
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    return `${base}/api/share/items/${encodeURIComponent(id)}/download${tok ? `?token=${encodeURIComponent(tok)}` : ''}`;
  },

  // --- Linguistics & Read Aloud (v1.6.0) ---
  async translateText(payload: {
    text: string;
    mode?: 'free' | 'ai';
    engine?: string;
    source_lang?: string;
    target_lang?: string;
    context?: string;
    llm?: LocalLLMConfig;
  }): Promise<TranslateResult> {
    const needsAI = payload.mode === 'ai' || payload.engine === 'ai';
    const userLLM = needsAI ? payload.llm || resolveLLMForFeature('doc_context') : null;
    const res = await req<{ result: TranslateResult }>('/api/tools/translate', {
      method: 'POST',
      timeoutMs: 60000,
      body: JSON.stringify(userLLM ? { ...payload, llm: userLLM } : payload),
    });
    return res.result;
  },

  async lookupPhonetics(payload: {
    words?: string[];
    text?: string;
    lang?: string;
    mode?: 'dict' | 'ai';
    llm?: LocalLLMConfig;
  }): Promise<{ ipa_map: Record<string, string>; items: { word: string; ipa: string; pos?: string; audio_url?: string }[]; engine_used: string }> {
    const userLLM = payload.mode === 'ai' ? payload.llm || resolveLLMForFeature('doc_context') : null;
    const res = await req<{ result: { ipa_map: Record<string, string>; items: any[]; engine_used: string } }>('/api/tools/phonetic', {
      method: 'POST',
      timeoutMs: 30000,
      body: JSON.stringify(userLLM ? { ...payload, llm: userLLM } : payload),
    });
    return res.result;
  },

  async lookupDictionary(payload: {
    word: string;
    refresh?: boolean;
    mode?: 'auto' | 'online' | 'ai';
    llm?: LocalLLMConfig;
  }): Promise<DictionaryLookupResult> {
    const word = (payload.word || '').trim();
    if (!word) {
      throw new Error('请输入要查询的词汇');
    }
    if (!payload.refresh && payload.mode !== 'ai') {
      const cached = readCachedDictionaryResult(word);
      if (cached) return cached;
    }
    const userLLM = payload.llm || resolveLLMForFeature('doc_context');
    if (IS_PORTABLE_EDITION) {
      if (userLLM && (userLLM.api_key || userLLM.base_url) && userLLM.model) {
        return await lookupPortableDictionaryWithLLM(word, userLLM);
      }
      const starter = readCachedDictionaryResult(word);
      if (starter) return starter;
      throw new Error('离线便携版需先在「设置 → 模型配置」配置可用 AI 模型，或查询内置核心词汇以查看牛津与柯林斯释义');
    }
    const res = await req<{ result: DictionaryLookupResult }>('/api/tools/dictionary', {
      method: 'POST',
      timeoutMs: 25000,
      body: JSON.stringify(
        userLLM ? { word, refresh: Boolean(payload.refresh), mode: payload.mode || 'auto', llm: userLLM } : { word, refresh: Boolean(payload.refresh), mode: payload.mode || 'auto' },
      ),
    });
    if (res.result) {
      saveCachedDictionaryResult(res.result);
    }
    return res.result;
  },

  async synthesizeTTS(payload: { text: string; voice?: string; speed?: number; model?: string }): Promise<Blob> {
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    const resp = await fetch(`${base}/api/tools/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      let msg = `语音合成失败 (${resp.status})`;
      try {
        const j = await resp.json();
        if (j?.error) msg = j.error;
      } catch {}
      throw new Error(msg);
    }
    return await resp.blob();
  },

  // --- Friends System (v1.6.0) ---
  async getFriendsOverview(): Promise<FriendsOverview> {
    const res = await req<{ overview: FriendsOverview }>('/api/friends');
    return res.overview;
  },
  async searchFriendUsers(q: string): Promise<{ user: FriendUserProfile; users: FriendUserProfile[] }> {
    return req(`/api/friends/search?q=${encodeURIComponent(q)}`);
  },
  async sendFriendRequest(toUserId: string, message = ''): Promise<void> {
    await req('/api/friends/requests', { method: 'POST', body: JSON.stringify({ to_user_id: toUserId, message }) });
  },
  async respondFriendRequest(reqId: string, action: 'accept' | 'reject'): Promise<void> {
    await req(`/api/friends/requests/${encodeURIComponent(reqId)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },
  async cancelFriendRequest(reqId: string): Promise<void> {
    await req(`/api/friends/requests/${encodeURIComponent(reqId)}`, { method: 'DELETE' });
  },
  async updateFriendRemark(friendId: string, remark: string): Promise<void> {
    await req(`/api/friends/${encodeURIComponent(friendId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ remark }),
    });
  },
  async removeFriend(friendId: string): Promise<void> {
    await req(`/api/friends/${encodeURIComponent(friendId)}`, { method: 'DELETE' });
  },
  async listFriendMessages(friendId: string, limit = 80): Promise<FriendDirectMessage[]> {
    const res = await req<{ messages: FriendDirectMessage[] }>(
      `/api/friends/${encodeURIComponent(friendId)}/messages?limit=${limit}`,
    );
    return res.messages || [];
  },
  async sendFriendMessage(friendId: string, content: string): Promise<FriendDirectMessage> {
    const res = await req<{ message: FriendDirectMessage }>(
      `/api/friends/${encodeURIComponent(friendId)}/messages`,
      { method: 'POST', body: JSON.stringify({ content }) },
    );
    return res.message;
  },
  async listNotifications(limit = 40): Promise<{ notifications: UserNotification[]; unread_count: number }> {
    return req<{ notifications: UserNotification[]; unread_count: number }>(`/api/notifications?limit=${limit}`);
  },
  async markNotificationsRead(ids?: string[]): Promise<void> {
    await req('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify(ids && ids.length > 0 ? { ids } : {}),
    });
  },
  async clearNotifications(): Promise<void> {
    await req('/api/notifications', { method: 'DELETE' });
  },

  // --- 1-on-1 Teaching (v1.6.0) ---
  async listTeachingCourses(): Promise<TeachingCourse[]> {
    const res = await req<{ courses: TeachingCourse[] }>('/api/teaching/courses', { timeoutMs: 30000 });
    return res.courses || [];
  },
  async createTeachingCourse(payload: {
    title: string;
    subject?: string;
    goal?: string;
    level?: string;
    mode: 'ai_to_human' | 'human_to_human';
    role_owner?: 'teacher' | 'student';
    peer_user_id?: string;
    ref_doc_ids?: string[];
    ref_book_ids?: string[];
    lesson_count?: number;
    focus_note?: string;
    auto_generate_plan?: boolean;
  }): Promise<TeachingCourseDetail> {
    const res = await req<{ detail: TeachingCourseDetail }>('/api/teaching/courses', {
      method: 'POST',
      timeoutMs: 45000,
      body: JSON.stringify(payload),
    });
    return res.detail;
  },
  async getTeachingCourse(id: string): Promise<TeachingCourseDetail> {
    const res = await req<{ detail: TeachingCourseDetail }>(`/api/teaching/courses/${encodeURIComponent(id)}`, {
      timeoutMs: 30000,
    });
    return res.detail;
  },
  async updateTeachingCourse(
    id: string,
    payload: { title?: string; subject?: string; goal?: string; level?: string; status?: string; syllabus_summary?: string; lesson_plan_md?: string },
  ): Promise<TeachingCourse> {
    const res = await req<{ course: TeachingCourse }>(`/api/teaching/courses/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.course;
  },
  async deleteTeachingCourse(id: string): Promise<void> {
    await req(`/api/teaching/courses/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async upsertTeachingLesson(courseId: string, payload: Partial<TeachingLesson> & { title: string }): Promise<TeachingLesson> {
    const res = await req<{ lesson: TeachingLesson }>(`/api/teaching/courses/${encodeURIComponent(courseId)}/lessons`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.lesson;
  },
  async deleteTeachingLesson(courseId: string, lessonId: string): Promise<void> {
    await req(`/api/teaching/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`, {
      method: 'DELETE',
    });
  },
  async generateTeachingPlan(courseId: string, focusNote = '', modelRoute?: FeatureModelRoute): Promise<TeachingCourseDetail> {
    const userLLM = resolveLLMForFeature('teaching', modelRoute);
    const res = await req<{ detail: TeachingCourseDetail }>(`/api/teaching/courses/${encodeURIComponent(courseId)}/generate-plan`, {
      method: 'POST',
      timeoutMs: 0,
      body: JSON.stringify({
        focus_note: focusNote,
        ...(userLLM ? { llm: userLLM } : {}),
      }),
    });
    return res.detail;
  },
  async addTeachingResource(courseId: string, payload: Partial<TeachingResource> & { title?: string }): Promise<TeachingResource> {
    const res = await req<{ resource: TeachingResource }>(`/api/teaching/courses/${encodeURIComponent(courseId)}/resources`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.resource;
  },
  async deleteTeachingResource(courseId: string, resId: string): Promise<void> {
    await req(`/api/teaching/courses/${encodeURIComponent(courseId)}/resources/${encodeURIComponent(resId)}`, {
      method: 'DELETE',
    });
  },
  async postTeachingMessage(courseId: string, content: string, lessonId = ''): Promise<TeachingMessage> {
    const res = await req<{ message: TeachingMessage }>(`/api/teaching/courses/${encodeURIComponent(courseId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, lesson_id: lessonId }),
    });
    return res.message;
  },
  async invokeTeachingAITurn(
    courseId: string,
    payload: { action: 'teach' | 'socratic' | 'check_answer' | 'generate_quiz'; lesson_id?: string; prompt?: string; model_route?: FeatureModelRoute },
  ): Promise<{ message: TeachingMessage; quiz_doc?: Document }> {
    const { model_route, ...rest } = payload;
    const userLLM = resolveLLMForFeature('teaching', model_route);
    return req(`/api/teaching/courses/${encodeURIComponent(courseId)}/ai-turn`, {
      method: 'POST',
      timeoutMs: 0,
      body: JSON.stringify(userLLM ? { ...rest, llm: userLLM } : rest),
    });
  },
  async streamTeachingAITurn(
    courseId: string,
    payload: {
      action: 'teach' | 'socratic' | 'check_answer' | 'generate_quiz' | 'generate_plan' | 'adjust_plan' | 'analyze_quiz';
      lesson_id?: string;
      prompt?: string;
      model_route?: FeatureModelRoute;
    },
    onEvent: (evt: {
      type: 'connected' | 'user_message' | 'delta' | 'teaching_quiz' | 'teaching_lesson_switch' | 'done' | 'error' | string;
      data: any;
    }) => void,
    signal?: AbortSignal,
  ): Promise<{
    detail?: TeachingCourseDetail;
    message?: TeachingMessage;
    quiz_launch?: TeachingQuizLaunch;
    switch_lesson?: TeachingLessonSwitch;
  } | null> {
    const { model_route, ...rest } = payload;
    const userLLM = resolveLLMForFeature('teaching', model_route);
    const hasCustomLLM = userLLM && (userLLM.profile_id || userLLM.api_key || userLLM.base_url || userLLM.model || (userLLM.thinking_level && userLLM.thinking_level !== 'auto'));
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    const tok = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Client-ID': getClientId(),
    };
    if (tok) headers['Authorization'] = `Bearer ${tok}`;
    const res = await fetch(`${base}/api/teaching/courses/${encodeURIComponent(courseId)}/ai-turn/stream`, {
      method: 'POST',
      signal,
      headers,
      body: JSON.stringify(hasCustomLLM ? { ...rest, llm: userLLM } : rest),
    });
    let finalDone: {
      detail?: TeachingCourseDetail;
      message?: TeachingMessage;
      quiz_launch?: TeachingQuizLaunch;
      switch_lesson?: TeachingLessonSwitch;
    } | null = null;
    await consumeChatSSE(res, (evt) => {
      if (evt.type === 'error') {
        const msg = evt.data?.error || 'AI 教学导师响应失败';
        onEvent(evt);
        throw new Error(msg);
      }
      if (evt.type === 'done') {
        finalDone = evt.data || null;
      }
      onEvent(evt);
    });
    return finalDone;
  },
  async submitTeachingQuizCallback(
    courseId: string,
    payload: TeachingQuizCallbackPayload,
  ): Promise<{ detail: TeachingCourseDetail; student_message?: TeachingMessage; ai_prompt: string }> {
    return req(`/api/teaching/courses/${encodeURIComponent(courseId)}/quiz-callback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async exportTeachingCourseBook(courseId: string): Promise<Book> {
    const res = await req<{ book: Book }>(`/api/teaching/courses/${encodeURIComponent(courseId)}/export-book`, {
      method: 'POST',
    });
    return { ...res.book, storage: 'cloud' };
  },
  async upsertTeachingBook(
    courseId: string,
    payload: { id?: string; section?: string; title: string; description?: string; sort_order?: number },
  ): Promise<TeachingCourseBook> {
    const res = await req<{ book: TeachingCourseBook }>(`/api/teaching/courses/${encodeURIComponent(courseId)}/books`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.book;
  },
  async deleteTeachingBook(courseId: string, bookId: string): Promise<void> {
    await req(`/api/teaching/courses/${encodeURIComponent(courseId)}/books/${encodeURIComponent(bookId)}`, {
      method: 'DELETE',
    });
  },
  async getTeachingCourseDoc(courseId: string, docId: string): Promise<TeachingCourseDoc> {
    const res = await req<{ doc: TeachingCourseDoc }>(
      `/api/teaching/courses/${encodeURIComponent(courseId)}/docs/${encodeURIComponent(docId)}`,
    );
    return res.doc;
  },
  async upsertTeachingDoc(
    courseId: string,
    payload: {
      id?: string;
      book_id?: string;
      lesson_id?: string;
      doc_kind?: string;
      title: string;
      content_md: string;
      summary?: string;
      sort_order?: number;
    },
  ): Promise<TeachingCourseDoc> {
    const res = await req<{ doc: TeachingCourseDoc }>(`/api/teaching/courses/${encodeURIComponent(courseId)}/docs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.doc;
  },
  async deleteTeachingDoc(courseId: string, docId: string): Promise<void> {
    await req(`/api/teaching/courses/${encodeURIComponent(courseId)}/docs/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
  },
  async reportTeachingToCoordinator(
    courseId: string,
    payload: {
      lesson_id?: string;
      status?: string;
      grasp_score?: number;
      summary: string;
      strengths?: string[];
      blockers?: string[];
      suggested_plan_adjust?: string;
    },
  ): Promise<{ message: TeachingMessage; doc?: TeachingCourseDoc }> {
    return req(`/api/teaching/courses/${encodeURIComponent(courseId)}/report`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // --- Multi-Friend & Multi-AI Collaborative Authoring (v1.6.0) ---
  async listCollabProjects(): Promise<CollabProject[]> {
    const res = await req<{ projects: CollabProject[] }>('/api/collab/projects');
    return res.projects || [];
  },
  async createCollabProject(payload: {
    title?: string;
    description?: string;
    target_kind?: 'book' | 'doc';
    target_id?: string;
    friend_ids?: string[];
    ai_policy?: string;
  }): Promise<CollabProjectDetail> {
    const res = await req<{ detail: CollabProjectDetail }>('/api/collab/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.detail;
  },
  async getCollabProject(id: string): Promise<CollabProjectDetail> {
    const res = await req<{ detail: CollabProjectDetail }>(`/api/collab/projects/${encodeURIComponent(id)}`);
    return res.detail;
  },
  async inviteCollabMember(
    projectId: string,
    payload: { friend_id: string; role?: 'editor' | 'reviewer' | 'viewer'; ai_alias?: string; ai_enabled?: boolean },
  ): Promise<CollabMember> {
    const res = await req<{ member: CollabMember }>(`/api/collab/projects/${encodeURIComponent(projectId)}/invite`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.member;
  },
  async respondCollabInvite(projectId: string, accept: boolean): Promise<void> {
    await req(`/api/collab/projects/${encodeURIComponent(projectId)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    });
  },
  async updateCollabMember(
    projectId: string,
    userId: string,
    payload: { role?: string; ai_alias?: string; ai_enabled?: boolean },
  ): Promise<void> {
    await req(`/api/collab/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  async toggleCollabDocLock(projectId: string, docId: string, action: 'acquire' | 'release'): Promise<CollabDocLock | undefined> {
    const res = await req<{ lock?: CollabDocLock }>(`/api/collab/projects/${encodeURIComponent(projectId)}/lock`, {
      method: 'POST',
      body: JSON.stringify({ doc_id: docId, action }),
    });
    return res.lock;
  },
  async saveCollabDoc(
    projectId: string,
    payload: { doc_id: string; title: string; content: string; summary?: string },
  ): Promise<Document> {
    const res = await req<{ doc: Document }>(`/api/collab/projects/${encodeURIComponent(projectId)}/docs/save`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.doc;
  },
  async createCollabChapter(projectId: string, title: string, content = ''): Promise<Document> {
    const res = await req<{ doc: Document }>(`/api/collab/projects/${encodeURIComponent(projectId)}/chapters`, {
      method: 'POST',
      body: JSON.stringify({ title, content }),
    });
    return res.doc;
  },
  async createCollabProposal(
    projectId: string,
    payload: { doc_id: string; proposed_content: string; summary?: string },
  ): Promise<CollabProposal> {
    const res = await req<{ proposal: CollabProposal }>(`/api/collab/projects/${encodeURIComponent(projectId)}/proposals`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.proposal;
  },
  async resolveCollabProposal(projectId: string, propId: string, action: 'merge' | 'reject'): Promise<void> {
    await req(`/api/collab/projects/${encodeURIComponent(projectId)}/proposals/${encodeURIComponent(propId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },
  async addCollabComment(
    projectId: string,
    payload: { doc_id?: string; anchor_text?: string; content: string },
  ): Promise<CollabComment> {
    const res = await req<{ comment: CollabComment }>(`/api/collab/projects/${encodeURIComponent(projectId)}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.comment;
  },
  async resolveCollabComment(projectId: string, commentId: string, resolved: boolean): Promise<void> {
    await req(`/api/collab/projects/${encodeURIComponent(projectId)}/comments/${encodeURIComponent(commentId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolved }),
    });
  },
  async postCollabMessage(projectId: string, content: string): Promise<CollabMessage> {
    const res = await req<{ message: CollabMessage }>(`/api/collab/projects/${encodeURIComponent(projectId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
    return res.message;
  },
  async invokeCollabAITurn(
    projectId: string,
    payload: { action: 'discuss' | 'coordinate' | 'draft_chapter' | 'review_consistency'; doc_id?: string; prompt?: string; model_route?: FeatureModelRoute },
  ): Promise<{ message: CollabMessage; proposal?: CollabProposal }> {
    const { model_route, ...rest } = payload;
    const userLLM = resolveLLMForFeature('collab', model_route);
    return req(`/api/collab/projects/${encodeURIComponent(projectId)}/ai-turn`, {
      method: 'POST',
      timeoutMs: 0,
      body: JSON.stringify(userLLM ? { ...rest, llm: userLLM } : rest),
    });
  },
  async listReadingInsights(): Promise<ReadingInsightRecord[]> {
    const res = await req<{ items?: ReadingInsightRecord[] }>('/api/kb/reading');
    return Array.isArray(res.items) ? res.items : [];
  },
  async updateReadingProgress(payload: {
    target_type: 'doc' | 'book';
    target_id: string;
    progress_pct?: number;
    delta_seconds: number;
    last_doc_id?: string;
    last_chapter_idx?: number;
  }): Promise<ReadingInsightRecord | null> {
    const res = await req<{ item?: ReadingInsightRecord }>('/api/kb/reading/progress', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.item || null;
  },
  async estimateStudyTime(payload: {
    target_type: 'doc' | 'book';
    target_id: string;
    storage: 'local' | 'cloud';
    title: string;
    content?: string;
    chapters?: Array<{ title: string; group_name?: string; content: string }>;
    words_per_minute?: number;
    force?: boolean;
  }): Promise<{ cached: boolean; item: ReadingInsightRecord }> {
    const userLLM = resolveLLMForFeature('reading_study_time');
    const hasCustomLLM = userLLM && (userLLM.profile_id || userLLM.api_key || userLLM.base_url || userLLM.model || (userLLM.thinking_level && userLLM.thinking_level !== 'auto'));
    const body = {
      ...payload,
      words_per_minute: payload.words_per_minute || loadReadingPrefs().words_per_minute,
      ...(hasCustomLLM ? { llm: userLLM } : {}),
    };
    return req<{ cached: boolean; item: ReadingInsightRecord }>('/api/kb/reading/study-time', {
      method: 'POST',
      timeoutMs: 0,
      body: JSON.stringify(body),
    });
  },
  async getMemoryDecks(): Promise<{
    initialized: boolean;
    decks: any[];
    deleted_ids: Array<{ id: string; deleted_at: string }>;
  }> {
    return req('/api/memory/decks');
  },
  async putMemoryDecks(payload: {
    decks: any[];
    deleted_ids?: Array<{ id: string; deleted_at: string }>;
  }): Promise<{
    initialized: boolean;
    decks: any[];
    deleted_ids: Array<{ id: string; deleted_at: string }>;
  }> {
    return req('/api/memory/decks', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  async getToolboxCatalog(): Promise<{
    catalog: ToolboxCatalogItem[];
    installed_tools: string[];
    workbench_tools: WorkbenchToolsConfig;
    official_docs_share_id?: string;
  }> {
    if (IS_PORTABLE_EDITION) {
      const localWb = loadWorkbenchToolsPrefs(null, activeAccountId);
      const installedIDs = workbenchToInstalledIDs(localWb);
      const set = new Set(installedIDs);
      return {
        catalog: PORTABLE_BUILTIN_CATALOG.map((it) => ({
          ...it,
          installed: it.preset || set.has(it.id),
        })),
        installed_tools: installedIDs,
        workbench_tools: localWb,
      };
    }
    const res = await req<{
      catalog: ToolboxCatalogItem[];
      installed_tools?: string[];
      workbench_tools: WorkbenchToolsConfig;
      official_docs_share_id?: string;
    }>('/api/toolbox/catalog');
    return {
      catalog: res.catalog || [],
      installed_tools: res.installed_tools || workbenchToInstalledIDs(res.workbench_tools || DEFAULT_WORKBENCH_TOOLS),
      workbench_tools: res.workbench_tools || DEFAULT_WORKBENCH_TOOLS,
      official_docs_share_id: res.official_docs_share_id || '',
    };
  },
  async installToolboxTools(toolIds: string[], catalogHints?: ToolboxCatalogItem[]): Promise<{
    catalog: ToolboxCatalogItem[];
    installed_tools: string[];
    workbench_tools: WorkbenchToolsConfig;
    official_docs_share_id?: string;
  }> {
    const clean = Array.from(new Set((toolIds || []).map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)));
    if (IS_PORTABLE_EDITION) {
      const patch: Partial<WorkbenchToolsConfig> = {};
      for (const id of clean) {
        if (OPTIONAL_TOOL_KEYS.includes(id as keyof WorkbenchToolsConfig)) {
          patch[id as keyof WorkbenchToolsConfig] = true;
        }
      }
      saveLocalWorkbenchToolsPrefs(patch, activeAccountId);
      return this.getToolboxCatalog();
    }
    const res = await req<{
      catalog: ToolboxCatalogItem[];
      installed_tools?: string[];
      workbench_tools: WorkbenchToolsConfig;
      official_docs_share_id?: string;
    }>('/api/toolbox/install', {
      method: 'POST',
      body: JSON.stringify({ tool_ids: clean }),
    });
    const nextCatalog = res.catalog || catalogHints || [];
    await ensureNativeToolboxPackages(clean, nextCatalog);
    const nextWb = saveLocalWorkbenchToolsPrefs(res.workbench_tools || workbenchFromInstalledIDs(clean), activeAccountId);
    return {
      catalog: nextCatalog,
      installed_tools: res.installed_tools || workbenchToInstalledIDs(nextWb),
      workbench_tools: nextWb,
      official_docs_share_id: res.official_docs_share_id || '',
    };
  },
  async uninstallToolboxTools(toolIds: string[], opts?: { clearData?: boolean }): Promise<{
    catalog: ToolboxCatalogItem[];
    installed_tools: string[];
    workbench_tools: WorkbenchToolsConfig;
    official_docs_share_id?: string;
  }> {
    const clean = Array.from(new Set((toolIds || []).map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)));
    const clearData = Boolean(opts?.clearData);
    if (clearData) {
      clearLocalToolUserData(clean, activeAccountId);
    }
    if (IS_PORTABLE_EDITION) {
      const patch: Partial<WorkbenchToolsConfig> = {};
      for (const id of clean) {
        if (OPTIONAL_TOOL_KEYS.includes(id as keyof WorkbenchToolsConfig)) {
          patch[id as keyof WorkbenchToolsConfig] = false;
        }
      }
      saveLocalWorkbenchToolsPrefs(patch, activeAccountId);
      return this.getToolboxCatalog();
    }
    const res = await req<{
      catalog: ToolboxCatalogItem[];
      installed_tools?: string[];
      workbench_tools: WorkbenchToolsConfig;
      official_docs_share_id?: string;
    }>('/api/toolbox/uninstall', {
      method: 'POST',
      body: JSON.stringify({ tool_ids: clean, clear_data: clearData }),
    });
    await removeNativeToolboxPackages(clean);
    const nextWb = saveLocalWorkbenchToolsPrefs(res.workbench_tools || DEFAULT_WORKBENCH_TOOLS, activeAccountId);
    return {
      catalog: res.catalog || [],
      installed_tools: res.installed_tools || workbenchToInstalledIDs(nextWb),
      workbench_tools: nextWb,
      official_docs_share_id: res.official_docs_share_id || '',
    };
  },
  async evaluateCalculator(payload: Record<string, any>): Promise<Record<string, any>> {
    const res = await req<{ result: Record<string, any> }>('/api/tools/calculator/eval', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.result || res;
  },
  async listSchedulerTasks(): Promise<SchedulerTask[]> {
    const res = await req<{ tasks?: SchedulerTask[] }>('/api/scheduler/tasks');
    return Array.isArray(res.tasks) ? res.tasks : [];
  },
  async saveSchedulerTask(task: Partial<SchedulerTask>): Promise<SchedulerTask> {
    const hasId = Boolean(task.id && !String(task.id).startsWith('local_') && String(task.id).startsWith('sch_'));
    const path = hasId ? `/api/scheduler/tasks/${encodeURIComponent(String(task.id))}` : '/api/scheduler/tasks';
    const res = await req<{ task: SchedulerTask }>(path, {
      method: hasId ? 'PUT' : 'POST',
      body: JSON.stringify(task),
    });
    return res.task;
  },
  async toggleSchedulerTask(id: string, enabled: boolean): Promise<SchedulerTask> {
    const res = await req<{ task: SchedulerTask }>(`/api/scheduler/tasks/${encodeURIComponent(id)}/toggle`, {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    });
    return res.task;
  },
  async deleteSchedulerTask(id: string): Promise<void> {
    await req(`/api/scheduler/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async runSchedulerTask(id: string): Promise<SchedulerLogEntry> {
    const res = await req<{ log: SchedulerLogEntry }>(`/api/scheduler/tasks/${encodeURIComponent(id)}/run`, {
      method: 'POST',
    });
    return res.log;
  },
  async listSchedulerLogs(taskId = '', limit = 80): Promise<SchedulerLogEntry[]> {
    const qs = new URLSearchParams();
    if (taskId) qs.set('task_id', taskId);
    qs.set('limit', String(limit));
    const res = await req<{ logs?: SchedulerLogEntry[] }>(`/api/scheduler/logs?${qs.toString()}`);
    return Array.isArray(res.logs) ? res.logs : [];
  },
  async claimSchedulerTask(
    taskId: string,
    occurrenceKey: string,
    executedBy: string,
    summary = '',
    status = 'success',
  ): Promise<{ claimed: boolean; log?: SchedulerLogEntry }> {
    return req('/api/scheduler/claim', {
      method: 'POST',
      body: JSON.stringify({ task_id: taskId, occurrence_key: occurrenceKey, executed_by: executedBy, summary, status }),
    });
  },
};

export function hasNativeToolboxCache(): boolean {
  if (typeof window === 'undefined' || IS_PORTABLE_EDITION) return false;
  return Boolean(window.go?.main?.App?.InstallToolboxPackage || window.LogosAndroidBridge?.installToolboxPackage);
}

export async function getLocalToolboxStatusMap(): Promise<Record<string, LocalToolboxPackageStatus>> {
  if (typeof window === 'undefined' || IS_PORTABLE_EDITION) return {};
  try {
    if (window.go?.main?.App?.GetLocalToolboxStatus) {
      return (await window.go.main.App.GetLocalToolboxStatus()) || {};
    }
    if (window.LogosAndroidBridge?.getLocalToolboxStatus) {
      return JSON.parse(window.LogosAndroidBridge.getLocalToolboxStatus() || '{}') || {};
    }
  } catch {
    // ignore parse or IPC errors
  }
  return {};
}

export async function ensureNativeToolboxPackages(toolIds: string[], catalog: ToolboxCatalogItem[]): Promise<void> {
  if (typeof window === 'undefined' || IS_PORTABLE_EDITION) return;
  const isDesktop = Boolean(window.go?.main?.App?.InstallToolboxPackage);
  const isAndroid = Boolean(window.LogosAndroidBridge?.installToolboxPackage);
  if (!isDesktop && !isAndroid) return;

  const localMap = await getLocalToolboxStatusMap();
  const token = getAuthToken();
  const missing: ToolboxCatalogItem[] = [];
  for (const tid of toolIds) {
    const item = catalog.find((c) => c.id === tid);
    if (!item || item.preset || !item.download_url) continue;
    const local = localMap[tid];
    const hashMatch = !item.sha256 || !local?.sha256 || local.sha256 === item.sha256;
    const verMatch = !item.version || !local?.version || local.version === item.version;
    if (!local?.installed || !hashMatch || !verMatch) {
      missing.push(item);
    }
  }
  if (missing.length === 0) return;

  const tidTask = taskStatus.start({
    title: translateText('下载工作台工具模块', 'Download Workbench Tool Modules'),
    detail: translateText(`准备下载 ${missing.length} 个组件…`, `Preparing ${missing.length} modules…`),
    total: missing.length,
    current: 0,
    progress: 0,
  });
  try {
    for (let i = 0; i < missing.length; i++) {
      const item = missing[i];
      taskStatus.update(tidTask, {
        current: i,
        progress: Math.round((i * 100) / missing.length),
        detail: `${item.name} (${item.version})`,
      });
      const dlUrl = item.download_url || `/api/toolbox/packages/${item.id}/index.js`;
      if (isDesktop && window.go?.main?.App?.InstallToolboxPackage) {
        await window.go.main.App.InstallToolboxPackage(item.id, dlUrl, item.version, item.sha256 || '', token);
      } else if (isAndroid && window.LogosAndroidBridge?.installToolboxPackage) {
        const rawRes = window.LogosAndroidBridge.installToolboxPackage(item.id, dlUrl, item.version, item.sha256 || '', token);
        const parsed = JSON.parse(rawRes || '{}');
        if (!parsed.ok) {
          throw new Error(parsed.error || `Failed to install ${item.id}`);
        }
      }
    }
    taskStatus.finish(tidTask, translateText(`已加载 ${missing.length} 个工具包至本机`, `Loaded ${missing.length} local tool packages`));
  } catch (err: any) {
    taskStatus.fail(tidTask, err?.message || translateText('工作台工具下载失败', 'Workbench tool download failed'));
    throw err;
  }
}

export function clearLocalToolUserData(toolIds: string[], accountId = activeAccountId): void {
  try {
    const prefixes: Record<string, string[]> = {
      infovault: ['logos_infovault_', 'portable_logos_infovault_'],
      memory: ['logos_memory_', 'portable_logos_memory_'],
      scheduler: ['logos_scheduler_', 'portable_logos_scheduler_'],
      calculator: ['logos_calc_', 'portable_logos_calc_'],
      planner: ['logos_planner_', 'portable_logos_planner_'],
      resume: ['logos_resume_', 'logos_fdoc_', 'portable_logos_resume_', 'portable_logos_fdoc_'],
      sage_quotes: ['logos_quotes_', 'portable_logos_quotes_'],
      recorder: ['logos_recorder_', 'portable_logos_recorder_'],
      quiz: ['logos_quiz_', 'portable_logos_quiz_'],
      teaching: ['logos_teaching_'],
    };
    const matchers = toolIds.flatMap((id) => prefixes[id] || [`logos_${id}_`]);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (matchers.some((p) => k.startsWith(p))) {
        if (!accountId || k.includes(accountId) || !k.includes('_u_')) {
          keysToRemove.push(k);
        }
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {}
}

export async function removeNativeToolboxPackages(toolIds: string[]): Promise<void> {
  if (typeof window === 'undefined' || IS_PORTABLE_EDITION) return;
  for (const tid of toolIds) {
    try {
      if (window.go?.main?.App?.UninstallToolboxPackage) {
        await window.go.main.App.UninstallToolboxPackage(tid);
      } else if (window.LogosAndroidBridge?.uninstallToolboxPackage) {
        window.LogosAndroidBridge.uninstallToolboxPackage(tid);
      }
    } catch {
      // ignore local cleanup failures
    }
  }
}

export async function downloadSharedItemFile(itemId: string, fallbackFilename: string): Promise<{ savedPath?: string; filename: string }> {
  const base = getDefaultServerUrl().replace(/\/+$/, '');
  const res = await fetch(`${base}/api/share/items/${encodeURIComponent(itemId)}/download`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    let errMsg = `下载失败 (${res.status})`;
    try {
      const j = await res.json();
      if (j?.error) errMsg = j.error;
    } catch {}
    throw new Error(errMsg);
  }
  const cd = res.headers.get('Content-Disposition') || '';
  let filename = fallbackFilename;
  const m = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (m && m[1]) {
    try {
      filename = decodeURIComponent(m[1]);
    } catch {}
  }
  const blob = await res.blob();
  return saveBlobToDevice(blob, filename);
}
