package tools

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestValidatePublicURLHostBlocksLocal(t *testing.T) {
	ctx := context.Background()
	for _, h := range []string{"localhost", "127.0.0.1", "169.254.169.254", "192.168.1.10", "10.0.0.1", "test.local"} {
		if err := ValidatePublicURLHost(ctx, h); err == nil {
			t.Fatalf("expected SSRF block for host %q", h)
		}
	}
}

func TestPrepareWebPreviewHTMLInjectsBaseAndBridge(t *testing.T) {
	src := `<!doctype html><html><head><title>Hello &amp; Logos</title><meta http-equiv="Content-Security-Policy" content="default-src 'self'"><base href="https://old.example.com/"></head><body><a href="/docs">Docs</a></body></html>`
	out := PrepareWebPreviewHTML(src, "https://example.com/start")
	if !strings.Contains(out, `<base href="https://example.com/start" target="_self">`) {
		t.Fatalf("expected base href injection, got: %s", out)
	}
	if strings.Contains(strings.ToLower(out), `http-equiv="content-security-policy"`) {
		t.Fatalf("expected CSP meta tag stripped, got: %s", out)
	}
	if !strings.Contains(out, `logos:web_preview:navigate`) {
		t.Fatalf("expected postMessage click bridge, got: %s", out)
	}
	if got := extractHTMLTitle(src, "fallback"); got != "Hello & Logos" {
		t.Fatalf("unexpected extracted title: %q", got)
	}
}

func TestFetchWebPreviewWithTestServer(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write([]byte(`<html><head><title>Mock Page</title></head><body><h1>Hi</h1></body></html>`))
	}))
	defer srv.Close()

	// SSRF guard must block loopback even for httptest when enforceSSRF=true
	if _, err := FetchWebPreview(context.Background(), srv.URL); err == nil {
		t.Fatalf("expected SSRF guard to block loopback httptest URL")
	}

	res, err := FetchWebPreviewWithClient(context.Background(), srv.URL, srv.Client(), false)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Title != "Mock Page" || !strings.Contains(res.HTML, `data-logos-preview-bridge="1"`) {
		t.Fatalf("unexpected FetchWebPreviewWithClient output: %+v", res)
	}
}
