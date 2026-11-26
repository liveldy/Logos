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
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/monitor"
	"logos-server/internal/tools"
)

func main() {
	baseDirFlag := flag.String("base-dir", "", "Base working directory (default auto-detect)")
	portFlag := flag.Int("port", 0, "HTTP listen port override")
	webDirFlag := flag.String("web-dir", "", "Optional built web frontend directory")
	cloudFlag := flag.Bool("cloud-mode", false, "Enable multi-tenant cloud authentication and 64MB quota mode")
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
	srv := api.NewServer(cfg, authSvc, kbMgr, reg, asst, pyWorker, pdfExporter, bus, webDir)

	addr := fmt.Sprintf("%s:%d", snap.Host, snap.Port)
	httpServer := &http.Server{
		Addr:              addr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 15 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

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

	// Report live telemetry & OAuth redirect URI binding to Holos Ecosystem Monitor if configured.
	monitor.StartHolosReporter(ctx, cfg, store, api.CurrentAppVersion, func(mCtx context.Context) monitor.MetricsSnapshot {
		snap := monitor.MetricsSnapshot{
			PythonWorkerUp: pyWorker.Healthy(mCtx),
		}
		_ = store.DB.QueryRow(`SELECT COUNT(*) FROM users`).Scan(&snap.UsersCount)
		_ = store.DB.QueryRow(`SELECT COUNT(*) FROM books`).Scan(&snap.BooksCount)
		_ = store.DB.QueryRow(`SELECT COUNT(*) FROM documents`).Scan(&snap.DocsCount)
		return snap
	})

	<-ctx.Done()
	log.Println("[Logos] 正在优雅关闭服务端...")
	shutCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = httpServer.Shutdown(shutCtx)
}
