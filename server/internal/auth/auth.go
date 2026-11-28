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
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/config"
	"logos-server/internal/db"
)

const DefaultQuotaBytes int64 = 64 * 1024 * 1024 // Default 64 MB per cloud user
const MinQuotaBytes int64 = 1 * 1024 * 1024
const MaxQuotaBytes int64 = 100 * 1024 * 1024 * 1024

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
	ID          string `json:"id"`
	HolosSub    string `json:"holos_sub,omitempty"`
	Username    string `json:"username"`
	DisplayName string `json:"display_name,omitempty"`
	AvatarURL   string `json:"avatar_url,omitempty"`
	Email       string `json:"email"`
	QuotaBytes  int64  `json:"quota_bytes"`
	UsedBytes   int64  `json:"used_bytes"`
	CreatedAt   string `json:"created_at"`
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
	var subNull, uNull, dnNull, avNull, eNull sql.NullString
	err := s.store.DB.QueryRow(`
		SELECT id, holos_sub, username, display_name, avatar_url, email, quota_bytes, created_at
		FROM users WHERE id = ?
	`, uid).Scan(&u.ID, &subNull, &uNull, &dnNull, &avNull, &eNull, &u.QuotaBytes, &u.CreatedAt)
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
	if u.DisplayName == "" {
		u.DisplayName = u.Username
	}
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
		  COALESCE((SELECT SUM(LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(description AS BLOB)) + LENGTH(CAST(cover AS BLOB))) FROM books WHERE owner_id = ?), 0)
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

type QuotaBreakdown struct {
	DocsBytes      int64 `json:"docs_bytes"`
	DocCount       int   `json:"doc_count"`
	VersionsBytes  int64 `json:"versions_bytes"`
	VersionCount   int   `json:"version_count"`
	BooksBytes     int64 `json:"books_bytes"`
	BookCount      int   `json:"book_count"`
	UploadsBytes   int64 `json:"uploads_bytes"`
	UploadCount    int   `json:"upload_count"`
	ArtifactsBytes int64 `json:"artifacts_bytes"`
	ArtifactCount  int   `json:"artifact_count"`
	TotalBytes     int64 `json:"total_bytes"`
	QuotaBytes     int64 `json:"quota_bytes"`
}

type StorageBookItem struct {
	ID         string `json:"id"`
	Title      string `json:"title"`
	Author     string `json:"author"`
	DocCount   int    `json:"doc_count"`
	TotalBytes int64  `json:"total_bytes"`
	UpdatedAt  string `json:"updated_at"`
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
	UpdatedAt     string `json:"updated_at"`
}

type StorageFileItem struct {
	Scope       string `json:"scope"` // "uploads" | "artifacts"
	RelPath     string `json:"rel_path"`
	Name        string `json:"name"`
	Dir         string `json:"dir"`
	IsDir       bool   `json:"is_dir"`
	SizeBytes   int64  `json:"size_bytes"`
	ModifiedAt  string `json:"modified_at"`
	DownloadURL string `json:"download_url,omitempty"`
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

	bookBytesMap := map[string]int64{}
	books := make([]StorageBookItem, 0)
	bRows, err := s.store.DB.Query(`
		SELECT id, title, author, updated_at,
		       LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(description AS BLOB)) + LENGTH(CAST(cover AS BLOB))
		FROM books WHERE owner_id = ? ORDER BY updated_at DESC
	`, uid)
	if err == nil {
		defer bRows.Close()
		for bRows.Next() {
			var it StorageBookItem
			var metaBytes int64
			if err := bRows.Scan(&it.ID, &it.Title, &it.Author, &it.UpdatedAt, &metaBytes); err == nil {
				it.TotalBytes = metaBytes
				bookBytesMap[it.ID] = metaBytes
				books = append(books, it)
			}
		}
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
		SELECT d.id, d.book_id, d.group_name, d.title, d.path, d.word_count, d.updated_at,
		       LENGTH(CAST(d.title AS BLOB)) + LENGTH(CAST(d.path AS BLOB)) + LENGTH(CAST(d.content AS BLOB)),
		       COALESCE((SELECT COUNT(*) FROM document_versions v WHERE v.doc_id = d.id), 0),
		       COALESCE((SELECT SUM(LENGTH(CAST(v.content AS BLOB))) FROM document_versions v WHERE v.doc_id = d.id), 0)
		FROM documents d
		WHERE d.owner_id = ?
		ORDER BY d.updated_at DESC
	`, uid)
	if err == nil {
		defer dRows.Close()
		for dRows.Next() {
			var it StorageDocItem
			if err := dRows.Scan(
				&it.ID, &it.BookID, &it.GroupName, &it.Title, &it.Path,
				&it.WordCount, &it.UpdatedAt, &it.SizeBytes, &it.VersionCount, &it.VersionsBytes,
			); err == nil {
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
	}

	for i := range books {
		books[i].DocCount = bookDocCount[books[i].ID]
		books[i].TotalBytes += bookDocSum[books[i].ID]
	}

	_, upDir, artDir := s.cfg.UserDirs(uid)
	files := make([]StorageFileItem, 0)
	var upBytes, artBytes int64
	var upCount, artCount int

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
			item := StorageFileItem{
				Scope:      scope,
				RelPath:    relSlash,
				Name:       d.Name(),
				Dir:        dirPart,
				IsDir:      d.IsDir(),
				ModifiedAt: info.ModTime().UTC().Format(time.RFC3339),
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

	sort.Slice(files, func(i, j int) bool {
		if files[i].Scope != files[j].Scope {
			return files[i].Scope < files[j].Scope
		}
		if files[i].IsDir != files[j].IsDir {
			return files[i].IsDir && !files[j].IsDir
		}
		return files[i].RelPath < files[j].RelPath
	})

	total := docsBytes + versionsBytes + booksBytes + upBytes + artBytes
	user.UsedBytes = total
	return &StorageOverview{
		User: user,
		Breakdown: QuotaBreakdown{
			DocsBytes:      docsBytes,
			DocCount:       len(docs),
			VersionsBytes:  versionsBytes,
			VersionCount:   versionTotal,
			BooksBytes:     booksBytes,
			BookCount:      len(books),
			UploadsBytes:   upBytes,
			UploadCount:    upCount,
			ArtifactsBytes: artBytes,
			ArtifactCount:  artCount,
			TotalBytes:     total,
			QuotaBytes:     user.QuotaBytes,
		},
		Books: books,
		Docs:  docs,
		Files: files,
	}, nil
}

func (s *Service) CreateUserDir(uid, scope, relDir string) error {
	_, absTarget, _, err := s.resolveUserRelPath(uid, scope, relDir, false)
	if err != nil {
		return err
	}
	return os.MkdirAll(absTarget, 0o755)
}

func (s *Service) ResolveUserFilePath(uid, scope, relPath string) (string, string, error) {
	_, absTarget, cleanRel, err := s.resolveUserRelPath(uid, scope, relPath, false)
	if err != nil {
		return "", "", err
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
	if srcAbs == dstAbs {
		return nil
	}
	srcInfo, err := os.Stat(srcAbs)
	if err != nil {
		return fmt.Errorf("源文件或目录不存在")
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
	_, absTarget, _, err := s.resolveUserRelPath(uid, scope, relPath, false)
	if err != nil {
		return err
	}
	info, err := os.Stat(absTarget)
	if err != nil {
		return fmt.Errorf("目标文件或目录不存在")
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
		return os.RemoveAll(absTarget)
	}
	_, _ = s.store.DB.Exec(`DELETE FROM session_attachments WHERE owner_id = ? AND file_path = ?`, uid, absTarget)
	return os.Remove(absTarget)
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
	return removed, freed, nil
}

// HolosUserQuotaInfo describes a cloud user and live storage usage for Holos Global Monitor.
type HolosUserQuotaInfo struct {
	ID          string `json:"id"`
	HolosSub    string `json:"holos_sub"`
	Username    string `json:"username"`
	DisplayName string `json:"display_name"`
	Email       string `json:"email"`
	QuotaBytes  int64  `json:"quota_bytes"`
	UsedBytes   int64  `json:"used_bytes"`
	CreatedAt   string `json:"created_at"`
	UpdatedAt   string `json:"updated_at"`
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

// ParseQuotaBytes parses an administrator quota specification (e.g. "256", "512MB", "1.5GB", "default").
func ParseQuotaBytes(raw string) (int64, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return 0, fmt.Errorf("配额不能为空")
	}
	low := strings.ToLower(s)
	if low == "default" || low == "reset" || s == "默认" || s == "重置" || low == "0" {
		return DefaultQuotaBytes, nil
	}

	// Split leading decimal number and trailing unit
	compact := strings.ReplaceAll(strings.ToUpper(s), " ", "")
	splitIdx := 0
	for splitIdx < len(compact) {
		ch := compact[splitIdx]
		if (ch >= '0' && ch <= '9') || ch == '.' {
			splitIdx++
			continue
		}
		break
	}
	if splitIdx == 0 {
		return 0, fmt.Errorf("无法识别配额数值 %q，请输入如 128、256MB、1GB 或 default", raw)
	}
	numStr := compact[:splitIdx]
	unit := compact[splitIdx:]

	val, err := strconvParseFloat(numStr)
	if err != nil || val <= 0 {
		return 0, fmt.Errorf("配额数值无效 %q", raw)
	}

	var mult float64
	switch unit {
	case "", "M", "MB", "MIB":
		mult = 1024 * 1024
	case "G", "GB", "GIB":
		mult = 1024 * 1024 * 1024
	case "K", "KB", "KIB":
		mult = 1024
	case "B":
		mult = 1
	case "T", "TB", "TIB":
		mult = 1024 * 1024 * 1024 * 1024
	default:
		return 0, fmt.Errorf("不支持的容量单位 %q（支持 B / KB / MB / GB）", unit)
	}

	bytesVal := int64(val*mult + 0.5)
	if bytesVal < MinQuotaBytes || bytesVal > MaxQuotaBytes {
		return 0, fmt.Errorf("配额必须在 %s 至 %s 之间", FormatBytes(MinQuotaBytes), FormatBytes(MaxQuotaBytes))
	}
	return bytesVal, nil
}

func strconvParseFloat(s string) (float64, error) {
	var intPart float64
	var fracPart float64
	fracDiv := 1.0
	seenDot := false
	seenDigit := false
	for i := 0; i < len(s); i++ {
		c := s[i]
		if c == '.' {
			if seenDot {
				return 0, fmt.Errorf("invalid number")
			}
			seenDot = true
			continue
		}
		if c < '0' || c > '9' {
			return 0, fmt.Errorf("invalid number")
		}
		seenDigit = true
		d := float64(c - '0')
		if !seenDot {
			intPart = intPart*10 + d
		} else {
			fracDiv *= 10
			fracPart += d / fracDiv
		}
	}
	if !seenDigit {
		return 0, fmt.Errorf("invalid number")
	}
	return intPart + fracPart, nil
}

// ListUsersForMonitor lists all registered cloud accounts and their live storage consumption.
func (s *Service) ListUsersForMonitor() ([]HolosUserQuotaInfo, error) {
	if s == nil || s.store == nil {
		return []HolosUserQuotaInfo{}, nil
	}
	rows, err := s.store.DB.Query(`
		SELECT id, COALESCE(holos_sub, ''), COALESCE(username, ''), COALESCE(display_name, ''),
		       COALESCE(email, ''), quota_bytes, created_at, updated_at
		FROM users
		ORDER BY updated_at DESC, created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	out := make([]HolosUserQuotaInfo, 0)
	for rows.Next() {
		var u HolosUserQuotaInfo
		if err := rows.Scan(&u.ID, &u.HolosSub, &u.Username, &u.DisplayName, &u.Email, &u.QuotaBytes, &u.CreatedAt, &u.UpdatedAt); err != nil {
			continue
		}
		if u.QuotaBytes <= 0 {
			u.QuotaBytes = DefaultQuotaBytes
		}
		out = append(out, u)
	}
	_ = rows.Close()

	// Populate UsedBytes after releasing the SQLite connection held by rows
	for i := range out {
		out[i].UsedBytes = s.CalcUsedBytes(out[i].ID)
	}
	return out, nil
}

// UpdateUserQuota updates the cloud storage quota for a user identified by id, holos_sub, username, or email.
func (s *Service) UpdateUserQuota(target string, quotaBytes int64) (*User, error) {
	if s == nil || s.store == nil {
		return nil, fmt.Errorf("auth service unavailable")
	}
	target = strings.TrimSpace(target)
	if target == "" {
		return nil, fmt.Errorf("请指定要调整配额的用户 ID")
	}
	if quotaBytes < MinQuotaBytes || quotaBytes > MaxQuotaBytes {
		return nil, fmt.Errorf("配额必须在 %s 至 %s 之间", FormatBytes(MinQuotaBytes), FormatBytes(MaxQuotaBytes))
	}
	var uid string
	err := s.store.DB.QueryRow(`
		SELECT id FROM users
		WHERE id = ? OR holos_sub = ? OR LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)
		LIMIT 1
	`, target, target, target, target).Scan(&uid)
	if err != nil || uid == "" {
		return nil, fmt.Errorf("未找到云端用户: %s", target)
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := s.store.DB.Exec(`UPDATE users SET quota_bytes = ?, updated_at = ? WHERE id = ?`, quotaBytes, now, uid); err != nil {
		return nil, err
	}
	return s.GetUser(uid)
}

// UpdateAllUsersQuota applies a uniform cloud storage quota across all registered cloud accounts.
func (s *Service) UpdateAllUsersQuota(quotaBytes int64) (int64, error) {
	if s == nil || s.store == nil {
		return 0, fmt.Errorf("auth service unavailable")
	}
	if quotaBytes < MinQuotaBytes || quotaBytes > MaxQuotaBytes {
		return 0, fmt.Errorf("配额必须在 %s 至 %s 之间", FormatBytes(MinQuotaBytes), FormatBytes(MaxQuotaBytes))
	}
	now := time.Now().UTC().Format(time.RFC3339)
	res, err := s.store.DB.Exec(`UPDATE users SET quota_bytes = ?, updated_at = ?`, quotaBytes, now)
	if err != nil {
		return 0, err
	}
	n, _ := res.RowsAffected()
	return n, nil
}
