package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os/exec"
	"strings"
	"time"

	"logos-server/internal/config"
	"logos-server/internal/monitor"
)

// ManagedEngine represents a configurable built-in server or client engine/module
// exposed cleanly through Holos callback panels and public capability APIs.
type ManagedEngine struct {
	ID          string `json:"id"`
	Scope       string `json:"scope"`    // server | client | both
	Category    string `json:"category"` // document | diagram | search | quiz | client | worker
	Name        string `json:"name"`
	ZhName      string `json:"zh_name"`
	Description string `json:"description"`
	Enabled     bool   `json:"enabled"`
	TimeoutSec  int    `json:"timeout_sec"`
	ConfigJSON  string `json:"config_json"`
	UpdatedBy   string `json:"updated_by,omitempty"`
	UpdatedAt   string `json:"updated_at,omitempty"`
	CreatedAt   string `json:"created_at,omitempty"`
}

func defaultBuiltinEngines() []ManagedEngine {
	return []ManagedEngine{
		// 文档转换与 PDF 引擎
		{
			ID:          "pymupdf4llm",
			Scope:       "server",
			Category:    "document",
			Name:        "PyMuPDF4LLM PDF Parser",
			ZhName:      "PyMuPDF4LLM PDF 版面解析引擎",
			Description: "提取可复制型 PDF 文本、多栏阅读顺序、标题层级与表格结构",
			Enabled:     true,
			TimeoutSec:  180,
			ConfigJSON:  `{"dpi":160,"force_ocr_sparse_chars":48,"preserve_headings":true}`,
		},
		{
			ID:          "rapidocr",
			Scope:       "server",
			Category:    "document",
			Name:        "RapidOCR ONNX",
			ZhName:      "RapidOCR 高速图文识别引擎",
			Description: "基于 ONNX 的高速中英文印刷/扫描件 OCR 与双栏段落重组引擎",
			Enabled:     true,
			TimeoutSec:  180,
			ConfigJSON:  `{"scan_dpi":200,"column_split":true,"paragraph_merge":true}`,
		},
		{
			ID:          "pix2text",
			Scope:       "server",
			Category:    "document",
			Name:        "Pix2Text MFD+OCR",
			ZhName:      "Pix2Text 图文公式混合排版引擎",
			Description: "混合版面公式检测、表格结构识别与高精度学术页面 Markdown 还原",
			Enabled:     true,
			TimeoutSec:  240,
			ConfigJSON:  `{"resized_shape":768,"enable_formula":true,"enable_table":true}`,
		},
		{
			ID:          "rapid_latex_ocr",
			Scope:       "server",
			Category:    "document",
			Name:        "RapidLaTeXOCR",
			ZhName:      "RapidLaTeXOCR 公式截图识别引擎",
			Description: "单公式/整段数学截图直出 LaTeX 源码（formula 模式核心）",
			Enabled:     true,
			TimeoutSec:  90,
			ConfigJSON:  `{"strip_delimiters":true}`,
		},
		{
			ID:          "docx_omml",
			Scope:       "server",
			Category:    "document",
			Name:        "DOCX OMML2LaTeX Engine",
			ZhName:      "Word OMML 公式与结构解析引擎",
			Description: "解析 .docx 原生段落标题、表格、内嵌图片及 Office Math (OMML) 公式",
			Enabled:     true,
			TimeoutSec:  120,
			ConfigJSON:  `{"fallback_markitdown":true,"extract_images":true}`,
		},
		{
			ID:          "libreoffice_doc",
			Scope:       "server",
			Category:    "document",
			Name:        "LibreOffice Legacy DOC",
			ZhName:      "LibreOffice 旧版 .doc/.ppt 兼容转换引擎",
			Description: "调用 soffice/LibreOffice 将 Word 97-2003 (.doc) 与旧版演示/表格转为 OOXML 解析",
			Enabled:     true,
			TimeoutSec:  120,
			ConfigJSON:  `{"soffice_bin":"soffice","auto_fallback_ole":true}`,
		},
		{
			ID:          "office_pptx_xlsx",
			Scope:       "server",
			Category:    "document",
			Name:        "PPT/PPTX & XLS/XLSX Parser",
			ZhName:      "PPT/PPTX 与 XLS/XLSX 办公文档解析引擎",
			Description: "解析演示文稿（.ppt/.pptx）页面层级/OMML公式/演讲者备注，以及电子表格（.xls/.xlsx）多工作表 GFM Markdown 表格",
			Enabled:     true,
			TimeoutSec:  120,
			ConfigJSON:  `{"extract_notes":true,"extract_images":true,"max_excel_rows":2000}`,
		},
		{
			ID:          "pdf_export",
			Scope:       "server",
			Category:    "document",
			Name:        "Headless PDF Exporter",
			ZhName:      "Markdown+LaTeX 高质量 PDF 导出引擎",
			Description: "将知识库单篇或整本书籍及 KaTeX 公式、科学矢量绘图排版导出为 PDF",
			Enabled:     true,
			TimeoutSec:  180,
			ConfigJSON:  `{"render_math":true,"render_diagrams":true,"paper_format":"A4"}`,
		},

		// 科学绘图与图像编码引擎
		{
			ID:          "diagram_d2",
			Scope:       "both",
			Category:    "diagram",
			Name:        "D2 Diagram Renderer",
			ZhName:      "D2 架构与系统方框图引擎",
			Description: "Go 原生 D2 布局与矢量渲染，用于架构图、模块关系与分层框图",
			Enabled:     true,
			TimeoutSec:  30,
			ConfigJSON:  `{"default_theme":"light"}`,
		},
		{
			ID:          "diagram_mermaid",
			Scope:       "both",
			Category:    "diagram",
			Name:        "Mermaid Engine",
			ZhName:      "Mermaid 流程与时序状态引擎",
			Description: "支持 flowchart、sequenceDiagram、classDiagram、stateDiagram 等多类图表",
			Enabled:     true,
			TimeoutSec:  30,
			ConfigJSON:  `{"security_level":"strict"}`,
		},
		{
			ID:          "diagram_math",
			Scope:       "both",
			Category:    "diagram",
			Name:        "MathPlot / Plot3D / VectorField",
			ZhName:      "数学函数 2D/3D 与向量场绘图引擎",
			Description: "包含 mathplot、plot3d、vectorfield 及 Python SymPy/Matplotlib 高精度曲面引擎",
			Enabled:     true,
			TimeoutSec:  60,
			ConfigJSON:  `{"default_samples":240,"enable_python_fallback":true}`,
		},
		{
			ID:          "diagram_geometry",
			Scope:       "both",
			Category:    "diagram",
			Name:        "Euclidean Geometry Engine",
			ZhName:      "欧氏几何尺规作图引擎",
			Description: "精准绘制点、线段、射线、角标、圆弧与垂线等平面几何图形",
			Enabled:     true,
			TimeoutSec:  30,
			ConfigJSON:  `{"show_grid":true}`,
		},
		{
			ID:          "diagram_control",
			Scope:       "both",
			Category:    "diagram",
			Name:        "Control Block & SFG Engine",
			ZhName:      "自动控制方框图与信号流图 (SFG) 引擎",
			Description: "支持 block 控制方框图与 sfg 梅森公式信号流图（含前向通道/反馈环路）",
			Enabled:     true,
			TimeoutSec:  30,
			ConfigJSON:  `{"auto_route":true}`,
		},
		{
			ID:          "diagram_mechanics_circuit",
			Scope:       "both",
			Category:    "diagram",
			Name:        "Mechanics & Circuit (Schemdraw)",
			ZhName:      "力学与电子电路 (Schemdraw) 混合引擎",
			Description: "绘制 RLC、运放、逻辑门电路原理图及质点/弹簧/刚体力学示意图",
			Enabled:     true,
			TimeoutSec:  45,
			ConfigJSON:  `{"prefer_schemdraw_py":true}`,
		},
		{
			ID:          "diagram_chemistry_geology",
			Scope:       "both",
			Category:    "diagram",
			Name:        "Chemistry & Geology Engine",
			ZhName:      "化学实验装置与地质构造绘图引擎",
			Description: "化学反应装置、仪器连接示意图与地质断层/褶皱/地层符号与底图",
			Enabled:     true,
			TimeoutSec:  30,
			ConfigJSON:  `{"enable_base_maps":true}`,
		},
		{
			ID:          "diagram_wavedrom_vega",
			Scope:       "both",
			Category:    "diagram",
			Name:        "WaveDrom & Vega-Lite",
			ZhName:      "WaveDrom 数字时序与 Vega-Lite 数据图表引擎",
			Description: "硬件总线/时钟数字波形与统计柱状/折线/散点/热力图表",
			Enabled:     true,
			TimeoutSec:  30,
			ConfigJSON:  `{}`,
		},
		{
			ID:          "diagram_draw",
			Scope:       "both",
			Category:    "diagram",
			Name:        "Freehand Draw Canvas",
			ZhName:      "自由绘图画板引擎",
			Description: "画笔路径、矢量线段、填充形状与自由标注渲染引擎",
			Enabled:     true,
			TimeoutSec:  20,
			ConfigJSON:  `{}`,
		},
		{
			ID:          "image_to_diagram",
			Scope:       "server",
			Category:    "diagram",
			Name:        "Image-to-Diagram Encoder",
			ZhName:      "科研图像识图编码引擎",
			Description: "多模态 AI 识图直出科学绘图源码，并支持 OpenCV + RapidOCR 拓扑几何重建",
			Enabled:     true,
			TimeoutSec:  120,
			ConfigJSON:  `{"prefer_vision_llm":true,"allow_opencv_fallback":true,"max_image_edge_px":2048}`,
		},
		{
			ID:          "vision_encoder",
			Scope:       "server",
			Category:    "diagram",
			Name:        "Multimodal Vision Encoder",
			ZhName:      "多模态视觉图像编码与压缩引擎",
			Description: "对助手对话上传的图片附件进行安全 DataURI/分辨率校验与多模态消息封装",
			Enabled:     true,
			TimeoutSec:  30,
			ConfigJSON:  `{"enabled":true,"max_image_mb":12,"detail":"auto"}`,
		},

		// 检索、测验、客户端渲染及进程管理引擎
		{
			ID:          "meta_search",
			Scope:       "server",
			Category:    "search",
			Name:        "RRF MetaSearch Engine",
			ZhName:      "RRF 多源聚合搜索引擎",
			Description: "并行调度 SearXNG、Bing、百度、搜狗、Wikipedia、GitHub、OpenAlex、arXiv",
			Enabled:     true,
			TimeoutSec:  30,
			ConfigJSON:  `{"sources":["bing","baidu","sogou","wikipedia","github","openalex","arxiv","searxng"],"max_results":12}`,
		},
		{
			ID:          "web_download",
			Scope:       "server",
			Category:    "search",
			Name:        "Web Safe Downloader",
			ZhName:      "联网安全文件下载引擎",
			Description: "带内网 SSRF 防护、重定向审查与用户存储配额校验的文件拉取引擎",
			Enabled:     true,
			TimeoutSec:  120,
			ConfigJSON:  `{"max_download_mb":256,"max_redirects":6}`,
		},
		{
			ID:          "quiz_engine",
			Scope:       "both",
			Category:    "quiz",
			Name:        "Interactive Quiz & AI Grader",
			ZhName:      "交互测验解析与智能批改引擎",
			Description: "支持单选/多选/判断/填空/问答/连线/M选N/排序八大题型、分题实时测验与分数调配",
			Enabled:     true,
			TimeoutSec:  90,
			ConfigJSON:  `{"enable_ai_essay_grading":true,"default_total_score":100,"allow_step_mode":true}`,
		},
		{
			ID:          "client_visual_editor",
			Scope:       "client",
			Category:    "client",
			Name:        "Client Visual Rich Editor",
			ZhName:      "客户端所见即所得可视化编辑引擎",
			Description: "桌面端/网页端/移动端富文本与 Markdown+LaTeX 双向可视化编辑模式",
			Enabled:     true,
			TimeoutSec:  0,
			ConfigJSON:  `{"enable_table_resize":true,"auto_format_math":true}`,
		},
		{
			ID:          "client_latex_renderer",
			Scope:       "client",
			Category:    "client",
			Name:        "Client KaTeX & Highlight Engine",
			ZhName:      "客户端公式与语法高亮引擎",
			Description: "KaTeX 数学排版与代码块高亮、交互图表本地即时预览能力",
			Enabled:     true,
			TimeoutSec:  0,
			ConfigJSON:  `{"throw_on_error":false,"strict_mode":false}`,
		},
		{
			ID:          "py_worker",
			Scope:       "worker",
			Category:    "worker",
			Name:        "Python ONNX Worker Daemon",
			ZhName:      "Python ONNX 计算守护进程引擎",
			Description: "常驻后台的多线程 PyWorker，承载 Pix2Text/RapidOCR/Schemdraw/SymPy 计算",
			Enabled:     true,
			TimeoutSec:  600,
			ConfigJSON:  `{"auto_warm":true}`,
		},
	}
}

func diagramSubEngineID(sub string) string {
	switch strings.ToLower(strings.TrimSpace(sub)) {
	case "d2":
		return "diagram_d2"
	case "mermaid":
		return "diagram_mermaid"
	case "mathplot", "plot3d", "vectorfield":
		return "diagram_math"
	case "geometry":
		return "diagram_geometry"
	case "block", "sfg":
		return "diagram_control"
	case "mechanics", "circuit", "schemdraw":
		return "diagram_mechanics_circuit"
	case "chemistry", "geology":
		return "diagram_chemistry_geology"
	case "wavedrom", "vega-lite":
		return "diagram_wavedrom_vega"
	case "draw":
		return "diagram_draw"
	default:
		return ""
	}
}

func (r *Registry) InitManagedEngines() error {
	defaults := defaultBuiltinEngines()
	now := time.Now().UTC().Format(time.RFC3339)

	loaded := make(map[string]*ManagedEngine)
	if r.store != nil && r.store.DB != nil {
		rows, err := r.store.DB.Query(`
			SELECT id, scope, category, name, zh_name, description, enabled, timeout_sec, config_json, updated_by, updated_at, created_at
			FROM managed_engines
		`)
		if err == nil {
			for rows.Next() {
				var eng ManagedEngine
				var enInt int
				if scanErr := rows.Scan(
					&eng.ID, &eng.Scope, &eng.Category, &eng.Name, &eng.ZhName,
					&eng.Description, &enInt, &eng.TimeoutSec, &eng.ConfigJSON,
					&eng.UpdatedBy, &eng.UpdatedAt, &eng.CreatedAt,
				); scanErr == nil {
					eng.Enabled = enInt != 0
					cp := eng
					loaded[eng.ID] = &cp
				}
			}
			_ = rows.Close()
		}
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	if r.engines == nil {
		r.engines = make(map[string]*ManagedEngine)
	}
	r.engineOrder = make([]string, 0, len(defaults))
	for _, def := range defaults {
		r.engineOrder = append(r.engineOrder, def.ID)
		if existing := loaded[def.ID]; existing != nil {
			if strings.TrimSpace(existing.Scope) == "" {
				existing.Scope = def.Scope
			}
			if strings.TrimSpace(existing.Category) == "" {
				existing.Category = def.Category
			}
			if strings.TrimSpace(existing.Name) == "" {
				existing.Name = def.Name
			}
			if strings.TrimSpace(existing.ZhName) == "" {
				existing.ZhName = def.ZhName
			}
			if strings.TrimSpace(existing.Description) == "" {
				existing.Description = def.Description
			}
			if strings.TrimSpace(existing.ConfigJSON) == "" {
				existing.ConfigJSON = def.ConfigJSON
			}
			r.engines[def.ID] = existing
			continue
		}
		cp := def
		cp.UpdatedBy = "system"
		cp.UpdatedAt = now
		cp.CreatedAt = now
		r.engines[def.ID] = &cp
		if r.store != nil && r.store.DB != nil {
			_, _ = r.store.DB.Exec(`
				INSERT INTO managed_engines
				  (id, scope, category, name, zh_name, description, enabled, timeout_sec, config_json, updated_by, updated_at, created_at)
				VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
			`, cp.ID, cp.Scope, cp.Category, cp.Name, cp.ZhName, cp.Description,
				cp.TimeoutSec, cp.ConfigJSON, cp.UpdatedBy, cp.UpdatedAt, cp.CreatedAt)
		}
	}
	return nil
}

func (r *Registry) ListManagedEngines() []ManagedEngine {
	if r == nil {
		return defaultBuiltinEngines()
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	if len(r.engines) == 0 {
		return defaultBuiltinEngines()
	}
	out := make([]ManagedEngine, 0, len(r.engineOrder))
	seen := make(map[string]bool)
	for _, id := range r.engineOrder {
		if eng := r.engines[id]; eng != nil {
			seen[id] = true
			out = append(out, *eng)
		}
	}
	for id, eng := range r.engines {
		if !seen[id] && eng != nil {
			out = append(out, *eng)
		}
	}
	return out
}

func (r *Registry) GetManagedEngine(id string) (*ManagedEngine, error) {
	if r == nil {
		return nil, fmt.Errorf("引擎注册表未初始化")
	}
	id = strings.TrimSpace(id)
	r.mu.RLock()
	defer r.mu.RUnlock()
	if eng := r.engines[id]; eng != nil {
		cp := *eng
		return &cp, nil
	}
	return nil, fmt.Errorf("未找到内置引擎: %s", id)
}

func (r *Registry) IsEngineEnabled(id string) bool {
	if r == nil {
		return true
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	if eng, ok := r.engines[strings.TrimSpace(id)]; ok && eng != nil {
		return eng.Enabled
	}
	return true
}

func (r *Registry) EngineConfigMap(id string) map[string]any {
	out := map[string]any{}
	if r == nil {
		return out
	}
	r.mu.RLock()
	eng := r.engines[strings.TrimSpace(id)]
	var raw string
	if eng != nil {
		raw = eng.ConfigJSON
	}
	r.mu.RUnlock()
	if strings.TrimSpace(raw) != "" {
		_ = json.Unmarshal([]byte(raw), &out)
	}
	return out
}

func (r *Registry) EngineConfigBool(id, key string, fallback bool) bool {
	mp := r.EngineConfigMap(id)
	if v, ok := mp[key].(bool); ok {
		return v
	}
	return fallback
}

func (r *Registry) EngineConfigInt(id, key string, fallback int) int {
	mp := r.EngineConfigMap(id)
	switch v := mp[key].(type) {
	case float64:
		if int(v) > 0 {
			return int(v)
		}
	case int:
		if v > 0 {
			return v
		}
	}
	return fallback
}

func (r *Registry) UpsertManagedEngine(in ManagedEngine, actor string) (*ManagedEngine, error) {
	if r == nil {
		return nil, fmt.Errorf("引擎注册表未初始化")
	}
	id := strings.TrimSpace(in.ID)
	r.mu.Lock()
	existing := r.engines[id]
	if existing == nil {
		r.mu.Unlock()
		return nil, fmt.Errorf("未找到内置引擎: %s", id)
	}
	cfgText := strings.TrimSpace(in.ConfigJSON)
	if cfgText == "" {
		cfgText = existing.ConfigJSON
	}
	if cfgText == "" {
		cfgText = "{}"
	}
	if !json.Valid([]byte(cfgText)) {
		r.mu.Unlock()
		return nil, fmt.Errorf("config_json 不是合法的 JSON")
	}
	// Compact/normalize indented JSON nicely
	var tmp any
	if json.Unmarshal([]byte(cfgText), &tmp) == nil {
		if pretty, mErr := json.MarshalIndent(tmp, "", "  "); mErr == nil {
			cfgText = string(pretty)
		}
	}

	timeoutSec := in.TimeoutSec
	if timeoutSec < 0 {
		timeoutSec = existing.TimeoutSec
	}
	if timeoutSec > 3600 {
		timeoutSec = 3600
	}
	actor = firstNonEmpty(strings.TrimSpace(actor), "holos-admin")
	now := time.Now().UTC().Format(time.RFC3339)

	next := *existing
	if strings.TrimSpace(in.Name) != "" {
		next.Name = strings.TrimSpace(in.Name)
	}
	if strings.TrimSpace(in.ZhName) != "" {
		next.ZhName = strings.TrimSpace(in.ZhName)
	}
	if strings.TrimSpace(in.Description) != "" {
		next.Description = strings.TrimSpace(in.Description)
	}
	next.Enabled = in.Enabled
	next.TimeoutSec = timeoutSec
	next.ConfigJSON = cfgText
	next.UpdatedBy = actor
	next.UpdatedAt = now
	if next.CreatedAt == "" {
		next.CreatedAt = now
	}

	if r.store != nil && r.store.DB != nil {
		enInt := 0
		if next.Enabled {
			enInt = 1
		}
		_, err := r.store.DB.Exec(`
			INSERT INTO managed_engines
			  (id, scope, category, name, zh_name, description, enabled, timeout_sec, config_json, updated_by, updated_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
			  scope = excluded.scope,
			  category = excluded.category,
			  name = excluded.name,
			  zh_name = excluded.zh_name,
			  description = excluded.description,
			  enabled = excluded.enabled,
			  timeout_sec = excluded.timeout_sec,
			  config_json = excluded.config_json,
			  updated_by = excluded.updated_by,
			  updated_at = excluded.updated_at
		`, next.ID, next.Scope, next.Category, next.Name, next.ZhName, next.Description,
			enInt, next.TimeoutSec, next.ConfigJSON, next.UpdatedBy, next.UpdatedAt, next.CreatedAt)
		if err != nil {
			r.mu.Unlock()
			return nil, err
		}
	}
	r.engines[id] = &next
	cp := next
	r.mu.Unlock()

	r.notifyChange()
	return &cp, nil
}

func (r *Registry) ToggleManagedEngine(id string, setEnabled *bool, actor string) (*ManagedEngine, error) {
	eng, err := r.GetManagedEngine(id)
	if err != nil {
		return nil, err
	}
	if setEnabled != nil {
		eng.Enabled = *setEnabled
	} else {
		eng.Enabled = !eng.Enabled
	}
	return r.UpsertManagedEngine(*eng, actor)
}

func (r *Registry) ResetManagedEngine(id string, actor string) (*ManagedEngine, error) {
	id = strings.TrimSpace(id)
	for _, def := range defaultBuiltinEngines() {
		if def.ID == id {
			return r.UpsertManagedEngine(def, actor)
		}
	}
	return nil, fmt.Errorf("未找到内置引擎默认配置: %s", id)
}

func (r *Registry) EnableAllEngines(actor string) (int, error) {
	list := r.ListManagedEngines()
	changed := 0
	for _, eng := range list {
		if !eng.Enabled {
			eng.Enabled = true
			if _, err := r.UpsertManagedEngine(eng, actor); err != nil {
				return changed, err
			}
			changed++
		}
	}
	return changed, nil
}

func BuildHolosEngineFields(eng *ManagedEngine) []monitor.PanelActionField {
	if eng == nil {
		return nil
	}
	return []monitor.PanelActionField{
		{
			Name:  "enabled",
			Label: "启用状态",
			Type:  "boolean",
			Value: eng.Enabled,
		},
		{
			Name:  "timeout_sec",
			Label: "执行超时（秒，0 为不限）",
			Type:  "number",
			Value: eng.TimeoutSec,
		},
		{
			Name:  "description",
			Label: "功能说明",
			Type:  "text",
			Value: eng.Description,
		},
		{
			Name:  "config_json",
			Label: "引擎运行参数 (JSON)",
			Type:  "json",
			Value: eng.ConfigJSON,
		},
	}
}

func (r *Registry) BuildEnginesHolosPanel() monitor.Panel {
	list := r.ListManagedEngines()
	items := make([]monitor.PanelItem, 0, len(list))
	enabledCount := 0
	for _, eng := range list {
		if eng.Enabled {
			enabledCount++
		}
		scopeLabel := "全端协同"
		if eng.Scope == "server" {
			scopeLabel = "服务端"
		} else if eng.Scope == "client" {
			scopeLabel = "客户端"
		} else if eng.Scope == "worker" {
			scopeLabel = "Worker 进程"
		}
		catLabel := map[string]string{
			"document": "文档/PDF",
			"diagram":  "绘图/识图",
			"search":   "检索/下载",
			"quiz":     "测验引擎",
			"client":   "前端渲染",
			"worker":   "守护进程",
		}[eng.Category]
		if catLabel == "" {
			catLabel = eng.Category
		}
		st := "已启用"
		if !eng.Enabled {
			st = "已停用"
		}
		items = append(items, monitor.PanelItem{
			ID:       eng.ID,
			Title:    fmt.Sprintf("%s (%s)", eng.ZhName, eng.ID),
			Subtitle: fmt.Sprintf("[%s · %s] 超时 %ds · %s", scopeLabel, catLabel, eng.TimeoutSec, truncateString(eng.Description, 66)),
			Status:   st,
		})
	}
	return monitor.Panel{
		ID:          "engines_manage",
		Title:       fmt.Sprintf("内置引擎与工具窗口 (%d / %d 运行中)", enabledCount, len(list)),
		Description: "统一监管与配置客户端及服务端的文档转换引擎、科学绘图生成引擎、多模态识图编码引擎、联网检索与测验/编辑核心引擎。",
		Items:       items,
		Actions: []monitor.PanelAction{
			{
				ID:    "probe_engines",
				Label: "即时环境自检",
				Style: "primary",
				Scope: "panel",
			},
			{
				ID:      "enable_all_engines",
				Label:   "恢复全部启用",
				Style:   "ghost",
				Scope:   "panel",
				Confirm: "确认一键重新启用所有内置引擎吗？",
			},
			{
				ID:               "edit_engine",
				Label:            "配置引擎参数",
				Style:            "primary",
				Scope:            "item",
				ModalFetchAction: "get_engine",
			},
			{
				ID:      "toggle_engine",
				Label:   "启用/停用",
				Style:   "ghost",
				Scope:   "item",
				Confirm: "确认切换该内置引擎的启用状态吗？变更将实时下发至服务端与所有在线客户端。",
			},
			{
				ID:      "reset_engine",
				Label:   "恢复默认配置",
				Style:   "danger",
				Scope:   "item",
				Confirm: "确认将该引擎恢复为出厂默认配置吗？",
			},
		},
	}
}

// EngineRuntimeCheck probes Go/Worker/System engine readiness for the Holos detail modal.
func (r *Registry) EngineRuntimeCheck(ctx context.Context, pyWorker *PyWorker, cfg *config.Config) map[string]any {
	workerUp := false
	pyCaps := map[string]any{}
	if pyWorker != nil {
		workerUp = pyWorker.Healthy(ctx)
		if workerUp {
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, pyWorker.BaseURL()+"/engines_status", nil)
			if err == nil {
				c := &http.Client{Timeout: 4 * time.Second}
				if resp, err := c.Do(req); err == nil {
					_ = json.NewDecoder(resp.Body).Decode(&pyCaps)
					_ = resp.Body.Close()
				}
			}
		}
	}

	hasSoffice := false
	for _, bin := range []string{"soffice", "libreoffice"} {
		if _, err := exec.LookPath(bin); err == nil {
			hasSoffice = true
			break
		}
	}
	hasChromium := false
	for _, bin := range []string{"google-chrome", "chromium", "chromium-browser", "msedge", "chrome"} {
		if _, err := exec.LookPath(bin); err == nil {
			hasChromium = true
			break
		}
	}

	boolCap := func(k string) bool {
		if m, ok := pyCaps["modules"].(map[string]any); ok {
			b, _ := m[k].(bool)
			return b
		}
		return false
	}

	engines := r.ListManagedEngines()
	rows := make([]map[string]any, 0, len(engines))
	enabledCount := 0
	readyCount := 0
	for _, eng := range engines {
		if eng.Enabled {
			enabledCount++
		}
		probe := "Go/客户端内置就绪"
		switch eng.ID {
		case "pymupdf4llm":
			if !workerUp {
				probe = "Python Worker 离线"
			} else if boolCap("pymupdf4llm") {
				probe = "就绪 (PyMuPDF4LLM 可用)"
			} else {
				probe = "依赖未安装"
			}
		case "rapidocr":
			if !workerUp {
				probe = "Python Worker 离线"
			} else if boolCap("rapidocr") {
				probe = "就绪 (ONNX 模型可用)"
			} else {
				probe = "依赖未安装"
			}
		case "pix2text":
			if !workerUp {
				probe = "Python Worker 离线"
			} else if boolCap("pix2text") {
				probe = "就绪 (Pix2Text 可用)"
			} else {
				probe = "未安装/仅回退 RapidOCR"
			}
		case "rapid_latex_ocr":
			if !workerUp {
				probe = "Python Worker 离线"
			} else if boolCap("rapid_latex_ocr") {
				probe = "就绪"
			} else {
				probe = "未安装"
			}
		case "docx_omml":
			if !workerUp {
				probe = "Python Worker 离线"
			} else if boolCap("docx") {
				probe = "就绪 (python-docx + OMML2LaTeX)"
			} else {
				probe = "依赖未安装"
			}
		case "libreoffice_doc":
			if hasSoffice {
				probe = "就绪 (系统 soffice 可用)"
			} else if workerUp {
				probe = "无 soffice，将使用内置二进制回退"
			} else {
				probe = "缺少 soffice"
			}
		case "pdf_export":
			if hasChromium || workerUp {
				probe = fmt.Sprintf("就绪 (Headless=%v, PyMuPDF=%v)", hasChromium, boolCap("pymupdf"))
			} else {
				probe = "浏览器打印通道"
			}
		case "diagram_mechanics_circuit", "diagram_math":
			if workerUp && boolCap("matplotlib") && boolCap("sympy") {
				probe = "全功能就绪 (Go + SymPy/Schemdraw)"
			} else {
				probe = "Go 即时矢量引擎就绪"
			}
		case "image_to_diagram":
			if workerUp {
				probe = fmt.Sprintf("就绪 (Vision LLM + OpenCV=%v)", boolCap("cv2"))
			} else {
				probe = "仅多模态 Vision LLM 就绪"
			}
		case "py_worker":
			if workerUp {
				probe = fmt.Sprintf("在线 (%s)", pyWorker.BaseURL())
			} else {
				probe = "未响应"
			}
		}
		if eng.Enabled && !strings.Contains(probe, "离线") && !strings.Contains(probe, "未安装") && !strings.Contains(probe, "未响应") {
			readyCount++
		}
		rows = append(rows, map[string]any{
			"id":          eng.ID,
			"zh_name":     eng.ZhName,
			"scope":       eng.Scope,
			"category":    eng.Category,
			"enabled":     eng.Enabled,
			"timeout_sec": eng.TimeoutSec,
			"probe":       probe,
		})
	}

	stats := []map[string]any{
		{"label": "内置引擎总数", "value": len(engines)},
		{"label": "当前已启用", "value": enabledCount},
		{"label": "环境探测就绪", "value": readyCount},
		{"label": "Python Worker", "value": map[bool]string{true: "在线", false: "离线"}[workerUp]},
	}
	return map[string]any{
		"ok":           true,
		"message":      fmt.Sprintf("内置引擎环境探测完成：%d/%d 已启用，%d 项探测就绪", enabledCount, len(engines), readyCount),
		"stats":        stats,
		"rows":         rows,
		"worker_up":    workerUp,
		"has_soffice":  hasSoffice,
		"has_chromium": hasChromium,
	}
}
