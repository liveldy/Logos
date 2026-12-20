import getStroke from 'perfect-freehand';

export type LHWTool = 'pen' | 'highlighter';
export type LHWPaper = 'blank' | 'ruled' | 'grid' | 'dot';
export type LHWPoint = [number, number, number];

export interface LHWStroke {
  id: string;
  tool: LHWTool;
  color: string;
  width: number;
  opacity: number;
  points: LHWPoint[];
}

export interface LHWPage {
  id: string;
  strokes: LHWStroke[];
}

export interface LHWDocument {
  format: 'logos-handwriting';
  version: 1;
  id: string;
  title: string;
  page: {
    preset: 'A4' | 'custom';
    width: number;
    height: number;
    paper: LHWPaper;
  };
  pages: LHWPage[];
  meta: {
    created_at: string;
    updated_at: string;
    stroke_count: number;
  };
}

export const LHW_EXT = '.lhw';
export const LHW_DEFAULT_WIDTH = 794;
export const LHW_DEFAULT_HEIGHT = 1123;

export function hasHandwritingDocSuffix(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith(LHW_EXT);
}

export function createLHWId(prefix = 'hw'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyHandwritingDoc(title = '未命名手写文档', paper: LHWPaper = 'grid'): LHWDocument {
  const now = new Date().toISOString();
  return {
    format: 'logos-handwriting',
    version: 1,
    id: createLHWId('hw'),
    title: title.replace(/\.lhw$/i, '').trim() || '未命名手写文档',
    page: {
      preset: 'A4',
      width: LHW_DEFAULT_WIDTH,
      height: LHW_DEFAULT_HEIGHT,
      paper,
    },
    pages: [{ id: createLHWId('p'), strokes: [] }],
    meta: {
      created_at: now,
      updated_at: now,
      stroke_count: 0,
    },
  };
}

export function countLHWStrokes(doc: LHWDocument): number {
  return doc.pages.reduce((sum, p) => sum + p.strokes.length, 0);
}

export function parseHandwritingDoc(raw: string, fallbackTitle = '未命名手写文档'): LHWDocument {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return createEmptyHandwritingDoc(fallbackTitle);
  try {
    const obj = JSON.parse(trimmed);
    if (!obj || typeof obj !== 'object') return createEmptyHandwritingDoc(fallbackTitle);
    const width = Number(obj.page?.width);
    const height = Number(obj.page?.height);
    const paperRaw = String(obj.page?.paper || 'grid');
    const paper: LHWPaper =
      paperRaw === 'blank' || paperRaw === 'ruled' || paperRaw === 'grid' || paperRaw === 'dot'
        ? paperRaw
        : 'grid';
    const pages: LHWPage[] = Array.isArray(obj.pages)
      ? obj.pages
          .filter((p: any) => p && typeof p === 'object')
          .map((p: any, pIdx: number) => ({
            id: String(p.id || `p_${pIdx + 1}`),
            strokes: Array.isArray(p.strokes)
              ? p.strokes
                  .filter((s: any) => s && Array.isArray(s.points) && s.points.length > 0)
                  .map((s: any, sIdx: number) => ({
                    id: String(s.id || `s_${pIdx + 1}_${sIdx + 1}`),
                    tool: s.tool === 'highlighter' ? 'highlighter' : 'pen',
                    color: typeof s.color === 'string' && s.color ? s.color : '#0f172a',
                    width: Number.isFinite(Number(s.width)) && Number(s.width) > 0 ? Math.min(48, Number(s.width)) : 4,
                    opacity: Number.isFinite(Number(s.opacity)) ? Math.max(0.05, Math.min(1, Number(s.opacity))) : s.tool === 'highlighter' ? 0.28 : 1,
                    points: s.points
                      .filter((pt: any) => Array.isArray(pt) && pt.length >= 2)
                      .map((pt: any): LHWPoint => [
                        Number(pt[0]) || 0,
                        Number(pt[1]) || 0,
                        Number.isFinite(Number(pt[2])) ? Math.max(0, Math.min(1, Number(pt[2]))) : 0.5,
                      ]),
                  }))
              : [],
          }))
      : [];
    const now = new Date().toISOString();
    const doc: LHWDocument = {
      format: 'logos-handwriting',
      version: 1,
      id: typeof obj.id === 'string' && obj.id ? obj.id : createLHWId('hw'),
      title: String(obj.title || fallbackTitle).replace(/\.lhw$/i, '').trim() || fallbackTitle,
      page: {
        preset: obj.page?.preset === 'custom' ? 'custom' : 'A4',
        width: Number.isFinite(width) && width >= 200 ? width : LHW_DEFAULT_WIDTH,
        height: Number.isFinite(height) && height >= 200 ? height : LHW_DEFAULT_HEIGHT,
        paper,
      },
      pages: pages.length > 0 ? pages : [{ id: createLHWId('p'), strokes: [] }],
      meta: {
        created_at: typeof obj.meta?.created_at === 'string' ? obj.meta.created_at : now,
        updated_at: typeof obj.meta?.updated_at === 'string' ? obj.meta.updated_at : now,
        stroke_count: 0,
      },
    };
    doc.meta.stroke_count = countLHWStrokes(doc);
    return doc;
  } catch {
    return createEmptyHandwritingDoc(fallbackTitle);
  }
}

export function serializeHandwritingDoc(doc: LHWDocument): string {
  const next: LHWDocument = {
    ...doc,
    format: 'logos-handwriting',
    version: 1,
    meta: {
      created_at: doc.meta?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
      stroke_count: countLHWStrokes(doc),
    },
  };
  return JSON.stringify(next);
}

export function strokePointsToSvgPath(points: LHWPoint[], width: number, isHighlighter = false): string {
  const raw = getStroke(points, {
    size: width,
    thinning: isHighlighter ? 0 : 0.42,
    smoothing: 0.55,
    streamline: 0.5,
    simulatePressure: true,
  });
  if (!raw.length) return '';
  const d = raw.reduce<Array<string | number>>(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...raw[0], 'Q'],
  );
  d.push('Z');
  return d.join(' ');
}

export function renderLHWPageToDataURL(
  page: LHWPage,
  width: number,
  height: number,
  paper: LHWPaper,
  opts?: { includePaperPattern?: boolean; scale?: number },
): string {
  const scale = opts?.scale ?? 2;
  const includePattern = opts?.includePaperPattern ?? true;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(scale, scale);

  if (includePattern && paper !== 'blank') {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = 1;
    const step = 32;
    if (paper === 'ruled') {
      ctx.beginPath();
      for (let y = 72; y < height - 40; y += step) {
        ctx.moveTo(32, y);
        ctx.lineTo(width - 32, y);
      }
      ctx.stroke();
    } else if (paper === 'grid') {
      ctx.beginPath();
      for (let x = 0; x <= width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 0; y <= height; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    } else if (paper === 'dot') {
      for (let x = step; x < width; x += step) {
        for (let y = step; y < height; y += step) {
          ctx.beginPath();
          ctx.arc(x, y, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  for (const s of page.strokes) {
    const d = strokePointsToSvgPath(s.points, s.width, s.tool === 'highlighter');
    if (!d) continue;
    ctx.save();
    ctx.globalAlpha = s.opacity;
    ctx.fillStyle = s.color;
    ctx.fill(new Path2D(d));
    ctx.restore();
  }

  ctx.restore();
  return canvas.toDataURL('image/png');
}
