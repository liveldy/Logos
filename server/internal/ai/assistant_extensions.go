package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/kb"
	"logos-server/internal/locks"
	"logos-server/internal/toolbox"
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

type PasswordPrompt struct {
	ID         string `json:"id"`
	ToolCallID string `json:"tool_call_id,omitempty"`
	Mode       string `json:"mode"`        // unlock | set_password | remove_password
	TargetType string `json:"target_type"` // doc | book | vault
	TargetID   string `json:"target_id,omitempty"`
	Scope      string `json:"scope,omitempty"`
	RelPath    string `json:"rel_path,omitempty"`
	Title      string `json:"title,omitempty"`
	Storage    string `json:"storage,omitempty"` // cloud | local
	Resolved   bool   `json:"resolved,omitempty"`
	Success    bool   `json:"success,omitempty"`
	Cancelled  bool   `json:"cancelled,omitempty"`
	Message    string `json:"message,omitempty"`
}

type PasswordPromptReply struct {
	PromptID  string       `json:"prompt_id"`
	Unlocked  bool         `json:"unlocked"`
	Cancelled bool         `json:"cancelled"`
	Message   string       `json:"message,omitempty"`
	LocalDoc  *LocalDocRef `json:"local_doc,omitempty"`
}

type LocalCatalogItem struct {
	Kind        string `json:"kind"` // doc | book
	ID          string `json:"id"`
	Title       string `json:"title"`
	Path        string `json:"path,omitempty"`
	BookID      string `json:"book_id,omitempty"`
	HasPassword bool   `json:"has_password,omitempty"`
	Locked      bool   `json:"locked,omitempty"`
	Archived    bool   `json:"archived,omitempty"`
}

type localLockedError struct {
	le *locks.LockedError
}

func (e *localLockedError) Error() string {
	if e != nil && e.le != nil {
		return e.le.Error()
	}
	return locks.ErrLocked.Error()
}

type extCtxKey string

const (
	liveRunCtxKey        extCtxKey = "logos_ai_live_run"
	clientSettingsCtxKey extCtxKey = "logos_ai_client_settings"
	memoryDecksCtxKey    extCtxKey = "logos_ai_memory_decks"
	localCatalogCtxKey   extCtxKey = "logos_ai_local_catalog"
)

func WithLocalCatalog(ctx context.Context, items []LocalCatalogItem) context.Context {
	if len(items) == 0 {
		return ctx
	}
	return context.WithValue(ctx, localCatalogCtxKey, items)
}

func localCatalogFromContext(ctx context.Context) []LocalCatalogItem {
	if ctx == nil {
		return nil
	}
	v, _ := ctx.Value(localCatalogCtxKey).([]LocalCatalogItem)
	return v
}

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

func buildStaticRulesAndSkillsSection(globalPrompt string, skills []auth.AssistantSkill) string {
	var b strings.Builder
	if strings.TrimSpace(globalPrompt) != "" {
		b.WriteString("\n\n[用户前置全局规则（最高优先级遵循）]:\n")
		b.WriteString(strings.TrimSpace(globalPrompt))
	}
	var enabled []auth.AssistantSkill
	for _, sk := range skills {
		if !sk.Enabled {
			continue
		}
		enabled = append(enabled, sk)
	}
	// Sort deterministically so skill order never shifts and invalidates KV prompt caches.
	sort.Slice(enabled, func(i, j int) bool {
		ci := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(enabled[i].Command)), "/")
		cj := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(enabled[j].Command)), "/")
		if ci != cj {
			return ci < cj
		}
		return enabled[i].Name < enabled[j].Name
	})
	if len(enabled) > 0 {
		b.WriteString("\n\n[已启用技能列表（当用户需求高度匹配某技能或通过 /command 显式触发时遵循对应技能规范）]:")
		for _, sk := range enabled {
			cmd := strings.TrimPrefix(strings.TrimSpace(sk.Command), "/")
			desc := strings.TrimSpace(sk.Description)
			b.WriteString(fmt.Sprintf("\n- /%s (%s): %s", cmd, sk.Name, desc))
		}
	}
	return b.String()
}

func buildTriggeredSkillsNote(skills []auth.AssistantSkill, latestUserMsg string) string {
	var triggered []auth.AssistantSkill
	trimmedMsg := strings.TrimSpace(latestUserMsg)
	if trimmedMsg == "" {
		return ""
	}
	for _, sk := range skills {
		if !sk.Enabled {
			continue
		}
		cmd := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(sk.Command)), "/")
		if cmd != "" && strings.HasPrefix(strings.ToLower(trimmedMsg), "/"+cmd) {
			rest := trimmedMsg[len("/"+cmd):]
			if rest == "" || rest[0] == ' ' || rest[0] == '\t' || rest[0] == '\n' {
				triggered = append(triggered, sk)
			}
		}
	}
	if len(triggered) == 0 {
		return ""
	}
	sort.Slice(triggered, func(i, j int) bool {
		return strings.ToLower(triggered[i].Command) < strings.ToLower(triggered[j].Command)
	})
	var b strings.Builder
	for _, sk := range triggered {
		cmd := strings.TrimPrefix(strings.TrimSpace(sk.Command), "/")
		b.WriteString(fmt.Sprintf("\n\n[当前用户已触发技能 /%s — %s 完整指令]:\n%s", cmd, sk.Name, strings.TrimSpace(sk.Prompt)))
	}
	return b.String()
}

// buildCustomRulesAndSkillsSection combines static rules/skills and triggered skill prompts.
// The main assistant loop calls buildStaticRulesAndSkillsSection in system prompt and
// buildTriggeredSkillsNote on the latest user turn to preserve prefix KV caching.
func buildCustomRulesAndSkillsSection(globalPrompt string, skills []auth.AssistantSkill, latestUserMsg string) string {
	return buildStaticRulesAndSkillsSection(globalPrompt, skills) + buildTriggeredSkillsNote(skills, latestUserMsg)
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
								"calculator": map[string]any{"type": "boolean"},
								"planner":    map[string]any{"type": "boolean"},
								"scheduler":  map[string]any{"type": "boolean"},
								"resume":     map[string]any{"type": "boolean"},
								"quiz":       map[string]any{"type": "boolean"},
								"memory":     map[string]any{"type": "boolean"},
								"teaching":   map[string]any{"type": "boolean"},
								"collab":     map[string]any{"type": "boolean"},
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
						"immersive_reading": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"enabled":          map[string]any{"type": "boolean", "description": "是否开启沉浸阅读模式（仅移动端生效）"},
								"words_per_minute": map[string]any{"type": "integer", "description": "阅读时间估计所用的一分钟阅读文字量（默认 380）"},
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
	for _, sectionKey := range []string{"linguistics", "metasearch", "workbench_tools", "notifications", "archive_policy", "immersive_reading"} {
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

func resumeAssistantToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "resume_list_presets",
				"description": "获取 Logos「格式化文档」工作台的全部内置预设模板（涵盖简历、商业发票、荣誉证书、身份凭证卡、正式通知函）与 @doc 代码协议规范。",
				"parameters":  map[string]any{"type": "object", "properties": map[string]any{}},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "resume_build_and_preview",
				"description": "使用预设模板填充信息，或传入自定义 @doc 协议代码，校验后同步推送到用户的「格式化文档」工作台实时渲染预览。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"title":      map[string]any{"type": "string", "description": "文档标题（如 个人简历 - 后端架构师 / 商业结算发票 / 荣誉证书）"},
						"template":   map[string]any{"type": "string", "description": "预设模板：classic_grid | editorial_center | slate_band | academic_navy | clean_azure | commercial_invoice | honor_certificate | id_badge_card | formal_letter | custom"},
						"theme":      map[string]any{"type": "string", "description": "配色主题：charcoal | slate | navy | azure | cobalt | emerald | indigo"},
						"profile":    map[string]any{"type": "object", "description": "基础主体信息对象 {name, role, phone, email, location, website, avatar, summary}"},
						"custom_dsl": map[string]any{"type": "string", "description": "自定义或修改后的完整 @doc 协议源码（直接编写指令文本，无需外层代码块围栏）"},
						"open_tool":  map[string]any{"type": "boolean", "description": "是否在工作台界面自动打开「格式化文档」面板，默认 true"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "resume_save_kb",
				"description": "将纯净 @doc 协议代码保存为知识库专属格式化文档（默认后缀 .fdoc.md，全文件直接使用 @doc/@profile/@table/@section/@stamp 指令，禁止混入普通散文或代码围栏）。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"title":      map[string]any{"type": "string", "description": "文档标题（如 张三_全栈简历 或 Q4_商业发票）"},
						"path":       map[string]any{"type": "string", "description": "可选知识库保存路径（默认自动补全 .fdoc.md 后缀）"},
						"book_id":    map[string]any{"type": "string", "description": "可选所属书籍 ID"},
						"group_name": map[string]any{"type": "string", "description": "可选所属分组名"},
						"dsl":        map[string]any{"type": "string", "description": "完整的 @doc 协议源码"},
						"reason":     map[string]any{"type": "string", "description": "保存变更说明"},
					},
					"required": []string{"title", "dsl"},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "resume_export_pdf",
				"description": "将指定的格式化文档预设或自定义 @doc 代码排版渲染为对应页面规格（A4/横版A4/卡片）的 PDF 文件供用户预览与导出。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"title":    map[string]any{"type": "string", "description": "导出的 PDF 标题 / 文件名"},
						"template": map[string]any{"type": "string"},
						"theme":    map[string]any{"type": "string"},
						"profile":  map[string]any{"type": "object"},
						"dsl":      map[string]any{"type": "string", "description": "@doc 协议源码"},
					},
				},
			},
		},
	}
}

func (a *Assistant) executeResumeTool(
	ctx context.Context,
	ownerID string,
	sess *Session,
	tcID string,
	name string,
	argsJSON string,
	emit func(StreamEvent),
	tracker *turnTracker,
) (string, *tools.Result, map[string]any, error) {
	switch name {
	case "resume_list_presets":
		presets := tools.ListResumePresets()
		dslSyntax := `@doc type="resume|invoice|certificate|id_card|letter"
template: classic_grid | editorial_center | slate_band | academic_navy | clean_azure | commercial_invoice | honor_certificate | id_badge_card | formal_letter | custom
theme: charcoal | slate | navy | azure | cobalt | emerald | indigo
title: 文档标题
page: A4 | A4-landscape | card
header_style: grid_title | editorial_center | slate_band | navy_bar | clean_right | invoice_head | cert_frame | card_split | letter_head
table_border: solid | light | clean
@end
@profile
name: 主体名称
role: 岗位 / 副标题 / 函件编号
phone: 电话 / 证件号 / 颁发日期
email: 邮箱 / 日期
location: 城市 / 机构 / 部门
website: 链接 / 发票号 / 有效期
avatar: 照片URL或资源仓链接(/gemini.jpg、https://... 或 vault://uploads/xxx.jpg)
summary: 摘要或说明（多段可用 <br> 分隔）
@end
@split cols="50%,50%" ... @left ... @right ... @end
@table title="表格标题" cols="14%,26%,14%,27%,19%" border="solid"
@header 列1 | 列2 | 列3 | 列4
| {bold}字段 | {{profile.name}} | {rowspan=4;align=center}![证件照]({{profile.avatar}}) |
| {bold}核心成果 | {colspan=2}时间 :: 单位 :: 职位<br>• 要点一<br>---<br>分类 :: 技能详情 |
@end
@image src="vault://uploads/avatar.jpg" alt="附图" width="110px" align="center" caption="说明"
@stamp text="核验签章" sub="LOGOS 2026" color="#1e3a5f" align="right"
@divider
@spacer height="16px"
@section title="章节标题" en_title="ENGLISH SUBTITLE" layout="cards|timeline|grid|table|kv_table|bullets|text" cols="50%,50%"
@item title="单位" subtitle="职位" period="时间" badge="标签" ... @end
@card title="卡片" tag="指标" ... @end
@end`
		out := map[string]any{
			"ok":              true,
			"presets":         presets,
			"dsl_syntax":      dslSyntax,
			"vault_image_tip": "支持外链 https://... 与 Logos 资源仓内部链接 vault://uploads/<路径>、vault://artifacts/<路径>；可先调用 workspace_list_files 查找用户资源仓图片文件。",
			"kb_strict_tip":   "知识库格式化文档默认使用 .fdoc.md 后缀（兼容读取旧 .resume.md），全文件直接采用 @doc 指令协议，禁止使用外层 Markdown 代码块包裹。",
		}
		b, _ := json.Marshal(out)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("返回 %d 种格式化文档预设模板与 @doc 协议规范", len(presets))}, nil, nil

	case "resume_build_and_preview":
		var p struct {
			Title     string               `json:"title"`
			Template  string               `json:"template"`
			Theme     string               `json:"theme"`
			Profile   *tools.ResumeProfile `json:"profile"`
			CustomDSL string               `json:"custom_dsl"`
			OpenTool  *bool                `json:"open_tool"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, nil, err
		}
		dsl := strings.TrimSpace(p.CustomDSL)
		if dsl != "" {
			if body, isRes, exErr := tools.ExtractResumeBlock(dsl); isRes {
				if exErr != nil {
					return "", nil, nil, exErr
				}
				dsl = body
			}
		} else {
			dsl = tools.BuildPresetResumeDSL(p.Template, p.Profile, p.Theme)
		}
		spec, err := tools.ParseResumeDSL(dsl)
		if err != nil {
			return "", nil, nil, fmt.Errorf("简历 DSL 解析失败: %w", err)
		}
		title := strings.TrimSpace(p.Title)
		if title == "" {
			if spec.Profile.Name != "" {
				title = spec.Profile.Name + " - 简历"
			} else {
				title = "个人简历"
			}
		}
		openTool := true
		if p.OpenTool != nil {
			openTool = *p.OpenTool
		}
		cmd := map[string]any{
			"action":    "load_resume",
			"title":     title,
			"template":  spec.Meta.Template,
			"dsl":       dsl,
			"open_tool": openTool,
		}
		if emit != nil {
			emit(StreamEvent{Type: "resume_command", Data: cmd})
		}
		wrapped := tools.WrapResumeDocument(dsl)
		out := map[string]any{
			"ok":       true,
			"title":    title,
			"template": spec.Meta.Template,
			"blocks":   len(spec.Blocks),
			"dsl":      dsl,
			"markdown": wrapped,
			"message":  "已生成结构化简历并同步打开「简历工作台」实时预览。",
		}
		b, _ := json.Marshal(out)
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已在简历工作台加载《%s》(%s)", title, spec.Meta.Template), MarkdownSnippet: wrapped}, nil, nil

	case "resume_save_kb":
		var p struct {
			Title     string `json:"title"`
			Path      string `json:"path"`
			BookID    string `json:"book_id"`
			GroupName string `json:"group_name"`
			DSL       string `json:"dsl"`
			Reason    string `json:"reason"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, nil, err
		}
		raw := strings.TrimSpace(p.DSL)
		if raw == "" {
			return "", nil, nil, fmt.Errorf("dsl 参数不能为空")
		}
		raw = tools.WrapResumeDocument(raw)
		if _, pErr := tools.ParseResumeDSL(raw); pErr != nil {
			return "", nil, nil, pErr
		}
		ttl := strings.TrimSpace(p.Title)
		if ttl == "" {
			ttl = "个人简历"
		}
		savePath := strings.TrimSpace(p.Path)
		if savePath == "" {
			savePath = "格式化文档/" + ttl + ".fdoc.md"
		} else if !tools.HasResumeSuffix(savePath) {
			stem, _ := tools.SplitDerivedDocExt(savePath)
			savePath = stem + ".fdoc.md"
		}
		if vErr := tools.ValidateResumeKBDocumentForPath(savePath, raw); vErr != nil {
			return "", nil, nil, vErr
		}
		target := savePath
		if p.BookID != "" || p.GroupName != "" {
			metaBytes, _ := json.Marshal(map[string]string{
				"book_id":    p.BookID,
				"group_name": p.GroupName,
				"path":       savePath,
			})
			target = string(metaBytes)
		}
		archPolicy, hasAP := auth.ArchivePolicyFromContext(ctx)
		if !hasAP {
			archPolicy = a.resolveArchivePolicyForRequest(ownerID, nil)
		}
		var prop *kb.Proposal
		sessID := ""
		if sess != nil {
			sessID = sess.ID
		}
		if err := a.withLockRetry(ctx, ownerID, sessID, tcID, emit, func() error {
			var cErr error
			prop, cErr = a.kbMgr.CreateProposalFor(ownerID, sessID, "", "create", target, ttl, p.Reason, raw)
			return cErr
		}); err != nil {
			return "", nil, nil, err
		}
		policy := string(config.PolicyAskAlways)
		if sess != nil {
			policy = a.currentSessionPolicy(ownerID, sess.ID, sess.PermissionPolicy)
			sess.PermissionPolicy = policy
		}
		if policy == string(config.PolicySessionAuto) || policy == string(config.PolicyAskModify) {
			approved, doc, aErr := a.kbMgr.ApproveProposalWithPolicyFor(ownerID, prop.ID, nil, "简历保存至知识库", archPolicy.AllowReadEdit)
			if aErr == nil {
				prop = approved
				if tracker != nil && doc != nil {
					tracker.createdDocIDs = append(tracker.createdDocIDs, doc.ID)
				}
				emit(StreamEvent{Type: "proposal", Data: prop})
				docID := ""
				if doc != nil {
					docID = doc.ID
				}
				emit(StreamEvent{Type: "resume_command", Data: map[string]any{"action": "saved_kb", "doc_id": docID, "title": ttl}})
				b, _ := json.Marshal(map[string]any{"ok": true, "status": "approved", "doc_id": docID, "title": ttl, "message": "纯格式简历已保存至知识库。"})
				return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已将简历《%s》保存到知识库", ttl)}, map[string]any{"proposal": prop}, nil
			}
		}
		emit(StreamEvent{Type: "proposal", Data: prop})
		b, _ := json.Marshal(map[string]any{"ok": true, "status": "pending_user_approval", "proposal_id": prop.ID, "title": ttl, "message": "简历保存提案已提交，请用户在页面确认保存。"})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("等待用户确认保存简历《%s》", ttl)}, map[string]any{"proposal": prop}, nil

	case "resume_export_pdf":
		if a.registry == nil {
			return "", nil, nil, fmt.Errorf("工具注册表未就绪")
		}
		var rawMap map[string]any
		_ = json.Unmarshal([]byte(argsJSON), &rawMap)
		if rawMap == nil {
			rawMap = map[string]any{}
		}
		rawMap["action"] = "export_pdf"
		execBytes, _ := json.Marshal(rawMap)
		sessID := ""
		if sess != nil {
			sessID = sess.ID
		}
		res, err := a.registry.Execute(ctx, "assistant", sessID, "resume_builder", execBytes)
		if err != nil {
			return "", nil, nil, err
		}
		b, _ := json.Marshal(res.Data)
		return string(b), res, nil, nil
	}
	return "", nil, nil, fmt.Errorf("未知的简历工具：%s", name)
}

func findLocalCatalogItem(ctx context.Context, targetType, query string) (LocalCatalogItem, bool) {
	items := localCatalogFromContext(ctx)
	if len(items) == 0 {
		return LocalCatalogItem{}, false
	}
	q := strings.TrimSpace(query)
	norm := strings.TrimLeft(strings.ReplaceAll(q, "\\", "/"), "/")
	wantKind := strings.ToLower(strings.TrimSpace(targetType))
	for _, it := range items {
		if wantKind != "" && it.Kind != wantKind {
			continue
		}
		if it.ID == q || (it.Path != "" && (it.Path == q || it.Path == norm)) || strings.EqualFold(it.Title, q) {
			return it, true
		}
	}
	return LocalCatalogItem{}, false
}

func (a *Assistant) requestUserPasswordAction(
	ctx context.Context,
	ownerID, sessionID, tcID, mode, targetType, targetID, scope, relPath, title, storage string,
	emit func(StreamEvent),
) (PasswordPromptReply, bool) {
	lr := liveRunFromContext(ctx)
	if lr == nil || lr.pwReplyCh == nil {
		return PasswordPromptReply{}, false
	}
	if storage == "" {
		storage = "cloud"
	}
	promptID := "pw_" + uuid.NewString()[:8]
	prompt := &PasswordPrompt{
		ID:         promptID,
		ToolCallID: tcID,
		Mode:       mode,
		TargetType: targetType,
		TargetID:   targetID,
		Scope:      scope,
		RelPath:    relPath,
		Title:      title,
		Storage:    storage,
	}
	if emit != nil {
		emit(StreamEvent{Type: "password_prompt", Data: prompt})
	}
	for {
		select {
		case <-ctx.Done():
			return PasswordPromptReply{PromptID: promptID, Cancelled: true}, true
		case rep := <-lr.pwReplyCh:
			if rep.PromptID != "" && rep.PromptID != promptID {
				continue
			}
			if rep.LocalDoc != nil && rep.LocalDoc.ID != "" && sessionID != "" {
				ldCopy := *rep.LocalDoc
				ldCopy.Locked = false
				a.cacheSessionLocalDocsWithPolicy(ownerID, sessionID, []LocalDocRef{ldCopy}, true)
			}
			resolved := &PasswordPrompt{
				ID:         promptID,
				ToolCallID: tcID,
				Mode:       mode,
				TargetType: targetType,
				TargetID:   targetID,
				Scope:      scope,
				RelPath:    relPath,
				Title:      title,
				Storage:    storage,
				Resolved:   true,
				Success:    rep.Unlocked && !rep.Cancelled,
				Cancelled:  rep.Cancelled,
				Message:    rep.Message,
			}
			if emit != nil {
				emit(StreamEvent{Type: "password_resolved", Data: resolved})
			}
			return rep, true
		}
	}
}

func (a *Assistant) withLockRetry(ctx context.Context, ownerID, sessionID, tcID string, emit func(StreamEvent), fn func() error) error {
	for attempt := 0; attempt < 3; attempt++ {
		err := fn()
		if err == nil {
			return nil
		}
		if locErr, ok := err.(*localLockedError); ok && locErr != nil && locErr.le != nil {
			rep, waited := a.requestUserPasswordAction(
				ctx, ownerID, sessionID, tcID,
				"unlock", locErr.le.TargetType, locErr.le.TargetID, locErr.le.Scope, locErr.le.RelPath, locErr.le.Title, "local", emit,
			)
			if !waited {
				return locErr.le
			}
			if rep.Unlocked && !rep.Cancelled {
				continue
			}
			return fmt.Errorf("用户取消了对本地「%s」的密码验证", locErr.le.Title)
		}
		if le, ok := locks.AsLockedError(err); ok {
			rep, waited := a.requestUserPasswordAction(
				ctx, ownerID, sessionID, tcID,
				"unlock", le.TargetType, le.TargetID, le.Scope, le.RelPath, le.Title, "cloud", emit,
			)
			if !waited {
				return err
			}
			if rep.Unlocked && !rep.Cancelled {
				continue
			}
			label := le.Title
			if label == "" {
				label = le.RelPath
			}
			if label == "" {
				label = le.TargetID
			}
			return fmt.Errorf("用户取消了对「%s」的密码验证", label)
		}
		return err
	}
	return locks.ErrLocked
}

func lockProtectToolsDef(includeVault bool) []map[string]any {
	defs := []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name": "kb_protect",
				"description": "对知识库文档或书籍执行加密（设置/修改密码）、移除密码、解锁或立即重新锁定。解锁一次后 1 小时内用户与助手免密操作。安全规范：仅当用户在对话消息中明确写出密码文本时才可传入 password/current_password；若用户未写出密码，请务必省略密码字段，系统将自动弹出客户端直连后端的掩码密码框供用户输入，密码绝不经过大模型，回复中也绝不可复述密码。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"action", "target_type", "target"},
					"properties": map[string]any{
						"action":           map[string]any{"type": "string", "enum": []string{"set_password", "remove_password", "unlock", "relock"}, "description": "set_password（设置/修改密码）| remove_password（移除密码）| unlock（验证密码解锁1小时）| relock（立即重新上锁）"},
						"target_type":      map[string]any{"type": "string", "enum": []string{"doc", "book"}, "description": "目标类型：doc（文档）或 book（书籍）"},
						"target":           map[string]any{"type": "string", "description": "文档 ID/路径/标题 或 书籍 ID/书名"},
						"storage":          map[string]any{"type": "string", "enum": []string{"cloud", "local"}, "description": "可选：指定云端还是本地知识库，默认自动识别"},
						"password":         map[string]any{"type": "string", "description": "仅当用户在聊天中显式提供了密码时填写；否则请省略以触发安全掩码输入框"},
						"current_password": map[string]any{"type": "string", "description": "修改已有密码时若用户在聊天中显式提供了旧密码则填写；否则省略"},
					},
				},
			},
		},
	}
	if includeVault {
		defs = append(defs, map[string]any{
			"type": "function",
			"function": map[string]any{
				"name": "vault_protect",
				"description": "对资源仓（uploads 上传文件 / artifacts 产物文件或文件夹）执行加密（设置/修改密码）、移除密码、解锁或立即锁定。对文件夹加密会保护其内部所有子文件。仅当用户明确在聊天中提供了密码文本时才传入 password/current_password，否则务必省略以触发客户端掩码输入弹窗。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"action", "scope", "path"},
					"properties": map[string]any{
						"action":           map[string]any{"type": "string", "enum": []string{"set_password", "remove_password", "unlock", "relock"}},
						"scope":            map[string]any{"type": "string", "enum": []string{"uploads", "artifacts"}, "description": "资源仓根目录：uploads 或 artifacts"},
						"path":             map[string]any{"type": "string", "description": "文件或文件夹相对路径"},
						"password":         map[string]any{"type": "string", "description": "仅当用户在聊天中显式写出密码时传入；否则省略以触发安全掩码框"},
						"current_password": map[string]any{"type": "string", "description": "修改密码时的当前密码（仅当用户显式写出时传入）"},
					},
				},
			},
		})
	}
	return defs
}

func (a *Assistant) executeProtectTool(ctx context.Context, ownerID, sessionID, tcID, name, argsJSON string, emit func(StreamEvent)) (string, *tools.Result, error) {
	if name == "vault_protect" {
		var p struct {
			Action          string `json:"action"`
			Scope           string `json:"scope"`
			Path            string `json:"path"`
			Password        string `json:"password"`
			CurrentPassword string `json:"current_password"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, err
		}
		if a.authSvc == nil || a.authSvc.LockManager() == nil || ownerID == "" || strings.HasPrefix(ownerID, "client_") {
			return "", nil, fmt.Errorf("仅登录云端账号可使用资源仓加密管理")
		}
		scope := strings.ToLower(strings.TrimSpace(p.Scope))
		rel := locks.CleanVaultRel(p.Path)
		if (scope != "uploads" && scope != "artifacts") || rel == "" {
			return "", nil, fmt.Errorf("请提供有效的资源仓 scope (uploads/artifacts) 与 path")
		}
		lm := a.authSvc.LockManager()
		switch strings.ToLower(strings.TrimSpace(p.Action)) {
		case "relock":
			lm.RelockVault(ownerID, scope, rel)
			b, _ := json.Marshal(map[string]any{"ok": true, "scope": scope, "path": rel, "locked": true, "message": "已立即重新锁定该资源仓条目。"})
			return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已重新锁定 %s:%s", scope, rel)}, nil
		case "set_password", "remove_password", "unlock":
			act := strings.ToLower(strings.TrimSpace(p.Action))
			if strings.TrimSpace(p.Password) != "" {
				var err error
				var until int64
				switch act {
				case "set_password":
					err = lm.SetVaultLock(ownerID, scope, rel, p.Password, p.CurrentPassword)
				case "remove_password":
					err = lm.RemoveVaultLock(ownerID, scope, rel, p.Password)
				case "unlock":
					until, err = lm.UnlockVault(ownerID, scope, rel, p.Password)
				}
				if err == nil {
					b, _ := json.Marshal(map[string]any{"ok": true, "action": act, "scope": scope, "path": rel, "unlocked_until": until})
					return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已完成资源仓 %s（%s:%s）", act, scope, rel)}, nil
				}
				// If explicit password failed or needs interactive input, fall back to masked prompt unless live stream missing
			}
			rep, waited := a.requestUserPasswordAction(ctx, ownerID, sessionID, tcID, act, locks.TargetVault, scope+":"+rel, scope, rel, rel, "cloud", emit)
			if !waited {
				return "", nil, fmt.Errorf("需要通过安全密码框输入密码来完成 %s 操作（不可在非交互模式直接传递）", act)
			}
			if rep.Cancelled || !rep.Unlocked {
				return "", nil, fmt.Errorf("用户取消或未完成资源仓安全操作")
			}
			b, _ := json.Marshal(map[string]any{"ok": true, "action": act, "scope": scope, "path": rel, "message": "已通过安全密码验证窗口完成操作。"})
			return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已完成资源仓安全操作：%s:%s", scope, rel)}, nil
		default:
			return "", nil, fmt.Errorf("不支持的操作类型：%s", p.Action)
		}
	}

	// kb_protect
	var p struct {
		Action          string `json:"action"`
		TargetType      string `json:"target_type"`
		Target          string `json:"target"`
		Storage         string `json:"storage"`
		Password        string `json:"password"`
		CurrentPassword string `json:"current_password"`
	}
	if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
		return "", nil, err
	}
	act := strings.ToLower(strings.TrimSpace(p.Action))
	tType := strings.ToLower(strings.TrimSpace(p.TargetType))
	if tType != locks.TargetDoc && tType != locks.TargetBook {
		tType = locks.TargetDoc
	}

	storage := strings.ToLower(strings.TrimSpace(p.Storage))
	var targetID, title string
	isLocal := storage == "local"

	if !isLocal && a.kbMgr != nil {
		if cid, cTitle, _, _, lErr := a.kbMgr.LookupLockTargetFor(ownerID, tType, p.Target); lErr == nil {
			targetID = cid
			title = cTitle
			storage = "cloud"
		}
	}
	if targetID == "" {
		if lc, ok := findLocalCatalogItem(ctx, tType, p.Target); ok {
			targetID = lc.ID
			title = lc.Title
			isLocal = true
			storage = "local"
		} else if tType == locks.TargetDoc {
			if ld, ok := a.lookupCachedLocalDoc(ownerID, sessionID, p.Target); ok {
				targetID = ld.ID
				title = ld.Title
				isLocal = true
				storage = "local"
			}
		}
	}
	if targetID == "" {
		return "", nil, fmt.Errorf("未找到目标知识库%s：%s", tType, p.Target)
	}
	if storage == "" {
		storage = "cloud"
	}

	if isLocal {
		if act == "relock" {
			if emit != nil {
				emit(StreamEvent{Type: "security_command", Data: map[string]any{
					"action":      "relock",
					"target_type": tType,
					"target_id":   targetID,
					"title":       title,
					"storage":     "local",
				}})
			}
			b, _ := json.Marshal(map[string]any{"ok": true, "storage": "local", "target_type": tType, "target_id": targetID, "title": title, "message": "已通知客户端立即锁定该本地条目。"})
			return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已立即锁定本地《%s》", title)}, nil
		}
		if act != "set_password" && act != "remove_password" && act != "unlock" {
			return "", nil, fmt.Errorf("不支持的操作类型：%s", act)
		}
		rep, waited := a.requestUserPasswordAction(ctx, ownerID, sessionID, tcID, act, tType, targetID, "", "", title, "local", emit)
		if !waited {
			return "", nil, fmt.Errorf("需要通过客户端安全密码框完成本地操作")
		}
		if rep.Cancelled || !rep.Unlocked {
			return "", nil, fmt.Errorf("用户取消或未完成对本地《%s》的安全操作", title)
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "storage": "local", "action": act, "target_type": tType, "target_id": targetID, "title": title, "message": "已完成本地加密状态更新。"})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已完成《%s》安全设置 (%s)", title, act)}, nil
	}

	switch act {
	case "relock":
		if tType == locks.TargetBook {
			if _, err := a.kbMgr.RelockBookFor(ownerID, targetID); err != nil {
				return "", nil, err
			}
		} else {
			if _, err := a.kbMgr.RelockDocFor(ownerID, targetID); err != nil {
				return "", nil, err
			}
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "storage": "cloud", "action": act, "target_type": tType, "target_id": targetID, "title": title, "locked": true})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已立即锁定《%s》", title)}, nil
	case "set_password", "remove_password", "unlock":
		if strings.TrimSpace(p.Password) != "" {
			var err error
			var until int64
			switch act {
			case "set_password":
				if tType == locks.TargetBook {
					_, err = a.kbMgr.SetBookPasswordFor(ownerID, targetID, p.Password, p.CurrentPassword)
				} else {
					_, err = a.kbMgr.SetDocPasswordFor(ownerID, targetID, p.Password, p.CurrentPassword)
				}
			case "remove_password":
				if tType == locks.TargetBook {
					_, err = a.kbMgr.RemoveBookPasswordFor(ownerID, targetID, p.Password)
				} else {
					_, err = a.kbMgr.RemoveDocPasswordFor(ownerID, targetID, p.Password)
				}
			case "unlock":
				if tType == locks.TargetBook {
					_, until, err = a.kbMgr.UnlockBookFor(ownerID, targetID, p.Password)
				} else {
					_, until, err = a.kbMgr.UnlockDocFor(ownerID, targetID, p.Password)
				}
			}
			if err == nil {
				b, _ := json.Marshal(map[string]any{"ok": true, "storage": "cloud", "action": act, "target_type": tType, "target_id": targetID, "title": title, "unlocked_until": until})
				return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已完成《%s》安全设置 (%s)", title, act)}, nil
			}
		}
		rep, waited := a.requestUserPasswordAction(ctx, ownerID, sessionID, tcID, act, tType, targetID, "", "", title, "cloud", emit)
		if !waited {
			return "", nil, fmt.Errorf("需要通过安全密码框输入密码来完成对《%s》的 %s 操作", title, act)
		}
		if rep.Cancelled || !rep.Unlocked {
			return "", nil, fmt.Errorf("用户取消或未完成对《%s》的安全操作", title)
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "storage": "cloud", "action": act, "target_type": tType, "target_id": targetID, "title": title, "message": "已通过安全密码验证窗口完成操作。"})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已完成《%s》安全设置 (%s)", title, act)}, nil
	default:
		return "", nil, fmt.Errorf("不支持的操作类型：%s", p.Action)
	}
}

func toolboxAssistantToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "toolbox_list",
				"description": "查看知明 Logos 工作台中的全部工作台工具列表及当前安装状态（含内置预设核心工具：doc_convert、diagram_render、meta_search，以及可按需安装/卸载的独立解耦工具：calculator、planner、scheduler、resume、quiz、memory、teaching、collab）。",
				"parameters":  map[string]any{"type": "object", "properties": map[string]any{}},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "toolbox_install",
				"description": "在「工作台」中安装并启用指定的扩展工具（支持单个 tool_id 或批量 tool_ids：calculator / planner / scheduler / resume / quiz / memory / teaching / collab），安装记录会随账号云端同步并在所有已登录端自动下载加载。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"tool_id":  map[string]any{"type": "string", "description": "要安装的工具 ID，例如 calculator / planner / scheduler / resume / quiz / memory / teaching / collab"},
						"tool_ids": map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "批量安装的工具 ID 列表"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "toolbox_uninstall",
				"description": "从「工作台」卸载指定的已安装扩展工具（内置预设核心工具 doc_convert / diagram_render / meta_search 不可卸载）。",
				"parameters": map[string]any{
					"type": "object",
					"properties": map[string]any{
						"tool_id":  map[string]any{"type": "string", "description": "要卸载的工具 ID"},
						"tool_ids": map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "批量卸载的工具 ID 列表"},
					},
				},
			},
		},
	}
}

func (a *Assistant) executeToolboxTool(ctx context.Context, ownerID, name, argsJSON string, emit func(StreamEvent)) (string, *tools.Result, WorkbenchToolsConfig, bool, error) {
	wb, hasWB := WorkbenchToolsFromContext(ctx)
	if !hasWB {
		wb = a.resolveWorkbenchForRequest(ownerID, nil)
	}
	installedSet := map[string]bool{
		"calculator": wb.Calculator,
		"planner":    wb.Planner,
		"scheduler":   wb.Scheduler,
		"infovault":   wb.InfoVault,
		"resume":      wb.Resume,
		"sage_quotes": wb.SageQuotes,
		"recorder":    wb.Recorder,
		"quiz":        wb.Quiz,
		"memory":     wb.Memory,
		"teaching":   wb.Teaching,
		"collab":     wb.Collab,
	}
	toolboxDir := ""
	if a.cfg != nil {
		toolboxDir = a.cfg.Snapshot().ToolboxDir
	}

	if name == "toolbox_list" {
		items := toolbox.BuildCatalog(toolboxDir, installedSet)
		b, _ := json.Marshal(map[string]any{"ok": true, "catalog": items})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("列出工作台 %d 款工具", len(items))}, wb, false, nil
	}

	var p struct {
		ToolID  string   `json:"tool_id"`
		ToolIDs []string `json:"tool_ids"`
	}
	_ = json.Unmarshal([]byte(argsJSON), &p)
	ids := make([]string, 0, len(p.ToolIDs)+1)
	if s := strings.TrimSpace(p.ToolID); s != "" {
		ids = append(ids, s)
	}
	ids = append(ids, p.ToolIDs...)
	if len(ids) == 0 {
		return "", nil, wb, false, fmt.Errorf("请指定至少一个 tool_id")
	}

	install := name == "toolbox_install"
	versionMap := map[string]string{}
	var validIDs []string
	var validNames []string
	for _, rawID := range ids {
		norm := strings.ToLower(strings.TrimSpace(rawID))
		spec, ok := toolbox.FindSpec(norm)
		if !ok {
			return "", nil, wb, false, fmt.Errorf("未知工作台工具：%s", rawID)
		}
		if spec.Preset {
			if !install {
				return "", nil, wb, false, fmt.Errorf("核心预设工具「%s」为系统内置工具，不可卸载", spec.Name)
			}
			continue
		}
		validIDs = append(validIDs, spec.ID)
		validNames = append(validNames, spec.Name)
		versionMap[spec.ID] = spec.Version
	}

	isReg := ownerID != "" && !strings.HasPrefix(ownerID, "client_")
	if a.authSvc != nil && isReg && len(validIDs) > 0 {
		authCfg, _, err := a.authSvc.SetToolsInstalled(ownerID, validIDs, versionMap, install)
		if err != nil {
			return "", nil, wb, false, err
		}
		wb = WorkbenchToolsConfig{
			Quiz:       authCfg.Quiz,
			Memory:     authCfg.Memory,
			Resume:     authCfg.Resume,
			SageQuotes: authCfg.SageQuotes,
			Recorder:   authCfg.Recorder,
			Teaching:   authCfg.Teaching,
			Collab:     authCfg.Collab,
			Scheduler:  authCfg.Scheduler,
			Planner:    authCfg.Planner,
			Calculator: authCfg.Calculator,
			InfoVault:  authCfg.InfoVault,
		}
	} else {
		for _, id := range validIDs {
			switch id {
			case "calculator":
				wb.Calculator = install
			case "planner":
				wb.Planner = install
			case "scheduler":
				wb.Scheduler = install
			case "infovault":
				wb.InfoVault = install
			case "resume":
				wb.Resume = install
			case "sage_quotes":
				wb.SageQuotes = install
			case "recorder":
				wb.Recorder = install
			case "quiz":
				wb.Quiz = install
			case "memory":
				wb.Memory = install
			case "teaching":
				wb.Teaching = install
			case "collab":
				wb.Collab = install
			}
		}
	}

	var curIDs []string
	for _, sp := range toolbox.AllSpecs() {
		if sp.Preset {
			continue
		}
		switch sp.ID {
		case "calculator":
			if wb.Calculator {
				curIDs = append(curIDs, sp.ID)
			}
		case "planner":
			if wb.Planner {
				curIDs = append(curIDs, sp.ID)
			}
		case "scheduler":
			if wb.Scheduler {
				curIDs = append(curIDs, sp.ID)
			}
		case "infovault":
			if wb.InfoVault {
				curIDs = append(curIDs, sp.ID)
			}
		case "resume":
			if wb.Resume {
				curIDs = append(curIDs, sp.ID)
			}
		case "sage_quotes":
			if wb.SageQuotes {
				curIDs = append(curIDs, sp.ID)
			}
		case "recorder":
			if wb.Recorder {
				curIDs = append(curIDs, sp.ID)
			}
		case "quiz":
			if wb.Quiz {
				curIDs = append(curIDs, sp.ID)
			}
		case "memory":
			if wb.Memory {
				curIDs = append(curIDs, sp.ID)
			}
		case "teaching":
			if wb.Teaching {
				curIDs = append(curIDs, sp.ID)
			}
		case "collab":
			if wb.Collab {
				curIDs = append(curIDs, sp.ID)
			}
		}
	}

	actionName := "install"
	actionZh := "安装"
	if !install {
		actionName = "uninstall"
		actionZh = "卸载"
	}
	payload := map[string]any{
		"action":          actionName,
		"tool_ids":        validIDs,
		"installed_tools": curIDs,
		"workbench_tools": wb,
	}
	if emit != nil {
		emit(StreamEvent{Type: "toolbox_changed", Data: payload})
	}
	if a.eventHook != nil && isReg {
		a.eventHook(ownerID, "toolbox_changed", map[string]any{
			"user_id":         ownerID,
			"action":          actionName,
			"tool_ids":        validIDs,
			"installed_tools": curIDs,
		})
	}
	b, _ := json.Marshal(map[string]any{
		"ok":              true,
		"action":          actionName,
		"tool_ids":        validIDs,
		"installed_tools": curIDs,
		"workbench_tools": wb,
		"message":         fmt.Sprintf("已%s：%s", actionZh, strings.Join(validNames, "、")),
	})
	return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("工作台已%s %s", actionZh, strings.Join(validNames, "、"))}, wb, true, nil
}
