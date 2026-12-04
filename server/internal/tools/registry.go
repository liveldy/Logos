package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/auth"
	"logos-server/internal/db"
)

// Tool represents a unified dual-mode tool usable identically by both User GUI and AI Assistant.
type Tool interface {
	ID() string
	Name() string
	ZhName() string
	Category() string
	Description() string
	ParametersSchema() map[string]any
	Execute(ctx context.Context, caller string, params json.RawMessage) (*Result, error)
}

type ProgressUpdate struct {
	Percent   int    `json:"percent"` // 0..100, or -1 if indeterminate
	Processed int64  `json:"processed,omitempty"`
	Total     int64  `json:"total,omitempty"`
	Stage     string `json:"stage"`
}

type ProgressFunc func(u ProgressUpdate)

// ProgressTool is an optional extension of Tool that streams live progress stages.
type ProgressTool interface {
	Tool
	ExecuteProgress(ctx context.Context, caller string, params json.RawMessage, onProgress ProgressFunc) (*Result, error)
}

type Artifact struct {
	Type     string `json:"type"` // svg | markdown | png | url
	Title    string `json:"title,omitempty"`
	URL      string `json:"url,omitempty"`
	MimeType string `json:"mime_type,omitempty"`
	Content  string `json:"content,omitempty"`
}

type Result struct {
	OK              bool           `json:"ok"`
	ToolID          string         `json:"tool_id"`
	Summary         string         `json:"summary"`
	MarkdownSnippet string         `json:"markdown_snippet,omitempty"`
	Artifacts       []Artifact     `json:"artifacts,omitempty"`
	Data            map[string]any `json:"data,omitempty"`
	DurationMs      int64          `json:"duration_ms"`
}

type ToolMeta struct {
	ID          string         `json:"id"`
	Name        string         `json:"name"`
	ZhName      string         `json:"zh_name"`
	Category    string         `json:"category"`
	Description string         `json:"description"`
	Schema      map[string]any `json:"schema"`
}

type ExecutionRecord struct {
	ID         string         `json:"id"`
	Caller     string         `json:"caller"`
	SessionID  string         `json:"session_id"`
	ToolID     string         `json:"tool_id"`
	Input      map[string]any `json:"input"`
	Output     map[string]any `json:"output"`
	Status     string         `json:"status"`
	DurationMs int64          `json:"duration_ms"`
	CreatedAt  string         `json:"created_at"`
}

type Registry struct {
	mu          sync.RWMutex
	tools       map[string]Tool
	builtins    map[string]Tool
	managed     map[string]*ManagedTool
	order       []string
	engines     map[string]*ManagedEngine
	engineOrder []string
	store       *db.Store
	sems        map[string]chan struct{}
	onChange    func()
	usageFn     func(ownerID, toolID string) error
}

func NewRegistry(store *db.Store) *Registry {
	return &Registry{
		tools:    make(map[string]Tool),
		builtins: make(map[string]Tool),
		managed:  make(map[string]*ManagedTool),
		engines:  make(map[string]*ManagedEngine),
		store:    store,
		sems:     make(map[string]chan struct{}),
	}
}

func (r *Registry) SetUsageChecker(fn func(ownerID, toolID string) error) {
	r.mu.Lock()
	r.usageFn = fn
	r.mu.Unlock()
}

func (r *Registry) HasTool(toolID string) bool {
	r.mu.RLock()
	_, ok := r.tools[toolID]
	r.mu.RUnlock()
	return ok
}

func (r *Registry) CheckAndConsumeUsage(ownerID, toolID string) error {
	if ownerID == "" {
		return nil
	}
	r.mu.RLock()
	fn := r.usageFn
	r.mu.RUnlock()
	if fn == nil {
		return nil
	}
	return fn(ownerID, toolID)
}

func (r *Registry) Register(t Tool, maxConcurrency int) {
	r.mu.Lock()
	defer r.mu.Unlock()
	id := t.ID()
	if r.builtins == nil {
		r.builtins = make(map[string]Tool)
	}
	r.builtins[id] = t
	if _, exists := r.tools[id]; !exists {
		r.order = append(r.order, id)
	}
	r.tools[id] = t
	if maxConcurrency > 0 {
		r.sems[id] = make(chan struct{}, maxConcurrency)
	}
}

func (r *Registry) ListMeta() []ToolMeta {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]ToolMeta, 0, len(r.order))
	for _, id := range r.order {
		t := r.tools[id]
		out = append(out, ToolMeta{
			ID:          t.ID(),
			Name:        t.Name(),
			ZhName:      t.ZhName(),
			Category:    t.Category(),
			Description: t.Description(),
			Schema:      t.ParametersSchema(),
		})
	}
	return out
}

func (r *Registry) OpenAITools() []map[string]any {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]map[string]any, 0, len(r.order))
	for _, id := range r.order {
		t := r.tools[id]
		out = append(out, map[string]any{
			"type": "function",
			"function": map[string]any{
				"name":        t.ID(),
				"description": t.Description(),
				"parameters":  t.ParametersSchema(),
			},
		})
	}
	return out
}

func (r *Registry) Execute(ctx context.Context, caller, sessionID, toolID string, rawParams json.RawMessage) (*Result, error) {
	return r.ExecuteWithProgress(ctx, caller, sessionID, toolID, rawParams, nil)
}

func (r *Registry) ExecuteWithProgress(ctx context.Context, caller, sessionID, toolID string, rawParams json.RawMessage, onProgress ProgressFunc) (*Result, error) {
	r.mu.RLock()
	t, ok := r.tools[toolID]
	sem := r.sems[toolID]
	r.mu.RUnlock()

	if !ok {
		if reason := r.disabledReason(toolID); reason != "" {
			return nil, fmt.Errorf("%s", reason)
		}
		return nil, fmt.Errorf("unknown tool: %s", toolID)
	}
	if toolID == "meta_search" || toolID == "web_download" || toolID == "quiz_engine" {
		if !r.IsEngineEnabled(toolID) {
			return nil, fmt.Errorf("内置引擎 %s 已被管理员在 Holos 停用", toolID)
		}
	}

	if uid := auth.UserIDFromContext(ctx); uid != "" {
		if err := r.CheckAndConsumeUsage(uid, toolID); err != nil {
			r.recordExecution(uid, caller, sessionID, toolID, rawParams, &Result{OK: false, ToolID: toolID, Summary: err.Error()}, "limit_exceeded", 0)
			return nil, err
		}
	}

	if sem != nil {
		if onProgress != nil {
			onProgress(ProgressUpdate{Percent: -1, Stage: "排队等待执行资源..."})
		}
		select {
		case sem <- struct{}{}:
			defer func() { <-sem }()
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}

	if len(rawParams) == 0 {
		rawParams = json.RawMessage(`{}`)
	}

	start := time.Now()
	var (
		res *Result
		err error
	)
	if pt, hasProg := t.(ProgressTool); hasProg {
		res, err = pt.ExecuteProgress(ctx, caller, rawParams, onProgress)
	} else {
		if onProgress != nil {
			onProgress(ProgressUpdate{Percent: -1, Stage: fmt.Sprintf("正在运行 %s...", t.ZhName())})
		}
		res, err = t.Execute(ctx, caller, rawParams)
	}
	elapsed := time.Since(start).Milliseconds()

	status := "ok"
	if err != nil {
		status = "error"
		if res == nil {
			res = &Result{
				OK:      false,
				ToolID:  toolID,
				Summary: err.Error(),
			}
		}
	}
	res.ToolID = toolID
	res.DurationMs = elapsed

	r.recordExecution(auth.UserIDFromContext(ctx), caller, sessionID, toolID, rawParams, res, status, elapsed)
	return res, err
}

func sanitizeToolInput(rawIn json.RawMessage) string {
	if len(rawIn) == 0 {
		return "{}"
	}
	var obj map[string]any
	if err := json.Unmarshal(rawIn, &obj); err != nil {
		return string(rawIn)
	}
	if llm, ok := obj["llm"].(map[string]any); ok {
		if key, has := llm["api_key"].(string); has && key != "" {
			if len(key) > 8 {
				llm["api_key"] = key[:4] + "****" + key[len(key)-4:]
			} else {
				llm["api_key"] = "****"
			}
		}
	}
	cleaned, err := json.Marshal(obj)
	if err != nil {
		return string(rawIn)
	}
	return string(cleaned)
}

func (r *Registry) recordExecution(ownerID, caller, sessionID, toolID string, rawIn json.RawMessage, res *Result, status string, durationMs int64) {
	if r.store == nil {
		return
	}
	outBytes, _ := json.Marshal(res)
	_, _ = r.store.DB.Exec(`
		INSERT INTO tool_executions (id, owner_id, caller, session_id, tool_id, input_json, output_json, status, duration_ms, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), ownerID, caller, sessionID, toolID, sanitizeToolInput(rawIn), string(outBytes), status, durationMs, time.Now().UTC().Format(time.RFC3339))
}

func (r *Registry) History(limit int) ([]ExecutionRecord, error) {
	return r.HistoryFor("", limit)
}

func (r *Registry) HistoryFor(ownerID string, limit int) ([]ExecutionRecord, error) {
	if limit <= 0 {
		limit = 40
	}
	rows, err := r.store.DB.Query(`
		SELECT id, caller, session_id, tool_id, input_json, output_json, status, duration_ms, created_at
		FROM tool_executions
		WHERE owner_id = ?
		ORDER BY created_at DESC
		LIMIT ?
	`, ownerID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []ExecutionRecord
	for rows.Next() {
		var rec ExecutionRecord
		var inRaw, outRaw string
		if err := rows.Scan(&rec.ID, &rec.Caller, &rec.SessionID, &rec.ToolID, &inRaw, &outRaw, &rec.Status, &rec.DurationMs, &rec.CreatedAt); err != nil {
			return nil, err
		}
		_ = json.Unmarshal([]byte(inRaw), &rec.Input)
		_ = json.Unmarshal([]byte(outRaw), &rec.Output)
		list = append(list, rec)
	}
	if list == nil {
		list = []ExecutionRecord{}
	}
	return list, nil
}
