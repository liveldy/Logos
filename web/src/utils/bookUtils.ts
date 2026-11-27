import { Book, DocSummary } from '../types';

export const COVER_PRESETS = [
  { id: 'slate-cobalt', label: '深海钴蓝' },
  { id: 'astral-cobalt', label: '冰川蔚蓝' },
  { id: 'arctic-cyan', label: '极地青岚' },
  { id: 'forest-emerald', label: '松林翠玉' },
  { id: 'crimson-ink', label: '丹砂绛红' },
] as const;

export const SIDEBAR_PAGE_SIZE = 12;
export const BOOK_DOC_PAGE_SIZE = 12;
export const SHARE_TOC_PAGE_SIZE = 16;

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=]+$/i;
const MAX_COVER_DATA_BYTES = 450 * 1024;

export function isCustomImageCover(cover?: string): boolean {
  const v = (cover || '').trim();
  if (!v) return false;
  if (/^https?:\/\//i.test(v)) return true;
  if (v.startsWith('/') && !v.startsWith('//')) return true;
  return SAFE_DATA_IMAGE_RE.test(v);
}

export function sanitizeCoverValue(cover?: string, fallback = 'slate-cobalt'): string {
  const v = (cover || '').trim();
  if (!v) return fallback;
  if (isCustomImageCover(v)) return v;
  if (/^[a-z0-9_-]{1,64}$/i.test(v)) return v;
  return fallback;
}

export function formatDataUrlSize(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return '';
  const b64Len = dataUrl.length - comma - 1;
  const approxBytes = Math.max(0, Math.round((b64Len * 3) / 4));
  if (approxBytes < 1024) return `${approxBytes} B`;
  return `${Math.round(approxBytes / 1024)} KB`;
}

export function blobToBookCoverDataUrl(blob: Blob, maxDim = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!blob || (blob.type && !blob.type.startsWith('image/'))) {
      reject(new Error('请选择有效的图片文件'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!rawUrl.startsWith('data:image/')) {
        reject(new Error('不支持的图片格式'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const tryEncode = (dim: number, quality: number): string => {
          const scale = Math.min(1, dim / Math.max(img.width || 1, img.height || 1));
          const cw = Math.max(1, Math.round(img.width * scale));
          const ch = Math.max(1, Math.round(img.height * scale));
          const cvs = document.createElement('canvas');
          cvs.width = cw;
          cvs.height = ch;
          const ctx = cvs.getContext('2d');
          if (!ctx) return '';
          // White paper base guarantees crisp rendering for transparent PNG/SVG artwork
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          return cvs.toDataURL('image/jpeg', quality);
        };

        let out = tryEncode(maxDim, 0.86);
        if (out.length > MAX_COVER_DATA_BYTES) {
          out = tryEncode(380, 0.78);
        }
        if (out.length > MAX_COVER_DATA_BYTES) {
          out = tryEncode(300, 0.7);
        }
        if (!out || !SAFE_DATA_IMAGE_RE.test(out)) {
          if (SAFE_DATA_IMAGE_RE.test(rawUrl) && rawUrl.length <= MAX_COVER_DATA_BYTES) {
            resolve(rawUrl);
            return;
          }
          reject(new Error('封面图片处理失败，请换一张图片重试'));
          return;
        }
        resolve(out);
      };
      img.onerror = () => reject(new Error('无法解码所选图片'));
      img.src = rawUrl;
    };
    reader.readAsDataURL(blob);
  });
}

export function sortDocsList(docs: DocSummary[], mode: 'manual' | 'name' | 'date'): DocSummary[] {
  const copy = [...docs];
  if (mode === 'name') {
    copy.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
  } else if (mode === 'date') {
    copy.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  } else {
    copy.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  }
  return copy;
}

export interface GroupedDocsBucket {
  name: string;
  docs: DocSummary[];
}

export function groupConsecutiveDocs(docs: DocSummary[]): GroupedDocsBucket[] {
  const buckets: GroupedDocsBucket[] = [];
  for (const d of docs) {
    const g = (d.group_name || '').trim();
    const prev = buckets[buckets.length - 1];
    if (prev && prev.name === g) {
      prev.docs.push(d);
    } else {
      buckets.push({ name: g, docs: [d] });
    }
  }
  return buckets;
}

export function groupAndOrderBookDocs(book: Book, bookDocs: DocSummary[]): {
  groups: GroupedDocsBucket[];
  orderedAll: DocSummary[];
} {
  const mode = book.sort_mode || 'manual';
  const sorted = sortDocsList(bookDocs, mode);
  const groupOrder: string[] = [];
  const map = new Map<string, DocSummary[]>();
  for (const d of sorted) {
    const g = (d.group_name || '').trim();
    if (!map.has(g)) {
      map.set(g, []);
      groupOrder.push(g);
    }
    map.get(g)!.push(d);
  }
  if (mode !== 'manual') {
    groupOrder.sort((a, b) => {
      if (a === '' && b !== '') return -1;
      if (b === '' && a !== '') return 1;
      return a.localeCompare(b, 'zh-CN');
    });
  }
  const groups = groupOrder.map((name) => ({ name, docs: map.get(name) || [] }));
  const orderedAll = groups.flatMap((g) => g.docs);
  return { groups, orderedAll };
}

export function paginateOrderedDocs(
  orderedAll: DocSummary[],
  page: number,
  pageSize = BOOK_DOC_PAGE_SIZE,
  showAll = false,
): {
  page: number;
  totalPages: number;
  startIndex: number;
  items: DocSummary[];
  groups: GroupedDocsBucket[];
} {
  const total = orderedAll.length;
  if (showAll || total <= pageSize) {
    return {
      page: 0,
      totalPages: 1,
      startIndex: 0,
      items: orderedAll,
      groups: groupConsecutiveDocs(orderedAll),
    };
  }
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const startIndex = safePage * pageSize;
  const items = orderedAll.slice(startIndex, startIndex + pageSize);
  return {
    page: safePage,
    totalPages,
    startIndex,
    items,
    groups: groupConsecutiveDocs(items),
  };
}
