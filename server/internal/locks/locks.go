package locks

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"logos-server/internal/db"
)

const UnlockCooldown = time.Hour

const (
	TargetDoc        = "doc"
	TargetBook       = "book"
	TargetCollection = "collection"
	TargetVault      = "vault"
)

var (
	ErrLocked               = errors.New("资源已设置密码锁定，请先输入密码解锁")
	ErrInvalidPassword      = errors.New("密码错误，请重试")
	ErrEmptyPassword        = errors.New("密码不能为空")
	ErrShareLockedForbidden = errors.New("已设置密码的文档、书籍或资源不支持共享，请先移除密码")
)

// LockedError carries structured metadata so HTTP handlers and AI tools can prompt the user directly.
type LockedError struct {
	TargetType string `json:"target_type"` // doc | book | collection | vault
	TargetID   string `json:"target_id"`
	Scope      string `json:"scope,omitempty"`
	RelPath    string `json:"rel_path,omitempty"`
	Title      string `json:"title,omitempty"`
}

func (e *LockedError) Error() string {
	label := strings.TrimSpace(e.Title)
	if label == "" {
		label = e.TargetID
	}
	if label == "" && e.RelPath != "" {
		label = e.RelPath
	}
	return fmt.Sprintf("「%s」已加密保护，请先验证密码（解锁后 1 小时内免密）", label)
}

func (e *LockedError) Is(target error) bool {
	return target == ErrLocked
}

func AsLockedError(err error) (*LockedError, bool) {
	var le *LockedError
	if errors.As(err, &le) && le != nil {
		return le, true
	}
	return nil, false
}

// PBKDF2SHA256 derives key material with HMAC-SHA256.
func PBKDF2SHA256(password, salt []byte, iter, keyLen int) []byte {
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

// HashPassword produces a salted PBKDF2-SHA256 password hash string.
func HashPassword(password string) (string, error) {
	if password == "" {
		return "", ErrEmptyPassword
	}
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	dk := PBKDF2SHA256([]byte(password), salt, 80000, 32)
	return fmt.Sprintf("pbkdf2$80000$%s$%s", hex.EncodeToString(salt), hex.EncodeToString(dk)), nil
}

// VerifyPassword verifies a plaintext password against a stored PBKDF2 hash in constant time.
func VerifyPassword(password, stored string) bool {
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
	got := PBKDF2SHA256([]byte(password), salt, 80000, len(want))
	return subtle.ConstantTimeCompare(got, want) == 1
}

// CleanVaultRel normalizes a relative path inside a Resource Vault scope.
func CleanVaultRel(rel string) string {
	norm := strings.ReplaceAll(strings.TrimSpace(rel), "\\", "/")
	var kept []string
	for _, seg := range strings.Split(norm, "/") {
		seg = strings.TrimSpace(seg)
		if seg == "" || seg == "." || seg == ".." {
			continue
		}
		kept = append(kept, seg)
	}
	return strings.Join(kept, "/")
}

func VaultKey(scope, rel string) string {
	s := strings.ToLower(strings.TrimSpace(scope))
	r := CleanVaultRel(rel)
	if r == "" {
		return s + ":"
	}
	return s + ":" + r
}

func vaultPathChain(rel string) []string {
	clean := CleanVaultRel(rel)
	if clean == "" {
		return nil
	}
	parts := strings.Split(clean, "/")
	out := make([]string, 0, len(parts))
	for i := 1; i <= len(parts); i++ {
		out = append(out, strings.Join(parts[:i], "/"))
	}
	return out
}

type VaultLockState struct {
	OwnHasPassword bool
	HasPassword    bool
	Locked         bool
	UnlockedUntil  int64 // Unix milliseconds
	EffectivePath  string
}

type Manager struct {
	mu    sync.Mutex
	store *db.Store
	nowFn func() time.Time
}

func NewManager(store *db.Store) *Manager {
	return &Manager{
		store: store,
		nowFn: time.Now,
	}
}

// SetClockForTest overrides the wall-clock source for deterministic unit testing.
func (m *Manager) SetClockForTest(fn func() time.Time) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if fn == nil {
		m.nowFn = time.Now
	} else {
		m.nowFn = fn
	}
}

func (m *Manager) now() time.Time {
	if m != nil && m.nowFn != nil {
		return m.nowFn()
	}
	return time.Now()
}

func (m *Manager) nowMs() int64 {
	return m.now().UnixMilli()
}

// ListUnlockCooldowns returns active (not expired) unlock cooldowns for ownerID keyed as "<kind>:<key>".
func (m *Manager) ListUnlockCooldowns(ownerID string) map[string]int64 {
	out := map[string]int64{}
	if m == nil || m.store == nil || m.store.DB == nil {
		return out
	}
	now := m.nowMs()
	rows, err := m.store.DB.Query(`
		SELECT target_kind, target_key, unlocked_until
		FROM unlock_cooldowns
		WHERE owner_id = ? AND unlocked_until > ?
	`, ownerID, now)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var kind, key string
		var until int64
		if rows.Scan(&kind, &key, &until) == nil {
			out[kind+":"+key] = until
		}
	}
	return out
}

func (m *Manager) IsUnlocked(ownerID, kind, key string) (bool, int64) {
	if m == nil || m.store == nil || m.store.DB == nil || key == "" {
		return false, 0
	}
	var until int64
	err := m.store.DB.QueryRow(`
		SELECT unlocked_until FROM unlock_cooldowns
		WHERE owner_id = ? AND target_kind = ? AND target_key = ?
	`, ownerID, kind, key).Scan(&until)
	if err != nil {
		return false, 0
	}
	if until > m.nowMs() {
		return true, until
	}
	return false, 0
}

func (m *Manager) GrantUnlock(ownerID, kind, key string) int64 {
	until := m.now().Add(UnlockCooldown).UnixMilli()
	if m == nil || m.store == nil || m.store.DB == nil || key == "" {
		return until
	}
	_, _ = m.store.DB.Exec(`
		INSERT INTO unlock_cooldowns (owner_id, target_kind, target_key, unlocked_until)
		VALUES (?, ?, ?, ?)
		ON CONFLICT(owner_id, target_kind, target_key) DO UPDATE SET unlocked_until = excluded.unlocked_until
	`, ownerID, kind, key, until)
	return until
}

func (m *Manager) RevokeUnlock(ownerID, kind, key string) {
	if m == nil || m.store == nil || m.store.DB == nil || key == "" {
		return
	}
	_, _ = m.store.DB.Exec(`
		DELETE FROM unlock_cooldowns WHERE owner_id = ? AND target_kind = ? AND target_key = ?
	`, ownerID, kind, key)
}

// EvalDocState computes effective lock status for a document considering its own hash and parent book hash.
func EvalDocState(docID string, docHasPw bool, bookID string, bookHasPw bool, cooldowns map[string]int64) (hasPw bool, locked bool, unlockedUntil int64) {
	return EvalDocStateWithCollection(docID, docHasPw, bookID, bookHasPw, "", false, cooldowns)
}

// EvalBookState computes effective lock status for a book considering its own hash and parent collection hash.
func EvalBookState(bookID string, bookHasPw bool, colID string, colHasPw bool, cooldowns map[string]int64) (hasPw bool, locked bool, unlockedUntil int64) {
	hasPw = bookHasPw
	if !bookHasPw && !colHasPw {
		return false, false, 0
	}
	var minUntil int64
	if colHasPw && colID != "" {
		u := cooldowns[TargetCollection+":"+colID]
		if u <= 0 {
			return hasPw, true, 0
		}
		minUntil = u
	}
	if bookHasPw && bookID != "" {
		u := cooldowns[TargetBook+":"+bookID]
		if u <= 0 {
			return hasPw, true, 0
		}
		if minUntil == 0 || u < minUntil {
			minUntil = u
		}
	}
	return hasPw, false, minUntil
}

// EvalDocStateWithCollection computes effective lock status for a document considering its own hash, parent book hash, and ancestor collection hash.
func EvalDocStateWithCollection(docID string, docHasPw bool, bookID string, bookHasPw bool, colID string, colHasPw bool, cooldowns map[string]int64) (hasPw bool, locked bool, unlockedUntil int64) {
	hasPw = docHasPw
	if !docHasPw && !bookHasPw && !colHasPw {
		return false, false, 0
	}
	var minUntil int64
	if colHasPw && colID != "" {
		u := cooldowns[TargetCollection+":"+colID]
		if u <= 0 {
			return hasPw, true, 0
		}
		minUntil = u
	}
	if bookHasPw && bookID != "" {
		u := cooldowns[TargetBook+":"+bookID]
		if u <= 0 {
			return hasPw, true, 0
		}
		if minUntil == 0 || u < minUntil {
			minUntil = u
		}
	}
	if docHasPw && docID != "" {
		u := cooldowns[TargetDoc+":"+docID]
		if u <= 0 {
			return hasPw, true, 0
		}
		if minUntil == 0 || u < minUntil {
			minUntil = u
		}
	}
	return hasPw, false, minUntil
}

// CheckCollectionUnlocked ensures a collection is unlocked if it has a password hash.
func (m *Manager) CheckCollectionUnlocked(ownerID, colID, colTitle, colPwHash string) error {
	if strings.TrimSpace(colPwHash) == "" {
		return nil
	}
	if ok, _ := m.IsUnlocked(ownerID, TargetCollection, colID); ok {
		return nil
	}
	return &LockedError{
		TargetType: TargetCollection,
		TargetID:   colID,
		Title:      colTitle,
	}
}

// CheckBookUnlocked ensures a book is unlocked if it has a password hash.
func (m *Manager) CheckBookUnlocked(ownerID, bookID, bookTitle, bookPwHash string) error {
	if strings.TrimSpace(bookPwHash) == "" {
		return nil
	}
	if ok, _ := m.IsUnlocked(ownerID, TargetBook, bookID); ok {
		return nil
	}
	return &LockedError{
		TargetType: TargetBook,
		TargetID:   bookID,
		Title:      bookTitle,
	}
}

// CheckDocUnlocked verifies parent book (if password-protected) and document itself (if password-protected) are unlocked.
func (m *Manager) CheckDocUnlocked(ownerID, docID, docTitle, docPwHash, bookID, bookTitle, bookPwHash string) error {
	if bookID != "" && strings.TrimSpace(bookPwHash) != "" {
		if ok, _ := m.IsUnlocked(ownerID, TargetBook, bookID); !ok {
			return &LockedError{
				TargetType: TargetBook,
				TargetID:   bookID,
				Title:      bookTitle,
			}
		}
	}
	if strings.TrimSpace(docPwHash) != "" {
		if ok, _ := m.IsUnlocked(ownerID, TargetDoc, docID); !ok {
			return &LockedError{
				TargetType: TargetDoc,
				TargetID:   docID,
				Title:      docTitle,
			}
		}
	}
	return nil
}

// ListVaultLocks loads all resource vault locks for ownerID keyed as "<scope>:<rel_path>".
func (m *Manager) ListVaultLocks(ownerID string) map[string]bool {
	out := map[string]bool{}
	if m == nil || m.store == nil || m.store.DB == nil {
		return out
	}
	rows, err := m.store.DB.Query(`SELECT scope, rel_path FROM resource_locks WHERE owner_id = ?`, ownerID)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var scope, rel string
		if rows.Scan(&scope, &rel) == nil {
			out[VaultKey(scope, rel)] = true
		}
	}
	return out
}

// EvalVaultState computes direct + inherited folder lock status using preloaded lock and cooldown maps.
func EvalVaultState(scope, rel string, vaultLocks map[string]bool, cooldowns map[string]int64) VaultLockState {
	clean := CleanVaultRel(rel)
	if clean == "" || len(vaultLocks) == 0 {
		return VaultLockState{}
	}
	chain := vaultPathChain(clean)
	ownKey := VaultKey(scope, clean)
	own := vaultLocks[ownKey]

	hasAny := false
	locked := false
	var minUntil int64
	effectivePath := ""

	for _, p := range chain {
		k := VaultKey(scope, p)
		if !vaultLocks[k] {
			continue
		}
		hasAny = true
		u := cooldowns[TargetVault+":"+k]
		if u <= 0 {
			if !locked {
				locked = true
				effectivePath = p
			}
		} else if minUntil == 0 || u < minUntil {
			minUntil = u
		}
	}
	if locked {
		minUntil = 0
	}
	return VaultLockState{
		OwnHasPassword: own,
		HasPassword:    hasAny,
		Locked:         locked,
		UnlockedUntil:  minUntil,
		EffectivePath:  effectivePath,
	}
}

func (m *Manager) getVaultHash(ownerID, scope, rel string) string {
	if m == nil || m.store == nil || m.store.DB == nil {
		return ""
	}
	var h string
	_ = m.store.DB.QueryRow(`
		SELECT password_hash FROM resource_locks
		WHERE owner_id = ? AND scope = ? AND rel_path = ?
	`, ownerID, strings.ToLower(strings.TrimSpace(scope)), CleanVaultRel(rel)).Scan(&h)
	return h
}

func (m *Manager) CheckVaultUnlocked(ownerID, scope, rel string) error {
	if m == nil || m.store == nil || m.store.DB == nil {
		return nil
	}
	scope = strings.ToLower(strings.TrimSpace(scope))
	chain := vaultPathChain(rel)
	if len(chain) == 0 {
		return nil
	}
	vaultLocks := m.ListVaultLocks(ownerID)
	cooldowns := m.ListUnlockCooldowns(ownerID)
	st := EvalVaultState(scope, rel, vaultLocks, cooldowns)
	if st.Locked {
		targetRel := st.EffectivePath
		if targetRel == "" {
			targetRel = CleanVaultRel(rel)
		}
		return &LockedError{
			TargetType: TargetVault,
			TargetID:   VaultKey(scope, targetRel),
			Scope:      scope,
			RelPath:    targetRel,
			Title:      filepath.Base(targetRel),
		}
	}
	return nil
}

// CheckVaultTreeUnlocked ensures the path, its ancestors, and (if isDir) any locked child paths inside it are unlocked.
func (m *Manager) CheckVaultTreeUnlocked(ownerID, scope, rel string, isDir bool) error {
	if err := m.CheckVaultUnlocked(ownerID, scope, rel); err != nil {
		return err
	}
	if !isDir || m == nil || m.store == nil || m.store.DB == nil {
		return nil
	}
	scope = strings.ToLower(strings.TrimSpace(scope))
	clean := CleanVaultRel(rel)
	prefix := clean + "/%"
	rows, err := m.store.DB.Query(`
		SELECT rel_path FROM resource_locks
		WHERE owner_id = ? AND scope = ? AND rel_path LIKE ?
	`, ownerID, scope, prefix)
	if err != nil {
		return nil
	}
	var childRels []string
	for rows.Next() {
		var cr string
		if rows.Scan(&cr) == nil {
			childRels = append(childRels, cr)
		}
	}
	rows.Close()
	for _, cr := range childRels {
		vk := VaultKey(scope, cr)
		if ok, _ := m.IsUnlocked(ownerID, TargetVault, vk); !ok {
			return &LockedError{
				TargetType: TargetVault,
				TargetID:   vk,
				Scope:      scope,
				RelPath:    cr,
				Title:      filepath.Base(cr),
			}
		}
	}
	return nil
}

func (m *Manager) CheckScopeClearAllowed(ownerID, scope string) error {
	if m == nil || m.store == nil || m.store.DB == nil {
		return nil
	}
	scope = strings.ToLower(strings.TrimSpace(scope))
	rows, err := m.store.DB.Query(`SELECT rel_path FROM resource_locks WHERE owner_id = ? AND scope = ?`, ownerID, scope)
	if err != nil {
		return nil
	}
	var rels []string
	for rows.Next() {
		var r string
		if rows.Scan(&r) == nil {
			rels = append(rels, r)
		}
	}
	rows.Close()
	for _, r := range rels {
		vk := VaultKey(scope, r)
		if ok, _ := m.IsUnlocked(ownerID, TargetVault, vk); !ok {
			return &LockedError{
				TargetType: TargetVault,
				TargetID:   vk,
				Scope:      scope,
				RelPath:    r,
				Title:      filepath.Base(r),
			}
		}
	}
	return nil
}

func (m *Manager) IsVaultPathProtected(ownerID, scope, rel string) bool {
	if m == nil || m.store == nil || m.store.DB == nil {
		return false
	}
	scope = strings.ToLower(strings.TrimSpace(scope))
	clean := CleanVaultRel(rel)
	if clean == "" {
		return false
	}
	vaultLocks := m.ListVaultLocks(ownerID)
	for _, p := range vaultPathChain(clean) {
		if vaultLocks[VaultKey(scope, p)] {
			return true
		}
	}
	return false
}

func (m *Manager) SetVaultLock(ownerID, scope, rel, password, currentPassword string) error {
	if m == nil || m.store == nil || m.store.DB == nil {
		return fmt.Errorf("lock service unavailable")
	}
	scope = strings.ToLower(strings.TrimSpace(scope))
	clean := CleanVaultRel(rel)
	if (scope != "uploads" && scope != "artifacts") || clean == "" {
		return fmt.Errorf("无效的资源仓路径")
	}
	if err := m.CheckVaultUnlocked(ownerID, scope, clean); err != nil {
		existing := m.getVaultHash(ownerID, scope, clean)
		if existing == "" || !VerifyPassword(currentPassword, existing) {
			return err
		}
	}
	existing := m.getVaultHash(ownerID, scope, clean)
	if existing != "" && !VerifyPassword(currentPassword, existing) {
		return ErrInvalidPassword
	}
	hash, err := HashPassword(password)
	if err != nil {
		return err
	}
	now := m.now().UTC().Format(time.RFC3339)
	if _, err := m.store.DB.Exec(`
		INSERT INTO resource_locks (owner_id, scope, rel_path, password_hash, updated_at)
		VALUES (?, ?, ?, ?, ?)
		ON CONFLICT(owner_id, scope, rel_path) DO UPDATE SET password_hash = excluded.password_hash, updated_at = excluded.updated_at
	`, ownerID, scope, clean, hash, now); err != nil {
		return err
	}
	m.RevokeUnlock(ownerID, TargetVault, VaultKey(scope, clean))
	return nil
}

func (m *Manager) UnlockVault(ownerID, scope, rel, password string) (int64, error) {
	scope = strings.ToLower(strings.TrimSpace(scope))
	clean := CleanVaultRel(rel)
	chain := vaultPathChain(clean)
	if len(chain) == 0 {
		return 0, fmt.Errorf("无效的资源仓路径")
	}
	// Find the first locked ancestor or exact item, or verify exact item hash.
	vaultLocks := m.ListVaultLocks(ownerID)
	cooldowns := m.ListUnlockCooldowns(ownerID)
	st := EvalVaultState(scope, clean, vaultLocks, cooldowns)
	if !st.HasPassword {
		return m.now().Add(UnlockCooldown).UnixMilli(), nil
	}
	targetRel := clean
	if st.EffectivePath != "" {
		targetRel = st.EffectivePath
	} else {
		for i := len(chain) - 1; i >= 0; i-- {
			if vaultLocks[VaultKey(scope, chain[i])] {
				targetRel = chain[i]
				break
			}
		}
	}
	stored := m.getVaultHash(ownerID, scope, targetRel)
	if stored == "" || !VerifyPassword(password, stored) {
		return 0, ErrInvalidPassword
	}
	return m.GrantUnlock(ownerID, TargetVault, VaultKey(scope, targetRel)), nil
}

func (m *Manager) RemoveVaultLock(ownerID, scope, rel, password string) error {
	if m == nil || m.store == nil || m.store.DB == nil {
		return fmt.Errorf("lock service unavailable")
	}
	scope = strings.ToLower(strings.TrimSpace(scope))
	clean := CleanVaultRel(rel)
	stored := m.getVaultHash(ownerID, scope, clean)
	if stored == "" {
		return fmt.Errorf("该资源未单独设置密码（若显示锁定，请移除上级加密文件夹的密码）")
	}
	if !VerifyPassword(password, stored) {
		return ErrInvalidPassword
	}
	if _, err := m.store.DB.Exec(`DELETE FROM resource_locks WHERE owner_id = ? AND scope = ? AND rel_path = ?`, ownerID, scope, clean); err != nil {
		return err
	}
	m.RevokeUnlock(ownerID, TargetVault, VaultKey(scope, clean))
	return nil
}

func (m *Manager) RelockVault(ownerID, scope, rel string) {
	scope = strings.ToLower(strings.TrimSpace(scope))
	clean := CleanVaultRel(rel)
	m.RevokeUnlock(ownerID, TargetVault, VaultKey(scope, clean))
	for _, anc := range vaultPathChain(clean) {
		m.RevokeUnlock(ownerID, TargetVault, VaultKey(scope, anc))
	}
}

func (m *Manager) MoveVaultLock(ownerID, oldScope, oldRel, newScope, newRel string, isDir bool) {
	if m == nil || m.store == nil || m.store.DB == nil {
		return
	}
	oldScope = strings.ToLower(strings.TrimSpace(oldScope))
	newScope = strings.ToLower(strings.TrimSpace(newScope))
	oldClean := CleanVaultRel(oldRel)
	newClean := CleanVaultRel(newRel)
	if oldClean == "" || newClean == "" {
		return
	}
	_, _ = m.store.DB.Exec(`
		UPDATE resource_locks SET scope = ?, rel_path = ?
		WHERE owner_id = ? AND scope = ? AND rel_path = ?
	`, newScope, newClean, ownerID, oldScope, oldClean)
	_, _ = m.store.DB.Exec(`
		UPDATE unlock_cooldowns SET target_key = ?
		WHERE owner_id = ? AND target_kind = ? AND target_key = ?
	`, VaultKey(newScope, newClean), ownerID, TargetVault, VaultKey(oldScope, oldClean))
	if isDir {
		prefix := oldClean + "/"
		rows, err := m.store.DB.Query(`SELECT rel_path FROM resource_locks WHERE owner_id = ? AND scope = ? AND rel_path LIKE ?`, ownerID, oldScope, prefix+"%")
		if err == nil {
			var subs []string
			for rows.Next() {
				var sr string
				if rows.Scan(&sr) == nil {
					subs = append(subs, sr)
				}
			}
			rows.Close()
			for _, sr := range subs {
				nextSub := newClean + "/" + strings.TrimPrefix(sr, prefix)
				_, _ = m.store.DB.Exec(`UPDATE resource_locks SET scope = ?, rel_path = ? WHERE owner_id = ? AND scope = ? AND rel_path = ?`, newScope, nextSub, ownerID, oldScope, sr)
				_, _ = m.store.DB.Exec(`UPDATE unlock_cooldowns SET target_key = ? WHERE owner_id = ? AND target_kind = ? AND target_key = ?`, VaultKey(newScope, nextSub), ownerID, TargetVault, VaultKey(oldScope, sr))
			}
		}
	}
}

func (m *Manager) DeleteVaultLock(ownerID, scope, rel string, isDir bool) {
	if m == nil || m.store == nil || m.store.DB == nil {
		return
	}
	scope = strings.ToLower(strings.TrimSpace(scope))
	clean := CleanVaultRel(rel)
	_, _ = m.store.DB.Exec(`DELETE FROM resource_locks WHERE owner_id = ? AND scope = ? AND rel_path = ?`, ownerID, scope, clean)
	m.RevokeUnlock(ownerID, TargetVault, VaultKey(scope, clean))
	if isDir && clean != "" {
		_, _ = m.store.DB.Exec(`DELETE FROM resource_locks WHERE owner_id = ? AND scope = ? AND rel_path LIKE ?`, ownerID, scope, clean+"/%")
		_, _ = m.store.DB.Exec(`DELETE FROM unlock_cooldowns WHERE owner_id = ? AND target_kind = ? AND target_key LIKE ?`, ownerID, TargetVault, VaultKey(scope, clean)+"/%")
	}
}

func (m *Manager) ClearVaultScopeLocks(ownerID, scope string) {
	if m == nil || m.store == nil || m.store.DB == nil {
		return
	}
	scope = strings.ToLower(strings.TrimSpace(scope))
	_, _ = m.store.DB.Exec(`DELETE FROM resource_locks WHERE owner_id = ? AND scope = ?`, ownerID, scope)
	_, _ = m.store.DB.Exec(`DELETE FROM unlock_cooldowns WHERE owner_id = ? AND target_kind = ? AND target_key LIKE ?`, ownerID, TargetVault, scope+":%")
}

// CheckUserFSPathUnlocked verifies a resolved host path inside uploads/artifacts is unlocked.
func (m *Manager) CheckUserFSPathUnlocked(uploadsDir, artifactsDir, ownerID, absPath string) error {
	if m == nil || strings.TrimSpace(absPath) == "" {
		return nil
	}
	cleanAbs := filepath.Clean(absPath)
	checkScope := func(scope, baseDir string) (bool, error) {
		if strings.TrimSpace(baseDir) == "" {
			return false, nil
		}
		cleanBase := filepath.Clean(baseDir)
		rel, err := filepath.Rel(cleanBase, cleanAbs)
		if err != nil {
			return false, nil
		}
		relSlash := filepath.ToSlash(rel)
		if relSlash == "." || relSlash == ".." || strings.HasPrefix(relSlash, "../") || filepath.IsAbs(rel) {
			return false, nil
		}
		return true, m.CheckVaultUnlocked(ownerID, scope, relSlash)
	}
	if matched, err := checkScope("uploads", uploadsDir); matched {
		return err
	}
	if matched, err := checkScope("artifacts", artifactsDir); matched {
		return err
	}
	return nil
}
