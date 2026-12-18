package teaching

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
)

type CourseBook struct {
	ID          string `json:"id"`
	CourseID    string `json:"course_id"`
	Section     string `json:"section"` // syllabus | lectures | quizzes | notes | custom
	Title       string `json:"title"`
	Description string `json:"description"`
	SortOrder   int    `json:"sort_order"`
	CreatedBy   string `json:"created_by"`
	CreatedAt   string `json:"created_at"`
	UpdatedAt   string `json:"updated_at"`
}

type CourseDoc struct {
	ID        string `json:"id"`
	CourseID  string `json:"course_id"`
	BookID    string `json:"book_id"`
	LessonID  string `json:"lesson_id"`
	DocKind   string `json:"doc_kind"` // plan | lecture | exercise | quiz | note | report
	Title     string `json:"title"`
	ContentMD string `json:"content_md"`
	Summary   string `json:"summary"`
	SortOrder int    `json:"sort_order"`
	CreatedBy string `json:"created_by"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
}

type SubAgentReport struct {
	ID                  string   `json:"id"`
	LessonID            string   `json:"lesson_id"`
	LessonTitle         string   `json:"lesson_title"`
	Status              string   `json:"status,omitempty"`
	GraspScore          float64  `json:"grasp_score,omitempty"`
	Summary             string   `json:"summary"`
	Strengths           []string `json:"strengths,omitempty"`
	Blockers            []string `json:"blockers,omitempty"`
	SuggestedPlanAdjust string   `json:"suggested_plan_adjust,omitempty"`
	ReportedBy          string   `json:"reported_by"` // ai_subagent | student | quiz_callback
	CreatedAt           string   `json:"created_at"`
}

type defaultBookSpec struct {
	Section   string
	Title     string
	Desc      string
	SortOrder int
}

var defaultCourseBookSpecs = []defaultBookSpec{
	{Section: "syllabus", Title: "课程大纲与教学方案", Desc: "由总控规划智能体维护的全局教学规划与方案总览", SortOrder: 10},
	{Section: "lectures", Title: "分讲讲义与随堂练习", Desc: "按课时自动划分的授课讲义、重难点解析与课堂练习", SortOrder: 20},
	{Section: "quizzes", Title: "随堂测验卷集", Desc: "课程专属测验试卷集合（仅存于本课程内部）", SortOrder: 30},
	{Section: "notes", Title: "课堂笔记与学情汇报", Desc: "分讲子智能体学情汇报、错题复盘与学习笔记", SortOrder: 40},
}

func (s *Service) listCourseBooksNoLock(courseID string) ([]CourseBook, error) {
	rows, err := s.store.DB.Query(`
		SELECT id, course_id, section, title, description, sort_order, created_by, created_at, updated_at
		FROM teaching_books WHERE course_id = ? ORDER BY sort_order ASC, created_at ASC
	`, courseID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CourseBook{}
	for rows.Next() {
		var b CourseBook
		if err := rows.Scan(&b.ID, &b.CourseID, &b.Section, &b.Title, &b.Description, &b.SortOrder, &b.CreatedBy, &b.CreatedAt, &b.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, nil
}

func (s *Service) listCourseDocsNoLock(courseID string) ([]CourseDoc, error) {
	rows, err := s.store.DB.Query(`
		SELECT id, course_id, book_id, lesson_id, doc_kind, title, content_md, summary, sort_order, created_by, created_at, updated_at
		FROM teaching_docs WHERE course_id = ? ORDER BY sort_order ASC, created_at ASC
	`, courseID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CourseDoc{}
	for rows.Next() {
		var d CourseDoc
		if err := rows.Scan(&d.ID, &d.CourseID, &d.BookID, &d.LessonID, &d.DocKind, &d.Title, &d.ContentMD, &d.Summary, &d.SortOrder, &d.CreatedBy, &d.CreatedAt, &d.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, nil
}

func (s *Service) ensureSectionBookNoLock(courseID, section, customTitle, customDesc, createdBy string) (*CourseBook, error) {
	section = strings.TrimSpace(strings.ToLower(section))
	if section == "" {
		section = "notes"
	}
	var existing CourseBook
	err := s.store.DB.QueryRow(`
		SELECT id, course_id, section, title, description, sort_order, created_by, created_at, updated_at
		FROM teaching_books WHERE course_id = ? AND section = ? ORDER BY sort_order ASC LIMIT 1
	`, courseID, section).Scan(&existing.ID, &existing.CourseID, &existing.Section, &existing.Title, &existing.Description, &existing.SortOrder, &existing.CreatedBy, &existing.CreatedAt, &existing.UpdatedAt)
	if err == nil {
		return &existing, nil
	}
	if err != sql.ErrNoRows {
		return nil, err
	}

	title := strings.TrimSpace(customTitle)
	desc := strings.TrimSpace(customDesc)
	sortOrder := 50
	for _, sp := range defaultCourseBookSpecs {
		if sp.Section == section {
			if title == "" {
				title = sp.Title
			}
			if desc == "" {
				desc = sp.Desc
			}
			sortOrder = sp.SortOrder
			break
		}
	}
	if title == "" {
		title = "课程资料书"
	}
	if createdBy == "" {
		createdBy = "ai"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	b := CourseBook{
		ID:          uuid.NewString(),
		CourseID:    courseID,
		Section:     section,
		Title:       title,
		Description: desc,
		SortOrder:   sortOrder,
		CreatedBy:   createdBy,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO teaching_books (id, course_id, section, title, description, sort_order, created_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, b.ID, b.CourseID, b.Section, b.Title, b.Description, b.SortOrder, b.CreatedBy, b.CreatedAt, b.UpdatedAt); err != nil {
		return nil, err
	}
	return &b, nil
}

// syncCourseStructuredLibrary keeps course-internal books & documents neatly organized per course and per section.
func (s *Service) syncCourseStructuredLibrary(courseID string, syncPlanAndLectures bool) error {
	var cTitle, sylSummary, planMD string
	if err := s.store.DB.QueryRow(`SELECT title, syllabus_summary, lesson_plan_md FROM teaching_courses WHERE id = ?`, courseID).Scan(&cTitle, &sylSummary, &planMD); err != nil {
		return err
	}

	bySection := map[string]*CourseBook{}
	for _, sp := range defaultCourseBookSpecs {
		bk, err := s.ensureSectionBookNoLock(courseID, sp.Section, sp.Title, sp.Desc, "ai")
		if err != nil {
			return err
		}
		bySection[sp.Section] = bk
	}
	if !syncPlanAndLectures {
		return nil
	}

	now := time.Now().UTC().Format(time.RFC3339)
	if sylBook := bySection["syllabus"]; sylBook != nil {
		var docID string
		err := s.store.DB.QueryRow(`
			SELECT id FROM teaching_docs WHERE course_id = ? AND book_id = ? AND doc_kind = 'plan' LIMIT 1
		`, courseID, sylBook.ID).Scan(&docID)
		planBody := strings.TrimSpace(planMD)
		if planBody == "" {
			planBody = fmt.Sprintf("# %s · 课程教学方案\n\n> %s\n", cTitle, sylSummary)
		}
		if err == sql.ErrNoRows {
			_, _ = s.store.DB.Exec(`
				INSERT INTO teaching_docs (id, course_id, book_id, lesson_id, doc_kind, title, content_md, summary, sort_order, created_by, created_at, updated_at)
				VALUES (?, ?, ?, '', 'plan', ?, ?, ?, 1, 'ai', ?, ?)
			`, uuid.NewString(), courseID, sylBook.ID, "00 · 课程总览与教学方案", planBody, sylSummary, now, now)
		} else if err == nil {
			_, _ = s.store.DB.Exec(`
				UPDATE teaching_docs SET content_md = ?, summary = ?, updated_at = ? WHERE id = ?
			`, planBody, sylSummary, now, docID)
		}
	}

	if lecBook := bySection["lectures"]; lecBook != nil {
		rows, err := s.store.DB.Query(`
			SELECT id, sort_order, title, objectives, outline_md, exercises_md
			FROM teaching_lessons WHERE course_id = ? ORDER BY sort_order ASC, created_at ASC
		`, courseID)
		if err == nil {
			type lecSnap struct {
				id, title, obj, out, ex string
				order                   int
			}
			var snaps []lecSnap
			for rows.Next() {
				var x lecSnap
				if rows.Scan(&x.id, &x.order, &x.title, &x.obj, &x.out, &x.ex) == nil {
					snaps = append(snaps, x)
				}
			}
			rows.Close()
			for idx, l := range snaps {
				orderNum := l.order
				if orderNum <= 0 {
					orderNum = idx + 1
				}
				docTitle := fmt.Sprintf("第 %02d 讲 · %s", orderNum, l.title)
				md := fmt.Sprintf("# %s\n\n> **学习目标**：%s\n\n## 授课提纲\n\n%s\n\n## 随堂练习\n\n%s\n",
					l.title, firstNonEmpty(l.obj, "掌握本讲核心概念与典型题型"), firstNonEmpty(l.out, "- 待补充"), firstNonEmpty(l.ex, "- 待补充"))
				var docID string
				qErr := s.store.DB.QueryRow(`
					SELECT id FROM teaching_docs WHERE course_id = ? AND book_id = ? AND lesson_id = ? AND doc_kind = 'lecture' LIMIT 1
				`, courseID, lecBook.ID, l.id).Scan(&docID)
				if qErr == sql.ErrNoRows {
					_, _ = s.store.DB.Exec(`
						INSERT INTO teaching_docs (id, course_id, book_id, lesson_id, doc_kind, title, content_md, summary, sort_order, created_by, created_at, updated_at)
						VALUES (?, ?, ?, ?, 'lecture', ?, ?, ?, ?, 'ai', ?, ?)
					`, uuid.NewString(), courseID, lecBook.ID, l.id, docTitle, md, truncateRunes(l.obj, 120), orderNum, now, now)
				} else if qErr == nil {
					_, _ = s.store.DB.Exec(`
						UPDATE teaching_docs SET title = ?, content_md = ?, summary = ?, sort_order = ?, updated_at = ? WHERE id = ?
					`, docTitle, md, truncateRunes(l.obj, 120), orderNum, now, docID)
				}
			}
		}
	}
	return nil
}

func (s *Service) GetCourseDoc(uid, courseID, docID string) (*CourseDoc, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, err
	}
	var d CourseDoc
	err = s.store.DB.QueryRow(`
		SELECT id, course_id, book_id, lesson_id, doc_kind, title, content_md, summary, sort_order, created_by, created_at, updated_at
		FROM teaching_docs WHERE id = ? AND course_id = ?
	`, docID, c.ID).Scan(&d.ID, &d.CourseID, &d.BookID, &d.LessonID, &d.DocKind, &d.Title, &d.ContentMD, &d.Summary, &d.SortOrder, &d.CreatedBy, &d.CreatedAt, &d.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &d, nil
}

func (s *Service) UpsertCourseBook(uid, courseID string, in CourseBook) (*CourseBook, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, err
	}
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, fmt.Errorf("课程书籍标题不能为空")
	}
	section := strings.TrimSpace(strings.ToLower(in.Section))
	if section == "" {
		section = "custom"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if strings.TrimSpace(in.ID) != "" {
		res, err := s.store.DB.Exec(`
			UPDATE teaching_books SET section = ?, title = ?, description = ?, sort_order = ?, updated_at = ?
			WHERE id = ? AND course_id = ?
		`, section, title, strings.TrimSpace(in.Description), in.SortOrder, now, in.ID, c.ID)
		if err != nil {
			return nil, err
		}
		if aff, _ := res.RowsAffected(); aff > 0 {
			var b CourseBook
			if err := s.store.DB.QueryRow(`
				SELECT id, course_id, section, title, description, sort_order, created_by, created_at, updated_at
				FROM teaching_books WHERE id = ?
			`, in.ID).Scan(&b.ID, &b.CourseID, &b.Section, &b.Title, &b.Description, &b.SortOrder, &b.CreatedBy, &b.CreatedAt, &b.UpdatedAt); err == nil {
				_, _ = s.store.DB.Exec(`UPDATE teaching_courses SET updated_at = ? WHERE id = ?`, now, c.ID)
				s.emitCourse(c, "book_updated")
				return &b, nil
			}
		}
	}
	order := in.SortOrder
	if order <= 0 {
		var mx int
		_ = s.store.DB.QueryRow(`SELECT COALESCE(MAX(sort_order), 0) FROM teaching_books WHERE course_id = ?`, c.ID).Scan(&mx)
		order = mx + 10
	}
	b := CourseBook{
		ID:          uuid.NewString(),
		CourseID:    c.ID,
		Section:     section,
		Title:       title,
		Description: strings.TrimSpace(in.Description),
		SortOrder:   order,
		CreatedBy:   firstNonEmpty(in.CreatedBy, uid),
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO teaching_books (id, course_id, section, title, description, sort_order, created_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, b.ID, b.CourseID, b.Section, b.Title, b.Description, b.SortOrder, b.CreatedBy, b.CreatedAt, b.UpdatedAt); err != nil {
		return nil, err
	}
	_, _ = s.store.DB.Exec(`UPDATE teaching_courses SET updated_at = ? WHERE id = ?`, now, c.ID)
	s.emitCourse(c, "book_created")
	return &b, nil
}

func (s *Service) DeleteCourseBook(uid, courseID, bookID string) error {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return err
	}
	_, _ = s.store.DB.Exec(`DELETE FROM teaching_docs WHERE course_id = ? AND book_id = ?`, c.ID, bookID)
	_, err = s.store.DB.Exec(`DELETE FROM teaching_books WHERE course_id = ? AND id = ?`, c.ID, bookID)
	if err == nil {
		s.emitCourse(c, "book_deleted")
	}
	return err
}

func (s *Service) UpsertCourseDoc(uid, courseID string, in CourseDoc) (*CourseDoc, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, err
	}
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, fmt.Errorf("课程文档标题不能为空")
	}
	bookID := strings.TrimSpace(in.BookID)
	if bookID == "" {
		section := "notes"
		switch strings.ToLower(strings.TrimSpace(in.DocKind)) {
		case "plan":
			section = "syllabus"
		case "lecture", "exercise":
			section = "lectures"
		case "quiz":
			section = "quizzes"
		}
		bk, bErr := s.ensureSectionBookNoLock(c.ID, section, "", "", firstNonEmpty(in.CreatedBy, uid))
		if bErr != nil {
			return nil, bErr
		}
		bookID = bk.ID
	}
	kind := firstNonEmpty(strings.ToLower(strings.TrimSpace(in.DocKind)), "note")
	summary := strings.TrimSpace(in.Summary)
	if summary == "" {
		summary = truncateRunes(in.ContentMD, 120)
	}
	now := time.Now().UTC().Format(time.RFC3339)

	if strings.TrimSpace(in.ID) != "" {
		res, err := s.store.DB.Exec(`
			UPDATE teaching_docs
			SET book_id = ?, lesson_id = ?, doc_kind = ?, title = ?, content_md = ?, summary = ?, sort_order = ?, updated_at = ?
			WHERE id = ? AND course_id = ?
		`, bookID, strings.TrimSpace(in.LessonID), kind, title, in.ContentMD, summary, in.SortOrder, now, in.ID, c.ID)
		if err != nil {
			return nil, err
		}
		if aff, _ := res.RowsAffected(); aff > 0 {
			d, gErr := s.GetCourseDoc(uid, c.ID, in.ID)
			if gErr == nil {
				_, _ = s.store.DB.Exec(`UPDATE teaching_courses SET updated_at = ? WHERE id = ?`, now, c.ID)
				s.emitCourse(c, "doc_updated")
				return d, nil
			}
		}
	}

	order := in.SortOrder
	if order <= 0 {
		var mx int
		_ = s.store.DB.QueryRow(`SELECT COALESCE(MAX(sort_order), 0) FROM teaching_docs WHERE course_id = ? AND book_id = ?`, c.ID, bookID).Scan(&mx)
		order = mx + 1
	}
	d := CourseDoc{
		ID:        uuid.NewString(),
		CourseID:  c.ID,
		BookID:    bookID,
		LessonID:  strings.TrimSpace(in.LessonID),
		DocKind:   kind,
		Title:     title,
		ContentMD: in.ContentMD,
		Summary:   summary,
		SortOrder: order,
		CreatedBy: firstNonEmpty(in.CreatedBy, uid),
		CreatedAt: now,
		UpdatedAt: now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO teaching_docs (id, course_id, book_id, lesson_id, doc_kind, title, content_md, summary, sort_order, created_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, d.ID, d.CourseID, d.BookID, d.LessonID, d.DocKind, d.Title, d.ContentMD, d.Summary, d.SortOrder, d.CreatedBy, d.CreatedAt, d.UpdatedAt); err != nil {
		return nil, err
	}
	_, _ = s.store.DB.Exec(`UPDATE teaching_courses SET updated_at = ? WHERE id = ?`, now, c.ID)
	s.emitCourse(c, "doc_created")
	return &d, nil
}

func (s *Service) DeleteCourseDoc(uid, courseID, docID string) error {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return err
	}
	_, err = s.store.DB.Exec(`DELETE FROM teaching_docs WHERE course_id = ? AND id = ?`, c.ID, docID)
	if err == nil {
		s.emitCourse(c, "doc_deleted")
	}
	return err
}

// CreateCourseQuizDoc saves generated quiz Markdown strictly inside the course's 《随堂测验卷集》 book (never touching external KB).
func (s *Service) CreateCourseQuizDoc(uid, courseID, lessonID, title, quizMD, summary string) (*CourseBook, *CourseDoc, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, nil, err
	}
	quizBook, err := s.ensureSectionBookNoLock(c.ID, "quizzes", "随堂测验卷集", "课程专属测验试卷集合（仅存于本课程内部）", "ai")
	if err != nil {
		return nil, nil, err
	}
	cleanTitle := firstNonEmpty(strings.TrimSpace(title), c.Title+" · 随堂测验")
	cleanSum := firstNonEmpty(strings.TrimSpace(summary), "AI 导师随堂检测卷（课程内部存档，可直接在测验工坊作答）")
	doc, err := s.UpsertCourseDoc(uid, c.ID, CourseDoc{
		BookID:    quizBook.ID,
		LessonID:  strings.TrimSpace(lessonID),
		DocKind:   "quiz",
		Title:     cleanTitle,
		ContentMD: quizMD,
		Summary:   cleanSum,
		CreatedBy: "ai_tutor",
	})
	if err != nil {
		return nil, nil, err
	}
	_, _ = s.AddResource(uid, c.ID, Resource{
		Kind:           "quiz",
		RefID:          doc.ID,
		Title:          doc.Title,
		Summary:        cleanSum,
		ContentPreview: truncateRunes(quizMD, 400),
	})
	if strings.TrimSpace(lessonID) != "" {
		now := time.Now().UTC().Format(time.RFC3339)
		_, _ = s.store.DB.Exec(`UPDATE teaching_lessons SET quiz_doc_id = ?, updated_at = ? WHERE id = ? AND course_id = ?`, doc.ID, now, lessonID, c.ID)
	}
	return quizBook, doc, nil
}

func loadSubAgentReportsFromMeta(meta map[string]any) []SubAgentReport {
	var out []SubAgentReport
	if meta == nil {
		return out
	}
	if raw, ok := meta["subagent_reports"]; ok && raw != nil {
		if b, err := json.Marshal(raw); err == nil {
			_ = json.Unmarshal(b, &out)
		}
	}
	return out
}

func cleanSubAgentSenderName(sortOrder int, lessonTitle string) string {
	t := strings.TrimSpace(lessonTitle)
	if t == "" || t == "未指定讲次" {
		if sortOrder > 0 {
			return fmt.Sprintf("子智能体汇报 · 第 %d 讲", sortOrder)
		}
		return "子智能体汇报 · 分讲"
	}
	// Strip accidental legacy wrapping if already present
	for strings.HasPrefix(t, "第第") && strings.HasSuffix(t, "讲") {
		t = strings.TrimSuffix(strings.TrimPrefix(t, "第"), "讲")
	}
	if strings.HasPrefix(t, "第") && strings.Contains(t, "讲") {
		return fmt.Sprintf("子智能体汇报 · %s", t)
	}
	if sortOrder > 0 {
		return fmt.Sprintf("子智能体汇报 · 第 %d 讲 · %s", sortOrder, t)
	}
	return fmt.Sprintf("子智能体汇报 · %s", t)
}

// ReportLessonToCoordinator delivers a structured sub-agent report into the course Coordinator conversation
// and appends it to the course's internal 《课堂笔记与学情汇报》 book.
func (s *Service) ReportLessonToCoordinator(uid, courseID, lessonID string, rep SubAgentReport) (*Message, *CourseDoc, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, nil, err
	}
	var lessonOrder int
	var lessonTitle, lessonOutline, lessonObj string
	if lessonID != "" {
		_ = s.store.DB.QueryRow(`SELECT sort_order, title, outline_md, objectives FROM teaching_lessons WHERE id = ? AND course_id = ?`, lessonID, c.ID).
			Scan(&lessonOrder, &lessonTitle, &lessonOutline, &lessonObj)
		if strings.TrimSpace(lessonTitle) == "" && lessonOrder > 0 {
			lessonTitle = deriveLessonTitle(lessonOrder, "", lessonOutline, lessonObj)
		}
	}
	rep.ID = uuid.NewString()
	rep.LessonID = strings.TrimSpace(lessonID)
	rep.LessonTitle = firstNonEmpty(strings.TrimSpace(rep.LessonTitle), strings.TrimSpace(lessonTitle), "未指定讲次")
	rep.ReportedBy = firstNonEmpty(strings.TrimSpace(rep.ReportedBy), "ai_subagent")
	now := time.Now().UTC().Format(time.RFC3339)
	rep.CreatedAt = now

	if c.Metadata == nil {
		c.Metadata = map[string]any{}
	}
	reports := loadSubAgentReportsFromMeta(c.Metadata)
	reports = append(reports, rep)
	if len(reports) > 30 {
		reports = reports[len(reports)-30:]
	}
	c.Metadata["subagent_reports"] = reports
	if b, mErr := json.Marshal(c.Metadata); mErr == nil {
		_, _ = s.store.DB.Exec(`UPDATE teaching_courses SET metadata_json = ?, updated_at = ? WHERE id = ?`, string(b), now, c.ID)
	}

	var md strings.Builder
	md.WriteString(fmt.Sprintf("### 【子智能体学情汇报】%s\n\n", rep.LessonTitle))
	if rep.Status != "" || rep.GraspScore > 0 {
		md.WriteString(fmt.Sprintf("- **当前状态 / 掌握度**：%s · %.0f 分\n", firstNonEmpty(rep.Status, "学习中"), rep.GraspScore))
	}
	md.WriteString(fmt.Sprintf("- **情况摘要**：%s\n", firstNonEmpty(rep.Summary, "本讲阶段性教学沟通完成")))
	if len(rep.Strengths) > 0 {
		md.WriteString(fmt.Sprintf("- **掌握亮点**：%s\n", strings.Join(rep.Strengths, "、")))
	}
	if len(rep.Blockers) > 0 {
		md.WriteString(fmt.Sprintf("- **难点/卡点**：%s\n", strings.Join(rep.Blockers, "、")))
	}
	if strings.TrimSpace(rep.SuggestedPlanAdjust) != "" {
		md.WriteString(fmt.Sprintf("- **对总控方案的调整建议**：%s\n", strings.TrimSpace(rep.SuggestedPlanAdjust)))
	}

	msgMeta := map[string]any{
		"report_id":             rep.ID,
		"report_from_lesson_id": rep.LessonID,
		"report_lesson_title":   rep.LessonTitle,
		"report_status":         rep.Status,
		"report_grasp_score":    rep.GraspScore,
		"subagent_report":       true,
	}
	metaBytes, _ := json.Marshal(msgMeta)
	coordMsg := &Message{
		ID:         uuid.NewString(),
		CourseID:   c.ID,
		LessonID:   "",
		ThreadType: "coordinator",
		SenderID:   "lesson_subagent",
		SenderType: "ai",
		SenderName: cleanSubAgentSenderName(lessonOrder, rep.LessonTitle),
		Role:       "ai_tutor",
		Content:    md.String(),
		Metadata:   msgMeta,
		CreatedAt:  now,
	}
	if _, err := s.store.DB.Exec(`
		INSERT INTO teaching_messages (id, course_id, lesson_id, thread_type, sender_id, sender_type, sender_name, role, content, metadata_json, created_at)
		VALUES (?, ?, '', 'coordinator', ?, 'ai', ?, 'ai_tutor', ?, ?, ?)
	`, coordMsg.ID, c.ID, coordMsg.SenderID, coordMsg.SenderName, coordMsg.Content, string(metaBytes), now); err != nil {
		return nil, nil, err
	}

	notesBook, _ := s.ensureSectionBookNoLock(c.ID, "notes", "", "", "ai_subagent")
	var repDoc *CourseDoc
	if notesBook != nil {
		repDoc, _ = s.UpsertCourseDoc(uid, c.ID, CourseDoc{
			BookID:    notesBook.ID,
			LessonID:  rep.LessonID,
			DocKind:   "report",
			Title:     fmt.Sprintf("学情汇报 · %s (%s)", rep.LessonTitle, now[:10]),
			ContentMD: md.String(),
			Summary:   truncateRunes(rep.Summary, 100),
			CreatedBy: "ai_subagent",
		})
	}
	s.emitCourse(c, "subagent_reported")
	return coordMsg, repDoc, nil
}
