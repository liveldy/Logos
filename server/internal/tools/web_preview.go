package tools

import (
	"bytes"
	"context"
	"fmt"
	"html"
	"io"
	"mime"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"golang.org/x/net/html/charset"
)

const maxWebPreviewBytes int64 = 4 << 20 // 4 MiB safety cap

// WebPreviewResult describes a fetched web page prepared for safe in-app sandboxed framing.
type WebPreviewResult struct {
	FinalURL        string `json:"final_url"`
	Title           string `json:"title"`
	ContentType     string `json:"content_type"`
	HTML            string `json:"html,omitempty"`
	IsDirectEmbed   bool   `json:"is_direct_embed,omitempty"`
	SuggestedDirect bool   `json:"suggested_direct,omitempty"`
}

var (
	reHeadOpen     = regexp.MustCompile(`(?is)<head(\s[^>]*)?>`)
	reHeadClose    = regexp.MustCompile(`(?is)</head>`)
	reBodyClose    = regexp.MustCompile(`(?is)</body>`)
	reBaseTag      = regexp.MustCompile(`(?is)<base\b[^>]*>`)
	reMetaCSP      = regexp.MustCompile(`(?is)<meta[^>]+http-equiv\s*=\s*["']?(content-security-policy|x-frame-options)[^>]*>`)
	reMetaRefresh  = regexp.MustCompile(`(?is)<meta[^>]+http-equiv\s*=\s*["']?refresh[^>]*>`)
	reTitleTag     = regexp.MustCompile(`(?is)<title\b[^>]*>(.*?)</title>`)
	reHTMLTagClean = regexp.MustCompile(`(?is)<[^>]+>`)
)

// FetchWebPreview fetches an external HTTP(S) page using SSRF-hardened DNS+dial validation
// and rewrites it for sandboxed in-app preview inside Logos.
func FetchWebPreview(ctx context.Context, rawURL string) (*WebPreviewResult, error) {
	return FetchWebPreviewWithClient(ctx, rawURL, NewSafePublicHTTPClient(15*time.Second), true)
}

// FetchWebPreviewWithClient fetches an external URL with a caller-supplied HTTP client.
func FetchWebPreviewWithClient(ctx context.Context, rawURL string, client *http.Client, enforceSSRF bool) (*WebPreviewResult, error) {
	trimmed := strings.TrimSpace(rawURL)
	if trimmed == "" {
		return nil, fmt.Errorf("网页地址不能为空")
	}
	parsed, err := url.Parse(trimmed)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return nil, fmt.Errorf("仅支持 http:// 或 https:// 网页地址")
	}
	if enforceSSRF {
		if err := ValidatePublicURLHost(ctx, parsed.Hostname()); err != nil {
			return nil, err
		}
	}

	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, parsed.String(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 LogosPreview/1.9.1")
	req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5")
	req.Header.Set("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8")

	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("加载网页失败: %w", err)
	}
	defer resp.Body.Close()

	finalURL := parsed.String()
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}

	ctHeader := strings.TrimSpace(resp.Header.Get("Content-Type"))
	mediaType, _, _ := mime.ParseMediaType(ctHeader)
	if mediaType == "" {
		mediaType = "text/html"
	}
	lowMT := strings.ToLower(mediaType)

	// PDF / Image / Audio / Video: embed directly without slurping huge binary as HTML
	if lowMT == "application/pdf" || strings.HasPrefix(lowMT, "image/") || strings.HasPrefix(lowMT, "audio/") || strings.HasPrefix(lowMT, "video/") {
		return &WebPreviewResult{
			FinalURL:      finalURL,
			Title:         finalURL,
			ContentType:   mediaType,
			IsDirectEmbed: true,
		}, nil
	}

	rawBytes, err := io.ReadAll(io.LimitReader(resp.Body, maxWebPreviewBytes))
	if err != nil {
		return nil, fmt.Errorf("读取网页响应失败: %w", err)
	}

	// Non-HTML textual responses (JSON, Markdown, plain text, XML)
	if !strings.Contains(lowMT, "html") {
		textBody := string(rawBytes)
		if r, err := charset.NewReader(bytes.NewReader(rawBytes), ctHeader); err == nil {
			if decoded, err := io.ReadAll(io.LimitReader(r, maxWebPreviewBytes)); err == nil {
				textBody = string(decoded)
			}
		}
		wrappedHTML := "<!doctype html><html><head><meta charset=\"utf-8\"><style>body{margin:0;padding:16px;font-family:ui-monospace,Consolas,monospace;font-size:13px;line-height:1.6;background:#fff;color:#111827;white-space:pre-wrap;word-break:break-word;}</style></head><body><pre style=\"margin:0;white-space:pre-wrap;\">" +
			html.EscapeString(textBody) +
			"</pre></body></html>"
		return &WebPreviewResult{
			FinalURL:    finalURL,
			Title:       finalURL,
			ContentType: mediaType,
			HTML:        wrappedHTML,
		}, nil
	}

	utf8Bytes := rawBytes
	if r, err := charset.NewReader(bytes.NewReader(rawBytes), ctHeader); err == nil {
		if decoded, err := io.ReadAll(io.LimitReader(r, maxWebPreviewBytes)); err == nil {
			utf8Bytes = decoded
		}
	}

	rawHTML := string(utf8Bytes)
	title := extractHTMLTitle(rawHTML, finalURL)
	prepared := PrepareWebPreviewHTML(rawHTML, finalURL)

	if resp.StatusCode >= 400 && strings.TrimSpace(rawHTML) == "" {
		return nil, fmt.Errorf("目标站点返回 HTTP %d", resp.StatusCode)
	}

	return &WebPreviewResult{
		FinalURL:        finalURL,
		Title:           title,
		ContentType:     mediaType,
		HTML:            prepared,
		SuggestedDirect: resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusServiceUnavailable,
	}, nil
}

func extractHTMLTitle(rawHTML, fallback string) string {
	m := reTitleTag.FindStringSubmatch(rawHTML)
	if len(m) >= 2 {
		cleaned := strings.TrimSpace(html.UnescapeString(reHTMLTagClean.ReplaceAllString(m[1], "")))
		cleaned = strings.Join(strings.Fields(cleaned), " ")
		if cleaned != "" {
			return cleaned
		}
	}
	return fallback
}

// PrepareWebPreviewHTML sanitizes frame-blocking meta directives, injects a base href so
// relative assets resolve properly, and attaches a lightweight postMessage click bridge
// so links stay inside Logos WebPreviewModal.
func PrepareWebPreviewHTML(rawHTML, finalURL string) string {
	out := reMetaCSP.ReplaceAllString(rawHTML, "")
	out = reMetaRefresh.ReplaceAllString(out, "")
	out = reBaseTag.ReplaceAllString(out, "")

	escapedURL := html.EscapeString(finalURL)
	headInject := `<meta charset="utf-8"><base href="` + escapedURL + `" target="_self">`
	if loc := reHeadOpen.FindStringIndex(out); loc != nil {
		out = out[:loc[1]] + headInject + out[loc[1]:]
	} else {
		out = "<!doctype html><html><head>" + headInject + "</head><body>" + out + "</body></html>"
	}

	const bridgeScript = `<script data-logos-preview-bridge="1">
(function(){
  function resolveHref(u){try{return new URL(u,document.baseURI).href;}catch(_){return '';}}
  document.addEventListener('click',function(e){
    var el=e.target&&e.target.closest?e.target.closest('a[href]'):null;
    if(!el)return;
    if(el.hasAttribute('download'))return;
    var raw=(el.getAttribute('href')||'').trim();
    if(!raw||raw.charAt(0)==='#'||/^(javascript|mailto|tel|data|blob):/i.test(raw))return;
    var full=resolveHref(raw);
    if(!full||!/^https?:/i.test(full))return;
    e.preventDefault();
    e.stopPropagation();
    try{window.parent.postMessage({type:'logos:web_preview:navigate',url:full,title:(el.textContent||'').trim().slice(0,120)},'*');}catch(_){}
  },true);
  try{
    var _open=window.open;
    window.open=function(u){
      var full=u?resolveHref(String(u)):'';
      if(full&&/^https?:/i.test(full)){
        try{window.parent.postMessage({type:'logos:web_preview:navigate',url:full,title:''},'*');}catch(_){}
        return null;
      }
      return _open?_open.apply(this,arguments):null;
    };
  }catch(_){}
  window.addEventListener('DOMContentLoaded',function(){
    try{window.parent.postMessage({type:'logos:web_preview:meta',url:document.baseURI,title:document.title||''},'*');}catch(_){}
  });
})();
</script>`

	if loc := reHeadClose.FindStringIndex(out); loc != nil {
		return out[:loc[0]] + bridgeScript + out[loc[0]:]
	}
	if loc := reBodyClose.FindStringIndex(out); loc != nil {
		return out[:loc[0]] + bridgeScript + out[loc[0]:]
	}
	return out + bridgeScript
}
