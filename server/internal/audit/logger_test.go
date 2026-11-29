package audit

import (
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"

	"logos-server/internal/db"
)

func TestCloudLogsQueryRedactAndExport(t *testing.T) {
	tmp := t.TempDir()
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	_, err = store.DB.Exec(`
		INSERT INTO users (id, holos_sub, username, display_name, email, password_hash, quota_bytes, created_at, updated_at)
		VALUES ('u_alice', 'sub_1', 'alice', 'Alice', 'alice@example.com', 'hash', 67108864, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
	`)
	if err != nil {
		t.Fatalf("seed user: %v", err)
	}

	logger := NewLogger(store)
	logger.Log(Entry{
		Level:      LevelInfo,
		Category:   "auth",
		UserID:     "u_alice",
		ClientType: "web",
		Action:     "sso_login",
		Summary:    "Holos SSO 登录成功",
		Detail:     "client=web key=sk-secretvalue123456",
		RemoteIP:   "1.2.3.4",
	})
	logger.Log(Entry{
		Level:      LevelError,
		Category:   "chat",
		UserID:     "u_bob",
		UserLabel:  "Bob (bob@example.com)",
		ClientType: "desktop",
		Action:     "chat_run_error",
		Summary:    "上游响应超时",
		Detail:     "token=ghp_supersecret9876",
		RemoteIP:   "5.6.7.8",
	})

	all, total, err := logger.Query(Filter{Limit: 10})
	if err != nil || total != 2 || len(all) != 2 {
		t.Fatalf("Query all failed: total=%d len=%d err=%v", total, len(all), err)
	}
	// Newest entry first
	if all[0].Action != "chat_run_error" || strings.Contains(all[0].Detail, "supersecret") {
		t.Fatalf("expected secret redacted and newest first, got %+v", all[0])
	}
	if all[1].UserLabel != "Alice (alice@example.com)" || strings.Contains(all[1].Detail, "secretvalue") {
		t.Fatalf("expected resolved user label and redacted key, got %+v", all[1])
	}

	// Filter by expression parser
	f := ParseFilterExpression("user=u_alice category=auth", "")
	onlyAlice, cnt, err := logger.Query(f)
	if err != nil || cnt != 1 || len(onlyAlice) != 1 || onlyAlice[0].UserID != "u_alice" {
		t.Fatalf("ParseFilterExpression failed: cnt=%d entries=%+v err=%v", cnt, onlyAlice, err)
	}

	// User summary
	sums, tot, errs, err := logger.SummarizeByUser(10)
	if err != nil || tot != 2 || errs != 1 || len(sums) != 2 {
		t.Fatalf("SummarizeByUser failed: tot=%d errs=%d sums=%+v err=%v", tot, errs, sums, err)
	}

	// CSV + JSON Export
	csvBytes, nCSV, err := logger.ExportCSV(Filter{})
	if err != nil || nCSV != 2 || !strings.Contains(string(csvBytes), "Holos SSO 登录成功") || strings.Contains(string(csvBytes), "secretvalue") {
		t.Fatalf("ExportCSV unexpected: n=%d err=%v", nCSV, err)
	}
	jsonBytes, nJSON, err := logger.ExportJSON(Filter{Level: LevelError})
	if err != nil || nJSON != 1 {
		t.Fatalf("ExportJSON unexpected: n=%d err=%v", nJSON, err)
	}
	var parsed map[string]any
	if err := json.Unmarshal(jsonBytes, &parsed); err != nil {
		t.Fatalf("ExportJSON invalid JSON: %v", err)
	}
	_ = filepath.Base(tmp)
}
