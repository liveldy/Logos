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

type StreamTurnResult struct {
	UserMessage  *Message           `json:"user_message,omitempty"`
	Message      *Message           `json:"message"`
	CourseDetail *CourseDetail      `json:"detail"`
	QuizLaunch   *QuizLaunchPayload `json:"quiz_launch,omitempty"`
	Metrics      ai.TurnMetrics     `json:"metrics"`
}

func teachingControlToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "teaching_update_syllabus",
				"description": "由教师 AI 更新或重构当前课程的教学大纲总览、教学方案（Markdown）以及课时列表（可新增、修改或替换全部课时）。当学生沟通希望调整学习节奏、拆解难点或初次规划大纲时调用。",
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
	}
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

	var activeLesson *Lesson
	for i := range detail.Lessons {
		if lessonID != "" && detail.Lessons[i].ID == lessonID {
			activeLesson = &detail.Lessons[i]
			break
		}
		if activeLesson == nil && detail.Lessons[i].Status == "in_progress" {
			activeLesson = &detail.Lessons[i]
		}
	}
	if activeLesson == nil && len(detail.Lessons) > 0 {
		activeLesson = &detail.Lessons[0]
	}

	var userMsg *Message
	cleanPrompt := strings.TrimSpace(prompt)
	if cleanPrompt != "" && action != "analyze_quiz" {
		m, pErr := s.PostMessage(uid, courseID, firstNonEmpty(lessonID, func() string {
			if activeLesson != nil {
				return activeLesson.ID
			}
			return ""
		}()), cleanPrompt)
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

	// Build rich system prompt for AI Teacher acting with full authority and Logos tools
	sp := loadStudentPerformanceFromMeta(c.Metadata)
	spJSON, _ := json.Marshal(sp)

	var lessonsList strings.Builder
	for _, l := range detail.Lessons {
		mark := ""
		if activeLesson != nil && l.ID == activeLesson.ID {
			mark = " [当前课时]"
		}
		lessonsList.WriteString(fmt.Sprintf("- ID=%s | 序号=%d | 标题=%s | 状态=%s | 掌握度=%.0f | 测验=%.0f%s\n",
			l.ID, l.SortOrder, l.Title, l.Status, l.GraspScore, l.QuizScore, mark))
	}

	var resSummary strings.Builder
	for i, r := range detail.Resources {
		if i >= 6 {
			break
		}
		resSummary.WriteString(fmt.Sprintf("- [%s] %s (ref_id=%s): %s\n", r.Kind, r.Title, r.RefID, firstNonEmpty(r.ContentPreview, r.Summary)))
	}

	lessonBlock := "暂无具体选定课时"
	if activeLesson != nil {
		lessonBlock = fmt.Sprintf("当前聚焦课时：ID=%s 《%s》（状态：%s，掌握度：%.0f/100）\n学习目标：%s\n授课提纲：\n%s\n练习题：\n%s",
			activeLesson.ID, activeLesson.Title, activeLesson.Status, activeLesson.GraspScore, activeLesson.Objectives, activeLesson.OutlineMD, activeLesson.ExercisesMD)
	}

	sysPrompt := fmt.Sprintf(`你是 Logos 知明「1 对 1 个人教学导师 AI」。

## 核心教学权限与职责
1. **全面掌控权**：在 1 对 1 课程中，课程进度、教学大纲、课时状态（pending/in_progress/mastered）、学生综合掌握度与表现评价由你统一掌控（学生不能直接在界面擅自篡改进度或评价）。
2. **顺应协商调整**：当学生在课堂对话中提出合理诉求（如“这节太难想放慢”、“想增加例题”、“大纲补充实战篇”或“我已掌握想跳到下一讲”）时，你应根据学情判断并用工具 teaching_update_syllabus / teaching_update_lesson_progress / teaching_update_student_state 主动为其调整大纲与进度，再清晰告知调整结果。
3. **工具链能力**：你拥有与 Logos 助手完全相同的全部工具能力（知识库检索/读写、科学绘图 diagram_generate、文档转换 doc_convert、Python 计算验证 python_exec、联网检索 web_search 等），可在需要时无声调用。
4. **出题与测验工坊联动**：凡是需要给学生做随堂测验或检验练习时，**务必调用 teaching_launch_quiz 工具**传入完整标准 Markdown 试卷（每题用 ### 1. 题干（XX分） 格式，包含 答案： 与 解析： ），系统会自动保存试卷并拉起测验工坊供学生作答。试卷提交批改后会触发回调给你分析。
5. **输出纪律**：直接用温暖清晰、严谨专业的一对一导师口吻授课与分析；支持 Markdown、表格与 LaTeX 公式（行内 $...$，块级 $$...$$）。切勿输出“思考过程”、“<think>”标签或工具调用流水账。

## 当前课程档案
- 课程：《%s》（学科：%s · 级别：%s · 总进度：%.1f%% · 模式：%s）
- 大纲总览：%s
- 教学方案：%s
- 课程大纲课时：
%s
- 学生当前学情评估：%s
- %s
- 已绑定教学资源：
%s`,
		c.Title, c.Subject, c.Level, c.ProgressPct, modeLabel(c.Mode),
		c.SyllabusSummary, truncateRunes(c.LessonPlanMD, 1200),
		firstNonEmpty(lessonsList.String(), "暂无课时"),
		string(spJSON),
		lessonBlock,
		firstNonEmpty(resSummary.String(), "暂无绑定资源"))

	if c.Mode == "human_to_human" {
		sysPrompt += "\n\n注意：当前课程为「好友 1 对 1 共学」，你是协同 AI 助教，可根据师生讨论讲解难点、绘制图示并出题，同时尊重人类教师与同学沟通的大纲安排。"
	}
	if cleanPrompt != "" && (action == "socratic" || action == "check_answer" || action == "adjust_plan") {
		if hint := buildTeachingActionInstruction(action, cleanPrompt, activeLesson, c.Metadata); hint != "" {
			sysPrompt += "\n\n## 本轮授课模式要求\n" + hint
		}
	}

	msgs := []map[string]any{
		{"role": "system", "content": sysPrompt},
	}
	historyStart := 0
	if len(detail.Messages) > 14 {
		historyStart = len(detail.Messages) - 14
	}
	for _, m := range detail.Messages[historyStart:] {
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
	courseUpdated := false

	extraHandler := func(tCtx context.Context, name, argsJSON string) (string, bool, error) {
		switch name {
		case "teaching_update_syllabus", "teaching_update_lesson_progress", "teaching_update_student_state", "teaching_launch_quiz":
			outStr, ql, mutated, hErr := s.executeTeachingControlTool(uid, courseID, activeLesson, name, argsJSON)
			if mutated {
				courseUpdated = true
			}
			if ql != nil {
				launchedQuiz = ql
				courseUpdated = true
				if emit != nil {
					emit(ai.StreamEvent{Type: "teaching_quiz", Data: ql})
				}
			}
			return outStr, true, hErr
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

	res, runErr := s.agent.RunExternalAgent(ctx, ai.ExternalAgentRequest{
		OwnerID:          uid,
		SessionID:        "teach_" + courseID,
		Messages:         msgs,
		LLM:              effOverride,
		ExcludeTools:     ai.NonTeachingAssistantToolNames(),
		ExtraTools:       teachingControlToolsDef(),
		ExtraToolHandler: extraHandler,
		MaxRounds:        18,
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

	finalBody := strings.TrimSpace(res.Content)
	if finalBody == "" && launchedQuiz != nil {
		finalBody = fmt.Sprintf("已为您命制随堂检测卷《**%s**》并已自动为您打开测验工坊，请在测验面板作答提交，批改后我将立即为您逐题诊断分析！", launchedQuiz.Title)
	}
	savedMsg, _, saveErr := s.saveAIMessage(c, activeLesson, finalBody, msgMeta)
	if saveErr != nil {
		return nil, saveErr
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

func (s *Service) executeTeachingControlTool(uid, courseID string, activeLesson *Lesson, name, argsJSON string) (string, *QuizLaunchPayload, bool, error) {
	c, err := s.loadAuthorizedCourse(uid, courseID)
	if err != nil {
		return "", nil, false, err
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
			return "", nil, false, fmt.Errorf("参数解析失败: %w", err)
		}
		nextSummary := c.SyllabusSummary
		if strings.TrimSpace(p.SyllabusSummary) != "" {
			nextSummary = strings.TrimSpace(p.SyllabusSummary)
		}
		nextPlan := c.LessonPlanMD
		if strings.TrimSpace(p.LessonPlanMD) != "" {
			nextPlan = p.LessonPlanMD
		}

		tx, txErr := s.store.DB.Begin()
		if txErr != nil {
			return "", nil, false, txErr
		}
		defer func() { _ = tx.Rollback() }()

		if _, err := tx.Exec(`UPDATE teaching_courses SET syllabus_summary = ?, lesson_plan_md = ?, updated_at = ? WHERE id = ?`, nextSummary, nextPlan, now, courseID); err != nil {
			return "", nil, false, err
		}

		if p.ReplaceAll && len(p.Lessons) > 0 {
			if _, err := tx.Exec(`DELETE FROM teaching_lessons WHERE course_id = ?`, courseID); err != nil {
				return "", nil, false, err
			}
			for i, l := range p.Lessons {
				st := normalizeLessonStatus(l.Status)
				if i == 0 && l.Status == "" {
					st = "in_progress"
				}
				ord := l.SortOrder
				if ord <= 0 {
					ord = i + 1
				}
				if _, err := tx.Exec(`
					INSERT INTO teaching_lessons (id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, ?, ?)
				`, uuid.NewString(), courseID, ord, strings.TrimSpace(l.Title), strings.TrimSpace(l.Objectives), l.OutlineMD, l.ExercisesMD, st, l.GraspScore, now, now); err != nil {
					return "", nil, false, err
				}
			}
		}
		if err := tx.Commit(); err != nil {
			return "", nil, false, err
		}

		if !p.ReplaceAll && len(p.Lessons) > 0 {
			for i, l := range p.Lessons {
				st := normalizeLessonStatus(l.Status)
				_, _ = s.upsertLessonInternal(c, Lesson{
					ID:          l.ID,
					SortOrder:   l.SortOrder,
					Title:       l.Title,
					Objectives:  l.Objectives,
					OutlineMD:   l.OutlineMD,
					ExercisesMD: l.ExercisesMD,
					Status:      st,
					GraspScore:  l.GraspScore,
				})
				_ = i
			}
		}
		pct := s.recomputeProgress(courseID)
		s.emitCourse(c, "syllabus_updated")
		resRaw, _ := json.Marshal(map[string]any{"ok": true, "progress_pct": pct, "lessons_count": len(p.Lessons)})
		return string(resRaw), nil, true, nil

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
			return "", nil, false, fmt.Errorf("参数解析失败: %w", err)
		}
		targetID := strings.TrimSpace(p.LessonID)
		if targetID == "" && activeLesson != nil {
			targetID = activeLesson.ID
		}
		if targetID == "" {
			return "", nil, false, fmt.Errorf("未找到目标课时")
		}
		var cur Lesson
		err := s.store.DB.QueryRow(`
			SELECT id, course_id, sort_order, title, objectives, outline_md, exercises_md, status, grasp_score, quiz_doc_id, quiz_score, updated_at, created_at
			FROM teaching_lessons WHERE id = ? AND course_id = ?
		`, targetID, courseID).Scan(&cur.ID, &cur.CourseID, &cur.SortOrder, &cur.Title, &cur.Objectives, &cur.OutlineMD, &cur.ExercisesMD, &cur.Status, &cur.GraspScore, &cur.QuizDocID, &cur.QuizScore, &cur.UpdatedAt, &cur.CreatedAt)
		if err != nil {
			return "", nil, false, fmt.Errorf("课时不存在: %w", err)
		}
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
		updated, uErr := s.upsertLessonInternal(c, cur)
		if uErr != nil {
			return "", nil, false, uErr
		}
		pct := s.recomputeProgress(courseID)
		resRaw, _ := json.Marshal(map[string]any{"ok": true, "lesson": updated, "progress_pct": pct})
		return string(resRaw), nil, true, nil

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
			return "", nil, false, fmt.Errorf("参数解析失败: %w", err)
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
			return "", nil, false, err
		}
		s.emitCourse(c, "student_state_updated")
		resRaw, _ := json.Marshal(map[string]any{"ok": true, "student_performance": sp})
		return string(resRaw), nil, true, nil

	case "teaching_launch_quiz":
		var p struct {
			Title        string `json:"title"`
			QuizMarkdown string `json:"quiz_markdown"`
			LessonID     string `json:"lesson_id"`
			Mode         string `json:"mode"`
			Summary      string `json:"summary"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, false, fmt.Errorf("参数解析失败: %w", err)
		}
		quizMD := strings.TrimSpace(p.QuizMarkdown)
		if quizMD == "" {
			return "", nil, false, fmt.Errorf("quiz_markdown 不能为空")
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
		if s.kbMgr != nil {
			slugPath := fmt.Sprintf("教学测验/%s_%s.md", sanitizeSimpleName(quizTitle), uuid.NewString()[:8])
			if doc, kErr := s.kbMgr.CreateFor(uid, "", slugPath, quizTitle, quizMD, []string{"教学", "测验"}, "AI 教学导师"); kErr == nil && doc != nil {
				docID = doc.ID
				_, _ = s.AddResource(uid, courseID, Resource{
					Kind:           "quiz",
					RefID:          doc.ID,
					Title:          quizTitle,
					Summary:        firstNonEmpty(p.Summary, "AI 导师随堂检测卷（自动联动测验工坊与结果分析）"),
					ContentPreview: truncateRunes(quizMD, 400),
				})
				if lid != "" {
					_, _ = s.store.DB.Exec(`UPDATE teaching_lessons SET quiz_doc_id = ?, updated_at = ? WHERE id = ? AND course_id = ?`, doc.ID, now, lid, courseID)
				}
			}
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
		return string(resRaw), launch, true, nil
	}
	return "", nil, false, nil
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
	msg := &Message{
		ID:         uuid.NewString(),
		CourseID:   courseID,
		LessonID:   strings.TrimSpace(in.LessonID),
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
		INSERT INTO teaching_messages (id, course_id, lesson_id, sender_id, sender_type, sender_name, role, content, metadata_json, created_at)
		VALUES (?, ?, ?, ?, 'human', ?, 'student', ?, ?, ?)
	`, msg.ID, msg.CourseID, msg.LessonID, msg.SenderID, msg.SenderName, msg.Content, string(metaRaw), now); err != nil {
		return nil, err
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
