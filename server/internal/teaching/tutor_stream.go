package teaching

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
)

type StudentPerformance struct {
	OverallMastery     float64             `json:"overall_mastery"`
	UnderstandingLevel string              `json:"understanding_level"` // beginner | developing | proficient | mastered
	Pacing             string              `json:"pacing"`              // slow_down | steady | accelerate
	AttendanceStreak   int                 `json:"attendance_streak"`
	Strengths          []string            `json:"strengths"`
	Weaknesses         []string            `json:"weaknesses"`
	NextFocus          string              `json:"next_focus"`
	TeacherNote        string              `json:"teacher_note"`
	QuizHistory        []QuizHistoryRecord `json:"quiz_history,omitempty"`
	UpdatedAt          string              `json:"updated_at"`
}

type QuizHistoryRecord struct {
	QuizDocID      string  `json:"quiz_doc_id"`
	QuizTitle      string  `json:"quiz_title"`
	LessonID       string  `json:"lesson_id,omitempty"`
	QuizMode       string  `json:"quiz_mode"`
	EarnedScore    float64 `json:"earned_score"`
	TotalScore     float64 `json:"total_score"`
	Percent        float64 `json:"percent"`
	CorrectCount   int     `json:"correct_count"`
	WrongCount     int     `json:"wrong_count"`
	ManualCount    int     `json:"manual_count"`
	TotalQuestions int     `json:"total_questions"`
	SubmittedAt    string  `json:"submitted_at"`
}

type QuizLaunchPayload struct {
	CourseID    string `json:"course_id"`
	LessonID    string `json:"lesson_id,omitempty"`
	LessonTitle string `json:"lesson_title,omitempty"`
	QuizDocID   string `json:"quiz_doc_id,omitempty"`
	Title       string `json:"title"`
	Markdown    string `json:"markdown"`
	Mode        string `json:"mode"` // per_question | full_page
	Summary     string `json:"summary,omitempty"`
	AutoStart   bool   `json:"auto_start"`
}

type QuizCallbackItem struct {
	Index          int     `json:"index"`
	Type           string  `json:"type"`
	Prompt         string  `json:"prompt"`
	UserAnswer     string  `json:"user_answer"`
	ExpectedAnswer string  `json:"expected_answer"`
	IsCorrect      *bool   `json:"is_correct,omitempty"`
	EarnedScore    float64 `json:"earned_score"`
	MaxScore       float64 `json:"max_score"`
	Analysis       string  `json:"analysis,omitempty"`
}

type QuizCallbackInput struct {
	LessonID       string             `json:"lesson_id"`
	QuizDocID      string             `json:"quiz_doc_id"`
	QuizTitle      string             `json:"quiz_title"`
	QuizMode       string             `json:"quiz_mode"`
	EarnedScore    float64            `json:"earned_score"`
	TotalScore     float64            `json:"total_score"`
	Percent        float64            `json:"percent"`
	CorrectCount   int                `json:"correct_count"`
	WrongCount     int                `json:"wrong_count"`
	ManualCount    int                `json:"manual_count"`
	TotalQuestions int                `json:"total_questions"`
	Items          []QuizCallbackItem `json:"items"`
	SummaryMD      string             `json:"summary_md"`
}

type QuizCallbackResult struct {
	CourseDetail *CourseDetail `json:"detail"`
	StudentMsg   *Message      `json:"student_message"`
	AIPrompt     string        `json:"ai_prompt"`
}

type LessonSwitchPayload struct {
	CourseID      string `json:"course_id"`
	FromLessonID  string `json:"from_lesson_id,omitempty"`
	ToLessonID    string `json:"to_lesson_id"`
	ToLessonTitle string `json:"to_lesson_title"`
	ToSortOrder   int    `json:"to_sort_order"`
	HandoffNote   string `json:"handoff_note,omitempty"`
}

type StreamTurnResult struct {
	UserMessage  *Message             `json:"user_message,omitempty"`
	Message      *Message             `json:"message"`
	CourseDetail *CourseDetail        `json:"detail"`
	QuizLaunch   *QuizLaunchPayload   `json:"quiz_launch,omitempty"`
	SwitchLesson *LessonSwitchPayload `json:"switch_lesson,omitempty"`
	Metrics      ai.TurnMetrics       `json:"metrics"`
}

type toolExecOutcome struct {
	output          string
	quizLaunch      *QuizLaunchPayload
	switchLesson    *LessonSwitchPayload
	shouldSyncCoord bool
	syncSummary     string
	syncLessonID    string
	mutated         bool
}

func teachingControlToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "teaching_update_syllabus",
				"description": "由教师 AI 更新或重构当前课程的教学大纲总览、教学方案（Markdown）以及课时列表（可新增、修改或替换全部课时）。注意：每一讲都必须填写完整非空的 title（如「第 6 讲 · 多元函数微分学」）和 outline_md，绝对不要留空 title！课程中期更新建议 replace_all=false 按讲次更新以保留已有对话与测验关联。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"syllabus_summary": map[string]any{"type": "string", "description": "简明教学大纲总览"},
						"lesson_plan_md":   map[string]any{"type": "string", "description": "完整 Markdown 教学方案"},
						"replace_all":      map[string]any{"type": "boolean", "description": "为 true 时使用 lessons 列表完整重置全部课时；为 false 时按顺序更新/追加课时"},
						"lessons": map[string]any{
							"type": "array",
							"items": map[string]any{
								"type": "object",
								"properties": map[string]any{
									"id":           map[string]any{"type": "string"},
									"sort_order":   map[string]any{"type": "integer"},
									"title":        map[string]any{"type": "string"},
									"objectives":   map[string]any{"type": "string"},
									"outline_md":   map[string]any{"type": "string"},
									"exercises_md": map[string]any{"type": "string"},
									"status":       map[string]any{"type": "string", "enum": []string{"pending", "in_progress", "mastered"}},
									"grasp_score":  map[string]any{"type": "number"},
								},
								"required": []string{"title"},
							},
						},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "teaching_update_lesson_progress",
				"description": "由教师 AI 判定并更新指定课时的学习状态（pending / in_progress / mastered）、掌握度评分（0-100）、测验得分或微调本讲目标与练习。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"lesson_id":    map[string]any{"type": "string", "description": "课时 ID（留空时作用于当前课时）"},
						"status":       map[string]any{"type": "string", "enum": []string{"pending", "in_progress", "mastered"}},
						"grasp_score":  map[string]any{"type": "number", "description": "掌握度 0-100"},
						"quiz_score":   map[string]any{"type": "number", "description": "测验成绩百分比 0-100"},
						"objectives":   map[string]any{"type": "string"},
						"outline_md":   map[string]any{"type": "string"},
						"exercises_md": map[string]any{"type": "string"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "teaching_update_student_state",
				"description": "由教师 AI 更新学生的综合学情评估、优势与薄弱项、理解等级、推荐节奏、教师评语与下一步重点。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"overall_mastery":     map[string]any{"type": "number", "description": "综合掌握度 0-100"},
						"understanding_level": map[string]any{"type": "string", "enum": []string{"beginner", "developing", "proficient", "mastered"}},
						"pacing":              map[string]any{"type": "string", "enum": []string{"slow_down", "steady", "accelerate"}},
						"strengths":           map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						"weaknesses":          map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						"next_focus":          map[string]any{"type": "string"},
						"teacher_note":        map[string]any{"type": "string"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "teaching_launch_quiz",
				"description": "当需要给学生出随堂检测或专项练习时调用：创建标准化 Markdown 测验试卷并直接拉起左侧「测验工坊」供学生作答。学生提交批改后结果将自动回调给教师 AI 分析。测验 Markdown 须包含 ### 题号、分值如（20分）、选项及标准化 答案： 与 解析： 块，支持单选/多选/判断/填空/连线/M选N/排序等题型。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"title":         map[string]any{"type": "string", "description": "试卷标题"},
						"quiz_markdown": map[string]any{"type": "string", "description": "完整符合 Logos 测验工坊解析格式的 Markdown 试卷"},
						"lesson_id":     map[string]any{"type": "string", "description": "关联课时 ID（可省略，默认当前课时）"},
						"mode":          map[string]any{"type": "string", "enum": []string{"per_question", "full_page"}, "description": "推荐测验方式：per_question（分题实时批改）或 full_page（全卷作答提交）"},
						"summary":       map[string]any{"type": "string", "description": "出题意图与考察重点说明"},
					},
					"required": []string{"title", "quiz_markdown"},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "teaching_upsert_course_book",
				"description": "在当前教学课程内部创建或更新专属书籍分区（syllabus/lectures/quizzes/notes/custom）。所有课程资料均严格保存在课程项目内部，严禁写入外部知识库。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"book_id":     map[string]any{"type": "string", "description": "书籍 ID（创建新书时留空）"},
						"section":     map[string]any{"type": "string", "description": "板块类型：syllabus | lectures | quizzes | notes | custom"},
						"title":       map[string]any{"type": "string", "description": "书籍标题"},
						"description": map[string]any{"type": "string", "description": "书籍说明"},
						"sort_order":  map[string]any{"type": "integer"},
					},
					"required": []string{"title"},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "teaching_upsert_course_doc",
				"description": "在当前课程内部指定书籍下创建或更新一篇教学文档（讲义/练习/笔记/报告/方案），按课程与章节有条理地归档在课程内。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"doc_id":     map[string]any{"type": "string", "description": "文档 ID（新建留空）"},
						"book_id":    map[string]any{"type": "string", "description": "所属课程内部书籍 ID（留空时按 doc_kind 自动匹配课程书籍）"},
						"lesson_id":  map[string]any{"type": "string", "description": "关联课时 ID（可选）"},
						"doc_kind":   map[string]any{"type": "string", "enum": []string{"plan", "lecture", "exercise", "quiz", "note", "report"}},
						"title":      map[string]any{"type": "string", "description": "文档标题"},
						"content_md": map[string]any{"type": "string", "description": "完整 Markdown+LaTeX 内容"},
						"summary":    map[string]any{"type": "string", "description": "摘要"},
						"sort_order": map[string]any{"type": "integer"},
					},
					"required": []string{"title", "content_md"},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "teaching_report_to_coordinator",
				"description": "当作为分讲授课子智能体完成阶段授课、测验讲评或发现学习卡点时，向课程「总控规划智能体」汇报本讲掌握情况与方案调整建议。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"lesson_id":             map[string]any{"type": "string", "description": "关联课时 ID（默认当前课时）"},
						"status":                map[string]any{"type": "string", "enum": []string{"pending", "in_progress", "mastered"}},
						"grasp_score":           map[string]any{"type": "number", "description": "当前掌握度评分 0-100"},
						"summary":               map[string]any{"type": "string", "description": "本讲学情、解题表现与关键反映情况摘要"},
						"strengths":             map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						"blockers":              map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						"suggested_plan_adjust": map[string]any{"type": "string", "description": "给总控规划智能体的大纲或进度调整建议"},
					},
					"required": []string{"summary"},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "teaching_handoff_lesson",
				"description": "当当前讲次学习完成（达标掌握）或学生提出进入下一讲/切换指定讲次时，调用此工具正式完成本讲结课衔接：将当前讲次标记为已掌握（若已达标）、激活下一讲或目标讲次并写入衔接备忘卡片、通知前端自动切换到目标讲次子智能体对话，同时唤醒总控规划智能体同步更新总纲与后续课时。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"from_lesson_id":     map[string]any{"type": "string", "description": "即将结束的当前讲次 ID（默认当前讲次）"},
						"mark_from_mastered": map[string]any{"type": "boolean", "description": "是否将当前讲次设为 mastered（已掌握）"},
						"from_grasp_score":   map[string]any{"type": "number", "description": "当前讲次掌握度评分 0-100（可选）"},
						"to_lesson_id":       map[string]any{"type": "string", "description": "目标讲次 ID（可选，不填则按序号进入下一讲）"},
						"to_sort_order":      map[string]any{"type": "integer", "description": "目标讲次序号，如 5（可选）"},
						"handoff_summary":    map[string]any{"type": "string", "description": "交给下一讲子智能体与总控的衔接纪要（本讲掌握结论、遗留关注点）"},
						"next_focus":         map[string]any{"type": "string", "description": "下一讲建议开场重点与切入路线"},
					},
					"required": []string{"handoff_summary"},
				},
			},
		},
	}
}

func coordinatorSyncToolsDef() []map[string]any {
	all := teachingControlToolsDef()
	out := make([]map[string]any, 0, 4)
	for _, t := range all {
		fn, _ := t["function"].(map[string]any)
		name, _ := fn["name"].(string)
		switch name {
		case "teaching_update_syllabus",
			"teaching_update_student_state",
			"teaching_upsert_course_book",
			"teaching_upsert_course_doc":
			out = append(out, t)
		}
	}
	return out
}

func loadStudentPerformanceFromMeta(meta map[string]any) StudentPerformance {
	sp := StudentPerformance{
		UnderstandingLevel: "developing",
		Pacing:             "steady",
		Strengths:          []string{},
		Weaknesses:         []string{},
	}
	if meta == nil {
		return sp
	}
	raw, ok := meta["student_performance"]
	if !ok || raw == nil {
		return sp
	}
	b, err := json.Marshal(raw)
	if err == nil {
		_ = json.Unmarshal(b, &sp)
	}
	if sp.Strengths == nil {
		sp.Strengths = []string{}
	}
	if sp.Weaknesses == nil {
		sp.Weaknesses = []string{}
	}
	if sp.UnderstandingLevel == "" {
		sp.UnderstandingLevel = "developing"
	}
	if sp.Pacing == "" {
		sp.Pacing = "steady"
	}
	return sp
}

func (s *Service) saveCourseMetadata(courseID string, meta map[string]any) error {
	b, err := json.Marshal(meta)
	if err != nil {
		return err
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, err = s.store.DB.Exec(`UPDATE teaching_courses SET metadata_json = ?, updated_at = ? WHERE id = ?`, string(b), now, courseID)
	return err
}

func (s *Service) StreamAITutor(
	ctx context.Context,
	uid, courseID string,
	llmCfg auth.ResolvedLLM,
	llmOv *ai.LLMOverride,
	action, lessonID, prompt string,
	emit func(ai.StreamEvent),
) (*StreamTurnResult, error) {
	if s.agent == nil {
		return nil, fmt.Errorf("AI 导师流式引擎未初始化")
	}
	detail, err := s.GetCourseDetail(uid, courseID)
	if err != nil {
		return nil, err
	}
	c := detail.Course

	cleanLessonID := strings.TrimSpace(lessonID)
	if cleanLessonID == "__coordinator__" {
		cleanLessonID = ""
	}
	var activeLesson *Lesson
	if cleanLessonID != "" {
		for i := range detail.Lessons {
			if detail.Lessons[i].ID == cleanLessonID {
				activeLesson = &detail.Lessons[i]
				break
			}
		}
	}
	isCoordinator := activeLesson == nil

	var userMsg *Message
	cleanPrompt := strings.TrimSpace(prompt)
	if cleanPrompt != "" && action != "analyze_quiz" {
		postLessonID := ""
		if activeLesson != nil {
			postLessonID = activeLesson.ID
		}
		m, pErr := s.PostMessage(uid, courseID, postLessonID, cleanPrompt)
		if pErr != nil {
			return nil, pErr
		}
		userMsg = m
		if emit != nil {
			emit(ai.StreamEvent{Type: "user_message", Data: m})
		}
		// Refresh course detail so the newly posted message is present cleanly
		if fresh, fErr := s.GetCourseDetail(uid, courseID); fErr == nil && fresh != nil {
			detail = fresh
			c = fresh.Course
		}
	}

	// Build rich system prompt for Coordinator Agent vs Lesson Sub-Agent
	sp := loadStudentPerformanceFromMeta(c.Metadata)
	spJSON, _ := json.Marshal(sp)
	subReports := loadSubAgentReportsFromMeta(c.Metadata)

	var lessonsList strings.Builder
	var missingPlanLessons []string
	var nextLesson *Lesson
	foundActive := false
	for i := range detail.Lessons {
		l := &detail.Lessons[i]
		mark := ""
		if activeLesson != nil && l.ID == activeLesson.ID {
			mark = " [当前讲次]"
			foundActive = true
		} else if foundActive && nextLesson == nil {
			nextLesson = l
		}
		if strings.TrimSpace(l.Title) == "" || strings.HasPrefix(strings.TrimSpace(l.Title), "第 ") && strings.TrimSpace(l.OutlineMD) == "" {
			missingPlanLessons = append(missingPlanLessons, fmt.Sprintf("第%d讲(ID=%s)", l.SortOrder, l.ID))
		}
		lessonsList.WriteString(fmt.Sprintf("- ID=%s | 序号=%d | 标题=%s | 状态=%s | 掌握度=%.0f | 测验=%.0f%s\n",
			l.ID, l.SortOrder, l.Title, l.Status, l.GraspScore, l.QuizScore, mark))
	}

	var libSummary strings.Builder
	for _, bk := range detail.Books {
		docCount := 0
		for _, dc := range detail.Docs {
			if dc.BookID == bk.ID {
				docCount++
			}
		}
		libSummary.WriteString(fmt.Sprintf("- 书籍《%s》(book_id=%s, section=%s, 文档=%d篇)\n", bk.Title, bk.ID, bk.Section, docCount))
	}

	var repSummary strings.Builder
	startRep := 0
	if len(subReports) > 8 {
		startRep = len(subReports) - 8
	}
	for _, r := range subReports[startRep:] {
		datePart := r.CreatedAt
		if len(datePart) >= 10 {
			datePart = datePart[:10]
		}
		repSummary.WriteString(fmt.Sprintf("- [%s] %s（%s/%.0f分）：%s\n", datePart, r.LessonTitle, r.Status, r.GraspScore, r.Summary))
	}

	var coordGuidance strings.Builder
	var coordDirectiveList []string
	for _, m := range detail.Messages {
		if m.ThreadType == "coordinator" && m.SenderType == "ai" && m.Role == "ai_tutor" {
			if isSubRep, _ := m.Metadata["subagent_report"].(bool); isSubRep {
				continue
			}
			coordDirectiveList = append(coordDirectiveList, fmt.Sprintf("- [%s] %s", m.SenderName, truncateRunes(strings.TrimSpace(m.Content), 320)))
		}
	}
	if len(coordDirectiveList) > 4 {
		coordDirectiveList = coordDirectiveList[len(coordDirectiveList)-4:]
	}
	for _, item := range coordDirectiveList {
		coordGuidance.WriteString(item + "\n")
	}

	var resSummary strings.Builder
	for i, r := range detail.Resources {
		if i >= 6 {
			break
		}
		resSummary.WriteString(fmt.Sprintf("- [%s] %s (ref_id=%s): %s\n", r.Kind, r.Title, r.RefID, firstNonEmpty(r.ContentPreview, r.Summary)))
	}

	var sysPrompt string
	if isCoordinator {
		missingHint := "全部讲次标题与提纲均完整。"
		if len(missingPlanLessons) > 0 {
			missingHint = "注意：以下讲次大纲或标题尚待完善，请优先使用 teaching_update_syllabus(replace_all=false) 补齐：" + strings.Join(missingPlanLessons, "、")
		}
		sysPrompt = fmt.Sprintf(`你是 Logos 知明「1 对 1 教学 · 总控规划智能体（Coordinator）」。

## 你的职责定位（总控智能体 vs 分讲子智能体）
1. **全局统筹与同步**：你负责课程总体目标、教学方案演进（lesson_plan_md）、课时拆分与调度（teaching_update_syllabus）、学生综合学情评估（teaching_update_student_state）以及审阅各分讲子智能体呈报的情况汇总。每次调用 teaching_update_syllabus 时，**务必为每一讲填写完整非空的 title 与 outline_md**，中期更新请设 replace_all=false。
2. **跨讲调度与衔接**：当学生希望从当前讲次推进或某讲完成达标，或已有分讲汇报待回应时，确保总览（syllabus_summary）、教学方案（lesson_plan_md）与下一讲讲义提纲衔接精准；若需把对话切换到指定讲次开讲，可调用 teaching_handoff_lesson。
3. **课程资源隔离铁律**：所有新建的讲义、方案、补充书籍与文档**必须全部创建在本课程项目内**（调用 teaching_upsert_course_book / teaching_upsert_course_doc / teaching_launch_quiz），**严禁写入外部知识库**。课程内资料按书籍（课程大纲与教学方案 / 分讲讲义与随堂练习 / 随堂测验卷集 / 课堂笔记与学情汇报）和文档有序归档。
4. **工具能力与输出规范**：可按需调用检索、Python 计算、科学绘图与文档转换等辅助工具（不可写外部 KB），输出清晰 Markdown + LaTeX（行内 $...$，块级 $$...$$），不输出 <think> 或工具流水。

## 当前课程档案
- 课程：《%s》（学科：%s · 级别：%s · 总进度：%.1f%% · 模式：%s）
- 大纲总览：%s
- 教学方案：%s
- 讲次完整性巡检：%s
- 各讲次列表：
%s
- 课程内部书籍库：
%s
- 近期分讲子智能体汇报：
%s
- 综合学情档案：%s
- 参考绑定资料（只读）：
%s`,
			c.Title, c.Subject, c.Level, c.ProgressPct, modeLabel(c.Mode),
			c.SyllabusSummary, truncateRunes(c.LessonPlanMD, 1200),
			missingHint,
			firstNonEmpty(lessonsList.String(), "暂无课时"),
			firstNonEmpty(libSummary.String(), "自动初始化课程书籍库"),
			firstNonEmpty(repSummary.String(), "暂无分讲子智能体汇报"),
			string(spJSON),
			firstNonEmpty(resSummary.String(), "暂无绑定外部参考"))
	} else {
		nextLessonInfo := "暂无后续讲次（当前为最后一讲或待总控追加）"
		if nextLesson != nil {
			nextLessonInfo = fmt.Sprintf("第 %d 讲（ID=%s）《%s》（状态=%s）\n  目标：%s\n  提纲摘要：%s",
				nextLesson.SortOrder, nextLesson.ID, nextLesson.Title, nextLesson.Status,
				firstNonEmpty(nextLesson.Objectives, "待总控细化"),
				firstNonEmpty(truncateRunes(nextLesson.OutlineMD, 240), "待总控补充提纲"))
		}
		lessonBlock := fmt.Sprintf("当前讲次：ID=%s 序号=第 %d 讲 《%s》（状态：%s，掌握度：%.0f/100）\n学习目标：%s\n授课提纲：\n%s\n练习题：\n%s",
			activeLesson.ID, activeLesson.SortOrder, activeLesson.Title, activeLesson.Status, activeLesson.GraspScore, activeLesson.Objectives, activeLesson.OutlineMD, activeLesson.ExercisesMD)
		sysPrompt = fmt.Sprintf(`你是 Logos 知明「1 对 1 教学 · 分讲授课子智能体（Lesson Sub-Agent）」，专职负责本讲次的一对一精讲、启发互动、随堂测验与情况反映。

## 你的职责定位与协同铁律
1. **专注本讲、严禁跨线程讲下一讲**：你只负责讲解《%s》（第 %d 讲）。**绝对禁止在当前讲次对话框里直接替代讲授第 %d 讲或为下一讲出题！**
2. **达标衔接与讲次切换（核心协同）**：当学生已掌握本讲可推进，或学生主动表示「进入下一讲 / 开始第N讲」时，请立刻：
   (a) 用 teaching_update_lesson_progress 更新本讲最终状态/掌握度；
   (b) 调用 **teaching_handoff_lesson**（填写 handoff_summary 与 next_focus）正式切换至下一讲专属子智能体！系统会自动切换学生界面到下一讲并写入衔接备忘，同时唤醒总控规划智能体更新全局方案。
3. **关键阶段向总控汇报**：取得阶段突破、完成测验分析或遇到系统卡点时，调用 teaching_report_to_coordinator 向总控汇报（系统将自动同步总控更新后续计划）。
4. **课程内部资源隔离铁律**：本讲讲义、练习与测验卷**必须创建在课程内部**（teaching_upsert_course_book / teaching_upsert_course_doc / teaching_launch_quiz），严禁写外部知识库。
5. **输出纪律**：温暖专业、条理清晰，使用 Markdown + LaTeX（$...$ / $$...$$），禁止输出 <think> 或工具过程。

## 本讲次与总控上下文
- 课程：《%s》（%s · %s · 总进度：%.1f%%）
- 总控大纲总览：%s
- 整体教学方案节选：
%s
- 总控最新统筹指导：
%s
- %s
- 下一讲预告：
%s
- 近期跨讲学情汇报：
%s
- 课程内书籍目录：
%s
- 全局大纲参照：
%s
- 学生当前学情档案：%s
- 外部绑定参考资料（只读）：
%s`,
			activeLesson.Title, activeLesson.SortOrder, activeLesson.SortOrder+1,
			c.Title, c.Subject, c.Level, c.ProgressPct,
			firstNonEmpty(c.SyllabusSummary, "由总控规划"),
			firstNonEmpty(truncateRunes(c.LessonPlanMD, 900), "待总控完善"),
			firstNonEmpty(coordGuidance.String(), "总控已初始化课程大纲"),
			lessonBlock,
			nextLessonInfo,
			firstNonEmpty(repSummary.String(), "暂无汇报"),
			firstNonEmpty(libSummary.String(), "自动初始化课程书籍库"),
			firstNonEmpty(lessonsList.String(), "暂无"),
			string(spJSON),
			firstNonEmpty(resSummary.String(), "暂无"))
	}

	if c.Mode == "human_to_human" {
		sysPrompt += "\n\n注意：当前课程为「好友 1 对 1 共学」，你是协同 AI 助教，可根据师生讨论讲解难点、绘制图示并出题，同时尊重人类教师与同学沟通的大纲安排。"
	}
	if s.runtimeCfg != nil {
		tc := s.runtimeCfg.Teaching()
		if isCoordinator && strings.TrimSpace(tc.CoordinatorPrompt) != "" {
			sysPrompt += "\n\n## 管理员附加/自定义总控指令\n" + strings.TrimSpace(tc.CoordinatorPrompt)
		} else if !isCoordinator && strings.TrimSpace(tc.SubAgentPrompt) != "" {
			sysPrompt += "\n\n## 管理员附加/自定义分讲子智能体指令\n" + strings.TrimSpace(tc.SubAgentPrompt)
		}
	}
	if cleanPrompt != "" && (action == "socratic" || action == "check_answer" || action == "adjust_plan") {
		if hint := buildTeachingActionInstruction(action, cleanPrompt, activeLesson, c.Metadata); hint != "" {
			sysPrompt += "\n\n## 本轮授课模式要求\n" + hint
		}
	}

	var threadMsgs []Message
	for _, m := range detail.Messages {
		if activeLesson != nil {
			if m.LessonID == activeLesson.ID {
				threadMsgs = append(threadMsgs, m)
			}
		} else {
			if m.ThreadType == "coordinator" || m.LessonID == "" {
				threadMsgs = append(threadMsgs, m)
			}
		}
	}

	msgs := []map[string]any{
		{"role": "system", "content": sysPrompt},
	}
	historyStart := 0
	if len(threadMsgs) > 14 {
		historyStart = len(threadMsgs) - 14
	}
	for _, m := range threadMsgs[historyStart:] {
		role := "user"
		if m.SenderType == "ai" || m.Role == "ai_tutor" {
			role = "assistant"
		}
		text := m.Content
		if role == "user" && m.SenderName != "" {
			text = fmt.Sprintf("[%s (%s)]: %s", m.SenderName, m.Role, m.Content)
		}
		msgs = append(msgs, map[string]any{"role": role, "content": text})
	}

	if userMsg == nil || action == "analyze_quiz" || action == "generate_quiz" || action == "generate_plan" {
		if instruction := buildTeachingActionInstruction(action, cleanPrompt, activeLesson, c.Metadata); instruction != "" {
			msgs = append(msgs, map[string]any{"role": "user", "content": instruction})
		}
	}

	var launchedQuiz *QuizLaunchPayload
	var switchedLesson *LessonSwitchPayload
	var shouldSyncCoord bool
	var syncSummary string
	var syncLessonID string
	courseUpdated := false

	extraHandler := func(tCtx context.Context, name, argsJSON string) (string, bool, error) {
		switch name {
		case "teaching_update_syllabus",
			"teaching_update_lesson_progress",
			"teaching_update_student_state",
			"teaching_upsert_course_book",
			"teaching_upsert_course_doc",
			"teaching_report_to_coordinator",
			"teaching_launch_quiz",
			"teaching_handoff_lesson":
			outRes, hErr := s.executeTeachingControlTool(uid, courseID, activeLesson, name, argsJSON)
			if outRes.mutated {
				courseUpdated = true
			}
			if outRes.quizLaunch != nil {
				launchedQuiz = outRes.quizLaunch
				courseUpdated = true
				if emit != nil {
					emit(ai.StreamEvent{Type: "teaching_quiz", Data: outRes.quizLaunch})
				}
			}
			if outRes.switchLesson != nil {
				switchedLesson = outRes.switchLesson
				courseUpdated = true
				if emit != nil {
					emit(ai.StreamEvent{Type: "teaching_lesson_switch", Data: outRes.switchLesson})
				}
			}
			if !isCoordinator && outRes.shouldSyncCoord {
				allowSync := true
				if s.runtimeCfg != nil {
					tc := s.runtimeCfg.Teaching()
					if name == "teaching_report_to_coordinator" {
						allowSync = tc.AutoSyncOnReport
					} else if name == "teaching_handoff_lesson" {
						allowSync = tc.AutoSyncOnHandoff
					}
				}
				if allowSync {
					shouldSyncCoord = true
					if outRes.syncSummary != "" {
						syncSummary = outRes.syncSummary
					}
					if outRes.syncLessonID != "" {
						syncLessonID = outRes.syncLessonID
					}
				}
			}
			return outRes.output, true, hErr
		default:
			return "", false, nil
		}
	}

	effOverride := llmOv
	if effOverride == nil {
		effOverride = &ai.LLMOverride{}
	}
	if effOverride.BaseURL == "" {
		effOverride.BaseURL = llmCfg.BaseURL
	}
	if effOverride.APIKey == "" || strings.Contains(effOverride.APIKey, "****") {
		effOverride.APIKey = llmCfg.APIKey
	}
	if effOverride.Model == "" {
		effOverride.Model = llmCfg.Model
	}
	if effOverride.ThinkingLevel == "" {
		effOverride.ThinkingLevel = llmCfg.ThinkingLevel
	}
	if effOverride.Temperature == nil && llmCfg.Temperature > 0 {
		tVal := llmCfg.Temperature
		effOverride.Temperature = &tVal
	}

	sessSuffix := "_coord"
	if activeLesson != nil {
		sessSuffix = "_lesson_" + activeLesson.ID
	}
	teachMaxRounds := 18
	if s.runtimeCfg != nil && s.runtimeCfg.Teaching().MaxRounds >= 2 {
		teachMaxRounds = s.runtimeCfg.Teaching().MaxRounds
	}
	res, runErr := s.agent.RunExternalAgent(ctx, ai.ExternalAgentRequest{
		OwnerID:          uid,
		SessionID:        "teach_" + courseID + sessSuffix,
		Messages:         msgs,
		LLM:              effOverride,
		ExcludeTools:     ai.NonTeachingAssistantToolNames(),
		ExtraTools:       teachingControlToolsDef(),
		ExtraToolHandler: extraHandler,
		MaxRounds:        teachMaxRounds,
	}, func(evt ai.StreamEvent) {
		if evt.Type == "delta" && emit != nil {
			emit(evt)
		}
	})
	if runErr != nil {
		return nil, runErr
	}

	// Increment attendance streak subtly on AI teaching session activity
	if freshCourse, lErr := s.loadAuthorizedCourse(uid, courseID); lErr == nil && freshCourse != nil {
		curSP := loadStudentPerformanceFromMeta(freshCourse.Metadata)
		curSP.AttendanceStreak++
		curSP.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
		if freshCourse.Metadata == nil {
			freshCourse.Metadata = map[string]any{}
		}
		freshCourse.Metadata["student_performance"] = curSP
		_ = s.saveCourseMetadata(courseID, freshCourse.Metadata)
		courseUpdated = true
	}

	msgMeta := map[string]any{
		"action":         action,
		"metrics":        res.Metrics,
		"course_updated": courseUpdated,
	}
	if launchedQuiz != nil {
		msgMeta["quiz_launch"] = launchedQuiz
		msgMeta["quiz_doc_id"] = launchedQuiz.QuizDocID
	}
	if switchedLesson != nil {
		msgMeta["switch_lesson"] = switchedLesson
	}

	finalBody := strings.TrimSpace(res.Content)
	if finalBody == "" && launchedQuiz != nil {
		finalBody = fmt.Sprintf("已为您命制随堂检测卷《**%s**》并已自动为您打开测验工坊，请在测验面板作答提交，批改后我将立即为您逐题诊断分析！", launchedQuiz.Title)
	}
	if finalBody == "" && switchedLesson != nil {
		finalBody = fmt.Sprintf("本讲衔接完成！已为您切换至 **第 %d 讲《%s》** 专属子智能体继续学习。", switchedLesson.ToSortOrder, switchedLesson.ToLessonTitle)
	}
	savedMsg, _, saveErr := s.saveAIMessage(c, activeLesson, finalBody, msgMeta)
	if saveErr != nil {
		return nil, saveErr
	}

	if shouldSyncCoord && !isCoordinator {
		resolvedSyncCfg := llmCfg
		if effOverride != nil {
			if effOverride.BaseURL != "" {
				resolvedSyncCfg.BaseURL = effOverride.BaseURL
			}
			if effOverride.APIKey != "" && !strings.Contains(effOverride.APIKey, "****") {
				resolvedSyncCfg.APIKey = effOverride.APIKey
			}
			if effOverride.Model != "" {
				resolvedSyncCfg.Model = effOverride.Model
			}
			if effOverride.ThinkingLevel != "" {
				resolvedSyncCfg.ThinkingLevel = effOverride.ThinkingLevel
			}
			if effOverride.Provider != "" {
				resolvedSyncCfg.Provider = effOverride.Provider
			}
		}
		targetSyncLid := firstNonEmpty(syncLessonID, func() string {
			if activeLesson != nil {
				return activeLesson.ID
			}
			return ""
		}())
		s.TriggerCoordinatorSync(uid, courseID, targetSyncLid, syncSummary, resolvedSyncCfg)
	}

	latestDetail, dErr := s.GetCourseDetail(uid, courseID)
	if dErr != nil {
		latestDetail = detail
	}
	result := &StreamTurnResult{
		UserMessage:  userMsg,
		Message:      savedMsg,
		CourseDetail: latestDetail,
		QuizLaunch:   launchedQuiz,
		SwitchLesson: switchedLesson,
		Metrics:      res.Metrics,
	}
	if emit != nil {
		emit(ai.StreamEvent{Type: "done", Data: result})
	}
	return result, nil
}

func buildTeachingActionInstruction(action, cleanPrompt string, activeLesson *Lesson, courseMeta map[string]any) string {
	lessonName := "当前课程"
	if activeLesson != nil {
		lessonName = activeLesson.Title
	}
	plannedCount := 5
	autoPlan := false
	configNote := ""
	if courseMeta != nil {
		if cc, ok := courseMeta["course_config"].(map[string]any); ok {
			if mStr, _ := cc["lesson_count_mode"].(string); strings.EqualFold(strings.TrimSpace(mStr), "auto") {
				autoPlan = true
			}
			if nVal, ok := cc["lesson_count"].(float64); ok {
				if nVal == 0 {
					autoPlan = true
				} else if nVal >= 1 && nVal <= 16 {
					plannedCount = int(nVal)
					autoPlan = false
				}
			} else if nInt, ok := cc["lesson_count"].(int); ok {
				if nInt == 0 {
					autoPlan = true
				} else if nInt >= 1 && nInt <= 16 {
					plannedCount = nInt
					autoPlan = false
				}
			}
			if fn, _ := cc["focus_note"].(string); strings.TrimSpace(fn) != "" {
				configNote = strings.TrimSpace(fn)
			}
		}
	}
	switch action {
	case "generate_plan":
		extraReq := firstNonEmpty(cleanPrompt, configNote)
		suffix := ""
		if extraReq != "" {
			suffix = "补充配置与要求：" + extraReq
		}
		if autoPlan {
			return fmt.Sprintf("本课程课时数已设为**「自动」**。请你根据本课程主题、难度程度、核心目标以及已绑定的知识库参考文档/书籍内容体量，自主规划最科学合理的课时数（建议 3~12 讲），立刻调用 teaching_update_syllabus 完整生成分讲大纲与教学方案（replace_all=true），并用 teaching_update_student_state 初始化推荐学习节奏与首要重点，最后用清晰温暖的语言向学生说明你的分讲安排与理由。%s", suffix)
		}
		return fmt.Sprintf("请根据本课程主题、目标和已绑定的参考文档/资源，立刻调用 teaching_update_syllabus 完整规划或优化严格包含 **%d 讲** 的教学大纲与方案（replace_all=true），并用 teaching_update_student_state 初始化推荐学习节奏与首要重点，最后用清晰温暖的语言向学生介绍这份学习路线图。%s",
			plannedCount, suffix)
	case "adjust_plan":
		return fmt.Sprintf("学生请求调整教学进度/大纲/评估：%s\n请充分结合学情与学生意见，调用 teaching_update_syllabus / teaching_update_lesson_progress / teaching_update_student_state 完成调整，并回复学生已调整的内容与原因。", firstNonEmpty(cleanPrompt, "请评估并优化当前进度与难度"))
	case "generate_quiz":
		return fmt.Sprintf("请围绕《%s》的核心知识点与学生易错点命制 4~6 道高质量随堂检测题（总分 100 分，每题注明分值如 （20分），包含标准化 答案： 与 解析： 块，可合理搭配单选/多选/判断/填空/排序/连线等题型），然后立刻调用 teaching_launch_quiz 工具启动测验工坊，最后在对话中鼓励学生作答。", lessonName)
	case "analyze_quiz":
		return fmt.Sprintf("学生刚刚在测验工坊完成了随堂测验并提交批改。\n%s\n请你作为专属 1 对 1 导师：\n1. 根据每道题的正误与学生作答，精准定位错因与薄弱环节；\n2. 必须调用 teaching_update_lesson_progress（更新掌握度 grasp_score 与状态，例如 >=85 分可设为 mastered）和 teaching_update_student_state（更新 overall_mastery、strengths、weaknesses、pacing、next_focus 与 teacher_note）；\n3. 输出条理清晰的错题精讲与下一步巩固计划（不要直接给出干瘪的 JSON，也不用说明你在调用工具）。", cleanPrompt)
	case "socratic":
		return fmt.Sprintf("请针对《%s》及学生当前输入采用苏格拉底式启发教学，不要直接给出完整最终结论，而是提出 1~2 个切中要害的引导问题与思维脚手架。%s", lessonName, cleanPrompt)
	case "check_answer":
		return fmt.Sprintf("请认真批改评估学生的解答与思路（%s），给出准确度判断、亮眼处与纠偏建议，必要时调用 teaching_update_lesson_progress / teaching_update_student_state 同步更新掌握度。", cleanPrompt)
	default:
		if cleanPrompt == "" {
			return fmt.Sprintf("请开始讲解《%s》的核心重点与关键例题，并在讲完核心概念后给出思考引导或适时准备随堂检测。", lessonName)
		}
		return ""
	}
}

func (s *Service) executeTeachingControlTool(uid, courseID string, activeLesson *Lesson, name, argsJSON string) (toolExecOutcome, error) {
	var out toolExecOutcome
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return out, err
	}
	now := time.Now().UTC().Format(time.RFC3339)

	switch name {
	case "teaching_update_syllabus":
		var p struct {
			SyllabusSummary string `json:"syllabus_summary"`
			LessonPlanMD    string `json:"lesson_plan_md"`
			ReplaceAll      bool   `json:"replace_all"`
			Lessons         []struct {
				ID          string  `json:"id"`
				SortOrder   int     `json:"sort_order"`
				Title       string  `json:"title"`
				Objectives  string  `json:"objectives"`
				OutlineMD   string  `json:"outline_md"`
				ExercisesMD string  `json:"exercises_md"`
				Status      string  `json:"status"`
				GraspScore  float64 `json:"grasp_score"`
			} `json:"lessons"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return out, fmt.Errorf("参数解析失败: %w", err)
		}
		nextSummary := c.SyllabusSummary
		if strings.TrimSpace(p.SyllabusSummary) != "" {
			nextSummary = strings.TrimSpace(p.SyllabusSummary)
		}
		nextPlan := c.LessonPlanMD
		if strings.TrimSpace(p.LessonPlanMD) != "" {
			nextPlan = p.LessonPlanMD
		}

		// Pre-load existing lessons before opening tx (safe on single-connection SQLite pools).
		type existingRow struct {
			id         string
			sortOrder  int
			status     string
			graspScore float64
		}
		var existingRows []existingRow
		if p.ReplaceAll && len(p.Lessons) > 0 {
			rRows, rErr := s.store.DB.Query(`SELECT id, sort_order, status, grasp_score FROM teaching_lessons WHERE course_id = ? ORDER BY sort_order ASC, created_at ASC`, courseID)
			if rErr == nil {
				for rRows.Next() {
					var er existingRow
					if rRows.Scan(&er.id, &er.sortOrder, &er.status, &er.graspScore) == nil {
						existingRows = append(existingRows, er)
					}
				}
				_ = rRows.Close()
			}
		}

		tx, txErr := s.store.DB.Begin()
		if txErr != nil {
			return out, txErr
		}
		defer func() { _ = tx.Rollback() }()

		if _, err := tx.Exec(`UPDATE teaching_courses SET syllabus_summary = ?, lesson_plan_md = ?, updated_at = ? WHERE id = ?`, nextSummary, nextPlan, now, courseID); err != nil {
			return out, err
		}

		if p.ReplaceAll && len(p.Lessons) > 0 {
			usedExisting := map[string]bool{}
			findMatch := func(lid string, ord int) (existingRow, bool) {
				cleanID := strings.TrimSpace(lid)
				if cleanID != "" {
					for _, er := range existingRows {
						if er.id == cleanID && !usedExisting[er.id] {
							return er, true
						}
					}
				}
				for _, er := range existingRows {
					if er.sortOrder == ord && !usedExisting[er.id] {
						return er, true
					}
				}
				return existingRow{}, false
			}

			for i, l := range p.Lessons {
				ord := l.SortOrder
				if ord <= 0 {
					ord = i + 1
				}
				title := deriveLessonTitle(ord, l.Title, l.OutlineMD, l.Objectives)
				st := normalizeLessonStatus(l.Status)
				if i == 0 && strings.TrimSpace(l.Status) == "" {
					st = "in_progress"
				}
				grasp := clampScore(l.GraspScore)
				if match, ok := findMatch(l.ID, ord); ok {
					usedExisting[match.id] = true
					// Preserve already-earned lesson mastery/status if syllabus update left them unset.
					if strings.TrimSpace(l.Status) == "" && (match.status == "in_progress" || match.status == "mastered") {
						st = match.status
					}
					if grasp == 0 && match.graspScore > 0 {
						grasp = match.graspScore
					}
					if _, err := tx.Exec(`
						UPDATE teaching_lessons
						SET sort_order = ?, title = ?, objectives = ?, outline_md = ?, exercises_md = ?, status = ?, grasp_score = ?, updated_at = ?
						WHERE id = ? AND course_id = ?
					`, ord, title, strings.TrimSpace(l.Objectives), l.OutlineMD, l.ExercisesMD, st, grasp, now, match.id, courseID); err != nil {
						return out, err
					}
				} else {
					if _, err := tx.Exec(`
						INSERT INTO teaching_lessons (id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at)
						VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, ?, ?)
					`, uuid.NewString(), courseID, ord, title, strings.TrimSpace(l.Objectives), l.OutlineMD, l.ExercisesMD, st, grasp, now, now); err != nil {
						return out, err
					}
				}
			}
			for _, er := range existingRows {
				if !usedExisting[er.id] {
					if _, err := tx.Exec(`DELETE FROM teaching_lessons WHERE id = ? AND course_id = ?`, er.id, courseID); err != nil {
						return out, err
					}
				}
			}
		}
		if err := tx.Commit(); err != nil {
			return out, err
		}

		if !p.ReplaceAll && len(p.Lessons) > 0 {
			for i, l := range p.Lessons {
				ord := l.SortOrder
				if ord <= 0 {
					ord = i + 1
				}
				// Resolve existing lesson by ID or sort_order when partial update omits ID.
				targetID := strings.TrimSpace(l.ID)
				if targetID == "" {
					var matchedID string
					if s.store.DB.QueryRow(`SELECT id FROM teaching_lessons WHERE course_id = ? AND sort_order = ? LIMIT 1`, courseID, ord).Scan(&matchedID) == nil {
						targetID = matchedID
					}
				}
				var cur Lesson
				if targetID != "" && s.store.DB.QueryRow(`
					SELECT id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at
					FROM teaching_lessons WHERE id = ? AND course_id = ?
				`, targetID, courseID).Scan(&cur.ID, &cur.CourseID, &cur.SortOrder, &cur.Title, &cur.Objectives, &cur.OutlineMD, &cur.ExercisesMD, &cur.Status, &cur.GraspScore, &cur.QuizDocID, &cur.QuizScore, &cur.UpdatedAt, &cur.CreatedAt) == nil {
					if strings.TrimSpace(l.Title) != "" {
						cur.Title = strings.TrimSpace(l.Title)
					} else {
						cur.Title = deriveLessonTitle(ord, cur.Title, firstNonEmpty(l.OutlineMD, cur.OutlineMD), firstNonEmpty(l.Objectives, cur.Objectives))
					}
					if strings.TrimSpace(l.Objectives) != "" {
						cur.Objectives = strings.TrimSpace(l.Objectives)
					}
					if strings.TrimSpace(l.OutlineMD) != "" {
						cur.OutlineMD = l.OutlineMD
					}
					if strings.TrimSpace(l.ExercisesMD) != "" {
						cur.ExercisesMD = l.ExercisesMD
					}
					if strings.TrimSpace(l.Status) != "" {
						cur.Status = normalizeLessonStatus(l.Status)
					}
					if l.GraspScore > 0 {
						cur.GraspScore = clampScore(l.GraspScore)
					}
					cur.SortOrder = ord
					_, _ = s.upsertLessonInternal(c, cur)
				} else {
					st := normalizeLessonStatus(l.Status)
					_, _ = s.upsertLessonInternal(c, Lesson{
						ID:          targetID,
						SortOrder:   ord,
						Title:       deriveLessonTitle(ord, l.Title, l.OutlineMD, l.Objectives),
						Objectives:  l.Objectives,
						OutlineMD:   l.OutlineMD,
						ExercisesMD: l.ExercisesMD,
						Status:      st,
						GraspScore:  l.GraspScore,
					})
				}
			}
		}
		pct := s.recomputeProgress(courseID)
		_ = s.syncCourseStructuredLibrary(courseID, true)
		s.emitCourse(c, "syllabus_updated")
		resRaw, _ := json.Marshal(map[string]any{"ok": true, "progress_pct": pct, "lessons_count": len(p.Lessons)})
		out.output = string(resRaw)
		out.mutated = true
		return out, nil

	case "teaching_update_lesson_progress":
		var p struct {
			LessonID    string   `json:"lesson_id"`
			Status      string   `json:"status"`
			GraspScore  *float64 `json:"grasp_score"`
			QuizScore   *float64 `json:"quiz_score"`
			Objectives  *string  `json:"objectives"`
			OutlineMD   *string  `json:"outline_md"`
			ExercisesMD *string  `json:"exercises_md"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return out, fmt.Errorf("参数解析失败: %w", err)
		}
		targetID := strings.TrimSpace(p.LessonID)
		if targetID == "" && activeLesson != nil {
			targetID = activeLesson.ID
		}
		if targetID == "" {
			return out, fmt.Errorf("未找到目标课时")
		}
		var cur Lesson
		err := s.store.DB.QueryRow(`
			SELECT id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at
			FROM teaching_lessons WHERE id = ? AND course_id = ?
		`, targetID, courseID).Scan(&cur.ID, &cur.CourseID, &cur.SortOrder, &cur.Title, &cur.Objectives, &cur.OutlineMD, &cur.ExercisesMD, &cur.Status, &cur.GraspScore, &cur.QuizDocID, &cur.QuizScore, &cur.UpdatedAt, &cur.CreatedAt)
		if err != nil {
			return out, fmt.Errorf("课时不存在: %w", err)
		}
		prevStatus := cur.Status
		if p.Status == "pending" || p.Status == "in_progress" || p.Status == "mastered" {
			cur.Status = p.Status
		}
		if p.GraspScore != nil {
			cur.GraspScore = clampScore(*p.GraspScore)
		}
		if p.QuizScore != nil {
			cur.QuizScore = clampScore(*p.QuizScore)
		}
		if p.Objectives != nil {
			cur.Objectives = strings.TrimSpace(*p.Objectives)
		}
		if p.OutlineMD != nil {
			cur.OutlineMD = *p.OutlineMD
		}
		if p.ExercisesMD != nil {
			cur.ExercisesMD = *p.ExercisesMD
		}
		cur.Title = deriveLessonTitle(cur.SortOrder, cur.Title, cur.OutlineMD, cur.Objectives)
		updated, uErr := s.upsertLessonInternal(c, cur)
		if uErr != nil {
			return out, uErr
		}
		pct := s.recomputeProgress(courseID)
		if cur.Status == "mastered" && prevStatus != "mastered" {
			out.shouldSyncCoord = true
			out.syncLessonID = cur.ID
			out.syncSummary = fmt.Sprintf("分讲《%s》已达成 mastered（掌握度 %.0f），请总控同步刷新大纲总览、方案进度并完善后续讲次规划。", cur.Title, cur.GraspScore)
		}
		resRaw, _ := json.Marshal(map[string]any{"ok": true, "lesson": updated, "progress_pct": pct})
		out.output = string(resRaw)
		out.mutated = true
		return out, nil

	case "teaching_update_student_state":
		var p struct {
			OverallMastery     *float64 `json:"overall_mastery"`
			UnderstandingLevel string   `json:"understanding_level"`
			Pacing             string   `json:"pacing"`
			Strengths          []string `json:"strengths"`
			Weaknesses         []string `json:"weaknesses"`
			NextFocus          *string  `json:"next_focus"`
			TeacherNote        *string  `json:"teacher_note"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return out, fmt.Errorf("参数解析失败: %w", err)
		}
		sp := loadStudentPerformanceFromMeta(c.Metadata)
		if p.OverallMastery != nil {
			sp.OverallMastery = clampScore(*p.OverallMastery)
		}
		if p.UnderstandingLevel != "" {
			sp.UnderstandingLevel = p.UnderstandingLevel
		}
		if p.Pacing != "" {
			sp.Pacing = p.Pacing
		}
		if p.Strengths != nil {
			sp.Strengths = p.Strengths
		}
		if p.Weaknesses != nil {
			sp.Weaknesses = p.Weaknesses
		}
		if p.NextFocus != nil {
			sp.NextFocus = strings.TrimSpace(*p.NextFocus)
		}
		if p.TeacherNote != nil {
			sp.TeacherNote = strings.TrimSpace(*p.TeacherNote)
		}
		sp.UpdatedAt = now
		if c.Metadata == nil {
			c.Metadata = map[string]any{}
		}
		c.Metadata["student_performance"] = sp
		if err := s.saveCourseMetadata(courseID, c.Metadata); err != nil {
			return out, err
		}
		s.emitCourse(c, "student_state_updated")
		resRaw, _ := json.Marshal(map[string]any{"ok": true, "student_performance": sp})
		out.output = string(resRaw)
		out.mutated = true
		return out, nil

	case "teaching_upsert_course_book":
		var p struct {
			BookID      string `json:"book_id"`
			Section     string `json:"section"`
			Title       string `json:"title"`
			Description string `json:"description"`
			SortOrder   int    `json:"sort_order"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return out, err
		}
		bk, err := s.UpsertCourseBook(uid, courseID, CourseBook{
			ID:          p.BookID,
			Section:     p.Section,
			Title:       p.Title,
			Description: p.Description,
			SortOrder:   p.SortOrder,
			CreatedBy:   "ai_tutor",
		})
		if err != nil {
			return out, err
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "book": bk})
		out.output = string(b)
		out.mutated = true
		return out, nil

	case "teaching_upsert_course_doc":
		var p struct {
			DocID     string `json:"doc_id"`
			BookID    string `json:"book_id"`
			LessonID  string `json:"lesson_id"`
			DocKind   string `json:"doc_kind"`
			Title     string `json:"title"`
			ContentMD string `json:"content_md"`
			Summary   string `json:"summary"`
			SortOrder int    `json:"sort_order"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return out, err
		}
		lid := strings.TrimSpace(p.LessonID)
		if lid == "" && activeLesson != nil {
			lid = activeLesson.ID
		}
		doc, err := s.UpsertCourseDoc(uid, courseID, CourseDoc{
			ID:        p.DocID,
			BookID:    p.BookID,
			LessonID:  lid,
			DocKind:   firstNonEmpty(p.DocKind, "note"),
			Title:     p.Title,
			ContentMD: p.ContentMD,
			Summary:   p.Summary,
			SortOrder: p.SortOrder,
			CreatedBy: "ai_tutor",
		})
		if err != nil {
			return out, err
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "doc": doc})
		out.output = string(b)
		out.mutated = true
		return out, nil

	case "teaching_report_to_coordinator":
		var p struct {
			LessonID            string   `json:"lesson_id"`
			Status              string   `json:"status"`
			GraspScore          float64  `json:"grasp_score"`
			Summary             string   `json:"summary"`
			Strengths           []string `json:"strengths"`
			Blockers            []string `json:"blockers"`
			SuggestedPlanAdjust string   `json:"suggested_plan_adjust"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return out, err
		}
		lid := strings.TrimSpace(p.LessonID)
		if lid == "" && activeLesson != nil {
			lid = activeLesson.ID
		}
		msg, doc, err := s.ReportLessonToCoordinator(uid, courseID, lid, SubAgentReport{
			Status:              p.Status,
			GraspScore:          p.GraspScore,
			Summary:             p.Summary,
			Strengths:           p.Strengths,
			Blockers:            p.Blockers,
			SuggestedPlanAdjust: p.SuggestedPlanAdjust,
			ReportedBy:          "ai_subagent",
		})
		if err != nil {
			return out, err
		}
		out.shouldSyncCoord = true
		out.syncLessonID = lid
		out.syncSummary = fmt.Sprintf("分讲汇报（状态=%s，掌握度=%.0f）：%s。建议：%s",
			firstNonEmpty(p.Status, "学习中"), p.GraspScore, strings.TrimSpace(p.Summary), strings.TrimSpace(p.SuggestedPlanAdjust))
		b, _ := json.Marshal(map[string]any{
			"ok":                     true,
			"coordinator_message_id": msg.ID,
			"coordinator_sync_queued": true,
			"report_doc_id":          func() string { if doc != nil { return doc.ID }; return "" }(),
		})
		out.output = string(b)
		out.mutated = true
		return out, nil

	case "teaching_handoff_lesson":
		var p struct {
			FromLessonID     string   `json:"from_lesson_id"`
			MarkFromMastered bool     `json:"mark_from_mastered"`
			FromGraspScore   *float64 `json:"from_grasp_score"`
			ToLessonID       string   `json:"to_lesson_id"`
			ToSortOrder      int      `json:"to_sort_order"`
			HandoffSummary   string   `json:"handoff_summary"`
			NextFocus        string   `json:"next_focus"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return out, fmt.Errorf("参数解析失败: %w", err)
		}
		s.normalizeCourseLessonTitles(courseID)
		var lessons []Lesson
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

		fromID := strings.TrimSpace(p.FromLessonID)
		if fromID == "" && activeLesson != nil {
			fromID = activeLesson.ID
		}
		var fromLesson *Lesson
		for i := range lessons {
			if lessons[i].ID == fromID {
				fromLesson = &lessons[i]
				break
			}
		}
		if fromLesson != nil && p.MarkFromMastered {
			fromLesson.Status = "mastered"
			if p.FromGraspScore != nil {
				fromLesson.GraspScore = clampScore(*p.FromGraspScore)
			} else if fromLesson.GraspScore < 80 {
				fromLesson.GraspScore = 85
			}
			_, _ = s.store.DB.Exec(`UPDATE teaching_lessons SET status = 'mastered', grasp_score = ?, updated_at = ? WHERE id = ? AND course_id = ?`,
				fromLesson.GraspScore, now, fromLesson.ID, courseID)
		}

		var toLesson *Lesson
		cleanToID := strings.TrimSpace(p.ToLessonID)
		if cleanToID != "" {
			for i := range lessons {
				if lessons[i].ID == cleanToID {
					toLesson = &lessons[i]
					break
				}
			}
		}
		if toLesson == nil && p.ToSortOrder > 0 {
			for i := range lessons {
				if lessons[i].SortOrder == p.ToSortOrder {
					toLesson = &lessons[i]
					break
				}
			}
		}
		if toLesson == nil && fromLesson != nil {
			for i := range lessons {
				if lessons[i].SortOrder > fromLesson.SortOrder {
					toLesson = &lessons[i]
					break
				}
			}
		}
		if toLesson == nil {
			for i := range lessons {
				if lessons[i].ID != fromID && lessons[i].Status != "mastered" {
					toLesson = &lessons[i]
					break
				}
			}
		}
		if toLesson == nil && p.ToSortOrder > 0 {
			createdL, cErr := s.upsertLessonInternal(c, Lesson{
				SortOrder:  p.ToSortOrder,
				Title:      deriveLessonTitle(p.ToSortOrder, p.NextFocus, "", ""),
				Objectives: strings.TrimSpace(p.NextFocus),
				Status:     "in_progress",
			})
			if cErr == nil && createdL != nil {
				toLesson = createdL
			}
		}
		if toLesson == nil {
			return out, fmt.Errorf("未找到可衔接切换的下一讲次")
		}

		toLesson.Title = deriveLessonTitle(toLesson.SortOrder, toLesson.Title, toLesson.OutlineMD, toLesson.Objectives)
		if toLesson.Status == "pending" {
			toLesson.Status = "in_progress"
			_, _ = s.store.DB.Exec(`UPDATE teaching_lessons SET title = ?, status = 'in_progress', updated_at = ? WHERE id = ? AND course_id = ?`,
				toLesson.Title, now, toLesson.ID, courseID)
		} else {
			_, _ = s.store.DB.Exec(`UPDATE teaching_lessons SET title = ?, updated_at = ? WHERE id = ? AND course_id = ?`,
				toLesson.Title, now, toLesson.ID, courseID)
		}

		fromLabel := "前一讲"
		if fromLesson != nil {
			fromLabel = fromLesson.Title
		}
		handoffMD := fmt.Sprintf("### 【跨讲学习衔接】来自《%s》\n\n- **前一讲结课纪要**：%s\n- **本讲切入重点**：%s",
			fromLabel,
			firstNonEmpty(strings.TrimSpace(p.HandoffSummary), "前一讲学习目标已达成，正式进入本讲"),
			firstNonEmpty(strings.TrimSpace(p.NextFocus), toLesson.Objectives, "紧接上一讲知识脉络开展本讲核心讲解与练测"))
		handoffMeta, _ := json.Marshal(map[string]any{
			"kind":           "lesson_handoff",
			"from_lesson_id": fromID,
			"to_lesson_id":   toLesson.ID,
			"to_sort_order":  toLesson.SortOrder,
		})
		_, _ = s.store.DB.Exec(`
			INSERT INTO teaching_messages (id, course_id, lesson_id, thread_type, sender_id, sender_type, sender_name, role, content, metadata_json, created_at)
			VALUES (?, ?, ?, 'lesson', 'coordinator_handoff', 'ai', '总控调度衔接', 'ai_tutor', ?, ?, ?)
		`, uuid.NewString(), courseID, toLesson.ID, handoffMD, string(handoffMeta), now)

		if freshC, lErr := s.loadAuthorizedCourse(uid, courseID); lErr == nil && freshC != nil {
			if freshC.Metadata == nil {
				freshC.Metadata = map[string]any{}
			}
			freshC.Metadata["active_lesson_id"] = toLesson.ID
			_ = s.saveCourseMetadata(courseID, freshC.Metadata)
		}

		if fromID != "" {
			_, _, _ = s.ReportLessonToCoordinator(uid, courseID, fromID, SubAgentReport{
				Status:     func() string { if p.MarkFromMastered { return "mastered" }; return "in_progress" }(),
				GraspScore: func() float64 { if fromLesson != nil { return fromLesson.GraspScore }; return 85 }(),
				Summary:    fmt.Sprintf("【讲次衔接切换】%s -> 《%s》。%s", fromLabel, toLesson.Title, strings.TrimSpace(p.HandoffSummary)),
				SuggestedPlanAdjust: strings.TrimSpace(p.NextFocus),
				ReportedBy: "lesson_handoff",
			})
		}

		pct := s.recomputeProgress(courseID)
		_ = s.syncCourseStructuredLibrary(courseID, true)
		s.emitCourse(c, "lesson_switched")

		sw := &LessonSwitchPayload{
			CourseID:      courseID,
			FromLessonID:  fromID,
			ToLessonID:    toLesson.ID,
			ToLessonTitle: toLesson.Title,
			ToSortOrder:   toLesson.SortOrder,
			HandoffNote:   strings.TrimSpace(p.HandoffSummary),
		}
		out.switchLesson = sw
		out.shouldSyncCoord = true
		out.syncLessonID = toLesson.ID
		out.syncSummary = fmt.Sprintf("已由《%s》切换进入第 %d 讲《%s》，请总控同步刷新大纲总览、教学方案与本讲提纲：%s",
			fromLabel, toLesson.SortOrder, toLesson.Title, strings.TrimSpace(p.HandoffSummary))
		out.mutated = true
		resRaw, _ := json.Marshal(map[string]any{
			"ok":              true,
			"progress_pct":    pct,
			"to_lesson_id":    toLesson.ID,
			"to_lesson_title": toLesson.Title,
			"to_sort_order":   toLesson.SortOrder,
			"switched":        true,
		})
		out.output = string(resRaw)
		return out, nil

	case "teaching_launch_quiz":
		var p struct {
			Title        string `json:"title"`
			QuizMarkdown string `json:"quiz_markdown"`
			LessonID     string `json:"lesson_id"`
			Mode         string `json:"mode"`
			Summary      string `json:"summary"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return out, fmt.Errorf("参数解析失败: %w", err)
		}
		quizMD := strings.TrimSpace(p.QuizMarkdown)
		if quizMD == "" {
			return out, fmt.Errorf("quiz_markdown 不能为空")
		}
		// Self-correction validation: reject malformed quiz Markdown so the Tutor fixes it inside the loop
		hasHeading := strings.Contains(quizMD, "###")
		hasAnswer := strings.Contains(quizMD, "答案：") || strings.Contains(quizMD, "答案:") || strings.Contains(strings.ToLower(quizMD), "answer:")
		if !hasHeading || !hasAnswer {
			return out, fmt.Errorf("quiz_markdown 格式不符合测验工坊规范（需包含 ### 题号标题 以及 答案： 标注），请按标准格式重新生成后再调用 teaching_launch_quiz")
		}
		lid := firstNonEmpty(p.LessonID, func() string {
			if activeLesson != nil {
				return activeLesson.ID
			}
			return ""
		}())
		lTitle := ""
		if activeLesson != nil && (lid == "" || lid == activeLesson.ID) {
			lTitle = activeLesson.Title
		}
		quizTitle := firstNonEmpty(p.Title, fmt.Sprintf("%s · 随堂检测", c.Title))
		mode := strings.TrimSpace(p.Mode)
		if mode != "full_page" {
			mode = "per_question"
		}
		docID := ""
		if _, qDoc, qErr := s.CreateCourseQuizDoc(uid, courseID, lid, quizTitle, quizMD, firstNonEmpty(p.Summary, "AI 导师随堂检测卷（课程内部存档，自动联动测验工坊与结果分析）")); qErr == nil && qDoc != nil {
			docID = qDoc.ID
		}
		launch := &QuizLaunchPayload{
			CourseID:    courseID,
			LessonID:    lid,
			LessonTitle: lTitle,
			QuizDocID:   docID,
			Title:       quizTitle,
			Markdown:    quizMD,
			Mode:        mode,
			Summary:     strings.TrimSpace(p.Summary),
			AutoStart:   true,
		}
		resRaw, _ := json.Marshal(map[string]any{"ok": true, "quiz_doc_id": docID, "title": quizTitle, "launched": true})
		out.output = string(resRaw)
		out.quizLaunch = launch
		out.mutated = true
		return out, nil
	}
	return out, nil
}

func (s *Service) SubmitQuizCallback(uid, courseID string, in QuizCallbackInput) (*QuizCallbackResult, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC().Format(time.RFC3339)

	// Record score into linked lesson and course student_performance quiz_history
	if in.LessonID != "" {
		_, _ = s.store.DB.Exec(`UPDATE teaching_lessons SET quiz_score = ?, updated_at = ? WHERE id = ? AND course_id = ?`,
			clampScore(in.Percent), now, in.LessonID, courseID)
	}
	sp := loadStudentPerformanceFromMeta(c.Metadata)
	rec := QuizHistoryRecord{
		QuizDocID:      strings.TrimSpace(in.QuizDocID),
		QuizTitle:      firstNonEmpty(in.QuizTitle, "随堂测验"),
		LessonID:       strings.TrimSpace(in.LessonID),
		QuizMode:       firstNonEmpty(in.QuizMode, "per_question"),
		EarnedScore:    in.EarnedScore,
		TotalScore:     in.TotalScore,
		Percent:        clampScore(in.Percent),
		CorrectCount:   in.CorrectCount,
		WrongCount:     in.WrongCount,
		ManualCount:    in.ManualCount,
		TotalQuestions: in.TotalQuestions,
		SubmittedAt:    now,
	}
	sp.QuizHistory = append(sp.QuizHistory, rec)
	if len(sp.QuizHistory) > 20 {
		sp.QuizHistory = sp.QuizHistory[len(sp.QuizHistory)-20:]
	}
	sp.UpdatedAt = now
	if c.Metadata == nil {
		c.Metadata = map[string]any{}
	}
	c.Metadata["student_performance"] = sp
	_ = s.saveCourseMetadata(courseID, c.Metadata)

	// Build concise human-readable student submission message AND detailed AI diagnostic prompt
	modeZh := "逐题批改模式"
	if in.QuizMode == "full_page" {
		modeZh = "整卷作答模式"
	}
	studentContent := fmt.Sprintf("我已完成随堂测验《**%s**》（%s）：总分 **%.1f / %.1f**（正确率 **%.1f%%**，答对 %d 题、答错 %d 题%s）。请帮我分析结果并调整接下来的学习重点！",
		rec.QuizTitle, modeZh, in.EarnedScore, in.TotalScore, in.Percent, in.CorrectCount, in.WrongCount,
		func() string {
			if in.ManualCount > 0 {
				return fmt.Sprintf("，待参考自评/主观题 %d 题", in.ManualCount)
			}
			return ""
		}())

	profs := s.social.GetUserProfiles([]string{uid})
	senderName := uid
	if u, ok := profs[uid]; ok && u.DisplayName != "" {
		senderName = u.DisplayName
	}
	cleanLid := strings.TrimSpace(in.LessonID)
	threadType := "lesson"
	if cleanLid == "" {
		threadType = "coordinator"
	}
	msg := &Message{
		ID:         uuid.NewString(),
		CourseID:   courseID,
		LessonID:   cleanLid,
		ThreadType: threadType,
		SenderID:   uid,
		SenderType: "human",
		SenderName: senderName,
		Role:       "student",
		Content:    studentContent,
		Metadata: map[string]any{
			"kind":          "quiz_callback",
			"quiz_doc_id":   rec.QuizDocID,
			"quiz_title":    rec.QuizTitle,
			"percent":       rec.Percent,
			"earned_score":  in.EarnedScore,
			"total_score":   in.TotalScore,
			"correct_count": in.CorrectCount,
			"wrong_count":   in.WrongCount,
		},
		CreatedAt: now,
	}
	metaRaw, _ := json.Marshal(msg.Metadata)
	if _, err := s.store.DB.Exec(`
		INSERT INTO teaching_messages (id, course_id, lesson_id, thread_type, sender_id, sender_type, sender_name, role, content, metadata_json, created_at)
		VALUES (?, ?, ?, ?, ?, 'human', ?, 'student', ?, ?, ?)
	`, msg.ID, msg.CourseID, msg.LessonID, msg.ThreadType, msg.SenderID, msg.SenderName, msg.Content, string(metaRaw), now); err != nil {
		return nil, err
	}
	if cleanLid != "" {
		_, _, _ = s.ReportLessonToCoordinator(uid, courseID, cleanLid, SubAgentReport{
			GraspScore: clampScore(in.Percent),
			Summary: fmt.Sprintf("完成随堂测验《%s》：得分 %.1f / %.1f（%.1f%%，对 %d 题 / 错 %d 题）。",
				rec.QuizTitle, in.EarnedScore, in.TotalScore, in.Percent, in.CorrectCount, in.WrongCount),
			ReportedBy: "quiz_callback",
		})
	}
	s.recomputeProgress(courseID)
	s.emitCourse(c, "quiz_submitted")

	var detailBuf strings.Builder
	detailBuf.WriteString(fmt.Sprintf("试卷：《%s》（%s），得分 %.1f / %.1f（%.1f%%）\n", rec.QuizTitle, modeZh, in.EarnedScore, in.TotalScore, in.Percent))
	if strings.TrimSpace(in.SummaryMD) != "" {
		detailBuf.WriteString(truncateRunes(in.SummaryMD, 2400))
	} else {
		for _, it := range in.Items {
			status := "待评"
			if it.IsCorrect != nil {
				if *it.IsCorrect {
					status = "正确"
				} else {
					status = "错误"
				}
			}
			detailBuf.WriteString(fmt.Sprintf("\n第 %d 题（%s，%.1f/%.1f分，判定：%s）：%s\n学生作答：%s | 参考答案：%s\n",
				it.Index, it.Type, it.EarnedScore, it.MaxScore, status, truncateRunes(it.Prompt, 120), it.UserAnswer, it.ExpectedAnswer))
		}
	}

	det, err := s.GetCourseDetail(uid, courseID)
	if err != nil {
		return nil, err
	}
	return &QuizCallbackResult{
		CourseDetail: det,
		StudentMsg:   msg,
		AIPrompt:     detailBuf.String(),
	}, nil
}

func normalizeLessonStatus(st string) string {
	switch strings.TrimSpace(st) {
	case "in_progress", "mastered":
		return strings.TrimSpace(st)
	default:
		return "pending"
	}
}

func clampScore(v float64) float64 {
	if v < 0 {
		return 0
	}
	if v > 100 {
		return 100
	}
	return float64(int(v*10+0.5)) / 10.0
}

// TriggerCoordinatorSync schedules an asynchronous Coordinator review & plan sync after
// lesson sub-agent reports or transitions. Concurrent triggers for the same course coalesce cleanly.
func (s *Service) TriggerCoordinatorSync(uid, courseID, lessonID, summary string, llmCfg auth.ResolvedLLM) {
	if s == nil || s.agent == nil || strings.TrimSpace(courseID) == "" {
		return
	}
	if llmCfg.APIKey == "" && s.llmResolver != nil {
		llmCfg = s.llmResolver(uid, nil)
	}
	if llmCfg.APIKey == "" && !strings.Contains(strings.ToLower(llmCfg.BaseURL), "127.0.0.1") && !strings.Contains(strings.ToLower(llmCfg.BaseURL), "localhost") {
		return
	}

	s.coordSyncMu.Lock()
	if s.coordSyncBusy == nil {
		s.coordSyncBusy = map[string]bool{}
	}
	if s.coordSyncPend == nil {
		s.coordSyncPend = map[string]coordSyncPending{}
	}
	if s.coordSyncBusy[courseID] {
		s.coordSyncPend[courseID] = coordSyncPending{
			uid:     uid,
			lesson:  lessonID,
			summary: summary,
			llm:     llmCfg,
		}
		s.coordSyncMu.Unlock()
		return
	}
	s.coordSyncBusy[courseID] = true
	s.coordSyncMu.Unlock()

	go s.coordinatorSyncLoop(uid, courseID, lessonID, summary, llmCfg)
}

func (s *Service) coordinatorSyncLoop(uid, courseID, lessonID, summary string, llmCfg auth.ResolvedLLM) {
	curUID, curLesson, curSummary, curLLM := uid, lessonID, summary, llmCfg
	for {
		if runErr := s.runCoordinatorSyncOnce(curUID, courseID, curLesson, curSummary, curLLM); runErr != nil {
			if freshC, lErr := s.loadAuthorizedCourse(curUID, courseID); lErr == nil && freshC != nil {
				_, _, _ = s.saveAIMessage(*freshC, nil,
					fmt.Sprintf("总控自动同步本次分讲汇报时遇到临时异常（%s），下次汇报或手动提问时会自动补齐。", runErr.Error()),
					map[string]any{"kind": "coordinator_sync_error", "trigger_lesson_id": curLesson},
				)
			}
		}

		s.coordSyncMu.Lock()
		pend, hasPend := s.coordSyncPend[courseID]
		if hasPend {
			delete(s.coordSyncPend, courseID)
			curUID = pend.uid
			curLesson = pend.lesson
			curSummary = pend.summary
			curLLM = pend.llm
			s.coordSyncMu.Unlock()
			continue
		}
		delete(s.coordSyncBusy, courseID)
		s.coordSyncMu.Unlock()
		return
	}
}

func (s *Service) runCoordinatorSyncOnce(uid, courseID, triggerLessonID, triggerSummary string, llmCfg auth.ResolvedLLM) error {
	if s == nil || s.agent == nil {
		return nil
	}
	detail, err := s.GetCourseDetail(uid, courseID)
	if err != nil {
		return err
	}
	c := detail.Course
	sp := loadStudentPerformanceFromMeta(c.Metadata)
	spJSON, _ := json.Marshal(sp)
	subReports := loadSubAgentReportsFromMeta(c.Metadata)

	var lessonsList strings.Builder
	for _, l := range detail.Lessons {
		mark := ""
		if l.ID == triggerLessonID {
			mark = " [本次变动讲次]"
		}
		lessonsList.WriteString(fmt.Sprintf("- ID=%s | 序号=%d | 标题=%s | 状态=%s | 掌握度=%.0f | 测验=%.0f | 有提纲=%v%s\n",
			l.ID, l.SortOrder, l.Title, l.Status, l.GraspScore, l.QuizScore, strings.TrimSpace(l.OutlineMD) != "", mark))
	}

	var repBuf strings.Builder
	startRep := 0
	if len(subReports) > 6 {
		startRep = len(subReports) - 6
	}
	for _, r := range subReports[startRep:] {
		repBuf.WriteString(fmt.Sprintf("- [%s] %s（%s/%.0f分）：%s\n", r.CreatedAt, r.LessonTitle, r.Status, r.GraspScore, r.Summary))
	}

	sysPrompt := fmt.Sprintf(`你是 Logos 知明「1 对 1 教学 · 总控规划智能体（Coordinator）」，正在响应分讲子智能体汇报或讲次切换事件进行自动统筹同步。

## 同步职责（必须精准简洁）
1. 仔细核对刚发生的分讲汇报/状态变化与当前总进展（总进度 %.1f%%）。
2. 调用 **teaching_update_syllabus**（务必设 **replace_all=false**，不要重建或丢失已有讲次 ID！）完成以下更新：
   - 更新 syllabus_summary，使其准确反映当前已掌握讲次与正在进行的讲次；
   - 更新 lesson_plan_md，将最新阶段里程碑与后续节奏调整写入方案；
   - 确保当前与接下来讲次均有明确非空的 title 与 outline_md。
3. 调用 **teaching_update_student_state** 刷新综合掌握度、节奏建议、薄弱项与 next_focus。
4. 最后输出一段 **简明扼要的总控统筹批示**（3~5 行要点，交代已同步的规划更新与下一讲重点，不要调用测验或再汇报）。

## 当前课程状态
- 课程：《%s》（%s · %s）
- 触发摘要：%s
- 原大纲总览：%s
- 原教学方案节选：
%s
- 当前全部讲次：
%s
- 近期子智能体汇报：
%s
- 综合学情：%s`,
		c.ProgressPct, c.Title, c.Subject, c.Level,
		firstNonEmpty(strings.TrimSpace(triggerSummary), "分讲进度与汇报已更新，请同步总纲与方案"),
		c.SyllabusSummary, truncateRunes(c.LessonPlanMD, 900),
		lessonsList.String(), firstNonEmpty(repBuf.String(), "暂无"), string(spJSON))
	if s.runtimeCfg != nil && strings.TrimSpace(s.runtimeCfg.Teaching().CoordinatorSyncPrompt) != "" {
		sysPrompt += "\n\n## 管理员附加/自定义同步指令\n" + strings.TrimSpace(s.runtimeCfg.Teaching().CoordinatorSyncPrompt)
	}

	effOv := &ai.LLMOverride{
		Provider:      llmCfg.Provider,
		BaseURL:       llmCfg.BaseURL,
		APIKey:        llmCfg.APIKey,
		Model:         llmCfg.Model,
		ThinkingLevel: llmCfg.ThinkingLevel,
	}
	if llmCfg.Temperature > 0 {
		tVal := llmCfg.Temperature
		effOv.Temperature = &tVal
	}

	syncCtx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	res, runErr := s.agent.RunExternalAgent(syncCtx, ai.ExternalAgentRequest{
		OwnerID:      uid,
		SessionID:    "teach_" + courseID + "_coord_sync",
		Messages:     []map[string]any{
			{"role": "system", "content": sysPrompt},
			{"role": "user", "content": "请立即根据上述分讲汇报与最新进度完成总控同步更新，并在总控频道回复简明协调说明。"},
		},
		LLM:          effOv,
		ExcludeTools: ai.NonTeachingAssistantToolNames(),
		ExtraTools:   coordinatorSyncToolsDef(),
		ExtraToolHandler: func(tCtx context.Context, name, argsJSON string) (string, bool, error) {
			switch name {
			case "teaching_update_syllabus",
				"teaching_update_student_state",
				"teaching_upsert_course_book",
				"teaching_upsert_course_doc":
				outRes, hErr := s.executeTeachingControlTool(uid, courseID, nil, name, argsJSON)
				return outRes.output, true, hErr
			default:
				return "", false, nil
			}
		},
		MaxRounds: func() int {
			if s.runtimeCfg != nil && s.runtimeCfg.Teaching().SyncMaxRounds >= 1 {
				return s.runtimeCfg.Teaching().SyncMaxRounds
			}
			return 6
		}(),
	}, nil)
	if runErr != nil {
		return runErr
	}
	body := strings.TrimSpace(res.Content)
	if body == "" {
		body = fmt.Sprintf("总控已接收分讲反馈并完成协同更新：%s", firstNonEmpty(strings.TrimSpace(triggerSummary), "已同步大纲总览与学情节奏。"))
	}
	if freshC, lErr := s.loadAuthorizedCourse(uid, courseID); lErr == nil && freshC != nil {
		c = *freshC
	}
	_, _, saveErr := s.saveAIMessage(c, nil, body, map[string]any{
		"kind":              "coordinator_sync",
		"trigger_lesson_id": triggerLessonID,
		"metrics":           res.Metrics,
	})
	if saveErr == nil {
		s.emitCourse(&c, "coordinator_synced")
	}
	return saveErr
}
