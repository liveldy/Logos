//go:build !windows

package main

import (
	"mime"
	"path/filepath"
	"strings"
)

func detectPreviewMimeType(filePath string) string {
	if ctype := mime.TypeByExtension(strings.ToLower(filepath.Ext(filePath))); ctype != "" {
		return ctype
	}
	return "application/octet-stream"
}

func (a *App) registerLocalPreviewFile(filePath string) string {
	clean := filepath.Clean(filePath)
	tok := newShortID("lp_")
	a.previewMu.Lock()
	defer a.previewMu.Unlock()
	if a.previewFiles == nil {
		a.previewFiles = make(map[string]string)
	}
	a.previewFiles[tok] = clean
	a.previewOrder = append(a.previewOrder, tok)
	for len(a.previewOrder) > 32 {
		old := a.previewOrder[0]
		a.previewOrder = a.previewOrder[1:]
		delete(a.previewFiles, old)
	}
	return tok
}

func (a *App) lookupLocalPreviewFile(token string) (string, bool) {
	a.previewMu.Lock()
	defer a.previewMu.Unlock()
	if a.previewFiles == nil {
		return "", false
	}
	p, ok := a.previewFiles[strings.TrimSpace(token)]
	return p, ok
}

func (a *App) PickLocalPreviewFile() (map[string]any, error) {
	return map[string]any{"cancelled": true}, nil
}

func (a *App) PickImageDataURL() (map[string]any, error) {
	return map[string]any{"cancelled": true}, nil
}

func pickNativeSaveFilePath(defaultFilename string) (string, bool, error) {
	return "", true, nil
}

func (a *App) restoreMainWindowForeground() {}
