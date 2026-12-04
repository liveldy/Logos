package ai

import (
	"path/filepath"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/tools"
)

func TestTelemetryArchiveRecallAndHolosPanel(t *testing.T) {
	dir := t.TempDir()
	store, err := db.Open(dir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	cfg := &config.Config{
		DataDir:      dir,
		VaultDir:     filepath.Join(dir, "vault"),
		UploadsDir:   filepath.Join(dir, "uploads"),
		ArtifactsDir: filepath.Join(dir, "artifacts"),
		SharesDir:    filepath.Join(dir, "shares"),
	}
	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)

	sess, err := asst.CreateSessionFor("u_alpha", "量子力学探索", "ask_always")
	if err != nil {
		t.Fatalf("CreateSessionFor: %v", err)
	}

	u1 := &Message{SessionID: sess.ID, Role: "user", Content: "请推导薛定谔方程"}
	if err := asst.saveMessage(u1); err != nil {
		t.Fatalf("saveMessage u1: %v", err)
	}
	a1 := &Message{
		SessionID: sess.ID,
		Role:      "assistant",
		Content:   "由德布罗意关系可得……",
		Metadata: map[string]any{
			"metrics": TurnMetrics{
				PromptTokens:     1200,
				CompletionTokens: 600,
				TotalTokens:      1800,
				TokensPerSec:     85.5,
				Cost:             0.0124,
				DurationMs:       4500,
				ToolCallsCount:   2,
				Model:            "deepseek-chat",
			},
		},
	}
	if err := asst.saveMessage(a1); err != nil {
		t.Fatalf("saveMessage a1: %v", err)
	}
	asst.recordTurnUsage("u_alpha", sess.ID, a1.ID, "run_1", TurnMetrics{
		PromptTokens:     1200,
		CompletionTokens: 600,
		TotalTokens:      1800,
		TokensPerSec:     85.5,
		Cost:             0.0124,
		DurationMs:       4500,
		ToolCallsCount:   2,
		Model:            "deepseek-chat",
	})

	stats, ov, err := asst.ListSessionsStatsFor("u_alpha")
	if err != nil {
		t.Fatalf("ListSessionsStatsFor: %v", err)
	}
	if len(stats) != 1 || ov.PromptTokens != 1200 || ov.CompletionTokens != 600 || ov.ToolCallsCount != 2 {
		t.Fatalf("unexpected stats/overview: stats=%+v ov=%+v", stats, ov)
	}

	// Test archiving hides session from active dropdown but keeps in stats
	archSess, err := asst.ArchiveSessionFor("u_alpha", sess.ID, true)
	if err != nil || !archSess.Archived {
		t.Fatalf("ArchiveSessionFor failed: err=%v arch=%+v", err, archSess)
	}
	activeList, _ := asst.ListSessionsFor("u_alpha")
	if len(activeList) != 0 {
		t.Fatalf("expected archived session hidden from default active list, got %d", len(activeList))
	}
	statsAfterArch, ovAfterArch, _ := asst.ListSessionsStatsFor("u_alpha")
	if len(statsAfterArch) != 1 || !statsAfterArch[0].Archived || ovAfterArch.ArchivedSessions != 1 {
		t.Fatalf("expected archived session preserved in stats, got %+v / %+v", statsAfterArch, ovAfterArch)
	}

	// Test Holos telemetry panel aggregation
	panel := asst.BuildHolosChatTelemetryPanel()
	if panel.ID != "chat_telemetry" || len(panel.Items) < 2 {
		t.Fatalf("expected chat_telemetry panel with summary + user item, got %+v", panel)
	}
	detailResp, err := asst.HandleHolosChatTelemetryAction("view_user_chats", "user:u_alpha")
	if err != nil || detailResp["ok"] != true {
		t.Fatalf("HandleHolosChatTelemetryAction failed: err=%v resp=%+v", err, detailResp)
	}

	// Test message recall removes user+assistant turn and usage rows cleanly
	recall, err := asst.RecallUserTurn("u_alpha", sess.ID, u1.ID)
	if err != nil {
		t.Fatalf("RecallUserTurn: %v", err)
	}
	if recall.Content != "请推导薛定谔方程" || len(recall.DeletedIDs) != 2 {
		t.Fatalf("unexpected recall output: %+v", recall)
	}
	remMsgs, _ := asst.GetMessages(sess.ID)
	if len(remMsgs) != 0 {
		t.Fatalf("expected 0 remaining messages after recall, got %d", len(remMsgs))
	}
}
