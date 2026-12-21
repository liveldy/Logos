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

	// 1. Default Arche: 128MB, 500 tool calls/day
	u, _, err := svc.UpsertHolosUser(HolosUserProfile{Sub: "mem-u1", Username: "mem_user", Email: "mem1@example.com"}, "", "", "")
	if err != nil {
		t.Fatalf("UpsertHolosUser: %v", err)
	}
	if u.QuotaBytes != 128*1024*1024 || u.Membership == nil || u.Membership.CurrentTier.ID != TierArche || u.Membership.CurrentTier.DailyToolLimit != 500 {
		t.Fatalf("expected default Arche 128MB/500, got quota=%d mem=%+v", u.QuotaBytes, u.Membership)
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

	// 2. Unlock Paideia (256MB, 1000/day) by cumulative 3 login days
	_ = svc.RecordLoginDayAt(u.ID, "2026-11-29")
	_ = svc.RecordLoginDayAt(u.ID, "2026-11-30")
	_ = svc.RecordLoginDayAt(u.ID, "2026-11-30") // duplicate day does not double-count
	_ = svc.RecordLoginDayAt(u.ID, "2026-12-01")
	u2, err := svc.GetUser(u.ID)
	if err != nil || u2.QuotaBytes != 256*1024*1024 || u2.Membership.CurrentTier.ID != TierPaideia || u2.Membership.CurrentTier.DailyToolLimit != 1000 {
		t.Fatalf("expected Paideia 256MB/1000 via 3 login days, got quota=%d mem=%+v", u2.QuotaBytes, u2.Membership)
	}
	if u2.Membership.Stats.LoginDays != 3 {
		t.Fatalf("expected 3 unique login days, got %d", u2.Membership.Stats.LoginDays)
	}
	// Newly unlocked Paideia now allows call 501+ on 2026-12-01 up to 1000
	if err := svc.CheckAndConsumeToolCallOnDay(u.ID, "web_search", "2026-12-01"); err != nil {
		t.Fatalf("expected Paideia upgrade to raise limit above 500, got %v", err)
	}

	// 3. Char counts alone must NOT unlock Paideia / Dianoia anymore; 7 cumulative login days unlocks Dianoia (512MB, 2000/day)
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
	if err != nil || u3.QuotaBytes != 512*1024*1024 || u3.Membership.CurrentTier.ID != TierDianoia || u3.Membership.CurrentTier.DailyToolLimit != 2000 {
		t.Fatalf("expected Dianoia 512MB/2000 via 7 login days, got quota=%d mem=%+v", u3.QuotaBytes, u3.Membership)
	}

	// 4. Unlock Noesis (1GB, 5000/day) via 3 shared books
	for _, sid := range []string{"shr_b1", "shr_b2", "shr_b3"} {
		_ = svc.RecordApprovedShare(u.ID, sid, "book", 2000)
	}
	u4, err := svc.GetUser(u.ID)
	if err != nil || u4.QuotaBytes != 1024*1024*1024 || u4.Membership.CurrentTier.ID != TierNoesis || u4.Membership.CurrentTier.DailyToolLimit != 5000 {
		t.Fatalf("expected Noesis 1GB/5000 via 3 shared books, got quota=%d mem=%+v", u4.QuotaBytes, u4.Membership)
	}

	// 5. Large shared char count in fewer docs must NOT unlock Ergon; 5 shared books unlocks Ergon (2GB, unlimited=-1)
	_ = svc.RecordApprovedShare(u.ID, "shr_b4", "book", 1_000_000)
	u4b, _ := svc.GetUser(u.ID)
	if u4b.Membership.CurrentTier.ID != TierNoesis {
		t.Fatalf("expected 1M shared chars with <5 books and <20 docs to stay Noesis, got %s", u4b.Membership.CurrentTier.ID)
	}
	_ = svc.RecordApprovedShare(u.ID, "shr_b5", "book", 500)
	u5, err := svc.GetUser(u.ID)
	if err != nil || u5.QuotaBytes != 2048*1024*1024 || u5.Membership.CurrentTier.ID != TierErgon || u5.Membership.CurrentTier.DailyToolLimit != -1 {
		t.Fatalf("expected Ergon 2GB/unlimited via 5 shared books, got quota=%d mem=%+v", u5.QuotaBytes, u5.Membership)
	}
	if err := svc.CheckQuota(u.ID, 1500*1024*1024); err != nil {
		t.Fatalf("expected 1500MB allowed under 2GB Ergon quota, got %v", err)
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

	// Test strict progressive unlock: meeting shared-doc/book counts early MUST NOT skip locked growth tiers.
	ua, _, _ := svc.UpsertHolosUser(HolosUserProfile{Sub: "alt-a", Username: "alta", Email: "alta@example.com"}, "", "", "")
	_ = svc.RecordEditedChars(ua.ID, 1_500_000)
	for i := 1; i <= 20; i++ {
		_ = svc.RecordApprovedShare(ua.ID, "doc-"+string(rune('a'+i)), "doc", 500)
	}
	stEarly, _ := svc.GetMembershipStatus(ua.ID)
	if stEarly.CurrentTier.ID != TierArche {
		t.Fatalf("expected Arche while login days < 3 even with 20 shared docs, got %s", stEarly.CurrentTier.ID)
	}
	for _, ti := range stEarly.Tiers {
		if ti.ID != TierArche && ti.Unlocked {
			t.Fatalf("expected tier %s to stay locked sequentially before Paideia unlocks", ti.ID)
		}
	}

	// Unlocking Paideia (3 login days) advances from Arche -> Paideia, still blocking Dianoia/Noesis/Ergon
	for _, day := range []string{"2026-11-01", "2026-11-02", "2026-11-03"} {
		_ = svc.RecordLoginDayAt(ua.ID, day)
	}
	stDay3, _ := svc.GetMembershipStatus(ua.ID)
	if stDay3.CurrentTier.ID != TierPaideia {
		t.Fatalf("expected Paideia at 3 login days, got %s", stDay3.CurrentTier.ID)
	}
	for _, ti := range stDay3.Tiers {
		if (ti.ID == TierDianoia || ti.ID == TierNoesis || ti.ID == TierErgon) && ti.Unlocked {
			t.Fatalf("expected tier %s to stay locked sequentially before Dianoia unlocks", ti.ID)
		}
	}

	// Reaching 7 login days unlocks Dianoia, allowing already-earned 20 shared docs to sequentially unlock Noesis and Ergon
	for _, day := range []string{"2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"} {
		_ = svc.RecordLoginDayAt(ua.ID, day)
	}
	stDay7, _ := svc.GetMembershipStatus(ua.ID)
	if stDay7.CurrentTier.ID != TierErgon {
		t.Fatalf("expected sequential chain Dianoia -> Noesis -> Ergon once 7 login days + 20 shared docs met, got %s", stDay7.CurrentTier.ID)
	}

	// Verify another user with 7 login days + 3 shared books unlocks Noesis (level 4) but stays blocked from Ergon (level 5)
	ub, _, _ := svc.UpsertHolosUser(HolosUserProfile{Sub: "alt-b", Username: "altb", Email: "altb@example.com"}, "", "", "")
	for _, day := range []string{"2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"} {
		_ = svc.RecordLoginDayAt(ub.ID, day)
	}
	for _, sid := range []string{"ub-b1", "ub-b2", "ub-b3"} {
		_ = svc.RecordApprovedShare(ub.ID, sid, "book", 200)
	}
	stB, _ := svc.GetMembershipStatus(ub.ID)
	if stB.CurrentTier.ID != TierNoesis {
		t.Fatalf("expected Noesis from 7 login days + 3 shared books, got %s", stB.CurrentTier.ID)
	}
}

func TestAdminAndTopAdminUnlimitedPrivileges(t *testing.T) {
	svc := setupMembershipTestSvc(t)

	for _, tc := range []struct {
		sub   string
		role  string
		admin bool
		top   bool
	}{
		{"adm-1", "admin", true, false},
		{"top-1", "top_admin", true, true},
	} {
		u, _, err := svc.UpsertHolosUser(HolosUserProfile{
			Sub:        tc.sub,
			Username:   tc.sub,
			Email:      tc.sub + "@example.com",
			Role:       tc.role,
			IsAdmin:    tc.admin,
			IsTopAdmin: tc.top,
		}, "", "", "")
		if err != nil {
			t.Fatalf("UpsertHolosUser %s: %v", tc.sub, err)
		}
		if !u.HasUnlimitedPrivilege() || !u.QuotaUnlimited || u.Membership == nil || !u.Membership.IsUnlimited {
			t.Fatalf("expected unlimited flags for %s, got user=%+v mem=%+v", tc.role, u, u.Membership)
		}
		// Storage quota bypass even far beyond 2GB
		if err := svc.CheckQuota(u.ID, 50*1024*1024*1024); err != nil {
			t.Fatalf("expected %s storage quota bypass, got %v", tc.role, err)
		}
		// Daily tool call bypass well above Arche's 500/day
		for i := 0; i < 505; i++ {
			if err := svc.CheckAndConsumeToolCallOnDay(u.ID, "doc_convert", "2026-12-01"); err != nil {
				t.Fatalf("expected %s tool call #%d unlimited, got %v", tc.role, i+1, err)
			}
		}
	}
}
