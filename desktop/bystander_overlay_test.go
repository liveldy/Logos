//go:build windows

package main

import "testing"

func TestBystanderOverlayPayloadAndSupport(t *testing.T) {
	app := NewApp()
	if !app.IsBystanderOverlaySupported() {
		t.Fatalf("expected native overlay supported on Windows")
	}
	next := parseOverlayPayload(map[string]any{
		"status":          "listening",
		"isSpeaking":      true,
		"sourceText":      "How does this work?",
		"translatedText":  "这个是怎么工作的？",
		"answerText":      "It uses a layered topmost Win32 window.",
		"answerPoints":    []any{"Topmost", "Draggable"},
		"fontSize":        "lg",
		"opacity":         0.88,
		"showTranslation": true,
		"showAnswer":      true,
	}, bystanderOverlayState{})
	if next.status != "listening" || !next.isSpeaking || next.fontSize != "lg" || len(next.answerPoints) != 2 {
		t.Fatalf("unexpected parsed overlay state: %#v", next)
	}
}
