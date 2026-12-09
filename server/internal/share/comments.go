package share

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
)

const MaxShareCommentBytes = 64 * 1024

// ShareComment represents a Markdown-formatted comment attached to a shared item
// (primarily shared docs, and optionally shared books/images).
type ShareComment struct {
	ID         string `json:"id"`
	ShareID    string `json:"share_id"`
	ChapterIdx int    `json:"chapter_idx"`
	AuthorID   string `json:"author_id"`
	AuthorName string `json:"author_name"`
	Content    string `json:"content"`
	CreatedAt  string `json:"created_at"`
}

func (m *Manager) publishCommentEvent(item *ShareItem, commentID, action string) {
	if item == nil {
		return
	}
	if m.publish != nil && item.Status == StatusApproved {
		m.publish("share_comments_updated", map[string]any{
			"share_id":   item.ID,
			"comment_id": commentID,
			"action":     action,
		})
	}
	m.notifyChanged("comment_"+action, item.ID, item.AuthorID, item.Status, item.Status == StatusApproved)
}

// ListComments lists comments on a shared item in chronological order.
// Public viewers may only read comments of approved share items; the item's owner may also read pending/rejected items.
func (m *Manager) ListComments(shareID, viewerID string) ([]ShareComment, error) {
	item, err := m.GetItem(shareID, viewerID, false)
	if err != nil {
		return nil, err
	}
	rows, err := m.store.DB.Query(`
		SELECT id, share_id, chapter_idx, author_id, author_name, content, created_at
		FROM share_comments
		WHERE share_id = ?
		ORDER BY created_at ASC, rowid ASC
		LIMIT 500`, item.ID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]ShareComment, 0, 8)
	for rows.Next() {
		var c ShareComment
		if err := rows.Scan(&c.ID, &c.ShareID, &c.ChapterIdx, &c.AuthorID, &c.AuthorName, &c.Content, &c.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// AddComment appends a new Logos Markdown comment to a shared item and returns the created comment plus target share metadata.
func (m *Manager) AddComment(shareID, authorID, authorName, content string, chapterIdx int) (*ShareComment, *ShareItem, error) {
	actor := strings.TrimSpace(authorID)
	if actor == "" {
		return nil, nil, ErrForbidden
	}
	item, err := m.GetItem(shareID, actor, false)
	if err != nil {
		return nil, nil, err
	}
	cleanContent := strings.TrimSpace(strings.ReplaceAll(content, "\r\n", "\n"))
	if cleanContent == "" {
		return nil, nil, fmt.Errorf("%w: 评论内容不能为空", ErrInvalid)
	}
	if len(cleanContent) > MaxShareCommentBytes {
		return nil, nil, ErrTooLarge
	}
	if chapterIdx < -1 {
		chapterIdx = -1
	}
	now := time.Now().Format(time.RFC3339)
	comment := &ShareComment{
		ID:         "cmt_" + strings.ReplaceAll(uuid.NewString(), "-", "")[:16],
		ShareID:    item.ID,
		ChapterIdx: chapterIdx,
		AuthorID:   actor,
		AuthorName: normalizeAuthor(authorName),
		Content:    cleanContent,
		CreatedAt:  now,
	}
	if _, err := m.store.DB.Exec(`
		INSERT INTO share_comments (id, share_id, chapter_idx, author_id, author_name, content, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)`,
		comment.ID, comment.ShareID, comment.ChapterIdx, comment.AuthorID, comment.AuthorName, comment.Content, comment.CreatedAt,
	); err != nil {
		return nil, nil, err
	}
	m.publishCommentEvent(item, comment.ID, "create")
	return comment, item, nil
}

// DeleteComment removes a comment if actorID is the comment author, the share item owner, or an admin.
func (m *Manager) DeleteComment(shareID, commentID, actorID string, isAdmin bool) error {
	cleanShareID := strings.TrimSpace(shareID)
	cleanCommentID := strings.TrimSpace(commentID)
	actor := strings.TrimSpace(actorID)
	if cleanShareID == "" || cleanCommentID == "" {
		return ErrNotFound
	}
	item, err := m.getRaw(cleanShareID)
	if err != nil {
		return err
	}
	var commentAuthorID string
	err = m.store.DB.QueryRow(`
		SELECT author_id FROM share_comments WHERE id = ? AND share_id = ?`,
		cleanCommentID, item.ID,
	).Scan(&commentAuthorID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		}
		return err
	}
	if !isAdmin && (actor == "" || (actor != commentAuthorID && actor != item.AuthorID)) {
		return ErrForbidden
	}
	res, err := m.store.DB.Exec(`DELETE FROM share_comments WHERE id = ? AND share_id = ?`, cleanCommentID, item.ID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	m.publishCommentEvent(item, cleanCommentID, "delete")
	return nil
}

func (m *Manager) attachCommentCounts(items []ShareItem) {
	if len(items) == 0 {
		return
	}
	placeholders := make([]string, len(items))
	args := make([]any, len(items))
	for i := range items {
		placeholders[i] = "?"
		args[i] = items[i].ID
	}
	q := fmt.Sprintf(
		`SELECT share_id, COUNT(*) FROM share_comments WHERE share_id IN (%s) GROUP BY share_id`,
		strings.Join(placeholders, ","),
	)
	rows, err := m.store.DB.Query(q, args...)
	if err != nil {
		return
	}
	defer rows.Close()
	counts := make(map[string]int, len(items))
	for rows.Next() {
		var sid string
		var cnt int
		if err := rows.Scan(&sid, &cnt); err == nil {
			counts[sid] = cnt
		}
	}
	for i := range items {
		items[i].CommentCount = counts[items[i].ID]
	}
}

func (m *Manager) attachCommentCount(item *ShareItem) {
	if item == nil {
		return
	}
	var cnt int
	if err := m.store.DB.QueryRow(`SELECT COUNT(*) FROM share_comments WHERE share_id = ?`, item.ID).Scan(&cnt); err == nil {
		item.CommentCount = cnt
	}
}
