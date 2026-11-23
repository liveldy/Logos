package tools

import (
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"html"
	"io/fs"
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
	cfg  *config.Config
	diag *DiagramTool
}

func NewPDFExporter(cfg *config.Config, diag *DiagramTool) *PDFExporter {
	return &PDFExporter{cfg: cfg, diag: diag}
}

func (e *PDFExporter) Export(ctx context.Context, title, author, markdown string) (string, string, error) {
	if strings.TrimSpace(markdown) == "" {
		return "", "", fmt.Errorf("导出 PDF 的 Markdown 内容不能为空")
	}
	if strings.TrimSpace(title) == "" {
		title = "Logos Document"
	}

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
		case "sfg", "block", "mechanics", "circuit", "geometry", "plot3d", "vectorfield", "d2", "mathplot_py":
			if e.diag != nil {
				rawParams, _ := json.Marshal(map[string]any{"engine": lang, "code": code, "theme": "light"})
				if res, err := e.diag.Execute(ctx, "user", rawParams); err == nil && len(res.Artifacts) > 0 && res.Artifacts[0].Content != "" {
					return "\n<div class=\"pdf-diagram\">" + res.Artifacts[0].Content + "</div>\n"
				}
			}
		}
		return block
	})

	// Also inline local /artifacts/*.svg images if present in Markdown
	ownerID := auth.UserIDFromContext(ctx)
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

	tmpDir, err := os.MkdirTemp("", "logos-pdf-*")
	if err != nil {
		return "", "", err
	}
	defer os.RemoveAll(tmpDir)

	// Extract embedded KaTeX + Marked assets into tmpDir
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

	mdJSON, _ := json.Marshal(processed)
	metaHeader := ""
	if strings.TrimSpace(author) != "" {
		metaHeader = fmt.Sprintf(`<div class="doc-meta">作者：%s · 导出自 Logos</div>`, html.EscapeString(author))
	}

	htmlDoc := fmt.Sprintf(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>%s</title>
<link rel="stylesheet" href="katex.min.css" />
<script src="katex.min.js"></script>
<script src="marked.umd.js"></script>
<style>
  @page { size: A4; margin: 18mm 16mm 18mm 16mm; }
  body {
    font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
    color: #111827;
    background: #ffffff;
    font-size: 11pt;
    line-height: 1.72;
    margin: 0;
  }
  .doc-meta {
    color: #6b7280;
    font-size: 9.5pt;
    margin-bottom: 14pt;
    border-bottom: 1px solid #e5e7eb;
    padding-bottom: 6pt;
  }
  h1 { font-size: 19pt; margin: 0 0 10pt; border-bottom: 1.5px solid #d4af37; padding-bottom: 4pt; }
  h2 { font-size: 14.5pt; margin: 16pt 0 6pt; }
  h3 { font-size: 12pt; margin: 12pt 0 4pt; }
  p { margin: 6pt 0; }
  blockquote {
    margin: 8pt 0;
    padding: 6pt 12pt;
    border-left: 3pt solid #9b7421;
    background: #faf8f2;
    color: #374151;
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
  table { border-collapse: collapse; width: 100%%; margin: 10pt 0; font-size: 10pt; page-break-inside: avoid; }
  th, td { border: 1px solid #d1d5db; padding: 5pt 8pt; text-align: left; }
  th { background: #f3f4f6; }
  .pdf-diagram {
    margin: 12pt 0;
    text-align: center;
    page-break-inside: avoid;
  }
  .pdf-diagram svg { max-width: 100%%; height: auto; }
  .katex-display { margin: 10pt 0; page-break-inside: avoid; }
</style>
</head>
<body>
%s
<div id="content"></div>
<script>
  const raw = %s;
  const mathTokens = [];
  let text = raw.replace(/\x60\x60\x60([\s\S]*?)\x60\x60\x60/g, (m) => {
    const idx = mathTokens.length;
    mathTokens.push(m);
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
  let html = marked.parse(text, { breaks: true, gfm: true });
  html = html.replace(/@@LOGOS_MATH_(\d+)@@/g, (_, i) => mathTokens[Number(i)] || '');
  document.getElementById('content').innerHTML = html;
</script>
</body>
</html>`, html.EscapeString(title), metaHeader, string(mdJSON))

	htmlPath := filepath.Join(tmpDir, "doc.html")
	if err := os.WriteFile(htmlPath, []byte(htmlDoc), 0o644); err != nil {
		return "", "", err
	}

	safeTitle := regexp.MustCompile(`[^\p{L}\p{N}_-]+`).ReplaceAllString(title, "_")
	safeTitle = strings.Trim(safeTitle, "_")
	if safeTitle == "" {
		safeTitle = "logos_export"
	}
	outName := fmt.Sprintf("%s_%s.pdf", safeTitle, uuid.NewString()[:8])
	outPath := filepath.Join(artifactsDir, outName)

	browser := findHeadlessBrowser()
	if browser == "" {
		return "", "", fmt.Errorf("未找到 Microsoft Edge / Chrome，无法渲染 PDF")
	}

	cCtx, cancel := context.WithTimeout(ctx, 35*time.Second)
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
		"--virtual-time-budget=2500",
		"--print-to-pdf="+outPath,
		fileURL,
	)
	hideWindow(cmd)
	if out, err := cmd.CombinedOutput(); err != nil {
		// Retry legacy --headless flag for older Edge/Chromium builds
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
			return "", "", fmt.Errorf("PDF 导出失败: %s / %s", string(out), string(out2))
		}
	}

	if _, err := os.Stat(outPath); err != nil {
		return "", "", fmt.Errorf("PDF 文件未生成: %w", err)
	}
	if ownerID != "" {
		return outPath, "/artifacts/" + ownerID + "/" + outName, nil
	}
	return outPath, "/artifacts/" + outName, nil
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
