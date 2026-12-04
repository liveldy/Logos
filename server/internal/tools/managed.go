package tools

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os/exec"
	"regexp"
	"sort"
	"strings"
	"time"

	"logos-server/internal/monitor"
)

const maxCustomToolResponseBytes int64 = 4 << 20 // 4 MB cap for HTTP/CLI custom tools

var validToolIDRe = regexp.MustCompile(`^[a-z][a-z0-9_-]{1,62}$`)
var templatePlaceholderRe = regexp.MustCompile(`\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}`)

// ManagedTool represents a persisted tool definition (either an editable builtin override
// or a Holos-managed custom HTTP/CLI extension tool).
type ManagedTool struct {
	ID                   string `json:"id"`
	Kind                 string `json:"kind"` // builtin | http | command
	Name                 string `json:"name"`
	ZhName               string `json:"zh_name"`
	Category             string `json:"category"`
	Description          string `json:"description"`
	ParametersSchemaJSON string `json:"parameters_schema_json"`
	ConfigJSON           string `json:"config_json"`
	Enabled              bool   `json:"enabled"`
	MaxConcurrency       int    `json:"max_concurrency"`
	TimeoutSec           int    `json:"timeout_sec"`
	IsBuiltin            bool   `json:"is_builtin"`
	UpdatedBy            string `json:"updated_by,omitempty"`
	UpdatedAt            string `json:"updated_at,omitempty"`
	CreatedAt            string `json:"created_at,omitempty"`
}

// EnabledToolMeta extends ToolMeta with kind/enabled metadata for client toolbars.
type EnabledToolMeta struct {
	ToolMeta
	Kind    string `json:"kind"`
	Enabled bool   `json:"enabled"`
}

// HTTPToolConfig defines execution parameters for kind="http" custom tools.
type HTTPToolConfig struct {
	URL          string            `json:"url"`
	Method       string            `json:"method,omitempty"`
	Headers      map[string]string `json:"headers,omitempty"`
	BodyTemplate string            `json:"body_template,omitempty"`
	AllowPrivate bool              `json:"allow_private,omitempty"`
}

// CommandToolConfig defines execution parameters for kind="command" custom tools.
type CommandToolConfig struct {
	Command string            `json:"command"`
	Args    []string          `json:"args,omitempty"`
	WorkDir string            `json:"workdir,omitempty"`
	Env     map[string]string `json:"env,omitempty"`
}

type managedBuiltinTool struct {
	base Tool
	meta *ManagedTool
}

func (m *managedBuiltinTool) ID() string   { return m.meta.ID }
func (m *managedBuiltinTool) Name() string { return firstNonEmpty(m.meta.Name, m.base.Name()) }
func (m *managedBuiltinTool) ZhName() string {
	return firstNonEmpty(m.meta.ZhName, m.base.ZhName())
}
func (m *managedBuiltinTool) Category() string {
	return firstNonEmpty(m.meta.Category, m.base.Category())
}
func (m *managedBuiltinTool) Description() string {
	return firstNonEmpty(m.meta.Description, m.base.Description())
}
func (m *managedBuiltinTool) ParametersSchema() map[string]any {
	if schema := decodeSchemaJSON(m.meta.ParametersSchemaJSON); len(schema) > 0 {
		return schema
	}
	return m.base.ParametersSchema()
}
func (m *managedBuiltinTool) Execute(ctx context.Context, caller string, params json.RawMessage) (*Result, error) {
	return m.ExecuteProgress(ctx, caller, params, nil)
}
func (m *managedBuiltinTool) ExecuteProgress(ctx context.Context, caller string, params json.RawMessage, onProgress ProgressFunc) (*Result, error) {
	if m.meta.TimeoutSec > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, time.Duration(m.meta.TimeoutSec)*time.Second)
		defer cancel()
	}
	if pt, ok := m.base.(ProgressTool); ok {
		return pt.ExecuteProgress(ctx, caller, params, onProgress)
	}
	return m.base.Execute(ctx, caller, params)
}

// ManagedCustomTool implements Tool and ProgressTool for admin-configured HTTP or CLI tools.
type ManagedCustomTool struct {
	meta *ManagedTool
}

func NewManagedCustomTool(meta *ManagedTool) *ManagedCustomTool {
	return &ManagedCustomTool{meta: meta}
}

func (c *ManagedCustomTool) ID() string   { return c.meta.ID }
func (c *ManagedCustomTool) Name() string { return firstNonEmpty(c.meta.Name, c.meta.ID) }
func (c *ManagedCustomTool) ZhName() string {
	return firstNonEmpty(c.meta.ZhName, c.meta.Name, c.meta.ID)
}
func (c *ManagedCustomTool) Category() string {
	return firstNonEmpty(c.meta.Category, "custom")
}
func (c *ManagedCustomTool) Description() string { return c.meta.Description }
func (c *ManagedCustomTool) ParametersSchema() map[string]any {
	return decodeSchemaJSON(c.meta.ParametersSchemaJSON)
}
func (c *ManagedCustomTool) Execute(ctx context.Context, caller string, params json.RawMessage) (*Result, error) {
	return c.ExecuteProgress(ctx, caller, params, nil)
}

func (c *ManagedCustomTool) ExecuteProgress(ctx context.Context, caller string, raw json.RawMessage, onProgress ProgressFunc) (*Result, error) {
	timeout := c.meta.TimeoutSec
	if timeout <= 0 {
		timeout = 60
	}
	ctx, cancel := context.WithTimeout(ctx, time.Duration(timeout)*time.Second)
	defer cancel()

	var paramMap map[string]any
	if len(bytes.TrimSpace(raw)) > 0 {
		_ = json.Unmarshal(raw, &paramMap)
	}
	if paramMap == nil {
		paramMap = map[string]any{}
	}
	// Strip internal progress coordination field from outgoing tool payloads.
	delete(paramMap, "_progress_id")

	switch strings.ToLower(strings.TrimSpace(c.meta.Kind)) {
	case "http", "":
		return c.execHTTP(ctx, paramMap, onProgress)
	case "command":
		return c.execCommand(ctx, paramMap, onProgress)
	default:
		return nil, fmt.Errorf("不支持的自定义工具类型: %s", c.meta.Kind)
	}
}

func (c *ManagedCustomTool) execHTTP(ctx context.Context, params map[string]any, onProgress ProgressFunc) (*Result, error) {
	var cfg HTTPToolConfig
	if strings.TrimSpace(c.meta.ConfigJSON) != "" {
		if err := json.Unmarshal([]byte(c.meta.ConfigJSON), &cfg); err != nil {
			return nil, fmt.Errorf("HTTP 工具 config_json 解析失败: %w", err)
		}
	}
	rawURL := strings.TrimSpace(cfg.URL)
	if rawURL == "" {
		return nil, fmt.Errorf("HTTP 工具缺少 config_json.url 配置")
	}
	renderedURL := renderTemplateString(rawURL, params, true)
	parsedURL, err := url.Parse(renderedURL)
	if err != nil {
		return nil, fmt.Errorf("无效的目标 URL: %w", err)
	}
	scheme := strings.ToLower(parsedURL.Scheme)
	if scheme != "http" && scheme != "https" {
		return nil, fmt.Errorf("仅支持 http 或 https 协议地址")
	}
	if !cfg.AllowPrivate {
		if err := validatePublicURLHost(ctx, parsedURL.Hostname()); err != nil {
			return nil, err
		}
	}

	method := strings.ToUpper(strings.TrimSpace(cfg.Method))
	if method == "" {
		method = http.MethodPost
	}

	var reqBody io.Reader
	hasTemplatePlaceholders := templatePlaceholderRe.MatchString(rawURL) || templatePlaceholderRe.MatchString(cfg.BodyTemplate)
	if method == http.MethodGet || method == http.MethodHead || method == http.MethodDelete {
		if !hasTemplatePlaceholders && len(params) > 0 {
			q := parsedURL.Query()
			keys := make([]string, 0, len(params))
			for k := range params {
				keys = append(keys, k)
			}
			sort.Strings(keys)
			for _, k := range keys {
				q.Set(k, stringifyParamVal(params[k]))
			}
			parsedURL.RawQuery = q.Encode()
		}
	} else {
		var bodyStr string
		if strings.TrimSpace(cfg.BodyTemplate) != "" {
			bodyStr = renderTemplateString(cfg.BodyTemplate, params, false)
		} else {
			b, _ := json.Marshal(params)
			bodyStr = string(b)
		}
		reqBody = strings.NewReader(bodyStr)
	}

	if onProgress != nil {
		onProgress(ProgressUpdate{Percent: 15, Stage: fmt.Sprintf("正在调用 %s (%s)...", c.ZhName(), method)})
	}

	req, err := http.NewRequestWithContext(ctx, method, parsedURL.String(), reqBody)
	if err != nil {
		return nil, err
	}
	if reqBody != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("User-Agent", "Logos-ToolRunner/1.3.6")
	for k, v := range cfg.Headers {
		k = strings.TrimSpace(k)
		if k != "" {
			req.Header.Set(k, renderTemplateString(v, params, false))
		}
	}

	client := &http.Client{
		CheckRedirect: func(nextReq *http.Request, via []*http.Request) error {
			if len(via) >= 6 {
				return fmt.Errorf("重定向次数过多")
			}
			if !cfg.AllowPrivate {
				return validatePublicURLHost(nextReq.Context(), nextReq.URL.Hostname())
			}
			return nil
		},
	}

	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("HTTP 工具请求失败: %w", err)
	}
	defer resp.Body.Close()

	if onProgress != nil {
		onProgress(ProgressUpdate{Percent: 70, Stage: fmt.Sprintf("已接收响应 (HTTP %d)，正在解析...", resp.StatusCode)})
	}

	rawResp, err := io.ReadAll(io.LimitReader(resp.Body, maxCustomToolResponseBytes))
	if err != nil {
		return nil, fmt.Errorf("读取响应体失败: %w", err)
	}
	bodyText := string(rawResp)
	var parsedJSON any
	if json.Unmarshal(rawResp, &parsedJSON) != nil {
		parsedJSON = nil
	}

	data := map[string]any{
		"status_code": resp.StatusCode,
		"url":         resp.Request.URL.String(),
		"body_text":   truncateString(bodyText, 12000),
	}
	if parsedJSON != nil {
		data["json"] = parsedJSON
	}

	if onProgress != nil {
		onProgress(ProgressUpdate{Percent: 100, Stage: fmt.Sprintf("完成 (HTTP %d)", resp.StatusCode)})
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return &Result{
			OK:      false,
			ToolID:  c.ID(),
			Summary: fmt.Sprintf("%s 调用返回 HTTP %d: %s", c.ZhName(), resp.StatusCode, truncateString(strings.TrimSpace(bodyText), 240)),
			Data:    data,
		}, nil
	}

	return &Result{
		OK:              true,
		ToolID:          c.ID(),
		Summary:         fmt.Sprintf("%s 调用成功 (HTTP %d, %d 字节)", c.ZhName(), resp.StatusCode, len(rawResp)),
		MarkdownSnippet: fmt.Sprintf("```json\n%s\n```", truncateString(strings.TrimSpace(bodyText), 4000)),
		Data:            data,
	}, nil
}

func (c *ManagedCustomTool) execCommand(ctx context.Context, params map[string]any, onProgress ProgressFunc) (*Result, error) {
	var cfg CommandToolConfig
	if strings.TrimSpace(c.meta.ConfigJSON) != "" {
		if err := json.Unmarshal([]byte(c.meta.ConfigJSON), &cfg); err != nil {
			return nil, fmt.Errorf("CLI 工具 config_json 解析失败: %w", err)
		}
	}
	bin := strings.TrimSpace(cfg.Command)
	if bin == "" || strings.ContainsRune(bin, '\x00') {
		return nil, fmt.Errorf("CLI 工具缺少有效的 config_json.command 配置")
	}
	args := make([]string, 0, len(cfg.Args))
	for _, a := range cfg.Args {
		args = append(args, renderTemplateString(a, params, false))
	}

	if onProgress != nil {
		onProgress(ProgressUpdate{Percent: 25, Stage: fmt.Sprintf("正在运行命令 %s...", bin)})
	}

	cmd := exec.CommandContext(ctx, bin, args...)
	hideWindow(cmd)
	if strings.TrimSpace(cfg.WorkDir) != "" {
		cmd.Dir = strings.TrimSpace(cfg.WorkDir)
	}
	paramBytes, _ := json.Marshal(params)
	cmd.Stdin = bytes.NewReader(paramBytes)
	env := cmd.Environ()
	env = append(env, "LOGOS_TOOL_PARAMS="+string(paramBytes))
	for k, v := range cfg.Env {
		if strings.TrimSpace(k) != "" {
			env = append(env, strings.TrimSpace(k)+"="+renderTemplateString(v, params, false))
		}
	}
	cmd.Env = env

	var stdoutBuf, stderrBuf bytes.Buffer
	cmd.Stdout = &limitedWriter{buf: &stdoutBuf, max: maxCustomToolResponseBytes}
	cmd.Stderr = &limitedWriter{buf: &stderrBuf, max: maxCustomToolResponseBytes}

	runErr := cmd.Run()
	outText := strings.TrimSpace(stdoutBuf.String())
	errText := strings.TrimSpace(stderrBuf.String())

	if onProgress != nil {
		onProgress(ProgressUpdate{Percent: 100, Stage: "命令执行结束"})
	}

	data := map[string]any{
		"stdout": truncateString(outText, 12000),
		"stderr": truncateString(errText, 4000),
	}
	var parsedJSON any
	if outText != "" && json.Unmarshal([]byte(outText), &parsedJSON) == nil {
		data["json"] = parsedJSON
	}

	if runErr != nil {
		msg := firstNonEmpty(errText, outText, runErr.Error())
		return &Result{
			OK:      false,
			ToolID:  c.ID(),
			Summary: fmt.Sprintf("%s 执行失败: %s", c.ZhName(), truncateString(msg, 240)),
			Data:    data,
		}, nil
	}

	return &Result{
		OK:              true,
		ToolID:          c.ID(),
		Summary:         fmt.Sprintf("%s 执行完成 (%d 字节输出)", c.ZhName(), stdoutBuf.Len()),
		MarkdownSnippet: truncateString(outText, 4000),
		Data:            data,
	}, nil
}

type limitedWriter struct {
	buf *bytes.Buffer
	max int64
}

func (l *limitedWriter) Write(p []byte) (int, error) {
	rem := int(l.max) - l.buf.Len()
	if rem > 0 {
		if len(p) > rem {
			l.buf.Write(p[:rem])
		} else {
			l.buf.Write(p)
		}
	}
	return len(p), nil
}

func renderTemplateString(tpl string, params map[string]any, urlEscape bool) string {
	return templatePlaceholderRe.ReplaceAllStringFunc(tpl, func(match string) string {
		sub := templatePlaceholderRe.FindStringSubmatch(match)
		if len(sub) < 2 {
			return ""
		}
		v, ok := params[sub[1]]
		if !ok || v == nil {
			return ""
		}
		s := stringifyParamVal(v)
		if urlEscape {
			return url.QueryEscape(s)
		}
		return s
	})
}

func stringifyParamVal(v any) string {
	switch x := v.(type) {
	case string:
		return x
	case fmt.Stringer:
		return x.String()
	default:
		b, err := json.Marshal(x)
		if err != nil {
			return fmt.Sprint(x)
		}
		return string(b)
	}
}

func decodeSchemaJSON(raw string) map[string]any {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return map[string]any{"type": "object", "properties": map[string]any{}}
	}
	var out map[string]any
	if err := json.Unmarshal([]byte(raw), &out); err != nil || out == nil {
		return map[string]any{"type": "object", "properties": map[string]any{}}
	}
	return out
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}

func truncateString(s string, maxChars int) string {
	r := []rune(s)
	if len(r) <= maxChars {
		return s
	}
	return string(r[:maxChars]) + "..."
}

func (r *Registry) SetOnChange(fn func()) {
	r.mu.Lock()
	r.onChange = fn
	r.mu.Unlock()
}

func (r *Registry) notifyChange() {
	r.mu.RLock()
	fn := r.onChange
	r.mu.RUnlock()
	if fn != nil {
		go fn()
	}
}

// InitManagedTools seeds builtin tool rows into SQLite managed_tools if missing,
// applies any persisted Holos overrides/toggles to builtin tools, and loads custom tools.
func (r *Registry) InitManagedTools() error {
	if r.store == nil || r.store.DB == nil {
		return nil
	}
	r.mu.Lock()
	if r.builtins == nil {
		r.builtins = make(map[string]Tool)
	}
	if r.managed == nil {
		r.managed = make(map[string]*ManagedTool)
	}

	rows, err := r.store.DB.Query(`
		SELECT id, kind, name, zh_name, category, description, parameters_schema_json,
		       config_json, enabled, max_concurrency, timeout_sec, is_builtin,
		       updated_by, updated_at, created_at
		FROM managed_tools
		ORDER BY is_builtin DESC, created_at ASC, id ASC
	`)
	if err != nil {
		r.mu.Unlock()
		return err
	}
	loaded := make(map[string]*ManagedTool)
	var customOrder []string
	for rows.Next() {
		var mt ManagedTool
		var enabledInt, isBuiltinInt int
		if sErr := rows.Scan(
			&mt.ID, &mt.Kind, &mt.Name, &mt.ZhName, &mt.Category, &mt.Description,
			&mt.ParametersSchemaJSON, &mt.ConfigJSON, &enabledInt, &mt.MaxConcurrency,
			&mt.TimeoutSec, &isBuiltinInt, &mt.UpdatedBy, &mt.UpdatedAt, &mt.CreatedAt,
		); sErr != nil {
			continue
		}
		mt.Enabled = enabledInt != 0
		mt.IsBuiltin = isBuiltinInt != 0
		loaded[mt.ID] = &mt
		if !mt.IsBuiltin {
			customOrder = append(customOrder, mt.ID)
		}
	}
	rows.Close()

	now := time.Now().UTC().Format(time.RFC3339)
	builtinOrder := append([]string(nil), r.order...)

	// Seed any builtin tools missing from managed_tools
	for _, id := range builtinOrder {
		base := r.builtins[id]
		if base == nil {
			base = r.tools[id]
		}
		if base == nil {
			continue
		}
		r.builtins[id] = base
		if mt, exists := loaded[id]; exists {
			mt.IsBuiltin = true
			mt.Kind = "builtin"
			r.managed[id] = mt
			continue
		}
		schemaBytes, _ := json.MarshalIndent(base.ParametersSchema(), "", "  ")
		conc := 8
		if sem := r.sems[id]; sem != nil && cap(sem) > 0 {
			conc = cap(sem)
		}
		mt := &ManagedTool{
			ID:                   id,
			Kind:                 "builtin",
			Name:                 base.Name(),
			ZhName:               base.ZhName(),
			Category:             base.Category(),
			Description:          base.Description(),
			ParametersSchemaJSON: string(schemaBytes),
			ConfigJSON:           "{}",
			Enabled:              true,
			MaxConcurrency:       conc,
			TimeoutSec:           0,
			IsBuiltin:            true,
			UpdatedBy:            "system",
			UpdatedAt:            now,
			CreatedAt:            now,
		}
		if _, err := r.store.DB.Exec(`
			INSERT INTO managed_tools
			  (id, kind, name, zh_name, category, description, parameters_schema_json,
			   config_json, enabled, max_concurrency, timeout_sec, is_builtin, updated_by, updated_at, created_at)
			VALUES (?, 'builtin', ?, ?, ?, ?, ?, ?, 1, ?, ?, 1, ?, ?, ?)
		`, mt.ID, mt.Name, mt.ZhName, mt.Category, mt.Description, mt.ParametersSchemaJSON,
			mt.ConfigJSON, mt.MaxConcurrency, mt.TimeoutSec, mt.UpdatedBy, mt.UpdatedAt, mt.CreatedAt); err != nil {
			r.mu.Unlock()
			return err
		}
		r.managed[id] = mt
	}

	// Register loaded custom tools
	for _, id := range customOrder {
		mt := loaded[id]
		if mt == nil {
			continue
		}
		// If somehow collides with a registered builtin ID, mark as builtin instead of overwriting.
		if _, isB := r.builtins[id]; isB {
			mt.IsBuiltin = true
			mt.Kind = "builtin"
		}
		r.managed[id] = mt
	}

	r.rebuildActiveToolsLocked(append(builtinOrder, customOrder...))
	r.mu.Unlock()
	if err := r.InitManagedEngines(); err != nil {
		return err
	}
	return nil
}

func (r *Registry) rebuildActiveToolsLocked(preferredOrder []string) {
	seen := make(map[string]bool)
	nextOrder := make([]string, 0, len(preferredOrder)+len(r.managed))
	appendIfNew := func(id string) {
		if id == "" || seen[id] {
			return
		}
		seen[id] = true
		mt := r.managed[id]
		if mt == nil {
			if t := r.tools[id]; t != nil {
				nextOrder = append(nextOrder, id)
			}
			return
		}
		if !mt.Enabled {
			delete(r.tools, id)
			return
		}
		if mt.IsBuiltin {
			if base := r.builtins[id]; base != nil {
				r.tools[id] = &managedBuiltinTool{base: base, meta: mt}
			}
		} else {
			r.tools[id] = NewManagedCustomTool(mt)
		}
		if mt.MaxConcurrency > 0 {
			r.sems[id] = make(chan struct{}, mt.MaxConcurrency)
		}
		if r.tools[id] != nil {
			nextOrder = append(nextOrder, id)
		}
	}

	for _, id := range preferredOrder {
		appendIfNew(id)
	}
	var rest []string
	for id := range r.managed {
		if !seen[id] {
			rest = append(rest, id)
		}
	}
	sort.Strings(rest)
	for _, id := range rest {
		appendIfNew(id)
	}
	r.order = nextOrder
}

func (r *Registry) disabledReason(toolID string) string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	if r.managed == nil {
		return ""
	}
	if mt := r.managed[toolID]; mt != nil && !mt.Enabled {
		return fmt.Sprintf("工具 %s 已被管理员在 Holos 禁用", toolID)
	}
	return ""
}

// ListEnabledMeta returns enabled tools enriched with kind/enabled flags for the UI.
func (r *Registry) ListEnabledMeta() []EnabledToolMeta {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]EnabledToolMeta, 0, len(r.order))
	for _, id := range r.order {
		t := r.tools[id]
		if t == nil {
			continue
		}
		kind := "builtin"
		if mt := r.managed[id]; mt != nil && strings.TrimSpace(mt.Kind) != "" {
			kind = mt.Kind
		}
		out = append(out, EnabledToolMeta{
			ToolMeta: ToolMeta{
				ID:          t.ID(),
				Name:        t.Name(),
				ZhName:      t.ZhName(),
				Category:    t.Category(),
				Description: t.Description(),
				Schema:      t.ParametersSchema(),
			},
			Kind:    kind,
			Enabled: true,
		})
	}
	return out
}

// ListAllManaged returns every builtin and custom tool record (enabled and disabled) for Holos admin.
func (r *Registry) ListAllManaged() ([]ManagedTool, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]ManagedTool, 0, len(r.managed))
	seen := make(map[string]bool)
	for _, id := range r.order {
		if mt := r.managed[id]; mt != nil {
			cp := *mt
			out = append(out, cp)
			seen[id] = true
		}
	}
	var rest []string
	for id := range r.managed {
		if !seen[id] {
			rest = append(rest, id)
		}
	}
	sort.Strings(rest)
	for _, id := range rest {
		if mt := r.managed[id]; mt != nil {
			cp := *mt
			out = append(out, cp)
		}
	}
	return out, nil
}

func (r *Registry) GetManagedTool(id string) (*ManagedTool, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	mt := r.managed[strings.TrimSpace(id)]
	if mt == nil {
		return nil, fmt.Errorf("未找到工具: %s", id)
	}
	cp := *mt
	return &cp, nil
}

func (r *Registry) UpsertManagedTool(in ManagedTool, actor string, createOnly bool) (*ManagedTool, error) {
	id := strings.TrimSpace(in.ID)
	if !validToolIDRe.MatchString(id) {
		return nil, fmt.Errorf("工具 ID 格式无效（需以小写字母开头，仅含小写字母/数字/_/-，长度 2-63）：%q", id)
	}
	schemaText := strings.TrimSpace(in.ParametersSchemaJSON)
	if schemaText == "" {
		schemaText = `{"type":"object","properties":{}}`
	}
	if !json.Valid([]byte(schemaText)) {
		return nil, fmt.Errorf("parameters_schema_json 不是合法的 JSON")
	}
	cfgText := strings.TrimSpace(in.ConfigJSON)
	if cfgText == "" {
		cfgText = `{}`
	}
	if !json.Valid([]byte(cfgText)) {
		return nil, fmt.Errorf("config_json 不是合法的 JSON")
	}

	r.mu.Lock()
	if r.builtins == nil {
		r.builtins = make(map[string]Tool)
	}
	if r.managed == nil {
		r.managed = make(map[string]*ManagedTool)
	}
	existing := r.managed[id]
	_, isBuiltin := r.builtins[id]
	if createOnly && existing != nil {
		r.mu.Unlock()
		return nil, fmt.Errorf("工具 ID %s 已存在", id)
	}

	kind := strings.ToLower(strings.TrimSpace(in.Kind))
	if isBuiltin {
		kind = "builtin"
	} else {
		if kind == "" && existing != nil {
			kind = existing.Kind
		}
		if kind == "" {
			kind = "http"
		}
		if kind != "http" && kind != "command" {
			r.mu.Unlock()
			return nil, fmt.Errorf("自定义工具 kind 仅支持 http 或 command")
		}
		if kind == "http" {
			var hc HTTPToolConfig
			if err := json.Unmarshal([]byte(cfgText), &hc); err != nil || strings.TrimSpace(hc.URL) == "" {
				r.mu.Unlock()
				return nil, fmt.Errorf("HTTP 工具的 config_json 必须包含有效的 url 字段")
			}
			u, err := url.Parse(strings.TrimSpace(hc.URL))
			if err != nil || (strings.ToLower(u.Scheme) != "http" && strings.ToLower(u.Scheme) != "https") {
				r.mu.Unlock()
				return nil, fmt.Errorf("HTTP 工具 url 必须为 http:// 或 https:// 地址")
			}
		}
		if kind == "command" {
			var cc CommandToolConfig
			if err := json.Unmarshal([]byte(cfgText), &cc); err != nil || strings.TrimSpace(cc.Command) == "" {
				r.mu.Unlock()
				return nil, fmt.Errorf("CLI 工具的 config_json 必须包含 command 字段")
			}
		}
	}

	maxConc := in.MaxConcurrency
	if maxConc <= 0 {
		if existing != nil && existing.MaxConcurrency > 0 {
			maxConc = existing.MaxConcurrency
		} else {
			maxConc = 4
		}
	}
	if maxConc > 64 {
		maxConc = 64
	}
	timeoutSec := in.TimeoutSec
	if timeoutSec < 0 {
		timeoutSec = 0
	}
	if timeoutSec == 0 {
		if existing != nil {
			timeoutSec = existing.TimeoutSec
		} else if !isBuiltin {
			timeoutSec = 60
		}
	}
	if timeoutSec > 3600 {
		timeoutSec = 3600
	}

	now := time.Now().UTC().Format(time.RFC3339)
	createdAt := now
	if existing != nil && existing.CreatedAt != "" {
		createdAt = existing.CreatedAt
	}
	actor = firstNonEmpty(strings.TrimSpace(actor), "holos-admin")
	mt := &ManagedTool{
		ID:                   id,
		Kind:                 kind,
		Name:                 firstNonEmpty(strings.TrimSpace(in.Name), id),
		ZhName:               firstNonEmpty(strings.TrimSpace(in.ZhName), strings.TrimSpace(in.Name), id),
		Category:             firstNonEmpty(strings.TrimSpace(in.Category), "custom"),
		Description:          strings.TrimSpace(in.Description),
		ParametersSchemaJSON: schemaText,
		ConfigJSON:           cfgText,
		Enabled:              in.Enabled,
		MaxConcurrency:       maxConc,
		TimeoutSec:           timeoutSec,
		IsBuiltin:            isBuiltin,
		UpdatedBy:            actor,
		UpdatedAt:            now,
		CreatedAt:            createdAt,
	}

	if r.store != nil && r.store.DB != nil {
		enInt := 0
		if mt.Enabled {
			enInt = 1
		}
		biInt := 0
		if mt.IsBuiltin {
			biInt = 1
		}
		_, err := r.store.DB.Exec(`
			INSERT INTO managed_tools
			  (id, kind, name, zh_name, category, description, parameters_schema_json,
			   config_json, enabled, max_concurrency, timeout_sec, is_builtin, updated_by, updated_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
			  kind = excluded.kind,
			  name = excluded.name,
			  zh_name = excluded.zh_name,
			  category = excluded.category,
			  description = excluded.description,
			  parameters_schema_json = excluded.parameters_schema_json,
			  config_json = excluded.config_json,
			  enabled = excluded.enabled,
			  max_concurrency = excluded.max_concurrency,
			  timeout_sec = excluded.timeout_sec,
			  is_builtin = excluded.is_builtin,
			  updated_by = excluded.updated_by,
			  updated_at = excluded.updated_at
		`, mt.ID, mt.Kind, mt.Name, mt.ZhName, mt.Category, mt.Description,
			mt.ParametersSchemaJSON, mt.ConfigJSON, enInt, mt.MaxConcurrency, mt.TimeoutSec,
			biInt, mt.UpdatedBy, mt.UpdatedAt, mt.CreatedAt)
		if err != nil {
			r.mu.Unlock()
			return nil, err
		}
	}

	r.managed[id] = mt
	order := append([]string(nil), r.order...)
	order = append(order, id)
	r.rebuildActiveToolsLocked(order)
	cp := *mt
	r.mu.Unlock()

	r.notifyChange()
	return &cp, nil
}

func (r *Registry) ToggleManagedTool(id string, setEnabled *bool, actor string) (*ManagedTool, error) {
	id = strings.TrimSpace(id)
	r.mu.RLock()
	existing := r.managed[id]
	if existing == nil {
		r.mu.RUnlock()
		return nil, fmt.Errorf("未找到工具: %s", id)
	}
	cp := *existing
	r.mu.RUnlock()

	if setEnabled != nil {
		cp.Enabled = *setEnabled
	} else {
		cp.Enabled = !cp.Enabled
	}
	return r.UpsertManagedTool(cp, actor, false)
}

func (r *Registry) DeleteManagedTool(id string) error {
	id = strings.TrimSpace(id)
	r.mu.Lock()
	if r.builtins != nil && r.builtins[id] != nil {
		r.mu.Unlock()
		return fmt.Errorf("内置核心工具 %s 不可删除，请使用禁用或修改配置", id)
	}
	mt := r.managed[id]
	if mt == nil {
		r.mu.Unlock()
		return fmt.Errorf("未找到自定义工具: %s", id)
	}
	if mt.IsBuiltin {
		r.mu.Unlock()
		return fmt.Errorf("内置核心工具 %s 不可删除", id)
	}
	if r.store != nil && r.store.DB != nil {
		if _, err := r.store.DB.Exec(`DELETE FROM managed_tools WHERE id = ?`, id); err != nil && err != sql.ErrNoRows {
			r.mu.Unlock()
			return err
		}
	}
	delete(r.managed, id)
	delete(r.tools, id)
	delete(r.sems, id)
	r.rebuildActiveToolsLocked(append([]string(nil), r.order...))
	r.mu.Unlock()

	r.notifyChange()
	return nil
}

// BuildHolosPanel constructs the Holos admin monitor panel summarizing all Logos toolchain entries.
func (r *Registry) BuildHolosPanel() monitor.Panel {
	list, _ := r.ListAllManaged()
	items := make([]monitor.PanelItem, 0, len(list))
	enabledCount := 0
	customCount := 0
	for _, mt := range list {
		if mt.Enabled {
			enabledCount++
		}
		if !mt.IsBuiltin {
			customCount++
		}
		st := "已启用"
		if !mt.Enabled {
			st = "已停用"
		}
		kindLabel := "内置"
		if mt.Kind == "http" {
			kindLabel = "HTTP 扩展"
		} else if mt.Kind == "command" {
			kindLabel = "CLI 扩展"
		}
		desc := strings.TrimSpace(mt.Description)
		if desc == "" {
			desc = mt.Name
		}
		items = append(items, monitor.PanelItem{
			ID:       mt.ID,
			Title:    fmt.Sprintf("%s (%s)", firstNonEmpty(mt.ZhName, mt.Name, mt.ID), mt.ID),
			Subtitle: fmt.Sprintf("[%s · %s] 并发 %d · 超时 %ds · %s", kindLabel, mt.Category, mt.MaxConcurrency, mt.TimeoutSec, truncateString(desc, 72)),
			Status:   st,
		})
	}
	return monitor.Panel{
		ID:          "tools_manage",
		Title:       fmt.Sprintf("工具链管理 (%d 启用 / %d 自定义)", enabledCount, customCount),
		Description: "统一管理 Logos 内置工具链与自定义 HTTP / CLI 扩展工具：支持新增扩展工具、修改参数 Schema/描述/超时、切换启用状态或删除自定义工具。",
		Items:       items,
		Actions: []monitor.PanelAction{
			{
				ID:               "add_tool",
				Label:            "新增自定义工具",
				Style:            "primary",
				Scope:            "panel",
				ModalFetchAction: "get_tool_template",
			},
			{
				ID:               "edit_tool",
				Label:            "编辑工具",
				Style:            "primary",
				Scope:            "item",
				ModalFetchAction: "get_tool",
			},
			{
				ID:      "toggle_tool",
				Label:   "启用/停用",
				Style:   "ghost",
				Scope:   "item",
				Confirm: "确认切换该工具的启用状态吗？变更将立即同步至所有 Logos 会话。",
			},
			{
				ID:      "delete_tool",
				Label:   "删除工具",
				Style:   "danger",
				Scope:   "item",
				Confirm: "确认永久删除该自定义工具吗？（内置核心工具不可删除，可选择停用）",
			},
		},
	}
}
