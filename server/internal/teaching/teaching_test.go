package teaching

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/social"
	"logos-server/internal/tools"
)

func seedUser(t *testing.T, store *db.Store, id string) {
	t.Helper()
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := store.DB.Exec(`
		INSERT INTO users (id, username, display_name, email, password_hash, created_at, updated_at)
		VALUES (?, ?, ?, ?, 'x', ?, ?)
	`, id, id, "同学_"+id, id+"@example.com", now, now); err != nil {
		t.Fatalf("seed user failed: %v", err)
	}
}

func TestTeachingWorkflowAndAIPlanQuiz(t *testing.T) {
	tmp := t.TempDir()
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer store.Close()

	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load failed: %v", err)
	}
	cfg.CloudMode = true
	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager failed: %v", err)
	}

	seedUser(t, store, "u1")
	seedUser(t, store, "u2")
	soc := social.NewService(store, nil)
	req, _ := soc.SendRequest("u1", "u2", "learn together")
	_ = soc.RespondRequest("u2", req.ID, "accept")

	svc := NewService(store, kbMgr, soc, nil)

	// Human-to-human 1-on-1 course between friends
	det, err := svc.CreateCourse("u1", CreateCourseInput{
		Title:      "线性代数 1对1 特训",
		Subject:    "数学",
		Goal:       "掌握特征值与相似对角化",
		Mode:       "human_to_human",
		RoleOwner:  "student",
		PeerUserID: "u2",
	})
	if err != nil || len(det.Lessons) != 3 {
		t.Fatalf("CreateCourse failed: %v, det=%#v", err, det)
	}

	// Peer friend u2 can post message and update lesson mastery
	msg, err := svc.PostMessage("u2", det.Course.ID, det.Lessons[0].ID, "今天先梳理向量空间基与维数")
	if err != nil || msg.Role != "teacher" {
		t.Fatalf("PostMessage failed: %v msg=%#v", err, msg)
	}
	det.Lessons[0].Status = "mastered"
	det.Lessons[0].GraspScore = 95
	if _, err := svc.UpsertLesson("u2", det.Course.ID, det.Lessons[0]); err != nil {
		t.Fatalf("UpsertLesson failed: %v", err)
	}

	// Mock LLM for GeneratePlanWithAI and Quiz generation
	aiSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload map[string]any
		_ = json.NewDecoder(r.Body).Decode(&payload)
		content := `{"syllabus_summary":"四讲突破特征值","lesson_plan_md":"# 教学方案","lessons":[{"title":"第1讲 · 行列式与矩阵","objectives":"熟练计算矩阵逆","outline_md":"核心要点","exercises_md":"习题1"},{"title":"第2讲 · 特征值与对角化","objectives":"掌握特征方程","outline_md":"推导","exercises_md":"习题2"}]}`
		if msgs, ok := payload["messages"].([]any); ok && len(msgs) > 0 {
			if m0, ok := msgs[0].(map[string]any); ok {
				if s, _ := m0["content"].(string); s != "" && len(s) > 10 && s[0:6] == "你是" {
					if m0["content"].(string) == "你是测验命题专家。请基于当前课程大纲与课时重点，直接输出符合 Logos 测验工坊标准的纯 Markdown 测验试卷（包含单选题/多选题/判断题/填空或排序题、分值标记如（10分）、以及每题后的标准化「答案：」与「解析：」块），不要输出额外闲聊。" {
						content = "# 随堂检测卷\n\n### 1. 设 $A$ 为 $n$ 阶方阵，若 $A$ 可相似对角化，则（10分）\n- A. $A$ 必须可逆\n- B. $A$ 有 $n$ 个线性无关特征向量\n答案：B\n解析：可相似对角化充要条件。"
					}
				}
			}
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{"message": map[string]any{"content": content}}},
		})
	}))
	defer aiSrv.Close()

	eff := auth.ResolvedLLM{BaseURL: aiSrv.URL, APIKey: "sk-test", Model: "test-model"}
	detPlan, err := svc.GeneratePlanWithAI(context.Background(), "u1", det.Course.ID, eff, "")
	if err != nil || len(detPlan.Lessons) != 2 {
		t.Fatalf("GeneratePlanWithAI failed: %v", err)
	}

	aiMsg, quizDoc, err := svc.InvokeAITutor(context.Background(), "u1", det.Course.ID, eff, "generate_quiz", detPlan.Lessons[0].ID, "")
	if err != nil || aiMsg == nil || quizDoc == nil {
		t.Fatalf("InvokeAITutor generate_quiz failed: err=%v, msg=%v, doc=%v", err, aiMsg, quizDoc)
	}
	if kbBooks, _ := kbMgr.ListBooksFor("u1"); len(kbBooks) != 0 {
		t.Fatalf("expected 0 external KB books during teaching quiz creation, got %d", len(kbBooks))
	}
	if kbDocs, _ := kbMgr.ListFor("u1"); len(kbDocs) != 0 {
		t.Fatalf("expected 0 external KB docs during teaching quiz creation, got %d", len(kbDocs))
	}

	detAfterQuiz, err := svc.GetCourseDetail("u1", det.Course.ID)
	if err != nil || len(detAfterQuiz.Books) < 4 {
		t.Fatalf("expected structured course internal books, got err=%v books=%d", err, len(detAfterQuiz.Books))
	}

	exportedBook, err := svc.ExportCourseToKB("u1", det.Course.ID)
	if err != nil || exportedBook == nil {
		t.Fatalf("ExportCourseToKB failed: %v", err)
	}

	// Verify ListCourses works without SQLite pool deadlock when courses & lessons exist
	coursesU1, err := svc.ListCourses("u1")
	if err != nil || len(coursesU1) != 1 || coursesU1[0].LessonCount != 2 {
		t.Fatalf("ListCourses u1 failed: err=%v, courses=%#v", err, coursesU1)
	}
	coursesU2, err := svc.ListCourses("u2")
	if err != nil || len(coursesU2) != 1 || coursesU2[0].OwnerUser == nil {
		t.Fatalf("ListCourses u2 failed: err=%v, courses=%#v", err, coursesU2)
	}
}

func TestTeachingAIStreamingControlAndQuizCallback(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer store.Close()

	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load failed: %v", err)
	}
	cfg.CloudMode = true
	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager failed: %v", err)
	}
	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)

	seedUser(t, store, "stu1")
	soc := social.NewService(store, nil)
	svc := NewService(store, kbMgr, soc, nil)
	svc.SetAgent(asst)

	det, err := svc.CreateCourse("stu1", CreateCourseInput{
		Title:   "微积分强化班",
		Subject: "高等数学",
		Goal:    "掌握导数与积分应用",
		Mode:    "ai_to_human",
	})
	if err != nil {
		t.Fatalf("CreateCourse failed: %v", err)
	}

	// Verify student cannot manually mutate status, syllabus, plan, or lessons in ai_to_human mode
	newSt := "completed"
	if _, err := svc.UpdateCourse("stu1", det.Course.ID, nil, nil, nil, nil, &newSt, nil, nil); err == nil {
		t.Fatalf("expected UpdateCourse status mutation by student to be rejected")
	}
	newSyl := "student tampered syllabus"
	if _, err := svc.UpdateCourse("stu1", det.Course.ID, nil, nil, nil, nil, nil, &newSyl, nil); err == nil {
		t.Fatalf("expected UpdateCourse syllabus mutation by student to be rejected")
	}
	tampered := det.Lessons[0]
	tampered.Status = "mastered"
	if _, err := svc.UpsertLesson("stu1", det.Course.ID, tampered); err == nil {
		t.Fatalf("expected UpsertLesson by student to be rejected in ai_to_human mode")
	}
	if err := svc.DeleteLesson("stu1", det.Course.ID, det.Lessons[0].ID); err == nil {
		t.Fatalf("expected DeleteLesson by student to be rejected in ai_to_human mode")
	}

	// Mock streaming OpenAI server for teaching_launch_quiz + analysis rounds
	var step int32
	sseSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := atomic.AddInt32(&step, 1)
		w.Header().Set("Content-Type", "text/event-stream")
		flusher, _ := w.(http.Flusher)
		send := func(line string) {
			_, _ = fmt.Fprintf(w, "data: %s\n\n", line)
			if flusher != nil {
				flusher.Flush()
			}
		}
		switch n {
		case 1:
			argsQuiz := map[string]any{
				"title":         "导数随堂测验",
				"lesson_id":     det.Lessons[0].ID,
				"mode":          "per_question",
				"quiz_markdown": "# 导数随堂测验\n\n### 1. $f(x)=x^2$ 在 $x=2$ 处的导数为（50分）\n- A. 2\n- B. 4\n答案：B\n解析：导数为 $2x$。\n",
			}
			rawArgs, _ := json.Marshal(argsQuiz)
			rawDelta, _ := json.Marshal(map[string]any{
				"choices": []map[string]any{{
					"delta": map[string]any{
						"reasoning_content": "hidden planning step",
						"tool_calls": []map[string]any{{
							"index": 0,
							"id":    "call_quiz_1",
							"function": map[string]any{
								"name":      "teaching_launch_quiz",
								"arguments": string(rawArgs),
							},
						}},
					},
				}},
			})
			send(string(rawDelta))
			send(`{"choices":[{"finish_reason":"tool_calls"}]}`)
		case 2:
			send(`{"choices":[{"delta":{"content":"<think>check tone</think>\n已为你准备好「导数随堂测验」，请作答！"}}]}`)
			send(`{"choices":[{"finish_reason":"stop"}]}`)
		case 3:
			// Analysis round after quiz callback: call update lesson + update student state
			p1, _ := json.Marshal(map[string]any{"lesson_id": det.Lessons[0].ID, "status": "mastered", "grasp_score": 90})
			p2, _ := json.Marshal(map[string]any{"overall_mastery": 88, "understanding_level": "proficient", "pacing": "accelerate", "strengths": []string{"幂函数求导"}, "weaknesses": []string{}, "next_focus": "复合函数链式法则", "teacher_note": "表现优异"})
			d, _ := json.Marshal(map[string]any{
				"choices": []map[string]any{{
					"delta": map[string]any{
						"tool_calls": []map[string]any{
							{"index": 0, "id": "call_prog", "function": map[string]any{"name": "teaching_update_lesson_progress", "arguments": string(p1)}},
							{"index": 1, "id": "call_state", "function": map[string]any{"name": "teaching_update_student_state", "arguments": string(p2)}},
						},
					},
				}},
			})
			send(string(d))
			send(`{"choices":[{"finish_reason":"tool_calls"}]}`)
		default:
			send(`{"choices":[{"delta":{"content":"本次测验满分！你的求导概念非常扎实，我们进入链式法则。"}}]}`)
			send(`{"choices":[{"finish_reason":"stop"}]}`)
		}
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
	}))
	defer sseSrv.Close()

	llmCfg := auth.ResolvedLLM{BaseURL: sseSrv.URL + "/v1", APIKey: "sk-test", Model: "test-model"}
	var streamed strings.Builder
	var gotLaunch *QuizLaunchPayload
	res1, err := svc.StreamAITutor(context.Background(), "stu1", det.Course.ID, llmCfg, nil, "generate_quiz", det.Lessons[0].ID, "", func(evt ai.StreamEvent) {
		switch evt.Type {
		case "reasoning", "tool_start", "tool_progress", "tool_result":
			t.Fatalf("unexpected hidden event emitted in stream: %s", evt.Type)
		case "delta":
			if s, ok := evt.Data.(string); ok {
				streamed.WriteString(s)
			}
		case "teaching_quiz":
			if ql, ok := evt.Data.(*QuizLaunchPayload); ok {
				gotLaunch = ql
			}
		}
	})
	if err != nil || res1 == nil || gotLaunch == nil {
		t.Fatalf("StreamAITutor generate_quiz failed: err=%v, launch=%v", err, gotLaunch)
	}
	if strings.Contains(streamed.String(), "hidden planning") || strings.Contains(streamed.String(), "<think>") {
		t.Fatalf("thinking leaked into streamed text: %q", streamed.String())
	}
	if gotLaunch.QuizDocID == "" || gotLaunch.Title != "导数随堂测验" {
		t.Fatalf("unexpected quiz launch payload: %#v", gotLaunch)
	}

	// Submit quiz callback from QuizWorkbench
	cbRes, err := svc.SubmitQuizCallback("stu1", det.Course.ID, QuizCallbackInput{
		LessonID:       det.Lessons[0].ID,
		QuizDocID:      gotLaunch.QuizDocID,
		QuizTitle:      gotLaunch.Title,
		QuizMode:       "per_question",
		EarnedScore:    50,
		TotalScore:     50,
		Percent:        100,
		CorrectCount:   1,
		WrongCount:     0,
		TotalQuestions: 1,
	})
	if err != nil || cbRes == nil || cbRes.AIPrompt == "" {
		t.Fatalf("SubmitQuizCallback failed: err=%v", err)
	}

	// Stream diagnostic analysis after quiz callback
	res2, err := svc.StreamAITutor(context.Background(), "stu1", det.Course.ID, llmCfg, nil, "analyze_quiz", det.Lessons[0].ID, cbRes.AIPrompt, nil)
	if err != nil || res2 == nil || res2.CourseDetail == nil {
		t.Fatalf("StreamAITutor analyze_quiz failed: %v", err)
	}
	if res2.CourseDetail.Lessons[0].Status != "mastered" || res2.CourseDetail.Lessons[0].GraspScore != 90 {
		t.Fatalf("expected AI to update lesson progress to mastered/90, got %#v", res2.CourseDetail.Lessons[0])
	}
	sp := loadStudentPerformanceFromMeta(res2.CourseDetail.Course.Metadata)
	if sp.OverallMastery != 88 || sp.UnderstandingLevel != "proficient" || len(sp.QuizHistory) != 1 {
		t.Fatalf("unexpected student_performance after analysis: %#v", sp)
	}

	// Verify ZERO external KB books/docs created by StreamAITutor quiz launch
	if kbBooks, _ := kbMgr.ListBooksFor("stu1"); len(kbBooks) != 0 {
		t.Fatalf("expected 0 external KB books created by StreamAITutor, got %d", len(kbBooks))
	}
	if kbDocs, _ := kbMgr.ListFor("stu1"); len(kbDocs) != 0 {
		t.Fatalf("expected 0 external KB docs created by StreamAITutor, got %d", len(kbDocs))
	}

	// Verify course-internal Book->Doc hierarchy and Coordinator/Sub-Agent messaging
	if len(res2.CourseDetail.Books) < 4 {
		t.Fatalf("expected >=4 course books inside course, got %d", len(res2.CourseDetail.Books))
	}
	hasCourseQuizDoc := false
	for _, d := range res2.CourseDetail.Docs {
		if d.ID == gotLaunch.QuizDocID && d.DocKind == "quiz" {
			hasCourseQuizDoc = true
		}
	}
	if !hasCourseQuizDoc {
		t.Fatalf("expected quiz doc %s inside course teaching_docs", gotLaunch.QuizDocID)
	}

	coordMsg, repDoc, err := svc.ReportLessonToCoordinator("stu1", det.Course.ID, det.Lessons[0].ID, SubAgentReport{
		Status:              "mastered",
		GraspScore:          92,
		Summary:             "完成导数概念与例题演练",
		Strengths:           []string{"求导法则熟练"},
		Blockers:            []string{"隐函数求导需加强"},
		SuggestedPlanAdjust: "下一讲增加隐函数例题",
	})
	if err != nil || coordMsg == nil || coordMsg.ThreadType != "coordinator" || repDoc == nil {
		t.Fatalf("ReportLessonToCoordinator failed: err=%v msg=%#v doc=%#v", err, coordMsg, repDoc)
	}

	customBk, err := svc.UpsertCourseBook("stu1", det.Course.ID, CourseBook{Section: "custom", Title: "专题突破手册"})
	if err != nil || customBk == nil {
		t.Fatalf("UpsertCourseBook failed: %v", err)
	}
	customDoc, err := svc.UpsertCourseDoc("stu1", det.Course.ID, CourseDoc{
		BookID:    customBk.ID,
		LessonID:  det.Lessons[0].ID,
		DocKind:   "note",
		Title:     "错题复盘清单",
		ContentMD: "# 错题复盘\n- 注意链式求导顺序",
	})
	if err != nil || customDoc == nil || customDoc.BookID != customBk.ID {
		t.Fatalf("UpsertCourseDoc failed: err=%v doc=%#v", err, customDoc)
	}
}

func TestCreateCourseWithKBResourcesAndArchivePolicyNoDeadlock(t *testing.T) {
	tmp := t.TempDir()
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer store.Close()

	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load failed: %v", err)
	}
	cfg.CloudMode = true
	authSvc, err := auth.NewService(cfg, store)
	if err != nil {
		t.Fatalf("auth.NewService failed: %v", err)
	}
	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager failed: %v", err)
	}

	seedUser(t, store, "stu_deadlock")
	bk, err := kbMgr.CreateBookFor("stu_deadlock", "高等数学参考书", "", "", "", nil)
	if err != nil {
		t.Fatalf("CreateBookFor failed: %v", err)
	}
	doc, err := kbMgr.CreateDocFor("stu_deadlock", bk.ID, "", "calculus.md", "微积分讲义", "# 第一章 极限", nil, "user")
	if err != nil {
		t.Fatalf("CreateDocFor failed: %v", err)
	}

	soc := social.NewService(store, nil)
	svc := NewService(store, kbMgr, soc, nil)
	// Attach real archive policy resolver that queries the same MaxOpenConns(1) SQLite DB.
	svc.SetArchivePolicyResolver(func(uid string) bool {
		return authSvc.ResolveUserArchivePolicy(uid).AllowTools
	})

	type resPair struct {
		det *CourseDetail
		err error
	}
	ch := make(chan resPair, 1)
	go func() {
		det, cErr := svc.CreateCourse("stu_deadlock", CreateCourseInput{
			Title:            "大学数学",
			Subject:          "数学",
			Goal:             "高等数学、线性代数、概率论",
			Level:            "进阶提升",
			Mode:             "ai_to_human",
			RefDocIDs:        []string{doc.ID},
			RefBookIDs:       []string{bk.ID},
			LessonCount:      0,
			AutoGeneratePlan: true,
		})
		ch <- resPair{det: det, err: cErr}
	}()

	select {
	case out := <-ch:
		if out.err != nil {
			t.Fatalf("CreateCourse failed: %v", out.err)
		}
		if out.det == nil || len(out.det.Resources) != 2 {
			t.Fatalf("expected 2 linked KB resources, got %#v", out.det)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("CreateCourse deadlocked single-connection SQLite pool")
	}

	list, err := svc.ListCourses("stu_deadlock")
	if err != nil || len(list) != 1 {
		t.Fatalf("ListCourses failed after CreateCourse: err=%v list=%#v", err, list)
	}
}

func TestTeachingCoordinatorSubAgentHandoffAndBlankTitleGuard(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmp)
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer store.Close()

	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load failed: %v", err)
	}
	cfg.CloudMode = true
	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager failed: %v", err)
	}
	reg := tools.NewRegistry(store)
	asst := ai.NewAssistant(cfg, store, kbMgr, reg)

	seedUser(t, store, "stu_coord")
	soc := social.NewService(store, nil)
	svc := NewService(store, kbMgr, soc, nil)
	svc.SetAgent(asst)

	det, err := svc.CreateCourse("stu_coord", CreateCourseInput{
		Title:   "高等数学双语测试",
		Subject: "数学",
		Goal:    "验证总控与子智能体衔接",
		Mode:    "ai_to_human",
	})
	if err != nil || len(det.Lessons) == 0 {
		t.Fatalf("CreateCourse failed: err=%v", err)
	}

	// 1. Verify teaching_update_syllabus derives titles instead of inserting blanks AND preserves IDs on replace_all
	origL1ID := det.Lessons[0].ID
	outSyl, err := svc.executeTeachingControlTool("stu_coord", det.Course.ID, nil, "teaching_update_syllabus", fmt.Sprintf(`{
		"syllabus_summary": "第1讲进行中",
		"lesson_plan_md": "## 初始规划\n第1讲、第2讲",
		"replace_all": true,
		"lessons": [
			{"id": %q, "sort_order": 1, "title": "第 1 讲 · 极限与连续", "status": "in_progress", "grasp_score": 65},
			{"sort_order": 2, "title": "", "outline_md": "## 第 2 讲 · 导数与中值定理\n核心定理讲解", "status": "pending"}
		]
	}`, origL1ID))
	if err != nil || !outSyl.mutated {
		t.Fatalf("teaching_update_syllabus failed: err=%v", err)
	}

	detAfterSyl, err := svc.GetCourseDetail("stu_coord", det.Course.ID)
	if err != nil || len(detAfterSyl.Lessons) != 2 {
		t.Fatalf("expected 2 lessons after syllabus update, got %d (err=%v)", len(detAfterSyl.Lessons), err)
	}
	if detAfterSyl.Lessons[0].ID != origL1ID {
		t.Fatalf("expected Lesson 1 ID %s to be preserved across replace_all, got %s", origL1ID, detAfterSyl.Lessons[0].ID)
	}
	if detAfterSyl.Lessons[1].Title != "第 2 讲 · 导数与中值定理" {
		t.Fatalf("expected derived title for blank Lesson 2, got %q", detAfterSyl.Lessons[1].Title)
	}

	// Verify ReportLessonToCoordinator does not produce "第第...讲"
	repMsg, _, err := svc.ReportLessonToCoordinator("stu_coord", det.Course.ID, origL1ID, SubAgentReport{
		Status:     "in_progress",
		GraspScore: 70,
		Summary:    "已完成基础极限演练",
	})
	if err != nil || strings.Contains(repMsg.SenderName, "第第") {
		t.Fatalf("unexpected sub-agent report sender name %q (err=%v)", repMsg.SenderName, err)
	}

	// 2. Mock SSE server:
	// Call 1 & 2: Sub-Agent in Lesson 1 calls teaching_handoff_lesson -> closing message in Lesson 1
	// Call 3 & 4 (background Coordinator sync triggered automatically): Coordinator updates syllabus + posts coord sync note
	var step int32
	coordDone := make(chan struct{}, 1)
	sseSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := atomic.AddInt32(&step, 1)
		w.Header().Set("Content-Type", "text/event-stream")
		flusher, _ := w.(http.Flusher)
		send := func(line string) {
			_, _ = fmt.Fprintf(w, "data: %s\n\n", line)
			if flusher != nil {
				flusher.Flush()
			}
		}
		switch n {
		case 1:
			argsHandoff, _ := json.Marshal(map[string]any{
				"from_lesson_id":     origL1ID,
				"mark_from_mastered": true,
				"from_grasp_score":   90,
				"to_sort_order":      2,
				"handoff_summary":    "第1讲极限与连续已达标掌握（90分），准备切入第2讲导数定义与中值定理。",
				"next_focus":         "差商极限定义与罗尔定理三条件",
			})
			rawDelta, _ := json.Marshal(map[string]any{
				"choices": []map[string]any{{
					"delta": map[string]any{
						"tool_calls": []map[string]any{{
							"index": 0,
							"id":    "call_handoff_1",
							"function": map[string]any{
								"name":      "teaching_handoff_lesson",
								"arguments": string(argsHandoff),
							},
						}},
					},
				}},
			})
			send(string(rawDelta))
			send(`{"choices":[{"finish_reason":"tool_calls"}]}`)
		case 2:
			send(`{"choices":[{"delta":{"content":"第1讲学习非常棒！已为你无缝切换至第2讲子智能体继续学习。"}}]}`)
			send(`{"choices":[{"finish_reason":"stop"}]}`)
		case 3:
			// Coordinator background sync invokes teaching_update_syllabus(replace_all=false)
			argsCoord, _ := json.Marshal(map[string]any{
				"syllabus_summary": "第1讲已掌握(90)；第2讲进行中（导数与中值定理）",
				"lesson_plan_md":   "## 总控同步更新\n- 第1讲已结课(90分)\n- 第2讲已开讲：差商极限与罗尔定理",
				"replace_all":      false,
				"lessons": []map[string]any{{
					"id":        detAfterSyl.Lessons[1].ID,
					"sort_order": 2,
					"title":     "第 2 讲 · 导数与中值定理",
					"outline_md": "## 第 2 讲 · 导数与中值定理\n1. 差商极限定义\n2. 罗尔定理三条件",
				}},
			})
			rawDelta, _ := json.Marshal(map[string]any{
				"choices": []map[string]any{{
					"delta": map[string]any{
						"tool_calls": []map[string]any{{
							"index": 0,
							"id":    "call_coord_sync",
							"function": map[string]any{
								"name":      "teaching_update_syllabus",
								"arguments": string(argsCoord),
							},
						}},
					},
				}},
			})
			send(string(rawDelta))
			send(`{"choices":[{"finish_reason":"tool_calls"}]}`)
		default:
			send(`{"choices":[{"delta":{"content":"总控已确认第1讲结课并同步更新第2讲大纲与教学方案。"}}]}`)
			send(`{"choices":[{"finish_reason":"stop"}]}`)
			select {
			case coordDone <- struct{}{}:
			default:
			}
		}
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
	}))
	defer sseSrv.Close()

	llmCfg := auth.ResolvedLLM{BaseURL: sseSrv.URL + "/v1", APIKey: "sk-test", Model: "test-model"}
	var gotSwitch *LessonSwitchPayload
	turnRes, err := svc.StreamAITutor(context.Background(), "stu_coord", det.Course.ID, llmCfg, nil, "teach", origL1ID, "进入下一讲", func(evt ai.StreamEvent) {
		if evt.Type == "teaching_lesson_switch" {
			if sw, ok := evt.Data.(*LessonSwitchPayload); ok {
				gotSwitch = sw
			}
		}
	})
	if err != nil || turnRes == nil || gotSwitch == nil {
		t.Fatalf("expected StreamAITutor handoff switch event, err=%v gotSwitch=%#v", err, gotSwitch)
	}
	if gotSwitch.ToLessonID != detAfterSyl.Lessons[1].ID || gotSwitch.ToSortOrder != 2 {
		t.Fatalf("unexpected switch payload: %#v", gotSwitch)
	}
	if turnRes.SwitchLesson == nil || turnRes.SwitchLesson.ToLessonID != detAfterSyl.Lessons[1].ID {
		t.Fatalf("expected SwitchLesson in StreamTurnResult, got %#v", turnRes.SwitchLesson)
	}

	// Wait briefly for background Coordinator sync turn to persist
	select {
	case <-coordDone:
		time.Sleep(150 * time.Millisecond)
	case <-time.After(4 * time.Second):
		t.Fatalf("timed out waiting for background Coordinator sync turn")
	}

	finalDet, err := svc.GetCourseDetail("stu_coord", det.Course.ID)
	if err != nil {
		t.Fatalf("GetCourseDetail failed: %v", err)
	}
	if finalDet.Lessons[0].Status != "mastered" || finalDet.Lessons[1].Status != "in_progress" {
		t.Fatalf("unexpected lesson statuses after handoff: L1=%s L2=%s", finalDet.Lessons[0].Status, finalDet.Lessons[1].Status)
	}
	if !strings.Contains(finalDet.Course.SyllabusSummary, "第2讲进行中") {
		t.Fatalf("expected Coordinator sync to update syllabus_summary, got %q", finalDet.Course.SyllabusSummary)
	}
	hasHandoffInL2 := false
	hasCoordSyncMsg := false
	for _, m := range finalDet.Messages {
		if m.LessonID == detAfterSyl.Lessons[1].ID && m.SenderName == "总控调度衔接" {
			hasHandoffInL2 = true
		}
		if m.ThreadType == "coordinator" && m.SenderName == "总控规划智能体" && strings.Contains(m.Content, "总控已确认第1讲结课") {
			hasCoordSyncMsg = true
		}
	}
	if !hasHandoffInL2 || !hasCoordSyncMsg {
		t.Fatalf("expected both handoff card in L2 (%v) and Coordinator sync reply (%v)", hasHandoffInL2, hasCoordSyncMsg)
	}
}
