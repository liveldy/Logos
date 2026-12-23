package main

import (
	"encoding/base64"
	"os"
	"path/filepath"
	"testing"
)

func TestCustomDesktopFilePickerRPCs(t *testing.T) {
	app := &App{}
	tmp := t.TempDir()

	roots, err := app.ListLocalRoots()
	if err != nil {
		t.Fatalf("ListLocalRoots err: %v", err)
	}
	if roots["defaultDir"] == "" {
		t.Fatalf("expected non-empty defaultDir")
	}

	created, err := app.CreateLocalDir(tmp, "sub_folder")
	if err != nil || created["error"] != nil {
		t.Fatalf("CreateLocalDir failed: %v %#v", err, created)
	}
	bad, _ := app.CreateLocalDir(tmp, "../escape")
	if bad["error"] == nil {
		t.Fatalf("expected traversal rejection")
	}

	target := filepath.Join(tmp, "sub_folder", "sample.txt")
	b64 := base64.StdEncoding.EncodeToString([]byte("hello logos picker"))
	saved, err := app.WriteLocalFileBase64(target, b64)
	if err != nil || saved["error"] != nil {
		t.Fatalf("WriteLocalFileBase64 failed: %v %#v", err, saved)
	}

	stat, err := app.StatLocalPath(target)
	if err != nil || stat["exists"] != true {
		t.Fatalf("StatLocalPath failed: %v %#v", err, stat)
	}

	listing, err := app.ListLocalDir(filepath.Join(tmp, "sub_folder"), false)
	if err != nil || listing["error"] != nil {
		t.Fatalf("ListLocalDir failed: %v %#v", err, listing)
	}
	entries, ok := listing["entries"].([]localPickerEntry)
	if !ok || len(entries) != 1 || entries[0].Name != "sample.txt" {
		t.Fatalf("unexpected entries: %#v", listing["entries"])
	}

	readRes, err := app.ReadLocalFileBase64(target, 1024)
	if err != nil || readRes["error"] != nil {
		t.Fatalf("ReadLocalFileBase64 failed: %v %#v", err, readRes)
	}
	if readRes["base64"] != b64 {
		t.Fatalf("expected matching base64 content")
	}

	prevRes, err := app.OpenLocalFileAsPreview(target)
	if err != nil || prevRes["cancelled"] != false {
		t.Fatalf("OpenLocalFileAsPreview failed: %v %#v", err, prevRes)
	}
	if _, err := os.Stat(target); err != nil {
		t.Fatalf("target missing: %v", err)
	}

	// Ensure legacy native pickers never crash and signal custom picker cleanly.
	legacyOpen, _ := app.PickLocalPreviewFile()
	if legacyOpen["cancelled"] != true {
		t.Fatalf("expected legacy PickLocalPreviewFile cancelled=true, got %#v", legacyOpen)
	}
	legacyImg, _ := app.PickImageDataURL()
	if legacyImg["cancelled"] != true {
		t.Fatalf("expected legacy PickImageDataURL cancelled=true, got %#v", legacyImg)
	}
}
