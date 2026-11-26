package monitor

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"runtime"
	"strings"
	"time"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

type MetricsSnapshot struct {
	UsersCount     int  `json:"users_count"`
	BooksCount     int  `json:"books_count"`
	DocsCount      int  `json:"docs_count"`
	PythonWorkerUp bool `json:"python_worker_up"`
}

// StartHolosReporter performs the one-time Holos monitor handshake (POST /api/v1/program/connect)
// and sends periodic health/telemetry heartbeats (POST /api/v1/program/sync) every 15 seconds.
func StartHolosReporter(ctx context.Context, cfg *config.Config, store *db.Store, version string, metricsFn func(context.Context) MetricsSnapshot) {
	snap := cfg.Snapshot()
	baseURL := strings.TrimRight(strings.TrimSpace(snap.HolosBaseURL), "/")
	if baseURL == "" || strings.TrimSpace(snap.HolosClientID) == "" || strings.TrimSpace(snap.HolosClientSecret) == "" {
		return
	}

	port := snap.HolosMonitorPort
	if port <= 0 {
		port = snap.Port
	}
	host := strings.TrimSpace(snap.HolosMonitorHost)
	if host == "" {
		host = "127.0.0.1"
	}

	rep := &reporter{
		cfg:       cfg,
		store:     store,
		baseURL:   baseURL,
		clientID:  strings.TrimSpace(snap.HolosClientID),
		secret:    strings.TrimSpace(snap.HolosClientSecret),
		host:      host,
		port:      port,
		publicURL: strings.TrimRight(strings.TrimSpace(snap.PublicURL), "/"),
		version:   version,
		http:      &http.Client{Timeout: 8 * time.Second},
		metricsFn: metricsFn,
	}
	rep.syncToken = rep.loadMetaToken()

	go rep.run(ctx)
}

type reporter struct {
	cfg       *config.Config
	store     *db.Store
	baseURL   string
	clientID  string
	secret    string
	host      string
	port      int
	publicURL string
	version   string
	syncToken string
	http      *http.Client
	metricsFn func(context.Context) MetricsSnapshot
}

func (r *reporter) loadMetaToken() string {
	if r.store == nil {
		return ""
	}
	var tok string
	err := r.store.DB.QueryRow(`SELECT value FROM meta WHERE key = 'holos_sync_token'`).Scan(&tok)
	if err != nil && err != sql.ErrNoRows {
		return ""
	}
	return strings.TrimSpace(tok)
}

func (r *reporter) saveMetaToken(tok string) {
	if r.store == nil || tok == "" {
		return
	}
	_, _ = r.store.DB.Exec(`
		INSERT INTO meta (key, value) VALUES ('holos_sync_token', ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value
	`, tok)
}

func (r *reporter) buildData(ctx context.Context) map[string]any {
	m := MetricsSnapshot{}
	if r.metricsFn != nil {
		m = r.metricsFn(ctx)
	}
	return map[string]any{
		"users_count":      m.UsersCount,
		"books_count":      m.BooksCount,
		"docs_count":       m.DocsCount,
		"goroutines":       runtime.NumGoroutine(),
		"python_worker_up": m.PythonWorkerUp,
		"portal_port":      4005,
		"server_port":      r.port,
	}
}

func (r *reporter) connect(ctx context.Context) bool {
	pub := r.publicURL
	if pub == "" {
		pub = "https://logos.lmliheng.work"
	}
	payload := map[string]any{
		"client_id":     r.clientID,
		"client_secret": r.secret,
		"service_host":  r.host,
		"service_port":  r.port,
		"health_path":   "/api/system/status",
		"version":       r.version,
		"redirect_uris": []string{
			pub + "/oauth/callback",
			"http://127.0.0.1/callback",
			"logos://oauth/callback",
			"http://64.83.0.75:4005/oauth/callback",
		},
		"data": r.buildData(ctx),
	}
	raw, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.baseURL+"/api/v1/program/connect", bytes.NewReader(raw))
	if err != nil {
		return false
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := r.http.Do(req)
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return false
	}
	var out struct {
		OK         bool `json:"ok"`
		Connection struct {
			SyncToken string `json:"sync_token"`
		} `json:"connection"`
	}
	if json.NewDecoder(resp.Body).Decode(&out) == nil && out.Connection.SyncToken != "" {
		r.syncToken = out.Connection.SyncToken
		r.saveMetaToken(r.syncToken)
		log.Printf("[HolosMonitor] 已建立连接与同步凭证 (client_id=%s, host=%s:%d)", r.clientID, r.host, r.port)
		return true
	}
	return false
}

func (r *reporter) syncOnce(ctx context.Context, statusOverride string) bool {
	if r.syncToken == "" && !r.connect(ctx) {
		return false
	}
	data := r.buildData(ctx)
	status := "online"
	if statusOverride != "" {
		status = statusOverride
	} else if up, _ := data["python_worker_up"].(bool); !up {
		status = "degraded"
	}
	payload := map[string]any{
		"client_id":    r.clientID,
		"service_host": r.host,
		"service_port": r.port,
		"health_path":  "/api/system/status",
		"version":      r.version,
		"status":       status,
		"data":         data,
	}
	raw, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.baseURL+"/api/v1/program/sync", bytes.NewReader(raw))
	if err != nil {
		return false
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+r.syncToken)
	req.Header.Set("X-Client-Secret", r.secret)

	resp, err := r.http.Do(req)
	if err != nil {
		return false
	}
	_ = resp.Body.Close()
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		r.syncToken = ""
		return false
	}
	return resp.StatusCode < 300
}

func (r *reporter) run(ctx context.Context) {
	// Always perform one initial handshake/sync at boot so host/port/redirect_uris stay fresh
	r.connect(ctx)

	tk := time.NewTicker(15 * time.Second)
	defer tk.Stop()
	for {
		select {
		case <-ctx.Done():
			offCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			r.syncOnce(offCtx, "offline")
			cancel()
			return
		case <-tk.C:
			r.syncOnce(ctx, "")
		}
	}
}
