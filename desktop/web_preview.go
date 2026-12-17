package main

import (
	"bytes"
	"context"
	"fmt"
	"html"
	"io"
	"mime"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"golang.org/x/net/html/charset"
)

const desktopWebPreviewMaxBytes int64 = 4 << 20

// DesktopWebPreviewResult is returned to the Wails frontend WebPreviewModal.
type DesktopWebPreviewResult struct {
	FinalURL        string `json:"final_url"`
	Title           string `json:"title"`
	ContentType     string `json:"content_type"`
	HTML            string `json:"html,omitempty"`
	IsDirectEmbed   bool   `json:"is_direct_embed,omitempty"`
	SuggestedDirect bool   `json:"suggested_direct,omitempty"`
}

var (
	deskReHeadOpen    = regexp.MustCompile(`(?is)<head(\s[^>]*)?>`)
	deskReHeadClose   = regexp.MustCompile(`(?is)</head>`)
	deskReBodyClose   = regexp.MustCompile(`(?is)</body>`)
	deskReBaseTag     = regexp.MustCompile(`(?is)<base\b[^>]*>`)
	deskReMetaCSP     = regexp.MustCompile(`(?is)<meta[^>]+http-equiv\s*=\s*["']?(content-security-policy|x-frame-options)[^>]*>`)
	deskReMetaRefresh = regexp.MustCompile(`(?is)<meta[^>]+http-equiv\s*=\s*["']?refresh[^>]*>`)
	deskReTitleTag    = regexp.MustCompile(`(?is)<title\b[^>]*>(.*?)</title>`)
	deskReTagClean    = regexp.MustCompile(`(?is)<[^>]+>`)
)

func desktopIsBlockedIP(ip net.IP) bool {
	if ip == nil {
		return true
	}
	if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsMulticast() || ip.IsUnspecified() {
		return true
	}
	if ip4 := ip.To4(); ip4 != nil && ip4[0] == 100 && ip4[1] >= 64 && ip4[1] <= 127 {
		return true
	}
	return false
}

func desktopValidatePublicHost(ctx context.Context, host string) error {
	h := strings.TrimSpace(strings.Trim(host, "[]"))
	if h == "" {
		return fmt.Errorf("missing host")
	}
	low := strings.ToLower(h)
	if low == "localhost" || strings.HasSuffix(low, ".local") || strings.HasSuffix(low, ".internal") {
		return fmt.Errorf("blocked local host: %s", h)
	}
	if ip := net.ParseIP(h); ip != nil {
		if desktopIsBlockedIP(ip) {
			return fmt.Errorf("blocked private IP: %s", ip.String())
		}
		return nil
	}
	addrs, err := net.DefaultResolver.LookupIPAddr(ctx, h)
	if err != nil || len(addrs) == 0 {
		return fmt.Errorf("failed to resolve host: %s", h)
	}
	for _, a := range addrs {
		if desktopIsBlockedIP(a.IP) {
			return fmt.Errorf("blocked resolved IP for %s", h)
		}
	}
	return nil
}

// FetchWebPreview fetches an external HTTP(S) page natively from the desktop Go backend so
// in-app preview works cleanly in both Standard and Offline Portable desktop builds.
func (a *App) FetchWebPreview(rawURL string) (*DesktopWebPreviewResult, error) {
	trimmed := strings.TrimSpace(rawURL)
	if trimmed == "" {
		return nil, fmt.Errorf("empty URL")
	}
	parsed, err := url.Parse(trimmed)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return nil, fmt.Errorf("unsupported URL scheme")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := desktopValidatePublicHost(ctx, parsed.Hostname()); err != nil {
		return nil, err
	}

	dialer := &net.Dialer{Timeout: 8 * time.Second, KeepAlive: 30 * time.Second}
	tr := &http.Transport{
		Proxy: http.ProxyFromEnvironment,
		DialContext: func(dCtx context.Context, network, addr string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(addr)
			if err != nil {
				return nil, err
			}
			if err := desktopValidatePublicHost(dCtx, host); err != nil {
				return nil, err
			}
			if ip := net.ParseIP(strings.Trim(host, "[]")); ip != nil {
				return dialer.DialContext(dCtx, network, net.JoinHostPort(ip.String(), port))
			}
			ips, err := net.DefaultResolver.LookupIPAddr(dCtx, host)
			if err != nil || len(ips) == 0 {
				return nil, fmt.Errorf("lookup failed for %s", host)
			}
			for _, ipAddr := range ips {
				if desktopIsBlockedIP(ipAddr.IP) {
					return nil, fmt.Errorf("blocked IP: %s", ipAddr.IP.String())
				}
			}
			var lastErr error
			for _, ipAddr := range ips {
				c, err := dialer.DialContext(dCtx, network, net.JoinHostPort(ipAddr.IP.String(), port))
				if err == nil {
					return c, nil
				}
				lastErr = err
			}
			return nil, lastErr
		},
		TLSHandshakeTimeout: 8 * time.Second,
	}
	client := &http.Client{
		Timeout:   15 * time.Second,
		Transport: tr,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 6 {
				return fmt.Errorf("too many redirects")
			}
			if req.URL.Scheme != "http" && req.URL.Scheme != "https" {
				return fmt.Errorf("invalid redirect scheme")
			}
			return desktopValidatePublicHost(req.Context(), req.URL.Hostname())
		},
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, parsed.String(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 LogosDesktop/1.9.1")
	req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5")
	req.Header.Set("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8")

	resp, err := client.Do(req)
	if err != nil {
		return nil, err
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
	if lowMT == "application/pdf" || strings.HasPrefix(lowMT, "image/") || strings.HasPrefix(lowMT, "audio/") || strings.HasPrefix(lowMT, "video/") {
		return &DesktopWebPreviewResult{
			FinalURL:      finalURL,
			Title:         finalURL,
			ContentType:   mediaType,
			IsDirectEmbed: true,
		}, nil
	}

	rawBytes, err := io.ReadAll(io.LimitReader(resp.Body, desktopWebPreviewMaxBytes))
	if err != nil {
		return nil, err
	}

	if !strings.Contains(lowMT, "html") {
		textBody := string(rawBytes)
		if r, err := charset.NewReader(bytes.NewReader(rawBytes), ctHeader); err == nil {
			if decoded, err := io.ReadAll(io.LimitReader(r, desktopWebPreviewMaxBytes)); err == nil {
				textBody = string(decoded)
			}
		}
		wrappedHTML := "<!doctype html><html><head><meta charset=\"utf-8\"><style>body{margin:0;padding:16px;font-family:ui-monospace,Consolas,monospace;font-size:13px;line-height:1.6;background:#fff;color:#111827;white-space:pre-wrap;word-break:break-word;}</style></head><body><pre style=\"margin:0;white-space:pre-wrap;\">" +
			html.EscapeString(textBody) +
			"</pre></body></html>"
		return &DesktopWebPreviewResult{
			FinalURL:    finalURL,
			Title:       finalURL,
			ContentType: mediaType,
			HTML:        wrappedHTML,
		}, nil
	}

	utf8Bytes := rawBytes
	if r, err := charset.NewReader(bytes.NewReader(rawBytes), ctHeader); err == nil {
		if decoded, err := io.ReadAll(io.LimitReader(r, desktopWebPreviewMaxBytes)); err == nil {
			utf8Bytes = decoded
		}
	}
	rawHTML := string(utf8Bytes)
	title := finalURL
	if m := deskReTitleTag.FindStringSubmatch(rawHTML); len(m) >= 2 {
		cleaned := strings.TrimSpace(html.UnescapeString(deskReTagClean.ReplaceAllString(m[1], "")))
		cleaned = strings.Join(strings.Fields(cleaned), " ")
		if cleaned != "" {
			title = cleaned
		}
	}

	out := deskReMetaCSP.ReplaceAllString(rawHTML, "")
	out = deskReMetaRefresh.ReplaceAllString(out, "")
	out = deskReBaseTag.ReplaceAllString(out, "")

	escapedURL := html.EscapeString(finalURL)
	headInject := `<meta charset="utf-8"><base href="` + escapedURL + `" target="_self">`
	if loc := deskReHeadOpen.FindStringIndex(out); loc != nil {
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

	if loc := deskReHeadClose.FindStringIndex(out); loc != nil {
		out = out[:loc[0]] + bridgeScript + out[loc[0]:]
	} else if loc := deskReBodyClose.FindStringIndex(out); loc != nil {
		out = out[:loc[0]] + bridgeScript + out[loc[0]:]
	} else {
		out += bridgeScript
	}

	return &DesktopWebPreviewResult{
		FinalURL:        finalURL,
		Title:           title,
		ContentType:     mediaType,
		HTML:            out,
		SuggestedDirect: resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusServiceUnavailable,
	}, nil
}
