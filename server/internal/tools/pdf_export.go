package tools

import (
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"html"
	"io/fs"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/auth"
	"logos-server/internal/config"
)

//go:embed printassets/*
var printAssetsFS embed.FS

type PDFExporter struct {
	cfg    *config.Config
	diag   *DiagramTool
	worker *PyWorker
}

type BookExportDoc struct {
	Title     string `json:"title"`
	GroupName string `json:"group_name"`
	Markdown  string `json:"markdown"`
}

type BookExportInput struct {
	Title       string          `json:"title"`
	Author      string          `json:"author"`
	Cover       string          `json:"cover"`
	Description string          `json:"description"`
	Docs        []BookExportDoc `json:"docs"`
}

func NewPDFExporter(cfg *config.Config, diag *DiagramTool, worker *PyWorker) *PDFExporter {
	return &PDFExporter{cfg: cfg, diag: diag, worker: worker}
}

func (e *PDFExporter) preprocessMarkdown(ctx context.Context, ownerID, markdown string) string {
	processed, diagMap, _ := e.preprocessMarkdownWithDiagrams(ctx, ownerID, markdown)
	for token, frag := range diagMap {
		processed = strings.ReplaceAll(processed, token, frag)
	}
	return processed
}

var (
	rePDFCodeFence = regexp.MustCompile("(?s)```([^\\r\\n]*)\\r?\\n(.*?)```")
	rePDFFenceAttr = regexp.MustCompile(`(?:^|\s)(title|caption|footer)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))`)
	rePDFSVGScript = regexp.MustCompile(`(?is)<script\b[^>]*>.*?</script>`)
	rePDFSVGEvent  = regexp.MustCompile(`(?i)\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)`)
	rePDFSVGViewBx = regexp.MustCompile(`viewBox\s*=\s*["']\s*[-0-9.]+\s+[-0-9.]+\s+([0-9.]+)\s+([0-9.]+)\s*["']`)
	rePDFSVGID     = regexp.MustCompile(`\bid\s*=\s*["']([^"']+)["']`)
	rePDFSVGURLRef = regexp.MustCompile(`url\(\s*(?:&quot;|["'])?#([^)'"&\s]+)(?:&quot;|["'])?\s*\)`)
	rePDFSVGHref   = regexp.MustCompile(`((?:xlink:)?href\s*=\s*["'])#([^"']+)(["'])`)
	rePDFSVGProlog = regexp.MustCompile(`(?is)^<\?xml[^>]*\?>\s*`)
)

func parsePDFFenceInfo(info string) (lang, title, caption string) {
	tr := strings.TrimSpace(info)
	if tr == "" {
		return "", "", ""
	}
	sp := strings.IndexAny(tr, " \t")
	if sp >= 0 {
		lang = strings.ToLower(strings.TrimSpace(tr[:sp]))
		rest := tr[sp:]
		for _, m := range rePDFFenceAttr.FindAllStringSubmatch(rest, -1) {
			key := strings.ToLower(m[1])
			val := strings.TrimSpace(m[2])
			if val == "" {
				val = strings.TrimSpace(m[3])
			}
			if val == "" {
				val = strings.TrimSpace(m[4])
			}
			if key == "title" && title == "" {
				title = val
			} else if (key == "caption" || key == "footer") && caption == "" {
				caption = val
			}
		}
	} else {
		lang = strings.ToLower(tr)
	}
	return lang, title, caption
}

func normalizeAndSanitizePDFSVG(raw, scope string) string {
	out := strings.TrimSpace(rePDFSVGProlog.ReplaceAllString(strings.TrimSpace(raw), ""))
	if out == "" {
		return ""
	}
	out = rePDFSVGScript.ReplaceAllString(out, "")
	out = rePDFSVGEvent.ReplaceAllString(out, "")
	if endTag := strings.Index(out, ">"); endTag > 0 && strings.HasPrefix(strings.ToLower(out), "<svg") {
		open := out[:endTag]
		if m := rePDFSVGViewBx.FindStringSubmatch(open); len(m) == 3 {
			reWH := regexp.MustCompile(`(?i)\s+(?:width|height)\s*=\s*["'][^"']*["']`)
			open = reWH.ReplaceAllString(open, "")
			out = open + fmt.Sprintf(` width="%s" height="%s"`, m[1], m[2]) + out[endTag:]
		}
	}
	if scope != "" {
		ids := map[string]bool{}
		for _, m := range rePDFSVGID.FindAllStringSubmatch(out, -1) {
			if len(m) == 2 && m[1] != "" && !strings.HasPrefix(m[1], scope+"_") {
				ids[m[1]] = true
			}
		}
		if len(ids) > 0 {
			out = rePDFSVGID.ReplaceAllStringFunc(out, func(s string) string {
				m := rePDFSVGID.FindStringSubmatch(s)
				if len(m) == 2 && ids[m[1]] {
					q := `"`
					if strings.Contains(s, `'`) {
						q = `'`
					}
					return fmt.Sprintf(`id=%s%s_%s%s`, q, scope, m[1], q)
				}
				return s
			})
			out = rePDFSVGURLRef.ReplaceAllStringFunc(out, func(s string) string {
				m := rePDFSVGURLRef.FindStringSubmatch(s)
				if len(m) == 2 && ids[m[1]] {
					return fmt.Sprintf("url(#%s_%s)", scope, m[1])
				}
				return s
			})
			out = rePDFSVGHref.ReplaceAllStringFunc(out, func(s string) string {
				m := rePDFSVGHref.FindStringSubmatch(s)
				if len(m) == 4 && ids[m[2]] {
					return m[1] + "#" + scope + "_" + m[2] + m[3]
				}
				return s
			})
		}
	}
	return out
}

func wrapPDFDiagramHTML(svg, title, caption string) string {
	var b strings.Builder
	b.WriteString(`<div class="pdf-diagram">`)
	if strings.TrimSpace(title) != "" {
		b.WriteString(`<div class="pdf-diagram-title">`)
		b.WriteString(html.EscapeString(strings.TrimSpace(title)))
		b.WriteString(`</div>`)
	}
	b.WriteString(svg)
	if strings.TrimSpace(caption) != "" {
		b.WriteString(`<div class="pdf-diagram-caption">`)
		b.WriteString(html.EscapeString(strings.TrimSpace(caption)))
		b.WriteString(`</div>`)
	}
	b.WriteString(`</div>`)
	return b.String()
}

func (e *PDFExporter) renderServerDiagramSVG(ctx context.Context, lang, code, title, caption string) (string, error) {
	if e.diag != nil {
		rawParams, _ := json.Marshal(map[string]any{
			"engine":  lang,
			"code":    code,
			"title":   title,
			"caption": caption,
			"theme":   "light",
		})
		res, err := e.diag.Execute(ctx, "user", rawParams)
		if err != nil {
			return "", err
		}
		if res != nil {
			if len(res.Artifacts) > 0 && strings.TrimSpace(res.Artifacts[0].Content) != "" {
				return res.Artifacts[0].Content, nil
			}
			if res.Data != nil {
				if svgStr, ok := res.Data["svg"].(string); ok && strings.TrimSpace(svgStr) != "" {
					return svgStr, nil
				}
			}
		}
		return "", fmt.Errorf("未返回 SVG 图形")
	}
	if lang != "d2" {
		return RenderEngineeringSVG(lang, code, "light")
	}
	return "", fmt.Errorf("D2 渲染引擎不可用")
}

func (e *PDFExporter) preprocessMarkdownWithDiagrams(ctx context.Context, ownerID, markdown string) (string, map[string]string, bool) {
	diagMap := map[string]string{}
	diagSeq := 0
	needsClientDiag := false
	putDiag := func(htmlFrag string) string {
		diagSeq++
		tok := fmt.Sprintf("@@LOGOS_PDF_DIAG_%d@@", diagSeq)
		diagMap[tok] = htmlFrag
		return "\n\n" + tok + "\n\n"
	}

	// Pre-render server diagram code blocks and tokenize client-rendered / inline SVG blocks
	// so marked.parse() never corrupts multi-line SVGs or falls back to raw code text.
	processed := rePDFCodeFence.ReplaceAllStringFunc(markdown, func(block string) string {
		m := rePDFCodeFence.FindStringSubmatch(block)
		if len(m) != 3 {
			return block
		}
		lang, title, caption := parsePDFFenceInfo(m[1])
		code := strings.TrimSpace(m[2])
		if code == "" {
			return block
		}
		switch lang {
		case "sfg", "block", "mechanics", "circuit", "chemistry", "geology", "geometry", "plot3d", "vectorfield", "d2", "mathplot_py", "draw":
			svg, err := e.renderServerDiagramSVG(ctx, lang, code, title, caption)
			if err == nil && strings.Contains(strings.ToLower(svg), "<svg") {
				diagSeq++
				scope := fmt.Sprintf("pdiag_%d", diagSeq)
				cleanSVG := normalizeAndSanitizePDFSVG(svg, scope)
				tok := fmt.Sprintf("@@LOGOS_PDF_DIAG_%d@@", diagSeq)
				diagMap[tok] = wrapPDFDiagramHTML(cleanSVG, title, caption)
				return "\n\n" + tok + "\n\n"
			}
			errMsg := "图形渲染失败"
			if err != nil {
				errMsg = err.Error()
			}
			return putDiag(fmt.Sprintf(`<div class="pdf-diagram pdf-diagram-error"><strong>%s 图形渲染失败：</strong>%s</div>`, html.EscapeString(strings.ToUpper(lang)), html.EscapeString(errMsg)))
		case "svg":
			if strings.Contains(strings.ToLower(code), "<svg") {
				diagSeq++
				scope := fmt.Sprintf("pdiag_%d", diagSeq)
				cleanSVG := normalizeAndSanitizePDFSVG(code, scope)
				tok := fmt.Sprintf("@@LOGOS_PDF_DIAG_%d@@", diagSeq)
				diagMap[tok] = wrapPDFDiagramHTML(cleanSVG, title, caption)
				return "\n\n" + tok + "\n\n"
			}
		case "mermaid", "mathplot", "wavedrom", "vega-lite":
			needsClientDiag = true
			slot := fmt.Sprintf(
				`<div class="pdf-diag-pending" data-lang="%s" data-title="%s" data-caption="%s" data-code="%s"></div>`,
				html.EscapeString(lang),
				html.EscapeString(title),
				html.EscapeString(caption),
				html.EscapeString(code),
			)
			return putDiag(slot)
		}
		return block
	})

	// Also inline local /artifacts/.../*.svg or vault://uploads/... / vault://artifacts/... images if present in Markdown
	_, uploadsDir, artifactsDir := e.cfg.UserDirs(ownerID)
	reVaultImg := regexp.MustCompile(`!\[([^\]]*)\]\(((?:vault|logos-vault)://[^)]+)\)`)
	processed = reVaultImg.ReplaceAllStringFunc(processed, func(mStr string) string {
		m := reVaultImg.FindStringSubmatch(mStr)
		if len(m) != 3 {
			return mStr
		}
		rawURI := strings.TrimSpace(m[2])
		lowURI := strings.ToLower(rawURI)
		prefixLen := len("vault://")
		if strings.HasPrefix(lowURI, "logos-vault://") {
			prefixLen = len("logos-vault://")
		}
		rest := strings.TrimPrefix(rawURI[prefixLen:], "/")
		slash := strings.Index(rest, "/")
		if slash <= 0 {
			return mStr
		}
		scope := strings.ToLower(strings.TrimSpace(rest[:slash]))
		rel := filepath.Clean(filepath.FromSlash(strings.TrimSpace(rest[slash+1:])))
		if rel == "." || rel == "" || strings.HasPrefix(rel, "..") {
			return mStr
		}
		baseDir := uploadsDir
		if scope == "artifacts" {
			baseDir = artifactsDir
		}
		full := filepath.Join(baseDir, rel)
		if _, err := os.Stat(full); err != nil {
			return mStr
		}
		if strings.HasSuffix(strings.ToLower(full), ".svg") {
			if raw, err := os.ReadFile(full); err == nil {
				diagSeq++
				diagScope := fmt.Sprintf("pdiag_%d", diagSeq)
				cleanSVG := normalizeAndSanitizePDFSVG(string(raw), diagScope)
				tok := fmt.Sprintf("@@LOGOS_PDF_DIAG_%d@@", diagSeq)
				diagMap[tok] = `<div class="pdf-diagram">` + cleanSVG + `</div>`
				return "\n\n" + tok + "\n\n"
			}
		}
		return fmt.Sprintf("![%s](file:///%s)", m[1], filepath.ToSlash(full))
	})

	reImg := regexp.MustCompile(`!\[([^\]]*)\]\((/artifacts/[^)]+)\)`)
	processed = reImg.ReplaceAllStringFunc(processed, func(mStr string) string {
		m := reImg.FindStringSubmatch(mStr)
		if len(m) != 3 {
			return mStr
		}
		fname := filepath.Base(m[2])
		full := filepath.Join(artifactsDir, fname)
		if strings.HasSuffix(strings.ToLower(fname), ".svg") {
			if raw, err := os.ReadFile(full); err == nil {
				diagSeq++
				scope := fmt.Sprintf("pdiag_%d", diagSeq)
				cleanSVG := normalizeAndSanitizePDFSVG(string(raw), scope)
				tok := fmt.Sprintf("@@LOGOS_PDF_DIAG_%d@@", diagSeq)
				diagMap[tok] = `<div class="pdf-diagram">` + cleanSVG + `</div>`
				return "\n\n" + tok + "\n\n"
			}
		}
		return fmt.Sprintf("![%s](file:///%s)", m[1], filepath.ToSlash(full))
	})

	// Also inline or resolve shared item assets (/api/share/items/{id}/assets/{filename})
	dataDir := e.cfg.Snapshot().DataDir
	if dataDir != "" {
		reShareImg := regexp.MustCompile(`!\[([^\]]*)\]\((?:https?://[^/\s)]+)?/api/share/items/([^/\s)]+)/assets/([^/\s)]+)\)`)
		processed = reShareImg.ReplaceAllStringFunc(processed, func(mStr string) string {
			m := reShareImg.FindStringSubmatch(mStr)
			if len(m) != 4 {
				return mStr
			}
			shareID := filepath.Base(strings.TrimSpace(m[2]))
			rawName, _ := url.PathUnescape(m[3])
			fname := filepath.Base(strings.TrimSpace(rawName))
			if shareID == "" || shareID == "." || shareID == ".." || fname == "" || fname == "." || fname == ".." {
				return mStr
			}
			full := filepath.Join(dataDir, "share_items", shareID, "assets", fname)
			st, err := os.Stat(full)
			if err != nil || st.IsDir() {
				return mStr
			}
			if strings.HasSuffix(strings.ToLower(fname), ".svg") {
				if raw, err := os.ReadFile(full); err == nil {
					diagSeq++
					scope := fmt.Sprintf("pdiag_%d", diagSeq)
					cleanSVG := normalizeAndSanitizePDFSVG(string(raw), scope)
					tok := fmt.Sprintf("@@LOGOS_PDF_DIAG_%d@@", diagSeq)
					diagMap[tok] = `<div class="pdf-diagram">` + cleanSVG + `</div>`
					return "\n\n" + tok + "\n\n"
				}
			}
			slashFull := filepath.ToSlash(full)
			fileURL := "file:///" + strings.TrimPrefix(slashFull, "/")
			return fmt.Sprintf("![%s](%s)", m[1], fileURL)
		})
	}
	return processed, diagMap, needsClientDiag
}

func extractEmbeddedPrintAssets(tmpDir string, includeDiagBundle bool) {
	_ = fs.WalkDir(printAssetsFS, "printassets", func(p string, d fs.DirEntry, wErr error) error {
		if wErr != nil {
			return wErr
		}
		rel := strings.TrimPrefix(p, "printassets")
		rel = strings.TrimPrefix(rel, "/")
		if rel == "" {
			return nil
		}
		if !includeDiagBundle && rel == "pdf-diagrams.bundle.js" {
			return nil
		}
		target := filepath.Join(tmpDir, filepath.FromSlash(rel))
		if d.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		data, rErr := printAssetsFS.ReadFile(p)
		if rErr != nil {
			return rErr
		}
		return os.WriteFile(target, data, 0o644)
	})
}

func renderHTMLToPDF(ctx context.Context, browser, htmlPath, outPath string) error {
	return renderHTMLToPDFWithBudget(ctx, browser, htmlPath, outPath, 1000)
}

func renderHTMLToPDFWithBudget(ctx context.Context, browser, htmlPath, outPath string, budgetMs int) error {
	if budgetMs <= 0 {
		budgetMs = 1000
	}
	timeout := 45 * time.Second
	if budgetMs >= 8000 {
		timeout = 90 * time.Second
	}
	cCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	slashHTML := filepath.ToSlash(htmlPath)
	fileURL := "file:///" + strings.TrimPrefix(slashHTML, "/")
	if strings.HasPrefix(slashHTML, "/") {
		fileURL = "file://" + slashHTML
	}
	budgetArg := fmt.Sprintf("--virtual-time-budget=%d", budgetMs)
	cmd := exec.CommandContext(
		cCtx,
		browser,
		"--headless=new",
		"--disable-gpu",
		"--no-sandbox",
		"--no-pdf-header-footer",
		"--run-all-compositor-stages-before-draw",
		budgetArg,
		"--print-to-pdf="+outPath,
		fileURL,
	)
	hideWindow(cmd)
	if out, err := cmd.CombinedOutput(); err != nil {
		cmd2 := exec.CommandContext(
			cCtx,
			browser,
			"--headless",
			"--disable-gpu",
			"--no-sandbox",
			"--no-pdf-header-footer",
			budgetArg,
			"--print-to-pdf="+outPath,
			fileURL,
		)
		hideWindow(cmd2)
		if out2, err2 := cmd2.CombinedOutput(); err2 != nil {
			return fmt.Errorf("PDF 导出失败: %s / %s", string(out), string(out2))
		}
	}
	if _, err := os.Stat(outPath); err != nil {
		return fmt.Errorf("PDF 文件未生成: %w", err)
	}
	return nil
}

const pdfMarkdownHelperJS = `
  function escapeHtmlCode(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function renderMdMath(raw, diagMap) {
    const mathTokens = [];
    let text = raw.replace(/\x60\x60\x60([^\r\n]*)\r?\n([\s\S]*?)\x60\x60\x60/g, (m, info, body) => {
      const idx = mathTokens.length;
      const tr = (info || '').trim();
      const sp = tr.search(/\s/);
      const lang = (sp >= 0 ? tr.slice(0, sp) : tr).trim();
      const rest = (sp >= 0 ? tr.slice(sp) : '').trim();
      const tm = rest.match(/(?:^|\s)title\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/i);
      const codeTitle = tm ? (tm[1] || tm[2] || tm[3] || '').trim() : '';
      if (codeTitle || lang) {
        const badge = '<span class="pdf-code-lang">' + escapeHtmlCode((lang || 'CODE').toUpperCase()) + '</span>';
        const ttl = codeTitle ? '<span class="pdf-code-title">' + escapeHtmlCode(codeTitle) + '</span>' : '';
        mathTokens.push('<div class="pdf-code-block"><div class="pdf-code-head">' + badge + ttl + '</div><pre><code>' + escapeHtmlCode(body.replace(/\r?\n$/, '')) + '</code></pre></div>');
      } else {
        mathTokens.push(m);
      }
      return '@@LOGOS_CODE_' + idx + '@@';
    });
    text = text.replace(/\x60([^\x60\n]+)\x60/g, (m) => {
      const idx = mathTokens.length;
      mathTokens.push(m);
      return '@@LOGOS_CODE_' + idx + '@@';
    });
    const pushMath = (tex, displayMode) => {
      const idx = mathTokens.length;
      try {
        mathTokens.push(katex.renderToString(tex.trim(), { displayMode, throwOnError: false, strict: false }));
      } catch (e) {
        mathTokens.push('<code>' + tex + '</code>');
      }
      return '@@LOGOS_MATH_' + idx + '@@';
    };
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => pushMath(t, true));
    text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, t) => pushMath(t, true));
    text = text.replace(/\\\((.+?)\\\)/g, (_, t) => pushMath(t, false));
    text = text.replace(/(?<!\\)\$([^\n$]+?)(?<!\\)\$/g, (_, t) => pushMath(t, false));
    text = text.replace(/@@LOGOS_CODE_(\d+)@@/g, (_, i) => mathTokens[Number(i)] || '');
    let htmlOut = marked.parse(text, { breaks: true, gfm: true });
    htmlOut = htmlOut.replace(/@@LOGOS_MATH_(\d+)@@/g, (_, i) => mathTokens[Number(i)] || '');
    if (diagMap) {
      htmlOut = htmlOut.replace(/<p>\s*(@@LOGOS_PDF_DIAG_\d+@@)\s*<\/p>/g, (_, tok) => diagMap[tok] || '');
      htmlOut = htmlOut.replace(/@@LOGOS_PDF_DIAG_\d+@@/g, (tok) => diagMap[tok] || '');
    }
    return htmlOut;
  }
`

const pdfCommonCSS = `
  @page { size: A4; margin: 18mm 16mm 18mm 16mm; }
  body {
    font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
    color: #0f172a;
    background: #ffffff;
    font-size: 10.5pt;
    line-height: 1.72;
    margin: 0;
  }
  .doc-meta-end {
    color: #64748b;
    font-size: 9pt;
    margin-top: 26pt;
    border-top: 1px solid #e2e8f0;
    padding-top: 8pt;
    text-align: right;
  }
  h1, h2, h3, h4 { break-after: avoid; page-break-after: avoid; color: #0f172a; }
  h1 { font-size: 18.5pt; margin: 0 0 10pt; border-bottom: 1.5px solid #1d4ed8; padding-bottom: 4pt; }
  h2 { font-size: 14pt; margin: 16pt 0 6pt; }
  h3 { font-size: 11.8pt; margin: 12pt 0 4pt; }
  p { margin: 6pt 0; orphans: 3; widows: 3; }
  blockquote {
    margin: 8pt 0;
    padding: 6pt 12pt;
    border-left: 3pt solid #1d4ed8;
    background: #f4f7fb;
    color: #334155;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  code {
    font-family: "Cascadia Code", Consolas, monospace;
    background: #f1f5f9;
    padding: 1pt 4pt;
    border-radius: 3pt;
    font-size: 9.2pt;
  }
  pre {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6pt;
    padding: 8pt 10pt;
    overflow-x: hidden;
    white-space: pre-wrap;
    word-break: break-word;
    break-inside: auto;
    page-break-inside: auto;
  }
  pre code { background: none; padding: 0; }
  .pdf-code-block {
    margin: 8pt 0;
    border: 1px solid #cbd5e1;
    border-radius: 6pt;
    overflow: hidden;
    break-inside: auto;
    page-break-inside: auto;
    background: #f8fafc;
  }
  .pdf-code-head {
    display: flex;
    align-items: center;
    gap: 8pt;
    padding: 4pt 10pt;
    background: #f1f5f9;
    border-bottom: 1px solid #cbd5e1;
    font-size: 8.5pt;
    break-after: avoid;
    page-break-after: avoid;
  }
  .pdf-code-lang {
    font-family: "Cascadia Code", Consolas, monospace;
    font-weight: 700;
    color: #1d4ed8;
  }
  .pdf-code-title {
    font-weight: 600;
    color: #0f172a;
  }
  .pdf-code-block pre {
    margin: 0;
    border: none;
    border-radius: 0;
    background: transparent;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    margin: 10pt 0;
    font-size: 9.6pt;
    line-height: 1.5;
    table-layout: auto;
    break-inside: auto;
    page-break-inside: auto;
  }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
  tbody { break-inside: auto; page-break-inside: auto; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th, td {
    border: 1px solid #cbd5e1;
    padding: 5pt 8pt;
    text-align: left;
    vertical-align: top;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  th { background: #f1f5f9; font-weight: 600; color: #0f172a; }
  tbody tr:nth-child(even) td { background: #f8fafc; }
  img {
    max-width: 100%;
    max-height: 235mm;
    height: auto;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .pdf-diagram {
    margin: 12pt 0;
    text-align: center;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .pdf-diagram svg { display: inline-block; max-width: 100%; max-height: 235mm; }
  .pdf-diagram-title { font-weight: 600; font-size: 10pt; color: #0f172a; margin-bottom: 4pt; }
  .pdf-diagram-caption { font-size: 9pt; color: #475569; margin-top: 4pt; }
  .pdf-diagram-error {
    border: 1px dashed #dc2626;
    background: #fef2f2;
    color: #b91c1c;
    padding: 8pt 10pt;
    border-radius: 6pt;
    font-size: 9pt;
    text-align: left;
  }
  .katex-display { margin: 10pt 0; break-inside: avoid; page-break-inside: avoid; }
`

func (e *PDFExporter) Export(ctx context.Context, title, author, markdown string) (string, string, error) {
	if resumeBody, isRes, rErr := ExtractResumeBlock(markdown); isRes {
		return e.exportResumePDF(ctx, title, resumeBody, rErr)
	}
	if strings.TrimSpace(markdown) == "" {
		return "", "", fmt.Errorf("导出 PDF 的 Markdown 内容不能为空")
	}
	if strings.TrimSpace(title) == "" {
		title = "Logos Document"
	}

	ownerID := auth.UserIDFromContext(ctx)
	_, _, artifactsDir := e.cfg.UserDirs(ownerID)
	processed, diagMap, needsClientDiag := e.preprocessMarkdownWithDiagrams(ctx, ownerID, markdown)

	tmpDir, err := os.MkdirTemp("", "logos-pdf-*")
	if err != nil {
		return "", "", err
	}
	defer os.RemoveAll(tmpDir)
	extractEmbeddedPrintAssets(tmpDir, needsClientDiag)

	mdJSON, _ := json.Marshal(processed)
	diagJSON, _ := json.Marshal(diagMap)
	diagBundleTag := ""
	diagRunJS := ""
	budgetMs := 1000
	if needsClientDiag {
		diagBundleTag = `<script src="pdf-diagrams.bundle.js"></script>`
		diagRunJS = `if (window.__LOGOS_RENDER_PDF_DIAGRAMS__) { window.__LOGOS_RENDER_PDF_DIAGRAMS__(document.getElementById('content')); }`
		budgetMs = 12000
	}
	authorLabel := strings.TrimSpace(author)
	if authorLabel == "" {
		authorLabel = "Logos"
	}
	metaFooter := fmt.Sprintf(`<div class="doc-meta-end">作者：%s · 知明Logos</div>`, html.EscapeString(authorLabel))

	htmlDoc := fmt.Sprintf(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>%s</title>
<link rel="stylesheet" href="katex.min.css" />
<script src="katex.min.js"></script>
<script src="marked.umd.js"></script>
%s
<style>%s</style>
</head>
<body>
<div id="content"></div>
%s
<script>
  %s
  document.getElementById('content').innerHTML = renderMdMath(%s, %s);
  %s
</script>
</body>
</html>`, html.EscapeString(title), diagBundleTag, pdfCommonCSS, metaFooter, pdfMarkdownHelperJS, string(mdJSON), string(diagJSON), diagRunJS)

	htmlPath := filepath.Join(tmpDir, "doc.html")
	if err := os.WriteFile(htmlPath, []byte(htmlDoc), 0o644); err != nil {
		return "", "", err
	}

	safeTitle := sanitizeExportFilename(title, "logos_export")
	outName := fmt.Sprintf("%s_%s.pdf", safeTitle, uuid.NewString()[:8])
	outPath := filepath.Join(artifactsDir, outName)

	browser := findHeadlessBrowser()
	if browser == "" {
		return "", "", fmt.Errorf("未找到 Microsoft Edge / Chrome，无法渲染 PDF")
	}
	if err := renderHTMLToPDFWithBudget(ctx, browser, htmlPath, outPath, budgetMs); err != nil {
		return "", "", err
	}
	if ownerID != "" {
		return outPath, "/artifacts/" + ownerID + "/" + outName, nil
	}
	return outPath, "/artifacts/" + outName, nil
}

// ExportBook builds a formatted Book PDF (#19):
// Page 1: Cover (Book Title, Author, Logos·知明)
// Page 2: Table of Contents ordered by book document sort order with actual rendered PDF page numbers
// Pages 3..N: Ordered chapters
func (e *PDFExporter) ExportBook(ctx context.Context, book BookExportInput) (string, string, error) {
	if len(book.Docs) == 0 {
		return "", "", fmt.Errorf("书籍内没有可导出的文档")
	}
	title := strings.TrimSpace(book.Title)
	if title == "" {
		title = "Logos 书籍导出"
	}
	author := strings.TrimSpace(book.Author)
	if author == "" {
		author = "Logos"
	}

	ownerID := auth.UserIDFromContext(ctx)
	_, _, artifactsDir := e.cfg.UserDirs(ownerID)

	browser := findHeadlessBrowser()
	if browser == "" {
		return "", "", fmt.Errorf("未找到 Microsoft Edge / Chrome，无法渲染 PDF")
	}

	tmpDir, err := os.MkdirTemp("", "logos-book-pdf-*")
	if err != nil {
		return "", "", err
	}
	defer os.RemoveAll(tmpDir)

	type preparedChapter struct {
		Title     string
		GroupName string
		Processed string
		DiagMap   map[string]string
		Marker    string
		PageNum   int
	}
	chapters := make([]preparedChapter, 0, len(book.Docs))
	markers := make([]string, 0, len(book.Docs))
	needsClientDiag := false
	for i, d := range book.Docs {
		chTitle := strings.TrimSpace(d.Title)
		if chTitle == "" {
			chTitle = fmt.Sprintf("第 %d 章", i+1)
		}
		mk := fmt.Sprintf("[#LCH:%d#]", i)
		markers = append(markers, mk)
		proc, dmap, need := e.preprocessMarkdownWithDiagrams(ctx, ownerID, d.Markdown)
		if need {
			needsClientDiag = true
		}
		chapters = append(chapters, preparedChapter{
			Title:     chTitle,
			GroupName: strings.TrimSpace(d.GroupName),
			Processed: proc,
			DiagMap:   dmap,
			Marker:    mk,
			PageNum:   3 + i,
		})
	}
	extractEmbeddedPrintAssets(tmpDir, needsClientDiag)
	budgetMs := 1000
	diagBundleTag := ""
	diagRunJS := ""
	if needsClientDiag {
		diagBundleTag = `<script src="pdf-diagrams.bundle.js"></script>`
		diagRunJS = `if (window.__LOGOS_RENDER_PDF_DIAGRAMS__) { window.__LOGOS_RENDER_PDF_DIAGRAMS__(document.body); }`
		budgetMs = 15000
	}

	buildBookHTML := func(includeAnchors bool) string {
		var tocRows strings.Builder
		lastGroup := ""
		for i, ch := range chapters {
			if ch.GroupName != "" && ch.GroupName != lastGroup {
				tocRows.WriteString(fmt.Sprintf(`<div class="toc-group">%s</div>`, html.EscapeString(ch.GroupName)))
				lastGroup = ch.GroupName
			}
			tocRows.WriteString(fmt.Sprintf(
				`<div class="toc-row"><span class="toc-num">%02d</span><span class="toc-title">%s</span><span class="toc-dots"></span><span class="toc-page">第 %d 页</span></div>`,
				i+1,
				html.EscapeString(ch.Title),
				ch.PageNum,
			))
		}

		var chaptersHTML strings.Builder
		var chData []map[string]any
		for i, ch := range chapters {
			anchorHTML := ""
			if includeAnchors {
				anchorHTML = fmt.Sprintf(`<span class="pdf-anchor">%s</span>`, ch.Marker)
			}
			cls := "book-chapter"
			if i > 0 {
				cls += " book-chapter-break"
			}
			groupBadge := ""
			if ch.GroupName != "" {
				groupBadge = fmt.Sprintf(`<div class="chapter-group">%s</div>`, html.EscapeString(ch.GroupName))
			}
			chaptersHTML.WriteString(fmt.Sprintf(
				`<section class="%s">%s%s<div class="chapter-body" id="ch_%d"></div></section>`,
				cls, anchorHTML, groupBadge, i,
			))
			chData = append(chData, map[string]any{"id": fmt.Sprintf("ch_%d", i), "md": ch.Processed, "diag": ch.DiagMap})
		}
		chDataJSON, _ := json.Marshal(chData)

		bookCSS := pdfCommonCSS + `
  .book-cover {
    height: 256mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 26mm 18mm;
    box-sizing: border-box;
    border: 1.5pt solid #dbe3ee;
    background: linear-gradient(165deg, #ffffff 60%, #f4f7fb 100%);
    page-break-after: always;
  }
  .cover-top-tag {
    font-size: 10pt;
    letter-spacing: 0.22em;
    color: #1d4ed8;
    font-weight: 600;
  }
  .cover-main {
    margin: auto 0;
  }
  .cover-artwork {
    margin-bottom: 18pt;
    max-width: 110mm;
  }
  .cover-artwork img {
    display: block;
    max-width: 100%;
    max-height: 92mm;
    border-radius: 6pt;
    border: 1pt solid #dbe3ee;
    box-shadow: 0 8pt 20pt rgba(15, 23, 42, 0.14);
    object-fit: cover;
  }
  .cover-rule {
    width: 64pt;
    height: 3pt;
    background: #1d4ed8;
    margin-bottom: 18pt;
  }
  .cover-title {
    font-size: 28pt;
    line-height: 1.28;
    font-weight: 700;
    color: #0f172a;
    margin: 0 0 14pt;
    border: none;
    padding: 0;
  }
  .cover-desc {
    font-size: 11.5pt;
    line-height: 1.7;
    color: #475569;
    max-width: 90%;
  }
  .cover-footer {
    border-top: 1px solid #cbd5e1;
    padding-top: 14pt;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 11pt;
    color: #334155;
  }
  .cover-author {
    font-weight: 600;
    color: #0f172a;
  }
  .cover-brand {
    font-weight: 700;
    color: #1d4ed8;
    letter-spacing: 0.08em;
  }
  .book-toc {
    page-break-after: always;
    padding-top: 6mm;
  }
  .toc-heading {
    font-size: 19pt;
    font-weight: 700;
    border-bottom: 2px solid #1d4ed8;
    padding-bottom: 6pt;
    margin-bottom: 14pt;
  }
  .toc-group {
    font-size: 9.5pt;
    font-weight: 700;
    color: #1d4ed8;
    margin: 10pt 0 4pt;
    letter-spacing: 0.06em;
  }
  .toc-row {
    display: flex;
    align-items: baseline;
    gap: 8pt;
    padding: 4.5pt 0;
    font-size: 10.5pt;
  }
  .toc-num {
    font-family: "Cascadia Code", monospace;
    font-size: 9pt;
    color: #1d4ed8;
    min-width: 20pt;
  }
  .toc-title {
    font-weight: 500;
    color: #0f172a;
  }
  .toc-dots {
    flex: 1;
    border-bottom: 1px dotted #cbd5e1;
    margin: 0 4pt;
  }
  .toc-page {
    font-size: 9.5pt;
    color: #475569;
    white-space: nowrap;
  }
  .book-chapter-break {
    page-break-before: always;
  }
  .chapter-group {
    font-size: 9.5pt;
    color: #1d4ed8;
    font-weight: 600;
    margin-bottom: 4pt;
    letter-spacing: 0.05em;
  }
  .pdf-anchor {
    font-size: 4pt;
    line-height: 4pt;
    color: #ffffff;
    display: block;
    margin: 0;
    padding: 0;
  }
`
		descHTML := ""
		if strings.TrimSpace(book.Description) != "" {
			descHTML = fmt.Sprintf(`<p class="cover-desc">%s</p>`, html.EscapeString(book.Description))
		}
		artHTML := ""
		if cov := resolvePDFBookCover(e.cfg.Snapshot().DataDir, strings.TrimSpace(book.Cover)); isSafePDFImageCover(cov) {
			artHTML = fmt.Sprintf(`<div class="cover-artwork"><img src="%s" alt="封面" /></div>`, html.EscapeString(cov))
		}
		return fmt.Sprintf(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>%s</title>
<link rel="stylesheet" href="katex.min.css" />
<script src="katex.min.js"></script>
<script src="marked.umd.js"></script>
%s
<style>%s</style>
</head>
<body>
  <div class="book-cover">
    <div class="cover-top-tag">LOGOS · 知明Logos 知识库汇编</div>
    <div class="cover-main">
      %s
      <div class="cover-rule"></div>
      <h1 class="cover-title">%s</h1>
      %s
    </div>
    <div class="cover-footer">
      <span class="cover-author">作者：%s</span>
      <span class="cover-brand">知明Logos</span>
    </div>
  </div>

  <div class="book-toc">
    <div class="toc-heading">目录</div>
    %s
  </div>

  %s
  <script>
    %s
    const list = %s;
    for (const item of list) {
      const el = document.getElementById(item.id);
      if (el) el.innerHTML = renderMdMath(item.md, item.diag);
    }
    %s
  </script>
</body>
</html>`,
			html.EscapeString(title), diagBundleTag, bookCSS,
			artHTML, html.EscapeString(title), descHTML, html.EscapeString(author),
			tocRows.String(), chaptersHTML.String(), pdfMarkdownHelperJS, string(chDataJSON), diagRunJS,
		)
	}

	// Pass 1: Render with chapter anchors to locate actual physical PDF page numbers
	pass1HTML := filepath.Join(tmpDir, "book_pass1.html")
	pass1PDF := filepath.Join(tmpDir, "book_pass1.pdf")
	if err := os.WriteFile(pass1HTML, []byte(buildBookHTML(true)), 0o644); err != nil {
		return "", "", err
	}
	if err := renderHTMLToPDFWithBudget(ctx, browser, pass1HTML, pass1PDF, budgetMs); err != nil {
		return "", "", err
	}

	if e.worker != nil {
		if res, wErr := e.worker.PostJSON(ctx, "/pdf_toc_pages", map[string]any{
			"pdf_path": pass1PDF,
			"markers":  markers,
		}); wErr == nil {
			if pgMap, ok := res["pages"].(map[string]any); ok {
				for i := range chapters {
					if v, ok2 := pgMap[chapters[i].Marker].(float64); ok2 && int(v) > 0 {
						chapters[i].PageNum = int(v)
					}
				}
			}
		}
	}

	// Pass 2: Render final clean PDF with resolved exact physical page numbers in Page 2 TOC
	safeTitle := sanitizeExportFilename(title, "logos_book")
	outName := fmt.Sprintf("%s_%s.pdf", safeTitle, uuid.NewString()[:8])
	outPath := filepath.Join(artifactsDir, outName)
	pass2HTML := filepath.Join(tmpDir, "book_pass2.html")
	if err := os.WriteFile(pass2HTML, []byte(buildBookHTML(false)), 0o644); err != nil {
		return "", "", err
	}
	if err := renderHTMLToPDFWithBudget(ctx, browser, pass2HTML, outPath, budgetMs); err != nil {
		return "", "", err
	}
	if ownerID != "" {
		return outPath, "/artifacts/" + ownerID + "/" + outName, nil
	}
	return outPath, "/artifacts/" + outName, nil
}

func resolvePDFBookCover(dataDir, raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" || dataDir == "" {
		return raw
	}
	reShare := regexp.MustCompile(`^(?:https?://[^/\s]+)?/api/share/items/([^/\s]+)/assets/([^/\s?#]+)(?:[?#].*)?$`)
	if m := reShare.FindStringSubmatch(raw); len(m) == 3 {
		shareID := filepath.Base(strings.TrimSpace(m[1]))
		rawName, _ := url.PathUnescape(m[2])
		fname := filepath.Base(strings.TrimSpace(rawName))
		if shareID != "" && shareID != "." && shareID != ".." && fname != "" && fname != "." && fname != ".." {
			full := filepath.Join(dataDir, "share_items", shareID, "assets", fname)
			if st, err := os.Stat(full); err == nil && !st.IsDir() {
				slashFull := filepath.ToSlash(full)
				return "file:///" + strings.TrimPrefix(slashFull, "/")
			}
		}
	}
	return raw
}

func isSafePDFImageCover(raw string) bool {
	if raw == "" || len(raw) > (2<<20) {
		return false
	}
	low := strings.ToLower(raw)
	if strings.HasPrefix(low, "http://") || strings.HasPrefix(low, "https://") || strings.HasPrefix(low, "file:///") {
		return true
	}
	return strings.HasPrefix(low, "data:image/png;base64,") ||
		strings.HasPrefix(low, "data:image/jpeg;base64,") ||
		strings.HasPrefix(low, "data:image/jpg;base64,") ||
		strings.HasPrefix(low, "data:image/webp;base64,") ||
		strings.HasPrefix(low, "data:image/gif;base64,")
}

func sanitizeExportFilename(name, fallback string) string {
	safe := regexp.MustCompile(`[^\p{L}\p{N}_-]+`).ReplaceAllString(name, "_")
	safe = strings.Trim(safe, "_")
	if safe == "" {
		return fallback
	}
	return safe
}

func findHeadlessBrowser() string {
	candidates := []string{
		`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`,
		`C:\Program Files\Microsoft\Edge\Application\msedge.exe`,
		`C:\Program Files\Google\Chrome\Application\chrome.exe`,
		`/usr/bin/chromium`,
		`/usr/bin/chromium-browser`,
		`/usr/bin/google-chrome`,
	}
	for _, c := range candidates {
		if st, err := os.Stat(c); err == nil && !st.IsDir() {
			return c
		}
	}
	for _, name := range []string{"msedge", "chromium", "chromium-browser", "google-chrome"} {
		if p, err := exec.LookPath(name); err == nil {
			return p
		}
	}
	return ""
}
