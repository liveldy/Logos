package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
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

func TestHolosToolsCallbackAndActions(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)
	t.Setenv("HOLOS_BASE_URL", "")
	t.Setenv("HOLOS_CALLBACK_TOKEN", "test_holos_cb_token")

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
	diag := tools.NewDiagramTool(cfg, pyWorker)
	pdfExp := tools.NewPDFExporter(cfg, diag, pyWorker)
	reg.Register(tools.NewMetaSearchTool(cfg), 4)
	reg.Register(diag, 4)
	if err := reg.InitManagedTools(); err != nil {
		t.Fatalf("InitManagedTools: %v", err)
	}
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	shareMgr := share.NewManager(store, cfg, kbMgr, authSvc, bus.Publish)
	holosCtrl := monitor.StartHolosReporter(context.Background(), cfg, store, "1.3.6", func(context.Context) monitor.MetricsSnapshot {
		return monitor.MetricsSnapshot{}
	})
	auditLogger := audit.NewLogger(store)

	srv := NewServer(cfg, authSvc, kbMgr, shareMgr, holosCtrl, reg, asst, pyWorker, pdfExp, bus, "")
	srv.SetAuditLogger(auditLogger)
	h := srv.Handler()

	doHolosReq := func(method, path string, body any, withToken bool) *httptest.ResponseRecorder {
		var buf bytes.Buffer
		if body != nil {
			_ = json.NewEncoder(&buf).Encode(body)
		}
		req := httptest.NewRequest(method, path, &buf)
		req.Header.Set("Content-Type", "application/json")
		if withToken {
			req.Header.Set("X-Holos-Callback-Token", "test_holos_cb_token")
			req.Header.Set("X-Holos-Actor-Id", "admin_1")
			req.Header.Set("X-Holos-Actor-Name", "Admin")
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}

	// 1. Unauthorized without callback token
	if rec := doHolosReq(http.MethodGet, "/api/holos/tools", nil, false); rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without callback token, got %d", rec.Code)
	}

	// 2. Get template modal via /api/holos/actions
	rec := doHolosReq(http.MethodPost, "/api/holos/actions", map[string]any{
		"panel_id":  "tools_manage",
		"action_id": "get_tool_template",
	}, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("get_tool_template failed (%d): %s", rec.Code, rec.Body.String())
	}
	var tplResp map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &tplResp)
	if tplResp["modal_type"] != "tool" || tplResp["save_action"] != "create_tool" {
		t.Fatalf("unexpected template response: %+v", tplResp)
	}

	// 3. Create custom HTTP tool via /api/holos/actions
	rec = doHolosReq(http.MethodPost, "/api/holos/actions", map[string]any{
		"panel_id":  "tools_manage",
		"action_id": "create_tool",
		"extra": map[string]any{
			"tool": map[string]any{
				"id":                     "arxiv_query",
				"kind":                   "http",
				"name":                   "ArXiv Query",
				"zh_name":                "ArXiv 检索",
				"category":               "research",
				"description":            "Search ArXiv metadata",
				"enabled":                true,
				"max_concurrency":        2,
				"timeout_sec":            30,
				"parameters_schema_json": `{"type":"object","properties":{"q":{"type":"string"}}}`,
				"config_json":            `{"url":"https://export.arxiv.org/api/query","method":"GET"}`,
			},
		},
	}, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("create_tool failed (%d): %s", rec.Code, rec.Body.String())
	}

	// 4. Verify client /api/tools includes newly added custom tool
	listReq := httptest.NewRequest(http.MethodGet, "/api/tools", nil)
	listRec := httptest.NewRecorder()
	h.ServeHTTP(listRec, listReq)
	var clientToolsResp struct {
		OK    bool                    `json:"ok"`
		Tools []tools.EnabledToolMeta `json:"tools"`
	}
	_ = json.Unmarshal(listRec.Body.Bytes(), &clientToolsResp)
	foundCustom := false
	for _, tl := range clientToolsResp.Tools {
		if tl.ID == "arxiv_query" && tl.Kind == "http" {
			foundCustom = true
		}
	}
	if !foundCustom {
		t.Fatalf("expected arxiv_query in /api/tools, got %+v", clientToolsResp.Tools)
	}

	// 5. Update custom tool via PUT /api/holos/tools/arxiv_query & verify
	rec = doHolosReq(http.MethodPut, "/api/holos/tools/arxiv_query", map[string]any{
		"zh_name":     "ArXiv 文献接口",
		"timeout_sec": 45,
	}, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT /api/holos/tools/arxiv_query failed (%d): %s", rec.Code, rec.Body.String())
	}

	// 6. Toggle disable builtin via toggle_tool action -> hidden from /api/tools
	rec = doHolosReq(http.MethodPost, "/api/holos/actions", map[string]any{
		"panel_id":  "tools_manage",
		"action_id": "toggle_tool",
		"item_id":   "meta_search",
	}, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("toggle_tool failed (%d): %s", rec.Code, rec.Body.String())
	}
	listRec2 := httptest.NewRecorder()
	h.ServeHTTP(listRec2, httptest.NewRequest(http.MethodGet, "/api/tools", nil))
	var resp2 struct {
		Tools []tools.EnabledToolMeta `json:"tools"`
	}
	_ = json.Unmarshal(listRec2.Body.Bytes(), &resp2)
	for _, tl := range resp2.Tools {
		if tl.ID == "meta_search" {
			t.Fatalf("expected disabled meta_search hidden from /api/tools")
		}
	}

	// 7. Reject deleting builtin, allow deleting custom tool via REST DELETE
	if rec = doHolosReq(http.MethodDelete, "/api/holos/tools/meta_search", nil, true); rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 when deleting builtin tool, got %d", rec.Code)
	}
	if rec = doHolosReq(http.MethodDelete, "/api/holos/tools/arxiv_query", nil, true); rec.Code != http.StatusOK {
		t.Fatalf("expected 200 deleting custom tool, got %d: %s", rec.Code, rec.Body.String())
	}

	// 8. Check Holos REST GET /api/holos/tools lists remaining tools cleanly
	rec = doHolosReq(http.MethodGet, "/api/holos/tools", nil, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/holos/tools failed (%d): %s", rec.Code, rec.Body.String())
	}
}
