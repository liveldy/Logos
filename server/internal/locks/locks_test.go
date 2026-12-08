package locks

import (
	"errors"
	"path/filepath"
	"testing"
	"time"

	"logos-server/internal/db"
)

func TestHashVerifyAndOneHourCooldown(t *testing.T) {
	tmp := t.TempDir()
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer store.Close()

	mgr := NewManager(store)
	cur := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	mgr.SetClockForTest(func() time.Time { return cur })

	hash, err := HashPassword("s3cr3t!")
	if err != nil || !VerifyPassword("s3cr3t!", hash) || VerifyPassword("wrong", hash) {
		t.Fatalf("password hash/verify failed: err=%v", err)
	}

	if err := mgr.CheckDocUnlocked("u1", "d1", "绝密笔记", hash, "", "", ""); !errors.Is(err, ErrLocked) {
		t.Fatalf("expected ErrLocked before unlock, got %v", err)
	}

	mgr.GrantUnlock("u1", TargetDoc, "d1")
	if err := mgr.CheckDocUnlocked("u1", "d1", "绝密笔记", hash, "", "", ""); err != nil {
		t.Fatalf("expected unlocked right after grant, got %v", err)
	}

	// Still unlocked at 59m59s
	cur = cur.Add(UnlockCooldown - time.Second)
	if err := mgr.CheckDocUnlocked("u1", "d1", "绝密笔记", hash, "", "", ""); err != nil {
		t.Fatalf("expected still unlocked at 59m59s, got %v", err)
	}

	// Expired at 1h00m01s
	cur = cur.Add(2 * time.Second)
	if err := mgr.CheckDocUnlocked("u1", "d1", "绝密笔记", hash, "", "", ""); !errors.Is(err, ErrLocked) {
		t.Fatalf("expected re-locked after 1h cooldown, got %v", err)
	}
}

func TestVaultInheritanceMoveAndRelock(t *testing.T) {
	tmp := t.TempDir()
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer store.Close()

	mgr := NewManager(store)
	cur := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	mgr.SetClockForTest(func() time.Time { return cur })

	if err := mgr.SetVaultLock("u1", "uploads", "thesis/chapters", "pw123", ""); err != nil {
		t.Fatalf("SetVaultLock folder failed: %v", err)
	}
	if !mgr.IsVaultPathProtected("u1", "uploads", "thesis/chapters/ch1.pptx") {
		t.Fatalf("expected child file to inherit folder protection")
	}
	upDir := filepath.Join(tmp, "users", "u1", "uploads")
	artDir := filepath.Join(tmp, "users", "u1", "artifacts")
	if err := mgr.CheckUserFSPathUnlocked(upDir, artDir, "u1", filepath.Join(upDir, "thesis", "chapters", "ch1.pptx")); !errors.Is(err, ErrLocked) {
		t.Fatalf("expected FS path under locked folder to return ErrLocked, got %v", err)
	}

	// Unlock child path unlocks parent folder cooldown for 1h
	if _, err := mgr.UnlockVault("u1", "uploads", "thesis/chapters/ch1.pptx", "wrong"); !errors.Is(err, ErrInvalidPassword) {
		t.Fatalf("expected ErrInvalidPassword, got %v", err)
	}
	if _, err := mgr.UnlockVault("u1", "uploads", "thesis/chapters/ch1.pptx", "pw123"); err != nil {
		t.Fatalf("UnlockVault failed: %v", err)
	}
	if err := mgr.CheckUserFSPathUnlocked(upDir, artDir, "u1", filepath.Join(upDir, "thesis", "chapters", "ch2.xlsx")); err != nil {
		t.Fatalf("expected sibling under unlocked folder to be accessible within cooldown, got %v", err)
	}

	// Move preserves lock at destination
	mgr.MoveVaultLock("u1", "uploads", "thesis/chapters", "uploads", "archive/chapters", true)
	mgr.RelockVault("u1", "uploads", "archive/chapters/ch1.pptx")
	if err := mgr.CheckVaultUnlocked("u1", "uploads", "archive/chapters/ch1.pptx"); !errors.Is(err, ErrLocked) {
		t.Fatalf("expected moved folder to be locked after relock, got %v", err)
	}
	if err := mgr.CheckScopeClearAllowed("u1", "uploads"); !errors.Is(err, ErrLocked) {
		t.Fatalf("expected CheckScopeClearAllowed blocked when locked items exist, got %v", err)
	}
}
