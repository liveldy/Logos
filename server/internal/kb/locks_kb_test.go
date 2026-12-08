package kb

import (
	"errors"
	"strings"
	"testing"
	"time"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/locks"
)

func TestKBPasswordLockCooldownSearchAndShareGuard(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, _ := config.Load(tmp)
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	mgr, err := NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}
	cur := time.Date(2026, 12, 8, 9, 0, 0, 0, time.UTC)
	mgr.LockManager().SetClockForTest(func() time.Time { return cur })

	bk, err := mgr.CreateBookFor("u1", "机密课题", "Nars", "", "", nil)
	if err != nil {
		t.Fatalf("CreateBookFor: %v", err)
	}
	doc, err := mgr.CreateDocFor("u1", bk.ID, "", "secret-ch1.md", "量子加密笔记", "这是独一无二的正文秘钥 TOKEN_XYZ_999。", nil, "u1")
	if err != nil {
		t.Fatalf("CreateDocFor: %v", err)
	}

	// Lock the book -> inherits immediately to chapter
	if _, err := mgr.SetBookPasswordFor("u1", bk.ID, "bookpass", ""); err != nil {
		t.Fatalf("SetBookPasswordFor: %v", err)
	}
	if _, err := mgr.GetDocForWithPolicy("u1", doc.ID, true); !errors.Is(err, locks.ErrLocked) {
		t.Fatalf("expected ErrLocked reading chapter inside locked book, got %v", err)
	}

	// Search must NOT leak hidden body tokens or snippets while locked
	bodyHits, err := mgr.SearchForFiltered("u1", "TOKEN_XYZ_999", 10, true)
	if err != nil || len(bodyHits) != 0 {
		t.Fatalf("expected 0 hits when searching locked body text, got len=%d err=%v", len(bodyHits), err)
	}
	titleHits, err := mgr.SearchForFiltered("u1", "量子加密", 10, true)
	if err != nil || len(titleHits) != 1 || titleHits[0].Snippet != "" || !titleHits[0].Locked {
		t.Fatalf("expected metadata-only title hit with empty snippet & locked=true, got %+v err=%v", titleHits, err)
	}

	// Unlock book for 1 hour -> readable, editable, and searchable with snippet
	if _, _, err := mgr.UnlockBookFor("u1", bk.ID, "wrong"); !errors.Is(err, locks.ErrInvalidPassword) {
		t.Fatalf("expected ErrInvalidPassword, got %v", err)
	}
	if _, until, err := mgr.UnlockBookFor("u1", bk.ID, "bookpass"); err != nil || until <= 0 {
		t.Fatalf("UnlockBookFor failed: err=%v until=%d", err, until)
	}
	gotDoc, err := mgr.GetDocForWithPolicy("u1", doc.ID, true)
	if err != nil || !strings.Contains(gotDoc.Content, "TOKEN_XYZ_999") {
		t.Fatalf("expected unlocked doc content, got err=%v", err)
	}
	// Share protection STILL forbids sharing during 1h unlock cooldown
	if prot, _ := mgr.IsDocShareProtected("u1", doc.ID); !prot {
		t.Fatalf("expected doc inside password-protected book to remain non-shareable during cooldown")
	}
	if prot, _ := mgr.IsBookShareProtected("u1", bk.ID); !prot {
		t.Fatalf("expected password-protected book to remain non-shareable during cooldown")
	}

	// Advance clock beyond 1h cooldown -> re-locks automatically
	cur = cur.Add(locks.UnlockCooldown + 5*time.Second)
	if _, err := mgr.GetDocForWithPolicy("u1", doc.ID, true); !errors.Is(err, locks.ErrLocked) {
		t.Fatalf("expected doc re-locked after 1h cooldown, got %v", err)
	}

	// Unlock again, remove book password -> now shareable
	if _, _, err := mgr.UnlockBookFor("u1", bk.ID, "bookpass"); err != nil {
		t.Fatalf("UnlockBookFor 2nd time failed: %v", err)
	}
	if _, err := mgr.RemoveBookPasswordFor("u1", bk.ID, "bookpass"); err != nil {
		t.Fatalf("RemoveBookPasswordFor failed: %v", err)
	}
	if prot, _ := mgr.IsDocShareProtected("u1", doc.ID); prot {
		t.Fatalf("expected doc shareable after removing book password")
	}
}
