package auth

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

func TestAuthAnd64MBQuota(t *testing.T) {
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

	// 1. Username-only registration MUST be rejected (#8: email registration only)
	if _, _, err := svc.Register(RegisterInput{Mode: "username", Username: "alice_math", Password: "password123"}); err == nil {
		t.Fatalf("expected username-only registration rejection")
	}

	// 2. Register via email + password (+ optional username for dual login)
	u1, tok1, err := svc.Register(RegisterInput{Mode: "email", Username: "alice_math", Email: "alice@example.com", Password: "password123"})
	if err != nil || tok1 == "" || u1.QuotaBytes != DefaultQuotaBytes {
		t.Fatalf("Register email+username failed: err=%v user=%+v", err, u1)
	}
	uidParsed, err := svc.ParseToken(tok1)
	if err != nil || uidParsed != u1.ID {
		t.Fatalf("ParseToken mismatch: %v %s", err, uidParsed)
	}

	// 3. Register via email-only + password
	u2, tok2, err := svc.Register(RegisterInput{Mode: "email", Email: "bob@example.com", Password: "password123"})
	if err != nil || tok2 == "" {
		t.Fatalf("Register email failed: err=%v", err)
	}

	// 4. Login with BOTH username+password AND email+password
	if _, _, err := svc.Login("alice_math", "password123"); err != nil {
		t.Fatalf("Login username failed: %v", err)
	}
	if _, _, err := svc.Login("ALICE@EXAMPLE.COM", "password123"); err != nil {
		t.Fatalf("Login alice email failed: %v", err)
	}
	if _, _, err := svc.Login("BOB@EXAMPLE.COM", "password123"); err != nil {
		t.Fatalf("Login email failed: %v", err)
	}
	if _, _, err := svc.Login("alice_math", "wrong"); err == nil {
		t.Fatalf("expected wrong password rejection")
	}

	// 5. Verify 64MB cloud quota limit check
	if err := svc.CheckQuota(u1.ID, 1024*1024); err != nil {
		t.Fatalf("expected 1MB within 64MB quota, got: %v", err)
	}
	err = svc.CheckQuota(u1.ID, DefaultQuotaBytes+1)
	if err == nil || (!errors.Is(err, ErrQuotaExceeded) && !strings.Contains(err.Error(), "64 MB")) {
		t.Fatalf("expected ErrQuotaExceeded over 64MB, got: %v", err)
	}
	_ = u2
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
	u, _, err := svc.Register(RegisterInput{Mode: "email", Email: "store@example.com", Password: "password123"})
	if err != nil {
		t.Fatalf("Register: %v", err)
	}

	// Seed book + doc + version rows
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

	// Path traversal & invalid scope rejection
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

	// Self-nesting guard on dir move + valid rename/move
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
}
