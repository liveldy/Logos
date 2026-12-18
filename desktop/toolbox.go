package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	wailsrt "github.com/wailsapp/wails/v2/pkg/runtime"
)

var validToolIDRe = regexp.MustCompile(`^[a-z0-9_-]{1,48}$`)

type desktopToolManifest struct {
	ToolID      string `json:"tool_id"`
	Version     string `json:"version"`
	Sha256      string `json:"sha256"`
	SizeBytes   int64  `json:"size_bytes"`
	InstalledAt string `json:"installed_at"`
}

func resolveDesktopToolboxRoot() string {
	cfgDir, err := os.UserConfigDir()
	if err != nil || strings.TrimSpace(cfgDir) == "" {
		cfgDir = os.TempDir()
	}
	dir := filepath.Join(cfgDir, editionAppDataFolder, "toolbox")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

// GetLocalToolboxStatus returns installed local decoupled tool packages on this Windows client.
func (a *App) GetLocalToolboxStatus() map[string]map[string]any {
	out := map[string]map[string]any{}
	root := resolveDesktopToolboxRoot()
	entries, err := os.ReadDir(root)
	if err != nil {
		return out
	}
	for _, ent := range entries {
		if !ent.IsDir() {
			continue
		}
		tid := ent.Name()
		if !validToolIDRe.MatchString(tid) {
			continue
		}
		entryFile := filepath.Join(root, tid, "index.js")
		st, err := os.Stat(entryFile)
		if err != nil || st.IsDir() || st.Size() == 0 {
			continue
		}
		item := map[string]any{
			"installed":  true,
			"size_bytes": st.Size(),
		}
		if rawMan, err := os.ReadFile(filepath.Join(root, tid, "manifest.json")); err == nil {
			var man desktopToolManifest
			if json.Unmarshal(rawMan, &man) == nil {
				item["version"] = man.Version
				item["sha256"] = man.Sha256
				item["installed_at"] = man.InstalledAt
			}
		}
		out[tid] = item
	}
	return out
}

// InstallToolboxPackage downloads a decoupled tool bundle from the Logos server into local cache.
func (a *App) InstallToolboxPackage(toolID, downloadURL, version, expectedSha256, authToken string) (map[string]any, error) {
	tid := strings.ToLower(strings.TrimSpace(toolID))
	if !validToolIDRe.MatchString(tid) {
		return nil, fmt.Errorf("invalid tool id: %s", toolID)
	}
	targetURL := strings.TrimSpace(downloadURL)
	if targetURL == "" {
		targetURL = unifiedCloudServerURL + "/api/toolbox/packages/" + tid + "/index.js"
	} else if strings.HasPrefix(targetURL, "/") {
		targetURL = strings.TrimRight(unifiedCloudServerURL, "/") + targetURL
	}

	req, err := http.NewRequest(http.MethodGet, targetURL, nil)
	if err != nil {
		return nil, err
	}
	if tok := strings.TrimSpace(authToken); tok != "" {
		req.Header.Set("Authorization", "Bearer "+tok)
	}
	client := &http.Client{Timeout: 45 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("download toolbox package %s failed: HTTP %d", tid, resp.StatusCode)
	}

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 24<<20))
	if err != nil {
		return nil, err
	}
	if len(raw) == 0 {
		return nil, fmt.Errorf("empty toolbox package for %s", tid)
	}

	sum := sha256.Sum256(raw)
	actualSha := hex.EncodeToString(sum[:])
	if exp := strings.ToLower(strings.TrimSpace(expectedSha256)); exp != "" && actualSha != exp {
		return nil, fmt.Errorf("toolbox package %s checksum mismatch", tid)
	}

	toolDir := filepath.Join(resolveDesktopToolboxRoot(), tid)
	if err := os.MkdirAll(toolDir, 0o755); err != nil {
		return nil, err
	}
	tmpFile := filepath.Join(toolDir, "index.js.tmp")
	finalFile := filepath.Join(toolDir, "index.js")
	if err := os.WriteFile(tmpFile, raw, 0o644); err != nil {
		return nil, err
	}
	if err := os.Rename(tmpFile, finalFile); err != nil {
		_ = os.Remove(finalFile)
		if err2 := os.Rename(tmpFile, finalFile); err2 != nil {
			return nil, err2
		}
	}

	now := time.Now().UTC().Format(time.RFC3339)
	man := desktopToolManifest{
		ToolID:      tid,
		Version:     version,
		Sha256:      actualSha,
		SizeBytes:   int64(len(raw)),
		InstalledAt: now,
	}
	manBytes, _ := json.MarshalIndent(man, "", "  ")
	_ = os.WriteFile(filepath.Join(toolDir, "manifest.json"), manBytes, 0o644)

	if a != nil && a.ctx != nil {
		wailsrt.EventsEmit(a.ctx, "logos-toolbox-local-updated", map[string]any{
			"tool_id":    tid,
			"installed":  true,
			"version":    version,
			"sha256":     actualSha,
			"size_bytes": len(raw),
		})
	}
	return map[string]any{
		"ok":         true,
		"tool_id":    tid,
		"version":    version,
		"sha256":     actualSha,
		"size_bytes": len(raw),
	}, nil
}

// UninstallToolboxPackage removes locally cached decoupled tool files on Desktop.
func (a *App) UninstallToolboxPackage(toolID string) error {
	tid := strings.ToLower(strings.TrimSpace(toolID))
	if !validToolIDRe.MatchString(tid) {
		return fmt.Errorf("invalid tool id")
	}
	toolDir := filepath.Join(resolveDesktopToolboxRoot(), tid)
	_ = os.RemoveAll(toolDir)
	if a != nil && a.ctx != nil {
		wailsrt.EventsEmit(a.ctx, "logos-toolbox-local-updated", map[string]any{
			"tool_id":   tid,
			"installed": false,
		})
	}
	return nil
}

func (a *App) handleCustomAssets(w http.ResponseWriter, r *http.Request) {
	if strings.HasPrefix(r.URL.Path, "/__local_preview/") {
		tok := strings.TrimSpace(strings.TrimPrefix(r.URL.Path, "/__local_preview/"))
		if !validToolIDRe.MatchString(tok) {
			http.NotFound(w, r)
			return
		}
		target, ok := a.lookupLocalPreviewFile(tok)
		if !ok || strings.TrimSpace(target) == "" {
			http.NotFound(w, r)
			return
		}
		st, err := os.Stat(target)
		if err != nil || st.IsDir() {
			http.NotFound(w, r)
			return
		}
		f, err := os.Open(target)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer f.Close()
		w.Header().Set("Content-Type", detectPreviewMimeType(target))
		w.Header().Set("Cache-Control", "no-store")
		http.ServeContent(w, r, filepath.Base(target), st.ModTime(), f)
		return
	}
	if !strings.HasPrefix(r.URL.Path, "/__local_toolbox/") {
		http.NotFound(w, r)
		return
	}
	rel := strings.TrimPrefix(r.URL.Path, "/__local_toolbox/")
	parts := strings.SplitN(rel, "/", 2)
	if len(parts) < 1 || !validToolIDRe.MatchString(strings.ToLower(parts[0])) {
		http.NotFound(w, r)
		return
	}
	tid := strings.ToLower(parts[0])
	assetName := "index.js"
	if len(parts) == 2 && strings.TrimSpace(parts[1]) != "" {
		assetName = filepath.ToSlash(filepath.Clean("/" + parts[1]))
		assetName = strings.TrimPrefix(assetName, "/")
	}
	if assetName == "" || strings.Contains(assetName, "..") {
		http.NotFound(w, r)
		return
	}

	toolDir := filepath.Clean(filepath.Join(resolveDesktopToolboxRoot(), tid))
	target := filepath.Clean(filepath.Join(toolDir, filepath.FromSlash(assetName)))
	if target != toolDir && !strings.HasPrefix(target, toolDir+string(os.PathSeparator)) {
		http.NotFound(w, r)
		return
	}
	raw, err := os.ReadFile(target)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	ext := strings.ToLower(filepath.Ext(target))
	ctype := mime.TypeByExtension(ext)
	switch ext {
	case ".js", ".mjs":
		ctype = "application/javascript; charset=utf-8"
	case ".css":
		ctype = "text/css; charset=utf-8"
	case ".json":
		ctype = "application/json; charset=utf-8"
	}
	if ctype != "" {
		w.Header().Set("Content-Type", ctype)
	}
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(raw)
}
