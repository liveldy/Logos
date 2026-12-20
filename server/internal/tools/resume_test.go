package tools

import (
	"encoding/base64"
	"logos-server/internal/config"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestValidateResumeKBDocumentStrictRules(t *testing.T) {
	// Normal markdown passes
	if err := ValidateResumeKBDocument("# Ordinary Note\n\nJust normal text."); err != nil {
		t.Fatalf("expected normal markdown to pass, got %v", err)
	}

	validDSL := BuildPresetResumeDSL(ResumeTemplateClassicGrid, &ResumeProfile{Name: "Gemini", Role: "AI 智能体架构师"}, "charcoal")
	normalizedDoc := WrapResumeDocument(validDSL)
	if strings.Contains(normalizedDoc, "```resume") {
		t.Fatalf("expected canonical .resume.md content to be unwrapped DSL without ```resume fence, got: %q", normalizedDoc)
	}
	if err := ValidateResumeKBDocumentForPath("简历/Gemini.resume.md", normalizedDoc); err != nil {
		t.Fatalf("expected pure .resume.md doc to pass, got %v", err)
	}

	// Unexpected stray prose around/inside .resume.md is silently ignored without crashing or failing
	withNoise := "意外混入的杂散字符 / free prose\n\n" + normalizedDoc + "\n\n结尾杂散字符"
	if err := ValidateResumeKBDocumentForPath("简历/Gemini.resume.md", withNoise); err != nil {
		t.Fatalf("expected unexpected stray prose in .resume.md to be ignored cleanly, got %v", err)
	}
	parsedNoise, pErr := ParseResumeDSL(withNoise)
	if pErr != nil || parsedNoise == nil || parsedNoise.Profile.Name != "Gemini" {
		t.Fatalf("expected stray prose ignored while profile remains intact: err=%v spec=%+v", pErr, parsedNoise)
	}

	// Empty .resume.md with only meaningless characters fails validation
	if err := ValidateResumeKBDocumentForPath("简历/空.resume.md", "只有无意义普通字符"); err == nil {
		t.Fatalf("expected empty .resume.md with zero resume directives to fail")
	}
}

func TestParseAndRenderCustomTableSpanDSL(t *testing.T) {
	customDSL := `@resume
template: custom
theme: indigo
table_border: solid
@end

@profile
name: 陈思远
role: 算法专家
phone: 139-1111-2222
email: chen@example.com
@end

@table title="自定义网格履历表" cols="20%,30%,20%,30%" border="solid"
| {bold}姓名 | {{profile.name}} | {bold}方向 | {{profile.role}} |
| {bold}核心成果 | {colspan=3}主导检索排序模型重构，点击率提升 18.4% |
@end

@split cols="35%,65%"
@left
@section title="技术标签" layout="bullets"
- Python / C++ / Go
@end
@right
@section title="研究经历" layout="cards"
@item title="智慧研究院" subtitle="算法专家" period="2023 - 至今"
- 多模态检索与排序系统
@end
@end
@end`

	spec, err := ParseResumeDSL(customDSL)
	if err != nil {
		t.Fatalf("unexpected parse error: %v", err)
	}
	if spec.Profile.Name != "陈思远" || len(spec.Blocks) != 2 {
		t.Fatalf("unexpected parsed spec: profile=%+v blocks=%d", spec.Profile, len(spec.Blocks))
	}
	htmlOut := RenderResumeStandaloneHTML("陈思远", spec)
	if !strings.Contains(htmlOut, `colspan="3"`) || !strings.Contains(htmlOut, "陈思远") || !strings.Contains(htmlOut, "rs-split") {
		t.Fatalf("expected rendered HTML to preserve colspan=3, profile interpolation, and split columns")
	}
}

func TestAllResumePresetsBuildParseAndValidate(t *testing.T) {
	presets := ListResumePresets()
	if len(presets) != 9 {
		t.Fatalf("expected 9 curated presets, got %d", len(presets))
	}
	for _, preset := range presets {
		dsl := BuildPresetResumeDSL(preset.ID, nil, preset.Theme)
		wrapped := WrapResumeDocument(dsl)
		if err := ValidateResumeKBDocument(wrapped); err != nil {
			t.Fatalf("preset %s failed strict KB validation: %v", preset.ID, err)
		}
		spec, err := ParseResumeDSL(dsl)
		if err != nil {
			t.Fatalf("preset %s failed parse: %v", preset.ID, err)
		}
		if spec.Meta.Template != preset.ID || len(spec.Blocks) == 0 {
			t.Fatalf("preset %s parsed unexpectedly: %+v", preset.ID, spec)
		}
		if preset.DocType == "resume" {
			if spec.Profile.Name != "Gemini" || spec.Profile.Avatar != "/gemini.jpg" {
				t.Fatalf("resume preset %s expected Gemini profile + avatar: %+v", preset.ID, spec.Profile)
			}
			resolveResumeSpecImages(spec, nil, "")
			htmlOut := RenderResumeStandaloneHTML("Gemini", spec)
			if !strings.Contains(htmlOut, "data:image/jpeg;base64,") {
				t.Fatalf("preset %s expected embedded gemini avatar data URI in rendered HTML", preset.ID)
			}
		} else {
			resolveResumeSpecImages(spec, nil, "")
			htmlOut := RenderResumeStandaloneHTML(preset.Name, spec)
			if !strings.Contains(htmlOut, "logos-resume-sheet") {
				t.Fatalf("preset %s expected valid formatted doc HTML", preset.ID)
			}
		}
	}
}

func TestResumeVaultImageResolutionAndImageBlock(t *testing.T) {
	dataRoot := t.TempDir()
	cfg := &config.Config{DataDir: dataRoot}
	ownerID := "resume-vault-test"
	_, uploadsDir, _ := cfg.UserDirs(ownerID)
	if err := os.MkdirAll(uploadsDir, 0o755); err != nil {
		t.Fatalf("mkdir uploads failed: %v", err)
	}
	pngBytes, _ := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
	if err := os.WriteFile(filepath.Join(uploadsDir, "avatar.png"), pngBytes, 0o644); err != nil {
		t.Fatalf("write avatar.png failed: %v", err)
	}

	dsl := `@resume
template: custom
theme: cobalt
header_style: table
table_border: solid
@end

@profile
name: 林晚晴
role: 视觉架构师
avatar: vault://uploads/avatar.png
@end

@table title="基本信息" cols="22%,48%,30%" border="solid"
| {bold}姓名 | {{profile.name}} | {align=center}![个人照片]({{profile.avatar}}) |
@end

@image src="https://example.com/portfolio.jpg" alt="作品集" width="160px" align="center" caption="代表作品预览"
`

	spec, err := ParseResumeDSL(dsl)
	if err != nil {
		t.Fatalf("ParseResumeDSL failed: %v", err)
	}
	resolveResumeSpecImages(spec, cfg, ownerID)
	if !strings.HasPrefix(spec.Profile.Avatar, "data:image/png;base64,") {
		t.Fatalf("expected vault avatar to resolve to data URI, got: %q", spec.Profile.Avatar)
	}
	htmlOut := RenderResumeStandaloneHTML("林晚晴", spec)
	if !strings.Contains(htmlOut, `data:image/png;base64,`) {
		t.Fatalf("expected resolved base64 data URI inside rendered HTML")
	}
	if strings.Contains(htmlOut, `class="rs-avatar"`) {
		t.Fatalf("expected header .rs-avatar not to duplicate inline table avatar")
	}
	if !strings.Contains(htmlOut, `https://example.com/portfolio.jpg`) || !strings.Contains(htmlOut, `class="rs-block-img"`) || !strings.Contains(htmlOut, `class="rs-inline-img"`) {
		t.Fatalf("expected both @image block and inline table image in rendered HTML")
	}
}

func TestClassicGridMultiDirectiveRowspanAndBorders(t *testing.T) {
	dsl := BuildPresetResumeDSL(ResumeTemplateClassicGrid, nil, "charcoal")
	spec, err := ParseResumeDSL(dsl)
	if err != nil {
		t.Fatalf("ParseResumeDSL failed: %v", err)
	}
	if len(spec.Blocks) == 0 || spec.Blocks[0].Kind != "table" || len(spec.Blocks[0].Rows) == 0 {
		t.Fatalf("expected classic_grid table block, got %+v", spec.Blocks)
	}
	firstRow := spec.Blocks[0].Rows[0]
	if len(firstRow.Cells) != 5 {
		t.Fatalf("expected 5 cells in row 1, got %d", len(firstRow.Cells))
	}
	photoCell := firstRow.Cells[4]
	if photoCell.RowSpan != 4 || photoCell.Align != "center" {
		t.Fatalf("expected multi-directive {rowspan=4;align=center} parsed -> RowSpan=4 Align=center, got RowSpan=%d Align=%q", photoCell.RowSpan, photoCell.Align)
	}
	if strings.Contains(photoCell.Text, "rowspan=") || strings.Contains(photoCell.Text, "align=") {
		t.Fatalf("expected directive stripped cleanly from photoCell.Text, got %q", photoCell.Text)
	}

	resolveResumeSpecImages(spec, nil, "")
	htmlOut := RenderResumeStandaloneHTML("Gemini", spec)
	if !strings.Contains(htmlOut, `rowspan="4"`) || !strings.Contains(htmlOut, `text-align:center`) {
		t.Fatalf("expected rendered classic_grid HTML to include rowspan=\"4\" and text-align:center")
	}
	if !strings.Contains(htmlOut, `.tpl-classic_grid .rs-table.rs-border-solid {`) {
		t.Fatalf("expected explicit outer table border CSS for classic_grid PDF export")
	}
	if strings.Contains(htmlOut, `{rowspan=4;align=center}`) {
		t.Fatalf("unexpected raw directive marker leaked into HTML")
	}
}
