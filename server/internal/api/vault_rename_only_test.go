package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
)

func TestHandleStorageMoveRenameOnlyGuard(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	authSvc, err := auth.NewService(cfg, store)
	if err != nil {
		t.Fatalf("auth.NewService: %v", err)
	}
	user, _, err := authSvc.UpsertHolosUser(auth.HolosUserProfile{
		Sub:         "holos_sub_vault_test",
		Username:    "vaultuser",
		DisplayName: "Vault User",
		Email:       "vault@example.com",
	}, "acc_tok", "ref_tok", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser: %v", err)
	}

	_, upDir, artDir := cfg.UserDirs(user.ID)
	srcFile := filepath.Join(upDir, "docs", "a.txt")
	if err := os.MkdirAll(filepath.Dir(srcFile), 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(srcFile, []byte("hello"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}
	if err := os.MkdirAll(filepath.Join(upDir, "other"), 0o755); err != nil {
		t.Fatalf("mkdir other: %v", err)
	}

	srv := NewServer(cfg, authSvc, nil, nil, nil, nil, nil, nil, nil, nil, "")
	sendPatch := func(payload map[string]any) int {
		b, _ := json.Marshal(payload)
		req := httptest.NewRequest(http.MethodPatch, "/api/auth/storage/files", bytes.NewReader(b))
		req = req.WithContext(auth.WithUserID(req.Context(), user.ID))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		srv.handleStorageMove(w, req)
		return w.Code
	}

	// Same-dir rename succeeds
	if code := sendPatch(map[string]any{
		"scope":       "uploads",
		"path":        "docs/a.txt",
		"new_scope":   "uploads",
		"new_path":    "docs/b.txt",
		"rename_only": true,
	}); code != 200 {
		t.Fatalf("expected 200 for same-dir rename, got %d", code)
	}

	// Reject directory change when rename_only=true
	if code := sendPatch(map[string]any{
		"scope":       "uploads",
		"path":        "docs/b.txt",
		"new_scope":   "uploads",
		"new_path":    "other/b.txt",
		"rename_only": true,
	}); code != 400 {
		t.Fatalf("expected 400 for rename_only dir move, got %d", code)
	}

	// Reject cross-scope move when rename_only=true
	if code := sendPatch(map[string]any{
		"scope":       "uploads",
		"path":        "docs/b.txt",
		"new_scope":   "artifacts",
		"new_path":    "docs/b.txt",
		"rename_only": true,
	}); code != 400 {
		t.Fatalf("expected 400 for rename_only cross-scope, got %d", code)
	}

	// Reject backslash path separator when rename_only=true
	if code := sendPatch(map[string]any{
		"scope":       "uploads",
		"path":        "docs/b.txt",
		"new_scope":   "uploads",
		"new_path":    `docs\c.txt`,
		"rename_only": true,
	}); code != 400 {
		t.Fatalf("expected 400 for rename_only backslash, got %d", code)
	}

	// Reject parent traversal when rename_only=true
	if code := sendPatch(map[string]any{
		"scope":       "uploads",
		"path":        "docs/b.txt",
		"new_scope":   "uploads",
		"new_path":    "docs/../b.txt",
		"rename_only": true,
	}); code != 400 {
		t.Fatalf("expected 400 for rename_only traversal, got %d", code)
	}

	// Allow cross-dir & cross-scope move when rename_only is false/omitted
	if code := sendPatch(map[string]any{
		"scope":     "uploads",
		"path":      "docs/b.txt",
		"new_scope": "artifacts",
		"new_path":  "archive/b.txt",
	}); code != 200 {
		t.Fatalf("expected 200 for regular move, got %d", code)
	}
	if _, err := os.Stat(filepath.Join(artDir, "archive", "b.txt")); err != nil {
		t.Fatalf("moved file missing: %v", err)
	}
}
