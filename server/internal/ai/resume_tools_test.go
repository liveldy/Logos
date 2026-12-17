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

	// 3. Reject mixed text + resume fence on BOTH resume_save_kb and kb_propose_create
	mixedPayload := `{"title":"非法混合","path":"mixed.md","content":"说明文字\n\n` + "```" + `resume\n@profile\nname: X\n@end\n` + "```" + `"}`
	if _, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_r3", "kb_propose_create", mixedPayload, emit, nil); err == nil {
		t.Fatalf("expected kb_propose_create to reject mixed prose + resume doc")
	}

	mixedResumeArgs := `{"title":"非法保存","dsl":"前缀文字\n` + "```" + `resume\n@profile\nname: X\n@end\n` + "```" + `"}`
	if _, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_r4", "resume_save_kb", mixedResumeArgs, emit, nil); err == nil {
		t.Fatalf("expected resume_save_kb to reject mixed prose + resume doc")
	}

	// 4. Valid strict resume save to KB -> stored cleanly as pure ```resume block with ZERO extra text
	saveArgs := `{"title":"陈默简历","dsl":` + `"` + strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(customDSL, `\`, `\\`), `"`, `\"`), "\n", `\n`) + `"` + `}`
	sOut, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_r5", "resume_save_kb", saveArgs, emit, nil)
	if err != nil || !strings.Contains(sOut, `"status":"approved"`) {
		t.Fatalf("resume_save_kb failed: err=%v out=%s", err, sOut)
	}

	docs, err := kbMgr.SearchFor("client_local", "", 20)
	if err != nil || len(docs) != 1 {
		t.Fatalf("expected 1 saved resume doc in KB, got %d (%v)", len(docs), err)
	}
	fullDoc, gErr := kbMgr.GetFor("client_local", docs[0].ID)
	if gErr != nil {
		t.Fatalf("GetFor: %v", gErr)
	}
	if !strings.HasPrefix(fullDoc.Content, "```resume\n") || !strings.HasSuffix(fullDoc.Content, "\n```") {
		t.Fatalf("expected strict pure ```resume KB document, got: %q", fullDoc.Content)
	}

	resumeCmdCount := 0
	for _, ev := range events {
		if ev.Type == "resume_command" {
			resumeCmdCount++
		}
	}
	if resumeCmdCount != 2 {
		t.Fatalf("expected 2 resume_command events, got %d", resumeCmdCount)
	}
}
