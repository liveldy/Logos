import { DiagramThemePalette, formatMathSVG, getDiagramPalette, resolveEffectiveDiagramPalette } from './engineeringSvg';

export type DrawCmd =
  | 'pen'
  | 'line'
  | 'arrow'
  | 'polyline'
  | 'polygon'
  | 'rect'
  | 'ellipse'
  | 'circle'
  | 'triangle'
  | 'diamond'
  | 'star'
  | 'text';

export interface DrawItem {
  id: string;
  cmd: DrawCmd;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
  h: number;
  r: number;
  points: [number, number][];
  label: string;
  stroke: string;
  fill: string;
  sw: number;
  dashed: boolean;
  both: boolean;
  arrow: boolean;
  round: number;
  opacity: number;
  fs: number;
  bold: boolean;
  dir: 'up' | 'down' | 'left' | 'right';
  pts: number;
}

export interface DrawDocModel {
  title: string;
  caption: string;
  canvasW: number;
  canvasH: number;
  customBg: string;
  items: DrawItem[];
}

function splitDrawMeta(line: string): { core: string; label: string; flags: string[] } {
  let core = line;
  let flags: string[] = [];
  let label = '';
  const pipeIdx = core.indexOf('|');
  if (pipeIdx >= 0) {
    flags = core
      .slice(pipeIdx + 1)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    core = core.slice(0, pipeIdx).trim();
  }
  const colIdx = core.indexOf(':');
  if (colIdx >= 0) {
    label = core.slice(colIdx + 1).trim();
    core = core.slice(0, colIdx).trim();
  }
  return { core, label, flags };
}

function flagStr(flags: string[], key: string, fallback: string): string {
  const k = key.toLowerCase() + '=';
  for (const f of flags) {
    if (f.toLowerCase().startsWith(k)) return f.slice(k.length).trim();
  }
  return fallback;
}

function flagNum(flags: string[], key: string, fallback: number): number {
  const raw = flagStr(flags, key, '');
  if (!raw) return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}

function hasFlag(flags: string[], name: string): boolean {
  const low = name.toLowerCase();
  return flags.some((f) => f.toLowerCase() === low);
}

const escSvg = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const parseFirstPair = (s: string): { x: number; y: number; tail: string } | null => {
  const m = s.trim().match(/^\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)(.*)$/);
  if (!m) return null;
  return { x: Number(m[1]), y: Number(m[2]), tail: (m[3] || '').trim() };
};

const parseAllPairs = (s: string): [number, number][] => {
  const out: [number, number][] = [];
  const re = /\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    out.push([Number(m[1]), Number(m[2])]);
  }
  return out;
};

export function parseDraw(code: string, defaultStroke = '#111827'): DrawDocModel {
  let title = '';
  let caption = '';
  let customBg = '';
  let canvasW = 640;
  let canvasH = 400;
  const items: DrawItem[] = [];
  let seq = 1;

  for (const rawLine of code.replace(/\r/g, '').split('\n')) {
    const tr = rawLine.trim();
    if (!tr || tr.startsWith('//') || tr.startsWith('#')) continue;
    const low = tr.toLowerCase();
    if (low.startsWith('title:')) {
      title = tr.slice(6).trim();
      continue;
    }
    if (low.startsWith('caption:')) {
      caption = tr.slice(8).trim();
      continue;
    }
    if (low.startsWith('footer:')) {
      caption = tr.slice(7).trim();
      continue;
    }
    const { core, label, flags } = splitDrawMeta(tr);
    const cmdM = core.match(/^([a-zA-Z_]+)\s*(.*)$/);
    if (!cmdM) continue;
    let cmd = cmdM[1].toLowerCase();
    const rest = (cmdM[2] || '').trim();
    if (cmd === 'canvas' || cmd === 'size') {
      const flds = rest.split(/\s+/);
      if (flds.length >= 2) {
        const vw = Number(flds[0]);
        const vh = Number(flds[1]);
        if (Number.isFinite(vw) && vw >= 160) canvasW = vw;
        if (Number.isFinite(vh) && vh >= 120) canvasH = vh;
      }
      const bg = flagStr(flags, 'bg', '');
      if (bg) customBg = bg;
      continue;
    }

    let dashed = hasFlag(flags, 'dashed');
    let round = Math.max(0, flagNum(flags, 'round', 0));
    if (cmd === 'dashed_line') {
      cmd = 'line';
      dashed = true;
    }
    if (cmd === 'freehand') cmd = 'pen';
    if (cmd === 'round_rect') {
      cmd = 'rect';
      if (round === 0) round = 12;
    }

    const base: DrawItem = {
      id: `d_${seq++}`,
      cmd: cmd as DrawCmd,
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      w: 100,
      h: 70,
      r: 40,
      points: [],
      label,
      stroke: flagStr(flags, 'stroke', flagStr(flags, 'color', defaultStroke)),
      fill: flagStr(flags, 'fill', 'none'),
      sw: Math.max(0.5, flagNum(flags, 'sw', 2.2)),
      dashed,
      both: hasFlag(flags, 'both'),
      arrow: hasFlag(flags, 'arrow') || cmd === 'arrow',
      round,
      opacity: Math.min(1, Math.max(0.05, flagNum(flags, 'opacity', 1))),
      fs: Math.max(9, flagNum(flags, 'fs', 15)),
      bold: hasFlag(flags, 'bold'),
      dir: (flagStr(flags, 'dir', 'up') as DrawItem['dir']) || 'up',
      pts: Math.max(3, Math.round(flagNum(flags, 'pts', 5))),
    };

    if (cmd === 'pen' || cmd === 'polyline' || cmd === 'polygon') {
      base.points = parseAllPairs(rest);
      if (base.points.length > 0) {
        base.x1 = base.points[0][0];
        base.y1 = base.points[0][1];
        items.push(base);
      }
    } else if (cmd === 'line' || cmd === 'arrow') {
      const pairs = parseAllPairs(rest);
      if (pairs.length >= 2) {
        base.x1 = pairs[0][0];
        base.y1 = pairs[0][1];
        base.x2 = pairs[1][0];
        base.y2 = pairs[1][1];
        items.push(base);
      }
    } else if (cmd === 'rect' || cmd === 'triangle' || cmd === 'diamond') {
      const p = parseFirstPair(rest);
      if (p) {
        base.x1 = p.x;
        base.y1 = p.y;
        const dims = p.tail.split(/\s+/).map(Number);
        base.w = Number.isFinite(dims[0]) && dims[0] > 0 ? dims[0] : 100;
        base.h = Number.isFinite(dims[1]) && dims[1] > 0 ? dims[1] : 70;
        items.push(base);
      }
    } else if (cmd === 'ellipse' || cmd === 'circle' || cmd === 'star') {
      const p = parseFirstPair(rest);
      if (p) {
        base.x1 = p.x;
        base.y1 = p.y;
        const dims = p.tail.split(/\s+/).map(Number);
        if (cmd === 'ellipse') {
          base.w = Number.isFinite(dims[0]) && dims[0] > 0 ? dims[0] : 50;
          base.h = Number.isFinite(dims[1]) && dims[1] > 0 ? dims[1] : base.w;
        } else {
          base.r = Number.isFinite(dims[0]) && dims[0] > 0 ? dims[0] : 40;
        }
        items.push(base);
      }
    } else if (cmd === 'text') {
      const p = parseFirstPair(rest);
      if (p) {
        base.x1 = p.x;
        base.y1 = p.y;
        items.push(base);
      }
    }
  }

  return { title, caption, canvasW, canvasH, customBg, items };
}

export function serializeDraw(doc: DrawDocModel): string {
  const out: string[] = [];
  if (doc.title.trim()) out.push(`title: ${doc.title.trim()}`);
  if (doc.caption.trim()) out.push(`caption: ${doc.caption.trim()}`);
  const canvasFlags = doc.customBg.trim() ? ` | bg=${doc.customBg.trim()}` : '';
  out.push(`canvas ${Math.round(doc.canvasW)} ${Math.round(doc.canvasH)}${canvasFlags}`);

  const r1 = (v: number) => Math.round(v * 10) / 10;
  for (const it of doc.items) {
    const flags: string[] = [];
    if (it.cmd === 'text') {
      flags.push(`color=${it.stroke}`, `fs=${r1(it.fs)}`);
      if (it.bold) flags.push('bold');
      if (it.opacity < 0.99) flags.push(`opacity=${r1(it.opacity)}`);
      out.push(`text (${r1(it.x1)},${r1(it.y1)}) : ${it.label} | ${flags.join(',')}`);
      continue;
    }

    flags.push(`stroke=${it.stroke}`);
    if (it.cmd !== 'pen' && it.cmd !== 'line' && it.cmd !== 'arrow' && it.cmd !== 'polyline' && it.fill !== 'none') {
      flags.push(`fill=${it.fill}`);
    }
    flags.push(`sw=${r1(it.sw)}`);
    if (it.dashed) flags.push('dashed');
    if (it.cmd === 'rect' && it.round > 0) flags.push(`round=${r1(it.round)}`);
    if (it.both) flags.push('both');
    if (it.cmd === 'polyline' && it.arrow) flags.push('arrow');
    if (it.cmd === 'triangle' && it.dir !== 'up') flags.push(`dir=${it.dir}`);
    if (it.cmd === 'star' && it.pts !== 5) flags.push(`pts=${it.pts}`);
    if (it.opacity < 0.99) flags.push(`opacity=${r1(it.opacity)}`);
    const suffix = (it.label.trim() ? ` : ${it.label.trim()}` : '') + ` | ${flags.join(',')}`;

    if (it.cmd === 'pen' || it.cmd === 'polyline' || it.cmd === 'polygon') {
      const pts = it.points.map(([x, y]) => `(${r1(x)},${r1(y)})`).join(', ');
      out.push(`${it.cmd} ${pts}${suffix}`);
    } else if (it.cmd === 'line' || it.cmd === 'arrow') {
      out.push(`${it.cmd} (${r1(it.x1)},${r1(it.y1)}) -> (${r1(it.x2)},${r1(it.y2)})${suffix}`);
    } else if (it.cmd === 'rect' || it.cmd === 'triangle' || it.cmd === 'diamond') {
      out.push(`${it.cmd} (${r1(it.x1)},${r1(it.y1)}) ${r1(it.w)} ${r1(it.h)}${suffix}`);
    } else if (it.cmd === 'ellipse') {
      out.push(`ellipse (${r1(it.x1)},${r1(it.y1)}) ${r1(it.w)} ${r1(it.h)}${suffix}`);
    } else if (it.cmd === 'circle' || it.cmd === 'star') {
      out.push(`${it.cmd} (${r1(it.x1)},${r1(it.y1)}) ${r1(it.r)}${suffix}`);
    }
  }
  return out.join('\n');
}

export function smoothPenPathSVG(pts: [number, number][]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} L ${(pts[0][0] + 0.1).toFixed(1)} ${pts[0][1].toFixed(1)}`;
  const d: string[] = [`M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`];
  if (pts.length === 2) {
    d.push(`L ${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`);
    return d.join(' ');
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d.push(`Q ${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`);
  }
  const last = pts[pts.length - 1];
  d.push(`L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`);
  return d.join(' ');
}

function starPolygonPoints(cx: number, cy: number, outerR: number, n = 5): string {
  const innerR = outerR * 0.42;
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / n;
    const rad = i % 2 === 0 ? outerR : innerR;
    pts.push(`${(cx + rad * Math.cos(ang)).toFixed(1)},${(cy + rad * Math.sin(ang)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function drawArrowTipSVG(x: number, y: number, ux: number, uy: number, col: string, sw: number): string {
  const s = Math.max(9, 5.5 + sw * 1.7);
  const w = s * 0.45;
  const bx = x - ux * s;
  const by = y - uy * s;
  const px = -uy * w;
  const py = ux * w;
  return `<polygon points="${x.toFixed(1)},${y.toFixed(1)} ${(bx + px).toFixed(1)},${(by + py).toFixed(1)} ${(bx - px).toFixed(1)},${(by - py).toFixed(1)}" fill="${escSvg(col)}"/>`;
}

export function renderDrawItemSVG(it: DrawItem): string {
  const dashAttr = it.dashed ? ` stroke-dasharray="${(it.sw * 3).toFixed(1)},${(it.sw * 2).toFixed(1)}"` : '';
  const opAttr = it.opacity < 0.999 ? ` opacity="${it.opacity.toFixed(2)}"` : '';
  const sCol = escSvg(it.stroke);
  const fCol = escSvg(it.fill || 'none');

  switch (it.cmd) {
    case 'pen':
      return `<path d="${smoothPenPathSVG(it.points)}" fill="none" stroke="${sCol}" stroke-width="${it.sw}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}${opAttr}/>`;
    case 'polyline': {
      const pts = it.points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
      let tip = '';
      if (it.arrow && it.points.length >= 2) {
        const n = it.points.length;
        const dx = it.points[n - 1][0] - it.points[n - 2][0];
        const dy = it.points[n - 1][1] - it.points[n - 2][1];
        const d = Math.hypot(dx, dy);
        if (d > 1e-3) tip = drawArrowTipSVG(it.points[n - 1][0], it.points[n - 1][1], dx / d, dy / d, it.stroke, it.sw);
      }
      return `<polyline points="${pts}" fill="none" stroke="${sCol}" stroke-width="${it.sw}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}${opAttr}/>${tip}`;
    }
    case 'polygon': {
      const pts = it.points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
      return `<polygon points="${pts}" fill="${fCol}" stroke="${sCol}" stroke-width="${it.sw}" stroke-linejoin="round"${dashAttr}${opAttr}/>`;
    }
    case 'line':
    case 'arrow': {
      let out = `<line x1="${it.x1.toFixed(1)}" y1="${it.y1.toFixed(1)}" x2="${it.x2.toFixed(1)}" y2="${it.y2.toFixed(1)}" stroke="${sCol}" stroke-width="${it.sw}" stroke-linecap="round"${dashAttr}${opAttr}/>`;
      const dx = it.x2 - it.x1;
      const dy = it.y2 - it.y1;
      const d = Math.hypot(dx, dy);
      if (d > 1e-3 && (it.cmd === 'arrow' || it.arrow || it.both)) {
        const ux = dx / d, uy = dy / d;
        out += drawArrowTipSVG(it.x2, it.y2, ux, uy, it.stroke, it.sw);
        if (it.both) out += drawArrowTipSVG(it.x1, it.y1, -ux, -uy, it.stroke, it.sw);
      }
      if (it.label) {
        out += `<text x="${((it.x1 + it.x2) / 2).toFixed(1)}" y="${((it.y1 + it.y2) / 2 - 8).toFixed(1)}" text-anchor="middle" fill="${sCol}" font-size="13">${formatMathSVG(it.label)}</text>`;
      }
      return out;
    }
    case 'rect': {
      const rx = it.round > 0 ? ` rx="${it.round}"` : '';
      let out = `<rect x="${it.x1.toFixed(1)}" y="${it.y1.toFixed(1)}" width="${it.w.toFixed(1)}" height="${it.h.toFixed(1)}"${rx} fill="${fCol}" stroke="${sCol}" stroke-width="${it.sw}"${dashAttr}${opAttr}/>`;
      if (it.label) {
        out += `<text x="${(it.x1 + it.w / 2).toFixed(1)}" y="${(it.y1 + it.h / 2).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${sCol}" font-size="13.5">${formatMathSVG(it.label)}</text>`;
      }
      return out;
    }
    case 'ellipse': {
      let out = `<ellipse cx="${it.x1.toFixed(1)}" cy="${it.y1.toFixed(1)}" rx="${it.w.toFixed(1)}" ry="${it.h.toFixed(1)}" fill="${fCol}" stroke="${sCol}" stroke-width="${it.sw}"${dashAttr}${opAttr}/>`;
      if (it.label) {
        out += `<text x="${it.x1.toFixed(1)}" y="${it.y1.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${sCol}" font-size="13.5">${formatMathSVG(it.label)}</text>`;
      }
      return out;
    }
    case 'circle': {
      let out = `<circle cx="${it.x1.toFixed(1)}" cy="${it.y1.toFixed(1)}" r="${it.r.toFixed(1)}" fill="${fCol}" stroke="${sCol}" stroke-width="${it.sw}"${dashAttr}${opAttr}/>`;
      if (it.label) {
        out += `<text x="${it.x1.toFixed(1)}" y="${it.y1.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${sCol}" font-size="13.5">${formatMathSVG(it.label)}</text>`;
      }
      return out;
    }
    case 'triangle': {
      const p =
        it.dir === 'down'
          ? `${(it.x1 + it.w / 2).toFixed(1)},${(it.y1 + it.h).toFixed(1)} ${it.x1.toFixed(1)},${it.y1.toFixed(1)} ${(it.x1 + it.w).toFixed(1)},${it.y1.toFixed(1)}`
          : it.dir === 'right'
            ? `${(it.x1 + it.w).toFixed(1)},${(it.y1 + it.h / 2).toFixed(1)} ${it.x1.toFixed(1)},${it.y1.toFixed(1)} ${it.x1.toFixed(1)},${(it.y1 + it.h).toFixed(1)}`
            : it.dir === 'left'
              ? `${it.x1.toFixed(1)},${(it.y1 + it.h / 2).toFixed(1)} ${(it.x1 + it.w).toFixed(1)},${it.y1.toFixed(1)} ${(it.x1 + it.w).toFixed(1)},${(it.y1 + it.h).toFixed(1)}`
              : `${(it.x1 + it.w / 2).toFixed(1)},${it.y1.toFixed(1)} ${it.x1.toFixed(1)},${(it.y1 + it.h).toFixed(1)} ${(it.x1 + it.w).toFixed(1)},${(it.y1 + it.h).toFixed(1)}`;
      let out = `<polygon points="${p}" fill="${fCol}" stroke="${sCol}" stroke-width="${it.sw}" stroke-linejoin="round"${dashAttr}${opAttr}/>`;
      if (it.label) {
        out += `<text x="${(it.x1 + it.w / 2).toFixed(1)}" y="${(it.y1 + it.h * 0.6).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${sCol}" font-size="13">${formatMathSVG(it.label)}</text>`;
      }
      return out;
    }
    case 'diamond': {
      const cx = it.x1 + it.w / 2;
      const cy = it.y1 + it.h / 2;
      const p = `${cx.toFixed(1)},${it.y1.toFixed(1)} ${(it.x1 + it.w).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(it.y1 + it.h).toFixed(1)} ${it.x1.toFixed(1)},${cy.toFixed(1)}`;
      let out = `<polygon points="${p}" fill="${fCol}" stroke="${sCol}" stroke-width="${it.sw}" stroke-linejoin="round"${dashAttr}${opAttr}/>`;
      if (it.label) {
        out += `<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${sCol}" font-size="13">${formatMathSVG(it.label)}</text>`;
      }
      return out;
    }
    case 'star': {
      const p = starPolygonPoints(it.x1, it.y1, it.r, it.pts);
      let out = `<polygon points="${p}" fill="${fCol}" stroke="${sCol}" stroke-width="${it.sw}" stroke-linejoin="round"${dashAttr}${opAttr}/>`;
      if (it.label) {
        out += `<text x="${it.x1.toFixed(1)}" y="${it.y1.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${sCol}" font-size="12.5">${formatMathSVG(it.label)}</text>`;
      }
      return out;
    }
    case 'text':
      return `<text x="${it.x1.toFixed(1)}" y="${it.y1.toFixed(1)}" fill="${sCol}" font-size="${it.fs}" font-weight="${it.bold ? 'bold' : 'normal'}"${opAttr}>${formatMathSVG(it.label)}</text>`;
    default:
      return '';
  }
}

export function renderDrawSVG(code: string, theme: 'dark' | 'light'): string {
  let pal: DiagramThemePalette = getDiagramPalette(theme);
  let doc = parseDraw(code, pal.ink);
  if (doc.items.length === 0 && !code.toLowerCase().includes('canvas')) {
    throw new Error('未识别到自定义绘图指令');
  }
  const effectivePal = resolveEffectiveDiagramPalette(theme, doc.customBg);
  if (effectivePal.ink !== pal.ink) {
    pal = effectivePal;
    doc = parseDraw(code, pal.ink);
  }
  const bg = doc.customBg || pal.bg;
  const topPad = doc.title ? 28 : 0;
  const botPad = doc.caption ? 26 : 0;
  const totalH = doc.canvasH + topPad + botPad;
  const body = doc.items.map((it) => renderDrawItemSVG(it)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${doc.canvasW} ${totalH}" width="${doc.canvasW}" height="${totalH}" font-family="Noto Sans SC, sans-serif"><rect x="0" y="0" width="${doc.canvasW}" height="${totalH}" fill="${escSvg(bg)}" rx="8"/>${doc.title ? `<text x="${doc.canvasW / 2}" y="22" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${formatMathSVG(doc.title)}</text>` : ''}<g transform="translate(0, ${topPad})">${body}</g>${doc.caption ? `<text x="${doc.canvasW / 2}" y="${totalH - 9}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(doc.caption)}</text>` : ''}</svg>`;
}
