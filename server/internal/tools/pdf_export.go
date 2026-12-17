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
	// Pre-render server diagram code blocks into inline SVGs before HTML generation
	reFence := regexp.MustCompile("(?s)```([\\w-]+)?\\r?\\n(.*?)```")
	processed := reFence.ReplaceAllStringFunc(markdown, func(block string) string {
		m := reFence.FindStringSubmatch(block)
		if len(m) != 3 {
			return block
		}
		lang := strings.ToLower(strings.TrimSpace(m[1]))
		code := strings.TrimSpace(m[2])
		switch lang {
		case "sfg", "block", "mechanics", "circuit", "chemistry", "geology", "geometry", "plot3d", "vectorfield", "d2", "mathplot_py", "draw":
			if e.diag != nil {
				rawParams, _ := json.Marshal(map[string]any{"engine": lang, "code": code, "theme": "light"})
				if res, err := e.diag.Execute(ctx, "user", rawParams); err == nil && len(res.Artifacts) > 0 && res.Artifacts[0].Content != "" {
					return "\n<div class=\"pdf-diagram\">" + res.Artifacts[0].Content + "</div>\n"
				}
			}
		}
		return block
	})

	// Also inline local /artifacts/.../*.svg or file images if present in Markdown
	_, _, artifactsDir := e.cfg.UserDirs(ownerID)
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
				return "\n<div class=\"pdf-diagram\">" + string(raw) + "</div>\n"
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
					return "\n<div class=\"pdf-diagram\">" + string(raw) + "</div>\n"
				}
			}
			slashFull := filepath.ToSlash(full)
			fileURL := "file:///" + strings.TrimPrefix(slashFull, "/")
			return fmt.Sprintf("![%s](%s)", m[1], fileURL)
		})
	}
	return processed
}

func extractEmbeddedPrintAssets(tmpDir string) {
	_ = fs.WalkDir(printAssetsFS, "printassets", func(p string, d fs.DirEntry, wErr error) error {
		if wErr != nil {
			return wErr
		}
		rel := strings.TrimPrefix(p, "printassets")
		rel = strings.TrimPrefix(rel, "/")
		if rel == "" {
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
	cCtx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	slashHTML := filepath.ToSlash(htmlPath)
	fileURL := "file:///" + strings.TrimPrefix(slashHTML, "/")
	if strings.HasPrefix(slashHTML, "/") {
		fileURL = "file://" + slashHTML
	}
	cmd := exec.CommandContext(
		cCtx,
		browser,
		"--headless=new",
		"--disable-gpu",
		"--no-sandbox",
		"--no-pdf-header-footer",
		"--virtual-time-budget=500",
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
  function renderMdMath(raw) {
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
    return htmlOut;
  }
`

const pdfCommonCSS = `
  @page { size: A4; margin: 18mm 16mm 18mm 16mm; }
  body {
    font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
    color: #111827;
    background: #ffffff;
    font-size: 11pt;
    line-height: 1.72;
    margin: 0;
  }
  .doc-meta-end {
    color: #6b7280;
    font-size: 9.5pt;
    margin-top: 26pt;
    border-top: 1px solid #e5e7eb;
    padding-top: 8pt;
    text-align: right;
  }
  h1 { font-size: 19pt; margin: 0 0 10pt; border-bottom: 1.5px solid #1d4ed8; padding-bottom: 4pt; }
  h2 { font-size: 14.5pt; margin: 16pt 0 6pt; }
  h3 { font-size: 12pt; margin: 12pt 0 4pt; }
  p { margin: 6pt 0; }
  blockquote {
    margin: 8pt 0;
    padding: 6pt 12pt;
    border-left: 3pt solid #1d4ed8;
    background: #f4f7fb;
    color: #334155;
  }
  code {
    font-family: "Cascadia Code", Consolas, monospace;
    background: #f3f4f6;
    padding: 1pt 4pt;
    border-radius: 3pt;
    font-size: 9.5pt;
  }
  pre {
    background: #f8fafc;
    border: 1px solid #e5e7eb;
    border-radius: 6pt;
    padding: 8pt 10pt;
    overflow-x: hidden;
    white-space: pre-wrap;
    page-break-inside: avoid;
  }
  pre code { background: none; padding: 0; }
  .pdf-code-block {
    margin: 8pt 0;
    border: 1px solid #cbd5e1;
    border-radius: 6pt;
    overflow: hidden;
    page-break-inside: avoid;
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
  table { border-collapse: collapse; width: 100%; margin: 10pt 0; font-size: 10pt; page-break-inside: avoid; }
  th, td { border: 1px solid #d1d5db; padding: 5pt 8pt; text-align: left; }
  th { background: #f3f4f6; }
  .pdf-diagram {
    margin: 12pt 0;
    text-align: center;
    page-break-inside: avoid;
  }
  .pdf-diagram svg { max-width: 100%; height: auto; }
  .katex-display { margin: 10pt 0; page-break-inside: avoid; }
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
	processed := e.preprocessMarkdown(ctx, ownerID, markdown)

	tmpDir, err := os.MkdirTemp("", "logos-pdf-*")
	if err != nil {
		return "", "", err
	}
	defer os.RemoveAll(tmpDir)
	extractEmbeddedPrintAssets(tmpDir)

	mdJSON, _ := json.Marshal(processed)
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
<style>%s</style>
</head>
<body>
<div id="content"></div>
%s
<script>
  %s
  document.getElementById('content').innerHTML = renderMdMath(%s);
</script>
</body>
</html>`, html.EscapeString(title), pdfCommonCSS, metaFooter, pdfMarkdownHelperJS, string(mdJSON))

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
	if err := renderHTMLToPDF(ctx, browser, htmlPath, outPath); err != nil {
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
	extractEmbeddedPrintAssets(tmpDir)

	type preparedChapter struct {
		Title     string
		GroupName string
		Processed string
		Marker    string
		PageNum   int
	}
	chapters := make([]preparedChapter, 0, len(book.Docs))
	markers := make([]string, 0, len(book.Docs))
	for i, d := range book.Docs {
		chTitle := strings.TrimSpace(d.Title)
		if chTitle == "" {
			chTitle = fmt.Sprintf("第 %d 章", i+1)
		}
		mk := fmt.Sprintf("[#LCH:%d#]", i)
		markers = append(markers, mk)
		chapters = append(chapters, preparedChapter{
			Title:     chTitle,
			GroupName: strings.TrimSpace(d.GroupName),
			Processed: e.preprocessMarkdown(ctx, ownerID, d.Markdown),
			Marker:    mk,
			PageNum:   3 + i,
		})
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
		var chData []map[string]string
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
			chData = append(chData, map[string]string{"id": fmt.Sprintf("ch_%d", i), "md": ch.Processed})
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
      if (el) el.innerHTML = renderMdMath(item.md);
    }
  </script>
</body>
</html>`,
			html.EscapeString(title), bookCSS,
			artHTML, html.EscapeString(title), descHTML, html.EscapeString(author),
			tocRows.String(), chaptersHTML.String(), pdfMarkdownHelperJS, string(chDataJSON),
		)
	}

	// Pass 1: Render with chapter anchors to locate actual physical PDF page numbers
	pass1HTML := filepath.Join(tmpDir, "book_pass1.html")
	pass1PDF := filepath.Join(tmpDir, "book_pass1.pdf")
	if err := os.WriteFile(pass1HTML, []byte(buildBookHTML(true)), 0o644); err != nil {
		return "", "", err
	}
	if err := renderHTMLToPDF(ctx, browser, pass1HTML, pass1PDF); err != nil {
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
	if err := renderHTMLToPDF(ctx, browser, pass2HTML, outPath); err != nil {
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
