package ai

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/tools"
)

type stubSocialAcc struct {
	sentMsg string
}

func (s *stubSocialAcc) GetOverviewJSON(uid string) (string, error)            { return `{"ok":true}`, nil }
func (s *stubSocialAcc) SearchUsersJSON(actorUID, query string) (string, error) { return `{"ok":true}`, nil }
func (s *stubSocialAcc) SendRequestJSON(fromUID, toUID, message string) (string, error) {
	return `{"ok":true}`, nil
}
func (s *stubSocialAcc) RespondRequestJSON(uid, reqID, action string) (string, error) {
	return `{"ok":true}`, nil
}
func (s *stubSocialAcc) CancelRequestJSON(uid, reqID string) (string, error) { return `{"ok":true}`, nil }
func (s *stubSocialAcc) UpdateRemarkJSON(uid, friendID, remark string) (string, error) {
	return `{"ok":true}`, nil
}
func (s *stubSocialAcc) RemoveFriendJSON(uid, friendID string) (string, error) { return `{"ok":true}`, nil }
func (s *stubSocialAcc) ListMessagesJSON(uid, friendID string, limit int) (string, error) {
	return `{"ok":true,"messages":[]}`, nil
}
func (s *stubSocialAcc) SendAssistantMessageJSON(senderUID, friendID, content, assistantLabel string) (string, error) {
	s.sentMsg = fmt.Sprintf("%s|%s|%s", friendID, assistantLabel, content)
	return `{"ok":true}`, nil
}
func (s *stubSocialAcc) Notify(userID, kind, title, body string, payload map[string]any)          {}
func (s *stubSocialAcc) NotifyEphemeral(userID, kind, title, body string, payload map[string]any) {}

type stubCollabAcc struct {
	saved bool
}

func (c *stubCollabAcc) ListProjectsJSON(uid string) (string, error)           { return `{"ok":true}`, nil }
func (c *stubCollabAcc) GetProjectDetailJSON(uid, projectID string) (string, error) {
	return `{"ok":true}`, nil
}
func (c *stubCollabAcc) ReadProjectDoc(uid, projectID, docID string, offset, limit, startLine, endLine int) (string, error) {
	return `{"ok":true,"content":"hello"}`, nil
}
func (c *stubCollabAcc) SaveProjectDocJSON(uid, projectID, docID, title, content, summary string) (string, error) {
	c.saved = true
	return `{"ok":true}`, nil
}
func (c *stubCollabAcc) CreateProjectChapterJSON(uid, projectID, title, content string) (string, error) {
	return `{"ok":true}`, nil
}
func (c *stubCollabAcc) CreateProjectProposalJSON(uid, projectID, docID, proposedContent, summary, assistantLabel string) (string, error) {
	return `{"ok":true}`, nil
}
func (c *stubCollabAcc) ResolveProjectProposalJSON(uid, projectID, proposalID, action string) (string, error) {
	return `{"ok":true}`, nil
}
func (c *stubCollabAcc) AddProjectCommentJSON(uid, projectID, docID, anchorText, content string) (string, error) {
	return `{"ok":true}`, nil
}
func (c *stubCollabAcc) PostProjectMessageJSON(uid, projectID, content, assistantModel string) (string, error) {
	return `{"ok":true}`, nil
}

func hasTool(defs []map[string]any, name string) bool {
	for _, d := range defs {
		fn, _ := d["function"].(map[string]any)
		if n, _ := fn["name"].(string); n == name {
			return true
		}
	}
	return false
}

func TestWorkbenchGatingAndSocialCollabTools(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, _ := config.Load(tmp)
	store, _ := db.Open(tmp)
	defer store.Close()
	kbMgr, _ := kb.NewManager(store, cfg, nil)
	reg := tools.NewRegistry(store)
	reg.Register(tools.NewQuizTool(cfg), 2)
	asst := NewAssistant(cfg, store, kbMgr, reg)

	sm := &stubSocialAcc{}
	cm := &stubCollabAcc{}
	asst.SetSocialManager(sm)
	asst.SetCollabManager(cm)

	// Default disabled: quiz_engine and collab_* MUST NOT appear; teaching_* NEVER appears; friends_* MUST appear
	defsOff := asst.assistantToolsForWorkbench("u_1", WorkbenchToolsConfig{Quiz: false, Teaching: true, Collab: false})
	if hasTool(defsOff, "quiz_engine") {
		t.Fatalf("expected quiz_engine hidden when quiz is disabled")
	}
	if hasTool(defsOff, "collab_save_doc") {
		t.Fatalf("expected collab_save_doc hidden when collab is disabled")
	}
	for _, d := range defsOff {
		fn, _ := d["function"].(map[string]any)
		if n, _ := fn["name"].(string); strings.HasPrefix(n, "teaching_") {
			t.Fatalf("teaching tool %s must not be exposed to main Assistant", n)
		}
	}
	if !hasTool(defsOff, "friends_send_message") {
		t.Fatalf("expected friends_send_message to be available for registered user")
	}

	// Executing disabled tools MUST be rejected cleanly
	ctxOff := WithWorkbenchTools(context.Background(), WorkbenchToolsConfig{Quiz: false, Teaching: true, Collab: false})
	if _, _, _, err := asst.executeAssistantTool(ctxOff, "u_1", &Session{ID: "s1"}, "t1", "quiz_engine", "{}", nil, newTurnTracker()); err == nil {
		t.Fatalf("expected disabled quiz_engine call to be rejected")
	}
	if _, _, _, err := asst.executeAssistantTool(ctxOff, "u_1", &Session{ID: "s1"}, "t2", "collab_save_doc", `{"project_id":"p","doc_id":"d","content":"x"}`, nil, newTurnTracker()); err == nil {
		t.Fatalf("expected disabled collab_save_doc call to be rejected")
	}

	// Friend message succeeds even when quiz/collab disabled
	if _, _, _, err := asst.executeAssistantTool(ctxOff, "u_1", &Session{ID: "s1"}, "t3", "friends_send_message", `{"friend_id":"u_2","content":"hi"}`, nil, newTurnTracker()); err != nil {
		t.Fatalf("friends_send_message failed: %v", err)
	}
	if !strings.Contains(sm.sentMsg, "u_2|") || !strings.Contains(sm.sentMsg, "|hi") {
		t.Fatalf("unexpected sent assistant friend message: %q", sm.sentMsg)
	}

	// Enabled state exposes quiz_engine & collab_* and executes collab_save_doc
	defsOn := asst.assistantToolsForWorkbench("u_1", WorkbenchToolsConfig{Quiz: true, Teaching: true, Collab: true})
	if !hasTool(defsOn, "quiz_engine") || !hasTool(defsOn, "collab_save_doc") {
		t.Fatalf("expected quiz_engine and collab_save_doc when enabled")
	}
	ctxOn := WithWorkbenchTools(context.Background(), WorkbenchToolsConfig{Quiz: true, Teaching: true, Collab: true})
	if _, _, _, err := asst.executeAssistantTool(ctxOn, "u_1", &Session{ID: "s1"}, "t4", "collab_save_doc", `{"project_id":"p1","doc_id":"d1","content":"updated"}`, nil, newTurnTracker()); err != nil {
		t.Fatalf("collab_save_doc failed when enabled: %v", err)
	}
	if !cm.saved {
		t.Fatalf("expected collab_save_doc to call CollabAccessor.SaveProjectDocJSON")
	}
}
