package main

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"time"

	wailsrt "github.com/wailsapp/wails/v2/pkg/runtime"
)

type savedWindowState struct {
	Mode   string `json:"mode"` // "fullscreen" | "maximised" | "normal"
	Width  int    `json:"width,omitempty"`
	Height int    `json:"height,omitempty"`
}

func defaultSavedWindowState() savedWindowState {
	return savedWindowState{Mode: "maximised", Width: 1380, Height: 860}
}

func resolveWindowStateFilePath() string {
	cfgDir, err := os.UserConfigDir()
	if err != nil || strings.TrimSpace(cfgDir) == "" {
		cfgDir = os.TempDir()
	}
	return filepath.Join(cfgDir, editionAppDataFolder, "window-state.json")
}

func loadSavedWindowStateFrom(path string) savedWindowState {
	st := defaultSavedWindowState()
	if strings.TrimSpace(path) == "" {
		return st
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return st
	}
	var parsed savedWindowState
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return st
	}
	mode := strings.ToLower(strings.TrimSpace(parsed.Mode))
	switch mode {
	case "fullscreen", "maximised", "normal":
		st.Mode = mode
	}
	if parsed.Width >= 920 && parsed.Width <= 8192 {
		st.Width = parsed.Width
	}
	if parsed.Height >= 620 && parsed.Height <= 8192 {
		st.Height = parsed.Height
	}
	return st
}

func saveSavedWindowStateTo(path string, st savedWindowState) {
	if strings.TrimSpace(path) == "" {
		return
	}
	mode := strings.ToLower(strings.TrimSpace(st.Mode))
	if mode != "fullscreen" && mode != "maximised" && mode != "normal" {
		mode = "maximised"
	}
	st.Mode = mode
	_ = os.MkdirAll(filepath.Dir(path), 0o755)
	if raw, err := json.MarshalIndent(st, "", "  "); err == nil {
		_ = os.WriteFile(path, raw, 0o644)
	}
}

func loadSavedWindowState() savedWindowState {
	return loadSavedWindowStateFrom(resolveWindowStateFilePath())
}

func (a *App) windowStatePath() string {
	a.mu.Lock()
	p := a.winStatePath
	a.mu.Unlock()
	if p != "" {
		return p
	}
	return resolveWindowStateFilePath()
}

func (a *App) captureVisibleWindowState(ctx context.Context) (savedWindowState, bool) {
	if ctx == nil {
		return savedWindowState{}, false
	}
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	hidden := false
	var trayHwnd uintptr
	if tm != nil {
		tm.mu.Lock()
		hidden = tm.windowHidden
		trayHwnd = tm.hwnd
		tm.mu.Unlock()
	}
	if hidden || wailsrt.WindowIsMinimised(ctx) {
		return savedWindowState{}, false
	}

	st := savedWindowState{Mode: "normal"}
	// Prefer native HWND geometry/style detection so F11 / HTML5 fullscreen is also preserved.
	if wailsrt.WindowIsFullscreen(ctx) || isMainWindowFullscreen(trayHwnd) {
		st.Mode = "fullscreen"
		return st, true
	}
	if wailsrt.WindowIsMaximised(ctx) || isMainWindowMaximised(trayHwnd) {
		st.Mode = "maximised"
		return st, true
	}

	w, h := wailsrt.WindowGetSize(ctx)
	if w >= 920 && h >= 620 {
		st.Width = w
		st.Height = h
	}
	return st, true
}

func (a *App) persistWindowStateSnapshot(ctx context.Context) savedWindowState {
	path := a.windowStatePath()
	if captured, ok := a.captureVisibleWindowState(ctx); ok {
		a.mu.Lock()
		a.lastWinState = captured
		a.mu.Unlock()
		saveSavedWindowStateTo(path, captured)
		return captured
	}
	return a.currentSavedWindowState()
}

func (a *App) currentSavedWindowState() savedWindowState {
	a.mu.Lock()
	st := a.lastWinState
	a.mu.Unlock()
	if st.Mode == "fullscreen" || st.Mode == "maximised" || st.Mode == "normal" {
		return st
	}
	loaded := loadSavedWindowStateFrom(a.windowStatePath())
	a.mu.Lock()
	a.lastWinState = loaded
	a.mu.Unlock()
	return loaded
}

func (a *App) startWindowStateWatcher() {
	a.mu.Lock()
	if a.winWatchStop != nil {
		a.mu.Unlock()
		return
	}
	stopCh := make(chan struct{})
	a.winWatchStop = stopCh
	a.mu.Unlock()

	go func() {
		ticker := time.NewTicker(1500 * time.Millisecond)
		defer ticker.Stop()
		for {
			select {
			case <-stopCh:
				return
			case <-ticker.C:
				if a.ctx != nil {
					if st, ok := a.captureVisibleWindowState(a.ctx); ok {
						a.mu.Lock()
						changed := a.lastWinState != st
						if changed {
							a.lastWinState = st
						}
						a.mu.Unlock()
						if changed {
							saveSavedWindowStateTo(a.windowStatePath(), st)
						}
					}
				}
			}
		}
	}()
}

func (a *App) stopWindowStateWatcher() {
	a.mu.Lock()
	ch := a.winWatchStop
	a.winWatchStop = nil
	a.mu.Unlock()
	if ch != nil {
		close(ch)
	}
}
