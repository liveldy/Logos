package tools

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"logos-server/internal/auth"
	"logos-server/internal/config"
)

type ImageToDiagramTool struct {
	cfg    *config.Config
	worker *PyWorker
	diag   *DiagramTool
	client *http.Client
}

func NewImageToDiagramTool(cfg *config.Config, worker *PyWorker, diag *DiagramTool) *ImageToDiagramTool {
	return &ImageToDiagramTool{
		cfg:    cfg,
		worker: worker,
		diag:   diag,
		client: &http.Client{Timeout: 45 * time.Second},
	}
}

func (t *ImageToDiagramTool) ID() string   { return "image_to_diagram" }
func (t *ImageToDiagramTool) Name() string { return "Image to Scientific Diagram Code" }
func (t *ImageToDiagramTool) ZhName() string {
	return "图像转科学绘图编码 (识别图片生成绘图源码)"
}
func (t *ImageToDiagramTool) Category() string { return "diagram" }
func (t *ImageToDiagramTool) Description() string {
	return "导入科研/工程图片（信号流图、控制方框图、RLC/运放电路图、力学/机电混合图、欧氏几何、2D函数图像、流程图等），通过 OpenCV 几何拓扑识别 + RapidOCR 文字定位提取结构化图元并转换为可编辑、即时渲染的科学绘图源码（同时支持 AI 助手与用户调用）。"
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
					"geometry", "mathplot", "mermaid", "d2", "wavedrom", "vega-lite",
				},
				"default":     "auto",
				"description": "目标绘图引擎（auto=自动识别图像类型；或指定 d2/mermaid/mathplot/geometry/mechanics/chemistry/wavedrom/block/sfg，其中 mechanics 已合并电学与力学）",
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
				"description": "可选：当已配置文本大模型时是否结合几何+OCR结构自动精修绘图编码",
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
	LLM          *struct {
		BaseURL string `json:"base_url"`
		APIKey  string `json:"api_key"`
		Model   string `json:"model"`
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
	_, uploadsDir, _ := t.cfg.UserDirs(ownerID)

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

	if targetPath != "" && !filepath.IsAbs(targetPath) {
		cand := filepath.Join(uploadsDir, filepath.Base(targetPath))
		if _, err := os.Stat(cand); err == nil {
			targetPath = cand
		}
	}
	if targetPath == "" {
		return nil, fmt.Errorf("请先导入图片或提供 file_path / file_base64")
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
	// Avoid redundant nested LLM sub-calls when caller == "assistant" unless explicitly requested.
	wantLLM := (p.UseLLM != nil && *p.UseLLM) || (p.UseLLM == nil && caller != "assistant")
	if wantLLM {
		baseURL, apiKey, model := t.resolveLLM(ctx, p.LLM)
		if baseURL != "" && (apiKey != "" || strings.Contains(strings.ToLower(baseURL), "127.0.0.1") || strings.Contains(strings.ToLower(baseURL), "localhost")) {
			if refEngine, refCode, rErr := t.refineWithLLM(ctx, baseURL, apiKey, model, targetEngine, p.Hints, out); rErr == nil && refCode != "" {
				// Validate LLM-refined DSL before accepting it
				if t.diag != nil {
					if vRes, vErr := t.validateDiagram(ctx, caller, refEngine, refCode, title, theme); vErr == nil && vRes != nil {
						engine = refEngine
						code = refCode
						llmRefined = true
						return t.buildResult(engine, code, ocrText, out, vRes, llmRefined), nil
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

	return t.buildResult(engine, code, ocrText, out, diagRes, llmRefined), nil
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

func (t *ImageToDiagramTool) buildResult(
	engine, code, ocrText string,
	workerOut map[string]any,
	diagRes *Result,
	llmRefined bool,
) *Result {
	var svg, artifactURL string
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
		if v, ok := diagRes.Data["client_rendered"].(bool); ok {
			clientRendered = v
		}
	}
	snippet := fmt.Sprintf("```%s\n%s\n```", engine, code)
	method := "OpenCV + RapidOCR 几何拓扑重建"
	if llmRefined {
		method = "OpenCV + RapidOCR + AI 拓扑精修"
	}
	data := map[string]any{
		"engine":          engine,
		"code":            code,
		"svg":             svg,
		"artifact_url":    artifactURL,
		"client_rendered": clientRendered,
		"ocr_text":        ocrText,
		"ocr_boxes":       workerOut["ocr_boxes"],
		"shape_summary":   workerOut["shape_summary"],
		"confidence":      workerOut["confidence"],
		"llm_refined":     llmRefined,
	}
	return &Result{
		OK:              true,
		Summary:         fmt.Sprintf("已通过「%s」生成 %s 绘图源码", method, strings.ToUpper(engine)),
		MarkdownSnippet: snippet,
		Artifacts:       artifacts,
		Data:            data,
	}
}

func (t *ImageToDiagramTool) resolveLLM(ctx context.Context, override *struct {
	BaseURL string `json:"base_url"`
	APIKey  string `json:"api_key"`
	Model   string `json:"model"`
}) (string, string, string) {
	snap := t.cfg.Snapshot()
	baseURL := strings.TrimRight(strings.TrimSpace(snap.LLMBaseURL), "/")
	apiKey := strings.TrimSpace(snap.LLMAPIKey)
	model := strings.TrimSpace(snap.LLMModel)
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
	}
	return baseURL, apiKey, model
}

func (t *ImageToDiagramTool) refineWithLLM(
	ctx context.Context,
	baseURL, apiKey, model, targetEngine, hints string,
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

	reqBody, _ := json.Marshal(map[string]any{
		"model":       model,
		"temperature": 0.1,
		"messages": []map[string]string{
			{"role": "system", "content": "只返回合法 JSON 对象 {\"engine\":\"...\",\"code\":\"...\"}。"},
			{"role": "user", "content": prompt},
		},
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"/chat/completions", bytes.NewReader(reqBody))
	if err != nil {
		return "", "", err
	}
	req.Header.Set("Content-Type", "application/json")
	if apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+apiKey)
	}
	resp, err := t.client.Do(req)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 512*1024))
	if resp.StatusCode >= 400 {
		return "", "", fmt.Errorf("HTTP %d", resp.StatusCode)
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
	txt := strings.TrimSpace(oai.Choices[0].Message.Content)
	txt = strings.TrimPrefix(txt, "```json")
	txt = strings.TrimPrefix(txt, "```")
	txt = strings.TrimSuffix(txt, "```")
	txt = strings.TrimSpace(txt)
	if i := strings.Index(txt, "{"); i >= 0 {
		if j := strings.LastIndex(txt, "}"); j > i {
			txt = txt[i : j+1]
		}
	}
	var parsed struct {
		Engine string `json:"engine"`
		Code   string `json:"code"`
	}
	if err := json.Unmarshal([]byte(txt), &parsed); err != nil {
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
