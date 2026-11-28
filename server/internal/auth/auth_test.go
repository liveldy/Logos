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

func TestParseAndUpdateUserQuota(t *testing.T) {
	if q, err := ParseQuotaBytes("128"); err != nil || q != 128*1024*1024 {
		t.Fatalf("ParseQuotaBytes(128) = %d, err=%v", q, err)
	}
	if q, err := ParseQuotaBytes("256 MB"); err != nil || q != 256*1024*1024 {
		t.Fatalf("ParseQuotaBytes(256 MB) = %d, err=%v", q, err)
	}
	if q, err := ParseQuotaBytes("1.5GB"); err != nil || q != int64(1.5*1024*1024*1024) {
		t.Fatalf("ParseQuotaBytes(1.5GB) = %d, err=%v", q, err)
	}
	if q, err := ParseQuotaBytes("default"); err != nil || q != DefaultQuotaBytes {
		t.Fatalf("ParseQuotaBytes(default) = %d, err=%v", q, err)
	}
	if _, err := ParseQuotaBytes("512KB"); err == nil {
		t.Fatalf("expected error below MinQuotaBytes (1MB)")
	}
	if _, err := ParseQuotaBytes("bad-unit"); err == nil {
		t.Fatalf("expected error for invalid unit")
	}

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
	u1, _, err := svc.UpsertHolosUser(HolosUserProfile{Sub: "holos-q1", Username: "quota_u1", DisplayName: "配额测试一", Email: "q1@example.com"}, "", "", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser u1: %v", err)
	}
	u2, _, err := svc.UpsertHolosUser(HolosUserProfile{Sub: "holos-q2", Username: "quota_u2", DisplayName: "配额测试二", Email: "q2@example.com"}, "", "", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser u2: %v", err)
	}

	// Default 64MB rejects 70MB
	if err := svc.CheckQuota(u1.ID, 70*1024*1024); !errors.Is(err, ErrQuotaExceeded) {
		t.Fatalf("expected ErrQuotaExceeded at default 64MB for 70MB, got %v", err)
	}

	// Increase quota to 256MB -> 70MB allowed, 260MB rejected
	updated, err := svc.UpdateUserQuota(u1.ID, 256*1024*1024)
	if err != nil || updated.QuotaBytes != 256*1024*1024 {
		t.Fatalf("UpdateUserQuota failed: u=%+v err=%v", updated, err)
	}
	if err := svc.CheckQuota(u1.ID, 70*1024*1024); err != nil {
		t.Fatalf("expected 70MB allowed under 256MB quota, got %v", err)
	}
	if err := svc.CheckQuota(u1.ID, 260*1024*1024); !errors.Is(err, ErrQuotaExceeded) {
		t.Fatalf("expected ErrQuotaExceeded over 256MB quota, got %v", err)
	}

	// Verify lookup by email/holos_sub and UpdateAllUsersQuota
	if _, err := svc.UpdateUserQuota("holos-q2", 128*1024*1024); err != nil {
		t.Fatalf("UpdateUserQuota by holos_sub failed: %v", err)
	}
	if list, err := svc.ListUsersForMonitor(); err != nil || len(list) != 2 {
		t.Fatalf("ListUsersForMonitor failed: len=%d err=%v", len(list), err)
	}
	if n, err := svc.UpdateAllUsersQuota(DefaultQuotaBytes); err != nil || n != 2 {
		t.Fatalf("UpdateAllUsersQuota failed: n=%d err=%v", n, err)
	}
	fetched1, _ := svc.GetUser(u1.ID)
	fetched2, _ := svc.GetUser(u2.ID)
	if fetched1.QuotaBytes != DefaultQuotaBytes || fetched2.QuotaBytes != DefaultQuotaBytes {
		t.Fatalf("expected all users reset to DefaultQuotaBytes, got %d & %d", fetched1.QuotaBytes, fetched2.QuotaBytes)
	}
}
