import { api, getAuthToken, getClientId, getDefaultServerUrl, resolveArtifactUrl } from '../api';

export type QuoteThemeId = 'slate' | 'midnight' | 'cobalt' | 'emerald';

export interface QuoteEntry {
  id: string;
  text: string;
  author?: string;
  source?: string;
  tags?: string[];
  note?: string;
  audio?: string;
  image?: string;
}

export interface QuotesDocSpec {
  title: string;
  subtitle?: string;
  theme: QuoteThemeId;
  interval: number;
  quotes: QuoteEntry[];
}

export const QUOTE_THEMES: Record<
  QuoteThemeId,
  { label: string; labelEn: string; bg: string; cardBg: string; accent: string; text: string; muted: string; border: string }
> = {
  slate: {
    label: '雾灰素雅',
    labelEn: 'Mist Slate',
    bg: 'linear-gradient(155deg, #f8fafc 0%, #eef2f6 52%, #e2e8f0 100%)',
    cardBg: 'rgba(255, 255, 255, 0.86)',
    accent: '#334155',
    text: '#0f172a',
    muted: '#475569',
    border: 'rgba(148, 163, 184, 0.36)',
  },
  midnight: {
    label: '静夜墨蓝',
    labelEn: 'Midnight Ink',
    bg: 'linear-gradient(155deg, #0b1120 0%, #111b31 55%, #1e293b 100%)',
    cardBg: 'rgba(15, 23, 42, 0.72)',
    accent: '#93c5fd',
    text: '#f8fafc',
    muted: '#cbd5e1',
    border: 'rgba(148, 163, 184, 0.22)',
  },
  cobalt: {
    label: '晴岚钴蓝',
    labelEn: 'Calm Cobalt',
    bg: 'linear-gradient(155deg, #eff6ff 0%, #e0ecff 52%, #dbeafe 100%)',
    cardBg: 'rgba(255, 255, 255, 0.84)',
    accent: '#1d4ed8',
    text: '#0f172a',
    muted: '#334155',
    border: 'rgba(59, 130, 246, 0.24)',
  },
  emerald: {
    label: '松烟青黛',
    labelEn: 'Pine Emerald',
    bg: 'linear-gradient(155deg, #ecfdf5 0%, #e6f6f0 52%, #d1fae5 100%)',
    cardBg: 'rgba(255, 255, 255, 0.85)',
    accent: '#047857',
    text: '#062c22',
    muted: '#335c50',
    border: 'rgba(16, 185, 129, 0.24)',
  },
};

export function hasQuotesDocSuffix(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith('.quotes.md');
}

export function isQuotesDocument(content?: string, docPath?: string): boolean {
  if (hasQuotesDocSuffix(docPath)) return true;
  const norm = String(content || '').replace(/^\uFEFF/, '').trimStart();
  return /^@quotes(?:\s|$)/m.test(norm) || (/^@quote(?:\s|$)/m.test(norm) && /^@end\s*$/m.test(norm));
}

function escapeAttr(val: string): string {
  return String(val || '')
    .replace(/\r?\n/g, ' ')
    .replace(/"/g, "'")
    .trim();
}

function parseAttrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    out[m[1].toLowerCase()] = (m[2] ?? m[3] ?? m[4] ?? '').trim();
  }
  return out;
}

export function isSafeQuoteMediaUrl(raw?: string, kind: 'image' | 'audio' = 'image'): boolean {
  const u = (raw || '').trim();
  if (!u) return false;
  const low = u.toLowerCase();
  if (low.startsWith('javascript:') || low.startsWith('vbscript:')) return false;
  if (kind === 'image' && low.startsWith('data:image/')) return true;
  if (kind === 'audio' && low.startsWith('data:audio/')) return true;
  return (
    low.startsWith('vault://') ||
    low.startsWith('http://') ||
    low.startsWith('https://') ||
    low.startsWith('/api/auth/storage/download') ||
    low.startsWith('/uploads/') ||
    low.startsWith('/artifacts/')
  );
}

export function resolveQuoteMediaUrl(raw?: string, kind: 'image' | 'audio' = 'image'): string {
  const u = (raw || '').trim();
  if (!u || !isSafeQuoteMediaUrl(u, kind)) return '';
  const low = u.toLowerCase();
  if (low.startsWith('data:')) return u;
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

export function createEmptyQuotesDoc(title = '智者知明'): QuotesDocSpec {
  return {
    title,
    subtitle: '箴言与沉思',
    theme: 'slate',
    interval: 8,
    quotes: [
      {
        id: 'q1',
        text: '你有权主宰自己的心灵，而非外界的纷扰。领悟这一点，你便拥有了力量。',
        author: 'Marcus Aurelius',
        source: '沉思录',
        tags: ['自律', '定力'],
        note: '在喧嚣中保持内在秩序。',
      },
      {
        id: 'q2',
        text: '知者不惑，仁者不忧，勇者不惧。',
        author: '孔子',
        source: '论语 · 子罕',
        tags: ['修身', '古典'],
      },
      {
        id: 'q3',
        text: '清晰地思考，是清晰地表达与创造的前提。',
        author: '知明 Logos',
        source: '格言辑录',
        tags: ['思辨'],
      },
    ],
  };
}

export function parseQuotesDoc(raw: string): { spec: QuotesDocSpec; error?: string } {
  const norm = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = norm.split('\n');
  const spec: QuotesDocSpec = {
    title: '智者知明',
    subtitle: '',
    theme: 'slate',
    interval: 8,
    quotes: [],
  };

  let sawHeader = false;
  let cur: QuoteEntry | null = null;
  let lastKey: 'text' | 'note' | '' = '';

  const flushQuote = () => {
    if (!cur) return;
    const text = (cur.text || '').trim();
    if (text) {
      spec.quotes.push({
        ...cur,
        id: cur.id || `q_${spec.quotes.length + 1}`,
        text,
        note: cur.note?.trim() || undefined,
        audio: cur.audio?.trim() || undefined,
        image: cur.image?.trim() || undefined,
      });
    }
    cur = null;
    lastKey = '';
  };

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const tr = rawLine.trim();
    if (!tr || tr.startsWith('//') || tr.startsWith('# ')) continue;

    if (/^@quotes(?:\s|$)/i.test(tr)) {
      sawHeader = true;
      const attrs = parseAttrs(tr.replace(/^@quotes\s*/i, ''));
      if (attrs.title) spec.title = attrs.title;
      if (attrs.subtitle) spec.subtitle = attrs.subtitle;
      if (attrs.theme && attrs.theme in QUOTE_THEMES) {
        spec.theme = attrs.theme as QuoteThemeId;
      }
      if (attrs.interval) {
        const n = Number(attrs.interval);
        if (Number.isFinite(n)) spec.interval = Math.max(3, Math.min(60, Math.round(n)));
      }
      continue;
    }

    if (/^@quote(?:\s|$)/i.test(tr)) {
      flushQuote();
      sawHeader = true;
      const attrs = parseAttrs(tr.replace(/^@quote\s*/i, ''));
      cur = {
        id: attrs.id || `q_${spec.quotes.length + 1}`,
        text: '',
        author: attrs.author || undefined,
        source: attrs.source || undefined,
        tags: attrs.tags
          ? attrs.tags
              .split(/[,，]/)
              .map((t) => t.trim())
              .filter(Boolean)
          : undefined,
      };
      lastKey = '';
      continue;
    }

    if (/^@end\s*$/i.test(tr)) {
      flushQuote();
      continue;
    }

    if (cur) {
      const kv = /^(text|note|audio|image|author|source|tags)\s*:\s*(.*)$/i.exec(tr);
      if (kv) {
        const key = kv[1].toLowerCase();
        const val = kv[2].trim();
        if (key === 'text') {
          cur.text = cur.text ? `${cur.text}\n${val}` : val;
          lastKey = 'text';
        } else if (key === 'note') {
          cur.note = cur.note ? `${cur.note}\n${val}` : val;
          lastKey = 'note';
        } else if (key === 'audio') {
          cur.audio = val;
          lastKey = '';
        } else if (key === 'image') {
          cur.image = val;
          lastKey = '';
        } else if (key === 'author') {
          cur.author = val;
          lastKey = '';
        } else if (key === 'source') {
          cur.source = val;
          lastKey = '';
        } else if (key === 'tags') {
          cur.tags = val
            .split(/[,，]/)
            .map((t) => t.trim())
            .filter(Boolean);
          lastKey = '';
        }
      } else if (lastKey === 'text') {
        cur.text = cur.text ? `${cur.text}\n${tr}` : tr;
      } else if (lastKey === 'note') {
        cur.note = cur.note ? `${cur.note}\n${tr}` : tr;
      }
    }
  }

  flushQuote();

  if (!sawHeader && norm.trim()) {
    return {
      spec,
      error: '语录文档缺少 @quotes 或 @quote 指令头，请遵循 .quotes.md 格式规范',
    };
  }
  return { spec };
}

export function serializeQuotesDoc(spec: QuotesDocSpec): string {
  const headerAttrs: string[] = [`title="${escapeAttr(spec.title || '智者知明')}"`];
  if (spec.subtitle?.trim()) headerAttrs.push(`subtitle="${escapeAttr(spec.subtitle)}"`);
  headerAttrs.push(`theme="${spec.theme in QUOTE_THEMES ? spec.theme : 'slate'}"`);
  headerAttrs.push(`interval="${Math.max(3, Math.min(60, Math.round(spec.interval || 8)))}"`);

  const blocks: string[] = [`@quotes ${headerAttrs.join(' ')}`];
  for (let i = 0; i < spec.quotes.length; i += 1) {
    const q = spec.quotes[i];
    if (!q.text?.trim()) continue;
    const attrs: string[] = [`id="${escapeAttr(q.id || `q_${i + 1}`)}"`];
    if (q.author?.trim()) attrs.push(`author="${escapeAttr(q.author)}"`);
    if (q.source?.trim()) attrs.push(`source="${escapeAttr(q.source)}"`);
    if (q.tags && q.tags.length > 0) {
      const cleanedTags = q.tags.map((t) => escapeAttr(t)).filter(Boolean);
      if (cleanedTags.length > 0) attrs.push(`tags="${cleanedTags.join(',')}"`);
    }
    const lines = [`@quote ${attrs.join(' ')}`];
    for (const ln of q.text.replace(/\r\n/g, '\n').split('\n')) {
      lines.push(`text: ${ln}`);
    }
    if (q.note?.trim()) {
      for (const ln of q.note.replace(/\r\n/g, '\n').split('\n')) {
        lines.push(`note: ${ln}`);
      }
    }
    if (q.audio?.trim()) lines.push(`audio: ${q.audio.trim()}`);
    if (q.image?.trim()) lines.push(`image: ${q.image.trim()}`);
    lines.push('@end');
    blocks.push(lines.join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}
