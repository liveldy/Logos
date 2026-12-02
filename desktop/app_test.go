package main

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBuildExplorerCommandLineAndLocalFiles(t *testing.T) {
	fileCmd := buildExplorerCommandLine(`C:\Windows\explorer.exe`, `C:\Users\Demo\AppData\Roaming\Logos\vault\控制与科学笔记\欢迎使用 Logos.md`, false)
	if !strings.Contains(fileCmd, `/select,"C:\Users\Demo\AppData\Roaming\Logos\vault\控制与科学笔记\欢迎使用 Logos.md"`) {
		t.Fatalf("unexpected file explorer cmdline: %s", fileCmd)
	}
	dirCmd := buildExplorerCommandLine(`C:\Windows\explorer.exe`, `C:\Users\Demo\AppData\Roaming\Logos\vault\控制与科学笔记`, true)
	if dirCmd != `"C:\Windows\explorer.exe" "C:\Users\Demo\AppData\Roaming\Logos\vault\控制与科学笔记"` {
		t.Fatalf("unexpected dir explorer cmdline: %s", dirCmd)
	}

	tmp := t.TempDir()
	app := &App{
		vaultDir: tmp,
		metaPath: filepath.Join(tmp, ".logos-vault.json"),
	}
	bk, err := app.LocalCreateBook("测试书籍", "作者", "", "")
	if err != nil {
		t.Fatalf("LocalCreateBook failed: %v", err)
	}
	doc, err := app.LocalCreateDoc(bk.ID, "", "章节 1.md", "章节 1", "# Hello", nil)
	if err != nil {
		t.Fatalf("LocalCreateDoc failed: %v", err)
	}
	diskPath := filepath.Join(tmp, filepath.FromSlash(doc.Path))
	if _, err := os.Stat(diskPath); err != nil {
		t.Fatalf("expected local doc materialized on disk at %s: %v", diskPath, err)
	}

	// Verify custom image cover sanitization and share-source provenance linkage
	sampleDataCover := "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
	updBk, err := app.LocalUpdateBook(bk.ID, bk.Title, bk.Author, sampleDataCover, "含自定义封面的书籍")
	if err != nil || updBk.Cover != sampleDataCover {
		t.Fatalf("LocalUpdateBook custom image cover failed: err=%v upd=%+v", err, updBk)
	}
	if _, err := app.LocalUpdateBook(bk.ID, bk.Title, bk.Author, "data:image/svg+xml;base64,PHN2Zz4=", ""); err == nil {
		t.Fatalf("expected SVG data URI rejection for local book cover")
	}
	linkedBk, err := app.LocalLinkBookShare(bk.ID, "shr_test123", "2026-11-27T10:00:00Z")
	if err != nil || linkedBk.SourceShareID != "shr_test123" {
		t.Fatalf("LocalLinkBookShare failed: err=%v bk=%+v", err, linkedBk)
	}
	linkedDoc, err := app.LocalLinkDocShare(doc.ID, "shr_testdoc1", "2026-11-27T10:00:00Z")
	if err != nil || linkedDoc.SourceShareID != "shr_testdoc1" {
		t.Fatalf("LocalLinkDocShare failed: err=%v doc=%+v", err, linkedDoc)
	}
}

func TestDibToPNG(t *testing.T) {
	// Construct a minimal 2x2 24-bit DIB (stride padded to 8 bytes per row)
	dib := make([]byte, 40+8*2)
	binary.LittleEndian.PutUint32(dib[0:4], 40)
	binary.LittleEndian.PutUint32(dib[4:8], 2)
	binary.LittleEndian.PutUint32(dib[8:12], 2)
	binary.LittleEndian.PutUint16(dib[12:14], 1)
	binary.LittleEndian.PutUint16(dib[14:16], 24)
	// Bottom row (row 1): blue pixel, green pixel
	dib[40], dib[41], dib[42] = 255, 0, 0
	dib[43], dib[44], dib[45] = 0, 255, 0
	// Top row (row 0): red pixel, white pixel
	dib[48], dib[49], dib[50] = 0, 0, 255
	dib[51], dib[52], dib[53] = 255, 255, 255

	pngBytes, err := dibToPNG(dib)
	if err != nil {
		t.Fatalf("dibToPNG failed: %v", err)
	}
	img, err := png.Decode(bytes.NewReader(pngBytes))
	if err != nil || img.Bounds().Dx() != 2 || img.Bounds().Dy() != 2 {
		t.Fatalf("decoded png mismatch: err=%v img=%v", err, img)
	}
}

func TestPngToDIBRoundTrip(t *testing.T) {
	src := image.NewRGBA(image.Rect(0, 0, 3, 2))
	src.SetRGBA(0, 0, color.RGBA{R: 37, G: 99, B: 235, A: 255})
	src.SetRGBA(1, 0, color.RGBA{R: 15, G: 23, B: 42, A: 255})
	src.SetRGBA(2, 0, color.RGBA{R: 255, G: 255, B: 255, A: 0}) // transparent composites over white
	src.SetRGBA(0, 1, color.RGBA{R: 16, G: 185, B: 129, A: 255})
	src.SetRGBA(1, 1, color.RGBA{R: 56, G: 189, B: 248, A: 255})
	src.SetRGBA(2, 1, color.RGBA{R: 226, G: 232, B: 240, A: 255})

	var buf bytes.Buffer
	if err := png.Encode(&buf, src); err != nil {
		t.Fatalf("png.Encode failed: %v", err)
	}
	b64 := base64.StdEncoding.EncodeToString(buf.Bytes())
	if _, err := base64.StdEncoding.DecodeString(b64); err != nil {
		t.Fatalf("b64 check failed: %v", err)
	}
	dib, err := pngToDIB(buf.Bytes())
	if err != nil {
		t.Fatalf("pngToDIB failed: %v", err)
	}
	if len(dib) != 40+3*2*4 {
		t.Fatalf("unexpected DIB byte length: got %d, want %d", len(dib), 40+3*2*4)
	}
	roundPNG, err := dibToPNG(dib)
	if err != nil {
		t.Fatalf("dibToPNG round-trip failed: %v", err)
	}
	decoded, err := png.Decode(bytes.NewReader(roundPNG))
	if err != nil || decoded.Bounds().Dx() != 3 || decoded.Bounds().Dy() != 2 {
		t.Fatalf("decoded round-trip PNG mismatch: err=%v bounds=%v", err, decoded)
	}
	r, g, b, _ := decoded.At(0, 0).RGBA()
	if uint8(r>>8) != 37 || uint8(g>>8) != 99 || uint8(b>>8) != 235 {
		t.Fatalf("pixel(0,0) color mismatch: got (%d,%d,%d)", r>>8, g>>8, b>>8)
	}
	r2, g2, b2, _ := decoded.At(2, 0).RGBA()
	if uint8(r2>>8) != 255 || uint8(g2>>8) != 255 || uint8(b2>>8) != 255 {
		t.Fatalf("transparent pixel(2,0) expected white background, got (%d,%d,%d)", r2>>8, g2>>8, b2>>8)
	}
}
