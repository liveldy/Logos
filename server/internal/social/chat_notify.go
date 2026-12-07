package social

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
)

type DirectMessage struct {
	ID             string         `json:"id"`
	SenderID       string         `json:"sender_id"`
	RecipientID    string         `json:"recipient_id"`
	SenderType     string         `json:"sender_type"` // human | ai_assistant
	SenderName     string         `json:"sender_name"`
	AssistantLabel string         `json:"assistant_label,omitempty"`
	Content        string         `json:"content"`
	Metadata       map[string]any `json:"metadata,omitempty"`
	IsRead         bool           `json:"is_read"`
	CreatedAt      string         `json:"created_at"`
}

type NotificationItem struct {
	ID        string         `json:"id"`
	UserID    string         `json:"user_id"`
	Kind      string         `json:"kind"` // assistant_done | friend_message | friend_request | friend_accepted | collab_update | system
	Title     string         `json:"title"`
	Body      string         `json:"body"`
	Payload   map[string]any `json:"payload,omitempty"`
	IsRead    bool           `json:"is_read"`
	CreatedAt string         `json:"created_at"`
}

func firstNonEmptyStr(vals ...string) string {
	for _, v := range vals {
		if s := strings.TrimSpace(v); s != "" {
			return s
		}
	}
	return ""
}

func truncatePreview(raw string, maxRunes int) string {
	s := strings.Join(strings.Fields(strings.TrimSpace(raw)), " ")
	r := []rune(s)
	if len(r) <= maxRunes {
		return s
	}
	return string(r[:maxRunes]) + "..."
}

func (s *Service) unreadCountsMap(uid string) (map[string]int, int) {
	m := map[string]int{}
	total := 0
	if s == nil || s.store == nil || !isValidAccount(uid) {
		return m, 0
	}
	rows, err := s.store.DB.Query(`
		SELECT sender_id, COUNT(*)
		FROM friend_messages
		WHERE recipient_id = ? AND is_read = 0
		GROUP BY sender_id
	`, uid)
	if err != nil {
		return m, 0
	}
	for rows.Next() {
		var sid string
		var cnt int
		if rows.Scan(&sid, &cnt) == nil && sid != "" {
			m[sid] = cnt
			total += cnt
		}
	}
	_ = rows.Close()
	return m, total
}

func (s *Service) latestMessageWith(uid, friendID string) *DirectMessage {
	if s == nil || s.store == nil || !isValidAccount(uid) || !isValidAccount(friendID) {
		return nil
	}
	var m DirectMessage
	var metaRaw string
	var readInt int
	err := s.store.DB.QueryRow(`
		SELECT id, sender_id, recipient_id, sender_type, sender_name, assistant_label, content, metadata_json, is_read, created_at
		FROM friend_messages
		WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
		ORDER BY created_at DESC, rowid DESC
		LIMIT 1
	`, uid, friendID, friendID, uid).Scan(&m.ID, &m.SenderID, &m.RecipientID, &m.SenderType, &m.SenderName, &m.AssistantLabel, &m.Content, &metaRaw, &readInt, &m.CreatedAt)
	if err == sql.ErrNoRows || err != nil {
		return nil
	}
	m.IsRead = readInt != 0
	m.Metadata = map[string]any{}
	if metaRaw != "" {
		_ = json.Unmarshal([]byte(metaRaw), &m.Metadata)
	}
	return &m
}

func (s *Service) ListMessages(uid, friendID string, limit int) ([]DirectMessage, error) {
	if !isValidAccount(uid) {
		return nil, fmt.Errorf("请先登录后查看好友消息")
	}
	friendID = strings.TrimSpace(friendID)
	if !s.AreFriends(uid, friendID) {
		return nil, fmt.Errorf("对方还不是你的好友，无法查看聊天记录")
	}
	if limit <= 0 || limit > 200 {
		limit = 80
	}
	rows, err := s.store.DB.Query(`
		SELECT id, sender_id, recipient_id, sender_type, sender_name, assistant_label, content, metadata_json, is_read, created_at
		FROM friend_messages
		WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
		ORDER BY created_at DESC, rowid DESC
		LIMIT ?
	`, uid, friendID, friendID, uid, limit)
	if err != nil {
		return nil, err
	}
	var rev []DirectMessage
	for rows.Next() {
		var m DirectMessage
		var metaRaw string
		var readInt int
		if rows.Scan(&m.ID, &m.SenderID, &m.RecipientID, &m.SenderType, &m.SenderName, &m.AssistantLabel, &m.Content, &metaRaw, &readInt, &m.CreatedAt) == nil {
			m.IsRead = readInt != 0
			m.Metadata = map[string]any{}
			if metaRaw != "" {
				_ = json.Unmarshal([]byte(metaRaw), &m.Metadata)
			}
			rev = append(rev, m)
		}
	}
	_ = rows.Close()

	// Reverse into chronological order
	out := make([]DirectMessage, 0, len(rev))
	for i := len(rev) - 1; i >= 0; i-- {
		out = append(out, rev[i])
	}

	// Mark incoming messages as read cleanly after closing rows
	res, _ := s.store.DB.Exec(`
		UPDATE friend_messages SET is_read = 1
		WHERE sender_id = ? AND recipient_id = ? AND is_read = 0
	`, friendID, uid)
	if res != nil {
		if aff, _ := res.RowsAffected(); aff > 0 {
			s.emit([]string{uid}, "messages_read")
		}
	}
	return out, nil
}

func (s *Service) SendMessage(senderUID, recipientUID, content, senderType, assistantLabel string, meta map[string]any) (*DirectMessage, error) {
	if !isValidAccount(senderUID) {
		return nil, fmt.Errorf("请先登录后再发送好友消息")
	}
	recipientUID = strings.TrimSpace(recipientUID)
	content = strings.TrimSpace(content)
	if recipientUID == "" {
		return nil, fmt.Errorf("好友用户 ID 不能为空")
	}
	if content == "" {
		return nil, fmt.Errorf("消息内容不能为空")
	}
	if !s.AreFriends(senderUID, recipientUID) {
		return nil, fmt.Errorf("对方还不是你的好友，请先互加好友后再发送消息")
	}

	st := strings.TrimSpace(senderType)
	if st != "ai_assistant" {
		st = "human"
		assistantLabel = ""
	} else {
		assistantLabel = firstNonEmptyStr(assistantLabel, "Logos AI 助手")
	}

	profs := s.GetUserProfiles([]string{senderUID})
	senderName := senderUID
	if u, ok := profs[senderUID]; ok {
		senderName = firstNonEmptyStr(u.DisplayName, u.Username, senderUID)
	}
	if meta == nil {
		meta = map[string]any{}
	}
	if st == "ai_assistant" {
		meta["via_assistant"] = true
		meta["assistant_label"] = assistantLabel
	}
	metaRaw, _ := json.Marshal(meta)
	now := time.Now().UTC().Format(time.RFC3339)

	m := &DirectMessage{
		ID:             uuid.NewString(),
		SenderID:       senderUID,
		RecipientID:    recipientUID,
		SenderType:     st,
		SenderName:     senderName,
		AssistantLabel: assistantLabel,
		Content:        content,
		Metadata:       meta,
		IsRead:         false,
		CreatedAt:      now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO friend_messages (id, sender_id, recipient_id, sender_type, sender_name, assistant_label, content, metadata_json, is_read, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
	`, m.ID, m.SenderID, m.RecipientID, m.SenderType, m.SenderName, m.AssistantLabel, m.Content, string(metaRaw), now); err != nil {
		return nil, err
	}

	if s.notify != nil {
		s.notify("friend_message", []string{senderUID, recipientUID}, map[string]any{
			"sender_id":    senderUID,
			"recipient_id": recipientUID,
			"message":      m,
		})
	}

	notifTitle := fmt.Sprintf("来自好友 %s 的新消息", senderName)
	if st == "ai_assistant" {
		notifTitle = fmt.Sprintf("来自 %s（%s 代发）的新消息", senderName, assistantLabel)
	}
	_, _ = s.CreateNotification(recipientUID, "friend_message", notifTitle, truncatePreview(content, 120), map[string]any{
		"friend_id":       senderUID,
		"friend_name":     senderName,
		"sender_type":     st,
		"assistant_label": assistantLabel,
		"message_id":      m.ID,
	})
	return m, nil
}

func (s *Service) CreateNotification(userID, kind, title, body string, payload map[string]any) (*NotificationItem, error) {
	if s == nil || s.store == nil || !isValidAccount(userID) {
		return nil, nil
	}
	if payload == nil {
		payload = map[string]any{}
	}
	pRaw, _ := json.Marshal(payload)
	now := time.Now().UTC().Format(time.RFC3339)
	item := &NotificationItem{
		ID:        uuid.NewString(),
		UserID:    userID,
		Kind:      firstNonEmptyStr(kind, "system"),
		Title:     firstNonEmptyStr(title, "系统通知"),
		Body:      strings.TrimSpace(body),
		Payload:   payload,
		IsRead:    false,
		CreatedAt: now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO user_notifications (id, user_id, kind, title, body, payload_json, is_read, created_at)
		VALUES (?, ?, ?, ?, ?, ?, 0, ?)
	`, item.ID, item.UserID, item.Kind, item.Title, item.Body, string(pRaw), now); err != nil {
		return nil, err
	}
	if s.notify != nil {
		s.notify("notification", []string{userID}, map[string]any{
			"notification": item,
		})
	}
	return item, nil
}

// PublishSystemOnlyNotification emits an ephemeral OS-level notification event over SSE
// without persisting a row in user_notifications (used for background assistant_done alerts).
func (s *Service) PublishSystemOnlyNotification(userID, kind, title, body string, payload map[string]any) *NotificationItem {
	if s == nil || !isValidAccount(userID) {
		return nil
	}
	nextPayload := map[string]any{"system_only": true}
	for k, v := range payload {
		nextPayload[k] = v
	}
	now := time.Now().UTC().Format(time.RFC3339)
	item := &NotificationItem{
		ID:        uuid.NewString(),
		UserID:    userID,
		Kind:      firstNonEmptyStr(kind, "system"),
		Title:     firstNonEmptyStr(title, "系统通知"),
		Body:      strings.TrimSpace(body),
		Payload:   nextPayload,
		IsRead:    true,
		CreatedAt: now,
	}
	if s.notify != nil {
		s.notify("notification", []string{userID}, map[string]any{
			"notification": item,
		})
	}
	return item
}

func (s *Service) ListNotifications(userID string, limit int) ([]NotificationItem, int, error) {
	if !isValidAccount(userID) {
		return []NotificationItem{}, 0, nil
	}
	if limit <= 0 || limit > 100 {
		limit = 40
	}
	rows, err := s.store.DB.Query(`
		SELECT id, user_id, kind, title, body, payload_json, is_read, created_at
		FROM user_notifications
		WHERE user_id = ? AND kind != 'assistant_done'
		ORDER BY created_at DESC, rowid DESC
		LIMIT ?
	`, userID, limit)
	if err != nil {
		return nil, 0, err
	}
	var list []NotificationItem
	for rows.Next() {
		var n NotificationItem
		var pRaw string
		var rInt int
		if rows.Scan(&n.ID, &n.UserID, &n.Kind, &n.Title, &n.Body, &pRaw, &rInt, &n.CreatedAt) == nil {
			n.IsRead = rInt != 0
			n.Payload = map[string]any{}
			if pRaw != "" {
				_ = json.Unmarshal([]byte(pRaw), &n.Payload)
			}
			list = append(list, n)
		}
	}
	_ = rows.Close()
	if list == nil {
		list = []NotificationItem{}
	}
	var unread int
	_ = s.store.DB.QueryRow(`SELECT COUNT(*) FROM user_notifications WHERE user_id = ? AND is_read = 0 AND kind != 'assistant_done'`, userID).Scan(&unread)
	return list, unread, nil
}

func (s *Service) MarkNotificationsRead(userID string, ids []string) error {
	if !isValidAccount(userID) {
		return nil
	}
	if len(ids) == 0 {
		_, err := s.store.DB.Exec(`UPDATE user_notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`, userID)
		return err
	}
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id != "" {
			_, _ = s.store.DB.Exec(`UPDATE user_notifications SET is_read = 1 WHERE id = ? AND user_id = ?`, id, userID)
		}
	}
	return nil
}

func (s *Service) ClearNotifications(userID string) error {
	if !isValidAccount(userID) {
		return nil
	}
	_, err := s.store.DB.Exec(`DELETE FROM user_notifications WHERE user_id = ?`, userID)
	return err
}
