package ai

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/tools"
)

func TestAssistantLockPromptAndProtectTools(t *testing.T) {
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
	sess, err := asst.CreateSessionFor("u_ai", "加密会话", "")
	if err != nil {
		t.Fatalf("CreateSessionFor: %v", err)
	}

	doc, err := kbMgr.CreateDocFor("u_ai", "", "", "private.md", "私密备忘", "秘密内容 SEC_987", nil, "u_ai")
	if err != nil {
		t.Fatalf("CreateDocFor: %v", err)
	}
	if _, err := kbMgr.SetDocPasswordFor("u_ai", doc.ID, "123456", ""); err != nil {
		t.Fatalf("SetDocPasswordFor: %v", err)
	}

	lr := &LiveRun{
		ID:        "run_lock_test",
		OwnerID:   "u_ai",
		SessionID: sess.ID,
		pwReplyCh: make(chan PasswordPromptReply, 2),
	}
	asst.runsMu.Lock()
	asst.sessionLive["u_ai:"+sess.ID] = lr.ID
	asst.liveRuns[lr.ID] = lr
	asst.runsMu.Unlock()

	evCh := make(chan StreamEvent, 8)
	doneCh := make(chan string, 1)
	go func() {
		ctx := WithLiveRun(context.Background(), lr)
		resJSON, _, _, execErr := asst.executeAssistantTool(ctx, "u_ai", sess, "tc_read", "kb_read", `{"target":"`+doc.ID+`"}`, func(ev StreamEvent) {
			evCh <- ev
		}, nil)
		if execErr != nil {
			doneCh <- "ERR:" + execErr.Error()
			return
		}
		doneCh <- resJSON
	}()

	var promptID string
	select {
	case ev := <-evCh:
		if ev.Type != "password_prompt" {
			t.Fatalf("expected password_prompt event, got %s", ev.Type)
		}
		p := ev.Data.(*PasswordPrompt)
		if p.TargetType != "doc" || p.TargetID != doc.ID || p.Mode != "unlock" {
			t.Fatalf("unexpected password_prompt payload: %+v", p)
		}
		promptID = p.ID
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for password_prompt")
	}

	// Simulate client verifying password directly with backend then notifying chat run
	if _, _, err := kbMgr.UnlockDocFor("u_ai", doc.ID, "123456"); err != nil {
		t.Fatalf("UnlockDocFor failed: %v", err)
	}
	if err := asst.SubmitPasswordReply("u_ai", sess.ID, PasswordPromptReply{PromptID: promptID, Unlocked: true}); err != nil {
		t.Fatalf("SubmitPasswordReply: %v", err)
	}

	select {
	case out := <-doneCh:
		if !strings.Contains(out, "SEC_987") {
			t.Fatalf("expected kb_read to retry and return doc content after unlock, got: %s", out)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for kb_read retry completion")
	}

	// kb_protect relock locks immediately
	relockOut, _, _, err := asst.executeAssistantTool(context.Background(), "u_ai", sess, "tc_relock", "kb_protect", `{"action":"relock","target_type":"doc","target":"`+doc.ID+`"}`, nil, nil)
	if err != nil {
		t.Fatalf("kb_protect relock failed: %v", err)
	}
	var relockParsed map[string]any
	_ = json.Unmarshal([]byte(relockOut), &relockParsed)
	if relockParsed["locked"] != true {
		t.Fatalf("expected locked=true after relock, got %s", relockOut)
	}
}
