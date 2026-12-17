import { api, getAuthToken, getClientId, getDefaultServerUrl, resolveArtifactUrl } from '../api';

export interface ResumePresetInfo {
  id: 'classic_table' | 'modern_split' | 'academic_cv' | 'executive_grid' | 'compact_onepage';
  name: string;
  name_en: string;
  description: string;
  description_en: string;
  theme: 'cobalt' | 'slate' | 'emerald' | 'indigo' | 'charcoal';
}

export const RESUME_PRESETS: ResumePresetInfo[] = [
  {
    id: 'classic_table',
    name: '经典表格式简历',
    name_en: 'Classic Tabular Resume',
    description: '规范边框多栏表格布局，适合校招、国企及严谨行政技术投递',
    description_en: 'Formal bordered multi-column tables suited for campus, enterprise & structured applications',
    theme: 'slate',
  },
  {
    id: 'modern_split',
    name: '现代双栏分栏简历',
    name_en: 'Modern Split-Column Resume',
    description: '左右非对称分栏设计，左侧摘要与技能、右侧经历与项目',
    description_en: 'Asymmetric two-column split with profile/skills sidebar and experience timeline',
    theme: 'cobalt',
  },
  {
    id: 'academic_cv',
    name: '学术履历（Academic CV）',
    name_en: 'Academic Curriculum Vitae',
    description: '简洁居中抬头与学术分节排版，适合硕博申请、科研与教职',
    description_en: 'Centered scholarly header and clean rules for graduate, research & faculty CVs',
    theme: 'charcoal',
  },
  {
    id: 'executive_grid',
    name: '商务网格卡片简历',
    name_en: 'Executive Grid Resume',
    description: '能力网格与成果卡片结合，突出核心业务指标与管理业绩',
    description_en: 'Impact metric cards paired with leadership timeline',
    theme: 'indigo',
  },
  {
    id: 'compact_onepage',
    name: '紧凑单页高效简历',
    name_en: 'Compact One-Page Resume',
    description: '高信息密度单页排版，最大化呈现工程经历与技术栈',
    description_en: 'High-density single-page layout maximizing engineering projects & skills',
    theme: 'emerald',
  },
];

export const RESUME_THEME_PALETTES: Record<
  string,
  { label: string; labelEn: string; primary: string; softBg: string; border: string; ink: string }
> = {
  cobalt: { label: '钴蓝商务', labelEn: 'Cobalt Blue', primary: '#1d4ed8', softBg: '#eff6ff', border: '#bfdbfe', ink: '#0f172a' },
  slate: { label: '经典板岩', labelEn: 'Slate Gray', primary: '#334155', softBg: '#f1f5f9', border: '#cbd5e1', ink: '#0f172a' },
  emerald: { label: '松石青翠', labelEn: 'Emerald', primary: '#047857', softBg: '#ecfdf5', border: '#a7f3d0', ink: '#0f172a' },
  indigo: { label: '深靛科技', labelEn: 'Indigo', primary: '#4338ca', softBg: '#eef2ff', border: '#c7d2fe', ink: '#1e1b4b' },
  charcoal: { label: '学院极简黑', labelEn: 'Charcoal', primary: '#111827', softBg: '#f3f4f6', border: '#d1d5db', ink: '#111827' },
};

export interface ResumeMeta {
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
  kind: 'table' | 'section' | 'split' | 'image';
  title?: string;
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
const RE_FENCE_RESUME = /^`{3,}\s*resume(?:\s+.*)?$/i;
const RE_FENCE_CLOSE = /^`{3,}\s*$/;
const RE_ATTR_PAIR = /([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/g;
const RE_CELL_DIRECT = /\{([a-zA-Z_][a-zA-Z0-9_]*)(?:=([^}\s]+))?\}/g;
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

export function extractResumeBlock(markdown: string): { isResume: boolean; body: string; error?: string } {
  const norm = String(markdown || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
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
  if (openIdx < 0) {
    return { isResume: false, body: '' };
  }
  if (closeIdx < 0) {
    return { isResume: true, body: '', error: '简历文档格式错误：```resume 代码块缺少闭合标记 ```' };
  }
  const before = lines.slice(0, openIdx).join('\n').trim();
  if (before) {
    return {
      isResume: true,
      body: '',
      error: '简历属于特殊格式文档，只能保存简历代码块（```resume），不能包含任何前置文本',
    };
  }
  const after = lines.slice(closeIdx + 1).join('\n').trim();
  if (after) {
    return {
      isResume: true,
      body: '',
      error: '简历属于特殊格式文档，只能保存单一简历代码块（```resume），不能包含其他文本或额外内容',
    };
  }
  const body = lines.slice(openIdx + 1, closeIdx).join('\n').trim();
  if (!body) {
    return { isResume: true, body: '', error: '简历代码块内容不能为空' };
  }
  return { isResume: true, body };
}

export function isResumeMarkdownDoc(markdown: string): boolean {
  const norm = String(markdown || '').replace(/\r\n/g, '\n');
  return norm.split('\n').some((ln) => RE_FENCE_RESUME.test(ln.trim()));
}

export function wrapResumeDocument(dslBody: string): string {
  const clean = String(dslBody || '').replace(/\r\n/g, '\n').trim();
  return `\`\`\`resume\n${clean}\n\`\`\``;
}

export function validateStrictResumeDoc(markdown: string): {
  valid: boolean;
  isResume: boolean;
  error?: string;
  spec?: ResumeSpec;
  body?: string;
} {
  const ex = extractResumeBlock(markdown);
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

function parseTableCell(raw: string, profile: ResumeProfile): ResumeTableCell {
  const cell: ResumeTableCell = { text: '' };
  const clean = raw.replace(RE_CELL_DIRECT, (tok, kRaw: string, vRaw?: string) => {
    const k = kRaw.toLowerCase();
    const v = (vRaw || '').trim();
    switch (k) {
      case 'colspan':
      case 'cs': {
        const n = parseInt(v, 10);
        if (n > 1 && n <= 12) cell.colspan = n;
        break;
      }
      case 'rowspan':
      case 'rs': {
        const n = parseInt(v, 10);
        if (n > 1 && n <= 12) cell.rowspan = n;
        break;
      }
      case 'align':
        if (v === 'left' || v === 'center' || v === 'right') cell.align = v;
        break;
      case 'bold':
      case 'b':
        cell.bold = !v || v === 'true' || v === '1';
        break;
      case 'muted':
        cell.muted = !v || v === 'true' || v === '1';
        break;
      case 'bg':
        if (RE_SAFE_HEX.test(v)) cell.bg = v;
        break;
      case 'w':
      case 'width':
        if (RE_SAFE_DIM.test(v)) cell.width = v;
        break;
      default:
        return tok;
    }
    return '';
  });
  cell.text = interpolateResumeVars(clean.trim(), profile);
  return cell;
}

function isTableSeparatorLine(line: string): boolean {
  const tr = line.trim();
  return tr.includes('-') && tr.includes('|') && /^[\|\-:\s]+$/.test(tr);
}

function createEmptySpec(): ResumeSpec {
  return {
    meta: {
      template: 'modern_split',
      theme: 'cobalt',
      accent: '',
      title: '个人简历',
      page: 'A4',
      font_size: '10pt',
      header_style: 'banner',
      table_border: 'light',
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

    if (ln === '@resume' || ln.startsWith('@resume ')) {
      flushBlock();
      mode = 'meta';
      const attrs = parseDirectiveAttrs(ln.slice(7));
      if (attrs.template) spec.meta.template = attrs.template;
      if (attrs.theme) spec.meta.theme = attrs.theme;
      if (attrs.accent) spec.meta.accent = attrs.accent;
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
        if (k === 'template') spec.meta.template = v;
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
        else if (lk === 'summary' || lk === 'bio' || lk === 'about') spec.profile.summary = v;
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
            : cells.map((c) => parseTableCell(c, { ...spec.profile, name: '{{profile.name}}', role: '{{profile.role}}', phone: '{{profile.phone}}', email: '{{profile.email}}', location: '{{profile.location}}', website: '{{profile.website}}', avatar: '{{profile.avatar}}', summary: '{{profile.summary}}' })),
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
  const p: ResumeProfile = {
    name: profileOverride?.name?.trim() || '林知明',
    role: profileOverride?.role?.trim() || '资深全栈系统架构师',
    phone: profileOverride?.phone?.trim() || '138-0013-8000',
    email: profileOverride?.email?.trim() || 'linzhiming@example.com',
    location: profileOverride?.location?.trim() || '北京 · 海淀',
    website: profileOverride?.website?.trim() || 'https://github.com/example',
    avatar: profileOverride?.avatar?.trim() || '',
    summary:
      profileOverride?.summary?.trim() ||
      '6年分布式后端与多端应用研发经验，擅长高并发 Go 服务、React/TypeScript 架构及 AI 工作台系统落地。',
    extra: profileOverride?.extra || [],
  };

  const preset = RESUME_PRESETS.find((x) => x.id === templateId) || RESUME_PRESETS[0];
  const tpl = templateId || preset.id;
  const theme = themeOverride || preset.theme || 'cobalt';
  const fontSize = tpl === 'compact_onepage' ? '9.5pt' : '10pt';
  const hdrStyle = tpl === 'classic_table' ? 'table' : tpl === 'academic_cv' ? 'center' : 'banner';
  const tableBorder = tpl === 'classic_table' ? 'solid' : tpl === 'academic_cv' ? 'clean' : 'light';

  const header = `@resume
template: ${tpl}
theme: ${theme}
page: A4
font_size: ${fontSize}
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

  if (tpl === 'classic_table') {
    return `${header}@table title="基本档案" cols="18%,32%,18%,32%" border="solid"
| {bold}{bg=#f1f5f9}姓名 | {{profile.name}} | {bold}{bg=#f1f5f9}求职意向 | {{profile.role}} |
| {bold}{bg=#f1f5f9}联系电话 | {{profile.phone}} | {bold}{bg=#f1f5f9}电子邮箱 | {{profile.email}} |
| {bold}{bg=#f1f5f9}所在城市 | {{profile.location}} | {bold}{bg=#f1f5f9}个人主页 | {{profile.website}} |
| {bold}{bg=#f1f5f9}个人优势 | {colspan=3}{{profile.summary}} |
@end

@section title="教育背景" layout="table" cols="24%,28%,28%,20%" border="solid"
@header 起止时间 | 毕业院校 | 专业及学历 | 荣誉 / 绩点
2016.09 - 2020.06 | 中南大学 | 计算机科学与技术 · 本科 | GPA 3.85/4.0 · 一等奖学金
@end

@section title="工作履历" layout="table" cols="22%,26%,52%" border="solid"
@header 在职时间 | 单位及岗位 | 核心职责与工作业绩
2022.03 - 至今 | 星辰科技有限公司 · 资深架构师 | 主导高并发网关与文档平台重构，系统P99延迟下降52%，推动多端一致性工程交付。
2020.07 - 2022.02 | 云图智能实验室 · 全栈工程师 | 负责核心数据看板、知识检索引擎及自动化测试流水线建设，支持日均百万级请求。
@end

@section title="专业技能与资质" layout="kv_table" cols="24%,76%" border="solid"
| 核心语言与栈 | Go, TypeScript, React, SQLite, Python, Docker, Nginx |
| 证书与评价 | 软考系统架构设计师 · CET-6 · 具备严谨的工程架构能力与跨团队协作素养 |
@end`;
  }

  if (tpl === 'modern_split') {
    return `${header}@split cols="34%,66%"
@left
@section title="个人概述" layout="text"
{{profile.summary}}
@end

@section title="教育背景" layout="cards"
@item title="中南大学" subtitle="计算机科学与技术 · 本科" period="2016 - 2020"
- GPA 3.85 / 4.0（专业前 5%）
@end
@end

@section title="核心技能" layout="kv_table" cols="34%,66%" border="clean"
| 后端工程 | Go · SQLite · gRPC |
| 前端多端 | React · TS · Wails · Kotlin |
| AI 系统 | LLM Orchestration · RAG |
@end
@right
@section title="工作经历" layout="timeline"
@item title="星辰科技有限公司" subtitle="资深后端与架构师" period="2022.03 - 至今" badge="核心团队"
- 主导文档存储与高并发检索重构，核心 API 吞吐量提升 3.4 倍
- 设计并落地大模型工具调度及多端协同同步框架
@end
@item title="云图智能实验室" subtitle="全栈研发工程师" period="2020.07 - 2022.02"
- 从零搭建多端客户端工程与自动化构建发布流水线
@end
@end

@section title="代表项目" layout="cards"
@item title="Logos 多端知识工作台" subtitle="系统负责人" period="2024 - 至今"
- 统一桌面端、移动端与 Web 体验，支持 LaTeX 排版与结构化简历引擎
@end
@end
@end`;
  }

  if (tpl === 'academic_cv') {
    return `${header}@section title="研究方向" layout="text"
分布式系统、知识表示与结构化文档引擎、人机协同智能辅助学习系统。
@end

@section title="教育背景" layout="cards"
@item title="中南大学 · 信息科学与工程学院" subtitle="计算机科学与技术工学学士" period="2016.09 - 2020.06"
- GPA 3.85 / 4.00（Rank 3/120），校级优秀毕业生
@end
@end

@section title="代表性论文与成果" layout="cards"
@item title="Adaptive Knowledge Structuring with Declarative Document Graphs" subtitle="第一作者 · Systems Workshop" period="2025"
- 提出声明式图文混合排版内核，端到端渲染耗时降低 41%
@end
@end

@section title="科研项目与教学助教" layout="table" cols="22%,32%,46%" border="clean"
@header 时间 | 项目 / 课程名称 | 承担角色与贡献
2023 - 2025 | 高性能知识库检索与协同平台 | 核心架构设计与算法优化
2021 - 2023 | 操作系统课程助教 | 编写实验指导书与自动评测脚本
@end

@section title="荣誉与技能" layout="kv_table" cols="22%,78%" border="clean"
| 获奖情况 | 国家级程序设计竞赛银奖、优秀研究生标兵 |
| 技术工具 | Go, Python, LaTeX, React, Linux, Git |
@end`;
  }

  if (tpl === 'executive_grid') {
    return `${header}@section title="高管洞察与核心贡献" layout="grid" cols="50%,50%"
@card title="架构与规模化交付" tag="P99 -52%"
主导百万级日活云原生架构演进，SLA 稳定保持在 99.98% 以上。
@end
@card title="AI 生产力体系" tag="效率 +3.2x"
带领 14 人跨职能团队落地企业级智能体工作流与知识工程平台。
@end
@end

@section title="管理与任职经历" layout="cards"
@item title="星辰科技有限公司" subtitle="研发总监 / 首席架构师" period="2022.03 - 至今" badge="核心管理层"
- 统筹 3 条核心产品线研发规划与架构治理，年度研发交付周期缩短 35%
- 建立多端质量门禁与自动化发布体系，重大线上故障率趋近于零
@end
@item title="云图实验室" subtitle="技术负责人" period="2020.07 - 2022.02"
- 从 0 到 1 打造知识管理与文档协同引擎，完成 3 轮头部行业客户标杆交付
@end
@end

@section title="教育及技术矩阵" layout="kv_table" cols="22%,78%"
| 学历背景 | 中南大学 · 计算机科学与技术（本科） |
| 关键专长 | 高并发架构 · 跨端协同 · 组织管理 · 研发效能工程 |
@end`;
  }

  return `${header}@table cols="20%,30%,20%,30%" border="clean" compact="true"
| **当前岗位** | {{profile.role}} | **教育背景** | 中南大学 · 本科 (GPA 3.85) |
| **核心语言** | Go · TypeScript · SQL · Python | **工作年限** | 6年全栈与系统架构经验 |
@end

@section title="工作经历" layout="cards" compact="true"
@item title="星辰科技有限公司" subtitle="资深系统架构师" period="2022.03 - 至今"
- 重构文档引擎与分布式网关，峰值吞吐提升 340%，P99 < 18ms
- 主导 AI 工具链、多端同步与 PDF 排版引擎落地
@end
@item title="云图实验室" subtitle="全栈开发工程师" period="2020.07 - 2022.02"
- 设计实现桌面/移动/Web 三端统一 API 协议与离线存储引擎
@end
@end

@section title="核心项目" layout="grid" cols="50%,50%" compact="true"
@card title="Logos AI 知识工作台" tag="Go · React · Wails"
集成知识库、公式图表、1对1教学及声明式简历系统。
@end
@card title="高可用协同同步内核" tag="Go · SQLite · SSE"
支持离线版本回溯、密码隔离与低延迟流式协作。
@end
@end

@section title="技能清单" layout="bullets" compact="true"
- **后端与存储**：Go, SQLite WAL, REST/SSE, Docker, Linux 性能调优
- **前端与跨端**：React, TypeScript, Vite, Wails WebView2, Android WebView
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
  return `${dirs.join('')}${cell.text}`;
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
  if (blk.kind === 'split') {
    const cols = blk.cols?.length ? ` cols="${blk.cols.join(',')}"` : '';
    const leftStr = (blk.left_blocks || []).map(serializeBlock).join('\n\n');
    const rightStr = (blk.right_blocks || []).map(serializeBlock).join('\n\n');
    return `@split${cols}\n@left\n${leftStr}\n@right\n${rightStr}\n@end`;
  }
  const attrs: string[] = [];
  if (blk.title) attrs.push(`title="${escapeAttr(blk.title)}"`);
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
  const lines: string[] = [
    '@resume',
    `template: ${spec.meta.template || 'modern_split'}`,
    `theme: ${spec.meta.theme || 'cobalt'}`,
    ...(spec.meta.accent ? [`accent: ${spec.meta.accent}`] : []),
    ...(spec.meta.title ? [`title: ${spec.meta.title}`] : []),
    `page: ${spec.meta.page || 'A4'}`,
    `font_size: ${spec.meta.font_size || '10pt'}`,
    `header_style: ${spec.meta.header_style || 'banner'}`,
    `table_border: ${spec.meta.table_border || 'light'}`,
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
    `summary: ${spec.profile.summary || ''}`,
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
                return `<${tag}${attrs}>${formatResumeInlineHTML(c.text)}</${tag}>`;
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
        .map(
          (it) => `<div class="rs-item">
            <div class="rs-item-head">
              <div class="rs-item-title-row"><strong>${escapeHTMLText(it.title)}</strong>${it.subtitle ? `<span class="rs-item-sub"> · ${escapeHTMLText(it.subtitle)}</span>` : ''}${it.badge ? `<span class="rs-badge">${escapeHTMLText(it.badge)}</span>` : ''}</div>
              ${it.period ? `<span class="rs-period">${escapeHTMLText(it.period)}</span>` : ''}
            </div>
            ${
              it.lines?.length
                ? `<ul class="rs-bullets">${it.lines.map((l) => `<li>${formatResumeInlineHTML(l.replace(/^[-*]\s+/, '').trim())}</li>`).join('')}</ul>`
                : ''
            }
          </div>`,
        )
        .join('')}</div>`;
    } else if (b.layout === 'bullets') {
      inner = `<ul class="rs-bullets">${(b.lines || []).map((l) => `<li>${formatResumeInlineHTML(l.replace(/^[-*]\s+/, '').trim())}</li>`).join('')}</ul>`;
    } else {
      inner = (b.lines || []).map((l) => `<p class="rs-para">${formatResumeInlineHTML(l)}</p>`).join('');
    }
    return `<section class="rs-section${b.compact ? ' is-compact' : ''}">${b.title ? `<div class="rs-sec-title">${escapeHTMLText(b.title)}</div>` : ''}${inner}</section>`;
  };

  const showSummary =
    spec.profile.summary && spec.meta.header_style !== 'table' && spec.meta.template !== 'modern_split';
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

  return `<div class="logos-resume-sheet tpl-${escapeHTMLText(spec.meta.template)}" style="--rs-accent:${escapeHTMLText(pal.primary)};--rs-soft:${escapeHTMLText(pal.softBg)};--rs-border:${escapeHTMLText(pal.border)};--rs-ink:${escapeHTMLText(pal.ink)};--rs-font:${escapeHTMLText(spec.meta.font_size || '10pt')};">
    <header class="rs-header rs-hdr-${escapeHTMLText(spec.meta.header_style || 'banner')}">
      ${avatarSafe ? `<img class="rs-avatar" src="${escapeHTMLText(avatarSafe)}" alt="avatar" />` : ''}
      <div class="rs-hdr-main">
        <h1 class="rs-name">${escapeHTMLText(spec.profile.name || spec.meta.title || '个人简历')}</h1>
        ${spec.profile.role ? `<div class="rs-role">${escapeHTMLText(spec.profile.role)}</div>` : ''}
        ${contacts.length ? `<div class="rs-contacts"><span>${contacts.join('</span><span class="rs-dot">·</span><span>')}</span></div>` : ''}
        ${showSummary ? `<p class="rs-summary">${formatResumeInlineHTML(spec.profile.summary)}</p>` : ''}
      </div>
    </header>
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
  .logos-resume-sheet { font-size: var(--rs-font, 10pt); line-height: 1.5; color: var(--rs-ink, #0f172a); width: 100%; box-sizing: border-box; }
  .logos-resume-sheet a { color: var(--rs-accent, #1d4ed8); text-decoration: none; }
  .rs-header { display: flex; align-items: center; gap: 14px; padding-bottom: 10px; margin-bottom: 12px; border-bottom: 2px solid var(--rs-accent, #1d4ed8); }
  .rs-header.rs-hdr-banner { background: var(--rs-soft, #eff6ff); padding: 13px 16px; border-radius: 6px; border: 1px solid var(--rs-border, #bfdbfe); border-bottom: 2.5px solid var(--rs-accent, #1d4ed8); }
  .rs-header.rs-hdr-center { flex-direction: column; text-align: center; justify-content: center; }
  .rs-header.rs-hdr-table { padding-bottom: 8px; margin-bottom: 10px; }
  .rs-avatar { width: 68px; height: 86px; object-fit: cover; border-radius: 4px; border: 1px solid var(--rs-border, #cbd5e1); flex-shrink: 0; }
  .rs-hdr-main { flex: 1; min-width: 0; }
  .rs-name { margin: 0 0 2px; font-size: 18pt; font-weight: 800; color: var(--rs-ink, #0f172a); }
  .rs-role { font-size: 10.5pt; font-weight: 600; color: var(--rs-accent, #1d4ed8); margin-bottom: 4px; }
  .rs-contacts { font-size: 8.8pt; color: #475569; display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
  .rs-header.rs-hdr-center .rs-contacts { justify-content: center; }
  .rs-dot { opacity: 0.55; }
  .rs-summary { margin: 6px 0 0; font-size: 9.2pt; color: #334155; line-height: 1.5; }
  .rs-body { display: flex; flex-direction: column; gap: 11px; }
  .rs-split { display: grid; gap: 14px; align-items: start; }
  .rs-split-left { background: var(--rs-soft, #f8fafc); padding: 10px 11px; border-radius: 6px; border: 1px solid var(--rs-border, #e2e8f0); display: flex; flex-direction: column; gap: 10px; }
  .rs-split-right { display: flex; flex-direction: column; gap: 10px; }
  .rs-section { display: flex; flex-direction: column; gap: 5px; break-inside: avoid-page; }
  .rs-section.is-compact { gap: 3px; }
  .rs-sec-title { font-size: 11pt; font-weight: 700; color: var(--rs-accent, #1d4ed8); border-left: 3.5px solid var(--rs-accent, #1d4ed8); padding-left: 7px; margin-bottom: 3px; line-height: 1.25; }
  .tpl-academic_cv .rs-sec-title { border-left: none; padding-left: 0; border-bottom: 1.2px solid var(--rs-accent, #111827); padding-bottom: 2px; }
  .rs-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9.2pt; }
  .rs-table th, .rs-table td { padding: 5px 8px; text-align: left; vertical-align: top; word-break: break-word; line-height: 1.45; }
  .rs-table thead th { background: var(--rs-soft, #eff6ff); color: var(--rs-ink, #0f172a); font-weight: 700; }
  .rs-table.rs-border-solid th, .rs-table.rs-border-solid td { border: 1px solid #94a3b8; }
  .rs-table.rs-border-light th, .rs-table.rs-border-light td { border: 1px solid #e2e8f0; }
  .rs-table.rs-border-clean th, .rs-table.rs-border-clean td { border-bottom: 1px solid #e2e8f0; }
  .rs-items { display: flex; flex-direction: column; gap: 7px; }
  .rs-item { display: flex; flex-direction: column; gap: 2px; }
  .rs-timeline .rs-item { border-left: 1.5px solid var(--rs-border, #cbd5e1); padding-left: 9px; }
  .rs-item-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .rs-item-title-row { display: flex; align-items: baseline; gap: 5px; flex-wrap: wrap; }
  .rs-item-sub { font-size: 9.2pt; color: #475569; }
  .rs-period { font-size: 8.8pt; color: #64748b; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .rs-badge { display: inline-block; font-size: 8pt; padding: 1px 6px; border-radius: 4px; background: var(--rs-soft, #eff6ff); color: var(--rs-accent, #1d4ed8); border: 1px solid var(--rs-border, #bfdbfe); font-weight: 600; }
  .rs-bullets { margin: 2px 0 0; padding-left: 16px; font-size: 9.2pt; color: #1e293b; }
  .rs-bullets li { margin: 1.5px 0; line-height: 1.45; }
  .rs-para { margin: 0; font-size: 9.2pt; color: #1e293b; line-height: 1.5; }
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
`;

export function renderResumeStandaloneHTML(title: string, spec: ResumeSpec): string {
  const ttl = title.trim() || [spec.profile.name, spec.profile.role].filter(Boolean).join(' - ') || 'Logos Resume';
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHTMLText(ttl)}</title><style>${RESUME_STANDALONE_CSS}</style></head><body>${buildResumeSheetHTML(spec)}</body></html>`;
}
