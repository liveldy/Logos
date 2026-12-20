package ai

import (
	"strings"
	"testing"

	"logos-server/internal/auth"
)

func TestPromptCachingStaticPrefixAndEpochCompaction(t *testing.T) {
	skills := []auth.AssistantSkill{
		{ID: "s2", Name: "ZSkill", Command: "zeta", Description: "z desc", Prompt: "FULL_ZETA_SECRET", Enabled: true},
		{ID: "s1", Name: "ASkill", Command: "alpha", Description: "a desc", Prompt: "FULL_ALPHA_SECRET", Enabled: true},
	}

	staticA := buildStaticRulesAndSkillsSection("RULE1", skills)
	staticB := buildStaticRulesAndSkillsSection("RULE1", []auth.AssistantSkill{skills[1], skills[0]})
	if staticA != staticB {
		t.Fatalf("static rules section must be order-independent:\nA=%s\nB=%s", staticA, staticB)
	}
	if strings.Contains(staticA, "FULL_ZETA_SECRET") || strings.Contains(staticA, "FULL_ALPHA_SECRET") {
		t.Fatalf("triggered skill full prompts must NOT mutate static system prompt: %s", staticA)
	}
	idxAlpha := strings.Index(staticA, "/alpha")
	idxZeta := strings.Index(staticA, "/zeta")
	if idxAlpha < 0 || idxZeta < 0 || idxAlpha >= idxZeta {
		t.Fatalf("expected deterministic alphabetical order /alpha before /zeta: %s", staticA)
	}

	note := buildTriggeredSkillsNote(skills, "/zeta help me")
	if !strings.Contains(note, "FULL_ZETA_SECRET") || strings.Contains(note, "FULL_ALPHA_SECRET") {
		t.Fatalf("expected only /zeta full prompt in triggered note, got: %s", note)
	}

	// Epoch compaction: untouched when under budget
	msgs := []map[string]any{
		{"role": "system", "content": "sys"},
		{"role": "user", "content": "hi"},
		{"role": "tool", "tool_call_id": "t1", "content": strings.Repeat("A", 12000)},
	}
	same := compactOaiToolHistoryIfNeeded(msgs, 50000, 2)
	if same[2]["content"] != msgs[2]["content"] {
		t.Fatalf("expected tool message untouched when total chars under budget")
	}
}
