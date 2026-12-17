package tools

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"html"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"logos-server/internal/auth"
	"logos-server/internal/config"
)

// Preset IDs supported by Logos Resume DSL & Workbench.
const (
	ResumeTemplateClassicTable   = "classic_table"
	ResumeTemplateModernSplit    = "modern_split"
	ResumeTemplateAcademicCV     = "academic_cv"
	ResumeTemplateExecutiveGrid  = "executive_grid"
	ResumeTemplateCompactOnePage = "compact_onepage"
	ResumeTemplateCustom         = "custom"
)

type ResumePresetInfo struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	NameEn      string `json:"name_en"`
	Description string `json:"description"`
	Theme       string `json:"theme"`
}

var builtinResumePresets = []ResumePresetInfo{
	{
		ID:          ResumeTemplateClassicTable,
		Name:        "经典表格式简历",
		NameEn:      "Classic Tabular Resume",
		Description: "规范边框多栏表格布局，适合校招、国企及严谨行政技术投递",
		Theme:       "slate",
	},
	{
		ID:          ResumeTemplateModernSplit,
		Name:        "现代双栏分栏简历",
		NameEn:      "Modern Split-Column Resume",
		Description: "左右非对称分栏设计，左侧摘要与技能、右侧经历与项目",
		Theme:       "cobalt",
	},
	{
		ID:          ResumeTemplateAcademicCV,
		Name:        "学术履历（Academic CV）",
		NameEn:      "Academic Curriculum Vitae",
		Description: "简洁居中抬头与学术分节排版，适合硕博申请、科研与教职",
		Theme:       "charcoal",
	},
	{
		ID:          ResumeTemplateExecutiveGrid,
		Name:        "商务网格卡片简历",
		NameEn:      "Executive Grid Resume",
		Description: "能力网格与成果卡片结合，突出核心业务指标与管理业绩",
		Theme:       "indigo",
	},
	{
		ID:          ResumeTemplateCompactOnePage,
		Name:        "紧凑单页高效简历",
		NameEn:      "Compact One-Page Resume",
		Description: "高信息密度单页排版，最大化呈现工程经历与技术栈",
		Theme:       "emerald",
	},
}

func ListResumePresets() []ResumePresetInfo {
	out := make([]ResumePresetInfo, len(builtinResumePresets))
	copy(out, builtinResumePresets)
	return out
}

type ResumeMeta struct {
	Template    string `json:"template"`
	Theme       string `json:"theme"`
	Accent      string `json:"accent"`
	Title       string `json:"title"`
	Page        string `json:"page"`
	FontSize    string `json:"font_size"`
	HeaderStyle string `json:"header_style"`
	TableBorder string `json:"table_border"`
}

type ResumeProfileExtra struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

type ResumeProfile struct {
	Name     string               `json:"name"`
	Role     string               `json:"role"`
	Phone    string               `json:"phone"`
	Email    string               `json:"email"`
	Location string             `json:"location"`
	Website  string               `json:"website"`
	Avatar   string               `json:"avatar"`
	Summary  string               `json:"summary"`
	Extra    []ResumeProfileExtra `json:"extra,omitempty"`
}

type ResumeTableCell struct {
	Text    string `json:"text"`
	ColSpan int    `json:"colspan,omitempty"`
	RowSpan int    `json:"rowspan,omitempty"`
	Align   string `json:"align,omitempty"`
	Bold    bool   `json:"bold,omitempty"`
	Muted   bool   `json:"muted,omitempty"`
	Bg      string `json:"bg,omitempty"`
	Width   string `json:"width,omitempty"`
}

type ResumeTableRow struct {
	IsHeader bool              `json:"is_header,omitempty"`
	Cells    []ResumeTableCell `json:"cells"`
}

type ResumeItemEntry struct {
	Title    string   `json:"title"`
	Subtitle string   `json:"subtitle,omitempty"`
	Period   string   `json:"period,omitempty"`
	Badge    string   `json:"badge,omitempty"`
	Lines    []string `json:"lines,omitempty"`
}

type ResumeCardEntry struct {
	Title    string `json:"title"`
	Subtitle string `json:"subtitle,omitempty"`
	Tag      string `json:"tag,omitempty"`
	Body     string `json:"body,omitempty"`
}

type ResumeBlock struct {
	Kind        string            `json:"kind"` // "table" | "section" | "split" | "image"
	Title       string            `json:"title,omitempty"`
	Layout      string            `json:"layout,omitempty"` // cards | timeline | grid | table | kv_table | bullets | text
	Cols        []string          `json:"cols,omitempty"`
	Border      string            `json:"border,omitempty"`
	Compact     bool              `json:"compact,omitempty"`
	Src         string            `json:"src,omitempty"`
	Alt         string            `json:"alt,omitempty"`
	Width       string            `json:"width,omitempty"`
	Height      string            `json:"height,omitempty"`
	Align       string            `json:"align,omitempty"`
	Caption     string            `json:"caption,omitempty"`
	Rows        []ResumeTableRow  `json:"rows,omitempty"`
	Items       []ResumeItemEntry `json:"items,omitempty"`
	Cards       []ResumeCardEntry `json:"cards,omitempty"`
	Lines       []string          `json:"lines,omitempty"`
	LeftBlocks  []ResumeBlock     `json:"left_blocks,omitempty"`
	RightBlocks []ResumeBlock     `json:"right_blocks,omitempty"`
}

type ResumeSpec struct {
	Meta    ResumeMeta    `json:"meta"`
	Profile ResumeProfile `json:"profile"`
	Blocks  []ResumeBlock `json:"blocks"`
}

type resumeThemePalette struct {
	Primary string
	SoftBg  string
	Border  string
	Ink     string
}

func resolveResumePalette(theme, customAccent string) resumeThemePalette {
	var base resumeThemePalette
	switch strings.ToLower(strings.TrimSpace(theme)) {
	case "slate":
		base = resumeThemePalette{Primary: "#334155", SoftBg: "#f1f5f9", Border: "#cbd5e1", Ink: "#0f172a"}
	case "emerald":
		base = resumeThemePalette{Primary: "#047857", SoftBg: "#ecfdf5", Border: "#a7f3d0", Ink: "#0f172a"}
	case "indigo":
		base = resumeThemePalette{Primary: "#4338ca", SoftBg: "#eef2ff", Border: "#c7d2fe", Ink: "#1e1b4b"}
	case "charcoal":
		base = resumeThemePalette{Primary: "#111827", SoftBg: "#f3f4f6", Border: "#d1d5db", Ink: "#111827"}
	default: // cobalt
		base = resumeThemePalette{Primary: "#1d4ed8", SoftBg: "#eff6ff", Border: "#bfdbfe", Ink: "#0f172a"}
	}
	acc := strings.TrimSpace(customAccent)
	if reSafeHexColor.MatchString(acc) {
		base.Primary = acc
	}
	return base
}

var (
	reSafeHexColor = regexp.MustCompile(`^#[0-9a-fA-F]{3,8}$`)
	reSafeCSSDim   = regexp.MustCompile(`^[0-9]+(\.[0-9]+)?(px|pt|mm|%|fr|em|rem)?$`)
	reFenceResume  = regexp.MustCompile(`(?i)^` + "`{3,}" + `\s*resume(?:\s+.*)?$`)
	reFenceClose   = regexp.MustCompile(`^` + "`{3,}" + `\s*$`)
	reAttrPair     = regexp.MustCompile(`([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))`)
	reCellDirect   = regexp.MustCompile(`\{([a-zA-Z_][a-zA-Z0-9_]*)(?:=([^}\s]+))?\}`)
	reProfileVar   = regexp.MustCompile(`\{\{\s*profile\.([a-zA-Z0-9_\-\p{Han}]+)\s*\}\}`)
	reMdBold       = regexp.MustCompile(`\*\*([^\n*]+)\*\*`)
	reMdItalic     = regexp.MustCompile(`\*([^\n*]+)\*`)
	reMdCode       = regexp.MustCompile("`([^`\\n]+)`")
	reMdImage      = regexp.MustCompile(`!\[([^\]]*)\]\(([^\s)]+)\)`)
	reMdLink       = regexp.MustCompile(`\[([^\]]+)\]\((https?://[^\s)]+)\)`)
)

// ExtractResumeBlock inspects markdown for a ```resume fenced block.
// If present, it enforces strict resume-only KB document rules: there may be ONLY ONE
// closed ```resume block and NO non-whitespace prose outside it.
func ExtractResumeBlock(markdown string) (resumeBody string, isResume bool, err error) {
	norm := strings.ReplaceAll(strings.ReplaceAll(markdown, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(norm, "\n")

	openIdx := -1
	closeIdx := -1
	for i, ln := range lines {
		tr := strings.TrimSpace(ln)
		if openIdx < 0 {
			if reFenceResume.MatchString(tr) {
				openIdx = i
			}
			continue
		}
		if reFenceClose.MatchString(tr) {
			closeIdx = i
			break
		}
	}

	if openIdx < 0 {
		return "", false, nil
	}
	if closeIdx < 0 {
		return "", true, fmt.Errorf("简历文档格式错误：```resume 代码块缺少闭合标记 ```")
	}

	before := strings.TrimSpace(strings.Join(lines[:openIdx], "\n"))
	if before != "" {
		return "", true, fmt.Errorf("简历属于特殊格式文档，只能保存简历代码块（```resume），不能包含任何其他前置文本")
	}
	after := strings.TrimSpace(strings.Join(lines[closeIdx+1:], "\n"))
	if after != "" {
		return "", true, fmt.Errorf("简历属于特殊格式文档，只能保存单一简历代码块（```resume），不能包含其他文本或额外内容")
	}

	body := strings.TrimSpace(strings.Join(lines[openIdx+1:closeIdx], "\n"))
	if body == "" {
		return "", true, fmt.Errorf("简历代码块内容不能为空")
	}
	return body, true, nil
}

// ValidateResumeKBDocument enforces strict KB storage constraints whenever a document
// contains or represents a resume block. Normal Markdown documents without ```resume pass through.
func ValidateResumeKBDocument(markdown string) error {
	body, isResume, err := ExtractResumeBlock(markdown)
	if !isResume {
		return nil
	}
	if err != nil {
		return err
	}
	spec, pErr := ParseResumeDSL(body)
	if pErr != nil {
		return pErr
	}
	if strings.TrimSpace(spec.Profile.Name) == "" && len(spec.Blocks) == 0 {
		return fmt.Errorf("简历内容不完整，至少需要填写个人资料或包含表格/章节模块")
	}
	return nil
}

func WrapResumeDocument(dslBody string) string {
	clean := strings.TrimSpace(strings.ReplaceAll(dslBody, "\r\n", "\n"))
	return "```resume\n" + clean + "\n```"
}

func parseDirectiveAttrs(s string) map[string]string {
	res := map[string]string{}
	for _, m := range reAttrPair.FindAllStringSubmatch(s, -1) {
		key := strings.ToLower(strings.TrimSpace(m[1]))
		val := m[2]
		if val == "" {
			val = m[3]
		}
		if val == "" {
			val = m[4]
		}
		res[key] = strings.TrimSpace(val)
	}
	return res
}

func parseColsList(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(strings.ReplaceAll(raw, ",", " "), " ")
	var cols []string
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p != "" && reSafeCSSDim.MatchString(p) {
			cols = append(cols, p)
		}
	}
	return cols
}

func splitPipeRow(line string) []string {
	tr := strings.TrimSpace(line)
	if strings.HasPrefix(tr, "|") {
		tr = tr[1:]
	}
	if strings.HasSuffix(tr, "|") && !strings.HasSuffix(tr, `\|`) {
		tr = tr[:len(tr)-1]
	}
	var cells []string
	var cur strings.Builder
	escaped := false
	for _, r := range tr {
		if escaped {
			cur.WriteRune(r)
			escaped = false
			continue
		}
		if r == '\\' {
			escaped = true
			continue
		}
		if r == '|' {
			cells = append(cells, strings.TrimSpace(cur.String()))
			cur.Reset()
			continue
		}
		cur.WriteRune(r)
	}
	cells = append(cells, strings.TrimSpace(cur.String()))
	return cells
}

func parseTableCell(raw string, p *ResumeProfile) ResumeTableCell {
	cell := ResumeTableCell{}
	clean := reCellDirect.ReplaceAllStringFunc(raw, func(tok string) string {
		m := reCellDirect.FindStringSubmatch(tok)
		if len(m) < 2 {
			return tok
		}
		k := strings.ToLower(m[1])
		v := ""
		if len(m) >= 3 {
			v = strings.TrimSpace(m[2])
		}
		switch k {
		case "colspan", "cs":
			if n, err := strconv.Atoi(v); err == nil && n > 1 && n <= 12 {
				cell.ColSpan = n
			}
		case "rowspan", "rs":
			if n, err := strconv.Atoi(v); err == nil && n > 1 && n <= 12 {
				cell.RowSpan = n
			}
		case "align":
			if v == "left" || v == "center" || v == "right" {
				cell.Align = v
			}
		case "bold", "b":
			cell.Bold = v == "" || v == "true" || v == "1"
		case "muted":
			cell.Muted = v == "" || v == "true" || v == "1"
		case "bg":
			if reSafeHexColor.MatchString(v) {
				cell.Bg = v
			}
		case "w", "width":
			if reSafeCSSDim.MatchString(v) {
				cell.Width = v
			}
		default:
			return tok
		}
		return ""
	})
	cell.Text = interpolateProfileVars(strings.TrimSpace(clean), p)
	return cell
}

func interpolateProfileVars(text string, p *ResumeProfile) string {
	if p == nil || !strings.Contains(text, "{{") {
		return text
	}
	extraMap := make(map[string]string, len(p.Extra))
	for _, ex := range p.Extra {
		extraMap[strings.ToLower(strings.TrimSpace(ex.Key))] = ex.Value
	}
	return reProfileVar.ReplaceAllStringFunc(text, func(tok string) string {
		m := reProfileVar.FindStringSubmatch(tok)
		if len(m) < 2 {
			return tok
		}
		key := strings.ToLower(strings.TrimSpace(m[1]))
		switch key {
		case "name":
			return p.Name
		case "role":
			return p.Role
		case "phone":
			return p.Phone
		case "email":
			return p.Email
		case "location":
			return p.Location
		case "website":
			return p.Website
		case "avatar":
			return p.Avatar
		case "summary":
			return p.Summary
		default:
			if v, ok := extraMap[key]; ok {
				return v
			}
			return ""
		}
	})
}

func isTableSeparatorLine(line string) bool {
	tr := strings.TrimSpace(line)
	if !strings.Contains(tr, "-") || !strings.Contains(tr, "|") {
		return false
	}
	for _, r := range tr {
		if r != '|' && r != '-' && r != ':' && r != ' ' && r != '\t' {
			return false
		}
	}
	return true
}

// ParseResumeDSL parses either Logos declarative Resume DSL or JSON ResumeSpec.
func ParseResumeDSL(raw string) (*ResumeSpec, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, fmt.Errorf("简历 DSL 内容为空")
	}
	if strings.HasPrefix(trimmed, "{") {
		var js ResumeSpec
		if err := json.Unmarshal([]byte(trimmed), &js); err == nil {
			normalizeResumeSpec(&js)
			return &js, nil
		}
	}

	spec := &ResumeSpec{
		Meta: ResumeMeta{
			Template:    ResumeTemplateModernSplit,
			Theme:       "cobalt",
			Title:       "个人简历",
			Page:        "A4",
			FontSize:    "10pt",
			HeaderStyle: "banner",
			TableBorder: "light",
		},
	}

	norm := strings.ReplaceAll(strings.ReplaceAll(raw, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(norm, "\n")

	type parseMode int
	const (
		modeRoot parseMode = iota
		modeMeta
		modeProfile
		modeTable
		modeSection
	)

	mode := modeRoot
	inSplit := false
	splitSide := "" // "left" | "right"
	var curSplit *ResumeBlock
	var curBlock *ResumeBlock
	var curItem *ResumeItemEntry
	var curCard *ResumeCardEntry

	flushSubEntry := func() {
		if curBlock == nil {
			return
		}
		if curItem != nil {
			curBlock.Items = append(curBlock.Items, *curItem)
			curItem = nil
		}
		if curCard != nil {
			curBlock.Cards = append(curBlock.Cards, *curCard)
			curCard = nil
		}
	}

	flushBlock := func() {
		flushSubEntry()
		if curBlock == nil {
			return
		}
		if inSplit && curSplit != nil {
			if splitSide == "left" {
				curSplit.LeftBlocks = append(curSplit.LeftBlocks, *curBlock)
			} else {
				curSplit.RightBlocks = append(curSplit.RightBlocks, *curBlock)
			}
		} else {
			spec.Blocks = append(spec.Blocks, *curBlock)
		}
		curBlock = nil
	}

	flushSplit := func() {
		flushBlock()
		if curSplit != nil {
			spec.Blocks = append(spec.Blocks, *curSplit)
			curSplit = nil
		}
		inSplit = false
		splitSide = ""
	}

	for _, rawLine := range lines {
		ln := strings.TrimSpace(rawLine)
		if mode == modeRoot || mode == modeMeta || mode == modeProfile {
			if strings.HasPrefix(ln, "#") || strings.HasPrefix(ln, "//") {
				continue
			}
		}

		// Close current block
		if ln == "@end" {
			if mode == modeSection && (curItem != nil || curCard != nil) {
				flushSubEntry()
				continue
			}
			if mode == modeTable || mode == modeSection {
				flushBlock()
				mode = modeRoot
				continue
			}
			if mode == modeMeta || mode == modeProfile {
				mode = modeRoot
				continue
			}
			if mode == modeRoot && inSplit {
				flushSplit()
				continue
			}
			continue
		}

		// Top-level or split-level opening tags
		if ln == "@resume" || strings.HasPrefix(ln, "@resume ") {
			flushBlock()
			mode = modeMeta
			attrs := parseDirectiveAttrs(strings.TrimPrefix(ln, "@resume"))
			if v := attrs["template"]; v != "" {
				spec.Meta.Template = v
			}
			if v := attrs["theme"]; v != "" {
				spec.Meta.Theme = v
			}
			if v := attrs["accent"]; v != "" {
				spec.Meta.Accent = v
			}
			continue
		}
		if ln == "@profile" {
			flushBlock()
			mode = modeProfile
			continue
		}
		if ln == "@split" || strings.HasPrefix(ln, "@split ") {
			flushSplit()
			attrs := parseDirectiveAttrs(strings.TrimPrefix(ln, "@split"))
			cols := parseColsList(attrs["cols"])
			if len(cols) == 0 {
				cols = []string{"34%", "66%"}
			}
			curSplit = &ResumeBlock{
				Kind: "split",
				Cols: cols,
			}
			inSplit = true
			splitSide = "left"
			mode = modeRoot
			continue
		}
		if inSplit && ln == "@left" {
			flushBlock()
			splitSide = "left"
			mode = modeRoot
			continue
		}
		if inSplit && ln == "@right" {
			flushBlock()
			splitSide = "right"
			mode = modeRoot
			continue
		}
		if ln == "@table" || strings.HasPrefix(ln, "@table ") {
			flushBlock()
			attrs := parseDirectiveAttrs(strings.TrimPrefix(ln, "@table"))
			curBlock = &ResumeBlock{
				Kind:    "table",
				Layout:  "table",
				Title:   attrs["title"],
				Cols:    parseColsList(attrs["cols"]),
				Border:  attrs["border"],
				Compact: attrs["compact"] == "true" || attrs["compact"] == "1",
			}
			mode = modeTable
			continue
		}
		if ln == "@image" || strings.HasPrefix(ln, "@image ") {
			flushBlock()
			attrs := parseDirectiveAttrs(strings.TrimPrefix(ln, "@image"))
			imgBlk := ResumeBlock{
				Kind:    "image",
				Title:   attrs["title"],
				Src:     interpolateProfileVars(attrs["src"], &spec.Profile),
				Alt:     attrs["alt"],
				Width:   attrs["width"],
				Height:  attrs["height"],
				Align:   attrs["align"],
				Caption: attrs["caption"],
			}
			if inSplit && curSplit != nil {
				if splitSide == "left" {
					curSplit.LeftBlocks = append(curSplit.LeftBlocks, imgBlk)
				} else {
					curSplit.RightBlocks = append(curSplit.RightBlocks, imgBlk)
				}
			} else {
				spec.Blocks = append(spec.Blocks, imgBlk)
			}
			continue
		}
		if ln == "@section" || strings.HasPrefix(ln, "@section ") {
			flushBlock()
			attrs := parseDirectiveAttrs(strings.TrimPrefix(ln, "@section"))
			layout := attrs["layout"]
			if layout == "" {
				layout = "cards"
			}
			curBlock = &ResumeBlock{
				Kind:    "section",
				Title:   attrs["title"],
				Layout:  layout,
				Cols:    parseColsList(attrs["cols"]),
				Border:  attrs["border"],
				Compact: attrs["compact"] == "true" || attrs["compact"] == "1",
			}
			mode = modeSection
			continue
		}

		// Inside blocks
		switch mode {
		case modeMeta:
			if ln == "" {
				continue
			}
			if idx := strings.IndexByte(ln, ':'); idx > 0 {
				k := strings.ToLower(strings.TrimSpace(ln[:idx]))
				v := strings.TrimSpace(ln[idx+1:])
				if ci := strings.Index(v, " #"); ci >= 0 {
					v = strings.TrimSpace(v[:ci])
				}
				switch k {
				case "template":
					spec.Meta.Template = v
				case "theme":
					spec.Meta.Theme = v
				case "accent":
					spec.Meta.Accent = v
				case "title":
					spec.Meta.Title = v
				case "page":
					spec.Meta.Page = v
				case "font_size", "fontsize":
					if reSafeCSSDim.MatchString(v) {
						spec.Meta.FontSize = v
					}
				case "header_style", "header_align":
					spec.Meta.HeaderStyle = v
				case "table_border":
					spec.Meta.TableBorder = v
				}
			}
		case modeProfile:
			if ln == "" {
				continue
			}
			if idx := strings.IndexByte(ln, ':'); idx > 0 {
				k := strings.TrimSpace(ln[:idx])
				lk := strings.ToLower(k)
				v := strings.TrimSpace(ln[idx+1:])
				switch lk {
				case "name":
					spec.Profile.Name = v
				case "role", "title", "position":
					spec.Profile.Role = v
				case "phone", "tel":
					spec.Profile.Phone = v
				case "email", "mail":
					spec.Profile.Email = v
				case "location", "city", "address":
					spec.Profile.Location = v
				case "website", "url", "github":
					spec.Profile.Website = v
				case "avatar", "photo":
					spec.Profile.Avatar = v
				case "summary", "bio", "about":
					spec.Profile.Summary = v
				default:
					if v != "" {
						spec.Profile.Extra = append(spec.Profile.Extra, ResumeProfileExtra{Key: k, Value: v})
					}
				}
			}
		case modeTable:
			if ln == "" || isTableSeparatorLine(ln) {
				continue
			}
			isHdr := false
			rowText := ln
			if strings.HasPrefix(ln, "@header ") {
				isHdr = true
				rowText = strings.TrimSpace(strings.TrimPrefix(ln, "@header "))
			}
			rawCells := splitPipeRow(rowText)
			if len(rawCells) > 0 {
				row := ResumeTableRow{IsHeader: isHdr}
				for _, rc := range rawCells {
					row.Cells = append(row.Cells, parseTableCell(rc, &spec.Profile))
				}
				curBlock.Rows = append(curBlock.Rows, row)
			}
		case modeSection:
			if strings.HasPrefix(ln, "@item ") || ln == "@item" {
				flushSubEntry()
				attrs := parseDirectiveAttrs(strings.TrimPrefix(ln, "@item"))
				curItem = &ResumeItemEntry{
					Title:    interpolateProfileVars(attrs["title"], &spec.Profile),
					Subtitle: interpolateProfileVars(attrs["subtitle"], &spec.Profile),
					Period:   interpolateProfileVars(attrs["period"], &spec.Profile),
					Badge:    interpolateProfileVars(attrs["badge"], &spec.Profile),
				}
				continue
			}
			if strings.HasPrefix(ln, "@card ") || ln == "@card" {
				flushSubEntry()
				attrs := parseDirectiveAttrs(strings.TrimPrefix(ln, "@card"))
				curCard = &ResumeCardEntry{
					Title:    interpolateProfileVars(attrs["title"], &spec.Profile),
					Subtitle: interpolateProfileVars(attrs["subtitle"], &spec.Profile),
					Tag:      interpolateProfileVars(attrs["tag"], &spec.Profile),
				}
				continue
			}
			if ln == "" {
				continue
			}
			if curBlock.Layout == "table" || curBlock.Layout == "kv_table" {
				if isTableSeparatorLine(ln) {
					continue
				}
				isHdr := false
				rowText := ln
				if strings.HasPrefix(ln, "@header ") {
					isHdr = true
					rowText = strings.TrimSpace(strings.TrimPrefix(ln, "@header "))
				}
				rawCells := splitPipeRow(rowText)
				if len(rawCells) > 0 {
					row := ResumeTableRow{IsHeader: isHdr}
					for _, rc := range rawCells {
						row.Cells = append(row.Cells, parseTableCell(rc, &spec.Profile))
					}
					curBlock.Rows = append(curBlock.Rows, row)
				}
			} else if curItem != nil {
				curItem.Lines = append(curItem.Lines, interpolateProfileVars(ln, &spec.Profile))
			} else if curCard != nil {
				lineVal := interpolateProfileVars(ln, &spec.Profile)
				if curCard.Body == "" {
					curCard.Body = lineVal
				} else {
					curCard.Body += "\n" + lineVal
				}
			} else {
				curBlock.Lines = append(curBlock.Lines, interpolateProfileVars(ln, &spec.Profile))
			}
		}
	}

	if inSplit {
		flushSplit()
	} else {
		flushBlock()
	}

	normalizeResumeSpec(spec)
	return spec, nil
}

func normalizeResumeSpec(spec *ResumeSpec) {
	if spec.Meta.Template == "" {
		spec.Meta.Template = ResumeTemplateModernSplit
	}
	if spec.Meta.Theme == "" {
		spec.Meta.Theme = "cobalt"
	}
	if spec.Meta.Page == "" {
		spec.Meta.Page = "A4"
	}
	if spec.Meta.FontSize == "" {
		spec.Meta.FontSize = "10pt"
	}
	if spec.Meta.TableBorder == "" {
		spec.Meta.TableBorder = "light"
	}
}

// BuildPresetResumeDSL returns clean editable Logos Resume DSL for any built-in preset and profile/sections.
func BuildPresetResumeDSL(templateID string, profile *ResumeProfile, themeOverride string) string {
	p := ResumeProfile{
		Name:     "林知明",
		Role:     "资深全栈系统架构师",
		Phone:    "138-0013-8000",
		Email:    "linzhiming@example.com",
		Location: "北京 · 海淀",
		Website:  "https://github.com/example",
		Summary:  "6年分布式后端与多端应用研发经验，擅长高并发 Go 服务、React/TypeScript 架构及 AI 工作台系统落地。",
	}
	if profile != nil {
		if strings.TrimSpace(profile.Name) != "" {
			p.Name = strings.TrimSpace(profile.Name)
		}
		if strings.TrimSpace(profile.Role) != "" {
			p.Role = strings.TrimSpace(profile.Role)
		}
		if strings.TrimSpace(profile.Phone) != "" {
			p.Phone = strings.TrimSpace(profile.Phone)
		}
		if strings.TrimSpace(profile.Email) != "" {
			p.Email = strings.TrimSpace(profile.Email)
		}
		if strings.TrimSpace(profile.Location) != "" {
			p.Location = strings.TrimSpace(profile.Location)
		}
		if strings.TrimSpace(profile.Website) != "" {
			p.Website = strings.TrimSpace(profile.Website)
		}
		if strings.TrimSpace(profile.Summary) != "" {
			p.Summary = strings.TrimSpace(profile.Summary)
		}
	}

	tpl := strings.TrimSpace(templateID)
	if tpl == "" {
		tpl = ResumeTemplateClassicTable
	}
	theme := strings.TrimSpace(themeOverride)
	if theme == "" {
		for _, pr := range builtinResumePresets {
			if pr.ID == tpl {
				theme = pr.Theme
				break
			}
		}
	}
	if theme == "" {
		theme = "cobalt"
	}

	var b strings.Builder
	b.WriteString("@resume\n")
	b.WriteString("template: " + tpl + "\n")
	b.WriteString("theme: " + theme + "\n")
	b.WriteString("page: A4\n")
	if tpl == ResumeTemplateCompactOnePage {
		b.WriteString("font_size: 9.5pt\n")
	} else {
		b.WriteString("font_size: 10pt\n")
	}
	switch tpl {
	case ResumeTemplateClassicTable:
		b.WriteString("header_style: table\n")
		b.WriteString("table_border: solid\n")
	case ResumeTemplateAcademicCV:
		b.WriteString("header_style: center\n")
		b.WriteString("table_border: clean\n")
	default:
		b.WriteString("header_style: banner\n")
		b.WriteString("table_border: light\n")
	}
	b.WriteString("@end\n\n")

	b.WriteString("@profile\n")
	b.WriteString("name: " + p.Name + "\n")
	b.WriteString("role: " + p.Role + "\n")
	b.WriteString("phone: " + p.Phone + "\n")
	b.WriteString("email: " + p.Email + "\n")
	b.WriteString("location: " + p.Location + "\n")
	b.WriteString("website: " + p.Website + "\n")
	b.WriteString("summary: " + p.Summary + "\n")
	for _, ex := range p.Extra {
		if ex.Key != "" && ex.Value != "" {
			b.WriteString(ex.Key + ": " + ex.Value + "\n")
		}
	}
	b.WriteString("@end\n\n")

	switch tpl {
	case ResumeTemplateClassicTable:
		b.WriteString(`@table title="基本档案" cols="18%,32%,18%,32%" border="solid"
| {bold}{bg=#f1f5f9}姓名 | {{profile.name}} | {bold}{bg=#f1f5f9}求职意向 | {{profile.role}} |
| {bold}{bg=#f1f5f9}联系电话 | {{profile.phone}} | {bold}{bg=#f1f5f9}电子邮箱 | {{profile.email}} |
| {bold}{bg=#f1f5f9}所在城市 | {{profile.location}} | {bold}{bg=#f1f5f9}个人主页 | {{profile.website}} |
| {bold}{bg=#f1f5f9}个人优势 | {colspan=3}{{profile.summary}} |
@end

@section title="教育背景" layout="table" cols="24%,28%,28%,20%" border="solid"
@header 起止时间 | 毕业院校 | 专业及学历 | 荣誉 / 绩点
2016.09 - 2020.06 | 中南大学 | 计算机科学与技术 · 本科 | GPA 3.85/4.0 · 一等奖学金
@end

@section title="工作履历" layout="table" cols="22%,26%,52%" border="solid"
@header 在职时间 | 单位及岗位 | 核心职责与工作业绩
2022.03 - 至今 | 星辰科技有限公司 · 资深架构师 | 主导高并发网关与文档平台重构，系统P99延迟下降52%，推动多端一致性工程交付。
2020.07 - 2022.02 | 云图智能实验室 · 全栈工程师 | 负责核心数据看板、知识检索引擎及自动化测试流水线建设，支持日均百万级请求。
@end

@section title="专业技能与资质" layout="kv_table" cols="24%,76%" border="solid"
| 核心语言与栈 | Go, TypeScript, React, SQLite, Python, Docker, Nginx |
| 证书与评价 | 软考系统架构设计师 · CET-6 · 具备严谨的工程架构能力与跨团队协作素养 |
@end`)

	case ResumeTemplateModernSplit:
		b.WriteString(`@split cols="34%,66%"
@left
@section title="个人概述" layout="text"
{{profile.summary}}
@end

@section title="教育背景" layout="cards"
@item title="中南大学" subtitle="计算机科学与技术 · 本科" period="2016 - 2020"
- GPA 3.85 / 4.0（专业前 5%）
@end
@end

@section title="核心技能" layout="kv_table" cols="34%,66%" border="clean"
| 后端工程 | Go · SQLite · gRPC |
| 前端多端 | React · TS · Wails · Kotlin |
| AI 系统 | LLM Orchestration · RAG |
@end

@right
@section title="工作经历" layout="timeline"
@item title="星辰科技有限公司" subtitle="资深后端与架构师" period="2022.03 - 至今" badge="核心团队"
- 主导文档存储与高并发检索重构，核心 API 吞吐量提升 3.4 倍
- 设计并落地大模型工具调度及多端协同同步框架
@end
@item title="云图智能实验室" subtitle="全栈研发工程师" period="2020.07 - 2022.02"
- 从零搭建多端客户端工程与自动化构建发布流水线
@end
@end

@section title="代表项目" layout="cards"
@item title="Logos 多端知识工作台" subtitle="系统负责人" period="2024 - 至今"
- 统一桌面端、移动端与 Web 体验，支持 LaTeX 排版与结构化简历引擎
@end
@end
@end`)

	case ResumeTemplateAcademicCV:
		b.WriteString(`@section title="研究方向" layout="text"
分布式系统、知识表示与结构化文档引擎、人机协同智能辅助学习系统。
@end

@section title="教育背景" layout="cards"
@item title="中南大学 · 信息科学与工程学院" subtitle="计算机科学与技术工学学士" period="2016.09 - 2020.06"
- GPA 3.85 / 4.00（Rank 3/120），校级优秀毕业生
@end
@end

@section title="代表性论文与成果" layout="cards"
@item title="Adaptive Knowledge Structuring with Declarative Document Graphs" subtitle="第一作者 · Systems Workshop" period="2025"
- 提出声明式图文混合排版内核，端到端渲染耗时降低 41%
@end
@end

@section title="科研项目与教学助教" layout="table" cols="22%,32%,46%" border="clean"
@header 时间 | 项目 / 课程名称 | 承担角色与贡献
2023 - 2025 | 高性能知识库检索与协同平台 | 核心架构设计与算法优化
2021 - 2023 | 操作系统课程助教 | 编写实验指导书与自动评测脚本
@end

@section title="荣誉与技能" layout="kv_table" cols="22%,78%" border="clean"
| 获奖情况 | 国家级程序设计竞赛银奖、优秀研究生标兵 |
| 技术工具 | Go, Python, LaTeX, React, Linux, Git |
@end`)

	case ResumeTemplateExecutiveGrid:
		b.WriteString(`@section title="高管洞察与核心贡献" layout="grid" cols="50%,50%"
@card title="架构与规模化交付" tag="P99 -52%"
主导百万级日活云原生架构演进，SLA 稳定保持在 99.98% 以上。
@end
@card title="AI 生产力体系" tag="效率 +3.2x"
带领 14 人跨职能团队落地企业级智能体工作流与知识工程平台。
@end
@end

@section title="管理与任职经历" layout="cards"
@item title="星辰科技有限公司" subtitle="研发总监 / 首席架构师" period="2022.03 - 至今" badge="核心管理层"
- 统筹 3 条核心产品线研发规划与架构治理，年度研发交付周期缩短 35%
- 建立多端质量门禁与自动化发布体系，重大线上故障率趋近于零
@end
@item title="云图实验室" subtitle="技术负责人" period="2020.07 - 2022.02"
- 从 0 到 1 打造知识管理与文档协同引擎，完成 3 轮头部行业客户标杆交付
@end
@end

@section title="教育及技术矩阵" layout="kv_table" cols="22%,78%"
| 学历背景 | 中南大学 · 计算机科学与技术（本科） |
| 关键专长 | 高并发架构 · 跨端协同 · 组织管理 · 研发效能工程 |
@end`)

	default: // compact_onepage
		b.WriteString(`@table cols="20%,30%,20%,30%" border="clean" compact="true"
| **当前岗位** | {{profile.role}} | **教育背景** | 中南大学 · 本科 (GPA 3.85) |
| **核心语言** | Go · TypeScript · SQL · Python | **工作年限** | 6年全栈与系统架构经验 |
@end

@section title="工作经历" layout="cards" compact="true"
@item title="星辰科技有限公司" subtitle="资深系统架构师" period="2022.03 - 至今"
- 重构文档引擎与分布式网关，峰值吞吐提升 340%，P99 < 18ms
- 主导 AI 工具链、多端同步与 PDF 排版引擎落地
@end
@item title="云图实验室" subtitle="全栈开发工程师" period="2020.07 - 2022.02"
- 设计实现桌面/移动/Web 三端统一 API 协议与离线存储引擎
@end
@end

@section title="核心项目" layout="grid" cols="50%,50%" compact="true"
@card title="Logos AI 知识工作台" tag="Go · React · Wails"
集成知识库、公式图表、1对1教学及声明式简历系统。
@end
@card title="高可用协同同步内核" tag="Go · SQLite · SSE"
支持离线版本回溯、密码隔离与低延迟流式协作。
@end
@end

@section title="技能清单" layout="bullets" compact="true"
- **后端与存储**：Go, SQLite WAL, REST/SSE, Docker, Linux 性能调优
- **前端与跨端**：React, TypeScript, Vite, Wails WebView2, Android WebView
@end`)
	}
	return strings.TrimSpace(b.String())
}

func isSafeResumeImageURL(raw string) bool {
	u := strings.TrimSpace(raw)
	if u == "" {
		return false
	}
	low := strings.ToLower(u)
	return strings.HasPrefix(low, "http://") ||
		strings.HasPrefix(low, "https://") ||
		strings.HasPrefix(low, "data:image/") ||
		strings.HasPrefix(low, "vault://") ||
		strings.HasPrefix(low, "/api/auth/storage/download") ||
		strings.HasPrefix(low, "/uploads/") ||
		strings.HasPrefix(low, "/artifacts/")
}

func resolveServerVaultImageDataURI(cfg *config.Config, ownerID, rawSrc string) string {
	u := strings.TrimSpace(rawSrc)
	if u == "" || cfg == nil {
		return rawSrc
	}
	low := strings.ToLower(u)
	if strings.HasPrefix(low, "data:image/") {
		return u
	}

	var scope, rel string
	if strings.HasPrefix(low, "vault://") {
		rest := strings.TrimPrefix(u[len("vault://"):], "/")
		parts := strings.SplitN(rest, "/", 2)
		if len(parts) == 2 {
			scope = strings.ToLower(strings.TrimSpace(parts[0]))
			rel = parts[1]
		}
	} else if parsed, err := url.Parse(u); err == nil {
		p := parsed.Path
		switch {
		case p == "/api/auth/storage/download":
			scope = strings.ToLower(strings.TrimSpace(parsed.Query().Get("scope")))
			rel = strings.TrimSpace(parsed.Query().Get("path"))
		case strings.HasPrefix(p, "/uploads/"):
			scope = "uploads"
			rel = strings.TrimPrefix(p, "/uploads/")
		case strings.HasPrefix(p, "/artifacts/"):
			scope = "artifacts"
			rel = strings.TrimPrefix(p, "/artifacts/")
		}
	}
	if scope == "" || rel == "" {
		return u
	}

	_, uploadsDir, artifactsDir := cfg.UserDirs(ownerID)
	var baseDir string
	switch scope {
	case "uploads":
		baseDir = uploadsDir
	case "artifacts":
		baseDir = artifactsDir
		if ownerID != "" && strings.HasPrefix(rel, ownerID+"/") {
			rel = strings.TrimPrefix(rel, ownerID+"/")
		}
	default:
		return u
	}
	cleanRel := filepath.Clean(filepath.FromSlash(rel))
	if cleanRel == "." || strings.HasPrefix(cleanRel, "..") || filepath.IsAbs(cleanRel) {
		return u
	}
	absPath := filepath.Join(baseDir, cleanRel)
	relCheck, rErr := filepath.Rel(baseDir, absPath)
	if rErr != nil || strings.HasPrefix(relCheck, "..") {
		return u
	}
	info, err := os.Stat(absPath)
	if err != nil || info.IsDir() || info.Size() > (8<<20) {
		return u
	}
	data, err := os.ReadFile(absPath)
	if err != nil || len(data) == 0 {
		return u
	}
	mt := mime.TypeByExtension(strings.ToLower(filepath.Ext(absPath)))
	if mt == "" {
		if strings.HasSuffix(strings.ToLower(absPath), ".svg") {
			mt = "image/svg+xml"
		} else {
			mt = http.DetectContentType(data)
		}
	}
	if !strings.HasPrefix(strings.ToLower(mt), "image/") {
		return u
	}
	return "data:" + mt + ";base64," + base64.StdEncoding.EncodeToString(data)
}

func resolveResumeSpecImages(spec *ResumeSpec, cfg *config.Config, ownerID string) {
	if spec == nil || cfg == nil {
		return
	}
	if spec.Profile.Avatar != "" {
		spec.Profile.Avatar = resolveServerVaultImageDataURI(cfg, ownerID, spec.Profile.Avatar)
	}
	var walkText func(s string) string
	walkText = func(s string) string {
		if !strings.Contains(s, "![") {
			return s
		}
		return reMdImage.ReplaceAllStringFunc(s, func(tok string) string {
			m := reMdImage.FindStringSubmatch(tok)
			if len(m) != 3 {
				return tok
			}
			return "![" + m[1] + "](" + resolveServerVaultImageDataURI(cfg, ownerID, m[2]) + ")"
		})
	}
	var walkBlock func(b *ResumeBlock)
	walkBlock = func(b *ResumeBlock) {
		if b.Src != "" {
			b.Src = resolveServerVaultImageDataURI(cfg, ownerID, b.Src)
		}
		for ri := range b.Rows {
			for ci := range b.Rows[ri].Cells {
				b.Rows[ri].Cells[ci].Text = walkText(b.Rows[ri].Cells[ci].Text)
			}
		}
		for ii := range b.Items {
			for li := range b.Items[ii].Lines {
				b.Items[ii].Lines[li] = walkText(b.Items[ii].Lines[li])
			}
		}
		for ci := range b.Cards {
			b.Cards[ci].Body = walkText(b.Cards[ci].Body)
		}
		for li := range b.Lines {
			b.Lines[li] = walkText(b.Lines[li])
		}
		for i := range b.LeftBlocks {
			walkBlock(&b.LeftBlocks[i])
		}
		for i := range b.RightBlocks {
			walkBlock(&b.RightBlocks[i])
		}
	}
	for i := range spec.Blocks {
		walkBlock(&spec.Blocks[i])
	}
}

func formatResumeInlineHTML(raw string) string {
	var imgs []string
	replaced := reMdImage.ReplaceAllStringFunc(raw, func(tok string) string {
		m := reMdImage.FindStringSubmatch(tok)
		if len(m) != 3 || !isSafeResumeImageURL(m[2]) {
			return tok
		}
		idx := len(imgs)
		alt := html.EscapeString(m[1])
		src := html.EscapeString(strings.TrimSpace(m[2]))
		imgs = append(imgs, `<img class="rs-inline-img" src="`+src+`" alt="`+alt+`" />`)
		return fmt.Sprintf("@@LOGOS_RS_IMG_%d@@", idx)
	})
	safe := html.EscapeString(replaced)
	safe = reMdLink.ReplaceAllStringFunc(safe, func(tok string) string {
		m := reMdLink.FindStringSubmatch(tok)
		if len(m) < 3 {
			return tok
		}
		return `<a href="` + m[2] + `" target="_blank" rel="noreferrer">` + m[1] + `</a>`
	})
	safe = reMdCode.ReplaceAllString(safe, `<code>$1</code>`)
	safe = reMdBold.ReplaceAllString(safe, `<strong>$1</strong>`)
	safe = reMdItalic.ReplaceAllString(safe, `<em>$1</em>`)
	for i, imgHTML := range imgs {
		safe = strings.ReplaceAll(safe, fmt.Sprintf("@@LOGOS_RS_IMG_%d@@", i), imgHTML)
	}
	return safe
}

// RenderResumeInnerHTML renders the resume inner fragment (header + all layout blocks).
func RenderResumeInnerHTML(spec *ResumeSpec) string {
	if spec == nil {
		return ""
	}
	pal := resolveResumePalette(spec.Meta.Theme, spec.Meta.Accent)
	defaultBorder := spec.Meta.TableBorder
	if defaultBorder == "" {
		defaultBorder = "light"
	}

	var out strings.Builder
	tplCls := "tpl-" + html.EscapeString(spec.Meta.Template)
	out.WriteString(fmt.Sprintf(
		`<div class="logos-resume-sheet %s" style="--rs-accent:%s;--rs-soft:%s;--rs-border:%s;--rs-ink:%s;--rs-font:%s;">`,
		tplCls,
		html.EscapeString(pal.Primary),
		html.EscapeString(pal.SoftBg),
		html.EscapeString(pal.Border),
		html.EscapeString(pal.Ink),
		html.EscapeString(spec.Meta.FontSize),
	))

	// Render Header unless pure classic_table explicitly keeps compact banner
	avatarTarget := strings.TrimSpace(spec.Profile.Avatar)
	var blockHasImageURL func(b ResumeBlock) bool
	blockHasImageURL = func(b ResumeBlock) bool {
		if avatarTarget == "" {
			return false
		}
		if b.Kind == "image" && strings.TrimSpace(b.Src) == avatarTarget {
			return true
		}
		for _, r := range b.Rows {
			for _, c := range r.Cells {
				if strings.Contains(c.Text, avatarTarget) {
					return true
				}
			}
		}
		for _, l := range b.Lines {
			if strings.Contains(l, avatarTarget) {
				return true
			}
		}
		for _, it := range b.Items {
			for _, l := range it.Lines {
				if strings.Contains(l, avatarTarget) {
					return true
				}
			}
		}
		for _, cd := range b.Cards {
			if strings.Contains(cd.Body, avatarTarget) {
				return true
			}
		}
		for _, cb := range b.LeftBlocks {
			if blockHasImageURL(cb) {
				return true
			}
		}
		for _, cb := range b.RightBlocks {
			if blockHasImageURL(cb) {
				return true
			}
		}
		return false
	}
	showHeaderAvatar := isSafeResumeImageURL(avatarTarget)
	if showHeaderAvatar {
		for _, b := range spec.Blocks {
			if blockHasImageURL(b) {
				showHeaderAvatar = false
				break
			}
		}
	}
	hdrCls := "rs-header rs-hdr-" + html.EscapeString(spec.Meta.HeaderStyle)
	out.WriteString(`<header class="` + hdrCls + `">`)
	if showHeaderAvatar {
		out.WriteString(`<img class="rs-avatar" src="` + html.EscapeString(avatarTarget) + `" alt="avatar" />`)
	}
	out.WriteString(`<div class="rs-hdr-main">`)
	if spec.Profile.Name != "" {
		out.WriteString(`<h1 class="rs-name">` + html.EscapeString(spec.Profile.Name) + `</h1>`)
	} else if spec.Meta.Title != "" {
		out.WriteString(`<h1 class="rs-name">` + html.EscapeString(spec.Meta.Title) + `</h1>`)
	}
	if spec.Profile.Role != "" {
		out.WriteString(`<div class="rs-role">` + html.EscapeString(spec.Profile.Role) + `</div>`)
	}
	var contacts []string
	if spec.Profile.Phone != "" {
		contacts = append(contacts, html.EscapeString(spec.Profile.Phone))
	}
	if spec.Profile.Email != "" {
		contacts = append(contacts, html.EscapeString(spec.Profile.Email))
	}
	if spec.Profile.Location != "" {
		contacts = append(contacts, html.EscapeString(spec.Profile.Location))
	}
	if spec.Profile.Website != "" {
		contacts = append(contacts, `<a href="`+html.EscapeString(spec.Profile.Website)+`" target="_blank" rel="noreferrer">`+html.EscapeString(spec.Profile.Website)+`</a>`)
	}
	for _, ex := range spec.Profile.Extra {
		if ex.Key != "" && ex.Value != "" {
			contacts = append(contacts, html.EscapeString(ex.Key)+`: `+html.EscapeString(ex.Value))
		}
	}
	if len(contacts) > 0 {
		out.WriteString(`<div class="rs-contacts"><span>` + strings.Join(contacts, `</span><span class="rs-dot">·</span><span>`) + `</span></div>`)
	}
	if spec.Profile.Summary != "" && spec.Meta.HeaderStyle != "table" && spec.Meta.Template != ResumeTemplateModernSplit {
		out.WriteString(`<p class="rs-summary">` + formatResumeInlineHTML(spec.Profile.Summary) + `</p>`)
	}
	out.WriteString(`</div></header>`)

	var renderBlock func(b ResumeBlock) string
	renderTableHTML := func(b ResumeBlock) string {
		var tb strings.Builder
		borderMode := b.Border
		if borderMode == "" {
			borderMode = defaultBorder
		}
		tb.WriteString(`<table class="rs-table rs-border-` + html.EscapeString(borderMode) + `">`)
		if len(b.Cols) > 0 {
			tb.WriteString(`<colgroup>`)
			for _, c := range b.Cols {
				tb.WriteString(`<col style="width:` + html.EscapeString(c) + `;" />`)
			}
			tb.WriteString(`</colgroup>`)
		}
		inHead := false
		inBody := false
		for _, r := range b.Rows {
			if r.IsHeader {
				if !inHead {
					tb.WriteString(`<thead>`)
					inHead = true
				}
			} else {
				if inHead {
					tb.WriteString(`</thead>`)
					inHead = false
				}
				if !inBody {
					tb.WriteString(`<tbody>`)
					inBody = true
				}
			}
			tb.WriteString(`<tr>`)
			tag := "td"
			if r.IsHeader {
				tag = "th"
			}
			for _, c := range r.Cells {
				attrs := ""
				if c.ColSpan > 1 {
					attrs += fmt.Sprintf(` colspan="%d"`, c.ColSpan)
				}
				if c.RowSpan > 1 {
					attrs += fmt.Sprintf(` rowspan="%d"`, c.RowSpan)
				}
				var st []string
				if c.Align != "" {
					st = append(st, "text-align:"+html.EscapeString(c.Align))
				}
				if c.Bold {
					st = append(st, "font-weight:700")
				}
				if c.Muted {
					st = append(st, "color:#64748b")
				}
				if c.Bg != "" {
					st = append(st, "background:"+html.EscapeString(c.Bg))
				}
				if c.Width != "" {
					st = append(st, "width:"+html.EscapeString(c.Width))
				}
				if len(st) > 0 {
					attrs += ` style="` + strings.Join(st, ";") + `"`
				}
				tb.WriteString(`<` + tag + attrs + `>` + formatResumeInlineHTML(c.Text) + `</` + tag + `>`)
			}
			tb.WriteString(`</tr>`)
		}
		if inHead {
			tb.WriteString(`</thead>`)
		}
		if inBody {
			tb.WriteString(`</tbody>`)
		}
		tb.WriteString(`</table>`)
		return tb.String()
	}

	renderBlock = func(b ResumeBlock) string {
		if b.Kind == "split" {
			cols := strings.Join(b.Cols, " ")
			if cols == "" {
				cols = "34% 66%"
			}
			var sb strings.Builder
			sb.WriteString(`<div class="rs-split" style="grid-template-columns:` + html.EscapeString(cols) + `;">`)
			sb.WriteString(`<div class="rs-split-col rs-split-left">`)
			for _, lb := range b.LeftBlocks {
				sb.WriteString(renderBlock(lb))
			}
			sb.WriteString(`</div><div class="rs-split-col rs-split-right">`)
			for _, rb := range b.RightBlocks {
				sb.WriteString(renderBlock(rb))
			}
			sb.WriteString(`</div></div>`)
			return sb.String()
		}
		if b.Kind == "image" {
			if !isSafeResumeImageURL(b.Src) {
				return ""
			}
			alignCls := "center"
			if b.Align == "left" || b.Align == "right" || b.Align == "center" {
				alignCls = b.Align
			}
			var st []string
			if b.Width != "" && reSafeCSSDim.MatchString(b.Width) {
				st = append(st, "width:"+html.EscapeString(b.Width))
			}
			if b.Height != "" && reSafeCSSDim.MatchString(b.Height) {
				st = append(st, "height:"+html.EscapeString(b.Height))
			}
			styleAttr := ""
			if len(st) > 0 {
				styleAttr = ` style="` + strings.Join(st, ";") + `"`
			}
			var ib strings.Builder
			ib.WriteString(`<figure class="rs-figure rs-align-` + alignCls + `">`)
			ib.WriteString(`<img class="rs-block-img" src="` + html.EscapeString(strings.TrimSpace(b.Src)) + `" alt="` + html.EscapeString(b.Alt) + `"` + styleAttr + ` />`)
			if b.Caption != "" {
				ib.WriteString(`<figcaption class="rs-fig-cap">` + html.EscapeString(b.Caption) + `</figcaption>`)
			}
			ib.WriteString(`</figure>`)
			return ib.String()
		}

		var sb strings.Builder
		secCls := "rs-section"
		if b.Compact {
			secCls += " is-compact"
		}
		sb.WriteString(`<section class="` + secCls + `">`)
		if strings.TrimSpace(b.Title) != "" {
			sb.WriteString(`<div class="rs-sec-title">` + html.EscapeString(b.Title) + `</div>`)
		}
		switch {
		case b.Kind == "table" || b.Layout == "table" || b.Layout == "kv_table":
			sb.WriteString(renderTableHTML(b))
		case b.Layout == "grid":
			cols := strings.Join(b.Cols, " ")
			if cols == "" {
				cols = "1fr 1fr"
			}
			sb.WriteString(`<div class="rs-card-grid" style="grid-template-columns:` + html.EscapeString(cols) + `;">`)
			for _, cd := range b.Cards {
				sb.WriteString(`<div class="rs-grid-card">`)
				sb.WriteString(`<div class="rs-card-head"><strong>` + html.EscapeString(cd.Title) + `</strong>`)
				if cd.Tag != "" {
					sb.WriteString(`<span class="rs-badge">` + html.EscapeString(cd.Tag) + `</span>`)
				}
				sb.WriteString(`</div>`)
				if cd.Subtitle != "" {
					sb.WriteString(`<div class="rs-item-sub">` + html.EscapeString(cd.Subtitle) + `</div>`)
				}
				if cd.Body != "" {
					sb.WriteString(`<div class="rs-card-body">` + formatResumeInlineHTML(strings.ReplaceAll(cd.Body, "\n", "<br/>")) + `</div>`)
				}
				sb.WriteString(`</div>`)
			}
			sb.WriteString(`</div>`)
		case len(b.Items) > 0:
			cls := "rs-items"
			if b.Layout == "timeline" {
				cls += " rs-timeline"
			}
			sb.WriteString(`<div class="` + cls + `">`)
			for _, it := range b.Items {
				sb.WriteString(`<div class="rs-item">`)
				sb.WriteString(`<div class="rs-item-head"><div class="rs-item-title-row"><strong>` + html.EscapeString(it.Title) + `</strong>`)
				if it.Subtitle != "" {
					sb.WriteString(`<span class="rs-item-sub"> · ` + html.EscapeString(it.Subtitle) + `</span>`)
				}
				if it.Badge != "" {
					sb.WriteString(`<span class="rs-badge">` + html.EscapeString(it.Badge) + `</span>`)
				}
				sb.WriteString(`</div>`)
				if it.Period != "" {
					sb.WriteString(`<span class="rs-period">` + html.EscapeString(it.Period) + `</span>`)
				}
				sb.WriteString(`</div>`)
				if len(it.Lines) > 0 {
					sb.WriteString(`<ul class="rs-bullets">`)
					for _, l := range it.Lines {
						clean := strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(l, "- "), "* "))
						sb.WriteString(`<li>` + formatResumeInlineHTML(clean) + `</li>`)
					}
					sb.WriteString(`</ul>`)
				}
				sb.WriteString(`</div>`)
			}
			sb.WriteString(`</div>`)
		case b.Layout == "bullets":
			sb.WriteString(`<ul class="rs-bullets">`)
			for _, l := range b.Lines {
				clean := strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(l, "- "), "* "))
				sb.WriteString(`<li>` + formatResumeInlineHTML(clean) + `</li>`)
			}
			sb.WriteString(`</ul>`)
		default:
			for _, l := range b.Lines {
				sb.WriteString(`<p class="rs-para">` + formatResumeInlineHTML(l) + `</p>`)
			}
		}
		sb.WriteString(`</section>`)
		return sb.String()
	}

	out.WriteString(`<div class="rs-body">`)
	for _, blk := range spec.Blocks {
		out.WriteString(renderBlock(blk))
	}
	out.WriteString(`</div></div>`)
	return out.String()
}

const ResumePrintCSS = `
  @page { size: A4; margin: 11mm 12mm; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #0f172a;
    font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Inter", system-ui, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .logos-resume-sheet {
    font-size: var(--rs-font, 10pt);
    line-height: 1.5;
    color: var(--rs-ink, #0f172a);
    width: 100%;
    box-sizing: border-box;
  }
  .logos-resume-sheet a { color: var(--rs-accent, #1d4ed8); text-decoration: none; }
  .rs-header {
    display: flex;
    align-items: center;
    gap: 14px;
    padding-bottom: 10px;
    margin-bottom: 12px;
    border-bottom: 2px solid var(--rs-accent, #1d4ed8);
  }
  .rs-header.rs-hdr-banner {
    background: var(--rs-soft, #eff6ff);
    padding: 13px 16px;
    border-radius: 6px;
    border: 1px solid var(--rs-border, #bfdbfe);
    border-bottom: 2.5px solid var(--rs-accent, #1d4ed8);
  }
  .rs-header.rs-hdr-center {
    flex-direction: column;
    text-align: center;
    justify-content: center;
  }
  .rs-header.rs-hdr-table {
    padding-bottom: 8px;
    margin-bottom: 10px;
  }
  .rs-avatar {
    width: 68px;
    height: 86px;
    object-fit: cover;
    border-radius: 4px;
    border: 1px solid var(--rs-border, #cbd5e1);
    flex-shrink: 0;
  }
  .rs-hdr-main { flex: 1; min-width: 0; }
  .rs-name {
    margin: 0 0 2px;
    font-size: 18pt;
    font-weight: 800;
    color: var(--rs-ink, #0f172a);
    letter-spacing: 0.01em;
  }
  .rs-role {
    font-size: 10.5pt;
    font-weight: 600;
    color: var(--rs-accent, #1d4ed8);
    margin-bottom: 4px;
  }
  .rs-contacts {
    font-size: 8.8pt;
    color: #475569;
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    align-items: center;
  }
  .rs-header.rs-hdr-center .rs-contacts { justify-content: center; }
  .rs-dot { opacity: 0.55; }
  .rs-summary {
    margin: 6px 0 0;
    font-size: 9.2pt;
    color: #334155;
    line-height: 1.5;
  }
  .rs-body {
    display: flex;
    flex-direction: column;
    gap: 11px;
  }
  .rs-split {
    display: grid;
    gap: 14px;
    align-items: start;
  }
  .rs-split-left {
    background: var(--rs-soft, #f8fafc);
    padding: 10px 11px;
    border-radius: 6px;
    border: 1px solid var(--rs-border, #e2e8f0);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .rs-split-right {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .rs-section {
    display: flex;
    flex-direction: column;
    gap: 5px;
    break-inside: avoid-page;
  }
  .rs-section.is-compact { gap: 3px; }
  .rs-sec-title {
    font-size: 11pt;
    font-weight: 700;
    color: var(--rs-accent, #1d4ed8);
    border-left: 3.5px solid var(--rs-accent, #1d4ed8);
    padding-left: 7px;
    margin-bottom: 3px;
    line-height: 1.25;
  }
  .tpl-academic_cv .rs-sec-title {
    border-left: none;
    padding-left: 0;
    border-bottom: 1.2px solid var(--rs-accent, #111827);
    padding-bottom: 2px;
    text-transform: none;
  }
  .rs-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 9.2pt;
  }
  .rs-table th, .rs-table td {
    padding: 5px 8px;
    text-align: left;
    vertical-align: top;
    word-break: break-word;
    line-height: 1.45;
  }
  .rs-table thead th {
    background: var(--rs-soft, #eff6ff);
    color: var(--rs-ink, #0f172a);
    font-weight: 700;
  }
  .rs-table.rs-border-solid th,
  .rs-table.rs-border-solid td {
    border: 1px solid #94a3b8;
  }
  .rs-table.rs-border-light th,
  .rs-table.rs-border-light td {
    border: 1px solid #e2e8f0;
  }
  .rs-table.rs-border-clean th,
  .rs-table.rs-border-clean td {
    border-bottom: 1px solid #e2e8f0;
  }
  .rs-items { display: flex; flex-direction: column; gap: 7px; }
  .rs-item { display: flex; flex-direction: column; gap: 2px; }
  .rs-timeline .rs-item {
    border-left: 1.5px solid var(--rs-border, #cbd5e1);
    padding-left: 9px;
  }
  .rs-item-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
  }
  .rs-item-title-row { display: flex; align-items: baseline; gap: 5px; flex-wrap: wrap; }
  .rs-item-sub { font-size: 9.2pt; color: #475569; }
  .rs-period { font-size: 8.8pt; color: #64748b; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .rs-badge {
    display: inline-block;
    font-size: 8pt;
    padding: 1px 6px;
    border-radius: 4px;
    background: var(--rs-soft, #eff6ff);
    color: var(--rs-accent, #1d4ed8);
    border: 1px solid var(--rs-border, #bfdbfe);
    font-weight: 600;
  }
  .rs-bullets {
    margin: 2px 0 0;
    padding-left: 16px;
    font-size: 9.2pt;
    color: #1e293b;
  }
  .rs-bullets li { margin: 1.5px 0; line-height: 1.45; }
  .rs-para { margin: 0; font-size: 9.2pt; color: #1e293b; line-height: 1.5; }
  .rs-card-grid { display: grid; gap: 8px; }
  .rs-grid-card {
    border: 1px solid var(--rs-border, #dbe3ee);
    border-radius: 5px;
    padding: 7px 9px;
    background: #ffffff;
  }
  .rs-card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    margin-bottom: 3px;
  }
  .rs-card-body { font-size: 8.9pt; color: #334155; line-height: 1.45; }
  .logos-resume-sheet code {
    font-family: ui-monospace, Consolas, monospace;
    font-size: 8.5pt;
    background: #f1f5f9;
    padding: 0 3px;
    border-radius: 3px;
  }
  .logos-resume-sheet .rs-inline-img {
    display: block;
    max-width: 100%;
    max-height: 112px;
    width: auto;
    height: auto;
    object-fit: cover;
    border-radius: 4px;
    margin: 2px auto;
  }
  .logos-resume-sheet .rs-figure {
    margin: 2px 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .logos-resume-sheet .rs-align-left { align-items: flex-start; }
  .logos-resume-sheet .rs-align-center { align-items: center; }
  .logos-resume-sheet .rs-align-right { align-items: flex-end; }
  .logos-resume-sheet .rs-block-img {
    max-width: 100%;
    object-fit: cover;
    border-radius: 4px;
    border: 1px solid var(--rs-border, #e2e8f0);
  }
  .logos-resume-sheet .rs-fig-cap {
    font-size: 8.5pt;
    color: #64748b;
  }
`

// RenderResumeStandaloneHTML wraps the rendered resume inside a print-ready A4 HTML document.
func RenderResumeStandaloneHTML(title string, spec *ResumeSpec) string {
	docTitle := strings.TrimSpace(title)
	if docTitle == "" && spec != nil {
		docTitle = strings.TrimSpace(spec.Profile.Name)
		if spec.Profile.Role != "" && docTitle != "" {
			docTitle += " - " + spec.Profile.Role
		}
	}
	if docTitle == "" {
		docTitle = "Logos Resume"
	}
	return "<!DOCTYPE html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><title>" +
		html.EscapeString(docTitle) +
		"</title><style>" + ResumePrintCSS + "</style></head><body>" +
		RenderResumeInnerHTML(spec) +
		"</body></html>"
}

// ResumeTool lets the AI Assistant and Workbench build preset or custom DSL resumes and export PDFs.
type ResumeTool struct {
	pdf *PDFExporter
}

func NewResumeTool(pdf *PDFExporter) *ResumeTool {
	return &ResumeTool{pdf: pdf}
}

func (t *ResumeTool) ID() string          { return "resume_builder" }
func (t *ResumeTool) Name() string        { return "Resume Builder" }
func (t *ResumeTool) ZhName() string      { return "结构化简历生成器" }
func (t *ResumeTool) Category() string    { return "document" }
func (t *ResumeTool) Description() string {
	return "根据预设模板或自定义 Logos 简历语言（DSL）生成结构化表格简历、验证格式并导出 A4 简历 PDF。"
}

func (t *ResumeTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"action": map[string]any{
				"type":        "string",
				"enum":        []string{"list_presets", "build_preset", "validate_dsl", "export_pdf"},
				"description": "操作类型：list_presets 查看预设模板；build_preset 按模板与信息生成简历代码；validate_dsl 校验自定义 DSL；export_pdf 导出 A4 简历 PDF。",
			},
			"template": map[string]any{"type": "string", "description": "预设模板 ID：classic_table | modern_split | academic_cv | executive_grid | compact_onepage"},
			"theme":    map[string]any{"type": "string", "description": "主题色系：cobalt | slate | emerald | indigo | charcoal"},
			"title":    map[string]any{"type": "string", "description": "简历标题或导出文件名"},
			"dsl":      map[string]any{"type": "string", "description": "完整的 ```resume 内部 DSL 代码或 JSON"},
			"profile":  map[string]any{"type": "object", "description": "个人信息对象 {name, role, phone, email, location, website, summary}"},
		},
		"required": []string{"action"},
	}
}

func (t *ResumeTool) Execute(ctx context.Context, caller string, params json.RawMessage) (*Result, error) {
	var p struct {
		Action   string         `json:"action"`
		Template string         `json:"template"`
		Theme    string         `json:"theme"`
		Title    string         `json:"title"`
		DSL      string         `json:"dsl"`
		Profile  *ResumeProfile `json:"profile"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		return nil, fmt.Errorf("参数格式错误: %w", err)
	}
	action := strings.ToLower(strings.TrimSpace(p.Action))
	if action == "" {
		action = "list_presets"
	}

	switch action {
	case "list_presets":
		presets := ListResumePresets()
		sort.SliceStable(presets, func(i, j int) bool { return presets[i].ID < presets[j].ID })
		return &Result{
			OK:      true,
			Summary: fmt.Sprintf("共有 %d 种内置简历框架模板", len(presets)),
			Data:    map[string]any{"presets": presets},
		}, nil

	case "build_preset":
		dsl := BuildPresetResumeDSL(p.Template, p.Profile, p.Theme)
		wrapped := WrapResumeDocument(dsl)
		spec, _ := ParseResumeDSL(dsl)
		return &Result{
			OK:              true,
			Summary:         fmt.Sprintf("已使用预设模板 %s 生成简历 DSL", p.Template),
			MarkdownSnippet: wrapped,
			Data: map[string]any{
				"dsl":      dsl,
				"markdown": wrapped,
				"spec":     spec,
			},
		}, nil

	case "validate_dsl":
		body := strings.TrimSpace(p.DSL)
		if extracted, isRes, err := ExtractResumeBlock(body); isRes {
			if err != nil {
				return &Result{OK: false, Summary: err.Error()}, err
			}
			body = extracted
		}
		spec, err := ParseResumeDSL(body)
		if err != nil {
			return &Result{OK: false, Summary: err.Error()}, err
		}
		return &Result{
			OK:      true,
			Summary: fmt.Sprintf("简历 DSL 解析成功，共 %d 个模块", len(spec.Blocks)),
			Data:    map[string]any{"spec": spec, "markdown": WrapResumeDocument(body)},
		}, nil

	case "export_pdf":
		if t.pdf == nil {
			return nil, fmt.Errorf("PDF 导出器未初始化")
		}
		md := strings.TrimSpace(p.DSL)
		if md == "" {
			md = WrapResumeDocument(BuildPresetResumeDSL(p.Template, p.Profile, p.Theme))
		} else if !strings.Contains(md, "```resume") {
			md = WrapResumeDocument(md)
		}
		ttl := strings.TrimSpace(p.Title)
		if ttl == "" && p.Profile != nil && p.Profile.Name != "" {
			ttl = p.Profile.Name + " - 简历"
		}
		if ttl == "" {
			ttl = "个人简历"
		}
		pdfPath, pdfURL, err := t.pdf.Export(ctx, ttl, "Logos Resume", md)
		if err != nil {
			return nil, err
		}
		return &Result{
			OK:      true,
			Summary: fmt.Sprintf("已生成 A4 简历 PDF《%s》", ttl),
			Artifacts: []Artifact{
				{
					Type:     "url",
					Title:    ttl + ".pdf",
					URL:      pdfURL,
					MimeType: "application/pdf",
				},
			},
			Data: map[string]any{
				"pdf_url":  pdfURL,
				"pdf_path": pdfPath,
				"title":    ttl,
			},
		}, nil

	default:
		return nil, fmt.Errorf("未知简历工具操作: %s", p.Action)
	}
}

func (e *PDFExporter) exportResumePDF(ctx context.Context, title, resumeBody string, extractErr error) (string, string, error) {
	if extractErr != nil {
		return "", "", extractErr
	}
	spec, err := ParseResumeDSL(resumeBody)
	if err != nil {
		return "", "", err
	}
	ownerID := auth.UserIDFromContext(ctx)
	resolveResumeSpecImages(spec, e.cfg, ownerID)
	_, _, artifactsDir := e.cfg.UserDirs(ownerID)
	browser := findHeadlessBrowser()
	if browser == "" {
		return "", "", fmt.Errorf("服务端未检测到无头浏览器 (Edge/Chrome/Chromium)，无法渲染简历 PDF")
	}
	tmpDir, err := os.MkdirTemp("", "logos-resume-pdf-*")
	if err != nil {
		return "", "", err
	}
	defer os.RemoveAll(tmpDir)

	htmlDoc := RenderResumeStandaloneHTML(title, spec)
	htmlPath := filepath.Join(tmpDir, "resume.html")
	if err := os.WriteFile(htmlPath, []byte(htmlDoc), 0o644); err != nil {
		return "", "", err
	}
	safeTitle := sanitizeExportFilename(title, "resume")
	outName := fmt.Sprintf("%s_%s.pdf", safeTitle, uuid.NewString()[:8])
	outPath := filepath.Join(artifactsDir, outName)
	if err := renderHTMLToPDF(ctx, browser, htmlPath, outPath); err != nil {
		return "", "", err
	}
	if ownerID != "" {
		return outPath, "/artifacts/" + ownerID + "/" + outName, nil
	}
	return outPath, "/artifacts/" + outName, nil
}
