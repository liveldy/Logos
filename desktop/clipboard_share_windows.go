//go:build windows

package main

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"fmt"
	"image"
	"image/draw"
	_ "image/png"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const gmemMoveable uintptr = 0x0002

var (
	procEmptyClipboard   = user32DLL.NewProc("EmptyClipboard")
	procSetClipboardData = user32DLL.NewProc("SetClipboardData")
	procGlobalAlloc      = kernel32DLL.NewProc("GlobalAlloc")
	procGlobalFree       = kernel32DLL.NewProc("GlobalFree")
)

// pngToDIB converts PNG bytes into a 32-bit bottom-up BITMAPINFOHEADER DIB composited over white.
func pngToDIB(pngBytes []byte) ([]byte, error) {
	img, _, err := image.Decode(bytes.NewReader(pngBytes))
	if err != nil {
		return nil, fmt.Errorf("解码 PNG 图片失败: %w", err)
	}
	bounds := img.Bounds()
	w, h := bounds.Dx(), bounds.Dy()
	if w <= 0 || h <= 0 {
		return nil, fmt.Errorf("无效的图片尺寸")
	}

	rgba := image.NewRGBA(image.Rect(0, 0, w, h))
	draw.Draw(rgba, rgba.Bounds(), image.White, image.Point{}, draw.Src)
	draw.Draw(rgba, rgba.Bounds(), img, bounds.Min, draw.Over)

	const hdrSize = 40
	pixelSize := w * h * 4
	out := make([]byte, hdrSize+pixelSize)

	binary.LittleEndian.PutUint32(out[0:4], hdrSize)
	binary.LittleEndian.PutUint32(out[4:8], uint32(int32(w)))
	binary.LittleEndian.PutUint32(out[8:12], uint32(int32(h))) // positive height => bottom-up DIB
	binary.LittleEndian.PutUint16(out[12:14], 1)              // biPlanes
	binary.LittleEndian.PutUint16(out[14:16], 32)             // biBitCount
	binary.LittleEndian.PutUint32(out[16:20], 0)              // BI_RGB
	binary.LittleEndian.PutUint32(out[20:24], uint32(pixelSize))

	for y := 0; y < h; y++ {
		srcRow := (h - 1 - y) * rgba.Stride
		dstRow := hdrSize + y*w*4
		for x := 0; x < w; x++ {
			sp := srcRow + x*4
			dp := dstRow + x*4
			out[dp+0] = rgba.Pix[sp+2] // B
			out[dp+1] = rgba.Pix[sp+1] // G
			out[dp+2] = rgba.Pix[sp+0] // R
			out[dp+3] = 255            // opaque alpha
		}
	}
	return out, nil
}

func allocClipboardMem(data []byte) (uintptr, error) {
	if len(data) == 0 {
		return 0, fmt.Errorf("empty clipboard payload")
	}
	hMem, _, callErr := procGlobalAlloc.Call(gmemMoveable, uintptr(len(data)))
	if hMem == 0 {
		return 0, fmt.Errorf("GlobalAlloc failed: %v", callErr)
	}
	ptr, _, lockErr := procGlobalLock.Call(hMem)
	if ptr == 0 {
		_, _, _ = procGlobalFree.Call(hMem)
		return 0, fmt.Errorf("GlobalLock failed: %v", lockErr)
	}
	_, _, _ = procRtlMoveMemory.Call(ptr, uintptr(unsafe.Pointer(&data[0])), uintptr(len(data)))
	_, _, _ = procGlobalUnlock.Call(hMem)
	return hMem, nil
}

func openClipboardWithRetry() error {
	for i := 0; i < 12; i++ {
		ok, _, _ := procOpenClipboard.Call(0)
		if ok != 0 {
			return nil
		}
		time.Sleep(20 * time.Millisecond)
	}
	return fmt.Errorf("无法打开系统剪贴板")
}

// LocalCopyClipboardImage writes a base64-encoded PNG image onto the Windows clipboard in PNG and CF_DIB formats.
func (a *App) LocalCopyClipboardImage(b64Data string) error {
	rawB64 := strings.TrimSpace(b64Data)
	if idx := strings.Index(rawB64, ","); idx >= 0 && strings.HasPrefix(strings.ToLower(rawB64[:idx]), "data:") {
		rawB64 = rawB64[idx+1:]
	}
	pngBytes, err := base64.StdEncoding.DecodeString(rawB64)
	if err != nil || len(pngBytes) == 0 {
		return fmt.Errorf("无效的图片 Base64 数据")
	}
	dibBytes, err := pngToDIB(pngBytes)
	if err != nil {
		return err
	}

	if err := openClipboardWithRetry(); err != nil {
		return err
	}
	defer procCloseClipboard.Call()

	if ok, _, _ := procEmptyClipboard.Call(); ok == 0 {
		return fmt.Errorf("清空剪贴板失败")
	}

	pngFmtName, _ := syscall.UTF16PtrFromString("PNG")
	cfPNG, _, _ := procRegisterClipboardFormatW.Call(uintptr(unsafe.Pointer(pngFmtName)))
	if cfPNG != 0 {
		if hPNG, memErr := allocClipboardMem(pngBytes); memErr == nil {
			res, _, _ := procSetClipboardData.Call(cfPNG, hPNG)
			if res == 0 {
				_, _, _ = procGlobalFree.Call(hPNG)
			}
		}
	}

	hDIB, err := allocClipboardMem(dibBytes)
	if err != nil {
		return err
	}
	if res, _, _ := procSetClipboardData.Call(cfDIB, hDIB); res == 0 {
		_, _, _ = procGlobalFree.Call(hDIB)
		return fmt.Errorf("写入 CF_DIB 剪贴板图片失败")
	}
	return nil
}
