package tools

import (
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

func TestManagedEnginesInitAndToggle(t *testing.T) {
	dir := t.TempDir()
	store, err := db.Open(dir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	reg := NewRegistry(store)
	if err := reg.InitManagedEngines(); err != nil {
		t.Fatalf("InitManagedEngines: %v", err)
	}
	list := reg.ListManagedEngines()
	if len(list) < 20 {
		t.Fatalf("expected at least 20 built-in engines, got %d", len(list))
	}
	if !reg.IsEngineEnabled("pymupdf4llm") || !reg.IsEngineEnabled("client_visual_editor") {
		t.Fatalf("expected default engines to be enabled")
	}

	falseVal := false
	upd, err := reg.ToggleManagedEngine("diagram_d2", &falseVal, "tester")
	if err != nil {
		t.Fatalf("ToggleManagedEngine: %v", err)
	}
	if upd.Enabled || reg.IsEngineEnabled("diagram_d2") {
		t.Fatalf("expected diagram_d2 to be disabled")
	}

	// Verify DiagramTool respects engine disablement
	diag := NewDiagramTool(&config.Config{}, nil)
	diag.SetRegistry(reg)
	if _, dErr := diag.Execute(t.Context(), "test", []byte(`{"engine":"d2","code":"a -> b"}`)); dErr == nil {
		t.Fatalf("expected disabled engine error when executing d2 diagram")
	}

	// Reset restores enabled=true and default config
	restored, err := reg.ResetManagedEngine("diagram_d2", "tester")
	if err != nil || !restored.Enabled || !reg.IsEngineEnabled("diagram_d2") {
		t.Fatalf("ResetManagedEngine failed: err=%v restored=%+v", err, restored)
	}
}
