package tools

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"logos-server/internal/config"
)

func TestDocConverterPreservesUnsuitableImages(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	_, uploadsDir, _ := cfg.UserDirs("u1")
	srcPath := filepath.Join(uploadsDir, "sample.docx")
	if err := os.WriteFile(srcPath, []byte("mock"), 0o644); err != nil {
		t.Fatalf("write mock docx: %v", err)
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/health":
			_, _ = w.Write([]byte(`{"ok":true}`))
		case "/convert":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ok":          true,
				"engine_used": "python-docx",
				"markdown":    "# 测试文档\n\n<!--LOGOS_FIG:fig_diag-->\n\n<!--LOGOS_FIG:fig_photo-->\n\n<!--LOGOS_FIG:fig_legacy-->",
				"extracted_figures": []map[string]any{
					{
						"id":                 "fig_diag",
						"placeholder":        "<!--LOGOS_FIG:fig_diag-->",
						"image_url":          "/artifacts/u1/fig_diag.png",
						"is_diagram":         true,
						"diagram_suitable":   true,
						"diagram_confidence": 0.86,
						"image_decision":     "convert_diagram",
						"suggested_engine":   "mermaid",
						"draft_dsl":          "flowchart LR\n    A[\"输入\"] --> B[\"输出\"]",
					},
					{
						"id":                  "fig_photo",
						"placeholder":         "<!--LOGOS_FIG:fig_photo-->",
						"image_url":           "/artifacts/u1/fig_photo.png",
						"is_diagram":          false,
						"diagram_suitable":    false,
						"diagram_confidence":  0.16,
						"diagram_skip_reason": "color_rich_image_or_photo",
						"image_decision":      "preserve_original",
						"suggested_engine":    "mermaid",
						"draft_dsl":           "flowchart LR\n    X[\"假流程\"] --> Y[\"错误转换\"]",
					},
					{
						"id":                 "fig_legacy",
						"placeholder":        "<!--LOGOS_FIG:fig_legacy-->",
						"image_url":          "/artifacts/u1/fig_legacy.png",
						"is_diagram":         true,
						"diagram_suitable":   true,
						"diagram_confidence": 0.42, // below threshold -> must preserve!
						"suggested_engine":   "mermaid",
						"draft_dsl":          "flowchart LR\n    L1[\"低置信\"] --> L2[\"保留\"]",
					},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	pyWorker := NewPyWorker(cfg)
	pyWorker.baseURL = srv.URL
	diag := NewDiagramTool(cfg, pyWorker)
	conv := NewDocConverterTool(cfg, pyWorker, nil, diag)

	raw, _ := json.Marshal(map[string]any{
		"file_path":        srcPath,
		"mode":             "auto",
		"convert_diagrams": true,
	})
	res, err := conv.Execute(context.Background(), "user", raw)
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}
	if !res.OK {
		t.Fatalf("expected OK result, got %+v", res)
	}
	md := res.MarkdownSnippet
	if !strings.Contains(md, "```mermaid") || !strings.Contains(md, "输入") {
		t.Fatalf("expected suitable diagram converted to mermaid block, got:\n%s", md)
	}
	if strings.Contains(md, "假流程") || !strings.Contains(md, "![提取图像](/artifacts/u1/fig_photo.png)") {
		t.Fatalf("expected unsuitable photo preserved verbatim, got:\n%s", md)
	}
	if strings.Contains(md, "低置信") || !strings.Contains(md, "![提取图像](/artifacts/u1/fig_legacy.png)") {
		t.Fatalf("expected low-confidence figure preserved verbatim, got:\n%s", md)
	}
	if got, _ := res.Data["diagram_converted_count"].(int); got != 1 {
		t.Fatalf("expected diagram_converted_count=1, got %#v", res.Data["diagram_converted_count"])
	}
	if got, _ := res.Data["preserved_image_count"].(int); got != 2 {
		t.Fatalf("expected preserved_image_count=2, got %#v", res.Data["preserved_image_count"])
	}
	if !strings.Contains(res.Summary, "转绘图 1 处") || !strings.Contains(res.Summary, "原样保留 2 处") {
		t.Fatalf("unexpected summary: %s", res.Summary)
	}
}
