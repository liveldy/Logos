import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Columns3, Rows3 } from 'lucide-react';
import { marked } from 'marked';
import katex from 'katex';
import hljs from 'highlight.js';
import mermaid from 'mermaid';
import functionPlot from 'function-plot';
import embed from 'vega-embed';
// @ts-ignore
import WaveDrom from 'wavedrom';
import { api, resolveArtifactUrl } from '../api';
import { translateText, useI18n } from '../i18n';
import { extractDocLanguage, hasMongolianScript, isDocVerticalMongolian } from '../i18n/mn_mong';
import { renderInstantVectorSVG } from '../utils/engineeringSvg';
import { dispatchOpenFilePreview, isPreviewableFileHref } from './FilePreviewModal';
import { ResumeRenderer } from './ResumeRenderer';

mermaid.initialize({
  startOnLoad: false,
  theme: 'neutral',
  securityLevel: 'loose',
  suppressErrorRendering: true,
});

interface Props {
  content: string;
  theme?: 'dark' | 'light';
  isStreaming?: boolean;
  onOpenWikiLink?: (target: string) => void;
}

const INSTANT_VECTOR_LANGS = new Set([
  'sfg',
  'block',
  'mechanics',
  'circuit',
  'chemistry',
  'geology',
  'geometry',
  'plot3d',
  'vectorfield',
  'mathplot_py',
  'draw',
]);
const SERVER_DIAGRAM_LANGS = new Set(['d2']);

const CLIENT_DIAGRAM_LANGS = new Set([
  'sfg',
  'block',
  'mechanics',
  'circuit',
  'chemistry',
  'geology',
  'geometry',
  'plot3d',
  'vectorfield',
  'mathplot_py',
  'draw',
  'mermaid',
  'mathplot',
  'wavedrom',
  'vega-lite',
]);
const DARK_NATIVE_LANGS = new Set([
  'd2',
  'mermaid',
  'sfg',
  'block',
  'mechanics',
  'circuit',
  'chemistry',
  'geology',
  'geometry',
  'plot3d',
  'vectorfield',
  'mathplot_py',
  'draw',
]);

const svgCache = new Map<string, string>();

// Extract optional top title & bottom caption/footer for engines that do not natively lay out captions (#4)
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

export function formatPlainMathText(raw: string): string {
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

export function renderInlineMarkdownLatexHtml(raw: string): string {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const tokens: string[] = [];
  let s = raw.replace(/`([^`\n]+)`/g, (_m, inner) => {
    const idx = tokens.length;
    tokens.push(`<code>${esc(inner)}</code>`);
    return `\u0000T${idx}\u0000`;
  });
  s = s.replace(/\$([^$\n]+)\$|\\\((.+?)\\\)/g, (_m, tex1, tex2) => {
    const idx = tokens.length;
    const tex = (tex1 || tex2 || '').trim();
    try {
      tokens.push(katex.renderToString(tex, { displayMode: false, throwOnError: false, strict: false }));
    } catch {
      tokens.push(`<code>${esc(tex)}</code>`);
    }
    return `\u0000T${idx}\u0000`;
  });
  s = esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return s.replace(/\u0000T(\d+)\u0000/g, (_m, idx) => tokens[Number(idx)] || '');
}

function extractDiagramMeta(lang: string, code: string): { cleanCode: string; title: string; caption: string } {
  if (INSTANT_VECTOR_LANGS.has(lang) || lang === 'd2') {
    // Handled natively inside SVGs
    return { cleanCode: code, title: '', caption: '' };
  }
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

// Quote unquoted Mermaid square/round node labels containing parentheses and format inline MD+LaTeX labels
function formatMermaidLabelInline(raw: string): string {
  if (!/[\\$*_`]/.test(raw)) return raw;
  let s = raw.replace(/\$([^$\n]+)\$/g, (_m, tex) => {
    try {
      return katex.renderToString(tex.trim(), { output: 'html', throwOnError: false, strict: false }).replace(/"/g, "'");
    } catch {
      return tex;
    }
  });
  s = s
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<i>$1</i>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>');
  return s;
}

function sanitizeMermaidCode(raw: string): string {
  let out = raw
    .replace(/([A-Za-z0-9_]+)\[([^"\[\]\n]+\([^\]\n]*\)[^"\[\]\n]*)\]/g, (_m, id, label) => {
      const escaped = formatMermaidLabelInline(label).replace(/"/g, "'");
      return `${id}["${escaped}"]`;
    })
    .replace(/([A-Za-z0-9_]+)\{([^"\{\}\n]+\([^\}\n]*\)[^"\{\}\n]*)\}/g, (_m, id, label) => {
      const escaped = formatMermaidLabelInline(label).replace(/"/g, "'");
      return `${id}{"${escaped}"}`;
    });
  // Format quoted labels `["..."]` / `{"..."}` / `("...")` and unquoted `[...$...]` containing MD/LaTeX
  out = out.replace(/(\["|\{"|\(")([^"\n]+?)("\]|"\}|"\))/g, (_m, pre, lbl, suf) => {
    const formatted = formatMermaidLabelInline(lbl).replace(/"/g, "'");
    return `${pre}${formatted}${suf}`;
  });
  out = out.replace(/([A-Za-z0-9_]+)\[([^"\[\]\n]*[$*_`][^"\[\]\n]*)\]/g, (_m, id, lbl) => {
    const formatted = formatMermaidLabelInline(lbl).replace(/"/g, "'");
    return `${id}["${formatted}"]`;
  });
  return out;
}

function cleanupMermaidDom(id: string) {
  for (const cand of [id, `d${id}`]) {
    const el = document.getElementById(cand);
    if (el && el.parentElement === document.body) {
      el.remove();
    }
  }
  document.querySelectorAll('body > [id^="dmermaid_"], body > svg[aria-roledescription="error"]').forEach((n) => {
    n.remove();
  });
}

function normalizeRenderedSVG(raw: string): string {
  let out = raw.trim().replace(/^<\?xml[^>]*\?>\s*/i, '');
  const endTag = out.indexOf('>');
  if (endTag > 0 && out.slice(0, 4).toLowerCase() === '<svg') {
    const open = out.slice(0, endTag);
    if (!/\bwidth\s*=/i.test(open)) {
      const m = open.match(/viewBox=["']\s*[-0-9.]+\s+[-0-9.]+\s+([0-9.]+)\s+([0-9.]+)\s*["']/i);
      if (m) {
        out = `${open} width="${m[1]}" height="${m[2]}"${out.slice(endTag)}`;
      }
    }
  }
  return out;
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
  return {
    target,
    width,
    height,
    grid: true,
    ...restSpec,
    data: baseData,
  };
}

let diagScopeSeq = 0;

function rewriteUrlAndHrefAttrs(fragment: string, scope: string, idSet: Set<string>): string {
  return fragment
    .replace(/\bid\s*=\s*(['"])([^'"]+)\1/g, (m, q, id) => (idSet.has(id) ? `id=${q}${scope}_${id}${q}` : m))
    .replace(/url\(\s*(?:&quot;|['"])?#([^)'"&\s]+)(?:&quot;|['"])?\s*\)/g, (m, id) =>
      idSet.has(id) ? `url(#${scope}_${id})` : m,
    )
    .replace(/((?:xlink:)?href\s*=\s*['"])#([^'"]+)(['"])/gi, (m, pre, id, suf) =>
      idSet.has(id) ? `${pre}#${scope}_${id}${suf}` : m,
    );
}

function isCssHexLiteral(id: string): boolean {
  return /^(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(id);
}

function scopeCssRulesBlock(css: string, rootId: string, scope: string, idSet: Set<string>): string {
  let out = css
    .replace(/url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)/g, (m, id) => (idSet.has(id) ? `url(#${scope}_${id})` : m))
    .replace(/#([A-Za-z0-9_.:-]+)/g, (m, id) =>
      idSet.has(id) && !isCssHexLiteral(id) ? `#${scope}_${id}` : m,
    );
  if (!rootId) return out;
  return out.replace(/(^|[}\s;])([^{}@;][^{}]*?)\{/g, (m, pre, selectors: string) => {
    const trimmed = selectors.trim();
    if (!trimmed || trimmed.startsWith('@') || trimmed.startsWith('/*')) return m;
    const scoped = selectors
      .split(',')
      .map((s) => {
        const part = s.trim();
        if (!part) return s;
        if (part.includes(`#${rootId}`)) return part;
        if (/^(?:svg|:root)\b/i.test(part)) return part.replace(/^(?:svg|:root)\b/i, `#${rootId}`);
        return `#${rootId} ${part}`;
      })
      .join(', ');
    return `${pre}${scoped}{`;
  });
}

/**
 * Isolates all declared SVG IDs (patterns, clipPaths, gradients, markers, glyphs)
 * and optional `<style>` selectors per DiagramBlock instance so hidden `display: none`
 * containers (e.g. KnowledgeBasePane behind SharedZonePane) or multiple diagrams on
 * the same page never hijack `url(#...)` or `href="#..."` lookups in Chromium.
 */
function scopeSvgDefsAndRefs(svgHtml: string, scope: string, scopeStyles = false): string {
  if (!svgHtml) return svgHtml;
  const idSet = new Set<string>();
  svgHtml.replace(/\bid\s*=\s*(['"])([^'"]+)\1/g, (_m, _q, id) => {
    if (id && !id.startsWith(`${scope}_`)) idSet.add(id);
    return _m;
  });

  let rootId = '';
  let patched = svgHtml;
  const rootMatch = patched.match(/<svg\b([^>]*)>/i);
  if (rootMatch) {
    const attrs = rootMatch[1] || '';
    const existingIdMatch = attrs.match(/\bid\s*=\s*(['"])([^'"]+)\1/);
    if (existingIdMatch) {
      const existing = existingIdMatch[2];
      rootId = existing.startsWith(`${scope}_`) ? existing : `${scope}_${existing}`;
    } else if (scopeStyles) {
      rootId = `${scope}_svgroot`;
      patched = patched.replace(/<svg\b/i, `<svg id="${rootId}"`);
    }
  }

  if (idSet.size === 0 && (!scopeStyles || !rootId)) return patched;

  const styleRe = /<style\b([^>]*)>([\s\S]*?)<\/style>/gi;
  let result = '';
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = styleRe.exec(patched)) !== null) {
    result += rewriteUrlAndHrefAttrs(patched.slice(lastIdx, m.index), scope, idSet);
    const scopedCss = scopeCssRulesBlock(m[2] || '', scopeStyles ? rootId : '', scope, idSet);
    result += `<style${m[1] || ''}>${scopedCss}</style>`;
    lastIdx = m.index + m[0].length;
  }
  result += rewriteUrlAndHrefAttrs(patched.slice(lastIdx), scope, idSet);
  return result;
}

const SVG_URL_REF_ATTRS = [
  'clip-path',
  'fill',
  'stroke',
  'mask',
  'filter',
  'marker-start',
  'marker-mid',
  'marker-end',
  'style',
] as const;

function scopeSvgElementDom(svgEl: SVGElement | null, scope: string): void {
  if (!svgEl) return;
  const idMap = new Map<string, string>();
  const register = (el: Element) => {
    const cur = el.getAttribute('id');
    if (cur && !cur.startsWith(`${scope}_`)) {
      const next = `${scope}_${cur}`;
      idMap.set(cur, next);
      el.setAttribute('id', next);
    }
  };
  register(svgEl);
  svgEl.querySelectorAll('[id]').forEach(register);
  if (idMap.size === 0) return;

  const rewriteUrlAttr = (val: string) =>
    val.replace(/url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)/g, (m, id) => {
      const mapped = idMap.get(id);
      return mapped ? `url(#${mapped})` : m;
    });

  const nodes: Element[] = [svgEl, ...Array.from(svgEl.querySelectorAll('*'))];
  for (const el of nodes) {
    for (const attr of SVG_URL_REF_ATTRS) {
      const val = el.getAttribute(attr);
      if (val && val.includes('url(')) {
        el.setAttribute(attr, rewriteUrlAttr(val));
      }
    }
    const href = el.getAttribute('href');
    if (href && href.startsWith('#')) {
      const mapped = idMap.get(href.slice(1));
      if (mapped) el.setAttribute('href', `#${mapped}`);
    }
    const xHref = el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || el.getAttribute('xlink:href');
    if (xHref && xHref.startsWith('#')) {
      const mapped = idMap.get(xHref.slice(1));
      if (mapped) el.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', `#${mapped}`);
    }
    if (el.tagName.toLowerCase() === 'style' && el.textContent) {
      el.textContent = scopeCssRulesBlock(el.textContent, '', scope, new Set(idMap.keys()));
    }
  }
}

const DiagramBlock: React.FC<{ lang: string; code: string; theme: 'dark' | 'light' }> = ({
  lang,
  code,
  theme,
}) => {
  const { tx } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const diagScopeRef = useRef<string>('');
  if (!diagScopeRef.current) {
    diagScopeRef.current = `diag_${++diagScopeSeq}`;
  }
  const scope = diagScopeRef.current;
  const [svgHtml, setSvgHtml] = useState<string>('');
  const [err, setErr] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  const meta = useMemo(() => extractDiagramMeta(lang, code), [lang, code]);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let rafId = 0;
    const key = `${lang}::${theme}::${code}`;

    setErr('');
    setSvgHtml('');
    if (containerRef.current) {
      containerRef.current.innerHTML = '';
    }

    async function render() {
      if (INSTANT_VECTOR_LANGS.has(lang)) {
        try {
          const svg = renderInstantVectorSVG(lang, code, theme);
          if (!cancelled) setSvgHtml(scopeSvgDefsAndRefs(svg, scope));
        } catch (e: any) {
          if (!cancelled) setErr(e?.message || translateText('图形语法错误', 'Diagram syntax error'));
        }
        return;
      }

      if (SERVER_DIAGRAM_LANGS.has(lang)) {
        const cached = svgCache.get(key);
        if (cached) {
          setSvgHtml(scopeSvgDefsAndRefs(cached, scope));
          return;
        }
        setLoading(true);
        try {
          const res = await api.executeTool('diagram_render', { engine: lang, code, theme }, 'user');
          const rawSvg = res.artifacts?.[0]?.content || (res.data?.svg as string) || '';
          const svg = rawSvg ? normalizeRenderedSVG(rawSvg) : '';
          if (!cancelled) {
            if (svg) {
              svgCache.set(key, svg);
              setSvgHtml(scopeSvgDefsAndRefs(svg, scope));
            } else {
              setErr(translateText('未返回 SVG 图形', 'No SVG output returned'));
            }
          }
        } catch (e: any) {
          if (!cancelled) setErr(e.message || translateText('渲染失败', 'Render failed'));
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      if (lang === 'mermaid') {
        const id = 'mermaid_' + Math.random().toString(36).slice(2, 10);
        const fixed = sanitizeMermaidCode(meta.cleanCode);
        const sandbox = document.createElement('div');
        sandbox.style.position = 'fixed';
        sandbox.style.left = '-99999px';
        sandbox.style.top = '-99999px';
        document.body.appendChild(sandbox);
        try {
          mermaid.initialize({
            startOnLoad: false,
            theme: theme === 'dark' ? 'dark' : 'default',
            securityLevel: 'loose',
            suppressErrorRendering: true,
          });
          await mermaid.parse(fixed);
          const { svg } = await mermaid.render(id, fixed, sandbox);
          if (!cancelled) setSvgHtml(scopeSvgDefsAndRefs(svg, scope));
        } catch (e: any) {
          if (!cancelled) setErr(e?.message || translateText('Mermaid 语法错误', 'Mermaid syntax error'));
        } finally {
          sandbox.remove();
          cleanupMermaidDom(id);
        }
        return;
      }

      if (lang === 'wavedrom') {
        try {
          const obj = formatSpecStrings(JSON.parse(meta.cleanCode));
          const skin = WaveDrom.waveSkin || {};
          const jsonml = WaveDrom.renderAny(0, obj, skin);
          const html = normalizeRenderedSVG(WaveDrom.onml.stringify(jsonml));
          if (!cancelled) setSvgHtml(scopeSvgDefsAndRefs(html, scope, true));
        } catch (e: any) {
          if (!cancelled) setErr(e?.message || translateText('WaveDrom JSON 错误', 'WaveDrom JSON error'));
        }
        return;
      }

      if (lang === 'mathplot' || lang === 'vega-lite') {
        let lastWidth = -1;
        let rendering = false;
        const renderResponsiveCanvas = async () => {
          if (cancelled || !containerRef.current || rendering) return;
          const measured = containerRef.current.clientWidth;
          // Hidden tabs (`display: none`) have clientWidth === 0; defer until visible
          if (measured <= 40) return;
          if (lastWidth > 0 && Math.abs(measured - lastWidth) < 24) return;
          rendering = true;
          lastWidth = measured;
          try {
            containerRef.current.innerHTML = '';
            if (lang === 'mathplot') {
              const w = Math.max(240, Math.min(580, measured - 16));
              const h = Math.round(Math.max(220, Math.min(340, w * 0.56)));
              functionPlot(buildFunctionPlotOptions(meta.cleanCode, containerRef.current, w, h));
              const svgEl = containerRef.current.querySelector('svg');
              if (svgEl) {
                if (!svgEl.getAttribute('viewBox')) {
                  const sw = svgEl.getAttribute('width') || String(w);
                  const sh = svgEl.getAttribute('height') || String(h);
                  svgEl.setAttribute('viewBox', `0 0 ${sw} ${sh}`);
                }
                scopeSvgElementDom(svgEl, scope);
              }
            } else {
              const spec = formatSpecStrings(JSON.parse(meta.cleanCode));
              const patchedSpec =
                spec.width === 'container' && measured > 40
                  ? { ...spec, width: Math.max(220, Math.min(560, measured - 48)), background: 'transparent' }
                  : { ...spec, background: 'transparent' };
              await embed(containerRef.current, patchedSpec, {
                actions: false,
                renderer: 'svg',
                theme: theme === 'dark' ? 'dark' : undefined,
              });
              if (cancelled || !containerRef.current) return;
              const svgEl = containerRef.current.querySelector('svg');
              if (svgEl) {
                if (!svgEl.getAttribute('viewBox')) {
                  const sw = svgEl.getAttribute('width');
                  const sh = svgEl.getAttribute('height');
                  if (sw && sh) svgEl.setAttribute('viewBox', `0 0 ${sw} ${sh}`);
                }
                scopeSvgElementDom(svgEl, scope);
              }
            }
          } catch (e: any) {
            if (!cancelled) {
              setErr(e?.message || (lang === 'mathplot' ? translateText('MathPlot 语法错误', 'MathPlot syntax error') : translateText('Vega-Lite 语法错误', 'Vega-Lite syntax error')));
            }
          } finally {
            rendering = false;
          }
        };

        rafId = requestAnimationFrame(() => {
          void renderResponsiveCanvas();
        });
        if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
          observer = new ResizeObserver(() => {
            void renderResponsiveCanvas();
          });
          observer.observe(containerRef.current);
        }
      }
    }

    render();
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
    };
  }, [lang, code, theme, meta.cleanCode, scope]);

  // #4 Directly embed the pure diagram graphic with no border box or "图形引擎:" header banner
  return (
    <figure
      className={`diagram-inline ${lang === 'mathplot' ? 'diagram-mathplot' : ''} ${DARK_NATIVE_LANGS.has(lang) ? 'dark-native' : ''}`}
      data-diagram-lang={lang}
      data-diagram-code={code}
    >
      {meta.title && (
        <figcaption
          className="diagram-inline-title"
          dangerouslySetInnerHTML={{ __html: renderInlineMarkdownLatexHtml(meta.title) }}
        />
      )}
      {err ? (
        <div style={{ padding: '8px 0', color: 'var(--danger)', fontSize: 12.5 }}>
          {tx('渲染失败', 'Render error')}: {err}
          <pre style={{ marginTop: 6 }}>
            <code>{code}</code>
          </pre>
        </div>
      ) : loading ? (
        <div className="diagram-inline-loading">{tx('正在渲染图像...', 'Rendering diagram...')}</div>
      ) : svgHtml ? (
        <div className="diagram-inline-body diagram-inline-svg" dangerouslySetInnerHTML={{ __html: svgHtml }} />
      ) : (
        <div ref={containerRef} className="diagram-inline-body diagram-inline-canvas" />
      )}
      {meta.caption && (
        <figcaption
          className="diagram-inline-caption"
          dangerouslySetInnerHTML={{ __html: renderInlineMarkdownLatexHtml(meta.caption) }}
        />
      )}
    </figure>
  );
};

/**
 * Generates an SVG string directly for any supported Logos diagram engine
 * without requiring a visible on-screen preview container (used for SVG/PNG export).
 */
export async function renderDiagramToSVGString(
  rawLang: string,
  code: string,
  theme: 'dark' | 'light',
  title?: string,
): Promise<string> {
  const lang = rawLang.trim().toLowerCase();
  const meta = extractDiagramMeta(lang, code);

  if (INSTANT_VECTOR_LANGS.has(lang)) {
    return normalizeRenderedSVG(renderInstantVectorSVG(lang, code, theme));
  }

  if (SERVER_DIAGRAM_LANGS.has(lang)) {
    const res = await api.executeTool('diagram_render', { engine: lang, code, title: title || '', theme }, 'user');
    const rawSvg = res.artifacts?.[0]?.content || (res.data?.svg as string) || '';
    if (!rawSvg) throw new Error(translateText('未返回 SVG 图形', 'No SVG output returned'));
    return normalizeRenderedSVG(rawSvg);
  }

  if (lang === 'mermaid') {
    const id = 'mermaid_exp_' + Math.random().toString(36).slice(2, 10);
    const fixed = sanitizeMermaidCode(meta.cleanCode);
    const sandbox = document.createElement('div');
    sandbox.style.position = 'fixed';
    sandbox.style.left = '-99999px';
    sandbox.style.top = '-99999px';
    document.body.appendChild(sandbox);
    try {
      mermaid.initialize({
        startOnLoad: false,
        theme: theme === 'dark' ? 'dark' : 'default',
        securityLevel: 'loose',
        suppressErrorRendering: true,
      });
      await mermaid.parse(fixed);
      const { svg } = await mermaid.render(id, fixed, sandbox);
      return normalizeRenderedSVG(svg);
    } finally {
      sandbox.remove();
      cleanupMermaidDom(id);
    }
  }

  if (lang === 'wavedrom') {
    const obj = formatSpecStrings(JSON.parse(meta.cleanCode));
    const skin = WaveDrom.waveSkin || {};
    const jsonml = WaveDrom.renderAny(0, obj, skin);
    return normalizeRenderedSVG(WaveDrom.onml.stringify(jsonml));
  }

  if (lang === 'mathplot' || lang === 'vega-lite') {
    const offscreen = document.createElement('div');
    offscreen.style.position = 'fixed';
    offscreen.style.left = '-99999px';
    offscreen.style.top = '-99999px';
    offscreen.style.width = '580px';
    offscreen.style.visibility = 'hidden';
    document.body.appendChild(offscreen);
    try {
      if (lang === 'mathplot') {
        functionPlot(buildFunctionPlotOptions(meta.cleanCode, offscreen, 560, 340));
      } else {
        const spec = formatSpecStrings(JSON.parse(meta.cleanCode));
        await embed(
          offscreen,
          { ...spec, background: theme === 'dark' ? '#0b1e29' : '#ffffff' },
          { actions: false, renderer: 'svg', theme: theme === 'dark' ? 'dark' : undefined },
        );
      }
      const svgEl = offscreen.querySelector('svg');
      if (!svgEl) throw new Error(translateText(`未生成 ${lang} SVG`, `Failed to generate ${lang} SVG`));
      return normalizeRenderedSVG(new XMLSerializer().serializeToString(svgEl));
    } finally {
      offscreen.remove();
    }
  }

  throw new Error(translateText(`不支持导出 SVG 的绘图引擎: ${lang}`, `SVG export not supported for engine: ${lang}`));
}

interface Segment {
  kind: 'html' | 'diagram';
  html?: string;
  lang?: string;
  code?: string;
}

const CODE_LANG_ALIAS: Record<string, string> = {
  py: 'python',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'typescript',
  rs: 'rust',
  rb: 'ruby',
  cs: 'csharp',
  'c#': 'csharp',
  'c++': 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  h: 'c',
  sh: 'bash',
  zsh: 'bash',
  fish: 'bash',
  shell: 'bash',
  pwsh: 'powershell',
  ps1: 'powershell',
  bat: 'dos',
  cmd: 'dos',
  yml: 'yaml',
  md: 'markdown',
  tex: 'latex',
  vue: 'xml',
  svelte: 'xml',
  html: 'xml',
  xhtml: 'xml',
  svg: 'xml',
  txt: 'plaintext',
  plain: 'plaintext',
  text: 'plaintext',
  log: 'plaintext',
  env: 'ini',
  golang: 'go',
  kt: 'kotlin',
};

function escapeHtmlStr(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseCodeFenceInfo(infoRaw: string): { lang: string; displayLang: string; title: string } {
  const trimmed = infoRaw.trim();
  if (!trimmed) return { lang: '', displayLang: 'CODE', title: '' };
  const firstWs = trimmed.search(/\s/);
  const firstToken = (firstWs >= 0 ? trimmed.slice(0, firstWs) : trimmed).trim();
  const rest = (firstWs >= 0 ? trimmed.slice(firstWs) : '').trim();
  const lang = firstToken.toLowerCase();
  const displayLang = firstToken.toUpperCase();

  let title = '';
  if (rest) {
    const titleMatch = rest.match(/(?:^|\s)title\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/i);
    if (titleMatch) {
      title = (titleMatch[1] ?? titleMatch[2] ?? titleMatch[3] ?? '').trim();
    } else {
      const bareQuote = rest.match(/^(?:"([^"]*)"|'([^']*)')$/);
      if (bareQuote) {
        title = (bareQuote[1] ?? bareQuote[2] ?? '').trim();
      }
    }
  }
  return { lang, displayLang, title };
}

function highlightCodeHtml(code: string, lang: string): { html: string; hljsLang: string } {
  const mapped = CODE_LANG_ALIAS[lang] || lang;
  if (!mapped || mapped === 'plaintext') {
    return { html: escapeHtmlStr(code), hljsLang: mapped };
  }
  try {
    if (hljs.getLanguage(mapped)) {
      return {
        html: hljs.highlight(code, { language: mapped, ignoreIllegals: true }).value,
        hljsLang: mapped,
      };
    }
    const auto = hljs.highlightAuto(code);
    return { html: auto.value, hljsLang: auto.language || mapped };
  } catch {
    return { html: escapeHtmlStr(code), hljsLang: mapped };
  }
}

const CODE_WRAP_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><path d="M3 12h15a3 3 0 1 1 0 6h-4"/><polyline points="16 16 14 18 16 20"/><line x1="3" y1="18" x2="10" y2="18"/></svg>`;
const CODE_COPY_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;
const CODE_CHECK_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-99999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function buildRegularCodeBlockHtml(infoRaw: string, body: string): string {
  const { lang, displayLang, title } = parseCodeFenceInfo(infoRaw);
  const { html, hljsLang } = highlightCodeHtml(body, lang);
  const langClass = hljsLang ? ` language-${escapeHtmlStr(hljsLang)}` : '';
  const titleHtml = title ? `<span class="logos-code-title">${escapeHtmlStr(title)}</span>` : '';
  const wrapTitle = escapeHtmlStr(translateText('切换自动换行', 'Toggle word wrap'));
  const copyTitle = escapeHtmlStr(translateText('复制代码', 'Copy code'));
  const actionsHtml = `<div class="logos-code-actions"><button type="button" class="logos-code-btn logos-code-wrap" title="${wrapTitle}" aria-label="${wrapTitle}" aria-pressed="false">${CODE_WRAP_ICON_SVG}</button><button type="button" class="logos-code-btn logos-code-copy" title="${copyTitle}" aria-label="${copyTitle}">${CODE_COPY_ICON_SVG}</button></div>`;
  return `<div class="logos-code-block" data-code-lang="${escapeHtmlStr(lang || 'text')}"><div class="logos-code-head"><div class="logos-code-meta"><span class="logos-code-lang">${escapeHtmlStr(displayLang)}</span>${titleHtml}</div>${actionsHtml}</div><pre><code class="hljs${langClass}">${html}</code></pre></div>`;
}

function replaceFencedBlocks(
  raw: string,
  isStreaming: boolean,
  onBlock: (infoRaw: string, body: string, unclosed: boolean) => string,
): string {
  const lines = raw.split('\n');
  const out: string[] = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let fenceInfo = '';
  let bodyLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (!inFence) {
      const openM = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      if (openM) {
        const ch = openM[1][0];
        const info = openM[2];
        // CommonMark rule: backtick info strings cannot contain backticks
        if (ch !== '`' || !info.includes('`')) {
          inFence = true;
          fenceChar = ch;
          fenceLen = openM[1].length;
          fenceInfo = info.trim();
          bodyLines = [];
          continue;
        }
      }
      out.push(rawLine);
    } else {
      const closeM = line.match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
      if (closeM && closeM[1][0] === fenceChar && closeM[1].length >= fenceLen) {
        out.push(onBlock(fenceInfo, bodyLines.join('\n'), false));
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        fenceInfo = '';
        bodyLines = [];
        continue;
      }
      bodyLines.push(line);
    }
  }

  if (inFence) {
    if (isStreaming) {
      out.push(onBlock(fenceInfo, bodyLines.join('\n'), true));
    } else {
      out.push(`${fenceChar.repeat(fenceLen)}${fenceInfo ? fenceInfo : ''}`);
      out.push(...bodyLines);
    }
  }
  return out.join('\n');
}

function renderMarkdownWithMath(raw: string, isStreaming = false): Segment[] {
  const mathTokens: string[] = [];
  const diagramTokens: { lang: string; code: string }[] = [];

  let text = replaceFencedBlocks(raw, isStreaming, (infoRaw, body, unclosed) => {
    const { lang } = parseCodeFenceInfo(infoRaw);
    if (!unclosed && (SERVER_DIAGRAM_LANGS.has(lang) || CLIENT_DIAGRAM_LANGS.has(lang) || lang === 'resume')) {
      const idx = diagramTokens.length;
      diagramTokens.push({ lang, code: body.trim() });
      return `\n\n@@LOGOS_DIAGRAM_${idx}@@\n\n`;
    }
    const idx = mathTokens.length;
    mathTokens.push(buildRegularCodeBlockHtml(infoRaw, body));
    return `\n\n@@LOGOS_CODEBLOCK_${idx}@@\n\n`;
  });

  text = text.replace(/`([^`\n]+)`/g, (_full, inner) => {
    const idx = mathTokens.length;
    const escaped = inner.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    mathTokens.push(`<code>${escaped}</code>`);
    return `@@LOGOS_CODE_${idx}@@`;
  });

  const pushMath = (tex: string, displayMode: boolean) => {
    const idx = mathTokens.length;
    try {
      mathTokens.push(katex.renderToString(tex.trim(), { displayMode, throwOnError: false, strict: false }));
    } catch {
      mathTokens.push(`<code>${tex}</code>`);
    }
    return `@@LOGOS_MATH_${idx}@@`;
  };

  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex) => pushMath(tex, true));
  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_m, tex) => pushMath(tex, true));
  text = text.replace(/\\\((.+?)\\\)/g, (_m, tex) => pushMath(tex, false));
  text = text.replace(/(?<!\\)\$([^\n$]+?)(?<!\\)\$/g, (_m, tex) => pushMath(tex, false));

  text = text.replace(/\[\[([^\]]+)\]\]/g, (_m, target) => {
    return `<a href="#wiki:${encodeURIComponent(target.trim())}" class="wiki-link">${target.trim()}</a>`;
  });

  text = text.replace(/==(?!\s)([^=\n]*?[^=\s])==/g, '<mark>$1</mark>');

  let html = marked.parse(text, { breaks: true, gfm: true }) as string;

  html = html.replace(/<img([^>]+)src="((?:\/artifacts\/|\/uploads\/|(?:logos-)?vault:\/\/)[^"]+)"/gi, (_m, pre, src) => {
    return `<img${pre}src="${resolveArtifactUrl(src)}"`;
  });

  html = html.replace(/(?:<p>)?@@LOGOS_CODEBLOCK_(\d+)@@(?:<\/p>)?/g, (_m, idxStr) => mathTokens[Number(idxStr)] || '');
  html = html.replace(/@@LOGOS_(?:MATH|CODE)_(\d+)@@/g, (_m, idxStr) => mathTokens[Number(idxStr)] || '');

  const parts = html.split(/(?:<p>)?@@LOGOS_DIAGRAM_(\d+)@@(?:<\/p>)?/g);
  const segments: Segment[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      if (parts[i]) segments.push({ kind: 'html', html: parts[i] });
    } else {
      const d = diagramTokens[Number(parts[i])];
      if (d) segments.push({ kind: 'diagram', lang: d.lang, code: d.code });
    }
  }
  return segments;
}

class MarkdownErrorBoundary extends React.Component<{ raw: string; children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { raw: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidUpdate(prevProps: { raw: string }) {
    if (prevProps.raw !== this.props.raw && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }
  render() {
    if (this.state.hasError) {
      return <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>{this.props.raw}</div>;
    }
    return this.props.children;
  }
}

export const MarkdownLatexView: React.FC<Props> = React.memo(({
  content,
  theme = 'dark',
  isStreaming = false,
  onOpenWikiLink,
}) => {
  const { lang: uiLang, tx } = useI18n();
  const segments = useMemo(() => renderMarkdownWithMath(content || '', isStreaming), [content, isStreaming, uiLang]);
  const docLang = useMemo(() => extractDocLanguage(content || ''), [content]);
  const containsMongolian = useMemo(() => hasMongolianScript(content || ''), [content]);
  const docVerticalDefault = useMemo(() => isDocVerticalMongolian(content || ''), [content]);
  const [mongolianDirOverride, setMongolianDirOverride] = useState<'vertical' | 'horizontal' | null>(null);
  useEffect(() => {
    setMongolianDirOverride(null);
  }, [docLang, containsMongolian]);
  const mdBodyRef = useRef<HTMLDivElement>(null);
  const useVerticalMongolian =
    mongolianDirOverride === 'vertical'
      ? true
      : mongolianDirOverride === 'horizontal'
        ? false
        : docVerticalDefault;

  // Map standard vertical mouse-wheel deltas to horizontal scroll in vertical-lr mode
  useEffect(() => {
    if (!useVerticalMongolian) return;
    const el = mdBodyRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 32;
      else if (e.deltaMode === 2) dy *= el.clientWidth * 0.85;
      const target = e.target as HTMLElement | null;
      if (target) {
        let node: HTMLElement | null = target;
        while (node && node !== el) {
          const st = window.getComputedStyle(node);
          const canScrollY = (st.overflowY === 'auto' || st.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1;
          if (canScrollY) {
            const atTop = node.scrollTop <= 0 && dy < 0;
            const atBottom = node.scrollTop + node.clientHeight >= node.scrollHeight - 1 && dy > 0;
            if (!atTop && !atBottom) return;
          }
          node = node.parentElement;
        }
      }
      const prev = el.scrollLeft;
      el.scrollLeft += dy;
      if (el.scrollLeft !== prev) {
        e.preventDefault();
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [useVerticalMongolian]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const targetEl = e.target as HTMLElement | null;
    const wrapBtn = targetEl?.closest('.logos-code-wrap') as HTMLButtonElement | null;
    if (wrapBtn) {
      e.preventDefault();
      const block = wrapBtn.closest('.logos-code-block');
      if (block) {
        const nextWrapped = block.classList.toggle('is-wrapped');
        wrapBtn.classList.toggle('active', nextWrapped);
        wrapBtn.setAttribute('aria-pressed', nextWrapped ? 'true' : 'false');
        wrapBtn.setAttribute('title', nextWrapped ? tx('关闭自动换行', 'Disable word wrap') : tx('切换自动换行', 'Toggle word wrap'));
      }
      return;
    }
    const copyBtn = targetEl?.closest('.logos-code-copy') as HTMLButtonElement | null;
    if (copyBtn) {
      e.preventDefault();
      const codeText = copyBtn.closest('.logos-code-block')?.querySelector('pre code')?.textContent || '';
      void copyTextSafe(codeText).then((ok) => {
        if (!ok) return;
        copyBtn.innerHTML = CODE_CHECK_ICON_SVG;
        copyBtn.classList.add('copied');
        copyBtn.setAttribute('title', tx('已复制', 'Copied'));
        window.setTimeout(() => {
          copyBtn.innerHTML = CODE_COPY_ICON_SVG;
          copyBtn.classList.remove('copied');
          copyBtn.setAttribute('title', tx('复制代码', 'Copy code'));
        }, 1400);
      });
      return;
    }
    const anchor = targetEl?.closest('a') as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute('href') || '';
    if (href.startsWith('#wiki:') && onOpenWikiLink) {
      e.preventDefault();
      onOpenWikiLink(decodeURIComponent(href.slice(6)));
      return;
    }
    if (/^(?:logos-)?vault:\/\//i.test(href) || isPreviewableFileHref(href)) {
      e.preventDefault();
      const rawName = (anchor.textContent || '').trim() || href.split('/').pop()?.split('?')[0] || tx('文件预览', 'File Preview');
      dispatchOpenFilePreview({
        filename: rawName,
        url: resolveArtifactUrl(href),
      });
    }
  };

  return (
    <MarkdownErrorBoundary raw={content || ''}>
      <div
        ref={mdBodyRef}
        className={`md-body${useVerticalMongolian ? ' mongolian-vertical' : ''}${mongolianDirOverride === 'horizontal' ? ' is-horizontal-override' : ''}`}
        onClick={handleClick}
      >
        {(containsMongolian || docLang === 'mn-Mong') && (
          <button
            type="button"
            className="mongolian-doc-toggle"
            onClick={(ev) => {
              ev.stopPropagation();
              setMongolianDirOverride(useVerticalMongolian ? 'horizontal' : 'vertical');
            }}
            title={tx('切换排版', 'Toggle Layout')}
            aria-label={tx('切换排版', 'Toggle Layout')}
          >
            {useVerticalMongolian ? <Columns3 size={13} /> : <Rows3 size={13} />}
          </button>
        )}
        {segments.map((seg, i) =>
          seg.kind === 'diagram' && seg.lang === 'resume' && seg.code ? (
            <ResumeRenderer key={`${i}-resume`} code={seg.code} />
          ) : seg.kind === 'diagram' && seg.lang && seg.code ? (
            <DiagramBlock key={`${i}-${seg.lang}`} lang={seg.lang} code={seg.code} theme={theme} />
          ) : (
            <div key={i} dangerouslySetInnerHTML={{ __html: seg.html || '' }} />
          ),
        )}
      </div>
    </MarkdownErrorBoundary>
  );
});
