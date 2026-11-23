package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/kb"
	"logos-server/internal/tools"
)

type Broadcaster struct {
	mu      sync.RWMutex
	clients map[chan []byte]struct{}
}

func NewBroadcaster() *Broadcaster {
	return &Broadcaster{clients: make(map[chan []byte]struct{})}
}

func (b *Broadcaster) Subscribe() chan []byte {
	ch := make(chan []byte, 32)
	b.mu.Lock()
	b.clients[ch] = struct{}{}
	b.mu.Unlock()
	return ch
}

func (b *Broadcaster) Unsubscribe(ch chan []byte) {
	b.mu.Lock()
	delete(b.clients, ch)
	close(ch)
	b.mu.Unlock()
}

func (b *Broadcaster) Publish(evt string, payload any) {
	data, err := json.Marshal(map[string]any{"type": evt, "data": payload})
	if err != nil {
		return
	}
	b.mu.RLock()
	for ch := range b.clients {
		select {
		case ch <- data:
		default:
		}
	}
	b.mu.RUnlock()
}

type Server struct {
	cfg         *config.Config
	authSvc     *auth.Service
	kbMgr       *kb.Manager
	registry    *tools.Registry
	assistant   *ai.Assistant
	pyWorker    *tools.PyWorker
	pdfExporter *tools.PDFExporter
	bus         *Broadcaster
	webDir      string
}

func NewServer(
	cfg *config.Config,
	authSvc *auth.Service,
	kbMgr *kb.Manager,
	reg *tools.Registry,
	asst *ai.Assistant,
	pyWorker *tools.PyWorker,
	pdfExporter *tools.PDFExporter,
	bus *Broadcaster,
	webDir string,
) *Server {
	return &Server{
		cfg:         cfg,
		authSvc:     authSvc,
		kbMgr:       kbMgr,
		registry:    reg,
		assistant:   asst,
		pyWorker:    pyWorker,
		pdfExporter: pdfExporter,
		bus:         bus,
		webDir:      webDir,
	}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()

	// Auth (username+password & email+code+password + 64MB cloud space)
	mux.HandleFunc("POST /api/auth/send-code", s.handleSendCode)
	mux.HandleFunc("POST /api/auth/register", s.handleRegister)
	mux.HandleFunc("POST /api/auth/login", s.handleLogin)
	mux.HandleFunc("GET /api/auth/me", s.handleMe)

	// System & Settings
	mux.HandleFunc("GET /api/system/status", s.handleStatus)
	mux.HandleFunc("POST /api/system/reveal", s.handleRevealPath)
	mux.HandleFunc("GET /api/config", s.handleGetConfig)
	mux.HandleFunc("PUT /api/config", s.handleUpdateConfig)
	mux.HandleFunc("GET /api/events", s.handleGlobalEvents)

	// Knowledge Base Books & Documents (Markdown + LaTeX)
	mux.HandleFunc("GET /api/kb/books", s.handleListBooks)
	mux.HandleFunc("POST /api/kb/books", s.handleCreateBook)
	mux.HandleFunc("PUT /api/kb/books/{id}", s.handleUpdateBook)
	mux.HandleFunc("DELETE /api/kb/books/{id}", s.handleDeleteBook)
	mux.HandleFunc("GET /api/kb/docs", s.handleKBList)
	mux.HandleFunc("POST /api/kb/docs", s.handleKBCreate)
	mux.HandleFunc("GET /api/kb/docs/{id}", s.handleKBGet)
	mux.HandleFunc("PUT /api/kb/docs/{id}", s.handleKBUpdate)
	mux.HandleFunc("DELETE /api/kb/docs/{id}", s.handleKBDelete)
	mux.HandleFunc("GET /api/kb/docs/{id}/versions", s.handleKBVersions)
	mux.HandleFunc("POST /api/export/pdf", s.handleExportPDF)

	// Human-in-the-loop AI KB Proposals
	mux.HandleFunc("GET /api/proposals", s.handleListProposals)
	mux.HandleFunc("POST /api/proposals/{id}/approve", s.handleApproveProposal)
	mux.HandleFunc("POST /api/proposals/{id}/reject", s.handleRejectProposal)

	// Unified Shared Dual-Mode Tools + Upload
	mux.HandleFunc("GET /api/tools", s.handleToolsList)
	mux.HandleFunc("GET /api/tools/history", s.handleToolsHistory)
	mux.HandleFunc("POST /api/tools/{toolId}/execute", s.handleToolExecute)
	mux.HandleFunc("POST /api/upload", s.handleUpload)

	// AI Assistant Chat Sessions & SSE Streaming
	mux.HandleFunc("GET /api/sessions", s.handleListSessions)
	mux.HandleFunc("POST /api/sessions", s.handleCreateSession)
	mux.HandleFunc("PATCH /api/sessions/{id}", s.handleRenameSession)
	mux.HandleFunc("PATCH /api/sessions/{id}/policy", s.handleUpdateSessionPolicy)
	mux.HandleFunc("DELETE /api/sessions/{id}", s.handleDeleteSession)
	mux.HandleFunc("GET /api/sessions/{id}/messages", s.handleGetMessages)
	mux.HandleFunc("POST /api/chat/stream", s.handleChatStream)

	// Artifacts (root local & multi-tenant cloud) + Downloads (installer / APK)
	mux.HandleFunc("GET /artifacts/", s.handleArtifactFile)
	dlDir := s.cfg.Snapshot().DownloadsDir
	if dlDir != "" {
		mux.Handle("GET /downloads/", http.StripPrefix("/downloads/", http.FileServer(http.Dir(dlDir))))
	}

	// Static Web Frontend
	if s.webDir != "" {
		mux.HandleFunc("/", s.handleWebSPA)
	}

	return corsMiddleware(s.authMiddleware(mux))
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Caller")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) authMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.authSvc != nil {
			tok := ""
			if h := r.Header.Get("Authorization"); strings.HasPrefix(strings.ToLower(h), "bearer ") {
				tok = strings.TrimSpace(h[7:])
			} else if qt := r.URL.Query().Get("token"); qt != "" {
				tok = qt
			}
			if tok != "" {
				if uid, err := s.authSvc.ParseToken(tok); err == nil {
					r = r.WithContext(auth.WithUserID(r.Context(), uid))
				}
			}
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireCloudUser(w http.ResponseWriter, r *http.Request) (string, bool) {
	uid := auth.UserIDFromContext(r.Context())
	if s.cfg.Snapshot().CloudMode && uid == "" {
		writeErr(w, http.StatusUnauthorized, auth.ErrUnauthorized.Error())
		return "", false
	}
	return uid, true
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]any{"ok": false, "error": msg})
}

func writeKBError(w http.ResponseWriter, fallbackStatus int, err error) {
	if errors.Is(err, auth.ErrQuotaExceeded) || strings.Contains(err.Error(), "64 MB") {
		writeErr(w, http.StatusRequestEntityTooLarge, err.Error())
		return
	}
	writeErr(w, fallbackStatus, err.Error())
}

// --- Auth Endpoints ---

func (s *Server) handleSendCode(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.authSvc.SendEmailCode(body.Email); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "message": "验证码已发送至您的邮箱，10分钟内有效"})
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var in auth.RegisterInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	user, token, err := s.authSvc.Register(in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	s.kbMgr.SeedCloudUserIfEmpty(user.ID)
	user.UsedBytes = s.authSvc.CalcUsedBytes(user.ID)
	writeJSON(w, 201, map[string]any{"ok": true, "token": token, "user": user})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Account  string `json:"account"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	user, token, err := s.authSvc.Login(body.Account, body.Password)
	if err != nil {
		writeErr(w, 401, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "token": token, "user": user})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	user, err := s.authSvc.GetUser(uid)
	if err != nil {
		writeErr(w, 401, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "user": user})
}

// --- System Endpoints ---

func (s *Server) handleStatus(w http.ResponseWriter, r *http.Request) {
	pub := s.cfg.Public()
	snap := s.cfg.Snapshot()
	uid := auth.UserIDFromContext(r.Context())
	docs, _ := s.kbMgr.ListFor(uid)
	books, _ := s.kbMgr.ListBooksFor(uid)
	pending, _ := s.kbMgr.ListProposalsFor(uid, "pending")
	writeJSON(w, 200, map[string]any{
		"ok":                true,
		"app":               "Logos",
		"version":           "1.0.0",
		"cloud_mode":        snap.CloudMode,
		"smtp_configured":   snap.SMTPAddr != "",
		"goroutines":        runtime.NumGoroutine(),
		"python_worker_up":  s.pyWorker.Healthy(r.Context()),
		"doc_count":         len(docs),
		"book_count":        len(books),
		"pending_proposals": len(pending),
		"vault_dir":         snap.VaultDir,
		"capabilities": map[string]bool{
			"d2":          true,
			"sfg":         true,
			"block":       true,
			"mechanics":   true,
			"circuit":     true,
			"geometry":    true,
			"plot3d":      true,
			"vectorfield": true,
			"quiz":        true,
			"ocr":         pub.HasPythonWorker,
			"metasearch":  true,
		},
		"lan_urls": pub.LANURLs,
		"port":     pub.Port,
	})
}

func (s *Server) handleRevealPath(w http.ResponseWriter, r *http.Request) {
	snap := s.cfg.Snapshot()
	if snap.CloudMode {
		writeErr(w, 400, "云端服务器路径不可在本地资源管理器直接打开，请先导出下载或使用本地书库")
		return
	}
	var body struct {
		Kind string `json:"kind"` // doc | book | path
		ID   string `json:"id"`
		Path string `json:"path"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	uid := auth.UserIDFromContext(r.Context())
	vaultDir, uploadsDir, artifactsDir := s.cfg.UserDirs(uid)

	var target string
	isDir := false
	switch body.Kind {
	case "book":
		b, err := s.kbMgr.GetBookFor(uid, body.ID)
		if err != nil {
			writeErr(w, 404, err.Error())
			return
		}
		target = filepath.Join(vaultDir, b.Slug)
		isDir = true
	case "doc":
		d, err := s.kbMgr.GetFor(uid, body.ID)
		if err != nil {
			writeErr(w, 404, err.Error())
			return
		}
		target = filepath.Join(vaultDir, filepath.FromSlash(d.Path))
	default:
		clean := filepath.Clean(body.Path)
		okPrefix := false
		for _, allowed := range []string{vaultDir, uploadsDir, artifactsDir} {
			absAllowed, _ := filepath.Abs(allowed)
			absTarget, _ := filepath.Abs(clean)
			if strings.HasPrefix(strings.ToLower(absTarget), strings.ToLower(absAllowed)) {
				okPrefix = true
				target = absTarget
				break
			}
		}
		if !okPrefix {
			writeErr(w, 403, "仅允许打开 Logos 本地知识库或导出目录内的路径")
			return
		}
	}

	if st, err := os.Stat(target); err == nil && st.IsDir() {
		isDir = true
	} else if err != nil && !isDir {
		target = filepath.Dir(target)
		isDir = true
	}

	if err := revealInExplorer(target, isDir); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "revealed_path": target})
}

func (s *Server) handleGetConfig(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{"ok": true, "config": s.cfg.Public()})
}

func (s *Server) handleUpdateConfig(w http.ResponseWriter, r *http.Request) {
	if s.cfg.Snapshot().CloudMode {
		// Multi-tenant cloud instances do not allow anonymous overwriting global server API keys;
		// per-user LLM overrides are saved locally on the client and sent in each request.
		writeJSON(w, 200, map[string]any{"ok": true, "config": s.cfg.Public()})
		return
	}
	var payload config.UpdatePayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.cfg.Update(payload); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "config": s.cfg.Public()})
}

func (s *Server) handleGlobalEvents(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeErr(w, 500, "streaming unsupported")
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	uid := auth.UserIDFromContext(r.Context())
	cloud := s.cfg.Snapshot().CloudMode

	ch := s.bus.Subscribe()
	defer s.bus.Unsubscribe(ch)

	_, _ = fmt.Fprintf(w, "data: %s\n\n", `{"type":"connected","data":{}}`)
	flusher.Flush()

	ticker := time.NewTicker(20 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-r.Context().Done():
			return
		case <-ticker.C:
			_, _ = fmt.Fprint(w, ": ping\n\n")
			flusher.Flush()
		case msg := <-ch:
			if cloud || uid != "" {
				var env struct {
					Data struct {
						OwnerID string `json:"owner_id"`
					} `json:"data"`
				}
				if json.Unmarshal(msg, &env) == nil && env.Data.OwnerID != uid {
					continue
				}
			}
			_, _ = fmt.Fprintf(w, "data: %s\n\n", string(msg))
			flusher.Flush()
		}
	}
}

// --- Books Endpoints ---

func (s *Server) handleListBooks(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	books, err := s.kbMgr.ListBooksFor(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "books": books})
}

func (s *Server) handleCreateBook(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		Title       string   `json:"title"`
		Author      string   `json:"author"`
		Cover       string   `json:"cover"`
		Description string   `json:"description"`
		Tags        []string `json:"tags"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	b, err := s.kbMgr.CreateBookFor(uid, body.Title, body.Author, body.Cover, body.Description, body.Tags)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 201, map[string]any{"ok": true, "book": b})
}

func (s *Server) handleUpdateBook(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Title       string   `json:"title"`
		Author      string   `json:"author"`
		Cover       string   `json:"cover"`
		Description string   `json:"description"`
		Tags        []string `json:"tags"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	b, err := s.kbMgr.UpdateBookFor(uid, id, body.Title, body.Author, body.Cover, body.Description, body.Tags)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "book": b})
}

func (s *Server) handleDeleteBook(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	deleteDocs := r.URL.Query().Get("delete_docs") == "true"
	if err := s.kbMgr.DeleteBookFor(uid, id, deleteDocs); err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

// --- PDF & Documents Endpoints ---

func (s *Server) handleExportPDF(w http.ResponseWriter, r *http.Request) {
	var body struct {
		DocID    string `json:"doc_id"`
		Title    string `json:"title"`
		Author   string `json:"author"`
		Markdown string `json:"markdown"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	uid := auth.UserIDFromContext(r.Context())
	md := body.Markdown
	title := body.Title
	author := body.Author
	if body.DocID != "" {
		doc, err := s.kbMgr.GetFor(uid, body.DocID)
		if err != nil {
			writeErr(w, 404, err.Error())
			return
		}
		if md == "" {
			md = doc.Content
		}
		if title == "" {
			title = doc.Title
		}
		if author == "" && doc.BookID != "" {
			if bk, bErr := s.kbMgr.GetBookFor(uid, doc.BookID); bErr == nil {
				author = bk.Author
			}
		}
	}
	if uid != "" {
		if qErr := s.authSvc.CheckQuota(uid, int64(len(md)+65536)); qErr != nil {
			writeKBError(w, 413, qErr)
			return
		}
	}
	outPath, pdfURL, err := s.pdfExporter.Export(r.Context(), title, author, md)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{
		"ok":       true,
		"pdf_url":  pdfURL,
		"pdf_path": outPath,
		"filename": filepath.Base(outPath),
	})
}

func (s *Server) handleKBList(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	q := r.URL.Query().Get("q")
	var (
		docs []kb.DocSummary
		err  error
	)
	if strings.TrimSpace(q) != "" {
		docs, err = s.kbMgr.SearchFor(uid, q, 30)
	} else {
		docs, err = s.kbMgr.ListFor(uid)
	}
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "docs": docs})
}

func (s *Server) handleKBCreate(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		BookID  string   `json:"book_id"`
		Path    string   `json:"path"`
		Title   string   `json:"title"`
		Content string   `json:"content"`
		Tags    []string `json:"tags"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	doc, err := s.kbMgr.CreateFor(uid, body.BookID, body.Path, body.Title, body.Content, body.Tags, "user")
	if err != nil {
		writeKBError(w, 500, err)
		return
	}
	writeJSON(w, 201, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleKBGet(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	doc, err := s.kbMgr.GetFor(uid, id)
	if err != nil {
		if err == kb.ErrNotFound {
			writeErr(w, 404, err.Error())
			return
		}
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleKBUpdate(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		BookID  string   `json:"book_id"`
		Path    string   `json:"path"`
		Title   string   `json:"title"`
		Content string   `json:"content"`
		Tags    []string `json:"tags"`
		Summary string   `json:"summary"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	bookID := body.BookID
	if bookID == "" {
		bookID = "__KEEP__"
	}
	doc, err := s.kbMgr.UpdateFor(uid, id, bookID, body.Path, body.Title, body.Content, body.Tags, "user", body.Summary)
	if err != nil {
		writeKBError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleKBDelete(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if err := s.kbMgr.DeleteFor(uid, id); err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleKBVersions(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := s.kbMgr.GetFor(uid, id); err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	versions, err := s.kbMgr.ListVersions(id)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "versions": versions})
}

// --- Proposals Endpoints ---

func (s *Server) handleListProposals(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	status := r.URL.Query().Get("status")
	list, err := s.kbMgr.ListProposalsFor(uid, status)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "proposals": list})
}

func (s *Server) handleApproveProposal(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Content *string `json:"content"`
		Note    string  `json:"note"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	prop, doc, err := s.kbMgr.ApproveProposalFor(uid, id, body.Content, body.Note)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "proposal": prop, "doc": doc})
}

func (s *Server) handleRejectProposal(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Note string `json:"note"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	prop, err := s.kbMgr.RejectProposalFor(uid, id, body.Note)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "proposal": prop})
}

// --- Shared Tools & Upload ---

func (s *Server) handleToolsList(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{"ok": true, "tools": s.registry.ListMeta()})
}

func (s *Server) handleToolsHistory(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	list, err := s.registry.HistoryFor(uid, 50)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "history": list})
}

func (s *Server) handleToolExecute(w http.ResponseWriter, r *http.Request) {
	toolID := r.PathValue("toolId")
	raw, err := io.ReadAll(io.LimitReader(r.Body, 25<<20))
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	caller := r.Header.Get("X-Caller")
	if caller == "" {
		caller = "user"
	}
	res, err := s.registry.Execute(r.Context(), caller, "", toolID, json.RawMessage(raw))
	if err != nil {
		writeJSON(w, 400, map[string]any{"ok": false, "error": err.Error(), "result": res})
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "result": res})
}

func (s *Server) handleUpload(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if err := r.ParseMultipartForm(100 << 20); err != nil {
		writeErr(w, 400, "文件解析失败: "+err.Error())
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeErr(w, 400, "缺少 file 字段: "+err.Error())
		return
	}
	defer file.Close()

	if uid != "" {
		if qErr := s.authSvc.CheckQuota(uid, header.Size); qErr != nil {
			writeKBError(w, 413, qErr)
			return
		}
	}

	_, uploadsDir, _ := s.cfg.UserDirs(uid)
	cleanName := filepath.Base(header.Filename)
	storedName := uuid.NewString()[:8] + "_" + cleanName
	dest := filepath.Join(uploadsDir, storedName)
	out, err := os.Create(dest)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	n, err := io.Copy(out, file)
	_ = out.Close()
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{
		"ok":        true,
		"filename":  cleanName,
		"file_path": dest,
		"size":      n,
	})
}

// --- Chat Sessions & Streaming ---

func (s *Server) handleListSessions(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	list, err := s.assistant.ListSessionsFor(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "sessions": list})
}

func (s *Server) handleCreateSession(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		Title  string `json:"title"`
		Policy string `json:"policy"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	sess, err := s.assistant.CreateSessionFor(uid, body.Title, body.Policy)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 201, map[string]any{"ok": true, "session": sess})
}

func (s *Server) handleRenameSession(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Title string `json:"title"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	sess, err := s.assistant.RenameSessionFor(uid, id, body.Title)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "session": sess})
}

func (s *Server) handleUpdateSessionPolicy(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Policy string `json:"policy"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.assistant.UpdateSessionPolicyFor(uid, id, body.Policy); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleDeleteSession(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if err := s.assistant.DeleteSessionFor(uid, id); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleGetMessages(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := s.assistant.GetSessionFor(uid, id); err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	msgs, err := s.assistant.GetMessages(id)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "messages": msgs})
}

func (s *Server) handleChatStream(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.requireCloudUser(w, r); !ok {
		return
	}
	var req ai.ChatRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeErr(w, 500, "streaming unsupported")
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	var mu sync.Mutex
	emit := func(evt ai.StreamEvent) {
		raw, err := json.Marshal(evt)
		if err != nil {
			return
		}
		mu.Lock()
		_, _ = fmt.Fprintf(w, "data: %s\n\n", string(raw))
		flusher.Flush()
		mu.Unlock()
	}

	if err := s.assistant.ChatStream(r.Context(), req, emit); err != nil {
		emit(ai.StreamEvent{Type: "error", Data: err.Error()})
	}
}

func (s *Server) handleArtifactFile(w http.ResponseWriter, r *http.Request) {
	rel := strings.TrimPrefix(r.URL.Path, "/artifacts/")
	rel = filepath.ToSlash(filepath.Clean("/" + rel))
	rel = strings.TrimPrefix(rel, "/")
	if rel == "" || strings.Contains(rel, "..") {
		http.NotFound(w, r)
		return
	}

	snap := s.cfg.Snapshot()
	candRoot := filepath.Join(snap.ArtifactsDir, filepath.FromSlash(rel))
	if st, err := os.Stat(candRoot); err == nil && !st.IsDir() {
		http.ServeFile(w, r, candRoot)
		return
	}

	// Check multi-tenant /artifacts/<userID>/<filename>
	parts := strings.SplitN(rel, "/", 2)
	if len(parts) == 2 && parts[0] != "" && parts[1] != "" {
		candUser := filepath.Join(snap.DataDir, "users", filepath.FromSlash(parts[0]), "artifacts", filepath.FromSlash(parts[1]))
		if st, err := os.Stat(candUser); err == nil && !st.IsDir() {
			http.ServeFile(w, r, candUser)
			return
		}
	}
	http.NotFound(w, r)
}

func (s *Server) handleWebSPA(w http.ResponseWriter, r *http.Request) {
	if strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/artifacts/") || strings.HasPrefix(r.URL.Path, "/downloads/") {
		http.NotFound(w, r)
		return
	}
	clean := filepath.Clean(strings.TrimPrefix(r.URL.Path, "/"))
	if clean == "." || clean == "" {
		clean = "index.html"
	}
	target := filepath.Join(s.webDir, clean)
	if st, err := os.Stat(target); err == nil && !st.IsDir() {
		http.ServeFile(w, r, target)
		return
	}
	http.ServeFile(w, r, filepath.Join(s.webDir, "index.html"))
}
