package audit

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"logos-server/internal/db"
)

const (
	LevelInfo  = "info"
	LevelWarn  = "warn"
	LevelError = "error"
)

type Entry struct {
	ID         int64  `json:"id"`
	CreatedAt  string `json:"created_at"`
	Level      string `json:"level"`
	Category   string `json:"category"`
	UserID     string `json:"user_id"`
	UserLabel  string `json:"user_label"`
	ClientType string `json:"client_type"`
	Action     string `json:"action"`
	Summary    string `json:"summary"`
	Detail     string `json:"detail,omitempty"`
	RemoteIP   string `json:"remote_ip,omitempty"`
}

type Filter struct {
	UserID   string
	Level    string
	Category string
	Query    string
	Limit    int
	Offset   int
}

type UserSummary struct {
	UserID     string `json:"user_id"`
	UserLabel  string `json:"user_label"`
	TotalCount int    `json:"total_count"`
	ErrorCount int    `json:"error_count"`
	LastAt     string `json:"last_at"`
}

// Logger writes unified server-side user and system operational logs to SQLite.
// Access to query or export these logs is strictly limited to Holos admin callbacks.
type Logger struct {
	store     *db.Store
	mu        sync.RWMutex
	userCache map[string]string
	writeSeq  int64
}

func NewLogger(store *db.Store) *Logger {
	return &Logger{
		store:     store,
		userCache: make(map[string]string),
	}
}

// Log records an audit/activity event synchronously (safe under single-writer SQLite WAL).
func (l *Logger) Log(e Entry) {
	if l == nil || l.store == nil || l.store.DB == nil {
		return
	}
	if e.CreatedAt == "" {
		e.CreatedAt = time.Now().UTC().Format(time.RFC3339Nano)
	}
	lvl := strings.ToLower(strings.TrimSpace(e.Level))
	if lvl != LevelWarn && lvl != LevelError {
		lvl = LevelInfo
	}
	e.Level = lvl
	e.Category = defaultStr(strings.ToLower(strings.TrimSpace(e.Category)), "system")
	e.Action = defaultStr(strings.TrimSpace(e.Action), "event")
	e.UserID = strings.TrimSpace(e.UserID)
	e.UserLabel = strings.TrimSpace(e.UserLabel)
	if e.UserLabel == "" {
		e.UserLabel = l.resolveUserLabel(e.UserID)
	}
	e.ClientType = strings.TrimSpace(e.ClientType)
	e.Summary = truncateRunes(strings.TrimSpace(e.Summary), 360)
	e.Detail = redactSecrets(truncateRunes(strings.TrimSpace(e.Detail), 2000))
	e.RemoteIP = truncateRunes(strings.TrimSpace(e.RemoteIP), 64)

	_, err := l.store.DB.Exec(`
		INSERT INTO cloud_logs (created_at, level, category, user_id, user_label, client_type, action, summary, detail, remote_ip)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, e.CreatedAt, e.Level, e.Category, e.UserID, e.UserLabel, e.ClientType, e.Action, e.Summary, e.Detail, e.RemoteIP)
	if err == nil {
		l.mu.Lock()
		l.writeSeq++
		shouldPrune := l.writeSeq%500 == 0
		l.mu.Unlock()
		if shouldPrune {
			go l.Prune(50000, 90)
		}
	}
}

// Prune bounds log storage to the newest maxRows entries and maxAgeDays retention window.
func (l *Logger) Prune(maxRows, maxAgeDays int) {
	if l == nil || l.store == nil || l.store.DB == nil {
		return
	}
	if maxAgeDays > 0 {
		cutoff := time.Now().UTC().AddDate(0, 0, -maxAgeDays).Format(time.RFC3339)
		_, _ = l.store.DB.Exec(`DELETE FROM cloud_logs WHERE created_at < ?`, cutoff)
	}
	if maxRows > 0 {
		_, _ = l.store.DB.Exec(`
			DELETE FROM cloud_logs
			WHERE id NOT IN (SELECT id FROM cloud_logs ORDER BY id DESC LIMIT ?)
		`, maxRows)
	}
}

func (l *Logger) resolveUserLabel(uid string) string {
	if uid == "" {
		return "游客 / 系统"
	}
	if strings.HasPrefix(uid, "client_") {
		return "访客终端 (" + strings.TrimPrefix(uid, "client_") + ")"
	}
	l.mu.RLock()
	cached, ok := l.userCache[uid]
	l.mu.RUnlock()
	if ok && cached != "" {
		return cached
	}
	var disp, uname, email string
	err := l.store.DB.QueryRow(`
		SELECT COALESCE(display_name,''), COALESCE(username,''), COALESCE(email,'')
		FROM users WHERE id = ? OR holos_sub = ? LIMIT 1
	`, uid, uid).Scan(&disp, &uname, &email)
	if err == nil {
		label := defaultStr(strings.TrimSpace(disp), strings.TrimSpace(uname))
		if email != "" && label != "" && !strings.EqualFold(label, email) {
			label = fmt.Sprintf("%s (%s)", label, email)
		} else if label == "" {
			label = email
		}
		if label != "" {
			l.mu.Lock()
			l.userCache[uid] = label
			l.mu.Unlock()
			return label
		}
	}
	return uid
}

// ParseFilterExpression turns an admin search prompt such as
// "user=alice level=error category=chat 超时" into a structured Filter.
func ParseFilterExpression(raw string, baseUserID string) Filter {
	f := Filter{UserID: strings.TrimSpace(baseUserID)}
	tokens := strings.Fields(strings.TrimSpace(raw))
	var free []string
	for _, tok := range tokens {
		low := strings.ToLower(tok)
		sep := "="
		if !strings.Contains(low, "=") && strings.Contains(low, ":") {
			sep = ":"
		}
		switch {
		case strings.HasPrefix(low, "user"+sep) || strings.HasPrefix(low, "uid"+sep):
			val := strings.TrimSpace(tok[strings.Index(tok, sep)+1:])
			if val != "" {
				f.UserID = val
			}
		case strings.HasPrefix(low, "level"+sep):
			f.Level = strings.ToLower(strings.TrimSpace(tok[len("level"+sep):]))
		case strings.HasPrefix(low, "category"+sep) || strings.HasPrefix(low, "cat"+sep):
			f.Category = strings.ToLower(strings.TrimSpace(tok[strings.Index(tok, sep)+1:]))
		case strings.HasPrefix(low, "q"+sep):
			val := strings.TrimSpace(tok[len("q"+sep):])
			if val != "" {
				free = append(free, val)
			}
		default:
			free = append(free, tok)
		}
	}
	f.Query = strings.Join(free, " ")
	return f
}

func (l *Logger) Query(f Filter) ([]Entry, int, error) {
	if l == nil || l.store == nil || l.store.DB == nil {
		return []Entry{}, 0, nil
	}
	limit := f.Limit
	if limit <= 0 {
		limit = 200
	}
	if limit > 5000 {
		limit = 5000
	}
	offset := f.Offset
	if offset < 0 {
		offset = 0
	}

	where, args := buildWhereClause(f)
	var total int
	if err := l.store.DB.QueryRow(`SELECT COUNT(*) FROM cloud_logs`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	qArgs := append(append([]any{}, args...), limit, offset)
	rows, err := l.store.DB.Query(`
		SELECT id, created_at, level, category, user_id, user_label, client_type, action, summary, detail, remote_ip
		FROM cloud_logs`+where+`
		ORDER BY id DESC
		LIMIT ? OFFSET ?
	`, qArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]Entry, 0, min(limit, 200))
	for rows.Next() {
		var it Entry
		if err := rows.Scan(
			&it.ID, &it.CreatedAt, &it.Level, &it.Category, &it.UserID, &it.UserLabel,
			&it.ClientType, &it.Action, &it.Summary, &it.Detail, &it.RemoteIP,
		); err != nil {
			continue
		}
		out = append(out, it)
	}
	return out, total, nil
}

// SummarizeByUser returns log counts grouped by user for the Holos admin overview panel.
func (l *Logger) SummarizeByUser(limit int) ([]UserSummary, int, int, error) {
	if l == nil || l.store == nil || l.store.DB == nil {
		return []UserSummary{}, 0, 0, nil
	}
	if limit <= 0 {
		limit = 25
	}
	var totalLogs, totalErrors int
	_ = l.store.DB.QueryRow(`SELECT COUNT(*), COALESCE(SUM(CASE WHEN level = 'error' THEN 1 ELSE 0 END), 0) FROM cloud_logs`).Scan(&totalLogs, &totalErrors)

	rows, err := l.store.DB.Query(`
		SELECT user_id,
		       MAX(user_label) AS ul,
		       COUNT(*) AS cnt,
		       COALESCE(SUM(CASE WHEN level = 'error' THEN 1 ELSE 0 END), 0) AS errs,
		       MAX(created_at) AS last_at
		FROM cloud_logs
		GROUP BY user_id
		ORDER BY last_at DESC
		LIMIT ?
	`, limit)
	if err != nil {
		return nil, totalLogs, totalErrors, err
	}
	defer rows.Close()

	var out []UserSummary
	for rows.Next() {
		var u UserSummary
		if err := rows.Scan(&u.UserID, &u.UserLabel, &u.TotalCount, &u.ErrorCount, &u.LastAt); err == nil {
			if u.UserLabel == "" {
				u.UserLabel = defaultStr(u.UserID, "游客 / 系统")
			}
			out = append(out, u)
		}
	}
	if out == nil {
		out = []UserSummary{}
	}
	return out, totalLogs, totalErrors, nil
}

func (l *Logger) ExportCSV(f Filter) ([]byte, int, error) {
	if f.Limit <= 0 {
		f.Limit = 5000
	}
	entries, _, err := l.Query(f)
	if err != nil {
		return nil, 0, err
	}
	var buf bytes.Buffer
	// Write UTF-8 BOM for direct Excel compatibility
	buf.Write([]byte{0xEF, 0xBB, 0xBF})
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{"ID", "时间(UTC)", "级别", "分类", "用户ID", "用户标识", "客户端", "动作", "摘要", "详情", "来源IP"})
	for _, it := range entries {
		_ = w.Write([]string{
			fmt.Sprintf("%d", it.ID),
			it.CreatedAt,
			it.Level,
			it.Category,
			it.UserID,
			it.UserLabel,
			it.ClientType,
			it.Action,
			it.Summary,
			it.Detail,
			it.RemoteIP,
		})
	}
	w.Flush()
	return buf.Bytes(), len(entries), w.Error()
}

func (l *Logger) ExportJSON(f Filter) ([]byte, int, error) {
	if f.Limit <= 0 {
		f.Limit = 5000
	}
	entries, total, err := l.Query(f)
	if err != nil {
		return nil, 0, err
	}
	payload := map[string]any{
		"exported_at": time.Now().UTC().Format(time.RFC3339),
		"total":       total,
		"count":       len(entries),
		"logs":        entries,
	}
	raw, err := json.MarshalIndent(payload, "", "  ")
	return raw, len(entries), err
}

func buildWhereClause(f Filter) (string, []any) {
	var conds []string
	var args []any
	if uid := strings.TrimSpace(f.UserID); uid != "" && uid != "all" {
		like := "%" + uid + "%"
		conds = append(conds, `(user_id = ? OR LOWER(user_label) LIKE LOWER(?))`)
		args = append(args, uid, like)
	}
	if lvl := strings.TrimSpace(f.Level); lvl != "" && lvl != "all" {
		conds = append(conds, `LOWER(level) = LOWER(?)`)
		args = append(args, lvl)
	}
	if cat := strings.TrimSpace(f.Category); cat != "" && cat != "all" {
		conds = append(conds, `LOWER(category) = LOWER(?)`)
		args = append(args, cat)
	}
	if q := strings.TrimSpace(f.Query); q != "" {
		like := "%" + q + "%"
		conds = append(conds, `(LOWER(user_id) LIKE LOWER(?) OR LOWER(user_label) LIKE LOWER(?) OR LOWER(action) LIKE LOWER(?) OR LOWER(summary) LIKE LOWER(?) OR LOWER(detail) LIKE LOWER(?) OR LOWER(remote_ip) LIKE LOWER(?))`)
		args = append(args, like, like, like, like, like, like)
	}
	if len(conds) == 0 {
		return "", nil
	}
	return " WHERE " + strings.Join(conds, " AND "), args
}

func truncateRunes(s string, maxLen int) string {
	if maxLen <= 0 || len(s) <= maxLen {
		return s
	}
	r := []rune(s)
	if len(r) <= maxLen {
		return s
	}
	return string(r[:maxLen]) + "..."
}

func redactSecrets(s string) string {
	if s == "" {
		return s
	}
	for _, prefix := range []string{"sk-", "ghp_", "hls_cb_", "hls_at_", "hls_rt_"} {
		idx := 0
		for {
			pos := strings.Index(s[idx:], prefix)
			if pos < 0 {
				break
			}
			start := idx + pos
			end := start + len(prefix)
			for end < len(s) && ((s[end] >= 'a' && s[end] <= 'z') || (s[end] >= 'A' && s[end] <= 'Z') || (s[end] >= '0' && s[end] <= '9') || s[end] == '_' || s[end] == '-') {
				end++
			}
			s = s[:start] + prefix + "***" + s[end:]
			idx = start + len(prefix) + 3
		}
	}
	return s
}

func defaultStr(v, fb string) string {
	if v == "" {
		return fb
	}
	return v
}
