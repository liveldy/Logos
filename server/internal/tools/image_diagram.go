package tools

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/locks"
)

type ImageToDiagramTool struct {
	cfg     *config.Config
	worker  *PyWorker
	diag    *DiagramTool
	reg     *Registry
	lockMgr *locks.Manager
	client  *http.Client
}

func NewImageToDiagramTool(cfg *config.Config, worker *PyWorker, diag *DiagramTool) *ImageToDiagramTool {
	return &ImageToDiagramTool{
		cfg:    cfg,
		worker: worker,
		diag:   diag,
		client: &http.Client{Timeout: 90 * time.Second},
	}
}

func (t *ImageToDiagramTool) SetRegistry(r *Registry) {
	t.reg = r
}

func (t *ImageToDiagramTool) SetLockManager(lm *locks.Manager) {
	t.lockMgr = lm
}

func (t *ImageToDiagramTool) ID() string   { return "image_to_diagram" }
func (t *ImageToDiagramTool) Name() string { return "Image to Scientific Diagram Code" }
func (t *ImageToDiagramTool) ZhName() string {
	return "图像转科学绘图编码 (多模态 AI 识图直出)"
}
func (t *ImageToDiagramTool) Category() string { return "diagram" }
func (t *ImageToDiagramTool) Description() string {
	return "导入科研/工程图片（信号流图、控制方框图、RLC/运放电路图、力学/机电混合图、化学实验装置、欧氏几何、2D/3D函数图、统计图表、时序图、流程图等），优先直接发送原图给多模态视觉 AI 按 Logos 绘图引擎语法精准生成源码（若当前模型不支持图像模态则自动回退本地 OpenCV + RapidOCR 重建）。"
}

func (t *ImageToDiagramTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"file_path": map[string]any{
				"type":        "string",
				"description": "已上传图片文件路径（支持 png/jpg/jpeg/webp/bmp）",
			},
			"file_base64": map[string]any{
				"type":        "string",
				"description": "可选：Base64 编码图片内容（若未提供 file_path）",
			},
			"filename": map[string]any{
				"type":        "string",
				"description": "配合 file_base64 使用的文件名",
			},
			"target_engine": map[string]any{
				"type": "string",
				"enum": []string{
					"auto", "sfg", "block", "mechanics", "circuit", "chemistry",
					"geometry", "mathplot", "plot3d", "vectorfield", "mermaid", "d2", "wavedrom", "vega-lite",
				},
				"default":     "auto",
				"description": "目标绘图引擎（auto=自动识别图像类型；或指定 d2/mermaid/mathplot/plot3d/geometry/vega-lite/mechanics/vectorfield/wavedrom/chemistry/block/sfg，其中 mechanics 已合并电学与力学）",
			},
			"hints": map[string]any{
				"type":        "string",
				"description": "可选：补充提示（如反馈方向、节点名称或指定表达形式）",
			},
			"theme": map[string]any{
				"type":        "string",
				"enum":        []string{"light", "dark"},
				"default":     "light",
				"description": "预览配色主题",
			},
			"use_llm": map[string]any{
				"type":        "boolean",
				"description": "可选：是否优先使用多模态视觉 AI 直接看图按引擎语法生成源码（默认 true）",
			},
			"vision_model": map[string]any{
				"type":        "string",
				"description": "可选：临时指定支持视觉识图的模型名（留空则使用当前配置模型）",
			},
		},
	}
}

type imageToDiagramParams struct {
	FilePath     string `json:"file_path"`
	ImagePath    string `json:"image_path"`
	FileBase64   string `json:"file_base64"`
	ImageBase64  string `json:"image_base64"`
	Filename     string `json:"filename"`
	TargetEngine string `json:"target_engine"`
	Hints        string `json:"hints"`
	Theme        string `json:"theme"`
	UseLLM       *bool  `json:"use_llm"`
	VisionModel  string `json:"vision_model"`
	LLM *struct {
		ProfileID     string `json:"profile_id,omitempty"`
		Provider      string `json:"provider,omitempty"`
		BaseURL       string `json:"base_url"`
		APIKey        string `json:"api_key"`
		Model         string `json:"model"`
		ThinkingLevel string `json:"thinking_level,omitempty"`
	} `json:"llm"`
}

func (t *ImageToDiagramTool) Execute(ctx context.Context, caller string, raw json.RawMessage) (*Result, error) {
	var p imageToDiagramParams
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("invalid parameters: %w", err)
	}
	if p.FilePath == "" && p.ImagePath != "" {
		p.FilePath = p.ImagePath
	}
	if p.FileBase64 == "" && p.ImageBase64 != "" {
		p.FileBase64 = p.ImageBase64
	}
	targetEngine := strings.ToLower(strings.TrimSpace(p.TargetEngine))
	if targetEngine == "" {
		targetEngine = "auto"
	}
	theme := strings.ToLower(strings.TrimSpace(p.Theme))
	if theme != "dark" {
		theme = "light"
	}

	ownerID := auth.UserIDFromContext(ctx)
	_, uploadsDir, artifactsDir := t.cfg.UserDirs(ownerID)

	targetPath := strings.TrimSpace(p.FilePath)
	if targetPath == "" && p.FileBase64 != "" {
		name := filepath.Base(strings.TrimSpace(p.Filename))
		if name == "" || name == "." {
			name = "diagram_import.png"
		}
		rawB64 := p.FileBase64
		if idx := strings.Index(rawB64, ","); idx >= 0 {
			rawB64 = rawB64[idx+1:]
		}
		decoded, err := base64.StdEncoding.DecodeString(rawB64)
		if err != nil {
			return nil, fmt.Errorf("invalid base64 image: %w", err)
		}
		targetPath = filepath.Join(uploadsDir, "diag_"+name)
		if err := os.WriteFile(targetPath, decoded, 0o644); err != nil {
			return nil, err
		}
	}

	if targetPath != "" {
		if resolved := ResolveTenantFilePath(t.cfg, nil, ownerID, "", targetPath); resolved != "" {
			targetPath = resolved
		} else if !filepath.IsAbs(targetPath) {
			cand := filepath.Join(uploadsDir, filepath.Base(targetPath))
			if _, err := os.Stat(cand); err == nil {
				targetPath = cand
			}
		}
	}
	if targetPath == "" {
		return nil, fmt.Errorf("请先导入图片或提供 file_path / file_base64")
	}
	if t.lockMgr != nil {
		if err := t.lockMgr.CheckUserFSPathUnlocked(uploadsDir, artifactsDir, ownerID, targetPath); err != nil {
			return nil, err
		}
	}

	if t.reg != nil && !t.reg.IsEngineEnabled("image_to_diagram") {
		return nil, fmt.Errorf("图像转科学绘图编码引擎已被管理员在 Holos 停用")
	}

	wantLLM := p.UseLLM == nil || *p.UseLLM
	if p.UseLLM == nil && t.reg != nil {
		wantLLM = t.reg.EngineConfigBool("image_to_diagram", "prefer_vision_llm", true)
	}
	allowOpenCVFallback := true
	if t.reg != nil {
		allowOpenCVFallback = t.reg.EngineConfigBool("image_to_diagram", "allow_opencv_fallback", true)
	}
	visionFallbackReason := ""
	if wantLLM {
		baseURL, apiKey, model, thinkingLevel := t.resolveLLM(ctx, p.LLM)
		if vm := strings.TrimSpace(p.VisionModel); vm != "" {
			model = vm
		}
		if baseURL != "" && model != "" && (ModelSupportsVision(model) || strings.TrimSpace(p.VisionModel) != "") && (apiKey != "" || strings.Contains(strings.ToLower(baseURL), "127.0.0.1") || strings.Contains(strings.ToLower(baseURL), "localhost")) {
			vEngine, vCode, vTitle, vRes, vErr := t.recognizeDirectWithVisionLLM(ctx, caller, baseURL, apiKey, model, thinkingLevel, targetPath, targetEngine, p.Hints, theme)
			if vErr == nil && vCode != "" {
				return t.buildVisionResult(vEngine, vCode, vTitle, vRes), nil
			}
			if vErr != nil {
				visionFallbackReason = vErr.Error()
			}
		} else if p.UseLLM != nil && *p.UseLLM {
			visionFallbackReason = "未配置可用视觉大模型 API Key 或模型名称"
		}
	}

	if !allowOpenCVFallback {
		if visionFallbackReason != "" {
			return nil, fmt.Errorf("多模态识图失败且已关闭本地 OpenCV 回退: %s", visionFallbackReason)
		}
		return nil, fmt.Errorf("多模态识图未启用且管理员已在 Holos 关闭本地 OpenCV 重建回退")
	}

	out, err := t.worker.PostJSON(ctx, "/image_to_diagram", map[string]any{
		"file_path":     targetPath,
		"target_engine": targetEngine,
		"hints":         strings.TrimSpace(p.Hints),
	})
	if err != nil {
		return nil, err
	}

	engine, _ := out["engine"].(string)
	code, _ := out["code"].(string)
	title, _ := out["title"].(string)
	ocrText, _ := out["ocr_text"].(string)

	llmRefined := false
	if wantLLM && caller != "assistant" {
		baseURL, apiKey, model, thinkingLevel := t.resolveLLM(ctx, p.LLM)
		if baseURL != "" && (apiKey != "" || strings.Contains(strings.ToLower(baseURL), "127.0.0.1") || strings.Contains(strings.ToLower(baseURL), "localhost")) {
			if refEngine, refCode, rErr := t.refineWithLLM(ctx, baseURL, apiKey, model, thinkingLevel, targetEngine, p.Hints, out); rErr == nil && refCode != "" {
				// Validate LLM-refined DSL before accepting it
				if t.diag != nil {
					if vRes, vErr := t.validateDiagram(ctx, caller, refEngine, refCode, title, theme); vErr == nil && vRes != nil {
						engine = refEngine
						code = refCode
						llmRefined = true
						return t.buildResult(engine, code, ocrText, out, vRes, llmRefined, visionFallbackReason), nil
					}
				} else {
					engine = refEngine
					code = refCode
					llmRefined = true
				}
			}
		}
	}

	var diagRes *Result
	if t.diag != nil && engine != "" && code != "" {
		if r, vErr := t.validateDiagram(ctx, caller, engine, code, title, theme); vErr == nil {
			diagRes = r
		}
	}

	return t.buildResult(engine, code, ocrText, out, diagRes, llmRefined, visionFallbackReason), nil
}

func (t *ImageToDiagramTool) validateDiagram(ctx context.Context, caller, engine, code, title, theme string) (*Result, error) {
	rawArgs, _ := json.Marshal(map[string]any{
		"engine": engine,
		"code":   code,
		"title":  title,
		"theme":  theme,
	})
	return t.diag.Execute(ctx, caller, rawArgs)
}

func (t *ImageToDiagramTool) buildVisionResult(
	engine, code, title string,
	diagRes *Result,
) *Result {
	var svg, artifactURL, artifactPath string
	var clientRendered bool
	var artifacts []Artifact
	if diagRes != nil {
		artifacts = diagRes.Artifacts
		if v, ok := diagRes.Data["svg"].(string); ok {
			svg = v
		}
		if v, ok := diagRes.Data["artifact_url"].(string); ok {
			artifactURL = v
		}
		if v, ok := diagRes.Data["artifact_path"].(string); ok {
			artifactPath = v
		}
		if v, ok := diagRes.Data["client_rendered"].(bool); ok {
			clientRendered = v
		}
	}
	snippet := fmt.Sprintf("```%s\n%s\n```", engine, code)
	return &Result{
		OK:              true,
		Summary:         fmt.Sprintf("已通过多模态 AI 直接识图生成 %s 绘图源码", strings.ToUpper(engine)),
		MarkdownSnippet: snippet,
		Artifacts:       artifacts,
		Data: map[string]any{
			"engine":           engine,
			"code":             code,
			"title":            title,
			"svg":              svg,
			"artifact_url":     artifactURL,
			"artifact_path":    artifactPath,
			"client_rendered":  clientRendered,
			"llm_refined":      true,
			"vision_direct":    true,
			"recognition_mode": "multimodal_vision_llm",
		},
	}
}

func (t *ImageToDiagramTool) buildResult(
	engine, code, ocrText string,
	workerOut map[string]any,
	diagRes *Result,
	llmRefined bool,
	visionFallbackReason string,
) *Result {
	var svg, artifactURL, artifactPath string
	var clientRendered bool
	var artifacts []Artifact
	if diagRes != nil {
		artifacts = diagRes.Artifacts
		if v, ok := diagRes.Data["svg"].(string); ok {
			svg = v
		}
		if v, ok := diagRes.Data["artifact_url"].(string); ok {
			artifactURL = v
		}
		if v, ok := diagRes.Data["artifact_path"].(string); ok {
			artifactPath = v
		}
		if v, ok := diagRes.Data["client_rendered"].(bool); ok {
			clientRendered = v
		}
	}
	snippet := fmt.Sprintf("```%s\n%s\n```", engine, code)
	method := "OpenCV + RapidOCR 几何拓扑重建"
	if llmRefined {
		method = "OpenCV + RapidOCR + AI 拓扑精修"
	}
	summary := fmt.Sprintf("已通过「%s」生成 %s 绘图源码", method, strings.ToUpper(engine))
	if visionFallbackReason != "" {
		summary += fmt.Sprintf("（视觉直识回退：%s）", visionFallbackReason)
	}
	data := map[string]any{
		"engine":                 engine,
		"code":                   code,
		"svg":                    svg,
		"artifact_url":           artifactURL,
		"artifact_path":          artifactPath,
		"client_rendered":        clientRendered,
		"ocr_text":               ocrText,
		"ocr_boxes":              workerOut["ocr_boxes"],
		"shape_summary":          workerOut["shape_summary"],
		"confidence":             workerOut["confidence"],
		"llm_refined":            llmRefined,
		"vision_direct":          false,
		"recognition_mode":       "opencv_rapidocr_fallback",
		"vision_fallback_reason": visionFallbackReason,
	}
	return &Result{
		OK:              true,
		Summary:         summary,
		MarkdownSnippet: snippet,
		Artifacts:       artifacts,
		Data:            data,
	}
}

func (t *ImageToDiagramTool) resolveLLM(ctx context.Context, override *struct {
	ProfileID     string `json:"profile_id,omitempty"`
	Provider      string `json:"provider,omitempty"`
	BaseURL       string `json:"base_url"`
	APIKey        string `json:"api_key"`
	Model         string `json:"model"`
	ThinkingLevel string `json:"thinking_level,omitempty"`
}) (string, string, string, string) {
	snap := t.cfg.Snapshot()
	baseURL := strings.TrimRight(strings.TrimSpace(snap.LLMBaseURL), "/")
	apiKey := strings.TrimSpace(snap.LLMAPIKey)
	model := strings.TrimSpace(snap.LLMModel)
	thinkingLevel := NormalizeThinkingLevel(snap.ThinkingLevel)
	if ctxLLM, ok := auth.ResolvedLLMFromContext(ctx); ok {
		if ctxLLM.BaseURL != "" {
			baseURL = ctxLLM.BaseURL
		}
		if ctxLLM.APIKey != "" {
			apiKey = ctxLLM.APIKey
		}
		if ctxLLM.Model != "" {
			model = ctxLLM.Model
		}
		if ctxLLM.ThinkingLevel != "" {
			thinkingLevel = NormalizeThinkingLevel(ctxLLM.ThinkingLevel)
		}
	}
	if override != nil {
		if u := strings.TrimRight(strings.TrimSpace(override.BaseURL), "/"); u != "" {
			baseURL = u
		}
		if k := strings.TrimSpace(override.APIKey); k != "" && !strings.Contains(k, "****") {
			apiKey = k
		}
		if m := strings.TrimSpace(override.Model); m != "" {
			model = m
		}
		if tl := NormalizeThinkingLevel(override.ThinkingLevel); tl != "" {
			thinkingLevel = tl
		}
	}
	return baseURL, apiKey, model, thinkingLevel
}

func (t *ImageToDiagramTool) refineWithLLM(
	ctx context.Context,
	baseURL, apiKey, model, thinkingLevel, targetEngine, hints string,
	workerOut map[string]any,
) (string, string, error) {
	if model == "" {
		return "", "", fmt.Errorf("missing model")
	}
	shapeBytes, _ := json.Marshal(workerOut["shape_summary"])
	boxBytes, _ := json.Marshal(workerOut["ocr_boxes"])
	draftEngine, _ := workerOut["engine"].(string)
	draftCode, _ := workerOut["code"].(string)

	prompt := fmt.Sprintf(`你是一位科研工程绘图 DSL 专家。请根据图片视觉检测出的图元坐标与 OCR 文字框，优化并输出最准确的 Logos 绘图引擎代码。

目标引擎要求：%s（若为 auto，可保留或修正为更合适的引擎：sfg / block / circuit / mechanics / geometry / mathplot / mermaid / d2）。
用户补充提示：%s

【可用引擎语法简表】
1. sfg:
title: 标题
nodes: R(s), x1, x2, Y(s)
R(s) -> x1: G_1
x2 -> x1: -H_1 | bottom
2. block:
title: 标题
r: io R(s) @(0,0)
sum1: sum @(1,0)
g1: box G_1 @(2,0)
r -> sum1 | +
sum1 -> g1
3. circuit / mechanics（支持任意开路二端/多端网络与自由接线，不要求闭合回路）:
title: 标题
terminal (60,70) : a | rbox (64,70) -> (296,70) : R | resistor (x1,y1) -> (x2,y2) : R | inductor / capacitor / diode / switch | ac_source / voltage / current / dep_source / meter | opamp / earth / node | network (cx,cy) w h : N | wire / polyline (x1,y1)->(x2,y2) [| dashed] | iarrow (x1,y1)->(x2,y2) : i_R | vbar (x1,y1)->(x2,y2) : u_R | polarity (x1,y1)->(x2,y2) : u | ceiling / ground / spring / damper / mass (x,y) w h : m
4. geometry:
grid 360 260
point A (50,200) : A
triangle A B C
circle (150,150) 42 : O
5. mathplot: JSON {"title":"...","xDomain":[-6,6],"yDomain":[-4,4],"data":[{"fn":"sin(x)"}]}
6. mermaid: flowchart LR 或 flowchart TD，含括号节点务必加双引号如 A["输入 x(t)"]

【图像 OCR 坐标框】
%s

【OpenCV 几何拓扑摘要】
%s

【初步草稿 (%s)】
%s

只输出严格 JSON（不要加 markdown 代码围栏或额外说明）：{"engine":"...","code":"..."}`,
		targetEngine, hints, string(boxBytes), string(shapeBytes), draftEngine, draftCode)

	statusCode, raw, err := DoLLMChatJSON(ctx, t.client, baseURL, apiKey, thinkingLevel, 512*1024, map[string]any{
		"model":       model,
		"temperature": 0.1,
		"messages": []map[string]string{
			{"role": "system", "content": "只返回合法 JSON 对象 {\"engine\":\"...\",\"code\":\"...\"}。"},
			{"role": "user", "content": prompt},
		},
	})
	if err != nil {
		if statusCode > 0 {
			return "", "", fmt.Errorf("HTTP %d", statusCode)
		}
		return "", "", err
	}
	var oai struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(raw, &oai); err != nil || len(oai.Choices) == 0 {
		return "", "", fmt.Errorf("empty llm output")
	}
	var parsed struct {
		Engine string `json:"engine"`
		Code   string `json:"code"`
	}
	if err := json.Unmarshal([]byte(ExtractJSONObject(oai.Choices[0].Message.Content)), &parsed); err != nil {
		return "", "", err
	}
	eng := strings.ToLower(strings.TrimSpace(parsed.Engine))
	if eng == "" {
		eng = draftEngine
	}
	cd := strings.TrimSpace(parsed.Code)
	if cd == "" {
		return "", "", fmt.Errorf("empty code")
	}
	return eng, cd, nil
}

// ModelSupportsVision reports whether a model ID natively accepts multimodal image inputs.
func ModelSupportsVision(model string) bool {
	low := strings.ToLower(strings.TrimSpace(model))
	if low == "" {
		return false
	}
	// Normalize vision tokens and skip known text-only families
	visionTokens := []string{
		"-vl", "_vl", "vl-", "-vision", "_vision", "vision", "multimodal",
		"pixtral", "llava", "minicpm-v", "internvl",
		"qwen-vl", "qwen2-vl", "qwen2.5-vl", "qwen3-vl", "qvq",
		"glm-4v", "glm-4.1v", "glm-4.5v", "glm-4.6v", "glm-4.5",
		"kimi-k2.5", "kimi-latest", "deepseek-vl",
		"grok-2-vision", "grok-3", "grok-4",
		"gpt-4o", "chatgpt-4o", "gpt-4.1", "gpt-4.5", "gpt-5", "gpt-4-turbo",
		"o3", "o4",
		"claude-3", "claude-4", "claude-sonnet-4", "claude-opus-4", "claude-haiku-4",
		"gemini-", "llama-4", "gemma-3", "step-1o", "step-1v",
	}
	for _, tok := range visionTokens {
		if strings.Contains(low, tok) {
			return true
		}
	}
	if strings.Contains(low, "o1") && !strings.Contains(low, "o1-mini") && !strings.Contains(low, "o1-preview") {
		return true
	}
	if strings.Contains(low, "doubao") && (strings.Contains(low, "vision") || strings.Contains(low, "seed-1.6")) {
		return true
	}
	return false
}

// IsKnownTextOnlyModel reports whether a model ID is unmistakably text-only (no vision input).
func IsKnownTextOnlyModel(model string) bool {
	low := strings.ToLower(strings.TrimSpace(model))
	if low == "" || ModelSupportsVision(low) {
		return false
	}
	textOnly := []string{
		"deepseek-chat", "deepseek-reasoner", "deepseek-coder", "deepseek-v3", "deepseek-r1",
		"qwen-turbo", "qwen-plus", "qwen-max", "qwen-long",
		"glm-4-flash", "glm-4-air", "glm-4-plus",
		"llama-3.1", "llama-3.3", "mistral-small", "mistral-large",
	}
	for _, tok := range textOnly {
		if strings.Contains(low, tok) {
			return true
		}
	}
	return false
}

// ExtractJSONObject extracts the outermost JSON object from raw LLM text (ignoring markdown fences or preamble).
func ExtractJSONObject(raw string) string {
	txt := strings.TrimSpace(raw)
	if idx := strings.Index(txt, "```"); idx >= 0 {
		sub := txt[idx:]
		if nl := strings.Index(sub, "\n"); nl >= 0 {
			inner := sub[nl+1:]
			if end := strings.Index(inner, "```"); end >= 0 {
				cand := strings.TrimSpace(inner[:end])
				if strings.HasPrefix(cand, "{") && strings.HasSuffix(cand, "}") {
					return cand
				}
			}
		}
	}
	txt = strings.TrimPrefix(txt, "```json")
	txt = strings.TrimPrefix(txt, "```")
	txt = strings.TrimSuffix(txt, "```")
	txt = strings.TrimSpace(txt)
	if i := strings.Index(txt, "{"); i >= 0 {
		if j := strings.LastIndex(txt, "}"); j > i {
			return strings.TrimSpace(txt[i : j+1])
		}
	}
	return txt
}

// BuildVisionDiagramSpecPrompt returns Logos's canonical scientific diagram Vision prompt.
func BuildVisionDiagramSpecPrompt(targetEngine, hints string) string {
	return buildVisionDiagramSpecPrompt(targetEngine, hints)
}

// EncodeImageAsDataURI reads an image file (<= 10MB) and returns an RFC 2397 data URI.
func EncodeImageAsDataURI(filePath string) (string, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return "", err
	}
	if len(data) == 0 {
		return "", fmt.Errorf("图片文件为空")
	}
	if len(data) > 10*1024*1024 {
		return "", fmt.Errorf("图片超过 10MB 限制")
	}
	mime := ""
	switch strings.ToLower(filepath.Ext(filePath)) {
	case ".png":
		mime = "image/png"
	case ".jpg", ".jpeg":
		mime = "image/jpeg"
	case ".webp":
		mime = "image/webp"
	case ".gif":
		mime = "image/gif"
	case ".bmp":
		mime = "image/bmp"
	}
	if detected := http.DetectContentType(data); strings.HasPrefix(detected, "image/") {
		mime = detected
	}
	if mime == "" {
		mime = "image/png"
	}
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(data), nil
}

func buildVisionDiagramSpecPrompt(targetEngine, hints string) string {
	return fmt.Sprintf(`请直接仔细观察我发送的科学/工程图片像素细节（包含全部文字标注、上下标、数学公式、器件符号、箭号方向、端钮、连接点、坐标比例），然后直接按照 Logos 绘图引擎语法输出**最准确、完整、可直接渲染的源码**。

目标引擎要求：%s（若为 auto，请从下列引擎中选择最贴切的一个：mechanics / sfg / block / chemistry / geometry / mathplot / plot3d / vectorfield / wavedrom / vega-lite / mermaid / d2；注意电路与力学统一使用 mechanics）。
用户补充提示：%s

【Logos 各绘图引擎完整语法规范】
1. mechanics（电学 + 力学 + 机电混合图；支持开路/多端网络与自由接线；坐标建议落在 40..580 × 40..320 正交网格，整数且尽量为 10 或 20 的倍数；标签支持 Markdown 与 LaTeX 如 $R_1$, $i_R$, $\omega_0$）：
   - 可选头部：title: 标题  与  caption: 说明
   - 导线与连接点：
     wire (x1,y1) -> (x2,y2) [| dashed,thick]
     polyline (x1,y1), (x2,y2), (x3,y3) [| dashed,arrow]
     node (x,y) [: 名称]   （实心黑点连接节点；凡有 T 型/十字导线交汇务必放置 node）
     terminal (x,y) [: a | left/right/top/bottom/tl/tr/bl/br]  （空心圆端钮）
     earth (x,y)  （接地）
     label (x,y) : 文字或$LaTeX$
   - 电路二端器件（两端均可延伸导线；可用 body=<长> 与 pos=<0..1> 控制器件本体位置/长度，ldist=<像素> 控制文字距器件偏移）：
     rbox (x1,y1) -> (x2,y2) : R_1      （国标矩形电阻，或 resistor 加 | box）
     resistor (x1,y1) -> (x2,y2) : R_1  （锯齿电阻）
     inductor (x1,y1) -> (x2,y2) : L_1
     capacitor (x1,y1) -> (x2,y2) : C_1
     diode (x1,y1) -> (x2,y2) : D_1
     switch (x1,y1) -> (x2,y2) : S [| closed]
   - 电源/仪表/网络/电流电压标尺：
     voltage (cx,cy) : U_s   | ac_source (cx,cy) : V_s   | current (cx,cy) : I_s [| down,left,right]
     dep_source (cx,cy) : \mu U_1 [| current]   | opamp (cx,cy) : A (56x60国标矩形，−(cx-28,cy-13)、+(cx-28,cy+15)、输出(cx+28,cy))   | meter (cx,cy) : V
     network (cx,cy) w h : N [| round,dashed]
     iarrow (x1,y1) -> (x2,y2) : i_R   （支路电流箭头）
     vbar (x1,y1) -> (x2,y2) : u_R     （两竖线电压标尺箭头）
     polarity (x1,y1) -> (x2,y2) : u   （+ / - 极性标注）
   - 力学元件：
     ceiling (x1,y1) -> (x2,y2)   | ground (x1,y1) -> (x2,y2)
     spring (x1,y1) -> (x2,y2) : k | damper (x1,y1) -> (x2,y2) : c
     mass (cx,cy) w h : m [| round] | arrow (x1,y1) -> (x2,y2) : F [| dashed,both] | disp (x1,y1) -> (x2,y2) : x(t) | circle (cx,cy) r : J

2. sfg（信号流图）：
   title: ...
   nodes: R(s), x1, x2, Y(s)
   R(s) -> x1: G_1
   x2 -> x1: -H_1 | bottom

3. block（控制方框图）：
   title: ...
   r: io R(s) @(0,0)
   sum1: sum @(1,0)
   g1: box G_1 @(2,0)
   d1: dot @(3,0)
   r -> sum1 | +
   sum1 -> g1

4. chemistry（化学实验装置）：
   beaker/flask/round_flask/grad_cyl/test_tube/burette/funnel/gas_jar/water_bath/petri/crucible/burner/tripod/stand/thermometer/balance (x,y) [w h] : 标签 | liquid=50,color=blue,tilt=15
   clamp/gas_arrow/condenser (x1,y1) -> (x2,y2) : 标签
   tube (x1,y1), (x2,y2), ...
   valve/bubble/drop/chem_eq (x,y) : $2H_2O \xrightarrow{\text{通电}} 2H_2\uparrow + O_2\uparrow$

5. geometry（欧氏几何）：
   grid 380 260
   point A (60,220) : A
   triangle A B C
   circle (160,160) 45 : O
   segment A -> B : c [| dashed]

6. mathplot（2D函数，严格 JSON）：{"title":"...","xDomain":[-6,6],"yDomain":[-4,4],"data":[{"fn":"sin(x)","color":"#d49b27"}]}
7. plot3d（3D曲面，严格 JSON）：{"kind":"3d","title":"...","expr":"sin(sqrt(x**2+y**2))","xlim":[-5,5],"ylim":[-5,5]}
8. vectorfield（向量场，严格 JSON）：{"kind":"vector_field","title":"...","u":"-y","v":"x","xlim":[-4,4],"ylim":[-4,4]}
9. wavedrom（数字时序，严格 JSON WaveJSON）：{"signal":[{"name":"clk","wave":"p....."}],"head":{"text":"..."}}
10. vega-lite（统计图表，严格 Vega-Lite v5 JSON）：{"title":"...","data":{"values":[...]},"mark":"bar","encoding":{...}}
11. mermaid（流程图/时序/状态机；含括号节点加双引号 A["输入 x(t)"]，支持 $LaTeX$）
12. d2（架构图，A -> B: label）
13. geology（地质学绘图：仅支持用户自行导入地图图片 map_image (x,y) w h : <地图路径/DataURI> | opacity=0.9；以及 strata_rect (x,y) w h : 岩层 | litho=sandstone|shale|limestone|granite|basalt; map_poly (x1,y1),(x2,y2),(x3,y3) : 地质区; geoline <normal_fault|reverse_fault|thrust|strike_slip|anticline|syncline|unconformity|contact|contour> (x1,y1),(x2,y2); map_marker <strike_dip|well|oil_well|volcano|earthquake|beachball|mine> (x,y); compass; scalebar; legend）
14. draw（自由自定义画图：canvas 640 400; pen/polyline/polygon (x1,y1),(x2,y2); line/arrow (x1,y1)->(x2,y2); rect/triangle/diamond (x,y) w h; ellipse (cx,cy) rx ry; circle/star (cx,cy) r; text (x,y) : 文字 | stroke=#...,fill=#...,sw=2）

只输出严格单个 JSON 对象，不要 markdown 围栏或多余解释：
{"engine":"...","title":"...","code":"..."}`, targetEngine, hints)
}

func (t *ImageToDiagramTool) callVisionJSON(
	ctx context.Context,
	baseURL, apiKey, model, thinkingLevel, sysPrompt, userText, dataURI string,
) (string, string, string, error) {
	statusCode, raw, err := DoLLMChatJSON(ctx, t.client, baseURL, apiKey, thinkingLevel, 1024*1024, map[string]any{
		"model":       model,
		"temperature": 0.1,
		"messages": []map[string]any{
			{"role": "system", "content": sysPrompt},
			{
				"role": "user",
				"content": []map[string]any{
					{"type": "text", "text": userText},
					{"type": "image_url", "image_url": map[string]string{"url": dataURI, "detail": "high"}},
				},
			},
		},
	})
	if err != nil {
		if statusCode > 0 {
			msg := strings.TrimSpace(string(raw))
			if len(msg) > 140 {
				msg = msg[:140]
			}
			return "", "", "", fmt.Errorf("视觉模型请求失败 HTTP %d: %s", statusCode, msg)
		}
		return "", "", "", err
	}
	var oai struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(raw, &oai); err != nil || len(oai.Choices) == 0 {
		return "", "", "", fmt.Errorf("视觉模型返回空内容")
	}
	var parsed struct {
		Engine string `json:"engine"`
		Title  string `json:"title"`
		Code   string `json:"code"`
	}
	if err := json.Unmarshal([]byte(ExtractJSONObject(oai.Choices[0].Message.Content)), &parsed); err != nil {
		return "", "", "", fmt.Errorf("视觉模型输出 JSON 解析失败: %w", err)
	}
	eng := strings.ToLower(strings.TrimSpace(parsed.Engine))
	if eng == "circuit" {
		eng = "mechanics"
	}
	cd := strings.TrimSpace(parsed.Code)
	if eng == "" || cd == "" {
		return "", "", "", fmt.Errorf("视觉模型未返回有效 engine 或 code")
	}
	return eng, cd, strings.TrimSpace(parsed.Title), nil
}

func (t *ImageToDiagramTool) recognizeDirectWithVisionLLM(
	ctx context.Context,
	caller, baseURL, apiKey, model, thinkingLevel, filePath, targetEngine, hints, theme string,
) (string, string, string, *Result, error) {
	dataURI, err := EncodeImageAsDataURI(filePath)
	if err != nil {
		return "", "", "", nil, err
	}
	sysPrompt := "你是精通科研与工程图像识别的专家。你必须直接阅读图像内容，并严格按 Logos 绘图引擎语法返回单个合法 JSON：{\"engine\":\"...\",\"title\":\"...\",\"code\":\"...\"}。"
	prompt := buildVisionDiagramSpecPrompt(targetEngine, hints)

	eng, cd, ttl, err := t.callVisionJSON(ctx, baseURL, apiKey, model, thinkingLevel, sysPrompt, prompt, dataURI)
	if err != nil {
		return "", "", "", nil, err
	}
	if targetEngine != "" && targetEngine != "auto" {
		normTarget := targetEngine
		if normTarget == "circuit" {
			normTarget = "mechanics"
		}
		if eng != normTarget {
			eng = normTarget
		}
	}
	if t.diag == nil {
		return eng, cd, ttl, nil, nil
	}
	vRes, vErr := t.validateDiagram(ctx, caller, eng, cd, ttl, theme)
	if vErr == nil && vRes != nil {
		return eng, cd, ttl, vRes, nil
	}

	// Single self-repair pass with exact syntax validation error
	repairText := fmt.Sprintf("刚才输出的 %s 代码未能通过语法校验，错误信息：%s\n\n原草稿：\n%s\n\n请对照原图与语法规范修正并重新输出严格 JSON {\"engine\":\"%s\",\"title\":\"...\",\"code\":\"...\"}。",
		eng, vErr.Error(), cd, eng)
	eng2, cd2, ttl2, err2 := t.callVisionJSON(ctx, baseURL, apiKey, model, thinkingLevel, sysPrompt, repairText, dataURI)
	if err2 != nil {
		return "", "", "", nil, vErr
	}
	if ttl2 == "" {
		ttl2 = ttl
	}
	vRes2, vErr2 := t.validateDiagram(ctx, caller, eng2, cd2, ttl2, theme)
	if vErr2 != nil {
		return "", "", "", nil, vErr2
	}
	return eng2, cd2, ttl2, vRes2, nil
}
