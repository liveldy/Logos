package api

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
	"logos-server/internal/tools"
)

const OfficialProfileID = "official"

// OfficialQuotaMultiplier maps Logos membership tiers to official AI daily token multipliers.
//   - 明辨 (dianoia): 1x
//   - 哲思 (noesis):  2x
//   - 笃行 (ergon):   5x
func OfficialQuotaMultiplier(tierID string) int {
	switch strings.ToLower(strings.TrimSpace(tierID)) {
	case auth.TierDianoia:
		return 1
	case auth.TierNoesis:
		return 2
	case auth.TierErgon:
		return 5
	default:
		return 0
	}
}

type OfficialAIStatus struct {
	Enabled          bool     `json:"enabled"`
	Configured       bool     `json:"configured"`
	Provider         string   `json:"provider"`
	Models           []string `json:"models"`
	DefaultModel     string   `json:"default_model"`
	ThinkingLevel    string   `json:"thinking_level"`
	TierID           string   `json:"tier_id"`
	TierName         string   `json:"tier_name"`
	Multiplier       int      `json:"multiplier"`
	BaseDailyTokens  int64    `json:"base_daily_tokens"`
	DailyLimitTokens int64    `json:"daily_limit_tokens"`
	UsedTokens       int64    `json:"used_tokens"`
	RemainingTokens  int64    `json:"remaining_tokens"`
	RequestsToday    int      `json:"requests_today"`
	IsUnlimited      bool     `json:"is_unlimited,omitempty"`
	DayDate          string   `json:"day_date"`
	Message          string   `json:"message,omitempty"`
}

func (s *Server) buildOfficialAIStatus(uid string) OfficialAIStatus {
	mgr := s.ensureRuntimeCfg()
	day := auth.CurrentDayDate()
	st := OfficialAIStatus{
		Provider:        "openai",
		Models:          []string{},
		ThinkingLevel:   "auto",
		BaseDailyTokens: 10000,
		DayDate:         day,
	}
	if mgr == nil {
		st.Message = "运行时配置未就绪"
		return st
	}
	cfg := mgr.OfficialAI()
	apiKey := ""
	if s.authSvc != nil {
		apiKey = s.authSvc.DecryptSecret(cfg.APIKeyEnc)
	}
	st.Enabled = cfg.Enabled
	st.Configured = cfg.Enabled && strings.TrimSpace(cfg.BaseURL) != "" && strings.TrimSpace(apiKey) != "" && strings.TrimSpace(cfg.DefaultModel) != ""
	st.Provider = cfg.Provider
	st.Models = cfg.Models
	st.DefaultModel = cfg.DefaultModel
	st.ThinkingLevel = cfg.ThinkingLevel
	st.BaseDailyTokens = cfg.BaseDailyTokens
	if uid == "" || strings.HasPrefix(uid, "client_") || s.authSvc == nil {
		st.TierID = "guest"
		st.TierName = "未登录"
		st.Message = "请先登录 Holos 云端账号并达到「明辨」及以上会员等级以使用官方 AI 接口"
		return st
	}
	isUnlimited := false
	if u, uErr := s.authSvc.GetUser(uid); uErr == nil && u != nil && u.HasUnlimitedPrivilege() {
		isUnlimited = true
	}
	if ms, err := s.authSvc.GetMembershipStatus(uid); err == nil && ms != nil {
		st.TierID = ms.CurrentTier.ID
		st.TierName = ms.CurrentTier.NameZh
		st.Multiplier = OfficialQuotaMultiplier(ms.CurrentTier.ID)
		st.DailyLimitTokens = int64(st.Multiplier) * cfg.BaseDailyTokens
	}
	if store := s.authSvc.Store(); store != nil && store.DB != nil {
		_ = store.DB.QueryRow(
			`SELECT COALESCE(tokens_used, 0), COALESCE(requests_count, 0) FROM official_ai_daily_usage WHERE user_id = ? AND day_date = ?`,
			uid, day,
		).Scan(&st.UsedTokens, &st.RequestsToday)
	}
	if isUnlimited {
		st.IsUnlimited = true
		st.DailyLimitTokens = -1
		st.RemainingTokens = -1
		if !st.Enabled || !st.Configured {
			st.Message = "官方 AI 接口暂未启用或未在 Holos 管理后台完成配置"
		}
		return st
	}
	if st.DailyLimitTokens > st.UsedTokens {
		st.RemainingTokens = st.DailyLimitTokens - st.UsedTokens
	}
	if !st.Enabled || !st.Configured {
		st.Message = "官方 AI 接口暂未启用或未在 Holos 管理后台完成配置"
	} else if st.Multiplier == 0 {
		st.Message = "当前会员等级暂不含官方 AI 额度，升级至「明辨(1×) / 哲思(2×) / 笃行(5×)」后即可使用"
	} else if st.RemainingTokens <= 0 {
		st.Message = fmt.Sprintf("今日官方 AI 额度已用完（%d / %d tokens），明日 00:00（北京时间）自动重置", st.UsedTokens, st.DailyLimitTokens)
	}
	return st
}

func (s *Server) handleGetOfficialAIStatus(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	st := s.buildOfficialAIStatus(uid)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "official": st})
}

func (s *Server) resolveOfficialLLMForUser(uid string, requestedModel, requestedThinking string) (auth.ResolvedLLM, bool, error) {
	st := s.buildOfficialAIStatus(uid)
	if !st.Configured {
		return auth.ResolvedLLM{}, true, fmt.Errorf("官方 AI 接口尚未启用或未配置，请联系管理员在 Holos 后台配置")
	}
	if uid == "" || strings.HasPrefix(uid, "client_") {
		return auth.ResolvedLLM{}, true, fmt.Errorf("请先登录 Holos 云端账号后再使用官方 AI 接口")
	}
	if !st.IsUnlimited {
		if st.Multiplier <= 0 {
			return auth.ResolvedLLM{}, true, fmt.Errorf("当前等级「%s」暂不含官方 AI 额度，需达到「明辨（1×）」、「哲思（2×）」或「笃行（5×）」后方可使用", st.TierName)
		}
		if st.RemainingTokens <= 0 {
			return auth.ResolvedLLM{}, true, fmt.Errorf("今日官方 AI 额度已用尽（%d / %d tokens），明日自动重置", st.UsedTokens, st.DailyLimitTokens)
		}
	}
	cfg := s.ensureRuntimeCfg().OfficialAI()
	apiKey := s.authSvc.DecryptSecret(cfg.APIKeyEnc)
	mdl := strings.TrimSpace(requestedModel)
	if mdl == "" {
		mdl = cfg.DefaultModel
	} else if len(cfg.Models) > 0 {
		allowed := false
		for _, m := range cfg.Models {
			if m == mdl {
				allowed = true
				break
			}
		}
		if !allowed {
			mdl = cfg.DefaultModel
		}
	}
	think := strings.TrimSpace(requestedThinking)
	if think == "" {
		think = cfg.ThinkingLevel
	}
	return auth.ResolvedLLM{
		ProfileID:     OfficialProfileID,
		Provider:      cfg.Provider,
		BaseURL:       cfg.BaseURL,
		APIKey:        apiKey,
		Model:         mdl,
		ThinkingLevel: think,
		DefaultPolicy: "ask_always",
		Temperature:   0.3,
	}, true, nil
}

func (s *Server) recordOfficialAIUsage(uid string, totalTokens int64) {
	if s == nil || s.authSvc == nil || s.authSvc.Store() == nil || s.authSvc.Store().DB == nil {
		return
	}
	uid = strings.TrimSpace(uid)
	if uid == "" || strings.HasPrefix(uid, "client_") {
		return
	}
	if totalTokens < 0 {
		totalTokens = 0
	}
	day := auth.CurrentDayDate()
	now := time.Now().UTC().Format(time.RFC3339)
	_, _ = s.authSvc.Store().DB.Exec(`
		INSERT INTO official_ai_daily_usage (user_id, day_date, tokens_used, requests_count, updated_at)
		VALUES (?, ?, ?, 1, ?)
		ON CONFLICT(user_id, day_date) DO UPDATE SET
			tokens_used = tokens_used + excluded.tokens_used,
			requests_count = requests_count + 1,
			updated_at = excluded.updated_at
	`, uid, day, totalTokens, now)
}

func (s *Server) isOfficialRequest(ov *ai.LLMOverride) bool {
	return ov != nil && strings.EqualFold(strings.TrimSpace(ov.ProfileID), OfficialProfileID)
}

type handwritingRecognizeResult struct {
	OK       bool   `json:"ok"`
	Text     string `json:"text"`
	Markdown string `json:"markdown"`
	Kind     string `json:"kind"` // text | formula | code | diagram | mixed
	Engine   string `json:"engine"`
	Note     string `json:"note,omitempty"`
}

func stripCodeFenceWrapper(s string) string {
	t := strings.TrimSpace(s)
	if strings.HasPrefix(t, "```") {
		if idx := strings.Index(t, "\n"); idx >= 0 {
			t = t[idx+1:]
		}
		t = strings.TrimSuffix(strings.TrimSpace(t), "```")
	}
	return strings.TrimSpace(t)
}

func stripOuterMathOrFence(s string) string {
	t := stripCodeFenceWrapper(s)
	if strings.HasPrefix(t, "$$") && strings.HasSuffix(t, "$$") && len(t) >= 4 {
		t = strings.TrimSpace(t[2 : len(t)-2])
	} else if strings.HasPrefix(t, "$") && strings.HasSuffix(t, "$") && len(t) >= 2 && !strings.Contains(t[1:len(t)-1], "$") {
		t = strings.TrimSpace(t[1 : len(t)-1])
	}
	return strings.TrimSpace(t)
}

var (
	reDiagFence = regexp.MustCompile("(?is)```\\s*(mermaid|d2|svg|mathplot|plot3d|vectorfield|geometry|mechanics|circuit|chemistry|sfg|block|wavedrom|vega-lite|geology|draw)\\b[\\s\\S]*?```")
	reDiagProse = regexp.MustCompile(`(图中(画|绘|包含|显示|展示|有|是|为)|手绘(了|出|的)|草图(显示|中|为|是)|示意图|图示如下|流程图如下|方框.{0,12}箭头|箭头.{0,12}连接|包含.{0,8}(方框|矩形|圆|节点|箭头)|这是一个.{0,16}(图|框|流程|电路|几何|草图)|the image shows|this diagram shows|flowchart containing)`)
	reCJK       = regexp.MustCompile(`[\p{Han}]`)
	reMong      = regexp.MustCompile("[\u1800-\u18AF]")
	reLatexCmd  = regexp.MustCompile(`\\(frac|dfrac|tfrac|int|iint|oint|sum|prod|lim|sqrt|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|varphi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|partial|nabla|infty|approx|neq|leq|geq|le|ge|ll|gg|cdot|times|div|pm|mp|in|notin|subset|subseteq|cup|cap|forall|exists|rightarrow|leftarrow|Rightarrow|Leftrightarrow|to|mapsto|left|right|begin|end|vec|hat|bar|overline|underline|tilde|sin|cos|tan|cot|sec|csc|log|ln|exp|max|min|det|rank|tr|dim)\b`)
	reCodeStart = regexp.MustCompile(`(?m)^\s*(def|class|func|function|const|let|var|import|from\s+\w+\s+import|#include|package|public\s+class|private\s+|SELECT\s+|INSERT\s+INTO|UPDATE\s+|DELETE\s+FROM|CREATE\s+TABLE)\b`)
	reURLOrMail = regexp.MustCompile(`(?i)^(https?://|www\.|[\w.+-]+@)`)
	reDateOnly  = regexp.MustCompile(`^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$`)
	reBullet    = regexp.MustCompile(`^(\s*)[•·▪◦●]\s*`)
	reCNNum     = regexp.MustCompile(`^(\s*)(\d+)[、．]\s*`)
	reCNParen   = regexp.MustCompile(`^(\s*)[(（](\d+)[)）]\s*`)
	reInlineLtx = regexp.MustCompile(`(^|[\s,;:(\[（])(\\(?:frac|dfrac|tfrac|int|iint|oint|sum|prod|lim|sqrt|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|varphi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|partial|nabla|infty|approx|neq|leq|geq|le|ge|ll|gg|cdot|times|div|pm|mp|in|notin|subset|subseteq|cup|cap|forall|exists|rightarrow|leftarrow|Rightarrow|Leftrightarrow|to|mapsto|left|right|begin|end|vec|hat|bar|overline|underline|tilde|sin|cos|tan|cot|sec|csc|log|ln|exp|max|min|det|rank|tr|dim)(?:\{[^{}]*\}|\^\{[^{}]*\}|_\{[^{}]*\}|[_\^][A-Za-z0-9])*)`)
	reRawJSONEnv = regexp.MustCompile(`(?s)^\s*\{\s*"(?:kind|engine|text|markdown)"\s*:`)
)

func looksLikeRawJSONEnvelope(s string) bool {
	t := strings.TrimSpace(s)
	return reRawJSONEnv.MatchString(t)
}

// extractPartialDiagramCode recovers an unclosed diagram code block even when wrapped in truncated JSON
// (e.g. `{\n  "kind": "diagram",\n  "text": "\`\`\`draw\ncanvas 640 420\n...`).
func extractPartialDiagramCode(raw string) (engine, partial string, ok bool) {
	t := strings.TrimSpace(raw)
	if t == "" {
		return "", "", false
	}
	// First decode JSON string escapes when response started with a JSON envelope
	if looksLikeRawJSONEnvelope(t) {
		for _, field := range []string{`"markdown"`, `"code"`, `"text"`} {
			idx := strings.Index(t, field)
			if idx < 0 {
				continue
			}
			rest := t[idx+len(field):]
			colon := strings.Index(rest, ":")
			if colon < 0 {
				continue
			}
			rest = strings.TrimSpace(rest[colon+1:])
			if !strings.HasPrefix(rest, `"`) {
				continue
			}
			// Walk JSON string literal up to closing unescaped quote or EOF
			var sb strings.Builder
			escaped := false
			for i := 1; i < len(rest); i++ {
				ch := rest[i]
				if escaped {
					switch ch {
					case 'n':
						sb.WriteByte('\n')
					case 'r':
						sb.WriteByte('\r')
					case 't':
						sb.WriteByte('\t')
					case '"':
						sb.WriteByte('"')
					case '\\':
						sb.WriteByte('\\')
					case '/':
						sb.WriteByte('/')
					default:
						sb.WriteByte('\\')
						sb.WriteByte(ch)
					}
					escaped = false
					continue
				}
				if ch == '\\' {
					escaped = true
					continue
				}
				if ch == '"' {
					break
				}
				sb.WriteByte(ch)
			}
			decoded := strings.TrimSpace(sb.String())
			if eng, code, fOk := extractUnclosedDiagramFence(decoded); fOk {
				return eng, code, true
			}
			if strings.Contains(t, `"engine"`) {
				for _, cand := range []string{"draw", "mermaid", "d2", "mechanics", "circuit", "sfg", "block", "chemistry", "geometry", "mathplot", "plot3d", "vectorfield", "wavedrom", "vega-lite", "geology", "svg"} {
					if strings.Contains(strings.ToLower(t[:idx]), `"`+cand+`"`) {
						return isValidDiagramEngineName(cand), decoded, decoded != ""
					}
				}
			}
		}
	}
	return extractUnclosedDiagramFence(t)
}

func extractUnclosedDiagramFence(s string) (engine, partial string, ok bool) {
	idx := strings.Index(s, "```")
	if idx < 0 {
		return "", "", false
	}
	rest := s[idx+3:]
	nl := strings.Index(rest, "\n")
	if nl < 0 {
		return "", "", false
	}
	eng := isValidDiagramEngineName(rest[:nl])
	if eng == "" {
		return "", "", false
	}
	body := rest[nl+1:]
	if end := strings.Index(body, "```"); end >= 0 {
		body = body[:end]
	}
	body = strings.TrimSpace(body)
	if body == "" {
		return "", "", false
	}
	return eng, body, true
}

func validateDiagramRenderable(eng, inner string) bool {
	inner = strings.TrimSpace(inner)
	if inner == "" {
		return false
	}
	switch eng {
	case "mermaid":
		return regexp.MustCompile(`(?im)\b(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|mindmap|gitGraph|journey|timeline)\b`).MatchString(inner)
	case "d2":
		return strings.Contains(inner, "->") || strings.Contains(inner, "<-") || strings.Contains(inner, "--") || strings.Contains(inner, ":")
	case "svg":
		low := strings.ToLower(inner)
		return strings.Contains(low, "<svg") && strings.Contains(low, "</svg>")
	case "draw", "geometry", "mechanics", "sfg", "block", "chemistry", "geology", "plot3d", "vectorfield":
		svg, err := tools.RenderEngineeringSVG(eng, inner, "light")
		return err == nil && strings.Contains(svg, "<svg")
	default:
		return true
	}
}

func isValidDiagramEngineName(eng string) string {
	switch strings.ToLower(strings.TrimSpace(eng)) {
	case "circuit":
		return "mechanics"
	case "mermaid", "d2", "svg", "mathplot", "plot3d", "vectorfield", "geometry", "mechanics", "chemistry", "sfg", "block", "wavedrom", "vega-lite", "geology", "draw":
		return strings.ToLower(strings.TrimSpace(eng))
	default:
		return ""
	}
}

// detectDiagramFenceOrDSL checks if s contains a real renderable Logos scientific diagram block or raw DSL,
// rejecting plain prose descriptions.
func detectDiagramFenceOrDSL(s string) (engine string, fenced string, ok bool) {
	t := strings.TrimSpace(s)
	if t == "" {
		return "", "", false
	}
	if m := reDiagFence.FindStringSubmatch(t); len(m) >= 2 {
		eng := isValidDiagramEngineName(m[1])
		block := strings.TrimSpace(m[0])
		// Reject degenerate prose or invalid DSL mistakenly wrapped in a diagram fence
		inner := stripCodeFenceWrapper(block)
		if !validateDiagramRenderable(eng, inner) {
			return "", "", false
		}
		return eng, block, true
	}
	low := strings.ToLower(t)
	if strings.Contains(low, "<svg") && strings.Contains(low, "</svg>") {
		start := strings.Index(low, "<svg")
		end := strings.LastIndex(low, "</svg>") + len("</svg>")
		if end > start {
			return "svg", "```svg\n" + strings.TrimSpace(t[start:end]) + "\n```", true
		}
	}
	// Detect unfenced Logos DSL
	if regexp.MustCompile(`(?im)^\s*(flowchart|graph)\s+(LR|RL|TD|TB|BT)\b|^\s*(sequenceDiagram|classDiagram|stateDiagram|erDiagram)\b`).MatchString(t) {
		return "mermaid", "```mermaid\n" + t + "\n```", true
	}
	if regexp.MustCompile(`(?im)^\s*nodes\s*:`).MatchString(t) && strings.Contains(t, "->") {
		return "sfg", "```sfg\n" + t + "\n```", true
	}
	if regexp.MustCompile(`(?im)@\(\s*-?\d+\s*,\s*-?\d+\s*\)`).MatchString(t) && strings.Contains(t, "->") {
		return "block", "```block\n" + t + "\n```", true
	}
	if regexp.MustCompile(`(?im)^\s*grid\s+\d+\s+\d+\b`).MatchString(t) && regexp.MustCompile(`(?im)^\s*(point|triangle|circle|segment)\b`).MatchString(t) {
		return "geometry", "```geometry\n" + t + "\n```", true
	}
	if regexp.MustCompile(`(?im)^\s*canvas\s+\d+\s+\d+\b`).MatchString(t) && regexp.MustCompile(`(?im)^\s*(pen|polyline|polygon|line|arrow|rect|circle|ellipse|triangle|diamond|star|text)\b`).MatchString(t) {
		return "draw", "```draw\n" + t + "\n```", true
	}
	if regexp.MustCompile(`(?im)^\s*(rbox|resistor|inductor|capacitor|diode|opamp|voltage|ac_source|current|dep_source|terminal|spring|damper|mass|ceiling|ground)\b`).MatchString(t) && (strings.Contains(t, "(") && strings.Contains(t, ")")) {
		return "mechanics", "```mechanics\n" + t + "\n```", true
	}
	if regexp.MustCompile(`(?im)^\s*(beaker|flask|round_flask|test_tube|burette|burner|water_bath|gas_jar|stand|clamp|condenser|chem_eq)\b`).MatchString(t) && strings.Contains(t, "(") {
		return "chemistry", "```chemistry\n" + t + "\n```", true
	}
	if strings.HasPrefix(t, "{") && strings.HasSuffix(t, "}") {
		if strings.Contains(low, `"xdomain"`) && strings.Contains(low, `"data"`) {
			return "mathplot", "```mathplot\n" + t + "\n```", true
		}
		if strings.Contains(low, `"vector_field"`) {
			return "vectorfield", "```vectorfield\n" + t + "\n```", true
		}
		if strings.Contains(low, `"kind"`) && strings.Contains(low, `"3d"`) {
			return "plot3d", "```plot3d\n" + t + "\n```", true
		}
		if strings.Contains(low, `"signal"`) && strings.Contains(low, `"wave"`) {
			return "wavedrom", "```wavedrom\n" + t + "\n```", true
		}
		if strings.Contains(low, `"encoding"`) && strings.Contains(low, `"mark"`) {
			return "vega-lite", "```vega-lite\n" + t + "\n```", true
		}
	}
	return "", "", false
}

func looksLikeDiagramProse(s string) bool {
	t := strings.TrimSpace(s)
	if t == "" || strings.Contains(t, "```") || strings.Contains(strings.ToLower(t), "<svg") {
		return false
	}
	return reDiagProse.MatchString(t)
}

func detectServerCodeLang(s string) string {
	t := strings.TrimSpace(s)
	switch {
	case regexp.MustCompile(`(?m)^\s*def\s+\w+\s*\(|^\s*from\s+\w+\s+import\b|\bprint\s*\(`).MatchString(t):
		return "python"
	case regexp.MustCompile(`(?m)^\s*#include\s*<|std::`).MatchString(t):
		return "cpp"
	case regexp.MustCompile(`(?m)^\s*package\s+\w+|^\s*func\s+\w+\s*\(|fmt\.Print`).MatchString(t):
		return "go"
	case regexp.MustCompile(`(?m)^\s*public\s+class\s+|System\.out\.print`).MatchString(t):
		return "java"
	case regexp.MustCompile(`(?m)\bconsole\.(log|error|warn)\s*\(|^\s*(export\s+)?(const|let|var|async\s+function|function)\s+|=>`).MatchString(t):
		return "javascript"
	case regexp.MustCompile(`(?im)^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE\s+TABLE)\b`).MatchString(t):
		return "sql"
	default:
		return ""
	}
}

func looksLikeServerCode(s string) bool {
	t := strings.TrimSpace(s)
	if t == "" || strings.Contains(t, "```") {
		return false
	}
	if reCodeStart.MatchString(t) {
		return true
	}
	if strings.Contains(t, "\n") && regexp.MustCompile(`(?m)[{};]\s*$`).MatchString(t) && len(reCJK.FindAllString(t, -1)) < 4 {
		return true
	}
	return false
}

func looksLikeServerFormulaLine(s string) bool {
	t := strings.TrimSpace(s)
	if t == "" || strings.Contains(t, "```") || strings.Contains(t, "$") {
		return false
	}
	if reURLOrMail.MatchString(t) || reDateOnly.MatchString(t) || reCodeStart.MatchString(t) {
		return false
	}
	// Never classify Traditional Mongolian Unicode text (U+1800–U+18AF), arrows, paths, JSON envelopes, or escapes as formulas!
	if reMong.MatchString(t) || strings.Contains(t, "->") || strings.Contains(t, "<-") || strings.Contains(t, "=>") ||
		regexp.MustCompile(`[A-Za-z]:\\|\\n[a-zA-Z]|\\r[a-zA-Z]|\\t[a-zA-Z]`).MatchString(t) ||
		looksLikeRawJSONEnvelope(t) {
		return false
	}
	cjk := len(reCJK.FindAllString(t, -1))
	if reLatexCmd.MatchString(t) {
		return cjk <= 2
	}
	if cjk > 0 || len(t) > 120 {
		return false
	}
	if regexp.MustCompile(`^[#>\-*]|\d+\.\s`).MatchString(t) {
		return false
	}
	// Reject prose containing multiple 4+ letter English words without LaTeX commands
	if len(regexp.MustCompile(`\b[a-zA-Z]{4,}\b`).FindAllString(t, -1)) >= 3 {
		return false
	}
	if regexp.MustCompile(`[=<>≤≥≠≈∫∑∏√∞±×÷^_∂∇α-ωΑ-Ω]`).MatchString(t) && regexp.MustCompile(`[A-Za-z0-9]`).MatchString(t) {
		return true
	}
	if regexp.MustCompile(`^[A-Za-z0-9()+\-*/.,\s]{2,64}$`).MatchString(t) &&
		regexp.MustCompile(`[+\-*/]`).MatchString(t) &&
		regexp.MustCompile(`[A-Za-z]`).MatchString(t) &&
		!regexp.MustCompile(`^[A-Za-z]+(\s+[A-Za-z]+)+$`).MatchString(t) {
		// e.g. "2x + 3y", "a + b", "sin(x) + cos(x)", NOT "hello world"
		if regexp.MustCompile(`[A-Za-z]+-[A-Za-z]+`).MatchString(t) && !strings.ContainsAny(t, "+*/0123456789") {
			return false
		}
		return true
	}
	if regexp.MustCompile(`^[fghyFuUvV]\s*\(\s*[A-Za-z0-9,\s]+\s*\)$`).MatchString(t) {
		return true
	}
	return false
}

func looksLikeWholeFormula(s string) bool {
	t := stripOuterMathOrFence(s)
	if t == "" || strings.Contains(s, "```") {
		return false
	}
	if reMong.MatchString(t) {
		return false
	}
	if reCJK.MatchString(t) {
		cjk := len(reCJK.FindAllString(t, -1))
		if cjk >= 3 || !reLatexCmd.MatchString(t) {
			return false
		}
	}
	lines := strings.Split(t, "\n")
	if len(lines) == 1 {
		return looksLikeServerFormulaLine(t)
	}
	mathLines := 0
	nonEmpty := 0
	for _, ln := range lines {
		ln = strings.TrimSpace(ln)
		if ln == "" {
			continue
		}
		nonEmpty++
		if looksLikeServerFormulaLine(ln) || strings.Contains(ln, `\\`) || strings.Contains(ln, `&`) {
			mathLines++
		}
	}
	return nonEmpty > 0 && mathLines == nonEmpty
}

func autoTypesetMarkdown(raw string) string {
	s := strings.ReplaceAll(strings.ReplaceAll(raw, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(s, "\n")
	out := make([]string, 0, len(lines)+4)
	inFence := false
	inDisplayMath := false
	for _, rawLine := range lines {
		trim := strings.TrimSpace(rawLine)
		if strings.HasPrefix(trim, "```") || strings.HasPrefix(trim, "~~~") {
			inFence = !inFence
			out = append(out, rawLine)
			continue
		}
		if inFence {
			out = append(out, rawLine)
			continue
		}
		if trim == "$$" {
			inDisplayMath = !inDisplayMath
			out = append(out, trim)
			continue
		}
		if inDisplayMath {
			out = append(out, rawLine)
			continue
		}
		if trim == "" {
			if len(out) > 0 && out[len(out)-1] != "" {
				out = append(out, "")
			}
			continue
		}
		// Already wrapped math line
		if (strings.HasPrefix(trim, "$$") && strings.HasSuffix(trim, "$$")) ||
			(strings.HasPrefix(trim, "$") && strings.HasSuffix(trim, "$") && len(trim) >= 2) {
			out = append(out, trim)
			continue
		}
		// Normalize bullet / numbered list markers
		line := reBullet.ReplaceAllString(rawLine, "${1}- ")
		line = reCNNum.ReplaceAllString(line, "${1}${2}. ")
		line = reCNParen.ReplaceAllString(line, "${1}${2}. ")
		trimNorm := strings.TrimSpace(line)

		if looksLikeServerFormulaLine(trimNorm) {
			if len(out) > 0 && out[len(out)-1] != "" {
				out = append(out, "")
			}
			out = append(out, "$$", trimNorm, "$$", "")
			continue
		}
		// Wrap bare inline LaTeX commands in prose lines if the line has no $ delimiters
		// (NEVER match JSON escape sequences like \n, \ncanvas, \narrow, \ntext, \nline!)
		if !strings.Contains(line, "$") && reLatexCmd.MatchString(line) && !looksLikeRawJSONEnvelope(line) {
			line = reInlineLtx.ReplaceAllStringFunc(line, func(tok string) string {
				m := reInlineLtx.FindStringSubmatch(tok)
				if len(m) < 3 {
					return tok
				}
				return m[1] + "$" + m[2] + "$"
			})
		}
		out = append(out, strings.TrimRight(line, " \t"))
	}
	res := strings.TrimSpace(strings.Join(out, "\n"))
	res = regexp.MustCompile(`\n{3,}`).ReplaceAllString(res, "\n\n")
	return res
}

func normalizeHandwritingResult(res *handwritingRecognizeResult, mode string) *handwritingRecognizeResult {
	if res == nil {
		return nil
	}
	rawText := strings.TrimSpace(res.Text)
	rawMd := strings.TrimSpace(res.Markdown)
	if rawText == "" && rawMd == "" {
		return res
	}
	if rawMd == "" {
		rawMd = rawText
	}
	if rawText == "" {
		rawText = rawMd
	}
	kind := strings.ToLower(strings.TrimSpace(res.Kind))
	if mode == "formula" {
		kind = "formula"
	} else if mode == "code" {
		kind = "code"
	} else if mode == "diagram" {
		kind = "diagram"
	} else if mode == "mongolian" {
		kind = "text"
	}

	if kind == "diagram" {
		if eng, fenced, ok := detectDiagramFenceOrDSL(rawMd); ok {
			res.Kind = "diagram"
			res.Markdown = fenced
			res.Text = fenced
			if res.Note == "" {
				res.Note = "已生成 Logos 科学绘图代码（" + eng + "）"
			}
			return res
		}
		if eng, fenced, ok := detectDiagramFenceOrDSL(rawText); ok {
			res.Kind = "diagram"
			res.Markdown = fenced
			res.Text = fenced
			if res.Note == "" {
				res.Note = "已生成 Logos 科学绘图代码（" + eng + "）"
			}
			return res
		}
		// Leave untouched so caller triggers diagram spec pass / local /image_to_diagram fallback
		res.Kind = "diagram"
		return res
	}

	// Even in auto/text/mixed mode, promote valid diagram blocks/DSL cleanly (never in mongolian mode)
	if mode != "mongolian" {
		if eng, fenced, ok := detectDiagramFenceOrDSL(rawMd); ok && (mode == "auto" || strings.HasPrefix(rawMd, "```")) {
			if !strings.Contains(rawMd, "\n\n") || strings.TrimSpace(reDiagFence.ReplaceAllString(rawMd, "")) == "" {
				res.Kind = "diagram"
				res.Markdown = fenced
				res.Text = fenced
				if res.Note == "" {
					res.Note = "已识别为科学绘图代码（" + eng + "）"
				}
				return res
			}
		}
	}

	if kind == "formula" || ((kind == "text" || kind == "mixed" || kind == "") && looksLikeWholeFormula(rawText)) {
		inner := stripOuterMathOrFence(rawText)
		if inner == "" {
			inner = stripOuterMathOrFence(rawMd)
		}
		res.Kind = "formula"
		res.Text = inner
		res.Markdown = "$$\n" + inner + "\n$$"
		return res
	}

	if kind == "code" || ((kind == "text" || kind == "") && looksLikeServerCode(rawMd)) {
		res.Kind = "code"
		if strings.Contains(rawMd, "```") {
			res.Text = stripCodeFenceWrapper(rawMd)
			res.Markdown = rawMd
			return res
		}
		codeBody := stripCodeFenceWrapper(rawText)
		lang := detectServerCodeLang(codeBody)
		res.Text = codeBody
		res.Markdown = "```" + lang + "\n" + codeBody + "\n```"
		return res
	}

	// Hard guard: never auto-typeset or emit raw/truncated JSON envelopes!
	if looksLikeRawJSONEnvelope(rawMd) {
		return res
	}
	// Smart text / mixed layout normalization
	formatted := autoTypesetMarkdown(rawMd)
	res.Markdown = formatted
	if kind == "" {
		kind = "text"
	}
	if strings.Contains(formatted, "$$") || strings.Contains(formatted, "$") || strings.Contains(formatted, "```") {
		kind = "mixed"
	}
	res.Kind = kind
	return res
}

func (s *Server) resolveVisionLLMForHandwriting(uid, profileID, model, provider, baseURL, apiKey string) (auth.ResolvedLLM, bool, error) {
	if s.authSvc == nil {
		return auth.ResolvedLLM{}, false, nil
	}
	if strings.EqualFold(strings.TrimSpace(profileID), OfficialProfileID) {
		off, _, err := s.resolveOfficialLLMForUser(uid, model, "off")
		if err != nil {
			return auth.ResolvedLLM{}, true, err
		}
		return off, true, nil
	}
	llm := s.resolveLLMWithFields(uid, profileID, provider, baseURL, apiKey, model, "off")
	usable := strings.TrimSpace(llm.BaseURL) != "" && strings.TrimSpace(llm.Model) != "" &&
		(strings.TrimSpace(llm.APIKey) != "" || strings.EqualFold(llm.Provider, "ollama"))
	if !usable || tools.IsKnownTextOnlyModel(llm.Model) {
		if off, isOff, err := s.resolveOfficialLLMForUser(uid, "", "off"); isOff && err == nil && !tools.IsKnownTextOnlyModel(off.Model) {
			return off, true, nil
		}
		if usable && tools.IsKnownTextOnlyModel(llm.Model) {
			return auth.ResolvedLLM{}, false, fmt.Errorf("当前模型 %s 为纯文本模型，不支持视觉识图", llm.Model)
		}
	}
	return llm, false, nil
}

func (s *Server) callHandwritingVisionMessages(ctx context.Context, uid string, llm auth.ResolvedLLM, usedOfficial bool, messages []map[string]any, maxTokens int) (string, string, error) {
	if maxTokens <= 0 {
		maxTokens = 8192
	}
	payload := map[string]any{
		"model":       llm.Model,
		"messages":    messages,
		"temperature": 0.1,
		"max_tokens":  maxTokens,
	}
	client := &http.Client{Timeout: 90 * time.Second}
	statusCode, rawResp, err := tools.DoLLMChatJSON(ctx, client, llm.BaseURL, llm.APIKey, "off", 4<<20, payload)
	if err != nil {
		if statusCode > 0 {
			return "", "", fmt.Errorf("视觉模型响应 %d", statusCode)
		}
		return "", "", err
	}
	var parsed struct {
		Choices []struct {
			FinishReason string `json:"finish_reason"`
			Message      struct {
				Content any `json:"content"`
			} `json:"message"`
		} `json:"choices"`
		Usage struct {
			TotalTokens int64 `json:"total_tokens"`
		} `json:"usage"`
	}
	if err := json.Unmarshal(rawResp, &parsed); err != nil || len(parsed.Choices) == 0 {
		return "", "", fmt.Errorf("视觉模型返回解析失败")
	}
	if usedOfficial && parsed.Usage.TotalTokens > 0 {
		s.recordOfficialAIUsage(uid, parsed.Usage.TotalTokens)
	}
	var sb strings.Builder
	switch v := parsed.Choices[0].Message.Content.(type) {
	case string:
		sb.WriteString(v)
	case []any:
		for _, part := range v {
			if m, ok := part.(map[string]any); ok {
				if t, _ := m["text"].(string); t != "" {
					sb.WriteString(t)
				}
			}
		}
	}
	return strings.TrimSpace(sb.String()), strings.ToLower(strings.TrimSpace(parsed.Choices[0].FinishReason)), nil
}

func (s *Server) callHandwritingVisionChat(ctx context.Context, uid string, llm auth.ResolvedLLM, usedOfficial bool, sysPrompt, userText, imageDataURL string) (string, string, error) {
	msgs := []map[string]any{
		{"role": "system", "content": sysPrompt},
		{
			"role": "user",
			"content": []map[string]any{
				{"type": "text", "text": userText},
				{"type": "image_url", "image_url": map[string]string{"url": imageDataURL, "detail": "high"}},
			},
		},
	}
	return s.callHandwritingVisionMessages(ctx, uid, llm, usedOfficial, msgs, 8192)
}

func (s *Server) parseDiagramFromVisionOutput(raw string) (eng string, fenced string, ok bool) {
	if e, f, fOk := detectDiagramFenceOrDSL(raw); fOk {
		return e, f, true
	}
	cleaned := tools.ExtractJSONObject(raw)
	var parsed struct {
		Engine   string `json:"engine"`
		Title    string `json:"title"`
		Code     string `json:"code"`
		Markdown string `json:"markdown"`
		Text     string `json:"text"`
	}
	if err := json.Unmarshal([]byte(cleaned), &parsed); err == nil {
		if e := isValidDiagramEngineName(parsed.Engine); e != "" && strings.TrimSpace(parsed.Code) != "" {
			cd := stripCodeFenceWrapper(parsed.Code)
			cand := fmt.Sprintf("```%s\n%s\n```", e, cd)
			if vEng, vFenced, vOk := detectDiagramFenceOrDSL(cand); vOk {
				return vEng, vFenced, true
			}
		}
		for _, cand := range []string{parsed.Markdown, parsed.Code, parsed.Text} {
			if strings.TrimSpace(cand) == "" {
				continue
			}
			if vEng, vFenced, vOk := detectDiagramFenceOrDSL(cand); vOk {
				return vEng, vFenced, true
			}
		}
	}
	return "", "", false
}

func (s *Server) tryVisionDiagramContinuation(ctx context.Context, uid string, llm auth.ResolvedLLM, usedOfficial bool, imageDataURL, eng, partialCode, contextHint string) (*handwritingRecognizeResult, error) {
	tail := partialCode
	if len(tail) > 500 {
		tail = tail[len(tail)-500:]
	}
	sysPrompt := "你是 Logos 科学绘图代码续写专家。上次输出因长度限制中断，请对照原图从断点处继续输出剩余的 " + eng + " 绘图源码直至完整闭合（以 ``` 结尾），虚线请直接用 `| dashed` 简化，平滑曲线请用 `pen`。禁止输出 JSON 或任何文字解释。"
	msgs := []map[string]any{
		{"role": "system", "content": sysPrompt},
		{
			"role": "user",
			"content": []map[string]any{
				{"type": "text", "text": "请对照原图续写以下未完成的 `" + eng + "` 代码（只输出需要补充的后续行以及结尾 ```，不要重复前面已完成的行）：\n当前末尾片段：\n" + tail + "\n" + strings.TrimSpace(contextHint)},
				{"type": "image_url", "image_url": map[string]string{"url": imageDataURL, "detail": "high"}},
			},
		},
	}
	contRaw, _, err := s.callHandwritingVisionMessages(ctx, uid, llm, usedOfficial, msgs, 8192)
	if err != nil || strings.TrimSpace(contRaw) == "" {
		return nil, fmt.Errorf("续写失败")
	}
	// If model returned a complete replacement block, prefer it directly
	if vEng, vFenced, ok := s.parseDiagramFromVisionOutput(contRaw); ok {
		return &handwritingRecognizeResult{
			OK:       true,
			Text:     vFenced,
			Markdown: vFenced,
			Kind:     "diagram",
			Engine:   "vision_llm",
			Note:     "已自动续写补全 Logos 科学绘图代码（" + vEng + "）",
		}, nil
	}
	// Otherwise stitch partial + continuation tail (drop incomplete last line if it ends with `(` or unclosed token)
	base := strings.TrimRight(partialCode, " \t\r\n")
	if idx := strings.LastIndex(base, "\n"); idx >= 0 {
		lastLine := strings.TrimSpace(base[idx+1:])
		if lastLine == "" || strings.HasSuffix(lastLine, "(") || strings.HasSuffix(lastLine, "->") || strings.HasSuffix(lastLine, ",") || len(lastLine) <= 8 {
			base = strings.TrimRight(base[:idx], " \t\r\n")
		}
	}
	contClean := strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(contRaw), "```"))
	if strings.HasPrefix(contClean, "```") {
		contClean = stripCodeFenceWrapper(contClean)
	}
	merged := fmt.Sprintf("```%s\n%s\n%s\n```", eng, base, contClean)
	if vEng, vFenced, ok := detectDiagramFenceOrDSL(merged); ok {
		return &handwritingRecognizeResult{
			OK:       true,
			Text:     vFenced,
			Markdown: vFenced,
			Kind:     "diagram",
			Engine:   "vision_llm",
			Note:     "已自动续写补全 Logos 科学绘图代码（" + vEng + "）",
		}, nil
	}
	return nil, fmt.Errorf("续写后的绘图代码未通过校验")
}

func (s *Server) tryVisionDiagramSpecPass(ctx context.Context, uid string, llm auth.ResolvedLLM, usedOfficial bool, imageDataURL, contextHint string) (*handwritingRecognizeResult, error) {
	sysPrompt := "你是精通科研与工程图像识别的专家。请直接输出一个完整闭合的 Logos 科学绘图代码块（```<engine>\\n...\\n```），不要用 JSON 包裹，禁止输出任何说明文字！画虚线必须用 `| dashed` 或 `dashed_line`，画平滑曲线/拱形必须用 `pen`，避免冗余重复短线段。"
	userPrompt := tools.BuildVisionDiagramSpecPrompt("auto", contextHint) +
		"\n重要补充：自由草图/示意图请优先选用 ```draw（虚线必须用 `line (x1,y1) -> (x2,y2) | dashed`，禁止拆成多个小线段！）或 ```mermaid。直接输出完整闭合代码块，不要 JSON 转义。"
	contentStr, finishReason, err := s.callHandwritingVisionChat(ctx, uid, llm, usedOfficial, sysPrompt, userPrompt, imageDataURL)
	if err != nil {
		return nil, err
	}
	if finishReason != "length" {
		if vEng, vFenced, ok := s.parseDiagramFromVisionOutput(contentStr); ok {
			return &handwritingRecognizeResult{
				OK:       true,
				Text:     vFenced,
				Markdown: vFenced,
				Kind:     "diagram",
				Engine:   "vision_llm",
				Note:     "已通过视觉模型按 Logos 科学绘图规范生成（" + vEng + "）",
			}, nil
		}
	}
	// If truncated or unclosed, try automatic continuation pass from recovered code
	if pEng, pCode, pOk := extractPartialDiagramCode(contentStr); pOk {
		if cRes, cErr := s.tryVisionDiagramContinuation(ctx, uid, llm, usedOfficial, imageDataURL, pEng, pCode, contextHint); cErr == nil && cRes != nil {
			return cRes, nil
		}
	}
	// Even if finishReason was length, accept if somehow a valid closed block exists
	if vEng, vFenced, ok := s.parseDiagramFromVisionOutput(contentStr); ok {
		return &handwritingRecognizeResult{
			OK:       true,
			Text:     vFenced,
			Markdown: vFenced,
			Kind:     "diagram",
			Engine:   "vision_llm",
			Note:     "已通过视觉模型按 Logos 科学绘图规范生成（" + vEng + "）",
		}, nil
	}
	return nil, fmt.Errorf("视觉模型未返回完整合法的科学绘图代码")
}

func (s *Server) tryVisionHandwritingRecognize(ctx context.Context, r *http.Request, imageDataURL, mode, profileID, model, provider, baseURL, apiKey, contextHint string) (*handwritingRecognizeResult, bool, error) {
	uid := auth.UserIDFromContext(r.Context())
	llm, usedOfficial, resolveErr := s.resolveVisionLLMForHandwriting(uid, profileID, model, provider, baseURL, apiKey)
	if resolveErr != nil {
		return nil, usedOfficial, resolveErr
	}
	if strings.TrimSpace(llm.BaseURL) == "" || strings.TrimSpace(llm.Model) == "" || (strings.TrimSpace(llm.APIKey) == "" && !strings.EqualFold(llm.Provider, "ollama")) {
		return nil, false, nil
	}

	// Diagram mode ALWAYS uses Logos's canonical scientific diagram DSL specification!
	if mode == "diagram" {
		res, err := s.tryVisionDiagramSpecPass(ctx, uid, llm, usedOfficial, imageDataURL, contextHint)
		return res, usedOfficial, err
	}

	modeInstruction := "【智能识别与排版模式】先判断图片整体内容类型（纯文字/公式/代码/简图/图文混合）：\n" +
		"- 若含手绘图形/方框/箭头/圆/折线/曲线/坐标轴/电路/力学/信号流图/控制框图/几何图/流程图/化学装置：**禁止用 JSON 重复输出！直接输出单个完整闭合的 Logos 科学绘图代码块**（```mechanics / ```sfg / ```block / ```geometry / ```chemistry / ```mathplot / ```mermaid / ```d2 / ```draw），严禁文字描述！画虚线必须用 `| dashed`，画平滑弧线/拱形用 `pen`。\n" +
		"- 若为单独一个或多行数学公式/方程/推导：直接用 $$\\n...\\n$$ 包裹输出（多行用 \\begin{aligned}...\\end{aligned}），禁止 JSON 与解释。\n" +
		"- 若为程序代码：直接输出完整闭合的 ```lang\\n...\\n``` 代码块。\n" +
		"- 若为多行文字或图文混合笔记：直接输出排版精美的 Logos Markdown（# / ## 标题、- / 1. 列表、表格、行内公式 $...$、块级公式 $$...$$、代码/绘图代码块），禁止用 JSON 包裹！"
	switch mode {
	case "text":
		modeInstruction = "优先将图片识别为自然语言文字（中文/英文/传统蒙古文/数字），保留段落与列表换行，不要误判成 LaTeX 公式；只有非常明确的数学式子才用 $...$。直接输出纯文字或 Markdown，不要 JSON 包裹。"
	case "mongolian":
		modeInstruction = "【传统蒙古文（胡都木蒙古文 / Hudum Mongolian）识别模式】图中为从上到下、从左到右书写的传统蒙古文手写体。请严格输出 Unicode 传统蒙古文字符（码段 U+1800–U+18AF），保留必要的蒙古文元音分隔符 MVS (U+180E) 与自由变体选择符 FVS (U+180B–U+180D)；**严禁输出西里尔蒙古文（Cyrillic），严禁翻译成中文或英文，严禁误判为数学公式或简图！** 直接输出纯净传统蒙古文 Unicode 文本，不要 JSON 或任何解释。"
	case "formula":
		modeInstruction = "严格识别为标准 KaTeX/LaTeX 数学公式。直接输出 $$\\n<纯净LaTeX>\\n$$（多行推导使用 \\begin{aligned}...\\end{aligned}），禁止 JSON、禁止任何解释。"
	case "code":
		modeInstruction = "识别为程序代码，保留缩进与换行。直接输出完整闭合的 ```lang\\n...\\n``` 代码块，不要 JSON 包裹。"
	case "document":
		modeInstruction = "这是一页完整的手写笔记文档。请忠实完整地识别全部内容并直接输出排版后的 Logos Markdown：合理使用 #/## 标题、无序/有序列表、表格、行内公式 $...$、块级公式 $$...$$、代码块 ```lang ... ``` 与 Logos 科学绘图代码块（```mechanics / ```sfg / ```block / ```geometry / ```mathplot / ```mermaid / ```d2 / ```draw；虚线用 `| dashed`，平滑曲线用 `pen`），严禁把图形写成文字说明，不要 JSON 包裹。"
	}

	sysPrompt := "你是知明 Logos 的高精度手写识别与智能排版引擎。\n" +
		"请直接输出最终排版好的 Logos Markdown / 公式 / 代码 / 绘图代码块（**不要用 JSON 包裹，避免转义与重复输出截断**）。\n" +
		"核心规则：\n" +
		"1. 普通中文或英文句子绝不可强行识别成 LaTeX 公式。\n" +
		"2. 数学公式使用合法 KaTeX 语法（\\frac{a}{b}、\\int_{a}^{b}、\\sum、\\sqrt{}、\\alpha 等），独立公式用 $$\\n...\\n$$，行内公式用 $...$。\n" +
		"3. 代码准确识别语言并保留缩进，使用 ```python / ```cpp / ```java / ```go / ```javascript / ```sql 等围栏。\n" +
		"4. 简图必须输出完整闭合的可渲染科学绘图代码块，严禁描述图像！语法速查：\n" +
		"   - mermaid: flowchart LR / TD（含括号节点加双引号 A[\"输入 x(t)\"]）\n" +
		"   - d2: A -> B: 标签\n" +
		"   - geometry: grid 380 260; point A (60,220) : A; triangle A B C; circle (160,160) 45 : O\n" +
		"   - mechanics(电学+力学): rbox/resistor/inductor/capacitor/voltage/spring/damper/mass/wire/node/terminal\n" +
		"   - sfg: nodes: R(s), x1, Y(s); R(s) -> x1: G_1\n" +
		"   - block: r: io R(s) @(0,0); sum1: sum @(1,0); g1: box G_1 @(2,0); r -> sum1\n" +
		"   - mathplot: {\"title\":\"...\",\"xDomain\":[-6,6],\"yDomain\":[-4,4],\"data\":[{\"fn\":\"sin(x)\"}]}\n" +
		"   - draw(自由草图，SVG 坐标系左上角(0,0)、y 向下增大；每行一条无分号；严格用 `text (x,y) : 文字`、`pen (x1,y1), (x2,y2), ...`、`line (x1,y1) -> (x2,y2) | dashed`，禁止编造 axes/point 或拆成多段短 line！示例：\n" +
		"     canvas 640 420\n" +
		"     arrow (80,340) -> (80,50)\n" +
		"     text (58,52) : y\n" +
		"     arrow (80,340) -> (590,340)\n" +
		"     text (596,348) : x\n" +
		"     text (54,364) : O\n" +
		"     pen (80,340), (240,130), (400,340)\n" +
		"     line (240,130) -> (240,340) | dashed)\n" +
		"5. 仅在图片完全空白时输出空内容。"

	userText := modeInstruction
	if strings.TrimSpace(contextHint) != "" {
		userText += "\n当前输入位置提示：" + strings.TrimSpace(contextHint)
	}

	contentStr, finishReason, err := s.callHandwritingVisionChat(ctx, uid, llm, usedOfficial, sysPrompt, userText, imageDataURL)
	if err != nil {
		return nil, usedOfficial, err
	}
	if contentStr == "" {
		return &handwritingRecognizeResult{OK: true, Text: "", Markdown: "", Kind: "text", Engine: "vision_llm"}, usedOfficial, nil
	}

	// Detect truncated JSON or unclosed diagram fence immediately — NEVER return raw broken JSON!
	isTruncated := finishReason == "length"
	rawIsJSON := looksLikeRawJSONEnvelope(contentStr)

	if isTruncated || rawIsJSON {
		if pEng, pCode, pOk := extractPartialDiagramCode(contentStr); pOk {
			if isTruncated {
				if cRes, cErr := s.tryVisionDiagramContinuation(ctx, uid, llm, usedOfficial, imageDataURL, pEng, pCode, contextHint); cErr == nil && cRes != nil {
					return cRes, usedOfficial, nil
				}
			} else {
				fenced := fmt.Sprintf("```%s\n%s\n```", pEng, pCode)
				if vEng, vFenced, vOk := detectDiagramFenceOrDSL(fenced); vOk {
					return &handwritingRecognizeResult{
						OK:       true,
						Text:     vFenced,
						Markdown: vFenced,
						Kind:     "diagram",
						Engine:   "vision_llm",
						Note:     "已通过视觉模型按 Logos 科学绘图规范生成（" + vEng + "）",
					}, usedOfficial, nil
				}
			}
			// Fall back to clean direct diagram spec pass (zero JSON escaping!)
			if dRes, dErr := s.tryVisionDiagramSpecPass(ctx, uid, llm, usedOfficial, imageDataURL, contextHint); dErr == nil && dRes != nil {
				return dRes, usedOfficial, nil
			}
			return nil, usedOfficial, fmt.Errorf("图像转译代码未完整生成，请重试或切换至「简图」模式")
		}
	}

	var res *handwritingRecognizeResult
	if rawIsJSON {
		cleaned := tools.ExtractJSONObject(contentStr)
		var structured struct {
			Kind     string `json:"kind"`
			Text     string `json:"text"`
			Markdown string `json:"markdown"`
		}
		if err := json.Unmarshal([]byte(cleaned), &structured); err == nil && (structured.Text != "" || structured.Markdown != "" || structured.Kind != "") {
			k := strings.ToLower(strings.TrimSpace(structured.Kind))
			switch k {
			case "text", "formula", "code", "diagram", "mixed":
			default:
				k = "mixed"
			}
			txt := strings.TrimSpace(structured.Text)
			md := strings.TrimSpace(structured.Markdown)
			if txt == "" {
				txt = md
			}
			if md == "" {
				md = txt
			}
			res = &handwritingRecognizeResult{
				OK:       true,
				Text:     txt,
				Markdown: md,
				Kind:     k,
				Engine:   "vision_llm",
			}
		} else {
			// Truncated/malformed JSON envelope: if diagram hinted, run diagram spec pass; never return raw JSON!
			low := strings.ToLower(contentStr)
			if strings.Contains(low, `"diagram"`) || strings.Contains(low, "```draw") || strings.Contains(low, "```mermaid") || strings.Contains(low, "```mechanics") || strings.Contains(low, "```geometry") {
				if dRes, dErr := s.tryVisionDiagramSpecPass(ctx, uid, llm, usedOfficial, imageDataURL, contextHint); dErr == nil && dRes != nil {
					return dRes, usedOfficial, nil
				}
			}
			// Retry once asking for plain Markdown (no JSON wrapper)
			retryText := userText + "\n注意：直接输出纯 Markdown / LaTeX / 代码块，严禁输出 JSON！"
			if retryStr, retryFinish, rErr := s.callHandwritingVisionChat(ctx, uid, llm, usedOfficial, sysPrompt, retryText, imageDataURL); rErr == nil && retryStr != "" && !looksLikeRawJSONEnvelope(retryStr) && retryFinish != "length" {
				contentStr = retryStr
			} else {
				return nil, usedOfficial, fmt.Errorf("视觉模型输出被截断或格式异常，请重试")
			}
		}
	}

	if res == nil {
		// Direct Markdown / LaTeX / code / diagram fence output (preferred path!)
		if vEng, vFenced, vOk := detectDiagramFenceOrDSL(contentStr); vOk && mode != "text" && mode != "formula" && mode != "code" {
			// Single diagram block without substantial surrounding prose
			trimmedOutside := strings.TrimSpace(reDiagFence.ReplaceAllString(contentStr, ""))
			if trimmedOutside == "" || !strings.Contains(contentStr, "```") {
				return &handwritingRecognizeResult{
					OK:       true,
					Text:     vFenced,
					Markdown: vFenced,
					Kind:     "diagram",
					Engine:   "vision_llm",
					Note:     "已通过视觉模型按 Logos 科学绘图规范生成（" + vEng + "）",
				}, usedOfficial, nil
			}
		}
		k := "mixed"
		switch mode {
		case "formula":
			k = "formula"
		case "code":
			k = "code"
		case "diagram":
			k = "diagram"
		case "text":
			k = "text"
		}
		res = &handwritingRecognizeResult{
			OK:       true,
			Text:     contentStr,
			Markdown: contentStr,
			Kind:     k,
			Engine:   "vision_llm",
		}
	}

	// If smart/auto/document mode spotted a diagram OR returned diagram prose without valid diagram code,
	// immediately run the dedicated scientific diagram spec pass!
	if mode != "text" && mode != "formula" && mode != "code" && mode != "mongolian" {
		_, _, hasValidDiag := detectDiagramFenceOrDSL(res.Markdown)
		if !hasValidDiag {
			_, _, hasValidDiag = detectDiagramFenceOrDSL(res.Text)
		}
		if !hasValidDiag && (res.Kind == "diagram" || looksLikeDiagramProse(res.Markdown) || looksLikeDiagramProse(res.Text)) {
			if dRes, dErr := s.tryVisionDiagramSpecPass(ctx, uid, llm, usedOfficial, imageDataURL, contextHint); dErr == nil && dRes != nil {
				return dRes, usedOfficial, nil
			}
			res.Kind = "diagram"
		}
	}
	return normalizeHandwritingResult(res, mode), usedOfficial, nil
}

// handleHandwritingRecognize tries multimodal Vision LLM first for accurate Chinese/English/formula/code/diagram
// handwriting understanding & smart layout, then falls back cleanly to local ONNX RapidOCR / RapidLaTeXOCR.
func (s *Server) handleHandwritingRecognize(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ImageDataURL string `json:"image_data_url"`
		Mode         string `json:"mode"` // auto | text | formula | code | diagram | document
		ProfileID    string `json:"profile_id"`
		Model        string `json:"model"`
		Provider     string `json:"provider"`
		BaseURL      string `json:"base_url"`
		APIKey       string `json:"api_key"`
		ContextHint  string `json:"context_hint"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 12<<20)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的手写图像请求")
		return
	}
	if strings.TrimSpace(body.ImageDataURL) == "" {
		writeErr(w, http.StatusBadRequest, "手写画布为空")
		return
	}
	mode := strings.ToLower(strings.TrimSpace(body.Mode))
	if mode == "" {
		mode = "auto"
	}

	// 1) Try Vision LLM first (supports real cursive handwriting, mixed layouts, formulas, code & diagrams!)
	vCtx, cancel := context.WithTimeout(r.Context(), 95*time.Second)
	defer cancel()
	visionNote := ""
	if vRes, _, vErr := s.tryVisionHandwritingRecognize(
		vCtx, r, body.ImageDataURL, mode,
		body.ProfileID, body.Model, body.Provider, body.BaseURL, body.APIKey, body.ContextHint,
	); vErr == nil && vRes != nil {
		hasContent := strings.TrimSpace(vRes.Text) != "" || strings.TrimSpace(vRes.Markdown) != ""
		rawLeak := looksLikeRawJSONEnvelope(vRes.Markdown) || looksLikeRawJSONEnvelope(vRes.Text)
		_, _, hasValidDiag := detectDiagramFenceOrDSL(vRes.Markdown)
		if !hasValidDiag {
			_, _, hasValidDiag = detectDiagramFenceOrDSL(vRes.Text)
		}
		// Never return raw truncated JSON envelopes or prose descriptions for diagrams!
		if rawLeak {
			visionNote = "视觉模型返回了未闭合的 JSON 封装，已回退本地识别引擎"
		} else if (mode == "diagram" || vRes.Kind == "diagram" || (mode == "auto" && looksLikeDiagramProse(vRes.Markdown))) && hasContent && !hasValidDiag {
			visionNote = "视觉模型未输出合法科学绘图代码，已回退本地科学绘图逆向引擎"
		} else if hasContent {
			vRes = normalizeHandwritingResult(vRes, mode)
			writeJSON(w, http.StatusOK, vRes)
			return
		} else {
			visionNote = "视觉模型未返回有效文本，已回退本地识别与绘图逆向"
		}
	} else if vErr != nil {
		visionNote = vErr.Error()
	}

	// 2) Fallback to local Python ONNX worker (RapidOCR for text/auto, RapidLaTeXOCR only when explicitly formula)
	if s.pyWorker == nil {
		if visionNote != "" {
			writeErr(w, http.StatusBadGateway, "手写识别失败："+visionNote)
			return
		}
		writeErr(w, http.StatusServiceUnavailable, "识别引擎未启动")
		return
	}
	client := &http.Client{Timeout: 45 * time.Second}
	tryLocalDiagramFallback := func() (*handwritingRecognizeResult, bool) {
		diagPayload, _ := json.Marshal(map[string]any{
			"image_data_url": body.ImageDataURL,
			"target_engine":  "auto",
			"hints":          body.ContextHint,
		})
		diagURL := strings.TrimRight(s.pyWorker.BaseURL(), "/") + "/image_to_diagram"
		dReq, dErr := http.NewRequestWithContext(r.Context(), http.MethodPost, diagURL, bytes.NewReader(diagPayload))
		if dErr != nil {
			return nil, false
		}
		dReq.Header.Set("Content-Type", "application/json")
		dResp, doErr := client.Do(dReq)
		if doErr != nil {
			return nil, false
		}
		dRaw, _ := io.ReadAll(io.LimitReader(dResp.Body, 2<<20))
		_ = dResp.Body.Close()
		if dResp.StatusCode != http.StatusOK {
			return nil, false
		}
		var dOut struct {
			OK     bool   `json:"ok"`
			Engine string `json:"engine"`
			Code   string `json:"code"`
			Block  string `json:"markdown"`
		}
		if json.Unmarshal(dRaw, &dOut) != nil {
			return nil, false
		}
		eng := strings.TrimSpace(dOut.Engine)
		if eng == "" {
			eng = "mermaid"
		}
		code := strings.TrimSpace(dOut.Code)
		block := strings.TrimSpace(dOut.Block)
		if code == "" && block == "" {
			return nil, false
		}
		if block == "" {
			block = fmt.Sprintf("```%s\n%s\n```", eng, code)
		}
		if code == "" {
			code = stripCodeFenceWrapper(block)
		}
		return &handwritingRecognizeResult{
			OK:       true,
			Text:     block,
			Markdown: block,
			Kind:     "diagram",
			Engine:   "image_to_diagram",
			Note:     "已通过本地图像逆向引擎转为 Logos 科学绘图代码（" + eng + "）",
		}, true
	}

	// Explicit diagram mode ONLY returns scientific diagram code — never falls back to plain prose OCR!
	if mode == "diagram" {
		if dRes, ok := tryLocalDiagramFallback(); ok {
			writeJSON(w, http.StatusOK, dRes)
			return
		}
		if visionNote != "" {
			writeErr(w, http.StatusBadGateway, "简图识别失败："+visionNote)
			return
		}
		writeErr(w, http.StatusUnprocessableEntity, "未能从手绘图中提取可渲染的科学绘图代码，请将线条画得更清晰后重试")
		return
	}

	payload, _ := json.Marshal(map[string]any{
		"image_data_url": body.ImageDataURL,
		"mode":           mode,
	})
	workerURL := strings.TrimRight(s.pyWorker.BaseURL(), "/") + "/handwriting_ocr"
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, workerURL, bytes.NewReader(payload))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "手写识别服务暂不可用："+err.Error())
		return
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if resp.StatusCode != http.StatusOK {
		if dRes, ok := tryLocalDiagramFallback(); ok && (mode == "diagram" || mode == "auto") {
			writeJSON(w, http.StatusOK, dRes)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(resp.StatusCode)
		_, _ = w.Write(raw)
		return
	}
	var wOut struct {
		OK     bool   `json:"ok"`
		Text   string `json:"text"`
		Kind   string `json:"kind"`
		Engine string `json:"engine"`
		Code   string `json:"code"`
		Block  string `json:"markdown"`
	}
	if err := json.Unmarshal(raw, &wOut); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(resp.StatusCode)
		_, _ = w.Write(raw)
		return
	}
	txt := strings.TrimSpace(wOut.Text)
	kind := strings.TrimSpace(wOut.Kind)
	if kind == "" {
		kind = "text"
	}
	// If local worker already classified and converted a diagram in auto mode, return fenced diagram block directly
	if kind == "diagram" && (strings.TrimSpace(wOut.Block) != "" || strings.TrimSpace(wOut.Code) != "") {
		block := strings.TrimSpace(wOut.Block)
		if block == "" {
			eng := strings.TrimSpace(wOut.Engine)
			if eng == "" {
				eng = "mermaid"
			}
			block = fmt.Sprintf("```%s\n%s\n```", eng, strings.TrimSpace(wOut.Code))
		}
		writeJSON(w, http.StatusOK, handwritingRecognizeResult{
			OK:       true,
			Text:     block,
			Markdown: block,
			Kind:     "diagram",
			Engine:   "image_to_diagram",
			Note:     "已通过本地图像逆向引擎识别为 Logos 科学绘图代码",
		})
		return
	}

	// If auto mode returned empty text, fall back to local /image_to_diagram converter
	if mode == "auto" && txt == "" {
		if dRes, ok := tryLocalDiagramFallback(); ok {
			writeJSON(w, http.StatusOK, dRes)
			return
		}
	}

	resEngine := strings.TrimSpace(wOut.Engine)
	if resEngine == "" {
		resEngine = "local_ocr"
	}
	note := "当前使用本地识别引擎；配置支持视觉能力的 AI 模型后可获得更强手写体、多行排版与简图识别效果"
	if visionNote != "" {
		note = "视觉模型未响应（" + visionNote + "），已自动回退到本地识别"
	}
	res := normalizeHandwritingResult(&handwritingRecognizeResult{
		OK:       wOut.OK,
		Text:     txt,
		Markdown: txt,
		Kind:     kind,
		Engine:   resEngine,
		Note:     note,
	}, mode)
	writeJSON(w, http.StatusOK, res)
}
