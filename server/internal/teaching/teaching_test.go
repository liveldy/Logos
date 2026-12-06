package teaching

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/social"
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
