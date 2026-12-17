package tools

import (
	"strings"
	"testing"
)

func TestValidateResumeKBDocumentStrictRules(t *testing.T) {
	// Normal markdown passes
	if err := ValidateResumeKBDocument("# Ordinary Note\n\nJust normal text."); err != nil {
		t.Fatalf("expected normal markdown to pass, got %v", err)
	}

	validDSL := BuildPresetResumeDSL(ResumeTemplateClassicTable, &ResumeProfile{Name: "测试候选人", Role: "Go工程师"}, "slate")
	validDoc := WrapResumeDocument(validDSL)
	if err := ValidateResumeKBDocument(validDoc); err != nil {
		t.Fatalf("expected pure resume doc to pass, got %v", err)
	}

	// Leading prose must be rejected
	if err := ValidateResumeKBDocument("我的说明\n\n" + validDoc); err == nil {
		t.Fatalf("expected leading text outside resume fence to be rejected")
	}

	// Trailing prose must be rejected
	if err := ValidateResumeKBDocument(validDoc + "\n\n附注信息"); err == nil {
		t.Fatalf("expected trailing text outside resume fence to be rejected")
	}

	// Unclosed fence must be rejected
	if err := ValidateResumeKBDocument("```resume\n@profile\nname: A\n@end"); err == nil {
		t.Fatalf("expected unclosed resume fence to be rejected")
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
	for _, preset := range ListResumePresets() {
		dsl := BuildPresetResumeDSL(preset.ID, &ResumeProfile{Name: "李恒", Role: "全栈架构师"}, preset.Theme)
		wrapped := WrapResumeDocument(dsl)
		if err := ValidateResumeKBDocument(wrapped); err != nil {
			t.Fatalf("preset %s failed strict KB validation: %v", preset.ID, err)
		}
		spec, err := ParseResumeDSL(dsl)
		if err != nil {
			t.Fatalf("preset %s failed parse: %v", preset.ID, err)
		}
		if spec.Meta.Template != preset.ID || spec.Profile.Name != "李恒" || len(spec.Blocks) == 0 {
			t.Fatalf("preset %s parsed unexpectedly: %+v", preset.ID, spec)
		}
	}
}
