import React, { useEffect, useMemo, useRef, useState } from 'react';
import { marked } from 'marked';
import katex from 'katex';
import mermaid from 'mermaid';
import functionPlot from 'function-plot';
import embed from 'vega-embed';
// @ts-ignore
import WaveDrom from 'wavedrom';
import { api, resolveArtifactUrl } from '../api';
import { renderInstantVectorSVG } from '../utils/engineeringSvg';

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
  'geometry',
  'plot3d',
  'vectorfield',
  'mathplot_py',
]);
const SERVER_DIAGRAM_LANGS = new Set(['d2']);

const CLIENT_DIAGRAM_LANGS = new Set([
  'sfg',
  'block',
  'mechanics',
  'circuit',
  'chemistry',
  'geometry',
  'plot3d',
  'vectorfield',
  'mathplot_py',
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
  'geometry',
  'plot3d',
  'vectorfield',
  'mathplot_py',
]);

const svgCache = new Map<string, string>();

// Extract optional top title & bottom caption/footer for engines that do not natively lay out captions (#4)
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

// Quote unquoted Mermaid square/round node labels containing parentheses like A[输入信号 x(t)] -> A["输入信号 x(t)"]
function sanitizeMermaidCode(raw: string): string {
  return raw
    .replace(/([A-Za-z0-9_]+)\[([^"\[\]\n]+\([^\]\n]*\)[^"\[\]\n]*)\]/g, (_m, id, label) => {
      const escaped = label.replace(/"/g, "'");
      return `${id}["${escaped}"]`;
    })
    .replace(/([A-Za-z0-9_]+)\{([^"\{\}\n]+\([^\}\n]*\)[^"\{\}\n]*)\}/g, (_m, id, label) => {
      const escaped = label.replace(/"/g, "'");
      return `${id}{"${escaped}"}`;
    });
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

const DiagramBlock: React.FC<{ lang: string; code: string; theme: 'dark' | 'light' }> = ({
  lang,
  code,
  theme,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svgHtml, setSvgHtml] = useState<string>('');
  const [err, setErr] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  const meta = useMemo(() => extractDiagramMeta(lang, code), [lang, code]);

  useEffect(() => {
    let cancelled = false;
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
          if (!cancelled) setSvgHtml(svg);
        } catch (e: any) {
          if (!cancelled) setErr(e?.message || '图形语法错误');
        }
        return;
      }

      if (SERVER_DIAGRAM_LANGS.has(lang)) {
        const cached = svgCache.get(key);
        if (cached) {
          setSvgHtml(cached);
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
              setSvgHtml(svg);
            } else {
              setErr('未返回 SVG 图形');
            }
          }
        } catch (e: any) {
          if (!cancelled) setErr(e.message || '渲染失败');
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
          if (!cancelled) setSvgHtml(svg);
        } catch (e: any) {
          if (!cancelled) setErr(e?.message || 'Mermaid 语法错误');
        } finally {
          sandbox.remove();
          cleanupMermaidDom(id);
        }
        return;
      }

      if (lang === 'wavedrom') {
        try {
          const obj = JSON.parse(meta.cleanCode);
          const skin = WaveDrom.waveSkin || {};
          const jsonml = WaveDrom.renderAny(0, obj, skin);
          const html = WaveDrom.onml.stringify(jsonml);
          if (!cancelled) setSvgHtml(html);
        } catch (e: any) {
          if (!cancelled) setErr(e?.message || 'WaveDrom JSON 错误');
        }
        return;
      }

      if (lang === 'mathplot') {
        requestAnimationFrame(() => {
          if (cancelled || !containerRef.current) return;
          try {
            containerRef.current.innerHTML = '';
            let spec: any;
            try {
              spec = JSON.parse(meta.cleanCode);
            } catch {
              spec = { data: [{ fn: meta.cleanCode.replace(/^y\s*=\s*/i, '') }] };
            }
            const measured = containerRef.current.clientWidth;
            const w = measured > 120 ? Math.min(580, measured - 20) : 480;
            functionPlot({
              target: containerRef.current,
              width: w,
              height: 320,
              grid: true,
              ...spec,
            });
          } catch (e: any) {
            if (!cancelled) setErr(e?.message || 'MathPlot 语法错误');
          }
        });
        return;
      }

      if (lang === 'vega-lite') {
        requestAnimationFrame(async () => {
          if (cancelled || !containerRef.current) return;
          try {
            containerRef.current.innerHTML = '';
            const spec = JSON.parse(meta.cleanCode);
            await embed(
              containerRef.current,
              { ...spec, background: 'transparent' },
              { actions: false, renderer: 'svg', theme: theme === 'dark' ? 'dark' : undefined },
            );
          } catch (e: any) {
            if (!cancelled) setErr(e?.message || 'Vega-Lite 语法错误');
          }
        });
      }
    }

    render();
    return () => {
      cancelled = true;
    };
  }, [lang, code, theme, meta.cleanCode]);

  // #4 Directly embed the pure diagram graphic with no border box or "图形引擎:" header banner
  return (
    <figure
      className={`diagram-inline ${lang === 'mathplot' ? 'diagram-mathplot' : ''} ${DARK_NATIVE_LANGS.has(lang) ? 'dark-native' : ''}`}
      data-diagram-lang={lang}
      data-diagram-code={code}
    >
      {meta.title && <figcaption className="diagram-inline-title">{meta.title}</figcaption>}
      {err ? (
        <div style={{ padding: '8px 0', color: 'var(--danger)', fontSize: 12.5 }}>
          渲染失败: {err}
          <pre style={{ marginTop: 6 }}>
            <code>{code}</code>
          </pre>
        </div>
      ) : loading ? (
        <div className="diagram-inline-loading">正在渲染图像...</div>
      ) : svgHtml ? (
        <div className="diagram-inline-body diagram-inline-svg" dangerouslySetInnerHTML={{ __html: svgHtml }} />
      ) : (
        <div ref={containerRef} className="diagram-inline-body diagram-inline-canvas" />
      )}
      {meta.caption && <figcaption className="diagram-inline-caption">{meta.caption}</figcaption>}
    </figure>
  );
};

interface Segment {
  kind: 'html' | 'diagram';
  html?: string;
  lang?: string;
  code?: string;
}

function renderMarkdownWithMath(raw: string, isStreaming = false): Segment[] {
  const mathTokens: string[] = [];
  const diagramTokens: { lang: string; code: string }[] = [];

  let source = raw;
  if (isStreaming) {
    const fenceCount = (source.match(/```/g) || []).length;
    if (fenceCount % 2 === 1) {
      source += '\n```';
    }
  }

  let text = source.replace(/```([\w-]+)?\r?\n([\s\S]*?)```/g, (full, langRaw, body) => {
    const lang = (langRaw || '').trim().toLowerCase();
    if (isStreaming && source !== raw && raw.endsWith(full.slice(0, -4))) {
      const idx = mathTokens.length;
      const escaped = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      mathTokens.push(`<pre><code class="language-${lang}">${escaped}</code></pre>`);
      return `\n\n@@LOGOS_CODE_${idx}@@\n\n`;
    }
    if (SERVER_DIAGRAM_LANGS.has(lang) || CLIENT_DIAGRAM_LANGS.has(lang)) {
      const idx = diagramTokens.length;
      diagramTokens.push({ lang, code: body.trim() });
      return `\n\n@@LOGOS_DIAGRAM_${idx}@@\n\n`;
    }
    const idx = mathTokens.length;
    const escaped = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    mathTokens.push(`<pre><code class="language-${lang}">${escaped}</code></pre>`);
    return `\n\n@@LOGOS_CODE_${idx}@@\n\n`;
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

  let html = marked.parse(text, { breaks: true, gfm: true }) as string;

  html = html.replace(/<img([^>]+)src="(\/artifacts\/[^"]+)"/g, (_m, pre, src) => {
    return `<img${pre}src="${resolveArtifactUrl(src)}"`;
  });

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

export const MarkdownLatexView: React.FC<Props> = ({
  content,
  theme = 'dark',
  isStreaming = false,
  onOpenWikiLink,
}) => {
  const segments = useMemo(() => renderMarkdownWithMath(content || '', isStreaming), [content, isStreaming]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'A') {
      const href = target.getAttribute('href') || '';
      if (href.startsWith('#wiki:') && onOpenWikiLink) {
        e.preventDefault();
        onOpenWikiLink(decodeURIComponent(href.slice(6)));
      }
    }
  };

  return (
    <MarkdownErrorBoundary raw={content || ''}>
      <div className="md-body" onClick={handleClick}>
        {segments.map((seg, i) =>
          seg.kind === 'diagram' && seg.lang && seg.code ? (
            <DiagramBlock key={`${i}-${seg.lang}`} lang={seg.lang} code={seg.code} theme={theme} />
          ) : (
            <div key={i} dangerouslySetInnerHTML={{ __html: seg.html || '' }} />
          ),
        )}
      </div>
    </MarkdownErrorBoundary>
  );
};
