package ai

import (
	"strings"
	"testing"
)

func TestRepairToolJSON(t *testing.T) {
	raw := "```json\n{\"target\":\"doc_1\",\"query\":\"math\",}\n```"
	got := repairToolJSON(raw)
	if !strings.Contains(got, `"query":"math"}`) {
		t.Fatalf("expected repaired JSON without trailing comma/fences, got %s", got)
	}
}

func TestAgentLoopBreaker(t *testing.T) {
	lb := newAgentLoopBreaker()
	if h := lb.record("kb_read", `{"target":"a"}`, true); h != "" {
		t.Fatalf("unexpected hint on 1st failure: %s", h)
	}
	if h := lb.record("kb_read", `{"target":"a"}`, true); h != "" {
		t.Fatalf("unexpected hint on 2nd failure: %s", h)
	}
	if h := lb.record("kb_read", `{"target":"a"}`, true); !strings.Contains(h, "防循环") {
		t.Fatalf("expected loop breaker hint on 3rd failure, got %q", h)
	}
	if h := lb.record("kb_read", `{"target":"a"}`, false); h != "" {
		t.Fatalf("expected clear on success, got %q", h)
	}
}

func TestApplyExactPatches(t *testing.T) {
	base := "# Title\n\nAlpha line.\nBeta line.\n"
	out, n, err := applyExactPatches(base, []textPatchEdit{
		{OldText: "Alpha line.", NewText: "Alpha updated."},
	})
	if err != nil || n != 1 || !strings.Contains(out, "Alpha updated.") {
		t.Fatalf("unexpected patch result: n=%d err=%v out=%q", n, err, out)
	}
	if _, _, err := applyExactPatches(base, []textPatchEdit{{OldText: "missing", NewText: "x"}}); err == nil {
		t.Fatalf("expected error on missing old_text")
	}
	dup := "dup\ndup\n"
	if _, _, err := applyExactPatches(dup, []textPatchEdit{{OldText: "dup", NewText: "x"}}); err == nil {
		t.Fatalf("expected error on ambiguous duplicate old_text")
	}
}

func TestExecuteUpdatePlanTool(t *testing.T) {
	var gotEvt StreamEvent
	out, res, _, err := executeUpdatePlanTool(`{"steps":[{"title":"Inspect docs","status":"completed"},{"title":"Draft answer","status":"in_progress"}]}`, func(evt StreamEvent) {
		gotEvt = evt
	})
	if err != nil || !res.OK || gotEvt.Type != "plan_updated" || !strings.Contains(out, `"completed":1`) {
		t.Fatalf("unexpected update_plan output: out=%s evt=%+v err=%v", out, gotEvt, err)
	}
}

func TestTeachingToolIsolationAndParallelClass(t *testing.T) {
	if !isParallelReadOnlyTool("kb_search") || isParallelReadOnlyTool("kb_propose_patch") {
		t.Fatalf("unexpected parallel read-only classification")
	}
	excluded := strings.Join(NonTeachingAssistantToolNames(), ",")
	for _, must := range []string{"memory_list_decks", "resume_create_or_update", "toolbox_install", "ask_user", "update_plan", "kb_propose_patch"} {
		if !strings.Contains(excluded, must) {
			t.Fatalf("expected %s excluded from Teaching tutor", must)
		}
	}
}
