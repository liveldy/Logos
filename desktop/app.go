package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unicode/utf8"
)

const unifiedCloudServerURL = "https://logos.lmliheng.work"

type LocalBook struct {
	ID                    string   `json:"id"`
	Slug                  string   `json:"slug"`
	CollectionID          string   `json:"collection_id,omitempty"`
	Title                 string   `json:"title"`
	Author                string   `json:"author"`
	Cover                 string   `json:"cover"`
	Description           string   `json:"description"`
	Tags                  []string `json:"tags"`
	SortMode              string   `json:"sort_mode"`
	DocCount              int      `json:"doc_count"`
	Storage               string   `json:"storage"`
	SourceShareID         string   `json:"source_share_id,omitempty"`
	SourceShareUpdatedAt  string   `json:"source_share_updated_at,omitempty"`
	Archived              bool     `json:"archived,omitempty"`
	ArchivedAt            string   `json:"archived_at,omitempty"`
	HasPassword           bool     `json:"has_password,omitempty"`
	CollectionHasPassword bool     `json:"collection_has_password,omitempty"`
	Locked                bool     `json:"locked,omitempty"`
	UnlockedUntil         int64    `json:"unlocked_until,omitempty"`
	PasswordHash          string   `json:"password_hash,omitempty"`
	CreatedAt             string   `json:"created_at"`
	UpdatedAt             string   `json:"updated_at"`
}

type LocalDoc struct {
	ID                    string   `json:"id"`
	BookID                string   `json:"book_id"`
	CollectionID          string   `json:"collection_id,omitempty"`
	GroupName             string   `json:"group_name"`
	SortOrder             int      `json:"sort_order"`
	Path                  string   `json:"path"`
	Title                 string   `json:"title"`
	Content               string   `json:"content"`
	Tags                  []string `json:"tags"`
	WordCount             int      `json:"word_count"`
	UpdatedBy             string   `json:"updated_by"`
	Storage               string   `json:"storage"`
	SourceShareID         string   `json:"source_share_id,omitempty"`
	SourceShareUpdatedAt  string   `json:"source_share_updated_at,omitempty"`
	Archived              bool     `json:"archived,omitempty"`
	ArchivedAt            string   `json:"archived_at,omitempty"`
	HasPassword           bool     `json:"has_password,omitempty"`
	BookHasPassword       bool     `json:"book_has_password,omitempty"`
	CollectionHasPassword bool     `json:"collection_has_password,omitempty"`
	Locked                bool     `json:"locked,omitempty"`
	UnlockedUntil         int64    `json:"unlocked_until,omitempty"`
	PasswordHash          string   `json:"password_hash,omitempty"`
	CreatedAt             string   `json:"created_at"`
	UpdatedAt             string   `json:"updated_at"`
}

type LocalDocVersion struct {
	ID        string `json:"id"`
	DocID     string `json:"doc_id"`
	Content   string `json:"content"`
	Author    string `json:"author"`
	Summary   string `json:"summary"`
	CreatedAt string `json:"created_at"`
}

type vaultState struct {
	Seeded      bool                         `json:"seeded"`
	Collections []LocalCollection            `json:"collections,omitempty"`
	Books       []LocalBook                  `json:"books"`
	Docs        []LocalDoc                   `json:"docs"`
	Versions    map[string][]LocalDocVersion `json:"versions"`
	Cooldowns   map[string]int64             `json:"cooldowns,omitempty"`
}

type localArchivePolicy struct {
	AllowSearch    bool `json:"allow_search"`
	AllowReference bool `json:"allow_reference"`
	AllowReadEdit  bool `json:"allow_read_edit"`
	AllowTools     bool `json:"allow_tools"`
}

type App struct {
	ctx           context.Context
	mu            sync.Mutex
	notifyMu      sync.Mutex
	tray          *trayManager
	notifySSE     *desktopNotifySSE
	notifySender  func(title, body string) bool
	bgChecker     func() bool
	vaultDir      string
	metaPath      string
	winStatePath  string
	lastWinState  savedWindowState
	winWatchStop  chan struct{}
	archivePolicy localArchivePolicy
	lockNowFn     func() time.Time
	previewMu     sync.Mutex
	previewFiles  map[string]string
	previewOrder  []string
}

func NewApp() *App {
	return &App{}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	a.initVault()
	a.winStatePath = resolveWindowStateFilePath()
	a.lastWinState = loadSavedWindowStateFrom(a.winStatePath)
	a.startWindowStateWatcher()
	go a.cleanupStaleUpdateInstallers()
	if !isPortableEdition {
		a.initTrayAndNotify()
	}
}

func (a *App) shutdown(ctx context.Context) {
	a.stopWindowStateWatcher()
	a.persistWindowStateSnapshot(ctx)
	a.stopNotifySSE()
	if !isPortableEdition {
		a.shutdownTray()
	}
}

func (a *App) GetEditionInfo() map[string]any {
	edition := "standard"
	if isPortableEdition {
		edition = "portable"
	}
	return map[string]any{
		"edition":  edition,
		"portable": isPortableEdition,
		"version":  editionClientVersion,
		"data_dir": a.vaultDir,
	}
}

func (a *App) LocalSetArchivePolicy(allowSearch, allowRef, allowReadEdit, allowTools bool) {
	a.mu.Lock()
	a.archivePolicy = localArchivePolicy{
		AllowSearch:    allowSearch,
		AllowReference: allowRef,
		AllowReadEdit:  allowReadEdit,
		AllowTools:     allowTools,
	}
	a.mu.Unlock()
}

func (a *App) GetServerURL() string {
	return unifiedCloudServerURL
}

func newShortID(prefix string) string {
	var b [6]byte
	_, _ = rand.Read(b[:])
	return prefix + hex.EncodeToString(b[:])
}

func sanitizeVaultName(name, fallback string) string {
	s := strings.TrimSpace(strings.ReplaceAll(name, "\\", "/"))
	s = strings.ReplaceAll(s, "/", "_")
	s = regexp.MustCompile(`[<>:"|?*]+`).ReplaceAllString(s, "_")
	s = strings.Trim(s, ". ")
	if s == "" {
		return fallback
	}
	return s
}

func sanitizeVaultPath(p string) string {
	p = strings.TrimSpace(strings.ReplaceAll(p, "\\", "/"))
	p = strings.TrimLeft(p, "/")
	if p == "" {
		return "未命名笔记.md"
	}
	parts := strings.Split(p, "/")
	clean := make([]string, 0, len(parts))
	for _, seg := range parts {
		seg = strings.TrimSpace(seg)
		if seg == "" || seg == "." || seg == ".." {
			continue
		}
		seg = regexp.MustCompile(`[<>:"|?*]`).ReplaceAllString(seg, "_")
		clean = append(clean, seg)
	}
	if len(clean) == 0 {
		return "未命名笔记.md"
	}
	joined := strings.Join(clean, "/")
	low := strings.ToLower(joined)
	if !strings.HasSuffix(low, ".md") && !strings.HasSuffix(low, ".lhw") {
		joined += ".md"
	}
	return joined
}

func (a *App) ensureVaultDirs() {
	if a.vaultDir != "" {
		return
	}
	base, err := os.UserConfigDir()
	if err != nil || base == "" {
		if home, hErr := os.UserHomeDir(); hErr == nil {
			base = filepath.Join(home, "AppData", "Roaming")
		} else {
			base = os.TempDir()
		}
	}
	a.vaultDir = filepath.Join(base, editionAppDataFolder, "vault")
	_ = os.MkdirAll(a.vaultDir, 0o755)
	a.metaPath = filepath.Join(a.vaultDir, ".logos-vault.json")
}

func (a *App) loadStateLocked() *vaultState {
	a.ensureVaultDirs()
	st := &vaultState{
		Versions: make(map[string][]LocalDocVersion),
	}
	if raw, err := os.ReadFile(a.metaPath); err == nil {
		_ = json.Unmarshal(raw, st)
	}
	if st.Versions == nil {
		st.Versions = make(map[string][]LocalDocVersion)
	}
	// Sync markdown files into memory safely in case user edited directly on disk
	for i := range st.Docs {
		fp := filepath.Join(a.vaultDir, filepath.FromSlash(st.Docs[i].Path))
		if raw, err := os.ReadFile(fp); err == nil {
			st.Docs[i].Content = string(raw)
			st.Docs[i].WordCount = utf8.RuneCountInString(st.Docs[i].Content)
		}
	}
	return st
}

func (a *App) saveStateLocked(st *vaultState) error {
	a.ensureVaultDirs()
	raw, err := json.MarshalIndent(st, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(a.metaPath, raw, 0o644)
}

func (a *App) writeDocDiskLocked(relPath, content string) error {
	full := filepath.Join(a.vaultDir, filepath.FromSlash(relPath))
	if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
		return err
	}
	return os.WriteFile(full, []byte(content), 0o644)
}

func (a *App) initVault() {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	seedMarker := filepath.Join(a.vaultDir, ".logos-seeded")
	if st.Seeded || len(st.Books) > 0 || len(st.Docs) > 0 {
		if !st.Seeded {
			st.Seeded = true
			_ = a.saveStateLocked(st)
		}
		_ = os.WriteFile(seedMarker, []byte("1"), 0o644)
		return
	}
	if _, err := os.Stat(seedMarker); err == nil {
		st.Seeded = true
		_ = a.saveStateLocked(st)
		return
	}

	now := time.Now().UTC().Format(time.RFC3339)
	bookID := "local_book_welcome"
	b := LocalBook{
		ID:          bookID,
		Slug:        "控制与科学笔记",
		Title:       "控制与科学笔记",
		Author:      "本地用户",
		Cover:       "obsidian-gold",
		Description: "Logos 本地知识库",
		Tags:        []string{"本地"},
		SortMode:    "manual",
		DocCount:    1,
		Storage:     "local",
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	docContent := "# 欢迎使用 Logos\n\n您的本地文档保存于电脑磁盘目录，支持 Markdown、LaTeX 公式与各类工程矢量图形：\n\n$$\n\\mathcal{F}(\\omega) = \\int_{-\\infty}^{\\infty} f(t)\\, e^{-i\\omega t}\\,\\mathrm{d}t\n$$\n\n```sfg\ntitle: 闭环控制信号流图\ncaption: 梅森增益公式示例\nnodes: R(s), x1, x2, Y(s)\nR(s) -> x1: G_1\nx1 -> x2: G_2\nx2 -> Y(s): 1\nx2 -> x1: -H_1 | bottom\n```\n"
	docID := "local_doc_welcome"
	docPath := "控制与科学笔记/欢迎使用 Logos.md"
	d := LocalDoc{
		ID:        docID,
		BookID:    bookID,
		GroupName: "入门",
		SortOrder: 1,
		Path:      docPath,
		Title:     "欢迎使用 Logos",
		Content:   docContent,
		Tags:      []string{"指南", "LaTeX"},
		WordCount: utf8.RuneCountInString(docContent),
		UpdatedBy: "local",
		Storage:   "local",
		CreatedAt: now,
		UpdatedAt: now,
	}
	_ = a.writeDocDiskLocked(docPath, docContent)
	bookMeta, _ := json.MarshalIndent(b, "", "  ")
	_ = os.MkdirAll(filepath.Join(a.vaultDir, b.Slug), 0o755)
	_ = os.WriteFile(filepath.Join(a.vaultDir, b.Slug, ".logos-book.json"), bookMeta, 0o644)

	st.Seeded = true
	st.Books = []LocalBook{b}
	st.Docs = []LocalDoc{d}
	st.Versions[docID] = []LocalDocVersion{{
		ID:        newShortID("v_"),
		DocID:     docID,
		Content:   docContent,
		Author:    "system",
		Summary:   "初始笔记",
		CreatedAt: now,
	}}
	_ = a.saveStateLocked(st)
	_ = os.WriteFile(seedMarker, []byte("1"), 0o644)
}

func (a *App) LocalListBooks() ([]LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	counts := make(map[string]int)
	for _, d := range st.Docs {
		if d.BookID != "" {
			counts[d.BookID]++
		}
	}
	out := make([]LocalBook, len(st.Books))
	for i, b := range st.Books {
		b.Storage = "local"
		b.DocCount = counts[b.ID]
		if b.SortMode == "" {
			b.SortMode = "manual"
		}
		out[i] = a.sanitizeLocalBookLocked(st, b)
	}
	return out, nil
}

var (
	localPresetCoverRe = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
	localDataCoverRe   = regexp.MustCompile(`^data:image/(png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+$`)
)

func sanitizeLocalCover(raw, fallback string) (string, error) {
	v := strings.TrimSpace(raw)
	if v == "" {
		return fallback, nil
	}
	if len(v) > (2 << 20) {
		return "", fmt.Errorf("书籍封面图片大小超出 2MB 上限")
	}
	low := strings.ToLower(v)
	if strings.HasPrefix(low, "http://") || strings.HasPrefix(low, "https://") {
		return v, nil
	}
	if strings.HasPrefix(v, "/") && !strings.HasPrefix(v, "//") {
		return v, nil
	}
	if strings.HasPrefix(low, "data:") {
		if !localDataCoverRe.MatchString(v) {
			return "", fmt.Errorf("不支持的封面图片格式（仅支持 PNG/JPG/WebP/GIF）")
		}
		return v, nil
	}
	if !localPresetCoverRe.MatchString(v) {
		return "", fmt.Errorf("无效的封面主题名称或图片地址")
	}
	return v, nil
}

func (a *App) LocalCreateBook(title, author, cover, description string) (*LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	title = strings.TrimSpace(title)
	if title == "" {
		return nil, fmt.Errorf("书名不能为空")
	}
	cleanCover, err := sanitizeLocalCover(cover, "")
	if err != nil {
		return nil, err
	}
	cover = cleanCover
	st := a.loadStateLocked()
	slug := sanitizeVaultName(title, newShortID("book_"))
	for _, ex := range st.Books {
		if ex.Slug == slug {
			slug = slug + "_" + newShortID("")[:4]
			break
		}
	}
	now := time.Now().UTC().Format(time.RFC3339)
	b := LocalBook{
		ID:          newShortID("lb_"),
		Slug:        slug,
		Title:       title,
		Author:      strings.TrimSpace(author),
		Cover:       cover,
		Description: strings.TrimSpace(description),
		Tags:        []string{},
		SortMode:    "manual",
		DocCount:    0,
		Storage:     "local",
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	dir := filepath.Join(a.vaultDir, b.Slug)
	_ = os.MkdirAll(dir, 0o755)
	if meta, err := json.MarshalIndent(b, "", "  "); err == nil {
		_ = os.WriteFile(filepath.Join(dir, ".logos-book.json"), meta, 0o644)
	}
	st.Books = append([]LocalBook{b}, st.Books...)
	if err := a.saveStateLocked(st); err != nil {
		return nil, err
	}
	return &b, nil
}

var errLocalArchived = fmt.Errorf("该本地文档或所属书籍已归档，请先在知识库解除归档后再浏览、修改或引用")

func isLocalDocArchived(st *vaultState, d LocalDoc) bool {
	if d.Archived {
		return true
	}
	if st != nil && d.BookID != "" {
		for _, b := range st.Books {
			if b.ID == d.BookID {
				if b.Archived {
					return true
				}
				if b.CollectionID != "" && findLocalCollectionByID(st, b.CollectionID) != nil && findLocalCollectionByID(st, b.CollectionID).Archived {
					return true
				}
			}
		}
	}
	if st != nil && d.CollectionID != "" {
		if c := findLocalCollectionByID(st, d.CollectionID); c != nil && c.Archived {
			return true
		}
	}
	return false
}

func (a *App) LocalUpdateBook(id, title, author, cover, description string) (*LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	allowArchived := a.archivePolicy.AllowReadEdit
	for i := range st.Books {
		if st.Books[i].ID == id {
			if st.Books[i].Archived && !allowArchived {
				return nil, errLocalArchived
			}
			if lErr := a.checkLocalBookUnlockedLocked(st, &st.Books[i]); lErr != nil {
				return nil, lErr
			}
			if strings.TrimSpace(title) != "" {
				st.Books[i].Title = strings.TrimSpace(title)
			}
			st.Books[i].Author = strings.TrimSpace(author)
			cleanCover, cErr := sanitizeLocalCover(cover, "")
			if cErr != nil {
				return nil, cErr
			}
			st.Books[i].Cover = cleanCover
			st.Books[i].Description = strings.TrimSpace(description)
			st.Books[i].UpdatedAt = time.Now().UTC().Format(time.RFC3339)
			st.Books[i].Storage = "local"
			dir := filepath.Join(a.vaultDir, st.Books[i].Slug)
			_ = os.MkdirAll(dir, 0o755)
			if meta, err := json.MarshalIndent(st.Books[i], "", "  "); err == nil {
				_ = os.WriteFile(filepath.Join(dir, ".logos-book.json"), meta, 0o644)
			}
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			b := a.sanitizeLocalBookLocked(st, st.Books[i])
			return &b, nil
		}
	}
	return nil, fmt.Errorf("本地书籍不存在")
}

func (a *App) LocalDeleteBook(id string, deleteDocs bool) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	var targetBook *LocalBook
	for i := range st.Books {
		if st.Books[i].ID == id {
			cp := st.Books[i]
			targetBook = &cp
			break
		}
	}
	if targetBook == nil {
		return fmt.Errorf("本地书籍不存在")
	}
	if lErr := a.checkLocalBookUnlockedLocked(st, targetBook); lErr != nil {
		return lErr
	}
	if deleteDocs {
		for _, d := range st.Docs {
			if d.BookID == id {
				dCopy := d
				if lErr := a.checkLocalDocUnlockedLocked(st, &dCopy); lErr != nil {
					return lErr
				}
			}
		}
	}
	var targetSlug string
	keptBooks := make([]LocalBook, 0, len(st.Books))
	for _, b := range st.Books {
		if b.ID == id {
			targetSlug = b.Slug
			continue
		}
		keptBooks = append(keptBooks, b)
	}
	st.Books = keptBooks
	revokeCooldownLocked(st, "book", id)
	if deleteDocs {
		keptDocs := make([]LocalDoc, 0, len(st.Docs))
		for _, d := range st.Docs {
			if d.BookID == id {
				_ = os.Remove(filepath.Join(a.vaultDir, filepath.FromSlash(d.Path)))
				delete(st.Versions, d.ID)
				revokeCooldownLocked(st, "doc", d.ID)
				continue
			}
			keptDocs = append(keptDocs, d)
		}
		st.Docs = keptDocs
		if targetSlug != "" {
			_ = os.RemoveAll(filepath.Join(a.vaultDir, targetSlug))
		}
	} else {
		for i := range st.Docs {
			if st.Docs[i].BookID == id {
				st.Docs[i].BookID = ""
				st.Docs[i].GroupName = ""
				st.Docs[i].SortOrder = 0
			}
		}
		if targetSlug != "" {
			_ = os.Remove(filepath.Join(a.vaultDir, targetSlug, ".logos-book.json"))
		}
	}
	return a.saveStateLocked(st)
}

func (a *App) LocalReorderBookDocs(bookID string, docIDs []string, sortMode string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	allowArchived := a.archivePolicy.AllowReadEdit
	for _, b := range st.Books {
		if b.ID == bookID {
			if b.Archived && !allowArchived {
				return errLocalArchived
			}
			bCopy := b
			if lErr := a.checkLocalBookUnlockedLocked(st, &bCopy); lErr != nil {
				return lErr
			}
		}
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if sortMode == "manual" || sortMode == "name" || sortMode == "date" {
		for i := range st.Books {
			if st.Books[i].ID == bookID {
				st.Books[i].SortMode = sortMode
				st.Books[i].UpdatedAt = now
			}
		}
	}
	orderMap := make(map[string]int, len(docIDs))
	for idx, did := range docIDs {
		orderMap[did] = idx + 1
	}
	for i := range st.Docs {
		if st.Docs[i].BookID == bookID {
			if ord, ok := orderMap[st.Docs[i].ID]; ok {
				st.Docs[i].SortOrder = ord
			}
		}
	}
	return a.saveStateLocked(st)
}

func (a *App) LocalRenameBookGroup(bookID, oldGroup, newGroup string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	allowArchived := a.archivePolicy.AllowReadEdit
	for _, b := range st.Books {
		if b.ID == bookID {
			if b.Archived && !allowArchived {
				return errLocalArchived
			}
			bCopy := b
			if lErr := a.checkLocalBookUnlockedLocked(st, &bCopy); lErr != nil {
				return lErr
			}
		}
	}
	newGroup = strings.TrimSpace(newGroup)
	for i := range st.Docs {
		if st.Docs[i].BookID == bookID && st.Docs[i].GroupName == oldGroup {
			st.Docs[i].GroupName = newGroup
		}
	}
	return a.saveStateLocked(st)
}

func (a *App) LocalListDocs(query string) ([]LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	q := strings.ToLower(strings.TrimSpace(query))
	allowSearch := a.archivePolicy.AllowSearch
	out := make([]LocalDoc, 0, len(st.Docs))
	for _, rawDoc := range st.Docs {
		cleanDoc := a.sanitizeLocalDocLocked(st, rawDoc, true)
		if q != "" {
			if !allowSearch && isLocalDocArchived(st, rawDoc) {
				continue
			}
			if cleanDoc.Locked {
				if !strings.Contains(strings.ToLower(cleanDoc.Title), q) &&
					!strings.Contains(strings.ToLower(cleanDoc.Path), q) {
					continue
				}
			} else if !strings.Contains(strings.ToLower(rawDoc.Title), q) &&
				!strings.Contains(strings.ToLower(rawDoc.Path), q) &&
				!strings.Contains(strings.ToLower(rawDoc.Content), q) {
				continue
			}
		}
		cleanDoc.Storage = "local"
		out = append(out, cleanDoc)
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].SortOrder != out[j].SortOrder {
			return out[i].SortOrder < out[j].SortOrder
		}
		return out[i].UpdatedAt > out[j].UpdatedAt
	})
	return out, nil
}

func (a *App) LocalGetDoc(id string) (*LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	allowArchived := a.archivePolicy.AllowReadEdit
	for _, d := range st.Docs {
		if d.ID == id || d.Path == id {
			if !allowArchived && isLocalDocArchived(st, d) {
				return nil, errLocalArchived
			}
			dCopy := d
			if lErr := a.checkLocalDocUnlockedLocked(st, &dCopy); lErr != nil {
				return nil, lErr
			}
			clean := a.sanitizeLocalDocLocked(st, d, false)
			clean.Storage = "local"
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地文档不存在")
}

func (a *App) LocalCreateDoc(bookID, groupName, docPath, title, content string, tags []string) (*LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	allowArchived := a.archivePolicy.AllowReadEdit
	groupName = strings.TrimSpace(groupName)
	var bookSlug string
	for _, b := range st.Books {
		if b.ID == bookID {
			if b.Archived && !allowArchived {
				return nil, errLocalArchived
			}
			bCopy := b
			if lErr := a.checkLocalBookUnlockedLocked(st, &bCopy); lErr != nil {
				return nil, lErr
			}
			bookSlug = b.Slug
			break
		}
	}
	if bookSlug == "" {
		bookID = ""
		groupName = ""
	} else if !strings.Contains(docPath, "/") && !strings.HasPrefix(docPath, bookSlug+"/") {
		docPath = bookSlug + "/" + docPath
	}
	cleanPath := sanitizeVaultPath(docPath)
	for _, ex := range st.Docs {
		if ex.Path == cleanPath {
			stem, ext := desktopSplitDerivedDocExt(cleanPath)
			cleanPath = stem + "-" + newShortID("")[:4] + ext
			break
		}
	}
	if rErr := desktopValidateResumeKBDocument(cleanPath, content); rErr != nil {
		return nil, rErr
	}
	if strings.TrimSpace(title) == "" {
		title, _ = desktopSplitDerivedDocExt(filepath.Base(cleanPath))
	}
	maxOrder := 0
	for _, ex := range st.Docs {
		if ex.BookID == bookID && ex.SortOrder > maxOrder {
			maxOrder = ex.SortOrder
		}
	}
	if tags == nil {
		tags = []string{}
	}
	now := time.Now().UTC().Format(time.RFC3339)
	d := LocalDoc{
		ID:        newShortID("ld_"),
		BookID:    bookID,
		GroupName: groupName,
		SortOrder: maxOrder + 1,
		Path:      cleanPath,
		Title:     strings.TrimSpace(title),
		Content:   content,
		Tags:      tags,
		WordCount: utf8.RuneCountInString(content),
		UpdatedBy: "user",
		Storage:   "local",
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := a.writeDocDiskLocked(cleanPath, content); err != nil {
		return nil, err
	}
	st.Docs = append(st.Docs, d)
	st.Versions[d.ID] = []LocalDocVersion{{
		ID:        newShortID("v_"),
		DocID:     d.ID,
		Content:   content,
		Author:    "user",
		Summary:   "创建文档",
		CreatedAt: now,
	}}
	if err := a.saveStateLocked(st); err != nil {
		return nil, err
	}
	clean := a.sanitizeLocalDocLocked(st, d, false)
	return &clean, nil
}

func (a *App) LocalUpdateDoc(id, bookID, groupName, docPath, title, content string, tags []string, summary string) (*LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	idx := -1
	for i := range st.Docs {
		if st.Docs[i].ID == id {
			idx = i
			break
		}
	}
	if idx < 0 {
		return nil, fmt.Errorf("本地文档不存在")
	}
	old := st.Docs[idx]
	allowArchived := a.archivePolicy.AllowReadEdit
	if !allowArchived && isLocalDocArchived(st, old) {
		return nil, errLocalArchived
	}
	if lErr := a.checkLocalDocUnlockedLocked(st, &old); lErr != nil {
		return nil, lErr
	}
	targetBookID := old.BookID
	targetColID := old.CollectionID
	if bookID != "__KEEP__" {
		targetBookID = bookID
		targetColID = ""
		if targetBookID != "" {
			for _, b := range st.Books {
				if b.ID == targetBookID {
					if b.Archived && !allowArchived {
						return nil, errLocalArchived
					}
					bCopy := b
					if lErr := a.checkLocalBookUnlockedLocked(st, &bCopy); lErr != nil {
						return nil, lErr
					}
					targetColID = b.CollectionID
				}
			}
		}
	} else if targetBookID != "" {
		if pb := findLocalBookByID(st, targetBookID); pb != nil {
			targetColID = pb.CollectionID
		}
	}
	targetGroup := old.GroupName
	if groupName != "__KEEP__" {
		targetGroup = strings.TrimSpace(groupName)
	}
	if targetBookID == "" {
		targetGroup = ""
	}
	targetPath := old.Path
	if strings.TrimSpace(docPath) != "" {
		targetPath = sanitizeVaultPath(docPath)
	}
	if targetPath != old.Path {
		for _, ex := range st.Docs {
			if ex.ID != old.ID && ex.Path == targetPath {
				stem, ext := desktopSplitDerivedDocExt(targetPath)
				targetPath = stem + "-" + newShortID("")[:4] + ext
				break
			}
		}
	}
	if rErr := desktopValidateResumeKBDocument(targetPath, content); rErr != nil {
		return nil, rErr
	}
	if desktopHasResumeSuffix(old.Path) {
		if _, isStillResume, _ := desktopExtractResumeBlock(content); !isStillResume {
			return nil, fmt.Errorf("简历专用文档（.resume.md）内容必须保留有效简历指令")
		}
	}
	if strings.TrimSpace(title) == "" {
		title, _ = desktopSplitDerivedDocExt(filepath.Base(targetPath))
	}
	if tags == nil {
		tags = old.Tags
	}
	if tags == nil {
		tags = []string{}
	}
	if summary == "" {
		summary = "更新文档"
	}
	now := time.Now().UTC().Format(time.RFC3339)

	if targetPath != old.Path {
		_ = os.Remove(filepath.Join(a.vaultDir, filepath.FromSlash(old.Path)))
	}
	if err := a.writeDocDiskLocked(targetPath, content); err != nil {
		return nil, err
	}
	updated := LocalDoc{
		ID:                   old.ID,
		BookID:               targetBookID,
		CollectionID:         targetColID,
		GroupName:            targetGroup,
		SortOrder:            old.SortOrder,
		Path:                 targetPath,
		Title:                strings.TrimSpace(title),
		Content:              content,
		Tags:                 tags,
		WordCount:            utf8.RuneCountInString(content),
		UpdatedBy:            "user",
		Storage:              "local",
		SourceShareID:        old.SourceShareID,
		SourceShareUpdatedAt: old.SourceShareUpdatedAt,
		Archived:             old.Archived,
		ArchivedAt:           old.ArchivedAt,
		PasswordHash:         old.PasswordHash,
		CreatedAt:            old.CreatedAt,
		UpdatedAt:            now,
	}
	st.Docs[idx] = updated
	vers := append([]LocalDocVersion{{
		ID:        newShortID("v_"),
		DocID:     old.ID,
		Content:   content,
		Author:    "user",
		Summary:   summary,
		CreatedAt: now,
	}}, st.Versions[old.ID]...)
	if len(vers) > 30 {
		vers = vers[:30]
	}
	st.Versions[old.ID] = vers
	if err := a.saveStateLocked(st); err != nil {
		return nil, err
	}
	clean := a.sanitizeLocalDocLocked(st, updated, false)
	return &clean, nil
}

func (a *App) LocalLinkBookShare(bookID, shareID, shareUpdatedAt string) (*LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Books {
		if st.Books[i].ID == bookID {
			if st.Books[i].Archived {
				return nil, errLocalArchived
			}
			if strings.TrimSpace(st.Books[i].PasswordHash) != "" {
				return nil, fmt.Errorf("已设置密码的书籍不支持共享")
			}
			for _, d := range st.Docs {
				if d.BookID == bookID && strings.TrimSpace(d.PasswordHash) != "" {
					return nil, fmt.Errorf("书内包含已加密文档，不支持共享")
				}
			}
			st.Books[i].SourceShareID = strings.TrimSpace(shareID)
			st.Books[i].SourceShareUpdatedAt = strings.TrimSpace(shareUpdatedAt)
			st.Books[i].Storage = "local"
			dir := filepath.Join(a.vaultDir, st.Books[i].Slug)
			_ = os.MkdirAll(dir, 0o755)
			if meta, err := json.MarshalIndent(st.Books[i], "", "  "); err == nil {
				_ = os.WriteFile(filepath.Join(dir, ".logos-book.json"), meta, 0o644)
			}
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			b := a.sanitizeLocalBookLocked(st, st.Books[i])
			return &b, nil
		}
	}
	return nil, fmt.Errorf("本地书籍不存在")
}

func (a *App) LocalLinkDocShare(docID, shareID, shareUpdatedAt string) (*LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Docs {
		if st.Docs[i].ID == docID {
			if isLocalDocArchived(st, st.Docs[i]) {
				return nil, errLocalArchived
			}
			if strings.TrimSpace(st.Docs[i].PasswordHash) != "" {
				return nil, fmt.Errorf("已设置密码的文档不支持共享")
			}
			if pb := findLocalBookByID(st, st.Docs[i].BookID); pb != nil && strings.TrimSpace(pb.PasswordHash) != "" {
				return nil, fmt.Errorf("所属书籍已设置密码，文档不支持共享")
			}
			st.Docs[i].SourceShareID = strings.TrimSpace(shareID)
			st.Docs[i].SourceShareUpdatedAt = strings.TrimSpace(shareUpdatedAt)
			st.Docs[i].Storage = "local"
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			d := a.sanitizeLocalDocLocked(st, st.Docs[i], false)
			return &d, nil
		}
	}
	return nil, fmt.Errorf("本地文档不存在")
}

func (a *App) LocalDeleteDoc(id string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	kept := make([]LocalDoc, 0, len(st.Docs))
	found := false
	for _, d := range st.Docs {
		if d.ID == id {
			dCopy := d
			if lErr := a.checkLocalDocUnlockedLocked(st, &dCopy); lErr != nil {
				return lErr
			}
			found = true
			_ = os.Remove(filepath.Join(a.vaultDir, filepath.FromSlash(d.Path)))
			delete(st.Versions, id)
			revokeCooldownLocked(st, "doc", id)
			continue
		}
		kept = append(kept, d)
	}
	if !found {
		return fmt.Errorf("本地文档不存在")
	}
	st.Docs = kept
	return a.saveStateLocked(st)
}

func (a *App) LocalSetBookArchived(id string, archived bool) (*LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	now := time.Now().UTC().Format(time.RFC3339)
	archAt := ""
	if archived {
		archAt = now
	}
	for i := range st.Books {
		if st.Books[i].ID == id {
			if lErr := a.checkLocalBookUnlockedLocked(st, &st.Books[i]); lErr != nil {
				return nil, lErr
			}
			st.Books[i].Archived = archived
			st.Books[i].ArchivedAt = archAt
			st.Books[i].UpdatedAt = now
			st.Books[i].Storage = "local"
			dir := filepath.Join(a.vaultDir, st.Books[i].Slug)
			_ = os.MkdirAll(dir, 0o755)
			if meta, err := json.MarshalIndent(st.Books[i], "", "  "); err == nil {
				_ = os.WriteFile(filepath.Join(dir, ".logos-book.json"), meta, 0o644)
			}
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			b := a.sanitizeLocalBookLocked(st, st.Books[i])
			return &b, nil
		}
	}
	return nil, fmt.Errorf("本地书籍不存在")
}

func (a *App) LocalBatchSetBooksArchived(bookIDs []string, archived bool) ([]LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	now := time.Now().UTC().Format(time.RFC3339)
	archAt := ""
	if archived {
		archAt = now
	}
	targets := make(map[string]bool, len(bookIDs))
	for _, bid := range bookIDs {
		if strings.TrimSpace(bid) != "" {
			targets[strings.TrimSpace(bid)] = true
		}
	}
	for i := range st.Books {
		if targets[st.Books[i].ID] {
			if lErr := a.checkLocalBookUnlockedLocked(st, &st.Books[i]); lErr != nil {
				return nil, lErr
			}
		}
	}
	var updated []LocalBook
	for i := range st.Books {
		if targets[st.Books[i].ID] {
			st.Books[i].Archived = archived
			st.Books[i].ArchivedAt = archAt
			st.Books[i].UpdatedAt = now
			st.Books[i].Storage = "local"
			dir := filepath.Join(a.vaultDir, st.Books[i].Slug)
			_ = os.MkdirAll(dir, 0o755)
			if meta, err := json.MarshalIndent(st.Books[i], "", "  "); err == nil {
				_ = os.WriteFile(filepath.Join(dir, ".logos-book.json"), meta, 0o644)
			}
			updated = append(updated, a.sanitizeLocalBookLocked(st, st.Books[i]))
		}
	}
	if err := a.saveStateLocked(st); err != nil {
		return nil, err
	}
	if updated == nil {
		updated = []LocalBook{}
	}
	return updated, nil
}

func (a *App) LocalSetDocArchived(id string, archived bool) (*LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	now := time.Now().UTC().Format(time.RFC3339)
	archAt := ""
	if archived {
		archAt = now
	}
	for i := range st.Docs {
		if st.Docs[i].ID == id {
			if lErr := a.checkLocalDocUnlockedLocked(st, &st.Docs[i]); lErr != nil {
				return nil, lErr
			}
			st.Docs[i].Archived = archived
			st.Docs[i].ArchivedAt = archAt
			st.Docs[i].UpdatedAt = now
			st.Docs[i].Storage = "local"
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			d := a.sanitizeLocalDocLocked(st, st.Docs[i], true)
			return &d, nil
		}
	}
	return nil, fmt.Errorf("本地文档不存在")
}

func (a *App) LocalBatchSetDocsArchived(docIDs []string, archived bool) ([]LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	now := time.Now().UTC().Format(time.RFC3339)
	archAt := ""
	if archived {
		archAt = now
	}
	targets := make(map[string]bool, len(docIDs))
	for _, did := range docIDs {
		if strings.TrimSpace(did) != "" {
			targets[strings.TrimSpace(did)] = true
		}
	}
	for i := range st.Docs {
		if targets[st.Docs[i].ID] {
			if lErr := a.checkLocalDocUnlockedLocked(st, &st.Docs[i]); lErr != nil {
				return nil, lErr
			}
		}
	}
	var updated []LocalDoc
	for i := range st.Docs {
		if targets[st.Docs[i].ID] {
			st.Docs[i].Archived = archived
			st.Docs[i].ArchivedAt = archAt
			st.Docs[i].UpdatedAt = now
			st.Docs[i].Storage = "local"
			updated = append(updated, a.sanitizeLocalDocLocked(st, st.Docs[i], true))
		}
	}
	if err := a.saveStateLocked(st); err != nil {
		return nil, err
	}
	if updated == nil {
		updated = []LocalDoc{}
	}
	return updated, nil
}

func (a *App) LocalListVersions(docID string) ([]LocalDocVersion, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Docs {
		if st.Docs[i].ID == docID {
			if lErr := a.checkLocalDocUnlockedLocked(st, &st.Docs[i]); lErr != nil {
				return nil, lErr
			}
			break
		}
	}
	list := st.Versions[docID]
	if list == nil {
		return []LocalDocVersion{}, nil
	}
	return list, nil
}

func buildExplorerCommandLine(explorerExe, cleanTarget string, isDir bool) string {
	if isDir {
		return fmt.Sprintf(`"%s" "%s"`, explorerExe, cleanTarget)
	}
	return fmt.Sprintf(`"%s" /select,"%s"`, explorerExe, cleanTarget)
}

func revealInWindowsExplorer(target string, isDir bool) (string, error) {
	clean := filepath.Clean(target)
	if abs, err := filepath.Abs(clean); err == nil {
		clean = abs
	}
	if isDir {
		if err := os.MkdirAll(clean, 0o755); err != nil {
			return "", err
		}
	} else {
		if err := os.MkdirAll(filepath.Dir(clean), 0o755); err != nil {
			return "", err
		}
		if st, err := os.Stat(clean); err == nil && st.IsDir() {
			isDir = true
		} else if err != nil {
			clean = filepath.Dir(clean)
			isDir = true
		}
	}

	explorerExe := "explorer.exe"
	if winDir := os.Getenv("WINDIR"); winDir != "" {
		cand := filepath.Join(winDir, "explorer.exe")
		if _, err := os.Stat(cand); err == nil {
			explorerExe = cand
		}
	}
	cmd := exec.Command(explorerExe)
	// Raw CmdLine keeps `/select,"C:\...\file.md"` unspaced and avoids HideWindow SW_HIDE suppression.
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CmdLine: buildExplorerCommandLine(explorerExe, clean, isDir),
	}
	if err := cmd.Start(); err != nil {
		return "", err
	}
	return clean, nil
}

func (a *App) LocalRevealPath(kind, id string) (string, error) {
	a.mu.Lock()
	st := a.loadStateLocked()
	var matchedDoc *LocalDoc
	var target string
	isDir := false
	switch kind {
	case "book":
		for _, b := range st.Books {
			if b.ID == id {
				bCopy := b
				if lErr := a.checkLocalBookUnlockedLocked(st, &bCopy); lErr != nil {
					a.mu.Unlock()
					return "", lErr
				}
				target = filepath.Join(a.vaultDir, filepath.FromSlash(b.Slug))
				isDir = true
				break
			}
		}
	case "doc":
		for i := range st.Docs {
			if st.Docs[i].ID == id || st.Docs[i].Path == id {
				d := st.Docs[i]
				if lErr := a.checkLocalDocUnlockedLocked(st, &d); lErr != nil {
					a.mu.Unlock()
					return "", lErr
				}
				matchedDoc = &d
				target = filepath.Join(a.vaultDir, filepath.FromSlash(d.Path))
				break
			}
		}
	case "path":
		if strings.TrimSpace(id) != "" {
			clean := sanitizeVaultPath(id)
			target = filepath.Join(a.vaultDir, filepath.FromSlash(clean))
		}
	}
	if matchedDoc != nil && target != "" {
		if _, err := os.Stat(target); err != nil {
			_ = a.writeDocDiskLocked(matchedDoc.Path, matchedDoc.Content)
		}
	}
	if target == "" {
		target = a.vaultDir
		isDir = true
	}
	a.mu.Unlock()

	return revealInWindowsExplorer(target, isDir)
}

func (a *App) saveDownloadFile(filename, defaultName string, requirePDFExt bool, b64Data string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(b64Data)
	if err != nil {
		return "", err
	}
	clean := filepath.Base(strings.TrimSpace(filename))
	if clean == "" || clean == "." {
		clean = defaultName
	}
	if requirePDFExt && !strings.HasSuffix(strings.ToLower(clean), ".pdf") {
		clean += ".pdf"
	}
	// On desktop GUI, always prompt the user for destination path via native Save As dialog.
	if a.ctx != nil {
		chosen, cancelled, dlgErr := pickNativeSaveFilePath(clean)
		a.restoreMainWindowForeground()
		if dlgErr != nil {
			return "", dlgErr
		}
		if cancelled || strings.TrimSpace(chosen) == "" {
			return "", nil
		}
		if err := os.WriteFile(chosen, raw, 0o644); err != nil {
			return "", err
		}
		return chosen, nil
	}
	home, err := os.UserHomeDir()
	if err != nil {
		home = os.TempDir()
	}
	dlDir := filepath.Join(home, "Downloads", "Logos")
	_ = os.MkdirAll(dlDir, 0o755)
	outPath := filepath.Join(dlDir, clean)
	if err := os.WriteFile(outPath, raw, 0o644); err != nil {
		return "", err
	}
	return outPath, nil
}

// SaveAndRevealPDF writes base64 PDF data into the user's Downloads/Logos folder and reveals it in Explorer.
func (a *App) SaveAndRevealPDF(filename string, b64Data string) (string, error) {
	return a.saveDownloadFile(filename, "logos_export.pdf", true, b64Data)
}

// SaveFileAndReveal writes base64 shared asset/archive data into Downloads/Logos and reveals it in Explorer.
func (a *App) SaveFileAndReveal(filename string, b64Data string) (string, error) {
	return a.saveDownloadFile(filename, "logos_share.bin", false, b64Data)
}

func (a *App) updateDownloadDir() string {
	base, err := os.UserConfigDir()
	if err != nil || base == "" {
		base = os.TempDir()
	}
	dir := filepath.Join(base, editionAppDataFolder, "updates")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

// GetUpdateDownloadDir returns the directory where in-app desktop update installers are cached.
func (a *App) GetUpdateDownloadDir() string {
	return a.updateDownloadDir()
}

var reUpdateInstallerVer = regexp.MustCompile(`(?i)^Logos-(?:Portable-)?v([0-9]+\.[0-9]+\.[0-9]+)(?:-Setup)?\.exe$`)

func compareSimpleSemver(a, b string) int {
	pa := strings.Split(strings.TrimPrefix(strings.TrimSpace(a), "v"), ".")
	pb := strings.Split(strings.TrimPrefix(strings.TrimSpace(b), "v"), ".")
	for i := 0; i < 3; i++ {
		var va, vb int
		if i < len(pa) {
			va, _ = strconv.Atoi(strings.TrimSpace(pa[i]))
		}
		if i < len(pb) {
			vb, _ = strconv.Atoi(strings.TrimSpace(pb[i]))
		}
		if va != vb {
			if va > vb {
				return 1
			}
			return -1
		}
	}
	return 0
}

func (a *App) cleanupStaleUpdateInstallers() {
	selfExe, _ := os.Executable()
	selfAbs, _ := filepath.Abs(selfExe)

	dirs := []string{a.updateDownloadDir()}
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		dirs = append(dirs, filepath.Join(home, "Downloads", "Logos"))
	}
	for _, dir := range dirs {
		entries, err := os.ReadDir(dir)
		if err != nil {
			continue
		}
		for _, ent := range entries {
			if ent.IsDir() {
				continue
			}
			name := ent.Name()
			m := reUpdateInstallerVer.FindStringSubmatch(name)
			if len(m) < 2 {
				continue
			}
			isPortFile := strings.Contains(strings.ToLower(name), "portable")
			if isPortFile != isPortableEdition {
				continue
			}
			if compareSimpleSemver(m[1], editionClientVersion) <= 0 {
				cand := filepath.Join(dir, name)
				if candAbs, err := filepath.Abs(cand); err == nil && selfAbs != "" && strings.EqualFold(candAbs, selfAbs) {
					continue
				}
				_ = os.Remove(cand)
			}
		}
	}
}

// DownloadAndOpenUpdate downloads the latest desktop installer from the unified server or GitHub Releases and launches/reveals it cleanly.
func (a *App) DownloadAndOpenUpdate(url, filename string) (string, error) {
	if !strings.HasPrefix(url, unifiedCloudServerURL+"/downloads/") && !strings.HasPrefix(url, "https://github.com/liveldy/Logos/") {
		return "", fmt.Errorf("不受信任的更新下载地址")
	}
	dlDir := a.updateDownloadDir()
	clean := filepath.Base(strings.TrimSpace(filename))
	if clean == "" || clean == "." {
		clean = "Logos-vlatest-Setup.exe"
	}
	outPath := filepath.Join(dlDir, clean)

	c := &http.Client{Timeout: 5 * time.Minute}
	resp, err := c.Get(url)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return "", fmt.Errorf("下载更新失败: HTTP %d", resp.StatusCode)
	}
	out, err := os.Create(outPath)
	if err != nil {
		return "", err
	}
	totalBytes := resp.ContentLength
	var received int64
	lastEmit := time.Time{}
	buf := make([]byte, 32*1024)
	for {
		n, rErr := resp.Body.Read(buf)
		if n > 0 {
			if _, wErr := out.Write(buf[:n]); wErr != nil {
				_ = out.Close()
				return "", wErr
			}
			received += int64(n)
			if time.Since(lastEmit) >= 120*time.Millisecond {
				pct := 0
				if totalBytes > 0 {
					pct = int((received * 100) / totalBytes)
					if pct > 100 {
						pct = 100
					}
				}
				a.emitUpdateDownloadProgress(clean, received, totalBytes, pct, false, "")
				lastEmit = time.Now()
			}
		}
		if rErr == io.EOF {
			break
		}
		if rErr != nil {
			_ = out.Close()
			a.emitUpdateDownloadProgress(clean, received, totalBytes, 0, true, rErr.Error())
			return "", rErr
		}
	}
	_ = out.Close()
	a.emitUpdateDownloadProgress(clean, received, totalBytes, 100, true, "")

	if !isPortableEdition && strings.HasSuffix(strings.ToLower(outPath), ".exe") {
		if lErr := launchDetachedExecutable(outPath); lErr != nil {
			_, _ = revealInWindowsExplorer(outPath, false)
			return outPath, lErr
		}
	} else {
		_, _ = revealInWindowsExplorer(outPath, false)
	}
	return outPath, nil
}
