package auth

import (
	"errors"
	"testing"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

func setupMembershipTestSvc(t *testing.T) *Service {
	t.Helper()
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })
	svc, err := NewService(cfg, store)
	if err != nil {
		t.Fatalf("NewService: %v", err)
	}
	return svc
}

func TestMembershipTierProgressionAndLimits(t *testing.T) {
	svc := setupMembershipTestSvc(t)

	// 1. Default Arche: 64MB, 500 tool calls/day
	u, _, err := svc.UpsertHolosUser(HolosUserProfile{Sub: "mem-u1", Username: "mem_user", Email: "mem1@example.com"}, "", "", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser: %v", err)
	}
	if u.QuotaBytes != 64*1024*1024 || u.Membership == nil || u.Membership.CurrentTier.ID != TierArche || u.Membership.CurrentTier.DailyToolLimit != 500 {
		t.Fatalf("expected default Arche 64MB/500, got quota=%d mem=%+v", u.QuotaBytes, u.Membership)
	}

	// Verify Arche daily tool limit 500 enforces at 501st call on same day
	for i := 0; i < 500; i++ {
		if err := svc.CheckAndConsumeToolCallOnDay(u.ID, "web_search", "2026-12-01"); err != nil {
			t.Fatalf("call #%d unexpectedly failed: %v", i+1, err)
		}
	}
	if err := svc.CheckAndConsumeToolCallOnDay(u.ID, "web_search", "2026-12-01"); !errors.Is(err, ErrDailyToolLimit) {
		t.Fatalf("expected ErrDailyToolLimit on 501st Arche call, got %v", err)
	}

	// 2. Unlock Paideia (128MB, 1000/day) by cumulative 3 login days
	_ = svc.RecordLoginDayAt(u.ID, "2026-11-29")
	_ = svc.RecordLoginDayAt(u.ID, "2026-11-30")
	_ = svc.RecordLoginDayAt(u.ID, "2026-11-30") // duplicate day does not double-count
	_ = svc.RecordLoginDayAt(u.ID, "2026-12-01")
	u2, err := svc.GetUser(u.ID)
	if err != nil || u2.QuotaBytes != 128*1024*1024 || u2.Membership.CurrentTier.ID != TierPaideia || u2.Membership.CurrentTier.DailyToolLimit != 1000 {
		t.Fatalf("expected Paideia 128MB/1000 via 3 login days, got quota=%d mem=%+v", u2.QuotaBytes, u2.Membership)
	}
	if u2.Membership.Stats.LoginDays != 3 {
		t.Fatalf("expected 3 unique login days, got %d", u2.Membership.Stats.LoginDays)
	}
	// Newly unlocked Paideia now allows call 501+ on 2026-12-01 up to 1000
	if err := svc.CheckAndConsumeToolCallOnDay(u.ID, "web_search", "2026-12-01"); err != nil {
		t.Fatalf("expected Paideia upgrade to raise limit above 500, got %v", err)
	}

	// 3. Char counts alone must NOT unlock Paideia / Dianoia anymore; 7 cumulative login days unlocks Dianoia (256MB, 2000/day)
	if err := svc.RecordEditedChars(u.ID, 1_000_000); err != nil {
		t.Fatalf("RecordEditedChars: %v", err)
	}
	uAfterChars, err := svc.GetUser(u.ID)
	if err != nil || uAfterChars.Membership.CurrentTier.ID != TierPaideia {
		t.Fatalf("expected 1M edited chars NOT to bypass login day rule, got tier=%+v", uAfterChars.Membership.CurrentTier)
	}
	for _, day := range []string{"2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"} {
		_ = svc.RecordLoginDayAt(u.ID, day)
	}
	u3, err := svc.GetUser(u.ID)
	if err != nil || u3.QuotaBytes != 256*1024*1024 || u3.Membership.CurrentTier.ID != TierDianoia || u3.Membership.CurrentTier.DailyToolLimit != 2000 {
		t.Fatalf("expected Dianoia 256MB/2000 via 7 login days, got quota=%d mem=%+v", u3.QuotaBytes, u3.Membership)
	}

	// 4. Unlock Noesis (512MB, 5000/day) via 3 shared books
	for _, sid := range []string{"shr_b1", "shr_b2", "shr_b3"} {
		_ = svc.RecordApprovedShare(u.ID, sid, "book", 2000)
	}
	u4, err := svc.GetUser(u.ID)
	if err != nil || u4.QuotaBytes != 512*1024*1024 || u4.Membership.CurrentTier.ID != TierNoesis || u4.Membership.CurrentTier.DailyToolLimit != 5000 {
		t.Fatalf("expected Noesis 512MB/5000 via 3 shared books, got quota=%d mem=%+v", u4.QuotaBytes, u4.Membership)
	}

	// 5. Large shared char count in fewer docs must NOT unlock Ergon; 5 shared books unlocks Ergon (1GB, unlimited=-1)
	_ = svc.RecordApprovedShare(u.ID, "shr_b4", "book", 1_000_000)
	u4b, _ := svc.GetUser(u.ID)
	if u4b.Membership.CurrentTier.ID != TierNoesis {
		t.Fatalf("expected 1M shared chars with <5 books and <20 docs to stay Noesis, got %s", u4b.Membership.CurrentTier.ID)
	}
	_ = svc.RecordApprovedShare(u.ID, "shr_b5", "book", 500)
	u5, err := svc.GetUser(u.ID)
	if err != nil || u5.QuotaBytes != 1024*1024*1024 || u5.Membership.CurrentTier.ID != TierErgon || u5.Membership.CurrentTier.DailyToolLimit != -1 {
		t.Fatalf("expected Ergon 1GB/unlimited via 5 shared books, got quota=%d mem=%+v", u5.QuotaBytes, u5.Membership)
	}
	if err := svc.CheckQuota(u.ID, 900*1024*1024); err != nil {
		t.Fatalf("expected 900MB allowed under 1GB Ergon quota, got %v", err)
	}
	// Daily calls succeed unconditionally once Ergon (-1 unlimited) is reached
	for i := 0; i < 20; i++ {
		if err := svc.CheckAndConsumeToolCallOnDay(u.ID, "doc_convert", "2026-12-01"); err != nil {
			t.Fatalf("Ergon unlimited tool call #%d failed: %v", i, err)
		}
	}
}

func TestMembershipAltConditionsAndDiffRunes(t *testing.T) {
	svc := setupMembershipTestSvc(t)

	// Verify DiffAddedRunes counts genuine edits without inflating unchanged re-saves
	if n := DiffAddedRunes("你好世界", "你好世界"); n != 0 {
		t.Fatalf("expected 0 diff on unchanged text, got %d", n)
	}
	if n := DiffAddedRunes("第一行\n结尾", "第一行\n新增中间\n结尾"); n != 5 {
		t.Fatalf("expected 5 added runes, got %d", n)
	}

	// Edited chars alone keep Arche; 10 shared docs -> Noesis; 20 shared docs -> Ergon
	ua, _, _ := svc.UpsertHolosUser(HolosUserProfile{Sub: "alt-a", Username: "alta", Email: "alta@example.com"}, "", "", "")
	_ = svc.RecordEditedChars(ua.ID, 1_500_000)
	stA, _ := svc.GetMembershipStatus(ua.ID)
	if stA.CurrentTier.ID != TierArche {
		t.Fatalf("expected edited chars alone NOT to unlock higher tier, got %s", stA.CurrentTier.ID)
	}

	for _, day := range []string{"2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"} {
		_ = svc.RecordLoginDayAt(ua.ID, day)
	}
	stA2, _ := svc.GetMembershipStatus(ua.ID)
	if stA2.CurrentTier.ID != TierDianoia {
		t.Fatalf("expected Dianoia from 7 login days, got %s", stA2.CurrentTier.ID)
	}

	for i := 1; i <= 10; i++ {
		_ = svc.RecordApprovedShare(ua.ID, "doc-"+string(rune('a'+i)), "doc", 500)
	}
	stA3, _ := svc.GetMembershipStatus(ua.ID)
	if stA3.CurrentTier.ID != TierNoesis {
		t.Fatalf("expected Noesis from 10 shared docs, got %s", stA3.CurrentTier.ID)
	}

	for i := 11; i <= 20; i++ {
		_ = svc.RecordApprovedShare(ua.ID, "doc-"+string(rune('a'+i)), "doc", 500)
	}
	stA4, _ := svc.GetMembershipStatus(ua.ID)
	if stA4.CurrentTier.ID != TierErgon {
		t.Fatalf("expected Ergon from 20 shared docs, got %s", stA4.CurrentTier.ID)
	}
}
