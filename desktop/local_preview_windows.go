//go:build windows

package main

import (
	"encoding/base64"
	"fmt"
	"mime"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"unicode/utf16"
	"unsafe"
)

var (
	modComdlg32              = syscall.NewLazyDLL("comdlg32.dll")
	procGetOpenFileNameW     = modComdlg32.NewProc("GetOpenFileNameW")
	procGetSaveFileNameW     = modComdlg32.NewProc("GetSaveFileNameW")
	procCommDlgExtendedError = modComdlg32.NewProc("CommDlgExtendedError")

	ofnHookOnce sync.Once
	ofnHookCB   uintptr
)

const (
	wmInitDialog = 0x0110

	ofnHideReadOnly    = 0x00000004
	ofnOverwritePrompt = 0x00000002
	ofnNoChangedDir    = 0x00000008
	ofnEnableHook      = 0x00000020
	ofnPathMustExist   = 0x00000800
	ofnFileMustExist   = 0x00001000
	ofnExplorer        = 0x00080000
	ofnEnableSizing    = 0x00800000
)

type openFileNameW struct {
	lStructSize       uint32
	hwndOwner         uintptr
	hInstance         uintptr
	lpstrFilter       *uint16
	lpstrCustomFilter *uint16
	nMaxCustFilter    uint32
	nFilterIndex      uint32
	lpstrFile         *uint16
	nMaxFile          uint32
	lpstrFileTitle    *uint16
	nMaxFileTitle     uint32
	lpstrInitialDir   *uint16
	lpstrTitle        *uint16
	flags             uint32
	nFileOffset       uint16
	nFileExtension    uint16
	lpstrDefExt       *uint16
	lCustData         uintptr
	lpfnHook          uintptr
	lpTemplateName    *uint16
	pvReserved        uintptr
	dwReserved        uint32
	flagsEx           uint32
}

func previewOpenFileHookProc(hdlg uintptr, msg uint32, _ uintptr, _ uintptr) uintptr {
	if msg == wmInitDialog && hdlg != 0 {
		parent, _, _ := procGetParent.Call(hdlg)
		target := parent
		if target == 0 {
			target = hdlg
		}
		_, _, _ = procAllowSetForegroundWin.Call(0xFFFFFFFF)
		_, _, _ = procSetForegroundWin.Call(target)
		_, _, _ = procBringWindowToTop.Call(target)
	}
	return 0
}

func buildWin32PreviewFilter() []uint16 {
	pairs := []string{
		"支持的文件 (*.pdf;*.doc;*.docx;*.ppt;*.pptx;*.xls;*.xlsx;*.md;*.txt;*.png;*.jpg;*.bmp;*.mp3;*.mp4)",
		"*.pdf;*.doc;*.docx;*.ppt;*.pptx;*.xls;*.xlsx;*.md;*.markdown;*.txt;*.csv;*.json;*.log;*.yaml;*.yml;*.xml;*.tex;*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.svg;*.gif;*.mp3;*.mp4",
		"所有文件 (*.*)",
		"*.*",
	}
	joined := strings.Join(pairs, "\x00") + "\x00\x00"
	return utf16.Encode([]rune(joined))
}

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

func openNativePreviewFileDialog() (selected string, cancelled bool, retErr error) {
	defer func() {
		if r := recover(); r != nil {
			selected = ""
			cancelled = true
			retErr = fmt.Errorf("打开本地文件选择器异常: %v", r)
		}
	}()

	done := make(chan struct {
		path      string
		cancelled bool
		err       error
	}, 1)

	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()

		ofnHookOnce.Do(func() {
			ofnHookCB = syscall.NewCallback(previewOpenFileHookProc)
		})

		fileBuf := make([]uint16, 4096)
		filterBuf := buildWin32PreviewFilter()
		titlePtr, _ := syscall.UTF16PtrFromString("选择要在程序内预览的本地文件")

		var ofn openFileNameW
		ofn.lStructSize = uint32(unsafe.Sizeof(ofn))
		ofn.hwndOwner = 0
		ofn.lpstrFilter = &filterBuf[0]
		ofn.nFilterIndex = 1
		ofn.lpstrFile = &fileBuf[0]
		ofn.nMaxFile = uint32(len(fileBuf))
		ofn.lpstrTitle = titlePtr
		ofn.flags = ofnExplorer | ofnFileMustExist | ofnPathMustExist | ofnNoChangedDir | ofnHideReadOnly | ofnEnableSizing | ofnEnableHook
		ofn.lpfnHook = ofnHookCB

		r1, _, _ := procGetOpenFileNameW.Call(uintptr(unsafe.Pointer(&ofn)))
		if r1 == 0 {
			extErr, _, _ := procCommDlgExtendedError.Call()
			if extErr != 0 {
				done <- struct {
					path      string
					cancelled bool
					err       error
				}{path: "", cancelled: true, err: fmt.Errorf("文件对话框错误码: 0x%x", extErr)}
				return
			}
			done <- struct {
				path      string
				cancelled bool
				err       error
			}{path: "", cancelled: true, err: nil}
			return
		}

		chosen := syscall.UTF16ToString(fileBuf)
		if strings.TrimSpace(chosen) == "" {
			done <- struct {
				path      string
				cancelled bool
				err       error
			}{path: "", cancelled: true, err: nil}
			return
		}
		done <- struct {
			path      string
			cancelled bool
			err       error
		}{path: chosen, cancelled: false, err: nil}
	}()

	res := <-done
	return res.path, res.cancelled, res.err
}

// PickLocalPreviewFile opens a crash-safe native file chooser for in-app file preview.
// Closing or cancelling without selecting a file returns cancelled=true cleanly.
func (a *App) PickLocalPreviewFile() (map[string]any, error) {
	selected, cancelled, err := openNativePreviewFileDialog()

	// Gently restore foreground focus to main window after dialog dismissal.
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

	if err != nil {
		return map[string]any{"cancelled": true, "error": err.Error()}, nil
	}
	if cancelled || strings.TrimSpace(selected) == "" {
		return map[string]any{"cancelled": true}, nil
	}

	st, stErr := os.Stat(selected)
	if stErr != nil || st.IsDir() {
		return map[string]any{"cancelled": true}, nil
	}

	tok := a.registerLocalPreviewFile(selected)
	return map[string]any{
		"cancelled": false,
		"id":        tok,
		"filename":  filepath.Base(selected),
		"mimeType":  detectPreviewMimeType(selected),
		"sizeBytes": st.Size(),
		"url":       "/__local_preview/" + tok,
	}, nil
}

// PickImageDataURL opens the crash-safe native Win32 file dialog for InfoVault/Resume image uploads,
// avoiding WebView2 <input type="file"> crashes on Windows Desktop.
func (a *App) PickImageDataURL() (map[string]any, error) {
	selected, cancelled, err := openNativePreviewFileDialog()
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
	if err != nil {
		return map[string]any{"cancelled": true, "error": err.Error()}, nil
	}
	if cancelled || strings.TrimSpace(selected) == "" {
		return map[string]any{"cancelled": true}, nil
	}
	st, stErr := os.Stat(selected)
	if stErr != nil || st.IsDir() {
		return map[string]any{"cancelled": true}, nil
	}
	if st.Size() > 5*1024*1024 {
		return map[string]any{"cancelled": false, "error": "图片大小请控制在 5MB 以内"}, nil
	}
	mimeType := detectPreviewMimeType(selected)
	if !strings.HasPrefix(strings.ToLower(mimeType), "image/") {
		return map[string]any{"cancelled": false, "error": "请选择图片文件（PNG/JPG/WEBP/GIF/BMP）"}, nil
	}
	raw, rErr := os.ReadFile(selected)
	if rErr != nil {
		return map[string]any{"cancelled": false, "error": rErr.Error()}, nil
	}
	return map[string]any{
		"cancelled": false,
		"filename":  filepath.Base(selected),
		"mimeType":  mimeType,
		"dataUrl":   "data:" + mimeType + ";base64," + base64.StdEncoding.EncodeToString(raw),
	}, nil
}

func buildWin32SaveFilter(defaultFilename string) ([]uint16, string) {
	ext := strings.ToLower(filepath.Ext(defaultFilename))
	var pairs []string
	defExt := strings.TrimPrefix(ext, ".")
	switch ext {
	case ".pdf":
		pairs = []string{"PDF 文档 (*.pdf)", "*.pdf", "所有文件 (*.*)", "*.*"}
	case ".png":
		pairs = []string{"PNG 图片 (*.png)", "*.png", "所有文件 (*.*)", "*.*"}
	case ".svg":
		pairs = []string{"SVG 矢量图 (*.svg)", "*.svg", "所有文件 (*.*)", "*.*"}
	case ".md", ".markdown":
		pairs = []string{"Markdown 文档 (*.md)", "*.md;*.markdown", "所有文件 (*.*)", "*.*"}
	case ".json":
		pairs = []string{"JSON 文件 (*.json)", "*.json", "所有文件 (*.*)", "*.*"}
	case ".zip":
		pairs = []string{"ZIP 压缩包 (*.zip)", "*.zip", "所有文件 (*.*)", "*.*"}
	default:
		if defExt != "" {
			label := fmt.Sprintf("%s 文件 (*%s)", strings.ToUpper(defExt), ext)
			pairs = []string{label, "*" + ext, "所有文件 (*.*)", "*.*"}
		} else {
			pairs = []string{"所有文件 (*.*)", "*.*"}
		}
	}
	joined := strings.Join(pairs, "\x00") + "\x00\x00"
	return utf16.Encode([]rune(joined)), defExt
}

// pickNativeSaveFilePath opens a crash-safe Win32 Save As dialog so desktop exports let the user
// choose the exact destination path instead of triggering Edge/WebView2's download bar.
func pickNativeSaveFilePath(defaultFilename string) (selected string, cancelled bool, retErr error) {
	defer func() {
		if r := recover(); r != nil {
			selected = ""
			cancelled = true
			retErr = fmt.Errorf("打开保存文件对话框异常: %v", r)
		}
	}()

	clean := filepath.Base(strings.TrimSpace(defaultFilename))
	if clean == "" || clean == "." {
		clean = "logos_export.bin"
	}

	done := make(chan struct {
		path      string
		cancelled bool
		err       error
	}, 1)

	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()

		ofnHookOnce.Do(func() {
			ofnHookCB = syscall.NewCallback(previewOpenFileHookProc)
		})

		fileBuf := make([]uint16, 4096)
		initU16 := utf16.Encode([]rune(clean))
		if len(initU16) < len(fileBuf)-1 {
			copy(fileBuf, initU16)
		}
		filterBuf, defExt := buildWin32SaveFilter(clean)
		titlePtr, _ := syscall.UTF16PtrFromString("选择导出保存位置")
		var defExtPtr *uint16
		if defExt != "" {
			defExtPtr, _ = syscall.UTF16PtrFromString(defExt)
		}

		var ofn openFileNameW
		ofn.lStructSize = uint32(unsafe.Sizeof(ofn))
		ofn.hwndOwner = 0
		ofn.lpstrFilter = &filterBuf[0]
		ofn.nFilterIndex = 1
		ofn.lpstrFile = &fileBuf[0]
		ofn.nMaxFile = uint32(len(fileBuf))
		ofn.lpstrTitle = titlePtr
		ofn.lpstrDefExt = defExtPtr
		ofn.flags = ofnExplorer | ofnOverwritePrompt | ofnPathMustExist | ofnNoChangedDir | ofnEnableSizing | ofnEnableHook
		ofn.lpfnHook = ofnHookCB

		r1, _, _ := procGetSaveFileNameW.Call(uintptr(unsafe.Pointer(&ofn)))
		if r1 == 0 {
			extErr, _, _ := procCommDlgExtendedError.Call()
			if extErr != 0 {
				done <- struct {
					path      string
					cancelled bool
					err       error
				}{path: "", cancelled: true, err: fmt.Errorf("保存对话框错误码: 0x%x", extErr)}
				return
			}
			done <- struct {
				path      string
				cancelled bool
				err       error
			}{path: "", cancelled: true, err: nil}
			return
		}

		chosen := strings.TrimSpace(syscall.UTF16ToString(fileBuf))
		if chosen == "" {
			done <- struct {
				path      string
				cancelled bool
				err       error
			}{path: "", cancelled: true, err: nil}
			return
		}
		done <- struct {
			path      string
			cancelled bool
			err       error
		}{path: chosen, cancelled: false, err: nil}
	}()

	res := <-done
	return res.path, res.cancelled, res.err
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
