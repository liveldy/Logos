package collab

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/auth"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/social"
	"logos-server/internal/tools"
)

type Project struct {
	ID          string              `json:"id"`
	OwnerID     string              `json:"owner_id"`
	TargetKind  string              `json:"target_kind"` // book | doc
	TargetID    string              `json:"target_id"`
	Title       string              `json:"title"`
	Description string              `json:"description"`
	Status      string              `json:"status"`
	AIPolicy    string              `json:"ai_policy"` // all_members | editors_only | owner_only
	Metadata    map[string]any      `json:"metadata,omitempty"`
	OwnerUser   *social.UserProfile `json:"owner_user,omitempty"`
	MyRole      string              `json:"my_role,omitempty"`
	MyStatus    string              `json:"my_status,omitempty"`
	MemberCount int                 `json:"member_count,omitempty"`
	CreatedAt   string              `json:"created_at"`
	UpdatedAt   string              `json:"updated_at"`
}

type Member struct {
	ID        string              `json:"id"`
	ProjectID string              `json:"project_id"`
	UserID    string              `json:"user_id"`
	Role      string              `json:"role"` // owner | editor | reviewer | viewer
	AIEnabled bool                `json:"ai_enabled"`
	AIAlias   string              `json:"ai_alias"`
	Status    string              `json:"status"` // active | invited | left
	JoinedAt  string              `json:"joined_at"`
	User      *social.UserProfile `json:"user,omitempty"`
}

type Proposal struct {
	ID              string `json:"id"`
	ProjectID       string `json:"project_id"`
	DocID           string `json:"doc_id"`
	DocTitle        string `json:"doc_title"`
	AuthorID        string `json:"author_id"`
	AuthorType      string `json:"author_type"` // human | ai
	AuthorName      string `json:"author_name"`
	BaseContent     string `json:"base_content"`
	ProposedContent string `json:"proposed_content"`
	Summary         string `json:"summary"`
	Status          string `json:"status"` // pending | merged | rejected
	ReviewedBy      string `json:"reviewed_by"`
	CreatedAt       string `json:"created_at"`
	UpdatedAt       string `json:"updated_at"`
}

type Comment struct {
	ID         string `json:"id"`
	ProjectID  string `json:"project_id"`
	DocID      string `json:"doc_id"`
	AuthorID   string `json:"author_id"`
	AuthorName string `json:"author_name"`
	AnchorText string `json:"anchor_text"`
	Content    string `json:"content"`
	Resolved   bool   `json:"resolved"`
	CreatedAt  string `json:"created_at"`
}

type Message struct {
	ID         string         `json:"id"`
	ProjectID  string         `json:"project_id"`
	SenderID   string         `json:"sender_id"`
	SenderType string         `json:"sender_type"` // human | ai
	SenderName string         `json:"sender_name"`
	AIModel    string         `json:"ai_model"`
	Content    string         `json:"content"`
	Metadata   map[string]any `json:"metadata,omitempty"`
	CreatedAt  string         `json:"created_at"`
}

type DocLock struct {
	ProjectID  string `json:"project_id"`
	DocID      string `json:"doc_id"`
	HolderID   string `json:"holder_id"`
	HolderName string `json:"holder_name"`
	ExpiresAt  string `json:"expires_at"`
	UpdatedAt  string `json:"updated_at"`
}

type ProjectDetail struct {
	Project   Project       `json:"project"`
	Book      *kb.Book      `json:"book,omitempty"`
	Docs      []kb.Document `json:"docs"`
	Members   []Member      `json:"members"`
	Proposals []Proposal    `json:"proposals"`
	Comments  []Comment     `json:"comments"`
	Messages  []Message     `json:"messages"`
	Locks     []DocLock     `json:"locks"`
}

type CreateProjectInput struct {
	Title       string   `json:"title"`
	Description string   `json:"description"`
	TargetKind  string   `json:"target_kind"` // book | doc
	TargetID    string   `json:"target_id"`
	FriendIDs   []string `json:"friend_ids"`
	AIPolicy    string   `json:"ai_policy"`
}

type Service struct {
	store              *db.Store
	kbMgr              *kb.Manager
	social             *social.Service
	notify             func(evt string, users []string, data map[string]any)
	client             *http.Client
	allowArchivedTools func(uid string) bool
}

func NewService(store *db.Store, kbMgr *kb.Manager, soc *social.Service, notify func(evt string, users []string, data map[string]any)) *Service {
	return &Service{
		store:  store,
		kbMgr:  kbMgr,
		social: soc,
		notify: notify,
		client: &http.Client{Timeout: 75 * time.Second},
	}
}

func (s *Service) SetArchivePolicyResolver(fn func(uid string) bool) {
	s.allowArchivedTools = fn
}

func (s *Service) isArchivedToolsAllowed(uid string) bool {
	return s != nil && s.allowArchivedTools != nil && s.allowArchivedTools(uid)
}

func validAccount(uid string) bool {
	uid = strings.TrimSpace(uid)
	return uid != "" && !strings.HasPrefix(uid, "client_")
}

func (s *Service) projectMemberIDs(projectID string) []string {
	rows, err := s.store.DB.Query(`SELECT user_id FROM collab_members WHERE project_id = ? AND status IN ('active', 'invited')`, projectID)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var u string
		if rows.Scan(&u) == nil && u != "" {
			ids = append(ids, u)
		}
	}
	return ids
}

func (s *Service) emitProject(projectID, action string) {
	if s.notify == nil {
		return
	}
	ids := s.projectMemberIDs(projectID)
	if len(ids) > 0 {
		s.notify("collab_updated", ids, map[string]any{"project_id": projectID, "action": action})
	}
}

func (s *Service) loadMembership(uid, projectID string) (*Project, *Member, error) {
	if !validAccount(uid) {
		return nil, nil, fmt.Errorf("请先登录云端账号")
	}
	var p Project
	var metaRaw string
	err := s.store.DB.QueryRow(`
		SELECT id, owner_id, target_kind, target_id, title, description, status, ai_policy, metadata_json, created_at, updated_at
		FROM collab_projects WHERE id = ?
	`, projectID).Scan(&p.ID, &p.OwnerID, &p.TargetKind, &p.TargetID, &p.Title, &p.Description, &p.Status, &p.AIPolicy, &metaRaw, &p.CreatedAt, &p.UpdatedAt)
	if err == sql.ErrNoRows {
		return nil, nil, fmt.Errorf("协作项目不存在")
	}
	if err != nil {
		return nil, nil, err
	}
	p.Metadata = map[string]any{}
	if metaRaw != "" {
		_ = json.Unmarshal([]byte(metaRaw), &p.Metadata)
	}

	var m Member
	var aiInt int
	mErr := s.store.DB.QueryRow(`
		SELECT id, project_id, user_id, role, ai_enabled, ai_alias, status, joined_at
		FROM collab_members WHERE project_id = ? AND user_id = ?
	`, projectID, uid).Scan(&m.ID, &m.ProjectID, &m.UserID, &m.Role, &aiInt, &m.AIAlias, &m.Status, &m.JoinedAt)
	if mErr == sql.ErrNoRows || m.Status == "left" {
		return nil, nil, fmt.Errorf("你不是该协作项目的成员")
	}
	if mErr != nil {
		return nil, nil, mErr
	}
	m.AIEnabled = aiInt != 0
	p.MyRole = m.Role
	p.MyStatus = m.Status
	return &p, &m, nil
}

func (s *Service) CreateProject(uid string, in CreateProjectInput) (*ProjectDetail, error) {
	if !validAccount(uid) {
		return nil, fmt.Errorf("请先登录后再发起协作项目")
	}
	if s.kbMgr == nil {
		return nil, fmt.Errorf("知识库尚未就绪")
	}
	kind := strings.ToLower(strings.TrimSpace(in.TargetKind))
	if kind != "doc" {
		kind = "book"
	}
	targetID := strings.TrimSpace(in.TargetID)
	title := strings.TrimSpace(in.Title)
	desc := strings.TrimSpace(in.Description)

	if targetID == "" {
		// Create a dedicated collaborative book & starter chapter
		if title == "" {
			title = "协作书籍 · " + time.Now().Format("01-02")
		}
		profs := s.social.GetUserProfiles([]string{uid})
		authorName := profs[uid].DisplayName
		bk, err := s.kbMgr.CreateBookFor(uid, title, authorName, "", desc, []string{"多人协作"})
		if err != nil {
			return nil, err
		}
		targetID = bk.ID
		kind = "book"
		_, _ = s.kbMgr.CreateFor(uid, bk.ID, bk.Slug+"/01-协同写作大纲.md", "协同写作大纲", fmt.Sprintf("# %s\n\n> 协作说明：%s\n\n## 第 1 部分：核心框架\n\n请各位协作者或各自的 AI 助手在此补充完善章节结构与正文内容。\n", title, desc), []string{"协作"}, authorName)
	} else if kind == "book" {
		bk, err := s.kbMgr.GetBookForWithPolicy(uid, targetID, s.isArchivedToolsAllowed(uid))
		if err != nil {
			if err == kb.ErrArchived {
				return nil, err
			}
			return nil, fmt.Errorf("未找到指定的知识库书籍")
		}
		targetID = bk.ID
		if title == "" {
			title = bk.Title
		}
		if desc == "" {
			desc = bk.Description
		}
	} else {
		doc, err := s.kbMgr.GetDocForWithPolicy(uid, targetID, s.isArchivedToolsAllowed(uid))
		if err != nil {
			if err == kb.ErrArchived {
				return nil, err
			}
			return nil, fmt.Errorf("未找到指定的知识库文档")
		}
		targetID = doc.ID
		if title == "" {
			title = doc.Title
		}
	}

	aiPolicy := strings.ToLower(strings.TrimSpace(in.AIPolicy))
	if aiPolicy != "editors_only" && aiPolicy != "owner_only" {
		aiPolicy = "all_members"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	p := Project{
		ID:          uuid.NewString(),
		OwnerID:     uid,
		TargetKind:  kind,
		TargetID:    targetID,
		Title:       title,
		Description: desc,
		Status:      "active",
		AIPolicy:    aiPolicy,
		Metadata:    map[string]any{},
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	profs := s.social.GetUserProfiles(append([]string{uid}, in.FriendIDs...))
	ownerName := profs[uid].DisplayName
	var invitedFriends []string
	seenInvite := map[string]bool{}
	for _, fid := range in.FriendIDs {
		fid = strings.TrimSpace(fid)
		if fid == "" || fid == uid || seenInvite[fid] {
			continue
		}
		if s.social.AreFriends(uid, fid) {
			seenInvite[fid] = true
			invitedFriends = append(invitedFriends, fid)
		}
	}

	tx, err := s.store.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.Exec(`
		INSERT INTO collab_projects (id, owner_id, target_kind, target_id, title, description, status, ai_policy, metadata_json, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, 'active', ?, '{}', ?, ?)
	`, p.ID, p.OwnerID, p.TargetKind, p.TargetID, p.Title, p.Description, p.AIPolicy, now, now); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(`
		INSERT INTO collab_members (id, project_id, user_id, role, ai_enabled, ai_alias, status, joined_at)
		VALUES (?, ?, ?, 'owner', 1, ?, 'active', ?)
	`, uuid.NewString(), p.ID, uid, ownerName+" 的 AI", now); err != nil {
		return nil, err
	}

	for _, fid := range invitedFriends {
		fn := profs[fid].DisplayName
		if fn == "" {
			fn = fid
		}
		_, _ = tx.Exec(`
			INSERT INTO collab_members (id, project_id, user_id, role, ai_enabled, ai_alias, status, joined_at)
			VALUES (?, ?, ?, 'editor', 1, ?, 'invited', ?)
			ON CONFLICT(project_id, user_id) DO NOTHING
		`, uuid.NewString(), p.ID, fid, fn+" 的 AI", now)
	}

	_, _ = tx.Exec(`
		INSERT INTO collab_messages (id, project_id, sender_id, sender_type, sender_name, ai_model, content, metadata_json, created_at)
		VALUES (?, ?, 'system', 'ai', '协作系统', '', ?, '{}', ?)
	`, uuid.NewString(), p.ID, fmt.Sprintf("协作空间《%s》已创建！所有受邀好友及各自绑定的 AI 均可协同审阅、提议修订与共创正文。", p.Title), now)

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	s.emitProject(p.ID, "project_created")
	return s.GetProjectDetail(uid, p.ID)
}

func (s *Service) ListProjects(uid string) ([]Project, error) {
	if !validAccount(uid) {
		return []Project{}, nil
	}
	rows, err := s.store.DB.Query(`
		SELECT p.id, p.owner_id, p.target_kind, p.target_id, p.title, p.description, p.status, p.ai_policy, p.metadata_json, p.created_at, p.updated_at,
		       m.role, m.status,
		       (SELECT COUNT(*) FROM collab_members cm WHERE cm.project_id = p.id AND cm.status IN ('active', 'invited')) AS member_count
		FROM collab_projects p
		JOIN collab_members m ON m.project_id = p.id AND m.user_id = ?
		WHERE m.status IN ('active', 'invited')
		ORDER BY p.updated_at DESC
	`, uid)
	if err != nil {
		return nil, err
	}
	var list []Project
	var owners []string
	for rows.Next() {
		var p Project
		var metaRaw string
		if rows.Scan(&p.ID, &p.OwnerID, &p.TargetKind, &p.TargetID, &p.Title, &p.Description, &p.Status, &p.AIPolicy, &metaRaw, &p.CreatedAt, &p.UpdatedAt, &p.MyRole, &p.MyStatus, &p.MemberCount) == nil {
			p.Metadata = map[string]any{}
			if metaRaw != "" {
				_ = json.Unmarshal([]byte(metaRaw), &p.Metadata)
			}
			owners = append(owners, p.OwnerID)
			list = append(list, p)
		}
	}
	_ = rows.Close()

	profs := s.social.GetUserProfiles(owners)
	for i := range list {
		if u, ok := profs[list[i].OwnerID]; ok {
			cp := u
			list[i].OwnerUser = &cp
		}
	}
	if list == nil {
		list = []Project{}
	}
	return list, nil
}

func (s *Service) GetProjectDetail(uid, projectID string) (*ProjectDetail, error) {
	p, _, err := s.loadMembership(uid, projectID)
	if err != nil {
		return nil, err
	}

	var bk *kb.Book
	docs := make([]kb.Document, 0)
	if s.kbMgr != nil {
		allowArchived := s.isArchivedToolsAllowed(p.OwnerID)
		if p.TargetKind == "book" {
			b, dList, bErr := s.kbMgr.GetBookDocsOrderedWithPolicy(p.OwnerID, p.TargetID, allowArchived)
			if bErr == nil {
				bk = b
				docs = dList
			}
		} else {
			d, dErr := s.kbMgr.GetDocForWithPolicy(p.OwnerID, p.TargetID, allowArchived)
			if dErr == nil && d != nil {
				docs = []kb.Document{*d}
			}
		}
	}

	members := make([]Member, 0)
	var mIDs []string
	mRows, mErr := s.store.DB.Query(`
		SELECT id, project_id, user_id, role, ai_enabled, ai_alias, status, joined_at
		FROM collab_members WHERE project_id = ? AND status != 'left' ORDER BY CASE role WHEN 'owner' THEN 0 ELSE 1 END, joined_at ASC
	`, projectID)
	if mErr == nil {
		for mRows.Next() {
			var m Member
			var aiInt int
			if mRows.Scan(&m.ID, &m.ProjectID, &m.UserID, &m.Role, &aiInt, &m.AIAlias, &m.Status, &m.JoinedAt) == nil {
				m.AIEnabled = aiInt != 0
				mIDs = append(mIDs, m.UserID)
				members = append(members, m)
			}
		}
		_ = mRows.Close()
	}
	profs := s.social.GetUserProfiles(append(mIDs, p.OwnerID))
	if u, ok := profs[p.OwnerID]; ok {
		p.OwnerUser = &u
	}
	for i := range members {
		if u, ok := profs[members[i].UserID]; ok {
			cp := u
			members[i].User = &cp
		}
	}
	p.MemberCount = len(members)

	proposals := make([]Proposal, 0)
	pRows, pErr := s.store.DB.Query(`
		SELECT id, project_id, doc_id, doc_title, author_id, author_type, author_name, base_content, proposed_content, summary, status, reviewed_by, created_at, updated_at
		FROM collab_proposals WHERE project_id = ? ORDER BY created_at DESC LIMIT 80
	`, projectID)
	if pErr == nil {
		for pRows.Next() {
			var pr Proposal
			if pRows.Scan(&pr.ID, &pr.ProjectID, &pr.DocID, &pr.DocTitle, &pr.AuthorID, &pr.AuthorType, &pr.AuthorName, &pr.BaseContent, &pr.ProposedContent, &pr.Summary, &pr.Status, &pr.ReviewedBy, &pr.CreatedAt, &pr.UpdatedAt) == nil {
				proposals = append(proposals, pr)
			}
		}
		_ = pRows.Close()
	}

	comments := make([]Comment, 0)
	cRows, cErr := s.store.DB.Query(`
		SELECT id, project_id, doc_id, author_id, author_name, anchor_text, content, resolved, created_at
		FROM collab_comments WHERE project_id = ? ORDER BY created_at DESC LIMIT 120
	`, projectID)
	if cErr == nil {
		for cRows.Next() {
			var cm Comment
			var rInt int
			if cRows.Scan(&cm.ID, &cm.ProjectID, &cm.DocID, &cm.AuthorID, &cm.AuthorName, &cm.AnchorText, &cm.Content, &rInt, &cm.CreatedAt) == nil {
				cm.Resolved = rInt != 0
				comments = append(comments, cm)
			}
		}
		_ = cRows.Close()
	}

	messages := make([]Message, 0)
	msgRows, msgErr := s.store.DB.Query(`
		SELECT id, project_id, sender_id, sender_type, sender_name, ai_model, content, metadata_json, created_at
		FROM collab_messages WHERE project_id = ? ORDER BY created_at ASC LIMIT 200
	`, projectID)
	if msgErr == nil {
		for msgRows.Next() {
			var msg Message
			var mRaw string
			if msgRows.Scan(&msg.ID, &msg.ProjectID, &msg.SenderID, &msg.SenderType, &msg.SenderName, &msg.AIModel, &msg.Content, &mRaw, &msg.CreatedAt) == nil {
				msg.Metadata = map[string]any{}
				if mRaw != "" {
					_ = json.Unmarshal([]byte(mRaw), &msg.Metadata)
				}
				messages = append(messages, msg)
			}
		}
		_ = msgRows.Close()
	}

	nowStr := time.Now().UTC().Format(time.RFC3339)
	_, _ = s.store.DB.Exec(`DELETE FROM collab_locks WHERE project_id = ? AND expires_at <= ?`, projectID, nowStr)
	locks := make([]DocLock, 0)
	lkRows, lkErr := s.store.DB.Query(`SELECT project_id, doc_id, holder_id, holder_name, expires_at, updated_at FROM collab_locks WHERE project_id = ?`, projectID)
	if lkErr == nil {
		for lkRows.Next() {
			var lk DocLock
			if lkRows.Scan(&lk.ProjectID, &lk.DocID, &lk.HolderID, &lk.HolderName, &lk.ExpiresAt, &lk.UpdatedAt) == nil {
				locks = append(locks, lk)
			}
		}
		_ = lkRows.Close()
	}

	return &ProjectDetail{
		Project:   *p,
		Book:      bk,
		Docs:      docs,
		Members:   members,
		Proposals: proposals,
		Comments:  comments,
		Messages:  messages,
		Locks:     locks,
	}, nil
}

func (s *Service) InviteMember(uid, projectID, friendID, role, aiAlias string, aiEnabled bool) (*Member, error) {
	p, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return nil, err
	}
	if me.Role != "owner" && me.Role != "editor" {
		return nil, fmt.Errorf("仅创建者或编辑成员可邀请好友")
	}
	friendID = strings.TrimSpace(friendID)
	if friendID == "" || friendID == uid {
		return nil, fmt.Errorf("请选择要邀请的好友")
	}
	if !s.social.AreFriends(uid, friendID) {
		return nil, fmt.Errorf("对方还不是你的好友，请先通过用户 ID 添加好友")
	}
	r := strings.ToLower(strings.TrimSpace(role))
	if r != "editor" && r != "reviewer" && r != "viewer" {
		r = "editor"
	}
	profs := s.social.GetUserProfiles([]string{friendID})
	fn := profs[friendID].DisplayName
	if strings.TrimSpace(aiAlias) == "" {
		aiAlias = fn + " 的 AI"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	m := &Member{
		ID:        uuid.NewString(),
		ProjectID: projectID,
		UserID:    friendID,
		Role:      r,
		AIEnabled: aiEnabled,
		AIAlias:   strings.TrimSpace(aiAlias),
		Status:    "invited",
		JoinedAt:  now,
	}
	aiInt := 0
	if aiEnabled {
		aiInt = 1
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO collab_members (id, project_id, user_id, role, ai_enabled, ai_alias, status, joined_at)
		VALUES (?, ?, ?, ?, ?, ?, 'invited', ?)
		ON CONFLICT(project_id, user_id) DO UPDATE SET
			role = excluded.role,
			ai_enabled = excluded.ai_enabled,
			ai_alias = excluded.ai_alias,
			status = CASE WHEN collab_members.status = 'active' THEN 'active' ELSE 'invited' END
	`, m.ID, projectID, friendID, r, aiInt, m.AIAlias, now); err != nil {
		return nil, err
	}
	s.emitProject(p.ID, "member_invited")
	return m, nil
}

func (s *Service) RespondInvite(uid, projectID string, accept bool) error {
	p, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return err
	}
	if me.Role == "owner" {
		return nil
	}
	next := "left"
	if accept {
		next = "active"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := s.store.DB.Exec(`UPDATE collab_members SET status = ?, joined_at = ? WHERE project_id = ? AND user_id = ?`, next, now, projectID, uid); err != nil {
		return err
	}
	s.emitProject(p.ID, "invite_"+next)
	return nil
}

func (s *Service) UpdateMember(uid, projectID, targetUID, role, aiAlias string, aiEnabled *bool) error {
	p, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return err
	}
	if me.Role != "owner" && targetUID != uid {
		return fmt.Errorf("仅项目创建者可修改其他协作者权限")
	}
	if targetUID != p.OwnerID && role != "" && me.Role == "owner" {
		if role == "editor" || role == "reviewer" || role == "viewer" {
			_, _ = s.store.DB.Exec(`UPDATE collab_members SET role = ? WHERE project_id = ? AND user_id = ?`, role, projectID, targetUID)
		}
	}
	if strings.TrimSpace(aiAlias) != "" {
		_, _ = s.store.DB.Exec(`UPDATE collab_members SET ai_alias = ? WHERE project_id = ? AND user_id = ?`, strings.TrimSpace(aiAlias), projectID, targetUID)
	}
	if aiEnabled != nil {
		aiInt := 0
		if *aiEnabled {
			aiInt = 1
		}
		_, _ = s.store.DB.Exec(`UPDATE collab_members SET ai_enabled = ? WHERE project_id = ? AND user_id = ?`, aiInt, projectID, targetUID)
	}
	s.emitProject(projectID, "member_updated")
	return nil
}

func (s *Service) AcquireLock(uid, projectID, docID string) (*DocLock, error) {
	_, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return nil, err
	}
	if me.Status != "active" || (me.Role != "owner" && me.Role != "editor") {
		return nil, fmt.Errorf("需要激活的编辑者身份才可锁定编辑章节")
	}
	now := time.Now().UTC()
	nowStr := now.Format(time.RFC3339)
	expStr := now.Add(5 * time.Minute).Format(time.RFC3339)
	profs := s.social.GetUserProfiles([]string{uid})
	holderName := profs[uid].DisplayName

	var curHolder, curName, curExp string
	qErr := s.store.DB.QueryRow(`SELECT holder_id, holder_name, expires_at FROM collab_locks WHERE project_id = ? AND doc_id = ?`, projectID, docID).Scan(&curHolder, &curName, &curExp)
	if qErr == nil && curHolder != "" && curHolder != uid && curExp > nowStr {
		return nil, fmt.Errorf("当前章节正由 %s 锁定编辑中（到期 %s），请稍候或通过变更提案提交建议", curName, curExp)
	}

	lk := &DocLock{
		ProjectID:  projectID,
		DocID:      docID,
		HolderID:   uid,
		HolderName: holderName,
		ExpiresAt:  expStr,
		UpdatedAt:  nowStr,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO collab_locks (project_id, doc_id, holder_id, holder_name, expires_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT(project_id, doc_id) DO UPDATE SET
			holder_id = excluded.holder_id,
			holder_name = excluded.holder_name,
			expires_at = excluded.expires_at,
			updated_at = excluded.updated_at
	`, projectID, docID, uid, holderName, expStr, nowStr); err != nil {
		return nil, err
	}
	s.emitProject(projectID, "lock_acquired")
	return lk, nil
}

func (s *Service) ReleaseLock(uid, projectID, docID string) error {
	p, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return err
	}
	if me.Role == "owner" {
		_, _ = s.store.DB.Exec(`DELETE FROM collab_locks WHERE project_id = ? AND doc_id = ?`, projectID, docID)
	} else {
		_, _ = s.store.DB.Exec(`DELETE FROM collab_locks WHERE project_id = ? AND doc_id = ? AND holder_id = ?`, projectID, docID, uid)
	}
	s.emitProject(p.ID, "lock_released")
	return nil
}

func (s *Service) SaveDocDirect(uid, projectID, docID, title, content, summary string) (*kb.Document, error) {
	p, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return nil, err
	}
	if me.Status != "active" || (me.Role != "owner" && me.Role != "editor") {
		return nil, fmt.Errorf("仅激活的创建者/编辑成员可直接写入正文，建议以变更提案提交")
	}
	nowStr := time.Now().UTC().Format(time.RFC3339)
	var holderID, holderName, expAt string
	if s.store.DB.QueryRow(`SELECT holder_id, holder_name, expires_at FROM collab_locks WHERE project_id = ? AND doc_id = ?`, projectID, docID).Scan(&holderID, &holderName, &expAt) == nil {
		if holderID != "" && holderID != uid && expAt > nowStr {
			return nil, fmt.Errorf("该文档正被 %s 锁定编辑，请勿直接覆盖", holderName)
		}
	}

	profs := s.social.GetUserProfiles([]string{uid})
	authorName := profs[uid].DisplayName
	if strings.TrimSpace(summary) == "" {
		summary = "协作更新 · " + authorName
	}
	doc, err := s.kbMgr.UpdateDocWithPolicyFor(p.OwnerID, docID, "__KEEP__", "__KEEP__", "", title, content, nil, authorName, summary, s.isArchivedToolsAllowed(p.OwnerID))
	if err != nil {
		return nil, err
	}
	_, _ = s.store.DB.Exec(`UPDATE collab_projects SET updated_at = ? WHERE id = ?`, nowStr, p.ID)
	s.emitProject(p.ID, "doc_saved")
	return doc, nil
}

func (s *Service) CreateChapter(uid, projectID, title, content string) (*kb.Document, error) {
	p, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return nil, err
	}
	if p.TargetKind != "book" {
		return nil, fmt.Errorf("仅书籍协作项目支持新增章节")
	}
	if me.Status != "active" || (me.Role != "owner" && me.Role != "editor") {
		return nil, fmt.Errorf("仅激活的创建者或编辑成员可新建章节")
	}
	title = strings.TrimSpace(title)
	if title == "" {
		return nil, fmt.Errorf("章节标题不能为空")
	}
	profs := s.social.GetUserProfiles([]string{uid})
	authorName := profs[uid].DisplayName
	bk, err := s.kbMgr.GetBookForWithPolicy(p.OwnerID, p.TargetID, s.isArchivedToolsAllowed(p.OwnerID))
	if err != nil {
		return nil, err
	}
	doc, err := s.kbMgr.CreateFor(p.OwnerID, bk.ID, bk.Slug+"/"+sanitizeSlugName(title)+".md", title, content, []string{"多人协作"}, authorName)
	if err != nil {
		return nil, err
	}
	s.emitProject(p.ID, "chapter_created")
	return doc, nil
}

func (s *Service) CreateProposal(uid, projectID, docID, proposedContent, summary, authorType, authorNameOverride string) (*Proposal, error) {
	p, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return nil, err
	}
	if me.Status != "active" || me.Role == "viewer" {
		return nil, fmt.Errorf("仅激活成员且非只读身份可提交修订提案")
	}
	doc, err := s.kbMgr.GetDocForWithPolicy(p.OwnerID, docID, s.isArchivedToolsAllowed(p.OwnerID))
	if err != nil {
		if err == kb.ErrArchived {
			return nil, err
		}
		return nil, fmt.Errorf("未找到目标文档")
	}
	if strings.TrimSpace(proposedContent) == "" {
		return nil, fmt.Errorf("提案内容不能为空")
	}
	profs := s.social.GetUserProfiles([]string{uid})
	aName := strings.TrimSpace(authorNameOverride)
	if aName == "" {
		aName = profs[uid].DisplayName
	}
	aType := "human"
	if authorType == "ai" {
		aType = "ai"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	pr := &Proposal{
		ID:              uuid.NewString(),
		ProjectID:       projectID,
		DocID:           doc.ID,
		DocTitle:        doc.Title,
		AuthorID:        uid,
		AuthorType:      aType,
		AuthorName:      aName,
		BaseContent:     doc.Content,
		ProposedContent: proposedContent,
		Summary:         firstNonEmpty(summary, "协同修改建议"),
		Status:          "pending",
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO collab_proposals (id, project_id, doc_id, doc_title, author_id, author_type, author_name, base_content, proposed_content, summary, status, reviewed_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)
	`, pr.ID, pr.ProjectID, pr.DocID, pr.DocTitle, pr.AuthorID, pr.AuthorType, pr.AuthorName, pr.BaseContent, pr.ProposedContent, pr.Summary, now, now); err != nil {
		return nil, err
	}
	_, _ = s.store.DB.Exec(`UPDATE collab_projects SET updated_at = ? WHERE id = ?`, now, projectID)
	s.emitProject(projectID, "proposal_created")
	return pr, nil
}

func (s *Service) ResolveProposal(uid, projectID, proposalID, action string) error {
	p, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return err
	}
	if me.Status != "active" || (me.Role != "owner" && me.Role != "editor") {
		return fmt.Errorf("仅项目创建者或编辑者可审批合并提案")
	}
	var pr Proposal
	err = s.store.DB.QueryRow(`
		SELECT id, doc_id, doc_title, author_name, proposed_content, summary, status
		FROM collab_proposals WHERE id = ? AND project_id = ?
	`, proposalID, projectID).Scan(&pr.ID, &pr.DocID, &pr.DocTitle, &pr.AuthorName, &pr.ProposedContent, &pr.Summary, &pr.Status)
	if err == sql.ErrNoRows {
		return fmt.Errorf("变更提案不存在")
	}
	if err != nil {
		return err
	}
	if pr.Status != "pending" {
		return fmt.Errorf("该提案已处理")
	}
	action = strings.ToLower(strings.TrimSpace(action))
	if action != "merge" && action != "reject" {
		return fmt.Errorf("无效操作，请传 merge 或 reject")
	}
	now := time.Now().UTC().Format(time.RFC3339)
	nextStatus := "rejected"
	if action == "merge" {
		nextStatus = "merged"
		profs := s.social.GetUserProfiles([]string{uid})
		reviewerName := profs[uid].DisplayName
		if _, err := s.kbMgr.UpdateDocWithPolicyFor(p.OwnerID, pr.DocID, "__KEEP__", "__KEEP__", "", pr.DocTitle, pr.ProposedContent, nil, reviewerName, "合并协作提案("+pr.AuthorName+"): "+pr.Summary, s.isArchivedToolsAllowed(p.OwnerID)); err != nil {
			return err
		}
	}
	if _, err := s.store.DB.Exec(`UPDATE collab_proposals SET status = ?, reviewed_by = ?, updated_at = ? WHERE id = ?`, nextStatus, uid, now, proposalID); err != nil {
		return err
	}
	_, _ = s.store.DB.Exec(`UPDATE collab_projects SET updated_at = ? WHERE id = ?`, now, projectID)
	s.emitProject(projectID, "proposal_"+nextStatus)
	return nil
}

func (s *Service) AddComment(uid, projectID, docID, anchorText, content string) (*Comment, error) {
	_, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return nil, err
	}
	if me.Status != "active" {
		return nil, fmt.Errorf("请先接受协作邀请后再发表批注")
	}
	content = strings.TrimSpace(content)
	if content == "" {
		return nil, fmt.Errorf("批注内容不能为空")
	}
	profs := s.social.GetUserProfiles([]string{uid})
	now := time.Now().UTC().Format(time.RFC3339)
	cm := &Comment{
		ID:         uuid.NewString(),
		ProjectID:  projectID,
		DocID:      strings.TrimSpace(docID),
		AuthorID:   uid,
		AuthorName: profs[uid].DisplayName,
		AnchorText: strings.TrimSpace(anchorText),
		Content:    content,
		CreatedAt:  now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO collab_comments (id, project_id, doc_id, author_id, author_name, anchor_text, content, resolved, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
	`, cm.ID, cm.ProjectID, cm.DocID, cm.AuthorID, cm.AuthorName, cm.AnchorText, cm.Content, now); err != nil {
		return nil, err
	}
	s.emitProject(projectID, "comment_added")
	return cm, nil
}

func (s *Service) ToggleCommentResolved(uid, projectID, commentID string, resolved bool) error {
	_, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return err
	}
	if me.Status != "active" || me.Role == "viewer" {
		return fmt.Errorf("无权修改批注状态")
	}
	val := 0
	if resolved {
		val = 1
	}
	if _, err := s.store.DB.Exec(`UPDATE collab_comments SET resolved = ? WHERE id = ? AND project_id = ?`, val, commentID, projectID); err != nil {
		return err
	}
	s.emitProject(projectID, "comment_resolved")
	return nil
}

func (s *Service) PostMessage(uid, projectID, content string) (*Message, error) {
	_, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return nil, err
	}
	if me.Status != "active" {
		return nil, fmt.Errorf("请先接受协作邀请后再发言")
	}
	content = strings.TrimSpace(content)
	if content == "" {
		return nil, fmt.Errorf("讨论消息不能为空")
	}
	profs := s.social.GetUserProfiles([]string{uid})
	now := time.Now().UTC().Format(time.RFC3339)
	m := &Message{
		ID:         uuid.NewString(),
		ProjectID:  projectID,
		SenderID:   uid,
		SenderType: "human",
		SenderName: profs[uid].DisplayName,
		Content:    content,
		Metadata:   map[string]any{},
		CreatedAt:  now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO collab_messages (id, project_id, sender_id, sender_type, sender_name, ai_model, content, metadata_json, created_at)
		VALUES (?, ?, ?, 'human', ?, '', ?, '{}', ?)
	`, m.ID, m.ProjectID, m.SenderID, m.SenderName, m.Content, now); err != nil {
		return nil, err
	}
	_, _ = s.store.DB.Exec(`UPDATE collab_projects SET updated_at = ? WHERE id = ?`, now, projectID)
	s.emitProject(projectID, "message_posted")
	return m, nil
}

func (s *Service) PostAssistantMessage(uid, projectID, content, aiModel string) (*Message, error) {
	_, me, err := s.loadMembership(uid, projectID)
	if err != nil {
		return nil, err
	}
	if me.Status != "active" {
		return nil, fmt.Errorf("请先接受协作邀请后再发言")
	}
	content = strings.TrimSpace(content)
	if content == "" {
		return nil, fmt.Errorf("讨论消息不能为空")
	}
	profs := s.social.GetUserProfiles([]string{uid})
	baseName := uid
	if u, ok := profs[uid]; ok && u.DisplayName != "" {
		baseName = u.DisplayName
	}
	alias := strings.TrimSpace(me.AIAlias)
	if alias == "" {
		alias = baseName + " 的 Logos 助手"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	metaRaw, _ := json.Marshal(map[string]any{"via_assistant": true, "owner_user_id": uid})
	m := &Message{
		ID:         uuid.NewString(),
		ProjectID:  projectID,
		SenderID:   uid,
		SenderType: "ai",
		SenderName: alias,
		AIModel:    strings.TrimSpace(aiModel),
		Content:    content,
		Metadata:   map[string]any{"via_assistant": true, "owner_user_id": uid},
		CreatedAt:  now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO collab_messages (id, project_id, sender_id, sender_type, sender_name, ai_model, content, metadata_json, created_at)
		VALUES (?, ?, ?, 'ai', ?, ?, ?, ?, ?)
	`, m.ID, m.ProjectID, m.SenderID, m.SenderName, m.AIModel, m.Content, string(metaRaw), now); err != nil {
		return nil, err
	}
	_, _ = s.store.DB.Exec(`UPDATE collab_projects SET updated_at = ? WHERE id = ?`, now, projectID)
	s.emitProject(projectID, "ai_message_posted")
	return m, nil
}

// InvokeMemberAI lets each friend bring their own configured AI co-author into the shared workspace
// to discuss, coordinate multiple friends/AIs, review consistency, or draft a chapter proposal.
func (s *Service) InvokeMemberAI(ctx context.Context, uid, projectID string, eff auth.ResolvedLLM, action, docID, prompt string) (*Message, *Proposal, error) {
	detail, err := s.GetProjectDetail(uid, projectID)
	if err != nil {
		return nil, nil, err
	}
	p := detail.Project
	var me *Member
	for i := range detail.Members {
		if detail.Members[i].UserID == uid {
			me = &detail.Members[i]
			break
		}
	}
	if me == nil || me.Status != "active" {
		return nil, nil, fmt.Errorf("请先加入协作项目再调用 AI")
	}
	if !me.AIEnabled || (p.AIPolicy == "owner_only" && me.Role != "owner") || (p.AIPolicy == "editors_only" && me.Role != "owner" && me.Role != "editor") {
		return nil, nil, fmt.Errorf("当前项目或成员未开启 AI 参与权限")
	}
	if strings.TrimSpace(eff.BaseURL) == "" || strings.TrimSpace(eff.APIKey) == "" {
		return nil, nil, fmt.Errorf("你的账号尚未配置可用的 AI 模型 API Key")
	}

	var targetDoc *kb.Document
	for i := range detail.Docs {
		if docID != "" && detail.Docs[i].ID == docID {
			targetDoc = &detail.Docs[i]
			break
		}
	}
	if targetDoc == nil && len(detail.Docs) > 0 {
		targetDoc = &detail.Docs[0]
	}

	var teamSummary strings.Builder
	for _, mem := range detail.Members {
		name := mem.UserID
		if mem.User != nil {
			name = mem.User.DisplayName
		}
		teamSummary.WriteString(fmt.Sprintf("- %s（角色：%s，AI 别名：%s）\n", name, mem.Role, mem.AIAlias))
	}

	var chaptersOutline strings.Builder
	for _, d := range detail.Docs {
		chaptersOutline.WriteString(fmt.Sprintf("- 《%s》(%d 字)\n", d.Title, d.WordCount))
	}

	var recentChat strings.Builder
	start := 0
	if len(detail.Messages) > 12 {
		start = len(detail.Messages) - 12
	}
	for _, m := range detail.Messages[start:] {
		tag := m.SenderName
		if m.SenderType == "ai" && m.AIModel != "" {
			tag += " [" + m.AIModel + "]"
		}
		recentChat.WriteString(fmt.Sprintf("%s: %s\n", tag, m.Content))
	}

	if prompt != "" && action == "discuss" {
		_, _ = s.PostMessage(uid, projectID, prompt)
	}

	aiLabel := firstNonEmpty(me.AIAlias, func() string {
		if me.User != nil {
			return me.User.DisplayName + " 的 AI"
		}
		return "AI 协作者"
	}())

	var docCtx string
	if targetDoc != nil {
		docCtx = fmt.Sprintf("当前聚焦章节：《%s》\n当前正文内容：\n%s", targetDoc.Title, truncateContent(targetDoc.Content, 6000))
	}

	var sysPrompt, userPrompt string
	switch action {
	case "coordinate":
		sysPrompt = fmt.Sprintf("你是协同文档与书籍工作区中的 AI 协调官，代表协作者「%s」参与团队多方共创。请综合各位人类成员与多位 AI 协作者的意见，消除结构冲突、明确章节责任分工、给出可执行的协同推进方案。", aiLabel)
		userPrompt = fmt.Sprintf("项目：《%s》\n团队成员：\n%s\n章节清单：\n%s\n%s\n最近协作室讨论：\n%s\n协调指令：%s",
			p.Title, teamSummary.String(), chaptersOutline.String(), docCtx, recentChat.String(), firstNonEmpty(prompt, "请综合各方意见协调撰写分工与后续章节合并建议"))
	case "review_consistency":
		sysPrompt = fmt.Sprintf("你是团队审校 AI（%s）。请重点检查章节之间的术语一致性、逻辑衔接、叙述人称与结构漏洞，给出条理清晰的修改建议。", aiLabel)
		userPrompt = fmt.Sprintf("项目：《%s》\n全书章节目录：\n%s\n%s\n额外重点：%s", p.Title, chaptersOutline.String(), docCtx, firstNonEmpty(prompt, "通读并指出一致性问题与润色建议"))
	case "draft_chapter":
		sysPrompt = fmt.Sprintf("你是协同共创作者（%s）。请根据协作者需求直接撰写完整规范的 Markdown 章节草稿（保留现有优质段落并顺畅扩写/修订）。只返回严格 JSON：{\"summary\":\"本轮草稿修订说明\",\"proposed_content\":\"完整 Markdown 正文\",\"comment\":\"面向团队成员的简短汇报\"}", aiLabel)
		userPrompt = fmt.Sprintf("项目：《%s》\n%s\n最近协作讨论：\n%s\n写作要求：%s",
			p.Title, docCtx, recentChat.String(), firstNonEmpty(prompt, "补充完善当前章节内容使其详实连贯"))
	default:
		sysPrompt = fmt.Sprintf("你是协作伙伴的 AI 代表「%s」。你正在多个好友和多家 AI 共同参与的创作讨论室中交流，请用建设性、简明专业的方式回应同伴观点并衔接上下文正文。", aiLabel)
		userPrompt = fmt.Sprintf("项目：《%s》\n成员：\n%s\n%s\n近期讨论：\n%s\n我方提示：%s",
			p.Title, teamSummary.String(), docCtx, recentChat.String(), firstNonEmpty(prompt, "结合当前内容发表协助意见"))
	}

	raw, err := callCollabLLM(ctx, s.client, eff, sysPrompt, userPrompt)
	if err != nil {
		return nil, nil, err
	}

	var createdProp *Proposal
	msgText := raw
	meta := map[string]any{"action": action, "owner_uid": uid}

	if action == "draft_chapter" && targetDoc != nil {
		var parsed struct {
			Summary         string `json:"summary"`
			ProposedContent string `json:"proposed_content"`
			Comment         string `json:"comment"`
		}
		if json.Unmarshal([]byte(stripCodeFence(raw)), &parsed) == nil && strings.TrimSpace(parsed.ProposedContent) != "" {
			prop, pErr := s.CreateProposal(uid, projectID, targetDoc.ID, parsed.ProposedContent, firstNonEmpty(parsed.Summary, aiLabel+" 起草章节提案"), "ai", aiLabel)
			if pErr == nil {
				createdProp = prop
				meta["proposal_id"] = prop.ID
				msgText = fmt.Sprintf("%s\n\n> 已为《%s》提交 AI 变更提案：**%s**（可在「变更提案与 Diff」标签页一键对比并合并）。",
					firstNonEmpty(parsed.Comment, "已完成章节协同草稿撰写。"), targetDoc.Title, prop.Summary)
			}
		} else {
			prop, pErr := s.CreateProposal(uid, projectID, targetDoc.ID, raw, aiLabel+" 生成修订草案", "ai", aiLabel)
			if pErr == nil {
				createdProp = prop
				meta["proposal_id"] = prop.ID
				msgText = fmt.Sprintf("已为《%s》生成 AI 修订草案并提交提案，请审阅合并。", targetDoc.Title)
			}
		}
	}

	now := time.Now().UTC().Format(time.RFC3339)
	metaBytes, _ := json.Marshal(meta)
	msg := &Message{
		ID:         uuid.NewString(),
		ProjectID:  projectID,
		SenderID:   uid,
		SenderType: "ai",
		SenderName: aiLabel,
		AIModel:    eff.Model,
		Content:    msgText,
		Metadata:   meta,
		CreatedAt:  now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO collab_messages (id, project_id, sender_id, sender_type, sender_name, ai_model, content, metadata_json, created_at)
		VALUES (?, ?, ?, 'ai', ?, ?, ?, ?, ?)
	`, msg.ID, msg.ProjectID, msg.SenderID, msg.SenderName, msg.AIModel, msg.Content, string(metaBytes), now); err != nil {
		return nil, createdProp, err
	}
	_, _ = s.store.DB.Exec(`UPDATE collab_projects SET updated_at = ? WHERE id = ?`, now, projectID)
	s.emitProject(projectID, "ai_message_posted")
	return msg, createdProp, nil
}

func callCollabLLM(ctx context.Context, client *http.Client, eff auth.ResolvedLLM, sysPrompt, userPrompt string) (string, error) {
	body := map[string]any{
		"model": eff.Model,
		"messages": []map[string]string{
			{"role": "system", "content": sysPrompt},
			{"role": "user", "content": userPrompt},
		},
		"temperature": 0.4,
		"max_tokens":  3200,
	}
	rawBody, _ := json.Marshal(body)
	endpoint := strings.TrimRight(eff.BaseURL, "/") + "/chat/completions"
	status, rawResp, err := tools.DoLLMJSONWithRetry(ctx, client, eff.BaseURL, eff.APIKey, 4<<20, func(c context.Context) (*http.Request, error) {
		r, rErr := http.NewRequestWithContext(c, http.MethodPost, endpoint, bytes.NewReader(rawBody))
		if rErr != nil {
			return nil, rErr
		}
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Authorization", "Bearer "+eff.APIKey)
		return r, nil
	})
	if err != nil || status >= 400 {
		return "", fmt.Errorf("AI 协作者调用失败: %v", err)
	}
	var completion struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(rawResp, &completion); err != nil || len(completion.Choices) == 0 {
		return "", fmt.Errorf("AI 响应解析失败")
	}
	return strings.TrimSpace(completion.Choices[0].Message.Content), nil
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func truncateContent(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max]) + "\n...(内容过长已截断)"
}

func sanitizeSlugName(s string) string {
	repl := strings.NewReplacer("/", "_", "\\", "_", ":", "_", "*", "_", "?", "_", "\"", "", "<", "", ">", "", "|", "_")
	out := strings.TrimSpace(repl.Replace(s))
	if out == "" {
		return "chapter_" + uuid.NewString()[:4]
	}
	return out
}

func stripCodeFence(s string) string {
	s = strings.TrimSpace(s)
	if strings.HasPrefix(s, "```") {
		if idx := strings.Index(s, "\n"); idx >= 0 {
			s = s[idx+1:]
		}
		if end := strings.LastIndex(s, "```"); end >= 0 {
			s = s[:end]
		}
	}
	s = strings.TrimSpace(s)
	if first := strings.IndexByte(s, '{'); first >= 0 {
		if last := strings.LastIndexByte(s, '}'); last > first {
			return s[first : last+1]
		}
	}
	return s
}
