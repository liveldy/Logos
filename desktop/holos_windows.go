//go:build windows

package main

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"os/exec"
	"strings"
	"syscall"
	"time"

	"golang.org/x/sys/windows/registry"
)

func isHolosProtocolInstalled() bool {
	for _, root := range []registry.Key{registry.CURRENT_USER, registry.CLASSES_ROOT} {
		sub := `Software\Classes\holos`
		if root == registry.CLASSES_ROOT {
			sub = `holos`
		}
		k, err := registry.OpenKey(root, sub, registry.QUERY_VALUE)
		if err == nil {
			_ = k.Close()
			return true
		}
	}
	return false
}

func openWindowsURI(target string) error {
	cmd := exec.Command("rundll32", "url.dll,FileProtocolHandler", target)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return cmd.Start()
}

// HolosDesktopLogin launches Holos SSO (via holos:// custom protocol if installed, or system browser fallback)
// using an ephemeral RFC 8252 loopback HTTP callback on 127.0.0.1 and returns code, state, and redirect_uri.
func (a *App) HolosDesktopLogin(holosBaseURL, clientID, codeChallenge, state string) (map[string]string, error) {
	base := strings.TrimRight(strings.TrimSpace(holosBaseURL), "/")
	if base == "" {
		base = "https://holos.lmliheng.work"
	}
	clientID = strings.TrimSpace(clientID)
	if clientID == "" {
		return nil, fmt.Errorf("missing Holos client_id")
	}

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, fmt.Errorf("无法创建本地授权回调端口: %w", err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	redirectURI := fmt.Sprintf("http://127.0.0.1:%d/callback", port)

	type cbResult struct {
		data map[string]string
		err  error
	}
	resCh := make(chan cbResult, 1)

	mux := http.NewServeMux()
	mux.HandleFunc("/callback", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		if eMsg := q.Get("error"); eMsg != "" {
			desc := q.Get("error_description")
			if desc == "" {
				desc = eMsg
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = fmt.Fprintf(w, `<!doctype html><html><meta charset="utf-8"><body style="font-family:sans-serif;background:#070c14;color:#f1f5f9;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><h2>授权未完成</h2><p>%s</p><p style="color:#94a3b8">可关闭此页面并返回 Logos</p></div></body></html>`, desc)
			select {
			case resCh <- cbResult{err: fmt.Errorf("%s", desc)}:
			default:
			}
			return
		}

		cbCode := q.Get("code")
		cbState := q.Get("state")
		if cbCode == "" || (state != "" && cbState != state) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write([]byte(`<!doctype html><html><meta charset="utf-8"><body style="font-family:sans-serif;background:#070c14;color:#f1f5f9;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><h2>状态校验失败</h2><p style="color:#94a3b8">请返回 Logos 重试登录</p></div></body></html>`))
			select {
			case resCh <- cbResult{err: fmt.Errorf("Holos 回调状态校验失败")}:
			default:
			}
			return
		}

		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write([]byte(`<!doctype html><html><meta charset="utf-8"><body style="font-family:sans-serif;background:#070c14;color:#f1f5f9;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><h2 style="color:#38bdf8">Holos 登录授权成功</h2><p style="color:#94a3b8">正在同步账户并返回 Logos 桌面端，可关闭此标签页...</p></div><script>setTimeout(function(){try{window.close();}catch(e){}},450);</script></body></html>`))
		select {
		case resCh <- cbResult{data: map[string]string{
			"code":         cbCode,
			"state":        cbState,
			"redirect_uri": redirectURI,
		}}:
		default:
		}
	})

	srv := &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}
	go func() {
		_ = srv.Serve(ln)
	}()
	defer func() {
		shutCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutCtx)
	}()

	qs := url.Values{
		"client_id":             {clientID},
		"redirect_uri":          {redirectURI},
		"response_type":         {"code"},
		"scope":                 {"openid profile email"},
		"state":                 {state},
		"code_challenge":        {codeChallenge},
		"code_challenge_method": {"S256"},
		"client_type":           {"desktop"},
	}

	targetURI := base + "/oauth2/authorize?" + qs.Encode()
	if isHolosProtocolInstalled() {
		targetURI = "holos://authorize?" + qs.Encode()
	}
	if err := openWindowsURI(targetURI); err != nil {
		return nil, fmt.Errorf("拉起 Holos 授权页失败: %w", err)
	}

	timer := time.NewTimer(3 * time.Minute)
	defer timer.Stop()

	select {
	case out := <-resCh:
		return out.data, out.err
	case <-timer.C:
		return nil, fmt.Errorf("Holos 授权登录超时（3 分钟内未确认）")
	}
}
