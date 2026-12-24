//go:build windows

package main

import (
	"fmt"
	"math"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"unsafe"
)

var (
	modGdi32 = syscall.NewLazyDLL("gdi32.dll")

	procSetWindowPos              = modUser32.NewProc("SetWindowPos")
	procSetLayeredWindowAttrs     = modUser32.NewProc("SetLayeredWindowAttributes")
	procSetWindowRgn              = modUser32.NewProc("SetWindowRgn")
	procInvalidateRect            = modUser32.NewProc("InvalidateRect")
	procBeginPaint                = modUser32.NewProc("BeginPaint")
	procEndPaint                  = modUser32.NewProc("EndPaint")
	procFillRect                  = modUser32.NewProc("FillRect")
	procDrawTextW                 = modUser32.NewProc("DrawTextW")
	procGetClientRect             = modUser32.NewProc("GetClientRect")
	procGetSystemMetrics          = modUser32.NewProc("GetSystemMetrics")
	procSystemParametersInfoW     = modUser32.NewProc("SystemParametersInfoW")
	procLoadCursorW               = modUser32.NewProc("LoadCursorW")
	procGetDC                     = modUser32.NewProc("GetDC")
	procReleaseDC                 = modUser32.NewProc("ReleaseDC")
	procCreateCompatibleDC        = modGdi32.NewProc("CreateCompatibleDC")
	procCreateCompatibleBitmap    = modGdi32.NewProc("CreateCompatibleBitmap")
	procSelectObject              = modGdi32.NewProc("SelectObject")
	procDeleteObject              = modGdi32.NewProc("DeleteObject")
	procDeleteDC                  = modGdi32.NewProc("DeleteDC")
	procBitBlt                    = modGdi32.NewProc("BitBlt")
	procCreateSolidBrush          = modGdi32.NewProc("CreateSolidBrush")
	procCreatePen                 = modGdi32.NewProc("CreatePen")
	procCreateFontW               = modGdi32.NewProc("CreateFontW")
	procCreateRoundRectRgn        = modGdi32.NewProc("CreateRoundRectRgn")
	procRoundRect                 = modGdi32.NewProc("RoundRect")
	procEllipse                   = modGdi32.NewProc("Ellipse")
	procSetBkMode                 = modGdi32.NewProc("SetBkMode")
	procSetTextColor              = modGdi32.NewProc("SetTextColor")
	procGetDeviceCaps             = modGdi32.NewProc("GetDeviceCaps")
	procGetStockObject            = modGdi32.NewProc("GetStockObject")
)

const (
	wsPopup          = 0x80000000
	wsExTopmost      = 0x00000008
	wsExToolWindow   = 0x00000080
	wsExLayered      = 0x00080000
	wsExNoActivate   = 0x08000000
	lwaAlpha         = 0x00000002
	swShowNoActivate = 4
	swHide           = 0
	hwndTopmost      = ^uintptr(0) // -1
	swpNoSize        = 0x0001
	swpNoMove        = 0x0002
	swpNoZOrder      = 0x0004
	swpNoActivate    = 0x0010
	swpShowWindow    = 0x0040

	wmPaint       = 0x000F
	wmEraseBkgnd  = 0x0014
	wmNcHitTest   = 0x0084
	wmLButtonDown = 0x0201
	wmAppUpdate   = 0x8010
	wmAppShow     = 0x8011
	wmAppHide     = 0x8012

	htClient  = 1
	htCaption = 2

	transparentBk = 1
	psSolid       = 0
	nullBrush     = 5
	srcCopy       = 0x00CC0020
	logPixelsY    = 90
	spiGetWorkArea = 0x0030
	idcArrow      = 32512

	dtLeft       = 0x00000000
	dtCenter     = 0x00000001
	dtRight      = 0x00000002
	dtVCenter    = 0x00000004
	dtWordBreak  = 0x00000010
	dtSingleLine = 0x00000020
	dtCalcRect   = 0x00000400
	dtNoPrefix   = 0x00000800
	dtEndEllipsis = 0x00008000
	dtEditControl = 0x00002000

	fwNormal   = 400
	fwSemiBold = 600
	fwBold     = 700
	clearTypeQ = 5
	defaultCS  = 1
)

type bystRect struct {
	Left   int32
	Top    int32
	Right  int32
	Bottom int32
}

type paintStruct struct {
	hdc         uintptr
	fErase      int32
	rcPaint     bystRect
	fRestore    int32
	fIncUpdate  int32
	rgbReserved [32]byte
}

type bystanderOverlayState struct {
	status          string // idle | listening | paused | error
	isSpeaking      bool
	timerText       string
	sourceText      string
	translatedText  string
	speakerLabel    string
	speakerColorIdx int
	showTranslation bool
	showAnswer      bool
	answerLoading   bool
	answerText      string
	answerPoints    []string
	errorText       string
	fontSize        string // sm | md | lg
	opacity         float64
}

type bystanderWinManager struct {
	mu       sync.Mutex
	startMu  sync.Mutex
	started  bool
	readyCh  chan struct{}
	hwnd     uintptr
	state    bystanderOverlayState
	visible  bool
	closeRC  bystRect
	fontRC   bystRect
	dpiScale float64
	lastW    int32
	lastH    int32
}

var (
	bystMgr     = &bystanderWinManager{
		state: bystanderOverlayState{
			status:          "idle",
			timerText:       "00:00",
			showTranslation: true,
			showAnswer:      true,
			fontSize:        "md",
			opacity:         0.92,
		},
		dpiScale: 1.0,
	}
	bystWndProcOnce sync.Once
	bystWndProcCB   uintptr
)

func rgbColor(r, g, b byte) uintptr {
	return uintptr(uint32(r) | uint32(g)<<8 | uint32(b)<<16)
}

func speakerBadgeColors(idx int) (bg, border, text uintptr) {
	palette := [6][3][3]byte{
		{{16, 48, 66}, {56, 189, 248}, {125, 211, 252}},  // Sky
		{{12, 46, 36}, {16, 185, 129}, {110, 231, 183}},  // Emerald
		{{18, 38, 70}, {59, 130, 246}, {147, 197, 253}},  // Cobalt
		{{60, 26, 26}, {249, 112, 102}, {252, 165, 165}}, // Coral
		{{14, 46, 44}, {20, 184, 166}, {94, 234, 212}},   // Teal
		{{30, 41, 59}, {148, 163, 184}, {203, 213, 225}}, // Slate
	}
	if idx < 0 {
		idx = -idx
	}
	c := palette[idx%len(palette)]
	return rgbColor(c[0][0], c[0][1], c[0][2]),
		rgbColor(c[1][0], c[1][1], c[1][2]),
		rgbColor(c[2][0], c[2][1], c[2][2])
}

func parseOverlayPayload(payload map[string]any, cur bystanderOverlayState) bystanderOverlayState {
	next := cur
	if v, ok := payload["status"].(string); ok && v != "" {
		next.status = v
	}
	if v, ok := payload["isSpeaking"].(bool); ok {
		next.isSpeaking = v
	}
	if v, ok := payload["timerText"].(string); ok {
		next.timerText = v
	}
	if v, ok := payload["sourceText"].(string); ok {
		next.sourceText = strings.TrimSpace(v)
	}
	if v, ok := payload["translatedText"].(string); ok {
		next.translatedText = strings.TrimSpace(v)
	}
	if v, ok := payload["speakerLabel"].(string); ok {
		next.speakerLabel = strings.TrimSpace(v)
	}
	if v, ok := payload["speakerColorIdx"].(float64); ok {
		next.speakerColorIdx = int(v)
	} else if v, ok := payload["speakerColorIdx"].(int); ok {
		next.speakerColorIdx = v
	}
	if v, ok := payload["showTranslation"].(bool); ok {
		next.showTranslation = v
	}
	if v, ok := payload["showAnswer"].(bool); ok {
		next.showAnswer = v
	}
	if v, ok := payload["answerLoading"].(bool); ok {
		next.answerLoading = v
	}
	if v, ok := payload["answerText"].(string); ok {
		next.answerText = strings.TrimSpace(v)
	}
	if rawPts, ok := payload["answerPoints"].([]any); ok {
		pts := make([]string, 0, len(rawPts))
		for _, item := range rawPts {
			if s, ok2 := item.(string); ok2 && strings.TrimSpace(s) != "" {
				pts = append(pts, strings.TrimSpace(s))
			}
		}
		next.answerPoints = pts
	}
	if v, ok := payload["errorText"].(string); ok {
		next.errorText = strings.TrimSpace(v)
	}
	if v, ok := payload["fontSize"].(string); ok && (v == "sm" || v == "md" || v == "lg") {
		next.fontSize = v
	}
	if v, ok := payload["opacity"].(float64); ok && v >= 0.4 && v <= 1.0 {
		next.opacity = v
	}
	return next
}

func makeOverlayFont(heightPx int32, weight int32) uintptr {
	face, _ := syscall.UTF16PtrFromString("Microsoft YaHei UI")
	h, _, _ := procCreateFontW.Call(
		uintptr(int32(-heightPx)),
		0, 0, 0,
		uintptr(weight),
		0, 0, 0,
		defaultCS,
		0, 0,
		clearTypeQ,
		0,
		uintptr(unsafe.Pointer(face)),
	)
	return h
}

func measureTextHeight(hdc uintptr, text string, width int32, flags uint32) int32 {
	if text == "" || width <= 8 {
		return 0
	}
	u16, err := syscall.UTF16FromString(text)
	if err != nil || len(u16) <= 1 {
		return 0
	}
	rc := bystRect{Left: 0, Top: 0, Right: width, Bottom: 2000}
	_, _, _ = procDrawTextW.Call(
		hdc,
		uintptr(unsafe.Pointer(&u16[0])),
		uintptr(len(u16)-1),
		uintptr(unsafe.Pointer(&rc)),
		uintptr(flags|dtCalcRect),
	)
	return rc.Bottom - rc.Top
}

func drawTextRect(hdc uintptr, text string, rc bystRect, color uintptr, flags uint32) {
	if text == "" {
		return
	}
	u16, err := syscall.UTF16FromString(text)
	if err != nil || len(u16) <= 1 {
		return
	}
	_, _, _ = procSetTextColor.Call(hdc, color)
	_, _, _ = procDrawTextW.Call(
		hdc,
		uintptr(unsafe.Pointer(&u16[0])),
		uintptr(len(u16)-1),
		uintptr(unsafe.Pointer(&rc)),
		uintptr(flags),
	)
}

func ptInRect(rc bystRect, x, y int32) bool {
	return x >= rc.Left && x <= rc.Right && y >= rc.Top && y <= rc.Bottom
}

func (m *bystanderWinManager) scale(px int32) int32 {
	return int32(math.Round(float64(px) * m.dpiScale))
}

func (m *bystanderWinManager) fontHeights(fs string) (srcPx, trPx, ansPx int32) {
	switch fs {
	case "sm":
		return m.scale(15), m.scale(13), m.scale(12)
	case "lg":
		return m.scale(21), m.scale(18), m.scale(15)
	default:
		return m.scale(18), m.scale(15), m.scale(13)
	}
}

func (m *bystanderWinManager) desiredHeightLocked(hdc uintptr, width int32, st bystanderOverlayState) int32 {
	padX := m.scale(16)
	innerW := width - padX*2
	headH := m.scale(34)
	bodyH := m.scale(10)

	srcPx, trPx, ansPx := m.fontHeights(st.fontSize)
	srcFont := makeOverlayFont(srcPx, fwSemiBold)
	trFont := makeOverlayFont(trPx, fwNormal)
	ansFont := makeOverlayFont(ansPx, fwNormal)
	defer procDeleteObject.Call(srcFont)
	defer procDeleteObject.Call(trFont)
	defer procDeleteObject.Call(ansFont)

	wrapFlags := uint32(dtLeft | dtWordBreak | dtNoPrefix | dtEditControl)
	if st.errorText != "" {
		_, _, _ = procSelectObject.Call(hdc, trFont)
		bodyH += measureTextHeight(hdc, st.errorText, innerW, wrapFlags) + m.scale(10)
	} else {
		srcShow := st.sourceText
		if srcShow == "" {
			if st.status == "listening" {
				srcShow = "正在聆听系统声音 / 语音…"
			} else {
				srcShow = "点击「启动旁听」后，字幕与译文将实时置顶显示在这里"
			}
		}
		_, _, _ = procSelectObject.Call(hdc, srcFont)
		roleReserve := int32(0)
		if st.speakerLabel != "" && st.sourceText != "" {
			roleReserve = m.scale(22)
		}
		bodyH += roleReserve + measureTextHeight(hdc, srcShow, innerW, wrapFlags) + m.scale(8)
		if st.showTranslation && st.translatedText != "" && st.translatedText != st.sourceText {
			_, _, _ = procSelectObject.Call(hdc, trFont)
			bodyH += measureTextHeight(hdc, st.translatedText, innerW, wrapFlags) + m.scale(10)
		}
	}

	if st.showAnswer && (st.answerLoading || st.answerText != "") {
		_, _, _ = procSelectObject.Call(hdc, ansFont)
		ansText := st.answerText
		if ansText == "" && st.answerLoading {
			ansText = "正在结合上下文生成回答…"
		} else if !st.answerLoading && len(st.answerPoints) > 0 {
			ansText = ansText + "\n• " + strings.Join(st.answerPoints, "\n• ")
		}
		if st.answerLoading && st.answerText != "" {
			ansText = ansText + " ▍"
		}
		ansBoxH := m.scale(26) + measureTextHeight(hdc, ansText, innerW-m.scale(20), wrapFlags) + m.scale(12)
		bodyH += ansBoxH + m.scale(10)
	}

	total := headH + bodyH + m.scale(8)
	minH := m.scale(106)
	maxH := m.scale(420)
	if total < minH {
		total = minH
	}
	if total > maxH {
		total = maxH
	}
	return total
}

func (m *bystanderWinManager) applyAlphaAndSize(hwnd uintptr) {
	m.mu.Lock()
	st := m.state
	w := m.lastW
	if w <= 0 {
		w = m.scale(580)
		m.lastW = w
	}
	m.mu.Unlock()

	alpha := byte(math.Max(115, math.Min(250, math.Round(st.opacity*255))))
	_, _, _ = procSetLayeredWindowAttrs.Call(hwnd, 0, uintptr(alpha), lwaAlpha)

	hdc, _, _ := procGetDC.Call(hwnd)
	var h int32
	if hdc != 0 {
		h = m.desiredHeightLocked(hdc, w, st)
		_, _, _ = procReleaseDC.Call(hwnd, hdc)
	} else {
		h = m.scale(150)
	}

	m.mu.Lock()
	changed := h != m.lastH
	m.lastH = h
	m.mu.Unlock()

	if changed {
		rgn, _, _ := procCreateRoundRectRgn.Call(0, 0, uintptr(w+1), uintptr(h+1), uintptr(m.scale(18)), uintptr(m.scale(18)))
		if rgn != 0 {
			_, _, _ = procSetWindowRgn.Call(hwnd, rgn, 1)
		}
		var rc bystRect
		_, _, _ = procGetWindowRect.Call(hwnd, uintptr(unsafe.Pointer(&rc)))
		var work bystRect
		_, _, _ = procSystemParametersInfoW.Call(spiGetWorkArea, 0, uintptr(unsafe.Pointer(&work)), 0)
		top := rc.Top
		if work.Bottom > 0 && top+h > work.Bottom-m.scale(8) {
			top = work.Bottom - h - m.scale(8)
			if top < work.Top+m.scale(8) {
				top = work.Top + m.scale(8)
			}
			_, _, _ = procSetWindowPos.Call(hwnd, hwndTopmost, uintptr(rc.Left), uintptr(top), uintptr(w), uintptr(h), swpNoActivate)
		} else {
			_, _, _ = procSetWindowPos.Call(hwnd, hwndTopmost, 0, 0, uintptr(w), uintptr(h), swpNoMove|swpNoActivate)
		}
	}
}

func (m *bystanderWinManager) paint(hwnd uintptr) {
	var ps paintStruct
	hdc, _, _ := procBeginPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
	if hdc == 0 {
		return
	}
	defer procEndPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))

	var cr bystRect
	_, _, _ = procGetClientRect.Call(hwnd, uintptr(unsafe.Pointer(&cr)))
	w := cr.Right - cr.Left
	h := cr.Bottom - cr.Top
	if w <= 0 || h <= 0 {
		return
	}

	m.mu.Lock()
	st := m.state
	m.mu.Unlock()

	// Double-buffer to avoid flicker during rapid mid-speech updates
	memDC, _, _ := procCreateCompatibleDC.Call(hdc)
	memBmp, _, _ := procCreateCompatibleBitmap.Call(hdc, uintptr(w), uintptr(h))
	oldBmp, _, _ := procSelectObject.Call(memDC, memBmp)
	defer func() {
		_, _, _ = procSelectObject.Call(memDC, oldBmp)
		_, _, _ = procDeleteObject.Call(memBmp)
		_, _, _ = procDeleteDC.Call(memDC)
	}()

	_, _, _ = procSetBkMode.Call(memDC, transparentBk)

	// Obsidian-slate background + hairline border
	bgBrush, _, _ := procCreateSolidBrush.Call(rgbColor(9, 14, 23))
	borderColor := rgbColor(71, 85, 105)
	if st.status == "listening" {
		borderColor = rgbColor(56, 189, 248)
	} else if st.status == "paused" {
		borderColor = rgbColor(249, 112, 102)
	}
	borderPen, _, _ := procCreatePen.Call(psSolid, uintptr(max(1, m.scale(1))), borderColor)
	oldBrush, _, _ := procSelectObject.Call(memDC, bgBrush)
	oldPen, _, _ := procSelectObject.Call(memDC, borderPen)
	_, _, _ = procRoundRect.Call(memDC, 0, 0, uintptr(w), uintptr(h), uintptr(m.scale(18)), uintptr(m.scale(18)))
	_, _, _ = procSelectObject.Call(memDC, oldBrush)
	_, _, _ = procSelectObject.Call(memDC, oldPen)
	_, _, _ = procDeleteObject.Call(bgBrush)
	_, _, _ = procDeleteObject.Call(borderPen)

	padX := m.scale(16)
	headH := m.scale(34)

	// Header divider line
	divPen, _, _ := procCreatePen.Call(psSolid, 1, rgbColor(30, 41, 59))
	_, _, _ = procSelectObject.Call(memDC, divPen)
	// Fill thin header divider
	divBrush, _, _ := procCreateSolidBrush.Call(rgbColor(30, 41, 59))
	divRect := bystRect{Left: 1, Top: headH, Right: w - 1, Bottom: headH + 1}
	_, _, _ = procFillRect.Call(memDC, uintptr(unsafe.Pointer(&divRect)), divBrush)
	_, _, _ = procDeleteObject.Call(divBrush)
	_, _, _ = procDeleteObject.Call(divPen)

	// Status dot
	dotColor := rgbColor(100, 116, 139)
	statusLabel := "旁听者 · 待机（可拖动至桌面任意位置）"
	switch st.status {
	case "listening":
		if st.isSpeaking {
			dotColor = rgbColor(56, 189, 248)
			statusLabel = "旁听者 · 正在识别"
		} else {
			dotColor = rgbColor(16, 185, 129)
			statusLabel = "旁听者 · 聆听中"
		}
	case "paused":
		dotColor = rgbColor(249, 112, 102)
		statusLabel = "旁听者 · 已暂停"
	case "error":
		dotColor = rgbColor(244, 63, 94)
		statusLabel = "旁听者 · 提示"
	}
	dotBrush, _, _ := procCreateSolidBrush.Call(dotColor)
	nullPen, _, _ := procGetStockObject.Call(8) // NULL_PEN
	_, _, _ = procSelectObject.Call(memDC, dotBrush)
	_, _, _ = procSelectObject.Call(memDC, nullPen)
	dSz := m.scale(8)
	dy := (headH - dSz) / 2
	_, _, _ = procEllipse.Call(memDC, uintptr(padX), uintptr(dy), uintptr(padX+dSz), uintptr(dy+dSz))
	_, _, _ = procDeleteObject.Call(dotBrush)

	metaFont := makeOverlayFont(m.scale(12), fwSemiBold)
	oldFont, _, _ := procSelectObject.Call(memDC, metaFont)
	headText := statusLabel
	if st.timerText != "" && (st.status == "listening" || st.status == "paused") {
		headText = statusLabel + "   " + st.timerText
	}
	drawTextRect(memDC, headText, bystRect{Left: padX + dSz + m.scale(8), Top: 0, Right: w - m.scale(82), Bottom: headH}, rgbColor(203, 213, 225), dtLeft|dtVCenter|dtSingleLine|dtNoPrefix|dtEndEllipsis)

	// Top-right hit buttons: A (font size) and × (close/hide)
	btnSz := m.scale(24)
	btnY := (headH - btnSz) / 2
	closeRC := bystRect{Left: w - m.scale(12) - btnSz, Top: btnY, Right: w - m.scale(12), Bottom: btnY + btnSz}
	fontRC := bystRect{Left: closeRC.Left - m.scale(6) - btnSz, Top: btnY, Right: closeRC.Left - m.scale(6), Bottom: btnY + btnSz}
	m.mu.Lock()
	m.closeRC = closeRC
	m.fontRC = fontRC
	m.mu.Unlock()

	fontLbl := "A"
	if st.fontSize == "sm" {
		fontLbl = "A-"
	} else if st.fontSize == "lg" {
		fontLbl = "A+"
	}
	drawTextRect(memDC, fontLbl, fontRC, rgbColor(148, 163, 184), dtCenter|dtVCenter|dtSingleLine|dtNoPrefix)
	drawTextRect(memDC, "×", closeRC, rgbColor(148, 163, 184), dtCenter|dtVCenter|dtSingleLine|dtNoPrefix)
	_, _, _ = procSelectObject.Call(memDC, oldFont)
	_, _, _ = procDeleteObject.Call(metaFont)

	// Body content
	curY := headH + m.scale(10)
	innerW := w - padX*2
	srcPx, trPx, ansPx := m.fontHeights(st.fontSize)
	srcFont := makeOverlayFont(srcPx, fwSemiBold)
	trFont := makeOverlayFont(trPx, fwNormal)
	ansFont := makeOverlayFont(ansPx, fwNormal)
	ansTagFont := makeOverlayFont(m.scale(11), fwBold)
	defer procDeleteObject.Call(srcFont)
	defer procDeleteObject.Call(trFont)
	defer procDeleteObject.Call(ansFont)
	defer procDeleteObject.Call(ansTagFont)

	wrapFlags := uint32(dtLeft | dtWordBreak | dtNoPrefix | dtEditControl)
	if st.errorText != "" {
		_, _, _ = procSelectObject.Call(memDC, trFont)
		eh := measureTextHeight(memDC, st.errorText, innerW, wrapFlags)
		drawTextRect(memDC, st.errorText, bystRect{Left: padX, Top: curY, Right: w - padX, Bottom: curY + eh + 4}, rgbColor(253, 164, 175), wrapFlags)
		curY += eh + m.scale(10)
	} else {
		srcShow := st.sourceText
		srcCol := rgbColor(248, 250, 252)
		if srcShow == "" {
			srcCol = rgbColor(148, 163, 184)
			if st.status == "listening" {
				srcShow = "正在聆听系统声音 / 语音…"
			} else {
				srcShow = "点击「启动旁听」后，字幕与译文将实时置顶显示在这里"
			}
		}
		if st.speakerLabel != "" && st.sourceText != "" {
			roleFont := makeOverlayFont(m.scale(11), fwBold)
			_, _, _ = procSelectObject.Call(memDC, roleFont)
			// Estimate compact pill width
			pillText := st.speakerLabel
			u16, _ := syscall.UTF16FromString(pillText)
			var mrc bystRect
			mrc.Right = innerW
			mrc.Bottom = m.scale(20)
			if len(u16) > 1 {
				_, _, _ = procDrawTextW.Call(memDC, uintptr(unsafe.Pointer(&u16[0])), uintptr(len(u16)-1), uintptr(unsafe.Pointer(&mrc)), uintptr(dtLeft|dtSingleLine|dtCalcRect|dtNoPrefix))
			}
			pillW := min(innerW, mrc.Right-mrc.Left+m.scale(16))
			pillH := m.scale(19)
			bgC, bdC, txC := speakerBadgeColors(st.speakerColorIdx)
			pBrush, _, _ := procCreateSolidBrush.Call(bgC)
			pPen, _, _ := procCreatePen.Call(psSolid, 1, bdC)
			_, _, _ = procSelectObject.Call(memDC, pBrush)
			_, _, _ = procSelectObject.Call(memDC, pPen)
			_, _, _ = procRoundRect.Call(memDC, uintptr(padX), uintptr(curY), uintptr(padX+pillW), uintptr(curY+pillH), uintptr(m.scale(9)), uintptr(m.scale(9)))
			_, _, _ = procDeleteObject.Call(pBrush)
			_, _, _ = procDeleteObject.Call(pPen)
			drawTextRect(memDC, pillText, bystRect{Left: padX, Top: curY, Right: padX + pillW, Bottom: curY + pillH}, txC, dtCenter|dtVCenter|dtSingleLine|dtNoPrefix|dtEndEllipsis)
			_, _, _ = procDeleteObject.Call(roleFont)
			curY += pillH + m.scale(4)
		}
		_, _, _ = procSelectObject.Call(memDC, srcFont)
		sh := measureTextHeight(memDC, srcShow, innerW, wrapFlags)
		drawTextRect(memDC, srcShow, bystRect{Left: padX, Top: curY, Right: w - padX, Bottom: curY + sh + 4}, srcCol, wrapFlags)
		curY += sh + m.scale(7)

		if st.showTranslation && st.translatedText != "" && st.translatedText != st.sourceText {
			_, _, _ = procSelectObject.Call(memDC, trFont)
			th := measureTextHeight(memDC, st.translatedText, innerW, wrapFlags)
			drawTextRect(memDC, st.translatedText, bystRect{Left: padX, Top: curY, Right: w - padX, Bottom: curY + th + 4}, rgbColor(125, 211, 252), wrapFlags)
			curY += th + m.scale(10)
		}
	}

	if st.showAnswer && (st.answerLoading || st.answerText != "") {
		ansText := st.answerText
		ansHeader := "AI 回答"
		if st.answerLoading {
			ansHeader = "AI 回答 · 同步生成中"
			if ansText == "" {
				ansText = "正在结合上下文生成回答…"
			} else {
				ansText = ansText + " ▍"
			}
		} else if len(st.answerPoints) > 0 {
			ansText = ansText + "\n• " + strings.Join(st.answerPoints, "\n• ")
		}
		_, _, _ = procSelectObject.Call(memDC, ansFont)
		ah := measureTextHeight(memDC, ansText, innerW-m.scale(20), wrapFlags)
		boxBottom := min(h-m.scale(10), curY+m.scale(24)+ah+m.scale(10))
		if boxBottom > curY+m.scale(30) {
			ansBrush, _, _ := procCreateSolidBrush.Call(rgbColor(11, 36, 30))
			ansPen, _, _ := procCreatePen.Call(psSolid, 1, rgbColor(16, 185, 129))
			_, _, _ = procSelectObject.Call(memDC, ansBrush)
			_, _, _ = procSelectObject.Call(memDC, ansPen)
			_, _, _ = procRoundRect.Call(memDC, uintptr(padX), uintptr(curY), uintptr(w-padX), uintptr(boxBottom), uintptr(m.scale(10)), uintptr(m.scale(10)))
			_, _, _ = procDeleteObject.Call(ansBrush)
			_, _, _ = procDeleteObject.Call(ansPen)

			_, _, _ = procSelectObject.Call(memDC, ansTagFont)
			drawTextRect(memDC, ansHeader, bystRect{Left: padX + m.scale(10), Top: curY + m.scale(5), Right: w - padX - m.scale(10), Bottom: curY + m.scale(22)}, rgbColor(110, 231, 183), dtLeft|dtVCenter|dtSingleLine|dtNoPrefix)
			_, _, _ = procSelectObject.Call(memDC, ansFont)
			drawTextRect(memDC, ansText, bystRect{Left: padX + m.scale(10), Top: curY + m.scale(23), Right: w - padX - m.scale(10), Bottom: boxBottom - m.scale(6)}, rgbColor(236, 253, 245), wrapFlags)
		}
	}

	_, _, _ = procBitBlt.Call(hdc, 0, 0, uintptr(w), uintptr(h), memDC, 0, 0, srcCopy)
}

func bystanderOverlayWndProc(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
	switch msg {
	case wmEraseBkgnd:
		return 1
	case wmPaint:
		bystMgr.paint(hwnd)
		return 0
	case wmNcHitTest:
		x := int32(int16(lParam & 0xFFFF))
		y := int32(int16((lParam >> 16) & 0xFFFF))
		var rc bystRect
		_, _, _ = procGetWindowRect.Call(hwnd, uintptr(unsafe.Pointer(&rc)))
		lx := x - rc.Left
		ly := y - rc.Top
		bystMgr.mu.Lock()
		cRC := bystMgr.closeRC
		fRC := bystMgr.fontRC
		bystMgr.mu.Unlock()
		if ptInRect(cRC, lx, ly) || ptInRect(fRC, lx, ly) {
			return htClient
		}
		// Return HTCAPTION everywhere else for buttery native Windows dragging across monitors!
		return htCaption
	case wmLButtonDown:
		lx := int32(int16(lParam & 0xFFFF))
		ly := int32(int16((lParam >> 16) & 0xFFFF))
		bystMgr.mu.Lock()
		cRC := bystMgr.closeRC
		fRC := bystMgr.fontRC
		bystMgr.mu.Unlock()
		if ptInRect(cRC, lx, ly) {
			bystMgr.mu.Lock()
			bystMgr.visible = false
			bystMgr.mu.Unlock()
			_, _, _ = procShowWindow.Call(hwnd, swHide)
			return 0
		}
		if ptInRect(fRC, lx, ly) {
			bystMgr.mu.Lock()
			switch bystMgr.state.fontSize {
			case "sm":
				bystMgr.state.fontSize = "md"
			case "md":
				bystMgr.state.fontSize = "lg"
			default:
				bystMgr.state.fontSize = "sm"
			}
			bystMgr.mu.Unlock()
			bystMgr.applyAlphaAndSize(hwnd)
			_, _, _ = procInvalidateRect.Call(hwnd, 0, 0)
			return 0
		}
	case wmAppUpdate:
		bystMgr.applyAlphaAndSize(hwnd)
		_, _, _ = procInvalidateRect.Call(hwnd, 0, 0)
		return 0
	case wmAppShow:
		bystMgr.applyAlphaAndSize(hwnd)
		_, _, _ = procShowWindow.Call(hwnd, swShowNoActivate)
		_, _, _ = procSetWindowPos.Call(hwnd, hwndTopmost, 0, 0, 0, 0, swpNoMove|swpNoSize|swpNoActivate|swpShowWindow)
		_, _, _ = procInvalidateRect.Call(hwnd, 0, 0)
		return 0
	case wmAppHide:
		_, _, _ = procShowWindow.Call(hwnd, swHide)
		return 0
	case wmClose:
		bystMgr.mu.Lock()
		bystMgr.visible = false
		bystMgr.mu.Unlock()
		_, _, _ = procShowWindow.Call(hwnd, swHide)
		return 0
	case wmDestroy:
		_, _, _ = procPostQuitMessage.Call(0)
		return 0
	}
	r, _, _ := procDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
	return r
}

func (m *bystanderWinManager) ensureStarted() error {
	m.startMu.Lock()
	if m.started {
		ready := m.readyCh
		m.startMu.Unlock()
		<-ready
		if m.hwnd == 0 {
			return fmt.Errorf("悬浮字幕窗口创建失败")
		}
		return nil
	}
	m.started = true
	m.readyCh = make(chan struct{})
	ready := m.readyCh
	m.startMu.Unlock()

	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()

		hInst, _, _ := procGetModuleHandleW.Call(0)
		screenDC, _, _ := procGetDC.Call(0)
		dpi := int32(96)
		if screenDC != 0 {
			if d, _, _ := procGetDeviceCaps.Call(screenDC, logPixelsY); d > 0 {
				dpi = int32(d)
			}
			_, _, _ = procReleaseDC.Call(0, screenDC)
		}
		m.mu.Lock()
		m.dpiScale = float64(dpi) / 96.0
		if m.dpiScale < 1.0 {
			m.dpiScale = 1.0
		}
		w := m.scale(580)
		h := m.scale(136)
		m.lastW = w
		m.lastH = h
		m.mu.Unlock()

		bystWndProcOnce.Do(func() {
			bystWndProcCB = syscall.NewCallback(bystanderOverlayWndProc)
		})
		clsName, _ := syscall.UTF16PtrFromString("LogosBystanderOverlayWnd")
		cursor, _, _ := procLoadCursorW.Call(0, idcArrow)
		var wc wndClassExW
		wc.cbSize = uint32(unsafe.Sizeof(wc))
		wc.lpfnWndProc = bystWndProcCB
		wc.hInstance = hInst
		wc.hCursor = cursor
		wc.lpszClassName = clsName
		_, _, _ = procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))

		var work bystRect
		_, _, _ = procSystemParametersInfoW.Call(spiGetWorkArea, 0, uintptr(unsafe.Pointer(&work)), 0)
		scrW := work.Right - work.Left
		scrH := work.Bottom - work.Top
		if scrW <= 0 || scrH <= 0 {
			sw, _, _ := procGetSystemMetrics.Call(0)
			sh, _, _ := procGetSystemMetrics.Call(1)
			scrW, scrH = int32(sw), int32(sh)
		}
		startX := work.Left + (scrW-w)/2
		startY := work.Bottom - h - m.scale(38)
		if startY < m.scale(24) {
			startY = m.scale(80)
		}

		titlePtr, _ := syscall.UTF16PtrFromString("Logos 旁听者悬浮字幕")
		hwnd, _, _ := procCreateWindowExW.Call(
			wsExTopmost|wsExToolWindow|wsExLayered|wsExNoActivate,
			uintptr(unsafe.Pointer(clsName)),
			uintptr(unsafe.Pointer(titlePtr)),
			wsPopup,
			uintptr(startX),
			uintptr(startY),
			uintptr(w),
			uintptr(h),
			0, 0, hInst, 0,
		)
		m.mu.Lock()
		m.hwnd = hwnd
		m.mu.Unlock()
		if hwnd != 0 {
			rgn, _, _ := procCreateRoundRectRgn.Call(0, 0, uintptr(w+1), uintptr(h+1), uintptr(m.scale(18)), uintptr(m.scale(18)))
			if rgn != 0 {
				_, _, _ = procSetWindowRgn.Call(hwnd, rgn, 1)
			}
			alpha := byte(math.Max(115, math.Min(250, math.Round(m.state.opacity*255))))
			_, _, _ = procSetLayeredWindowAttrs.Call(hwnd, 0, uintptr(alpha), lwaAlpha)
		}
		close(ready)
		if hwnd == 0 {
			return
		}

		type winMsg struct {
			hwnd    uintptr
			message uint32
			wParam  uintptr
			lParam  uintptr
			time    uint32
			ptX     int32
			ptY     int32
		}
		var msg winMsg
		for {
			r, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
			if int32(r) <= 0 {
				break
			}
			_, _, _ = procTranslateMessage.Call(uintptr(unsafe.Pointer(&msg)))
			_, _, _ = procDispatchMessageW.Call(uintptr(unsafe.Pointer(&msg)))
		}
	}()

	<-ready
	if m.hwnd == 0 {
		return fmt.Errorf("悬浮字幕窗口创建失败")
	}
	return nil
}

// IsBystanderOverlaySupported reports whether a native OS-level always-on-top draggable overlay window is supported.
func (a *App) IsBystanderOverlaySupported() bool {
	return true
}

// ShowBystanderOverlay displays the independent always-on-top desktop subtitle window above all apps.
func (a *App) ShowBystanderOverlay(payload map[string]any) error {
	if err := bystMgr.ensureStarted(); err != nil {
		return err
	}
	bystMgr.mu.Lock()
	if payload != nil {
		bystMgr.state = parseOverlayPayload(payload, bystMgr.state)
	}
	bystMgr.visible = true
	hwnd := bystMgr.hwnd
	bystMgr.mu.Unlock()
	_, _, _ = procPostMessageW.Call(hwnd, wmAppShow, 0, 0)
	return nil
}

// UpdateBystanderOverlay updates live caption, mid-speech translation, and AI answer text on the desktop overlay.
func (a *App) UpdateBystanderOverlay(payload map[string]any) error {
	bystMgr.mu.Lock()
	if payload != nil {
		bystMgr.state = parseOverlayPayload(payload, bystMgr.state)
	}
	hwnd := bystMgr.hwnd
	vis := bystMgr.visible
	bystMgr.mu.Unlock()
	if hwnd != 0 && vis {
		_, _, _ = procPostMessageW.Call(hwnd, wmAppUpdate, 0, 0)
	}
	return nil
}

// HideBystanderOverlay hides the independent desktop subtitle window without terminating the listening session.
func (a *App) HideBystanderOverlay() error {
	bystMgr.mu.Lock()
	bystMgr.visible = false
	hwnd := bystMgr.hwnd
	bystMgr.mu.Unlock()
	if hwnd != 0 {
		_, _, _ = procPostMessageW.Call(hwnd, wmAppHide, 0, 0)
	}
	return nil
}
