package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/auth"
	"logos-server/internal/tools"
)

type AskUserPrompt struct {
	ID              string   `json:"id"`
	ToolCallID      string   `json:"tool_call_id,omitempty"`
	Question        string   `json:"question"`
	Options         []string `json:"options"`
	AllowMultiple   bool     `json:"allow_multiple,omitempty"`
	Answered        bool     `json:"answered,omitempty"`
	SelectedOptions []string `json:"selected_options,omitempty"`
	CustomText      string   `json:"custom_text,omitempty"`
	AnswerSummary   string   `json:"answer_summary,omitempty"`
}

type AskUserReply struct {
	AskID           string   `json:"ask_id"`
	SelectedOptions []string `json:"selected_options"`
	CustomText      string   `json:"custom_text"`
}

type extCtxKey string

const (
	liveRunCtxKey        extCtxKey = "logos_ai_live_run"
	clientSettingsCtxKey extCtxKey = "logos_ai_client_settings"
	memoryDecksCtxKey    extCtxKey = "logos_ai_memory_decks"
)

func WithLiveRun(ctx context.Context, lr *LiveRun) context.Context {
	return context.WithValue(ctx, liveRunCtxKey, lr)
}

func liveRunFromContext(ctx context.Context) *LiveRun {
	if ctx == nil {
		return nil
	}
	lr, _ := ctx.Value(liveRunCtxKey).(*LiveRun)
	return lr
}

func WithClientSettings(ctx context.Context, s map[string]any) context.Context {
	return context.WithValue(ctx, clientSettingsCtxKey, s)
}

func clientSettingsFromContext(ctx context.Context) map[string]any {
	if ctx == nil {
		return nil
	}
	v, _ := ctx.Value(clientSettingsCtxKey).(map[string]any)
	return v
}

func WithMemoryDecks(ctx context.Context, decks []map[string]any) context.Context {
	if len(decks) == 0 {
		return ctx
	}
	return context.WithValue(ctx, memoryDecksCtxKey, decks)
}

func memoryDecksFromContext(ctx context.Context) []map[string]any {
	if ctx == nil {
		return nil
	}
	d, _ := ctx.Value(memoryDecksCtxKey).([]map[string]any)
	return d
}

func (a *Assistant) resolvePromptAndSkills(ownerID string, req ChatRequest) (string, []auth.AssistantSkill) {
	gp := strings.TrimSpace(req.GlobalPrompt)
	skills := req.Skills
	isReg := ownerID != "" && !strings.HasPrefix(ownerID, "client_")
	if a.authSvc != nil && isReg {
		if gp == "" {
			gp = a.authSvc.ResolveUserAssistantPrompt(ownerID)
		}
		if len(skills) == 0 {
			skills = a.authSvc.ResolveUserAssistantSkills(ownerID)
		}
	}
	if gp == "" && a.cfg != nil {
		gp = auth.ParseAssistantGlobalPrompt(a.cfg.Snapshot().Prefs)
	}
	if len(skills) == 0 && a.cfg != nil {
		skills = auth.ParseAssistantSkillsMap(a.cfg.Snapshot().Prefs)
	}
	return gp, skills
}

func buildCustomRulesAndSkillsSection(globalPrompt string, skills []auth.AssistantSkill, latestUserMsg string) string {
	var b strings.Builder
	if strings.TrimSpace(globalPrompt) != "" {
		b.WriteString("\n\n[用户前置全局规则（最高优先级遵循）]:\n")
		b.WriteString(strings.TrimSpace(globalPrompt))
	}
	var enabled []auth.AssistantSkill
	var triggered []auth.AssistantSkill
	trimmedMsg := strings.TrimSpace(latestUserMsg)
	for _, sk := range skills {
		if !sk.Enabled {
			continue
		}
		enabled = append(enabled, sk)
		cmd := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(sk.Command)), "/")
		if cmd != "" && strings.HasPrefix(strings.ToLower(trimmedMsg), "/"+cmd) {
			rest := trimmedMsg[len("/"+cmd):]
			if rest == "" || rest[0] == ' ' || rest[0] == '\t' || rest[0] == '\n' {
				triggered = append(triggered, sk)
			}
		}
	}
	if len(enabled) > 0 {
		b.WriteString("\n\n[已启用技能列表（当用户需求高度匹配某技能或通过 /command 显式触发时遵循对应技能规范）]:")
		for _, sk := range enabled {
			cmd := strings.TrimPrefix(strings.TrimSpace(sk.Command), "/")
			desc := strings.TrimSpace(sk.Description)
			b.WriteString(fmt.Sprintf("\n- /%s (%s): %s", cmd, sk.Name, desc))
		}
	}
	for _, sk := range triggered {
		cmd := strings.TrimPrefix(strings.TrimSpace(sk.Command), "/")
		b.WriteString(fmt.Sprintf("\n\n[当前用户已触发技能 /%s — %s 完整指令]:\n%s", cmd, sk.Name, strings.TrimSpace(sk.Prompt)))
	}
	return b.String()
}

func assistantSettingsAndAskToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "ask_user",
				"description": "当用户请求存在关键歧义、缺少必要偏好或面临多种互斥方案时，向用户发起交互式询问（仅在真正必要时调用，不要每轮都问）。请提供 2-4 个最可能的快捷选项，前端会自动附带自由输入栏。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"question", "options"},
					"properties": map[string]any{
						"question":       map[string]any{"type": "string", "description": "需要用户澄清的问题"},
						"options":        map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "2-4 个建议快捷选项"},
						"allow_multiple": map[string]any{"type": "boolean", "description": "是否允许用户多选"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "assistant_settings_get",
				"description": "读取当前用户的 Logos 应用设置状态（界面语言、AI 模型配置摘要、语言学、聚合搜索、工作台模块、通知开关、已归档文档权限、助手全局规则等）。",
				"parameters": map[string]any{
					"type":       "object",
					"properties": map[string]any{},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "assistant_settings_update",
				"description": "仅在用户明确要求修改 Logos 设置项时调用。支持修改界面语言、AI 模型/温度、语言学(翻译/音标/朗读)、聚合搜索、工作台开关、通知、已归档文档权限和助手全局规则。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"language":                map[string]any{"type": "string", "enum": []string{"zh-CN", "en"}, "description": "界面语言"},
						"llm_model":               map[string]any{"type": "string", "description": "当前模型名"},
						"temperature":             map[string]any{"type": "number", "description": "模型采样温度 (0~2)"},
						"default_policy":          map[string]any{"type": "string", "enum": []string{"ask_all", "ask_modify", "session_auto"}, "description": "知识库审批默认权限策略"},
						"assistant_global_prompt": map[string]any{"type": "string", "description": "Logos 助手前置全局规则"},
						"linguistics": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"translate_mode":          map[string]any{"type": "string", "enum": []string{"free", "ai"}},
								"translate_free_provider": map[string]any{"type": "string"},
								"translate_target_lang":   map[string]any{"type": "string"},
								"translate_display":       map[string]any{"type": "string", "enum": []string{"bubble", "bilingual", "replace"}},
								"phonetic_accent":         map[string]any{"type": "string", "enum": []string{"uk", "us", "pinyin"}},
								"phonetic_display":        map[string]any{"type": "string", "enum": []string{"bubble", "bilingual", "replace"}},
								"tts_voice":               map[string]any{"type": "string"},
								"tts_speed":               map[string]any{"type": "number"},
							},
						},
						"metasearch": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"default_preset":  map[string]any{"type": "string", "enum": []string{"all", "web", "academic", "code"}},
								"default_limit":   map[string]any{"type": "integer"},
								"enabled_engines": map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
								"searxng_url":     map[string]any{"type": "string"},
							},
						},
						"workbench_tools": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"quiz":     map[string]any{"type": "boolean"},
								"memory":   map[string]any{"type": "boolean"},
								"teaching": map[string]any{"type": "boolean"},
								"collab":   map[string]any{"type": "boolean"},
							},
						},
						"notifications": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"enabled":         map[string]any{"type": "boolean"},
								"assistant_done":  map[string]any{"type": "boolean"},
								"friend_messages": map[string]any{"type": "boolean"},
								"background_run":  map[string]any{"type": "boolean"},
							},
						},
						"archive_policy": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"allow_search":    map[string]any{"type": "boolean"},
								"allow_reference": map[string]any{"type": "boolean"},
								"allow_read_edit": map[string]any{"type": "boolean"},
								"allow_tools":     map[string]any{"type": "boolean"},
							},
						},
					},
				},
			},
		},
	}
}

func (a *Assistant) executeAskUserTool(ctx context.Context, tcID, argsJSON string, emit func(StreamEvent)) (string, *tools.Result, error) {
	var p struct {
		Question      string   `json:"question"`
		Options       []string `json:"options"`
		AllowMultiple bool     `json:"allow_multiple"`
	}
	if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
		return "", nil, err
	}
	q := strings.TrimSpace(p.Question)
	if q == "" {
		return "", nil, fmt.Errorf("question 不能为空")
	}
	var cleanOpts []string
	for _, o := range p.Options {
		o = strings.TrimSpace(o)
		if o != "" {
			cleanOpts = append(cleanOpts, o)
		}
	}
	askID := "ask_" + uuid.NewString()[:8]
	prompt := &AskUserPrompt{
		ID:            askID,
		ToolCallID:    tcID,
		Question:      q,
		Options:       cleanOpts,
		AllowMultiple: p.AllowMultiple,
	}

	lr := liveRunFromContext(ctx)
	if lr == nil || lr.askReplyCh == nil {
		b, _ := json.Marshal(map[string]any{
			"ok":       false,
			"ask_id":   askID,
			"question": q,
			"message":  "当前非交互流环境，无法等待用户实时回复；请在回复末尾直接向用户提问。",
		})
		return string(b), &tools.Result{OK: true, ToolID: "ask_user", Summary: "向用户提出澄清问题"}, nil
	}

	emit(StreamEvent{Type: "ask_user", Data: prompt})

	for {
		select {
		case <-ctx.Done():
			return "", nil, ctx.Err()
		case rep := <-lr.askReplyCh:
			if rep.AskID != "" && rep.AskID != askID {
				continue
			}
			var parts []string
			if len(rep.SelectedOptions) > 0 {
				parts = append(parts, strings.Join(rep.SelectedOptions, "、"))
			}
			if strings.TrimSpace(rep.CustomText) != "" {
				parts = append(parts, strings.TrimSpace(rep.CustomText))
			}
			summary := strings.Join(parts, "；")
			if summary == "" {
				summary = "用户确认继续"
			}
			resolved := &AskUserPrompt{
				ID:              askID,
				ToolCallID:      tcID,
				Question:        q,
				Options:         cleanOpts,
				AllowMultiple:   p.AllowMultiple,
				Answered:        true,
				SelectedOptions: rep.SelectedOptions,
				CustomText:      strings.TrimSpace(rep.CustomText),
				AnswerSummary:   summary,
			}
			emit(StreamEvent{Type: "ask_resolved", Data: resolved})
			b, _ := json.Marshal(map[string]any{
				"ok":               true,
				"ask_id":           askID,
				"question":         q,
				"selected_options": rep.SelectedOptions,
				"custom_text":      strings.TrimSpace(rep.CustomText),
				"answer":           summary,
			})
			return string(b), &tools.Result{OK: true, ToolID: "ask_user", Summary: fmt.Sprintf("用户已回复：%s", summary)}, nil
		}
	}
}

func (a *Assistant) executeAssistantSettingsTool(ctx context.Context, ownerID, name, argsJSON string, emit func(StreamEvent)) (string, *tools.Result, error) {
	isReg := ownerID != "" && !strings.HasPrefix(ownerID, "client_")
	if name == "assistant_settings_get" {
		out := map[string]any{"ok": true}
		if cs := clientSettingsFromContext(ctx); len(cs) > 0 {
			for k, v := range cs {
				out[k] = v
			}
		}
		if a.authSvc != nil && isReg {
			pub := a.authSvc.GetEffectivePublicConfig(ownerID)
			out["llm_provider"] = pub.LLMProvider
			out["llm_base_url"] = pub.LLMBaseURL
			out["llm_model"] = pub.LLMModel
			out["temperature"] = pub.Temperature
			out["default_policy"] = pub.DefaultPolicy
			if pub.Prefs != nil {
				out["prefs"] = pub.Prefs
			}
		}
		out["archive_policy"] = a.resolveArchivePolicyForRequest(ownerID, nil)
		if ap, ok := auth.ArchivePolicyFromContext(ctx); ok {
			out["archive_policy"] = ap
		}
		b, _ := json.Marshal(out)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: "已读取当前应用设置"}, nil
	}

	var args map[string]any
	if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
		return "", nil, err
	}
	patch := map[string]any{}
	prefsPatch := map[string]any{}
	var upd auth.UserSettingsUpdate

	if v, ok := args["language"].(string); ok && (v == "zh-CN" || v == "en") {
		patch["language"] = v
		prefsPatch["language"] = v
	}
	if v, ok := args["llm_model"].(string); ok && strings.TrimSpace(v) != "" {
		clean := strings.TrimSpace(v)
		patch["llm_model"] = clean
		upd.LLMModel = &clean
	}
	if v, ok := args["temperature"].(float64); ok && v >= 0 && v <= 2 {
		patch["temperature"] = v
		upd.Temperature = &v
	}
	if v, ok := args["default_policy"].(string); ok && (v == "ask_all" || v == "ask_modify" || v == "session_auto") {
		patch["default_policy"] = v
		upd.DefaultPolicy = &v
	}
	if v, ok := args["assistant_global_prompt"].(string); ok {
		patch["assistant_global_prompt"] = v
		prefsPatch["assistant_global_prompt"] = v
	}
	for _, sectionKey := range []string{"linguistics", "metasearch", "workbench_tools", "notifications", "archive_policy"} {
		if m, ok := args[sectionKey].(map[string]any); ok && len(m) > 0 {
			patch[sectionKey] = m
			prefsPatch[sectionKey] = m
		}
	}

	if len(patch) == 0 {
		b, _ := json.Marshal(map[string]any{"ok": false, "message": "未检测到需要更新的有效设置项"})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: "无有效设置项变更"}, nil
	}

	if a.authSvc != nil && isReg {
		if us, gErr := a.authSvc.GetUserSettings(ownerID); gErr == nil && us != nil {
			for k, v := range prefsPatch {
				if sub, ok := v.(map[string]any); ok {
					existing, _ := us.Prefs[k].(map[string]any)
					merged := map[string]any{}
					for ek, ev := range existing {
						merged[ek] = ev
					}
					for sk, sv := range sub {
						merged[sk] = sv
					}
					prefsPatch[k] = merged
					patch[k] = merged
				}
			}
		}
		if len(prefsPatch) > 0 {
			upd.Prefs = prefsPatch
		}
		if _, err := a.authSvc.UpdateUserSettings(ownerID, upd); err != nil {
			return "", nil, err
		}
	}

	emit(StreamEvent{Type: "settings_updated", Data: patch})
	var keys []string
	for k := range patch {
		keys = append(keys, k)
	}
	b, _ := json.Marshal(map[string]any{
		"ok":         true,
		"updated":    patch,
		"message":    "设置已更新并实时同步至客户端。",
		"applied_at": time.Now().UTC().Format(time.RFC3339),
	})
	return string(b), &tools.Result{OK: true, ToolID: name, Summary: "已修改设置：" + strings.Join(keys, ", ")}, nil
}

func memoryAssistantToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "memory_list_decks",
				"description": "获取用户在「记忆工具」中保存的全部多列词表、今日遗忘曲线待复习数、未学新词数、每日计划配额、错误率较高词汇以及词汇样例。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"deck_title": map[string]any{"type": "string", "description": "可选：按名称筛选指定词表"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "memory_create_deck",
				"description": "在「记忆工具」中创建或更新一个多列词汇记忆表。每行必须至少包含 2 列，前若干列为信息列（如汉译、音标、例句），最后一列必须为目标词汇列。可传 markdown_table 或 headers+rows。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"title"},
					"properties": map[string]any{
						"title":          map[string]any{"type": "string", "description": "词表标题"},
						"markdown_table": map[string]any{"type": "string", "description": "多列 Markdown 表格 / TSV / CSV 文本（至少 2 列，最后一列为目标词汇）"},
						"headers":        map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "可选：表头列名（如 [\"汉译\", \"音标\", \"词汇\"]）"},
						"rows": map[string]any{
							"type":        "array",
							"description": "可选：结构化二维行数据，每行至少 2 列且最后一列为词汇",
							"items":       map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						},
						"daily_quota": map[string]any{"type": "integer", "description": "可选：每日/每次计划学习数量（默认 10）"},
						"overwrite":   map[string]any{"type": "boolean", "description": "若同名词表已存在是否覆盖更新（默认 false）"},
						"open_tool":   map[string]any{"type": "boolean", "description": "是否自动切换工作台展示该词表（默认 true）"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "memory_update_plan",
				"description": "调整指定记忆词表的多天曲线计划参数（如每日配额 daily_quota、重置曲线进度或追加新词行）。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"deck_id":        map[string]any{"type": "string", "description": "目标词表 ID"},
						"deck_title":     map[string]any{"type": "string", "description": "目标词表名称（无 ID 时按名称匹配）"},
						"daily_quota":    map[string]any{"type": "integer", "description": "新的每日/每次计划词数"},
						"reset_progress": map[string]any{"type": "boolean", "description": "是否重置艾宾浩斯记忆曲线进度"},
						"markdown_table": map[string]any{"type": "string", "description": "可选：追加到该词表的多列词汇文本"},
						"append_rows":    map[string]any{"type": "array", "items": map[string]any{"type": "array", "items": map[string]any{"type": "string"}}},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "memory_start_practice",
				"description": "控制前端工作台立即跳转到「记忆工具」并按指定选词模式、记忆方法（默写/复写/汉译选择）与全屏专注状态开始练习。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"deck_id":        map[string]any{"type": "string", "description": "可选：词表 ID，省略则使用当前活动词表"},
						"deck_title":     map[string]any{"type": "string", "description": "可选：词表名称"},
						"selection_mode": map[string]any{"type": "string", "enum": []string{"plan", "random"}, "description": "选词方法：plan（记忆曲线计划）或 random（随机选词）"},
						"method":         map[string]any{"type": "string", "enum": []string{"dictation", "copy", "choice"}, "description": "记忆方法：dictation（词汇默写）/ copy（词汇复写）/ choice（汉译选择）"},
						"count":          map[string]any{"type": "integer", "description": "随机选词数量"},
						"focus_mode":     map[string]any{"type": "boolean", "description": "是否直接开启全屏专注模式"},
						"words":          map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "可选：指定只练习这些目标词汇（如错词专项）"},
					},
				},
			},
		},
	}
}

func parseMemoryTableRows(markdownTable string, inputHeaders []string, inputRows [][]string) ([]string, [][]string) {
	var parsedHeaders []string
	var rows [][]string

	for _, h := range inputHeaders {
		if t := strings.TrimSpace(h); t != "" {
			parsedHeaders = append(parsedHeaders, t)
		}
	}
	for _, r := range inputRows {
		if len(r) < 2 {
			continue
		}
		cleanRow := make([]string, len(r))
		for i, c := range r {
			cleanRow[i] = strings.TrimSpace(c)
		}
		if cleanRow[len(cleanRow)-1] != "" {
			rows = append(rows, cleanRow)
		}
	}

	if strings.TrimSpace(markdownTable) != "" {
		lines := strings.Split(strings.ReplaceAll(strings.ReplaceAll(markdownTable, "\r\n", "\n"), "\r", "\n"), "\n")
		var rawLines [][]string
		sepIdx := -1
		for _, ln := range lines {
			tr := strings.TrimSpace(ln)
			if tr == "" {
				continue
			}
			var cols []string
			if strings.Contains(tr, "|") {
				s := strings.TrimSuffix(strings.TrimPrefix(tr, "|"), "|")
				for _, p := range strings.Split(s, "|") {
					cols = append(cols, strings.TrimSpace(p))
				}
			} else if strings.Contains(tr, "\t") {
				for _, p := range strings.Split(tr, "\t") {
					cols = append(cols, strings.TrimSpace(p))
				}
			} else if strings.Contains(tr, ",") {
				for _, p := range strings.Split(tr, ",") {
					cols = append(cols, strings.TrimSpace(p))
				}
			}
			if len(cols) < 2 {
				continue
			}
			isSep := true
			for _, c := range cols {
				stripped := strings.Trim(c, ":- ")
				if stripped != "" || !strings.Contains(c, "--") {
					isSep = false
					break
				}
			}
			if isSep {
				if len(rawLines) > 0 && sepIdx < 0 {
					sepIdx = len(rawLines) - 1
				}
				continue
			}
			rawLines = append(rawLines, cols)
		}
		if len(rawLines) > 0 {
			start := 0
			if sepIdx == 0 {
				if len(parsedHeaders) == 0 {
					parsedHeaders = rawLines[0]
				}
				start = 1
			}
			for _, r := range rawLines[start:] {
				if len(r) >= 2 && strings.TrimSpace(r[len(r)-1]) != "" {
					rows = append(rows, r)
				}
			}
		}
	}

	maxCols := len(parsedHeaders)
	for _, r := range rows {
		if len(r) > maxCols {
			maxCols = len(r)
		}
	}
	if maxCols < 2 {
		maxCols = 2
	}
	if len(parsedHeaders) == 0 {
		for c := 0; c < maxCols; c++ {
			switch {
			case c == maxCols-1:
				parsedHeaders = append(parsedHeaders, "词汇")
			case maxCols == 2:
				parsedHeaders = append(parsedHeaders, "汉译/释义")
			case c == 0:
				parsedHeaders = append(parsedHeaders, "汉译")
			case c == 1:
				parsedHeaders = append(parsedHeaders, "音标")
			default:
				parsedHeaders = append(parsedHeaders, fmt.Sprintf("信息 %d", c+1))
			}
		}
	}
	return parsedHeaders, rows
}

func (a *Assistant) executeMemoryTool(ctx context.Context, ownerID, name, argsJSON string, emit func(StreamEvent)) (string, *tools.Result, error) {
	decks := memoryDecksFromContext(ctx)
	switch name {
	case "memory_list_decks":
		var p struct {
			DeckTitle string `json:"deck_title"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		q := strings.ToLower(strings.TrimSpace(p.DeckTitle))
		var filtered []map[string]any
		for _, d := range decks {
			if q != "" {
				t, _ := d["title"].(string)
				if !strings.Contains(strings.ToLower(t), q) {
					continue
				}
			}
			filtered = append(filtered, d)
		}
		if len(filtered) == 0 && len(decks) > 0 && q == "" {
			filtered = decks
		}
		out := map[string]any{
			"ok":         true,
			"deck_count": len(filtered),
			"decks":      filtered,
		}
		b, _ := json.Marshal(out)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已读取 %d 个记忆词表", len(filtered))}, nil

	case "memory_create_deck":
		var p struct {
			Title         string     `json:"title"`
			MarkdownTable string     `json:"markdown_table"`
			Headers       []string   `json:"headers"`
			Rows          [][]string `json:"rows"`
			DailyQuota    int        `json:"daily_quota"`
			Overwrite     bool       `json:"overwrite"`
			OpenTool      *bool      `json:"open_tool"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, err
		}
		title := strings.TrimSpace(p.Title)
		if title == "" {
			return "", nil, fmt.Errorf("词表标题 title 不能为空")
		}
		headers, rows := parseMemoryTableRows(p.MarkdownTable, p.Headers, p.Rows)
		if len(rows) == 0 {
			return "", nil, fmt.Errorf("未解析到有效词汇行（请确保每行至少 2 列，且最后一列为目标词汇）")
		}
		quota := p.DailyQuota
		if quota <= 0 {
			quota = 10
		}
		openTool := true
		if p.OpenTool != nil {
			openTool = *p.OpenTool
		}
		cmd := map[string]any{
			"action":      "create_deck",
			"title":       title,
			"headers":     headers,
			"rows":        rows,
			"daily_quota": quota,
			"overwrite":   p.Overwrite,
			"open_tool":   openTool,
		}
		if emit != nil {
			emit(StreamEvent{Type: "memory_command", Data: cmd})
		}
		out := map[string]any{
			"ok":          true,
			"title":       title,
			"headers":     headers,
			"total_words": len(rows),
			"daily_quota": quota,
			"message":     "词表已同步创建至用户工作台「记忆工具」。",
		}
		b, _ := json.Marshal(out)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已创建词表《%s》（%d 词）", title, len(rows))}, nil

	case "memory_update_plan":
		var p struct {
			DeckID        string     `json:"deck_id"`
			DeckTitle     string     `json:"deck_title"`
			DailyQuota    int        `json:"daily_quota"`
			ResetProgress bool       `json:"reset_progress"`
			MarkdownTable string     `json:"markdown_table"`
			AppendRows    [][]string `json:"append_rows"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, err
		}
		_, appendRows := parseMemoryTableRows(p.MarkdownTable, nil, p.AppendRows)
		cmd := map[string]any{
			"action":         "update_plan",
			"deck_id":        strings.TrimSpace(p.DeckID),
			"deck_title":     strings.TrimSpace(p.DeckTitle),
			"daily_quota":    p.DailyQuota,
			"reset_progress": p.ResetProgress,
			"append_rows":    appendRows,
		}
		if emit != nil {
			emit(StreamEvent{Type: "memory_command", Data: cmd})
		}
		out := map[string]any{
			"ok":          true,
			"deck_id":     p.DeckID,
			"deck_title":  p.DeckTitle,
			"daily_quota": p.DailyQuota,
			"appended":    len(appendRows),
			"message":     "已同步更新词表计划配置。",
		}
		b, _ := json.Marshal(out)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: "已更新记忆计划与词表内容"}, nil

	case "memory_start_practice":
		var p struct {
			DeckID        string   `json:"deck_id"`
			DeckTitle     string   `json:"deck_title"`
			SelectionMode string   `json:"selection_mode"`
			Method        string   `json:"method"`
			Count         int      `json:"count"`
			FocusMode     bool     `json:"focus_mode"`
			Words         []string `json:"words"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, err
		}
		sel := strings.TrimSpace(p.SelectionMode)
		if sel != "random" && sel != "plan" {
			sel = "plan"
		}
		meth := strings.TrimSpace(p.Method)
		if meth != "dictation" && meth != "copy" && meth != "choice" {
			meth = "dictation"
		}
		cmd := map[string]any{
			"action":         "start_practice",
			"deck_id":        strings.TrimSpace(p.DeckID),
			"deck_title":     strings.TrimSpace(p.DeckTitle),
			"selection_mode": sel,
			"method":         meth,
			"count":          p.Count,
			"focus_mode":     p.FocusMode,
			"words":          p.Words,
		}
		if emit != nil {
			emit(StreamEvent{Type: "memory_command", Data: cmd})
		}
		out := map[string]any{
			"ok":             true,
			"selection_mode": sel,
			"method":         meth,
			"focus_mode":     p.FocusMode,
			"message":        "已在「记忆工具」启动对应词汇记忆练习。",
		}
		b, _ := json.Marshal(out)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已在工作台启动记忆练习 (%s · %s)", sel, meth)}, nil
	}
	return "", nil, fmt.Errorf("未知的记忆工具：%s", name)
}
