package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"logos-server/internal/auth"
	"logos-server/internal/config"
)

const maxWebDownloadBytes int64 = 256 << 20 // 256 MB safety cap

type WebDownloadTool struct {
	cfg           *config.Config
	quotaFn       func(uid string, addBytes int64) error
	allowLoopback bool // reserved exclusively for isolated unit tests
}

func NewWebDownloadTool(cfg *config.Config, quotaFn func(uid string, addBytes int64) error) *WebDownloadTool {
	return &WebDownloadTool{
		cfg:     cfg,
		quotaFn: quotaFn,
	}
}

func (t *WebDownloadTool) ID() string   { return "web_download" }
func (t *WebDownloadTool) Name() string { return "Web File Downloader" }
func (t *WebDownloadTool) ZhName() string {
	return "联网文件下载"
}
func (t *WebDownloadTool) Category() string { return "network" }
func (t *WebDownloadTool) Description() string {
	return "从指定 HTTP/HTTPS 链接下载远程文件（PDF、学术论文、图像、Markdown、文档、代码或压缩包等）并持久化保存至当前对话工作区，支持实时下载进度回调；下载完成后可将返回的 file_path 直接传给 doc_convert 或 image_to_diagram 读取处理。"
}

func (t *WebDownloadTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type":     "object",
		"required": []string{"url"},
		"properties": map[string]any{
			"url": map[string]any{
				"type":        "string",
				"description": "要下载的 HTTP 或 HTTPS 文件直链地址",
			},
			"filename": map[string]any{
				"type":        "string",
				"description": "可选：自定义保存文件名（如 paper.pdf），留空时自动从响应头或 URL 提取",
			},
			"headers": map[string]any{
				"type":        "object",
				"description": "可选：附加 HTTP 请求头（如 Referer 或 Accept）",
			},
			"timeout_sec": map[string]any{
				"type":        "integer",
				"default":     120,
				"description": "可选：下载超时秒数（默认 120 秒，最大 600 秒）",
			},
		},
	}
}

func (t *WebDownloadTool) Execute(ctx context.Context, caller string, raw json.RawMessage) (*Result, error) {
	return t.ExecuteProgress(ctx, caller, raw, nil)
}

func (t *WebDownloadTool) ExecuteProgress(
	ctx context.Context,
	caller string,
	raw json.RawMessage,
	onProgress ProgressFunc,
) (*Result, error) {
	var p struct {
		URL        string            `json:"url"`
		Filename   string            `json:"filename"`
		Headers    map[string]string `json:"headers"`
		TimeoutSec int               `json:"timeout_sec"`
	}
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("invalid parameters: %w", err)
	}
	rawURL := strings.TrimSpace(p.URL)
	if rawURL == "" {
		return nil, fmt.Errorf("url 不能为空")
	}
	parsedURL, err := url.Parse(rawURL)
	if err != nil || (parsedURL.Scheme != "http" && parsedURL.Scheme != "https") || parsedURL.Host == "" {
		return nil, fmt.Errorf("仅支持有效的 http:// 或 https:// 文件链接")
	}
	if !t.allowLoopback {
		if err := validatePublicURLHost(ctx, parsedURL.Hostname()); err != nil {
			return nil, err
		}
	}

	timeout := 120 * time.Second
	if p.TimeoutSec > 0 {
		if p.TimeoutSec > 600 {
			p.TimeoutSec = 600
		}
		timeout = time.Duration(p.TimeoutSec) * time.Second
	}
	dlCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	if onProgress != nil {
		onProgress(ProgressUpdate{Percent: 0, Processed: 0, Total: 0, Stage: fmt.Sprintf("正在连接 %s...", parsedURL.Host)})
	}

	client := &http.Client{
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 8 {
				return fmt.Errorf("重定向次数过多")
			}
			if req.URL.Scheme != "http" && req.URL.Scheme != "https" {
				return fmt.Errorf("禁止重定向到非 HTTP/HTTPS 协议")
			}
			if !t.allowLoopback {
				return validatePublicURLHost(req.Context(), req.URL.Hostname())
			}
			return nil
		},
	}

	req, err := http.NewRequestWithContext(dlCtx, http.MethodGet, parsedURL.String(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) LogosDownloader/1.3.6")
	req.Header.Set("Accept", "*/*")
	for k, v := range p.Headers {
		if strings.TrimSpace(k) != "" && strings.TrimSpace(v) != "" {
			req.Header.Set(strings.TrimSpace(k), strings.TrimSpace(v))
		}
	}

	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求下载链接失败: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		snippetBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, fmt.Errorf("下载失败 HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(snippetBytes)))
	}

	ownerID := auth.UserIDFromContext(ctx)
	totalBytes := resp.ContentLength
	if totalBytes > maxWebDownloadBytes {
		return nil, fmt.Errorf("远程文件体积（%s）超出 256MB 单文件上限", formatByteLabel(totalBytes))
	}
	if totalBytes > 0 && t.quotaFn != nil {
		if qErr := t.quotaFn(ownerID, totalBytes); qErr != nil {
			return nil, qErr
		}
	}

	ct := strings.TrimSpace(resp.Header.Get("Content-Type"))
	mimeType := ""
	if ct != "" {
		if mt, _, mErr := mime.ParseMediaType(ct); mErr == nil {
			mimeType = mt
		}
	}

	cleanName := resolveDownloadedFilename(p.Filename, resp.Header.Get("Content-Disposition"), resp.Request.URL.Path, mimeType)

	_, _, artifactsDir := t.cfg.UserDirs(ownerID)
	dlDir := filepath.Join(artifactsDir, "downloads")
	if err := os.MkdirAll(dlDir, 0o755); err != nil {
		return nil, err
	}
	storedName := uuid.NewString()[:8] + "_" + cleanName
	destPath := filepath.Join(dlDir, storedName)
	outFile, err := os.Create(destPath)
	if err != nil {
		return nil, err
	}

	cleanupOnErr := true
	defer func() {
		if outFile != nil {
			_ = outFile.Close()
		}
		if cleanupOnErr {
			_ = os.Remove(destPath)
		}
	}()

	buf := make([]byte, 32*1024)
	var downloaded int64
	lastEmitAt := time.Time{}
	lastPct := -1

	if onProgress != nil {
		if totalBytes > 0 {
			onProgress(ProgressUpdate{
				Percent:   0,
				Processed: 0,
				Total:     totalBytes,
				Stage:     fmt.Sprintf("正在下载 %s (0 B / %s)", cleanName, formatByteLabel(totalBytes)),
			})
		} else {
			onProgress(ProgressUpdate{
				Percent:   -1,
				Processed: 0,
				Total:     0,
				Stage:     fmt.Sprintf("正在下载 %s...", cleanName),
			})
		}
	}

	for {
		n, rErr := resp.Body.Read(buf)
		if n > 0 {
			if downloaded+int64(n) > maxWebDownloadBytes {
				return nil, fmt.Errorf("下载体积超出 256MB 上限")
			}
			if _, wErr := outFile.Write(buf[:n]); wErr != nil {
				return nil, wErr
			}
			downloaded += int64(n)

			if onProgress != nil {
				now := time.Now()
				pct := -1
				if totalBytes > 0 {
					pct = int((downloaded * 100) / totalBytes)
					if pct > 99 {
						pct = 99
					}
				}
				due := lastEmitAt.IsZero() || now.Sub(lastEmitAt) >= 220*time.Millisecond || (pct >= 0 && pct-lastPct >= 5)
				if due {
					lastEmitAt = now
					lastPct = pct
					var stage string
					if totalBytes > 0 {
						stage = fmt.Sprintf("正在下载 %s (%s / %s · %d%%)", cleanName, formatByteLabel(downloaded), formatByteLabel(totalBytes), pct)
					} else {
						stage = fmt.Sprintf("正在下载 %s (已接收 %s)", cleanName, formatByteLabel(downloaded))
					}
					onProgress(ProgressUpdate{
						Percent:   pct,
						Processed: downloaded,
						Total:     totalBytes,
						Stage:     stage,
					})
				}
			}
		}
		if rErr == io.EOF {
			break
		}
		if rErr != nil {
			return nil, fmt.Errorf("下载传输中断: %w", rErr)
		}
	}

	if err := outFile.Close(); err != nil {
		return nil, err
	}
	outFile = nil

	if totalBytes <= 0 && t.quotaFn != nil {
		if qErr := t.quotaFn(ownerID, downloaded); qErr != nil {
			return nil, qErr
		}
	}

	cleanupOnErr = false

	relURL := "downloads/" + storedName
	dlURL := BuildArtifactURL(ownerID, relURL)
	if onProgress != nil {
		onProgress(ProgressUpdate{
			Percent:   100,
			Processed: downloaded,
			Total:     downloaded,
			Stage:     fmt.Sprintf("下载完成：%s (%s)", cleanName, formatByteLabel(downloaded)),
		})
	}

	textPreview := readSmallTextPreview(destPath, mimeType, cleanName)
	summary := fmt.Sprintf("已下载文件《%s》（%s）", cleanName, formatByteLabel(downloaded))
	if mimeType != "" {
		summary += fmt.Sprintf(" · %s", mimeType)
	}
	mdSnippet := fmt.Sprintf("[下载文件：%s (%s)](%s)", cleanName, formatByteLabel(downloaded), dlURL)
	if textPreview != "" {
		mdSnippet += "\n\n```text\n" + textPreview + "\n```"
	}

	data := map[string]any{
		"filename":     cleanName,
		"stored_name":  storedName,
		"file_path":    destPath,
		"download_url": dlURL,
		"source_url":   parsedURL.String(),
		"mime_type":    mimeType,
		"size_bytes":   downloaded,
	}
	if textPreview != "" {
		data["text_preview"] = textPreview
	}

	return &Result{
		OK:              true,
		Summary:         summary,
		MarkdownSnippet: mdSnippet,
		Artifacts: []Artifact{
			{
				Type:     "url",
				Title:    cleanName,
				URL:      dlURL,
				MimeType: mimeType,
			},
		},
		Data: data,
	}, nil
}

func ValidatePublicURLHost(ctx context.Context, host string) error {
	h := strings.TrimSpace(strings.Trim(host, "[]"))
	if h == "" {
		return fmt.Errorf("链接缺少有效主机名")
	}
	low := strings.ToLower(h)
	if low == "localhost" || strings.HasSuffix(low, ".local") || strings.HasSuffix(low, ".internal") {
		return fmt.Errorf("出于安全限制，禁止访问内网或本地地址: %s", h)
	}
	if ip := net.ParseIP(h); ip != nil {
		if IsBlockedIP(ip) {
			return fmt.Errorf("出于安全限制，禁止下载内网/保留 IP 资源: %s", ip.String())
		}
		return nil
	}
	addrs, err := net.DefaultResolver.LookupIPAddr(ctx, h)
	if err != nil {
		return fmt.Errorf("无法解析目标主机 %s: %w", h, err)
	}
	if len(addrs) == 0 {
		return fmt.Errorf("未解析到有效服务器地址: %s", h)
	}
	for _, a := range addrs {
		if IsBlockedIP(a.IP) {
			return fmt.Errorf("出于安全限制，目标域名 %s 解析到了内网或保留地址", h)
		}
	}
	return nil
}

func validatePublicURLHost(ctx context.Context, host string) error {
	return ValidatePublicURLHost(ctx, host)
}

func IsBlockedIP(ip net.IP) bool {
	if ip == nil {
		return true
	}
	if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsMulticast() || ip.IsUnspecified() {
		return true
	}
	if ip4 := ip.To4(); ip4 != nil {
		// Carrier-grade NAT 100.64.0.0/10
		if ip4[0] == 100 && ip4[1] >= 64 && ip4[1] <= 127 {
			return true
		}
	}
	return false
}

func isBlockedIP(ip net.IP) bool {
	return IsBlockedIP(ip)
}

// NewSafePublicHTTPClient creates an HTTP client that rejects loopback, private, link-local,
// and metadata network ranges both before resolving redirects and at TCP dial time.
func NewSafePublicHTTPClient(timeout time.Duration) *http.Client {
	dialer := &net.Dialer{Timeout: 8 * time.Second, KeepAlive: 30 * time.Second}
	tr := &http.Transport{
		Proxy: http.ProxyFromEnvironment,
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(addr)
			if err != nil {
				return nil, fmt.Errorf("无效地址: %w", err)
			}
			if err := ValidatePublicURLHost(ctx, host); err != nil {
				return nil, err
			}
			if ip := net.ParseIP(strings.Trim(host, "[]")); ip != nil {
				return dialer.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
			}
			ips, err := net.DefaultResolver.LookupIPAddr(ctx, host)
			if err != nil || len(ips) == 0 {
				return nil, fmt.Errorf("无法解析目标主机 %s: %w", host, err)
			}
			for _, a := range ips {
				if IsBlockedIP(a.IP) {
					return nil, fmt.Errorf("出于安全限制，目标域名 %s 解析到了内网或保留地址", host)
				}
			}
			var lastErr error
			for _, a := range ips {
				conn, err := dialer.DialContext(ctx, network, net.JoinHostPort(a.IP.String(), port))
				if err == nil {
					return conn, nil
				}
				lastErr = err
			}
			return nil, lastErr
		},
		TLSHandshakeTimeout: 8 * time.Second,
	}
	return &http.Client{
		Timeout:   timeout,
		Transport: tr,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 6 {
				return fmt.Errorf("重定向次数过多")
			}
			if req.URL.Scheme != "http" && req.URL.Scheme != "https" {
				return fmt.Errorf("禁止重定向到非 HTTP/HTTPS 协议")
			}
			return ValidatePublicURLHost(req.Context(), req.URL.Hostname())
		},
	}
}

var unsafeDlFileRe = regexp.MustCompile(`[<>:"/\\|?*\x00-\x1f]+`)

func resolveDownloadedFilename(explicitName, contentDisp, urlPath, mimeType string) string {
	candidate := strings.TrimSpace(explicitName)
	if candidate == "" && strings.TrimSpace(contentDisp) != "" {
		if _, params, err := mime.ParseMediaType(contentDisp); err == nil {
			if fn := strings.TrimSpace(params["filename"]); fn != "" {
				candidate = fn
			}
		}
	}
	if candidate == "" && strings.TrimSpace(urlPath) != "" {
		base := path.Base(urlPath)
		if unesc, err := url.PathUnescape(base); err == nil && unesc != "" {
			base = unesc
		}
		if base != "" && base != "." && base != "/" {
			candidate = base
		}
	}
	candidate = filepath.Base(strings.ReplaceAll(candidate, "\\", "/"))
	candidate = unsafeDlFileRe.ReplaceAllString(candidate, "_")
	candidate = strings.Trim(candidate, " .")
	if candidate == "" || candidate == "." || candidate == ".." {
		candidate = "downloaded_file"
	}
	if filepath.Ext(candidate) == "" && mimeType != "" {
		switch {
		case strings.Contains(mimeType, "pdf"):
			candidate += ".pdf"
		case strings.Contains(mimeType, "markdown"):
			candidate += ".md"
		case strings.Contains(mimeType, "html"):
			candidate += ".html"
		case strings.Contains(mimeType, "json"):
			candidate += ".json"
		case strings.Contains(mimeType, "csv"):
			candidate += ".csv"
		case strings.Contains(mimeType, "png"):
			candidate += ".png"
		case strings.Contains(mimeType, "jpeg"):
			candidate += ".jpg"
		case strings.Contains(mimeType, "webp"):
			candidate += ".webp"
		case strings.Contains(mimeType, "svg"):
			candidate += ".svg"
		case strings.Contains(mimeType, "zip"):
			candidate += ".zip"
		case strings.HasPrefix(mimeType, "text/"):
			candidate += ".txt"
		}
	}
	if len([]rune(candidate)) > 120 {
		ext := filepath.Ext(candidate)
		stem := string([]rune(strings.TrimSuffix(candidate, ext))[:100])
		candidate = stem + ext
	}
	return candidate
}

func formatByteLabel(b int64) string {
	if b < 1024 {
		return fmt.Sprintf("%d B", b)
	}
	if b < 1024*1024 {
		return fmt.Sprintf("%.1f KB", float64(b)/1024)
	}
	return fmt.Sprintf("%.2f MB", float64(b)/(1024*1024))
}

func readSmallTextPreview(filePath, mimeType, filename string) string {
	ext := strings.ToLower(filepath.Ext(filename))
	isTextLike := strings.HasPrefix(strings.ToLower(mimeType), "text/") ||
		strings.Contains(strings.ToLower(mimeType), "json") ||
		strings.Contains(strings.ToLower(mimeType), "xml") ||
		ext == ".md" || ext == ".markdown" || ext == ".txt" || ext == ".json" || ext == ".csv" || ext == ".tex" || ext == ".yaml" || ext == ".yml" || ext == ".py" || ext == ".go" || ext == ".html"
	if !isTextLike {
		return ""
	}
	f, err := os.Open(filePath)
	if err != nil {
		return ""
	}
	defer f.Close()
	buf, _ := io.ReadAll(io.LimitReader(f, 12*1024))
	if len(buf) == 0 || !utf8.Valid(buf) {
		return ""
	}
	s := strings.TrimSpace(string(buf))
	r := []rune(s)
	if len(r) > 3000 {
		return string(r[:3000]) + "\n...(内容较长，完整文件已保存至工作区)"
	}
	return s
}
