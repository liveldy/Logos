package ops

import (
	"context"
	"testing"
	"time"
)

func TestMaintenanceAdmissionAndDrain(t *testing.T) {
	mc := NewMaintenanceController("1.5.0")
	if ok, _ := mc.AcceptsNewAI(); !ok {
		t.Fatalf("expected normal state to accept new AI requests")
	}

	activeAI := 1
	activeJobs := 0
	mc.SetCounters(func() int { return activeAI }, func() int { return activeJobs })

	st := mc.SetState(StateDraining, "即将更新升级", 20, "admin")
	if st.State != StateDraining || st.ActiveAIRuns != 1 {
		t.Fatalf("unexpected draining status: %+v", st)
	}
	if ok, rej := mc.AcceptsNewAI(); ok || rej.Message == "" {
		t.Fatalf("expected draining state to reject new AI with maintenance message")
	}

	// Simulate in-flight AI finishing after 150ms
	go func() {
		time.Sleep(150 * time.Millisecond)
		activeAI = 0
	}()

	remAI, remJobs := mc.WaitAndDrain(context.Background(), 2*time.Second)
	if remAI != 0 || remJobs != 0 {
		t.Fatalf("expected WaitAndDrain to drain cleanly, got ai=%d jobs=%d", remAI, remJobs)
	}

	panel := mc.BuildHolosPanel()
	if panel.ID != "server_ops" || len(panel.Actions) < 3 {
		t.Fatalf("unexpected server_ops Holos panel: %+v", panel)
	}
}
