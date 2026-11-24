//go:build windows

package main

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"syscall"
	"unsafe"
)

var (
	user32DLL   = syscall.NewLazyDLL("user32.dll")
	kernel32DLL = syscall.NewLazyDLL("kernel32.dll")

	procOpenClipboard              = user32DLL.NewProc("OpenClipboard")
	procCloseClipboard             = user32DLL.NewProc("CloseClipboard")
	procIsClipboardFormatAvailable = user32DLL.NewProc("IsClipboardFormatAvailable")
	procGetClipboardData           = user32DLL.NewProc("GetClipboardData")
	procRegisterClipboardFormatW   = user32DLL.NewProc("RegisterClipboardFormatW")

	procGlobalLock    = kernel32DLL.NewProc("GlobalLock")
	procGlobalUnlock  = kernel32DLL.NewProc("GlobalUnlock")
	procGlobalSize    = kernel32DLL.NewProc("GlobalSize")
	procRtlMoveMemory = kernel32DLL.NewProc("RtlMoveMemory")
)

const (
	cfDIB   = 8
	cfDIBV5 = 17
)

func readClipboardFormatBytes(fmtID uintptr) ([]byte, bool) {
	avail, _, _ := procIsClipboardFormatAvailable.Call(fmtID)
	if avail == 0 {
		return nil, false
	}
	hMem, _, _ := procGetClipboardData.Call(fmtID)
	if hMem == 0 {
		return nil, false
	}
	ptr, _, _ := procGlobalLock.Call(hMem)
	if ptr == 0 {
		return nil, false
	}
	defer procGlobalUnlock.Call(hMem)

	sz, _, _ := procGlobalSize.Call(hMem)
	if sz == 0 || sz > 64*1024*1024 {
		return nil, false
	}
	buf := make([]byte, int(sz))
	// Copy straight from the locked HGLOBAL via Win32 RtlMoveMemory so go vet never sees uintptr->unsafe.Pointer.
	procRtlMoveMemory.Call(uintptr(unsafe.Pointer(&buf[0])), ptr, sz)
	return buf, true
}

func dibToPNG(dib []byte) ([]byte, error) {
	if len(dib) < 40 {
		return nil, fmt.Errorf("无效的剪贴板 DIB 位图头")
	}
	hdrSize := int(binary.LittleEndian.Uint32(dib[0:4]))
	if hdrSize < 40 || hdrSize > len(dib) {
		return nil, fmt.Errorf("不支持的 DIB 头长度: %d", hdrSize)
	}
	width := int(int32(binary.LittleEndian.Uint32(dib[4:8])))
	rawHeight := int(int32(binary.LittleEndian.Uint32(dib[8:12])))
	bpp := int(binary.LittleEndian.Uint16(dib[14:16]))
	compression := int(binary.LittleEndian.Uint32(dib[16:20]))

	if width <= 0 || rawHeight == 0 || width > 16384 {
		return nil, fmt.Errorf("无效位图尺寸: %dx%d", width, rawHeight)
	}
	topDown := rawHeight < 0
	height := rawHeight
	if height < 0 {
		height = -height
	}
	if height > 16384 {
		return nil, fmt.Errorf("位图高度超限: %d", height)
	}

	pixelOffset := hdrSize
	// BI_BITFIELDS (3) with 40-byte BITMAPINFOHEADER appends 3 DWORD color masks (12 bytes)
	if hdrSize == 40 && compression == 3 {
		pixelOffset += 12
	}
	if bpp != 24 && bpp != 32 {
		return nil, fmt.Errorf("暂不支持 %d 位剪贴板位图", bpp)
	}
	stride := ((width*bpp + 31) / 32) * 4
	if pixelOffset+stride*height > len(dib) {
		return nil, fmt.Errorf("剪贴板位图数据不完整")
	}

	img := image.NewNRGBA(image.Rect(0, 0, width, height))
	bytesPerPx := bpp / 8
	for row := 0; row < height; row++ {
		srcY := row
		if !topDown {
			srcY = height - 1 - row
		}
		rowBase := pixelOffset + srcY*stride
		for col := 0; col < width; col++ {
			off := rowBase + col*bytesPerPx
			b := dib[off]
			g := dib[off+1]
			r := dib[off+2]
			a := byte(255)
			if bpp == 32 && dib[off+3] != 0 {
				a = dib[off+3]
			}
			img.SetNRGBA(col, row, color.NRGBA{R: r, G: g, B: b, A: a})
		}
	}
	var out bytes.Buffer
	if err := png.Encode(&out, img); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
}

// LocalReadClipboardImage reads PNG or DIB image data from the Windows clipboard as base64 PNG.
func (a *App) LocalReadClipboardImage() (string, error) {
	ok, _, _ := procOpenClipboard.Call(0)
	if ok == 0 {
		return "", fmt.Errorf("无法打开系统剪贴板")
	}
	defer procCloseClipboard.Call()

	pngFmtName, _ := syscall.UTF16PtrFromString("PNG")
	pngFmtID, _, _ := procRegisterClipboardFormatW.Call(uintptr(unsafe.Pointer(pngFmtName)))
	if pngFmtID != 0 {
		if rawPNG, found := readClipboardFormatBytes(pngFmtID); found && len(rawPNG) > 8 {
			return base64.StdEncoding.EncodeToString(rawPNG), nil
		}
	}
	for _, fmtID := range []uintptr{cfDIBV5, cfDIB} {
		if dib, found := readClipboardFormatBytes(fmtID); found {
			pngBytes, err := dibToPNG(dib)
			if err == nil && len(pngBytes) > 0 {
				return base64.StdEncoding.EncodeToString(pngBytes), nil
			}
		}
	}
	return "", fmt.Errorf("剪贴板中未检测到图片")
}
