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
	"strings"
	"syscall"
	"time"

	"logos-server/internal/ai"
	"logos-server/internal/api"
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/monitor"
	"logos-server/internal/share"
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

	bus := api.NewBroadcaster()
	kbMgr, err := kb.NewManager(store, cfg, bus.Publish)
	if err != nil {
		log.Fatalf("init knowledge base failed: %v", err)
	}
	kbMgr.SetQuotaChecker(authSvc.CheckQuota)

	pyWorker := tools.NewPyWorker(cfg)
	defer pyWorker.Close()

	reg := tools.NewRegistry(store)
	snap := cfg.Snapshot()
	diagTool := tools.NewDiagramTool(cfg, pyWorker)
	imgDiagTool := tools.NewImageToDiagramTool(cfg, pyWorker, diagTool)
	diagTool.SetImageConverter(imgDiagTool)
	pdfExporter := tools.NewPDFExporter(cfg, diagTool, pyWorker)
	reg.Register(tools.NewDocConverterTool(cfg, pyWorker, pdfExporter, diagTool), snap.MaxConcurrentOCR)
	reg.Register(tools.NewMetaSearchTool(cfg), snap.MaxConcurrentSearch)
	reg.Register(diagTool, snap.MaxConcurrentOCR)
	reg.Register(imgDiagTool, snap.MaxConcurrentOCR)
	reg.Register(tools.NewControlTransformTool(cfg), snap.MaxConcurrentAI)
	reg.Register(tools.NewQuizTool(cfg), snap.MaxConcurrentAI)

	asst := ai.NewAssistant(cfg, store, kbMgr, reg)
	shareMgr := share.NewManager(store, cfg, kbMgr, authSvc, bus.Publish)
	_ = shareMgr.EnsureShareAPIToken()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// Report live telemetry, OAuth redirects & Shared Zone moderation panels to Holos Monitor.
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
		if userRows, uErr := authSvc.ListUsersForMonitor(); uErr == nil {
			ms.UsersCount = len(userRows)
			uItems := make([]monitor.PanelItem, 0, len(userRows))
			for _, u := range userRows {
				label := strings.TrimSpace(u.DisplayName)
				if label == "" {
					label = strings.TrimSpace(u.Username)
				}
				if label == "" {
					label = strings.TrimSpace(u.Email)
				}
				if label == "" {
					label = u.ID
				}
				pct := 0.0
				if u.QuotaBytes > 0 {
					pct = float64(u.UsedBytes) * 100 / float64(u.QuotaBytes)
				}
				status := auth.FormatBytes(u.QuotaBytes)
				if u.QuotaBytes > 0 && u.UsedBytes >= u.QuotaBytes {
					status = "over_quota"
				}
				ident := u.Email
				if ident == "" {
					ident = u.Username
				}
				if ident == "" {
					ident = u.ID
				}
				uItems = append(uItems, monitor.PanelItem{
					ID:       u.ID,
					Title:    label,
					Subtitle: fmt.Sprintf("账号: %s | 已用: %s / 配额: %s (%.1f%%)", ident, auth.FormatBytes(u.UsedBytes), auth.FormatBytes(u.QuotaBytes), pct),
					Status:   status,
				})
			}
			panels = append(panels, monitor.Panel{
				ID:          "users_quota",
				Title:       "云端用户空间配额管理",
				Description: "查看 Logos 云端用户的空间占用与当前配额，可修改单用户或批量调整全员云端配额。",
				Items:       uItems,
				Actions: []monitor.PanelAction{
					{
						ID:          "set_quota",
						Label:       "修改配额",
						Style:       "primary",
						Scope:       "item",
						InputPrompt: "请输入新配额（默认按 MB 计如 128、256，或带单位如 512MB、1GB；输入 default 恢复 64MB）",
					},
					{
						ID:    "set_quota_256mb",
						Label: "扩容至 256MB",
						Style: "ghost",
						Scope: "item",
					},
					{
						ID:      "reset_quota",
						Label:   "恢复 64MB",
						Style:   "danger",
						Scope:   "item",
						Confirm: "确认将该用户的云端存储配额恢复为默认 64 MB？",
					},
					{
						ID:          "set_all_quota",
						Label:       "批量调整全员配额",
						Style:       "ghost",
						Scope:       "panel",
						Confirm:     "此操作将统一调整全部已有 Logos 云端用户的配额上限，是否继续？",
						InputPrompt: "请输入统一配额（默认按 MB 计如 128、512MB、1GB；输入 default 恢复 64MB）",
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
		ms.HolosPanels = panels
		return ms
	})
	shareMgr.SetOnChange(holosCtrl.SyncNow)

	srv := api.NewServer(cfg, authSvc, kbMgr, shareMgr, holosCtrl, reg, asst, pyWorker, pdfExporter, bus, webDir)

	addr := fmt.Sprintf("%s:%d", snap.Host, snap.Port)
	httpServer := &http.Server{
		Addr:              addr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 15 * time.Second,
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
	log.Println("[Logos] 正在优雅关闭服务端...")
	shutCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = httpServer.Shutdown(shutCtx)
}
