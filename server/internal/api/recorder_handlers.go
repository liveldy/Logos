package api

import (
	"bytes"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"logos-server/internal/tz"
)

type RecorderSegment struct {
	Start float64 `json:"start"`
	End   float64 `json:"end"`
	Text  string  `json:"text"`
}

type RecorderItemView struct {
	ID          string            `json:"id"`
	Title       string            `json:"title"`
	MimeType    string            `json:"mime_type"`
	SizeBytes   int64             `json:"size_bytes"`
	DurationSec float64           `json:"duration_sec"`
	Language    string            `json:"language"`
	Transcript  string            `json:"transcript"`
	Segments    []RecorderSegment `json:"segments"`
	Notes       string            `json:"notes"`
	Summary     string            `json:"summary"`
	Tags        []string          `json:"tags"`
	STTEngine   string            `json:"stt_engine"`
	HasAudio    bool              `json:"has_audio"`
	AudioURL    string            `json:"audio_url,omitempty"`
	CreatedAt   string            `json:"created_at"`
	UpdatedAt   string            `json:"updated_at"`
}

var reRecorderSafeOwner = regexp.MustCompile(`[^A-Za-z0-9_.-]+`)

func recorderNewID() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return "rec_" + hex.EncodeToString(b)
}

func recorderExtFromNameOrMime(name, mimeType string) string {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(name)))
	switch ext {
	case ".webm", ".wav", ".mp3", ".m4a", ".ogg", ".flac", ".mp4", ".aac", ".opus":
		return ext
	}
	mt := strings.ToLower(strings.TrimSpace(mimeType))
	switch {
	case strings.Contains(mt, "wav"):
		return ".wav"
	case strings.Contains(mt, "mpeg"), strings.Contains(mt, "mp3"):
		return ".mp3"
	case strings.Contains(mt, "mp4"), strings.Contains(mt, "m4a"), strings.Contains(mt, "aac"):
		return ".m4a"
	case strings.Contains(mt, "ogg"), strings.Contains(mt, "opus"):
		return ".ogg"
	case strings.Contains(mt, "flac"):
		return ".flac"
	default:
		return ".webm"
	}
}

func recorderMimeFromExt(ext string) string {
	switch strings.ToLower(ext) {
	case ".wav":
		return "audio/wav"
	case ".mp3":
		return "audio/mpeg"
	case ".m4a", ".mp4":
		return "audio/mp4"
	case ".aac":
		return "audio/aac"
	case ".ogg", ".opus":
		return "audio/ogg"
	case ".flac":
		return "audio/flac"
	default:
		return "audio/webm"
	}
}

func (s *Server) recorderOwnerDir(ownerID string) string {
	dataDir := ""
	if s.cfg != nil {
		dataDir = s.cfg.Snapshot().DataDir
	}
	if dataDir == "" {
		dataDir = "./data"
	}
	safeOwner := reRecorderSafeOwner.ReplaceAllString(strings.TrimSpace(ownerID), "_")
	if safeOwner == "" {
		safeOwner = "local"
	}
	return filepath.Join(dataDir, "users", safeOwner, "recorder")
}

func (s *Server) recorderResolveAudioPath(ownerID, audioRel string) string {
	rel := filepath.Base(strings.TrimSpace(audioRel))
	if rel == "" || rel == "." || rel == ".." {
		return ""
	}
	return filepath.Join(s.recorderOwnerDir(ownerID), rel)
}

func (s *Server) recorderDB() *sql.DB {
	if s.authSvc == nil || s.authSvc.Store() == nil {
		return nil
	}
	return s.authSvc.Store().DB
}

func scanRecorderRow(row interface{ Scan(...any) error }) (RecorderItemView, string, error) {
	var v RecorderItemView
	var audioRel, segJSON, tagsJSON string
	var createdAt, updatedAt time.Time
	err := row.Scan(
		&v.ID, &v.Title, &audioRel, &v.MimeType, &v.SizeBytes, &v.DurationSec,
		&v.Language, &v.Transcript, &segJSON, &v.Notes, &v.Summary, &tagsJSON,
		&v.STTEngine, &createdAt, &updatedAt,
	)
	if err != nil {
		return v, "", err
	}
	v.Segments = []RecorderSegment{}
	if segJSON != "" {
		_ = json.Unmarshal([]byte(segJSON), &v.Segments)
	}
	v.Tags = []string{}
	if tagsJSON != "" {
		_ = json.Unmarshal([]byte(tagsJSON), &v.Tags)
	}
	v.HasAudio = strings.TrimSpace(audioRel) != ""
	if v.HasAudio {
		v.AudioURL = "/api/recorder/audio/" + v.ID
	}
	v.CreatedAt = createdAt.UTC().Format(time.RFC3339)
	v.UpdatedAt = updatedAt.UTC().Format(time.RFC3339)
	return v, audioRel, nil
}

func (s *Server) handleRecorderSTTStatus(w http.ResponseWriter, r *http.Request) {
	out := map[string]any{
		"ok":                true,
		"local_available":   false,
		"local_engine":      "",
		"available_engines": []string{},
		"models":            []string{},
		"ffmpeg":            false,
		"official_audio":    false,
	}
	if s.pyWorker != nil && strings.TrimSpace(s.pyWorker.BaseURL()) != "" {
		cli := &http.Client{Timeout: 4 * time.Second}
		req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, strings.TrimRight(s.pyWorker.BaseURL(), "/")+"/stt/status", nil)
		if err == nil {
			if resp, rErr := cli.Do(req); rErr == nil {
				defer resp.Body.Close()
				if resp.StatusCode == http.StatusOK {
					var st struct {
						Available        bool           `json:"available"`
						Engine           string         `json:"engine"`
						AvailableEngines []string       `json:"available_engines"`
						DefaultModel     string         `json:"default_model"`
						Models           []string       `json:"models"`
						CachedModels     []string       `json:"cached_models"`
						Diarization      map[string]any `json:"diarization"`
						FFmpeg           bool           `json:"ffmpeg"`
					}
					if json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&st) == nil {
						out["local_available"] = st.Available
						out["local_engine"] = st.Engine
						out["available_engines"] = st.AvailableEngines
						out["default_model"] = st.DefaultModel
						out["models"] = st.Models
						out["cached_models"] = st.CachedModels
						if st.Diarization != nil {
							out["diarization"] = st.Diarization
						}
						out["ffmpeg"] = st.FFmpeg
					}
				}
			}
		}
	}
	if mgr := s.ensureRuntimeCfg(); mgr != nil {
		cfg := mgr.OfficialAI()
		if cfg.Enabled && strings.TrimSpace(cfg.BaseURL) != "" && cfg.APIKeyEnc != "" {
			out["official_audio"] = true
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleRecorderListItems(w http.ResponseWriter, r *http.Request) {
	db := s.recorderDB()
	if db == nil {
		writeErr(w, http.StatusServiceUnavailable, "旁听者服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	rows, err := db.Query(`
		SELECT id, title, audio_rel, mime_type, size_bytes, duration_sec,
		       language, transcript, segments_json, notes, summary, tags_json,
		       stt_engine, created_at, updated_at
		FROM recorder_items
		WHERE owner_id = ?
		ORDER BY updated_at DESC
	`, ownerID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer rows.Close()
	items := make([]RecorderItemView, 0, 16)
	for rows.Next() {
		v, _, scanErr := scanRecorderRow(rows)
		if scanErr == nil {
			items = append(items, v)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "items": items})
}

func (s *Server) handleRecorderCreateItem(w http.ResponseWriter, r *http.Request) {
	db := s.recorderDB()
	if db == nil {
		writeErr(w, http.StatusServiceUnavailable, "旁听者服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	id := recorderNewID()
	now := time.Now().UTC()

	var (
		title       string
		audioRel    string
		mimeType    = "audio/webm"
		sizeBytes   int64
		durationSec float64
		language    = "auto"
		transcript  string
		segments    = []RecorderSegment{}
		notes       string
		summary     string
		tags        = []string{}
		sttEngine   string
	)

	ct := strings.ToLower(r.Header.Get("Content-Type"))
	if strings.Contains(ct, "multipart/form-data") {
		r.Body = http.MaxBytesReader(w, r.Body, 128<<20)
		if err := r.ParseMultipartForm(16 << 20); err != nil {
			writeErr(w, http.StatusBadRequest, "音频上传解析失败："+err.Error())
			return
		}
		title = strings.TrimSpace(r.FormValue("title"))
		language = strings.TrimSpace(r.FormValue("language"))
		if language == "" {
			language = "auto"
		}
		transcript = r.FormValue("transcript")
		notes = r.FormValue("notes")
		summary = r.FormValue("summary")
		sttEngine = strings.TrimSpace(r.FormValue("stt_engine"))
		if d, err := strconv.ParseFloat(strings.TrimSpace(r.FormValue("duration_sec")), 64); err == nil && d >= 0 {
			durationSec = d
		}
		if rawSeg := strings.TrimSpace(r.FormValue("segments_json")); rawSeg != "" {
			_ = json.Unmarshal([]byte(rawSeg), &segments)
		}
		if rawTags := strings.TrimSpace(r.FormValue("tags_json")); rawTags != "" {
			_ = json.Unmarshal([]byte(rawTags), &tags)
		}
		if f, fh, err := r.FormFile("audio"); err == nil && f != nil {
			defer f.Close()
			if fm := strings.TrimSpace(fh.Header.Get("Content-Type")); fm != "" && fm != "application/octet-stream" {
				mimeType = fm
			}
			if pm := strings.TrimSpace(r.FormValue("mime_type")); pm != "" {
				mimeType = pm
			}
			ext := recorderExtFromNameOrMime(fh.Filename, mimeType)
			if mimeType == "audio/webm" || mimeType == "" {
				mimeType = recorderMimeFromExt(ext)
			}
			dir := s.recorderOwnerDir(ownerID)
			if mkErr := os.MkdirAll(dir, 0o755); mkErr != nil {
				writeErr(w, http.StatusInternalServerError, mkErr.Error())
				return
			}
			audioRel = id + ext
			dstPath := filepath.Join(dir, audioRel)
			dst, crErr := os.Create(dstPath)
			if crErr != nil {
				writeErr(w, http.StatusInternalServerError, crErr.Error())
				return
			}
			n, cpErr := io.Copy(dst, f)
			_ = dst.Close()
			if cpErr != nil {
				_ = os.Remove(dstPath)
				writeErr(w, http.StatusInternalServerError, cpErr.Error())
				return
			}
			sizeBytes = n
			if title == "" {
				base := strings.TrimSuffix(filepath.Base(fh.Filename), filepath.Ext(fh.Filename))
				if base != "" {
					title = base
				}
			}
		}
	} else {
		var body struct {
			Title       string            `json:"title"`
			DurationSec float64           `json:"duration_sec"`
			Language    string            `json:"language"`
			Transcript  string            `json:"transcript"`
			Segments    []RecorderSegment `json:"segments"`
			Notes       string            `json:"notes"`
			Summary     string            `json:"summary"`
			Tags        []string          `json:"tags"`
			STTEngine   string            `json:"stt_engine"`
			MimeType    string            `json:"mime_type"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&body); err != nil {
			writeErr(w, http.StatusBadRequest, "无效的记录数据")
			return
		}
		title = strings.TrimSpace(body.Title)
		durationSec = body.DurationSec
		if body.Language != "" {
			language = body.Language
		}
		if body.MimeType != "" {
			mimeType = body.MimeType
		}
		transcript = body.Transcript
		if body.Segments != nil {
			segments = body.Segments
		}
		notes = body.Notes
		summary = body.Summary
		if body.Tags != nil {
			tags = body.Tags
		}
		sttEngine = strings.TrimSpace(body.STTEngine)
	}

	if title == "" {
		title = "录音记录 " + now.In(tz.China).Format("2006-01-02 15:04")
	}
	segBytes, _ := json.Marshal(segments)
	tagsBytes, _ := json.Marshal(tags)
	_, err := db.Exec(`
		INSERT INTO recorder_items (
			id, owner_id, title, audio_rel, mime_type, size_bytes, duration_sec,
			language, transcript, segments_json, notes, summary, tags_json,
			stt_engine, created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, ownerID, title, audioRel, mimeType, sizeBytes, durationSec,
		language, transcript, string(segBytes), notes, summary, string(tagsBytes),
		sttEngine, now, now)
	if err != nil {
		if audioRel != "" {
			_ = os.Remove(s.recorderResolveAudioPath(ownerID, audioRel))
		}
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	item := RecorderItemView{
		ID:          id,
		Title:       title,
		MimeType:    mimeType,
		SizeBytes:   sizeBytes,
		DurationSec: durationSec,
		Language:    language,
		Transcript:  transcript,
		Segments:    segments,
		Notes:       notes,
		Summary:     summary,
		Tags:        tags,
		STTEngine:   sttEngine,
		HasAudio:    audioRel != "",
		CreatedAt:   now.Format(time.RFC3339),
		UpdatedAt:   now.Format(time.RFC3339),
	}
	if item.HasAudio {
		item.AudioURL = "/api/recorder/audio/" + id
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "item": item})
}

func (s *Server) handleRecorderUpdateItem(w http.ResponseWriter, r *http.Request) {
	db := s.recorderDB()
	if db == nil {
		writeErr(w, http.StatusServiceUnavailable, "旁听者服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		writeErr(w, http.StatusBadRequest, "缺少记录 ID")
		return
	}
	curRow := db.QueryRow(`
		SELECT id, title, audio_rel, mime_type, size_bytes, duration_sec,
		       language, transcript, segments_json, notes, summary, tags_json,
		       stt_engine, created_at, updated_at
		FROM recorder_items WHERE id = ? AND owner_id = ?
	`, id, ownerID)
	cur, _, err := scanRecorderRow(curRow)
	if err != nil {
		if err == sql.ErrNoRows {
			writeErr(w, http.StatusNotFound, "未找到该录音记录")
			return
		}
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	var body struct {
		Title       *string            `json:"title"`
		DurationSec *float64           `json:"duration_sec"`
		Language    *string            `json:"language"`
		Transcript  *string            `json:"transcript"`
		Segments    *[]RecorderSegment `json:"segments"`
		Notes       *string            `json:"notes"`
		Summary     *string            `json:"summary"`
		Tags        *[]string          `json:"tags"`
		STTEngine   *string            `json:"stt_engine"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的更新数据")
		return
	}
	if body.Title != nil && strings.TrimSpace(*body.Title) != "" {
		cur.Title = strings.TrimSpace(*body.Title)
	}
	if body.DurationSec != nil && *body.DurationSec >= 0 {
		cur.DurationSec = *body.DurationSec
	}
	if body.Language != nil && strings.TrimSpace(*body.Language) != "" {
		cur.Language = strings.TrimSpace(*body.Language)
	}
	if body.Transcript != nil {
		cur.Transcript = *body.Transcript
	}
	if body.Segments != nil {
		cur.Segments = *body.Segments
	}
	if body.Notes != nil {
		cur.Notes = *body.Notes
	}
	if body.Summary != nil {
		cur.Summary = *body.Summary
	}
	if body.Tags != nil {
		cur.Tags = *body.Tags
	}
	if body.STTEngine != nil {
		cur.STTEngine = strings.TrimSpace(*body.STTEngine)
	}
	now := time.Now().UTC()
	segBytes, _ := json.Marshal(cur.Segments)
	tagsBytes, _ := json.Marshal(cur.Tags)
	if _, err := db.Exec(`
		UPDATE recorder_items
		SET title = ?, duration_sec = ?, language = ?, transcript = ?, segments_json = ?,
		    notes = ?, summary = ?, tags_json = ?, stt_engine = ?, updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, cur.Title, cur.DurationSec, cur.Language, cur.Transcript, string(segBytes),
		cur.Notes, cur.Summary, string(tagsBytes), cur.STTEngine, now, id, ownerID); err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	cur.UpdatedAt = now.Format(time.RFC3339)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "item": cur})
}

func (s *Server) handleRecorderDeleteItem(w http.ResponseWriter, r *http.Request) {
	db := s.recorderDB()
	if db == nil {
		writeErr(w, http.StatusServiceUnavailable, "旁听者服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	id := strings.TrimSpace(r.PathValue("id"))
	var audioRel string
	err := db.QueryRow(`SELECT audio_rel FROM recorder_items WHERE id = ? AND owner_id = ?`, id, ownerID).Scan(&audioRel)
	if err != nil {
		if err == sql.ErrNoRows {
			writeErr(w, http.StatusNotFound, "未找到该录音记录")
			return
		}
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	_, err = db.Exec(`DELETE FROM recorder_items WHERE id = ? AND owner_id = ?`, id, ownerID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	if p := s.recorderResolveAudioPath(ownerID, audioRel); p != "" {
		_ = os.Remove(p)
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleRecorderServeAudio(w http.ResponseWriter, r *http.Request) {
	db := s.recorderDB()
	if db == nil {
		writeErr(w, http.StatusServiceUnavailable, "旁听者服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	id := strings.TrimSpace(r.PathValue("id"))
	var audioRel, mimeType string
	err := db.QueryRow(`SELECT audio_rel, mime_type FROM recorder_items WHERE id = ? AND owner_id = ?`, id, ownerID).Scan(&audioRel, &mimeType)
	if err != nil {
		writeErr(w, http.StatusNotFound, "音频不存在")
		return
	}
	p := s.recorderResolveAudioPath(ownerID, audioRel)
	if p == "" {
		writeErr(w, http.StatusNotFound, "音频不存在")
		return
	}
	f, err := os.Open(p)
	if err != nil {
		writeErr(w, http.StatusNotFound, "音频文件缺失")
		return
	}
	defer f.Close()
	fi, err := f.Stat()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	if mimeType != "" {
		w.Header().Set("Content-Type", mimeType)
	}
	w.Header().Set("Accept-Ranges", "bytes")
	http.ServeContent(w, r, filepath.Base(p), fi.ModTime(), f)
}

func (s *Server) handleRecorderTranscribe(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ItemID      string `json:"item_id"`
		AudioBase64 string `json:"audio_base64"`
		Filename    string `json:"filename"`
		MimeType    string `json:"mime_type"`
		Engine      string `json:"engine"`     // "auto" | "local" | "cloud"
		Language    string `json:"language"`   // "auto" | "zh" | "en" | ...
		ModelSize   string `json:"model_size"` // "tiny" | "base" | "small" | ...
		ProfileID   string `json:"profile_id"`
		BaseURL     string `json:"base_url"`
		APIKey      string `json:"api_key"`
		Model       string `json:"model"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 80<<20)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的转写请求")
		return
	}
	ownerID := s.workspaceOwner(r)
	db := s.recorderDB()
	var audioPath, mimeType, filename string
	if body.ItemID != "" && db != nil {
		var audioRel string
		err := db.QueryRow(`SELECT audio_rel, mime_type FROM recorder_items WHERE id = ? AND owner_id = ?`, body.ItemID, ownerID).Scan(&audioRel, &mimeType)
		if err != nil {
			writeErr(w, http.StatusNotFound, "未找到录音记录")
			return
		}
		audioPath = s.recorderResolveAudioPath(ownerID, audioRel)
		filename = filepath.Base(audioPath)
	}
	if filename == "" {
		filename = strings.TrimSpace(body.Filename)
		if filename == "" {
			filename = "recording" + recorderExtFromNameOrMime("", body.MimeType)
		}
	}
	if mimeType == "" {
		mimeType = body.MimeType
	}
	if audioPath == "" && strings.TrimSpace(body.AudioBase64) == "" {
		writeErr(w, http.StatusBadRequest, "缺少可转写的音频内容")
		return
	}

	reqEngine := strings.ToLower(strings.TrimSpace(body.Engine))
	if reqEngine == "" {
		reqEngine = "auto"
	}

	type sttResult struct {
		Engine   string            `json:"engine"`
		Text     string            `json:"text"`
		Language string            `json:"language"`
		Duration float64           `json:"duration"`
		Segments []RecorderSegment `json:"segments"`
	}

	tryLocal := func() (*sttResult, int, string) {
		if s.pyWorker == nil || strings.TrimSpace(s.pyWorker.BaseURL()) == "" {
			return nil, http.StatusServiceUnavailable, "本地 Python 工作进程未启动"
		}
		payloadMap := map[string]any{
			"language":   body.Language,
			"model_size": body.ModelSize,
			"filename":   filename,
		}
		if audioPath != "" {
			payloadMap["file_path"] = audioPath
		} else {
			payloadMap["audio_base64"] = body.AudioBase64
		}
		b, _ := json.Marshal(payloadMap)
		cli := &http.Client{Timeout: 5 * time.Minute}
		req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, strings.TrimRight(s.pyWorker.BaseURL(), "/")+"/stt/transcribe", bytes.NewReader(b))
		if err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		req.Header.Set("Content-Type", "application/json")
		resp, err := cli.Do(req)
		if err != nil {
			return nil, http.StatusBadGateway, "本地转写服务调用失败：" + err.Error()
		}
		defer resp.Body.Close()
		var parsed struct {
			OK       bool              `json:"ok"`
			Error    string            `json:"error"`
			Engine   string            `json:"engine"`
			Text     string            `json:"text"`
			Language string            `json:"language"`
			Duration float64           `json:"duration"`
			Segments []RecorderSegment `json:"segments"`
		}
		_ = json.NewDecoder(io.LimitReader(resp.Body, 8<<20)).Decode(&parsed)
		if resp.StatusCode != http.StatusOK || !parsed.OK {
			msg := parsed.Error
			if msg == "" {
				msg = fmt.Sprintf("本地转写失败 (HTTP %d)", resp.StatusCode)
			}
			return nil, resp.StatusCode, msg
		}
		if parsed.Segments == nil {
			parsed.Segments = []RecorderSegment{}
		}
		return &sttResult{
			Engine:   parsed.Engine,
			Text:     parsed.Text,
			Language: parsed.Language,
			Duration: parsed.Duration,
			Segments: parsed.Segments,
		}, http.StatusOK, ""
	}

	tryCloud := func() (*sttResult, int, string) {
		baseURL := strings.TrimRight(strings.TrimSpace(body.BaseURL), "/")
		apiKey := strings.TrimSpace(body.APIKey)
		model := strings.TrimSpace(body.Model)
		if body.ProfileID == OfficialProfileID {
			if mgr := s.ensureRuntimeCfg(); mgr != nil && s.authSvc != nil {
				cfg := mgr.OfficialAI()
				if cfg.Enabled && strings.TrimSpace(cfg.BaseURL) != "" {
					baseURL = strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
					apiKey = strings.TrimSpace(s.authSvc.DecryptSecret(cfg.APIKeyEnc))
				}
			}
		}
		if baseURL == "" || apiKey == "" {
			return nil, http.StatusBadRequest, "使用云端 Whisper 转写需先在请求或模型库中配置 OpenAI 兼容接口地址与 API Key"
		}
		if model == "" {
			if strings.Contains(strings.ToLower(baseURL), "groq") {
				model = "whisper-large-v3-turbo"
			} else {
				model = "whisper-1"
			}
		}
		var audioBytes []byte
		var err error
		if audioPath != "" {
			audioBytes, err = os.ReadFile(audioPath)
		} else {
			rawB64 := body.AudioBase64
			if idx := strings.Index(rawB64, ","); idx >= 0 {
				rawB64 = rawB64[idx+1:]
			}
			audioBytes, err = base64.StdEncoding.DecodeString(rawB64)
		}
		if err != nil || len(audioBytes) == 0 {
			return nil, http.StatusBadRequest, "读取音频数据失败"
		}
		var buf bytes.Buffer
		mw := multipart.NewWriter(&buf)
		fw, err := mw.CreateFormFile("file", filename)
		if err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		if _, err := fw.Write(audioBytes); err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		_ = mw.WriteField("model", model)
		_ = mw.WriteField("response_format", "verbose_json")
		if lang := strings.TrimSpace(body.Language); lang != "" && strings.ToLower(lang) != "auto" {
			_ = mw.WriteField("language", lang)
		}
		_ = mw.Close()

		endpoint := baseURL
		if !strings.HasSuffix(endpoint, "/audio/transcriptions") {
			if !strings.HasSuffix(endpoint, "/v1") && !strings.Contains(endpoint, "/openai/v1") {
				endpoint += "/v1"
			}
			endpoint += "/audio/transcriptions"
		}
		req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, endpoint, &buf)
		if err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set("Authorization", "Bearer "+apiKey)
		cli := &http.Client{Timeout: 4 * time.Minute}
		resp, err := cli.Do(req)
		if err != nil {
			return nil, http.StatusBadGateway, "云端语音转写连接失败：" + err.Error()
		}
		defer resp.Body.Close()
		rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			msg := strings.TrimSpace(string(rawResp))
			if len(msg) > 240 {
				msg = msg[:240]
			}
			return nil, resp.StatusCode, fmt.Sprintf("云端语音转写返回错误 (%d)：%s", resp.StatusCode, msg)
		}
		var parsed struct {
			Text     string            `json:"text"`
			Language string            `json:"language"`
			Duration float64           `json:"duration"`
			Segments []RecorderSegment `json:"segments"`
		}
		if err := json.Unmarshal(rawResp, &parsed); err != nil {
			return nil, http.StatusBadGateway, "云端转写响应解析失败"
		}
		if parsed.Segments == nil {
			parsed.Segments = []RecorderSegment{}
		}
		text := strings.TrimSpace(parsed.Text)
		if len(parsed.Segments) > 0 && !strings.Contains(text, "\n") {
			lines := make([]string, 0, len(parsed.Segments))
			for _, sg := range parsed.Segments {
				t := strings.TrimSpace(sg.Text)
				if t != "" {
					lines = append(lines, t)
				}
			}
			if len(lines) > 0 {
				text = strings.Join(lines, "\n")
			}
		}
		return &sttResult{
			Engine:   "cloud (" + model + ")",
			Text:     text,
			Language: parsed.Language,
			Duration: parsed.Duration,
			Segments: parsed.Segments,
		}, http.StatusOK, ""
	}

	var (
		res    *sttResult
		code   int
		errMsg string
	)
	switch reqEngine {
	case "cloud":
		res, code, errMsg = tryCloud()
	case "local":
		res, code, errMsg = tryLocal()
	default:
		res, code, errMsg = tryLocal()
		if res == nil && r.Context().Err() == nil && (strings.TrimSpace(body.APIKey) != "" || body.ProfileID == OfficialProfileID) {
			res, code, errMsg = tryCloud()
		}
	}
	if res == nil {
		if code == 0 {
			code = http.StatusUnprocessableEntity
		}
		writeErr(w, code, errMsg)
		return
	}

	if body.ItemID != "" && db != nil {
		segBytes, _ := json.Marshal(res.Segments)
		now := time.Now().UTC()
		if res.Duration > 0 {
			_, _ = db.Exec(`
				UPDATE recorder_items
				SET transcript = ?, segments_json = ?, language = CASE WHEN ? != '' THEN ? ELSE language END,
				    duration_sec = CASE WHEN duration_sec <= 0 THEN ? ELSE duration_sec END,
				    stt_engine = ?, updated_at = ?
				WHERE id = ? AND owner_id = ?
			`, res.Text, string(segBytes), res.Language, res.Language, res.Duration, res.Engine, now, body.ItemID, ownerID)
		} else {
			_, _ = db.Exec(`
				UPDATE recorder_items
				SET transcript = ?, segments_json = ?, language = CASE WHEN ? != '' THEN ? ELSE language END,
				    stt_engine = ?, updated_at = ?
				WHERE id = ? AND owner_id = ?
			`, res.Text, string(segBytes), res.Language, res.Language, res.Engine, now, body.ItemID, ownerID)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"engine":   res.Engine,
		"text":     res.Text,
		"language": res.Language,
		"duration": res.Duration,
		"segments": res.Segments,
	})
}
