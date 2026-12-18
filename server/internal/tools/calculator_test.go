package tools

import (
	"encoding/json"
	"testing"
)

func TestCalculatorPayloadJSONRoundTrip(t *testing.T) {
	in := CalculatorPayload{
		Op:         "eval",
		Expr:       "m_e * c^2",
		AngleUnit:  "deg",
		TargetUnit: "MeV",
		UnitMode:   "common",
		ShowSteps:  true,
		Precision:  24,
	}
	raw, err := json.Marshal(in)
	if err != nil {
		t.Fatalf("marshal failed: %v", err)
	}
	var out CalculatorPayload
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatalf("unmarshal failed: %v", err)
	}
	if out.AngleUnit != "deg" || out.TargetUnit != "MeV" || out.UnitMode != "common" || !out.ShowSteps {
		t.Fatalf("unexpected round-trip payload: %+v", out)
	}
}
