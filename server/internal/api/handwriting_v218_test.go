package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"logos-server/internal/auth"
	"logos-server/internal/tools"
)

func TestAutoTypesetNeverWrapsEscapesOrJSON(t *testing.T) {
	// Must NEVER wrap \ncanvas, \narrow, \ntext, \npolyline, \nline, \name, \node, \new, \test
	raw := `literal \ncanvas 640 420 \narrow (80,340) -> (80,50) \ntext (42,368) \nline (265,125) \name \node C:\new\test.txt`
	out := autoTypesetMarkdown(raw)
	if strings.Contains(out, "$") {
		t.Fatalf("expected zero $ wrapping on escape sequences/paths, got: %s", out)
	}

	// Raw truncated JSON envelope must be returned untouched by autoTypesetMarkdown (blocked upstream)
	rawJSON := "{\n  \"kind\": \"diagram\",\n  \"text\": \"```draw\\ncanvas 640 420"
	if !looksLikeRawJSONEnvelope(rawJSON) {
		t.Fatalf("expected looksLikeRawJSONEnvelope=true for truncated JSON")
	}
	outJSON := autoTypesetMarkdown(rawJSON)
	if strings.Contains(outJSON, "$") {
		t.Fatalf("autoTypesetMarkdown must not inject $ into JSON envelope, got: %s", outJSON)
	}

	// Genuine inline LaTeX commands in Chinese prose MUST be wrapped cleanly as $...$
	prose := `根据公式 \frac{a}{b} 与角度 \alpha 计算结果`
	outProse := autoTypesetMarkdown(prose)
	if !strings.Contains(outProse, `$\frac{a}{b}$`) || !strings.Contains(outProse, `$\alpha$`) {
		t.Fatalf("expected inline LaTeX wrapped cleanly, got: %s", outProse)
	}
}

func TestExtractPartialDiagramFromTruncatedJSON(t *testing.T) {
	// Exact shape from the user's v2.1.7 screenshot
	truncated := "{\n  \"kind\": \"diagram\",\n  \"text\": \"```draw\\ncanvas 640 420\\n# 坐标轴\\narrow (80,340) -> (80,50) : y\\narrow (80,340) -> (590,340) : x\\ntext (42,368) : O\\n# 拱形曲线\\npolyline (80,340) (120,250) (385,340)\\n# 直线 l\\nline (80,340) -> (385,90)\\nline ("
	eng, code, ok := extractPartialDiagramCode(truncated)
	if !ok || eng != "draw" {
		t.Fatalf("expected draw partial recovery, got ok=%v eng=%q code=%q", ok, eng, code)
	}
	if !strings.Contains(code, "canvas 640 420") || !strings.Contains(code, "arrow (80,340) -> (80,50) : y") {
		t.Fatalf("expected decoded newlines and commands, got:\n%s", code)
	}
	if strings.Contains(code, `\n`) {
		t.Fatalf("escaped \\n should have been decoded into real newlines, got: %q", code)
	}
}

func TestDrawDiagramWithDashedAndPenRendersValidSVG(t *testing.T) {
	code := strings.Join([]string{
		"canvas 640 420",
		"arrow (80,340) -> (80,50) : y",
		"arrow (80,340) -> (590,340) : x",
		"text (56,362) : O",
		"pen (80,340), (140,210), (265,122), (345,190), (385,340) | stroke=#1e293b,sw=2.5",
		"line (80,340) -> (400,90) | stroke=#2563eb,sw=2",
		"text (408,92) : l",
		"circle (265,122) 4 | fill=#1e293b",
		"text (262,108) : A | bold",
		"line (265,122) -> (265,340) | dashed,stroke=#64748b,sw=1.5",
	}, "\n")
	svg, err := tools.RenderEngineeringSVG("draw", code, "light")
	if err != nil {
		t.Fatalf("RenderEngineeringSVG(draw) failed: %v", err)
	}
	if !strings.Contains(svg, "<svg") || !strings.Contains(svg, "stroke-dasharray") {
		t.Fatalf("expected valid SVG with dashed vertical line, got:\n%s", svg)
	}
	if !validateDiagramRenderable("draw", code) {
		t.Fatalf("validateDiagramRenderable(draw) returned false")
	}
}

func TestVisionHandwritingTruncationAutoContinuesToValidDraw(t *testing.T) {
	var calls int32
	mockLLM := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := atomic.AddInt32(&calls, 1)
		w.Header().Set("Content-Type", "application/json")
		if n == 1 {
			// Replay exact truncated JSON response with finish_reason="length"
			trunc := "{\n  \"kind\": \"diagram\",\n  \"text\": \"```draw\\ncanvas 640 420\\narrow (80,340) -> (80,50) : y\\narrow (80,340) -> (590,340) : x\\ntext (56,362) : O\\npen (80,340), (265,122), (385,340)\\nline (80,340) -> (385,90)\\nline ("
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{{
					"finish_reason": "length",
					"message":       map[string]any{"role": "assistant", "content": trunc},
				}},
			})
			return
		}
		// Continuation returns remaining lines + closing fence
		tail := "text (400,90) : l\ntext (262,108) : A\nline (265,122) -> (265,340) | dashed\n```"
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{
				"finish_reason": "stop",
				"message":       map[string]any{"role": "assistant", "content": tail},
			}},
		})
	}))
	defer mockLLM.Close()

	srv := &Server{}
	llm := auth.ResolvedLLM{
		BaseURL: mockLLM.URL,
		APIKey:  "test-key",
		Model:   "gemini-2.5-flash",
	}
	res, err := srv.tryVisionDiagramSpecPass(context.Background(), "u1", llm, false, "data:image/png;base64,AA==", "")
	if err != nil || res == nil {
		t.Fatalf("expected auto-continuation to succeed, got res=%+v err=%v", res, err)
	}
	if calls != 2 {
		t.Fatalf("expected exactly 2 Vision calls (initial + continuation), got %d", calls)
	}
	if res.Kind != "diagram" || !strings.HasPrefix(res.Markdown, "```draw\n") || !strings.HasSuffix(res.Markdown, "\n```") {
		t.Fatalf("expected closed ```draw block, got: %+v", res)
	}
	if looksLikeRawJSONEnvelope(res.Markdown) || looksLikeRawJSONEnvelope(res.Text) || strings.Contains(res.Markdown, "$") {
		t.Fatalf("must not leak JSON or stray $, got:\n%s", res.Markdown)
	}
	if !strings.Contains(res.Markdown, "line (265,122) -> (265,340) | dashed") {
		t.Fatalf("expected stitched dashed line in final diagram, got:\n%s", res.Markdown)
	}
	inner := stripCodeFenceWrapper(res.Markdown)
	if _, err := tools.RenderEngineeringSVG("draw", inner, "light"); err != nil {
		t.Fatalf("final stitched draw code failed to render: %v\n%s", err, inner)
	}
}

func TestHandleHandwritingVisionDirectAndMalformedJSONBlocked(t *testing.T) {
	// Verify malformed non-diagram JSON envelope triggers plain-markdown retry, never leaking JSON
	var calls int32
	mockLLM := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := atomic.AddInt32(&calls, 1)
		w.Header().Set("Content-Type", "application/json")
		if n == 1 {
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{{
					"finish_reason": "length",
					"message":       map[string]any{"role": "assistant", "content": "{\n  \"kind\": \"mixed\",\n  \"text\": \"第一节 函数的定义"},
				}},
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{
				"finish_reason": "stop",
				"message":       map[string]any{"role": "assistant", "content": "## 第一节 函数的定义\n\n设集合 D 非空，若对每个 x ∈ D..."},
			}},
		})
	}))
	defer mockLLM.Close()

	srv := &Server{}
	reqBody, _ := json.Marshal(map[string]any{
		"image_data_url": "data:image/png;base64,AA==",
		"mode":           "auto",
		"base_url":       mockLLM.URL,
		"api_key":        "test-key",
		"model":          "gemini-2.5-flash",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/tools/handwriting/recognize", bytes.NewReader(reqBody))
	llm := auth.ResolvedLLM{BaseURL: mockLLM.URL, APIKey: "test-key", Model: "gemini-2.5-flash"}
	// Call directly with resolved LLM through callHandwritingVisionChat retry path
	if _, _, err := srv.callHandwritingVisionChat(req.Context(), "u1", llm, false, "sys", "usr", "data:image/png;base64,AA=="); err != nil {
		t.Fatalf("call 1 failed: %v", err)
	}
	out2, finish2, err := srv.callHandwritingVisionChat(req.Context(), "u1", llm, false, "sys", "usr", "data:image/png;base64,AA==")
	if err != nil || finish2 != "stop" || !strings.Contains(out2, "函数的定义") || looksLikeRawJSONEnvelope(out2) {
		t.Fatalf("expected clean retry markdown, got out=%q finish=%q err=%v", out2, finish2, err)
	}
}
