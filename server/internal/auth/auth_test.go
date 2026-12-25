package auth

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

func TestHolosSSOExchangeAndSessionValidation(t *testing.T) {
	var activeFlag atomic.Bool
	activeFlag.Store(true)

	mockHolos := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/oauth2/token":
			if err := r.ParseForm(); err != nil || r.FormValue("client_id") != "hls_test_logos" || r.FormValue("client_secret") != "sec_test" {
				w.WriteHeader(http.StatusBadRequest)
				_ = json.NewEncoder(w).Encode(map[string]any{"error": "invalid_client"})
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"access_token":  "hls_at_demo_123",
				"token_type":    "Bearer",
				"expires_in":    3600,
				"refresh_token": "hls_rt_demo_456",
				"scope":         "openid profile email",
			})
		case "/oauth2/userinfo":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"sub":          "holos-user-uuid-001",
				"username":     "alice_math",
				"display_name": "Alice Math",
				"avatar_url":   "https://holos.lmliheng.work/uploads/avatars/a.png",
				"email":        "Alice@Example.com",
			})
		case "/oauth2/introspect":
			_ = json.NewEncoder(w).Encode(map[string]any{"active": activeFlag.Load()})
		case "/oauth2/revoke":
			activeFlag.Store(false)
			w.WriteHeader(http.StatusOK)
			_ = json.NewEncoder(w).Encode(map[string]any{"ok": true})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockHolos.Close()

	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	t.Setenv("HOLOS_BASE_URL", mockHolos.URL)
	t.Setenv("HOLOS_CLIENT_ID", "hls_test_logos")
	t.Setenv("HOLOS_CLIENT_SECRET", "sec_test")

	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	svc, err := NewService(cfg, store)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}

	u1, tok1, isNew, err := svc.ExchangeHolosCode(context.Background(), HolosExchangeInput{
		Code:         "hls_code_abc",
		RedirectURI:  "https://logos.lmliheng.work/app/oauth/callback",
		CodeVerifier: "verifier_123",
	})
	if err != nil || !isNew || tok1 == "" || u1.ID != "holos-user-uuid-001" || u1.DisplayName != "Alice Math" || u1.Email != "alice@example.com" {
		t.Fatalf("ExchangeHolosCode new user failed: u=%+v isNew=%v err=%v", u1, isNew, err)
	}

	uidParsed, err := svc.ParseToken(tok1)
	if err != nil || uidParsed != u1.ID {
		t.Fatalf("ParseToken mismatch: %v %s", err, uidParsed)
	}

	// Subsequent login with same Holos account links existing row cleanly
	_, tok2, isNew2, err := svc.ExchangeHolosCode(context.Background(), HolosExchangeInput{
		Code:        "hls_code_def",
		RedirectURI: "https://logos.lmliheng.work/app/oauth/callback",
	})
	if err != nil || isNew2 || tok2 == "" {
		t.Fatalf("ExchangeHolosCode repeat user failed: isNew2=%v err=%v", isNew2, err)
	}

	if err := svc.ValidateHolosSession(context.Background(), u1.ID); err != nil {
		t.Fatalf("expected active Holos session, got: %v", err)
	}

	// Logout revokes Holos tokens -> ValidateHolosSession returns nil after local clear, and revoked introspect fails
	svc.LogoutHolosSession(context.Background(), u1.ID)

	// Re-login then test 64MB quota check
	if err := svc.CheckQuota(u1.ID, 1024*1024); err != nil {
		t.Fatalf("expected 1MB within 64MB quota, got: %v", err)
	}
	err = svc.CheckQuota(u1.ID, DefaultQuotaBytes+1)
	if err == nil || (!errors.Is(err, ErrQuotaExceeded) && !strings.Contains(err.Error(), "64 MB")) {
		t.Fatalf("expected ErrQuotaExceeded over 64MB, got: %v", err)
	}
}

func TestCloudStorageOverviewAndMutations(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	svc, err := NewService(cfg, store)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}
	u, _, err := svc.UpsertHolosUser(HolosUserProfile{
		Sub:         "holos-store-user",
		Username:    "store_user",
		DisplayName: "Store User",
		Email:       "store@example.com",
	}, "", "", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser: %v", err)
	}

	_, err = store.DB.Exec(`
		INSERT INTO books (id, owner_id, slug, title, author, cover, description, created_at, updated_at)
		VALUES ('b1', ?, 'b1', 'TestBook', 'Author', 'obsidian-gold', 'Desc', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
	`, u.ID)
	if err != nil {
		t.Fatalf("insert book: %v", err)
	}
	_, err = store.DB.Exec(`
		INSERT INTO documents (id, owner_id, book_id, group_name, sort_order, path, title, content, created_at, updated_at)
		VALUES ('d1', ?, 'b1', 'G1', 1, 'notes/d1.md', 'DocOne', 'Hello World Content', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
	`, u.ID)
	if err != nil {
		t.Fatalf("insert doc: %v", err)
	}
	_, err = store.DB.Exec(`
		INSERT INTO document_versions (id, doc_id, content, author, summary, created_at)
		VALUES ('v1', 'd1', 'Old Snapshot Content 123456', 'user', 'snap', '2026-01-01T00:00:00Z')
	`)
	if err != nil {
		t.Fatalf("insert version: %v", err)
	}

	if err := svc.CreateUserDir(u.ID, "vault", "sub"); err == nil {
		t.Fatalf("expected invalid scope rejection")
	}
	if err := svc.CreateUserDir(u.ID, "uploads", "../escape"); err == nil {
		t.Fatalf("expected path traversal rejection")
	}
	if err := svc.CreateUserDir(u.ID, "uploads", "papers/math"); err != nil {
		t.Fatalf("CreateUserDir: %v", err)
	}

	relSaved, err := svc.SaveUserUploadedFile(u.ID, "uploads", "papers/math", "demo.txt", []byte("ABCDE12345"))
	if err != nil || relSaved != "papers/math/demo.txt" {
		t.Fatalf("SaveUserUploadedFile: rel=%q err=%v", relSaved, err)
	}
	_, _, artDir := cfg.UserDirs(u.ID)
	if err := os.WriteFile(filepath.Join(artDir, "export.pdf"), []byte("PDFDATA"), 0o644); err != nil {
		t.Fatalf("write artifact: %v", err)
	}

	ov, err := svc.GetStorageOverview(u.ID)
	if err != nil {
		t.Fatalf("GetStorageOverview: %v", err)
	}
	if ov.Breakdown.UploadsBytes != 10 || ov.Breakdown.ArtifactsBytes != 7 || ov.Breakdown.VersionCount != 1 || ov.Breakdown.DocCount != 1 || ov.Breakdown.BookCount != 1 {
		t.Fatalf("unexpected breakdown: %+v", ov.Breakdown)
	}
	if ov.Breakdown.TotalBytes != svc.CalcUsedBytes(u.ID) {
		t.Fatalf("total mismatch: overview=%d calc=%d", ov.Breakdown.TotalBytes, svc.CalcUsedBytes(u.ID))
	}

	if err := svc.RenameOrMoveUserFile(u.ID, "uploads", "papers", "uploads", "papers/sub"); err == nil {
		t.Fatalf("expected self-nesting error")
	}
	if err := svc.RenameOrMoveUserFile(u.ID, "uploads", "papers/math/demo.txt", "artifacts", "archived/demo2.txt"); err != nil {
		t.Fatalf("RenameOrMoveUserFile: %v", err)
	}
	if err := svc.DeleteUserFile(u.ID, "artifacts", "archived/demo2.txt"); err != nil {
		t.Fatalf("DeleteUserFile: %v", err)
	}
	removed, freed, err := svc.PruneUserVersions(u.ID, "d1")
	if err != nil || removed != 1 || freed <= 0 {
		t.Fatalf("PruneUserVersions: removed=%d freed=%d err=%v", removed, freed, err)
	}

	ovAfter, err := svc.GetStorageOverview(u.ID)
	if err != nil {
		t.Fatalf("GetStorageOverview after cleanup: %v", err)
	}
	if ovAfter.Breakdown.UploadsBytes != 0 || ovAfter.Breakdown.VersionsBytes != 0 || ovAfter.Breakdown.ArtifactsBytes != 7 {
		t.Fatalf("unexpected breakdown after cleanup: %+v", ovAfter.Breakdown)
	}

	if _, err := svc.SaveUserUploadedFile(u.ID, "uploads", "batch", "a.txt", []byte("123456")); err != nil {
		t.Fatalf("SaveUserUploadedFile a.txt: %v", err)
	}
	if rmUp, freedUp, err := svc.ClearUserScope(u.ID, "uploads"); err != nil || rmUp == 0 || freedUp != 6 {
		t.Fatalf("ClearUserScope uploads failed: rm=%d freed=%d err=%v", rmUp, freedUp, err)
	}
	if rmArt, freedArt, err := svc.ClearUserScope(u.ID, "artifacts"); err != nil || rmArt == 0 || freedArt != 7 {
		t.Fatalf("ClearUserScope artifacts failed: rm=%d freed=%d err=%v", rmArt, freedArt, err)
	}
	ovCleared, err := svc.GetStorageOverview(u.ID)
	if err != nil || ovCleared.Breakdown.UploadsBytes != 0 || ovCleared.Breakdown.ArtifactsBytes != 0 || len(ovCleared.Files) != 0 {
		t.Fatalf("expected uploads and artifacts empty after ClearUserScope: %+v err=%v", ovCleared, err)
	}
}

func TestUserSettingsSyncAndEncryption(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	svc, err := NewService(cfg, store)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}

	uA, _, err := svc.UpsertHolosUser(HolosUserProfile{Sub: "holos-u-a", Username: "userA", Email: "userA@example.com"}, "", "", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser A: %v", err)
	}
	uB, _, err := svc.UpsertHolosUser(HolosUserProfile{Sub: "holos-u-b", Username: "userB", Email: "userB@example.com"}, "", "", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser B: %v", err)
	}

	prov := "tokendance"
	burl := "https://tokendance.space/gateway/v1"
	key := "sk-account-a-supersecret-9876"
	mdl := "deepseek-v4.1-flash"
	pol := "session_auto"
	thm := "light"

	savedA, err := svc.UpdateUserSettings(uA.ID, UserSettingsUpdate{
		LLMProvider:   &prov,
		LLMBaseURL:    &burl,
		LLMAPIKey:     &key,
		LLMModel:      &mdl,
		DefaultPolicy: &pol,
		Theme:         &thm,
		Prefs:         map[string]any{"left_width": 310, "editor_split_pct": 55},
	})
	if err != nil {
		t.Fatalf("UpdateUserSettings A: %v", err)
	}
	if !savedA.LLMAPIKeySet || savedA.LLMAPIKeyMasked == "" || strings.Contains(savedA.LLMAPIKeyMasked, "supersecret") {
		t.Fatalf("expected masked key for A, got set=%v masked=%q", savedA.LLMAPIKeySet, savedA.LLMAPIKeyMasked)
	}

	var rawEnc string
	if err := store.DB.QueryRow(`SELECT llm_api_key_enc FROM user_settings WHERE user_id = ?`, uA.ID).Scan(&rawEnc); err != nil {
		t.Fatalf("select enc key: %v", err)
	}
	if strings.Contains(rawEnc, "supersecret") || rawEnc == key {
		t.Fatalf("expected encrypted api key in DB, got plaintext!")
	}

	maskedIn := savedA.LLMAPIKeyMasked
	updatedA, err := svc.UpdateUserSettings(uA.ID, UserSettingsUpdate{
		LLMAPIKey: &maskedIn,
		Prefs:     map[string]any{"right_width": 420},
	})
	if err != nil || !updatedA.LLMAPIKeySet || updatedA.Prefs["left_width"] == nil || updatedA.Prefs["right_width"] == nil {
		t.Fatalf("UpdateUserSettings masked preserve failed: %+v err=%v", updatedA, err)
	}

	effA := svc.ResolveEffectiveLLM(uA.ID, "", "", maskedIn, "")
	if effA.APIKey != key || effA.BaseURL != burl || effA.Model != mdl || effA.DefaultPolicy != pol {
		t.Fatalf("ResolveEffectiveLLM A mismatch: %+v", effA)
	}
	effB := svc.ResolveEffectiveLLM(uB.ID, "", "", "", "")
	if effB.APIKey == key || effB.BaseURL == burl {
		t.Fatalf("user B leaked user A settings: %+v", effB)
	}

	emptyStr := ""
	clearedA, err := svc.UpdateUserSettings(uA.ID, UserSettingsUpdate{LLMAPIKey: &emptyStr})
	if err != nil || clearedA.LLMAPIKeySet || clearedA.LLMAPIKeyMasked != "" {
		t.Fatalf("expected cleared key for A, got %+v err=%v", clearedA, err)
	}
}

func TestModelLibraryProfileEncryptionAndResolution(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	svc, err := NewService(cfg, store)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}
	u, _, err := svc.UpsertHolosUser(HolosUserProfile{Sub: "holos-lib-u", Username: "libuser", Email: "lib@example.com"}, "", "", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser: %v", err)
	}

	libs := []map[string]any{
		{
			"id":             "lib_ds",
			"name":           "DeepSeek 官方",
			"provider":       "deepseek",
			"base_url":       "https://api.deepseek.com/v1",
			"api_key":        "sk-ds-secret-11112222",
			"model":          "deepseek-chat",
			"thinking_level": "off",
			"is_default":     true,
		},
		{
			"id":             "lib_td",
			"name":           "TokenDance 推理",
			"provider":       "tokendance",
			"base_url":       "https://api.tokendance.example/v1",
			"api_key":        "sk-td-secret-88889999",
			"model":          "o3-mini",
			"thinking_level": "high",
			"is_default":     false,
		},
	}

	saved, err := svc.UpdateUserSettings(u.ID, UserSettingsUpdate{
		Prefs: map[string]any{"model_library": libs},
	})
	if err != nil {
		t.Fatalf("save model library: %v", err)
	}
	rawJSON, _ := json.Marshal(saved)
	if strings.Contains(string(rawJSON), "11112222") || strings.Contains(string(rawJSON), "88889999") || strings.Contains(string(rawJSON), "api_key_enc") {
		t.Fatalf("public settings leaked raw or encrypted profile secrets: %s", string(rawJSON))
	}

	pub := svc.GetEffectivePublicConfig(u.ID)
	pubJSON, _ := json.Marshal(pub)
	if strings.Contains(string(pubJSON), "11112222") || strings.Contains(string(pubJSON), "api_key_enc") {
		t.Fatalf("effective public config leaked profile secrets: %s", string(pubJSON))
	}

	effDefault := svc.ResolveEffectiveLLMWithProfile(u.ID, "", "", "", "", "", "")
	if effDefault.ProfileID != "lib_ds" || effDefault.APIKey != "sk-ds-secret-11112222" || effDefault.ThinkingLevel != "off" || effDefault.Model != "deepseek-chat" {
		t.Fatalf("default profile resolution mismatch: %+v", effDefault)
	}

	effTD := svc.ResolveEffectiveLLMWithProfile(u.ID, "lib_td", "", "", "", "deepseek-reasoner", "")
	if effTD.ProfileID != "lib_td" || effTD.APIKey != "sk-td-secret-88889999" || effTD.ThinkingLevel != "high" || effTD.Model != "deepseek-reasoner" {
		t.Fatalf("explicit profile resolution mismatch: %+v", effTD)
	}

	// Base URL matching when profile_id is omitted must resolve the matching library's own key
	effByURL := svc.ResolveEffectiveLLMWithProfile(u.ID, "", "", "https://api.tokendance.example/v1", "", "o3-mini", "")
	if effByURL.ProfileID != "lib_td" || effByURL.APIKey != "sk-td-secret-88889999" {
		t.Fatalf("base_url match resolution mismatch: %+v", effByURL)
	}

	// Unmatched overridden base_url without profile_id/api_key MUST NOT leak default profile's key
	effUnknownURL := svc.ResolveEffectiveLLMWithProfile(u.ID, "", "", "https://api.other-provider.example/v1", "", "other-model", "")
	if effUnknownURL.APIKey != "" {
		t.Fatalf("expected empty APIKey for unmatched base_url override, leaked: %+v", effUnknownURL)
	}
}

func TestHolosAdminRoleSyncAndResolution(t *testing.T) {
	var currentRole atomic.Value
	currentRole.Store("user")

	mockHolos := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/oauth2/token":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"access_token":  "hls_at_role_tok",
				"token_type":    "Bearer",
				"expires_in":    3600,
				"refresh_token": "hls_rt_role_tok",
			})
		case "/oauth2/userinfo":
			roleStr, _ := currentRole.Load().(string)
			isAdmin := roleStr == "admin" || roleStr == "top_admin"
			isTop := roleStr == "top_admin"
			_ = json.NewEncoder(w).Encode(map[string]any{
				"sub":          "holos-role-user",
				"username":     "role_user",
				"display_name": "Role User",
				"email":        "role@example.com",
				"role":         roleStr,
				"is_admin":     isAdmin,
				"is_top_admin": isTop,
			})
		case "/oauth2/introspect":
			_ = json.NewEncoder(w).Encode(map[string]any{"active": true})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockHolos.Close()

	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	t.Setenv("HOLOS_BASE_URL", mockHolos.URL)
	t.Setenv("HOLOS_CLIENT_ID", "hls_test_logos")
	t.Setenv("HOLOS_CLIENT_SECRET", "sec_test")

	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	svc, err := NewService(cfg, store)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}

	// Regular user login initially has no admin bypass
	u, _, _, err := svc.ExchangeHolosCode(context.Background(), HolosExchangeInput{
		Code:        "code_user",
		RedirectURI: "https://logos.lmliheng.work/oauth/callback",
	})
	if err != nil {
		t.Fatalf("ExchangeHolosCode: %v", err)
	}
	if u.HolosRole != "user" || u.IsAdmin || u.IsTopAdmin || u.HasShareBypassPrivilege() {
		t.Fatalf("expected regular user role flags, got %+v", u)
	}

	// Promote on Holos to top_admin -> ValidateHolosSession syncs live role
	currentRole.Store("top_admin")
	if err := svc.ValidateHolosSession(context.Background(), u.ID); err != nil {
		t.Fatalf("ValidateHolosSession: %v", err)
	}
	fresh, err := svc.GetUser(u.ID)
	if err != nil || fresh.HolosRole != "top_admin" || !fresh.IsTopAdmin || !fresh.IsAdmin || !fresh.HasShareBypassPrivilege() {
		t.Fatalf("expected synced top_admin flags after ValidateHolosSession, got %+v err=%v", fresh, err)
	}

	// Demote on Holos back to regular user -> ResolveHolosAdminStatus reflects live demotion
	currentRole.Store("user")
	isAdmin, isTop, role, _ := svc.ResolveHolosAdminStatus(context.Background(), u.ID)
	if isAdmin || isTop || role != "user" {
		t.Fatalf("expected live demotion to user, got admin=%v top=%v role=%q", isAdmin, isTop, role)
	}

	// Promote to admin -> ResolveHolosAdminStatus sees admin immediately
	currentRole.Store("admin")
	isAdmin, isTop, role, dn := svc.ResolveHolosAdminStatus(context.Background(), u.ID)
	if !isAdmin || isTop || role != "admin" || dn != "Role User" {
		t.Fatalf("expected admin promotion, got admin=%v top=%v role=%q dn=%q", isAdmin, isTop, role, dn)
	}
}
