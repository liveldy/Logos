package ai

import (
	"context"
	"strings"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/tools"
)

func TestResumeAssistantToolsAndStrictKBEnforcement(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, _ := config.Load(tmp)
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	kbMgr, _ := kb.NewManager(store, cfg, nil)
	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)
	sess, err := asst.CreateSessionFor("client_local", "简历测试", string(config.PolicySessionAuto))
	if err != nil {
		t.Fatalf("CreateSessionFor: %v", err)
	}

	ctxOff := WithWorkbenchTools(context.Background(), WorkbenchToolsConfig{Resume: false})
	if _, _, _, err := asst.executeAssistantTool(ctxOff, "client_local", sess, "tc_r0", "resume_list_presets", "{}", nil, nil); err == nil {
		t.Fatalf("expected resume_list_presets rejected when Resume=false")
	}

	ctxOn := WithWorkbenchTools(context.Background(), WorkbenchToolsConfig{Resume: true})
	var events []StreamEvent
	emit := func(ev StreamEvent) { events = append(events, ev) }

	// 1. List presets & DSL reference
	listOut, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_r1", "resume_list_presets", "{}", emit, nil)
	if err != nil || !strings.Contains(listOut, "classic_grid") || !strings.Contains(listOut, "editorial_center") || !strings.Contains(listOut, "dsl_syntax") {
		t.Fatalf("resume_list_presets failed: err=%v out=%s", err, listOut)
	}

	// 2. Build & preview custom resume DSL with merged cell table
	customDSL := `@resume
template: custom
theme: indigo
table_border: solid
@end
@profile
name: 陈默
role: 首席架构师
@end
@table title="自定义履历矩阵" cols="20%,30%,20%,30%" border="solid"
| {bold}姓名 | {{profile.name}} | {bold}方向 | {{profile.role}} |
| {bold}代表业绩 | {colspan=3}主导百亿级网关零停机平滑迁移 |
@end`

	buildArgs := `{"title":"陈默_架构师简历","custom_dsl":` + `"` + strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(customDSL, `\`, `\\`), `"`, `\"`), "\n", `\n`) + `"` + `}`
	bOut, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_r2", "resume_build_and_preview", buildArgs, emit, nil)
	if err != nil || !strings.Contains(bOut, "陈默") {
		t.Fatalf("resume_build_and_preview failed: err=%v out=%s", err, bOut)
	}

	// 3. Noise in stray text is ignored without crashing in .resume.md; empty .resume.md still rejected
	emptyResumePayload := `{"title":"空简历","path":"简历/empty.resume.md","content":"没有任何简历指令的杂散文本"}`
	if _, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_r3", "kb_propose_create", emptyResumePayload, emit, nil); err == nil {
		t.Fatalf("expected kb_propose_create to reject .resume.md with zero resume directives")
	}

	noisyResumeArgs := `{"title":"带杂音保存","dsl":"意外前缀字符\n\n` + strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(customDSL, `\`, `\\`), `"`, `\"`), "\n", `\n`) + `"}`
	if _, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_r4", "resume_save_kb", noisyResumeArgs, emit, nil); err != nil {
		t.Fatalf("expected resume_save_kb to tolerate/ignore unexpected stray characters cleanly, got: %v", err)
	}

	// 4. Valid resume save to KB -> stored cleanly as .resume.md without ```resume wrapper
	saveArgs := `{"title":"陈默简历","dsl":` + `"` + strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(customDSL, `\`, `\\`), `"`, `\"`), "\n", `\n`) + `"` + `}`
	sOut, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_r5", "resume_save_kb", saveArgs, emit, nil)
	if err != nil || !strings.Contains(sOut, `"status":"approved"`) {
		t.Fatalf("resume_save_kb failed: err=%v out=%s", err, sOut)
	}

	docs, err := kbMgr.SearchFor("client_local", "", 20)
	if err != nil || len(docs) < 1 {
		t.Fatalf("expected saved resume docs in KB, got %d (%v)", len(docs), err)
	}
	var foundRes *kb.Document
	for _, d := range docs {
		if strings.HasSuffix(d.Path, ".resume.md") && strings.Contains(d.Title, "陈默") {
			g, gErr := kbMgr.GetFor("client_local", d.ID)
			if gErr == nil {
				foundRes = g
				break
			}
		}
	}
	if foundRes == nil {
		t.Fatalf("expected .resume.md doc saved in KB, got docs: %+v", docs)
	}
	if strings.Contains(foundRes.Content, "```resume") {
		t.Fatalf("expected .resume.md document without outer ```resume fence, got: %q", foundRes.Content)
	}

	resumeCmdCount := 0
	for _, ev := range events {
		if ev.Type == "resume_command" {
			resumeCmdCount++
		}
	}
	if resumeCmdCount != 3 {
		t.Fatalf("expected 3 resume_command events, got %d", resumeCmdCount)
	}
}
