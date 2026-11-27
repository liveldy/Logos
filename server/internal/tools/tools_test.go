package tools

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

func TestDiagramEnginesAndUnifiedRegistry(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	reg := NewRegistry(store)
	pyWorker := NewPyWorker(cfg)
	diag := NewDiagramTool(cfg, pyWorker)
	reg.Register(diag, 4)

	// Invoke same tool as User and as Assistant
	params := json.RawMessage(`{"engine":"d2","code":"a: 知识库 -> b: AI助手 -> c: 工具引擎","title":"架构图"}`)
	resUser, err := reg.Execute(context.Background(), "user", "", "diagram_render", params)
	if err != nil {
		t.Fatalf("D2 user execute failed: %v", err)
	}
	resAsst, err := reg.Execute(context.Background(), "assistant", "s1", "diagram_render", params)
	if err != nil {
		t.Fatalf("D2 assistant execute failed: %v", err)
	}

	svgU := resUser.Artifacts[0].Content
	svgA := resAsst.Artifacts[0].Content
	if !strings.Contains(svgU, "<svg") || !strings.Contains(svgA, "<svg") {
		t.Fatalf("expected valid SVG from embedded D2 engine")
	}

	hist, err := reg.History(10)
	if err != nil || len(hist) != 2 {
		t.Fatalf("expected 2 unified history rows (user + assistant), got %d err=%v", len(hist), err)
	}

	// Instant engineering / science diagrams: sfg, block, mechanics, circuit, geometry, plot3d, vectorfield
	engCases := []struct {
		engine string
		code   string
	}{
		{"sfg", "nodes: R(s), x1, Y(s)\nR(s) -> x1: G_1\nx1 -> Y(s): G_2\nY(s) -> x1: -H_1 | bottom"},
		{"block", "r: io R(s) @(0,0)\nsum1: sum @(1,0)\ng1: box G_1 @(2,0)\ny: io Y(s) @(3,0)\nr -> sum1 | +\nsum1 -> g1\ng1 -> y\ng1 -> sum1 | -"},
		{"mechanics", "ceiling (80,40) -> (240,40)\nspring (160,40) -> (160,120) : k\nmass (160,145) 80 44 : m\ndamper (160,168) -> (160,245) : f\nground (80,245) -> (240,245)"},
		{"circuit", "title: RLC串联电路\nvoltage (60,120) : V_s\nresistor (60,60) -> (150,60) : R\ninductor (150,60) -> (240,60) : L\ncapacitor (240,60) -> (240,180) : C\nwire (60,60) -> (60,105)\nwire (60,135) -> (60,180)\nwire (60,180) -> (240,180)\nearth (150,180)"},
		{"chemistry", "title: 酸碱中和滴定装置\nstand (95,180) 80 210\nclamp (95,120) -> (145,120)\nburette (145,135) 26 134 : NaOH标准液 | liquid=65,color=clear,drop\nflask (145,265) 68 86 : 酚酞待测液 | liquid=42,color=pink\nchem_eq (275,205) : HCl + NaOH -> NaCl + H2O"},
		{"geometry", "title: 直角三角形\npoint A (60,200) : A\npoint B (240,200) : B\npoint C (120,70) : C\ntriangle A B C\nsegment C -> (120,200) : h | dashed\nangle B A C : \\theta"},
		{"plot3d", `{"kind":"3d","title":"z=sin(r)","expr":"sin(sqrt(x^2+y^2))","xlim":[-5,5],"ylim":[-5,5]}`},
		{"vectorfield", `{"kind":"vector_field","u":"-y","v":"x","xlim":[-3,3],"ylim":[-3,3]}`},
	}
	for _, tc := range engCases {
		p, _ := json.Marshal(map[string]string{"engine": tc.engine, "code": tc.code})
		res, err := reg.Execute(context.Background(), "user", "", "diagram_render", p)
		if err != nil || len(res.Artifacts) == 0 || !strings.Contains(res.Artifacts[0].Content, "<svg") {
			t.Fatalf("engineering diagram %s failed: err=%v", tc.engine, err)
		}
	}

	// Test title & caption rendering on engineering diagrams (#4)
	svgWithCap, err := RenderEngineeringSVG("sfg", "title: 闭环控制\ncaption: 图1 信号流图示例\nnodes: R(s), Y(s)\nR(s) -> Y(s): G_1", "light")
	if err != nil || !strings.Contains(svgWithCap, "闭环控制") || !strings.Contains(svgWithCap, "图1 信号流图示例") {
		t.Fatalf("expected title and caption in SVG, got err=%v", err)
	}

	// Control Block <-> SFG bidirectional transform & Mason simplification
	ctrlTool := NewControlTransformTool(cfg)
	reg.Register(ctrlTool, 4)
	blkCode := "r: io R(s) @(0,0)\nsum1: sum @(1,0)\ng1: box G_1 @(2,0)\ng2: box G_2 @(3,0)\ny: io Y(s) @(4,0)\nh1: box H_1 @(2,1)\nr -> sum1 | +\nsum1 -> g1\ng1 -> g2\ng2 -> y\ng2 -> h1\nh1 -> sum1 | -"
	b2sParams, _ := json.Marshal(map[string]any{"mode": "block_to_sfg", "code": blkCode, "theme": "light"})
	b2sRes, err := reg.Execute(context.Background(), "assistant", "s1", "control_diagram_transform", b2sParams)
	if err != nil || b2sRes.Data["target_engine"] != "sfg" || !strings.Contains(b2sRes.Data["code"].(string), "G_1") {
		t.Fatalf("block_to_sfg failed: err=%v data=%v", err, b2sRes)
	}
	s2bParams, _ := json.Marshal(map[string]any{"mode": "sfg_to_block", "code": b2sRes.Data["code"].(string), "theme": "light"})
	s2bRes, err := reg.Execute(context.Background(), "user", "", "control_diagram_transform", s2bParams)
	if err != nil || s2bRes.Data["target_engine"] != "block" || !strings.Contains(s2bRes.Data["svg"].(string), "<svg") {
		t.Fatalf("sfg_to_block failed: err=%v", err)
	}
	simpParams, _ := json.Marshal(map[string]any{"mode": "simplify_block", "code": blkCode, "theme": "light"})
	simpRes, err := reg.Execute(context.Background(), "assistant", "s1", "control_diagram_transform", simpParams)
	if err != nil || !strings.Contains(simpRes.Data["delta"].(string), "G_1 G_2 H_1") {
		t.Fatalf("simplify_block failed: err=%v delta=%v", err, simpRes.Data["delta"])
	}

	// Markdown Quiz tool test
	quiz := NewQuizTool(cfg)
	reg.Register(quiz, 4)
	quizMD := `# 测试卷
## 1. [单选] $1+1=?$
- A. 1
- B. 2
> 答案: B
> 解析: 基础加法

## 2. [多选] 质数有？
- A. 2
- B. 3
- C. 4
> 答案: A, B
> 解析: 2和3是质数

## 3. [填空] 质能方程 $E = \_\_\_$
> 答案: mc^2
> 解析: 爱因斯坦提出
`
	gradeRaw, _ := json.Marshal(map[string]any{
		"mode":             "grade",
		"markdown_content": quizMD,
		"answers": map[string]string{
			"1": "B",
			"2": "AB",
			"3": "$mc^2$",
		},
	})
	qRes, err := reg.Execute(context.Background(), "user", "", "quiz_engine", gradeRaw)
	if err != nil {
		t.Fatalf("quiz grade failed: %v", err)
	}
	if total, ok := qRes.Data["total_score"].(float64); !ok || total != 30 {
		t.Fatalf("expected full score 30, got %+v", qRes.Data["total_score"])
	}
	if evalStr, ok := qRes.Data["overall_evaluation"].(string); !ok || strings.TrimSpace(evalStr) == "" {
		t.Fatalf("expected non-empty overall_evaluation in quiz grade result")
	}
}

func TestImageToDiagramAndSanitization(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	mockWorker := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/health":
			w.WriteHeader(200)
			_, _ = w.Write([]byte(`{"status":"ok"}`))
		case "/image_to_diagram":
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{
				"ok": true,
				"engine": "sfg",
				"code": "title: 控制流图\nnodes: R(s), x1, Y(s)\nR(s) -> x1: G_1\nx1 -> Y(s): G_2\nY(s) -> x1: -H_1 | bottom",
				"title": "控制流图",
				"ocr_text": "R(s) G_1 G_2 -H_1 Y(s)",
				"ocr_boxes": [{"text":"R(s)","cx":20,"cy":90}],
				"shape_summary": {"width":320,"height":180,"rect_count":0,"circle_count":3},
				"confidence": 0.86
			}`))
		default:
			w.WriteHeader(404)
		}
	}))
	defer mockWorker.Close()

	reg := NewRegistry(store)
	pyWorker := NewPyWorker(cfg)
	pyWorker.baseURL = mockWorker.URL

	diag := NewDiagramTool(cfg, pyWorker)
	imgDiag := NewImageToDiagramTool(cfg, pyWorker, diag)
	diag.SetImageConverter(imgDiag)
	reg.Register(diag, 4)
	reg.Register(imgDiag, 4)

	// 1x1 PNG base64
	pngB64 := base64.StdEncoding.EncodeToString([]byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"))
	rawParams, _ := json.Marshal(map[string]any{
		"file_base64":   pngB64,
		"filename":      "test.png",
		"target_engine": "auto",
		"use_llm":       false,
		"llm": map[string]any{
			"api_key": "sk-testsecretkey123456",
		},
	})

	res, err := reg.Execute(context.Background(), "assistant", "s_img", "image_to_diagram", rawParams)
	if err != nil {
		t.Fatalf("image_to_diagram execute failed: %v", err)
	}
	if !res.OK || res.Data["engine"] != "sfg" || !strings.Contains(res.MarkdownSnippet, "```sfg") {
		t.Fatalf("unexpected image_to_diagram result: %+v", res)
	}
	if len(res.Artifacts) == 0 || !strings.Contains(res.Artifacts[0].Content, "<svg") {
		t.Fatalf("expected rendered SVG artifact from image_to_diagram")
	}

	// Verify diagram_render accepts from_image mode too
	viaDiagRaw, _ := json.Marshal(map[string]any{
		"mode":        "from_image",
		"file_base64": pngB64,
		"filename":    "test2.png",
		"use_llm":     false,
	})
	res2, err := reg.Execute(context.Background(), "user", "", "diagram_render", viaDiagRaw)
	if err != nil || !res2.OK || res2.Data["engine"] != "sfg" {
		t.Fatalf("diagram_render from_image delegation failed: %v %+v", err, res2)
	}

	// Ensure recorded execution input redacted API key
	hist, err := reg.History(10)
	if err != nil || len(hist) != 2 {
		t.Fatalf("expected 2 history items, got %d err=%v", len(hist), err)
	}
	for _, h := range hist {
		if llm, ok := h.Input["llm"].(map[string]any); ok {
			if ak, _ := llm["api_key"].(string); strings.Contains(ak, "secretkey") {
				t.Fatalf("api_key was not redacted in tool_executions: %v", ak)
			}
		}
	}

	// Verify open-loop circuit primitives and D2 explicit width/height SVG output
	openCircuitRaw, _ := json.Marshal(map[string]any{
		"engine": "circuit",
		"code":   "title: 开路二端网络\nterminal (60,70)\nrbox (64,70) -> (296,70) : R\nterminal (300,70)\niarrow (220,100) -> (270,100) : i_R\nvbar (60,136) -> (300,136) : u_R",
		"theme":  "light",
	})
	circRes, err := reg.Execute(context.Background(), "user", "", "diagram_render", openCircuitRaw)
	if err != nil || !circRes.OK || !strings.Contains(circRes.Artifacts[0].Content, "<polygon") {
		t.Fatalf("open-circuit render failed: err=%v res=%+v", err, circRes)
	}

	d2Raw, _ := json.Marshal(map[string]any{
		"engine": "d2",
		"code":   "direction: right\nr: 参考输入\npid: PID 控制器\nr -> pid",
		"theme":  "dark",
	})
	d2Res, err := reg.Execute(context.Background(), "user", "", "diagram_render", d2Raw)
	if err != nil || !d2Res.OK {
		t.Fatalf("d2 render failed: err=%v res=%+v", err, d2Res)
	}
	d2SVG := d2Res.Artifacts[0].Content
	if strings.HasPrefix(d2SVG, "<?xml") || !strings.Contains(d2SVG, `width="`) || !strings.Contains(d2SVG, `height="`) {
		t.Fatalf("d2 SVG missing explicit dimensions or still has xml declaration: %s", d2SVG[:min(240, len(d2SVG))])
	}
}

func TestV122RichLabelsTerminalsBodySizingAndVision(t *testing.T) {
	// 1. Markdown + LaTeX formatting inside SVG labels/titles across engineering engines
	richSVG, err := RenderEngineeringSVG("mechanics", `title: **RLC** 电路 $\omega_0 = \frac{1}{\sqrt{LC}}$
caption: 负载电压 $u_R = i_R \cdot R_1$ 与 `+"`PWM_1`"+`
terminal (60,120) : $a$ | tl,ldist=16
rbox (80,120) -> (260,120) : $R_1$ | pos=0.35,body=44,ldist=26
inductor (260,120) -> (420,120) : L_2`, "light")
	if err != nil {
		t.Fatalf("RenderEngineeringSVG mechanics failed: %v", err)
	}
	if !strings.Contains(richSVG, `font-weight="bold"`) || !strings.Contains(richSVG, "ω") || !strings.Contains(richSVG, `baseline-shift="sub"`) {
		t.Fatalf("expected rich MD+LaTeX tspans in mechanics SVG, got: %s", richSVG)
	}
	// Terminal tl offset places text to the left of x=60 (x < 60, text-anchor="end")
	if !strings.Contains(richSVG, `text-anchor="end"`) {
		t.Fatalf("expected terminal tl direction anchor=end in SVG: %s", richSVG)
	}
	// Body position shift: rbox center at 80 + (260-80)*0.35 = 143.0, ldist=26 => y = 120-26 = 94.0
	if !strings.Contains(richSVG, `x="143.0" y="94.0"`) {
		t.Fatalf("expected shifted rbox label at (143.0, 94.0), got: %s", richSVG)
	}
	// Default label distance (15px) on leaded element without ldist flag: y = 120 - 15 = 105.0
	if !strings.Contains(richSVG, `x="340.0" y="105.0"`) {
		t.Fatalf("expected default 15px label distance on inductor (340.0, 105.0), got: %s", richSVG)
	}

	// 2. Direct multimodal Vision image_to_diagram test (image_url content sent directly without invoking worker)
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)
	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	var sawImageURL bool
	mockVisionAPI := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		msgs, _ := body["messages"].([]any)
		for _, m := range msgs {
			mm, _ := m.(map[string]any)
			if arr, ok := mm["content"].([]any); ok {
				for _, part := range arr {
					pm, _ := part.(map[string]any)
					if pm["type"] == "image_url" {
						sawImageURL = true
					}
				}
			}
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{
					"message": map[string]any{
						"content": `{"engine":"mechanics","title":"识别电路","code":"terminal (60,100) : a | left\nrbox (60,100) -> (240,100) : R_1\nterminal (240,100) : b | right"}`,
					},
				},
			},
		})
	}))
	defer mockVisionAPI.Close()

	mockDeadWorker := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Fatalf("worker /image_to_diagram should NOT be called when multimodal vision succeeds!")
	}))
	defer mockDeadWorker.Close()

	reg := NewRegistry(store)
	pyWorker := NewPyWorker(cfg)
	pyWorker.baseURL = mockDeadWorker.URL
	diag := NewDiagramTool(cfg, pyWorker)
	imgDiag := NewImageToDiagramTool(cfg, pyWorker, diag)
	reg.Register(diag, 4)
	reg.Register(imgDiag, 4)

	pngB64 := base64.StdEncoding.EncodeToString([]byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"))
	rawVisionParams, _ := json.Marshal(map[string]any{
		"file_base64":   pngB64,
		"filename":      "vision.png",
		"target_engine": "auto",
		"use_llm":       true,
		"llm": map[string]any{
			"base_url": mockVisionAPI.URL,
			"api_key":  "sk-vision-test-1234",
			"model":    "gpt-4o",
		},
	})
	vRes, err := reg.Execute(context.Background(), "user", "", "image_to_diagram", rawVisionParams)
	if err != nil {
		t.Fatalf("direct vision image_to_diagram failed: %v", err)
	}
	if !sawImageURL {
		t.Fatalf("expected direct multimodal image_url payload sent to vision API")
	}
	if vRes.Data["vision_direct"] != true || vRes.Data["engine"] != "mechanics" {
		t.Fatalf("unexpected vision result data: %+v", vRes.Data)
	}
}

func TestModelSupportsVisionAndOpampGBRect(t *testing.T) {
	if !ModelSupportsVision("gpt-4o") || !ModelSupportsVision("gemini-2.5-flash") ||
		!ModelSupportsVision("claude-sonnet-4-6") || !ModelSupportsVision("Qwen/Qwen2.5-VL-72B-Instruct") ||
		!ModelSupportsVision("glm-4.5v") {
		t.Fatalf("expected multimodal vision models to be detected")
	}
	if ModelSupportsVision("deepseek-chat") || ModelSupportsVision("deepseek-reasoner") ||
		ModelSupportsVision("o1-mini") || ModelSupportsVision("qwen2.5:7b") {
		t.Fatalf("expected text-only models to return false for ModelSupportsVision")
	}

	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)
	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	reg := NewRegistry(store)
	pyWorker := NewPyWorker(cfg)
	diag := NewDiagramTool(cfg, pyWorker)
	reg.Register(diag, 2)

	res, err := reg.Execute(context.Background(), "user", "", "diagram_render", json.RawMessage(`{"engine":"mechanics","code":"opamp (193,105)"}`))
	if err != nil {
		t.Fatalf("opamp render failed: %v", err)
	}
	svg := res.Artifacts[0].Content
	if !strings.Contains(svg, `<rect `) || !strings.Contains(svg, `width="56" height="60"`) || !strings.Contains(svg, "∞") || !strings.Contains(svg, "−") {
		t.Fatalf("expected GB rectangular opamp with infinity/triangle/polarity, got:\n%s", svg)
	}
}

func TestV126PointsGeologyAndDraw(t *testing.T) {
	// 1. 3D plot with annotated points (both explicit z and surface-evaluated z)
	svg3d, err := RenderEngineeringSVG("plot3d", `{
		"kind":"3d",
		"title":"3D Points Test",
		"expr":"sin(sqrt(x**2 + y**2))",
		"xlim":[-5,5],
		"ylim":[-5,5],
		"points":[{"x":0,"y":0,"label":"Origin"},{"x":1.5,"y":0,"z":1.2,"label":"Peak"}]
	}`, "light")
	if err != nil {
		t.Fatalf("plot3d render failed: %v", err)
	}
	if !strings.Contains(svg3d, "Origin") || !strings.Contains(svg3d, "Peak") {
		t.Fatalf("expected annotated points Origin and Peak in plot3d SVG, got: %s", svg3d)
	}

	// 2. Geology engine: basemap, lithology strata, faults, markers, legend, custom map image
	geoSVG, err := RenderEngineeringSVG("geology", `title: 地质构造图测试
canvas 680 420
map_base china_tectonic (40,30) 400 280 : 华北板块 | lon0=100,span_lon=25,lat0=30,span_lat=15
strata_rect (60,330) 140 50 : 砂岩层 | litho=sandstone,color=#fde68a
map_poly (220,330), (360,330), (350,380), (210,380) : 灰岩 | litho=limestone
geoline normal_fault (110,120), (300,190) : F1 正断层 | side=right
geoline thrust (140,210), (290,250) : F2 逆冲
geoline unconformity (80,90), (260,90) : 不整合
map_marker strike_dip (200,145) : 产状 | strike=45,dip=30
map_marker beachball (250,145) : M6.5 | strike=30
map_marker volcano (310,140) : 火山
compass (420,60) 20 : N
scalebar (40,315) 100 : 100 km
legend (480,40) 160 140 : 图例 | items=砂岩:sandstone:#fde68a;正断层:normal_fault:#dc2626`, "light")
	if err != nil {
		t.Fatalf("geology render failed: %v", err)
	}
	for _, want := range []string{`<pattern `, `clipPath`, `F1 正断层`, `图例`, `100 km`} {
		if !strings.Contains(geoSVG, want) {
			t.Fatalf("expected %q in geology SVG", want)
		}
	}

	// 3. Draw (Windows Paint style) engine: freehand pen, line, arrow, shapes, text
	drawSVG, err := RenderEngineeringSVG("draw", `title: Paint Sketch
canvas 640 400
pen (20,20), (60,40), (110,30) | stroke=#ef4444,sw=3
rect (40,80) 140 80 : Box | stroke=#0284c7,fill=#e0f2fe,sw=2,round=8
ellipse (280,120) 50 35 | fill=#fef3c7,stroke=#d97706
arrow (180,120) -> (230,120) | stroke=#111827,both
triangle (40,210) 90 70 | fill=#ede9fe,stroke=#7c3aed
diamond (180,210) 90 70 | fill=#dcfce7,stroke=#16a34a
star (360,245) 36 | fill=#fde047,stroke=#ca8a04
text (40,330) : $a^2 + b^2 = c^2$ | color=#111827,fs=16,bold`, "light")
	if err != nil {
		t.Fatalf("draw render failed: %v", err)
	}
	for _, want := range []string{`<path `, `<rect `, `<ellipse `, `<polygon `, `Box`} {
		if !strings.Contains(drawSVG, want) {
			t.Fatalf("expected %q in draw SVG", want)
		}
	}
}
