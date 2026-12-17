package scheduler

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/robfig/cron/v3"

	"logos-server/internal/db"
	"logos-server/internal/tools"
)

var cronParser = cron.NewParser(cron.Minute | cron.Hour | cron.Dom | cron.Month | cron.Dow | cron.Descriptor)

type ActionConfig struct {
	SessionID      string `json:"session_id,omitempty"`
	SessionMode    string `json:"session_mode,omitempty"` // "new" | "existing"
	Prompt         string `json:"prompt,omitempty"`
	ModelProfileID string `json:"model_profile_id,omitempty"`
	DocTarget      string `json:"doc_target,omitempty"`
	DocOperation   string `json:"doc_operation,omitempty"` // "summarize" | "translate" | "polish" | "custom"
	SaveBack       bool   `json:"save_back,omitempty"`
}

type Task struct {
	ID               string       `json:"id"`
	OwnerID          string       `json:"owner_id"`
	Title            string       `json:"title"`
	Description      string       `json:"description"`
	Enabled          bool         `json:"enabled"`
	TriggerType      string       `json:"trigger_type"`   // "time" | "event"
	ScheduleMode     string       `json:"schedule_mode"`  // "once" | "daily" | "weekdays" | "weekly" | "monthly" | "interval" | "cron"
	CronExpr         string       `json:"cron_expr"`
	RunAt            string       `json:"run_at"`
	TimeOfDay        string       `json:"time_of_day"`
	Weekdays         []int        `json:"weekdays"`
	IntervalMinutes  int          `json:"interval_minutes"`
	Timezone         string       `json:"timezone"`
	EventType        string       `json:"event_type"`   // "assistant_done" | "doc_convert_done" | "diagram_render_done" | "planner_due"
	EventFilter      string       `json:"event_filter"`
	ActionType       string       `json:"action_type"`  // "notify_only" | "run_assistant" | "process_doc"
	ActionConfig     ActionConfig `json:"action_config"`
	NotifyEnabled    bool         `json:"notify_enabled"`
	NotifyTitle      string       `json:"notify_title"`
	NotifyBody       string       `json:"notify_body"`
	SoundEnabled     bool         `json:"sound_enabled"`
	Ringtone         string       `json:"ringtone"`     // "chime" | "bell" | "pulse" | "radar" | "silent"
	LinkedPlanDocID  string       `json:"linked_plan_doc_id,omitempty"`
	LinkedPlanItemID string       `json:"linked_plan_item_id,omitempty"`
	NextRunAt        string       `json:"next_run_at"`
	LastRunAt        string       `json:"last_run_at"`
	LastStatus       string       `json:"last_status"`
	RunCount         int          `json:"run_count"`
	CreatedAt        string       `json:"created_at"`
	UpdatedAt        string       `json:"updated_at"`
}

type LogEntry struct {
	ID            string `json:"id"`
	TaskID        string `json:"task_id"`
	OwnerID       string `json:"owner_id"`
	TaskTitle     string `json:"task_title"`
	TriggerSource string `json:"trigger_source"`
	OccurrenceKey string `json:"occurrence_key,omitempty"`
	Status        string `json:"status"`
	Summary       string `json:"summary"`
	OutputText    string `json:"output_text"`
	ErrorText     string `json:"error_text"`
	DurationMs    int64  `json:"duration_ms"`
	ExecutedBy    string `json:"executed_by"`
	TriggeredAt   string `json:"triggered_at"`
	FinishedAt    string `json:"finished_at"`
}

type ActionRunner interface {
	RunAssistant(ctx context.Context, ownerID string, cfg ActionConfig, taskTitle string) (summary, output string, err error)
	ProcessDoc(ctx context.Context, ownerID string, cfg ActionConfig, taskTitle string) (summary, output string, err error)
	EmitAlert(ownerID string, task Task, logEntry LogEntry)
}

type Service struct {
	store  *db.Store
	runner ActionRunner

	mu       sync.Mutex
	started  bool
	cancelFn context.CancelFunc
}

func NewService(store *db.Store) *Service {
	return &Service{store: store}
}

func (s *Service) SetRunner(r ActionRunner) {
	s.mu.Lock()
	s.runner = r
	s.mu.Unlock()
}

func (s *Service) getRunner() ActionRunner {
	s.mu.Lock()
	r := s.runner
	s.mu.Unlock()
	return r
}

func (s *Service) Start(ctx context.Context) {
	s.mu.Lock()
	if s.started {
		s.mu.Unlock()
		return
	}
	runCtx, cancel := context.WithCancel(ctx)
	s.cancelFn = cancel
	s.started = true
	s.mu.Unlock()

	go s.loop(runCtx)
}

func (s *Service) Stop() {
	s.mu.Lock()
	if s.cancelFn != nil {
		s.cancelFn()
		s.cancelFn = nil
	}
	s.started = false
	s.mu.Unlock()
}

func (s *Service) loop(ctx context.Context) {
	// Initial quick pass after startup settle
	timer := time.NewTimer(3 * time.Second)
	defer timer.Stop()
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
			s.tickDue(ctx)
		case <-ticker.C:
			s.tickDue(ctx)
		}
	}
}

func loadLocation(tz string) *time.Location {
	tz = strings.TrimSpace(tz)
	if tz == "" {
		tz = "Asia/Shanghai"
	}
	if loc, err := time.LoadLocation(tz); err == nil {
		return loc
	}
	if strings.EqualFold(tz, "Asia/Shanghai") || strings.EqualFold(tz, "PRC") || strings.Contains(strings.ToUpper(tz), "UTC+8") {
		return time.FixedZone("Asia/Shanghai", 8*3600)
	}
	return time.Local
}

func parseTimeOfDay(s string) (int, int) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 9, 0
	}
	parts := strings.Split(s, ":")
	if len(parts) < 2 {
		return 9, 0
	}
	h, err1 := strconv.Atoi(strings.TrimSpace(parts[0]))
	m, err2 := strconv.Atoi(strings.TrimSpace(parts[1]))
	if err1 != nil || err2 != nil || h < 0 || h > 23 || m < 0 || m > 59 {
		return 9, 0
	}
	return h, m
}

func parseFlexibleDateTime(raw string, loc *time.Location) (time.Time, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return time.Time{}, fmt.Errorf("empty datetime")
	}
	for _, layout := range []string{
		time.RFC3339,
		"2006-01-02T15:04:05",
		"2006-01-02T15:04",
		"2006-01-02 15:04:05",
		"2006-01-02 15:04",
		"2006/01/02 15:04",
	} {
		if layout == time.RFC3339 {
			if t, err := time.Parse(layout, raw); err == nil {
				return t.In(loc), nil
			}
		} else if t, err := time.ParseInLocation(layout, raw, loc); err == nil {
			return t, nil
		}
	}
	if _, err := time.Parse("15:04", raw); err == nil {
		h, m := parseTimeOfDay(raw)
		nowLoc := time.Now().In(loc)
		cand := time.Date(nowLoc.Year(), nowLoc.Month(), nowLoc.Day(), h, m, 0, 0, loc)
		if cand.Before(nowLoc) {
			cand = cand.AddDate(0, 0, 1)
		}
		return cand, nil
	}
	return time.Time{}, fmt.Errorf("invalid datetime: %s", raw)
}

func NormalizeAndValidateTask(t *Task) error {
	t.Title = strings.TrimSpace(t.Title)
	if t.Title == "" {
		return fmt.Errorf("任务标题不能为空")
	}
	t.TriggerType = strings.ToLower(strings.TrimSpace(t.TriggerType))
	if t.TriggerType != "event" {
		t.TriggerType = "time"
	}
	t.ScheduleMode = strings.ToLower(strings.TrimSpace(t.ScheduleMode))
	if t.ScheduleMode == "" {
		t.ScheduleMode = "daily"
	}
	t.Timezone = strings.TrimSpace(t.Timezone)
	if t.Timezone == "" {
		t.Timezone = "Asia/Shanghai"
	}
	if t.TimeOfDay == "" {
		t.TimeOfDay = "09:00"
	}
	if t.IntervalMinutes <= 0 {
		t.IntervalMinutes = 60
	}
	t.ActionType = strings.ToLower(strings.TrimSpace(t.ActionType))
	switch t.ActionType {
	case "run_assistant", "process_doc":
	default:
		t.ActionType = "notify_only"
	}
	t.Ringtone = strings.ToLower(strings.TrimSpace(t.Ringtone))
	switch t.Ringtone {
	case "chime", "bell", "pulse", "radar", "silent":
	default:
		t.Ringtone = "chime"
	}
	if !t.SoundEnabled {
		t.Ringtone = "silent"
	}

	if t.TriggerType == "event" {
		t.EventType = strings.ToLower(strings.TrimSpace(t.EventType))
		switch t.EventType {
		case "assistant_done", "doc_convert_done", "diagram_render_done", "planner_due":
		default:
			return fmt.Errorf("不支持的事件条件类型: %s", t.EventType)
		}
		t.NextRunAt = ""
		return nil
	}

	loc := loadLocation(t.Timezone)
	if t.ScheduleMode == "cron" {
		if strings.TrimSpace(t.CronExpr) == "" {
			return fmt.Errorf("Cron 表达式不能为空")
		}
		if _, err := cronParser.Parse(strings.TrimSpace(t.CronExpr)); err != nil {
			return fmt.Errorf("无效的 Cron 表达式: %w", err)
		}
	} else if t.ScheduleMode == "once" {
		if strings.TrimSpace(t.RunAt) == "" {
			// Fall back to today/tomorrow TimeOfDay
			h, m := parseTimeOfDay(t.TimeOfDay)
			nowLoc := time.Now().In(loc)
			cand := time.Date(nowLoc.Year(), nowLoc.Month(), nowLoc.Day(), h, m, 0, 0, loc)
			if !cand.After(nowLoc) {
				cand = cand.AddDate(0, 0, 1)
			}
			t.RunAt = cand.Format("2006-01-02 15:04")
		} else {
			parsed, err := parseFlexibleDateTime(t.RunAt, loc)
			if err != nil {
				return fmt.Errorf("无效的执行时间格式: %w", err)
			}
			t.RunAt = parsed.UTC().Format(time.RFC3339)
		}
	} else {
		// Derive canonical cron expression too so desktop/mobile displays & debuggers stay clear
		h, m := parseTimeOfDay(t.TimeOfDay)
		switch t.ScheduleMode {
		case "daily":
			t.CronExpr = fmt.Sprintf("%d %d * * *", m, h)
		case "weekdays":
			t.CronExpr = fmt.Sprintf("%d %d * * 1-5", m, h)
		case "weekly":
			if len(t.Weekdays) == 0 {
				t.Weekdays = []int{1}
			}
			parts := make([]string, 0, len(t.Weekdays))
			for _, w := range t.Weekdays {
				if w >= 0 && w <= 6 {
					parts = append(parts, strconv.Itoa(w))
				}
			}
			if len(parts) == 0 {
				parts = []string{"1"}
			}
			t.CronExpr = fmt.Sprintf("%d %d * * %s", m, h, strings.Join(parts, ","))
		case "monthly":
			dom := 1
			if len(t.Weekdays) > 0 && t.Weekdays[0] >= 1 && t.Weekdays[0] <= 31 {
				dom = t.Weekdays[0]
			}
			t.CronExpr = fmt.Sprintf("%d %d %d * *", m, h, dom)
		}
	}

	if t.Enabled {
		next, _ := ComputeNextRunAt(*t, time.Now().UTC().Add(-2*time.Second))
		if next.IsZero() {
			t.NextRunAt = ""
		} else {
			t.NextRunAt = next.UTC().Format(time.RFC3339)
		}
	} else {
		t.NextRunAt = ""
	}
	return nil
}

func ComputeNextRunAt(t Task, after time.Time) (time.Time, error) {
	if !t.Enabled || t.TriggerType != "time" {
		return time.Time{}, nil
	}
	loc := loadLocation(t.Timezone)
	base := after.In(loc)

	switch t.ScheduleMode {
	case "once":
		target, err := parseFlexibleDateTime(t.RunAt, loc)
		if err != nil {
			return time.Time{}, err
		}
		if target.Before(after.Add(-3 * time.Minute)) {
			return time.Time{}, nil
		}
		return target.UTC(), nil
	case "interval":
		iv := t.IntervalMinutes
		if iv < 1 {
			iv = 1
		}
		next := base.Truncate(time.Minute).Add(time.Duration(iv) * time.Minute)
		return next.UTC(), nil
	default:
		expr := strings.TrimSpace(t.CronExpr)
		if expr == "" {
			h, m := parseTimeOfDay(t.TimeOfDay)
			expr = fmt.Sprintf("%d %d * * *", m, h)
		}
		sched, err := cronParser.Parse(expr)
		if err != nil {
			return time.Time{}, err
		}
		// robfig/cron runs in the timezone of the passed `time.Time`!
		next := sched.Next(base)
		if next.IsZero() {
			return time.Time{}, nil
		}
		return next.UTC(), nil
	}
}

func (s *Service) ListTasks(ownerID string) ([]Task, error) {
	rows, err := s.store.DB.Query(`
		SELECT id, owner_id, title, description, enabled, trigger_type, schedule_mode,
			cron_expr, run_at, time_of_day, weekdays_json, interval_minutes, timezone,
			event_type, event_filter, action_type, action_config_json,
			notify_enabled, notify_title, notify_body, sound_enabled, ringtone,
			linked_plan_doc_id, linked_plan_item_id, next_run_at, last_run_at,
			last_status, run_count, created_at, updated_at
		FROM scheduler_tasks
		WHERE owner_id = ?
		ORDER BY enabled DESC, CASE WHEN next_run_at = '' THEN '9999' ELSE next_run_at END ASC, updated_at DESC
	`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Task{}
	for rows.Next() {
		t, err := scanTask(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *t)
	}
	return out, nil
}

func (s *Service) GetTask(ownerID, taskID string) (*Task, error) {
	row := s.store.DB.QueryRow(`
		SELECT id, owner_id, title, description, enabled, trigger_type, schedule_mode,
			cron_expr, run_at, time_of_day, weekdays_json, interval_minutes, timezone,
			event_type, event_filter, action_type, action_config_json,
			notify_enabled, notify_title, notify_body, sound_enabled, ringtone,
			linked_plan_doc_id, linked_plan_item_id, next_run_at, last_run_at,
			last_status, run_count, created_at, updated_at
		FROM scheduler_tasks
		WHERE owner_id = ? AND id = ?
	`, ownerID, taskID)
	t, err := scanTask(row)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("未找到定时任务")
	}
	return t, err
}

func (s *Service) SaveTask(ownerID string, in Task) (*Task, error) {
	in.OwnerID = ownerID
	isNew := strings.TrimSpace(in.ID) == ""
	if isNew {
		in.ID = "sch_" + uuid.NewString()[:12]
	} else {
		existing, err := s.GetTask(ownerID, in.ID)
		if err != nil {
			return nil, err
		}
		in.CreatedAt = existing.CreatedAt
		in.LastRunAt = existing.LastRunAt
		in.LastStatus = existing.LastStatus
		in.RunCount = existing.RunCount
		if in.LinkedPlanDocID == "" {
			in.LinkedPlanDocID = existing.LinkedPlanDocID
		}
		if in.LinkedPlanItemID == "" {
			in.LinkedPlanItemID = existing.LinkedPlanItemID
		}
	}
	if err := NormalizeAndValidateTask(&in); err != nil {
		return nil, err
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if in.CreatedAt == "" {
		in.CreatedAt = now
	}
	in.UpdatedAt = now
	wdRaw, _ := json.Marshal(in.Weekdays)
	cfgRaw, _ := json.Marshal(in.ActionConfig)
	en := 0
	if in.Enabled {
		en = 1
	}
	ne := 0
	if in.NotifyEnabled {
		ne = 1
	}
	se := 0
	if in.SoundEnabled {
		se = 1
	}

	if isNew {
		_, err := s.store.DB.Exec(`
			INSERT INTO scheduler_tasks (
				id, owner_id, title, description, enabled, trigger_type, schedule_mode,
				cron_expr, run_at, time_of_day, weekdays_json, interval_minutes, timezone,
				event_type, event_filter, action_type, action_config_json,
				notify_enabled, notify_title, notify_body, sound_enabled, ringtone,
				linked_plan_doc_id, linked_plan_item_id, next_run_at, last_run_at,
				last_status, run_count, created_at, updated_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, in.ID, ownerID, in.Title, in.Description, en, in.TriggerType, in.ScheduleMode,
			in.CronExpr, in.RunAt, in.TimeOfDay, string(wdRaw), in.IntervalMinutes, in.Timezone,
			in.EventType, in.EventFilter, in.ActionType, string(cfgRaw),
			ne, in.NotifyTitle, in.NotifyBody, se, in.Ringtone,
			in.LinkedPlanDocID, in.LinkedPlanItemID, in.NextRunAt, in.LastRunAt,
			in.LastStatus, in.RunCount, in.CreatedAt, in.UpdatedAt)
		if err != nil {
			return nil, err
		}
	} else {
		_, err := s.store.DB.Exec(`
			UPDATE scheduler_tasks SET
				title = ?, description = ?, enabled = ?, trigger_type = ?, schedule_mode = ?,
				cron_expr = ?, run_at = ?, time_of_day = ?, weekdays_json = ?, interval_minutes = ?, timezone = ?,
				event_type = ?, event_filter = ?, action_type = ?, action_config_json = ?,
				notify_enabled = ?, notify_title = ?, notify_body = ?, sound_enabled = ?, ringtone = ?,
				linked_plan_doc_id = ?, linked_plan_item_id = ?, next_run_at = ?, updated_at = ?
			WHERE owner_id = ? AND id = ?
		`, in.Title, in.Description, en, in.TriggerType, in.ScheduleMode,
			in.CronExpr, in.RunAt, in.TimeOfDay, string(wdRaw), in.IntervalMinutes, in.Timezone,
			in.EventType, in.EventFilter, in.ActionType, string(cfgRaw),
			ne, in.NotifyTitle, in.NotifyBody, se, in.Ringtone,
			in.LinkedPlanDocID, in.LinkedPlanItemID, in.NextRunAt, in.UpdatedAt, ownerID, in.ID)
		if err != nil {
			return nil, err
		}
	}
	return s.GetTask(ownerID, in.ID)
}

func (s *Service) ToggleTask(ownerID, taskID string, enabled bool) (*Task, error) {
	t, err := s.GetTask(ownerID, taskID)
	if err != nil {
		return nil, err
	}
	t.Enabled = enabled
	return s.SaveTask(ownerID, *t)
}

func (s *Service) DeleteTask(ownerID, taskID string) error {
	res, err := s.store.DB.Exec(`DELETE FROM scheduler_tasks WHERE owner_id = ? AND id = ?`, ownerID, taskID)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("未找到定时任务")
	}
	return nil
}

func (s *Service) ListLogs(ownerID, taskID string, limit int) ([]LogEntry, error) {
	if limit <= 0 || limit > 200 {
		limit = 60
	}
	var rows *sql.Rows
	var err error
	if strings.TrimSpace(taskID) != "" {
		rows, err = s.store.DB.Query(`
			SELECT id, task_id, owner_id, task_title, trigger_source, occurrence_key, status,
				summary, output_text, error_text, duration_ms, executed_by, triggered_at, finished_at
			FROM scheduler_logs
			WHERE owner_id = ? AND task_id = ?
			ORDER BY triggered_at DESC LIMIT ?
		`, ownerID, taskID, limit)
	} else {
		rows, err = s.store.DB.Query(`
			SELECT id, task_id, owner_id, task_title, trigger_source, occurrence_key, status,
				summary, output_text, error_text, duration_ms, executed_by, triggered_at, finished_at
			FROM scheduler_logs
			WHERE owner_id = ?
			ORDER BY triggered_at DESC LIMIT ?
		`, ownerID, limit)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []LogEntry{}
	for rows.Next() {
		var l LogEntry
		if err := rows.Scan(&l.ID, &l.TaskID, &l.OwnerID, &l.TaskTitle, &l.TriggerSource, &l.OccurrenceKey, &l.Status,
			&l.Summary, &l.OutputText, &l.ErrorText, &l.DurationMs, &l.ExecutedBy, &l.TriggeredAt, &l.FinishedAt); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, nil
}

func (s *Service) BindPlanItem(ownerID, docID string, item tools.PlanItem) (string, error) {
	mode := "once"
	switch strings.ToLower(strings.TrimSpace(item.Repeat)) {
	case "daily", "weekdays", "weekly", "monthly":
		mode = strings.ToLower(strings.TrimSpace(item.Repeat))
	case "hourly":
		mode = "interval"
	}
	timeOfDay := "09:00"
	runAt := strings.TrimSpace(item.Time)
	if len(runAt) >= 5 {
		if idx := strings.LastIndexAny(runAt, " T"); idx >= 0 && len(runAt[idx+1:]) >= 5 {
			timeOfDay = runAt[idx+1 : idx+6]
		} else if len(runAt) == 5 && strings.Contains(runAt, ":") {
			timeOfDay = runAt
		}
	}
	task := Task{
		ID:               strings.TrimSpace(item.SchedID),
		Title:            "计划提醒：" + strings.TrimSpace(item.Title),
		Description:      strings.TrimSpace(item.Note),
		Enabled:          item.Status != "done",
		TriggerType:      "time",
		ScheduleMode:     mode,
		RunAt:            runAt,
		TimeOfDay:        timeOfDay,
		IntervalMinutes:  60,
		Timezone:         "Asia/Shanghai",
		ActionType:       "notify_only",
		NotifyEnabled:    true,
		NotifyTitle:      "计划到期：" + strings.TrimSpace(item.Title),
		NotifyBody:       strings.TrimSpace(item.Note),
		SoundEnabled:     true,
		Ringtone:         "chime",
		LinkedPlanDocID:  docID,
		LinkedPlanItemID: item.ID,
	}
	if task.ID != "" {
		if existing, err := s.GetTask(ownerID, task.ID); err == nil {
			task.ActionType = existing.ActionType
			task.ActionConfig = existing.ActionConfig
			task.Ringtone = existing.Ringtone
			task.SoundEnabled = existing.SoundEnabled
			task.Timezone = existing.Timezone
		} else {
			task.ID = ""
		}
	}
	saved, err := s.SaveTask(ownerID, task)
	if err != nil {
		return "", err
	}
	return saved.ID, nil
}

func (s *Service) ClaimAndLog(ownerID, taskID, occurrenceKey, executedBy, summary, status string) (bool, *LogEntry, error) {
	t, err := s.GetTask(ownerID, taskID)
	if err != nil {
		return false, nil, err
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if status == "" {
		status = "success"
	}
	if summary == "" {
		summary = t.NotifyTitle
		if summary == "" {
			summary = t.Title
		}
	}
	logID := "slog_" + uuid.NewString()[:12]
	res, err := s.store.DB.Exec(`
		INSERT OR IGNORE INTO scheduler_logs (
			id, task_id, owner_id, task_title, trigger_source, occurrence_key, status,
			summary, output_text, error_text, duration_ms, executed_by, triggered_at, finished_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, ?, ?, ?)
	`, logID, t.ID, ownerID, t.Title, t.TriggerType, strings.TrimSpace(occurrenceKey), status, summary, t.NotifyBody, executedBy, now, now)
	if err != nil {
		return false, nil, err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return false, nil, nil
	}
	s.advanceTaskSchedule(ownerID, *t, time.Now().UTC(), status, now)
	return true, &LogEntry{
		ID:            logID,
		TaskID:        t.ID,
		OwnerID:       ownerID,
		TaskTitle:     t.Title,
		TriggerSource: t.TriggerType,
		OccurrenceKey: occurrenceKey,
		Status:        status,
		Summary:       summary,
		OutputText:    t.NotifyBody,
		ExecutedBy:    executedBy,
		TriggeredAt:   now,
		FinishedAt:    now,
	}, nil
}

func (s *Service) RunTaskNow(ctx context.Context, ownerID, taskID, executedBy string) (*LogEntry, error) {
	t, err := s.GetTask(ownerID, taskID)
	if err != nil {
		return nil, err
	}
	return s.executeTask(ctx, *t, "manual", "", executedBy), nil
}

func (s *Service) EmitEvent(ctx context.Context, ownerID, eventType, eventID, summary string, payload map[string]any) {
	if ownerID == "" || strings.HasPrefix(ownerID, "client_") {
		return
	}
	if payload != nil {
		if src, _ := payload["source"].(string); src == "scheduler" {
			return
		}
	}
	rows, err := s.store.DB.Query(`
		SELECT id, owner_id, title, description, enabled, trigger_type, schedule_mode,
			cron_expr, run_at, time_of_day, weekdays_json, interval_minutes, timezone,
			event_type, event_filter, action_type, action_config_json,
			notify_enabled, notify_title, notify_body, sound_enabled, ringtone,
			linked_plan_doc_id, linked_plan_item_id, next_run_at, last_run_at,
			last_status, run_count, created_at, updated_at
		FROM scheduler_tasks
		WHERE owner_id = ? AND enabled = 1 AND trigger_type = 'event' AND event_type = ?
	`, ownerID, strings.ToLower(strings.TrimSpace(eventType)))
	if err != nil {
		return
	}
	var matches []Task
	for rows.Next() {
		t, err := scanTask(rows)
		if err == nil {
			matches = append(matches, *t)
		}
	}
	rows.Close()
	if len(matches) == 0 {
		return
	}
	payloadRaw, _ := json.Marshal(payload)
	haystack := strings.ToLower(summary + " " + string(payloadRaw))
	for _, t := range matches {
		if flt := strings.ToLower(strings.TrimSpace(t.EventFilter)); flt != "" && !strings.Contains(haystack, flt) {
			continue
		}
		occ := ""
		if strings.TrimSpace(eventID) != "" {
			occ = t.ID + "@evt:" + eventType + ":" + eventID
		}
		taskCopy := t
		go s.executeTask(ctx, taskCopy, "event", occ, "server")
	}
}

func (s *Service) tickDue(ctx context.Context) {
	nowUTC := time.Now().UTC()
	nowStr := nowUTC.Format(time.RFC3339)
	rows, err := s.store.DB.Query(`
		SELECT id, owner_id, title, description, enabled, trigger_type, schedule_mode,
			cron_expr, run_at, time_of_day, weekdays_json, interval_minutes, timezone,
			event_type, event_filter, action_type, action_config_json,
			notify_enabled, notify_title, notify_body, sound_enabled, ringtone,
			linked_plan_doc_id, linked_plan_item_id, next_run_at, last_run_at,
			last_status, run_count, created_at, updated_at
		FROM scheduler_tasks
		WHERE enabled = 1 AND trigger_type = 'time' AND next_run_at <> '' AND next_run_at <= ?
	`, nowStr)
	if err != nil {
		return
	}
	var due []Task
	for rows.Next() {
		t, err := scanTask(rows)
		if err == nil {
			due = append(due, *t)
		}
	}
	rows.Close()

	for _, t := range due {
		occ := t.ID + "@" + t.NextRunAt
		// Compute next_run_at right away from scheduled instant so it can't double-enqueue next tick
		schedBase, err := time.Parse(time.RFC3339, t.NextRunAt)
		if err != nil {
			schedBase = nowUTC
		}
		s.advanceTaskSchedule(t.OwnerID, t, schedBase, "", "")
		taskCopy := t
		go s.executeTask(ctx, taskCopy, "time", occ, "server")
	}
}

func (s *Service) advanceTaskSchedule(ownerID string, t Task, schedBase time.Time, status, lastRunAt string) {
	nextEnabled := t.Enabled
	nextAt := ""
	if t.TriggerType == "time" {
		if t.ScheduleMode == "once" {
			nextEnabled = false
		} else if t.Enabled {
			base := schedBase
			if time.Now().UTC().After(base) {
				base = time.Now().UTC()
			}
			n, err := ComputeNextRunAt(t, base)
			if err == nil && !n.IsZero() {
				nextAt = n.UTC().Format(time.RFC3339)
			}
		}
	}
	enInt := 0
	if nextEnabled {
		enInt = 1
	}
	if lastRunAt != "" {
		_, _ = s.store.DB.Exec(`
			UPDATE scheduler_tasks SET enabled = ?, next_run_at = ?, last_run_at = ?, last_status = ?, run_count = run_count + 1, updated_at = ?
			WHERE owner_id = ? AND id = ?
		`, enInt, nextAt, lastRunAt, status, lastRunAt, ownerID, t.ID)
	} else {
		_, _ = s.store.DB.Exec(`
			UPDATE scheduler_tasks SET enabled = ?, next_run_at = ?, updated_at = ?
			WHERE owner_id = ? AND id = ?
		`, enInt, nextAt, time.Now().UTC().Format(time.RFC3339), ownerID, t.ID)
	}
}

func (s *Service) executeTask(ctx context.Context, t Task, triggerSource, occurrenceKey, executedBy string) *LogEntry {
	start := time.Now()
	now := start.UTC().Format(time.RFC3339)
	logID := "slog_" + uuid.NewString()[:12]

	if strings.TrimSpace(occurrenceKey) != "" {
		res, err := s.store.DB.Exec(`
			INSERT OR IGNORE INTO scheduler_logs (
				id, task_id, owner_id, task_title, trigger_source, occurrence_key, status,
				summary, output_text, error_text, duration_ms, executed_by, triggered_at, finished_at
			) VALUES (?, ?, ?, ?, ?, ?, 'running', '正在执行…', '', '', 0, ?, ?, '')
		`, logID, t.ID, t.OwnerID, t.Title, triggerSource, occurrenceKey, executedBy, now)
		if err != nil {
			log.Printf("scheduler: log claim err task=%s: %v", t.ID, err)
			return nil
		}
		n, _ := res.RowsAffected()
		if n == 0 {
			// Already claimed by another trigger/device
			return nil
		}
	} else {
		_, _ = s.store.DB.Exec(`
			INSERT INTO scheduler_logs (
				id, task_id, owner_id, task_title, trigger_source, occurrence_key, status,
				summary, output_text, error_text, duration_ms, executed_by, triggered_at, finished_at
			) VALUES (?, ?, ?, ?, ?, '', 'running', '正在执行…', '', '', 0, ?, ?, '')
		`, logID, t.ID, t.OwnerID, t.Title, triggerSource, executedBy, now)
	}

	runner := s.getRunner()
	status := "success"
	summary := t.NotifyTitle
	if summary == "" {
		summary = t.Title
	}
	output := t.NotifyBody
	errText := ""

	runCtx, cancel := context.WithTimeout(ctx, 10*time.Minute)
	defer cancel()

	switch t.ActionType {
	case "run_assistant":
		if runner == nil {
			status = "failed"
			errText = "助手执行器尚未就绪"
			summary = "执行失败：" + t.Title
		} else {
			sum, out, err := runner.RunAssistant(runCtx, t.OwnerID, t.ActionConfig, t.Title)
			if err != nil {
				status = "failed"
				errText = err.Error()
				summary = "助手执行失败：" + t.Title
			} else {
				summary = sum
				output = out
			}
		}
	case "process_doc":
		if runner == nil {
			status = "failed"
			errText = "文档处理执行器尚未就绪"
			summary = "执行失败：" + t.Title
		} else {
			sum, out, err := runner.ProcessDoc(runCtx, t.OwnerID, t.ActionConfig, t.Title)
			if err != nil {
				status = "failed"
				errText = err.Error()
				summary = "文档处理失败：" + t.Title
			} else {
				summary = sum
				output = out
			}
		}
	default:
		if output == "" && t.Description != "" {
			output = t.Description
		}
	}

	dur := time.Since(start).Milliseconds()
	fin := time.Now().UTC().Format(time.RFC3339)

	_, _ = s.store.DB.Exec(`
		UPDATE scheduler_logs SET status = ?, summary = ?, output_text = ?, error_text = ?, duration_ms = ?, finished_at = ?
		WHERE id = ?
	`, status, summary, output, errText, dur, fin, logID)

	_, _ = s.store.DB.Exec(`
		UPDATE scheduler_tasks SET last_run_at = ?, last_status = ?, run_count = run_count + 1, updated_at = ?
		WHERE owner_id = ? AND id = ?
	`, fin, status, fin, t.OwnerID, t.ID)

	entry := LogEntry{
		ID:            logID,
		TaskID:        t.ID,
		OwnerID:       t.OwnerID,
		TaskTitle:     t.Title,
		TriggerSource: triggerSource,
		OccurrenceKey: occurrenceKey,
		Status:        status,
		Summary:       summary,
		OutputText:    output,
		ErrorText:     errText,
		DurationMs:    dur,
		ExecutedBy:    executedBy,
		TriggeredAt:   now,
		FinishedAt:    fin,
	}

	if runner != nil && t.NotifyEnabled {
		runner.EmitAlert(t.OwnerID, t, entry)
	}
	return &entry
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanTask(r rowScanner) (*Task, error) {
	var t Task
	var enInt, neInt, seInt int
	var wdJSON, cfgJSON string
	if err := r.Scan(
		&t.ID, &t.OwnerID, &t.Title, &t.Description, &enInt, &t.TriggerType, &t.ScheduleMode,
		&t.CronExpr, &t.RunAt, &t.TimeOfDay, &wdJSON, &t.IntervalMinutes, &t.Timezone,
		&t.EventType, &t.EventFilter, &t.ActionType, &cfgJSON,
		&neInt, &t.NotifyTitle, &t.NotifyBody, &seInt, &t.Ringtone,
		&t.LinkedPlanDocID, &t.LinkedPlanItemID, &t.NextRunAt, &t.LastRunAt,
		&t.LastStatus, &t.RunCount, &t.CreatedAt, &t.UpdatedAt,
	); err != nil {
		return nil, err
	}
	t.Enabled = enInt != 0
	t.NotifyEnabled = neInt != 0
	t.SoundEnabled = seInt != 0
	_ = json.Unmarshal([]byte(wdJSON), &t.Weekdays)
	_ = json.Unmarshal([]byte(cfgJSON), &t.ActionConfig)
	return &t, nil
}
