//go:build windows

package main

import (
	"mime"
	"path/filepath"
	"strings"
)

func detectPreviewMimeType(filePath string) string {
	ext := strings.ToLower(filepath.Ext(filePath))
	switch ext {
	case ".pdf":
		return "application/pdf"
	case ".md", ".markdown":
		return "text/markdown; charset=utf-8"
	case ".txt", ".log", ".csv", ".yaml", ".yml", ".tex":
		return "text/plain; charset=utf-8"
	case ".json":
		return "application/json; charset=utf-8"
	case ".svg":
		return "image/svg+xml"
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".webp":
		return "image/webp"
	case ".gif":
		return "image/gif"
	case ".bmp":
		return "image/bmp"
	case ".doc":
		return "application/msword"
	case ".docx":
		return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	case ".ppt":
		return "application/vnd.ms-powerpoint"
	case ".pptx":
		return "application/vnd.openxmlformats-officedocument.presentationml.presentation"
	case ".xls":
		return "application/vnd.ms-excel"
	case ".xlsx":
		return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	case ".mp3":
		return "audio/mpeg"
	case ".wav":
		return "audio/wav"
	case ".m4a":
		return "audio/mp4"
	case ".webm":
		return "audio/webm"
	case ".mp4":
		return "video/mp4"
	}
	if ctype := mime.TypeByExtension(ext); ctype != "" {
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

// PickLocalPreviewFile no longer launches the native Win32 dialog; desktop uses the custom in-app DesktopFilePickerModal.
func (a *App) PickLocalPreviewFile() (map[string]any, error) {
	return map[string]any{"cancelled": true, "useCustomPicker": true}, nil
}

// PickImageDataURL no longer launches the native Win32 dialog; desktop uses the custom in-app DesktopFilePickerModal.
func (a *App) PickImageDataURL() (map[string]any, error) {
	return map[string]any{"cancelled": true, "useCustomPicker": true}, nil
}

// pickNativeSaveFilePath is intentionally disabled on desktop in favor of the custom in-app DesktopFilePickerModal.
func pickNativeSaveFilePath(defaultFilename string) (string, bool, error) {
	return "", true, nil
}

func (a *App) restoreMainWindowForeground() {
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	var trayHwnd uintptr
	if tm != nil {
		tm.mu.Lock()
		trayHwnd = tm.hwnd
		tm.mu.Unlock()
	}
	if mainHwnd := findProcessMainWindow(trayHwnd); mainHwnd != 0 {
		_, _, _ = procSetForegroundWin.Call(mainHwnd)
	}
}
