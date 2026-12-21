package tools

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/locks"
	"logos-server/internal/storage"
)

type DocConverterTool struct {
	cfg      *config.Config
	worker   *PyWorker
	exporter *PDFExporter
	diag     *DiagramTool
	reg      *Registry
	lockMgr  *locks.Manager
	objStore storage.Store
}

func (t *DocConverterTool) SetObjectStore(st storage.Store) {
	t.objStore = st
}

func NewDocConverterTool(cfg *config.Config, worker *PyWorker, exporter *PDFExporter, diag *DiagramTool) *DocConverterTool {
	return &DocConverterTool{cfg: cfg, worker: worker, exporter: exporter, diag: diag}
}

func (t *DocConverterTool) SetRegistry(r *Registry) {
	t.reg = r
}

func (t *DocConverterTool) SetLockManager(lm *locks.Manager) {
	t.lockMgr = lm
}

func (t *DocConverterTool) engineFlagsMap() map[string]bool {
	ids := []string{"pymupdf4llm", "rapidocr", "pix2text", "rapid_latex_ocr", "docx_omml", "libreoffice_doc", "office_pptx_xlsx"}
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = t.reg == nil || t.reg.IsEngineEnabled(id)
	}
	return out
}

func (t *DocConverterTool) ID() string   { return "doc_convert" }
func (t *DocConverterTool) Name() string { return "Document Converter" }
func (t *DocConverterTool) ZhName() string {
	return "文档转换器"
}
func (t *DocConverterTool) Category() string { return "document" }
func (t *DocConverterTool) Description() string {
	return "双向文档转换工具：1) 导入转换：将图像（PNG/JPG/WEBP）、PDF、Word（DOC/DOCX）、PowerPoint（PPT/PPTX）及 Excel（XLS/XLSX）免费本地转换为含 LaTeX 公式与标准表格的 Logos 格式 Markdown；2) 导出 PDF：将 Markdown + LaTeX + 内嵌绘图导出为高质量排版 PDF（设置 mode=\"export_pdf\" 并传入 markdown_content 或 file_path）。"
}

func (t *DocConverterTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"file_path": map[string]any{
				"type":        "string",
				"description": "已上传文件或本地文档路径（支持 png/jpg/webp/bmp/pdf/doc/docx/ppt/pptx/xls/xlsx/md）",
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
				"default":     120,
				"description": "PDF 默认最大转换页数（指定 page_range 时按所选页码区间全量转换）",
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
	return t.ExecuteWithProgress(ctx, caller, raw, nil)
}

func (t *DocConverterTool) ExecuteProgress(
	ctx context.Context,
	caller string,
	raw json.RawMessage,
	onProgress ProgressFunc,
) (*Result, error) {
	return t.ExecuteWithProgress(ctx, caller, raw, func(processedPages, totalPages int, stage string) {
		if onProgress == nil {
			return
		}
		pct := -1
		if totalPages > 0 {
			pct = (processedPages * 100) / totalPages
			if pct > 99 && stage != "转换完成" && stage != "PDF 导出完成" {
				pct = 99
			}
			if pct > 100 {
				pct = 100
			}
		}
		onProgress(ProgressUpdate{
			Percent:   pct,
			Processed: int64(processedPages),
			Total:     int64(totalPages),
			Stage:     stage,
		})
	})
}

func (t *DocConverterTool) ExecuteWithProgress(
	ctx context.Context,
	caller string,
	raw json.RawMessage,
	onProgress func(processedPages, totalPages int, stage string),
) (*Result, error) {
	var p convertParams
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("invalid parameters: %w", err)
	}
	if p.Mode == "" {
		p.Mode = "auto"
	}
	if p.MaxPages <= 0 {
		p.MaxPages = 120
	}

	if p.Mode == "export_pdf" {
		if t.reg != nil && !t.reg.IsEngineEnabled("pdf_export") {
			return nil, fmt.Errorf("Markdown+LaTeX PDF 导出引擎已被管理员在 Holos 停用")
		}
		if onProgress != nil {
			onProgress(0, 1, "正在排版生成 PDF...")
		}
		md := strings.TrimSpace(p.MarkdownContent)
		if md == "" && p.FilePath != "" {
			mdPath := ResolveTenantFilePath(t.cfg, nil, auth.UserIDFromContext(ctx), "", p.FilePath)
			if mdPath == "" {
				mdPath = p.FilePath
			}
			if rawBytes, err := os.ReadFile(mdPath); err == nil {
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
		if onProgress != nil {
			onProgress(1, 1, "PDF 导出完成")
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
	cleanupTmp := ""
	defer func() {
		if cleanupTmp != "" {
			_ = os.Remove(cleanupTmp)
		}
	}()
	if strings.HasPrefix(targetPath, "oss://") && t.objStore != nil && t.objStore.Enabled() {
		key := strings.TrimPrefix(targetPath, "oss://")
		base := filepath.Base(key)
		tmpF, cErr := os.CreateTemp("", "logos_conv_*"+filepath.Ext(base))
		if cErr != nil {
			return nil, cErr
		}
		tmpPath := tmpF.Name()
		_ = tmpF.Close()
		if gErr := t.objStore.GetToFile(ctx, key, tmpPath); gErr != nil {
			_ = os.Remove(tmpPath)
			return nil, fmt.Errorf("从对象存储读取待转换文件失败: %w", gErr)
		}
		cleanupTmp = tmpPath
		targetPath = tmpPath
	} else if targetPath == "" && p.FileBase64 != "" {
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

	// Resolve relative, URL, or session-matched paths inside tenant directories safely
	if targetPath != "" {
		if resolved := ResolveTenantFilePath(t.cfg, nil, ownerID, "", targetPath); resolved != "" {
			targetPath = resolved
		} else if !filepath.IsAbs(targetPath) {
			cand := filepath.Join(uploadsDir, filepath.Base(targetPath))
			if _, err := os.Stat(cand); err == nil {
				targetPath = cand
			}
		}
	}

	if targetPath == "" {
		return nil, fmt.Errorf("必须提供 file_path 或上传文件")
	}
	if t.lockMgr != nil {
		if err := t.lockMgr.CheckUserFSPathUnlocked(uploadsDir, artifactsDir, ownerID, targetPath); err != nil {
			return nil, err
		}
	}

	convertDiags := p.ConvertDiagrams == nil || *p.ConvertDiagrams
	ext := strings.ToLower(filepath.Ext(targetPath))

	var (
		out         map[string]any
		md          string
		engineUsed  string
		eqsAccum    []any
		allFigures  []any
		totalPages  int
		selPages    []any
	)

	if ext == ".pdf" {
		if onProgress != nil {
			onProgress(0, 1, "正在读取 PDF 目录与页数信息...")
		}
		info, infoErr := t.worker.PostJSON(ctx, "/pdf_info", map[string]any{
			"file_path":  targetPath,
			"max_pages":  p.MaxPages,
			"page_range": strings.TrimSpace(p.PageRange),
		})
		var selectedIdx []int
		if infoErr == nil && info != nil {
			if tp, ok := info["total_pages"].(float64); ok {
				totalPages = int(tp)
			}
			if rawIdx, ok := info["selected_indices"].([]any); ok {
				for _, v := range rawIdx {
					if fv, ok := v.(float64); ok {
						selectedIdx = append(selectedIdx, int(fv))
					}
				}
			}
		}

		scannedPages := 0
		if sc, ok := info["scanned_pages"].(float64); ok {
			scannedPages = int(sc)
		}

		// Process multi-page PDFs in bounded batches so neither PyWorker memory nor single-RPC time overflows
		if len(selectedIdx) > 0 {
			batchSize := 10
			if strings.EqualFold(p.Mode, "ocr_all") || strings.EqualFold(p.Mode, "fast_ocr") || scannedPages > 0 {
				batchSize = 4
			}
			var mdSections []string
			var engines []string
			seenEngine := map[string]bool{}
			doneCount := 0
			totalSel := len(selectedIdx)

			for start := 0; start < totalSel; start += batchSize {
				if err := ctx.Err(); err != nil {
					return nil, err
				}
				end := start + batchSize
				if end > totalSel {
					end = totalSel
				}
				batch := selectedIdx[start:end]
				if onProgress != nil {
					stageHint := "正在转换"
					if strings.EqualFold(p.Mode, "ocr_all") || strings.EqualFold(p.Mode, "fast_ocr") || scannedPages > 0 {
						stageHint = "正在 OCR 识别"
					}
					onProgress(doneCount, totalSel, fmt.Sprintf("%s第 %d - %d 页（共 %d 页）...", stageHint, batch[0]+1, batch[len(batch)-1]+1, totalSel))
				}
				batchOut, bErr := t.worker.PostJSON(ctx, "/convert", map[string]any{
					"file_path":         targetPath,
					"mode":              p.Mode,
					"max_pages":         p.MaxPages,
					"page_range":        strings.TrimSpace(p.PageRange),
					"page_indices":      batch,
					"assets_dir":        artifactsDir,
					"assets_url_prefix": artPrefix,
					"engine_flags":      t.engineFlagsMap(),
				})
				if bErr != nil {
					return nil, bErr
				}
				bmd, _ := batchOut["markdown"].(string)
				if strings.TrimSpace(bmd) != "" {
					mdSections = append(mdSections, bmd)
				}
				if eng, _ := batchOut["engine_used"].(string); eng != "" && !seenEngine[eng] {
					seenEngine[eng] = true
					engines = append(engines, eng)
				}
				if beqs, ok := batchOut["equations"].([]any); ok {
					eqsAccum = append(eqsAccum, beqs...)
				}
				if bfigs, ok := batchOut["extracted_figures"].([]any); ok {
					allFigures = append(allFigures, bfigs...)
				}
				if bsel, ok := batchOut["selected_pages"].([]any); ok {
					selPages = append(selPages, bsel...)
				}
				doneCount = end
				if onProgress != nil {
					onProgress(doneCount, totalSel, fmt.Sprintf("已完成 %d / %d 页", doneCount, totalSel))
				}
			}

			md = strings.Join(mdSections, "\n\n---\n\n")
			if totalPages > totalSel && strings.TrimSpace(p.PageRange) == "" {
				md += fmt.Sprintf("\n\n> *[已默认转换前 %d / %d 页；如需继续转换后续章节，请在页码区间填写如 \"%d-%d\"]*", totalSel, totalPages, totalSel+1, min(totalPages, totalSel+120))
			}
			engineUsed = strings.Join(engines, " / ")
			if engineUsed == "" {
				engineUsed = "PyMuPDF4LLM Batched"
			}
			out = map[string]any{
				"markdown":          md,
				"equations":         eqsAccum,
				"extracted_figures": allFigures,
				"engine_used":       engineUsed,
				"pages":             totalPages,
				"selected_pages":    selPages,
			}
		}
	}

	if out == nil {
		if onProgress != nil {
			onProgress(0, 1, "正在解析与转换文档内容...")
		}
		var err error
		out, err = t.worker.PostJSON(ctx, "/convert", map[string]any{
			"file_path":         targetPath,
			"mode":              p.Mode,
			"max_pages":         p.MaxPages,
			"page_range":        strings.TrimSpace(p.PageRange),
			"assets_dir":        artifactsDir,
			"assets_url_prefix": artPrefix,
			"engine_flags":      t.engineFlagsMap(),
		})
		if err != nil {
			return nil, err
		}
		md, _ = out["markdown"].(string)
		engineUsed, _ = out["engine_used"].(string)
		if eqs, ok := out["equations"].([]any); ok {
			eqsAccum = eqs
		}
		if figs, ok := out["extracted_figures"].([]any); ok {
			allFigures = figs
		}
		if tp, ok := out["pages"].(float64); ok {
			totalPages = int(tp)
		}
	}

	eqCount := len(eqsAccum)

	// Link converted embedded images with diagram_render when vector DSL is extracted
	diagCount := 0
	figCount := 0
	if len(allFigures) > 0 {
		if onProgress != nil {
			onProgress(len(selPages), max(1, len(selPages)), fmt.Sprintf("正在联动还原 %d 处文档插图...", len(allFigures)))
		}
		for _, rf := range allFigures {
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
	out["source_path"] = targetPath

	// Collect durable intermediate artifact files (e.g., extracted figures) and persist converted Markdown output file.
	var intermediatePaths []string
	seenInter := map[string]bool{}
	for _, rf := range allFigures {
		fm, ok := rf.(map[string]any)
		if !ok {
			continue
		}
		if imgURL, _ := fm["image_url"].(string); imgURL != "" {
			if resolved := ResolveTenantFilePath(t.cfg, nil, ownerID, "", imgURL); resolved != "" && !seenInter[resolved] {
				seenInter[resolved] = true
				intermediatePaths = append(intermediatePaths, resolved)
			}
		}
	}
	if len(intermediatePaths) > 0 {
		out["intermediate_paths"] = intermediatePaths
	}

	artifacts := []Artifact{
		{
			Type:     "markdown",
			Title:    filepath.Base(targetPath) + ".md",
			MimeType: "text/markdown",
			Content:  md,
		},
	}

	if strings.TrimSpace(md) != "" && artifactsDir != "" {
		_ = os.MkdirAll(artifactsDir, 0o755)
		baseStem := strings.TrimSuffix(filepath.Base(targetPath), filepath.Ext(targetPath))
		if baseStem == "" {
			baseStem = "converted"
		}
		outMdName := fmt.Sprintf("%s_%s.md", baseStem, uuid.NewString()[:8])
		outMdPath := filepath.Join(artifactsDir, outMdName)
		outMdURL := BuildArtifactURL(ownerID, outMdName)
		savedOK := false
		if t.objStore != nil && t.objStore.Enabled() {
			var key string
			if ownerID != "" {
				key = t.objStore.Key("users", ownerID, "artifacts", outMdName)
			} else {
				key = t.objStore.Key("artifacts", outMdName)
			}
			if pErr := t.objStore.Put(ctx, key, []byte(md), "text/markdown; charset=utf-8"); pErr == nil {
				outMdPath = "oss://" + key
				savedOK = true
			}
		} else if wErr := os.WriteFile(outMdPath, []byte(md), 0o644); wErr == nil {
			savedOK = true
		}
		if savedOK {
			out["markdown_path"] = outMdPath
			out["markdown_url"] = outMdURL
			artifacts = append(artifacts, Artifact{
				Type:     "url",
				Title:    outMdName,
				URL:      outMdURL,
				MimeType: "text/markdown",
			})
		}
	}

	if onProgress != nil {
		pTotal := max(1, len(selPages))
		onProgress(pTotal, pTotal, "转换完成")
	}
	return &Result{
		OK:              true,
		Summary:         summary,
		MarkdownSnippet: md,
		Artifacts:       artifacts,
		Data:            out,
	}, nil
}
