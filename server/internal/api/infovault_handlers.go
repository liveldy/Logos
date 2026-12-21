package api

import (
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"logos-server/internal/infovault"
)

func (s *Server) ensureInfoVaultSvc() *infovault.Service {
	if s.infoVaultSvc == nil && s.authSvc != nil && s.authSvc.Store() != nil {
		s.infoVaultSvc = infovault.NewService(s.authSvc.Store())
		if s.assistant != nil {
			s.assistant.SetInfoVaultService(s.infoVaultSvc)
		}
	}
	return s.infoVaultSvc
}

func (s *Server) handleGetInfoVault(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	view, err := svc.Get(ownerID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleSaveInfoVault(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	var body struct {
		Data infovault.Data `json:"data"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<20)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的信息匣数据")
		return
	}
	view, err := svc.Save(ownerID, body.Data)
	if err != nil {
		if errors.Is(err, infovault.ErrLocked) {
			writeJSON(w, http.StatusLocked, map[string]any{"ok": false, "locked": true, "error": err.Error()})
			return
		}
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleUnlockInfoVault(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	var body struct {
		Password string `json:"password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效请求")
		return
	}
	view, err := svc.Unlock(ownerID, body.Password)
	if err != nil {
		if errors.Is(err, infovault.ErrWrongPassword) {
			writeErr(w, http.StatusForbidden, err.Error())
			return
		}
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleSetInfoVaultPassword(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	var body struct {
		OldPassword string `json:"old_password"`
		NewPassword string `json:"new_password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效请求")
		return
	}
	view, err := svc.SetPassword(ownerID, body.OldPassword, body.NewPassword)
	if err != nil {
		if errors.Is(err, infovault.ErrWrongPassword) {
			writeErr(w, http.StatusForbidden, err.Error())
			return
		}
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleRemoveInfoVaultPassword(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	var body struct {
		Password string `json:"password"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body)
	view, err := svc.RemovePassword(ownerID, body.Password)
	if err != nil {
		if errors.Is(err, infovault.ErrWrongPassword) {
			writeErr(w, http.StatusForbidden, err.Error())
			return
		}
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleLockInfoVault(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	_ = svc.LockNow(ownerID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func isBlockedPrivateHost(host string) bool {
	h := strings.TrimSpace(host)
	if h == "" || strings.EqualFold(h, "localhost") {
		return true
	}
	if ip := net.ParseIP(h); ip != nil {
		return ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified()
	}
	ips, err := net.LookupIP(h)
	if err != nil {
		return false
	}
	for _, ip := range ips {
		if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() {
			return true
		}
	}
	return false
}

// handleInfoVaultLiveAPI fetches user-configured external balance/status APIs server-side to avoid CORS.
// Blocks loopback/private/link-local addresses to prevent SSRF. Tokens are never logged or stored here.
func (s *Server) handleInfoVaultLiveAPI(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Endpoint  string `json:"endpoint"`
		Method    string `json:"method"`
		AuthToken string `json:"auth_token"`
		JSONPath  string `json:"json_path"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的接口查询请求")
		return
	}
	rawURL := strings.TrimSpace(body.Endpoint)
	parsed, err := url.Parse(rawURL)
	if err != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") || parsed.Hostname() == "" {
		writeErr(w, http.StatusBadRequest, "请输入合法的 http(s) 接口地址")
		return
	}
	if isBlockedPrivateHost(parsed.Hostname()) {
		writeErr(w, http.StatusForbidden, "出于安全策略，禁止请求内网或本地回环地址")
		return
	}
	method := strings.ToUpper(strings.TrimSpace(body.Method))
	if method != http.MethodPost {
		method = http.MethodGet
	}
	req, err := http.NewRequestWithContext(r.Context(), method, rawURL, nil)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	req.Header.Set("Accept", "application/json")
	if tok := strings.TrimSpace(body.AuthToken); tok != "" {
		if strings.Contains(tok, " ") {
			req.Header.Set("Authorization", tok)
		} else {
			req.Header.Set("Authorization", "Bearer "+tok)
		}
	}
	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "请求外部接口失败："+err.Error())
		return
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 512<<10))
	var parsedJSON any
	if json.Unmarshal(raw, &parsedJSON) != nil {
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":     resp.StatusCode >= 200 && resp.StatusCode < 300,
			"status": resp.StatusCode,
			"value":  strings.TrimSpace(string(raw)),
		})
		return
	}
	val := extractSimpleJSONPath(parsedJSON, body.JSONPath)
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     resp.StatusCode >= 200 && resp.StatusCode < 300,
		"status": resp.StatusCode,
		"value":  val,
		"data":   parsedJSON,
	})
}

func extractSimpleJSONPath(obj any, path string) string {
	clean := strings.TrimSpace(path)
	if clean == "" {
		b, _ := json.Marshal(obj)
		return string(b)
	}
	cur := obj
	for _, seg := range strings.Split(clean, ".") {
		seg = strings.TrimSpace(seg)
		if seg == "" {
			continue
		}
		switch node := cur.(type) {
		case map[string]any:
			v, ok := node[seg]
			if !ok {
				return ""
			}
			cur = v
		case []any:
			idx := 0
			hasDigit := len(seg) > 0
			for _, ch := range seg {
				if ch < '0' || ch > '9' {
					hasDigit = false
					break
				}
				idx = idx*10 + int(ch-'0')
			}
			if !hasDigit || idx < 0 || idx >= len(node) {
				return ""
			}
			cur = node[idx]
		default:
			return ""
		}
	}
	if cur == nil {
		return ""
	}
	if s, ok := cur.(string); ok {
		return s
	}
	b, _ := json.Marshal(cur)
	return string(b)
}
