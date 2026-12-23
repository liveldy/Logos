package api

import (
	"testing"

	"logos-server/internal/auth"
)

func TestSageQuotesStatePrefsSyncRoundTrip(t *testing.T) {
	store, authSvc, _, _, _, _ := setupV210TestEnv(t)
	uid := "u_sq_sync_1"
	if _, err := store.DB.Exec(`INSERT INTO users (id, email, username, display_name, password_hash, quota_bytes, created_at, updated_at) VALUES (?, 'sq@example.com', 'sqtester', 'SQ Tester', 'x', 67108864, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`, uid); err != nil {
		t.Fatalf("seed user: %v", err)
	}

	state := map[string]any{
		"version":    1,
		"content":    "@quotes title=\"知明集\" theme=\"slate\" interval=8\n@quote author=\"老子\"\n知人者智，自知者明。\n@end\n",
		"boundDocId": "doc_quotes_01",
		"updatedAt":  1734930000000,
		"dirty":      false,
	}
	if _, err := authSvc.UpdateUserSettings(uid, auth.UserSettingsUpdate{
		Prefs: map[string]any{"sage_quotes_state": state},
	}); err != nil {
		t.Fatalf("UpdateUserSettings: %v", err)
	}
	got, err := authSvc.GetUserSettings(uid)
	if err != nil {
		t.Fatalf("GetUserSettings: %v", err)
	}
	sq, ok := got.Prefs["sage_quotes_state"].(map[string]any)
	if !ok {
		t.Fatalf("expected sage_quotes_state map, got %#v", got.Prefs)
	}
	if sq["boundDocId"] != "doc_quotes_01" {
		t.Fatalf("expected boundDocId preserved, got %#v", sq)
	}
}
