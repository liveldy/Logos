package tools

import (
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

// BuildArtifactURL builds a tenant-aware downloadable /artifacts/... URL.
func BuildArtifactURL(ownerID, relSlash string) string {
	clean := strings.TrimLeft(strings.ReplaceAll(strings.TrimSpace(relSlash), "\\", "/"), "/")
	if ownerID != "" {
		return "/artifacts/" + ownerID + "/" + clean
	}
	return "/artifacts/" + clean
}

// ResolveTenantFilePath resolves an upload, artifact, URL (/artifacts/...), or bare/sandbox filename
// (e.g. "bengio03a.pdf" or "/mnt/data/bengio03a.pdf") to the real on-disk file within tenant directories.
func ResolveTenantFilePath(cfg *config.Config, store *db.Store, ownerID, sessionID, raw string) string {
	if cfg == nil {
		return ""
	}
	clean := strings.TrimSpace(raw)
	if clean == "" {
		return ""
	}
	if unesc, err := url.PathUnescape(clean); err == nil && unesc != "" {
		clean = unesc
	}
	// Strip query/fragment if a URL or artifact path was passed
	if qIdx := strings.IndexAny(clean, "?#"); qIdx > 0 {
		clean = clean[:qIdx]
	}

	vaultDir, uploadsDir, artifactsDir := cfg.UserDirs(ownerID)

	// 1. Direct /artifacts/... URL path
	if strings.HasPrefix(clean, "/artifacts/") {
		rel := strings.TrimPrefix(clean, "/artifacts/")
		if ownerID != "" && strings.HasPrefix(rel, ownerID+"/") {
			rel = strings.TrimPrefix(rel, ownerID+"/")
		}
		cand := filepath.Clean(filepath.Join(artifactsDir, filepath.FromSlash(rel)))
		absArt, _ := filepath.Abs(artifactsDir)
		absCand, _ := filepath.Abs(cand)
		if strings.HasPrefix(strings.ToLower(absCand), strings.ToLower(absArt+string(filepath.Separator))) {
			if st, err := os.Stat(absCand); err == nil && !st.IsDir() {
				return absCand
			}
		}
	}

	// 2. Direct path inside allowed tenant directories
	if filepath.IsAbs(clean) {
		absClean := filepath.Clean(clean)
		for _, root := range []string{uploadsDir, artifactsDir, vaultDir} {
			rootClean := filepath.Clean(root)
			if absClean == rootClean || strings.HasPrefix(strings.ToLower(absClean), strings.ToLower(rootClean+string(filepath.Separator))) {
				if st, err := os.Stat(absClean); err == nil && !st.IsDir() {
					return absClean
				}
			}
		}
	} else {
		for _, root := range []string{uploadsDir, artifactsDir, vaultDir} {
			cand := filepath.Clean(filepath.Join(root, filepath.FromSlash(clean)))
			rootClean := filepath.Clean(root)
			if strings.HasPrefix(strings.ToLower(cand), strings.ToLower(rootClean+string(filepath.Separator))) {
				if st, err := os.Stat(cand); err == nil && !st.IsDir() {
					return cand
				}
			}
		}
	}

	// 3. Match by filename / basename against session_attachments (preferring the active conversation), then owner dirs.
	base := filepath.Base(strings.ReplaceAll(clean, "\\", "/"))
	if base == "" || base == "." || base == "/" {
		return ""
	}
	matchSessionRows := func(sessFilter string) string {
		if store == nil || store.DB == nil {
			return ""
		}
		query := `SELECT filename, file_path FROM session_attachments WHERE owner_id = ?`
		args := []any{ownerID}
		if sessFilter != "" {
			query += ` AND session_id = ?`
			args = append(args, sessFilter)
		}
		query += ` ORDER BY created_at DESC`
		rows, err := store.DB.Query(query, args...)
		if err != nil {
			return ""
		}
		defer rows.Close()
		var fuzzyMatch string
		for rows.Next() {
			var fn, fp string
			if rows.Scan(&fn, &fp) != nil || fp == "" {
				continue
			}
			diskBase := filepath.Base(fp)
			if fn == base || diskBase == base || strings.HasSuffix(diskBase, "_"+base) {
				if st, sErr := os.Stat(fp); sErr == nil && !st.IsDir() {
					return fp
				}
			} else if fuzzyMatch == "" && (strings.EqualFold(fn, base) || strings.EqualFold(diskBase, base) || strings.HasSuffix(strings.ToLower(diskBase), "_"+strings.ToLower(base))) {
				if st, sErr := os.Stat(fp); sErr == nil && !st.IsDir() {
					fuzzyMatch = fp
				}
			}
		}
		return fuzzyMatch
	}

	if sessionID != "" {
		if found := matchSessionRows(sessionID); found != "" {
			return found
		}
	}
	if found := matchSessionRows(""); found != "" {
		return found
	}

	// 4. Fallback directory scan for exact or <prefix>_<base> in uploadsDir & artifactsDir (newest first)
	type candFile struct {
		path    string
		modTime int64
	}
	var cands []candFile
	for _, root := range []string{uploadsDir, artifactsDir} {
		_ = filepath.WalkDir(root, func(p string, d os.DirEntry, wErr error) error {
			if wErr != nil || d.IsDir() {
				return nil
			}
			nm := d.Name()
			if strings.EqualFold(nm, base) || strings.HasSuffix(strings.ToLower(nm), "_"+strings.ToLower(base)) {
				if info, iErr := d.Info(); iErr == nil {
					cands = append(cands, candFile{path: p, modTime: info.ModTime().UnixNano()})
				}
			}
			return nil
		})
	}
	if len(cands) > 0 {
		sort.Slice(cands, func(i, j int) bool { return cands[i].modTime > cands[j].modTime })
		return cands[0].path
	}
	return ""
}
