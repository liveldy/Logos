package api

import "testing"

func TestParseBystanderAnswerJSON(t *testing.T) {
	isQ, ans, pts := parseBystanderAnswerJSON("```json\n{\"is_question\":true,\"answer\":\"先讲结论\",\"key_points\":[\"要点A\",\"要点B\"]}\n```", false)
	if !isQ || ans != "先讲结论" || len(pts) != 2 {
		t.Fatalf("unexpected parse: isQ=%v ans=%q pts=%v", isQ, ans, pts)
	}
	isQ2, ans2, _ := parseBystanderAnswerJSON(`{"is_question":false,"answer":"","key_points":[]}`, false)
	if isQ2 || ans2 != "" {
		t.Fatalf("expected non-question skipped, got isQ=%v ans=%q", isQ2, ans2)
	}
	isQ3, ans3, _ := parseBystanderAnswerJSON("可以直接这样回答。", true)
	if !isQ3 || ans3 == "" {
		t.Fatalf("expected forced plain fallback, got isQ=%v ans=%q", isQ3, ans3)
	}
}
