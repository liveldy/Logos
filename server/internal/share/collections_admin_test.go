package share

import (
	"archive/zip"
	"bytes"
	"errors"
	"testing"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/locks"
)

func TestCollectionsAndAdminStructuralOverwrite(t *testing.T) {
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

	// 1. User u1 builds a Collection with a Book (+ 2 chapters) and 1 standalone Doc
	col, err := kbMgr.CreateCollectionFor("u1", "算法体系合集", "Alice", "prism", "系统整理算法与数据结构", []string{"算法"})
	if err != nil {
		t.Fatalf("CreateCollectionFor: %v", err)
	}
	bk, err := kbMgr.CreateBookInCollectionFor("u1", col.ID, "图论导论", "Alice", "obsidian", "图算法专题", []string{"图论"})
	if err != nil {
		t.Fatalf("CreateBookInCollectionFor: %v", err)
	}
	if _, err := kbMgr.CreateDocInCollectionFor("u1", col.ID, bk.ID, "基础", "bfs.md", "广度优先搜索", "# BFS\n正文1", nil, "u1"); err != nil {
		t.Fatalf("CreateDoc ch1: %v", err)
	}
	if _, err := kbMgr.CreateDocInCollectionFor("u1", col.ID, bk.ID, "进阶", "dijkstra.md", "最短路径", "# Dijkstra\n正文2", nil, "u1"); err != nil {
		t.Fatalf("CreateDoc ch2: %v", err)
	}
	solo, err := kbMgr.CreateDocInCollectionFor("u1", col.ID, "", "", "cheatsheet.md", "复杂度速查", "# 速查\n$O(V+E)$", nil, "u1")
	if err != nil {
		t.Fatalf("CreateDoc standalone: %v", err)
	}

	// 2. Collection password cascades lock down to child books & chapters & standalone docs AND blocks share
	if _, err := kbMgr.SetCollectionPasswordFor("u1", col.ID, "colpw", ""); err != nil {
		t.Fatalf("SetCollectionPasswordFor: %v", err)
	}
	if _, err := kbMgr.GetActiveFor("u1", solo.ID); !errors.Is(err, locks.ErrLocked) {
		t.Fatalf("expected child standalone doc to be locked by collection password, got %v", err)
	}
	if _, _, err := kbMgr.GetActiveBookDocsOrdered("u1", bk.ID); !errors.Is(err, locks.ErrLocked) {
		t.Fatalf("expected child book to be locked by collection password, got %v", err)
	}
	if _, err := sm.CreateCollectionWithOptions("u1", "Alice", CreateCollectionInput{SourceCollectionID: col.ID}, CreateOptions{AutoApprove: true}); !errors.Is(err, locks.ErrShareLockedForbidden) {
		t.Fatalf("expected ErrShareLockedForbidden when collection is password protected, got %v", err)
	}

	// Unlock collection -> reading works; remove password -> share allowed
	if _, _, err := kbMgr.UnlockCollectionFor("u1", col.ID, "colpw"); err != nil {
		t.Fatalf("UnlockCollectionFor: %v", err)
	}
	if _, err := kbMgr.GetActiveFor("u1", solo.ID); err != nil {
		t.Fatalf("expected unlocked doc readable: %v", err)
	}
	if _, err := kbMgr.RemoveCollectionPasswordFor("u1", col.ID, "colpw"); err != nil {
		t.Fatalf("RemoveCollectionPasswordFor: %v", err)
	}

	// 3. Normal user shares collection -> pending; Admin shares collection -> auto-approved
	pendingCol, err := sm.CreateCollectionWithOptions("u1", "Alice", CreateCollectionInput{SourceCollectionID: col.ID}, CreateOptions{})
	if err != nil {
		t.Fatalf("CreateCollectionWithOptions pending: %v", err)
	}
	if pendingCol.Status != StatusPending || pendingCol.BookCount != 1 || pendingCol.ChapterCount != 3 {
		t.Fatalf("unexpected pending collection metadata: status=%s books=%d docs=%d", pendingCol.Status, pendingCol.BookCount, pendingCol.ChapterCount)
	}

	// Admin auto-approved share by u1-admin
	sharedCol, err := sm.CreateCollectionWithOptions("u1", "Alice", CreateCollectionInput{SourceCollectionID: col.ID}, CreateOptions{AutoApprove: true, ReviewerName: "管理员直通免审"})
	if err != nil {
		t.Fatalf("CreateCollectionWithOptions approved: %v", err)
	}
	if sharedCol.Status != StatusApproved || sharedCol.Kind != KindCollection {
		t.Fatalf("expected approved collection, got status=%s kind=%s", sharedCol.Status, sharedCol.Kind)
	}

	// Download ZIP payload check
	zipRaw, fname, _, _, err := sm.BuildDownloadPayload(sharedCol.ID, "admin_u2")
	if err != nil || fname == "" {
		t.Fatalf("BuildDownloadPayload collection failed: %v", err)
	}
	zr, err := zip.NewReader(bytes.NewReader(zipRaw), int64(len(zipRaw)))
	if err != nil || len(zr.File) < 4 {
		t.Fatalf("invalid collection zip: err=%v files=%d", err, len(zr.File))
	}

	// 4. Another user (admin_u2) imports shared collection into their KB
	imp, err := sm.ImportToCloudKBWithTargetCollection(sharedCol.ID, "admin_u2", "", "", "")
	if err != nil {
		t.Fatalf("ImportToCloudKB collection failed: %v", err)
	}
	impCol, ok := imp["collection"].(*kb.Collection)
	if !ok || impCol == nil || impCol.SourceShareID != sharedCol.ID {
		t.Fatalf("expected imported collection linked to share %s, got %+v", sharedCol.ID, imp)
	}

	// Non-admin user u3 CANNOT overwrite u1's shared collection
	newTitle := "篡改标题"
	if _, err := sm.UpdateOwnedItemWithOptions(sharedCol.ID, "u3", UpdateOwnedShareInput{Title: &newTitle}, CreateOptions{IsAdmin: false}); !errors.Is(err, ErrForbidden) {
		t.Fatalf("expected ErrForbidden for non-owner non-admin overwrite, got %v", err)
	}

	// 5. Admin_u2 modifies downloaded KB collection structure (adds a book + standalone doc) and overwrites u1's shared collection in place
	extraBook, _ := kbMgr.CreateBookInCollectionFor("admin_u2", impCol.ID, "动态规划专题", "Admin", "", "新增书籍", nil)
	if _, err := kbMgr.CreateDocInCollectionFor("admin_u2", impCol.ID, extraBook.ID, "", "dp.md", "状态转移方程", "# DP\n新章节", nil, "admin_u2"); err != nil {
		t.Fatalf("add chapter in admin collection: %v", err)
	}
	updatedTitle := "算法体系合集（管理员修订版）"
	overwritten, err := sm.UpdateOwnedItemWithOptions(sharedCol.ID, "admin_u2", UpdateOwnedShareInput{
		Title:              &updatedTitle,
		SourceCollectionID: impCol.ID,
	}, CreateOptions{AutoApprove: true, IsAdmin: true, ReviewerName: "顶级管理员直通免审"})
	if err != nil {
		t.Fatalf("Admin overwrite non-owned collection failed: %v", err)
	}
	if overwritten.Status != StatusApproved || overwritten.Title != updatedTitle || overwritten.BookCount != 2 || overwritten.ChapterCount != 4 {
		t.Fatalf("unexpected overwritten collection result: %+v", overwritten)
	}

	// 6. Admin can even structurally convert a user's single doc share into a multi-chapter book share!
	userDocShare, err := sm.CreateDocWithOptions("u1", "Alice", CreateDocInput{
		Title:   "单篇笔记",
		Content: "# 原单篇\n内容",
	}, CreateOptions{AutoApprove: true})
	if err != nil {
		t.Fatalf("CreateDocWithOptions: %v", err)
	}
	newKind := KindBook
	convertedTitle := "升级为书籍"
	converted, err := sm.UpdateOwnedItemWithOptions(userDocShare.ID, "admin_u2", UpdateOwnedShareInput{
		Kind:  &newKind,
		Title: &convertedTitle,
		Chapters: []ShareChapter{
			{Title: "第一章", Content: "# 第一章\n重构后"},
			{Title: "第二章", Content: "# 第二章\n补充结构"},
		},
	}, CreateOptions{AutoApprove: true, IsAdmin: true})
	if err != nil {
		t.Fatalf("Admin structural conversion doc->book failed: %v", err)
	}
	if converted.Kind != KindBook || converted.ChapterCount != 2 || converted.BookMeta == nil || len(converted.BookMeta.Chapters) != 2 {
		t.Fatalf("expected converted book with 2 chapters, got %+v", converted)
	}
}
