package ai

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"

	"logos-server/internal/tools"
)

// isParallelReadOnlyTool returns true for side-effect-free read/query tools safe to run concurrently
// within a single agent round while keeping result ordering deterministic.
func isParallelReadOnlyTool(name string) bool {
	switch name {
	case "kb_list",
		"kb_search",
		"kb_read",
		"share_read",
		"workspace_list_files",
		"workspace_read_file",
		"meta_search",
		"calculator_eval",
		"planner_list",
		"planner_read",
		"friends_list",
		"friends_search",
		"collab_list_projects",
		"collab_get_project",
		"collab_read_doc",
		"toolbox_list",
		"scheduler_list",
		"infovault_list":
		return true
	default:
		return false
	}
}

var reTrailingComma = regexp.MustCompile(`,\s*([}\]])`)

// repairToolJSON strips accidental markdown fences and trailing commas emitted by some LLMs.
func repairToolJSON(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "{}"
	}
	if strings.HasPrefix(s, "```") {
		if nl := strings.IndexByte(s, '\n'); nl >= 0 {
			s = s[nl+1:]
		}
		if idx := strings.LastIndex(s, "```"); idx >= 0 {
			s = s[:idx]
		}
		s = strings.TrimSpace(s)
	}
	if idx := strings.IndexByte(s, '{'); idx > 0 {
		s = s[idx:]
	}
	if last := strings.LastIndexByte(s, '}'); last >= 0 && last < len(s)-1 {
		s = s[:last+1]
	}
	s = reTrailingComma.ReplaceAllString(s, "$1")
	return s
}

// agentLoopBreaker tracks repeated identical failing tool invocations in a single run
// and injects a concise steering hint to break unproductive retry loops.
type agentLoopBreaker struct {
	failCounts map[string]int
}

func newAgentLoopBreaker() *agentLoopBreaker {
	return &agentLoopBreaker{failCounts: make(map[string]int)}
}

func (b *agentLoopBreaker) key(toolName, argsJSON string) string {
	h := sha256.Sum256([]byte(toolName + "\x00" + strings.TrimSpace(argsJSON)))
	return hex.EncodeToString(h[:8])
}

func (b *agentLoopBreaker) record(toolName, argsJSON string, failed bool) string {
	if b == nil {
		return ""
	}
	k := b.key(toolName, argsJSON)
	if !failed {
		delete(b.failCounts, k)
		return ""
	}
	b.failCounts[k]++
	if b.failCounts[k] >= 3 {
		return fmt.Sprintf("（系统防循环提示：工具 `%s` 以相同参数已连续失败 %d 次，请更换参数/换用其他工具或直接向用户说明阻塞原因，勿继续重复相同调用。）", toolName, b.failCounts[k])
	}
	return ""
}

// PlanStep represents a single tracked execution item reported by the agent's update_plan tool.
type PlanStep struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Status string `json:"status"` // pending | in_progress | completed | skipped
}

func updatePlanToolDef() map[string]any {
	return map[string]any{
		"type": "function",
		"function": map[string]any{
			"name":        "update_plan",
			"description": "在多步复杂任务（3步以上）开始或推进阶段时，更新并向用户展示当前执行步骤清单（pending / in_progress / completed / skipped）。每次发送完整列表。",
			"parameters": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"steps": map[string]any{
						"type": "array",
						"items": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"id":     map[string]any{"type": "string"},
								"title":  map[string]any{"type": "string", "description": "简短动词开头步骤标题"},
								"status": map[string]any{"type": "string", "enum": []string{"pending", "in_progress", "completed", "skipped"}},
							},
							"required": []string{"title", "status"},
						},
					},
				},
				"required": []string{"steps"},
			},
		},
	}
}

func executeUpdatePlanTool(argsJSON string, emit func(StreamEvent)) (string, *tools.Result, map[string]any, error) {
	repaired := repairToolJSON(argsJSON)
	var p struct {
		Steps []PlanStep `json:"steps"`
	}
	if err := json.Unmarshal([]byte(repaired), &p); err != nil {
		return "", nil, nil, fmt.Errorf("update_plan 参数 JSON 解析失败: %w（期望 {\"steps\":[{\"title\":\"...\",\"status\":\"pending|in_progress|completed|skipped\"}]}）", err)
	}
	if len(p.Steps) == 0 {
		return "", nil, nil, fmt.Errorf("steps 不能为空")
	}
	if len(p.Steps) > 12 {
		p.Steps = p.Steps[:12]
	}
	done := 0
	for i := range p.Steps {
		p.Steps[i].Title = strings.TrimSpace(p.Steps[i].Title)
		if p.Steps[i].ID == "" {
			p.Steps[i].ID = fmt.Sprintf("s%d", i+1)
		}
		switch p.Steps[i].Status {
		case "pending", "in_progress", "completed", "skipped":
		default:
			p.Steps[i].Status = "pending"
		}
		if p.Steps[i].Status == "completed" {
			done++
		}
	}
	if emit != nil {
		emit(StreamEvent{Type: "plan_updated", Data: map[string]any{"steps": p.Steps}})
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "steps": p.Steps, "completed": done, "total": len(p.Steps)})
	return string(b), &tools.Result{OK: true, ToolID: "update_plan", Summary: fmt.Sprintf("已更新任务计划（%d/%d 完成）", done, len(p.Steps))}, map[string]any{"plan": p.Steps}, nil
}

func kbProposePatchToolDef() map[string]any {
	return map[string]any{
		"type": "function",
		"function": map[string]any{
			"name":        "kb_propose_patch",
			"description": "对知识库已有长文档执行精准局部替换（比整篇覆写 kb_propose_update 更省 token 且不易误删）。每个 edit 的 old_text 必须在原文中精确唯一匹配；提交审批队列执行。",
			"parameters": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"target": map[string]any{"type": "string", "description": "文档 ID、标题或路径"},
					"edits": map[string]any{
						"type": "array",
						"items": map[string]any{
							"type": "object",
							"properties": map[string]any{
								"old_text": map[string]any{"type": "string", "description": "原文中精确匹配的片段"},
								"new_text": map[string]any{"type": "string", "description": "替换后的新片段（留空即删除）"},
							},
							"required": []string{"old_text", "new_text"},
						},
					},
					"reason": map[string]any{"type": "string", "description": "修改理由"},
				},
				"required": []string{"target", "edits"},
			},
		},
	}
}

type textPatchEdit struct {
	OldText string `json:"old_text"`
	NewText string `json:"new_text"`
}

func applyExactPatches(baseContent string, edits []textPatchEdit) (string, int, error) {
	if len(edits) == 0 {
		return baseContent, 0, fmt.Errorf("edits 不能为空")
	}
	cur := baseContent
	applied := 0
	for i, ed := range edits {
		if ed.OldText == "" {
			return "", applied, fmt.Errorf("第 %d 条补丁的 old_text 不能为空", i+1)
		}
		cnt := strings.Count(cur, ed.OldText)
		if cnt == 0 {
			return "", applied, fmt.Errorf("第 %d 条补丁未在原文中找到匹配内容（请先 kb_read 确认精确原文及换行）", i+1)
		}
		if cnt > 1 {
			return "", applied, fmt.Errorf("第 %d 条补丁的 old_text 匹配了 %d 处，请补充上下文使其唯一", i+1, cnt)
		}
		cur = strings.Replace(cur, ed.OldText, ed.NewText, 1)
		applied++
	}
	return cur, applied, nil
}
