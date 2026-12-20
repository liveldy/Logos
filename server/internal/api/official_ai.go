package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"logos-server/internal/ai"
	"logos-server/internal/auth"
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
	if st.Multiplier <= 0 {
		return auth.ResolvedLLM{}, true, fmt.Errorf("当前等级「%s」暂不含官方 AI 额度，需达到「明辨（1×）」、「哲思（2×）」或「笃行（5×）」后方可使用", st.TierName)
	}
	if st.RemainingTokens <= 0 {
		return auth.ResolvedLLM{}, true, fmt.Errorf("今日官方 AI 额度已用尽（%d / %d tokens），明日自动重置", st.UsedTokens, st.DailyLimitTokens)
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

// handleHandwritingRecognize delegates handwriting PNG ink to the local Python worker
// (reusing RapidOCR for text and Pix2Text/RapidLaTeXOCR for formulas).
func (s *Server) handleHandwritingRecognize(w http.ResponseWriter, r *http.Request) {
	if s.pyWorker == nil {
		writeErr(w, http.StatusServiceUnavailable, "识别引擎未启动")
		return
	}
	var body struct {
		ImageDataURL string `json:"image_data_url"`
		Mode         string `json:"mode"` // auto | text | formula
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 8<<20)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的手写图像请求")
		return
	}
	if strings.TrimSpace(body.ImageDataURL) == "" {
		writeErr(w, http.StatusBadRequest, "手写画布为空")
		return
	}
	payload, _ := json.Marshal(map[string]any{
		"image_data_url": body.ImageDataURL,
		"mode":           strings.TrimSpace(body.Mode),
	})
	workerURL := strings.TrimRight(s.pyWorker.BaseURL(), "/") + "/handwriting_ocr"
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, workerURL, bytes.NewReader(payload))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	req.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 45 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "手写识别服务暂不可用："+err.Error())
		return
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(resp.StatusCode)
	_, _ = w.Write(raw)
}
