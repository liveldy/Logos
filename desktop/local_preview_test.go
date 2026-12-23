//go:build windows

package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestLegacyNativePickerStubsNeverCrash(t *testing.T) {
	app := NewApp()
	if res, err := app.PickLocalPreviewFile(); err != nil || res["cancelled"] != true {
		t.Fatalf("expected cancelled=true from PickLocalPreviewFile, got %#v err=%v", res, err)
	}
	if res, err := app.PickImageDataURL(); err != nil || res["cancelled"] != true {
		t.Fatalf("expected cancelled=true from PickImageDataURL, got %#v err=%v", res, err)
	}
	if path, cancelled, err := pickNativeSaveFilePath("sample.pdf"); err != nil || !cancelled || path != "" {
		t.Fatalf("expected disabled native save picker, got path=%q cancelled=%v err=%v", path, cancelled, err)
	}
}

func TestLocalPreviewRegistryAndCustomAssetServing(t *testing.T) {
	tmp := t.TempDir()
	sample := filepath.Join(tmp, "sample.md")
	if err := os.WriteFile(sample, []byte("# Preview Test\nHello"), 0o644); err != nil {
		t.Fatal(err)
	}

	app := NewApp()
	tok := app.registerLocalPreviewFile(sample)
	if tok == "" {
		t.Fatal("expected non-empty token")
	}

	req := httptest.NewRequest(http.MethodGet, "/__local_preview/"+tok, nil)
	rec := httptest.NewRecorder()
	app.handleCustomAssets(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	if rec.Body.String() != "# Preview Test\nHello" {
		t.Fatalf("unexpected body: %q", rec.Body.String())
	}

	reqBad := httptest.NewRequest(http.MethodGet, "/__local_preview/../etc/passwd", nil)
	recBad := httptest.NewRecorder()
	app.handleCustomAssets(recBad, reqBad)
	if recBad.Code != http.StatusNotFound {
		t.Fatalf("expected 404 on invalid token, got %d", recBad.Code)
	}
}
