package tz

import (
	"testing"
	"time"
)

func TestChinaTimezoneOffset(t *testing.T) {
	_, offset := Now().Zone()
	if offset != 8*3600 {
		t.Fatalf("expected UTC+8 (28800s), got %d", offset)
	}
	sample := time.Date(2027, 1, 1, 6, 30, 0, 0, time.UTC).In(China)
	if got := sample.Format("2006-01-02 15:04"); got != "2027-01-01 14:30" {
		t.Fatalf("expected 2027-01-01 14:30, got %s", got)
	}
	InitGlobal()
	if _, localOff := time.Now().Zone(); localOff != 8*3600 {
		t.Fatalf("expected time.Local offset 28800s after InitGlobal, got %d", localOff)
	}
}
