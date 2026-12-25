package toolbox

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

// ToolSpec describes a core or decoupled optional workbench tool hosted by Logos.
type ToolSpec struct {
	ID              string   `json:"id"`
	Name            string   `json:"name"`
	NameEn          string   `json:"name_en"`
	Category        string   `json:"category"`
	Description     string   `json:"description"`
	DescriptionEn   string   `json:"description_en"`
	Version         string   `json:"version"`
	Preset          bool     `json:"preset"`
	Uninstallable   bool     `json:"uninstallable"`
	RequiresNetwork bool     `json:"requires_network,omitempty"`
	Dependencies    []string `json:"dependencies,omitempty"`
	EntryFile       string   `json:"entry_file,omitempty"`
	DocSlug         string   `json:"doc_slug,omitempty"`
	DocTitle        string   `json:"doc_title,omitempty"`
}

// ToolCatalogItem enriches ToolSpec with per-user install state and live package integrity metadata.
type ToolCatalogItem struct {
	ToolSpec
	Installed   bool   `json:"installed"`
	SizeBytes   int64  `json:"size_bytes"`
	Sha256      string `json:"sha256,omitempty"`
	EntryURL    string `json:"entry_url,omitempty"`
	DownloadURL string `json:"download_url,omitempty"`
	Available   bool   `json:"package_available"`
}

var allSpecs = []ToolSpec{
	// Core preset tools
	{
		ID:            "doc_convert",
		Name:          "文档转换器",
		NameEn:        "Doc Converter",
		Category:      "core",
		Description:   "PDF/Word/PPT/Excel/网页转 Markdown，支持 OCR 与公式/绘图识别及 PDF 导出",
		DescriptionEn: "Convert PDF/Word/PPT/Excel/Web into Logos Markdown with OCR, formulas & PDF export",
		Version:       "1.2.0",
		Preset:        true,
		Uninstallable: false,
		DocSlug:       "logos_markdown",
		DocTitle:      "Logos Markdown 完整语法与文档规范",
	},
	{
		ID:            "diagram_render",
		Name:          "科学绘图",
		NameEn:        "Scientific Diagrams",
		Category:      "core",
		Description:   "D2、物理电学、几何作图、2D/3D 函数图像、控制流图与图像逆向转码",
		DescriptionEn: "D2, physics/circuits, Euclidean geometry, 2D/3D math plots, control & image vectorization",
		Version:       "1.0.0",
		Preset:        true,
		Uninstallable: false,
		DocSlug:       "diagram_syntax",
		DocTitle:      "Logos 科学绘图语法指南",
	},
	{
		ID:            "meta_search",
		Name:          "聚合搜索",
		NameEn:        "MetaSearch",
		Category:      "core",
		Description:   "多引擎实时联网学术/技术检索、自定义搜索源组合与一键导入参考资料",
		DescriptionEn: "Concurrent multi-engine search with custom sources and reference extraction",
		Version:       "1.0.0",
		Preset:        true,
		Uninstallable: false,
	},

	// Decoupled installable tools (hosted on server, synced per user account, independently versioned)
	{
		ID:            "calculator",
		Name:          "科学计算器",
		NameEn:        "Scientific Calculator",
		Category:      "science",
		Description:   "统一单页 LaTeX 计算引擎：融合物理单位与常数、微积分与方程 CAS、矩阵分析、统计回归、分步推导与绘图联动",
		DescriptionEn: "Unified single-page LaTeX calculator combining units/constants, CAS calculus, matrices, stats, step-by-step proofs & plots",
		Version:       "1.0.3",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
		DocSlug:       "calculator_guide",
		DocTitle:      "科学计算器、符号 CAS 与绘图联动指南",
	},
	{
		ID:            "planner",
		Name:          "计划表",
		NameEn:        "Planner",
		Category:      "productivity",
		Description:   "使用 .plan.md 衍生格式混合笔记与日程，支持长文本计划说明、农历/节气/法定节假日日历视图与定时任务联动提醒",
		DescriptionEn: "Mix Markdown notes with schedules in .plan.md files; long descriptions, rich lunar/solar-term/holiday calendar & Scheduler alerts",
		Version:       "1.1.0",
		Preset:        false,
		Uninstallable: true,
		Dependencies:  []string{"scheduler"},
		EntryFile:     "index.js",
		DocSlug:       "planner_spec",
		DocTitle:      "计划表 (.plan.md) 规范与语法指南",
	},
	{
		ID:            "scheduler",
		Name:          "定时任务",
		NameEn:        "Scheduled Tasks",
		Category:      "automation",
		Description:   "支持时间条件与任务完成触发，桌面/移动后台常驻弹窗与响铃提醒、自动运行助手或处理文档",
		DescriptionEn: "Time & task-completion triggers with persistent OS alerts, ringtones, AI/doc actions and logs",
		Version:       "1.0.1",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
	},
	{
		ID:            "infovault",
		Name:          "信息匣",
		NameEn:        "InfoVault",
		Category:      "productivity",
		Description:   "安全管理个人资料、证件卡片与证书奖项，支持 AI 识图填表、预设条目、透视裁剪增强、移动端拍摄扫描与横屏全图、浏览快拷与格式化文档填充",
		DescriptionEn: "Securely store personal profiles, cards/IDs, and certificates with AI OCR auto-fill, presets, perspective enhancer, mobile camera scan & landscape viewer",
		Version:       "1.2.1",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
	},
	{
		ID:            "resume",
		Name:          "格式化文档",
		NameEn:        "Formatted Docs",
		Category:      "productivity",
		Description:   "专用 .fdoc.md 独立格式：内置简历、电子发票、荣誉证书、证件卡片与正式函件模板，支持 vault:// 即时提示与固定版面 PDF 导出",
		DescriptionEn: "Dedicated .fdoc.md DSL with presets, adaptive editor panel, vault:// autocomplete & fixed-layout PDF export",
		Version:       "1.3.1",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
		DocSlug:       "fdoc_spec",
		DocTitle:      "格式化文档 (.fdoc.md) 协议规范与版式指南",
	},
	{
		ID:            "sage_quotes",
		Name:          "智者知明",
		NameEn:        "Sage Quotes",
		Category:      "learning",
		Description:   "专用 .quotes.md 语录格式：支持文本、可选语音与图像（支持 vault:// 内部链接即时提示）、跟随应用深浅主题配色、沉浸播放浏览与精美卡片编辑",
		DescriptionEn: "Dedicated .quotes.md format for curated quotes with optional audio/image (vault:// autocomplete), app-theme sync & immersive playback",
		Version:       "1.3.0",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
		DocSlug:       "quotes_spec",
		DocTitle:      "智者知明 (.quotes.md) 语录格式规范",
	},
	{
		ID:            "recorder",
		Name:          "旁听者",
		NameEn:        "Bystander",
		Category:      "productivity",
		Description:   "实时旁听系统声音或麦克风，支持双 AI 独立配置（音频处理 AI + 翻译/回答语言 AI）、多角色音色区分、低延迟悬浮字幕、同步流式 AI 回答与可选录音存档",
		DescriptionEn: "Live listener with dual independent AI config (Audio AI + LLM), speaker diarization, low-latency floating captions, streaming AI Q&A & optional recording",
		Version:       "1.4.0",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
	},
	{
		ID:            "quiz",
		Name:          "互动测验",
		NameEn:        "Interactive Quiz",
		Category:      "learning",
		Description:   "基于知识库或书籍生成多题型测验、即时批改与错题 AI 解析，配备专用数学公式输入法与页面清空",
		DescriptionEn: "Multi-type quizzes from KB docs with instant grading, AI review, Math Formula IME & quick clear",
		Version:       "1.0.4",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
		DocSlug:       "quiz_spec",
		DocTitle:      "互动测验 Markdown 出题规范",
	},
	{
		ID:            "memory",
		Name:          "词汇记忆",
		NameEn:        "Vocabulary Memory",
		Category:      "learning",
		Description:   "多列词表、艾宾浩斯计划选词曲线、等宽防误触字母键盘、专注模式与牛津/柯林斯词典查询（支持中英文反查）",
		DescriptionEn: "Spaced-repetition memory curves, equal-width custom letter keyboard, focus mode, and Oxford/Collins lookup (EN & ZH reverse search)",
		Version:       "1.1.0",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
		DocSlug:       "memory_spec",
		DocTitle:      "词汇记忆多列词表规范与曲线说明",
	},
	{
		ID:            "teaching",
		Name:          "1 对 1 教学",
		NameEn:        "1-on-1 Teaching Studio",
		Category:      "learning",
		Description:   "总控规划与分讲子智能体自动同步衔接授课，配备科学计算器、并行只读检索、测验格式自检与课程书籍隔离管理",
		DescriptionEn: "Synchronized Coordinator & Lesson Sub-Agents with calculator, parallel read tools, quiz self-validation and isolated course Books",
		Version:       "1.1.0",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
	},
	{
		ID:            "collab",
		Name:          "协作圈",
		NameEn:        "Collaborative Authoring",
		Category:      "collaboration",
		Description:   "多人与多 AI 协同编写书籍/文档、段落锁控制、修订提案审阅与协作讨论",
		DescriptionEn: "Multi-user & AI co-authoring with edit locks, proposals, and comments",
		Version:       "1.0.0",
		Preset:        false,
		Uninstallable: true,
		EntryFile:     "index.js",
	},
}

type cachedDigest struct {
	modUnixNano int64
	sizeBytes   int64
	sha256      string
}

var (
	digestMu    sync.RWMutex
	digestCache = map[string]cachedDigest{}
)

// AllSpecs returns the canonical ordered slice of all Workbench tools.
func AllSpecs() []ToolSpec {
	out := make([]ToolSpec, len(allSpecs))
	copy(out, allSpecs)
	return out
}

// FindSpec looks up a tool by ID cleanly.
func FindSpec(id string) (ToolSpec, bool) {
	norm := strings.ToLower(strings.TrimSpace(id))
	for _, s := range allSpecs {
		if s.ID == norm {
			return s, true
		}
	}
	return ToolSpec{}, false
}

// IsPresetTool returns true if toolID is a built-in non-uninstallable core tool.
func IsPresetTool(id string) bool {
	s, ok := FindSpec(id)
	return ok && s.Preset
}

// IsOptionalTool returns true if toolID is a decoupled installable tool.
func IsOptionalTool(id string) bool {
	s, ok := FindSpec(id)
	return ok && !s.Preset && s.Uninstallable
}

func packageDigest(toolboxDir, toolID, entryFile string) (int64, string, bool) {
	if toolboxDir == "" || entryFile == "" {
		return 0, "", false
	}
	full := filepath.Join(toolboxDir, toolID, entryFile)
	st, err := os.Stat(full)
	if err != nil || st.IsDir() {
		return 0, "", false
	}
	mod := st.ModTime().UnixNano()
	key := full
	digestMu.RLock()
	if c, ok := digestCache[key]; ok && c.modUnixNano == mod && c.sizeBytes == st.Size() {
		digestMu.RUnlock()
		return c.sizeBytes, c.sha256, true
	}
	digestMu.RUnlock()

	raw, err := os.ReadFile(full)
	if err != nil {
		return 0, "", false
	}
	sum := sha256.Sum256(raw)
	hexSum := hex.EncodeToString(sum[:])

	digestMu.Lock()
	digestCache[key] = cachedDigest{modUnixNano: mod, sizeBytes: st.Size(), sha256: hexSum}
	digestMu.Unlock()
	return st.Size(), hexSum, true
}

// BuildCatalog constructs the user-scoped catalog list with download URLs and install status.
func BuildCatalog(toolboxDir string, installedSet map[string]bool) []ToolCatalogItem {
	items := make([]ToolCatalogItem, 0, len(allSpecs))
	for _, spec := range allSpecs {
		installed := spec.Preset || installedSet[spec.ID]
		item := ToolCatalogItem{
			ToolSpec:  spec,
			Installed: installed,
		}
		if !spec.Preset && spec.EntryFile != "" {
			sz, sum, avail := packageDigest(toolboxDir, spec.ID, spec.EntryFile)
			item.SizeBytes = sz
			item.Sha256 = sum
			item.Available = avail
			item.EntryURL = "/toolbox-plugins/" + spec.ID + "/" + spec.EntryFile + "?v=" + spec.Version
			item.DownloadURL = "/api/toolbox/packages/" + spec.ID + "/" + spec.EntryFile
		} else {
			item.Available = true
		}
		items = append(items, item)
	}
	return items
}

// ResolvePackageAsset safely resolves a package asset path inside toolboxDir/<toolID>/ preventing path traversal.
func ResolvePackageAsset(toolboxDir, toolID, relPath string) (string, ToolSpec, bool) {
	spec, ok := FindSpec(toolID)
	if !ok || spec.Preset || toolboxDir == "" {
		return "", ToolSpec{}, false
	}
	cleanRel := strings.TrimPrefix(filepath.ToSlash(filepath.Clean("/"+relPath)), "/")
	if cleanRel == "" || cleanRel == "." || strings.Contains(cleanRel, "..") {
		return "", ToolSpec{}, false
	}
	baseToolDir := filepath.Clean(filepath.Join(toolboxDir, spec.ID))
	target := filepath.Clean(filepath.Join(baseToolDir, filepath.FromSlash(cleanRel)))
	if target != baseToolDir && !strings.HasPrefix(target, baseToolDir+string(os.PathSeparator)) {
		return "", ToolSpec{}, false
	}
	st, err := os.Stat(target)
	if err != nil || st.IsDir() {
		return "", ToolSpec{}, false
	}
	return target, spec, true
}
