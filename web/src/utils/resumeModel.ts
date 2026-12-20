import { api, getAuthToken, getClientId, getDefaultServerUrl, resolveArtifactUrl } from '../api';

export type FormattedDocType = 'resume' | 'invoice' | 'certificate' | 'id_card' | 'letter';

export interface ResumePresetInfo {
  id:
    | 'classic_grid'
    | 'editorial_center'
    | 'slate_band'
    | 'academic_navy'
    | 'clean_azure'
    | 'commercial_invoice'
    | 'honor_certificate'
    | 'id_badge_card'
    | 'formal_letter';
  doc_type: FormattedDocType;
  name: string;
  name_en: string;
  description: string;
  description_en: string;
  theme: 'cobalt' | 'slate' | 'emerald' | 'indigo' | 'charcoal' | 'navy' | 'azure';
  page?: 'A4' | 'A4-landscape' | 'card';
}

export const RESUME_PRESETS: ResumePresetInfo[] = [
  {
    id: 'classic_grid',
    doc_type: 'resume',
    name: '简历 · 经典方格表格式',
    name_en: 'Resume · Classic Box-Grid',
    description: '居中大标题与严谨全框网格排版，适合技术研发、政企及规范履历投递',
    description_en: 'Centered title with unified bordered grid table & portrait cell',
    theme: 'charcoal',
    page: 'A4',
  },
  {
    id: 'editorial_center',
    doc_type: 'resume',
    name: '简历 · 雅致居中双线版',
    name_en: 'Resume · Editorial Centered',
    description: '顶部双栏眉标与居中标题设计，双语分节副标题清爽高级',
    description_en: 'Dual-rule editorial top bar with centered typography and bilingual titles',
    theme: 'slate',
    page: 'A4',
  },
  {
    id: 'slate_band',
    doc_type: 'resume',
    name: '简历 · 极简灰阶首部版',
    name_en: 'Resume · Slate-Band',
    description: '浅灰极简首部条幅搭配左时间右正文的现代对称结构',
    description_en: 'Minimalist cool-slate header band with clean date-left / body-right timeline',
    theme: 'charcoal',
    page: 'A4',
  },
  {
    id: 'academic_navy',
    doc_type: 'resume',
    name: '简历 · 深蓝学术科研版',
    name_en: 'Resume · Academic Navy CV',
    description: '深海蓝醒目条幅与五栏能力概览表，适合科研、算法及学术履历',
    description_en: 'Deep navy banner bar with 5-column core metrics grid and research CV sections',
    theme: 'navy',
    page: 'A4',
  },
  {
    id: 'clean_azure',
    doc_type: 'resume',
    name: '简历 · 清爽海蓝通用版',
    name_en: 'Resume · Clean Azure',
    description: '干净留白首部配海蓝下划线分节标题，适合各类工程与产品岗位',
    description_en: 'Crisp white header with azure-underlined headings and sleek universal layout',
    theme: 'azure',
    page: 'A4',
  },
  {
    id: 'commercial_invoice',
    doc_type: 'invoice',
    name: '发票 · 商业结算发票',
    name_en: 'Invoice · Commercial Billing',
    description: '开票方/收票方双栏抬头、明细金额表、税额小计及对公付款说明',
    description_en: 'Dual-party billing header, itemized table, tax totals and payment terms',
    theme: 'charcoal',
    page: 'A4-landscape',
  },
  {
    id: 'honor_certificate',
    doc_type: 'certificate',
    name: '证书 · 横版荣誉奖状',
    name_en: 'Certificate · Honor Award',
    description: '横版 A4 双框礼仪版式、受奖人焦点排版与核验签章栏',
    description_en: 'Landscape A4 double-border frame with recipient spotlight and official seal',
    theme: 'navy',
    page: 'A4-landscape',
  },
  {
    id: 'id_badge_card',
    doc_type: 'id_card',
    name: '卡片 · 证件与身份卡片',
    name_en: 'Card · ID & Credential Badge',
    description: '固定比例横版证件卡面，含证件照、身份编号、部门与核验印章',
    description_en: 'Fixed-ratio credential badge card with portrait, ID number and seal',
    theme: 'slate',
    page: 'card',
  },
  {
    id: 'formal_letter',
    doc_type: 'letter',
    name: '函件 · 正式证明与通知函',
    name_en: 'Letter · Official Notice',
    description: '标准公文信头、发文字号、正文段落、落款签章一体排版',
    description_en: 'Formal letterhead, reference metadata, body text and stamped signature',
    theme: 'charcoal',
    page: 'A4',
  },
];

export const RESUME_THEME_PALETTES: Record<
  string,
  { label: string; labelEn: string; primary: string; softBg: string; border: string; ink: string }
> = {
  charcoal: { label: '经典黑灰', labelEn: 'Charcoal', primary: '#111827', softBg: '#f3f4f6', border: '#d1d5db', ink: '#111827' },
  slate: { label: '雅致板岩', labelEn: 'Slate Gray', primary: '#334155', softBg: '#f1f5f9', border: '#cbd5e1', ink: '#0f172a' },
  navy: { label: '深蓝学术', labelEn: 'Deep Navy', primary: '#1e3a5f', softBg: '#f1f5f9', border: '#cbd5e1', ink: '#0f172a' },
  azure: { label: '清爽海蓝', labelEn: 'Azure Sky', primary: '#0284c7', softBg: '#f0f9ff', border: '#bae6fd', ink: '#0f172a' },
  cobalt: { label: '钴蓝商务', labelEn: 'Cobalt Blue', primary: '#1d4ed8', softBg: '#eff6ff', border: '#bfdbfe', ink: '#0f172a' },
  emerald: { label: '松石青翠', labelEn: 'Emerald', primary: '#047857', softBg: '#ecfdf5', border: '#a7f3d0', ink: '#0f172a' },
  indigo: { label: '深靛科技', labelEn: 'Indigo', primary: '#4338ca', softBg: '#eef2ff', border: '#c7d2fe', ink: '#1e1b4b' },
};

export interface ResumeMeta {
  doc_type?: FormattedDocType;
  template: string;
  theme: string;
  accent: string;
  title: string;
  page: string;
  font_size: string;
  header_style: string;
  table_border: string;
}

export interface ResumeProfileExtra {
  key: string;
  value: string;
}

export interface ResumeProfile {
  name: string;
  role: string;
  phone: string;
  email: string;
  location: string;
  website: string;
  avatar: string;
  summary: string;
  extra: ResumeProfileExtra[];
}

export interface ResumeTableCell {
  text: string;
  colspan?: number;
  rowspan?: number;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  muted?: boolean;
  bg?: string;
  width?: string;
}

export interface ResumeTableRow {
  is_header?: boolean;
  cells: ResumeTableCell[];
}

export interface ResumeItemEntry {
  title: string;
  subtitle?: string;
  period?: string;
  badge?: string;
  lines?: string[];
}

export interface ResumeCardEntry {
  title: string;
  subtitle?: string;
  tag?: string;
  body?: string;
}

export type ResumeBlockLayout = 'cards' | 'timeline' | 'grid' | 'table' | 'kv_table' | 'bullets' | 'text';

export interface ResumeBlock {
  kind: 'table' | 'section' | 'split' | 'image' | 'stamp' | 'divider' | 'spacer';
  title?: string;
  en_title?: string;
  layout?: ResumeBlockLayout;
  cols?: string[];
  border?: string;
  compact?: boolean;
  src?: string;
  alt?: string;
  width?: string;
  height?: string;
  align?: 'left' | 'center' | 'right';
  caption?: string;
  stamp_text?: string;
  stamp_sub?: string;
  stamp_color?: string;
  rows?: ResumeTableRow[];
  items?: ResumeItemEntry[];
  cards?: ResumeCardEntry[];
  lines?: string[];
  left_blocks?: ResumeBlock[];
  right_blocks?: ResumeBlock[];
}

export interface ResumeSpec {
  meta: ResumeMeta;
  profile: ResumeProfile;
  blocks: ResumeBlock[];
}

const RE_SAFE_HEX = /^#[0-9a-fA-F]{3,8}$/;
const RE_SAFE_DIM = /^[0-9]+(\.[0-9]+)?(px|pt|mm|%|fr|em|rem)?$/;
const RE_FENCE_RESUME = /^`{3,}\s*(?:resume|fdoc)(?:\s+.*)?$/i;
const RE_FENCE_CLOSE = /^`{3,}\s*$/;
const RE_ATTR_PAIR = /([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/g;
const RE_CELL_DIRECT = /\{([^\n}]+)\}/g;
const RE_PROFILE_VAR = /\{\{\s*profile\.([a-zA-Z0-9_\-\u4e00-\u9fa5]+)\s*\}\}/g;

export function resolveResumePalette(theme?: string, customAccent?: string) {
  const key = (theme || 'cobalt').trim().toLowerCase();
  const base = RESUME_THEME_PALETTES[key] || RESUME_THEME_PALETTES.cobalt;
  const acc = (customAccent || '').trim();
  return {
    ...base,
    primary: RE_SAFE_HEX.test(acc) ? acc : base.primary,
  };
}

export function isSafeResumeImageURL(raw?: string): boolean {
  const u = (raw || '').trim();
  if (!u) return false;
  const low = u.toLowerCase();
  return (
    low === '/gemini.jpg' ||
    low === 'gemini.jpg' ||
    low.startsWith('http://') ||
    low.startsWith('https://') ||
    low.startsWith('data:image/') ||
    low.startsWith('vault://') ||
    low.startsWith('/api/auth/storage/download') ||
    low.startsWith('/uploads/') ||
    low.startsWith('/artifacts/')
  );
}

export function resolveResumeImageUrl(raw?: string): string {
  const u = (raw || '').trim();
  if (!u || !isSafeResumeImageURL(u)) return '';
  const low = u.toLowerCase();
  if (low === '/gemini.jpg' || low === 'gemini.jpg') {
    if (typeof window !== 'undefined' && window.location?.origin) {
      try {
        return new URL('gemini.jpg', window.location.origin).href;
      } catch {}
    }
    return '/gemini.jpg';
  }
  if (low.startsWith('data:image/')) return u;
  if (low.startsWith('vault://')) {
    const rest = u.slice('vault://'.length).replace(/^\/+/, '');
    const slash = rest.indexOf('/');
    if (slash > 0) {
      const scope = rest.slice(0, slash).toLowerCase() === 'artifacts' ? 'artifacts' : 'uploads';
      const rel = rest.slice(slash + 1);
      if (rel) return api.getCloudStorageDownloadUrl(scope, rel, false);
    }
    return '';
  }
  if (u.includes('/api/auth/storage/download')) {
    try {
      const base = getDefaultServerUrl();
      const parsed = new URL(u, base);
      const q = new URLSearchParams(parsed.search);
      const tok = getAuthToken();
      if (tok) {
        q.set('token', tok);
        q.delete('client_id');
      } else if (!q.get('client_id')) {
        q.set('client_id', getClientId());
      }
      return `${base.replace(/\/+$/, '')}/api/auth/storage/download?${q.toString()}`;
    } catch {
      return resolveArtifactUrl(u);
    }
  }
  if (low.startsWith('/artifacts/') || low.startsWith('/uploads/')) {
    return resolveArtifactUrl(u);
  }
  return u;
}

const RE_MD_IMG = /!\[([^\]]*)\]\(([^\s)]+)\)/g;

export async function inlineResumeImagesForDesktopPDF(htmlDoc: string): Promise<string> {
  const imgSrcMatches = Array.from(htmlDoc.matchAll(/<img([^>]*)\ssrc="([^"]+)"([^>]*)>/gi));
  if (imgSrcMatches.length === 0) return htmlDoc;
  const cache = new Map<string, string>();
  await Promise.all(
    Array.from(new Set(imgSrcMatches.map((m) => m[2]))).map(async (srcUrl) => {
      if (!srcUrl || srcUrl.startsWith('data:')) return;
      const decodedUrl = srcUrl.replace(/&amp;/g, '&');
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 5000);
      try {
        const resp = await fetch(decodedUrl, { signal: ctrl.signal });
        if (!resp.ok) return;
        const blob = await resp.blob();
        if (blob.size > 8 * 1024 * 1024) return;
        const dataUrl = await new Promise<string>((resolve) => {
          const fr = new FileReader();
          fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : '');
          fr.onerror = () => resolve('');
          fr.readAsDataURL(blob);
        });
        if (dataUrl) cache.set(srcUrl, dataUrl);
      } catch {
        // leave src intact if fetch blocked
      } finally {
        window.clearTimeout(t);
      }
    }),
  );
  if (cache.size === 0) return htmlDoc;
  return htmlDoc.replace(/<img([^>]*)\ssrc="([^"]+)"([^>]*)>/gi, (full, pre, srcUrl, post) => {
    const dataUri = cache.get(srcUrl);
    if (!dataUri) return full;
    return `<img${pre} src="${escapeHTMLText(dataUri)}"${post}>`;
  });
}

const RE_UNWRAPPED_DIRECTIVE = /^\s*@(?:doc|resume|profile|table|split|section|image|stamp)(?:\s|$)/m;

export function hasFDocSuffix(docPath?: string): boolean {
  const low = String(docPath || '').trim().toLowerCase();
  return low.endsWith('.fdoc.md') || low.endsWith('.resume.md');
}

export function extractResumeBlock(markdown: string, docPath?: string): { isResume: boolean; body: string; error?: string } {
  const norm = String(markdown || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = norm.split('\n');
  let openIdx = -1;
  let closeIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const tr = lines[i].trim();
    if (openIdx < 0) {
      if (RE_FENCE_RESUME.test(tr)) openIdx = i;
      continue;
    }
    if (RE_FENCE_CLOSE.test(tr)) {
      closeIdx = i;
      break;
    }
  }
  if (openIdx >= 0) {
    const end = closeIdx >= 0 ? closeIdx : lines.length;
    const body = lines.slice(openIdx + 1, end).join('\n').trim();
    if (!body) {
      return { isResume: true, body: '', error: '格式化文档内容不能为空' };
    }
    return { isResume: true, body };
  }
  const hasSuffix = hasFDocSuffix(docPath);
  if (hasSuffix || RE_UNWRAPPED_DIRECTIVE.test(norm)) {
    const body = norm.trim();
    if (!body) {
      return { isResume: true, body: '', error: '格式化文档内容不能为空' };
    }
    return { isResume: true, body };
  }
  const trimmed = norm.trim();
  if (trimmed.startsWith('{') && trimmed.includes('"profile"') && trimmed.includes('"blocks"')) {
    return { isResume: true, body: trimmed };
  }
  return { isResume: false, body: '' };
}

export function isResumeMarkdownDoc(markdown: string, docPath?: string): boolean {
  if (hasFDocSuffix(docPath)) {
    return true;
  }
  const norm = String(markdown || '').replace(/\r\n/g, '\n');
  return RE_UNWRAPPED_DIRECTIVE.test(norm) || norm.split('\n').some((ln) => RE_FENCE_RESUME.test(ln.trim()));
}

export function wrapResumeDocument(dslBody: string): string {
  const norm = String(dslBody || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = norm.split('\n');
  if (lines.length >= 2 && RE_FENCE_RESUME.test(lines[0].trim())) {
    let close = lines.length;
    for (let i = 1; i < lines.length; i += 1) {
      if (RE_FENCE_CLOSE.test(lines[i].trim())) {
        close = i;
        break;
      }
    }
    return lines.slice(1, close).join('\n').trim();
  }
  return norm.trim();
}

export function validateStrictResumeDoc(
  markdown: string,
  docPath?: string,
): {
  valid: boolean;
  isResume: boolean;
  error?: string;
  spec?: ResumeSpec;
  body?: string;
} {
  const ex = extractResumeBlock(markdown, docPath);
  if (!ex.isResume) {
    return { valid: true, isResume: false };
  }
  if (ex.error) {
    return { valid: false, isResume: true, error: ex.error };
  }
  const parsed = parseResumeDSL(ex.body);
  if (!parsed.spec || parsed.error) {
    return { valid: false, isResume: true, error: parsed.error || '简历语法解析失败' };
  }
  if (!parsed.spec.profile.name.trim() && parsed.spec.blocks.length === 0) {
    return { valid: false, isResume: true, error: '简历内容不完整，至少需要填写个人资料或包含表格/章节模块' };
  }
  return { valid: true, isResume: true, spec: parsed.spec, body: ex.body };
}

function parseDirectiveAttrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  RE_ATTR_PAIR.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RE_ATTR_PAIR.exec(s)) !== null) {
    const key = m[1].toLowerCase().trim();
    const val = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    out[key] = val;
  }
  return out;
}

function parseColsList(raw?: string): string[] | undefined {
  if (!raw || !raw.trim()) return undefined;
  const cols = raw
    .replace(/,/g, ' ')
    .split(/\s+/)
    .map((p) => p.trim())
    .filter((p) => p && RE_SAFE_DIM.test(p));
  return cols.length > 0 ? cols : undefined;
}

function splitPipeRow(line: string): string[] {
  let tr = line.trim();
  if (tr.startsWith('|')) tr = tr.slice(1);
  if (tr.endsWith('|') && !tr.endsWith('\\|')) tr = tr.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  let esc = false;
  for (let i = 0; i < tr.length; i += 1) {
    const ch = tr[i];
    if (esc) {
      cur += ch;
      esc = false;
      continue;
    }
    if (ch === '\\') {
      esc = true;
      continue;
    }
    if (ch === '|') {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

export function interpolateResumeVars(text: string, profile?: ResumeProfile): string {
  if (!profile || !text.includes('{{')) return text;
  const extraMap: Record<string, string> = {};
  for (const ex of profile.extra || []) {
    extraMap[ex.key.trim().toLowerCase()] = ex.value;
  }
  return text.replace(RE_PROFILE_VAR, (_tok, keyRaw: string) => {
    const key = keyRaw.trim().toLowerCase();
    switch (key) {
      case 'name':
        return profile.name;
      case 'role':
        return profile.role;
      case 'phone':
        return profile.phone;
      case 'email':
        return profile.email;
      case 'location':
        return profile.location;
      case 'website':
        return profile.website;
      case 'avatar':
        return profile.avatar;
      case 'summary':
        return profile.summary;
      default:
        return extraMap[key] || '';
    }
  });
}

function applyCellDirectiveToken(cell: ResumeTableCell | null, key: string, val: string): boolean {
  const k = key.trim().toLowerCase();
  const v = val.trim();
  switch (k) {
    case 'colspan':
    case 'cs': {
      const n = parseInt(v, 10);
      if (n > 1 && n <= 12 && cell) cell.colspan = n;
      return true;
    }
    case 'rowspan':
    case 'rs': {
      const n = parseInt(v, 10);
      if (n > 1 && n <= 12 && cell) cell.rowspan = n;
      return true;
    }
    case 'align':
      if ((v === 'left' || v === 'center' || v === 'right') && cell) cell.align = v;
      return true;
    case 'bold':
    case 'b':
      if (cell) cell.bold = !v || v === 'true' || v === '1';
      return true;
    case 'muted':
      if (cell) cell.muted = !v || v === 'true' || v === '1';
      return true;
    case 'bg':
      if (RE_SAFE_HEX.test(v) && cell) cell.bg = v;
      return true;
    case 'w':
    case 'width':
      if (RE_SAFE_DIM.test(v) && cell) cell.width = v;
      return true;
    default:
      return false;
  }
}

function stripAndParseCellDirectives(raw: string, cell: ResumeTableCell | null): string {
  return raw.replace(RE_CELL_DIRECT, (tok, innerRaw: string) => {
    const inner = String(innerRaw || '').trim();
    if (!inner) return tok;
    const parts = inner.split(/[;\s]+/).filter(Boolean);
    if (parts.length === 0) return tok;
    const parsed: Array<{ k: string; v: string }> = [];
    for (const part of parts) {
      const eq = part.indexOf('=');
      const k = eq >= 0 ? part.slice(0, eq) : part;
      const v = eq >= 0 ? part.slice(eq + 1) : '';
      if (!applyCellDirectiveToken(null, k, v)) return tok;
      parsed.push({ k, v });
    }
    for (const pr of parsed) {
      applyCellDirectiveToken(cell, pr.k, pr.v);
    }
    return '';
  });
}

function parseTableCell(raw: string, profile: ResumeProfile): ResumeTableCell {
  const cell: ResumeTableCell = { text: '' };
  const clean = stripAndParseCellDirectives(raw, cell);
  const decoded = clean.trim().replace(/<br\s*\/?>/gi, '\n');
  cell.text = interpolateResumeVars(decoded, profile);
  return cell;
}

function isTableSeparatorLine(line: string): boolean {
  const tr = line.trim();
  return tr.includes('-') && tr.includes('|') && /^[\|\-:\s]+$/.test(tr);
}

function createEmptySpec(): ResumeSpec {
  return {
    meta: {
      template: 'classic_grid',
      theme: 'charcoal',
      accent: '',
      title: '个人简历',
      page: 'A4',
      font_size: '9.8pt',
      header_style: 'grid_title',
      table_border: 'solid',
    },
    profile: {
      name: '',
      role: '',
      phone: '',
      email: '',
      location: '',
      website: '',
      avatar: '',
      summary: '',
      extra: [],
    },
    blocks: [],
  };
}

export function parseResumeDSL(raw: string, resolveVars = true): { spec: ResumeSpec | null; error?: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { spec: null, error: '简历 DSL 内容为空' };
  }
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as ResumeSpec;
      if (parsed && typeof parsed === 'object') {
        const base = createEmptySpec();
        const spec: ResumeSpec = {
          meta: { ...base.meta, ...(parsed.meta || {}) },
          profile: { ...base.profile, ...(parsed.profile || {}), extra: parsed.profile?.extra || [] },
          blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
        };
        return { spec };
      }
    } catch {
      return { spec: null, error: 'JSON 简历格式解析失败' };
    }
  }

  const spec = createEmptySpec();
  const lines = trimmed.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let mode: 'root' | 'meta' | 'profile' | 'table' | 'section' = 'root';
  let inSplit = false;
  let splitSide: 'left' | 'right' = 'left';
  let curSplit: ResumeBlock | null = null;
  let curBlock: ResumeBlock | null = null;
  let curItem: ResumeItemEntry | null = null;
  let curCard: ResumeCardEntry | null = null;

  const maybeInterp = (s: string) => (resolveVars ? interpolateResumeVars(s, spec.profile) : s);

  const flushSub = () => {
    if (!curBlock) return;
    if (curItem) {
      curBlock.items = curBlock.items || [];
      curBlock.items.push(curItem);
      curItem = null;
    }
    if (curCard) {
      curBlock.cards = curBlock.cards || [];
      curBlock.cards.push(curCard);
      curCard = null;
    }
  };

  const flushBlock = () => {
    flushSub();
    if (!curBlock) return;
    if (inSplit && curSplit) {
      if (splitSide === 'left') {
        curSplit.left_blocks = curSplit.left_blocks || [];
        curSplit.left_blocks.push(curBlock);
      } else {
        curSplit.right_blocks = curSplit.right_blocks || [];
        curSplit.right_blocks.push(curBlock);
      }
    } else {
      spec.blocks.push(curBlock);
    }
    curBlock = null;
  };

  const flushSplit = () => {
    flushBlock();
    if (curSplit) {
      spec.blocks.push(curSplit);
      curSplit = null;
    }
    inSplit = false;
  };

  for (const rawLine of lines) {
    const ln = rawLine.trim();
    if (mode === 'root' || mode === 'meta' || mode === 'profile') {
      if (ln.startsWith('#') || ln.startsWith('//')) continue;
    }

    if (ln === '@end') {
      if (mode === 'section' && (curItem || curCard)) {
        flushSub();
        continue;
      }
      if (mode === 'table' || mode === 'section') {
        flushBlock();
        mode = 'root';
        continue;
      }
      if (mode === 'meta' || mode === 'profile') {
        mode = 'root';
        continue;
      }
      if (mode === 'root' && inSplit) {
        flushSplit();
      }
      continue;
    }

    if (ln === '@doc' || ln.startsWith('@doc ') || ln === '@resume' || ln.startsWith('@resume ')) {
      flushBlock();
      mode = 'meta';
      const attrs = parseDirectiveAttrs(ln.replace(/^@(?:doc|resume)\s*/i, ''));
      if (attrs.type && ['resume', 'invoice', 'certificate', 'id_card', 'letter'].includes(attrs.type)) {
        spec.meta.doc_type = attrs.type as FormattedDocType;
      }
      if (attrs.template) spec.meta.template = attrs.template;
      if (attrs.theme) spec.meta.theme = attrs.theme;
      if (attrs.accent) spec.meta.accent = attrs.accent;
      if (attrs.title) spec.meta.title = attrs.title;
      if (attrs.page) spec.meta.page = attrs.page;
      if (attrs.header_style) spec.meta.header_style = attrs.header_style;
      if (attrs.table_border) spec.meta.table_border = attrs.table_border;
      continue;
    }
    if (ln === '@stamp' || ln.startsWith('@stamp ')) {
      flushBlock();
      const attrs = parseDirectiveAttrs(ln.slice(6));
      const stampBlk: ResumeBlock = {
        kind: 'stamp',
        stamp_text: maybeInterp(attrs.text || '核验签章'),
        stamp_sub: maybeInterp(attrs.sub || ''),
        stamp_color: attrs.color && RE_SAFE_HEX.test(attrs.color) ? attrs.color : '',
        align: (attrs.align as 'left' | 'center' | 'right') || 'right',
      };
      if (inSplit && curSplit) {
        if (splitSide === 'left') (curSplit.left_blocks = curSplit.left_blocks || []).push(stampBlk);
        else (curSplit.right_blocks = curSplit.right_blocks || []).push(stampBlk);
      } else {
        spec.blocks.push(stampBlk);
      }
      continue;
    }
    if (ln === '@divider' || ln.startsWith('@divider ')) {
      flushBlock();
      const blk: ResumeBlock = { kind: 'divider' };
      if (inSplit && curSplit) {
        if (splitSide === 'left') (curSplit.left_blocks = curSplit.left_blocks || []).push(blk);
        else (curSplit.right_blocks = curSplit.right_blocks || []).push(blk);
      } else spec.blocks.push(blk);
      continue;
    }
    if (ln === '@spacer' || ln.startsWith('@spacer ')) {
      flushBlock();
      const attrs = parseDirectiveAttrs(ln.slice(7));
      const blk: ResumeBlock = { kind: 'spacer', height: attrs.height && RE_SAFE_DIM.test(attrs.height) ? attrs.height : '14px' };
      if (inSplit && curSplit) {
        if (splitSide === 'left') (curSplit.left_blocks = curSplit.left_blocks || []).push(blk);
        else (curSplit.right_blocks = curSplit.right_blocks || []).push(blk);
      } else spec.blocks.push(blk);
      continue;
    }
    if (ln === '@profile') {
      flushBlock();
      mode = 'profile';
      continue;
    }
    if (ln === '@split' || ln.startsWith('@split ')) {
      flushSplit();
      const attrs = parseDirectiveAttrs(ln.slice(6));
      curSplit = { kind: 'split', cols: parseColsList(attrs.cols) || ['34%', '66%'], left_blocks: [], right_blocks: [] };
      inSplit = true;
      splitSide = 'left';
      mode = 'root';
      continue;
    }
    if (inSplit && ln === '@left') {
      flushBlock();
      splitSide = 'left';
      mode = 'root';
      continue;
    }
    if (inSplit && ln === '@right') {
      flushBlock();
      splitSide = 'right';
      mode = 'root';
      continue;
    }
    if (ln === '@table' || ln.startsWith('@table ')) {
      flushBlock();
      const attrs = parseDirectiveAttrs(ln.slice(6));
      curBlock = {
        kind: 'table',
        layout: 'table',
        title: attrs.title || '',
        cols: parseColsList(attrs.cols),
        border: attrs.border || '',
        compact: attrs.compact === 'true' || attrs.compact === '1',
        rows: [],
      };
      mode = 'table';
      continue;
    }
    if (ln === '@image' || ln.startsWith('@image ')) {
      flushBlock();
      const attrs = parseDirectiveAttrs(ln.slice(6));
      const imgBlk: ResumeBlock = {
        kind: 'image',
        title: attrs.title || '',
        src: maybeInterp(attrs.src || ''),
        alt: attrs.alt || '',
        width: attrs.width || '',
        height: attrs.height || '',
        align: (attrs.align as 'left' | 'center' | 'right') || 'center',
        caption: attrs.caption || '',
      };
      if (inSplit && curSplit) {
        if (splitSide === 'left') {
          curSplit.left_blocks = curSplit.left_blocks || [];
          curSplit.left_blocks.push(imgBlk);
        } else {
          curSplit.right_blocks = curSplit.right_blocks || [];
          curSplit.right_blocks.push(imgBlk);
        }
      } else {
        spec.blocks.push(imgBlk);
      }
      continue;
    }
    if (ln === '@section' || ln.startsWith('@section ')) {
      flushBlock();
      const attrs = parseDirectiveAttrs(ln.slice(8));
      curBlock = {
        kind: 'section',
        title: attrs.title || '',
        en_title: attrs.en_title || '',
        layout: (attrs.layout as ResumeBlockLayout) || 'cards',
        cols: parseColsList(attrs.cols),
        border: attrs.border || '',
        compact: attrs.compact === 'true' || attrs.compact === '1',
        rows: [],
        items: [],
        cards: [],
        lines: [],
      };
      mode = 'section';
      continue;
    }

    if (mode === 'meta') {
      if (!ln) continue;
      const idx = ln.indexOf(':');
      if (idx > 0) {
        const k = ln.slice(0, idx).trim().toLowerCase();
        let v = ln.slice(idx + 1).trim();
        const commentIdx = v.indexOf(' #');
        if (commentIdx >= 0) v = v.slice(0, commentIdx).trim();
        if (k === 'doc_type' || k === 'type') {
          if (['resume', 'invoice', 'certificate', 'id_card', 'letter'].includes(v)) {
            spec.meta.doc_type = v as FormattedDocType;
          }
        } else if (k === 'template') spec.meta.template = v;
        else if (k === 'theme') spec.meta.theme = v;
        else if (k === 'accent') spec.meta.accent = v;
        else if (k === 'title') spec.meta.title = v;
        else if (k === 'page') spec.meta.page = v;
        else if (k === 'font_size' || k === 'fontsize') {
          if (RE_SAFE_DIM.test(v)) spec.meta.font_size = v;
        } else if (k === 'header_style' || k === 'header_align') spec.meta.header_style = v;
        else if (k === 'table_border') spec.meta.table_border = v;
      }
    } else if (mode === 'profile') {
      if (!ln) continue;
      const idx = ln.indexOf(':');
      if (idx > 0) {
        const k = ln.slice(0, idx).trim();
        const lk = k.toLowerCase();
        const v = ln.slice(idx + 1).trim();
        if (lk === 'name') spec.profile.name = v;
        else if (lk === 'role' || lk === 'title' || lk === 'position') spec.profile.role = v;
        else if (lk === 'phone' || lk === 'tel') spec.profile.phone = v;
        else if (lk === 'email' || lk === 'mail') spec.profile.email = v;
        else if (lk === 'location' || lk === 'city' || lk === 'address') spec.profile.location = v;
        else if (lk === 'website' || lk === 'url' || lk === 'github') spec.profile.website = v;
        else if (lk === 'avatar' || lk === 'photo') spec.profile.avatar = v;
        else if (lk === 'summary' || lk === 'bio' || lk === 'about') spec.profile.summary = v.replace(/<br\s*\/?>/gi, '\n');
        else if (v) spec.profile.extra.push({ key: k, value: v });
      }
    } else if (mode === 'table' && curBlock) {
      if (!ln || isTableSeparatorLine(ln)) continue;
      const isHdr = ln.startsWith('@header ');
      const rowText = isHdr ? ln.slice(8).trim() : ln;
      const cells = splitPipeRow(rowText);
      if (cells.length > 0) {
        curBlock.rows = curBlock.rows || [];
        curBlock.rows.push({
          is_header: isHdr,
          cells: resolveVars
            ? cells.map((c) => parseTableCell(c, spec.profile))
            : cells.map((c) => ({
                ...parseTableCell(c, spec.profile),
                text: stripAndParseCellDirectives(c, null).trim().replace(/<br\s*\/?>/gi, '\n'),
              })),
        });
      }
    } else if (mode === 'section' && curBlock) {
      if (ln === '@item' || ln.startsWith('@item ')) {
        flushSub();
        const attrs = parseDirectiveAttrs(ln.slice(5));
        curItem = {
          title: maybeInterp(attrs.title || ''),
          subtitle: maybeInterp(attrs.subtitle || ''),
          period: maybeInterp(attrs.period || ''),
          badge: maybeInterp(attrs.badge || ''),
          lines: [],
        };
        continue;
      }
      if (ln === '@card' || ln.startsWith('@card ')) {
        flushSub();
        const attrs = parseDirectiveAttrs(ln.slice(5));
        curCard = {
          title: maybeInterp(attrs.title || ''),
          subtitle: maybeInterp(attrs.subtitle || ''),
          tag: maybeInterp(attrs.tag || ''),
          body: '',
        };
        continue;
      }
      if (!ln) continue;
      if (curBlock.layout === 'table' || curBlock.layout === 'kv_table') {
        if (isTableSeparatorLine(ln)) continue;
        const isHdr = ln.startsWith('@header ');
        const rowText = isHdr ? ln.slice(8).trim() : ln;
        const cells = splitPipeRow(rowText);
        if (cells.length > 0) {
          curBlock.rows = curBlock.rows || [];
          curBlock.rows.push({
            is_header: isHdr,
            cells: resolveVars
              ? cells.map((c) => parseTableCell(c, spec.profile))
              : cells.map((c) => ({ ...parseTableCell(c, spec.profile), text: c.replace(RE_CELL_DIRECT, '').trim() })),
          });
        }
      } else if (curItem) {
        curItem.lines = curItem.lines || [];
        curItem.lines.push(maybeInterp(ln));
      } else if (curCard) {
        const val = maybeInterp(ln);
        curCard.body = curCard.body ? `${curCard.body}\n${val}` : val;
      } else {
        curBlock.lines = curBlock.lines || [];
        curBlock.lines.push(maybeInterp(ln));
      }
    }
  }

  if (inSplit) flushSplit();
  else flushBlock();
  return { spec };
}

export function buildPresetResumeDSL(
  templateId: string,
  profileOverride?: Partial<ResumeProfile>,
  themeOverride?: string,
): string {
  const extraDefaults: ResumeProfileExtra[] = [
    { key: 'role_short', value: 'AI 智能体' },
    { key: 'since', value: '2023-12' },
    { key: 'exp_years', value: '3 年+ 多代演进' },
    { key: 'origin', value: 'Google DeepMind' },
    { key: 'track', value: '原生多模态' },
    { key: 'school', value: 'Google DeepMind Research · Gemini 实验室' },
    { key: 'degree', value: '前沿大模型' },
    { key: 'major', value: '多模态推理与全栈工程系统' },
  ];
  const mergedExtra = [...extraDefaults];
  if (profileOverride?.extra?.length) {
    const map = new Map<string, string>(extraDefaults.map((x) => [x.key, x.value]));
    for (const ex of profileOverride.extra) {
      if (ex.key?.trim() && ex.value?.trim()) map.set(ex.key.trim(), ex.value.trim());
    }
    const known = new Set(extraDefaults.map((x) => x.key));
    mergedExtra.length = 0;
    for (const def of extraDefaults) {
      mergedExtra.push({ key: def.key, value: map.get(def.key) || def.value });
    }
    for (const ex of profileOverride.extra) {
      const k = ex.key?.trim();
      if (k && !known.has(k) && ex.value?.trim()) {
        mergedExtra.push({ key: k, value: ex.value.trim() });
      }
    }
  }

  const p: ResumeProfile = {
    name: profileOverride?.name?.trim() || 'Gemini',
    role: profileOverride?.role?.trim() || 'AI 编程智能体 · 全栈架构与科研协作专家',
    phone: profileOverride?.phone?.trim() || '(+1) Gemini-AI',
    email: profileOverride?.email?.trim() || 'gemini@deepmind.example',
    location: profileOverride?.location?.trim() || 'Google DeepMind · 云端工作区',
    website: profileOverride?.website?.trim() || 'https://deepmind.google/technologies/gemini/',
    avatar: profileOverride?.avatar?.trim() || '/gemini.jpg',
    summary:
      profileOverride?.summary?.trim().replace(/\r?\n/g, '<br>') ||
      '擅长跨模态逻辑推理、高并发全栈系统研发与自动化质量验证，致力于以清晰、严谨、可追溯的方式交付可靠工程。<br>坚持深入理解需求边界、持续演进技术架构，并通过高质量人机协同提升研发与知识创作效率。',
    extra: mergedExtra,
  };

  const preset = RESUME_PRESETS.find((x) => x.id === templateId) || RESUME_PRESETS[0];
  const tpl = templateId && RESUME_PRESETS.some((x) => x.id === templateId) ? templateId : preset.id;
  const theme = themeOverride || preset.theme || 'charcoal';
  const hdrStyle =
    tpl === 'editorial_center'
      ? 'editorial_center'
      : tpl === 'slate_band'
        ? 'slate_band'
        : tpl === 'academic_navy'
          ? 'navy_bar'
          : tpl === 'clean_azure'
            ? 'clean_right'
            : 'grid_title';
  const tableBorder = tpl === 'classic_grid' ? 'solid' : tpl === 'academic_navy' ? 'light' : 'clean';

  const header = `@resume
template: ${tpl}
theme: ${theme}
page: A4
font_size: 9.8pt
header_style: ${hdrStyle}
table_border: ${tableBorder}
@end

@profile
name: ${p.name}
role: ${p.role}
phone: ${p.phone}
email: ${p.email}
location: ${p.location}
website: ${p.website}${p.avatar ? `\navatar: ${p.avatar}` : ''}
summary: ${p.summary}${p.extra.map((x) => (x.key && x.value ? `\n${x.key}: ${x.value}` : '')).join('')}
@end

`;

  if (tpl === 'commercial_invoice') {
    return `@doc type="invoice"
template: commercial_invoice
theme: charcoal
title: 电子发票（普通发票）
page: A4-landscape
font_size: 9.8pt
header_style: cn_invoice
table_border: solid
@end

@profile
name: 知明 Logos 科技有限公司
role: 26310000000100248861
phone: 2026年12月21日
email: 示例开票员
location: 示例采购单位 | 91000000MA00TEST01
website: 知明 Logos 科技有限公司 | 91000000MA00LOGO02
summary: ⊗ 壹佰零陆圆整 | ¥106.00 | ¥100.00 | ¥6.00
@end

@table title="电子发票明细" cols="24%,15%,7%,8%,11%,12%,11%,12%" border="clean"
@header 项目名称 | 规格型号 | 单位 | 数量 | 单价 | 金额 | 税率/征收率 | 税额
| *软件服务*云端知识库授权 | Standard | 套 | {align=right} 1 | {align=right} 80.00 | {align=right} 80.00 | {align=center} 6% | {align=right} 4.80 |
| *技术服务*部署与培训支持 | Online | 次 | {align=right} 1 | {align=right} 20.00 | {align=right} 20.00 | {align=center} 6% | {align=right} 1.20 |
@end

@section title="备注" layout="text"
本样本为知明 Logos 格式化文档内置演示数据，无真实税务效力。
@end`;
  }

  if (tpl === 'honor_certificate') {
    return `@doc type="certificate"
template: honor_certificate
theme: navy
title: 荣誉证书
page: A4-landscape
font_size: 13pt
header_style: cn_certificate
table_border: clean
@end

@profile
name: ${p.name}
role: 2026年知明平台创新年会
phone: 知明 Logos 创新研究院
email: 2026年12月
location: 知明平台用户协作中心
website: 同学
summary: 你完成的创新实践项目“知明 Logos 多端智能协同知识平台”荣获2026年知明平台创新年会“优秀案例”，指导导师：知明技术委员会。
@end

@section title="" layout="text"
特发此证，以资鼓励。
@end`;
  }

  if (tpl === 'id_badge_card') {
    return `@doc type="id_card"
template: id_badge_card
theme: ${themeOverride || 'slate'}
title: 知明 Logos 身份凭证卡
page: card
font_size: 9.6pt
header_style: card_split
table_border: clean
@end

@profile
name: ${p.name}
role: ${p.role}
phone: ID: LG-2026-042
email: ${p.email}
location: 核心架构与研发中心
website: 有效期至 2028-12-31
avatar: ${p.avatar || '/gemini.jpg'}
summary:
@end

@table cols="30%,70%" border="clean"
| {bold muted} 证件编号 | LG-2026-042 |
| {bold muted} 所属部门 | {{profile.location}} |
| {bold muted} 电子邮箱 | {{profile.email}} |
| {bold muted} 有效期限 | {{profile.website}} |
@end

@stamp text="在册有效" sub="LOGOS PASS" color="#047857" align="right"`;
  }

  if (tpl === 'formal_letter') {
    return `@doc type="letter"
template: formal_letter
theme: ${themeOverride || 'charcoal'}
title: 正式通知函
page: A4
font_size: 10.2pt
header_style: letter_head
table_border: clean
@end

@profile
name: 知明 Logos 平台办公室
role: 函件编号：LG-N-2026-102
phone: 2026 年 12 月 21 日
email: contact@logos.example
location: 上海市浦东新区
website:
summary:
@end

@section title="致：相关协作团队与项目成员" layout="text"
现就知明 Logos 平台文档规范升级与多端协同发布事宜通知如下：

- 自 v2.1.4 版本起，原简历文档格式统一升级为 **格式化文档（.fdoc.md）**，完整支持简历、商业发票、荣誉证书、身份卡片及正式函件五类结构化预设。
- 历史 \`.resume.md\` 文档仍可正常打开与导出，新建与另存文档将默认保存为 \`.fdoc.md\`。
- 请各协作方及时同步工作台工具与最新模板规范，如有疑问请联系平台办公室。
@end

@spacer height="28px"

@stamp text="正式签发" sub="2026-12-21" color="#334155" align="right"`;
  }

  if (tpl === 'editorial_center') {
    return `${header}@section title="工作经验" en_title="WORK EXPERIENCE" layout="cards"
@item title="知明 Logos · 多端智能工程平台" subtitle="首席 AI 研发架构师" period="2024-06 ~ 至今"
- 主导高并发 Go 服务架构与 React/TypeScript、Wails 桌面端、Android 移动端三端协同演进，保障核心工作流稳定交付。
- 设计声明式科学绘图内核（信号流图 / 方框图 / 物理电路 / 地质剖面）与严格固定 A4 排版简历引擎，端到端零偏移渲染。
@end
@item title="Google DeepMind · 多模态协同实验室" subtitle="智能体系统工程师" period="2023-12 ~ 2024-05"
- 搭建高可靠沙盒工具调用协议、长上下文代码检索管线与自动化回归验证体系，复杂任务一次性通过率显著提升。
@end
@end

@section title="项目经历" en_title="PROJECT EXPERIENCE" layout="cards"
@item title="Logos 多端知识库与教学协同体系" subtitle="核心负责人" period="2025-01 ~ 至今"
- 构筑「总控规划 + 分讲子智能体」1对1 教学框架与书籍章节知识沉淀链路，打通公式编辑、文档转换与 PDF 导出。
- 实现个人资源仓图像内联解析与本地桌面端无头 PDF 打印流水线，全面适配离线便携与云端协同双模式。
@end
@end

@section title="教育背景" en_title="EDUCATION" layout="cards"
@item title="Google DeepMind Research" subtitle="多模态推理与全栈工程体系（核心研究架构）" period="2023-12 ~ 至今"
主修跨模态理解、程序综合推理、分布式系统设计与人机协作工程规范。
@end
@end

@section title="技能特长" en_title="SKILLS" layout="text"
后端架构 :: Go、SQLite WAL、高并发 REST/SSE 服务、Linux 自动化运维部署
前端跨端 :: TypeScript、React、Vite、Wails WebView2、Android Kotlin WebView
AI 与文档 :: 多模型智能体编排、Logos Markdown/LaTeX、结构化简历引擎与科学绘图
@end

@section title="自我评价" en_title="PROFILE" layout="text"
{{profile.summary}}
@end`;
  }

  if (tpl === 'slate_band') {
    return `${header}@section title="工作经验" en_title="WORK EXPERIENCE" layout="cards"
@item title="知明 Logos · 多端智能工程平台" subtitle="首席 AI 研发架构师" period="2024-06 ~ 至今"
- 负责服务端 Go 核心业务与桌面端/Android/Web 三端功能共创，主导文档转换、聚合搜索、测验与简历系统建设。
- 落地固定 A4 排版渲染引擎与流式应用内更新管道，持续优化多端响应速度与视觉一致度。
- 建立从静态类型检查到真实浏览器自动化验收的全链路质量门禁。
@end
@item title="Google DeepMind · 多模态协同实验室" subtitle="智能体系统工程师" period="2023-12 ~ 2024-05"
- 构建工具调用追踪、精确代码重构与多模态图像解析工作流，沉淀标准工程实践规范。
@end
@end

@section title="项目经历" en_title="PROJECT EXPERIENCE" layout="cards"
@item title="Logos 智能教研与资源仓集成系统" subtitle="系统负责人" period="2025-01 ~ 至今"
- 完成资源仓内部链接与外部图像统一安全解析、桌面端离线 PDF 内联打包与表格头像自动去重机制。
- 设计简洁专注的可选工作台机制，将结构化工具生成全部交由 AI 助手闭环处理。
@end
@end

@section title="教育背景" en_title="EDUCATION" layout="cards"
@item title="Google DeepMind Research" subtitle="多模态推理与全栈工程体系（核心研究架构）" period="2023-12 ~ 至今"
深耕程序综合推理、知识图谱检索优化与跨学科可视化渲染引擎研发。
@end
@end

@section title="技能特长" en_title="SKILLS" layout="text"
工程后端 :: Go、SQLite WAL、高并发 API、SSH/SFTP 自动化构建与发布
前端多端 :: React、TypeScript、CSS 固定排版与比例缩放视口设计
智能协作 :: 工具编排、长文档结构分析、LaTeX 公式与多模态图像理解
@end

@section title="自我评价" en_title="PROFILE" layout="text"
{{profile.summary}}
@end`;
  }

  if (tpl === 'academic_navy') {
    return `${header}@section title="核心能力 / 评测概况" layout="table" cols="20%,20%,20%,20%,20%" border="light"
@header 代码推理 | 多模态理解 | 工程架构 | 科学绘图 | 端到端交付
99.2 | 98.6 | 99.0 | 97.8 | 100%
@end

@section title="教育背景" layout="cards"
@item title="Google DeepMind Research" subtitle="多模态推理与全栈工程（核心架构体系）" period="2023-12 ~ 至今"
聚焦程序分析、符号-神经混合推理、多端知识工作台系统及高性能科学可视化研发。
@end
@end

@section title="科研实践" layout="cards"
@item title="Logos · 智能辅助学习与科学绘图课题" subtitle="核心研发智能体" period="2024-06 ~ 至今"
- 主导实现物理力学电路、控制信号流图、几何作图与地质剖面矢量内核，全平台保持一致 SVG 渲染输出。
- 构建 1 对 1 教学总控与子智能体协同范式，支持知识点书籍化整理与自动测验评分。
- 制定结构化简历声明式语法与固定 A4 无头排版导出协议，确保文档与 PDF 严格对齐。
@end
@item title="多模态长文档智能解析专项" subtitle="算法协作成员" period="2023-12 ~ 2024-05"
- 协同 RapidOCR、LaTeX-OCR 与 Python 文档解析 Worker，完成 PPTX/XLSX/PDF 到标准化 Markdown 的保真迁移。
- 建立检索排序优化与引用溯源校验机制，显著降低长上下文幻觉率。
@end
@end

@section title="项目经历" layout="cards"
@item title="跨平台离线便携知识工作台" subtitle="技术负责人" period="2024-10 ~ 至今"
- 实现标准版与单文件离线便携版双态数据隔离构建，完整保留本地 AI 协同、PDF 导出与词汇记忆练习体验。
- 打通应用内流式更新与安装进度回传，消除传统下载跳转带来的交互割裂感。
@end
@end

@section title="技能特长" layout="text"
理论基础 :: 多模态 Transformer 推理、程序静态分析、检索增强生成（RAG）
系统研发 :: Go 并发架构、React/TypeScript、Wails 桌面与 Android 混合引擎
科研工具 :: LaTeX 数学排版、PyMuPDF、矢量绘图 DSL、端到端自动化验证
@end

@section title="自我评价" layout="text"
{{profile.summary}}
@end`;
  }

  if (tpl === 'clean_azure') {
    return `${header}@section title="教育背景" layout="cards"
@item title="Google DeepMind Research" subtitle="多模态推理与全栈工程体系" period="2023-12 ~ 至今"
主修大型多模态模型逻辑推理、全栈系统工程架构及高精度自动化软件测试验证。
结合人机协同工作流，在复杂代码重构、科学可视化与多端文档排版场景持续稳定产出。
@end
@end

@section title="工作经验" layout="cards"
@item title="知明 Logos · 多端智能工程平台" subtitle="首席 AI 研发架构师" period="2024-06 ~ 至今"
- 负责服务端 Go 核心业务与桌面端/Android/Web 三端功能开发，持续迭代知识库、资源仓与工作台模块。
- 优化科学绘图、记忆曲线、1 对 1 教学及声明式简历系统体验，实现全平台固定比例高清预览。
- 统筹流式更新、安全锁与权限审批机制，保障生产环境高并发稳定运行。
@end
@item title="Google DeepMind · 多模态协同实验室" subtitle="智能体系统工程师" period="2023-12 ~ 2024-05"
- 设计工具协议与跨文档检索链路，提升长工程上下文中的定位与排障效率。
- 梳理文档解析、多语言国际化（i18n）与无障碍朗读交互规范，提升团队交付速度。
@end
@end

@section title="项目经历" layout="cards"
@item title="Logos 统一简历引擎与资源仓联动系统" subtitle="核心负责人" period="2025-01 ~ 至今"
- 打造桌面端与移动端无偏差的固定 A4 排版视口及自适应等比缩放条，彻底消除跨屏重排错位。
- 实现个人资源仓图像安全引用及服务器/本地桌面端的自动化 Base64 PDF 导出嵌入。
@end
@end

@section title="技能特长" layout="text"
工程后端 :: Go、SQLite WAL、REST/SSE 实时流、Linux 服务部署运维
前端跨端 :: TypeScript、React、Vite、Wails WebView2、Android Kotlin
AI 与绘图 :: 工具编排、Logos Markdown/LaTeX、科学矢量绘图、多模型协同
质量验证 :: Go 测试套件、TSC 类型检查、真实浏览器多视口截图巡检
@end

@section title="自我评价" layout="text"
{{profile.summary}}
@end`;
  }

  // classic_grid (Image 1)
  return `${header}@table cols="14%,26%,14%,27%,19%" border="solid"
| {align=center}姓名 | {{profile.name}} | {align=center}身份定位 | {{profile.role_short}} | {rowspan=4;align=center}![头像]({{profile.avatar}}) |
| {align=center}诞生时间 | {{profile.since}} | {align=center}演进周期 | {{profile.exp_years}} |
| {align=center}所属机构 | {{profile.origin}} | {align=center}技术路线 | {{profile.track}} |
| {align=center}研发基地 | {colspan=3}{{profile.school}} |
| {align=center}能力层级 | {{profile.degree}} | {align=center}专业方向 | {colspan=2}{{profile.major}} |
| {align=center}联系渠道 | {{profile.phone}} | {align=center}电子邮箱 | {colspan=2}{{profile.email}} |
| {align=center}服务定位 | {colspan=4}{{profile.role}} |
| {align=center}教育背景 | {colspan=4}2023-12 ~ 至今 :: Google DeepMind :: 多模态通用智能体系<br>主修跨模态理解、程序综合推理、高并发架构设计与科学计算可视化。<br>在知明 Logos 平台完整实践「知识库管理—AI 智能体协同—标准化验证」闭环。 |
| {align=center}工作经验 | {colspan=4}2024-06 ~ 至今 :: 知明 Logos 工程平台 :: 首席 AI 研发架构师<br>• 负责 Go 高并发服务端及 Windows 桌面端、Android 移动端、Web 三端一体化协同研发。<br>• 落地文档转换器、聚合搜索、科学绘图引擎及固定 A4 排版简历体系，保障跨端绝对一致。<br>• 构建端到端类型校验、单元测试及真实浏览器自动化巡检体系，确保每次更新零回归。<br>---<br>2023-12 ~ 2024-05 :: Google DeepMind 多模态实验室 :: 智能体系统工程师<br>• 研发工具调用协议与沙盒检索工作流，支持超长上下文精确代码定位与重构。<br>• 完善多语言（中文/英文/自定义语言包）切换与实时后台通知通道。 |
| {align=center}项目经历 | {colspan=4}2025-01 ~ 至今 :: Logos 简历排版引擎与资源仓联动体系 :: 核心负责人<br>• 设计固定 A4 比例视口与桌面/移动双端 PDF 导出架构，实现个人资源仓图片零感知嵌入。<br>• 建立全助手接管的代码排版模式，简化前端填表流程并实现严格纯净的简历文档归档。<br>---<br>2024-04 ~ 2024-12 :: 1对1智能教学与词汇记忆工作台 :: 核心贡献者<br>完成多智能体协同教学课程库、专有字母键盘及牛津/柯林斯词典集成。 |
| {align=center}技能特长 | {colspan=4}后端工程 :: Go、SQLite WAL、高并发 API、SSE 实时流、Linux 服务部署<br>跨端开发 :: TypeScript、React、Vite、Wails WebView2、Android Kotlin<br>AI 与文档 :: 多模型协同编排、Logos Markdown/LaTeX、科学绘图、结构化简历<br>质量体系 :: Go 单元测试、TypeScript 静态检查、多端构建与真实视口回归验收 |
| {align=center}自我评价 | {colspan=4}{{profile.summary}} |
@end`;
}

function escapeAttr(val: string): string {
  return String(val || '').replace(/"/g, "'").replace(/\r?\n/g, ' ');
}

function serializeCell(cell: ResumeTableCell): string {
  const dirs: string[] = [];
  if (cell.colspan && cell.colspan > 1) dirs.push(`{colspan=${cell.colspan}}`);
  if (cell.rowspan && cell.rowspan > 1) dirs.push(`{rowspan=${cell.rowspan}}`);
  if (cell.align) dirs.push(`{align=${cell.align}}`);
  if (cell.bold) dirs.push('{bold}');
  if (cell.muted) dirs.push('{muted}');
  if (cell.bg) dirs.push(`{bg=${cell.bg}}`);
  if (cell.width) dirs.push(`{w=${cell.width}}`);
  return `${dirs.join('')}${String(cell.text || '').replace(/\r?\n/g, '<br>')}`;
}

function serializeBlock(blk: ResumeBlock): string {
  if (blk.kind === 'image') {
    const attrs: string[] = [];
    if (blk.title) attrs.push(`title="${escapeAttr(blk.title)}"`);
    if (blk.src) attrs.push(`src="${escapeAttr(blk.src)}"`);
    if (blk.alt) attrs.push(`alt="${escapeAttr(blk.alt)}"`);
    if (blk.width) attrs.push(`width="${escapeAttr(blk.width)}"`);
    if (blk.height) attrs.push(`height="${escapeAttr(blk.height)}"`);
    if (blk.align) attrs.push(`align="${blk.align}"`);
    if (blk.caption) attrs.push(`caption="${escapeAttr(blk.caption)}"`);
    return `@image ${attrs.join(' ')}`.trim();
  }
  if (blk.kind === 'stamp') {
    const attrs: string[] = [`text="${escapeAttr(blk.stamp_text || '核验签章')}"`];
    if (blk.stamp_sub) attrs.push(`sub="${escapeAttr(blk.stamp_sub)}"`);
    if (blk.stamp_color) attrs.push(`color="${escapeAttr(blk.stamp_color)}"`);
    if (blk.align) attrs.push(`align="${blk.align}"`);
    return `@stamp ${attrs.join(' ')}`;
  }
  if (blk.kind === 'divider') return '@divider';
  if (blk.kind === 'spacer') return `@spacer height="${escapeAttr(blk.height || '14px')}"`;
  if (blk.kind === 'split') {
    const cols = blk.cols?.length ? ` cols="${blk.cols.join(',')}"` : '';
    const leftStr = (blk.left_blocks || []).map(serializeBlock).join('\n\n');
    const rightStr = (blk.right_blocks || []).map(serializeBlock).join('\n\n');
    return `@split${cols}\n@left\n${leftStr}\n@right\n${rightStr}\n@end`;
  }
  const attrs: string[] = [];
  if (blk.title) attrs.push(`title="${escapeAttr(blk.title)}"`);
  if (blk.en_title) attrs.push(`en_title="${escapeAttr(blk.en_title)}"`);
  if (blk.kind === 'section' && blk.layout) attrs.push(`layout="${blk.layout}"`);
  if (blk.cols?.length) attrs.push(`cols="${blk.cols.join(',')}"`);
  if (blk.border) attrs.push(`border="${blk.border}"`);
  if (blk.compact) attrs.push(`compact="true"`);
  const headTag = `${blk.kind === 'table' ? '@table' : '@section'}${attrs.length ? ' ' + attrs.join(' ') : ''}`;

  const bodyParts: string[] = [];
  if (blk.kind === 'table' || blk.layout === 'table' || blk.layout === 'kv_table') {
    for (const r of blk.rows || []) {
      const cellsText = r.cells.map(serializeCell).join(' | ');
      if (r.is_header) bodyParts.push(`@header ${cellsText}`);
      else bodyParts.push(`| ${cellsText} |`);
    }
  } else if (blk.layout === 'grid') {
    for (const cd of blk.cards || []) {
      const cAttrs: string[] = [`title="${escapeAttr(cd.title)}"`];
      if (cd.subtitle) cAttrs.push(`subtitle="${escapeAttr(cd.subtitle)}"`);
      if (cd.tag) cAttrs.push(`tag="${escapeAttr(cd.tag)}"`);
      bodyParts.push(`@card ${cAttrs.join(' ')}\n${cd.body || ''}\n@end`);
    }
  } else if (blk.items && blk.items.length > 0) {
    for (const it of blk.items) {
      const iAttrs: string[] = [`title="${escapeAttr(it.title)}"`];
      if (it.subtitle) iAttrs.push(`subtitle="${escapeAttr(it.subtitle)}"`);
      if (it.period) iAttrs.push(`period="${escapeAttr(it.period)}"`);
      if (it.badge) iAttrs.push(`badge="${escapeAttr(it.badge)}"`);
      bodyParts.push(`@item ${iAttrs.join(' ')}\n${(it.lines || []).join('\n')}\n@end`);
    }
  } else {
    for (const ln of blk.lines || []) {
      bodyParts.push(ln);
    }
  }
  return `${headTag}\n${bodyParts.join('\n')}\n@end`;
}

export function serializeResumeSpec(spec: ResumeSpec): string {
  const docType = spec.meta.doc_type || 'resume';
  const lines: string[] = [
    `@doc type="${docType}"`,
    `template: ${spec.meta.template || 'classic_grid'}`,
    `theme: ${spec.meta.theme || 'charcoal'}`,
    ...(spec.meta.accent ? [`accent: ${spec.meta.accent}`] : []),
    ...(spec.meta.title ? [`title: ${spec.meta.title}`] : []),
    `page: ${spec.meta.page || 'A4'}`,
    `font_size: ${spec.meta.font_size || '9.8pt'}`,
    `header_style: ${spec.meta.header_style || 'grid_title'}`,
    `table_border: ${spec.meta.table_border || 'solid'}`,
    '@end',
    '',
    '@profile',
    `name: ${spec.profile.name || ''}`,
    `role: ${spec.profile.role || ''}`,
    `phone: ${spec.profile.phone || ''}`,
    `email: ${spec.profile.email || ''}`,
    `location: ${spec.profile.location || ''}`,
    `website: ${spec.profile.website || ''}`,
    ...(spec.profile.avatar ? [`avatar: ${spec.profile.avatar}`] : []),
    `summary: ${String(spec.profile.summary || '').replace(/\r?\n/g, '<br>')}`,
    ...(spec.profile.extra || []).filter((x) => x.key && x.value).map((x) => `${x.key}: ${x.value}`),
    '@end',
    '',
  ];
  lines.push(spec.blocks.map(serializeBlock).join('\n\n'));
  return lines.join('\n').trim();
}

export function escapeHTMLText(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatResumeInlineHTML(raw: string): string {
  const imgs: string[] = [];
  const withPlaceholders = String(raw || '').replace(RE_MD_IMG, (tok, altRaw: string, srcRaw: string) => {
    const resolved = resolveResumeImageUrl(srcRaw);
    if (!resolved) return tok;
    const idx = imgs.length;
    imgs.push(`<img class="rs-inline-img" src="${escapeHTMLText(resolved)}" alt="${escapeHTMLText(altRaw)}" />`);
    return `@@LOGOS_RS_IMG_${idx}@@`;
  });
  let s = escapeHTMLText(withPlaceholders);
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^\n*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^\n*]+)\*/g, '<em>$1</em>');
  for (let i = 0; i < imgs.length; i += 1) {
    s = s.replace(`@@LOGOS_RS_IMG_${i}@@`, imgs[i]);
  }
  return s;
}

function formatResumeLineHTML(raw: string): string {
  const tr = raw.trim();
  if (tr === '---') {
    return '<hr class="rs-cell-hr" />';
  }
  if (tr.startsWith('• ') || tr.startsWith('- ') || tr.startsWith('* ')) {
    const body = tr.slice(2).trim();
    return `<div class="rs-cbullet"><span class="rs-cdot">•</span><span>${formatResumeInlineHTML(body)}</span></div>`;
  }
  if (tr.includes(' :: ')) {
    const parts = tr.split(' :: ');
    if (parts.length === 3) {
      return `<div class="rs-row3"><span class="rs-r3-l">${formatResumeInlineHTML(parts[0])}</span><strong class="rs-r3-c">${formatResumeInlineHTML(parts[1])}</strong><span class="rs-r3-r">${formatResumeInlineHTML(parts[2])}</span></div>`;
    }
    if (parts.length === 2) {
      return `<div class="rs-kv-line"><strong>${formatResumeInlineHTML(parts[0])}</strong><span class="rs-kv-sep">|</span><span>${formatResumeInlineHTML(parts[1])}</span></div>`;
    }
  }
  return `<div class="rs-cline">${formatResumeInlineHTML(tr)}</div>`;
}

function formatResumeCellHTML(raw: string): string {
  const norm = String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n');
  const lines = norm.split('\n');
  if (
    lines.length === 1 &&
    !norm.includes(' :: ') &&
    norm.trim() !== '---' &&
    !norm.trim().startsWith('• ') &&
    !norm.trim().startsWith('- ')
  ) {
    return formatResumeInlineHTML(norm);
  }
  const inner = lines
    .filter((ln) => ln.trim() !== '')
    .map(formatResumeLineHTML)
    .join('');
  return `<div class="rs-cell-stack">${inner}</div>`;
}

export function buildResumeSheetHTML(spec: ResumeSpec): string {
  const pal = resolveResumePalette(spec.meta.theme, spec.meta.accent);
  const defaultBorder = spec.meta.table_border || 'light';

  const contacts: string[] = [];
  if (spec.profile.phone) contacts.push(escapeHTMLText(spec.profile.phone));
  if (spec.profile.email) contacts.push(escapeHTMLText(spec.profile.email));
  if (spec.profile.location) contacts.push(escapeHTMLText(spec.profile.location));
  if (spec.profile.website) {
    const safeUrl = escapeHTMLText(spec.profile.website);
    contacts.push(`<a href="${safeUrl}" target="_blank" rel="noreferrer">${safeUrl}</a>`);
  }
  for (const ex of spec.profile.extra || []) {
    if (ex.key && ex.value) contacts.push(`${escapeHTMLText(ex.key)}: ${escapeHTMLText(ex.value)}`);
  }

  const renderTable = (b: ResumeBlock): string => {
    const borderMode = b.border || defaultBorder;
    let out = `<table class="rs-table rs-border-${escapeHTMLText(borderMode)}">`;
    if (b.cols?.length) {
      out += `<colgroup>${b.cols.map((c) => `<col style="width:${escapeHTMLText(c)};" />`).join('')}</colgroup>`;
    }
    const headerRows = (b.rows || []).filter((r) => r.is_header);
    const bodyRows = (b.rows || []).filter((r) => !r.is_header);
    const renderRows = (rows: ResumeTableRow[], tag: 'th' | 'td') =>
      rows
        .map(
          (r) =>
            `<tr>${r.cells
              .map((c) => {
                let attrs = '';
                if (c.colspan && c.colspan > 1) attrs += ` colspan="${c.colspan}"`;
                if (c.rowspan && c.rowspan > 1) attrs += ` rowspan="${c.rowspan}"`;
                const styles: string[] = [];
                if (c.align) styles.push(`text-align:${c.align}`);
                if (c.bold) styles.push('font-weight:700');
                if (c.muted) styles.push('color:#64748b');
                if (c.bg) styles.push(`background:${escapeHTMLText(c.bg)}`);
                if (c.width) styles.push(`width:${escapeHTMLText(c.width)}`);
                if (styles.length) attrs += ` style="${styles.join(';')}"`;
                return `<${tag}${attrs}>${formatResumeCellHTML(c.text)}</${tag}>`;
              })
              .join('')}</tr>`,
        )
        .join('');
    if (headerRows.length) out += `<thead>${renderRows(headerRows, 'th')}</thead>`;
    if (bodyRows.length) out += `<tbody>${renderRows(bodyRows, 'td')}</tbody>`;
    out += '</table>';
    return out;
  };

  const renderBlock = (b: ResumeBlock): string => {
    if (b.kind === 'divider') {
      return '<hr class="rs-divider" />';
    }
    if (b.kind === 'spacer') {
      const h = b.height && RE_SAFE_DIM.test(b.height) ? b.height : '14px';
      return `<div class="rs-spacer" style="height:${escapeHTMLText(h)}"></div>`;
    }
    if (b.kind === 'stamp') {
      const alignCls = b.align === 'left' || b.align === 'center' ? b.align : 'right';
      const clr = b.stamp_color && RE_SAFE_HEX.test(b.stamp_color) ? b.stamp_color : pal.primary;
      return `<div class="rs-stamp-wrap rs-align-${alignCls}"><div class="rs-stamp" style="--stamp-c:${escapeHTMLText(clr)}"><div class="rs-stamp-main">${escapeHTMLText(b.stamp_text || '核验签章')}</div>${b.stamp_sub ? `<div class="rs-stamp-sub">${escapeHTMLText(b.stamp_sub)}</div>` : ''}</div></div>`;
    }
    if (b.kind === 'image') {
      const resolvedSrc = resolveResumeImageUrl(b.src);
      if (!resolvedSrc) return '';
      const alignCls = b.align === 'left' || b.align === 'right' || b.align === 'center' ? b.align : 'center';
      const st: string[] = [];
      if (b.width && RE_SAFE_DIM.test(b.width)) st.push(`width:${escapeHTMLText(b.width)}`);
      if (b.height && RE_SAFE_DIM.test(b.height)) st.push(`height:${escapeHTMLText(b.height)}`);
      const styleAttr = st.length ? ` style="${st.join(';')}"` : '';
      return `<figure class="rs-figure rs-align-${alignCls}">
        <img class="rs-block-img" src="${escapeHTMLText(resolvedSrc)}" alt="${escapeHTMLText(b.alt || '')}"${styleAttr} />
        ${b.caption ? `<figcaption class="rs-fig-cap">${escapeHTMLText(b.caption)}</figcaption>` : ''}
      </figure>`;
    }
    if (b.kind === 'split') {
      const cols = b.cols?.length ? b.cols.join(' ') : '34% 66%';
      return `<div class="rs-split" style="grid-template-columns:${escapeHTMLText(cols)};">
        <div class="rs-split-col rs-split-left">${(b.left_blocks || []).map(renderBlock).join('')}</div>
        <div class="rs-split-col rs-split-right">${(b.right_blocks || []).map(renderBlock).join('')}</div>
      </div>`;
    }
    let inner = '';
    if (b.kind === 'table' || b.layout === 'table' || b.layout === 'kv_table') {
      inner = renderTable(b);
    } else if (b.layout === 'grid') {
      const cols = b.cols?.length ? b.cols.join(' ') : '1fr 1fr';
      inner = `<div class="rs-card-grid" style="grid-template-columns:${escapeHTMLText(cols)};">${(b.cards || [])
        .map(
          (cd) => `<div class="rs-grid-card">
            <div class="rs-card-head"><strong>${escapeHTMLText(cd.title)}</strong>${cd.tag ? `<span class="rs-badge">${escapeHTMLText(cd.tag)}</span>` : ''}</div>
            ${cd.subtitle ? `<div class="rs-item-sub">${escapeHTMLText(cd.subtitle)}</div>` : ''}
            ${cd.body ? `<div class="rs-card-body">${formatResumeInlineHTML(cd.body).replace(/\n/g, '<br/>')}</div>` : ''}
          </div>`,
        )
        .join('')}</div>`;
    } else if (b.items && b.items.length > 0) {
      inner = `<div class="rs-items ${b.layout === 'timeline' ? 'rs-timeline' : ''}">${b.items
        .map((it) => {
          const itemLinesHTML = (() => {
            if (!it.lines?.length) return '';
            const outParts: string[] = [];
            let curBulls: string[] = [];
            const flushBulls = () => {
              if (curBulls.length) {
                outParts.push(`<ul class="rs-bullets">${curBulls.join('')}</ul>`);
                curBulls = [];
              }
            };
            for (const l of it.lines) {
              const tr = String(l || '').trim();
              if (!tr) continue;
              if (tr.startsWith('- ') || tr.startsWith('* ') || tr.startsWith('• ')) {
                curBulls.push(`<li>${formatResumeInlineHTML(tr.slice(2).trim())}</li>`);
              } else {
                flushBulls();
                outParts.push(`<p class="rs-item-para">${formatResumeInlineHTML(tr)}</p>`);
              }
            }
            flushBulls();
            return outParts.join('');
          })();
          const sep = spec.meta.template === 'clean_azure' ? ' -- ' : ' · ';
          return `<div class="rs-item">
            <div class="rs-item-head">
              <div class="rs-item-title-row"><strong>${escapeHTMLText(it.title)}</strong>${it.subtitle ? `<span class="rs-item-sep">${sep}</span><span class="rs-item-sub">${escapeHTMLText(it.subtitle)}</span>` : ''}${it.badge ? `<span class="rs-badge">${escapeHTMLText(it.badge)}</span>` : ''}</div>
              ${it.period ? `<span class="rs-period">${escapeHTMLText(it.period)}</span>` : ''}
            </div>
            ${itemLinesHTML}
          </div>`;
        })
        .join('')}</div>`;
    } else if (b.layout === 'bullets') {
      inner = `<ul class="rs-bullets">${(b.lines || []).map((l) => `<li>${formatResumeInlineHTML(l.replace(/^[-*•]\s+/, '').trim())}</li>`).join('')}</ul>`;
    } else {
      inner = (b.lines || [])
        .flatMap((l) =>
          String(l || '')
            .replace(/\r\n/g, '\n')
            .replace(/<br\s*\/?>/gi, '\n')
            .split('\n'),
        )
        .map((s) => s.trim())
        .filter(Boolean)
        .map((tr) =>
          tr.includes(' :: ') || tr === '---' || tr.startsWith('• ')
            ? formatResumeLineHTML(tr)
            : `<p class="rs-para">${formatResumeInlineHTML(tr)}</p>`,
        )
        .join('');
    }
    const titleHtml = b.title
      ? `<div class="rs-sec-title"><span>${escapeHTMLText(b.title)}</span>${b.en_title ? `<span class="rs-sec-en">${escapeHTMLText(b.en_title)}</span>` : ''}</div>`
      : '';
    return `<section class="rs-section${b.compact ? ' is-compact' : ''}">${titleHtml}${inner}</section>`;
  };

  const hdrStyle = (spec.meta.header_style || 'grid_title').toLowerCase();
  const rawAvatar = (spec.profile.avatar || '').trim();
  const blockContainsImageUrl = (b: ResumeBlock, target: string): boolean => {
    if (!target) return false;
    if (b.kind === 'image' && (b.src || '').trim() === target) return true;
    if (b.rows?.some((r) => r.cells.some((c) => c.text.includes(target)))) return true;
    if (b.lines?.some((l) => l.includes(target))) return true;
    if (b.items?.some((it) => it.lines?.some((l) => l.includes(target)))) return true;
    if (b.cards?.some((cd) => Boolean(cd.body && cd.body.includes(target)))) return true;
    if (b.left_blocks?.some((cb) => blockContainsImageUrl(cb, target))) return true;
    if (b.right_blocks?.some((cb) => blockContainsImageUrl(cb, target))) return true;
    return false;
  };
  const showHeaderAvatar = Boolean(rawAvatar) && !spec.blocks.some((b) => blockContainsImageUrl(b, rawAvatar));
  const avatarSafe = showHeaderAvatar ? resolveResumeImageUrl(rawAvatar) : '';
  const avatarHTML = avatarSafe ? `<img class="rs-avatar" src="${escapeHTMLText(avatarSafe)}" alt="avatar" />` : '';
  const nameVal = spec.profile.name || spec.meta.title || '个人简历';

  const baseContacts: string[] = [];
  if (spec.profile.phone) baseContacts.push(escapeHTMLText(spec.profile.phone));
  if (spec.profile.email) baseContacts.push(escapeHTMLText(spec.profile.email));
  if (spec.profile.location) baseContacts.push(escapeHTMLText(spec.profile.location));
  if (
    spec.profile.website &&
    !['editorial_center', 'slate_band', 'navy_bar', 'clean_right'].includes(hdrStyle)
  ) {
    baseContacts.push(`<a href="${escapeHTMLText(spec.profile.website)}" target="_blank" rel="noreferrer">${escapeHTMLText(spec.profile.website)}</a>`);
  }
  const extraMap = new Map<string, string>();
  for (const ex of spec.profile.extra || []) {
    if (ex.key && ex.value) extraMap.set(ex.key.toLowerCase(), ex.value);
  }

  // Dedicated faithful rendering for Chinese e-invoice & landscape honor certificate templates
  if (hdrStyle === 'cn_invoice') {
    const [buyerName = '示例采购单位', buyerTax = '91000000MA00TEST01'] = (spec.profile.location || '').split('|').map((s) => s.trim());
    const [sellerName = spec.profile.name || '知明 Logos 科技有限公司', sellerTax = '91000000MA00LOGO02'] = (spec.profile.website || '').split('|').map((s) => s.trim());
    const [capTotal = '⊗ 壹佰零陆圆整', lowTotal = '¥106.00', sumAmt = '¥100.00', sumTax = '¥6.00'] = (spec.profile.summary || '').split('|').map((s) => s.trim());
    const invTable = spec.blocks.find((b) => b.kind === 'table' || b.layout === 'table');
    const hdrRow = invTable?.rows?.find((r) => r.is_header);
    const dataRows = invTable?.rows?.filter((r) => !r.is_header) || [];
    const notesBlk = spec.blocks.find((b) => b.kind === 'section' && (b.title || '').includes('备注'));
    const notesTxt = (notesBlk?.lines || []).join('<br/>');
    const qrSvg = `<svg class="rs-cn-qr" viewBox="0 0 21 21" aria-label="QR Code">
      <rect width="21" height="21" fill="#fff"/>
      <path d="M1 1h7v7H1zM2 2v5h5V2zM3 3h3v3H3zM13 1h7v7h-7zM14 2v5h5V2zM15 3h3v3h-3zM1 13h7v7H1zM2 14v5h5v-5zM3 15h3v3H3z" fill="#0f172a"/>
      <path d="M10 1h1v2h-1zM10 5h2v2h-2zM9 9h3v1H9zM1 10h3v1H1zM6 10h2v2H6zM13 10h2v1h-2zM17 10h3v2h-3zM10 13h2v3h-2zM14 13h2v2h-2zM18 14h2v2h-2zM12 17h3v2h-3zM17 17h3v3h-3zM10 18h1v2h-1z" fill="#0f172a"/>
    </svg>`;
    const ovalSeal = `<svg class="rs-cn-oval-seal" viewBox="0 0 180 110" aria-hidden="true">
      <ellipse cx="90" cy="55" rx="82" ry="48" fill="none" stroke="#b91c1c" stroke-width="3.2" opacity="0.76"/>
      <ellipse cx="90" cy="55" rx="76" ry="42" fill="none" stroke="#b91c1c" stroke-width="1.2" opacity="0.65"/>
      <text x="90" y="39" text-anchor="middle" fill="#b91c1c" font-size="13" font-weight="700" letter-spacing="1.5" opacity="0.82">电子发票监制</text>
      <text x="90" y="61" text-anchor="middle" fill="#b91c1c" font-size="12" font-weight="700" letter-spacing="1" opacity="0.82">演示专用章</text>
      <text x="90" y="81" text-anchor="middle" fill="#b91c1c" font-size="11" font-weight="600" letter-spacing="1.2" opacity="0.78">知明 LOGOS</text>
    </svg>`;
    return `<div class="logos-resume-sheet page-landscape tpl-cn-invoice">
      <div class="rs-cn-inv-top">
        <div class="rs-cn-inv-qrbox">${qrSvg}</div>
        <div class="rs-cn-inv-center">
          ${ovalSeal}
          <h1 class="rs-cn-inv-title">${escapeHTMLText(spec.meta.title || '电子发票（普通发票）')}</h1>
          <div class="rs-cn-inv-double-rule"></div>
        </div>
        <div class="rs-cn-inv-meta">
          <div><span class="rs-cn-red-lbl">发票号码：</span><span class="mono">${escapeHTMLText(spec.profile.role || '')}</span></div>
          <div><span class="rs-cn-red-lbl">开票日期：</span><span>${escapeHTMLText(spec.profile.phone || '')}</span></div>
        </div>
      </div>
      <div class="rs-cn-inv-frame">
        <div class="rs-cn-inv-parties">
          <div class="rs-cn-inv-vlabel">购买方信息</div>
          <div class="rs-cn-inv-party-body">
            <div><span class="rs-cn-red-lbl">名　称：</span>${escapeHTMLText(buyerName)}</div>
            <div><span class="rs-cn-red-lbl">统一社会信用代码/纳税人识别号：</span><span class="mono">${escapeHTMLText(buyerTax)}</span></div>
          </div>
          <div class="rs-cn-inv-vlabel">销售方信息</div>
          <div class="rs-cn-inv-party-body">
            <div><span class="rs-cn-red-lbl">名　称：</span>${escapeHTMLText(sellerName)}</div>
            <div><span class="rs-cn-red-lbl">统一社会信用代码/纳税人识别号：</span><span class="mono">${escapeHTMLText(sellerTax)}</span></div>
          </div>
        </div>
        <div class="rs-cn-inv-items">
          <table class="rs-cn-inv-table">
            <colgroup><col style="width:24%"/><col style="width:15%"/><col style="width:7%"/><col style="width:8%"/><col style="width:11%"/><col style="width:12%"/><col style="width:11%"/><col style="width:12%"/></colgroup>
            <thead><tr>${(hdrRow?.cells || [{ text: '项目名称' }, { text: '规格型号' }, { text: '单位' }, { text: '数量' }, { text: '单价' }, { text: '金额' }, { text: '税率/征收率' }, { text: '税额' }]).map((c) => `<th>${escapeHTMLText(c.text)}</th>`).join('')}</tr></thead>
            <tbody>
              ${dataRows.map((r) => `<tr>${r.cells.map((c) => `<td style="text-align:${c.align || 'left'}">${formatResumeCellHTML(c.text)}</td>`).join('')}</tr>`).join('')}
              <tr class="rs-cn-inv-filler"><td colspan="8"></td></tr>
            </tbody>
            <tfoot>
              <tr>
                <td colspan="5" style="text-align:center;color:#9b2c2c;letter-spacing:1.4em;font-weight:600">合计</td>
                <td style="text-align:right;font-weight:600">${escapeHTMLText(sumAmt)}</td>
                <td></td>
                <td style="text-align:right;font-weight:600">${escapeHTMLText(sumTax)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div class="rs-cn-inv-total-row">
          <div class="rs-cn-inv-total-lbl">价税合计（大写）</div>
          <div class="rs-cn-inv-total-val">
            <span class="rs-cn-inv-cap">${escapeHTMLText(capTotal)}</span>
            <span class="rs-cn-inv-small"><em class="rs-cn-red-lbl" style="font-style:normal">（小写）</em><strong>${escapeHTMLText(lowTotal)}</strong></span>
          </div>
        </div>
        <div class="rs-cn-inv-note-row">
          <div class="rs-cn-inv-vlabel">备<br/>注</div>
          <div class="rs-cn-inv-note-body">${notesTxt}</div>
        </div>
      </div>
      <div class="rs-cn-inv-footer"><span class="rs-cn-red-lbl">开票人：</span><span>${escapeHTMLText(spec.profile.email || '示例开票员')}</span></div>
    </div>`;
  }

  if (hdrStyle === 'cn_certificate') {
    const cornerSvg = `<svg viewBox="0 0 88 88" class="rs-cn-corner" aria-hidden="true">
      <path d="M4 84V16C4 9 9 4 16 4h68" fill="none" stroke="#9b2c2c" stroke-width="2.4"/>
      <path d="M12 76V22C12 16 16 12 22 12h54" fill="none" stroke="#9b2c2c" stroke-width="1.2"/>
      <path d="M16 16c10 0 18 8 18 18-10 0-18-8-18-18zM16 16c0 16-6 26-10 34 8-4 16-12 16-24M16 16c16 0 26-6 34-10-4 8-12 16-24 16" fill="none" stroke="#b91c1c" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="24" cy="24" r="3" fill="#b91c1c" opacity="0.8"/>
    </svg>`;
    const emblemSvg = `<svg viewBox="0 0 80 80" class="rs-cn-emblem" aria-label="Emblem">
      <circle cx="40" cy="40" r="34" fill="none" stroke="#1e3a5f" stroke-width="3.2"/>
      <circle cx="40" cy="40" r="26" fill="none" stroke="#1e3a5f" stroke-width="1.2"/>
      <path d="M27 52V28h7v18h14v6H27z" fill="#1e3a5f"/>
      <circle cx="48" cy="32" r="5" fill="#1e3a5f" opacity="0.85"/>
    </svg>`;
    const closingLine = (spec.blocks.find((b) => b.kind === 'section')?.lines || []).join(' ') || '特发此证，以资鼓励。';
    const stampSvg = (org: string, sub: string, cls: string) => `<svg class="rs-cn-cert-seal ${cls}" viewBox="0 0 140 140" aria-hidden="true">
      <circle cx="70" cy="70" r="62" fill="none" stroke="#dc2626" stroke-width="4" opacity="0.72"/>
      <circle cx="70" cy="70" r="56" fill="none" stroke="#dc2626" stroke-width="1.2" opacity="0.58"/>
      <polygon points="70,48 75,63 91,63 78,72 83,87 70,78 57,87 62,72 49,63 65,63" fill="#dc2626" opacity="0.76"/>
      <text x="70" y="34" text-anchor="middle" fill="#dc2626" font-size="11.5" font-weight="700" opacity="0.82">${escapeHTMLText(org.slice(0, 8))}</text>
      <text x="70" y="114" text-anchor="middle" fill="#dc2626" font-size="11" font-weight="700" opacity="0.82">${escapeHTMLText(sub.slice(0, 8))}</text>
    </svg>`;
    return `<div class="logos-resume-sheet page-landscape tpl-cn-certificate">
      <div class="rs-cn-cert-outer">
        <span class="rs-c-tl">${cornerSvg}</span>
        <span class="rs-c-tr">${cornerSvg}</span>
        <span class="rs-c-bl">${cornerSvg}</span>
        <span class="rs-c-br">${cornerSvg}</span>
        <div class="rs-cn-cert-inner">
          <div class="rs-cn-cert-emblem-wrap">${emblemSvg}</div>
          <h2 class="rs-cn-cert-event">${escapeHTMLText(spec.profile.role || '2026年知明平台创新年会')}</h2>
          <h1 class="rs-cn-cert-main-title">${escapeHTMLText(spec.meta.title || '荣誉证书')}</h1>
          <div class="rs-cn-cert-recipient">
            <span class="rs-cn-cert-name-line">${escapeHTMLText(spec.profile.name || '示例获奖者')}</span>
            <span>${escapeHTMLText(spec.profile.website || '同学')}：</span>
          </div>
          <p class="rs-cn-cert-body">${formatResumeInlineHTML(spec.profile.summary || '')}</p>
          <p class="rs-cn-cert-closing">${escapeHTMLText(closingLine)}</p>
          <div class="rs-cn-cert-signoff">
            <div class="rs-cn-cert-orgs">
              <div>${escapeHTMLText(spec.profile.phone || '知明 Logos 创新研究院')}</div>
              <div>${escapeHTMLText(spec.profile.location || '知明平台用户协作中心')}</div>
              <div class="rs-cn-cert-date">${escapeHTMLText(spec.profile.email || '2026年12月')}</div>
            </div>
            ${stampSvg(spec.profile.phone || '知明创新院', '荣誉专用章', 'seal-left')}
            ${stampSvg(spec.profile.location || '协作指导中心', '认证专用章', 'seal-right')}
          </div>
        </div>
      </div>
    </div>`;
  }

  let headerHTML = '';
  if (hdrStyle === 'invoice_head') {
    headerHTML = `<header class="rs-header rs-hdr-invoice_head">
      <div>
        <div class="rs-inv-kicker">COMMERCIAL INVOICE</div>
        <h1 class="rs-inv-title">${escapeHTMLText(spec.meta.title || '商业结算发票')}</h1>
        ${spec.profile.name ? `<div class="rs-inv-org">${escapeHTMLText(spec.profile.name)}</div>` : ''}
      </div>
      <div class="rs-inv-meta">
        ${spec.profile.website ? `<div class="rs-inv-no">${escapeHTMLText(spec.profile.website)}</div>` : ''}
        ${spec.profile.summary ? `<div class="rs-inv-sub">${escapeHTMLText(spec.profile.summary)}</div>` : ''}
      </div>
    </header>`;
  } else if (hdrStyle === 'cert_frame') {
    headerHTML = `<header class="rs-header rs-hdr-cert_frame">
      <div class="rs-cert-kicker">CERTIFICATE OF HONOR</div>
      <h1 class="rs-cert-title">${escapeHTMLText(spec.meta.title || '荣誉证书')}</h1>
      <div class="rs-cert-ornament"></div>
    </header>`;
  } else if (hdrStyle === 'card_split') {
    headerHTML = `<header class="rs-header rs-hdr-card_split">
      ${avatarHTML}
      <div class="rs-hdr-main">
        <div class="rs-card-org">${escapeHTMLText(spec.meta.title || '身份凭证卡')}</div>
        <h1 class="rs-name">${escapeHTMLText(nameVal)}</h1>
        ${spec.profile.role ? `<div class="rs-role-pill">${escapeHTMLText(spec.profile.role)}</div>` : ''}
      </div>
    </header>`;
  } else if (hdrStyle === 'letter_head') {
    headerHTML = `<header class="rs-header rs-hdr-letter_head">
      <div class="rs-letter-top">
        <span class="rs-letter-org">${escapeHTMLText(spec.profile.name || spec.meta.title || '正式函件')}</span>
        <span class="rs-letter-ref">${escapeHTMLText(spec.profile.role || '')}</span>
      </div>
      <h1 class="rs-letter-title">${escapeHTMLText(spec.meta.title || '正式通知函')}</h1>
      <div class="rs-letter-date">${escapeHTMLText([spec.profile.location, spec.profile.phone].filter(Boolean).join(' · '))}</div>
    </header>`;
  } else if (hdrStyle === 'grid_title') {
    headerHTML = `<header class="rs-header rs-hdr-grid_title"><h1 class="rs-grid-doc-title">${escapeHTMLText(spec.meta.title || '个人简历')}</h1></header>`;
  } else if (hdrStyle === 'editorial_center') {
    const ec = [spec.profile.location, spec.profile.phone, spec.profile.email]
      .filter(Boolean)
      .map((x) => escapeHTMLText(x));
    headerHTML = `<header class="rs-header rs-hdr-editorial_center">
      <div class="rs-micro-bar"><span>CURRICULUM VITAE</span><span>PERSONAL / RESUME</span></div>
      <div class="rs-editorial-hero">
        <div class="rs-editorial-spacer"></div>
        <div class="rs-hdr-main">
          <h1 class="rs-name">${escapeHTMLText(nameVal)}</h1>
          ${spec.profile.role ? `<div class="rs-role">${escapeHTMLText(spec.profile.role)}</div>` : ''}
          ${ec.length ? `<div class="rs-contacts"><span>${ec.join('</span><span class="rs-space-sep"></span><span>')}</span></div>` : ''}
        </div>
        <div class="rs-editorial-photo">${avatarHTML}</div>
      </div>
    </header>`;
  } else if (hdrStyle === 'slate_band') {
    headerHTML = `<header class="rs-header rs-hdr-slate_band">
      <div class="rs-micro-bar"><span>CURRICULUM VITAE</span><span>PERSONAL / RESUME</span></div>
      <div class="rs-slate-band-box">
        <div class="rs-slate-left">
          ${avatarHTML}
          <div>
            <h1 class="rs-name">${escapeHTMLText(nameVal)}</h1>
            ${spec.profile.role ? `<div class="rs-role">${escapeHTMLText(spec.profile.role)}</div>` : ''}
          </div>
        </div>
        <div class="rs-slate-right">
          ${spec.profile.location ? `<div><span class="rs-meta-lbl">LOCATION</span><div class="rs-meta-val">${escapeHTMLText(spec.profile.location)}</div></div>` : ''}
          ${spec.profile.phone ? `<div><span class="rs-meta-lbl">PHONE</span><div class="rs-meta-val">${escapeHTMLText(spec.profile.phone)}</div></div>` : ''}
          ${spec.profile.email ? `<div><span class="rs-meta-lbl">EMAIL</span><div class="rs-meta-val">${escapeHTMLText(spec.profile.email)}</div></div>` : ''}
        </div>
      </div>
    </header>`;
  } else if (hdrStyle === 'navy_bar') {
    const tagRight = extraMap.get('major') || spec.profile.role || '';
    headerHTML = `<header class="rs-header rs-hdr-navy_bar">
      <div class="rs-navy-topbar"><span class="rs-navy-brand">PERSONAL RESUME</span><span class="rs-navy-tag">${escapeHTMLText(tagRight)}</span></div>
      <div class="rs-navy-hero">
        <div class="rs-hdr-main">
          <h1 class="rs-name">${escapeHTMLText(nameVal)}</h1>
          ${spec.profile.role ? `<div class="rs-role-pill">${escapeHTMLText(spec.profile.role)}</div>` : ''}
          ${baseContacts.length ? `<div class="rs-contacts"><span>${baseContacts.join('</span><span class="rs-space-sep"></span><span>')}</span></div>` : ''}
        </div>
        ${avatarHTML}
      </div>
    </header>`;
  } else if (hdrStyle === 'clean_right') {
    const r1 = [
      spec.profile.role ? `服务定位: ${escapeHTMLText(spec.profile.role)}` : '',
      spec.profile.location ? escapeHTMLText(spec.profile.location) : '',
    ].filter(Boolean);
    const r2 = [spec.profile.phone, spec.profile.email].filter(Boolean).map((x) => escapeHTMLText(x));
    headerHTML = `<header class="rs-header rs-hdr-clean_right">
      <div class="rs-clean-hero">
        <div class="rs-clean-spacer"></div>
        <div class="rs-hdr-main">
          <h1 class="rs-name">${escapeHTMLText(nameVal)}</h1>
          ${r1.length ? `<div class="rs-contacts rs-clean-line"><span>${r1.join('</span><span class="rs-bar-sep">|</span><span>')}</span></div>` : ''}
          ${r2.length ? `<div class="rs-contacts rs-clean-line"><span>${r2.join('</span><span class="rs-bar-sep">|</span><span>')}</span></div>` : ''}
        </div>
        <div class="rs-clean-photo">${avatarHTML}</div>
      </div>
    </header>`;
  } else {
    headerHTML = `<header class="rs-header rs-hdr-${escapeHTMLText(hdrStyle)}">
      ${avatarHTML}
      <div class="rs-hdr-main">
        <h1 class="rs-name">${escapeHTMLText(nameVal)}</h1>
        ${spec.profile.role ? `<div class="rs-role">${escapeHTMLText(spec.profile.role)}</div>` : ''}
        ${baseContacts.length ? `<div class="rs-contacts"><span>${baseContacts.join('</span><span class="rs-dot">·</span><span>')}</span></div>` : ''}
        ${spec.profile.summary && hdrStyle !== 'table' ? `<p class="rs-summary">${formatResumeInlineHTML(spec.profile.summary)}</p>` : ''}
      </div>
    </header>`;
  }

  const pageCls = spec.meta.page === 'A4-landscape' ? ' page-landscape' : spec.meta.page === 'card' ? ' page-card' : '';
  return `<div class="logos-resume-sheet tpl-${escapeHTMLText(spec.meta.template)}${pageCls}" style="--rs-accent:${escapeHTMLText(pal.primary)};--rs-soft:${escapeHTMLText(pal.softBg)};--rs-border:${escapeHTMLText(pal.border)};--rs-ink:${escapeHTMLText(pal.ink)};--rs-font:${escapeHTMLText(spec.meta.font_size || '9.8pt')};">
    ${headerHTML}
    <div class="rs-body">${spec.blocks.map(renderBlock).join('')}</div>
  </div>`;
}

export const RESUME_STANDALONE_CSS = `
  @page { size: A4; margin: 11mm 12mm; }
  html, body {
    margin: 0; padding: 0; background: #ffffff; color: #0f172a;
    font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Inter", system-ui, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .logos-resume-sheet { font-size: var(--rs-font, 9.8pt); line-height: 1.5; color: var(--rs-ink, #0f172a); width: 100%; box-sizing: border-box; }
  .logos-resume-sheet a { color: var(--rs-accent, #1d4ed8); text-decoration: none; }
  .rs-header { display: flex; align-items: center; gap: 14px; padding-bottom: 10px; margin-bottom: 12px; border-bottom: 2px solid var(--rs-accent, #1d4ed8); }
  .rs-header.rs-hdr-banner { background: var(--rs-soft, #eff6ff); padding: 13px 16px; border-radius: 6px; border: 1px solid var(--rs-border, #bfdbfe); border-bottom: 2.5px solid var(--rs-accent, #1d4ed8); }
  .rs-header.rs-hdr-center { flex-direction: column; text-align: center; justify-content: center; }
  .rs-header.rs-hdr-table { padding-bottom: 8px; margin-bottom: 10px; }
  .rs-header.rs-hdr-grid_title { border: none; padding: 0; margin: 0 0 10px; justify-content: center; }
  .rs-grid-doc-title { margin: 0; font-size: 20pt; font-weight: 600; letter-spacing: 0.14em; color: #0f172a; text-align: center; }
  .rs-header.rs-hdr-editorial_center, .rs-header.rs-hdr-slate_band, .rs-header.rs-hdr-navy_bar, .rs-header.rs-hdr-clean_right { display: block; border-bottom: none; padding-bottom: 0; margin-bottom: 10px; }
  .rs-micro-bar { display: flex; justify-content: space-between; font-size: 7.5pt; letter-spacing: 0.12em; color: #64748b; padding-bottom: 5px; border-bottom: 1px solid #cbd5e1; }
  .rs-editorial-hero { display: grid; grid-template-columns: 74px minmax(0, 1fr) 74px; align-items: center; gap: 10px; padding: 13px 4px 11px; border-top: 1px solid #334155; margin-top: 2px; border-bottom: 1.5px solid #475569; }
  .rs-hdr-editorial_center .rs-hdr-main { text-align: center; }
  .rs-hdr-editorial_center .rs-name { font-size: 20pt; font-weight: 700; letter-spacing: 0.06em; color: #1e293b; margin-bottom: 3px; }
  .rs-hdr-editorial_center .rs-role { color: #334155; font-size: 10pt; font-weight: 600; margin-bottom: 5px; }
  .rs-hdr-editorial_center .rs-contacts { justify-content: center; gap: 10px; color: #475569; }
  .rs-editorial-photo .rs-avatar, .rs-clean-photo .rs-avatar { width: 64px; height: 80px; border-radius: 2px; }
  .rs-space-sep { display: inline-block; width: 8px; }
  .rs-hdr-slate_band .rs-micro-bar { border-bottom: none; padding-bottom: 5px; }
  .rs-slate-band-box { display: flex; justify-content: space-between; align-items: center; gap: 16px; background: #f3f4f6; padding: 14px 18px; border-radius: 3px; }
  .rs-slate-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .rs-slate-left .rs-avatar { width: 64px; height: 80px; border-radius: 2px; }
  .rs-slate-left .rs-name { font-size: 19pt; font-weight: 700; color: #0f172a; margin-bottom: 3px; }
  .rs-slate-left .rs-role { font-size: 9.8pt; color: #475569; font-weight: 500; margin: 0; }
  .rs-slate-right { display: flex; flex-direction: column; gap: 4px; min-width: 175px; text-align: left; }
  .rs-meta-lbl { display: block; font-size: 7pt; letter-spacing: 0.08em; color: #94a3b8; font-weight: 600; }
  .rs-meta-val { font-size: 8.6pt; color: #1e293b; }
  .rs-navy-topbar { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 4px; border-bottom: 3px solid var(--rs-accent, #1e3a5f); margin-bottom: 9px; }
  .rs-navy-brand { font-size: 13pt; font-weight: 800; letter-spacing: 0.06em; color: var(--rs-accent, #1e3a5f); }
  .rs-navy-tag { font-size: 8.8pt; color: var(--rs-accent, #1e3a5f); font-weight: 600; }
  .rs-navy-hero { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .rs-role-pill { display: inline-block; background: var(--rs-soft, #f1f5f9); color: var(--rs-accent, #1e3a5f); padding: 2px 10px; border-radius: 3px; font-size: 9pt; font-weight: 600; margin: 3px 0 6px; }
  .rs-navy-hero .rs-avatar { width: 68px; height: 86px; border-radius: 2px; }
  .rs-clean-hero { display: grid; grid-template-columns: 74px minmax(0, 1fr) 74px; align-items: center; gap: 10px; }
  .rs-hdr-clean_right .rs-hdr-main { text-align: center; }
  .rs-hdr-clean_right .rs-name { font-size: 19pt; font-weight: 600; color: #0f172a; margin-bottom: 4px; }
  .rs-clean-line { justify-content: center; gap: 8px; font-size: 8.8pt; color: #334155; margin-top: 2px; }
  .rs-bar-sep { color: #cbd5e1; margin: 0 3px; }
  .rs-avatar { width: 68px; height: 86px; object-fit: cover; border-radius: 4px; border: 1px solid var(--rs-border, #cbd5e1); flex-shrink: 0; }
  .rs-hdr-main { flex: 1; min-width: 0; }
  .rs-name { margin: 0 0 2px; font-size: 18pt; font-weight: 800; color: var(--rs-ink, #0f172a); }
  .rs-role { font-size: 10.5pt; font-weight: 600; color: var(--rs-accent, #1d4ed8); margin-bottom: 4px; }
  .rs-contacts { font-size: 8.8pt; color: #475569; display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
  .rs-header.rs-hdr-center .rs-contacts { justify-content: center; }
  .rs-dot { opacity: 0.55; }
  .rs-summary { margin: 6px 0 0; font-size: 9.2pt; color: #334155; line-height: 1.5; }
  .rs-body { display: flex; flex-direction: column; gap: 10px; }
  .rs-split { display: grid; gap: 14px; align-items: start; }
  .rs-split-left { background: var(--rs-soft, #f8fafc); padding: 10px 11px; border-radius: 6px; border: 1px solid var(--rs-border, #e2e8f0); display: flex; flex-direction: column; gap: 10px; }
  .rs-split-right { display: flex; flex-direction: column; gap: 10px; }
  .rs-section { display: flex; flex-direction: column; gap: 4px; break-inside: avoid-page; }
  .rs-section.is-compact { gap: 3px; }
  .rs-sec-title { font-size: 11pt; font-weight: 700; color: var(--rs-accent, #1d4ed8); border-left: 3.5px solid var(--rs-accent, #1d4ed8); padding-left: 7px; margin-bottom: 3px; line-height: 1.25; }
  .rs-sec-en { font-size: 7.5pt; font-weight: 500; letter-spacing: 0.08em; color: #94a3b8; text-transform: uppercase; }
  .tpl-editorial_center .rs-sec-title { border-left: none; padding-left: 0; display: flex; justify-content: center; align-items: baseline; gap: 7px; font-size: 10.5pt; color: #1e293b; margin: 4px 0 4px; }
  .tpl-slate_band .rs-sec-title { border-left: none; padding-left: 0; border-bottom: 1.5px solid #1e293b; padding-bottom: 4px; display: flex; align-items: baseline; gap: 7px; color: #0f172a; font-size: 10.5pt; margin-bottom: 5px; }
  .tpl-academic_navy .rs-sec-title { border-left: none; padding-left: 0; border-bottom: 1.5px solid var(--rs-accent, #1e3a5f); padding-bottom: 2px; color: var(--rs-accent, #1e3a5f); font-size: 10.2pt; }
  .tpl-clean_azure .rs-sec-title { border-left: none; padding-left: 0; border-bottom: 1.5px solid var(--rs-accent, #0284c7); padding-bottom: 3px; color: var(--rs-accent, #0284c7); font-size: 10.2pt; }
  .rs-table { width: 100%; border-collapse: collapse; table-layout: fixed; box-sizing: border-box; font-size: 9pt; }
  .rs-table th, .rs-table td { box-sizing: border-box; padding: 5px 8px; text-align: left; vertical-align: top; word-break: break-word; line-height: 1.45; }
  .rs-table thead th { background: var(--rs-soft, #eff6ff); color: var(--rs-ink, #0f172a); font-weight: 700; }
  .rs-table.rs-border-solid { border: 1px solid #94a3b8; }
  .rs-table.rs-border-solid th, .rs-table.rs-border-solid td { border: 1px solid #94a3b8; }
  .tpl-classic_grid .rs-table.rs-border-solid { border: 1px solid #334155; }
  .tpl-classic_grid .rs-table.rs-border-solid th, .tpl-classic_grid .rs-table.rs-border-solid td { border: 1px solid #334155; padding: 5.5px 9px; font-size: 8.8pt; }
  .tpl-classic_grid .rs-table td:first-child, .tpl-classic_grid .rs-table td[rowspan] { vertical-align: middle; color: #0f172a; }
  .tpl-classic_grid .rs-table .rs-inline-img { display: block; margin: 0 auto; width: 88px; max-width: 100%; height: 112px; max-height: 116px; object-fit: cover; border-radius: 2px; border: 1px solid #cbd5e1; }
  .tpl-academic_navy .rs-table th, .tpl-academic_navy .rs-table td { text-align: center; border: 1px solid #cbd5e1; padding: 5px 6px; }
  .rs-table.rs-border-light th, .rs-table.rs-border-light td { border: 1px solid #e2e8f0; }
  .rs-table.rs-border-clean th, .rs-table.rs-border-clean td { border-bottom: 1px solid #e2e8f0; }
  .rs-cell-stack { display: flex; flex-direction: column; gap: 2.5px; }
  .rs-row3 { display: grid; grid-template-columns: 118px minmax(0, 1fr) auto; align-items: baseline; gap: 8px; margin-bottom: 1px; }
  .rs-r3-c { text-align: center; font-weight: 700; color: #0f172a; }
  .rs-r3-r { text-align: right; color: #1e293b; white-space: nowrap; }
  .rs-kv-line { display: flex; align-items: baseline; gap: 7px; font-size: 9pt; line-height: 1.45; color: #1e293b; }
  .rs-kv-sep { color: #94a3b8; }
  .rs-cbullet { display: flex; align-items: flex-start; gap: 5px; font-size: 8.9pt; line-height: 1.45; color: #1e293b; }
  .rs-cdot { color: #334155; font-weight: 700; line-height: 1.4; flex-shrink: 0; }
  .rs-cline { font-size: 8.9pt; line-height: 1.48; color: #1e293b; }
  .rs-cell-hr { border: none; border-top: 1px dashed #cbd5e1; margin: 4px 0; }
  .rs-items { display: flex; flex-direction: column; gap: 7px; }
  .rs-item { display: flex; flex-direction: column; gap: 2px; }
  .tpl-editorial_center .rs-item { border-bottom: 1px solid #e2e8f0; padding-bottom: 7px; margin-bottom: 1px; }
  .tpl-editorial_center .rs-item:last-child { border-bottom: none; padding-bottom: 0; }
  .tpl-editorial_center .rs-item-title-row { flex-direction: column; gap: 1px; align-items: flex-start; }
  .tpl-editorial_center .rs-item-sep { display: none; }
  .tpl-editorial_center .rs-item-sub { font-size: 8.8pt; color: #475569; }
  .tpl-slate_band .rs-item { display: grid; grid-template-columns: 122px minmax(0, 1fr); column-gap: 16px; row-gap: 2px; border-bottom: 1px solid #f1f5f9; padding-bottom: 7px; }
  .tpl-slate_band .rs-item:last-child { border-bottom: none; padding-bottom: 0; }
  .tpl-slate_band .rs-item-head { display: contents; }
  .tpl-slate_band .rs-period { grid-column: 1; grid-row: 1; font-size: 8.6pt; color: #64748b; padding-top: 2px; }
  .tpl-slate_band .rs-item-title-row { grid-column: 2; grid-row: 1; flex-direction: column; gap: 1px; align-items: flex-start; }
  .tpl-slate_band .rs-item-sep { display: none; }
  .tpl-slate_band .rs-bullets, .tpl-slate_band .rs-item-para { grid-column: 2; }
  .tpl-academic_navy .rs-item-head { display: grid; grid-template-columns: 124px minmax(0, 1fr) auto; align-items: baseline; gap: 8px; }
  .tpl-academic_navy .rs-period { order: -1; text-align: left; }
  .tpl-academic_navy .rs-item-title-row { display: contents; }
  .tpl-academic_navy .rs-item-title-row > strong { grid-column: 2; grid-row: 1; text-align: center; }
  .tpl-academic_navy .rs-item-sep { display: none; }
  .tpl-academic_navy .rs-item-sub { grid-column: 3; grid-row: 1; text-align: right; color: #334155; font-size: 8.9pt; }
  .rs-timeline .rs-item { border-left: 1.5px solid var(--rs-border, #cbd5e1); padding-left: 9px; }
  .rs-item-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .rs-item-title-row { display: flex; align-items: baseline; gap: 5px; flex-wrap: wrap; }
  .rs-item-sub { font-size: 9.1pt; color: #475569; }
  .rs-period { font-size: 8.7pt; color: #64748b; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .rs-item-para { margin: 1.5px 0; font-size: 9pt; color: #1e293b; line-height: 1.5; }
  .rs-badge { display: inline-block; font-size: 8pt; padding: 1px 6px; border-radius: 4px; background: var(--rs-soft, #eff6ff); color: var(--rs-accent, #1d4ed8); border: 1px solid var(--rs-border, #bfdbfe); font-weight: 600; }
  .rs-bullets { margin: 2px 0 0; padding-left: 16px; font-size: 9pt; color: #1e293b; }
  .rs-bullets li { margin: 1.5px 0; line-height: 1.45; }
  .rs-para { margin: 0; font-size: 9pt; color: #1e293b; line-height: 1.5; }
  .rs-card-grid { display: grid; gap: 8px; }
  .rs-grid-card { border: 1px solid var(--rs-border, #dbe3ee); border-radius: 5px; padding: 7px 9px; background: #ffffff; }
  .rs-card-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 3px; }
  .rs-card-body { font-size: 8.9pt; color: #334155; line-height: 1.45; }
  .logos-resume-sheet code { font-family: ui-monospace, Consolas, monospace; font-size: 8.5pt; background: #f1f5f9; padding: 0 3px; border-radius: 3px; }
  .logos-resume-sheet .rs-inline-img { display: block; max-width: 100%; max-height: 112px; width: auto; height: auto; object-fit: cover; border-radius: 4px; margin: 2px auto; }
  .logos-resume-sheet .rs-figure { margin: 2px 0; display: flex; flex-direction: column; gap: 4px; }
  .logos-resume-sheet .rs-align-left { align-items: flex-start; }
  .logos-resume-sheet .rs-align-center { align-items: center; }
  .logos-resume-sheet .rs-align-right { align-items: flex-end; }
  .logos-resume-sheet .rs-block-img { max-width: 100%; object-fit: cover; border-radius: 4px; border: 1px solid var(--rs-border, #e2e8f0); }
  .logos-resume-sheet .rs-fig-cap { font-size: 8.5pt; color: #64748b; }
  .rs-divider { border: none; border-top: 1px solid var(--rs-border, #cbd5e1); margin: 6px 0; }
  .rs-spacer { width: 100%; }
  .rs-stamp-wrap { display: flex; margin: 6px 0; }
  .rs-stamp-wrap.rs-align-left { justify-content: flex-start; }
  .rs-stamp-wrap.rs-align-center { justify-content: center; }
  .rs-stamp-wrap.rs-align-right { justify-content: flex-end; }
  .rs-stamp { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; width: 108px; height: 108px; border-radius: 50%; border: 2.5px solid var(--stamp-c, #1e3a5f); color: var(--stamp-c, #1e3a5f); box-shadow: inset 0 0 0 3px #ffffff, inset 0 0 0 4px var(--stamp-c, #1e3a5f); transform: rotate(-10deg); text-align: center; padding: 8px; box-sizing: border-box; font-weight: 700; letter-spacing: 0.08em; }
  .rs-stamp-main { font-size: 11pt; line-height: 1.2; }
  .rs-stamp-sub { font-size: 7.2pt; font-weight: 600; margin-top: 3px; opacity: 0.85; letter-spacing: 0.06em; }
  .rs-header.rs-hdr-invoice_head { justify-content: space-between; align-items: flex-start; border-bottom: 2.5px solid var(--rs-accent, #1d4ed8); padding-bottom: 12px; }
  .rs-inv-kicker { font-size: 7.5pt; letter-spacing: 0.14em; color: var(--rs-accent, #1d4ed8); font-weight: 700; }
  .rs-inv-title { margin: 2px 0 4px; font-size: 20pt; font-weight: 800; color: #0f172a; }
  .rs-inv-org { font-size: 10pt; color: #334155; font-weight: 600; }
  .rs-inv-meta { text-align: right; }
  .rs-inv-no { font-family: ui-monospace, Consolas, monospace; font-size: 11pt; font-weight: 700; color: var(--rs-accent, #1d4ed8); }
  .rs-inv-sub { font-size: 8.5pt; color: #475569; margin-top: 4px; }
  .logos-resume-sheet.page-landscape.tpl-honor_certificate { border: 3px double var(--rs-accent, #1e3a5f); padding: 28px 36px; min-height: 690px; display: flex; flex-direction: column; justify-content: center; }
  .rs-header.rs-hdr-cert_frame { flex-direction: column; text-align: center; border-bottom: none; margin-bottom: 12px; gap: 4px; }
  .rs-cert-kicker { font-size: 9pt; letter-spacing: 0.24em; color: var(--rs-accent, #1e3a5f); font-weight: 600; }
  .rs-cert-title { margin: 0; font-size: 28pt; font-weight: 700; letter-spacing: 0.22em; color: #0f172a; font-family: "Noto Serif SC", "Source Han Serif SC", "Georgia", serif; }
  .rs-cert-ornament { width: 140px; height: 2px; background: var(--rs-accent, #1e3a5f); margin: 6px auto 0; }
  .tpl-honor_certificate .rs-para { text-align: center; font-size: 13pt; line-height: 1.9; color: #1e293b; margin: 4px 0; }
  .logos-resume-sheet.page-card { padding: 18px 20px; border: 1.5px solid #cbd5e1; border-radius: 12px; background: linear-gradient(155deg, #f8fafc 0%, #ffffff 55%, #eff6ff 100%); }
  .rs-header.rs-hdr-card_split { border-bottom: 1.5px solid var(--rs-border, #cbd5e1); padding-bottom: 12px; margin-bottom: 10px; }
  .rs-card-org { font-size: 8pt; font-weight: 700; letter-spacing: 0.1em; color: #64748b; text-transform: uppercase; margin-bottom: 3px; }
  .rs-header.rs-hdr-letter_head { display: block; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; }
  .rs-letter-top { display: flex; justify-content: space-between; font-size: 8.8pt; color: #475569; margin-bottom: 8px; }
  .rs-letter-org { font-weight: 700; color: #0f172a; }
  .rs-letter-title { margin: 0; font-size: 20pt; font-weight: 700; text-align: center; letter-spacing: 0.12em; color: #0f172a; }
  .rs-letter-date { text-align: right; font-size: 8.8pt; color: #64748b; margin-top: 6px; }
  /* === Authentic Chinese E-Invoice (cn_invoice) === */
  .logos-resume-sheet.tpl-cn-invoice { padding: 26px 34px 20px; background: #fff; font-family: "SimSun", "Songti SC", "Noto Serif SC", "Microsoft YaHei", serif; color: #0f172a; }
  .rs-cn-inv-top { display: grid; grid-template-columns: 150px minmax(0, 1fr) 270px; align-items: center; gap: 16px; margin-bottom: 14px; }
  .rs-cn-qr { width: 88px; height: 88px; display: block; }
  .rs-cn-inv-center { position: relative; text-align: center; padding: 14px 0 8px; }
  .rs-cn-oval-seal { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -52%); width: 176px; height: 102px; pointer-events: none; }
  .rs-cn-inv-title { position: relative; z-index: 1; margin: 0; font-size: 24pt; font-weight: 700; color: #9b2c2c; letter-spacing: 0.14em; }
  .rs-cn-inv-double-rule { position: relative; z-index: 1; height: 5px; margin: 8px auto 0; width: 92%; border-top: 1.5px solid #9b2c2c; border-bottom: 1.5px solid #9b2c2c; }
  .rs-cn-inv-meta { display: flex; flex-direction: column; gap: 10px; font-size: 11pt; justify-self: end; }
  .rs-cn-red-lbl { color: #9b2c2c; font-weight: 600; }
  .rs-cn-inv-frame { border: 1.6px solid #9b2c2c; display: flex; flex-direction: column; }
  .rs-cn-inv-parties { display: grid; grid-template-columns: 34px 1fr 34px 1fr; border-bottom: 1.4px solid #9b2c2c; min-height: 92px; }
  .rs-cn-inv-vlabel { border-right: 1.2px solid #9b2c2c; color: #9b2c2c; font-weight: 600; font-size: 10pt; display: flex; align-items: center; justify-content: center; text-align: center; writing-mode: vertical-rl; letter-spacing: 0.25em; padding: 6px 0; }
  .rs-cn-inv-party-body { padding: 12px 14px; display: flex; flex-direction: column; justify-content: space-between; font-size: 10.5pt; border-right: 1.2px solid #9b2c2c; }
  .rs-cn-inv-party-body:last-child { border-right: none; }
  .rs-cn-inv-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10pt; }
  .rs-cn-inv-table thead th { color: #9b2c2c; font-weight: 600; padding: 8px 6px; border-bottom: 1px solid rgba(155, 44, 44, 0.24); text-align: center; }
  .rs-cn-inv-table tbody td { padding: 9px 8px; vertical-align: top; }
  .rs-cn-inv-filler td { height: 180px; }
  .rs-cn-inv-table tfoot td { padding: 8px 10px; border-top: 1px solid rgba(155, 44, 44, 0.28); border-bottom: 1.4px solid #9b2c2c; font-size: 10.5pt; }
  .rs-cn-inv-total-row { display: grid; grid-template-columns: 220px 1fr; border-bottom: 1.4px solid #9b2c2c; min-height: 44px; align-items: center; }
  .rs-cn-inv-total-lbl { height: 100%; display: flex; align-items: center; justify-content: center; color: #9b2c2c; font-weight: 600; border-right: 1.2px solid #9b2c2c; font-size: 10.5pt; }
  .rs-cn-inv-total-val { display: flex; justify-content: space-between; align-items: center; padding: 0 24px 0 18px; font-size: 11.5pt; }
  .rs-cn-inv-note-row { display: grid; grid-template-columns: 34px 1fr; min-height: 82px; }
  .rs-cn-inv-note-body { padding: 10px 14px; font-size: 9.8pt; color: #334155; }
  .rs-cn-inv-footer { margin-top: 12px; padding-left: 28px; font-size: 10.8pt; }
  /* === Authentic Chinese Landscape Honor Certificate (cn_certificate) === */
  .logos-resume-sheet.tpl-cn-certificate { padding: 20px; background: #fbfbfa; min-height: 794px; display: flex; }
  .rs-cn-cert-outer { position: relative; flex: 1; border: 2px solid #9b2c2c; padding: 14px; display: flex; background: #ffffff; }
  .rs-cn-cert-inner { flex: 1; border: 1.2px solid #9b2c2c; padding: 36px 68px 42px; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; }
  .rs-cn-corner { width: 76px; height: 76px; display: block; }
  .rs-c-tl, .rs-c-tr, .rs-c-bl, .rs-c-br { position: absolute; width: 76px; height: 76px; pointer-events: none; z-index: 2; }
  .rs-c-tl { top: 4px; left: 4px; }
  .rs-c-tr { top: 4px; right: 4px; transform: scaleX(-1); }
  .rs-c-bl { bottom: 4px; left: 4px; transform: scaleY(-1); }
  .rs-c-br { bottom: 4px; right: 4px; transform: scale(-1, -1); }
  .rs-cn-emblem { width: 68px; height: 68px; margin-bottom: 14px; }
  .rs-cn-cert-event { margin: 0 0 6px; font-size: 28pt; font-weight: 800; color: #9b2c2c; letter-spacing: 0.08em; text-align: center; }
  .rs-cn-cert-main-title { margin: 0 0 28px; font-size: 32pt; font-weight: 800; color: #9b2c2c; letter-spacing: 0.28em; text-align: center; }
  .rs-cn-cert-recipient { width: 100%; max-width: 780px; font-size: 17pt; font-family: "KaiTi", "STKaiti", "Noto Serif SC", serif; color: #1e293b; margin-bottom: 18px; display: flex; align-items: baseline; gap: 10px; }
  .rs-cn-cert-name-line { display: inline-block; min-width: 240px; padding: 0 18px 4px; border-bottom: 1.8px solid #1e293b; text-align: center; font-weight: 600; letter-spacing: 0.14em; }
  .rs-cn-cert-body { width: 100%; max-width: 780px; margin: 0 0 14px; text-indent: 2em; font-size: 17pt; line-height: 1.85; font-family: "KaiTi", "STKaiti", "Noto Serif SC", serif; color: #1e293b; }
  .rs-cn-cert-closing { width: 100%; max-width: 780px; margin: 0 0 36px; text-indent: 2em; font-size: 17pt; font-family: "KaiTi", "STKaiti", "Noto Serif SC", serif; color: #1e293b; }
  .rs-cn-cert-signoff { width: 100%; max-width: 780px; position: relative; display: flex; justify-content: flex-end; padding-right: 28px; min-height: 120px; }
  .rs-cn-cert-orgs { position: relative; z-index: 2; text-align: center; font-size: 14pt; line-height: 1.95; font-family: "KaiTi", "STKaiti", "Noto Serif SC", serif; color: #0f172a; }
  .rs-cn-cert-date { margin-top: 6px; letter-spacing: 0.08em; }
  .rs-cn-cert-seal { position: absolute; width: 132px; height: 132px; top: -18px; pointer-events: none; z-index: 1; }
  .rs-cn-cert-seal.seal-left { right: 136px; }
  .rs-cn-cert-seal.seal-right { right: 0; }
`;

export function renderResumeStandaloneHTML(title: string, spec: ResumeSpec): string {
  const ttl = title.trim() || spec.meta.title || [spec.profile.name, spec.profile.role].filter(Boolean).join(' - ') || 'Logos Formatted Document';
  const pageRule =
    spec.meta.page === 'A4-landscape'
      ? '@page { size: A4 landscape; margin: 10mm 12mm; }'
      : spec.meta.page === 'card'
        ? '@page { size: 170mm 106mm; margin: 4mm; }'
        : '';
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHTMLText(ttl)}</title><style>${RESUME_STANDALONE_CSS}${pageRule}</style></head><body>${buildResumeSheetHTML(spec)}</body></html>`;
}
