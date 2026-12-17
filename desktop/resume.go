package main

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"syscall"
	"time"
)

var (
	deskReFenceResume = regexp.MustCompile(`(?i)^` + "`{3,}" + `\s*resume(?:\s+.*)?$`)
	deskReFenceClose  = regexp.MustCompile(`^` + "`{3,}" + `\s*$`)
	deskReRawDirective = regexp.MustCompile(`(?m)^\s*@(?:resume|profile|table|split|section|image)(?:\s|$)`)
)

func desktopHasResumeSuffix(p string) bool {
	return strings.HasSuffix(strings.ToLower(strings.TrimSpace(p)), ".resume.md")
}

func desktopSplitDerivedDocExt(p string) (string, string) {
	low := strings.ToLower(p)
	for _, suf := range []string{".resume.md", ".plan.md", ".markdown", ".md"} {
		if strings.HasSuffix(low, suf) {
			return p[:len(p)-len(suf)], p[len(p)-len(suf):]
		}
	}
	ext := filepath.Ext(p)
	return strings.TrimSuffix(p, ext), ext
}

func desktopExtractResumeBlock(markdown string) (body string, isResume bool, err error) {
	norm := strings.TrimPrefix(strings.ReplaceAll(strings.ReplaceAll(markdown, "\r\n", "\n"), "\r", "\n"), "\uFEFF")
	lines := strings.Split(norm, "\n")

	openIdx := -1
	closeIdx := -1
	for i, ln := range lines {
		tr := strings.TrimSpace(ln)
		if openIdx < 0 {
			if deskReFenceResume.MatchString(tr) {
				openIdx = i
			}
			continue
		}
		if deskReFenceClose.MatchString(tr) {
			closeIdx = i
			break
		}
	}
	if openIdx >= 0 {
		if closeIdx < 0 {
			closeIdx = len(lines)
		}
		inner := strings.TrimSpace(strings.Join(lines[openIdx+1:closeIdx], "\n"))
		if inner == "" {
			return "", true, fmt.Errorf("简历文档内容不能为空")
		}
		return inner, true, nil
	}
	if deskReRawDirective.MatchString(norm) {
		trimmed := strings.TrimSpace(norm)
		if trimmed == "" {
			return "", true, fmt.Errorf("简历文档内容不能为空")
		}
		return trimmed, true, nil
	}
	return "", false, nil
}

func desktopValidateResumeKBDocument(docPath, markdown string) error {
	body, isRes, err := desktopExtractResumeBlock(markdown)
	if !isRes && !desktopHasResumeSuffix(docPath) {
		return nil
	}
	if err != nil {
		return err
	}
	if strings.TrimSpace(body) == "" {
		return fmt.Errorf("简历内容不能为空")
	}
	return nil
}

func findDesktopHeadlessBrowser() string {
	candidates := []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Google", "Chrome", "Application", "chrome.exe"),
	}
	for _, p := range candidates {
		if p != "" {
			if st, err := os.Stat(p); err == nil && !st.IsDir() {
				return p
			}
		}
	}
	for _, name := range []string{"msedge", "chrome", "chromium"} {
		if p, err := exec.LookPath(name); err == nil {
			return p
		}
	}
	return ""
}

// DesktopExportHTMLToPDF renders an A4 HTML resume document locally using headless Edge/Chrome,
// saving directly into Downloads/Logos and revealing in Explorer (works fully offline / Portable).
func (a *App) DesktopExportHTMLToPDF(filename string, htmlDoc string) (string, error) {
	browser := findDesktopHeadlessBrowser()
	if browser == "" {
		return "", fmt.Errorf("未检测到本地 Edge/Chrome，无法离线生成 PDF")
	}
	home, err := os.UserHomeDir()
	if err != nil {
		home = os.TempDir()
	}
	dlDir := filepath.Join(home, "Downloads", "Logos")
	_ = os.MkdirAll(dlDir, 0o755)
	clean := filepath.Base(strings.TrimSpace(filename))
	if clean == "" || clean == "." {
		clean = "resume.pdf"
	}
	if !strings.HasSuffix(strings.ToLower(clean), ".pdf") {
		clean += ".pdf"
	}
	outPath := filepath.Join(dlDir, clean)

	tmpDir, err := os.MkdirTemp("", "logos-desk-pdf-*")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(tmpDir)

	htmlPath := filepath.Join(tmpDir, "resume.html")
	if err := os.WriteFile(htmlPath, []byte(htmlDoc), 0o644); err != nil {
		return "", err
	}
	slashHTML := filepath.ToSlash(htmlPath)
	fileURL := "file:///" + strings.TrimPrefix(slashHTML, "/")

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	cmd := exec.CommandContext(
		ctx,
		browser,
		"--headless=new",
		"--disable-gpu",
		"--no-sandbox",
		"--no-pdf-header-footer",
		"--print-to-pdf="+outPath,
		fileURL,
	)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	if out, err := cmd.CombinedOutput(); err != nil {
		cmd2 := exec.CommandContext(
			ctx,
			browser,
			"--headless",
			"--disable-gpu",
			"--no-sandbox",
			"--no-pdf-header-footer",
			"--print-to-pdf="+outPath,
			fileURL,
		)
		cmd2.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
		if out2, err2 := cmd2.CombinedOutput(); err2 != nil {
			return "", fmt.Errorf("本地 PDF 导出失败: %s / %s", string(out), string(out2))
		}
	}
	_, _ = revealInWindowsExplorer(outPath, false)
	return outPath, nil
}
