package main

import (
	"path/filepath"
	"strings"
	"testing"
)

func TestDesktopEditionIsolationAndArchivePolicy(t *testing.T) {
	if isPortableEdition {
		if editionAppDataFolder != "LogosPortable" {
			t.Fatalf("expected LogosPortable folder, got %s", editionAppDataFolder)
		}
		if !strings.Contains(editionSingleInstanceID, "portable") {
			t.Fatalf("expected portable single instance id, got %s", editionSingleInstanceID)
		}
		if editionClientVersion != "1.0.3" {
			t.Fatalf("expected portable 1.0.3, got %s", editionClientVersion)
		}
	} else {
		if editionAppDataFolder != "Logos" {
			t.Fatalf("expected Logos folder, got %s", editionAppDataFolder)
		}
		if editionClientVersion != "1.7.3" {
			t.Fatalf("expected standard 1.7.3, got %s", editionClientVersion)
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
