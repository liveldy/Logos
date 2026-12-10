package main

import (
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestDesktopLocalPasswordLockAndCooldown(t *testing.T) {
	app := NewApp()
	app.vaultDir = filepath.Join(t.TempDir(), editionAppDataFolder, "vault")
	app.metaPath = filepath.Join(app.vaultDir, ".logos-vault.json")

	cur := time.Date(2026, 12, 8, 10, 0, 0, 0, time.UTC)
	app.SetLocalLockClockForTest(func() time.Time { return cur })

	bk, err := app.LocalCreateBook("本地机密书籍", "Nars", "", "")
	if err != nil {
		t.Fatalf("LocalCreateBook: %v", err)
	}
	doc, err := app.LocalCreateDoc(bk.ID, "", "secret.md", "机密笔记", "SECRET_BODY_888", nil)
	if err != nil {
		t.Fatalf("LocalCreateDoc: %v", err)
	}

	if _, err := app.LocalSetBookPassword(bk.ID, "pw999", ""); err != nil {
		t.Fatalf("LocalSetBookPassword: %v", err)
	}
	if _, err := app.LocalGetDoc(doc.ID); err == nil || !strings.Contains(err.Error(), "[LOGOS_LOCKED|book|"+bk.ID) {
		t.Fatalf("expected locked error on LocalGetDoc, got %v", err)
	}
	// Search redaction
	if hits, _ := app.LocalListDocs("SECRET_BODY_888"); len(hits) != 0 {
		t.Fatalf("expected locked body text redacted from LocalListDocs search, got %d", len(hits))
	}
	if !app.LocalIsShareProtected("book", bk.ID) || !app.LocalIsShareProtected("doc", doc.ID) {
		t.Fatalf("expected LocalIsShareProtected true")
	}

	// Unlock for 1 hour
	if _, err := app.LocalUnlockBook(bk.ID, "wrong"); err == nil {
		t.Fatalf("expected wrong password rejected")
	}
	if unlocked, err := app.LocalUnlockBook(bk.ID, "pw999"); err != nil || unlocked.Locked {
		t.Fatalf("expected LocalUnlockBook success, got err=%v locked=%v", err, unlocked)
	}
	if got, err := app.LocalGetDoc(doc.ID); err != nil || !strings.Contains(got.Content, "SECRET_BODY_888") {
		t.Fatalf("expected LocalGetDoc readable during cooldown, got err=%v", err)
	}

	// Still non-shareable during cooldown
	if _, err := app.LocalLinkDocShare(doc.ID, "shr_x", "2026-12-08"); err == nil {
		t.Fatalf("expected share blocked on password-protected doc")
	}

	// Advance past 1h cooldown -> re-locked
	cur = cur.Add(localUnlockCooldown + 2*time.Second)
	if _, err := app.LocalGetDoc(doc.ID); err == nil || !strings.Contains(err.Error(), "[LOGOS_LOCKED|") {
		t.Fatalf("expected re-locked after 1h cooldown, got %v", err)
	}
}

func TestDesktopEditionIsolationAndArchivePolicy(t *testing.T) {
	if isPortableEdition {
		if editionAppDataFolder != "LogosPortable" {
			t.Fatalf("expected LogosPortable folder, got %s", editionAppDataFolder)
		}
		if !strings.Contains(editionSingleInstanceID, "portable") {
			t.Fatalf("expected portable single instance id, got %s", editionSingleInstanceID)
		}
		if editionClientVersion != "1.0.14" {
			t.Fatalf("expected portable 1.0.14, got %s", editionClientVersion)
		}
	} else {
		if editionAppDataFolder != "Logos" {
			t.Fatalf("expected Logos folder, got %s", editionAppDataFolder)
		}
		if editionClientVersion != "1.8.5" {
			t.Fatalf("expected standard 1.8.5, got %s", editionClientVersion)
		}
	}

	app := NewApp()
	app.vaultDir = filepath.Join(t.TempDir(), editionAppDataFolder, "vault")
	app.metaPath = filepath.Join(app.vaultDir, ".logos-vault.json")

	doc, err := app.LocalCreateDoc("", "", "arch.md", "本地归档测试", "# 本地归档\n\nHiddenTerm123", nil)
	if err != nil {
		t.Fatalf("LocalCreateDoc: %v", err)
	}
	if _, err := app.LocalSetDocArchived(doc.ID, true); err != nil {
		t.Fatalf("LocalSetDocArchived: %v", err)
	}
	if _, err := app.LocalGetDoc(doc.ID); err == nil {
		t.Fatalf("expected LocalGetDoc archived blocked by default")
	}
	if docs, _ := app.LocalListDocs("HiddenTerm123"); len(docs) != 0 {
		t.Fatalf("expected archived doc hidden from search by default")
	}

	app.LocalSetArchivePolicy(true, true, true, true)
	if got, err := app.LocalGetDoc(doc.ID); err != nil || got.ID != doc.ID {
		t.Fatalf("expected LocalGetDoc allowed after policy enabled, got err=%v", err)
	}
	if docs, _ := app.LocalListDocs("HiddenTerm123"); len(docs) != 1 {
		t.Fatalf("expected archived doc searchable after AllowSearch=true, got %d", len(docs))
	}
}

func TestDesktopWindowStatePersistence(t *testing.T) {
	dir := t.TempDir()
	statePath := filepath.Join(dir, editionAppDataFolder, "window-state.json")

	def := loadSavedWindowStateFrom(statePath)
	if def.Mode != "maximised" {
		t.Fatalf("expected default maximised, got %s", def.Mode)
	}

	saveSavedWindowStateTo(statePath, savedWindowState{Mode: "fullscreen"})
	gotFull := loadSavedWindowStateFrom(statePath)
	if gotFull.Mode != "fullscreen" {
		t.Fatalf("expected fullscreen restored, got %s", gotFull.Mode)
	}

	saveSavedWindowStateTo(statePath, savedWindowState{Mode: "normal", Width: 1180, Height: 760})
	gotNorm := loadSavedWindowStateFrom(statePath)
	if gotNorm.Mode != "normal" || gotNorm.Width != 1180 || gotNorm.Height != 760 {
		t.Fatalf("unexpected normal state: %+v", gotNorm)
	}
}
