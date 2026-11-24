// Instant zero-dependency browser SVG generator for science, engineering, circuit, geometry & 3D math diagrams.

interface Palette {
  bg: string;
  ink: string;
  accent: string;
  muted: string;
  boxBg: string;
}

function getPalette(theme: 'dark' | 'light'): Palette {
  if (theme === 'dark') {
    return { bg: '#0b1e29', ink: '#edf2f5', accent: '#e7c873', muted: '#93aab8', boxBg: '#102a38' };
  }
  return { bg: '#ffffff', ink: '#111827', accent: '#9b7421', muted: '#4b5563', boxBg: '#faf8f2' };
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatMathSVG(raw: string): string {
  return esc(raw.trim()).replace(/([A-Za-z0-9)]+)_(\{[^}]+\}|[A-Za-z0-9]+)/g, (_m, base, sub) => {
    const cleanSub = sub.replace(/^\{|\}$/g, '');
    return `${base}<tspan baseline-shift="sub" font-size="72%">${cleanSub}</tspan>`;
  });
}

function arrowHead(x: number, y: number, ux: number, uy: number, color: string): string {
  const size = 7.5;
  const halfW = 3.4;
  const bx = x - ux * size;
  const by = y - uy * size;
  const px = -uy * halfW;
  const py = ux * halfW;
  return `<polygon points="${x.toFixed(1)},${y.toFixed(1)} ${(bx + px).toFixed(1)},${(by + py).toFixed(1)} ${(bx - px).toFixed(1)},${(by - py).toFixed(1)}" fill="${color}"/>`;
}

function parsePair(s: string): [number, number] | null {
  const clean = s.trim().replace(/^[(\s]+|[)\s]+$/g, '');
  const parts = clean.split(',');
  if (parts.length !== 2) return null;
  const x = Number(parts[0].trim());
  const y = Number(parts[1].trim());
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
}

function drawZigzag(x1: number, y1: number, x2: number, y2: number, peaks: number, amp: number, color: string): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  if (L < 10) return '';
  const ux = dx / L;
  const uy = dy / L;
  const px = -uy;
  const py = ux;
  const lead = L * 0.2;
  const body = L * 0.6;
  const pts: string[] = [`${x1.toFixed(1)},${y1.toFixed(1)}`, `${(x1 + ux * lead).toFixed(1)},${(y1 + uy * lead).toFixed(1)}`];
  const steps = peaks * 2;
  for (let i = 1; i < steps; i++) {
    const t = lead + (body * i) / steps;
    const sign = i % 2 === 0 ? -1 : 1;
    pts.push(`${(x1 + ux * t + px * amp * sign).toFixed(1)},${(y1 + uy * t + py * amp * sign).toFixed(1)}`);
  }
  pts.push(`${(x2 - ux * lead).toFixed(1)},${(y2 - uy * lead).toFixed(1)}`, `${x2.toFixed(1)},${y2.toFixed(1)}`);
  return `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>`;
}

function drawCoils(x1: number, y1: number, x2: number, y2: number, turns: number, r: number, color: string): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  if (L < 10) return '';
  const ux = dx / L;
  const uy = dy / L;
  const lead = L * 0.22;
  const body = L * 0.56;
  const step = body / turns;
  const sx = x1 + ux * lead;
  const sy = y1 + uy * lead;
  const ex = x2 - ux * lead;
  const ey = y2 - uy * lead;
  let d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${sx.toFixed(1)} ${sy.toFixed(1)} `;
  for (let i = 0; i < turns; i++) {
    const nx = sx + ux * step * (i + 1);
    const ny = sy + uy * step * (i + 1);
    const cx = sx + ux * step * (i + 0.5) - uy * r * 1.8;
    const cy = sy + uy * step * (i + 0.5) + ux * r * 1.8;
    d += `Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${nx.toFixed(1)} ${ny.toFixed(1)} `;
  }
  d += `L ${ex.toFixed(1)} ${ey.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.8"/>`;
}

function drawCapacitor(x1: number, y1: number, x2: number, y2: number, color: string): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  if (L < 10) return '';
  const ux = dx / L;
  const uy = dy / L;
  const px = -uy * 13;
  const py = ux * 13;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const gap = 4.5;
  const p1x = mx - ux * gap;
  const p1y = my - uy * gap;
  const p2x = mx + ux * gap;
  const p2y = my + uy * gap;
  return (
    `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${p1x.toFixed(1)}" y2="${p1y.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
    `<line x1="${(p1x - px).toFixed(1)}" y1="${(p1y - py).toFixed(1)}" x2="${(p1x + px).toFixed(1)}" y2="${(p1y + py).toFixed(1)}" stroke="${color}" stroke-width="2.2"/>` +
    `<line x1="${(p2x - px).toFixed(1)}" y1="${(p2y - py).toFixed(1)}" x2="${(p2x + px).toFixed(1)}" y2="${(p2y + py).toFixed(1)}" stroke="${color}" stroke-width="2.2"/>` +
    `<line x1="${p2x.toFixed(1)}" y1="${p2y.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`
  );
}

function drawDamper(x1: number, y1: number, x2: number, y2: number, color: string): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  if (L < 10) return '';
  const ux = dx / L;
  const uy = dy / L;
  const px = -uy;
  const py = ux;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const halfW = 16;
  const cylH = 20;
  const cTopX = mx - ux * cylH * 0.45;
  const cTopY = my - uy * cylH * 0.45;
  const cBotX = mx + ux * cylH * 0.75;
  const cBotY = my + uy * cylH * 0.75;
  return (
    `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${mx.toFixed(1)}" y2="${my.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
    `<line x1="${(mx - px * 10).toFixed(1)}" y1="${(my - py * 10).toFixed(1)}" x2="${(mx + px * 10).toFixed(1)}" y2="${(my + py * 10).toFixed(1)}" stroke="${color}" stroke-width="2.2"/>` +
    `<polyline points="${(cTopX - px * halfW).toFixed(1)},${(cTopY - py * halfW).toFixed(1)} ${(cBotX - px * halfW).toFixed(1)},${(cBotY - py * halfW).toFixed(1)} ${(cBotX + px * halfW).toFixed(1)},${(cBotY + py * halfW).toFixed(1)} ${(cTopX + px * halfW).toFixed(1)},${(cTopY + py * halfW).toFixed(1)}" fill="none" stroke="${color}" stroke-width="2"/>` +
    `<line x1="${cBotX.toFixed(1)}" y1="${cBotY.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`
  );
}

function drawResistorBox(x1: number, y1: number, x2: number, y2: number, boxBg: string, color: string): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  if (L < 10) return '';
  const ux = dx / L;
  const uy = dy / L;
  const px = -uy * 8.5;
  const py = ux * 8.5;
  let bodyLen = Math.min(54, Math.max(26, L * 0.44));
  if (bodyLen > L - 10) bodyLen = L * 0.65;
  const lead = (L - bodyLen) / 2;
  const sx = x1 + ux * lead;
  const sy = y1 + uy * lead;
  const ex = x2 - ux * lead;
  const ey = y2 - uy * lead;
  return (
    `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
    `<polygon points="${(sx - px).toFixed(1)},${(sy - py).toFixed(1)} ${(ex - px).toFixed(1)},${(ey - py).toFixed(1)} ${(ex + px).toFixed(1)},${(ey + py).toFixed(1)} ${(sx + px).toFixed(1)},${(sy + py).toFixed(1)}" fill="${boxBg}" stroke="${color}" stroke-width="2" stroke-linejoin="miter"/>` +
    `<line x1="${ex.toFixed(1)}" y1="${ey.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`
  );
}

function drawDiode(x1: number, y1: number, x2: number, y2: number, boxBg: string, color: string): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  if (L < 10) return '';
  const ux = dx / L;
  const uy = dy / L;
  const px = -uy * 10;
  const py = ux * 10;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const ax = mx - ux * 9;
  const ay = my - uy * 9;
  const kx = mx + ux * 9;
  const ky = my + uy * 9;
  return (
    `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
    `<polygon points="${(ax - px).toFixed(1)},${(ay - py).toFixed(1)} ${(ax + px).toFixed(1)},${(ay + py).toFixed(1)} ${kx.toFixed(1)},${ky.toFixed(1)}" fill="${boxBg}" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>` +
    `<line x1="${(kx - px).toFixed(1)}" y1="${(ky - py).toFixed(1)}" x2="${(kx + px).toFixed(1)}" y2="${(ky + py).toFixed(1)}" stroke="${color}" stroke-width="2.2"/>` +
    `<line x1="${kx.toFixed(1)}" y1="${ky.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`
  );
}

function drawSwitch(x1: number, y1: number, x2: number, y2: number, bg: string, color: string, closed: boolean): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  if (L < 12) return '';
  const ux = dx / L;
  const uy = dy / L;
  const px = -uy;
  const py = ux;
  const gap = Math.min(34, L * 0.42);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const sx = mx - ux * (gap / 2);
  const sy = my - uy * (gap / 2);
  const ex = mx + ux * (gap / 2);
  const ey = my + uy * (gap / 2);
  const bx = closed ? ex : sx + ux * (gap * 0.92) - px * (gap * 0.45);
  const by = closed ? ey : sy + uy * (gap * 0.92) - py * (gap * 0.45);
  return (
    `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
    `<line x1="${ex.toFixed(1)}" y1="${ey.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
    `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${color}" stroke-width="2"/>` +
    `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="3" fill="${bg}" stroke="${color}" stroke-width="1.6"/>` +
    `<circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="3" fill="${bg}" stroke="${color}" stroke-width="1.6"/>`
  );
}

function renderSFG(code: string, theme: 'dark' | 'light'): string {
  const pal = getPalette(theme);
  let title = '';
  let caption = '';
  const nodes: string[] = [];
  const nodeSet = new Set<string>();
  const edges: { from: string; to: string; label: string; side: string }[] = [];
  const addNode = (n: string) => {
    const t = n.trim();
    if (t && !nodeSet.has(t)) {
      nodeSet.add(t);
      nodes.push(t);
    }
  };
  for (const raw of code.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    if (line.toLowerCase().startsWith('title:')) {
      title = line.slice(6).trim();
      continue;
    }
    if (line.toLowerCase().startsWith('caption:')) {
      caption = line.slice(8).trim();
      continue;
    }
    if (line.toLowerCase().startsWith('footer:')) {
      caption = line.slice(7).trim();
      continue;
    }
    if (line.toLowerCase().startsWith('nodes:')) {
      line.slice(6).split(',').forEach(addNode);
      continue;
    }
    const idx = line.indexOf('->');
    if (idx > 0) {
      const from = line.slice(0, idx).trim();
      const rest = line.slice(idx + 2).trim();
      let to = rest;
      let label = '1';
      let side = 'auto';
      const cIdx = rest.indexOf(':');
      if (cIdx >= 0) {
        to = rest.slice(0, cIdx).trim();
        const after = rest.slice(cIdx + 1).trim();
        const pIdx = after.indexOf('|');
        if (pIdx >= 0) {
          label = after.slice(0, pIdx).trim();
          side = after.slice(pIdx + 1).trim().toLowerCase();
        } else {
          label = after;
        }
      }
      addNode(from);
      addNode(to);
      edges.push({ from, to, label, side });
    }
  }
  if (nodes.length < 2) throw new Error('信号流图至少需要 2 个节点');

  const nodeIdx = new Map(nodes.map((n, i) => [n, i]));
  const step = 96;
  const marginX = 58;
  let maxTopSpan = 1;
  let maxBotSpan = 1;
  for (const e of edges) {
    const i1 = nodeIdx.get(e.from)!;
    const i2 = nodeIdx.get(e.to)!;
    const span = Math.abs(i2 - i1);
    let side = e.side;
    if (side === 'auto') side = i2 < i1 ? 'bottom' : span > 1 ? 'top' : 'line';
    if (side === 'top' && span > maxTopSpan) maxTopSpan = span;
    if (side === 'bottom' && span > maxBotSpan) maxBotSpan = span;
  }

  let topSpace = 54 + maxTopSpan * 22;
  if (title) topSpace += 24;
  let botSpace = 54 + maxBotSpan * 22;
  if (caption) botSpace += 24;
  const baseY = topSpace;
  const w = marginX * 2 + (nodes.length - 1) * step;
  const h = baseY + botSpace;

  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Times New Roman, Noto Serif SC, serif">`,
    `<rect width="100%" height="100%" fill="${pal.bg}" rx="8"/>`,
  ];
  if (title) out.push(`<text x="${w / 2}" y="26" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${esc(title)}</text>`);

  for (const e of edges) {
    const i1 = nodeIdx.get(e.from)!;
    const i2 = nodeIdx.get(e.to)!;
    const x1 = marginX + i1 * step;
    const x2 = marginX + i2 * step;
    const span = Math.abs(i2 - i1);
    let side = e.side;
    if (side === 'auto') side = i2 < i1 ? 'bottom' : span > 1 ? 'top' : 'line';

    if (side === 'line' && span === 1) {
      out.push(`<line x1="${x1}" y1="${baseY}" x2="${x2}" y2="${baseY}" stroke="${pal.ink}" stroke-width="1.6"/>`);
      const midX = (x1 + x2) / 2;
      out.push(arrowHead(midX, baseY, x2 < x1 ? -1 : 1, 0, pal.ink));
      out.push(`<text x="${midX}" y="${baseY - 10}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(e.label)}</text>`);
    } else if (span === 0) {
      const arcH = 44;
      const ctrlY = side === 'bottom' ? baseY + arcH : baseY - arcH;
      out.push(`<path d="M ${x1} ${baseY} C ${x1 - 28} ${ctrlY}, ${x1 + 28} ${ctrlY}, ${x1} ${baseY}" fill="none" stroke="${pal.ink}" stroke-width="1.6"/>`);
      const ly = side === 'bottom' ? baseY + arcH * 0.95 : baseY - arcH * 0.85;
      out.push(`<text x="${x1}" y="${ly}" text-anchor="middle" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(e.label)}</text>`);
    } else {
      const sign = side === 'bottom' ? 1 : -1;
      const arcH = 34 + span * 24;
      const midX = (x1 + x2) / 2;
      const ctrlY = baseY + sign * arcH;
      out.push(`<path d="M ${x1} ${baseY} Q ${midX} ${ctrlY} ${x2} ${baseY}" fill="none" stroke="${pal.ink}" stroke-width="1.6"/>`);
      const peakY = 0.5 * baseY + 0.5 * ctrlY;
      out.push(arrowHead(midX, peakY, x2 < x1 ? -1 : 1, 0, pal.ink));
      out.push(`<text x="${midX}" y="${sign > 0 ? peakY + 17 : peakY - 9}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(e.label)}</text>`);
    }
  }

  nodes.forEach((n, i) => {
    const x = marginX + i * step;
    out.push(`<circle cx="${x}" cy="${baseY}" r="4.5" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
    const ly = i > 0 && i < nodes.length - 1 ? baseY + 18 : baseY - 14;
    out.push(`<text x="${x}" y="${ly}" text-anchor="middle" fill="${pal.muted}" font-size="13" font-style="italic">${formatMathSVG(n)}</text>`);
  });

  if (caption) out.push(`<text x="${w / 2}" y="${h - 10}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${esc(caption)}</text>`);
  out.push('</svg>');
  return out.join('');
}

function renderBlock(code: string, theme: 'dark' | 'light'): string {
  const pal = getPalette(theme);
  let title = '';
  let caption = '';
  const nodes = new Map<string, { id: string; kind: string; label: string; col: number; row: number }>();
  const order: string[] = [];
  const conns: { from: string; to: string; label: string; sign: string }[] = [];
  let autoCol = 0;

  const ensure = (id: string, kind: string, label: string, col: number, row: number) => {
    if (!nodes.has(id)) {
      nodes.set(id, { id, kind, label, col, row });
      order.push(id);
    }
  };

  for (const raw of code.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    if (line.toLowerCase().startsWith('title:')) {
      title = line.slice(6).trim();
      continue;
    }
    if (line.toLowerCase().startsWith('caption:')) {
      caption = line.slice(8).trim();
      continue;
    }
    if (line.toLowerCase().startsWith('footer:')) {
      caption = line.slice(7).trim();
      continue;
    }
    if (!line.includes('->') && line.includes(':')) {
      const idx = line.indexOf(':');
      const id = line.slice(0, idx).trim();
      let spec = line.slice(idx + 1).trim();
      let col = autoCol;
      let row = 0;
      const atIdx = spec.indexOf('@(');
      if (atIdx >= 0) {
        const pair = parsePair(spec.slice(atIdx + 1));
        if (pair) {
          col = pair[0];
          row = pair[1];
        }
        spec = spec.slice(0, atIdx).trim();
      } else {
        autoCol += 1;
      }
      const spIdx = spec.indexOf(' ');
      const first = (spIdx >= 0 ? spec.slice(0, spIdx) : spec).toLowerCase();
      let kind = 'box';
      let label = spec || id;
      if (['sum', 'io', 'dot', 'box'].includes(first)) {
        kind = first;
        label = spIdx >= 0 ? spec.slice(spIdx + 1).trim() : first === 'sum' || first === 'dot' ? '' : id;
      }
      ensure(id, kind, label, col, row);
      continue;
    }
    const idx = line.indexOf('->');
    if (idx > 0) {
      const from = line.slice(0, idx).trim();
      let rest = line.slice(idx + 2).trim();
      let sign = '';
      let label = '';
      const pIdx = rest.indexOf('|');
      if (pIdx >= 0) {
        sign = rest.slice(pIdx + 1).trim();
        rest = rest.slice(0, pIdx).trim();
      }
      let to = rest;
      const cIdx = rest.indexOf(':');
      if (cIdx >= 0) {
        to = rest.slice(0, cIdx).trim();
        label = rest.slice(cIdx + 1).trim();
      }
      if (!nodes.has(from)) { ensure(from, 'box', from, autoCol, 0); autoCol += 1; }
      if (!nodes.has(to)) { ensure(to, 'box', to, autoCol, 0); autoCol += 1; }
      conns.push({ from, to, label, sign });
    }
  }
  if (nodes.size === 0) throw new Error('方框图为空');

  let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
  for (const n of nodes.values()) {
    minC = Math.min(minC, n.col);
    maxC = Math.max(maxC, n.col);
    minR = Math.min(minR, n.row);
    maxR = Math.max(maxR, n.row);
  }
  const cellW = 102, cellH = 74, padX = 58;
  const padY = title ? 68 : 48;
  const pos = (n: { col: number; row: number }): [number, number] => [padX + (n.col - minC) * cellW, padY + (n.row - minR) * cellH];
  const w = padX * 2 + (maxC - minC) * cellW;
  const h = padY + 46 + (maxR - minR) * cellH + (caption ? 24 : 0);
  const port = (kind: string): [number, number] => (kind === 'sum' ? [13, 13] : kind === 'dot' ? [3, 3] : kind === 'io' ? [10, 10] : [28, 17]);

  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Times New Roman, Noto Serif SC, sans-serif">`,
    `<rect width="100%" height="100%" fill="${pal.bg}" rx="8"/>`,
  ];
  if (title) out.push(`<text x="${w / 2}" y="25" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${esc(title)}</text>`);

  for (const c of conns) {
    const a = nodes.get(c.from)!;
    const b = nodes.get(c.to)!;
    const [ax, ay] = pos(a);
    const [bx, by] = pos(b);
    const [arx, ary] = port(a.kind);
    const [brx, bry] = port(b.kind);
    let sx = ax, sy = ay, ex = bx, ey = by, dx = 1, dy = 0;

    if (Math.abs(ay - by) < 1e-3) {
      dx = bx >= ax ? 1 : -1;
      sx = ax + dx * arx;
      ex = bx - dx * brx;
      out.push(`<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${pal.ink}" stroke-width="1.6"/>`);
    } else if (Math.abs(ax - bx) < 1e-3) {
      dx = 0;
      dy = by >= ay ? 1 : -1;
      sy = ay + dy * ary;
      ey = by - dy * bry;
      out.push(`<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${pal.ink}" stroke-width="1.6"/>`);
    } else if (a.kind === 'dot') {
      dx = bx >= ax ? 1 : -1;
      ex = bx - dx * brx;
      out.push(`<polyline points="${sx},${sy} ${sx},${ey} ${ex},${ey}" fill="none" stroke="${pal.ink}" stroke-width="1.6"/>`);
    } else {
      sx = ax + (bx >= ax ? arx : -arx);
      dx = 0;
      dy = by >= ay ? 1 : -1;
      ey = by - dy * bry;
      out.push(`<polyline points="${sx},${sy} ${ex},${sy} ${ex},${ey}" fill="none" stroke="${pal.ink}" stroke-width="1.6"/>`);
    }
    out.push(arrowHead(ex, ey, dx, dy, pal.ink));
    if (c.sign) {
      const lx = ex - dx * 12 + dy * 11;
      const ly = dx !== 0 ? ey - 9 : ey - dy * 10 - dx * 11 + 4;
      out.push(`<text x="${lx}" y="${ly}" text-anchor="middle" fill="${pal.ink}" font-size="13" font-weight="bold">${esc(c.sign)}</text>`);
    }
    if (c.label) {
      out.push(`<text x="${(sx + ex) / 2}" y="${(sy + ey) / 2 - 7}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(c.label)}</text>`);
    }
  }

  for (const id of order) {
    const n = nodes.get(id)!;
    const [x, y] = pos(n);
    if (n.kind === 'box') {
      out.push(`<rect x="${x - 28}" y="${y - 17}" width="56" height="34" rx="2" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
      out.push(`<text x="${x}" y="${y + 5}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(n.label)}</text>`);
    } else if (n.kind === 'sum') {
      out.push(`<circle cx="${x}" cy="${y}" r="13" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
      const r = 9.2;
      out.push(`<line x1="${x - r}" y1="${y - r}" x2="${x + r}" y2="${y + r}" stroke="${pal.ink}" stroke-width="1.3"/>`);
      out.push(`<line x1="${x - r}" y1="${y + r}" x2="${x + r}" y2="${y - r}" stroke="${pal.ink}" stroke-width="1.3"/>`);
    } else if (n.kind === 'dot') {
      out.push(`<circle cx="${x}" cy="${y}" r="3.2" fill="${pal.ink}"/>`);
    } else if (n.kind === 'io') {
      out.push(`<text x="${x}" y="${y + 5}" text-anchor="middle" fill="${pal.ink}" font-size="14.5" font-style="italic" font-weight="bold">${formatMathSVG(n.label)}</text>`);
    }
  }

  if (caption) out.push(`<text x="${w / 2}" y="${h - 10}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${esc(caption)}</text>`);
  out.push('</svg>');
  return out.join('');
}

function renderMechanicsCircuit(code: string, theme: 'dark' | 'light'): string {
  const pal = getPalette(theme);
  let title = '';
  let caption = '';
  const elems: string[] = [];
  let hasBounds = false;
  let minX = 0, maxX = 240, minY = 0, maxY = 140;
  const expand = (x: number, y: number) => {
    if (!hasBounds) {
      minX = x - 48;
      maxX = x + 48;
      minY = y - 42;
      maxY = y + 42;
      hasBounds = true;
      return;
    }
    minX = Math.min(minX, x - 48);
    maxX = Math.max(maxX, x + 48);
    minY = Math.min(minY, y - 42);
    maxY = Math.max(maxY, y + 42);
  };

  for (const raw of code.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    if (line.toLowerCase().startsWith('title:')) { title = line.slice(6).trim(); continue; }
    if (line.toLowerCase().startsWith('caption:')) { caption = line.slice(8).trim(); continue; }
    if (line.toLowerCase().startsWith('footer:')) { caption = line.slice(7).trim(); continue; }
    const m = /^(\S+)\s+([\s\S]+)$/.exec(line);
    if (!m) continue;
    const cmd = m[1].toLowerCase();
    let rest = m[2].trim();
    let label = '';
    const flags = new Set<string>();
    const cIdx = rest.indexOf(':');
    if (cIdx >= 0) {
      const right = rest.slice(cIdx + 1).trim();
      rest = rest.slice(0, cIdx).trim();
      const segs = right.split('|');
      label = segs[0].trim();
      segs.slice(1).forEach((s) => { const f = s.trim().toLowerCase(); if (f) flags.add(f); });
    } else if (rest.includes('|')) {
      const pIdx = rest.indexOf('|');
      const segs = rest.slice(pIdx + 1).split('|');
      rest = rest.slice(0, pIdx).trim();
      segs.forEach((s) => { const f = s.trim().toLowerCase(); if (f) flags.add(f); });
    }

    if (cmd === 'ceiling' || cmd === 'ground') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        elems.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="2.2"/>`);
        const td = cmd === 'ground' ? 8 : -8;
        for (let hx = Math.min(x1, x2) + 4; hx <= Math.max(x1, x2) - 4; hx += 10) {
          elems.push(`<line x1="${hx}" y1="${y1}" x2="${hx - 6}" y2="${y1 + td}" stroke="${pal.ink}" stroke-width="1.3"/>`);
        }
      }
    } else if (cmd === 'spring' || cmd === 'resistor' || cmd === 'rbox' || cmd === 'resistor_box') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        const useBox = cmd === 'rbox' || cmd === 'resistor_box' || flags.has('box') || flags.has('rect');
        elems.push(useBox ? drawResistorBox(x1, y1, x2, y2, pal.boxBg, pal.ink) : drawZigzag(x1, y1, x2, y2, 7, 10, pal.ink));
        if (label) {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          elems.push(Math.abs(x2 - x1) < Math.abs(y2 - y1)
            ? `<text x="${mx + 16}" y="${my + 5}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
            : `<text x="${mx}" y="${my - 16}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'inductor') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        elems.push(drawCoils(x1, y1, x2, y2, 4, 8, pal.ink));
        if (label) {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          elems.push(Math.abs(x2 - x1) < Math.abs(y2 - y1)
            ? `<text x="${mx + 16}" y="${my + 5}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
            : `<text x="${mx}" y="${my - 14}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'capacitor') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        elems.push(drawCapacitor(x1, y1, x2, y2, pal.ink));
        if (label) {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          elems.push(Math.abs(x2 - x1) < Math.abs(y2 - y1)
            ? `<text x="${mx + 16}" y="${my + 5}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
            : `<text x="${mx}" y="${my - 18}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'diode') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        elems.push(drawDiode(x1, y1, x2, y2, pal.boxBg, pal.ink));
        if (label) {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          elems.push(Math.abs(x2 - x1) < Math.abs(y2 - y1)
            ? `<text x="${mx + 16}" y="${my + 5}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
            : `<text x="${mx}" y="${my - 16}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'switch') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        elems.push(drawSwitch(x1, y1, x2, y2, pal.bg, pal.ink, flags.has('closed')));
        if (label) elems.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 16}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    } else if (cmd === 'damper') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        elems.push(drawDamper(x1, y1, x2, y2, pal.ink));
        if (label) elems.push(`<text x="${(x1 + x2) / 2 - 24}" y="${(y1 + y2) / 2 + 5}" text-anchor="end" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    } else if (cmd === 'mass' || cmd === 'network' || cmd === 'box' || cmd === 'rect') {
      const op = rest.indexOf('('), cp = rest.indexOf(')');
      if (op >= 0 && cp > op) {
        const c = parsePair(rest.slice(op, cp + 1));
        const dims = rest.slice(cp + 1).trim().split(/\s+/);
        const mw = Number(dims[0]) || 76, mh = Number(dims[1]) || 40;
        if (c) {
          expand(c[0] - mw / 2, c[1] - mh / 2); expand(c[0] + mw / 2, c[1] + mh / 2);
          const rx = flags.has('round') ? '8' : '2';
          const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
          elems.push(`<rect x="${c[0] - mw / 2}" y="${c[1] - mh / 2}" width="${mw}" height="${mh}" rx="${rx}" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="2"${dash}/>`);
          if (label) elems.push(`<text x="${c[0]}" y="${c[1] + 5}" text-anchor="middle" fill="${pal.ink}" font-size="15" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'circle') {
      const op = rest.indexOf('('), cp = rest.indexOf(')');
      if (op >= 0 && cp > op) {
        const c = parsePair(rest.slice(op, cp + 1));
        const rad = Number(rest.slice(cp + 1).trim().split(/\s+/)[0]) || 18;
        if (c) {
          expand(c[0] - rad, c[1] - rad); expand(c[0] + rad, c[1] + rad);
          const fillCol = flags.has('fill') ? pal.boxBg : 'none';
          const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
          elems.push(`<circle cx="${c[0]}" cy="${c[1]}" r="${rad}" fill="${fillCol}" stroke="${pal.ink}" stroke-width="1.8"${dash}/>`);
          if (label) elems.push(`<text x="${c[0]}" y="${c[1] + 5}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'wire' || cmd === 'line') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        const sw = flags.has('thick') ? 2.6 : 1.8;
        const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
        elems.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="${sw}"${dash}/>`);
        if (label) elems.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 7}" text-anchor="middle" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    } else if (cmd === 'polyline') {
      const pts = rest.split('->').map(parsePair).filter((p): p is [number, number] => !!p);
      if (pts.length >= 2) {
        pts.forEach(([x, y]) => expand(x, y));
        const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
        elems.push(`<polyline points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="none" stroke="${pal.ink}" stroke-width="1.8" stroke-linejoin="round"${dash}/>`);
        const last = pts[pts.length - 1];
        const prev = pts[pts.length - 2];
        if (flags.has('arrow')) {
          const dist = Math.hypot(last[0] - prev[0], last[1] - prev[1]);
          if (dist > 0) elems.push(arrowHead(last[0], last[1], (last[0] - prev[0]) / dist, (last[1] - prev[1]) / dist, pal.ink));
        }
        if (label) elems.push(`<text x="${last[0] + 10}" y="${last[1] - 8}" text-anchor="middle" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    } else if (cmd === 'arrow' || cmd === 'force' || cmd === 'disp') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        if (cmd === 'disp') elems.push(`<line x1="${x1 - 10}" y1="${y1}" x2="${x1 + 10}" y2="${y1}" stroke="${pal.ink}" stroke-width="1.6"/>`);
        const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
        elems.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="1.6"${dash}/>`);
        const dx = x2 - x1, dy = y2 - y1;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) {
          elems.push(arrowHead(x2, y2, dx / dist, dy / dist, pal.ink));
          if (flags.has('both')) elems.push(arrowHead(x1, y1, -dx / dist, -dy / dist, pal.ink));
        }
        if (label) {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          if (Math.abs(dx) >= Math.abs(dy)) {
            elems.push(`<text x="${mx}" y="${my - 8}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
          } else if (flags.has('left') || x1 < 130) {
            elems.push(`<text x="${mx - 12}" y="${my + 5}" text-anchor="end" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
          } else {
            elems.push(`<text x="${mx + 12}" y="${my + 5}" text-anchor="start" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
          }
        }
      }
    } else if (cmd === 'iarrow' || cmd === 'current_arrow') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        elems.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="1.6"/>`);
        const dx = x2 - x1, dy = y2 - y1;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) elems.push(arrowHead(x2, y2, dx / dist, dy / dist, pal.ink));
        if (label) {
          if (flags.has('top')) {
            elems.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 7}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
          } else if (flags.has('bottom')) {
            elems.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 + 17}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
          } else if (Math.abs(dx) >= Math.abs(dy)) {
            const anchor = dx < 0 ? 'end' : 'start';
            const lx = dx < 0 ? x2 - 7 : x2 + 7;
            expand(lx, y2);
            elems.push(`<text x="${lx}" y="${y2 + 4}" text-anchor="${anchor}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
          } else {
            elems.push(`<text x="${x2 + 10}" y="${(y1 + y2) / 2 + 4}" text-anchor="start" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
          }
        }
      }
    } else if (cmd === 'vbar' || cmd === 'uarrow' || cmd === 'dimarrow') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        const dx = x2 - x1, dy = y2 - y1;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) {
          const ux = dx / dist, uy = dy / dist;
          const px = -uy * 10, py = ux * 10;
          elems.push(`<line x1="${x1 - px}" y1="${y1 - py}" x2="${x1 + px}" y2="${y1 + py}" stroke="${pal.ink}" stroke-width="1.4"/>`);
          elems.push(`<line x1="${x2 - px}" y1="${y2 - py}" x2="${x2 + px}" y2="${y2 + py}" stroke="${pal.ink}" stroke-width="1.4"/>`);
          elems.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="1.5"/>`);
          elems.push(arrowHead(x1, y1, -ux, -uy, pal.ink));
          elems.push(arrowHead(x2, y2, ux, uy, pal.ink));
        }
        if (label) {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          elems.push(Math.abs(dx) >= Math.abs(dy)
            ? `<text x="${mx}" y="${my - 6}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
            : `<text x="${mx + 8}" y="${my + 4}" text-anchor="start" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'polarity') {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        const [[x1, y1], [x2, y2]] = [pts[0], pts[1]];
        expand(x1, y1); expand(x2, y2);
        elems.push(`<text x="${x1}" y="${y1 + 4}" text-anchor="middle" fill="${pal.ink}" font-size="13" font-weight="bold">+</text>`);
        elems.push(`<text x="${x2}" y="${y2 + 4}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-weight="bold">−</text>`);
        if (label) elems.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 + 4}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    } else if (cmd === 'voltage' || cmd === 'ac_source') {
      const c = parsePair(rest);
      if (c) {
        const [cx, cy] = c;
        expand(cx - 24, cy - 16); expand(cx + 24, cy + 16);
        elems.push(`<circle cx="${cx}" cy="${cy}" r="15" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
        elems.push(cmd === 'ac_source'
          ? `<path d="M ${cx - 8} ${cy} Q ${cx - 4} ${cy - 7} ${cx} ${cy} T ${cx + 8} ${cy}" fill="none" stroke="${pal.ink}" stroke-width="1.5"/>`
          : `<text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="${pal.ink}" font-size="12" font-weight="bold">+</text><text x="${cx}" y="${cy + 11}" text-anchor="middle" fill="${pal.ink}" font-size="13" font-weight="bold">−</text>`);
        if (label) elems.push(`<text x="${cx - 22}" y="${cy + 5}" text-anchor="end" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    } else if (cmd === 'current' || cmd === 'csource') {
      const c = parsePair(rest);
      if (c) {
        const [cx, cy] = c;
        expand(cx - 24, cy - 16); expand(cx + 24, cy + 16);
        elems.push(`<circle cx="${cx}" cy="${cy}" r="15" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
        if (flags.has('down')) {
          elems.push(`<line x1="${cx}" y1="${cy - 8}" x2="${cx}" y2="${cy + 8}" stroke="${pal.ink}" stroke-width="1.6"/>`);
          elems.push(arrowHead(cx, cy + 9, 0, 1, pal.ink));
        } else if (flags.has('left')) {
          elems.push(`<line x1="${cx + 8}" y1="${cy}" x2="${cx - 8}" y2="${cy}" stroke="${pal.ink}" stroke-width="1.6"/>`);
          elems.push(arrowHead(cx - 9, cy, -1, 0, pal.ink));
        } else if (flags.has('right')) {
          elems.push(`<line x1="${cx - 8}" y1="${cy}" x2="${cx + 8}" y2="${cy}" stroke="${pal.ink}" stroke-width="1.6"/>`);
          elems.push(arrowHead(cx + 9, cy, 1, 0, pal.ink));
        } else {
          elems.push(`<line x1="${cx}" y1="${cy + 8}" x2="${cx}" y2="${cy - 8}" stroke="${pal.ink}" stroke-width="1.6"/>`);
          elems.push(arrowHead(cx, cy - 9, 0, -1, pal.ink));
        }
        if (label) elems.push(`<text x="${cx - 22}" y="${cy + 5}" text-anchor="end" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    } else if (cmd === 'dep_source' || cmd === 'controlled') {
      const c = parsePair(rest);
      if (c) {
        const [cx, cy] = c;
        expand(cx - 24, cy - 18); expand(cx + 24, cy + 18);
        elems.push(`<polygon points="${cx},${cy - 17} ${cx + 17},${cy} ${cx},${cy + 17} ${cx - 17},${cy}" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
        if (flags.has('current')) {
          elems.push(`<line x1="${cx}" y1="${cy + 7}" x2="${cx}" y2="${cy - 7}" stroke="${pal.ink}" stroke-width="1.5"/>`);
          elems.push(arrowHead(cx, cy - 8, 0, -1, pal.ink));
        } else {
          elems.push(`<text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="${pal.ink}" font-size="11" font-weight="bold">+</text><text x="${cx}" y="${cy + 10}" text-anchor="middle" fill="${pal.ink}" font-size="12" font-weight="bold">−</text>`);
        }
        if (label) elems.push(`<text x="${cx + 21}" y="${cy + 5}" text-anchor="start" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    } else if (cmd === 'meter') {
      const c = parsePair(rest);
      if (c) {
        const [cx, cy] = c;
        expand(cx - 20, cy - 16); expand(cx + 20, cy + 16);
        elems.push(`<circle cx="${cx}" cy="${cy}" r="15" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
        elems.push(`<text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-weight="bold">${formatMathSVG(label || 'V')}</text>`);
      }
    } else if (cmd === 'opamp') {
      const c = parsePair(rest);
      if (c) {
        const [cx, cy] = c;
        expand(cx - 35, cy - 30); expand(cx + 35, cy + 30);
        elems.push(`<polygon points="${cx - 28},${cy - 28} ${cx - 28},${cy + 28} ${cx + 28},${cy}" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="2"/>`);
        elems.push(`<text x="${cx - 22}" y="${cy - 9}" fill="${pal.ink}" font-size="13" font-weight="bold">−</text><text x="${cx - 22}" y="${cy + 16}" fill="${pal.ink}" font-size="13" font-weight="bold">+</text>`);
        if (label) elems.push(`<text x="${cx - 4}" y="${cy + 4}" text-anchor="middle" fill="${pal.ink}" font-size="13">${formatMathSVG(label)}</text>`);
      }
    } else if (cmd === 'earth') {
      const c = parsePair(rest);
      if (c) {
        const [cx, cy] = c;
        expand(cx - 16, cy); expand(cx + 16, cy + 18);
        elems.push(`<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy + 8}" stroke="${pal.ink}" stroke-width="1.8"/><line x1="${cx - 13}" y1="${cy + 8}" x2="${cx + 13}" y2="${cy + 8}" stroke="${pal.ink}" stroke-width="2"/><line x1="${cx - 8}" y1="${cy + 13}" x2="${cx + 8}" y2="${cy + 13}" stroke="${pal.ink}" stroke-width="1.8"/><line x1="${cx - 3.5}" y1="${cy + 18}" x2="${cx + 3.5}" y2="${cy + 18}" stroke="${pal.ink}" stroke-width="1.6"/>`);
      }
    } else if (cmd === 'terminal' || cmd === 'port' || cmd === 'open_node') {
      const c = parsePair(rest);
      if (c) {
        const [cx, cy] = c;
        expand(cx, cy);
        elems.push(`<circle cx="${cx}" cy="${cy}" r="4.2" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
        if (label) {
          let tx = cx + 9, ty = cy - 6, anchor = 'start';
          if (flags.has('left')) { tx = cx - 9; ty = cy + 4; anchor = 'end'; }
          else if (flags.has('right')) { tx = cx + 9; ty = cy + 4; anchor = 'start'; }
          else if (flags.has('bottom')) { tx = cx; ty = cy + 17; anchor = 'middle'; }
          elems.push(`<text x="${tx}" y="${ty}" text-anchor="${anchor}" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'node' || cmd === 'label') {
      const c = parsePair(rest);
      if (c) {
        expand(c[0], c[1]);
        if (cmd === 'node') elems.push(`<circle cx="${c[0]}" cy="${c[1]}" r="3.6" fill="${pal.accent}"/>`);
        if (label) elems.push(`<text x="${c[0] + (cmd === 'node' ? 8 : 0)}" y="${c[1] + (cmd === 'node' ? -6 : 4)}" text-anchor="${cmd === 'node' ? 'start' : 'middle'}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    }
  }
  if (elems.length === 0) throw new Error('未识别到有效力学/电路绘图语句');
  if (maxX - minX < 200) {
    const pad = (200 - (maxX - minX)) / 2;
    minX -= pad; maxX += pad;
  }
  if (maxY - minY < 110) {
    const pad = (110 - (maxY - minY)) / 2;
    minY -= pad; maxY += pad;
  }
  if (title) minY -= 26;
  if (caption) maxY += 26;
  const vw = maxX - minX, vh = maxY - minY;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${vw} ${vh}" width="${vw}" height="${vh}" font-family="Times New Roman, Noto Serif SC, serif"><rect x="${minX}" y="${minY}" width="${vw}" height="${vh}" fill="${pal.bg}" rx="8"/>${title ? `<text x="${(minX + maxX) / 2}" y="${minY + 22}" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${esc(title)}</text>` : ''}${elems.join('')}${caption ? `<text x="${(minX + maxX) / 2}" y="${maxY - 10}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${esc(caption)}</text>` : ''}</svg>`;
}

function renderGeometry(code: string, theme: 'dark' | 'light'): string {
  const pal = getPalette(theme);
  let title = '';
  let caption = '';
  const elems: string[] = [];
  const points = new Map<string, [number, number]>();
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  const expand = (x: number, y: number) => {
    minX = Math.min(minX, x - 40); maxX = Math.max(maxX, x + 40);
    minY = Math.min(minY, y - 40); maxY = Math.max(maxY, y + 40);
  };
  const resolve = (tk: string): [number, number] | null => points.get(tk.trim()) || parsePair(tk);

  for (const raw of code.split('\n')) {
    let line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    if (line.toLowerCase().startsWith('title:')) { title = line.slice(6).trim(); continue; }
    if (line.toLowerCase().startsWith('caption:')) { caption = line.slice(8).trim(); continue; }
    if (line.toLowerCase().startsWith('footer:')) { caption = line.slice(7).trim(); continue; }
    let dashed = false, label = '';
    const pipe = line.indexOf('|');
    if (pipe >= 0) {
      dashed = line.slice(pipe + 1).toLowerCase().includes('dash');
      line = line.slice(0, pipe).trim();
    }
    const colon = line.indexOf(':');
    if (colon >= 0) {
      label = line.slice(colon + 1).trim();
      line = line.slice(0, colon).trim();
    }
    const fields = line.split(/\s+/);
    const cmd = fields[0].toLowerCase();
    const rest = line.slice(fields[0].length).trim();

    if (cmd === 'axes' || cmd === 'grid') {
      const gw = Number(fields[1]) || 360, gh = Number(fields[2]) || 260;
      expand(0, 0); expand(gw, gh);
      for (let x = 0; x <= gw; x += 40) elems.push(`<line x1="${x}" y1="0" x2="${x}" y2="${gh}" stroke="${pal.muted}" stroke-opacity="0.2" stroke-width="1"/>`);
      for (let y = 0; y <= gh; y += 40) elems.push(`<line x1="0" y1="${y}" x2="${gw}" y2="${y}" stroke="${pal.muted}" stroke-opacity="0.2" stroke-width="1"/>`);
    } else if (cmd === 'point') {
      const op = rest.indexOf('('), cp = rest.indexOf(')');
      if (op > 0 && cp > op) {
        const name = rest.slice(0, op).trim();
        const pt = parsePair(rest.slice(op, cp + 1));
        if (pt) {
          if (name) points.set(name, pt);
          expand(pt[0], pt[1]);
          elems.push(`<circle cx="${pt[0]}" cy="${pt[1]}" r="4" fill="${pal.accent}"/>`);
          const lbl = label || name;
          if (lbl) elems.push(`<text x="${pt[0] + 8}" y="${pt[1] - 8}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(lbl)}</text>`);
        }
      }
    } else if (cmd === 'segment' || cmd === 'line' || cmd === 'vector') {
      const parts = rest.includes('->') ? rest.split('->') : rest.split('--');
      if (parts.length === 2) {
        const p1 = resolve(parts[0]), p2 = resolve(parts[1]);
        if (p1 && p2) {
          expand(p1[0], p1[1]); expand(p2[0], p2[1]);
          const col = cmd === 'vector' ? pal.accent : pal.ink;
          elems.push(`<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="${col}" stroke-width="2"${dashed ? ' stroke-dasharray="6,4"' : ''}/>`);
          if (cmd === 'vector') {
            const dist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
            if (dist > 0) elems.push(arrowHead(p2[0], p2[1], (p2[0] - p1[0]) / dist, (p2[1] - p1[1]) / dist, col));
          }
          if (label) elems.push(`<text x="${(p1[0] + p2[0]) / 2}" y="${(p1[1] + p2[1]) / 2 - 10}" text-anchor="middle" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'triangle' || cmd === 'polygon') {
      const pts = rest.split(/\s+/).map(resolve).filter((x): x is [number, number] => !!x);
      pts.forEach(([x, y]) => expand(x, y));
      if (pts.length >= 3) elems.push(`<polygon points="${pts.map(([x, y]) => `${x},${y}`).join(' ')}" fill="${pal.accent}" fill-opacity="0.18" stroke="${pal.ink}" stroke-width="2"/>`);
    } else if (cmd === 'circle') {
      const op = rest.indexOf('('), cp = rest.indexOf(')');
      if (op >= 0 && cp > op) {
        const c = parsePair(rest.slice(op, cp + 1));
        const r = Number(rest.slice(cp + 1).trim()) || 50;
        if (c) {
          expand(c[0] - r, c[1] - r); expand(c[0] + r, c[1] + r);
          elems.push(`<circle cx="${c[0]}" cy="${c[1]}" r="${r}" fill="none" stroke="${pal.ink}" stroke-width="2"/>`);
          if (label) elems.push(`<text x="${c[0]}" y="${c[1] - r - 8}" text-anchor="middle" fill="${pal.ink}" font-size="13">${formatMathSVG(label)}</text>`);
        }
      }
    } else if (cmd === 'angle') {
      const toks = rest.split(/\s+/);
      if (toks.length >= 3) {
        const p1 = resolve(toks[0]), v = resolve(toks[1]), p2 = resolve(toks[2]);
        if (p1 && v && p2) {
          const a1 = Math.atan2(p1[1] - v[1], p1[0] - v[0]);
          const a2 = Math.atan2(p2[1] - v[1], p2[0] - v[0]);
          const rad = 24;
          let diff = a2 - a1;
          while (diff > Math.PI) diff -= 2 * Math.PI;
          while (diff < -Math.PI) diff += 2 * Math.PI;
          elems.push(`<path d="M ${(v[0] + rad * Math.cos(a1)).toFixed(1)} ${(v[1] + rad * Math.sin(a1)).toFixed(1)} A ${rad} ${rad} 0 0 ${diff < 0 ? 0 : 1} ${(v[0] + rad * Math.cos(a2)).toFixed(1)} ${(v[1] + rad * Math.sin(a2)).toFixed(1)}" fill="none" stroke="${pal.accent}" stroke-width="1.8"/>`);
          if (label) elems.push(`<text x="${(v[0] + 36 * Math.cos(a1 + diff / 2)).toFixed(1)}" y="${(v[1] + 36 * Math.sin(a1 + diff / 2) + 4).toFixed(1)}" text-anchor="middle" fill="${pal.accent}" font-size="13" font-style="italic">${formatMathSVG(label)}</text>`);
        }
      }
    }
  }
  if (elems.length === 0) throw new Error('未识别到有效几何作图语句');
  if (title) minY -= 24;
  if (caption) maxY += 26;
  const vw = maxX - minX, vh = maxY - minY;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${vw} ${vh}" width="${vw}" height="${vh}" font-family="Times New Roman, Noto Serif SC, serif"><rect x="${minX}" y="${minY}" width="${vw}" height="${vh}" fill="${pal.bg}" rx="8"/>${title ? `<text x="${(minX + maxX) / 2}" y="${minY + 22}" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${esc(title)}</text>` : ''}${elems.join('')}${caption ? `<text x="${(minX + maxX) / 2}" y="${maxY - 10}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${esc(caption)}</text>` : ''}</svg>`;
}

function safeEvalMath(expr: string, x: number, y: number): number {
  const clean = expr
    .replace(/\*\*/g, '^')
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\be\b/g, String(Math.E));
  try {
    const jsExpr = clean
      .replace(/\^/g, '**')
      .replace(/\b(sin|cos|tan|exp|sqrt|abs|log|atan|pow)\b/gi, (_, fn) => (fn.toLowerCase() === 'ln' ? 'Math.log' : `Math.${fn.toLowerCase()}`));
    const fn = new Function('x', 'y', `"use strict"; const v = (${jsExpr}); return Number.isFinite(v) ? v : 0;`);
    return Number(fn(x, y)) || 0;
  } catch {
    return 0;
  }
}

function renderMathField(engine: string, code: string, theme: 'dark' | 'light'): string {
  const pal = getPalette(theme);
  const spec = JSON.parse(code || '{}');
  if (engine === 'plot3d' || spec.kind === '3d') {
    const expr = spec.expr || 'sin(sqrt(x^2 + y^2))';
    const [xmin, xmax] = spec.xlim || [-5, 5];
    const [ymin, ymax] = spec.ylim || [-5, 5];
    const n = 22;
    const rawZ: number[][] = [];
    let zMin = Infinity, zMax = -Infinity;
    for (let i = 0; i < n; i++) {
      rawZ[i] = [];
      const x = xmin + ((xmax - xmin) * i) / (n - 1);
      for (let j = 0; j < n; j++) {
        const y = ymin + ((ymax - ymin) * j) / (n - 1);
        const z = safeEvalMath(expr, x, y);
        rawZ[i][j] = z;
        zMin = Math.min(zMin, z);
        zMax = Math.max(zMax, z);
      }
    }
    if (Math.abs(zMax - zMin) < 1e-6) zMax = zMin + 1;
    const grid = rawZ.map((row, i) =>
      row.map((val, j) => {
        const nx = -1 + (2 * i) / (n - 1);
        const ny = -1 + (2 * j) / (n - 1);
        const t = (val - zMin) / (zMax - zMin);
        const nz = (t - 0.5) * 1.4;
        return { sx: 260 + (nx - ny) * 135, sy: 230 + (nx + ny) * 65 - nz * 115, z: t };
      }),
    );
    const quads: string[] = [];
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < n - 1; j++) {
        const p1 = grid[i][j], p2 = grid[i + 1][j], p3 = grid[i + 1][j + 1], p4 = grid[i][j + 1];
        const t = (p1.z + p2.z + p3.z + p4.z) / 4;
        const fill = `rgb(${Math.round(35 + 195 * t)},${Math.round(115 + 95 * Math.sin(t * Math.PI))},${Math.round(215 - 155 * t)})`;
        quads.push(`<polygon points="${p1.sx.toFixed(1)},${p1.sy.toFixed(1)} ${p2.sx.toFixed(1)},${p2.sy.toFixed(1)} ${p3.sx.toFixed(1)},${p3.sy.toFixed(1)} ${p4.sx.toFixed(1)},${p4.sy.toFixed(1)}" fill="${fill}" fill-opacity="0.72" stroke="${pal.ink}" stroke-width="0.6" stroke-opacity="0.6"/>`);
      }
    }
    const cap3d = (spec.caption || spec.footer || '').trim();
    const h3d = cap3d ? 424 : 400;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 ${h3d}" width="520" height="${h3d}" font-family="Noto Sans SC, sans-serif"><rect width="520" height="${h3d}" fill="${pal.bg}" rx="8"/><text x="260" y="28" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${esc(spec.title || `z = ${expr}`)}</text>${quads.join('')}${cap3d ? `<text x="260" y="414" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${esc(cap3d)}</text>` : ''}</svg>`;
  }

  const uExpr = spec.u || '-y';
  const vExpr = spec.v || 'x';
  const [xmin, xmax] = spec.xlim || [-3, 3];
  const [ymin, ymax] = spec.ylim || [-3, 3];
  const arrows: string[] = [];
  const gridN = 11;
  for (let i = 0; i < gridN; i++) {
    const x = xmin + ((xmax - xmin) * i) / (gridN - 1);
    const sx = 65 + (330 * i) / (gridN - 1);
    for (let j = 0; j < gridN; j++) {
      const y = ymin + ((ymax - ymin) * j) / (gridN - 1);
      const sy = 365 - (300 * j) / (gridN - 1);
      const u = safeEvalMath(uExpr, x, y);
      const v = safeEvalMath(vExpr, x, y);
      const mag = Math.hypot(u, v);
      if (mag < 1e-6) continue;
      const ux = u / mag, uy = -v / mag;
      const alen = Math.min(24, 9 + mag * 3.5);
      const ex = sx + ux * alen, ey = sy + uy * alen;
      arrows.push(`<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${pal.accent}" stroke-width="1.6"/>${arrowHead(ex, ey, ux, uy, pal.accent)}`);
    }
  }
  const capVF = (spec.caption || spec.footer || '').trim();
  const hVF = capVF ? 424 : 400;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 ${hVF}" width="460" height="${hVF}" font-family="Noto Sans SC, sans-serif"><rect width="460" height="${hVF}" fill="${pal.bg}" rx="8"/><text x="230" y="26" text-anchor="middle" fill="${pal.ink}" font-size="14" font-weight="bold">${esc(spec.title || `F = (${uExpr}, ${vExpr})`)}</text><line x1="50" y1="215" x2="410" y2="215" stroke="${pal.muted}" stroke-opacity="0.35" stroke-width="1.2"/><line x1="230" y1="50" x2="230" y2="380" stroke="${pal.muted}" stroke-opacity="0.35" stroke-width="1.2"/>${arrows.join('')}${capVF ? `<text x="230" y="414" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${esc(capVF)}</text>` : ''}</svg>`;
}

export function renderInstantVectorSVG(lang: string, code: string, theme: 'dark' | 'light'): string {
  switch (lang) {
    case 'sfg':
      return renderSFG(code, theme);
    case 'block':
      return renderBlock(code, theme);
    case 'mechanics':
    case 'circuit':
      return renderMechanicsCircuit(code, theme);
    case 'geometry':
      return renderGeometry(code, theme);
    case 'plot3d':
    case 'vectorfield':
    case 'mathplot_py':
      return renderMathField(lang, code, theme);
    default:
      throw new Error(`Unsupported instant engine: ${lang}`);
  }
}
