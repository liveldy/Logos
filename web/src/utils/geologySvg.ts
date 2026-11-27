import { DiagramThemePalette, formatMathSVG, getDiagramPalette } from './engineeringSvg';

export type GeoCmd =
  | 'map_base'
  | 'map_image'
  | 'map_poly'
  | 'strata_rect'
  | 'geoline'
  | 'map_marker'
  | 'compass'
  | 'scalebar'
  | 'legend'
  | 'label';

export interface GeoItem {
  id: string;
  cmd: GeoCmd;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  points: [number, number][];
  label: string;
  litho: string;
  color: string;
  stroke: string;
  sw: number;
  opacity: number;
  dashed: boolean;
  graticule: boolean;
  strike: number;
  dip: number;
  sense: 'left' | 'right';
  side: 'left' | 'right';
  size: number;
  fs: number;
  bold: boolean;
  lat0: number;
  lon0: number;
  spanLat: number;
  spanLon: number;
  itemsRaw: string;
}

export interface GeoDocModel {
  title: string;
  caption: string;
  canvasW: number;
  canvasH: number;
  customBg: string;
  items: GeoItem[];
}

export const GEO_LITHO_OPTIONS = [
  { value: 'sandstone', label: '砂岩', color: '#fde68a' },
  { value: 'shale', label: '页岩/泥岩', color: '#cbd5e1' },
  { value: 'limestone', label: '灰岩', color: '#bae6fd' },
  { value: 'dolomite', label: '白云岩', color: '#c7d2fe' },
  { value: 'conglomerate', label: '砾岩', color: '#fed7aa' },
  { value: 'granite', label: '花岗岩', color: '#fecaca' },
  { value: 'basalt', label: '玄武岩', color: '#94a3b8' },
  { value: 'metamorphic', label: '变质岩', color: '#d8b4fe' },
  { value: 'coal', label: '煤层', color: '#334155' },
  { value: 'loess', label: '黄土', color: '#fef08a' },
  { value: 'evaporite', label: '膏盐层', color: '#f5d0fe' },
  { value: 'alluvium', label: '冲积层', color: '#fef9c3' },
  { value: 'solid', label: '纯色地质体', color: '#e2e8f0' },
];

export const GEO_LINE_OPTIONS = [
  { value: 'normal_fault', label: '正断层', color: '#dc2626' },
  { value: 'reverse_fault', label: '逆断层', color: '#dc2626' },
  { value: 'thrust', label: '逆掩断层', color: '#b91c1c' },
  { value: 'strike_slip', label: '走滑断层', color: '#ea580c' },
  { value: 'fault', label: '实测断层', color: '#dc2626' },
  { value: 'inferred', label: '推测/隐伏界线', color: '#dc2626' },
  { value: 'anticline', label: '背斜轴', color: '#7c3aed' },
  { value: 'syncline', label: '向斜轴', color: '#7c3aed' },
  { value: 'unconformity', label: '不整合面', color: '#b45309' },
  { value: 'contact', label: '地质界线', color: '#334155' },
  { value: 'contour', label: '地形/构造等高线', color: '#92400e' },
  { value: 'section_line', label: '地质剖面线 A-A′', color: '#111827' },
  { value: 'river', label: '河流/水系', color: '#0284c7' },
];

export const GEO_MARKER_OPTIONS = [
  { value: 'strike_dip', label: '岩层产状 ┬' },
  { value: 'strike_vert', label: '直立岩层 ┼' },
  { value: 'strike_horiz', label: '水平岩层 ⊕' },
  { value: 'overturned', label: '倒转岩层' },
  { value: 'well', label: '钻孔 ☉' },
  { value: 'oil_well', label: '油气井 ◉' },
  { value: 'dry_well', label: '干井 ⊕' },
  { value: 'volcano', label: '火山 ▲' },
  { value: 'earthquake', label: '震中/台站 ✦' },
  { value: 'beachball', label: '震源机制球' },
  { value: 'mine', label: '矿产采样 ⚒' },
  { value: 'fossil', label: '化石点' },
  { value: 'sample', label: '岩样点 ◆' },
  { value: 'spring', label: '泉眼/温泉' },
  { value: 'city', label: '测点/城市 ◎' },
];

export const GEO_BASEMAP_PRESETS = [
  { value: 'china_tectonic', label: '中国构造与断裂带略图', lon0: 70, spanLon: 65, lat0: 15, spanLat: 40 },
  { value: 'world_plates', label: '世界板块边界图', lon0: -180, spanLon: 360, lat0: -75, spanLat: 150 },
  { value: 'topo_contour', label: '山地等高线地形底图', lon0: 102, spanLon: 4, lat0: 30, spanLat: 3 },
  { value: 'basin_grid', label: '沉积盆地构造底图', lon0: 105, spanLon: 12, lat0: 28, spanLat: 8 },
  { value: 'blank_map', label: '标准经纬网地质底图框', lon0: 110, spanLon: 10, lat0: 30, spanLat: 8 },
];

const escSvg = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function geoDefaultFill(litho: string): string {
  return GEO_LITHO_OPTIONS.find((x) => x.value === litho.toLowerCase())?.color || '#e2e8f0';
}

function splitGeoMeta(line: string): { core: string; label: string; flags: string[] } {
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

function gStr(flags: string[], key: string, def = ''): string {
  const k = key.toLowerCase() + '=';
  for (const f of flags) {
    if (f.toLowerCase().startsWith(k)) return f.slice(k.length).trim();
  }
  return def;
}

function gNum(flags: string[], key: string, def: number): number {
  const r = gStr(flags, key, '');
  if (!r) return def;
  const v = Number(r);
  return Number.isFinite(v) ? v : def;
}

function gHas(flags: string[], name: string): boolean {
  const low = name.toLowerCase();
  return flags.some((f) => f.toLowerCase() === low);
}

const parseFirstPair = (s: string): { x: number; y: number; tail: string } | null => {
  const m = s.trim().match(/^\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)(.*)$/);
  if (!m) return null;
  return { x: Number(m[1]), y: Number(m[2]), tail: (m[3] || '').trim() };
};

const parseAllPairs = (s: string): [number, number][] => {
  const out: [number, number][] = [];
  const re = /\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) out.push([Number(m[1]), Number(m[2])]);
  return out;
};

export function parseGeology(code: string): GeoDocModel {
  let title = '';
  let caption = '';
  let customBg = '';
  let canvasW = 680;
  let canvasH = 420;
  const items: GeoItem[] = [];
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
    const { core, label, flags } = splitGeoMeta(tr);
    const cmdM = core.match(/^([a-zA-Z_]+)\s*(.*)$/);
    if (!cmdM) continue;
    const cmd = cmdM[1].toLowerCase() as GeoCmd | 'canvas' | 'size';
    const rest = (cmdM[2] || '').trim();
    if (cmd === 'canvas' || cmd === 'size') {
      const flds = rest.split(/\s+/);
      if (flds.length >= 2) {
        if (Number(flds[0]) >= 200) canvasW = Number(flds[0]);
        if (Number(flds[1]) >= 150) canvasH = Number(flds[1]);
      }
      const bg = gStr(flags, 'bg');
      if (bg) customBg = bg;
      continue;
    }

    const base: GeoItem = {
      id: `g_${seq++}`,
      cmd: cmd as GeoCmd,
      kind: '',
      x: 0,
      y: 0,
      w: 160,
      h: 60,
      r: 20,
      points: [],
      label,
      litho: gStr(flags, 'litho'),
      color: gStr(flags, 'color'),
      stroke: gStr(flags, 'stroke'),
      sw: gNum(flags, 'sw', 2.0),
      opacity: Math.min(1, Math.max(0.05, gNum(flags, 'opacity', 0.92))),
      dashed: gHas(flags, 'dashed'),
      graticule: !gHas(flags, 'no_graticule'),
      strike: gNum(flags, 'strike', 0),
      dip: gNum(flags, 'dip', 0),
      sense: (gStr(flags, 'sense', 'right') as 'left' | 'right') || 'right',
      side: (gStr(flags, 'side', 'right') as 'left' | 'right') || 'right',
      size: Math.max(0.4, gNum(flags, 'size', 1.0)),
      fs: Math.max(9, gNum(flags, 'fs', 13)),
      bold: gHas(flags, 'bold'),
      lat0: gNum(flags, 'lat0', 15),
      lon0: gNum(flags, 'lon0', 70),
      spanLat: gNum(flags, 'span_lat', 40),
      spanLon: gNum(flags, 'span_lon', 65),
      itemsRaw: gStr(flags, 'items'),
    };

    if (cmd === 'map_base') {
      const sm = rest.match(/^([a-zA-Z0-9_-]+)\s+(.+)$/);
      if (sm) {
        base.kind = sm[1];
        const p = parseFirstPair(sm[2]);
        if (p) {
          base.x = p.x;
          base.y = p.y;
          const dims = p.tail.split(/\s+/).map(Number);
          base.w = Number.isFinite(dims[0]) && dims[0] > 10 ? dims[0] : 380;
          base.h = Number.isFinite(dims[1]) && dims[1] > 10 ? dims[1] : 260;
          items.push(base);
        }
      }
    } else if (cmd === 'map_image' || cmd === 'strata_rect' || cmd === 'legend') {
      const p = parseFirstPair(rest);
      if (p) {
        base.x = p.x;
        base.y = p.y;
        const dims = p.tail.split(/\s+/).map(Number);
        const defW = cmd === 'map_image' ? 340 : cmd === 'legend' ? 148 : 160;
        const defH = cmd === 'map_image' ? 240 : cmd === 'legend' ? 128 : 60;
        base.w = Number.isFinite(dims[0]) && dims[0] > 5 ? dims[0] : defW;
        base.h = Number.isFinite(dims[1]) && dims[1] > 5 ? dims[1] : defH;
        items.push(base);
      }
    } else if (cmd === 'map_poly') {
      base.points = parseAllPairs(rest);
      if (base.points.length >= 3) {
        base.x = base.points[0][0];
        base.y = base.points[0][1];
        items.push(base);
      }
    } else if (cmd === 'geoline') {
      const sm = rest.match(/^([a-zA-Z0-9_-]+)\s+(.+)$/);
      if (sm) {
        base.kind = sm[1];
        base.points = parseAllPairs(sm[2]);
        if (base.points.length >= 2) {
          base.x = base.points[0][0];
          base.y = base.points[0][1];
          items.push(base);
        }
      }
    } else if (cmd === 'map_marker') {
      const sm = rest.match(/^([a-zA-Z0-9_-]+)\s+(.+)$/);
      if (sm) {
        base.kind = sm[1];
        const p = parseFirstPair(sm[2]);
        if (p) {
          base.x = p.x;
          base.y = p.y;
          items.push(base);
        }
      }
    } else if (cmd === 'compass' || cmd === 'scalebar' || cmd === 'label') {
      const p = parseFirstPair(rest);
      if (p) {
        base.x = p.x;
        base.y = p.y;
        const nVal = Number(p.tail.split(/\s+/)[0]);
        if (Number.isFinite(nVal) && nVal > 4) {
          base.r = nVal;
          base.w = nVal;
        } else {
          base.r = 20;
          base.w = 90;
        }
        items.push(base);
      }
    }
  }
  return { title, caption, canvasW, canvasH, customBg, items };
}

export function serializeGeology(doc: GeoDocModel): string {
  const out: string[] = [];
  if (doc.title.trim()) out.push(`title: ${doc.title.trim()}`);
  if (doc.caption.trim()) out.push(`caption: ${doc.caption.trim()}`);
  out.push(`canvas ${Math.round(doc.canvasW)} ${Math.round(doc.canvasH)}${doc.customBg ? ` | bg=${doc.customBg}` : ''}`);
  const r1 = (v: number) => Math.round(v * 10) / 10;

  for (const it of doc.items) {
    const flags: string[] = [];
    if (it.litho) flags.push(`litho=${it.litho}`);
    if (it.color) flags.push(`color=${it.color}`);
    if (it.stroke) flags.push(`stroke=${it.stroke}`);
    if (it.cmd === 'geoline') {
      if (Math.abs(it.sw - 2) > 0.05) flags.push(`sw=${r1(it.sw)}`);
      if (it.dashed) flags.push('dashed');
      if (it.side !== 'right') flags.push(`side=${it.side}`);
      if (it.sense !== 'right') flags.push(`sense=${it.sense}`);
    } else if (it.cmd === 'map_marker') {
      if (it.strike !== 0) flags.push(`strike=${r1(it.strike)}`);
      if (it.dip !== 0) flags.push(`dip=${r1(it.dip)}`);
      if (Math.abs(it.size - 1) > 0.05) flags.push(`size=${r1(it.size)}`);
    } else if (it.cmd === 'map_base') {
      if (!it.graticule) flags.push('no_graticule');
      flags.push(`lon0=${r1(it.lon0)}`, `span_lon=${r1(it.spanLon)}`, `lat0=${r1(it.lat0)}`, `span_lat=${r1(it.spanLat)}`);
      if (it.opacity < 0.91 || it.opacity > 0.93) flags.push(`opacity=${r1(it.opacity)}`);
    } else if (it.cmd === 'legend' && it.itemsRaw) {
      flags.push(`items=${it.itemsRaw}`);
    } else if (it.cmd === 'label') {
      flags.push(`fs=${r1(it.fs)}`);
      if (it.bold) flags.push('bold');
    } else if (it.opacity < 0.91 || it.opacity > 0.93) {
      flags.push(`opacity=${r1(it.opacity)}`);
    }

    const lbl = it.label ? ` : ${it.label}` : '';
    const flg = flags.length ? ` | ${flags.join(',')}` : '';

    if (it.cmd === 'map_base') {
      out.push(`map_base ${it.kind || 'china_tectonic'} (${r1(it.x)},${r1(it.y)}) ${r1(it.w)} ${r1(it.h)}${lbl}${flg}`);
    } else if (it.cmd === 'map_image' || it.cmd === 'strata_rect' || it.cmd === 'legend') {
      out.push(`${it.cmd} (${r1(it.x)},${r1(it.y)}) ${r1(it.w)} ${r1(it.h)}${lbl}${flg}`);
    } else if (it.cmd === 'map_poly') {
      const pts = it.points.map(([x, y]) => `(${r1(x)},${r1(y)})`).join(', ');
      out.push(`map_poly ${pts}${lbl}${flg}`);
    } else if (it.cmd === 'geoline') {
      const pts = it.points.map(([x, y]) => `(${r1(x)},${r1(y)})`).join(', ');
      out.push(`geoline ${it.kind || 'fault'} ${pts}${lbl}${flg}`);
    } else if (it.cmd === 'map_marker') {
      out.push(`map_marker ${it.kind || 'strike_dip'} (${r1(it.x)},${r1(it.y)})${lbl}${flg}`);
    } else if (it.cmd === 'compass') {
      out.push(`compass (${r1(it.x)},${r1(it.y)}) ${r1(it.r)}${lbl}${flg}`);
    } else if (it.cmd === 'scalebar') {
      out.push(`scalebar (${r1(it.x)},${r1(it.y)}) ${r1(it.w)}${lbl}${flg}`);
    } else if (it.cmd === 'label') {
      out.push(`label (${r1(it.x)},${r1(it.y)})${lbl}${flg}`);
    }
  }
  return out.join('\n');
}

function geoLithoPatternDef(id: string, litho: string, bgFill: string, sc: string): string {
	const b = escSvg(bgFill);
	const s = escSvg(sc);
	switch (litho.toLowerCase()) {
		case 'sandstone':
			return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${b}"/><circle cx="3" cy="4" r="0.9" fill="${s}"/><circle cx="11" cy="3" r="0.8" fill="${s}"/><circle cx="7" cy="10" r="0.9" fill="${s}"/><circle cx="14" cy="13" r="0.8" fill="${s}"/></pattern>`;
		case 'shale':
			return `<pattern id="${id}" width="22" height="12" patternUnits="userSpaceOnUse"><rect width="22" height="12" fill="${b}"/><line x1="2" y1="3" x2="10" y2="3" stroke="${s}" stroke-width="1"/><line x1="12" y1="9" x2="20" y2="9" stroke="${s}" stroke-width="1"/></pattern>`;
		case 'limestone':
			return `<pattern id="${id}" width="24" height="14" patternUnits="userSpaceOnUse"><rect width="24" height="14" fill="${b}"/><line x1="0" y1="7" x2="24" y2="7" stroke="${s}" stroke-width="0.9"/><line x1="0" y1="14" x2="24" y2="14" stroke="${s}" stroke-width="0.9"/><line x1="6" y1="0" x2="6" y2="7" stroke="${s}" stroke-width="0.9"/><line x1="18" y1="7" x2="18" y2="14" stroke="${s}" stroke-width="0.9"/></pattern>`;
		case 'dolomite':
			return `<pattern id="${id}" width="24" height="14" patternUnits="userSpaceOnUse"><rect width="24" height="14" fill="${b}"/><line x1="0" y1="7" x2="24" y2="7" stroke="${s}" stroke-width="0.9"/><line x1="0" y1="14" x2="24" y2="14" stroke="${s}" stroke-width="0.9"/><line x1="8" y1="0" x2="4" y2="7" stroke="${s}" stroke-width="0.9"/><line x1="20" y1="7" x2="16" y2="14" stroke="${s}" stroke-width="0.9"/></pattern>`;
		case 'conglomerate':
			return `<pattern id="${id}" width="24" height="20" patternUnits="userSpaceOnUse"><rect width="24" height="20" fill="${b}"/><ellipse cx="6" cy="6" rx="4" ry="2.6" fill="none" stroke="${s}" stroke-width="1"/><ellipse cx="17" cy="14" rx="4.5" ry="3" fill="none" stroke="${s}" stroke-width="1"/><circle cx="18" cy="5" r="1.2" fill="${s}"/><circle cx="5" cy="16" r="1.1" fill="${s}"/></pattern>`;
		case 'granite':
			return `<pattern id="${id}" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="${b}"/><path d="M5,2 v6 M2,5 h6 M11,11 l4,4 M15,11 l-4,4" stroke="${s}" stroke-width="1"/></pattern>`;
		case 'basalt':
			return `<pattern id="${id}" width="18" height="16" patternUnits="userSpaceOnUse"><rect width="18" height="16" fill="${b}"/><path d="M2,3 l3,6 l3,-6 M10,10 l3,5 l3,-5" fill="none" stroke="${s}" stroke-width="1.1"/></pattern>`;
		case 'metamorphic':
			return `<pattern id="${id}" width="24" height="12" patternUnits="userSpaceOnUse"><rect width="24" height="12" fill="${b}"/><path d="M0,4 Q6,1 12,4 T24,4 M0,10 Q6,7 12,10 T24,10" fill="none" stroke="${s}" stroke-width="0.95"/></pattern>`;
		case 'coal':
			return `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="${b}"/><line x1="0" y1="3" x2="12" y2="3" stroke="#e2e8f0" stroke-width="0.8" stroke-opacity="0.35"/><line x1="0" y1="9" x2="12" y2="9" stroke="#e2e8f0" stroke-width="0.8" stroke-opacity="0.35"/></pattern>`;
		case 'loess':
			return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${b}"/><line x1="4" y1="2" x2="4" y2="8" stroke="${s}" stroke-width="0.9"/><line x1="12" y1="8" x2="12" y2="14" stroke="${s}" stroke-width="0.9"/><circle cx="11" cy="4" r="0.7" fill="${s}"/></pattern>`;
		case 'evaporite':
		case 'salt':
			return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${b}"/><path d="M0,0 L16,16 M16,0 L0,16" stroke="${s}" stroke-width="0.7" stroke-opacity="0.7"/></pattern>`;
		case 'alluvium':
			return `<pattern id="${id}" width="20" height="16" patternUnits="userSpaceOnUse"><rect width="20" height="16" fill="${b}"/><circle cx="4" cy="5" r="1.2" fill="none" stroke="${s}" stroke-width="0.8"/><circle cx="14" cy="12" r="1.1" fill="${s}"/><path d="M12,4 l3,0 l-1.5,2.5 z" fill="${s}"/></pattern>`;
		default:
			return '';
	}
}

const polyD = (pts: [number, number][], x0: number, y0: number, w: number, h: number, close = true) =>
  pts.map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'} ${(x0 + px * w).toFixed(1)} ${(y0 + py * h).toFixed(1)}`).join(' ') + (close ? ' Z' : '');

const arrowTip = (x: number, y: number, ux: number, uy: number, col: string) => {
  const s = 7.5, w = 3.2;
  const bx = x - ux * s, by = y - uy * s;
  const px = -uy * w, py = ux * w;
  return `<polygon points="${x.toFixed(1)},${y.toFixed(1)} ${(bx + px).toFixed(1)},${(by + py).toFixed(1)} ${(bx - px).toFixed(1)},${(by - py).toFixed(1)}" fill="${escSvg(col)}"/>`;
};

const starPts = (r: number) => {
  const out: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.42;
    out.push(`${(rad * Math.cos(a)).toFixed(1)},${(rad * Math.sin(a)).toFixed(1)}`);
  }
  return out.join(' ');
};

function renderBasemapSVG(it: GeoItem, pal: DiagramThemePalette, clipId: string): string {
  const { x, y, w, h } = it;
  const bg = it.color || (it.kind === 'world_plates' ? '#dbeafe' : pal.boxBg);
  const sc = it.stroke || pal.ink;
  const inner: string[] = [];
  if (it.graticule) {
    for (let c = 1; c < 4; c++) {
      const gx = x + (w * c) / 4;
      inner.push(`<line x1="${gx.toFixed(1)}" y1="${y}" x2="${gx.toFixed(1)}" y2="${y + h}" stroke="${escSvg(sc)}" stroke-opacity="0.22" stroke-width="0.8" stroke-dasharray="3,3"/>`);
    }
    for (let r = 1; r < 3; r++) {
      const gy = y + (h * r) / 3;
      inner.push(`<line x1="${x}" y1="${gy.toFixed(1)}" x2="${x + w}" y2="${gy.toFixed(1)}" stroke="${escSvg(sc)}" stroke-opacity="0.22" stroke-width="0.8" stroke-dasharray="3,3"/>`);
    }
  }
  const k = it.kind.toLowerCase();
  if (k === 'china_tectonic') {
    const cn: [number, number][] = [[0.10, 0.36], [0.14, 0.28], [0.22, 0.25], [0.28, 0.14], [0.36, 0.16], [0.42, 0.24], [0.54, 0.25], [0.64, 0.16], [0.72, 0.08], [0.82, 0.08], [0.88, 0.15], [0.90, 0.24], [0.81, 0.29], [0.77, 0.37], [0.73, 0.42], [0.79, 0.48], [0.83, 0.59], [0.80, 0.72], [0.72, 0.82], [0.61, 0.87], [0.53, 0.85], [0.46, 0.90], [0.38, 0.86], [0.34, 0.76], [0.23, 0.71], [0.14, 0.62], [0.09, 0.48]];
    const tw: [number, number][] = [[0.84, 0.73], [0.87, 0.70], [0.86, 0.80], [0.83, 0.79]];
    const hn: [number, number][] = [[0.58, 0.90], [0.62, 0.90], [0.61, 0.95], [0.57, 0.94]];
    inner.push(`<path d="${polyD(cn, x, y, w, h)}" fill="#fef3c7" fill-opacity="0.65" stroke="${escSvg(sc)}" stroke-width="1.3"/>`);
    inner.push(`<path d="${polyD(tw, x, y, w, h)}" fill="#fef3c7" fill-opacity="0.7" stroke="${escSvg(sc)}" stroke-width="1"/>`);
    inner.push(`<path d="${polyD(hn, x, y, w, h)}" fill="#fef3c7" fill-opacity="0.7" stroke="${escSvg(sc)}" stroke-width="1"/>`);
    inner.push(`<path d="${polyD([[0.30, 0.56], [0.40, 0.52], [0.48, 0.45], [0.56, 0.44], [0.62, 0.50], [0.74, 0.43]], x, y, w, h, false)}" fill="none" stroke="#0ea5e9" stroke-width="1.1" stroke-opacity="0.7"/>`);
    inner.push(`<path d="${polyD([[0.24, 0.60], [0.37, 0.68], [0.48, 0.72], [0.60, 0.69], [0.71, 0.64], [0.81, 0.60]], x, y, w, h, false)}" fill="none" stroke="#0ea5e9" stroke-width="1.2" stroke-opacity="0.75"/>`);
    inner.push(`<path d="${polyD([[0.12, 0.61], [0.22, 0.69], [0.33, 0.73], [0.41, 0.71]], x, y, w, h, false)}" fill="none" stroke="#dc2626" stroke-width="1.4" stroke-dasharray="6,3"/>`);
    inner.push(`<path d="${polyD([[0.16, 0.48], [0.30, 0.46], [0.42, 0.44]], x, y, w, h, false)}" fill="none" stroke="#dc2626" stroke-width="1.2"/>`);
    inner.push(`<path d="${polyD([[0.68, 0.68], [0.72, 0.49], [0.76, 0.33], [0.80, 0.21]], x, y, w, h, false)}" fill="none" stroke="#dc2626" stroke-width="1.3"/>`);
    inner.push(`<text x="${(x + w * 0.21).toFixed(1)}" y="${(y + h * 0.41).toFixed(1)}" font-size="10" fill="${escSvg(sc)}" opacity="0.75">塔里木</text>`);
    inner.push(`<text x="${(x + w * 0.21).toFixed(1)}" y="${(y + h * 0.60).toFixed(1)}" font-size="10" fill="${escSvg(sc)}" opacity="0.75">青藏块体</text>`);
    inner.push(`<text x="${(x + w * 0.58).toFixed(1)}" y="${(y + h * 0.39).toFixed(1)}" font-size="10" fill="${escSvg(sc)}" opacity="0.75">华北块体</text>`);
    inner.push(`<text x="${(x + w * 0.56).toFixed(1)}" y="${(y + h * 0.74).toFixed(1)}" font-size="10" fill="${escSvg(sc)}" opacity="0.75">扬子块体</text>`);
  } else if (k === 'world_plates') {
    const polys: [number, number][][] = [
      [[0.10, 0.20], [0.26, 0.16], [0.32, 0.30], [0.24, 0.44], [0.18, 0.42], [0.14, 0.32]],
      [[0.25, 0.50], [0.34, 0.55], [0.36, 0.72], [0.29, 0.87], [0.24, 0.72]],
      [[0.44, 0.17], [0.66, 0.15], [0.86, 0.21], [0.84, 0.42], [0.68, 0.48], [0.52, 0.40], [0.44, 0.33]],
      [[0.45, 0.42], [0.58, 0.44], [0.62, 0.62], [0.54, 0.78], [0.48, 0.62], [0.43, 0.52]],
      [[0.77, 0.62], [0.88, 0.61], [0.90, 0.76], [0.79, 0.77]],
    ];
    polys.forEach((p) => inner.push(`<path d="${polyD(p, x, y, w, h)}" fill="#fde68a" fill-opacity="0.72" stroke="${escSvg(sc)}" stroke-width="0.95"/>`));
    inner.push(`<path d="${polyD([[0.38, 0.10], [0.35, 0.35], [0.40, 0.55], [0.38, 0.85]], x, y, w, h, false)}" fill="none" stroke="#ea580c" stroke-width="1.6"/>`);
    inner.push(`<path d="${polyD([[0.10, 0.26], [0.06, 0.55], [0.16, 0.82]], x, y, w, h, false)}" fill="none" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="5,3"/>`);
    inner.push(`<path d="${polyD([[0.92, 0.35], [0.82, 0.56], [0.92, 0.78]], x, y, w, h, false)}" fill="none" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="5,3"/>`);
    inner.push(`<path d="${polyD([[0.42, 0.39], [0.58, 0.43], [0.72, 0.47], [0.80, 0.54]], x, y, w, h, false)}" fill="none" stroke="#b91c1c" stroke-width="1.5"/>`);
  } else if (k === 'topo_contour') {
    const cx = x + w * 0.52, cy = y + h * 0.48;
    [
      [0.38, 0.34, 800],
      [0.29, 0.25, 1000],
      [0.20, 0.17, 1200],
      [0.11, 0.09, 1400],
    ].forEach(([rxR, ryR, elev], idx) => {
      const rx = w * rxR, ry = h * ryR;
      const d = `M ${(cx - rx).toFixed(1)} ${cy.toFixed(1)} C ${(cx - rx * 0.4).toFixed(1)} ${(cy - ry * 1.1).toFixed(1)}, ${(cx + rx * 0.8).toFixed(1)} ${(cy - ry * 0.95).toFixed(1)}, ${(cx + rx).toFixed(1)} ${(cy + ry * 0.1).toFixed(1)} C ${(cx + rx * 0.6).toFixed(1)} ${(cy + ry * 1.05).toFixed(1)}, ${(cx - rx * 0.7).toFixed(1)} ${(cy + ry * 0.9).toFixed(1)}, ${(cx - rx).toFixed(1)} ${cy.toFixed(1)} Z`;
      inner.push(`<path d="${d}" fill="none" stroke="#92400e" stroke-opacity="0.72" stroke-width="${idx % 2 === 0 ? 1.4 : 0.9}"/>`);
      if (idx % 2 === 0) inner.push(`<text x="${(cx + rx * 0.65).toFixed(1)}" y="${(cy - ry * 0.45).toFixed(1)}" font-size="9" fill="#92400e">${elev}</text>`);
    });
    inner.push(`<polygon points="${cx},${cy - 4} ${cx - 4},${cy + 3} ${cx + 4},${cy + 3}" fill="#b45309"/>`);
    inner.push(`<text x="${(cx + 6).toFixed(1)}" y="${(cy + 3).toFixed(1)}" font-size="10" fill="${escSvg(sc)}">1542 m</text>`);
  } else if (k === 'basin_grid') {
    inner.push(`<path d="M ${x} ${y + h * 0.35} Q ${x + w * 0.5} ${y + h * 0.88} ${x + w} ${y + h * 0.32} L ${x + w} ${y + h} L ${x} ${y + h} Z" fill="#fef3c7" fill-opacity="0.45"/>`);
    inner.push(`<path d="M ${x} ${y + h * 0.35} Q ${x + w * 0.5} ${y + h * 0.88} ${x + w} ${y + h * 0.32}" fill="none" stroke="${escSvg(sc)}" stroke-width="1.2" stroke-opacity="0.5"/>`);
    inner.push(`<path d="M ${x} ${y + h * 0.55} Q ${x + w * 0.5} ${y + h * 0.95} ${x + w} ${y + h * 0.52}" fill="none" stroke="${escSvg(sc)}" stroke-width="1.1" stroke-dasharray="5,3" stroke-opacity="0.45"/>`);
  }

  let frame = '';
  if (it.graticule) {
    const segW = w / 4, segH = h / 3;
    for (let c = 0; c < 4; c++) {
      const fb = c % 2 === 0 ? escSvg(sc) : '#ffffff';
      frame += `<rect x="${(x + c * segW).toFixed(1)}" y="${y}" width="${segW.toFixed(1)}" height="4" fill="${fb}" stroke="${escSvg(sc)}" stroke-width="0.6"/>`;
      frame += `<rect x="${(x + c * segW).toFixed(1)}" y="${(y + h - 4).toFixed(1)}" width="${segW.toFixed(1)}" height="4" fill="${fb}" stroke="${escSvg(sc)}" stroke-width="0.6"/>`;
    }
    for (let r = 0; r < 3; r++) {
      const fb = r % 2 === 0 ? escSvg(sc) : '#ffffff';
      frame += `<rect x="${x}" y="${(y + r * segH).toFixed(1)}" width="4" height="${segH.toFixed(1)}" fill="${fb}" stroke="${escSvg(sc)}" stroke-width="0.6"/>`;
      frame += `<rect x="${(x + w - 4).toFixed(1)}" y="${(y + r * segH).toFixed(1)}" width="4" height="${segH.toFixed(1)}" fill="${fb}" stroke="${escSvg(sc)}" stroke-width="0.6"/>`;
    }
    if (it.spanLon > 0) {
      for (let c = 0; c <= 4; c++) {
        let lon = it.lon0 + (it.spanLon * c) / 4;
        const hem = lon < 0 ? 'W' : 'E';
        if (lon < 0) lon = -lon;
        frame += `<text x="${(x + c * segW).toFixed(1)}" y="${y - 7}" text-anchor="middle" font-size="9" fill="${pal.muted}">${Math.round(lon)}°${hem}</text>`;
      }
    }
    if (it.spanLat > 0) {
      for (let r = 0; r <= 3; r++) {
        let lat = it.lat0 + (it.spanLat * (3 - r)) / 3;
        const hem = lat < 0 ? 'S' : 'N';
        if (lat < 0) lat = -lat;
        frame += `<text x="${x - 6}" y="${(y + r * segH + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="${pal.muted}">${Math.round(lat)}°${hem}</text>`;
      }
    }
  }
  const lbl = it.label ? `<text x="${x + 12}" y="${y + 22}" font-size="11.5" font-weight="600" fill="${escSvg(sc)}" stroke="${pal.bg}" stroke-width="2.4" paint-order="stroke">${formatMathSVG(it.label)}</text>` : '';
  return `<defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath></defs><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${escSvg(bg)}" fill-opacity="${it.opacity}" stroke="${escSvg(sc)}" stroke-width="1.4"/><g clip-path="url(#${clipId})">${inner.join('')}</g>${frame}${lbl}`;
}

function renderGeoLineSVG(it: GeoItem, pal: DiagramThemePalette): string {
  const pts = it.points;
  if (pts.length < 2) return '';
  const k = it.kind.toLowerCase();
  const col =
    it.stroke ||
    (k.includes('fault') || k === 'thrust' || k === 'strike_slip'
      ? '#dc2626'
      : k === 'anticline' || k === 'syncline'
        ? '#7c3aed'
        : k === 'river'
          ? '#0284c7'
          : k === 'contour'
            ? '#92400e'
            : pal.ink);
  const cEsc = escSvg(col);
  let pathD = '';
  if (k === 'unconformity') {
    const wPts: string[] = [`M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(4, Math.round(dist / 7));
      const nx = -(y2 - y1) / Math.max(1, dist), ny = (x2 - x1) / Math.max(1, dist);
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const amp = 3.5 * Math.sin(s * Math.PI * 0.85);
        wPts.push(`L ${(x1 + (x2 - x1) * t + nx * amp).toFixed(1)} ${(y1 + (y2 - y1) * t + ny * amp).toFixed(1)}`);
      }
    }
    pathD = wPts.join(' ');
  } else {
    pathD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  }
  const dash = it.dashed || k === 'inferred' ? ' stroke-dasharray="7,4"' : '';
  const parts: string[] = [`<path d="${pathD}" fill="none" stroke="${cEsc}" stroke-width="${it.sw}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`];
  const sideSign = it.side === 'left' ? -1 : 1;

  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const dx = x2 - x1, dy = y2 - y1;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 12) continue;
    const ux = dx / segLen, uy = dy / segLen;
    const nx = -uy * sideSign, ny = ux * sideSign;
    const count = Math.max(1, Math.floor(segLen / 38));
    for (let c = 1; c <= count; c++) {
      const t = c / (count + 1);
      const mx = x1 + dx * t, my = y1 + dy * t;
      if (k === 'normal_fault') {
        parts.push(`<line x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${(mx + nx * 8).toFixed(1)}" y2="${(my + ny * 8).toFixed(1)}" stroke="${cEsc}" stroke-width="1.5"/>`);
        parts.push(`<circle cx="${(mx + nx * 8).toFixed(1)}" cy="${(my + ny * 8).toFixed(1)}" r="2.2" fill="${cEsc}"/>`);
      } else if (k === 'reverse_fault' || k === 'thrust') {
        const fT = k === 'thrust' ? pal.bg : cEsc;
        parts.push(`<polygon points="${(mx - ux * 5).toFixed(1)},${(my - uy * 5).toFixed(1)} ${(mx + ux * 5).toFixed(1)},${(my + uy * 5).toFixed(1)} ${(mx + nx * 9).toFixed(1)},${(my + ny * 9).toFixed(1)}" fill="${fT}" stroke="${cEsc}" stroke-width="1.2"/>`);
      } else if (k === 'anticline') {
        parts.push(`<line x1="${(mx - nx * 11).toFixed(1)}" y1="${(my - ny * 11).toFixed(1)}" x2="${(mx + nx * 11).toFixed(1)}" y2="${(my + ny * 11).toFixed(1)}" stroke="${cEsc}" stroke-width="1.3"/>`);
        parts.push(arrowTip(mx + nx * 12, my + ny * 12, nx, ny, col), arrowTip(mx - nx * 12, my - ny * 12, -nx, -ny, col));
      } else if (k === 'syncline') {
        parts.push(`<line x1="${(mx - nx * 12).toFixed(1)}" y1="${(my - ny * 12).toFixed(1)}" x2="${(mx - nx * 2).toFixed(1)}" y2="${(my - ny * 2).toFixed(1)}" stroke="${cEsc}" stroke-width="1.3"/>`);
        parts.push(`<line x1="${(mx + nx * 12).toFixed(1)}" y1="${(my + ny * 12).toFixed(1)}" x2="${(mx + nx * 2).toFixed(1)}" y2="${(my + ny * 2).toFixed(1)}" stroke="${cEsc}" stroke-width="1.3"/>`);
        parts.push(arrowTip(mx + nx * 2, my + ny * 2, -nx, -ny, col), arrowTip(mx - nx * 2, my - ny * 2, nx, ny, col));
      } else if (k === 'strike_slip') {
        const ss = it.sense === 'left' ? -1 : 1;
        parts.push(`<line x1="${(mx + nx * 6 - ux * 10 * ss).toFixed(1)}" y1="${(my + ny * 6 - uy * 10 * ss).toFixed(1)}" x2="${(mx + nx * 6 + ux * 10 * ss).toFixed(1)}" y2="${(my + ny * 6 + uy * 10 * ss).toFixed(1)}" stroke="${cEsc}" stroke-width="1.3"/>`);
        parts.push(arrowTip(mx + nx * 6 + ux * 11 * ss, my + ny * 6 + uy * 11 * ss, ux * ss, uy * ss, col));
        parts.push(`<line x1="${(mx - nx * 6 + ux * 10 * ss).toFixed(1)}" y1="${(my - ny * 6 + uy * 10 * ss).toFixed(1)}" x2="${(mx - nx * 6 - ux * 10 * ss).toFixed(1)}" y2="${(my - ny * 6 - uy * 10 * ss).toFixed(1)}" stroke="${cEsc}" stroke-width="1.3"/>`);
        parts.push(arrowTip(mx - nx * 6 - ux * 11 * ss, my - ny * 6 - uy * 11 * ss, -ux * ss, -uy * ss, col));
      }
    }
  }
  if (k === 'section_line') {
    const p0 = pts[0], pn = pts[pts.length - 1];
    parts.push(`<circle cx="${p0[0]}" cy="${p0[1]}" r="3.2" fill="${cEsc}"/><circle cx="${pn[0]}" cy="${pn[1]}" r="3.2" fill="${cEsc}"/>`);
    parts.push(`<text x="${p0[0] - 12}" y="${p0[1] - 6}" font-size="13" font-weight="bold" fill="${cEsc}">A</text>`);
    parts.push(`<text x="${pn[0] + 6}" y="${pn[1] - 6}" font-size="13" font-weight="bold" fill="${cEsc}">A′</text>`);
  }
  if (it.label) {
    const mid = pts.length === 2 ? [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2] : pts[Math.floor(pts.length / 2)];
    parts.push(`<text x="${mid[0].toFixed(1)}" y="${(mid[1] - 9).toFixed(1)}" text-anchor="middle" fill="${cEsc}" stroke="${pal.bg}" stroke-width="3" paint-order="stroke" font-size="12" font-weight="600">${formatMathSVG(it.label)}</text>`);
  }
  return parts.join('');
}

function renderGeoMarkerSVG(it: GeoItem, pal: DiagramThemePalette): string {
  const { x, y, size: s } = it;
  const k = it.kind.toLowerCase();
  const col = it.color || (k === 'volcano' || k === 'earthquake' ? '#dc2626' : k === 'oil_well' ? '#16a34a' : k === 'spring' ? '#0284c7' : k === 'mine' ? '#b45309' : pal.ink);
  const cEsc = escSvg(col);
  let g = '';
  if (k === 'strike_dip') {
    g = `<g transform="translate(${x},${y}) rotate(${it.strike}) scale(${s})"><line x1="0" y1="-13" x2="0" y2="13" stroke="${cEsc}" stroke-width="2"/><line x1="0" y1="0" x2="9" y2="0" stroke="${cEsc}" stroke-width="2"/></g>` + (it.dip > 0 ? `<text x="${x + 11 * s}" y="${y + 4}" font-size="11" fill="${cEsc}">${Math.round(it.dip)}°</text>` : '');
  } else if (k === 'strike_vert') {
    g = `<g transform="translate(${x},${y}) rotate(${it.strike}) scale(${s})"><line x1="0" y1="-13" x2="0" y2="13" stroke="${cEsc}" stroke-width="2"/><line x1="-6" y1="0" x2="6" y2="0" stroke="${cEsc}" stroke-width="2"/></g>`;
  } else if (k === 'strike_horiz') {
    g = `<g transform="translate(${x},${y}) scale(${s})"><circle cx="0" cy="0" r="8" fill="${pal.bg}" stroke="${cEsc}" stroke-width="1.6"/><line x1="-8" y1="0" x2="8" y2="0" stroke="${cEsc}" stroke-width="1.5"/><line x1="0" y1="-8" x2="0" y2="8" stroke="${cEsc}" stroke-width="1.5"/></g>`;
  } else if (k === 'overturned') {
    g = `<g transform="translate(${x},${y}) rotate(${it.strike}) scale(${s})"><line x1="0" y1="-13" x2="0" y2="13" stroke="${cEsc}" stroke-width="2"/><path d="M0,0 C10,-6 12,7 4,6" fill="none" stroke="${cEsc}" stroke-width="1.8"/></g>`;
  } else if (k === 'well') {
    g = `<g transform="translate(${x},${y}) scale(${s})"><circle cx="0" cy="0" r="6.5" fill="${pal.bg}" stroke="${cEsc}" stroke-width="1.6"/><circle cx="0" cy="0" r="2.2" fill="${cEsc}"/></g>`;
  } else if (k === 'oil_well') {
    g = `<g transform="translate(${x},${y}) scale(${s})"><circle cx="0" cy="0" r="7" fill="${pal.bg}" stroke="${cEsc}" stroke-width="1.6"/><circle cx="0" cy="0" r="3.6" fill="${cEsc}"/></g>`;
  } else if (k === 'dry_well') {
    g = `<g transform="translate(${x},${y}) scale(${s})"><circle cx="0" cy="0" r="6" fill="${pal.bg}" stroke="${cEsc}" stroke-width="1.5"/><line x1="-10" y1="0" x2="10" y2="0" stroke="${cEsc}" stroke-width="1.3"/><line x1="0" y1="-10" x2="0" y2="10" stroke="${cEsc}" stroke-width="1.3"/></g>`;
  } else if (k === 'volcano') {
    g = `<g transform="translate(${x},${y}) scale(${s})"><polygon points="0,-11 -10,8 10,8" fill="${cEsc}" stroke="${pal.ink}" stroke-width="1.3"/><path d="M-3,-12 L0,-16 L3,-12" fill="none" stroke="#f59e0b" stroke-width="1.5"/></g>`;
  } else if (k === 'earthquake') {
    g = `<g transform="translate(${x},${y}) scale(${s})"><circle cx="0" cy="0" r="11" fill="none" stroke="${cEsc}" stroke-width="1.1" stroke-opacity="0.5"/><circle cx="0" cy="0" r="6.5" fill="none" stroke="${cEsc}" stroke-width="1.3" stroke-opacity="0.75"/><polygon points="${starPts(5.5)}" fill="${cEsc}" stroke="${pal.bg}" stroke-width="0.8"/></g>`;
  } else if (k === 'beachball') {
    g = `<g transform="translate(${x},${y}) rotate(${it.strike}) scale(${s})"><circle cx="0" cy="0" r="11" fill="${pal.bg}" stroke="${cEsc}" stroke-width="1.4"/><path d="M0,-11 A11,11 0 0,1 11,0 L0,0 Z" fill="${cEsc}"/><path d="M0,11 A11,11 0 0,1 -11,0 L0,0 Z" fill="${cEsc}"/></g>`;
  } else if (k === 'mine') {
    g = `<g transform="translate(${x},${y}) scale(${s})"><line x1="-8" y1="8" x2="8" y2="-8" stroke="${cEsc}" stroke-width="2"/><line x1="-8" y1="-8" x2="8" y2="8" stroke="${cEsc}" stroke-width="2"/><line x1="3" y1="-10" x2="10" y2="-3" stroke="${cEsc}" stroke-width="2.2"/><line x1="-10" y1="-3" x2="-3" y2="-10" stroke="${cEsc}" stroke-width="2.2"/></g>`;
  } else if (k === 'fossil') {
    g = `<g transform="translate(${x},${y}) scale(${s})"><circle cx="0" cy="0" r="8" fill="${pal.bg}" stroke="${cEsc}" stroke-width="1.4"/><path d="M0,0 m-2,0 a2,2 0 1,1 4,0 a3.5,3.5 0 1,1 -7,0 a5,5 0 1,1 9.5,0" fill="none" stroke="${cEsc}" stroke-width="1.2"/></g>`;
  } else if (k === 'sample') {
    g = `<polygon points="${x},${y - 7 * s} ${x + 7 * s},${y} ${x},${y + 7 * s} ${x - 7 * s},${y}" fill="${cEsc}" stroke="${pal.ink}" stroke-width="1.2"/>`;
  } else if (k === 'spring') {
    g = `<g transform="translate(${x},${y}) scale(${s})"><circle cx="0" cy="2" r="4.5" fill="none" stroke="${cEsc}" stroke-width="1.6"/><path d="M0,-2.5 Q5,-10 0,-13" fill="none" stroke="${cEsc}" stroke-width="1.5"/></g>`;
  } else {
    g = `<circle cx="${x}" cy="${y}" r="${6 * s}" fill="${pal.bg}" stroke="${cEsc}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="${2.5 * s}" fill="${cEsc}"/>`;
  }
  const lbl = it.label ? `<text x="${x + 10 * s}" y="${y - 8 * s}" font-size="12" fill="${cEsc}" stroke="${pal.bg}" stroke-width="2.5" paint-order="stroke">${formatMathSVG(it.label)}</text>` : '';
  return g + lbl;
}

export function renderGeoElements(
  doc: GeoDocModel,
  pal: DiagramThemePalette,
): { defs: string; layers: Array<{ id: string; svg: string }> } {
  const defs: string[] = [];
  const layers: Array<{ id: string; svg: string }> = [];
  let patIdx = 0;

  const resolveFill = (litho: string, color: string, stroke: string) => {
    const base = color || geoDefaultFill(litho);
    if (!litho || litho === 'none' || litho === 'solid') return escSvg(base);
    const id = `geo_pat_${patIdx++}`;
    const def = geoLithoPatternDef(id, litho, base, stroke || pal.ink);
    if (def) {
      defs.push(def);
      return `url(#${id})`;
    }
    return escSvg(base);
  };

  doc.items.forEach((it, idx) => {
    const chunks: string[] = [];
    if (it.cmd === 'map_base') {
      chunks.push(renderBasemapSVG(it, pal, `geo_clip_${idx}`));
    } else if (it.cmd === 'map_image' && it.label) {
      chunks.push(`<image x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" href="${escSvg(it.label)}" preserveAspectRatio="none" opacity="${it.opacity}"/>`);
      chunks.push(`<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" fill="none" stroke="${pal.muted}" stroke-width="1"/>`);
    } else if (it.cmd === 'strata_rect') {
      const sc = it.stroke || pal.ink;
      const fill = resolveFill(it.litho, it.color, sc);
      chunks.push(`<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" fill="${fill}" fill-opacity="${it.opacity}" stroke="${escSvg(sc)}" stroke-width="1.3"/>`);
      if (it.label) chunks.push(`<text x="${it.x + it.w / 2}" y="${it.y + it.h / 2}" text-anchor="middle" dominant-baseline="central" fill="${escSvg(sc)}" stroke="${pal.bg}" stroke-width="2.6" paint-order="stroke" font-size="12" font-weight="600">${formatMathSVG(it.label)}</text>`);
    } else if (it.cmd === 'map_poly' && it.points.length >= 3) {
      const sc = it.stroke || pal.ink;
      const fill = resolveFill(it.litho, it.color, sc);
      const pts = it.points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
      const cx = it.points.reduce((s, p) => s + p[0], 0) / it.points.length;
      const cy = it.points.reduce((s, p) => s + p[1], 0) / it.points.length;
      chunks.push(`<polygon points="${pts}" fill="${fill}" fill-opacity="${it.opacity}" stroke="${escSvg(sc)}" stroke-width="${it.sw}" stroke-linejoin="round"/>`);
      if (it.label) chunks.push(`<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${escSvg(sc)}" stroke="${pal.bg}" stroke-width="2.8" paint-order="stroke" font-size="12.5" font-weight="600">${formatMathSVG(it.label)}</text>`);
    } else if (it.cmd === 'geoline') {
      chunks.push(renderGeoLineSVG(it, pal));
    } else if (it.cmd === 'map_marker') {
      chunks.push(renderGeoMarkerSVG(it, pal));
    } else if (it.cmd === 'compass') {
      const r = it.r;
      chunks.push(`<g transform="translate(${it.x},${it.y})"><circle cx="0" cy="0" r="${(r * 0.95).toFixed(1)}" fill="${pal.bg}" fill-opacity="0.88" stroke="${pal.muted}" stroke-width="1"/><polygon points="0,${(-r * 0.78).toFixed(1)} ${(-r * 0.28).toFixed(1)},${(r * 0.52).toFixed(1)} 0,${(r * 0.22).toFixed(1)}" fill="${pal.ink}"/><polygon points="0,${(-r * 0.78).toFixed(1)} ${(r * 0.28).toFixed(1)},${(r * 0.52).toFixed(1)} 0,${(r * 0.22).toFixed(1)}" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="0.9"/><text x="0" y="${(-r - 3).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="bold" fill="${pal.ink}">${formatMathSVG(it.label || 'N')}</text></g>`);
    } else if (it.cmd === 'scalebar') {
      const swSeg = it.w / 4;
      for (let i = 0; i < 4; i++) {
        chunks.push(`<rect x="${(it.x + i * swSeg).toFixed(1)}" y="${it.y}" width="${swSeg.toFixed(1)}" height="6" fill="${i % 2 === 0 ? pal.ink : pal.bg}" stroke="${pal.ink}" stroke-width="0.9"/>`);
      }
      chunks.push(`<text x="${it.x}" y="${it.y - 3}" font-size="10" fill="${pal.muted}">0</text>`);
      chunks.push(`<text x="${it.x + it.w}" y="${it.y - 3}" text-anchor="end" font-size="10.5" font-weight="600" fill="${pal.ink}">${formatMathSVG(it.label || '50 km')}</text>`);
    } else if (it.cmd === 'legend') {
      const entries = (it.itemsRaw
        ? it.itemsRaw.split(';').map((s) => s.trim()).filter(Boolean).map((p) => {
            const [name, kind, col] = p.split(':').map((x) => x.trim());
            return { name, kind, col };
          })
        : [
            { name: '砂岩', kind: 'sandstone', col: '#fde68a' },
            { name: '灰岩', kind: 'limestone', col: '#bae6fd' },
            { name: '正断层', kind: 'normal_fault', col: '#dc2626' },
          ]
      ).filter((e) => e.name && e.kind);
      const boxH = Math.max(it.h, entries.length * 22 + 30);
      chunks.push(`<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${boxH}" rx="6" fill="${pal.boxBg}" fill-opacity="0.92" stroke="${pal.muted}" stroke-width="1.1"/>`);
      chunks.push(`<text x="${it.x + 10}" y="${it.y + 18}" font-size="12" font-weight="bold" fill="${pal.ink}">${formatMathSVG(it.label || '图例 Legend')}</text>`);
      entries.forEach((en, i) => {
        const ey = it.y + 34 + i * 22;
        const col = en.col || geoDefaultFill(en.kind);
        if (en.kind.includes('fault') || ['anticline', 'syncline', 'unconformity', 'contact'].includes(en.kind)) {
          chunks.push(renderGeoLineSVG({ ...it, kind: en.kind, stroke: col, label: '', sw: 1.8, points: [[it.x + 10, ey], [it.x + 42, ey]] }, pal));
        } else if (['volcano', 'earthquake', 'well', 'oil_well', 'strike_dip', 'mine', 'beachball'].includes(en.kind)) {
          chunks.push(renderGeoMarkerSVG({ ...it, kind: en.kind, x: it.x + 25, y: ey, color: col, label: '', size: 0.68, strike: 25, dip: 0 }, pal));
        } else {
          const f = resolveFill(en.kind, col, pal.ink);
          chunks.push(`<rect x="${it.x + 11}" y="${ey - 7}" width="28" height="14" fill="${f}" stroke="${pal.ink}" stroke-width="0.9"/>`);
        }
        chunks.push(`<text x="${it.x + 48}" y="${ey}" dominant-baseline="central" font-size="11.5" fill="${pal.ink}">${formatMathSVG(en.name)}</text>`);
      });
    } else if (it.cmd === 'label') {
      const col = it.color || pal.ink;
      chunks.push(`<text x="${it.x}" y="${it.y}" fill="${escSvg(col)}" stroke="${pal.bg}" stroke-width="2.5" paint-order="stroke" font-size="${it.fs}" font-weight="${it.bold ? 'bold' : 'normal'}">${formatMathSVG(it.label)}</text>`);
    }
    layers.push({ id: it.id, svg: chunks.join('') });
  });

  return { defs: defs.join(''), layers };
}

export function renderGeologySVG(code: string, theme: 'dark' | 'light'): string {
  const pal = getDiagramPalette(theme);
  const doc = parseGeology(code);
  if (doc.items.length === 0 && !code.toLowerCase().includes('canvas')) {
    throw new Error('未识别到地质学绘图语句');
  }
  const { defs, layers } = renderGeoElements(doc, pal);
  const elems = layers.map((l) => l.svg);

  const bg = doc.customBg || pal.bg;
  const topPad = doc.title ? 28 : 0;
  const botPad = doc.caption ? 26 : 0;
  const totalH = doc.canvasH + topPad + botPad;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${doc.canvasW} ${totalH}" width="${doc.canvasW}" height="${totalH}" font-family="Noto Sans SC, sans-serif">${defs ? `<defs>${defs}</defs>` : ''}<rect x="0" y="0" width="${doc.canvasW}" height="${totalH}" fill="${escSvg(bg)}" rx="8"/>${doc.title ? `<text x="${doc.canvasW / 2}" y="22" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${formatMathSVG(doc.title)}</text>` : ''}<g transform="translate(0, ${topPad})">${elems.join('')}</g>${doc.caption ? `<text x="${doc.canvasW / 2}" y="${totalH - 9}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(doc.caption)}</text>` : ''}</svg>`;
}
