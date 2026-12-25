package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"logos-server/internal/auth"
	"logos-server/internal/kb"
	"logos-server/internal/tools"
)

func plannerAssistantToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "planner_list",
				"description": "列出用户知识库中的所有计划表衍生文档（.plan.md）及其待办/进行中/已完成计划项摘要。",
				"parameters":  map[string]any{"type": "object", "properties": map[string]any{}},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "planner_read",
				"description": "读取指定 .plan.md 计划表文档的结构化计划项列表（含时间、备注、优先级、绑定定时任务 ID）及完整 Markdown 文本。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"target"},
					"properties": map[string]any{
						"target": map[string]any{"type": "string", "description": "计划表文档 ID、路径或标题"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "planner_upsert_item",
				"description": "在计划表（.plan.md）中添加或更新一条计划项（可指定计划内容、时间、结束时间、重复周期、优先级、标签、长文本计划说明；若目标计划表不存在则自动创建 .plan.md 文件），可选同时绑定定时任务。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"target", "title"},
					"properties": map[string]any{
						"target":         map[string]any{"type": "string", "description": "计划表文档 ID、路径或标题（如 计划/周计划.plan.md）"},
						"item_id":        map[string]any{"type": "string", "description": "可选：编辑已有计划项时的 item_id"},
						"title":          map[string]any{"type": "string", "description": "计划内容标题"},
						"status":         map[string]any{"type": "string", "enum": []string{"todo", "doing", "done"}},
						"time":           map[string]any{"type": "string", "description": "计划开始时间，如 2026-12-20 09:00"},
						"end_time":       map[string]any{"type": "string", "description": "可选：结束时间"},
						"repeat":         map[string]any{"type": "string", "enum": []string{"once", "daily", "weekdays", "weekly", "monthly", "hourly"}},
						"priority":       map[string]any{"type": "string", "enum": []string{"high", "medium", "low"}},
						"tags":           map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
						"note":           map[string]any{"type": "string", "description": "计划说明（支持多行长文本）"},
						"bind_scheduler": map[string]any{"type": "boolean", "description": "是否同时创建并绑定定时任务（需已安装定时任务工具且包含计划时间）"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "planner_toggle_item",
				"description": "修改 .plan.md 计划表中指定计划项的完成状态（todo / doing / done）。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"target", "item_id", "status"},
					"properties": map[string]any{
						"target":  map[string]any{"type": "string"},
						"item_id": map[string]any{"type": "string", "description": "计划项 ID 或标题"},
						"status":  map[string]any{"type": "string", "enum": []string{"todo", "doing", "done"}},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "planner_delete_item",
				"description": "从 .plan.md 计划表中删除指定计划项。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"target", "item_id"},
					"properties": map[string]any{
						"target":  map[string]any{"type": "string"},
						"item_id": map[string]any{"type": "string", "description": "计划项 ID 或标题"},
					},
				},
			},
		},
	}
}

func (a *Assistant) executePlannerTool(ctx context.Context, ownerID, sessionID, tcID, name, argsJSON string, emit func(StreamEvent)) (string, *tools.Result, error) {
	wb, hasWB := WorkbenchToolsFromContext(ctx)
	if !hasWB {
		wb = a.resolveWorkbenchForRequest(ownerID, nil)
	}
	if !wb.Planner {
		return "", nil, fmt.Errorf("当前尚未在「工作台」安装「计划表」工具，请先安装 planner 后再操作")
	}
	archPolicy, hasAP := auth.ArchivePolicyFromContext(ctx)
	if !hasAP {
		archPolicy = a.resolveArchivePolicyForRequest(ownerID, nil)
	}

	resolvePlanDoc := func(target string) (*kb.Document, error) {
		var doc *kb.Document
		err := a.withLockRetry(ctx, ownerID, sessionID, tcID, emit, func() error {
			var gErr error
			doc, gErr = a.kbMgr.GetDocForWithPolicy(ownerID, target, archPolicy.AllowReadEdit)
			return gErr
		})
		if err != nil {
			return nil, err
		}
		return doc, nil
	}

	switch name {
	case "planner_list":
		all, err := a.kbMgr.SearchForFiltered(ownerID, "", 500, archPolicy.AllowReadEdit)
		if err != nil {
			return "", nil, err
		}
		var out []map[string]any
		for _, d := range all {
			if !tools.HasPlanSuffix(d.Path) {
				continue
			}
			full, _ := a.kbMgr.GetDocForWithPolicy(ownerID, d.ID, archPolicy.AllowReadEdit)
			var items []tools.PlanItem
			if full != nil {
				items = tools.ParsePlanDocument(full.Content)
			}
			todoCnt, doneCnt := 0, 0
			for _, it := range items {
				if it.Status == "done" {
					doneCnt++
				} else {
					todoCnt++
				}
			}
			out = append(out, map[string]any{
				"id":         d.ID,
				"title":      d.Title,
				"path":       d.Path,
				"total":      len(items),
				"pending":    todoCnt,
				"completed":  doneCnt,
				"updated_at": d.UpdatedAt,
			})
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "plans": out})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("列出 %d 份计划表", len(out))}, nil

	case "planner_read":
		var p struct {
			Target string `json:"target"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		doc, err := resolvePlanDoc(p.Target)
		if err != nil {
			return "", nil, err
		}
		items := tools.ParsePlanDocument(doc.Content)
		b, _ := json.Marshal(map[string]any{
			"ok":      true,
			"doc":     doc,
			"items":   items,
			"content": doc.Content,
		})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已读取计划表《%s》(%d 项)", doc.Title, len(items))}, nil

	case "planner_upsert_item":
		var p struct {
			Target        string   `json:"target"`
			ItemID        string   `json:"item_id"`
			Title         string   `json:"title"`
			Status        string   `json:"status"`
			Time          string   `json:"time"`
			EndTime       string   `json:"end_time"`
			Repeat        string   `json:"repeat"`
			Priority      string   `json:"priority"`
			Tags          []string `json:"tags"`
			Note          string   `json:"note"`
			BindScheduler bool     `json:"bind_scheduler"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, err
		}
		if strings.TrimSpace(p.Title) == "" {
			return "", nil, fmt.Errorf("计划项标题不能为空")
		}
		var doc *kb.Document
		doc, findErr := resolvePlanDoc(p.Target)
		item := tools.PlanItem{
			ID:       strings.TrimSpace(p.ItemID),
			Title:    strings.TrimSpace(p.Title),
			Status:   p.Status,
			Time:     strings.TrimSpace(p.Time),
			EndTime:  strings.TrimSpace(p.EndTime),
			Repeat:   strings.TrimSpace(p.Repeat),
			Priority: strings.TrimSpace(p.Priority),
			Tags:     p.Tags,
			Note:     strings.TrimSpace(p.Note),
		}
		var nextContent string
		var savedItem tools.PlanItem
		if findErr != nil || doc == nil {
			savePath := strings.TrimSpace(p.Target)
			if savePath == "" {
				savePath = "计划/" + item.Title + ".plan.md"
			} else if !tools.HasPlanSuffix(savePath) {
				stem, _ := tools.SplitDerivedDocExt(savePath)
				savePath = stem + ".plan.md"
			}
			stem, _ := tools.SplitDerivedDocExt(savePath)
			parts := strings.Split(stem, "/")
			docTitle := parts[len(parts)-1]
			nextContent, savedItem = tools.UpsertPlanItemInDoc(tools.DefaultPlanDocTemplate(docTitle), item)
			created, cErr := a.kbMgr.CreateFor(ownerID, "", savePath, docTitle, nextContent, []string{"计划表"}, "assistant_planner")
			if cErr != nil {
				return "", nil, cErr
			}
			doc = created
		} else {
			if !tools.HasPlanSuffix(doc.Path) {
				return "", nil, fmt.Errorf("目标文档「%s」不是 .plan.md 计划表衍生文档", doc.Path)
			}
			nextContent, savedItem = tools.UpsertPlanItemInDoc(doc.Content, item)
			upd, uErr := a.kbMgr.UpdateFor(ownerID, doc.ID, "__KEEP__", "__KEEP__", doc.Title, nextContent, nil, "assistant_planner", "更新计划项: "+savedItem.Title)
			if uErr != nil {
				return "", nil, uErr
			}
			doc = upd
		}

		var schedMsg string
		if p.BindScheduler {
			if !wb.Scheduler {
				schedMsg = "（尚未安装「定时任务」工具，未能自动绑定定时提醒，可在工作台安装定时任务后绑定）"
			} else if a.schedBinder != nil && strings.TrimSpace(savedItem.Time) != "" {
				schedID, bErr := a.schedBinder(ownerID, doc.ID, savedItem)
				if bErr == nil && schedID != "" {
					if boundContent, boundItem, ok := tools.BindPlanItemSchedulerInDoc(doc.Content, savedItem.ID, schedID); ok {
						if upd, uErr := a.kbMgr.UpdateFor(ownerID, doc.ID, "__KEEP__", "__KEEP__", doc.Title, boundContent, nil, "assistant_planner", "绑定定时任务"); uErr == nil {
							doc = upd
							savedItem = *boundItem
							schedMsg = "（已同步绑定定时任务 " + schedID + "）"
						}
					}
				}
			}
		}

		if emit != nil {
			emit(StreamEvent{Type: "planner_command", Data: map[string]any{"action": "refresh", "doc_id": doc.ID, "item_id": savedItem.ID}})
		}
		b, _ := json.Marshal(map[string]any{
			"ok":      true,
			"doc":     doc,
			"item":    savedItem,
			"message": "已更新计划表" + schedMsg,
		})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已在《%s》更新计划「%s」%s", doc.Title, savedItem.Title, schedMsg)}, nil

	case "planner_toggle_item", "planner_delete_item":
		var p struct {
			Target string `json:"target"`
			ItemID string `json:"item_id"`
			Status string `json:"status"`
		}
		_ = json.Unmarshal([]byte(argsJSON), &p)
		doc, err := resolvePlanDoc(p.Target)
		if err != nil {
			return "", nil, err
		}
		var nextContent string
		var ok bool
		if name == "planner_toggle_item" {
			nextContent, ok = tools.TogglePlanItemInDoc(doc.Content, p.ItemID, p.Status)
		} else {
			nextContent, ok = tools.DeletePlanItemInDoc(doc.Content, p.ItemID)
		}
		if !ok {
			return "", nil, fmt.Errorf("在计划表《%s》中未找到计划项 %q", doc.Title, p.ItemID)
		}
		upd, uErr := a.kbMgr.UpdateFor(ownerID, doc.ID, "__KEEP__", "__KEEP__", doc.Title, nextContent, nil, "assistant_planner", "更新计划项状态")
		if uErr != nil {
			return "", nil, uErr
		}
		if emit != nil {
			emit(StreamEvent{Type: "planner_command", Data: map[string]any{"action": "refresh", "doc_id": upd.ID}})
		}
		b, _ := json.Marshal(map[string]any{"ok": true, "doc_id": upd.ID, "items": tools.ParsePlanDocument(upd.Content)})
		return string(b), &tools.Result{OK: true, ToolID: name, Summary: fmt.Sprintf("已更新计划表《%s》", upd.Title)}, nil

	default:
		return "", nil, fmt.Errorf("未知计划表工具: %s", name)
	}
}
