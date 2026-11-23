package tools

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"logos-server/internal/auth"
	"logos-server/internal/config"
)

type DocConverterTool struct {
	cfg      *config.Config
	worker   *PyWorker
	exporter *PDFExporter
	diag     *DiagramTool
}

func NewDocConverterTool(cfg *config.Config, worker *PyWorker, exporter *PDFExporter, diag *DiagramTool) *DocConverterTool {
	return &DocConverterTool{cfg: cfg, worker: worker, exporter: exporter, diag: diag}
}

func (t *DocConverterTool) ID() string   { return "doc_convert" }
func (t *DocConverterTool) Name() string { return "Document Converter" }
func (t *DocConverterTool) ZhName() string {
	return "文档转换器"
}
func (t *DocConverterTool) Category() string { return "document" }
func (t *DocConverterTool) Description() string {
	return "双向文档转换工具：1) 导入转换：将图像（PNG/JPG/WEBP）、PDF、Word（DOC/DOCX）免费本地转换为含 LaTeX 公式的 Markdown（集成 Pix2Text、RapidOCR、PyMuPDF4LLM、OMML2LaTeX）；2) 导出 PDF：将 Markdown + LaTeX + 内嵌绘图导出为高质量排版 PDF（设置 mode=\"export_pdf\" 并传入 markdown_content 或 file_path）。"
}

func (t *DocConverterTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"file_path": map[string]any{
				"type":        "string",
				"description": "已上传文件或本地文档路径（支持 png/jpg/webp/bmp/pdf/doc/docx/md）",
			},
			"file_base64": map[string]any{
				"type":        "string",
				"description": "可选：Base64 编码文件内容（若未提供 file_path）",
			},
			"filename": map[string]any{
				"type":        "string",
				"description": "配合 file_base64 使用的文件名（如 formula.png）",
			},
			"markdown_content": map[string]any{
				"type":        "string",
				"description": "当 mode=export_pdf 时，待导出为 PDF 的 Markdown + LaTeX 正文",
			},
			"title": map[string]any{
				"type":        "string",
				"description": "导出 PDF 时的文档标题",
			},
			"author": map[string]any{
				"type":        "string",
				"description": "导出 PDF 时的作者署名",
			},
			"mode": map[string]any{
				"type":        "string",
				"enum":        []string{"auto", "formula", "fast_ocr", "fast", "ocr_all", "export_pdf"},
				"default":     "auto",
				"description": "auto=智能图文公式混合识别; formula=纯公式截图转LaTeX; fast_ocr=RapidOCR纯文字高速识别; fast=PDF快速文本提取; ocr_all=PDF逐页OCR+公式识别; export_pdf=将Markdown+LaTeX导出为PDF",
			},
			"max_pages": map[string]any{
				"type":        "integer",
				"default":     30,
				"description": "PDF 最大转换页数",
			},
			"page_range": map[string]any{
				"type":        "string",
				"description": "可选：PDF 转换页面区间，如 \"1-5,8\" 或 \"3-\"",
			},
			"convert_diagrams": map[string]any{
				"type":        "boolean",
				"default":     true,
				"description": "是否自动识别文档内嵌图像并与科学绘图引擎联动转为矢量代码块",
			},
		},
	}
}

type convertParams struct {
	FilePath        string `json:"file_path"`
	FileBase64      string `json:"file_base64"`
	Filename        string `json:"filename"`
	MarkdownContent string `json:"markdown_content"`
	Title           string `json:"title"`
	Author          string `json:"author"`
	Mode            string `json:"mode"`
	MaxPages        int    `json:"max_pages"`
	PageRange       string `json:"page_range"`
	ConvertDiagrams *bool  `json:"convert_diagrams"`
}

func (t *DocConverterTool) Execute(ctx context.Context, caller string, raw json.RawMessage) (*Result, error) {
	var p convertParams
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("invalid parameters: %w", err)
	}
	if p.Mode == "" {
		p.Mode = "auto"
	}
	if p.MaxPages <= 0 {
		p.MaxPages = 30
	}

	if p.Mode == "export_pdf" {
		md := strings.TrimSpace(p.MarkdownContent)
		if md == "" && p.FilePath != "" {
			if rawBytes, err := os.ReadFile(p.FilePath); err == nil {
				md = string(rawBytes)
			}
		}
		if t.exporter == nil {
			return nil, fmt.Errorf("PDF 导出器未初始化")
		}
		outPath, pdfURL, err := t.exporter.Export(ctx, p.Title, p.Author, md)
		if err != nil {
			return nil, err
		}
		return &Result{
			OK:              true,
			Summary:         fmt.Sprintf("已导出 PDF：%s", filepath.Base(outPath)),
			MarkdownSnippet: fmt.Sprintf("[点击下载 PDF：%s](%s)", filepath.Base(outPath), pdfURL),
			Artifacts: []Artifact{
				{
					Type:     "url",
					Title:    filepath.Base(outPath),
					URL:      pdfURL,
					MimeType: "application/pdf",
				},
			},
			Data: map[string]any{
				"pdf_url":  pdfURL,
				"pdf_path": outPath,
			},
		}, nil
	}

	ownerID := auth.UserIDFromContext(ctx)
	_, uploadsDir, artifactsDir := t.cfg.UserDirs(ownerID)
	artPrefix := "/artifacts/"
	if ownerID != "" {
		artPrefix = "/artifacts/" + ownerID + "/"
	}

	targetPath := strings.TrimSpace(p.FilePath)
	if targetPath == "" && p.FileBase64 != "" {
		name := filepath.Base(p.Filename)
		if name == "" || name == "." {
			name = "upload.png"
		}
		rawB64 := p.FileBase64
		if idx := strings.Index(rawB64, ","); idx >= 0 {
			rawB64 = rawB64[idx+1:]
		}
		decoded, err := base64.StdEncoding.DecodeString(rawB64)
		if err != nil {
			return nil, fmt.Errorf("invalid base64 payload: %w", err)
		}
		targetPath = filepath.Join(uploadsDir, "b64_"+name)
		if err := os.WriteFile(targetPath, decoded, 0o644); err != nil {
			return nil, err
		}
	}

	// Resolve relative paths inside tenant uploads dir safely
	if targetPath != "" && !filepath.IsAbs(targetPath) {
		cand := filepath.Join(uploadsDir, filepath.Base(targetPath))
		if _, err := os.Stat(cand); err == nil {
			targetPath = cand
		}
	}

	if targetPath == "" {
		return nil, fmt.Errorf("必须提供 file_path 或上传文件")
	}

	out, err := t.worker.PostJSON(ctx, "/convert", map[string]any{
		"file_path":         targetPath,
		"mode":              p.Mode,
		"max_pages":         p.MaxPages,
		"page_range":        strings.TrimSpace(p.PageRange),
		"assets_dir":        artifactsDir,
		"assets_url_prefix": artPrefix,
	})
	if err != nil {
		return nil, err
	}

	md, _ := out["markdown"].(string)
	engineUsed, _ := out["engine_used"].(string)
	eqCount := 0
	if eqs, ok := out["equations"].([]any); ok {
		eqCount = len(eqs)
	}

	// #17 Link converted embedded images with diagram_render when vector DSL is extracted
	convertDiags := p.ConvertDiagrams == nil || *p.ConvertDiagrams
	diagCount := 0
	figCount := 0
	if rawFigs, ok := out["extracted_figures"].([]any); ok && len(rawFigs) > 0 {
		for _, rf := range rawFigs {
			fm, ok := rf.(map[string]any)
			if !ok {
				continue
			}
			figCount++
			ph, _ := fm["placeholder"].(string)
			imgURL, _ := fm["image_url"].(string)
			sugEngine, _ := fm["suggested_engine"].(string)
			draftDSL, _ := fm["draft_dsl"].(string)
			isDiag, _ := fm["is_diagram"].(bool)

			replacement := ""
			if convertDiags && isDiag && sugEngine != "" && draftDSL != "" && t.diag != nil {
				rawDiagParams, _ := json.Marshal(map[string]any{
					"engine": sugEngine,
					"code":   draftDSL,
					"theme":  "light",
				})
				if dRes, dErr := t.diag.Execute(ctx, caller, rawDiagParams); dErr == nil && dRes != nil && dRes.OK {
					replacement = fmt.Sprintf("```%s\n%s\n```", sugEngine, draftDSL)
					diagCount++
				}
			}
			if replacement == "" && imgURL != "" {
				replacement = fmt.Sprintf("![提取图像](%s)", imgURL)
			}
			if ph != "" {
				md = strings.ReplaceAll(md, ph, replacement)
			}
		}
	}

	summary := fmt.Sprintf("转换完成（引擎：%s，提取公式 %d 处，图像 %d 处 / 转绘图 %d 处，输出 %d 字符）", engineUsed, eqCount, figCount, diagCount, len([]rune(md)))
	out["markdown"] = md
	out["diagram_converted_count"] = diagCount
	out["figure_count"] = figCount
	return &Result{
		OK:              true,
		Summary:         summary,
		MarkdownSnippet: md,
		Artifacts: []Artifact{
			{
				Type:     "markdown",
				Title:    filepath.Base(targetPath) + ".md",
				MimeType: "text/markdown",
				Content:  md,
			},
		},
		Data: out,
	}, nil
}
