package share_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"logos-server/internal/ai"
	"logos-server/internal/api"
	"logos-server/internal/auth"
	"logos-server/internal/monitor"
	"logos-server/internal/share"
	"logos-server/internal/tools"
)

func TestShareCommentsLifecycleAndMarkdownPreservation(t *testing.T) {
	_, store, _, _, mgr := setupShareTestEnv(t)
	seedTestUser(t, store, "u1", "Alice", auth.DefaultQuotaBytes)
	seedTestUser(t, store, "u2", "Bob", auth.DefaultQuotaBytes)
	seedTestUser(t, store, "u3", "Charlie", auth.DefaultQuotaBytes)

	pendingDoc, err := mgr.CreateDoc("u1", "Alice", share.CreateDocInput{
		Title:   "待审文档",
		Content: "# Hello",
	})
	if err != nil {
		t.Fatalf("CreateDoc pending: %v", err)
	}
	if _, err := mgr.ListComments(pendingDoc.ID, "u2"); !errors.Is(err, share.ErrForbidden) {
		t.Fatalf("expected ErrForbidden listing comments of pending doc, got %v", err)
	}
	if _, _, err := mgr.AddComment(pendingDoc.ID, "u2", "Bob", "nice", -1); !errors.Is(err, share.ErrForbidden) {
		t.Fatalf("expected ErrForbidden commenting on pending doc, got %v", err)
	}

	approvedDoc, err := mgr.CreateDocWithOptions("u1", "Alice", share.CreateDocInput{
		Title:   "地质剖面讨论稿",
		Content: "# 地质图分析\n\n$$a^2 + b^2 = c^2$$",
	}, share.CreateOptions{AutoApprove: true, ReviewerName: "自动"})
	if err != nil {
		t.Fatalf("CreateDoc approved: %v", err)
	}

	mdComment := "## 产状复核\n\n- 倾向：$178^\\circ$\n- 倾角：$\\angle 26^\\circ$\n\n```mathplot\nx = np.linspace(0, 10, 50)\ny = np.sin(x)\n```"
	c1, itemMeta, err := mgr.AddComment(approvedDoc.ID, "u2", "Bob", mdComment, -1)
	if err != nil {
		t.Fatalf("AddComment u2: %v", err)
	}
	if itemMeta == nil || itemMeta.ID != approvedDoc.ID {
		t.Fatalf("unexpected share metadata: %+v", itemMeta)
	}
	if c1.Content != mdComment {
		t.Fatalf("expected markdown comment verbatim, got %q", c1.Content)
	}

	if _, _, err := mgr.AddComment(approvedDoc.ID, "u2", "Bob", "   \n  ", -1); !errors.Is(err, share.ErrInvalid) {
		t.Fatalf("expected ErrInvalid for blank comment, got %v", err)
	}
	tooLong := strings.Repeat("x", share.MaxShareCommentBytes+1)
	if _, _, err := mgr.AddComment(approvedDoc.ID, "u2", "Bob", tooLong, -1); !errors.Is(err, share.ErrTooLarge) {
		t.Fatalf("expected ErrTooLarge for >64KB comment, got %v", err)
	}

	c2, _, err := mgr.AddComment(approvedDoc.ID, "u3", "Charlie", "赞同该计算结论。", -1)
	if err != nil {
		t.Fatalf("AddComment u3: %v", err)
	}

	comments, err := mgr.ListComments(approvedDoc.ID, "")
	if err != nil {
		t.Fatalf("ListComments public: %v", err)
	}
	if len(comments) != 2 || comments[0].ID != c1.ID || comments[1].ID != c2.ID {
		t.Fatalf("unexpected comments list: %+v", comments)
	}

	gotItem, err := mgr.GetItem(approvedDoc.ID, "", true)
	if err != nil || gotItem.CommentCount != 2 {
		t.Fatalf("expected CommentCount=2 on GetItem, got item=%+v err=%v", gotItem, err)
	}
	listed, err := mgr.ListItems(share.ListFilter{Limit: 10})
	if err != nil || len(listed) == 0 || listed[0].CommentCount != 2 {
		t.Fatalf("expected CommentCount=2 on ListItems, got listed=%+v err=%v", listed, err)
	}

	if err := mgr.DeleteComment(approvedDoc.ID, c1.ID, "u3", false); !errors.Is(err, share.ErrForbidden) {
		t.Fatalf("expected ErrForbidden for third party delete, got %v", err)
	}
	if err := mgr.DeleteComment(approvedDoc.ID, c2.ID, "u1", false); err != nil {
		t.Fatalf("expected owner delete to succeed: %v", err)
	}
	if err := mgr.DeleteComment(approvedDoc.ID, c1.ID, "u2", false); err != nil {
		t.Fatalf("expected author delete to succeed: %v", err)
	}

	if _, _, err := mgr.AddComment(approvedDoc.ID, "u2", "Bob", "before delete", -1); err != nil {
		t.Fatalf("AddComment before delete: %v", err)
	}
	if err := mgr.DeleteItem(approvedDoc.ID, "u1", false); err != nil {
		t.Fatalf("DeleteItem: %v", err)
	}
	var leftover int
	if err := store.DB.QueryRow(`SELECT COUNT(*) FROM share_comments WHERE share_id = ?`, approvedDoc.ID).Scan(&leftover); err != nil || leftover != 0 {
		t.Fatalf("expected 0 cascaded comments left, got %d (err=%v)", leftover, err)
	}
}

func TestShareCommentsHTTPEndpoints(t *testing.T) {
	cfg, store, authSvc, kbMgr, shareMgr := setupShareTestEnv(t)
	seedTestUser(t, store, "u1", "Alice", auth.DefaultQuotaBytes)
	seedTestUser(t, store, "u2", "Bob", auth.DefaultQuotaBytes)
	doc, err := shareMgr.CreateDocWithOptions("u1", "Alice", share.CreateDocInput{
		Title:   "公开文档",
		Content: "# 正文",
	}, share.CreateOptions{AutoApprove: true, ReviewerName: "自动"})
	if err != nil {
		t.Fatalf("CreateDoc: %v", err)
	}

	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	pyWorker := tools.NewPyWorker(cfg)
	pdfExp := tools.NewPDFExporter(cfg, nil, pyWorker)
	bus := api.NewBroadcaster()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	ctrl := monitor.StartHolosReporter(ctx, cfg, store, api.CurrentAppVersion, nil)

	srv := api.NewServer(cfg, authSvc, kbMgr, shareMgr, ctrl, reg, asst, pyWorker, pdfExp, bus, "")
	handler := srv.Handler()

	bobTok := authSvc.IssueToken("u2")
	body, _ := json.Marshal(map[string]any{
		"content": "支持 **Markdown** 与公式 $E=mc^2$",
	})
	if cfg.Snapshot().CloudMode {
		reqAnon := httptest.NewRequest(http.MethodPost, "/api/share/items/"+doc.ID+"/comments", bytes.NewReader(body))
		reqAnon.Header.Set("Content-Type", "application/json")
		rrAnon := httptest.NewRecorder()
		handler.ServeHTTP(rrAnon, reqAnon)
		if rrAnon.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401 when unauthenticated in CloudMode, got %d", rrAnon.Code)
		}
	}

	req := httptest.NewRequest(http.MethodPost, "/api/share/items/"+doc.ID+"/comments", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+bobTok)
	rr := httptest.NewRecorder()
	handler.ServeHTTP(rr, req)
	if rr.Code != http.StatusCreated {
		t.Fatalf("expected 201 on POST comment, got %d body=%s", rr.Code, rr.Body.String())
	}
	var postResp struct {
		OK      bool               `json:"ok"`
		Comment share.ShareComment `json:"comment"`
	}
	if err := json.Unmarshal(rr.Body.Bytes(), &postResp); err != nil || !postResp.OK || postResp.Comment.AuthorID != "u2" {
		t.Fatalf("unexpected POST comment response: %s", rr.Body.String())
	}

	reqGet := httptest.NewRequest(http.MethodGet, "/api/share/items/"+doc.ID+"/comments", nil)
	rrGet := httptest.NewRecorder()
	handler.ServeHTTP(rrGet, reqGet)
	if rrGet.Code != http.StatusOK {
		t.Fatalf("expected 200 on GET comments, got %d body=%s", rrGet.Code, rrGet.Body.String())
	}
	var getResp struct {
		OK       bool                 `json:"ok"`
		Comments []share.ShareComment `json:"comments"`
	}
	if err := json.Unmarshal(rrGet.Body.Bytes(), &getResp); err != nil || len(getResp.Comments) != 1 || !strings.Contains(getResp.Comments[0].Content, "$E=mc^2$") {
		t.Fatalf("unexpected GET comments response: %s", rrGet.Body.String())
	}

	aliceTok := authSvc.IssueToken("u1")
	reqDel := httptest.NewRequest(http.MethodDelete, "/api/share/items/"+doc.ID+"/comments/"+postResp.Comment.ID, nil)
	reqDel.Header.Set("Authorization", "Bearer "+aliceTok)
	rrDel := httptest.NewRecorder()
	handler.ServeHTTP(rrDel, reqDel)
	if rrDel.Code != http.StatusOK {
		t.Fatalf("expected 200 on DELETE comment, got %d body=%s", rrDel.Code, rrDel.Body.String())
	}
}
