package monitor

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

func TestHolosReporterSection7PayloadsAndPush(t *testing.T) {
	var (
		mu          sync.Mutex
		connectBody map[string]any
		syncBody    map[string]any
		pushBody    map[string]any
		pushAuth    string
	)
	connectedCh := make(chan struct{}, 1)
	syncedCh := make(chan struct{}, 1)
	pushedCh := make(chan struct{}, 1)

	holosSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		mu.Lock()
		defer mu.Unlock()
		switch r.URL.Path {
		case "/api/v1/program/connect":
			connectBody = body
			select {
			case connectedCh <- struct{}{}:
			default:
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ok": true,
				"connection": map[string]any{
					"sync_token":     "sync_tok_test_123",
					"callback_token": "cb_tok_test_456",
				},
			})
		case "/api/v1/program/sync":
			syncBody = body
			select {
			case syncedCh <- struct{}{}:
			default:
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"ok": true})
		case "/api/v1/program/user-account":
			pushBody = body
			pushAuth = r.Header.Get("Authorization")
			select {
			case pushedCh <- struct{}{}:
			default:
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"ok": true})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer holosSrv.Close()

	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)
	t.Setenv("HOLOS_BASE_URL", holosSrv.URL)
	t.Setenv("HOLOS_CLIENT_ID", "logos_client_test")
	t.Setenv("HOLOS_CLIENT_SECRET", "logos_secret_test")
	t.Setenv("LOGOS_PUBLIC_URL", "https://logos.lmliheng.work")

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	ctrl := StartHolosReporter(ctx, cfg, store, "1.7.6", func(context.Context) MetricsSnapshot {
		return MetricsSnapshot{
			UsersCount:     2,
			PythonWorkerUp: true,
			UserAccounts: map[string]UserAccountSummary{
				"sub_nars": {
					Username:    "nars",
					DisplayName: "Nars",
					Role:        "博学（Paideia）",
					Status:      "normal",
					Summary:     "博学（Paideia） · 云端已用 12.0 MB / 128 MB",
				},
			},
		}
	})

	select {
	case <-connectedCh:
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for /api/v1/program/connect")
	}

	ctrl.SyncNow()
	select {
	case <-syncedCh:
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for /api/v1/program/sync")
	}

	if err := ctrl.PushUserAccount(ctx, "sub_nars", UserAccountSummary{
		Username:    "nars",
		DisplayName: "Nars",
		Role:        "博学（Paideia）",
		Status:      "normal",
	}); err != nil {
		t.Fatalf("PushUserAccount: %v", err)
	}
	select {
	case <-pushedCh:
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for /api/v1/program/user-account")
	}

	mu.Lock()
	defer mu.Unlock()
	for name, payload := range map[string]map[string]any{"connect": connectBody, "sync": syncBody} {
		if payload["icon_url"] != "https://logos.lmliheng.work/logos.png" {
			t.Fatalf("%s icon_url = %v, want https://logos.lmliheng.work/logos.png", name, payload["icon_url"])
		}
		if !strings.Contains(payload["description"].(string), "Logos") {
			t.Fatalf("%s description missing: %v", name, payload["description"])
		}
		entries, _ := payload["entries"].(map[string]any)
		if entries["official_url"] != "https://logos.lmliheng.work/portal" ||
			entries["web_url"] != "https://logos.lmliheng.work/" ||
			entries["desktop_download_url"] != "https://logos.lmliheng.work/downloads/Logos-v1.7.6-Setup.exe" ||
			entries["mobile_download_url"] != "https://logos.lmliheng.work/downloads/Logos-v1.7.6.apk" {
			t.Fatalf("%s entries unexpected: %#v", name, entries)
		}
		dataMap, _ := payload["data"].(map[string]any)
		accts, _ := dataMap["user_accounts"].(map[string]any)
		if _, ok := accts["sub_nars"]; !ok {
			t.Fatalf("%s data.user_accounts missing sub_nars: %#v", name, dataMap)
		}
	}

	if pushAuth != "Bearer sync_tok_test_123" {
		t.Fatalf("unexpected push auth header: %q", pushAuth)
	}
	if pushBody["holos_sub"] != "sub_nars" || pushBody["client_id"] != "logos_client_test" {
		t.Fatalf("unexpected pushBody: %#v", pushBody)
	}
}
