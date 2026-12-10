package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/monitor"
	"logos-server/internal/share"
	"logos-server/internal/tools"
)

func setupTestServerForV180(t *testing.T) (*Server, *db.Store, *auth.Service, *kb.Manager) {
	t.Helper()
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmp)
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
	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	pyWorker := tools.NewPyWorker(cfg)
	pdfExp := tools.NewPDFExporter(cfg, nil, pyWorker)
	bus := NewBroadcaster()
	shareMgr := share.NewManager(store, cfg, kbMgr, authSvc, bus.Publish)
	ctrl := monitor.StartHolosReporter(context.Background(), cfg, store, CurrentAppVersion, func(context.Context) monitor.MetricsSnapshot {
		return monitor.MetricsSnapshot{}
	})
	srv := NewServer(cfg, authSvc, kbMgr, shareMgr, ctrl, reg, asst, pyWorker, pdfExp, bus, "")
	return srv, store, authSvc, kbMgr
}

func seedUserAndTokenForV180(t *testing.T, authSvc *auth.Service, store *db.Store, uid, name string) string {
	t.Helper()
	_, err := store.DB.Exec(`
		INSERT INTO users (id, holos_sub, username, display_name, email, password_hash, quota_bytes, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, 'hash', 67108864, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
	`, uid, "sub_"+uid, name, name, uid+"@example.com")
	if err != nil {
		t.Fatalf("seed user: %v", err)
	}
	return authSvc.IssueToken(uid)
}

func TestMemoryDecksAccountSyncAndTombstones(t *testing.T) {
	srv, store, authSvc, _ := setupTestServerForV180(t)
	tok := seedUserAndTokenForV180(t, authSvc, store, "u_mem_1", "MemUser")
	h := srv.Handler()

	// Unauthenticated / guest blocked (401)
	rrUnauth := httptest.NewRecorder()
	h.ServeHTTP(rrUnauth, httptest.NewRequest(http.MethodGet, "/api/memory/decks", nil))
	if rrUnauth.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without token, got %d", rrUnauth.Code)
	}

	// Empty state -> initialized=false
	reqInit := httptest.NewRequest(http.MethodGet, "/api/memory/decks", nil)
	reqInit.Header.Set("Authorization", "Bearer "+tok)
	rrInit := httptest.NewRecorder()
	h.ServeHTTP(rrInit, reqInit)
	if rrInit.Code != 200 || !strings.Contains(rrInit.Body.String(), `"initialized":false`) {
		t.Fatalf("unexpected initial GET /api/memory/decks: %d (%s)", rrInit.Code, rrInit.Body.String())
	}

	// Device A uploads two decks
	deckA := map[string]any{"id": "d1", "title": "CET6", "headers": []string{"释义", "词汇"}, "meaningColIdx": 0, "cards": []any{}, "plan": map[string]any{"dailyQuota": 10, "startDate": "2026-12-10"}, "progress": map[string]any{}, "createdAt": "2026-12-10T01:00:00Z", "updatedAt": "2026-12-10T02:00:00Z"}
	deckB := map[string]any{"id": "d2", "title": "Geo", "headers": []string{"释义", "术语"}, "meaningColIdx": 0, "cards": []any{}, "plan": map[string]any{"dailyQuota": 5, "startDate": "2026-12-10"}, "progress": map[string]any{}, "createdAt": "2026-12-10T01:00:00Z", "updatedAt": "2026-12-10T02:00:00Z"}
	putBody, _ := json.Marshal(map[string]any{"decks": []any{deckA, deckB}})
	reqPut := httptest.NewRequest(http.MethodPut, "/api/memory/decks", bytes.NewReader(putBody))
	reqPut.Header.Set("Authorization", "Bearer "+tok)
	reqPut.Header.Set("Content-Type", "application/json")
	rrPut := httptest.NewRecorder()
	h.ServeHTTP(rrPut, reqPut)
	if rrPut.Code != 200 || !strings.Contains(rrPut.Body.String(), "CET6") || !strings.Contains(rrPut.Body.String(), "Geo") {
		t.Fatalf("PUT /api/memory/decks failed: %d (%s)", rrPut.Code, rrPut.Body.String())
	}

	// Device B deletes d1 cleanly with newer tombstone & pushes stale d1 -> tombstone wins!
	delBody, _ := json.Marshal(map[string]any{
		"decks":       []any{deckA}, // stale updatedAt=02:00
		"deleted_ids": []any{map[string]any{"id": "d1", "deleted_at": "2026-12-10T03:00:00Z"}},
	})
	reqDel := httptest.NewRequest(http.MethodPut, "/api/memory/decks", bytes.NewReader(delBody))
	reqDel.Header.Set("Authorization", "Bearer "+tok)
	reqDel.Header.Set("Content-Type", "application/json")
	rrDel := httptest.NewRecorder()
	h.ServeHTTP(rrDel, reqDel)
	if rrDel.Code != 200 || strings.Contains(rrDel.Body.String(), `"CET6"`) || !strings.Contains(rrDel.Body.String(), `"Geo"`) {
		t.Fatalf("tombstone merge unexpected: %d (%s)", rrDel.Code, rrDel.Body.String())
	}
}

func TestReadingProgressAccumulationAndWordCounting(t *testing.T) {
	srv, store, authSvc, _ := setupTestServerForV180(t)
	tok := seedUserAndTokenForV180(t, authSvc, store, "u_read_1", "ReadUser")
	h := srv.Handler()

	if w := CountReadableWords("# 标题\n\n你好 world 2026"); w != 6 {
		t.Fatalf("CountReadableWords expected 6, got %d", w)
	}
	if m := EstimateReadingMinutes(760); m != 2 {
		t.Fatalf("EstimateReadingMinutes(760) expected 2, got %d", m)
	}
	if m := EstimateReadingMinutesWithWPM(760, 190); m != 4 {
		t.Fatalf("EstimateReadingMinutesWithWPM(760, 190) expected 4, got %d", m)
	}
	mins, note := parseStudyTimeAIResponse("```json\n{\"study_minutes\": 42, \"difficulty\": \"进阶\", \"basis\": \"含公式推导与练习\"}\n```", 5)
	if mins != 42 || !strings.Contains(note, "进阶") {
		t.Fatalf("parseStudyTimeAIResponse unexpected: %d (%s)", mins, note)
	}

	// Send progress heartbeats -> delta_seconds must accumulate
	for i, d := range []struct {
		pct float64
		sec int64
	}{{25, 12}, {68, 18}} {
		b, _ := json.Marshal(map[string]any{
			"target_type":   "doc",
			"target_id":     "doc_alpha",
			"progress_pct":  d.pct,
			"delta_seconds": d.sec,
		})
		req := httptest.NewRequest(http.MethodPut, "/api/kb/reading/progress", bytes.NewReader(b))
		req.Header.Set("Authorization", "Bearer "+tok)
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		h.ServeHTTP(rr, req)
		if rr.Code != 200 {
			t.Fatalf("PUT reading/progress #%d failed: %d (%s)", i, rr.Code, rr.Body.String())
		}
	}

	reqList := httptest.NewRequest(http.MethodGet, "/api/kb/reading", nil)
	reqList.Header.Set("Authorization", "Bearer "+tok)
	rrList := httptest.NewRecorder()
	h.ServeHTTP(rrList, reqList)
	if rrList.Code != 200 {
		t.Fatalf("GET reading failed: %d", rrList.Code)
	}
	var res struct {
		OK    bool                `json:"ok"`
		Items []readingInsightDTO `json:"items"`
	}
	if err := json.Unmarshal(rrList.Body.Bytes(), &res); err != nil || len(res.Items) != 1 {
		t.Fatalf("unexpected reading list: %s", rrList.Body.String())
	}
	if res.Items[0].ReadSeconds != 30 || res.Items[0].ProgressPct != 68 {
		t.Fatalf("expected accumulated 30s & 68%% progress, got %+v", res.Items[0])
	}
}

func TestDictionaryLookupEndpoint(t *testing.T) {
	srv, store, authSvc, _ := setupTestServerForV180(t)
	tok := seedUserAndTokenForV180(t, authSvc, store, "u_dict_1", "DictUser")
	h := srv.Handler()

	// Empty word rejected cleanly
	reqEmpty := httptest.NewRequest(http.MethodPost, "/api/tools/dictionary", bytes.NewReader([]byte(`{"word":""}`)))
	reqEmpty.Header.Set("Authorization", "Bearer "+tok)
	reqEmpty.Header.Set("Content-Type", "application/json")
	rrEmpty := httptest.NewRecorder()
	h.ServeHTTP(rrEmpty, reqEmpty)
	if rrEmpty.Code != 400 {
		t.Fatalf("expected 400 for empty dictionary query, got %d", rrEmpty.Code)
	}

	// Mock LLM for mode=ai dictionary route verification
	llmSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{
				"message": map[string]any{
					"content": `{"word":"empirical","phonetic":{"uk_ipa":"/ɪmˈpɪrɪkəl/","us_ipa":"/ɪmˈpɪrɪkəl/"},"exam_tags":["CET6","IELTS"],"summary_cn":[{"pos":"adj.","tran":"经验主义的；实证的"}],"oxford":[{"headword":"empirical","pos":"adjective","cefr":"C1","senses":[{"number":"1","def_en":"based on experiments or experience","def_cn":"以实验或经验为依据的","examples":[{"en":"empirical evidence","cn":"实证依据"}]}]}],"collins":{"star_rating":2,"entries":[{"headword":"empirical","senses":[{"index":1,"pos":"ADJ","pos_tips":"形容词","def_text":"Empirical evidence or study relies on practical experience rather than theories. 实证的","examples":[{"en":"empirical data","cn":"实验数据"}]}]}]}}`,
				},
			}},
		})
	}))
	defer llmSrv.Close()

	body, _ := json.Marshal(map[string]any{
		"word": "empirical",
		"mode": "ai",
		"llm": map[string]any{
			"base_url": llmSrv.URL,
			"api_key":  "sk-dict-test",
			"model":    "dict-model",
		},
	})
	reqOK := httptest.NewRequest(http.MethodPost, "/api/tools/dictionary", bytes.NewReader(body))
	reqOK.Header.Set("Authorization", "Bearer "+tok)
	reqOK.Header.Set("Content-Type", "application/json")
	rrOK := httptest.NewRecorder()
	h.ServeHTTP(rrOK, reqOK)
	if rrOK.Code != 200 {
		t.Fatalf("POST /api/tools/dictionary failed: %d (%s)", rrOK.Code, rrOK.Body.String())
	}
	var out struct {
		OK     bool                         `json:"ok"`
		Result tools.DictionaryLookupResult `json:"result"`
	}
	if err := json.Unmarshal(rrOK.Body.Bytes(), &out); err != nil || !out.OK {
		t.Fatalf("decode dict route response failed: %v (%s)", err, rrOK.Body.String())
	}
	if len(out.Result.Oxford) != 1 || out.Result.Collins == nil || out.Result.Collins.StarRating != 2 {
		t.Fatalf("unexpected Oxford/Collins route payload: %+v", out.Result)
	}
}
