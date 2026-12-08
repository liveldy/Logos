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

// WorkbenchToolsConfig tracks user-selectable optional workbench modules.
// Core tools (doc_convert, diagram_render, meta_search) are always enabled;
// quiz, teaching, and collab default to false unless explicitly enabled.
type WorkbenchToolsConfig struct {
	Quiz     bool `json:"quiz"`
	Memory   bool `json:"memory"`
	Teaching bool `json:"teaching"`
	Collab   bool `json:"collab"`
}

func ParseWorkbenchToolsMap(prefs map[string]any) WorkbenchToolsConfig {
	cfg := WorkbenchToolsConfig{}
	if prefs == nil {
		return cfg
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
		if v, ok := m["teaching"].(bool); ok {
			cfg.Teaching = v
		}
		if v, ok := m["collab"].(bool); ok {
			cfg.Collab = v
		}
	case WorkbenchToolsConfig:
		return m
	}
	return cfg
}

func (s *Service) ResolveUserWorkbenchTools(uid string) WorkbenchToolsConfig {
	if s != nil && uid != "" && !strings.HasPrefix(uid, "client_") {
		if us, _, _, err := s.loadRawUserSettings(uid); err == nil && us != nil && us.Prefs != nil {
			if _, hasExplicit := us.Prefs["workbench_tools"]; hasExplicit {
				return ParseWorkbenchToolsMap(us.Prefs)
			}
		}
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

type MetaSearchConfig struct {
	EnabledEngines []string `json:"enabled_engines"`
	DefaultPreset  string   `json:"default_preset"`
	DefaultLimit   int      `json:"default_limit"`
	SearXNGURL     string   `json:"searxng_url"`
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
	validSet := make(map[string]bool, len(AllMetaSearchEngines))
	for _, e := range AllMetaSearchEngines {
		validSet[e] = true
	}
	if arr, ok := m["enabled_engines"].([]any); ok {
		var picked []string
		seen := map[string]bool{}
		for _, item := range arr {
			if s, ok := item.(string); ok {
				norm := strings.ToLower(strings.TrimSpace(s))
				if validSet[norm] && !seen[norm] {
					seen[norm] = true
					picked = append(picked, norm)
				}
			}
		}
		if len(picked) > 0 {
			cfg.EnabledEngines = picked
		}
	}
	if p, ok := m["default_preset"].(string); ok {
		lp := strings.ToLower(strings.TrimSpace(p))
		if lp == "all" || lp == "web" || lp == "academic" || lp == "code" {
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
		},
	}
	merged := ParseMetaSearchMap(raw, base.SearXNGURL)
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
	Provider      string
	BaseURL       string
	APIKey        string
	Model         string
	DefaultPolicy string
	Temperature   float64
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
	snap := s.cfg.Snapshot()
	res := ResolvedLLM{
		Provider:      snap.LLMProvider,
		BaseURL:       strings.TrimRight(strings.TrimSpace(snap.LLMBaseURL), "/"),
		APIKey:        strings.TrimSpace(snap.LLMAPIKey),
		Model:         strings.TrimSpace(snap.LLMModel),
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
		}
	}

	if p := strings.TrimSpace(ovProvider); p != "" {
		res.Provider = p
	}
	if u := strings.TrimRight(strings.TrimSpace(ovBaseURL), "/"); u != "" {
		res.BaseURL = u
	}
	if k := strings.TrimSpace(ovAPIKey); k != "" && !strings.Contains(k, "****") {
		res.APIKey = k
	}
	if m := strings.TrimSpace(ovModel); m != "" {
		res.Model = m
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
		pub.Prefs = us.Prefs
	}
	return pub
}
