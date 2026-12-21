package config

import (
	"encoding/json"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
)

// PermissionPolicy controls how AI assistant knowledge-base mutations are gated.
type PermissionPolicy string

const (
	// PolicyAskAlways requires explicit user approval for every create, update, and delete.
	PolicyAskAlways PermissionPolicy = "ask_always"
	// PolicyAskModify requires user approval for update/delete, allowing new docs with notice.
	PolicyAskModify PermissionPolicy = "ask_modify"
	// PolicySessionAuto lets the user explicitly trust a specific session.
	PolicySessionAuto PermissionPolicy = "session_auto"
)

type Config struct {
	mu sync.RWMutex

	Host           string `json:"host"`
	Port           int    `json:"port"`
	DataDir        string `json:"data_dir"`
	VaultDir          string `json:"vault_dir"`
	UploadsDir        string `json:"uploads_dir"`
	ArtifactsDir      string `json:"artifacts_dir"`
	SharesDir         string `json:"shares_dir"`
	WorkerPort        int    `json:"worker_port"`
	PythonExe         string `json:"python_exe"`
	WorkerScript      string `json:"worker_script"`
	TypstExe          string `json:"typst_exe"`
	LatexBinDir       string `json:"latex_bin_dir"`
	SearXNGURL        string `json:"searxng_url"`
	DefaultPolicy     string `json:"default_policy"`
	CloudMode         bool   `json:"cloud_mode"`
	SMTPAddr          string `json:"smtp_addr"`
	SMTPFrom          string `json:"smtp_from"`
	DownloadsDir      string `json:"downloads_dir"`
	ToolboxDir        string `json:"toolbox_dir,omitempty"`
	PublicURL         string `json:"public_url,omitempty"`
	HolosBaseURL      string `json:"holos_base_url,omitempty"`
	HolosClientID     string `json:"holos_client_id,omitempty"`
	HolosClientSecret string `json:"-"`
	HolosMonitorHost  string `json:"holos_monitor_host,omitempty"`
	HolosMonitorPort  int    `json:"holos_monitor_port,omitempty"`
	HolosCallbackURL  string `json:"holos_callback_url,omitempty"`
	HolosCallbackTok  string `json:"-"`
	ShareAPIToken     string `json:"-"`

	// Alibaba Cloud OSS (env-only; NEVER persisted to logos.config.json or returned in Public())
	OSSAccessKeyID     string `json:"-"`
	OSSAccessKeySecret string `json:"-"`
	OSSBucket          string `json:"-"`
	OSSRegion          string `json:"-"`
	OSSEndpoint        string `json:"-"`
	OSSPrefix          string `json:"-"`

	// LLM configuration (OpenAI-compatible: DeepSeek, OpenAI, Gemini Compat, Ollama, Qwen, etc.)
	LLMProvider   string         `json:"llm_provider"`
	LLMBaseURL    string         `json:"llm_base_url"`
	LLMAPIKey     string         `json:"llm_api_key"`
	LLMModel      string         `json:"llm_model"`
	ThinkingLevel string         `json:"thinking_level,omitempty"`
	Temperature   float64        `json:"temperature"`
	Theme       string         `json:"theme,omitempty"`
	Prefs       map[string]any `json:"prefs,omitempty"`

	// Concurrency limits
	MaxConcurrentOCR    int `json:"max_concurrent_ocr"`
	MaxConcurrentSearch int `json:"max_concurrent_search"`
	MaxConcurrentAI     int `json:"max_concurrent_ai"`

	configFile string
}

func Load(baseDir string) (*Config, error) {
	if baseDir == "" {
		if cwd, err := os.Getwd(); err == nil {
			baseDir = cwd
		}
	}

	dataDir := envOr("LOGOS_DATA_DIR", filepath.Join(baseDir, "data"))
	cfgFile := filepath.Join(dataDir, "logos.config.json")

	cfg := &Config{
		Host:                envOr("LOGOS_HOST", "0.0.0.0"),
		Port:                envInt("LOGOS_PORT", 4006),
		DataDir:             dataDir,
		VaultDir:            filepath.Join(dataDir, "vault"),
		UploadsDir:          filepath.Join(dataDir, "uploads"),
		ArtifactsDir:        filepath.Join(dataDir, "artifacts"),
		SharesDir:           filepath.Join(dataDir, "shares"),
		WorkerPort:          envInt("LOGOS_WORKER_PORT", 8781),
		SearXNGURL:          envOr("LOGOS_SEARXNG_URL", "http://127.0.0.1:8888"),
		DefaultPolicy:       string(PolicyAskAlways),
		CloudMode:           envBool("LOGOS_CLOUD_MODE", false),
		SMTPAddr:            envOr("LOGOS_SMTP_ADDR", ""),
		SMTPFrom:            envOr("LOGOS_SMTP_FROM", ""),
		DownloadsDir:        envOr("LOGOS_DOWNLOADS_DIR", filepath.Join(baseDir, "dist")),
		ToolboxDir:          envOr("LOGOS_TOOLBOX_DIR", filepath.Join(baseDir, "toolbox-plugins")),
		PublicURL:           envOr("LOGOS_PUBLIC_URL", "https://logos.lmliheng.work"),
		HolosBaseURL:        strings.TrimRight(envOr("HOLOS_BASE_URL", "https://holos.lmliheng.work"), "/"),
		HolosClientID:       envOr("HOLOS_CLIENT_ID", ""),
		HolosClientSecret:   envOr("HOLOS_CLIENT_SECRET", ""),
		HolosMonitorHost:    envOr("HOLOS_MONITOR_HOST", "127.0.0.1"),
		HolosMonitorPort:    envInt("HOLOS_MONITOR_PORT", 0),
		HolosCallbackURL:    strings.TrimRight(envOr("HOLOS_CALLBACK_URL", ""), "/"),
		HolosCallbackTok:    strings.TrimSpace(envOr("HOLOS_CALLBACK_TOKEN", "")),
		ShareAPIToken:       strings.TrimSpace(envOr("LOGOS_SHARE_API_TOKEN", "")),
		OSSAccessKeyID:      strings.TrimSpace(envOr("LOGOS_OSS_ACCESS_KEY_ID", "")),
		OSSAccessKeySecret:  strings.TrimSpace(envOr("LOGOS_OSS_ACCESS_KEY_SECRET", "")),
		OSSBucket:           strings.TrimSpace(envOr("LOGOS_OSS_BUCKET", "")),
		OSSRegion:           strings.TrimSpace(envOr("LOGOS_OSS_REGION", "")),
		OSSEndpoint:         strings.TrimRight(strings.TrimSpace(envOr("LOGOS_OSS_ENDPOINT", "")), "/"),
		OSSPrefix:           strings.Trim(strings.TrimSpace(envOr("LOGOS_OSS_PREFIX", "logos")), "/"),
		LLMProvider:         envOr("LOGOS_LLM_PROVIDER", "deepseek"),
		LLMBaseURL:          envOr("LOGOS_OPENAI_BASE_URL", "https://api.deepseek.com/v1"),
		LLMAPIKey:           envOr("LOGOS_OPENAI_API_KEY", ""),
		LLMModel:            envOr("LOGOS_MODEL", "deepseek-chat"),
		Temperature:         0.3,
		MaxConcurrentOCR:    4,
		MaxConcurrentSearch: 8,
		MaxConcurrentAI:     8,
		configFile:          cfgFile,
	}

	if raw, err := os.ReadFile(cfgFile); err == nil {
		_ = json.Unmarshal(raw, cfg)
	}

	// Explicit environment variables always take precedence over persisted logos.config.json
	if v := os.Getenv("LOGOS_HOST"); v != "" {
		cfg.Host = v
	}
	if os.Getenv("LOGOS_PORT") != "" {
		cfg.Port = envInt("LOGOS_PORT", cfg.Port)
	}
	if os.Getenv("LOGOS_CLOUD_MODE") != "" {
		cfg.CloudMode = envBool("LOGOS_CLOUD_MODE", cfg.CloudMode)
	}
	if v := os.Getenv("LOGOS_DOWNLOADS_DIR"); v != "" {
		cfg.DownloadsDir = v
	}
	if v := os.Getenv("LOGOS_TOOLBOX_DIR"); v != "" {
		cfg.ToolboxDir = v
	}
	if v := os.Getenv("LOGOS_PUBLIC_URL"); v != "" {
		cfg.PublicURL = strings.TrimRight(strings.TrimSpace(v), "/")
	}
	if cfg.PublicURL == "" {
		cfg.PublicURL = "https://logos.lmliheng.work"
	}
	if v := os.Getenv("HOLOS_BASE_URL"); v != "" {
		cfg.HolosBaseURL = strings.TrimRight(strings.TrimSpace(v), "/")
	}
	if cfg.HolosBaseURL == "" {
		cfg.HolosBaseURL = "https://holos.lmliheng.work"
	}
	if v := os.Getenv("HOLOS_CLIENT_ID"); v != "" {
		cfg.HolosClientID = strings.TrimSpace(v)
	}
	if v := os.Getenv("HOLOS_CLIENT_SECRET"); v != "" {
		cfg.HolosClientSecret = strings.TrimSpace(v)
	}
	if v := os.Getenv("HOLOS_MONITOR_HOST"); v != "" {
		cfg.HolosMonitorHost = strings.TrimSpace(v)
	}
	if cfg.HolosMonitorHost == "" {
		cfg.HolosMonitorHost = "127.0.0.1"
	}
	if os.Getenv("HOLOS_MONITOR_PORT") != "" {
		cfg.HolosMonitorPort = envInt("HOLOS_MONITOR_PORT", cfg.Port)
	}
	if v := os.Getenv("HOLOS_CALLBACK_URL"); v != "" {
		cfg.HolosCallbackURL = strings.TrimRight(strings.TrimSpace(v), "/")
	}
	if v := os.Getenv("HOLOS_CALLBACK_TOKEN"); v != "" {
		cfg.HolosCallbackTok = strings.TrimSpace(v)
	}
	if v := os.Getenv("LOGOS_SHARE_API_TOKEN"); v != "" {
		cfg.ShareAPIToken = strings.TrimSpace(v)
	}
	if v := os.Getenv("LOGOS_OSS_ACCESS_KEY_ID"); v != "" {
		cfg.OSSAccessKeyID = strings.TrimSpace(v)
	}
	if v := os.Getenv("LOGOS_OSS_ACCESS_KEY_SECRET"); v != "" {
		cfg.OSSAccessKeySecret = strings.TrimSpace(v)
	}
	if v := os.Getenv("LOGOS_OSS_BUCKET"); v != "" {
		cfg.OSSBucket = strings.TrimSpace(v)
	}
	if v := os.Getenv("LOGOS_OSS_REGION"); v != "" {
		cfg.OSSRegion = strings.TrimSpace(v)
	}
	if v := os.Getenv("LOGOS_OSS_ENDPOINT"); v != "" {
		cfg.OSSEndpoint = strings.TrimRight(strings.TrimSpace(v), "/")
	}
	if v := os.Getenv("LOGOS_OSS_PREFIX"); v != "" {
		cfg.OSSPrefix = strings.Trim(strings.TrimSpace(v), "/")
	}
	if cfg.OSSPrefix == "" {
		cfg.OSSPrefix = "logos"
	}
	if cfg.SharesDir == "" {
		cfg.SharesDir = filepath.Join(cfg.DataDir, "shares")
	}

	// Always ensure directories exist
	for _, d := range []string{cfg.DataDir, cfg.VaultDir, cfg.UploadsDir, cfg.ArtifactsDir, cfg.SharesDir} {
		_ = os.MkdirAll(d, 0o755)
	}

	cfg.detectTools(baseDir)
	_ = cfg.Save()
	return cfg, nil
}

func (c *Config) detectTools(baseDir string) {
	exeDir := ""
	if exe, err := os.Executable(); err == nil {
		exeDir = filepath.Dir(exe)
	}

	roots := []string{baseDir, filepath.Dir(baseDir), exeDir, filepath.Dir(exeDir)}

	if c.ToolboxDir == "" || !fileExists(c.ToolboxDir) {
		for _, r := range roots {
			if r == "" {
				continue
			}
			for _, rel := range []string{
				"toolbox-plugins",
				filepath.Join("web", "dist-toolbox"),
			} {
				cand := filepath.Join(r, rel)
				if st, err := os.Stat(cand); err == nil && st.IsDir() {
					c.ToolboxDir = cand
					break
				}
			}
			if c.ToolboxDir != "" && fileExists(c.ToolboxDir) {
				break
			}
		}
	}

	if c.PythonExe == "" || !fileExists(c.PythonExe) || !strings.Contains(filepath.ToSlash(c.PythonExe), "/.venv/") {
		venvPython := ""
		for _, r := range roots {
			if r == "" {
				continue
			}
			for _, rel := range []string{
				filepath.Join("worker", ".venv", "Scripts", "python.exe"),
				filepath.Join("worker", ".venv", "bin", "python"),
			} {
				cand := filepath.Join(r, rel)
				if fileExists(cand) {
					venvPython = cand
					break
				}
			}
			if venvPython != "" {
				break
			}
		}
		if venvPython != "" {
			c.PythonExe = venvPython
		} else if c.PythonExe == "" || !fileExists(c.PythonExe) {
			if p, err := exec.LookPath("python"); err == nil {
				c.PythonExe = p
			}
		}
	}

	if c.WorkerScript == "" || !fileExists(c.WorkerScript) {
		for _, r := range roots {
			if r == "" {
				continue
			}
			cand := filepath.Join(r, "worker", "worker_app.py")
			if fileExists(cand) {
				c.WorkerScript = cand
				break
			}
		}
	}

	if c.TypstExe == "" || !fileExists(c.TypstExe) {
		for _, r := range roots {
			if r == "" {
				continue
			}
			cand := filepath.Join(r, "tools", "bin", "typst.exe")
			if fileExists(cand) {
				c.TypstExe = cand
				break
			}
		}
		if c.TypstExe == "" {
			if p, err := exec.LookPath("typst"); err == nil {
				c.TypstExe = p
			}
		}
	}

	if c.LatexBinDir == "" || !fileExists(filepath.Join(c.LatexBinDir, "dvisvgm.exe")) {
		if p, err := exec.LookPath("dvisvgm"); err == nil {
			c.LatexBinDir = filepath.Dir(p)
		} else {
			for _, cand := range []string{
				`D:\texlive\2025\bin\windows`,
				`D:\texlive\2024\bin\windows`,
				`C:\texlive\2025\bin\windows`,
				`C:\texlive\2024\bin\windows`,
			} {
				if fileExists(filepath.Join(cand, "dvisvgm.exe")) {
					c.LatexBinDir = cand
					break
				}
			}
		}
	}
}

func (c *Config) Save() error {
	c.mu.RLock()
	data, err := json.MarshalIndent(c, "", "  ")
	target := c.configFile
	c.mu.RUnlock()
	if err != nil {
		return err
	}
	return os.WriteFile(target, data, 0o600)
}

type PublicView struct {
	Host                string   `json:"host"`
	Port                int      `json:"port"`
	SearXNGURL          string   `json:"searxng_url"`
	DefaultPolicy       string   `json:"default_policy"`
	LLMProvider         string   `json:"llm_provider"`
	LLMBaseURL          string   `json:"llm_base_url"`
	LLMAPIKeySet        bool     `json:"llm_api_key_set"`
	LLMAPIKeyMasked     string   `json:"llm_api_key_masked"`
	LLMModel            string   `json:"llm_model"`
	ThinkingLevel       string   `json:"thinking_level,omitempty"`
	Temperature         float64  `json:"temperature"`
	HasPythonWorker     bool     `json:"has_python_worker"`
	HasTypst            bool     `json:"has_typst"`
	HasLatex            bool     `json:"has_latex"`
	LANURLs             []string `json:"lan_urls"`
	MaxConcurrentOCR    int      `json:"max_concurrent_ocr"`
	MaxConcurrentSearch int      `json:"max_concurrent_search"`
	MaxConcurrentAI     int      `json:"max_concurrent_ai"`
	CloudMode           bool           `json:"cloud_mode"`
	SMTPConfigured      bool           `json:"smtp_configured"`
	UserSynced          bool           `json:"user_synced,omitempty"`
	Theme               string         `json:"theme,omitempty"`
	Prefs               map[string]any `json:"prefs,omitempty"`
}

func (c *Config) Public() PublicView {
	c.mu.RLock()
	defer c.mu.RUnlock()
	masked := ""
	if len(c.LLMAPIKey) > 8 {
		masked = c.LLMAPIKey[:4] + "****" + c.LLMAPIKey[len(c.LLMAPIKey)-4:]
	} else if c.LLMAPIKey != "" {
		masked = "****"
	}
	return PublicView{
		Host:                c.Host,
		Port:                c.Port,
		SearXNGURL:          c.SearXNGURL,
		DefaultPolicy:       c.DefaultPolicy,
		LLMProvider:         c.LLMProvider,
		LLMBaseURL:          c.LLMBaseURL,
		LLMAPIKeySet:        c.LLMAPIKey != "",
		LLMAPIKeyMasked:     masked,
		LLMModel:            c.LLMModel,
		ThinkingLevel:       c.ThinkingLevel,
		Temperature:         c.Temperature,
		HasPythonWorker:     fileExists(c.PythonExe) && fileExists(c.WorkerScript),
		HasTypst:            false,
		HasLatex:            false,
		LANURLs:             LocalLANURLs(c.Port),
		MaxConcurrentOCR:    c.MaxConcurrentOCR,
		MaxConcurrentSearch: c.MaxConcurrentSearch,
		MaxConcurrentAI:     c.MaxConcurrentAI,
		CloudMode:           c.CloudMode,
		SMTPConfigured:      c.SMTPAddr != "",
		Theme:               c.Theme,
		Prefs:               c.Prefs,
	}
}

type UpdatePayload struct {
	SearXNGURL    *string        `json:"searxng_url"`
	DefaultPolicy *string        `json:"default_policy"`
	LLMProvider   *string        `json:"llm_provider"`
	LLMBaseURL    *string        `json:"llm_base_url"`
	LLMAPIKey     *string        `json:"llm_api_key"`
	LLMModel      *string        `json:"llm_model"`
	ThinkingLevel *string        `json:"thinking_level"`
	Temperature   *float64       `json:"temperature"`
	Theme         *string        `json:"theme"`
	Prefs         map[string]any `json:"prefs"`
}

func (c *Config) Update(u UpdatePayload) error {
	c.mu.Lock()
	if u.SearXNGURL != nil {
		c.SearXNGURL = strings.TrimRight(strings.TrimSpace(*u.SearXNGURL), "/")
	}
	if u.DefaultPolicy != nil {
		c.DefaultPolicy = *u.DefaultPolicy
	}
	if u.LLMProvider != nil {
		c.LLMProvider = strings.TrimSpace(*u.LLMProvider)
	}
	if u.LLMBaseURL != nil {
		c.LLMBaseURL = strings.TrimRight(strings.TrimSpace(*u.LLMBaseURL), "/")
	}
	if u.LLMAPIKey != nil && !strings.Contains(*u.LLMAPIKey, "****") {
		c.LLMAPIKey = strings.TrimSpace(*u.LLMAPIKey)
	}
	if u.LLMModel != nil {
		c.LLMModel = strings.TrimSpace(*u.LLMModel)
	}
	if u.ThinkingLevel != nil {
		c.ThinkingLevel = strings.ToLower(strings.TrimSpace(*u.ThinkingLevel))
	}
	if u.Temperature != nil {
		c.Temperature = *u.Temperature
	}
	if u.Theme != nil {
		th := strings.ToLower(strings.TrimSpace(*u.Theme))
		if th == "dark" || th == "light" {
			c.Theme = th
		}
	}
	if u.Prefs != nil {
		if c.Prefs == nil {
			c.Prefs = map[string]any{}
		}
		for k, v := range u.Prefs {
			if v == nil {
				delete(c.Prefs, k)
			} else {
				c.Prefs[k] = v
			}
		}
	}
	c.mu.Unlock()
	return c.Save()
}

func (c *Config) Snapshot() Config {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return Config{
		Host:                c.Host,
		Port:                c.Port,
		DataDir:             c.DataDir,
		VaultDir:            c.VaultDir,
		UploadsDir:          c.UploadsDir,
		ArtifactsDir:        c.ArtifactsDir,
		SharesDir:           c.SharesDir,
		WorkerPort:          c.WorkerPort,
		PythonExe:           c.PythonExe,
		WorkerScript:        c.WorkerScript,
		TypstExe:            c.TypstExe,
		LatexBinDir:         c.LatexBinDir,
		SearXNGURL:          c.SearXNGURL,
		DefaultPolicy:       c.DefaultPolicy,
		LLMProvider:         c.LLMProvider,
		LLMBaseURL:          c.LLMBaseURL,
		LLMAPIKey:           c.LLMAPIKey,
		LLMModel:            c.LLMModel,
		ThinkingLevel:       c.ThinkingLevel,
		Temperature:         c.Temperature,
		MaxConcurrentOCR:    c.MaxConcurrentOCR,
		MaxConcurrentSearch: c.MaxConcurrentSearch,
		MaxConcurrentAI:     c.MaxConcurrentAI,
		CloudMode:           c.CloudMode,
		SMTPAddr:            c.SMTPAddr,
		SMTPFrom:            c.SMTPFrom,
		DownloadsDir:        c.DownloadsDir,
		ToolboxDir:          c.ToolboxDir,
		PublicURL:           c.PublicURL,
		HolosBaseURL:        c.HolosBaseURL,
		HolosClientID:       c.HolosClientID,
		HolosClientSecret:   c.HolosClientSecret,
		HolosMonitorHost:    c.HolosMonitorHost,
		HolosMonitorPort:    c.HolosMonitorPort,
		HolosCallbackURL:    c.HolosCallbackURL,
		HolosCallbackTok:    c.HolosCallbackTok,
		ShareAPIToken:       c.ShareAPIToken,
		OSSAccessKeyID:      c.OSSAccessKeyID,
		OSSAccessKeySecret:  c.OSSAccessKeySecret,
		OSSBucket:           c.OSSBucket,
		OSSRegion:           c.OSSRegion,
		OSSEndpoint:         c.OSSEndpoint,
		OSSPrefix:           c.OSSPrefix,
	}
}

// OSSEnabled reports whether Alibaba Cloud OSS object storage credentials and bucket are configured.
func (c *Config) OSSEnabled() bool {
	if c == nil {
		return false
	}
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.OSSAccessKeyID != "" && c.OSSAccessKeySecret != "" && c.OSSBucket != "" && (c.OSSRegion != "" || c.OSSEndpoint != "")
}

// UserDirs returns per-user Vault/Uploads/Artifacts directories when ownerID is non-empty.
func (c *Config) UserDirs(ownerID string) (vaultDir, uploadsDir, artifactsDir string) {
	snap := c.Snapshot()
	if strings.TrimSpace(ownerID) == "" {
		return snap.VaultDir, snap.UploadsDir, snap.ArtifactsDir
	}
	base := filepath.Join(snap.DataDir, "users", ownerID)
	vaultDir = filepath.Join(base, "vault")
	uploadsDir = filepath.Join(base, "uploads")
	artifactsDir = filepath.Join(base, "artifacts")
	for _, d := range []string{vaultDir, uploadsDir, artifactsDir} {
		_ = os.MkdirAll(d, 0o755)
	}
	return vaultDir, uploadsDir, artifactsDir
}

func LocalLANURLs(port int) []string {
	var urls []string
	ifaces, err := net.Interfaces()
	if err != nil {
		return urls
	}
	for _, iface := range ifaces {
		if (iface.Flags&net.FlagUp) == 0 || (iface.Flags&net.FlagLoopback) != 0 {
			continue
		}
		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			ipNet, ok := addr.(*net.IPNet)
			if !ok {
				continue
			}
			ip4 := ipNet.IP.To4()
			if ip4 == nil || ip4.IsLoopback() || ip4.IsLinkLocalUnicast() {
				continue
			}
			urls = append(urls, "http://"+ip4.String()+":"+itoa(port))
		}
	}
	return urls
}

func fileExists(p string) bool {
	if p == "" {
		return false
	}
	st, err := os.Stat(p)
	return err == nil && !st.IsDir()
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func envBool(k string, def bool) bool {
	v := strings.ToLower(strings.TrimSpace(os.Getenv(k)))
	if v == "" {
		return def
	}
	return v == "1" || v == "true" || v == "yes"
}

func envInt(k string, def int) int {
	v := os.Getenv(k)
	if v == "" {
		return def
	}
	n := 0
	for _, ch := range v {
		if ch < '0' || ch > '9' {
			return def
		}
		n = n*10 + int(ch-'0')
	}
	if n == 0 {
		return def
	}
	return n
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	buf := [16]byte{}
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	return string(buf[i:])
}
