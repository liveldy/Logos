package kb

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/locks"
	"logos-server/internal/tools"
)

var (
	ErrNotFound         = errors.New("document not found")
	ErrArchived         = errors.New("该文档或所属书籍已归档，请先在知识库中解除归档后再浏览、修改或引用")
	ErrInvalidResumeDoc = errors.New("简历文档格式不符合规范")
)

type Book struct {
	ID                    string   `json:"id"`
	Slug                  string   `json:"slug"`
	CollectionID          string   `json:"collection_id,omitempty"`
	Title                 string   `json:"title"`
	Author                string   `json:"author"`
	Cover                 string   `json:"cover"` // preset motif, image URL, or raster data URI
	Description           string   `json:"description"`
	Tags                  []string `json:"tags"`
	SortMode              string   `json:"sort_mode"` // manual | name | date
	DocCount              int      `json:"doc_count"`
	SourceShareID         string   `json:"source_share_id,omitempty"`
	SourceShareUpdatedAt  string   `json:"source_share_updated_at,omitempty"`
	Archived              bool     `json:"archived,omitempty"`
	ArchivedAt            string   `json:"archived_at,omitempty"`
	HasPassword           bool     `json:"has_password,omitempty"`
	CollectionHasPassword bool     `json:"collection_has_password,omitempty"`
	Locked                bool     `json:"locked,omitempty"`
	UnlockedUntil         int64    `json:"unlocked_until,omitempty"`
	passwordHash          string
	CreatedAt             string   `json:"created_at"`
	UpdatedAt             string   `json:"updated_at"`
}

type Document struct {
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
	SourceShareID         string   `json:"source_share_id,omitempty"`
	SourceShareUpdatedAt  string   `json:"source_share_updated_at,omitempty"`
	Archived              bool     `json:"archived,omitempty"`
	ArchivedAt            string   `json:"archived_at,omitempty"`
	HasPassword           bool     `json:"has_password,omitempty"`
	BookHasPassword       bool     `json:"book_has_password,omitempty"`
	CollectionHasPassword bool     `json:"collection_has_password,omitempty"`
	Locked                bool     `json:"locked,omitempty"`
	UnlockedUntil         int64    `json:"unlocked_until,omitempty"`
	passwordHash          string
	CreatedAt             string   `json:"created_at"`
	UpdatedAt             string   `json:"updated_at"`
}

type DocSummary struct {
	ID                    string   `json:"id"`
	BookID                string   `json:"book_id"`
	CollectionID          string   `json:"collection_id,omitempty"`
	GroupName             string   `json:"group_name"`
	SortOrder             int      `json:"sort_order"`
	Path                  string   `json:"path"`
	Title                 string   `json:"title"`
	Tags                  []string `json:"tags"`
	WordCount             int      `json:"word_count"`
	Snippet               string   `json:"snippet,omitempty"`
	UpdatedBy             string   `json:"updated_by"`
	SourceShareID         string   `json:"source_share_id,omitempty"`
	SourceShareUpdatedAt  string   `json:"source_share_updated_at,omitempty"`
	Archived              bool     `json:"archived,omitempty"`
	ArchivedAt            string   `json:"archived_at,omitempty"`
	HasPassword           bool     `json:"has_password,omitempty"`
	BookHasPassword       bool     `json:"book_has_password,omitempty"`
	CollectionHasPassword bool     `json:"collection_has_password,omitempty"`
	Locked                bool     `json:"locked,omitempty"`
	UnlockedUntil         int64    `json:"unlocked_until,omitempty"`
	UpdatedAt             string   `json:"updated_at"`
}

type DocVersion struct {
	ID        string `json:"id"`
	DocID     string `json:"doc_id"`
	Content   string `json:"content"`
	Author    string `json:"author"`
	Summary   string `json:"summary"`
	CreatedAt string `json:"created_at"`
}

type Proposal struct {
	ID           string `json:"id"`
	SessionID    string `json:"session_id"`
	MessageID    string `json:"message_id"`
	Action       string `json:"action"` // create | update | move | batch_move | delete | book_create | book_update | book_delete
	DocID        string `json:"doc_id"` // also stores book_id for book_* actions
	Path         string `json:"path"`   // book_id/path or book slug
	GroupName    string `json:"group_name,omitempty"`
	Title        string `json:"title"`
	Reason       string `json:"reason"`
	OldContent   string `json:"old_content"`
	NewContent   string `json:"new_content"`
	DiffPreview  string `json:"diff_preview"`
	Status       string `json:"status"` // pending | approved | rejected
	ReviewerNote string `json:"reviewer_note"`
	CreatedAt    string `json:"created_at"`
	ResolvedAt   string `json:"resolved_at,omitempty"`
}

type MoveDocProposalItem struct {
	DocID     string `json:"doc_id"`
	OldPath   string `json:"old_path,omitempty"`
	OldBookID string `json:"old_book_id,omitempty"`
	OldGroup  string `json:"old_group,omitempty"`
	OldTitle  string `json:"old_title,omitempty"`
	BookID    string `json:"book_id"`              // "__KEEP__", "", or target book ID/title
	GroupName string `json:"group_name"`           // "__KEEP__", "", or target group name
	NewPath   string `json:"new_path,omitempty"`   // optional explicit target path
	Title     string `json:"title,omitempty"`      // optional new title
}

type MoveProposalPayload struct {
	Items []MoveDocProposalItem `json:"items"`
}

type BookProposalPayload struct {
	BookID      string   `json:"book_id,omitempty"`
	Title       string   `json:"title"`
	Author      string   `json:"author"`
	Cover       string   `json:"cover"`
	Description string   `json:"description"`
	Tags        []string `json:"tags,omitempty"`
}

type Manager struct {
	mu      sync.RWMutex
	store   *db.Store
	cfg     *config.Config
	lockMgr *locks.Manager
	onEvt   func(eventType string, data any)
	quotaFn func(ownerID string, addBytes int64) error
	editFn  func(ownerID, oldContent, newContent string)
}

func NewManager(store *db.Store, cfg *config.Config, onEvt func(string, any)) (*Manager, error) {
	m := &Manager{
		store:   store,
		cfg:     cfg,
		lockMgr: locks.NewManager(store),
		onEvt:   onEvt,
	}
	if !cfg.Snapshot().CloudMode {
		if err := m.syncFromVaultOrSeed(); err != nil {
			return nil, err
		}
	}
	return m, nil
}

func (m *Manager) LockManager() *locks.Manager {
	return m.lockMgr
}

func (m *Manager) bookPasswordMetaMapLocked(ownerID string) (map[string]string, map[string]string) {
	hashes := map[string]string{}
	titles := map[string]string{}
	rows, err := m.store.DB.Query(`SELECT id, title, COALESCE(password_hash, '') FROM books WHERE owner_id = ?`, ownerID)
	if err != nil {
		return hashes, titles
	}
	defer rows.Close()
	for rows.Next() {
		var id, title, pwHash string
		if rows.Scan(&id, &title, &pwHash) == nil {
			if strings.TrimSpace(pwHash) != "" {
				hashes[id] = pwHash
			}
			titles[id] = title
		}
	}
	return hashes, titles
}

func (m *Manager) populateBookLockState(b *Book, ctx lockMetaCtx, cooldowns map[string]int64) {
	if b == nil {
		return
	}
	bookHasPw := strings.TrimSpace(b.passwordHash) != ""
	colHasPw := b.CollectionID != "" && strings.TrimSpace(ctx.colHashes[b.CollectionID]) != ""
	hasPw, locked, until := locks.EvalBookState(b.ID, bookHasPw, b.CollectionID, colHasPw, cooldowns)
	b.HasPassword = hasPw
	b.CollectionHasPassword = colHasPw
	b.Locked = locked
	b.UnlockedUntil = until
}

func (m *Manager) populateDocLockState(d *Document, ctx lockMetaCtx, cooldowns map[string]int64) {
	if d == nil {
		return
	}
	docHasPw := strings.TrimSpace(d.passwordHash) != ""
	effColID := strings.TrimSpace(d.CollectionID)
	if strings.TrimSpace(d.BookID) != "" {
		if bc := strings.TrimSpace(ctx.bookCols[d.BookID]); bc != "" {
			effColID = bc
			d.CollectionID = bc
		}
	}
	bookHasPw := d.BookID != "" && strings.TrimSpace(ctx.bookHashes[d.BookID]) != ""
	colHasPw := effColID != "" && strings.TrimSpace(ctx.colHashes[effColID]) != ""
	hasPw, locked, until := locks.EvalDocStateWithCollection(d.ID, docHasPw, d.BookID, bookHasPw, effColID, colHasPw, cooldowns)
	d.HasPassword = hasPw
	d.BookHasPassword = bookHasPw
	d.CollectionHasPassword = colHasPw
	d.Locked = locked
	d.UnlockedUntil = until
	if d.Locked {
		d.Content = ""
	}
}

func (m *Manager) populateSummaryLockState(d *DocSummary, docHasPw bool, ctx lockMetaCtx, cooldowns map[string]int64) {
	if d == nil {
		return
	}
	effColID := strings.TrimSpace(d.CollectionID)
	if strings.TrimSpace(d.BookID) != "" {
		if bc := strings.TrimSpace(ctx.bookCols[d.BookID]); bc != "" {
			effColID = bc
			d.CollectionID = bc
		}
	}
	bookHasPw := d.BookID != "" && strings.TrimSpace(ctx.bookHashes[d.BookID]) != ""
	colHasPw := effColID != "" && strings.TrimSpace(ctx.colHashes[effColID]) != ""
	hasPw, locked, until := locks.EvalDocStateWithCollection(d.ID, docHasPw, d.BookID, bookHasPw, effColID, colHasPw, cooldowns)
	d.HasPassword = hasPw
	d.BookHasPassword = bookHasPw
	d.CollectionHasPassword = colHasPw
	d.Locked = locked
	d.UnlockedUntil = until
}

func (m *Manager) checkBookUnlockedLocked(ownerID string, b *Book) error {
	if b == nil || m.lockMgr == nil {
		return nil
	}
	if strings.TrimSpace(b.CollectionID) != "" {
		if c, cErr := m.getCollectionLocked(ownerID, b.CollectionID); cErr == nil && c != nil {
			if err := m.checkCollectionUnlockedLocked(ownerID, c); err != nil {
				return err
			}
		}
	}
	return m.lockMgr.CheckBookUnlocked(ownerID, b.ID, b.Title, b.passwordHash)
}

func (m *Manager) checkDocUnlockedLocked(ownerID string, d *Document) error {
	if d == nil || m.lockMgr == nil {
		return nil
	}
	colChecked := ""
	if strings.TrimSpace(d.BookID) != "" {
		if b, err := m.getBookLocked(ownerID, d.BookID); err == nil && b != nil {
			if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
				return lErr
			}
			colChecked = b.CollectionID
		}
	}
	if strings.TrimSpace(d.CollectionID) != "" && d.CollectionID != colChecked {
		if c, cErr := m.getCollectionLocked(ownerID, d.CollectionID); cErr == nil && c != nil {
			if lErr := m.checkCollectionUnlockedLocked(ownerID, c); lErr != nil {
				return lErr
			}
		}
	}
	return m.lockMgr.CheckDocUnlocked(ownerID, d.ID, d.Title, d.passwordHash, "", "", "")
}

func lockedDocMatchesMetadataQuery(title, path, q string) bool {
	hay := strings.ToLower(title + "\n" + path)
	trimmed := strings.ToLower(strings.TrimSpace(q))
	if trimmed == "" {
		return true
	}
	if strings.Contains(hay, trimmed) {
		return true
	}
	fields := strings.Fields(trimmed)
	if len(fields) == 0 {
		return false
	}
	for _, f := range fields {
		if !strings.Contains(hay, f) {
			return false
		}
	}
	return true
}

func (m *Manager) SetQuotaChecker(fn func(ownerID string, addBytes int64) error) {
	m.mu.Lock()
	m.quotaFn = fn
	m.mu.Unlock()
}

func (m *Manager) SetEditTracker(fn func(ownerID, oldContent, newContent string)) {
	m.mu.Lock()
	m.editFn = fn
	m.mu.Unlock()
}

func (m *Manager) notifyEditTracked(ownerID, oldContent, newContent string) {
	if ownerID == "" || oldContent == newContent {
		return
	}
	m.mu.RLock()
	fn := m.editFn
	m.mu.RUnlock()
	if fn != nil {
		fn(ownerID, oldContent, newContent)
	}
}

func (m *Manager) vaultFor(ownerID string) string {
	v, _, _ := m.cfg.UserDirs(ownerID)
	return v
}

func (m *Manager) checkQuota(ownerID string, addBytes int64) error {
	if ownerID == "" || addBytes <= 0 || m.quotaFn == nil {
		return nil
	}
	return m.quotaFn(ownerID, addBytes)
}

func (m *Manager) sanitizeSlug(name string) string {
	s := strings.TrimSpace(strings.ReplaceAll(name, "\\", "/"))
	s = strings.ReplaceAll(s, "/", "_")
	s = regexp.MustCompile(`[<>:"|?*]+`).ReplaceAllString(s, "_")
	s = strings.Trim(s, ". ")
	if s == "" {
		s = "book_" + uuid.NewString()[:6]
	}
	return s
}

func (m *Manager) sanitizePath(p string) string {
	p = strings.TrimSpace(strings.ReplaceAll(p, "\\", "/"))
	p = strings.TrimLeft(p, "/")
	if p == "" {
		p = "未命名笔记.md"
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

func inferTitle(path, content string) string {
	for _, line := range strings.Split(content, "\n") {
		trim := strings.TrimSpace(line)
		if strings.HasPrefix(trim, "# ") {
			return strings.TrimSpace(strings.TrimPrefix(trim, "# "))
		}
	}
	base := filepath.Base(path)
	stem, _ := tools.SplitDerivedDocExt(base)
	return stem
}

func extractTags(content string) []string {
	seen := map[string]bool{}
	var tags []string
	re := regexp.MustCompile(`(?m)^tags:\s*\[([^\]]+)\]`)
	if m := re.FindStringSubmatch(content); len(m) == 2 {
		for _, t := range strings.Split(m[1], ",") {
			t = strings.Trim(strings.TrimSpace(t), `"'`)
			if t != "" && !seen[t] {
				seen[t] = true
				tags = append(tags, t)
			}
		}
	}
	tagRe := regexp.MustCompile(`(?:^|\s)#([\p{Han}\w-]{2,24})`)
	for _, match := range tagRe.FindAllStringSubmatch(content, 12) {
		t := match[1]
		if !seen[t] {
			seen[t] = true
			tags = append(tags, t)
		}
	}
	return tags
}

func (m *Manager) getMeta(key string) string {
	var val string
	_ = m.store.DB.QueryRow(`SELECT value FROM meta WHERE key = ?`, key).Scan(&val)
	return val
}

func (m *Manager) setMeta(key, val string) {
	_, _ = m.store.DB.Exec(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, key, val)
}

func (m *Manager) syncFromVaultOrSeed() error {
	var count int
	if err := m.store.DB.QueryRow(`SELECT COUNT(*) FROM documents WHERE owner_id = ''`).Scan(&count); err != nil {
		return err
	}

	vault := m.cfg.Snapshot().VaultDir
	var mdFiles []string
	_ = filepath.WalkDir(vault, func(p string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			lowName := strings.ToLower(d.Name())
			if strings.HasSuffix(lowName, ".md") || strings.HasSuffix(lowName, ".lhw") {
				if rel, rErr := filepath.Rel(vault, p); rErr == nil {
					mdFiles = append(mdFiles, filepath.ToSlash(rel))
				}
			}
		}
		return nil
	})

	if count == 0 && len(mdFiles) == 0 && m.getMeta("local_seeded") != "1" {
		m.setMeta("local_seeded", "1")
		return m.seedDefaults()
	}
	if count > 0 || len(mdFiles) > 0 {
		m.setMeta("local_seeded", "1")
	}

	for _, rel := range mdFiles {
		var existing string
		err := m.store.DB.QueryRow(`SELECT id FROM documents WHERE owner_id = '' AND path = ?`, rel).Scan(&existing)
		if err == sql.ErrNoRows {
			raw, rErr := os.ReadFile(filepath.Join(vault, filepath.FromSlash(rel)))
			if rErr == nil {
				content := string(raw)
				_, _ = m.Create("", rel, inferTitle(rel, content), content, nil, "vault_sync")
			}
		}
	}
	return nil
}

func (m *Manager) SeedCloudUserIfEmpty(ownerID string) {
	if ownerID == "" || m.getMeta("user_seeded:"+ownerID) == "1" {
		return
	}
	m.setMeta("user_seeded:"+ownerID, "1")
	var cnt int
	if err := m.store.DB.QueryRow(`SELECT COUNT(*) FROM documents WHERE owner_id = ?`, ownerID).Scan(&cnt); err == nil && cnt == 0 {
		b, err := m.CreateBookFor(ownerID, "我的云端笔记本", "Logos", "obsidian-gold", "个人云端书籍空间", []string{"云端"})
		if err == nil {
			_, _ = m.CreateFor(ownerID, b.ID, b.Slug+"/欢迎使用云端书库.md", "欢迎使用云端书库", "# 欢迎使用云端书库\n\n您可以在此创建云端书籍与 Markdown + LaTeX 文档，云端存储空间配额由 Holos 平台统一管理。\n\n$$\nE = mc^2, \\qquad \\mathcal{F}(\\omega) = \\int_{-\\infty}^{\\infty} f(t)e^{-i\\omega t}\\,\\mathrm{d}t\n$$\n", []string{"云端", "LaTeX"}, "system")
		}
	}
}

func (m *Manager) seedDefaults() error {
	bMath, err := m.CreateBook("数学与物理笔记", "Logos Studio", "obsidian-gold", "收录微积分、傅里叶分析、电磁场与数学物理推导笔记", []string{"数学", "物理"})
	if err != nil {
		return err
	}
	bEng, err := m.CreateBook("控制与电路工程", "Logos Studio", "astral-cobalt", "经典控制理论方框图、信号流图、力学系统与电路分析", []string{"控制工程", "电路", "力学"})
	if err != nil {
		return err
	}

	seeds := []struct {
		bookID  string
		path    string
		title   string
		tags    []string
		content string
	}{
		{
			bookID: "",
			path:   "欢迎使用 Logos.md",
			title:  "欢迎使用 Logos",
			tags:   []string{"指南", "LaTeX", "工具一体化"},
			content: `# 欢迎使用 Logos

**Logos** 是一款将 **知识库（书籍 + Markdown + LaTeX）— AI 助手 — 共享工具引擎** 三位一体深度融合的智能工作台，支持 Windows 桌面端与 Android 移动端。

## 核心特点

1. **书籍化知识库与人机共权写入（Human-in-the-Loop）**：
   - 支持**书籍（Book）**归档管理（含书名、封面、作者、简介），章节采用 Markdown + LaTeX：
   $$
   \mathcal{F}(\omega) = \int_{-\infty}^{\infty} f(t)\, e^{-i\omega t}\,\mathrm{d}t
   $$
   - 当 AI 助手提议**创建、修改或删除书籍或文档**时，默认需经过您的 **Diff 审阅与显式允许** 才会写入本地 Vault。

2. **人机同具统一工具箱（Shared Dual-Mode Tools）**：
   - **文档转换器**：支持图像、PDF、DOC/DOCX 免费本地转译为 Markdown + LaTeX，并支持**一键导出为排版 PDF**。
   - **聚合搜索引擎**：并发聚合 SearXNG、Bing、百度、Wikipedia、GitHub 与 OpenAlex 学术库。
   - **科学图像绘制**：支持即时生成控制信号流图（` + "`sfg`" + `）、控制方框图（` + "`block`" + `）、力学与机电混合图（` + "`mechanics`" + `）、电路原理图（` + "`circuit`" + `）、几何作图（` + "`geometry`" + `）、3D曲面与向量场（` + "`plot3d`" + `/` + "`vectorfield`" + `）、` + "`d2`" + `、` + "`mathplot`" + `、` + "`mermaid`" + `、` + "`wavedrom`" + `、` + "`vega-lite`" + `。

` + "```" + `d2
direction: right
kb: 书籍知识库 (MD + LaTeX) {
  shape: cylinder
}
ai: Logos AI 助手
tools: 统一工具内核 (转换 / 搜索 / 绘图)
user: 用户

user -> kb: 管理书籍与章节 / 审批提案
user -> tools: 工具台直接调用
ai -> kb: 提交增删改提案 (需许可)
ai -> tools: Function Calling 调用
tools -> kb: 一键保存/导出 PDF
` + "```" + `
`,
		},
		{
			bookID: bMath.ID,
			path:   bMath.Slug + "/微积分与傅里叶分析.md",
			title:  "微积分与傅里叶分析",
			tags:   []string{"数学", "物理", "函数绘图"},
			content: `# 微积分与傅里叶分析

## 高斯积分与正态分布

经典高斯积分与概率密度函数满足：

$$
\int_{-\infty}^{\infty} e^{-a x^2}\,\mathrm{d}x = \sqrt{\frac{\pi}{a}}, \qquad \varphi(x) = \frac{1}{\sqrt{2\pi}} e^{-\frac{x^2}{2}}
$$

## 交互式函数图像（MathPlot）

` + "```" + `mathplot
{
  "title": "阻尼振荡与包络线",
  "xDomain": [-1, 10],
  "yDomain": [-1.2, 1.2],
  "data": [
    { "fn": "exp(-0.25*x) * cos(4*x)", "color": "#d49b27" },
    { "fn": "exp(-0.25*x)", "color": "#0284c7" },
    { "fn": "-exp(-0.25*x)", "color": "#0284c7" }
  ]
}
` + "```" + `
`,
		},
		{
			bookID: bEng.ID,
			path:   bEng.Slug + "/控制工程与力学系统示例.md",
			title:  "控制工程与力学系统示例",
			tags:   []string{"控制工程", "信号流图", "力学结构图"},
			content: `# 控制工程与力学系统示例

## 1. 控制工程信号流图（SFG）

` + "```" + `sfg
title: 多回路反馈系统信号流图
nodes: R(s), x1, x2, x3, x4, x5, x6, x7, Y(s)
R(s) -> x1: G_1
x1 -> x2: G_2
x2 -> x3: G_3
x3 -> x4: G_4
x4 -> x5: G_5
x5 -> x6: G_6
x6 -> x7: 1
x7 -> Y(s): 1
x1 -> x3: G_7 | top
x2 -> x6: G_8 | top
x4 -> x5: G_9 | top
x4 -> x3: -H_1 | bottom
x6 -> x5: -H_2 | bottom
x7 -> x1: -H_3 | bottom
` + "```" + `

## 2. 弹簧-质量-阻尼力学结构图（Mechanics）

` + "```" + `mechanics
title: 单自由度受迫振动系统
ceiling (90,40) -> (230,40)
spring (160,40) -> (160,115) : k
arrow (110,60) -> (110,105) : F(t)
mass (160,138) 84 44 : m
damper (160,160) -> (160,245) : f
disp (225,148) -> (225,205) : y(t)
ground (90,245) -> (230,245)
` + "```" + `

## 3. 控制链路流程图（Mermaid）

` + "```" + `mermaid
flowchart LR
    A["输入信号 x(t)"] --> B["PID 控制器"]
    B --> C["执行机构 G(s)"]
    C --> D["输出响应 y(t)"]
    D -->|负反馈| A
` + "```" + `

## 4. 数字总线时序图（WaveDrom）

` + "```" + `wavedrom
{
  "signal": [
    { "name": "CLK",  "wave": "p......" },
    { "name": "REQ",  "wave": "01..0.." },
    { "name": "DATA", "wave": "x.34.5x", "data": ["HEAD", "BODY", "CRC"] },
    { "name": "ACK",  "wave": "0...10." }
  ]
}
` + "```" + `
`,
		},
	}

	for _, s := range seeds {
		if _, err := m.Create(s.bookID, s.path, s.title, s.content, s.tags, "system"); err != nil {
			return err
		}
	}
	return nil
}

// --- Books CRUD ---

func (m *Manager) writeBookMetaFile(ownerID string, b *Book) {
	dir := filepath.Join(m.vaultFor(ownerID), b.Slug)
	_ = os.MkdirAll(dir, 0o755)
	raw, _ := json.MarshalIndent(b, "", "  ")
	_ = os.WriteFile(filepath.Join(dir, ".logos-book.json"), raw, 0o644)
}

func (m *Manager) ListBooks() ([]Book, error) {
	return m.ListBooksFor("")
}

var (
	presetCoverRe = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
	dataCoverRe   = regexp.MustCompile(`^data:image/(png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+$`)
)

const MaxBookCoverBytes = 1 << 20 // 1 MB max cover value

// SanitizeCoverValue validates preset motif IDs, safe HTTP(S)/root-relative image URLs,
// and raster image data URIs (excluding SVG to prevent script injection).
func SanitizeCoverValue(raw, fallback string) (string, error) {
	v := strings.TrimSpace(raw)
	if v == "" {
		return fallback, nil
	}
	if len(v) > MaxBookCoverBytes {
		return "", fmt.Errorf("书籍封面图片大小超出 1MB 限制")
	}
	low := strings.ToLower(v)
	if strings.HasPrefix(low, "http://") || strings.HasPrefix(low, "https://") {
		return v, nil
	}
	if strings.HasPrefix(v, "/") && !strings.HasPrefix(v, "//") {
		return v, nil
	}
	if strings.HasPrefix(low, "data:") {
		if !dataCoverRe.MatchString(v) {
			return "", fmt.Errorf("不支持的封面图片格式（仅支持 PNG/JPG/WebP/GIF）")
		}
		return v, nil
	}
	if !presetCoverRe.MatchString(v) {
		return "", fmt.Errorf("无效的封面主题名或图片链接")
	}
	return v, nil
}

func (m *Manager) ListBooksFor(ownerID string) ([]Book, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	ctx := m.loadLockMetaCtxLocked(ownerID)
	cooldowns := m.lockMgr.ListUnlockCooldowns(ownerID)
	rows, err := m.store.DB.Query(`
		SELECT b.id, b.slug, COALESCE(b.collection_id, ''), b.title, b.author, b.cover, b.description, b.tags_json, COALESCE(b.sort_mode, 'manual'),
		       COALESCE(b.source_share_id, ''), COALESCE(b.source_share_updated_at, ''),
		       COALESCE(b.archived, 0), COALESCE(b.archived_at, ''), COALESCE(b.password_hash, ''), b.created_at, b.updated_at,
		       (SELECT COUNT(*) FROM documents d WHERE d.book_id = b.id AND d.owner_id = b.owner_id) AS doc_count
		FROM books b
		WHERE b.owner_id = ?
		ORDER BY COALESCE(b.archived, 0) ASC, b.updated_at DESC
	`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Book
	for rows.Next() {
		var b Book
		var tagsRaw string
		var archInt int
		if err := rows.Scan(&b.ID, &b.Slug, &b.CollectionID, &b.Title, &b.Author, &b.Cover, &b.Description, &tagsRaw, &b.SortMode, &b.SourceShareID, &b.SourceShareUpdatedAt, &archInt, &b.ArchivedAt, &b.passwordHash, &b.CreatedAt, &b.UpdatedAt, &b.DocCount); err != nil {
			return nil, err
		}
		b.Archived = archInt != 0
		if b.SortMode == "" {
			b.SortMode = "manual"
		}
		_ = json.Unmarshal([]byte(tagsRaw), &b.Tags)
		if b.Tags == nil {
			b.Tags = []string{}
		}
		m.populateBookLockState(&b, ctx, cooldowns)
		out = append(out, b)
	}
	if out == nil {
		out = []Book{}
	}
	return out, nil
}

func (m *Manager) GetBook(idOrTitle string) (*Book, error) {
	return m.GetBookFor("", idOrTitle)
}

func (m *Manager) GetBookFor(ownerID, idOrTitle string) (*Book, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.getBookLocked(ownerID, idOrTitle)
}

func (m *Manager) getBookLocked(ownerID, idOrTitle string) (*Book, error) {
	var b Book
	var tagsRaw string
	var archInt int
	err := m.store.DB.QueryRow(`
		SELECT b.id, b.slug, COALESCE(b.collection_id, ''), b.title, b.author, b.cover, b.description, b.tags_json, COALESCE(b.sort_mode, 'manual'),
		       COALESCE(b.source_share_id, ''), COALESCE(b.source_share_updated_at, ''),
		       COALESCE(b.archived, 0), COALESCE(b.archived_at, ''), COALESCE(b.password_hash, ''), b.created_at, b.updated_at,
		       (SELECT COUNT(*) FROM documents d WHERE d.book_id = b.id AND d.owner_id = b.owner_id) AS doc_count
		FROM books b
		WHERE b.owner_id = ? AND (b.id = ? OR b.slug = ? OR b.title = ?)
		LIMIT 1
	`, ownerID, idOrTitle, idOrTitle, idOrTitle).Scan(
		&b.ID, &b.Slug, &b.CollectionID, &b.Title, &b.Author, &b.Cover, &b.Description, &tagsRaw, &b.SortMode, &b.SourceShareID, &b.SourceShareUpdatedAt, &archInt, &b.ArchivedAt, &b.passwordHash, &b.CreatedAt, &b.UpdatedAt, &b.DocCount,
	)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("book not found")
	}
	if err != nil {
		return nil, err
	}
	b.Archived = archInt != 0
	if b.SortMode == "" {
		b.SortMode = "manual"
	}
	_ = json.Unmarshal([]byte(tagsRaw), &b.Tags)
	if b.Tags == nil {
		b.Tags = []string{}
	}
	m.populateBookLockState(&b, m.loadLockMetaCtxLocked(ownerID), m.lockMgr.ListUnlockCooldowns(ownerID))
	return &b, nil
}

func (m *Manager) CreateBook(title, author, cover, description string, tags []string) (*Book, error) {
	return m.CreateBookFor("", title, author, cover, description, tags)
}

func (m *Manager) CreateBookInCollectionFor(ownerID, collectionID, title, author, cover, description string, tags []string) (*Book, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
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
	b, err := m.createBookLocked(ownerID, cleanCol, title, author, cover, description, tags)
	if err != nil {
		return nil, err
	}
	ctx := m.loadLockMetaCtxLocked(ownerID)
	m.populateBookLockState(b, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
	return b, nil
}

func (m *Manager) CreateBookFor(ownerID, title, author, cover, description string, tags []string) (*Book, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.createBookLocked(ownerID, "", title, author, cover, description, tags)
}

func (m *Manager) createBookLocked(ownerID, collectionID, title, author, cover, description string, tags []string) (*Book, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return nil, fmt.Errorf("书名不能为空")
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
	if _, err := m.getBookLocked(ownerID, slug); err == nil {
		slug = slug + "_" + uuid.NewString()[:4]
	}

	now := time.Now().UTC().Format(time.RFC3339)
	b := &Book{
		ID:           uuid.NewString(),
		Slug:         slug,
		CollectionID: strings.TrimSpace(collectionID),
		Title:        title,
		Author:       strings.TrimSpace(author),
		Cover:        cover,
		Description:  strings.TrimSpace(description),
		Tags:         tags,
		SortMode:     "manual",
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	tagsBytes, _ := json.Marshal(b.Tags)
	_, err := m.store.DB.Exec(`
		INSERT INTO books (id, owner_id, slug, collection_id, title, author, cover, description, tags_json, sort_mode, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, b.ID, ownerID, b.Slug, b.CollectionID, b.Title, b.Author, b.Cover, b.Description, string(tagsBytes), b.SortMode, b.CreatedAt, b.UpdatedAt)
	if err != nil {
		return nil, err
	}
	m.writeBookMetaFile(ownerID, b)
	m.emit("kb_updated", map[string]any{"action": "book_create", "book": b, "owner_id": ownerID})
	return b, nil
}

func (m *Manager) UpdateBook(id, title, author, cover, description string, tags []string) (*Book, error) {
	return m.UpdateBookFor("", id, title, author, cover, description, tags)
}

func (m *Manager) UpdateBookFor(ownerID, id, title, author, cover, description string, tags []string) (*Book, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.updateBookLocked(ownerID, id, title, author, cover, description, tags)
}

func (m *Manager) updateBookLocked(ownerID, id, title, author, cover, description string, tags []string) (*Book, error) {
	old, err := m.getBookLocked(ownerID, id)
	if err != nil {
		return nil, err
	}
	if old.Archived {
		return nil, ErrArchived
	}
	if err := m.checkBookUnlockedLocked(ownerID, old); err != nil {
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
		UPDATE books SET title = ?, author = ?, cover = ?, description = ?, tags_json = ?, updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, old.Title, old.Author, old.Cover, old.Description, string(tagsBytes), old.UpdatedAt, old.ID, ownerID)
	if err != nil {
		return nil, err
	}
	m.writeBookMetaFile(ownerID, old)
	m.emit("kb_updated", map[string]any{"action": "book_update", "book": old, "owner_id": ownerID})
	return old, nil
}

func (m *Manager) SetBookShareSourceFor(ownerID, bookID, shareID, shareUpdatedAt string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, err := m.store.DB.Exec(`
		UPDATE books SET source_share_id = ?, source_share_updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, strings.TrimSpace(shareID), strings.TrimSpace(shareUpdatedAt), bookID, ownerID); err != nil {
		return err
	}
	if b, err := m.getBookLocked(ownerID, bookID); err == nil {
		m.writeBookMetaFile(ownerID, b)
	}
	return nil
}

func (m *Manager) SetDocShareSourceFor(ownerID, docID, shareID, shareUpdatedAt string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	_, err := m.store.DB.Exec(`
		UPDATE documents SET source_share_id = ?, source_share_updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, strings.TrimSpace(shareID), strings.TrimSpace(shareUpdatedAt), docID, ownerID)
	return err
}

func (m *Manager) DeleteBook(id string, deleteDocs bool) error {
	return m.DeleteBookFor("", id, deleteDocs)
}

func (m *Manager) DeleteBookFor(ownerID, id string, deleteDocs bool) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.deleteBookLocked(ownerID, id, deleteDocs)
}

func (m *Manager) deleteBookLocked(ownerID, id string, deleteDocs bool) error {
	b, err := m.getBookLocked(ownerID, id)
	if err != nil {
		return err
	}
	if err := m.checkBookUnlockedLocked(ownerID, b); err != nil {
		return err
	}
	if deleteDocs {
		rows, qErr := m.store.DB.Query(`SELECT id FROM documents WHERE book_id = ? AND owner_id = ?`, b.ID, ownerID)
		var docIDs []string
		if qErr == nil {
			for rows.Next() {
				var did string
				if rows.Scan(&did) == nil {
					docIDs = append(docIDs, did)
				}
			}
			rows.Close()
		}
		for _, did := range docIDs {
			d, dErr := m.getLocked(ownerID, did)
			if dErr != nil {
				continue
			}
			if lErr := m.checkDocUnlockedLocked(ownerID, d); lErr != nil {
				return lErr
			}
		}
		for _, did := range docIDs {
			_ = m.deleteLocked(ownerID, did)
		}
		_ = os.RemoveAll(filepath.Join(m.vaultFor(ownerID), b.Slug))
	} else {
		_, _ = m.store.DB.Exec(`UPDATE documents SET book_id = '', group_name = '', sort_order = 0 WHERE book_id = ? AND owner_id = ?`, b.ID, ownerID)
	}
	if _, err := m.store.DB.Exec(`DELETE FROM books WHERE id = ? AND owner_id = ?`, b.ID, ownerID); err != nil {
		return err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetBook, b.ID)
	m.emit("kb_updated", map[string]any{"action": "book_delete", "book_id": b.ID, "owner_id": ownerID})
	return nil
}

func (m *Manager) ReorderBookDocsFor(ownerID, bookID string, docIDs []string, sortMode string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if b, err := m.getBookLocked(ownerID, bookID); err != nil {
		return err
	} else if b.Archived {
		return ErrArchived
	} else if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
		return lErr
	}

	now := time.Now().UTC().Format(time.RFC3339)
	if sortMode == "manual" || sortMode == "name" || sortMode == "date" {
		_, _ = m.store.DB.Exec(`UPDATE books SET sort_mode = ?, updated_at = ? WHERE id = ? AND owner_id = ?`, sortMode, now, bookID, ownerID)
	}
	for i, id := range docIDs {
		_, _ = m.store.DB.Exec(`UPDATE documents SET sort_order = ? WHERE id = ? AND owner_id = ? AND book_id = ? AND COALESCE(archived, 0) = 0`, i+1, id, ownerID, bookID)
	}
	m.emit("kb_updated", map[string]any{"action": "reorder", "book_id": bookID, "owner_id": ownerID})
	return nil
}

func (m *Manager) RenameBookGroupFor(ownerID, bookID, oldGroup, newGroup string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if b, err := m.getBookLocked(ownerID, bookID); err != nil {
		return err
	} else if b.Archived {
		return ErrArchived
	} else if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
		return lErr
	}
	newGroup = strings.TrimSpace(newGroup)
	if _, err := m.store.DB.Exec(`UPDATE documents SET group_name = ? WHERE owner_id = ? AND book_id = ? AND group_name = ?`, newGroup, ownerID, bookID, oldGroup); err != nil {
		return err
	}
	m.emit("kb_updated", map[string]any{"action": "group_rename", "book_id": bookID, "owner_id": ownerID})
	return nil
}

func (m *Manager) isDocArchivedLocked(ownerID string, d *Document) bool {
	if d == nil {
		return false
	}
	if d.Archived {
		return true
	}
	if strings.TrimSpace(d.BookID) != "" {
		if b, err := m.getBookLocked(ownerID, d.BookID); err == nil && b != nil {
			if b.Archived || (b.CollectionID != "" && m.isCollectionArchivedLocked(ownerID, b.CollectionID)) {
				return true
			}
		}
	}
	if strings.TrimSpace(d.CollectionID) != "" && m.isCollectionArchivedLocked(ownerID, d.CollectionID) {
		return true
	}
	return false
}

func (m *Manager) GetActiveBookFor(ownerID, id string) (*Book, error) {
	return m.GetBookForWithPolicy(ownerID, id, false)
}

func (m *Manager) GetBookForWithPolicy(ownerID, id string, allowArchived bool) (*Book, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	b, err := m.getBookLocked(ownerID, id)
	if err != nil {
		return nil, err
	}
	if b.Archived && !allowArchived {
		return nil, ErrArchived
	}
	return b, nil
}

func (m *Manager) GetActiveFor(ownerID, idOrPath string) (*Document, error) {
	return m.GetDocForWithPolicy(ownerID, idOrPath, false)
}

func (m *Manager) GetDocForWithPolicy(ownerID, idOrPath string, allowArchived bool) (*Document, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	d, err := m.getLocked(ownerID, idOrPath)
	if err != nil {
		return nil, err
	}
	if !allowArchived && m.isDocArchivedLocked(ownerID, d) {
		return nil, ErrArchived
	}
	if err := m.checkDocUnlockedLocked(ownerID, d); err != nil {
		return nil, err
	}
	return d, nil
}

func (m *Manager) IsDocArchivedFor(ownerID, idOrPath string) (bool, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	d, err := m.getLocked(ownerID, idOrPath)
	if err != nil {
		return false, err
	}
	return m.isDocArchivedLocked(ownerID, d), nil
}

func (m *Manager) GetActiveBookDocsOrdered(ownerID, bookID string) (*Book, []Document, error) {
	return m.GetBookDocsOrderedWithPolicy(ownerID, bookID, false)
}

func (m *Manager) GetBookDocsOrderedWithPolicy(ownerID, bookID string, allowArchived bool) (*Book, []Document, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.getBookDocsOrderedLocked(ownerID, bookID, allowArchived)
}

func (m *Manager) ListBookDocsOrdered(ownerID, bookID string) (*Book, []Document, error) {
	return m.GetBookDocsOrderedWithPolicy(ownerID, bookID, true)
}

func (m *Manager) getBookDocsOrderedLocked(ownerID, bookID string, allowArchived bool) (*Book, []Document, error) {
	b, err := m.getBookLocked(ownerID, bookID)
	if err != nil {
		return nil, nil, err
	}
	if b.Archived && !allowArchived {
		return nil, nil, ErrArchived
	}
	if err := m.checkBookUnlockedLocked(ownerID, b); err != nil {
		return nil, nil, err
	}
	ctx := m.loadLockMetaCtxLocked(ownerID)
	cooldowns := m.lockMgr.ListUnlockCooldowns(ownerID)
	orderSQL := `COALESCE(sort_order, 0) ASC, created_at ASC`
	switch b.SortMode {
	case "name":
		orderSQL = `title COLLATE NOCASE ASC, created_at ASC`
	case "date":
		orderSQL = `updated_at DESC`
	}
	rows, err := m.store.DB.Query(`
		SELECT id, book_id, COALESCE(collection_id, ''), COALESCE(group_name, ''), COALESCE(sort_order, 0), path, title, content, tags_json, word_count, updated_by,
		       COALESCE(source_share_id, ''), COALESCE(source_share_updated_at, ''), COALESCE(archived, 0), COALESCE(archived_at, ''), COALESCE(password_hash, ''), created_at, updated_at
		FROM documents
		WHERE owner_id = ? AND book_id = ?
		ORDER BY `+orderSQL, ownerID, b.ID)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()

	var docs []Document
	for rows.Next() {
		var d Document
		var tagsRaw string
		var archInt int
		if err := rows.Scan(&d.ID, &d.BookID, &d.CollectionID, &d.GroupName, &d.SortOrder, &d.Path, &d.Title, &d.Content, &tagsRaw, &d.WordCount, &d.UpdatedBy, &d.SourceShareID, &d.SourceShareUpdatedAt, &archInt, &d.ArchivedAt, &d.passwordHash, &d.CreatedAt, &d.UpdatedAt); err != nil {
			return nil, nil, err
		}
		d.Archived = archInt != 0
		if !allowArchived && d.Archived {
			continue
		}
		_ = json.Unmarshal([]byte(tagsRaw), &d.Tags)
		if d.Tags == nil {
			d.Tags = []string{}
		}
		m.populateDocLockState(&d, ctx, cooldowns)
		docs = append(docs, d)
	}
	_ = rows.Close()
	for i := range docs {
		if err := m.checkDocUnlockedLocked(ownerID, &docs[i]); err != nil {
			return nil, nil, err
		}
	}
	return b, docs, nil
}

// --- Documents CRUD ---

func (m *Manager) writeVaultFile(ownerID, relPath, content string) error {
	full := filepath.Join(m.vaultFor(ownerID), filepath.FromSlash(relPath))
	if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
		return err
	}
	return os.WriteFile(full, []byte(content), 0o644)
}

func (m *Manager) removeVaultFile(ownerID, relPath string) {
	full := filepath.Join(m.vaultFor(ownerID), filepath.FromSlash(relPath))
	_ = os.Remove(full)
}

func (m *Manager) List() ([]DocSummary, error) {
	return m.ListFor("")
}

func (m *Manager) ListFor(ownerID string) ([]DocSummary, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	ctx := m.loadLockMetaCtxLocked(ownerID)
	cooldowns := m.lockMgr.ListUnlockCooldowns(ownerID)

	rows, err := m.store.DB.Query(`
		SELECT id, book_id, COALESCE(collection_id, ''), COALESCE(group_name, ''), COALESCE(sort_order, 0), path, title, tags_json, word_count, updated_by,
		       COALESCE(source_share_id, ''), COALESCE(source_share_updated_at, ''), COALESCE(archived, 0), COALESCE(archived_at, ''), COALESCE(password_hash, ''), updated_at
		FROM documents
		WHERE owner_id = ?
		ORDER BY COALESCE(archived, 0) ASC, COALESCE(sort_order, 0) ASC, updated_at DESC
	`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []DocSummary
	for rows.Next() {
		var d DocSummary
		var tagsRaw, pwHash string
		var archInt int
		if err := rows.Scan(&d.ID, &d.BookID, &d.CollectionID, &d.GroupName, &d.SortOrder, &d.Path, &d.Title, &tagsRaw, &d.WordCount, &d.UpdatedBy, &d.SourceShareID, &d.SourceShareUpdatedAt, &archInt, &d.ArchivedAt, &pwHash, &d.UpdatedAt); err != nil {
			return nil, err
		}
		d.Archived = archInt != 0
		_ = json.Unmarshal([]byte(tagsRaw), &d.Tags)
		if d.Tags == nil {
			d.Tags = []string{}
		}
		m.populateSummaryLockState(&d, strings.TrimSpace(pwHash) != "", ctx, cooldowns)
		list = append(list, d)
	}
	if list == nil {
		list = []DocSummary{}
	}
	return list, nil
}

func (m *Manager) Search(query string, limit int) ([]DocSummary, error) {
	return m.SearchFor("", query, limit)
}

func (m *Manager) SearchFor(ownerID, query string, limit int) ([]DocSummary, error) {
	return m.SearchForFiltered(ownerID, query, limit, true)
}

func (m *Manager) SearchForFiltered(ownerID, query string, limit int, includeArchived bool) ([]DocSummary, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	q := strings.TrimSpace(query)
	if q == "" {
		all, err := m.ListFor(ownerID)
		if err != nil || includeArchived {
			return all, err
		}
		archivedColIDs := map[string]bool{}
		if cols, cErr := m.ListCollectionsFor(ownerID); cErr == nil {
			for _, c := range cols {
				if c.Archived {
					archivedColIDs[c.ID] = true
				}
			}
		}
		archivedBookIDs := map[string]bool{}
		if books, bErr := m.ListBooksFor(ownerID); bErr == nil {
			for _, b := range books {
				if b.Archived || (b.CollectionID != "" && archivedColIDs[b.CollectionID]) {
					archivedBookIDs[b.ID] = true
				}
			}
		}
		filtered := make([]DocSummary, 0, len(all))
		for _, d := range all {
			if d.Archived || (d.BookID != "" && archivedBookIDs[d.BookID]) || (d.CollectionID != "" && archivedColIDs[d.CollectionID]) {
				continue
			}
			filtered = append(filtered, d)
		}
		return filtered, nil
	}
	if limit <= 0 {
		limit = 20
	}

	ctx := m.loadLockMetaCtxLocked(ownerID)
	cooldowns := m.lockMgr.ListUnlockCooldowns(ownerID)

	seen := map[string]bool{}
	var results []DocSummary
	archiveFilter := ""
	if !includeArchived {
		archiveFilter = ` AND COALESCE(d.archived, 0) = 0 AND (d.book_id = '' OR NOT EXISTS (SELECT 1 FROM books b WHERE b.id = d.book_id AND b.owner_id = d.owner_id AND (COALESCE(b.archived, 0) = 1 OR (b.collection_id <> '' AND EXISTS (SELECT 1 FROM collections c WHERE c.id = b.collection_id AND c.owner_id = b.owner_id AND COALESCE(c.archived, 0) = 1))))) AND (d.collection_id = '' OR NOT EXISTS (SELECT 1 FROM collections c WHERE c.id = d.collection_id AND c.owner_id = d.owner_id AND COALESCE(c.archived, 0) = 1))`
	}

	ftsQuery := buildFTSQuery(q)
	if ftsQuery != "" {
		rows, err := m.store.DB.Query(`
			SELECT d.id, d.book_id, COALESCE(d.collection_id, ''), COALESCE(d.group_name, ''), COALESCE(d.sort_order, 0), d.path, d.title, d.tags_json, d.word_count,
			       snippet(docs_fts, 3, '【', '】', '…', 24) as snip,
			       d.updated_by, COALESCE(d.source_share_id, ''), COALESCE(d.source_share_updated_at, ''), COALESCE(d.archived, 0), COALESCE(d.archived_at, ''), COALESCE(d.password_hash, ''), d.updated_at
			FROM docs_fts
			JOIN documents d ON d.id = docs_fts.id
			WHERE d.owner_id = ? AND docs_fts MATCH ?`+archiveFilter+`
			ORDER BY bm25(docs_fts)
			LIMIT ?
		`, ownerID, ftsQuery, limit)
		if err == nil {
			for rows.Next() {
				var d DocSummary
				var tagsRaw, pwHash string
				var archInt int
				if sErr := rows.Scan(&d.ID, &d.BookID, &d.CollectionID, &d.GroupName, &d.SortOrder, &d.Path, &d.Title, &tagsRaw, &d.WordCount, &d.Snippet, &d.UpdatedBy, &d.SourceShareID, &d.SourceShareUpdatedAt, &archInt, &d.ArchivedAt, &pwHash, &d.UpdatedAt); sErr == nil {
					d.Archived = archInt != 0
					_ = json.Unmarshal([]byte(tagsRaw), &d.Tags)
					m.populateSummaryLockState(&d, strings.TrimSpace(pwHash) != "", ctx, cooldowns)
					if d.Locked {
						d.Snippet = ""
						if !lockedDocMatchesMetadataQuery(d.Title, d.Path, q) {
							continue
						}
					}
					seen[d.ID] = true
					results = append(results, d)
				}
			}
			rows.Close()
		}
	}

	if len(results) < limit {
		like := "%" + q + "%"
		rows, err := m.store.DB.Query(`
			SELECT d.id, d.book_id, COALESCE(d.collection_id, ''), COALESCE(d.group_name, ''), COALESCE(d.sort_order, 0), d.path, d.title, d.tags_json, d.word_count, d.content, d.updated_by,
			       COALESCE(d.source_share_id, ''), COALESCE(d.source_share_updated_at, ''), COALESCE(d.archived, 0), COALESCE(d.archived_at, ''), COALESCE(d.password_hash, ''), d.updated_at
			FROM documents d
			WHERE d.owner_id = ? AND (d.title LIKE ? OR d.path LIKE ? OR d.content LIKE ?)`+archiveFilter+`
			ORDER BY d.updated_at DESC
			LIMIT ?
		`, ownerID, like, like, like, limit)
		if err == nil {
			for rows.Next() {
				var d DocSummary
				var tagsRaw, content, pwHash string
				var archInt int
				if sErr := rows.Scan(&d.ID, &d.BookID, &d.CollectionID, &d.GroupName, &d.SortOrder, &d.Path, &d.Title, &tagsRaw, &d.WordCount, &content, &d.UpdatedBy, &d.SourceShareID, &d.SourceShareUpdatedAt, &archInt, &d.ArchivedAt, &pwHash, &d.UpdatedAt); sErr == nil {
					if seen[d.ID] {
						continue
					}
					d.Archived = archInt != 0
					_ = json.Unmarshal([]byte(tagsRaw), &d.Tags)
					m.populateSummaryLockState(&d, strings.TrimSpace(pwHash) != "", ctx, cooldowns)
					if d.Locked {
						d.Snippet = ""
						if !lockedDocMatchesMetadataQuery(d.Title, d.Path, q) {
							continue
						}
					} else {
						d.Snippet = extractSnippet(content, q)
					}
					seen[d.ID] = true
					results = append(results, d)
				}
			}
			rows.Close()
		}
	}

	if results == nil {
		results = []DocSummary{}
	}
	return results, nil
}

func buildFTSQuery(q string) string {
	fields := strings.Fields(q)
	var terms []string
	for _, f := range fields {
		clean := regexp.MustCompile(`[^\p{L}\p{N}_]`).ReplaceAllString(f, "")
		if clean != "" {
			terms = append(terms, `"`+clean+`"*`)
		}
	}
	return strings.Join(terms, " OR ")
}

func extractSnippet(content, q string) string {
	lowerC := strings.ToLower(content)
	lowerQ := strings.ToLower(q)
	idx := strings.Index(lowerC, lowerQ)
	if idx < 0 {
		runes := []rune(content)
		if len(runes) > 120 {
			return string(runes[:120]) + "…"
		}
		return content
	}
	start := idx - 60
	if start < 0 {
		start = 0
	}
	end := idx + len(q) + 80
	if end > len(content) {
		end = len(content)
	}
	for start > 0 && !utf8.RuneStart(content[start]) {
		start--
	}
	for end < len(content) && !utf8.RuneStart(content[end]) {
		end++
	}
	return strings.TrimSpace(content[start:end])
}

func (m *Manager) Get(idOrPath string) (*Document, error) {
	return m.GetFor("", idOrPath)
}

func (m *Manager) GetFor(ownerID, idOrPath string) (*Document, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	d, err := m.getLocked(ownerID, idOrPath)
	if err != nil {
		return nil, err
	}
	if err := m.checkDocUnlockedLocked(ownerID, d); err != nil {
		return nil, err
	}
	return d, nil
}

func (m *Manager) getLocked(ownerID, idOrPath string) (*Document, error) {
	var d Document
	var tagsRaw string
	var archInt int
	err := m.store.DB.QueryRow(`
		SELECT id, book_id, COALESCE(collection_id, ''), COALESCE(group_name, ''), COALESCE(sort_order, 0), path, title, content, tags_json, word_count, updated_by,
		       COALESCE(source_share_id, ''), COALESCE(source_share_updated_at, ''), COALESCE(archived, 0), COALESCE(archived_at, ''), COALESCE(password_hash, ''), created_at, updated_at
		FROM documents
		WHERE owner_id = ? AND (id = ? OR path = ?)
		LIMIT 1
	`, ownerID, idOrPath, strings.TrimLeft(strings.ReplaceAll(idOrPath, "\\", "/"), "/")).Scan(
		&d.ID, &d.BookID, &d.CollectionID, &d.GroupName, &d.SortOrder, &d.Path, &d.Title, &d.Content, &tagsRaw, &d.WordCount, &d.UpdatedBy, &d.SourceShareID, &d.SourceShareUpdatedAt, &archInt, &d.ArchivedAt, &d.passwordHash, &d.CreatedAt, &d.UpdatedAt,
	)
	if err == sql.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	d.Archived = archInt != 0
	_ = json.Unmarshal([]byte(tagsRaw), &d.Tags)
	if d.Tags == nil {
		d.Tags = []string{}
	}
	ctx := m.loadLockMetaCtxLocked(ownerID)
	cooldowns := m.lockMgr.ListUnlockCooldowns(ownerID)
	m.populateDocLockState(&d, ctx, cooldowns)
	return &d, nil
}

func (m *Manager) Create(bookID, path, title, content string, tags []string, author string) (*Document, error) {
	return m.CreateFor("", bookID, path, title, content, tags, author)
}

func (m *Manager) CreateFor(ownerID, bookID, path, title, content string, tags []string, author string) (*Document, error) {
	return m.CreateDocFor(ownerID, bookID, "", path, title, content, tags, author)
}

func (m *Manager) CreateDocInCollectionFor(ownerID, collectionID, bookID, groupName, path, title, content string, tags []string, author string) (*Document, error) {
	m.mu.Lock()
	doc, err := m.createLockedWithCollection(ownerID, collectionID, bookID, groupName, path, title, content, tags, author, false)
	m.mu.Unlock()
	if err == nil && doc != nil {
		m.notifyEditTracked(ownerID, "", doc.Content)
	}
	return doc, err
}

func (m *Manager) CreateDocFor(ownerID, bookID, groupName, path, title, content string, tags []string, author string) (*Document, error) {
	m.mu.Lock()
	doc, err := m.createLocked(ownerID, bookID, groupName, path, title, content, tags, author)
	m.mu.Unlock()
	if err == nil && doc != nil {
		m.notifyEditTracked(ownerID, "", doc.Content)
	}
	return doc, err
}

func (m *Manager) CreateDocWithPolicyFor(ownerID, bookID, groupName, path, title, content string, tags []string, author string, allowArchived bool) (*Document, error) {
	m.mu.Lock()
	doc, err := m.createLockedWithPolicy(ownerID, bookID, groupName, path, title, content, tags, author, allowArchived)
	m.mu.Unlock()
	if err == nil && doc != nil {
		m.notifyEditTracked(ownerID, "", doc.Content)
	}
	return doc, err
}

func (m *Manager) createLocked(ownerID, bookID, groupName, path, title, content string, tags []string, author string) (*Document, error) {
	return m.createLockedWithPolicy(ownerID, bookID, groupName, path, title, content, tags, author, false)
}

func (m *Manager) createLockedWithPolicy(ownerID, bookID, groupName, path, title, content string, tags []string, author string, allowArchived bool) (*Document, error) {
	return m.createLockedWithCollection(ownerID, "", bookID, groupName, path, title, content, tags, author, allowArchived)
}

func (m *Manager) createLockedWithCollection(ownerID, collectionID, bookID, groupName, path, title, content string, tags []string, author string, allowArchived bool) (*Document, error) {
	groupName = strings.TrimSpace(groupName)
	cleanCol := strings.TrimSpace(collectionID)
	var parentBook *Book
	if bookID != "" {
		if b, err := m.getBookLocked(ownerID, bookID); err == nil {
			if b.Archived && !allowArchived {
				return nil, ErrArchived
			}
			if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
				return nil, lErr
			}
			parentBook = b
			bookID = b.ID
			cleanCol = strings.TrimSpace(b.CollectionID)
			if !strings.Contains(path, "/") && !strings.HasPrefix(path, b.Slug+"/") {
				path = b.Slug + "/" + path
			}
		} else {
			bookID = ""
			groupName = ""
		}
	} else {
		groupName = ""
		if cleanCol != "" {
			c, cErr := m.getCollectionLocked(ownerID, cleanCol)
			if cErr != nil {
				return nil, fmt.Errorf("目标合集不存在: %s", cleanCol)
			}
			if c.Archived && !allowArchived {
				return nil, ErrArchived
			}
			if lErr := m.checkCollectionUnlockedLocked(ownerID, c); lErr != nil {
				return nil, lErr
			}
			cleanCol = c.ID
		}
	}

	cleanPath := m.sanitizePath(path)
	if existing, err := m.getLocked(ownerID, cleanPath); err == nil && existing != nil {
		stem, ext := tools.SplitDerivedDocExt(cleanPath)
		cleanPath = fmt.Sprintf("%s-%s%s", stem, uuid.NewString()[:4], ext)
	}

	if rErr := tools.ValidateResumeKBDocumentForPath(cleanPath, content); rErr != nil {
		return nil, fmt.Errorf("%w: %s", ErrInvalidResumeDoc, rErr.Error())
	}
	if strings.TrimSpace(title) == "" {
		title = inferTitle(cleanPath, content)
	}
	// Check 64MB cloud quota for non-empty owner
	if err := m.checkQuota(ownerID, int64(len(content)+len(title)+len(cleanPath)+len(content))); err != nil {
		return nil, err
	}

	if len(tags) == 0 {
		tags = extractTags(content)
	}
	if tags == nil {
		tags = []string{}
	}
	tagsBytes, _ := json.Marshal(tags)
	wc := utf8.RuneCountInString(content)
	now := time.Now().UTC().Format(time.RFC3339)
	id := uuid.NewString()

	var maxOrder int
	_ = m.store.DB.QueryRow(`SELECT COALESCE(MAX(sort_order), 0) FROM documents WHERE owner_id = ? AND book_id = ?`, ownerID, bookID).Scan(&maxOrder)
	sortOrder := maxOrder + 1

	tx, err := m.store.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.Exec(`
		INSERT INTO documents (id, owner_id, book_id, collection_id, group_name, sort_order, path, title, content, tags_json, word_count, updated_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, ownerID, bookID, cleanCol, groupName, sortOrder, cleanPath, title, content, string(tagsBytes), wc, author, now, now); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(`INSERT INTO docs_fts (id, path, title, content) VALUES (?, ?, ?, ?)`, id, cleanPath, title, content); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(`
		INSERT INTO document_versions (id, doc_id, content, author, summary, created_at)
		VALUES (?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), id, content, author, "创建文档", now); err != nil {
		return nil, err
	}

	if err := m.writeVaultFile(ownerID, cleanPath, content); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}

	doc := &Document{
		ID:           id,
		BookID:       bookID,
		CollectionID: cleanCol,
		GroupName:    groupName,
		SortOrder:    sortOrder,
		Path:         cleanPath,
		Title:        title,
		Content:      content,
		Tags:         tags,
		WordCount:    wc,
		UpdatedBy:    author,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	ctx := m.loadLockMetaCtxLocked(ownerID)
	m.populateDocLockState(doc, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
	_ = parentBook
	m.emit("kb_updated", map[string]any{"action": "create", "doc": doc, "owner_id": ownerID})
	return doc, nil
}

func (m *Manager) Update(idOrPath, bookID, newPath, title, content string, tags []string, author, summary string) (*Document, error) {
	return m.UpdateFor("", idOrPath, bookID, newPath, title, content, tags, author, summary)
}

func (m *Manager) UpdateFor(ownerID, idOrPath, bookID, newPath, title, content string, tags []string, author, summary string) (*Document, error) {
	return m.UpdateDocFor(ownerID, idOrPath, bookID, "__KEEP__", newPath, title, content, tags, author, summary)
}

func (m *Manager) UpdateDocFor(ownerID, idOrPath, bookID, groupName, newPath, title, content string, tags []string, author, summary string) (*Document, error) {
	return m.UpdateDocWithPolicyFor(ownerID, idOrPath, bookID, groupName, newPath, title, content, tags, author, summary, false)
}

func (m *Manager) UpdateDocWithPolicyFor(ownerID, idOrPath, bookID, groupName, newPath, title, content string, tags []string, author, summary string, allowArchived bool) (*Document, error) {
	m.mu.Lock()
	doc, oldContent, err := m.updateLockedWithPrev(ownerID, idOrPath, bookID, groupName, newPath, title, content, tags, author, summary, allowArchived)
	m.mu.Unlock()
	if err == nil && doc != nil {
		m.notifyEditTracked(ownerID, oldContent, doc.Content)
	}
	return doc, err
}

func (m *Manager) updateLocked(ownerID, idOrPath, bookID, groupName, newPath, title, content string, tags []string, author, summary string) (*Document, error) {
	return m.updateLockedWithPolicy(ownerID, idOrPath, bookID, groupName, newPath, title, content, tags, author, summary, false)
}

func (m *Manager) updateLockedWithPolicy(ownerID, idOrPath, bookID, groupName, newPath, title, content string, tags []string, author, summary string, allowArchived bool) (*Document, error) {
	doc, _, err := m.updateLockedWithPrev(ownerID, idOrPath, bookID, groupName, newPath, title, content, tags, author, summary, allowArchived)
	return doc, err
}

func (m *Manager) updateLockedWithPrev(ownerID, idOrPath, bookID, groupName, newPath, title, content string, tags []string, author, summary string, allowArchived bool) (*Document, string, error) {
	oldDoc, err := m.getLocked(ownerID, idOrPath)
	if err != nil {
		return nil, "", err
	}
	if !allowArchived && m.isDocArchivedLocked(ownerID, oldDoc) {
		return nil, "", ErrArchived
	}
	if err := m.checkDocUnlockedLocked(ownerID, oldDoc); err != nil {
		return nil, "", err
	}

	targetBookID := oldDoc.BookID
	targetColID := oldDoc.CollectionID
	bookChanged := false
	var targetBookSlug string
	if bookID != "__KEEP__" {
		trimmedBook := strings.TrimSpace(bookID)
		if trimmedBook == "" {
			if oldDoc.BookID != "" {
				bookChanged = true
			}
			targetBookID = ""
			targetColID = ""
		} else if b, bErr := m.getBookLocked(ownerID, trimmedBook); bErr == nil && b != nil {
			if b.Archived && !allowArchived {
				return nil, "", ErrArchived
			}
			if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
				return nil, "", lErr
			}
			if b.ID != oldDoc.BookID {
				bookChanged = true
			}
			targetBookID = b.ID
			targetColID = b.CollectionID
			targetBookSlug = b.Slug
		} else {
			return nil, "", fmt.Errorf("目标书籍不存在: %s", trimmedBook)
		}
	} else if targetBookID != "" {
		if b, bErr := m.getBookLocked(ownerID, targetBookID); bErr == nil && b != nil {
			targetBookSlug = b.Slug
			targetColID = b.CollectionID
		}
	}
	targetGroup := oldDoc.GroupName
	if groupName != "__KEEP__" {
		targetGroup = strings.TrimSpace(groupName)
	}
	if targetBookID == "" {
		targetGroup = ""
	}

	targetPath := oldDoc.Path
	if strings.TrimSpace(newPath) != "" {
		cleaned := m.sanitizePath(newPath)
		if bookChanged && targetBookID != "" && targetBookSlug != "" && !strings.Contains(cleaned, "/") {
			cleaned = targetBookSlug + "/" + cleaned
		} else if bookChanged && targetBookID == "" {
			cleaned = m.sanitizePath(filepath.Base(cleaned))
		}
		targetPath = cleaned
	} else if bookChanged {
		baseName := m.sanitizePath(filepath.Base(oldDoc.Path))
		if targetBookID != "" && targetBookSlug != "" {
			targetPath = m.sanitizePath(targetBookSlug + "/" + baseName)
		} else {
			targetPath = baseName
		}
	}
	if targetPath != oldDoc.Path {
		if existing, gErr := m.getLocked(ownerID, targetPath); gErr == nil && existing != nil && existing.ID != oldDoc.ID {
			stem, ext := tools.SplitDerivedDocExt(targetPath)
			targetPath = fmt.Sprintf("%s-%s%s", stem, oldDoc.ID[:min(4, len(oldDoc.ID))], ext)
		}
	}
	if content != "__KEEP__" {
		if rErr := tools.ValidateResumeKBDocumentForPath(targetPath, content); rErr != nil {
			return nil, "", fmt.Errorf("%w: %s", ErrInvalidResumeDoc, rErr.Error())
		}
		if tools.HasResumeSuffix(oldDoc.Path) {
			if _, isStillResume, _ := tools.ExtractResumeBlock(content); !isStillResume {
				return nil, "", fmt.Errorf("%w: 简历专用文档（.resume.md）内容必须保留有效简历指令", ErrInvalidResumeDoc)
			}
		}
	}
	if strings.TrimSpace(title) == "" {
		title = inferTitle(targetPath, content)
	}

	// Count new version + content delta against cloud user's 64MB quota
	delta := int64(len(content)) + int64(len(content)-len(oldDoc.Content))
	if delta > 0 {
		if err := m.checkQuota(ownerID, delta); err != nil {
			return nil, "", err
		}
	}

	if tags == nil {
		tags = extractTags(content)
		if len(tags) == 0 {
			tags = oldDoc.Tags
		}
	}
	if tags == nil {
		tags = []string{}
	}
	tagsBytes, _ := json.Marshal(tags)
	wc := utf8.RuneCountInString(content)
	now := time.Now().UTC().Format(time.RFC3339)
	if summary == "" {
		summary = "更新文档"
	}

	tx, err := m.store.DB.Begin()
	if err != nil {
		return nil, "", err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.Exec(`
		UPDATE documents SET book_id = ?, collection_id = ?, group_name = ?, path = ?, title = ?, content = ?, tags_json = ?, word_count = ?, updated_by = ?, updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, targetBookID, targetColID, targetGroup, targetPath, title, content, string(tagsBytes), wc, author, now, oldDoc.ID, ownerID); err != nil {
		return nil, "", err
	}
	if _, err := tx.Exec(`DELETE FROM docs_fts WHERE id = ?`, oldDoc.ID); err != nil {
		return nil, "", err
	}
	if _, err := tx.Exec(`INSERT INTO docs_fts (id, path, title, content) VALUES (?, ?, ?, ?)`, oldDoc.ID, targetPath, title, content); err != nil {
		return nil, "", err
	}
	if _, err := tx.Exec(`
		INSERT INTO document_versions (id, doc_id, content, author, summary, created_at)
		VALUES (?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), oldDoc.ID, content, author, summary, now); err != nil {
		return nil, "", err
	}

	if targetPath != oldDoc.Path {
		m.removeVaultFile(ownerID, oldDoc.Path)
	}
	if err := m.writeVaultFile(ownerID, targetPath, content); err != nil {
		return nil, "", err
	}
	if err := tx.Commit(); err != nil {
		return nil, "", err
	}

	doc := &Document{
		ID:                   oldDoc.ID,
		BookID:               targetBookID,
		CollectionID:         targetColID,
		GroupName:            targetGroup,
		SortOrder:            oldDoc.SortOrder,
		Path:                 targetPath,
		Title:                title,
		Content:              content,
		Tags:                 tags,
		WordCount:            wc,
		UpdatedBy:            author,
		SourceShareID:        oldDoc.SourceShareID,
		SourceShareUpdatedAt: oldDoc.SourceShareUpdatedAt,
		Archived:             oldDoc.Archived,
		ArchivedAt:           oldDoc.ArchivedAt,
		passwordHash:         oldDoc.passwordHash,
		CreatedAt:            oldDoc.CreatedAt,
		UpdatedAt:            now,
	}
	ctx := m.loadLockMetaCtxLocked(ownerID)
	m.populateDocLockState(doc, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "update", "doc": doc, "owner_id": ownerID})
	return doc, oldDoc.Content, nil
}

func replacePrimaryH1(content, newTitle string) string {
	newTitle = strings.TrimSpace(newTitle)
	if newTitle == "" {
		return content
	}
	lines := strings.Split(strings.ReplaceAll(content, "\r\n", "\n"), "\n")
	inFence := false
	fenceChar := byte(0)
	for i, raw := range lines {
		trimmed := strings.TrimSpace(raw)
		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			ch := trimmed[0]
			if !inFence {
				inFence = true
				fenceChar = ch
			} else if ch == fenceChar {
				inFence = false
				fenceChar = 0
			}
			continue
		}
		if !inFence && strings.HasPrefix(trimmed, "# ") {
			lines[i] = "# " + newTitle
			return strings.Join(lines, "\n")
		}
	}
	return content
}

func sanitizeDocFilenameStem(title string) string {
	cleaned := regexp.MustCompile(`[<>:"/\\|?*]+`).ReplaceAllString(strings.TrimSpace(title), "_")
	cleaned = strings.TrimSpace(regexp.MustCompile(`\s+`).ReplaceAllString(cleaned, " "))
	if cleaned == "" {
		return "未命名笔记"
	}
	return cleaned
}

type BatchRenameItem struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

func (m *Manager) BatchMoveDocsFor(ownerID string, docIDs []string, bookID, groupName string) ([]*Document, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if len(docIDs) == 0 {
		return []*Document{}, nil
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
		doc, err := m.updateLocked(ownerID, oldDoc.ID, bookID, groupName, "", oldDoc.Title, oldDoc.Content, oldDoc.Tags, "user", "批量移动文档")
		if err != nil {
			return nil, err
		}
		moved = append(moved, doc)
	}
	return moved, nil
}

func (m *Manager) BatchRenameDocsFor(ownerID string, items []BatchRenameItem) ([]*Document, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if len(items) == 0 {
		return []*Document{}, nil
	}
	var updated []*Document
	for _, it := range items {
		newTitle := strings.TrimSpace(it.Title)
		if strings.TrimSpace(it.ID) == "" || newTitle == "" {
			continue
		}
		oldDoc, err := m.getLocked(ownerID, it.ID)
		if err != nil {
			return nil, err
		}
		_, oldExt := tools.SplitDerivedDocExt(oldDoc.Path)
		if oldExt == "" {
			oldExt = ".md"
		}
		newContent := oldDoc.Content
		if oldExt == ".md" || oldExt == ".plan.md" || oldExt == ".quotes.md" || oldExt == ".sheet.md" {
			newContent = replacePrimaryH1(oldDoc.Content, newTitle)
		}
		newPath := sanitizeDocFilenameStem(newTitle) + oldExt
		if oldDoc.BookID != "" {
			if bk, bErr := m.getBookLocked(ownerID, oldDoc.BookID); bErr == nil && bk != nil {
				newPath = bk.Slug + "/" + newPath
			}
		}
		doc, err := m.updateLocked(ownerID, oldDoc.ID, "__KEEP__", "__KEEP__", newPath, newTitle, newContent, oldDoc.Tags, "user", "批量重命名文档")
		if err != nil {
			return nil, err
		}
		updated = append(updated, doc)
	}
	return updated, nil
}

func (m *Manager) BatchDeleteDocsFor(ownerID string, docIDs []string) (int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	count := 0
	seen := map[string]bool{}
	for _, id := range docIDs {
		id = strings.TrimSpace(id)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		if err := m.deleteLocked(ownerID, id); err != nil {
			return count, err
		}
		count++
	}
	return count, nil
}

func (m *Manager) BatchRenameBooksFor(ownerID string, items []BatchRenameItem) ([]*Book, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var updated []*Book
	for _, it := range items {
		newTitle := strings.TrimSpace(it.Title)
		if strings.TrimSpace(it.ID) == "" || newTitle == "" {
			continue
		}
		oldBook, err := m.getBookLocked(ownerID, it.ID)
		if err != nil {
			return nil, err
		}
		b, err := m.updateBookLocked(ownerID, oldBook.ID, newTitle, oldBook.Author, oldBook.Cover, oldBook.Description, oldBook.Tags)
		if err != nil {
			return nil, err
		}
		updated = append(updated, b)
	}
	return updated, nil
}

func (m *Manager) BatchDeleteBooksFor(ownerID string, bookIDs []string, deleteDocs bool) (int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	count := 0
	seen := map[string]bool{}
	for _, id := range bookIDs {
		id = strings.TrimSpace(id)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		if err := m.deleteBookLocked(ownerID, id, deleteDocs); err != nil {
			return count, err
		}
		count++
	}
	return count, nil
}

type ArchiveProposalPayload struct {
	TargetType string `json:"target_type"` // doc | book
	TargetID   string `json:"target_id"`
	Archived   bool   `json:"archived"`
}

func (m *Manager) setBookArchivedLocked(ownerID, bookID string, archived bool) (*Book, error) {
	b, err := m.getBookLocked(ownerID, bookID)
	if err != nil {
		return nil, err
	}
	if err := m.checkBookUnlockedLocked(ownerID, b); err != nil {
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
		UPDATE books SET archived = ?, archived_at = ?, updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, archInt, archAt, now, b.ID, ownerID); err != nil {
		return nil, err
	}
	b.Archived = archived
	b.ArchivedAt = archAt
	b.UpdatedAt = now
	m.writeBookMetaFile(ownerID, b)
	m.emit("kb_updated", map[string]any{"action": "book_archive", "book": b, "owner_id": ownerID})
	return b, nil
}

func (m *Manager) SetBookArchivedFor(ownerID, bookID string, archived bool) (*Book, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.setBookArchivedLocked(ownerID, bookID, archived)
}

func (m *Manager) BatchSetBooksArchivedFor(ownerID string, bookIDs []string, archived bool) ([]*Book, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var updated []*Book
	seen := map[string]bool{}
	for _, id := range bookIDs {
		id = strings.TrimSpace(id)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		b, err := m.setBookArchivedLocked(ownerID, id, archived)
		if err != nil {
			return nil, err
		}
		updated = append(updated, b)
	}
	if updated == nil {
		updated = []*Book{}
	}
	return updated, nil
}

func (m *Manager) setDocArchivedLocked(ownerID, docID string, archived bool) (*Document, error) {
	doc, err := m.getLocked(ownerID, docID)
	if err != nil {
		return nil, err
	}
	if err := m.checkDocUnlockedLocked(ownerID, doc); err != nil {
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
		UPDATE documents SET archived = ?, archived_at = ?, updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, archInt, archAt, now, doc.ID, ownerID); err != nil {
		return nil, err
	}
	doc.Archived = archived
	doc.ArchivedAt = archAt
	doc.UpdatedAt = now
	m.emit("kb_updated", map[string]any{"action": "doc_archive", "doc_id": doc.ID, "archived": archived, "owner_id": ownerID})
	return doc, nil
}

func (m *Manager) SetDocArchivedFor(ownerID, docID string, archived bool) (*Document, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.setDocArchivedLocked(ownerID, docID, archived)
}

func (m *Manager) BatchSetDocsArchivedFor(ownerID string, docIDs []string, archived bool) ([]*Document, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var updated []*Document
	seen := map[string]bool{}
	for _, id := range docIDs {
		id = strings.TrimSpace(id)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		d, err := m.setDocArchivedLocked(ownerID, id, archived)
		if err != nil {
			return nil, err
		}
		updated = append(updated, d)
	}
	if updated == nil {
		updated = []*Document{}
	}
	return updated, nil
}

func (m *Manager) Delete(idOrPath string) error {
	return m.DeleteFor("", idOrPath)
}

func (m *Manager) DeleteFor(ownerID, idOrPath string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.deleteLocked(ownerID, idOrPath)
}

func (m *Manager) deleteLocked(ownerID, idOrPath string) error {
	doc, err := m.getLocked(ownerID, idOrPath)
	if err != nil {
		return err
	}
	if err := m.checkDocUnlockedLocked(ownerID, doc); err != nil {
		return err
	}

	tx, err := m.store.DB.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.Exec(`DELETE FROM docs_fts WHERE id = ?`, doc.ID); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM documents WHERE id = ? AND owner_id = ?`, doc.ID, ownerID); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetDoc, doc.ID)
	m.removeVaultFile(ownerID, doc.Path)
	m.emit("kb_updated", map[string]any{"action": "delete", "doc_id": doc.ID, "path": doc.Path, "owner_id": ownerID})
	return nil
}

func (m *Manager) ListVersions(docID string) ([]DocVersion, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	var ownerID, bookID, colID, title, pwHash string
	if err := m.store.DB.QueryRow(`SELECT owner_id, book_id, COALESCE(collection_id, ''), title, COALESCE(password_hash, '') FROM documents WHERE id = ? LIMIT 1`, docID).
		Scan(&ownerID, &bookID, &colID, &title, &pwHash); err == nil {
		if docObj, dErr := m.getLocked(ownerID, docID); dErr == nil && docObj != nil {
			if lErr := m.checkDocUnlockedLocked(ownerID, docObj); lErr != nil {
				return nil, lErr
			}
		} else if lErr := m.lockMgr.CheckDocUnlocked(ownerID, docID, title, pwHash, bookID, "", ""); lErr != nil {
			return nil, lErr
		}
		_ = colID
	}

	rows, err := m.store.DB.Query(`
		SELECT id, doc_id, content, author, summary, created_at
		FROM document_versions
		WHERE doc_id = ?
		ORDER BY created_at DESC
		LIMIT 30
	`, docID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []DocVersion
	for rows.Next() {
		var v DocVersion
		if err := rows.Scan(&v.ID, &v.DocID, &v.Content, &v.Author, &v.Summary, &v.CreatedAt); err != nil {
			return nil, err
		}
		list = append(list, v)
	}
	if list == nil {
		list = []DocVersion{}
	}
	return list, nil
}

// CreateProposal queues an AI-initiated Knowledge Base or Book mutation for explicit user approval.
func (m *Manager) CreateProposal(sessionID, messageID, action, idOrPath, title, reason, newContent string) (*Proposal, error) {
	return m.CreateProposalFor("", sessionID, messageID, action, idOrPath, title, reason, newContent)
}

func (m *Manager) CreateProposalFor(ownerID, sessionID, messageID, action, idOrPath, title, reason, newContent string) (*Proposal, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	var docID, oldContent, resolvedPath, resolvedGroup, resolvedTitle string
	switch action {
	case "create":
		// idOrPath may carry JSON {"book_id":"...","group_name":"...","path":"..."} or plain path
		if strings.HasPrefix(strings.TrimSpace(idOrPath), "{") {
			var meta struct {
				BookID    string `json:"book_id"`
				GroupName string `json:"group_name"`
				Path      string `json:"path"`
			}
			if json.Unmarshal([]byte(idOrPath), &meta) == nil {
				docID = meta.BookID
				resolvedGroup = strings.TrimSpace(meta.GroupName)
				resolvedPath = m.sanitizePath(meta.Path)
			}
		}
		if docID != "" {
			if b, bErr := m.getBookLocked(ownerID, docID); bErr == nil && b != nil {
				if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
					return nil, lErr
				}
			}
		}
		if resolvedPath == "" {
			resolvedPath = m.sanitizePath(idOrPath)
		}
		resolvedTitle = strings.TrimSpace(title)
		if resolvedTitle == "" {
			resolvedTitle = inferTitle(resolvedPath, newContent)
		}
	case "update", "delete":
		doc, err := m.getLocked(ownerID, idOrPath)
		if err != nil {
			return nil, err
		}
		if lErr := m.checkDocUnlockedLocked(ownerID, doc); lErr != nil {
			return nil, lErr
		}
		docID = doc.ID
		resolvedPath = doc.Path
		resolvedTitle = doc.Title
		if strings.TrimSpace(title) != "" {
			resolvedTitle = title
		}
		oldContent = doc.Content
		if action == "delete" {
			newContent = ""
		}
	case "move", "batch_move":
		var mp MoveProposalPayload
		if err := json.Unmarshal([]byte(newContent), &mp); err != nil || len(mp.Items) == 0 {
			var single MoveDocProposalItem
			if sErr := json.Unmarshal([]byte(newContent), &single); sErr != nil {
				return nil, fmt.Errorf("invalid move proposal payload")
			}
			if strings.TrimSpace(single.DocID) == "" {
				single.DocID = idOrPath
			}
			mp.Items = []MoveDocProposalItem{single}
		}
		oldItems := make([]MoveDocProposalItem, 0, len(mp.Items))
		var firstDoc *Document
		for idx := range mp.Items {
			it := &mp.Items[idx]
			lookup := strings.TrimSpace(it.DocID)
			if lookup == "" && len(mp.Items) == 1 {
				lookup = idOrPath
			}
			d, dErr := m.getLocked(ownerID, lookup)
			if dErr != nil {
				return nil, dErr
			}
			if lErr := m.checkDocUnlockedLocked(ownerID, d); lErr != nil {
				return nil, lErr
			}
			if firstDoc == nil {
				firstDoc = d
			}
			it.DocID = d.ID
			it.OldPath = d.Path
			it.OldBookID = d.BookID
			it.OldGroup = d.GroupName
			it.OldTitle = d.Title
			if it.BookID == "" {
				// Empty explicitly means move out to standalone docs
			} else if it.BookID != "__KEEP__" {
				if bk, bErr := m.getBookLocked(ownerID, it.BookID); bErr == nil && bk != nil {
					if lErr := m.checkBookUnlockedLocked(ownerID, bk); lErr != nil {
						return nil, lErr
					}
					it.BookID = bk.ID
				} else {
					return nil, fmt.Errorf("目标书籍不存在: %s", it.BookID)
				}
			}
			oldItems = append(oldItems, MoveDocProposalItem{
				DocID:     d.ID,
				BookID:    d.BookID,
				GroupName: d.GroupName,
				NewPath:   d.Path,
				Title:     d.Title,
			})
		}
		if firstDoc != nil {
			docID = firstDoc.ID
			resolvedPath = firstDoc.Path
			resolvedTitle = firstDoc.Title
			if len(mp.Items) > 1 {
				resolvedTitle = fmt.Sprintf("批量移动/重命名 %d 篇文档", len(mp.Items))
				resolvedPath = fmt.Sprintf("批量操作 (%d 篇文档)", len(mp.Items))
			} else {
				if strings.TrimSpace(mp.Items[0].NewPath) != "" {
					resolvedPath = m.sanitizePath(mp.Items[0].NewPath)
				}
				if strings.TrimSpace(mp.Items[0].Title) != "" {
					resolvedTitle = strings.TrimSpace(mp.Items[0].Title)
				}
			}
		}
		oldBytes, _ := json.MarshalIndent(MoveProposalPayload{Items: oldItems}, "", "  ")
		newBytes, _ := json.MarshalIndent(mp, "", "  ")
		oldContent = string(oldBytes)
		newContent = string(newBytes)
	case "book_create":
		var bp BookProposalPayload
		if err := json.Unmarshal([]byte(newContent), &bp); err != nil {
			return nil, err
		}
		resolvedTitle = bp.Title
		resolvedPath = "书籍/" + m.sanitizeSlug(bp.Title)
		pretty, _ := json.MarshalIndent(bp, "", "  ")
		newContent = string(pretty)
	case "book_update", "book_delete":
		b, err := m.getBookLocked(ownerID, idOrPath)
		if err != nil {
			return nil, err
		}
		if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
			return nil, lErr
		}
		docID = b.ID
		resolvedPath = "书籍/" + b.Slug
		resolvedTitle = b.Title
		oldBytes, _ := json.MarshalIndent(b, "", "  ")
		oldContent = string(oldBytes)
		if action == "book_delete" {
			newContent = ""
		} else {
			var bp BookProposalPayload
			if err := json.Unmarshal([]byte(newContent), &bp); err == nil {
				if bp.Title != "" {
					resolvedTitle = bp.Title
				}
				pretty, _ := json.MarshalIndent(bp, "", "  ")
				newContent = string(pretty)
			}
		}
	case "archive":
		d, err := m.getLocked(ownerID, idOrPath)
		if err != nil {
			return nil, err
		}
		if lErr := m.checkDocUnlockedLocked(ownerID, d); lErr != nil {
			return nil, lErr
		}
		var ap ArchiveProposalPayload
		_ = json.Unmarshal([]byte(newContent), &ap)
		ap.TargetType = "doc"
		ap.TargetID = d.ID
		docID = d.ID
		resolvedPath = d.Path
		actWord := "归档文档"
		if !ap.Archived {
			actWord = "取消归档文档"
		}
		resolvedTitle = actWord + "《" + d.Title + "》"
		oldBytes, _ := json.MarshalIndent(ArchiveProposalPayload{TargetType: "doc", TargetID: d.ID, Archived: d.Archived}, "", "  ")
		newBytes, _ := json.MarshalIndent(ap, "", "  ")
		oldContent = string(oldBytes)
		newContent = string(newBytes)
	case "book_archive":
		b, err := m.getBookLocked(ownerID, idOrPath)
		if err != nil {
			return nil, err
		}
		if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
			return nil, lErr
		}
		var ap ArchiveProposalPayload
		_ = json.Unmarshal([]byte(newContent), &ap)
		ap.TargetType = "book"
		ap.TargetID = b.ID
		docID = b.ID
		resolvedPath = "书籍/" + b.Slug
		actWord := "归档书籍"
		if !ap.Archived {
			actWord = "取消归档书籍"
		}
		resolvedTitle = actWord + "《" + b.Title + "》"
		oldBytes, _ := json.MarshalIndent(ArchiveProposalPayload{TargetType: "book", TargetID: b.ID, Archived: b.Archived}, "", "  ")
		newBytes, _ := json.MarshalIndent(ap, "", "  ")
		oldContent = string(oldBytes)
		newContent = string(newBytes)
	default:
		return nil, fmt.Errorf("invalid proposal action: %s", action)
	}

	now := time.Now().UTC().Format(time.RFC3339)
	p := &Proposal{
		ID:          uuid.NewString(),
		SessionID:   sessionID,
		MessageID:   messageID,
		Action:      action,
		DocID:       docID,
		Path:        resolvedPath,
		GroupName:   resolvedGroup,
		Title:       resolvedTitle,
		Reason:      reason,
		OldContent:  oldContent,
		NewContent:  newContent,
		DiffPreview: buildLineDiff(oldContent, newContent),
		Status:      "pending",
		CreatedAt:   now,
	}

	_, err := m.store.DB.Exec(`
		INSERT INTO kb_proposals (id, owner_id, session_id, message_id, action, doc_id, path, group_name, title, reason, old_content, new_content, status, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, p.ID, ownerID, p.SessionID, p.MessageID, p.Action, p.DocID, p.Path, p.GroupName, p.Title, p.Reason, p.OldContent, p.NewContent, p.Status, p.CreatedAt)
	if err != nil {
		return nil, err
	}

	m.emit("proposal_created", p)
	return p, nil
}

func (m *Manager) ListProposals(status string) ([]Proposal, error) {
	return m.ListProposalsFor("", status)
}

func (m *Manager) ListProposalsFor(ownerID, status string) ([]Proposal, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	var rows *sql.Rows
	var err error
	if status != "" && status != "all" {
		rows, err = m.store.DB.Query(`
			SELECT id, session_id, message_id, action, doc_id, path, COALESCE(group_name, ''), title, reason, old_content, new_content, status, reviewer_note, created_at, COALESCE(resolved_at, '')
			FROM kb_proposals
			WHERE owner_id = ? AND status = ?
			ORDER BY created_at DESC
			LIMIT 100
		`, ownerID, status)
	} else {
		rows, err = m.store.DB.Query(`
			SELECT id, session_id, message_id, action, doc_id, path, COALESCE(group_name, ''), title, reason, old_content, new_content, status, reviewer_note, created_at, COALESCE(resolved_at, '')
			FROM kb_proposals
			WHERE owner_id = ?
			ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END, created_at DESC
			LIMIT 100
		`, ownerID)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []Proposal
	for rows.Next() {
		var p Proposal
		if err := rows.Scan(&p.ID, &p.SessionID, &p.MessageID, &p.Action, &p.DocID, &p.Path, &p.GroupName, &p.Title, &p.Reason, &p.OldContent, &p.NewContent, &p.Status, &p.ReviewerNote, &p.CreatedAt, &p.ResolvedAt); err != nil {
			return nil, err
		}
		p.DiffPreview = buildLineDiff(p.OldContent, p.NewContent)
		out = append(out, p)
	}
	if out == nil {
		out = []Proposal{}
	}
	return out, nil
}

func (m *Manager) ApproveProposal(id string, editedContent *string, note string) (*Proposal, *Document, error) {
	return m.ApproveProposalFor("", id, editedContent, note)
}

func (m *Manager) ApproveProposalFor(ownerID, id string, editedContent *string, note string) (*Proposal, *Document, error) {
	return m.ApproveProposalWithPolicyFor(ownerID, id, editedContent, note, false)
}

func (m *Manager) ApproveProposalWithPolicyFor(ownerID, id string, editedContent *string, note string, allowArchived bool) (*Proposal, *Document, error) {
	m.mu.Lock()
	locked := true
	unlockOnce := func() {
		if locked {
			locked = false
			m.mu.Unlock()
		}
	}
	defer unlockOnce()

	p, err := m.getProposalLocked(ownerID, id)
	if err != nil {
		return nil, nil, err
	}
	if p.Status != "pending" {
		return p, nil, fmt.Errorf("proposal already %s", p.Status)
	}

	finalContent := p.NewContent
	if editedContent != nil {
		finalContent = *editedContent
		p.NewContent = finalContent
	}

	var doc *Document
	switch p.Action {
	case "create":
		doc, err = m.createLockedWithPolicy(ownerID, p.DocID, p.GroupName, p.Path, p.Title, finalContent, nil, "assistant(approved)", allowArchived)
	case "update":
		target := p.DocID
		if target == "" {
			target = p.Path
		}
		doc, err = m.updateLockedWithPolicy(ownerID, target, "__KEEP__", "__KEEP__", p.Path, p.Title, finalContent, nil, "assistant(approved)", "AI 提案获批: "+p.Reason, allowArchived)
	case "delete":
		target := p.DocID
		if target == "" {
			target = p.Path
		}
		err = m.deleteLocked(ownerID, target)
	case "move", "batch_move":
		var mp MoveProposalPayload
		if jErr := json.Unmarshal([]byte(finalContent), &mp); jErr != nil || len(mp.Items) == 0 {
			err = fmt.Errorf("invalid move proposal payload")
		} else {
			for _, it := range mp.Items {
				oldDoc, gErr := m.getLocked(ownerID, it.DocID)
				if gErr != nil {
					err = gErr
					break
				}
				nextTitle := strings.TrimSpace(it.Title)
				nextContent := oldDoc.Content
				if nextTitle != "" && nextTitle != oldDoc.Title {
					nextContent = replacePrimaryH1(oldDoc.Content, nextTitle)
				} else if nextTitle == "" {
					nextTitle = oldDoc.Title
				}
				nextPath := strings.TrimSpace(it.NewPath)
				if nextPath == "" && nextTitle != oldDoc.Title {
					nextPath = sanitizeDocFilenameStem(nextTitle) + ".md"
				}
				moved, uErr := m.updateLockedWithPolicy(ownerID, oldDoc.ID, it.BookID, it.GroupName, nextPath, nextTitle, nextContent, oldDoc.Tags, "assistant(approved)", "AI 移动/重命名提案获批: "+p.Reason, allowArchived)
				if uErr != nil {
					err = uErr
					break
				}
				if doc == nil {
					doc = moved
				}
			}
		}
	case "book_create":
		var bp BookProposalPayload
		if jErr := json.Unmarshal([]byte(finalContent), &bp); jErr != nil {
			err = jErr
		} else {
			var b *Book
			b, err = m.createBookLocked(ownerID, "", bp.Title, bp.Author, bp.Cover, bp.Description, bp.Tags)
			if b != nil {
				p.DocID = b.ID
			}
		}
	case "book_update":
		var bp BookProposalPayload
		if jErr := json.Unmarshal([]byte(finalContent), &bp); jErr != nil {
			err = jErr
		} else {
			_, err = m.updateBookLocked(ownerID, p.DocID, bp.Title, bp.Author, bp.Cover, bp.Description, bp.Tags)
		}
	case "book_delete":
		err = m.deleteBookLocked(ownerID, p.DocID, false)
	case "archive":
		var ap ArchiveProposalPayload
		if jErr := json.Unmarshal([]byte(finalContent), &ap); jErr != nil {
			err = jErr
		} else {
			doc, err = m.setDocArchivedLocked(ownerID, p.DocID, ap.Archived)
		}
	case "book_archive":
		var ap ArchiveProposalPayload
		if jErr := json.Unmarshal([]byte(finalContent), &ap); jErr != nil {
			err = jErr
		} else {
			_, err = m.setBookArchivedLocked(ownerID, p.DocID, ap.Archived)
		}
	}
	if err != nil {
		return nil, nil, err
	}

	now := time.Now().UTC().Format(time.RFC3339)
	p.Status = "approved"
	p.ReviewerNote = note
	p.ResolvedAt = now
	if doc != nil {
		p.DocID = doc.ID
	}

	_, err = m.store.DB.Exec(`
		UPDATE kb_proposals SET status = 'approved', new_content = ?, doc_id = ?, reviewer_note = ?, resolved_at = ?
		WHERE id = ? AND owner_id = ?
	`, p.NewContent, p.DocID, p.ReviewerNote, now, p.ID, ownerID)
	if err != nil {
		return nil, doc, err
	}
	p.DiffPreview = buildLineDiff(p.OldContent, p.NewContent)
	m.emit("proposal_resolved", p)
	unlockOnce()
	if doc != nil && (p.Action == "create" || p.Action == "update") {
		prev := p.OldContent
		if p.Action == "create" {
			prev = ""
		}
		m.notifyEditTracked(ownerID, prev, doc.Content)
	}
	return p, doc, nil
}

func (m *Manager) RejectProposal(id, note string) (*Proposal, error) {
	return m.RejectProposalFor("", id, note)
}

func (m *Manager) RejectProposalFor(ownerID, id, note string) (*Proposal, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	p, err := m.getProposalLocked(ownerID, id)
	if err != nil {
		return nil, err
	}
	if p.Status != "pending" {
		return p, fmt.Errorf("proposal already %s", p.Status)
	}

	now := time.Now().UTC().Format(time.RFC3339)
	p.Status = "rejected"
	p.ReviewerNote = note
	p.ResolvedAt = now

	_, err = m.store.DB.Exec(`
		UPDATE kb_proposals SET status = 'rejected', reviewer_note = ?, resolved_at = ?
		WHERE id = ? AND owner_id = ?
	`, note, now, id, ownerID)
	if err != nil {
		return nil, err
	}
	m.emit("proposal_resolved", p)
	return p, nil
}

func (m *Manager) getProposalLocked(ownerID, id string) (*Proposal, error) {
	var p Proposal
	err := m.store.DB.QueryRow(`
		SELECT id, session_id, message_id, action, doc_id, path, COALESCE(group_name, ''), title, reason, old_content, new_content, status, reviewer_note, created_at, COALESCE(resolved_at, '')
		FROM kb_proposals WHERE id = ? AND owner_id = ?
	`, id, ownerID).Scan(&p.ID, &p.SessionID, &p.MessageID, &p.Action, &p.DocID, &p.Path, &p.GroupName, &p.Title, &p.Reason, &p.OldContent, &p.NewContent, &p.Status, &p.ReviewerNote, &p.CreatedAt, &p.ResolvedAt)
	if err == sql.ErrNoRows {
		return nil, errors.New("proposal not found")
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// RestoreDocSnapshotFor reverts a mutated or deleted document to a captured pre-turn snapshot (#10 abort rollback).
func (m *Manager) RestoreDocSnapshotFor(ownerID string, snap Document) (*Document, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	_, err := m.getLocked(ownerID, snap.ID)
	if err == ErrNotFound {
		// Document was deleted during the interrupted turn -> recreate with original ID and metadata
		tagsBytes, _ := json.Marshal(snap.Tags)
		wc := utf8.RuneCountInString(snap.Content)
		tx, tErr := m.store.DB.Begin()
		if tErr != nil {
			return nil, tErr
		}
		defer func() { _ = tx.Rollback() }()
		if _, err := tx.Exec(`
			INSERT INTO documents (id, owner_id, book_id, group_name, sort_order, path, title, content, tags_json, word_count, updated_by, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, snap.ID, ownerID, snap.BookID, snap.GroupName, snap.SortOrder, snap.Path, snap.Title, snap.Content, string(tagsBytes), wc, "rollback", snap.CreatedAt, snap.UpdatedAt); err != nil {
			return nil, err
		}
		_, _ = tx.Exec(`INSERT INTO docs_fts (id, path, title, content) VALUES (?, ?, ?, ?)`, snap.ID, snap.Path, snap.Title, snap.Content)
		if err := m.writeVaultFile(ownerID, snap.Path, snap.Content); err != nil {
			return nil, err
		}
		if err := tx.Commit(); err != nil {
			return nil, err
		}
		restored := snap
		m.emit("kb_updated", map[string]any{"action": "rollback", "doc": &restored, "owner_id": ownerID})
		return &restored, nil
	}

	doc, err := m.updateLocked(ownerID, snap.ID, snap.BookID, snap.GroupName, snap.Path, snap.Title, snap.Content, snap.Tags, "rollback", "对话中断自动回退至编辑前状态")
	if err != nil {
		return nil, err
	}
	_, _ = m.store.DB.Exec(`UPDATE documents SET sort_order = ? WHERE id = ? AND owner_id = ?`, snap.SortOrder, snap.ID, ownerID)
	m.emit("kb_updated", map[string]any{"action": "rollback", "doc": doc, "owner_id": ownerID})
	return doc, nil
}

func (m *Manager) CancelProposalFor(ownerID, id, note string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	now := time.Now().UTC().Format(time.RFC3339)
	_, _ = m.store.DB.Exec(`
		UPDATE kb_proposals SET status = 'rejected', reviewer_note = ?, resolved_at = ?
		WHERE id = ? AND owner_id = ? AND status = 'pending'
	`, note, now, id, ownerID)
	if p, err := m.getProposalLocked(ownerID, id); err == nil {
		m.emit("proposal_resolved", p)
	}
}

func (m *Manager) emit(evt string, payload any) {
	if m.onEvt != nil {
		m.onEvt(evt, payload)
	}
}

func buildLineDiff(oldText, newText string) string {
	oldLines := strings.Split(strings.ReplaceAll(oldText, "\r\n", "\n"), "\n")
	newLines := strings.Split(strings.ReplaceAll(newText, "\r\n", "\n"), "\n")
	if oldText == "" {
		var b strings.Builder
		for _, l := range newLines {
			b.WriteString("+ ")
			b.WriteString(l)
			b.WriteByte('\n')
		}
		return strings.TrimRight(b.String(), "\n")
	}
	if newText == "" {
		var b strings.Builder
		for _, l := range oldLines {
			b.WriteString("- ")
			b.WriteString(l)
			b.WriteByte('\n')
		}
		return strings.TrimRight(b.String(), "\n")
	}

	n, m := len(oldLines), len(newLines)
	if n*m > 250000 {
		return fmt.Sprintf("--- old (%d lines)\n+++ new (%d lines)", n, m)
	}
	dp := make([][]int, n+1)
	for i := range dp {
		dp[i] = make([]int, m+1)
	}
	for i := n - 1; i >= 0; i-- {
		for j := m - 1; j >= 0; j-- {
			if oldLines[i] == newLines[j] {
				dp[i][j] = dp[i+1][j+1] + 1
			} else if dp[i+1][j] >= dp[i][j+1] {
				dp[i][j] = dp[i+1][j]
			} else {
				dp[i][j] = dp[i][j+1]
			}
		}
	}

	var b strings.Builder
	i, j := 0, 0
	for i < n && j < m {
		if oldLines[i] == newLines[j] {
			b.WriteString("  ")
			b.WriteString(oldLines[i])
			b.WriteByte('\n')
			i++
			j++
		} else if dp[i+1][j] >= dp[i][j+1] {
			b.WriteString("- ")
			b.WriteString(oldLines[i])
			b.WriteByte('\n')
			i++
		} else {
			b.WriteString("+ ")
			b.WriteString(newLines[j])
			b.WriteByte('\n')
			j++
		}
	}
	for ; i < n; i++ {
		b.WriteString("- ")
		b.WriteString(oldLines[i])
		b.WriteByte('\n')
	}
	for ; j < m; j++ {
		b.WriteString("+ ")
		b.WriteString(newLines[j])
		b.WriteByte('\n')
	}
	return strings.TrimRight(b.String(), "\n")
}

// --- Password Locking & 1h Unlock Cooldown ---

func (m *Manager) SetBookPasswordFor(ownerID, bookID, newPassword, currentPassword string) (*Book, error) {
	if strings.TrimSpace(newPassword) == "" {
		return nil, locks.ErrEmptyPassword
	}
	m.mu.Lock()
	defer m.mu.Unlock()

	b, err := m.getBookLocked(ownerID, bookID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(b.passwordHash) != "" {
		if !locks.VerifyPassword(currentPassword, b.passwordHash) {
			return nil, locks.ErrInvalidPassword
		}
	}
	hashed, err := locks.HashPassword(newPassword)
	if err != nil {
		return nil, err
	}
	if _, err := m.store.DB.Exec(`UPDATE books SET password_hash = ? WHERE id = ? AND owner_id = ?`, hashed, b.ID, ownerID); err != nil {
		return nil, err
	}
	// Locking immediately invalidates any prior unlock cooldown so protection activates right away.
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetBook, b.ID)
	b.passwordHash = hashed
	m.populateBookLockState(b, m.loadLockMetaCtxLocked(ownerID), m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "book_lock", "book_id": b.ID, "has_password": true, "owner_id": ownerID})
	return b, nil
}

func (m *Manager) RemoveBookPasswordFor(ownerID, bookID, currentPassword string) (*Book, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	b, err := m.getBookLocked(ownerID, bookID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(b.passwordHash) == "" {
		return b, nil
	}
	if !locks.VerifyPassword(currentPassword, b.passwordHash) {
		return nil, locks.ErrInvalidPassword
	}
	if _, err := m.store.DB.Exec(`UPDATE books SET password_hash = '' WHERE id = ? AND owner_id = ?`, b.ID, ownerID); err != nil {
		return nil, err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetBook, b.ID)
	b.passwordHash = ""
	m.populateBookLockState(b, m.loadLockMetaCtxLocked(ownerID), m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "book_lock", "book_id": b.ID, "has_password": false, "owner_id": ownerID})
	return b, nil
}

func (m *Manager) UnlockBookFor(ownerID, bookID, password string) (*Book, int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	b, err := m.getBookLocked(ownerID, bookID)
	if err != nil {
		return nil, 0, err
	}
	ctx := m.loadLockMetaCtxLocked(ownerID)
	if strings.TrimSpace(b.passwordHash) == "" {
		if b.CollectionID != "" && strings.TrimSpace(ctx.colHashes[b.CollectionID]) != "" {
			if c, cErr := m.getCollectionLocked(ownerID, b.CollectionID); cErr == nil && c != nil {
				if !locks.VerifyPassword(password, c.passwordHash) {
					return nil, 0, locks.ErrInvalidPassword
				}
				until := m.lockMgr.GrantUnlock(ownerID, locks.TargetCollection, c.ID)
				m.populateBookLockState(b, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
				m.emit("kb_updated", map[string]any{"action": "collection_unlock", "collection_id": c.ID, "unlocked_until": until, "owner_id": ownerID})
				return b, until, nil
			}
		}
		return b, 0, nil
	}
	if !locks.VerifyPassword(password, b.passwordHash) {
		return nil, 0, locks.ErrInvalidPassword
	}
	until := m.lockMgr.GrantUnlock(ownerID, locks.TargetBook, b.ID)
	m.populateBookLockState(b, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "book_unlock", "book_id": b.ID, "unlocked_until": until, "owner_id": ownerID})
	return b, until, nil
}

func (m *Manager) RelockBookFor(ownerID, bookID string) (*Book, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	b, err := m.getBookLocked(ownerID, bookID)
	if err != nil {
		return nil, err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetBook, b.ID)
	m.populateBookLockState(b, m.loadLockMetaCtxLocked(ownerID), m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "book_relock", "book_id": b.ID, "owner_id": ownerID})
	return b, nil
}

func (m *Manager) SetDocPasswordFor(ownerID, docID, newPassword, currentPassword string) (*Document, error) {
	if strings.TrimSpace(newPassword) == "" {
		return nil, locks.ErrEmptyPassword
	}
	m.mu.Lock()
	defer m.mu.Unlock()

	d, err := m.getLocked(ownerID, docID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(d.BookID) != "" {
		if b, bErr := m.getBookLocked(ownerID, d.BookID); bErr == nil && b != nil {
			if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
				return nil, lErr
			}
		}
	}
	if strings.TrimSpace(d.passwordHash) != "" {
		if !locks.VerifyPassword(currentPassword, d.passwordHash) {
			return nil, locks.ErrInvalidPassword
		}
	}
	hashed, err := locks.HashPassword(newPassword)
	if err != nil {
		return nil, err
	}
	if _, err := m.store.DB.Exec(`UPDATE documents SET password_hash = ? WHERE id = ? AND owner_id = ?`, hashed, d.ID, ownerID); err != nil {
		return nil, err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetDoc, d.ID)
	d.passwordHash = hashed
	d.Content = ""
	ctx := m.loadLockMetaCtxLocked(ownerID)
	m.populateDocLockState(d, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "doc_lock", "doc_id": d.ID, "has_password": true, "owner_id": ownerID})
	return d, nil
}

func (m *Manager) RemoveDocPasswordFor(ownerID, docID, currentPassword string) (*Document, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	d, err := m.getLocked(ownerID, docID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(d.BookID) != "" {
		if b, bErr := m.getBookLocked(ownerID, d.BookID); bErr == nil && b != nil {
			if lErr := m.checkBookUnlockedLocked(ownerID, b); lErr != nil {
				return nil, lErr
			}
		}
	}
	if strings.TrimSpace(d.passwordHash) == "" {
		if d.BookHasPassword {
			return nil, fmt.Errorf("该文档本身未单独设置密码（受所属书籍密码保护，请在书籍上移除密码）")
		}
		return d, nil
	}
	if !locks.VerifyPassword(currentPassword, d.passwordHash) {
		return nil, locks.ErrInvalidPassword
	}
	if _, err := m.store.DB.Exec(`UPDATE documents SET password_hash = '' WHERE id = ? AND owner_id = ?`, d.ID, ownerID); err != nil {
		return nil, err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetDoc, d.ID)
	d.passwordHash = ""
	ctx := m.loadLockMetaCtxLocked(ownerID)
	m.populateDocLockState(d, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
	if d.Locked {
		d.Content = ""
	}
	m.emit("kb_updated", map[string]any{"action": "doc_lock", "doc_id": d.ID, "has_password": false, "owner_id": ownerID})
	return d, nil
}

func (m *Manager) UnlockDocFor(ownerID, docID, password string) (*Document, int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	d, err := m.getLocked(ownerID, docID)
	if err != nil {
		return nil, 0, err
	}
	if strings.TrimSpace(d.passwordHash) == "" {
		if strings.TrimSpace(d.BookID) != "" {
			if b, bErr := m.getBookLocked(ownerID, d.BookID); bErr == nil && b != nil && strings.TrimSpace(b.passwordHash) != "" {
				if !locks.VerifyPassword(password, b.passwordHash) {
					return nil, 0, locks.ErrInvalidPassword
				}
				until := m.lockMgr.GrantUnlock(ownerID, locks.TargetBook, b.ID)
				ctx := m.loadLockMetaCtxLocked(ownerID)
				m.populateDocLockState(d, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
				m.emit("kb_updated", map[string]any{"action": "book_unlock", "book_id": b.ID, "unlocked_until": until, "owner_id": ownerID})
				return d, until, nil
			}
		}
		effColID := strings.TrimSpace(d.CollectionID)
		if effColID == "" && strings.TrimSpace(d.BookID) != "" {
			if b, bErr := m.getBookLocked(ownerID, d.BookID); bErr == nil && b != nil {
				effColID = strings.TrimSpace(b.CollectionID)
			}
		}
		if effColID != "" {
			if c, cErr := m.getCollectionLocked(ownerID, effColID); cErr == nil && c != nil && strings.TrimSpace(c.passwordHash) != "" {
				if !locks.VerifyPassword(password, c.passwordHash) {
					return nil, 0, locks.ErrInvalidPassword
				}
				until := m.lockMgr.GrantUnlock(ownerID, locks.TargetCollection, c.ID)
				ctx := m.loadLockMetaCtxLocked(ownerID)
				m.populateDocLockState(d, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
				m.emit("kb_updated", map[string]any{"action": "collection_unlock", "collection_id": c.ID, "unlocked_until": until, "owner_id": ownerID})
				return d, until, nil
			}
		}
		return d, 0, nil
	}
	if !locks.VerifyPassword(password, d.passwordHash) {
		return nil, 0, locks.ErrInvalidPassword
	}
	until := m.lockMgr.GrantUnlock(ownerID, locks.TargetDoc, d.ID)
	ctx := m.loadLockMetaCtxLocked(ownerID)
	m.populateDocLockState(d, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
	if d.Locked {
		d.Content = ""
	}
	m.emit("kb_updated", map[string]any{"action": "doc_unlock", "doc_id": d.ID, "unlocked_until": until, "owner_id": ownerID})
	return d, until, nil
}

func (m *Manager) RelockDocFor(ownerID, docID string) (*Document, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	d, err := m.getLocked(ownerID, docID)
	if err != nil {
		return nil, err
	}
	m.lockMgr.RevokeUnlock(ownerID, locks.TargetDoc, d.ID)
	d.Content = ""
	ctx := m.loadLockMetaCtxLocked(ownerID)
	m.populateDocLockState(d, ctx, m.lockMgr.ListUnlockCooldowns(ownerID))
	m.emit("kb_updated", map[string]any{"action": "doc_relock", "doc_id": d.ID, "owner_id": ownerID})
	return d, nil
}

// IsDocShareProtected reports whether the document, its parent book, or its ancestor collection has password protection (cannot be shared).
func (m *Manager) IsDocShareProtected(ownerID, idOrPath string) (bool, string) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	d, err := m.getLocked(ownerID, idOrPath)
	if err != nil {
		return false, ""
	}
	if strings.TrimSpace(d.passwordHash) != "" {
		return true, fmt.Sprintf("文档《%s》已设置密码，不能共享", d.Title)
	}
	colID := strings.TrimSpace(d.CollectionID)
	if strings.TrimSpace(d.BookID) != "" {
		if b, bErr := m.getBookLocked(ownerID, d.BookID); bErr == nil && b != nil {
			if strings.TrimSpace(b.passwordHash) != "" {
				return true, fmt.Sprintf("所属书籍《%s》已设置密码，文档不能共享", b.Title)
			}
			if colID == "" {
				colID = strings.TrimSpace(b.CollectionID)
			}
		}
	}
	if colID != "" {
		if c, cErr := m.getCollectionLocked(ownerID, colID); cErr == nil && c != nil && strings.TrimSpace(c.passwordHash) != "" {
			return true, fmt.Sprintf("所属合集《%s》已设置密码，文档不能共享", c.Title)
		}
	}
	return false, ""
}

// IsBookShareProtected reports whether the book, its parent collection, or any chapter within it has password protection (cannot be shared).
func (m *Manager) IsBookShareProtected(ownerID, bookID string) (bool, string) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	b, err := m.getBookLocked(ownerID, bookID)
	if err != nil {
		return false, ""
	}
	if strings.TrimSpace(b.passwordHash) != "" {
		return true, fmt.Sprintf("书籍《%s》已设置密码，不能共享", b.Title)
	}
	if strings.TrimSpace(b.CollectionID) != "" {
		if c, cErr := m.getCollectionLocked(ownerID, b.CollectionID); cErr == nil && c != nil && strings.TrimSpace(c.passwordHash) != "" {
			return true, fmt.Sprintf("所属合集《%s》已设置密码，书籍不能共享", c.Title)
		}
	}
	var lockedChapters int
	_ = m.store.DB.QueryRow(`SELECT COUNT(*) FROM documents WHERE owner_id = ? AND book_id = ? AND COALESCE(password_hash, '') != ''`, ownerID, b.ID).Scan(&lockedChapters)
	if lockedChapters > 0 {
		return true, fmt.Sprintf("书籍《%s》内含 %d 篇已加密章节，不能共享", b.Title, lockedChapters)
	}
	return false, ""
}

// LookupLockTargetFor resolves a doc/book/collection metadata target (ID, path, slug, or title) even while locked, without returning content.
func (m *Manager) LookupLockTargetFor(ownerID, targetType, idOrPathOrTitle string) (targetID string, title string, hasPassword bool, bookID string, err error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	q := strings.TrimSpace(idOrPathOrTitle)
	if q == "" {
		return "", "", false, "", fmt.Errorf("未指定目标对象")
	}
	switch strings.ToLower(strings.TrimSpace(targetType)) {
	case locks.TargetCollection:
		c, cErr := m.getCollectionLocked(ownerID, q)
		if cErr != nil {
			return "", "", false, "", cErr
		}
		return c.ID, c.Title, c.HasPassword, "", nil
	case locks.TargetBook:
		b, bErr := m.getBookLocked(ownerID, q)
		if bErr != nil {
			return "", "", false, "", bErr
		}
		return b.ID, b.Title, b.HasPassword, b.ID, nil
	case locks.TargetDoc:
		if d, dErr := m.getLocked(ownerID, q); dErr == nil && d != nil {
			return d.ID, d.Title, strings.TrimSpace(d.passwordHash) != "", d.BookID, nil
		}
		// Fallback match by exact title
		var did, dTitle, dBook, dPw string
		norm := strings.TrimLeft(strings.ReplaceAll(q, "\\", "/"), "/")
		qErr := m.store.DB.QueryRow(`
			SELECT id, title, book_id, COALESCE(password_hash, '')
			FROM documents
			WHERE owner_id = ? AND (title = ? OR path = ?)
			LIMIT 1
		`, ownerID, q, norm).Scan(&did, &dTitle, &dBook, &dPw)
		if qErr != nil {
			return "", "", false, "", ErrNotFound
		}
		return did, dTitle, strings.TrimSpace(dPw) != "", dBook, nil
	default:
		return "", "", false, "", fmt.Errorf("无效的目标类型: %s", targetType)
	}
}
