package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"strings"
	"time"
)

const localUnlockCooldown = time.Hour

func newLocalLockedError(targetType, targetID, title string) error {
	cleanTitle := strings.ReplaceAll(strings.TrimSpace(title), "|", " ")
	if cleanTitle == "" {
		cleanTitle = targetID
	}
	return fmt.Errorf("[LOGOS_LOCKED|%s|%s|%s] 「%s」已设置密码锁定，请先输入密码解锁（解锁后 1 小时内免密）", targetType, targetID, cleanTitle, cleanTitle)
}

func pbkdf2SHA256Local(password, salt []byte, iter, keyLen int) []byte {
	prf := func(key, data []byte) []byte {
		m := hmac.New(sha256.New, key)
		m.Write(data)
		return m.Sum(nil)
	}
	numBlocks := (keyLen + sha256.Size - 1) / sha256.Size
	var dk []byte
	var blockIdx [4]byte
	for block := 1; block <= numBlocks; block++ {
		binary.BigEndian.PutUint32(blockIdx[:], uint32(block))
		in := append(append([]byte(nil), salt...), blockIdx[:]...)
		u := prf(password, in)
		t := append([]byte(nil), u...)
		for i := 2; i <= iter; i++ {
			u = prf(password, u)
			for j := range t {
				t[j] ^= u[j]
			}
		}
		dk = append(dk, t...)
	}
	return dk[:keyLen]
}

func hashLocalPassword(password string) (string, error) {
	if strings.TrimSpace(password) == "" {
		return "", fmt.Errorf("密码不能为空")
	}
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	dk := pbkdf2SHA256Local([]byte(password), salt, 80000, 32)
	return fmt.Sprintf("pbkdf2$80000$%s$%s", hex.EncodeToString(salt), hex.EncodeToString(dk)), nil
}

func verifyLocalPassword(password, stored string) bool {
	parts := strings.Split(stored, "$")
	if len(parts) != 4 || parts[0] != "pbkdf2" {
		return false
	}
	salt, err := hex.DecodeString(parts[2])
	if err != nil {
		return false
	}
	want, err := hex.DecodeString(parts[3])
	if err != nil {
		return false
	}
	got := pbkdf2SHA256Local([]byte(password), salt, 80000, len(want))
	return subtle.ConstantTimeCompare(got, want) == 1
}

func (a *App) nowTime() time.Time {
	if a != nil && a.lockNowFn != nil {
		return a.lockNowFn()
	}
	return time.Now()
}

func (a *App) isCooldownActiveLocked(st *vaultState, kind, id string) (bool, int64) {
	if id == "" || st == nil || st.Cooldowns == nil {
		return false, 0
	}
	until := st.Cooldowns[kind+":"+id]
	if until > a.nowTime().UnixMilli() {
		return true, until
	}
	return false, 0
}

func (a *App) grantCooldownLocked(st *vaultState, kind, id string) int64 {
	until := a.nowTime().Add(localUnlockCooldown).UnixMilli()
	if st != nil && id != "" {
		if st.Cooldowns == nil {
			st.Cooldowns = make(map[string]int64)
		}
		st.Cooldowns[kind+":"+id] = until
	}
	return until
}

func revokeCooldownLocked(st *vaultState, kind, id string) {
	if st != nil && st.Cooldowns != nil && id != "" {
		delete(st.Cooldowns, kind+":"+id)
	}
}

func findLocalBookByID(st *vaultState, bookID string) *LocalBook {
	if st == nil || bookID == "" {
		return nil
	}
	for i := range st.Books {
		if st.Books[i].ID == bookID {
			return &st.Books[i]
		}
	}
	return nil
}

func (a *App) sanitizeLocalBookLocked(st *vaultState, b LocalBook) LocalBook {
	bookHasPw := strings.TrimSpace(b.PasswordHash) != ""
	parentCol := findLocalCollectionByID(st, b.CollectionID)
	colHasPw := parentCol != nil && strings.TrimSpace(parentCol.PasswordHash) != ""
	b.HasPassword = bookHasPw
	b.CollectionHasPassword = colHasPw
	b.PasswordHash = ""
	if !bookHasPw && !colHasPw {
		b.Locked = false
		b.UnlockedUntil = 0
		return b
	}
	var minUntil int64
	if colHasPw && parentCol != nil {
		ok, u := a.isCooldownActiveLocked(st, "collection", parentCol.ID)
		if !ok {
			b.Locked = true
			b.UnlockedUntil = 0
			return b
		}
		minUntil = u
	}
	if bookHasPw {
		ok, u := a.isCooldownActiveLocked(st, "book", b.ID)
		if !ok {
			b.Locked = true
			b.UnlockedUntil = 0
			return b
		}
		if minUntil == 0 || u < minUntil {
			minUntil = u
		}
	}
	b.Locked = false
	b.UnlockedUntil = minUntil
	return b
}

func (a *App) sanitizeLocalDocLocked(st *vaultState, d LocalDoc, stripLockedContent bool) LocalDoc {
	docHasPw := strings.TrimSpace(d.PasswordHash) != ""
	parentBook := findLocalBookByID(st, d.BookID)
	bookHasPw := parentBook != nil && strings.TrimSpace(parentBook.PasswordHash) != ""
	effColID := strings.TrimSpace(d.CollectionID)
	if parentBook != nil && strings.TrimSpace(parentBook.CollectionID) != "" {
		effColID = strings.TrimSpace(parentBook.CollectionID)
		d.CollectionID = effColID
	}
	parentCol := findLocalCollectionByID(st, effColID)
	colHasPw := parentCol != nil && strings.TrimSpace(parentCol.PasswordHash) != ""
	d.HasPassword = docHasPw
	d.BookHasPassword = bookHasPw
	d.CollectionHasPassword = colHasPw
	d.PasswordHash = ""

	if !docHasPw && !bookHasPw && !colHasPw {
		d.Locked = false
		d.UnlockedUntil = 0
		return d
	}
	var minUntil int64
	if colHasPw && parentCol != nil {
		ok, u := a.isCooldownActiveLocked(st, "collection", parentCol.ID)
		if !ok {
			d.Locked = true
			d.UnlockedUntil = 0
			if stripLockedContent {
				d.Content = ""
			}
			return d
		}
		minUntil = u
	}
	if bookHasPw {
		ok, u := a.isCooldownActiveLocked(st, "book", parentBook.ID)
		if !ok {
			d.Locked = true
			d.UnlockedUntil = 0
			if stripLockedContent {
				d.Content = ""
			}
			return d
		}
		minUntil = u
	}
	if docHasPw {
		ok, u := a.isCooldownActiveLocked(st, "doc", d.ID)
		if !ok {
			d.Locked = true
			d.UnlockedUntil = 0
			if stripLockedContent {
				d.Content = ""
			}
			return d
		}
		if minUntil == 0 || u < minUntil {
			minUntil = u
		}
	}
	d.Locked = false
	d.UnlockedUntil = minUntil
	return d
}

func (a *App) checkLocalBookUnlockedLocked(st *vaultState, b *LocalBook) error {
	if b == nil {
		return nil
	}
	if strings.TrimSpace(b.CollectionID) != "" {
		if pc := findLocalCollectionByID(st, b.CollectionID); pc != nil {
			if err := a.checkLocalCollectionUnlockedLocked(st, pc); err != nil {
				return err
			}
		}
	}
	if strings.TrimSpace(b.PasswordHash) == "" {
		return nil
	}
	if ok, _ := a.isCooldownActiveLocked(st, "book", b.ID); ok {
		return nil
	}
	return newLocalLockedError("book", b.ID, b.Title)
}

func (a *App) checkLocalDocUnlockedLocked(st *vaultState, d *LocalDoc) error {
	if d == nil {
		return nil
	}
	if parentBook := findLocalBookByID(st, d.BookID); parentBook != nil {
		if err := a.checkLocalBookUnlockedLocked(st, parentBook); err != nil {
			return err
		}
	} else if strings.TrimSpace(d.CollectionID) != "" {
		if pc := findLocalCollectionByID(st, d.CollectionID); pc != nil {
			if err := a.checkLocalCollectionUnlockedLocked(st, pc); err != nil {
				return err
			}
		}
	}
	if strings.TrimSpace(d.PasswordHash) != "" {
		if ok, _ := a.isCooldownActiveLocked(st, "doc", d.ID); !ok {
			return newLocalLockedError("doc", d.ID, d.Title)
		}
	}
	return nil
}

func (a *App) SetLocalLockClockForTest(fn func() time.Time) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.lockNowFn = fn
}

func (a *App) LocalSetBookPassword(id, newPassword, currentPassword string) (*LocalBook, error) {
	if strings.TrimSpace(newPassword) == "" {
		return nil, fmt.Errorf("密码不能为空")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Books {
		if st.Books[i].ID == id {
			if strings.TrimSpace(st.Books[i].PasswordHash) != "" && !verifyLocalPassword(currentPassword, st.Books[i].PasswordHash) {
				return nil, fmt.Errorf("当前密码错误，无法修改")
			}
			hashed, err := hashLocalPassword(newPassword)
			if err != nil {
				return nil, err
			}
			st.Books[i].PasswordHash = hashed
			revokeCooldownLocked(st, "book", st.Books[i].ID)
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalBookLocked(st, st.Books[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地书籍不存在")
}

func (a *App) LocalRemoveBookPassword(id, currentPassword string) (*LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Books {
		if st.Books[i].ID == id {
			if strings.TrimSpace(st.Books[i].PasswordHash) != "" && !verifyLocalPassword(currentPassword, st.Books[i].PasswordHash) {
				return nil, fmt.Errorf("密码错误，无法移除")
			}
			st.Books[i].PasswordHash = ""
			revokeCooldownLocked(st, "book", st.Books[i].ID)
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalBookLocked(st, st.Books[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地书籍不存在")
}

func (a *App) LocalUnlockBook(id, password string) (*LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Books {
		if st.Books[i].ID == id {
			if strings.TrimSpace(st.Books[i].PasswordHash) != "" {
				if !verifyLocalPassword(password, st.Books[i].PasswordHash) {
					return nil, fmt.Errorf("密码错误，请重试")
				}
				a.grantCooldownLocked(st, "book", st.Books[i].ID)
				_ = a.saveStateLocked(st)
			}
			clean := a.sanitizeLocalBookLocked(st, st.Books[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地书籍不存在")
}

func (a *App) LocalRelockBook(id string) (*LocalBook, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Books {
		if st.Books[i].ID == id {
			revokeCooldownLocked(st, "book", st.Books[i].ID)
			_ = a.saveStateLocked(st)
			clean := a.sanitizeLocalBookLocked(st, st.Books[i])
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地书籍不存在")
}

func (a *App) LocalSetDocPassword(id, newPassword, currentPassword string) (*LocalDoc, error) {
	if strings.TrimSpace(newPassword) == "" {
		return nil, fmt.Errorf("密码不能为空")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Docs {
		if st.Docs[i].ID == id {
			if pb := findLocalBookByID(st, st.Docs[i].BookID); pb != nil {
				if err := a.checkLocalBookUnlockedLocked(st, pb); err != nil {
					return nil, err
				}
			}
			if strings.TrimSpace(st.Docs[i].PasswordHash) != "" && !verifyLocalPassword(currentPassword, st.Docs[i].PasswordHash) {
				return nil, fmt.Errorf("当前密码错误，无法修改")
			}
			hashed, err := hashLocalPassword(newPassword)
			if err != nil {
				return nil, err
			}
			st.Docs[i].PasswordHash = hashed
			revokeCooldownLocked(st, "doc", st.Docs[i].ID)
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalDocLocked(st, st.Docs[i], true)
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地文档不存在")
}

func (a *App) LocalRemoveDocPassword(id, currentPassword string) (*LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Docs {
		if st.Docs[i].ID == id {
			if pb := findLocalBookByID(st, st.Docs[i].BookID); pb != nil {
				if err := a.checkLocalBookUnlockedLocked(st, pb); err != nil {
					return nil, err
				}
			}
			if strings.TrimSpace(st.Docs[i].PasswordHash) == "" {
				return nil, fmt.Errorf("该文档本身未单独设置密码")
			}
			if !verifyLocalPassword(currentPassword, st.Docs[i].PasswordHash) {
				return nil, fmt.Errorf("密码错误，无法移除")
			}
			st.Docs[i].PasswordHash = ""
			revokeCooldownLocked(st, "doc", st.Docs[i].ID)
			if err := a.saveStateLocked(st); err != nil {
				return nil, err
			}
			clean := a.sanitizeLocalDocLocked(st, st.Docs[i], true)
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地文档不存在")
}

func (a *App) LocalUnlockDoc(id, password string) (*LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Docs {
		if st.Docs[i].ID == id || st.Docs[i].Path == id {
			if strings.TrimSpace(st.Docs[i].PasswordHash) == "" {
				if pb := findLocalBookByID(st, st.Docs[i].BookID); pb != nil && strings.TrimSpace(pb.PasswordHash) != "" {
					if !verifyLocalPassword(password, pb.PasswordHash) {
						return nil, fmt.Errorf("密码错误，请重试")
					}
					a.grantCooldownLocked(st, "book", pb.ID)
					_ = a.saveStateLocked(st)
					clean := a.sanitizeLocalDocLocked(st, st.Docs[i], true)
					return &clean, nil
				}
				clean := a.sanitizeLocalDocLocked(st, st.Docs[i], false)
				return &clean, nil
			}
			if !verifyLocalPassword(password, st.Docs[i].PasswordHash) {
				return nil, fmt.Errorf("密码错误，请重试")
			}
			a.grantCooldownLocked(st, "doc", st.Docs[i].ID)
			_ = a.saveStateLocked(st)
			clean := a.sanitizeLocalDocLocked(st, st.Docs[i], true)
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地文档不存在")
}

func (a *App) LocalRelockDoc(id string) (*LocalDoc, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	for i := range st.Docs {
		if st.Docs[i].ID == id {
			revokeCooldownLocked(st, "doc", st.Docs[i].ID)
			_ = a.saveStateLocked(st)
			clean := a.sanitizeLocalDocLocked(st, st.Docs[i], true)
			return &clean, nil
		}
	}
	return nil, fmt.Errorf("本地文档不存在")
}

func (a *App) LocalIsShareProtected(kind, id string) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	st := a.loadStateLocked()
	if kind == "collection" {
		c := findLocalCollectionByID(st, id)
		if c != nil && strings.TrimSpace(c.PasswordHash) != "" {
			return true
		}
		for _, b := range st.Books {
			if b.CollectionID == id && strings.TrimSpace(b.PasswordHash) != "" {
				return true
			}
		}
		for _, d := range st.Docs {
			if d.CollectionID == id && strings.TrimSpace(d.PasswordHash) != "" {
				return true
			}
			if d.BookID != "" {
				if pb := findLocalBookByID(st, d.BookID); pb != nil && pb.CollectionID == id && strings.TrimSpace(d.PasswordHash) != "" {
					return true
				}
			}
		}
		return false
	}
	if kind == "book" {
		b := findLocalBookByID(st, id)
		if b != nil && strings.TrimSpace(b.PasswordHash) != "" {
			return true
		}
		if b != nil && b.CollectionID != "" {
			if pc := findLocalCollectionByID(st, b.CollectionID); pc != nil && strings.TrimSpace(pc.PasswordHash) != "" {
				return true
			}
		}
		for _, d := range st.Docs {
			if d.BookID == id && strings.TrimSpace(d.PasswordHash) != "" {
				return true
			}
		}
		return false
	}
	for _, d := range st.Docs {
		if d.ID == id {
			if strings.TrimSpace(d.PasswordHash) != "" {
				return true
			}
			effColID := strings.TrimSpace(d.CollectionID)
			if pb := findLocalBookByID(st, d.BookID); pb != nil {
				if strings.TrimSpace(pb.PasswordHash) != "" {
					return true
				}
				if effColID == "" {
					effColID = strings.TrimSpace(pb.CollectionID)
				}
			}
			if effColID != "" {
				if pc := findLocalCollectionByID(st, effColID); pc != nil && strings.TrimSpace(pc.PasswordHash) != "" {
					return true
				}
			}
			return false
		}
	}
	return false
}
