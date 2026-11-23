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
  'geometry',
  'plot3d',
  'vectorfield',
  'mathplot_py',
]);

const svgCache = new Map<string, string>();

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

const DiagramBlock: React.FC<{ lang: string; code: string; theme: 'dark' | 'light' }> = ({
  lang,
  code,
  theme,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svgHtml, setSvgHtml] = useState<string>('');
  const [err, setErr] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [showSrc, setShowSrc] = useState(false);

  useEffect(() => {
    if (showSrc) return;
    let cancelled = false;
    const key = `${lang}::${theme}::${code}`;

    // Always clear stale state immediately so previous engine's output never hides new canvas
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
          const svg = res.artifacts?.[0]?.content || (res.data?.svg as string) || '';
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
        const fixed = sanitizeMermaidCode(code);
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
          const obj = JSON.parse(code);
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
        // Wait one animation frame so container layout width is settled after tab/source toggle
        requestAnimationFrame(() => {
          if (cancelled || !containerRef.current) return;
          try {
            containerRef.current.innerHTML = '';
            let spec: any;
            try {
              spec = JSON.parse(code);
            } catch {
              spec = { data: [{ fn: code.replace(/^y\s*=\s*/i, '') }] };
            }
            const measured = containerRef.current.clientWidth;
            const w = measured > 120 ? Math.min(580, measured - 28) : 480;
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
            const spec = JSON.parse(code);
            await embed(containerRef.current, spec, { actions: false });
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
  }, [lang, code, theme, showSrc]);

  return (
    <div className="diagram-card">
      <div className="diagram-card-head">
        <span>图形引擎: {lang.toUpperCase()}</span>
        <button className="btn btn-sm" onClick={() => setShowSrc((s) => !s)}>
          {showSrc ? '查看图像' : '查看源码'}
        </button>
      </div>
      {showSrc ? (
        <pre style={{ margin: 0, border: 'none', borderRadius: 0 }}>
          <code>{code}</code>
        </pre>
      ) : err ? (
        <div style={{ padding: 12, color: 'var(--danger)', fontSize: 12.5 }}>
          渲染失败: {err}
          <pre style={{ marginTop: 8 }}>
            <code>{code}</code>
          </pre>
        </div>
      ) : loading ? (
        <div className="diagram-card-body" style={{ minHeight: 120, color: '#6b7280', fontSize: 12.5 }}>
          正在生成矢量图像 ({lang.toUpperCase()})...
        </div>
      ) : svgHtml ? (
        <div
          className={`diagram-card-body ${DARK_NATIVE_LANGS.has(lang) ? 'dark-native' : ''}`}
          dangerouslySetInnerHTML={{ __html: svgHtml }}
        />
      ) : (
        <div
          ref={containerRef}
          className="diagram-card-body"
          style={{ minHeight: 180 }}
        />
      )}
    </div>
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

  // During streaming, auto-close trailing unclosed code fence as plain code so partial diagrams don't trigger errors
  let source = raw;
  if (isStreaming) {
    const fenceCount = (source.match(/```/g) || []).length;
    if (fenceCount % 2 === 1) {
      source += '\n```';
    }
  }

  // 1. Protect closed fenced code blocks
  let text = source.replace(/```([\w-]+)?\r?\n([\s\S]*?)```/g, (full, langRaw, body) => {
    const lang = (langRaw || '').trim().toLowerCase();
    // If streaming and this is the synthetic auto-closed block at the very end, show raw code until AI closes it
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

  // 2. Protect inline `...` code spans before math scan
  text = text.replace(/`([^`\n]+)`/g, (_full, inner) => {
    const idx = mathTokens.length;
    const escaped = inner.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    mathTokens.push(`<code>${escaped}</code>`);
    return `@@LOGOS_CODE_${idx}@@`;
  });

  // 3. Protect display math $$...$$ and \[...\]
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

  // 4. WikiLinks [[Title]]
  text = text.replace(/\[\[([^\]]+)\]\]/g, (_m, target) => {
    return `<a href="#wiki:${encodeURIComponent(target.trim())}" class="wiki-link">${target.trim()}</a>`;
  });

  // 5. Render Markdown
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
