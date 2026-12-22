package api

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
	"logos-server/internal/collab"
	"logos-server/internal/social"
	"logos-server/internal/teaching"
)

func (s *Server) ensureSocialStack() {
	s.socialInitOnce.Do(func() {
		if s.authSvc == nil {
			return
		}
		store := s.authSvc.Store()
		if store == nil {
			return
		}
		if s.socialSvc == nil {
			s.socialSvc = social.NewService(store, s.publishUsers)
		}
		if s.teachSvc == nil {
			s.teachSvc = teaching.NewService(store, s.kbMgr, s.socialSvc, s.publishUsers)
		}
		if s.assistant != nil {
			s.teachSvc.SetAgent(s.assistant)
		}
		if s.collabSvc == nil {
			s.collabSvc = collab.NewService(store, s.kbMgr, s.socialSvc, s.publishUsers)
		}
		if s.assistant != nil {
			s.assistant.SetSocialManager(aiSocialAdapter{svc: s.socialSvc})
			s.assistant.SetCollabManager(aiCollabAdapter{svc: s.collabSvc})
			s.assistant.SetWorkbenchResolver(func(ownerID string) ai.WorkbenchToolsConfig {
				w := s.authSvc.ResolveUserWorkbenchTools(ownerID)
				return ai.WorkbenchToolsConfig{
					Quiz:       w.Quiz,
					Memory:     w.Memory,
					Resume:     w.Resume,
					Teaching:   w.Teaching,
					Collab:     w.Collab,
					Scheduler:  w.Scheduler,
					Planner:    w.Planner,
					Calculator: w.Calculator,
					InfoVault:  w.InfoVault,
					SageQuotes: w.SageQuotes,
					Recorder:   w.Recorder,
				}
			})
			s.assistant.SetMetaSearchResolver(s.authSvc.ResolveUserMetaSearchConfig)
			s.assistant.SetAuthService(s.authSvc)
			s.assistant.SetArchivePolicyResolver(s.authSvc.ResolveUserArchivePolicy)
		}
		allowToolsArchive := func(uid string) bool {
			return s.authSvc != nil && s.authSvc.ResolveUserArchivePolicy(uid).AllowTools
		}
		if s.teachSvc != nil {
			s.teachSvc.SetArchivePolicyResolver(allowToolsArchive)
			s.teachSvc.SetLLMResolver(s.resolveLLMWithOverride)
		}
		if s.collabSvc != nil {
			s.collabSvc.SetArchivePolicyResolver(allowToolsArchive)
		}
	})
}

func (s *Server) requireRegisteredUID(w http.ResponseWriter, r *http.Request) (string, bool) {
	uid := auth.UserIDFromContext(r.Context())
	if uid == "" || strings.HasPrefix(uid, "client_") {
		writeErr(w, 401, "请先登录 Holos 云端账号后再使用该功能")
		return "", false
	}
	s.ensureSocialStack()
	return uid, true
}

// --- Friends Handlers ---

func (s *Server) handleFriendsOverview(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	ov, err := s.socialSvc.GetOverview(uid)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "overview": ov})
}

func (s *Server) handleFriendsSearch(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	q := r.URL.Query().Get("q")
	if q == "" {
		q = r.URL.Query().Get("user_id")
	}
	first, list, err := s.socialSvc.LookupUser(uid, q)
	if err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "user": first, "users": list})
}

func (s *Server) handleSendFriendRequest(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		ToUserID string `json:"to_user_id"`
		Message  string `json:"message"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	req, err := s.socialSvc.SendRequest(uid, body.ToUserID, body.Message)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "request": req})
}

func (s *Server) handleRespondFriendRequest(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Action string `json:"action"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.socialSvc.RespondRequest(uid, r.PathValue("id"), body.Action); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleCancelFriendRequest(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	if err := s.socialSvc.CancelRequest(uid, r.PathValue("id")); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleUpdateFriendRemark(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Remark string `json:"remark"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.socialSvc.UpdateRemark(uid, r.PathValue("friendId"), body.Remark); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleRemoveFriend(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	if err := s.socialSvc.RemoveFriend(uid, r.PathValue("friendId")); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

// --- Teaching Handlers ---

func (s *Server) handleTeachingListCourses(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	list, err := s.teachSvc.ListCourses(uid)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "courses": list})
}

func (s *Server) handleTeachingCreateCourse(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var in teaching.CreateCourseInput
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	det, err := s.teachSvc.CreateCourse(uid, in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 201, map[string]any{"ok": true, "detail": det})
}

func (s *Server) handleTeachingGetCourse(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	det, err := s.teachSvc.GetCourseDetail(uid, r.PathValue("id"))
	if err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "detail": det})
}

func (s *Server) handleTeachingUpdateCourse(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Title           *string `json:"title"`
		Subject         *string `json:"subject"`
		Goal            *string `json:"goal"`
		Level           *string `json:"level"`
		Status          *string `json:"status"`
		SyllabusSummary *string `json:"syllabus_summary"`
		LessonPlanMD    *string `json:"lesson_plan_md"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	c, err := s.teachSvc.UpdateCourse(uid, r.PathValue("id"), body.Title, body.Subject, body.Goal, body.Level, body.Status, body.SyllabusSummary, body.LessonPlanMD)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "course": c})
}

func (s *Server) handleTeachingDeleteCourse(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	if err := s.teachSvc.DeleteCourse(uid, r.PathValue("id")); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleTeachingUpsertLesson(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var in teaching.Lesson
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	l, err := s.teachSvc.UpsertLesson(uid, r.PathValue("id"), in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "lesson": l})
}

func (s *Server) handleTeachingDeleteLesson(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	if err := s.teachSvc.DeleteLesson(uid, r.PathValue("id"), r.PathValue("lessonId")); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleTeachingGeneratePlan(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		FocusNote string          `json:"focus_note"`
		LLM       *ai.LLMOverride `json:"llm,omitempty"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 512<<10)).Decode(&body)
	var eff auth.ResolvedLLM
	if s.isOfficialRequest(body.LLM) {
		var oErr error
		eff, _, oErr = s.resolveOfficialLLMForUser(uid, body.LLM.Model, body.LLM.ThinkingLevel)
		if oErr != nil {
			writeErr(w, http.StatusForbidden, oErr.Error())
			return
		}
		body.LLM.Provider = eff.Provider
		body.LLM.BaseURL = eff.BaseURL
		body.LLM.APIKey = eff.APIKey
		body.LLM.Model = eff.Model
		body.LLM.ThinkingLevel = eff.ThinkingLevel
	} else {
		eff = s.resolveLLMWithOverride(uid, body.LLM)
	}
	if err := s.authSvc.CheckAndConsumeToolCall(uid, "teaching_plan"); err != nil {
		writeErr(w, 429, err.Error())
		return
	}
	courseID := r.PathValue("id")
	runJSONWithKeepalive(w, r, func() (map[string]any, error) {
		det, err := s.teachSvc.GeneratePlanWithAI(r.Context(), uid, courseID, eff, body.FocusNote)
		if err != nil {
			return nil, err
		}
		return map[string]any{"ok": true, "detail": det}, nil
	})
}

func (s *Server) handleTeachingAddResource(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var in teaching.Resource
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	res, err := s.teachSvc.AddResource(uid, r.PathValue("id"), in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "resource": res})
}

func (s *Server) handleTeachingDeleteResource(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	if err := s.teachSvc.DeleteResource(uid, r.PathValue("id"), r.PathValue("resId")); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleTeachingPostMessage(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		LessonID string `json:"lesson_id"`
		Content  string `json:"content"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	msg, err := s.teachSvc.PostMessage(uid, r.PathValue("id"), body.LessonID, body.Content)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "message": msg})
}

func (s *Server) handleTeachingAITurn(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Action   string          `json:"action"`
		LessonID string          `json:"lesson_id"`
		Prompt   string          `json:"prompt"`
		LLM      *ai.LLMOverride `json:"llm,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.authSvc.CheckAndConsumeToolCall(uid, "teaching_ai"); err != nil {
		writeErr(w, 429, err.Error())
		return
	}
	var eff auth.ResolvedLLM
	if s.isOfficialRequest(body.LLM) {
		var oErr error
		eff, _, oErr = s.resolveOfficialLLMForUser(uid, body.LLM.Model, body.LLM.ThinkingLevel)
		if oErr != nil {
			writeErr(w, http.StatusForbidden, oErr.Error())
			return
		}
		body.LLM.Provider = eff.Provider
		body.LLM.BaseURL = eff.BaseURL
		body.LLM.APIKey = eff.APIKey
		body.LLM.Model = eff.Model
		body.LLM.ThinkingLevel = eff.ThinkingLevel
	} else {
		eff = s.resolveLLMWithOverride(uid, body.LLM)
	}
	courseID := r.PathValue("id")
	runJSONWithKeepalive(w, r, func() (map[string]any, error) {
		msg, quizDoc, err := s.teachSvc.InvokeAITutor(r.Context(), uid, courseID, eff, body.Action, body.LessonID, body.Prompt)
		if err != nil {
			return nil, err
		}
		out := map[string]any{"ok": true, "message": msg}
		if quizDoc != nil {
			out["quiz_doc"] = quizDoc
		}
		return out, nil
	})
}

func (s *Server) handleTeachingAITurnStream(w http.ResponseWriter, r *http.Request) {
	if s.opsCtrl != nil {
		if ok, st := s.opsCtrl.AcceptsNewAI(); !ok {
			w.Header().Set("Retry-After", "10")
			writeJSON(w, http.StatusServiceUnavailable, map[string]any{
				"ok":          false,
				"maintenance": true,
				"status":      st,
				"error":       st.Message,
			})
			return
		}
	}
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	flusher, canFlush := w.(http.Flusher)
	if !canFlush {
		writeErr(w, 500, "streaming unsupported")
		return
	}
	var body struct {
		Action   string          `json:"action"`
		LessonID string          `json:"lesson_id"`
		Prompt   string          `json:"prompt"`
		LLM      *ai.LLMOverride `json:"llm,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 2<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.authSvc.CheckAndConsumeToolCall(uid, "teaching_ai"); err != nil {
		writeErr(w, 429, err.Error())
		return
	}
	var eff auth.ResolvedLLM
	if s.isOfficialRequest(body.LLM) {
		var oErr error
		eff, _, oErr = s.resolveOfficialLLMForUser(uid, body.LLM.Model, body.LLM.ThinkingLevel)
		if oErr != nil {
			writeErr(w, http.StatusForbidden, oErr.Error())
			return
		}
		body.LLM.Provider = eff.Provider
		body.LLM.BaseURL = eff.BaseURL
		body.LLM.APIKey = eff.APIKey
		body.LLM.Model = eff.Model
		body.LLM.ThinkingLevel = eff.ThinkingLevel
	} else {
		eff = s.resolveLLMWithOverride(uid, body.LLM)
	}
	courseID := r.PathValue("id")

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	var sseMu sync.Mutex
	sendEvent := func(evt ai.StreamEvent) {
		raw, mErr := json.Marshal(evt)
		if mErr != nil {
			return
		}
		sseMu.Lock()
		defer sseMu.Unlock()
		_, _ = fmt.Fprintf(w, "data: %s\n\n", raw)
		flusher.Flush()
	}

	sendEvent(ai.StreamEvent{Type: "connected", Data: map[string]any{"course_id": courseID}})

	donePing := make(chan struct{})
	defer close(donePing)
	go func() {
		ticker := time.NewTicker(12 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-r.Context().Done():
				return
			case <-donePing:
				return
			case <-ticker.C:
				sseMu.Lock()
				_, _ = fmt.Fprint(w, ": ping\n\n")
				flusher.Flush()
				sseMu.Unlock()
			}
		}
	}()

	_, err := s.teachSvc.StreamAITutor(r.Context(), uid, courseID, eff, body.LLM, body.Action, body.LessonID, body.Prompt, sendEvent)
	if err != nil {
		sendEvent(ai.StreamEvent{Type: "error", Data: map[string]any{"error": err.Error()}})
	}
}

func (s *Server) handleTeachingQuizCallback(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var in teaching.QuizCallbackInput
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	res, err := s.teachSvc.SubmitQuizCallback(uid, r.PathValue("id"), in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{
		"ok":              true,
		"detail":          res.CourseDetail,
		"student_message": res.StudentMsg,
		"ai_prompt":       res.AIPrompt,
	})
}

func (s *Server) handleTeachingExportBook(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	bk, err := s.teachSvc.ExportCourseToKB(uid, r.PathValue("id"))
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "book": bk})
}

func (s *Server) handleTeachingUpsertBook(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var in teaching.CourseBook
	if err := json.NewDecoder(io.LimitReader(r.Body, 512<<10)).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	bk, err := s.teachSvc.UpsertCourseBook(uid, r.PathValue("id"), in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "book": bk})
}

func (s *Server) handleTeachingDeleteBook(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	if err := s.teachSvc.DeleteCourseBook(uid, r.PathValue("id"), r.PathValue("bookId")); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleTeachingGetDoc(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	doc, err := s.teachSvc.GetCourseDoc(uid, r.PathValue("id"), r.PathValue("docId"))
	if err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleTeachingUpsertDoc(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var in teaching.CourseDoc
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	doc, err := s.teachSvc.UpsertCourseDoc(uid, r.PathValue("id"), in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleTeachingDeleteDoc(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	if err := s.teachSvc.DeleteCourseDoc(uid, r.PathValue("id"), r.PathValue("docId")); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleTeachingReportToCoordinator(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var in teaching.SubAgentReport
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	msg, doc, err := s.teachSvc.ReportLessonToCoordinator(uid, r.PathValue("id"), in.LessonID, in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if s.teachSvc != nil {
		eff := s.resolveLLMWithOverride(uid, nil)
		s.teachSvc.TriggerCoordinatorSync(uid, r.PathValue("id"), in.LessonID, in.Summary, eff)
	}
	writeJSON(w, 200, map[string]any{"ok": true, "message": msg, "doc": doc})
}

// --- Collaborative Authoring Handlers ---

func (s *Server) handleCollabListProjects(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	list, err := s.collabSvc.ListProjects(uid)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "projects": list})
}

func (s *Server) handleCollabCreateProject(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var in collab.CreateProjectInput
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&in); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	det, err := s.collabSvc.CreateProject(uid, in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 201, map[string]any{"ok": true, "detail": det})
}

func (s *Server) handleCollabGetProject(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	det, err := s.collabSvc.GetProjectDetail(uid, r.PathValue("id"))
	if err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "detail": det})
}

func (s *Server) handleCollabInviteMember(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		FriendID  string `json:"friend_id"`
		Role      string `json:"role"`
		AIAlias   string `json:"ai_alias"`
		AIEnabled *bool  `json:"ai_enabled"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 256<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	aiOn := true
	if body.AIEnabled != nil {
		aiOn = *body.AIEnabled
	}
	m, err := s.collabSvc.InviteMember(uid, r.PathValue("id"), body.FriendID, body.Role, body.AIAlias, aiOn)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "member": m})
}

func (s *Server) handleCollabRespondInvite(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Accept bool `json:"accept"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.collabSvc.RespondInvite(uid, r.PathValue("id"), body.Accept); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleCollabUpdateMember(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Role      string `json:"role"`
		AIAlias   string `json:"ai_alias"`
		AIEnabled *bool  `json:"ai_enabled"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.collabSvc.UpdateMember(uid, r.PathValue("id"), r.PathValue("userId"), body.Role, body.AIAlias, body.AIEnabled); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleCollabLock(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		DocID  string `json:"doc_id"`
		Action string `json:"action"` // acquire | release
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if body.Action == "release" {
		if err := s.collabSvc.ReleaseLock(uid, r.PathValue("id"), body.DocID); err != nil {
			writeErr(w, 400, err.Error())
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true})
		return
	}
	lk, err := s.collabSvc.AcquireLock(uid, r.PathValue("id"), body.DocID)
	if err != nil {
		writeErr(w, 409, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "lock": lk})
}

func (s *Server) handleCollabSaveDoc(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		DocID   string `json:"doc_id"`
		Title   string `json:"title"`
		Content string `json:"content"`
		Summary string `json:"summary"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 8<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	doc, err := s.collabSvc.SaveDocDirect(uid, r.PathValue("id"), body.DocID, body.Title, body.Content, body.Summary)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleCollabCreateChapter(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Title   string `json:"title"`
		Content string `json:"content"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	doc, err := s.collabSvc.CreateChapter(uid, r.PathValue("id"), body.Title, body.Content)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "doc": doc})
}

func (s *Server) handleCollabCreateProposal(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		DocID           string `json:"doc_id"`
		ProposedContent string `json:"proposed_content"`
		Summary         string `json:"summary"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 8<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	pr, err := s.collabSvc.CreateProposal(uid, r.PathValue("id"), body.DocID, body.ProposedContent, body.Summary, "human", "")
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "proposal": pr})
}

func (s *Server) handleCollabResolveProposal(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Action string `json:"action"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.collabSvc.ResolveProposal(uid, r.PathValue("id"), r.PathValue("propId"), body.Action); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleCollabAddComment(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		DocID      string `json:"doc_id"`
		AnchorText string `json:"anchor_text"`
		Content    string `json:"content"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	cm, err := s.collabSvc.AddComment(uid, r.PathValue("id"), body.DocID, body.AnchorText, body.Content)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "comment": cm})
}

func (s *Server) handleCollabResolveComment(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Resolved bool `json:"resolved"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.collabSvc.ToggleCommentResolved(uid, r.PathValue("id"), r.PathValue("commentId"), body.Resolved); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleCollabPostMessage(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Content string `json:"content"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	msg, err := s.collabSvc.PostMessage(uid, r.PathValue("id"), body.Content)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "message": msg})
}

func (s *Server) handleCollabAITurn(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Action string          `json:"action"`
		DocID  string          `json:"doc_id"`
		Prompt string          `json:"prompt"`
		LLM    *ai.LLMOverride `json:"llm,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.authSvc.CheckAndConsumeToolCall(uid, "collab_ai"); err != nil {
		writeErr(w, 429, err.Error())
		return
	}
	eff := s.resolveLLMWithOverride(uid, body.LLM)
	projID := r.PathValue("id")
	runJSONWithKeepalive(w, r, func() (map[string]any, error) {
		msg, prop, err := s.collabSvc.InvokeMemberAI(r.Context(), uid, projID, eff, body.Action, body.DocID, body.Prompt)
		if err != nil {
			return nil, err
		}
		out := map[string]any{"ok": true, "message": msg}
		if prop != nil {
			out["proposal"] = prop
		}
		return out, nil
	})
}
