package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"

	"logos-server/internal/auth"
	"logos-server/internal/scheduler"
	"logos-server/internal/tools"
)

func schedulerAssistantToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "scheduler_list",
				"description": "列出当前用户的所有定时任务（时间触发或事件触发）、状态、下次触发时间及动作配置。",
				"parameters":  map[string]any{"type": "object", "properties": map[string]any{}},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "scheduler_create_or_update",
				"description": "创建或更新一个定时任务。支持时间条件（once/daily/weekdays/weekly/monthly/interval/cron）与任务完成事件条件（assistant_done/doc_convert_done/diagram_render_done/planner_due），支持弹出+响铃提醒、运行AI助手（新建或指定对话）及自动处理知识库文档。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"title"},
					"properties": map[string]any{
						"task_id":          map[string]any{"type": "string", "description": "编辑已有任务时传入 task_id；新建则留空"},
						"title":            map[string]any{"type": "string", "description": "定时任务名称"},
						"description":      map[string]any{"type": "string"},
						"enabled":          map[string]any{"type": "boolean", "description": "是否启用（默认 true）"},
						"trigger_type":     map[string]any{"type": "string", "enum": []string{"time", "event"}, "description": "触发条件类型：time 或 event"},
						"schedule_mode":    map[string]any{"type": "string", "enum": []string{"once", "daily", "weekdays", "weekly", "monthly", "interval", "cron"}},
						"cron_expr":        map[string]any{"type": "string", "description": "当 schedule_mode=cron 时的 5 段 Cron 表达式"},
						"run_at":           map[string]any{"type": "string", "description": "当 schedule_mode=once 时的日期时间，例如 2026-12-20 09:00"},
						"time_of_day":      map[string]any{"type": "string", "description": "HH:MM 格式（如 08:30）"},
						"weekdays":         map[string]any{"type": "array", "items": map[string]any{"type": "integer"}, "description": "weekly 为周几(0=周日..6=周六)；monthly 为每月几号(1..31)"},
						"interval_minutes": map[string]any{"type": "integer", "description": "当 schedule_mode=interval 时的分钟间隔"},
						"timezone":         map[string]any{"type": "string", "description": "默认 Asia/Shanghai"},
						"event_type":       map[string]any{"type": "string", "enum": []string{"assistant_done", "doc_convert_done", "diagram_render_done", "planner_due"}},
						"event_filter":     map[string]any{"type": "string", "description": "可选事件过滤关键词/文档ID/会话ID"},
						"action_type":      map[string]any{"type": "string", "enum": []string{"notify_only", "run_assistant", "process_doc"}},
						"session_mode":     map[string]any{"type": "string", "enum": []string{"new", "existing"}, "description": "action_type=run_assistant 时开启新对话或使用现有对话"},
						"session_id":       map[string]any{"type": "string", "description": "当 session_mode=existing 时的目标会话ID"},
						"prompt":           map[string]any{"type": "string", "description": "发给 AI 助手的提示词或自定义文档处理指令"},
						"doc_target":       map[string]any{"type": "string", "description": "action_type=process_doc 时的知识库文档ID/路径/标题"},
						"doc_operation":    map[string]any{"type": "string", "enum": []string{"summarize", "translate", "polish", "custom"}},
						"save_back":        map[string]any{"type": "boolean", "description": "处理文档后是否回写保存到知识库（默认 true）"},
						"notify_enabled":   map[string]any{"type": "boolean", "description": "是否发送通知提醒（默认 true）"},
						"notify_title":     map[string]any{"type": "string"},
						"notify_body":      map[string]any{"type": "string"},
						"sound_enabled":    map[string]any{"type": "boolean", "description": "是否同步响铃（默认 true）"},
						"ringtone":         map[string]any{"type": "string", "enum": []string{"chime", "bell", "pulse", "radar", "silent"}},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "scheduler_toggle",
				"description": "启用或停用指定定时任务。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"task_id", "enabled"},
					"properties": map[string]any{
						"task_id": map[string]any{"type": "string"},
						"enabled": map[string]any{"type": "boolean"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "scheduler_delete",
				"description": "删除指定定时任务。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"task_id"},
					"properties": map[string]any{
						"task_id": map[string]any{"type": "string"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "scheduler_logs",
				"description": "查询定时任务的最近执行记录日志。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"task_id": map[string]any{"type": "string", "description": "可选：按任务ID过滤"},
						"limit":   map[string]any{"type": "integer"},
					},
				},
			},
		},
	}
}

func (a *Assistant) executeSchedulerTool(ctx context.Context, ownerID, name, argsJSON string, emit func(StreamEvent)) (string, *tools.Result, error) {
	wb, hasWB := WorkbenchToolsFromContext(ctx)
	if !hasWB {
		wb = a.resolveWorkbenchForRequest(ownerID, nil)
	}
	if !wb.Scheduler {
		return "", nil, fmt.Errorf("工具「定时任务」当前未在百宝箱安装/启用，可先调用 toolbox_install 安装 scheduler 后使用")
	}
	if a.schedulerSvc == nil {
		return "", nil, fmt.Errorf("当前处于离线或无云端调度模式；请在客户端本地定时任务面板管理任务")
	}

	switch name {
	case "scheduler_list":
		tasks, err := a.schedulerSvc.ListTasks(ownerID)
		if err != nil {
			return "", nil, err
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "tasks": tasks})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("列出 %d 个定时任务", len(tasks))}, nil

	case "scheduler_create_or_update":
		var p struct {
			TaskID          string `json:"task_id"`
			Title           string `json:"title"`
			Description     string `json:"description"`
			Enabled         *bool  `json:"enabled"`
			TriggerType     string `json:"trigger_type"`
			ScheduleMode    string `json:"schedule_mode"`
			CronExpr        string `json:"cron_expr"`
			RunAt           string `json:"run_at"`
			TimeOfDay       string `json:"time_of_day"`
			Weekdays        []int  `json:"weekdays"`
			IntervalMinutes int    `json:"interval_minutes"`
			Timezone        string `json:"timezone"`
			EventType       string `json:"event_type"`
			EventFilter     string `json:"event_filter"`
			ActionType      string `json:"action_type"`
			SessionMode     string `json:"session_mode"`
			SessionID       string `json:"session_id"`
			Prompt          string `json:"prompt"`
			DocTarget       string `json:"doc_target"`
			DocOperation    string `json:"doc_operation"`
			SaveBack        *bool  `json:"save_back"`
			NotifyEnabled   *bool  `json:"notify_enabled"`
			NotifyTitle     string `json:"notify_title"`
			NotifyBody      string `json:"notify_body"`
			SoundEnabled    *bool  `json:"sound_enabled"`
			Ringtone        string `json:"ringtone"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, err
		}
		enabled := true
		if p.Enabled != nil {
			enabled = *p.Enabled
		}
		notifyEnabled := true
		if p.NotifyEnabled != nil {
			notifyEnabled = *p.NotifyEnabled
		}
		soundEnabled := true
		if p.SoundEnabled != nil {
			soundEnabled = *p.SoundEnabled
		}
		saveBack := true
		if p.SaveBack != nil {
			saveBack = *p.SaveBack
		}
		task := scheduler.Task{
			ID:              strings.TrimSpace(p.TaskID),
			Title:           strings.TrimSpace(p.Title),
			Description:     strings.TrimSpace(p.Description),
			Enabled:         enabled,
			TriggerType:     strings.TrimSpace(p.TriggerType),
			ScheduleMode:    strings.TrimSpace(p.ScheduleMode),
			CronExpr:        strings.TrimSpace(p.CronExpr),
			RunAt:           strings.TrimSpace(p.RunAt),
			TimeOfDay:       strings.TrimSpace(p.TimeOfDay),
			Weekdays:        p.Weekdays,
			IntervalMinutes: p.IntervalMinutes,
			Timezone:        strings.TrimSpace(p.Timezone),
			EventType:       strings.TrimSpace(p.EventType),
			EventFilter:     strings.TrimSpace(p.EventFilter),
			ActionType:      strings.TrimSpace(p.ActionType),
			ActionConfig: scheduler.ActionConfig{
				SessionMode:  strings.TrimSpace(p.SessionMode),
				SessionID:    strings.TrimSpace(p.SessionID),
				Prompt:       strings.TrimSpace(p.Prompt),
				DocTarget:    strings.TrimSpace(p.DocTarget),
				DocOperation: strings.TrimSpace(p.DocOperation),
				SaveBack:     saveBack,
			},
			NotifyEnabled: notifyEnabled,
			NotifyTitle:   strings.TrimSpace(p.NotifyTitle),
			NotifyBody:    strings.TrimSpace(p.NotifyBody),
			SoundEnabled:  soundEnabled,
			Ringtone:      strings.TrimSpace(p.Ringtone),
		}
		saved, err := a.schedulerSvc.SaveTask(ownerID, task)
		if err != nil {
			return "", nil, err
		}
		if emit != nil {
			emit(StreamEvent{Type: "scheduler_command", Data: map[string]any{"action": "refresh", "task_id": saved.ID}})
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "task": saved})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已保存定时任务「%s」", saved.Title)}, nil

	case "scheduler_toggle":
		var p struct {
			TaskID  string `json:"task_id"`
			Enabled bool   `json:"enabled"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, err
		}
		upd, err := a.schedulerSvc.ToggleTask(ownerID, strings.TrimSpace(p.TaskID), p.Enabled)
		if err != nil {
			return "", nil, err
		}
		if emit != nil {
			emit(StreamEvent{Type: "scheduler_command", Data: map[string]any{"action": "refresh", "task_id": upd.ID}})
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "task": upd})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已切换任务「%s」状态: %v", upd.Title, upd.Enabled)}, nil

	case "scheduler_delete":
		var p struct {
			TaskID string `json:"task_id"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		if err := a.schedulerSvc.DeleteTask(ownerID, strings.TrimSpace(p.TaskID)); err != nil {
			return "", nil, err
		}
		if emit != nil {
			emit(StreamEvent{Type: "scheduler_command", Data: map[string]any{"action": "refresh", "task_id": p.TaskID}})
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "deleted_id": p.TaskID})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已删除定时任务 %s", p.TaskID)}, nil

	case "scheduler_logs":
		var p struct {
			TaskID string `json:"task_id"`
			Limit  int    `json:"limit"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		logs, err := a.schedulerSvc.ListLogs(ownerID, strings.TrimSpace(p.TaskID), p.Limit)
		if err != nil {
			return "", nil, err
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "logs": logs})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("读取到 %d 条定时任务日志", len(logs))}, nil
	}

	return "", nil, fmt.Errorf("未知定时任务工具: %s", name)
}

func (a *Assistant) RunQuickTextCompletion(ctx context.Context, llm auth.ResolvedLLM, sysPrompt, userPrompt string) (string, error) {
	baseURL := strings.TrimRight(strings.TrimSpace(llm.BaseURL), "/")
	if baseURL == "" {
		baseURL = strings.TrimRight(strings.TrimSpace(a.cfg.LLMBaseURL), "/")
	}
	apiKey := strings.TrimSpace(llm.APIKey)
	if apiKey == "" {
		apiKey = strings.TrimSpace(a.cfg.LLMAPIKey)
	}
	model := strings.TrimSpace(llm.Model)
	if model == "" {
		model = strings.TrimSpace(a.cfg.LLMModel)
	}
	if baseURL == "" || apiKey == "" || model == "" {
		return "", fmt.Errorf("未配置可用的 AI 模型 API 密钥或 Base URL")
	}

	body := map[string]any{
		"model": model,
		"messages": []map[string]string{
			{"role": "system", "content": sysPrompt},
			{"role": "user", "content": userPrompt},
		},
		"stream": false,
	}
	raw, _ := json.Marshal(body)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"/chat/completions", bytes.NewReader(raw))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+apiKey)
	resp, err := a.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	respRaw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return "", err
	}
	if resp.StatusCode >= 400 {
		return "", fmt.Errorf("LLM HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(respRaw)))
	}
	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(respRaw, &parsed); err != nil {
		return "", err
	}
	if len(parsed.Choices) == 0 {
		return "", fmt.Errorf("模型未返回有效文本内容")
	}
	return strings.TrimSpace(parsed.Choices[0].Message.Content), nil
}
