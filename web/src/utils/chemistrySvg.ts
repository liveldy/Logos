import {
  DiagramThemePalette,
  arrowHead,
  escSvg,
  formatMathSVG,
  getDiagramPalette,
  parsePair,
} from './engineeringSvg';

export type ChemItemKind =
  | 'beaker'
  | 'flask'
  | 'round_flask'
  | 'grad_cyl'
  | 'test_tube'
  | 'burette'
  | 'funnel'
  | 'gas_jar'
  | 'water_bath'
  | 'petri'
  | 'crucible'
  | 'condenser'
  | 'burner'
  | 'tripod'
  | 'stand'
  | 'clamp'
  | 'thermometer'
  | 'balance'
  | 'tube'
  | 'valve'
  | 'gas_arrow'
  | 'bubble'
  | 'drop'
  | 'chem_eq';

export interface ChemItem {
  id: string;
  lineIndex: number;
  kind: ChemItemKind;
  x1: number;
  y1: number;
  x2?: number;
  y2?: number;
  w?: number;
  h?: number;
  points?: [number, number][];
  label: string;
  flags: string[];
}

export interface ChemDocModel {
  title: string;
  caption: string;
  items: ChemItem[];
}

export const CHEM_COLOR_SWATCHES: Array<{ key: string; label: string; fill: string; stroke: string }> = [
  { key: 'blue', label: '硫酸铜/蓝', fill: 'rgba(56, 189, 248, 0.45)', stroke: '#0284c7' },
  { key: 'clear', label: '无色溶液', fill: 'rgba(186, 230, 253, 0.28)', stroke: '#60a5fa' },
  { key: 'purple', label: '高锰酸钾', fill: 'rgba(168, 85, 247, 0.48)', stroke: '#9333ea' },
  { key: 'pink', label: '酚酞变红', fill: 'rgba(244, 114, 182, 0.45)', stroke: '#db2777' },
  { key: 'amber', label: '溴水/橙黄', fill: 'rgba(245, 158, 11, 0.46)', stroke: '#d97706' },
  { key: 'green', label: '亚铁/绿', fill: 'rgba(52, 211, 153, 0.44)', stroke: '#059669' },
  { key: 'red', label: '石蕊变红', fill: 'rgba(248, 113, 113, 0.46)', stroke: '#dc2626' },
  { key: 'yellow', label: '氯水/浅黄', fill: 'rgba(250, 204, 21, 0.42)', stroke: '#ca8a04' },
];

const CHEM_KINDS = new Set<string>([
  'beaker',
  'flask',
  'round_flask',
  'grad_cyl',
  'test_tube',
  'burette',
  'funnel',
  'gas_jar',
  'water_bath',
  'petri',
  'crucible',
  'condenser',
  'burner',
  'tripod',
  'stand',
  'clamp',
  'thermometer',
  'balance',
  'tube',
  'valve',
  'gas_arrow',
  'bubble',
  'drop',
  'chem_eq',
]);

export function resolveChemLiquidColor(flags: string[], defaultStroke: string): { fill: string; stroke: string } {
  for (const f of flags) {
    const low = f.trim().toLowerCase();
    if (low.startsWith('color=')) {
      const val = f.trim().slice(6).trim();
      const found = CHEM_COLOR_SWATCHES.find((s) => s.key === val.toLowerCase());
      if (found) return { fill: found.fill, stroke: found.stroke };
      if (/^#[0-9a-f]{3,8}$/i.test(val) || val.startsWith('rgb')) {
        return { fill: val, stroke: defaultStroke };
      }
    }
  }
  return { fill: 'rgba(56, 189, 248, 0.34)', stroke: '#0284c7' };
}

export function getChemNumericFlag(flags: string[], prefix: string, fallback: number): number {
  const key = `${prefix.toLowerCase()}=`;
  for (const f of flags) {
    const low = f.trim().toLowerCase();
    if (low.startsWith(key)) {
      const n = Number.parseFloat(low.slice(key.length));
      if (Number.isFinite(n)) return n;
    }
  }
  return fallback;
}

export function hasChemFlag(flags: string[], name: string): boolean {
  const low = name.toLowerCase();
  return flags.some((f) => {
    const t = f.trim().toLowerCase();
    return t === low || t.startsWith(`${low}=`);
  });
}

/**
 * Formats chemical formulas & equations into clean SVG `<tspan>` fragments.
 * Supports explicit `_2`, `^{2+}`, `\Delta`, `\uparrow`, `\downarrow`, `\rightleftharpoons`,
 * `->`, `<=>`, and implicit subscripts such as `H2O`, `KMnO4`, `Ca(OH)2`.
 */
export function formatChemSVG(raw: string): string {
  const s0 = raw.trim();
  if (!s0) return '';
  // Route explicit Markdown (**bold**, `code`) or general LaTeX fractions/macros without chemical arrows through formatMathSVG
  if (/(\*\*|`[^`\n]+`|\\frac|\\sqrt)/.test(s0) && !/(\\ce\{|\\xrightarrow|\\xlongequal|\\rightleftharpoons|<=>|->)/.test(s0)) {
    return formatMathSVG(s0);
  }
  let s = s0
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\\\((.+?)\\\)/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '$1')
    .replace(/\\ce\{([^{}]+)\}/g, '$1')
    .replace(/\\xlongequal\{\\Delta\}|==\s*\[?(?:\\Delta|Δ|加热)\]?\s*==/g, ' =^(Δ) ')
    .replace(/\\xrightarrow\{([^{}]+)\}/g, ' →^($1) ')
    .replace(/\\uparrow/g, '↑')
    .replace(/\\downarrow/g, '↓')
    .replace(/\\rightleftharpoons|<=>/g, '⇌')
    .replace(/\\rightarrow|\\to|->/g, '→')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\(?:text|mathrm)\{([^{}]+)\}/g, '$1')
    .replace(/\\[,;: ]/g, ' ');

  // If explicit _ or ^ already present in standard math style without chemical tokens,
  // auto-subscript remaining implicit molecular digits (letter or ')' followed by digits) first.
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === ' ') {
      out.push(' ');
      i++;
      continue;
    }
    if ((ch === '=' || ch === '→') && s.slice(i + 1, i + 3) === '^(') {
      const end = s.indexOf(')', i + 3);
      if (end > i + 3) {
        const cond = escSvg(s.slice(i + 3, end));
        out.push(
          `<tspan baseline-shift="super" font-size="0.65em">${cond}</tspan>${ch === '=' ? '══' : '⟶'}`
        );
        i = end + 1;
        continue;
      }
    }
    if (ch === '^' && s[i + 1] === '{') {
      const end = s.indexOf('}', i + 2);
      if (end > i + 2) {
        out.push(`<tspan baseline-shift="super" font-size="0.7em">${escSvg(s.slice(i + 2, end))}</tspan>`);
        i = end + 1;
        continue;
      }
    }
    if (ch === '_' && s[i + 1] === '{') {
      const end = s.indexOf('}', i + 2);
      if (end > i + 2) {
        out.push(`<tspan baseline-shift="sub" font-size="0.72em">${escSvg(s.slice(i + 2, end))}</tspan>`);
        i = end + 1;
        continue;
      }
    }
    if (ch === '^' && i + 1 < s.length) {
      let end = i + 1;
      while (end < s.length && /[0-9A-Za-z+\-]/.test(s[end])) end++;
      out.push(`<tspan baseline-shift="super" font-size="0.7em">${escSvg(s.slice(i + 1, end))}</tspan>`);
      i = end;
      continue;
    }
    if (ch === '_' && i + 1 < s.length) {
      let end = i + 1;
      while (end < s.length && /[0-9A-Za-z+\-]/.test(s[end])) end++;
      out.push(`<tspan baseline-shift="sub" font-size="0.72em">${escSvg(s.slice(i + 1, end))}</tspan>`);
      i = end;
      continue;
    }
    // Implicit chemical formula subscript: digits right after element letter or ')'
    if (/[0-9]/.test(ch) && i > 0 && /[A-Za-z)]/.test(s[i - 1])) {
      let end = i;
      while (end < s.length && /[0-9]/.test(s[end])) end++;
      out.push(`<tspan baseline-shift="sub" font-size="0.72em">${s.slice(i, end)}</tspan>`);
      i = end;
      continue;
    }
    out.push(escSvg(ch));
    i++;
  }
  return out.join('');
}

const DEFAULT_SIZE: Record<string, [number, number]> = {
  beaker: [64, 78],
  flask: [68, 86],
  round_flask: [66, 86],
  grad_cyl: [34, 108],
  test_tube: [24, 92],
  burette: [26, 134],
  funnel: [58, 84],
  gas_jar: [56, 88],
  water_bath: [160, 74],
  petri: [74, 22],
  crucible: [46, 36],
  burner: [52, 62],
  tripod: [84, 68],
  stand: [92, 210],
  thermometer: [20, 104],
  balance: [110, 62],
  valve: [24, 24],
  bubble: [26, 36],
  drop: [14, 22],
  chem_eq: [160, 28],
};

export function parseChemistry(code: string): ChemDocModel {
  let title = '';
  let caption = '';
  const items: ChemItem[] = [];
  const rawLines = code.replace(/\r/g, '').split('\n');

  rawLines.forEach((rawLine, lineIndex) => {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) return;
    if (trimmed.toLowerCase().startsWith('title:')) {
      title = trimmed.slice(6).trim();
      return;
    }
    if (trimmed.toLowerCase().startsWith('caption:')) {
      caption = trimmed.slice(8).trim();
      return;
    }

    let body = trimmed;
    let flags: string[] = [];
    const pipeIdx = body.indexOf('|');
    if (pipeIdx >= 0) {
      flags = body
        .slice(pipeIdx + 1)
        .split(/[|,;]+/)
        .map((f) => f.trim())
        .filter(Boolean);
      body = body.slice(0, pipeIdx).trim();
    }

    let label = '';
    const colonIdx = body.indexOf(':');
    if (colonIdx >= 0) {
      label = body.slice(colonIdx + 1).trim();
      body = body.slice(0, colonIdx).trim();
    }

    const headMatch = body.match(/^([a-z_]+)\s+(.+)$/i);
    if (!headMatch) return;
    const rawKind = headMatch[1].toLowerCase();
    const kind = (rawKind === 'label' ? 'chem_eq' : rawKind) as ChemItemKind;
    if (!CHEM_KINDS.has(kind)) return;
    const rest = headMatch[2].trim();

    if (kind === 'tube') {
      const pairs = [...rest.matchAll(/\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)/g)];
      const pts: [number, number][] = pairs.map((m) => [Number(m[1]), Number(m[2])]);
      if (pts.length >= 2) {
        items.push({
          id: `ch_${items.length + 1}`,
          lineIndex,
          kind,
          x1: pts[0][0],
          y1: pts[0][1],
          x2: pts[pts.length - 1][0],
          y2: pts[pts.length - 1][1],
          points: pts,
          label,
          flags,
        });
      }
      return;
    }

    if (rest.includes('->')) {
      const [lhs, rhs] = rest.split('->').map((s) => s.trim());
      const p1 = parsePair(lhs);
      const p2 = parsePair(rhs);
      if (p1 && p2) {
        items.push({
          id: `ch_${items.length + 1}`,
          lineIndex,
          kind,
          x1: p1[0],
          y1: p1[1],
          x2: p2[0],
          y2: p2[1],
          label,
          flags,
        });
      }
      return;
    }

    const pairMatch = rest.match(/^\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)(.*)$/);
    if (!pairMatch) return;
    const x1 = Number(pairMatch[1]);
    const y1 = Number(pairMatch[2]);
    const tailNums = pairMatch[3]
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    const def = DEFAULT_SIZE[kind] ?? [54, 70];
    const w = tailNums[0] ?? def[0];
    const h = tailNums[1] ?? (tailNums.length === 1 && kind === 'bubble' ? def[1] : tailNums[1] ?? def[1]);
    items.push({
      id: `ch_${items.length + 1}`,
      lineIndex,
      kind,
      x1,
      y1,
      w,
      h,
      label,
      flags,
    });
  });

  return { title, caption, items };
}

function drawRoundedPolyTube(pts: [number, number][], stroke: string, dashed: boolean, glassTint: string): string {
  if (pts.length < 2) return '';
  const radius = 8;
  let d = `M ${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [cx, cy] = pts[i];
    const [nx, ny] = pts[i + 1];
    const d1 = Math.hypot(cx - px, cy - py);
    const d2 = Math.hypot(nx - cx, ny - cy);
    if (d1 < 2 || d2 < 2) {
      d += ` L ${cx.toFixed(1)},${cy.toFixed(1)}`;
      continue;
    }
    const r = Math.min(radius, d1 * 0.42, d2 * 0.42);
    const sx = cx - ((cx - px) / d1) * r;
    const sy = cy - ((cy - py) / d1) * r;
    const ex = cx + ((nx - cx) / d2) * r;
    const ey = cy + ((ny - cy) / d2) * r;
    d += ` L ${sx.toFixed(1)},${sy.toFixed(1)} Q ${cx.toFixed(1)},${cy.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0].toFixed(1)},${last[1].toFixed(1)}`;
  const dashAttr = dashed ? ' stroke-dasharray="5,4"' : '';
  return (
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/>` +
    `<path d="${d}" fill="none" stroke="${glassTint}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/>`
  );
}

function drawSolidGranules(cx: number, yBot: number, span: number, ink: string): string {
  let out = '';
  const n = Math.max(4, Math.floor(span / 8));
  for (let i = 0; i < n; i++) {
    const ox = cx - span * 0.36 + (span * 0.72 * i) / Math.max(1, n - 1);
    const oy = yBot - 3.5 - ((i % 2) * 3.2);
    out += `<circle cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="2.1" fill="${ink}" opacity="0.65"/>`;
  }
  return out;
}

function drawLiquidBubbles(cx: number, yTop: number, yBot: number, span: number, stroke: string): string {
  let out = '';
  const h = Math.max(10, yBot - yTop);
  for (let i = 0; i < 4; i++) {
    const bx = cx + ((i % 2 === 0 ? -1 : 1) * span * 0.16 * (i + 1)) / 4;
    const by = yBot - h * (0.22 + i * 0.19);
    out += `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${(1.8 + (i % 2) * 0.8).toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="1"/>`;
  }
  return out;
}

let chemRenderSeq = 0;

export function drawChemistryItem(item: ChemItem, pal: DiagramThemePalette): string {
  const { kind, x1, y1, flags, label } = item;
  const x2 = item.x2 ?? x1 + 60;
  const y2 = item.y2 ?? y1;
  const def = DEFAULT_SIZE[kind] ?? [54, 70];
  const w = item.w ?? def[0];
  const h = item.h ?? def[1];
  const dark = pal.bg === '#0b1e29';
  const glassFill = dark ? 'rgba(56, 189, 248, 0.09)' : 'rgba(224, 242, 254, 0.36)';
  const liqSpec = resolveChemLiquidColor(flags, pal.ink);
  const liqPct = Math.max(0, Math.min(92, getChemNumericFlag(flags, 'liquid', 0)));
  const tiltDeg = Math.max(-80, Math.min(80, getChemNumericFlag(flags, 'tilt', 0)));
  const boil = hasChemFlag(flags, 'boil');
  const solid = hasChemFlag(flags, 'solid');
  const stir = hasChemFlag(flags, 'stir');
  const stopper = hasChemFlag(flags, 'stopper');
  const lid = hasChemFlag(flags, 'lid');
  const invert = hasChemFlag(flags, 'invert');
  const stroke = pal.ink;

  const lblFormatted = label ? formatChemSVG(label) : '';

  const wrapTransform = (inner: string, cx = x1, cy = y1): string => {
    const ops: string[] = [];
    if (invert) ops.push(`rotate(180 ${cx.toFixed(1)} ${cy.toFixed(1)})`);
    else if (tiltDeg !== 0) ops.push(`rotate(${tiltDeg.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})`);
    return ops.length ? `<g transform="${ops.join(' ')}">${inner}</g>` : inner;
  };

  let out = '';

  switch (kind) {
    case 'beaker': {
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      const spoutX = rx + 6;
      const pathD = `M ${(lx - 4).toFixed(1)},${ty.toFixed(1)} L ${lx.toFixed(1)},${(ty + 6).toFixed(1)} L ${lx.toFixed(1)},${(by - 6).toFixed(1)} Q ${lx.toFixed(1)},${by.toFixed(1)} ${(lx + 6).toFixed(1)},${by.toFixed(1)} L ${(rx - 6).toFixed(1)},${by.toFixed(1)} Q ${rx.toFixed(1)},${by.toFixed(1)} ${rx.toFixed(1)},${(by - 6).toFixed(1)} L ${rx.toFixed(1)},${(ty + 5).toFixed(1)} L ${spoutX.toFixed(1)},${ty.toFixed(1)}`;
      let inner = `<path d="${pathD}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (liqPct > 0) {
        const lh = ((h - 10) * liqPct) / 100;
        const ly = by - lh;
        inner += `<path d="M ${(lx + 1.5).toFixed(1)},${ly.toFixed(1)} L ${(rx - 1.5).toFixed(1)},${ly.toFixed(1)} L ${(rx - 1.5).toFixed(1)},${(by - 6).toFixed(1)} Q ${(rx - 1.5).toFixed(1)},${(by - 1.5).toFixed(1)} ${(rx - 6).toFixed(1)},${(by - 1.5).toFixed(1)} L ${(lx + 6).toFixed(1)},${(by - 1.5).toFixed(1)} Q ${(lx + 1.5).toFixed(1)},${(by - 1.5).toFixed(1)} ${(lx + 1.5).toFixed(1)},${(by - 6).toFixed(1)} Z" fill="${liqSpec.fill}" stroke="none"/>`;
        inner += `<line x1="${(lx + 1.5).toFixed(1)}" y1="${ly.toFixed(1)}" x2="${(rx - 1.5).toFixed(1)}" y2="${ly.toFixed(1)}" stroke="${liqSpec.stroke}" stroke-width="1.4"/>`;
        if (boil) inner += drawLiquidBubbles(x1, ly, by - 4, w, stroke);
      }
      if (solid) inner += drawSolidGranules(x1, by - 2, w - 8, stroke);
      if (stir) {
        inner += `<line x1="${(x1 + w * 0.22).toFixed(1)}" y1="${(ty - 14).toFixed(1)}" x2="${(x1 - w * 0.16).toFixed(1)}" y2="${(by - 5).toFixed(1)}" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round"/>`;
      }
      // Graduation ticks on right side
      for (let t = 1; t <= 4; t++) {
        const gy = by - (h * 0.72 * t) / 4;
        const tw = t % 2 === 0 ? 8 : 5;
        inner += `<line x1="${(lx + 3).toFixed(1)}" y1="${gy.toFixed(1)}" x2="${(lx + 3 + tw).toFixed(1)}" y2="${gy.toFixed(1)}" stroke="${pal.muted}" stroke-width="1"/>`;
      }
      out += wrapTransform(inner);
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 16).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="13">${lblFormatted}</text>`;
      }
      break;
    }

    case 'flask': {
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      const nw = w * 0.34;
      const nLx = x1 - nw / 2;
      const nRx = x1 + nw / 2;
      const neckY = ty + h * 0.28;
      const bodyD = `M ${(nLx - 3).toFixed(1)},${ty.toFixed(1)} L ${nLx.toFixed(1)},${(ty + 4).toFixed(1)} L ${nLx.toFixed(1)},${neckY.toFixed(1)} L ${(lx + 2).toFixed(1)},${(by - 7).toFixed(1)} Q ${lx.toFixed(1)},${by.toFixed(1)} ${(lx + 8).toFixed(1)},${by.toFixed(1)} L ${(rx - 8).toFixed(1)},${by.toFixed(1)} Q ${rx.toFixed(1)},${by.toFixed(1)} ${(rx - 2).toFixed(1)},${(by - 7).toFixed(1)} L ${nRx.toFixed(1)},${neckY.toFixed(1)} L ${nRx.toFixed(1)},${(ty + 4).toFixed(1)} L ${(nRx + 3).toFixed(1)},${ty.toFixed(1)}`;
      let inner = `<path d="${bodyD}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (liqPct > 0) {
        const usableH = by - neckY;
        const lh = Math.min(usableH - 4, ((h - 14) * liqPct) / 100);
        const ly = by - lh;
        const frac = Math.min(1, lh / Math.max(1, usableH));
        const halfSpan = nw / 2 + ((w - nw) / 2) * (1 - frac) - 2;
        inner += `<path d="M ${(x1 - halfSpan).toFixed(1)},${ly.toFixed(1)} L ${(x1 + halfSpan).toFixed(1)},${ly.toFixed(1)} L ${(rx - 3).toFixed(1)},${(by - 6).toFixed(1)} Q ${(rx - 1).toFixed(1)},${(by - 1.5).toFixed(1)} ${(rx - 8).toFixed(1)},${(by - 1.5).toFixed(1)} L ${(lx + 8).toFixed(1)},${(by - 1.5).toFixed(1)} Q ${(lx + 1).toFixed(1)},${(by - 1.5).toFixed(1)} ${(lx + 3).toFixed(1)},${(by - 6).toFixed(1)} Z" fill="${liqSpec.fill}"/>`;
        inner += `<line x1="${(x1 - halfSpan).toFixed(1)}" y1="${ly.toFixed(1)}" x2="${(x1 + halfSpan).toFixed(1)}" y2="${ly.toFixed(1)}" stroke="${liqSpec.stroke}" stroke-width="1.4"/>`;
        if (boil) inner += drawLiquidBubbles(x1, ly, by - 4, halfSpan * 1.6, stroke);
      }
      if (solid) inner += drawSolidGranules(x1, by - 2, w * 0.72, stroke);
      if (stopper) {
        inner += `<polygon points="${(nLx + 1).toFixed(1)},${(ty - 6).toFixed(1)} ${(nRx - 1).toFixed(1)},${(ty - 6).toFixed(1)} ${(nRx - 2).toFixed(1)},${(ty + 6).toFixed(1)} ${(nLx + 2).toFixed(1)},${(ty + 6).toFixed(1)}" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.4"/>`;
      }
      out += wrapTransform(inner);
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 16).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="13">${lblFormatted}</text>`;
      }
      break;
    }

    case 'round_flask': {
      const r = Math.min(w, h * 0.65) * 0.48;
      const cy = y1 + h / 2 - r;
      const ty = y1 - h / 2;
      const nw = Math.max(14, r * 0.44);
      const nLx = x1 - nw / 2;
      const nRx = x1 + nw / 2;
      const neckJoinY = cy - Math.sqrt(Math.max(0, r * r - (nw / 2) * (nw / 2)));
      let inner = '';
      if (liqPct > 0) {
        const clipId = `chem_rf_${++chemRenderSeq}_${item.id}`;
        const ly = cy + r - (2 * r * Math.min(92, liqPct)) / 100;
        inner += `<defs><clipPath id="${clipId}"><circle cx="${x1.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r - 1.5).toFixed(1)}"/></clipPath></defs>`;
        inner += `<rect x="${(x1 - r).toFixed(1)}" y="${ly.toFixed(1)}" width="${(2 * r).toFixed(1)}" height="${(2 * r).toFixed(1)}" fill="${liqSpec.fill}" clip-path="url(#${clipId})"/>`;
        if (Math.abs(ly - cy) < r - 1) {
          const halfC = Math.sqrt(Math.max(0, r * r - (ly - cy) * (ly - cy))) - 1.5;
          inner += `<line x1="${(x1 - halfC).toFixed(1)}" y1="${ly.toFixed(1)}" x2="${(x1 + halfC).toFixed(1)}" y2="${ly.toFixed(1)}" stroke="${liqSpec.stroke}" stroke-width="1.3"/>`;
        }
        if (boil) inner += drawLiquidBubbles(x1, Math.max(ly, cy - r * 0.6), cy + r - 3, r * 1.4, stroke);
      }
      if (solid) inner += drawSolidGranules(x1, cy + r - 3, r * 1.1, stroke);
      inner += `<path d="M ${(nLx - 3).toFixed(1)},${ty.toFixed(1)} L ${nLx.toFixed(1)},${(ty + 4).toFixed(1)} L ${nLx.toFixed(1)},${neckJoinY.toFixed(1)} A ${r.toFixed(1)},${r.toFixed(1)} 0 1,0 ${nRx.toFixed(1)},${neckJoinY.toFixed(1)} L ${nRx.toFixed(1)},${(ty + 4).toFixed(1)} L ${(nRx + 3).toFixed(1)},${ty.toFixed(1)}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (hasChemFlag(flags, 'sidearm')) {
        const sy = ty + (neckJoinY - ty) * 0.45;
        inner += `<line x1="${nRx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${(nRx + 24).toFixed(1)}" y2="${(sy + 9).toFixed(1)}" stroke="${stroke}" stroke-width="3.6" stroke-linecap="round"/>`;
        inner += `<line x1="${nRx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${(nRx + 24).toFixed(1)}" y2="${(sy + 9).toFixed(1)}" stroke="${pal.bg}" stroke-width="1.4" stroke-linecap="round"/>`;
      }
      if (stopper) {
        inner += `<polygon points="${(nLx + 1).toFixed(1)},${(ty - 6).toFixed(1)} ${(nRx - 1).toFixed(1)},${(ty - 6).toFixed(1)} ${(nRx - 2).toFixed(1)},${(ty + 6).toFixed(1)} ${(nLx + 2).toFixed(1)},${(ty + 6).toFixed(1)}" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.4"/>`;
      }
      out += wrapTransform(inner);
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(cy + r + 16).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="13">${lblFormatted}</text>`;
      }
      break;
    }

    case 'grad_cyl': {
      const lx = x1 - w * 0.34;
      const rx = x1 + w * 0.34;
      const ty = y1 - h / 2;
      const by = y1 + h / 2 - 6;
      let inner = `<rect x="${lx.toFixed(1)}" y="${ty.toFixed(1)}" width="${(rx - lx).toFixed(1)}" height="${(by - ty).toFixed(1)}" fill="${glassFill}" stroke="none"/>`;
      if (liqPct > 0) {
        const lh = ((by - ty - 6) * liqPct) / 100;
        const ly = by - lh;
        inner += `<path d="M ${(lx + 1).toFixed(1)},${(ly - 2).toFixed(1)} Q ${x1.toFixed(1)},${(ly + 3).toFixed(1)} ${(rx - 1).toFixed(1)},${(ly - 2).toFixed(1)} L ${(rx - 1).toFixed(1)},${by.toFixed(1)} L ${(lx + 1).toFixed(1)},${by.toFixed(1)} Z" fill="${liqSpec.fill}"/>`;
        inner += `<path d="M ${(lx + 1).toFixed(1)},${(ly - 2).toFixed(1)} Q ${x1.toFixed(1)},${(ly + 3).toFixed(1)} ${(rx - 1).toFixed(1)},${(ly - 2).toFixed(1)}" fill="none" stroke="${liqSpec.stroke}" stroke-width="1.3"/>`;
      }
      inner += `<path d="M ${(lx - 4).toFixed(1)},${ty.toFixed(1)} L ${lx.toFixed(1)},${(ty + 5).toFixed(1)} L ${lx.toFixed(1)},${by.toFixed(1)} L ${rx.toFixed(1)},${by.toFixed(1)} L ${rx.toFixed(1)},${(ty + 4).toFixed(1)} L ${(rx + 4).toFixed(1)},${ty.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>`;
      // Hexagonal base pedestal
      inner += `<polygon points="${(x1 - w * 0.56).toFixed(1)},${(by + 6).toFixed(1)} ${(x1 + w * 0.56).toFixed(1)},${(by + 6).toFixed(1)} ${(rx + 2).toFixed(1)},${by.toFixed(1)} ${(lx - 2).toFixed(1)},${by.toFixed(1)}" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.7"/>`;
      // Calibrated scale ticks
      for (let i = 1; i <= 9; i++) {
        const gy = by - ((by - ty - 10) * i) / 10;
        const tw = i % 5 === 0 ? w * 0.34 : w * 0.2;
        inner += `<line x1="${rx.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${(rx - tw).toFixed(1)}" y2="${gy.toFixed(1)}" stroke="${pal.muted}" stroke-width="${i % 5 === 0 ? 1.3 : 0.9}"/>`;
      }
      out += wrapTransform(inner);
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 20).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="13">${lblFormatted}</text>`;
      }
      break;
    }

    case 'test_tube': {
      const tw = Math.min(w, 34);
      const r = tw / 2;
      const lx = x1 - r;
      const rx = x1 + r;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      const curveStart = by - r;
      const pathD = `M ${(lx - 3).toFixed(1)},${ty.toFixed(1)} L ${lx.toFixed(1)},${(ty + 4).toFixed(1)} L ${lx.toFixed(1)},${curveStart.toFixed(1)} A ${r.toFixed(1)},${r.toFixed(1)} 0 0,0 ${rx.toFixed(1)},${curveStart.toFixed(1)} L ${rx.toFixed(1)},${(ty + 4).toFixed(1)} L ${(rx + 3).toFixed(1)},${ty.toFixed(1)}`;
      let inner = '';
      if (liqPct > 0) {
        const lh = ((h - 8) * liqPct) / 100;
        const ly = by - lh;
        inner += `<path d="M ${(lx + 1.5).toFixed(1)},${ly.toFixed(1)} L ${(rx - 1.5).toFixed(1)},${ly.toFixed(1)} L ${(rx - 1.5).toFixed(1)},${curveStart.toFixed(1)} A ${(r - 1.5).toFixed(1)},${(r - 1.5).toFixed(1)} 0 0,1 ${(lx + 1.5).toFixed(1)},${curveStart.toFixed(1)} Z" fill="${liqSpec.fill}"/>`;
        inner += `<line x1="${(lx + 1.5).toFixed(1)}" y1="${ly.toFixed(1)}" x2="${(rx - 1.5).toFixed(1)}" y2="${ly.toFixed(1)}" stroke="${liqSpec.stroke}" stroke-width="1.3"/>`;
        if (boil) inner += drawLiquidBubbles(x1, ly, by - 4, tw, stroke);
      }
      if (solid) inner += drawSolidGranules(x1, by - 3, tw - 4, stroke);
      inner += `<path d="${pathD}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>`;
      if (stopper) {
        inner += `<polygon points="${(lx + 1).toFixed(1)},${(ty - 6).toFixed(1)} ${(rx - 1).toFixed(1)},${(ty - 6).toFixed(1)} ${(rx - 2).toFixed(1)},${(ty + 6).toFixed(1)} ${(lx + 2).toFixed(1)},${(ty + 6).toFixed(1)}" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.4"/>`;
      }
      out += wrapTransform(inner);
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 16).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="13">${lblFormatted}</text>`;
      }
      break;
    }

    case 'burette': {
      const bw = Math.min(w, 18);
      const lx = x1 - bw / 2;
      const rx = x1 + bw / 2;
      const ty = y1 - h / 2;
      const cockY = y1 + h / 2 - 26;
      const tipY = y1 + h / 2;
      let inner = '';
      if (liqPct > 0) {
        const lh = ((cockY - ty - 8) * liqPct) / 100;
        const ly = cockY - lh;
        inner += `<rect x="${(lx + 1).toFixed(1)}" y="${ly.toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${lh.toFixed(1)}" fill="${liqSpec.fill}"/>`;
        inner += `<path d="M ${(lx + 1).toFixed(1)},${(ly - 1.5).toFixed(1)} Q ${x1.toFixed(1)},${(ly + 2).toFixed(1)} ${(rx - 1).toFixed(1)},${(ly - 1.5).toFixed(1)}" fill="none" stroke="${liqSpec.stroke}" stroke-width="1.2"/>`;
      }
      inner += `<path d="M ${(lx - 3).toFixed(1)},${ty.toFixed(1)} L ${lx.toFixed(1)},${(ty + 4).toFixed(1)} L ${lx.toFixed(1)},${cockY.toFixed(1)} L ${(x1 - 2.5).toFixed(1)},${(cockY + 8).toFixed(1)} L ${(x1 - 1.2).toFixed(1)},${tipY.toFixed(1)} L ${(x1 + 1.2).toFixed(1)},${tipY.toFixed(1)} L ${(x1 + 2.5).toFixed(1)},${(cockY + 8).toFixed(1)} L ${rx.toFixed(1)},${cockY.toFixed(1)} L ${rx.toFixed(1)},${(ty + 4).toFixed(1)} L ${(rx + 3).toFixed(1)},${ty.toFixed(1)}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>`;
      // Stopcock handle
      inner += `<rect x="${(x1 - 9).toFixed(1)}" y="${(cockY + 2).toFixed(1)}" width="18" height="5" rx="2" fill="${pal.accent}" stroke="${stroke}" stroke-width="1.2"/>`;
      // Graduations
      for (let i = 1; i <= 10; i++) {
        const gy = ty + 10 + ((cockY - ty - 16) * i) / 10;
        inner += `<line x1="${rx.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${(rx - (i % 5 === 0 ? 7 : 4)).toFixed(1)}" y2="${gy.toFixed(1)}" stroke="${pal.muted}" stroke-width="0.9"/>`;
      }
      if (hasChemFlag(flags, 'drop')) {
        inner += `<path d="M ${x1.toFixed(1)},${(tipY + 6).toFixed(1)} Q ${(x1 + 4).toFixed(1)},${(tipY + 12).toFixed(1)} ${x1.toFixed(1)},${(tipY + 15).toFixed(1)} Q ${(x1 - 4).toFixed(1)},${(tipY + 12).toFixed(1)} ${x1.toFixed(1)},${(tipY + 6).toFixed(1)} Z" fill="${liqSpec.stroke}"/>`;
      }
      out += wrapTransform(inner);
      if (lblFormatted) {
        out += `<text x="${(rx + 10).toFixed(1)}" y="${y1.toFixed(1)}" text-anchor="start" fill="${stroke}" font-size="13">${lblFormatted}</text>`;
      }
      break;
    }

    case 'funnel': {
      const isSep = hasChemFlag(flags, 'sep');
      const isFilter = hasChemFlag(flags, 'filter') || !isSep;
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      const stemTopY = y1 + h * 0.08;
      let inner = '';
      if (isSep) {
        const neckW = 14;
        const cockY = by - 20;
        const d = `M ${(x1 - neckW / 2).toFixed(1)},${ty.toFixed(1)} L ${(x1 + neckW / 2).toFixed(1)},${ty.toFixed(1)} L ${(x1 + neckW / 2).toFixed(1)},${(ty + 10).toFixed(1)} C ${(rx + 2).toFixed(1)},${(ty + 22).toFixed(1)} ${(rx - 4).toFixed(1)},${(stemTopY - 8).toFixed(1)} ${(x1 + 4).toFixed(1)},${cockY.toFixed(1)} L ${(x1 + 2).toFixed(1)},${by.toFixed(1)} L ${(x1 - 2).toFixed(1)},${by.toFixed(1)} L ${(x1 - 4).toFixed(1)},${cockY.toFixed(1)} C ${(lx + 4).toFixed(1)},${(stemTopY - 8).toFixed(1)} ${(lx - 2).toFixed(1)},${(ty + 22).toFixed(1)} ${(x1 - neckW / 2).toFixed(1)},${(ty + 10).toFixed(1)} Z`;
        if (liqPct > 0) {
          const ly = cockY - ((cockY - (ty + 16)) * liqPct) / 100;
          inner += `<path d="M ${(lx + 5).toFixed(1)},${ly.toFixed(1)} L ${(rx - 5).toFixed(1)},${ly.toFixed(1)} C ${(rx - 6).toFixed(1)},${(stemTopY - 6).toFixed(1)} ${(x1 + 4).toFixed(1)},${(cockY - 2).toFixed(1)} ${(x1 + 3).toFixed(1)},${cockY.toFixed(1)} L ${(x1 - 3).toFixed(1)},${cockY.toFixed(1)} C ${(x1 - 4).toFixed(1)},${(cockY - 2).toFixed(1)} ${(lx + 6).toFixed(1)},${(stemTopY - 6).toFixed(1)} ${(lx + 5).toFixed(1)},${ly.toFixed(1)} Z" fill="${liqSpec.fill}"/>`;
        }
        inner += `<path d="${d}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>`;
        inner += `<rect x="${(x1 - 9).toFixed(1)}" y="${(cockY - 2).toFixed(1)}" width="18" height="4.5" rx="2" fill="${pal.accent}" stroke="${stroke}" stroke-width="1.2"/>`;
        inner += `<polygon points="${(x1 - 6).toFixed(1)},${(ty - 6).toFixed(1)} ${(x1 + 6).toFixed(1)},${(ty - 6).toFixed(1)} ${(x1 + 5).toFixed(1)},${(ty + 5).toFixed(1)} ${(x1 - 5).toFixed(1)},${(ty + 5).toFixed(1)}" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.3"/>`;
      } else if (isFilter) {
        const stemW = 6;
        const d = `M ${lx.toFixed(1)},${ty.toFixed(1)} L ${rx.toFixed(1)},${ty.toFixed(1)} L ${(x1 + stemW / 2).toFixed(1)},${stemTopY.toFixed(1)} L ${(x1 + stemW / 2).toFixed(1)},${by.toFixed(1)} L ${(x1 - stemW / 2).toFixed(1)},${(by - 5).toFixed(1)} L ${(x1 - stemW / 2).toFixed(1)},${stemTopY.toFixed(1)} Z`;
        inner += `<path d="${d}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>`;
        // Filter paper dashed inner cone
        inner += `<path d="M ${(lx + 6).toFixed(1)},${(ty - 2).toFixed(1)} L ${x1.toFixed(1)},${(stemTopY - 3).toFixed(1)} L ${(rx - 6).toFixed(1)},${(ty - 2).toFixed(1)}" fill="none" stroke="${pal.muted}" stroke-width="1.2" stroke-dasharray="3,2"/>`;
        if (liqPct > 0) {
          inner += `<polygon points="${(lx + 11).toFixed(1)},${(ty + 10).toFixed(1)} ${(rx - 11).toFixed(1)},${(ty + 10).toFixed(1)} ${x1.toFixed(1)},${(stemTopY - 4).toFixed(1)}" fill="${liqSpec.fill}"/>`;
        }
      }
      out += wrapTransform(inner);
      if (lblFormatted) {
        out += `<text x="${(rx + 6).toFixed(1)}" y="${(y1 - 4).toFixed(1)}" text-anchor="start" fill="${stroke}" font-size="13">${lblFormatted}</text>`;
      }
      break;
    }

    case 'gas_jar': {
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      const neckInset = w * 0.14;
      let inner = '';
      if (hasChemFlag(flags, 'gas')) {
        inner += `<rect x="${(lx + 3).toFixed(1)}" y="${(ty + 10).toFixed(1)}" width="${(w - 6).toFixed(1)}" height="${(h - 14).toFixed(1)}" rx="3" fill="${liqSpec.fill}" opacity="0.45"/>`;
      }
      if (liqPct > 0) {
        const lh = ((h - 12) * liqPct) / 100;
        const ly = by - lh;
        inner += `<rect x="${(lx + 1.5).toFixed(1)}" y="${ly.toFixed(1)}" width="${(w - 3).toFixed(1)}" height="${(lh - 1.5).toFixed(1)}" fill="${liqSpec.fill}"/>`;
      }
      const jarD = `M ${(lx + neckInset - 4).toFixed(1)},${ty.toFixed(1)} L ${(rx - neckInset + 4).toFixed(1)},${ty.toFixed(1)} L ${(rx - neckInset).toFixed(1)},${(ty + 6).toFixed(1)} L ${rx.toFixed(1)},${(ty + 12).toFixed(1)} L ${rx.toFixed(1)},${(by - 5).toFixed(1)} Q ${rx.toFixed(1)},${by.toFixed(1)} ${(rx - 6).toFixed(1)},${by.toFixed(1)} L ${(lx + 6).toFixed(1)},${by.toFixed(1)} Q ${lx.toFixed(1)},${by.toFixed(1)} ${lx.toFixed(1)},${(by - 5).toFixed(1)} L ${lx.toFixed(1)},${(ty + 12).toFixed(1)} L ${(lx + neckInset).toFixed(1)},${(ty + 6).toFixed(1)} Z`;
      inner += `<path d="${jarD}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>`;
      if (lid) {
        inner += `<rect x="${(lx + neckInset - 8).toFixed(1)}" y="${(ty - 3.5).toFixed(1)}" width="${(w - 2 * neckInset + 16).toFixed(1)}" height="3.5" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.2"/>`;
      }
      out += wrapTransform(inner);
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(y1 + 6).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="13" font-weight="bold">${lblFormatted}</text>`;
      }
      break;
    }

    case 'water_bath': {
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      const pct = liqPct > 0 ? liqPct : 72;
      const lh = ((h - 6) * pct) / 100;
      const ly = by - lh;
      out += `<rect x="${(lx + 2).toFixed(1)}" y="${ly.toFixed(1)}" width="${(w - 4).toFixed(1)}" height="${(lh - 2).toFixed(1)}" fill="${liqSpec.fill}"/>`;
      out += `<line x1="${(lx + 2).toFixed(1)}" y1="${ly.toFixed(1)}" x2="${(rx - 2).toFixed(1)}" y2="${ly.toFixed(1)}" stroke="${liqSpec.stroke}" stroke-width="1.5"/>`;
      out += `<path d="M ${(lx - 4).toFixed(1)},${ty.toFixed(1)} L ${lx.toFixed(1)},${ty.toFixed(1)} L ${lx.toFixed(1)},${by.toFixed(1)} L ${rx.toFixed(1)},${by.toFixed(1)} L ${rx.toFixed(1)},${ty.toFixed(1)} L ${(rx + 4).toFixed(1)},${ty.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>`;
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 16).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="13">${lblFormatted}</text>`;
      }
      break;
    }

    case 'petri': {
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      out += `<path d="M ${lx.toFixed(1)},${ty.toFixed(1)} L ${lx.toFixed(1)},${by.toFixed(1)} L ${rx.toFixed(1)},${by.toFixed(1)} L ${rx.toFixed(1)},${ty.toFixed(1)}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.7"/>`;
      if (solid) out += drawSolidGranules(x1, by - 2, w * 0.7, stroke);
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 15).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'crucible': {
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      const d = `M ${lx.toFixed(1)},${ty.toFixed(1)} L ${(lx + w * 0.16).toFixed(1)},${by.toFixed(1)} L ${(rx - w * 0.16).toFixed(1)},${by.toFixed(1)} L ${rx.toFixed(1)},${ty.toFixed(1)} Z`;
      out += `<path d="${d}" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>`;
      if (lid) {
        out += `<path d="M ${(lx - 4).toFixed(1)},${(ty - 3).toFixed(1)} Q ${x1.toFixed(1)},${(ty - 11).toFixed(1)} ${(rx + 4).toFixed(1)},${(ty - 3).toFixed(1)} Z" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.5"/>`;
      }
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 15).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'condenser': {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const L = Math.hypot(dx, dy);
      if (L >= 12) {
        const ux = dx / L;
        const uy = dy / L;
        const nx = -uy;
        const ny = ux;
        const jacketR = 11;
        const jStart = 12;
        const jEnd = Math.max(jStart + 10, L - 12);
        const sx1 = x1 + ux * jStart;
        const sy1 = y1 + uy * jStart;
        const ex1 = x1 + ux * jEnd;
        const ey1 = y1 + uy * jEnd;
        // Inner vapor tube
        out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="4.2" stroke-linecap="round"/>`;
        out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${pal.bg}" stroke-width="2.1" stroke-linecap="round"/>`;
        // Outer water jacket
        const p1 = `${(sx1 + nx * jacketR).toFixed(1)},${(sy1 + ny * jacketR).toFixed(1)}`;
        const p2 = `${(ex1 + nx * jacketR).toFixed(1)},${(ey1 + ny * jacketR).toFixed(1)}`;
        const p3 = `${(ex1 - nx * jacketR).toFixed(1)},${(ey1 - ny * jacketR).toFixed(1)}`;
        const p4 = `${(sx1 - nx * jacketR).toFixed(1)},${(sy1 - ny * jacketR).toFixed(1)}`;
        out += `<polygon points="${p1} ${p2} ${p3} ${p4}" fill="${glassFill}" stroke="${stroke}" stroke-width="1.6"/>`;
        // Coolant nozzles (bottom-right inlet, top-left outlet)
        const n1x = ex1 - ux * 8 - nx * jacketR;
        const n1y = ey1 - uy * 8 - ny * jacketR;
        out += `<line x1="${n1x.toFixed(1)}" y1="${n1y.toFixed(1)}" x2="${(n1x - nx * 12).toFixed(1)}" y2="${(n1y - ny * 12).toFixed(1)}" stroke="${stroke}" stroke-width="2.4"/>`;
        const n2x = sx1 + ux * 8 + nx * jacketR;
        const n2y = sy1 + uy * 8 + ny * jacketR;
        out += `<line x1="${n2x.toFixed(1)}" y1="${n2y.toFixed(1)}" x2="${(n2x + nx * 12).toFixed(1)}" y2="${(n2y + ny * 12).toFixed(1)}" stroke="${stroke}" stroke-width="2.4"/>`;
        if (lblFormatted) {
          const mx = (x1 + x2) / 2 + nx * 24;
          const my = (y1 + y2) / 2 + ny * 24;
          out += `<text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="13">${lblFormatted}</text>`;
        }
      }
      break;
    }

    case 'burner': {
      const hasFlame = hasChemFlag(flags, 'flame') || !hasChemFlag(flags, 'noflame');
      const isBunsen = hasChemFlag(flags, 'bunsen');
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const by = y1 + h / 2;
      const ty = y1 - h / 2;
      const bodyTop = by - h * 0.45;
      if (isBunsen) {
        // Bunsen base + vertical barrel
        out += `<rect x="${(x1 - 20).toFixed(1)}" y="${(by - 8).toFixed(1)}" width="40" height="8" rx="3" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.7"/>`;
        out += `<rect x="${(x1 - 4.5).toFixed(1)}" y="${(ty + 18).toFixed(1)}" width="9" height="${(by - 8 - (ty + 18)).toFixed(1)}" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.6"/>`;
        if (hasFlame) {
          const fy = ty + 18;
          out += `<path d="M ${x1.toFixed(1)},${(fy - 26).toFixed(1)} Q ${(x1 + 9).toFixed(1)},${(fy - 10).toFixed(1)} ${(x1 + 4).toFixed(1)},${fy.toFixed(1)} L ${(x1 - 4).toFixed(1)},${fy.toFixed(1)} Q ${(x1 - 9).toFixed(1)},${(fy - 10).toFixed(1)} ${x1.toFixed(1)},${(fy - 26).toFixed(1)} Z" fill="rgba(56, 189, 248, 0.72)" stroke="#0284c7" stroke-width="1"/>`;
        }
      } else {
        // Alcohol lamp: flat bottle + wick collar + wick + flame
        out += `<path d="M ${(x1 - 14).toFixed(1)},${bodyTop.toFixed(1)} L ${(x1 + 14).toFixed(1)},${bodyTop.toFixed(1)} L ${rx.toFixed(1)},${(by - 8).toFixed(1)} Q ${rx.toFixed(1)},${by.toFixed(1)} ${(rx - 7).toFixed(1)},${by.toFixed(1)} L ${(lx + 7).toFixed(1)},${by.toFixed(1)} Q ${lx.toFixed(1)},${by.toFixed(1)} ${lx.toFixed(1)},${(by - 8).toFixed(1)} Z" fill="${glassFill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>`;
        // Alcohol inside lamp
        out += `<path d="M ${(lx + 4).toFixed(1)},${(by - 14).toFixed(1)} L ${(rx - 4).toFixed(1)},${(by - 14).toFixed(1)} L ${(rx - 2).toFixed(1)},${(by - 6).toFixed(1)} Q ${(rx - 2).toFixed(1)},${(by - 2).toFixed(1)} ${(rx - 7).toFixed(1)},${(by - 2).toFixed(1)} L ${(lx + 7).toFixed(1)},${(by - 2).toFixed(1)} Q ${(lx + 2).toFixed(1)},${(by - 2).toFixed(1)} ${(lx + 2).toFixed(1)},${(by - 6).toFixed(1)} Z" fill="rgba(186, 230, 253, 0.45)"/>`;
        // Wick collar + wick
        out += `<rect x="${(x1 - 5).toFixed(1)}" y="${(bodyTop - 6).toFixed(1)}" width="10" height="6" rx="1.5" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.4"/>`;
        out += `<line x1="${x1.toFixed(1)}" y1="${(bodyTop - 6).toFixed(1)}" x2="${x1.toFixed(1)}" y2="${(bodyTop - 12).toFixed(1)}" stroke="${stroke}" stroke-width="1.8"/>`;
        if (hasFlame) {
          const fy = bodyTop - 11;
          out += `<path d="M ${x1.toFixed(1)},${(fy - 23).toFixed(1)} Q ${(x1 + 10).toFixed(1)},${(fy - 9).toFixed(1)} ${(x1 + 4).toFixed(1)},${fy.toFixed(1)} L ${(x1 - 4).toFixed(1)},${fy.toFixed(1)} Q ${(x1 - 10).toFixed(1)},${(fy - 9).toFixed(1)} ${x1.toFixed(1)},${(fy - 23).toFixed(1)} Z" fill="rgba(251, 146, 60, 0.85)" stroke="#ea580c" stroke-width="1"/>`;
          out += `<path d="M ${x1.toFixed(1)},${(fy - 14).toFixed(1)} Q ${(x1 + 4.5).toFixed(1)},${(fy - 5).toFixed(1)} ${(x1 + 2).toFixed(1)},${fy.toFixed(1)} L ${(x1 - 2).toFixed(1)},${fy.toFixed(1)} Q ${(x1 - 4.5).toFixed(1)},${(fy - 5).toFixed(1)} ${x1.toFixed(1)},${(fy - 14).toFixed(1)} Z" fill="#fef08a"/>`;
        }
      }
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 16).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'tripod': {
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      out += `<line x1="${(lx + 10).toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(rx - 10).toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round"/>`;
      out += `<line x1="${(lx + 14).toFixed(1)}" y1="${ty.toFixed(1)}" x2="${lx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>`;
      out += `<line x1="${x1.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(x1 + 3).toFixed(1)}" y2="${by.toFixed(1)}" stroke="${pal.muted}" stroke-width="2" stroke-linecap="round"/>`;
      out += `<line x1="${(rx - 14).toFixed(1)}" y1="${ty.toFixed(1)}" x2="${rx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>`;
      if (hasChemFlag(flags, 'gauze')) {
        out += `<rect x="${(lx + 6).toFixed(1)}" y="${(ty - 5).toFixed(1)}" width="${(w - 12).toFixed(1)}" height="5" rx="1.5" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.3"/>`;
        out += `<circle cx="${x1.toFixed(1)}" cy="${(ty - 2.5).toFixed(1)}" r="2" fill="${pal.muted}"/>`;
      }
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 15).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'stand': {
      // Base plate centered horizontally at x1, base bottom at y1 + h/2, tall iron rod at x1
      const by = y1 + h / 2;
      const ty = y1 - h / 2;
      const bw = Math.max(46, w);
      out += `<rect x="${(x1 - bw / 2).toFixed(1)}" y="${(by - 8).toFixed(1)}" width="${bw.toFixed(1)}" height="8" rx="2" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="2"/>`;
      out += `<rect x="${(x1 - 2.5).toFixed(1)}" y="${ty.toFixed(1)}" width="5" height="${(by - 8 - ty).toFixed(1)}" rx="1.5" fill="${stroke}"/>`;
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 16).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'clamp': {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const L = Math.hypot(dx, dy);
      if (L >= 6) {
        const ux = dx / L;
        const uy = dy / L;
        const nx = -uy;
        const ny = ux;
        // Bosshead clamp collar at stand rod x1,y1
        out += `<rect x="${(x1 - 5).toFixed(1)}" y="${(y1 - 5).toFixed(1)}" width="10" height="10" rx="2" fill="${pal.accent}" stroke="${stroke}" stroke-width="1.3"/>`;
        out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/>`;
        // Jaw curved around vessel at x2,y2
        const j = 11;
        out += `<path d="M ${(x2 + nx * j).toFixed(1)},${(y2 + ny * j).toFixed(1)} Q ${(x2 + ux * 8).toFixed(1)},${(y2 + uy * 8).toFixed(1)} ${(x2 - nx * j).toFixed(1)},${(y2 - ny * j).toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round"/>`;
      }
      break;
    }

    case 'thermometer': {
      const bx = x1;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      const bulbR = 5.5;
      const bulbCy = by - bulbR;
      const pct = Math.max(10, Math.min(95, getChemNumericFlag(flags, 'temp', liqPct > 0 ? liqPct : 60)));
      const mercTop = bulbCy - ((bulbCy - (ty + 6)) * pct) / 100;
      out += `<rect x="${(bx - 3).toFixed(1)}" y="${ty.toFixed(1)}" width="6" height="${(bulbCy - ty).toFixed(1)}" rx="3" fill="${glassFill}" stroke="${stroke}" stroke-width="1.4"/>`;
      out += `<circle cx="${bx.toFixed(1)}" cy="${bulbCy.toFixed(1)}" r="${bulbR}" fill="#ef4444" stroke="${stroke}" stroke-width="1.4"/>`;
      out += `<line x1="${bx.toFixed(1)}" y1="${bulbCy.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${mercTop.toFixed(1)}" stroke="#ef4444" stroke-width="2.6" stroke-linecap="round"/>`;
      for (let i = 1; i <= 5; i++) {
        const gy = ty + 10 + ((bulbCy - ty - 16) * i) / 5;
        out += `<line x1="${(bx + 3).toFixed(1)}" y1="${gy.toFixed(1)}" x2="${(bx + 7).toFixed(1)}" y2="${gy.toFixed(1)}" stroke="${pal.muted}" stroke-width="1"/>`;
      }
      if (lblFormatted) {
        out += `<text x="${(bx + 10).toFixed(1)}" y="${(ty + 12).toFixed(1)}" text-anchor="start" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'balance': {
      const lx = x1 - w / 2;
      const rx = x1 + w / 2;
      const ty = y1 - h / 2;
      const by = y1 + h / 2;
      // Pedestal + central pillar + beam + left/right pans
      out += `<rect x="${(x1 - w * 0.34).toFixed(1)}" y="${(by - 8).toFixed(1)}" width="${(w * 0.68).toFixed(1)}" height="8" rx="2" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.6"/>`;
      out += `<line x1="${x1.toFixed(1)}" y1="${(by - 8).toFixed(1)}" x2="${x1.toFixed(1)}" y2="${(ty + 8).toFixed(1)}" stroke="${stroke}" stroke-width="2.6"/>`;
      out += `<line x1="${(lx + 10).toFixed(1)}" y1="${(ty + 8).toFixed(1)}" x2="${(rx - 10).toFixed(1)}" y2="${(ty + 8).toFixed(1)}" stroke="${stroke}" stroke-width="2.4"/>`;
      for (const px of [lx + 10, rx - 10]) {
        out += `<line x1="${px.toFixed(1)}" y1="${(ty + 8).toFixed(1)}" x2="${(px - 10).toFixed(1)}" y2="${(ty + 28).toFixed(1)}" stroke="${pal.muted}" stroke-width="1.2"/>`;
        out += `<line x1="${px.toFixed(1)}" y1="${(ty + 8).toFixed(1)}" x2="${(px + 10).toFixed(1)}" y2="${(ty + 28).toFixed(1)}" stroke="${pal.muted}" stroke-width="1.2"/>`;
        out += `<path d="M ${(px - 13).toFixed(1)},${(ty + 28).toFixed(1)} L ${(px + 13).toFixed(1)},${(ty + 28).toFixed(1)} L ${(px + 9).toFixed(1)},${(ty + 33).toFixed(1)} L ${(px - 9).toFixed(1)},${(ty + 33).toFixed(1)} Z" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.4"/>`;
      }
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(by + 16).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'tube': {
      const pts: [number, number][] =
        item.points && item.points.length >= 2 ? item.points : [[x1, y1], [x2, y2]];
      out += drawRoundedPolyTube(pts, stroke, hasChemFlag(flags, 'dashed'), pal.bg);
      if (lblFormatted) {
        const mid = pts[Math.floor(pts.length / 2)];
        out += `<text x="${mid[0].toFixed(1)}" y="${(mid[1] - 9).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'valve': {
      const closed = hasChemFlag(flags, 'closed');
      out += `<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="7" fill="${pal.boxBg}" stroke="${stroke}" stroke-width="1.7"/>`;
      if (closed) {
        out += `<line x1="${(x1 - 10).toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(x1 + 10).toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${pal.accent}" stroke-width="2.8" stroke-linecap="round"/>`;
      } else {
        out += `<line x1="${x1.toFixed(1)}" y1="${(y1 - 10).toFixed(1)}" x2="${x1.toFixed(1)}" y2="${(y1 + 10).toFixed(1)}" stroke="${pal.accent}" stroke-width="2.8" stroke-linecap="round"/>`;
      }
      if (lblFormatted) {
        out += `<text x="${x1.toFixed(1)}" y="${(y1 - 14).toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="12">${lblFormatted}</text>`;
      }
      break;
    }

    case 'gas_arrow': {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const L = Math.hypot(dx, dy);
      if (L >= 6) {
        const ux = dx / L;
        const uy = dy / L;
        const col = hasChemFlag(flags, 'accent') ? pal.accent : liqSpec.stroke;
        out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="1.8" stroke-dasharray="4,2"/>`;
        out += arrowHead(x2, y2, ux, uy, col);
        if (lblFormatted) {
          out += `<text x="${((x1 + x2) / 2 - uy * 12).toFixed(1)}" y="${((y1 + y2) / 2 + ux * 12).toFixed(1)}" text-anchor="middle" fill="${col}" font-size="12.5" font-weight="bold">${lblFormatted}</text>`;
        }
      }
      break;
    }

    case 'bubble': {
      const offsets: Array<[number, number, number]> = [
        [0, 0, 2.3],
        [-5, -9, 2.8],
        [4, -17, 2.5],
        [-2, -26, 3.1],
      ];
      for (const [ox, oy, rr] of offsets) {
        out += `<circle cx="${(x1 + ox).toFixed(1)}" cy="${(y1 + oy).toFixed(1)}" r="${rr}" fill="${glassFill}" stroke="${liqSpec.stroke}" stroke-width="1.3"/>`;
      }
      if (lblFormatted) {
        out += `<text x="${(x1 + 10).toFixed(1)}" y="${(y1 - 14).toFixed(1)}" text-anchor="start" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'drop': {
      out += `<path d="M ${x1.toFixed(1)},${(y1 - 6).toFixed(1)} Q ${(x1 + 5).toFixed(1)},${(y1 + 2).toFixed(1)} ${x1.toFixed(1)},${(y1 + 6).toFixed(1)} Q ${(x1 - 5).toFixed(1)},${(y1 + 2).toFixed(1)} ${x1.toFixed(1)},${(y1 - 6).toFixed(1)} Z" fill="${liqSpec.stroke}"/>`;
      if (lblFormatted) {
        out += `<text x="${(x1 + 10).toFixed(1)}" y="${(y1 + 4).toFixed(1)}" text-anchor="start" fill="${stroke}" font-size="12.5">${lblFormatted}</text>`;
      }
      break;
    }

    case 'chem_eq': {
      const txt = label ? formatChemSVG(label) : formatMathSVG('H_2O');
      out += `<text x="${x1.toFixed(1)}" y="${y1.toFixed(1)}" text-anchor="middle" fill="${stroke}" font-size="14" font-weight="bold">${txt}</text>`;
      break;
    }
  }

  return out;
}

export function renderChemistrySVG(code: string, theme: 'dark' | 'light'): string {
  const pal = getDiagramPalette(theme);
  const { title, caption, items } = parseChemistry(code);
  if (items.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 120" width="380" height="120"><rect width="380" height="120" fill="${pal.bg}" rx="8"/><text x="190" y="65" text-anchor="middle" fill="${pal.muted}" font-size="13">暂无有效化学装置指令，请在右侧或代码栏添加器材</text></svg>`;
  }

  let minX = 1e9;
  let minY = 1e9;
  let maxX = -1e9;
  let maxY = -1e9;
  const expand = (x: number, y: number, padX = 28, padY = 28) => {
    minX = Math.min(minX, x - padX);
    maxX = Math.max(maxX, x + padX);
    minY = Math.min(minY, y - padY);
    maxY = Math.max(maxY, y + padY);
  };

  for (const it of items) {
    if (it.points) {
      it.points.forEach(([px, py]) => expand(px, py, 20, 20));
    } else if (it.x2 !== undefined && it.y2 !== undefined) {
      expand(it.x1, it.y1, 26, 26);
      expand(it.x2, it.y2, 26, 26);
    } else {
      const def = DEFAULT_SIZE[it.kind] ?? [54, 70];
      const hw = (it.w ?? def[0]) / 2 + 24;
      const hh = (it.h ?? def[1]) / 2 + 24;
      expand(it.x1, it.y1, hw, hh);
    }
  }

  if (maxX - minX < 280) {
    const pad = (280 - (maxX - minX)) / 2;
    minX -= pad;
    maxX += pad;
  }
  if (maxY - minY < 160) {
    const pad = (160 - (maxY - minY)) / 2;
    minY -= pad;
    maxY += pad;
  }
  if (title) minY -= 26;
  if (caption) maxY += 26;
  const vw = maxX - minX;
  const vh = maxY - minY;

  const chunks: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX.toFixed(0)} ${minY.toFixed(0)} ${vw.toFixed(0)} ${vh.toFixed(0)}" width="${vw.toFixed(0)}" height="${vh.toFixed(0)}" font-family="Times New Roman, Noto Serif SC, serif">`,
    `<rect x="${minX.toFixed(0)}" y="${minY.toFixed(0)}" width="${vw.toFixed(0)}" height="${vh.toFixed(0)}" fill="${pal.bg}" rx="8"/>`,
  ];
  if (title) {
    chunks.push(`<text x="${((minX + maxX) / 2).toFixed(1)}" y="${(minY + 22).toFixed(1)}" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${formatMathSVG(title)}</text>`);
  }
  // Draw stands/tripods/burners before glassware, glassware before clamps/tubes/bubbles
  const orderWeight = (k: ChemItemKind): number => {
    if (k === 'stand' || k === 'tripod' || k === 'water_bath') return 0;
    if (k === 'burner' || k === 'balance') return 1;
    if (k === 'tube' || k === 'clamp' || k === 'thermometer' || k === 'valve' || k === 'bubble' || k === 'drop' || k === 'gas_arrow') return 3;
    if (k === 'chem_eq') return 4;
    return 2;
  };
  const sorted = [...items].sort((a, b) => orderWeight(a.kind) - orderWeight(b.kind));
  for (const it of sorted) {
    chunks.push(drawChemistryItem(it, pal));
  }
  if (caption) {
    chunks.push(`<text x="${((minX + maxX) / 2).toFixed(1)}" y="${(maxY - 10).toFixed(1)}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(caption)}</text>`);
  }
  chunks.push('</svg>');
  return chunks.join('');
}
