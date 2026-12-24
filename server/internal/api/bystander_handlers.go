package api

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"strings"
	"time"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
)

type bystanderLiveChunkReq struct {
	AudioBase64 string `json:"audio_base64"`
	Filename    string `json:"filename"`
	MimeType    string `json:"mime_type"`
	Engine      string `json:"engine"`
	Language    string `json:"language"`
	ModelSize   string `json:"model_size"`
	ProfileID   string `json:"profile_id"`
	BaseURL     string `json:"base_url"`
	APIKey      string `json:"api_key"`
	Model       string `json:"model"`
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

	callLocal := func() (map[string]any, int, string) {
		if s.pyWorker == nil || strings.TrimSpace(s.pyWorker.BaseURL()) == "" {
			return nil, http.StatusServiceUnavailable, "本地 Python 工作进程未启动"
		}
		payload := map[string]any{
			"audio_base64": body.AudioBase64,
			"filename":     filename,
			"language":     body.Language,
			"model_size":   body.ModelSize,
			"engine":       reqEngine,
		}
		b, _ := json.Marshal(payload)
		ctx, cancel := context.WithTimeout(r.Context(), 22*time.Second)
		defer cancel()
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(s.pyWorker.BaseURL(), "/")+"/stt/live_chunk", bytes.NewReader(b))
		if err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		req.Header.Set("Content-Type", "application/json")
		cli := &http.Client{Timeout: 24 * time.Second}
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
			return nil, http.StatusBadRequest, "未配置云端 Whisper 接口地址或 API Key"
		}
		if model == "" {
			if strings.Contains(strings.ToLower(baseURL), "groq") {
				model = "whisper-large-v3-turbo"
			} else {
				model = "whisper-1"
			}
		}
		rawB64 := body.AudioBase64
		if idx := strings.Index(rawB64, ","); idx >= 0 {
			rawB64 = rawB64[idx+1:]
		}
		audioBytes, err := base64.StdEncoding.DecodeString(rawB64)
		if err != nil || len(audioBytes) == 0 {
			return nil, http.StatusBadRequest, "音频分片解码失败"
		}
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
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, &buf)
		if err != nil {
			return nil, http.StatusInternalServerError, err.Error()
		}
		req.Header.Set("Content-Type", mw.FormDataContentType())
		req.Header.Set("Authorization", "Bearer "+apiKey)
		cli := &http.Client{Timeout: 22 * time.Second}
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
			Text string `json:"text"`
		}
		if err := json.Unmarshal(rawResp, &parsed); err != nil {
			return nil, http.StatusBadGateway, "云端响应解析失败"
		}
		return map[string]any{
			"ok":     true,
			"engine": "cloud (" + model + ")",
			"text":   strings.TrimSpace(parsed.Text),
		}, http.StatusOK, ""
	}

	var (
		out  map[string]any
		code int
		msg  string
	)
	switch reqEngine {
	case "cloud":
		out, code, msg = callCloud()
	case "local":
		out, code, msg = callLocal()
	default:
		out, code, msg = callLocal()
		if out == nil && r.Context().Err() == nil && (strings.TrimSpace(body.APIKey) != "" || body.ProfileID == OfficialProfileID) {
			out, code, msg = callCloud()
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
	Mode              string          `json:"mode"` // translate | answer
	Text              string          `json:"text"`
	SourceLang        string          `json:"source_lang"`
	TargetLang        string          `json:"target_lang"`
	ContextLines      []string        `json:"context_lines"`
	ReplyStyle        string          `json:"reply_style"` // bullets | direct | detailed
	Force             bool            `json:"force"`
	LLM               *ai.LLMOverride `json:"llm"`
}

func targetLangDisplayName(code string) string {
	switch strings.ToLower(strings.TrimSpace(code)) {
	case "zh", "zh-cn", "zh-hans", "":
		return "简体中文"
	case "en", "en-us", "en-gb":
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
		styleHint := "用 2~4 条简明要点直接作答，每条不超过 28 字，便于旁听时一眼扫读。"
		switch strings.ToLower(strings.TrimSpace(req.ReplyStyle)) {
		case "direct":
			styleHint = "用 1~3 句自然口语化第一人称回答，可直接复述，简洁专业。"
		case "detailed":
			styleHint = "先给出一句话核心结论，再用简短要点补充理由或示例。"
		}
		forceHint := "请判断这句话是否构成需要回答的提问、请求或讨论议题；若是陈述句/寒暄/无意义碎语，返回 {\"is_question\":false,\"answer\":\"\",\"key_points\":[]}。"
		if req.Force {
			forceHint = "用户已手动请求作答，is_question 必须为 true，并尽量给出高质量解答。"
		}
		sysPrompt = "你是「旁听者」实时会议/课堂/面试 AI 辅助助手。请严格只输出合法 JSON 对象，格式为：{\"is_question\":true/false,\"answer\":\"简洁中文或目标语言回答\",\"key_points\":[\"要点1\",\"要点2\"]}。" +
			"回答语言使用：" + targetName + "。" + styleHint + forceHint + "不要输出 markdown 代码块包裹，不要输出多余解释。"
		var ub strings.Builder
		if ctxText != "" {
			ub.WriteString("【最近上下文】\n")
			ub.WriteString(ctxText)
			ub.WriteString("\n\n")
		}
		ub.WriteString("【当前语句】\n")
		ub.WriteString(strings.TrimSpace(req.Text))
		return sysPrompt, ub.String(), 420, 0.25
	}

	// Default: ultra-fast mid-speech simultaneous interpretation
	sysPrompt = "你是顶级同声传译员。将用户提供的【当前正在说的话】（可能尚未说完、是半句）实时翻译为自然流畅的" + targetName + "。" +
		"规则：1. 只输出译文本身，绝不添加引号、解释、前缀或注脚；2. 若原文已经是" + targetName + "且无需翻译，直接原样精炼输出；3. 半句也要尽量即时顺译，保持语气连贯；4. 专有名词可保留必要英文缩写。"
	var ub strings.Builder
	if ctxText != "" {
		ub.WriteString("【前文参考（勿重复翻译）】\n")
		ub.WriteString(ctxText)
		ub.WriteString("\n\n")
	}
	ub.WriteString("【当前待译内容】\n")
	ub.WriteString(strings.TrimSpace(req.Text))
	return sysPrompt, ub.String(), 220, 0.1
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
	// Graceful plain-text fallback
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
	endpoint := strings.TrimRight(strings.TrimSpace(llm.BaseURL), "/")
	if !strings.HasSuffix(endpoint, "/chat/completions") {
		if !strings.HasSuffix(endpoint, "/v1") && !strings.Contains(endpoint, "/openai/v1") {
			endpoint += "/v1"
		}
		endpoint += "/chat/completions"
	}

	ctx, cancel := context.WithTimeout(r.Context(), 28*time.Second)
	defer cancel()
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(rawReq))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+strings.TrimSpace(llm.APIKey))

	cli := &http.Client{Timeout: 30 * time.Second}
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
