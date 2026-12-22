package api

import (
	"bytes"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRecorderToolboxInstallUninstall(t *testing.T) {
	srv, store, authSvc, _ := setupTestServerForV180(t)
	token := seedUserAndTokenForV180(t, authSvc, store, "u_rec_test", "RecTester")
	handler := srv.Handler()

	// Install recorder
	req := httptest.NewRequest(http.MethodPost, "/api/toolbox/install", strings.NewReader(`{"tool_ids":["recorder"]}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("install code=%d body=%s", rec.Code, rec.Body.String())
	}
	var resp struct {
		OK             bool   `json:"ok"`
		InstalledTools []string `json:"installed_tools"`
		WorkbenchTools struct {
			Recorder bool `json:"recorder"`
		} `json:"workbench_tools"`
		Catalog []struct {
			ID        string `json:"id"`
			Installed bool   `json:"installed"`
		} `json:"catalog"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal install: %v", err)
	}
	foundInList := false
	for _, id := range resp.InstalledTools {
		if id == "recorder" {
			foundInList = true
		}
	}
	foundInstalledInCat := false
	for _, c := range resp.Catalog {
		if c.ID == "recorder" && c.Installed {
			foundInstalledInCat = true
		}
	}
	if !foundInList || !resp.WorkbenchTools.Recorder || !foundInstalledInCat {
		t.Fatalf("recorder not persisted as installed! list=%v wb=%v cat=%v", resp.InstalledTools, resp.WorkbenchTools.Recorder, foundInstalledInCat)
	}

	// Uninstall recorder
	req = httptest.NewRequest(http.MethodPost, "/api/toolbox/uninstall", strings.NewReader(`{"tool_ids":["recorder"],"clear_data":true}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("uninstall code=%d body=%s", rec.Code, rec.Body.String())
	}
	var unResp struct {
		WorkbenchTools struct {
			Recorder bool `json:"recorder"`
		} `json:"workbench_tools"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &unResp); err != nil {
		t.Fatalf("unmarshal uninstall: %v", err)
	}
	if unResp.WorkbenchTools.Recorder {
		t.Fatalf("expected recorder uninstalled")
	}
}

func TestRecorderCRUDAndAudioRange(t *testing.T) {
	srv, _, _, _ := setupTestServerForV180(t)
	handler := srv.Handler()

	// 1. Check STT status when no worker is running
	req := httptest.NewRequest(http.MethodGet, "/api/recorder/stt-status", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("stt-status code=%d body=%s", rec.Code, rec.Body.String())
	}

	// 2. Upload multipart audio recording
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	_ = mw.WriteField("title", "项目周会")
	_ = mw.WriteField("duration_sec", "42.5")
	_ = mw.WriteField("language", "zh")
	_ = mw.WriteField("notes", "讨论排期")
	fw, err := mw.CreateFormFile("audio", "meeting.wav")
	if err != nil {
		t.Fatalf("form file: %v", err)
	}
	fakeWav := []byte("RIFF0000WAVEfmt data1234567890abcdef")
	_, _ = fw.Write(fakeWav)
	_ = mw.Close()

	req = httptest.NewRequest(http.MethodPost, "/api/recorder/items", &buf)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("create code=%d body=%s", rec.Code, rec.Body.String())
	}
	var createResp struct {
		OK   bool             `json:"ok"`
		Item RecorderItemView `json:"item"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &createResp); err != nil {
		t.Fatalf("decode create: %v", err)
	}
	if !createResp.OK || createResp.Item.ID == "" || !createResp.Item.HasAudio || createResp.Item.Title != "项目周会" {
		t.Fatalf("unexpected created item: %+v", createResp)
	}
	itemID := createResp.Item.ID

	// 3. Stream audio with HTTP Range header
	req = httptest.NewRequest(http.MethodGet, "/api/recorder/audio/"+itemID, nil)
	req.Header.Set("Range", "bytes=0-11")
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusPartialContent {
		t.Fatalf("audio range code=%d body=%q", rec.Code, rec.Body.String())
	}
	bodyBytes, _ := io.ReadAll(rec.Body)
	if string(bodyBytes) != "RIFF0000WAVE" {
		t.Fatalf("unexpected range bytes: %q", string(bodyBytes))
	}

	// 4. Update transcript & segments
	updBody := `{"transcript":"大家好，开始本周例会。","segments":[{"start":0,"end":4.5,"text":"大家好，开始本周例会。"}],"tags":["会议"]}`
	req = httptest.NewRequest(http.MethodPut, "/api/recorder/items/"+itemID, strings.NewReader(updBody))
	req.Header.Set("Content-Type", "application/json")
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("update code=%d body=%s", rec.Code, rec.Body.String())
	}

	// 5. List confirms update
	req = httptest.NewRequest(http.MethodGet, "/api/recorder/items", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "开始本周例会") {
		t.Fatalf("list code=%d body=%s", rec.Code, rec.Body.String())
	}

	// 6. Delete cleans DB & file
	req = httptest.NewRequest(http.MethodDelete, "/api/recorder/items/"+itemID, nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("delete code=%d body=%s", rec.Code, rec.Body.String())
	}
	req = httptest.NewRequest(http.MethodGet, "/api/recorder/audio/"+itemID, nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 after delete, got %d", rec.Code)
	}
}
