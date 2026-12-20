package runtimecfg

import (
	"encoding/json"
	"strings"
	"sync"
	"time"

	"logos-server/internal/db"
)

const (
	MetaKeyAssistantAgent = "runtime_cfg_agent_assistant"
	MetaKeyTeachingAgent  = "runtime_cfg_agent_teaching"
	MetaKeyAppInternal    = "runtime_cfg_app_internal"
	MetaKeyOfficialAI     = "runtime_cfg_official_ai"
)

// OfficialAIConfig holds the Holos-managed server-side official AI provider & daily 1x quota definition.
type OfficialAIConfig struct {
	Enabled         bool     `json:"enabled"`
	Provider        string   `json:"provider"`
	BaseURL         string   `json:"base_url"`
	APIKeyEnc       string   `json:"api_key_enc,omitempty"`
	Models          []string `json:"models"`
	DefaultModel    string   `json:"default_model"`
	ThinkingLevel   string   `json:"thinking_level"`
	BaseDailyTokens int64    `json:"base_daily_tokens"` // 1x quota unit (default 10000 tokens/day)
	UpdatedAt       string   `json:"updated_at,omitempty"`
	UpdatedBy       string   `json:"updated_by,omitempty"`
}

func DefaultOfficialAIConfig() OfficialAIConfig {
	return OfficialAIConfig{
		Enabled:         false,
		Provider:        "openai",
		BaseURL:         "",
		Models:          []string{},
		DefaultModel:    "",
		ThinkingLevel:   "auto",
		BaseDailyTokens: 10000,
	}
}

// AssistantAgentConfig governs how the main Logos AI Assistant operates and uses configured tools.
type AssistantAgentConfig struct {
	SystemPromptOverride  string   `json:"system_prompt_override"`
	ToolUsageGuide        string   `json:"tool_usage_guide"`
	MaxAgentRounds        int      `json:"max_agent_rounds"`
	CompactBudgetChars    int      `json:"compact_budget_chars"`
	EnablePromptCacheKey  bool     `json:"enable_prompt_cache_key"`
	DefaultTemperature    *float64 `json:"default_temperature,omitempty"`
	DisabledTools         []string `json:"disabled_tools"`
	UpdatedAt             string   `json:"updated_at,omitempty"`
	UpdatedBy             string   `json:"updated_by,omitempty"`
}

// TeachingAgentConfig governs the Teaching Studio Coordinator Agent and Lesson Sub-Agents.
type TeachingAgentConfig struct {
	CoordinatorPrompt     string `json:"coordinator_prompt"`
	SubAgentPrompt        string `json:"subagent_prompt"`
	CoordinatorSyncPrompt string `json:"coordinator_sync_prompt"`
	MaxRounds             int    `json:"max_rounds"`
	SyncMaxRounds         int    `json:"sync_max_rounds"`
	AutoSyncOnReport      bool   `json:"auto_sync_on_report"`
	AutoSyncOnHandoff     bool   `json:"auto_sync_on_handoff"`
	UpdatedAt             string `json:"updated_at,omitempty"`
	UpdatedBy             string `json:"updated_by,omitempty"`
}

// AppInternalConfig holds tunable internal server behavior exposed through Holos admin callbacks.
type AppInternalConfig struct {
	InlineDocRefLimit    int    `json:"inline_doc_ref_limit"`
	InlineShareDocLimit  int    `json:"inline_share_doc_limit"`
	DocConvertLLMChars   int    `json:"doc_convert_llm_chars"`
	AdminShareAutoApprove bool  `json:"admin_share_auto_approve"`
	OfficialDocsNotice   string `json:"official_docs_notice"`
	UpdatedAt            string `json:"updated_at,omitempty"`
	UpdatedBy            string `json:"updated_by,omitempty"`
}

func DefaultAssistantAgentConfig() AssistantAgentConfig {
	return AssistantAgentConfig{
		SystemPromptOverride: "",
		ToolUsageGuide:       "",
		MaxAgentRounds:       64,
		CompactBudgetChars:   140000,
		EnablePromptCacheKey: true,
		DisabledTools:        []string{},
	}
}

func DefaultTeachingAgentConfig() TeachingAgentConfig {
	return TeachingAgentConfig{
		CoordinatorPrompt:     "",
		SubAgentPrompt:        "",
		CoordinatorSyncPrompt: "",
		MaxRounds:             18,
		SyncMaxRounds:         6,
		AutoSyncOnReport:      true,
		AutoSyncOnHandoff:     true,
	}
}

func DefaultAppInternalConfig() AppInternalConfig {
	return AppInternalConfig{
		InlineDocRefLimit:     28000,
		InlineShareDocLimit:   28000,
		DocConvertLLMChars:    24000,
		AdminShareAutoApprove: true,
		OfficialDocsNotice:    "",
	}
}

type Manager struct {
	store    *db.Store
	mu       sync.RWMutex
	asst     AssistantAgentConfig
	teach    TeachingAgentConfig
	app      AppInternalConfig
	official OfficialAIConfig
}

func NewManager(store *db.Store) *Manager {
	m := &Manager{
		store:    store,
		asst:     DefaultAssistantAgentConfig(),
		teach:    DefaultTeachingAgentConfig(),
		app:      DefaultAppInternalConfig(),
		official: DefaultOfficialAIConfig(),
	}
	m.Reload()
	return m
}

func (m *Manager) Reload() {
	if m == nil || m.store == nil || m.store.DB == nil {
		return
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.loadJSONLocked(MetaKeyAssistantAgent, &m.asst)
	normalizeAssistantCfg(&m.asst)
	m.loadJSONLocked(MetaKeyTeachingAgent, &m.teach)
	normalizeTeachingCfg(&m.teach)
	m.loadJSONLocked(MetaKeyAppInternal, &m.app)
	normalizeAppInternalCfg(&m.app)
	m.loadJSONLocked(MetaKeyOfficialAI, &m.official)
	normalizeOfficialAICfg(&m.official)
}

func normalizeOfficialAICfg(c *OfficialAIConfig) {
	c.Provider = strings.ToLower(strings.TrimSpace(c.Provider))
	if c.Provider == "" {
		c.Provider = "openai"
	}
	c.BaseURL = strings.TrimRight(strings.TrimSpace(c.BaseURL), "/")
	c.DefaultModel = strings.TrimSpace(c.DefaultModel)
	c.ThinkingLevel = strings.ToLower(strings.TrimSpace(c.ThinkingLevel))
	if c.ThinkingLevel == "" {
		c.ThinkingLevel = "auto"
	}
	if c.BaseDailyTokens < 100 {
		c.BaseDailyTokens = 10000
	} else if c.BaseDailyTokens > 10000000 {
		c.BaseDailyTokens = 10000000
	}
	clean := make([]string, 0, len(c.Models))
	seen := map[string]bool{}
	for _, mdl := range c.Models {
		mdl = strings.TrimSpace(mdl)
		if mdl != "" && !seen[mdl] {
			seen[mdl] = true
			clean = append(clean, mdl)
		}
	}
	if c.DefaultModel != "" && !seen[c.DefaultModel] {
		clean = append([]string{c.DefaultModel}, clean...)
	}
	if c.DefaultModel == "" && len(clean) > 0 {
		c.DefaultModel = clean[0]
	}
	c.Models = clean
}

func (m *Manager) OfficialAI() OfficialAIConfig {
	if m == nil {
		return DefaultOfficialAIConfig()
	}
	m.mu.RLock()
	cp := m.official
	if cp.Models != nil {
		cp.Models = append([]string(nil), cp.Models...)
	}
	m.mu.RUnlock()
	return cp
}

func (m *Manager) SetOfficialAI(cfg OfficialAIConfig, actor string) (OfficialAIConfig, error) {
	normalizeOfficialAICfg(&cfg)
	cfg.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	cfg.UpdatedBy = strings.TrimSpace(actor)
	if err := m.saveJSON(MetaKeyOfficialAI, cfg); err != nil {
		return cfg, err
	}
	m.mu.Lock()
	m.official = cfg
	m.mu.Unlock()
	return cfg, nil
}

func (m *Manager) loadJSONLocked(key string, dst any) {
	var raw string
	if err := m.store.DB.QueryRow(`SELECT value FROM meta WHERE key = ?`, key).Scan(&raw); err != nil || strings.TrimSpace(raw) == "" {
		return
	}
	_ = json.Unmarshal([]byte(raw), dst)
}

func (m *Manager) saveJSON(key string, v any) error {
	if m == nil || m.store == nil || m.store.DB == nil {
		return nil
	}
	raw, err := json.Marshal(v)
	if err != nil {
		return err
	}
	_, err = m.store.DB.Exec(`
		INSERT INTO meta (key, value) VALUES (?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value
	`, key, string(raw))
	return err
}

func normalizeAssistantCfg(c *AssistantAgentConfig) {
	if c.MaxAgentRounds < 4 {
		c.MaxAgentRounds = 64
	} else if c.MaxAgentRounds > 96 {
		c.MaxAgentRounds = 96
	}
	if c.CompactBudgetChars < 20000 {
		c.CompactBudgetChars = 140000
	} else if c.CompactBudgetChars > 600000 {
		c.CompactBudgetChars = 600000
	}
	clean := make([]string, 0, len(c.DisabledTools))
	seen := map[string]bool{}
	for _, id := range c.DisabledTools {
		id = strings.TrimSpace(id)
		if id != "" && !seen[id] {
			seen[id] = true
			clean = append(clean, id)
		}
	}
	c.DisabledTools = clean
}

func normalizeTeachingCfg(c *TeachingAgentConfig) {
	if c.MaxRounds < 2 {
		c.MaxRounds = 18
	} else if c.MaxRounds > 48 {
		c.MaxRounds = 48
	}
	if c.SyncMaxRounds < 1 {
		c.SyncMaxRounds = 6
	} else if c.SyncMaxRounds > 24 {
		c.SyncMaxRounds = 24
	}
}

func normalizeAppInternalCfg(c *AppInternalConfig) {
	if c.InlineDocRefLimit < 2000 {
		c.InlineDocRefLimit = 28000
	} else if c.InlineDocRefLimit > 120000 {
		c.InlineDocRefLimit = 120000
	}
	if c.InlineShareDocLimit < 2000 {
		c.InlineShareDocLimit = 28000
	} else if c.InlineShareDocLimit > 120000 {
		c.InlineShareDocLimit = 120000
	}
	if c.DocConvertLLMChars < 2000 {
		c.DocConvertLLMChars = 24000
	} else if c.DocConvertLLMChars > 120000 {
		c.DocConvertLLMChars = 120000
	}
}

func (m *Manager) Assistant() AssistantAgentConfig {
	if m == nil {
		return DefaultAssistantAgentConfig()
	}
	m.mu.RLock()
	cp := m.asst
	if cp.DisabledTools != nil {
		cp.DisabledTools = append([]string(nil), cp.DisabledTools...)
	}
	m.mu.RUnlock()
	return cp
}

func (m *Manager) SetAssistant(cfg AssistantAgentConfig, actor string) (AssistantAgentConfig, error) {
	normalizeAssistantCfg(&cfg)
	cfg.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	cfg.UpdatedBy = strings.TrimSpace(actor)
	if err := m.saveJSON(MetaKeyAssistantAgent, cfg); err != nil {
		return cfg, err
	}
	m.mu.Lock()
	m.asst = cfg
	m.mu.Unlock()
	return cfg, nil
}

func (m *Manager) Teaching() TeachingAgentConfig {
	if m == nil {
		return DefaultTeachingAgentConfig()
	}
	m.mu.RLock()
	cp := m.teach
	m.mu.RUnlock()
	return cp
}

func (m *Manager) SetTeaching(cfg TeachingAgentConfig, actor string) (TeachingAgentConfig, error) {
	normalizeTeachingCfg(&cfg)
	cfg.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	cfg.UpdatedBy = strings.TrimSpace(actor)
	if err := m.saveJSON(MetaKeyTeachingAgent, cfg); err != nil {
		return cfg, err
	}
	m.mu.Lock()
	m.teach = cfg
	m.mu.Unlock()
	return cfg, nil
}

func (m *Manager) AppInternal() AppInternalConfig {
	if m == nil {
		return DefaultAppInternalConfig()
	}
	m.mu.RLock()
	cp := m.app
	m.mu.RUnlock()
	return cp
}

func (m *Manager) SetAppInternal(cfg AppInternalConfig, actor string) (AppInternalConfig, error) {
	normalizeAppInternalCfg(&cfg)
	cfg.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	cfg.UpdatedBy = strings.TrimSpace(actor)
	if err := m.saveJSON(MetaKeyAppInternal, cfg); err != nil {
		return cfg, err
	}
	m.mu.Lock()
	m.app = cfg
	m.mu.Unlock()
	return cfg, nil
}
