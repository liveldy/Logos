package teaching

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/runtimecfg"
	"logos-server/internal/social"
	"logos-server/internal/tools"
)

type Course struct {
	ID              string              `json:"id"`
	OwnerID         string              `json:"owner_id"`
	PeerUserID      string              `json:"peer_user_id"`
	Mode            string              `json:"mode"`       // ai_to_human | human_to_human
	RoleOwner       string              `json:"role_owner"` // teacher | student
	Title           string              `json:"title"`
	Subject         string              `json:"subject"`
	Goal            string              `json:"goal"`
	Level           string              `json:"level"`
	Status          string              `json:"status"`
	SyllabusSummary string              `json:"syllabus_summary"`
	LessonPlanMD    string              `json:"lesson_plan_md"`
	ProgressPct     float64             `json:"progress_pct"`
	Metadata        map[string]any      `json:"metadata,omitempty"`
	PeerUser        *social.UserProfile `json:"peer_user,omitempty"`
	OwnerUser       *social.UserProfile `json:"owner_user,omitempty"`
	LessonCount     int                 `json:"lesson_count,omitempty"`
	MasteredCount   int                 `json:"mastered_count,omitempty"`
	CreatedAt       string              `json:"created_at"`
	UpdatedAt       string              `json:"updated_at"`
}

type Lesson struct {
	ID          string  `json:"id"`
	CourseID    string  `json:"course_id"`
	SortOrder   int     `json:"sort_order"`
	Title       string  `json:"title"`
	Objectives  string  `json:"objectives"`
	OutlineMD   string  `json:"outline_md"`
	ExercisesMD string  `json:"exercises_md"`
	Status      string  `json:"status"` // pending | in_progress | mastered
	GraspScore  float64 `json:"grasp_score"`
	QuizDocID   string  `json:"quiz_doc_id"`
	QuizScore   float64 `json:"quiz_score"`
	UpdatedAt   string  `json:"updated_at"`
	CreatedAt   string  `json:"created_at"`
}

type Resource struct {
	ID             string `json:"id"`
	CourseID       string `json:"course_id"`
	UploaderID     string `json:"uploader_id"`
	Kind           string `json:"kind"` // kb_doc | kb_book | vault_file | share_item | quiz | diagram | note
	RefID          string `json:"ref_id"`
	Title          string `json:"title"`
	Summary        string `json:"summary"`
	URL            string `json:"url"`
	ContentPreview string `json:"content_preview"`
	CreatedAt      string `json:"created_at"`
}

type Message struct {
	ID         string         `json:"id"`
	CourseID   string         `json:"course_id"`
	LessonID   string         `json:"lesson_id"`
	ThreadType string         `json:"thread_type"`
	SenderID   string         `json:"sender_id"`
	SenderType string         `json:"sender_type"` // human | ai
	SenderName string         `json:"sender_name"`
	Role       string         `json:"role"` // teacher | student | ai_tutor | system
	Content    string         `json:"content"`
	Metadata   map[string]any `json:"metadata,omitempty"`
	CreatedAt  string         `json:"created_at"`
}

type CourseDetail struct {
	Course    Course       `json:"course"`
	Lessons   []Lesson     `json:"lessons"`
	Books     []CourseBook `json:"books"`
	Docs      []CourseDoc  `json:"docs"`
	Resources []Resource   `json:"resources"`
	Messages  []Message    `json:"messages"`
}

type CreateCourseInput struct {
	Title            string   `json:"title"`
	Subject          string   `json:"subject"`
	Goal             string   `json:"goal"`
	Level            string   `json:"level"`
	Mode             string   `json:"mode"`       // ai_to_human | human_to_human
	RoleOwner        string   `json:"role_owner"` // teacher | student
	PeerUserID       string   `json:"peer_user_id"`
	RefDocIDs        []string `json:"ref_doc_ids"`
	RefBookIDs       []string `json:"ref_book_ids"`
	LessonCount      int      `json:"lesson_count"`
	FocusNote        string   `json:"focus_note"`
	AutoGeneratePlan bool     `json:"auto_generate_plan"`
}

type coordSyncPending struct {
	uid     string
	lesson  string
	summary string
	llm     auth.ResolvedLLM
}

type Service struct {
	store              *db.Store
	kbMgr              *kb.Manager
	social             *social.Service
	agent              *ai.Assistant
	notify             func(evt string, users []string, data map[string]any)
	client             *http.Client
	allowArchivedTools func(uid string) bool
	llmResolver        func(uid string, ov *ai.LLMOverride) auth.ResolvedLLM
	runtimeCfg         *runtimecfg.Manager
	coordSyncMu        sync.Mutex
	coordSyncBusy      map[string]bool
	coordSyncPend      map[string]coordSyncPending
}

func NewService(store *db.Store, kbMgr *kb.Manager, soc *social.Service, notify func(evt string, users []string, data map[string]any)) *Service {
	return &Service{
		store:         store,
		kbMgr:         kbMgr,
		social:        soc,
		notify:        notify,
		client:        &http.Client{Timeout: 60 * time.Second},
		coordSyncBusy: map[string]bool{},
		coordSyncPend: map[string]coordSyncPending{},
	}
}

func (s *Service) SetAgent(a *ai.Assistant) {
	s.agent = a
}

func (s *Service) SetArchivePolicyResolver(fn func(uid string) bool) {
	s.allowArchivedTools = fn
}

func (s *Service) SetLLMResolver(fn func(uid string, ov *ai.LLMOverride) auth.ResolvedLLM) {
	s.llmResolver = fn
}

func (s *Service) SetRuntimeConfig(mgr *runtimecfg.Manager) {
	s.runtimeCfg = mgr
}

func (s *Service) isArchivedToolsAllowed(uid string) bool {
	return s != nil && s.allowArchivedTools != nil && s.allowArchivedTools(uid)
}

// isHumanCurriculumEditable returns true when uid is acting as the human teacher in human_to_human mode.
// In ai_to_human mode, syllabus, progress, lesson plan, and student evaluation are controlled by the AI tutor.
func isHumanCurriculumEditable(c *Course, uid string) bool {
	if c == nil || c.Mode != "human_to_human" {
		return false
	}
	return (c.OwnerID == uid && c.RoleOwner == "teacher") || (c.PeerUserID == uid && c.RoleOwner == "student")
}

func initialCourseMetadata(title, subject, level, goal string) map[string]any {
	return map[string]any{
		"ai_controlled": true,
		"student_performance": map[string]any{
			"overall_mastery":     0,
			"understanding_level": "developing",
			"pacing":              "steady",
			"attendance_streak":   0,
			"strengths":           []string{},
			"weaknesses":          []string{},
			"next_focus":          firstNonEmpty(goal, fmt.Sprintf("梳理《%s》核心概念与方法论", title)),
			"teacher_note":        fmt.Sprintf("已建档：%s（%s · %s），由 AI 导师统一规划节奏与评测。", title, subject, level),
			"quiz_history":        []any{},
			"updated_at":          time.Now().UTC().Format(time.RFC3339),
		},
	}
}

func validAccount(uid string) bool {
	uid = strings.TrimSpace(uid)
	return uid != "" && !strings.HasPrefix(uid, "client_")
}

func (s *Service) emitCourse(c *Course, action string) {
	if s.notify == nil || c == nil {
		return
	}
	targets := []string{c.OwnerID}
	if c.PeerUserID != "" && c.PeerUserID != c.OwnerID {
		targets = append(targets, c.PeerUserID)
	}
	s.notify("teaching_updated", targets, map[string]any{"course_id": c.ID, "action": action})
}

func (s *Service) loadAuthorizedCourse(uid, courseID string) (*Course, error) {
	if !validAccount(uid) {
		return nil, fmt.Errorf("请先登录云端账号")
	}
	var c Course
	var metaRaw string
	err := s.store.DB.QueryRow(`
		SELECT id, owner_id, peer_user_id, mode, role_owner, title, subject, goal, level, status,
		       syllabus_summary, lesson_plan_md, progress_pct, metadata_json, created_at, updated_at
		FROM teaching_courses WHERE id = ?
	`, courseID).Scan(
		&c.ID, &c.OwnerID, &c.PeerUserID, &c.Mode, &c.RoleOwner, &c.Title, &c.Subject, &c.Goal, &c.Level,
		&c.Status, &c.SyllabusSummary, &c.LessonPlanMD, &c.ProgressPct, &metaRaw, &c.CreatedAt, &c.UpdatedAt,
	)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("课程不存在")
	}
	if err != nil {
		return nil, err
	}
	if c.OwnerID != uid && c.PeerUserID != uid {
		return nil, fmt.Errorf("无权访问该课程")
	}
	c.Metadata = map[string]any{}
	if metaRaw != "" {
		_ = json.Unmarshal([]byte(metaRaw), &c.Metadata)
	}
	profs := s.social.GetUserProfiles([]string{c.OwnerID, c.PeerUserID})
	if u, ok := profs[c.OwnerID]; ok {
		c.OwnerUser = &u
	}
	if c.PeerUserID != "" {
		if p, ok := profs[c.PeerUserID]; ok {
			c.PeerUser = &p
		}
	}
	return &c, nil
}

func (s *Service) CreateCourse(uid string, in CreateCourseInput) (*CourseDetail, error) {
	if !validAccount(uid) {
		return nil, fmt.Errorf("请先登录后再创建教学课程")
	}
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, fmt.Errorf("课程标题不能为空")
	}
	mode := strings.ToLower(strings.TrimSpace(in.Mode))
	if mode != "human_to_human" {
		mode = "ai_to_human"
	}
	roleOwner := strings.ToLower(strings.TrimSpace(in.RoleOwner))
	if mode == "ai_to_human" {
		roleOwner = "student"
	} else if roleOwner != "teacher" {
		roleOwner = "student"
	}
	peerID := strings.TrimSpace(in.PeerUserID)
	if mode == "human_to_human" {
		if peerID == "" {
			return nil, fmt.Errorf("好友 1 对 1 教学需要指定对方好友")
		}
		if peerID == uid {
			return nil, fmt.Errorf("不能选择自己作为好友教学对象")
		}
		if !s.social.AreFriends(uid, peerID) {
			return nil, fmt.Errorf("对方还不是你的好友，请先在好友列表中通过用户 ID 添加")
		}
	}
	level := strings.TrimSpace(in.Level)
	if level == "" {
		level = "进阶"
	}
	subject := strings.TrimSpace(in.Subject)
	if subject == "" {
		subject = "综合专题"
	}
	goal := strings.TrimSpace(in.Goal)
	now := time.Now().UTC().Format(time.RFC3339)

	lessonCountMode := "fixed"
	lessonCount := in.LessonCount
	if mode == "ai_to_human" && lessonCount <= 0 {
		lessonCountMode = "auto"
		lessonCount = 0
	} else {
		if lessonCount < 1 {
			lessonCount = 3
		} else if lessonCount > 16 {
			lessonCount = 16
		}
	}
	focusNote := strings.TrimSpace(in.FocusNote)

	initMeta := initialCourseMetadata(title, subject, level, goal)
	if mode == "human_to_human" {
		initMeta["ai_controlled"] = false
	}
	initMeta["course_config"] = map[string]any{
		"lesson_count":      lessonCount,
		"lesson_count_mode": lessonCountMode,
		"focus_note":        focusNote,
		"ref_doc_ids":       in.RefDocIDs,
		"ref_book_ids":      in.RefBookIDs,
	}
	initMetaRaw, _ := json.Marshal(initMeta)

	// Pre-resolve active knowledge base reference docs & books cleanly outside SQLite tx
	var seedResources []Resource
	if s.kbMgr != nil {
		allowArchived := s.isArchivedToolsAllowed(uid)
		for _, did := range in.RefDocIDs {
			did = strings.TrimSpace(did)
			if did == "" {
				continue
			}
			doc, dErr := s.kbMgr.GetDocForWithPolicy(uid, did, allowArchived)
			if dErr != nil {
				if dErr == kb.ErrArchived {
					return nil, dErr
				}
				continue
			}
			if doc != nil {
				seedResources = append(seedResources, Resource{
					ID:             uuid.NewString(),
					UploaderID:     uid,
					Kind:           "kb_doc",
					RefID:          doc.ID,
					Title:          doc.Title,
					Summary:        "创建课程时关联的知识库参考文档",
					ContentPreview: truncateRunes(doc.Content, 800),
				})
			}
		}
		for _, bid := range in.RefBookIDs {
			bid = strings.TrimSpace(bid)
			if bid == "" {
				continue
			}
			bk, docs, bErr := s.kbMgr.GetBookDocsOrderedWithPolicy(uid, bid, allowArchived)
			if bErr != nil {
				if bErr == kb.ErrArchived {
					return nil, bErr
				}
				continue
			}
			if bk != nil {
				seedResources = append(seedResources, Resource{
					ID:         uuid.NewString(),
					UploaderID: uid,
					Kind:       "kb_book",
					RefID:      bk.ID,
					Title:      bk.Title,
					Summary:    fmt.Sprintf("创建课程时关联的知识库参考书籍 · 共 %d 章 · %s", len(docs), bk.Description),
				})
			}
		}
	}

	planDesc := fmt.Sprintf("规划 %d 讲", lessonCount)
	planBullet := fmt.Sprintf("%d 讲", lessonCount)
	if lessonCountMode == "auto" {
		planDesc = "AI 自动规划课时"
		planBullet = "由 AI 导师自主规划最合适课时"
	}

	c := &Course{
		ID:              uuid.NewString(),
		OwnerID:         uid,
		PeerUserID:      peerID,
		Mode:            mode,
		RoleOwner:       roleOwner,
		Title:           title,
		Subject:         subject,
		Goal:            goal,
		Level:           level,
		Status:          "active",
		SyllabusSummary: fmt.Sprintf("1 对 1 教学课程《%s》（%s · %s · %s）", title, subject, level, planDesc),
		LessonPlanMD:    fmt.Sprintf("# 《%s》教学方案\n\n- **教学模式**：%s\n- **学科/方向**：%s\n- **目标程度**：%s\n- **规划课时**：%s\n- **核心目标**：%s\n%s\n> 可在课堂对话中让 AI 导师为您动态编排与微调章节进度及随堂测验。", title, modeLabel(mode), subject, level, planBullet, firstNonEmpty(goal, "系统掌握核心概念并完成实战巩固"), func() string { if focusNote != "" { return fmt.Sprintf("- **补充要求**：%s\n", focusNote) }; return "" }()),
		ProgressPct:     0,
		Metadata:        initMeta,
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	tx, err := s.store.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.Exec(`
		INSERT INTO teaching_courses (id, owner_id, peer_user_id, mode, role_owner, title, subject, goal, level, status, syllabus_summary, lesson_plan_md, progress_pct, metadata_json, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
	`, c.ID, c.OwnerID, c.PeerUserID, c.Mode, c.RoleOwner, c.Title, c.Subject, c.Goal, c.Level, c.Status, c.SyllabusSummary, c.LessonPlanMD, string(initMetaRaw), now, now); err != nil {
		return nil, err
	}

	starters := []struct {
		Title string
		Obj   string
		Out   string
	}{
		{"第 1 讲 · 核心脉络与概念建立", "梳理整体框架、核心术语与前置知识诊断", "- 概念图谱导入\n- 常见误区辨析\n- 起步诊断问答"},
		{"第 2 讲 · 核心方法与典型拆解", "精讲关键方法论并通过例题完成思路迁移", "- 步骤拆解演示\n- 重点难点追问\n- 互动演练"},
		{"第 3 讲 · 实战评测与复盘巩固", "通过随堂测验检查掌握度并补齐薄弱环节", "- 综合应用演练\n- 测验评估生成\n- 课后复盘清单"},
	}
	if lessonCountMode == "auto" {
		if _, err := tx.Exec(`
			INSERT INTO teaching_lessons (id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at)
			VALUES (?, ?, 1, ?, ?, ?, '', 'in_progress', 0, '', 0, ?, ?)
		`, uuid.NewString(), c.ID, "第 1 讲 · 导入评估与 AI 课程编排", "待 AI 导师结合课程目标与参考资料自动规划分讲大纲", "- 目标与基础摸底\n- 自动生成分讲体系\n- 首讲概念导学", now, now); err != nil {
			return nil, err
		}
	} else {
		for idx := 0; idx < lessonCount; idx++ {
			var lTitle, lObj, lOut string
			if idx < len(starters) {
				lTitle, lObj, lOut = starters[idx].Title, starters[idx].Obj, starters[idx].Out
			} else {
				lTitle = fmt.Sprintf("第 %d 讲 · 专题深化与进阶拓展", idx+1)
				lObj = "围绕参考资料与目标完成专题拓展训练"
				lOut = "- 核心重难点深化\n- 典型综合案例\n- 阶段自测巩固"
			}
			if _, err := tx.Exec(`
				INSERT INTO teaching_lessons (id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at)
				VALUES (?, ?, ?, ?, ?, ?, '', ?, 0, '', 0, ?, ?)
			`, uuid.NewString(), c.ID, idx+1, lTitle, lObj, lOut, condStatus(idx == 0), now, now); err != nil {
				return nil, err
			}
		}
	}

	for _, sr := range seedResources {
		if _, err := tx.Exec(`
			INSERT INTO teaching_resources (id, course_id, uploader_id, kind, ref_id, title, summary, url, content_preview, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, sr.ID, c.ID, sr.UploaderID, sr.Kind, sr.RefID, sr.Title, sr.Summary, sr.URL, sr.ContentPreview, now); err != nil {
			return nil, err
		}
	}

	welcome := fmt.Sprintf("课程《%s》已就绪。当前模式：**%s**。此对话为「总控规划智能体」，负责统筹教学大纲与整体进度；点击左侧讲次可随时与「分讲授课子智能体」开展专项学习。", c.Title, modeLabel(c.Mode))
	if _, err := tx.Exec(`
		INSERT INTO teaching_messages (id, course_id, lesson_id, thread_type, sender_id, sender_type, sender_name, role, content, metadata_json, created_at)
		VALUES (?, ?, '', 'coordinator', 'system', 'ai', '总控规划系统', 'system', ?, '{}', ?)
	`, uuid.NewString(), c.ID, welcome, now); err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	_ = s.syncCourseStructuredLibrary(c.ID, true)
	det, err := s.GetCourseDetail(uid, c.ID)
	if err != nil {
		return nil, err
	}
	s.emitCourse(c, "course_created")
	return det, nil
}

func modeLabel(m string) string {
	if m == "human_to_human" {
		return "好友 1 对 1 教学（含 AI 助教）"
	}
	return "AI 1 对 1 专属教师"
}

func condStatus(first bool) string {
	if first {
		return "in_progress"
	}
	return "pending"
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func (s *Service) ListCourses(uid string) ([]Course, error) {
	if !validAccount(uid) {
		return []Course{}, nil
	}
	rows, err := s.store.DB.Query(`
		SELECT c.id, c.owner_id, c.peer_user_id, c.mode, c.role_owner, c.title, c.subject, c.goal, c.level, c.status,
		       c.syllabus_summary, c.lesson_plan_md, c.progress_pct, c.metadata_json, c.created_at, c.updated_at,
		       (SELECT COUNT(*) FROM teaching_lessons l WHERE l.course_id = c.id) AS lesson_count,
		       COALESCE((SELECT SUM(CASE WHEN l.status = 'mastered' THEN 1 ELSE 0 END) FROM teaching_lessons l WHERE l.course_id = c.id), 0) AS mastered_count
		FROM teaching_courses c
		WHERE c.owner_id = ? OR c.peer_user_id = ?
		ORDER BY c.updated_at DESC
	`, uid, uid)
	if err != nil {
		return nil, err
	}

	var list []Course
	var userIDs []string
	for rows.Next() {
		var c Course
		var metaRaw string
		if rows.Scan(
			&c.ID, &c.OwnerID, &c.PeerUserID, &c.Mode, &c.RoleOwner, &c.Title, &c.Subject, &c.Goal, &c.Level,
			&c.Status, &c.SyllabusSummary, &c.LessonPlanMD, &c.ProgressPct, &metaRaw, &c.CreatedAt, &c.UpdatedAt,
			&c.LessonCount, &c.MasteredCount,
		) == nil {
			c.Metadata = map[string]any{}
			if metaRaw != "" {
				_ = json.Unmarshal([]byte(metaRaw), &c.Metadata)
			}
			userIDs = append(userIDs, c.OwnerID, c.PeerUserID)
			list = append(list, c)
		}
	}
	_ = rows.Close()

	profs := s.social.GetUserProfiles(userIDs)
	for i := range list {
		if u, ok := profs[list[i].OwnerID]; ok {
			cp := u
			list[i].OwnerUser = &cp
		}
		if list[i].PeerUserID != "" {
			if p, ok := profs[list[i].PeerUserID]; ok {
				cp := p
				list[i].PeerUser = &cp
			}
		}
	}
	if list == nil {
		list = []Course{}
	}
	return list, nil
}

func (s *Service) GetCourseDetail(uid, courseID string) (*CourseDetail, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, err
	}
	s.normalizeCourseLessonTitles(courseID)

	lessons := make([]Lesson, 0)
	lRows, lErr := s.store.DB.Query(`
		SELECT id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at
		FROM teaching_lessons WHERE course_id = ? ORDER BY sort_order ASC, created_at ASC
	`, courseID)
	if lErr == nil {
		for lRows.Next() {
			var l Lesson
			if lRows.Scan(&l.ID, &l.CourseID, &l.SortOrder, &l.Title, &l.Objectives, &l.OutlineMD, &l.ExercisesMD, &l.Status, &l.GraspScore, &l.QuizDocID, &l.QuizScore, &l.UpdatedAt, &l.CreatedAt) == nil {
				lessons = append(lessons, l)
			}
		}
		_ = lRows.Close()
	}

	var rawResources []Resource
	rRows, rErr := s.store.DB.Query(`
		SELECT id, course_id, uploader_id, kind, ref_id, title, summary, url, content_preview, created_at
		FROM teaching_resources WHERE course_id = ? ORDER BY created_at DESC
	`, courseID)
	if rErr == nil {
		for rRows.Next() {
			var r Resource
			if rRows.Scan(&r.ID, &r.CourseID, &r.UploaderID, &r.Kind, &r.RefID, &r.Title, &r.Summary, &r.URL, &r.ContentPreview, &r.CreatedAt) == nil {
				rawResources = append(rawResources, r)
			}
		}
		_ = rRows.Close()
	}
	resources := make([]Resource, 0, len(rawResources))
	if len(rawResources) > 0 {
		// Filter archived KB references only after rRows releases the single SQLite pool connection.
		allowArchived := s.isArchivedToolsAllowed(c.OwnerID)
		for _, r := range rawResources {
			if s.kbMgr != nil && r.RefID != "" {
				if r.Kind == "kb_doc" {
					if _, dErr := s.kbMgr.GetDocForWithPolicy(c.OwnerID, r.RefID, allowArchived); dErr == kb.ErrArchived {
						continue
					}
				} else if r.Kind == "kb_book" {
					if _, bErr := s.kbMgr.GetBookForWithPolicy(c.OwnerID, r.RefID, allowArchived); bErr == kb.ErrArchived {
						continue
					}
				}
			}
			resources = append(resources, r)
		}
	}

	messages := make([]Message, 0)
	mRows, mErr := s.store.DB.Query(`
		SELECT id, course_id, lesson_id,
			COALESCE(NULLIF(thread_type, ''), CASE WHEN lesson_id = '' THEN 'coordinator' ELSE 'lesson' END),
			sender_id, sender_type, sender_name, role, content, metadata_json, created_at
		FROM teaching_messages WHERE course_id = ? ORDER BY created_at ASC
	`, courseID)
	if mErr == nil {
		for mRows.Next() {
			var m Message
			var mRaw string
			if mRows.Scan(&m.ID, &m.CourseID, &m.LessonID, &m.ThreadType, &m.SenderID, &m.SenderType, &m.SenderName, &m.Role, &m.Content, &mRaw, &m.CreatedAt) == nil {
				m.Metadata = map[string]any{}
				if mRaw != "" {
					_ = json.Unmarshal([]byte(mRaw), &m.Metadata)
				}
				messages = append(messages, m)
			}
		}
		_ = mRows.Close()
	}

	books, _ := s.listCourseBooksNoLock(courseID)
	if len(books) == 0 {
		_ = s.syncCourseStructuredLibrary(courseID, true)
		books, _ = s.listCourseBooksNoLock(courseID)
	}
	docs, _ := s.listCourseDocsNoLock(courseID)
	if books == nil {
		books = []CourseBook{}
	}
	if docs == nil {
		docs = []CourseDoc{}
	}

	mastered := 0
	for _, l := range lessons {
		if l.Status == "mastered" {
			mastered++
		}
	}
	c.LessonCount = len(lessons)
	c.MasteredCount = mastered
	return &CourseDetail{Course: *c, Lessons: lessons, Books: books, Docs: docs, Resources: resources, Messages: messages}, nil
}

func (s *Service) UpdateCourse(uid, courseID string, title, subject, goal, level, status, syllabusSummary, lessonPlanMD *string) (*Course, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, err
	}
	s.normalizeCourseLessonTitles(courseID)
	if !isHumanCurriculumEditable(c, uid) {
		mutatingControlled := (status != nil && *status != c.Status) ||
			(syllabusSummary != nil && strings.TrimSpace(*syllabusSummary) != c.SyllabusSummary) ||
			(lessonPlanMD != nil && *lessonPlanMD != c.LessonPlanMD)
		if mutatingControlled {
			if c.Mode == "ai_to_human" {
				return nil, fmt.Errorf("AI 教学模式下，课程进度、大纲与教学方案由 AI 导师统一掌控，请在课堂对话中向 AI 导师沟通调整")
			}
			return nil, fmt.Errorf("仅授课老师可修改课程大纲、进度与教学方案，请向老师提出调整建议")
		}
	}
	if title != nil && strings.TrimSpace(*title) != "" {
		c.Title = strings.TrimSpace(*title)
	}
	if subject != nil {
		c.Subject = strings.TrimSpace(*subject)
	}
	if goal != nil {
		c.Goal = strings.TrimSpace(*goal)
	}
	if level != nil && strings.TrimSpace(*level) != "" {
		c.Level = strings.TrimSpace(*level)
	}
	if status != nil && (*status == "active" || *status == "completed" || *status == "archived") {
		c.Status = *status
	}
	if syllabusSummary != nil {
		c.SyllabusSummary = strings.TrimSpace(*syllabusSummary)
	}
	if lessonPlanMD != nil {
		c.LessonPlanMD = *lessonPlanMD
	}
	c.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	if _, err := s.store.DB.Exec(`
		UPDATE teaching_courses SET title = ?, subject = ?, goal = ?, level = ?, status = ?, syllabus_summary = ?, lesson_plan_md = ?, updated_at = ? WHERE id = ?
	`, c.Title, c.Subject, c.Goal, c.Level, c.Status, c.SyllabusSummary, c.LessonPlanMD, c.UpdatedAt, c.ID); err != nil {
		return nil, err
	}
	s.emitCourse(c, "course_updated")
	return c, nil
}

func (s *Service) DeleteCourse(uid, courseID string) error {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return err
	}
	if c.OwnerID != uid {
		return fmt.Errorf("仅课程创建者可删除课程")
	}
	tx, err := s.store.DB.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	_, _ = tx.Exec(`DELETE FROM teaching_messages WHERE course_id = ?`, courseID)
	_, _ = tx.Exec(`DELETE FROM teaching_docs WHERE course_id = ?`, courseID)
	_, _ = tx.Exec(`DELETE FROM teaching_books WHERE course_id = ?`, courseID)
	_, _ = tx.Exec(`DELETE FROM teaching_resources WHERE course_id = ?`, courseID)
	_, _ = tx.Exec(`DELETE FROM teaching_lessons WHERE course_id = ?`, courseID)
	_, _ = tx.Exec(`DELETE FROM teaching_courses WHERE id = ?`, courseID)
	if err := tx.Commit(); err != nil {
		return err
	}
	s.emitCourse(c, "course_deleted")
	return nil
}

func (s *Service) recomputeProgress(courseID string) float64 {
	var total int
	var sumScore float64
	rows, err := s.store.DB.Query(`SELECT status FROM teaching_lessons WHERE course_id = ?`, courseID)
	if err != nil {
		return 0
	}
	for rows.Next() {
		var st string
		if rows.Scan(&st) == nil {
			total++
			switch st {
			case "mastered":
				sumScore += 100
			case "in_progress":
				sumScore += 50
			}
		}
	}
	_ = rows.Close()
	pct := 0.0
	if total > 0 {
		pct = float64(int(sumScore/float64(total)*10+0.5)) / 10.0
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, _ = s.store.DB.Exec(`UPDATE teaching_courses SET progress_pct = ?, updated_at = ? WHERE id = ?`, pct, now, courseID)
	return pct
}

func (s *Service) UpsertLesson(uid, courseID string, in Lesson) (*Lesson, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, err
	}
	s.normalizeCourseLessonTitles(courseID)
	if !isHumanCurriculumEditable(c, uid) {
		if c.Mode == "ai_to_human" {
			return nil, fmt.Errorf("AI 教学模式下，课时内容、掌握度与状态由 AI 导师掌控，请与 AI 导师交流提出调整需求")
		}
		return nil, fmt.Errorf("仅授课老师可直接修改课时安排与进度状态")
	}
	return s.upsertLessonInternal(c, in)
}

func deriveLessonTitle(sortOrder int, rawTitle, outlineMD, objectives string) string {
	if t := strings.TrimSpace(rawTitle); t != "" {
		return truncateRunes(t, 80)
	}
	for _, line := range strings.Split(strings.ReplaceAll(outlineMD, "\r\n", "\n"), "\n") {
		clean := strings.TrimSpace(line)
		clean = strings.TrimLeft(clean, "#*-•> \t")
		clean = strings.TrimSpace(clean)
		if clean == "" {
			continue
		}
		clean = strings.ReplaceAll(clean, "**", "")
		clean = strings.TrimSpace(clean)
		if clean != "" {
			return truncateRunes(clean, 80)
		}
	}
	for _, line := range strings.Split(strings.ReplaceAll(objectives, "\r\n", "\n"), "\n") {
		clean := strings.TrimSpace(strings.TrimLeft(line, "#*-•>1234567890.、)） \t"))
		if clean != "" {
			return truncateRunes(clean, 72)
		}
	}
	if sortOrder > 0 {
		return fmt.Sprintf("第 %d 讲", sortOrder)
	}
	return "未命名讲次"
}

func (s *Service) normalizeCourseLessonTitles(courseID string) {
	type blankRow struct {
		id         string
		sortOrder  int
		outlineMD  string
		objectives string
	}
	rows, err := s.store.DB.Query(`
		SELECT id, sort_order, outline_md, objectives
		FROM teaching_lessons
		WHERE course_id = ? AND TRIM(title) = ''
		ORDER BY sort_order ASC, created_at ASC
	`, courseID)
	if err != nil {
		return
	}
	var fixes []blankRow
	for rows.Next() {
		var r blankRow
		if rows.Scan(&r.id, &r.sortOrder, &r.outlineMD, &r.objectives) == nil {
			fixes = append(fixes, r)
		}
	}
	_ = rows.Close()
	if len(fixes) == 0 {
		return
	}
	now := time.Now().UTC().Format(time.RFC3339)
	for _, fx := range fixes {
		derived := deriveLessonTitle(fx.sortOrder, "", fx.outlineMD, fx.objectives)
		_, _ = s.store.DB.Exec(`UPDATE teaching_lessons SET title = ?, updated_at = ? WHERE id = ? AND TRIM(title) = ''`, derived, now, fx.id)
	}
}

func (s *Service) upsertLessonInternal(c *Course, in Lesson) (*Lesson, error) {
	courseID := c.ID
	if in.ID == "" && in.SortOrder <= 0 {
		var maxOrd int
		_ = s.store.DB.QueryRow(`SELECT COALESCE(MAX(sort_order), 0) FROM teaching_lessons WHERE course_id = ?`, courseID).Scan(&maxOrd)
		in.SortOrder = maxOrd + 1
	}
	title := deriveLessonTitle(in.SortOrder, in.Title, in.OutlineMD, in.Objectives)
	if strings.TrimSpace(title) == "" {
		return nil, fmt.Errorf("课时标题不能为空")
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if in.Status != "pending" && in.Status != "in_progress" && in.Status != "mastered" {
		in.Status = "pending"
	}
	if in.ID == "" {
		if in.SortOrder <= 0 {
			var maxOrd int
			_ = s.store.DB.QueryRow(`SELECT COALESCE(MAX(sort_order), 0) FROM teaching_lessons WHERE course_id = ?`, courseID).Scan(&maxOrd)
			in.SortOrder = maxOrd + 1
		}
		l := Lesson{
			ID:          uuid.NewString(),
			CourseID:    courseID,
			SortOrder:   in.SortOrder,
			Title:       title,
			Objectives:  strings.TrimSpace(in.Objectives),
			OutlineMD:   in.OutlineMD,
			ExercisesMD: in.ExercisesMD,
			Status:      in.Status,
			GraspScore:  in.GraspScore,
			QuizDocID:   strings.TrimSpace(in.QuizDocID),
			QuizScore:   in.QuizScore,
			UpdatedAt:   now,
			CreatedAt:   now,
		}
		if _, err := s.store.DB.Exec(`
			INSERT INTO teaching_lessons (id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, l.ID, l.CourseID, l.SortOrder, l.Title, l.Objectives, l.OutlineMD, l.ExercisesMD, l.Status, l.GraspScore, l.QuizDocID, l.QuizScore, now, now); err != nil {
			return nil, err
		}
		s.recomputeProgress(courseID)
		_ = s.syncCourseStructuredLibrary(courseID, true)
		s.emitCourse(c, "lesson_updated")
		return &l, nil
	}

	if _, err := s.store.DB.Exec(`
		UPDATE teaching_lessons
		SET title = ?, objectives = ?, outline_md = ?, exercises_md = ?, status = ?, grasp_score = ?, quiz_doc_id = ?, quiz_score = ?, sort_order = COALESCE(NULLIF(?, 0), sort_order), updated_at = ?
		WHERE id = ? AND course_id = ?
	`, title, strings.TrimSpace(in.Objectives), in.OutlineMD, in.ExercisesMD, in.Status, in.GraspScore, strings.TrimSpace(in.QuizDocID), in.QuizScore, in.SortOrder, now, in.ID, courseID); err != nil {
		return nil, err
	}
	s.recomputeProgress(courseID)
	_ = s.syncCourseStructuredLibrary(courseID, true)
	s.emitCourse(c, "lesson_updated")
	var out Lesson
	_ = s.store.DB.QueryRow(`
		SELECT id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at
		FROM teaching_lessons WHERE id = ?
	`, in.ID).Scan(&out.ID, &out.CourseID, &out.SortOrder, &out.Title, &out.Objectives, &out.OutlineMD, &out.ExercisesMD, &out.Status, &out.GraspScore, &out.QuizDocID, &out.QuizScore, &out.UpdatedAt, &out.CreatedAt)
	return &out, nil
}

func (s *Service) DeleteLesson(uid, courseID, lessonID string) error {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return err
	}
	if !isHumanCurriculumEditable(c, uid) {
		if c.Mode == "ai_to_human" {
			return fmt.Errorf("AI 教学模式下，大纲课时由 AI 导师掌控，请与 AI 导师沟通删减或重组课时")
		}
		return fmt.Errorf("仅授课老师可删除大纲课时")
	}
	if _, err := s.store.DB.Exec(`DELETE FROM teaching_lessons WHERE id = ? AND course_id = ?`, lessonID, courseID); err != nil {
		return err
	}
	s.recomputeProgress(courseID)
	s.emitCourse(c, "lesson_deleted")
	return nil
}

func (s *Service) AddResource(uid, courseID string, in Resource) (*Resource, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, err
	}
	s.normalizeCourseLessonTitles(courseID)
	kind := strings.TrimSpace(in.Kind)
	if kind == "" {
		kind = "note"
	}
	title := strings.TrimSpace(in.Title)
	summary := strings.TrimSpace(in.Summary)
	preview := strings.TrimSpace(in.ContentPreview)
	if kind == "kb_doc" && in.RefID != "" && s.kbMgr != nil {
		doc, dErr := s.kbMgr.GetDocForWithPolicy(uid, in.RefID, s.isArchivedToolsAllowed(uid))
		if dErr != nil {
			return nil, dErr
		}
		if doc != nil {
			if title == "" {
				title = doc.Title
			}
			if preview == "" {
				r := []rune(doc.Content)
				if len(r) > 600 {
					preview = string(r[:600]) + "..."
				} else {
					preview = doc.Content
				}
			}
		}
	} else if kind == "kb_book" && in.RefID != "" && s.kbMgr != nil {
		bk, docs, bErr := s.kbMgr.GetActiveBookDocsOrdered(uid, in.RefID)
		if bErr != nil {
			return nil, bErr
		}
		if bk != nil {
			if title == "" {
				title = bk.Title
			}
			if summary == "" {
				summary = fmt.Sprintf("书籍 · 共 %d 章 · %s", len(docs), bk.Description)
			}
		}
	}
	if title == "" {
		return nil, fmt.Errorf("教学资源名称不能为空")
	}
	now := time.Now().UTC().Format(time.RFC3339)
	res := &Resource{
		ID:             uuid.NewString(),
		CourseID:       courseID,
		UploaderID:     uid,
		Kind:           kind,
		RefID:          strings.TrimSpace(in.RefID),
		Title:          title,
		Summary:        summary,
		URL:            strings.TrimSpace(in.URL),
		ContentPreview: preview,
		CreatedAt:      now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO teaching_resources (id, course_id, uploader_id, kind, ref_id, title, summary, url, content_preview, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, res.ID, res.CourseID, res.UploaderID, res.Kind, res.RefID, res.Title, res.Summary, res.URL, res.ContentPreview, now); err != nil {
		return nil, err
	}
	_, _ = s.store.DB.Exec(`UPDATE teaching_courses SET updated_at = ? WHERE id = ?`, now, courseID)
	s.emitCourse(c, "resource_added")
	return res, nil
}

func (s *Service) DeleteResource(uid, courseID, resID string) error {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return err
	}
	if _, err := s.store.DB.Exec(`DELETE FROM teaching_resources WHERE id = ? AND course_id = ?`, resID, courseID); err != nil {
		return err
	}
	s.emitCourse(c, "resource_deleted")
	return nil
}

func (s *Service) PostMessage(uid, courseID, lessonID, content string) (*Message, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, err
	}
	s.normalizeCourseLessonTitles(courseID)
	content = strings.TrimSpace(content)
	if content == "" {
		return nil, fmt.Errorf("消息内容不能为空")
	}
	profs := s.social.GetUserProfiles([]string{uid})
	senderName := uid
	if u, ok := profs[uid]; ok {
		senderName = u.DisplayName
	}
	role := "student"
	if c.OwnerID == uid && c.RoleOwner == "teacher" {
		role = "teacher"
	} else if c.PeerUserID == uid && c.RoleOwner == "student" && c.Mode == "human_to_human" {
		role = "teacher"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	cleanLessonID := strings.TrimSpace(lessonID)
	threadType := "lesson"
	if cleanLessonID == "" {
		threadType = "coordinator"
	}
	m := &Message{
		ID:         uuid.NewString(),
		CourseID:   courseID,
		LessonID:   cleanLessonID,
		ThreadType: threadType,
		SenderID:   uid,
		SenderType: "human",
		SenderName: senderName,
		Role:       role,
		Content:    content,
		Metadata:   map[string]any{},
		CreatedAt:  now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO teaching_messages (id, course_id, lesson_id, thread_type, sender_id, sender_type, sender_name, role, content, metadata_json, created_at)
		VALUES (?, ?, ?, ?, ?, 'human', ?, ?, ?, '{}', ?)
	`, m.ID, m.CourseID, m.LessonID, m.ThreadType, m.SenderID, m.SenderName, m.Role, m.Content, now); err != nil {
		return nil, err
	}
	_, _ = s.store.DB.Exec(`UPDATE teaching_courses SET updated_at = ? WHERE id = ?`, now, courseID)
	s.emitCourse(c, "message_posted")
	return m, nil
}

func (s *Service) callCourseLLM(ctx context.Context, eff auth.ResolvedLLM, sysPrompt, userPrompt string, maxTokens int) (string, error) {
	if strings.TrimSpace(eff.BaseURL) == "" || strings.TrimSpace(eff.APIKey) == "" {
		return "", fmt.Errorf("当前账号尚未配置可用的 AI 模型 API Key")
	}
	body := map[string]any{
		"model": eff.Model,
		"messages": []map[string]string{
			{"role": "system", "content": sysPrompt},
			{"role": "user", "content": userPrompt},
		},
		"temperature": 0.4,
	}
	if maxTokens > 0 {
		body["max_tokens"] = maxTokens
	}
	status, rawResp, err := tools.DoLLMChatJSON(ctx, s.client, eff.BaseURL, eff.APIKey, eff.ThinkingLevel, 4<<20, body)
	if err != nil || status >= 400 {
		return "", fmt.Errorf("AI 教学模型调用失败: %v", err)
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

func (s *Service) GeneratePlanWithAI(ctx context.Context, uid, courseID string, eff auth.ResolvedLLM, focusNote string) (*CourseDetail, error) {
	detail, err := s.GetCourseDetail(uid, courseID)
	if err != nil {
		return nil, err
	}
	c := detail.Course
	var resSummary strings.Builder
	for i, r := range detail.Resources {
		if i >= 6 {
			break
		}
		resSummary.WriteString(fmt.Sprintf("- [%s] %s: %s\n", r.Kind, r.Title, r.Summary))
	}

	sysPrompt := `你是资深 1 对 1 个性化教学设计师。请为给定课程制定严谨、循序渐进的教学大纲、授课方案与分课时教案。
严格返回 JSON 对象（不要额外解释）：
{
  "syllabus_summary": "一句话教学大纲总览",
  "lesson_plan_md": "完整的 Markdown 教学方案（含阶段划分、学情诊断策略、时间分配、考核指标）",
  "lessons": [
    {
      "title": "第 1 讲 · ...",
      "objectives": "本讲学习目标",
      "outline_md": "Markdown 授课提纲（含核心概念、例子、问答要点）",
      "exercises_md": "随堂思考题或练习任务"
    }
  ]
}`
	userPrompt := fmt.Sprintf("课程名称：%s\n学科领域：%s\n当前基础/级别：%s\n学习目标：%s\n教学模式：%s\n已有教学资源：\n%s\n补充要求：%s",
		c.Title, c.Subject, c.Level, c.Goal, modeLabel(c.Mode), firstNonEmpty(resSummary.String(), "暂无绑定资料"), firstNonEmpty(focusNote, "请生成 5 讲清晰递进的大纲"))

	raw, err := s.callCourseLLM(ctx, eff, sysPrompt, userPrompt, 3200)
	if err != nil {
		return nil, err
	}
	clean := trimJSONCodeFence(raw)
	var parsed struct {
		SyllabusSummary string `json:"syllabus_summary"`
		LessonPlanMD    string `json:"lesson_plan_md"`
		Lessons         []struct {
			Title       string `json:"title"`
			Objectives  string `json:"objectives"`
			OutlineMD   string `json:"outline_md"`
			ExercisesMD string `json:"exercises_md"`
		} `json:"lessons"`
	}
	if err := json.Unmarshal([]byte(clean), &parsed); err != nil || len(parsed.Lessons) == 0 {
		return nil, fmt.Errorf("AI 生成的大纲结构不完整，请重试")
	}

	now := time.Now().UTC().Format(time.RFC3339)
	tx, err := s.store.DB.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	_, _ = tx.Exec(`UPDATE teaching_courses SET syllabus_summary = ?, lesson_plan_md = ?, updated_at = ? WHERE id = ?`,
		firstNonEmpty(parsed.SyllabusSummary, c.SyllabusSummary), firstNonEmpty(parsed.LessonPlanMD, c.LessonPlanMD), now, c.ID)
	_, _ = tx.Exec(`DELETE FROM teaching_lessons WHERE course_id = ?`, c.ID)
	for i, l := range parsed.Lessons {
		st := "pending"
		if i == 0 {
			st = "in_progress"
		}
		if _, err := tx.Exec(`
			INSERT INTO teaching_lessons (id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, '', 0, ?, ?)
		`, uuid.NewString(), c.ID, i+1, l.Title, l.Objectives, l.OutlineMD, l.ExercisesMD, st, now, now); err != nil {
			return nil, err
		}
	}
	_, _ = tx.Exec(`
		INSERT INTO teaching_messages (id, course_id, lesson_id, thread_type, sender_id, sender_type, sender_name, role, content, metadata_json, created_at)
		VALUES (?, ?, '', 'coordinator', 'ai_tutor', 'ai', '总控规划智能体', 'ai_tutor', ?, '{"kind":"plan_generated"}', ?)
	`, uuid.NewString(), c.ID, fmt.Sprintf("已为《%s》生成 **%d 讲** 专属教学大纲、授课方案与课程内分讲讲义书籍！总控对话负责全局编排与各讲学情汇总；点击左侧任意课时即可进入「分讲授课子智能体」对话。", c.Title, len(parsed.Lessons)), now)

	if err := tx.Commit(); err != nil {
		return nil, err
	}
	s.recomputeProgress(c.ID)
	_ = s.syncCourseStructuredLibrary(c.ID, true)
	s.emitCourse(&c, "plan_generated")
	return s.GetCourseDetail(uid, c.ID)
}

func (s *Service) InvokeAITutor(ctx context.Context, uid, courseID string, eff auth.ResolvedLLM, action, lessonID, prompt string) (*Message, *CourseDoc, error) {
	detail, err := s.GetCourseDetail(uid, courseID)
	if err != nil {
		return nil, nil, err
	}
	c := detail.Course
	var activeLesson *Lesson
	if strings.TrimSpace(lessonID) != "" {
		for i := range detail.Lessons {
			if detail.Lessons[i].ID == lessonID {
				activeLesson = &detail.Lessons[i]
				break
			}
		}
	}

	if prompt != "" && action != "generate_quiz" {
		_, _ = s.PostMessage(uid, courseID, lessonID, prompt)
	}

	var history strings.Builder
	var scopedMsgs []Message
	for _, m := range detail.Messages {
		if activeLesson != nil {
			if m.LessonID == activeLesson.ID {
				scopedMsgs = append(scopedMsgs, m)
			}
		} else if m.ThreadType == "coordinator" || m.LessonID == "" {
			scopedMsgs = append(scopedMsgs, m)
		}
	}
	start := 0
	if len(scopedMsgs) > 10 {
		start = len(scopedMsgs) - 10
	}
	for _, m := range scopedMsgs[start:] {
		history.WriteString(fmt.Sprintf("[%s (%s)]: %s\n", m.SenderName, m.Role, m.Content))
	}

	var lessonCtx string
	if activeLesson != nil {
		lessonCtx = fmt.Sprintf("当前课时：%s\n学习目标：%s\n提纲：\n%s\n练习：\n%s", activeLesson.Title, activeLesson.Objectives, activeLesson.OutlineMD, activeLesson.ExercisesMD)
	}
	var resCtx strings.Builder
	for i, r := range detail.Resources {
		if i >= 5 {
			break
		}
		resCtx.WriteString(fmt.Sprintf("- %s (%s): %s\n", r.Title, r.Kind, firstNonEmpty(r.ContentPreview, r.Summary)))
	}

	var createdQuizDoc *CourseDoc
	var sysPrompt, userPrompt string
	if action == "generate_quiz" {
		sysPrompt = `你是测验命题专家。请基于当前课程大纲与课时重点，直接输出符合 Logos 测验工坊标准的纯 Markdown 测验试卷（包含单选题/多选题/判断题/填空或排序题、分值标记如（10分）、以及每题后的标准化「答案：」与「解析：」块），不要输出额外闲聊。`
		userPrompt = fmt.Sprintf("课程：%s\n%s\n参考资料：\n%s\n附加要求：%s\n请生成一份 4~6 题、总分 100 分的随堂检测卷。",
			c.Title, lessonCtx, resCtx.String(), firstNonEmpty(prompt, "覆盖核心概念与常见易错点"))
		content, err := s.callCourseLLM(ctx, eff, sysPrompt, userPrompt, 3000)
		if err != nil {
			return nil, nil, err
		}
		quizTitle := fmt.Sprintf("%s · 随堂测验", c.Title)
		if activeLesson != nil {
			quizTitle = fmt.Sprintf("%s · %s 随堂测验", c.Title, activeLesson.Title)
		}
		lid := ""
		if activeLesson != nil {
			lid = activeLesson.ID
		}
		_, qDoc, qErr := s.CreateCourseQuizDoc(uid, courseID, lid, quizTitle, content, "AI 生成的随堂检测卷（已存入本课程「随堂测验卷集」书籍，可直接作答）")
		if qErr == nil && qDoc != nil {
			createdQuizDoc = qDoc
		}
		msgBody := fmt.Sprintf("已为本节生成随堂检测卷：**%s**，已存入本课程内部「随堂测验卷集」书籍，点击「立即在测验工坊作答」即可实时答题批改！\n\n<details><summary>预览试卷内容</summary>\n\n%s\n\n</details>",
			firstNonEmpty(func() string {
				if createdQuizDoc != nil {
					return createdQuizDoc.Title
				}
				return quizTitle
			}()), content)
		msg, _, sErr := s.saveAIMessage(c, activeLesson, msgBody, map[string]any{"action": action, "quiz_doc_id": func() string {
			if createdQuizDoc != nil {
				return createdQuizDoc.ID
			}
			return ""
		}()})
		return msg, createdQuizDoc, sErr
	}

	switch action {
	case "socratic":
		sysPrompt = "你是苏格拉底式 1 对 1 导师。不要直接抛全部答案，而是用简短精炼的 1~2 个启发式追问引导学习者自主思考与推导，并在末尾给出提示线索。"
	case "check_answer":
		sysPrompt = "你是严谨温柔的 1 对 1 批改导师。请针对学习者的最新回答给出：1）正误与掌握度评估（0~100分）；2）关键思路亮点与具体纠偏；3）下一步巩固建议。"
	default:
		if c.Mode == "human_to_human" {
			sysPrompt = "你是好友 1 对 1 教学房间中的 AI 智能助教，擅长根据师生对话补充核心原理讲解、板书示例与练习思路。"
		} else if activeLesson == nil {
			sysPrompt = "你是本课程的「总控规划智能体」，负责统筹全局教学大纲、方案节奏、阶段性学情把控与跨讲次调度，保持条理清晰。"
		} else {
			sysPrompt = "你是专属本讲次的「分讲授课子智能体」，擅长由浅入深拆解本讲概念、举出清晰类比与可验证例子，并适时检查学习者是否理解。"
		}
	}
	userPrompt = fmt.Sprintf("课程：《%s》（%s · %s）\n教学大纲：%s\n%s\n绑定资源：\n%s\n近期课堂记录：\n%s\n当前输入/指令：%s",
		c.Title, c.Subject, c.Level, c.SyllabusSummary, lessonCtx, resCtx.String(), history.String(), firstNonEmpty(prompt, "请讲解本课时重点内容"))

	reply, err := s.callCourseLLM(ctx, eff, sysPrompt, userPrompt, 2400)
	if err != nil {
		return nil, nil, err
	}
	return s.saveAIMessage(c, activeLesson, reply, map[string]any{"action": action})
}

func (s *Service) saveAIMessage(c Course, activeLesson *Lesson, content string, meta map[string]any) (*Message, *CourseDoc, error) {
	lid := ""
	threadType := "coordinator"
	senderName := "总控规划智能体"
	if activeLesson != nil {
		lid = activeLesson.ID
		threadType = "lesson"
		senderName = "授课子智能体"
	} else if c.Mode == "human_to_human" {
		senderName = "AI 教学导师"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	metaBytes, _ := json.Marshal(meta)
	m := &Message{
		ID:         uuid.NewString(),
		CourseID:   c.ID,
		LessonID:   lid,
		ThreadType: threadType,
		SenderID:   "ai_tutor",
		SenderType: "ai",
		SenderName: senderName,
		Role:       "ai_tutor",
		Content:    content,
		Metadata:   meta,
		CreatedAt:  now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO teaching_messages (id, course_id, lesson_id, thread_type, sender_id, sender_type, sender_name, role, content, metadata_json, created_at)
		VALUES (?, ?, ?, ?, ?, 'ai', ?, 'ai_tutor', ?, ?, ?)
	`, m.ID, m.CourseID, m.LessonID, m.ThreadType, m.SenderID, m.SenderName, m.Content, string(metaBytes), now); err != nil {
		return nil, nil, err
	}
	_, _ = s.store.DB.Exec(`UPDATE teaching_courses SET updated_at = ? WHERE id = ?`, now, c.ID)
	s.emitCourse(&c, "ai_turn")
	return m, nil, nil
}

func (s *Service) ExportCourseToKB(uid, courseID string) (*kb.Book, error) {
	if s.kbMgr == nil {
		return nil, fmt.Errorf("知识库尚未就绪")
	}
	detail, err := s.GetCourseDetail(uid, courseID)
	if err != nil {
		return nil, err
	}
	c := detail.Course
	bk, err := s.kbMgr.CreateBookFor(uid, "教学归档 · "+c.Title, "Logos 教学工坊", "", c.SyllabusSummary, []string{"教学课程", c.Subject})
	if err != nil {
		return nil, err
	}
	_, _ = s.kbMgr.CreateFor(uid, bk.ID, bk.Slug+"/00-教学方案总览.md", "教学方案总览", c.LessonPlanMD, []string{"教学方案"}, "教学工坊")
	for i, l := range detail.Lessons {
		md := fmt.Sprintf("# %s\n\n> **学习目标**：%s\n\n## 授课提纲\n\n%s\n\n## 随堂练习\n\n%s\n",
			l.Title, l.Objectives, l.OutlineMD, l.ExercisesMD)
		fname := fmt.Sprintf("%s/%02d-%s.md", bk.Slug, i+1, sanitizeSimpleName(l.Title))
		_, _ = s.kbMgr.CreateFor(uid, bk.ID, fname, l.Title, md, []string{"课时讲义"}, "教学工坊")
	}
	return bk, nil
}

func trimJSONCodeFence(s string) string {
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

func sanitizeSimpleName(s string) string {
	s = strings.TrimSpace(s)
	repl := strings.NewReplacer("/", "_", "\\", "_", ":", "_", "*", "_", "?", "_", "\"", "", "<", "", ">", "", "|", "_", " ", "_")
	s = repl.Replace(s)
	r := []rune(s)
	if len(r) > 36 {
		s = string(r[:36])
	}
	if s == "" {
		return "lesson"
	}
	return s
}

func truncateRunes(s string, max int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= max {
		return string(r)
	}
	return string(r[:max]) + "..."
}
