package kb

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/locks"
)

// Collection groups multiple books and/or standalone documents as a top-level KB folder,
// supporting cover art, metadata, archiving, password locking, and sharing.
type Collection struct {
	ID                   string   `json:"id"`
	Slug                 string   `json:"slug"`
	Title                string   `json:"title"`
	Author               string   `json:"author"`
	Cover                string   `json:"cover"`
	Description          string   `json:"description"`
	Tags                 []string `json:"tags"`
	SortMode             string   `json:"sort_mode"`
	BookCount            int      `json:"book_count"`
	DocCount             int      `json:"doc_count"`
	SourceShareID        string   `json:"source_share_id,omitempty"`
	SourceShareUpdatedAt string   `json:"source_share_updated_at,omitempty"`
	Archived             bool     `json:"archived"`
	ArchivedAt           string   `json:"archived_at,omitempty"`
	HasPassword          bool     `json:"has_password"`
	Locked               bool     `json:"locked"`
	UnlockedUntil        int64    `json:"unlocked_until,omitempty"`
	Storage              string   `json:"storage,omitempty"`
	CreatedAt            string   `json:"created_at"`
	UpdatedAt            string   `json:"updated_at"`
	passwordHash         string
}

type lockMetaCtx struct {
	colHashes  map[string]string
	colTitles  map[string]string
	bookHashes map[string]string
	bookTitles map[string]string
	bookCols   map[string]string
}

func (m *Manager) loadLockMetaCtxLocked(ownerID string) lockMetaCtx {
	ctx := lockMetaCtx{
		colHashes:  map[string]string{},
		colTitles:  map[string]string{},
		bookHashes: map[string]string{},
		bookTitles: map[string]string{},
		bookCols:   map[string]string{},
	}
	if rows, err := m.store.DB.Query(`SELECT id, title, COALESCE(password_hash, '') FROM collections WHERE owner_id = ?`, ownerID); err == nil {
		for rows.Next() {
			var id, title, pw string
			if rows.Scan(&id, &title, &pw) == nil {
				ctx.colHashes[id] = pw
				ctx.colTitles[id] = title
			}
		}
		_ = rows.Close()
	}
	if rows, err := m.store.DB.Query(`SELECT id, title, COALESCE(collection_id, ''), COALESCE(password_hash, '') FROM books WHERE owner_id = ?`, ownerID); err == nil {
		for rows.Next() {
			var id, title, cid, pw string
			if rows.Scan(&id, &title, &cid, &pw) == nil {
				ctx.bookHashes[id] = pw
				ctx.bookTitles[id] = title
				if strings.TrimSpace(cid) != "" {
					ctx.bookCols[id] = cid
				}
			}
		}
		_ = rows.Close()
	}
	return ctx
}

func (m *Manager) populateCollectionLockState(c *Collection, cooldowns map[string]int64) {
	if c == nil {
		return
	}
	hasPw := strings.TrimSpace(c.passwordHash) != ""
	c.HasPassword = hasPw
	if !hasPw {
		c.Locked = false
		c.UnlockedUntil = 0
		return
	}
	until := cooldowns[locks.TargetCollection+":"+c.ID]
	if until <= 0 {
		c.Locked = true
		c.UnlockedUntil = 0
		return
	}
	c.Locked = false
	c.UnlockedUntil = until
}

func (m *Manager) checkCollectionUnlockedLocked(ownerID string, c *Collection) error {
	if c == nil || strings.TrimSpace(c.passwordHash) == "" {
		return nil
	}
	return m.lockMgr.CheckCollectionUnlocked(ownerID, c.ID, c.Title, c.passwordHash)
}

func (m *Manager) isCollectionArchivedLocked(ownerID, colID string) bool {
	if strings.TrimSpace(colID) == "" {
		return false
	}
	var archInt int
	if err := m.store.DB.QueryRow(`SELECT COALESCE(archived, 0) FROM collections WHERE owner_id = ? AND id = ? LIMIT 1`, ownerID, colID).Scan(&archInt); err == nil {
		return archInt != 0
	}
	return false
}

func (m *Manager) writeCollectionMetaFile(ownerID string, c *Collection) {
	dir := filepath.Join(m.vaultFor(ownerID), ".collections", c.Slug)
	_ = os.MkdirAll(dir, 0o755)
	raw, _ := json.MarshalIndent(c, "", "  ")
	_ = os.WriteFile(filepath.Join(dir, ".logos-collection.json"), raw, 0o644)
}

func (m *Manager) getCollectionLocked(ownerID, idOrTitle string) (*Collection, error) {
	var c Collection
	var tagsRaw string
	var archInt int
	err := m.store.DB.QueryRow(`
		SELECT c.id, c.slug, c.title, c.author, c.cover, c.description, c.tags_json, COALESCE(c.sort_mode, 'manual'),
		       COALESCE(c.source_share_id, ''), COALESCE(c.source_share_updated_at, ''),
		       COALESCE(c.archived, 0), COALESCE(c.archived_at, ''), COALESCE(c.password_hash, ''), c.created_at, c.updated_at,
		       (SELECT COUNT(*) FROM books b WHERE b.collection_id = c.id AND b.owner_id = c.owner_id) AS book_count,
		       (SELECT COUNT(*) FROM documents d WHERE d.collection_id = c.id AND d.book_id = '' AND d.owner_id = c.owner_id) AS doc_count
		FROM collections c
		WHERE c.owner_id = ? AND (c.id = ? OR c.slug = ? OR c.title = ?)
		LIMIT 1
	`, ownerID, idOrTitle, idOrTitle, idOrTitle).Scan(
		&c.ID, &c.Slug, &c.Title, &c.Author, &c.Cover, &c.Description, &tagsRaw, &c.SortMode,
		&c.SourceShareID, &c.SourceShareUpdatedAt, &archInt, &c.ArchivedAt, &c.passwordHash, &c.CreatedAt, &c.UpdatedAt,
		&c.BookCount, &c.DocCount,
	)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("collection not found")
	}
	if err != nil {
		return nil, err
	}
	c.Archived = archInt != 0
	if c.SortMode == "" {
		c.SortMode = "manual"
	}
	_ = json.Unmarshal([]byte(tagsRaw), &c.Tags)
	if c.Tags == nil {
		c.Tags = []string{}
	}
	m.populateCollectionLockState(&c, m.lockMgr.ListUnlockCooldowns(ownerID))
	return &c, nil
}

func (m *Manager) ListCollectionsFor(ownerID string) ([]Collection, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	cooldowns := m.lockMgr.ListUnlockCooldowns(ownerID)
	rows, err := m.store.DB.Query(`
		SELECT c.id, c.slug, c.title, c.author, c.cover, c.description, c.tags_json, COALESCE(c.sort_mode, 'manual'),
		       COALESCE(c.source_share_id, ''), COALESCE(c.source_share_updated_at, ''),
		       COALESCE(c.archived, 0), COALESCE(c.archived_at, ''), COALESCE(c.password_hash, ''), c.created_at, c.updated_at,
		       (SELECT COUNT(*) FROM books b WHERE b.collection_id = c.id AND b.owner_id = c.owner_id) AS book_count,
		       (SELECT COUNT(*) FROM documents d WHERE d.collection_id = c.id AND d.book_id = '' AND d.owner_id = c.owner_id) AS doc_count
		FROM collections c
		WHERE c.owner_id = ?
		ORDER BY COALESCE(c.archived, 0) ASC, c.updated_at DESC
	`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Collection
	for rows.Next() {
		var c Collection
		var tagsRaw string
		var archInt int
		if err := rows.Scan(
			&c.ID, &c.Slug, &c.Title, &c.Author, &c.Cover, &c.Description, &tagsRaw, &c.SortMode,
			&c.SourceShareID, &c.SourceShareUpdatedAt, &archInt, &c.ArchivedAt, &c.passwordHash, &c.CreatedAt, &c.UpdatedAt,
			&c.BookCount, &c.DocCount,
		); err != nil {
			return nil, err
		}
		c.Archived = archInt != 0
		if c.SortMode == "" {
			c.SortMode = "manual"
		}
		_ = json.Unmarshal([]byte(tagsRaw), &c.Tags)
		if c.Tags == nil {
			c.Tags = []string{}
		}
		m.populateCollectionLockState(&c, cooldowns)
		out = append(out, c)
	}
	if out == nil {
		out = []Collection{}
	}
	return out, nil
}

func (m *Manager) GetActiveCollectionFor(ownerID, id string) (*Collection, error) {
	return m.GetCollectionForWithPolicy(ownerID, id, false)
}

func (m *Manager) GetCollectionForWithPolicy(ownerID, id string, allowArchived bool) (*Collection, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	c, err := m.getCollectionLocked(ownerID, id)
	if err != nil {
		return nil, err
	}
	if c.Archived && !allowArchived {
		return nil, ErrArchived
	}
	return c, nil
}

func (m *Manager) CreateCollectionFor(ownerID, title, author, cover, description string, tags []string) (*Collection, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	title = strings.TrimSpace(title)
	if title == "" {
		return nil, fmt.Errorf("合集名称不能为空")
	}
	cleanCover, cErr := SanitizeCoverValue(cover, "")
	if cErr != nil {
		return nil, cErr
	}
	cover = cleanCover
	if tags == nil {
		tags = []string{}
	}
	if err := m.checkQuota(ownerID, int64(len(title)+len(description)+len(cover)+256)); err != nil {
		return nil, err
	}
	slug := m.sanitizeSlug(title)
	if _, err := m.getCollectionLocked(ownerID, slug); err == nil {
		slug = slug + "_" + uuid.NewString()[:4]
	}

	now := time.Now().UTC().Format(time.RFC3339)
	c := &Collection{
		ID:          "col_" + uuid.NewString(),
		Slug:        slug,
		Title:       title,
		Author:      strings.TrimSpace(author),
		Cover:       cover,
		Description: strings.TrimSpace(description),
		Tags:        tags,
		SortMode:    "manual",
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	tagsBytes, _ := json.Marshal(c.Tags)
	_, err := m.store.DB.Exec(`
		INSERT INTO collections (id, owner_id, slug, title, author, cover, description, tags_json, sort_mode, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, c.ID, ownerID, c.Slug, c.Title, c.Author, c.Cover, c.Description, string(tagsBytes), c.SortMode, c.CreatedAt, c.UpdatedAt)
	if err != nil {
		return nil, err
	}
	m.writeCollectionMetaFile(ownerID, c)
	m.emit("kb_updated", map[string]any{"action": "collection_create", "collection": c, "owner_id": ownerID})
	return c, nil
}

func (m *Manager) UpdateCollectionFor(ownerID, id, title, author, cover, description string, tags []string) (*Collection, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	old, err := m.getCollectionLocked(ownerID, id)
	if err != nil {
		return nil, err
	}
	if old.Archived {
		return nil, ErrArchived
	}
	if err := m.checkCollectionUnlockedLocked(ownerID, old); err != nil {
		return nil, err
	}
	if strings.TrimSpace(title) != "" {
		old.Title = strings.TrimSpace(title)
	}
	if author != "" {
		old.Author = strings.TrimSpace(author)
	}
	if cover == "__CLEAR__" {
		old.Cover = ""
	} else if strings.TrimSpace(cover) != "" {
		cleanCover, cErr := SanitizeCoverValue(cover, old.Cover)
		if cErr != nil {
			return nil, cErr
		}
		if delta := int64(len(cleanCover) - len(old.Cover)); delta > 0 {
			if err := m.checkQuota(ownerID, delta); err != nil {
				return nil, err
			}
		}
		old.Cover = cleanCover
	}
	if description != "" {
		old.Description = strings.TrimSpace(description)
	}
	if tags != nil {
		old.Tags = tags
	}
	old.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	tagsBytes, _ := json.Marshal(old.Tags)

	_, err = m.store.DB.Exec(`
		UPDATE collections SET title = ?, author = ?, cover = ?, description = ?, tags_json = ?, updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, old.Title, old.Author, old.Cover, old.Description, string(tagsBytes), old.UpdatedAt, old.ID, ownerID)
	if err != nil {
		return nil, err
	}
	m.writeCollectionMetaFile(ownerID, old)
	m.emit("kb_updated", map[string]any{"action": "collection_update", "collection": old, "owner_id": ownerID})
	return old, nil
}

func (m *Manager) SetCollectionShareSourceFor(ownerID, colID, shareID, shareUpdatedAt string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, err := m.store.DB.Exec(`
		UPDATE collections SET source_share_id = ?, source_share_updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, strings.TrimSpace(shareID), strings.TrimSpace(shareUpdatedAt), colID, ownerID); err != nil {
		return err
	}
	if c, err := m.getCollectionLocked(ownerID, colID); err == nil {
		m.writeCollectionMetaFile(ownerID, c)
	}
	return nil
}

func (m *Manager) SetCollectionArchivedFor(ownerID, colID string, archived bool) (*Collection, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.setCollectionArchivedLocked(ownerID, colID, archived)
}

func (m *Manager) setCollectionArchivedLocked(ownerID, colID string, archived bool) (*Collection, error) {
	c, err := m.getCollectionLocked(ownerID, colID)
	if err != nil {
		return nil, err
	}
	if err := m.checkCollectionUnlockedLocked(ownerID, c); err != nil {
		return nil, err
	}
	now := time.Now().UTC().Format(time.RFC3339)
	archInt := 0
	archAt := ""
	if archived {
		archInt = 1
		archAt = now
	}
	if _, err := m.store.DB.Exec(`
		UPDATE collections SET archived = ?, archived_at = ?, updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, archInt, archAt, now, c.ID, ownerID); err != nil {
		return nil, err
	}
	c.Archived = archived
	c.ArchivedAt = archAt
	c.UpdatedAt = now
	m.writeCollectionMetaFile(ownerID, c)
	m.emit("kb_updated", map[string]any{"action": "collection_archive", "collection": c, "owner_id": ownerID})
	return c, nil
}

func (m *Manager) BatchSetCollectionsArchivedFor(ownerID string, colIDs []string, archived bool) ([]*Collection, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var updated []*Collection
	seen := map[string]bool{}
	for _, id := range colIDs {
		id = strings.TrimSpace(id)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		c, err := m.setCollectionArchivedLocked(ownerID, id, archived)
		if err != nil {
			return nil, err
		}
		updated = append(updated, c)
	}
	if updated == nil {
		updated = []*Collection{}
	}
	return updated, nil
}

func (m *Manager) DeleteCollectionFor(ownerID, id string, deleteContents bool) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	c, err := m.getCollectionLocked(ownerID, id)
	if err != nil {
		return err
	}
	if err := m.checkCollectionUnlockedLocked(ownerID, c); err != nil {
		return err
	}

	var bookIDs []string
	if rows, qErr := m.store.DB.Query(`SELECT id FROM books WHERE collection_id = ? AND owner_id = ?`, c.ID, ownerID); qErr == nil {
		for rows.Next() {
			var bid string
			if rows.Scan(&bid) == nil {
				bookIDs = append(bookIDs, bid)
			}
		}
		_ = rows.Close()
	}
	var standaloneDocIDs []string
	if rows, qErr := m.store.DB.Query(`SELECT id FROM documents WHERE collection_id = ? AND book_id = '' AND owner_id = ?`, c.ID, ownerID); qErr == nil {
		for rows.Next() {
			var did string
			if rows.Scan(&did) == nil {
				standaloneDocIDs = append(standaloneDocIDs, did)
			}
		}
		_ = rows.Close()
	}

	if deleteContents {
		for _, bid := range bookIDs {
			b, bErr := m.getBookLocked(ownerID, bid)
			if bErr == nil {
				if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
					return lErr
				}
			}
			// Check every chapter inside book before deleting any
			if cRows, cErr := m.store.DB.Query(`SELECT id FROM documents WHERE book_id = ? AND owner_id = ?`, bid, ownerID); cErr == nil {
				var chIDs []string
				for cRows.Next() {
					var cid string
					if cRows.Scan(&cid) == nil {
						chIDs = append(chIDs, cid)
					}
				}
				_ = cRows.Close()
				for _, cid := range chIDs {
					if d, dErr := m.getLocked(ownerID, cid); dErr == nil {
						if lErr := m.checkDocUnlockedLocked(ownerID, d); lErr != nil {
							return lErr
						}
					}
				}
			}
		}
		for _, did := range standaloneDocIDs {
			if d, dErr := m.getLocked(ownerID, did); dErr == nil {
				if lErr := m.checkDocUnlockedLocked(ownerID, d); lErr != nil {
					return lErr
				}
			}
		}
		for _, bid := range bookIDs {
			if err := m.deleteBookLocked(ownerID, bid, true); err != nil {
				return err
			}
		}
		for _, did := range standaloneDocIDs {
			if err := m.deleteLocked(ownerID, did); err != nil {
				return err
			}
		}
	} else {
		_, _ = m.store.DB.Exec(`UPDATE books SET collection_id = '' WHERE collection_id = ? AND owner_id = ?`, c.ID, ownerID)
		_, _ = m.store.DB.Exec(`UPDATE documents SET collection_id = '' WHERE collection_id = ? AND owner_id = ?`, c.ID, ownerID)
	}

	if _, err := m.store.DB.Exec(`DELETE FROM collections WHERE id = ? AND owner_id = ?`, c.ID, ownerID); err != nil {
		return err
	}
	_ = os.RemoveAll(filepath.Join(m.vaultFor(ownerID), ".collections", c.Slug))
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetCollection, c.ID)
	m.emit("kb_updated", map[string]any{"action": "collection_delete", "collection_id": c.ID, "owner_id": ownerID})
	return nil
}

func (m *Manager) MoveBookToCollectionFor(ownerID, bookID, collectionID string) (*Book, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	b, err := m.getBookLocked(ownerID, bookID)
	if err != nil {
		return nil, err
	}
	if b.Archived {
		return nil, ErrArchived
	}
	if err := m.checkBookUnlockedLocked(ownerID, b); err != nil {
		return nil, err
	}
	cleanCol := strings.TrimSpace(collectionID)
	if cleanCol != "" {
		c, cErr := m.getCollectionLocked(ownerID, cleanCol)
		if cErr != nil {
			return nil, fmt.Errorf("目标合集不存在: %s", cleanCol)
		}
		if c.Archived {
			return nil, ErrArchived
		}
		if lErr := m.checkCollectionUnlockedLocked(ownerID, c); lErr != nil {
			return nil, lErr
		}
		cleanCol = c.ID
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := m.store.DB.Exec(`UPDATE books SET collection_id = ?, updated_at = ? WHERE id = ? AND owner_id = ?`, cleanCol, now, b.ID, ownerID); err != nil {
		return nil, err
	}
	_, _ = m.store.DB.Exec(`UPDATE documents SET collection_id = ? WHERE book_id = ? AND owner_id = ?`, cleanCol, b.ID, ownerID)
	b.CollectionID = cleanCol
	b.UpdatedAt = now
	ctx := m.loadLockMetaCtxLocked(ownerID)
	m.populateBookLockState(b, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
	m.writeBookMetaFile(ownerID, b)
	m.emit("kb_updated", map[string]any{"action": "book_move", "book": b, "owner_id": ownerID})
	return b, nil
}

func (m *Manager) BatchMoveDocsToCollectionFor(ownerID string, docIDs []string, collectionID string) ([]*Document, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if len(docIDs) == 0 {
		return []*Document{}, nil
	}
	cleanCol := strings.TrimSpace(collectionID)
	if cleanCol != "" {
		c, cErr := m.getCollectionLocked(ownerID, cleanCol)
		if cErr != nil {
			return nil, fmt.Errorf("目标合集不存在: %s", cleanCol)
		}
		if c.Archived {
			return nil, ErrArchived
		}
		if lErr := m.checkCollectionUnlockedLocked(ownerID, c); lErr != nil {
			return nil, lErr
		}
		cleanCol = c.ID
	}
	var moved []*Document
	seen := map[string]bool{}
	for _, id := range docIDs {
		id = strings.TrimSpace(id)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		oldDoc, err := m.getLocked(ownerID, id)
		if err != nil {
			return nil, err
		}
		if err := m.checkDocUnlockedLocked(ownerID, oldDoc); err != nil {
			return nil, err
		}
		if m.isDocArchivedLocked(ownerID, oldDoc) {
			return nil, ErrArchived
		}
		// Move standalone or extract chapter cleanly to collection root
		updated, err := m.updateLocked(ownerID, oldDoc.ID, "", "", "", oldDoc.Title, oldDoc.Content, oldDoc.Tags, "user", "移动到合集")
		if err != nil {
			return nil, err
		}
		if _, err := m.store.DB.Exec(`UPDATE documents SET collection_id = ? WHERE id = ? AND owner_id = ?`, cleanCol, updated.ID, ownerID); err != nil {
			return nil, err
		}
		updated.CollectionID = cleanCol
		ctx := m.loadLockMetaCtxLocked(ownerID)
		m.populateDocLockState(updated, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
		moved = append(moved, updated)
	}
	m.emit("kb_updated", map[string]any{"action": "doc_move_collection", "collection_id": cleanCol, "owner_id": ownerID})
	return moved, nil
}

// --- Collection Locking & Security ---

func (m *Manager) SetCollectionPasswordFor(ownerID, colID, newPassword, currentPassword string) (*Collection, error) {
	if strings.TrimSpace(newPassword) == "" {
		return nil, locks.ErrEmptyPassword
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	c, err := m.getCollectionLocked(ownerID, colID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(c.passwordHash) != "" {
		if !locks.VerifyPassword(currentPassword, c.passwordHash) {
			return nil, locks.ErrInvalidPassword
		}
	}
	hashed, err := locks.HashPassword(newPassword)
	if err != nil {
		return nil, err
	}
	if _, err := m.store.DB.Exec(`UPDATE collections SET password_hash = ? WHERE id = ? AND owner_id = ?`, hashed, c.ID, ownerID); err != nil {
		return nil, err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetCollection, c.ID)
	c.passwordHash = hashed
	m.populateCollectionLockState(c, m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "collection_lock", "collection_id": c.ID, "has_password": true, "owner_id": ownerID})
	return c, nil
}

func (m *Manager) RemoveCollectionPasswordFor(ownerID, colID, currentPassword string) (*Collection, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c, err := m.getCollectionLocked(ownerID, colID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(c.passwordHash) == "" {
		return c, nil
	}
	if !locks.VerifyPassword(currentPassword, c.passwordHash) {
		return nil, locks.ErrInvalidPassword
	}
	if _, err := m.store.DB.Exec(`UPDATE collections SET password_hash = '' WHERE id = ? AND owner_id = ?`, c.ID, ownerID); err != nil {
		return nil, err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetCollection, c.ID)
	c.passwordHash = ""
	m.populateCollectionLockState(c, m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "collection_lock", "collection_id": c.ID, "has_password": false, "owner_id": ownerID})
	return c, nil
}

func (m *Manager) UnlockCollectionFor(ownerID, colID, password string) (*Collection, int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c, err := m.getCollectionLocked(ownerID, colID)
	if err != nil {
		return nil, 0, err
	}
	if strings.TrimSpace(c.passwordHash) == "" {
		return c, 0, nil
	}
	if !locks.VerifyPassword(password, c.passwordHash) {
		return nil, 0, locks.ErrInvalidPassword
	}
	until := m.lockMgr.GrantUnlock(ownerID, locks.TargetCollection, c.ID)
	m.populateCollectionLockState(c, m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "collection_unlock", "collection_id": c.ID, "unlocked_until": until, "owner_id": ownerID})
	return c, until, nil
}

func (m *Manager) RelockCollectionFor(ownerID, colID string) (*Collection, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c, err := m.getCollectionLocked(ownerID, colID)
	if err != nil {
		return nil, err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetCollection, c.ID)
	m.populateCollectionLockState(c, m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "collection_relock", "collection_id": c.ID, "owner_id": ownerID})
	return c, nil
}

// IsCollectionShareProtected reports whether the collection or any book/doc within it has password protection.
func (m *Manager) IsCollectionShareProtected(ownerID, colID string) (bool, string) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	c, err := m.getCollectionLocked(ownerID, colID)
	if err != nil {
		return false, ""
	}
	if strings.TrimSpace(c.passwordHash) != "" {
		return true, fmt.Sprintf("合集《%s》已设置密码，不能共享", c.Title)
	}
	var lockedBooks int
	_ = m.store.DB.QueryRow(`SELECT COUNT(*) FROM books WHERE owner_id = ? AND collection_id = ? AND COALESCE(password_hash, '') != ''`, ownerID, c.ID).Scan(&lockedBooks)
	if lockedBooks > 0 {
		return true, fmt.Sprintf("合集《%s》内含 %d 本已加密书籍，不能共享", c.Title, lockedBooks)
	}
	var lockedDocs int
	_ = m.store.DB.QueryRow(`
		SELECT COUNT(*) FROM documents
		WHERE owner_id = ? AND COALESCE(password_hash, '') != ''
		  AND (collection_id = ? OR book_id IN (SELECT id FROM books WHERE owner_id = ? AND collection_id = ?))
	`, ownerID, c.ID, ownerID, c.ID).Scan(&lockedDocs)
	if lockedDocs > 0 {
		return true, fmt.Sprintf("合集《%s》内含 %d 篇已加密文档，不能共享", c.Title, lockedDocs)
	}
	return false, ""
}

// GetActiveCollectionContentOrdered loads a collection's non-archived books (with ordered chapters)
// and standalone documents, enforcing unlock cooldown checks at collection, book, and document levels.
func (m *Manager) GetActiveCollectionContentOrdered(ownerID, colID string) (*Collection, []Book, map[string][]Document, []Document, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	c, err := m.getCollectionLocked(ownerID, colID)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	if c.Archived {
		return nil, nil, nil, nil, ErrArchived
	}
	if err := m.checkCollectionUnlockedLocked(ownerID, c); err != nil {
		return nil, nil, nil, nil, err
	}

	ctx := m.loadLockMetaCtxLocked(ownerID)
	cooldowns := m.lockMgr.ListUnlockCooldowns(ownerID)

	bRows, err := m.store.DB.Query(`
		SELECT b.id, b.slug, COALESCE(b.collection_id, ''), b.title, b.author, b.cover, b.description, b.tags_json, COALESCE(b.sort_mode, 'manual'),
		       COALESCE(b.source_share_id, ''), COALESCE(b.source_share_updated_at, ''),
		       COALESCE(b.archived, 0), COALESCE(b.archived_at, ''), COALESCE(b.password_hash, ''), b.created_at, b.updated_at,
		       (SELECT COUNT(*) FROM documents d WHERE d.book_id = b.id AND d.owner_id = b.owner_id) AS doc_count
		FROM books b
		WHERE b.owner_id = ? AND b.collection_id = ? AND COALESCE(b.archived, 0) = 0
		ORDER BY b.updated_at DESC
	`, ownerID, c.ID)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	var books []Book
	for bRows.Next() {
		var b Book
		var tagsRaw string
		var archInt int
		if sErr := bRows.Scan(&b.ID, &b.Slug, &b.CollectionID, &b.Title, &b.Author, &b.Cover, &b.Description, &tagsRaw, &b.SortMode, &b.SourceShareID, &b.SourceShareUpdatedAt, &archInt, &b.ArchivedAt, &b.passwordHash, &b.CreatedAt, &b.UpdatedAt, &b.DocCount); sErr == nil {
			b.Archived = archInt != 0
			if b.SortMode == "" {
				b.SortMode = "manual"
			}
			_ = json.Unmarshal([]byte(tagsRaw), &b.Tags)
			if b.Tags == nil {
				b.Tags = []string{}
			}
			m.populateBookLockState(&b, ctx, cooldowns)
			books = append(books, b)
		}
	}
	_ = bRows.Close()

	bookDocs := make(map[string][]Document, len(books))
	for i := range books {
		_, docs, dErr := m.getBookDocsOrderedLocked(ownerID, books[i].ID, false)
		if dErr != nil {
			return nil, nil, nil, nil, dErr
		}
		bookDocs[books[i].ID] = docs
	}

	dRows, err := m.store.DB.Query(`
		SELECT id, book_id, COALESCE(collection_id, ''), COALESCE(group_name, ''), COALESCE(sort_order, 0), path, title, content, tags_json, word_count, updated_by,
		       COALESCE(source_share_id, ''), COALESCE(source_share_updated_at, ''), COALESCE(archived, 0), COALESCE(archived_at, ''), COALESCE(password_hash, ''), created_at, updated_at
		FROM documents
		WHERE owner_id = ? AND collection_id = ? AND book_id = '' AND COALESCE(archived, 0) = 0
		ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC
	`, ownerID, c.ID)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	var standaloneDocs []Document
	for dRows.Next() {
		var d Document
		var tagsRaw string
		var archInt int
		if sErr := dRows.Scan(&d.ID, &d.BookID, &d.CollectionID, &d.GroupName, &d.SortOrder, &d.Path, &d.Title, &d.Content, &tagsRaw, &d.WordCount, &d.UpdatedBy, &d.SourceShareID, &d.SourceShareUpdatedAt, &archInt, &d.ArchivedAt, &d.passwordHash, &d.CreatedAt, &d.UpdatedAt); sErr == nil {
			d.Archived = archInt != 0
			_ = json.Unmarshal([]byte(tagsRaw), &d.Tags)
			if d.Tags == nil {
				d.Tags = []string{}
			}
			m.populateDocLockState(&d, ctx, cooldowns)
			standaloneDocs = append(standaloneDocs, d)
		}
	}
	_ = dRows.Close()

	for i := range standaloneDocs {
		if lErr := m.checkDocUnlockedLocked(ownerID, &standaloneDocs[i]); lErr != nil {
			return nil, nil, nil, nil, lErr
		}
	}

	return c, books, bookDocs, standaloneDocs, nil
}
