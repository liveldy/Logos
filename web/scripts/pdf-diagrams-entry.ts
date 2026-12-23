import mermaid from 'mermaid';
import functionPlot from 'function-plot';
import embed from 'vega-embed';
// @ts-ignore
import WaveDrom from 'wavedrom';

declare global {
  interface Window {
    __LOGOS_RENDER_PDF_DIAGRAMS__?: (root?: HTMLElement | null) => Promise<void>;
    __LOGOS_PDF_DIAGRAMS_DONE__?: boolean;
  }
}

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
  a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ',
  n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
};
const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  n: 'ⁿ', i: 'ⁱ',
};
const LATEX_UNICODE_MAP: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ',
  tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  infty: '∞', cdot: '·', times: '×', pm: '±', mp: '∓', div: '÷',
  leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈',
  equiv: '≡', propto: '∝', partial: '∂', nabla: '∇', sum: '∑', prod: '∏',
  int: '∫', sqrt: '√', rightarrow: '→', to: '→', leftarrow: '←',
  leftrightarrow: '↔', Rightarrow: '⇒', uparrow: '↑', downarrow: '↓',
  rightleftharpoons: '⇌', degree: '°', circ: '°',
};

function formatPlainMathText(raw: string): string {
  if (!raw || !/[\\$*_`^]/.test(raw)) return raw;
  const toMap = (s: string, tbl: Record<string, string>, fbPrefix: string) => {
    const out = Array.from(s).map((c) => tbl[c]);
    return out.every(Boolean) ? out.join('') : `${fbPrefix}${s}`;
  };
  let s = raw
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1');
  s = s.replace(/\$([^$\n]+)\$/g, '$1').replace(/\\\(([^)]+)\\\)/g, '$1');
  s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit)\{([^{}]+)\}/g, '$1');
  s = s.replace(/\\([A-Za-z]+)/g, (m, cmd) => LATEX_UNICODE_MAP[cmd] || m);
  s = s.replace(/_\{([^{}]+)\}/g, (_m, sub) => toMap(sub, SUBSCRIPT_MAP, '_'));
  s = s.replace(/_([A-Za-z0-9])/g, (_m, sub) => SUBSCRIPT_MAP[sub] || `_${sub}`);
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, sup) => toMap(sup, SUPERSCRIPT_MAP, '^'));
  s = s.replace(/\^([0-9+\-ni])/g, (_m, sup) => SUPERSCRIPT_MAP[sup] || `^${sup}`);
  return s;
}

function formatSpecStrings(val: any): any {
  if (typeof val === 'string') return formatPlainMathText(val);
  if (Array.isArray(val)) return val.map(formatSpecStrings);
  if (val && typeof val === 'object') {
    const next: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === 'fn' || k === 'wave' || k === 'color' || k === 'mark' || k === 'type') {
        next[k] = v;
      } else {
        next[k] = formatSpecStrings(v);
      }
    }
    return next;
  }
  return val;
}

function normalizeSVG(raw: string): string {
  let out = raw.trim().replace(/^<\?xml[^>]*\?>\s*/i, '');
  const endTag = out.indexOf('>');
  if (endTag > 0 && out.slice(0, 4).toLowerCase() === '<svg') {
    let open = out.slice(0, endTag);
    const vbMatch = open.match(/viewBox=["']\s*[-0-9.]+\s+[-0-9.]+\s+([0-9.]+)\s+([0-9.]+)\s*["']/i);
    if (vbMatch) {
      const vw = Math.round(Number(vbMatch[1]) * 100) / 100;
      const vh = Math.round(Number(vbMatch[2]) * 100) / 100;
      if (vw > 0 && vh > 0) {
        open = open.replace(/\s+width\s*=\s*["'][^"']*["']/i, '');
        open = open.replace(/\s+height\s*=\s*["'][^"']*["']/i, '');
        open = `${open} width="${vw}" height="${vh}"`;
        out = `${open}${out.slice(endTag)}`;
      }
    }
  }
  return out;
}

function sanitizeMermaidCode(raw: string): string {
  return raw
    .replace(/([A-Za-z0-9_]+)\[([^"\[\]\n]+\([^\]\n]*\)[^"\[\]\n]*)\]/g, (_m, id, label) => {
      return `${id}["${label.replace(/"/g, "'")}"]`;
    })
    .replace(/([A-Za-z0-9_]+)\{([^"\{\}\n]+\([^\}\n]*\)[^"\{\}\n]*)\}/g, (_m, id, label) => {
      return `${id}{"${label.replace(/"/g, "'")}"}`;
    });
}

function extractMeta(lang: string, code: string): { cleanCode: string; title: string; caption: string } {
  if (lang === 'mermaid') {
    let title = '';
    let caption = '';
    const kept: string[] = [];
    for (const raw of code.split('\n')) {
      const tr = raw.trim();
      const low = tr.toLowerCase();
      if (low.startsWith('%% title:')) {
        title = tr.slice(9).trim();
        continue;
      }
      if (low.startsWith('%% caption:')) {
        caption = tr.slice(11).trim();
        continue;
      }
      if (low.startsWith('%% footer:')) {
        caption = tr.slice(10).trim();
        continue;
      }
      kept.push(raw);
    }
    return { cleanCode: kept.join('\n'), title, caption };
  }
  if (lang === 'mathplot' || lang === 'wavedrom' || lang === 'vega-lite') {
    try {
      const spec = JSON.parse(code);
      const caption = String(spec.caption || spec.footer || '').trim();
      const title = lang === 'wavedrom' ? String(spec.title || '').trim() : '';
      return { cleanCode: code, title, caption };
    } catch {
      return { cleanCode: code, title: '', caption: '' };
    }
  }
  return { cleanCode: code, title: '', caption: '' };
}

function buildFunctionPlotOptions(cleanCode: string, target: HTMLElement, width: number, height: number): any {
  let spec: any;
  try {
    spec = formatSpecStrings(JSON.parse(cleanCode));
  } catch {
    spec = { data: [{ fn: cleanCode.replace(/^y\s*=\s*/i, '') }] };
  }
  const { points: rawPoints, caption: _cap, footer: _ftr, ...restSpec } = spec || {};
  const baseData: any[] = Array.isArray(restSpec.data) ? [...restSpec.data] : [];
  if (Array.isArray(rawPoints)) {
    for (const pt of rawPoints) {
      const px = Array.isArray(pt) ? Number(pt[0]) : Number(pt?.x);
      const py = Array.isArray(pt) ? Number(pt[1]) : Number(pt?.y);
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      const col = (!Array.isArray(pt) && pt?.color) || '#ef4444';
      const lbl = Array.isArray(pt) ? (pt[2] ? String(pt[2]) : '') : pt?.label ? String(pt.label) : '';
      baseData.push({
        fnType: 'points',
        graphType: 'scatter',
        points: [[px, py]],
        color: col,
        skipTip: true,
        attr: { r: 4.5, fill: col, stroke: col, 'stroke-width': 1.8, opacity: 1 },
      });
      if (lbl) {
        baseData.push({
          fnType: 'text',
          graphType: 'text',
          location: [px, py],
          text: lbl,
          color: col,
          attr: { dx: 8, dy: -8, 'font-size': 12.5, 'font-weight': 600, fill: col },
        });
      }
    }
  }
  return { target, width, height, grid: true, ...restSpec, data: baseData };
}

let seq = 0;

function appendCaption(wrap: HTMLElement, title: string, caption: string) {
  if (title) {
    const t = document.createElement('div');
    t.className = 'pdf-diagram-title';
    t.textContent = title;
    wrap.insertBefore(t, wrap.firstChild);
  }
  if (caption) {
    const c = document.createElement('div');
    c.className = 'pdf-diagram-caption';
    c.textContent = caption;
    wrap.appendChild(c);
  }
}

async function renderOne(slot: HTMLElement) {
  const lang = (slot.dataset.lang || '').toLowerCase().trim();
  const code = slot.dataset.code || '';
  const extraTitle = (slot.dataset.title || '').trim();
  const extraCaption = (slot.dataset.caption || '').trim();
  const meta = extractMeta(lang, code);
  const title = extraTitle || meta.title;
  const caption = extraCaption || meta.caption;

  try {
    if (lang === 'mermaid') {
      mermaid.initialize({
        startOnLoad: false,
        theme: 'base',
        themeVariables: {
          primaryColor: '#eef4ff',
          primaryTextColor: '#0f172a',
          primaryBorderColor: '#1d4ed8',
          lineColor: '#475569',
          secondaryColor: '#f1f5f9',
          tertiaryColor: '#f8fafc',
          fontFamily: '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif',
        },
        securityLevel: 'loose',
        suppressErrorRendering: true,
      });
      const fixed = sanitizeMermaidCode(meta.cleanCode);
      const id = `pdf_mmd_${++seq}`;
      const sandbox = document.createElement('div');
      sandbox.style.position = 'fixed';
      sandbox.style.left = '-99999px';
      document.body.appendChild(sandbox);
      try {
        await mermaid.parse(fixed);
        const { svg } = await mermaid.render(id, fixed, sandbox);
        slot.className = 'pdf-diagram';
        slot.innerHTML = normalizeSVG(svg);
        appendCaption(slot, title, caption);
      } finally {
        sandbox.remove();
        for (const cid of [id, `d${id}`]) {
          const orphan = document.getElementById(cid);
          if (orphan && orphan.parentElement === document.body) orphan.remove();
        }
      }
      return;
    }

    if (lang === 'wavedrom') {
      const obj = formatSpecStrings(JSON.parse(meta.cleanCode));
      const skin = WaveDrom.waveSkin || {};
      const jsonml = WaveDrom.renderAny(0, obj, skin);
      const svg = normalizeSVG(WaveDrom.onml.stringify(jsonml));
      slot.className = 'pdf-diagram';
      slot.innerHTML = svg;
      appendCaption(slot, title, caption);
      return;
    }

    if (lang === 'mathplot') {
      const target = document.createElement('div');
      target.style.display = 'inline-block';
      slot.innerHTML = '';
      slot.className = 'pdf-diagram';
      slot.appendChild(target);
      functionPlot(buildFunctionPlotOptions(meta.cleanCode, target, 560, 320));
      const svgEl = target.querySelector('svg');
      if (svgEl && !svgEl.getAttribute('viewBox')) {
        const sw = svgEl.getAttribute('width') || '560';
        const sh = svgEl.getAttribute('height') || '320';
        svgEl.setAttribute('viewBox', `0 0 ${sw} ${sh}`);
      }
      appendCaption(slot, title, caption);
      return;
    }

    if (lang === 'vega-lite') {
      const spec = formatSpecStrings(JSON.parse(meta.cleanCode));
      const target = document.createElement('div');
      target.style.display = 'inline-block';
      slot.innerHTML = '';
      slot.className = 'pdf-diagram';
      slot.appendChild(target);
      const patched = spec.width === 'container'
        ? { ...spec, width: 520, background: '#ffffff' }
        : { ...spec, background: '#ffffff' };
      await embed(target, patched, { actions: false, renderer: 'svg' });
      const svgEl = target.querySelector('svg');
      if (svgEl && !svgEl.getAttribute('viewBox')) {
        const sw = svgEl.getAttribute('width');
        const sh = svgEl.getAttribute('height');
        if (sw && sh) svgEl.setAttribute('viewBox', `0 0 ${sw} ${sh}`);
      }
      appendCaption(slot, title, caption);
      return;
    }
  } catch (err: any) {
    slot.className = 'pdf-diagram pdf-diagram-error';
    const msg = document.createElement('div');
    msg.textContent = `图形渲染失败 (${lang}): ${err?.message || String(err)}`;
    slot.innerHTML = '';
    slot.appendChild(msg);
  }
}

window.__LOGOS_RENDER_PDF_DIAGRAMS__ = async (root?: HTMLElement | null) => {
  const scope = root || document.body;
  const slots = Array.from(scope.querySelectorAll<HTMLElement>('.pdf-diag-pending'));
  for (const s of slots) {
    await renderOne(s);
  }
  window.__LOGOS_PDF_DIAGRAMS_DONE__ = true;
};
