package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"logos-server/internal/ai"
	"logos-server/internal/audit"
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/monitor"
	"logos-server/internal/share"
	"logos-server/internal/tools"
)

func TestHolosAppCenterCallback(t *testing.T) {
	tmpDir := t.TempDir()
	dlDir := filepath.Join(tmpDir, "downloads")
	if err := os.MkdirAll(dlDir, 0o755); err != nil {
		t.Fatalf("MkdirAll downloads: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dlDir, "Logos-v1.7.6-Setup.exe"), []byte("exe"), 0o644); err != nil {
		t.Fatalf("write exe stub: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dlDir, "Logos-v1.7.6.apk"), []byte("apk"), 0o644); err != nil {
		t.Fatalf("write apk stub: %v", err)
	}

	t.Setenv("LOGOS_DATA_DIR", tmpDir)
	t.Setenv("LOGOS_DOWNLOADS_DIR", dlDir)
	t.Setenv("LOGOS_PUBLIC_URL", "https://logos.lmliheng.work")
	t.Setenv("LOGOS_DOCS_URL", "https://logos.lmliheng.work/portal#guide")
	t.Setenv("HOLOS_BASE_URL", "")
	t.Setenv("HOLOS_CALLBACK_TOKEN", "app_center_cb_secret")

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	authSvc, err := auth.NewService(cfg, store)
	if err != nil {
		t.Fatalf("auth.NewService: %v", err)
	}
	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	bus := NewBroadcaster()
	reg := tools.NewRegistry(store)
	pyWorker := tools.NewPyWorker(cfg)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	shareMgr := share.NewManager(store, cfg, kbMgr, authSvc, bus.Publish)
	holosCtrl := monitor.StartHolosReporter(context.Background(), cfg, store, CurrentAppVersion, func(context.Context) monitor.MetricsSnapshot {
		return monitor.MetricsSnapshot{}
	})
	auditLogger := audit.NewLogger(store)

	srv := NewServer(cfg, authSvc, kbMgr, shareMgr, holosCtrl, reg, asst, pyWorker, nil, bus, "")
	holosCtrl.SetEntriesBuilder(srv.BuildAppCenterEntries)
	srv.SetAuditLogger(auditLogger)
	h := srv.Handler()

	user, _, err := authSvc.UpsertHolosUser(auth.HolosUserProfile{
		Sub:         "holos_sub_nars",
		Username:    "nars",
		DisplayName: "Nars",
		Email:       "nars@example.com",
	}, "acc_tok", "ref_tok", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser: %v", err)
	}
	if _, err := kbMgr.CreateBookFor(user.ID, "地质笔记", "Nars", "", "desc", nil); err != nil {
		t.Fatalf("CreateBookFor: %v", err)
	}
	if _, err := kbMgr.CreateDocFor(user.ID, "", "", "fault.md", "断层分析", "# 断层", nil, "user"); err != nil {
		t.Fatalf("CreateDocFor: %v", err)
	}

	doCallback := func(query string, withToken bool) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, "/api/holos/app-center"+query, nil)
		if withToken {
			req.Header.Set("X-Holos-Callback-Token", "app_center_cb_secret")
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}

	// 1. Rejects missing callback token
	if rec := doCallback("?user_id=holos_sub_nars&authorized=1", false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without token, got %d", rec.Code)
	}

	// 2. authorized=0 returns entries without account
	rec0 := doCallback("?user_id=holos_sub_nars&username=nars&authorized=0", true)
	if rec0.Code != http.StatusOK {
		t.Fatalf("expected 200 for authorized=0, got %d: %s", rec0.Code, rec0.Body.String())
	}
	var payload0 map[string]any
	if err := json.Unmarshal(rec0.Body.Bytes(), &payload0); err != nil {
		t.Fatalf("unmarshal payload0: %v", err)
	}
	if _, exists := payload0["account"]; exists {
		t.Fatalf("expected no account field when authorized=0, got %#v", payload0["account"])
	}
	entries0, _ := payload0["entries"].(map[string]any)
	if entries0["official_url"] != "https://logos.lmliheng.work/portal" ||
		entries0["docs_url"] != "https://logos.lmliheng.work/portal#guide" ||
		entries0["web_url"] != "https://logos.lmliheng.work/" ||
		entries0["desktop_download_url"] != "https://logos.lmliheng.work/downloads/Logos-v1.7.6-Setup.exe" ||
		entries0["mobile_download_url"] != "https://logos.lmliheng.work/downloads/Logos-v1.7.6.apk" {
		t.Fatalf("unexpected entries: %#v", entries0)
	}

	// 3. authorized=1 matches by holos_sub and returns full account card
	rec1 := doCallback("?user_id=holos_sub_nars&username=other&authorized=1", true)
	if rec1.Code != http.StatusOK {
		t.Fatalf("expected 200 for authorized=1, got %d: %s", rec1.Code, rec1.Body.String())
	}
	var payload1 struct {
		OK      bool                       `json:"ok"`
		Entries monitor.AppEntries         `json:"entries"`
		Account monitor.UserAccountSummary `json:"account"`
	}
	if err := json.Unmarshal(rec1.Body.Bytes(), &payload1); err != nil {
		t.Fatalf("unmarshal payload1: %v", err)
	}
	if payload1.Account.Username != "nars" || payload1.Account.DisplayName != "Nars" || payload1.Account.Email != "nars@example.com" {
		t.Fatalf("unexpected account identity: %+v", payload1.Account)
	}
	if !strings.Contains(payload1.Account.Summary, "云端已用") || len(payload1.Account.Stats) != 3 || payload1.Account.Stats[0].Value != "1 / 1" {
		t.Fatalf("unexpected account summary/stats: %+v", payload1.Account)
	}

	// 4. authorized=1 matches by username fallback when user_id mismatches
	rec2 := doCallback("?user_id=unknown_sub&username=NARS&authorized=1", true)
	if rec2.Code != http.StatusOK {
		t.Fatalf("expected 200 on username fallback, got %d", rec2.Code)
	}
	var payload2 struct {
		Account monitor.UserAccountSummary `json:"account"`
	}
	_ = json.Unmarshal(rec2.Body.Bytes(), &payload2)
	if payload2.Account.Username != "nars" {
		t.Fatalf("expected username fallback to resolve nars, got %+v", payload2.Account)
	}

	// 5. CollectHolosUserAccounts builds sync map keyed by holos_sub
	accts := CollectHolosUserAccounts(store, authSvc, 10)
	if _, ok := accts["holos_sub_nars"]; !ok {
		t.Fatalf("expected holos_sub_nars in CollectHolosUserAccounts, got %+v", accts)
	}
}
