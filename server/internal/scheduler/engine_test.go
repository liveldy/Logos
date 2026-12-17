package scheduler

import (
	"testing"
	"time"

	"logos-server/internal/db"
	"logos-server/internal/tools"
)

func newTestStore(t *testing.T) *db.Store {
	t.Helper()
	s, err := db.Open(t.TempDir())
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	t.Cleanup(func() { _ = s.Close() })
	return s
}

func TestNormalizeAndCronNextRun(t *testing.T) {
	task := Task{
		Title:           "每日晨间总结",
		TriggerType:     "time",
		ScheduleMode:    "cron",
		CronExpr:        "30 8 * * *",
		Timezone:        "Asia/Shanghai",
		ActionType:      "notify_only",
		Enabled:         true,
		NotifyEnabled:   true,
		SoundEnabled:    true,
		Ringtone:        "bell",
	}
	if err := NormalizeAndValidateTask(&task); err != nil {
		t.Fatalf("NormalizeAndValidateTask cron: %v", err)
	}
	if task.NextRunAt == "" {
		t.Fatalf("expected non-empty next_run_at")
	}
	base := time.Date(2026, 12, 20, 0, 15, 0, 0, time.UTC) // 08:15 Asia/Shanghai
	next, err := ComputeNextRunAt(task, base)
	if err != nil {
		t.Fatalf("ComputeNextRunAt: %v", err)
	}
	if want := time.Date(2026, 12, 20, 0, 30, 0, 0, time.UTC); !next.Equal(want) {
		t.Fatalf("got next=%v want=%v", next, want)
	}
}

func TestServiceSaveClaimDedupAndPlanBind(t *testing.T) {
	store := newTestStore(t)
	svc := NewService(store)

	saved, err := svc.SaveTask("u1", Task{
		Title:         "论文润色检查",
		TriggerType:   "time",
		ScheduleMode:  "daily",
		TimeOfDay:     "10:00",
		Timezone:      "Asia/Shanghai",
		ActionType:    "notify_only",
		Enabled:       true,
		NotifyEnabled: true,
		SoundEnabled:  true,
		Ringtone:      "chime",
	})
	if err != nil {
		t.Fatalf("SaveTask: %v", err)
	}
	occ := saved.ID + "@2026-12-20T02:00:00Z"
	claimed1, log1, err := svc.ClaimAndLog("u1", saved.ID, occ, "desktop_daemon", "提醒已弹出", "success")
	if err != nil || !claimed1 || log1 == nil {
		t.Fatalf("first claim failed: claimed=%v err=%v", claimed1, err)
	}
	claimed2, _, err := svc.ClaimAndLog("u1", saved.ID, occ, "server", "duplicate", "success")
	if err != nil || claimed2 {
		t.Fatalf("second claim should dedup cleanly: claimed=%v err=%v", claimed2, err)
	}

	schID, err := svc.BindPlanItem("u1", "doc_plan_1", tools.PlanItem{
		ID:     "pi_1",
		Title:  "复习高数第三章",
		Time:   "2026-12-21 19:30",
		Repeat: "weekdays",
		Note:   "重点做定积分证明题",
	})
	if err != nil || schID == "" {
		t.Fatalf("BindPlanItem failed: id=%s err=%v", schID, err)
	}
	bound, err := svc.GetTask("u1", schID)
	if err != nil || bound.ScheduleMode != "weekdays" || bound.LinkedPlanDocID != "doc_plan_1" {
		t.Fatalf("unexpected bound task: %+v err=%v", bound, err)
	}
}
