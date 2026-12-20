import { Book, Collection, DocSummary } from '../types';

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

export function isDocEffectivelyArchived(
  doc: { archived?: boolean; book_id?: string; collection_id?: string; storage?: string } | null | undefined,
  books: Book[],
  collections?: Collection[],
): boolean {
  if (!doc) return false;
  if (doc.archived) return true;
  const docStore = doc.storage || '';
  if (doc.book_id) {
    const parent = books.find((b) => b.id === doc.book_id && (!docStore || !b.storage || b.storage === docStore));
    if (parent?.archived) return true;
    if (parent?.collection_id && collections?.length) {
      const col = collections.find((c) => c.id === parent.collection_id && (!docStore || !c.storage || c.storage === docStore));
      if (col?.archived) return true;
    }
  }
  if (doc.collection_id && collections?.length) {
    const col = collections.find((c) => c.id === doc.collection_id && (!docStore || !c.storage || c.storage === docStore));
    if (col?.archived) return true;
  }
  return false;
}

export function sanitizeCoverValue(cover?: string, fallback = ''): string {
  const v = (cover || '').trim();
  if (!v) return fallback;
  if (isCustomImageCover(v)) return v;
  return fallback;
}

export function extractPrimaryH1(markdown: string): string {
  const lines = (markdown || '').split('\n');
  let inFence = false;
  let fenceChar = '';
  for (const raw of lines) {
    const line = raw.replace(/\r$/, '');
    const fenceMatch = /^\s*(```|~~~)/.exec(line);
    if (fenceMatch) {
      const ch = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = ch;
      } else if (ch === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (!inFence) {
      const m = /^#\s+(.+?)\s*#*$/.exec(line.trim());
      if (m && m[1].trim()) {
        return m[1].trim();
      }
    }
  }
  return '';
}

export type DerivedDocKind = 'markdown' | 'fdoc' | 'resume' | 'sheet' | 'quotes' | 'plan' | 'handwriting';

export function hasFDocSuffix(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith('.fdoc.md');
}

export function hasResumeDocSuffix(docPath?: string): boolean {
  const low = String(docPath || '').trim().toLowerCase();
  return low.endsWith('.resume.md') || low.endsWith('.fdoc.md');
}

export function hasLegacyResumeDocSuffix(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith('.resume.md');
}

export function hasSheetDocSuffix(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith('.sheet.md');
}

export function hasQuotesDocSuffix(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith('.quotes.md');
}

export function hasPlanDocSuffix(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith('.plan.md');
}

export function hasHandwritingDocSuffix(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith('.lhw');
}

export function splitDerivedDocExt(p: string): { stem: string; ext: string } {
  const s = String(p || '');
  const low = s.toLowerCase();
  for (const suf of ['.fdoc.md', '.sheet.md', '.quotes.md', '.resume.md', '.plan.md', '.lhw', '.markdown', '.md']) {
    if (low.endsWith(suf)) {
      return { stem: s.slice(0, s.length - suf.length), ext: s.slice(s.length - suf.length) };
    }
  }
  return { stem: s, ext: '.md' };
}

export function stripDerivedDocExt(nameOrPath: string): string {
  return splitDerivedDocExt(nameOrPath).stem;
}

export function detectDocKind(docPath?: string, content?: string): DerivedDocKind {
  if (hasHandwritingDocSuffix(docPath)) return 'handwriting';
  if (hasSheetDocSuffix(docPath)) return 'sheet';
  if (hasQuotesDocSuffix(docPath)) return 'quotes';
  if (hasFDocSuffix(docPath)) return 'fdoc';
  if (hasLegacyResumeDocSuffix(docPath)) return 'resume';
  if (hasPlanDocSuffix(docPath)) return 'plan';
  const norm = String(content || '').trim();
  if (norm.startsWith('{') && norm.includes('"logos-handwriting"')) return 'handwriting';
  if (/^\s*@(?:sheet|tab)(?:\s|$)/m.test(norm)) return 'sheet';
  if (/^\s*@quotes?(?:\s|$)/m.test(norm)) return 'quotes';
  if (/^\s*@(?:doc|resume|profile|table|split|section|image|stamp)(?:\s|$)/m.test(norm) || /^`{3,}\s*(?:resume|fdoc)(?:\s|$)/im.test(norm)) {
    return 'fdoc';
  }
  return 'markdown';
}

export function sanitizeDocFileStem(title: string): string {
  const cleaned = stripDerivedDocExt(title || '')
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || '未命名笔记';
}

export function deriveUnifiedDocMeta(
  content: string,
  currentPath = '',
  targetBookSlug?: string,
  fallbackTitle = '',
  forceExt?: '.md' | '.fdoc.md' | '.resume.md' | '.sheet.md' | '.quotes.md' | '.plan.md' | '.lhw',
): { title: string; path: string } {
  const normalizedPath = (currentPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const rawBase = normalizedPath.split('/').pop() || '';
  const split = splitDerivedDocExt(rawBase);
  const pathStem = split.stem.trim();

  let resolvedExt: string = forceExt || '';
  if (!resolvedExt) {
    if (hasHandwritingDocSuffix(normalizedPath)) resolvedExt = '.lhw';
    else if (hasSheetDocSuffix(normalizedPath)) resolvedExt = '.sheet.md';
    else if (hasQuotesDocSuffix(normalizedPath)) resolvedExt = '.quotes.md';
    else if (hasFDocSuffix(normalizedPath)) resolvedExt = '.fdoc.md';
    else if (hasLegacyResumeDocSuffix(normalizedPath)) resolvedExt = '.resume.md';
    else if (hasPlanDocSuffix(normalizedPath)) resolvedExt = '.plan.md';
    else {
      const detected = detectDocKind('', content);
      if (detected === 'handwriting') resolvedExt = '.lhw';
      else if (detected === 'sheet') resolvedExt = '.sheet.md';
      else if (detected === 'quotes') resolvedExt = '.quotes.md';
      else if (detected === 'fdoc' || detected === 'resume') resolvedExt = '.fdoc.md';
      else resolvedExt = '.md';
    }
  }

  const isSpecialStructured = ['.fdoc.md', '.resume.md', '.sheet.md', '.quotes.md', '.lhw'].includes(resolvedExt);
  const h1 = isSpecialStructured ? '' : extractPrimaryH1(content);
  const defaultTitle =
    resolvedExt === '.lhw'
      ? '手写笔记'
      : resolvedExt === '.sheet.md'
        ? '数据表格'
        : resolvedExt === '.quotes.md'
          ? '智者知明'
          : resolvedExt === '.fdoc.md' || resolvedExt === '.resume.md'
            ? '格式化文档'
            : resolvedExt === '.plan.md'
              ? '计划表'
              : '未命名笔记';
  const title = h1 || stripDerivedDocExt((fallbackTitle || '').trim()) || pathStem || defaultTitle;
  const safeStem = sanitizeDocFileStem(title);

  let dir = '';
  if (targetBookSlug !== undefined) {
    dir = targetBookSlug ? targetBookSlug.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '') : '';
  } else {
    const parts = normalizedPath.split('/');
    if (parts.length > 1) {
      parts.pop();
      dir = parts.join('/');
    }
  }

  return {
    title,
    path: dir ? `${dir}/${safeStem}${resolvedExt}` : `${safeStem}${resolvedExt}`,
  };
}

export function nextUntitledDocTitle(
  existingDocs: Array<{ title: string; book_id?: string; storage?: string }>,
  bookId = '',
  storage?: string,
): string {
  const used = new Set(
    existingDocs
      .filter((d) => (d.book_id || '') === (bookId || '') && (!storage || (d.storage || 'local') === storage))
      .map((d) => (d.title || '').trim()),
  );
  if (!used.has('未命名笔记')) return '未命名笔记';
  for (let i = 2; i < 500; i++) {
    const cand = `未命名笔记 ${i}`;
    if (!used.has(cand)) return cand;
  }
  return `未命名笔记 ${Date.now().toString().slice(-4)}`;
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

export interface SmartGroupSlice<T> {
  name: string;
  totalCount: number;
  collapsed: boolean;
  continued: boolean;
  items: T[];
}

export function computeSmartRowBudget(containerHeightPx: number, rowHeightPx = 38, minRows = 6, maxRows = 28): number {
  if (!containerHeightPx || !Number.isFinite(containerHeightPx) || containerHeightPx <= 0) {
    return 10;
  }
  const count = Math.floor((containerHeightPx - 12) / rowHeightPx);
  return Math.max(minRows, Math.min(maxRows, count));
}

/**
 * Dynamically paginates grouped items based on expanded/collapsed group state and container capacity.
 * Collapsed groups occupy only 1 visual row and do not waste page slots on hidden children.
 */
export function buildSmartGroupedPages<T>(
  groups: Array<{ name: string; items: T[] }>,
  isGroupCollapsed: (groupName: string) => boolean,
  maxRowsPerPage: number,
  requestedPage: number,
): {
  page: number;
  totalPages: number;
  totalVisibleRows: number;
  pages: Array<SmartGroupSlice<T>[]>;
  slices: SmartGroupSlice<T>[];
} {
  const budget = Math.max(4, Math.floor(maxRowsPerPage || 10));
  const pages: Array<SmartGroupSlice<T>[]> = [];
  let currentPage: SmartGroupSlice<T>[] = [];
  let currentWeight = 0;
  let totalVisibleRows = 0;

  const flushPage = () => {
    if (currentPage.length > 0) {
      pages.push(currentPage);
      currentPage = [];
      currentWeight = 0;
    }
  };

  for (const grp of groups) {
    if (!grp.items || grp.items.length === 0) continue;
    if (!grp.name) {
      for (const it of grp.items) {
        totalVisibleRows += 1;
        if (currentWeight + 1 > budget && currentPage.length > 0) {
          flushPage();
        }
        const tail = currentPage[currentPage.length - 1];
        if (tail && tail.name === '') {
          tail.items.push(it);
        } else {
          currentPage.push({ name: '', totalCount: grp.items.length, collapsed: false, continued: false, items: [it] });
        }
        currentWeight += 1;
      }
      continue;
    }

    const collapsed = isGroupCollapsed(grp.name);
    if (collapsed) {
      totalVisibleRows += 1;
      if (currentWeight + 1 > budget && currentPage.length > 0) {
        flushPage();
      }
      currentPage.push({
        name: grp.name,
        totalCount: grp.items.length,
        collapsed: true,
        continued: false,
        items: [],
      });
      currentWeight += 1;
      continue;
    }

    totalVisibleRows += 1 + grp.items.length;
    // Ensure a group header has room for at least 1 child on the same page
    if (currentWeight + 2 > budget && currentPage.length > 0) {
      flushPage();
    }
    let slice: SmartGroupSlice<T> = {
      name: grp.name,
      totalCount: grp.items.length,
      collapsed: false,
      continued: false,
      items: [],
    };
    currentPage.push(slice);
    currentWeight += 1;

    for (const it of grp.items) {
      if (currentWeight + 1 > budget && slice.items.length > 0) {
        flushPage();
        slice = {
          name: grp.name,
          totalCount: grp.items.length,
          collapsed: false,
          continued: true,
          items: [],
        };
        currentPage.push(slice);
        currentWeight = 1;
      }
      slice.items.push(it);
      currentWeight += 1;
    }
  }

  flushPage();
  const totalPages = Math.max(1, pages.length);
  const safePage = Math.max(0, Math.min(requestedPage, totalPages - 1));
  return {
    page: safePage,
    totalPages,
    totalVisibleRows,
    pages,
    slices: pages[safePage] || [],
  };
}
