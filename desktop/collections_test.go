package main

import (
	"path/filepath"
	"strings"
	"testing"
)

func TestDesktopLocalCollectionsAndLocks(t *testing.T) {
	app := NewApp()
	app.vaultDir = filepath.Join(t.TempDir(), editionAppDataFolder, "vault")
	app.metaPath = filepath.Join(app.vaultDir, ".logos-vault.json")

	col, err := app.LocalCreateCollection("本地研发合集", "Nars", "prism", "测试本地合集")
	if err != nil {
		t.Fatalf("LocalCreateCollection: %v", err)
	}
	bk, err := app.LocalCreateBookInCollection(col.ID, "子书籍", "Nars", "", "")
	if err != nil {
		t.Fatalf("LocalCreateBookInCollection: %v", err)
	}
	if bk.CollectionID != col.ID {
		t.Fatalf("expected book collection_id=%s, got %s", col.ID, bk.CollectionID)
	}
	chDoc, err := app.LocalCreateDoc(bk.ID, "", "ch.md", "章节一", "SECRET_COL_BODY", nil)
	if err != nil {
		t.Fatalf("LocalCreateDoc chapter: %v", err)
	}
	soloDoc, err := app.LocalCreateDocInCollection(col.ID, "", "", "solo.md", "合集直属文档", "SOLO_COL_BODY", nil)
	if err != nil {
		t.Fatalf("LocalCreateDocInCollection: %v", err)
	}
	if soloDoc.CollectionID != col.ID {
		t.Fatalf("expected soloDoc collection_id=%s, got %s", col.ID, soloDoc.CollectionID)
	}

	if _, err := app.LocalSetCollectionPassword(col.ID, "colpass", ""); err != nil {
		t.Fatalf("LocalSetCollectionPassword: %v", err)
	}
	if _, err := app.LocalGetDoc(chDoc.ID); err == nil || !strings.Contains(err.Error(), "[LOGOS_LOCKED|collection|"+col.ID) {
		t.Fatalf("expected collection lock error on nested chapter, got %v", err)
	}
	if _, err := app.LocalGetDoc(soloDoc.ID); err == nil || !strings.Contains(err.Error(), "[LOGOS_LOCKED|collection|"+col.ID) {
		t.Fatalf("expected collection lock error on standalone doc, got %v", err)
	}
	if !app.LocalIsShareProtected("collection", col.ID) || !app.LocalIsShareProtected("book", bk.ID) || !app.LocalIsShareProtected("doc", soloDoc.ID) {
		t.Fatalf("expected LocalIsShareProtected true for collection and descendants")
	}
	if _, err := app.LocalUnlockCollection(col.ID, "colpass"); err != nil {
		t.Fatalf("LocalUnlockCollection: %v", err)
	}
	got, err := app.LocalGetDoc(soloDoc.ID)
	if err != nil || got.Content != "SOLO_COL_BODY" {
		t.Fatalf("expected unlocked doc content, got err=%v doc=%+v", err, got)
	}
	if _, err := app.LocalRemoveCollectionPassword(col.ID, "colpass"); err != nil {
		t.Fatalf("LocalRemoveCollectionPassword: %v", err)
	}
	if app.LocalIsShareProtected("collection", col.ID) {
		t.Fatalf("expected share protection cleared after removing password")
	}
}
