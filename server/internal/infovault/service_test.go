package infovault

import (
	"testing"

	"logos-server/internal/db"
)

func TestMultiValueFieldPersistenceAndNormalization(t *testing.T) {
	tmp := t.TempDir()
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })
	svc := NewService(store)

	// 1. Legacy single-value field upgrades transparently to Values[0]
	fLegacy := Field{ID: "f1", Label: "手机号", Value: "13800138000"}
	NormalizeFieldValues(&fLegacy)
	if len(fLegacy.Values) != 1 || fLegacy.Values[0] != "13800138000" || fLegacy.Value != "13800138000" {
		t.Fatalf("unexpected legacy normalization: %+v", fLegacy)
	}

	// 2. Multi-value field syncs primary Value to first non-empty entry and persists round-trip
	d := DefaultData()
	d.Sections[0].Items[0].Fields = []Field{
		{ID: "f_phone", Label: "手机号", FieldType: "phone", Values: []string{"", "13900001111", "18600002222"}},
		{ID: "f_email", Label: "电子邮箱", FieldType: "email", Value: "a@example.com"},
	}
	if _, err := svc.Save("u_mv_test", d); err != nil {
		t.Fatalf("Save: %v", err)
	}
	got, err := svc.Get("u_mv_test")
	if err != nil || got.Data == nil {
		t.Fatalf("Get: %v", err)
	}
	fields := got.Data.Sections[0].Items[0].Fields
	if len(fields) != 2 {
		t.Fatalf("expected 2 fields, got %d", len(fields))
	}
	if fields[0].Value != "13900001111" || len(fields[0].Values) != 3 || fields[0].Values[2] != "18600002222" {
		t.Fatalf("unexpected multi-value phone round-trip: %+v", fields[0])
	}
	if fields[1].Value != "a@example.com" || len(fields[1].Values) != 1 || fields[1].Values[0] != "a@example.com" {
		t.Fatalf("unexpected single-value email round-trip: %+v", fields[1])
	}
}
