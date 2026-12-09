package api

import (
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/monitor"
)

// BuildAppCenterEntries returns public portal, web, docs, and latest installer download URLs
// formatted for Holos Section 7 App Center discovery.
func BuildAppCenterEntriesFromConfig(cfg *config.Config, version string) monitor.AppEntries {
	snap := cfg.Snapshot()
	pub := strings.TrimRight(strings.TrimSpace(snap.PublicURL), "/")
	if pub == "" {
		pub = "https://logos.lmliheng.work"
	}
	entries := monitor.AppEntries{
		OfficialURL: pub + "/portal",
		DocsURL:     strings.TrimSpace(os.Getenv("LOGOS_DOCS_URL")),
		WebURL:      pub + "/",
	}
	dlDir := snap.DownloadsDir
	if dlDir != "" {
		if win := findLatestAsset(dlDir, "Logos-v", "-Setup.exe"); win != nil {
			entries.DesktopDownloadURL = pub + "/downloads/" + win.Filename
		} else if win := findLatestAsset(dlDir, "Logos-Setup-", ".exe"); win != nil {
			entries.DesktopDownloadURL = pub + "/downloads/" + win.Filename
		}
		if apk := findLatestAsset(dlDir, "Logos-v", ".apk"); apk != nil {
			entries.MobileDownloadURL = pub + "/downloads/" + apk.Filename
		}
	}
	if entries.DesktopDownloadURL == "" && version != "" {
		entries.DesktopDownloadURL = fmt.Sprintf("%s/downloads/Logos-v%s-Setup.exe", pub, version)
	}
	if entries.MobileDownloadURL == "" && version != "" {
		entries.MobileDownloadURL = fmt.Sprintf("%s/downloads/Logos-v%s.apk", pub, version)
	}
	return entries
}

// BuildAppCenterEntries returns the Server's Section 7 AppEntries payload.
func (s *Server) BuildAppCenterEntries() monitor.AppEntries {
	return BuildAppCenterEntriesFromConfig(s.cfg, CurrentAppVersion)
}

// BuildUserAccountSummary constructs a Holos App Center user account summary card from Logos DB state.
func BuildUserAccountSummary(store *db.Store, u *auth.User) monitor.UserAccountSummary {
	if u == nil {
		return monitor.UserAccountSummary{}
	}
	tierName := "启蒙（Arche）"
	quotaBytes := u.QuotaBytes
	if u.Membership != nil {
		if strings.TrimSpace(u.Membership.CurrentTier.FullName) != "" {
			tierName = strings.TrimSpace(u.Membership.CurrentTier.FullName)
		}
		if u.Membership.CurrentTier.StorageBytes > 0 {
			quotaBytes = u.Membership.CurrentTier.StorageBytes
		}
	}
	if quotaBytes <= 0 {
		quotaBytes = auth.DefaultQuotaBytes
	}

	var booksCount, docsCount, sharesCount int
	if store != nil && store.DB != nil {
		_ = store.DB.QueryRow(`SELECT COUNT(*) FROM books WHERE owner_id = ? AND archived = 0`, u.ID).Scan(&booksCount)
		_ = store.DB.QueryRow(`SELECT COUNT(*) FROM documents WHERE owner_id = ? AND archived = 0`, u.ID).Scan(&docsCount)
		_ = store.DB.QueryRow(`SELECT COUNT(*) FROM share_items WHERE author_id = ? AND status = 'approved'`, u.ID).Scan(&sharesCount)
	}

	usedStr := auth.FormatBytes(u.UsedBytes)
	quotaStr := auth.FormatBytes(quotaBytes)
	displayName := strings.TrimSpace(u.DisplayName)
	if displayName == "" {
		displayName = strings.TrimSpace(u.Username)
	}
	return monitor.UserAccountSummary{
		Username:    u.Username,
		DisplayName: displayName,
		Email:       u.Email,
		Role:        tierName,
		Status:      "normal",
		Summary:     fmt.Sprintf("%s · 云端已用 %s / %s", tierName, usedStr, quotaStr),
		Badges: []string{
			tierName,
			fmt.Sprintf("书籍 %d · 文档 %d", booksCount, docsCount),
		},
		Stats: []monitor.AccountStat{
			{Label: "书籍 / 文档", Value: fmt.Sprintf("%d / %d", booksCount, docsCount)},
			{Label: "云端配额", Value: fmt.Sprintf("%s / %s", usedStr, quotaStr)},
			{Label: "已发布共享", Value: fmt.Sprintf("%d", sharesCount)},
		},
		UpdatedAt: time.Now().UTC().Format(time.RFC3339),
	}
}

// BuildUserAccountSummary delegates to BuildUserAccountSummary using Server's database store.
func (s *Server) BuildUserAccountSummary(u *auth.User) monitor.UserAccountSummary {
	return BuildUserAccountSummary(s.lookupDBStore(), u)
}

func (s *Server) lookupDBStore() *db.Store {
	if s.authSvc != nil {
		return s.authSvc.Store()
	}
	return nil
}

// CollectHolosUserAccounts gathers per-user summaries keyed by holos_sub for periodic program/sync telemetry.
func CollectHolosUserAccounts(store *db.Store, authSvc *auth.Service, limit int) map[string]monitor.UserAccountSummary {
	if store == nil || store.DB == nil || authSvc == nil {
		return nil
	}
	if limit <= 0 {
		limit = 100
	}
	rows, err := store.DB.Query(`
		SELECT id, holos_sub
		FROM users
		WHERE holos_sub <> ''
		ORDER BY updated_at DESC, created_at DESC
		LIMIT ?
	`, limit)
	if err != nil {
		return nil
	}
	type pair struct{ uid, sub string }
	var pairs []pair
	for rows.Next() {
		var p pair
		if rows.Scan(&p.uid, &p.sub) == nil && p.uid != "" && p.sub != "" {
			pairs = append(pairs, p)
		}
	}
	_ = rows.Close()
	if len(pairs) == 0 {
		return nil
	}
	out := make(map[string]monitor.UserAccountSummary, len(pairs))
	for _, p := range pairs {
		u, err := authSvc.GetUser(p.uid)
		if err != nil || u == nil {
			continue
		}
		out[p.sub] = BuildUserAccountSummary(store, u)
	}
	return out
}

// handleHolosAppCenter implements SSO_API Section 7 real-time callback:
// GET {callback_url}/api/holos/app-center?user_id=<holos_sub>&username=<username>&authorized=<1|0>
func (s *Server) handleHolosAppCenter(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid callback token")
		return
	}
	q := r.URL.Query()
	userID := strings.TrimSpace(q.Get("user_id"))
	username := strings.TrimSpace(q.Get("username"))
	authorized := strings.TrimSpace(q.Get("authorized")) == "1"

	resp := map[string]any{
		"ok":      true,
		"entries": s.BuildAppCenterEntries(),
	}
	if authorized && s.authSvc != nil && (userID != "" || username != "") {
		if u, err := s.authSvc.LookupUserByHolosOrUsername(userID, username); err == nil && u != nil {
			resp["account"] = s.BuildUserAccountSummary(u)
		}
	}
	writeJSON(w, http.StatusOK, resp)
}
