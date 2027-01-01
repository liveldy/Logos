package auth

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"io"
	"strings"
	"time"

	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/tz"
)

func (s *Service) Store() *db.Store {
	if s == nil {
		return nil
	}
	return s.store
}

const resolvedLLMKey ctxKey = "logos_resolved_llm"

func WithResolvedLLM(ctx context.Context, llm ResolvedLLM) context.Context {
	return context.WithValue(ctx, resolvedLLMKey, llm)
}

func ResolvedLLMFromContext(ctx context.Context) (ResolvedLLM, bool) {
	if ctx == nil {
		return ResolvedLLM{}, false
	}
	v, ok := ctx.Value(resolvedLLMKey).(ResolvedLLM)
	return v, ok
}

type UserSettings struct {
	UserID          string         `json:"user_id"`
	LLMProvider     string         `json:"llm_provider"`
	LLMBaseURL      string         `json:"llm_base_url"`
	LLMAPIKeySet    bool           `json:"llm_api_key_set"`
	LLMAPIKeyMasked string         `json:"llm_api_key_masked"`
	LLMModel        string         `json:"llm_model"`
	Temperature     float64        `json:"temperature"`
	DefaultPolicy   string         `json:"default_policy"`
	Theme           string         `json:"theme"`
	Prefs           map[string]any `json:"prefs,omitempty"`
	UpdatedAt       string         `json:"updated_at,omitempty"`
}

type UserSettingsUpdate struct {
	LLMProvider   *string        `json:"llm_provider"`
	LLMBaseURL    *string        `json:"llm_base_url"`
	LLMAPIKey     *string        `json:"llm_api_key"`
	ClearAPIKey   bool           `json:"clear_api_key"`
	LLMModel      *string        `json:"llm_model"`
	Temperature   *float64       `json:"temperature"`
	DefaultPolicy *string        `json:"default_policy"`
	Theme         *string        `json:"theme"`
	Prefs         map[string]any `json:"prefs"`
}

// WorkbenchToolsConfig tracks user-installed decoupled optional workbench modules.
// Core preset tools (doc_convert, diagram_render, meta_search) are always enabled;
// all optional tools default to false unless explicitly installed via Toolbox.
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

func (w WorkbenchToolsConfig) ToInstalledIDs() []string {
	var out []string
	if w.Calculator {
		out = append(out, "calculator")
	}
	if w.Planner {
		out = append(out, "planner")
	}
	if w.Scheduler {
		out = append(out, "scheduler")
	}
	if w.InfoVault {
		out = append(out, "infovault")
	}
	if w.Resume {
		out = append(out, "resume")
	}
	if w.SageQuotes {
		out = append(out, "sage_quotes")
	}
	if w.Recorder {
		out = append(out, "recorder")
	}
	if w.Quiz {
		out = append(out, "quiz")
	}
	if w.Memory {
		out = append(out, "memory")
	}
	if w.Teaching {
		out = append(out, "teaching")
	}
	if w.Collab {
		out = append(out, "collab")
	}
	return out
}

func WorkbenchToolsFromInstalledIDs(ids []string) WorkbenchToolsConfig {
	var cfg WorkbenchToolsConfig
	for _, raw := range ids {
		switch strings.ToLower(strings.TrimSpace(raw)) {
		case "quiz":
			cfg.Quiz = true
		case "memory":
			cfg.Memory = true
		case "resume":
			cfg.Resume = true
		case "teaching":
			cfg.Teaching = true
		case "collab":
			cfg.Collab = true
		case "scheduler":
			cfg.Scheduler = true
		case "planner":
			cfg.Planner = true
		case "calculator":
			cfg.Calculator = true
		case "infovault":
			cfg.InfoVault = true
		case "sage_quotes":
			cfg.SageQuotes = true
		case "recorder":
			cfg.Recorder = true
		}
	}
	return cfg
}

func ParseWorkbenchToolsMap(prefs map[string]any) WorkbenchToolsConfig {
	cfg := WorkbenchToolsConfig{}
	if prefs == nil {
		return cfg
	}
	if rawList, ok := prefs["installed_tools"].([]any); ok {
		var ids []string
		for _, v := range rawList {
			if s, ok := v.(string); ok {
				ids = append(ids, s)
			}
		}
		return WorkbenchToolsFromInstalledIDs(ids)
	}
	raw, ok := prefs["workbench_tools"]
	if !ok || raw == nil {
		return cfg
	}
	switch m := raw.(type) {
	case map[string]any:
		if v, ok := m["quiz"].(bool); ok {
			cfg.Quiz = v
		}
		if v, ok := m["memory"].(bool); ok {
			cfg.Memory = v
		}
		if v, ok := m["resume"].(bool); ok {
			cfg.Resume = v
		}
		if v, ok := m["teaching"].(bool); ok {
			cfg.Teaching = v
		}
		if v, ok := m["collab"].(bool); ok {
			cfg.Collab = v
		}
		if v, ok := m["scheduler"].(bool); ok {
			cfg.Scheduler = v
		}
		if v, ok := m["planner"].(bool); ok {
			cfg.Planner = v
		}
		if v, ok := m["calculator"].(bool); ok {
			cfg.Calculator = v
		}
		if v, ok := m["infovault"].(bool); ok {
			cfg.InfoVault = v
		}
		if v, ok := m["sage_quotes"].(bool); ok {
			cfg.SageQuotes = v
		}
		if v, ok := m["recorder"].(bool); ok {
			cfg.Recorder = v
		}
	case WorkbenchToolsConfig:
		return m
	}
	return cfg
}

var validOptionalToolSet = map[string]bool{
	"quiz":       true,
	"memory":     true,
	"resume":     true,
	"teaching":   true,
	"collab":     true,
	"scheduler":  true,
	"planner":    true,
	"calculator": true,
	"infovault":   true,
	"sage_quotes": true,
	"recorder":    true,
}

func (s *Service) ListInstalledTools(uid string) ([]string, error) {
	if s == nil || s.store == nil || s.store.DB == nil || !isRegisteredUserID(uid) {
		return nil, nil
	}
	rows, err := s.store.DB.Query(`SELECT tool_id FROM toolbox_installs WHERE user_id = ? AND enabled = 1 ORDER BY tool_id ASC`, uid)
	if err == nil {
		var ids []string
		for rows.Next() {
			var id string
			if rows.Scan(&id) == nil && validOptionalToolSet[id] {
				ids = append(ids, id)
			}
		}
		rows.Close()
		if len(ids) > 0 {
			return ids, nil
		}
	}
	if us, _, exists, err := s.loadRawUserSettings(uid); err == nil && exists && us != nil && us.Prefs != nil {
		migrated, _ := us.Prefs["toolbox_migrated"].(bool)
		if !migrated {
			var legacy WorkbenchToolsConfig
			if _, has := us.Prefs["workbench_tools"]; has {
				legacy = ParseWorkbenchToolsMap(us.Prefs)
			} else if _, has := us.Prefs["installed_tools"]; has {
				legacy = ParseWorkbenchToolsMap(us.Prefs)
			}
			legacyIDs := legacy.ToInstalledIDs()
			if len(legacyIDs) > 0 {
				_, synced, _ := s.SetToolsInstalled(uid, legacyIDs, nil, true)
				return synced, nil
			}
			// Mark migrated cleanly with empty install list (preset-only default)
			_, _ = s.UpdateUserSettings(uid, UserSettingsUpdate{Prefs: map[string]any{"toolbox_migrated": true}})
		}
	}
	return []string{}, nil
}

func (s *Service) SetToolsInstalled(uid string, toolIDs []string, versionMap map[string]string, install bool) (WorkbenchToolsConfig, []string, error) {
	if !isRegisteredUserID(uid) {
		return WorkbenchToolsConfig{}, nil, ErrUnauthorized
	}
	now := time.Now().UTC().Format(time.RFC3339)
	for _, raw := range toolIDs {
		id := strings.ToLower(strings.TrimSpace(raw))
		if !validOptionalToolSet[id] {
			continue
		}
		if install {
			ver := "2.0.0"
			if versionMap != nil && strings.TrimSpace(versionMap[id]) != "" {
				ver = strings.TrimSpace(versionMap[id])
			}
			_, err := s.store.DB.Exec(`
				INSERT INTO toolbox_installs (user_id, tool_id, version, enabled, installed_at, updated_at)
				VALUES (?, ?, ?, 1, ?, ?)
				ON CONFLICT(user_id, tool_id) DO UPDATE SET
					version = excluded.version,
					enabled = 1,
					updated_at = excluded.updated_at
			`, uid, id, ver, now, now)
			if err != nil {
				return WorkbenchToolsConfig{}, nil, err
			}
		} else {
			if _, err := s.store.DB.Exec(`DELETE FROM toolbox_installs WHERE user_id = ? AND tool_id = ?`, uid, id); err != nil {
				return WorkbenchToolsConfig{}, nil, err
			}
		}
	}

	rows, err := s.store.DB.Query(`SELECT tool_id FROM toolbox_installs WHERE user_id = ? AND enabled = 1 ORDER BY tool_id ASC`, uid)
	if err != nil {
		return WorkbenchToolsConfig{}, nil, err
	}
	var ids []string
	for rows.Next() {
		var id string
		if rows.Scan(&id) == nil && validOptionalToolSet[id] {
			ids = append(ids, id)
		}
	}
	rows.Close()

	cfg := WorkbenchToolsFromInstalledIDs(ids)
	_, _ = s.UpdateUserSettings(uid, UserSettingsUpdate{
		Prefs: map[string]any{
			"toolbox_migrated": true,
			"installed_tools":  ids,
			"workbench_tools":  cfg,
		},
	})
	return cfg, ids, nil
}

func (s *Service) ResolveUserWorkbenchTools(uid string) WorkbenchToolsConfig {
	if s != nil && isRegisteredUserID(uid) {
		ids, _ := s.ListInstalledTools(uid)
		return WorkbenchToolsFromInstalledIDs(ids)
	}
	if s != nil && s.cfg != nil {
		if snap := s.cfg.Snapshot(); snap.Prefs != nil {
			if _, hasExplicit := snap.Prefs["workbench_tools"]; hasExplicit {
				return ParseWorkbenchToolsMap(snap.Prefs)
			}
		}
	}
	return WorkbenchToolsConfig{}
}

const metaSearchCfgKey ctxKey = "logos_auth_metasearch_cfg"

var AllMetaSearchEngines = []string{"searxng", "bing", "baidu", "sogou", "wikipedia", "github", "openalex", "arxiv"}

type MetaSearchEngineSpec struct {
	ID               string `json:"id"`
	Name             string `json:"name"`
	Group            string `json:"group,omitempty"`
	Kind             string `json:"kind"` // builtin | searxng | json_api | rss | html_generic
	URLTemplate      string `json:"url_template,omitempty"`
	Enabled          bool   `json:"enabled"`
	Builtin          bool   `json:"builtin,omitempty"`
	JSONResultsPath  string `json:"json_results_path,omitempty"`
	JSONTitleField   string `json:"json_title_field,omitempty"`
	JSONURLField     string `json:"json_url_field,omitempty"`
	JSONSnippetField string `json:"json_snippet_field,omitempty"`
}

type MetaSearchPresetSpec struct {
	ID      string   `json:"id"`
	Name    string   `json:"name"`
	Engines []string `json:"engines"`
	Limit   int      `json:"limit,omitempty"`
}

type MetaSearchConfig struct {
	EnabledEngines []string               `json:"enabled_engines"`
	DefaultPreset  string                 `json:"default_preset"`
	DefaultLimit   int                    `json:"default_limit"`
	SearXNGURL     string                 `json:"searxng_url"`
	CustomEngines  []MetaSearchEngineSpec `json:"custom_engines,omitempty"`
	Presets        []MetaSearchPresetSpec `json:"presets,omitempty"`
}

func isValidMetaSearchID(s string) bool {
	if s == "" || len(s) > 48 {
		return false
	}
	for i := 0; i < len(s); i++ {
		c := s[i]
		isLower := c >= 'a' && c <= 'z'
		isDigit := c >= '0' && c <= '9'
		if !isLower && !isDigit && c != '_' && c != '-' {
			return false
		}
	}
	return true
}

func WithMetaSearchConfig(ctx context.Context, cfg MetaSearchConfig) context.Context {
	return context.WithValue(ctx, metaSearchCfgKey, cfg)
}

func MetaSearchConfigFromContext(ctx context.Context) (MetaSearchConfig, bool) {
	if ctx == nil {
		return MetaSearchConfig{}, false
	}
	v, ok := ctx.Value(metaSearchCfgKey).(MetaSearchConfig)
	return v, ok
}

func ParseMetaSearchMap(prefs map[string]any, fallbackSearXNG string) MetaSearchConfig {
	cfg := MetaSearchConfig{
		EnabledEngines: append([]string(nil), AllMetaSearchEngines...),
		DefaultPreset:  "all",
		DefaultLimit:   12,
		SearXNGURL:     strings.TrimRight(strings.TrimSpace(fallbackSearXNG), "/"),
	}
	if prefs == nil {
		return cfg
	}
	raw, ok := prefs["metasearch"]
	if !ok || raw == nil {
		return cfg
	}
	m, ok := raw.(map[string]any)
	if !ok {
		return cfg
	}
	knownEngines := make(map[string]bool, len(AllMetaSearchEngines)+8)
	for _, e := range AllMetaSearchEngines {
		knownEngines[e] = true
	}

	if rawCustom, ok := m["custom_engines"].([]any); ok && len(rawCustom) > 0 {
		if b, mErr := json.Marshal(rawCustom); mErr == nil {
			var parsed []MetaSearchEngineSpec
			if json.Unmarshal(b, &parsed) == nil {
				seenCustom := map[string]bool{}
				var cleaned []MetaSearchEngineSpec
				for _, eng := range parsed {
					eng.ID = strings.ToLower(strings.TrimSpace(eng.ID))
					eng.Name = strings.TrimSpace(eng.Name)
					eng.Group = strings.TrimSpace(eng.Group)
					eng.Kind = strings.ToLower(strings.TrimSpace(eng.Kind))
					eng.URLTemplate = strings.TrimSpace(eng.URLTemplate)
					if !isValidMetaSearchID(eng.ID) || seenCustom[eng.ID] {
						continue
					}
					if eng.Kind == "" {
						if knownEngines[eng.ID] {
							eng.Kind = "builtin"
						} else {
							eng.Kind = "html_generic"
						}
					}
					switch eng.Kind {
					case "builtin", "searxng", "json_api", "rss", "html_generic":
					default:
						eng.Kind = "html_generic"
					}
					if eng.Name == "" {
						eng.Name = eng.ID
					}
					seenCustom[eng.ID] = true
					knownEngines[eng.ID] = true
					cleaned = append(cleaned, eng)
				}
				if len(cleaned) > 0 {
					cfg.CustomEngines = cleaned
				}
			}
		}
	}

	if arr, ok := m["enabled_engines"].([]any); ok {
		var picked []string
		seen := map[string]bool{}
		for _, item := range arr {
			if s, ok := item.(string); ok {
				norm := strings.ToLower(strings.TrimSpace(s))
				if isValidMetaSearchID(norm) && knownEngines[norm] && !seen[norm] {
					seen[norm] = true
					picked = append(picked, norm)
				}
			}
		}
		if len(picked) > 0 {
			cfg.EnabledEngines = picked
		}
	} else if len(cfg.CustomEngines) > 0 {
		var picked []string
		for _, ce := range cfg.CustomEngines {
			if ce.Enabled {
				picked = append(picked, ce.ID)
			}
		}
		if len(picked) > 0 {
			cfg.EnabledEngines = picked
		}
	}

	if rawPresets, ok := m["presets"].([]any); ok && len(rawPresets) > 0 {
		if b, mErr := json.Marshal(rawPresets); mErr == nil {
			var parsed []MetaSearchPresetSpec
			if json.Unmarshal(b, &parsed) == nil {
				seenP := map[string]bool{}
				var cleaned []MetaSearchPresetSpec
				for _, pr := range parsed {
					pr.ID = strings.ToLower(strings.TrimSpace(pr.ID))
					pr.Name = strings.TrimSpace(pr.Name)
					if !isValidMetaSearchID(pr.ID) || seenP[pr.ID] {
						continue
					}
					if pr.Name == "" {
						pr.Name = pr.ID
					}
					var engs []string
					seenE := map[string]bool{}
					for _, eid := range pr.Engines {
						ne := strings.ToLower(strings.TrimSpace(eid))
						if isValidMetaSearchID(ne) && !seenE[ne] {
							seenE[ne] = true
							engs = append(engs, ne)
						}
					}
					pr.Engines = engs
					if pr.Limit < 0 || pr.Limit > 50 {
						pr.Limit = 0
					}
					seenP[pr.ID] = true
					cleaned = append(cleaned, pr)
				}
				if len(cleaned) > 0 {
					cfg.Presets = cleaned
				}
			}
		}
	}

	if p, ok := m["default_preset"].(string); ok {
		lp := strings.ToLower(strings.TrimSpace(p))
		if isValidMetaSearchID(lp) {
			cfg.DefaultPreset = lp
		}
	}
	switch lim := m["default_limit"].(type) {
	case float64:
		if int(lim) >= 1 && int(lim) <= 50 {
			cfg.DefaultLimit = int(lim)
		}
	case int:
		if lim >= 1 && lim <= 50 {
			cfg.DefaultLimit = lim
		}
	}
	if su, ok := m["searxng_url"].(string); ok && strings.TrimSpace(su) != "" {
		cfg.SearXNGURL = strings.TrimRight(strings.TrimSpace(su), "/")
	}
	return cfg
}

func (s *Service) ResolveUserMetaSearchConfig(uid string) MetaSearchConfig {
	fallbackURL := ""
	var sysPrefs map[string]any
	if s != nil && s.cfg != nil {
		snap := s.cfg.Snapshot()
		fallbackURL = snap.SearXNGURL
		sysPrefs = snap.Prefs
	}
	if s != nil && uid != "" && !strings.HasPrefix(uid, "client_") {
		if us, _, _, err := s.loadRawUserSettings(uid); err == nil && us != nil && us.Prefs != nil {
			if _, hasExplicit := us.Prefs["metasearch"]; hasExplicit {
				return ParseMetaSearchMap(us.Prefs, fallbackURL)
			}
		}
	}
	return ParseMetaSearchMap(sysPrefs, fallbackURL)
}

// MergeMetaSearchConfig overlays a validated non-nil override onto base.
func MergeMetaSearchConfig(base MetaSearchConfig, ov *MetaSearchConfig) MetaSearchConfig {
	if ov == nil {
		return base
	}
	raw := map[string]any{
		"metasearch": map[string]any{
			"enabled_engines": ov.EnabledEngines,
			"default_preset":  ov.DefaultPreset,
			"default_limit":   ov.DefaultLimit,
			"searxng_url":     ov.SearXNGURL,
			"custom_engines":  ov.CustomEngines,
			"presets":         ov.Presets,
		},
	}
	merged := ParseMetaSearchMap(raw, base.SearXNGURL)
	if len(ov.CustomEngines) == 0 && len(base.CustomEngines) > 0 {
		merged.CustomEngines = append([]MetaSearchEngineSpec(nil), base.CustomEngines...)
	}
	if len(ov.Presets) == 0 && len(base.Presets) > 0 {
		merged.Presets = append([]MetaSearchPresetSpec(nil), base.Presets...)
	}
	if len(ov.EnabledEngines) == 0 && len(base.EnabledEngines) > 0 {
		merged.EnabledEngines = append([]string(nil), base.EnabledEngines...)
	}
	if strings.TrimSpace(ov.DefaultPreset) == "" && base.DefaultPreset != "" {
		merged.DefaultPreset = base.DefaultPreset
	}
	if ov.DefaultLimit <= 0 && base.DefaultLimit > 0 {
		merged.DefaultLimit = base.DefaultLimit
	}
	return merged
}

const archivePolicyCfgKey ctxKey = "logos_auth_archive_policy"

// ArchivePolicy governs whether archived documents/books remain accessible for each subsystem.
// All four capabilities default to false so archived items remain isolated unless explicitly enabled.
type ArchivePolicy struct {
	AllowSearch    bool `json:"allow_search"`
	AllowReference bool `json:"allow_reference"`
	AllowReadEdit  bool `json:"allow_read_edit"`
	AllowTools     bool `json:"allow_tools"`
}

func WithArchivePolicy(ctx context.Context, pol ArchivePolicy) context.Context {
	return context.WithValue(ctx, archivePolicyCfgKey, pol)
}

func ArchivePolicyFromContext(ctx context.Context) (ArchivePolicy, bool) {
	if ctx == nil {
		return ArchivePolicy{}, false
	}
	v, ok := ctx.Value(archivePolicyCfgKey).(ArchivePolicy)
	return v, ok
}

func ParseArchivePolicyMap(prefs map[string]any) ArchivePolicy {
	pol := ArchivePolicy{}
	if prefs == nil {
		return pol
	}
	raw, ok := prefs["archive_policy"]
	if !ok || raw == nil {
		return pol
	}
	switch m := raw.(type) {
	case map[string]any:
		if v, ok := m["allow_search"].(bool); ok {
			pol.AllowSearch = v
		}
		if v, ok := m["allow_reference"].(bool); ok {
			pol.AllowReference = v
		}
		if v, ok := m["allow_read_edit"].(bool); ok {
			pol.AllowReadEdit = v
		}
		if v, ok := m["allow_tools"].(bool); ok {
			pol.AllowTools = v
		}
	case ArchivePolicy:
		return m
	}
	return pol
}

func (s *Service) ResolveUserArchivePolicy(uid string) ArchivePolicy {
	if s != nil && uid != "" && !strings.HasPrefix(uid, "client_") {
		if us, _, _, err := s.loadRawUserSettings(uid); err == nil && us != nil && us.Prefs != nil {
			if _, hasExplicit := us.Prefs["archive_policy"]; hasExplicit {
				return ParseArchivePolicyMap(us.Prefs)
			}
		}
	}
	if s != nil && s.cfg != nil {
		if snap := s.cfg.Snapshot(); snap.Prefs != nil {
			if _, hasExplicit := snap.Prefs["archive_policy"]; hasExplicit {
				return ParseArchivePolicyMap(snap.Prefs)
			}
		}
	}
	return ArchivePolicy{}
}

type AssistantSkill struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Command     string `json:"command"`
	Description string `json:"description"`
	Prompt      string `json:"prompt"`
	Enabled     bool   `json:"enabled"`
	UpdatedAt   string `json:"updated_at,omitempty"`
}

func ParseAssistantGlobalPrompt(prefs map[string]any) string {
	if prefs == nil {
		return ""
	}
	v, _ := prefs["assistant_global_prompt"].(string)
	return strings.TrimSpace(v)
}

func ParseAssistantSkillsMap(prefs map[string]any) []AssistantSkill {
	if prefs == nil {
		return nil
	}
	raw, ok := prefs["assistant_skills"]
	if !ok || raw == nil {
		return nil
	}
	switch v := raw.(type) {
	case []AssistantSkill:
		out := make([]AssistantSkill, len(v))
		copy(out, v)
		return out
	case []any:
		b, err := json.Marshal(v)
		if err != nil {
			return nil
		}
		var out []AssistantSkill
		if json.Unmarshal(b, &out) == nil {
			return out
		}
	}
	return nil
}

func (s *Service) ResolveUserAssistantPrompt(uid string) string {
	if s != nil && uid != "" && !strings.HasPrefix(uid, "client_") {
		if us, _, _, err := s.loadRawUserSettings(uid); err == nil && us != nil && us.Prefs != nil {
			if p := ParseAssistantGlobalPrompt(us.Prefs); p != "" {
				return p
			}
		}
	}
	if s != nil && s.cfg != nil {
		if snap := s.cfg.Snapshot(); snap.Prefs != nil {
			return ParseAssistantGlobalPrompt(snap.Prefs)
		}
	}
	return ""
}

func (s *Service) ResolveUserAssistantSkills(uid string) []AssistantSkill {
	if s != nil && uid != "" && !strings.HasPrefix(uid, "client_") {
		if us, _, _, err := s.loadRawUserSettings(uid); err == nil && us != nil && us.Prefs != nil {
			if sk := ParseAssistantSkillsMap(us.Prefs); sk != nil {
				return sk
			}
		}
	}
	if s != nil && s.cfg != nil {
		if snap := s.cfg.Snapshot(); snap.Prefs != nil {
			return ParseAssistantSkillsMap(snap.Prefs)
		}
	}
	return nil
}

type ResolvedLLM struct {
	ProfileID     string
	Provider      string
	BaseURL       string
	APIKey        string
	Model         string
	ThinkingLevel string
	DefaultPolicy string
	Temperature   float64
}

func normalizeThinkingPref(level string) string {
	switch strings.ToLower(strings.TrimSpace(level)) {
	case "off", "none", "disabled", "false", "0":
		return "off"
	case "low", "minimal":
		return "low"
	case "medium", "med":
		return "medium"
	case "high", "max":
		return "high"
	case "auto", "default":
		return "auto"
	default:
		return ""
	}
}

func cloneAnySliceMaps(raw any) []map[string]any {
	if raw == nil {
		return nil
	}
	switch typed := raw.(type) {
	case []map[string]any:
		out := make([]map[string]any, 0, len(typed))
		for _, m := range typed {
			if m == nil {
				continue
			}
			cp := make(map[string]any, len(m))
			for k, v := range m {
				cp[k] = v
			}
			out = append(out, cp)
		}
		return out
	case []any:
		out := make([]map[string]any, 0, len(typed))
		for _, it := range typed {
			m, ok := it.(map[string]any)
			if !ok || m == nil {
				continue
			}
			cp := make(map[string]any, len(m))
			for k, v := range m {
				cp[k] = v
			}
			out = append(out, cp)
		}
		return out
	default:
		return nil
	}
}

func (s *Service) sanitizeAndEncryptModelLibrary(incoming any, existingRaw any, fallbackPlainKey, fallbackBaseURL string) []map[string]any {
	existingByID := map[string]map[string]any{}
	for _, ex := range cloneAnySliceMaps(existingRaw) {
		if id, _ := ex["id"].(string); strings.TrimSpace(id) != "" {
			existingByID[strings.TrimSpace(id)] = ex
		}
	}
	list := cloneAnySliceMaps(incoming)
	out := make([]map[string]any, 0, len(list))
	for idx, item := range list {
		id, _ := item["id"].(string)
		id = strings.TrimSpace(id)
		if id == "" {
			id = "lib_" + strings.ReplaceAll(strings.TrimSpace(tz.Now().Format("20060102150405.000")), ".", "")
		}
		item["id"] = id
		if bu, _ := item["base_url"].(string); bu != "" {
			item["base_url"] = strings.TrimRight(strings.TrimSpace(bu), "/")
		}
		if tl, _ := item["thinking_level"].(string); tl != "" {
			if norm := normalizeThinkingPref(tl); norm != "" {
				item["thinking_level"] = norm
			}
		}

		prev := existingByID[id]
		encKey := ""
		if prev != nil {
			encKey, _ = prev["api_key_enc"].(string)
		}
		plain := ""
		if k, _ := item["api_key"].(string); strings.TrimSpace(k) != "" {
			plain = strings.TrimSpace(k)
		}
		clearFlag, _ := item["clear_api_key"].(bool)
		if clearFlag {
			encKey = ""
			plain = ""
			item["api_key_set"] = false
			item["api_key_masked"] = ""
		} else if plain != "" && !strings.Contains(plain, "****") {
			if sealed, err := s.encryptSecret(plain); err == nil {
				encKey = sealed
				item["api_key_set"] = true
				item["api_key_masked"] = MaskAPIKey(plain)
			}
		} else {
			decPrev := s.decryptSecret(encKey)
			if decPrev == "" && fallbackPlainKey != "" {
				baseURL, _ := item["base_url"].(string)
				wantSet, _ := item["api_key_set"].(bool)
				if wantSet || strings.Contains(plain, "****") || (idx == 0 && strings.EqualFold(strings.TrimRight(baseURL, "/"), strings.TrimRight(fallbackBaseURL, "/"))) {
					if sealed, err := s.encryptSecret(fallbackPlainKey); err == nil {
						encKey = sealed
						decPrev = fallbackPlainKey
					}
				}
			}
			item["api_key_set"] = decPrev != ""
			item["api_key_masked"] = MaskAPIKey(decPrev)
		}
		if encKey != "" {
			item["api_key_enc"] = encKey
		} else {
			delete(item, "api_key_enc")
		}
		delete(item, "api_key")
		delete(item, "clear_api_key")
		out = append(out, item)
	}
	return out
}

func SanitizePrefsForClient(prefs map[string]any) map[string]any {
	if len(prefs) == 0 {
		return map[string]any{}
	}
	out := make(map[string]any, len(prefs))
	for k, v := range prefs {
		if k == "model_library" {
			clean := cloneAnySliceMaps(v)
			for _, item := range clean {
				delete(item, "api_key")
				delete(item, "api_key_enc")
				delete(item, "clear_api_key")
			}
			out[k] = clean
		} else {
			out[k] = v
		}
	}
	return out
}

func MaskAPIKey(key string) string {
	key = strings.TrimSpace(key)
	if len(key) > 8 {
		return key[:4] + "****" + key[len(key)-4:]
	}
	if key != "" {
		return "****"
	}
	return ""
}

func (s *Service) aesKey() []byte {
	sum := sha256.Sum256(s.secret)
	return sum[:]
}

func (s *Service) EncryptSecret(plain string) (string, error) {
	return s.encryptSecret(plain)
}

func (s *Service) DecryptSecret(enc string) string {
	return s.decryptSecret(enc)
}

func (s *Service) encryptSecret(plain string) (string, error) {
	plain = strings.TrimSpace(plain)
	if plain == "" {
		return "", nil
	}
	block, err := aes.NewCipher(s.aesKey())
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, []byte(plain), nil)
	return base64.StdEncoding.EncodeToString(sealed), nil
}

func (s *Service) decryptSecret(enc string) string {
	enc = strings.TrimSpace(enc)
	if enc == "" {
		return ""
	}
	raw, err := base64.StdEncoding.DecodeString(enc)
	if err != nil {
		return ""
	}
	block, err := aes.NewCipher(s.aesKey())
	if err != nil {
		return ""
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil || len(raw) <= gcm.NonceSize() {
		return ""
	}
	plain, err := gcm.Open(nil, raw[:gcm.NonceSize()], raw[gcm.NonceSize():], nil)
	if err != nil {
		return ""
	}
	return string(plain)
}

func isRegisteredUserID(uid string) bool {
	uid = strings.TrimSpace(uid)
	return uid != "" && !strings.HasPrefix(uid, "client_")
}

func (s *Service) loadRawUserSettings(uid string) (*UserSettings, string, bool, error) {
	if !isRegisteredUserID(uid) {
		return nil, "", false, ErrUnauthorized
	}
	var us UserSettings
	var encKey, prefsRaw string
	err := s.store.DB.QueryRow(`
		SELECT user_id, llm_provider, llm_base_url, llm_api_key_enc, llm_model, temperature, default_policy, theme, prefs_json, updated_at
		FROM user_settings WHERE user_id = ?
	`, uid).Scan(
		&us.UserID, &us.LLMProvider, &us.LLMBaseURL, &encKey, &us.LLMModel,
		&us.Temperature, &us.DefaultPolicy, &us.Theme, &prefsRaw, &us.UpdatedAt,
	)
	if err == sql.ErrNoRows {
		return &UserSettings{
			UserID: uid,
			Prefs:  map[string]any{},
		}, "", false, nil
	}
	if err != nil {
		return nil, "", false, err
	}
	us.Prefs = map[string]any{}
	if prefsRaw != "" {
		_ = json.Unmarshal([]byte(prefsRaw), &us.Prefs)
	}
	decKey := s.decryptSecret(encKey)
	us.LLMAPIKeySet = decKey != ""
	us.LLMAPIKeyMasked = MaskAPIKey(decKey)
	return &us, decKey, true, nil
}

func (s *Service) GetUserSettings(uid string) (*UserSettings, error) {
	us, _, _, err := s.loadRawUserSettings(uid)
	if err != nil {
		return nil, err
	}
	us.Prefs = SanitizePrefsForClient(us.Prefs)
	return us, nil
}

func (s *Service) UpdateUserSettings(uid string, in UserSettingsUpdate) (*UserSettings, error) {
	cur, curKey, _, err := s.loadRawUserSettings(uid)
	if err != nil {
		return nil, err
	}
	if in.LLMProvider != nil {
		cur.LLMProvider = strings.TrimSpace(*in.LLMProvider)
	}
	if in.LLMBaseURL != nil {
		cur.LLMBaseURL = strings.TrimRight(strings.TrimSpace(*in.LLMBaseURL), "/")
	}
	if in.LLMModel != nil {
		cur.LLMModel = strings.TrimSpace(*in.LLMModel)
	}
	if in.Temperature != nil && *in.Temperature >= 0 && *in.Temperature <= 2 {
		cur.Temperature = *in.Temperature
	}
	if in.DefaultPolicy != nil {
		cur.DefaultPolicy = strings.TrimSpace(*in.DefaultPolicy)
	}
	if in.Theme != nil {
		th := strings.ToLower(strings.TrimSpace(*in.Theme))
		if th == "dark" || th == "light" {
			cur.Theme = th
		}
	}
	if in.Prefs != nil {
		if cur.Prefs == nil {
			cur.Prefs = map[string]any{}
		}
		for k, v := range in.Prefs {
			if v == nil {
				delete(cur.Prefs, k)
			} else if k == "model_library" {
				cur.Prefs[k] = s.sanitizeAndEncryptModelLibrary(v, cur.Prefs["model_library"], curKey, cur.LLMBaseURL)
			} else if k == "ui_visibility" {
				// Deep-merge per device profile ("desktop" vs "mobile") so saving on one device never overwrites the other.
				if incoming, ok := v.(map[string]any); ok {
					existing, _ := cur.Prefs["ui_visibility"].(map[string]any)
					merged := map[string]any{}
					for ek, ev := range existing {
						merged[ek] = ev
					}
					for devKey, devVal := range incoming {
						if devKey != "desktop" && devKey != "mobile" {
							continue
						}
						if dm, ok := devVal.(map[string]any); ok {
							prevDev, _ := merged[devKey].(map[string]any)
							nextDev := map[string]any{}
							for pk, pv := range prevDev {
								nextDev[pk] = pv
							}
							for pk, pv := range dm {
								if pv == nil {
									delete(nextDev, pk)
								} else {
									nextDev[pk] = pv
								}
							}
							merged[devKey] = nextDev
						}
					}
					cur.Prefs[k] = merged
				}
			} else {
				cur.Prefs[k] = v
			}
		}
	}

	nextKey := curKey
	if in.ClearAPIKey {
		nextKey = ""
	} else if in.LLMAPIKey != nil {
		k := strings.TrimSpace(*in.LLMAPIKey)
		if k == "" {
			nextKey = ""
		} else if !strings.Contains(k, "****") {
			nextKey = k
		}
	}

	encKey, err := s.encryptSecret(nextKey)
	if err != nil {
		return nil, err
	}
	prefsBytes, _ := json.Marshal(cur.Prefs)
	if len(prefsBytes) == 0 {
		prefsBytes = []byte("{}")
	}
	now := time.Now().UTC().Format(time.RFC3339)

	_, err = s.store.DB.Exec(`
		INSERT INTO user_settings (user_id, llm_provider, llm_base_url, llm_api_key_enc, llm_model, temperature, default_policy, theme, prefs_json, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(user_id) DO UPDATE SET
			llm_provider = excluded.llm_provider,
			llm_base_url = excluded.llm_base_url,
			llm_api_key_enc = excluded.llm_api_key_enc,
			llm_model = excluded.llm_model,
			temperature = excluded.temperature,
			default_policy = excluded.default_policy,
			theme = excluded.theme,
			prefs_json = excluded.prefs_json,
			updated_at = excluded.updated_at
	`, uid, cur.LLMProvider, cur.LLMBaseURL, encKey, cur.LLMModel, cur.Temperature, cur.DefaultPolicy, cur.Theme, string(prefsBytes), now)
	if err != nil {
		return nil, err
	}
	return s.GetUserSettings(uid)
}

func (s *Service) ResolveEffectiveLLM(uid, ovProvider, ovBaseURL, ovAPIKey, ovModel string) ResolvedLLM {
	return s.ResolveEffectiveLLMWithProfile(uid, "", ovProvider, ovBaseURL, ovAPIKey, ovModel, "")
}

func (s *Service) ResolveEffectiveLLMWithProfile(uid, ovProfileID, ovProvider, ovBaseURL, ovAPIKey, ovModel, ovThinking string) ResolvedLLM {
	snap := s.cfg.Snapshot()
	res := ResolvedLLM{
		Provider:      snap.LLMProvider,
		BaseURL:       strings.TrimRight(strings.TrimSpace(snap.LLMBaseURL), "/"),
		APIKey:        strings.TrimSpace(snap.LLMAPIKey),
		Model:         strings.TrimSpace(snap.LLMModel),
		ThinkingLevel: normalizeThinkingPref(snap.ThinkingLevel),
		DefaultPolicy: snap.DefaultPolicy,
		Temperature:   snap.Temperature,
	}

	if isRegisteredUserID(uid) {
		if us, decKey, ok, err := s.loadRawUserSettings(uid); err == nil && ok {
			if us.LLMProvider != "" {
				res.Provider = us.LLMProvider
			}
			if us.LLMBaseURL != "" {
				res.BaseURL = us.LLMBaseURL
			}
			if decKey != "" {
				res.APIKey = decKey
			}
			if us.LLMModel != "" {
				res.Model = us.LLMModel
			}
			if us.DefaultPolicy != "" {
				res.DefaultPolicy = us.DefaultPolicy
			}
			if us.Temperature > 0 {
				res.Temperature = us.Temperature
			}
			if libs := cloneAnySliceMaps(us.Prefs["model_library"]); len(libs) > 0 {
				wantID := strings.TrimSpace(ovProfileID)
				wantBase := strings.TrimRight(strings.TrimSpace(ovBaseURL), "/")
				var matched map[string]any
				if wantID != "" {
					for _, lib := range libs {
						if id, _ := lib["id"].(string); strings.TrimSpace(id) == wantID {
							matched = lib
							break
						}
					}
				} else if wantBase != "" {
					for _, lib := range libs {
						if bu, _ := lib["base_url"].(string); strings.EqualFold(strings.TrimRight(strings.TrimSpace(bu), "/"), wantBase) {
							matched = lib
							break
						}
					}
				}
				if matched == nil && wantID == "" && wantBase == "" {
					for _, lib := range libs {
						if isDef, _ := lib["is_default"].(bool); isDef {
							matched = lib
							break
						}
					}
				}
				if matched != nil {
					if pid, _ := matched["id"].(string); strings.TrimSpace(pid) != "" {
						res.ProfileID = strings.TrimSpace(pid)
					}
					if p, _ := matched["provider"].(string); strings.TrimSpace(p) != "" {
						res.Provider = strings.TrimSpace(p)
					}
					if u, _ := matched["base_url"].(string); strings.TrimRight(strings.TrimSpace(u), "/") != "" {
						res.BaseURL = strings.TrimRight(strings.TrimSpace(u), "/")
					}
					if enc, _ := matched["api_key_enc"].(string); strings.TrimSpace(enc) != "" {
						if dec := s.decryptSecret(enc); dec != "" {
							res.APIKey = dec
						}
					} else if bu, _ := matched["base_url"].(string); bu != "" && !strings.EqualFold(strings.TrimRight(strings.TrimSpace(bu), "/"), strings.TrimRight(strings.TrimSpace(us.LLMBaseURL), "/")) {
						// Do not leak another library's API key onto a distinct provider profile without a saved key.
						res.APIKey = ""
					}
					if m, _ := matched["model"].(string); strings.TrimSpace(m) != "" {
						res.Model = strings.TrimSpace(m)
					}
					if tl, _ := matched["thinking_level"].(string); normalizeThinkingPref(tl) != "" {
						res.ThinkingLevel = normalizeThinkingPref(tl)
					}
				}
			}
		}
	}

	prevBase := strings.TrimRight(strings.TrimSpace(res.BaseURL), "/")
	if pid := strings.TrimSpace(ovProfileID); pid != "" {
		res.ProfileID = pid
	}
	if p := strings.TrimSpace(ovProvider); p != "" {
		res.Provider = p
	}
	if u := strings.TrimRight(strings.TrimSpace(ovBaseURL), "/"); u != "" {
		res.BaseURL = u
	}
	if k := strings.TrimSpace(ovAPIKey); k != "" && !strings.Contains(k, "****") {
		res.APIKey = k
	} else if u := strings.TrimRight(strings.TrimSpace(ovBaseURL), "/"); u != "" && prevBase != "" && !strings.EqualFold(u, prevBase) {
		// Prevent sending another provider's saved API key to an overridden base URL!
		res.APIKey = ""
	}
	if m := strings.TrimSpace(ovModel); m != "" {
		res.Model = m
	}
	if tl := normalizeThinkingPref(ovThinking); tl != "" {
		res.ThinkingLevel = tl
	}
	return res
}

func (s *Service) GetEffectivePublicConfig(uid string) config.PublicView {
	pub := s.cfg.Public()
	if !isRegisteredUserID(uid) {
		return pub
	}
	us, decKey, exists, err := s.loadRawUserSettings(uid)
	if err != nil || !exists {
		return pub
	}
	pub.UserSynced = true
	if us.LLMProvider != "" {
		pub.LLMProvider = us.LLMProvider
	}
	if us.LLMBaseURL != "" {
		pub.LLMBaseURL = us.LLMBaseURL
	}
	if decKey != "" {
		pub.LLMAPIKeySet = true
		pub.LLMAPIKeyMasked = MaskAPIKey(decKey)
	}
	if us.LLMModel != "" {
		pub.LLMModel = us.LLMModel
	}
	if us.Temperature > 0 {
		pub.Temperature = us.Temperature
	}
	if us.DefaultPolicy != "" {
		pub.DefaultPolicy = us.DefaultPolicy
	}
	if us.Theme != "" {
		pub.Theme = us.Theme
	}
	if len(us.Prefs) > 0 {
		pub.Prefs = SanitizePrefsForClient(us.Prefs)
	}
	return pub
}
