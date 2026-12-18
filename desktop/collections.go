package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"
)

type LocalCollection struct {
	ID                    string   `json:"id"`
	Slug                  string   `json:"slug"`
	Title                 string   `json:"title"`
	Author                string   `json:"author"`
	Cover                 string   `json:"cover"`
	Description           string   `json:"description"`
	Tags                  []string `json:"tags"`
	SortMode              string   `json:"sort_mode"`
	BookCount             int      `json:"book_count"`
	DocCount              int      `json:"doc_count"`
	SourceShareID         string   `json:"source_share_id,omitempty"`
	SourceShareUpdatedAt  string   `json:"source_share_updated_at,omitempty"`
	Archived              bool     `json:"archived,omitempty"`
	ArchivedAt            string   `json:"archived_at,omitempty"`
	HasPassword           bool     `json:"has_password,omitempty"`
	Locked                bool     `json:"locked,omitempty"`
	UnlockedUntil         int64    `json:"unlocked_until,omitempty"`
	PasswordHash          string   `json:"password_hash,omitempty"`
	Storage               string   `json:"storage"`
	CreatedAt             string   `json:"created_at"`
	UpdatedAt             string   `json:"updated_at"`
}

func findLocalCollectionByID(st *vaultState, colID string) *LocalCollection {
	if st == nil || colID == "" {
		return nil
	}
	for i := range st.Collections {
		if st.Collections[i].ID == colID {
			return &st.Collections[i]
		}
	}
	return nil
}

func (a *App) sanitizeLocalCollectionLocked(st *vaultState, c LocalCollection) LocalCollection {
	c.HasPassword = strings.TrimSpace(c.PasswordHash) != ""
	c.PasswordHash = ""
	if c.HasPassword {
		ok, until := a.isCooldownActiveLocked(st, "collection", c.ID)
		c.Locked = !ok
		c.UnlockedUntil = until
	} else {
		c.Locked = false
		c.UnlockedUntil = 0
	}
	return c
}

func (a *App) checkLocalCollectionUnlockedLocked(st *vaultState, c *LocalCollection) error {
	if c == nil || strings.TrimSpace(c.PasswordHash) == "" {
		return nil
	}
	if ok, _ := a.isCooldownActiveLocked(st, "collection", c.ID); ok {
		return nil
	}
	return newLocalLockedError("collection", c.ID, c.Title)
}

func (a *App) LocalListCollections() ([]LocalCollection, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	bookCounts := make(map[string]int)
	for _, b := range st.Books {
		if b.CollectionID != "" {
			bookCounts[b.CollectionID]++
		}
	}
	docCounts := make(map[string]int)
	for _, d := range st.Docs {
		if d.CollectionID != "" && d.BookID == "" {
			docCounts[d.CollectionID]++
		}
	}
	out := make([]LocalCollection, len(st.Collections))
	for i, c := range st.Collections {
		c.Storage = "local"
		c.BookCount = bookCounts[c.ID]
		c.DocCount = docCounts[c.ID]
		if c.SortMode == "" {
			c.SortMode = "manual"
		}
		out[i] = a.sanitizeLocalCollectionLocked(st, c)
	}
	return out, nil
}

func (a *App) LocalCreateCollection(title, author, cover, description string) (*LocalCollection, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	title = strings.TrimSpace(title)
	if title == "" {
		return nil, fmt.Errorf("合集名称不能为空")
	}
	cleanCover, err := sanitizeLocalCover(cover, "")
	if err != nil {
		return nil, err
	}
	st := a.loadStateLocked()
	slug := sanitizeVaultName(title, newShortID("col_"))
	for _, ex := range st.Collections {
		if ex.Slug == slug {
			slug = slug + "_" + newShortID("")[:4]
			break
		}
	}
	now := time.Now().UTC().Format(time.RFC3339)
	c := LocalCollection{
		ID:          newShortID("lc_"),
		Slug:        slug,
		Title:       title,
		Author:      strings.TrimSpace(author),
		Cover:       cleanCover,
		Description: strings.TrimSpace(description),
		Tags:        []string{},
		SortMode:    "manual",
		Storage:     "local",
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	dir := filepath.Join(a.vaultDir, ".collections", c.Slug)
	_ = os.MkdirAll(dir, 0o755)
	if meta, err := json.MarshalIndent(c, "", "  "); err == nil {
		_ = os.WriteFile(filepath.Join(dir, ".logos-collection.json"), meta, 0o644)
	}
	st.Collections = append([]LocalCollection{c}, st.Collections...)
	if err := a.saveStateLocked(st); err != nil {
		return nil, err
	}
	return &c, nil
}

func (a *App) LocalUpdateCollection(id, title, author, cover, description string) (*LocalCollection, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	allowArchived := a.archivePolicy.AllowReadEdit
	for i := range st.Collections {
		if st.Collections[i].ID == id {
			if st.Collections[i].Archived && !allowArchived {
				return nil, errLocalArchived
			}
			cCopy := st.Collections[i]
			if lErr := a.checkLocalCollectionUnlockedLocked(st, &cCopy); lErr != nil {
				return nil, lErr
			}
			if strings.TrimSpace(title) != "" {
				st.Collections[i].Title = strings.TrimSpace(title)
			}
			st.Collections[i].Author = strings.TrimSpace(author)
			if cover == "__CLEAR__" {
				st.Collections[i].Cover = ""
			} else if strings.TrimSpace(cover) != "" {
				cleanCover, cErr := sanitizeLocalCover(cover, st.Collections[i].Cover)
				if cErr != nil {
					return nil, cErr
				}
				st.Collections[i].Cover = cleanCover
			}
			st.Collections[i].Description = strings.TrimSpace(description)
			st.Collections[i].UpdatedAt = time.Now().UTC().Format(time.RFC3339)
			st.Collections[i].Storage = "local"
			dir := filepath.Join(a.vaultDir, ".collections", st.Collections[i].Slug)
			_ = os.MkdirAll(dir, 0o755)
			if meta, err := json.MarshalIndent(st.Collections[i], "", "  "); err == nil {
				_ = os.WriteFile(filepath.Join(dir, ".logos-collection.json"), meta, 0o644)
			}
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalCollectionLocked(st, st.Collections[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地合集不存在")
}

func (a *App) LocalDeleteCollection(id string, deleteContents bool) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	var target *LocalCollection
	for i := range st.Collections {
		if st.Collections[i].ID == id {
			cp := st.Collections[i]
			target = &cp
			break
		}
	}
	if target == nil {
		return fmt.Errorf("本地合集不存在")
	}
	if lErr := a.checkLocalCollectionUnlockedLocked(st, target); lErr != nil {
		return lErr
	}
	if deleteContents {
		for _, b := range st.Books {
			if b.CollectionID == id {
				bCopy := b
				if lErr := a.checkLocalBookUnlockedLocked(st, &bCopy); lErr != nil {
					return lErr
				}
			}
		}
		for _, d := range st.Docs {
			if d.CollectionID == id || (d.BookID != "" && findLocalBookByID(st, d.BookID) != nil && findLocalBookByID(st, d.BookID).CollectionID == id) {
				dCopy := d
				if lErr := a.checkLocalDocUnlockedLocked(st, &dCopy); lErr != nil {
					return lErr
				}
			}
		}
		delBookIDs := map[string]bool{}
		keptBooks := make([]LocalBook, 0, len(st.Books))
		for _, b := range st.Books {
			if b.CollectionID == id {
				delBookIDs[b.ID] = true
				revokeCooldownLocked(st, "book", b.ID)
				if b.Slug != "" {
					_ = os.RemoveAll(filepath.Join(a.vaultDir, b.Slug))
				}
				continue
			}
			keptBooks = append(keptBooks, b)
		}
		st.Books = keptBooks
		keptDocs := make([]LocalDoc, 0, len(st.Docs))
		for _, d := range st.Docs {
			if d.CollectionID == id || delBookIDs[d.BookID] {
				_ = os.Remove(filepath.Join(a.vaultDir, filepath.FromSlash(d.Path)))
				delete(st.Versions, d.ID)
				revokeCooldownLocked(st, "doc", d.ID)
				continue
			}
			keptDocs = append(keptDocs, d)
		}
		st.Docs = keptDocs
	} else {
		for i := range st.Books {
			if st.Books[i].CollectionID == id {
				st.Books[i].CollectionID = ""
			}
		}
		for i := range st.Docs {
			if st.Docs[i].CollectionID == id {
				st.Docs[i].CollectionID = ""
			}
		}
	}
	keptCols := make([]LocalCollection, 0, len(st.Collections))
	for _, c := range st.Collections {
		if c.ID != id {
			keptCols = append(keptCols, c)
		}
	}
	st.Collections = keptCols
	revokeCooldownLocked(st, "collection", id)
	if target.Slug != "" {
		_ = os.RemoveAll(filepath.Join(a.vaultDir, ".collections", target.Slug))
	}
	return a.saveStateLocked(st)
}

func (a *App) LocalSetCollectionArchived(id string, archived bool) (*LocalCollection, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	now := time.Now().UTC().Format(time.RFC3339)
	archAt := ""
	if archived {
		archAt = now
	}
	for i := range st.Collections {
		if st.Collections[i].ID == id {
			cCopy := st.Collections[i]
			if lErr := a.checkLocalCollectionUnlockedLocked(st, &cCopy); lErr != nil {
				return nil, lErr
			}
			st.Collections[i].Archived = archived
			st.Collections[i].ArchivedAt = archAt
			st.Collections[i].UpdatedAt = now
			st.Collections[i].Storage = "local"
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalCollectionLocked(st, st.Collections[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地合集不存在")
}

func (a *App) LocalLinkCollectionShare(colID, shareID, shareUpdatedAt string) (*LocalCollection, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Collections {
		if st.Collections[i].ID == colID {
			st.Collections[i].SourceShareID = strings.TrimSpace(shareID)
			st.Collections[i].SourceShareUpdatedAt = strings.TrimSpace(shareUpdatedAt)
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalCollectionLocked(st, st.Collections[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地合集不存在")
}

func (a *App) LocalCreateBookInCollection(collectionID, title, author, cover, description string) (*LocalBook, error) {
	b, err := a.LocalCreateBook(title, author, cover, description)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(collectionID) == "" {
		return b, nil
	}
	return a.LocalMoveBookToCollection(b.ID, collectionID)
}

func (a *App) LocalMoveBookToCollection(bookID, collectionID string) (*LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	cleanCol := strings.TrimSpace(collectionID)
	if cleanCol != "" {
		c := findLocalCollectionByID(st, cleanCol)
		if c == nil {
			return nil, fmt.Errorf("目标本地合集不存在")
		}
		if c.Archived && !a.archivePolicy.AllowReadEdit {
			return nil, errLocalArchived
		}
		if lErr := a.checkLocalCollectionUnlockedLocked(st, c); lErr != nil {
			return nil, lErr
		}
	}
	for i := range st.Books {
		if st.Books[i].ID == bookID {
			bCopy := st.Books[i]
			if lErr := a.checkLocalBookUnlockedLocked(st, &bCopy); lErr != nil {
				return nil, lErr
			}
			if st.Books[i].Archived && !a.archivePolicy.AllowReadEdit {
				return nil, errLocalArchived
			}
			st.Books[i].CollectionID = cleanCol
			st.Books[i].UpdatedAt = time.Now().UTC().Format(time.RFC3339)
			for j := range st.Docs {
				if st.Docs[j].BookID == bookID {
					st.Docs[j].CollectionID = cleanCol
				}
			}
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalBookLocked(st, st.Books[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地书籍不存在")
}

func (a *App) LocalCreateDocInCollection(collectionID, bookID, groupName, docPath, title, content string, tags []string) (*LocalDoc, error) {
	cleanCol := strings.TrimSpace(collectionID)
	if strings.TrimSpace(bookID) != "" || cleanCol == "" {
		return a.LocalCreateDoc(bookID, groupName, docPath, title, content, tags)
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	c := findLocalCollectionByID(st, cleanCol)
	if c == nil {
		return nil, fmt.Errorf("目标本地合集不存在")
	}
	if c.Archived && !a.archivePolicy.AllowReadEdit {
		return nil, errLocalArchived
	}
	if lErr := a.checkLocalCollectionUnlockedLocked(st, c); lErr != nil {
		return nil, lErr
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
	if tags == nil {
		tags = []string{}
	}
	now := time.Now().UTC().Format(time.RFC3339)
	d := LocalDoc{
		ID:           newShortID("ld_"),
		BookID:       "",
		CollectionID: c.ID,
		GroupName:    "",
		SortOrder:    len(st.Docs) + 1,
		Path:         cleanPath,
		Title:        strings.TrimSpace(title),
		Content:      content,
		Tags:         tags,
		WordCount:    utf8.RuneCountInString(content),
		UpdatedBy:    "user",
		Storage:      "local",
		CreatedAt:    now,
		UpdatedAt:    now,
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

func (a *App) LocalMoveDocsToCollection(docIDs []string, collectionID string) ([]LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	cleanCol := strings.TrimSpace(collectionID)
	if cleanCol != "" {
		c := findLocalCollectionByID(st, cleanCol)
		if c == nil {
			return nil, fmt.Errorf("目标本地合集不存在")
		}
		if c.Archived && !a.archivePolicy.AllowReadEdit {
			return nil, errLocalArchived
		}
		if lErr := a.checkLocalCollectionUnlockedLocked(st, c); lErr != nil {
			return nil, lErr
		}
	}
	targets := map[string]bool{}
	for _, id := range docIDs {
		if s := strings.TrimSpace(id); s != "" {
			targets[s] = true
		}
	}
	var out []LocalDoc
	now := time.Now().UTC().Format(time.RFC3339)
	for i := range st.Docs {
		if !targets[st.Docs[i].ID] {
			continue
		}
		dCopy := st.Docs[i]
		if lErr := a.checkLocalDocUnlockedLocked(st, &dCopy); lErr != nil {
			return nil, lErr
		}
		if isLocalDocArchived(st, dCopy) && !a.archivePolicy.AllowReadEdit {
			return nil, errLocalArchived
		}
		st.Docs[i].BookID = ""
		st.Docs[i].GroupName = ""
		st.Docs[i].CollectionID = cleanCol
		st.Docs[i].UpdatedAt = now
		out = append(out, a.sanitizeLocalDocLocked(st, st.Docs[i], true))
	}
	if err := a.saveStateLocked(st); err != nil {
		return nil, err
	}
	if out == nil {
		out = []LocalDoc{}
	}
	return out, nil
}

func (a *App) LocalSetCollectionPassword(id, newPassword, currentPassword string) (*LocalCollection, error) {
	if strings.TrimSpace(newPassword) == "" {
		return nil, fmt.Errorf("密码不能为空")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Collections {
		if st.Collections[i].ID == id {
			if strings.TrimSpace(st.Collections[i].PasswordHash) != "" && !verifyLocalPassword(currentPassword, st.Collections[i].PasswordHash) {
				return nil, fmt.Errorf("当前密码错误，无法修改")
			}
			hashed, err := hashLocalPassword(newPassword)
			if err != nil {
				return nil, err
			}
			st.Collections[i].PasswordHash = hashed
			revokeCooldownLocked(st, "collection", id)
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalCollectionLocked(st, st.Collections[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地合集不存在")
}

func (a *App) LocalRemoveCollectionPassword(id, currentPassword string) (*LocalCollection, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Collections {
		if st.Collections[i].ID == id {
			if strings.TrimSpace(st.Collections[i].PasswordHash) != "" && !verifyLocalPassword(currentPassword, st.Collections[i].PasswordHash) {
				return nil, fmt.Errorf("密码错误，无法移除")
			}
			st.Collections[i].PasswordHash = ""
			revokeCooldownLocked(st, "collection", id)
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalCollectionLocked(st, st.Collections[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地合集不存在")
}

func (a *App) LocalUnlockCollection(id, password string) (*LocalCollection, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Collections {
		if st.Collections[i].ID == id {
			if strings.TrimSpace(st.Collections[i].PasswordHash) != "" {
				if !verifyLocalPassword(password, st.Collections[i].PasswordHash) {
					return nil, fmt.Errorf("密码错误，请重试")
				}
				a.grantCooldownLocked(st, "collection", id)
				_ = a.saveStateLocked(st)
			}
			clean := a.sanitizeLocalCollectionLocked(st, st.Collections[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地合集不存在")
}

func (a *App) LocalRelockCollection(id string) (*LocalCollection, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Collections {
		if st.Collections[i].ID == id {
			revokeCooldownLocked(st, "collection", id)
			_ = a.saveStateLocked(st)
			clean := a.sanitizeLocalCollectionLocked(st, st.Collections[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地合集不存在")
}
