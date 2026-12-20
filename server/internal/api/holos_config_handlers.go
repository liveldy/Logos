package api

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"

	"logos-server/internal/monitor"
	"logos-server/internal/runtimecfg"
)

func (s *Server) ensureRuntimeCfg() *runtimecfg.Manager {
	if s.runtimeCfg == nil && s.authSvc != nil && s.authSvc.Store() != nil {
		s.runtimeCfg = runtimecfg.NewManager(s.authSvc.Store())
		if s.assistant != nil {
			s.assistant.SetRuntimeConfig(s.runtimeCfg)
		}
		if s.teachSvc != nil {
			s.teachSvc.SetRuntimeConfig(s.runtimeCfg)
		}
	}
	return s.runtimeCfg
}

// BuildHolosRuntimeConfigPanels exposes Logos Assistant Agent, Teaching Studio Agent,
// and internal server configuration panels for Holos admin management (Section 6.6 dynamic forms).
func (s *Server) BuildHolosRuntimeConfigPanels() []monitor.Panel {
	mgr := s.ensureRuntimeCfg()
	asst := runtimecfg.DefaultAssistantAgentConfig()
	teach := runtimecfg.DefaultTeachingAgentConfig()
	appCfg := runtimecfg.DefaultAppInternalConfig()
	if mgr != nil {
		asst = mgr.Assistant()
		teach = mgr.Teaching()
		appCfg = mgr.AppInternal()
	}

	toolCount := 0
	if s.registry != nil {
		toolCount = len(s.registry.OpenAITools())
	}
	asstStatus := "默认策略"
	if strings.TrimSpace(asst.SystemPromptOverride) != "" || strings.TrimSpace(asst.ToolUsageGuide) != "" {
		asstStatus = "已自定义"
	}
	teachStatus := "默认策略"
	if strings.TrimSpace(teach.CoordinatorPrompt) != "" || strings.TrimSpace(teach.SubAgentPrompt) != "" || strings.TrimSpace(teach.CoordinatorSyncPrompt) != "" {
		teachStatus = "已自定义"
	}
	cacheMode := "已启用"
	if !asst.EnablePromptCacheKey {
		cacheMode = "已关闭"
	}

	asstDisabledText := "无"
	if len(asst.DisabledTools) > 0 {
		asstDisabledText = strings.Join(asst.DisabledTools, ", ")
	}

	return []monitor.Panel{
		{
			ID:          "agent_assistant_cfg",
			Title:       "Logos 助手智能体配置",
			Description: "查看与管理 Logos 主助手的系统提示词、工具调用规范说明、最大轮数、上下文压缩预算、提示词缓存键策略及禁用工具列表。",
			Items: []monitor.PanelItem{
				{
					ID:       "assistant_agent",
					Title:    "主助手提示词与工具编排策略",
					Subtitle: fmt.Sprintf("注册表工具 %d 个 · 最大轮数 %d · 压缩阈值 %d 字 · 缓存键 %s · 禁用工具: %s", toolCount, asst.MaxAgentRounds, asst.CompactBudgetChars, cacheMode, asstDisabledText),
					Status:   asstStatus,
				},
			},
			Actions: []monitor.PanelAction{
				{
					ID:               "edit_assistant_cfg",
					Label:            "编辑主助手配置",
					Style:            "primary",
					Scope:            "panel",
					ModalFetchAction: "get_assistant_cfg",
				},
				{
					ID:    "reset_assistant_cfg",
					Label: "恢复默认",
					Style: "ghost",
					Scope: "panel",
					Confirm: "确认将 Logos 主助手配置恢复为系统默认值？",
				},
			},
		},
		{
			ID:          "agent_teaching_cfg",
			Title:       "教学工具智能体配置",
			Description: "管理 1 对 1 教学工坊的主控规划智能体、分讲授课子智能体、自动同步提示词与协同开关。",
			Items: []monitor.PanelItem{
				{
					ID:       "teaching_agent",
					Title:    "总控与分讲子智能体协同策略",
					Subtitle: fmt.Sprintf("授课最大轮数 %d · 同步最大轮数 %d · 汇报自动同步=%v · 结课自动同步=%v", teach.MaxRounds, teach.SyncMaxRounds, teach.AutoSyncOnReport, teach.AutoSyncOnHandoff),
					Status:   teachStatus,
				},
			},
			Actions: []monitor.PanelAction{
				{
					ID:               "edit_teaching_cfg",
					Label:            "编辑教学智能体",
					Style:            "primary",
					Scope:            "panel",
					ModalFetchAction: "get_teaching_cfg",
				},
				{
					ID:      "reset_teaching_cfg",
					Label:   "恢复默认",
					Style:   "ghost",
					Scope:   "panel",
					Confirm: "确认将教学工具智能体配置恢复为系统默认值？",
				},
			},
		},
		{
			ID:          "app_internal_cfg",
			Title:       "程序内部运行参数配置",
			Description: "管理引用文档内联长度、共享预览内联上限、文档转换 LLM 截断字符、管理员免审策略与公告文案。",
			Items: []monitor.PanelItem{
				{
					ID:       "app_internal",
					Title:    "核心阈值与运营策略",
					Subtitle: fmt.Sprintf("文档引用上限 %d 字 · 共享引用上限 %d 字 · 转换模型上限 %d 字 · 管理员免审=%v", appCfg.InlineDocRefLimit, appCfg.InlineShareDocLimit, appCfg.DocConvertLLMChars, appCfg.AdminShareAutoApprove),
					Status:   "运行中",
				},
			},
			Actions: []monitor.PanelAction{
				{
					ID:               "edit_app_internal_cfg",
					Label:            "编辑内部参数",
					Style:            "primary",
					Scope:            "panel",
					ModalFetchAction: "get_app_internal_cfg",
				},
				{
					ID:      "reset_app_internal_cfg",
					Label:   "恢复默认",
					Style:   "ghost",
					Scope:   "panel",
					Confirm: "确认将程序内部运行参数恢复为系统默认值？",
				},
			},
		},
	}
}

func (s *Server) assistantToolSummaryText() string {
	lines := []string{
		"核心常驻工具（注册表 + 内置）：doc_convert, meta_search, web_download, diagram_render, control_diagram_transform, image_to_diagram, kb_*, share_*, workspace_*, ask_user, assistant_settings_*, toolbox_*",
		"百宝箱按需解锁工具：calculator_*, planner_*, scheduler_*, infovault_*, resume_*, quiz_engine, memory_*, collab_*",
		"机制说明：系统提示词中按当前用户的百宝箱安装状态动态拼接可用工具规范与调用方法；同时启用稳定前缀（静态启用技能摘要 + 周期式历史压缩 + prompt_cache_key）以保持高缓存命中率。",
	}
	if s.registry != nil {
		raw := s.registry.OpenAITools()
		names := make([]string, 0, len(raw))
		for _, t := range raw {
			if fn, ok := t["function"].(map[string]any); ok {
				if n, _ := fn["name"].(string); n != "" {
					names = append(names, n)
				}
			}
		}
		if len(names) > 0 {
			lines = append(lines, "当前工具注册表实时工具("+strconv.Itoa(len(names))+")："+strings.Join(names, ", "))
		}
	}
	return strings.Join(lines, "\n")
}

func (s *Server) handleHolosRuntimeConfigAction(panelID, actionID, itemID string, extra map[string]any, actorID, actorName string) (map[string]any, int, error) {
	mgr := s.ensureRuntimeCfg()
	if mgr == nil {
		return nil, http.StatusServiceUnavailable, fmt.Errorf("运行时配置管理器未初始化")
	}
	actor := firstNonEmpty(actorName, actorID, "holos-admin")

	switch panelID {
	case "agent_assistant_cfg":
		switch actionID {
		case "get_assistant_cfg":
			cur := mgr.Assistant()
			disabledStr := strings.Join(cur.DisabledTools, ", ")
			tempStr := ""
			if cur.DefaultTemperature != nil {
				tempStr = fmt.Sprintf("%.2f", *cur.DefaultTemperature)
			}
			fields := []monitor.PanelActionField{
				{Name: "tool_mechanism_info", Label: "当前工具编排与调用机制说明（只读）", Type: "textarea", Value: s.assistantToolSummaryText()},
				{Name: "system_prompt_override", Label: "主助手系统提示词覆写（留空使用内置默认提示词）", Type: "textarea", Value: cur.SystemPromptOverride, Placeholder: "留空则保留 Logos 内置三维协同系统提示词"},
				{Name: "tool_usage_guide", Label: "附加工具使用规范（追加至系统提示词末尾）", Type: "textarea", Value: cur.ToolUsageGuide, Placeholder: "例如：优先调用科学计算器验证复杂方程..."},
				{Name: "max_agent_rounds", Label: "单轮最大工具调用轮数 (4~96)", Type: "number", Value: cur.MaxAgentRounds},
				{Name: "compact_budget_chars", Label: "周期压缩预算字符阈值 (20000~600000)", Type: "number", Value: cur.CompactBudgetChars},
				{Name: "enable_prompt_cache_key", Label: "启用 prompt_cache_key 与提示词前缀缓存路由", Type: "boolean", Value: cur.EnablePromptCacheKey},
				{Name: "default_temperature", Label: "全局默认温度覆盖（留空跟随用户设置，范围 0~2）", Type: "text", Value: tempStr, Placeholder: "例如 0.3"},
				{Name: "disabled_tools", Label: "全局禁用工具名（逗号分隔，如 collab_post_message）", Type: "text", Value: disabledStr, Placeholder: "留空表示全部按用户百宝箱状态启用"},
			}
			return map[string]any{
				"ok":          true,
				"title":       "Logos 助手智能体配置",
				"save_action": "save_assistant_cfg",
				"fields":      fields,
				"config":      cur,
			}, http.StatusOK, nil

		case "save_assistant_cfg":
			cur := mgr.Assistant()
			if v, ok := extraString(extra, "system_prompt_override"); ok {
				cur.SystemPromptOverride = v
			}
			if v, ok := extraString(extra, "tool_usage_guide"); ok {
				cur.ToolUsageGuide = v
			}
			if v, ok := extraInt(extra, "max_agent_rounds"); ok {
				cur.MaxAgentRounds = v
			}
			if v, ok := extraInt(extra, "compact_budget_chars"); ok {
				cur.CompactBudgetChars = v
			}
			if v, ok := extraBool(extra, "enable_prompt_cache_key"); ok {
				cur.EnablePromptCacheKey = v
			}
			if v, ok := extraString(extra, "default_temperature"); ok {
				tv := strings.TrimSpace(v)
				if tv == "" {
					cur.DefaultTemperature = nil
				} else if f, err := strconv.ParseFloat(tv, 64); err == nil && f >= 0 && f <= 2 {
					cur.DefaultTemperature = &f
				}
			}
			if v, ok := extraString(extra, "disabled_tools"); ok {
				cur.DisabledTools = splitCommaList(v)
			} else if rawSlice, ok := extra["disabled_tools"].([]any); ok {
				list := make([]string, 0, len(rawSlice))
				for _, it := range rawSlice {
					if s := strings.TrimSpace(fmt.Sprint(it)); s != "" {
						list = append(list, s)
					}
				}
				cur.DisabledTools = list
			}
			saved, err := mgr.SetAssistant(cur, actor)
			if err != nil {
				return nil, http.StatusInternalServerError, err
			}
			if s.holosCtrl != nil {
				s.holosCtrl.SyncNow()
			}
			return map[string]any{"ok": true, "message": "Logos 助手智能体配置已保存并实时生效", "config": saved}, http.StatusOK, nil

		case "reset_assistant_cfg":
			saved, err := mgr.SetAssistant(runtimecfg.DefaultAssistantAgentConfig(), actor)
			if err != nil {
				return nil, http.StatusInternalServerError, err
			}
			if s.holosCtrl != nil {
				s.holosCtrl.SyncNow()
			}
			return map[string]any{"ok": true, "message": "Logos 助手智能体配置已恢复默认值", "config": saved}, http.StatusOK, nil
		}

	case "agent_teaching_cfg":
		switch actionID {
		case "get_teaching_cfg":
			cur := mgr.Teaching()
			fields := []monitor.PanelActionField{
				{Name: "coordinator_prompt", Label: "总控规划智能体附加/覆写提示词（留空用内置默认）", Type: "textarea", Value: cur.CoordinatorPrompt, Placeholder: "管理大纲规划、课时分配与跨分讲统筹策略"},
				{Name: "subagent_prompt", Label: "分讲授课子智能体附加/覆写提示词（留空用内置默认）", Type: "textarea", Value: cur.SubAgentPrompt, Placeholder: "管理单讲授课风格、测验联动与汇报触发策略"},
				{Name: "coordinator_sync_prompt", Label: "分讲汇报后总控自动同步提示词（留空用内置默认）", Type: "textarea", Value: cur.CoordinatorSyncPrompt, Placeholder: "指导总控收到汇报/结课交接后如何更新后续学习计划"},
				{Name: "max_rounds", Label: "授课对话最大工具轮数 (2~48)", Type: "number", Value: cur.MaxRounds},
				{Name: "sync_max_rounds", Label: "总控同步最大工具轮数 (1~24)", Type: "number", Value: cur.SyncMaxRounds},
				{Name: "auto_sync_on_report", Label: "分讲子智能体汇报时自动触发总控同步", Type: "boolean", Value: cur.AutoSyncOnReport},
				{Name: "auto_sync_on_handoff", Label: "分讲结课交接时自动触发总控同步", Type: "boolean", Value: cur.AutoSyncOnHandoff},
			}
			return map[string]any{
				"ok":          true,
				"title":       "教学工具智能体配置",
				"save_action": "save_teaching_cfg",
				"fields":      fields,
				"config":      cur,
			}, http.StatusOK, nil

		case "save_teaching_cfg":
			cur := mgr.Teaching()
			if v, ok := extraString(extra, "coordinator_prompt"); ok {
				cur.CoordinatorPrompt = v
			}
			if v, ok := extraString(extra, "subagent_prompt"); ok {
				cur.SubAgentPrompt = v
			}
			if v, ok := extraString(extra, "coordinator_sync_prompt"); ok {
				cur.CoordinatorSyncPrompt = v
			}
			if v, ok := extraInt(extra, "max_rounds"); ok {
				cur.MaxRounds = v
			}
			if v, ok := extraInt(extra, "sync_max_rounds"); ok {
				cur.SyncMaxRounds = v
			}
			if v, ok := extraBool(extra, "auto_sync_on_report"); ok {
				cur.AutoSyncOnReport = v
			}
			if v, ok := extraBool(extra, "auto_sync_on_handoff"); ok {
				cur.AutoSyncOnHandoff = v
			}
			saved, err := mgr.SetTeaching(cur, actor)
			if err != nil {
				return nil, http.StatusInternalServerError, err
			}
			if s.holosCtrl != nil {
				s.holosCtrl.SyncNow()
			}
			return map[string]any{"ok": true, "message": "教学工具智能体配置已保存并实时生效", "config": saved}, http.StatusOK, nil

		case "reset_teaching_cfg":
			saved, err := mgr.SetTeaching(runtimecfg.DefaultTeachingAgentConfig(), actor)
			if err != nil {
				return nil, http.StatusInternalServerError, err
			}
			if s.holosCtrl != nil {
				s.holosCtrl.SyncNow()
			}
			return map[string]any{"ok": true, "message": "教学工具智能体配置已恢复默认值", "config": saved}, http.StatusOK, nil
		}

	case "app_internal_cfg":
		switch actionID {
		case "get_app_internal_cfg":
			cur := mgr.AppInternal()
			fields := []monitor.PanelActionField{
				{Name: "inline_doc_ref_limit", Label: "引用知识库文档内联预览字数上限 (2000~120000)", Type: "number", Value: cur.InlineDocRefLimit},
				{Name: "inline_share_doc_limit", Label: "引用共享区文档内联预览字数上限 (2000~120000)", Type: "number", Value: cur.InlineShareDocLimit},
				{Name: "doc_convert_llm_chars", Label: "文档转换回传模型预览字数上限 (2000~120000)", Type: "number", Value: cur.DocConvertLLMChars},
				{Name: "admin_share_auto_approve", Label: "Holos 管理员发布共享内容免审直接通过", Type: "boolean", Value: cur.AdminShareAutoApprove},
				{Name: "official_docs_notice", Label: "官方文档与运行公告备注", Type: "textarea", Value: cur.OfficialDocsNotice},
			}
			return map[string]any{
				"ok":          true,
				"title":       "程序内部运行参数配置",
				"save_action": "save_app_internal_cfg",
				"fields":      fields,
				"config":      cur,
			}, http.StatusOK, nil

		case "save_app_internal_cfg":
			cur := mgr.AppInternal()
			if v, ok := extraInt(extra, "inline_doc_ref_limit"); ok {
				cur.InlineDocRefLimit = v
			}
			if v, ok := extraInt(extra, "inline_share_doc_limit"); ok {
				cur.InlineShareDocLimit = v
			}
			if v, ok := extraInt(extra, "doc_convert_llm_chars"); ok {
				cur.DocConvertLLMChars = v
			}
			if v, ok := extraBool(extra, "admin_share_auto_approve"); ok {
				cur.AdminShareAutoApprove = v
			}
			if v, ok := extraString(extra, "official_docs_notice"); ok {
				cur.OfficialDocsNotice = v
			}
			saved, err := mgr.SetAppInternal(cur, actor)
			if err != nil {
				return nil, http.StatusInternalServerError, err
			}
			if s.holosCtrl != nil {
				s.holosCtrl.SyncNow()
			}
			return map[string]any{"ok": true, "message": "程序内部运行参数已保存并实时生效", "config": saved}, http.StatusOK, nil

		case "reset_app_internal_cfg":
			saved, err := mgr.SetAppInternal(runtimecfg.DefaultAppInternalConfig(), actor)
			if err != nil {
				return nil, http.StatusInternalServerError, err
			}
			if s.holosCtrl != nil {
				s.holosCtrl.SyncNow()
			}
			return map[string]any{"ok": true, "message": "程序内部运行参数已恢复默认值", "config": saved}, http.StatusOK, nil
		}
	}

	return nil, http.StatusBadRequest, fmt.Errorf("未知的配置面板或动作: %s/%s", panelID, actionID)
}

func (s *Server) handleHolosGetRuntimeConfig(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid Holos callback token")
		return
	}
	mgr := s.ensureRuntimeCfg()
	if mgr == nil {
		writeErr(w, http.StatusServiceUnavailable, "runtime config manager unavailable")
		return
	}
	key := strings.TrimSpace(r.PathValue("key"))
	switch key {
	case "assistant", "agent_assistant", "agent_assistant_cfg":
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":           true,
			"key":          "assistant",
			"config":       mgr.Assistant(),
			"tool_summary": s.assistantToolSummaryText(),
		})
	case "teaching", "agent_teaching", "agent_teaching_cfg":
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "key": "teaching", "config": mgr.Teaching()})
	case "app", "app_internal", "app_internal_cfg":
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "key": "app_internal", "config": mgr.AppInternal()})
	case "all":
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":           true,
			"assistant":    mgr.Assistant(),
			"teaching":     mgr.Teaching(),
			"app_internal": mgr.AppInternal(),
			"tool_summary": s.assistantToolSummaryText(),
		})
	default:
		writeErr(w, http.StatusNotFound, "unknown config key")
	}
}

func (s *Server) handleHolosUpdateRuntimeConfig(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid Holos callback token")
		return
	}
	mgr := s.ensureRuntimeCfg()
	if mgr == nil {
		writeErr(w, http.StatusServiceUnavailable, "runtime config manager unavailable")
		return
	}
	key := strings.TrimSpace(r.PathValue("key"))
	actor := firstNonEmpty(r.Header.Get("X-Holos-Actor-Name"), r.Header.Get("X-Holos-Actor-Id"), "holos-admin")
	raw, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid body")
		return
	}
	switch key {
	case "assistant", "agent_assistant", "agent_assistant_cfg":
		var cfg runtimecfg.AssistantAgentConfig
		if err := json.Unmarshal(raw, &cfg); err != nil {
			writeErr(w, http.StatusBadRequest, err.Error())
			return
		}
		saved, err := mgr.SetAssistant(cfg, actor)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err.Error())
			return
		}
		if s.holosCtrl != nil {
			s.holosCtrl.SyncNow()
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "config": saved})
	case "teaching", "agent_teaching", "agent_teaching_cfg":
		var cfg runtimecfg.TeachingAgentConfig
		if err := json.Unmarshal(raw, &cfg); err != nil {
			writeErr(w, http.StatusBadRequest, err.Error())
			return
		}
		saved, err := mgr.SetTeaching(cfg, actor)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err.Error())
			return
		}
		if s.holosCtrl != nil {
			s.holosCtrl.SyncNow()
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "config": saved})
	case "app", "app_internal", "app_internal_cfg":
		var cfg runtimecfg.AppInternalConfig
		if err := json.Unmarshal(raw, &cfg); err != nil {
			writeErr(w, http.StatusBadRequest, err.Error())
			return
		}
		saved, err := mgr.SetAppInternal(cfg, actor)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err.Error())
			return
		}
		if s.holosCtrl != nil {
			s.holosCtrl.SyncNow()
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "config": saved})
	default:
		writeErr(w, http.StatusNotFound, "unknown config key")
	}
}

func extraString(m map[string]any, key string) (string, bool) {
	if m == nil {
		return "", false
	}
	v, ok := m[key]
	if !ok || v == nil {
		return "", false
	}
	if s, ok := v.(string); ok {
		return s, true
	}
	return fmt.Sprint(v), true
}

func extraInt(m map[string]any, key string) (int, bool) {
	if m == nil {
		return 0, false
	}
	v, ok := m[key]
	if !ok || v == nil {
		return 0, false
	}
	switch x := v.(type) {
	case float64:
		return int(x), true
	case int:
		return x, true
	case int64:
		return int(x), true
	case string:
		n, err := strconv.Atoi(strings.TrimSpace(x))
		if err == nil {
			return n, true
		}
	}
	return 0, false
}

func extraBool(m map[string]any, key string) (bool, bool) {
	if m == nil {
		return false, false
	}
	v, ok := m[key]
	if !ok || v == nil {
		return false, false
	}
	switch x := v.(type) {
	case bool:
		return x, true
	case string:
		s := strings.ToLower(strings.TrimSpace(x))
		if s == "true" || s == "1" || s == "yes" {
			return true, true
		}
		if s == "false" || s == "0" || s == "no" {
			return false, true
		}
	case float64:
		return x != 0, true
	}
	return false, false
}

func splitCommaList(raw string) []string {
	parts := strings.FieldsFunc(raw, func(r rune) bool {
		return r == ',' || r == '，' || r == ';' || r == '；' || r == '\n'
	})
	out := make([]string, 0, len(parts))
	seen := map[string]bool{}
	for _, p := range parts {
		s := strings.TrimSpace(p)
		if s != "" && !seen[s] {
			seen[s] = true
			out = append(out, s)
		}
	}
	return out
}
