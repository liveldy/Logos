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
	"encoding/hex"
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
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

const DefaultQuotaBytes int64 = 64 * 1024 * 1024 // 64 MB per cloud user

var (
	ErrUnauthorized  = errors.New("未登录或登录状态已失效，请先登录")
	ErrQuotaExceeded = errors.New("云端存储空间已达到 64 MB 上限")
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
	ID         string `json:"id"`
	Username   string `json:"username"`
	Email      string `json:"email"`
	QuotaBytes int64  `json:"quota_bytes"`
	UsedBytes  int64  `json:"used_bytes"`
	CreatedAt  string `json:"created_at"`
}

type Service struct {
	cfg    *config.Config
	store  *db.Store
	secret []byte
}

func NewService(cfg *config.Config, store *db.Store) (*Service, error) {
	sec, err := loadOrCreateSecret(filepath.Join(cfg.Snapshot().DataDir, ".auth_secret"))
	if err != nil {
		return nil, err
	}
	return &Service{cfg: cfg, store: store, secret: sec}, nil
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

func pbkdf2SHA256(password, salt []byte, iter, keyLen int) []byte {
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

func hashPassword(password string) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	dk := pbkdf2SHA256([]byte(password), salt, 80000, 32)
	return fmt.Sprintf("pbkdf2$80000$%s$%s", hex.EncodeToString(salt), hex.EncodeToString(dk)), nil
}

func verifyPassword(password, stored string) bool {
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
	got := pbkdf2SHA256([]byte(password), salt, 80000, len(want))
	return subtle.ConstantTimeCompare(got, want) == 1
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
		return fmt.Errorf("当前服务端未启用 SMTP 发信服务（可使用账密注册，或在服务端配置 LOGOS_SMTP_ADDR / LOGOS_SMTP_FROM）")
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
	Mode     string `json:"mode"` // username | email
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
	if mode == "" {
		if in.Email != "" && in.Username == "" {
			mode = "email"
		} else {
			mode = "username"
		}
	}

	if mode == "email" {
		if _, err := mail.ParseAddress(in.Email); err != nil || !strings.Contains(in.Email, "@") {
			return nil, "", fmt.Errorf("请输入有效邮箱地址")
		}
		if s.cfg.Snapshot().SMTPAddr != "" {
			if err := s.verifyEmailCode(in.Email, in.Code); err != nil {
				return nil, "", err
			}
		}
	} else {
		if !reUsername.MatchString(in.Username) {
			return nil, "", fmt.Errorf("用户名需为 3~32 位字母、数字、中文或 _ . -")
		}
		if in.Email != "" {
			if _, err := mail.ParseAddress(in.Email); err != nil {
				return nil, "", fmt.Errorf("邮箱格式不正确")
			}
			if s.cfg.Snapshot().SMTPAddr != "" && in.Code != "" {
				if err := s.verifyEmailCode(in.Email, in.Code); err != nil {
					return nil, "", err
				}
			}
		}
	}

	hash, err := hashPassword(in.Password)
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
	if err == sql.ErrNoRows || !verifyPassword(password, hash) {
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
	var u User
	var uNull, eNull sql.NullString
	err := s.store.DB.QueryRow(`
		SELECT id, username, email, quota_bytes, created_at
		FROM users WHERE id = ?
	`, uid).Scan(&u.ID, &uNull, &eNull, &u.QuotaBytes, &u.CreatedAt)
	if err == sql.ErrNoRows {
		return nil, ErrUnauthorized
	}
	if err != nil {
		return nil, err
	}
	u.Username = uNull.String
	u.Email = eNull.String
	u.UsedBytes = s.CalcUsedBytes(u.ID)
	return &u, nil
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
		  COALESCE((SELECT SUM(LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(description AS BLOB))) FROM books WHERE owner_id = ?), 0)
	`, uid, uid, uid).Scan(&dbBytes)

	var fileBytes int64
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
	return dbBytes + fileBytes
}

func (s *Service) CheckQuota(uid string, addBytes int64) error {
	if uid == "" || addBytes <= 0 {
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
