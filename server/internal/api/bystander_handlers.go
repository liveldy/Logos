package api

import (
	"bufio"
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
)

type bystanderLiveChunkReq struct {
	AudioBase64       string   `json:"audio_base64"`
	Filename          string   `json:"filename"`
	MimeType          string   `json:"mime_type"`
	Engine            string   `json:"engine"` // ai | cloud | local | auto
	Language          string   `json:"language"`
	ModelSize         string   `json:"model_size"`
	SessionID         string   `json:"session_id"`
	EnableDiarization *bool    `json:"enable_diarization"`
	PrevSpeakers      []string `json:"prev_speakers"`
	AudioMode         string   `json:"audio_mode"` // auto | chat_audio | whisper
	ProfileID         string   `json:"profile_id"`
	BaseURL           string   `json:"base_url"`
	APIKey            string   `json:"api_key"`
	Model             string   `json:"model"`
}

type aiSpeakerEntry struct {
	ID       string
	Label    string
	ColorIdx int
}

type aiSpeakerSession struct {
	Updated  time.Time
	ByLabel  map[string]aiSpeakerEntry
	LastID   string
	NextIdx  int
}

var (
	bystAISpkMu       sync.Mutex
	bystAISpkSessions = map[string]*aiSpeakerSession{}
)

func resetAISpeakerSession(sessionID string) {
	sid := strings.TrimSpace(sessionID)
	if sid == "" {
		return
	}
	bystAISpkMu.Lock()
	delete(bystAISpkSessions, sid)
	bystAISpkMu.Unlock()
}

func assignAISpeakerRole(sessionID, rawLabel string) (id, label string, colorIdx int, changed bool) {
	sid := strings.TrimSpace(sessionID)
	if sid == "" {
		sid = "default"
	}
	cleanLabel := strings.TrimSpace(rawLabel)
	if cleanLabel == "" {
		cleanLabel = "角色 1"
	}
	if len([]rune(cleanLabel)) > 18 {
		cleanLabel = string([]rune(cleanLabel)[:18])
	}
	normKey := strings.ToLower(cleanLabel)
	now := time.Now()

	bystAISpkMu.Lock()
	defer bystAISpkMu.Unlock()

	for k, v := range bystAISpkSessions {
		if now.Sub(v.Updated) > 2*time.Hour {
			delete(bystAISpkSessions, k)
		}
	}
	sess := bystAISpkSessions[sid]
	if sess == nil {
		sess = &aiSpeakerSession{
			Updated: now,
			ByLabel: map[string]aiSpeakerEntry{},
		}
		bystAISpkSessions[sid] = sess
	}
	sess.Updated = now

	entry, ok := sess.ByLabel[normKey]
	if !ok {
		sess.NextIdx++
		entry = aiSpeakerEntry{
			ID:       fmt.Sprintf("spk_%d", sess.NextIdx),
			Label:    cleanLabel,
			ColorIdx: (sess.NextIdx - 1) % 6,
		}
		sess.ByLabel[normKey] = entry
	}
	changed = sess.LastID != "" && sess.LastID != entry.ID
	sess.LastID = entry.ID
	return entry.ID, entry.Label, entry.ColorIdx, changed
}

func looksLikeChatAudioModel(model, baseURL, audioMode string) bool {
	m := strings.ToLower(strings.TrimSpace(audioMode))
	if m == "chat_audio" {
		return true
	}
	if m == "whisper" {
		return false
	}
	ml := strings.ToLower(strings.TrimSpace(model))
	if strings.Contains(ml, "whisper") || strings.Contains(ml, "transcrib") || strings.Contains(ml, "paraformer") || strings.Contains(ml, "sensevoice") {
		return false
	}
	if strings.Contains(ml, "omni") || strings.Contains(ml, "audio-preview") || strings.Contains(ml, "qwen-audio") || strings.Contains(ml, "gemini") {
		return true
	}
	if strings.Contains(strings.ToLower(baseURL), "dashscope") {
		return true
	}
	return false
}

func parseAudioAIJSON(raw string) (text, speakerTag, lang string) {
	cleaned := strings.TrimSpace(raw)
	cleaned = strings.TrimPrefix(cleaned, "```json")
	cleaned = strings.TrimPrefix(cleaned, "```JSON")
	cleaned = strings.TrimPrefix(cleaned, "```")
	cleaned = strings.TrimSuffix(cleaned, "```")
	cleaned = strings.TrimSpace(cleaned)

	var obj struct {
		Text       string `json:"text"`
		SpeakerTag string `json:"speaker_tag"`
		Speaker    string `json:"speaker"`
		Language   string `json:"language"`
	}
	if err := json.Unmarshal([]byte(cleaned), &obj); err == nil {
		spk := strings.TrimSpace(obj.SpeakerTag)
		if spk == "" {
			spk = strings.TrimSpace(obj.Speaker)
		}
		return strings.TrimSpace(obj.Text), spk, strings.TrimSpace(obj.Language)
	}
	if start := strings.Index(cleaned, "{"); start >= 0 {
		if end := strings.LastIndex(cleaned, "}"); end > start {
			if err := json.Unmarshal([]byte(cleaned[start:end+1]), &obj); err == nil {
				spk := strings.TrimSpace(obj.SpeakerTag)
				if spk == "" {
					spk = strings.TrimSpace(obj.Speaker)
				}
				return strings.TrimSpace(obj.Text), spk, strings.TrimSpace(obj.Language)
			}
		}
	}
	return cleaned, "", ""
}

func (s *Server) handleRecorderSpeakerReset(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SessionID string `json:"session_id"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body)
	sid := strings.TrimSpace(body.SessionID)
	resetAISpeakerSession(sid)
	if s.pyWorker != nil && strings.TrimSpace(s.pyWorker.BaseURL()) != "" && sid != "" {
		b, _ := json.Marshal(map[string]string{"session_id": sid})
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		defer cancel()
		if req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(s.pyWorker.BaseURL(), "/")+"/stt/speaker_reset", bytes.NewReader(b)); err == nil {
			req.Header.Set("Content-Type", "application/json")
			cli := &http.Client{Timeout: 5 * time.Second}
			if resp, rErr := cli.Do(req); rErr == nil {
				_ = resp.Body.Close()
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleRecorderLiveChunk(w http.ResponseWriter, r *http.Request) {
	var body bystanderLiveChunkReq
	if err := json.NewDecoder(io.LimitReader(r.Body, 16<<20)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的音频分片请求："+err.Error())
		return
	}
	if strings.TrimSpace(body.AudioBase64) == "" {
		writeErr(w, http.StatusBadRequest, "缺少 audio_base64")
		return
	}
	filename := strings.TrimSpace(body.Filename)
	if filename == "" {
		filename = "chunk.wav"
	}
	reqEngine := strings.ToLower(strings.TrimSpace(body.Engine))
	if reqEngine == "" {
		reqEngine = "auto"
	}
	enableDiar := strings.TrimSpace(body.SessionID) != ""
	if body.EnableDiarization != nil {
		enableDiar = *body.EnableDiarization
	}

	callLocal := func() (map[string]any, int, string) {
		if s.pyWorker == nil || strings.TrimSpace(s.pyWorker.BaseURL()) == "" {
			return nil, http.StatusServiceUnavailable, "本地 Python 工作进程未启动"
		}
		payload := map[string]any{
			"audio_base64":       body.AudioBase64,
			"filename":           filename,
			"language":           body.Language,
			"model_size":         body.ModelSize,
			"engine":             reqEngine,
			"session_id":         strings.TrimSpace(body.SessionID),
			"enable_diarization": enableDiar,
		}
		b, _ := json.Marshal(payload)
		ctx, cancel := context.WithTimeout(r.Context(), 18*time.Second)
		defer cancel()
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(s.pyWorker.BaseURL(), "/")+"/stt/live_chunk", bytes.NewReader(b))
		if err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		req.Header.Set("Content-Type", "application/json")
		cli := &http.Client{Timeout: 20 * time.Second}
		resp, err := cli.Do(req)
		if err != nil {
			return nil, http.StatusBadGateway, err.Error()
		}
		defer resp.Body.Close()
		var parsed map[string]any
		_ = json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(&parsed)
		if resp.StatusCode != http.StatusOK {
			msg, _ := parsed["error"].(string)
			if msg == "" {
				msg = fmt.Sprintf("实时转写失败 (HTTP %d)", resp.StatusCode)
			}
			return nil, resp.StatusCode, msg
		}
		if okVal, _ := parsed["ok"].(bool); !okVal {
			msg, _ := parsed["error"].(string)
			return nil, http.StatusUnprocessableEntity, msg
		}
		return parsed, http.StatusOK, ""
	}

	callCloud := func() (map[string]any, int, string) {
		baseURL := strings.TrimRight(strings.TrimSpace(body.BaseURL), "/")
		apiKey := strings.TrimSpace(body.APIKey)
		model := strings.TrimSpace(body.Model)
		// Resolve saved user profile (masked key or official profile) cleanly
		uid := auth.UserIDFromContext(r.Context())
		if body.ProfileID == OfficialProfileID {
			if mgr := s.ensureRuntimeCfg(); mgr != nil && s.authSvc != nil {
				cfg := mgr.OfficialAI()
				if cfg.Enabled && strings.TrimSpace(cfg.BaseURL) != "" {
					baseURL = strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
					apiKey = strings.TrimSpace(s.authSvc.DecryptSecret(cfg.APIKeyEnc))
					if model == "" {
						model = strings.TrimSpace(cfg.DefaultModel)
					}
				}
			}
		} else if uid != "" && !strings.HasPrefix(uid, "client_") && s.authSvc != nil && (apiKey == "" || strings.Contains(apiKey, "****") || baseURL == "") {
			eff := s.resolveLLMWithOverride(uid, &ai.LLMOverride{
				ProfileID: body.ProfileID,
				BaseURL:   baseURL,
				APIKey:    apiKey,
				Model:     model,
			})
			if baseURL == "" {
				baseURL = strings.TrimRight(strings.TrimSpace(eff.BaseURL), "/")
			}
			if apiKey == "" || strings.Contains(apiKey, "****") {
				apiKey = strings.TrimSpace(eff.APIKey)
			}
			if model == "" {
				model = strings.TrimSpace(eff.Model)
			}
		}
		if baseURL == "" || apiKey == "" {
			return nil, http.StatusBadRequest, "未配置音频处理 AI 的接口地址或 API Key，请在旁听者设置区域选择模型"
		}
		rawB64 := body.AudioBase64
		if idx := strings.Index(rawB64, ","); idx >= 0 {
			rawB64 = rawB64[idx+1:]
		}
		rawB64 = strings.TrimSpace(rawB64)
		audioBytes, err := base64.StdEncoding.DecodeString(rawB64)
		if err != nil || len(audioBytes) == 0 {
			return nil, http.StatusBadRequest, "音频分片解码失败"
		}

		if model == "" {
			lowBase := strings.ToLower(baseURL)
			switch {
			case strings.Contains(lowBase, "dashscope"):
				model = "qwen3-omni-flash"
			case strings.Contains(lowBase, "groq"):
				model = "whisper-large-v3-turbo"
			default:
				model = "whisper-1"
			}
		}

		// Path A: Multimodal Audio AI via OpenAI-compatible chat/completions (STT + language + speaker diarization!)
		if looksLikeChatAudioModel(model, baseURL, body.AudioMode) {
			fmtName := "wav"
			lowFN := strings.ToLower(filename + " " + body.MimeType)
			switch {
			case strings.Contains(lowFN, "mp3") || strings.Contains(lowFN, "mpeg"):
				fmtName = "mp3"
			case strings.Contains(lowFN, "webm"):
				fmtName = "webm"
			case strings.Contains(lowFN, "ogg"):
				fmtName = "ogg"
			case strings.Contains(lowFN, "m4a") || strings.Contains(lowFN, "mp4"):
				fmtName = "mp4"
			}
			mime := "audio/" + fmtName
			if fmtName == "mp3" {
				mime = "audio/mpeg"
			}
			langHint := "自动识别源语言（如 zh/en/ja/ko 等）"
			if l := strings.TrimSpace(body.Language); l != "" && strings.ToLower(l) != "auto" {
				langHint = "优先按语言代码 " + l + " 转写"
			}
			var promptBuf strings.Builder
			promptBuf.WriteString("你是高精度语音转写与说话人音色区分引擎。")
			promptBuf.WriteString(langHint)
			promptBuf.WriteString("。请仔细辨听音频人声：若无人声、仅有静音或背景噪音，text 返回空字符串。不要编造不存在的内容。")
			if enableDiar {
				if len(body.PrevSpeakers) > 0 {
					ps := body.PrevSpeakers
					if len(ps) > 6 {
						ps = ps[len(ps)-6:]
					}
					promptBuf.WriteString("已知近期说话人记录（若音色一致请沿用对应角色名，若是新声音则递增命名如 角色 2/角色 3）：")
					promptBuf.WriteString(strings.Join(ps, "；"))
					promptBuf.WriteString("。")
				} else {
					promptBuf.WriteString("请结合音色为当前主要说话人标注 speaker_tag（首个说话人用“角色 1”，不同音色用“角色 2”、“角色 3”……）。")
				}
			}
			promptBuf.WriteString(`严格只输出合法 JSON：{"text":"转写原文","speaker_tag":"角色 1","language":"zh"}`)

			payload := map[string]any{
				"model": model,
				"messages": []map[string]any{
					{
						"role": "user",
						"content": []map[string]any{
							{
								"type": "input_audio",
								"input_audio": map[string]string{
									"data":   "data:" + mime + ";base64," + rawB64,
									"format": fmtName,
								},
							},
							{"type": "text", "text": promptBuf.String()},
						},
					},
				},
				"temperature": 0.0,
				"max_tokens":  260,
			}
			// Disable reasoning latency on Qwen3.5/3.8 Omni Flash
			if strings.Contains(strings.ToLower(model), "qwen3.5-omni") || strings.Contains(strings.ToLower(model), "qwen3.8-omni") {
				payload["enable_thinking"] = false
			}
			endpoint := baseURL
			if !strings.HasSuffix(endpoint, "/chat/completions") {
				if !strings.HasSuffix(endpoint, "/v1") && !strings.Contains(endpoint, "/openai/v1") && !strings.Contains(endpoint, "/compatible-mode") {
					endpoint += "/v1"
				}
				endpoint += "/chat/completions"
			}
			rawReq, _ := json.Marshal(payload)
			ctx, cancel := context.WithTimeout(r.Context(), 18*time.Second)
			defer cancel()
			req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(rawReq))
			if err != nil {
				return nil, http.StatusInternalServerError, err.Error()
			}
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Authorization", "Bearer "+apiKey)
			cli := &http.Client{Timeout: 20 * time.Second}
			resp, err := cli.Do(req)
			if err != nil {
				return nil, http.StatusBadGateway, "音频 AI 请求失败：" + err.Error()
			}
			defer resp.Body.Close()
			rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
			if resp.StatusCode < 200 || resp.StatusCode >= 300 {
				msg := strings.TrimSpace(string(rawResp))
				if len(msg) > 220 {
					msg = msg[:220]
				}
				return nil, resp.StatusCode, fmt.Sprintf("音频 AI 接口错误 (%d)：%s", resp.StatusCode, msg)
			}
			var parsed struct {
				Choices []struct {
					Message struct {
						Content string `json:"content"`
					} `json:"message"`
				} `json:"choices"`
			}
			if err := json.Unmarshal(rawResp, &parsed); err != nil || len(parsed.Choices) == 0 {
				return nil, http.StatusBadGateway, "音频 AI 响应解析失败"
			}
			text, spkTag, lang := parseAudioAIJSON(parsed.Choices[0].Message.Content)
			out := map[string]any{
				"ok":                 true,
				"engine":             "ai (" + model + ")",
				"text":               text,
				"language":           lang,
				"diarization_engine": "ai (" + model + ")",
			}
			if enableDiar && text != "" {
				spkID, spkLabel, spkColor, spkChanged := assignAISpeakerRole(body.SessionID, spkTag)
				out["speaker_id"] = spkID
				out["speaker_label"] = spkLabel
				out["speaker_color_idx"] = spkColor
				out["speaker_changed"] = spkChanged
			}
			return out, http.StatusOK, ""
		}

		// Path B: Standard OpenAI-compatible Whisper /audio/transcriptions
		var buf bytes.Buffer
		mw := multipart.NewWriter(&buf)
		fw, err := mw.CreateFormFile("file", filename)
		if err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		_, _ = fw.Write(audioBytes)
		_ = mw.WriteField("model", model)
		_ = mw.WriteField("response_format", "json")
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
		ctx, cancel := context.WithTimeout(r.Context(), 18*time.Second)
		defer cancel()
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, &buf)
		if err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set("Authorization", "Bearer "+apiKey)
		cli := &http.Client{Timeout: 20 * time.Second}
		resp, err := cli.Do(req)
		if err != nil {
			return nil, http.StatusBadGateway, err.Error()
		}
		defer resp.Body.Close()
		rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return nil, resp.StatusCode, strings.TrimSpace(string(rawResp))
		}
		var parsed struct {
			Text     string `json:"text"`
			Language string `json:"language"`
		}
		if err := json.Unmarshal(rawResp, &parsed); err != nil {
			return nil, http.StatusBadGateway, "云端响应解析失败"
		}
		return map[string]any{
			"ok":                 true,
			"engine":             "cloud (" + model + ")",
			"text":               strings.TrimSpace(parsed.Text),
			"language":           strings.TrimSpace(parsed.Language),
			"diarization_engine": "whisper-only",
		}, http.StatusOK, ""
	}

	var (
		out  map[string]any
		code int
		msg  string
	)
	hasCloudCreds := strings.TrimSpace(body.APIKey) != "" || strings.TrimSpace(body.BaseURL) != "" || strings.TrimSpace(body.ProfileID) != ""
	switch reqEngine {
	case "ai", "cloud":
		out, code, msg = callCloud()
	case "local":
		out, code, msg = callLocal()
	default:
		if hasCloudCreds {
			out, code, msg = callCloud()
		}
		if out == nil && r.Context().Err() == nil && reqEngine != "ai" {
			out, code, msg = callLocal()
		}
	}
	if out == nil {
		if code == 0 {
			code = http.StatusUnprocessableEntity
		}
		writeErr(w, code, msg)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

type bystanderAssistReq struct {
	Mode         string          `json:"mode"` // translate | answer
	Text         string          `json:"text"`
	SourceLang   string          `json:"source_lang"`
	TargetLang   string          `json:"target_lang"`
	ContextLines []string        `json:"context_lines"`
	ReplyStyle   string          `json:"reply_style"` // bullets | direct | detailed
	Force        bool            `json:"force"`
	Stream       bool            `json:"stream"`
	LLM          *ai.LLMOverride `json:"llm"`
}

func normLangBase(code string) string {
	low := strings.ToLower(strings.TrimSpace(code))
	if low == "" || low == "auto" {
		return ""
	}
	if idx := strings.IndexAny(low, "-_"); idx > 0 {
		low = low[:idx]
	}
	return low
}

// detectDominantLangGo inspects Unicode script ratios to identify the primary language of a short utterance.
func detectDominantLangGo(text string) string {
	var han, kana, hangul, cyr, latin int
	for _, r := range text {
		switch {
		case unicode.In(r, unicode.Hiragana, unicode.Katakana):
			kana++
		case unicode.In(r, unicode.Hangul):
			hangul++
		case unicode.In(r, unicode.Han):
			han++
		case unicode.In(r, unicode.Cyrillic):
			cyr++
		case (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z'):
			latin++
		}
	}
	total := han + kana + hangul + cyr + latin
	if total == 0 {
		return ""
	}
	if kana > 0 && float64(kana+han)/float64(total) >= 0.45 {
		return "ja"
	}
	if hangul > 0 && float64(hangul)/float64(total) >= 0.4 {
		return "ko"
	}
	if cyr > 0 && float64(cyr)/float64(total) >= 0.45 {
		return "ru"
	}
	if han > 0 && float64(han)/float64(total) >= 0.32 {
		return "zh"
	}
	if latin > 0 && float64(latin)/float64(total) >= 0.65 {
		return "en"
	}
	return ""
}

func isSameLanguageGo(text, sourceLang, targetLang string) bool {
	tgt := normLangBase(targetLang)
	if tgt == "" {
		tgt = "zh"
	}
	dom := detectDominantLangGo(text)
	if dom != "" {
		// Distinguish European Latin languages when sourceLang is explicitly supplied
		if dom == "en" {
			src := normLangBase(sourceLang)
			if src != "" && src != "en" && (tgt == "fr" || tgt == "de" || tgt == "es") {
				return src == tgt
			}
		}
		return dom == tgt
	}
	src := normLangBase(sourceLang)
	return src != "" && src == tgt
}

func targetLangDisplayName(code string) string {
	switch normLangBase(code) {
	case "zh", "":
		return "简体中文"
	case "en":
		return "English"
	case "ja":
		return "日本語"
	case "ko":
		return "한국어"
	case "fr":
		return "Français"
	case "de":
		return "Deutsch"
	case "es":
		return "Español"
	case "ru":
		return "Русский"
	default:
		return strings.TrimSpace(code)
	}
}

func buildBystanderPrompts(req bystanderAssistReq) (sysPrompt, userPrompt string, maxTokens int, temp float64) {
	targetName := targetLangDisplayName(req.TargetLang)
	ctxLines := req.ContextLines
	if len(ctxLines) > 8 {
		ctxLines = ctxLines[len(ctxLines)-8:]
	}
	ctxText := strings.TrimSpace(strings.Join(ctxLines, "\n"))

	if strings.ToLower(strings.TrimSpace(req.Mode)) == "answer" {
		styleHint := "用 2~4 条简明要点（每条以 `- ` 开头，不超过 28 字）直接作答，便于旁听时一眼扫读。"
		switch strings.ToLower(strings.TrimSpace(req.ReplyStyle)) {
		case "direct":
			styleHint = "用 1~3 句自然口语化第一人称回答，可直接复述，简洁专业。"
		case "detailed":
			styleHint = "先给出一句话核心结论，再用简短要点补充理由或示例。"
		}
		if req.Stream {
			skipRule := "若这句话不是需要回答的提问或讨论议题（如普通陈述、寒暄、碎语），请只输出 [SKIP] 不要输出任何其他内容。"
			if req.Force {
				skipRule = "用户已手动要求作答，直接输出高质量答案，禁止输出 [SKIP]。"
			}
			sysPrompt = "你是「旁听者」实时会议/课堂/面试 AI 辅助助手。回答语言：" + targetName + "。" + styleHint + skipRule + "直接输出正文，不要 JSON 包裹。"
		} else {
			forceHint := "请判断这句话是否构成需要回答的提问、请求或讨论议题；若是陈述句/寒暄/无意义碎语，返回 {\"is_question\":false,\"answer\":\"\",\"key_points\":[]}。"
			if req.Force {
				forceHint = "用户已手动请求作答，is_question 必须为 true，并尽量给出高质量解答。"
			}
			sysPrompt = "你是「旁听者」实时会议/课堂/面试 AI 辅助助手。请严格只输出合法 JSON 对象，格式为：{\"is_question\":true/false,\"answer\":\"简洁回答\",\"key_points\":[\"要点1\",\"要点2\"]}。" +
				"回答语言使用：" + targetName + "。" + styleHint + forceHint + "不要输出 markdown 代码块包裹，不要输出多余解释。"
		}
		var ub strings.Builder
		if ctxText != "" {
			ub.WriteString("【最近对话】\n")
			ub.WriteString(ctxText)
			ub.WriteString("\n\n")
		}
		ub.WriteString("【当前语句】\n")
		ub.WriteString(strings.TrimSpace(req.Text))
		return sysPrompt, ub.String(), 380, 0.25
	}

	// Ultra-fast mid-speech simultaneous interpretation
	sysPrompt = "你是顶级同声传译员。将【当前待译内容】（可能尚未说完）实时翻译为自然流畅的" + targetName + "。" +
		"规则：1. 只输出译文本身，绝不添加引号、解释或前缀；2. 半句也要尽量即时顺译，保持语气连贯；3. 专有名词保留必要英文缩写。"
	var ub strings.Builder
	if ctxText != "" {
		ub.WriteString("【前文参考（勿重复翻译）】\n")
		ub.WriteString(ctxText)
		ub.WriteString("\n\n")
	}
	ub.WriteString("【当前待译内容】\n")
	ub.WriteString(strings.TrimSpace(req.Text))
	return sysPrompt, ub.String(), 180, 0.1
}

func parseBystanderAnswerJSON(raw string, forced bool) (isQ bool, answer string, points []string) {
	cleaned := strings.TrimSpace(raw)
	cleaned = strings.TrimPrefix(cleaned, "```json")
	cleaned = strings.TrimPrefix(cleaned, "```JSON")
	cleaned = strings.TrimPrefix(cleaned, "```")
	cleaned = strings.TrimSuffix(cleaned, "```")
	cleaned = strings.TrimSpace(cleaned)

	var obj struct {
		IsQuestion *bool    `json:"is_question"`
		Answer     string   `json:"answer"`
		KeyPoints  []string `json:"key_points"`
	}
	if err := json.Unmarshal([]byte(cleaned), &obj); err == nil {
		isQ = forced || (obj.IsQuestion != nil && *obj.IsQuestion)
		answer = strings.TrimSpace(obj.Answer)
		for _, kp := range obj.KeyPoints {
			if t := strings.TrimSpace(kp); t != "" {
				points = append(points, t)
			}
		}
		if answer == "" && len(points) > 0 {
			answer = strings.Join(points, "；")
		}
		return isQ, answer, points
	}
	if start := strings.Index(cleaned, "{"); start >= 0 {
		if end := strings.LastIndex(cleaned, "}"); end > start {
			if err := json.Unmarshal([]byte(cleaned[start:end+1]), &obj); err == nil {
				isQ = forced || (obj.IsQuestion != nil && *obj.IsQuestion)
				answer = strings.TrimSpace(obj.Answer)
				for _, kp := range obj.KeyPoints {
					if t := strings.TrimSpace(kp); t != "" {
						points = append(points, t)
					}
				}
				return isQ, answer, points
			}
		}
	}
	return forced || cleaned != "", cleaned, nil
}

func (s *Server) handleBystanderAssist(w http.ResponseWriter, r *http.Request) {
	var body bystanderAssistReq
	if err := json.NewDecoder(io.LimitReader(r.Body, 256<<10)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "请求格式错误："+err.Error())
		return
	}
	text := strings.TrimSpace(body.Text)
	if text == "" {
		writeErr(w, http.StatusBadRequest, "文本不能为空")
		return
	}
	mode := strings.ToLower(strings.TrimSpace(body.Mode))
	if mode != "answer" {
		mode = "translate"
	}

	// Fast 0ms same-language guard: never waste tokens or echo identical text back!
	if mode == "translate" && isSameLanguageGo(text, body.SourceLang, body.TargetLang) {
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":                true,
			"mode":              "translate",
			"translation":       "",
			"skipped_same_lang": true,
		})
		return
	}

	uid := auth.UserIDFromContext(r.Context())
	var eff auth.ResolvedLLM
	if uid != "" && !strings.HasPrefix(uid, "client_") && s.authSvc != nil {
		eff = s.resolveLLMWithOverride(uid, body.LLM)
	} else {
		snap := s.cfg.Snapshot()
		eff = auth.ResolvedLLM{
			BaseURL: snap.LLMBaseURL,
			APIKey:  snap.LLMAPIKey,
			Model:   snap.LLMModel,
		}
	}
	llm := hydrateLLMOverride(body.LLM, eff)
	if llm == nil || strings.TrimSpace(llm.BaseURL) == "" || strings.TrimSpace(llm.APIKey) == "" {
		writeErr(w, http.StatusPreconditionFailed, "请先在设置 → 模型库中配置可用大模型接口")
		return
	}
	model := strings.TrimSpace(llm.Model)
	if model == "" {
		model = "gpt-4o-mini"
	}

	sysPrompt, userPrompt, maxTokens, temp := buildBystanderPrompts(body)
	endpoint := strings.TrimRight(strings.TrimSpace(llm.BaseURL), "/")
	if !strings.HasSuffix(endpoint, "/chat/completions") {
		if !strings.HasSuffix(endpoint, "/v1") && !strings.Contains(endpoint, "/openai/v1") {
			endpoint += "/v1"
		}
		endpoint += "/chat/completions"
	}

	// Synchronous real-time SSE streaming answer mode
	if mode == "answer" && body.Stream {
		reqPayload := map[string]any{
			"model": model,
			"messages": []map[string]string{
				{"role": "system", "content": sysPrompt},
				{"role": "user", "content": userPrompt},
			},
			"temperature": temp,
			"max_tokens":  maxTokens,
			"stream":      true,
		}
		rawReq, _ := json.Marshal(reqPayload)
		ctx, cancel := context.WithTimeout(r.Context(), 35*time.Second)
		defer cancel()
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(rawReq))
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err.Error())
			return
		}
		httpReq.Header.Set("Content-Type", "application/json")
		httpReq.Header.Set("Authorization", "Bearer "+strings.TrimSpace(llm.APIKey))
		cli := &http.Client{Timeout: 38 * time.Second}
		resp, err := cli.Do(httpReq)
		if err != nil {
			writeErr(w, http.StatusBadGateway, "AI 流式请求失败："+err.Error())
			return
		}
		defer resp.Body.Close()
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			rawErr, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
			writeErr(w, resp.StatusCode, fmt.Sprintf("AI 接口错误 (%d)：%s", resp.StatusCode, strings.TrimSpace(string(rawErr))))
			return
		}

		flusher, ok := w.(http.Flusher)
		w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("X-Accel-Buffering", "no")
		sendSSE := func(evt string, data any) {
			b, _ := json.Marshal(data)
			_, _ = fmt.Fprintf(w, "event: %s\ndata: %s\n\n", evt, string(b))
			if ok {
				flusher.Flush()
			}
		}

		var fullBuf strings.Builder
		var headBuf strings.Builder
		decided := body.Force
		skipped := false

		scanner := bufio.NewScanner(resp.Body)
		scanner.Buffer(make([]byte, 0, 16*1024), 256*1024)
		for scanner.Scan() {
			ln := strings.TrimSpace(scanner.Text())
			if !strings.HasPrefix(ln, "data:") {
				continue
			}
			payload := strings.TrimSpace(strings.TrimPrefix(ln, "data:"))
			if payload == "" || payload == "[DONE]" {
				break
			}
			var chunk struct {
				Choices []struct {
					Delta struct {
						Content string `json:"content"`
					} `json:"delta"`
				} `json:"choices"`
			}
			if json.Unmarshal([]byte(payload), &chunk) != nil || len(chunk.Choices) == 0 {
				continue
			}
			delta := chunk.Choices[0].Delta.Content
			if delta == "" {
				continue
			}
			if !decided {
				headBuf.WriteString(delta)
				cur := strings.TrimSpace(headBuf.String())
				if strings.HasPrefix("[SKIP]", cur) && len(cur) < 6 {
					continue
				}
				if strings.HasPrefix(strings.ToUpper(cur), "[SKIP]") {
					skipped = true
					break
				}
				decided = true
				flushTxt := headBuf.String()
				fullBuf.WriteString(flushTxt)
				sendSSE("delta", map[string]any{"text": flushTxt})
				continue
			}
			fullBuf.WriteString(delta)
			sendSSE("delta", map[string]any{"text": delta})
		}
		if skipped {
			sendSSE("done", map[string]any{"is_question": false, "answer": "", "model": model})
			return
		}
		if !decided && strings.TrimSpace(headBuf.String()) != "" {
			rem := strings.TrimSpace(headBuf.String())
			if !strings.HasPrefix(strings.ToUpper(rem), "[SKIP]") {
				fullBuf.WriteString(rem)
				sendSSE("delta", map[string]any{"text": rem})
			}
		}
		finalAns := strings.TrimSpace(fullBuf.String())
		sendSSE("done", map[string]any{"is_question": finalAns != "", "answer": finalAns, "model": model})
		return
	}

	reqPayload := map[string]any{
		"model": model,
		"messages": []map[string]string{
			{"role": "system", "content": sysPrompt},
			{"role": "user", "content": userPrompt},
		},
		"temperature": temp,
		"max_tokens":  maxTokens,
		"stream":      false,
	}
	rawReq, _ := json.Marshal(reqPayload)
	ctx, cancel := context.WithTimeout(r.Context(), 22*time.Second)
	defer cancel()
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(rawReq))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+strings.TrimSpace(llm.APIKey))

	cli := &http.Client{Timeout: 24 * time.Second}
	resp, err := cli.Do(httpReq)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "AI 接口请求失败："+err.Error())
		return
	}
	defer resp.Body.Close()
	rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		msg := strings.TrimSpace(string(rawResp))
		if len(msg) > 220 {
			msg = msg[:220]
		}
		writeErr(w, resp.StatusCode, fmt.Sprintf("AI 接口错误 (%d)：%s", resp.StatusCode, msg))
		return
	}
	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(rawResp, &parsed); err != nil || len(parsed.Choices) == 0 {
		writeErr(w, http.StatusBadGateway, "AI 响应解析失败")
		return
	}
	content := strings.TrimSpace(parsed.Choices[0].Message.Content)
	if mode == "answer" {
		isQ, answer, points := parseBystanderAnswerJSON(content, body.Force)
		if points == nil {
			points = []string{}
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":          true,
			"mode":        "answer",
			"is_question": isQ,
			"answer":      answer,
			"key_points":  points,
			"model":       model,
		})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          true,
		"mode":        "translate",
		"translation": strings.Trim(content, "\"“”"),
		"model":       model,
	})
}
