package main

import (
	"testing"
	"time"
)

func TestDaemonComputeNextRunAndSynthesis(t *testing.T) {
	base := time.Date(2026, 12, 20, 0, 15, 0, 0, time.UTC) // 08:15 Asia/Shanghai
	task := daemonTask{
		ID:           "t1",
		Title:        "Daily Check",
		Enabled:      true,
		TriggerType:  "time",
		ScheduleMode: "cron",
		CronExpr:     "30 8 * * *",
		Timezone:     "Asia/Shanghai",
	}
	nextStr := computeDaemonNextRun(task, base)
	want := time.Date(2026, 12, 20, 0, 30, 0, 0, time.UTC).Format(time.RFC3339)
	if nextStr != want {
		t.Fatalf("computeDaemonNextRun = %q want %q", nextStr, want)
	}
	wav := synthesizeWavBytes([]wavToneNote{{0, 0.05, 440, 440, 0.2, false}})
	if len(wav) <= 44 || string(wav[:4]) != "RIFF" {
		t.Fatalf("expected valid WAV header, got len=%d", len(wav))
	}
}
