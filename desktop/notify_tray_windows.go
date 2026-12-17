//go:build windows

package main

import (
	"context"
	_ "embed"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"unsafe"

	toast "git.sr.ht/~jackmordaunt/go-toast/v2"
	wailsrt "github.com/wailsapp/wails/v2/pkg/runtime"
	"golang.org/x/sys/windows/registry"
)

//go:embed toast_icon.png
var embeddedToastIcon []byte

var (
	modUser32   = syscall.NewLazyDLL("user32.dll")
	modShell32  = syscall.NewLazyDLL("shell32.dll")
	modKernel32 = syscall.NewLazyDLL("kernel32.dll")

	procGetModuleHandleW   = modKernel32.NewProc("GetModuleHandleW")
	procRegisterClassExW   = modUser32.NewProc("RegisterClassExW")
	procCreateWindowExW    = modUser32.NewProc("CreateWindowExW")
	procDestroyWindow      = modUser32.NewProc("DestroyWindow")
	procDefWindowProcW     = modUser32.NewProc("DefWindowProcW")
	procGetMessageW        = modUser32.NewProc("GetMessageW")
	procTranslateMessage   = modUser32.NewProc("TranslateMessage")
	procDispatchMessageW   = modUser32.NewProc("DispatchMessageW")
	procPostMessageW       = modUser32.NewProc("PostMessageW")
	procPostQuitMessage    = modUser32.NewProc("PostQuitMessage")
	procLoadIconW          = modUser32.NewProc("LoadIconW")
	procCreatePopupMenu    = modUser32.NewProc("CreatePopupMenu")
	procDestroyMenu        = modUser32.NewProc("DestroyMenu")
	procAppendMenuW        = modUser32.NewProc("AppendMenuW")
	procTrackPopupMenu     = modUser32.NewProc("TrackPopupMenu")
	procGetCursorPos       = modUser32.NewProc("GetCursorPos")
	procSetForegroundWin         = modUser32.NewProc("SetForegroundWindow")
	procGetForegroundWindow      = modUser32.NewProc("GetForegroundWindow")
	procGetWindowThreadProcessId = modUser32.NewProc("GetWindowThreadProcessId")
	procIsIconic                 = modUser32.NewProc("IsIconic")
	procIsZoomed                 = modUser32.NewProc("IsZoomed")
	procIsWindowVisible          = modUser32.NewProc("IsWindowVisible")
	procShowWindow               = modUser32.NewProc("ShowWindow")
	procAllowSetForegroundWin    = modUser32.NewProc("AllowSetForegroundWindow")
	procBringWindowToTop         = modUser32.NewProc("BringWindowToTop")
	procEnumWindows              = modUser32.NewProc("EnumWindows")
	procIsWindow                 = modUser32.NewProc("IsWindow")
	procGetParent                = modUser32.NewProc("GetParent")
	procGetWindowTextLengthW     = modUser32.NewProc("GetWindowTextLengthW")
	procGetWindowLongW           = modUser32.NewProc("GetWindowLongW")
	procGetWindowRect            = modUser32.NewProc("GetWindowRect")
	procMonitorFromWindow        = modUser32.NewProc("MonitorFromWindow")
	procGetMonitorInfoW          = modUser32.NewProc("GetMonitorInfoW")
	procShellNotifyIconW         = modShell32.NewProc("Shell_NotifyIconW")
	procSetAppID                 = modShell32.NewProc("SetCurrentProcessExplicitAppUserModelID")
)

const (
	wmDestroy     = 0x0002
	wmClose       = 0x0010
	wmCommand     = 0x0111
	wmNull        = 0x0000
	wmLButtonUp         = 0x0202
	wmLButtonDbl        = 0x0203
	wmRButtonUp         = 0x0205
	wmContextMenu       = 0x007B
	wmTrayIcon          = 0x8001
	wmShowBalloon       = 0x8002
	ninSelect           = 0x0400
	ninKeySelect        = 0x0401
	ninBalloonUserClick = 0x0405

	swShow          = 5
	swShowMaximized = 3
	swRestore       = 9

	gwlStyle        = ^uintptr(15) // -16
	wsCaption       = 0x00C00000
	monitorDefault  = 2

	desktopAppUserModelID = "Logos.Desktop"

	nimAdd    = 0x00000000
	nimModify = 0x00000001
	nimDelete = 0x00000002

	nifMessage = 0x00000001
	nifIcon    = 0x00000002
	nifTip     = 0x00000004
	nifInfo    = 0x00000010

	niifInfo = 0x00000001

	mfString  = 0x00000000
	mfChecked = 0x00000008
	mfSep     = 0x00000800

	tpmRightButton = 0x0002
	tpmBottomAlign = 0x0020
	tpmReturnCmd   = 0x0100

	trayCmdOpen   = 1001
	trayCmdToggle = 1002
	trayCmdQuit   = 1003

	idiApplication = 32512
)

type wndClassExW struct {
	cbSize        uint32
	style         uint32
	lpfnWndProc   uintptr
	cbClsExtra    int32
	cbWndExtra    int32
	hInstance     uintptr
	hIcon         uintptr
	hCursor       uintptr
	hbrBackground uintptr
	lpszMenuName  *uint16
	lpszClassName *uint16
	hIconSm       uintptr
}

type point struct {
	x, y int32
}

type msgWin struct {
	hwnd    uintptr
	message uint32
	wParam  uintptr
	lParam  uintptr
	time    uint32
	pt      point
}

type guid struct {
	data1 uint32
	data2 uint16
	data3 uint16
	data4 [8]byte
}

type notifyIconDataW struct {
	cbSize           uint32
	hWnd             uintptr
	uID              uint32
	uFlags           uint32
	uCallbackMessage uint32
	hIcon            uintptr
	szTip            [128]uint16
	dwState          uint32
	dwStateMask      uint32
	szInfo           [256]uint16
	uVersion         uint32
	szInfoTitle      [64]uint16
	dwInfoFlags      uint32
	guidItem         guid
	hBalloonIcon     uintptr
}

type trayManager struct {
	mu            sync.Mutex
	app           *App
	hwnd          uintptr
	hicon         uintptr
	added         bool
	bgMode        bool
	windowHidden  bool
	forceQuit     bool
	shownBgNotice bool
	pendingTitle  string
	pendingBody   string
	toastIconPath string
}

func ensureWindowsToastAUMID(iconPath string) {
	if ptr, err := syscall.UTF16PtrFromString(desktopAppUserModelID); err == nil {
		_, _, _ = procSetAppID.Call(uintptr(unsafe.Pointer(ptr)))
	}
	keyPath := `Software\Classes\AppUserModelId\` + desktopAppUserModelID
	if k, _, err := registry.CreateKey(registry.CURRENT_USER, keyPath, registry.SET_VALUE); err == nil {
		_ = k.SetStringValue("DisplayName", "知明 Logos")
		if iconPath != "" {
			_ = k.SetStringValue("IconUri", iconPath)
		}
		_ = k.Close()
	}
}

var (
	globalTrayMu sync.Mutex
	globalTray   *trayManager
)

func copyUTF16(dst []uint16, s string) {
	u, _ := syscall.UTF16FromString(s)
	n := len(u)
	if n > len(dst) {
		n = len(dst)
	}
	copy(dst, u[:n])
	if len(dst) > 0 && n == len(dst) {
		dst[len(dst)-1] = 0
	}
}

func (a *App) initTrayAndNotify() {
	a.notifyMu.Lock()
	if a.tray != nil {
		a.notifyMu.Unlock()
		return
	}
	tm := &trayManager{
		app:    a,
		bgMode: true,
	}
	// Persist embedded PNG icon in temp once for native Windows Toast alerts.
	if len(embeddedToastIcon) > 0 {
		p := filepath.Join(os.TempDir(), "logos_toast_icon.png")
		_ = os.WriteFile(p, embeddedToastIcon, 0o644)
		tm.toastIconPath = p
	}
	ensureWindowsToastAUMID(tm.toastIconPath)
	a.tray = tm
	a.notifyMu.Unlock()

	globalTrayMu.Lock()
	globalTray = tm
	globalTrayMu.Unlock()

	go tm.runLoop()
}

func (a *App) shutdownTray() {
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	if tm == nil {
		return
	}
	tm.mu.Lock()
	hwnd := tm.hwnd
	tm.forceQuit = true
	tm.mu.Unlock()
	if hwnd != 0 {
		_, _, _ = procPostMessageW.Call(hwnd, wmClose, 0, 0)
	}
}

func (a *App) beforeClose(ctx context.Context) bool {
	a.persistWindowStateSnapshot(ctx)
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	if tm == nil {
		return false
	}
	tm.mu.Lock()
	bg := tm.bgMode
	quit := tm.forceQuit
	firstHide := !tm.shownBgNotice
	if bg && !quit {
		tm.windowHidden = true
		tm.shownBgNotice = true
	}
	tm.mu.Unlock()
	if bg && !quit {
		wailsrt.WindowHide(ctx)
		if firstHide {
			go a.SendDesktopNotification("知明 Logos 正在后台运行", "已最小化至系统托盘，将继续为您实时接收 AI 助手与好友消息通知。")
		}
		return true
	}
	return false
}

// SetBackgroundMode configures whether closing the desktop window minimizes to tray instead of exiting.
func (a *App) SetBackgroundMode(enabled bool) {
	a.initTrayAndNotify()
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	if tm == nil {
		return
	}
	tm.mu.Lock()
	tm.bgMode = enabled
	tm.mu.Unlock()
}

// GetBackgroundMode reports whether desktop tray background mode is enabled.
func (a *App) GetBackgroundMode() bool {
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	if tm == nil {
		return true
	}
	tm.mu.Lock()
	defer tm.mu.Unlock()
	return tm.bgMode
}

// IsWindowBackgroundOrUnfocused reports true when the main desktop window is hidden to tray,
// minimized, or does not currently hold foreground OS focus.
func (a *App) IsWindowBackgroundOrUnfocused() bool {
	if a.bgChecker != nil {
		return a.bgChecker()
	}
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	if tm != nil {
		tm.mu.Lock()
		hidden := tm.windowHidden
		tm.mu.Unlock()
		if hidden {
			return true
		}
	}
	fgHwnd, _, _ := procGetForegroundWindow.Call()
	if fgHwnd == 0 {
		return true
	}
	var pid uint32
	_, _, _ = procGetWindowThreadProcessId.Call(fgHwnd, uintptr(unsafe.Pointer(&pid)))
	if pid != uint32(os.Getpid()) {
		return true
	}
	iconic, _, _ := procIsIconic.Call(fgHwnd)
	return iconic != 0
}

type winRect struct {
	left, top, right, bottom int32
}

type winMonitorInfo struct {
	cbSize    uint32
	rcMonitor winRect
	rcWork    winRect
	dwFlags   uint32
}

var (
	enumWinMu     sync.Mutex
	enumWinOnce   sync.Once
	enumWinCB     uintptr
	enumSearchPID uint32
	enumSkipHwnd  uintptr
	enumFoundHwnd uintptr
	cachedHwndMu  sync.Mutex
	cachedMainHwnd uintptr
	trayWndOnce   sync.Once
	trayWndCB     uintptr
)

func enumWindowsProc(hwnd uintptr, _ uintptr) uintptr {
	if hwnd == 0 || hwnd == enumSkipHwnd {
		return 1
	}
	var pid uint32
	_, _, _ = procGetWindowThreadProcessId.Call(hwnd, uintptr(unsafe.Pointer(&pid)))
	if pid != enumSearchPID {
		return 1
	}
	parent, _, _ := procGetParent.Call(hwnd)
	if parent != 0 {
		return 1
	}
	titleLen, _, _ := procGetWindowTextLengthW.Call(hwnd)
	if titleLen == 0 {
		return 1
	}
	enumFoundHwnd = hwnd
	return 0
}

func findProcessMainWindow(trayHwnd uintptr) uintptr {
	cachedHwndMu.Lock()
	cHwnd := cachedMainHwnd
	cachedHwndMu.Unlock()
	if cHwnd != 0 && cHwnd != trayHwnd {
		valid, _, _ := procIsWindow.Call(cHwnd)
		if valid != 0 {
			return cHwnd
		}
	}

	enumWinOnce.Do(func() {
		enumWinCB = syscall.NewCallback(enumWindowsProc)
	})

	enumWinMu.Lock()
	enumSearchPID = uint32(os.Getpid())
	enumSkipHwnd = trayHwnd
	enumFoundHwnd = 0
	_, _, _ = procEnumWindows.Call(enumWinCB, 0)
	target := enumFoundHwnd
	enumWinMu.Unlock()

	if target != 0 {
		cachedHwndMu.Lock()
		cachedMainHwnd = target
		cachedHwndMu.Unlock()
	}
	return target
}

func captureWin32WindowGeometry(trayHwnd uintptr) (visible, iconic, zoomed, fullscreen bool, width, height int) {
	hwnd := findProcessMainWindow(trayHwnd)
	if hwnd == 0 {
		return false, false, false, false, 0, 0
	}
	vis, _, _ := procIsWindowVisible.Call(hwnd)
	visible = vis != 0
	ic, _, _ := procIsIconic.Call(hwnd)
	iconic = ic != 0
	zm, _, _ := procIsZoomed.Call(hwnd)
	zoomed = zm != 0

	var wr winRect
	if r1, _, _ := procGetWindowRect.Call(hwnd, uintptr(unsafe.Pointer(&wr))); r1 != 0 {
		width = int(wr.right - wr.left)
		height = int(wr.bottom - wr.top)
		style, _, _ := procGetWindowLongW.Call(hwnd, gwlStyle)
		if (uint32(style) & wsCaption) == 0 {
			mon, _, _ := procMonitorFromWindow.Call(hwnd, monitorDefault)
			if mon != 0 {
				var mi winMonitorInfo
				mi.cbSize = uint32(unsafe.Sizeof(mi))
				if r2, _, _ := procGetMonitorInfoW.Call(mon, uintptr(unsafe.Pointer(&mi))); r2 != 0 {
					fullscreen = wr.left <= mi.rcMonitor.left && wr.top <= mi.rcMonitor.top &&
						wr.right >= mi.rcMonitor.right && wr.bottom >= mi.rcMonitor.bottom
				}
			}
		}
	}
	return visible, iconic, zoomed, fullscreen, width, height
}

func isMainWindowFullscreen(trayHwnd uintptr) bool {
	_, _, _, fs, _, _ := captureWin32WindowGeometry(trayHwnd)
	return fs
}

func isMainWindowMaximised(trayHwnd uintptr) bool {
	_, _, zm, _, _, _ := captureWin32WindowGeometry(trayHwnd)
	return zm
}

func bringProcessMainWindowToForeground(tm *trayManager, wantMaximised, wantFullscreen bool) {
	var trayHwnd uintptr
	if tm != nil {
		tm.mu.Lock()
		trayHwnd = tm.hwnd
		tm.mu.Unlock()
	}
	target := findProcessMainWindow(trayHwnd)
	if target == 0 {
		return
	}
	iconic, _, _ := procIsIconic.Call(target)
	if wantMaximised && !wantFullscreen {
		_, _, _ = procShowWindow.Call(target, swShowMaximized)
	} else if iconic != 0 && !wantFullscreen {
		_, _, _ = procShowWindow.Call(target, swRestore)
	} else {
		_, _, _ = procShowWindow.Call(target, swShow)
	}
	_, _, _ = procAllowSetForegroundWin.Call(0xFFFFFFFF)
	_, _, _ = procSetForegroundWin.Call(target)
	_, _, _ = procBringWindowToTop.Call(target)
}

// ShowMainWindow brings the hidden/minimized desktop window back to foreground while restoring its previous mode.
func (a *App) ShowMainWindow() {
	if a.ctx == nil {
		return
	}
	st := a.currentSavedWindowState()
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	if tm != nil {
		tm.mu.Lock()
		tm.windowHidden = false
		tm.mu.Unlock()
	}
	switch st.Mode {
	case "fullscreen":
		wailsrt.WindowShow(a.ctx)
		wailsrt.WindowFullscreen(a.ctx)
		bringProcessMainWindowToForeground(tm, false, true)
	case "maximised":
		wailsrt.WindowShow(a.ctx)
		wailsrt.WindowMaximise(a.ctx)
		bringProcessMainWindowToForeground(tm, true, false)
	default:
		if wailsrt.WindowIsMinimised(a.ctx) {
			wailsrt.WindowUnminimise(a.ctx)
		}
		wailsrt.WindowShow(a.ctx)
		if st.Width >= 920 && st.Height >= 620 {
			wailsrt.WindowSetSize(a.ctx, st.Width, st.Height)
		}
		bringProcessMainWindowToForeground(tm, false, false)
	}
}

// SendDesktopNotification triggers a native Windows Toast notification with balloon fallback.
func (a *App) SendDesktopNotification(title, body string) bool {
	if a.notifySender != nil {
		return a.notifySender(title, body)
	}
	a.initTrayAndNotify()
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	if title == "" {
		title = "Logos 通知"
	}
	iconPath := ""
	if tm != nil {
		tm.mu.Lock()
		iconPath = tm.toastIconPath
		tm.mu.Unlock()
	}
	ensureWindowsToastAUMID(iconPath)
	n := toast.Notification{
		AppID: desktopAppUserModelID,
		Title: title,
		Body:  body,
		Icon:  iconPath,
		Audio: toast.Default,
	}
	if err := n.Push(); err != nil && tm != nil {
		tm.showBalloon(title, body)
	}
	return true
}

func (tm *trayManager) showBalloon(title, body string) {
	tm.mu.Lock()
	hwnd := tm.hwnd
	tm.pendingTitle = title
	tm.pendingBody = body
	tm.mu.Unlock()
	if hwnd != 0 {
		_, _, _ = procPostMessageW.Call(hwnd, wmShowBalloon, 0, 0)
	}
}

func trayWndProc(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
	globalTrayMu.Lock()
	tm := globalTray
	globalTrayMu.Unlock()

	switch msg {
	case wmTrayIcon:
		ev := uint32(lParam & 0xFFFF)
		switch ev {
		case wmLButtonDbl, wmLButtonUp, ninSelect, ninKeySelect, ninBalloonUserClick:
			if tm != nil && tm.app != nil {
				go tm.app.ShowMainWindow()
			}
		case wmRButtonUp, wmContextMenu:
			if tm != nil {
				tm.openContextMenu(hwnd)
			}
		}
		return 0
	case wmShowBalloon:
		if tm != nil {
			tm.applyBalloon()
		}
		return 0
	case wmClose:
		_, _, _ = procDestroyWindow.Call(hwnd)
		return 0
	case wmDestroy:
		if tm != nil {
			tm.removeIcon()
		}
		_, _, _ = procPostQuitMessage.Call(0)
		return 0
	}
	ret, _, _ := procDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
	return ret
}

func (tm *trayManager) runLoop() {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	hInst, _, _ := procGetModuleHandleW.Call(0)
	className, _ := syscall.UTF16PtrFromString("LogosTrayMsgWindow")
	trayWndOnce.Do(func() {
		trayWndCB = syscall.NewCallback(trayWndProc)
	})

	wc := wndClassExW{
		cbSize:        uint32(unsafe.Sizeof(wndClassExW{})),
		lpfnWndProc:   trayWndCB,
		hInstance:     hInst,
		lpszClassName: className,
	}
	_, _, _ = procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))

	hwnd, _, _ := procCreateWindowExW.Call(
		0,
		uintptr(unsafe.Pointer(className)),
		uintptr(unsafe.Pointer(className)),
		0, 0, 0, 0, 0,
		0, 0, hInst, 0,
	)
	if hwnd == 0 {
		return
	}

	// Load embedded EXE icon resource ID #3 (defined in desktop/winres/winres.json)
	hIcon, _, _ := procLoadIconW.Call(hInst, uintptr(3))
	if hIcon == 0 {
		hIcon, _, _ = procLoadIconW.Call(0, uintptr(idiApplication))
	}

	tm.mu.Lock()
	tm.hwnd = hwnd
	tm.hicon = hIcon
	tm.mu.Unlock()

	tm.addIcon()

	var m msgWin
	for {
		ret, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(ret) <= 0 {
			break
		}
		_, _, _ = procTranslateMessage.Call(uintptr(unsafe.Pointer(&m)))
		_, _, _ = procDispatchMessageW.Call(uintptr(unsafe.Pointer(&m)))
	}
}

func (tm *trayManager) addIcon() {
	tm.mu.Lock()
	hwnd := tm.hwnd
	hicon := tm.hicon
	if hwnd == 0 || tm.added {
		tm.mu.Unlock()
		return
	}
	tm.added = true
	tm.mu.Unlock()

	var nid notifyIconDataW
	nid.cbSize = uint32(unsafe.Sizeof(nid))
	nid.hWnd = hwnd
	nid.uID = 1
	nid.uFlags = nifMessage | nifIcon | nifTip
	nid.uCallbackMessage = wmTrayIcon
	nid.hIcon = hicon
	copyUTF16(nid.szTip[:], "知明 Logos — 知识库 · 协作 · 好友")
	_, _, _ = procShellNotifyIconW.Call(nimAdd, uintptr(unsafe.Pointer(&nid)))
}

func (tm *trayManager) removeIcon() {
	tm.mu.Lock()
	hwnd := tm.hwnd
	added := tm.added
	tm.added = false
	tm.mu.Unlock()
	if hwnd == 0 || !added {
		return
	}
	var nid notifyIconDataW
	nid.cbSize = uint32(unsafe.Sizeof(nid))
	nid.hWnd = hwnd
	nid.uID = 1
	_, _, _ = procShellNotifyIconW.Call(nimDelete, uintptr(unsafe.Pointer(&nid)))
}

func (tm *trayManager) applyBalloon() {
	tm.mu.Lock()
	hwnd := tm.hwnd
	hicon := tm.hicon
	title := tm.pendingTitle
	body := tm.pendingBody
	tm.mu.Unlock()
	if hwnd == 0 {
		return
	}
	var nid notifyIconDataW
	nid.cbSize = uint32(unsafe.Sizeof(nid))
	nid.hWnd = hwnd
	nid.uID = 1
	nid.uFlags = nifInfo | nifIcon | nifTip | nifMessage
	nid.uCallbackMessage = wmTrayIcon
	nid.hIcon = hicon
	nid.dwInfoFlags = niifInfo
	copyUTF16(nid.szTip[:], "知明 Logos — 后台运行中")
	copyUTF16(nid.szInfoTitle[:], title)
	copyUTF16(nid.szInfo[:], body)
	_, _, _ = procShellNotifyIconW.Call(nimModify, uintptr(unsafe.Pointer(&nid)))
}

func (tm *trayManager) openContextMenu(hwnd uintptr) {
	menu, _, _ := procCreatePopupMenu.Call()
	if menu == 0 {
		return
	}
	defer procDestroyMenu.Call(menu)

	tm.mu.Lock()
	bg := tm.bgMode
	tm.mu.Unlock()

	lblOpen, _ := syscall.UTF16PtrFromString("打开 Logos 主窗口")
	lblToggle, _ := syscall.UTF16PtrFromString("关闭窗口时最小化到托盘后台运行")
	lblQuit, _ := syscall.UTF16PtrFromString("关闭主窗口与托盘")

	_, _, _ = procAppendMenuW.Call(menu, mfString, trayCmdOpen, uintptr(unsafe.Pointer(lblOpen)))
	toggleFlags := uintptr(mfString)
	if bg {
		toggleFlags |= mfChecked
	}
	_, _, _ = procAppendMenuW.Call(menu, toggleFlags, trayCmdToggle, uintptr(unsafe.Pointer(lblToggle)))
	_, _, _ = procAppendMenuW.Call(menu, mfSep, 0, 0)
	_, _, _ = procAppendMenuW.Call(menu, mfString, trayCmdQuit, uintptr(unsafe.Pointer(lblQuit)))

	var pt point
	_, _, _ = procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	_, _, _ = procSetForegroundWin.Call(hwnd)
	cmd, _, _ := procTrackPopupMenu.Call(menu, tpmRightButton|tpmBottomAlign|tpmReturnCmd, uintptr(pt.x), uintptr(pt.y), 0, hwnd, 0)
	_, _, _ = procPostMessageW.Call(hwnd, wmNull, 0, 0)

	switch cmd {
	case trayCmdOpen:
		if tm.app != nil {
			go tm.app.ShowMainWindow()
		}
	case trayCmdToggle:
		tm.mu.Lock()
		tm.bgMode = !tm.bgMode
		next := tm.bgMode
		tm.mu.Unlock()
		if tm.app != nil && tm.app.ctx != nil {
			go wailsrt.EventsEmit(tm.app.ctx, "logos-bg-mode-changed", next)
		}
	case trayCmdQuit:
		tm.mu.Lock()
		tm.forceQuit = true
		tm.mu.Unlock()
		if tm.app != nil && tm.app.ctx != nil {
			go wailsrt.Quit(tm.app.ctx)
		}
	}
}

func (a *App) emitUpdateDownloadProgress(filename string, received, total int64, percent int, done bool, errMsg string) {
	if a == nil || a.ctx == nil {
		return
	}
	wailsrt.EventsEmit(a.ctx, "logos-update-download-progress", map[string]any{
		"filename": filename,
		"received": received,
		"total":    total,
		"percent":  percent,
		"done":     done,
		"error":    errMsg,
	})
}

func pushHeadlessDesktopNotification(title, body string) {
	if strings.TrimSpace(title) == "" {
		title = "知明 Logos 定时提醒"
	}
	iconPath := ""
	if len(embeddedToastIcon) > 0 {
		p := filepath.Join(os.TempDir(), "logos_toast_icon.png")
		if _, err := os.Stat(p); err != nil {
			_ = os.WriteFile(p, embeddedToastIcon, 0o644)
		}
		iconPath = p
	}
	ensureWindowsToastAUMID(iconPath)
	n := toast.Notification{
		AppID: desktopAppUserModelID,
		Title: title,
		Body:  body,
		Icon:  iconPath,
		Audio: toast.Default,
	}
	_ = n.Push()
}

func (a *App) forceShutdownDesktopWindow() {
	if a == nil {
		return
	}
	a.notifyMu.Lock()
	tm := a.tray
	a.notifyMu.Unlock()
	if tm != nil {
		tm.mu.Lock()
		tm.forceQuit = true
		hwnd := tm.hwnd
		tm.mu.Unlock()
		if hwnd != 0 {
			_, _, _ = procPostMessageW.Call(hwnd, wmClose, 0, 0)
		}
	}
}
