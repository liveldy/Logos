package auth

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

var (
	// ErrDailyToolLimit is returned when a cloud user hits the daily tool invocation cap of their membership tier.
	ErrDailyToolLimit = errors.New("今日工具调用次数已达当前会员套餐上限")
)

const (
	TierArche   = "arche"   // 启蒙（Arche）
	TierPaideia = "paideia" // 博学（Paideia）
	TierDianoia = "dianoia" // 明辨（Dianoia）
	TierNoesis  = "noesis"  // 哲思（Noesis）
	TierErgon   = "ergon"   // 笃行（Ergon）
)

type MembershipTierDef struct {
	ID                        string `json:"id"`
	Level                     int    `json:"level"`
	NameZh                    string `json:"name_zh"`
	NameEn                    string `json:"name_en"`
	FullName                  string `json:"full_name"`
	StorageBytes              int64  `json:"storage_bytes"`
	DailyToolLimit            int    `json:"daily_tool_limit"` // -1 means unlimited
	OfficialAIQuotaMultiplier int    `json:"official_ai_quota_multiplier"`
	UnlockRule                string `json:"unlock_rule"`
}

type MembershipTierInfo struct {
	MembershipTierDef
	Unlocked bool `json:"unlocked"`
	Current  bool `json:"current"`
}

type MembershipStats struct {
	LoginDays        int   `json:"login_days"`
	EditedCharsTotal int64 `json:"edited_chars_total"`
	SharedBooksTotal int   `json:"shared_books_total"`
	SharedDocsTotal  int   `json:"shared_docs_total"`
	SharedCharsTotal int64 `json:"shared_chars_total"`
	TodayToolCalls   int   `json:"today_tool_calls"`
}

type MembershipStatus struct {
	CurrentTier MembershipTierDef    `json:"current_tier"`
	Stats       MembershipStats      `json:"stats"`
	Tiers       []MembershipTierInfo `json:"tiers"`
	IsUnlimited bool                 `json:"is_unlimited,omitempty"`
}

var AllMembershipTiers = []MembershipTierDef{
	{
		ID:             TierArche,
		Level:          1,
		NameZh:         "启蒙",
		NameEn:         "Arche",
		FullName:       "启蒙（Arche）",
		StorageBytes:   64 * 1024 * 1024,
		DailyToolLimit: 500,
		UnlockRule:     "登录后自动解锁",
	},
	{
		ID:             TierPaideia,
		Level:          2,
		NameZh:         "博学",
		NameEn:         "Paideia",
		FullName:       "博学（Paideia）",
		StorageBytes:   128 * 1024 * 1024,
		DailyToolLimit: 1000,
		UnlockRule:     "累计登录满 3 天解锁",
	},
	{
		ID:                        TierDianoia,
		Level:                     3,
		NameZh:                    "明辨",
		NameEn:                    "Dianoia",
		FullName:                  "明辨（Dianoia）",
		StorageBytes:              256 * 1024 * 1024,
		DailyToolLimit:            2000,
		OfficialAIQuotaMultiplier: 1,
		UnlockRule:                "累计登录满 7 天解锁",
	},
	{
		ID:                        TierNoesis,
		Level:                     4,
		NameZh:                    "哲思",
		NameEn:                    "Noesis",
		FullName:                  "哲思（Noesis）",
		StorageBytes:              512 * 1024 * 1024,
		DailyToolLimit:            5000,
		OfficialAIQuotaMultiplier: 2,
		UnlockRule:                "审核共享满 3 本书籍或 10 篇文档解锁",
	},
	{
		ID:                        TierErgon,
		Level:                     5,
		NameZh:                    "笃行",
		NameEn:                    "Ergon",
		FullName:                  "笃行（Ergon）",
		StorageBytes:              1024 * 1024 * 1024,
		DailyToolLimit:            -1,
		OfficialAIQuotaMultiplier: 5,
		UnlockRule:                "审核共享满 5 本书籍或 20 篇文档解锁",
	},
}

var beijingZone = time.FixedZone("CST", 8*3600)

func CurrentDayDate() string {
	return time.Now().In(beijingZone).Format("2006-01-02")
}

// DiffAddedRunes returns the number of newly written/edited runes between oldText and newText.
func DiffAddedRunes(oldText, newText string) int64 {
	if newText == oldText {
		return 0
	}
	if oldText == "" {
		return int64(utf8.RuneCountInString(newText))
	}
	oldR := []rune(oldText)
	newR := []rune(newText)
	prefix := 0
	minLen := len(oldR)
	if len(newR) < minLen {
		minLen = len(newR)
	}
	for prefix < minLen && oldR[prefix] == newR[prefix] {
		prefix++
	}
	suffix := 0
	for suffix < len(oldR)-prefix && suffix < len(newR)-prefix &&
		oldR[len(oldR)-1-suffix] == newR[len(newR)-1-suffix] {
		suffix++
	}
	added := len(newR) - prefix - suffix
	if added < 0 {
		return 0
	}
	return int64(added)
}

func tierConditionMet(tierID string, st MembershipStats) bool {
	switch tierID {
	case TierErgon:
		return st.SharedBooksTotal >= 5 || st.SharedDocsTotal >= 20
	case TierNoesis:
		return st.SharedBooksTotal >= 3 || st.SharedDocsTotal >= 10
	case TierDianoia:
		return st.LoginDays >= 7
	case TierPaideia:
		return st.LoginDays >= 3
	default:
		return true
	}
}

func evaluateMembershipStatus(st MembershipStats) MembershipStatus {
	tiers := make([]MembershipTierInfo, len(AllMembershipTiers))
	highestIdx := 0
	allPrevUnlocked := true
	for i, def := range AllMembershipTiers {
		unlocked := allPrevUnlocked && tierConditionMet(def.ID, st)
		tiers[i] = MembershipTierInfo{
			MembershipTierDef: def,
			Unlocked:          unlocked,
		}
		if unlocked {
			highestIdx = i
		} else {
			allPrevUnlocked = false
		}
	}
	tiers[highestIdx].Current = true
	return MembershipStatus{
		CurrentTier: AllMembershipTiers[highestIdx],
		Stats:       st,
		Tiers:       tiers,
	}
}

func (s *Service) computeAndSyncMembership(uid string) (*MembershipStatus, error) {
	if s == nil || s.store == nil || strings.TrimSpace(uid) == "" {
		return nil, ErrUnauthorized
	}

	var st MembershipStats
	var existingTier string
	var existingQuota int64
	err := s.store.DB.QueryRow(`
		SELECT COALESCE(membership_tier, 'arche'), quota_bytes,
		       edited_chars_total, shared_books_total, shared_docs_total, shared_chars_total
		FROM users WHERE id = ?
	`, uid).Scan(&existingTier, &existingQuota, &st.EditedCharsTotal, &st.SharedBooksTotal, &st.SharedDocsTotal, &st.SharedCharsTotal)
	if err == sql.ErrNoRows {
		return nil, ErrUnauthorized
	}
	if err != nil {
		return nil, err
	}

	_ = s.store.DB.QueryRow(`SELECT COUNT(*) FROM user_login_days WHERE user_id = ?`, uid).Scan(&st.LoginDays)

	var contribBooks, contribDocs int
	var contribChars int64
	_ = s.store.DB.QueryRow(`
		SELECT
			COALESCE(SUM(CASE WHEN kind = 'book' THEN 1 ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN kind = 'doc' THEN 1 ELSE 0 END), 0),
			COALESCE(SUM(chars_count), 0)
		FROM user_share_contributions
		WHERE user_id = ?
	`, uid).Scan(&contribBooks, &contribDocs, &contribChars)
	if contribBooks > st.SharedBooksTotal {
		st.SharedBooksTotal = contribBooks
	}
	if contribDocs > st.SharedDocsTotal {
		st.SharedDocsTotal = contribDocs
	}
	if contribChars > st.SharedCharsTotal {
		st.SharedCharsTotal = contribChars
	}

	// Fallback floor for approved share_items if not yet backfilled into user_share_contributions.
	var liveBooks, liveDocs int
	_ = s.store.DB.QueryRow(`
		SELECT
			COALESCE(SUM(CASE WHEN kind = 'book' THEN 1 ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN kind = 'doc' THEN 1 ELSE 0 END), 0)
		FROM share_items
		WHERE author_id = ? AND status = 'approved'
	`, uid).Scan(&liveBooks, &liveDocs)
	if liveBooks > st.SharedBooksTotal {
		st.SharedBooksTotal = liveBooks
	}
	if liveDocs > st.SharedDocsTotal {
		st.SharedDocsTotal = liveDocs
	}

	today := CurrentDayDate()
	_ = s.store.DB.QueryRow(`SELECT COALESCE(calls_count, 0) FROM user_daily_tool_usage WHERE user_id = ? AND day_date = ?`, uid, today).Scan(&st.TodayToolCalls)

	status := evaluateMembershipStatus(st)
	targetTier := status.CurrentTier.ID
	targetQuota := status.CurrentTier.StorageBytes

	// Preserve an explicit sub-64MB quota on base Arche users (e.g. unit test fixtures),
	// while auto-upgrading legacy 64MB defaults and unlocked higher tiers to their exact tier storage.
	effectiveQuota := targetQuota
	if targetTier == TierArche && existingQuota > 0 && existingQuota < 64*1024*1024 {
		effectiveQuota = existingQuota
	}

	if existingTier != targetTier || existingQuota != effectiveQuota ||
		contribBooks > 0 || contribDocs > 0 || contribChars > 0 {
		now := time.Now().UTC().Format(time.RFC3339)
		_, _ = s.store.DB.Exec(`
			UPDATE users
			SET membership_tier = ?,
			    quota_bytes = ?,
			    shared_books_total = MAX(shared_books_total, ?),
			    shared_docs_total = MAX(shared_docs_total, ?),
			    shared_chars_total = MAX(shared_chars_total, ?),
			    updated_at = ?
			WHERE id = ?
		`, targetTier, effectiveQuota, st.SharedBooksTotal, st.SharedDocsTotal, st.SharedCharsTotal, now, uid)
	}
	return &status, nil
}

// GetMembershipStatus returns the current user's unlocked membership tier, privilege limits, and cumulative progress.
func (s *Service) GetMembershipStatus(uid string) (*MembershipStatus, error) {
	s.memMu.Lock()
	defer s.memMu.Unlock()
	return s.computeAndSyncMembership(uid)
}

// RecordLoginDay records an idempotent daily login date (CST) for uid and refreshes tier unlock status.
func (s *Service) RecordLoginDay(uid string) error {
	return s.RecordLoginDayAt(uid, CurrentDayDate())
}

// RecordLoginDayAt records a specific YYYY-MM-DD login day for uid (useful in deterministic tests).
func (s *Service) RecordLoginDayAt(uid, dayDate string) error {
	if s == nil || s.store == nil || strings.TrimSpace(uid) == "" || strings.TrimSpace(dayDate) == "" {
		return nil
	}
	s.memMu.Lock()
	defer s.memMu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	_, err := s.store.DB.Exec(`
		INSERT INTO user_login_days (user_id, day_date, created_at)
		VALUES (?, ?, ?)
		ON CONFLICT(user_id, day_date) DO NOTHING
	`, uid, dayDate, now)
	if err != nil {
		return err
	}
	_, _ = s.computeAndSyncMembership(uid)
	return nil
}

// RecordEditedChars increments cumulative saved/edited character count for uid and evaluates tier unlock.
func (s *Service) RecordEditedChars(uid string, addedChars int64) error {
	if s == nil || s.store == nil || strings.TrimSpace(uid) == "" || addedChars <= 0 {
		return nil
	}
	s.memMu.Lock()
	defer s.memMu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := s.store.DB.Exec(`
		UPDATE users
		SET edited_chars_total = edited_chars_total + ?, updated_at = ?
		WHERE id = ?
	`, addedChars, now, uid); err != nil {
		return err
	}
	_, _ = s.computeAndSyncMembership(uid)
	return nil
}

// RecordApprovedShare records an approved shared book/doc/image contribution and unlocks earned tiers.
func (s *Service) RecordApprovedShare(uid, shareID, kind string, charsCount int64) error {
	if s == nil || s.store == nil || strings.TrimSpace(uid) == "" || strings.TrimSpace(shareID) == "" {
		return nil
	}
	if charsCount < 0 {
		charsCount = 0
	}
	kind = strings.ToLower(strings.TrimSpace(kind))
	s.memMu.Lock()
	defer s.memMu.Unlock()

	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := s.store.DB.Exec(`
		INSERT INTO user_share_contributions (user_id, share_id, kind, chars_count, recorded_at)
		VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(user_id, share_id) DO UPDATE SET
			kind = CASE WHEN excluded.kind <> '' THEN excluded.kind ELSE user_share_contributions.kind END,
			chars_count = MAX(user_share_contributions.chars_count, excluded.chars_count),
			recorded_at = excluded.recorded_at
	`, uid, shareID, kind, charsCount, now); err != nil {
		return err
	}
	_, _ = s.computeAndSyncMembership(uid)
	return nil
}

// CheckAndConsumeToolCall enforces the current membership tier's daily tool invocation limit for cloud users.
func (s *Service) CheckAndConsumeToolCall(uid, toolID string) error {
	return s.CheckAndConsumeToolCallOnDay(uid, toolID, CurrentDayDate())
}

// CheckAndConsumeToolCallOnDay checks and increments tool usage for a specific day date (CST).
func (s *Service) CheckAndConsumeToolCallOnDay(uid, toolID, dayDate string) error {
	if s == nil || s.store == nil || strings.TrimSpace(uid) == "" {
		return nil
	}
	if strings.TrimSpace(dayDate) == "" {
		dayDate = CurrentDayDate()
	}
	s.memMu.Lock()
	defer s.memMu.Unlock()

	status, err := s.computeAndSyncMembership(uid)
	if err != nil {
		if errors.Is(err, ErrUnauthorized) {
			// Skip limit if anonymous/system pseudo-id is not a registered cloud user row.
			return nil
		}
		return err
	}

	var usedToday int
	_ = s.store.DB.QueryRow(`
		SELECT COALESCE(calls_count, 0) FROM user_daily_tool_usage WHERE user_id = ? AND day_date = ?
	`, uid, dayDate).Scan(&usedToday)

	if s.isUserUnlimited(uid) {
		_, err = s.store.DB.Exec(`
			INSERT INTO user_daily_tool_usage (user_id, day_date, calls_count)
			VALUES (?, ?, 1)
			ON CONFLICT(user_id, day_date) DO UPDATE SET calls_count = calls_count + 1
		`, uid, dayDate)
		return err
	}

	limit := status.CurrentTier.DailyToolLimit
	if limit > 0 && usedToday >= limit {
		return fmt.Errorf(
			"%w：当前「%s」每日工具调用上限 %d 次（今日已用 %d 次），累计登录、保存/编辑字数或共享内容可解锁更高配额",
			ErrDailyToolLimit,
			status.CurrentTier.FullName,
			limit,
			usedToday,
		)
	}

	_, err = s.store.DB.Exec(`
		INSERT INTO user_daily_tool_usage (user_id, day_date, calls_count)
		VALUES (?, ?, 1)
		ON CONFLICT(user_id, day_date) DO UPDATE SET calls_count = calls_count + 1
	`, uid, dayDate)
	return err
}
