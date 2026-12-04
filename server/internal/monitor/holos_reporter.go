package monitor

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"runtime"
	"strings"
	"sync"
	"time"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

type PanelItem struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	Subtitle string `json:"subtitle"`
	Status   string `json:"status,omitempty"`
}

type PanelFieldOption struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

type PanelActionField struct {
	Name        string             `json:"name"`
	Label       string             `json:"label"`
	Type        string             `json:"type"` // text | textarea | number | select | boolean | json
	Value       any                `json:"value,omitempty"`
	Placeholder string             `json:"placeholder,omitempty"`
	Required    bool               `json:"required,omitempty"`
	Options     []PanelFieldOption `json:"options,omitempty"`
}

type PanelAction struct {
	ID               string             `json:"id"`
	Label            string             `json:"label"`
	Style            string             `json:"style,omitempty"`
	Scope            string             `json:"scope,omitempty"`
	Confirm          string             `json:"confirm,omitempty"`
	InputPrompt      string             `json:"input_prompt,omitempty"`
	InputDefault     string             `json:"input_default,omitempty"`
	InputRequired    bool               `json:"input_required,omitempty"`
	InputMultiline   bool               `json:"input_multiline,omitempty"`
	ModalFetchAction string             `json:"modal_fetch_action,omitempty"`
	Fields           []PanelActionField `json:"fields,omitempty"`
}

type Panel struct {
	ID          string        `json:"id"`
	Title       string        `json:"title"`
	Description string        `json:"description,omitempty"`
	Items       []PanelItem   `json:"items"`
	Actions     []PanelAction `json:"actions"`
}

type MetricsSnapshot struct {
	UsersCount     int     `json:"users_count"`
	BooksCount     int     `json:"books_count"`
	DocsCount      int     `json:"docs_count"`
	SharesTotal    int     `json:"shares_total"`
	SharesPending  int     `json:"shares_pending"`
	SharesApproved int     `json:"shares_approved"`
	PythonWorkerUp bool    `json:"python_worker_up"`
	HolosPanels    []Panel `json:"-"`
}

// Controller exposes runtime Holos monitor controls (immediate panel sync + callback token verification).
type Controller struct {
	rep *reporter
}

func (c *Controller) SyncNow() {
	if c == nil || c.rep == nil {
		return
	}
	select {
	case c.rep.syncTrigger <- struct{}{}:
	default:
	}
}

func (c *Controller) VerifyCallbackToken(presented string) bool {
	if c == nil || c.rep == nil {
		return false
	}
	presented = strings.TrimSpace(presented)
	if presented == "" {
		return false
	}
	c.rep.mu.RLock()
	expected := c.rep.callbackToken
	c.rep.mu.RUnlock()
	if expected == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(presented), []byte(expected)) == 1
}

// StartHolosReporter performs the Holos monitor handshake (POST /api/v1/program/connect)
// and sends periodic health/telemetry + moderation panel heartbeats (POST /api/v1/program/sync).
func StartHolosReporter(ctx context.Context, cfg *config.Config, store *db.Store, version string, metricsFn func(context.Context) MetricsSnapshot) *Controller {
	snap := cfg.Snapshot()
	baseURL := strings.TrimRight(strings.TrimSpace(snap.HolosBaseURL), "/")

	port := snap.HolosMonitorPort
	if port <= 0 {
		port = snap.Port
	}
	host := strings.TrimSpace(snap.HolosMonitorHost)
	if host == "" {
		host = "127.0.0.1"
	}
	cbURL := strings.TrimRight(strings.TrimSpace(snap.HolosCallbackURL), "/")
	if cbURL == "" {
		cbURL = fmt.Sprintf("http://%s:%d", host, port)
	}

	rep := &reporter{
		cfg:         cfg,
		store:       store,
		baseURL:     baseURL,
		clientID:    strings.TrimSpace(snap.HolosClientID),
		secret:      strings.TrimSpace(snap.HolosClientSecret),
		host:        host,
		port:        port,
		callbackURL: cbURL,
		publicURL:   strings.TrimRight(strings.TrimSpace(snap.PublicURL), "/"),
		version:     version,
		http:        &http.Client{Timeout: 8 * time.Second},
		metricsFn:   metricsFn,
		syncTrigger: make(chan struct{}, 4),
	}
	rep.syncToken = rep.loadMeta("holos_sync_token")
	rep.callbackToken = strings.TrimSpace(snap.HolosCallbackTok)
	if rep.callbackToken == "" {
		rep.callbackToken = rep.loadMeta("holos_callback_token")
	}
	if rep.callbackToken == "" {
		rep.callbackToken = generateCallbackToken()
		rep.saveMeta("holos_callback_token", rep.callbackToken)
	}

	ctrl := &Controller{rep: rep}
	if baseURL != "" && rep.clientID != "" && rep.secret != "" {
		go rep.run(ctx)
	}
	return ctrl
}

type reporter struct {
	mu            sync.RWMutex
	cfg           *config.Config
	store         *db.Store
	baseURL       string
	clientID      string
	secret        string
	host          string
	port          int
	callbackURL   string
	callbackToken string
	publicURL     string
	version       string
	syncToken     string
	http          *http.Client
	metricsFn     func(context.Context) MetricsSnapshot
	syncTrigger   chan struct{}
}

func generateCallbackToken() string {
	b := make([]byte, 24)
	_, _ = rand.Read(b)
	return "hls_cb_" + hex.EncodeToString(b)
}

func (r *reporter) loadMeta(key string) string {
	if r.store == nil {
		return ""
	}
	var tok string
	err := r.store.DB.QueryRow(`SELECT value FROM meta WHERE key = ?`, key).Scan(&tok)
	if err != nil && err != sql.ErrNoRows {
		return ""
	}
	return strings.TrimSpace(tok)
}

func (r *reporter) saveMeta(key, tok string) {
	if r.store == nil || tok == "" {
		return
	}
	_, _ = r.store.DB.Exec(`
		INSERT INTO meta (key, value) VALUES (?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value
	`, key, tok)
}

func (r *reporter) buildData(ctx context.Context) map[string]any {
	m := MetricsSnapshot{}
	if r.metricsFn != nil {
		m = r.metricsFn(ctx)
	}
	panels := m.HolosPanels
	if panels == nil {
		panels = []Panel{}
	}
	return map[string]any{
		"users_count":      m.UsersCount,
		"books_count":      m.BooksCount,
		"docs_count":       m.DocsCount,
		"shares_total":     m.SharesTotal,
		"shares_pending":   m.SharesPending,
		"shares_approved":  m.SharesApproved,
		"goroutines":       runtime.NumGoroutine(),
		"python_worker_up": m.PythonWorkerUp,
		"portal_port":      4005,
		"server_port":      r.port,
		"holos_panels":     panels,
	}
}

func (r *reporter) connect(ctx context.Context) bool {
	pub := r.publicURL
	if pub == "" {
		pub = "https://logos.lmliheng.work"
	}
	r.mu.RLock()
	cbTok := r.callbackToken
	r.mu.RUnlock()

	payload := map[string]any{
		"client_id":      r.clientID,
		"client_secret":  r.secret,
		"service_host":   r.host,
		"service_port":   r.port,
		"health_path":    "/api/system/status",
		"version":        r.version,
		"callback_url":   r.callbackURL,
		"callback_token": cbTok,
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
			SyncToken     string `json:"sync_token"`
			CallbackToken string `json:"callback_token"`
		} `json:"connection"`
	}
	if json.NewDecoder(resp.Body).Decode(&out) == nil && out.Connection.SyncToken != "" {
		r.mu.Lock()
		r.syncToken = out.Connection.SyncToken
		if out.Connection.CallbackToken != "" {
			r.callbackToken = out.Connection.CallbackToken
			r.saveMeta("holos_callback_token", out.Connection.CallbackToken)
		}
		r.mu.Unlock()
		r.saveMeta("holos_sync_token", out.Connection.SyncToken)
		log.Printf("[HolosMonitor] 已建立连接与审核回调通道 (client_id=%s, callback=%s)", r.clientID, r.callbackURL)
		return true
	}
	return false
}

func (r *reporter) syncOnce(ctx context.Context, statusOverride string) bool {
	r.mu.RLock()
	syncTok := r.syncToken
	cbTok := r.callbackToken
	r.mu.RUnlock()

	if syncTok == "" {
		if !r.connect(ctx) {
			return false
		}
		r.mu.RLock()
		syncTok = r.syncToken
		cbTok = r.callbackToken
		r.mu.RUnlock()
	}

	data := r.buildData(ctx)
	status := "online"
	if statusOverride != "" {
		status = statusOverride
	} else if up, _ := data["python_worker_up"].(bool); !up {
		status = "degraded"
	}
	payload := map[string]any{
		"client_id":      r.clientID,
		"service_host":   r.host,
		"service_port":   r.port,
		"health_path":    "/api/system/status",
		"version":        r.version,
		"status":         status,
		"callback_url":   r.callbackURL,
		"callback_token": cbTok,
		"data":           data,
	}
	raw, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.baseURL+"/api/v1/program/sync", bytes.NewReader(raw))
	if err != nil {
		return false
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+syncTok)
	req.Header.Set("X-Client-Secret", r.secret)

	resp, err := r.http.Do(req)
	if err != nil {
		return false
	}
	_ = resp.Body.Close()
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		r.mu.Lock()
		r.syncToken = ""
		r.mu.Unlock()
		return false
	}
	return resp.StatusCode < 300
}

func (r *reporter) run(ctx context.Context) {
	// Always perform one initial handshake/sync at boot so host/port/redirect_uris/callback stay fresh.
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
		case <-r.syncTrigger:
			r.syncOnce(ctx, "")
		case <-tk.C:
			r.syncOnce(ctx, "")
		}
	}
}
