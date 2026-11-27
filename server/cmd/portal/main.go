package main

import (
	"errors"
	"flag"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func main() {
	addrFlag := flag.String("addr", "", "HTTP listen address override (default :4005)")
	portalDirFlag := flag.String("portal-dir", "", "Portal static directory")
	appDirFlag := flag.String("app-dir", "", "Built web app dist directory")
	backendFlag := flag.String("backend", "", "Logos API server URL for reverse proxy fallback")
	flag.Parse()

	addr := firstNonEmpty(*addrFlag, os.Getenv("LOGOS_PORTAL_ADDR"), ":4005")
	baseDir := detectBaseDir()
	portalDir := firstNonEmpty(*portalDirFlag, os.Getenv("LOGOS_PORTAL_DIR"), firstExistingDir(
		filepath.Join(baseDir, "portal"),
		"/opt/logos-web/portal",
	))
	appDir := firstNonEmpty(*appDirFlag, os.Getenv("LOGOS_WEB_APP_DIR"), firstExistingDir(
		filepath.Join(baseDir, "web", "dist"),
		"/opt/logos-web/app",
	))
	backendRaw := firstNonEmpty(*backendFlag, os.Getenv("LOGOS_BACKEND_URL"), "http://127.0.0.1:4006")

	backendURL, err := url.Parse(backendRaw)
	if err != nil {
		log.Fatalf("invalid backend url %q: %v", backendRaw, err)
	}
	apiProxy := httputil.NewSingleHostReverseProxy(backendURL)
	apiProxy.FlushInterval = -1 // Preserve real-time SSE streaming when hit directly on :4005

	mux := http.NewServeMux()
	mux.HandleFunc("/api/", apiProxy.ServeHTTP)
	mux.HandleFunc("/artifacts/", apiProxy.ServeHTTP)
	mux.HandleFunc("/downloads/", apiProxy.ServeHTTP)

	// Portal lives under /portal/ (like DawnOS's /wiki/); trailing slash guarantees relative ./assets resolve cleanly.
	mux.HandleFunc("/portal", func(w http.ResponseWriter, r *http.Request) {
		target := "/portal/"
		if r.URL.RawQuery != "" {
			target += "?" + r.URL.RawQuery
		}
		http.Redirect(w, r, target, http.StatusFound)
	})
	mux.HandleFunc("/portal/", func(w http.ResponseWriter, r *http.Request) {
		servePortal(w, r, portalDir)
	})

	// Convenience redirect if /app is visited
	mux.HandleFunc("/app", func(w http.ResponseWriter, r *http.Request) {
		target := "/"
		if r.URL.RawQuery != "" {
			target += "?" + r.URL.RawQuery
		}
		http.Redirect(w, r, target, http.StatusFound)
	})
	mux.HandleFunc("/app/", func(w http.ResponseWriter, r *http.Request) {
		target := "/"
		if r.URL.RawQuery != "" {
			target += "?" + r.URL.RawQuery
		}
		http.Redirect(w, r, target, http.StatusFound)
	})

	// Root / and all Web App SPA routes (including /oauth/callback)
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		serveWebApp(w, r, appDir)
	})

	srv := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: 15 * time.Second,
	}

	log.Printf("[Logos Web+Portal] 已启动 -> http://0.0.0.0%s (root=/ -> app=%s, /portal/ -> portal=%s, backend=%s)", addr, appDir, portalDir, backendRaw)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("portal server error: %v", err)
	}
}

func serveWebApp(w http.ResponseWriter, r *http.Request, appDir string) {
	if appDir == "" {
		http.Error(w, "Web app directory not configured", http.StatusServiceUnavailable)
		return
	}
	rel := strings.TrimPrefix(filepath.ToSlash(filepath.Clean("/"+r.URL.Path)), "/")

	// Handle relative Vite assets resolved under nested /oauth/* or /share/* paths (base: './')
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

	if rel == "" || rel == "." || strings.HasPrefix(rel, "oauth/callback") {
		serveNoCacheHTML(w, r, filepath.Join(appDir, "index.html"))
		return
	}
	candidate := filepath.Join(appDir, filepath.FromSlash(rel))
	if st, err := os.Stat(candidate); err == nil && !st.IsDir() {
		if rel == "index.html" {
			serveNoCacheHTML(w, r, candidate)
		} else {
			http.ServeFile(w, r, candidate)
		}
		return
	}
	if strings.HasPrefix(rel, "assets/") || strings.Contains(filepath.Base(rel), ".") {
		http.NotFound(w, r)
		return
	}
	serveNoCacheHTML(w, r, filepath.Join(appDir, "index.html"))
}

func servePortal(w http.ResponseWriter, r *http.Request, portalDir string) {
	if portalDir == "" {
		http.Error(w, "Portal directory not configured", http.StatusServiceUnavailable)
		return
	}
	rel := strings.TrimPrefix(r.URL.Path, "/portal/")
	rel = strings.TrimPrefix(filepath.ToSlash(filepath.Clean("/"+rel)), "/")
	if rel == "" || rel == "." {
		serveNoCacheHTML(w, r, filepath.Join(portalDir, "index.html"))
		return
	}
	candidate := filepath.Join(portalDir, filepath.FromSlash(rel))
	if st, err := os.Stat(candidate); err == nil {
		if st.IsDir() {
			idx := filepath.Join(candidate, "index.html")
			if ist, iErr := os.Stat(idx); iErr == nil && !ist.IsDir() {
				serveNoCacheHTML(w, r, idx)
				return
			}
		} else {
			if strings.HasSuffix(strings.ToLower(candidate), ".html") {
				serveNoCacheHTML(w, r, candidate)
			} else {
				http.ServeFile(w, r, candidate)
			}
			return
		}
	}
	http.NotFound(w, r)
}

func serveNoCacheHTML(w http.ResponseWriter, r *http.Request, p string) {
	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	http.ServeFile(w, r, p)
}

func detectBaseDir() string {
	if cwd, err := os.Getwd(); err == nil {
		if _, err := os.Stat(filepath.Join(cwd, "portal")); err == nil {
			return cwd
		}
		if _, err := os.Stat(filepath.Join(filepath.Dir(cwd), "portal")); err == nil {
			return filepath.Dir(cwd)
		}
	}
	if exe, err := os.Executable(); err == nil {
		return filepath.Dir(exe)
	}
	return "."
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func firstExistingDir(cands ...string) string {
	for _, c := range cands {
		if st, err := os.Stat(c); err == nil && st.IsDir() {
			return c
		}
	}
	return ""
}
