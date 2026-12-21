package ai

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"logos-server/internal/audit"
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/infovault"
	"logos-server/internal/kb"
	"logos-server/internal/locks"
	"logos-server/internal/runtimecfg"
	"logos-server/internal/scheduler"
	"logos-server/internal/tools"
)

type Session struct {
	ID               string `json:"id"`
	Title            string `json:"title"`
	PermissionPolicy string `json:"permission_policy"`
	ActiveRunID      string `json:"active_run_id,omitempty"`
	Archived         bool   `json:"archived,omitempty"`
	ArchivedAt       string `json:"archived_at,omitempty"`
	CreatedAt        string `json:"created_at"`
	UpdatedAt        string `json:"updated_at"`
}

type ChatSegment struct {
	Type           string          `json:"type"`              // thinking | tool | text | ask_user | password_prompt
	Content        string          `json:"content,omitempty"` // thinking or text content
	Tool           *ToolCallRecord `json:"tool,omitempty"`    // tool call snapshot
	Ask            *AskUserPrompt  `json:"ask,omitempty"`     // interactive ask_user card snapshot
	PasswordPrompt *PasswordPrompt `json:"password_prompt,omitempty"`
	Done           bool            `json:"done,omitempty"` // true when segment finished
}

type Message struct {
	ID         string           `json:"id"`
	SessionID  string           `json:"session_id"`
	Role       string           `json:"role"` // user | assistant | tool
	Content    string           `json:"content"`
	Reasoning  string           `json:"reasoning,omitempty"`
	ToolCalls  []ToolCallRecord `json:"tool_calls,omitempty"`
	Segments   []ChatSegment    `json:"segments,omitempty"`
	ToolCallID string           `json:"tool_call_id,omitempty"`
	Metadata   map[string]any   `json:"metadata,omitempty"`
	CreatedAt  string           `json:"created_at"`
}

type ToolCallRecord struct {
	ID        string         `json:"id"`
	Name      string         `json:"name"`
	Args      string         `json:"arguments"`
	Progress  *int           `json:"progress,omitempty"`
	Stage     string         `json:"stage,omitempty"`
	Processed int64          `json:"processed,omitempty"`
	Total     int64          `json:"total,omitempty"`
	Result    *tools.Result  `json:"result,omitempty"`
	Error     string         `json:"error,omitempty"`
	Extra     map[string]any `json:"extra,omitempty"`
}

type SessionFileRecord struct {
	ID          string `json:"id"`
	Filename    string `json:"filename"`
	FilePath    string `json:"file_path"`
	DownloadURL string `json:"download_url,omitempty"`
	FileKind    string `json:"file_kind"` // upload | intermediate | output
	SizeBytes   int64  `json:"size_bytes"`
	CreatedAt   string `json:"created_at"`
}

type StreamEvent struct {
	Type string `json:"type"` // session | run | delta | reasoning | tool_start | tool_progress | tool_result | proposal | rollback | done | error
	Data any    `json:"data"`
}

type SequencedEvent struct {
	Seq   int         `json:"seq"`
	Event StreamEvent `json:"event"`
}

type RunSnapshot struct {
	ID             string           `json:"id"`
	OwnerID        string           `json:"-"`
	SessionID      string           `json:"session_id"`
	UserMsgID      string           `json:"user_msg_id,omitempty"`
	AssistantMsgID string           `json:"assistant_msg_id,omitempty"`
	Status         string           `json:"status"` // running | waiting_user | completed | aborted | error
	Content        string           `json:"content,omitempty"`
	Reasoning      string           `json:"reasoning,omitempty"`
	ToolCalls      []ToolCallRecord `json:"tool_calls,omitempty"`
	Segments       []ChatSegment    `json:"segments,omitempty"`
	PendingAsk      *AskUserPrompt   `json:"pending_ask,omitempty"`
	PendingPassword *PasswordPrompt  `json:"pending_password,omitempty"`
	LastSeq         int              `json:"last_seq"`
	Error          string           `json:"error,omitempty"`
	CreatedAt      string           `json:"created_at"`
	UpdatedAt      string           `json:"updated_at"`
	FinishedAt     string           `json:"finished_at,omitempty"`
}

type LiveRun struct {
	ID              string
	OwnerID         string
	SessionID       string
	Cancel          context.CancelFunc
	mu              sync.Mutex
	userAborted     bool
	serverSuspended bool
	interjectCh     chan string
	askReplyCh      chan AskUserReply
	pwReplyCh       chan PasswordPromptReply
	events          []SequencedEvent
	subs            map[chan SequencedEvent]struct{}
	done            bool
	snapshot        RunSnapshot
	lastPersist     time.Time
}

type Assistant struct {
	cfg          *config.Config
	store        *db.Store
	kbMgr        *kb.Manager
	shareMgr     ShareAccessor
	socialMgr    SocialAccessor
	collabMgr    CollabAccessor
	authSvc      *auth.Service
	wbResolver   func(ownerID string) WorkbenchToolsConfig
	msResolver   func(ownerID string) auth.MetaSearchConfig
	archResolver func(ownerID string) auth.ArchivePolicy
	schedBinder  func(ownerID, docID string, item tools.PlanItem) (string, error)
	schedulerSvc *scheduler.Service
	infoVaultSvc *infovault.Service
	runtimeCfg   *runtimecfg.Manager
	pyWorker     *tools.PyWorker
	registry     *tools.Registry
	audit       *audit.Logger
	eventHook   func(ownerID, evtType string, payload any)
	usageHook   func(ownerID, profileID string, totalTokens int64)
	client      *http.Client
	sem         chan struct{}
	runsMu         sync.Mutex
	activeRuns     map[string]context.CancelFunc
	liveMu         sync.Mutex
	liveRuns       map[string]*LiveRun
	sessionLive    map[string]string
	localDocMu     sync.RWMutex
	sessionLocal   map[string]map[string]LocalDocRef
}

type ShareRefInput struct {
	ID           string `json:"id"`
	ChapterIndex *int   `json:"chapter_index,omitempty"`
}

type ShareChapterInfo struct {
	Title     string `json:"title"`
	GroupName string `json:"group_name,omitempty"`
	Content   string `json:"content"`
}

type ShareItemContext struct {
	ID          string             `json:"id"`
	Kind        string             `json:"kind"` // book | doc | image
	Title       string             `json:"title"`
	AuthorName  string             `json:"author_name"`
	Description string             `json:"description,omitempty"`
	Content     string             `json:"content,omitempty"`
	Chapters    []ShareChapterInfo `json:"chapters,omitempty"`
	ImagePath   string             `json:"image_path,omitempty"`
}

type ShareAccessor interface {
	GetShareContextForAI(id, viewerID string) (*ShareItemContext, error)
}

func NewAssistant(cfg *config.Config, store *db.Store, kbMgr *kb.Manager, reg *tools.Registry) *Assistant {
	maxAI := cfg.Snapshot().MaxConcurrentAI
	if maxAI <= 0 {
		maxAI = 8
	}
	transport := &http.Transport{
		DialContext: (&net.Dialer{
			Timeout:   20 * time.Second,
			KeepAlive: 30 * time.Second,
		}).DialContext,
		TLSHandshakeTimeout:   20 * time.Second,
		ResponseHeaderTimeout: 300 * time.Second,
		IdleConnTimeout:       120 * time.Second,
		MaxIdleConnsPerHost:   16,
	}
	asst := &Assistant{
		cfg:      cfg,
		store:    store,
		kbMgr:    kbMgr,
		registry: reg,
		// Keep Timeout = 0 so long streaming responses are governed cleanly by ctx rather than cut off mid-generation.
		client:      &http.Client{Transport: transport},
		sem:         make(chan struct{}, maxAI),
		activeRuns:   make(map[string]context.CancelFunc),
		liveRuns:     make(map[string]*LiveRun),
		sessionLive:  make(map[string]string),
		sessionLocal: make(map[string]map[string]LocalDocRef),
	}
	asst.markStaleRunsInterrupted()
	return asst
}

func (a *Assistant) SetAuditLogger(l *audit.Logger) {
	a.audit = l
}

func (a *Assistant) SetEventHook(fn func(ownerID, evtType string, payload any)) {
	a.eventHook = fn
}

func (a *Assistant) SetUsageHook(fn func(ownerID, profileID string, totalTokens int64)) {
	a.usageHook = fn
}

func (a *Assistant) SetRuntimeConfig(mgr *runtimecfg.Manager) {
	a.runtimeCfg = mgr
}

type promptCacheCtxKey string

const promptCacheKeyCtx promptCacheCtxKey = "logos_prompt_cache_key"

func WithPromptCacheKey(ctx context.Context, key string) context.Context {
	if strings.TrimSpace(key) == "" {
		return ctx
	}
	return context.WithValue(ctx, promptCacheKeyCtx, strings.TrimSpace(key))
}

func promptCacheKeyFromContext(ctx context.Context) string {
	if ctx == nil {
		return ""
	}
	v, _ := ctx.Value(promptCacheKeyCtx).(string)
	return strings.TrimSpace(v)
}

func derivePromptCacheKey(ownerID, sessionID string) string {
	sum := sha256.Sum256([]byte("logos-pcache-v1:" + ownerID + ":" + sessionID))
	return "logos_" + hex.EncodeToString(sum[:12])
}

func (a *Assistant) markStaleRunsInterrupted() {
	if a.store == nil || a.store.DB == nil {
		return
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, _ = a.store.DB.Exec(`
		UPDATE ai_runs
		SET status = 'suspended', error_msg = '服务端已完成重启或更新，上次运行中的 AI 进度已安全保存，点击「继续生成」可从断点续写', updated_at = ?, finished_at = ?
		WHERE status = 'running'
	`, now, now)
}

func (a *Assistant) ActiveRunCount() int {
	a.runsMu.Lock()
	defer a.runsMu.Unlock()
	cnt := 0
	for _, lr := range a.liveRuns {
		if lr == nil {
			continue
		}
		lr.mu.Lock()
		running := !lr.done
		lr.mu.Unlock()
		if running {
			cnt++
		}
	}
	return cnt
}

func (a *Assistant) SuspendActiveRuns() int {
	a.runsMu.Lock()
	var targets []*LiveRun
	for _, lr := range a.liveRuns {
		if lr == nil {
			continue
		}
		lr.mu.Lock()
		if !lr.done {
			lr.serverSuspended = true
			targets = append(targets, lr)
		}
		lr.mu.Unlock()
	}
	a.runsMu.Unlock()

	for _, lr := range targets {
		if lr.Cancel != nil {
			lr.Cancel()
		}
	}
	return len(targets)
}

func (a *Assistant) ListSessions() ([]Session, error) {
	return a.ListSessionsFor("")
}

func (a *Assistant) ListSessionsFor(ownerID string) ([]Session, error) {
	rows, err := a.store.DB.Query(`
		SELECT id, title, permission_policy, archived, archived_at, created_at, updated_at
		FROM chat_sessions
		WHERE owner_id = ? AND COALESCE(archived, 0) = 0
		ORDER BY updated_at DESC
		LIMIT 50
	`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []Session
	for rows.Next() {
		var s Session
		var archInt int
		if err := rows.Scan(&s.ID, &s.Title, &s.PermissionPolicy, &archInt, &s.ArchivedAt, &s.CreatedAt, &s.UpdatedAt); err != nil {
			return nil, err
		}
		s.Archived = archInt != 0
		a.runsMu.Lock()
		if rid := a.sessionLive[ownerID+":"+s.ID]; rid != "" {
			if lr := a.liveRuns[rid]; lr != nil {
				lr.mu.Lock()
				if !lr.done {
					s.ActiveRunID = rid
				}
				lr.mu.Unlock()
			}
		}
		a.runsMu.Unlock()
		list = append(list, s)
	}
	if list == nil {
		list = []Session{}
	}
	return list, nil
}

func (a *Assistant) CreateSession(title, policy string) (*Session, error) {
	return a.CreateSessionFor("", title, policy)
}

func (a *Assistant) CreateSessionFor(ownerID, title, policy string) (*Session, error) {
	if strings.TrimSpace(title) == "" {
		title = "新对话"
	}
	if policy == "" {
		policy = a.cfg.Snapshot().DefaultPolicy
	}
	now := time.Now().UTC().Format(time.RFC3339)
	s := &Session{
		ID:               uuid.NewString(),
		Title:            title,
		PermissionPolicy: policy,
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	_, err := a.store.DB.Exec(`
		INSERT INTO chat_sessions (id, owner_id, title, permission_policy, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)
	`, s.ID, ownerID, s.Title, s.PermissionPolicy, s.CreatedAt, s.UpdatedAt)
	return s, err
}

func (a *Assistant) RenameSessionFor(ownerID, sessionID, title string) (*Session, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return nil, fmt.Errorf("对话名称不能为空")
	}
	now := time.Now().UTC().Format(time.RFC3339)
	res, err := a.store.DB.Exec(`UPDATE chat_sessions SET title = ?, updated_at = ? WHERE id = ? AND owner_id = ?`,
		title, now, sessionID, ownerID)
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, fmt.Errorf("session not found")
	}
	return a.GetSessionFor(ownerID, sessionID)
}

func (a *Assistant) UpdateSessionPolicy(sessionID, policy string) error {
	return a.UpdateSessionPolicyFor("", sessionID, policy)
}

func (a *Assistant) UpdateSessionPolicyFor(ownerID, sessionID, policy string) error {
	_, err := a.store.DB.Exec(`UPDATE chat_sessions SET permission_policy = ?, updated_at = ? WHERE id = ? AND owner_id = ?`,
		policy, time.Now().UTC().Format(time.RFC3339), sessionID, ownerID)
	return err
}

func (a *Assistant) DeleteSession(sessionID string) error {
	return a.DeleteSessionFor("", sessionID)
}

func (a *Assistant) DeleteSessionFor(ownerID, sessionID string) error {
	// Remove ALL uploaded, intermediate, and output files bound to this conversation ONLY when the conversation is deleted.
	paths := map[string]bool{}
	rows, err := a.store.DB.Query(`SELECT file_path FROM session_attachments WHERE session_id = ? AND owner_id = ?`, sessionID, ownerID)
	if err == nil {
		for rows.Next() {
			var fp string
			if rows.Scan(&fp) == nil && fp != "" {
				paths[fp] = true
			}
		}
		rows.Close()
	}
	msgRows, err := a.store.DB.Query(`SELECT metadata_json, tool_calls_json FROM chat_messages WHERE session_id = ?`, sessionID)
	if err == nil {
		for msgRows.Next() {
			var rawMeta, rawTC string
			if msgRows.Scan(&rawMeta, &rawTC) == nil {
				if rawMeta != "" {
					var meta struct {
						Attachments []string `json:"attachments"`
					}
					if json.Unmarshal([]byte(rawMeta), &meta) == nil {
						for _, ap := range meta.Attachments {
							if ap != "" {
								paths[ap] = true
							}
						}
					}
				}
				if rawTC != "" {
					var tcs []ToolCallRecord
					if json.Unmarshal([]byte(rawTC), &tcs) == nil {
						for _, tc := range tcs {
							if tc.Result == nil {
								continue
							}
							for _, key := range []string{"file_path", "markdown_path", "pdf_path", "artifact_path", "output_path"} {
								if fp, ok := tc.Result.Data[key].(string); ok && fp != "" {
									paths[fp] = true
								}
							}
							if inter, ok := tc.Result.Data["intermediate_paths"].([]any); ok {
								for _, iv := range inter {
									if fp, ok := iv.(string); ok && fp != "" {
										paths[fp] = true
									}
								}
							}
						}
					}
				}
			}
		}
		msgRows.Close()
	}

	_, uploadsDir, artifactsDir := a.cfg.UserDirs(ownerID)
	absUp, _ := filepath.Abs(uploadsDir)
	absArt, _ := filepath.Abs(artifactsDir)
	isOwnedSessionDir := func(absFp string) bool {
		low := strings.ToLower(absFp)
		if absUp != "" && strings.HasPrefix(low, strings.ToLower(absUp+string(filepath.Separator))) {
			return true
		}
		if absArt != "" && strings.HasPrefix(low, strings.ToLower(absArt+string(filepath.Separator))) {
			return true
		}
		return false
	}
	for fp := range paths {
		if absFp, aErr := filepath.Abs(fp); aErr == nil && isOwnedSessionDir(absFp) {
			_ = os.Remove(absFp)
		}
	}
	_, _ = a.store.DB.Exec(`DELETE FROM session_attachments WHERE session_id = ? AND owner_id = ?`, sessionID, ownerID)
	_, err = a.store.DB.Exec(`DELETE FROM chat_sessions WHERE id = ? AND owner_id = ?`, sessionID, ownerID)
	return err
}

func (a *Assistant) RecordSessionAttachment(ownerID, sessionID, filename, filePath string, sizeBytes int64) {
	a.RecordSessionFile(ownerID, sessionID, filename, filePath, "", "upload", sizeBytes)
}

func (a *Assistant) RecordSessionFile(ownerID, sessionID, filename, filePath, downloadURL, fileKind string, sizeBytes int64) {
	if a == nil || a.store == nil || a.store.DB == nil {
		return
	}
	cleanPath := strings.TrimSpace(filePath)
	if cleanPath == "" {
		return
	}
	if sizeBytes <= 0 {
		if st, err := os.Stat(cleanPath); err == nil && !st.IsDir() {
			sizeBytes = st.Size()
		}
	}
	if strings.TrimSpace(filename) == "" {
		filename = filepath.Base(cleanPath)
	}
	fileKind = strings.TrimSpace(fileKind)
	if fileKind == "" {
		fileKind = "upload"
	}
	res, err := a.store.DB.Exec(`
		UPDATE session_attachments
		SET session_id = CASE WHEN ? != '' THEN ? ELSE session_id END,
		    filename = CASE WHEN ? != '' THEN ? ELSE filename END,
		    download_url = CASE WHEN ? != '' THEN ? ELSE download_url END,
		    file_kind = CASE WHEN ? != '' THEN ? ELSE file_kind END,
		    size_bytes = CASE WHEN ? > 0 THEN ? ELSE size_bytes END
		WHERE owner_id = ? AND file_path = ?
	`, sessionID, sessionID, filename, filename, downloadURL, downloadURL, fileKind, fileKind, sizeBytes, sizeBytes, ownerID, cleanPath)
	if err == nil {
		if n, _ := res.RowsAffected(); n > 0 {
			return
		}
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, _ = a.store.DB.Exec(`
		INSERT INTO session_attachments (id, owner_id, session_id, filename, file_path, download_url, file_kind, size_bytes, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), ownerID, sessionID, filename, cleanPath, downloadURL, fileKind, sizeBytes, now)
}

func (a *Assistant) ListSessionFiles(ownerID, sessionID string) []SessionFileRecord {
	if a == nil || a.store == nil || a.store.DB == nil || strings.TrimSpace(sessionID) == "" {
		return nil
	}
	rows, err := a.store.DB.Query(`
		SELECT id, filename, file_path, download_url, file_kind, size_bytes, created_at
		FROM session_attachments
		WHERE session_id = ? AND owner_id = ?
		ORDER BY created_at ASC
	`, sessionID, ownerID)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var list []SessionFileRecord
	for rows.Next() {
		var r SessionFileRecord
		if rows.Scan(&r.ID, &r.Filename, &r.FilePath, &r.DownloadURL, &r.FileKind, &r.SizeBytes, &r.CreatedAt) != nil {
			continue
		}
		if r.FilePath == "" {
			continue
		}
		if st, sErr := os.Stat(r.FilePath); sErr != nil || st.IsDir() {
			continue
		}
		list = append(list, r)
	}
	return list
}

type AttachmentMeta struct {
	Filename  string `json:"filename"`
	FilePath  string `json:"file_path"`
	RelPath   string `json:"rel_path,omitempty"`
	SizeBytes int64  `json:"size_bytes,omitempty"`
	IsImage   bool   `json:"is_image,omitempty"`
}

func cleanAttachmentDisplayName(base string) string {
	base = filepath.Base(strings.TrimSpace(base))
	if len(base) > 9 && base[8] == '_' {
		hexOK := true
		for i := 0; i < 8; i++ {
			c := base[i]
			if !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')) {
				hexOK = false
				break
			}
		}
		if hexOK && base[9:] != "" {
			return base[9:]
		}
	}
	return base
}

func (a *Assistant) buildAttachmentMetas(ownerID string, paths []string) []AttachmentMeta {
	if len(paths) == 0 {
		return nil
	}
	_, uploadsDir, _ := a.cfg.UserDirs(ownerID)
	cleanUpDir := filepath.Clean(uploadsDir)
	out := make([]AttachmentMeta, 0, len(paths))
	for _, raw := range paths {
		raw = strings.TrimSpace(raw)
		if raw == "" {
			continue
		}
		resolved := a.resolveAttachmentPath(ownerID, raw)
		if resolved == "" {
			resolved = raw
		}
		item := AttachmentMeta{
			Filename: cleanAttachmentDisplayName(resolved),
			FilePath: resolved,
			IsImage:  isImageAttachmentPath(resolved),
		}
		if st, err := os.Stat(resolved); err == nil && !st.IsDir() {
			item.SizeBytes = st.Size()
		}
		if rel, err := filepath.Rel(cleanUpDir, filepath.Clean(resolved)); err == nil && rel != "." && !strings.HasPrefix(rel, "..") {
			item.RelPath = filepath.ToSlash(rel)
		}
		out = append(out, item)
	}
	return out
}

func (a *Assistant) bindAttachmentsToSession(ownerID, sessionID string, paths []string) {
	if sessionID == "" || len(paths) == 0 {
		return
	}
	for _, fp := range paths {
		if fp == "" {
			continue
		}
		resolved := a.resolveAttachmentPath(ownerID, fp)
		if resolved == "" {
			resolved = fp
		}
		var sz int64
		if st, sErr := os.Stat(resolved); sErr == nil {
			sz = st.Size()
		}
		a.RecordSessionFile(ownerID, sessionID, filepath.Base(resolved), resolved, "", "upload", sz)
	}
}

func (a *Assistant) recordToolArtifactsToSession(ownerID, sessionID, toolName string, res *tools.Result) {
	if sessionID == "" || res == nil || a.store == nil {
		return
	}
	defaultKind := "output"
	if toolName == "diagram_render" || toolName == "image_to_diagram" {
		defaultKind = "intermediate"
	}
	recordPath := func(fp, dlURL, kind string) {
		fp = strings.TrimSpace(fp)
		if fp == "" {
			return
		}
		if st, err := os.Stat(fp); err == nil && !st.IsDir() {
			a.RecordSessionFile(ownerID, sessionID, filepath.Base(fp), fp, dlURL, kind, st.Size())
		}
	}
	if res.Data != nil {
		if fp, _ := res.Data["file_path"].(string); fp != "" {
			dl, _ := res.Data["download_url"].(string)
			recordPath(fp, dl, "output")
		}
		if fp, _ := res.Data["markdown_path"].(string); fp != "" {
			dl, _ := res.Data["markdown_url"].(string)
			recordPath(fp, dl, "output")
		}
		if fp, _ := res.Data["pdf_path"].(string); fp != "" {
			dl, _ := res.Data["pdf_url"].(string)
			recordPath(fp, dl, "output")
		}
		if fp, _ := res.Data["artifact_path"].(string); fp != "" {
			dl, _ := res.Data["artifact_url"].(string)
			recordPath(fp, dl, defaultKind)
		}
		if fp, _ := res.Data["output_path"].(string); fp != "" {
			recordPath(fp, "", "output")
		}
		switch inter := res.Data["intermediate_paths"].(type) {
		case []string:
			for _, fp := range inter {
				recordPath(fp, "", "intermediate")
			}
		case []any:
			for _, iv := range inter {
				if fp, ok := iv.(string); ok {
					recordPath(fp, "", "intermediate")
				}
			}
		}
	}
	for _, art := range res.Artifacts {
		if strings.HasPrefix(art.URL, "/artifacts/") {
			if resolved := tools.ResolveTenantFilePath(a.cfg, a.store, ownerID, sessionID, art.URL); resolved != "" {
				name := strings.TrimSpace(art.Title)
				if name == "" {
					name = filepath.Base(resolved)
				}
				a.RecordSessionFile(ownerID, sessionID, name, resolved, art.URL, defaultKind, 0)
			}
		}
	}
}

func (a *Assistant) AbortSession(ownerID, sessionID string) bool {
	if sessionID == "" {
		return false
	}
	key := ownerID + ":" + sessionID
	a.runsMu.Lock()
	cancel, ok := a.activeRuns[key]
	rid := a.sessionLive[key]
	var lr *LiveRun
	if rid != "" {
		lr = a.liveRuns[rid]
	}
	a.runsMu.Unlock()
	if lr != nil {
		lr.mu.Lock()
		lr.userAborted = true
		lr.mu.Unlock()
	}
	if ok && cancel != nil {
		cancel()
		return true
	}
	return false
}

func (a *Assistant) GetSession(sessionID string) (*Session, error) {
	return a.GetSessionFor("", sessionID)
}

func (a *Assistant) GetSessionFor(ownerID, sessionID string) (*Session, error) {
	var s Session
	var archInt int
	err := a.store.DB.QueryRow(`
		SELECT id, title, permission_policy, archived, archived_at, created_at, updated_at
		FROM chat_sessions WHERE id = ? AND owner_id = ?
	`, sessionID, ownerID).Scan(&s.ID, &s.Title, &s.PermissionPolicy, &archInt, &s.ArchivedAt, &s.CreatedAt, &s.UpdatedAt)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("session not found")
	}
	s.Archived = archInt != 0
	return &s, err
}

func (a *Assistant) GetMessages(sessionID string) ([]Message, error) {
	rows, err := a.store.DB.Query(`
		SELECT id, session_id, role, content, reasoning, tool_calls_json, tool_call_id, metadata_json, created_at
		FROM chat_messages
		WHERE session_id = ?
		ORDER BY created_at ASC
	`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []Message
	for rows.Next() {
		var m Message
		var tcRaw, metaRaw string
		if err := rows.Scan(&m.ID, &m.SessionID, &m.Role, &m.Content, &m.Reasoning, &tcRaw, &m.ToolCallID, &metaRaw, &m.CreatedAt); err != nil {
			return nil, err
		}
		_ = json.Unmarshal([]byte(tcRaw), &m.ToolCalls)
		_ = json.Unmarshal([]byte(metaRaw), &m.Metadata)
		if rawSegs, ok := m.Metadata["segments"]; ok && rawSegs != nil {
			if segBytes, mErr := json.Marshal(rawSegs); mErr == nil {
				var segs []ChatSegment
				if json.Unmarshal(segBytes, &segs) == nil && len(segs) > 0 {
					m.Segments = segs
				}
			}
		}
		list = append(list, m)
	}
	if list == nil {
		list = []Message{}
	}
	return list, nil
}

func (a *Assistant) saveMessage(m *Message) error {
	if m.ID == "" {
		m.ID = uuid.NewString()
	}
	if m.CreatedAt == "" {
		m.CreatedAt = time.Now().UTC().Format(time.RFC3339Nano)
	}
	tcRaw, _ := json.Marshal(m.ToolCalls)
	metaRaw, _ := json.Marshal(m.Metadata)
	_, err := a.store.DB.Exec(`
		INSERT INTO chat_messages (id, session_id, role, content, reasoning, tool_calls_json, tool_call_id, metadata_json, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, m.ID, m.SessionID, m.Role, m.Content, m.Reasoning, string(tcRaw), m.ToolCallID, string(metaRaw), m.CreatedAt)
	_, _ = a.store.DB.Exec(`UPDATE chat_sessions SET updated_at = ? WHERE id = ?`, time.Now().UTC().Format(time.RFC3339), m.SessionID)
	return err
}

type LLMOverride struct {
	ProfileID     string   `json:"profile_id,omitempty"`
	Provider      string   `json:"provider,omitempty"`
	BaseURL       string   `json:"base_url,omitempty"`
	APIKey        string   `json:"api_key,omitempty"`
	Model         string   `json:"model,omitempty"`
	ThinkingLevel string   `json:"thinking_level,omitempty"`
	Temperature   *float64 `json:"temperature,omitempty"`
}

type LocalDocRef struct {
	ID              string `json:"id"`
	Title           string `json:"title"`
	Path            string `json:"path"`
	Content         string `json:"content"`
	Archived        bool   `json:"archived,omitempty"`
	Locked          bool   `json:"locked,omitempty"`
	HasPassword     bool   `json:"has_password,omitempty"`
	BookHasPassword bool   `json:"book_has_password,omitempty"`
}

func (a *Assistant) SetShareManager(sm ShareAccessor) {
	a.shareMgr = sm
}

func (a *Assistant) currentSessionPolicy(ownerID, sessionID, fallback string) string {
	if a != nil && a.store != nil && a.store.DB != nil && sessionID != "" {
		var pol string
		if err := a.store.DB.QueryRow(`
			SELECT permission_policy FROM chat_sessions WHERE id = ? AND owner_id = ?
		`, sessionID, ownerID).Scan(&pol); err == nil && pol != "" {
			return pol
		}
	}
	return fallback
}

type ChatRequest struct {
	SessionID      string                `json:"session_id"`
	Message        string                `json:"message"`
	DocRefs        []string              `json:"doc_refs"`
	LocalDocRefs   []LocalDocRef         `json:"local_doc_refs,omitempty"`
	ShareRefs      []ShareRefInput       `json:"share_refs,omitempty"`
	Attachments    []string              `json:"attachments"` // Uploaded file paths in uploads/
	DefaultPolicy  string                `json:"default_policy,omitempty"`
	LLM            *LLMOverride           `json:"llm,omitempty"`
	WorkbenchTools *WorkbenchToolsConfig  `json:"workbench_tools,omitempty"`
	MetaSearch     *auth.MetaSearchConfig `json:"metasearch,omitempty"`
	ArchivePolicy  *auth.ArchivePolicy    `json:"archive_policy,omitempty"`
	GlobalPrompt   string                 `json:"global_prompt,omitempty"`
	Skills         []auth.AssistantSkill  `json:"skills,omitempty"`
	ClientSettings map[string]any         `json:"client_settings,omitempty"`
	MemoryDecks    []map[string]any       `json:"memory_decks,omitempty"`
	LocalCatalog   []LocalCatalogItem     `json:"local_catalog,omitempty"`
	SkipUserSave   bool                   `json:"-"`
	ResumePartial  string                 `json:"-"`
	Source         string                 `json:"-"`
}

type turnTracker struct {
	createdDocIDs      []string
	restorableDocs     map[string]kb.Document
	createdProposalIDs []string
}

func newTurnTracker() *turnTracker {
	return &turnTracker{
		restorableDocs: make(map[string]kb.Document),
	}
}

func (tr *turnTracker) rollback(mgr *kb.Manager, ownerID string) int {
	if tr == nil || mgr == nil {
		return 0
	}
	count := 0
	for _, snap := range tr.restorableDocs {
		if _, err := mgr.RestoreDocSnapshotFor(ownerID, snap); err == nil {
			count++
		}
	}
	for _, id := range tr.createdDocIDs {
		if err := mgr.DeleteFor(ownerID, id); err == nil {
			count++
		}
	}
	for _, pid := range tr.createdProposalIDs {
		mgr.CancelProposalFor(ownerID, pid, "对话已中断，自动回退该提案")
		count++
	}
	return count
}

// StartBackgroundRun launches an AI turn on a detached background context (parentBgCtx)
// so client page refreshes, app closes, or network hiccups never interrupt ongoing generation.
func (a *Assistant) StartBackgroundRun(parentBgCtx context.Context, ownerID, clientIP string, req ChatRequest) (*LiveRun, *Session, error) {
	if parentBgCtx == nil {
		parentBgCtx = context.Background()
	}
	sess, err := a.resolveOrCreateSession(ownerID, req)
	if err != nil {
		return nil, nil, err
	}

	runKey := ownerID + ":" + sess.ID
	a.runsMu.Lock()
	if prevID := a.sessionLive[runKey]; prevID != "" {
		if prev := a.liveRuns[prevID]; prev != nil {
			prev.mu.Lock()
			stillRunning := !prev.done
			prev.mu.Unlock()
			if stillRunning {
				a.runsMu.Unlock()
				return prev, sess, fmt.Errorf("当前对话已有任务正在后台执行中，请等待完成或先点击停止")
			}
		}
	}
	a.runsMu.Unlock()

	runID := "run_" + uuid.NewString()[:12]
	now := time.Now().UTC().Format(time.RFC3339)

	runCtx, cancel := context.WithTimeout(parentBgCtx, 4*time.Hour)
	runCtx = auth.WithUserID(runCtx, ownerID)

	lr := &LiveRun{
		ID:          runID,
		OwnerID:     ownerID,
		SessionID:   sess.ID,
		Cancel:      cancel,
		interjectCh: make(chan string, 8),
		askReplyCh:  make(chan AskUserReply, 4),
		pwReplyCh:   make(chan PasswordPromptReply, 4),
		subs:        make(map[chan SequencedEvent]struct{}),
		snapshot: RunSnapshot{
			ID:        runID,
			OwnerID:   ownerID,
			SessionID: sess.ID,
			Status:    "running",
			CreatedAt: now,
			UpdatedAt: now,
		},
	}

	a.runsMu.Lock()
	a.activeRuns[runKey] = cancel
	a.liveRuns[runID] = lr
	a.sessionLive[runKey] = runID
	a.runsMu.Unlock()

	_, _ = a.store.DB.Exec(`
		INSERT INTO ai_runs (id, owner_id, session_id, status, created_at, updated_at)
		VALUES (?, ?, ?, 'running', ?, ?)
	`, runID, ownerID, sess.ID, now, now)

	if a.audit != nil {
		modelName := a.cfg.Snapshot().LLMModel
		if req.LLM != nil && strings.TrimSpace(req.LLM.Model) != "" {
			modelName = strings.TrimSpace(req.LLM.Model)
		}
		a.audit.Log(audit.Entry{
			Level:    audit.LevelInfo,
			Category: "chat",
			UserID:   ownerID,
			Action:   "chat_run_start",
			Summary:  fmt.Sprintf("发起 AI 助手云端任务（模型: %s）", modelName),
			Detail:   fmt.Sprintf("run_id=%s session_id=%s refs=%d attachments=%d", runID, sess.ID, len(req.DocRefs)+len(req.LocalDocRefs), len(req.Attachments)),
			RemoteIP: clientIP,
		})
	}
	if a.eventHook != nil {
		a.eventHook(ownerID, "ai_run_updated", map[string]any{"run_id": runID, "session_id": sess.ID, "status": "running"})
	}

	lr.appendAndBroadcast(StreamEvent{Type: "session", Data: sess})
	lr.appendAndBroadcast(StreamEvent{Type: "run", Data: map[string]any{"id": runID, "session_id": sess.ID, "status": "running"}})

	go func() {
		defer cancel()
		startedAt := time.Now()
		defer func() {
			if rec := recover(); rec != nil {
				lr.fail(fmt.Sprintf("内部异常: %v", rec))
				a.persistRun(lr, true)
			}
			a.runsMu.Lock()
			if cur, exists := a.activeRuns[runKey]; exists && fmt.Sprintf("%p", cur) == fmt.Sprintf("%p", cancel) {
				delete(a.activeRuns, runKey)
			}
			a.runsMu.Unlock()
			// Schedule delayed cleanup from in-memory map while SQLite keeps durable snapshot
			time.AfterFunc(10*time.Minute, func() {
				a.runsMu.Lock()
				if a.sessionLive[runKey] == runID {
					delete(a.sessionLive, runKey)
				}
				delete(a.liveRuns, runID)
				a.runsMu.Unlock()
			})
		}()

		asstMsg, execErr := a.executeChatSession(runCtx, req, sess, ownerID, lr, func(evt StreamEvent) {
			if evt.Type == "session" || evt.Type == "run" {
				return
			}
			lr.applyEvent(evt)
			if evt.Type == "proposal" && a.eventHook != nil {
				a.eventHook(ownerID, "proposal_created", evt.Data)
			}
			a.persistRun(lr, evt.Type == "tool_start" || evt.Type == "tool_result" || evt.Type == "proposal" || evt.Type == "done" || evt.Type == "error")
		})

		durMs := time.Since(startedAt).Milliseconds()
		lr.mu.Lock()
		wasAborted := lr.userAborted
		wasSuspended := lr.serverSuspended
		lr.done = true
		finalStatus := "completed"
		errStr := ""
		if wasSuspended {
			finalStatus = "suspended"
			errStr = "服务端正在更新维护，当前对话进度已安全挂起保存"
		} else if wasAborted || runCtx.Err() == context.Canceled {
			finalStatus = "aborted"
			errStr = "对话已手动中断"
		} else if execErr != nil {
			finalStatus = "error"
			errStr = execErr.Error()
		}
		lr.snapshot.Status = finalStatus
		lr.snapshot.Error = errStr
		if asstMsg != nil {
			lr.snapshot.AssistantMsgID = asstMsg.ID
		}
		nowDone := time.Now().UTC().Format(time.RFC3339)
		lr.snapshot.UpdatedAt = nowDone
		lr.snapshot.FinishedAt = nowDone
		subsCopy := make([]chan SequencedEvent, 0, len(lr.subs))
		for ch := range lr.subs {
			subsCopy = append(subsCopy, ch)
		}
		lr.mu.Unlock()

		if wasSuspended {
			lr.appendAndBroadcast(StreamEvent{Type: "suspended", Data: errStr})
		} else if execErr != nil {
			lr.appendAndBroadcast(StreamEvent{Type: "error", Data: execErr.Error()})
		}
		a.persistRun(lr, true)

		for _, ch := range subsCopy {
			close(ch)
			lr.mu.Lock()
			delete(lr.subs, ch)
			lr.mu.Unlock()
		}

		if a.audit != nil {
			lvl := audit.LevelInfo
			act := "chat_run_done"
			sum := fmt.Sprintf("AI 助手任务完成（耗时 %dms）", durMs)
			if finalStatus == "aborted" {
				lvl = audit.LevelWarn
				act = "chat_run_abort"
				sum = "AI 助手任务被用户手动中断"
			} else if finalStatus == "error" {
				lvl = audit.LevelError
				act = "chat_run_error"
				sum = "AI 助手任务执行异常：" + errStr
			}
			a.audit.Log(audit.Entry{
				Level:    lvl,
				Category: "chat",
				UserID:   ownerID,
				Action:   act,
				Summary:  sum,
				Detail:   fmt.Sprintf("run_id=%s session_id=%s duration_ms=%d", runID, sess.ID, durMs),
				RemoteIP: clientIP,
			})
		}
		if a.eventHook != nil {
			a.eventHook(ownerID, "ai_run_updated", map[string]any{
				"run_id":     runID,
				"session_id": sess.ID,
				"status":     finalStatus,
			})
		}
	}()

	return lr, sess, nil
}

func (lr *LiveRun) appendAndBroadcast(evt StreamEvent) {
	lr.mu.Lock()
	seq := len(lr.events) + 1
	se := SequencedEvent{Seq: seq, Event: evt}
	lr.events = append(lr.events, se)
	lr.snapshot.LastSeq = seq
	for ch := range lr.subs {
		select {
		case ch <- se:
		default:
			// Drop if a slow disconnected subscriber filled buffer; live DB state & replay cover missed events.
		}
	}
	lr.mu.Unlock()
}

func (lr *LiveRun) fail(msg string) {
	lr.mu.Lock()
	lr.done = true
	lr.snapshot.Status = "error"
	lr.snapshot.Error = msg
	lr.snapshot.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	lr.snapshot.FinishedAt = lr.snapshot.UpdatedAt
	lr.mu.Unlock()
	lr.appendAndBroadcast(StreamEvent{Type: "error", Data: msg})
}

func (lr *LiveRun) applyEvent(evt StreamEvent) {
	lr.mu.Lock()
	switch evt.Type {
	case "reasoning":
		if chunk, ok := evt.Data.(string); ok && chunk != "" {
			lr.snapshot.Reasoning += chunk
			segs := lr.snapshot.Segments
			if n := len(segs); n > 0 && segs[n-1].Type == "thinking" && !segs[n-1].Done {
				segs[n-1].Content += chunk
			} else {
				segs = append(segs, ChatSegment{Type: "thinking", Content: chunk})
			}
			lr.snapshot.Segments = segs
		}
	case "delta":
		if chunk, ok := evt.Data.(string); ok && chunk != "" {
			lr.snapshot.Content += chunk
			segs := lr.snapshot.Segments
			if n := len(segs); n > 0 && segs[n-1].Type == "thinking" {
				segs[n-1].Done = true
			}
			if n := len(segs); n > 0 && segs[n-1].Type == "text" {
				segs[n-1].Content += chunk
			} else {
				segs = append(segs, ChatSegment{Type: "text", Content: chunk, Done: true})
			}
			lr.snapshot.Segments = segs
		}
	case "tool_start":
		segs := lr.snapshot.Segments
		if n := len(segs); n > 0 && segs[n-1].Type == "thinking" {
			segs[n-1].Done = true
		}
		if tc, ok := evt.Data.(*ToolCallRecord); ok && tc != nil {
			cp := *tc
			segs = append(segs, ChatSegment{Type: "tool", Tool: &cp})
		} else if tc, ok := evt.Data.(ToolCallRecord); ok {
			cp := tc
			segs = append(segs, ChatSegment{Type: "tool", Tool: &cp})
		}
		lr.snapshot.Segments = segs
	case "tool_progress":
		if mp, ok := evt.Data.(map[string]any); ok {
			id, _ := mp["id"].(string)
			stage, _ := mp["stage"].(string)
			pct := toInt64(mp["progress"])
			proc := toInt64(mp["processed"])
			tot := toInt64(mp["total"])
			pctVal := int(pct)
			segs := lr.snapshot.Segments
			for i := len(segs) - 1; i >= 0; i-- {
				if segs[i].Type == "tool" && segs[i].Tool != nil && (segs[i].Tool.ID == id || id == "") {
					cp := *segs[i].Tool
					cp.Progress = &pctVal
					cp.Stage = stage
					cp.Processed = proc
					cp.Total = tot
					segs[i].Tool = &cp
					break
				}
			}
			lr.snapshot.Segments = segs
		}
	case "tool_result":
		var tc *ToolCallRecord
		if ptr, ok := evt.Data.(*ToolCallRecord); ok && ptr != nil {
			cp := *ptr
			tc = &cp
		} else if val, ok := evt.Data.(ToolCallRecord); ok {
			cp := val
			tc = &cp
		}
		if tc != nil {
			lr.snapshot.ToolCalls = append(lr.snapshot.ToolCalls, *tc)
			segs := lr.snapshot.Segments
			updated := false
			for i := len(segs) - 1; i >= 0; i-- {
				if segs[i].Type == "tool" && segs[i].Tool != nil && segs[i].Tool.ID == tc.ID {
					segs[i].Tool = tc
					segs[i].Done = true
					updated = true
					break
				}
			}
			if !updated {
				segs = append(segs, ChatSegment{Type: "tool", Tool: tc, Done: true})
			}
			lr.snapshot.Segments = segs
		}
	case "ask_user":
		if prompt, ok := evt.Data.(*AskUserPrompt); ok && prompt != nil {
			cp := *prompt
			lr.snapshot.Status = "waiting_user"
			lr.snapshot.PendingAsk = &cp
			segs := lr.snapshot.Segments
			if n := len(segs); n > 0 && segs[n-1].Type == "thinking" {
				segs[n-1].Done = true
			}
			segs = append(segs, ChatSegment{Type: "ask_user", Ask: &cp})
			lr.snapshot.Segments = segs
		}
	case "ask_resolved":
		if prompt, ok := evt.Data.(*AskUserPrompt); ok && prompt != nil {
			cp := *prompt
			lr.snapshot.Status = "running"
			lr.snapshot.PendingAsk = nil
			segs := lr.snapshot.Segments
			for i := len(segs) - 1; i >= 0; i-- {
				if segs[i].Type == "ask_user" && segs[i].Ask != nil && segs[i].Ask.ID == cp.ID {
					segs[i].Ask = &cp
					segs[i].Done = true
					break
				}
			}
			lr.snapshot.Segments = segs
		}
	case "password_prompt":
		if prompt, ok := evt.Data.(*PasswordPrompt); ok && prompt != nil {
			cp := *prompt
			lr.snapshot.Status = "waiting_user"
			lr.snapshot.PendingPassword = &cp
			segs := lr.snapshot.Segments
			if n := len(segs); n > 0 && segs[n-1].Type == "thinking" {
				segs[n-1].Done = true
			}
			segs = append(segs, ChatSegment{Type: "password_prompt", PasswordPrompt: &cp})
			lr.snapshot.Segments = segs
		}
	case "password_resolved":
		if prompt, ok := evt.Data.(*PasswordPrompt); ok && prompt != nil {
			cp := *prompt
			lr.snapshot.Status = "running"
			lr.snapshot.PendingPassword = nil
			segs := lr.snapshot.Segments
			for i := len(segs) - 1; i >= 0; i-- {
				if segs[i].Type == "password_prompt" && segs[i].PasswordPrompt != nil && segs[i].PasswordPrompt.ID == cp.ID {
					segs[i].PasswordPrompt = &cp
					segs[i].Done = true
					break
				}
			}
			lr.snapshot.Segments = segs
		}
	case "interject_turn":
		lr.snapshot.Content = ""
		lr.snapshot.Reasoning = ""
		lr.snapshot.ToolCalls = nil
		lr.snapshot.Segments = nil
		lr.snapshot.PendingAsk = nil
		lr.snapshot.PendingPassword = nil
	case "done":
		if msg, ok := evt.Data.(*Message); ok && msg != nil {
			lr.snapshot.AssistantMsgID = msg.ID
			lr.snapshot.Content = msg.Content
			lr.snapshot.Reasoning = msg.Reasoning
			lr.snapshot.ToolCalls = msg.ToolCalls
			lr.snapshot.Segments = msg.Segments
		}
	}
	lr.snapshot.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	lr.mu.Unlock()
	lr.appendAndBroadcast(evt)
}

func (a *Assistant) persistRun(lr *LiveRun, force bool) {
	if a.store == nil || a.store.DB == nil || lr == nil {
		return
	}
	lr.mu.Lock()
	if !force && !lr.lastPersist.IsZero() && time.Since(lr.lastPersist) < 500*time.Millisecond {
		lr.mu.Unlock()
		return
	}
	lr.lastPersist = time.Now()
	snap := lr.snapshot
	lr.mu.Unlock()

	tcRaw, _ := json.Marshal(snap.ToolCalls)
	segRaw, _ := json.Marshal(snap.Segments)
	_, _ = a.store.DB.Exec(`
		UPDATE ai_runs
		SET status = ?, assistant_msg_id = ?, content = ?, reasoning = ?, tool_calls_json = ?, segments_json = ?, error_msg = ?, updated_at = ?, finished_at = ?
		WHERE id = ?
	`, snap.Status, snap.AssistantMsgID, snap.Content, snap.Reasoning, string(tcRaw), string(segRaw), snap.Error, snap.UpdatedAt, snap.FinishedAt, snap.ID)
}

// SubscribeRun replays all events strictly after afterSeq and returns a channel for future live events.
// If the run is already finished, the returned channel is closed right after replay completes.
func (a *Assistant) SubscribeRun(runID string, afterSeq int) (*LiveRun, []SequencedEvent, <-chan SequencedEvent, func()) {
	a.runsMu.Lock()
	lr := a.liveRuns[runID]
	a.runsMu.Unlock()
	if lr == nil {
		return nil, nil, nil, func() {}
	}
	lr.mu.Lock()
	var replay []SequencedEvent
	for _, ev := range lr.events {
		if ev.Seq > afterSeq {
			replay = append(replay, ev)
		}
	}
	if lr.done {
		lr.mu.Unlock()
		ch := make(chan SequencedEvent)
		close(ch)
		return lr, replay, ch, func() {}
	}
	ch := make(chan SequencedEvent, 512)
	lr.subs[ch] = struct{}{}
	lr.mu.Unlock()
	unsub := func() {
		lr.mu.Lock()
		if _, ok := lr.subs[ch]; ok {
			delete(lr.subs, ch)
			close(ch)
		}
		lr.mu.Unlock()
	}
	return lr, replay, ch, unsub
}

func (a *Assistant) GetRunSnapshot(ownerID, runID string) (*RunSnapshot, error) {
	a.runsMu.Lock()
	lr := a.liveRuns[runID]
	a.runsMu.Unlock()
	if lr != nil && lr.OwnerID == ownerID {
		lr.mu.Lock()
		snap := lr.snapshot
		lr.mu.Unlock()
		return &snap, nil
	}
	var snap RunSnapshot
	var tcRaw, segRaw string
	err := a.store.DB.QueryRow(`
		SELECT id, owner_id, session_id, user_msg_id, assistant_msg_id, status, content, reasoning, tool_calls_json, segments_json, error_msg, created_at, updated_at, finished_at
		FROM ai_runs WHERE id = ? AND owner_id = ?
	`, runID, ownerID).Scan(
		&snap.ID, &snap.OwnerID, &snap.SessionID, &snap.UserMsgID, &snap.AssistantMsgID,
		&snap.Status, &snap.Content, &snap.Reasoning, &tcRaw, &segRaw, &snap.Error,
		&snap.CreatedAt, &snap.UpdatedAt, &snap.FinishedAt,
	)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("未找到运行记录")
	}
	if err != nil {
		return nil, err
	}
	_ = json.Unmarshal([]byte(tcRaw), &snap.ToolCalls)
	_ = json.Unmarshal([]byte(segRaw), &snap.Segments)
	return &snap, nil
}

func (a *Assistant) GetActiveSessionRun(ownerID, sessionID string) (*RunSnapshot, error) {
	a.runsMu.Lock()
	rid := a.sessionLive[ownerID+":"+sessionID]
	lr := a.liveRuns[rid]
	a.runsMu.Unlock()
	if lr != nil {
		lr.mu.Lock()
		snap := lr.snapshot
		lr.mu.Unlock()
		if snap.Status == "running" {
			return &snap, nil
		}
	}
	var dbID string
	err := a.store.DB.QueryRow(`
		SELECT id FROM ai_runs
		WHERE owner_id = ? AND session_id = ? AND status IN ('running', 'suspended')
		ORDER BY CASE WHEN status = 'running' THEN 0 ELSE 1 END ASC, updated_at DESC LIMIT 1
	`, ownerID, sessionID).Scan(&dbID)
	if err == nil && dbID != "" {
		return a.GetRunSnapshot(ownerID, dbID)
	}
	return nil, nil
}

func (a *Assistant) ResumeSuspendedRun(parentBgCtx context.Context, ownerID, clientIP, runID string, llm *LLMOverride) (*LiveRun, *Session, error) {
	snap, err := a.GetRunSnapshot(ownerID, runID)
	if err != nil {
		return nil, nil, err
	}
	if snap.Status != "suspended" {
		return nil, nil, fmt.Errorf("当前任务状态无需续写 (%s)", snap.Status)
	}
	_, _ = a.store.DB.Exec(`UPDATE ai_runs SET status = 'resumed', updated_at = ? WHERE id = ?`, time.Now().UTC().Format(time.RFC3339), runID)
	req := ChatRequest{
		SessionID:     snap.SessionID,
		SkipUserSave:  true,
		ResumePartial: snap.Content,
		LLM:           llm,
	}
	return a.StartBackgroundRun(parentBgCtx, ownerID, clientIP, req)
}

func (a *Assistant) resolveOrCreateSession(ownerID string, req ChatRequest) (*Session, error) {
	if req.SessionID == "" {
		title := req.Message
		if r := []rune(title); len(r) > 22 {
			title = string(r[:22]) + "…"
		}
		return a.CreateSessionFor(ownerID, title, req.DefaultPolicy)
	}
	sess, err := a.GetSessionFor(ownerID, req.SessionID)
	if err != nil {
		return a.CreateSessionFor(ownerID, "新对话", req.DefaultPolicy)
	}
	if sess.Title == "新对话" {
		autoTitle := strings.TrimSpace(req.Message)
		if autoTitle == "" && len(req.Attachments) > 0 {
			autoTitle = cleanAttachmentDisplayName(req.Attachments[0])
		}
		if autoTitle != "" {
			if r := []rune(autoTitle); len(r) > 22 {
				autoTitle = string(r[:22]) + "…"
			}
			if renamed, rErr := a.RenameSessionFor(ownerID, sess.ID, autoTitle); rErr == nil {
				sess = renamed
			}
		}
	}
	return sess, nil
}

func (a *Assistant) ChatStream(ctx context.Context, req ChatRequest, emit func(StreamEvent)) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	ownerID := auth.UserIDFromContext(ctx)
	sess, err := a.resolveOrCreateSession(ownerID, req)
	if err != nil {
		return err
	}
	runKey := ownerID + ":" + sess.ID
	a.runsMu.Lock()
	a.activeRuns[runKey] = cancel
	a.runsMu.Unlock()
	defer func() {
		a.runsMu.Lock()
		delete(a.activeRuns, runKey)
		a.runsMu.Unlock()
	}()
	emit(StreamEvent{Type: "session", Data: sess})
	_, execErr := a.executeChatSession(ctx, req, sess, ownerID, nil, emit)
	return execErr
}

func (a *Assistant) executeChatSession(
	ctx context.Context,
	req ChatRequest,
	sess *Session,
	ownerID string,
	lr *LiveRun,
	emit func(StreamEvent),
) (*Message, error) {
	select {
	case a.sem <- struct{}{}:
		defer func() { <-a.sem }()
	case <-ctx.Done():
		return nil, ctx.Err()
	}

	archPolicy := a.resolveArchivePolicyForRequest(ownerID, req.ArchivePolicy)
	if !req.SkipUserSave {
		a.bindAttachmentsToSession(ownerID, sess.ID, req.Attachments)

		// Build user message with optional referenced docs & attachments metadata
		userMeta := map[string]any{}
		if len(req.DocRefs) > 0 {
			var activeIDs []string
			var refItems []map[string]string
			for _, rid := range req.DocRefs {
				if d, dErr := a.kbMgr.GetDocForWithPolicy(ownerID, rid, archPolicy.AllowReference); dErr == nil && d != nil {
					activeIDs = append(activeIDs, d.ID)
					refItems = append(refItems, map[string]string{"id": d.ID, "title": d.Title})
				} else if le, isLock := locks.AsLockedError(dErr); isLock {
					if tid, tTitle, _, _, lkErr := a.kbMgr.LookupLockTargetFor(ownerID, locks.TargetDoc, rid); lkErr == nil {
						activeIDs = append(activeIDs, tid)
						refItems = append(refItems, map[string]string{"id": tid, "title": tTitle})
					} else if le.TargetID != "" {
						activeIDs = append(activeIDs, le.TargetID)
						refItems = append(refItems, map[string]string{"id": le.TargetID, "title": le.Title})
					}
				}
			}
			if len(activeIDs) > 0 {
				userMeta["doc_refs"] = activeIDs
				userMeta["doc_ref_items"] = refItems
			}
		}
		if len(req.LocalDocRefs) > 0 {
			var localTitles []map[string]string
			for _, ld := range req.LocalDocRefs {
				if ld.Archived && !archPolicy.AllowReference {
					continue
				}
				if ld.Title != "" || ld.ID != "" {
					localTitles = append(localTitles, map[string]string{"id": ld.ID, "title": ld.Title})
				}
			}
			if len(localTitles) > 0 {
				userMeta["local_doc_ref_items"] = localTitles
			}
		}
		if len(req.Attachments) > 0 {
			userMeta["attachments"] = req.Attachments
			if attMetas := a.buildAttachmentMetas(ownerID, req.Attachments); len(attMetas) > 0 {
				userMeta["attachment_items"] = attMetas
			}
		}

		userMsg := &Message{
			SessionID: sess.ID,
			Role:      "user",
			Content:   req.Message,
			Metadata:  userMeta,
		}
		if err := a.saveMessage(userMsg); err != nil {
			return nil, err
		}
		if lr != nil {
			lr.mu.Lock()
			lr.snapshot.UserMsgID = userMsg.ID
			lr.mu.Unlock()
			_, _ = a.store.DB.Exec(`UPDATE ai_runs SET user_msg_id = ? WHERE id = ?`, userMsg.ID, lr.ID)
		}

		// Support direct slash commands even without an external LLM key
		if strings.HasPrefix(strings.TrimSpace(req.Message), "/") {
			slashCtx := auth.WithArchivePolicy(auth.WithMetaSearchConfig(ctx, a.resolveMetaSearchForRequest(ownerID, req.MetaSearch)), archPolicy)
			if handled, err := a.trySlashCommand(slashCtx, sess, req, emit); handled {
				return nil, err
			}
		}
	}

	snap := a.cfg.Snapshot()
	if req.LLM != nil {
		if p := strings.TrimSpace(req.LLM.Provider); p != "" {
			snap.LLMProvider = p
		}
		if u := strings.TrimRight(strings.TrimSpace(req.LLM.BaseURL), "/"); u != "" {
			snap.LLMBaseURL = u
		}
		if k := strings.TrimSpace(req.LLM.APIKey); k != "" && !strings.Contains(k, "****") {
			snap.LLMAPIKey = k
		}
		if m := strings.TrimSpace(req.LLM.Model); m != "" {
			snap.LLMModel = m
		}
		if tl := tools.NormalizeThinkingLevel(req.LLM.ThinkingLevel); tl != "" {
			snap.ThinkingLevel = tl
		}
		if req.LLM.Temperature != nil && *req.LLM.Temperature >= 0 && *req.LLM.Temperature <= 2 {
			snap.Temperature = *req.LLM.Temperature
		}
	}

	if snap.LLMAPIKey == "" && !strings.Contains(strings.ToLower(snap.LLMBaseURL), "127.0.0.1") && !strings.Contains(strings.ToLower(snap.LLMBaseURL), "localhost") {
		reply := "当前尚未配置 AI 模型 API Key（支持 TokenDance、DeepSeek、OpenAI、Gemini 兼容接口或本地 Ollama `http://127.0.0.1:11434/v1`）。\n\n" +
			"您可以：\n" +
			"1. 点击右上角 **设置** 填写 API Key 或切换为本地 Ollama；\n" +
			"2. 或直接输入斜杠命令调用共享工具，例如：\n" +
			"   - `/search 麦克斯韦方程组`\n" +
			"   - `/diagram mathplot y=sin(x)*exp(-0.2*x)`\n" +
			"   - `/kb 微积分`\n" +
			"3. 在左侧 **工具台** 直接使用全部三款内置工具。"
		asstMsg := &Message{SessionID: sess.ID, Role: "assistant", Content: reply}
		_ = a.saveMessage(asstMsg)
		emit(StreamEvent{Type: "delta", Data: reply})
		emit(StreamEvent{Type: "done", Data: asstMsg})
		return asstMsg, nil
	}

	// Build LLM conversation history (use native multimodal vision when configured model supports it)
	hasVision := tools.ModelSupportsVision(snap.LLMModel)
	if hasVision && a.registry != nil && !a.registry.IsEngineEnabled("vision_encoder") {
		hasVision = false
	}
	wb := a.resolveWorkbenchForRequest(ownerID, req.WorkbenchTools)
	globalPrompt, skills := a.resolvePromptAndSkills(ownerID, req)
	history, _ := a.GetMessages(sess.ID)
	msgOpts := chatPromptOptions{
		Workbench:     wb,
		ArchivePolicy: archPolicy,
		GlobalPrompt:  globalPrompt,
		Skills:        skills,
	}
	oaiMsgs, usedNativeVision := a.buildOpenAIMessagesForSessionWithOptions(ownerID, sess.ID, history, req.DocRefs, req.LocalDocRefs, req.ShareRefs, req.Attachments, hasVision, msgOpts)
	if strings.TrimSpace(req.ResumePartial) != "" {
		oaiMsgs = append(oaiMsgs, map[string]any{
			"role":    "assistant",
			"content": req.ResumePartial,
		}, map[string]any{
			"role":    "user",
			"content": "服务端已完成重启或更新。请紧接以上尚未完成的内容继续作答，不要重复已经生成的前半段。",
		})
	}
	toolsDef := a.assistantToolsForWorkbench(ownerID, wb)
	tracker := newTurnTracker()

	// Multi-round agentic tool loop
	msCfg := a.resolveMetaSearchForRequest(ownerID, req.MetaSearch)
	activeProfileID := ""
	if req.LLM != nil {
		activeProfileID = strings.TrimSpace(req.LLM.ProfileID)
	}
	loopCtx := WithLocalCatalog(WithMemoryDecks(WithClientSettings(WithLiveRun(auth.WithArchivePolicy(auth.WithMetaSearchConfig(WithWorkbenchTools(auth.WithResolvedLLM(ctx, auth.ResolvedLLM{
		ProfileID:     activeProfileID,
		Provider:      snap.LLMProvider,
		BaseURL:       snap.LLMBaseURL,
		APIKey:        snap.LLMAPIKey,
		Model:         snap.LLMModel,
		ThinkingLevel: snap.ThinkingLevel,
		DefaultPolicy: snap.DefaultPolicy,
		Temperature:   snap.Temperature,
	}), wb), msCfg), archPolicy), lr), req.ClientSettings), req.MemoryDecks), req.LocalCatalog)
	var allToolCalls []ToolCallRecord
	var fullText strings.Builder
	var fullReasoning strings.Builder
	var segments []ChatSegment
	var loopErr error
	turnStart := time.Now()
	var accPromptTok, accCompletionTok int64
	var accSumPromptTok, accSumCachedTok int64
	var anyCacheReported bool
	var accCost float64
	var accGenMs int64

	finalizeTurnMetrics := func(promptMsgs []map[string]any, outTxt, outReas string, toolCnt int) TurnMetrics {
		inTok := accPromptTok
		if inTok <= 0 {
			for _, pm := range promptMsgs {
				if raw, err := json.Marshal(pm["content"]); err == nil {
					inTok += EstimateTextTokens(string(raw))
				}
			}
		}
		outTok := accCompletionTok
		if outTok <= 0 {
			outTok = EstimateTextTokens(outTxt + outReas)
		}
		durMs := time.Since(turnStart).Milliseconds()
		if durMs < 1 {
			durMs = 1
		}
		genMs := accGenMs
		if genMs <= 0 {
			genMs = durMs
		}
		tps := 0.0
		if outTok > 0 && genMs > 0 {
			tps = math.Round((float64(outTok)/(float64(genMs)/1000.0))*10) / 10
		}
		cost := EstimateModelCostCNY(snap.LLMModel, inTok, outTok, accCost)
		cacheRate := computeCacheHitRate(accSumPromptTok, accSumCachedTok, anyCacheReported)
		return TurnMetrics{
			PromptTokens:       inTok,
			CachedPromptTokens: accSumCachedTok,
			CacheHitRate:       cacheRate,
			CompletionTokens:   outTok,
			TotalTokens:        inTok + outTok,
			TokensPerSec:       tps,
			Cost:               cost,
			DurationMs:         durMs,
			ToolCallsCount:     toolCnt,
			Model:              snap.LLMModel,
			ProfileID:          activeProfileID,
			CreatedAt:          time.Now().UTC().Format(time.RFC3339),
		}
	}

	closeActiveThinking := func() {
		if n := len(segments); n > 0 && segments[n-1].Type == "thinking" {
			segments[n-1].Done = true
		}
	}
	runID := ""
	if lr != nil {
		runID = lr.ID
	}
	flushInterjections := func() {
		if lr == nil || lr.interjectCh == nil {
			return
		}
		for {
			select {
			case interText := <-lr.interjectCh:
				interText = strings.TrimSpace(interText)
				if interText == "" {
					continue
				}
				closeActiveThinking()
				for i := range segments {
					segments[i].Done = true
				}
				tm := finalizeTurnMetrics(oaiMsgs, fullText.String(), fullReasoning.String(), len(allToolCalls))
				var partMeta map[string]any
				if len(segments) > 0 || tm.TotalTokens > 0 {
					partMeta = map[string]any{"segments": segments, "metrics": tm}
				}
				asstPart := &Message{
					SessionID: sess.ID,
					Role:      "assistant",
					Content:   fullText.String(),
					Reasoning: fullReasoning.String(),
					ToolCalls: allToolCalls,
					Segments:  segments,
					Metadata:  partMeta,
				}
				_ = a.saveMessage(asstPart)
				a.recordTurnUsage(ownerID, sess.ID, asstPart.ID, runID, tm)

				time.Sleep(time.Millisecond)
				interMsg := &Message{
					SessionID: sess.ID,
					Role:      "user",
					Content:   interText,
					Metadata:  map[string]any{"interjected": true},
				}
				_ = a.saveMessage(interMsg)

				if deltaTxt := strings.TrimSpace(fullText.String()); deltaTxt != "" {
					oaiMsgs = append(oaiMsgs, map[string]any{"role": "assistant", "content": deltaTxt})
				}
				oaiMsgs = append(oaiMsgs, map[string]any{"role": "user", "content": interText})

				emit(StreamEvent{
					Type: "interject_turn",
					Data: map[string]any{
						"assistant_msg": asstPart,
						"user_msg":      interMsg,
					},
				})

				fullText.Reset()
				fullReasoning.Reset()
				allToolCalls = nil
				segments = nil
				turnStart = time.Now()
				accPromptTok, accCompletionTok, accCost, accGenMs = 0, 0, 0, 0
			default:
				return
			}
		}
	}

	segEmit := func(evt StreamEvent) {
		switch evt.Type {
		case "reasoning":
			chunk := ""
			if s, ok := evt.Data.(string); ok {
				chunk = s
			}
			if chunk != "" {
				if n := len(segments); n > 0 && segments[n-1].Type == "thinking" && !segments[n-1].Done {
					segments[n-1].Content += chunk
				} else {
					segments = append(segments, ChatSegment{Type: "thinking", Content: chunk})
				}
			}
		case "delta":
			chunk := ""
			if s, ok := evt.Data.(string); ok {
				chunk = s
			}
			if chunk != "" {
				closeActiveThinking()
				if n := len(segments); n > 0 && segments[n-1].Type == "text" {
					segments[n-1].Content += chunk
				} else {
					segments = append(segments, ChatSegment{Type: "text", Content: chunk, Done: true})
				}
			}
		case "tool_start":
			closeActiveThinking()
			if tc, ok := evt.Data.(*ToolCallRecord); ok && tc != nil {
				cp := *tc
				segments = append(segments, ChatSegment{Type: "tool", Tool: &cp})
			} else if tc, ok := evt.Data.(ToolCallRecord); ok {
				cp := tc
				segments = append(segments, ChatSegment{Type: "tool", Tool: &cp})
			}
		case "tool_progress":
			if mp, ok := evt.Data.(map[string]any); ok {
				id, _ := mp["id"].(string)
				stage, _ := mp["stage"].(string)
				pctVal := int(toInt64(mp["progress"]))
				proc := toInt64(mp["processed"])
				tot := toInt64(mp["total"])
				for i := len(segments) - 1; i >= 0; i-- {
					if segments[i].Type == "tool" && segments[i].Tool != nil && (segments[i].Tool.ID == id || id == "") {
						cp := *segments[i].Tool
						cp.Progress = &pctVal
						cp.Stage = stage
						cp.Processed = proc
						cp.Total = tot
						segments[i].Tool = &cp
						break
					}
				}
			}
		case "tool_result":
			var tc *ToolCallRecord
			if ptr, ok := evt.Data.(*ToolCallRecord); ok && ptr != nil {
				cp := *ptr
				tc = &cp
			} else if val, ok := evt.Data.(ToolCallRecord); ok {
				cp := val
				tc = &cp
			}
			if tc != nil {
				updated := false
				for i := len(segments) - 1; i >= 0; i-- {
					if segments[i].Type == "tool" && segments[i].Tool != nil && segments[i].Tool.ID == tc.ID {
						segments[i].Tool = tc
						segments[i].Done = true
						updated = true
						break
					}
				}
				if !updated {
					segments = append(segments, ChatSegment{Type: "tool", Tool: tc, Done: true})
				}
			}
		case "ask_user":
			closeActiveThinking()
			if prompt, ok := evt.Data.(*AskUserPrompt); ok && prompt != nil {
				cp := *prompt
				segments = append(segments, ChatSegment{Type: "ask_user", Ask: &cp})
			}
		case "ask_resolved":
			if prompt, ok := evt.Data.(*AskUserPrompt); ok && prompt != nil {
				cp := *prompt
				for i := len(segments) - 1; i >= 0; i-- {
					if segments[i].Type == "ask_user" && segments[i].Ask != nil && segments[i].Ask.ID == cp.ID {
						segments[i].Ask = &cp
						segments[i].Done = true
						break
					}
				}
			}
		}
		emit(evt)
	}

	maxAgentRounds := 64
	compactBudgetChars := 140000
	enableCacheKey := true
	if a.runtimeCfg != nil {
		ac := a.runtimeCfg.Assistant()
		if ac.MaxAgentRounds >= 4 {
			maxAgentRounds = ac.MaxAgentRounds
		}
		if ac.CompactBudgetChars >= 20000 {
			compactBudgetChars = ac.CompactBudgetChars
		}
		enableCacheKey = ac.EnablePromptCacheKey
	}
	if enableCacheKey && sess.ID != "" {
		loopCtx = WithPromptCacheKey(loopCtx, derivePromptCacheKey(ownerID, sess.ID))
	}
	continuations := 0
	loopBreaker := newAgentLoopBreaker()
	reachedRoundCap := false
	for round := 0; round < maxAgentRounds; round++ {
		if ctx.Err() != nil {
			loopErr = ctx.Err()
			break
		}
		flushInterjections()
		// Epoch-based compaction: preserve prefix byte-for-byte while under budget so KV prompt cache hits stay high.
		oaiMsgs = compactOaiToolHistoryIfNeeded(oaiMsgs, compactBudgetChars, 10)
		deltaText, deltaReason, roundCalls, finishReason, usage, err := a.streamOneTurnWithRetry(loopCtx, &snap, oaiMsgs, toolsDef, segEmit)
		if err != nil && usedNativeVision && round == 0 && deltaText == "" && deltaReason == "" && len(roundCalls) == 0 && strings.Contains(err.Error(), "LLM API HTTP 400") {
			// Upstream endpoint/model rejected native image_url; fall back to text + diagram/doc tools seamlessly.
			usedNativeVision = false
			oaiMsgs, _ = a.buildOpenAIMessagesForSessionWithOptions(ownerID, sess.ID, history, req.DocRefs, req.LocalDocRefs, req.ShareRefs, req.Attachments, false, msgOpts)
			deltaText, deltaReason, roundCalls, finishReason, usage, err = a.streamOneTurnWithRetry(loopCtx, &snap, oaiMsgs, toolsDef, segEmit)
		}
		if usage.PromptTokens > 0 {
			accPromptTok = usage.PromptTokens
			accSumPromptTok += usage.PromptTokens
		}
		if usage.CacheReported {
			anyCacheReported = true
			accSumCachedTok += usage.CachedPromptTokens
		}
		accCompletionTok += usage.CompletionTokens
		accCost += usage.Cost
		accGenMs += usage.GenDurationMs
		closeActiveThinking()
		if deltaReason != "" {
			fullReasoning.WriteString(deltaReason)
		}
		if deltaText != "" {
			fullText.WriteString(deltaText)
		}
		if err != nil {
			loopErr = err
			break
		}

		if len(roundCalls) == 0 {
			if (finishReason == "length" || finishReason == "eof_truncated") && strings.TrimSpace(deltaText) != "" && continuations < 3 {
				continuations++
				oaiMsgs = append(oaiMsgs, map[string]any{
					"role":    "assistant",
					"content": deltaText,
				}, map[string]any{
					"role":    "user",
					"content": "由于输出长度或流传输分段限制，上段输出尚未完整。请紧接着上一句继续输出剩余内容，不要重复前文。",
				})
				continue
			}
			// Check if an interjection arrived while the final response was finishing streaming
			if lr != nil && lr.interjectCh != nil && len(lr.interjectCh) > 0 {
				flushInterjections()
				continue
			}
			break
		}

		// Append assistant tool_calls turn to OpenAI context
		rawCalls := make([]map[string]any, 0, len(roundCalls))
		for _, tc := range roundCalls {
			rawCalls = append(rawCalls, map[string]any{
				"id":   tc.ID,
				"type": "function",
				"function": map[string]any{
					"name":      tc.Name,
					"arguments": tc.Args,
				},
			})
		}
		asstTurn := map[string]any{
			"role":       "assistant",
			"tool_calls": rawCalls,
		}
		if deltaText != "" {
			asstTurn["content"] = deltaText
		}
		oaiMsgs = append(oaiMsgs, asstTurn)

		// Execute tool calls: run contiguous all-read rounds in bounded parallel (max 4) while keeping deterministic order
		if len(roundCalls) > 1 {
			allRead := true
			for _, tc := range roundCalls {
				if !isParallelReadOnlyTool(tc.Name) {
					allRead = false
					break
				}
			}
			if allRead {
				type pOut struct {
					outStr string
					res    *tools.Result
					extra  map[string]any
					err    error
				}
				results := make([]pOut, len(roundCalls))
				for idx := range roundCalls {
					segEmit(StreamEvent{Type: "tool_start", Data: &roundCalls[idx]})
				}
				sem := make(chan struct{}, 4)
				var wg sync.WaitGroup
				for idx := range roundCalls {
					i := idx
					tc := roundCalls[i]
					wg.Add(1)
					go func() {
						defer wg.Done()
						sem <- struct{}{}
						defer func() { <-sem }()
						repaired := repairToolJSON(tc.Args)
						o, r, ex, e := a.executeAssistantTool(loopCtx, ownerID, sess, tc.ID, tc.Name, repaired, segEmit, tracker)
						results[i] = pOut{outStr: o, res: r, extra: ex, err: e}
					}()
				}
				wg.Wait()
				for idx := range roundCalls {
					tc := &roundCalls[idx]
					pr := results[idx]
					toolOutStr := pr.outStr
					if pr.err != nil {
						tc.Error = pr.err.Error()
						toolOutStr = fmt.Sprintf(`{"ok":false,"error":%q}`, pr.err.Error())
					} else {
						tc.Result = pr.res
						tc.Extra = pr.extra
					}
					capped := capFreshToolOutput(tc.Name, toolOutStr)
					if hint := loopBreaker.record(tc.Name, tc.Args, pr.err != nil); hint != "" {
						capped += "\n" + hint
					}
					segEmit(StreamEvent{Type: "tool_result", Data: tc})
					allToolCalls = append(allToolCalls, *tc)
					oaiMsgs = append(oaiMsgs, map[string]any{
						"role":         "tool",
						"tool_call_id": tc.ID,
						"content":      capped,
					})
				}
				roundCalls = nil
			}
		}
		for idx := range roundCalls {
			if ctx.Err() != nil {
				loopErr = ctx.Err()
				break
			}
			tc := &roundCalls[idx]
			repairedArgs := repairToolJSON(tc.Args)
			segEmit(StreamEvent{Type: "tool_start", Data: tc})
			toolOutStr, res, extra, execErr := a.executeAssistantTool(loopCtx, ownerID, sess, tc.ID, tc.Name, repairedArgs, segEmit, tracker)
			if execErr != nil {
				tc.Error = execErr.Error()
				toolOutStr = fmt.Sprintf(`{"ok":false,"error":%q}`, execErr.Error())
			} else {
				tc.Result = res
				tc.Extra = extra
			}
			capped := capFreshToolOutput(tc.Name, toolOutStr)
			if hint := loopBreaker.record(tc.Name, repairedArgs, execErr != nil); hint != "" {
				capped += "\n" + hint
			}
			segEmit(StreamEvent{Type: "tool_result", Data: tc})
			allToolCalls = append(allToolCalls, *tc)

			oaiMsgs = append(oaiMsgs, map[string]any{
				"role":         "tool",
				"tool_call_id": tc.ID,
				"content":      capped,
			})
		}
		if loopErr != nil {
			break
		}
		if updatedWB := a.resolveWorkbenchForRequest(ownerID, req.WorkbenchTools); updatedWB != wb {
			wb = updatedWB
			loopCtx = WithWorkbenchTools(loopCtx, wb)
			toolsDef = a.assistantToolsForWorkbench(ownerID, wb)
		}
		flushInterjections()
		if round == maxAgentRounds-1 {
			reachedRoundCap = true
		}
	}

	if reachedRoundCap && loopErr == nil && ctx.Err() == nil {
		oaiMsgs = compactOaiToolHistory(oaiMsgs, 4)
		oaiMsgs = append(oaiMsgs, map[string]any{
			"role":    "user",
			"content": "已连续执行多步工具调用达到单轮步数上限。请不再调用新工具，清晰汇报目前已完成的内容、产物与下一步建议。",
		})
		sumText, sumReason, _, _, sumUsage, sumErr := a.streamOneTurnWithRetry(loopCtx, &snap, oaiMsgs, nil, segEmit)
		if sumUsage.PromptTokens > 0 {
			accPromptTok = sumUsage.PromptTokens
			accSumPromptTok += sumUsage.PromptTokens
		}
		if sumUsage.CacheReported {
			anyCacheReported = true
			accSumCachedTok += sumUsage.CachedPromptTokens
		}
		accCompletionTok += sumUsage.CompletionTokens
		accCost += sumUsage.Cost
		accGenMs += sumUsage.GenDurationMs
		closeActiveThinking()
		if sumReason != "" {
			fullReasoning.WriteString(sumReason)
		}
		if sumText != "" {
			fullText.WriteString(sumText)
		}
		if sumErr != nil {
			loopErr = sumErr
		}
	}

	isServerSuspended := lr != nil && lr.serverSuspended
	if ctx.Err() != nil || loopErr != nil {
		rolledBack := 0
		if ctx.Err() != nil && !isServerSuspended {
			rolledBack = tracker.rollback(a.kbMgr, ownerID)
			if rolledBack > 0 {
				emit(StreamEvent{Type: "rollback", Data: map[string]any{"count": rolledBack}})
			}
		}
		errMsg := "对话已手动中断"
		if isServerSuspended {
			errMsg = "服务端正在更新升级，当前进度已安全挂起保存，服务恢复后可点击「继续生成」无缝续写"
		} else if loopErr != nil && ctx.Err() == nil {
			errMsg = loopErr.Error()
		}
		if rolledBack > 0 {
			errMsg += fmt.Sprintf("，已将本轮编辑中的 %d 项文档变更回退至编辑前状态", rolledBack)
		}
		errNote := fmt.Sprintf("\n\n> ⚠️ %s", errMsg)
		closeActiveThinking()
		if n := len(segments); n > 0 && segments[n-1].Type == "text" {
			segments[n-1].Content += errNote
		} else {
			segments = append(segments, ChatSegment{Type: "text", Content: strings.TrimSpace(errNote), Done: true})
		}
		if fullText.Len() == 0 {
			fullText.WriteString(strings.TrimSpace(errNote))
		} else {
			fullText.WriteString(errNote)
		}
	}

	for i := range segments {
		segments[i].Done = true
	}
	tm := finalizeTurnMetrics(oaiMsgs, fullText.String(), fullReasoning.String(), len(allToolCalls))
	msgMeta := map[string]any{
		"metrics": tm,
	}
	if len(segments) > 0 {
		msgMeta["segments"] = segments
	}
	if isServerSuspended {
		msgMeta["suspended"] = true
	}
	asstMsg := &Message{
		SessionID: sess.ID,
		Role:      "assistant",
		Content:   fullText.String(),
		Reasoning: fullReasoning.String(),
		ToolCalls: allToolCalls,
		Segments:  segments,
		Metadata:  msgMeta,
	}
	if err := a.saveMessage(asstMsg); err != nil {
		return asstMsg, err
	}
	a.recordTurnUsage(ownerID, sess.ID, asstMsg.ID, runID, tm)
	if !isServerSuspended {
		emit(StreamEvent{Type: "done", Data: asstMsg})
		if loopErr == nil && ctx.Err() == nil && ownerID != "" && !strings.HasPrefix(ownerID, "client_") {
			preview := strings.Join(strings.Fields(strings.TrimSpace(asstMsg.Content)), " ")
			pr := []rune(preview)
			if len(pr) > 90 {
				preview = string(pr[:90]) + "..."
			}
			if a.socialMgr != nil && req.Source != "scheduler" {
				a.socialMgr.NotifyEphemeral(ownerID, "assistant_done", fmt.Sprintf("Logos 助手已完成对话：%s", sess.Title), preview, map[string]any{
					"session_id":    sess.ID,
					"session_title": sess.Title,
					"run_id":        runID,
					"message_id":    asstMsg.ID,
					"source":        req.Source,
				})
			}
			if a.eventHook != nil {
				a.eventHook(ownerID, "assistant_done", map[string]any{
					"session_id":    sess.ID,
					"session_title": sess.Title,
					"run_id":        runID,
					"message_id":    asstMsg.ID,
					"preview":       preview,
					"source":        req.Source,
				})
			}
		}
	}
	return asstMsg, nil
}

func isNonRetryableHTTPClientErr(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	for _, code := range []string{"LLM API HTTP 400", "LLM API HTTP 401", "LLM API HTTP 403", "LLM API HTTP 404", "LLM API HTTP 422"} {
		if strings.Contains(msg, code) {
			return true
		}
	}
	return false
}

const (
	defaultDocReadChars = 30000
	maxDocReadChars     = 60000
	inlineDocRefLimit   = 32000
	inlineShareDocLimit = 28000
	inlineShareChLimit  = 24000
	docConvertLLMChars  = 28000
)

type headingOutlineItem struct {
	Level      int    `json:"level"`
	Title      string `json:"title"`
	Line       int    `json:"line"`
	CharOffset int    `json:"char_offset"`
}

type textSliceResult struct {
	Content           string               `json:"content"`
	TotalChars        int                  `json:"total_chars"`
	TotalLines        int                  `json:"total_lines"`
	ReturnedStart     int                  `json:"returned_start"`
	ReturnedEnd       int                  `json:"returned_end"`
	ReturnedChars     int                  `json:"returned_chars"`
	ReturnedStartLine int                  `json:"returned_start_line"`
	ReturnedEndLine   int                  `json:"returned_end_line"`
	HasMore           bool                 `json:"has_more"`
	NextOffset        *int                 `json:"next_offset,omitempty"`
	NextStartLine     *int                 `json:"next_start_line,omitempty"`
	HeadingsOutline   []headingOutlineItem `json:"headings_outline,omitempty"`
}

func extractMarkdownHeadings(raw string, maxItems int) []headingOutlineItem {
	if maxItems <= 0 {
		maxItems = 60
	}
	lines := strings.Split(raw, "\n")
	var out []headingOutlineItem
	charPos := 0
	inCode := false
	for i, ln := range lines {
		trimmed := strings.TrimSpace(ln)
		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			inCode = !inCode
		}
		if !inCode && strings.HasPrefix(trimmed, "#") {
			lvl := 0
			for lvl < len(trimmed) && lvl < 6 && trimmed[lvl] == '#' {
				lvl++
			}
			if lvl > 0 && len(trimmed) > lvl && (trimmed[lvl] == ' ' || trimmed[lvl] == '\t') {
				title := strings.TrimSpace(trimmed[lvl+1:])
				if title != "" {
					out = append(out, headingOutlineItem{
						Level:      lvl,
						Title:      title,
						Line:       i + 1,
						CharOffset: charPos,
					})
					if len(out) >= maxItems {
						break
					}
				}
			}
		}
		charPos += utf8.RuneCountInString(ln) + 1
	}
	return out
}

func returnedEndLineOffset(lines []string, completedLine int) int {
	off := 0
	for i := 0; i < completedLine && i < len(lines); i++ {
		off += utf8.RuneCountInString(lines[i]) + 1
	}
	return off
}

func sliceMarkdownWithCursor(raw string, offset, limit, startLine, endLine int) textSliceResult {
	totalLines := strings.Count(raw, "\n") + 1
	if raw == "" {
		totalLines = 0
	}
	if limit <= 0 {
		limit = defaultDocReadChars
	}
	if limit > maxDocReadChars {
		limit = maxDocReadChars
	}

	// Line-based slicing path when start_line or end_line is explicitly provided
	if startLine > 0 || endLine > 0 {
		lines := strings.Split(raw, "\n")
		if raw == "" {
			lines = []string{}
		}
		totalChars := utf8.RuneCountInString(raw)
		if len(lines) == 0 {
			return textSliceResult{TotalChars: 0, TotalLines: 0}
		}
		sL := startLine
		if sL < 1 {
			sL = 1
		}
		if sL > len(lines) {
			return textSliceResult{
				TotalChars:        totalChars,
				TotalLines:        len(lines),
				ReturnedStart:     totalChars,
				ReturnedEnd:       totalChars,
				ReturnedStartLine: sL,
				ReturnedEndLine:   len(lines),
			}
		}
		eL := endLine
		if eL <= 0 || eL > len(lines) {
			eL = len(lines)
		}
		if eL < sL {
			eL = sL
		}
		charOffsetStart := returnedEndLineOffset(lines, sL-1)
		var sb strings.Builder
		writtenRunes := 0
		actualEndLine := sL - 1
		for i := sL - 1; i < eL; i++ {
			lnRunes := utf8.RuneCountInString(lines[i])
			sepRunes := 0
			if sb.Len() > 0 {
				sepRunes = 1
			}
			if sb.Len() > 0 && writtenRunes+sepRunes+lnRunes > limit {
				break
			}
			if sb.Len() > 0 {
				sb.WriteByte('\n')
				writtenRunes++
			}
			sb.WriteString(lines[i])
			writtenRunes += lnRunes
			actualEndLine = i + 1
			if writtenRunes >= limit {
				break
			}
		}
		chunk := sb.String()
		chunkRunes := utf8.RuneCountInString(chunk)
		returnedEnd := charOffsetStart + chunkRunes
		hasMore := actualEndLine < len(lines)
		res := textSliceResult{
			Content:           chunk,
			TotalChars:        totalChars,
			TotalLines:        len(lines),
			ReturnedStart:     charOffsetStart,
			ReturnedEnd:       returnedEnd,
			ReturnedChars:     chunkRunes,
			ReturnedStartLine: sL,
			ReturnedEndLine:   actualEndLine,
			HasMore:           hasMore,
		}
		if hasMore {
			nOff := returnedEnd
			lineBoundary := returnedEndLineOffset(lines, actualEndLine)
			if lineBoundary > nOff && lineBoundary <= totalChars {
				nOff = lineBoundary
			}
			nLine := actualEndLine + 1
			res.NextOffset = &nOff
			res.NextStartLine = &nLine
		}
		if hasMore || sL > 1 || totalChars > 12000 {
			res.HeadingsOutline = extractMarkdownHeadings(raw, 60)
		}
		return res
	}

	// Character/rune offset path
	runes := []rune(raw)
	totalChars := len(runes)
	if offset < 0 {
		offset = 0
	}
	if offset > totalChars {
		offset = totalChars
	}
	end := offset + limit
	if end > totalChars {
		end = totalChars
	}
	// Prefer landing cleanly on a line boundary near the end so Markdown blocks are never split mid-line
	if end < totalChars && end-offset > 800 {
		for k := end; k > end-400 && k > offset+200; k-- {
			if runes[k-1] == '\n' {
				end = k
				break
			}
		}
	}
	chunk := string(runes[offset:end])
	startLineNum := 1
	if offset > 0 {
		startLineNum += strings.Count(string(runes[:offset]), "\n")
	}
	endLineNum := startLineNum + strings.Count(strings.TrimSuffix(chunk, "\n"), "\n")
	if raw == "" {
		startLineNum = 0
		endLineNum = 0
	}
	hasMore := end < totalChars
	res := textSliceResult{
		Content:           chunk,
		TotalChars:        totalChars,
		TotalLines:        totalLines,
		ReturnedStart:     offset,
		ReturnedEnd:       end,
		ReturnedChars:     end - offset,
		ReturnedStartLine: startLineNum,
		ReturnedEndLine:   endLineNum,
		HasMore:           hasMore,
	}
	if hasMore {
		nOff := end
		nLine := endLineNum
		if end > 0 && runes[end-1] == '\n' {
			nLine = endLineNum + 1
		}
		res.NextOffset = &nOff
		res.NextStartLine = &nLine
		res.HeadingsOutline = extractMarkdownHeadings(raw, 60)
	} else if offset > 0 || totalChars > 12000 {
		res.HeadingsOutline = extractMarkdownHeadings(raw, 60)
	}
	return res
}

func (a *Assistant) cacheSessionLocalDocs(ownerID, sessionID string, refs []LocalDocRef) {
	a.cacheSessionLocalDocsWithPolicy(ownerID, sessionID, refs, false)
}

func (a *Assistant) cacheSessionLocalDocsWithPolicy(ownerID, sessionID string, refs []LocalDocRef, allowArchived bool) {
	if len(refs) == 0 || strings.TrimSpace(sessionID) == "" {
		return
	}
	m := make(map[string]LocalDocRef, len(refs)*2)
	for _, ld := range refs {
		if ld.Archived && !allowArchived {
			continue
		}
		if ld.ID != "" {
			m[ld.ID] = ld
		}
		if ld.Path != "" {
			m[ld.Path] = ld
		}
	}
	key := ownerID + "|" + sessionID
	a.localDocMu.Lock()
	if a.sessionLocal == nil {
		a.sessionLocal = make(map[string]map[string]LocalDocRef)
	}
	if existing := a.sessionLocal[key]; existing != nil {
		for k, v := range existing {
			if _, ok := m[k]; !ok {
				m[k] = v
			}
		}
	}
	a.sessionLocal[key] = m
	a.localDocMu.Unlock()
}

func (a *Assistant) lookupCachedLocalDoc(ownerID, sessionID, target string) (LocalDocRef, bool) {
	if strings.TrimSpace(sessionID) == "" {
		return LocalDocRef{}, false
	}
	trimmed := strings.TrimSpace(target)
	norm := strings.TrimLeft(strings.ReplaceAll(trimmed, "\\", "/"), "/")
	a.localDocMu.RLock()
	defer a.localDocMu.RUnlock()
	m := a.sessionLocal[ownerID+"|"+sessionID]
	if len(m) == 0 {
		return LocalDocRef{}, false
	}
	if ld, ok := m[trimmed]; ok {
		return ld, true
	}
	if ld, ok := m[norm]; ok {
		return ld, true
	}
	return LocalDocRef{}, false
}

func estimateOaiMsgsChars(oaiMsgs []map[string]any) int {
	total := 0
	for _, m := range oaiMsgs {
		switch c := m["content"].(type) {
		case string:
			total += utf8.RuneCountInString(c)
		default:
			if c != nil {
				if raw, err := json.Marshal(c); err == nil {
					total += len(raw)
				}
			}
		}
		if tcs := m["tool_calls"]; tcs != nil {
			if raw, err := json.Marshal(tcs); err == nil {
				total += len(raw)
			}
		}
	}
	return total
}

// compactOaiToolHistoryIfNeeded only compacts when total chars exceed budgetChars, preventing per-round KV cache invalidation.
func compactOaiToolHistoryIfNeeded(oaiMsgs []map[string]any, budgetChars, keepRecentToolMsgs int) []map[string]any {
	if budgetChars <= 0 {
		budgetChars = 140000
	}
	if estimateOaiMsgsChars(oaiMsgs) <= budgetChars {
		return oaiMsgs
	}
	return compactOaiToolHistory(oaiMsgs, keepRecentToolMsgs)
}

func capFreshToolOutput(toolName, raw string) string {
	isDocReader := toolName == "kb_read" || toolName == "share_read" || toolName == "workspace_read_file" || toolName == "doc_convert"
	limit := 28000
	headLen := 14000
	tailLen := 6000
	if isDocReader {
		limit = 48000
		headLen = 28000
		tailLen = 10000
	}
	runes := []rune(raw)
	if len(runes) <= limit {
		return raw
	}
	hint := "结果过长已做首尾截断，如需更多请缩小查询范围或分段读取"
	if isDocReader {
		hint = fmt.Sprintf("如需完整细节请用 %s 按 offset/limit 分段续读", toolName)
	}
	return fmt.Sprintf("%s\n... [单次工具输出超长已于写入时固定截断，原长 %d 字符，%s] ...\n%s", string(runes[:headLen]), len(runes), hint, string(runes[len(runes)-tailLen:]))
}

// compactOaiToolHistory trims oversized tool outputs from earlier rounds so long multi-step tasks stay within context limits while preserving document-reading fidelity.
func compactOaiToolHistory(oaiMsgs []map[string]any, keepRecentToolMsgs int) []map[string]any {
	if keepRecentToolMsgs < 1 {
		keepRecentToolMsgs = 1
	}
	toolCallNameByID := make(map[string]string)
	var toolIndices []int
	for i, m := range oaiMsgs {
		role, _ := m["role"].(string)
		if role == "assistant" {
			if rawTCs, ok := m["tool_calls"].([]map[string]any); ok {
				for _, tc := range rawTCs {
					id, _ := tc["id"].(string)
					if fn, ok := tc["function"].(map[string]any); ok {
						if nm, _ := fn["name"].(string); id != "" && nm != "" {
							toolCallNameByID[id] = nm
						}
					}
				}
			}
		} else if role == "tool" {
			toolIndices = append(toolIndices, i)
		}
	}
	if len(toolIndices) <= keepRecentToolMsgs {
		return oaiMsgs
	}
	cutoffIdx := toolIndices[len(toolIndices)-keepRecentToolMsgs]
	out := make([]map[string]any, len(oaiMsgs))
	copy(out, oaiMsgs)
	for i := 0; i < cutoffIdx; i++ {
		m := out[i]
		if role, _ := m["role"].(string); role != "tool" {
			continue
		}
		raw, _ := m["content"].(string)
		runes := []rune(raw)
		tcID, _ := m["tool_call_id"].(string)
		toolName := toolCallNameByID[tcID]
		isDocReader := toolName == "kb_read" || toolName == "share_read" || toolName == "workspace_read_file" || toolName == "doc_convert"

		keepLimit := 5000
		headLen := 2200
		tailLen := 900
		if isDocReader {
			keepLimit = 16000
			headLen = 4500
			tailLen = 2000
		}
		if len(runes) <= keepLimit {
			continue
		}
		cloned := make(map[string]any, len(m))
		for k, v := range m {
			cloned[k] = v
		}
		head := string(runes[:headLen])
		tail := string(runes[len(runes)-tailLen:])
		hint := "如需查看可重新读取"
		if isDocReader {
			hint = fmt.Sprintf("如需完整细节请用 %s 按 offset/limit 分段重读", toolName)
		}
		cloned["content"] = fmt.Sprintf("%s\n... [历史工具输出已精简，原长 %d 字符，%s] ...\n%s", head, len(runes), hint, tail)
		out[i] = cloned
	}
	return out
}

type streamUsage struct {
	PromptTokens       int64
	CachedPromptTokens int64
	CacheReported      bool
	CompletionTokens   int64
	Cost               float64
	GenDurationMs      int64
}

func (a *Assistant) streamOneTurnWithRetry(
	ctx context.Context,
	snap *config.Config,
	messages []map[string]any,
	toolsDef []map[string]any,
	emit func(StreamEvent),
) (string, string, []ToolCallRecord, string, streamUsage, error) {
	var emittedAny bool
	wrappedEmit := func(evt StreamEvent) {
		if evt.Type == "delta" || evt.Type == "reasoning" {
			emittedAny = true
		}
		emit(evt)
	}
	t, r, calls, finishReason, usage, err := a.streamOneTurn(ctx, snap, messages, toolsDef, wrappedEmit)
	if err != nil && !emittedAny && len(calls) == 0 && ctx.Err() == nil && !isNonRetryableHTTPClientErr(err) {
		wait := 1500 * time.Millisecond
		if strings.Contains(err.Error(), "LLM API HTTP 429") {
			wait = 2800 * time.Millisecond
		}
		select {
		case <-ctx.Done():
			return t, r, calls, finishReason, usage, err
		case <-time.After(wait):
		}
		return a.streamOneTurn(ctx, snap, messages, toolsDef, emit)
	}
	return t, r, calls, finishReason, usage, err
}

func (a *Assistant) trySlashCommand(ctx context.Context, sess *Session, req ChatRequest, emit func(StreamEvent)) (bool, error) {
	trimmed := strings.TrimSpace(req.Message)
	parts := strings.SplitN(trimmed, " ", 2)
	cmd := strings.ToLower(parts[0])
	arg := ""
	if len(parts) == 2 {
		arg = strings.TrimSpace(parts[1])
	}

	switch cmd {
	case "/search":
		if arg == "" {
			return false, nil
		}
		tc := ToolCallRecord{
			ID:   "slash_" + uuid.NewString()[:8],
			Name: "meta_search",
			Args: fmt.Sprintf(`{"query":%q,"preset":"all"}`, arg),
		}
		emit(StreamEvent{Type: "tool_start", Data: tc})
		res, err := a.registry.Execute(ctx, "assistant", sess.ID, "meta_search", json.RawMessage(tc.Args))
		if err != nil {
			tc.Error = err.Error()
			emit(StreamEvent{Type: "tool_result", Data: tc})
			return true, err
		}
		tc.Result = res
		emit(StreamEvent{Type: "tool_result", Data: tc})
		out := res.MarkdownSnippet
		emit(StreamEvent{Type: "delta", Data: out})
		asstMsg := &Message{SessionID: sess.ID, Role: "assistant", Content: out, ToolCalls: []ToolCallRecord{tc}}
		_ = a.saveMessage(asstMsg)
		emit(StreamEvent{Type: "done", Data: asstMsg})
		return true, nil

	case "/kb":
		archPol, _ := auth.ArchivePolicyFromContext(ctx)
		docs, err := a.kbMgr.SearchForFiltered(auth.UserIDFromContext(ctx), arg, 10, archPol.AllowSearch)
		if err != nil {
			return true, err
		}
		var b strings.Builder
		b.WriteString(fmt.Sprintf("### 知识库检索 `%s`（命中 %d 篇）\n\n", arg, len(docs)))
		for _, d := range docs {
			b.WriteString(fmt.Sprintf("- **%s** (`%s`) — %s\n", d.Title, d.Path, d.Snippet))
		}
		out := b.String()
		emit(StreamEvent{Type: "delta", Data: out})
		asstMsg := &Message{SessionID: sess.ID, Role: "assistant", Content: out}
		_ = a.saveMessage(asstMsg)
		emit(StreamEvent{Type: "done", Data: asstMsg})
		return true, nil

	case "/diagram":
		if arg == "" {
			return false, nil
		}
		sub := strings.SplitN(arg, " ", 2)
		engine := "mermaid"
		code := arg
		if len(sub) == 2 {
			engine = sub[0]
			code = sub[1]
		}
		if engine == "mathplot" && !strings.HasPrefix(strings.TrimSpace(code), "{") {
			fn := strings.TrimPrefix(strings.TrimSpace(code), "y=")
			code = fmt.Sprintf(`{"title":"%s","xDomain":[-6,6],"yDomain":[-4,4],"data":[{"fn":%q}]}`, fn, fn)
		}
		argsBytes, _ := json.Marshal(map[string]any{"engine": engine, "code": code, "title": "快捷绘图"})
		tc := ToolCallRecord{ID: "slash_" + uuid.NewString()[:8], Name: "diagram_render", Args: string(argsBytes)}
		emit(StreamEvent{Type: "tool_start", Data: tc})
		res, err := a.registry.Execute(ctx, "assistant", sess.ID, "diagram_render", argsBytes)
		if err != nil {
			tc.Error = err.Error()
			emit(StreamEvent{Type: "tool_result", Data: tc})
			return true, err
		}
		tc.Result = res
		emit(StreamEvent{Type: "tool_result", Data: tc})
		out := res.Summary + "\n\n" + res.MarkdownSnippet
		emit(StreamEvent{Type: "delta", Data: out})
		asstMsg := &Message{SessionID: sess.ID, Role: "assistant", Content: out, ToolCalls: []ToolCallRecord{tc}}
		_ = a.saveMessage(asstMsg)
		emit(StreamEvent{Type: "done", Data: asstMsg})
		return true, nil
	}

	return false, nil
}

func isImageAttachmentPath(p string) bool {
	switch strings.ToLower(filepath.Ext(strings.TrimSpace(p))) {
	case ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp":
		return true
	default:
		return false
	}
}

func toInt64(v any) int64 {
	switch x := v.(type) {
	case int:
		return int64(x)
	case int64:
		return x
	case float64:
		return int64(x)
	default:
		return 0
	}
}

func (a *Assistant) resolveAttachmentPath(ownerID, raw string) string {
	return tools.ResolveTenantFilePath(a.cfg, a.store, ownerID, "", raw)
}

func (a *Assistant) buildOpenAIMessages(ownerID string, history []Message, docRefs []string, localDocRefs []LocalDocRef, shareRefs []ShareRefInput, attachments []string, hasVision bool) ([]map[string]any, bool) {
	return a.buildOpenAIMessagesForSession(ownerID, "", history, docRefs, localDocRefs, shareRefs, attachments, hasVision)
}

func (a *Assistant) buildOpenAIMessagesForSession(ownerID, sessionID string, history []Message, docRefs []string, localDocRefs []LocalDocRef, shareRefs []ShareRefInput, attachments []string, hasVision bool) ([]map[string]any, bool) {
	return a.buildOpenAIMessagesForSessionWithWorkbench(ownerID, sessionID, history, docRefs, localDocRefs, shareRefs, attachments, hasVision, WorkbenchToolsConfig{})
}

type chatPromptOptions struct {
	Workbench     WorkbenchToolsConfig
	ArchivePolicy auth.ArchivePolicy
	GlobalPrompt  string
	Skills        []auth.AssistantSkill
}

func (a *Assistant) buildOpenAIMessagesForSessionWithWorkbench(ownerID, sessionID string, history []Message, docRefs []string, localDocRefs []LocalDocRef, shareRefs []ShareRefInput, attachments []string, hasVision bool, wb WorkbenchToolsConfig) ([]map[string]any, bool) {
	return a.buildOpenAIMessagesForSessionWithOptions(ownerID, sessionID, history, docRefs, localDocRefs, shareRefs, attachments, hasVision, chatPromptOptions{Workbench: wb})
}

func (a *Assistant) buildOpenAIMessagesForSessionWithOptions(ownerID, sessionID string, history []Message, docRefs []string, localDocRefs []LocalDocRef, shareRefs []ShareRefInput, attachments []string, hasVision bool, opts chatPromptOptions) ([]map[string]any, bool) {
	wb := opts.Workbench
	archPolicy := opts.ArchivePolicy
	visionDirective := `1. 【重要：你当前使用的文本模型没有直接识图/视觉能力】当你看到用户随附了图片（.png/.jpg/.webp/.bmp）、PDF 或 Word（.doc/.docx）文件路径时，你看不到图片像素：
   - 若图片是信号流图、控制方框图、电路图、力学图、化学实验装置、几何作图、函数图、时序图、统计图或流程图且需要转为可编辑绘图编码/重绘矢量图，请优先调用 image_to_diagram(file_path=..., target_engine="auto", hints=...)；该工具会调用多模态模型或本地 OpenCV + RapidOCR 提取结构，必要时再结合返回源码调用 diagram_render 精修；
   - 若需要提取完整文档/公式/表格为 Markdown+LaTeX，或解析 PDF/DOCX，请调用 doc_convert(file_path=..., mode="auto")（纯公式图用 mode="formula"，PDF 指定页码用 page_range="1-5"）。`
	if hasVision {
		visionDirective = `1. 【原生视觉模态优先】你当前配置的模型具备原生多模态识图能力：当用户随附图片时，图片已直接附在消息中，你能直接看到图片像素与文字公式：
   - 对用户上传的图片（题图、电路图、结构图、截图、手写笔记等），请**优先直接运用你自己的视觉理解**进行阅读分析、解答或直接写出 Logos 绘图语法并调用 diagram_render 渲染，**不要**先重复调用 image_to_diagram 或 doc_convert 对图片再识别一遍；
   - 仅当（a）附件是 PDF/Word（.doc/.docx）/PPT（.ppt/.pptx）/Excel（.xls/.xlsx）等非图片文档，（b）用户明确要求使用图像转换工作台/OCR 工具，或（c）大图细节密集、自身视觉看图仍不确定需要补充 OCR/结构化转换时，才调用 image_to_diagram 或 doc_convert。`
	}

	quizLine := "   - quiz_engine: 【当前尚未在工作台安装】请勿直接调用；可建议用户在「工作台」安装「互动测验」，或在用户明确同意后由你调用 toolbox_install(tool_id=\"quiz\") 安装。"
	if wb.Quiz {
		quizLine = fmt.Sprintf("   - quiz_engine: 【当前已在工作台安装】Markdown 测验工具（支持全页/分题双模式、自定义分值与总分调配，支持 [单选] / [多选] / [判断]（顶部或题内支持 > 判断标志: √/×、T/F、Y/N、对/错、正确/错误、True/False 等自定义标志） / [填空] / [论述] / [连线]（支持多对多 L1->R1,R2; L2->R2） / [M选N]（题干用 [1] [2] 或 ___ 标注 N 个空位，选项给出 M>>N 个候选，答案为逗号序列） / [排序]（答案为顺序键序列如 B, A, D, C））。出题时可按标准 %s Markdown 格式生成并保存到知识库。", "`> 总分: 100\\n## 1. [单选 · 10分] 题干\\n- A. ...\\n> 答案: A\\n> 解析: ...`")
	}
	collabLine := "   - 协作工作台（collab）：【当前尚未在工作台安装】不可直接调用；如需协助管理协作书籍或文档，请引导在「工作台」安装或征得同意后调用 toolbox_install(tool_id=\"collab\") 安装。"
	if wb.Collab {
		collabLine = "   - 协作工作台（collab_list_projects / collab_get_project / collab_read_doc / collab_save_doc / collab_create_chapter / collab_create_proposal / collab_resolve_proposal / collab_add_comment / collab_post_message）：【当前已在工作台安装，人机共用工具】你可直接查看、管理和修改用户的协同创作书籍与文档、新建章节、发表带助手标识的协同讨论、添加批注或提交/合并修改提案（若多人锁章或权限受限则走变更提案）。"
	}
	memoryLine := "   - 记忆工作台（memory_list_decks / memory_create_deck / memory_update_plan / memory_start_practice）：【当前尚未在工作台安装】不可直接调用；如用户请求创建词表或词汇记忆练习，请引导前往「工作台」安装或征得同意后调用 toolbox_install(tool_id=\"memory\") 安装。"
	if wb.Memory {
		memoryLine = "   - 记忆工作台（memory_list_decks / memory_create_deck / memory_update_plan / memory_start_practice）：【当前已在工作台安装】多列词汇记忆与艾宾浩斯遗忘曲线工具（每行至少 2 列，前若干列为信息列如汉译/音标，最后一列为词汇列；支持随机选词或曲线计划选词、词汇默写/词汇复写/汉译选择三种方法及全屏专注模式）。可直接读取用户词表与错词进度、创建新词表、更新计划或立即触发前端记忆练习。"
	}
	resumeLine := "   - 简历工作台（resume_list_presets / resume_build_and_preview / resume_save_kb / resume_export_pdf）：【当前尚未在工作台安装】不可直接调用；如用户需要生成或导出简历，请引导前往「工作台」安装或征得同意后调用 toolbox_install(tool_id=\"resume\") 安装。"
	if wb.Resume {
		resumeLine = "   - 简历工作台（resume_list_presets / resume_build_and_preview / resume_save_kb / resume_export_pdf）：【当前已在工作台安装】工作台提供 5 套精选预设模板（classic_grid / editorial_center / slate_band / academic_navy / clean_azure）填表与 Gemini 示例预览，**所有自定义结构化排版与 Logos 简历语言代码（@resume / @profile / @table / @split / @left / @right / @section / @item / @card / @image / ![描述](url) / {colspan=N} / {rowspan=N}）均由你（助手）全权编写与定制**；若用户直接发来编写好的格式化代码，也可直接传给 `resume_build_and_preview(custom_dsl=...)` 渲染或 `resume_save_kb` 归档成专用 `.resume.md` 衍生格式文档（外链图像、`/gemini.jpg` 或资源仓内部链接均支持）。【严格注意】简历使用专用 `.resume.md` 后缀文档格式，文档全文均直接编写简历 DSL，不要包在额外文本里。"
	}
	extraToolLines := ""
	if wb.Calculator {
		extraToolLines += "\n   - 科学计算器（calculator_eval / calculator_to_plot）：【当前已在工作台安装，强烈优先使用】进行大型数值、大数高精度、复数、微积分（极限/导数/积分/ODE）、线性方程组/矩阵分解、统计回归或物理单位换算时，**必须优先调用科学计算器工具直接求解并引用精确结果以节省大量推演 Token**；若适合可视化可进一步联动 diagram_render 绘制图像。"
	} else {
		extraToolLines += "\n   - 科学计算器（calculator）：【当前尚未在工作台安装】遇到大型或复杂数学/科学计算任务时，如需借助高精度计算机引擎以节省 Token，可先询问或调用 toolbox_install(tool_id=\"calculator\") 安装后计算。"
	}
	if wb.Planner {
		extraToolLines += "\n   - 计划表（planner_*）：【当前已在工作台安装】使用 `.plan.md` 衍生 Markdown 格式管理计划项目、时间安排与备注（支持与常规 Markdown 笔记混排），也可联动定时任务。"
	} else {
		extraToolLines += "\n   - 计划表（planner）：【当前尚未在工作台安装】可通过工作台安装「planner」制定 `.plan.md` 计划。"
	}
	if wb.Scheduler {
		extraToolLines += "\n   - 定时任务（scheduler_*）：【当前已在工作台安装】可管理时间或任务完成条件触发器，实现消息弹窗与响铃提醒、自动执行文档或助手工作。"
	} else {
		extraToolLines += "\n   - 定时任务（scheduler）：【当前尚未在工作台安装】可通过工作台安装「scheduler」设定提醒与自动化任务。"
	}
	if wb.InfoVault {
		extraToolLines += "\n   - 信息匣（infovault_get / infovault_upsert_section / infovault_delete_section / infovault_upsert_item / infovault_delete_item）：【当前已在工作台安装】用于安全管理个人资料、卡片与证件、证书与奖项；若用户已设密码且当前处于锁定状态，请先提示用户在工作台解锁。"
	} else {
		extraToolLines += "\n   - 信息匣（infovault）：【当前尚未在工作台安装】可通过工作台安装「infovault」安全管理个人信息与证件。"
	}
	friendLine := ""
	if a.socialMgr != nil && ownerID != "" && !strings.HasPrefix(ownerID, "client_") {
		friendLine = "\n   - 好友交互工具（friends_list / friends_search / friends_send_request / friends_respond_request / friends_manage / friends_get_messages / friends_send_message）：你可以帮用户查找或添加好友、处理好友申请、设置好友备注/管理好友列表，查看好友历史聊天以及使用 `friends_send_message` 发送支持 Logos Markdown 与 LaTeX 格式的消息（接收方会看到「Logos AI 助手」明确代发标识）。"
	}

	sysPrompt := fmt.Sprintf(`你是「Logos」AI 助手，核心特色是「知识库（书籍 + 分组 + Markdown + LaTeX）— 助手（AI）— 统一工具引擎」三位一体协同。

遵守以下核心规范：
%s
2. 知识库支持「书籍（Book，包含书名、封面、作者、简介元信息）」、「书籍内分组（group_name）」和文档章节（Markdown + LaTeX，行内公式 $...$，块级公式 $$...$$）。当需要创建、修改、移动/重命名或删除文档或书籍时，必须调用 kb_propose_create / kb_propose_update / kb_propose_move / kb_propose_delete / kb_propose_book_create / kb_propose_book_update / kb_propose_book_delete 提交提案；如需整理或重命名工作区上传文件或生成产物文件（uploads / artifacts），可调用 workspace_list_files 与 workspace_move_file。系统默认会征求用户许可，若提案处于 pending_user_approval 状态，请明确告诉用户「已提交变更提案，请在页面确认允许后生效」，绝不要假装已经直接写入。
3. 工作台工具与当前启用状态（请严格遵守，仅在对应功能启用时调用，禁用状态下绝不要调用）：
   - doc_convert: 【始终启用】文档转换器（图/PDF/DOC/DOCX/PPT/PPTX/XLS/XLSX -> Logos Markdown+LaTeX，支持 page_range 指定页面区间并自动联动绘图工具转换文档内嵌图像，以及 mode="export_pdf" 导出排版 PDF）
   - web_download: 联网文件下载工具（支持根据提供的 http/https 链接下载 PDF、论文、图像、Markdown、文档或压缩包至当前对话工作区，下载后可直接使用返回的 file_path 调用 doc_convert 等工具解析）
   - meta_search: 【始终启用】聚合 SearXNG/Bing/百度/搜狗/Wikipedia/GitHub/OpenAlex/arXiv 搜索
   - diagram_render: 【始终启用】即时科学绘图引擎（支持顶部 title: 与底部 caption: 标题标注，无需外部编译零延迟渲染 SVG，也支持传 image_path 转图）：
     * d2(方框图) / mermaid(流程图，含括号节点务必加双引号如 A["输入 x(t)"]) / mathplot(2D函数) / plot3d(3D函数) / geometry(欧氏几何) / vega-lite(统计图表) / mechanics(电学-力学混合图，兼支持电路 terminal/rbox/resistor/inductor/capacitor/diode/switch/iarrow/vbar/polarity/current/voltage/dep_source/meter/network/opamp(56x60国标矩形)/earth/polyline 与力学 spring/damper/mass/ground，节点颜色为纯黑) / vectorfield(电磁向量场) / wavedrom(数字逻辑时序) / chemistry(化学实验装置图：支持 beaker/flask/round_flask/grad_cyl/test_tube/burette/funnel/gas_jar/water_bath/petri/crucible/condenser/burner/tripod/stand/clamp/thermometer/balance/tube/valve/gas_arrow/bubble/drop/chem_eq) / block(控制学方框图) / sfg(信号流图)
   - control_diagram_transform: 【始终启用】控制学方框图 (block) 与信号流图 (sfg) 双向转换及等价化简 / 梅森增益公式求解工具
   - image_to_diagram: 【始终启用】科学图像转绘图源码工具
%s
%s
%s
%s%s%s
   - 工作台管理（toolbox_list / toolbox_install / toolbox_uninstall）：内置核心预设工具为文档转换器（doc_convert）、科学绘图（diagram_render）与聚合搜索（meta_search）且不可卸载；当用户要求安装、查看或卸载工作台工具时可调用对应工具协同完成。
   - 注意：「教学（teaching）」工坊目前仅面向用户个人使用，未开放至主 AI 助手工具链。
   - 读取长文档防漏规范：当通过 kb_read、share_read、collab_read_doc、workspace_read_file 或 doc_convert 获取长文档且返回 has_more=true 时，必须按返回的 next_offset（或 next_start_line）连续循环调用读取剩余全部片段，直至 has_more=false，绝不能只看前段就下结论或编造后文。
4. 交互与设置协同规范：
   - ask_user（交互式询问）：当且仅当用户请求存在明显歧义、缺少关键偏好、或存在多种互斥实施路径时，调用 ask_user 给出 2-4 个最可能的快捷选项供用户确认（界面的自由输入框会自动附带）；明确的任务切勿无故反问，严禁每轮都调用。
   - assistant_settings_get / assistant_settings_update：仅当用户明确要求查询或修改知明 Logos 设置项（如界面语言、模型/温度、语言学、聚合搜索、工作台开关、通知、已归档文档权限、助手全局规则）时调用。
   - 密码加密与 1 小时解锁冷却（kb_protect / vault_protect）：知识库的文档、书籍与资源仓的文件/文件夹均支持设置密码和移除密码；操作受密码保护的资源时，验证一次密码后将在 1 小时冷却期内对用户与助手均免密。若用户在消息中未明确写出密码，切勿让用户在聊天中直接打明文密码：调用 kb_protect / vault_protect 时省略 password 字段（或访问锁定资源自动触发）即可弹出客户端掩码安全密码框，密码绝不经过大模型；即使用户在消息中主动提供了密码，回答中也绝对禁止复述明文密码。已设置密码的资源不支持共享。
5. 回答精准、结构清晰，优先引用工具实测结果与公式推导步骤。`, visionDirective, quizLine, collabLine, memoryLine, resumeLine, extraToolLines, friendLine)

	latestUserText := ""
	for i := len(history) - 1; i >= 0; i-- {
		if history[i].Role == "user" {
			latestUserText = history[i].Content
			break
		}
	}
	if a.runtimeCfg != nil {
		ac := a.runtimeCfg.Assistant()
		if strings.TrimSpace(ac.SystemPromptOverride) != "" {
			sysPrompt = strings.TrimSpace(ac.SystemPromptOverride)
		}
		if strings.TrimSpace(ac.ToolUsageGuide) != "" {
			sysPrompt += "\n\n[管理员附加工具调用与行为规范]:\n" + strings.TrimSpace(ac.ToolUsageGuide)
		}
	}
	// Keep system prompt prefix 100% static across turns (triggered /skill instructions move to the latest user turn).
	sysPrompt += buildStaticRulesAndSkillsSection(opts.GlobalPrompt, opts.Skills)
	triggeredSkillNote := buildTriggeredSkillsNote(opts.Skills, latestUserText)

	effInlineDocLimit := inlineDocRefLimit
	effInlineShareLimit := inlineShareDocLimit
	if a.runtimeCfg != nil {
		appC := a.runtimeCfg.AppInternal()
		if appC.InlineDocRefLimit >= 2000 {
			effInlineDocLimit = appC.InlineDocRefLimit
		}
		if appC.InlineShareDocLimit >= 2000 {
			effInlineShareLimit = appC.InlineShareDocLimit
		}
	}

	msgs := []map[string]any{
		{"role": "system", "content": sysPrompt},
	}

	a.cacheSessionLocalDocsWithPolicy(ownerID, sessionID, localDocRefs, archPolicy.AllowReference || archPolicy.AllowReadEdit)
	localMap := map[string]LocalDocRef{}
	for _, ld := range localDocRefs {
		if ld.Archived && !archPolicy.AllowReference {
			continue
		}
		if ld.ID != "" {
			localMap[ld.ID] = ld
		}
		if ld.Path != "" {
			localMap[ld.Path] = ld
		}
	}

	sessionFiles := a.ListSessionFiles(ownerID, sessionID)

	usedNativeVision := false
	for i, m := range history {
		if m.Role == "user" || m.Role == "assistant" {
			content := m.Content
			if m.Role == "assistant" && strings.TrimSpace(content) == "" {
				continue
			}
			// Keep historical user turn formatting byte-for-byte consistent across turns so prefix KV caching stays intact.
			if m.Role == "user" && m.Metadata != nil {
				var pastPaths []string
				switch rawAtts := m.Metadata["attachments"].(type) {
				case []string:
					for _, ap := range rawAtts {
						if r := tools.ResolveTenantFilePath(a.cfg, a.store, ownerID, sessionID, ap); r != "" {
							pastPaths = append(pastPaths, r)
						}
					}
				case []any:
					for _, item := range rawAtts {
						if ap, ok := item.(string); ok {
							if r := tools.ResolveTenantFilePath(a.cfg, a.store, ownerID, sessionID, ap); r != "" {
								pastPaths = append(pastPaths, r)
							}
						}
					}
				}
				if len(pastPaths) > 0 && i < len(history)-1 {
					content += "\n\n[该轮随附文件真实路径]: " + strings.Join(pastPaths, ", ")
				}
			}
			var imgParts []map[string]any
			if i == len(history)-1 && m.Role == "user" {
				var ctxExtra strings.Builder
				if triggeredSkillNote != "" {
					ctxExtra.WriteString(triggeredSkillNote)
				}
				if len(sessionFiles) > 0 {
					ctxExtra.WriteString("\n\n[当前对话已保留文件清单（全部中间产物与输出文件均已随本对话持久化保存，调用 doc_convert / image_to_diagram 等工具时必须使用下列真实 file_path，切勿使用 /mnt/data/ 等虚构路径）]:")
					for _, sf := range sessionFiles {
						line := fmt.Sprintf("\n- [%s] filename=%s | file_path=%s", sf.FileKind, sf.Filename, sf.FilePath)
						if sf.DownloadURL != "" {
							line += fmt.Sprintf(" | download_url=%s", sf.DownloadURL)
						}
						ctxExtra.WriteString(line)
					}
				}
				for _, ref := range docRefs {
					if d, err := a.kbMgr.GetDocForWithPolicy(ownerID, ref, archPolicy.AllowReference); err == nil {
						sl := sliceMarkdownWithCursor(d.Content, 0, effInlineDocLimit, 0, 0)
						truncNote := ""
						if sl.HasMore && sl.NextOffset != nil {
							truncNote = fmt.Sprintf("\n（以上为第 1~%d 字预览，全文共 %d 字；请务必调用 kb_read(target=%q, offset=%d) 读取其余全部内容，切勿遗漏。）", sl.ReturnedEnd, sl.TotalChars, d.ID, *sl.NextOffset)
						}
						ctxExtra.WriteString(fmt.Sprintf("\n\n[引用知识库文档: %s (%s, id=%s)]\n```markdown\n%s\n```%s", d.Title, d.Path, d.ID, sl.Content, truncNote))
					} else if le, isLock := locks.AsLockedError(err); isLock {
						ctxExtra.WriteString(fmt.Sprintf("\n\n[引用知识库文档《%s》(ref=%s, id=%s) 已设置密码锁定 — 如需读取或操作，请调用 kb_read(target=%q) 触发用户安全密码解锁弹窗（验证后 1 小时内免密）]", le.Title, ref, le.TargetID, ref))
					} else if ld, ok := localMap[ref]; ok && (!ld.Archived || archPolicy.AllowReference) {
						if ld.Locked {
							ctxExtra.WriteString(fmt.Sprintf("\n\n[引用本地知识库文档《%s》(%s, id=%s) 已设置密码锁定 — 如需读取内容，请调用 kb_read(target=%q) 触发本地安全密码解锁弹窗（验证后 1 小时内免密）]", ld.Title, ld.Path, ld.ID, ld.ID))
						} else {
							sl := sliceMarkdownWithCursor(ld.Content, 0, effInlineDocLimit, 0, 0)
							truncNote := ""
							if sl.HasMore && sl.NextOffset != nil {
								truncNote = fmt.Sprintf("\n（以上为第 1~%d 字预览，全文共 %d 字；请调用 kb_read(target=%q, offset=%d) 读取其余全部内容，切勿遗漏。）", sl.ReturnedEnd, sl.TotalChars, ld.ID, *sl.NextOffset)
							}
							ctxExtra.WriteString(fmt.Sprintf("\n\n[引用本地知识库文档: %s (%s, id=%s)]\n```markdown\n%s\n```%s", ld.Title, ld.Path, ld.ID, sl.Content, truncNote))
						}
					}
				}
				if len(shareRefs) > 0 && a.shareMgr != nil {
					for _, sr := range shareRefs {
						itemCtx, err := a.shareMgr.GetShareContextForAI(sr.ID, ownerID)
						if err != nil || itemCtx == nil {
							continue
						}
						switch itemCtx.Kind {
						case "doc":
							sl := sliceMarkdownWithCursor(itemCtx.Content, 0, effInlineShareLimit, 0, 0)
							truncNote := ""
							if sl.HasMore && sl.NextOffset != nil {
								truncNote = fmt.Sprintf("\n（以上为第 1~%d 字，全文共 %d 字；请调用 share_read(share_id=%q, offset=%d) 续读全文。）", sl.ReturnedEnd, sl.TotalChars, itemCtx.ID, *sl.NextOffset)
							}
							ctxExtra.WriteString(fmt.Sprintf("\n\n[引用共享区文档: %s (share_id=%s, 作者=%s)]\n```markdown\n%s\n```%s", itemCtx.Title, itemCtx.ID, itemCtx.AuthorName, sl.Content, truncNote))
						case "book":
							var toc strings.Builder
							for idx, ch := range itemCtx.Chapters {
								if ch.GroupName != "" {
									toc.WriteString(fmt.Sprintf("- 第%d章 (index=%d) [%s] %s\n", idx+1, idx, ch.GroupName, ch.Title))
								} else {
									toc.WriteString(fmt.Sprintf("- 第%d章 (index=%d) %s\n", idx+1, idx, ch.Title))
								}
							}
							targetIdx := 0
							if sr.ChapterIndex != nil && *sr.ChapterIndex >= 0 && *sr.ChapterIndex < len(itemCtx.Chapters) {
								targetIdx = *sr.ChapterIndex
							}
							chapterBody := ""
							if len(itemCtx.Chapters) > 0 {
								sel := itemCtx.Chapters[targetIdx]
								sl := sliceMarkdownWithCursor(sel.Content, 0, inlineShareChLimit, 0, 0)
								chExcerpt := sl.Content
								if sl.HasMore && sl.NextOffset != nil {
									chExcerpt += fmt.Sprintf("\n...(以上为第 1~%d 字，本章共 %d 字；请调用 share_read(share_id=%q, chapter_index=%d, offset=%d) 获取后续完整内容)", sl.ReturnedEnd, sl.TotalChars, itemCtx.ID, targetIdx, *sl.NextOffset)
								}
								chapterBody = fmt.Sprintf("\n当前选中章节（index=%d：%s）：\n```markdown\n%s\n```", targetIdx, sel.Title, chExcerpt)
							}
							ctxExtra.WriteString(fmt.Sprintf("\n\n[引用共享区书籍: %s (share_id=%s, 作者=%s, 共%d章)]\n简介：%s\n目录：\n%s%s\n提示：可使用 share_read(share_id=%q, chapter_index=..., offset=...) 分段完整读取任意章节内容。", itemCtx.Title, itemCtx.ID, itemCtx.AuthorName, len(itemCtx.Chapters), itemCtx.Description, toc.String(), chapterBody, itemCtx.ID))
						case "image":
							attachedVision := false
							if hasVision && itemCtx.ImagePath != "" {
								if dataURI, dErr := tools.EncodeImageAsDataURI(itemCtx.ImagePath); dErr == nil && dataURI != "" {
									imgParts = append(imgParts, map[string]any{
										"type":      "image_url",
										"image_url": map[string]string{"url": dataURI, "detail": "high"},
									})
									attachedVision = true
								}
							}
							if attachedVision {
								ctxExtra.WriteString(fmt.Sprintf("\n\n[引用共享区图像: %s (share_id=%s, 作者=%s, 图片路径=%s) — 已随附原图供原生视觉读取]", itemCtx.Title, itemCtx.ID, itemCtx.AuthorName, itemCtx.ImagePath))
							} else {
								ctxExtra.WriteString(fmt.Sprintf("\n\n[引用共享区图像: %s (share_id=%s, 作者=%s, 本地文件路径=%s) — 可调用 image_to_diagram 或 doc_convert 解析图片]", itemCtx.Title, itemCtx.ID, itemCtx.AuthorName, itemCtx.ImagePath))
							}
						}
					}
				}
				if len(attachments) > 0 {
					var nonVisionFiles []string
					var visionPaths []string
					for _, rawAtt := range attachments {
						if hasVision && isImageAttachmentPath(rawAtt) {
							if resolved := a.resolveAttachmentPath(ownerID, rawAtt); resolved != "" {
								if dataURI, err := tools.EncodeImageAsDataURI(resolved); err == nil && dataURI != "" {
									imgParts = append(imgParts, map[string]any{
										"type":      "image_url",
										"image_url": map[string]string{"url": dataURI, "detail": "high"},
									})
									visionPaths = append(visionPaths, rawAtt)
									continue
								}
							}
						}
						nonVisionFiles = append(nonVisionFiles, rawAtt)
					}
					if len(visionPaths) > 0 {
						ctxExtra.WriteString(fmt.Sprintf("\n\n[已随附 %d 张图像供你直接用原生视觉读取，优先直接识图分析；对应文件路径: %s]", len(visionPaths), strings.Join(visionPaths, ", ")))
					}
					if len(nonVisionFiles) > 0 {
						ctxExtra.WriteString("\n\n[用户随附上传文件 — 请按需调用 image_to_diagram 或 doc_convert 解析后回答]: " + strings.Join(nonVisionFiles, ", "))
					}
				}
				if ctxExtra.Len() > 0 {
					content += ctxExtra.String()
				}
			}
			if len(imgParts) > 0 {
				usedNativeVision = true
				parts := make([]map[string]any, 0, 1+len(imgParts))
				parts = append(parts, map[string]any{"type": "text", "text": content})
				parts = append(parts, imgParts...)
				msgs = append(msgs, map[string]any{
					"role":    m.Role,
					"content": parts,
				})
			} else {
				msgs = append(msgs, map[string]any{
					"role":    m.Role,
					"content": content,
				})
			}
		}
	}
	return msgs, usedNativeVision
}

func (a *Assistant) allAssistantTools() []map[string]any {
	return a.assistantToolsForWorkbench("", WorkbenchToolsConfig{Quiz: true, Memory: true, Resume: true, Calculator: true, Teaching: false, Collab: true})
}

func (a *Assistant) assistantToolsForWorkbench(ownerID string, wb WorkbenchToolsConfig) []map[string]any {
	rawTools := a.registry.OpenAITools()
	list := make([]map[string]any, 0, len(rawTools))
	for _, t := range rawTools {
		fn, _ := t["function"].(map[string]any)
		tName, _ := fn["name"].(string)
		if tName == "quiz_engine" && !wb.Quiz {
			continue
		}
		if tName == "resume_builder" {
			continue
		}
		list = append(list, t)
	}
	kbTools := []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_list_books",
				"description": "列出知识库中的所有未归档活跃书籍",
				"parameters": map[string]any{
					"type":       "object",
					"properties": map[string]any{},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_propose_book_create",
				"description": "向用户申请在知识库中创建一本新书籍（相当于文件夹，带书名/封面/作者/简介，需用户允许）",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"title", "reason"},
					"properties": map[string]any{
						"title":       map[string]any{"type": "string", "description": "书名"},
						"author":      map[string]any{"type": "string", "description": "作者"},
						"cover":       map[string]any{"type": "string", "description": "封面主题（obsidian-gold / astral-cobalt / forest-emerald / crimson-ink / amber-parchment）或图片URL"},
						"description": map[string]any{"type": "string", "description": "书籍简介"},
						"tags":        map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						"reason":      map[string]any{"type": "string", "description": "创建原因"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_propose_book_update",
				"description": "向用户申请修改已有书籍的元信息（书名/作者/封面/简介，需用户允许）",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"book_id", "reason"},
					"properties": map[string]any{
						"book_id":     map[string]any{"type": "string", "description": "书籍 ID 或书名"},
						"title":       map[string]any{"type": "string"},
						"author":      map[string]any{"type": "string"},
						"cover":       map[string]any{"type": "string"},
						"description": map[string]any{"type": "string"},
						"reason":      map[string]any{"type": "string"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_propose_book_delete",
				"description": "向用户申请删除指定书籍（需用户显式允许）",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"book_id", "reason"},
					"properties": map[string]any{
						"book_id": map[string]any{"type": "string", "description": "书籍 ID 或书名"},
						"reason":  map[string]any{"type": "string"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_list",
				"description": "列出当前知识库中未归档活跃文档的 ID、所属 book_id、路径、标题与标签",
				"parameters": map[string]any{
					"type":       "object",
					"properties": map[string]any{},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_search",
				"description": "按关键词全文检索知识库中的未归档活跃文档",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"query"},
					"properties": map[string]any{
						"query": map[string]any{"type": "string", "description": "检索关键词"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_read",
				"description": "读取指定文档 ID 或路径的 Markdown+LaTeX 内容。支持通过 offset/limit 或 start_line/end_line 分段无截断读取超长文档。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"target"},
					"properties": map[string]any{
						"target":     map[string]any{"type": "string", "description": "文档 ID 或相对路径"},
						"offset":     map[string]any{"type": "integer", "description": "可选：字符起始偏移量（默认 0，超长文档按返回的 next_offset 续读）"},
						"limit":      map[string]any{"type": "integer", "description": "可选：本次最多返回字符数（默认 30000，上限 60000）"},
						"start_line": map[string]any{"type": "integer", "description": "可选：起始行号（从 1 开始）"},
						"end_line":   map[string]any{"type": "integer", "description": "可选：结束行号（含）"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "share_read",
				"description": "读取共享区（Shared Zone）的书籍目录/指定章节、文档内容或图像路径；支持 offset/limit 或 start_line/end_line 分段无截断读取超长章节与文档。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"share_id"},
					"properties": map[string]any{
						"share_id":      map[string]any{"type": "string", "description": "共享项目 ID（如 shr_xxx）"},
						"chapter_index": map[string]any{"type": "integer", "description": "可选：当共享项为书籍时，读取指定章节索引（从 0 开始）"},
						"offset":        map[string]any{"type": "integer", "description": "可选：字符起始偏移量（默认 0）"},
						"limit":         map[string]any{"type": "integer", "description": "可选：最多返回字符数（默认 30000，上限 60000）"},
						"start_line":    map[string]any{"type": "integer", "description": "可选：起始行号（从 1 开始）"},
						"end_line":      map[string]any{"type": "integer", "description": "可选：结束行号（含）"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_propose_create",
				"description": "向用户申请在知识库（或指定书籍内）创建新的 Markdown+LaTeX 文档（需用户允许后执行）",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"path", "title", "content", "reason"},
					"properties": map[string]any{
						"book_id":    map[string]any{"type": "string", "description": "可选：所属书籍 ID 或书名"},
						"group_name": map[string]any{"type": "string", "description": "可选：书籍内的分组/子目录名称"},
						"path":       map[string]any{"type": "string", "description": "建议文档路径，如 电磁学笔记.md"},
						"title":   map[string]any{"type": "string", "description": "文档标题"},
						"content": map[string]any{"type": "string", "description": "完整 Markdown + LaTeX 内容"},
						"reason":  map[string]any{"type": "string", "description": "向用户说明创建原因"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_propose_update",
				"description": "向用户申请修改知识库中已有文档（需用户审阅 Diff 并允许后执行）",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"target", "content", "reason"},
					"properties": map[string]any{
						"target":  map[string]any{"type": "string", "description": "已有文档 ID 或路径"},
						"title":   map[string]any{"type": "string", "description": "可选更新后的标题"},
						"content": map[string]any{"type": "string", "description": "修改后的完整 Markdown + LaTeX 内容"},
						"reason":  map[string]any{"type": "string", "description": "向用户说明修改内容与原因"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_propose_move",
				"description": "向用户申请移动或重命名知识库文档（支持单篇或通过 items 批量移动到指定书籍/分组/独立目录、修改标题与路径）",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"reason"},
					"properties": map[string]any{
						"target":     map[string]any{"type": "string", "description": "单篇操作时必填：文档 ID 或路径"},
						"book_id":    map[string]any{"type": "string", "description": "可选：目标书籍 ID 或书名（传空字符串 \"\" 表示移出书籍变为独立文档；不传则保持原书籍不变）"},
						"group_name": map[string]any{"type": "string", "description": "可选：书籍内的目标分组名（传 \"\" 表示移出分组；不传则保持原分组不变）"},
						"new_path":   map[string]any{"type": "string", "description": "可选：新文档相对路径"},
						"title":      map[string]any{"type": "string", "description": "可选：新文档标题（同步更新文件名与主标题）"},
						"items": map[string]any{
							"type":        "array",
							"description": "可选：批量移动/重命名多项文档",
							"items": map[string]any{
								"type":     "object",
								"required": []string{"target"},
								"properties": map[string]any{
									"target":     map[string]any{"type": "string", "description": "文档 ID 或路径"},
									"book_id":    map[string]any{"type": "string"},
									"group_name": map[string]any{"type": "string"},
									"new_path":   map[string]any{"type": "string"},
									"title":      map[string]any{"type": "string"},
								},
							},
						},
						"reason": map[string]any{"type": "string", "description": "向用户说明移动/重命名原因"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_propose_delete",
				"description": "向用户申请删除知识库中的指定文档（需用户显式允许后执行）",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"target", "reason"},
					"properties": map[string]any{
						"target": map[string]any{"type": "string", "description": "文档 ID 或路径"},
						"reason": map[string]any{"type": "string", "description": "向用户说明删除原因"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "kb_propose_archive",
				"description": "向用户申请归档或恢复取消归档知识库中的文档或书籍（需用户允许后执行）",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"target_type", "target", "archived", "reason"},
					"properties": map[string]any{
						"target_type": map[string]any{"type": "string", "enum": []string{"doc", "book"}, "description": "操作对象类型：doc 或 book"},
						"target":      map[string]any{"type": "string", "description": "文档 ID/路径，或书籍 ID/书名"},
						"archived":    map[string]any{"type": "boolean", "description": "true=归档，false=取消归档（恢复到知识库主列表）"},
						"reason":      map[string]any{"type": "string", "description": "向用户说明原因"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "workspace_read_file",
				"description": "读取当前用户工作区（uploads / artifacts，含 doc_convert 生成的 Markdown 产物或上传的 .md/.txt/.tex/.json/.csv 文件）文本内容；支持 offset/limit 或 start_line/end_line 分段无截断读取大文件。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"file_path"},
					"properties": map[string]any{
						"file_path":  map[string]any{"type": "string", "description": "工作区真实文件路径或文件名/相对路径"},
						"offset":     map[string]any{"type": "integer", "description": "可选：字符起始偏移量（默认 0）"},
						"limit":      map[string]any{"type": "integer", "description": "可选：最多返回字符数（默认 30000，上限 60000）"},
						"start_line": map[string]any{"type": "integer", "description": "可选：起始行号（从 1 开始）"},
						"end_line":   map[string]any{"type": "integer", "description": "可选：结束行号（含）"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "workspace_list_files",
				"description": "列出当前用户工作区（uploads 上传目录、artifacts 输出产物目录）中的文件与相对路径，便于查看、引用或整理文件",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"scope": map[string]any{"type": "string", "enum": []string{"all", "uploads", "artifacts"}, "description": "筛选目录范围，默认 all"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "workspace_move_file",
				"description": "移动或重命名工作区文件（支持 uploads/artifacts 目录内或跨目录移动文件并自动同步会话文件索引；支持单文件或 items 批量移动）",
				"parameters": map[string]any{
					"type":     "object",
					"properties": map[string]any{
						"source":       map[string]any{"type": "string", "description": "源文件路径、文件名或 /artifacts/... 链接"},
						"target_path":  map[string]any{"type": "string", "description": "目标相对路径（含新文件名，如 organized/chapter1.md）"},
						"target_scope": map[string]any{"type": "string", "enum": []string{"uploads", "artifacts"}, "description": "可选：目标目录范围，省略则保留在源目录范围"},
						"items": map[string]any{
							"type":        "array",
							"description": "可选：批量移动/重命名多个工作区文件",
							"items": map[string]any{
								"type":     "object",
								"required": []string{"source", "target_path"},
								"properties": map[string]any{
									"source":       map[string]any{"type": "string"},
									"target_path":  map[string]any{"type": "string"},
									"target_scope": map[string]any{"type": "string", "enum": []string{"uploads", "artifacts"}},
								},
							},
						},
					},
				},
			},
		},
	}
	out := append(list, kbTools...)
	out = append(out, assistantSettingsAndAskToolsDef()...)
	out = append(out, toolboxAssistantToolsDef()...)
	isReg := ownerID != "" && !strings.HasPrefix(ownerID, "client_")
	out = append(out, lockProtectToolsDef(a.authSvc != nil && isReg)...)
	if a.socialMgr != nil && (ownerID == "" || isReg) {
		out = append(out, friendAssistantToolsDef()...)
	}
	if wb.Collab && a.collabMgr != nil && (ownerID == "" || isReg) {
		out = append(out, collabAssistantToolsDef()...)
	}
	if wb.Memory {
		out = append(out, memoryAssistantToolsDef()...)
	}
	if wb.Resume {
		out = append(out, resumeAssistantToolsDef()...)
	}
	if wb.Planner {
		out = append(out, plannerAssistantToolsDef()...)
	}
	if wb.Calculator {
		out = append(out, calculatorAssistantToolsDef()...)
	}
	if wb.Scheduler {
		out = append(out, schedulerAssistantToolsDef()...)
	}
	if wb.InfoVault && a.infoVaultSvc != nil {
		out = append(out, infovaultToolsDef()...)
	}
	out = append(out, updatePlanToolDef(), kbProposePatchToolDef())
	if a.runtimeCfg != nil {
		disabled := a.runtimeCfg.Assistant().DisabledTools
		if len(disabled) > 0 {
			disSet := make(map[string]bool, len(disabled))
			for _, dn := range disabled {
				disSet[strings.TrimSpace(dn)] = true
			}
			filtered := make([]map[string]any, 0, len(out))
			for _, t := range out {
				if fn, ok := t["function"].(map[string]any); ok {
					if nm, _ := fn["name"].(string); disSet[nm] {
						continue
					}
				}
				filtered = append(filtered, t)
			}
			out = filtered
		}
	}
	return out
}

func (a *Assistant) SetSchedulerBinder(fn func(ownerID, docID string, item tools.PlanItem) (string, error)) {
	a.schedBinder = fn
}

func (a *Assistant) SetSchedulerService(s *scheduler.Service) {
	a.schedulerSvc = s
}

func (a *Assistant) SetPyWorker(pw *tools.PyWorker) {
	a.pyWorker = pw
}

func (a *Assistant) executeAssistantTool(ctx context.Context, ownerID string, sess *Session, tcID, name, argsJSON string, emit func(StreamEvent), tracker *turnTracker) (string, *tools.Result, map[string]any, error) {
	wb, hasWB := WorkbenchToolsFromContext(ctx)
	if !hasWB {
		wb = a.resolveWorkbenchForRequest(ownerID, nil)
	}
	if name == "update_plan" {
		return executeUpdatePlanTool(argsJSON, emit)
	}
	if name == "quiz_engine" && !wb.Quiz {
		return "", nil, nil, fmt.Errorf("当前尚未在「工作台」安装「互动测验」工具，请用户先在工作台安装（或由助手调用 toolbox_install 安装 quiz）后再调用")
	}
	if name == "toolbox_list" || name == "toolbox_install" || name == "toolbox_uninstall" {
		outStr, res, _, _, err := a.executeToolboxTool(ctx, ownerID, name, argsJSON, emit)
		return outStr, res, nil, err
	}
	if strings.HasPrefix(name, "memory_") {
		if !wb.Memory {
			return "", nil, nil, fmt.Errorf("当前尚未在「工作台」安装「词汇记忆」工具，请用户先在工作台安装（或由助手调用 toolbox_install 安装 memory）后再调用")
		}
		outStr, res, err := a.executeMemoryTool(ctx, ownerID, name, argsJSON, emit)
		return outStr, res, nil, err
	}
	if strings.HasPrefix(name, "resume_") {
		if !wb.Resume {
			return "", nil, nil, fmt.Errorf("当前尚未在「工作台」安装「简历工具」，请用户先在工作台安装（或由助手调用 toolbox_install 安装 resume）后再调用")
		}
		return a.executeResumeTool(ctx, ownerID, sess, tcID, name, argsJSON, emit, tracker)
	}
	if strings.HasPrefix(name, "planner_") {
		outStr, res, err := a.executePlannerTool(ctx, ownerID, sess.ID, tcID, name, argsJSON, emit)
		return outStr, res, nil, err
	}
	if strings.HasPrefix(name, "calculator_") {
		outStr, res, err := a.executeCalculatorTool(ctx, ownerID, name, argsJSON, emit)
		return outStr, res, nil, err
	}
	if strings.HasPrefix(name, "scheduler_") {
		outStr, res, err := a.executeSchedulerTool(ctx, ownerID, name, argsJSON, emit)
		return outStr, res, nil, err
	}
	if isInfoVaultToolName(name) {
		if !wb.InfoVault {
			return "", nil, nil, fmt.Errorf("当前尚未在「工作台」安装「信息匣」，请用户先在工作台安装（或由助手调用 toolbox_install 安装 infovault）后再调用")
		}
		outStr, err := a.handleInfoVaultToolCall(ownerID, name, argsJSON)
		if err != nil {
			return "", nil, nil, err
		}
		return outStr, &tools.Result{OK: true, ToolID: name, Summary: "信息匣操作已完成"}, nil, nil
	}
	archPolicy, hasAP := auth.ArchivePolicyFromContext(ctx)
	if !hasAP {
		archPolicy = a.resolveArchivePolicyForRequest(ownerID, nil)
	}
	if name == "ask_user" {
		outStr, res, err := a.executeAskUserTool(ctx, tcID, argsJSON, emit)
		return outStr, res, nil, err
	}
	if name == "assistant_settings_get" || name == "assistant_settings_update" {
		outStr, res, err := a.executeAssistantSettingsTool(ctx, ownerID, name, argsJSON, emit)
		return outStr, res, nil, err
	}
	if name == "kb_protect" || name == "vault_protect" {
		outStr, res, err := a.executeProtectTool(ctx, ownerID, sess.ID, tcID, name, argsJSON, emit)
		return outStr, res, nil, err
	}
	if strings.HasPrefix(name, "friends_") || strings.HasPrefix(name, "collab_") {
		outStr, res, handled, err := a.executeSocialOrCollabTool(ctx, ownerID, name, argsJSON, wb)
		if handled {
			return outStr, res, nil, err
		}
	}
	if a.registry != nil && !a.registry.HasTool(name) && ownerID != "" {
		if err := a.registry.CheckAndConsumeUsage(ownerID, name); err != nil {
			return "", nil, nil, err
		}
	}
	switch name {
	case "kb_list_books":
		allBooks, err := a.kbMgr.ListBooksFor(ownerID)
		if err != nil {
			return "", nil, nil, err
		}
		allowArchBooks := archPolicy.AllowSearch || archPolicy.AllowReference || archPolicy.AllowReadEdit
		books := make([]kb.Book, 0, len(allBooks))
		for _, bk := range allBooks {
			if !bk.Archived || allowArchBooks {
				books = append(books, bk)
			}
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "books": books})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("列出 %d 本知识库书籍", len(books))}, nil, nil

	case "kb_propose_book_create", "kb_propose_book_update", "kb_propose_book_delete":
		var p struct {
			BookID      string   `json:"book_id"`
			Title       string   `json:"title"`
			Author      string   `json:"author"`
			Cover       string   `json:"cover"`
			Description string   `json:"description"`
			Tags        []string `json:"tags"`
			Reason      string   `json:"reason"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, nil, err
		}
		action := strings.TrimPrefix(name, "kb_propose_")
		if action != "book_create" && strings.TrimSpace(p.BookID) != "" {
			if bErr := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
				_, e := a.kbMgr.GetBookForWithPolicy(ownerID, p.BookID, archPolicy.AllowReadEdit)
				return e
			}); bErr != nil {
				return "", nil, nil, bErr
			}
		}
		payloadJSON, _ := json.Marshal(kb.BookProposalPayload{
			BookID:      p.BookID,
			Title:       p.Title,
			Author:      p.Author,
			Cover:       p.Cover,
			Description: p.Description,
			Tags:        p.Tags,
		})
		target := p.BookID
		if action == "book_create" {
			target = p.Title
		}
		var prop *kb.Proposal
		if err := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
			var cErr error
			prop, cErr = a.kbMgr.CreateProposalFor(ownerID, sess.ID, "", action, target, p.Title, p.Reason, string(payloadJSON))
			return cErr
		}); err != nil {
			return "", nil, nil, err
		}
		policy := a.currentSessionPolicy(ownerID, sess.ID, sess.PermissionPolicy)
		sess.PermissionPolicy = policy
		if policy == string(config.PolicySessionAuto) {
			approved, _, aErr := a.kbMgr.ApproveProposalWithPolicyFor(ownerID, prop.ID, nil, "会话权限策略自动允许", archPolicy.AllowReadEdit)
			if aErr == nil {
				prop = approved
				emit(StreamEvent{Type: "proposal", Data: prop})
				b, _ := json.Marshal(map[string]any{"ok": true, "status": "approved", "proposal_id": prop.ID})
				return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已自动执行：%s (%s)", action, prop.Title)}, map[string]any{"proposal": prop}, nil
			}
		}
		emit(StreamEvent{Type: "proposal", Data: prop})
		b, _ := json.Marshal(map[string]any{"ok": true, "status": "pending_user_approval", "proposal_id": prop.ID, "title": prop.Title, "message": "书籍操作已提交审批队列，等待用户允许后生效。"})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("等待用户许可：%s《%s》", action, prop.Title)}, map[string]any{"proposal": prop}, nil

	case "kb_list":
		allowListArch := archPolicy.AllowSearch || archPolicy.AllowReference || archPolicy.AllowReadEdit
		docs, err := a.kbMgr.SearchForFiltered(ownerID, "", 0, allowListArch)
		if err != nil {
			return "", nil, nil, err
		}
		seenID := map[string]bool{}
		for _, d := range docs {
			seenID[d.ID] = true
		}
		var localBooks []LocalCatalogItem
		for _, lc := range localCatalogFromContext(ctx) {
			if lc.Archived && !allowListArch {
				continue
			}
			if lc.Kind == "book" {
				localBooks = append(localBooks, lc)
				continue
			}
			if lc.Kind == "doc" && !seenID[lc.ID] {
				docs = append(docs, kb.DocSummary{
					ID:          lc.ID,
					BookID:      lc.BookID,
					Path:        lc.Path,
					Title:       lc.Title,
					Archived:    lc.Archived,
					HasPassword: lc.HasPassword,
					Locked:      lc.Locked,
				})
				seenID[lc.ID] = true
			}
		}
		outMap := map[string]any{"ok": true, "documents": docs}
		if books, bErr := a.kbMgr.ListBooksFor(ownerID); bErr == nil && len(books) > 0 {
			outMap["books"] = books
		}
		if len(localBooks) > 0 {
			outMap["local_books"] = localBooks
		}
		b, _ := json.Marshal(outMap)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("列出 %d 篇知识库文档", len(docs))}, nil, nil

	case "kb_search":
		var p struct {
			Query string `json:"query"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		docs, err := a.kbMgr.SearchForFiltered(ownerID, p.Query, 12, archPolicy.AllowSearch)
		if err != nil {
			return "", nil, nil, err
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "results": docs})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("检索 `%s` 命中 %d 篇文档", p.Query, len(docs))}, nil, nil

	case "kb_propose_archive":
		var p struct {
			TargetType string `json:"target_type"`
			Target     string `json:"target"`
			Archived   bool   `json:"archived"`
			Reason     string `json:"reason"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, nil, err
		}
		if !p.Archived {
			return "", nil, nil, fmt.Errorf("已归档的文档或书籍受隔离保护，需由用户在知识库页面手动解除归档")
		}
		action := "archive"
		if strings.EqualFold(strings.TrimSpace(p.TargetType), "book") {
			action = "book_archive"
		}
		payloadBytes, _ := json.Marshal(kb.ArchiveProposalPayload{
			TargetType: p.TargetType,
			TargetID:   p.Target,
			Archived:   p.Archived,
		})
		var prop *kb.Proposal
		if err := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
			var cErr error
			prop, cErr = a.kbMgr.CreateProposalFor(ownerID, sess.ID, "", action, p.Target, "", p.Reason, string(payloadBytes))
			return cErr
		}); err != nil {
			return "", nil, nil, err
		}
		policy := a.currentSessionPolicy(ownerID, sess.ID, sess.PermissionPolicy)
		sess.PermissionPolicy = policy
		if policy == string(config.PolicySessionAuto) {
			approved, _, aErr := a.kbMgr.ApproveProposalFor(ownerID, prop.ID, nil, "会话权限策略自动允许")
			if aErr == nil {
				prop = approved
				emit(StreamEvent{Type: "proposal", Data: prop})
				b, _ := json.Marshal(map[string]any{"ok": true, "status": "approved", "proposal_id": prop.ID})
				return string(b), &tools.Result{OK: true, ToolID: name, Summary: "已自动执行：" + prop.Title}, map[string]any{"proposal": prop}, nil
			}
		}
		emit(StreamEvent{Type: "proposal", Data: prop})
		b, _ := json.Marshal(map[string]any{"ok": true, "status": "pending_user_approval", "proposal_id": prop.ID, "title": prop.Title, "message": "归档变更已提交审批队列，等待用户允许后生效。"})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: "等待用户许可：" + prop.Title}, map[string]any{"proposal": prop}, nil

	case "kb_read":
		var p struct {
			Target    string `json:"target"`
			Offset    int    `json:"offset"`
			Limit     int    `json:"limit"`
			StartLine int    `json:"start_line"`
			EndLine   int    `json:"end_line"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		allowReadRef := archPolicy.AllowReference || archPolicy.AllowReadEdit
		var doc *kb.Document
		err := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
			var gErr error
			doc, gErr = a.kbMgr.GetDocForWithPolicy(ownerID, p.Target, allowReadRef)
			if gErr == nil && doc != nil {
				return nil
			}
			if _, isLock := locks.AsLockedError(gErr); isLock {
				return gErr
			}
			if gErr != kb.ErrArchived {
				if ld, ok := a.lookupCachedLocalDoc(ownerID, sess.ID, p.Target); ok && (!ld.Archived || allowReadRef) {
					if ld.Locked {
						return &localLockedError{le: &locks.LockedError{
							TargetType: locks.TargetDoc,
							TargetID:   ld.ID,
							Title:      ld.Title,
						}}
					}
					doc = &kb.Document{
						ID:              ld.ID,
						Path:            ld.Path,
						Title:           ld.Title,
						Content:         ld.Content,
						HasPassword:     ld.HasPassword,
						BookHasPassword: ld.BookHasPassword,
						WordCount:       utf8.RuneCountInString(ld.Content),
					}
					return nil
				}
				if lc, ok := findLocalCatalogItem(ctx, locks.TargetDoc, p.Target); ok && (!lc.Archived || allowReadRef) {
					return &localLockedError{le: &locks.LockedError{
						TargetType: locks.TargetDoc,
						TargetID:   lc.ID,
						Title:      lc.Title,
					}}
				}
			}
			return gErr
		})
		if err != nil {
			return "", nil, nil, err
		}
		sl := sliceMarkdownWithCursor(doc.Content, p.Offset, p.Limit, p.StartLine, p.EndLine)
		docCopy := *doc
		docCopy.Content = sl.Content
		out := map[string]any{
			"ok":                  true,
			"document":            docCopy,
			"total_chars":         sl.TotalChars,
			"total_lines":         sl.TotalLines,
			"returned_start":      sl.ReturnedStart,
			"returned_end":        sl.ReturnedEnd,
			"returned_chars":      sl.ReturnedChars,
			"returned_start_line": sl.ReturnedStartLine,
			"returned_end_line":   sl.ReturnedEndLine,
			"has_more":            sl.HasMore,
		}
		if sl.NextOffset != nil {
			out["next_offset"] = *sl.NextOffset
			out["read_hint"] = fmt.Sprintf("文档仍有后续内容（共 %d 字符），请调用 kb_read(target=%q, offset=%d) 继续读取。", sl.TotalChars, doc.ID, *sl.NextOffset)
		}
		if sl.NextStartLine != nil {
			out["next_start_line"] = *sl.NextStartLine
		}
		if len(sl.HeadingsOutline) > 0 {
			out["headings_outline"] = sl.HeadingsOutline
		}
		b, _ := json.Marshal(out)
		summary := fmt.Sprintf("已读取《%s》（%d-%d/%d 字）", doc.Title, sl.ReturnedStart, sl.ReturnedEnd, sl.TotalChars)
		if !sl.HasMore && p.Offset == 0 && p.StartLine == 0 {
			summary = fmt.Sprintf("已完整读取《%s》（%d 字）", doc.Title, sl.TotalChars)
		}
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: summary}, nil, nil

	case "share_read":
		if a.shareMgr == nil {
			return "", nil, nil, fmt.Errorf("共享区读取服务未就绪")
		}
		var p struct {
			ShareID      string `json:"share_id"`
			ChapterIndex *int   `json:"chapter_index"`
			Offset       int    `json:"offset"`
			Limit        int    `json:"limit"`
			StartLine    int    `json:"start_line"`
			EndLine      int    `json:"end_line"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		ctxItem, err := a.shareMgr.GetShareContextForAI(strings.TrimSpace(p.ShareID), ownerID)
		if err != nil {
			return "", nil, nil, err
		}
		out := map[string]any{
			"ok":          true,
			"id":          ctxItem.ID,
			"kind":        ctxItem.Kind,
			"title":       ctxItem.Title,
			"author_name": ctxItem.AuthorName,
			"description": ctxItem.Description,
		}
		switch ctxItem.Kind {
		case "doc":
			sl := sliceMarkdownWithCursor(ctxItem.Content, p.Offset, p.Limit, p.StartLine, p.EndLine)
			out["content"] = sl.Content
			out["total_chars"] = sl.TotalChars
			out["total_lines"] = sl.TotalLines
			out["returned_start"] = sl.ReturnedStart
			out["returned_end"] = sl.ReturnedEnd
			out["returned_chars"] = sl.ReturnedChars
			out["returned_start_line"] = sl.ReturnedStartLine
			out["returned_end_line"] = sl.ReturnedEndLine
			out["has_more"] = sl.HasMore
			if sl.NextOffset != nil {
				out["next_offset"] = *sl.NextOffset
				out["read_hint"] = fmt.Sprintf("共享文档仍有后续内容（共 %d 字符），请调用 share_read(share_id=%q, offset=%d) 续读。", sl.TotalChars, ctxItem.ID, *sl.NextOffset)
			}
			if sl.NextStartLine != nil {
				out["next_start_line"] = *sl.NextStartLine
			}
			if len(sl.HeadingsOutline) > 0 {
				out["headings_outline"] = sl.HeadingsOutline
			}
		case "book":
			toc := make([]map[string]any, 0, len(ctxItem.Chapters))
			for idx, ch := range ctxItem.Chapters {
				toc = append(toc, map[string]any{
					"index":      idx,
					"title":      ch.Title,
					"group_name": ch.GroupName,
					"char_count": utf8.RuneCountInString(ch.Content),
				})
			}
			out["chapters_toc"] = toc
			chIdx := 0
			if p.ChapterIndex != nil && *p.ChapterIndex >= 0 && *p.ChapterIndex < len(ctxItem.Chapters) {
				chIdx = *p.ChapterIndex
			}
			if len(ctxItem.Chapters) > 0 {
				ch := ctxItem.Chapters[chIdx]
				sl := sliceMarkdownWithCursor(ch.Content, p.Offset, p.Limit, p.StartLine, p.EndLine)
				chCopy := ch
				chCopy.Content = sl.Content
				out["chapter_index"] = chIdx
				out["chapter"] = chCopy
				out["total_chars"] = sl.TotalChars
				out["total_lines"] = sl.TotalLines
				out["returned_start"] = sl.ReturnedStart
				out["returned_end"] = sl.ReturnedEnd
				out["returned_chars"] = sl.ReturnedChars
				out["returned_start_line"] = sl.ReturnedStartLine
				out["returned_end_line"] = sl.ReturnedEndLine
				out["has_more"] = sl.HasMore
				if sl.NextOffset != nil {
					out["next_offset"] = *sl.NextOffset
					out["read_hint"] = fmt.Sprintf("该章节仍有后续内容（共 %d 字符），请调用 share_read(share_id=%q, chapter_index=%d, offset=%d) 续读。", sl.TotalChars, ctxItem.ID, chIdx, *sl.NextOffset)
				}
				if sl.NextStartLine != nil {
					out["next_start_line"] = *sl.NextStartLine
				}
				if len(sl.HeadingsOutline) > 0 {
					out["headings_outline"] = sl.HeadingsOutline
				}
			}
		case "image":
			out["file_path"] = ctxItem.ImagePath
		}
		b, _ := json.Marshal(out)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已读取共享区《%s》", ctxItem.Title)}, nil, nil

	case "kb_propose_move":
		type rawMoveItem struct {
			Target    string  `json:"target"`
			DocID     string  `json:"doc_id"`
			BookID    *string `json:"book_id"`
			GroupName *string `json:"group_name"`
			NewPath   string  `json:"new_path"`
			Title     string  `json:"title"`
		}
		var p struct {
			Target    string        `json:"target"`
			DocID     string        `json:"doc_id"`
			BookID    *string       `json:"book_id"`
			GroupName *string       `json:"group_name"`
			NewPath   string        `json:"new_path"`
			Title     string        `json:"title"`
			Items     []rawMoveItem `json:"items"`
			Reason    string        `json:"reason"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, nil, err
		}
		if len(p.Items) == 0 {
			tgt := strings.TrimSpace(p.Target)
			if tgt == "" {
				tgt = strings.TrimSpace(p.DocID)
			}
			if tgt == "" {
				return "", nil, nil, fmt.Errorf("请指定要移动的文档 target 或 items")
			}
			p.Items = []rawMoveItem{{
				Target:    tgt,
				BookID:    p.BookID,
				GroupName: p.GroupName,
				NewPath:   p.NewPath,
				Title:     p.Title,
			}}
		}
		payload := kb.MoveProposalPayload{Items: make([]kb.MoveDocProposalItem, 0, len(p.Items))}
		for _, raw := range p.Items {
			tgt := strings.TrimSpace(raw.Target)
			if tgt == "" {
				tgt = strings.TrimSpace(raw.DocID)
			}
			if tgt == "" {
				continue
			}
			var prev *kb.Document
			if gErr := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
				var e error
				prev, e = a.kbMgr.GetDocForWithPolicy(ownerID, tgt, archPolicy.AllowReadEdit)
				return e
			}); gErr != nil {
				return "", nil, nil, gErr
			}
			if tracker != nil {
				if _, exists := tracker.restorableDocs[prev.ID]; !exists {
					tracker.restorableDocs[prev.ID] = *prev
				}
			}
			bkVal := "__KEEP__"
			if raw.BookID != nil {
				bkVal = *raw.BookID
			} else if p.BookID != nil {
				bkVal = *p.BookID
			}
			grpVal := "__KEEP__"
			if raw.GroupName != nil {
				grpVal = *raw.GroupName
			} else if p.GroupName != nil {
				grpVal = *p.GroupName
			}
			payload.Items = append(payload.Items, kb.MoveDocProposalItem{
				DocID:     prev.ID,
				BookID:    bkVal,
				GroupName: grpVal,
				NewPath:   strings.TrimSpace(raw.NewPath),
				Title:     strings.TrimSpace(raw.Title),
			})
		}
		if len(payload.Items) == 0 {
			return "", nil, nil, fmt.Errorf("未找到可移动的有效文档")
		}
		action := "move"
		if len(payload.Items) > 1 {
			action = "batch_move"
		}
		payloadBytes, _ := json.Marshal(payload)
		var prop *kb.Proposal
		if err := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
			var cErr error
			prop, cErr = a.kbMgr.CreateProposalFor(ownerID, sess.ID, "", action, payload.Items[0].DocID, "", p.Reason, string(payloadBytes))
			return cErr
		}); err != nil {
			return "", nil, nil, err
		}
		policy := a.currentSessionPolicy(ownerID, sess.ID, sess.PermissionPolicy)
		sess.PermissionPolicy = policy
		if policy == string(config.PolicySessionAuto) {
			approved, doc, aErr := a.kbMgr.ApproveProposalFor(ownerID, prop.ID, nil, "会话权限策略自动允许")
			if aErr == nil {
				prop = approved
				emit(StreamEvent{Type: "proposal", Data: prop})
				b, _ := json.Marshal(map[string]any{"ok": true, "status": "approved", "proposal_id": prop.ID, "moved_count": len(payload.Items), "doc": doc})
				return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已移动/重命名 %d 篇知识库文档", len(payload.Items))}, map[string]any{"proposal": prop}, nil
			}
		}
		if tracker != nil {
			tracker.createdProposalIDs = append(tracker.createdProposalIDs, prop.ID)
		}
		emit(StreamEvent{Type: "proposal", Data: prop})
		b, _ := json.Marshal(map[string]any{
			"ok":          true,
			"status":      "pending_user_approval",
			"proposal_id": prop.ID,
			"path":        prop.Path,
			"moved_count": len(payload.Items),
			"message":     "移动/重命名提案已提交审批队列，等待用户允许后生效。",
		})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("等待用户许可：移动《%s》", prop.Title)}, map[string]any{"proposal": prop}, nil

	case "workspace_read_file":
		var p struct {
			FilePath  string `json:"file_path"`
			Offset    int    `json:"offset"`
			Limit     int    `json:"limit"`
			StartLine int    `json:"start_line"`
			EndLine   int    `json:"end_line"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		if a.cfg == nil {
			return "", nil, nil, fmt.Errorf("工作区配置不可用")
		}
		resolved := tools.ResolveTenantFilePath(a.cfg, a.store, ownerID, sess.ID, p.FilePath)
		if resolved == "" {
			return "", nil, nil, fmt.Errorf("未找到工作区文件: %s", p.FilePath)
		}
		_, uploadsDir, artifactsDir := a.cfg.UserDirs(ownerID)
		upClean := filepath.Clean(uploadsDir) + string(filepath.Separator)
		artClean := filepath.Clean(artifactsDir) + string(filepath.Separator)
		lowResolved := strings.ToLower(filepath.Clean(resolved))
		if !strings.HasPrefix(lowResolved, strings.ToLower(upClean)) && !strings.HasPrefix(lowResolved, strings.ToLower(artClean)) {
			return "", nil, nil, fmt.Errorf("仅支持读取当前用户 uploads 或 artifacts 工作区文件")
		}
		if err := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
			if a.authSvc != nil && a.authSvc.LockManager() != nil {
				return a.authSvc.LockManager().CheckUserFSPathUnlocked(uploadsDir, artifactsDir, ownerID, resolved)
			}
			return nil
		}); err != nil {
			return "", nil, nil, err
		}
		ext := strings.ToLower(filepath.Ext(resolved))
		if ext == ".ppt" || ext == ".pptx" || ext == ".xls" || ext == ".xlsx" || ext == ".pdf" || ext == ".doc" || ext == ".docx" || ext == ".png" || ext == ".jpg" || ext == ".jpeg" || ext == ".webp" || ext == ".bmp" || ext == ".gif" {
			return "", nil, nil, fmt.Errorf("文件 %s 为富媒体/二进制格式，请先调用 doc_convert(file_path=%q) 转为 Markdown 后再阅读产物", filepath.Base(resolved), resolved)
		}
		rawBytes, rErr := os.ReadFile(resolved)
		if rErr != nil {
			return "", nil, nil, rErr
		}
		sl := sliceMarkdownWithCursor(string(rawBytes), p.Offset, p.Limit, p.StartLine, p.EndLine)
		out := map[string]any{
			"ok":                  true,
			"file_path":           resolved,
			"filename":            filepath.Base(resolved),
			"content":             sl.Content,
			"total_chars":         sl.TotalChars,
			"total_lines":         sl.TotalLines,
			"returned_start":      sl.ReturnedStart,
			"returned_end":        sl.ReturnedEnd,
			"returned_chars":      sl.ReturnedChars,
			"returned_start_line": sl.ReturnedStartLine,
			"returned_end_line":   sl.ReturnedEndLine,
			"has_more":            sl.HasMore,
		}
		if sl.NextOffset != nil {
			out["next_offset"] = *sl.NextOffset
			out["read_hint"] = fmt.Sprintf("文件仍有后续内容（共 %d 字符），请调用 workspace_read_file(file_path=%q, offset=%d) 继续读取。", sl.TotalChars, resolved, *sl.NextOffset)
		}
		if sl.NextStartLine != nil {
			out["next_start_line"] = *sl.NextStartLine
		}
		if len(sl.HeadingsOutline) > 0 {
			out["headings_outline"] = sl.HeadingsOutline
		}
		b, _ := json.Marshal(out)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已读取 %s（%d-%d/%d 字）", filepath.Base(resolved), sl.ReturnedStart, sl.ReturnedEnd, sl.TotalChars)}, nil, nil

	case "workspace_list_files":
		var p struct {
			Scope string `json:"scope"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		files := a.listWorkspaceFilesForOwner(ownerID, p.Scope)
		b, _ := json.Marshal(map[string]any{"ok": true, "files": files, "count": len(files)})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("工作区共有 %d 个文件", len(files))}, nil, nil

	case "workspace_move_file":
		type moveWorkItem struct {
			Source      string `json:"source"`
			TargetPath  string `json:"target_path"`
			TargetScope string `json:"target_scope"`
		}
		var p struct {
			Source      string         `json:"source"`
			TargetPath  string         `json:"target_path"`
			TargetScope string         `json:"target_scope"`
			Items       []moveWorkItem `json:"items"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, nil, err
		}
		if len(p.Items) == 0 && strings.TrimSpace(p.Source) != "" {
			p.Items = []moveWorkItem{{Source: p.Source, TargetPath: p.TargetPath, TargetScope: p.TargetScope}}
		}
		if len(p.Items) == 0 {
			return "", nil, nil, fmt.Errorf("请指定 source 和 target_path，或提供 items 批量列表")
		}
		results := make([]map[string]any, 0, len(p.Items))
		for _, it := range p.Items {
			var info map[string]any
			if mErr := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
				var e error
				info, e = a.moveWorkspaceFile(ownerID, sess.ID, it.Source, it.TargetPath, it.TargetScope)
				return e
			}); mErr != nil {
				return "", nil, nil, mErr
			}
			results = append(results, info)
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "moved": results, "count": len(results)})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已移动/重命名 %d 个工作区文件", len(results))}, nil, nil

	case "kb_propose_create", "kb_propose_update", "kb_propose_delete":
		var p struct {
			BookID    string `json:"book_id"`
			GroupName string `json:"group_name"`
			Path      string `json:"path"`
			Target    string `json:"target"`
			Title     string `json:"title"`
			Content   string `json:"content"`
			Reason    string `json:"reason"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, nil, err
		}
		action := strings.TrimPrefix(name, "kb_propose_")
		if (action == "create" || action == "update") && p.Content != "" {
			if rErr := tools.ValidateResumeKBDocumentForPath(p.Path, p.Content); rErr != nil {
				return "", nil, nil, rErr
			}
		}
		target := p.Target
		if action == "create" {
			if p.BookID != "" || p.GroupName != "" {
				metaBytes, _ := json.Marshal(map[string]string{
					"book_id":    p.BookID,
					"group_name": p.GroupName,
					"path":       p.Path,
				})
				target = string(metaBytes)
			} else {
				target = p.Path
			}
		} else if p.Target != "" {
			var prev *kb.Document
			if gErr := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
				var e error
				prev, e = a.kbMgr.GetDocForWithPolicy(ownerID, p.Target, archPolicy.AllowReadEdit)
				return e
			}); gErr != nil {
				return "", nil, nil, gErr
			}
			if tracker != nil && prev != nil {
				if _, exists := tracker.restorableDocs[prev.ID]; !exists {
					tracker.restorableDocs[prev.ID] = *prev
				}
			}
		}
		var prop *kb.Proposal
		if err := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
			var cErr error
			prop, cErr = a.kbMgr.CreateProposalFor(ownerID, sess.ID, "", action, target, p.Title, p.Reason, p.Content)
			return cErr
		}); err != nil {
			return "", nil, nil, err
		}

		policy := a.currentSessionPolicy(ownerID, sess.ID, sess.PermissionPolicy)
		sess.PermissionPolicy = policy
		if (policy == string(config.PolicySessionAuto)) || (policy == string(config.PolicyAskModify) && action == "create") {
			approved, doc, aErr := a.kbMgr.ApproveProposalWithPolicyFor(ownerID, prop.ID, nil, "会话权限策略自动允许", archPolicy.AllowReadEdit)
			if aErr == nil {
				prop = approved
				if tracker != nil && action == "create" && doc != nil {
					tracker.createdDocIDs = append(tracker.createdDocIDs, doc.ID)
				}
				emit(StreamEvent{Type: "proposal", Data: prop})
				b, _ := json.Marshal(map[string]any{"ok": true, "status": "approved", "proposal_id": prop.ID, "doc": doc})
				return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已按策略自动执行：%s (%s)", action, prop.Path)}, map[string]any{"proposal": prop}, nil
			}
		}

		if tracker != nil {
			tracker.createdProposalIDs = append(tracker.createdProposalIDs, prop.ID)
		}
		emit(StreamEvent{Type: "proposal", Data: prop})
		b, _ := json.Marshal(map[string]any{
			"ok":          true,
			"status":      "pending_user_approval",
			"proposal_id": prop.ID,
			"path":        prop.Path,
			"message":     "操作已提交至审批队列，等待用户点击允许后生效。",
		})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("等待用户许可：%s《%s》", action, prop.Path)}, map[string]any{"proposal": prop}, nil

	case "kb_propose_patch":
		var p struct {
			Target string          `json:"target"`
			Edits  []textPatchEdit `json:"edits"`
			Reason string          `json:"reason"`
		}
		if err := json.Unmarshal([]byte(repairToolJSON(argsJSON)), &p); err != nil {
			return "", nil, nil, fmt.Errorf("kb_propose_patch 参数解析失败: %w", err)
		}
		if strings.TrimSpace(p.Target) == "" {
			return "", nil, nil, fmt.Errorf("target 不能为空")
		}
		prev, err := a.kbMgr.GetDocForWithPolicy(ownerID, p.Target, archPolicy.AllowReadEdit)
		if err != nil {
			return "", nil, nil, fmt.Errorf("读取目标文档失败: %w", err)
		}
		patched, applied, pErr := applyExactPatches(prev.Content, p.Edits)
		if pErr != nil {
			return "", nil, nil, pErr
		}
		if tracker != nil {
			if _, exists := tracker.restorableDocs[prev.ID]; !exists {
				tracker.restorableDocs[prev.ID] = *prev
			}
		}
		patchReason := strings.TrimSpace(p.Reason)
		if patchReason == "" {
			patchReason = fmt.Sprintf("局部精准修订（%d 处）", applied)
		}
		var prop *kb.Proposal
		if err := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
			var cErr error
			prop, cErr = a.kbMgr.CreateProposalFor(ownerID, sess.ID, "", "update", prev.ID, prev.Title, patchReason, patched)
			return cErr
		}); err != nil {
			return "", nil, nil, err
		}
		policy := a.currentSessionPolicy(ownerID, sess.ID, sess.PermissionPolicy)
		sess.PermissionPolicy = policy
		if policy == string(config.PolicySessionAuto) {
			approved, doc, aErr := a.kbMgr.ApproveProposalWithPolicyFor(ownerID, prop.ID, nil, "会话权限策略自动允许", archPolicy.AllowReadEdit)
			if aErr == nil {
				prop = approved
				emit(StreamEvent{Type: "proposal", Data: prop})
				b, _ := json.Marshal(map[string]any{"ok": true, "status": "approved", "proposal_id": prop.ID, "applied_patches": applied, "doc": doc})
				return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已精准修订《%s》（%d 处）", prev.Title, applied)}, map[string]any{"proposal": prop}, nil
			}
		}
		if tracker != nil {
			tracker.createdProposalIDs = append(tracker.createdProposalIDs, prop.ID)
		}
		emit(StreamEvent{Type: "proposal", Data: prop})
		b, _ := json.Marshal(map[string]any{
			"ok":              true,
			"status":          "pending_user_approval",
			"proposal_id":     prop.ID,
			"path":            prop.Path,
			"applied_patches": applied,
			"message":         "局部补丁已提交至审批队列，等待用户允许后生效。",
		})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("等待用户许可：局部修订《%s》（%d 处）", prop.Path, applied)}, map[string]any{"proposal": prop}, nil

	default:
		execArgs := json.RawMessage(argsJSON)
		if name == "doc_convert" || name == "image_to_diagram" {
			var argObj map[string]any
			if json.Unmarshal(execArgs, &argObj) == nil && argObj != nil {
				if fp, _ := argObj["file_path"].(string); strings.TrimSpace(fp) != "" {
					if resolved := tools.ResolveTenantFilePath(a.cfg, a.store, ownerID, sess.ID, fp); resolved != "" {
						argObj["file_path"] = resolved
						if patched, pErr := json.Marshal(argObj); pErr == nil {
							execArgs = patched
						}
					}
				}
			}
		}
		var res *tools.Result
		err := a.withLockRetry(ctx, ownerID, sess.ID, tcID, emit, func() error {
			var e error
			res, e = a.registry.ExecuteWithProgress(ctx, "assistant", sess.ID, name, execArgs, func(u tools.ProgressUpdate) {
				emit(StreamEvent{
					Type: "tool_progress",
					Data: map[string]any{
						"id":        tcID,
						"name":      name,
						"progress":  u.Percent,
						"processed": u.Processed,
						"total":     u.Total,
						"stage":     u.Stage,
					},
				})
			})
			return e
		})
		if err != nil {
			return "", res, nil, err
		}
		a.recordToolArtifactsToSession(ownerID, sess.ID, name, res)
		if a.eventHook != nil && res != nil && res.OK {
			switch name {
			case "doc_convert":
				a.eventHook(ownerID, "doc_convert_done", map[string]any{"tool": name, "summary": res.Summary, "session_id": sess.ID, "tc_id": tcID})
			case "diagram_render":
				a.eventHook(ownerID, "diagram_render_done", map[string]any{"tool": name, "summary": res.Summary, "session_id": sess.ID, "tc_id": tcID})
			}
		}
		if name == "doc_convert" && res != nil && res.OK && res.Data != nil {
			mdStr, _ := res.Data["markdown"].(string)
			if mdStr == "" {
				mdStr = res.MarkdownSnippet
			}
			sl := sliceMarkdownWithCursor(mdStr, 0, docConvertLLMChars, 0, 0)
			llmPayload := map[string]any{
				"ok":          true,
				"summary":     res.Summary,
				"engine_used": res.Data["engine_used"],
				"source_path": res.Data["source_path"],
				"pages":       res.Data["pages"],
				"markdown":    sl.Content,
				"total_chars": sl.TotalChars,
				"total_lines": sl.TotalLines,
				"has_more":    sl.HasMore,
			}
			if mp, _ := res.Data["markdown_path"].(string); mp != "" {
				llmPayload["markdown_path"] = mp
			}
			if mu, _ := res.Data["markdown_url"].(string); mu != "" {
				llmPayload["markdown_url"] = mu
			}
			if ip, ok := res.Data["intermediate_paths"]; ok {
				llmPayload["intermediate_paths"] = ip
			}
			if sl.HasMore && sl.NextOffset != nil {
				llmPayload["next_offset"] = *sl.NextOffset
				if mp, _ := res.Data["markdown_path"].(string); mp != "" {
					llmPayload["read_hint"] = fmt.Sprintf("转换结果全文共 %d 字符，已保存至 %s；以上为前 %d 字符，请调用 workspace_read_file(file_path=%q, offset=%d) 分段读取其余全部内容。", sl.TotalChars, mp, sl.ReturnedChars, mp, *sl.NextOffset)
				}
				if len(sl.HeadingsOutline) > 0 {
					llmPayload["headings_outline"] = sl.HeadingsOutline
				}
			}
			b, _ := json.Marshal(llmPayload)
			return string(b), res, nil, nil
		}
		b, _ := json.Marshal(res)
		return string(b), res, nil, nil
	}
}

func (a *Assistant) streamOneTurn(
	ctx context.Context,
	snap *config.Config,
	messages []map[string]any,
	toolsDef []map[string]any,
	emit func(StreamEvent),
) (string, string, []ToolCallRecord, string, streamUsage, error) {
	endpoint := strings.TrimRight(snap.LLMBaseURL, "/") + "/chat/completions"
	cacheKey := promptCacheKeyFromContext(ctx)
	lowerBase := strings.ToLower(snap.LLMBaseURL)
	useCacheControl := strings.Contains(lowerBase, "openrouter.ai") || strings.Contains(lowerBase, "anthropic.com")
	buildCachedMessages := func(enableCC bool) []map[string]any {
		if !enableCC || len(messages) == 0 {
			return messages
		}
		cloned := make([]map[string]any, len(messages))
		copy(cloned, messages)
		if role, _ := cloned[0]["role"].(string); role == "system" {
			if txt, ok := cloned[0]["content"].(string); ok && len(txt) > 512 {
				sysClone := make(map[string]any, len(cloned[0]))
				for k, v := range cloned[0] {
					sysClone[k] = v
				}
				sysClone["content"] = []map[string]any{
					{
						"type":          "text",
						"text":          txt,
						"cache_control": map[string]string{"type": "ephemeral"},
					},
				}
				cloned[0] = sysClone
			}
		}
		return cloned
	}
	doRequest := func(includeUsage, includeThinking, includeCacheHints bool) (*http.Response, func(), error) {
		tempVal := snap.Temperature
		if a.runtimeCfg != nil {
			if dt := a.runtimeCfg.Assistant().DefaultTemperature; dt != nil && *dt >= 0 && *dt <= 2 {
				tempVal = *dt
			}
		}
		reqBody := map[string]any{
			"model":       snap.LLMModel,
			"messages":    buildCachedMessages(includeCacheHints && useCacheControl),
			"temperature": tempVal,
			"stream":      true,
		}
		if includeUsage {
			reqBody["stream_options"] = map[string]any{"include_usage": true}
		}
		if includeCacheHints && cacheKey != "" && !useCacheControl {
			reqBody["prompt_cache_key"] = cacheKey
		}
		if includeThinking {
			tools.ApplyThinkingToPayload(reqBody, snap.LLMBaseURL, snap.LLMModel, snap.ThinkingLevel)
		}
		if len(toolsDef) > 0 {
			if includeCacheHints && useCacheControl {
				tClone := make([]map[string]any, len(toolsDef))
				copy(tClone, toolsDef)
				last := make(map[string]any, len(tClone[len(tClone)-1]))
				for k, v := range tClone[len(tClone)-1] {
					last[k] = v
				}
				last["cache_control"] = map[string]string{"type": "ephemeral"}
				tClone[len(tClone)-1] = last
				reqBody["tools"] = tClone
			} else {
				reqBody["tools"] = toolsDef
			}
		}
		rawReq, _ := json.Marshal(reqBody)
		return tools.DoLLMStreamWithRetry(ctx, a.client, snap.LLMBaseURL, snap.LLMAPIKey, func(c context.Context) (*http.Request, error) {
			r, rErr := http.NewRequestWithContext(c, http.MethodPost, endpoint, bytes.NewReader(rawReq))
			if rErr != nil {
				return nil, rErr
			}
			r.Header.Set("Content-Type", "application/json")
			r.Header.Set("Accept", "text/event-stream")
			if snap.LLMAPIKey != "" {
				r.Header.Set("Authorization", "Bearer "+snap.LLMAPIKey)
			}
			return r, nil
		})
	}

	wantThinking := tools.NormalizeThinkingLevel(snap.ThinkingLevel) != "" && tools.NormalizeThinkingLevel(snap.ThinkingLevel) != "auto"
	wantCacheHints := cacheKey != "" || useCacheControl
	resp, releaseSlot, err := doRequest(true, true, wantCacheHints)
	if err != nil && strings.Contains(err.Error(), "LLM API HTTP 400") && wantCacheHints {
		resp, releaseSlot, err = doRequest(true, true, false)
	}
	if err != nil && strings.Contains(err.Error(), "LLM API HTTP 400") && wantThinking {
		resp, releaseSlot, err = doRequest(true, false, false)
	}
	if err != nil && strings.Contains(err.Error(), "LLM API HTTP 400") {
		resp, releaseSlot, err = doRequest(false, false, false)
	}
	if err != nil {
		return "", "", nil, "", streamUsage{}, err
	}
	defer func() {
		_ = resp.Body.Close()
		releaseSlot()
	}()

	var textOut strings.Builder
	var reasonOut strings.Builder
	type tcAccum struct {
		ID   string
		Name string
		Args strings.Builder
	}
	tcMap := map[int]*tcAccum{}
	var tcOrder []int
	sawDone := false
	finishReason := ""
	var usage streamUsage
	var firstTokAt time.Time

	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 0, 64*1024), 16*1024*1024)
	for scanner.Scan() {
		line := strings.TrimSpace(strings.TrimRight(scanner.Text(), "\r"))
		if line == "" || !strings.HasPrefix(line, "data:") {
			continue
		}
		payload := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		if payload == "[DONE]" {
			sawDone = true
			break
		}

		var chunk struct {
			Error *struct {
				Message string `json:"message"`
			} `json:"error"`
			Usage *struct {
				PromptTokens         int64   `json:"prompt_tokens"`
				CompletionTokens     int64   `json:"completion_tokens"`
				TotalTokens          int64   `json:"total_tokens"`
				Cost                 float64 `json:"cost"`
				TotalCost            float64 `json:"total_cost"`
				PromptCacheHitTokens *int64  `json:"prompt_cache_hit_tokens"`
				PromptCacheMissTok   *int64  `json:"prompt_cache_miss_tokens"`
				CachedTokens         *int64  `json:"cached_tokens"`
				CacheReadInputTok    *int64  `json:"cache_read_input_tokens"`
				PromptTokensDetails  *struct {
					CachedTokens *int64 `json:"cached_tokens"`
				} `json:"prompt_tokens_details"`
				InputTokensDetails *struct {
					CachedTokens *int64 `json:"cached_tokens"`
				} `json:"input_tokens_details"`
			} `json:"usage"`
			Choices []struct {
				FinishReason string `json:"finish_reason"`
				Delta        struct {
					Content          string `json:"content"`
					ReasoningContent string `json:"reasoning_content"`
					Reasoning        string `json:"reasoning"`
					ToolCalls        []struct {
						Index    int    `json:"index"`
						ID       string `json:"id"`
						Function struct {
							Name      string `json:"name"`
							Arguments string `json:"arguments"`
						} `json:"function"`
					} `json:"tool_calls"`
				} `json:"delta"`
			} `json:"choices"`
		}
		if err := json.Unmarshal([]byte(payload), &chunk); err != nil {
			continue
		}
		if chunk.Error != nil && chunk.Error.Message != "" {
			return textOut.String(), reasonOut.String(), nil, finishReason, usage, fmt.Errorf("LLM 流错误: %s", chunk.Error.Message)
		}
		if chunk.Usage != nil {
			if chunk.Usage.PromptTokens > 0 {
				usage.PromptTokens = chunk.Usage.PromptTokens
			}
			if chunk.Usage.PromptCacheHitTokens != nil {
				usage.CacheReported = true
				usage.CachedPromptTokens = *chunk.Usage.PromptCacheHitTokens
			} else if chunk.Usage.PromptTokensDetails != nil && chunk.Usage.PromptTokensDetails.CachedTokens != nil {
				usage.CacheReported = true
				usage.CachedPromptTokens = *chunk.Usage.PromptTokensDetails.CachedTokens
			} else if chunk.Usage.InputTokensDetails != nil && chunk.Usage.InputTokensDetails.CachedTokens != nil {
				usage.CacheReported = true
				usage.CachedPromptTokens = *chunk.Usage.InputTokensDetails.CachedTokens
			} else if chunk.Usage.CachedTokens != nil {
				usage.CacheReported = true
				usage.CachedPromptTokens = *chunk.Usage.CachedTokens
			} else if chunk.Usage.CacheReadInputTok != nil {
				usage.CacheReported = true
				usage.CachedPromptTokens = *chunk.Usage.CacheReadInputTok
			} else if chunk.Usage.PromptCacheMissTok != nil {
				usage.CacheReported = true
			}
			if chunk.Usage.CompletionTokens > 0 {
				usage.CompletionTokens = chunk.Usage.CompletionTokens
			}
			if chunk.Usage.Cost > 0 {
				usage.Cost = chunk.Usage.Cost
			} else if chunk.Usage.TotalCost > 0 {
				usage.Cost = chunk.Usage.TotalCost
			}
		}
		if len(chunk.Choices) == 0 {
			continue
		}
		if fr := strings.TrimSpace(chunk.Choices[0].FinishReason); fr != "" {
			finishReason = fr
		}
		d := chunk.Choices[0].Delta
		rChunk := d.ReasoningContent
		if rChunk == "" {
			rChunk = d.Reasoning
		}
		if (rChunk != "" || d.Content != "" || len(d.ToolCalls) > 0) && firstTokAt.IsZero() {
			firstTokAt = time.Now()
		}
		if rChunk != "" {
			reasonOut.WriteString(rChunk)
			emit(StreamEvent{Type: "reasoning", Data: rChunk})
		}
		if d.Content != "" {
			textOut.WriteString(d.Content)
			emit(StreamEvent{Type: "delta", Data: d.Content})
		}
		for _, tc := range d.ToolCalls {
			acc, ok := tcMap[tc.Index]
			if !ok {
				acc = &tcAccum{}
				tcMap[tc.Index] = acc
				tcOrder = append(tcOrder, tc.Index)
			}
			if tc.ID != "" {
				acc.ID = tc.ID
			}
			if tc.Function.Name != "" {
				acc.Name += tc.Function.Name
			}
			if tc.Function.Arguments != "" {
				acc.Args.WriteString(tc.Function.Arguments)
			}
		}
	}
	if !firstTokAt.IsZero() {
		usage.GenDurationMs = time.Since(firstTokAt).Milliseconds()
		if usage.GenDurationMs < 1 {
			usage.GenDurationMs = 1
		}
	}
	if err := scanner.Err(); err != nil {
		return textOut.String(), reasonOut.String(), nil, finishReason, usage, err
	}

	calls := make([]ToolCallRecord, 0, len(tcOrder))
	for _, idx := range tcOrder {
		acc := tcMap[idx]
		id := acc.ID
		if id == "" {
			id = "call_" + uuid.NewString()[:8]
		}
		calls = append(calls, ToolCallRecord{
			ID:   id,
			Name: acc.Name,
			Args: acc.Args.String(),
		})
	}
	if !sawDone && finishReason == "" && ctx.Err() == nil {
		if textOut.Len() == 0 && reasonOut.Len() == 0 && len(calls) == 0 {
			return "", "", nil, "", usage, fmt.Errorf("上游模型连接提前结束且未返回内容")
		}
		if len(calls) == 0 {
			finishReason = "eof_truncated"
		}
	}
	return textOut.String(), reasonOut.String(), calls, finishReason, usage, nil
}

func sanitizeWorkspaceRelPath(rel string) (string, error) {
	cleaned := filepath.ToSlash(filepath.Clean(strings.TrimLeft(strings.ReplaceAll(strings.TrimSpace(rel), "\\", "/"), "/")))
	if cleaned == "" || cleaned == "." || cleaned == ".." || strings.HasPrefix(cleaned, "../") || strings.Contains(cleaned, "/../") {
		return "", fmt.Errorf("非法工作区相对路径")
	}
	return cleaned, nil
}

func (a *Assistant) listWorkspaceFilesForOwner(ownerID, scopeFilter string) []map[string]any {
	if a.cfg == nil {
		return nil
	}
	_, uploadsDir, artifactsDir := a.cfg.UserDirs(ownerID)
	scopeFilter = strings.ToLower(strings.TrimSpace(scopeFilter))
	var vaultLocks map[string]bool
	var cooldowns map[string]int64
	if a.authSvc != nil && a.authSvc.LockManager() != nil {
		vaultLocks = a.authSvc.LockManager().ListVaultLocks(ownerID)
		cooldowns = a.authSvc.LockManager().ListUnlockCooldowns(ownerID)
	}
	var out []map[string]any
	scan := func(scope, root string) {
		if scopeFilter != "" && scopeFilter != "all" && scopeFilter != scope {
			return
		}
		rootClean := filepath.Clean(root)
		_ = filepath.WalkDir(rootClean, func(p string, d os.DirEntry, err error) error {
			if err != nil || d.IsDir() {
				return nil
			}
			rel, rErr := filepath.Rel(rootClean, p)
			if rErr != nil {
				return nil
			}
			relSlash := filepath.ToSlash(rel)
			item := map[string]any{
				"scope":     scope,
				"rel_path":  relSlash,
				"filename":  d.Name(),
				"file_path": p,
			}
			if len(vaultLocks) > 0 {
				st := locks.EvalVaultState(scope, relSlash, vaultLocks, cooldowns)
				if st.HasPassword {
					item["has_password"] = true
					item["locked"] = st.Locked
					if st.UnlockedUntil > 0 {
						item["unlocked_until"] = st.UnlockedUntil
					}
				}
			}
			if scope == "artifacts" {
				item["download_url"] = tools.BuildArtifactURL(ownerID, relSlash)
			}
			out = append(out, item)
			return nil
		})
	}
	scan("uploads", uploadsDir)
	scan("artifacts", artifactsDir)
	return out
}

func (a *Assistant) moveWorkspaceFile(ownerID, sessionID, source, targetRel, targetScope string) (map[string]any, error) {
	if a.cfg == nil {
		return nil, fmt.Errorf("工作区配置不可用")
	}
	srcAbs := tools.ResolveTenantFilePath(a.cfg, a.store, ownerID, sessionID, source)
	if srcAbs == "" {
		return nil, fmt.Errorf("未找到工作区源文件: %s", source)
	}
	_, uploadsDir, artifactsDir := a.cfg.UserDirs(ownerID)
	upClean := filepath.Clean(uploadsDir)
	artClean := filepath.Clean(artifactsDir)

	var srcScope, srcRelSlash string
	if strings.HasPrefix(strings.ToLower(srcAbs), strings.ToLower(upClean+string(filepath.Separator))) {
		srcScope = "uploads"
		if rel, err := filepath.Rel(upClean, srcAbs); err == nil {
			srcRelSlash = filepath.ToSlash(rel)
		}
	} else if strings.HasPrefix(strings.ToLower(srcAbs), strings.ToLower(artClean+string(filepath.Separator))) {
		srcScope = "artifacts"
		if rel, err := filepath.Rel(artClean, srcAbs); err == nil {
			srcRelSlash = filepath.ToSlash(rel)
		}
	} else {
		return nil, fmt.Errorf("仅支持移动 uploads 或 artifacts 工作区文件；知识库文档请使用 kb_propose_move")
	}

	if a.authSvc != nil && a.authSvc.LockManager() != nil && srcRelSlash != "" {
		if err := a.authSvc.LockManager().CheckVaultUnlocked(ownerID, srcScope, srcRelSlash); err != nil {
			return nil, err
		}
	}

	dstScope := strings.ToLower(strings.TrimSpace(targetScope))
	if dstScope == "" {
		dstScope = srcScope
	}
	var dstRoot string
	switch dstScope {
	case "uploads":
		dstRoot = upClean
	case "artifacts":
		dstRoot = artClean
	default:
		return nil, fmt.Errorf("target_scope 仅支持 uploads 或 artifacts")
	}

	cleanRel, err := sanitizeWorkspaceRelPath(targetRel)
	if err != nil {
		return nil, err
	}
	dstAbs := filepath.Clean(filepath.Join(dstRoot, filepath.FromSlash(cleanRel)))
	if !strings.HasPrefix(strings.ToLower(dstAbs), strings.ToLower(dstRoot+string(filepath.Separator))) {
		return nil, fmt.Errorf("目标路径超出用户工作区边界")
	}
	if srcAbs == dstAbs {
		dl := ""
		if dstScope == "artifacts" {
			dl = tools.BuildArtifactURL(ownerID, cleanRel)
		}
		return map[string]any{"scope": dstScope, "rel_path": cleanRel, "file_path": dstAbs, "download_url": dl}, nil
	}
	if a.authSvc != nil && a.authSvc.LockManager() != nil {
		if err := a.authSvc.LockManager().CheckVaultUnlocked(ownerID, dstScope, cleanRel); err != nil {
			return nil, err
		}
	}
	if _, err := os.Stat(dstAbs); err == nil {
		return nil, fmt.Errorf("目标路径已存在同名文件: %s", cleanRel)
	}
	if err := os.MkdirAll(filepath.Dir(dstAbs), 0o755); err != nil {
		return nil, err
	}
	if err := os.Rename(srcAbs, dstAbs); err != nil {
		in, oErr := os.Open(srcAbs)
		if oErr != nil {
			return nil, err
		}
		out, cErr := os.Create(dstAbs)
		if cErr != nil {
			_ = in.Close()
			return nil, cErr
		}
		_, cpErr := io.Copy(out, in)
		_ = in.Close()
		_ = out.Close()
		if cpErr != nil {
			_ = os.Remove(dstAbs)
			return nil, cpErr
		}
		_ = os.Remove(srcAbs)
	}

	if a.authSvc != nil && a.authSvc.LockManager() != nil && srcRelSlash != "" {
		a.authSvc.LockManager().MoveVaultLock(ownerID, srcScope, srcRelSlash, dstScope, cleanRel, false)
	}

	dlURL := ""
	fileKind := "upload"
	if dstScope == "artifacts" {
		dlURL = tools.BuildArtifactURL(ownerID, cleanRel)
		fileKind = "output"
	}
	if a.store != nil && a.store.DB != nil {
		res, uErr := a.store.DB.Exec(
			`UPDATE session_attachments SET filename = ?, file_path = ?, download_url = ?, file_kind = ? WHERE owner_id = ? AND file_path = ?`,
			filepath.Base(dstAbs), dstAbs, dlURL, fileKind, ownerID, srcAbs,
		)
		if uErr == nil {
			if n, _ := res.RowsAffected(); n == 0 && sessionID != "" {
				a.RecordSessionFile(ownerID, sessionID, filepath.Base(dstAbs), dstAbs, dlURL, fileKind, 0)
			}
		}
	}
	return map[string]any{
		"scope":        dstScope,
		"rel_path":     cleanRel,
		"filename":     filepath.Base(dstAbs),
		"file_path":    dstAbs,
		"download_url": dlURL,
	}, nil
}
