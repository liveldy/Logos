package share

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/locks"
	"logos-server/internal/storage"
)

// MaxShareBytes enforces the 32 MB ceiling per shared book, document, or image.
const MaxShareBytes int64 = 32 * 1024 * 1024

const (
	KindCollection = "collection"
	KindBook       = "book"
	KindDoc        = "doc"
	KindImage      = "image"

	StatusPending  = "pending"
	StatusApproved = "approved"
	StatusRejected = "rejected"
)

var (
	ErrNotFound  = errors.New("shared item not found")
	ErrForbidden = errors.New("access denied")
	ErrTooLarge  = errors.New("shared content exceeds 32MB limit")
	ErrInvalid   = errors.New("invalid share payload")
)

type ShareChapter struct {
	Title     string   `json:"title"`
	GroupName string   `json:"group_name,omitempty"`
	Path      string   `json:"path,omitempty"`
	Content   string   `json:"content"`
	Tags      []string `json:"tags,omitempty"`
	WordCount int      `json:"word_count,omitempty"`
}

type ShareBookMeta struct {
	Cover    string         `json:"cover,omitempty"`
	Author   string         `json:"author,omitempty"`
	Tags     []string       `json:"tags,omitempty"`
	Chapters []ShareChapter `json:"chapters"`
}

type ShareItem struct {
	ID                 string               `json:"id"`
	Kind               string               `json:"kind"`
	Title              string               `json:"title"`
	Description        string               `json:"description"`
	Tags               []string             `json:"tags"`
	AuthorID           string               `json:"author_id"`
	AuthorName         string               `json:"author_name"`
	PublisherName      string               `json:"publisher_name,omitempty"`
	Status             string               `json:"status"`
	ReviewNote         string               `json:"review_note"`
	ReviewedBy         string               `json:"reviewed_by"`
	ReviewedAt         string               `json:"reviewed_at"`
	SizeBytes          int64                `json:"size_bytes"`
	MimeType           string               `json:"mime_type"`
	FileExt            string               `json:"file_ext"`
	BookCount          int                  `json:"book_count,omitempty"`
	ChapterCount       int                  `json:"chapter_count"`
	Cover              string               `json:"cover"`
	SourceCollectionID string               `json:"source_collection_id,omitempty"`
	SourceBookID       string               `json:"source_book_id,omitempty"`
	SourceDocID        string               `json:"source_doc_id,omitempty"`
	Views              int                  `json:"views"`
	Downloads          int                  `json:"downloads"`
	Shares             int                  `json:"shares"`
	Likes              int                  `json:"likes"`
	LikedByMe          bool                 `json:"liked_by_me,omitempty"`
	CreatedAt          string               `json:"created_at"`
	UpdatedAt          string               `json:"updated_at"`
	Content            string               `json:"content,omitempty"`
	BookMeta           *ShareBookMeta       `json:"book_meta,omitempty"`
	CollectionMeta     *ShareCollectionMeta `json:"collection_meta,omitempty"`
	CommentCount       int                  `json:"comment_count"`
}

type CreateDocInput struct {
	SourceDocID string   `json:"source_doc_id"`
	Title       string   `json:"title"`
	Description string   `json:"description"`
	Cover       string   `json:"cover,omitempty"`
	Tags        []string `json:"tags"`
	Content     string   `json:"content"`
}

type CreateBookInput struct {
	SourceBookID string         `json:"source_book_id"`
	Title        string         `json:"title"`
	Author       string         `json:"author"`
	Cover        string         `json:"cover"`
	Description  string         `json:"description"`
	Tags         []string       `json:"tags"`
	Chapters     []ShareChapter `json:"chapters"`
}

type ListFilter struct {
	ViewerID string
	Kind     string
	Status   string
	Query    string
	Sort     string // time | views | downloads | shares | likes
	MineOnly bool
	Limit    int
}

type HolosPanelItem struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	Subtitle string `json:"subtitle"`
	Status   string `json:"status,omitempty"`
}

type HolosPanelAction struct {
	ID               string `json:"id"`
	Label            string `json:"label"`
	Style            string `json:"style,omitempty"`
	Scope            string `json:"scope,omitempty"`
	Confirm          string `json:"confirm,omitempty"`
	InputPrompt      string `json:"input_prompt,omitempty"`
	ModalFetchAction string `json:"modal_fetch_action,omitempty"`
}

type CreateOptions struct {
	AutoApprove      bool
	IsAdmin          bool
	ReviewerID       string
	ReviewerName     string
	SourceVaultScope string
	SourceVaultPath  string
}

type HolosShareEditInput struct {
	Kind           *string              `json:"kind,omitempty"`
	Title          *string              `json:"title,omitempty"`
	Description    *string              `json:"description,omitempty"`
	Tags           []string             `json:"-"`
	HasTags        bool                 `json:"-"`
	AuthorName     *string              `json:"author_name,omitempty"`
	Cover          *string              `json:"cover,omitempty"`
	Status         *string              `json:"status,omitempty"`
	ReviewNote     *string              `json:"review_note,omitempty"`
	Content        *string              `json:"content,omitempty"`
	Chapters       []ShareChapter       `json:"chapters,omitempty"`
	HasChapters    bool                 `json:"-"`
	CollectionMeta *ShareCollectionMeta `json:"collection_meta,omitempty"`
}

type UpdateOwnedShareInput struct {
	Kind               *string              `json:"kind,omitempty"`
	Title              *string              `json:"title,omitempty"`
	Author             *string              `json:"author,omitempty"`
	Cover              *string              `json:"cover,omitempty"`
	Description        *string              `json:"description,omitempty"`
	Tags               []string             `json:"tags,omitempty"`
	HasTags            bool                 `json:"-"`
	Content            *string              `json:"content,omitempty"`
	Chapters           []ShareChapter       `json:"chapters,omitempty"`
	HasChapters        bool                 `json:"-"`
	CollectionMeta     *ShareCollectionMeta `json:"collection_meta,omitempty"`
	SourceCollectionID string               `json:"source_collection_id,omitempty"`
	SourceBookID       string               `json:"source_book_id,omitempty"`
	SourceDocID        string               `json:"source_doc_id,omitempty"`
}

type HolosPanel struct {
	ID          string             `json:"id"`
	Title       string             `json:"title"`
	Description string             `json:"description,omitempty"`
	Items       []HolosPanelItem   `json:"items"`
	Actions     []HolosPanelAction `json:"actions"`
}

type ShareStats struct {
	Total    int
	Pending  int
	Approved int
	Rejected int
}

type Manager struct {
	store    *db.Store
	cfg      *config.Config
	kbMgr    *kb.Manager
	authSvc  *auth.Service
	objStore storage.Store
	publish  func(string, any)
	onChange func()
	mu       sync.RWMutex
}

func (m *Manager) SetObjectStore(st storage.Store) {
	if m == nil {
		return
	}
	m.objStore = st
}

func (m *Manager) useOSS() bool {
	return m != nil && m.objStore != nil && m.objStore.Enabled()
}

func (m *Manager) shareObjKey(shareID string, rel ...string) string {
	parts := append([]string{"shares", sanitizeSingleSegment(shareID)}, rel...)
	return m.objStore.Key(parts...)
}

func (m *Manager) writeShareFile(shareID, relPath string, data []byte, contentType string) error {
	if m.useOSS() {
		return m.objStore.Put(context.Background(), m.shareObjKey(shareID, relPath), data, contentType)
	}
	full := filepath.Join(m.itemDir(shareID), filepath.FromSlash(relPath))
	if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
		return err
	}
	return os.WriteFile(full, data, 0o644)
}

func (m *Manager) readShareFile(shareID, relPath string) ([]byte, string, error) {
	if m.useOSS() {
		data, ct, err := m.objStore.Get(context.Background(), m.shareObjKey(shareID, relPath))
		if err != nil {
			return nil, "", ErrNotFound
		}
		return data, ct, nil
	}
	full := filepath.Join(m.itemDir(shareID), filepath.FromSlash(relPath))
	b, err := os.ReadFile(full)
	if err != nil {
		return nil, "", ErrNotFound
	}
	return b, storage.DetectContentType(relPath, b), nil
}

func (m *Manager) deleteShareStorage(shareID string) {
	_, _ = m.store.DB.Exec(`DELETE FROM share_asset_refs WHERE share_id = ?`, shareID)
	if m.useOSS() {
		_, _, _ = m.objStore.DeletePrefix(context.Background(), m.shareObjKey(shareID)+"/")
		return
	}
	_ = os.RemoveAll(m.itemDir(shareID))
}

func (m *Manager) sumShareAssetsBytes(shareID string) int64 {
	if m.useOSS() {
		return m.objStore.SumBytesCached(context.Background(), m.shareObjKey(shareID, "assets")+"/")
	}
	return sumDirBytes(filepath.Join(m.itemDir(shareID), "assets"))
}

func (m *Manager) listShareAssetNames(shareID string) []string {
	seen := map[string]bool{}
	out := make([]string, 0)
	if rows, err := m.store.DB.Query(`SELECT asset_name FROM share_asset_refs WHERE share_id = ?`, shareID); err == nil {
		for rows.Next() {
			var n string
			if rows.Scan(&n) == nil && n != "" && !seen[n] {
				seen[n] = true
				out = append(out, n)
			}
		}
		_ = rows.Close()
	}
	if m.useOSS() {
		prefix := m.shareObjKey(shareID, "assets") + "/"
		if objs, err := m.objStore.List(context.Background(), prefix); err == nil {
			for _, o := range objs {
				name := strings.TrimPrefix(o.Key, prefix)
				if name != "" && !strings.Contains(name, "/") && !storage.IsDirMarker(name) && !seen[name] {
					seen[name] = true
					out = append(out, name)
				}
			}
		}
	} else {
		if entries, err := os.ReadDir(filepath.Join(m.itemDir(shareID), "assets")); err == nil {
			for _, ent := range entries {
				if !ent.IsDir() && !seen[ent.Name()] {
					seen[ent.Name()] = true
					out = append(out, ent.Name())
				}
			}
		}
	}
	return out
}

func (m *Manager) ReadAssetBytes(id, viewerID, assetName string) ([]byte, string, error) {
	if _, err := m.GetItem(id, viewerID, false); err != nil {
		return nil, "", err
	}
	return m.readAssetBytesInternal(id, assetName)
}

func (m *Manager) readAssetBytesInternal(id, assetName string) ([]byte, string, error) {
	clean := sanitizeFilename(assetName)
	// First check true vault mapping in share_asset_refs (zero blob duplication!)
	var ownerID, scope, relPath string
	if err := m.store.DB.QueryRow(`
		SELECT owner_id, scope, rel_path FROM share_asset_refs WHERE share_id = ? AND asset_name = ?
	`, id, clean).Scan(&ownerID, &scope, &relPath); err == nil && relPath != "" {
		if m.useOSS() {
			var key string
			if ownerID == "" {
				key = m.objStore.Key("artifacts", relPath)
			} else {
				key = m.objStore.Key("users", ownerID, scope, relPath)
			}
			if data, ct, gErr := m.objStore.Get(context.Background(), key); gErr == nil {
				return data, ct, nil
			}
		} else {
			var fp string
			if ownerID == "" {
				fp = filepath.Join(m.cfg.Snapshot().ArtifactsDir, filepath.FromSlash(relPath))
			} else {
				_, upDir, artDir := m.cfg.UserDirs(ownerID)
				if scope == "uploads" {
					fp = filepath.Join(upDir, filepath.FromSlash(relPath))
				} else {
					fp = filepath.Join(artDir, filepath.FromSlash(relPath))
				}
			}
			if b, rErr := os.ReadFile(fp); rErr == nil {
				return b, storage.DetectContentType(clean, b), nil
			}
		}
	}
	// Fallback to own share asset object (migrated legacy or standalone share asset)
	return m.readShareFile(id, "assets/"+clean)
}

func (m *Manager) ReadImageBytes(id, viewerID string) ([]byte, string, *ShareItem, error) {
	item, err := m.GetItem(id, viewerID, false)
	if err != nil {
		return nil, "", nil, err
	}
	if item.Kind != KindImage {
		return nil, "", nil, fmt.Errorf("%w: not an image item", ErrInvalid)
	}
	ext := item.FileExt
	if ext == "" {
		ext = ".png"
	}
	b, ct, err := m.readShareFile(item.ID, "image"+ext)
	if err != nil {
		return nil, "", nil, err
	}
	if item.MimeType != "" {
		ct = item.MimeType
	}
	return b, ct, item, nil
}

func NewManager(store *db.Store, cfg *config.Config, kbMgr *kb.Manager, authSvc *auth.Service, publish func(string, any)) *Manager {
	return &Manager{
		store:   store,
		cfg:     cfg,
		kbMgr:   kbMgr,
		authSvc: authSvc,
		publish: publish,
	}
}

func countItemChars(item *ShareItem) int64 {
	if item == nil {
		return 0
	}
	switch item.Kind {
	case KindDoc:
		return int64(utf8.RuneCountInString(item.Content))
	case KindBook:
		if item.BookMeta == nil {
			return 0
		}
		var total int64
		for _, ch := range item.BookMeta.Chapters {
			if n := int64(utf8.RuneCountInString(ch.Content)); n > 0 {
				total += n
			} else if ch.WordCount > 0 {
				total += int64(ch.WordCount)
			}
		}
		return total
	case KindCollection:
		if item.CollectionMeta == nil {
			return 0
		}
		var total int64
		for _, b := range item.CollectionMeta.Books {
			for _, ch := range b.Chapters {
				if n := int64(utf8.RuneCountInString(ch.Content)); n > 0 {
					total += n
				} else if ch.WordCount > 0 {
					total += int64(ch.WordCount)
				}
			}
		}
		for _, d := range item.CollectionMeta.Docs {
			if n := int64(utf8.RuneCountInString(d.Content)); n > 0 {
				total += n
			} else if d.WordCount > 0 {
				total += int64(d.WordCount)
			}
		}
		return total
	default:
		return 0
	}
}

func (m *Manager) recordApprovedContribution(item *ShareItem) {
	if m == nil || m.authSvc == nil || item == nil || item.Status != StatusApproved || item.AuthorID == "" {
		return
	}
	if (item.Kind == KindDoc && item.Content == "") || (item.Kind == KindBook && item.BookMeta == nil) || (item.Kind == KindCollection && item.CollectionMeta == nil) {
		m.loadItemPayload(item)
	}
	_ = m.authSvc.RecordApprovedShare(item.AuthorID, item.ID, item.Kind, countItemChars(item))
}

var (
	mdFenceRe      = regexp.MustCompile("(?s)```.*?```|~~~.*?~~~|`[^`\n]+`")
	mdImageRefRe   = regexp.MustCompile(`!\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)`)
	htmlImageRefRe = regexp.MustCompile(`(?i)<img[^>]+src=["']([^"']+)["']`)
)

func isPlaceholderCoverURL(u string) bool {
	parsed, err := url.Parse(strings.TrimSpace(u))
	if err != nil {
		return false
	}
	host := strings.ToLower(parsed.Hostname())
	return host == "example.com" || host == "example.org" || host == "example.net" || host == "localhost" || host == "127.0.0.1"
}

func looksLikeImageCover(raw string) bool {
	v := strings.TrimSpace(raw)
	if v == "" || isPlaceholderCoverURL(v) {
		return false
	}
	low := strings.ToLower(v)
	if strings.HasPrefix(low, "http://") || strings.HasPrefix(low, "https://") || strings.HasPrefix(low, "data:image/") {
		return true
	}
	if strings.HasPrefix(v, "/") && !strings.HasPrefix(v, "//") {
		return true
	}
	return false
}

func extractFirstImageURLFromMarkdown(content string) string {
	stripped := mdFenceRe.ReplaceAllString(content, "\n")
	candidates := make([]string, 0, 4)
	for _, m := range mdImageRefRe.FindAllStringSubmatch(stripped, 4) {
		if len(m) == 2 {
			candidates = append(candidates, m[1])
		}
	}
	for _, m := range htmlImageRefRe.FindAllStringSubmatch(stripped, 4) {
		if len(m) == 2 {
			candidates = append(candidates, m[1])
		}
	}
	for _, c := range candidates {
		u := strings.TrimSpace(c)
		if !looksLikeImageCover(u) {
			continue
		}
		if _, err := kb.SanitizeCoverValue(u, ""); err == nil {
			return u
		}
	}
	return ""
}

// SyncAllApprovedContributions backfills all approved shared items into user membership contribution records
// and ensures existing shared docs/books with embedded images expose full-bleed cover URLs.
func (m *Manager) SyncAllApprovedContributions() {
	if m == nil || m.store == nil {
		return
	}
	rows, err := m.store.DB.Query(`SELECT id FROM share_items`)
	if err != nil {
		return
	}
	var ids []string
	for rows.Next() {
		var id string
		if rows.Scan(&id) == nil && id != "" {
			ids = append(ids, id)
		}
	}
	_ = rows.Close()
	for _, id := range ids {
		if item, err := m.getRaw(id); err == nil && item != nil {
			if item.Status == StatusApproved && m.authSvc != nil {
				m.recordApprovedContribution(item)
			}
			if (item.Kind == KindDoc || item.Kind == KindBook) && (!looksLikeImageCover(item.Cover) || isPlaceholderCoverURL(item.Cover) || (item.Kind == KindDoc && strings.HasPrefix(strings.ToLower(item.Cover), "https://"))) {
				m.loadItemPayload(item)
				var detected string
				if item.Kind == KindDoc {
					detected = extractFirstImageURLFromMarkdown(item.Content)
				} else if item.Kind == KindBook && item.BookMeta != nil {
					for _, ch := range item.BookMeta.Chapters {
						if img := extractFirstImageURLFromMarkdown(ch.Content); img != "" {
							detected = img
							break
						}
					}
				}
				if detected != item.Cover && (detected != "" || isPlaceholderCoverURL(item.Cover)) {
					_, _ = m.store.DB.Exec(`UPDATE share_items SET cover = ? WHERE id = ?`, detected, item.ID)
				}
			}
		}
	}
}

func (m *Manager) SetOnChange(fn func()) {
	m.mu.Lock()
	m.onChange = fn
	m.mu.Unlock()
}

func (m *Manager) notifyChanged(action, itemID, ownerID, status string, public bool) {
	if m.publish != nil {
		m.publish("share_updated", map[string]any{
			"action":   action,
			"item_id":  itemID,
			"owner_id": ownerID,
			"status":   status,
			"public":   public,
		})
	}
	m.mu.RLock()
	fn := m.onChange
	m.mu.RUnlock()
	if fn != nil {
		fn()
	}
}

func (m *Manager) VerifyShareAPIToken(presented string) bool {
	presented = strings.TrimSpace(presented)
	if presented == "" {
		return false
	}
	expected := strings.TrimSpace(m.cfg.Snapshot().ShareAPIToken)
	if expected == "" && m.store != nil {
		var saved string
		_ = m.store.DB.QueryRow(`SELECT value FROM meta WHERE key = 'share_api_token'`).Scan(&saved)
		expected = strings.TrimSpace(saved)
	}
	if expected == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(presented), []byte(expected)) == 1
}

func (m *Manager) EnsureShareAPIToken() string {
	tok := strings.TrimSpace(m.cfg.Snapshot().ShareAPIToken)
	if tok != "" {
		return tok
	}
	if m.store == nil {
		return ""
	}
	var saved string
	_ = m.store.DB.QueryRow(`SELECT value FROM meta WHERE key = 'share_api_token'`).Scan(&saved)
	if strings.TrimSpace(saved) != "" {
		return strings.TrimSpace(saved)
	}
	b := make([]byte, 24)
	_, _ = rand.Read(b)
	tok = "lgs_api_" + hex.EncodeToString(b)
	_, _ = m.store.DB.Exec(`
		INSERT INTO meta (key, value) VALUES ('share_api_token', ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value
	`, tok)
	return tok
}

func (m *Manager) itemDir(id string) string {
	return filepath.Join(m.cfg.Snapshot().SharesDir, sanitizeSingleSegment(id))
}

func sanitizeSingleSegment(raw string) string {
	s := strings.TrimSpace(strings.ReplaceAll(raw, "\\", "/"))
	s = filepath.Base(s)
	s = strings.ReplaceAll(s, "..", "")
	s = regexp.MustCompile(`[^a-zA-Z0-9._-]+`).ReplaceAllString(s, "_")
	s = strings.Trim(s, "._")
	if s == "" {
		return "item"
	}
	return s
}

func sanitizeFilename(name string) string {
	base := filepath.Base(strings.ReplaceAll(strings.TrimSpace(name), "\\", "/"))
	base = regexp.MustCompile(`[<>:"/|?*]+`).ReplaceAllString(base, "_")
	base = strings.Trim(base, ". ")
	if base == "" {
		return "file"
	}
	return base
}

var artifactURLRe = regexp.MustCompile(`/artifacts/([^/\s\)"'<>]+)/([^/\s\)"'<>?]+)`)
var shareAssetURLRe = regexp.MustCompile(`/api/share/items/([a-zA-Z0-9_-]+)/assets/([^/\s\)"'<>?]+)`)

func allowedImageExt(ext string) (string, bool) {
	switch strings.ToLower(ext) {
	case ".png":
		return "image/png", true
	case ".jpg", ".jpeg":
		return "image/jpeg", true
	case ".gif":
		return "image/gif", true
	case ".webp":
		return "image/webp", true
	case ".svg":
		return "image/svg+xml", true
	case ".bmp":
		return "image/bmp", true
	default:
		return "", false
	}
}

func extFromMime(mime string) string {
	low := strings.ToLower(strings.TrimSpace(strings.Split(mime, ";")[0]))
	switch low {
	case "image/png":
		return ".png"
	case "image/jpeg", "image/jpg":
		return ".jpg"
	case "image/gif":
		return ".gif"
	case "image/webp":
		return ".webp"
	case "image/svg+xml":
		return ".svg"
	case "image/bmp":
		return ".bmp"
	default:
		return ""
	}
}

// snapshotArtifacts maps any /artifacts/... images owned by the publisher into share_asset_refs
// so shared items act as lightweight references to the author's vault without duplicating blobs.
func (m *Manager) snapshotArtifacts(shareID, authorID, content string, copied map[string]string, runningBytes *int64) (string, error) {
	snap := m.cfg.Snapshot()
	matches := artifactURLRe.FindAllStringSubmatch(content, -1)
	rewritten := content

	for _, match := range matches {
		if len(match) != 3 {
			continue
		}
		fullMatch := match[0]
		if existing, ok := copied[fullMatch]; ok {
			rewritten = strings.ReplaceAll(rewritten, fullMatch, existing)
			continue
		}
		artOwner := sanitizeSingleSegment(match[1])
		// Only allow mapping files belonging to the share author.
		if authorID != "" && artOwner != authorID {
			continue
		}
		rawName, _ := url.PathUnescape(match[2])
		cleanName := sanitizeFilename(rawName)
		if m.authSvc != nil && m.authSvc.LockManager() != nil && authorID != "" {
			if m.authSvc.LockManager().IsVaultPathProtected(authorID, "artifacts", cleanName) ||
				m.authSvc.LockManager().IsVaultPathProtected(authorID, "artifacts", strings.TrimLeft(rawName, "/")) {
				return "", locks.ErrShareLockedForbidden
			}
		}

		var exists bool
		var objSize int64
		if m.useOSS() {
			var srcKey string
			if artOwner == "" {
				srcKey = m.objStore.Key("artifacts", cleanName)
			} else {
				srcKey = m.objStore.Key("users", artOwner, "artifacts", cleanName)
			}
			if info, hErr := m.objStore.Head(context.Background(), srcKey); hErr == nil {
				exists = true
				objSize = info.Size
			}
		} else {
			var srcPath string
			if artOwner == "" {
				srcPath = filepath.Join(snap.ArtifactsDir, cleanName)
			} else {
				_, _, userArtDir := m.cfg.UserDirs(artOwner)
				srcPath = filepath.Join(userArtDir, cleanName)
			}
			if info, sErr := os.Stat(srcPath); sErr == nil && !info.IsDir() {
				exists = true
				objSize = info.Size()
			}
		}
		if !exists {
			continue
		}
		if *runningBytes+objSize > MaxShareBytes {
			return "", ErrTooLarge
		}
		dstName := cleanName
		// Record lightweight mapping in share_asset_refs instead of duplicating blobs in OSS/disk!
		_, _ = m.store.DB.Exec(`
			INSERT INTO share_asset_refs (share_id, asset_name, owner_id, scope, rel_path)
			VALUES (?, ?, ?, 'artifacts', ?)
			ON CONFLICT(share_id, asset_name) DO UPDATE SET
				owner_id = excluded.owner_id,
				scope = excluded.scope,
				rel_path = excluded.rel_path
		`, shareID, dstName, artOwner, cleanName)
		targetURL := fmt.Sprintf("/api/share/items/%s/assets/%s", shareID, url.PathEscape(dstName))
		copied[fullMatch] = targetURL
		rewritten = strings.ReplaceAll(rewritten, fullMatch, targetURL)
	}
	return rewritten, nil
}

func (m *Manager) insertRow(item *ShareItem) error {
	tagsJSON, _ := json.Marshal(item.Tags)
	_, err := m.store.DB.Exec(`
		INSERT INTO share_items (
			id, kind, title, description, tags_json, author_id, author_name,
			status, reject_reason, reviewer_id, reviewer_name, reviewed_at, size_bytes, mime_type,
			file_ext, book_count, chapter_count, cover, source_collection_id, source_book_id, source_doc_id, download_count,
			created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		item.ID, item.Kind, item.Title, item.Description, string(tagsJSON), item.AuthorID, item.AuthorName,
		item.Status, item.ReviewNote, "", item.ReviewedBy, item.ReviewedAt, item.SizeBytes, item.MimeType,
		item.FileExt, item.BookCount, item.ChapterCount, item.Cover, item.SourceCollectionID, item.SourceBookID, item.SourceDocID, item.Downloads,
		item.CreatedAt, item.UpdatedAt,
	)
	return err
}

func (m *Manager) CreateImage(authorID, authorName, title, description string, tags []string, filename, mimeType string, raw []byte) (*ShareItem, error) {
	return m.CreateImageWithOptions(authorID, authorName, title, description, tags, filename, mimeType, raw, CreateOptions{})
}

func (m *Manager) CreateImageWithOptions(authorID, authorName, title, description string, tags []string, filename, mimeType string, raw []byte, opts CreateOptions) (*ShareItem, error) {
	if opts.SourceVaultPath != "" && m.authSvc != nil && m.authSvc.LockManager() != nil {
		scope := strings.TrimSpace(opts.SourceVaultScope)
		if scope == "" {
			scope = "uploads"
		}
		if m.authSvc.LockManager().IsVaultPathProtected(authorID, scope, opts.SourceVaultPath) {
			return nil, locks.ErrShareLockedForbidden
		}
	}
	if int64(len(raw)) == 0 {
		return nil, fmt.Errorf("%w: empty image", ErrInvalid)
	}
	if int64(len(raw)) > MaxShareBytes {
		return nil, ErrTooLarge
	}

	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(filename)))
	detectedMime, ok := allowedImageExt(ext)
	if !ok {
		if mimeType == "" {
			mimeType = http.DetectContentType(raw)
		}
		ext = extFromMime(mimeType)
		detectedMime, ok = allowedImageExt(ext)
	}
	if !ok {
		// Allow inline SVG detection when uploaded without extension
		trim := strings.TrimSpace(string(raw[:min(256, len(raw))]))
		if strings.Contains(strings.ToLower(trim), "<svg") {
			ext = ".svg"
			detectedMime = "image/svg+xml"
			ok = true
		}
	}
	if !ok {
		return nil, fmt.Errorf("%w: unsupported image format (only png/jpg/gif/webp/svg/bmp allowed)", ErrInvalid)
	}

	cleanTitle := strings.TrimSpace(title)
	if cleanTitle == "" {
		cleanTitle = strings.TrimSuffix(sanitizeFilename(filename), filepath.Ext(filename))
	}
	if cleanTitle == "" {
		cleanTitle = "共享图像"
	}

	id := "shr_" + strings.ReplaceAll(uuid.NewString(), "-", "")[:16]
	if err := m.writeShareFile(id, "image"+ext, raw, detectedMime); err != nil {
		m.deleteShareStorage(id)
		return nil, err
	}

	now := time.Now().Format(time.RFC3339)
	status := StatusPending
	reviewedBy := ""
	reviewedAt := ""
	if opts.AutoApprove {
		status = StatusApproved
		reviewedBy = strings.TrimSpace(opts.ReviewerName)
		if reviewedBy == "" {
			reviewedBy = "API 直传免审"
		}
		reviewedAt = now
	}
	item := &ShareItem{
		ID:          id,
		Kind:        KindImage,
		Title:       cleanTitle,
		Description: strings.TrimSpace(description),
		Tags:        normalizeTags(tags),
		AuthorID:    authorID,
		AuthorName:  normalizeAuthor(authorName),
		Status:      status,
		ReviewedBy:  reviewedBy,
		ReviewedAt:  reviewedAt,
		SizeBytes:   int64(len(raw)),
		MimeType:    detectedMime,
		FileExt:     ext,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := m.insertRow(item); err != nil {
		m.deleteShareStorage(id)
		return nil, err
	}
	m.recordApprovedContribution(item)
	m.attachPublisherName(item)
	m.notifyChanged("create", item.ID, item.AuthorID, item.Status, status == StatusApproved)
	return item, nil
}

func (m *Manager) CreateDoc(authorID, authorName string, in CreateDocInput) (*ShareItem, error) {
	return m.CreateDocWithOptions(authorID, authorName, in, CreateOptions{})
}

func (m *Manager) CreateDocWithOptions(authorID, authorName string, in CreateDocInput, opts CreateOptions) (*ShareItem, error) {
	if opts.SourceVaultPath != "" && m.authSvc != nil && m.authSvc.LockManager() != nil {
		scope := strings.TrimSpace(opts.SourceVaultScope)
		if scope == "" {
			scope = "uploads"
		}
		if m.authSvc.LockManager().IsVaultPathProtected(authorID, scope, opts.SourceVaultPath) {
			return nil, locks.ErrShareLockedForbidden
		}
	}
	if in.SourceDocID != "" && m.kbMgr != nil {
		if protected, _ := m.kbMgr.IsDocShareProtected(authorID, in.SourceDocID); protected {
			return nil, locks.ErrShareLockedForbidden
		}
	}
	title := strings.TrimSpace(in.Title)
	content := in.Content
	tags := normalizeTags(in.Tags)

	if in.SourceDocID != "" && strings.TrimSpace(content) == "" {
		doc, err := m.kbMgr.GetActiveFor(authorID, in.SourceDocID)
		if err != nil {
			return nil, err
		}
		if title == "" {
			title = doc.Title
		}
		content = doc.Content
		if len(tags) == 0 {
			tags = normalizeTags(doc.Tags)
		}
	}
	if strings.TrimSpace(content) == "" {
		return nil, fmt.Errorf("%w: document content cannot be empty", ErrInvalid)
	}
	if title == "" {
		title = inferMarkdownTitle(content, "共享文档")
	}
	if int64(len(content)) > MaxShareBytes {
		return nil, ErrTooLarge
	}

	id := "shr_" + strings.ReplaceAll(uuid.NewString(), "-", "")[:16]
	totalBytes := int64(len(content))
	copied := map[string]string{}
	rewritten, err := m.snapshotArtifacts(id, authorID, content, copied, &totalBytes)
	if err != nil {
		m.deleteShareStorage(id)
		return nil, err
	}
	totalBytes = int64(len(rewritten)) + m.sumShareAssetsBytes(id)
	if totalBytes > MaxShareBytes {
		m.deleteShareStorage(id)
		return nil, ErrTooLarge
	}

	if err := m.writeShareFile(id, "content.md", []byte(rewritten), "text/markdown; charset=utf-8"); err != nil {
		m.deleteShareStorage(id)
		return nil, err
	}

	cover := strings.TrimSpace(in.Cover)
	if cover != "" {
		if cleanCover, cErr := kb.SanitizeCoverValue(cover, ""); cErr == nil {
			cover = cleanCover
		} else {
			cover = ""
		}
	}
	if !looksLikeImageCover(cover) {
		if extracted := extractFirstImageURLFromMarkdown(rewritten); extracted != "" {
			cover = extracted
		}
	}

	now := time.Now().Format(time.RFC3339)
	status := StatusPending
	reviewedBy := ""
	reviewedAt := ""
	if opts.AutoApprove {
		status = StatusApproved
		reviewedBy = strings.TrimSpace(opts.ReviewerName)
		if reviewedBy == "" {
			reviewedBy = "API 直传免审"
		}
		reviewedAt = now
	}
	item := &ShareItem{
		ID:          id,
		Kind:        KindDoc,
		Title:       title,
		Description: strings.TrimSpace(in.Description),
		Tags:        tags,
		AuthorID:    authorID,
		AuthorName:  normalizeAuthor(authorName),
		Status:      status,
		ReviewedBy:  reviewedBy,
		ReviewedAt:  reviewedAt,
		SizeBytes:   totalBytes,
		MimeType:    "text/markdown; charset=utf-8",
		FileExt:     ".md",
		Cover:       cover,
		SourceDocID: strings.TrimSpace(in.SourceDocID),
		CreatedAt:   now,
		UpdatedAt:   now,
		Content:     rewritten,
	}
	if err := m.insertRow(item); err != nil {
		m.deleteShareStorage(id)
		return nil, err
	}
	m.recordApprovedContribution(item)
	m.attachPublisherName(item)
	m.notifyChanged("create", item.ID, item.AuthorID, item.Status, status == StatusApproved)
	return item, nil
}

func (m *Manager) CreateBook(authorID, authorName string, in CreateBookInput) (*ShareItem, error) {
	return m.CreateBookWithOptions(authorID, authorName, in, CreateOptions{})
}

func (m *Manager) CreateBookWithOptions(authorID, authorName string, in CreateBookInput, opts CreateOptions) (*ShareItem, error) {
	if in.SourceBookID != "" && m.kbMgr != nil {
		if protected, _ := m.kbMgr.IsBookShareProtected(authorID, in.SourceBookID); protected {
			return nil, locks.ErrShareLockedForbidden
		}
	}
	title := strings.TrimSpace(in.Title)
	bookAuthor := strings.TrimSpace(in.Author)
	cover := strings.TrimSpace(in.Cover)
	desc := strings.TrimSpace(in.Description)
	tags := normalizeTags(in.Tags)
	chapters := in.Chapters

	if in.SourceBookID != "" && len(chapters) == 0 {
		book, docs, err := m.kbMgr.GetActiveBookDocsOrdered(authorID, in.SourceBookID)
		if err != nil {
			return nil, err
		}
		if title == "" {
			title = book.Title
		}
		if bookAuthor == "" {
			bookAuthor = book.Author
		}
		if cover == "" {
			cover = book.Cover
		}
		if desc == "" {
			desc = book.Description
		}
		if len(tags) == 0 {
			tags = normalizeTags(book.Tags)
		}
		for _, d := range docs {
			chapters = append(chapters, ShareChapter{
				Title:     d.Title,
				GroupName: d.GroupName,
				Path:      d.Path,
				Content:   d.Content,
				Tags:      d.Tags,
				WordCount: d.WordCount,
			})
		}
	}

	if title == "" {
		return nil, fmt.Errorf("%w: book title is required", ErrInvalid)
	}
	if len(chapters) == 0 {
		return nil, fmt.Errorf("%w: book must contain at least one chapter", ErrInvalid)
	}
	if bookAuthor == "" {
		bookAuthor = normalizeAuthor(authorName)
	}
	cleanCover, cErr := kb.SanitizeCoverValue(cover, "")
	if cErr != nil {
		return nil, fmt.Errorf("%w: %v", ErrInvalid, cErr)
	}
	cover = cleanCover

	id := "shr_" + strings.ReplaceAll(uuid.NewString(), "-", "")[:16]
	var runningBytes int64
	copied := map[string]string{}
	outChapters := make([]ShareChapter, 0, len(chapters))
	for idx, ch := range chapters {
		chTitle := strings.TrimSpace(ch.Title)
		if chTitle == "" {
			chTitle = inferMarkdownTitle(ch.Content, fmt.Sprintf("第 %d 章", idx+1))
		}
		runningBytes += int64(len(ch.Content))
		if runningBytes > MaxShareBytes {
			m.deleteShareStorage(id)
			return nil, ErrTooLarge
		}
		rewritten, err := m.snapshotArtifacts(id, authorID, ch.Content, copied, &runningBytes)
		if err != nil {
			m.deleteShareStorage(id)
			return nil, err
		}
		wc := ch.WordCount
		if wc <= 0 {
			wc = utf8.RuneCountInString(rewritten)
		}
		outChapters = append(outChapters, ShareChapter{
			Title:     chTitle,
			GroupName: strings.TrimSpace(ch.GroupName),
			Path:      strings.TrimSpace(ch.Path),
			Content:   rewritten,
			Tags:      normalizeTags(ch.Tags),
			WordCount: wc,
		})
	}
	if !looksLikeImageCover(cover) {
		for _, ch := range outChapters {
			if img := extractFirstImageURLFromMarkdown(ch.Content); img != "" {
				cover = img
				break
			}
		}
	}

	meta := ShareBookMeta{
		Cover:    cover,
		Author:   bookAuthor,
		Tags:     tags,
		Chapters: outChapters,
	}
	metaJSON, err := json.Marshal(meta)
	if err != nil {
		m.deleteShareStorage(id)
		return nil, err
	}
	totalBytes := int64(len(metaJSON)) + m.sumShareAssetsBytes(id)
	if totalBytes > MaxShareBytes {
		m.deleteShareStorage(id)
		return nil, ErrTooLarge
	}

	if err := m.writeShareFile(id, "book.json", metaJSON, "application/json; charset=utf-8"); err != nil {
		m.deleteShareStorage(id)
		return nil, err
	}

	now := time.Now().Format(time.RFC3339)
	status := StatusPending
	reviewedBy := ""
	reviewedAt := ""
	if opts.AutoApprove {
		status = StatusApproved
		reviewedBy = strings.TrimSpace(opts.ReviewerName)
		if reviewedBy == "" {
			reviewedBy = "API 直传免审"
		}
		reviewedAt = now
	}
	item := &ShareItem{
		ID:            id,
		Kind:          KindBook,
		Title:         title,
		Description:   desc,
		Tags:          tags,
		AuthorID:      authorID,
		AuthorName:    normalizeAuthor(bookAuthor),
		PublisherName: normalizeAuthor(authorName),
		Status:        status,
		ReviewedBy:    reviewedBy,
		ReviewedAt:    reviewedAt,
		SizeBytes:     totalBytes,
		MimeType:      "application/zip",
		FileExt:       ".zip",
		ChapterCount:  len(outChapters),
		Cover:         cover,
		SourceBookID:  strings.TrimSpace(in.SourceBookID),
		CreatedAt:     now,
		UpdatedAt:     now,
		BookMeta:      &meta,
	}
	if err := m.insertRow(item); err != nil {
		m.deleteShareStorage(id)
		return nil, err
	}
	m.recordApprovedContribution(item)
	m.attachPublisherName(item)
	m.notifyChanged("create", item.ID, item.AuthorID, item.Status, status == StatusApproved)
	return item, nil
}

func (m *Manager) ListItems(f ListFilter) ([]ShareItem, error) {
	limit := f.Limit
	if limit <= 0 || limit > 200 {
		limit = 80
	}

	conds := []string{"1=1"}
	args := []any{}

	if f.MineOnly {
		if f.ViewerID == "" {
			return []ShareItem{}, nil
		}
		conds = append(conds, "author_id = ?")
		args = append(args, f.ViewerID)
		if f.Status != "" {
			conds = append(conds, "status = ?")
			args = append(args, f.Status)
		}
	} else {
		conds = append(conds, "status = ?")
		args = append(args, StatusApproved)
	}

	if f.Kind != "" && f.Kind != "all" {
		conds = append(conds, "kind = ?")
		args = append(args, f.Kind)
	}

	if q := strings.TrimSpace(f.Query); q != "" {
		like := "%" + q + "%"
		conds = append(conds, "(title LIKE ? OR description LIKE ? OR tags_json LIKE ? OR author_name LIKE ? OR author_id IN (SELECT id FROM users WHERE display_name LIKE ? OR username LIKE ?))")
		args = append(args, like, like, like, like, like, like)
	}

	orderBy := "created_at DESC"
	switch strings.ToLower(strings.TrimSpace(f.Sort)) {
	case "views", "view":
		orderBy = "COALESCE(view_count, 0) DESC, created_at DESC"
	case "downloads", "download":
		orderBy = "COALESCE(download_count, 0) DESC, created_at DESC"
	case "shares", "share":
		orderBy = "COALESCE(share_count, 0) DESC, created_at DESC"
	case "likes", "like":
		orderBy = "COALESCE(like_count, 0) DESC, created_at DESC"
	case "time", "latest", "newest", "":
		orderBy = "created_at DESC"
	}

	args = append(args, limit)
	query := fmt.Sprintf(`
		SELECT id, kind, title, description, tags_json, author_id, author_name,
		       status, reject_reason, reviewer_name, reviewed_at, size_bytes, mime_type,
		       file_ext, COALESCE(book_count, 0), chapter_count, cover, COALESCE(source_collection_id, ''), source_book_id, source_doc_id,
		       COALESCE(view_count, 0), download_count, COALESCE(share_count, 0), COALESCE(like_count, 0),
		       created_at, updated_at
		FROM share_items
		WHERE %s
		ORDER BY %s
		LIMIT ?`, strings.Join(conds, " AND "), orderBy)

	rows, err := m.store.DB.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]ShareItem, 0, 16)
	for rows.Next() {
		item, err := scanShareItem(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	m.attachCommentCounts(out)
	m.attachPublisherNames(out)
	m.attachLikedByMe(out, f.ViewerID)
	return out, nil
}

func (m *Manager) getRaw(id string) (*ShareItem, error) {
	row := m.store.DB.QueryRow(`
		SELECT id, kind, title, description, tags_json, author_id, author_name,
		       status, reject_reason, reviewer_name, reviewed_at, size_bytes, mime_type,
		       file_ext, COALESCE(book_count, 0), chapter_count, cover, COALESCE(source_collection_id, ''), source_book_id, source_doc_id,
		       COALESCE(view_count, 0), download_count, COALESCE(share_count, 0), COALESCE(like_count, 0),
		       created_at, updated_at
		FROM share_items WHERE id = ?`, strings.TrimSpace(id))
	item, err := scanShareItem(row)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return item, nil
}

func (m *Manager) loadItemPayload(item *ShareItem) {
	if item == nil {
		return
	}
	switch item.Kind {
	case KindDoc:
		b, _, err := m.readShareFile(item.ID, "content.md")
		if err == nil {
			item.Content = string(b)
		}
	case KindBook:
		b, _, err := m.readShareFile(item.ID, "book.json")
		if err == nil {
			var meta ShareBookMeta
			if json.Unmarshal(b, &meta) == nil {
				item.BookMeta = &meta
			}
		}
	case KindCollection:
		b, _, err := m.readShareFile(item.ID, "collection.json")
		if err == nil {
			var meta ShareCollectionMeta
			if json.Unmarshal(b, &meta) == nil {
				item.CollectionMeta = &meta
			}
		}
	}
}

func (m *Manager) GetItem(id, viewerID string, includePayload bool) (*ShareItem, error) {
	item, err := m.getRaw(id)
	if err != nil {
		return nil, err
	}
	if item.Status != StatusApproved && (viewerID == "" || item.AuthorID != viewerID) {
		return nil, ErrForbidden
	}
	if includePayload {
		m.loadItemPayload(item)
	}
	m.attachCommentCount(item)
	m.attachPublisherName(item)
	m.attachLikedByMeOne(item, viewerID)
	return item, nil
}

func (m *Manager) GetHolosItemDetail(id string) (*ShareItem, error) {
	item, err := m.getRaw(id)
	if err != nil {
		return nil, err
	}
	m.loadItemPayload(item)
	m.attachCommentCount(item)
	m.attachPublisherName(item)
	return item, nil
}

func (m *Manager) ListAllItemsForHolos(kind, status, q string, limit int) ([]ShareItem, error) {
	if limit <= 0 || limit > 200 {
		limit = 80
	}
	conds := []string{"1=1"}
	args := []any{}
	if kind != "" && kind != "all" {
		conds = append(conds, "kind = ?")
		args = append(args, kind)
	}
	if status != "" && status != "all" {
		conds = append(conds, "status = ?")
		args = append(args, status)
	}
	if s := strings.TrimSpace(q); s != "" {
		like := "%" + s + "%"
		conds = append(conds, "(title LIKE ? OR description LIKE ? OR tags_json LIKE ? OR author_name LIKE ?)")
		args = append(args, like, like, like, like)
	}
	args = append(args, limit)
	sqlQ := fmt.Sprintf(`
		SELECT id, kind, title, description, tags_json, author_id, author_name,
		       status, reject_reason, reviewer_name, reviewed_at, size_bytes, mime_type,
		       file_ext, COALESCE(book_count, 0), chapter_count, cover, COALESCE(source_collection_id, ''), source_book_id, source_doc_id,
		       COALESCE(view_count, 0), download_count, COALESCE(share_count, 0), COALESCE(like_count, 0),
		       created_at, updated_at
		FROM share_items
		WHERE %s
		ORDER BY updated_at DESC, created_at DESC
		LIMIT ?`, strings.Join(conds, " AND "))
	rows, err := m.store.DB.Query(sqlQ, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ShareItem, 0, 16)
	for rows.Next() {
		item, err := scanShareItem(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	m.attachCommentCounts(out)
	m.attachPublisherNames(out)
	return out, nil
}

func (m *Manager) applySharePatchAndSave(item *ShareItem, snapshotOwnerID string, in HolosShareEditInput, dbReviewerID string, snapshotAssets bool) error {
	now := time.Now().Format(time.RFC3339)

	if in.Kind != nil {
		nextKind := strings.ToLower(strings.TrimSpace(*in.Kind))
		if nextKind != "" && nextKind != item.Kind {
			if nextKind != KindDoc && nextKind != KindBook && nextKind != KindCollection {
				return fmt.Errorf("%w: 不支持转换为共享类型 %s", ErrInvalid, nextKind)
			}
			item.Kind = nextKind
			if nextKind == KindDoc {
				item.MimeType = "text/markdown; charset=utf-8"
				item.FileExt = ".md"
				item.BookCount = 0
				item.ChapterCount = 0
				item.BookMeta = nil
				item.CollectionMeta = nil
			} else {
				item.MimeType = "application/zip"
				item.FileExt = ".zip"
				item.Content = ""
				if nextKind == KindBook {
					item.BookCount = 0
					item.CollectionMeta = nil
				} else {
					item.BookMeta = nil
				}
			}
		}
	}
	if in.Title != nil {
		t := strings.TrimSpace(*in.Title)
		if t == "" {
			return fmt.Errorf("%w: 标题不能为空", ErrInvalid)
		}
		item.Title = t
	}
	if in.Description != nil {
		item.Description = strings.TrimSpace(*in.Description)
	}
	if in.HasTags {
		item.Tags = normalizeTags(in.Tags)
	}
	if in.AuthorName != nil {
		a := strings.TrimSpace(*in.AuthorName)
		if a != "" {
			item.AuthorName = a
		}
	}
	if in.Cover != nil {
		rawCover := strings.TrimSpace(*in.Cover)
		if rawCover == "" {
			item.Cover = ""
		} else {
			cleanCover, cErr := kb.SanitizeCoverValue(rawCover, item.Cover)
			if cErr != nil {
				return fmt.Errorf("%w: %v", ErrInvalid, cErr)
			}
			item.Cover = cleanCover
		}
	}
	if in.ReviewNote != nil {
		item.ReviewNote = strings.TrimSpace(*in.ReviewNote)
	}

	assetsBytes := m.sumShareAssetsBytes(item.ID)
	if item.Kind == KindDoc && in.Content != nil {
		nextContent := *in.Content
		if strings.TrimSpace(nextContent) == "" {
			return fmt.Errorf("%w: 文档内容不能为空", ErrInvalid)
		}
		if snapshotAssets && snapshotOwnerID != "" {
			runningBytes := int64(len(nextContent)) + assetsBytes
			if runningBytes > MaxShareBytes {
				return ErrTooLarge
			}
			copied := map[string]string{}
			var err error
			nextContent, err = m.snapshotArtifacts(item.ID, snapshotOwnerID, nextContent, copied, &runningBytes)
			if err != nil {
				return err
			}
			assetsBytes = m.sumShareAssetsBytes(item.ID)
		}
		totalBytes := int64(len(nextContent)) + assetsBytes
		if totalBytes > MaxShareBytes {
			return ErrTooLarge
		}
		if err := m.writeShareFile(item.ID, "content.md", []byte(nextContent), "text/markdown; charset=utf-8"); err != nil {
			return err
		}
		item.Content = nextContent
		item.SizeBytes = totalBytes
		if !looksLikeImageCover(item.Cover) {
			if extracted := extractFirstImageURLFromMarkdown(nextContent); extracted != "" {
				item.Cover = extracted
			}
		}
	} else if item.Kind == KindBook && (in.HasChapters || len(in.Chapters) > 0) {
		outCh := make([]ShareChapter, 0, len(in.Chapters))
		copied := map[string]string{}
		runningBytes := assetsBytes
		for idx, ch := range in.Chapters {
			chTitle := strings.TrimSpace(ch.Title)
			if chTitle == "" {
				chTitle = inferMarkdownTitle(ch.Content, fmt.Sprintf("第 %d 章", idx+1))
			}
			md := ch.Content
			runningBytes += int64(len(md))
			if runningBytes > MaxShareBytes {
				return ErrTooLarge
			}
			if snapshotAssets && snapshotOwnerID != "" {
				var err error
				md, err = m.snapshotArtifacts(item.ID, snapshotOwnerID, md, copied, &runningBytes)
				if err != nil {
					return err
				}
			}
			wc := utf8.RuneCountInString(md)
			if ch.WordCount > 0 && !snapshotAssets {
				wc = ch.WordCount
			}
			outCh = append(outCh, ShareChapter{
				Title:     chTitle,
				GroupName: strings.TrimSpace(ch.GroupName),
				Path:      strings.TrimSpace(ch.Path),
				Content:   md,
				Tags:      normalizeTags(ch.Tags),
				WordCount: wc,
			})
		}
		if !looksLikeImageCover(item.Cover) {
			for _, ch := range outCh {
				if img := extractFirstImageURLFromMarkdown(ch.Content); img != "" {
					item.Cover = img
					break
				}
			}
		}
		meta := ShareBookMeta{
			Cover:    item.Cover,
			Author:   item.AuthorName,
			Tags:     item.Tags,
			Chapters: outCh,
		}
		metaJSON, err := json.Marshal(meta)
		if err != nil {
			return err
		}
		totalBytes := int64(len(metaJSON)) + m.sumShareAssetsBytes(item.ID)
		if totalBytes > MaxShareBytes {
			return ErrTooLarge
		}
		if err := m.writeShareFile(item.ID, "book.json", metaJSON, "application/json; charset=utf-8"); err != nil {
			return err
		}
		item.BookMeta = &meta
		item.ChapterCount = len(outCh)
		item.SizeBytes = totalBytes
	} else if item.Kind == KindBook && item.BookMeta != nil && (in.Cover != nil || in.AuthorName != nil || in.HasTags) {
		item.BookMeta.Cover = item.Cover
		item.BookMeta.Author = item.AuthorName
		item.BookMeta.Tags = item.Tags
		if metaJSON, err := json.Marshal(item.BookMeta); err == nil {
			_ = m.writeShareFile(item.ID, "book.json", metaJSON, "application/json; charset=utf-8")
			item.SizeBytes = int64(len(metaJSON)) + assetsBytes
		}
	} else if item.Kind == KindCollection && in.CollectionMeta != nil {
		colMetaIn := *in.CollectionMeta
		if strings.TrimSpace(colMetaIn.Cover) == "" {
			colMetaIn.Cover = item.Cover
		}
		if strings.TrimSpace(colMetaIn.Author) == "" {
			colMetaIn.Author = item.AuthorName
		}
		if len(colMetaIn.Tags) == 0 && len(item.Tags) > 0 {
			colMetaIn.Tags = item.Tags
		}
		snapUID := ""
		if snapshotAssets {
			snapUID = snapshotOwnerID
		}
		outMeta, bookCount, totalDocs, totalBytes, err := m.normalizeAndSnapshotCollection(item.ID, snapUID, colMetaIn, assetsBytes)
		if err != nil {
			return err
		}
		item.CollectionMeta = outMeta
		item.BookCount = bookCount
		item.ChapterCount = totalDocs
		item.SizeBytes = totalBytes
		if item.Cover == "" && outMeta.Cover != "" {
			item.Cover = outMeta.Cover
		}
	} else if item.Kind == KindCollection && item.CollectionMeta != nil && (in.Cover != nil || in.AuthorName != nil || in.HasTags) {
		item.CollectionMeta.Cover = item.Cover
		item.CollectionMeta.Author = item.AuthorName
		item.CollectionMeta.Tags = item.Tags
		if metaJSON, err := json.Marshal(item.CollectionMeta); err == nil {
			_ = m.writeShareFile(item.ID, "collection.json", metaJSON, "application/json; charset=utf-8")
			item.SizeBytes = int64(len(metaJSON)) + assetsBytes
		}
	}

	item.UpdatedAt = now
	tagsJSON, _ := json.Marshal(item.Tags)
	_, err := m.store.DB.Exec(`
		UPDATE share_items
		SET kind = ?, title = ?, description = ?, tags_json = ?, author_name = ?, cover = ?,
		    status = ?, reject_reason = ?, reviewer_id = ?, reviewer_name = ?, reviewed_at = ?,
		    size_bytes = ?, mime_type = ?, file_ext = ?, book_count = ?, chapter_count = ?, updated_at = ?
		WHERE id = ?`,
		item.Kind, item.Title, item.Description, string(tagsJSON), item.AuthorName, item.Cover,
		item.Status, item.ReviewNote, dbReviewerID, item.ReviewedBy, item.ReviewedAt,
		item.SizeBytes, item.MimeType, item.FileExt, item.BookCount, item.ChapterCount, item.UpdatedAt, item.ID,
	)
	return err
}

func (m *Manager) UpdateItemFromHolos(itemID string, in HolosShareEditInput, actorID, actorName string) (*ShareItem, error) {
	item, err := m.getRaw(itemID)
	if err != nil {
		return nil, err
	}
	m.loadItemPayload(item)

	wasApproved := item.Status == StatusApproved
	reviewer := strings.TrimSpace(actorName)
	if reviewer == "" {
		reviewer = strings.TrimSpace(actorID)
	}
	if reviewer == "" {
		reviewer = "Holos 管理员"
	}
	now := time.Now().Format(time.RFC3339)

	if in.Status != nil {
		st := strings.ToLower(strings.TrimSpace(*in.Status))
		if st != "" {
			if st != StatusPending && st != StatusApproved && st != StatusRejected {
				return nil, fmt.Errorf("%w: invalid status %s", ErrInvalid, st)
			}
			item.Status = st
			item.ReviewedBy = reviewer
			item.ReviewedAt = now
			if st == StatusApproved && in.ReviewNote == nil {
				item.ReviewNote = ""
			}
		}
	}

	if err := m.applySharePatchAndSave(item, "", in, actorID, false); err != nil {
		return nil, err
	}
	m.recordApprovedContribution(item)
	m.attachPublisherName(item)
	m.notifyChanged("update", item.ID, item.AuthorID, item.Status, wasApproved || item.Status == StatusApproved)
	return item, nil
}

// UpdateOwnedItem lets the original publisher push KB revisions to an existing shared item in place,
// preserving the share ID, external link, and QR code.
func (m *Manager) UpdateOwnedItem(itemID, actorID string, in UpdateOwnedShareInput) (*ShareItem, error) {
	return m.UpdateOwnedItemWithOptions(itemID, actorID, in, CreateOptions{})
}

// UpdateOwnedItemWithOptions updates a shared item in place while honoring AutoApprove and Admin structural overwrite privileges.
func (m *Manager) UpdateOwnedItemWithOptions(itemID, actorID string, in UpdateOwnedShareInput, opts CreateOptions) (*ShareItem, error) {
	item, err := m.getRaw(itemID)
	if err != nil {
		return nil, err
	}
	isOwner := actorID != "" && item.AuthorID == actorID
	if actorID == "" || (!isOwner && !opts.IsAdmin) {
		return nil, ErrForbidden
	}

	effectiveKind := item.Kind
	if in.Kind != nil {
		k := strings.ToLower(strings.TrimSpace(*in.Kind))
		if k != "" {
			if k != KindDoc && k != KindBook && k != KindCollection {
				return nil, fmt.Errorf("%w: 不支持的共享类型 %s", ErrInvalid, k)
			}
			effectiveKind = k
		}
	}

	// Verify password protection on the uploader's referenced KB sources
	if m.kbMgr != nil {
		if in.SourceDocID != "" {
			if protected, _ := m.kbMgr.IsDocShareProtected(actorID, in.SourceDocID); protected {
				return nil, locks.ErrShareLockedForbidden
			}
		} else if isOwner && effectiveKind == KindDoc && item.SourceDocID != "" {
			if protected, _ := m.kbMgr.IsDocShareProtected(actorID, item.SourceDocID); protected {
				return nil, locks.ErrShareLockedForbidden
			}
		}
		if in.SourceBookID != "" {
			if protected, _ := m.kbMgr.IsBookShareProtected(actorID, in.SourceBookID); protected {
				return nil, locks.ErrShareLockedForbidden
			}
		} else if isOwner && effectiveKind == KindBook && item.SourceBookID != "" {
			if protected, _ := m.kbMgr.IsBookShareProtected(actorID, item.SourceBookID); protected {
				return nil, locks.ErrShareLockedForbidden
			}
		}
		if in.SourceCollectionID != "" {
			if protected, _ := m.kbMgr.IsCollectionShareProtected(actorID, in.SourceCollectionID); protected {
				return nil, locks.ErrShareLockedForbidden
			}
		} else if isOwner && effectiveKind == KindCollection && item.SourceCollectionID != "" {
			if protected, _ := m.kbMgr.IsCollectionShareProtected(actorID, item.SourceCollectionID); protected {
				return nil, locks.ErrShareLockedForbidden
			}
		}
	}

	// If overwriting from a KB item in actorID's library (e.g. Admin downloaded, modified structure, and re-uploaded),
	// hydrate full payload & structure directly from actorID's KB when explicit chapters/content/collection_meta weren't passed.
	hasChapters := in.HasChapters || len(in.Chapters) > 0
	if m.kbMgr != nil {
		switch effectiveKind {
		case KindDoc:
			if in.SourceDocID != "" && in.Content == nil {
				doc, dErr := m.kbMgr.GetActiveFor(actorID, in.SourceDocID)
				if dErr != nil {
					return nil, dErr
				}
				c := doc.Content
				in.Content = &c
				if in.Title == nil && strings.TrimSpace(doc.Title) != "" {
					t := doc.Title
					in.Title = &t
				}
				if !in.HasTags && len(doc.Tags) > 0 {
					in.Tags = doc.Tags
					in.HasTags = true
				}
			}
		case KindBook:
			if in.SourceBookID != "" && !hasChapters {
				book, docs, bErr := m.kbMgr.GetActiveBookDocsOrdered(actorID, in.SourceBookID)
				if bErr != nil {
					return nil, bErr
				}
				chapters := make([]ShareChapter, 0, len(docs))
				for _, d := range docs {
					chapters = append(chapters, ShareChapter{
						Title:     d.Title,
						GroupName: d.GroupName,
						Path:      d.Path,
						Content:   d.Content,
						Tags:      normalizeTags(d.Tags),
						WordCount: d.WordCount,
					})
				}
				if len(chapters) == 0 {
					return nil, fmt.Errorf("%w: book must contain at least one chapter", ErrInvalid)
				}
				in.Chapters = chapters
				hasChapters = true
				if in.Title == nil && strings.TrimSpace(book.Title) != "" {
					t := book.Title
					in.Title = &t
				}
				if in.Author == nil && strings.TrimSpace(book.Author) != "" {
					a := book.Author
					in.Author = &a
				}
				if in.Cover == nil && strings.TrimSpace(book.Cover) != "" {
					cv := book.Cover
					in.Cover = &cv
				}
				if in.Description == nil && strings.TrimSpace(book.Description) != "" {
					desc := book.Description
					in.Description = &desc
				}
				if !in.HasTags && len(book.Tags) > 0 {
					in.Tags = book.Tags
					in.HasTags = true
				}
			}
		case KindCollection:
			if in.SourceCollectionID != "" && in.CollectionMeta == nil {
				col, kbMeta, cErr := m.loadCollectionFromKB(actorID, in.SourceCollectionID)
				if cErr != nil {
					return nil, cErr
				}
				in.CollectionMeta = kbMeta
				if in.Title == nil && strings.TrimSpace(col.Title) != "" {
					t := col.Title
					in.Title = &t
				}
				if in.Author == nil && strings.TrimSpace(col.Author) != "" {
					a := col.Author
					in.Author = &a
				}
				if in.Cover == nil && strings.TrimSpace(col.Cover) != "" {
					cv := col.Cover
					in.Cover = &cv
				}
				if in.Description == nil && strings.TrimSpace(col.Description) != "" {
					desc := col.Description
					in.Description = &desc
				}
				if !in.HasTags && len(col.Tags) > 0 {
					in.Tags = col.Tags
					in.HasTags = true
				}
			}
		}
	}

	m.loadItemPayload(item)

	wasApproved := item.Status == StatusApproved
	dbReviewerID := ""
	// Updating a shared book/collection or resubmitting a rejected item normally enters the Holos moderation queue,
	// unless published/updated by a Holos admin or top_admin.
	if opts.AutoApprove || opts.IsAdmin {
		item.Status = StatusApproved
		item.ReviewNote = ""
		dbReviewerID = strings.TrimSpace(opts.ReviewerID)
		if dbReviewerID == "" {
			dbReviewerID = actorID
		}
		reviewedBy := strings.TrimSpace(opts.ReviewerName)
		if reviewedBy == "" {
			reviewedBy = "管理员直通免审"
		}
		item.ReviewedBy = reviewedBy
		item.ReviewedAt = time.Now().UTC().Format(time.RFC3339)
	} else if effectiveKind == KindBook || effectiveKind == KindCollection || item.Status == StatusRejected {
		item.Status = StatusPending
		item.ReviewNote = ""
		item.ReviewedBy = ""
		item.ReviewedAt = ""
	}

	patch := HolosShareEditInput{
		Kind:           in.Kind,
		Title:          in.Title,
		AuthorName:     in.Author,
		Cover:          in.Cover,
		Description:    in.Description,
		Tags:           in.Tags,
		HasTags:        in.HasTags,
		Content:        in.Content,
		Chapters:       in.Chapters,
		HasChapters:    hasChapters,
		CollectionMeta: in.CollectionMeta,
	}
	if err := m.applySharePatchAndSave(item, actorID, patch, dbReviewerID, true); err != nil {
		return nil, err
	}
	m.recordApprovedContribution(item)
	m.attachPublisherName(item)
	m.notifyChanged("update", item.ID, item.AuthorID, item.Status, wasApproved || item.Status == StatusApproved)
	return item, nil
}

func (m *Manager) ResolveImageFile(id, viewerID string) (string, *ShareItem, error) {
	item, err := m.GetItem(id, viewerID, false)
	if err != nil {
		return "", nil, err
	}
	if item.Kind != KindImage {
		return "", nil, fmt.Errorf("%w: not an image item", ErrInvalid)
	}
	ext := item.FileExt
	if ext == "" {
		ext = ".png"
	}
	fp := filepath.Join(m.itemDir(item.ID), "image"+ext)
	if _, err := os.Stat(fp); err != nil {
		return "", nil, ErrNotFound
	}
	return fp, item, nil
}

func (m *Manager) ResolveAsset(id, viewerID, assetName string) (string, error) {
	if _, err := m.GetItem(id, viewerID, false); err != nil {
		return "", err
	}
	clean := sanitizeFilename(assetName)
	var ownerID, scope, relPath string
	if err := m.store.DB.QueryRow(`
		SELECT owner_id, scope, rel_path FROM share_asset_refs WHERE share_id = ? AND asset_name = ?
	`, id, clean).Scan(&ownerID, &scope, &relPath); err == nil && relPath != "" {
		var fp string
		if ownerID == "" {
			fp = filepath.Join(m.cfg.Snapshot().ArtifactsDir, filepath.FromSlash(relPath))
		} else {
			_, upDir, artDir := m.cfg.UserDirs(ownerID)
			if scope == "uploads" {
				fp = filepath.Join(upDir, filepath.FromSlash(relPath))
			} else {
				fp = filepath.Join(artDir, filepath.FromSlash(relPath))
			}
		}
		if st, sErr := os.Stat(fp); sErr == nil && !st.IsDir() {
			return fp, nil
		}
	}
	fp := filepath.Join(m.itemDir(id), "assets", clean)
	st, err := os.Stat(fp)
	if err != nil || st.IsDir() {
		return "", ErrNotFound
	}
	return fp, nil
}

func (m *Manager) IncrementDownloads(id string) {
	_, _ = m.store.DB.Exec(`UPDATE share_items SET download_count = download_count + 1 WHERE id = ?`, id)
}

func (m *Manager) IncrementViews(id string) {
	_, _ = m.store.DB.Exec(`UPDATE share_items SET view_count = COALESCE(view_count, 0) + 1 WHERE id = ?`, strings.TrimSpace(id))
}

func (m *Manager) IncrementShares(id string) {
	_, _ = m.store.DB.Exec(`UPDATE share_items SET share_count = COALESCE(share_count, 0) + 1 WHERE id = ?`, strings.TrimSpace(id))
}

func (m *Manager) ToggleLike(id, userID string) (liked bool, count int, err error) {
	id = strings.TrimSpace(id)
	userID = strings.TrimSpace(userID)
	if id == "" || userID == "" {
		return false, 0, ErrForbidden
	}
	item, err := m.getRaw(id)
	if err != nil {
		return false, 0, err
	}
	if item.Status != StatusApproved && item.AuthorID != userID {
		return false, 0, ErrForbidden
	}
	var exists int
	_ = m.store.DB.QueryRow(`SELECT COUNT(*) FROM share_likes WHERE share_id = ? AND user_id = ?`, id, userID).Scan(&exists)
	if exists > 0 {
		if _, err := m.store.DB.Exec(`DELETE FROM share_likes WHERE share_id = ? AND user_id = ?`, id, userID); err != nil {
			return false, 0, err
		}
		liked = false
	} else {
		now := time.Now().UTC().Format(time.RFC3339)
		if _, err := m.store.DB.Exec(`INSERT OR IGNORE INTO share_likes (share_id, user_id, created_at) VALUES (?, ?, ?)`, id, userID, now); err != nil {
			return false, 0, err
		}
		liked = true
	}
	_ = m.store.DB.QueryRow(`SELECT COUNT(*) FROM share_likes WHERE share_id = ?`, id).Scan(&count)
	_, _ = m.store.DB.Exec(`UPDATE share_items SET like_count = ? WHERE id = ?`, count, id)
	return liked, count, nil
}

func (m *Manager) attachLikedByMe(items []ShareItem, viewerID string) {
	if m == nil || m.store == nil || len(items) == 0 || strings.TrimSpace(viewerID) == "" {
		return
	}
	placeholders := make([]string, len(items))
	args := make([]any, 0, len(items)+1)
	args = append(args, strings.TrimSpace(viewerID))
	for i := range items {
		placeholders[i] = "?"
		args = append(args, items[i].ID)
	}
	q := fmt.Sprintf(`SELECT share_id FROM share_likes WHERE user_id = ? AND share_id IN (%s)`, strings.Join(placeholders, ","))
	rows, err := m.store.DB.Query(q, args...)
	if err != nil {
		return
	}
	defer rows.Close()
	likedSet := make(map[string]bool, len(items))
	for rows.Next() {
		var sid string
		if rows.Scan(&sid) == nil {
			likedSet[sid] = true
		}
	}
	for i := range items {
		items[i].LikedByMe = likedSet[items[i].ID]
	}
}

func (m *Manager) attachLikedByMeOne(item *ShareItem, viewerID string) {
	if item == nil || strings.TrimSpace(viewerID) == "" {
		return
	}
	tmp := []ShareItem{*item}
	m.attachLikedByMe(tmp, viewerID)
	item.LikedByMe = tmp[0].LikedByMe
}

func (m *Manager) BuildDownloadPayload(id, viewerID string) (data []byte, filename string, mimeType string, item *ShareItem, err error) {
	item, err = m.GetItem(id, viewerID, true)
	if err != nil {
		return nil, "", "", nil, err
	}
	safeTitle := sanitizeFilename(item.Title)
	switch item.Kind {
	case KindImage:
		raw, _, _, err := m.ReadImageBytes(id, viewerID)
		if err != nil {
			return nil, "", "", nil, err
		}
		ext := item.FileExt
		if ext == "" {
			ext = ".png"
		}
		return raw, safeTitle + ext, item.MimeType, item, nil

	case KindDoc:
		return []byte(item.Content), safeTitle + ".md", "text/markdown; charset=utf-8", item, nil

	case KindBook:
		zipBytes, err := m.buildBookZip(item)
		if err != nil {
			return nil, "", "", nil, err
		}
		return zipBytes, safeTitle + ".zip", "application/zip", item, nil

	case KindCollection:
		zipBytes, err := m.buildCollectionZip(item)
		if err != nil {
			return nil, "", "", nil, err
		}
		return zipBytes, safeTitle + ".zip", "application/zip", item, nil
	default:
		return nil, "", "", nil, ErrInvalid
	}
}

func (m *Manager) buildBookZip(item *ShareItem) ([]byte, error) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)

	var readme strings.Builder
	readme.WriteString("# " + item.Title + "\n\n")
	if item.Description != "" {
		readme.WriteString(item.Description + "\n\n")
	}
	readme.WriteString(fmt.Sprintf("- 作者：%s\n- 来源：知明Logos 共享区\n- 章节数：%d\n\n## 目录\n\n", item.AuthorName, item.ChapterCount))

	usedNames := map[string]int{}
	if item.BookMeta != nil {
		for idx, ch := range item.BookMeta.Chapters {
			groupFolder := sanitizeFilename(ch.GroupName)
			if ch.GroupName == "" {
				groupFolder = ""
			}
			chBase := sanitizeFilename(ch.Title)
			if !strings.HasSuffix(strings.ToLower(chBase), ".md") {
				chBase += ".md"
			}
			zipPath := chBase
			if groupFolder != "" {
				zipPath = groupFolder + "/" + chBase
			}
			if cnt := usedNames[zipPath]; cnt > 0 {
				ext := filepath.Ext(zipPath)
				zipPath = fmt.Sprintf("%s_%d%s", strings.TrimSuffix(zipPath, ext), cnt+1, ext)
			}
			usedNames[zipPath]++
			readme.WriteString(fmt.Sprintf("%d. [%s](%s)\n", idx+1, ch.Title, zipPath))

			md := rewriteShareAssetsForZip(item.ID, ch.Content, groupFolder != "")
			w, err := zw.Create(zipPath)
			if err != nil {
				return nil, err
			}
			if _, err := w.Write([]byte(md)); err != nil {
				return nil, err
			}
		}
	}

	rw, err := zw.Create("README.md")
	if err != nil {
		return nil, err
	}
	if _, err := rw.Write([]byte(readme.String())); err != nil {
		return nil, err
	}

	for _, assetName := range m.listShareAssetNames(item.ID) {
		b, _, err := m.readAssetBytesInternal(item.ID, assetName)
		if err != nil {
			continue
		}
		aw, err := zw.Create("assets/" + assetName)
		if err != nil {
			return nil, err
		}
		if _, err := aw.Write(b); err != nil {
			return nil, err
		}
	}

	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func rewriteShareAssetsForZip(shareID, content string, nested bool) string {
	prefix := "assets/"
	if nested {
		prefix = "../assets/"
	}
	return shareAssetURLRe.ReplaceAllStringFunc(content, func(full string) string {
		m := shareAssetURLRe.FindStringSubmatch(full)
		if len(m) == 3 && m[1] == shareID {
			return prefix + m[2]
		}
		return full
	})
}

func (m *Manager) DeleteItem(id, actorID string, isAdmin bool) error {
	item, err := m.getRaw(id)
	if err != nil {
		return err
	}
	if !isAdmin && (actorID == "" || item.AuthorID != actorID) {
		return ErrForbidden
	}
	res, err := m.store.DB.Exec(`DELETE FROM share_items WHERE id = ?`, item.ID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	m.deleteShareStorage(item.ID)
	m.notifyChanged("delete", item.ID, item.AuthorID, item.Status, item.Status == StatusApproved)
	return nil
}

// ImportToCloudKB copies a visible shared item (image, doc, or book) into the user's Cloud KB,
// verifying the user's 64MB cloud quota and remapping shared assets into the user's artifacts directory.
func (m *Manager) ImportToCloudKB(id, targetUserID string) (map[string]any, error) {
	return m.ImportToCloudKBWithTarget(id, targetUserID, "", "")
}

// ImportToCloudKBWithTarget either imports as a new KB entry or updates targetBookID/targetDocID in place.
func (m *Manager) ImportToCloudKBWithTarget(id, targetUserID, targetBookID, targetDocID string) (map[string]any, error) {
	return m.ImportToCloudKBWithTargetCollection(id, targetUserID, "", targetBookID, targetDocID)
}

func (m *Manager) ImportToCloudKBWithTargetCollection(id, targetUserID, targetCollectionID, targetBookID, targetDocID string) (map[string]any, error) {
	if targetUserID == "" {
		return nil, ErrForbidden
	}
	item, err := m.GetItem(id, targetUserID, true)
	if err != nil {
		return nil, err
	}
	if m.authSvc != nil {
		if err := m.authSvc.CheckQuota(targetUserID, item.SizeBytes); err != nil {
			return nil, err
		}
	}

	_, _, targetArtDir := m.cfg.UserDirs(targetUserID)
	if err := os.MkdirAll(targetArtDir, 0o755); err != nil {
		return nil, err
	}

	remapAssets := func(content string) string {
		copied := map[string]string{}
		return shareAssetURLRe.ReplaceAllStringFunc(content, func(full string) string {
			if existing, ok := copied[full]; ok {
				return existing
			}
			sub := shareAssetURLRe.FindStringSubmatch(full)
			if len(sub) != 3 {
				return full
			}
			srcName := sanitizeFilename(sub[2])
			data, ct, err := m.readAssetBytesInternal(sub[1], srcName)
			if err != nil {
				return full
			}
			dstName := "share_" + uuid.NewString()[:8] + "_" + srcName
			if m.useOSS() {
				if err := m.objStore.Put(context.Background(), m.objStore.Key("users", targetUserID, "artifacts", dstName), data, ct); err != nil {
					return full
				}
			} else {
				if err := os.WriteFile(filepath.Join(targetArtDir, dstName), data, 0o644); err != nil {
					return full
				}
			}
			u := fmt.Sprintf("/artifacts/%s/%s", targetUserID, url.PathEscape(dstName))
			copied[full] = u
			return u
		})
	}

	findOrCreateCollectionBook := func() (*kb.Book, error) {
		books, err := m.kbMgr.ListBooksFor(targetUserID)
		if err == nil {
			for i := range books {
				if books[i].Title == "共享区收藏" {
					return &books[i], nil
				}
			}
		}
		return m.kbMgr.CreateBookFor(targetUserID, "共享区收藏", "知明Logos 共享区", "prism", "从共享区移入收藏的文档与图像资料", []string{"共享区"})
	}

	switch item.Kind {
	case KindImage:
		raw, ct, _, err := m.ReadImageBytes(item.ID, targetUserID)
		if err != nil {
			return nil, err
		}
		ext := item.FileExt
		if ext == "" {
			ext = ".png"
		}
		dstName := "share_" + sanitizeFilename(item.Title) + "_" + uuid.NewString()[:6] + ext
		if m.useOSS() {
			if err := m.objStore.Put(context.Background(), m.objStore.Key("users", targetUserID, "artifacts", dstName), raw, ct); err != nil {
				return nil, err
			}
		} else {
			if err := os.WriteFile(filepath.Join(targetArtDir, dstName), raw, 0o644); err != nil {
				return nil, err
			}
		}
		artURL := fmt.Sprintf("/artifacts/%s/%s", targetUserID, url.PathEscape(dstName))
		md := fmt.Sprintf("# %s\n\n![%s](%s)\n", item.Title, item.Title, artURL)
		if item.Description != "" {
			md += "\n" + item.Description + "\n"
		}
		md += fmt.Sprintf("\n> 作者：%s · 移入自共享区\n", item.AuthorName)
		if targetDocID != "" {
			updatedDoc, err := m.kbMgr.UpdateDocFor(targetUserID, targetDocID, "__KEEP__", "__KEEP__", "", item.Title, md, item.Tags, "共享区同步", "从共享区更新图像")
			if err != nil {
				return nil, err
			}
			_ = m.kbMgr.SetDocShareSourceFor(targetUserID, updatedDoc.ID, item.ID, item.UpdatedAt)
			updatedDoc.SourceShareID = item.ID
			updatedDoc.SourceShareUpdatedAt = item.UpdatedAt
			return map[string]any{"kind": KindImage, "doc": updatedDoc, "artifact_url": artURL, "updated": true}, nil
		}
		book, err := findOrCreateCollectionBook()
		if err != nil {
			return nil, err
		}
		docPath := sanitizeFilename(item.Title) + "-" + uuid.NewString()[:6] + ".md"
		doc, err := m.kbMgr.CreateDocFor(targetUserID, book.ID, "共享图像", docPath, item.Title, md, item.Tags, "共享区导入")
		if err != nil {
			return nil, err
		}
		_ = m.kbMgr.SetDocShareSourceFor(targetUserID, doc.ID, item.ID, item.UpdatedAt)
		doc.SourceShareID = item.ID
		doc.SourceShareUpdatedAt = item.UpdatedAt
		return map[string]any{"kind": KindImage, "book": book, "doc": doc, "artifact_url": artURL}, nil

	case KindDoc:
		md := remapAssets(item.Content)
		if targetDocID != "" {
			updatedDoc, err := m.kbMgr.UpdateDocFor(targetUserID, targetDocID, "__KEEP__", "__KEEP__", "", item.Title, md, item.Tags, "共享区同步", "从共享区同步更新")
			if err != nil {
				return nil, err
			}
			_ = m.kbMgr.SetDocShareSourceFor(targetUserID, updatedDoc.ID, item.ID, item.UpdatedAt)
			updatedDoc.SourceShareID = item.ID
			updatedDoc.SourceShareUpdatedAt = item.UpdatedAt
			return map[string]any{"kind": KindDoc, "doc": updatedDoc, "updated": true}, nil
		}
		book, err := findOrCreateCollectionBook()
		if err != nil {
			return nil, err
		}
		docPath := sanitizeFilename(item.Title) + "-" + uuid.NewString()[:6] + ".md"
		doc, err := m.kbMgr.CreateDocFor(targetUserID, book.ID, "共享文档", docPath, item.Title, md, item.Tags, "共享区导入")
		if err != nil {
			return nil, err
		}
		_ = m.kbMgr.SetDocShareSourceFor(targetUserID, doc.ID, item.ID, item.UpdatedAt)
		doc.SourceShareID = item.ID
		doc.SourceShareUpdatedAt = item.UpdatedAt
		return map[string]any{"kind": KindDoc, "book": book, "doc": doc}, nil

	case KindBook:
		cover := item.Cover
		if cover == "" {
			cover = "prism"
		}
		bookAuthor := item.AuthorName
		if item.BookMeta != nil && item.BookMeta.Author != "" {
			bookAuthor = item.BookMeta.Author
		}
		if targetBookID != "" {
			updBook, err := m.kbMgr.UpdateBookFor(targetUserID, targetBookID, item.Title, bookAuthor, cover, item.Description, item.Tags)
			if err != nil {
				return nil, err
			}
			_, existingDocs, err := m.kbMgr.ListBookDocsOrdered(targetUserID, updBook.ID)
			if err != nil {
				return nil, err
			}
			byPath := map[string]kb.Document{}
			var orderedExisting []kb.Document
			hasTrackedChapters := false
			for _, ed := range existingDocs {
				if ed.SourceShareID == item.ID {
					hasTrackedChapters = true
					byPath[filepath.Base(ed.Path)] = ed
					byPath[ed.Path] = ed
					orderedExisting = append(orderedExisting, ed)
				}
			}
			// Fallback for legacy pre-1.3.2 imports explicitly targeted: match by exact path only, never blind-overwrite personal notes
			if !hasTrackedChapters {
				for _, ed := range existingDocs {
					if ed.SourceShareID == "" {
						byPath[filepath.Base(ed.Path)] = ed
						byPath[ed.Path] = ed
					}
				}
			}
			usedExisting := map[string]bool{}
			orderedIDs := make([]string, 0)
			syncedDocs := 0
			if item.BookMeta != nil {
				for idx, ch := range item.BookMeta.Chapters {
					md := remapAssets(ch.Content)
					p := strings.TrimSpace(ch.Path)
					if p == "" {
						p = fmt.Sprintf("chapter-%02d-%s.md", idx+1, sanitizeFilename(ch.Title))
					}
					var matched *kb.Document
					if d, ok := byPath[p]; ok && !usedExisting[d.ID] {
						dCopy := d
						matched = &dCopy
					} else if d, ok := byPath[filepath.Base(p)]; ok && !usedExisting[d.ID] {
						dCopy := d
						matched = &dCopy
					} else if idx < len(orderedExisting) && !usedExisting[orderedExisting[idx].ID] {
						dCopy := orderedExisting[idx]
						matched = &dCopy
					}
					if matched != nil {
						usedExisting[matched.ID] = true
						uDoc, uErr := m.kbMgr.UpdateDocFor(targetUserID, matched.ID, updBook.ID, ch.GroupName, "", ch.Title, md, ch.Tags, "共享区同步", "从共享区同步更新章节")
						if uErr == nil {
							_ = m.kbMgr.SetDocShareSourceFor(targetUserID, uDoc.ID, item.ID, item.UpdatedAt)
							orderedIDs = append(orderedIDs, uDoc.ID)
							syncedDocs++
						}
					} else {
						cDoc, cErr := m.kbMgr.CreateDocFor(targetUserID, updBook.ID, ch.GroupName, p, ch.Title, md, ch.Tags, "共享区同步")
						if cErr == nil {
							_ = m.kbMgr.SetDocShareSourceFor(targetUserID, cDoc.ID, item.ID, item.UpdatedAt)
							orderedIDs = append(orderedIDs, cDoc.ID)
							syncedDocs++
						}
					}
				}
			}
			// Remove chapters that originated from this share and are no longer in the updated book,
			// while keeping any extra personal notes added by the user.
			for _, ed := range existingDocs {
				if ed.SourceShareID == item.ID && !usedExisting[ed.ID] {
					_ = m.kbMgr.DeleteFor(targetUserID, ed.ID)
				}
			}
			// Keep remaining personal docs appended cleanly after synced chapters
			for _, ed := range existingDocs {
				if ed.SourceShareID != item.ID && !usedExisting[ed.ID] {
					orderedIDs = append(orderedIDs, ed.ID)
				}
			}
			_ = m.kbMgr.ReorderBookDocsFor(targetUserID, updBook.ID, orderedIDs, "manual")
			_ = m.kbMgr.SetBookShareSourceFor(targetUserID, updBook.ID, item.ID, item.UpdatedAt)
			updBook.SourceShareID = item.ID
			updBook.SourceShareUpdatedAt = item.UpdatedAt
			return map[string]any{"kind": KindBook, "book": updBook, "chapters_imported": syncedDocs, "updated": true}, nil
		}

		newBook, err := m.kbMgr.CreateBookFor(targetUserID, item.Title, bookAuthor, cover, item.Description, item.Tags)
		if err != nil {
			return nil, err
		}
		createdDocs := 0
		if item.BookMeta != nil {
			for idx, ch := range item.BookMeta.Chapters {
				md := remapAssets(ch.Content)
				p := ch.Path
				if strings.TrimSpace(p) == "" {
					p = fmt.Sprintf("chapter-%02d-%s.md", idx+1, sanitizeFilename(ch.Title))
				}
				if createdDoc, err := m.kbMgr.CreateDocFor(targetUserID, newBook.ID, ch.GroupName, p, ch.Title, md, ch.Tags, "共享区导入"); err == nil {
					_ = m.kbMgr.SetDocShareSourceFor(targetUserID, createdDoc.ID, item.ID, item.UpdatedAt)
					createdDocs++
				}
			}
		}
		_ = m.kbMgr.SetBookShareSourceFor(targetUserID, newBook.ID, item.ID, item.UpdatedAt)
		newBook.SourceShareID = item.ID
		newBook.SourceShareUpdatedAt = item.UpdatedAt
		return map[string]any{"kind": KindBook, "book": newBook, "chapters_imported": createdDocs}, nil

	case KindCollection:
		return m.importCollectionToCloudKB(item, targetUserID, targetCollectionID, remapAssets)

	default:
		return nil, ErrInvalid
	}
}

func (m *Manager) SyncBookFromShare(ownerID, bookID string) (map[string]any, error) {
	b, err := m.kbMgr.GetActiveBookFor(ownerID, bookID)
	if err != nil {
		if err == kb.ErrArchived {
			return nil, err
		}
		return nil, ErrNotFound
	}
	if strings.TrimSpace(b.SourceShareID) == "" {
		return nil, fmt.Errorf("%w: 该书籍未关联共享区来源", ErrInvalid)
	}
	return m.ImportToCloudKBWithTarget(b.SourceShareID, ownerID, b.ID, "")
}

func (m *Manager) SyncDocFromShare(ownerID, docID string) (map[string]any, error) {
	d, err := m.kbMgr.GetActiveFor(ownerID, docID)
	if err != nil {
		if err == kb.ErrArchived {
			return nil, err
		}
		return nil, ErrNotFound
	}
	if strings.TrimSpace(d.SourceShareID) == "" {
		return nil, fmt.Errorf("%w: 该文档未关联共享区来源", ErrInvalid)
	}
	return m.ImportToCloudKBWithTarget(d.SourceShareID, ownerID, "", d.ID)
}

func (m *Manager) ApplyHolosAction(panelID, actionID, itemID, inputValue, actorID, actorName string) (string, error) {
	res, err := m.ApplyHolosActionWithExtra(panelID, actionID, itemID, inputValue, nil, actorID, actorName)
	if err != nil {
		return "", err
	}
	msg, _ := res["message"].(string)
	return msg, nil
}

func (m *Manager) ApplyHolosActionWithExtra(panelID, actionID, itemID, inputValue string, extra map[string]any, actorID, actorName string) (map[string]any, error) {
	reviewer := strings.TrimSpace(actorName)
	if reviewer == "" {
		reviewer = strings.TrimSpace(actorID)
	}
	if reviewer == "" {
		reviewer = "Holos 管理员"
	}
	now := time.Now().Format(time.RFC3339)

	switch actionID {
	case "get_share":
		detail, err := m.GetHolosItemDetail(itemID)
		if err != nil {
			return nil, err
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已加载《%s》", detail.Title),
			"item":    detail,
		}, nil

	case "edit_share":
		if extra == nil && strings.TrimSpace(inputValue) != "" {
			var parsed map[string]any
			if json.Unmarshal([]byte(inputValue), &parsed) == nil {
				extra = parsed
			}
		}
		if extra == nil {
			return nil, fmt.Errorf("%w: 缺少可更新的编辑字段", ErrInvalid)
		}
		patch := parseHolosEditExtra(extra)
		updated, err := m.UpdateItemFromHolos(itemID, patch, actorID, reviewer)
		if err != nil {
			return nil, err
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已保存《%s》的文档与元信息", updated.Title),
			"item":    updated,
		}, nil

	case "approve_all":
		res, err := m.store.DB.Exec(`
			UPDATE share_items
			SET status = ?, reject_reason = '', reviewer_id = ?, reviewer_name = ?, reviewed_at = ?, updated_at = ?
			WHERE status = ?`,
			StatusApproved, actorID, reviewer, now, now, StatusPending,
		)
		if err != nil {
			return nil, err
		}
		n, _ := res.RowsAffected()
		m.SyncAllApprovedContributions()
		m.notifyChanged("approve_all", "", "", StatusApproved, true)
		return map[string]any{"ok": true, "message": fmt.Sprintf("已批量通过 %d 项待审核共享内容", n)}, nil

	case "approve_share":
		item, err := m.getRaw(itemID)
		if err != nil {
			return nil, err
		}
		if _, err := m.store.DB.Exec(`
			UPDATE share_items
			SET status = ?, reject_reason = '', reviewer_id = ?, reviewer_name = ?, reviewed_at = ?, updated_at = ?
			WHERE id = ?`,
			StatusApproved, actorID, reviewer, now, now, item.ID,
		); err != nil {
			return nil, err
		}
		item.Status = StatusApproved
		m.recordApprovedContribution(item)
		m.notifyChanged("approve", item.ID, item.AuthorID, StatusApproved, true)
		return map[string]any{"ok": true, "message": fmt.Sprintf("已通过《%s》发布至共享区", item.Title)}, nil

	case "reject_share":
		item, err := m.getRaw(itemID)
		if err != nil {
			return nil, err
		}
		note := strings.TrimSpace(inputValue)
		if note == "" {
			note = "内容未通过平台合规审查"
		}
		wasApproved := item.Status == StatusApproved
		if _, err := m.store.DB.Exec(`
			UPDATE share_items
			SET status = ?, reject_reason = ?, reviewer_id = ?, reviewer_name = ?, reviewed_at = ?, updated_at = ?
			WHERE id = ?`,
			StatusRejected, note, actorID, reviewer, now, now, item.ID,
		); err != nil {
			return nil, err
		}
		m.notifyChanged("reject", item.ID, item.AuthorID, StatusRejected, wasApproved)
		return map[string]any{"ok": true, "message": fmt.Sprintf("已驳回《%s》：%s", item.Title, note)}, nil

	case "delete_share":
		item, err := m.getRaw(itemID)
		if err != nil {
			return nil, err
		}
		if err := m.DeleteItem(item.ID, actorID, true); err != nil {
			return nil, err
		}
		return map[string]any{"ok": true, "message": fmt.Sprintf("已彻底删除共享项《%s》", item.Title)}, nil

	default:
		return nil, fmt.Errorf("%w: unknown action %s", ErrInvalid, actionID)
	}
}

func parseHolosEditExtra(extra map[string]any) HolosShareEditInput {
	var in HolosShareEditInput
	strPtr := func(key string) *string {
		raw, exists := extra[key]
		if !exists || raw == nil {
			return nil
		}
		s := fmt.Sprint(raw)
		return &s
	}
	in.Title = strPtr("title")
	in.Description = strPtr("description")
	in.AuthorName = strPtr("author_name")
	in.Cover = strPtr("cover")
	in.Status = strPtr("status")
	in.ReviewNote = strPtr("review_note")
	in.Content = strPtr("content")

	if rawTags, exists := extra["tags"]; exists && rawTags != nil {
		in.HasTags = true
		switch v := rawTags.(type) {
		case string:
			for _, seg := range strings.Split(v, ",") {
				if s := strings.TrimSpace(seg); s != "" {
					in.Tags = append(in.Tags, s)
				}
			}
		case []any:
			for _, elem := range v {
				if s := strings.TrimSpace(fmt.Sprint(elem)); s != "" {
					in.Tags = append(in.Tags, s)
				}
			}
		case []string:
			in.Tags = append(in.Tags, v...)
		}
	}

	if rawCh, exists := extra["chapters"]; exists && rawCh != nil {
		if b, err := json.Marshal(rawCh); err == nil {
			var chs []ShareChapter
			if json.Unmarshal(b, &chs) == nil && len(chs) > 0 {
				in.Chapters = chs
			}
		}
	}
	return in
}

func (m *Manager) BuildHolosPanels() ([]HolosPanel, ShareStats) {
	var stats ShareStats
	_ = m.store.DB.QueryRow(`SELECT COUNT(*) FROM share_items`).Scan(&stats.Total)
	_ = m.store.DB.QueryRow(`SELECT COUNT(*) FROM share_items WHERE status = ?`, StatusPending).Scan(&stats.Pending)
	_ = m.store.DB.QueryRow(`SELECT COUNT(*) FROM share_items WHERE status = ?`, StatusApproved).Scan(&stats.Approved)
	_ = m.store.DB.QueryRow(`SELECT COUNT(*) FROM share_items WHERE status = ?`, StatusRejected).Scan(&stats.Rejected)

	queryPanel := func(status string, limit int) []HolosPanelItem {
		rows, err := m.store.DB.Query(`
			SELECT id, kind, title, author_name, size_bytes, chapter_count, download_count, created_at
			FROM share_items
			WHERE status = ?
			ORDER BY updated_at DESC, created_at DESC
			LIMIT ?`, status, limit)
		if err != nil {
			return []HolosPanelItem{}
		}
		defer rows.Close()
		out := make([]HolosPanelItem, 0, 12)
		for rows.Next() {
			var id, kind, title, author, createdAt string
			var sizeBytes int64
			var chapters, downloads int
			if rows.Scan(&id, &kind, &title, &author, &sizeBytes, &chapters, &downloads, &createdAt) != nil {
				continue
			}
			kindLabel := map[string]string{KindBook: "书籍", KindDoc: "文档", KindImage: "图像"}[kind]
			if kindLabel == "" {
				kindLabel = kind
			}
			extra := ""
			if kind == KindBook && chapters > 0 {
				extra = fmt.Sprintf(" · %d 章", chapters)
			}
			sub := fmt.Sprintf("[%s] 作者：%s · %s%s · 下载 %d · %s",
				kindLabel, author, formatShareSize(sizeBytes), extra, downloads, shortTimestamp(createdAt))
			out = append(out, HolosPanelItem{
				ID:       id,
				Title:    title,
				Subtitle: sub,
				Status:   status,
			})
		}
		return out
	}

	pendingItems := queryPanel(StatusPending, 40)
	publishedItems := queryPanel(StatusApproved, 40)
	rejectedItems := queryPanel(StatusRejected, 40)

	editAction := HolosPanelAction{
		ID:               "edit_share",
		Label:            "编辑文档/元信息",
		Style:            "outline",
		Scope:            "item",
		ModalFetchAction: "get_share",
	}

	panels := []HolosPanel{
		{
			ID:          "share_pending",
			Title:       fmt.Sprintf("共享区待审核队列 (%d)", stats.Pending),
			Description: "用户在知明Logos 共享区提交的书籍、文档与图像，审核通过后对全站成员及游客可见；支持直接编辑正文与元信息。",
			Items:       pendingItems,
			Actions: []HolosPanelAction{
				{
					ID:      "approve_all",
					Label:   "全部通过",
					Style:   "primary",
					Scope:   "panel",
					Confirm: "确认将当前所有待审核共享内容一次性通过发布？",
				},
				{
					ID:    "approve_share",
					Label: "通过发布",
					Style: "primary",
					Scope: "item",
				},
				editAction,
				{
					ID:          "reject_share",
					Label:       "驳回",
					Style:       "outline",
					Scope:       "item",
					InputPrompt: "请填写驳回原因（将展示给提交者）：",
				},
				{
					ID:      "delete_share",
					Label:   "删除",
					Style:   "danger",
					Scope:   "item",
					Confirm: "确认永久删除此待审核项目及关联文件？",
				},
			},
		},
		{
			ID:          "share_published",
			Title:       fmt.Sprintf("共享区已发布内容 (%d)", stats.Approved),
			Description: "当前在共享区公开展示的资源（含 API 免审上传与二维码可访内容），支持随时修改文档正文、标题摘要、标签与状态。",
			Items:       publishedItems,
			Actions: []HolosPanelAction{
				editAction,
				{
					ID:          "reject_share",
					Label:       "下架驳回",
					Style:       "outline",
					Scope:       "item",
					InputPrompt: "请填写下架或驳回原因：",
				},
				{
					ID:      "delete_share",
					Label:   "彻底删除",
					Style:   "danger",
					Scope:   "item",
					Confirm: "确认从共享区永久删除此项目？外部分享链接将立即失效。",
				},
			},
		},
		{
			ID:          "share_rejected",
			Title:       fmt.Sprintf("共享区已驳回项目 (%d)", stats.Rejected),
			Description: "已被驳回或下架的共享条目，可在修正内容后重新通过发布或彻底清理。",
			Items:       rejectedItems,
			Actions: []HolosPanelAction{
				editAction,
				{
					ID:    "approve_share",
					Label: "恢复发布",
					Style: "primary",
					Scope: "item",
				},
				{
					ID:      "delete_share",
					Label:   "彻底删除",
					Style:   "danger",
					Scope:   "item",
					Confirm: "确认永久删除此驳回项目及关联文件？",
				},
			},
		},
	}
	return panels, stats
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanShareItem(row rowScanner) (*ShareItem, error) {
	var item ShareItem
	var tagsJSON string
	err := row.Scan(
		&item.ID, &item.Kind, &item.Title, &item.Description, &tagsJSON, &item.AuthorID, &item.AuthorName,
		&item.Status, &item.ReviewNote, &item.ReviewedBy, &item.ReviewedAt, &item.SizeBytes, &item.MimeType,
		&item.FileExt, &item.BookCount, &item.ChapterCount, &item.Cover, &item.SourceCollectionID, &item.SourceBookID, &item.SourceDocID,
		&item.Views, &item.Downloads, &item.Shares, &item.Likes,
		&item.CreatedAt, &item.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	_ = json.Unmarshal([]byte(tagsJSON), &item.Tags)
	if item.Tags == nil {
		item.Tags = []string{}
	}
	return &item, nil
}

func (m *Manager) attachPublisherNames(items []ShareItem) {
	if m == nil || m.store == nil || len(items) == 0 {
		return
	}
	seen := make(map[string]bool, len(items))
	ids := make([]string, 0, len(items))
	for i := range items {
		uid := strings.TrimSpace(items[i].AuthorID)
		if uid != "" && uid != "api_publisher" && uid != "local_user" && !strings.HasPrefix(uid, "client_") && !seen[uid] {
			seen[uid] = true
			ids = append(ids, uid)
		}
	}
	names := make(map[string]string, len(ids))
	if len(ids) > 0 {
		placeholders := make([]string, len(ids))
		args := make([]any, len(ids))
		for i, id := range ids {
			placeholders[i] = "?"
			args[i] = id
		}
		q := fmt.Sprintf(
			`SELECT id, COALESCE(display_name, ''), COALESCE(username, '') FROM users WHERE id IN (%s)`,
			strings.Join(placeholders, ","),
		)
		if rows, err := m.store.DB.Query(q, args...); err == nil {
			defer rows.Close()
			for rows.Next() {
				var uid, dn, un string
				if rows.Scan(&uid, &dn, &un) == nil {
					name := strings.TrimSpace(dn)
					if name == "" {
						name = strings.TrimSpace(un)
					}
					if name != "" {
						names[uid] = name
					}
				}
			}
		}
	}
	for i := range items {
		if pn := names[strings.TrimSpace(items[i].AuthorID)]; pn != "" {
			items[i].PublisherName = pn
		} else if strings.TrimSpace(items[i].PublisherName) == "" {
			items[i].PublisherName = normalizeAuthor(items[i].AuthorName)
		}
	}
}

func (m *Manager) attachPublisherName(item *ShareItem) {
	if item == nil {
		return
	}
	tmp := []ShareItem{*item}
	m.attachPublisherNames(tmp)
	item.PublisherName = tmp[0].PublisherName
}

func normalizeTags(tags []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(tags))
	for _, t := range tags {
		c := strings.TrimSpace(t)
		if c != "" && !seen[c] {
			seen[c] = true
			out = append(out, c)
		}
	}
	return out
}

func normalizeAuthor(name string) string {
	s := strings.TrimSpace(name)
	if s == "" {
		return "Logos 用户"
	}
	return s
}

func inferMarkdownTitle(content, fallback string) string {
	for _, line := range strings.Split(content, "\n") {
		trim := strings.TrimSpace(line)
		if strings.HasPrefix(trim, "# ") {
			t := strings.TrimSpace(strings.TrimPrefix(trim, "# "))
			if t != "" {
				return t
			}
		}
	}
	return fallback
}

func sumDirBytes(dir string) int64 {
	var total int64
	_ = filepath.WalkDir(dir, func(p string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			if info, err := d.Info(); err == nil {
				total += info.Size()
			}
		}
		return nil
	})
	return total
}

func formatShareSize(b int64) string {
	if b < 1024 {
		return fmt.Sprintf("%d B", b)
	}
	if b < 1024*1024 {
		return fmt.Sprintf("%.1f KB", float64(b)/1024)
	}
	return fmt.Sprintf("%.2f MB", float64(b)/(1024*1024))
}

func shortTimestamp(ts string) string {
	if len(ts) >= 16 {
		return strings.ReplaceAll(ts[:16], "T", " ")
	}
	return ts
}
