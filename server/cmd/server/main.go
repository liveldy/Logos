package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"logos-server/internal/ai"
	"logos-server/internal/api"
	"logos-server/internal/audit"
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/infovault"
	"logos-server/internal/kb"
	"logos-server/internal/monitor"
	"logos-server/internal/ops"
	"logos-server/internal/runtimecfg"
	"logos-server/internal/scheduler"
	"logos-server/internal/share"
	"logos-server/internal/storage"
	"logos-server/internal/tools"
)

func main() {
	baseDirFlag := flag.String("base-dir", "", "Base working directory (default auto-detect)")
	portFlag := flag.Int("port", 0, "HTTP listen port override")
	webDirFlag := flag.String("web-dir", "", "Optional built web frontend directory")
	cloudFlag := flag.Bool("cloud-mode", false, "Enable multi-tenant cloud authentication and per-user cloud quota mode")
	flag.Parse()

	baseDir := *baseDirFlag
	if baseDir == "" {
		if cwd, err := os.Getwd(); err == nil {
			if _, err := os.Stat(filepath.Join(cwd, "worker", "worker_app.py")); err == nil {
				baseDir = cwd
			} else if _, err := os.Stat(filepath.Join(filepath.Dir(cwd), "worker", "worker_app.py")); err == nil {
				baseDir = filepath.Dir(cwd)
			} else if exe, err := os.Executable(); err == nil {
				baseDir = filepath.Dir(exe)
			} else {
				baseDir = cwd
			}
		}
	}

	cfg, err := config.Load(baseDir)
	if err != nil {
		log.Fatalf("load config failed: %v", err)
	}
	if *portFlag > 0 {
		cfg.Port = *portFlag
	}
	if *cloudFlag {
		cfg.CloudMode = true
	}

	webDir := *webDirFlag
	if webDir == "" {
		cand := filepath.Join(baseDir, "web", "dist")
		if st, err := os.Stat(cand); err == nil && st.IsDir() {
			webDir = cand
		}
	}

	store, err := db.Open(cfg.Snapshot().DataDir)
	if err != nil {
		log.Fatalf("open sqlite failed: %v", err)
	}
	defer store.Close()

	authSvc, err := auth.NewService(cfg, store)
	if err != nil {
		log.Fatalf("init auth service failed: %v", err)
	}

	objStore, err := storage.NewFromConfig(cfg)
	if err != nil {
		log.Fatalf("init object storage failed: %v", err)
	}
	authSvc.SetObjectStore(objStore)
	if objStore.Enabled() {
		log.Printf("[Logos] 对象存储已启用: Aliyun OSS (bucket=%s, prefix=%s)", objStore.Bucket(), objStore.Prefix())
	} else {
		log.Printf("[Logos] 对象存储未配置 OSS，当前使用本地文件系统模式")
	}

	bus := api.NewBroadcaster()
	kbMgr, err := kb.NewManager(store, cfg, bus.Publish)
	if err != nil {
		log.Fatalf("init knowledge base failed: %v", err)
	}
	kbMgr.SetQuotaChecker(authSvc.CheckQuota)
	kbMgr.SetEditTracker(func(ownerID, oldContent, newContent string) {
		if delta := auth.DiffAddedRunes(oldContent, newContent); delta > 0 {
			_ = authSvc.RecordEditedChars(ownerID, delta)
		}
	})

	pyWorker := tools.NewPyWorker(cfg)
	defer pyWorker.Close()

	reg := tools.NewRegistry(store)
	reg.SetUsageChecker(func(ownerID, toolID string) error {
		return authSvc.CheckAndConsumeToolCall(ownerID, toolID)
	})
	snap := cfg.Snapshot()
	diagTool := tools.NewDiagramTool(cfg, pyWorker)
	imgDiagTool := tools.NewImageToDiagramTool(cfg, pyWorker, diagTool)
	diagTool.SetImageConverter(imgDiagTool)
	pdfExporter := tools.NewPDFExporter(cfg, diagTool, pyWorker)
	docConvTool := tools.NewDocConverterTool(cfg, pyWorker, pdfExporter, diagTool)
	docConvTool.SetRegistry(reg)
	docConvTool.SetLockManager(authSvc.LockManager())
	docConvTool.SetObjectStore(objStore)
	diagTool.SetRegistry(reg)
	imgDiagTool.SetRegistry(reg)
	imgDiagTool.SetLockManager(authSvc.LockManager())
	reg.Register(docConvTool, snap.MaxConcurrentOCR)
	reg.Register(tools.NewWebDownloadTool(cfg, authSvc.CheckQuota), snap.MaxConcurrentSearch)
	reg.Register(tools.NewMetaSearchTool(cfg), snap.MaxConcurrentSearch)
	reg.Register(diagTool, snap.MaxConcurrentOCR)
	reg.Register(imgDiagTool, snap.MaxConcurrentOCR)
	reg.Register(tools.NewControlTransformTool(cfg), snap.MaxConcurrentAI)
	reg.Register(tools.NewQuizTool(cfg), snap.MaxConcurrentAI)
	reg.Register(tools.NewResumeTool(pdfExporter), snap.MaxConcurrentAI)
	if err := reg.InitManagedTools(); err != nil {
		log.Printf("[warn] init managed tools failed: %v", err)
	}

	auditLogger := audit.NewLogger(store)
	convJobs := tools.NewConvertJobManager(store, reg, docConvTool, auditLogger)

	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	asst.SetAuditLogger(auditLogger)
	asst.SetPyWorker(pyWorker)
	bgCtx, bgCancel := context.WithCancel(context.Background())
	defer bgCancel()

	schedSvc := scheduler.NewService(store)
	asst.SetSchedulerService(schedSvc)
	asst.SetSchedulerBinder(schedSvc.BindPlanItem)

	asst.SetEventHook(func(ownerID, evtType string, payload any) {
		switch m := payload.(type) {
		case map[string]any:
			m["owner_id"] = ownerID
			bus.Publish(evtType, m)
			if evtType == "assistant_done" || evtType == "doc_convert_done" || evtType == "diagram_render_done" {
				evtID := fmt.Sprintf("%v", m["run_id"])
				if evtID == "" || evtID == "<nil>" {
					evtID = fmt.Sprintf("%v", m["tc_id"])
				}
				sum := fmt.Sprintf("%v", m["session_title"])
				if s2, ok := m["summary"].(string); ok && s2 != "" {
					sum = s2
				}
				go schedSvc.EmitEvent(bgCtx, ownerID, evtType, evtID, sum, m)
			}
		default:
			bus.Publish(evtType, map[string]any{"owner_id": ownerID, "payload": payload})
		}
	})
	convJobs.SetUpdateHook(func(ownerID string, job *tools.ToolJob) {
		bus.Publish("convert_job_updated", map[string]any{
			"owner_id":        ownerID,
			"id":              job.ID,
			"job_id":          job.ID,
			"status":          job.Status,
			"filename":        job.Filename,
			"mode":            job.Mode,
			"progress":        job.Progress,
			"processed_pages": job.ProcessedPages,
			"total_pages":     job.TotalPages,
			"stage":           job.Stage,
			"error":           job.Error,
		})
		if job.Status == "completed" {
			go schedSvc.EmitEvent(bgCtx, ownerID, "doc_convert_done", job.ID, job.Filename, map[string]any{
				"job_id":   job.ID,
				"filename": job.Filename,
				"mode":     job.Mode,
			})
		}
	})

	shareMgr := share.NewManager(store, cfg, kbMgr, authSvc, bus.Publish)
	shareMgr.SetObjectStore(objStore)
	_ = shareMgr.EnsureShareAPIToken()
	if _, err := shareMgr.EnsureOfficialDocsCollection(); err != nil {
		log.Printf("[share] warning: ensure official docs collection: %v", err)
	}
	shareMgr.SyncAllApprovedContributions()
	asst.SetShareManager(aiShareAdapter{mgr: shareMgr})

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	opsCtrl := ops.NewMaintenanceController(api.CurrentAppVersion)
	opsCtrl.SetCounters(asst.ActiveRunCount, convJobs.ActiveJobCount)

	// Report live telemetry, OAuth redirects & Shared Zone moderation panels to Holos Monitor.
	var srv *api.Server
	runtimeCfg := runtimecfg.NewManager(store)
	infoVaultSvc := infovault.NewService(store)
	asst.SetRuntimeConfig(runtimeCfg)
	asst.SetInfoVaultService(infoVaultSvc)

	holosCtrl := monitor.StartHolosReporter(ctx, cfg, store, api.CurrentAppVersion, func(mCtx context.Context) monitor.MetricsSnapshot {
		ms := monitor.MetricsSnapshot{
			PythonWorkerUp: pyWorker.Healthy(mCtx),
		}
		_ = store.DB.QueryRow(`SELECT COUNT(*) FROM users`).Scan(&ms.UsersCount)
		_ = store.DB.QueryRow(`SELECT COUNT(*) FROM books`).Scan(&ms.BooksCount)
		_ = store.DB.QueryRow(`SELECT COUNT(*) FROM documents`).Scan(&ms.DocsCount)
		rawPanels, shareStats := shareMgr.BuildHolosPanels()
		ms.SharesTotal = shareStats.Total
		ms.SharesPending = shareStats.Pending
		ms.SharesApproved = shareStats.Approved
		panels := make([]monitor.Panel, 0, len(rawPanels)+1)
		if userSums, logTotal, logErrors, lErr := auditLogger.SummarizeByUser(20); lErr == nil {
			logItems := []monitor.PanelItem{
				{
					ID:       "__all__",
					Title:    "全站云端活动汇总",
					Subtitle: fmt.Sprintf("累计记录 %d 条 · 异常/错误 %d 条 · 包含认证、AI 助手、转换、知识库与共享区操作", logTotal, logErrors),
					Status:   fmt.Sprintf("%d 条", logTotal),
				},
			}
			for _, us := range userSums {
				uidKey := us.UserID
				if uidKey == "" {
					uidKey = "all"
				}
				st := "正常"
				if us.ErrorCount > 0 {
					st = fmt.Sprintf("%d 异常", us.ErrorCount)
				}
				logItems = append(logItems, monitor.PanelItem{
					ID:       "user:" + uidKey,
					Title:    us.UserLabel,
					Subtitle: fmt.Sprintf("日志 %d 条 · 异常 %d 条 · 最近活动 %s", us.TotalCount, us.ErrorCount, us.LastAt),
					Status:   st,
				})
			}
			panels = append(panels, monitor.Panel{
				ID:          "cloud_logs",
				Title:       "统一云端运行日志（仅管理员）",
				Description: "集中审计记录所有云端用户的操作与系统状态，支持按用户或关键词检索查看并导出 CSV / JSON（客户端与游客均不可见）。",
				Items:       logItems,
				Actions: []monitor.PanelAction{
					{
						ID:    "view_logs",
						Label: "查看全站日志",
						Style: "primary",
						Scope: "panel",
					},
					{
						ID:          "filter_logs",
						Label:       "检索筛选日志",
						Style:       "ghost",
						Scope:       "panel",
						InputPrompt: "输入筛选条件（支持关键词或 user=用户名/邮箱 level=error|warn|info category=auth|kb|chat|tools|share|quota）：",
					},
					{
						ID:    "export_logs_csv",
						Label: "导出日志 (CSV)",
						Style: "ghost",
						Scope: "panel",
					},
					{
						ID:    "export_logs_json",
						Label: "导出日志 (JSON)",
						Style: "ghost",
						Scope: "panel",
					},
					{
						ID:    "view_user_logs",
						Label: "查看日志",
						Style: "primary",
						Scope: "item",
					},
					{
						ID:    "export_user_logs",
						Label: "导出 CSV",
						Style: "ghost",
						Scope: "item",
					},
				},
			})
		}
		for _, p := range rawPanels {
			items := make([]monitor.PanelItem, 0, len(p.Items))
			for _, it := range p.Items {
				items = append(items, monitor.PanelItem{
					ID:       it.ID,
					Title:    it.Title,
					Subtitle: it.Subtitle,
					Status:   it.Status,
				})
			}
			acts := make([]monitor.PanelAction, 0, len(p.Actions))
			for _, a := range p.Actions {
				acts = append(acts, monitor.PanelAction{
					ID:               a.ID,
					Label:            a.Label,
					Style:            a.Style,
					Scope:            a.Scope,
					Confirm:          a.Confirm,
					InputPrompt:      a.InputPrompt,
					ModalFetchAction: a.ModalFetchAction,
				})
			}
			panels = append(panels, monitor.Panel{
				ID:          p.ID,
				Title:       p.Title,
				Description: p.Description,
				Items:       items,
				Actions:     acts,
			})
		}
		panels = append(panels, opsCtrl.BuildHolosPanel(), reg.BuildEnginesHolosPanel(), reg.BuildHolosPanel(), asst.BuildHolosChatTelemetryPanel())
		if srv != nil {
			panels = append(panels, srv.BuildHolosRuntimeConfigPanels()...)
		}
		ms.HolosPanels = panels
		ms.UserAccounts = api.CollectHolosUserAccounts(store, authSvc, 100)
		return ms
	})
	shareMgr.SetOnChange(holosCtrl.SyncNow)
	opsCtrl.SetOnChange(func(st ops.Status) {
		bus.Publish("server_maintenance", st)
		holosCtrl.SyncNow()
	})
	reg.SetOnChange(func() {
		bus.Publish("tools_updated", map[string]any{"updated": true})
		bus.Publish("engines_updated", map[string]any{"engines": reg.ListManagedEngines()})
		holosCtrl.SyncNow()
	})

	srv = api.NewServer(cfg, authSvc, kbMgr, shareMgr, holosCtrl, reg, asst, pyWorker, pdfExporter, bus, webDir)
	srv.SetRuntimeConfig(runtimeCfg)
	srv.SetInfoVaultService(infoVaultSvc)
	holosCtrl.SetEntriesBuilder(srv.BuildAppCenterEntries)
	srv.SetAuditLogger(auditLogger)
	srv.SetConvertJobManager(convJobs)
	srv.SetOpsController(opsCtrl)
	srv.SetBackgroundContext(bgCtx)
	srv.SetSchedulerService(schedSvc)
	schedSvc.Start(bgCtx)

	addr := fmt.Sprintf("%s:%d", snap.Host, snap.Port)
	httpServer := &http.Server{
		Addr:              addr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 15 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		log.Printf("[Logos] 服务端已启动 -> http://127.0.0.1:%d (cloud_mode=%v)", snap.Port, snap.CloudMode)
		for _, u := range config.LocalLANURLs(snap.Port) {
			log.Printf("[Logos] 局域网访问 / 移动端连接地址 -> %s", u)
		}
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("http server error: %v", err)
		}
	}()

	// Pre-warm Python Worker asynchronously so first OCR / image-to-diagram request responds with minimal latency.
	go func() {
		wCtx, wCancel := context.WithTimeout(ctx, 30*time.Second)
		defer wCancel()
		_ = pyWorker.EnsureStarted(wCtx)
	}()

	<-ctx.Done()
	log.Println("[Logos] 收到退出/更新信号，启动停服保护与任务排空...")
	opsCtrl.SetState(ops.StateUpdating, "服务器正在更新或重启，已停止新 AI 任务接入，正在保护活跃任务收尾...", 20, "signal")
	time.Sleep(250 * time.Millisecond)

	remAI, remJobs := opsCtrl.WaitAndDrain(context.Background(), 40*time.Second)
	if remAI > 0 || remJobs > 0 {
		log.Printf("[Logos] 排空超时（仍有 AI=%d, 转换=%d），正在挂起并保存进度...", remAI, remJobs)
		asst.SuspendActiveRuns()
	}
	bgCancel()
	shutCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = httpServer.Shutdown(shutCtx)
}

type aiShareAdapter struct {
	mgr *share.Manager
}

func (a aiShareAdapter) GetShareContextForAI(id, viewerID string) (*ai.ShareItemContext, error) {
	item, err := a.mgr.GetItem(id, viewerID, true)
	if err != nil {
		return nil, err
	}
	ctx := &ai.ShareItemContext{
		ID:          item.ID,
		Kind:        item.Kind,
		Title:       item.Title,
		AuthorName:  item.AuthorName,
		Description: item.Description,
		Content:     item.Content,
	}
	if item.BookMeta != nil && len(item.BookMeta.Chapters) > 0 {
		ctx.Chapters = make([]ai.ShareChapterInfo, 0, len(item.BookMeta.Chapters))
		for _, ch := range item.BookMeta.Chapters {
			ctx.Chapters = append(ctx.Chapters, ai.ShareChapterInfo{
				Title:     ch.Title,
				GroupName: ch.GroupName,
				Content:   ch.Content,
			})
		}
	}
	if item.Kind == share.KindImage {
		if fp, _, rErr := a.mgr.ResolveImageFile(id, viewerID); rErr == nil {
			ctx.ImagePath = fp
		}
	}
	return ctx, nil
}
