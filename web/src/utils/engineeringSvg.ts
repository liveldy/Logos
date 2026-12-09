// Instant zero-dependency browser SVG generator & shared visual primitive engine
// for science, engineering, circuit, geometry & 3D math diagrams.

import { renderChemistrySVG } from './chemistrySvg';
import { renderGeologySVG } from './geologySvg';
import { renderDrawSVG } from './drawSvg';

export * from './chemistrySvg';
export * from './geologySvg';
export * from './drawSvg';

export interface DiagramThemePalette {
  bg: string;
  ink: string;
  accent: string;
  muted: string;
  boxBg: string;
}

export function getDiagramPalette(theme: 'dark' | 'light'): DiagramThemePalette {
  if (theme === 'dark') {
    return { bg: '#0b1e29', ink: '#edf2f5', accent: '#e7c873', muted: '#93aab8', boxBg: '#102a38' };
  }
  return { bg: '#ffffff', ink: '#111827', accent: '#9b7421', muted: '#4b5563', boxBg: '#faf8f2' };
}

export function isLightCanvasColor(raw: string): boolean {
  const s = raw.trim().toLowerCase();
  if (s === 'white' || s === '#fff' || s === '#ffffff') return true;
  if (s === 'black' || s === '#000' || s === '#000000' || s === 'transparent') return false;
  const m3 = s.match(/^#([0-9a-f]{3})$/);
  const m6 = s.match(/^#([0-9a-f]{6})$/);
  let r = 0;
  let g = 0;
  let b = 0;
  if (m3) {
    r = parseInt(m3[1][0] + m3[1][0], 16);
    g = parseInt(m3[1][1] + m3[1][1], 16);
    b = parseInt(m3[1][2] + m3[1][2], 16);
  } else if (m6) {
    r = parseInt(m6[1].slice(0, 2), 16);
    g = parseInt(m6[1].slice(2, 4), 16);
    b = parseInt(m6[1].slice(4, 6), 16);
  } else {
    return false;
  }
  return 0.299 * r + 0.587 * g + 0.114 * b >= 150;
}

export function resolveEffectiveDiagramPalette(theme: 'dark' | 'light', customBg?: string): DiagramThemePalette {
  const bg = (customBg || '').trim();
  if (!bg || bg.toLowerCase() === 'transparent') return getDiagramPalette(theme);
  return getDiagramPalette(isLightCanvasColor(bg) ? 'light' : 'dark');
}

export function escSvg(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const LATEX_SVG_MACROS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ',
  tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  infty: '∞', cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓',
  leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈',
  equiv: '≡', propto: '∝', partial: '∂', nabla: '∇', sum: '∑', prod: '∏',
  int: '∫', rightarrow: '→', to: '→', leftarrow: '←', leftrightarrow: '↔',
  Rightarrow: '⇒', Leftarrow: '⇐', uparrow: '↑', downarrow: '↓',
  rightleftharpoons: '⇌', circ: '°', degree: '°', prime: '′', ell: 'ℓ',
};

const READ_BRACE_GROUP = (s: string, start: number): { content: string; next: number } | null => {
  if (s[start] !== '{') return null;
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}') {
      depth--;
      if (depth === 0) return { content: s.slice(start + 1, i), next: i + 1 };
    }
  }
  return null;
};

function renderLatexInlineTokensSVG(expr: string): string {
  let out = '';
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if ((ch === '_' || ch === '^') && i + 1 < expr.length) {
      const shift = ch === '_' ? 'sub' : 'super';
      const grp = READ_BRACE_GROUP(expr, i + 1);
      if (grp) {
        out += `<tspan baseline-shift="${shift}" font-size="72%">${renderLatexInlineTokensSVG(grp.content)}</tspan>`;
        i = grp.next;
        continue;
      }
      let end = i + 1;
      if (expr[end] === '\\') {
        end++;
        while (end < expr.length && /[A-Za-z]/.test(expr[end])) end++;
      } else {
        while (end < expr.length && /[A-Za-z0-9+\-]/.test(expr[end]) && end - (i + 1) < 12) end++;
      }
      if (end > i + 1) {
        out += `<tspan baseline-shift="${shift}" font-size="72%">${renderLatexInlineTokensSVG(expr.slice(i + 1, end))}</tspan>`;
        i = end;
        continue;
      }
    }
    if (ch === '\\') {
      const rest = expr.slice(i + 1);
      if (rest.startsWith(',') || rest.startsWith(':') || rest.startsWith(';') || rest.startsWith(' ')) {
        out += ' ';
        i += 2;
        continue;
      }
      if (rest.startsWith('quad')) {
        out += '  ';
        i += 5;
        continue;
      }
      const cmdMatch = /^([A-Za-z]+)/.exec(rest);
      if (cmdMatch) {
        const cmd = cmdMatch[1];
        let pos = i + 1 + cmd.length;
        if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
          while (expr[pos] === ' ') pos++;
          const g1 = READ_BRACE_GROUP(expr, pos);
          if (g1) {
            let p2 = g1.next;
            while (expr[p2] === ' ') p2++;
            const g2 = READ_BRACE_GROUP(expr, p2);
            if (g2) {
              out += `${renderLatexInlineTokensSVG(g1.content)}/${renderLatexInlineTokensSVG(g2.content)}`;
              i = g2.next;
              continue;
            }
          }
        }
        if (cmd === 'sqrt') {
          while (expr[pos] === ' ') pos++;
          const g1 = READ_BRACE_GROUP(expr, pos);
          if (g1) {
            out += `√(${renderLatexInlineTokensSVG(g1.content)})`;
            i = g1.next;
            continue;
          }
        }
        if (cmd === 'text' || cmd === 'mathrm' || cmd === 'mathbf' || cmd === 'textbf' || cmd === 'vec' || cmd === 'hat' || cmd === 'bar' || cmd === 'dot') {
          while (expr[pos] === ' ') pos++;
          const g1 = READ_BRACE_GROUP(expr, pos);
          if (g1) {
            const inner = renderLatexInlineTokensSVG(g1.content);
            if (cmd === 'mathbf' || cmd === 'textbf') out += `<tspan font-weight="bold" font-style="normal">${inner}</tspan>`;
            else if (cmd === 'text' || cmd === 'mathrm') out += `<tspan font-style="normal">${inner}</tspan>`;
            else if (cmd === 'vec') out += `${inner}&#x20d7;`;
            else if (cmd === 'hat') out += `${inner}&#x0302;`;
            else if (cmd === 'bar') out += `${inner}&#x0304;`;
            else out += `${inner}&#x0307;`;
            i = g1.next;
            continue;
          }
        }
        if (LATEX_SVG_MACROS[cmd]) {
          out += escSvg(LATEX_SVG_MACROS[cmd]);
          i = pos;
          continue;
        }
      }
      out += escSvg(ch);
      i++;
      continue;
    }
    if (ch === '{') {
      const grp = READ_BRACE_GROUP(expr, i);
      if (grp) {
        out += renderLatexInlineTokensSVG(grp.content);
        i = grp.next;
        continue;
      }
    }
    out += escSvg(ch);
    i++;
  }
  return out;
}

/**
 * Renders Markdown (`**bold**`, `*italic*`, `` `code` ``) + LaTeX (`$...$`, `\( ... \)`,
 * Greek symbols, `\frac`, sub/superscripts) into SVG `<tspan>` markup across all engines.
 */
export function formatMathSVG(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  const mathTokens: string[] = [];
  let masked = s.replace(/\$([^$\n]+)\$|\\\((.+?)\\\)/g, (_m, a, b) => {
    const idx = mathTokens.length;
    mathTokens.push(renderLatexInlineTokensSVG((a || b || '').trim()));
    return `\u0000M${idx}\u0000`;
  });

  // Tokenize inline code first so *, _, $ inside backticks remain literal
  masked = masked.replace(/`([^`\n]+)`/g, (_m, codeBody) => {
    const idx = mathTokens.length;
    mathTokens.push(`<tspan font-family="monospace" font-style="normal" font-size="90%">${escSvg(codeBody)}</tspan>`);
    return `\u0000M${idx}\u0000`;
  });

  // Render **bold** and *italic* while allowing embedded math/LaTeX inside
  const segments = masked.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
  return segments
    .map((seg) => {
      if (!seg) return '';
      if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
        const inner = renderLatexInlineTokensSVG(seg.slice(2, -2)).replace(/\u0000M(\d+)\u0000/g, (_m, idx) => mathTokens[Number(idx)] || '');
        return `<tspan font-weight="bold" font-style="normal">${inner}</tspan>`;
      }
      if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
        const inner = renderLatexInlineTokensSVG(seg.slice(1, -1)).replace(/\u0000M(\d+)\u0000/g, (_m, idx) => mathTokens[Number(idx)] || '');
        return `<tspan font-style="italic">${inner}</tspan>`;
      }
      return renderLatexInlineTokensSVG(seg).replace(/\u0000M(\d+)\u0000/g, (_m, idx) => mathTokens[Number(idx)] || '');
    })
    .join('');
}

export function arrowHead(x: number, y: number, ux: number, uy: number, color: string): string {
  const size = 7.5;
  const halfW = 3.4;
  const bx = x - ux * size;
  const by = y - uy * size;
  const px = -uy * halfW;
  const py = ux * halfW;
  return `<polygon points="${x.toFixed(1)},${y.toFixed(1)} ${(bx + px).toFixed(1)},${(by + py).toFixed(1)} ${(bx - px).toFixed(1)},${(by - py).toFixed(1)}" fill="${color}"/>`;
}

export function parsePair(s: string): [number, number] | null {
  const clean = s.trim().replace(/^[(\s]+|[)\s]+$/g, '');
  const parts = clean.split(',');
  if (parts.length !== 2) return null;
  const x = Number(parts[0].trim());
  const y = Number(parts[1].trim());
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
}

interface LeadedSpan {
  L: number;
  ux: number;
  uy: number;
  px: number;
  py: number;
  startDist: number;
  endDist: number;
  bodyLen: number;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  mx: number;
  my: number;
}

function computeLeadedSpan(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  defBodyLen: number,
  minBody: number,
  customBody?: number,
  customPos?: number,
): LeadedSpan | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  if (L < 10) return null;
  const ux = dx / L;
  const uy = dy / L;
  const px = -uy;
  const py = ux;
  const rawBody = customBody && customBody > 0 ? customBody : defBodyLen;
  const bodyLen = Math.max(Math.min(minBody, L * 0.72), Math.min(L - 8, rawBody));
  const posFrac = Math.max(0.12, Math.min(0.88, customPos && customPos > 0 ? customPos : 0.5));
  const halfB = bodyLen / 2;
  let centerDist = L * posFrac;
  const minCenter = halfB + 4;
  const maxCenter = L - halfB - 4;
  centerDist = minCenter <= maxCenter ? Math.max(minCenter, Math.min(maxCenter, centerDist)) : L / 2;
  const startDist = centerDist - halfB;
  const endDist = centerDist + halfB;
  return {
    L,
    ux,
    uy,
    px,
    py,
    startDist,
    endDist,
    bodyLen,
    sx: x1 + ux * startDist,
    sy: y1 + uy * startDist,
    ex: x1 + ux * endDist,
    ey: y1 + uy * endDist,
    mx: x1 + ux * centerDist,
    my: y1 + uy * centerDist,
  };
}

function drawZigzag(x1: number, y1: number, x2: number, y2: number, peaks: number, amp: number, color: string, customBody?: number, customPos?: number): { svg: string; mx: number; my: number } {
  const sp = computeLeadedSpan(x1, y1, x2, y2, Math.hypot(x2 - x1, y2 - y1) * 0.6, 16, customBody, customPos);
  if (!sp) return { svg: '', mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  const pts: string[] = [`${x1.toFixed(1)},${y1.toFixed(1)}`, `${sp.sx.toFixed(1)},${sp.sy.toFixed(1)}`];
  const steps = peaks * 2;
  for (let i = 1; i < steps; i++) {
    const t = sp.startDist + (sp.bodyLen * i) / steps;
    const sign = i % 2 === 0 ? -1 : 1;
    pts.push(`${(x1 + sp.ux * t + sp.px * amp * sign).toFixed(1)},${(y1 + sp.uy * t + sp.py * amp * sign).toFixed(1)}`);
  }
  pts.push(`${sp.ex.toFixed(1)},${sp.ey.toFixed(1)}`, `${x2.toFixed(1)},${y2.toFixed(1)}`);
  return {
    svg: `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>`,
    mx: sp.mx,
    my: sp.my,
  };
}

function drawCoils(x1: number, y1: number, x2: number, y2: number, turns: number, r: number, color: string, customBody?: number, customPos?: number): { svg: string; mx: number; my: number } {
  const sp = computeLeadedSpan(x1, y1, x2, y2, Math.hypot(x2 - x1, y2 - y1) * 0.56, 16, customBody, customPos);
  if (!sp) return { svg: '', mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  const step = sp.bodyLen / turns;
  let d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${sp.sx.toFixed(1)} ${sp.sy.toFixed(1)} `;
  for (let i = 0; i < turns; i++) {
    const nx = sp.sx + sp.ux * step * (i + 1);
    const ny = sp.sy + sp.uy * step * (i + 1);
    const cx = sp.sx + sp.ux * step * (i + 0.5) - sp.uy * r * 1.8;
    const cy = sp.sy + sp.uy * step * (i + 0.5) + sp.ux * r * 1.8;
    d += `Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${nx.toFixed(1)} ${ny.toFixed(1)} `;
  }
  d += `L ${sp.ex.toFixed(1)} ${sp.ey.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  return {
    svg: `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.8"/>`,
    mx: sp.mx,
    my: sp.my,
  };
}

function drawCapacitor(x1: number, y1: number, x2: number, y2: number, color: string, customBody?: number, customPos?: number): { svg: string; mx: number; my: number } {
  const sp = computeLeadedSpan(x1, y1, x2, y2, 9, 5, customBody, customPos);
  if (!sp) return { svg: '', mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  const ppx = sp.px * 13;
  const ppy = sp.py * 13;
  return {
    svg:
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${sp.sx.toFixed(1)}" y2="${sp.sy.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
      `<line x1="${(sp.sx - ppx).toFixed(1)}" y1="${(sp.sy - ppy).toFixed(1)}" x2="${(sp.sx + ppx).toFixed(1)}" y2="${(sp.sy + ppy).toFixed(1)}" stroke="${color}" stroke-width="2.2"/>` +
      `<line x1="${(sp.ex - ppx).toFixed(1)}" y1="${(sp.ey - ppy).toFixed(1)}" x2="${(sp.ex + ppx).toFixed(1)}" y2="${(sp.ey + ppy).toFixed(1)}" stroke="${color}" stroke-width="2.2"/>` +
      `<line x1="${sp.ex.toFixed(1)}" y1="${sp.ey.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`,
    mx: sp.mx,
    my: sp.my,
  };
}

function drawDamper(x1: number, y1: number, x2: number, y2: number, color: string, customBody?: number, customPos?: number): { svg: string; mx: number; my: number } {
  const sp = computeLeadedSpan(x1, y1, x2, y2, 24, 14, customBody, customPos);
  if (!sp) return { svg: '', mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  const halfW = 16;
  const cylH = sp.bodyLen;
  const cTopX = sp.mx - sp.ux * cylH * 0.375;
  const cTopY = sp.my - sp.uy * cylH * 0.375;
  const cBotX = sp.mx + sp.ux * cylH * 0.625;
  const cBotY = sp.my + sp.uy * cylH * 0.625;
  return {
    svg:
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${sp.mx.toFixed(1)}" y2="${sp.my.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
      `<line x1="${(sp.mx - sp.px * 10).toFixed(1)}" y1="${(sp.my - sp.py * 10).toFixed(1)}" x2="${(sp.mx + sp.px * 10).toFixed(1)}" y2="${(sp.my + sp.py * 10).toFixed(1)}" stroke="${color}" stroke-width="2.2"/>` +
      `<polyline points="${(cTopX - sp.px * halfW).toFixed(1)},${(cTopY - sp.py * halfW).toFixed(1)} ${(cBotX - sp.px * halfW).toFixed(1)},${(cBotY - sp.py * halfW).toFixed(1)} ${(cBotX + sp.px * halfW).toFixed(1)},${(cBotY + sp.py * halfW).toFixed(1)} ${(cTopX + sp.px * halfW).toFixed(1)},${(cTopY + sp.py * halfW).toFixed(1)}" fill="none" stroke="${color}" stroke-width="2"/>` +
      `<line x1="${cBotX.toFixed(1)}" y1="${cBotY.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`,
    mx: sp.mx,
    my: sp.my,
  };
}

function drawResistorBox(x1: number, y1: number, x2: number, y2: number, boxBg: string, color: string, customBody?: number, customPos?: number): { svg: string; mx: number; my: number } {
  const L0 = Math.hypot(x2 - x1, y2 - y1);
  const defBody = Math.min(54, Math.max(26, L0 * 0.44));
  const sp = computeLeadedSpan(x1, y1, x2, y2, defBody, 16, customBody, customPos);
  if (!sp) return { svg: '', mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  const ppx = sp.px * 8.5;
  const ppy = sp.py * 8.5;
  return {
    svg:
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${sp.sx.toFixed(1)}" y2="${sp.sy.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
      `<polygon points="${(sp.sx - ppx).toFixed(1)},${(sp.sy - ppy).toFixed(1)} ${(sp.ex - ppx).toFixed(1)},${(sp.ey - ppy).toFixed(1)} ${(sp.ex + ppx).toFixed(1)},${(sp.ey + ppy).toFixed(1)} ${(sp.sx + ppx).toFixed(1)},${(sp.sy + ppy).toFixed(1)}" fill="${boxBg}" stroke="${color}" stroke-width="2" stroke-linejoin="miter"/>` +
      `<line x1="${sp.ex.toFixed(1)}" y1="${sp.ey.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`,
    mx: sp.mx,
    my: sp.my,
  };
}

function drawDiode(x1: number, y1: number, x2: number, y2: number, boxBg: string, color: string, customBody?: number, customPos?: number): { svg: string; mx: number; my: number } {
  const sp = computeLeadedSpan(x1, y1, x2, y2, 18, 12, customBody, customPos);
  if (!sp) return { svg: '', mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  const ppx = sp.px * 10;
  const ppy = sp.py * 10;
  return {
    svg:
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${sp.sx.toFixed(1)}" y2="${sp.sy.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
      `<polygon points="${(sp.sx - ppx).toFixed(1)},${(sp.sy - ppy).toFixed(1)} ${(sp.sx + ppx).toFixed(1)},${(sp.sy + ppy).toFixed(1)} ${sp.ex.toFixed(1)},${sp.ey.toFixed(1)}" fill="${boxBg}" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>` +
      `<line x1="${(sp.ex - ppx).toFixed(1)}" y1="${(sp.ey - ppy).toFixed(1)}" x2="${(sp.ex + ppx).toFixed(1)}" y2="${(sp.ey + ppy).toFixed(1)}" stroke="${color}" stroke-width="2.2"/>` +
      `<line x1="${sp.ex.toFixed(1)}" y1="${sp.ey.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>`,
    mx: sp.mx,
    my: sp.my,
  };
}

function drawSwitch(x1: number, y1: number, x2: number, y2: number, bg: string, color: string, closed: boolean, customBody?: number, customPos?: number): { svg: string; mx: number; my: number } {
  const L0 = Math.hypot(x2 - x1, y2 - y1);
  if (L0 < 12) return { svg: '', mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  const sp = computeLeadedSpan(x1, y1, x2, y2, Math.min(34, L0 * 0.42), 14, customBody, customPos);
  if (!sp) return { svg: '', mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  const gap = sp.bodyLen;
  const bx = closed ? sp.ex : sp.sx + sp.ux * (gap * 0.92) - sp.px * (gap * 0.45);
  const by = closed ? sp.ey : sp.sy + sp.uy * (gap * 0.92) - sp.py * (gap * 0.45);
  return {
    svg:
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${sp.sx.toFixed(1)}" y2="${sp.sy.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
      `<line x1="${sp.ex.toFixed(1)}" y1="${sp.ey.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="1.8"/>` +
      `<line x1="${sp.sx.toFixed(1)}" y1="${sp.sy.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${color}" stroke-width="2"/>` +
      `<circle cx="${sp.sx.toFixed(1)}" cy="${sp.sy.toFixed(1)}" r="3" fill="${bg}" stroke="${color}" stroke-width="1.6"/>` +
      `<circle cx="${sp.ex.toFixed(1)}" cy="${sp.ey.toFixed(1)}" r="3" fill="${bg}" stroke="${color}" stroke-width="1.6"/>`,
    mx: sp.mx,
    my: sp.my,
  };
}

export function getMechNumFlag(flags: string[], key: string): number | undefined {
  const prefix = `${key.toLowerCase()}=`;
  for (const f of flags) {
    const t = f.trim().toLowerCase();
    if (t.startsWith(prefix)) {
      const n = Number.parseFloat(t.slice(prefix.length));
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

function terminalLabelPos(
  x1: number,
  y1: number,
  flags: Set<string>,
  ldist?: number,
): { tx: number; ty: number; anchor: string } {
  const d = ldist !== undefined && ldist > 0 ? ldist : 15;
  if (flags.has('top')) return { tx: x1, ty: y1 - d, anchor: 'middle' };
  if (flags.has('left')) return { tx: x1 - d, ty: y1 + 4.5, anchor: 'end' };
  if (flags.has('right')) return { tx: x1 + d, ty: y1 + 4.5, anchor: 'start' };
  if (flags.has('bottom')) return { tx: x1, ty: y1 + d + 6, anchor: 'middle' };
  if (flags.has('tl') || flags.has('top-left')) return { tx: x1 - d * 0.74, ty: y1 - d * 0.68, anchor: 'end' };
  if (flags.has('bl') || flags.has('bottom-left')) return { tx: x1 - d * 0.74, ty: y1 + d * 0.85, anchor: 'end' };
  if (flags.has('br') || flags.has('bottom-right')) return { tx: x1 + d * 0.74, ty: y1 + d * 0.85, anchor: 'start' };
  return { tx: x1 + d * 0.74, ty: y1 - d * 0.68, anchor: 'start' };
}

// ---------- SFG ----------

export interface SFGEdgeItem {
  id: string;
  from: string;
  to: string;
  label: string;
  side: 'auto' | 'line' | 'top' | 'bottom';
}

export interface SFGDocModel {
  title: string;
  caption: string;
  nodes: string[];
  edges: SFGEdgeItem[];
}

export function parseSFG(code: string): SFGDocModel {
  let title = '';
  let caption = '';
  const nodes: string[] = [];
  const nodeSet = new Set<string>();
  const edges: SFGEdgeItem[] = [];
  const addNode = (n: string) => {
    const t = n.trim();
    if (t && !nodeSet.has(t)) {
      nodeSet.add(t);
      nodes.push(t);
    }
  };
  let eid = 1;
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
      let side: SFGEdgeItem['side'] = 'auto';
      const cIdx = rest.indexOf(':');
      if (cIdx >= 0) {
        to = rest.slice(0, cIdx).trim();
        const after = rest.slice(cIdx + 1).trim();
        const pIdx = after.indexOf('|');
        if (pIdx >= 0) {
          label = after.slice(0, pIdx).trim();
          const s = after.slice(pIdx + 1).trim().toLowerCase();
          if (s === 'line' || s === 'top' || s === 'bottom' || s === 'auto') side = s;
        } else {
          label = after;
        }
      }
      addNode(from);
      addNode(to);
      edges.push({ id: `sfg_e_${eid++}`, from, to, label, side });
    }
  }
  return { title, caption, nodes, edges };
}

export function computeSFGLayout(model: SFGDocModel) {
  const nodeIdx = new Map(model.nodes.map((n, i) => [n, i]));
  const step = 96;
  const marginX = 58;
  let maxTopSpan = 1;
  let maxBotSpan = 1;
  for (const e of model.edges) {
    const i1 = nodeIdx.get(e.from);
    const i2 = nodeIdx.get(e.to);
    if (i1 === undefined || i2 === undefined) continue;
    const span = Math.abs(i2 - i1);
    let side = e.side;
    if (side === 'auto') side = i2 < i1 ? 'bottom' : span > 1 ? 'top' : 'line';
    if (side === 'top' && span > maxTopSpan) maxTopSpan = span;
    if (side === 'bottom' && span > maxBotSpan) maxBotSpan = span;
  }
  let topSpace = 54 + maxTopSpan * 22;
  if (model.title) topSpace += 24;
  let botSpace = 54 + maxBotSpan * 22;
  if (model.caption) botSpace += 24;
  const baseY = topSpace;
  const w = Math.max(220, marginX * 2 + Math.max(1, model.nodes.length - 1) * step);
  const h = baseY + botSpace;
  return { nodeIdx, step, marginX, baseY, w, h };
}

export function drawSFGEdgeSVG(
  e: SFGEdgeItem,
  nodeIdx: Map<string, number>,
  marginX: number,
  step: number,
  baseY: number,
  pal: DiagramThemePalette,
): string {
  const i1 = nodeIdx.get(e.from);
  const i2 = nodeIdx.get(e.to);
  if (i1 === undefined || i2 === undefined) return '';
  const x1 = marginX + i1 * step;
  const x2 = marginX + i2 * step;
  const span = Math.abs(i2 - i1);
  let side = e.side;
  if (side === 'auto') side = i2 < i1 ? 'bottom' : span > 1 ? 'top' : 'line';

  if (side === 'line' && span === 1) {
    const midX = (x1 + x2) / 2;
    return (
      `<line x1="${x1}" y1="${baseY}" x2="${x2}" y2="${baseY}" stroke="${pal.ink}" stroke-width="1.6"/>` +
      arrowHead(midX, baseY, x2 < x1 ? -1 : 1, 0, pal.ink) +
      `<text x="${midX}" y="${baseY - 10}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(e.label)}</text>`
    );
  }
  if (span === 0) {
    const arcH = 44;
    const ctrlY = side === 'bottom' ? baseY + arcH : baseY - arcH;
    const ly = side === 'bottom' ? baseY + arcH * 0.95 : baseY - arcH * 0.85;
    return (
      `<path d="M ${x1} ${baseY} C ${x1 - 28} ${ctrlY}, ${x1 + 28} ${ctrlY}, ${x1} ${baseY}" fill="none" stroke="${pal.ink}" stroke-width="1.6"/>` +
      `<text x="${x1}" y="${ly}" text-anchor="middle" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(e.label)}</text>`
    );
  }
  const sign = side === 'bottom' ? 1 : -1;
  const arcH = 34 + span * 24;
  const midX = (x1 + x2) / 2;
  const ctrlY = baseY + sign * arcH;
  const peakY = 0.5 * baseY + 0.5 * ctrlY;
  return (
    `<path d="M ${x1} ${baseY} Q ${midX} ${ctrlY} ${x2} ${baseY}" fill="none" stroke="${pal.ink}" stroke-width="1.6"/>` +
    arrowHead(midX, peakY, x2 < x1 ? -1 : 1, 0, pal.ink) +
    `<text x="${midX}" y="${sign > 0 ? peakY + 17 : peakY - 9}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(e.label)}</text>`
  );
}

export function drawSFGNodeSVG(
  label: string,
  index: number,
  total: number,
  marginX: number,
  step: number,
  baseY: number,
  pal: DiagramThemePalette,
): string {
  const x = marginX + index * step;
  const ly = index > 0 && index < total - 1 ? baseY + 18 : baseY - 14;
  return (
    `<circle cx="${x}" cy="${baseY}" r="4.5" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="1.8"/>` +
    `<text x="${x}" y="${ly}" text-anchor="middle" fill="${pal.muted}" font-size="13" font-style="italic">${formatMathSVG(label)}</text>`
  );
}

function renderSFG(code: string, theme: 'dark' | 'light'): string {
  const pal = getDiagramPalette(theme);
  const model = parseSFG(code);
  if (model.nodes.length < 2) throw new Error('信号流图至少需要 2 个节点');
  const { nodeIdx, step, marginX, baseY, w, h } = computeSFGLayout(model);

  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Times New Roman, Noto Serif SC, serif">`,
    `<rect width="100%" height="100%" fill="${pal.bg}" rx="8"/>`,
  ];
  if (model.title) out.push(`<text x="${w / 2}" y="26" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${formatMathSVG(model.title)}</text>`);
  for (const e of model.edges) {
    out.push(drawSFGEdgeSVG(e, nodeIdx, marginX, step, baseY, pal));
  }
  model.nodes.forEach((n, i) => {
    out.push(drawSFGNodeSVG(n, i, model.nodes.length, marginX, step, baseY, pal));
  });
  if (model.caption) out.push(`<text x="${w / 2}" y="${h - 10}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(model.caption)}</text>`);
  out.push('</svg>');
  return out.join('');
}

// ---------- Block Diagram ----------

export interface BlockNodeItem {
  id: string;
  kind: 'box' | 'sum' | 'io' | 'dot';
  label: string;
  col: number;
  row: number;
}

export interface BlockConnItem {
  id: string;
  from: string;
  to: string;
  label: string;
  sign: string;
}

export interface BlockDocModel {
  title: string;
  caption: string;
  nodes: BlockNodeItem[];
  conns: BlockConnItem[];
}

export const BLOCK_CELL_W = 102;
export const BLOCK_CELL_H = 74;

export function parseBlock(code: string): BlockDocModel {
  let title = '';
  let caption = '';
  const nodeMap = new Map<string, BlockNodeItem>();
  const nodes: BlockNodeItem[] = [];
  const conns: BlockConnItem[] = [];
  let autoCol = 0;

  const ensure = (id: string, kind: BlockNodeItem['kind'], label: string, col: number, row: number) => {
    if (!nodeMap.has(id)) {
      const n: BlockNodeItem = { id, kind, label, col, row };
      nodeMap.set(id, n);
      nodes.push(n);
    }
  };

  let cid = 1;
  for (const raw of code.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    if (line.toLowerCase().startsWith('title:')) { title = line.slice(6).trim(); continue; }
    if (line.toLowerCase().startsWith('caption:')) { caption = line.slice(8).trim(); continue; }
    if (line.toLowerCase().startsWith('footer:')) { caption = line.slice(7).trim(); continue; }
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
      let kind: BlockNodeItem['kind'] = 'box';
      let label = spec || id;
      if (first === 'sum' || first === 'io' || first === 'dot' || first === 'box') {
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
      if (!nodeMap.has(from)) { ensure(from, 'box', from, autoCol, 0); autoCol += 1; }
      if (!nodeMap.has(to)) { ensure(to, 'box', to, autoCol, 0); autoCol += 1; }
      conns.push({ id: `blk_c_${cid++}`, from, to, label, sign });
    }
  }
  return { title, caption, nodes, conns };
}

export function blockPortRadius(kind: BlockNodeItem['kind']): [number, number] {
  return kind === 'sum' ? [13, 13] : kind === 'dot' ? [3, 3] : kind === 'io' ? [10, 10] : [28, 17];
}

export function drawBlockConnSVG(
  c: BlockConnItem,
  a: BlockNodeItem,
  b: BlockNodeItem,
  pos: (n: BlockNodeItem) => [number, number],
  pal: DiagramThemePalette,
): string {
  const [ax, ay] = pos(a);
  const [bx, by] = pos(b);
  const [arx, ary] = blockPortRadius(a.kind);
  const [brx, bry] = blockPortRadius(b.kind);
  let sx = ax, sy = ay, ex = bx, ey = by, dx = 1, dy = 0;
  const chunks: string[] = [];

  if (Math.abs(ay - by) < 1e-3) {
    dx = bx >= ax ? 1 : -1;
    sx = ax + dx * arx;
    ex = bx - dx * brx;
    chunks.push(`<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${pal.ink}" stroke-width="1.6"/>`);
  } else if (Math.abs(ax - bx) < 1e-3) {
    dx = 0;
    dy = by >= ay ? 1 : -1;
    sy = ay + dy * ary;
    ey = by - dy * bry;
    chunks.push(`<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${pal.ink}" stroke-width="1.6"/>`);
  } else if (a.kind === 'dot') {
    dx = bx >= ax ? 1 : -1;
    ex = bx - dx * brx;
    chunks.push(`<polyline points="${sx},${sy} ${sx},${ey} ${ex},${ey}" fill="none" stroke="${pal.ink}" stroke-width="1.6"/>`);
  } else {
    sx = ax + (bx >= ax ? arx : -arx);
    dx = 0;
    dy = by >= ay ? 1 : -1;
    ey = by - dy * bry;
    chunks.push(`<polyline points="${sx},${sy} ${ex},${sy} ${ex},${ey}" fill="none" stroke="${pal.ink}" stroke-width="1.6"/>`);
  }
  chunks.push(arrowHead(ex, ey, dx, dy, pal.ink));
  if (c.sign) {
    const lx = ex - dx * 12 + dy * 11;
    const ly = dx !== 0 ? ey - 9 : ey - dy * 10 - dx * 11 + 4;
    chunks.push(`<text x="${lx}" y="${ly}" text-anchor="middle" fill="${pal.ink}" font-size="13" font-weight="bold">${escSvg(c.sign)}</text>`);
  }
  if (c.label) {
    chunks.push(`<text x="${(sx + ex) / 2}" y="${(sy + ey) / 2 - 7}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(c.label)}</text>`);
  }
  return chunks.join('');
}

export function drawBlockNodeSVG(n: BlockNodeItem, x: number, y: number, pal: DiagramThemePalette): string {
  if (n.kind === 'box') {
    return (
      `<rect x="${x - 28}" y="${y - 17}" width="56" height="34" rx="2" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>` +
      `<text x="${x}" y="${y + 5}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(n.label)}</text>`
    );
  }
  if (n.kind === 'sum') {
    const r = 9.2;
    return (
      `<circle cx="${x}" cy="${y}" r="13" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>` +
      `<line x1="${x - r}" y1="${y - r}" x2="${x + r}" y2="${y + r}" stroke="${pal.ink}" stroke-width="1.3"/>` +
      `<line x1="${x - r}" y1="${y + r}" x2="${x + r}" y2="${y - r}" stroke="${pal.ink}" stroke-width="1.3"/>`
    );
  }
  if (n.kind === 'dot') {
    return `<circle cx="${x}" cy="${y}" r="3.2" fill="${pal.ink}"/>`;
  }
  return `<text x="${x}" y="${y + 5}" text-anchor="middle" fill="${pal.ink}" font-size="14.5" font-style="italic" font-weight="bold">${formatMathSVG(n.label)}</text>`;
}

function renderBlock(code: string, theme: 'dark' | 'light'): string {
  const pal = getDiagramPalette(theme);
  const model = parseBlock(code);
  if (model.nodes.length === 0) throw new Error('方框图为空');

  const nodeMap = new Map(model.nodes.map((n) => [n.id, n]));
  let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
  for (const n of model.nodes) {
    minC = Math.min(minC, n.col);
    maxC = Math.max(maxC, n.col);
    minR = Math.min(minR, n.row);
    maxR = Math.max(maxR, n.row);
  }
  const padX = 58;
  const padY = model.title ? 68 : 48;
  const pos = (n: { col: number; row: number }): [number, number] => [padX + (n.col - minC) * BLOCK_CELL_W, padY + (n.row - minR) * BLOCK_CELL_H];
  const w = padX * 2 + (maxC - minC) * BLOCK_CELL_W;
  const h = padY + 46 + (maxR - minR) * BLOCK_CELL_H + (model.caption ? 24 : 0);

  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Times New Roman, Noto Serif SC, sans-serif">`,
    `<rect width="100%" height="100%" fill="${pal.bg}" rx="8"/>`,
  ];
  if (model.title) out.push(`<text x="${w / 2}" y="25" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${formatMathSVG(model.title)}</text>`);
  for (const c of model.conns) {
    const a = nodeMap.get(c.from);
    const b = nodeMap.get(c.to);
    if (a && b) out.push(drawBlockConnSVG(c, a, b, pos, pal));
  }
  for (const n of model.nodes) {
    const [x, y] = pos(n);
    out.push(drawBlockNodeSVG(n, x, y, pal));
  }
  if (model.caption) out.push(`<text x="${w / 2}" y="${h - 10}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(model.caption)}</text>`);
  out.push('</svg>');
  return out.join('');
}

// ---------- Mechanics & Circuit ----------

export interface MechCircuitItem {
  id: string;
  cmd: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
  h: number;
  r: number;
  points?: [number, number][];
  label: string;
  flags: string[];
}

export interface MechCircuitDocModel {
  title: string;
  caption: string;
  items: MechCircuitItem[];
}

export function parseMechanicsCircuit(code: string): MechCircuitDocModel {
  let title = '';
  let caption = '';
  const items: MechCircuitItem[] = [];
  let seq = 1;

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
    const flags: string[] = [];
    const addFlagChunk = (chunk: string) => {
      chunk.split(',').forEach((sub) => {
        const f = sub.trim().toLowerCase();
        if (f && !flags.includes(f)) flags.push(f);
      });
    };
    const cIdx = rest.indexOf(':');
    if (cIdx >= 0) {
      const right = rest.slice(cIdx + 1).trim();
      rest = rest.slice(0, cIdx).trim();
      const segs = right.split('|');
      label = segs[0].trim();
      segs.slice(1).forEach(addFlagChunk);
    } else if (rest.includes('|')) {
      const pIdx = rest.indexOf('|');
      const segs = rest.slice(pIdx + 1).split('|');
      rest = rest.slice(0, pIdx).trim();
      segs.forEach(addFlagChunk);
    }

    const base: MechCircuitItem = {
      id: `mc_${seq++}`,
      cmd,
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      w: 76,
      h: 40,
      r: 18,
      label,
      flags,
    };

    if (cmd === 'mass' || cmd === 'network' || cmd === 'box' || cmd === 'rect') {
      const op = rest.indexOf('('), cp = rest.indexOf(')');
      if (op >= 0 && cp > op) {
        const c = parsePair(rest.slice(op, cp + 1));
        const dims = rest.slice(cp + 1).trim().split(/\s+/);
        if (c) {
          base.x1 = c[0];
          base.y1 = c[1];
          base.w = Number(dims[0]) || 76;
          base.h = Number(dims[1]) || 40;
          items.push(base);
        }
      }
    } else if (cmd === 'circle') {
      const op = rest.indexOf('('), cp = rest.indexOf(')');
      if (op >= 0 && cp > op) {
        const c = parsePair(rest.slice(op, cp + 1));
        if (c) {
          base.x1 = c[0];
          base.y1 = c[1];
          base.r = Number(rest.slice(cp + 1).trim().split(/\s+/)[0]) || 18;
          items.push(base);
        }
      }
    } else if (cmd === 'polyline') {
      const pts = rest.split('->').map(parsePair).filter((p): p is [number, number] => !!p);
      if (pts.length >= 2) {
        base.points = pts;
        base.x1 = pts[0][0];
        base.y1 = pts[0][1];
        base.x2 = pts[pts.length - 1][0];
        base.y2 = pts[pts.length - 1][1];
        items.push(base);
      }
    } else if (
      ['voltage', 'ac_source', 'current', 'csource', 'dep_source', 'controlled', 'meter', 'opamp', 'earth', 'terminal', 'port', 'open_node', 'node', 'label'].includes(cmd)
    ) {
      const c = parsePair(rest);
      if (c) {
        base.x1 = c[0];
        base.y1 = c[1];
        items.push(base);
      }
    } else {
      const pts = rest.split('->').map(parsePair);
      if (pts[0] && pts[1]) {
        base.x1 = pts[0][0];
        base.y1 = pts[0][1];
        base.x2 = pts[1][0];
        base.y2 = pts[1][1];
        items.push(base);
      }
    }
  }
  return { title, caption, items };
}

export function drawMechanicsCircuitItem(
  item: MechCircuitItem,
  pal: DiagramThemePalette,
): { svg: string; bounds: [number, number, number, number] } {
  const { cmd, x1, y1, x2, y2, w, h, r, label } = item;
  const flags = new Set(item.flags);
  const ldist = getMechNumFlag(item.flags, 'ldist') ?? getMechNumFlag(item.flags, 'dist');
  const customBody = getMechNumFlag(item.flags, 'body');
  const customPos = getMechNumFlag(item.flags, 'pos');
  const chunks: string[] = [];
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  const ex = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  const dOr = (def: number) => (ldist !== undefined && ldist > 0 ? ldist : def);

  if (cmd === 'ceiling' || cmd === 'ground') {
    ex(x1, y1); ex(x2, y2);
    chunks.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="2.2"/>`);
    const td = cmd === 'ground' ? 8 : -8;
    for (let hx = Math.min(x1, x2) + 4; hx <= Math.max(x1, x2) - 4; hx += 10) {
      chunks.push(`<line x1="${hx}" y1="${y1}" x2="${hx - 6}" y2="${y1 + td}" stroke="${pal.ink}" stroke-width="1.3"/>`);
    }
  } else if (cmd === 'spring' || cmd === 'resistor' || cmd === 'rbox' || cmd === 'resistor_box') {
    ex(x1, y1); ex(x2, y2);
    const useBox = cmd === 'rbox' || cmd === 'resistor_box' || flags.has('box') || flags.has('rect');
    const res = useBox
      ? drawResistorBox(x1, y1, x2, y2, pal.boxBg, pal.ink, customBody, customPos)
      : drawZigzag(x1, y1, x2, y2, 7, 10, pal.ink, customBody, customPos);
    chunks.push(res.svg);
    if (label) {
      const vertical = Math.abs(x2 - x1) < Math.abs(y2 - y1);
      const off = dOr(15);
      chunks.push(vertical
        ? `<text x="${res.mx + off}" y="${res.my + 5}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
        : `<text x="${res.mx}" y="${res.my - off}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
    }
  } else if (cmd === 'inductor') {
    ex(x1, y1); ex(x2, y2);
    const res = drawCoils(x1, y1, x2, y2, 4, 8, pal.ink, customBody, customPos);
    chunks.push(res.svg);
    if (label) {
      const vertical = Math.abs(x2 - x1) < Math.abs(y2 - y1);
      const off = dOr(15);
      chunks.push(vertical
        ? `<text x="${res.mx + off}" y="${res.my + 5}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
        : `<text x="${res.mx}" y="${res.my - off}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
    }
  } else if (cmd === 'capacitor') {
    ex(x1, y1); ex(x2, y2);
    const res = drawCapacitor(x1, y1, x2, y2, pal.ink, customBody, customPos);
    chunks.push(res.svg);
    if (label) {
      const vertical = Math.abs(x2 - x1) < Math.abs(y2 - y1);
      const off = dOr(15);
      chunks.push(vertical
        ? `<text x="${res.mx + off}" y="${res.my + 5}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
        : `<text x="${res.mx}" y="${res.my - off}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
    }
  } else if (cmd === 'diode') {
    ex(x1, y1); ex(x2, y2);
    const res = drawDiode(x1, y1, x2, y2, pal.boxBg, pal.ink, customBody, customPos);
    chunks.push(res.svg);
    if (label) {
      const vertical = Math.abs(x2 - x1) < Math.abs(y2 - y1);
      const off = dOr(15);
      chunks.push(vertical
        ? `<text x="${res.mx + off}" y="${res.my + 5}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
        : `<text x="${res.mx}" y="${res.my - off}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
    }
  } else if (cmd === 'switch') {
    ex(x1, y1); ex(x2, y2);
    const res = drawSwitch(x1, y1, x2, y2, pal.bg, pal.ink, flags.has('closed'), customBody, customPos);
    chunks.push(res.svg);
    if (label) chunks.push(`<text x="${res.mx}" y="${res.my - dOr(15)}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'damper') {
    ex(x1, y1); ex(x2, y2);
    const res = drawDamper(x1, y1, x2, y2, pal.ink, customBody, customPos);
    chunks.push(res.svg);
    if (label) chunks.push(`<text x="${res.mx - (dOr(15) + 8)}" y="${res.my + 5}" text-anchor="end" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'mass' || cmd === 'network' || cmd === 'box' || cmd === 'rect') {
    ex(x1 - w / 2, y1 - h / 2); ex(x1 + w / 2, y1 + h / 2);
    const rx = flags.has('round') ? '8' : '2';
    const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
    chunks.push(`<rect x="${x1 - w / 2}" y="${y1 - h / 2}" width="${w}" height="${h}" rx="${rx}" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="2"${dash}/>`);
    const yShift = ldist !== undefined ? -ldist : 5;
    if (label) chunks.push(`<text x="${x1}" y="${y1 + yShift}" text-anchor="middle" fill="${pal.ink}" font-size="15" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'circle') {
    ex(x1 - r, y1 - r); ex(x1 + r, y1 + r);
    const fillCol = flags.has('fill') ? pal.boxBg : 'none';
    const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
    chunks.push(`<circle cx="${x1}" cy="${y1}" r="${r}" fill="${fillCol}" stroke="${pal.ink}" stroke-width="1.8"${dash}/>`);
    const yShift = ldist !== undefined ? -(r + ldist * 0.45) : 5;
    if (label) chunks.push(`<text x="${x1}" y="${y1 + yShift}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'wire' || cmd === 'line') {
    ex(x1, y1); ex(x2, y2);
    const sw = flags.has('thick') ? 2.6 : 1.8;
    const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
    chunks.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="${sw}"${dash}/>`);
    if (label) chunks.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - dOr(15)}" text-anchor="middle" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'polyline' && item.points && item.points.length >= 2) {
    item.points.forEach(([px, py]) => ex(px, py));
    const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
    chunks.push(`<polyline points="${item.points.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ')}" fill="none" stroke="${pal.ink}" stroke-width="1.8" stroke-linejoin="round"${dash}/>`);
    const last = item.points[item.points.length - 1];
    const prev = item.points[item.points.length - 2];
    if (flags.has('arrow')) {
      const dist = Math.hypot(last[0] - prev[0], last[1] - prev[1]);
      if (dist > 0) chunks.push(arrowHead(last[0], last[1], (last[0] - prev[0]) / dist, (last[1] - prev[1]) / dist, pal.ink));
    }
    if (label) chunks.push(`<text x="${last[0] + 10}" y="${last[1] - dOr(15)}" text-anchor="middle" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'arrow' || cmd === 'force' || cmd === 'disp') {
    ex(x1, y1); ex(x2, y2);
    if (cmd === 'disp') chunks.push(`<line x1="${x1 - 10}" y1="${y1}" x2="${x1 + 10}" y2="${y1}" stroke="${pal.ink}" stroke-width="1.6"/>`);
    const dash = flags.has('dashed') ? ' stroke-dasharray="5,4"' : '';
    chunks.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="1.6"${dash}/>`);
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist > 0) {
      chunks.push(arrowHead(x2, y2, dx / dist, dy / dist, pal.ink));
      if (flags.has('both')) chunks.push(arrowHead(x1, y1, -dx / dist, -dy / dist, pal.ink));
    }
    if (label) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      if (Math.abs(dx) >= Math.abs(dy)) {
        chunks.push(`<text x="${mx}" y="${my - dOr(15)}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      } else if (flags.has('left') || x1 < 130) {
        chunks.push(`<text x="${mx - dOr(15)}" y="${my + 5}" text-anchor="end" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      } else {
        chunks.push(`<text x="${mx + dOr(15)}" y="${my + 5}" text-anchor="start" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    }
  } else if (cmd === 'iarrow' || cmd === 'current_arrow') {
    ex(x1, y1); ex(x2, y2);
    chunks.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="1.6"/>`);
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist > 0) chunks.push(arrowHead(x2, y2, dx / dist, dy / dist, pal.ink));
    if (label) {
      if (flags.has('top')) {
        chunks.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - dOr(15)}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      } else if (flags.has('bottom')) {
        chunks.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 + dOr(15) + 4}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      } else if (Math.abs(dx) >= Math.abs(dy)) {
        const anchor = dx < 0 ? 'end' : 'start';
        const lx = dx < 0 ? x2 - dOr(15) : x2 + dOr(15);
        ex(lx, y2);
        chunks.push(`<text x="${lx}" y="${y2 + 4}" text-anchor="${anchor}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      } else {
        chunks.push(`<text x="${x2 + dOr(15)}" y="${(y1 + y2) / 2 + 4}" text-anchor="start" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
      }
    }
  } else if (cmd === 'vbar' || cmd === 'uarrow' || cmd === 'dimarrow') {
    ex(x1, y1); ex(x2, y2);
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist > 0) {
      const ux = dx / dist, uy = dy / dist;
      const px = -uy * 10, py = ux * 10;
      chunks.push(`<line x1="${x1 - px}" y1="${y1 - py}" x2="${x1 + px}" y2="${y1 + py}" stroke="${pal.ink}" stroke-width="1.4"/>`);
      chunks.push(`<line x1="${x2 - px}" y1="${y2 - py}" x2="${x2 + px}" y2="${y2 + py}" stroke="${pal.ink}" stroke-width="1.4"/>`);
      chunks.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ink}" stroke-width="1.5"/>`);
      chunks.push(arrowHead(x1, y1, -ux, -uy, pal.ink));
      chunks.push(arrowHead(x2, y2, ux, uy, pal.ink));
    }
    if (label) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      chunks.push(Math.abs(dx) >= Math.abs(dy)
        ? `<text x="${mx}" y="${my - dOr(15)}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`
        : `<text x="${mx + dOr(15)}" y="${my + 4}" text-anchor="start" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
    }
  } else if (cmd === 'polarity') {
    ex(x1, y1); ex(x2, y2);
    chunks.push(`<text x="${x1}" y="${y1 + 4}" text-anchor="middle" fill="${pal.ink}" font-size="13" font-weight="bold">+</text>`);
    chunks.push(`<text x="${x2}" y="${y2 + 4}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-weight="bold">−</text>`);
    if (label) chunks.push(`<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 + (ldist !== undefined ? -ldist + 10 : 4)}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'voltage' || cmd === 'ac_source') {
    ex(x1 - 24, y1 - 16); ex(x1 + 24, y1 + 16);
    chunks.push(`<circle cx="${x1}" cy="${y1}" r="15" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
    chunks.push(cmd === 'ac_source'
      ? `<path d="M ${x1 - 8} ${y1} Q ${x1 - 4} ${y1 - 7} ${x1} ${y1} T ${x1 + 8} ${y1}" fill="none" stroke="${pal.ink}" stroke-width="1.5"/>`
      : `<text x="${x1}" y="${y1 - 4}" text-anchor="middle" fill="${pal.ink}" font-size="12" font-weight="bold">+</text><text x="${x1}" y="${y1 + 11}" text-anchor="middle" fill="${pal.ink}" font-size="13" font-weight="bold">−</text>`);
    if (label) chunks.push(`<text x="${x1 - (dOr(15) + 8)}" y="${y1 + 5}" text-anchor="end" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'current' || cmd === 'csource') {
    ex(x1 - 24, y1 - 16); ex(x1 + 24, y1 + 16);
    chunks.push(`<circle cx="${x1}" cy="${y1}" r="15" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
    if (flags.has('down')) {
      chunks.push(`<line x1="${x1}" y1="${y1 - 8}" x2="${x1}" y2="${y1 + 8}" stroke="${pal.ink}" stroke-width="1.6"/>`);
      chunks.push(arrowHead(x1, y1 + 9, 0, 1, pal.ink));
    } else if (flags.has('left')) {
      chunks.push(`<line x1="${x1 + 8}" y1="${y1}" x2="${x1 - 8}" y2="${y1}" stroke="${pal.ink}" stroke-width="1.6"/>`);
      chunks.push(arrowHead(x1 - 9, y1, -1, 0, pal.ink));
    } else if (flags.has('right')) {
      chunks.push(`<line x1="${x1 - 8}" y1="${y1}" x2="${x1 + 8}" y2="${y1}" stroke="${pal.ink}" stroke-width="1.6"/>`);
      chunks.push(arrowHead(x1 + 9, y1, 1, 0, pal.ink));
    } else {
      chunks.push(`<line x1="${x1}" y1="${y1 + 8}" x2="${x1}" y2="${y1 - 8}" stroke="${pal.ink}" stroke-width="1.6"/>`);
      chunks.push(arrowHead(x1, y1 - 9, 0, -1, pal.ink));
    }
    if (label) chunks.push(`<text x="${x1 - (dOr(15) + 8)}" y="${y1 + 5}" text-anchor="end" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'dep_source' || cmd === 'controlled') {
    ex(x1 - 24, y1 - 18); ex(x1 + 24, y1 + 18);
    chunks.push(`<polygon points="${x1},${y1 - 17} ${x1 + 17},${y1} ${x1},${y1 + 17} ${x1 - 17},${y1}" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
    if (flags.has('current')) {
      chunks.push(`<line x1="${x1}" y1="${y1 + 7}" x2="${x1}" y2="${y1 - 7}" stroke="${pal.ink}" stroke-width="1.5"/>`);
      chunks.push(arrowHead(x1, y1 - 8, 0, -1, pal.ink));
    } else {
      chunks.push(`<text x="${x1}" y="${y1 - 4}" text-anchor="middle" fill="${pal.ink}" font-size="11" font-weight="bold">+</text><text x="${x1}" y="${y1 + 10}" text-anchor="middle" fill="${pal.ink}" font-size="12" font-weight="bold">−</text>`);
    }
    if (label) chunks.push(`<text x="${x1 + (dOr(15) + 8)}" y="${y1 + 5}" text-anchor="start" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'meter') {
    ex(x1 - 20, y1 - 16); ex(x1 + 20, y1 + 16);
    chunks.push(`<circle cx="${x1}" cy="${y1}" r="15" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
    chunks.push(`<text x="${x1}" y="${y1 + 5}" text-anchor="middle" fill="${pal.ink}" font-size="14" font-weight="bold">${formatMathSVG(label || 'V')}</text>`);
  } else if (cmd === 'opamp') {
    ex(x1 - 35, y1 - 32); ex(x1 + 35, y1 + 32);
    chunks.push(`<rect x="${x1 - 28}" y="${y1 - 30}" width="56" height="60" fill="${pal.boxBg}" stroke="${pal.ink}" stroke-width="2"/>`);
    chunks.push(`<text x="${x1 - 22}" y="${y1 - 8.5}" fill="${pal.ink}" font-size="14" font-weight="bold">−</text><text x="${x1 - 22}" y="${y1 + 19.5}" fill="${pal.ink}" font-size="14" font-weight="bold">+</text>`);
    chunks.push(`<polygon points="${x1 - 5},${y1 - 22} ${x1 - 5},${y1 - 10} ${x1 + 6},${y1 - 16}" fill="none" stroke="${pal.ink}" stroke-width="1.5" stroke-linejoin="round"/>`);
    chunks.push(`<text x="${x1 + 10}" y="${y1 - 11.5}" fill="${pal.ink}" font-size="14">∞</text>`);
    if (label) chunks.push(`<text x="${x1 + 2}" y="${y1 + 17}" text-anchor="middle" fill="${pal.ink}" font-size="12">${formatMathSVG(label)}</text>`);
  } else if (cmd === 'earth') {
    ex(x1 - 16, y1); ex(x1 + 16, y1 + 18);
    chunks.push(`<line x1="${x1}" y1="${y1}" x2="${x1}" y2="${y1 + 8}" stroke="${pal.ink}" stroke-width="1.8"/><line x1="${x1 - 13}" y1="${y1 + 8}" x2="${x1 + 13}" y2="${y1 + 8}" stroke="${pal.ink}" stroke-width="2"/><line x1="${x1 - 8}" y1="${y1 + 13}" x2="${x1 + 8}" y2="${y1 + 13}" stroke="${pal.ink}" stroke-width="1.8"/><line x1="${x1 - 3.5}" y1="${y1 + 18}" x2="${x1 + 3.5}" y2="${y1 + 18}" stroke="${pal.ink}" stroke-width="1.6"/>`);
  } else if (cmd === 'terminal' || cmd === 'port' || cmd === 'open_node') {
    ex(x1 - 8, y1 - 8); ex(x1 + 8, y1 + 8);
    chunks.push(`<circle cx="${x1}" cy="${y1}" r="4.2" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="1.8"/>`);
    if (label) {
      const { tx, ty, anchor } = terminalLabelPos(x1, y1, flags, ldist);
      chunks.push(`<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(label)}</text>`);
    }
  } else if (cmd === 'node' || cmd === 'label') {
    ex(x1 - 14, y1 - 10); ex(x1 + 14, y1 + 10);
    if (cmd === 'node') {
      const halo = pal.bg === '#0b1e29' ? ` stroke="${pal.ink}" stroke-width="0.9"` : '';
      chunks.push(`<circle cx="${x1}" cy="${y1}" r="3.8" fill="#000000"${halo}/>`);
    }
    if (label) {
      const off = dOr(15);
      chunks.push(`<text x="${cmd === 'node' ? (x1 + off * 0.74).toFixed(1) : x1}" y="${cmd === 'node' ? (y1 - off * 0.68).toFixed(1) : y1 + 4}" text-anchor="${cmd === 'node' ? 'start' : 'middle'}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(label)}</text>`);
    }
  }

  if (minX > maxX) return { svg: '', bounds: [0, 0, 0, 0] };
  return { svg: chunks.join(''), bounds: [minX, minY, maxX, maxY] };
}

function renderMechanicsCircuit(code: string, theme: 'dark' | 'light'): string {
  const pal = getDiagramPalette(theme);
  const model = parseMechanicsCircuit(code);
  const elems: string[] = [];
  let hasBounds = false;
  let minX = 0, maxX = 240, minY = 0, maxY = 140;
  const expand = (bx1: number, by1: number, bx2: number, by2: number) => {
    if (!hasBounds) {
      minX = bx1 - 48;
      maxX = bx2 + 48;
      minY = by1 - 42;
      maxY = by2 + 42;
      hasBounds = true;
      return;
    }
    minX = Math.min(minX, bx1 - 48);
    maxX = Math.max(maxX, bx2 + 48);
    minY = Math.min(minY, by1 - 42);
    maxY = Math.max(maxY, by2 + 42);
  };

  for (const item of model.items) {
    const { svg, bounds } = drawMechanicsCircuitItem(item, pal);
    if (!svg) continue;
    elems.push(svg);
    expand(bounds[0], bounds[1], bounds[2], bounds[3]);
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
  if (model.title) minY -= 26;
  if (model.caption) maxY += 26;
  const vw = maxX - minX, vh = maxY - minY;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${vw} ${vh}" width="${vw}" height="${vh}" font-family="Times New Roman, Noto Serif SC, serif"><rect x="${minX}" y="${minY}" width="${vw}" height="${vh}" fill="${pal.bg}" rx="8"/>${model.title ? `<text x="${(minX + maxX) / 2}" y="${minY + 22}" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${formatMathSVG(model.title)}</text>` : ''}${elems.join('')}${model.caption ? `<text x="${(minX + maxX) / 2}" y="${maxY - 10}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(model.caption)}</text>` : ''}</svg>`;
}

// ---------- Geometry ----------

export interface GeometryItem {
  id: string;
  cmd: 'grid' | 'axes' | 'point' | 'segment' | 'line' | 'vector' | 'triangle' | 'polygon' | 'circle' | 'angle';
  name?: string;
  x1: number;
  y1: number;
  w: number;
  h: number;
  r: number;
  refs: string[];
  label: string;
  dashed: boolean;
}

export interface GeometryDocModel {
  title: string;
  caption: string;
  items: GeometryItem[];
}

export function parseGeometry(code: string): GeometryDocModel {
  let title = '';
  let caption = '';
  const items: GeometryItem[] = [];
  let seq = 1;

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
    const cmd = fields[0].toLowerCase() as GeometryItem['cmd'];
    const rest = line.slice(fields[0].length).trim();

    if (cmd === 'axes' || cmd === 'grid') {
      items.push({
        id: `geo_${seq++}`,
        cmd,
        x1: 0,
        y1: 0,
        w: Number(fields[1]) || 360,
        h: Number(fields[2]) || 260,
        r: 0,
        refs: [],
        label,
        dashed,
      });
    } else if (cmd === 'point') {
      const op = rest.indexOf('('), cp = rest.indexOf(')');
      if (op > 0 && cp > op) {
        const name = rest.slice(0, op).trim();
        const pt = parsePair(rest.slice(op, cp + 1));
        if (pt) {
          items.push({
            id: `geo_${seq++}`,
            cmd: 'point',
            name,
            x1: pt[0],
            y1: pt[1],
            w: 0,
            h: 0,
            r: 4,
            refs: [],
            label,
            dashed,
          });
        }
      }
    } else if (cmd === 'segment' || cmd === 'line' || cmd === 'vector') {
      const parts = rest.includes('->') ? rest.split('->') : rest.split('--');
      if (parts.length === 2) {
        items.push({
          id: `geo_${seq++}`,
          cmd,
          x1: 0,
          y1: 0,
          w: 0,
          h: 0,
          r: 0,
          refs: [parts[0].trim(), parts[1].trim()],
          label,
          dashed,
        });
      }
    } else if (cmd === 'triangle' || cmd === 'polygon') {
      const refs = rest.split(/\s+/).map((x) => x.trim()).filter(Boolean);
      if (refs.length >= 3) {
        items.push({ id: `geo_${seq++}`, cmd, x1: 0, y1: 0, w: 0, h: 0, r: 0, refs, label, dashed });
      }
    } else if (cmd === 'circle') {
      const op = rest.indexOf('('), cp = rest.indexOf(')');
      if (op >= 0 && cp > op) {
        const c = parsePair(rest.slice(op, cp + 1));
        const rad = Number(rest.slice(cp + 1).trim()) || 50;
        if (c) {
          items.push({ id: `geo_${seq++}`, cmd: 'circle', x1: c[0], y1: c[1], w: 0, h: 0, r: rad, refs: [], label, dashed });
        }
      }
    } else if (cmd === 'angle') {
      const toks = rest.split(/\s+/).map((x) => x.trim()).filter(Boolean);
      if (toks.length >= 3) {
        items.push({ id: `geo_${seq++}`, cmd: 'angle', x1: 0, y1: 0, w: 0, h: 0, r: 24, refs: toks.slice(0, 3), label, dashed });
      }
    }
  }
  return { title, caption, items };
}

export function buildGeometryPointMap(items: GeometryItem[]): Map<string, [number, number]> {
  const map = new Map<string, [number, number]>();
  for (const it of items) {
    if (it.cmd === 'point' && it.name) {
      map.set(it.name, [it.x1, it.y1]);
    }
  }
  return map;
}

export function drawGeometryItem(
  it: GeometryItem,
  points: Map<string, [number, number]>,
  pal: DiagramThemePalette,
): { svg: string; bounds: [number, number, number, number] } {
  const resolve = (tk: string): [number, number] | null => points.get(tk.trim()) || parsePair(tk);
  const chunks: string[] = [];
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  const ex = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };

  if (it.cmd === 'axes' || it.cmd === 'grid') {
    ex(0, 0); ex(it.w, it.h);
    for (let x = 0; x <= it.w; x += 40) chunks.push(`<line x1="${x}" y1="0" x2="${x}" y2="${it.h}" stroke="${pal.muted}" stroke-opacity="0.2" stroke-width="1"/>`);
    for (let y = 0; y <= it.h; y += 40) chunks.push(`<line x1="0" y1="${y}" x2="${it.w}" y2="${y}" stroke="${pal.muted}" stroke-opacity="0.2" stroke-width="1"/>`);
  } else if (it.cmd === 'point') {
    ex(it.x1 - 8, it.y1 - 8); ex(it.x1 + 8, it.y1 + 8);
    chunks.push(`<circle cx="${it.x1}" cy="${it.y1}" r="4" fill="${pal.accent}"/>`);
    const lbl = it.label || it.name || '';
    if (lbl) chunks.push(`<text x="${it.x1 + 8}" y="${it.y1 - 8}" fill="${pal.ink}" font-size="14" font-style="italic">${formatMathSVG(lbl)}</text>`);
  } else if (it.cmd === 'segment' || it.cmd === 'line' || it.cmd === 'vector') {
    if (it.refs.length >= 2) {
      const p1 = resolve(it.refs[0]), p2 = resolve(it.refs[1]);
      if (p1 && p2) {
        ex(p1[0], p1[1]); ex(p2[0], p2[1]);
        const col = it.cmd === 'vector' ? pal.accent : pal.ink;
        chunks.push(`<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="${col}" stroke-width="2"${it.dashed ? ' stroke-dasharray="6,4"' : ''}/>`);
        if (it.cmd === 'vector') {
          const dist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
          if (dist > 0) chunks.push(arrowHead(p2[0], p2[1], (p2[0] - p1[0]) / dist, (p2[1] - p1[1]) / dist, col));
        }
        if (it.label) chunks.push(`<text x="${(p1[0] + p2[0]) / 2}" y="${(p1[1] + p2[1]) / 2 - 10}" text-anchor="middle" fill="${pal.ink}" font-size="13.5" font-style="italic">${formatMathSVG(it.label)}</text>`);
      }
    }
  } else if (it.cmd === 'triangle' || it.cmd === 'polygon') {
    const pts = it.refs.map(resolve).filter((x): x is [number, number] => !!x);
    pts.forEach(([x, y]) => ex(x, y));
    if (pts.length >= 3) chunks.push(`<polygon points="${pts.map(([x, y]) => `${x},${y}`).join(' ')}" fill="${pal.accent}" fill-opacity="0.18" stroke="${pal.ink}" stroke-width="2"/>`);
  } else if (it.cmd === 'circle') {
    ex(it.x1 - it.r, it.y1 - it.r); ex(it.x1 + it.r, it.y1 + it.r);
    chunks.push(`<circle cx="${it.x1}" cy="${it.y1}" r="${it.r}" fill="none" stroke="${pal.ink}" stroke-width="2"${it.dashed ? ' stroke-dasharray="6,4"' : ''}/>`);
    if (it.label) chunks.push(`<text x="${it.x1}" y="${it.y1 - it.r - 8}" text-anchor="middle" fill="${pal.ink}" font-size="13">${formatMathSVG(it.label)}</text>`);
  } else if (it.cmd === 'angle' && it.refs.length >= 3) {
    const p1 = resolve(it.refs[0]), v = resolve(it.refs[1]), p2 = resolve(it.refs[2]);
    if (p1 && v && p2) {
      const a1 = Math.atan2(p1[1] - v[1], p1[0] - v[0]);
      const a2 = Math.atan2(p2[1] - v[1], p2[0] - v[0]);
      const rad = 24;
      ex(v[0] - rad, v[1] - rad); ex(v[0] + rad, v[1] + rad);
      let diff = a2 - a1;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      chunks.push(`<path d="M ${(v[0] + rad * Math.cos(a1)).toFixed(1)} ${(v[1] + rad * Math.sin(a1)).toFixed(1)} A ${rad} ${rad} 0 0 ${diff < 0 ? 0 : 1} ${(v[0] + rad * Math.cos(a2)).toFixed(1)} ${(v[1] + rad * Math.sin(a2)).toFixed(1)}" fill="none" stroke="${pal.accent}" stroke-width="1.8"/>`);
      if (it.label) chunks.push(`<text x="${(v[0] + 36 * Math.cos(a1 + diff / 2)).toFixed(1)}" y="${(v[1] + 36 * Math.sin(a1 + diff / 2) + 4).toFixed(1)}" text-anchor="middle" fill="${pal.accent}" font-size="13" font-style="italic">${formatMathSVG(it.label)}</text>`);
    }
  }

  if (minX > maxX) return { svg: '', bounds: [0, 0, 0, 0] };
  return { svg: chunks.join(''), bounds: [minX, minY, maxX, maxY] };
}

function renderGeometry(code: string, theme: 'dark' | 'light'): string {
  const pal = getDiagramPalette(theme);
  const model = parseGeometry(code);
  const points = buildGeometryPointMap(model.items);
  const elems: string[] = [];
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;

  for (const it of model.items) {
    const { svg, bounds } = drawGeometryItem(it, points, pal);
    if (!svg) continue;
    elems.push(svg);
    minX = Math.min(minX, bounds[0] - 40);
    maxX = Math.max(maxX, bounds[2] + 40);
    minY = Math.min(minY, bounds[1] - 40);
    maxY = Math.max(maxY, bounds[3] + 40);
  }
  if (elems.length === 0) throw new Error('未识别到有效几何作图语句');
  if (model.title) minY -= 24;
  if (model.caption) maxY += 26;
  const vw = maxX - minX, vh = maxY - minY;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${vw} ${vh}" width="${vw}" height="${vh}" font-family="Times New Roman, Noto Serif SC, serif"><rect x="${minX}" y="${minY}" width="${vw}" height="${vh}" fill="${pal.bg}" rx="8"/>${model.title ? `<text x="${(minX + maxX) / 2}" y="${minY + 22}" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${formatMathSVG(model.title)}</text>` : ''}${elems.join('')}${model.caption ? `<text x="${(minX + maxX) / 2}" y="${maxY - 10}" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(model.caption)}</text>` : ''}</svg>`;
}

function safeEvalMath(expr: string, x: number, y: number): number {
  const clean = expr
    .replace(/\*\*/g, '^')
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\be\b/gi, String(Math.E));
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
  const pal = getDiagramPalette(theme);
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
    const rawPts: any[] = Array.isArray(spec.points) ? spec.points : [];
    const parsedPts = rawPts
      .map((p: any) => {
        if (Array.isArray(p) && p.length >= 2) {
          const zRaw = p.length >= 3 && p[2] !== null && p[2] !== undefined && p[2] !== '' ? Number(p[2]) : undefined;
          return { x: Number(p[0]) || 0, y: Number(p[1]) || 0, z: zRaw, label: p[3] ? String(p[3]) : '', color: '#ef4444' };
        }
        if (p && typeof p === 'object') {
          const zRaw = p.z !== null && p.z !== undefined && p.z !== '' ? Number(p.z) : undefined;
          return { x: Number(p.x) || 0, y: Number(p.y) || 0, z: zRaw, label: p.label ? String(p.label) : '', color: String(p.color || '#ef4444') };
        }
        return null;
      })
      .filter((p): p is { x: number; y: number; z: number | undefined; label: string; color: string } => !!p);
    for (const pt of parsedPts) {
      if (pt.z !== undefined && Number.isFinite(pt.z)) {
        zMin = Math.min(zMin, pt.z);
        zMax = Math.max(zMax, pt.z);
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
    const projPoint3d = (x: number, y: number, z: number) => {
      const nx = Math.abs(xmax - xmin) < 1e-6 ? 0 : -1 + (2 * (x - xmin)) / (xmax - xmin);
      const ny = Math.abs(ymax - ymin) < 1e-6 ? 0 : -1 + (2 * (y - ymin)) / (ymax - ymin);
      const nz = ((z - zMin) / (zMax - zMin) - 0.5) * 1.4;
      return { sx: 260 + (nx - ny) * 135, sy: 230 + (nx + ny) * 65 - nz * 115 };
    };
    const ptMarks: string[] = [];
    for (const pt of parsedPts) {
      const surfZ = safeEvalMath(expr, pt.x, pt.y);
      const zUse = pt.z !== undefined && Number.isFinite(pt.z) ? pt.z : surfZ;
      const pTop = projPoint3d(pt.x, pt.y, zUse);
      if (Math.abs(zUse - surfZ) > 1e-4) {
        const pSurf = projPoint3d(pt.x, pt.y, surfZ);
        ptMarks.push(`<line x1="${pSurf.sx.toFixed(1)}" y1="${pSurf.sy.toFixed(1)}" x2="${pTop.sx.toFixed(1)}" y2="${pTop.sy.toFixed(1)}" stroke="${pt.color}" stroke-width="1.5" stroke-dasharray="3,2"/>`);
        ptMarks.push(`<circle cx="${pSurf.sx.toFixed(1)}" cy="${pSurf.sy.toFixed(1)}" r="2.5" fill="none" stroke="${pt.color}" stroke-width="1.2"/>`);
      }
      ptMarks.push(`<circle cx="${pTop.sx.toFixed(1)}" cy="${pTop.sy.toFixed(1)}" r="5.5" fill="${pal.bg}" fill-opacity="0.88"/>`);
      ptMarks.push(`<circle cx="${pTop.sx.toFixed(1)}" cy="${pTop.sy.toFixed(1)}" r="3.8" fill="${pt.color}" stroke="${pal.ink}" stroke-width="1"/>`);
      const lbl = pt.label?.trim() || `(${pt.x}, ${pt.y}, ${Number(zUse.toFixed(2))})`;
      ptMarks.push(`<text x="${(pTop.sx + 7).toFixed(1)}" y="${(pTop.sy - 7).toFixed(1)}" fill="${pt.color}" stroke="${pal.bg}" stroke-width="3" paint-order="stroke" font-size="12" font-weight="bold">${formatMathSVG(lbl)}</text>`);
    }
    const cap3d = (spec.caption || spec.footer || '').trim();
    const h3d = cap3d ? 424 : 400;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 ${h3d}" width="520" height="${h3d}" font-family="Noto Sans SC, sans-serif"><rect width="520" height="${h3d}" fill="${pal.bg}" rx="8"/><text x="260" y="28" text-anchor="middle" fill="${pal.ink}" font-size="15" font-weight="bold">${formatMathSVG(spec.title || `z = ${expr}`)}</text>${quads.join('')}${ptMarks.join('')}${cap3d ? `<text x="260" y="414" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(cap3d)}</text>` : ''}</svg>`;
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 ${hVF}" width="460" height="${hVF}" font-family="Noto Sans SC, sans-serif"><rect width="460" height="${hVF}" fill="${pal.bg}" rx="8"/><text x="230" y="26" text-anchor="middle" fill="${pal.ink}" font-size="14" font-weight="bold">${formatMathSVG(spec.title || `F = (${uExpr}, ${vExpr})`)}</text><line x1="50" y1="215" x2="410" y2="215" stroke="${pal.muted}" stroke-opacity="0.35" stroke-width="1.2"/><line x1="230" y1="50" x2="230" y2="380" stroke="${pal.muted}" stroke-opacity="0.35" stroke-width="1.2"/>${arrows.join('')}${capVF ? `<text x="230" y="414" text-anchor="middle" fill="${pal.muted}" font-size="12.5">${formatMathSVG(capVF)}</text>` : ''}</svg>`;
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
    case 'chemistry':
      return renderChemistrySVG(code, theme);
    case 'geology':
      return renderGeologySVG(code, theme);
    case 'draw':
      return renderDrawSVG(code, theme);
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
