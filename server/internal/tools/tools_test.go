package tools

import (
	"context"
	"encoding/json"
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
