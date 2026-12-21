package api

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
)

const OfficialProfileID = "official"

// OfficialQuotaMultiplier maps Logos membership tiers to official AI daily token multipliers.
//   - 明辨 (dianoia): 1x
//   - 哲思 (noesis):  2x
//   - 笃行 (ergon):   5x
func OfficialQuotaMultiplier(tierID string) int {
	switch strings.ToLower(strings.TrimSpace(tierID)) {
	case auth.TierDianoia:
		return 1
	case auth.TierNoesis:
		return 2
	case auth.TierErgon:
		return 5
	default:
		return 0
	}
}

type OfficialAIStatus struct {
	Enabled          bool     `json:"enabled"`
	Configured       bool     `json:"configured"`
	Provider         string   `json:"provider"`
	Models           []string `json:"models"`
	DefaultModel     string   `json:"default_model"`
	ThinkingLevel    string   `json:"thinking_level"`
	TierID           string   `json:"tier_id"`
	TierName         string   `json:"tier_name"`
	Multiplier       int      `json:"multiplier"`
	BaseDailyTokens  int64    `json:"base_daily_tokens"`
	DailyLimitTokens int64    `json:"daily_limit_tokens"`
	UsedTokens       int64    `json:"used_tokens"`
	RemainingTokens  int64    `json:"remaining_tokens"`
	RequestsToday    int      `json:"requests_today"`
	DayDate          string   `json:"day_date"`
	Message          string   `json:"message,omitempty"`
}

func (s *Server) buildOfficialAIStatus(uid string) OfficialAIStatus {
	mgr := s.ensureRuntimeCfg()
	day := auth.CurrentDayDate()
	st := OfficialAIStatus{
		Provider:        "openai",
		Models:          []string{},
		ThinkingLevel:   "auto",
		BaseDailyTokens: 10000,
		DayDate:         day,
	}
	if mgr == nil {
		st.Message = "运行时配置未就绪"
		return st
	}
	cfg := mgr.OfficialAI()
	apiKey := ""
	if s.authSvc != nil {
		apiKey = s.authSvc.DecryptSecret(cfg.APIKeyEnc)
	}
	st.Enabled = cfg.Enabled
	st.Configured = cfg.Enabled && strings.TrimSpace(cfg.BaseURL) != "" && strings.TrimSpace(apiKey) != "" && strings.TrimSpace(cfg.DefaultModel) != ""
	st.Provider = cfg.Provider
	st.Models = cfg.Models
	st.DefaultModel = cfg.DefaultModel
	st.ThinkingLevel = cfg.ThinkingLevel
	st.BaseDailyTokens = cfg.BaseDailyTokens
	if uid == "" || strings.HasPrefix(uid, "client_") || s.authSvc == nil {
		st.TierID = "guest"
		st.TierName = "未登录"
		st.Message = "请先登录 Holos 云端账号并达到「明辨」及以上会员等级以使用官方 AI 接口"
		return st
	}
	if ms, err := s.authSvc.GetMembershipStatus(uid); err == nil && ms != nil {
		st.TierID = ms.CurrentTier.ID
		st.TierName = ms.CurrentTier.NameZh
		st.Multiplier = OfficialQuotaMultiplier(ms.CurrentTier.ID)
		st.DailyLimitTokens = int64(st.Multiplier) * cfg.BaseDailyTokens
	}
	if store := s.authSvc.Store(); store != nil && store.DB != nil {
		_ = store.DB.QueryRow(
			`SELECT COALESCE(tokens_used, 0), COALESCE(requests_count, 0) FROM official_ai_daily_usage WHERE user_id = ? AND day_date = ?`,
			uid, day,
		).Scan(&st.UsedTokens, &st.RequestsToday)
	}
	if st.DailyLimitTokens > st.UsedTokens {
		st.RemainingTokens = st.DailyLimitTokens - st.UsedTokens
	}
	if !st.Enabled || !st.Configured {
		st.Message = "官方 AI 接口暂未启用或未在 Holos 管理后台完成配置"
	} else if st.Multiplier == 0 {
		st.Message = "当前会员等级暂不含官方 AI 额度，升级至「明辨(1×) / 哲思(2×) / 笃行(5×)」后即可使用"
	} else if st.RemainingTokens <= 0 {
		st.Message = fmt.Sprintf("今日官方 AI 额度已用完（%d / %d tokens），明日 00:00（北京时间）自动重置", st.UsedTokens, st.DailyLimitTokens)
	}
	return st
}

func (s *Server) handleGetOfficialAIStatus(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	st := s.buildOfficialAIStatus(uid)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "official": st})
}

func (s *Server) resolveOfficialLLMForUser(uid string, requestedModel, requestedThinking string) (auth.ResolvedLLM, bool, error) {
	st := s.buildOfficialAIStatus(uid)
	if !st.Configured {
		return auth.ResolvedLLM{}, true, fmt.Errorf("官方 AI 接口尚未启用或未配置，请联系管理员在 Holos 后台配置")
	}
	if uid == "" || strings.HasPrefix(uid, "client_") {
		return auth.ResolvedLLM{}, true, fmt.Errorf("请先登录 Holos 云端账号后再使用官方 AI 接口")
	}
	if st.Multiplier <= 0 {
		return auth.ResolvedLLM{}, true, fmt.Errorf("当前等级「%s」暂不含官方 AI 额度，需达到「明辨（1×）」、「哲思（2×）」或「笃行（5×）」后方可使用", st.TierName)
	}
	if st.RemainingTokens <= 0 {
		return auth.ResolvedLLM{}, true, fmt.Errorf("今日官方 AI 额度已用尽（%d / %d tokens），明日自动重置", st.UsedTokens, st.DailyLimitTokens)
	}
	cfg := s.ensureRuntimeCfg().OfficialAI()
	apiKey := s.authSvc.DecryptSecret(cfg.APIKeyEnc)
	mdl := strings.TrimSpace(requestedModel)
	if mdl == "" {
		mdl = cfg.DefaultModel
	} else if len(cfg.Models) > 0 {
		allowed := false
		for _, m := range cfg.Models {
			if m == mdl {
				allowed = true
				break
			}
		}
		if !allowed {
			mdl = cfg.DefaultModel
		}
	}
	think := strings.TrimSpace(requestedThinking)
	if think == "" {
		think = cfg.ThinkingLevel
	}
	return auth.ResolvedLLM{
		ProfileID:     OfficialProfileID,
		Provider:      cfg.Provider,
		BaseURL:       cfg.BaseURL,
		APIKey:        apiKey,
		Model:         mdl,
		ThinkingLevel: think,
		DefaultPolicy: "ask_always",
		Temperature:   0.3,
	}, true, nil
}

func (s *Server) recordOfficialAIUsage(uid string, totalTokens int64) {
	if s == nil || s.authSvc == nil || s.authSvc.Store() == nil || s.authSvc.Store().DB == nil {
		return
	}
	uid = strings.TrimSpace(uid)
	if uid == "" || strings.HasPrefix(uid, "client_") {
		return
	}
	if totalTokens < 0 {
		totalTokens = 0
	}
	day := auth.CurrentDayDate()
	now := time.Now().UTC().Format(time.RFC3339)
	_, _ = s.authSvc.Store().DB.Exec(`
		INSERT INTO official_ai_daily_usage (user_id, day_date, tokens_used, requests_count, updated_at)
		VALUES (?, ?, ?, 1, ?)
		ON CONFLICT(user_id, day_date) DO UPDATE SET
			tokens_used = tokens_used + excluded.tokens_used,
			requests_count = requests_count + 1,
			updated_at = excluded.updated_at
	`, uid, day, totalTokens, now)
}

func (s *Server) isOfficialRequest(ov *ai.LLMOverride) bool {
	return ov != nil && strings.EqualFold(strings.TrimSpace(ov.ProfileID), OfficialProfileID)
}

type handwritingRecognizeResult struct {
	OK       bool   `json:"ok"`
	Text     string `json:"text"`
	Markdown string `json:"markdown"`
	Kind     string `json:"kind"` // text | formula | code | diagram | mixed
	Engine   string `json:"engine"`
	Note     string `json:"note,omitempty"`
}

func stripCodeFenceWrapper(s string) string {
	t := strings.TrimSpace(s)
	if strings.HasPrefix(t, "```") {
		if idx := strings.Index(t, "\n"); idx >= 0 {
			t = t[idx+1:]
		}
		t = strings.TrimSuffix(strings.TrimSpace(t), "```")
	}
	return strings.TrimSpace(t)
}

func (s *Server) tryVisionHandwritingRecognize(ctx context.Context, r *http.Request, imageDataURL, mode, profileID, model, provider, baseURL, apiKey, contextHint string) (*handwritingRecognizeResult, bool, error) {
	uid := auth.UserIDFromContext(r.Context())
	if s.authSvc == nil {
		return nil, false, nil
	}
	usedOfficial := false
	var llm auth.ResolvedLLM

	if strings.EqualFold(strings.TrimSpace(profileID), OfficialProfileID) {
		off, _, err := s.resolveOfficialLLMForUser(uid, model, "off")
		if err != nil {
			return nil, true, err
		}
		llm = off
		usedOfficial = true
	} else {
		// 1) Respect explicit caller profile/key, else try user's configured diagram_vision -> default profile
		llm = s.resolveLLMWithFields(uid, profileID, provider, baseURL, apiKey, model, "off")
		// 2) If user has no usable key/model configured, fall back to Holos Official AI if enabled & quota > 0
		if strings.TrimSpace(llm.APIKey) == "" || strings.TrimSpace(llm.BaseURL) == "" || strings.TrimSpace(llm.Model) == "" {
			if off, isOff, err := s.resolveOfficialLLMForUser(uid, "", "off"); isOff && err == nil {
				llm = off
				usedOfficial = true
			}
		}
	}

	if strings.TrimSpace(llm.BaseURL) == "" || strings.TrimSpace(llm.Model) == "" || (strings.TrimSpace(llm.APIKey) == "" && !strings.EqualFold(llm.Provider, "ollama")) {
		return nil, false, nil
	}

	modeInstruction := "智能识别图片中的全部手写或手绘内容，精准区分中文/英文文字、数学公式、代码、表格与简图/流程图/几何图/电路图。"
	switch mode {
	case "text":
		modeInstruction = "优先将图片识别为自然语言文字（中文/英文/数字），保留段落与列表换行，不要误判成 LaTeX 公式；只有非常明确的数学式子才用 $...$。"
	case "formula":
		modeInstruction = "优先识别为标准的 KaTeX/LaTeX 数学公式。text 字段只放纯净内部 LaTeX（不要外包 $$ 或 $，不要编造无意义符号），markdown 字段用 $$...$$ 或多行 align 规范排版。"
	case "code":
		modeInstruction = "识别为程序代码，保留缩进与换行。markdown 字段用带语言标识的 ```lang ... ``` 代码块包裹。"
	case "diagram":
		modeInstruction = "这是手绘简图/科学绘图。严禁输出文字描述或图文说明！必须严格按 Logos 科学绘图规范直接输出可渲染的代码块：流程图/架构图/时序图用 ```mermaid，框图/关系图用 ```d2，函数坐标图用 ```mathplot，欧氏几何图用 ```geometry，电路/物理图用 ```mechanics，其余任意手绘简图、草图或图形请按图中真实相对位置与形状直接输出忠实还原的 ```svg（内含完整 <svg viewBox=\"...\" xmlns=\"http://www.w3.org/2000/svg\">）。"
	case "document":
		modeInstruction = "这是一页完整的手写笔记文档。请忠实完整地识别全部内容并进行智能排版：合理使用 #/## 标题、无序/有序列表、表格、行内公式 $...$、块级公式 $$...$$、代码块 ```lang ... ``` 与手绘图表代码块 ```mermaid / ```d2 / ```svg，保持阅读顺序与段落结构。"
	}

	sysPrompt := "你是知明 Logos 的高精度手写识别与智能排版引擎。\n" +
		"严格输出一个 JSON 对象，不要包含多余解释文字，结构如下：\n" +
		"{\n" +
		"  \"kind\": \"text | formula | code | diagram | mixed\",\n" +
		"  \"text\": \"纯文本或不含外层$$/围栏的纯净LaTeX/代码（用于单行输入框或已在公式内时直接插入）\",\n" +
		"  \"markdown\": \"智能排版后的完整 Logos Markdown（多行、保留段落/列表/标题、独立公式用 $$...$$ 块、行内公式用 $...$、代码用 ```lang ... ```、简图用 ```mermaid / ```d2 / ```svg）\"\n" +
		"}\n" +
		"规则：\n" +
		"1. 绝对不要把普通中文或英文手写句子强行识别成 LaTeX 公式。\n" +
		"2. 数学公式必须为合法 KaTeX 语法（\\frac{a}{b}、\\int_{a}^{b}、\\sum、\\sqrt{}、\\alpha 等），块级公式独占一行并前后空行用 $$ 包裹。\n" +
		"3. 程序代码必须准确识别语言并保留缩进，用 ```python / ```cpp / ```java / ```go / ```js / ```sql 等代码块包裹且前后空行。\n" +
		"4. 只要图片中有方框、箭头、圆、折线、坐标系、电路或流程简图（或 mode=diagram），必须识别为 kind=\"diagram\"，markdown 字段只能输出合法的 ```mermaid / ```d2 / ```mathplot / ```geometry / ```mechanics / ```svg 可渲染绘图代码块，严禁只输出文字说明！\n" +
		"5. 任意数学表达式、方程式、分式、积分、求和、根式、上下标或希腊字母，在 mode=formula 或独立公式时必须识别为 kind=\"formula\"，markdown 字段使用 $$...$$（独立行）或 $...$（行内）包裹。\n" +
		"6. 多行/混合内容时 kind 为 \"mixed\"，合理使用换行、段落空行、列表（- / 1.）与标题排版。\n" +
		"7. 仅在图片完全空白时，text 与 markdown 才返回空字符串 \"\"。"

	userText := modeInstruction
	if strings.TrimSpace(contextHint) != "" {
		userText += "\n当前输入位置提示：" + strings.TrimSpace(contextHint)
	}

	reqBody := map[string]any{
		"model": llm.Model,
		"messages": []map[string]any{
			{"role": "system", "content": sysPrompt},
			{
				"role": "user",
				"content": []map[string]any{
					{"type": "text", "text": userText},
					{"type": "image_url", "image_url": map[string]string{"url": imageDataURL, "detail": "high"}},
				},
			},
		},
		"temperature": 0.1,
		"max_tokens":  2048,
	}
	rawReq, _ := json.Marshal(reqBody)
	endpoint := strings.TrimRight(llm.BaseURL, "/") + "/chat/completions"
	hreq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(rawReq))
	if err != nil {
		return nil, usedOfficial, err
	}
	hreq.Header.Set("Content-Type", "application/json")
	if strings.TrimSpace(llm.APIKey) != "" {
		hreq.Header.Set("Authorization", "Bearer "+llm.APIKey)
	}
	client := &http.Client{Timeout: 45 * time.Second}
	resp, err := client.Do(hreq)
	if err != nil {
		return nil, usedOfficial, err
	}
	defer resp.Body.Close()
	rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, usedOfficial, fmt.Errorf("视觉模型响应 %d", resp.StatusCode)
	}
	var parsed struct {
		Choices []struct {
			Message struct {
				Content any `json:"content"`
			} `json:"message"`
		} `json:"choices"`
		Usage struct {
			TotalTokens int64 `json:"total_tokens"`
		} `json:"usage"`
	}
	if err := json.Unmarshal(rawResp, &parsed); err != nil || len(parsed.Choices) == 0 {
		return nil, usedOfficial, fmt.Errorf("视觉模型返回解析失败")
	}
	if usedOfficial && parsed.Usage.TotalTokens > 0 {
		s.recordOfficialAIUsage(uid, parsed.Usage.TotalTokens)
	}

	contentStr := ""
	switch v := parsed.Choices[0].Message.Content.(type) {
	case string:
		contentStr = v
	case []any:
		var sb strings.Builder
		for _, part := range v {
			if m, ok := part.(map[string]any); ok {
				if t, _ := m["text"].(string); t != "" {
					sb.WriteString(t)
				}
			}
		}
		contentStr = sb.String()
	}
	contentStr = strings.TrimSpace(contentStr)
	if contentStr == "" {
		return &handwritingRecognizeResult{OK: true, Text: "", Markdown: "", Kind: "text", Engine: "vision_llm"}, usedOfficial, nil
	}

	cleaned := stripCodeFenceWrapper(contentStr)
	var structured struct {
		Kind     string `json:"kind"`
		Text     string `json:"text"`
		Markdown string `json:"markdown"`
	}
	if err := json.Unmarshal([]byte(cleaned), &structured); err == nil && (structured.Text != "" || structured.Markdown != "" || structured.Kind != "") {
		k := strings.ToLower(strings.TrimSpace(structured.Kind))
		switch k {
		case "text", "formula", "code", "diagram", "mixed":
		default:
			k = "mixed"
		}
		txt := strings.TrimSpace(structured.Text)
		md := strings.TrimSpace(structured.Markdown)
		if txt == "" {
			txt = md
		}
		if md == "" {
			md = txt
		}
		return &handwritingRecognizeResult{
			OK:       true,
			Text:     txt,
			Markdown: md,
			Kind:     k,
			Engine:   "vision_llm",
		}, usedOfficial, nil
	}

	// Fallback if model replied directly with markdown instead of strict JSON
	k := "mixed"
	if mode == "formula" {
		k = "formula"
	} else if mode == "code" {
		k = "code"
	} else if mode == "diagram" {
		k = "diagram"
	} else if mode == "text" {
		k = "text"
	}
	return &handwritingRecognizeResult{
		OK:       true,
		Text:     contentStr,
		Markdown: contentStr,
		Kind:     k,
		Engine:   "vision_llm",
	}, usedOfficial, nil
}

// handleHandwritingRecognize tries multimodal Vision LLM first for accurate Chinese/English/formula/code/diagram
// handwriting understanding & smart layout, then falls back cleanly to local ONNX RapidOCR / RapidLaTeXOCR.
func (s *Server) handleHandwritingRecognize(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ImageDataURL string `json:"image_data_url"`
		Mode         string `json:"mode"` // auto | text | formula | code | diagram | document
		ProfileID    string `json:"profile_id"`
		Model        string `json:"model"`
		Provider     string `json:"provider"`
		BaseURL      string `json:"base_url"`
		APIKey       string `json:"api_key"`
		ContextHint  string `json:"context_hint"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 12<<20)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的手写图像请求")
		return
	}
	if strings.TrimSpace(body.ImageDataURL) == "" {
		writeErr(w, http.StatusBadRequest, "手写画布为空")
		return
	}
	mode := strings.ToLower(strings.TrimSpace(body.Mode))
	if mode == "" {
		mode = "auto"
	}

	// 1) Try Vision LLM first (supports real cursive handwriting, mixed layouts, formulas, code & diagrams!)
	vCtx, cancel := context.WithTimeout(r.Context(), 48*time.Second)
	defer cancel()
	visionNote := ""
	hasDiagramFence := func(s string) bool {
		low := strings.ToLower(s)
		return strings.Contains(low, "```mermaid") ||
			strings.Contains(low, "```d2") ||
			strings.Contains(low, "```svg") ||
			strings.Contains(low, "```mathplot") ||
			strings.Contains(low, "```geometry") ||
			strings.Contains(low, "```mechanics") ||
			strings.Contains(low, "```circuit") ||
			strings.Contains(low, "```chemistry") ||
			strings.Contains(low, "```wavedrom") ||
			strings.Contains(low, "```vega-lite") ||
			strings.Contains(low, "<svg")
	}
	if vRes, _, vErr := s.tryVisionHandwritingRecognize(
		vCtx, r, body.ImageDataURL, mode,
		body.ProfileID, body.Model, body.Provider, body.BaseURL, body.APIKey, body.ContextHint,
	); vErr == nil && vRes != nil {
		hasContent := strings.TrimSpace(vRes.Text) != "" || strings.TrimSpace(vRes.Markdown) != ""
		// Never return raw prose text when user explicitly requested a scientific diagram!
		if mode == "diagram" && hasContent && !hasDiagramFence(vRes.Markdown) && !hasDiagramFence(vRes.Text) {
			visionNote = "视觉模型仅返回文字说明，已回退本地科学绘图逆向引擎"
		} else if hasContent {
			if mode == "diagram" || strings.Contains(strings.ToLower(vRes.Markdown), "<svg") {
				vRes.Kind = "diagram"
				if !strings.Contains(vRes.Markdown, "```") && strings.Contains(strings.ToLower(vRes.Markdown), "<svg") {
					vRes.Markdown = "```svg\n" + strings.TrimSpace(vRes.Markdown) + "\n```"
				}
			}
			writeJSON(w, http.StatusOK, vRes)
			return
		} else {
			visionNote = "视觉模型未返回有效文本，已回退本地识别与绘图逆向"
		}
	} else if vErr != nil {
		visionNote = vErr.Error()
	}

	// 2) Fallback to local Python ONNX worker (RapidOCR for text/auto, RapidLaTeXOCR only when explicitly formula)
	if s.pyWorker == nil {
		if visionNote != "" {
			writeErr(w, http.StatusBadGateway, "手写识别失败："+visionNote)
			return
		}
		writeErr(w, http.StatusServiceUnavailable, "识别引擎未启动")
		return
	}
	client := &http.Client{Timeout: 45 * time.Second}
	tryLocalDiagramFallback := func() (*handwritingRecognizeResult, bool) {
		diagPayload, _ := json.Marshal(map[string]any{
			"image_data_url": body.ImageDataURL,
			"target_engine":  "auto",
			"hints":          body.ContextHint,
		})
		diagURL := strings.TrimRight(s.pyWorker.BaseURL(), "/") + "/image_to_diagram"
		dReq, dErr := http.NewRequestWithContext(r.Context(), http.MethodPost, diagURL, bytes.NewReader(diagPayload))
		if dErr != nil {
			return nil, false
		}
		dReq.Header.Set("Content-Type", "application/json")
		dResp, doErr := client.Do(dReq)
		if doErr != nil {
			return nil, false
		}
		dRaw, _ := io.ReadAll(io.LimitReader(dResp.Body, 2<<20))
		_ = dResp.Body.Close()
		if dResp.StatusCode != http.StatusOK {
			return nil, false
		}
		var dOut struct {
			OK     bool   `json:"ok"`
			Engine string `json:"engine"`
			Code   string `json:"code"`
			Block  string `json:"markdown"`
		}
		if json.Unmarshal(dRaw, &dOut) != nil {
			return nil, false
		}
		eng := strings.TrimSpace(dOut.Engine)
		if eng == "" {
			eng = "mermaid"
		}
		code := strings.TrimSpace(dOut.Code)
		block := strings.TrimSpace(dOut.Block)
		if code == "" && block == "" {
			return nil, false
		}
		if block == "" {
			block = fmt.Sprintf("```%s\n%s\n```", eng, code)
		}
		if code == "" {
			code = stripCodeFenceWrapper(block)
		}
		return &handwritingRecognizeResult{
			OK:       true,
			Text:     code,
			Markdown: block,
			Kind:     "diagram",
			Engine:   "image_to_diagram",
			Note:     "已通过本地图像逆向引擎转为 Logos 科学绘图代码（" + eng + "）",
		}, true
	}

	// Explicit diagram mode tries local diagram vectorizer first before empty OCR
	if mode == "diagram" {
		if dRes, ok := tryLocalDiagramFallback(); ok {
			writeJSON(w, http.StatusOK, dRes)
			return
		}
	}

	payload, _ := json.Marshal(map[string]any{
		"image_data_url": body.ImageDataURL,
		"mode":           mode,
	})
	workerURL := strings.TrimRight(s.pyWorker.BaseURL(), "/") + "/handwriting_ocr"
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, workerURL, bytes.NewReader(payload))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "手写识别服务暂不可用："+err.Error())
		return
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if resp.StatusCode != http.StatusOK {
		if dRes, ok := tryLocalDiagramFallback(); ok && (mode == "diagram" || mode == "auto") {
			writeJSON(w, http.StatusOK, dRes)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(resp.StatusCode)
		_, _ = w.Write(raw)
		return
	}
	var wOut struct {
		OK   bool   `json:"ok"`
		Text string `json:"text"`
		Kind string `json:"kind"`
	}
	if err := json.Unmarshal(raw, &wOut); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(resp.StatusCode)
		_, _ = w.Write(raw)
		return
	}
	txt := strings.TrimSpace(wOut.Text)
	kind := strings.TrimSpace(wOut.Kind)
	if kind == "" {
		kind = "text"
	}
	md := txt
	if kind == "formula" && txt != "" && !strings.Contains(txt, "$$") && !strings.HasPrefix(txt, "$") {
		md = "$$\n" + txt + "\n$$"
	}

	// If diagram mode OR auto mode returned empty/short garbled text, fall back to local /image_to_diagram converter
	// so hand-drawn sketches convert into real Logos scientific diagram code blocks (d2/mermaid/circuit/etc.)!
	if mode == "diagram" || (mode == "auto" && txt == "") {
		if dRes, ok := tryLocalDiagramFallback(); ok {
			writeJSON(w, http.StatusOK, dRes)
			return
		}
	}

	note := "当前使用本地 OCR 引擎；配置支持视觉能力的 AI 模型后可获得更强手写体、多行排版与简图识别效果"
	if visionNote != "" {
		note = "视觉模型未响应（" + visionNote + "），已自动回退到本地 OCR"
	}
	writeJSON(w, http.StatusOK, handwritingRecognizeResult{
		OK:       wOut.OK,
		Text:     txt,
		Markdown: md,
		Kind:     kind,
		Engine:   "local_ocr",
		Note:     note,
	})
}
