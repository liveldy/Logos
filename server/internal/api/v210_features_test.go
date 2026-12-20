package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/infovault"
	"logos-server/internal/kb"
	"logos-server/internal/monitor"
	"logos-server/internal/runtimecfg"
	"logos-server/internal/share"
	"logos-server/internal/tools"
)

func setupV210TestEnv(t *testing.T) (*db.Store, *auth.Service, *share.Manager, *infovault.Service, *runtimecfg.Manager, *Server) {
	t.Helper()
	dir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", dir)
	t.Setenv("HOLOS_BASE_URL", "")
	t.Setenv("HOLOS_CALLBACK_TOKEN", "test-holos-tok")
	cfg, err := config.Load(dir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	cfg.CloudMode = true
	store, err := db.Open(dir)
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
	bus := NewBroadcaster()
	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	shareMgr := share.NewManager(store, cfg, kbMgr, authSvc, bus.Publish)
	ivSvc := infovault.NewService(store)
	rtMgr := runtimecfg.NewManager(store)
	holosCtrl := monitor.StartHolosReporter(context.Background(), cfg, store, CurrentAppVersion, func(context.Context) monitor.MetricsSnapshot {
		return monitor.MetricsSnapshot{}
	})
	srv := NewServer(cfg, authSvc, kbMgr, shareMgr, holosCtrl, reg, asst, nil, nil, bus, "")
	srv.SetRuntimeConfig(rtMgr)
	srv.SetInfoVaultService(ivSvc)
	return store, authSvc, shareMgr, ivSvc, rtMgr, srv
}

func TestUIVisibilityDeviceIsolationMerge(t *testing.T) {
	store, authSvc, _, _, _, _ := setupV210TestEnv(t)
	uid := "u_ui_vis_1"
	if _, err := store.DB.Exec(`INSERT INTO users (id, email, username, display_name, password_hash, quota_bytes, created_at, updated_at) VALUES (?, 'ui@example.com', 'uivis', 'UI Tester', 'x', 67108864, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`, uid); err != nil {
		t.Fatalf("seed user: %v", err)
	}

	_, err := authSvc.UpdateUserSettings(uid, auth.UserSettingsUpdate{
		Prefs: map[string]any{
			"ui_visibility": map[string]any{
				"desktop": map[string]any{
					"kb_top_menu":            false,
					"doc_top_menu":           true,
					"assistant_model_picker": false,
				},
			},
		},
	})
	if err != nil {
		t.Fatalf("desktop update: %v", err)
	}

	_, err = authSvc.UpdateUserSettings(uid, auth.UserSettingsUpdate{
		Prefs: map[string]any{
			"ui_visibility": map[string]any{
				"mobile": map[string]any{
					"doc_inner_menu": "blank_only",
					"kb_top_menu":    true,
				},
			},
		},
	})
	if err != nil {
		t.Fatalf("mobile update: %v", err)
	}

	got, err := authSvc.GetUserSettings(uid)
	if err != nil {
		t.Fatalf("get settings: %v", err)
	}
	uv, ok := got.Prefs["ui_visibility"].(map[string]any)
	if !ok {
		t.Fatalf("missing ui_visibility map: %#v", got.Prefs)
	}
	desk, _ := uv["desktop"].(map[string]any)
	mob, _ := uv["mobile"].(map[string]any)
	if desk["kb_top_menu"] != false || desk["assistant_model_picker"] != false {
		t.Fatalf("desktop prefs lost after mobile update: %#v", desk)
	}
	if mob["doc_inner_menu"] != "blank_only" || mob["kb_top_menu"] != true {
		t.Fatalf("mobile prefs wrong: %#v", mob)
	}
}

func TestShareLikesAndSorting(t *testing.T) {
	_, _, shareMgr, _, _, _ := setupV210TestEnv(t)
	opts := share.CreateOptions{AutoApprove: true}
	itA, err := shareMgr.CreateDocWithOptions("u1", "Alice", share.CreateDocInput{Title: "DocA", Content: "# A"}, opts)
	if err != nil {
		t.Fatalf("create A: %v", err)
	}
	itB, err := shareMgr.CreateDocWithOptions("u1", "Alice", share.CreateDocInput{Title: "DocB", Content: "# B"}, opts)
	if err != nil {
		t.Fatalf("create B: %v", err)
	}

	shareMgr.IncrementViews(itB.ID)
	shareMgr.IncrementViews(itB.ID)
	shareMgr.IncrementDownloads(itA.ID)
	shareMgr.IncrementShares(itB.ID)
	liked, count, err := shareMgr.ToggleLike(itB.ID, "u2")
	if err != nil || !liked || count != 1 {
		t.Fatalf("toggle like on: liked=%v count=%d err=%v", liked, count, err)
	}

	byLikes, err := shareMgr.ListItems(share.ListFilter{ViewerID: "u2", Sort: "likes"})
	if err != nil || len(byLikes) != 2 || byLikes[0].ID != itB.ID || !byLikes[0].LikedByMe {
		t.Fatalf("sort by likes mismatch: %#v err=%v", byLikes, err)
	}
	byDL, err := shareMgr.ListItems(share.ListFilter{Sort: "downloads"})
	if err != nil || byDL[0].ID != itA.ID {
		t.Fatalf("sort by downloads mismatch: %#v err=%v", byDL, err)
	}
	byViews, err := shareMgr.ListItems(share.ListFilter{Sort: "views"})
	if err != nil || byViews[0].ID != itB.ID {
		t.Fatalf("sort by views mismatch: %#v err=%v", byViews, err)
	}
	byShares, err := shareMgr.ListItems(share.ListFilter{Sort: "shares"})
	if err != nil || byShares[0].ID != itB.ID {
		t.Fatalf("sort by shares mismatch: %#v err=%v", byShares, err)
	}

	liked2, count2, err := shareMgr.ToggleLike(itB.ID, "u2")
	if err != nil || liked2 || count2 != 0 {
		t.Fatalf("toggle like off: liked=%v count=%d err=%v", liked2, count2, err)
	}
}

func TestInfoVaultLockAndCRUD(t *testing.T) {
	_, _, _, ivSvc, _, _ := setupV210TestEnv(t)
	uid := "u_iv_1"
	view, err := ivSvc.Get(uid)
	if err != nil || view.Locked || view.Data == nil || len(view.Data.Sections) != 3 {
		t.Fatalf("expected 3 default unlocked sections: %#v err=%v", view, err)
	}
	if _, err := ivSvc.SetPassword(uid, "", "123456"); err != nil {
		t.Fatalf("set pw: %v", err)
	}
	if err := ivSvc.LockNow(uid); err != nil {
		t.Fatalf("lock: %v", err)
	}
	lockedView, err := ivSvc.Get(uid)
	if err != nil || !lockedView.Locked || lockedView.Data != nil {
		t.Fatalf("expected locked without data: %#v err=%v", lockedView, err)
	}
	if _, err := ivSvc.Unlock(uid, "wrong"); err == nil {
		t.Fatalf("expected wrong password error")
	}
	unlockedView, err := ivSvc.Unlock(uid, "123456")
	if err != nil || unlockedView.Locked || unlockedView.Data == nil {
		t.Fatalf("expected unlock success: %#v err=%v", unlockedView, err)
	}
}

func TestHolosRuntimeConfigCallbacks(t *testing.T) {
	_, _, _, _, rtMgr, srv := setupV210TestEnv(t)
	h := srv.Handler()

	// Dynamic fetch form
	fetchBody, _ := json.Marshal(map[string]any{
		"panel_id":  "agent_assistant_cfg",
		"action_id": "get_assistant_cfg",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(fetchBody))
	req.Header.Set("X-Holos-Callback-Token", "test-holos-tok")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != 200 {
		t.Fatalf("get_assistant_cfg status=%d body=%s", rec.Code, rec.Body.String())
	}

	// Save custom config
	saveBody, _ := json.Marshal(map[string]any{
		"panel_id":  "agent_assistant_cfg",
		"action_id": "save_assistant_cfg",
		"extra": map[string]any{
			"tool_usage_guide":        "ALWAYS_USE_CALCULATOR",
			"max_agent_rounds":        32,
			"enable_prompt_cache_key": true,
			"disabled_tools":          "foo_tool, bar_tool",
		},
	})
	req2 := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(saveBody))
	req2.Header.Set("X-Holos-Callback-Token", "test-holos-tok")
	rec2 := httptest.NewRecorder()
	h.ServeHTTP(rec2, req2)
	if rec2.Code != 200 {
		t.Fatalf("save_assistant_cfg status=%d body=%s", rec2.Code, rec2.Body.String())
	}

	got := rtMgr.Assistant()
	if got.ToolUsageGuide != "ALWAYS_USE_CALCULATOR" || got.MaxAgentRounds != 32 || len(got.DisabledTools) != 2 {
		t.Fatalf("unexpected saved assistant cfg: %#v", got)
	}

	// REST GET /api/holos/configs/all
	req3 := httptest.NewRequest(http.MethodGet, "/api/holos/configs/all", nil)
	req3.Header.Set("X-Holos-Callback-Token", "test-holos-tok")
	rec3 := httptest.NewRecorder()
	h.ServeHTTP(rec3, req3)
	if rec3.Code != 200 {
		t.Fatalf("GET configs/all status=%d body=%s", rec3.Code, rec3.Body.String())
	}
}
