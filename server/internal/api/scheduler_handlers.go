package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
	"logos-server/internal/locks"
	"logos-server/internal/scheduler"
	"logos-server/internal/tz"
)

func (s *Server) SetSchedulerService(sc *scheduler.Service) {
	s.schedSvc = sc
	if sc != nil {
		sc.SetRunner(&serverSchedulerRunner{s: s})
	}
}

func (s *Server) handleSchedulerListTasks(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if s.schedSvc == nil {
		writeErr(w, 503, "定时任务服务未启用")
		return
	}
	tasks, err := s.schedSvc.ListTasks(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "tasks": tasks})
}

func (s *Server) handleSchedulerSaveTask(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if s.schedSvc == nil {
		writeErr(w, 503, "定时任务服务未启用")
		return
	}
	var in scheduler.Task
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeErr(w, 400, "参数解析失败: "+err.Error())
		return
	}
	if pathID := strings.TrimSpace(r.PathValue("id")); pathID != "" {
		in.ID = pathID
	}
	saved, err := s.schedSvc.SaveTask(uid, in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	s.publishUsers("scheduler_updated", []string{uid}, map[string]any{"task": saved, "action": "save"})
	writeJSON(w, 200, map[string]any{"ok": true, "task": saved})
}

func (s *Server) handleSchedulerToggleTask(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if s.schedSvc == nil {
		writeErr(w, 503, "定时任务服务未启用")
		return
	}
	var body struct {
		Enabled bool `json:"enabled"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, "参数解析失败: "+err.Error())
		return
	}
	upd, err := s.schedSvc.ToggleTask(uid, r.PathValue("id"), body.Enabled)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	s.publishUsers("scheduler_updated", []string{uid}, map[string]any{"task": upd, "action": "toggle"})
	writeJSON(w, 200, map[string]any{"ok": true, "task": upd})
}

func (s *Server) handleSchedulerDeleteTask(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if s.schedSvc == nil {
		writeErr(w, 503, "定时任务服务未启用")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if err := s.schedSvc.DeleteTask(uid, id); err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	s.publishUsers("scheduler_updated", []string{uid}, map[string]any{"task_id": id, "action": "delete"})
	writeJSON(w, 200, map[string]any{"ok": true, "deleted_id": id})
}

func (s *Server) handleSchedulerRunTask(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if s.schedSvc == nil {
		writeErr(w, 503, "定时任务服务未启用")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	entry, err := s.schedSvc.RunTaskNow(s.backgroundContext(), uid, id, clientTypeFromReq(r))
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	s.publishUsers("scheduler_updated", []string{uid}, map[string]any{"task_id": id, "action": "run", "log": entry})
	writeJSON(w, 200, map[string]any{"ok": true, "log": entry})
}

func (s *Server) handleSchedulerListLogs(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if s.schedSvc == nil {
		writeErr(w, 503, "定时任务服务未启用")
		return
	}
	taskID := strings.TrimSpace(r.URL.Query().Get("task_id"))
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	logs, err := s.schedSvc.ListLogs(uid, taskID, limit)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "logs": logs})
}

func (s *Server) handleSchedulerClaim(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if s.schedSvc == nil {
		writeErr(w, 503, "定时任务服务未启用")
		return
	}
	var body struct {
		TaskID        string `json:"task_id"`
		OccurrenceKey string `json:"occurrence_key"`
		ExecutedBy    string `json:"executed_by"`
		Summary       string `json:"summary"`
		Status        string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if body.ExecutedBy == "" {
		body.ExecutedBy = clientTypeFromReq(r)
	}
	claimed, entry, err := s.schedSvc.ClaimAndLog(uid, body.TaskID, body.OccurrenceKey, body.ExecutedBy, body.Summary, body.Status)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "claimed": claimed, "log": entry})
}

type serverSchedulerRunner struct {
	s *Server
}

func (r *serverSchedulerRunner) RunAssistant(ctx context.Context, ownerID string, cfg scheduler.ActionConfig, taskTitle string) (string, string, error) {
	s := r.s
	if s == nil || s.assistant == nil {
		return "", "", fmt.Errorf("AI 助手服务未初始化")
	}
	prompt := strings.TrimSpace(cfg.Prompt)
	if prompt == "" {
		prompt = "请执行定时任务「" + taskTitle + "」并整理要点总结。"
	}
	sessionID := ""
	if cfg.SessionMode == "existing" && strings.TrimSpace(cfg.SessionID) != "" {
		sessionID = strings.TrimSpace(cfg.SessionID)
	}
	var llmOv *ai.LLMOverride
	if strings.TrimSpace(cfg.ModelProfileID) != "" {
		llmOv = &ai.LLMOverride{ProfileID: strings.TrimSpace(cfg.ModelProfileID)}
	}
	effLLM := s.resolveLLMWithOverride(ownerID, llmOv)
	llmOv = hydrateLLMOverride(llmOv, effLLM)
	wb := ai.WorkbenchToolsConfig(s.authSvc.ResolveUserWorkbenchTools(ownerID))
	msCfg := s.authSvc.ResolveUserMetaSearchConfig(ownerID)
	archPol := s.authSvc.ResolveUserArchivePolicy(ownerID)
	runCtx := auth.WithMetaSearchConfig(auth.WithArchivePolicy(auth.WithResolvedLLM(ctx, effLLM), archPol), msCfg)
	runCtx = ai.WithWorkbenchTools(runCtx, wb)

	req := ai.ChatRequest{
		SessionID:      sessionID,
		Message:        prompt,
		LLM:            llmOv,
		WorkbenchTools: &wb,
		MetaSearch:     &msCfg,
		ArchivePolicy:  &archPol,
		Source:         "scheduler",
	}
	lr, sess, err := s.assistant.StartBackgroundRun(runCtx, ownerID, "scheduler", req)
	if err != nil {
		return "", "", err
	}
	_, replay, ch, unsub := s.assistant.SubscribeRun(lr.ID, 0)
	defer unsub()

	checkDone := func(ev ai.StreamEvent) (bool, string, string, error) {
		switch ev.Type {
		case "done":
			if msg, ok := ev.Data.(*ai.Message); ok && msg != nil {
				out := strings.TrimSpace(msg.Content)
				sum := out
				if rSum := []rune(sum); len(rSum) > 100 {
					sum = string(rSum[:100]) + "…"
				}
				return true, fmt.Sprintf("已在对话「%s」完成运行：%s", sess.Title, sum), out, nil
			}
			return true, fmt.Sprintf("已在对话「%s」完成运行", sess.Title), "", nil
		case "error":
			return true, "", "", fmt.Errorf("%v", ev.Data)
		}
		return false, "", "", nil
	}

	for _, ev := range replay {
		if done, sum, out, e := checkDone(ev.Event); done {
			return sum, out, e
		}
	}
	timeout := time.NewTimer(9 * time.Minute)
	defer timeout.Stop()
	for {
		select {
		case <-ctx.Done():
			return "", "", ctx.Err()
		case <-timeout.C:
			return "", "", fmt.Errorf("定时助手执行超时")
		case ev, ok := <-ch:
			if !ok {
				if snap, gErr := s.assistant.GetRunSnapshot(ownerID, lr.ID); gErr == nil {
					if snap.Error != "" {
						return "", "", errors.New(snap.Error)
					}
					out := strings.TrimSpace(snap.Content)
					sum := out
					if rSum := []rune(sum); len(rSum) > 100 {
						sum = string(rSum[:100]) + "…"
					}
					return fmt.Sprintf("已在对话「%s」完成运行：%s", sess.Title, sum), out, nil
				}
				return fmt.Sprintf("已在对话「%s」完成运行", sess.Title), "", nil
			}
			if done, sum, out, e := checkDone(ev.Event); done {
				return sum, out, e
			}
		}
	}
}

func (r *serverSchedulerRunner) ProcessDoc(ctx context.Context, ownerID string, cfg scheduler.ActionConfig, taskTitle string) (string, string, error) {
	s := r.s
	if s == nil || s.kbMgr == nil || s.assistant == nil {
		return "", "", fmt.Errorf("知识库或 AI 服务未初始化")
	}
	target := strings.TrimSpace(cfg.DocTarget)
	if target == "" {
		return "", "", fmt.Errorf("未指定要处理的知识库文档")
	}
	archPol := s.authSvc.ResolveUserArchivePolicy(ownerID)
	doc, err := s.kbMgr.GetDocForWithPolicy(ownerID, target, archPol.AllowReadEdit)
	if err != nil {
		if le, isLock := locks.AsLockedError(err); isLock {
			return "", "", fmt.Errorf("文档「%s」已加密上锁（%s），请先在知识库解锁后再调度", target, le.Title)
		}
		return "", "", err
	}

	var llmOv *ai.LLMOverride
	if strings.TrimSpace(cfg.ModelProfileID) != "" {
		llmOv = &ai.LLMOverride{ProfileID: strings.TrimSpace(cfg.ModelProfileID)}
	}
	effLLM := s.resolveLLMWithOverride(ownerID, llmOv)

	op := strings.ToLower(strings.TrimSpace(cfg.DocOperation))
	if op == "" {
		op = "summarize"
	}
	var sysPrompt string
	switch op {
	case "translate":
		sysPrompt = "你是 Logos 专业文档处理引擎。请保留原文的 Markdown 结构与公式/代码/绘图块规范，将文本高质量翻译并直接输出完整文档（无额外开场白）。"
	case "polish":
		sysPrompt = "你是 Logos 学术编辑引擎。请润色用户文档的行文逻辑、错别字与格式规范，保留所有专业代码块、绘图与公式不变，直接输出修改后的完整 Markdown 正文。"
	case "custom":
		sysPrompt = "你是 Logos 文档自动化处理引擎。请严格按用户指令处理所提供的 Markdown 文档，仅输出最终结果内容。"
	default:
		sysPrompt = "你是 Logos 文档摘要引擎。请提炼给定 Markdown 文档的核心要点、关键结论与待办行动清单，输出结构清晰的 Markdown 摘要。"
	}
	if p := strings.TrimSpace(cfg.Prompt); p != "" {
		sysPrompt += "\n用户附加指令：" + p
	}

	out, err := s.assistant.RunQuickTextCompletion(ctx, effLLM, sysPrompt, doc.Content)
	if err != nil {
		return "", "", err
	}

	if cfg.SaveBack {
		newContent := out
		if op == "summarize" {
			stamp := tz.Now().Format("2006-01-02 15:04")
			newContent = strings.TrimRight(doc.Content, "\r\n") + "\n\n---\n\n> **定时任务 AI 摘要（" + stamp + " · " + taskTitle + "）**\n\n" + out + "\n"
		}
		if _, uErr := s.kbMgr.UpdateFor(ownerID, doc.ID, "__KEEP__", "__KEEP__", doc.Title, newContent, nil, "scheduler", "定时任务处理文档("+op+"): "+taskTitle); uErr != nil {
			return "", out, fmt.Errorf("已生成处理结果，但回写保存文档失败: %w", uErr)
		}
		s.publishUsers("kb_updated", []string{ownerID}, map[string]any{"doc_id": doc.ID, "source": "scheduler"})
	}
	return fmt.Sprintf("已完成文档《%s》的 %s 处理", doc.Title, op), out, nil
}

func (r *serverSchedulerRunner) EmitAlert(ownerID string, task scheduler.Task, logEntry scheduler.LogEntry) {
	s := r.s
	if s == nil {
		return
	}
	title := strings.TrimSpace(task.NotifyTitle)
	if title == "" {
		title = "定时任务触发：" + task.Title
	}
	body := strings.TrimSpace(logEntry.Summary)
	if body == "" {
		body = strings.TrimSpace(task.NotifyBody)
	}
	if logEntry.ErrorText != "" {
		body = logEntry.ErrorText
	}
	payload := map[string]any{
		"task_id":            task.ID,
		"task_title":         task.Title,
		"log_id":             logEntry.ID,
		"status":             logEntry.Status,
		"action_type":        task.ActionType,
		"sound_enabled":      task.SoundEnabled,
		"ringtone":           task.Ringtone,
		"linked_plan_doc_id": task.LinkedPlanDocID,
		"triggered_at":       logEntry.TriggeredAt,
	}
	if s.socialSvc != nil {
		_, _ = s.socialSvc.CreateNotification(ownerID, "scheduler_alert", title, body, payload)
	}
	s.publishUsers("scheduler_alert", []string{ownerID}, map[string]any{
		"task_id":            task.ID,
		"task_title":         task.Title,
		"title":              title,
		"body":               body,
		"log_id":             logEntry.ID,
		"status":             logEntry.Status,
		"sound_enabled":      task.SoundEnabled,
		"ringtone":           task.Ringtone,
		"linked_plan_doc_id": task.LinkedPlanDocID,
		"triggered_at":       logEntry.TriggeredAt,
	})
	if task.LinkedPlanItemID != "" && s.schedSvc != nil {
		go s.schedSvc.EmitEvent(s.backgroundContext(), ownerID, "planner_due", uuid.NewString()[:8], task.Title, map[string]any{
			"from_task_id":       task.ID,
			"linked_plan_doc_id": task.LinkedPlanDocID,
		})
	}
}
