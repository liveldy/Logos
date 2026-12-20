package tools

import (
	"context"
	_ "embed"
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

//go:embed gemini.jpg
var embeddedGeminiAvatar []byte

// Preset IDs supported by Logos Resume DSL & Workbench.
const (
	ResumeTemplateClassicGrid      = "classic_grid"
	ResumeTemplateEditorialCenter  = "editorial_center"
	ResumeTemplateSlateBand        = "slate_band"
	ResumeTemplateAcademicNavy     = "academic_navy"
	ResumeTemplateCleanAzure       = "clean_azure"
	ResumeTemplateInvoice          = "commercial_invoice"
	ResumeTemplateCertificate      = "honor_certificate"
	ResumeTemplateIDCard           = "id_badge_card"
	ResumeTemplateLetter           = "formal_letter"
	ResumeTemplateCustom           = "custom"
)

type ResumePresetInfo struct {
	ID          string `json:"id"`
	DocType     string `json:"doc_type,omitempty"`
	Name        string `json:"name"`
	NameEn      string `json:"name_en"`
	Description string `json:"description"`
	Theme       string `json:"theme"`
	Page        string `json:"page,omitempty"`
}

var builtinResumePresets = []ResumePresetInfo{
	{ID: ResumeTemplateClassicGrid, DocType: "resume", Name: "简历 · 经典方格表格式", NameEn: "Resume · Classic Box-Grid", Description: "居中大标题与严谨全框网格排版，适合技术研发、政企及规范履历投递", Theme: "charcoal", Page: "A4"},
	{ID: ResumeTemplateEditorialCenter, DocType: "resume", Name: "简历 · 雅致居中双线版", NameEn: "Resume · Editorial Centered", Description: "顶部双栏眉标与居中标题设计，双语分节副标题清爽高级", Theme: "slate", Page: "A4"},
	{ID: ResumeTemplateSlateBand, DocType: "resume", Name: "简历 · 极简灰阶首部版", NameEn: "Resume · Slate-Band", Description: "浅灰极简首部条幅搭配左时间右正文的现代对称结构", Theme: "charcoal", Page: "A4"},
	{ID: ResumeTemplateAcademicNavy, DocType: "resume", Name: "简历 · 深蓝学术科研版", NameEn: "Resume · Academic Navy CV", Description: "深海蓝醒目条幅与五栏能力概览表，适合科研、算法及学术履历", Theme: "navy", Page: "A4"},
	{ID: ResumeTemplateCleanAzure, DocType: "resume", Name: "简历 · 清爽海蓝通用版", NameEn: "Resume · Clean Azure", Description: "干净留白首部配海蓝下划线分节标题，适合各类工程与产品岗位", Theme: "azure", Page: "A4"},
	{ID: ResumeTemplateInvoice, DocType: "invoice", Name: "发票 · 商业结算发票", NameEn: "Invoice · Commercial Billing", Description: "标准电子发票（普通发票）横版版式：二维码、红章监制、购销方竖栏、8列明细与价税合计", Theme: "charcoal", Page: "A4-landscape"},
	{ID: ResumeTemplateCertificate, DocType: "certificate", Name: "证书 · 横版荣誉奖状", NameEn: "Certificate · Honor Award", Description: "横版 A4 双框礼仪版式、受奖人焦点排版与核验签章栏", Theme: "navy", Page: "A4-landscape"},
	{ID: ResumeTemplateIDCard, DocType: "id_card", Name: "卡片 · 证件与身份卡片", NameEn: "Card · ID & Credential Badge", Description: "固定比例横版证件卡面，含证件照、身份编号、部门与核验印章", Theme: "slate", Page: "card"},
	{ID: ResumeTemplateLetter, DocType: "letter", Name: "函件 · 正式证明与通知函", NameEn: "Letter · Official Notice", Description: "标准公文信头、发文字号、正文段落、落款签章一体排版", Theme: "charcoal", Page: "A4"},
}

func ListResumePresets() []ResumePresetInfo {
	out := make([]ResumePresetInfo, len(builtinResumePresets))
	copy(out, builtinResumePresets)
	return out
}

type ResumeMeta struct {
	DocType     string `json:"doc_type,omitempty"`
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
	Kind        string            `json:"kind"` // "table" | "section" | "split" | "image" | "stamp" | "divider" | "spacer"
	Title       string            `json:"title,omitempty"`
	EnTitle     string            `json:"en_title,omitempty"`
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
	StampText   string            `json:"stamp_text,omitempty"`
	StampSub    string            `json:"stamp_sub,omitempty"`
	StampColor  string            `json:"stamp_color,omitempty"`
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
	case "navy":
		base = resumeThemePalette{Primary: "#1e3a5f", SoftBg: "#f1f5f9", Border: "#cbd5e1", Ink: "#0f172a"}
	case "azure":
		base = resumeThemePalette{Primary: "#0284c7", SoftBg: "#f0f9ff", Border: "#bae6fd", Ink: "#0f172a"}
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
	reFenceResume  = regexp.MustCompile(`(?i)^` + "`{3,}" + `\s*(?:resume|fdoc)(?:\s+.*)?$`)
	reFenceClose   = regexp.MustCompile(`^` + "`{3,}" + `\s*$`)
	reAttrPair     = regexp.MustCompile(`([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))`)
	reCellDirect   = regexp.MustCompile(`\{([^\n}]+)\}`)
	reProfileVar   = regexp.MustCompile(`\{\{\s*profile\.([a-zA-Z0-9_\-\p{Han}]+)\s*\}\}`)
	reMdBold       = regexp.MustCompile(`\*\*([^\n*]+)\*\*`)
	reMdItalic     = regexp.MustCompile(`\*([^\n*]+)\*`)
	reMdCode       = regexp.MustCompile("`([^`\\n]+)`")
	reMdImage      = regexp.MustCompile(`!\[([^\]]*)\]\(([^\s)]+)\)`)
	reMdLink       = regexp.MustCompile(`\[([^\]]+)\]\((https?://[^\s)]+)\)`)
	reBrTag        = regexp.MustCompile(`(?i)<br\s*/?>`)
)

// HasResumeSuffix reports whether a KB/vault filename uses .fdoc.md or legacy .resume.md derived suffix.
func HasResumeSuffix(path string) bool {
	low := strings.ToLower(strings.TrimSpace(path))
	return strings.HasSuffix(low, ".fdoc.md") || strings.HasSuffix(low, ".resume.md")
}

// HasPlanSuffix reports whether a KB/vault filename uses the dedicated .plan.md derived suffix.
func HasPlanSuffix(path string) bool {
	return strings.HasSuffix(strings.ToLower(strings.TrimSpace(path)), ".plan.md")
}

// SplitDerivedDocExt splits a path into (stem, ext) preserving compound Logos derived suffixes and .lhw.
func SplitDerivedDocExt(p string) (string, string) {
	low := strings.ToLower(p)
	for _, suf := range []string{".fdoc.md", ".sheet.md", ".quotes.md", ".resume.md", ".plan.md", ".lhw", ".markdown", ".md"} {
		if strings.HasSuffix(low, suf) {
			return p[:len(p)-len(suf)], p[len(p)-len(suf):]
		}
	}
	ext := filepath.Ext(p)
	return strings.TrimSuffix(p, ext), ext
}

var reUnwrappedResumeDirective = regexp.MustCompile(`(?m)^\s*@(?:doc|resume|profile|table|split|section|image|stamp)(?:\s|$)`)

// ExtractResumeBlock extracts Logos Resume DSL either from a legacy ```resume block
// or directly from an unwrapped .resume.md document (unexpected stray text is ignored).
func ExtractResumeBlock(markdown string) (resumeBody string, isResume bool, err error) {
	norm := strings.TrimPrefix(strings.ReplaceAll(strings.ReplaceAll(markdown, "\r\n", "\n"), "\r", "\n"), "\uFEFF")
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

	if openIdx >= 0 {
		if closeIdx < 0 {
			closeIdx = len(lines)
		}
		body := strings.TrimSpace(strings.Join(lines[openIdx+1:closeIdx], "\n"))
		if body == "" {
			return "", true, fmt.Errorf("简历文档内容不能为空")
		}
		return body, true, nil
	}

	if reUnwrappedResumeDirective.MatchString(norm) {
		body := strings.TrimSpace(norm)
		if body == "" {
			return "", true, fmt.Errorf("简历文档内容不能为空")
		}
		return body, true, nil
	}
	trimmed := strings.TrimSpace(norm)
	if strings.HasPrefix(trimmed, "{") && strings.Contains(trimmed, `"profile"`) && strings.Contains(trimmed, `"blocks"`) {
		return trimmed, true, nil
	}
	return "", false, nil
}

// ValidateResumeKBDocument validates legacy/explicit resume content; unexpected non-directive lines are ignored cleanly.
func ValidateResumeKBDocument(markdown string) error {
	return ValidateResumeKBDocumentForPath("", markdown)
}

// ValidateResumeKBDocumentForPath validates a document when its path has .resume.md or its content uses Resume DSL.
func ValidateResumeKBDocumentForPath(docPath, markdown string) error {
	body, isResume, err := ExtractResumeBlock(markdown)
	if !isResume && !HasResumeSuffix(docPath) {
		return nil
	}
	if err != nil {
		return err
	}
	if strings.TrimSpace(body) == "" {
		body = strings.TrimSpace(markdown)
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

// WrapResumeDocument normalizes raw Resume DSL cleanly without any outer markdown code fence.
func WrapResumeDocument(dslBody string) string {
	norm := strings.TrimPrefix(strings.ReplaceAll(strings.ReplaceAll(dslBody, "\r\n", "\n"), "\r", "\n"), "\uFEFF")
	lines := strings.Split(norm, "\n")
	if len(lines) >= 2 && reFenceResume.MatchString(strings.TrimSpace(lines[0])) {
		end := len(lines)
		for i := 1; i < len(lines); i++ {
			if reFenceClose.MatchString(strings.TrimSpace(lines[i])) {
				end = i
				break
			}
		}
		norm = strings.Join(lines[1:end], "\n")
	}
	return strings.TrimSpace(norm)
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

func applyCellDirectiveToken(cell *ResumeTableCell, key, val string) bool {
	k := strings.ToLower(strings.TrimSpace(key))
	v := strings.TrimSpace(val)
	switch k {
	case "colspan", "cs":
		if n, err := strconv.Atoi(v); err == nil && n > 1 && n <= 12 && cell != nil {
			cell.ColSpan = n
		}
		return true
	case "rowspan", "rs":
		if n, err := strconv.Atoi(v); err == nil && n > 1 && n <= 12 && cell != nil {
			cell.RowSpan = n
		}
		return true
	case "align":
		if (v == "left" || v == "center" || v == "right") && cell != nil {
			cell.Align = v
		}
		return true
	case "bold", "b":
		if cell != nil {
			cell.Bold = v == "" || v == "true" || v == "1"
		}
		return true
	case "muted":
		if cell != nil {
			cell.Muted = v == "" || v == "true" || v == "1"
		}
		return true
	case "bg":
		if reSafeHexColor.MatchString(v) && cell != nil {
			cell.Bg = v
		}
		return true
	case "w", "width":
		if reSafeCSSDim.MatchString(v) && cell != nil {
			cell.Width = v
		}
		return true
	default:
		return false
	}
}

func parseTableCell(raw string, p *ResumeProfile) ResumeTableCell {
	cell := ResumeTableCell{}
	clean := reCellDirect.ReplaceAllStringFunc(raw, func(tok string) string {
		inner := strings.TrimSpace(tok[1 : len(tok)-1])
		if inner == "" {
			return tok
		}
		parts := strings.FieldsFunc(inner, func(r rune) bool {
			return r == ';' || r == ' ' || r == '\t'
		})
		if len(parts) == 0 {
			return tok
		}
		type kvPair struct{ k, v string }
		parsed := make([]kvPair, 0, len(parts))
		for _, part := range parts {
			k, v, _ := strings.Cut(part, "=")
			if !applyCellDirectiveToken(nil, k, v) {
				return tok
			}
			parsed = append(parsed, kvPair{k: k, v: v})
		}
		for _, pr := range parsed {
			applyCellDirectiveToken(&cell, pr.k, pr.v)
		}
		return ""
	})
	decoded := reBrTag.ReplaceAllString(strings.TrimSpace(clean), "\n")
	cell.Text = interpolateProfileVars(decoded, p)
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
			Template:    ResumeTemplateClassicGrid,
			Theme:       "charcoal",
			Title:       "个人简历",
			Page:        "A4",
			FontSize:    "10pt",
			HeaderStyle: "grid_title",
			TableBorder: "solid",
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
		if ln == "@doc" || strings.HasPrefix(ln, "@doc ") || ln == "@resume" || strings.HasPrefix(ln, "@resume ") {
			flushBlock()
			mode = modeMeta
			attrSrc := strings.TrimPrefix(ln, "@doc")
			if strings.HasPrefix(ln, "@resume") {
				attrSrc = strings.TrimPrefix(ln, "@resume")
			}
			attrs := parseDirectiveAttrs(attrSrc)
			if v := attrs["type"]; v != "" {
				spec.Meta.DocType = v
			}
			if v := attrs["template"]; v != "" {
				spec.Meta.Template = v
			}
			if v := attrs["theme"]; v != "" {
				spec.Meta.Theme = v
			}
			if v := attrs["accent"]; v != "" {
				spec.Meta.Accent = v
			}
			if v := attrs["title"]; v != "" {
				spec.Meta.Title = v
			}
			if v := attrs["page"]; v != "" {
				spec.Meta.Page = v
			}
			if v := attrs["header_style"]; v != "" {
				spec.Meta.HeaderStyle = v
			}
			if v := attrs["table_border"]; v != "" {
				spec.Meta.TableBorder = v
			}
			continue
		}
		if ln == "@stamp" || strings.HasPrefix(ln, "@stamp ") {
			flushBlock()
			attrs := parseDirectiveAttrs(strings.TrimPrefix(ln, "@stamp"))
			blk := ResumeBlock{
				Kind:       "stamp",
				StampText:  attrs["text"],
				StampSub:   attrs["sub"],
				StampColor: attrs["color"],
				Align:      attrs["align"],
			}
			if blk.StampText == "" {
				blk.StampText = "核验签章"
			}
			if inSplit && curSplit != nil {
				if splitSide == "left" {
					curSplit.LeftBlocks = append(curSplit.LeftBlocks, blk)
				} else {
					curSplit.RightBlocks = append(curSplit.RightBlocks, blk)
				}
			} else {
				spec.Blocks = append(spec.Blocks, blk)
			}
			continue
		}
		if ln == "@divider" || strings.HasPrefix(ln, "@divider ") {
			flushBlock()
			blk := ResumeBlock{Kind: "divider"}
			if inSplit && curSplit != nil {
				if splitSide == "left" {
					curSplit.LeftBlocks = append(curSplit.LeftBlocks, blk)
				} else {
					curSplit.RightBlocks = append(curSplit.RightBlocks, blk)
				}
			} else {
				spec.Blocks = append(spec.Blocks, blk)
			}
			continue
		}
		if ln == "@spacer" || strings.HasPrefix(ln, "@spacer ") {
			flushBlock()
			attrs := parseDirectiveAttrs(strings.TrimPrefix(ln, "@spacer"))
			h := attrs["height"]
			if h == "" || !reSafeCSSDim.MatchString(h) {
				h = "14px"
			}
			blk := ResumeBlock{Kind: "spacer", Height: h}
			if inSplit && curSplit != nil {
				if splitSide == "left" {
					curSplit.LeftBlocks = append(curSplit.LeftBlocks, blk)
				} else {
					curSplit.RightBlocks = append(curSplit.RightBlocks, blk)
				}
			} else {
				spec.Blocks = append(spec.Blocks, blk)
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
				EnTitle: attrs["en_title"],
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
					spec.Profile.Summary = reBrTag.ReplaceAllString(v, "\n")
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
		spec.Meta.Template = ResumeTemplateClassicGrid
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
		Name:     "Gemini",
		Role:     "AI 编程智能体 · 全栈架构与科研协作专家",
		Phone:    "(+1) Gemini-AI",
		Email:    "gemini@deepmind.example",
		Location: "Google DeepMind · 云端工作区",
		Website:  "https://deepmind.google/technologies/gemini/",
		Avatar:   "/gemini.jpg",
		Summary:  "擅长跨模态逻辑推理、高并发全栈系统研发与自动化质量验证，致力于以清晰、严谨、可追溯的方式交付可靠工程。<br>坚持深入理解需求边界、持续演进技术架构，并通过高质量人机协同提升研发与知识创作效率。",
	}
	extraDefaults := []ResumeProfileExtra{
		{Key: "role_short", Value: "AI 智能体"},
		{Key: "since", Value: "2023-12"},
		{Key: "exp_years", Value: "3 年+ 多代演进"},
		{Key: "origin", Value: "Google DeepMind"},
		{Key: "track", Value: "原生多模态"},
		{Key: "school", Value: "Google DeepMind Research · Gemini 实验室"},
		{Key: "degree", Value: "前沿大模型"},
		{Key: "major", Value: "多模态推理与全栈工程系统"},
	}
	p.Extra = extraDefaults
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
		if strings.TrimSpace(profile.Avatar) != "" {
			p.Avatar = strings.TrimSpace(profile.Avatar)
		}
		if strings.TrimSpace(profile.Summary) != "" {
			p.Summary = strings.ReplaceAll(strings.TrimSpace(profile.Summary), "\n", "<br>")
		}
		if len(profile.Extra) > 0 {
			merged := map[string]string{}
			for _, ex := range extraDefaults {
				merged[ex.Key] = ex.Value
			}
			for _, ex := range profile.Extra {
				if strings.TrimSpace(ex.Key) != "" && strings.TrimSpace(ex.Value) != "" {
					merged[strings.TrimSpace(ex.Key)] = strings.TrimSpace(ex.Value)
				}
			}
			var nextExtra []ResumeProfileExtra
			seen := map[string]bool{}
			for _, ex := range extraDefaults {
				nextExtra = append(nextExtra, ResumeProfileExtra{Key: ex.Key, Value: merged[ex.Key]})
				seen[ex.Key] = true
			}
			for _, ex := range profile.Extra {
				k := strings.TrimSpace(ex.Key)
				if k != "" && !seen[k] && strings.TrimSpace(ex.Value) != "" {
					nextExtra = append(nextExtra, ResumeProfileExtra{Key: k, Value: strings.TrimSpace(ex.Value)})
				}
			}
			p.Extra = nextExtra
		}
	}

	tpl := strings.TrimSpace(templateID)
	if tpl == "" {
		tpl = ResumeTemplateClassicGrid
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
		theme = "charcoal"
	}

	switch tpl {
	case ResumeTemplateInvoice:
		return `@doc type="invoice"
template: commercial_invoice
theme: charcoal
title: 电子发票（普通发票）
page: A4-landscape
font_size: 9.8pt
header_style: cn_invoice
table_border: solid
@end

@profile
name: 知明 Logos 科技有限公司
role: 26310000000100248861
phone: 2026年12月21日
email: 示例开票员
location: 示例采购单位 | 91000000MA00TEST01
website: 知明 Logos 科技有限公司 | 91000000MA00LOGO02
summary: ⊗ 壹佰零陆圆整 | ¥106.00 | ¥100.00 | ¥6.00
@end

@table title="电子发票明细" cols="24%,15%,7%,8%,11%,12%,11%,12%" border="clean"
@header 项目名称 | 规格型号 | 单位 | 数量 | 单价 | 金额 | 税率/征收率 | 税额
| *软件服务*云端知识库授权 | Standard | 套 | {align=right} 1 | {align=right} 80.00 | {align=right} 80.00 | {align=center} 6% | {align=right} 4.80 |
| *技术服务*部署与培训支持 | Online | 次 | {align=right} 1 | {align=right} 20.00 | {align=right} 20.00 | {align=center} 6% | {align=right} 1.20 |
@end

@section title="备注" layout="text"
本样本为知明 Logos 格式化文档内置演示数据，无真实税务效力。
@end`
	case ResumeTemplateCertificate:
		return fmt.Sprintf(`@doc type="certificate"
template: honor_certificate
theme: navy
title: 荣誉证书
page: A4-landscape
font_size: 13pt
header_style: cn_certificate
table_border: clean
@end

@profile
name: %s
role: 2026年知明平台创新年会
phone: 知明 Logos 创新研究院
email: 2026年12月
location: 知明平台用户协作中心
website: 同学
summary: 你完成的创新实践项目“知明 Logos 多端智能协同知识平台”荣获2026年知明平台创新年会“优秀案例”，指导导师：知明技术委员会。
@end

@section title="" layout="text"
特发此证，以资鼓励。
@end`, p.Name)
	case ResumeTemplateIDCard:
		return fmt.Sprintf(`@doc type="id_card"
template: id_badge_card
theme: %s
title: 知明 Logos 身份凭证卡
page: card
font_size: 9.6pt
header_style: card_split
table_border: clean
@end

@profile
name: %s
role: %s
phone: ID: LG-2026-042
email: %s
location: 核心架构与研发中心
website: 有效期至 2028-12-31
avatar: %s
@end

@table cols="30%%,70%%" border="clean"
| {bold muted} 证件编号 | LG-2026-042 |
| {bold muted} 所属部门 | {{profile.location}} |
| {bold muted} 电子邮箱 | {{profile.email}} |
| {bold muted} 有效期限 | {{profile.website}} |
@end

@stamp text="在册有效" sub="LOGOS PASS" color="#047857" align="right"`, theme, p.Name, p.Role, p.Email, p.Avatar)
	case ResumeTemplateLetter:
		return fmt.Sprintf(`@doc type="letter"
template: formal_letter
theme: %s
title: 正式通知函
page: A4
font_size: 10.2pt
header_style: letter_head
table_border: clean
@end

@profile
name: 知明 Logos 平台办公室
role: 函件编号：LG-N-2026-102
phone: 2026 年 12 月 21 日
location: 上海市浦东新区
@end

@section title="致：相关协作团队与项目成员" layout="text"
现就知明 Logos 平台格式化文档规范升级事宜通知如下：

- 原简历文档格式统一升级为 **格式化文档（.fdoc.md）**，完整支持简历、发票、证书、证件卡片及正式函件五类结构化预设。
- 历史 .resume.md 文档仍可正常打开与导出，新建与另存文档将默认保存为 .fdoc.md。
@end

@spacer height="28px"

@stamp text="正式签发" sub="2026-12-21" color="#334155" align="right"`, theme)
	}

	var b strings.Builder
	b.WriteString("@doc type=\"resume\"\n")
	b.WriteString("template: " + tpl + "\n")
	b.WriteString("theme: " + theme + "\n")
	b.WriteString("page: A4\n")
	b.WriteString("font_size: 9.8pt\n")
	switch tpl {
	case ResumeTemplateEditorialCenter:
		b.WriteString("header_style: editorial_center\n")
		b.WriteString("table_border: clean\n")
	case ResumeTemplateSlateBand:
		b.WriteString("header_style: slate_band\n")
		b.WriteString("table_border: clean\n")
	case ResumeTemplateAcademicNavy:
		b.WriteString("header_style: navy_bar\n")
		b.WriteString("table_border: light\n")
	case ResumeTemplateCleanAzure:
		b.WriteString("header_style: clean_right\n")
		b.WriteString("table_border: clean\n")
	default:
		b.WriteString("header_style: grid_title\n")
		b.WriteString("table_border: solid\n")
	}
	b.WriteString("@end\n\n")

	b.WriteString("@profile\n")
	b.WriteString("name: " + p.Name + "\n")
	b.WriteString("role: " + p.Role + "\n")
	b.WriteString("phone: " + p.Phone + "\n")
	b.WriteString("email: " + p.Email + "\n")
	b.WriteString("location: " + p.Location + "\n")
	b.WriteString("website: " + p.Website + "\n")
	if p.Avatar != "" {
		b.WriteString("avatar: " + p.Avatar + "\n")
	}
	b.WriteString("summary: " + p.Summary + "\n")
	for _, ex := range p.Extra {
		if ex.Key != "" && ex.Value != "" {
			b.WriteString(ex.Key + ": " + ex.Value + "\n")
		}
	}
	b.WriteString("@end\n\n")

	switch tpl {
	case ResumeTemplateEditorialCenter:
		b.WriteString(`@section title="工作经验" en_title="WORK EXPERIENCE" layout="cards"
@item title="知明 Logos · 多端智能工程平台" subtitle="首席 AI 研发架构师" period="2024-06 ~ 至今"
- 主导高并发 Go 服务架构与 React/TypeScript、Wails 桌面端、Android 移动端三端协同演进，保障核心工作流稳定交付。
- 设计声明式科学绘图内核（信号流图 / 方框图 / 物理电路 / 地质剖面）与严格固定 A4 排版简历引擎，端到端零偏移渲染。
@end
@item title="Google DeepMind · 多模态协同实验室" subtitle="智能体系统工程师" period="2023-12 ~ 2024-05"
- 搭建高可靠沙盒工具调用协议、长上下文代码检索管线与自动化回归验证体系，复杂任务一次性通过率显著提升。
@end
@end

@section title="项目经历" en_title="PROJECT EXPERIENCE" layout="cards"
@item title="Logos 多端知识库与教学协同体系" subtitle="核心负责人" period="2025-01 ~ 至今"
- 构筑「总控规划 + 分讲子智能体」1对1 教学框架与书籍章节知识沉淀链路，打通公式编辑、文档转换与 PDF 导出。
- 实现个人资源仓图像内联解析与本地桌面端无头 PDF 打印流水线，全面适配离线便携与云端协同双模式。
@end
@end

@section title="教育背景" en_title="EDUCATION" layout="cards"
@item title="Google DeepMind Research" subtitle="多模态推理与全栈工程体系（核心研究架构）" period="2023-12 ~ 至今"
主修跨模态理解、程序综合推理、分布式系统设计与人机协作工程规范。
@end
@end

@section title="技能特长" en_title="SKILLS" layout="text"
后端架构 :: Go、SQLite WAL、高并发 REST/SSE 服务、Linux 自动化运维部署
前端跨端 :: TypeScript、React、Vite、Wails WebView2、Android Kotlin WebView
AI 与文档 :: 多模型智能体编排、Logos Markdown/LaTeX、结构化简历引擎与科学绘图
@end

@section title="自我评价" en_title="PROFILE" layout="text"
{{profile.summary}}
@end`)

	case ResumeTemplateSlateBand:
		b.WriteString(`@section title="工作经验" en_title="WORK EXPERIENCE" layout="cards"
@item title="知明 Logos · 多端智能工程平台" subtitle="首席 AI 研发架构师" period="2024-06 ~ 至今"
- 负责服务端 Go 核心业务与桌面端/Android/Web 三端功能共创，主导文档转换、聚合搜索、测验与简历系统建设。
- 落地固定 A4 排版渲染引擎与流式应用内更新管道，持续优化多端响应速度与视觉一致度。
- 建立从静态类型检查到真实浏览器自动化验收的全链路质量门禁。
@end
@item title="Google DeepMind · 多模态协同实验室" subtitle="智能体系统工程师" period="2023-12 ~ 2024-05"
- 构建工具调用追踪、精确代码重构与多模态图像解析工作流，沉淀标准工程实践规范。
@end
@end

@section title="项目经历" en_title="PROJECT EXPERIENCE" layout="cards"
@item title="Logos 智能教研与资源仓集成系统" subtitle="系统负责人" period="2025-01 ~ 至今"
- 完成资源仓内部链接与外部图像统一安全解析、桌面端离线 PDF 内联打包与表格头像自动去重机制。
- 设计简洁专注的可选工作台机制，将结构化工具生成全部交由 AI 助手闭环处理。
@end
@end

@section title="教育背景" en_title="EDUCATION" layout="cards"
@item title="Google DeepMind Research" subtitle="多模态推理与全栈工程体系（核心研究架构）" period="2023-12 ~ 至今"
深耕程序综合推理、知识图谱检索优化与跨学科可视化渲染引擎研发。
@end
@end

@section title="技能特长" en_title="SKILLS" layout="text"
工程后端 :: Go、SQLite WAL、高并发 API、SSH/SFTP 自动化构建与发布
前端多端 :: React、TypeScript、CSS 固定排版与比例缩放视口设计
智能协作 :: 工具编排、长文档结构分析、LaTeX 公式与多模态图像理解
@end

@section title="自我评价" en_title="PROFILE" layout="text"
{{profile.summary}}
@end`)

	case ResumeTemplateAcademicNavy:
		b.WriteString(`@section title="核心能力 / 评测概况" layout="table" cols="20%,20%,20%,20%,20%" border="light"
@header 代码推理 | 多模态理解 | 工程架构 | 科学绘图 | 端到端交付
99.2 | 98.6 | 99.0 | 97.8 | 100%
@end

@section title="教育背景" layout="cards"
@item title="Google DeepMind Research" subtitle="多模态推理与全栈工程（核心架构体系）" period="2023-12 ~ 至今"
聚焦程序分析、符号-神经混合推理、多端知识工作台系统及高性能科学可视化研发。
@end
@end

@section title="科研实践" layout="cards"
@item title="Logos · 智能辅助学习与科学绘图课题" subtitle="核心研发智能体" period="2024-06 ~ 至今"
- 主导实现物理力学电路、控制信号流图、几何作图与地质剖面矢量内核，全平台保持一致 SVG 渲染输出。
- 构建 1 对 1 教学总控与子智能体协同范式，支持知识点书籍化整理与自动测验评分。
- 制定结构化简历声明式语法与固定 A4 无头排版导出协议，确保文档与 PDF 严格对齐。
@end
@item title="多模态长文档智能解析专项" subtitle="算法协作成员" period="2023-12 ~ 2024-05"
- 协同 RapidOCR、LaTeX-OCR 与 Python 文档解析 Worker，完成 PPTX/XLSX/PDF 到标准化 Markdown 的保真迁移。
- 建立检索排序优化与引用溯源校验机制，显著降低长上下文幻觉率。
@end
@end

@section title="项目经历" layout="cards"
@item title="跨平台离线便携知识工作台" subtitle="技术负责人" period="2024-10 ~ 至今"
- 实现标准版与单文件离线便携版双态数据隔离构建，完整保留本地 AI 协同、PDF 导出与词汇记忆练习体验。
- 打通应用内流式更新与安装进度回传，消除传统下载跳转带来的交互割裂感。
@end
@end

@section title="技能特长" layout="text"
理论基础 :: 多模态 Transformer 推理、程序静态分析、检索增强生成（RAG）
系统研发 :: Go 并发架构、React/TypeScript、Wails 桌面与 Android 混合引擎
科研工具 :: LaTeX 数学排版、PyMuPDF、矢量绘图 DSL、端到端自动化验证
@end

@section title="自我评价" layout="text"
{{profile.summary}}
@end`)

	case ResumeTemplateCleanAzure:
		b.WriteString(`@section title="教育背景" layout="cards"
@item title="Google DeepMind Research" subtitle="多模态推理与全栈工程体系" period="2023-12 ~ 至今"
主修大型多模态模型逻辑推理、全栈系统工程架构及高精度自动化软件测试验证。
结合人机协同工作流，在复杂代码重构、科学可视化与多端文档排版场景持续稳定产出。
@end
@end

@section title="工作经验" layout="cards"
@item title="知明 Logos · 多端智能工程平台" subtitle="首席 AI 研发架构师" period="2024-06 ~ 至今"
- 负责服务端 Go 核心业务与桌面端/Android/Web 三端功能开发，持续迭代知识库、资源仓与工作台模块。
- 优化科学绘图、记忆曲线、1 对 1 教学及声明式简历系统体验，实现全平台固定比例高清预览。
- 统筹流式更新、安全锁与权限审批机制，保障生产环境高并发稳定运行。
@end
@item title="Google DeepMind · 多模态协同实验室" subtitle="智能体系统工程师" period="2023-12 ~ 2024-05"
- 设计工具协议与跨文档检索链路，提升长工程上下文中的定位与修bug效率。
- 梳理文档解析、多语言国际化（i18n）与无障碍朗读交互规范，提升团队交付速度。
@end
@end

@section title="项目经历" layout="cards"
@item title="Logos 统一简历引擎与资源仓联动系统" subtitle="核心负责人" period="2025-01 ~ 至今"
- 打造桌面端与移动端无偏差的固定 A4 排版视口及自适应等比缩放条，彻底消除跨屏重排错位。
- 实现个人资源仓图像安全引用及服务器/本地桌面端的自动化 Base64 PDF 导出嵌入。
@end
@end

@section title="技能特长" layout="text"
工程后端 :: Go、SQLite WAL、REST/SSE 实时流、Linux 服务部署运维
前端跨端 :: TypeScript、React、Vite、Wails WebView2、Android Kotlin
AI 与绘图 :: 工具编排、Logos Markdown/LaTeX、科学矢量绘图、多模型协同
质量验证 :: Go 测试套件、TSC 类型检查、真实浏览器多视口截图巡检
@end

@section title="自我评价" layout="text"
{{profile.summary}}
@end`)

	default: // classic_grid (Image 1)
		b.WriteString(`@table cols="14%,26%,14%,27%,19%" border="solid"
| {align=center}姓名 | {{profile.name}} | {align=center}身份定位 | {{profile.role_short}} | {rowspan=4;align=center}![头像]({{profile.avatar}}) |
| {align=center}诞生时间 | {{profile.since}} | {align=center}演进周期 | {{profile.exp_years}} |
| {align=center}所属机构 | {{profile.origin}} | {align=center}技术路线 | {{profile.track}} |
| {align=center}研发基地 | {colspan=3}{{profile.school}} |
| {align=center}能力层级 | {{profile.degree}} | {align=center}专业方向 | {colspan=2}{{profile.major}} |
| {align=center}联系渠道 | {{profile.phone}} | {align=center}电子邮箱 | {colspan=2}{{profile.email}} |
| {align=center}服务定位 | {colspan=4}{{profile.role}} |
| {align=center}教育背景 | {colspan=4}2023-12 ~ 至今 :: Google DeepMind :: 多模态通用智能体系<br>主修跨模态理解、程序综合推理、高并发架构设计与科学计算可视化。<br>在知明 Logos 平台完整实践「知识库管理—AI 智能体协同—标准化验证」闭环。 |
| {align=center}工作经验 | {colspan=4}2024-06 ~ 至今 :: 知明 Logos 工程平台 :: 首席 AI 研发架构师<br>• 负责 Go 高并发服务端及 Windows 桌面端、Android 移动端、Web 三端一体化协同研发。<br>• 落地文档转换器、聚合搜索、科学绘图引擎及固定 A4 排版简历体系，保障跨端绝对一致。<br>• 构建端到端类型校验、单元测试及真实浏览器自动化巡检体系，确保每次更新零回归。<br>---<br>2023-12 ~ 2024-05 :: Google DeepMind 多模态实验室 :: 智能体系统工程师<br>• 研发工具调用协议与沙盒检索工作流，支持超长上下文精确代码定位与重构。<br>• 完善多语言（中文/英文/自定义语言包）切换与实时后台通知通道。 |
| {align=center}项目经历 | {colspan=4}2025-01 ~ 至今 :: Logos 简历排版引擎与资源仓联动体系 :: 核心负责人<br>• 设计固定 A4 比例视口与桌面/移动双端 PDF 导出架构，实现个人资源仓图片零感知嵌入。<br>• 建立全助手接管的代码排版模式，简化前端填表流程并实现严格纯净的简历文档归档。<br>---<br>2024-04 ~ 2024-12 :: 1对1智能教学与词汇记忆工作台 :: 核心贡献者<br>完成多智能体协同教学课程库、专有字母键盘及牛津/柯林斯词典集成。 |
| {align=center}技能特长 | {colspan=4}后端工程 :: Go、SQLite WAL、高并发 API、SSE 实时流、Linux 服务部署<br>跨端开发 :: TypeScript、React、Vite、Wails WebView2、Android Kotlin<br>AI 与文档 :: 多模型协同编排、Logos Markdown/LaTeX、科学绘图、结构化简历<br>质量体系 :: Go 单元测试、TypeScript 静态检查、多端构建与真实视口回归验收 |
| {align=center}自我评价 | {colspan=4}{{profile.summary}} |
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
	return low == "/gemini.jpg" ||
		low == "gemini.jpg" ||
		strings.HasPrefix(low, "http://") ||
		strings.HasPrefix(low, "https://") ||
		strings.HasPrefix(low, "data:image/") ||
		strings.HasPrefix(low, "vault://") ||
		strings.HasPrefix(low, "/api/auth/storage/download") ||
		strings.HasPrefix(low, "/uploads/") ||
		strings.HasPrefix(low, "/artifacts/")
}

func resolveServerVaultImageDataURI(cfg *config.Config, ownerID, rawSrc string) string {
	u := strings.TrimSpace(rawSrc)
	if u == "" {
		return rawSrc
	}
	low := strings.ToLower(u)
	if low == "/gemini.jpg" || low == "gemini.jpg" {
		if len(embeddedGeminiAvatar) > 0 {
			return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(embeddedGeminiAvatar)
		}
		return u
	}
	if strings.HasPrefix(low, "data:image/") {
		return u
	}
	if cfg == nil {
		return rawSrc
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
	if spec == nil {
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

func formatResumeLineHTML(raw string) string {
	tr := strings.TrimSpace(raw)
	if tr == "---" {
		return `<hr class="rs-cell-hr" />`
	}
	if strings.HasPrefix(tr, "• ") || strings.HasPrefix(tr, "- ") || strings.HasPrefix(tr, "* ") {
		body := strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(strings.TrimPrefix(tr, "• "), "- "), "* "))
		return `<div class="rs-cbullet"><span class="rs-cdot">•</span><span>` + formatResumeInlineHTML(body) + `</span></div>`
	}
	if strings.Contains(tr, " :: ") {
		parts := strings.Split(tr, " :: ")
		if len(parts) == 3 {
			return `<div class="rs-row3"><span class="rs-r3-l">` + formatResumeInlineHTML(parts[0]) +
				`</span><strong class="rs-r3-c">` + formatResumeInlineHTML(parts[1]) +
				`</strong><span class="rs-r3-r">` + formatResumeInlineHTML(parts[2]) + `</span></div>`
		}
		if len(parts) == 2 {
			return `<div class="rs-kv-line"><strong>` + formatResumeInlineHTML(parts[0]) +
				`</strong><span class="rs-kv-sep">|</span><span>` + formatResumeInlineHTML(parts[1]) + `</span></div>`
		}
	}
	return `<div class="rs-cline">` + formatResumeInlineHTML(tr) + `</div>`
}

func formatResumeCellHTML(raw string) string {
	norm := reBrTag.ReplaceAllString(strings.ReplaceAll(strings.ReplaceAll(raw, "\r\n", "\n"), "\r", "\n"), "\n")
	lines := strings.Split(norm, "\n")
	if len(lines) == 1 && !strings.Contains(norm, " :: ") && strings.TrimSpace(norm) != "---" &&
		!strings.HasPrefix(strings.TrimSpace(norm), "• ") && !strings.HasPrefix(strings.TrimSpace(norm), "- ") {
		return formatResumeInlineHTML(norm)
	}
	var out strings.Builder
	out.WriteString(`<div class="rs-cell-stack">`)
	for _, ln := range lines {
		if strings.TrimSpace(ln) == "" {
			continue
		}
		out.WriteString(formatResumeLineHTML(ln))
	}
	out.WriteString(`</div>`)
	return out.String()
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
	avatarHTML := ""
	if showHeaderAvatar {
		avatarHTML = `<img class="rs-avatar" src="` + html.EscapeString(avatarTarget) + `" alt="avatar" />`
	}
	hdrStyle := strings.ToLower(strings.TrimSpace(spec.Meta.HeaderStyle))
	nameVal := spec.Profile.Name
	if nameVal == "" {
		nameVal = spec.Meta.Title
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
	if spec.Profile.Website != "" && hdrStyle != "editorial_center" && hdrStyle != "slate_band" && hdrStyle != "navy_bar" && hdrStyle != "clean_right" {
		contacts = append(contacts, `<a href="`+html.EscapeString(spec.Profile.Website)+`" target="_blank" rel="noreferrer">`+html.EscapeString(spec.Profile.Website)+`</a>`)
	}
	extraMap := map[string]string{}
	for _, ex := range spec.Profile.Extra {
		if ex.Key != "" && ex.Value != "" {
			extraMap[strings.ToLower(ex.Key)] = ex.Value
		}
	}

	if hdrStyle == "cn_invoice" {
		bParts := strings.Split(spec.Profile.Location, "|")
		buyerName, buyerTax := "示例采购单位", "91000000MA00TEST01"
		if len(bParts) > 0 && strings.TrimSpace(bParts[0]) != "" {
			buyerName = strings.TrimSpace(bParts[0])
		}
		if len(bParts) > 1 && strings.TrimSpace(bParts[1]) != "" {
			buyerTax = strings.TrimSpace(bParts[1])
		}
		sParts := strings.Split(spec.Profile.Website, "|")
		sellerName, sellerTax := spec.Profile.Name, "91000000MA00LOGO02"
		if len(sParts) > 0 && strings.TrimSpace(sParts[0]) != "" {
			sellerName = strings.TrimSpace(sParts[0])
		}
		if len(sParts) > 1 && strings.TrimSpace(sParts[1]) != "" {
			sellerTax = strings.TrimSpace(sParts[1])
		}
		tParts := strings.Split(spec.Profile.Summary, "|")
		capTotal, lowTotal, sumAmt, sumTax := "⊗ 壹佰零陆圆整", "¥106.00", "¥100.00", "¥6.00"
		if len(tParts) >= 4 {
			capTotal, lowTotal, sumAmt, sumTax = strings.TrimSpace(tParts[0]), strings.TrimSpace(tParts[1]), strings.TrimSpace(tParts[2]), strings.TrimSpace(tParts[3])
		}
		var rowsHTML strings.Builder
		var notesTxt string
		for _, blk := range spec.Blocks {
			if blk.Kind == "table" || blk.Layout == "table" {
				for _, r := range blk.Rows {
					if r.IsHeader {
						continue
					}
					rowsHTML.WriteString("<tr>")
					for _, c := range r.Cells {
						al := c.Align
						if al == "" {
							al = "left"
						}
						rowsHTML.WriteString(`<td style="text-align:` + al + `">` + formatResumeCellHTML(c.Text) + `</td>`)
					}
					rowsHTML.WriteString("</tr>")
				}
			}
			if blk.Kind == "section" && strings.Contains(blk.Title, "备注") {
				notesTxt = html.EscapeString(strings.Join(blk.Lines, " "))
			}
		}
		return `<div class="logos-resume-sheet page-landscape tpl-cn-invoice"><div class="rs-cn-inv-top"><div class="rs-cn-inv-qrbox"><svg class="rs-cn-qr" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff"/><path d="M1 1h7v7H1zM2 2v5h5V2zM3 3h3v3H3zM13 1h7v7h-7zM14 2v5h5V2zM15 3h3v3h-3zM1 13h7v7H1zM2 14v5h5v-5zM3 15h3v3H3z" fill="#0f172a"/><path d="M10 1h1v2h-1zM10 5h2v2h-2zM9 9h3v1H9zM1 10h3v1H1zM6 10h2v2H6zM13 10h2v1h-2zM17 10h3v2h-3zM10 13h2v3h-2zM14 13h2v2h-2zM18 14h2v2h-2zM12 17h3v2h-3zM17 17h3v3h-3z" fill="#0f172a"/></svg></div><div class="rs-cn-inv-center"><svg class="rs-cn-oval-seal" viewBox="0 0 180 110"><ellipse cx="90" cy="55" rx="82" ry="48" fill="none" stroke="#b91c1c" stroke-width="3.2" opacity="0.76"/><ellipse cx="90" cy="55" rx="76" ry="42" fill="none" stroke="#b91c1c" stroke-width="1.2" opacity="0.65"/><text x="90" y="39" text-anchor="middle" fill="#b91c1c" font-size="13" font-weight="700" opacity="0.82">电子发票监制</text><text x="90" y="61" text-anchor="middle" fill="#b91c1c" font-size="12" font-weight="700" opacity="0.82">演示专用章</text><text x="90" y="81" text-anchor="middle" fill="#b91c1c" font-size="11" font-weight="600" opacity="0.78">知明 LOGOS</text></svg><h1 class="rs-cn-inv-title">` + html.EscapeString(spec.Meta.Title) + `</h1><div class="rs-cn-inv-double-rule"></div></div><div class="rs-cn-inv-meta"><div><span class="rs-cn-red-lbl">发票号码：</span><span class="mono">` + html.EscapeString(spec.Profile.Role) + `</span></div><div><span class="rs-cn-red-lbl">开票日期：</span><span>` + html.EscapeString(spec.Profile.Phone) + `</span></div></div></div><div class="rs-cn-inv-frame"><div class="rs-cn-inv-parties"><div class="rs-cn-inv-vlabel">购买方信息</div><div class="rs-cn-inv-party-body"><div><span class="rs-cn-red-lbl">名　称：</span>` + html.EscapeString(buyerName) + `</div><div><span class="rs-cn-red-lbl">统一社会信用代码/纳税人识别号：</span><span class="mono">` + html.EscapeString(buyerTax) + `</span></div></div><div class="rs-cn-inv-vlabel">销售方信息</div><div class="rs-cn-inv-party-body"><div><span class="rs-cn-red-lbl">名　称：</span>` + html.EscapeString(sellerName) + `</div><div><span class="rs-cn-red-lbl">统一社会信用代码/纳税人识别号：</span><span class="mono">` + html.EscapeString(sellerTax) + `</span></div></div></div><table class="rs-cn-inv-table"><thead><tr><th>项目名称</th><th>规格型号</th><th>单位</th><th>数量</th><th>单价</th><th>金额</th><th>税率/征收率</th><th>税额</th></tr></thead><tbody>` + rowsHTML.String() + `<tr class="rs-cn-inv-filler"><td colspan="8"></td></tr></tbody><tfoot><tr><td colspan="5" style="text-align:center;color:#9b2c2c;letter-spacing:1.4em;font-weight:600">合计</td><td style="text-align:right;font-weight:600">` + html.EscapeString(sumAmt) + `</td><td></td><td style="text-align:right;font-weight:600">` + html.EscapeString(sumTax) + `</td></tr></tfoot></table><div class="rs-cn-inv-total-row"><div class="rs-cn-inv-total-lbl">价税合计（大写）</div><div class="rs-cn-inv-total-val"><span>` + html.EscapeString(capTotal) + `</span><span><em class="rs-cn-red-lbl" style="font-style:normal">（小写）</em><strong>` + html.EscapeString(lowTotal) + `</strong></span></div></div><div class="rs-cn-inv-note-row"><div class="rs-cn-inv-vlabel">备<br/>注</div><div class="rs-cn-inv-note-body">` + notesTxt + `</div></div></div><div class="rs-cn-inv-footer"><span class="rs-cn-red-lbl">开票人：</span><span>` + html.EscapeString(spec.Profile.Email) + `</span></div></div>`
	}
	if hdrStyle == "cn_certificate" {
		corner := `<svg viewBox="0 0 88 88" class="rs-cn-corner"><path d="M4 84V16C4 9 9 4 16 4h68" fill="none" stroke="#9b2c2c" stroke-width="2.4"/><path d="M12 76V22C12 16 16 12 22 12h54" fill="none" stroke="#9b2c2c" stroke-width="1.2"/><path d="M16 16c10 0 18 8 18 18-10 0-18-8-18-18zM16 16c0 16-6 26-10 34 8-4 16-12 16-24M16 16c16 0 26-6 34-10-4 8-12 16-24 16" fill="none" stroke="#b91c1c" stroke-width="1.6" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="#b91c1c" opacity="0.8"/></svg>`
		emblem := `<svg viewBox="0 0 80 80" class="rs-cn-emblem"><circle cx="40" cy="40" r="34" fill="none" stroke="#1e3a5f" stroke-width="3.2"/><circle cx="40" cy="40" r="26" fill="none" stroke="#1e3a5f" stroke-width="1.2"/><path d="M27 52V28h7v18h14v6H27z" fill="#1e3a5f"/><circle cx="48" cy="32" r="5" fill="#1e3a5f" opacity="0.85"/></svg>`
		closing := "特发此证，以资鼓励。"
		for _, blk := range spec.Blocks {
			if blk.Kind == "section" && len(blk.Lines) > 0 {
				closing = strings.Join(blk.Lines, " ")
				break
			}
		}
		mkSeal := func(org, sub, cls string) string {
			return `<svg class="rs-cn-cert-seal ` + cls + `" viewBox="0 0 140 140"><circle cx="70" cy="70" r="62" fill="none" stroke="#dc2626" stroke-width="4" opacity="0.72"/><circle cx="70" cy="70" r="56" fill="none" stroke="#dc2626" stroke-width="1.2" opacity="0.58"/><polygon points="70,48 75,63 91,63 78,72 83,87 70,78 57,87 62,72 49,63 65,63" fill="#dc2626" opacity="0.76"/><text x="70" y="34" text-anchor="middle" fill="#dc2626" font-size="11.5" font-weight="700" opacity="0.82">` + html.EscapeString(org) + `</text><text x="70" y="114" text-anchor="middle" fill="#dc2626" font-size="11" font-weight="700" opacity="0.82">` + html.EscapeString(sub) + `</text></svg>`
		}
		return `<div class="logos-resume-sheet page-landscape tpl-cn-certificate"><div class="rs-cn-cert-outer"><span class="rs-c-tl">` + corner + `</span><span class="rs-c-tr">` + corner + `</span><span class="rs-c-bl">` + corner + `</span><span class="rs-c-br">` + corner + `</span><div class="rs-cn-cert-inner"><div class="rs-cn-cert-emblem-wrap">` + emblem + `</div><h2 class="rs-cn-cert-event">` + html.EscapeString(spec.Profile.Role) + `</h2><h1 class="rs-cn-cert-main-title">` + html.EscapeString(spec.Meta.Title) + `</h1><div class="rs-cn-cert-recipient"><span class="rs-cn-cert-name-line">` + html.EscapeString(spec.Profile.Name) + `</span><span>` + html.EscapeString(spec.Profile.Website) + `：</span></div><p class="rs-cn-cert-body">` + formatResumeInlineHTML(spec.Profile.Summary) + `</p><p class="rs-cn-cert-closing">` + html.EscapeString(closing) + `</p><div class="rs-cn-cert-signoff"><div class="rs-cn-cert-orgs"><div>` + html.EscapeString(spec.Profile.Phone) + `</div><div>` + html.EscapeString(spec.Profile.Location) + `</div><div class="rs-cn-cert-date">` + html.EscapeString(spec.Profile.Email) + `</div></div>` + mkSeal("知明创新院", "荣誉专用章", "seal-left") + mkSeal("协作指导中心", "认证专用章", "seal-right") + `</div></div></div></div>`
	}

	switch hdrStyle {
	case "invoice_head":
		out.WriteString(`<header class="rs-header rs-hdr-invoice_head"><div><div class="rs-inv-kicker">COMMERCIAL INVOICE</div><h1 class="rs-inv-title">` + html.EscapeString(spec.Meta.Title) + `</h1><div class="rs-inv-org">` + html.EscapeString(spec.Profile.Name) + `</div></div><div class="rs-inv-meta"><div class="rs-inv-no">` + html.EscapeString(spec.Profile.Website) + `</div><div class="rs-inv-sub">` + html.EscapeString(spec.Profile.Summary) + `</div></div></header>`)
	case "cert_frame":
		out.WriteString(`<header class="rs-header rs-hdr-cert_frame"><div class="rs-cert-kicker">CERTIFICATE OF HONOR</div><h1 class="rs-cert-title">` + html.EscapeString(spec.Meta.Title) + `</h1><div class="rs-cert-ornament"></div></header>`)
	case "card_split":
		out.WriteString(`<header class="rs-header rs-hdr-card_split">` + avatarHTML + `<div class="rs-hdr-main"><div class="rs-card-org">` + html.EscapeString(spec.Meta.Title) + `</div><h1 class="rs-name">` + html.EscapeString(nameVal) + `</h1><div class="rs-role-pill">` + html.EscapeString(spec.Profile.Role) + `</div></div></header>`)
	case "letter_head":
		out.WriteString(`<header class="rs-header rs-hdr-letter_head"><div class="rs-letter-top"><span class="rs-letter-org">` + html.EscapeString(spec.Profile.Name) + `</span><span class="rs-letter-ref">` + html.EscapeString(spec.Profile.Role) + `</span></div><h1 class="rs-letter-title">` + html.EscapeString(spec.Meta.Title) + `</h1><div class="rs-letter-date">` + html.EscapeString(strings.Trim(spec.Profile.Location+" · "+spec.Profile.Phone, " ·")) + `</div></header>`)
	case "grid_title":
		docHdr := strings.TrimSpace(spec.Meta.Title)
		if docHdr == "" {
			docHdr = "个人简历"
		}
		out.WriteString(`<header class="rs-header rs-hdr-grid_title"><h1 class="rs-grid-doc-title">` + html.EscapeString(docHdr) + `</h1></header>`)

	case "editorial_center":
		out.WriteString(`<header class="rs-header rs-hdr-editorial_center">`)
		out.WriteString(`<div class="rs-micro-bar"><span>CURRICULUM VITAE</span><span>PERSONAL / RESUME</span></div>`)
		out.WriteString(`<div class="rs-editorial-hero"><div class="rs-editorial-spacer"></div><div class="rs-hdr-main">`)
		out.WriteString(`<h1 class="rs-name">` + html.EscapeString(nameVal) + `</h1>`)
		if spec.Profile.Role != "" {
			out.WriteString(`<div class="rs-role">` + html.EscapeString(spec.Profile.Role) + `</div>`)
		}
		var ec []string
		if spec.Profile.Location != "" {
			ec = append(ec, html.EscapeString(spec.Profile.Location))
		}
		if spec.Profile.Phone != "" {
			ec = append(ec, html.EscapeString(spec.Profile.Phone))
		}
		if spec.Profile.Email != "" {
			ec = append(ec, html.EscapeString(spec.Profile.Email))
		}
		if len(ec) > 0 {
			out.WriteString(`<div class="rs-contacts"><span>` + strings.Join(ec, `</span><span class="rs-space-sep"></span><span>`) + `</span></div>`)
		}
		out.WriteString(`</div><div class="rs-editorial-photo">` + avatarHTML + `</div></div></header>`)

	case "slate_band":
		out.WriteString(`<header class="rs-header rs-hdr-slate_band">`)
		out.WriteString(`<div class="rs-micro-bar"><span>CURRICULUM VITAE</span><span>PERSONAL / RESUME</span></div>`)
		out.WriteString(`<div class="rs-slate-band-box"><div class="rs-slate-left">`)
		out.WriteString(avatarHTML)
		out.WriteString(`<div><h1 class="rs-name">` + html.EscapeString(nameVal) + `</h1>`)
		if spec.Profile.Role != "" {
			out.WriteString(`<div class="rs-role">` + html.EscapeString(spec.Profile.Role) + `</div>`)
		}
		out.WriteString(`</div></div><div class="rs-slate-right">`)
		if spec.Profile.Location != "" {
			out.WriteString(`<div><span class="rs-meta-lbl">LOCATION</span><div class="rs-meta-val">` + html.EscapeString(spec.Profile.Location) + `</div></div>`)
		}
		if spec.Profile.Phone != "" {
			out.WriteString(`<div><span class="rs-meta-lbl">PHONE</span><div class="rs-meta-val">` + html.EscapeString(spec.Profile.Phone) + `</div></div>`)
		}
		if spec.Profile.Email != "" {
			out.WriteString(`<div><span class="rs-meta-lbl">EMAIL</span><div class="rs-meta-val">` + html.EscapeString(spec.Profile.Email) + `</div></div>`)
		}
		out.WriteString(`</div></div></header>`)

	case "navy_bar":
		tagRight := spec.Profile.Role
		if extraMap["major"] != "" {
			tagRight = extraMap["major"]
		}
		out.WriteString(`<header class="rs-header rs-hdr-navy_bar">`)
		out.WriteString(`<div class="rs-navy-topbar"><span class="rs-navy-brand">PERSONAL RESUME</span><span class="rs-navy-tag">` + html.EscapeString(tagRight) + `</span></div>`)
		out.WriteString(`<div class="rs-navy-hero"><div class="rs-hdr-main">`)
		out.WriteString(`<h1 class="rs-name">` + html.EscapeString(nameVal) + `</h1>`)
		if spec.Profile.Role != "" {
			out.WriteString(`<div class="rs-role-pill">` + html.EscapeString(spec.Profile.Role) + `</div>`)
		}
		if len(contacts) > 0 {
			out.WriteString(`<div class="rs-contacts"><span>` + strings.Join(contacts, `</span><span class="rs-space-sep"></span><span>`) + `</span></div>`)
		}
		out.WriteString(`</div>` + avatarHTML + `</div></header>`)

	case "clean_right":
		out.WriteString(`<header class="rs-header rs-hdr-clean_right">`)
		out.WriteString(`<div class="rs-clean-hero"><div class="rs-clean-spacer"></div><div class="rs-hdr-main">`)
		out.WriteString(`<h1 class="rs-name">` + html.EscapeString(nameVal) + `</h1>`)
		var r1 []string
		if spec.Profile.Role != "" {
			r1 = append(r1, "服务定位: "+html.EscapeString(spec.Profile.Role))
		}
		if spec.Profile.Location != "" {
			r1 = append(r1, html.EscapeString(spec.Profile.Location))
		}
		if len(r1) > 0 {
			out.WriteString(`<div class="rs-contacts rs-clean-line"><span>` + strings.Join(r1, `</span><span class="rs-bar-sep">|</span><span>`) + `</span></div>`)
		}
		var r2 []string
		if spec.Profile.Phone != "" {
			r2 = append(r2, html.EscapeString(spec.Profile.Phone))
		}
		if spec.Profile.Email != "" {
			r2 = append(r2, html.EscapeString(spec.Profile.Email))
		}
		if len(r2) > 0 {
			out.WriteString(`<div class="rs-contacts rs-clean-line"><span>` + strings.Join(r2, `</span><span class="rs-bar-sep">|</span><span>`) + `</span></div>`)
		}
		out.WriteString(`</div><div class="rs-clean-photo">` + avatarHTML + `</div></div></header>`)

	default:
		out.WriteString(`<header class="rs-header rs-hdr-` + html.EscapeString(hdrStyle) + `">`)
		out.WriteString(avatarHTML)
		out.WriteString(`<div class="rs-hdr-main">`)
		if nameVal != "" {
			out.WriteString(`<h1 class="rs-name">` + html.EscapeString(nameVal) + `</h1>`)
		}
		if spec.Profile.Role != "" {
			out.WriteString(`<div class="rs-role">` + html.EscapeString(spec.Profile.Role) + `</div>`)
		}
		if len(contacts) > 0 {
			out.WriteString(`<div class="rs-contacts"><span>` + strings.Join(contacts, `</span><span class="rs-dot">·</span><span>`) + `</span></div>`)
		}
		if spec.Profile.Summary != "" && hdrStyle != "table" {
			out.WriteString(`<p class="rs-summary">` + formatResumeInlineHTML(spec.Profile.Summary) + `</p>`)
		}
		out.WriteString(`</div></header>`)
	}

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
				tb.WriteString(`<` + tag + attrs + `>` + formatResumeCellHTML(c.Text) + `</` + tag + `>`)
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
		if b.Kind == "divider" {
			return `<hr class="rs-divider" />`
		}
		if b.Kind == "spacer" {
			h := b.Height
			if h == "" || !reSafeCSSDim.MatchString(h) {
				h = "14px"
			}
			return `<div class="rs-spacer" style="height:` + html.EscapeString(h) + `"></div>`
		}
		if b.Kind == "stamp" {
			alignCls := "right"
			if b.Align == "left" || b.Align == "center" {
				alignCls = b.Align
			}
			clr := pal.Primary
			if reSafeHexColor.MatchString(b.StampColor) {
				clr = b.StampColor
			}
			subHTML := ""
			if b.StampSub != "" {
				subHTML = `<div class="rs-stamp-sub">` + html.EscapeString(b.StampSub) + `</div>`
			}
			return `<div class="rs-stamp-wrap rs-align-` + alignCls + `"><div class="rs-stamp" style="--stamp-c:` + html.EscapeString(clr) + `"><div class="rs-stamp-main">` + html.EscapeString(b.StampText) + `</div>` + subHTML + `</div></div>`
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
			sb.WriteString(`<div class="rs-sec-title"><span>` + html.EscapeString(b.Title) + `</span>`)
			if strings.TrimSpace(b.EnTitle) != "" {
				sb.WriteString(`<span class="rs-sec-en">` + html.EscapeString(b.EnTitle) + `</span>`)
			}
			sb.WriteString(`</div>`)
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
					sep := `<span class="rs-item-sep"> · </span>`
					if spec.Meta.Template == ResumeTemplateCleanAzure {
						sep = `<span class="rs-item-sep"> -- </span>`
					}
					sb.WriteString(sep + `<span class="rs-item-sub">` + html.EscapeString(it.Subtitle) + `</span>`)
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
					inUl := false
					for _, l := range it.Lines {
						tr := strings.TrimSpace(l)
						if tr == "" {
							continue
						}
						isBull := strings.HasPrefix(tr, "- ") || strings.HasPrefix(tr, "* ") || strings.HasPrefix(tr, "• ")
						if isBull {
							if !inUl {
								sb.WriteString(`<ul class="rs-bullets">`)
								inUl = true
							}
							clean := strings.TrimSpace(strings.TrimPrefix(strings.TrimPrefix(strings.TrimPrefix(tr, "- "), "* "), "• "))
							sb.WriteString(`<li>` + formatResumeInlineHTML(clean) + `</li>`)
						} else {
							if inUl {
								sb.WriteString(`</ul>`)
								inUl = false
							}
							sb.WriteString(`<p class="rs-item-para">` + formatResumeInlineHTML(tr) + `</p>`)
						}
					}
					if inUl {
						sb.WriteString(`</ul>`)
					}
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
				normL := reBrTag.ReplaceAllString(strings.ReplaceAll(strings.ReplaceAll(l, "\r\n", "\n"), "\r", "\n"), "\n")
				for _, subL := range strings.Split(normL, "\n") {
					tr := strings.TrimSpace(subL)
					if tr == "" {
						continue
					}
					if strings.Contains(tr, " :: ") || tr == "---" || strings.HasPrefix(tr, "• ") {
						sb.WriteString(formatResumeLineHTML(tr))
					} else {
						sb.WriteString(`<p class="rs-para">` + formatResumeInlineHTML(tr) + `</p>`)
					}
				}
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
  .rs-header.rs-hdr-grid_title {
    border: none;
    padding: 0;
    margin: 0 0 10px;
    justify-content: center;
  }
  .rs-grid-doc-title {
    margin: 0;
    font-size: 20pt;
    font-weight: 600;
    letter-spacing: 0.14em;
    color: #0f172a;
    text-align: center;
  }
  .rs-header.rs-hdr-editorial_center,
  .rs-header.rs-hdr-slate_band,
  .rs-header.rs-hdr-navy_bar,
  .rs-header.rs-hdr-clean_right {
    display: block;
    border-bottom: none;
    padding-bottom: 0;
    margin-bottom: 10px;
  }
  .rs-micro-bar {
    display: flex;
    justify-content: space-between;
    font-size: 7.5pt;
    letter-spacing: 0.12em;
    color: #64748b;
    padding-bottom: 5px;
    border-bottom: 1px solid #cbd5e1;
  }
  .rs-editorial-hero {
    display: grid;
    grid-template-columns: 74px minmax(0, 1fr) 74px;
    align-items: center;
    gap: 10px;
    padding: 13px 4px 11px;
    border-top: 1px solid #334155;
    margin-top: 2px;
    border-bottom: 1.5px solid #475569;
  }
  .rs-hdr-editorial_center .rs-hdr-main { text-align: center; }
  .rs-hdr-editorial_center .rs-name { font-size: 20pt; font-weight: 700; letter-spacing: 0.06em; color: #1e293b; margin-bottom: 3px; }
  .rs-hdr-editorial_center .rs-role { color: #334155; font-size: 10pt; font-weight: 600; margin-bottom: 5px; }
  .rs-hdr-editorial_center .rs-contacts { justify-content: center; gap: 10px; color: #475569; }
  .rs-editorial-photo .rs-avatar,
  .rs-clean-photo .rs-avatar { width: 64px; height: 80px; border-radius: 2px; }
  .rs-space-sep { display: inline-block; width: 8px; }
  .rs-hdr-slate_band .rs-micro-bar { border-bottom: none; padding-bottom: 5px; }
  .rs-slate-band-box {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    background: #f3f4f6;
    padding: 14px 18px;
    border-radius: 3px;
  }
  .rs-slate-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .rs-slate-left .rs-avatar { width: 64px; height: 80px; border-radius: 2px; }
  .rs-slate-left .rs-name { font-size: 19pt; font-weight: 700; color: #0f172a; margin-bottom: 3px; }
  .rs-slate-left .rs-role { font-size: 9.8pt; color: #475569; font-weight: 500; margin: 0; }
  .rs-slate-right { display: flex; flex-direction: column; gap: 4px; min-width: 175px; text-align: left; }
  .rs-meta-lbl { display: block; font-size: 7pt; letter-spacing: 0.08em; color: #94a3b8; font-weight: 600; }
  .rs-meta-val { font-size: 8.6pt; color: #1e293b; }
  .rs-navy-topbar {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding-bottom: 4px;
    border-bottom: 3px solid var(--rs-accent, #1e3a5f);
    margin-bottom: 9px;
  }
  .rs-navy-brand { font-size: 13pt; font-weight: 800; letter-spacing: 0.06em; color: var(--rs-accent, #1e3a5f); }
  .rs-navy-tag { font-size: 8.8pt; color: var(--rs-accent, #1e3a5f); font-weight: 600; }
  .rs-navy-hero { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .rs-role-pill {
    display: inline-block;
    background: var(--rs-soft, #f1f5f9);
    color: var(--rs-accent, #1e3a5f);
    padding: 2px 10px;
    border-radius: 3px;
    font-size: 9pt;
    font-weight: 600;
    margin: 3px 0 6px;
  }
  .rs-navy-hero .rs-avatar { width: 68px; height: 86px; border-radius: 2px; }
  .rs-clean-hero { display: grid; grid-template-columns: 74px minmax(0, 1fr) 74px; align-items: center; gap: 10px; }
  .rs-hdr-clean_right .rs-hdr-main { text-align: center; }
  .rs-hdr-clean_right .rs-name { font-size: 19pt; font-weight: 600; color: #0f172a; margin-bottom: 4px; }
  .rs-clean-line { justify-content: center; gap: 8px; font-size: 8.8pt; color: #334155; margin-top: 2px; }
  .rs-bar-sep { color: #cbd5e1; margin: 0 3px; }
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
    gap: 10px;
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
    gap: 4px;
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
  .rs-sec-en {
    font-size: 7.5pt;
    font-weight: 500;
    letter-spacing: 0.08em;
    color: #94a3b8;
    text-transform: uppercase;
  }
  .tpl-editorial_center .rs-sec-title {
    border-left: none;
    padding-left: 0;
    display: flex;
    justify-content: center;
    align-items: baseline;
    gap: 7px;
    font-size: 10.5pt;
    color: #1e293b;
    margin: 4px 0 4px;
  }
  .tpl-slate_band .rs-sec-title {
    border-left: none;
    padding-left: 0;
    border-bottom: 1.5px solid #1e293b;
    padding-bottom: 4px;
    display: flex;
    align-items: baseline;
    gap: 7px;
    color: #0f172a;
    font-size: 10.5pt;
    margin-bottom: 5px;
  }
  .tpl-academic_navy .rs-sec-title {
    border-left: none;
    padding-left: 0;
    border-bottom: 1.5px solid var(--rs-accent, #1e3a5f);
    padding-bottom: 2px;
    color: var(--rs-accent, #1e3a5f);
    font-size: 10.2pt;
  }
  .tpl-clean_azure .rs-sec-title {
    border-left: none;
    padding-left: 0;
    border-bottom: 1.5px solid var(--rs-accent, #0284c7);
    padding-bottom: 3px;
    color: var(--rs-accent, #0284c7);
    font-size: 10.2pt;
  }
  .rs-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    box-sizing: border-box;
    font-size: 9pt;
  }
  .rs-table th, .rs-table td {
    box-sizing: border-box;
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
  .rs-table.rs-border-solid {
    border: 1px solid #94a3b8;
  }
  .rs-table.rs-border-solid th,
  .rs-table.rs-border-solid td {
    border: 1px solid #94a3b8;
  }
  .tpl-classic_grid .rs-table.rs-border-solid {
    border: 1px solid #334155;
  }
  .tpl-classic_grid .rs-table.rs-border-solid th,
  .tpl-classic_grid .rs-table.rs-border-solid td {
    border: 1px solid #334155;
    padding: 5.5px 9px;
    font-size: 8.8pt;
  }
  .tpl-classic_grid .rs-table td:first-child,
  .tpl-classic_grid .rs-table td[rowspan] { vertical-align: middle; color: #0f172a; }
  .tpl-classic_grid .rs-table .rs-inline-img {
    display: block;
    margin: 0 auto;
    width: 88px;
    max-width: 100%;
    height: 112px;
    max-height: 116px;
    object-fit: cover;
    border-radius: 2px;
    border: 1px solid #cbd5e1;
  }
  .tpl-academic_navy .rs-table th,
  .tpl-academic_navy .rs-table td {
    text-align: center;
    border: 1px solid #cbd5e1;
    padding: 5px 6px;
  }
  .rs-table.rs-border-light th,
  .rs-table.rs-border-light td {
    border: 1px solid #e2e8f0;
  }
  .rs-table.rs-border-clean th,
  .rs-table.rs-border-clean td {
    border-bottom: 1px solid #e2e8f0;
  }
  .rs-cell-stack { display: flex; flex-direction: column; gap: 2.5px; }
  .rs-row3 {
    display: grid;
    grid-template-columns: 118px minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 1px;
  }
  .rs-r3-c { text-align: center; font-weight: 700; color: #0f172a; }
  .rs-r3-r { text-align: right; color: #1e293b; white-space: nowrap; }
  .rs-kv-line { display: flex; align-items: baseline; gap: 7px; font-size: 9pt; line-height: 1.45; color: #1e293b; }
  .rs-kv-sep { color: #94a3b8; }
  .rs-cbullet { display: flex; align-items: flex-start; gap: 5px; font-size: 8.9pt; line-height: 1.45; color: #1e293b; }
  .rs-cdot { color: #334155; font-weight: 700; line-height: 1.4; flex-shrink: 0; }
  .rs-cline { font-size: 8.9pt; line-height: 1.48; color: #1e293b; }
  .rs-cell-hr { border: none; border-top: 1px dashed #cbd5e1; margin: 4px 0; }
  .rs-items { display: flex; flex-direction: column; gap: 7px; }
  .rs-item { display: flex; flex-direction: column; gap: 2px; }
  .tpl-editorial_center .rs-item { border-bottom: 1px solid #e2e8f0; padding-bottom: 7px; margin-bottom: 1px; }
  .tpl-editorial_center .rs-item:last-child { border-bottom: none; padding-bottom: 0; }
  .tpl-editorial_center .rs-item-title-row { flex-direction: column; gap: 1px; align-items: flex-start; }
  .tpl-editorial_center .rs-item-sep { display: none; }
  .tpl-editorial_center .rs-item-sub { font-size: 8.8pt; color: #475569; }
  .tpl-slate_band .rs-item {
    display: grid;
    grid-template-columns: 122px minmax(0, 1fr);
    column-gap: 16px;
    row-gap: 2px;
    border-bottom: 1px solid #f1f5f9;
    padding-bottom: 7px;
  }
  .tpl-slate_band .rs-item:last-child { border-bottom: none; padding-bottom: 0; }
  .tpl-slate_band .rs-item-head { display: contents; }
  .tpl-slate_band .rs-period { grid-column: 1; grid-row: 1; font-size: 8.6pt; color: #64748b; padding-top: 2px; }
  .tpl-slate_band .rs-item-title-row { grid-column: 2; grid-row: 1; flex-direction: column; gap: 1px; align-items: flex-start; }
  .tpl-slate_band .rs-item-sep { display: none; }
  .tpl-slate_band .rs-bullets,
  .tpl-slate_band .rs-item-para { grid-column: 2; }
  .tpl-academic_navy .rs-item-head {
    display: grid;
    grid-template-columns: 124px minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 8px;
  }
  .tpl-academic_navy .rs-period { order: -1; text-align: left; }
  .tpl-academic_navy .rs-item-title-row { display: contents; }
  .tpl-academic_navy .rs-item-title-row > strong { grid-column: 2; grid-row: 1; text-align: center; }
  .tpl-academic_navy .rs-item-sep { display: none; }
  .tpl-academic_navy .rs-item-sub { grid-column: 3; grid-row: 1; text-align: right; color: #334155; font-size: 8.9pt; }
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
  .rs-item-sub { font-size: 9.1pt; color: #475569; }
  .rs-period { font-size: 8.7pt; color: #64748b; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .rs-item-para { margin: 1.5px 0; font-size: 9pt; color: #1e293b; line-height: 1.5; }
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
    font-size: 9pt;
    color: #1e293b;
  }
  .rs-bullets li { margin: 1.5px 0; line-height: 1.45; }
  .rs-para { margin: 0; font-size: 9pt; color: #1e293b; line-height: 1.5; }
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
  .rs-divider { border: none; border-top: 1px solid var(--rs-border, #cbd5e1); margin: 6px 0; }
  .rs-spacer { width: 100%; }
  .rs-stamp-wrap { display: flex; margin: 6px 0; }
  .rs-stamp-wrap.rs-align-left { justify-content: flex-start; }
  .rs-stamp-wrap.rs-align-center { justify-content: center; }
  .rs-stamp-wrap.rs-align-right { justify-content: flex-end; }
  .rs-stamp { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; width: 108px; height: 108px; border-radius: 50%; border: 2.5px solid var(--stamp-c, #1e3a5f); color: var(--stamp-c, #1e3a5f); box-shadow: inset 0 0 0 3px #fff, inset 0 0 0 4px var(--stamp-c, #1e3a5f); transform: rotate(-10deg); text-align: center; padding: 8px; box-sizing: border-box; font-weight: 700; letter-spacing: 0.08em; }
  .rs-stamp-main { font-size: 11pt; line-height: 1.2; }
  .rs-stamp-sub { font-size: 7.2pt; font-weight: 600; margin-top: 3px; opacity: 0.85; }
  .rs-header.rs-hdr-invoice_head { justify-content: space-between; align-items: flex-start; border-bottom: 2.5px solid var(--rs-accent, #1d4ed8); padding-bottom: 12px; }
  .rs-inv-kicker { font-size: 7.5pt; letter-spacing: 0.14em; color: var(--rs-accent, #1d4ed8); font-weight: 700; }
  .rs-inv-title { margin: 2px 0 4px; font-size: 20pt; font-weight: 800; color: #0f172a; }
  .rs-inv-org { font-size: 10pt; color: #334155; font-weight: 600; }
  .rs-inv-meta { text-align: right; }
  .rs-inv-no { font-family: ui-monospace, Consolas, monospace; font-size: 11pt; font-weight: 700; color: var(--rs-accent, #1d4ed8); }
  .rs-inv-sub { font-size: 8.5pt; color: #475569; margin-top: 4px; }
  .rs-header.rs-hdr-cert_frame { flex-direction: column; text-align: center; border-bottom: none; margin-bottom: 12px; gap: 4px; }
  .rs-cert-kicker { font-size: 9pt; letter-spacing: 0.24em; color: var(--rs-accent, #1e3a5f); font-weight: 600; }
  .rs-cert-title { margin: 0; font-size: 28pt; font-weight: 700; letter-spacing: 0.22em; color: #0f172a; }
  .rs-cert-ornament { width: 140px; height: 2px; background: var(--rs-accent, #1e3a5f); margin: 6px auto 0; }
  .rs-header.rs-hdr-card_split { border-bottom: 1.5px solid var(--rs-border, #cbd5e1); padding-bottom: 12px; margin-bottom: 10px; }
  .rs-card-org { font-size: 8pt; font-weight: 700; letter-spacing: 0.1em; color: #64748b; }
  .rs-header.rs-hdr-letter_head { display: block; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; }
  .rs-letter-top { display: flex; justify-content: space-between; font-size: 8.8pt; color: #475569; margin-bottom: 8px; }
  .rs-letter-org { font-weight: 700; color: #0f172a; }
  .rs-letter-title { margin: 0; font-size: 20pt; font-weight: 700; text-align: center; letter-spacing: 0.12em; color: #0f172a; }
  .rs-letter-date { text-align: right; font-size: 8.8pt; color: #64748b; margin-top: 6px; }
  .logos-resume-sheet.tpl-cn-invoice { padding: 26px 34px 20px; background: #fff; font-family: "SimSun", "Songti SC", "Noto Serif SC", "Microsoft YaHei", serif; color: #0f172a; }
  .rs-cn-inv-top { display: grid; grid-template-columns: 150px minmax(0, 1fr) 270px; align-items: center; gap: 16px; margin-bottom: 14px; }
  .rs-cn-qr { width: 88px; height: 88px; display: block; }
  .rs-cn-inv-center { position: relative; text-align: center; padding: 14px 0 8px; }
  .rs-cn-oval-seal { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -52%); width: 176px; height: 102px; pointer-events: none; }
  .rs-cn-inv-title { position: relative; z-index: 1; margin: 0; font-size: 24pt; font-weight: 700; color: #9b2c2c; letter-spacing: 0.14em; }
  .rs-cn-inv-double-rule { position: relative; z-index: 1; height: 5px; margin: 8px auto 0; width: 92%; border-top: 1.5px solid #9b2c2c; border-bottom: 1.5px solid #9b2c2c; }
  .rs-cn-inv-meta { display: flex; flex-direction: column; gap: 10px; font-size: 11pt; justify-self: end; }
  .rs-cn-red-lbl { color: #9b2c2c; font-weight: 600; }
  .rs-cn-inv-frame { border: 1.6px solid #9b2c2c; display: flex; flex-direction: column; }
  .rs-cn-inv-parties { display: grid; grid-template-columns: 34px 1fr 34px 1fr; border-bottom: 1.4px solid #9b2c2c; min-height: 92px; }
  .rs-cn-inv-vlabel { border-right: 1.2px solid #9b2c2c; color: #9b2c2c; font-weight: 600; font-size: 10pt; display: flex; align-items: center; justify-content: center; text-align: center; writing-mode: vertical-rl; letter-spacing: 0.25em; padding: 6px 0; }
  .rs-cn-inv-party-body { padding: 12px 14px; display: flex; flex-direction: column; justify-content: space-between; font-size: 10.5pt; border-right: 1.2px solid #9b2c2c; }
  .rs-cn-inv-party-body:last-child { border-right: none; }
  .rs-cn-inv-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10pt; }
  .rs-cn-inv-table thead th { color: #9b2c2c; font-weight: 600; padding: 8px 6px; border-bottom: 1px solid rgba(155, 44, 44, 0.24); text-align: center; }
  .rs-cn-inv-table tbody td { padding: 9px 8px; vertical-align: top; }
  .rs-cn-inv-filler td { height: 180px; }
  .rs-cn-inv-table tfoot td { padding: 8px 10px; border-top: 1px solid rgba(155, 44, 44, 0.28); border-bottom: 1.4px solid #9b2c2c; font-size: 10.5pt; }
  .rs-cn-inv-total-row { display: grid; grid-template-columns: 220px 1fr; border-bottom: 1.4px solid #9b2c2c; min-height: 44px; align-items: center; }
  .rs-cn-inv-total-lbl { height: 100%; display: flex; align-items: center; justify-content: center; color: #9b2c2c; font-weight: 600; border-right: 1.2px solid #9b2c2c; font-size: 10.5pt; }
  .rs-cn-inv-total-val { display: flex; justify-content: space-between; align-items: center; padding: 0 24px 0 18px; font-size: 11.5pt; }
  .rs-cn-inv-note-row { display: grid; grid-template-columns: 34px 1fr; min-height: 82px; }
  .rs-cn-inv-note-body { padding: 10px 14px; font-size: 9.8pt; color: #334155; }
  .rs-cn-inv-footer { margin-top: 12px; padding-left: 28px; font-size: 10.8pt; }
  .logos-resume-sheet.tpl-cn-certificate { padding: 20px; background: #fbfbfa; min-height: 794px; display: flex; }
  .rs-cn-cert-outer { position: relative; flex: 1; border: 2px solid #9b2c2c; padding: 14px; display: flex; background: #ffffff; }
  .rs-cn-cert-inner { flex: 1; border: 1.2px solid #9b2c2c; padding: 36px 68px 42px; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; }
  .rs-cn-corner { width: 76px; height: 76px; display: block; }
  .rs-c-tl, .rs-c-tr, .rs-c-bl, .rs-c-br { position: absolute; width: 76px; height: 76px; pointer-events: none; z-index: 2; }
  .rs-c-tl { top: 4px; left: 4px; }
  .rs-c-tr { top: 4px; right: 4px; transform: scaleX(-1); }
  .rs-c-bl { bottom: 4px; left: 4px; transform: scaleY(-1); }
  .rs-c-br { bottom: 4px; right: 4px; transform: scale(-1, -1); }
  .rs-cn-emblem { width: 68px; height: 68px; margin-bottom: 14px; }
  .rs-cn-cert-event { margin: 0 0 6px; font-size: 28pt; font-weight: 800; color: #9b2c2c; letter-spacing: 0.08em; text-align: center; }
  .rs-cn-cert-main-title { margin: 0 0 28px; font-size: 32pt; font-weight: 800; color: #9b2c2c; letter-spacing: 0.28em; text-align: center; }
  .rs-cn-cert-recipient { width: 100%; max-width: 780px; font-size: 17pt; font-family: "KaiTi", "STKaiti", "Noto Serif SC", serif; color: #1e293b; margin-bottom: 18px; display: flex; align-items: baseline; gap: 10px; }
  .rs-cn-cert-name-line { display: inline-block; min-width: 240px; padding: 0 18px 4px; border-bottom: 1.8px solid #1e293b; text-align: center; font-weight: 600; letter-spacing: 0.14em; }
  .rs-cn-cert-body { width: 100%; max-width: 780px; margin: 0 0 14px; text-indent: 2em; font-size: 17pt; line-height: 1.85; font-family: "KaiTi", "STKaiti", "Noto Serif SC", serif; color: #1e293b; }
  .rs-cn-cert-closing { width: 100%; max-width: 780px; margin: 0 0 36px; text-indent: 2em; font-size: 17pt; font-family: "KaiTi", "STKaiti", "Noto Serif SC", serif; color: #1e293b; }
  .rs-cn-cert-signoff { width: 100%; max-width: 780px; position: relative; display: flex; justify-content: flex-end; padding-right: 28px; min-height: 120px; }
  .rs-cn-cert-orgs { position: relative; z-index: 2; text-align: center; font-size: 14pt; line-height: 1.95; font-family: "KaiTi", "STKaiti", "Noto Serif SC", serif; color: #0f172a; }
  .rs-cn-cert-date { margin-top: 6px; letter-spacing: 0.08em; }
  .rs-cn-cert-seal { position: absolute; width: 132px; height: 132px; top: -18px; pointer-events: none; z-index: 1; }
  .rs-cn-cert-seal.seal-left { right: 136px; }
  .rs-cn-cert-seal.seal-right { right: 0; }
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
	pageRule := ""
	if spec != nil {
		switch spec.Meta.Page {
		case "A4-landscape":
			pageRule = "@page { size: A4 landscape; margin: 10mm 12mm; }"
		case "card":
			pageRule = "@page { size: 170mm 106mm; margin: 4mm; }"
		}
	}
	return "<!DOCTYPE html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><title>" +
		html.EscapeString(docTitle) +
		"</title><style>" + ResumePrintCSS + pageRule + "</style></head><body>" +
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
		} else {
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
