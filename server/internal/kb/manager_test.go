package kb

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

func TestKBHumanInTheLoopProposals(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	mgr, err := NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}

	// Book proposal (create -> approve -> update -> delete)
	bookPayload, _ := json.Marshal(BookProposalPayload{
		Title:       "自动控制原理",
		Author:      "Logos",
		Cover:       "astral-cobalt",
		Description: "信号流图与方框图推导",
	})
	bProp, err := mgr.CreateProposal("sess1", "", "book_create", "自动控制原理", "自动控制原理", "新建工程书籍", string(bookPayload))
	if err != nil {
		t.Fatalf("CreateProposal book_create: %v", err)
	}
	if _, _, err := mgr.ApproveProposal(bProp.ID, nil, "ok"); err != nil {
		t.Fatalf("ApproveProposal book_create: %v", err)
	}
	book, err := mgr.GetBook("自动控制原理")
	if err != nil {
		t.Fatalf("expected created book, got %v", err)
	}

	// Proposal to create doc inside book MUST NOT create the doc yet
	metaPath, _ := json.Marshal(map[string]string{"book_id": book.ID, "path": "麦克斯韦.md"})
	prop, err := mgr.CreateProposal("sess1", "", "create", string(metaPath), "麦克斯韦方程组", "整理笔记", "# 麦克斯韦方程组\n\n$$\\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}$$")
	if err != nil {
		t.Fatalf("CreateProposal create: %v", err)
	}
	if _, err := mgr.Get(book.Slug + "/麦克斯韦.md"); err == nil {
		t.Fatalf("document must not exist before user approval")
	}

	// Approve proposal -> document exists inside book and is searchable via CJK + LaTeX
	approved, doc, err := mgr.ApproveProposal(prop.ID, nil, "ok")
	if err != nil {
		t.Fatalf("ApproveProposal: %v", err)
	}
	if approved.Status != "approved" || doc == nil || doc.BookID != book.ID {
		t.Fatalf("expected approved doc in book, got status=%s doc=%+v", approved.Status, doc)
	}
	hits, err := mgr.Search("麦克斯韦", 10)
	if err != nil || len(hits) == 0 {
		t.Fatalf("expected CJK search hit for 麦克斯韦, err=%v len=%d", err, len(hits))
	}

	// Reject update proposal -> document remains unchanged
	updProp, err := mgr.CreateProposal("sess1", "", "update", doc.ID, doc.Title, "尝试覆盖", "# 被拒绝的修改")
	if err != nil {
		t.Fatalf("CreateProposal update: %v", err)
	}
	rej, err := mgr.RejectProposal(updProp.ID, "不要覆盖")
	if err != nil || rej.Status != "rejected" {
		t.Fatalf("RejectProposal failed: %v", err)
	}
	after, err := mgr.Get(doc.ID)
	if err != nil || after.Content == "# 被拒绝的修改" {
		t.Fatalf("rejected update mutated document")
	}

	// Approve delete proposal -> document deleted
	delProp, err := mgr.CreateProposal("sess1", "", "delete", doc.ID, doc.Title, "清理测试", "")
	if err != nil {
		t.Fatalf("CreateProposal delete: %v", err)
	}
	if _, _, err := mgr.ApproveProposal(delProp.ID, nil, ""); err != nil {
		t.Fatalf("ApproveProposal delete: %v", err)
	}
	if _, err := mgr.Get(doc.ID); err != ErrNotFound {
		t.Fatalf("expected ErrNotFound after delete approval, got %v", err)
	}
}

func TestGroupsSortingOneTimeSeedAndRollback(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	mgr, err := NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}

	// Delete all seeded books and docs, then recreate NewManager -> deleted notes must NEVER respawn (#2)
	seededDocs, _ := mgr.List()
	for _, d := range seededDocs {
		if err := mgr.Delete(d.ID); err != nil {
			t.Fatalf("Delete seeded doc: %v", err)
		}
	}
	seededBooks, _ := mgr.ListBooks()
	for _, b := range seededBooks {
		_ = mgr.DeleteBook(b.ID, true)
	}
	mgr2, err := NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("re-open NewManager: %v", err)
	}
	afterDocs, _ := mgr2.List()
	if len(afterDocs) != 0 {
		t.Fatalf("expected 0 docs after deleting starter notes and restarting, got %d", len(afterDocs))
	}

	// Create book + docs in groups + test reorder (#1 & #18)
	b, err := mgr2.CreateBook("信号与系统", "Logos", "obsidian-gold", "教材笔记", nil)
	if err != nil {
		t.Fatalf("CreateBook: %v", err)
	}
	d1, err := mgr2.CreateDocFor("", b.ID, "第一章", "ch1.md", "A 卷积定理", "原文内容", nil, "user")
	if err != nil {
		t.Fatalf("CreateDocFor d1: %v", err)
	}
	d2, err := mgr2.CreateDocFor("", b.ID, "第二章", "ch2.md", "B 拉普拉斯", "内容二", nil, "user")
	if err != nil {
		t.Fatalf("CreateDocFor d2: %v", err)
	}
	if d1.GroupName != "第一章" {
		t.Fatalf("expected group 第一章, got %q", d1.GroupName)
	}
	if err := mgr2.ReorderBookDocsFor("", b.ID, []string{d2.ID, d1.ID}, "manual"); err != nil {
		t.Fatalf("ReorderBookDocsFor: %v", err)
	}
	_, ordered, err := mgr2.ListBookDocsOrdered("", b.ID)
	if err != nil || len(ordered) != 2 || ordered[0].ID != d2.ID {
		t.Fatalf("expected manual order d2 first, got %+v err=%v", ordered, err)
	}

	// Mutate d1 then roll back to snapshot (#10)
	snap := *d1
	if _, err := mgr2.Update(d1.ID, b.ID, d1.Path, d1.Title, "被中断修改的半截内容", nil, "assistant", "partial"); err != nil {
		t.Fatalf("Update d1: %v", err)
	}
	restored, err := mgr2.RestoreDocSnapshotFor("", snap)
	if err != nil || restored.Content != "原文内容" {
		t.Fatalf("RestoreDocSnapshotFor failed: err=%v restored=%+v", err, restored)
	}

	// Verify custom image cover validation (raster data URI allowed, SVG/JS rejected)
	tinyJPEG := "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/"
	coverBook, err := mgr2.CreateBook("地震波传播", "Logos", tinyJPEG, "带图像封面", nil)
	if err != nil || coverBook.Cover != tinyJPEG {
		t.Fatalf("CreateBook with custom image cover failed: err=%v book=%+v", err, coverBook)
	}
	if _, err := mgr2.UpdateBook(coverBook.ID, "地震波传播", "Logos", "javascript:alert(1)", "", nil); err == nil {
		t.Fatalf("expected UpdateBook to reject unsafe javascript: cover")
	}
}

func TestBatchMoveRenameDeleteAndMoveProposal(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	mgr, err := NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}

	bSrc, err := mgr.CreateBookFor("u1", "物理笔记", "Logos", "", "", nil)
	if err != nil {
		t.Fatalf("CreateBook bSrc: %v", err)
	}
	bDst, err := mgr.CreateBookFor("u1", "高等数学", "Logos", "", "", nil)
	if err != nil {
		t.Fatalf("CreateBook bDst: %v", err)
	}

	d1, err := mgr.CreateDocFor("u1", bSrc.ID, "力学", "物理学/牛顿定律.md", "牛顿定律", "# 牛顿定律\n\n$F=ma$", nil, "user")
	if err != nil {
		t.Fatalf("CreateDoc d1: %v", err)
	}
	d2, err := mgr.CreateDocFor("u1", bSrc.ID, "力学", "物理学/能量守恒.md", "能量守恒", "# 能量守恒\n\n$E_k + E_p = C$", nil, "user")
	if err != nil {
		t.Fatalf("CreateDoc d2: %v", err)
	}

	// 1. Batch move d1 + d2 to bDst with new group
	moved, err := mgr.BatchMoveDocsFor("u1", []string{d1.ID, d2.ID}, bDst.ID, "微积分")
	if err != nil || len(moved) != 2 {
		t.Fatalf("BatchMoveDocsFor failed: err=%v moved=%d", err, len(moved))
	}
	for _, doc := range moved {
		if doc.BookID != bDst.ID || doc.GroupName != "微积分" {
			t.Fatalf("unexpected moved metadata: %+v", doc)
		}
		if filepath.Dir(filepath.FromSlash(doc.Path)) != bDst.Slug {
			t.Fatalf("expected vault path under %s, got %s", bDst.Slug, doc.Path)
		}
	}
	vaultDir, _, _ := cfg.UserDirs("u1")
	if _, statErr := os.Stat(filepath.Join(vaultDir, filepath.FromSlash(d1.Path))); !os.IsNotExist(statErr) {
		t.Fatalf("expected old disk file %s removed after move", d1.Path)
	}

	// 2. Batch rename d1 cleanly (syncs H1 + Title + filename)
	renamed, err := mgr.BatchRenameDocsFor("u1", []BatchRenameItem{{ID: d1.ID, Title: "牛顿第二定律"}})
	if err != nil || len(renamed) != 1 {
		t.Fatalf("BatchRenameDocsFor failed: err=%v", err)
	}
	if renamed[0].Title != "牛顿第二定律" || filepath.Base(renamed[0].Path) != "牛顿第二定律.md" {
		t.Fatalf("expected unified title/path rename, got %+v", renamed[0])
	}
	if gotH1 := inferTitle(renamed[0].Path, renamed[0].Content); gotH1 != "牛顿第二定律" {
		t.Fatalf("expected H1 updated to 牛顿第二定律, got %q", gotH1)
	}

	// 3. Batch move proposal (approve moving d1, d2 out to standalone)
	mpBytes, _ := json.Marshal(MoveProposalPayload{Items: []MoveDocProposalItem{
		{DocID: d1.ID, BookID: "", GroupName: ""},
		{DocID: d2.ID, BookID: "", GroupName: ""},
	}})
	prop, err := mgr.CreateProposalFor("u1", "s1", "", "batch_move", d1.ID, "", "整理独立笔记", string(mpBytes))
	if err != nil {
		t.Fatalf("CreateProposalFor batch_move failed: %v", err)
	}
	if _, _, err := mgr.ApproveProposalFor("u1", prop.ID, nil, "ok"); err != nil {
		t.Fatalf("ApproveProposalFor batch_move failed: %v", err)
	}
	afterD1, _ := mgr.GetFor("u1", d1.ID)
	afterD2, _ := mgr.GetFor("u1", d2.ID)
	if afterD1.BookID != "" || afterD2.BookID != "" {
		t.Fatalf("expected standalone docs after approved batch_move: %+v %+v", afterD1, afterD2)
	}

	// 4. Archive & unarchive lifecycle for books and documents
	archDoc, err := mgr.SetDocArchivedFor("u1", d1.ID, true)
	if err != nil || !archDoc.Archived || archDoc.ArchivedAt == "" {
		t.Fatalf("SetDocArchivedFor(true) failed: doc=%+v err=%v", archDoc, err)
	}
	// Archived document cannot be read via active accessor or modified until unarchived
	if _, aErr := mgr.GetActiveFor("u1", d1.ID); !errors.Is(aErr, ErrArchived) {
		t.Fatalf("expected ErrArchived on GetActiveFor archived doc, got %v", aErr)
	}
	if _, uErr := mgr.UpdateDocFor("u1", d1.ID, "__KEEP__", "__KEEP__", "", d1.Title, d1.Content+"\n补充段落", d1.Tags, "user", "test"); !errors.Is(uErr, ErrArchived) {
		t.Fatalf("expected ErrArchived on UpdateDocFor archived doc, got %v", uErr)
	}
	// Default filtered search hides archived docs unless includeArchived=true
	activeOnly, err := mgr.SearchForFiltered("u1", "", 20, false)
	if err != nil {
		t.Fatalf("SearchForFiltered failed: %v", err)
	}
	for _, item := range activeOnly {
		if item.ID == d1.ID {
			t.Fatalf("expected archived doc hidden from default active list")
		}
	}
	if _, err := mgr.SetDocArchivedFor("u1", d1.ID, false); err != nil {
		t.Fatalf("SetDocArchivedFor(false) failed: %v", err)
	}
	if _, err := mgr.UpdateDocFor("u1", d1.ID, "__KEEP__", "__KEEP__", "", d1.Title, d1.Content+"\n恢复后可编辑", d1.Tags, "user", "test"); err != nil {
		t.Fatalf("expected UpdateDocFor to succeed after unarchive, got %v", err)
	}

	// Archiving parent book also locks docs inside the book until the book is unarchived
	dInBook, _ := mgr.CreateDocFor("u1", bDst.ID, "", "locked-in-book.md", "随书锁定测试", "内容", nil, "u1")
	archBook, err := mgr.SetBookArchivedFor("u1", bDst.ID, true)
	if err != nil || !archBook.Archived {
		t.Fatalf("SetBookArchivedFor(true) failed: book=%+v err=%v", archBook, err)
	}
	if _, bErr := mgr.GetActiveBookFor("u1", bDst.ID); !errors.Is(bErr, ErrArchived) {
		t.Fatalf("expected ErrArchived on archived book, got %v", bErr)
	}
	if dInBook != nil {
		if _, daErr := mgr.GetActiveFor("u1", dInBook.ID); !errors.Is(daErr, ErrArchived) {
			t.Fatalf("expected ErrArchived on doc inside archived book, got %v", daErr)
		}
	}
	if _, err := mgr.SetBookArchivedFor("u1", bDst.ID, false); err != nil {
		t.Fatalf("SetBookArchivedFor(false) failed: %v", err)
	}
	if dInBook != nil {
		if _, daErr := mgr.GetActiveFor("u1", dInBook.ID); daErr != nil {
			t.Fatalf("expected doc inside unarchived book to be accessible, got %v", daErr)
		}
		_ = mgr.DeleteFor("u1", dInBook.ID)
	}

	// 5. Batch delete docs & books
	if n, err := mgr.BatchDeleteDocsFor("u1", []string{d1.ID, d2.ID}); err != nil || n != 2 {
		t.Fatalf("BatchDeleteDocsFor failed: n=%d err=%v", n, err)
	}
	if n, err := mgr.BatchDeleteBooksFor("u1", []string{bSrc.ID, bDst.ID}, false); err != nil || n != 2 {
		t.Fatalf("BatchDeleteBooksFor failed: n=%d err=%v", n, err)
	}
}
