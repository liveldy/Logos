package share

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/locks"
)

func TestShareBlockedForPasswordProtectedResources(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	t.Setenv("LOGOS_CLOUD_MODE", "true")
	cfg, _ := config.Load(tmp)
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	kbMgr, _ := kb.NewManager(store, cfg, nil)
	authSvc, _ := auth.NewService(cfg, store)
	sm := NewManager(store, cfg, kbMgr, authSvc, nil)

	bk, _ := kbMgr.CreateBookFor("u1", "加密专著", "Nars", "", "", nil)
	doc, _ := kbMgr.CreateDocFor("u1", bk.ID, "", "ch1.md", "第一章", "内容正文", nil, "u1")

	// Set password on chapter only, AND unlock it for 1h cooldown -> share must still be blocked
	if _, err := kbMgr.SetDocPasswordFor("u1", doc.ID, "pw123", ""); err != nil {
		t.Fatalf("SetDocPasswordFor: %v", err)
	}
	if _, _, err := kbMgr.UnlockDocFor("u1", doc.ID, "pw123"); err != nil {
		t.Fatalf("UnlockDocFor: %v", err)
	}

	if _, err := sm.CreateDoc("u1", "Nars", CreateDocInput{SourceDocID: doc.ID, Content: "override"}); !errors.Is(err, locks.ErrShareLockedForbidden) {
		t.Fatalf("expected ErrShareLockedForbidden sharing locked doc, got %v", err)
	}
	if _, err := sm.CreateBook("u1", "Nars", CreateBookInput{SourceBookID: bk.ID}); !errors.Is(err, locks.ErrShareLockedForbidden) {
		t.Fatalf("expected ErrShareLockedForbidden sharing book with encrypted chapter, got %v", err)
	}

	// Standalone unencrypted doc referencing a protected artifact in Resource Vault -> must also block share
	_, _, artDir := cfg.UserDirs("u1")
	_ = os.MkdirAll(artDir, 0o755)
	_ = os.WriteFile(filepath.Join(artDir, "secret.png"), []byte("pngdata"), 0o644)
	if err := authSvc.LockManager().SetVaultLock("u1", "artifacts", "secret.png", "artpw", ""); err != nil {
		t.Fatalf("SetVaultLock: %v", err)
	}
	plainDoc, _ := kbMgr.CreateDocFor("u1", "", "", "art-ref.md", "带密图文档", "![密图](/artifacts/u1/secret.png)", nil, "u1")
	if _, err := sm.CreateDoc("u1", "Nars", CreateDocInput{SourceDocID: plainDoc.ID}); !errors.Is(err, locks.ErrShareLockedForbidden) {
		t.Fatalf("expected ErrShareLockedForbidden sharing doc referencing locked artifact, got %v", err)
	}
}
