package api

import (
	"strings"
	"testing"

	"logos-server/internal/tools"
)

func TestDetectDiagramFenceOrDSL(t *testing.T) {
	// Reject pure prose descriptions
	if _, _, ok := detectDiagramFenceOrDSL("图中画了两个方框和一个向右的箭头连接它们"); ok {
		t.Fatalf("expected prose description to be rejected as diagram")
	}
	if _, _, ok := detectDiagramFenceOrDSL("```mermaid\n这是一个流程图，包含开始和结束\n```"); ok {
		t.Fatalf("expected degenerate mermaid prose to be rejected")
	}
	// Accept valid mermaid
	if eng, fenced, ok := detectDiagramFenceOrDSL("flowchart LR\n  A[\"开始\"] --> B[\"结束\"]"); !ok || eng != "mermaid" || !strings.HasPrefix(fenced, "```mermaid") {
		t.Fatalf("expected unfenced mermaid DSL to be wrapped, got ok=%v eng=%q fenced=%q", ok, eng, fenced)
	}
	// Accept raw SVG
	if eng, fenced, ok := detectDiagramFenceOrDSL("<svg viewBox=\"0 0 100 100\"><circle cx=\"50\" cy=\"50\" r=\"20\"/></svg>"); !ok || eng != "svg" || !strings.HasPrefix(fenced, "```svg") {
		t.Fatalf("expected raw svg to be wrapped, got ok=%v eng=%q", ok, eng)
	}
	// Accept unfenced mechanics / geometry / draw DSL
	if eng, fenced, ok := detectDiagramFenceOrDSL("terminal (60,70) : a\nrbox (64,70) -> (200,70) : R_1"); !ok || eng != "mechanics" || !strings.HasPrefix(fenced, "```mechanics") {
		t.Fatalf("expected mechanics DSL to be detected, got ok=%v eng=%q", ok, eng)
	}
	if eng, _, ok := detectDiagramFenceOrDSL("grid 360 260\npoint A (50,200) : A\ntriangle A B C"); !ok || eng != "geometry" {
		t.Fatalf("expected geometry DSL to be detected, got ok=%v eng=%q", ok, eng)
	}
	if eng, _, ok := detectDiagramFenceOrDSL("canvas 640 400\nrect (40,40) 120 80\narrow (160,80) -> (280,80)"); !ok || eng != "draw" {
		t.Fatalf("expected draw DSL to be detected, got ok=%v eng=%q", ok, eng)
	}
}

func TestNormalizeHandwritingResultFormulasAndMixed(t *testing.T) {
	// Bare formula in auto mode -> wrapped $$...$$
	res := normalizeHandwritingResult(&handwritingRecognizeResult{
		OK:   true,
		Text: `\frac{a+b}{c} = x^2`,
		Kind: "text",
	}, "auto")
	if res.Kind != "formula" || !strings.HasPrefix(res.Markdown, "$$\n") || !strings.HasSuffix(res.Markdown, "\n$$") {
		t.Fatalf("expected bare LaTeX to promote to wrapped formula, got %+v", res)
	}
	if res.Text != `\frac{a+b}{c} = x^2` {
		t.Fatalf("expected pure inner LaTeX in text field, got %q", res.Text)
	}

	// Simple algebraic equation in formula mode -> wrapped $$...$$
	res2 := normalizeHandwritingResult(&handwritingRecognizeResult{
		OK:   true,
		Text: "2x + 3 = 7",
		Kind: "text",
	}, "formula")
	if res2.Kind != "formula" || res2.Markdown != "$$\n2x + 3 = 7\n$$" {
		t.Fatalf("expected simple equation to wrap in $$, got %+v", res2)
	}

	// Mixed Chinese notes + bare formula line + bullet normalization
	res3 := normalizeHandwritingResult(&handwritingRecognizeResult{
		OK:   true,
		Text: "牛顿第二定律\n• 物体加速度与合力成正比\nF = ma\n1、质量单位为 kg",
		Kind: "text",
	}, "auto")
	if !strings.Contains(res3.Markdown, "- 物体加速度与合力成正比") ||
		!strings.Contains(res3.Markdown, "$$\nF = ma\n$$") ||
		!strings.Contains(res3.Markdown, "1. 质量单位为 kg") {
		t.Fatalf("expected smart mixed typesetting, got:\n%s", res3.Markdown)
	}

	// Diagram mode sets both Text and Markdown to fenced block (never prose)
	res4 := normalizeHandwritingResult(&handwritingRecognizeResult{
		OK:       true,
		Text:     "这是方框图说明",
		Markdown: "```d2\na -> b: 信号\n```",
		Kind:     "diagram",
	}, "diagram")
	if res4.Kind != "diagram" || !strings.HasPrefix(res4.Text, "```d2") || !strings.HasPrefix(res4.Markdown, "```d2") {
		t.Fatalf("expected diagram text & markdown both fenced, got %+v", res4)
	}

	// Ordinary Chinese sentence must NOT become a formula
	res5 := normalizeHandwritingResult(&handwritingRecognizeResult{
		OK:   true,
		Text: "今天下午去图书馆复习线性代数",
		Kind: "text",
	}, "auto")
	if res5.Kind != "text" || strings.Contains(res5.Markdown, "$") {
		t.Fatalf("ordinary sentence must stay text, got %+v", res5)
	}
}

func TestExtractJSONAndTextOnlyDetection(t *testing.T) {
	raw := "识别结果如下：\n```json\n{\"engine\":\"mermaid\",\"title\":\"流程\",\"code\":\"flowchart LR\\nA-->B\"}\n```\n请查收。"
	extracted := tools.ExtractJSONObject(raw)
	if !strings.HasPrefix(extracted, "{") || !strings.HasSuffix(extracted, "}") || !strings.Contains(extracted, "mermaid") {
		t.Fatalf("unexpected ExtractJSONObject output: %q", extracted)
	}
	if !tools.IsKnownTextOnlyModel("deepseek-chat") {
		t.Fatalf("deepseek-chat should be flagged text-only")
	}
	if tools.IsKnownTextOnlyModel("deepseek-vl2") {
		t.Fatalf("deepseek-vl2 should NOT be flagged text-only")
	}
	if tools.IsKnownTextOnlyModel("gemini-2.5-flash") {
		t.Fatalf("gemini-2.5-flash should NOT be flagged text-only")
	}
}
