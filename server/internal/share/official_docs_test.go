package share

import (
	"path/filepath"
	"strings"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
)

func TestEnsureOfficialDocsCollection(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", filepath.Join(tmp, "data"))
	t.Setenv("LOGOS_VAULT_DIR", filepath.Join(tmp, "vault"))
	t.Setenv("LOGOS_UPLOADS_DIR", filepath.Join(tmp, "uploads"))
	t.Setenv("LOGOS_ARTIFACTS_DIR", filepath.Join(tmp, "artifacts"))
	t.Setenv("LOGOS_SHARES_DIR", filepath.Join(tmp, "shares"))
	t.Setenv("LOGOS_DOWNLOADS_DIR", filepath.Join(tmp, "downloads"))

	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(cfg.Snapshot().DataDir)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	defer store.Close()

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("new kb manager: %v", err)
	}
	mgr := NewManager(store, cfg, kbMgr, nil, nil)

	id1, err := mgr.EnsureOfficialDocsCollection()
	if err != nil || id1 == "" {
		t.Fatalf("first EnsureOfficialDocsCollection failed: id=%q err=%v", id1, err)
	}

	item, err := mgr.GetItem(id1, "", true)
	if err != nil || item == nil {
		t.Fatalf("GetItem failed: err=%v", err)
	}
	if item.Kind != KindCollection || item.Title != OfficialDocsCollectionTitle || item.Status != StatusApproved {
		t.Fatalf("unexpected official docs collection: %+v", item)
	}
	if item.CollectionMeta == nil || len(item.CollectionMeta.Books) != 2 {
		t.Fatalf("expected 2 books inside official docs collection, got %+v", item.CollectionMeta)
	}

	// Second call must return the existing collection id without overwriting admin edits.
	newDesc := "管理员调整说明"
	if _, err := mgr.UpdateOwnedItemWithOptions(id1, "u_admin", UpdateOwnedShareInput{
		Description: &newDesc,
	}, CreateOptions{AutoApprove: true, IsAdmin: true}); err != nil {
		t.Fatalf("admin update failed: %v", err)
	}

	id2, err := mgr.EnsureOfficialDocsCollection()
	if err != nil || id2 != id1 {
		t.Fatalf("second EnsureOfficialDocsCollection mismatch: got %q want %q err=%v", id2, id1, err)
	}
	reloaded, _ := mgr.GetItem(id1, "", true)
	if reloaded.Description != newDesc {
		t.Fatalf("expected admin edit preserved, got %q", reloaded.Description)
	}
	// Verify updated built-in calculator guide mentions unified single-page LaTeX, step-by-step derivations & complete function/unit reference
	foundCalcStep := false
	for _, b := range reloaded.CollectionMeta.Books {
		for _, ch := range b.Chapters {
			if ch.Path == "calculator-guide.md" &&
				strings.Contains(ch.Content, "显示计算过程") &&
				strings.Contains(ch.Content, "## 7. 完整内置函数") &&
				strings.Contains(ch.Content, "mmHg") &&
				strings.Contains(ch.Content, "DiracDelta") {
				foundCalcStep = true
			}
		}
	}
	if !foundCalcStep {
		t.Fatalf("expected calculator-guide.md in official docs to document step-by-step process")
	}
}
