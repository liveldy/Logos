package social

import (
	"testing"
	"time"

	"logos-server/internal/db"
)

func seedSocialUser(t *testing.T, store *db.Store, id string) {
	t.Helper()
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := store.DB.Exec(`
		INSERT INTO users (id, username, display_name, email, password_hash, created_at, updated_at)
		VALUES (?, ?, ?, ?, 'x', ?, ?)
	`, id, id, "用户_"+id, id+"@example.com", now, now); err != nil {
		t.Fatalf("seed user failed: %v", err)
	}
}

func TestFriendChatAndNotifications(t *testing.T) {
	tmp := t.TempDir()
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	seedSocialUser(t, store, "u1")
	seedSocialUser(t, store, "u2")

	var events []string
	svc := NewService(store, func(evt string, users []string, data map[string]any) {
		events = append(events, evt)
	})

	req, err := svc.SendRequest("u1", "u2", "你好")
	if err != nil {
		t.Fatalf("SendRequest: %v", err)
	}
	if err := svc.RespondRequest("u2", req.ID, "accept"); err != nil {
		t.Fatalf("RespondRequest: %v", err)
	}

	// Send human message and assistant-tagged message
	m1, err := svc.SendMessage("u1", "u2", "# Hello Markdown\n\n$E=mc^2$", "human", "", nil)
	if err != nil || m1.SenderType != "human" {
		t.Fatalf("SendMessage human failed: %v m=%#v", err, m1)
	}
	m2, err := svc.SendMessage("u1", "u2", "由助手整理发送的文献摘要", "ai_assistant", "Logos AI 助手", nil)
	if err != nil || m2.SenderType != "ai_assistant" || m2.AssistantLabel != "Logos AI 助手" {
		t.Fatalf("SendMessage ai_assistant failed: %v m=%#v", err, m2)
	}

	ov2, err := svc.GetOverview("u2")
	if err != nil {
		t.Fatalf("GetOverview u2: %v", err)
	}
	if ov2.TotalUnreadMessages != 2 || len(ov2.Friends) != 1 || ov2.Friends[0].UnreadCount != 2 {
		t.Fatalf("expected 2 unread messages for u2, got %#v", ov2)
	}

	notifs2, unread2, err := svc.ListNotifications("u2", 20)
	if err != nil {
		t.Fatalf("ListNotifications: %v", err)
	}
	if unread2 < 3 || len(notifs2) < 3 {
		t.Fatalf("expected >=3 unread notifications (friend_request + 2 messages), got unread=%d len=%d", unread2, len(notifs2))
	}

	// Reading conversation clears unread count for u2
	msgs, err := svc.ListMessages("u2", "u1", 50)
	if err != nil || len(msgs) != 2 {
		t.Fatalf("ListMessages failed: %v msgs=%#v", err, msgs)
	}
	ov2After, _ := svc.GetOverview("u2")
	if ov2After.TotalUnreadMessages != 0 {
		t.Fatalf("expected unread cleared after ListMessages, got %d", ov2After.TotalUnreadMessages)
	}

	if err := svc.MarkNotificationsRead("u2", nil); err != nil {
		t.Fatalf("MarkNotificationsRead: %v", err)
	}
	_, unreadAfter, _ := svc.ListNotifications("u2", 20)
	if unreadAfter != 0 {
		t.Fatalf("expected 0 unread notifications after mark read, got %d", unreadAfter)
	}
}
