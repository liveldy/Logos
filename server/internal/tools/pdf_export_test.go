package tools

import (
	"context"
	"os"
	"strings"
	"testing"

	"logos-server/internal/config"
)

func TestPDFExportDiagramsAndPagination(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)
	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	exp := NewPDFExporter(cfg, nil, nil)

	md := strings.Join([]string{
		"# 科学绘图与长表格测试",
		"",
		"```svg title=\"内联矢量\"",
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60"><defs><marker id="arr"><path d="M0,0 L6,3 L0,6"/></marker></defs><script>alert(1)</script><rect x="5" y="5" width="110" height="50" onclick="bad()"/></svg>`,
		"```",
		"",
		"```mermaid title=\"流程图\"",
		"flowchart LR",
		"  A[输入] --> B[处理]",
		"  B --> C[输出]",
		"```",
		"",
		"```sfg caption=\"信号流图示例\"",
		"R -> E: 1",
		"E -> C: G(s)",
		"C -> E: -H(s)",
		"```",
	}, "\n")

	processed, diagMap, needClient := exp.preprocessMarkdownWithDiagrams(context.Background(), "", md)
	if !needClient {
		t.Fatalf("expected needClient=true for mermaid diagram")
	}
	if len(diagMap) != 3 {
		t.Fatalf("expected 3 tokenized diagrams, got %d (%v)", len(diagMap), diagMap)
	}
	if strings.Contains(processed, "flowchart LR") || strings.Contains(processed, "<script>") {
		t.Fatalf("expected diagrams tokenized away from raw markdown, got: %s", processed)
	}
	var sawInlineSVG, sawMermaidSlot, sawCircuitSVG bool
	for _, frag := range diagMap {
		if strings.Contains(frag, `内联矢量`) {
			sawInlineSVG = true
			if strings.Contains(frag, "<script") || strings.Contains(frag, "onclick=") {
				t.Fatalf("expected inline SVG sanitized, got: %s", frag)
			}
			if !strings.Contains(frag, `width="120" height="60"`) {
				t.Fatalf("expected missing SVG width/height injected from viewBox, got: %s", frag)
			}
		}
		if strings.Contains(frag, `class="pdf-diag-pending"`) && strings.Contains(frag, `data-lang="mermaid"`) {
			sawMermaidSlot = true
		}
		if strings.Contains(frag, `信号流图示例`) && strings.Contains(frag, "<svg") {
			sawCircuitSVG = true
		}
	}
	if !sawInlineSVG || !sawMermaidSlot || !sawCircuitSVG {
		t.Fatalf("missing expected diagram outputs: svg=%v mermaid=%v circuit=%v", sawInlineSVG, sawMermaidSlot, sawCircuitSVG)
	}

	// Verify table pagination CSS permits splitting across pages with repeating thead and indivisible rows
	if !strings.Contains(pdfCommonCSS, "break-inside: auto;") || strings.Contains(pdfCommonCSS, "table { border-collapse: collapse; width: 100%; margin: 10pt 0; font-size: 10pt; page-break-inside: avoid; }") {
		t.Fatalf("expected table CSS to allow page splitting")
	}
	if !strings.Contains(pdfCommonCSS, "thead { display: table-header-group; }") {
		t.Fatalf("expected repeating table header CSS")
	}
	if !strings.Contains(pdfCommonCSS, "tr { break-inside: avoid; page-break-inside: avoid; }") {
		t.Fatalf("expected row break protection CSS")
	}
	if !strings.Contains(pdfMarkdownHelperJS, "diagMap") {
		t.Fatalf("expected renderMdMath helper to expand tokenized diagrams")
	}

	// Smoke-test real PDF export end-to-end when a headless browser exists on this host
	if browser := findHeadlessBrowser(); browser != "" {
		var tb strings.Builder
		tb.WriteString("# PDF 端到端测试\n\n")
		tb.WriteString("```mermaid title=\"端到端流程\"\nflowchart LR\n  Start[开始] --> End[结束]\n```\n\n")
		tb.WriteString("| 序号 | 名称 | 说明 |\n| --- | --- | --- |\n")
		for i := 1; i <= 60; i++ {
			tb.WriteString("| " + string(rune('0'+(i%10))) + " | 示例条目 | 这是一段用于验证长表格跨页自动切分和重复表头的说明文字。 |\n")
		}
		outPath, _, err := exp.Export(context.Background(), "PDFTest", "Logos", tb.String())
		if err != nil {
			t.Fatalf("real Export failed: %v", err)
		}
		defer os.Remove(outPath)
		st, err := os.Stat(outPath)
		if err != nil || st.Size() < 10_000 {
			t.Fatalf("expected generated PDF > 10KB, err=%v size=%v", err, st)
		}
		if copyDir := os.Getenv("LOGOS_PDF_KEEP_PATH"); copyDir != "" {
			if raw, rErr := os.ReadFile(outPath); rErr == nil {
				_ = os.WriteFile(copyDir, raw, 0o644)
			}
		}
		t.Logf("generated PDF verified: %s (%d bytes)", outPath, st.Size())
	}
}
