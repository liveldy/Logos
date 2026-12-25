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

func TestIsSameLanguageGo(t *testing.T) {
	if !isSameLanguageGo("今天我们讨论一下系统架构设计和性能优化。", "auto", "zh") {
		t.Fatalf("expected Chinese text recognized as zh")
	}
	if isSameLanguageGo("Let's discuss the system architecture and latency budget.", "auto", "zh") {
		t.Fatalf("expected English text NOT treated as zh")
	}
	if !isSameLanguageGo("Let's discuss the system architecture and latency budget.", "auto", "en") {
		t.Fatalf("expected English text recognized as en")
	}
	if isSameLanguageGo("今日はシステム設計について話します。", "auto", "zh") {
		t.Fatalf("expected Japanese text NOT treated as zh")
	}
	if !isSameLanguageGo("今日はシステム設計について話します。", "auto", "ja") {
		t.Fatalf("expected Japanese text recognized as ja")
	}
	if !isSameLanguageGo("오늘 회의 일정을 공유합니다.", "auto", "ko") {
		t.Fatalf("expected Korean text recognized as ko")
	}
}

func TestParseAudioAIAndSpeakerAssignment(t *testing.T) {
	txt, spk, lang := parseAudioAIJSON("```json\n{\"text\":\"大家好，今天讨论进度。\",\"speaker_tag\":\"角色 2\",\"language\":\"zh\"}\n```")
	if txt != "大家好，今天讨论进度。" || spk != "角色 2" || lang != "zh" {
		t.Fatalf("unexpected parseAudioAIJSON: %q %q %q", txt, spk, lang)
	}
	if !looksLikeChatAudioModel("qwen3-omni-flash", "https://dashscope.aliyuncs.com/compatible-mode/v1", "auto") {
		t.Fatalf("expected qwen3-omni-flash routed to chat_audio")
	}
	if looksLikeChatAudioModel("whisper-large-v3-turbo", "https://api.groq.com/openai/v1", "auto") {
		t.Fatalf("expected whisper-large-v3-turbo routed to whisper")
	}
	sid := "unit_ai_spk_test"
	resetAISpeakerSession(sid)
	id1, _, c1, ch1 := assignAISpeakerRole(sid, "角色 1")
	id2, _, c2, ch2 := assignAISpeakerRole(sid, "角色 2")
	id3, _, _, ch3 := assignAISpeakerRole(sid, "角色 1")
	resetAISpeakerSession(sid)
	if id1 != "spk_1" || c1 != 0 || ch1 {
		t.Fatalf("unexpected spk1: %s %d %v", id1, c1, ch1)
	}
	if id2 != "spk_2" || c2 != 1 || !ch2 {
		t.Fatalf("unexpected spk2: %s %d %v", id2, c2, ch2)
	}
	if id3 != "spk_1" || !ch3 {
		t.Fatalf("unexpected spk3: %s %v", id3, ch3)
	}
}
