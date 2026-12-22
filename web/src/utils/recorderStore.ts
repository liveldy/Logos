export interface RecorderSegment {
  start: number;
  end: number;
  text: string;
}

export interface RecorderItem {
  id: string;
  title: string;
  mime_type: string;
  size_bytes: number;
  duration_sec: number;
  language: string;
  transcript: string;
  segments: RecorderSegment[];
  notes: string;
  summary: string;
  tags: string[];
  stt_engine: string;
  has_audio: boolean;
  audio_url?: string;
  created_at: string;
  updated_at: string;
}

export interface RecorderSTTStatus {
  ok: boolean;
  local_available: boolean;
  local_engine: string;
  available_engines: string[];
  default_model?: string;
  models: string[];
  ffmpeg: boolean;
  official_audio: boolean;
}

export function formatRecorderDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(rem)}` : `${pad(mins)}:${pad(rem)}`;
}

export function formatRecorderBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function toSrtTime(sec: number): string {
  const msTotal = Math.max(0, Math.round((sec || 0) * 1000));
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  const p2 = (n: number) => String(n).padStart(2, '0');
  const p3 = (n: number) => String(n).padStart(3, '0');
  return `${p2(h)}:${p2(m)}:${p2(s)},${p3(ms)}`;
}

export function formatRecorderSrt(item: RecorderItem): string {
  if (item.segments && item.segments.length > 0) {
    return item.segments
      .map((seg, i) => `${i + 1}\n${toSrtTime(seg.start)} --> ${toSrtTime(Math.max(seg.end, seg.start + 0.5))}\n${(seg.text || '').trim()}\n`)
      .join('\n');
  }
  const lines = (item.transcript || '')
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!lines.length) return '';
  const total = Math.max(item.duration_sec || lines.length * 4, lines.length * 2);
  const step = total / lines.length;
  return lines
    .map((line, i) => `${i + 1}\n${toSrtTime(i * step)} --> ${toSrtTime((i + 1) * step)}\n${line}\n`)
    .join('\n');
}

export function formatRecorderMarkdown(item: RecorderItem): string {
  const parts: string[] = [`# ${item.title || '录音记录'}`];
  const meta: string[] = [];
  if (item.created_at) meta.push(`时间：${new Date(item.created_at).toLocaleString()}`);
  if (item.duration_sec > 0) meta.push(`时长：${formatRecorderDuration(item.duration_sec)}`);
  if (item.stt_engine) meta.push(`转写引擎：${item.stt_engine}`);
  if (item.tags && item.tags.length > 0) meta.push(`标签：${item.tags.map((t) => `#${t}`).join(' ')}`);
  if (meta.length) parts.push(`> ${meta.join(' · ')}`);
  if (item.summary && item.summary.trim()) {
    parts.push(`## 摘要\n\n${item.summary.trim()}`);
  }
  if (item.notes && item.notes.trim()) {
    parts.push(`## 会议笔记\n\n${item.notes.trim()}`);
  }
  if (item.segments && item.segments.length > 0) {
    const segLines = item.segments.map((s) => `- **[${formatRecorderDuration(s.start)}]** ${(s.text || '').trim()}`);
    parts.push(`## 语音转写\n\n${segLines.join('\n')}`);
  } else if (item.transcript && item.transcript.trim()) {
    parts.push(`## 语音转写\n\n${item.transcript.trim()}`);
  }
  return parts.join('\n\n') + '\n';
}

export function audioExtFromMime(mimeType: string): string {
  const m = (mimeType || '').toLowerCase();
  if (m.includes('wav')) return '.wav';
  if (m.includes('mpeg') || m.includes('mp3')) return '.mp3';
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return '.m4a';
  if (m.includes('ogg') || m.includes('opus')) return '.ogg';
  if (m.includes('flac')) return '.flac';
  return '.webm';
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

// ---------- IndexedDB Local Store (Offline Portable Edition) ----------
const IDB_NAME = 'logos_recorder_idb_v1';
const IDB_VERSION = 1;
const STORE_META = 'items';
const STORE_BLOBS = 'blobs';

function openRecorderIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open recorder DB'));
  });
}

export async function idbListRecorderItems(): Promise<RecorderItem[]> {
  const db = await openRecorderIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const store = tx.objectStore(STORE_META);
    const req = store.getAll();
    req.onsuccess = () => {
      const arr = ((req.result || []) as RecorderItem[]).sort((a, b) =>
        (b.updated_at || '').localeCompare(a.updated_at || ''),
      );
      resolve(arr);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function idbSaveRecorderItem(item: RecorderItem, blob?: Blob | null): Promise<void> {
  const db = await openRecorderIDB();
  return new Promise((resolve, reject) => {
    const stores = blob ? [STORE_META, STORE_BLOBS] : [STORE_META];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore(STORE_META).put(item);
    if (blob) {
      tx.objectStore(STORE_BLOBS).put(blob, item.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetRecorderBlob(id: string): Promise<Blob | null> {
  const db = await openRecorderIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(id);
    req.onsuccess = () => resolve((req.result as Blob) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function idbDeleteRecorderItem(id: string): Promise<void> {
  const db = await openRecorderIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbClearAllRecorderData(): Promise<void> {
  try {
    const db = await openRecorderIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_META).clear();
      tx.objectStore(STORE_BLOBS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}
