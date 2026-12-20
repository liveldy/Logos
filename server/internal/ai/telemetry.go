package ai

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"

	"logos-server/internal/monitor"
)

type TurnMetrics struct {
	PromptTokens       int64   `json:"prompt_tokens"`
	CachedPromptTokens int64   `json:"cached_prompt_tokens,omitempty"`
	CacheHitRate       float64 `json:"cache_hit_rate"`
	CompletionTokens   int64   `json:"completion_tokens"`
	TotalTokens        int64   `json:"total_tokens"`
	TokensPerSec       float64 `json:"tokens_per_sec"`
	Cost               float64 `json:"cost"`
	DurationMs         int64   `json:"duration_ms"`
	ToolCallsCount     int     `json:"tool_calls_count"`
	Model              string  `json:"model,omitempty"`
	ProfileID          string  `json:"profile_id,omitempty"`
	CreatedAt          string  `json:"created_at,omitempty"`
}

func computeCacheHitRate(sumPrompt, sumCached int64, cacheReported bool) float64 {
	if !cacheReported || sumPrompt <= 0 {
		return -1
	}
	if sumCached < 0 {
		sumCached = 0
	}
	if sumCached > sumPrompt {
		sumCached = sumPrompt
	}
	return math.Round((float64(sumCached)/float64(sumPrompt))*1000) / 10
}

type SessionStats struct {
	Session
	Archived         bool    `json:"archived"`
	ArchivedAt       string  `json:"archived_at,omitempty"`
	TurnCount        int     `json:"turn_count"`
	MessageCount     int     `json:"message_count"`
	PromptTokens     int64   `json:"prompt_tokens"`
	CompletionTokens int64   `json:"completion_tokens"`
	TotalTokens      int64   `json:"total_tokens"`
	AvgTokensPerSec  float64 `json:"avg_tokens_per_sec"`
	TotalCost        float64 `json:"total_cost"`
	TotalDurationMs  int64   `json:"total_duration_ms"`
	ToolCallsCount   int     `json:"tool_calls_count"`
}

type SessionsStatsOverview struct {
	TotalSessions    int     `json:"total_sessions"`
	ActiveSessions   int     `json:"active_sessions"`
	ArchivedSessions int     `json:"archived_sessions"`
	TurnCount        int     `json:"turn_count"`
	MessageCount     int     `json:"message_count"`
	PromptTokens     int64   `json:"prompt_tokens"`
	CompletionTokens int64   `json:"completion_tokens"`
	TotalTokens      int64   `json:"total_tokens"`
	AvgTokensPerSec  float64 `json:"avg_tokens_per_sec"`
	TotalCost        float64 `json:"total_cost"`
	TotalDurationMs  int64   `json:"total_duration_ms"`
	ToolCallsCount   int     `json:"tool_calls_count"`
}

type RecallResult struct {
	SessionID   string         `json:"session_id"`
	Content     string         `json:"content"`
	DeletedIDs  []string       `json:"deleted_ids"`
	Attachments []string       `json:"attachments,omitempty"`
	Metadata    map[string]any `json:"metadata,omitempty"`
}

// EstimateTextTokens provides a lightweight fallback token count when upstream SSE omits usage.
func EstimateTextTokens(text string) int64 {
	if text == "" {
		return 0
	}
	var cjk int64
	var asciiBytes int64
	for _, r := range text {
		if unicode.Is(unicode.Han, r) || (r >= 0x3000 && r <= 0x9FFF) {
			cjk++
		} else {
			asciiBytes += int64(utf8.RuneLen(r))
		}
	}
	est := int64(float64(cjk)*1.15 + float64(asciiBytes)/3.6)
	if est <= 0 && len(strings.TrimSpace(text)) > 0 {
		return 1
	}
	return est
}

// EstimateModelCostCNY returns upstream cost if provided or estimates CNY cost from model pricing table.
func EstimateModelCostCNY(model string, promptTokens, completionTokens int64, upstreamCost float64) float64 {
	if upstreamCost > 0 {
		return math.Round(upstreamCost*10000) / 10000
	}
	low := strings.ToLower(strings.TrimSpace(model))
	// Rates in CNY per 1M tokens (input, output)
	inRate := 1.5
	outRate := 4.5
	switch {
	case strings.Contains(low, "deepseek-reasoner") || strings.Contains(low, "deepseek-r1"):
		inRate, outRate = 4.0, 16.0
	case strings.Contains(low, "deepseek"):
		inRate, outRate = 2.0, 8.0
	case strings.Contains(low, "gemini") && strings.Contains(low, "pro"):
		inRate, outRate = 9.0, 36.0
	case strings.Contains(low, "gemini") && strings.Contains(low, "flash"):
		inRate, outRate = 0.8, 3.0
	case strings.Contains(low, "grok-3") || strings.Contains(low, "grok-4"):
		inRate, outRate = 14.0, 42.0
	case strings.Contains(low, "grok"):
		inRate, outRate = 3.5, 14.0
	case strings.Contains(low, "gpt-4o-mini"):
		inRate, outRate = 1.1, 4.4
	case strings.Contains(low, "gpt-4o") || strings.Contains(low, "gpt-4"):
		inRate, outRate = 18.0, 72.0
	case strings.Contains(low, "claude-3-5") || strings.Contains(low, "claude-3.7") || strings.Contains(low, "claude-4") || strings.Contains(low, "sonnet"):
		inRate, outRate = 21.0, 105.0
	case strings.Contains(low, "qwen"):
		inRate, outRate = 1.2, 4.0
	}
	raw := (float64(promptTokens)*inRate + float64(completionTokens)*outRate) / 1_000_000.0
	return math.Round(raw*10000) / 10000
}

func (a *Assistant) recordTurnUsage(ownerID, sessionID, messageID, runID string, tm TurnMetrics) {
	if a == nil || a.store == nil || a.store.DB == nil {
		return
	}
	ts := tm.CreatedAt
	if ts == "" {
		ts = time.Now().UTC().Format(time.RFC3339)
	}
	_, _ = a.store.DB.Exec(`
		INSERT INTO chat_usage_events
		  (id, owner_id, session_id, message_id, run_id, model, prompt_tokens, cached_prompt_tokens, cache_hit_rate, completion_tokens, tokens_per_sec, cost, duration_ms, tool_calls_count, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), ownerID, sessionID, messageID, runID, tm.Model,
		tm.PromptTokens, tm.CachedPromptTokens, tm.CacheHitRate, tm.CompletionTokens, tm.TokensPerSec, tm.Cost, tm.DurationMs, tm.ToolCallsCount, ts)
	if a.usageHook != nil && tm.ProfileID != "" {
		tot := tm.PromptTokens + tm.CompletionTokens
		if tot > 0 {
			a.usageHook(ownerID, tm.ProfileID, tot)
		}
	}
}

func (a *Assistant) ArchiveSessionFor(ownerID, sessionID string, archived bool) (*Session, error) {
	now := time.Now().UTC().Format(time.RFC3339)
	archInt := 0
	archAt := ""
	if archived {
		archInt = 1
		archAt = now
	}
	res, err := a.store.DB.Exec(`
		UPDATE chat_sessions
		SET archived = ?, archived_at = ?, updated_at = ?
		WHERE id = ? AND owner_id = ?
	`, archInt, archAt, now, sessionID, ownerID)
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, fmt.Errorf("session not found")
	}
	return a.GetSessionFor(ownerID, sessionID)
}

func (a *Assistant) ListSessionsStatsFor(ownerID string) ([]SessionStats, SessionsStatsOverview, error) {
	rows, err := a.store.DB.Query(`
		SELECT
			s.id, s.title, s.permission_policy, s.archived, s.archived_at, s.created_at, s.updated_at,
			COALESCE((SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id), 0) AS msg_cnt,
			COALESCE(u.turn_cnt, 0),
			COALESCE(u.in_tok, 0),
			COALESCE(u.out_tok, 0),
			COALESCE(u.avg_tps, 0),
			COALESCE(u.total_cost, 0),
			COALESCE(u.total_dur, 0),
			COALESCE(u.total_tools, 0)
		FROM chat_sessions s
		LEFT JOIN (
			SELECT
				session_id,
				COUNT(*) AS turn_cnt,
				SUM(prompt_tokens) AS in_tok,
				SUM(completion_tokens) AS out_tok,
				AVG(CASE WHEN tokens_per_sec > 0 THEN tokens_per_sec END) AS avg_tps,
				SUM(cost) AS total_cost,
				SUM(duration_ms) AS total_dur,
				SUM(tool_calls_count) AS total_tools
			FROM chat_usage_events
			GROUP BY session_id
		) u ON u.session_id = s.id
		WHERE s.owner_id = ?
		ORDER BY s.archived ASC, s.updated_at DESC
		LIMIT 200
	`, ownerID)
	if err != nil {
		return nil, SessionsStatsOverview{}, err
	}
	defer rows.Close()

	var list []SessionStats
	var ov SessionsStatsOverview
	var weightedTPS float64
	var tpsTurns int

	for rows.Next() {
		var st SessionStats
		var archInt int
		var avgTPS sql.NullFloat64
		if scanErr := rows.Scan(
			&st.ID, &st.Title, &st.PermissionPolicy, &archInt, &st.ArchivedAt, &st.CreatedAt, &st.UpdatedAt,
			&st.MessageCount, &st.TurnCount, &st.PromptTokens, &st.CompletionTokens, &avgTPS,
			&st.TotalCost, &st.TotalDurationMs, &st.ToolCallsCount,
		); scanErr != nil {
			return nil, ov, scanErr
		}
		st.Archived = archInt != 0
		st.TotalTokens = st.PromptTokens + st.CompletionTokens
		if avgTPS.Valid {
			st.AvgTokensPerSec = math.Round(avgTPS.Float64*10) / 10
		}
		st.TotalCost = math.Round(st.TotalCost*10000) / 10000

		a.runsMu.Lock()
		if rid := a.sessionLive[ownerID+":"+st.ID]; rid != "" {
			if lr := a.liveRuns[rid]; lr != nil {
				lr.mu.Lock()
				if !lr.done {
					st.ActiveRunID = rid
				}
				lr.mu.Unlock()
			}
		}
		a.runsMu.Unlock()

		ov.TotalSessions++
		if st.Archived {
			ov.ArchivedSessions++
		} else {
			ov.ActiveSessions++
		}
		ov.TurnCount += st.TurnCount
		ov.MessageCount += st.MessageCount
		ov.PromptTokens += st.PromptTokens
		ov.CompletionTokens += st.CompletionTokens
		ov.TotalTokens += st.TotalTokens
		ov.TotalCost += st.TotalCost
		ov.TotalDurationMs += st.TotalDurationMs
		ov.ToolCallsCount += st.ToolCallsCount
		if st.AvgTokensPerSec > 0 && st.TurnCount > 0 {
			weightedTPS += st.AvgTokensPerSec * float64(st.TurnCount)
			tpsTurns += st.TurnCount
		}
		list = append(list, st)
	}
	if list == nil {
		list = []SessionStats{}
	}
	if tpsTurns > 0 {
		ov.AvgTokensPerSec = math.Round((weightedTPS/float64(tpsTurns))*10) / 10
	}
	ov.TotalCost = math.Round(ov.TotalCost*10000) / 10000
	return list, ov, nil
}

// RecallUserTurn deletes a user prompt and its subsequent assistant/tool turn(s) up to the next user prompt,
// cleaning corresponding usage telemetry and returning the prompt text so the composer can restore it for editing.
func (a *Assistant) RecallUserTurn(ownerID, sessionID, msgID string) (*RecallResult, error) {
	sess, err := a.GetSessionFor(ownerID, sessionID)
	if err != nil {
		return nil, err
	}
	_ = a.AbortSession(ownerID, sess.ID)

	msgs, err := a.GetMessages(sess.ID)
	if err != nil {
		return nil, err
	}
	targetIdx := -1
	for i, m := range msgs {
		if m.ID == msgID {
			if m.Role != "user" {
				return nil, fmt.Errorf("仅支持撤回用户发送的提示词消息")
			}
			targetIdx = i
			break
		}
	}
	if targetIdx < 0 {
		return nil, fmt.Errorf("未找到目标消息")
	}

	endIdx := len(msgs)
	for i := targetIdx + 1; i < len(msgs); i++ {
		if msgs[i].Role == "user" {
			endIdx = i
			break
		}
	}

	delIDs := make([]string, 0, endIdx-targetIdx)
	for i := targetIdx; i < endIdx; i++ {
		delIDs = append(delIDs, msgs[i].ID)
	}
	tx, err := a.store.DB.Begin()
	if err != nil {
		return nil, err
	}
	for _, did := range delIDs {
		_, _ = tx.Exec(`DELETE FROM chat_messages WHERE id = ? AND session_id = ?`, did, sess.ID)
		_, _ = tx.Exec(`DELETE FROM chat_usage_events WHERE message_id = ? AND session_id = ?`, did, sess.ID)
	}
	_, _ = tx.Exec(`UPDATE chat_sessions SET updated_at = ? WHERE id = ?`, time.Now().UTC().Format(time.RFC3339), sess.ID)
	if err := tx.Commit(); err != nil {
		return nil, err
	}

	var atts []string
	if msgs[targetIdx].Metadata != nil {
		if rawAtts, ok := msgs[targetIdx].Metadata["attachments"]; ok {
			b, _ := json.Marshal(rawAtts)
			_ = json.Unmarshal(b, &atts)
		}
	}
	return &RecallResult{
		SessionID:   sess.ID,
		Content:     msgs[targetIdx].Content,
		DeletedIDs:  delIDs,
		Attachments: atts,
		Metadata:    msgs[targetIdx].Metadata,
	}, nil
}

// InterjectSession injects an additional user steering instruction into a running AI turn cleanly.
func (a *Assistant) InterjectSession(ownerID, sessionID, content string) (*Message, error) {
	content = strings.TrimSpace(content)
	if content == "" {
		return nil, fmt.Errorf("插话内容不能为空")
	}
	key := ownerID + ":" + sessionID
	a.runsMu.Lock()
	rid := a.sessionLive[key]
	lr := a.liveRuns[rid]
	a.runsMu.Unlock()

	if lr == nil {
		return nil, fmt.Errorf("当前对话没有正在运行中的 AI 任务")
	}
	lr.mu.Lock()
	done := lr.done
	lr.mu.Unlock()
	if done {
		return nil, fmt.Errorf("当前 AI 任务已结束")
	}

	select {
	case lr.interjectCh <- content:
		return &Message{
			SessionID: sessionID,
			Role:      "user",
			Content:   content,
			Metadata:  map[string]any{"interjected": true},
			CreatedAt: time.Now().UTC().Format(time.RFC3339Nano),
		}, nil
	default:
		return nil, fmt.Errorf("上一条插话仍在等待模型接入，请稍候片刻")
	}
}

// SubmitAskReply delivers the user's option selection / custom answer to an active ask_user wait point.
func (a *Assistant) SubmitAskReply(ownerID, sessionID, askID string, selected []string, customText string) error {
	key := ownerID + ":" + sessionID
	a.runsMu.Lock()
	rid := a.sessionLive[key]
	lr := a.liveRuns[rid]
	a.runsMu.Unlock()
	if lr == nil {
		return fmt.Errorf("当前对话没有等待回应的提问")
	}
	lr.mu.Lock()
	done := lr.done
	ch := lr.askReplyCh
	lr.mu.Unlock()
	if done || ch == nil {
		return fmt.Errorf("当前对话已结束")
	}
	select {
	case ch <- AskUserReply{AskID: strings.TrimSpace(askID), SelectedOptions: selected, CustomText: customText}:
		return nil
	default:
		return fmt.Errorf("回答提交过于频繁，请稍候")
	}
}

// SubmitPasswordReply notifies an active LiveRun that the client finished direct password verification/setup.
func (a *Assistant) SubmitPasswordReply(ownerID, sessionID string, reply PasswordPromptReply) error {
	key := ownerID + ":" + sessionID
	a.runsMu.Lock()
	rid := a.sessionLive[key]
	lr := a.liveRuns[rid]
	a.runsMu.Unlock()
	if lr == nil {
		return fmt.Errorf("当前对话没有等待密码验证的任务")
	}
	lr.mu.Lock()
	done := lr.done
	ch := lr.pwReplyCh
	lr.mu.Unlock()
	if done || ch == nil {
		return fmt.Errorf("当前对话已结束")
	}
	select {
	case ch <- reply:
		return nil
	default:
		return fmt.Errorf("密码状态提交过于频繁，请稍候")
	}
}

// BuildHolosChatTelemetryPanel aggregates AI assistant usage metrics across all users for Holos console.
func (a *Assistant) BuildHolosChatTelemetryPanel() monitor.Panel {
	rows, err := a.store.DB.Query(`
		SELECT
			COALESCE(u.id, e.owner_id) AS uid,
			COALESCE(NULLIF(u.display_name, ''), NULLIF(u.email, ''), NULLIF(e.owner_id, ''), '本地/游客') AS user_label,
			COALESCE((SELECT COUNT(*) FROM chat_sessions cs WHERE cs.owner_id = e.owner_id), 0) AS sess_cnt,
			COUNT(*) AS turn_cnt,
			COALESCE(SUM(e.prompt_tokens), 0) AS in_tok,
			COALESCE(SUM(e.cached_prompt_tokens), 0) AS cached_tok,
			COALESCE(SUM(e.completion_tokens), 0) AS out_tok,
			COALESCE(AVG(CASE WHEN e.tokens_per_sec > 0 THEN e.tokens_per_sec END), 0) AS avg_tps,
			COALESCE(SUM(e.cost), 0) AS sum_cost,
			COALESCE(SUM(e.duration_ms), 0) AS sum_dur,
			COALESCE(SUM(e.tool_calls_count), 0) AS sum_tools,
			COALESCE(MAX(e.created_at), '') AS last_at
		FROM chat_usage_events e
		LEFT JOIN users u ON u.id = e.owner_id
		GROUP BY e.owner_id
		ORDER BY last_at DESC
		LIMIT 40
	`)

	var items []monitor.PanelItem
	var totTurns int
	var totIn, totCached, totOut, totTools, totDur int64
	var totCost float64

	if err == nil {
		defer rows.Close()
		var userItems []monitor.PanelItem
		for rows.Next() {
			var uid, label, lastAt string
			var sessCnt, turnCnt int
			var inTok, cachedTok, outTok, sumDur, sumTools int64
			var avgTPS, sumCost float64
			if rows.Scan(&uid, &label, &sessCnt, &turnCnt, &inTok, &cachedTok, &outTok, &avgTPS, &sumCost, &sumDur, &sumTools, &lastAt) == nil {
				totTurns += turnCnt
				totIn += inTok
				totCached += cachedTok
				totOut += outTok
				totCost += sumCost
				totDur += sumDur
				totTools += sumTools

				cachePct := 0.0
				if inTok > 0 && cachedTok > 0 {
					cachePct = float64(cachedTok) * 100.0 / float64(inTok)
					if cachePct > 100 {
						cachePct = 100
					}
				}
				sub := fmt.Sprintf("会话 %d · 轮次 %d · ↑%s / ↓%s · 缓存 %.1f%% · %.1f tok/s · 费用 ¥%.4f · 工具 %d 次",
					sessCnt, turnCnt, compactTokCount(inTok), compactTokCount(outTok), cachePct, avgTPS, sumCost, sumTools)
				itemID := "user:" + uid
				if uid == "" {
					itemID = "user:__local__"
				}
				userItems = append(userItems, monitor.PanelItem{
					ID:       itemID,
					Title:    label,
					Subtitle: sub,
					Status:   fmt.Sprintf("¥%.4f", sumCost),
				})
			}
		}
		totCachePct := 0.0
		if totIn > 0 && totCached > 0 {
			totCachePct = float64(totCached) * 100.0 / float64(totIn)
			if totCachePct > 100 {
				totCachePct = 100
			}
		}
		items = append(items, monitor.PanelItem{
			ID:       "__all__",
			Title:    "全站 AI 助手用量汇总",
			Subtitle: fmt.Sprintf("总轮次 %d · ↑%s / ↓%s · 缓存命中 %.1f%% · 累计费用 ¥%.4f · 耗时 %s · 工具调用 %d 次", totTurns, compactTokCount(totIn), compactTokCount(totOut), totCachePct, totCost, compactDur(totDur), totTools),
			Status:   fmt.Sprintf("%d 轮", totTurns),
		})
		items = append(items, userItems...)
	} else {
		items = []monitor.PanelItem{
			{ID: "__all__", Title: "全站 AI 助手用量汇总", Subtitle: "暂无统计数据", Status: "0 轮"},
		}
	}

	return monitor.Panel{
		ID:          "chat_telemetry",
		Title:       fmt.Sprintf("AI 助手用量与会话统计 (%d 轮 / ¥%.4f)", totTurns, totCost),
		Description: "集中查看所有用户的 Logos 助手对话统计（输入/输出 Token、生成速度、费用、累计耗时、工具调用数与活跃会话明细）。",
		Items:       items,
		Actions: []monitor.PanelAction{
			{
				ID:    "view_all_chats",
				Label: "全站会话明细",
				Style: "primary",
				Scope: "panel",
			},
			{
				ID:    "view_user_chats",
				Label: "查看该用户对话统计",
				Style: "primary",
				Scope: "item",
			},
		},
	}
}

func (a *Assistant) HandleHolosChatTelemetryAction(actionID, itemID string) (map[string]any, error) {
	uid := strings.TrimSpace(itemID)
	if strings.HasPrefix(uid, "user:") {
		uid = strings.TrimPrefix(uid, "user:")
	}
	if uid == "__local__" {
		uid = ""
	}
	if actionID == "view_all_chats" || itemID == "__all__" {
		rows, err := a.store.DB.Query(`
			SELECT
				COALESCE(NULLIF(u.display_name, ''), NULLIF(u.email, ''), NULLIF(s.owner_id, ''), '本地/游客') AS user_label,
				s.title,
				s.archived,
				COALESCE(COUNT(e.id), 0),
				COALESCE(SUM(e.prompt_tokens), 0),
				COALESCE(SUM(e.completion_tokens), 0),
				COALESCE(AVG(CASE WHEN e.tokens_per_sec > 0 THEN e.tokens_per_sec END), 0),
				COALESCE(SUM(e.cost), 0),
				COALESCE(SUM(e.duration_ms), 0),
				COALESCE(SUM(e.tool_calls_count), 0),
				s.updated_at
			FROM chat_sessions s
			LEFT JOIN users u ON u.id = s.owner_id
			LEFT JOIN chat_usage_events e ON e.session_id = s.id
			GROUP BY s.id
			ORDER BY s.updated_at DESC
			LIMIT 120
		`)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		var outRows []map[string]any
		var totIn, totOut, totTools, totDur int64
		var totCost float64
		var totTurns int
		for rows.Next() {
			var uLabel, title, updAt string
			var archInt, turns int
			var inTok, outTok, dur, tools int64
			var tps, cost float64
			if rows.Scan(&uLabel, &title, &archInt, &turns, &inTok, &outTok, &tps, &cost, &dur, &tools, &updAt) == nil {
				totTurns += turns
				totIn += inTok
				totOut += outTok
				totCost += cost
				totDur += dur
				totTools += tools
				outRows = append(outRows, map[string]any{
					"用户":    uLabel,
					"对话":    title,
					"状态":    map[bool]string{true: "已归档", false: "活跃"}[archInt != 0],
					"轮次":    turns,
					"输入Token": inTok,
					"输出Token": outTok,
					"均速":    fmt.Sprintf("%.1f tok/s", tps),
					"费用":    fmt.Sprintf("¥%.4f", cost),
					"耗时":    compactDur(dur),
					"工具数":   tools,
					"更新时间":  updAt,
				})
			}
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("全站共 %d 个会话，累计 %d 轮对话", len(outRows), totTurns),
			"stats": []map[string]any{
				{"label": "总轮次", "value": totTurns},
				{"label": "输入 Token", "value": compactTokCount(totIn)},
				{"label": "输出 Token", "value": compactTokCount(totOut)},
				{"label": "累计费用", "value": fmt.Sprintf("¥%.4f", totCost)},
				{"label": "累计耗时", "value": compactDur(totDur)},
				{"label": "调用工具", "value": totTools},
			},
			"rows": outRows,
		}, nil
	}

	sessions, ov, err := a.ListSessionsStatsFor(uid)
	if err != nil {
		return nil, err
	}
	outRows := make([]map[string]any, 0, len(sessions))
	for _, s := range sessions {
		outRows = append(outRows, map[string]any{
			"对话":    s.Title,
			"状态":    map[bool]string{true: "已归档", false: "活跃"}[s.Archived],
			"消息数":   s.MessageCount,
			"轮次":    s.TurnCount,
			"输入Token": s.PromptTokens,
			"输出Token": s.CompletionTokens,
			"均速":    fmt.Sprintf("%.1f tok/s", s.AvgTokensPerSec),
			"费用":    fmt.Sprintf("¥%.4f", s.TotalCost),
			"耗时":    compactDur(s.TotalDurationMs),
			"工具数":   s.ToolCallsCount,
			"更新时间":  s.UpdatedAt,
		})
	}
	return map[string]any{
		"ok":      true,
		"message": fmt.Sprintf("已加载该用户 %d 个对话的完整用量统计", len(sessions)),
		"stats": []map[string]any{
			{"label": "会话数", "value": ov.TotalSessions},
			{"label": "总轮次", "value": ov.TurnCount},
			{"label": "输入 Token", "value": compactTokCount(ov.PromptTokens)},
			{"label": "输出 Token", "value": compactTokCount(ov.CompletionTokens)},
			{"label": "平均速度", "value": fmt.Sprintf("%.1f tok/s", ov.AvgTokensPerSec)},
			{"label": "累计费用", "value": fmt.Sprintf("¥%.4f", ov.TotalCost)},
			{"label": "累计耗时", "value": compactDur(ov.TotalDurationMs)},
			{"label": "调用工具数", "value": ov.ToolCallsCount},
		},
		"rows": outRows,
	}, nil
}

func compactTokCount(n int64) string {
	if n >= 1_000_000 {
		return fmt.Sprintf("%.1fM", float64(n)/1_000_000.0)
	}
	if n >= 1000 {
		return fmt.Sprintf("%.1fk", float64(n)/1000.0)
	}
	return fmt.Sprintf("%d", n)
}

func compactDur(ms int64) string {
	if ms < 1000 {
		return fmt.Sprintf("%dms", ms)
	}
	sec := float64(ms) / 1000.0
	if sec < 60 {
		return fmt.Sprintf("%.1fs", sec)
	}
	m := int(sec) / 60
	s := int(sec) % 60
	return fmt.Sprintf("%dm%ds", m, s)
}
