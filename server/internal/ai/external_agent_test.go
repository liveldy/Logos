package ai

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/tools"
)

func TestRunExternalAgentFiltersThinkingAndTools(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)

	var round int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := atomic.AddInt32(&round, 1)
		w.Header().Set("Content-Type", "text/event-stream")
		flusher, _ := w.(http.Flusher)
		send := func(line string) {
			_, _ = fmt.Fprintf(w, "data: %s\n\n", line)
			if flusher != nil {
				flusher.Flush()
			}
		}
		if n == 1 {
			send(`{"choices":[{"delta":{"reasoning_content":"secret reasoning step"}}]}`)
			send(`{"choices":[{"delta":{"content":"<th"}}]}`)
			send(`{"choices":[{"delta":{"content":"ink>inline hidden block</thi"}}]}`)
			send(`{"choices":[{"delta":{"content":"nk>\n"}}]}`)
			send(`{"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_kb","function":{"name":"kb_list_books","arguments":"{}"}}]}}]}`)
			send(`{"choices":[{"delta":{"tool_calls":[{"index":1,"id":"call_quiz","function":{"name":"teaching_launch_quiz","arguments":"{\"title\":\"Linear Algebra\"}"}}]}}]}`)
			send(`{"choices":[{"finish_reason":"tool_calls"}]}`)
		} else {
			send(`{"choices":[{"delta":{"reasoning_content":"second reasoning"}}]}`)
			send(`{"choices":[{"delta":{"content":"<thought>secret thought</thought>\n\n请完成"}}]}`)
			send(`{"choices":[{"delta":{"content":"小测：线性代数！"}}]}`)
			send(`{"choices":[{"finish_reason":"stop"}]}`)
		}
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
	}))
	defer srv.Close()

	var events []StreamEvent
	var streamedText strings.Builder
	extraCalled := false

	res, err := asst.RunExternalAgent(context.Background(), ExternalAgentRequest{
		OwnerID:   "u_test",
		SessionID: "teach_course_1",
		Messages: []map[string]any{
			{"role": "system", "content": "You are a tutor."},
			{"role": "user", "content": "Give me a quiz"},
		},
		LLM: &LLMOverride{
			BaseURL: srv.URL + "/v1",
			APIKey:  "sk-test",
			Model:   "test-model",
		},
		ExtraTools: []map[string]any{
			{
				"type": "function",
				"function": map[string]any{
					"name":        "teaching_launch_quiz",
					"description": "Launch a quiz",
					"parameters": map[string]any{
						"type":       "object",
						"properties": map[string]any{"title": map[string]any{"type": "string"}},
					},
				},
			},
		},
		ExtraToolHandler: func(ctx context.Context, name, argsJSON string) (string, bool, error) {
			if name == "teaching_launch_quiz" {
				extraCalled = true
				return `{"ok":true}`, true, nil
			}
			return "", false, nil
		},
	}, func(evt StreamEvent) {
		events = append(events, evt)
		if evt.Type == "delta" {
			if s, ok := evt.Data.(string); ok {
				streamedText.WriteString(s)
			}
		}
	})
	if err != nil {
		t.Fatalf("RunExternalAgent failed: %v", err)
	}
	if !extraCalled {
		t.Fatalf("expected extra tool teaching_launch_quiz to be invoked")
	}
	if res.ToolCallsCount != 2 {
		t.Fatalf("expected 2 tool calls executed, got %d", res.ToolCallsCount)
	}
	for _, ev := range events {
		if ev.Type != "delta" {
			t.Fatalf("unexpected non-delta event emitted to external caller: %s", ev.Type)
		}
	}
	for _, forbidden := range []string{"secret reasoning", "inline hidden", "secret thought", "<think", "</think", "<thought", "call_kb", "kb_list_books"} {
		if strings.Contains(streamedText.String(), forbidden) || strings.Contains(res.Content, forbidden) {
			t.Fatalf("visible output leaked forbidden content %q: %q", forbidden, res.Content)
		}
	}
	if res.Content != "请完成小测：线性代数！" {
		t.Fatalf("unexpected final content: %q", res.Content)
	}
}
