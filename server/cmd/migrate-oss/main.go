package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"logos-server/internal/config"
	"logos-server/internal/storage"
)

type migrateSummary struct {
	Bucket   string   `json:"bucket"`
	Prefix   string   `json:"prefix"`
	Scanned  int      `json:"scanned"`
	Uploaded int      `json:"uploaded"`
	Skipped  int      `json:"skipped"`
	Verified int      `json:"verified"`
	Deleted  int      `json:"deleted"`
	Bytes    int64    `json:"bytes"`
	DryRun   bool     `json:"dry_run"`
	Cleaned  bool     `json:"cleaned"`
	Errors   []string `json:"errors,omitempty"`
}

type migrateItem struct {
	localPath string
	ossKey    string
	size      int64
}

func main() {
	baseDirFlag := flag.String("base-dir", "/opt/logos", "Base directory containing data/")
	dryRunFlag := flag.Bool("dry-run", false, "List planned migrations without uploading or deleting")
	verifyCleanFlag := flag.Bool("verify-and-clean", false, "Remove local migrated files ONLY after HeadObject size verification succeeds with zero errors")
	flag.Parse()

	cfg, err := config.Load(*baseDirFlag)
	if err != nil {
		log.Fatalf("load config: %v", err)
	}
	if !cfg.OSSEnabled() {
		log.Fatalf("OSS env vars missing (LOGOS_OSS_ACCESS_KEY_ID, LOGOS_OSS_ACCESS_KEY_SECRET, LOGOS_OSS_BUCKET, LOGOS_OSS_REGION)")
	}
	store, err := storage.NewFromConfig(cfg)
	if err != nil {
		log.Fatalf("init OSS store: %v", err)
	}

	dataDir := cfg.Snapshot().DataDir
	var items []migrateItem

	collectTree := func(localRoot string, keyParts ...string) {
		st, sErr := os.Stat(localRoot)
		if sErr != nil || !st.IsDir() {
			return
		}
		_ = filepath.WalkDir(localRoot, func(p string, d fs.DirEntry, wErr error) error {
			if wErr != nil || d.IsDir() {
				return nil
			}
			rel, rErr := filepath.Rel(localRoot, p)
			if rErr != nil {
				return nil
			}
			info, iErr := d.Info()
			if iErr != nil {
				return nil
			}
			parts := append(append([]string(nil), keyParts...), filepath.ToSlash(rel))
			key := store.Key(parts...)
			if key == "" {
				return nil
			}
			items = append(items, migrateItem{
				localPath: p,
				ossKey:    key,
				size:      info.Size(),
			})
			return nil
		})
	}

	// 1. Per-user uploads & artifacts
	usersDir := filepath.Join(dataDir, "users")
	if entries, err := os.ReadDir(usersDir); err == nil {
		for _, ent := range entries {
			if !ent.IsDir() {
				continue
			}
			uid := ent.Name()
			collectTree(filepath.Join(usersDir, uid, "uploads"), "users", uid, "uploads")
			collectTree(filepath.Join(usersDir, uid, "artifacts"), "users", uid, "artifacts")
		}
	}
	// 2. Global root artifacts & uploads
	collectTree(filepath.Join(dataDir, "uploads"), "uploads")
	collectTree(filepath.Join(dataDir, "artifacts"), "artifacts")
	// 3. Shared zone items
	collectTree(filepath.Join(dataDir, "shares"), "shares")

	sum := migrateSummary{
		Bucket:  store.Bucket(),
		Prefix:  store.Prefix(),
		Scanned: len(items),
		DryRun:  *dryRunFlag,
	}

	ctx := context.Background()
	verifiedPaths := make([]string, 0, len(items))

	for _, it := range items {
		sum.Bytes += it.size
		if *dryRunFlag {
			fmt.Printf("[dry-run] %s -> oss://%s/%s (%d B)\n", it.localPath, store.Bucket(), it.ossKey, it.size)
			continue
		}

		// Idempotent skip if already present with identical byte size
		if head, hErr := store.Head(ctx, it.ossKey); hErr == nil && head.Size == it.size {
			sum.Skipped++
			sum.Verified++
			verifiedPaths = append(verifiedPaths, it.localPath)
			continue
		}

		tCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
		pErr := store.PutFile(tCtx, it.ossKey, it.localPath, "")
		cancel()
		if pErr != nil {
			sum.Errors = append(sum.Errors, fmt.Sprintf("PUT %s: %v", it.ossKey, pErr))
			continue
		}
		sum.Uploaded++

		// Mandatory HeadObject verification
		vCtx, vCancel := context.WithTimeout(ctx, 30*time.Second)
		head, hErr := store.Head(vCtx, it.ossKey)
		vCancel()
		if hErr != nil || head.Size != it.size {
			sum.Errors = append(sum.Errors, fmt.Sprintf("VERIFY %s: got=%d want=%d err=%v", it.ossKey, head.Size, it.size, hErr))
			continue
		}
		sum.Verified++
		verifiedPaths = append(verifiedPaths, it.localPath)
	}

	if !*dryRunFlag && *verifyCleanFlag && len(sum.Errors) == 0 {
		for _, lp := range verifiedPaths {
			// Guard: NEVER touch logos.db or config files
			low := strings.ToLower(lp)
			if strings.HasSuffix(low, ".db") || strings.HasSuffix(low, ".json") && !strings.Contains(filepath.ToSlash(low), "/shares/") {
				continue
			}
			if rmErr := os.Remove(lp); rmErr == nil {
				sum.Deleted++
			}
		}
		sum.Cleaned = true
		// Remove now-empty subdirectories inside shares/, uploads/, artifacts/
		cleanEmptyDirs := func(root string) {
			_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
				return nil
			})
			var dirs []string
			_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
				if err == nil && d.IsDir() && p != root {
					dirs = append(dirs, p)
				}
				return nil
			})
			for i := len(dirs) - 1; i >= 0; i-- {
				ents, rErr := os.ReadDir(dirs[i])
				if rErr == nil && len(ents) == 0 {
					_ = os.Remove(dirs[i])
				}
			}
		}
		cleanEmptyDirs(filepath.Join(dataDir, "shares"))
		cleanEmptyDirs(filepath.Join(dataDir, "artifacts"))
		cleanEmptyDirs(filepath.Join(dataDir, "uploads"))
		if entries, err := os.ReadDir(usersDir); err == nil {
			for _, ent := range entries {
				if ent.IsDir() {
					cleanEmptyDirs(filepath.Join(usersDir, ent.Name(), "uploads"))
					cleanEmptyDirs(filepath.Join(usersDir, ent.Name(), "artifacts"))
				}
			}
		}
	}

	enc, _ := json.MarshalIndent(sum, "", "  ")
	fmt.Println(string(enc))
	if len(sum.Errors) > 0 {
		os.Exit(1)
	}
}
