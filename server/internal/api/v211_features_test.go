package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func extractHolosFields(t *testing.T, resp map[string]any) map[string]any {
	t.Helper()
	out := map[string]any{}
	rawList, _ := resp["fields"].([]any)
	for _, it := range rawList {
		m, _ := it.(map[string]any)
		if name, _ := m["name"].(string); name != "" {
			out[name] = m["value"]
		}
	}
	return out
}

func TestHolosDefaultPromptsArePrepopulated(t *testing.T) {
	_, _, _, _, _, srv := setupV210TestEnv(t)
	h := srv.Handler()

	callAction := func(panelID, actionID string, extra map[string]any) map[string]any {
		t.Helper()
		raw, _ := json.Marshal(map[string]any{
			"panel_id":  panelID,
			"action_id": actionID,
			"extra":     extra,
		})
		req := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(raw))
		req.Header.Set("X-Holos-Callback-Token", "test-holos-tok")
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("%s/%s returned %d: %s", panelID, actionID, w.Code, w.Body.String())
		}
		var out map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
			t.Fatalf("decode %s: %v", actionID, err)
		}
		return out
	}

	asst := extractHolosFields(t, callAction("agent_assistant_cfg", "get_assistant_cfg", nil))
	prompt, _ := asst["system_prompt_override"].(string)
	ref, _ := asst["default_system_prompt_ref"].(string)
	if strings.TrimSpace(prompt) == "" || strings.TrimSpace(ref) == "" {
		t.Fatalf("expected non-empty pre-populated assistant prompt & ref, got len(prompt)=%d len(ref)=%d", len(prompt), len(ref))
	}
	if prompt != ref {
		t.Fatalf("expected blank override to pre-populate built-in default prompt")
	}

	teach := extractHolosFields(t, callAction("agent_teaching_cfg", "get_teaching_cfg", nil))
	for _, pair := range [][2]string{
		{"coordinator_prompt", "default_coordinator_prompt_ref"},
		{"subagent_prompt", "default_subagent_prompt_ref"},
		{"coordinator_sync_prompt", "default_sync_prompt_ref"},
	} {
		val, _ := teach[pair[0]].(string)
		defVal, _ := teach[pair[1]].(string)
		if strings.TrimSpace(val) == "" || strings.TrimSpace(defVal) == "" {
			t.Fatalf("expected non-empty %s and %s, got len=%d/%d", pair[0], pair[1], len(val), len(defVal))
		}
	}
}

func TestOfficialAIConfigEncryptionAndQuotaMultipliers(t *testing.T) {
	store, _, _, _, rtMgr, srv := setupV210TestEnv(t)
	h := srv.Handler()

	// Verify exact membership multipliers
	want := map[string]int{
		"arche":   0,
		"paideia": 0,
		"dianoia": 1,
		"noesis":  2,
		"ergon":   5,
	}
	for tierID, exp := range want {
		if got := OfficialQuotaMultiplier(tierID); got != exp {
			t.Fatalf("OfficialQuotaMultiplier(%q) = %d, want %d", tierID, got, exp)
		}
	}

	callHolos := func(actionID string, extra map[string]any) map[string]any {
		t.Helper()
		raw, _ := json.Marshal(map[string]any{
			"panel_id":  "official_ai_cfg",
			"action_id": actionID,
			"extra":     extra,
		})
		req := httptest.NewRequest(http.MethodPost, "/api/holos/actions", bytes.NewReader(raw))
		req.Header.Set("X-Holos-Callback-Token", "test-holos-tok")
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("%s failed %d: %s", actionID, w.Code, w.Body.String())
		}
		var out map[string]any
		_ = json.Unmarshal(w.Body.Bytes(), &out)
		return out
	}

	saveRes := callHolos("save_official_ai_cfg", map[string]any{
		"enabled":           true,
		"provider":          "openai",
		"base_url":          "https://api.example.com/v1",
		"api_key":           "sk-secret-official-987654321",
		"models":            "gemini-2.5-flash, gpt-oss-120b",
		"default_model":     "gemini-2.5-flash",
		"thinking_level":    "auto",
		"base_daily_tokens": 12000,
	})
	if ok, _ := saveRes["ok"].(bool); !ok {
		t.Fatalf("save_official_ai_cfg not ok: %+v", saveRes)
	}

	// GET must mask the key and never return plaintext
	getRes := callHolos("get_official_ai_cfg", nil)
	if strings.Contains(strings.ToLower(mustJSON(getRes)), "sk-secret-official-987654321") {
		t.Fatalf("official AI plaintext api key leaked in get_official_ai_cfg")
	}
	fields := extractHolosFields(t, getRes)
	if fields["base_daily_tokens"] != float64(12000) {
		t.Fatalf("expected base_daily_tokens=12000, got %v", fields["base_daily_tokens"])
	}

	// Saving with blank api_key preserves the previously saved encrypted key
	callHolos("save_official_ai_cfg", map[string]any{
		"enabled":           true,
		"provider":          "openai",
		"base_url":          "https://api.example.com/v1",
		"api_key":           "",
		"models":            "gemini-2.5-flash",
		"default_model":     "gemini-2.5-flash",
		"thinking_level":    "auto",
		"base_daily_tokens": 15000,
	})
	if strings.TrimSpace(rtMgr.OfficialAI().APIKeyEnc) == "" {
		t.Fatalf("expected APIKeyEnc to remain populated when saving with blank key")
	}

	// Seed a user & check status endpoint returns base_daily_tokens = 15000
	uid := "u_off_1"
	if _, err := store.DB.Exec(`INSERT INTO users (id, email, username, display_name, password_hash, quota_bytes, created_at, updated_at) VALUES (?, 'off@example.com', 'offuser', 'Off Tester', 'x', 67108864, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`, uid); err != nil {
		t.Fatalf("seed user: %v", err)
	}
	st := srv.buildOfficialAIStatus(uid)
	if st.BaseDailyTokens != 15000 || !st.Enabled || !st.Configured {
		t.Fatalf("unexpected official status: %+v", st)
	}
	if st.Multiplier != 0 {
		t.Fatalf("new user (arche) should have 0x multiplier, got %d", st.Multiplier)
	}
}

func TestInfoVaultLiveAPIBlocksSSRF(t *testing.T) {
	store, authSvc, _, _, _, srv := setupV210TestEnv(t)
	uid := "u_iv_ssrf"
	if _, err := store.DB.Exec(`INSERT INTO users (id, email, username, display_name, password_hash, quota_bytes, created_at, updated_at) VALUES (?, 'ssrf@example.com', 'ssrfuser', 'SSRF Tester', 'x', 67108864, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`, uid); err != nil {
		t.Fatalf("seed user: %v", err)
	}
	tok := authSvc.IssueToken(uid)

	for _, badURL := range []string{
		"http://127.0.0.1:8080/secret",
		"http://localhost/admin",
		"http://169.254.169.254/latest/meta-data/",
		"http://10.0.0.1/internal",
	} {
		raw, _ := json.Marshal(map[string]any{"url": badURL, "method": "GET"})
		req := httptest.NewRequest(http.MethodPost, "/api/infovault/live-api", bytes.NewReader(raw))
		req.Header.Set("Authorization", "Bearer "+tok)
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		srv.Handler().ServeHTTP(w, req)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("expected SSRF block (400) for %s, got %d: %s", badURL, w.Code, w.Body.String())
		}
	}
}

func mustJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}
