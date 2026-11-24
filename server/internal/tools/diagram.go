package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"oss.terrastruct.com/d2/d2graph"
	"oss.terrastruct.com/d2/d2layouts/d2dagrelayout"
	"oss.terrastruct.com/d2/d2lib"
	"oss.terrastruct.com/d2/d2renderers/d2svg"
	"oss.terrastruct.com/d2/d2themes/d2themescatalog"
	d2log "oss.terrastruct.com/d2/lib/log"
	"oss.terrastruct.com/d2/lib/textmeasure"

	"logos-server/internal/auth"
	"logos-server/internal/config"
)

type DiagramTool struct {
	cfg       *config.Config
	worker    *PyWorker
	imageConv *ImageToDiagramTool
}

func NewDiagramTool(cfg *config.Config, worker *PyWorker) *DiagramTool {
	return &DiagramTool{cfg: cfg, worker: worker}
}

func (t *DiagramTool) SetImageConverter(conv *ImageToDiagramTool) {
	t.imageConv = conv
}

func (t *DiagramTool) ID() string   { return "diagram_render" }
func (t *DiagramTool) Name() string { return "Instant Scientific & Engineering Diagram Engine" }
func (t *DiagramTool) ZhName() string {
	return "即时科学图像引擎 (数学/物理/控制/电路/流程图)"
}
func (t *DiagramTool) Category() string { return "diagram" }
func (t *DiagramTool) Description() string {
	return "无需外部编译，即时生成各类数学、物理、控制工程、电子电路与几何图像（信号流图 sfg、控制方框图 block、力学与机电混合图 mechanics、电路原理图 circuit、几何作图 geometry、3D曲面 plot3d、向量场 vectorfield、D2、Mermaid、MathPlot、WaveDrom、Vega-Lite）。"
}

func (t *DiagramTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type":     "object",
		"required": []string{"engine", "code"},
		"properties": map[string]any{
			"engine": map[string]any{
				"type": "string",
				"enum": []string{
					"sfg", "block", "mechanics", "circuit", "chemistry", "geometry",
					"plot3d", "vectorfield", "d2",
					"mermaid", "mathplot", "wavedrom", "vega-lite",
				},
				"description": "即时绘图引擎：d2(方框图/架构), mermaid(流程图/时序/状态机), mathplot(2D交互函数图像), plot3d(3D函数图像), geometry(欧氏几何作图), vega-lite(统计图表), mechanics(电学-力学混合图，兼容别名 circuit), vectorfield(电磁向量场), wavedrom(数字逻辑时序), chemistry(化学实验装置图，支持烧杯/烧瓶/量筒/试管/滴定管/漏斗/冷凝管/酒精灯/铁架台/导气管/化学方程式等), block(控制学方框图), sfg(信号流图)",
			},
			"code": map[string]any{
				"type":        "string",
				"description": "绘图标记源码（DSL / JSON / Mermaid / D2）",
			},
			"title": map[string]any{
				"type":        "string",
				"description": "可选：图像顶部标题",
			},
			"caption": map[string]any{
				"type":        "string",
				"description": "可选：图像底部说明标题",
			},
			"theme": map[string]any{
				"type":        "string",
				"enum":        []string{"light", "dark"},
				"default":     "light",
				"description": "配色主题（light / dark）",
			},
		},
	}
}

type diagramParams struct {
	Mode         string `json:"mode"`
	Engine       string `json:"engine"`
	TargetEngine string `json:"target_engine"`
	Code         string `json:"code"`
	Title        string `json:"title"`
	Caption      string `json:"caption"`
	Theme        string `json:"theme"`
	FilePath     string `json:"file_path"`
	ImagePath    string `json:"image_path"`
	FileBase64   string `json:"file_base64"`
	ImageBase64  string `json:"image_base64"`
}

var reSVGViewBox = regexp.MustCompile(`viewBox="([-0-9.]+)\s+([-0-9.]+)\s+([-0-9.]+)\s+([-0-9.]+)"`)

func stripMetaAndExtractTitleCaption(code, fallbackTitle, fallbackCaption string) (cleaned, title, caption string) {
	title = strings.TrimSpace(fallbackTitle)
	caption = strings.TrimSpace(fallbackCaption)
	var out []string
	for _, raw := range strings.Split(code, "\n") {
		trim := strings.TrimSpace(raw)
		low := strings.ToLower(trim)
		if strings.HasPrefix(low, "# title:") {
			title = strings.TrimSpace(trim[8:])
			continue
		}
		if strings.HasPrefix(low, "# caption:") {
			caption = strings.TrimSpace(trim[10:])
			continue
		}
		if strings.HasPrefix(low, "# footer:") {
			caption = strings.TrimSpace(trim[9:])
			continue
		}
		if strings.HasPrefix(low, "caption:") {
			caption = strings.TrimSpace(trim[8:])
			continue
		}
		if strings.HasPrefix(low, "footer:") {
			caption = strings.TrimSpace(trim[7:])
			continue
		}
		out = append(out, raw)
	}
	return strings.Join(out, "\n"), title, caption
}

func wrapSVGWithTitleCaption(innerSVG, title, caption, theme string) string {
	if title == "" && caption == "" {
		return innerSVG
	}
	m := reSVGViewBox.FindStringSubmatch(innerSVG)
	if len(m) != 5 {
		return innerSVG
	}
	vx, e1 := strconv.ParseFloat(m[1], 64)
	vy, e2 := strconv.ParseFloat(m[2], 64)
	vw, e3 := strconv.ParseFloat(m[3], 64)
	vh, e4 := strconv.ParseFloat(m[4], 64)
	if e1 != nil || e2 != nil || e3 != nil || e4 != nil || vw <= 0 || vh <= 0 {
		return innerSVG
	}
	topPad := 0.0
	botPad := 0.0
	if title != "" {
		topPad = 32
	}
	if caption != "" {
		botPad = 26
	}
	pal := getEngPalette(theme)
	totalH := vh + topPad + botPad
	innerClean := regexp.MustCompile(`^<\?xml[^>]*\?>\s*`).ReplaceAllString(strings.TrimSpace(innerSVG), "")
	innerClean = regexp.MustCompile(`<svg\b`).ReplaceAllString(innerClean, fmt.Sprintf(`<svg x="0" y="%.1f" width="%.1f" height="%.1f"`, topPad, vw, vh))
	// Avoid unused vy variable
	_ = vx
	_ = vy

	var sb strings.Builder
	sb.WriteString(fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %.1f %.1f" width="%.1f" height="%.1f" font-family="Noto Sans SC, Microsoft YaHei, sans-serif">`, vw, totalH, vw, totalH))
	sb.WriteString(fmt.Sprintf(`<rect x="0" y="0" width="%.1f" height="%.1f" fill="%s" rx="8"/>`, vw, totalH, pal.bg))
	if title != "" {
		sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="22" text-anchor="middle" fill="%s" font-size="15" font-weight="bold">%s</text>`, vw/2, pal.ink, html.EscapeString(title)))
	}
	sb.WriteString(innerClean)
	if caption != "" {
		sb.WriteString(fmt.Sprintf(`<text x="%.1f" y="%.1f" text-anchor="middle" fill="%s" font-size="12.5">%s</text>`, vw/2, totalH-8, pal.muted, html.EscapeString(caption)))
	}
	sb.WriteString(`</svg>`)
	return sb.String()
}

func (t *DiagramTool) Execute(ctx context.Context, caller string, raw json.RawMessage) (*Result, error) {
	var p diagramParams
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("invalid diagram params: %w", err)
	}
	if strings.EqualFold(strings.TrimSpace(p.Mode), "from_image") || p.ImagePath != "" || p.FilePath != "" || p.ImageBase64 != "" || p.FileBase64 != "" {
		if t.imageConv != nil {
			var m map[string]any
			if json.Unmarshal(raw, &m) == nil {
				if _, ok := m["target_engine"]; !ok && p.Engine != "" {
					m["target_engine"] = p.Engine
				}
				raw, _ = json.Marshal(m)
			}
			return t.imageConv.Execute(ctx, caller, raw)
		}
	}
	engine := strings.ToLower(strings.TrimSpace(p.Engine))
	code := strings.TrimSpace(p.Code)
	if engine == "" || code == "" {
		return nil, fmt.Errorf("engine 与 code 不能为空")
	}
	if p.Theme == "" {
		p.Theme = "light"
	}

	var svg string
	var err error
	var clientRendered bool

	switch engine {
	case "sfg", "block", "mechanics", "circuit", "chemistry", "geometry", "plot3d", "vectorfield", "mathplot_py":
		svg, err = RenderEngineeringSVG(engine, code, p.Theme)
	case "d2":
		cleanedD2, ttl, capTxt := stripMetaAndExtractTitleCaption(code, p.Title, p.Caption)
		// Strip standalone `title: ...` metadata in D2 when `title` is not used as a graph node edge endpoint.
		if ttl == "" {
			var d2Lines []string
			hasTitleEdge := strings.Contains(cleanedD2, "title ->") || strings.Contains(cleanedD2, "-> title") || strings.Contains(cleanedD2, "title.")
			for _, rawLn := range strings.Split(cleanedD2, "\n") {
				tr := strings.TrimSpace(rawLn)
				if !hasTitleEdge && strings.HasPrefix(strings.ToLower(tr), "title:") {
					ttl = strings.TrimSpace(tr[6:])
					continue
				}
				d2Lines = append(d2Lines, rawLn)
			}
			cleanedD2 = strings.Join(d2Lines, "\n")
		}
		svg, err = t.renderD2(ctx, cleanedD2, p.Theme)
		if err == nil && (ttl != "" || capTxt != "") {
			svg = wrapSVGWithTitleCaption(svg, ttl, capTxt, p.Theme)
		}
	case "mermaid", "mathplot", "wavedrom", "vega-lite":
		clientRendered = true
		if engine == "wavedrom" || engine == "vega-lite" {
			var dummy any
			if jErr := json.Unmarshal([]byte(code), &dummy); jErr != nil {
				return nil, fmt.Errorf("%s 需要合法的 JSON 语法: %w", engine, jErr)
			}
		}
	default:
		return nil, fmt.Errorf("不支持或已移除的外部编译引擎: %s（请改用 sfg / block / mechanics / chemistry / geometry / plot3d / vectorfield / mathplot / d2 / mermaid / wavedrom / vega-lite）", engine)
	}

	if err != nil {
		return nil, err
	}

	ownerID := auth.UserIDFromContext(ctx)
	_, _, artDir := t.cfg.UserDirs(ownerID)

	var artifacts []Artifact
	var artifactURL string
	if svg != "" {
		fileID := uuid.NewString()[:12] + ".svg"
		outPath := filepath.Join(artDir, fileID)
		if wErr := os.WriteFile(outPath, []byte(svg), 0o644); wErr == nil {
			if ownerID != "" {
				artifactURL = "/artifacts/" + ownerID + "/" + fileID
			} else {
				artifactURL = "/artifacts/" + fileID
			}
		}
		artifacts = append(artifacts, Artifact{
			Type:     "svg",
			Title:    p.Title,
			URL:      artifactURL,
			MimeType: "image/svg+xml",
			Content:  svg,
		})
	}

	snippet := fmt.Sprintf("```%s\n%s\n```", engine, code)
	return &Result{
		OK:              true,
		Summary:         fmt.Sprintf("已通过 %s 引擎即时生成矢量图形", engine),
		MarkdownSnippet: snippet,
		Artifacts:       artifacts,
		Data: map[string]any{
			"engine":          engine,
			"svg":             svg,
			"artifact_url":    artifactURL,
			"client_rendered": clientRendered,
			"code":            code,
		},
	}, nil
}

func (t *DiagramTool) renderD2(ctx context.Context, code, theme string) (string, error) {
	ctx = d2log.With(ctx, slog.New(slog.NewTextHandler(io.Discard, nil)))
	ruler, err := textmeasure.NewRuler()
	if err != nil {
		return "", err
	}
	themeID := d2themescatalog.NeutralDefault.ID
	if theme == "dark" {
		themeID = d2themescatalog.DarkMauve.ID
	}
	pad := int64(24)
	compileOpts := &d2lib.CompileOptions{
		Ruler: ruler,
		LayoutResolver: func(engine string) (d2graph.LayoutGraph, error) {
			return func(c context.Context, g *d2graph.Graph) error {
				return d2dagrelayout.Layout(c, g, nil)
			}, nil
		},
	}
	renderOpts := &d2svg.RenderOpts{
		ThemeID: &themeID,
		Pad:     &pad,
	}
	diagram, _, err := d2lib.Compile(ctx, code, compileOpts, renderOpts)
	if err != nil {
		return "", fmt.Errorf("D2 语法错误: %w", err)
	}
	svgBytes, err := d2svg.Render(diagram, renderOpts)
	if err != nil {
		return "", fmt.Errorf("D2 SVG 渲染错误: %w", err)
	}
	out := strings.TrimSpace(string(svgBytes))
	out = regexp.MustCompile(`^<\?xml[^>]*\?>\s*`).ReplaceAllString(out, "")
	// D2 v0.7 outer wrapper <svg> only emits viewBox without width/height attributes,
	// which causes flex containers to collapse to 0x0 in HTML5 DOM. Inject explicit dimensions.
	if idx := strings.Index(out, ">"); idx > 0 {
		openTag := out[:idx]
		if !strings.Contains(openTag, " width=") {
			if m := reSVGViewBox.FindStringSubmatch(openTag); len(m) == 5 {
				out = openTag + fmt.Sprintf(` width="%s" height="%s"`, m[3], m[4]) + out[idx:]
			}
		}
	}
	return out, nil
}
