package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"logos-server/internal/auth"
	"logos-server/internal/tools"
)

// WorkbenchToolsConfig mirrors user-installed optional workbench modules.
// Core preset tools (doc_convert, diagram_render, meta_search) are always enabled;
// all optional modules default to false unless installed via Toolbox.
type WorkbenchToolsConfig struct {
	Quiz       bool `json:"quiz"`
	Memory     bool `json:"memory"`
	Resume     bool `json:"resume"`
	Teaching   bool `json:"teaching"`
	Collab     bool `json:"collab"`
	Scheduler  bool `json:"scheduler"`
	Planner    bool `json:"planner"`
	Calculator bool `json:"calculator"`
	InfoVault  bool `json:"infovault"`
	SageQuotes bool `json:"sage_quotes"`
	Recorder   bool `json:"recorder"`
}

type wbCtxKey string

const workbenchCtxKey wbCtxKey = "logos_ai_workbench_tools"

func WithWorkbenchTools(ctx context.Context, wb WorkbenchToolsConfig) context.Context {
	return context.WithValue(ctx, workbenchCtxKey, wb)
}

func WorkbenchToolsFromContext(ctx context.Context) (WorkbenchToolsConfig, bool) {
	if ctx == nil {
		return WorkbenchToolsConfig{}, false
	}
	wb, ok := ctx.Value(workbenchCtxKey).(WorkbenchToolsConfig)
	return wb, ok
}

// SocialAccessor bridges the social/friends & notification service into Assistant tools without import cycles.
type SocialAccessor interface {
	GetOverviewJSON(uid string) (string, error)
	SearchUsersJSON(actorUID, query string) (string, error)
	SendRequestJSON(fromUID, toUID, message string) (string, error)
	RespondRequestJSON(uid, reqID, action string) (string, error)
	CancelRequestJSON(uid, reqID string) (string, error)
	UpdateRemarkJSON(uid, friendID, remark string) (string, error)
	RemoveFriendJSON(uid, friendID string) (string, error)
	ListMessagesJSON(uid, friendID string, limit int) (string, error)
	SendAssistantMessageJSON(senderUID, friendID, content, assistantLabel string) (string, error)
	Notify(userID, kind, title, body string, payload map[string]any)
	NotifyEphemeral(userID, kind, title, body string, payload map[string]any)
}

// CollabAccessor bridges the collaborative authoring service into Assistant tools when collab is enabled.
type CollabAccessor interface {
	ListProjectsJSON(uid string) (string, error)
	GetProjectDetailJSON(uid, projectID string) (string, error)
	ReadProjectDoc(uid, projectID, docID string, offset, limit, startLine, endLine int) (string, error)
	SaveProjectDocJSON(uid, projectID, docID, title, content, summary string) (string, error)
	CreateProjectChapterJSON(uid, projectID, title, content string) (string, error)
	CreateProjectProposalJSON(uid, projectID, docID, proposedContent, summary, assistantLabel string) (string, error)
	ResolveProjectProposalJSON(uid, projectID, proposalID, action string) (string, error)
	AddProjectCommentJSON(uid, projectID, docID, anchorText, content string) (string, error)
	PostProjectMessageJSON(uid, projectID, content, assistantModel string) (string, error)
}

// NonTeachingAssistantToolNames returns friend & collab tool IDs that should be hidden
// inside isolated 1-on-1 Teaching Tutor runs.
func NonTeachingAssistantToolNames() []string {
	return []string{
		"friends_list",
		"friends_search",
		"friends_send_request",
		"friends_respond_request",
		"friends_manage",
		"friends_get_messages",
		"friends_send_message",
		"collab_list_projects",
		"collab_get_project",
		"collab_read_doc",
		"collab_save_doc",
		"collab_create_chapter",
		"collab_create_proposal",
		"collab_resolve_proposal",
		"collab_add_comment",
		"collab_post_message",
		"kb_propose_book_create",
		"kb_propose_book_update",
		"kb_propose_book_delete",
		"kb_propose_create",
		"kb_propose_update",
		"kb_propose_move",
		"kb_propose_delete",
		"kb_propose_archive",
		"kb_protect",
		"vault_protect",
		"assistant_settings_get",
		"assistant_settings_update",
		"memory_list_decks",
		"memory_create_deck",
		"memory_update_deck",
		"memory_delete_deck",
		"memory_lookup_dict",
		"memory_open_session",
		"resume_get_schema",
		"resume_create_or_update",
		"resume_export_pdf",
		"toolbox_install",
		"toolbox_uninstall",
		"ask_user",
		"workspace_move_file",
		"update_plan",
		"kb_propose_patch",
	}
}

func (a *Assistant) SetSocialManager(sm SocialAccessor) {
	a.socialMgr = sm
}

func (a *Assistant) SetCollabManager(cm CollabAccessor) {
	a.collabMgr = cm
}

func (a *Assistant) SetWorkbenchResolver(fn func(ownerID string) WorkbenchToolsConfig) {
	a.wbResolver = fn
}

func (a *Assistant) SetMetaSearchResolver(fn func(ownerID string) auth.MetaSearchConfig) {
	a.msResolver = fn
}

func (a *Assistant) SetAuthService(svc *auth.Service) {
	a.authSvc = svc
}

func (a *Assistant) SetArchivePolicyResolver(fn func(ownerID string) auth.ArchivePolicy) {
	a.archResolver = fn
}

func (a *Assistant) resolveArchivePolicyForRequest(ownerID string, override *auth.ArchivePolicy) auth.ArchivePolicy {
	isReg := ownerID != "" && !strings.HasPrefix(ownerID, "client_")
	if isReg && a.archResolver != nil {
		return a.archResolver(ownerID)
	}
	if override != nil {
		return *override
	}
	if a.archResolver != nil {
		return a.archResolver(ownerID)
	}
	return auth.ArchivePolicy{}
}

func (a *Assistant) resolveMetaSearchForRequest(ownerID string, override *auth.MetaSearchConfig) auth.MetaSearchConfig {
	base := auth.ParseMetaSearchMap(nil, "")
	if a.msResolver != nil {
		base = a.msResolver(ownerID)
	}
	isReg := ownerID != "" && !strings.HasPrefix(ownerID, "client_")
	if isReg {
		return base
	}
	return auth.MergeMetaSearchConfig(base, override)
}

func (a *Assistant) resolveWorkbenchForRequest(ownerID string, override *WorkbenchToolsConfig) WorkbenchToolsConfig {
	isReg := ownerID != "" && !strings.HasPrefix(ownerID, "client_")
	if isReg && a.wbResolver != nil {
		return a.wbResolver(ownerID)
	}
	if override != nil {
		return *override
	}
	if a.wbResolver != nil {
		return a.wbResolver(ownerID)
	}
	return WorkbenchToolsConfig{}
}

func friendAssistantToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "friends_list",
				"description": "获取当前账号的好友列表（含好友 ID、用户名、显示名、备注、未读消息数、最近聊天摘要）与待处理好友申请列表。",
				"parameters":  map[string]any{"type": "object", "properties": map[string]any{}},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "friends_search",
				"description": "通过用户 ID 或用户名关键词查找可添加的 Logos 用户。",
				"parameters": map[string]any{
					"type":       "object",
					"required":   []string{"query"},
					"properties": map[string]any{"query": map[string]any{"type": "string", "description": "用户 ID 或用户名"}},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "friends_send_request",
				"description": "向指定用户 ID 发送好友申请，可附带问候说明。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"to_user_id"},
					"properties": map[string]any{
						"to_user_id": map[string]any{"type": "string", "description": "目标用户 ID"},
						"message":    map[string]any{"type": "string", "description": "申请附言（可选）"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "friends_respond_request",
				"description": "处理好友申请：同意收到的申请（accept）、拒绝（reject）或撤回自己发出的申请（cancel）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"request_id", "action"},
					"properties": map[string]any{
						"request_id": map[string]any{"type": "string"},
						"action":     map[string]any{"type": "string", "enum": []string{"accept", "reject", "cancel"}},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "friends_manage",
				"description": "管理已有好友：修改好友备注（update_remark）或解除好友关系（remove）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"friend_id", "action"},
					"properties": map[string]any{
						"friend_id": map[string]any{"type": "string", "description": "好友用户 ID"},
						"action":    map[string]any{"type": "string", "enum": []string{"update_remark", "remove"}},
						"remark":    map[string]any{"type": "string", "description": "当 action=update_remark 时设置的新备注名"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "friends_get_messages",
				"description": "读取当前用户与指定好友的近期 Markdown 聊天消息记录。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"friend_id"},
					"properties": map[string]any{
						"friend_id": map[string]any{"type": "string", "description": "好友用户 ID"},
						"limit":     map[string]any{"type": "integer", "description": "获取最近消息条数，默认 30"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "friends_send_message",
				"description": "以「Logos AI 助手」身份向指定好友发送 Markdown + LaTeX 聊天消息（消息会自动带有清晰可见的助手代发标识）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"friend_id", "content"},
					"properties": map[string]any{
						"friend_id": map[string]any{"type": "string", "description": "接收消息的好友用户 ID"},
						"content":   map[string]any{"type": "string", "description": "支持 Logos 标准 Markdown 与 LaTeX 的消息正文"},
					},
				},
			},
		},
	}
}

func collabAssistantToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "collab_list_projects",
				"description": "列出当前用户参与的所有协同创作项目（含书籍/文档载体、角色权限与成员信息）。",
				"parameters":  map[string]any{"type": "object", "properties": map[string]any{}},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "collab_get_project",
				"description": "查看指定协作项目的完整信息：全部章节目录与 doc_id、成员、待合并提案、未解决批注、当前编辑锁状态及近期讨论记录。",
				"parameters": map[string]any{
					"type":       "object",
					"required":   []string{"project_id"},
					"properties": map[string]any{"project_id": map[string]any{"type": "string"}},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "collab_read_doc",
				"description": "读取协作项目内某篇文档/章节的全文内容（支持 offset/limit 或 start_line/end_line 分段无截断读取）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"project_id", "doc_id"},
					"properties": map[string]any{
						"project_id": map[string]any{"type": "string"},
						"doc_id":     map[string]any{"type": "string"},
						"offset":     map[string]any{"type": "integer"},
						"limit":      map[string]any{"type": "integer"},
						"start_line": map[string]any{"type": "integer"},
						"end_line":   map[string]any{"type": "integer"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "collab_save_doc",
				"description": "管理并修改协作项目中的文档/章节正文或标题（若当前成员具备 owner/editor 权限且未被他人锁章则直接保存快照；否则请使用 collab_create_proposal 提交审核提案）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"project_id", "doc_id", "content"},
					"properties": map[string]any{
						"project_id": map[string]any{"type": "string"},
						"doc_id":     map[string]any{"type": "string"},
						"title":      map[string]any{"type": "string", "description": "新标题（留空保持不变）"},
						"content":    map[string]any{"type": "string", "description": "更新后的完整 Markdown + LaTeX 正文"},
						"summary":    map[string]any{"type": "string", "description": "本次修改说明"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "collab_create_chapter",
				"description": "在书籍类协作项目中创建新章节。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"project_id", "title"},
					"properties": map[string]any{
						"project_id": map[string]any{"type": "string"},
						"title":      map[string]any{"type": "string"},
						"content":    map[string]any{"type": "string"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "collab_create_proposal",
				"description": "为协作文档提交一份修订变更提案（支持成员对比 Diff 后合并），适合多人共写审校场景或文档被他人锁定时提交建议。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"project_id", "doc_id", "proposed_content", "summary"},
					"properties": map[string]any{
						"project_id":       map[string]any{"type": "string"},
						"doc_id":           map[string]any{"type": "string"},
						"proposed_content": map[string]any{"type": "string"},
						"summary":          map[string]any{"type": "string"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "collab_resolve_proposal",
				"description": "审批并处理协作变更提案（merge 合并写入正式章节或 reject 驳回）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"project_id", "proposal_id", "action"},
					"properties": map[string]any{
						"project_id":  map[string]any{"type": "string"},
						"proposal_id": map[string]any{"type": "string"},
						"action":      map[string]any{"type": "string", "enum": []string{"merge", "reject"}},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "collab_add_comment",
				"description": "在协作文档的指定段落补充批注审阅意见。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"project_id", "content"},
					"properties": map[string]any{
						"project_id":  map[string]any{"type": "string"},
						"doc_id":      map[string]any{"type": "string"},
						"anchor_text": map[string]any{"type": "string"},
						"content":     map[string]any{"type": "string"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "collab_post_message",
				"description": "向协作项目团队讨论区发送助手协同留言（带 AI 助手标识）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"project_id", "content"},
					"properties": map[string]any{
						"project_id": map[string]any{"type": "string"},
						"content":    map[string]any{"type": "string"},
					},
				},
			},
		},
	}
}

func (a *Assistant) executeSocialOrCollabTool(ctx context.Context, ownerID, name, argsJSON string, wb WorkbenchToolsConfig) (string, *tools.Result, bool, error) {
	if strings.HasPrefix(name, "friends_") {
		if a.socialMgr == nil {
			return "", nil, true, fmt.Errorf("好友服务尚未初始化或当前处于未登录模式")
		}
		switch name {
		case "friends_list":
			raw, err := a.socialMgr.GetOverviewJSON(ownerID)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: "已获取好友列表与申请概况"}, true, nil
		case "friends_search":
			var p struct {
				Query string `json:"query"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.socialMgr.SearchUsersJSON(ownerID, p.Query)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("查找用户：%s", p.Query)}, true, nil
		case "friends_send_request":
			var p struct {
				ToUserID string `json:"to_user_id"`
				Message  string `json:"message"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.socialMgr.SendRequestJSON(ownerID, p.ToUserID, p.Message)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已向 %s 发送好友申请", p.ToUserID)}, true, nil
		case "friends_respond_request":
			var p struct {
				RequestID string `json:"request_id"`
				Action    string `json:"action"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			var raw string
			var err error
			if p.Action == "cancel" {
				raw, err = a.socialMgr.CancelRequestJSON(ownerID, p.RequestID)
			} else {
				raw, err = a.socialMgr.RespondRequestJSON(ownerID, p.RequestID, p.Action)
			}
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已处理好友申请 (%s)", p.Action)}, true, nil
		case "friends_manage":
			var p struct {
				FriendID string `json:"friend_id"`
				Action   string `json:"action"`
				Remark   string `json:"remark"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			var raw string
			var err error
			switch p.Action {
			case "update_remark":
				raw, err = a.socialMgr.UpdateRemarkJSON(ownerID, p.FriendID, p.Remark)
			case "remove":
				raw, err = a.socialMgr.RemoveFriendJSON(ownerID, p.FriendID)
			default:
				return "", nil, true, fmt.Errorf("未知操作 %s，仅支持 update_remark 或 remove", p.Action)
			}
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("好友管理操作完成 (%s)", p.Action)}, true, nil
		case "friends_get_messages":
			var p struct {
				FriendID string `json:"friend_id"`
				Limit    int    `json:"limit"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.socialMgr.ListMessagesJSON(ownerID, p.FriendID, p.Limit)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("读取与好友 %s 的聊天记录", p.FriendID)}, true, nil
		case "friends_send_message":
			var p struct {
				FriendID string `json:"friend_id"`
				Content  string `json:"content"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			label := "Logos AI 助手"
			if snap := a.cfg.Snapshot(); snap.LLMModel != "" {
				label = fmt.Sprintf("Logos AI 助手 (%s)", snap.LLMModel)
			}
			raw, err := a.socialMgr.SendAssistantMessageJSON(ownerID, p.FriendID, p.Content, label)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已代为向好友 %s 发送带助手标识的消息", p.FriendID)}, true, nil
		}
		return "", nil, true, fmt.Errorf("未知好友工具: %s", name)
	}

	if strings.HasPrefix(name, "collab_") {
		if !wb.Collab {
			return "", nil, true, fmt.Errorf("当前尚未在「工作台」安装「协作圈」工具，请用户先在「工作台 -> 工作台」安装或由助手调用 toolbox_install 安装「collab」后再操作")
		}
		if a.collabMgr == nil {
			return "", nil, true, fmt.Errorf("协作服务尚未初始化或当前处于未登录模式")
		}
		switch name {
		case "collab_list_projects":
			raw, err := a.collabMgr.ListProjectsJSON(ownerID)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: "已列出协作项目"}, true, nil
		case "collab_get_project":
			var p struct {
				ProjectID string `json:"project_id"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.collabMgr.GetProjectDetailJSON(ownerID, p.ProjectID)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("读取协作项目 %s 详情", p.ProjectID)}, true, nil
		case "collab_read_doc":
			var p struct {
				ProjectID string `json:"project_id"`
				DocID     string `json:"doc_id"`
				Offset    int    `json:"offset"`
				Limit     int    `json:"limit"`
				StartLine int    `json:"start_line"`
				EndLine   int    `json:"end_line"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.collabMgr.ReadProjectDoc(ownerID, p.ProjectID, p.DocID, p.Offset, p.Limit, p.StartLine, p.EndLine)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已读取协作文档 %s", p.DocID)}, true, nil
		case "collab_save_doc":
			var p struct {
				ProjectID string `json:"project_id"`
				DocID     string `json:"doc_id"`
				Title     string `json:"title"`
				Content   string `json:"content"`
				Summary   string `json:"summary"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.collabMgr.SaveProjectDocJSON(ownerID, p.ProjectID, p.DocID, p.Title, p.Content, p.Summary)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已保存协作文档 %s", p.DocID)}, true, nil
		case "collab_create_chapter":
			var p struct {
				ProjectID string `json:"project_id"`
				Title     string `json:"title"`
				Content   string `json:"content"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.collabMgr.CreateProjectChapterJSON(ownerID, p.ProjectID, p.Title, p.Content)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已新增协作章节《%s》", p.Title)}, true, nil
		case "collab_create_proposal":
			var p struct {
				ProjectID       string `json:"project_id"`
				DocID           string `json:"doc_id"`
				ProposedContent string `json:"proposed_content"`
				Summary         string `json:"summary"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.collabMgr.CreateProjectProposalJSON(ownerID, p.ProjectID, p.DocID, p.ProposedContent, p.Summary, "Logos AI 助手")
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已提交协作变更提案：%s", p.Summary)}, true, nil
		case "collab_resolve_proposal":
			var p struct {
				ProjectID  string `json:"project_id"`
				ProposalID string `json:"proposal_id"`
				Action     string `json:"action"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.collabMgr.ResolveProjectProposalJSON(ownerID, p.ProjectID, p.ProposalID, p.Action)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已处理协作提案 (%s)", p.Action)}, true, nil
		case "collab_add_comment":
			var p struct {
				ProjectID  string `json:"project_id"`
				DocID      string `json:"doc_id"`
				AnchorText string `json:"anchor_text"`
				Content    string `json:"content"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			raw, err := a.collabMgr.AddProjectCommentJSON(ownerID, p.ProjectID, p.DocID, p.AnchorText, p.Content)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: "已添加协作文档批注"}, true, nil
		case "collab_post_message":
			var p struct {
				ProjectID string `json:"project_id"`
				Content   string `json:"content"`
			}
			_ = json.Unmarshal([]byte(argsJSON), &p)
			model := ""
			if snap := a.cfg.Snapshot(); snap.LLMModel != "" {
				model = snap.LLMModel
			}
			raw, err := a.collabMgr.PostProjectMessageJSON(ownerID, p.ProjectID, p.Content, model)
			if err != nil {
				return "", nil, true, err
			}
			return raw, &tools.Result{OK: true, ToolID: name, Summary: "已在协作讨论区发送消息"}, true, nil
		}
		return "", nil, true, fmt.Errorf("未知协作工具: %s", name)
	}
	return "", nil, false, nil
}
