package ai

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/social"
	"logos-server/internal/tools"
)

func TestAssistantDoneNotificationIsEphemeralAndExcludedFromInbox(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	var busEvents []string
	soc := social.NewService(store, func(evt string, users []string, data map[string]any) {
		busEvents = append(busEvents, evt)
	})

	item := soc.PublishSystemOnlyNotification("user_1", "assistant_done", "Logos 助手已完成对话", "摘要内容", map[string]any{"session_id": "s1"})
	if item == nil || item.Kind != "assistant_done" {
		t.Fatalf("expected published ephemeral notification, got %#v", item)
	}
	if len(busEvents) != 1 || busEvents[0] != "notification" {
		t.Fatalf("expected 1 SSE notification event, got %v", busEvents)
	}

	// Legacy or direct inserts of assistant_done are also filtered out of ListNotifications
	_, _ = store.DB.Exec(`
		INSERT INTO user_notifications (id, user_id, kind, title, body, payload_json, is_read, created_at)
		VALUES ('legacy_1', 'user_1', 'assistant_done', 'old', 'old', '{}', 0, ?)
	`, time.Now().UTC().Format(time.RFC3339))

	list, unread, err := soc.ListNotifications("user_1", 20)
	if err != nil {
		t.Fatalf("ListNotifications: %v", err)
	}
	if len(list) != 0 || unread != 0 {
		t.Fatalf("expected assistant_done excluded from notification inbox, got len=%d unread=%d", len(list), unread)
	}
}

func TestArchivePolicyGranularAccess(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, _ := config.Load(tmp)
	store, _ := db.Open(tmp)
	defer store.Close()
	kbMgr, _ := kb.NewManager(store, cfg, nil)

	doc, err := kbMgr.CreateDocFor("u1", "", "", "archive-note.md", "归档测试文档", "# 归档测试\n\nSecretKeywordHere", nil, "user")
	if err != nil {
		t.Fatalf("CreateDocFor: %v", err)
	}
	if _, err := kbMgr.SetDocArchivedFor("u1", doc.ID, true); err != nil {
		t.Fatalf("SetDocArchivedFor: %v", err)
	}

	// Defaults must all be false
	defPol := auth.ParseArchivePolicyMap(nil)
	if defPol.AllowSearch || defPol.AllowReference || defPol.AllowReadEdit || defPol.AllowTools {
		t.Fatalf("expected default ArchivePolicy all false, got %+v", defPol)
	}

	// Search disabled vs enabled
	if docs, _ := kbMgr.SearchForFiltered("u1", "SecretKeywordHere", 10, false); len(docs) != 0 {
		t.Fatalf("expected archived doc hidden when AllowSearch=false, got %d", len(docs))
	}
	if docs, _ := kbMgr.SearchForFiltered("u1", "SecretKeywordHere", 10, true); len(docs) != 1 {
		t.Fatalf("expected archived doc found when AllowSearch=true, got %d", len(docs))
	}

	// Read / edit disabled vs enabled
	if _, gErr := kbMgr.GetDocForWithPolicy("u1", doc.ID, false); !errors.Is(gErr, kb.ErrArchived) {
		t.Fatalf("expected ErrArchived when allowArchived=false, got %v", gErr)
	}
	if d, gErr := kbMgr.GetDocForWithPolicy("u1", doc.ID, true); gErr != nil || d.ID != doc.ID {
		t.Fatalf("expected read success when allowArchived=true, got err=%v", gErr)
	}
	if _, uErr := kbMgr.UpdateDocWithPolicyFor("u1", doc.ID, "__KEEP__", "__KEEP__", "", doc.Title, "# 新内容", nil, "user", "test", false); !errors.Is(uErr, kb.ErrArchived) {
		t.Fatalf("expected ErrArchived on update when allowArchived=false, got %v", uErr)
	}
	if uDoc, uErr := kbMgr.UpdateDocWithPolicyFor("u1", doc.ID, "__KEEP__", "__KEEP__", "", doc.Title, "# 新内容", nil, "user", "test", true); uErr != nil || !strings.Contains(uDoc.Content, "新内容") {
		t.Fatalf("expected update success when allowArchived=true, got err=%v", uErr)
	}
}

func TestAssistantCustomRulesSkillsSettingsAndAskUser(t *testing.T) {
	// 1. Rules & /skill prompt injection
	sec := buildCustomRulesAndSkillsSection("始终使用简洁中文作答。", []auth.AssistantSkill{
		{ID: "s1", Name: "论文精读", Command: "paper", Description: "三步法拆解学术论文", Prompt: "按背景-方法-实验输出摘要", Enabled: true},
		{ID: "s2", Name: "关闭技能", Command: "disabled", Description: "不应注入", Prompt: "NEVER", Enabled: false},
	}, "/paper 分析这篇论文")
	if !strings.Contains(sec, "始终使用简洁中文作答") || !strings.Contains(sec, "按背景-方法-实验输出摘要") || strings.Contains(sec, "NEVER") {
		t.Fatalf("unexpected custom rules/skills section: %s", sec)
	}

	// 2. Settings tool sync event
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, _ := config.Load(tmp)
	store, _ := db.Open(tmp)
	defer store.Close()
	kbMgr, _ := kb.NewManager(store, cfg, nil)
	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)
	sess, err := asst.CreateSessionFor("client_local", "测试", "")
	if err != nil {
		t.Fatalf("CreateSessionFor: %v", err)
	}

	var events []StreamEvent
	emit := func(ev StreamEvent) { events = append(events, ev) }
	out, _, _, err := asst.executeAssistantTool(context.Background(), "client_local", sess, "tc_1", "assistant_settings_update", `{"language":"en","archive_policy":{"allow_search":true}}`, emit, nil)
	if err != nil {
		t.Fatalf("assistant_settings_update failed: %v", err)
	}
	if !strings.Contains(out, `"language":"en"`) {
		t.Fatalf("expected language update in output, got %s", out)
	}
	sawSettingsEvt := false
	for _, ev := range events {
		if ev.Type == "settings_updated" {
			sawSettingsEvt = true
		}
	}
	if !sawSettingsEvt {
		t.Fatalf("expected settings_updated SSE event")
	}

	// 3. Interactive ask_user & SubmitAskReply flow via LiveRun
	lr := &LiveRun{
		ID:         "run_test",
		OwnerID:    "client_local",
		SessionID:  sess.ID,
		askReplyCh: make(chan AskUserReply, 2),
	}
	asst.runsMu.Lock()
	asst.sessionLive["client_local:"+sess.ID] = lr.ID
	asst.liveRuns[lr.ID] = lr
	asst.runsMu.Unlock()

	askEvents := make(chan StreamEvent, 4)
	doneCh := make(chan string, 1)
	go func() {
		ctx := WithLiveRun(context.Background(), lr)
		resJSON, _, _, _ := asst.executeAssistantTool(ctx, "client_local", sess, "tc_ask", "ask_user", `{"question":"导出哪种格式？","options":["Markdown","PDF"]}`, func(ev StreamEvent) {
			askEvents <- ev
		}, nil)
		doneCh <- resJSON
	}()

	var askID string
	select {
	case ev := <-askEvents:
		if ev.Type != "ask_user" {
			t.Fatalf("expected ask_user event, got %s", ev.Type)
		}
		p := ev.Data.(*AskUserPrompt)
		askID = p.ID
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for ask_user event")
	}

	if err := asst.SubmitAskReply("client_local", sess.ID, askID, []string{"PDF"}, "需要带目录"); err != nil {
		t.Fatalf("SubmitAskReply: %v", err)
	}

	select {
	case resJSON := <-doneCh:
		var parsed map[string]any
		_ = json.Unmarshal([]byte(resJSON), &parsed)
		if parsed["ok"] != true || !strings.Contains(parsed["answer"].(string), "需要带目录") {
			t.Fatalf("unexpected ask_user tool return: %s", resJSON)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for ask_user tool completion")
	}
}

func TestAssistantMemoryToolsGatingAndExecution(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, _ := config.Load(tmp)
	store, _ := db.Open(tmp)
	defer store.Close()
	kbMgr, _ := kb.NewManager(store, cfg, nil)
	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)
	sess, err := asst.CreateSessionFor("client_local", "记忆测试", "")
	if err != nil {
		t.Fatalf("CreateSessionFor: %v", err)
	}

	// Disabled when wb.Memory == false
	defsOff := asst.assistantToolsForWorkbench("client_local", WorkbenchToolsConfig{Memory: false})
	for _, d := range defsOff {
		if fn, _ := d["function"].(map[string]any); fn["name"] == "memory_create_deck" {
			t.Fatalf("expected memory_create_deck hidden when Memory=false")
		}
	}
	ctxOff := WithWorkbenchTools(context.Background(), WorkbenchToolsConfig{Memory: false})
	if _, _, _, err := asst.executeAssistantTool(ctxOff, "client_local", sess, "tc_m0", "memory_list_decks", "{}", nil, nil); err == nil {
		t.Fatalf("expected memory_list_decks rejected when Memory=false")
	}

	// Enabled: list + create_deck + update_plan + start_practice emit SSE commands cleanly
	decksSnap := []map[string]any{{"id": "d1", "title": "Core Vocab", "total_words": 18}}
	ctxOn := WithMemoryDecks(WithWorkbenchTools(context.Background(), WorkbenchToolsConfig{Memory: true}), decksSnap)

	listOut, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_m1", "memory_list_decks", "{}", nil, nil)
	if err != nil || !strings.Contains(listOut, "Core Vocab") {
		t.Fatalf("memory_list_decks failed: err=%v out=%s", err, listOut)
	}

	var events []StreamEvent
	emit := func(ev StreamEvent) { events = append(events, ev) }
	createArgs := `{"title":"考研词表","markdown_table":"| 汉译 | 音标 | 词汇 |\n|---|---|---|\n| 实证的 | /imp/ | empirical |\n| 范式 | /par/ | paradigm |","daily_quota":12}`
	cOut, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_m2", "memory_create_deck", createArgs, emit, nil)
	if err != nil || !strings.Contains(cOut, `"total_words":2`) {
		t.Fatalf("memory_create_deck failed: err=%v out=%s", err, cOut)
	}

	pOut, _, _, err := asst.executeAssistantTool(ctxOn, "client_local", sess, "tc_m3", "memory_start_practice", `{"deck_title":"考研词表","selection_mode":"plan","method":"dictation","focus_mode":true}`, emit, nil)
	if err != nil || !strings.Contains(pOut, `"focus_mode":true`) {
		t.Fatalf("memory_start_practice failed: err=%v out=%s", err, pOut)
	}

	memCmds := 0
	for _, ev := range events {
		if ev.Type == "memory_command" {
			memCmds++
		}
	}
	if memCmds != 2 {
		t.Fatalf("expected 2 memory_command SSE events, got %d", memCmds)
	}
}
