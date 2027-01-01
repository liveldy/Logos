package api

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/ai"
	"logos-server/internal/audit"
	"logos-server/internal/auth"
	"logos-server/internal/collab"
	"logos-server/internal/config"
	"logos-server/internal/infovault"
	"logos-server/internal/kb"
	"logos-server/internal/locks"
	"logos-server/internal/monitor"
	"logos-server/internal/ops"
	"logos-server/internal/runtimecfg"
	"logos-server/internal/scheduler"
	"logos-server/internal/share"
	"logos-server/internal/social"
	"logos-server/internal/teaching"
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
	cfg          *config.Config
	authSvc      *auth.Service
	kbMgr        *kb.Manager
	shareMgr     *share.Manager
	holosCtrl    *monitor.Controller
	auditLogger  *audit.Logger
	convJobs     *tools.ConvertJobManager
	opsCtrl      *ops.MaintenanceController
	bgCtx        context.Context
	registry     *tools.Registry
	assistant    *ai.Assistant
	pyWorker     *tools.PyWorker
	pdfExporter  *tools.PDFExporter
	schedSvc     *scheduler.Service
	infoVaultSvc *infovault.Service
	runtimeCfg   *runtimecfg.Manager
	bus          *Broadcaster
	webDir       string

	socialInitOnce sync.Once
	socialSvc      *social.Service
	teachSvc       *teaching.Service
	collabSvc      *collab.Service
}

func NewServer(
	cfg *config.Config,
	authSvc *auth.Service,
	kbMgr *kb.Manager,
	shareMgr *share.Manager,
	holosCtrl *monitor.Controller,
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
		shareMgr:    shareMgr,
		holosCtrl:   holosCtrl,
		registry:    reg,
		assistant:   asst,
		pyWorker:    pyWorker,
		pdfExporter: pdfExporter,
		bus:         bus,
		webDir:      webDir,
	}
}

func (s *Server) SetAuditLogger(l *audit.Logger) {
	s.auditLogger = l
}

func (s *Server) SetConvertJobManager(m *tools.ConvertJobManager) {
	s.convJobs = m
}

func (s *Server) SetOpsController(c *ops.MaintenanceController) {
	s.opsCtrl = c
}

func (s *Server) SetRuntimeConfig(m *runtimecfg.Manager) {
	s.runtimeCfg = m
	if s.assistant != nil {
		s.assistant.SetRuntimeConfig(m)
		s.assistant.SetUsageHook(func(ownerID, profileID string, totalTokens int64) {
			if profileID == OfficialProfileID {
				s.recordOfficialAIUsage(ownerID, totalTokens)
			}
		})
	}
	if s.teachSvc != nil {
		s.teachSvc.SetRuntimeConfig(m)
	}
}

func (s *Server) SetInfoVaultService(svc *infovault.Service) {
	s.infoVaultSvc = svc
	if s.assistant != nil {
		s.assistant.SetInfoVaultService(svc)
	}
}

func (s *Server) SetBackgroundContext(ctx context.Context) {
	s.bgCtx = ctx
}

func (s *Server) backgroundContext() context.Context {
	if s.bgCtx != nil {
		return s.bgCtx
	}
	return context.Background()
}

func clientIPFromReq(r *http.Request) string {
	if r == nil {
		return ""
	}
	if xff := strings.TrimSpace(r.Header.Get("X-Forwarded-For")); xff != "" {
		if first, _, _ := strings.Cut(xff, ","); strings.TrimSpace(first) != "" {
			return strings.TrimSpace(first)
		}
	}
	if xri := strings.TrimSpace(r.Header.Get("X-Real-IP")); xri != "" {
		return xri
	}
	return strings.TrimSpace(r.RemoteAddr)
}

func clientTypeFromReq(r *http.Request) string {
	if r == nil {
		return ""
	}
	if ct := strings.TrimSpace(r.Header.Get("X-Client-Type")); ct != "" {
		return ct
	}
	ua := strings.ToLower(r.Header.Get("User-Agent"))
	switch {
	case strings.Contains(ua, "android"):
		return "android"
	case strings.Contains(ua, "wails") || strings.Contains(ua, "logosdesktop"):
		return "desktop"
	case ua != "":
		return "web"
	default:
		return "api"
	}
}

func (s *Server) auditLog(r *http.Request, level, category, uid, action, summary, detail string) {
	if s.auditLogger == nil {
		return
	}
	if uid == "" && r != nil {
		uid = auth.UserIDFromContext(r.Context())
	}
	s.auditLogger.Log(audit.Entry{
		Level:      level,
		Category:   category,
		UserID:     uid,
		ClientType: clientTypeFromReq(r),
		Action:     action,
		Summary:    summary,
		Detail:     detail,
		RemoteIP:   clientIPFromReq(r),
	})
}

const CurrentAppVersion = "2.4.7"

func (s *Server) Handler() http.Handler {
	s.ensureSocialStack()
	mux := http.NewServeMux()
	if snap := s.cfg.Snapshot(); snap.DownloadsDir != "" {
		PruneOldDownloads(snap.DownloadsDir)
	}

	// Auth (Holos Unified OAuth2/OIDC SSO + 64MB cloud space)
	mux.HandleFunc("GET /api/auth/holos/config", s.handleHolosConfig)
	mux.HandleFunc("POST /api/auth/holos/exchange", s.handleHolosExchange)
	mux.HandleFunc("POST /api/auth/logout", s.handleLogout)
	mux.HandleFunc("POST /api/auth/send-code", s.handleDeprecatedLocalAuth)
	mux.HandleFunc("POST /api/auth/register", s.handleDeprecatedLocalAuth)
	mux.HandleFunc("POST /api/auth/login", s.handleDeprecatedLocalAuth)
	mux.HandleFunc("GET /api/auth/me", s.handleMe)
	mux.HandleFunc("GET /api/auth/settings", s.handleGetUserSettings)
	mux.HandleFunc("PUT /api/auth/settings", s.handleUpdateUserSettings)
	mux.HandleFunc("GET /api/auth/storage", s.handleGetStorage)
	mux.HandleFunc("POST /api/auth/storage/mkdir", s.handleStorageMkdir)
	mux.HandleFunc("POST /api/auth/storage/upload", s.handleStorageUpload)
	mux.HandleFunc("PATCH /api/auth/storage/files", s.handleStorageMove)
	mux.HandleFunc("DELETE /api/auth/storage/files", s.handleStorageDelete)
	mux.HandleFunc("POST /api/auth/storage/clear", s.handleStorageClear)
	mux.HandleFunc("GET /api/auth/storage/download", s.handleStorageDownload)
	mux.HandleFunc("POST /api/files/preview", s.handleFilesPreview)
	mux.HandleFunc("POST /api/auth/storage/prune-versions", s.handleStoragePruneVersions)
	mux.HandleFunc("POST /api/security/lock", s.handleSecurityLock)
	mux.HandleFunc("POST /api/security/unlock", s.handleSecurityUnlock)
	mux.HandleFunc("POST /api/security/remove-password", s.handleSecurityRemovePassword)
	mux.HandleFunc("POST /api/security/relock", s.handleSecurityRelock)

	// System & Settings
	mux.HandleFunc("GET /api/system/status", s.handleStatus)
	mux.HandleFunc("GET /api/system/maintenance", s.handleSystemMaintenance)
	mux.HandleFunc("GET /api/system/update", s.handleSystemUpdate)
	mux.HandleFunc("POST /api/system/reveal", s.handleRevealPath)
	mux.HandleFunc("POST /api/llm/models", s.handleFetchModels)
	mux.HandleFunc("POST /api/llm/balance", s.handleCheckModelBalance)
	mux.HandleFunc("GET /api/config", s.handleGetConfig)
	mux.HandleFunc("PUT /api/config", s.handleUpdateConfig)
	mux.HandleFunc("GET /api/events", s.handleGlobalEvents)

	// Knowledge Base Collections, Books & Documents (Markdown + LaTeX)
	mux.HandleFunc("GET /api/kb/collections", s.handleListCollections)
	mux.HandleFunc("POST /api/kb/collections", s.handleCreateCollection)
	mux.HandleFunc("PUT /api/kb/collections/{id}", s.handleUpdateCollection)
	mux.HandleFunc("POST /api/kb/collections/{id}/archive", s.handleArchiveCollection)
	mux.HandleFunc("POST /api/kb/collections/{id}/sync-share", s.handleSyncKBCollectionShare)
	mux.HandleFunc("POST /api/kb/collections/batch-archive", s.handleBatchArchiveCollections)
	mux.HandleFunc("DELETE /api/kb/collections/{id}", s.handleDeleteCollection)
	mux.HandleFunc("GET /api/kb/books", s.handleListBooks)
	mux.HandleFunc("POST /api/kb/books", s.handleCreateBook)
	mux.HandleFunc("PUT /api/kb/books/{id}", s.handleUpdateBook)
	mux.HandleFunc("POST /api/kb/books/{id}/collection", s.handleMoveBookCollection)
	mux.HandleFunc("POST /api/kb/books/{id}/archive", s.handleArchiveBook)
	mux.HandleFunc("POST /api/kb/books/{id}/reorder", s.handleReorderBookDocs)
	mux.HandleFunc("POST /api/kb/books/{id}/groups/rename", s.handleRenameBookGroup)
	mux.HandleFunc("POST /api/kb/books/{id}/sync-share", s.handleSyncKBBookShare)
	mux.HandleFunc("POST /api/kb/books/batch-archive", s.handleBatchArchiveBooks)
	mux.HandleFunc("POST /api/kb/books/batch-rename", s.handleBatchRenameBooks)
	mux.HandleFunc("POST /api/kb/books/batch-delete", s.handleBatchDeleteBooks)
	mux.HandleFunc("DELETE /api/kb/books/{id}", s.handleDeleteBook)
	mux.HandleFunc("GET /api/kb/docs", s.handleKBList)
	mux.HandleFunc("POST /api/kb/docs", s.handleKBCreate)
	mux.HandleFunc("POST /api/kb/docs/batch-archive", s.handleBatchArchiveDocs)
	mux.HandleFunc("POST /api/kb/docs/batch-move", s.handleBatchMoveDocs)
	mux.HandleFunc("POST /api/kb/docs/batch-move-collection", s.handleBatchMoveDocsCollection)
	mux.HandleFunc("POST /api/kb/docs/batch-rename", s.handleBatchRenameDocs)
	mux.HandleFunc("POST /api/kb/docs/batch-delete", s.handleBatchDeleteDocs)
	mux.HandleFunc("GET /api/kb/docs/{id}", s.handleKBGet)
	mux.HandleFunc("PUT /api/kb/docs/{id}", s.handleKBUpdate)
	mux.HandleFunc("POST /api/kb/docs/{id}/archive", s.handleArchiveDoc)
	mux.HandleFunc("POST /api/kb/docs/{id}/sync-share", s.handleSyncKBDocShare)
	mux.HandleFunc("DELETE /api/kb/docs/{id}", s.handleKBDelete)
	mux.HandleFunc("GET /api/kb/docs/{id}/versions", s.handleKBVersions)
	mux.HandleFunc("GET /api/kb/reading", s.handleListReadingInsights)
	mux.HandleFunc("PUT /api/kb/reading/progress", s.handleUpdateReadingProgress)
	mux.HandleFunc("POST /api/kb/reading/study-time", s.handleEstimateStudyTime)
	mux.HandleFunc("GET /api/memory/decks", s.handleGetMemoryDecks)
	mux.HandleFunc("PUT /api/memory/decks", s.handlePutMemoryDecks)
	mux.HandleFunc("POST /api/export/pdf", s.handleExportPDF)
	mux.HandleFunc("POST /api/export/book-pdf", s.handleExportBookPDF)

	// Human-in-the-loop AI KB Proposals
	mux.HandleFunc("GET /api/proposals", s.handleListProposals)
	mux.HandleFunc("POST /api/proposals/{id}/approve", s.handleApproveProposal)
	mux.HandleFunc("POST /api/proposals/{id}/reject", s.handleRejectProposal)

	// Unified Shared Dual-Mode Tools + Upload + Background Conversion Jobs
	mux.HandleFunc("GET /api/tools", s.handleManagedToolsList)
	mux.HandleFunc("GET /api/tools/engines", s.handleToolsEnginesList)
	mux.HandleFunc("GET /api/tools/history", s.handleToolsHistory)
	mux.HandleFunc("POST /api/tools/translate", s.handleTranslate)
	mux.HandleFunc("POST /api/tools/phonetic", s.handlePhoneticLookup)
	mux.HandleFunc("POST /api/tools/dictionary", s.handleDictionaryLookup)
	mux.HandleFunc("GET /api/tools/dictionary", s.handleDictionaryLookup)
	mux.HandleFunc("POST /api/tools/tts", s.handleTTS)
	mux.HandleFunc("GET /api/tools/pronounce", s.handlePronounceAudio)
	mux.HandleFunc("POST /api/tools/{toolId}/execute", s.handleToolExecute)
	mux.HandleFunc("POST /api/tools/doc_convert/jobs", s.handleStartConvertJob)
	mux.HandleFunc("GET /api/tools/doc_convert/jobs/active", s.handleGetActiveConvertJob)
	mux.HandleFunc("GET /api/tools/doc_convert/jobs/{id}", s.handleGetConvertJob)
	mux.HandleFunc("POST /api/tools/doc_convert/jobs/{id}/cancel", s.handleCancelConvertJob)
	mux.HandleFunc("POST /api/tools/calculator/eval", s.handleCalculatorEval)
	mux.HandleFunc("POST /api/tools/handwriting/recognize", s.handleHandwritingRecognize)
	mux.HandleFunc("GET /api/official-ai/status", s.handleGetOfficialAIStatus)
	mux.HandleFunc("GET /api/toolbox/catalog", s.handleToolboxCatalog)
	mux.HandleFunc("POST /api/toolbox/install", s.handleToolboxInstall)
	mux.HandleFunc("POST /api/toolbox/uninstall", s.handleToolboxUninstall)
	mux.HandleFunc("GET /api/toolbox/packages/{toolId}/{file...}", s.handleToolboxPackageFile)
	mux.HandleFunc("GET /toolbox-plugins/{toolId}/{file...}", s.handleToolboxPackageFile)
	mux.HandleFunc("GET /api/scheduler/tasks", s.handleSchedulerListTasks)
	mux.HandleFunc("POST /api/scheduler/tasks", s.handleSchedulerSaveTask)
	mux.HandleFunc("PUT /api/scheduler/tasks/{id}", s.handleSchedulerSaveTask)
	mux.HandleFunc("POST /api/scheduler/tasks/{id}/toggle", s.handleSchedulerToggleTask)
	mux.HandleFunc("POST /api/scheduler/tasks/{id}/run", s.handleSchedulerRunTask)
	mux.HandleFunc("DELETE /api/scheduler/tasks/{id}", s.handleSchedulerDeleteTask)
	mux.HandleFunc("GET /api/scheduler/logs", s.handleSchedulerListLogs)
	mux.HandleFunc("POST /api/scheduler/claim", s.handleSchedulerClaim)
	mux.HandleFunc("POST /api/upload", s.handleUpload)
	mux.HandleFunc("GET /api/web_preview", s.handleWebPreview)

	// AI Assistant Chat Sessions & Cloud-Persistent SSE Streaming
	mux.HandleFunc("GET /api/sessions", s.handleListSessions)
	mux.HandleFunc("GET /api/sessions/stats", s.handleListSessionsStats)
	mux.HandleFunc("POST /api/sessions", s.handleCreateSession)
	mux.HandleFunc("PATCH /api/sessions/{id}", s.handleRenameSession)
	mux.HandleFunc("PATCH /api/sessions/{id}/policy", s.handleUpdateSessionPolicy)
	mux.HandleFunc("POST /api/sessions/{id}/archive", s.handleArchiveSession)
	mux.HandleFunc("DELETE /api/sessions/{id}", s.handleDeleteSession)
	mux.HandleFunc("GET /api/sessions/{id}/messages", s.handleGetMessages)
	mux.HandleFunc("POST /api/sessions/{id}/messages/{msgId}/recall", s.handleRecallMessage)
	mux.HandleFunc("POST /api/sessions/{id}/interject", s.handleChatInterject)
	mux.HandleFunc("POST /api/sessions/{id}/ask-reply", s.handleChatAskReply)
	mux.HandleFunc("POST /api/sessions/{id}/password-reply", s.handleChatPasswordReply)
	mux.HandleFunc("GET /api/sessions/{id}/active-run", s.handleGetActiveChatRun)
	mux.HandleFunc("GET /api/chat/runs/{runId}", s.handleGetChatRun)
	mux.HandleFunc("GET /api/chat/runs/{runId}/stream", s.handleStreamChatRun)
	mux.HandleFunc("POST /api/chat/runs/{runId}/resume", s.handleResumeChatRun)
	mux.HandleFunc("POST /api/chat/stream", s.handleChatStream)
	mux.HandleFunc("POST /api/chat/abort", s.handleChatAbort)

	// Shared Zone (Public & Authenticated Sharing <= 32MB) + Holos Moderation Callback
	mux.HandleFunc("GET /api/share/items", s.handleListShares)
	mux.HandleFunc("POST /api/share/items", s.handleCreateShare)
	mux.HandleFunc("POST /api/share/upload", s.handleAPIUploadShare)
	mux.HandleFunc("GET /api/share/items/{id}", s.handleGetShare)
	mux.HandleFunc("PUT /api/share/items/{id}", s.handleUpdateShare)
	mux.HandleFunc("DELETE /api/share/items/{id}", s.handleDeleteShare)
	mux.HandleFunc("GET /api/share/items/{id}/file", s.handleShareFile)
	mux.HandleFunc("GET /api/share/items/{id}/download", s.handleShareDownload)
	mux.HandleFunc("POST /api/share/items/{id}/export-pdf", s.handleExportSharePDF)
	mux.HandleFunc("GET /api/share/items/{id}/assets/{filename}", s.handleShareAsset)
	mux.HandleFunc("POST /api/share/items/{id}/import", s.handleImportShare)
	mux.HandleFunc("GET /api/share/items/{id}/comments", s.handleListShareComments)
	mux.HandleFunc("POST /api/share/items/{id}/comments", s.handleCreateShareComment)
	mux.HandleFunc("DELETE /api/share/items/{id}/comments/{commentId}", s.handleDeleteShareComment)
	mux.HandleFunc("POST /api/share/items/{id}/like", s.handleToggleShareLike)
	mux.HandleFunc("POST /api/share/items/{id}/track", s.handleTrackShareEvent)
	mux.HandleFunc("GET /api/infovault", s.handleGetInfoVault)
	mux.HandleFunc("PUT /api/infovault", s.handleSaveInfoVault)
	mux.HandleFunc("POST /api/infovault/unlock", s.handleUnlockInfoVault)
	mux.HandleFunc("POST /api/infovault/password", s.handleSetInfoVaultPassword)
	mux.HandleFunc("DELETE /api/infovault/password", s.handleRemoveInfoVaultPassword)
	mux.HandleFunc("POST /api/infovault/lock", s.handleLockInfoVault)
	mux.HandleFunc("POST /api/infovault/live-api", s.handleInfoVaultLiveAPI)
	mux.HandleFunc("GET /api/recorder/stt-status", s.handleRecorderSTTStatus)
	mux.HandleFunc("GET /api/recorder/items", s.handleRecorderListItems)
	mux.HandleFunc("POST /api/recorder/items", s.handleRecorderCreateItem)
	mux.HandleFunc("PUT /api/recorder/items/{id}", s.handleRecorderUpdateItem)
	mux.HandleFunc("DELETE /api/recorder/items/{id}", s.handleRecorderDeleteItem)
	mux.HandleFunc("GET /api/recorder/audio/{id}", s.handleRecorderServeAudio)
	mux.HandleFunc("POST /api/recorder/transcribe", s.handleRecorderTranscribe)
	mux.HandleFunc("POST /api/recorder/live-chunk", s.handleRecorderLiveChunk)
	mux.HandleFunc("POST /api/recorder/speaker-reset", s.handleRecorderSpeakerReset)
	mux.HandleFunc("POST /api/recorder/bystander-assist", s.handleBystanderAssist)
	mux.HandleFunc("GET /api/holos/app-center", s.handleHolosAppCenter)
	mux.HandleFunc("POST /api/holos/actions", s.handleHolosAction)
	mux.HandleFunc("GET /api/holos/configs/{key}", s.handleHolosGetRuntimeConfig)
	mux.HandleFunc("PUT /api/holos/configs/{key}", s.handleHolosUpdateRuntimeConfig)
	mux.HandleFunc("GET /api/holos/shares", s.handleHolosListShares)
	mux.HandleFunc("GET /api/holos/shares/{id}", s.handleHolosGetShare)
	mux.HandleFunc("PUT /api/holos/shares/{id}", s.handleHolosUpdateShare)
	mux.HandleFunc("GET /api/holos/users", s.handleHolosListUsers)
	mux.HandleFunc("GET /api/holos/users/{id}", s.handleHolosGetUser)
	mux.HandleFunc("GET /api/holos/logs", s.handleHolosListLogs)
	mux.HandleFunc("GET /api/holos/logs/export", s.handleHolosExportLogs)
	mux.HandleFunc("GET /api/holos/tools", s.handleHolosListTools)
	mux.HandleFunc("POST /api/holos/tools", s.handleHolosCreateTool)
	mux.HandleFunc("PUT /api/holos/tools/{id}", s.handleHolosUpdateTool)
	mux.HandleFunc("DELETE /api/holos/tools/{id}", s.handleHolosDeleteTool)
	mux.HandleFunc("GET /api/holos/engines", s.handleHolosListEngines)
	mux.HandleFunc("PUT /api/holos/engines/{id}", s.handleHolosUpdateEngine)

	// Friends System + Direct Markdown Chat + Real-Time Notifications
	mux.HandleFunc("GET /api/friends", s.handleFriendsOverview)
	mux.HandleFunc("GET /api/friends/search", s.handleFriendsSearch)
	mux.HandleFunc("POST /api/friends/requests", s.handleSendFriendRequest)
	mux.HandleFunc("POST /api/friends/requests/{id}/respond", s.handleRespondFriendRequest)
	mux.HandleFunc("DELETE /api/friends/requests/{id}", s.handleCancelFriendRequest)
	mux.HandleFunc("PATCH /api/friends/{friendId}", s.handleUpdateFriendRemark)
	mux.HandleFunc("DELETE /api/friends/{friendId}", s.handleRemoveFriend)
	mux.HandleFunc("GET /api/friends/{friendId}/messages", s.handleFriendsListMessages)
	mux.HandleFunc("POST /api/friends/{friendId}/messages", s.handleFriendsSendMessage)
	mux.HandleFunc("GET /api/notifications", s.handleNotificationsList)
	mux.HandleFunc("POST /api/notifications/read", s.handleNotificationsMarkRead)
	mux.HandleFunc("DELETE /api/notifications", s.handleNotificationsClear)

	// 1-on-1 Teaching System
	mux.HandleFunc("GET /api/teaching/courses", s.handleTeachingListCourses)
	mux.HandleFunc("POST /api/teaching/courses", s.handleTeachingCreateCourse)
	mux.HandleFunc("GET /api/teaching/courses/{id}", s.handleTeachingGetCourse)
	mux.HandleFunc("PUT /api/teaching/courses/{id}", s.handleTeachingUpdateCourse)
	mux.HandleFunc("DELETE /api/teaching/courses/{id}", s.handleTeachingDeleteCourse)
	mux.HandleFunc("POST /api/teaching/courses/{id}/lessons", s.handleTeachingUpsertLesson)
	mux.HandleFunc("DELETE /api/teaching/courses/{id}/lessons/{lessonId}", s.handleTeachingDeleteLesson)
	mux.HandleFunc("POST /api/teaching/courses/{id}/generate-plan", s.handleTeachingGeneratePlan)
	mux.HandleFunc("POST /api/teaching/courses/{id}/resources", s.handleTeachingAddResource)
	mux.HandleFunc("DELETE /api/teaching/courses/{id}/resources/{resId}", s.handleTeachingDeleteResource)
	mux.HandleFunc("POST /api/teaching/courses/{id}/messages", s.handleTeachingPostMessage)
	mux.HandleFunc("POST /api/teaching/courses/{id}/ai-turn", s.handleTeachingAITurn)
	mux.HandleFunc("POST /api/teaching/courses/{id}/ai-turn/stream", s.handleTeachingAITurnStream)
	mux.HandleFunc("POST /api/teaching/courses/{id}/quiz-callback", s.handleTeachingQuizCallback)
	mux.HandleFunc("POST /api/teaching/courses/{id}/export-book", s.handleTeachingExportBook)
	mux.HandleFunc("POST /api/teaching/courses/{id}/books", s.handleTeachingUpsertBook)
	mux.HandleFunc("DELETE /api/teaching/courses/{id}/books/{bookId}", s.handleTeachingDeleteBook)
	mux.HandleFunc("POST /api/teaching/courses/{id}/docs", s.handleTeachingUpsertDoc)
	mux.HandleFunc("GET /api/teaching/courses/{id}/docs/{docId}", s.handleTeachingGetDoc)
	mux.HandleFunc("DELETE /api/teaching/courses/{id}/docs/{docId}", s.handleTeachingDeleteDoc)
	mux.HandleFunc("POST /api/teaching/courses/{id}/report", s.handleTeachingReportToCoordinator)

	// Multi-Friend & Multi-AI Collaborative Authoring
	mux.HandleFunc("GET /api/collab/projects", s.handleCollabListProjects)
	mux.HandleFunc("POST /api/collab/projects", s.handleCollabCreateProject)
	mux.HandleFunc("GET /api/collab/projects/{id}", s.handleCollabGetProject)
	mux.HandleFunc("POST /api/collab/projects/{id}/invite", s.handleCollabInviteMember)
	mux.HandleFunc("POST /api/collab/projects/{id}/respond", s.handleCollabRespondInvite)
	mux.HandleFunc("PATCH /api/collab/projects/{id}/members/{userId}", s.handleCollabUpdateMember)
	mux.HandleFunc("POST /api/collab/projects/{id}/lock", s.handleCollabLock)
	mux.HandleFunc("POST /api/collab/projects/{id}/docs/save", s.handleCollabSaveDoc)
	mux.HandleFunc("POST /api/collab/projects/{id}/chapters", s.handleCollabCreateChapter)
	mux.HandleFunc("POST /api/collab/projects/{id}/proposals", s.handleCollabCreateProposal)
	mux.HandleFunc("POST /api/collab/projects/{id}/proposals/{propId}/resolve", s.handleCollabResolveProposal)
	mux.HandleFunc("POST /api/collab/projects/{id}/comments", s.handleCollabAddComment)
	mux.HandleFunc("POST /api/collab/projects/{id}/comments/{commentId}/resolve", s.handleCollabResolveComment)
	mux.HandleFunc("POST /api/collab/projects/{id}/messages", s.handleCollabPostMessage)
	mux.HandleFunc("POST /api/collab/projects/{id}/ai-turn", s.handleCollabAITurn)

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

	return corsMiddleware(panicRecoveryMiddleware(s.authMiddleware(mux)))
}

func panicRecoveryMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("[Logos PANIC] %s %s recovered: %v\n%s", r.Method, r.URL.Path, rec, string(debug.Stack()))
				writeErr(w, http.StatusInternalServerError, "服务器处理请求时发生异常，已自动保护恢复")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Caller, X-Client-ID, X-Share-API-Token, X-API-Key, X-Holos-Callback-Token, X-Holos-Actor-Id, X-Holos-Actor-Name")
		w.Header().Set("Access-Control-Expose-Headers", "Content-Length, Content-Disposition")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func sanitizeClientHeaderID(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	var out strings.Builder
	for _, r := range raw {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '-' || r == '_' {
			out.WriteRune(r)
			if out.Len() >= 48 {
				break
			}
		}
	}
	return out.String()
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

// workspaceOwner returns the authenticated cloud user ID if present, otherwise a client-scoped workspace ID
// so unauthenticated Desktop/Android/Web users can chat, convert, search, and render via the unified server.
func (s *Server) workspaceOwner(r *http.Request) string {
	if uid := auth.UserIDFromContext(r.Context()); uid != "" {
		return uid
	}
	if cid := sanitizeClientHeaderID(r.Header.Get("X-Client-ID")); cid != "" {
		return "client_" + cid
	}
	if cid := sanitizeClientHeaderID(r.URL.Query().Get("client_id")); cid != "" {
		return "client_" + cid
	}
	return ""
}

func (s *Server) withWorkspaceOwner(r *http.Request) (*http.Request, string) {
	eff := s.workspaceOwner(r)
	if eff != "" && auth.UserIDFromContext(r.Context()) == "" {
		r = r.WithContext(auth.WithUserID(r.Context(), eff))
	}
	return r, eff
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
	if le, ok := locks.AsLockedError(err); ok {
		writeJSON(w, http.StatusLocked, map[string]any{
			"ok":     false,
			"locked": true,
			"error":  le.Error(),
			"lock":   le,
		})
		return
	}
	if errors.Is(err, locks.ErrInvalidPassword) || errors.Is(err, locks.ErrShareLockedForbidden) {
		writeErr(w, http.StatusForbidden, err.Error())
		return
	}
	if errors.Is(err, locks.ErrEmptyPassword) {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if errors.Is(err, kb.ErrArchived) {
		writeErr(w, http.StatusForbidden, err.Error())
		return
	}
	if errors.Is(err, kb.ErrInvalidResumeDoc) {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if errors.Is(err, auth.ErrQuotaExceeded) || strings.Contains(err.Error(), "64 MB") || strings.Contains(err.Error(), "配额") || strings.Contains(err.Error(), "quota exceeded") {
		writeErr(w, http.StatusRequestEntityTooLarge, err.Error())
		return
	}
	writeErr(w, fallbackStatus, err.Error())
}

// --- Auth Endpoints (Holos Unified SSO) ---

func (s *Server) handleHolosConfig(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{
		"ok":     true,
		"config": s.authSvc.HolosConfig(),
	})
}

func (s *Server) handleHolosExchange(w http.ResponseWriter, r *http.Request) {
	var in auth.HolosExchangeInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	user, token, isNew, err := s.authSvc.ExchangeHolosCode(r.Context(), in)
	if err != nil {
		s.auditLog(r, audit.LevelWarn, "auth", "", "holos_exchange_error", "Holos SSO 授权登录失败", err.Error())
		writeErr(w, 401, err.Error())
		return
	}
	s.kbMgr.SeedCloudUserIfEmpty(user.ID)
	user.UsedBytes = s.authSvc.CalcUsedBytes(user.ID)
	if s.holosCtrl != nil && strings.TrimSpace(user.HolosSub) != "" {
		acct := s.BuildUserAccountSummary(user)
		sub := strings.TrimSpace(user.HolosSub)
		parentCtx := s.bgCtx
		if parentCtx == nil {
			parentCtx = context.Background()
		}
		go func() {
			pCtx, cancel := context.WithTimeout(parentCtx, 5*time.Second)
			defer cancel()
			_ = s.holosCtrl.PushUserAccount(pCtx, sub, acct)
		}()
	}
	s.auditLog(r, audit.LevelInfo, "auth", user.ID, "holos_login", fmt.Sprintf("用户 %s 通过 Holos SSO 登录 (client=%s, new=%v)", firstNonEmpty(user.DisplayName, user.Username, user.Email, user.ID), in.ClientType, isNew), fmt.Sprintf("email=%s", user.Email))
	status := 200
	if isNew {
		status = 201
	}
	writeJSON(w, status, map[string]any{"ok": true, "token": token, "user": user})
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if uid := auth.UserIDFromContext(r.Context()); uid != "" {
		s.authSvc.LogoutHolosSession(r.Context(), uid)
		s.auditLog(r, audit.LevelInfo, "auth", uid, "logout", "用户退出登录", "")
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleDeprecatedLocalAuth(w http.ResponseWriter, r *http.Request) {
	writeErr(w, http.StatusGone, "本地邮箱登录与注册已下线，请更新客户端或点击「通过 Holos 统一登录」")
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	if err := s.authSvc.ValidateHolosSession(r.Context(), uid); err != nil {
		writeErr(w, 401, err.Error())
		return
	}
	_ = s.authSvc.RecordLoginDay(uid)
	_, _, _, _ = s.authSvc.ResolveHolosAdminStatus(r.Context(), uid)
	user, err := s.authSvc.GetUser(uid)
	if err != nil {
		writeErr(w, 401, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "user": user})
}

func (s *Server) handleGetStorage(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	ov, err := s.authSvc.GetStorageOverview(uid)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "storage": ov})
}

func (s *Server) handleStorageMkdir(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	var body struct {
		Scope string `json:"scope"`
		Path  string `json:"path"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.authSvc.CreateUserDir(uid, body.Scope, body.Path); err != nil {
		writeKBError(w, 400, err)
		return
	}
	ov, err := s.authSvc.GetStorageOverview(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "storage": ov})
}

func (s *Server) handleStorageUpload(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	if err := r.ParseMultipartForm(32 << 20); err != nil {
		writeErr(w, 400, "文件解析失败: "+err.Error())
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeErr(w, 400, "缺少 file 字段: "+err.Error())
		return
	}
	defer file.Close()

	if err := s.authSvc.CheckQuota(uid, header.Size); err != nil {
		writeKBError(w, 413, err)
		return
	}
	maxRead := auth.DefaultQuotaBytes
	if u, uErr := s.authSvc.GetUser(uid); uErr == nil {
		if u.QuotaUnlimited {
			maxRead = 256 << 20 // Safe per-request ceiling for unlimited admins
		} else if u.QuotaBytes > 0 {
			maxRead = u.QuotaBytes
		}
	}
	raw, err := io.ReadAll(io.LimitReader(file, maxRead+1))
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	if int64(len(raw)) > maxRead {
		writeKBError(w, 413, auth.ErrQuotaExceeded)
		return
	}
	scope := strings.TrimSpace(r.FormValue("scope"))
	if scope == "" {
		scope = "uploads"
	}
	dir := strings.TrimSpace(r.FormValue("dir"))
	relPath, err := s.authSvc.SaveUserUploadedFile(uid, scope, dir, header.Filename, raw)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	ov, err := s.authSvc.GetStorageOverview(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "rel_path": relPath, "storage": ov})
}

func (s *Server) handleStorageMove(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	var body struct {
		Scope      string `json:"scope"`
		Path       string `json:"path"`
		NewScope   string `json:"new_scope"`
		NewPath    string `json:"new_path"`
		RenameOnly bool   `json:"rename_only"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if body.RenameOnly {
		dstScope := strings.TrimSpace(body.NewScope)
		if dstScope != "" && !strings.EqualFold(dstScope, strings.TrimSpace(body.Scope)) {
			writeErr(w, 400, "重命名只能修改名称，不能跨目录移动")
			return
		}
		if strings.Contains(body.NewPath, "\\") {
			writeErr(w, 400, "重命名不能包含路径分隔符")
			return
		}
		srcClean := strings.Trim(strings.ReplaceAll(strings.TrimSpace(body.Path), "\\", "/"), "/")
		dstClean := strings.Trim(strings.TrimSpace(body.NewPath), "/")
		srcDir := path.Dir(srcClean)
		var dstBase string
		if srcDir == "." {
			dstBase = dstClean
			if dstBase == "" || strings.Contains(dstBase, "/") {
				writeErr(w, 400, "重命名只能修改名称，不能修改路径（请使用移动功能）")
				return
			}
		} else {
			prefix := srcDir + "/"
			if !strings.HasPrefix(dstClean, prefix) {
				writeErr(w, 400, "重命名只能修改名称，不能修改路径（请使用移动功能）")
				return
			}
			dstBase = strings.TrimPrefix(dstClean, prefix)
			if dstBase == "" || strings.Contains(dstBase, "/") {
				writeErr(w, 400, "重命名只能修改名称，不能修改路径（请使用移动功能）")
				return
			}
		}
		if dstBase == "." || dstBase == ".." {
			writeErr(w, 400, "无效的文件或文件夹名称")
			return
		}
	}
	if err := s.authSvc.RenameOrMoveUserFile(uid, body.Scope, body.Path, body.NewScope, body.NewPath); err != nil {
		writeKBError(w, 400, err)
		return
	}
	ov, err := s.authSvc.GetStorageOverview(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "storage": ov})
}

func (s *Server) handleStorageDelete(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	scope := r.URL.Query().Get("scope")
	rel := r.URL.Query().Get("path")
	if scope == "" || rel == "" {
		var body struct {
			Scope string `json:"scope"`
			Path  string `json:"path"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		if scope == "" {
			scope = body.Scope
		}
		if rel == "" {
			rel = body.Path
		}
	}
	if err := s.authSvc.DeleteUserFile(uid, scope, rel); err != nil {
		writeKBError(w, 400, err)
		return
	}
	ov, err := s.authSvc.GetStorageOverview(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "storage": ov})
}

func (s *Server) handleStorageClear(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	scope := r.URL.Query().Get("scope")
	if scope == "" {
		var body struct {
			Scope string `json:"scope"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		scope = body.Scope
	}
	removed, freed, err := s.authSvc.ClearUserScope(uid, scope)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	ov, err := s.authSvc.GetStorageOverview(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{
		"ok":            true,
		"removed_count": removed,
		"freed_bytes":   freed,
		"storage":       ov,
	})
}

func (s *Server) handleStorageDownload(w http.ResponseWriter, r *http.Request) {
	r, uid := s.withWorkspaceOwner(r)
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	scope := r.URL.Query().Get("scope")
	rel := r.URL.Query().Get("path")
	absPath, fname, err := s.authSvc.ResolveUserFilePath(uid, scope, rel)
	if err != nil {
		writeKBError(w, 404, err)
		return
	}
	if ct := mime.TypeByExtension(strings.ToLower(filepath.Ext(fname))); ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	if r.URL.Query().Get("download") == "1" {
		w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename*=UTF-8''%s", url.PathEscape(fname)))
	} else {
		w.Header().Set("Content-Disposition", fmt.Sprintf("inline; filename*=UTF-8''%s", url.PathEscape(fname)))
	}
	http.ServeFile(w, r, absPath)
}

func (s *Server) handleFilesPreview(w http.ResponseWriter, r *http.Request) {
	r, uid := s.withWorkspaceOwner(r)
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	var body struct {
		Scope       string `json:"scope"`
		Path        string `json:"path"`
		ArtifactURL string `json:"artifact_url"`
		FileBase64  string `json:"file_base64"`
		Filename    string `json:"filename"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}

	var absPath, fname, cleanupPath string
	defer func() {
		if cleanupPath != "" {
			_ = os.Remove(cleanupPath)
		}
	}()

	if strings.TrimSpace(body.Scope) != "" && strings.TrimSpace(body.Path) != "" {
		p, n, err := s.authSvc.ResolveUserFilePath(uid, body.Scope, body.Path)
		if err != nil {
			writeKBError(w, 404, err)
			return
		}
		absPath, fname = p, n
	} else if strings.TrimSpace(body.ArtifactURL) != "" {
		resolved := tools.ResolveTenantFilePath(s.cfg, nil, uid, "", body.ArtifactURL)
		if resolved == "" {
			writeErr(w, 404, "未找到对应产物文件")
			return
		}
		if s.authSvc != nil && s.authSvc.LockManager() != nil {
			_, uploadsDir, artifactsDir := s.cfg.UserDirs(uid)
			if lErr := s.authSvc.LockManager().CheckUserFSPathUnlocked(uploadsDir, artifactsDir, uid, resolved); lErr != nil {
				writeKBError(w, http.StatusLocked, lErr)
				return
			}
		}
		absPath = resolved
		fname = filepath.Base(resolved)
	} else if strings.TrimSpace(body.FileBase64) != "" {
		rawB64 := body.FileBase64
		if idx := strings.Index(rawB64, ","); idx >= 0 {
			rawB64 = rawB64[idx+1:]
		}
		rawBytes, err := base64.StdEncoding.DecodeString(strings.TrimSpace(rawB64))
		if err != nil {
			rawBytes, err = base64.RawStdEncoding.DecodeString(strings.TrimSpace(rawB64))
		}
		if err != nil {
			writeErr(w, 400, "无效的文件 Base64 数据")
			return
		}
		cleanName := filepath.Base(strings.TrimSpace(body.Filename))
		if cleanName == "" || cleanName == "." {
			cleanName = "preview.bin"
		}
		tmpF, err := os.CreateTemp("", "logos_prev_*"+filepath.Ext(cleanName))
		if err != nil {
			writeErr(w, 500, err.Error())
			return
		}
		_, wErr := tmpF.Write(rawBytes)
		_ = tmpF.Close()
		if wErr != nil {
			_ = os.Remove(tmpF.Name())
			writeErr(w, 500, wErr.Error())
			return
		}
		cleanupPath = tmpF.Name()
		absPath = tmpF.Name()
		fname = cleanName
	} else {
		writeErr(w, 400, "缺少文件定位参数")
		return
	}

	if strings.TrimSpace(body.Filename) != "" {
		fname = filepath.Base(strings.TrimSpace(body.Filename))
	}
	ext := strings.ToLower(filepath.Ext(fname))
	if ext == "" {
		ext = strings.ToLower(filepath.Ext(absPath))
	}
	st, err := os.Stat(absPath)
	if err != nil || st.IsDir() {
		writeErr(w, 404, "文件不存在")
		return
	}

	switch ext {
	case ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".rtf", ".odt":
		rawParams, _ := json.Marshal(map[string]any{
			"file_path":        absPath,
			"mode":             "fast",
			"convert_diagrams": false,
		})
		res, execErr := s.registry.Execute(r.Context(), "user", clientIPFromReq(r), "doc_convert", json.RawMessage(rawParams))
		if execErr != nil {
			if _, isLock := locks.AsLockedError(execErr); isLock {
				writeKBError(w, http.StatusLocked, execErr)
				return
			}
			writeErr(w, 500, "文档解析预览失败: "+execErr.Error())
			return
		}
		writeJSON(w, 200, map[string]any{
			"ok":         true,
			"kind":       "markdown",
			"filename":   fname,
			"markdown":   res.MarkdownSnippet,
			"summary":    res.Summary,
			"size_bytes": st.Size(),
		})
	case ".md", ".markdown", ".txt", ".csv", ".json", ".log", ".yaml", ".yml", ".xml", ".tex", ".py", ".go", ".ts", ".tsx", ".js", ".jsx", ".css", ".html", ".sh", ".sql":
		const maxTextBytes = 2 * 1024 * 1024
		f, fErr := os.Open(absPath)
		if fErr != nil {
			writeErr(w, 500, fErr.Error())
			return
		}
		raw, _ := io.ReadAll(io.LimitReader(f, maxTextBytes+1))
		_ = f.Close()
		truncated := len(raw) > maxTextBytes
		if truncated {
			raw = raw[:maxTextBytes]
		}
		kind := "text"
		if ext == ".md" || ext == ".markdown" {
			kind = "markdown"
		}
		writeJSON(w, 200, map[string]any{
			"ok":         true,
			"kind":       kind,
			"filename":   fname,
			"content":    string(raw),
			"truncated":  truncated,
			"size_bytes": st.Size(),
		})
	default:
		writeJSON(w, 200, map[string]any{
			"ok":         true,
			"kind":       "binary",
			"filename":   fname,
			"mime_type":  mime.TypeByExtension(ext),
			"size_bytes": st.Size(),
		})
	}
}

func (s *Server) handleStoragePruneVersions(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	var body struct {
		DocID string `json:"doc_id"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	removed, freed, err := s.authSvc.PruneUserVersions(uid, body.DocID)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	ov, err := s.authSvc.GetStorageOverview(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{
		"ok":            true,
		"removed_count": removed,
		"freed_bytes":   freed,
		"storage":       ov,
	})
}

type securityPasswordRequest struct {
	TargetType      string `json:"target_type"` // doc | book | vault
	TargetID        string `json:"target_id"`
	Scope           string `json:"scope"`
	Path            string `json:"path"`
	Password        string `json:"password"`
	CurrentPassword string `json:"current_password"`
}

func (s *Server) handleSecurityLock(w http.ResponseWriter, r *http.Request) {
	var body securityPasswordRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	targetType := strings.ToLower(strings.TrimSpace(body.TargetType))
	switch targetType {
	case locks.TargetCollection:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		col, err := s.kbMgr.SetCollectionPasswordFor(uid, body.TargetID, body.Password, body.CurrentPassword)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		s.auditLog(r, audit.LevelInfo, "security", uid, "collection_lock", fmt.Sprintf("设置合集密码《%s》", col.Title), "collection_id="+col.ID)
		writeJSON(w, 200, map[string]any{"ok": true, "collection": col})
	case locks.TargetBook:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		book, err := s.kbMgr.SetBookPasswordFor(uid, body.TargetID, body.Password, body.CurrentPassword)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		s.auditLog(r, audit.LevelInfo, "security", uid, "book_lock", fmt.Sprintf("设置书籍密码《%s》", book.Title), "book_id="+book.ID)
		writeJSON(w, 200, map[string]any{"ok": true, "book": book})
	case locks.TargetDoc:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		doc, err := s.kbMgr.SetDocPasswordFor(uid, body.TargetID, body.Password, body.CurrentPassword)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		s.auditLog(r, audit.LevelInfo, "security", uid, "doc_lock", fmt.Sprintf("设置文档密码《%s》", doc.Title), "doc_id="+doc.ID)
		writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
	case locks.TargetVault:
		uid := auth.UserIDFromContext(r.Context())
		if uid == "" {
			writeErr(w, 401, auth.ErrUnauthorized.Error())
			return
		}
		if err := s.authSvc.LockManager().SetVaultLock(uid, body.Scope, body.Path, body.Password, body.CurrentPassword); err != nil {
			writeKBError(w, 400, err)
			return
		}
		ov, _ := s.authSvc.GetStorageOverview(uid)
		s.auditLog(r, audit.LevelInfo, "security", uid, "vault_lock", fmt.Sprintf("加密资源仓条目 %s:%s", body.Scope, body.Path), "")
		writeJSON(w, 200, map[string]any{"ok": true, "storage": ov})
	default:
		writeErr(w, 400, "无效的 target_type（支持 doc | book | vault）")
	}
}

func (s *Server) handleSecurityUnlock(w http.ResponseWriter, r *http.Request) {
	var body securityPasswordRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	targetType := strings.ToLower(strings.TrimSpace(body.TargetType))
	switch targetType {
	case locks.TargetCollection:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		col, until, err := s.kbMgr.UnlockCollectionFor(uid, body.TargetID, body.Password)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "collection": col, "unlocked_until": until})
	case locks.TargetBook:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		book, until, err := s.kbMgr.UnlockBookFor(uid, body.TargetID, body.Password)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "book": book, "unlocked_until": until})
	case locks.TargetDoc:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		doc, until, err := s.kbMgr.UnlockDocFor(uid, body.TargetID, body.Password)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "doc": doc, "unlocked_until": until})
	case locks.TargetVault:
		uid := auth.UserIDFromContext(r.Context())
		if uid == "" {
			writeErr(w, 401, auth.ErrUnauthorized.Error())
			return
		}
		until, err := s.authSvc.LockManager().UnlockVault(uid, body.Scope, body.Path, body.Password)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		ov, _ := s.authSvc.GetStorageOverview(uid)
		writeJSON(w, 200, map[string]any{"ok": true, "unlocked_until": until, "storage": ov})
	default:
		writeErr(w, 400, "无效的 target_type（支持 doc | book | vault）")
	}
}

func (s *Server) handleSecurityRemovePassword(w http.ResponseWriter, r *http.Request) {
	var body securityPasswordRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	targetType := strings.ToLower(strings.TrimSpace(body.TargetType))
	switch targetType {
	case locks.TargetCollection:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		col, err := s.kbMgr.RemoveCollectionPasswordFor(uid, body.TargetID, body.Password)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		s.auditLog(r, audit.LevelInfo, "security", uid, "collection_unlock_remove", fmt.Sprintf("移除合集密码《%s》", col.Title), "collection_id="+col.ID)
		writeJSON(w, 200, map[string]any{"ok": true, "collection": col})
	case locks.TargetBook:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		book, err := s.kbMgr.RemoveBookPasswordFor(uid, body.TargetID, body.Password)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		s.auditLog(r, audit.LevelInfo, "security", uid, "book_unlock_remove", fmt.Sprintf("移除书籍密码《%s》", book.Title), "book_id="+book.ID)
		writeJSON(w, 200, map[string]any{"ok": true, "book": book})
	case locks.TargetDoc:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		doc, err := s.kbMgr.RemoveDocPasswordFor(uid, body.TargetID, body.Password)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		s.auditLog(r, audit.LevelInfo, "security", uid, "doc_unlock_remove", fmt.Sprintf("移除文档密码《%s》", doc.Title), "doc_id="+doc.ID)
		writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
	case locks.TargetVault:
		uid := auth.UserIDFromContext(r.Context())
		if uid == "" {
			writeErr(w, 401, auth.ErrUnauthorized.Error())
			return
		}
		if err := s.authSvc.LockManager().RemoveVaultLock(uid, body.Scope, body.Path, body.Password); err != nil {
			writeKBError(w, 400, err)
			return
		}
		ov, _ := s.authSvc.GetStorageOverview(uid)
		s.auditLog(r, audit.LevelInfo, "security", uid, "vault_unlock_remove", fmt.Sprintf("移除资源仓密码 %s:%s", body.Scope, body.Path), "")
		writeJSON(w, 200, map[string]any{"ok": true, "storage": ov})
	default:
		writeErr(w, 400, "无效的 target_type（支持 doc | book | vault）")
	}
}

func (s *Server) handleSecurityRelock(w http.ResponseWriter, r *http.Request) {
	var body securityPasswordRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	targetType := strings.ToLower(strings.TrimSpace(body.TargetType))
	switch targetType {
	case locks.TargetCollection:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		col, err := s.kbMgr.RelockCollectionFor(uid, body.TargetID)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "collection": col})
	case locks.TargetBook:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		book, err := s.kbMgr.RelockBookFor(uid, body.TargetID)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "book": book})
	case locks.TargetDoc:
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		doc, err := s.kbMgr.RelockDocFor(uid, body.TargetID)
		if err != nil {
			writeKBError(w, 400, err)
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
	case locks.TargetVault:
		uid := auth.UserIDFromContext(r.Context())
		if uid == "" {
			writeErr(w, 401, auth.ErrUnauthorized.Error())
			return
		}
		s.authSvc.LockManager().RelockVault(uid, body.Scope, body.Path)
		ov, _ := s.authSvc.GetStorageOverview(uid)
		writeJSON(w, 200, map[string]any{"ok": true, "storage": ov})
	default:
		writeErr(w, 400, "无效的 target_type（支持 doc | book | vault）")
	}
}

// --- System Endpoints ---

func (s *Server) handleStatus(w http.ResponseWriter, r *http.Request) {
	pub := s.cfg.Public()
	snap := s.cfg.Snapshot()
	uid := auth.UserIDFromContext(r.Context())
	docs, _ := s.kbMgr.ListFor(uid)
	books, _ := s.kbMgr.ListBooksFor(uid)
	pending, _ := s.kbMgr.ListProposalsFor(uid, "pending")
	var maint any
	if s.opsCtrl != nil {
		maint = s.opsCtrl.Snapshot()
	}
	writeJSON(w, 200, map[string]any{
		"ok":                true,
		"app":               "Logos",
		"version":           CurrentAppVersion,
		"cloud_mode":        snap.CloudMode,
		"smtp_configured":   snap.SMTPAddr != "",
		"goroutines":        runtime.NumGoroutine(),
		"python_worker_up":  s.pyWorker.Healthy(r.Context()),
		"doc_count":         len(docs),
		"book_count":        len(books),
		"pending_proposals": len(pending),
		"vault_dir":         snap.VaultDir,
		"maintenance":       maint,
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

func (s *Server) handleSystemMaintenance(w http.ResponseWriter, r *http.Request) {
	if s.opsCtrl == nil {
		writeJSON(w, 200, map[string]any{"ok": true, "state": "normal", "server_version": CurrentAppVersion})
		return
	}
	st := s.opsCtrl.Snapshot()
	writeJSON(w, 200, map[string]any{
		"ok":               true,
		"state":            st.State,
		"message":          st.Message,
		"started_at":       st.StartedAt,
		"estimated_sec":    st.EstimatedSec,
		"active_ai_runs":   st.ActiveAIRuns,
		"active_tool_jobs": st.ActiveToolJobs,
		"server_version":   st.ServerVersion,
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

func (s *Server) handleGetUserSettings(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" || strings.HasPrefix(uid, "client_") {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	us, err := s.authSvc.GetUserSettings(uid)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "settings": us})
}

func (s *Server) handleUpdateUserSettings(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" || strings.HasPrefix(uid, "client_") {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	var in auth.UserSettingsUpdate
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	us, err := s.authSvc.UpdateUserSettings(uid, in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if in.Prefs != nil {
		keys := make([]string, 0, len(in.Prefs))
		for k := range in.Prefs {
			keys = append(keys, k)
		}
		s.publishUsers("user_settings_updated", []string{uid}, map[string]any{"user_id": uid, "keys": keys})
	}
	writeJSON(w, 200, map[string]any{"ok": true, "settings": us, "config": s.authSvc.GetEffectivePublicConfig(uid)})
}

func (s *Server) handleGetConfig(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if uid != "" && !strings.HasPrefix(uid, "client_") {
		writeJSON(w, 200, map[string]any{"ok": true, "config": s.authSvc.GetEffectivePublicConfig(uid)})
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "config": s.cfg.Public()})
}

func (s *Server) handleUpdateConfig(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	if s.cfg.Snapshot().CloudMode {
		// Multi-tenant cloud instances save per-account settings in encrypted SQLite user_settings.
		if uid == "" || strings.HasPrefix(uid, "client_") {
			writeJSON(w, 200, map[string]any{"ok": true, "config": s.cfg.Public()})
			return
		}
		var in auth.UserSettingsUpdate
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			writeErr(w, 400, err.Error())
			return
		}
		if _, err := s.authSvc.UpdateUserSettings(uid, in); err != nil {
			writeErr(w, 400, err.Error())
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "config": s.authSvc.GetEffectivePublicConfig(uid)})
		return
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	var payload config.UpdatePayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.cfg.Update(payload); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	if uid != "" && !strings.HasPrefix(uid, "client_") {
		var in auth.UserSettingsUpdate
		if json.Unmarshal(raw, &in) == nil {
			_, _ = s.authSvc.UpdateUserSettings(uid, in)
		}
		writeJSON(w, 200, map[string]any{"ok": true, "config": s.authSvc.GetEffectivePublicConfig(uid)})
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
	w.Header().Set("X-Accel-Buffering", "no")

	uid := s.workspaceOwner(r)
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
					Type string `json:"type"`
					Data struct {
						OwnerID     string   `json:"owner_id"`
						UserID      string   `json:"user_id"`
						TargetUsers []string `json:"target_users"`
						All         bool     `json:"all"`
						Public      bool     `json:"public"`
					} `json:"data"`
				}
				if json.Unmarshal(msg, &env) == nil {
					if len(env.Data.TargetUsers) > 0 {
						matched := false
						for _, tu := range env.Data.TargetUsers {
							if tu != "" && tu == uid {
								matched = true
								break
							}
						}
						if !matched {
							continue
						}
					} else if env.Type == "server_maintenance" || env.Type == "tools_updated" || env.Type == "engines_updated" || env.Data.All {
						// Global broadcast to all connected clients
					} else if env.Type == "share_updated" {
						if !env.Data.Public && env.Data.OwnerID != "" && env.Data.OwnerID != uid {
							continue
						}
					} else if env.Type == "quota_updated" {
						if !env.Data.All && env.Data.UserID != "" && env.Data.UserID != uid && env.Data.OwnerID != uid {
							continue
						}
					} else if env.Data.OwnerID != uid {
						continue
					}
				}
			}
			_, _ = fmt.Fprintf(w, "data: %s\n\n", string(msg))
			flusher.Flush()
		}
	}
}

// --- Updates (#13) & Models Discovery (#15) ---

type releaseAssetInfo struct {
	Version   string `json:"version"`
	Filename  string `json:"filename"`
	URL       string `json:"url"`
	SizeBytes int64  `json:"size_bytes"`
	UpdatedAt string `json:"updated_at"`
}

func compareSemver(a, b string) int {
	pa := strings.Split(strings.TrimPrefix(strings.ToLower(a), "v"), ".")
	pb := strings.Split(strings.TrimPrefix(strings.ToLower(b), "v"), ".")
	for i := 0; i < 3; i++ {
		var va, vb int
		if i < len(pa) {
			_, _ = fmt.Sscanf(pa[i], "%d", &va)
		}
		if i < len(pb) {
			_, _ = fmt.Sscanf(pb[i], "%d", &vb)
		}
		if va != vb {
			if va > vb {
				return 1
			}
			return -1
		}
	}
	return 0
}

// PruneOldDownloads keeps strictly ONLY the single latest Windows installer and Android APK in downloadsDir (#13).
func PruneOldDownloads(downloadsDir string) {
	if downloadsDir == "" {
		return
	}
	entries, err := os.ReadDir(downloadsDir)
	if err != nil {
		return
	}
	type item struct {
		name  string
		ver   string
		mtime time.Time
	}
	var wins, apks, portables []item
	for _, ent := range entries {
		if ent.IsDir() {
			continue
		}
		n := ent.Name()
		info, iErr := ent.Info()
		if iErr != nil {
			continue
		}
		if strings.HasPrefix(n, "Logos-Portable-v") && strings.HasSuffix(strings.ToLower(n), ".exe") {
			ver := n[len("Logos-Portable-v") : len(n)-len(".exe")]
			portables = append(portables, item{name: n, ver: ver, mtime: info.ModTime()})
		} else if strings.HasPrefix(n, "Logos-v") && strings.HasSuffix(strings.ToLower(n), "-setup.exe") {
			ver := strings.TrimSuffix(strings.TrimPrefix(n, "Logos-v"), "-Setup.exe")
			ver = strings.TrimSuffix(ver, "-setup.exe")
			wins = append(wins, item{name: n, ver: ver, mtime: info.ModTime()})
		} else if strings.HasPrefix(n, "Logos-Setup-") && strings.HasSuffix(strings.ToLower(n), ".exe") {
			ver := strings.TrimSuffix(strings.TrimPrefix(n, "Logos-Setup-"), ".exe")
			wins = append(wins, item{name: n, ver: ver, mtime: info.ModTime()})
		} else if strings.HasPrefix(n, "Logos-v") && strings.HasSuffix(strings.ToLower(n), ".apk") {
			ver := strings.TrimSuffix(strings.TrimPrefix(n, "Logos-v"), ".apk")
			apks = append(apks, item{name: n, ver: ver, mtime: info.ModTime()})
		}
	}
	pruneList := func(list []item) {
		if len(list) <= 1 {
			return
		}
		for i := 0; i < len(list); i++ {
			for j := i + 1; j < len(list); j++ {
				cmp := compareSemver(list[j].ver, list[i].ver)
				if cmp > 0 || (cmp == 0 && list[j].mtime.After(list[i].mtime)) {
					list[i], list[j] = list[j], list[i]
				}
			}
		}
		for _, old := range list[1:] {
			_ = os.Remove(filepath.Join(downloadsDir, old.name))
		}
	}
	pruneList(wins)
	pruneList(apks)
	pruneList(portables)
}

func findLatestAsset(downloadsDir, prefix, ext string) *releaseAssetInfo {
	entries, err := os.ReadDir(downloadsDir)
	if err != nil {
		return nil
	}
	var best *releaseAssetInfo
	lowPrefix := strings.ToLower(prefix)
	lowExt := strings.ToLower(ext)
	for _, ent := range entries {
		if ent.IsDir() {
			continue
		}
		n := ent.Name()
		lowN := strings.ToLower(n)
		if !strings.HasPrefix(lowN, lowPrefix) || !strings.HasSuffix(lowN, lowExt) {
			continue
		}
		info, iErr := ent.Info()
		if iErr != nil {
			continue
		}
		ver := strings.TrimSpace(n[len(prefix) : len(n)-len(ext)])
		cand := &releaseAssetInfo{
			Version:   ver,
			Filename:  n,
			URL:       "https://logos.lmliheng.work/downloads/" + n,
			SizeBytes: info.Size(),
			UpdatedAt: info.ModTime().UTC().Format(time.RFC3339),
		}
		if best == nil || compareSemver(cand.Version, best.Version) > 0 {
			best = cand
		}
	}
	return best
}

func (s *Server) handleSystemUpdate(w http.ResponseWriter, r *http.Request) {
	dlDir := s.cfg.Snapshot().DownloadsDir
	PruneOldDownloads(dlDir)
	win := findLatestAsset(dlDir, "Logos-v", "-Setup.exe")
	if win == nil {
		win = findLatestAsset(dlDir, "Logos-Setup-", ".exe")
	}
	apk := findLatestAsset(dlDir, "Logos-v", ".apk")
	portable := findLatestAsset(dlDir, "Logos-Portable-v", ".exe")
	latestVer := CurrentAppVersion
	if win != nil && compareSemver(win.Version, latestVer) > 0 {
		latestVer = win.Version
	}
	if apk != nil && compareSemver(apk.Version, latestVer) > 0 {
		latestVer = apk.Version
	}
	portableVer := "1.7.7"
	if portable != nil && strings.TrimSpace(portable.Version) != "" {
		portableVer = portable.Version
	}
	writeJSON(w, 200, map[string]any{
		"ok":                      true,
		"latest_version":          latestVer,
		"portable_latest_version": portableVer,
		"server_version":          CurrentAppVersion,
		"changelog":               "1. 全面统一应用时间为中国时间（Asia/Shanghai，UTC+8）：后端服务、桌面端与导出文件名内置 tzdata 锁定中国时区，前端所有日期时间显示、计划表当日日期与定时任务默认时区均统一为 Asia/Shanghai（数据库内部保持规范 UTC 排序无兼容风险）；2. 重构全局弹窗/提示框/菜单层级管理（overlayStack）：新打开的弹窗、确认框、密码框、文件选择器、右键菜单与下拉弹层均按打开顺序动态置顶，全局提示框（Toast）常驻最顶层且不遮挡点击，彻底修复新弹出窗口被旧窗口遮挡的问题",
		"windows":                 win,
		"android":                 apk,
		"portable":                portable,
		"github_releases_url":     "https://github.com/liveldy/Logos/releases",
	})
}

func classifyModelCapabilities(id string) []string {
	low := strings.ToLower(id)
	var tags []string
	add := func(t string) {
		for _, ex := range tags {
			if ex == t {
				return
			}
		}
		tags = append(tags, t)
	}

	if strings.Contains(low, "reason") || strings.Contains(low, "r1") || strings.Contains(low, "qwq") ||
		strings.Contains(low, "qvq") || strings.Contains(low, "thinking") || strings.Contains(low, "o1") ||
		strings.Contains(low, "o3") || strings.Contains(low, "o4") || strings.Contains(low, "z1") ||
		strings.Contains(low, "opus") || strings.Contains(low, "pro") || strings.Contains(low, "v4") ||
		strings.Contains(low, "gpt-5") || strings.Contains(low, "deepseek-v3.2") || strings.Contains(low, "sonnet") ||
		strings.Contains(low, "grok-3-mini") || strings.Contains(low, "grok-4") || strings.Contains(low, "glm-4.5") ||
		strings.Contains(low, "glm-5") || strings.Contains(low, "muse") {
		add("推理")
	}
	if strings.Contains(low, "math") || strings.Contains(low, "coder") || strings.Contains(low, "code") ||
		strings.Contains(low, "reason") || strings.Contains(low, "r1") || strings.Contains(low, "o1") ||
		strings.Contains(low, "o3") || strings.Contains(low, "o4") || strings.Contains(low, "gpt-4") ||
		strings.Contains(low, "gpt-5") || strings.Contains(low, "gemini-2.5") || strings.Contains(low, "gemini-3") ||
		strings.Contains(low, "claude") || strings.Contains(low, "deepseek") || strings.Contains(low, "qwen") ||
		strings.Contains(low, "glm") || strings.Contains(low, "grok") || strings.Contains(low, "muse") {
		add("理科")
	}
	if strings.Contains(low, "chat") || strings.Contains(low, "flash") || strings.Contains(low, "gpt-4o") ||
		strings.Contains(low, "gpt-4.1") || strings.Contains(low, "gpt-5") || strings.Contains(low, "sonnet") ||
		strings.Contains(low, "opus") || strings.Contains(low, "haiku") || strings.Contains(low, "claude") ||
		strings.Contains(low, "qwen") || strings.Contains(low, "kimi") || strings.Contains(low, "moonshot") ||
		strings.Contains(low, "glm") || strings.Contains(low, "grok") || strings.Contains(low, "muse") ||
		strings.Contains(low, "gemini") || strings.Contains(low, "deepseek") ||
		strings.Contains(low, "doubao") || strings.Contains(low, "ernie") {
		add("文字处理")
	}
	if tools.ModelSupportsVision(id) {
		add("视觉")
	}
	if strings.Contains(low, "audio") || strings.Contains(low, "omni") || strings.Contains(low, "whisper") ||
		strings.Contains(low, "asr") || strings.Contains(low, "paraformer") || strings.Contains(low, "sensevoice") ||
		strings.Contains(low, "speech") || strings.Contains(low, "transcrib") || strings.Contains(low, "tts") {
		add("音频")
	}
	if len(tags) == 0 {
		add("文字处理")
	}
	return tags
}

func (s *Server) resolveLLMWithFields(uid, profileID, provider, baseURL, apiKey, model, thinkingLevel string) auth.ResolvedLLM {
	return s.authSvc.ResolveEffectiveLLMWithProfile(uid, profileID, provider, baseURL, apiKey, model, thinkingLevel)
}

func (s *Server) resolveLLMWithOverride(uid string, ov *ai.LLMOverride) auth.ResolvedLLM {
	if ov == nil {
		return s.resolveLLMWithFields(uid, "", "", "", "", "", "")
	}
	return s.resolveLLMWithFields(uid, ov.ProfileID, ov.Provider, ov.BaseURL, ov.APIKey, ov.Model, ov.ThinkingLevel)
}

func hydrateLLMOverride(ov *ai.LLMOverride, eff auth.ResolvedLLM) *ai.LLMOverride {
	if ov == nil {
		ov = &ai.LLMOverride{}
	}
	if ov.ProfileID == "" {
		ov.ProfileID = eff.ProfileID
	}
	if ov.Provider == "" {
		ov.Provider = eff.Provider
	}
	if ov.BaseURL == "" {
		ov.BaseURL = eff.BaseURL
	}
	if ov.APIKey == "" || strings.Contains(ov.APIKey, "****") {
		ov.APIKey = eff.APIKey
	}
	if ov.Model == "" {
		ov.Model = eff.Model
	}
	if ov.ThinkingLevel == "" {
		ov.ThinkingLevel = eff.ThinkingLevel
	}
	if ov.Temperature == nil && eff.Temperature > 0 {
		tVal := eff.Temperature
		ov.Temperature = &tVal
	}
	return ov
}

func (s *Server) resolveLLMQueryCredential(r *http.Request, profileID, reqProvider, reqBaseURL, reqAPIKey string) (provider, baseURL, apiKey string) {
	regUID := auth.UserIDFromContext(r.Context())
	saved := s.resolveLLMWithFields(regUID, profileID, reqProvider, "", "", "", "")
	provider = strings.ToLower(strings.TrimSpace(reqProvider))
	if provider == "" {
		provider = strings.ToLower(strings.TrimSpace(saved.Provider))
	}
	baseURL = strings.TrimRight(strings.TrimSpace(reqBaseURL), "/")
	if baseURL == "" {
		baseURL = strings.TrimRight(strings.TrimSpace(saved.BaseURL), "/")
	}
	apiKey = strings.TrimSpace(reqAPIKey)
	if strings.Contains(apiKey, "****") || (apiKey == "" && (strings.TrimSpace(reqBaseURL) == "" || strings.EqualFold(baseURL, strings.TrimRight(strings.TrimSpace(saved.BaseURL), "/")))) {
		apiKey = saved.APIKey
	}
	return provider, baseURL, apiKey
}

func (s *Server) handleFetchModels(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ProfileID string `json:"profile_id"`
		BaseURL   string `json:"base_url"`
		APIKey    string `json:"api_key"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if body.ProfileID == OfficialProfileID {
		if mgr := s.ensureRuntimeCfg(); mgr != nil {
			cfg := mgr.OfficialAI()
			type modelInfo struct {
				ID           string   `json:"id"`
				OwnedBy      string   `json:"owned_by,omitempty"`
				Capabilities []string `json:"capabilities"`
			}
			out := make([]modelInfo, 0, len(cfg.Models))
			for _, m := range cfg.Models {
				id := strings.TrimSpace(m)
				if id != "" {
					out = append(out, modelInfo{ID: id, OwnedBy: "official", Capabilities: classifyModelCapabilities(id)})
				}
			}
			writeJSON(w, 200, map[string]any{"ok": true, "models": out})
			return
		}
	}
	_, baseURL, apiKey := s.resolveLLMQueryCredential(r, body.ProfileID, "", body.BaseURL, body.APIKey)
	if baseURL == "" {
		writeErr(w, 400, "请先填写模型 Base URL")
		return
	}

	c := &http.Client{Timeout: 12 * time.Second}
	type modelInfo struct {
		ID           string   `json:"id"`
		OwnedBy      string   `json:"owned_by,omitempty"`
		Capabilities []string `json:"capabilities"`
	}
	var models []modelInfo

	tryFetch := func(endpoint string, isOllama bool) error {
		req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, endpoint, nil)
		if err != nil {
			return err
		}
		if apiKey != "" {
			req.Header.Set("Authorization", "Bearer "+apiKey)
		}
		resp, err := c.Do(req)
		if err != nil {
			return err
		}
		defer resp.Body.Close()
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		if resp.StatusCode >= 400 {
			return fmt.Errorf("HTTP %d: %s", resp.StatusCode, string(raw))
		}
		if isOllama {
			var ol struct {
				Models []struct {
					Name string `json:"name"`
				} `json:"models"`
			}
			if json.Unmarshal(raw, &ol) == nil {
				for _, m := range ol.Models {
					if m.Name != "" {
						models = append(models, modelInfo{ID: m.Name, OwnedBy: "ollama", Capabilities: classifyModelCapabilities(m.Name)})
					}
				}
			}
			return nil
		}
		var oai struct {
			Data []struct {
				ID      string `json:"id"`
				OwnedBy string `json:"owned_by"`
			} `json:"data"`
		}
		if err := json.Unmarshal(raw, &oai); err != nil {
			return err
		}
		for _, m := range oai.Data {
			if m.ID != "" {
				models = append(models, modelInfo{ID: m.ID, OwnedBy: m.OwnedBy, Capabilities: classifyModelCapabilities(m.ID)})
			}
		}
		return nil
	}

	fetchErr := tryFetch(baseURL+"/models", false)
	if (fetchErr != nil || len(models) == 0) && (strings.Contains(baseURL, "11434") || strings.Contains(strings.ToLower(baseURL), "ollama")) {
		rootURL := strings.TrimSuffix(baseURL, "/v1")
		if oErr := tryFetch(rootURL+"/api/tags", true); oErr == nil && len(models) > 0 {
			fetchErr = nil
		}
	}
	if fetchErr != nil && len(models) == 0 {
		writeErr(w, 400, "获取模型列表失败: "+fetchErr.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "models": models})
}

type modelBalanceResult struct {
	Supported bool             `json:"supported"`
	Provider  string           `json:"provider"`
	Available bool             `json:"available"`
	Currency  string           `json:"currency,omitempty"`
	Total     string           `json:"total,omitempty"`
	Granted   string           `json:"granted,omitempty"`
	ToppedUp  string           `json:"topped_up,omitempty"`
	Used      string           `json:"used,omitempty"`
	Message   string           `json:"message,omitempty"`
	CheckedAt string           `json:"checked_at"`
	Infos     []map[string]any `json:"infos,omitempty"`
}

func formatBalanceValue(v any) string {
	switch x := v.(type) {
	case string:
		return strings.TrimSpace(x)
	case float64:
		return fmt.Sprintf("%.4f", x)
	case int64:
		return strconv.FormatInt(x, 10)
	case int:
		return strconv.Itoa(x)
	default:
		return ""
	}
}

func (s *Server) handleCheckModelBalance(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ProfileID string `json:"profile_id"`
		Provider  string `json:"provider"`
		BaseURL   string `json:"base_url"`
		APIKey    string `json:"api_key"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	provider, baseURL, apiKey := s.resolveLLMQueryCredential(r, body.ProfileID, body.Provider, body.BaseURL, body.APIKey)
	if baseURL == "" {
		writeErr(w, 400, "请先填写模型 Base URL")
		return
	}
	lowURL := strings.ToLower(baseURL)
	checkedAt := time.Now().UTC().Format(time.RFC3339)

	if provider == "ollama" || strings.Contains(lowURL, "11434") {
		writeJSON(w, 200, map[string]any{"ok": true, "balance": modelBalanceResult{
			Supported: false,
			Provider:  "ollama",
			Available: true,
			Message:   "Ollama 本地推理无需账户余额",
			CheckedAt: checkedAt,
		}})
		return
	}
	if apiKey == "" {
		writeErr(w, 400, "请先填写或保存 API Key 再查询余额")
		return
	}

	rootURL := strings.TrimSuffix(baseURL, "/v1")
	v1URL := baseURL
	if !strings.HasSuffix(strings.ToLower(v1URL), "/v1") {
		v1URL = rootURL + "/v1"
	}

	client := &http.Client{Timeout: 10 * time.Second}
	fetchJSON := func(endpoint string) (map[string]any, int, error) {
		req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, endpoint, nil)
		if err != nil {
			return nil, 0, err
		}
		req.Header.Set("Authorization", "Bearer "+apiKey)
		req.Header.Set("Accept", "application/json")
		resp, err := client.Do(req)
		if err != nil {
			return nil, 0, err
		}
		defer resp.Body.Close()
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		if resp.StatusCode >= 400 {
			return nil, resp.StatusCode, fmt.Errorf("HTTP %d", resp.StatusCode)
		}
		var out map[string]any
		if err := json.Unmarshal(raw, &out); err != nil {
			return nil, resp.StatusCode, err
		}
		return out, resp.StatusCode, nil
	}

	var candidates []string
	switch {
	case provider == "deepseek" || strings.Contains(lowURL, "deepseek.com"):
		candidates = []string{rootURL + "/user/balance", baseURL + "/user/balance"}
	case provider == "kimi" || strings.Contains(lowURL, "moonshot"):
		candidates = []string{v1URL + "/users/me/balance", rootURL + "/users/me/balance"}
	case provider == "siliconflow" || strings.Contains(lowURL, "siliconflow"):
		candidates = []string{v1URL + "/user/info", rootURL + "/user/info"}
	default:
		candidates = []string{
			rootURL + "/user/balance",
			v1URL + "/dashboard/billing/credit_grants",
			rootURL + "/dashboard/billing/credit_grants",
			v1URL + "/users/me/balance",
			v1URL + "/user/info",
		}
	}

	var lastStatus int
	for _, ep := range candidates {
		data, status, err := fetchJSON(ep)
		if status > 0 {
			lastStatus = status
		}
		if err != nil || data == nil {
			continue
		}
		// DeepSeek / NewAPI style: balance_infos[] + is_available
		if rawInfos, ok := data["balance_infos"].([]any); ok && len(rawInfos) > 0 {
			infos := make([]map[string]any, 0, len(rawInfos))
			for _, it := range rawInfos {
				if m, ok := it.(map[string]any); ok {
					infos = append(infos, m)
				}
			}
			first := map[string]any{}
			if len(infos) > 0 {
				first = infos[0]
			}
			avail, _ := data["is_available"].(bool)
			writeJSON(w, 200, map[string]any{"ok": true, "balance": modelBalanceResult{
				Supported: true,
				Provider:  provider,
				Available: avail,
				Currency:  formatBalanceValue(first["currency"]),
				Total:     formatBalanceValue(first["total_balance"]),
				Granted:   formatBalanceValue(first["granted_balance"]),
				ToppedUp:  formatBalanceValue(first["topped_up_balance"]),
				Infos:     infos,
				CheckedAt: checkedAt,
			}})
			return
		}
		// Moonshot / SiliconFlow style: data.{available_balance|totalBalance|balance}
		if sub, ok := data["data"].(map[string]any); ok {
			if av := formatBalanceValue(sub["available_balance"]); av != "" {
				writeJSON(w, 200, map[string]any{"ok": true, "balance": modelBalanceResult{
					Supported: true,
					Provider:  provider,
					Available: true,
					Currency:  "CNY",
					Total:     av,
					Granted:   formatBalanceValue(sub["voucher_balance"]),
					ToppedUp:  formatBalanceValue(sub["cash_balance"]),
					CheckedAt: checkedAt,
				}})
				return
			}
			if tb := formatBalanceValue(sub["totalBalance"]); tb != "" {
				writeJSON(w, 200, map[string]any{"ok": true, "balance": modelBalanceResult{
					Supported: true,
					Provider:  provider,
					Available: true,
					Currency:  "CNY",
					Total:     tb,
					Granted:   formatBalanceValue(sub["balance"]),
					ToppedUp:  formatBalanceValue(sub["chargeBalance"]),
					CheckedAt: checkedAt,
				}})
				return
			}
		}
		// OpenAI billing credit_grants style
		if ta := formatBalanceValue(data["total_available"]); ta != "" {
			writeJSON(w, 200, map[string]any{"ok": true, "balance": modelBalanceResult{
				Supported: true,
				Provider:  provider,
				Available: true,
				Currency:  "USD",
				Total:     ta,
				Granted:   formatBalanceValue(data["total_granted"]),
				Used:      formatBalanceValue(data["total_used"]),
				CheckedAt: checkedAt,
			}})
			return
		}
		// Flat balance field
		if b := formatBalanceValue(data["balance"]); b != "" {
			writeJSON(w, 200, map[string]any{"ok": true, "balance": modelBalanceResult{
				Supported: true,
				Provider:  provider,
				Available: true,
				Currency:  formatBalanceValue(data["currency"]),
				Total:     b,
				CheckedAt: checkedAt,
			}})
			return
		}
	}

	msg := "该模型平台暂未开放公开 API 余额查询接口（请前往平台控制台查看额度）"
	if lastStatus == 401 || lastStatus == 403 {
		msg = "API Key 权限不足或无效，无法查询账户余额（HTTP " + strconv.Itoa(lastStatus) + "）"
	}
	writeJSON(w, 200, map[string]any{"ok": true, "balance": modelBalanceResult{
		Supported: false,
		Provider:  provider,
		Available: false,
		Message:   msg,
		CheckedAt: checkedAt,
	}})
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
		CollectionID string   `json:"collection_id"`
		Title        string   `json:"title"`
		Author       string   `json:"author"`
		Cover        string   `json:"cover"`
		Description  string   `json:"description"`
		Tags         []string `json:"tags"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	var (
		b   *kb.Book
		err error
	)
	if strings.TrimSpace(body.CollectionID) != "" {
		b, err = s.kbMgr.CreateBookInCollectionFor(uid, body.CollectionID, body.Title, body.Author, body.Cover, body.Description, body.Tags)
	} else {
		b, err = s.kbMgr.CreateBookFor(uid, body.Title, body.Author, body.Cover, body.Description, body.Tags)
	}
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "book_create", fmt.Sprintf("创建书籍《%s》", b.Title), fmt.Sprintf("book_id=%s", b.ID))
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
		Cover       *string  `json:"cover"`
		Description string   `json:"description"`
		Tags        []string `json:"tags"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	coverArg := ""
	if body.Cover != nil {
		if strings.TrimSpace(*body.Cover) == "" {
			coverArg = "__CLEAR__"
		} else {
			coverArg = *body.Cover
		}
	}
	b, err := s.kbMgr.UpdateBookFor(uid, id, body.Title, body.Author, coverArg, body.Description, body.Tags)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "book_update", fmt.Sprintf("更新书籍《%s》", b.Title), fmt.Sprintf("book_id=%s", b.ID))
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
		writeKBError(w, 404, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "book_delete", fmt.Sprintf("删除书籍 (delete_docs=%v)", deleteDocs), fmt.Sprintf("book_id=%s", id))
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleReorderBookDocs(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		DocIDs   []string `json:"doc_ids"`
		SortMode string   `json:"sort_mode"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.kbMgr.ReorderBookDocsFor(uid, id, body.DocIDs, body.SortMode); err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleRenameBookGroup(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		OldGroup string `json:"old_group"`
		NewGroup string `json:"new_group"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.kbMgr.RenameBookGroupFor(uid, id, body.OldGroup, body.NewGroup); err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

// --- PDF & Documents Endpoints ---

func runJSONWithKeepalive(w http.ResponseWriter, r *http.Request, work func() (map[string]any, error)) {
	flusher, canFlush := w.(http.Flusher)
	if !canFlush {
		res, err := work()
		if err != nil {
			out := map[string]any{"ok": false, "error": err.Error()}
			for k, v := range res {
				out[k] = v
			}
			writeJSON(w, 400, out)
			return
		}
		writeJSON(w, 200, res)
		return
	}

	// Send response header + initial whitespace immediately so NAT/proxy gateways do not close idle >3s sockets.
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(" "))
	flusher.Flush()

	type outcome struct {
		payload map[string]any
		err     error
	}
	ch := make(chan outcome, 1)
	go func() {
		defer func() {
			if rec := recover(); rec != nil {
				ch <- outcome{err: fmt.Errorf("internal error: %v", rec)}
			}
		}()
		p, err := work()
		ch <- outcome{payload: p, err: err}
	}()

	ticker := time.NewTicker(1200 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case res := <-ch:
			if res.err != nil {
				out := map[string]any{"ok": false, "error": res.err.Error()}
				for k, v := range res.payload {
					out[k] = v
				}
				_ = json.NewEncoder(w).Encode(out)
			} else {
				_ = json.NewEncoder(w).Encode(res.payload)
			}
			flusher.Flush()
			return
		case <-ticker.C:
			_, _ = w.Write([]byte(" "))
			flusher.Flush()
		case <-r.Context().Done():
			return
		}
	}
}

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
	r, uid := s.withWorkspaceOwner(r)
	md := body.Markdown
	title := body.Title
	author := body.Author
	if body.DocID != "" && !strings.HasPrefix(uid, "client_") {
		archPol := s.authSvc.ResolveUserArchivePolicy(uid)
		if doc, err := s.kbMgr.GetDocForWithPolicy(uid, body.DocID, archPol.AllowReadEdit); err == nil {
			if md == "" {
				md = doc.Content
			}
			if title == "" {
				title = doc.Title
			}
			if author == "" && doc.BookID != "" {
				if bk, bErr := s.kbMgr.GetBookForWithPolicy(uid, doc.BookID, archPol.AllowReadEdit); bErr == nil {
					author = bk.Author
				}
			}
		} else if err != nil {
			if _, isLock := locks.AsLockedError(err); isLock || errors.Is(err, kb.ErrArchived) {
				writeKBError(w, 403, err)
				return
			}
			if md == "" {
				writeErr(w, 404, err.Error())
				return
			}
		}
	}
	if uid != "" && !strings.HasPrefix(uid, "client_") {
		if qErr := s.authSvc.CheckQuota(uid, int64(len(md)+65536)); qErr != nil {
			writeKBError(w, 413, qErr)
			return
		}
	}
	runJSONWithKeepalive(w, r, func() (map[string]any, error) {
		outPath, pdfURL, err := s.pdfExporter.Export(r.Context(), title, author, md)
		if err != nil {
			return nil, err
		}
		return map[string]any{
			"ok":       true,
			"pdf_url":  pdfURL,
			"pdf_path": outPath,
			"filename": filepath.Base(outPath),
		}, nil
	})
}

func (s *Server) handleExportBookPDF(w http.ResponseWriter, r *http.Request) {
	var body struct {
		BookID      string                `json:"book_id"`
		Title       string                `json:"title"`
		Author      string                `json:"author"`
		Cover       string                `json:"cover"`
		Description string                `json:"description"`
		Docs        []tools.BookExportDoc `json:"docs"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	r, uid := s.withWorkspaceOwner(r)
	in := tools.BookExportInput{
		Title:       body.Title,
		Author:      body.Author,
		Cover:       body.Cover,
		Description: body.Description,
		Docs:        body.Docs,
	}
	if len(in.Docs) == 0 && body.BookID != "" && !strings.HasPrefix(uid, "client_") {
		archPol := s.authSvc.ResolveUserArchivePolicy(uid)
		b, docs, err := s.kbMgr.GetBookDocsOrderedWithPolicy(uid, body.BookID, archPol.AllowReadEdit)
		if err != nil {
			if _, isLock := locks.AsLockedError(err); isLock || errors.Is(err, kb.ErrArchived) {
				writeKBError(w, 403, err)
				return
			}
			writeErr(w, 404, err.Error())
			return
		}
		if in.Title == "" {
			in.Title = b.Title
		}
		if in.Author == "" {
			in.Author = b.Author
		}
		if in.Cover == "" {
			in.Cover = b.Cover
		}
		if in.Description == "" {
			in.Description = b.Description
		}
		for _, d := range docs {
			in.Docs = append(in.Docs, tools.BookExportDoc{
				Title:     d.Title,
				GroupName: d.GroupName,
				Markdown:  d.Content,
			})
		}
	}
	if len(in.Docs) == 0 {
		writeErr(w, 400, "该书籍内暂无文档可导出")
		return
	}
	runJSONWithKeepalive(w, r, func() (map[string]any, error) {
		outPath, pdfURL, err := s.pdfExporter.ExportBook(r.Context(), in)
		if err != nil {
			return nil, err
		}
		return map[string]any{
			"ok":       true,
			"pdf_url":  pdfURL,
			"pdf_path": outPath,
			"filename": filepath.Base(outPath),
		}, nil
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
		archPol := s.authSvc.ResolveUserArchivePolicy(uid)
		docs, err = s.kbMgr.SearchForFiltered(uid, q, 30, archPol.AllowSearch)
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
		CollectionID string   `json:"collection_id"`
		BookID       string   `json:"book_id"`
		GroupName    string   `json:"group_name"`
		Path         string   `json:"path"`
		Title        string   `json:"title"`
		Content      string   `json:"content"`
		Tags         []string `json:"tags"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	var (
		doc *kb.Document
		err error
	)
	if strings.TrimSpace(body.CollectionID) != "" || strings.TrimSpace(body.BookID) != "" {
		doc, err = s.kbMgr.CreateDocInCollectionFor(uid, body.CollectionID, body.BookID, body.GroupName, body.Path, body.Title, body.Content, body.Tags, "user")
	} else {
		doc, err = s.kbMgr.CreateDocFor(uid, body.BookID, body.GroupName, body.Path, body.Title, body.Content, body.Tags, "user")
	}
	if err != nil {
		writeKBError(w, 500, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "doc_create", fmt.Sprintf("创建文档《%s》", doc.Title), fmt.Sprintf("doc_id=%s path=%s words=%d", doc.ID, doc.Path, doc.WordCount))
	s.publishUsers("kb_updated", []string{uid}, map[string]any{"doc_id": doc.ID, "path": doc.Path, "action": "create"})
	writeJSON(w, 201, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleKBGet(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	archPol := s.authSvc.ResolveUserArchivePolicy(uid)
	doc, err := s.kbMgr.GetDocForWithPolicy(uid, id, archPol.AllowReadEdit)
	if err != nil {
		if _, isLock := locks.AsLockedError(err); isLock {
			writeKBError(w, http.StatusLocked, err)
			return
		}
		if errors.Is(err, kb.ErrArchived) {
			writeKBError(w, 403, err)
			return
		}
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
		BookID    *string  `json:"book_id"`
		GroupName *string  `json:"group_name"`
		Path      string   `json:"path"`
		Title     string   `json:"title"`
		Content   string   `json:"content"`
		Tags      []string `json:"tags"`
		Summary   string   `json:"summary"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	bookID := "__KEEP__"
	if body.BookID != nil {
		bookID = *body.BookID
	}
	groupName := "__KEEP__"
	if body.GroupName != nil {
		groupName = *body.GroupName
	}
	archPol := s.authSvc.ResolveUserArchivePolicy(uid)
	doc, err := s.kbMgr.UpdateDocWithPolicyFor(uid, id, bookID, groupName, body.Path, body.Title, body.Content, body.Tags, "user", body.Summary, archPol.AllowReadEdit)
	if err != nil {
		writeKBError(w, 500, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "doc_update", fmt.Sprintf("更新文档《%s》", doc.Title), fmt.Sprintf("doc_id=%s words=%d summary=%s", doc.ID, doc.WordCount, body.Summary))
	s.publishUsers("kb_updated", []string{uid}, map[string]any{"doc_id": doc.ID, "path": doc.Path, "action": "update", "updated_at": doc.UpdatedAt})
	writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleKBDelete(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if err := s.kbMgr.DeleteFor(uid, id); err != nil {
		writeKBError(w, 404, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "doc_delete", "删除文档", fmt.Sprintf("doc_id=%s", id))
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleBatchMoveDocs(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		DocIDs    []string `json:"doc_ids"`
		BookID    *string  `json:"book_id"`
		GroupName *string  `json:"group_name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	bookID := "__KEEP__"
	if body.BookID != nil {
		bookID = *body.BookID
	}
	groupName := "__KEEP__"
	if body.GroupName != nil {
		groupName = *body.GroupName
	}
	docs, err := s.kbMgr.BatchMoveDocsFor(uid, body.DocIDs, bookID, groupName)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "doc_batch_move", fmt.Sprintf("批量移动 %d 篇文档", len(docs)), fmt.Sprintf("book_id=%s group=%s", bookID, groupName))
	writeJSON(w, 200, map[string]any{"ok": true, "docs": docs})
}

func (s *Server) handleBatchRenameDocs(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		Items []kb.BatchRenameItem `json:"items"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	docs, err := s.kbMgr.BatchRenameDocsFor(uid, body.Items)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "doc_batch_rename", fmt.Sprintf("批量重命名 %d 篇文档", len(docs)), "")
	writeJSON(w, 200, map[string]any{"ok": true, "docs": docs})
}

func (s *Server) handleBatchDeleteDocs(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		DocIDs []string `json:"doc_ids"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	count, err := s.kbMgr.BatchDeleteDocsFor(uid, body.DocIDs)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "doc_batch_delete", fmt.Sprintf("批量删除 %d 篇文档", count), "")
	s.publishUsers("kb_updated", []string{uid}, map[string]any{"action": "batch_delete", "deleted": count})
	writeJSON(w, 200, map[string]any{"ok": true, "deleted": count})
}

func (s *Server) handleBatchRenameBooks(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		Items []kb.BatchRenameItem `json:"items"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	books, err := s.kbMgr.BatchRenameBooksFor(uid, body.Items)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "book_batch_rename", fmt.Sprintf("批量重命名 %d 本书籍", len(books)), "")
	writeJSON(w, 200, map[string]any{"ok": true, "books": books})
}

func (s *Server) handleBatchDeleteBooks(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		BookIDs    []string `json:"book_ids"`
		DeleteDocs bool     `json:"delete_docs"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	count, err := s.kbMgr.BatchDeleteBooksFor(uid, body.BookIDs, body.DeleteDocs)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "book_batch_delete", fmt.Sprintf("批量删除 %d 本书籍 (delete_docs=%v)", count, body.DeleteDocs), "")
	writeJSON(w, 200, map[string]any{"ok": true, "deleted": count})
}

func (s *Server) handleArchiveBook(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Archived bool `json:"archived"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	book, err := s.kbMgr.SetBookArchivedFor(uid, id, body.Archived)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	act := "book_archive"
	desc := fmt.Sprintf("归档书籍《%s》", book.Title)
	if !body.Archived {
		act = "book_unarchive"
		desc = fmt.Sprintf("取消归档书籍《%s》", book.Title)
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, act, desc, "book_id="+book.ID)
	writeJSON(w, 200, map[string]any{"ok": true, "book": book})
}

func (s *Server) handleBatchArchiveBooks(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		BookIDs  []string `json:"book_ids"`
		Archived bool     `json:"archived"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	books, err := s.kbMgr.BatchSetBooksArchivedFor(uid, body.BookIDs, body.Archived)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	act := "book_batch_archive"
	desc := fmt.Sprintf("批量归档 %d 本书籍", len(books))
	if !body.Archived {
		act = "book_batch_unarchive"
		desc = fmt.Sprintf("批量取消归档 %d 本书籍", len(books))
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, act, desc, "")
	writeJSON(w, 200, map[string]any{"ok": true, "books": books})
}

func (s *Server) handleArchiveDoc(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Archived bool `json:"archived"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	doc, err := s.kbMgr.SetDocArchivedFor(uid, id, body.Archived)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	act := "doc_archive"
	desc := fmt.Sprintf("归档文档《%s》", doc.Title)
	if !body.Archived {
		act = "doc_unarchive"
		desc = fmt.Sprintf("取消归档文档《%s》", doc.Title)
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, act, desc, "doc_id="+doc.ID)
	writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleBatchArchiveDocs(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		DocIDs   []string `json:"doc_ids"`
		Archived bool     `json:"archived"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	docs, err := s.kbMgr.BatchSetDocsArchivedFor(uid, body.DocIDs, body.Archived)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	act := "doc_batch_archive"
	desc := fmt.Sprintf("批量归档 %d 篇文档", len(docs))
	if !body.Archived {
		act = "doc_batch_unarchive"
		desc = fmt.Sprintf("批量取消归档 %d 篇文档", len(docs))
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, act, desc, "")
	writeJSON(w, 200, map[string]any{"ok": true, "docs": docs})
}

func (s *Server) handleKBVersions(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	archPol := s.authSvc.ResolveUserArchivePolicy(uid)
	if _, err := s.kbMgr.GetDocForWithPolicy(uid, id, archPol.AllowReadEdit); err != nil {
		if _, isLock := locks.AsLockedError(err); isLock || errors.Is(err, kb.ErrArchived) {
			writeKBError(w, 403, err)
			return
		}
		writeErr(w, 404, err.Error())
		return
	}
	versions, err := s.kbMgr.ListVersions(id)
	if err != nil {
		writeKBError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "versions": versions})
}

// --- Proposals Endpoints ---

func (s *Server) handleListProposals(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	if s.cfg.Snapshot().CloudMode && uid == "" {
		writeJSON(w, 200, map[string]any{"ok": true, "proposals": []any{}})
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
	_, uid := s.withWorkspaceOwner(r)
	if s.cfg.Snapshot().CloudMode && uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}
	id := r.PathValue("id")
	var body struct {
		Content *string `json:"content"`
		Note    string  `json:"note"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	archPol := s.authSvc.ResolveUserArchivePolicy(uid)
	prop, doc, err := s.kbMgr.ApproveProposalWithPolicyFor(uid, id, body.Content, body.Note, archPol.AllowReadEdit)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "proposal": prop, "doc": doc})
}

func (s *Server) handleRejectProposal(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	if s.cfg.Snapshot().CloudMode && uid == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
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
	_, uid := s.withWorkspaceOwner(r)
	list, err := s.registry.HistoryFor(uid, 50)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "history": list})
}

func (s *Server) handleToolExecute(w http.ResponseWriter, r *http.Request) {
	regUID := auth.UserIDFromContext(r.Context())
	r, wsUID := s.withWorkspaceOwner(r)
	toolID := r.PathValue("toolId")
	raw, err := io.ReadAll(io.LimitReader(r.Body, 64<<20))
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	caller := r.Header.Get("X-Caller")
	if caller == "" {
		caller = "user"
	}
	var reqLLM struct {
		LLM        *ai.LLMOverride        `json:"llm"`
		MetaSearch *auth.MetaSearchConfig `json:"metasearch"`
	}
	_ = json.Unmarshal(raw, &reqLLM)
	effLLM := s.resolveLLMWithOverride(regUID, reqLLM.LLM)
	msCfg := s.authSvc.ResolveUserMetaSearchConfig(regUID)
	if regUID == "" || strings.HasPrefix(regUID, "client_") {
		msCfg = auth.MergeMetaSearchConfig(msCfg, reqLLM.MetaSearch)
	}
	execCtx := auth.WithMetaSearchConfig(auth.WithResolvedLLM(r.Context(), effLLM), msCfg)

	runJSONWithKeepalive(w, r, func() (map[string]any, error) {
		var progMeta struct {
			ProgressID string `json:"_progress_id"`
		}
		_ = json.Unmarshal(raw, &progMeta)
		var res *tools.Result
		var execErr error
		if pid := strings.TrimSpace(progMeta.ProgressID); pid != "" {
			res, execErr = s.registry.ExecuteWithProgress(execCtx, caller, "", toolID, json.RawMessage(raw), func(upd tools.ProgressUpdate) {
				if s.bus != nil {
					s.bus.Publish("tool_progress", map[string]any{
						"progress_id": pid,
						"tool_id":     toolID,
						"progress":    upd.Percent,
						"stage":       upd.Stage,
						"processed":   upd.Processed,
						"total":       upd.Total,
					})
				}
			})
		} else {
			res, execErr = s.registry.Execute(execCtx, caller, "", toolID, json.RawMessage(raw))
		}
		if execErr != nil {
			s.auditLog(r, audit.LevelError, "tools", wsUID, "tool_execute_error", fmt.Sprintf("工具 %s 执行失败", toolID), execErr.Error())
			errOut := map[string]any{"ok": false, "error": execErr.Error(), "result": res}
			if le, isLock := locks.AsLockedError(execErr); isLock {
				errOut["locked"] = true
				errOut["lock"] = le
			}
			return errOut, execErr
		}
		sum := fmt.Sprintf("执行工具 %s", toolID)
		if res != nil && res.Summary != "" {
			sum = fmt.Sprintf("[%s] %s", toolID, res.Summary)
		}
		s.auditLog(r, audit.LevelInfo, "tools", wsUID, "tool_execute", sum, fmt.Sprintf("caller=%s", caller))
		if res != nil && res.OK && s.schedSvc != nil && wsUID != "" && !strings.HasPrefix(wsUID, "client_") {
			switch toolID {
			case "doc_convert":
				go s.schedSvc.EmitEvent(s.backgroundContext(), wsUID, "doc_convert_done", uuid.NewString()[:8], sum, nil)
			case "diagram_render":
				go s.schedSvc.EmitEvent(s.backgroundContext(), wsUID, "diagram_render_done", uuid.NewString()[:8], sum, nil)
			}
		}
		return map[string]any{"ok": true, "result": res}, nil
	})
}

func (s *Server) handleManagedToolsList(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":      true,
		"tools":   s.registry.ListEnabledMeta(),
		"engines": s.registry.ListManagedEngines(),
	})
}

func (s *Server) publishUsers(evt string, users []string, extra map[string]any) {
	if s.bus == nil {
		return
	}
	payload := map[string]any{
		"target_users": users,
	}
	for k, v := range extra {
		payload[k] = v
	}
	s.bus.Publish(evt, payload)
}

func (s *Server) handleTranslate(w http.ResponseWriter, r *http.Request) {
	regUID := auth.UserIDFromContext(r.Context())
	var in tools.TranslateInput
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&in); err != nil {
		writeErr(w, 400, "参数解析失败: "+err.Error())
		return
	}
	if strings.EqualFold(strings.TrimSpace(in.Mode), "ai") || strings.EqualFold(strings.TrimSpace(in.Engine), "ai") {
		var eff auth.ResolvedLLM
		if in.LLM != nil {
			eff = s.resolveLLMWithFields(regUID, in.LLM.ProfileID, in.LLM.Provider, in.LLM.BaseURL, in.LLM.APIKey, in.LLM.Model, in.LLM.ThinkingLevel)
		} else {
			eff = s.resolveLLMWithFields(regUID, "", "", "", "", "", "")
		}
		in.BaseURL = eff.BaseURL
		in.APIKey = eff.APIKey
		in.Model = eff.Model
		in.ThinkingLevel = eff.ThinkingLevel
		if strings.TrimSpace(in.APIKey) != "" {
			if err := s.authSvc.CheckAndConsumeToolCall(regUID, "translate_ai"); err != nil {
				code := http.StatusTooManyRequests
				if !errors.Is(err, auth.ErrDailyToolLimit) {
					code = 400
				}
				writeErr(w, code, err.Error())
				return
			}
		}
	}
	res, err := tools.TranslateText(r.Context(), in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "result": res})
}

func (s *Server) handlePhoneticLookup(w http.ResponseWriter, r *http.Request) {
	regUID := auth.UserIDFromContext(r.Context())
	var in tools.PhoneticLookupInput
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&in); err != nil {
		writeErr(w, 400, "参数解析失败: "+err.Error())
		return
	}
	if strings.EqualFold(strings.TrimSpace(in.Mode), "ai") {
		var eff auth.ResolvedLLM
		if in.LLM != nil {
			eff = s.resolveLLMWithFields(regUID, in.LLM.ProfileID, in.LLM.Provider, in.LLM.BaseURL, in.LLM.APIKey, in.LLM.Model, in.LLM.ThinkingLevel)
		} else {
			eff = s.resolveLLMWithFields(regUID, "", "", "", "", "", "")
		}
		in.BaseURL = eff.BaseURL
		in.APIKey = eff.APIKey
		in.Model = eff.Model
		in.ThinkingLevel = eff.ThinkingLevel
	}
	res, err := tools.LookupPhonetics(r.Context(), in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "result": res})
}

func (s *Server) handleTTS(w http.ResponseWriter, r *http.Request) {
	regUID := auth.UserIDFromContext(r.Context())
	var in tools.TTSInput
	if err := json.NewDecoder(io.LimitReader(r.Body, 512<<10)).Decode(&in); err != nil {
		writeErr(w, 400, "参数解析失败: "+err.Error())
		return
	}
	eff := s.authSvc.ResolveEffectiveLLM(regUID, "", "", "", "")
	if in.BaseURL == "" {
		in.BaseURL = eff.BaseURL
	}
	if in.APIKey == "" {
		in.APIKey = eff.APIKey
	}
	data, ct, err := tools.SynthesizeTTS(r.Context(), in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(200)
	_, _ = w.Write(data)
}

func (s *Server) handlePronounceAudio(w http.ResponseWriter, r *http.Request) {
	word := strings.TrimSpace(r.URL.Query().Get("word"))
	if word == "" {
		word = strings.TrimSpace(r.URL.Query().Get("q"))
	}
	accent := strings.TrimSpace(r.URL.Query().Get("accent"))
	if accent == "" {
		accent = strings.TrimSpace(r.URL.Query().Get("type"))
	}
	data, ct, err := tools.FetchPronunciationAudio(r.Context(), word, accent)
	if err != nil {
		writeErr(w, http.StatusBadGateway, err.Error())
		return
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "public, max-age=86400")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (s *Server) handleToolsEnginesList(w http.ResponseWriter, r *http.Request) {
	list := s.registry.ListManagedEngines()
	caps := make(map[string]bool, len(list))
	for _, e := range list {
		caps[e.ID] = e.Enabled
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":           true,
		"engines":      list,
		"capabilities": caps,
	})
}

func (s *Server) handleStartConvertJob(w http.ResponseWriter, r *http.Request) {
	if s.convJobs == nil {
		writeErr(w, http.StatusServiceUnavailable, "后台文档转换服务尚未就绪")
		return
	}
	if s.opsCtrl != nil {
		if ok, st := s.opsCtrl.AcceptsNewAI(); !ok {
			w.Header().Set("Retry-After", "15")
			writeJSON(w, http.StatusServiceUnavailable, map[string]any{
				"ok":          false,
				"maintenance": true,
				"status":      st,
				"error":       st.Message,
			})
			return
		}
	}
	r, uid := s.withWorkspaceOwner(r)
	raw, err := io.ReadAll(io.LimitReader(r.Body, 64<<20))
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	job, err := s.convJobs.StartDocConvertJob(s.backgroundContext(), uid, clientIPFromReq(r), json.RawMessage(raw))
	if err != nil {
		code := http.StatusBadRequest
		if errors.Is(err, auth.ErrDailyToolLimit) {
			code = http.StatusTooManyRequests
		}
		writeErr(w, code, err.Error())
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]any{"ok": true, "job": job})
}

func (s *Server) handleGetActiveConvertJob(w http.ResponseWriter, r *http.Request) {
	if s.convJobs == nil {
		writeJSON(w, 200, map[string]any{"ok": true, "job": nil})
		return
	}
	_, uid := s.withWorkspaceOwner(r)
	job, err := s.convJobs.GetLatestActiveOrRecentJob(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "job": job})
}

func (s *Server) handleGetConvertJob(w http.ResponseWriter, r *http.Request) {
	if s.convJobs == nil {
		writeErr(w, 404, "未找到转换任务")
		return
	}
	_, uid := s.withWorkspaceOwner(r)
	job, err := s.convJobs.GetJob(uid, r.PathValue("id"))
	if err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "job": job})
}

func (s *Server) handleCancelConvertJob(w http.ResponseWriter, r *http.Request) {
	if s.convJobs == nil {
		writeJSON(w, 200, map[string]any{"ok": true, "canceled": false})
		return
	}
	_, uid := s.withWorkspaceOwner(r)
	canceled := s.convJobs.CancelJob(uid, r.PathValue("id"))
	writeJSON(w, 200, map[string]any{"ok": true, "canceled": canceled})
}

func (s *Server) handleUpload(w http.ResponseWriter, r *http.Request) {
	r, uid := s.withWorkspaceOwner(r)
	mr, err := r.MultipartReader()
	if err != nil {
		writeErr(w, 400, "multipart 上传解析失败: "+err.Error())
		return
	}

	const maxGeneralUpload int64 = 512 << 20 // 512MB streamed directly to disk/OSS
	maxAllowed := maxGeneralUpload
	if uid != "" && !strings.HasPrefix(uid, "client_") && s.authSvc != nil {
		if u, uErr := s.authSvc.GetUser(uid); uErr == nil && !u.QuotaUnlimited && u.QuotaBytes > 0 {
			used := s.authSvc.CalcUsedBytes(uid)
			rem := u.QuotaBytes - used
			if rem <= 0 {
				writeKBError(w, 413, auth.ErrQuotaExceeded)
				return
			}
			maxAllowed = rem
		}
	}

	_, uploadsDir, _ := s.cfg.UserDirs(uid)
	_ = os.MkdirAll(uploadsDir, 0o755)

	var (
		cleanName string
		dest      string
		written   int64
		sessID    string
	)
	for {
		part, pErr := mr.NextPart()
		if pErr == io.EOF {
			break
		}
		if pErr != nil {
			if dest != "" {
				_ = os.Remove(dest)
			}
			writeErr(w, 400, "上传流读取中断: "+pErr.Error())
			return
		}
		switch part.FormName() {
		case "session_id":
			valBytes, _ := io.ReadAll(io.LimitReader(part, 1024))
			sessID = strings.TrimSpace(string(valBytes))
			_ = part.Close()
		case "file":
			cleanName = filepath.Base(part.FileName())
			if cleanName == "" || cleanName == "." {
				cleanName = "upload.bin"
			}
			storedName := uuid.NewString()[:8] + "_" + cleanName
			dest = filepath.Join(uploadsDir, storedName)
			out, cErr := os.Create(dest)
			if cErr != nil {
				_ = part.Close()
				writeErr(w, 500, cErr.Error())
				return
			}
			n, cpErr := io.Copy(out, io.LimitReader(part, maxAllowed+1))
			_ = out.Close()
			_ = part.Close()
			if cpErr != nil {
				_ = os.Remove(dest)
				writeErr(w, 500, "写入上传文件失败: "+cpErr.Error())
				return
			}
			if n > maxAllowed {
				_ = os.Remove(dest)
				if uid != "" && !strings.HasPrefix(uid, "client_") {
					writeKBError(w, 413, auth.ErrQuotaExceeded)
				} else {
					writeErr(w, http.StatusRequestEntityTooLarge, "上传文件超过 512MB 上限")
				}
				return
			}
			written = n
		default:
			_ = part.Close()
		}
	}

	if dest == "" {
		writeErr(w, 400, "缺少 file 字段")
		return
	}
	if sessID != "" {
		s.assistant.RecordSessionAttachment(uid, sessID, cleanName, dest, written)
	}
	s.auditLog(r, audit.LevelInfo, "tools", uid, "upload_file", fmt.Sprintf("上传文件《%s》(%d bytes)", cleanName, written), fmt.Sprintf("session_id=%s", sessID))
	writeJSON(w, 200, map[string]any{
		"ok":        true,
		"filename":  cleanName,
		"file_path": dest,
		"rel_path":  filepath.Base(dest),
		"size":      written,
	})
}

// --- Chat Sessions & Streaming ---

func (s *Server) handleListSessions(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	list, err := s.assistant.ListSessionsFor(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "sessions": list})
}

func (s *Server) handleCreateSession(w http.ResponseWriter, r *http.Request) {
	regUID := auth.UserIDFromContext(r.Context())
	_, uid := s.withWorkspaceOwner(r)
	var body struct {
		Title  string `json:"title"`
		Policy string `json:"policy"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if strings.TrimSpace(body.Policy) == "" && regUID != "" && !strings.HasPrefix(regUID, "client_") {
		body.Policy = s.authSvc.ResolveEffectiveLLM(regUID, "", "", "", "").DefaultPolicy
	}
	sess, err := s.assistant.CreateSessionFor(uid, body.Title, body.Policy)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 201, map[string]any{"ok": true, "session": sess})
}

func (s *Server) handleRenameSession(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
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
	_, uid := s.withWorkspaceOwner(r)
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
	_, uid := s.withWorkspaceOwner(r)
	id := r.PathValue("id")
	if err := s.assistant.DeleteSessionFor(uid, id); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleListSessionsStats(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	list, ov, err := s.assistant.ListSessionsStatsFor(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{
		"ok":       true,
		"sessions": list,
		"overview": ov,
	})
}

func (s *Server) handleArchiveSession(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	id := r.PathValue("id")
	var body struct {
		Archived bool `json:"archived"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	sess, err := s.assistant.ArchiveSessionFor(uid, id, body.Archived)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "session": sess})
}

func (s *Server) handleRecallMessage(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	sid := r.PathValue("id")
	mid := r.PathValue("msgId")
	res, err := s.assistant.RecallUserTurn(uid, sid, mid)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "recall": res})
}

func (s *Server) handleChatInterject(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	sid := r.PathValue("id")
	var body struct {
		Content string `json:"content"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	msg, err := s.assistant.InterjectSession(uid, sid, body.Content)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "message": msg})
}

func (s *Server) handleChatAskReply(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	sid := r.PathValue("id")
	var body struct {
		AskID           string   `json:"ask_id"`
		SelectedOptions []string `json:"selected_options"`
		CustomText      string   `json:"custom_text"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.assistant.SubmitAskReply(uid, sid, body.AskID, body.SelectedOptions, body.CustomText); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleChatPasswordReply(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	sid := r.PathValue("id")
	var body ai.PasswordPromptReply
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.assistant.SubmitPasswordReply(uid, sid, body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleGetMessages(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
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

func (s *Server) handleGetActiveChatRun(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	sid := r.PathValue("id")
	snap, err := s.assistant.GetActiveSessionRun(uid, sid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "run": snap})
}

func (s *Server) handleGetChatRun(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	runID := r.PathValue("runId")
	snap, err := s.assistant.GetRunSnapshot(uid, runID)
	if err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "run": snap})
}

func (s *Server) writeRunSSE(w http.ResponseWriter, r *http.Request, runID string, afterSeq int) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeErr(w, 500, "streaming unsupported")
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	_, _ = w.Write([]byte(": connected\n\n"))
	flusher.Flush()

	lr, replay, ch, unsub := s.assistant.SubscribeRun(runID, afterSeq)
	if lr == nil {
		// Run already cleaned from memory; try fetching persisted DB snapshot
		_, uid := s.withWorkspaceOwner(r)
		snap, err := s.assistant.GetRunSnapshot(uid, runID)
		if err != nil || snap == nil {
			raw, _ := json.Marshal(ai.StreamEvent{Type: "error", Data: "未找到对话执行状态"})
			_, _ = fmt.Fprintf(w, "data: %s\n\n", string(raw))
			flusher.Flush()
			return
		}
		if snap.Status == "completed" {
			msgs, _ := s.assistant.GetMessages(snap.SessionID)
			var doneMsg *ai.Message
			for i := len(msgs) - 1; i >= 0; i-- {
				if msgs[i].ID == snap.AssistantMsgID || msgs[i].Role == "assistant" {
					m := msgs[i]
					doneMsg = &m
					break
				}
			}
			if doneMsg != nil {
				raw, _ := json.Marshal(ai.StreamEvent{Type: "done", Data: doneMsg})
				_, _ = fmt.Fprintf(w, "data: %s\n\n", string(raw))
			}
		} else if snap.Status == "suspended" {
			raw, _ := json.Marshal(ai.StreamEvent{Type: "suspended", Data: snap.Error})
			_, _ = fmt.Fprintf(w, "data: %s\n\n", string(raw))
		} else if snap.Error != "" {
			raw, _ := json.Marshal(ai.StreamEvent{Type: "error", Data: snap.Error})
			_, _ = fmt.Fprintf(w, "data: %s\n\n", string(raw))
		}
		flusher.Flush()
		return
	}
	defer unsub()

	sendSeqEvent := func(se ai.SequencedEvent) bool {
		raw, err := json.Marshal(se.Event)
		if err != nil {
			return false
		}
		_, wErr := fmt.Fprintf(w, "id: %d\ndata: %s\n\n", se.Seq, string(raw))
		if wErr != nil {
			return false
		}
		flusher.Flush()
		return true
	}

	lastSent := afterSeq
	for _, se := range replay {
		if se.Seq > lastSent {
			if !sendSeqEvent(se) {
				return
			}
			lastSent = se.Seq
			if se.Event.Type == "done" || se.Event.Type == "suspended" || se.Event.Type == "error" {
				return
			}
		}
	}

	ticker := time.NewTicker(1200 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case <-r.Context().Done():
			// Client refreshed / disconnected: unsubscribe cleanly WITHOUT canceling the background AI run!
			return
		case <-ticker.C:
			_, wErr := w.Write([]byte(": keepalive\n\n"))
			if wErr != nil {
				return
			}
			flusher.Flush()
		case se, open := <-ch:
			if !open {
				return
			}
			if se.Seq > lastSent {
				if !sendSeqEvent(se) {
					return
				}
				lastSent = se.Seq
				if se.Event.Type == "done" {
					return
				}
			}
		}
	}
}

func (s *Server) handleStreamChatRun(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	runID := r.PathValue("runId")
	if _, err := s.assistant.GetRunSnapshot(uid, runID); err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	afterSeq, _ := strconv.Atoi(r.URL.Query().Get("after"))
	s.writeRunSSE(w, r, runID, afterSeq)
}

func (s *Server) handleChatAbort(w http.ResponseWriter, r *http.Request) {
	_, uid := s.withWorkspaceOwner(r)
	var body struct {
		SessionID string `json:"session_id"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	aborted := s.assistant.AbortSession(uid, body.SessionID)
	writeJSON(w, 200, map[string]any{"ok": true, "aborted": aborted})
}

func (s *Server) handleChatStream(w http.ResponseWriter, r *http.Request) {
	if s.opsCtrl != nil {
		if ok, st := s.opsCtrl.AcceptsNewAI(); !ok {
			w.Header().Set("Retry-After", "10")
			writeJSON(w, http.StatusServiceUnavailable, map[string]any{
				"ok":          false,
				"maintenance": true,
				"status":      st,
				"error":       st.Message,
			})
			return
		}
	}
	regUID := auth.UserIDFromContext(r.Context())
	r, wsUID := s.withWorkspaceOwner(r)
	var req ai.ChatRequest
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<20)).Decode(&req); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	var eff auth.ResolvedLLM
	if s.isOfficialRequest(req.LLM) {
		var oErr error
		eff, _, oErr = s.resolveOfficialLLMForUser(regUID, req.LLM.Model, req.LLM.ThinkingLevel)
		if oErr != nil {
			writeErr(w, http.StatusForbidden, oErr.Error())
			return
		}
		req.LLM.Provider = eff.Provider
		req.LLM.BaseURL = eff.BaseURL
		req.LLM.APIKey = eff.APIKey
		req.LLM.Model = eff.Model
		req.LLM.ThinkingLevel = eff.ThinkingLevel
	} else {
		eff = s.resolveLLMWithOverride(regUID, req.LLM)
	}
	if req.DefaultPolicy == "" {
		req.DefaultPolicy = eff.DefaultPolicy
	}
	req.LLM = hydrateLLMOverride(req.LLM, eff)

	lr, _, err := s.assistant.StartBackgroundRun(s.backgroundContext(), wsUID, clientIPFromReq(r), req)
	if err != nil {
		if lr != nil && lr.ID != "" {
			// A run is already active for this session: attach caller cleanly to the active stream
			s.writeRunSSE(w, r, lr.ID, 0)
			return
		}
		writeErr(w, 400, err.Error())
		return
	}
	s.writeRunSSE(w, r, lr.ID, 0)
}

func (s *Server) handleResumeChatRun(w http.ResponseWriter, r *http.Request) {
	if s.opsCtrl != nil {
		if ok, st := s.opsCtrl.AcceptsNewAI(); !ok {
			w.Header().Set("Retry-After", "10")
			writeJSON(w, http.StatusServiceUnavailable, map[string]any{
				"ok":          false,
				"maintenance": true,
				"status":      st,
				"error":       st.Message,
			})
			return
		}
	}
	regUID := auth.UserIDFromContext(r.Context())
	r, wsUID := s.withWorkspaceOwner(r)
	runID := r.PathValue("runId")
	var req struct {
		LLM *ai.LLMOverride `json:"llm,omitempty"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req)
	var eff auth.ResolvedLLM
	if s.isOfficialRequest(req.LLM) {
		var oErr error
		eff, _, oErr = s.resolveOfficialLLMForUser(regUID, req.LLM.Model, req.LLM.ThinkingLevel)
		if oErr != nil {
			writeErr(w, http.StatusForbidden, oErr.Error())
			return
		}
		req.LLM.Provider = eff.Provider
		req.LLM.BaseURL = eff.BaseURL
		req.LLM.APIKey = eff.APIKey
		req.LLM.Model = eff.Model
		req.LLM.ThinkingLevel = eff.ThinkingLevel
	} else {
		eff = s.resolveLLMWithOverride(regUID, req.LLM)
	}
	llm := hydrateLLMOverride(req.LLM, eff)

	lr, _, err := s.assistant.ResumeSuspendedRun(s.backgroundContext(), wsUID, clientIPFromReq(r), runID, llm)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	s.writeRunSSE(w, r, lr.ID, 0)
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
		if s.authSvc != nil && s.authSvc.LockManager() != nil {
			if lErr := s.authSvc.LockManager().CheckVaultUnlocked(parts[0], "artifacts", parts[1]); lErr != nil {
				writeKBError(w, http.StatusLocked, lErr)
				return
			}
		}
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
	rel := strings.TrimPrefix(filepath.ToSlash(filepath.Clean("/"+r.URL.Path)), "/")
	if (strings.HasPrefix(rel, "oauth/") || strings.HasPrefix(rel, "share/")) && strings.Contains(rel, "assets/") {
		idx := strings.Index(rel, "assets/")
		rel = rel[idx:]
	}
	if strings.HasPrefix(rel, "oauth/") || strings.HasPrefix(rel, "share/") {
		base := filepath.Base(rel)
		if base == "logos.png" || strings.HasSuffix(base, ".svg") || strings.HasSuffix(base, ".ico") {
			rel = base
		}
	}
	clean := filepath.Clean(rel)
	if clean == "." || clean == "" || strings.HasPrefix(clean, "..") || strings.HasPrefix(rel, "oauth/callback") {
		clean = "index.html"
	}
	target := filepath.Join(s.webDir, filepath.FromSlash(clean))
	if st, err := os.Stat(target); err == nil && !st.IsDir() {
		http.ServeFile(w, r, target)
		return
	}
	http.ServeFile(w, r, filepath.Join(s.webDir, "index.html"))
}
