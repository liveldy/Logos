package kb

import (
	"encoding/json"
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
