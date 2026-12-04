package share

import (
	"path/filepath"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
)

func TestShareDocAndBookImageCoverExtraction(t *testing.T) {
	dir := t.TempDir()
	store, err := db.Open(dir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	cfg := &config.Config{
		DataDir:      dir,
		VaultDir:     filepath.Join(dir, "vault"),
		UploadsDir:   filepath.Join(dir, "uploads"),
		ArtifactsDir: filepath.Join(dir, "artifacts"),
		SharesDir:    filepath.Join(dir, "shares"),
	}
	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	mgr := NewManager(store, cfg, kbMgr, nil, nil)

	// Verify code blocks & example.com placeholders are ignored while real inline images extract cleanly
	samplePng := "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
	docItem, err := mgr.CreateDocWithOptions("u1", "Tester", CreateDocInput{
		Title: "带图文档",
		Content: "# 测试\n\n```markdown\n![代码演示](https://example.com/code.png)\n```\n\n" +
			"![占位图](https://example.com/diagram.png)\n\n" +
			"![真实插图](" + samplePng + ")\n\n正文内容",
	}, CreateOptions{AutoApprove: true})
	if err != nil {
		t.Fatalf("CreateDocWithOptions: %v", err)
	}
	if docItem.Cover != samplePng {
		t.Fatalf("expected real non-code doc cover extracted automatically, got %q", docItem.Cover)
	}

	bkItem, err := mgr.CreateBookWithOptions("u1", "Tester", CreateBookInput{
		Title: "带图笔记",
		Chapters: []ShareChapter{
			{Title: "第一章", Content: "![封面图](" + samplePng + ")"},
		},
	}, CreateOptions{AutoApprove: true})
	if err != nil {
		t.Fatalf("CreateBookWithOptions: %v", err)
	}
	if !looksLikeImageCover(bkItem.Cover) {
		t.Fatalf("expected book cover image extracted cleanly, got %q", bkItem.Cover)
	}
}
