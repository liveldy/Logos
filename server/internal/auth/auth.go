package auth

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net"
	"net/mail"
	"net/smtp"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/locks"
	"logos-server/internal/storage"
)

const DefaultQuotaBytes int64 = 128 * 1024 * 1024 // Default 128 MB per cloud user
const MinQuotaBytes int64 = 1 * 1024 * 1024
const MaxQuotaBytes int64 = 100 * 1024 * 1024 * 1024
const OfficialDocsAuthorID = "u_logos_official"
const OfficialDocsTitle = "Logos 官方文档"

var (
	ErrUnauthorized  = errors.New("未登录或登录状态已失效，请先登录")
	ErrQuotaExceeded = errors.New("云端存储空间已达到配额上限")
	reUsername       = regexp.MustCompile(`^[\p{L}\p{N}_.-]{3,32}$`)
)

type ctxKey string

const userIDKey ctxKey = "logos_user_id"

func WithUserID(ctx context.Context, uid string) context.Context {
	return context.WithValue(ctx, userIDKey, strings.TrimSpace(uid))
}

func UserIDFromContext(ctx context.Context) string {
	if ctx == nil {
		return ""
	}
	if v, ok := ctx.Value(userIDKey).(string); ok {
		return v
	}
	return ""
}

type User struct {
	ID          string            `json:"id"`
	HolosSub    string            `json:"holos_sub,omitempty"`
	Username    string            `json:"username"`
	DisplayName string            `json:"display_name,omitempty"`
	AvatarURL   string            `json:"avatar_url,omitempty"`
	Email       string            `json:"email"`
	HolosRole   string            `json:"role,omitempty"`
	IsAdmin     bool              `json:"is_admin,omitempty"`
	IsTopAdmin  bool              `json:"is_top_admin,omitempty"`
	QuotaBytes     int64             `json:"quota_bytes"`
	QuotaUnlimited bool              `json:"quota_unlimited,omitempty"`
	UsedBytes      int64             `json:"used_bytes"`
	Membership     *MembershipStatus `json:"membership,omitempty"`
	CreatedAt      string            `json:"created_at"`
}

// HasShareBypassPrivilege reports whether the Holos user holds admin or top_admin privileges
// allowing direct shared-zone publishing/updating without entering the moderation queue.
func (u *User) HasShareBypassPrivilege() bool {
	return u != nil && (u.IsAdmin || u.IsTopAdmin || isHolosAdminRole(u.HolosRole))
}

// HasUnlimitedPrivilege reports whether the user is exempt from all membership limits
// (storage quota, daily tool calls, and official AI daily quota).
func (u *User) HasUnlimitedPrivilege() bool {
	return u.HasShareBypassPrivilege()
}

type Service struct {
	cfg      *config.Config
	store    *db.Store
	secret   []byte
	lockMgr  *locks.Manager
	objStore storage.Store
	memMu    sync.Mutex
}

func (s *Service) SetObjectStore(st storage.Store) {
	if s == nil {
		return
	}
	s.objStore = st
}

func (s *Service) ObjectStore() storage.Store {
	if s == nil {
		return nil
	}
	return s.objStore
}

func (s *Service) useOSS() bool {
	return s != nil && s.objStore != nil && s.objStore.Enabled()
}

func (s *Service) isUserUnlimited(uid string) bool {
	if s == nil || s.store == nil || strings.TrimSpace(uid) == "" {
		return false
	}
	var role string
	var isAdminInt, isTopAdminInt int
	if err := s.store.DB.QueryRow(`
		SELECT COALESCE(holos_role,''), COALESCE(holos_is_admin,0), COALESCE(holos_is_top_admin,0)
		FROM users WHERE id = ?
	`, uid).Scan(&role, &isAdminInt, &isTopAdminInt); err != nil {
		return false
	}
	r := strings.ToLower(strings.TrimSpace(role))
	return isAdminInt != 0 || isTopAdminInt != 0 || r == "top_admin" || r == "super_admin" || isHolosAdminRole(r)
}

func NewService(cfg *config.Config, store *db.Store) (*Service, error) {
	sec, err := loadOrCreateSecret(filepath.Join(cfg.Snapshot().DataDir, ".auth_secret"))
	if err != nil {
		return nil, err
	}
	return &Service{cfg: cfg, store: store, secret: sec, lockMgr: locks.NewManager(store)}, nil
}

func (s *Service) LockManager() *locks.Manager {
	if s == nil {
		return nil
	}
	if s.lockMgr == nil && s.store != nil {
		s.lockMgr = locks.NewManager(s.store)
	}
	return s.lockMgr
}

func loadOrCreateSecret(path string) ([]byte, error) {
	if raw, err := os.ReadFile(path); err == nil && len(raw) >= 32 {
		return raw, nil
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return nil, err
	}
	_ = os.WriteFile(path, buf, 0o600)
	return buf, nil
}

type tokenClaims struct {
	UID string `json:"uid"`
	Exp int64  `json:"exp"`
}

func (s *Service) IssueToken(uid string) string {
	claims := tokenClaims{
		UID: uid,
		Exp: time.Now().Add(30 * 24 * time.Hour).Unix(),
	}
	raw, _ := json.Marshal(claims)
	payload := base64.RawURLEncoding.EncodeToString(raw)
	mac := hmac.New(sha256.New, s.secret)
	mac.Write([]byte(payload))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return payload + "." + sig
}

func (s *Service) ParseToken(token string) (string, error) {
	parts := strings.Split(strings.TrimSpace(token), ".")
	if len(parts) != 2 {
		return "", ErrUnauthorized
	}
	mac := hmac.New(sha256.New, s.secret)
	mac.Write([]byte(parts[0]))
	expected := mac.Sum(nil)
	got, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || subtle.ConstantTimeCompare(got, expected) != 1 {
		return "", ErrUnauthorized
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return "", ErrUnauthorized
	}
	var claims tokenClaims
	if err := json.Unmarshal(raw, &claims); err != nil || claims.UID == "" || claims.Exp < time.Now().Unix() {
		return "", ErrUnauthorized
	}
	return claims.UID, nil
}

func (s *Service) SendEmailCode(email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	if _, err := mail.ParseAddress(email); err != nil || !strings.Contains(email, "@") {
		return fmt.Errorf("邮箱格式不正确")
	}

	// Rate limit 45s per email
	var lastCreated string
	err := s.store.DB.QueryRow(`
		SELECT created_at FROM email_codes WHERE email = ? ORDER BY created_at DESC LIMIT 1
	`, email).Scan(&lastCreated)
	if err == nil {
		if t, pErr := time.Parse(time.RFC3339, lastCreated); pErr == nil && time.Since(t) < 45*time.Second {
			return fmt.Errorf("验证码发送过于频繁，请 %d 秒后再试", int(45-time.Since(t).Seconds())+1)
		}
	}

	var rnd [4]byte
	_, _ = rand.Read(rnd[:])
	num := (binary.BigEndian.Uint32(rnd[:]) % 900000) + 100000
	code := fmt.Sprintf("%06d", num)

	now := time.Now().UTC()
	exp := now.Add(10 * time.Minute)
	if _, err := s.store.DB.Exec(`
		INSERT INTO email_codes (id, email, code, purpose, expires_at, used, created_at)
		VALUES (?, ?, ?, 'register', ?, 0, ?)
	`, uuid.NewString(), email, code, exp.Format(time.RFC3339), now.Format(time.RFC3339)); err != nil {
		return err
	}

	snap := s.cfg.Snapshot()
	if snap.SMTPAddr == "" || snap.SMTPFrom == "" {
		return fmt.Errorf("当前服务端未启用 SMTP 发信服务，请在服务端配置 LOGOS_SMTP_ADDR / LOGOS_SMTP_FROM")
	}
	return sendSMTPMail(snap.SMTPAddr, snap.SMTPFrom, email, code)
}

func sendSMTPMail(smtpAddr, fromAddr, toAddr, code string) error {
	if _, err := mail.ParseAddress(fromAddr); err != nil {
		return err
	}
	conn, err := net.DialTimeout("tcp", smtpAddr, 8*time.Second)
	if err != nil {
		return fmt.Errorf("连接 SMTP 服务 (%s) 失败: %w", smtpAddr, err)
	}
	_ = conn.SetDeadline(time.Now().Add(30 * time.Second))
	c, err := smtp.NewClient(conn, "localhost")
	if err != nil {
		_ = conn.Close()
		return err
	}
	defer c.Close()

	if err := c.Mail(fromAddr); err != nil {
		return err
	}
	if err := c.Rcpt(toAddr); err != nil {
		return err
	}
	w, err := c.Data()
	if err != nil {
		return err
	}
	subj := base64.StdEncoding.EncodeToString([]byte("Logos 邮箱注册验证码"))
	body := fmt.Sprintf(
		"From: Logos <%s>\r\nTo: %s\r\nSubject: =?UTF-8?B?%s?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n您好，欢迎注册 Logos 云端知识库。\r\n\r\n您的邮箱验证码为：%s\r\n验证码 10 分钟内有效，请勿泄露给他人。\r\n",
		fromAddr, toAddr, subj, code,
	)
	if _, err := w.Write([]byte(body)); err != nil {
		return err
	}
	if err := w.Close(); err != nil {
		return err
	}
	return c.Quit()
}

type RegisterInput struct {
	Mode     string `json:"mode"` // email only (kept for backward JSON compatibility)
	Username string `json:"username"`
	Email    string `json:"email"`
	Code     string `json:"code"`
	Password string `json:"password"`
}

func (s *Service) Register(in RegisterInput) (*User, string, error) {
	in.Username = strings.TrimSpace(in.Username)
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	in.Code = strings.TrimSpace(in.Code)

	if len(in.Password) < 6 {
		return nil, "", fmt.Errorf("密码长度至少需要 6 位")
	}

	mode := strings.ToLower(strings.TrimSpace(in.Mode))
	if mode != "" && mode != "email" {
		return nil, "", fmt.Errorf("注册仅支持邮箱验证码+密码方式")
	}
	if _, err := mail.ParseAddress(in.Email); err != nil || !strings.Contains(in.Email, "@") {
		return nil, "", fmt.Errorf("注册仅支持有效邮箱地址，请填写邮箱")
	}
	if in.Username != "" && !reUsername.MatchString(in.Username) {
		return nil, "", fmt.Errorf("用户名需为 3~32 位字母、数字、中文或 _ . -")
	}
	if s.cfg.Snapshot().SMTPAddr != "" {
		if err := s.verifyEmailCode(in.Email, in.Code); err != nil {
			return nil, "", err
		}
	}

	hash, err := locks.HashPassword(in.Password)
	if err != nil {
		return nil, "", err
	}
	uid := uuid.NewString()
	now := time.Now().UTC().Format(time.RFC3339)

	var uNull, eNull sql.NullString
	if in.Username != "" {
		uNull = sql.NullString{String: in.Username, Valid: true}
	}
	if in.Email != "" {
		eNull = sql.NullString{String: in.Email, Valid: true}
	}

	_, err = s.store.DB.Exec(`
		INSERT INTO users (id, username, email, password_hash, quota_bytes, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, uid, uNull, eNull, hash, DefaultQuotaBytes, now, now)
	if err != nil {
		low := strings.ToLower(err.Error())
		if strings.Contains(low, "unique") {
			return nil, "", fmt.Errorf("该用户名或邮箱已被注册")
		}
		return nil, "", err
	}

	user := &User{
		ID:         uid,
		Username:   in.Username,
		Email:      in.Email,
		QuotaBytes: DefaultQuotaBytes,
		UsedBytes:  0,
		CreatedAt:  now,
	}
	return user, s.IssueToken(uid), nil
}

func (s *Service) verifyEmailCode(email, code string) error {
	if code == "" {
		return fmt.Errorf("请输入邮箱验证码")
	}
	var id, wantCode, expiresAt string
	err := s.store.DB.QueryRow(`
		SELECT id, code, expires_at
		FROM email_codes
		WHERE email = ? AND used = 0
		ORDER BY created_at DESC
		LIMIT 1
	`, email).Scan(&id, &wantCode, &expiresAt)
	if err == sql.ErrNoRows {
		return fmt.Errorf("请先获取邮箱验证码")
	}
	if err != nil {
		return err
	}
	exp, err := time.Parse(time.RFC3339, expiresAt)
	if err != nil || time.Now().UTC().After(exp) {
		return fmt.Errorf("邮箱验证码已过期，请重新获取")
	}
	if subtle.ConstantTimeCompare([]byte(code), []byte(wantCode)) != 1 {
		return fmt.Errorf("邮箱验证码错误")
	}
	_, _ = s.store.DB.Exec(`UPDATE email_codes SET used = 1 WHERE id = ?`, id)
	return nil
}

func (s *Service) Login(account, password string) (*User, string, error) {
	account = strings.TrimSpace(account)
	if account == "" || password == "" {
		return nil, "", fmt.Errorf("账号与密码不能为空")
	}
	var u User
	var uNull, eNull sql.NullString
	var hash string
	err := s.store.DB.QueryRow(`
		SELECT id, username, email, password_hash, quota_bytes, created_at
		FROM users
		WHERE username = ? OR LOWER(email) = LOWER(?)
		LIMIT 1
	`, account, account).Scan(&u.ID, &uNull, &eNull, &hash, &u.QuotaBytes, &u.CreatedAt)
	if err == sql.ErrNoRows || !locks.VerifyPassword(password, hash) {
		return nil, "", fmt.Errorf("账号或密码错误")
	}
	if err != nil {
		return nil, "", err
	}
	u.Username = uNull.String
	u.Email = eNull.String
	u.UsedBytes = s.CalcUsedBytes(u.ID)
	return &u, s.IssueToken(u.ID), nil
}

func (s *Service) GetUser(uid string) (*User, error) {
	if uid == "" {
		return nil, ErrUnauthorized
	}
	memStatus, memErr := s.GetMembershipStatus(uid)
	if memErr == ErrUnauthorized {
		return nil, ErrUnauthorized
	}
	var u User
	var subNull, uNull, dnNull, avNull, eNull, roleNull sql.NullString
	var isAdminInt, isTopAdminInt int
	err := s.store.DB.QueryRow(`
		SELECT id, holos_sub, username, display_name, avatar_url, email, quota_bytes, created_at,
		       COALESCE(holos_role,''), COALESCE(holos_is_admin,0), COALESCE(holos_is_top_admin,0)
		FROM users WHERE id = ?
	`, uid).Scan(&u.ID, &subNull, &uNull, &dnNull, &avNull, &eNull, &u.QuotaBytes, &u.CreatedAt, &roleNull, &isAdminInt, &isTopAdminInt)
	if err == sql.ErrNoRows {
		return nil, ErrUnauthorized
	}
	if err != nil {
		return nil, err
	}
	u.HolosSub = subNull.String
	u.Username = uNull.String
	u.DisplayName = dnNull.String
	u.AvatarURL = avNull.String
	u.Email = eNull.String
	u.HolosRole = strings.ToLower(strings.TrimSpace(roleNull.String))
	u.IsTopAdmin = isTopAdminInt != 0 || u.HolosRole == "top_admin" || u.HolosRole == "super_admin"
	u.IsAdmin = isAdminInt != 0 || u.IsTopAdmin || isHolosAdminRole(u.HolosRole)
	if u.HolosRole == "" {
		if u.IsTopAdmin {
			u.HolosRole = "top_admin"
		} else if u.IsAdmin {
			u.HolosRole = "admin"
		}
	}
	if u.DisplayName == "" {
		u.DisplayName = u.Username
	}
	u.QuotaUnlimited = u.HasUnlimitedPrivilege()
	if memStatus != nil {
		memStatus.IsUnlimited = u.QuotaUnlimited
	}
	u.Membership = memStatus
	u.UsedBytes = s.CalcUsedBytes(u.ID)
	return &u, nil
}

// LookupUserByHolosOrUsername resolves a local Logos account by Holos sub (or id) first,
// falling back to a case-insensitive username match for App Center callbacks.
func (s *Service) LookupUserByHolosOrUsername(holosSub, username string) (*User, error) {
	if s == nil || s.store == nil {
		return nil, sql.ErrNoRows
	}
	sub := strings.TrimSpace(holosSub)
	uname := strings.TrimSpace(username)
	var uid string
	if sub != "" {
		err := s.store.DB.QueryRow(`SELECT id FROM users WHERE holos_sub = ? OR id = ? LIMIT 1`, sub, sub).Scan(&uid)
		if err == nil && uid != "" {
			return s.GetUser(uid)
		}
	}
	if uname != "" {
		err := s.store.DB.QueryRow(`SELECT id FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1`, uname).Scan(&uid)
		if err == nil && uid != "" {
			return s.GetUser(uid)
		}
	}
	return nil, sql.ErrNoRows
}

// CalcUserShareBytes returns total bytes & item count for non-system shares published by uid.
// Assets mapped via share_asset_refs live once in the publisher's vault and are NOT duplicated here.
func (s *Service) CalcUserShareBytes(uid string) (int64, int) {
	if s == nil || s.store == nil || strings.TrimSpace(uid) == "" {
		return 0, 0
	}
	rows, err := s.store.DB.Query(`
		SELECT id, COALESCE(size_bytes, 0) FROM share_items
		WHERE author_id = ? AND author_id <> ? AND title <> ?
	`, uid, OfficialDocsAuthorID, OfficialDocsTitle)
	if err != nil {
		return 0, 0
	}
	defer rows.Close()
	var total int64
	count := 0
	ctx := context.Background()
	for rows.Next() {
		var id string
		var sz int64
		if rows.Scan(&id, &sz) == nil {
			count++
			if s.useOSS() {
				ossBytes := s.objStore.SumBytesCached(ctx, s.objStore.Key("shares", id)+"/")
				if ossBytes > 0 {
					total += ossBytes
				} else if sz > 0 {
					total += sz
				}
			} else {
				total += sz
			}
		}
	}
	return total, count
}

// CalcSystemSharesBytes returns total bytes occupied by system-published shared docs (accounted separately).
func (s *Service) CalcSystemSharesBytes() int64 {
	if s == nil || s.store == nil {
		return 0
	}
	rows, err := s.store.DB.Query(`
		SELECT id, COALESCE(size_bytes, 0) FROM share_items
		WHERE author_id = ? OR title = ?
	`, OfficialDocsAuthorID, OfficialDocsTitle)
	if err != nil {
		return 0
	}
	defer rows.Close()
	var total int64
	ctx := context.Background()
	for rows.Next() {
		var id string
		var sz int64
		if rows.Scan(&id, &sz) == nil {
			if s.useOSS() {
				ossBytes := s.objStore.SumBytesCached(ctx, s.objStore.Key("shares", id)+"/")
				if ossBytes > 0 {
					total += ossBytes
				} else if sz > 0 {
					total += sz
				}
			} else {
				total += sz
			}
		}
	}
	return total
}

func (s *Service) CalcUsedBytes(uid string) int64 {
	if uid == "" {
		return 0
	}
	var dbBytes int64
	_ = s.store.DB.QueryRow(`
		SELECT
		  COALESCE((SELECT SUM(LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(path AS BLOB)) + LENGTH(CAST(content AS BLOB))) FROM documents WHERE owner_id = ?), 0) +
		  COALESCE((SELECT SUM(LENGTH(CAST(v.content AS BLOB))) FROM document_versions v JOIN documents d ON d.id = v.doc_id WHERE d.owner_id = ?), 0) +
		  COALESCE((SELECT SUM(LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(description AS BLOB)) + LENGTH(CAST(cover AS BLOB))) FROM books WHERE owner_id = ?), 0)
	`, uid, uid, uid).Scan(&dbBytes)

	var fileBytes int64
	if s.useOSS() {
		ctx := context.Background()
		fileBytes += s.objStore.SumBytesCached(ctx, s.objStore.Key("users", uid, "uploads")+"/")
		fileBytes += s.objStore.SumBytesCached(ctx, s.objStore.Key("users", uid, "artifacts")+"/")
	} else {
		_, upDir, artDir := s.cfg.UserDirs(uid)
		for _, root := range []string{upDir, artDir} {
			_ = filepath.WalkDir(root, func(_ string, d fs.DirEntry, err error) error {
				if err == nil && !d.IsDir() {
					if info, iErr := d.Info(); iErr == nil {
						fileBytes += info.Size()
					}
				}
				return nil
			})
		}
	}
	shareBytes, _ := s.CalcUserShareBytes(uid)
	return dbBytes + fileBytes + shareBytes
}

func (s *Service) CheckQuota(uid string, addBytes int64) error {
	if uid == "" || addBytes <= 0 {
		return nil
	}
	if s.isUserUnlimited(uid) {
		return nil
	}
	var quota int64 = DefaultQuotaBytes
	_ = s.store.DB.QueryRow(`SELECT quota_bytes FROM users WHERE id = ?`, uid).Scan(&quota)
	if quota <= 0 {
		quota = DefaultQuotaBytes
	}
	used := s.CalcUsedBytes(uid)
	if used+addBytes > quota {
		return fmt.Errorf("%w（已用 %.2f MB / %.0f MB）", ErrQuotaExceeded, float64(used)/(1024*1024), float64(quota)/(1024*1024))
	}
	return nil
}

type QuotaBreakdown struct {
	DocsBytes         int64 `json:"docs_bytes"`
	DocCount          int   `json:"doc_count"`
	VersionsBytes     int64 `json:"versions_bytes"`
	VersionCount      int   `json:"version_count"`
	BooksBytes        int64 `json:"books_bytes"`
	BookCount         int   `json:"book_count"`
	UploadsBytes      int64 `json:"uploads_bytes"`
	UploadCount       int   `json:"upload_count"`
	ArtifactsBytes    int64 `json:"artifacts_bytes"`
	ArtifactCount     int   `json:"artifact_count"`
	SharesBytes       int64 `json:"shares_bytes"`
	ShareCount        int   `json:"share_count"`
	SystemSharesBytes int64 `json:"system_shares_bytes"`
	TotalBytes        int64 `json:"total_bytes"`
	QuotaBytes        int64 `json:"quota_bytes"`
	QuotaUnlimited    bool  `json:"quota_unlimited,omitempty"`
}

type StorageBookItem struct {
	ID            string `json:"id"`
	Title         string `json:"title"`
	Author        string `json:"author"`
	DocCount      int    `json:"doc_count"`
	TotalBytes    int64  `json:"total_bytes"`
	HasPassword   bool   `json:"has_password,omitempty"`
	Locked        bool   `json:"locked,omitempty"`
	UnlockedUntil int64  `json:"unlocked_until,omitempty"`
	UpdatedAt     string `json:"updated_at"`
}

type StorageDocItem struct {
	ID            string `json:"id"`
	BookID        string `json:"book_id"`
	GroupName     string `json:"group_name"`
	Title         string `json:"title"`
	Path          string `json:"path"`
	WordCount     int    `json:"word_count"`
	SizeBytes     int64  `json:"size_bytes"`
	VersionCount  int    `json:"version_count"`
	VersionsBytes int64  `json:"versions_bytes"`
	HasPassword   bool   `json:"has_password,omitempty"`
	Locked        bool   `json:"locked,omitempty"`
	UnlockedUntil int64  `json:"unlocked_until,omitempty"`
	UpdatedAt     string `json:"updated_at"`
}

type StorageFileItem struct {
	Scope          string `json:"scope"` // "uploads" | "artifacts"
	RelPath        string `json:"rel_path"`
	Name           string `json:"name"`
	Dir            string `json:"dir"`
	IsDir          bool   `json:"is_dir"`
	SizeBytes      int64  `json:"size_bytes"`
	ModifiedAt     string `json:"modified_at"`
	DownloadURL    string `json:"download_url,omitempty"`
	OwnHasPassword bool   `json:"own_has_password,omitempty"`
	HasPassword    bool   `json:"has_password,omitempty"`
	Locked         bool   `json:"locked,omitempty"`
	UnlockedUntil  int64  `json:"unlocked_until,omitempty"`
}

type StorageOverview struct {
	User      *User             `json:"user"`
	Breakdown QuotaBreakdown    `json:"breakdown"`
	Books     []StorageBookItem `json:"books"`
	Docs      []StorageDocItem  `json:"docs"`
	Files     []StorageFileItem `json:"files"`
}

func (s *Service) resolveUserRelPath(uid, scope, rel string, allowRoot bool) (absRoot, absTarget, cleanRel string, err error) {
	if strings.TrimSpace(uid) == "" {
		return "", "", "", ErrUnauthorized
	}
	_, upDir, artDir := s.cfg.UserDirs(uid)
	switch strings.ToLower(strings.TrimSpace(scope)) {
	case "uploads":
		absRoot = filepath.Clean(upDir)
	case "artifacts":
		absRoot = filepath.Clean(artDir)
	default:
		return "", "", "", fmt.Errorf("存储域必须为 uploads 或 artifacts")
	}

	norm := strings.ReplaceAll(strings.TrimSpace(rel), "\\", "/")
	for _, seg := range strings.Split(norm, "/") {
		if seg == ".." || seg == "." {
			return "", "", "", fmt.Errorf("路径包含非法段")
		}
	}
	norm = strings.Trim(norm, "/")
	if norm == "" {
		if !allowRoot {
			return "", "", "", fmt.Errorf("路径不能为空")
		}
		return absRoot, absRoot, "", nil
	}
	absTarget = filepath.Clean(filepath.Join(absRoot, filepath.FromSlash(norm)))
	if absTarget != absRoot && !strings.HasPrefix(absTarget, absRoot+string(filepath.Separator)) {
		return "", "", "", fmt.Errorf("禁止越界访问路径")
	}
	return absRoot, absTarget, norm, nil
}

func (s *Service) GetStorageOverview(uid string) (*StorageOverview, error) {
	user, err := s.GetUser(uid)
	if err != nil {
		return nil, err
	}

	lm := s.LockManager()
	cooldowns := lm.ListUnlockCooldowns(uid)
	vaultLocks := lm.ListVaultLocks(uid)

	bookBytesMap := map[string]int64{}
	bookPwMap := map[string]bool{}
	books := make([]StorageBookItem, 0)
	bRows, err := s.store.DB.Query(`
		SELECT id, title, author, updated_at, COALESCE(password_hash, ''),
		       LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(description AS BLOB)) + LENGTH(CAST(cover AS BLOB))
		FROM books WHERE owner_id = ? ORDER BY updated_at DESC
	`, uid)
	if err == nil {
		for bRows.Next() {
			var it StorageBookItem
			var metaBytes int64
			var pwHash string
			if err := bRows.Scan(&it.ID, &it.Title, &it.Author, &it.UpdatedAt, &pwHash, &metaBytes); err == nil {
				it.TotalBytes = metaBytes
				it.HasPassword = strings.TrimSpace(pwHash) != ""
				bookPwMap[it.ID] = it.HasPassword
				if it.HasPassword {
					u := cooldowns[locks.TargetBook+":"+it.ID]
					it.Locked = u <= 0
					it.UnlockedUntil = u
				}
				bookBytesMap[it.ID] = metaBytes
				books = append(books, it)
			}
		}
		_ = bRows.Close()
	}

	var docsBytes, versionsBytes, booksBytes int64
	var versionTotal int
	for _, v := range bookBytesMap {
		booksBytes += v
	}

	bookDocCount := map[string]int{}
	bookDocSum := map[string]int64{}
	docs := make([]StorageDocItem, 0)
	dRows, err := s.store.DB.Query(`
		SELECT d.id, d.book_id, d.group_name, d.title, d.path, d.word_count, d.updated_at, COALESCE(d.password_hash, ''),
		       LENGTH(CAST(d.title AS BLOB)) + LENGTH(CAST(d.path AS BLOB)) + LENGTH(CAST(d.content AS BLOB)),
		       COALESCE((SELECT COUNT(*) FROM document_versions v WHERE v.doc_id = d.id), 0),
		       COALESCE((SELECT SUM(LENGTH(CAST(v.content AS BLOB))) FROM document_versions v WHERE v.doc_id = d.id), 0)
		FROM documents d
		WHERE d.owner_id = ?
		ORDER BY d.updated_at DESC
	`, uid)
	if err == nil {
		for dRows.Next() {
			var it StorageDocItem
			var pwHash string
			if err := dRows.Scan(
				&it.ID, &it.BookID, &it.GroupName, &it.Title, &it.Path,
				&it.WordCount, &it.UpdatedAt, &pwHash, &it.SizeBytes, &it.VersionCount, &it.VersionsBytes,
			); err == nil {
				ownPw := strings.TrimSpace(pwHash) != ""
				hasPw, isLocked, until := locks.EvalDocState(it.ID, ownPw, it.BookID, bookPwMap[it.BookID], cooldowns)
				it.HasPassword = hasPw
				it.Locked = isLocked
				it.UnlockedUntil = until
				docsBytes += it.SizeBytes
				versionsBytes += it.VersionsBytes
				versionTotal += it.VersionCount
				if it.BookID != "" {
					bookDocCount[it.BookID]++
					bookDocSum[it.BookID] += it.SizeBytes + it.VersionsBytes
				}
				docs = append(docs, it)
			}
		}
		_ = dRows.Close()
	}

	for i := range books {
		books[i].DocCount = bookDocCount[books[i].ID]
		books[i].TotalBytes += bookDocSum[books[i].ID]
	}

	_, upDir, artDir := s.cfg.UserDirs(uid)
	files := make([]StorageFileItem, 0)
	var upBytes, artBytes int64
	var upCount, artCount int

	if s.useOSS() {
		ctx := context.Background()
		listOSSScope := func(scope string) {
			prefix := s.objStore.Key("users", uid, scope) + "/"
			objs, lErr := s.objStore.List(ctx, prefix)
			if lErr != nil {
				return
			}
			dirsSeen := map[string]bool{}
			addDir := func(dirRel string, mod time.Time) {
				if dirRel == "" || dirsSeen[dirRel] {
					return
				}
				dirsSeen[dirRel] = true
				parent := ""
				name := dirRel
				if idx := strings.LastIndex(dirRel, "/"); idx > 0 {
					parent = dirRel[:idx]
					name = dirRel[idx+1:]
				}
				vst := locks.EvalVaultState(scope, dirRel, vaultLocks, cooldowns)
				files = append(files, StorageFileItem{
					Scope:          scope,
					RelPath:        dirRel,
					Name:           name,
					Dir:            parent,
					IsDir:          true,
					ModifiedAt:     mod.UTC().Format(time.RFC3339),
					OwnHasPassword: vst.OwnHasPassword,
					HasPassword:    vst.HasPassword,
					Locked:         vst.Locked,
					UnlockedUntil:  vst.UnlockedUntil,
				})
			}
			for _, obj := range objs {
				relSlash := strings.TrimPrefix(obj.Key, prefix)
				relSlash = strings.Trim(relSlash, "/")
				if relSlash == "" {
					continue
				}
				if storage.IsDirMarker(relSlash) {
					dRel := strings.TrimSuffix(relSlash, storage.DirMarkerName())
					dRel = strings.TrimSuffix(dRel, "/")
					segs := strings.Split(dRel, "/")
					for i := 1; i <= len(segs); i++ {
						addDir(strings.Join(segs[:i], "/"), obj.LastModified)
					}
					continue
				}
				dirPart := ""
				name := relSlash
				if idx := strings.LastIndex(relSlash, "/"); idx > 0 {
					dirPart = relSlash[:idx]
					name = relSlash[idx+1:]
					segs := strings.Split(dirPart, "/")
					for i := 1; i <= len(segs); i++ {
						addDir(strings.Join(segs[:i], "/"), obj.LastModified)
					}
				}
				vst := locks.EvalVaultState(scope, relSlash, vaultLocks, cooldowns)
				item := StorageFileItem{
					Scope:          scope,
					RelPath:        relSlash,
					Name:           name,
					Dir:            dirPart,
					IsDir:          false,
					SizeBytes:      obj.Size,
					ModifiedAt:     obj.LastModified.UTC().Format(time.RFC3339),
					OwnHasPassword: vst.OwnHasPassword,
					HasPassword:    vst.HasPassword,
					Locked:         vst.Locked,
					UnlockedUntil:  vst.UnlockedUntil,
				}
				if scope == "uploads" {
					upBytes += obj.Size
					upCount++
				} else {
					artBytes += obj.Size
					artCount++
					item.DownloadURL = "/artifacts/" + uid + "/" + relSlash
				}
				files = append(files, item)
			}
		}
		listOSSScope("uploads")
		listOSSScope("artifacts")
	} else {
		walkScope := func(scope, root string) {
			_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, wErr error) error {
				if wErr != nil || p == root {
					return nil
				}
				rel, rErr := filepath.Rel(root, p)
				if rErr != nil {
					return nil
				}
				relSlash := filepath.ToSlash(rel)
				info, iErr := d.Info()
				if iErr != nil {
					return nil
				}
				dirPart := ""
				if idx := strings.LastIndex(relSlash, "/"); idx > 0 {
					dirPart = relSlash[:idx]
				}
				vst := locks.EvalVaultState(scope, relSlash, vaultLocks, cooldowns)
				item := StorageFileItem{
					Scope:          scope,
					RelPath:        relSlash,
					Name:           d.Name(),
					Dir:            dirPart,
					IsDir:          d.IsDir(),
					ModifiedAt:     info.ModTime().UTC().Format(time.RFC3339),
					OwnHasPassword: vst.OwnHasPassword,
					HasPassword:    vst.HasPassword,
					Locked:         vst.Locked,
					UnlockedUntil:  vst.UnlockedUntil,
				}
				if !d.IsDir() {
					item.SizeBytes = info.Size()
					if scope == "uploads" {
						upBytes += info.Size()
						upCount++
					} else {
						artBytes += info.Size()
						artCount++
						item.DownloadURL = "/artifacts/" + uid + "/" + relSlash
					}
				}
				files = append(files, item)
				return nil
			})
		}
		walkScope("uploads", upDir)
		walkScope("artifacts", artDir)
	}

	sort.Slice(files, func(i, j int) bool {
		if files[i].Scope != files[j].Scope {
			return files[i].Scope < files[j].Scope
		}
		if files[i].IsDir != files[j].IsDir {
			return files[i].IsDir && !files[j].IsDir
		}
		return files[i].RelPath < files[j].RelPath
	})

	shareBytes, shareCount := s.CalcUserShareBytes(uid)
	sysShareBytes := s.CalcSystemSharesBytes()
	total := docsBytes + versionsBytes + booksBytes + upBytes + artBytes + shareBytes
	user.UsedBytes = total
	return &StorageOverview{
		User: user,
		Breakdown: QuotaBreakdown{
			DocsBytes:         docsBytes,
			DocCount:          len(docs),
			VersionsBytes:     versionsBytes,
			VersionCount:      versionTotal,
			BooksBytes:        booksBytes,
			BookCount:         len(books),
			UploadsBytes:      upBytes,
			UploadCount:       upCount,
			ArtifactsBytes:    artBytes,
			ArtifactCount:     artCount,
			SharesBytes:       shareBytes,
			ShareCount:        shareCount,
			SystemSharesBytes: sysShareBytes,
			TotalBytes:        total,
			QuotaBytes:        user.QuotaBytes,
			QuotaUnlimited:    user.QuotaUnlimited,
		},
		Books: books,
		Docs:  docs,
		Files: files,
	}, nil
}

func (s *Service) CreateUserDir(uid, scope, relDir string) error {
	_, absTarget, cleanRel, err := s.resolveUserRelPath(uid, scope, relDir, false)
	if err != nil {
		return err
	}
	if lm := s.LockManager(); lm != nil {
		if lErr := lm.CheckVaultUnlocked(uid, scope, cleanRel); lErr != nil {
			return lErr
		}
	}
	if s.useOSS() {
		key := s.objStore.Key("users", uid, scope, cleanRel, storage.DirMarkerName())
		return s.objStore.Put(context.Background(), key, []byte{}, "application/octet-stream")
	}
	return os.MkdirAll(absTarget, 0o755)
}

func (s *Service) ReadUserFile(uid, scope, relPath string) ([]byte, string, string, error) {
	_, absTarget, cleanRel, err := s.resolveUserRelPath(uid, scope, relPath, false)
	if err != nil {
		return nil, "", "", err
	}
	if lm := s.LockManager(); lm != nil {
		if lErr := lm.CheckVaultUnlocked(uid, scope, cleanRel); lErr != nil {
			return nil, "", "", lErr
		}
	}
	if s.useOSS() {
		key := s.objStore.Key("users", uid, scope, cleanRel)
		data, ct, gErr := s.objStore.Get(context.Background(), key)
		if gErr != nil {
			return nil, "", "", fmt.Errorf("文件不存在")
		}
		return data, filepath.Base(cleanRel), ct, nil
	}
	st, err := os.Stat(absTarget)
	if err != nil {
		return nil, "", "", fmt.Errorf("文件不存在")
	}
	if st.IsDir() {
		return nil, "", "", fmt.Errorf("不能直接下载文件夹")
	}
	data, err := os.ReadFile(absTarget)
	if err != nil {
		return nil, "", "", err
	}
	return data, filepath.Base(cleanRel), storage.DetectContentType(cleanRel, data), nil
}

// MaterializeUserFile returns a local filesystem path for tools that require a file on disk.
// When OSS is enabled, it downloads the object to a temporary file and returns a cleanup func.
func (s *Service) MaterializeUserFile(uid, scope, relPath string) (string, string, func(), error) {
	noop := func() {}
	_, absTarget, cleanRel, err := s.resolveUserRelPath(uid, scope, relPath, false)
	if err != nil {
		return "", "", noop, err
	}
	if lm := s.LockManager(); lm != nil {
		if lErr := lm.CheckVaultUnlocked(uid, scope, cleanRel); lErr != nil {
			return "", "", noop, lErr
		}
	}
	if s.useOSS() {
		fname := filepath.Base(cleanRel)
		tmpF, cErr := os.CreateTemp("", "logos_oss_*"+filepath.Ext(fname))
		if cErr != nil {
			return "", "", noop, cErr
		}
		tmpPath := tmpF.Name()
		_ = tmpF.Close()
		key := s.objStore.Key("users", uid, scope, cleanRel)
		if gErr := s.objStore.GetToFile(context.Background(), key, tmpPath); gErr != nil {
			_ = os.Remove(tmpPath)
			return "", "", noop, fmt.Errorf("文件不存在")
		}
		return tmpPath, fname, func() { _ = os.Remove(tmpPath) }, nil
	}
	st, err := os.Stat(absTarget)
	if err != nil {
		return "", "", noop, fmt.Errorf("文件不存在")
	}
	if st.IsDir() {
		return "", "", noop, fmt.Errorf("不能直接下载文件夹")
	}
	return absTarget, filepath.Base(cleanRel), noop, nil
}

func (s *Service) ResolveUserFilePath(uid, scope, relPath string) (string, string, error) {
	_, absTarget, cleanRel, err := s.resolveUserRelPath(uid, scope, relPath, false)
	if err != nil {
		return "", "", err
	}
	if lm := s.LockManager(); lm != nil {
		if lErr := lm.CheckVaultUnlocked(uid, scope, cleanRel); lErr != nil {
			return "", "", lErr
		}
	}
	st, err := os.Stat(absTarget)
	if err != nil {
		return "", "", fmt.Errorf("文件不存在")
	}
	if st.IsDir() {
		return "", "", fmt.Errorf("不能直接下载文件夹")
	}
	return absTarget, filepath.Base(cleanRel), nil
}

func (s *Service) RenameOrMoveUserFile(uid, scope, oldRel, newScope, newRel string) error {
	if strings.TrimSpace(newScope) == "" {
		newScope = scope
	}
	_, srcAbs, srcClean, err := s.resolveUserRelPath(uid, scope, oldRel, false)
	if err != nil {
		return err
	}
	_, dstAbs, dstClean, err := s.resolveUserRelPath(uid, newScope, newRel, false)
	if err != nil {
		return err
	}
	if scope == newScope && srcClean == dstClean {
		return nil
	}
	if s.useOSS() {
		ctx := context.Background()
		srcKey := s.objStore.Key("users", uid, scope, srcClean)
		dstKey := s.objStore.Key("users", uid, newScope, dstClean)
		isDir := false
		if _, hErr := s.objStore.Head(ctx, srcKey); hErr != nil {
			objs, lErr := s.objStore.List(ctx, srcKey+"/")
			if lErr != nil || len(objs) == 0 {
				return fmt.Errorf("源文件或目录不存在")
			}
			isDir = true
			if lm := s.LockManager(); lm != nil {
				if lErr := lm.CheckVaultTreeUnlocked(uid, scope, srcClean, true); lErr != nil {
					return lErr
				}
				if lErr := lm.CheckVaultUnlocked(uid, newScope, dstClean); lErr != nil {
					return lErr
				}
			}
			if scope == newScope && strings.HasPrefix(dstClean+"/", srcClean+"/") {
				return fmt.Errorf("不能将文件夹移动到自身子目录下")
			}
			for _, o := range objs {
				suffix := strings.TrimPrefix(o.Key, srcKey+"/")
				newKey := dstKey + "/" + suffix
				if cErr := s.objStore.Copy(ctx, o.Key, newKey); cErr != nil {
					return cErr
				}
				_ = s.objStore.Delete(ctx, o.Key)
			}
		} else {
			if lm := s.LockManager(); lm != nil {
				if lErr := lm.CheckVaultTreeUnlocked(uid, scope, srcClean, false); lErr != nil {
					return lErr
				}
				if lErr := lm.CheckVaultUnlocked(uid, newScope, dstClean); lErr != nil {
					return lErr
				}
			}
			if _, dErr := s.objStore.Head(ctx, dstKey); dErr == nil {
				return fmt.Errorf("目标路径已存在同名文件或目录")
			}
			if cErr := s.objStore.Copy(ctx, srcKey, dstKey); cErr != nil {
				return cErr
			}
			_ = s.objStore.Delete(ctx, srcKey)
		}
		if lm := s.LockManager(); lm != nil {
			lm.MoveVaultLock(uid, scope, srcClean, newScope, dstClean, isDir)
		}
		return nil
	}
	srcInfo, err := os.Stat(srcAbs)
	if err != nil {
		return fmt.Errorf("源文件或目录不存在")
	}
	if lm := s.LockManager(); lm != nil {
		if lErr := lm.CheckVaultTreeUnlocked(uid, scope, srcClean, srcInfo.IsDir()); lErr != nil {
			return lErr
		}
		if lErr := lm.CheckVaultUnlocked(uid, newScope, dstClean); lErr != nil {
			return lErr
		}
	}
	if srcInfo.IsDir() && scope == newScope && strings.HasPrefix(dstClean+"/", srcClean+"/") {
		return fmt.Errorf("不能将文件夹移动到自身子目录下")
	}
	if _, err := os.Stat(dstAbs); err == nil {
		return fmt.Errorf("目标路径已存在同名文件或目录")
	}
	if err := os.MkdirAll(filepath.Dir(dstAbs), 0o755); err != nil {
		return err
	}
	if err := os.Rename(srcAbs, dstAbs); err != nil {
		return err
	}
	if lm := s.LockManager(); lm != nil {
		lm.MoveVaultLock(uid, scope, srcClean, newScope, dstClean, srcInfo.IsDir())
	}
	if srcInfo.IsDir() {
		oldPrefix := srcAbs + string(filepath.Separator)
		rows, qErr := s.store.DB.Query(`SELECT id, file_path FROM session_attachments WHERE owner_id = ?`, uid)
		if qErr == nil {
			type upd struct {
				id   string
				path string
			}
			var upds []upd
			for rows.Next() {
				var id, fp string
				if rows.Scan(&id, &fp) == nil && strings.HasPrefix(fp, oldPrefix) {
					upds = append(upds, upd{id: id, path: dstAbs + string(filepath.Separator) + strings.TrimPrefix(fp, oldPrefix)})
				}
			}
			rows.Close()
			for _, u := range upds {
				_, _ = s.store.DB.Exec(`UPDATE session_attachments SET file_path = ? WHERE id = ?`, u.path, u.id)
			}
		}
	} else {
		_, _ = s.store.DB.Exec(
			`UPDATE session_attachments SET filename = ?, file_path = ? WHERE owner_id = ? AND file_path = ?`,
			filepath.Base(dstAbs), dstAbs, uid, srcAbs,
		)
	}
	return nil
}

func (s *Service) DeleteUserFile(uid, scope, relPath string) error {
	_, absTarget, cleanRel, err := s.resolveUserRelPath(uid, scope, relPath, false)
	if err != nil {
		return err
	}
	if s.useOSS() {
		ctx := context.Background()
		key := s.objStore.Key("users", uid, scope, cleanRel)
		isDir := false
		if _, hErr := s.objStore.Head(ctx, key); hErr != nil {
			objs, lErr := s.objStore.List(ctx, key+"/")
			if lErr != nil || len(objs) == 0 {
				return fmt.Errorf("目标文件或目录不存在")
			}
			isDir = true
			if lm := s.LockManager(); lm != nil {
				if lErr := lm.CheckVaultTreeUnlocked(uid, scope, cleanRel, true); lErr != nil {
					return lErr
				}
			}
			if _, _, dErr := s.objStore.DeletePrefix(ctx, key+"/"); dErr != nil {
				return dErr
			}
		} else {
			if lm := s.LockManager(); lm != nil {
				if lErr := lm.CheckVaultTreeUnlocked(uid, scope, cleanRel, false); lErr != nil {
					return lErr
				}
			}
			if dErr := s.objStore.Delete(ctx, key); dErr != nil {
				return dErr
			}
		}
		_, _ = s.store.DB.Exec(`DELETE FROM session_attachments WHERE owner_id = ? AND (file_path = ? OR file_path LIKE ?)`, uid, "oss://"+key, "oss://"+key+"/%")
		if lm := s.LockManager(); lm != nil {
			lm.DeleteVaultLock(uid, scope, cleanRel, isDir)
		}
		return nil
	}
	info, err := os.Stat(absTarget)
	if err != nil {
		return fmt.Errorf("目标文件或目录不存在")
	}
	if lm := s.LockManager(); lm != nil {
		if lErr := lm.CheckVaultTreeUnlocked(uid, scope, cleanRel, info.IsDir()); lErr != nil {
			return lErr
		}
	}
	if info.IsDir() {
		prefix := absTarget + string(filepath.Separator)
		rows, qErr := s.store.DB.Query(`SELECT id, file_path FROM session_attachments WHERE owner_id = ?`, uid)
		if qErr == nil {
			var delIDs []string
			for rows.Next() {
				var id, fp string
				if rows.Scan(&id, &fp) == nil && (fp == absTarget || strings.HasPrefix(fp, prefix)) {
					delIDs = append(delIDs, id)
				}
			}
			rows.Close()
			for _, id := range delIDs {
				_, _ = s.store.DB.Exec(`DELETE FROM session_attachments WHERE id = ?`, id)
			}
		}
		if err := os.RemoveAll(absTarget); err != nil {
			return err
		}
		if lm := s.LockManager(); lm != nil {
			lm.DeleteVaultLock(uid, scope, cleanRel, true)
		}
		return nil
	}
	_, _ = s.store.DB.Exec(`DELETE FROM session_attachments WHERE owner_id = ? AND file_path = ?`, uid, absTarget)
	if err := os.Remove(absTarget); err != nil {
		return err
	}
	if lm := s.LockManager(); lm != nil {
		lm.DeleteVaultLock(uid, scope, cleanRel, false)
	}
	return nil
}

func (s *Service) SaveUserUploadedFile(uid, scope, dirRel, filename string, data []byte) (string, error) {
	if err := s.CheckQuota(uid, int64(len(data))); err != nil {
		return "", err
	}
	cleanName := filepath.Base(strings.TrimSpace(filename))
	if cleanName == "" || cleanName == "." || cleanName == ".." {
		return "", fmt.Errorf("无效文件名")
	}
	targetRel := cleanName
	if strings.Trim(strings.ReplaceAll(strings.TrimSpace(dirRel), "\\", "/"), "/") != "" {
		targetRel = strings.Trim(strings.ReplaceAll(strings.TrimSpace(dirRel), "\\", "/"), "/") + "/" + cleanName
	}
	_, absTarget, cleanRel, err := s.resolveUserRelPath(uid, scope, targetRel, false)
	if err != nil {
		return "", err
	}
	if lm := s.LockManager(); lm != nil {
		if lErr := lm.CheckVaultUnlocked(uid, scope, cleanRel); lErr != nil {
			return "", lErr
		}
	}
	if s.useOSS() {
		key := s.objStore.Key("users", uid, scope, cleanRel)
		if err := s.objStore.Put(context.Background(), key, data, storage.DetectContentType(cleanRel, data)); err != nil {
			return "", err
		}
		return cleanRel, nil
	}
	if err := os.MkdirAll(filepath.Dir(absTarget), 0o755); err != nil {
		return "", err
	}
	if err := os.WriteFile(absTarget, data, 0o644); err != nil {
		return "", err
	}
	return cleanRel, nil
}

func (s *Service) PruneUserVersions(uid, docID string) (int64, int64, error) {
	if strings.TrimSpace(uid) == "" {
		return 0, 0, ErrUnauthorized
	}
	docID = strings.TrimSpace(docID)
	var count int64
	var bytesFreed int64
	if docID != "" {
		_ = s.store.DB.QueryRow(`
			SELECT COUNT(*), COALESCE(SUM(LENGTH(CAST(v.content AS BLOB))), 0)
			FROM document_versions v
			JOIN documents d ON d.id = v.doc_id
			WHERE d.owner_id = ? AND d.id = ?
		`, uid, docID).Scan(&count, &bytesFreed)
		if _, err := s.store.DB.Exec(`
			DELETE FROM document_versions
			WHERE doc_id IN (SELECT id FROM documents WHERE owner_id = ? AND id = ?)
		`, uid, docID); err != nil {
			return 0, 0, err
		}
		return count, bytesFreed, nil
	}
	_ = s.store.DB.QueryRow(`
		SELECT COUNT(*), COALESCE(SUM(LENGTH(CAST(v.content AS BLOB))), 0)
		FROM document_versions v
		JOIN documents d ON d.id = v.doc_id
		WHERE d.owner_id = ?
	`, uid).Scan(&count, &bytesFreed)
	if _, err := s.store.DB.Exec(`
		DELETE FROM document_versions
		WHERE doc_id IN (SELECT id FROM documents WHERE owner_id = ?)
	`, uid); err != nil {
		return 0, 0, err
	}
	return count, bytesFreed, nil
}

// ClearUserScope removes all files and subdirectories under uploads or artifacts for uid while preserving the scope root.
func (s *Service) ClearUserScope(uid, scope string) (int, int64, error) {
	if strings.TrimSpace(uid) == "" {
		return 0, 0, ErrUnauthorized
	}
	scope = strings.ToLower(strings.TrimSpace(scope))
	if scope != "uploads" && scope != "artifacts" {
		return 0, 0, fmt.Errorf("仅支持清空 uploads 或 artifacts 目录")
	}
	_, upDir, artDir := s.cfg.UserDirs(uid)
	rootDir := upDir
	if scope == "artifacts" {
		rootDir = artDir
	}
	if lm := s.LockManager(); lm != nil {
		if lErr := lm.CheckScopeClearAllowed(uid, scope); lErr != nil {
			return 0, 0, lErr
		}
	}
	if s.useOSS() {
		prefix := s.objStore.Key("users", uid, scope) + "/"
		removed, freed, dErr := s.objStore.DeletePrefix(context.Background(), prefix)
		if dErr != nil {
			return removed, freed, dErr
		}
		if scope == "uploads" {
			_, _ = s.store.DB.Exec(`DELETE FROM session_attachments WHERE owner_id = ? AND file_path LIKE ?`, uid, "oss://"+prefix+"%")
		}
		if lm := s.LockManager(); lm != nil {
			lm.ClearVaultScopeLocks(uid, scope)
		}
		return removed, freed, nil
	}
	_ = os.MkdirAll(rootDir, 0o755)

	removed := 0
	var freed int64
	_ = filepath.WalkDir(rootDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil || path == rootDir || d.IsDir() {
			return nil
		}
		if info, iErr := d.Info(); iErr == nil {
			freed += info.Size()
		}
		removed++
		return nil
	})

	entries, err := os.ReadDir(rootDir)
	if err != nil {
		return 0, 0, err
	}
	for _, ent := range entries {
		if rmErr := os.RemoveAll(filepath.Join(rootDir, ent.Name())); rmErr != nil {
			return removed, freed, rmErr
		}
		if ent.IsDir() {
			removed++
		}
	}

	if scope == "uploads" {
		prefix := rootDir + string(filepath.Separator)
		_, _ = s.store.DB.Exec(`DELETE FROM session_attachments WHERE owner_id = ? AND (file_path = ? OR file_path LIKE ?)`, uid, rootDir, prefix+"%")
	}
	if lm := s.LockManager(); lm != nil {
		lm.ClearVaultScopeLocks(uid, scope)
	}
	return removed, freed, nil
}

// HolosUserQuotaInfo describes a registered user, membership tier, and read-only storage telemetry.
type HolosUserQuotaInfo struct {
	ID             string `json:"id"`
	HolosSub       string `json:"holos_sub"`
	Username       string `json:"username"`
	DisplayName    string `json:"display_name"`
	Email          string `json:"email"`
	MembershipTier string `json:"membership_tier"`
	QuotaBytes     int64  `json:"quota_bytes"`
	UsedBytes      int64  `json:"used_bytes"`
	DailyToolLimit int    `json:"daily_tool_limit"`
	TodayToolCalls int    `json:"today_tool_calls"`
	CreatedAt      string `json:"created_at"`
	UpdatedAt      string `json:"updated_at"`
}

// FormatBytes formats a byte count into a human-readable unit string.
func FormatBytes(b int64) string {
	switch {
	case b >= 1024*1024*1024:
		gb := float64(b) / float64(1024*1024*1024)
		if b%(1024*1024*1024) == 0 {
			return fmt.Sprintf("%.0f GB", gb)
		}
		return fmt.Sprintf("%.2f GB", gb)
	case b >= 1024*1024:
		mb := float64(b) / float64(1024*1024)
		if b%(1024*1024) == 0 {
			return fmt.Sprintf("%.0f MB", mb)
		}
		return fmt.Sprintf("%.1f MB", mb)
	case b >= 1024:
		return fmt.Sprintf("%.1f KB", float64(b)/1024)
	default:
		return fmt.Sprintf("%d B", b)
	}
}

// ListUsersForMonitor lists all registered cloud accounts and their live storage & membership summary.
func (s *Service) ListUsersForMonitor() ([]HolosUserQuotaInfo, error) {
	if s == nil || s.store == nil {
		return []HolosUserQuotaInfo{}, nil
	}
	rows, err := s.store.DB.Query(`
		SELECT id, COALESCE(holos_sub, ''), COALESCE(username, ''), COALESCE(display_name, ''),
		       COALESCE(email, ''), COALESCE(membership_tier, 'arche'), quota_bytes, created_at, updated_at
		FROM users
		ORDER BY updated_at DESC, created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	out := make([]HolosUserQuotaInfo, 0)
	for rows.Next() {
		var u HolosUserQuotaInfo
		if err := rows.Scan(&u.ID, &u.HolosSub, &u.Username, &u.DisplayName, &u.Email, &u.MembershipTier, &u.QuotaBytes, &u.CreatedAt, &u.UpdatedAt); err != nil {
			continue
		}
		if u.QuotaBytes <= 0 {
			u.QuotaBytes = DefaultQuotaBytes
		}
		out = append(out, u)
	}
	_ = rows.Close()

	for i := range out {
		if st, sErr := s.GetMembershipStatus(out[i].ID); sErr == nil && st != nil {
			out[i].MembershipTier = st.CurrentTier.FullName
			out[i].DailyToolLimit = st.CurrentTier.DailyToolLimit
			out[i].TodayToolCalls = st.Stats.TodayToolCalls
			out[i].QuotaBytes = st.CurrentTier.StorageBytes
		}
		out[i].UsedBytes = s.CalcUsedBytes(out[i].ID)
	}
	return out, nil
}
