export interface DesktopPickerRoot {
  id: string;
  label: string;
  path: string;
  kind: 'quick' | 'drive';
}

export interface DesktopPickerEntry {
  name: string;
  path: string;
  isDir: boolean;
  sizeBytes: number;
  modTimeMs: number;
  ext: string;
  isHidden: boolean;
}

export interface DesktopFilePickerRequest {
  id: number;
  mode: 'open' | 'save';
  title?: string;
  accept?: string;
  multiple?: boolean;
  defaultFilename?: string;
  resolve: (paths: string[] | null) => void;
}

type DesktopPickerListener = (req: DesktopFilePickerRequest | null) => void;

const listeners = new Set<DesktopPickerListener>();
let reqSeq = 0;
let activeRequest: DesktopFilePickerRequest | null = null;
let interceptorInstalled = false;

export function getDesktopPickerApp(): any {
  return (window as any)?.go?.main?.App;
}

export function isDesktopCustomPickerAvailable(): boolean {
  const app = getDesktopPickerApp();
  return Boolean(app && typeof app.ListLocalRoots === 'function' && typeof app.ListLocalDir === 'function');
}

function notify() {
  for (const fn of listeners) {
    try {
      fn(activeRequest);
    } catch {}
  }
}

export function subscribeDesktopFilePicker(fn: DesktopPickerListener): () => void {
  listeners.add(fn);
  try {
    fn(activeRequest);
  } catch {}
  return () => {
    listeners.delete(fn);
  };
}

export function resolveActiveDesktopPicker(paths: string[] | null) {
  const cur = activeRequest;
  activeRequest = null;
  notify();
  if (cur) {
    try {
      cur.resolve(paths);
    } catch {}
  }
}

export function openDesktopFilePicker(opts: {
  mode: 'open' | 'save';
  title?: string;
  accept?: string;
  multiple?: boolean;
  defaultFilename?: string;
}): Promise<string[] | null> {
  if (!isDesktopCustomPickerAvailable()) {
    return Promise.resolve(null);
  }
  if (activeRequest) {
    const prev = activeRequest;
    activeRequest = null;
    try {
      prev.resolve(null);
    } catch {}
  }
  return new Promise<string[] | null>((resolve) => {
    activeRequest = {
      id: ++reqSeq,
      mode: opts.mode,
      title: opts.title,
      accept: opts.accept,
      multiple: Boolean(opts.multiple),
      defaultFilename: opts.defaultFilename,
      resolve,
    };
    notify();
  });
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const len = bin.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export async function pickDesktopSavePath(defaultFilename: string, title?: string): Promise<string | null> {
  if (!isDesktopCustomPickerAvailable()) return null;
  const res = await openDesktopFilePicker({
    mode: 'save',
    title: title || '选择保存位置',
    defaultFilename: defaultFilename || 'logos_export.bin',
  });
  return res && res.length > 0 ? res[0] : null;
}

export async function pickDesktopFiles(opts?: {
  accept?: string;
  multiple?: boolean;
  title?: string;
  maxBytes?: number;
}): Promise<File[] | null> {
  const app = getDesktopPickerApp();
  if (!isDesktopCustomPickerAvailable() || typeof app?.ReadLocalFileBase64 !== 'function') {
    return null;
  }
  const paths = await openDesktopFilePicker({
    mode: 'open',
    title: opts?.title || (opts?.multiple ? '选择文件（可多选）' : '选择文件'),
    accept: opts?.accept,
    multiple: opts?.multiple,
  });
  if (!paths || paths.length === 0) return null;

  const files: File[] = [];
  for (const p of paths) {
    const res = await app.ReadLocalFileBase64(p, opts?.maxBytes || 64 * 1024 * 1024);
    if (!res || res.error || !res.base64) {
      throw new Error(res?.error || `读取文件失败: ${p}`);
    }
    const bytes = base64ToUint8Array(String(res.base64));
    const blob = new Blob([bytes as unknown as BlobPart], { type: String(res.mimeType || 'application/octet-stream') });
    files.push(new File([blob], String(res.filename || p.split(/[\\/]/).pop() || 'file'), { type: blob.type }));
  }
  return files;
}

export async function pickDesktopPreviewFile(opts?: {
  accept?: string;
  title?: string;
}): Promise<{
  cancelled: boolean;
  id?: string;
  filename?: string;
  mimeType?: string;
  sizeBytes?: number;
  url?: string;
  error?: string;
}> {
  const app = getDesktopPickerApp();
  if (!isDesktopCustomPickerAvailable() || typeof app?.OpenLocalFileAsPreview !== 'function') {
    return { cancelled: true };
  }
  const paths = await openDesktopFilePicker({
    mode: 'open',
    title: opts?.title || '选择要在程序内预览的本地文件',
    accept: opts?.accept,
    multiple: false,
  });
  if (!paths || paths.length === 0) return { cancelled: true };
  const res = await app.OpenLocalFileAsPreview(paths[0]);
  if (!res) return { cancelled: true };
  return res;
}

export async function pickDesktopImageDataURL(title?: string): Promise<{
  cancelled: boolean;
  filename?: string;
  mimeType?: string;
  dataUrl?: string;
  error?: string;
}> {
  const app = getDesktopPickerApp();
  if (!isDesktopCustomPickerAvailable() || typeof app?.ReadLocalFileBase64 !== 'function') {
    return { cancelled: true };
  }
  const paths = await openDesktopFilePicker({
    mode: 'open',
    title: title || '选择图片文件',
    accept: 'image/*',
    multiple: false,
  });
  if (!paths || paths.length === 0) return { cancelled: true };
  const res = await app.ReadLocalFileBase64(paths[0], 5 * 1024 * 1024);
  if (!res) return { cancelled: true };
  if (res.error) return { cancelled: false, error: String(res.error) };
  if (!String(res.mimeType || '').toLowerCase().startsWith('image/')) {
    return { cancelled: false, error: '请选择图片文件（PNG/JPG/WEBP/GIF/BMP）' };
  }
  return {
    cancelled: false,
    filename: String(res.filename || 'image'),
    mimeType: String(res.mimeType || 'image/png'),
    dataUrl: String(res.dataUrl || ''),
  };
}

export function parseAcceptExtensions(accept?: string): { exts: Set<string>; label: string } {
  const raw = String(accept || '').trim();
  const exts = new Set<string>();
  if (!raw || raw === '*/*') {
    return { exts, label: '' };
  }
  const mimeMap: Record<string, string[]> = {
    'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.avif'],
    'audio/*': ['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac', '.webm', '.opus'],
    'video/*': ['.mp4', '.webm', '.mov', '.mkv', '.avi'],
    'text/*': ['.txt', '.md', '.markdown', '.csv', '.json', '.xml', '.yaml', '.yml', '.log', '.tex'],
    'application/pdf': ['.pdf'],
    'application/json': ['.json'],
    'text/csv': ['.csv'],
    'text/markdown': ['.md', '.markdown'],
    'image/png': ['.png'],
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/webp': ['.webp'],
    'image/gif': ['.gif'],
    'image/svg+xml': ['.svg'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    'application/msword': ['.doc'],
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
    'application/vnd.ms-powerpoint': ['.ppt'],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
    'application/vnd.ms-excel': ['.xls'],
  };
  for (const part of raw.split(',')) {
    const tok = part.trim().toLowerCase();
    if (!tok) continue;
    if (tok.startsWith('.')) {
      exts.add(tok);
    } else if (mimeMap[tok]) {
      mimeMap[tok].forEach((e) => exts.add(e));
    } else if (tok === 'image/jpg') {
      exts.add('.jpg');
      exts.add('.jpeg');
    }
  }
  if (exts.size === 0) return { exts, label: '' };
  const preview = Array.from(exts).slice(0, 6).join(', ');
  return { exts, label: exts.size > 6 ? `${preview}…` : preview };
}

async function handleInterceptedFileInput(input: HTMLInputElement) {
  try {
    const files = await pickDesktopFiles({
      accept: input.accept || undefined,
      multiple: input.multiple,
    });
    if (!files || files.length === 0) {
      // Cancelled cleanly: never crash, never emit bogus errors.
      try {
        input.value = '';
      } catch {}
      return;
    }
    const dt = new DataTransfer();
    for (const f of files) {
      dt.items.add(f);
    }
    try {
      input.files = dt.files;
    } catch {
      Object.defineProperty(input, 'files', { value: dt.files, configurable: true });
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  } catch (err) {
    console.warn('Desktop custom file picker read error:', err);
    try {
      input.value = '';
    } catch {}
  }
}

/**
 * Intercepts all <input type="file"> clicks (direct, label-activated, or programmatic .click())
 * on Windows Desktop so the OS native dialog is never invoked inside WebView2.
 */
export function installDesktopFileInputInterceptor(): () => void {
  if (interceptorInstalled || !isDesktopCustomPickerAvailable()) {
    return () => {};
  }
  interceptorInstalled = true;

  const onCaptureClick = (ev: MouseEvent) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    let fileInput: HTMLInputElement | null = null;
    if (target instanceof HTMLInputElement && target.type === 'file') {
      fileInput = target;
    } else if (target.closest) {
      const lbl = target.closest('label');
      if (lbl) {
        const htmlFor = lbl.getAttribute('for');
        if (htmlFor) {
          const el = document.getElementById(htmlFor);
          if (el instanceof HTMLInputElement && el.type === 'file') {
            fileInput = el;
          }
        } else {
          const inner = lbl.querySelector('input[type="file"]');
          if (inner instanceof HTMLInputElement) {
            fileInput = inner;
          }
        }
      }
    }
    if (!fileInput || fileInput.disabled) return;
    ev.preventDefault();
    ev.stopPropagation();
    void handleInterceptedFileInput(fileInput);
  };

  const origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function patchedFileInputClick(this: HTMLInputElement) {
    if (this.type === 'file' && !this.disabled && isDesktopCustomPickerAvailable()) {
      void handleInterceptedFileInput(this);
      return;
    }
    return origClick.call(this);
  };

  window.addEventListener('click', onCaptureClick, true);

  return () => {
    interceptorInstalled = false;
    window.removeEventListener('click', onCaptureClick, true);
    HTMLInputElement.prototype.click = origClick;
  };
}
