package auth

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type HolosPublicConfig struct {
	Enabled      bool   `json:"enabled"`
	HolosBaseURL string `json:"holos_base_url"`
	ClientID     string `json:"client_id"`
	Scopes       string `json:"scopes"`
}

type HolosExchangeInput struct {
	Code         string `json:"code"`
	RedirectURI  string `json:"redirect_uri"`
	CodeVerifier string `json:"code_verifier"`
	ClientType   string `json:"client_type"`
}

type HolosUserProfile struct {
	Sub               string `json:"sub"`
	Username          string `json:"username"`
	PreferredUsername string `json:"preferred_username"`
	DisplayName       string `json:"display_name"`
	Name              string `json:"name"`
	AvatarURL         string `json:"avatar_url"`
	Picture           string `json:"picture"`
	Email             string `json:"email"`
	Role              string `json:"role"`
	IsAdmin           bool   `json:"is_admin"`
	IsTopAdmin        bool   `json:"is_top_admin"`
}

func isHolosAdminRole(role string) bool {
	switch strings.ToLower(strings.TrimSpace(role)) {
	case "admin", "top_admin", "super_admin", "owner", "root":
		return true
	default:
		return false
	}
}

func holosBoolToInt(v bool) int {
	if v {
		return 1
	}
	return 0
}

// AdminFlags normalizes role strings and boolean admin flags reported by Holos.
func (p HolosUserProfile) AdminFlags() (role string, isAdmin bool, isTopAdmin bool) {
	role = strings.ToLower(strings.TrimSpace(p.Role))
	isTopAdmin = p.IsTopAdmin || role == "top_admin" || role == "super_admin"
	isAdmin = p.IsAdmin || isTopAdmin || isHolosAdminRole(role)
	if role == "" {
		if isTopAdmin {
			role = "top_admin"
		} else if isAdmin {
			role = "admin"
		} else {
			role = "user"
		}
	}
	return role, isAdmin, isTopAdmin
}

func fetchHolosUserProfile(ctx context.Context, client *http.Client, base, accessToken string) (*HolosUserProfile, int, error) {
	if client == nil {
		client = holosHTTPClient()
	}
	uiReq, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(base, "/")+"/oauth2/userinfo", nil)
	if err != nil {
		return nil, 0, err
	}
	uiReq.Header.Set("Authorization", "Bearer "+accessToken)
	uiResp, err := client.Do(uiReq)
	if err != nil {
		return nil, 0, fmt.Errorf("获取 Holos 用户档案失败: %w", err)
	}
	uiRaw, _ := io.ReadAll(io.LimitReader(uiResp.Body, 1<<20))
	_ = uiResp.Body.Close()

	if uiResp.StatusCode >= 400 {
		return nil, uiResp.StatusCode, fmt.Errorf("Holos 用户档案校验失败 (HTTP %d)", uiResp.StatusCode)
	}

	var profile HolosUserProfile
	if err := json.Unmarshal(uiRaw, &profile); err != nil {
		return nil, uiResp.StatusCode, fmt.Errorf("解析 Holos 用户档案失败: %w", err)
	}
	return &profile, uiResp.StatusCode, nil
}

type holosTokenPayload struct {
	AccessToken      string `json:"access_token"`
	TokenType        string `json:"token_type"`
	ExpiresIn        int    `json:"expires_in"`
	RefreshToken     string `json:"refresh_token"`
	IDToken          string `json:"id_token"`
	Scope            string `json:"scope"`
	Error            string `json:"error"`
	ErrorDescription string `json:"error_description"`
}

var sharedHolosHTTPClient = &http.Client{Timeout: 12 * time.Second}

func holosHTTPClient() *http.Client {
	return sharedHolosHTTPClient
}

// HolosConfig returns non-secret Holos SSO parameters required by Web, Desktop, and Android clients.
func (s *Service) HolosConfig() HolosPublicConfig {
	snap := s.cfg.Snapshot()
	base := strings.TrimRight(strings.TrimSpace(snap.HolosBaseURL), "/")
	if base == "" {
		base = "https://holos.lmliheng.work"
	}
	cid := strings.TrimSpace(snap.HolosClientID)
	return HolosPublicConfig{
		Enabled:      base != "" && cid != "",
		HolosBaseURL: base,
		ClientID:     cid,
		Scopes:       "openid profile email",
	}
}

// ExchangeHolosCode exchanges an OAuth2 authorization code from Holos, fetches /oauth2/userinfo,
// upserts the local Logos user record preserving any migrated cloud workspace, and returns a session token.
func (s *Service) ExchangeHolosCode(ctx context.Context, in HolosExchangeInput) (*User, string, bool, error) {
	snap := s.cfg.Snapshot()
	base := strings.TrimRight(strings.TrimSpace(snap.HolosBaseURL), "/")
	cid := strings.TrimSpace(snap.HolosClientID)
	csec := strings.TrimSpace(snap.HolosClientSecret)
	if base == "" || cid == "" {
		return nil, "", false, fmt.Errorf("服务端尚未配置 Holos 统一登录应用凭证 (HOLOS_CLIENT_ID)")
	}
	code := strings.TrimSpace(in.Code)
	redirectURI := strings.TrimSpace(in.RedirectURI)
	if code == "" || redirectURI == "" {
		return nil, "", false, fmt.Errorf("缺少授权码 code 或 redirect_uri")
	}

	form := url.Values{
		"grant_type":   {"authorization_code"},
		"client_id":    {cid},
		"code":         {code},
		"redirect_uri": {redirectURI},
	}
	if csec != "" {
		form.Set("client_secret", csec)
	}
	if v := strings.TrimSpace(in.CodeVerifier); v != "" {
		form.Set("code_verifier", v)
	}

	tokReq, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/oauth2/token", strings.NewReader(form.Encode()))
	if err != nil {
		return nil, "", false, err
	}
	tokReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	client := holosHTTPClient()
	tokResp, err := client.Do(tokReq)
	if err != nil {
		return nil, "", false, fmt.Errorf("请求 Holos 令牌端点失败: %w", err)
	}
	tokRaw, _ := io.ReadAll(io.LimitReader(tokResp.Body, 1<<20))
	_ = tokResp.Body.Close()

	var tok holosTokenPayload
	_ = json.Unmarshal(tokRaw, &tok)
	if tokResp.StatusCode >= 400 || tok.AccessToken == "" {
		msg := tok.ErrorDescription
		if msg == "" {
			msg = tok.Error
		}
		if msg == "" {
			msg = fmt.Sprintf("Holos 令牌换取失败 (HTTP %d)", tokResp.StatusCode)
		}
		return nil, "", false, fmt.Errorf("%s", msg)
	}

	profilePtr, _, err := fetchHolosUserProfile(ctx, client, base, tok.AccessToken)
	if err != nil {
		return nil, "", false, err
	}
	profile := *profilePtr
	if strings.TrimSpace(profile.Sub) == "" {
		return nil, "", false, fmt.Errorf("Holos 用户档案缺少唯一标识 sub")
	}

	expAt := ""
	if tok.ExpiresIn > 0 {
		expAt = time.Now().UTC().Add(time.Duration(tok.ExpiresIn) * time.Second).Format(time.RFC3339)
	}
	u, isNew, err := s.UpsertHolosUser(profile, tok.AccessToken, tok.RefreshToken, expAt)
	if err != nil {
		return nil, "", false, err
	}
	_ = s.RecordLoginDay(u.ID)
	if fresh, fErr := s.GetUser(u.ID); fErr == nil && fresh != nil {
		u = fresh
	}
	return u, s.IssueToken(u.ID), isNew, nil
}

// UpsertHolosUser links or creates a Logos account mapped to the given Holos OIDC user profile.
func (s *Service) UpsertHolosUser(profile HolosUserProfile, accessTok, refreshTok, expiresAt string) (*User, bool, error) {
	sub := strings.TrimSpace(profile.Sub)
	if sub == "" {
		return nil, false, fmt.Errorf("holos sub 不能为空")
	}
	username := strings.TrimSpace(profile.Username)
	if username == "" {
		username = strings.TrimSpace(profile.PreferredUsername)
	}
	displayName := strings.TrimSpace(profile.DisplayName)
	if displayName == "" {
		displayName = strings.TrimSpace(profile.Name)
	}
	if displayName == "" {
		displayName = username
	}
	avatarURL := strings.TrimSpace(profile.AvatarURL)
	if avatarURL == "" {
		avatarURL = strings.TrimSpace(profile.Picture)
	}
	email := strings.ToLower(strings.TrimSpace(profile.Email))
	if username == "" && email != "" {
		username = strings.Split(email, "@")[0]
	}

	var existingID string
	err := s.store.DB.QueryRow(`SELECT id FROM users WHERE holos_sub = ? OR id = ? LIMIT 1`, sub, sub).Scan(&existingID)
	if err == sql.ErrNoRows && email != "" {
		_ = s.store.DB.QueryRow(`SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`, email).Scan(&existingID)
	} else if err != nil && err != sql.ErrNoRows {
		return nil, false, err
	}

	now := time.Now().UTC().Format(time.RFC3339)
	safeUsername := s.pickUniqueUsername(username, existingID, sub)

	var emailArg any
	if email != "" {
		emailArg = email
	}
	var userArg any
	if safeUsername != "" {
		userArg = safeUsername
	}

	holosRole, isAdmin, isTopAdmin := profile.AdminFlags()

	isNew := false
	targetID := existingID
	if targetID == "" {
		targetID = sub
		isNew = true
		_, err = s.store.DB.Exec(`
			INSERT INTO users (
				id, holos_sub, username, display_name, avatar_url, email,
				password_hash, quota_bytes, holos_role, holos_is_admin, holos_is_top_admin,
				holos_access_token, holos_refresh_token, holos_expires_at,
				created_at, updated_at
			) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, targetID, sub, userArg, displayName, avatarURL, emailArg, DefaultQuotaBytes, holosRole, holosBoolToInt(isAdmin), holosBoolToInt(isTopAdmin), accessTok, refreshTok, expiresAt, now, now)
	} else {
		_, err = s.store.DB.Exec(`
			UPDATE users
			SET holos_sub = ?,
			    username = COALESCE(?, username),
			    display_name = ?,
			    avatar_url = ?,
			    email = COALESCE(?, email),
			    holos_role = ?,
			    holos_is_admin = ?,
			    holos_is_top_admin = ?,
			    holos_access_token = CASE WHEN ? <> '' THEN ? ELSE holos_access_token END,
			    holos_refresh_token = CASE WHEN ? <> '' THEN ? ELSE holos_refresh_token END,
			    holos_expires_at = CASE WHEN ? <> '' THEN ? ELSE holos_expires_at END,
			    updated_at = ?
			WHERE id = ?
		`, sub, userArg, displayName, avatarURL, emailArg, holosRole, holosBoolToInt(isAdmin), holosBoolToInt(isTopAdmin), accessTok, accessTok, refreshTok, refreshTok, expiresAt, expiresAt, now, targetID)
	}
	if err != nil {
		return nil, false, err
	}

	u, err := s.GetUser(targetID)
	return u, isNew, err
}

func (s *Service) pickUniqueUsername(candidate, excludeID, sub string) string {
	cand := strings.TrimSpace(candidate)
	if cand == "" {
		short := strings.ReplaceAll(sub, "-", "")
		if len(short) > 8 {
			short = short[:8]
		}
		cand = "holos_" + short
	}
	var conflictID string
	err := s.store.DB.QueryRow(`SELECT id FROM users WHERE username = ? LIMIT 1`, cand).Scan(&conflictID)
	if err == sql.ErrNoRows || conflictID == excludeID {
		return cand
	}
	short := strings.ReplaceAll(sub, "-", "")
	if len(short) > 6 {
		short = short[:6]
	}
	return cand + "_" + short
}

// ValidateHolosSession verifies whether the user's Holos OAuth grant is still active via /oauth2/introspect,
// refreshing an expired access token automatically when possible.
func (s *Service) ValidateHolosSession(ctx context.Context, uid string) error {
	if uid == "" || strings.HasPrefix(uid, "client_") {
		return nil
	}
	snap := s.cfg.Snapshot()
	base := strings.TrimRight(strings.TrimSpace(snap.HolosBaseURL), "/")
	if base == "" {
		return nil
	}

	var holosSub, accessTok, refreshTok string
	err := s.store.DB.QueryRow(`
		SELECT COALESCE(holos_sub,''), COALESCE(holos_access_token,''), COALESCE(holos_refresh_token,'')
		FROM users WHERE id = ?
	`, uid).Scan(&holosSub, &accessTok, &refreshTok)
	if err == sql.ErrNoRows {
		return ErrUnauthorized
	}
	if err != nil || holosSub == "" || accessTok == "" {
		// Migrated or local test user without a fresh OAuth access token yet, or DB busy
		return nil
	}

	active, reached, fallbackRole, fallbackAdmin, fallbackTop, err := introspectHolosToken(ctx, base, accessTok)
	if err != nil || !reached {
		// Transient network reachability issue to Holos should not unexpectedly lock out users
		return nil
	}
	if active {
		if !s.syncHolosUserProfileRole(ctx, base, uid, accessTok) && (fallbackRole != "" || fallbackAdmin || fallbackTop) {
			if fallbackTop {
				fallbackAdmin = true
			}
			_, _ = s.store.DB.Exec(`
				UPDATE users
				SET holos_role = CASE WHEN ? <> '' THEN ? ELSE holos_role END,
				    holos_is_admin = ?,
				    holos_is_top_admin = ?,
				    updated_at = ?
				WHERE id = ?
			`, fallbackRole, fallbackRole, holosBoolToInt(fallbackAdmin), holosBoolToInt(fallbackTop), time.Now().UTC().Format(time.RFC3339), uid)
		}
		return nil
	}

	// Token inactive/expired -> try refresh_token once
	if refreshTok != "" && snap.HolosClientID != "" {
		if refreshed, ok := s.refreshHolosTokens(ctx, base, snap.HolosClientID, snap.HolosClientSecret, uid, refreshTok); ok {
			if refreshed != nil && refreshed.AccessToken != "" {
				s.syncHolosUserProfileRole(ctx, base, uid, refreshed.AccessToken)
			}
			return nil
		}
	}

	_, _ = s.store.DB.Exec(`UPDATE users SET holos_access_token = '', holos_refresh_token = '', updated_at = ? WHERE id = ?`, time.Now().UTC().Format(time.RFC3339), uid)
	return fmt.Errorf("%w（Holos 授权已失效或已被管理员限制）", ErrUnauthorized)
}

func (s *Service) syncHolosUserProfileRole(ctx context.Context, base, uid, accessTok string) bool {
	if s == nil || s.store == nil || uid == "" || strings.TrimSpace(base) == "" || strings.TrimSpace(accessTok) == "" {
		return false
	}
	syncCtx, cancel := context.WithTimeout(ctx, 2500*time.Millisecond)
	defer cancel()
	profile, _, err := fetchHolosUserProfile(syncCtx, holosHTTPClient(), base, accessTok)
	if err != nil || profile == nil || strings.TrimSpace(profile.Sub) == "" {
		return false
	}
	role, isAdmin, isTopAdmin := profile.AdminFlags()
	_, _ = s.store.DB.Exec(`
		UPDATE users
		SET holos_role = ?,
		    holos_is_admin = ?,
		    holos_is_top_admin = ?,
		    updated_at = ?
		WHERE id = ?
	`, role, holosBoolToInt(isAdmin), holosBoolToInt(isTopAdmin), time.Now().UTC().Format(time.RFC3339), uid)
	return true
}

// ResolveHolosAdminStatus checks the user's current Holos role (syncing from live Holos /oauth2/userinfo
// when an OAuth access token is present so already-logged-in admins or role updates take effect immediately).
func (s *Service) ResolveHolosAdminStatus(ctx context.Context, uid string) (isAdmin bool, isTopAdmin bool, role string, displayName string) {
	if s == nil || s.store == nil || strings.TrimSpace(uid) == "" {
		return false, false, "", ""
	}
	snap := s.cfg.Snapshot()
	base := strings.TrimRight(strings.TrimSpace(snap.HolosBaseURL), "/")
	if base != "" {
		var accessTok, refreshTok string
		_ = s.store.DB.QueryRow(`
			SELECT COALESCE(holos_access_token,''), COALESCE(holos_refresh_token,'')
			FROM users WHERE id = ?
		`, uid).Scan(&accessTok, &refreshTok)
		if accessTok != "" {
			if !s.syncHolosUserProfileRole(ctx, base, uid, accessTok) && refreshTok != "" && snap.HolosClientID != "" {
				if refreshed, ok := s.refreshHolosTokens(ctx, base, snap.HolosClientID, snap.HolosClientSecret, uid, refreshTok); ok && refreshed != nil && refreshed.AccessToken != "" {
					_ = s.syncHolosUserProfileRole(ctx, base, uid, refreshed.AccessToken)
				}
			}
		}
	}
	u, err := s.GetUser(uid)
	if err != nil || u == nil {
		return false, false, "", ""
	}
	dn := strings.TrimSpace(u.DisplayName)
	if dn == "" {
		dn = strings.TrimSpace(u.Username)
	}
	return u.IsAdmin || u.HasShareBypassPrivilege(), u.IsTopAdmin, u.HolosRole, dn
}

func introspectHolosToken(ctx context.Context, base, token string) (active bool, reached bool, role string, isAdmin bool, isTopAdmin bool, err error) {
	form := url.Values{"token": {token}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/oauth2/introspect", strings.NewReader(form.Encode()))
	if err != nil {
		return false, false, "", false, false, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := holosHTTPClient().Do(req)
	if err != nil {
		return false, false, "", false, false, err
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 256*1024))
	_ = resp.Body.Close()
	if resp.StatusCode >= 500 {
		return false, false, "", false, false, fmt.Errorf("holos introspect HTTP %d", resp.StatusCode)
	}
	var out struct {
		Active     bool   `json:"active"`
		Role       string `json:"role"`
		IsAdmin    bool   `json:"is_admin"`
		IsTopAdmin bool   `json:"is_top_admin"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return false, false, "", false, false, err
	}
	r := strings.ToLower(strings.TrimSpace(out.Role))
	top := out.IsTopAdmin || r == "top_admin"
	adm := out.IsAdmin || top || r == "admin"
	if r == "" {
		if top {
			r = "top_admin"
		} else if adm {
			r = "admin"
		}
	}
	return out.Active, true, r, adm, top, nil
}

func (s *Service) refreshHolosTokens(ctx context.Context, base, cid, csec, uid, refreshTok string) (*holosTokenPayload, bool) {
	form := url.Values{
		"grant_type":    {"refresh_token"},
		"client_id":     {cid},
		"refresh_token": {refreshTok},
	}
	if csec != "" {
		form.Set("client_secret", csec)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/oauth2/token", strings.NewReader(form.Encode()))
	if err != nil {
		return nil, false
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := holosHTTPClient().Do(req)
	if err != nil {
		return nil, false
	}
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	_ = resp.Body.Close()
	if resp.StatusCode >= 400 {
		return nil, false
	}
	var tok holosTokenPayload
	if json.Unmarshal(raw, &tok) != nil || tok.AccessToken == "" {
		return nil, false
	}
	expAt := ""
	if tok.ExpiresIn > 0 {
		expAt = time.Now().UTC().Add(time.Duration(tok.ExpiresIn) * time.Second).Format(time.RFC3339)
	}
	_, _ = s.store.DB.Exec(`
		UPDATE users
		SET holos_access_token = ?,
		    holos_refresh_token = CASE WHEN ? <> '' THEN ? ELSE holos_refresh_token END,
		    holos_expires_at = ?,
		    updated_at = ?
		WHERE id = ?
	`, tok.AccessToken, tok.RefreshToken, tok.RefreshToken, expAt, time.Now().UTC().Format(time.RFC3339), uid)
	return &tok, true
}

// LogoutHolosSession revokes stored Holos tokens best-effort and clears them locally.
func (s *Service) LogoutHolosSession(ctx context.Context, uid string) {
	if uid == "" {
		return
	}
	var accessTok, refreshTok string
	_ = s.store.DB.QueryRow(`SELECT COALESCE(holos_access_token,''), COALESCE(holos_refresh_token,'') FROM users WHERE id = ?`, uid).Scan(&accessTok, &refreshTok)
	_, _ = s.store.DB.Exec(`UPDATE users SET holos_access_token = '', holos_refresh_token = '', holos_expires_at = '', updated_at = ? WHERE id = ?`, time.Now().UTC().Format(time.RFC3339), uid)

	base := strings.TrimRight(strings.TrimSpace(s.cfg.Snapshot().HolosBaseURL), "/")
	if base == "" {
		return
	}
	client := holosHTTPClient()
	for _, tok := range []string{refreshTok, accessTok} {
		if tok == "" {
			continue
		}
		form := url.Values{"token": {tok}}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/oauth2/revoke", strings.NewReader(form.Encode()))
		if err != nil {
			continue
		}
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		if resp, err := client.Do(req); err == nil {
			_ = resp.Body.Close()
		}
	}
}
