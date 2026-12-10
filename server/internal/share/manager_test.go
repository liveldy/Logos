package share_test

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"logos-server/internal/ai"
	"logos-server/internal/api"
	"logos-server/internal/audit"
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/monitor"
	"logos-server/internal/share"
	"logos-server/internal/tools"
)

func setupShareTestEnv(t *testing.T) (*config.Config, *db.Store, *auth.Service, *kb.Manager, *share.Manager) {
	t.Helper()
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", filepath.Join(tmp, "data"))
	t.Setenv("LOGOS_VAULT_DIR", filepath.Join(tmp, "vault"))
	t.Setenv("LOGOS_UPLOADS_DIR", filepath.Join(tmp, "uploads"))
	t.Setenv("LOGOS_ARTIFACTS_DIR", filepath.Join(tmp, "artifacts"))
	t.Setenv("LOGOS_SHARES_DIR", filepath.Join(tmp, "shares"))
	t.Setenv("LOGOS_DOWNLOADS_DIR", filepath.Join(tmp, "downloads"))
	t.Setenv("HOLOS_CALLBACK_TOKEN", "test_holos_cb_secret")

	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(cfg.Snapshot().DataDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })

	authSvc, err := auth.NewService(cfg, store)
	if err != nil {
		t.Fatalf("auth.NewService: %v", err)
	}
	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	kbMgr.SetQuotaChecker(authSvc.CheckQuota)
	shareMgr := share.NewManager(store, cfg, kbMgr, authSvc, nil)
	return cfg, store, authSvc, kbMgr, shareMgr
}

func seedTestUser(t *testing.T, store *db.Store, id, name string, quota int64) {
	t.Helper()
	_, err := store.DB.Exec(`
		INSERT INTO users (id, holos_sub, username, display_name, email, password_hash, quota_bytes, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, 'test_hash', ?, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
	`, id, "sub_"+id, name, name, id+"@example.com", quota)
	if err != nil {
		t.Fatalf("seedTestUser(%s): %v", id, err)
	}
}

func TestShare32MBSizeLimitAndAssetSnapshot(t *testing.T) {
	cfg, store, _, _, mgr := setupShareTestEnv(t)
	seedTestUser(t, store, "u1", "Alice", auth.DefaultQuotaBytes)

	// Image exceeding 32MB must fail with ErrTooLarge
	tooBig := make([]byte, share.MaxShareBytes+1)
	if _, err := mgr.CreateImage("u1", "Alice", "Big", "", nil, "big.png", "image/png", tooBig); err != share.ErrTooLarge {
		t.Fatalf("expected ErrTooLarge for >32MB image, got %v", err)
	}

	// Markdown exceeding 32MB must fail
	hugeMD := strings.Repeat("a", int(share.MaxShareBytes)+10)
	if _, err := mgr.CreateDoc("u1", "Alice", share.CreateDocInput{Title: "Huge", Content: hugeMD}); err != share.ErrTooLarge {
		t.Fatalf("expected ErrTooLarge for >32MB doc, got %v", err)
	}

	// Valid document referencing user artifact must snapshot asset and rewrite URL
	_, _, artDir := cfg.UserDirs("u1")
	_ = os.MkdirAll(artDir, 0o755)
	_ = os.WriteFile(filepath.Join(artDir, "chart.svg"), []byte(`<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>`), 0o644)

	item, err := mgr.CreateDoc("u1", "Alice", share.CreateDocInput{
		Title:       "向量分析",
		Description: "含矢量插图",
		Tags:        []string{"数学", "几何"},
		Content:     "# 向量分析\n\n![chart](/artifacts/u1/chart.svg)\n",
	})
	if err != nil {
		t.Fatalf("CreateDoc failed: %v", err)
	}
	if !strings.Contains(item.Content, "/api/share/items/"+item.ID+"/assets/chart.svg") {
		t.Fatalf("expected snapshotted share asset URL in content, got: %s", item.Content)
	}
	if _, err := mgr.ResolveAsset(item.ID, "u1", "chart.svg"); err != nil {
		t.Fatalf("ResolveAsset failed: %v", err)
	}
}

func TestShareGuestVisibilityModerationAndZip(t *testing.T) {
	_, store, _, kbMgr, mgr := setupShareTestEnv(t)
	seedTestUser(t, store, "u1", "Alice", auth.DefaultQuotaBytes)

	book, err := kbMgr.CreateBookFor("u1", "微积分讲义", "Alice", "cobalt", "核心讲义", []string{"微积分"})
	if err != nil {
		t.Fatalf("CreateBookFor: %v", err)
	}
	if _, err := kbMgr.CreateDocFor("u1", book.ID, "第一章", "01.md", "极限定义", "# 极限\n\n$\\lim_{x\\to 0}\\frac{\\sin x}{x}=1$", nil, "Alice"); err != nil {
		t.Fatalf("CreateDocFor: %v", err)
	}

	sharedBook, err := mgr.CreateBook("u1", "Alice", share.CreateBookInput{SourceBookID: book.ID})
	if err != nil {
		t.Fatalf("CreateBook share: %v", err)
	}
	if sharedBook.Status != share.StatusPending {
		t.Fatalf("expected initial status pending, got %s", sharedBook.Status)
	}

	// Guest cannot list or get pending item
	guestList, err := mgr.ListItems(share.ListFilter{ViewerID: ""})
	if err != nil {
		t.Fatalf("ListItems guest: %v", err)
	}
	if len(guestList) != 0 {
		t.Fatalf("expected 0 items visible to guest while pending, got %d", len(guestList))
	}
	if _, err := mgr.GetItem(sharedBook.ID, "", true); err != share.ErrForbidden {
		t.Fatalf("expected ErrForbidden for guest accessing pending share, got %v", err)
	}

	// Author sees it in MineOnly
	mineList, err := mgr.ListItems(share.ListFilter{ViewerID: "u1", MineOnly: true})
	if err != nil || len(mineList) != 1 {
		t.Fatalf("expected author MineOnly count=1, got %d (err=%v)", len(mineList), err)
	}

	// Holos panels reflect pending queue, published list & rejected list
	panels, stats := mgr.BuildHolosPanels()
	if stats.Pending != 1 || len(panels) != 3 || len(panels[0].Items) != 1 {
		t.Fatalf("unexpected Holos panel state: stats=%+v panels=%+v", stats, panels)
	}

	// Moderate -> approve
	msg, err := mgr.ApplyHolosAction("share_pending", "approve_share", sharedBook.ID, "", "adm1", "HolosAdmin")
	if err != nil || !strings.Contains(msg, "已通过") {
		t.Fatalf("approve_share failed: msg=%q err=%v", msg, err)
	}

	// Now guest can browse & download zip
	guestList, err = mgr.ListItems(share.ListFilter{ViewerID: ""})
	if err != nil || len(guestList) != 1 {
		t.Fatalf("expected 1 approved item for guest, got %d (err=%v)", len(guestList), err)
	}
	zipRaw, fname, mime, _, err := mgr.BuildDownloadPayload(sharedBook.ID, "")
	if err != nil || !strings.HasSuffix(fname, ".zip") || mime != "application/zip" {
		t.Fatalf("BuildDownloadPayload book zip failed: fname=%s mime=%s err=%v", fname, mime, err)
	}
	zr, err := zip.NewReader(bytes.NewReader(zipRaw), int64(len(zipRaw)))
	if err != nil || len(zr.File) < 2 {
		t.Fatalf("invalid exported book zip: files=%d err=%v", len(zr.File), err)
	}

	// Reject / takedown via Holos hides it again
	if _, err := mgr.ApplyHolosAction("share_published", "reject_share", sharedBook.ID, "需要补充参考资料", "adm1", "HolosAdmin"); err != nil {
		t.Fatalf("reject_share failed: %v", err)
	}
	itemAfter, err := mgr.GetItem(sharedBook.ID, "u1", false)
	if err != nil || itemAfter.Status != share.StatusRejected || itemAfter.ReviewNote != "需要补充参考资料" {
		t.Fatalf("unexpected rejected item state: %+v err=%v", itemAfter, err)
	}
	if _, err := mgr.GetItem(sharedBook.ID, "", false); err != share.ErrForbidden {
		t.Fatalf("expected guest blocked after rejection, got %v", err)
	}
}

func TestImportShareToCloudKBAndHolosHTTP(t *testing.T) {
	cfg, store, authSvc, kbMgr, mgr := setupShareTestEnv(t)
	seedTestUser(t, store, "u1", "Alice", auth.DefaultQuotaBytes)
	seedTestUser(t, store, "u2", "Bob", auth.DefaultQuotaBytes)
	seedTestUser(t, store, "u3_tight", "Tiny", 8) // only 8 bytes quota

	_, _, artDir := cfg.UserDirs("u1")
	_ = os.MkdirAll(artDir, 0o755)
	_ = os.WriteFile(filepath.Join(artDir, "diagram.png"), []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01, 0x02}, 0o644)

	docShare, err := mgr.CreateDoc("u1", "Alice", share.CreateDocInput{
		Title:   "信号框图笔记",
		Content: "# 信号框图\n\n![diagram](/artifacts/u1/diagram.png)\n",
	})
	if err != nil {
		t.Fatalf("CreateDoc: %v", err)
	}

	// Exercise HTTP POST /api/holos/actions with callback token verification
	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	pyWorker := tools.NewPyWorker(cfg)
	pdfExp := tools.NewPDFExporter(cfg, nil, pyWorker)
	bus := api.NewBroadcaster()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	ctrl := monitor.StartHolosReporter(ctx, cfg, store, api.CurrentAppVersion, nil)
	srv := api.NewServer(cfg, authSvc, kbMgr, mgr, ctrl, reg, asst, pyWorker, pdfExp, bus, "")
	handler := srv.Handler()

	// Unauthorized callback must fail 401
	bodyBad, _ := json.Marshal(map[string]any{"panel_id": "share_pending", "action_id": "approve_share", "item_id": docShare.ID})
	reqBad := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(bodyBad))
	reqBad.Header.Set("Content-Type", "application/json")
	reqBad.Header.Set("X-Holos-Callback-Token", "wrong_token")
	rrBad := httptest.NewRecorder()
	handler.ServeHTTP(rrBad, reqBad)
	if rrBad.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for wrong callback token, got %d", rrBad.Code)
	}

	// Valid callback approves item
	reqOK := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(bodyBad))
	reqOK.Header.Set("Content-Type", "application/json")
	reqOK.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	reqOK.Header.Set("X-Holos-Actor-Id", "admin_1")
	reqOK.Header.Set("X-Holos-Actor-Name", "系统管理员")
	rrOK := httptest.NewRecorder()
	handler.ServeHTTP(rrOK, reqOK)
	if rrOK.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid callback token, got %d (%s)", rrOK.Code, rrOK.Body.String())
	}

	// Tight-quota user cannot import
	if _, err := mgr.ImportToCloudKB(docShare.ID, "u3_tight"); err == nil {
		t.Fatalf("expected quota rejection for u3_tight")
	}

	// Bob imports approved doc cleanly with remapped /artifacts/u2/...
	res, err := mgr.ImportToCloudKB(docShare.ID, "u2")
	if err != nil {
		t.Fatalf("ImportToCloudKB for u2 failed: %v", err)
	}
	importedDoc, ok := res["doc"].(*kb.Document)
	if !ok || !strings.Contains(importedDoc.Content, "/artifacts/u2/share_") {
		t.Fatalf("expected remapped artifact URL for u2, got: %+v", res["doc"])
	}

	// Test Share API Upload (auto-approved without moderation) & Holos Edit Callbacks
	apiTok := mgr.EnsureShareAPIToken()
	if apiTok == "" {
		t.Fatalf("expected non-empty EnsureShareAPIToken")
	}

	// 1. Unauthorized upload rejected
	docJSON, _ := json.Marshal(map[string]any{
		"kind":        "doc",
		"title":       "API 免审测试文档",
		"author_name": "自动化系统",
		"description": "无需审核直接发布",
		"tags":        []string{"API", "测试"},
		"content":     "# 初始内容\n\n$E=mc^2$",
	})
	reqUnauth := httptest.NewRequest(http.MethodPost, "/api/share/upload", bytes.NewReader(docJSON))
	reqUnauth.Header.Set("Content-Type", "application/json")
	rrUnauth := httptest.NewRecorder()
	handler.ServeHTTP(rrUnauth, reqUnauth)
	if rrUnauth.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without share api token, got %d", rrUnauth.Code)
	}

	// 2. Authorized JSON doc upload succeeds and is immediately approved
	reqAPI := httptest.NewRequest(http.MethodPost, "/api/share/upload", bytes.NewReader(docJSON))
	reqAPI.Header.Set("Content-Type", "application/json")
	reqAPI.Header.Set("Authorization", "Bearer "+apiTok)
	rrAPI := httptest.NewRecorder()
	handler.ServeHTTP(rrAPI, reqAPI)
	if rrAPI.Code != http.StatusCreated {
		t.Fatalf("expected 201 for valid API upload, got %d (%s)", rrAPI.Code, rrAPI.Body.String())
	}
	var upResp struct {
		OK           bool            `json:"ok"`
		AutoApproved bool            `json:"auto_approved"`
		Item         share.ShareItem `json:"item"`
	}
	if err := json.Unmarshal(rrAPI.Body.Bytes(), &upResp); err != nil || !upResp.AutoApproved || upResp.Item.Status != share.StatusApproved {
		t.Fatalf("expected auto_approved=true and status=approved, got: %s", rrAPI.Body.String())
	}
	// Guest immediately sees API-uploaded item
	if _, err := mgr.GetItem(upResp.Item.ID, "", true); err != nil {
		t.Fatalf("expected guest visible immediately after API upload: %v", err)
	}

	// 3. Multipart .md upload via X-Share-API-Token
	var mpBuf bytes.Buffer
	mw := multipart.NewWriter(&mpBuf)
	_ = mw.WriteField("tags", "API,文档")
	fw, _ := mw.CreateFormFile("file", "guide.md")
	_, _ = fw.Write([]byte("# Multipart 指南\n\n通过 multipart 上传。"))
	_ = mw.Close()
	reqMP := httptest.NewRequest(http.MethodPost, "/api/share/upload", &mpBuf)
	reqMP.Header.Set("Content-Type", mw.FormDataContentType())
	reqMP.Header.Set("X-Share-API-Token", apiTok)
	rrMP := httptest.NewRecorder()
	handler.ServeHTTP(rrMP, reqMP)
	if rrMP.Code != http.StatusCreated {
		t.Fatalf("expected 201 for multipart md upload, got %d (%s)", rrMP.Code, rrMP.Body.String())
	}

	// 4. API image upload (base64 tiny PNG)
	tinyPNG := base64.StdEncoding.EncodeToString([]byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00})
	imgJSON, _ := json.Marshal(map[string]any{"kind": "image", "title": "API 图像", "filename": "tiny.png", "image_base64": tinyPNG})
	reqImg := httptest.NewRequest(http.MethodPost, "/api/share/upload", bytes.NewReader(imgJSON))
	reqImg.Header.Set("Content-Type", "application/json")
	reqImg.Header.Set("X-API-Key", apiTok)
	rrImg := httptest.NewRecorder()
	handler.ServeHTTP(rrImg, reqImg)
	if rrImg.Code != http.StatusCreated {
		t.Fatalf("expected 201 for base64 image API upload, got %d (%s)", rrImg.Code, rrImg.Body.String())
	}

	// 5. Holos get_share + edit_share callback edits doc metadata & content
	getBody, _ := json.Marshal(map[string]any{"panel_id": "share_published", "action_id": "get_share", "item_id": upResp.Item.ID})
	reqGetH := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(getBody))
	reqGetH.Header.Set("Content-Type", "application/json")
	reqGetH.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	rrGetH := httptest.NewRecorder()
	handler.ServeHTTP(rrGetH, reqGetH)
	if rrGetH.Code != http.StatusOK || !strings.Contains(rrGetH.Body.String(), "初始内容") {
		t.Fatalf("expected get_share content in response, got %d (%s)", rrGetH.Code, rrGetH.Body.String())
	}

	editBody, _ := json.Marshal(map[string]any{
		"panel_id":  "share_published",
		"action_id": "edit_share",
		"item_id":   upResp.Item.ID,
		"extra": map[string]any{
			"title":       "Holos 编辑后标题",
			"description": "经由全局监视更新的摘要",
			"author_name": "编辑者",
			"tags":        "API, 已更新",
			"content":     "# 已更新正文\n\n通过 Holos 全局监视编辑回调写入。",
		},
	})
	reqEditH := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(editBody))
	reqEditH.Header.Set("Content-Type", "application/json")
	reqEditH.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	reqEditH.Header.Set("X-Holos-Actor-Name", "超级管理员")
	rrEditH := httptest.NewRecorder()
	handler.ServeHTTP(rrEditH, reqEditH)
	if rrEditH.Code != http.StatusOK {
		t.Fatalf("expected 200 on edit_share callback, got %d (%s)", rrEditH.Code, rrEditH.Body.String())
	}
	editedItem, err := mgr.GetItem(upResp.Item.ID, "", true)
	if err != nil || editedItem.Title != "Holos 编辑后标题" || !strings.Contains(editedItem.Content, "通过 Holos 全局监视编辑回调写入") || len(editedItem.Tags) != 2 {
		t.Fatalf("unexpected edited item state: %+v err=%v", editedItem, err)
	}

	// 6. Holos REST GET /api/holos/shares & PUT /api/holos/shares/{id}
	reqListH := httptest.NewRequest(http.MethodGet, "/api/holos/shares", nil)
	reqListH.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	rrListH := httptest.NewRecorder()
	handler.ServeHTTP(rrListH, reqListH)
	if rrListH.Code != http.StatusOK || !strings.Contains(rrListH.Body.String(), "Holos 编辑后标题") {
		t.Fatalf("expected updated title in GET /api/holos/shares, got %d (%s)", rrListH.Code, rrListH.Body.String())
	}

	putBody, _ := json.Marshal(map[string]any{"description": "REST 回调二次修订"})
	reqPutH := httptest.NewRequest(http.MethodPut, "/api/holos/shares/"+upResp.Item.ID, bytes.NewReader(putBody))
	reqPutH.Header.Set("Content-Type", "application/json")
	reqPutH.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	rrPutH := httptest.NewRecorder()
	handler.ServeHTTP(rrPutH, reqPutH)
	if rrPutH.Code != http.StatusOK || !strings.Contains(rrPutH.Body.String(), "REST 回调二次修订") {
		t.Fatalf("expected PUT /api/holos/shares/{id} update, got %d (%s)", rrPutH.Code, rrPutH.Body.String())
	}

	// 7. Configured ShareAPIToken must survive cfg.Snapshot() and take precedence
	cfg.ShareAPIToken = "configured_env_share_api_token_123"
	if got := cfg.Snapshot().ShareAPIToken; got != cfg.ShareAPIToken {
		t.Fatalf("expected Snapshot ShareAPIToken %q, got %q", cfg.ShareAPIToken, got)
	}
	if got := mgr.EnsureShareAPIToken(); got != cfg.ShareAPIToken {
		t.Fatalf("expected EnsureShareAPIToken %q, got %q", cfg.ShareAPIToken, got)
	}
	if !mgr.VerifyShareAPIToken(cfg.ShareAPIToken) {
		t.Fatalf("expected VerifyShareAPIToken to accept configured token")
	}

	// 8. Bidirectional in-place sync updates:
	//    (a) Original publisher updates an already-published shared doc in place
	//    (b) Subscriber pulls update in place into their imported doc copy (preserving doc ID & history)
	if _, err := mgr.UpdateOwnedItem(docShare.ID, "u2", share.UpdateOwnedShareInput{Title: strPtr("越权修改")}); !errors.Is(err, share.ErrForbidden) {
		t.Fatalf("expected ErrForbidden for non-owner share update, got: %v", err)
	}
	if importedDoc.SourceShareID != docShare.ID || importedDoc.SourceShareUpdatedAt == "" {
		t.Fatalf("expected SourceShareID & SourceShareUpdatedAt stamped on imported doc, got: %+v", importedDoc)
	}
	newTitle := "信号框图（第二版）"
	newDocContent := "# 信号框图 v2\n\n新增梅森增益公式推导。"
	updDocShare, err := mgr.UpdateOwnedItem(docShare.ID, "u1", share.UpdateOwnedShareInput{
		Title:   &newTitle,
		Content: &newDocContent,
	})
	if err != nil {
		t.Fatalf("UpdateOwnedItem doc failed: %v", err)
	}
	if updDocShare.ID != docShare.ID || updDocShare.Status != share.StatusApproved {
		t.Fatalf("expected in-place update keeping ID & approved status, got: %+v", updDocShare)
	}
	syncDocRes, err := mgr.SyncDocFromShare("u2", importedDoc.ID)
	if err != nil {
		t.Fatalf("SyncDocFromShare failed: %v", err)
	}
	syncedDoc, ok := syncDocRes["doc"].(*kb.Document)
	if !ok || syncedDoc.ID != importedDoc.ID || !strings.Contains(syncedDoc.Content, "梅森增益公式") {
		t.Fatalf("expected synced doc updated in place, got: %+v", syncDocRes["doc"])
	}
	vers, _ := kbMgr.ListVersions(importedDoc.ID)
	if len(vers) < 2 {
		t.Fatalf("expected version snapshot saved when syncing doc update, got %d versions", len(vers))
	}

	//    (c) Book custom image cover + owner update + in-place KB book sync preserving personal notes
	imgCover := "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/"
	bkShare, err := mgr.CreateBookWithOptions("u1", "作者甲", share.CreateBookInput{
		Title:       "地震学基础",
		Cover:       imgCover,
		Description: "第一版讲义",
		Chapters: []share.ShareChapter{
			{Title: "第一章 绪论", Content: "# 第一章\n\n初始章节。"},
		},
	}, share.CreateOptions{AutoApprove: true, ReviewerName: "自动"})
	if err != nil || bkShare.Cover != imgCover {
		t.Fatalf("CreateBookWithOptions with custom cover failed: err=%v item=%+v", err, bkShare)
	}
	impBkRes, err := mgr.ImportToCloudKB(bkShare.ID, "u2")
	if err != nil {
		t.Fatalf("ImportToCloudKB book failed: %v", err)
	}
	impBk := impBkRes["book"].(*kb.Book)
	if impBk.Cover != imgCover || impBk.SourceShareID != bkShare.ID {
		t.Fatalf("expected imported book to carry custom cover & share provenance, got: %+v", impBk)
	}
	// Subscriber adds their own personal note inside the imported book
	personalNote, err := kbMgr.CreateDocFor("u2", impBk.ID, "我的笔记", "my_note.md", "学习心得", "不能被同步删除的个人笔记", nil, "u2")
	if err != nil {
		t.Fatalf("CreateDocFor personalNote: %v", err)
	}
	// Publisher pushes chapter 1 edit + new chapter 2 -> shared book revision must re-enter pending review!
	updBkTitle := "地震学基础（修订版）"
	updBk, err := mgr.UpdateOwnedItem(bkShare.ID, "u1", share.UpdateOwnedShareInput{
		Title: &updBkTitle,
		Chapters: []share.ShareChapter{
			{Title: "第一章 绪论", Path: "ch1.md", Content: "# 第一章\n\n修订后内容。"},
			{Title: "第二章 波动方程", Path: "ch2.md", Content: "# 第二章\n\n新增波动方程。"},
		},
	})
	if err != nil {
		t.Fatalf("UpdateOwnedItem book failed: %v", err)
	}
	if updBk.Status != share.StatusPending {
		t.Fatalf("expected updated shared book status=pending for review, got %q", updBk.Status)
	}
	if _, err := mgr.SyncBookFromShare("u2", impBk.ID); !errors.Is(err, share.ErrForbidden) {
		t.Fatalf("expected pending book update to be forbidden before Holos approval, got err=%v", err)
	}
	if _, err := mgr.ApplyHolosAction("share_pending", "approve_share", bkShare.ID, "", "admin1", "超管"); err != nil {
		t.Fatalf("ApplyHolosAction approve_share after book update failed: %v", err)
	}
	syncBkRes, err := mgr.SyncBookFromShare("u2", impBk.ID)
	if err != nil {
		t.Fatalf("SyncBookFromShare failed: %v", err)
	}
	syncedBk := syncBkRes["book"].(*kb.Book)
	if syncedBk.ID != impBk.ID || syncedBk.Title != updBkTitle {
		t.Fatalf("expected synced book updated in place, got: %+v", syncedBk)
	}
	_, syncedDocs, err := kbMgr.ListBookDocsOrdered("u2", impBk.ID)
	if err != nil || len(syncedDocs) != 3 {
		t.Fatalf("expected 2 synced chapters + 1 personal note = 3 docs, got len=%d err=%v", len(syncedDocs), err)
	}
	keptPersonal := false
	hasWaveEq := false
	for _, sd := range syncedDocs {
		if sd.ID == personalNote.ID && strings.Contains(sd.Content, "个人笔记") {
			keptPersonal = true
		}
		if strings.Contains(sd.Content, "新增波动方程") {
			hasWaveEq = true
		}
	}
	if !keptPersonal || !hasWaveEq {
		t.Fatalf("expected personal note preserved (%v) and new chapter synced (%v)", keptPersonal, hasWaveEq)
	}
}

func strPtr(s string) *string { return &s }

func TestHolosQuotaControlsRemovedAndReadOnlyUsers(t *testing.T) {
	cfg, store, authSvc, kbMgr, mgr := setupShareTestEnv(t)
	seedTestUser(t, store, "u_tight", "TightUser", 256)
	seedTestUser(t, store, "u_norm", "NormUser", auth.DefaultQuotaBytes)

	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	pyWorker := tools.NewPyWorker(cfg)
	pdfExp := tools.NewPDFExporter(cfg, nil, pyWorker)
	bus := api.NewBroadcaster()

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	ctrl := monitor.StartHolosReporter(ctx, cfg, store, api.CurrentAppVersion, nil)
	srv := api.NewServer(cfg, authSvc, kbMgr, mgr, ctrl, reg, asst, pyWorker, pdfExp, bus, "")
	handler := srv.Handler()

	// 1. Unauthorized GET /api/holos/users rejected
	reqUnauth := httptest.NewRequest(http.MethodGet, "/api/holos/users", nil)
	rrUnauth := httptest.NewRecorder()
	handler.ServeHTTP(rrUnauth, reqUnauth)
	if rrUnauth.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without callback token, got %d", rrUnauth.Code)
	}

	// 2. Authorized GET /api/holos/users returns read-only user list with membership_tier
	reqList := httptest.NewRequest(http.MethodGet, "/api/holos/users", nil)
	reqList.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	rrList := httptest.NewRecorder()
	handler.ServeHTTP(rrList, reqList)
	if rrList.Code != http.StatusOK || !strings.Contains(rrList.Body.String(), "u_tight") || !strings.Contains(rrList.Body.String(), "membership_tier") {
		t.Fatalf("GET /api/holos/users unexpected: %d (%s)", rrList.Code, rrList.Body.String())
	}

	// 3. Old quota mutation endpoints/actions are removed
	putBody, _ := json.Marshal(map[string]any{"quota": "1.5GB"})
	reqPut := httptest.NewRequest(http.MethodPut, "/api/holos/users/u_norm/quota", bytes.NewReader(putBody))
	reqPut.Header.Set("Content-Type", "application/json")
	reqPut.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	rrPut := httptest.NewRecorder()
	handler.ServeHTTP(rrPut, reqPut)
	if rrPut.Code == http.StatusOK {
		t.Fatalf("expected PUT /api/holos/users/u_norm/quota to be removed, got 200")
	}

	actBody, _ := json.Marshal(map[string]any{
		"panel_id":    "users_quota",
		"action_id":   "set_quota",
		"item_id":     "u_tight",
		"input_value": "512MB",
	})
	reqAct := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(actBody))
	reqAct.Header.Set("Content-Type", "application/json")
	reqAct.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	rrAct := httptest.NewRecorder()
	handler.ServeHTTP(rrAct, reqAct)
	if rrAct.Code == http.StatusOK {
		t.Fatalf("expected panel_id=users_quota action to be rejected after removal, got 200 (%s)", rrAct.Body.String())
	}
}

func TestCloudLogsAdminOnlyCallbackAndExport(t *testing.T) {
	cfg, store, authSvc, kbMgr, mgr := setupShareTestEnv(t)
	seedTestUser(t, store, "u_tight", "TightUser", auth.DefaultQuotaBytes)
	seedTestUser(t, store, "u_norm", "NormUser", auth.DefaultQuotaBytes)

	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	pyWorker := tools.NewPyWorker(cfg)
	pdfExp := tools.NewPDFExporter(cfg, nil, pyWorker)
	bus := api.NewBroadcaster()
	logger := audit.NewLogger(store)

	logger.Log(audit.Entry{
		Level:      audit.LevelError,
		Category:   "chat",
		UserID:     "u_tight",
		UserLabel:  "TightUser",
		ClientType: "web",
		Action:     "chat_timeout",
		Summary:    "AI 超时诊断",
		Detail:     "key=sk-1234567890abcdef123456",
		RemoteIP:   "127.0.0.1",
	})
	logger.Log(audit.Entry{
		Level:      audit.LevelInfo,
		Category:   "tools",
		UserID:     "u_norm",
		UserLabel:  "NormUser",
		ClientType: "desktop",
		Action:     "convert_done",
		Summary:    "大文档分片转换完成",
	})

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	ctrl := monitor.StartHolosReporter(ctx, cfg, store, api.CurrentAppVersion, nil)
	srv := api.NewServer(cfg, authSvc, kbMgr, mgr, ctrl, reg, asst, pyWorker, pdfExp, bus, "")
	srv.SetAuditLogger(logger)
	handler := srv.Handler()

	// 1. Regular user / unauthenticated caller must NEVER access cloud logs (401 on Holos endpoints, 404 on user /api/logs)
	for _, path := range []string{"/api/holos/logs", "/api/holos/logs/export?format=csv"} {
		reqNoTok := httptest.NewRequest(http.MethodGet, path, nil)
		rrNoTok := httptest.NewRecorder()
		handler.ServeHTTP(rrNoTok, reqNoTok)
		if rrNoTok.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401 without Holos callback token for %s, got %d", path, rrNoTok.Code)
		}
	}
	reqUserLogs := httptest.NewRequest(http.MethodGet, "/api/logs", nil)
	rrUserLogs := httptest.NewRecorder()
	handler.ServeHTTP(rrUserLogs, reqUserLogs)
	if rrUserLogs.Code == http.StatusOK {
		t.Fatalf("expected no user-accessible /api/logs route, got 200")
	}

	// 2. Holos admin callback action view_logs & filter_logs returns structured viewer payload + redacts API keys
	actBody, _ := json.Marshal(map[string]any{
		"panel_id":    "cloud_logs",
		"action_id":   "filter_logs",
		"item_id":     "__all__",
		"input_value": "level:error user=u_tight",
	})
	reqView := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(actBody))
	reqView.Header.Set("Content-Type", "application/json")
	reqView.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	rrView := httptest.NewRecorder()
	handler.ServeHTTP(rrView, reqView)
	if rrView.Code != http.StatusOK {
		t.Fatalf("filter_logs callback failed: %d (%s)", rrView.Code, rrView.Body.String())
	}
	bodyStr := rrView.Body.String()
	if !strings.Contains(bodyStr, "chat_timeout") || strings.Contains(bodyStr, "convert_done") {
		t.Fatalf("expected only filtered error entry for u_tight, got: %s", bodyStr)
	}
	if strings.Contains(bodyStr, "sk-1234567890") {
		t.Fatalf("expected sensitive API key to be redacted in cloud logs, got: %s", bodyStr)
	}

	// 3. Holos admin action export_logs_csv & GET /api/holos/logs/export?format=json
	expBody, _ := json.Marshal(map[string]any{
		"panel_id":  "cloud_logs",
		"action_id": "export_logs_csv",
		"item_id":   "__all__",
	})
	reqExp := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(expBody))
	reqExp.Header.Set("Content-Type", "application/json")
	reqExp.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	rrExp := httptest.NewRecorder()
	handler.ServeHTTP(rrExp, reqExp)
	if rrExp.Code != http.StatusOK || !strings.Contains(rrExp.Body.String(), "download_content") || !strings.Contains(rrExp.Body.String(), ".csv") {
		t.Fatalf("export_logs_csv callback unexpected: %d (%s)", rrExp.Code, rrExp.Body.String())
	}

	reqJSON := httptest.NewRequest(http.MethodGet, "/api/holos/logs/export?format=json&category=tools", nil)
	reqJSON.Header.Set("X-Holos-Callback-Token", "test_holos_cb_secret")
	rrJSON := httptest.NewRecorder()
	handler.ServeHTTP(rrJSON, reqJSON)
	if rrJSON.Code != http.StatusOK || !strings.Contains(rrJSON.Body.String(), "convert_done") || strings.Contains(rrJSON.Body.String(), "chat_timeout") {
		t.Fatalf("GET /api/holos/logs/export?format=json unexpected: %d (%s)", rrJSON.Code, rrJSON.Body.String())
	}
}

func TestSharePublisherNameAndExportPDFRoute(t *testing.T) {
	cfg, store, authSvc, kbMgr, mgr := setupShareTestEnv(t)
	seedTestUser(t, store, "u_pub", "Nars", auth.DefaultQuotaBytes)

	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	pyWorker := tools.NewPyWorker(cfg)
	pdfExp := tools.NewPDFExporter(cfg, nil, pyWorker)
	bus := api.NewBroadcaster()

	// Create a shared book whose literary book author differs from the publisher account's display_name ("Nars")
	bk, err := mgr.CreateBookWithOptions("u_pub", "Nars", share.CreateBookInput{
		Title:  "地质学实习指南",
		Author: "中南大学地学院",
		Chapters: []share.ShareChapter{
			{Title: "第一章 绪论", Content: "# 第一章\n\n实习要求与图件规范。"},
		},
	}, share.CreateOptions{AutoApprove: true, ReviewerName: "自动"})
	if err != nil {
		t.Fatalf("CreateBookWithOptions failed: %v", err)
	}
	if bk.PublisherName != "Nars" || bk.AuthorName != "中南大学地学院" {
		t.Fatalf("unexpected book publisher vs author: publisher=%q author=%q", bk.PublisherName, bk.AuthorName)
	}

	// Listing & searching by publisher account name ("Nars") must match and hydrate publisher_name
	list, err := mgr.ListItems(share.ListFilter{Kind: share.KindBook, Query: "Nars"})
	if err != nil || len(list) != 1 || list[0].ID != bk.ID || list[0].PublisherName != "Nars" {
		t.Fatalf("ListItems query by publisher name failed: list=%+v err=%v", list, err)
	}
	got, err := mgr.GetItem(bk.ID, "", true)
	if err != nil || got.PublisherName != "Nars" {
		t.Fatalf("GetItem publisher_name mismatch: got=%+v err=%v", got, err)
	}

	// Pending doc and image shares validate access/type cleanly on POST /api/share/items/{id}/export-pdf
	pendingDoc, err := mgr.CreateDoc("u_pub", "Nars", share.CreateDocInput{
		Title:   "待审文档",
		Content: "# 待审\n\n正文内容。",
	})
	if err != nil {
		t.Fatalf("CreateDoc failed: %v", err)
	}
	imgItem, err := mgr.CreateImageWithOptions("u_pub", "Nars", "示例图", "", nil, "sample.png", "image/png",
		[]byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00},
		share.CreateOptions{AutoApprove: true, ReviewerName: "自动"},
	)
	if err != nil {
		t.Fatalf("CreateImageWithOptions failed: %v", err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	ctrl := monitor.StartHolosReporter(ctx, cfg, store, api.CurrentAppVersion, nil)
	srv := api.NewServer(cfg, authSvc, kbMgr, mgr, ctrl, reg, asst, pyWorker, pdfExp, bus, "")
	handler := srv.Handler()

	// Unapproved doc cannot be exported by non-owner guest
	reqPending := httptest.NewRequest(http.MethodPost, "/api/share/items/"+pendingDoc.ID+"/export-pdf", nil)
	rrPending := httptest.NewRecorder()
	handler.ServeHTTP(rrPending, reqPending)
	if rrPending.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for unapproved share PDF export by guest, got %d (%s)", rrPending.Code, rrPending.Body.String())
	}

	// Image item cannot be exported as PDF
	reqImg := httptest.NewRequest(http.MethodPost, "/api/share/items/"+imgItem.ID+"/export-pdf", nil)
	rrImg := httptest.NewRecorder()
	handler.ServeHTTP(rrImg, reqImg)
	if rrImg.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for image PDF export, got %d (%s)", rrImg.Code, rrImg.Body.String())
	}
}

func TestAdminAndTopAdminShareBypassModeration(t *testing.T) {
	mockHolos := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/oauth2/introspect":
			_ = json.NewEncoder(w).Encode(map[string]any{"active": true})
		case "/oauth2/userinfo":
			authHdr := r.Header.Get("Authorization")
			if strings.Contains(authHdr, "tok_live_top") {
				_ = json.NewEncoder(w).Encode(map[string]any{
					"sub":          "sub_u_live_top",
					"username":     "LiveTopAdmin",
					"display_name": "Nars",
					"role":         "top_admin",
					"is_admin":     true,
					"is_top_admin": true,
				})
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"sub":          "sub_u_reg",
				"username":     "RegUser",
				"display_name": "RegUser",
				"role":         "user",
				"is_admin":     false,
				"is_top_admin": false,
			})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockHolos.Close()

	t.Setenv("HOLOS_BASE_URL", mockHolos.URL)
	cfg, store, authSvc, kbMgr, mgr := setupShareTestEnv(t)

	seedTestUser(t, store, "u_reg", "RegUser", auth.DefaultQuotaBytes)
	seedTestUser(t, store, "u_admin", "AdminUser", auth.DefaultQuotaBytes)
	_, _ = store.DB.Exec(`UPDATE users SET holos_role = 'admin', holos_is_admin = 1 WHERE id = 'u_admin'`)
	// Pre-v1.8.4 existing admin session (empty holos_role in DB, resolved live via Holos userinfo)
	seedTestUser(t, store, "u_live_top", "Nars", auth.DefaultQuotaBytes)
	_, _ = store.DB.Exec(`UPDATE users SET holos_access_token = 'tok_live_top' WHERE id = 'u_live_top'`)

	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	pyWorker := tools.NewPyWorker(cfg)
	pdfExp := tools.NewPDFExporter(cfg, nil, pyWorker)
	bus := api.NewBroadcaster()

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	ctrl := monitor.StartHolosReporter(ctx, cfg, store, api.CurrentAppVersion, nil)
	srv := api.NewServer(cfg, authSvc, kbMgr, mgr, ctrl, reg, asst, pyWorker, pdfExp, bus, "")
	handler := srv.Handler()

	postShareJSON := func(uid string, payload map[string]any) share.ShareItem {
		t.Helper()
		b, _ := json.Marshal(payload)
		req := httptest.NewRequest(http.MethodPost, "/api/share/items", bytes.NewReader(b))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+authSvc.IssueToken(uid))
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, req)
		if rr.Code != http.StatusCreated {
			t.Fatalf("POST /api/share(%s) unexpected status=%d body=%s", uid, rr.Code, rr.Body.String())
		}
		var out struct {
			OK   bool            `json:"ok"`
			Item share.ShareItem `json:"item"`
		}
		if err := json.Unmarshal(rr.Body.Bytes(), &out); err != nil || !out.OK {
			t.Fatalf("decode share response failed: err=%v body=%s", err, rr.Body.String())
		}
		return out.Item
	}

	// 1. Regular user doc/book must enter moderation queue (pending)
	regDoc := postShareJSON("u_reg", map[string]any{
		"kind":    "doc",
		"title":   "普通用户文档",
		"content": "# 笔记\n\n需要审核。",
	})
	if regDoc.Status != share.StatusPending {
		t.Fatalf("expected regular user doc to be pending, got %s", regDoc.Status)
	}

	// 2. Holos admin user creates doc & book -> immediately approved without moderation
	adminDoc := postShareJSON("u_admin", map[string]any{
		"kind":    "doc",
		"title":   "管理员免审文档",
		"content": "# 管理员文档\n\n直接公开。",
	})
	if adminDoc.Status != share.StatusApproved || !strings.Contains(adminDoc.ReviewedBy, "管理员直通免审") {
		t.Fatalf("expected admin doc auto-approved, got status=%s reviewedBy=%q", adminDoc.Status, adminDoc.ReviewedBy)
	}

	adminBook := postShareJSON("u_admin", map[string]any{
		"kind":  "book",
		"title": "管理员免审书籍",
		"chapters": []map[string]any{
			{"title": "第一章", "content": "# Ch1\n\nBody"},
		},
	})
	if adminBook.Status != share.StatusApproved {
		t.Fatalf("expected admin book auto-approved, got %s", adminBook.Status)
	}

	// 3. Updating a shared book as admin keeps it approved without re-entering pending queue
	updBody, _ := json.Marshal(map[string]any{
		"title": "管理员免审书籍 v2",
		"chapters": []map[string]any{
			{"title": "第一章", "content": "# Ch1\n\nUpdated body"},
			{"title": "第二章", "content": "# Ch2\n\nMore body"},
		},
	})
	reqUpd := httptest.NewRequest(http.MethodPut, "/api/share/items/"+adminBook.ID, bytes.NewReader(updBody))
	reqUpd.Header.Set("Content-Type", "application/json")
	reqUpd.Header.Set("Authorization", "Bearer "+authSvc.IssueToken("u_admin"))
	rrUpd := httptest.NewRecorder()
	handler.ServeHTTP(rrUpd, reqUpd)
	if rrUpd.Code != http.StatusOK {
		t.Fatalf("PUT /api/share/items unexpected code=%d body=%s", rrUpd.Code, rrUpd.Body.String())
	}
	var updOut struct {
		OK   bool            `json:"ok"`
		Item share.ShareItem `json:"item"`
	}
	_ = json.Unmarshal(rrUpd.Body.Bytes(), &updOut)
	if updOut.Item.Status != share.StatusApproved {
		t.Fatalf("expected updated admin book to remain approved, got %s", updOut.Item.Status)
	}

	// 4. Existing top_admin session (backfilled live from Holos /oauth2/userinfo) publishes multipart image & doc -> approved immediately
	var mp bytes.Buffer
	mw := multipart.NewWriter(&mp)
	_ = mw.WriteField("kind", "image")
	_ = mw.WriteField("title", "顶级管理员图像")
	fw, _ := mw.CreateFormFile("file", "top_admin.png")
	_, _ = fw.Write([]byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00})
	_ = mw.Close()

	reqImg := httptest.NewRequest(http.MethodPost, "/api/share/items", &mp)
	reqImg.Header.Set("Content-Type", mw.FormDataContentType())
	reqImg.Header.Set("Authorization", "Bearer "+authSvc.IssueToken("u_live_top"))
	rrImg := httptest.NewRecorder()
	handler.ServeHTTP(rrImg, reqImg)
	if rrImg.Code != http.StatusCreated {
		t.Fatalf("POST /api/share multipart unexpected code=%d body=%s", rrImg.Code, rrImg.Body.String())
	}
	var imgOut struct {
		OK   bool            `json:"ok"`
		Item share.ShareItem `json:"item"`
	}
	_ = json.Unmarshal(rrImg.Body.Bytes(), &imgOut)
	if imgOut.Item.Status != share.StatusApproved || !strings.Contains(imgOut.Item.ReviewedBy, "顶级管理员直通免审") {
		t.Fatalf("expected top_admin image auto-approved, got status=%s reviewedBy=%q", imgOut.Item.Status, imgOut.Item.ReviewedBy)
	}

	// 5. GET /api/auth/me exposes role/is_admin/is_top_admin to frontend
	reqMe := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	reqMe.Header.Set("Authorization", "Bearer "+authSvc.IssueToken("u_live_top"))
	rrMe := httptest.NewRecorder()
	handler.ServeHTTP(rrMe, reqMe)
	if rrMe.Code != http.StatusOK || !strings.Contains(rrMe.Body.String(), `"is_top_admin":true`) || !strings.Contains(rrMe.Body.String(), `"role":"top_admin"`) {
		t.Fatalf("GET /api/auth/me missing admin role fields: code=%d body=%s", rrMe.Code, rrMe.Body.String())
	}
}
