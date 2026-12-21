package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"strings"
	"sync"
	"time"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/tools"
)

// ExternalAgentRequest configures a reusable, multi-round streaming agent turn
// backed by Logos Assistant's exact toolset and execution loop, while allowing
// callers (e.g. Teaching Studio AI tutor) to inject custom tools and hide
// reasoning/tool-call UI artifacts from the end conversation.
type ExternalAgentRequest struct {
	OwnerID          string
	SessionID        string
	Messages         []map[string]any
	LLM              *LLMOverride
	ExcludeTools     []string
	ExtraTools       []map[string]any
	ExtraToolHandler func(ctx context.Context, name, argsJSON string) (outJSON string, handled bool, err error)
	MaxRounds        int
}

// ExternalAgentResult holds the clean final visible text, executed tool count,
// and turn telemetry metrics after an ExternalAgent run completes.
type ExternalAgentResult struct {
	Content        string
	ToolCallsCount int
	Metrics        TurnMetrics
}

// AllAssistantToolsFiltered returns Logos Assistant's tool schemas minus any
// explicitly excluded tool names.
func (a *Assistant) AllAssistantToolsFiltered(exclude ...string) []map[string]any {
	all := a.allAssistantTools()
	if len(exclude) == 0 {
		return all
	}
	drop := make(map[string]struct{}, len(exclude))
	for _, name := range exclude {
		if n := strings.TrimSpace(name); n != "" {
			drop[n] = struct{}{}
		}
	}
	filtered := make([]map[string]any, 0, len(all))
	for _, t := range all {
		fn, _ := t["function"].(map[string]any)
		name, _ := fn["name"].(string)
		if _, skip := drop[name]; skip {
			continue
		}
		filtered = append(filtered, t)
	}
	return filtered
}

// RunExternalAgent streams a multi-round LLM + tool-calling turn using the shared
// Assistant infrastructure while dropping thinking/reasoning tokens and hiding
// tool-call events from emitted deltas and final content.
func (a *Assistant) RunExternalAgent(ctx context.Context, req ExternalAgentRequest, emit func(StreamEvent)) (*ExternalAgentResult, error) {
	if a == nil {
		return nil, fmt.Errorf("AI 助手服务未初始化")
	}
	select {
	case a.sem <- struct{}{}:
		defer func() { <-a.sem }()
	case <-ctx.Done():
		return nil, ctx.Err()
	}

	snap := a.cfg.Snapshot()
	if ctxLLM, ok := auth.ResolvedLLMFromContext(ctx); ok {
		if ctxLLM.Provider != "" {
			snap.LLMProvider = strings.TrimSpace(ctxLLM.Provider)
		}
		if ctxLLM.BaseURL != "" {
			snap.LLMBaseURL = strings.TrimRight(strings.TrimSpace(ctxLLM.BaseURL), "/")
		}
		if ctxLLM.APIKey != "" && !strings.Contains(ctxLLM.APIKey, "****") {
			snap.LLMAPIKey = strings.TrimSpace(ctxLLM.APIKey)
		}
		if ctxLLM.Model != "" {
			snap.LLMModel = strings.TrimSpace(ctxLLM.Model)
		}
		if ctxLLM.ThinkingLevel != "" {
			snap.ThinkingLevel = tools.NormalizeThinkingLevel(ctxLLM.ThinkingLevel)
		}
		if ctxLLM.Temperature > 0 {
			snap.Temperature = ctxLLM.Temperature
		}
	}
	if req.LLM != nil {
		if p := strings.TrimSpace(req.LLM.Provider); p != "" {
			snap.LLMProvider = p
		}
		if u := strings.TrimRight(strings.TrimSpace(req.LLM.BaseURL), "/"); u != "" {
			snap.LLMBaseURL = u
		}
		if k := strings.TrimSpace(req.LLM.APIKey); k != "" && !strings.Contains(k, "****") {
			snap.LLMAPIKey = k
		}
		if m := strings.TrimSpace(req.LLM.Model); m != "" {
			snap.LLMModel = m
		}
		if tl := tools.NormalizeThinkingLevel(req.LLM.ThinkingLevel); tl != "" {
			snap.ThinkingLevel = tl
		}
		if req.LLM.Temperature != nil && *req.LLM.Temperature >= 0 && *req.LLM.Temperature <= 2 {
			snap.Temperature = *req.LLM.Temperature
		}
	}

	if snap.LLMAPIKey == "" && !strings.Contains(strings.ToLower(snap.LLMBaseURL), "127.0.0.1") && !strings.Contains(strings.ToLower(snap.LLMBaseURL), "localhost") {
		return nil, fmt.Errorf("尚未配置 AI 模型 API Key（请在设置中配置 API Key 或切换为本地 Ollama）")
	}

	oaiMsgs := make([]map[string]any, 0, len(req.Messages)+8)
	for _, m := range req.Messages {
		cp := make(map[string]any, len(m))
		for k, v := range m {
			cp[k] = v
		}
		oaiMsgs = append(oaiMsgs, cp)
	}

	toolsDef := a.AllAssistantToolsFiltered(req.ExcludeTools...)
	if len(req.ExtraTools) > 0 {
		toolsDef = append(toolsDef, req.ExtraTools...)
	}

	sessID := strings.TrimSpace(req.SessionID)
	if sessID == "" {
		sessID = "ext_agent"
	}
	sess := &Session{
		ID:               sessID,
		PermissionPolicy: string(config.PolicySessionAuto),
	}
	tracker := newTurnTracker()

	loopCtx := auth.WithResolvedLLM(ctx, auth.ResolvedLLM{
		ProfileID:     func() string { if req.LLM != nil { return req.LLM.ProfileID }; return "" }(),
		Provider:      snap.LLMProvider,
		BaseURL:       snap.LLMBaseURL,
		APIKey:        snap.LLMAPIKey,
		Model:         snap.LLMModel,
		ThinkingLevel: snap.ThinkingLevel,
		DefaultPolicy: snap.DefaultPolicy,
		Temperature:   snap.Temperature,
	})

	maxRounds := req.MaxRounds
	if maxRounds <= 0 {
		maxRounds = 24
	} else if maxRounds > 48 {
		maxRounds = 48
	}

	var visibleOut strings.Builder
	var accPromptTok, accCompletionTok int64
	var accSumPromptTok, accSumCachedTok int64
	var anyCacheReported bool
	var accCost float64
	var accGenMs int64
	toolCallsCount := 0
	turnStart := time.Now()
	noopEmit := func(StreamEvent) {}
	thinkFilter := &thinkTagFilter{}
	continuations := 0
	loopBreaker := newAgentLoopBreaker()

	emitClean := func(chunk string) {
		if chunk == "" {
			return
		}
		visibleOut.WriteString(chunk)
		if emit != nil {
			emit(StreamEvent{Type: "delta", Data: chunk})
		}
	}

	budgetChars := 140000
	enableCacheKey := true
	if a.runtimeCfg != nil {
		ac := a.runtimeCfg.Assistant()
		if ac.CompactBudgetChars > 0 {
			budgetChars = ac.CompactBudgetChars
		}
		enableCacheKey = ac.EnablePromptCacheKey
	}
	if enableCacheKey && strings.TrimSpace(req.SessionID) != "" {
		loopCtx = WithPromptCacheKey(loopCtx, derivePromptCacheKey(req.OwnerID, req.SessionID))
	}

	for round := 0; round < maxRounds; round++ {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		oaiMsgs = compactOaiToolHistoryIfNeeded(oaiMsgs, budgetChars, 10)

		needRoundSeparator := round > 0 && visibleOut.Len() > 0 && !strings.HasSuffix(visibleOut.String(), "\n")
		roundStreamEmit := func(evt StreamEvent) {
			if evt.Type != "delta" {
				// Never forward reasoning or tool events to the external consumer.
				return
			}
			s, _ := evt.Data.(string)
			clean := thinkFilter.Write(s)
			if clean == "" {
				return
			}
			if needRoundSeparator {
				emitClean("\n\n")
				needRoundSeparator = false
			}
			emitClean(clean)
		}

		deltaText, _, roundCalls, finishReason, usage, err := a.streamOneTurnWithRetry(loopCtx, &snap, oaiMsgs, toolsDef, roundStreamEmit)
		if tail := thinkFilter.Flush(); tail != "" {
			if needRoundSeparator {
				emitClean("\n\n")
				needRoundSeparator = false
			}
			emitClean(tail)
		}

		if usage.PromptTokens > 0 {
			accPromptTok = usage.PromptTokens
			accSumPromptTok += usage.PromptTokens
		}
		if usage.CacheReported {
			anyCacheReported = true
			accSumCachedTok += usage.CachedPromptTokens
		}
		accCompletionTok += usage.CompletionTokens
		accCost += usage.Cost
		accGenMs += usage.GenDurationMs

		if err != nil {
			return nil, err
		}

		if len(roundCalls) == 0 {
			if (finishReason == "length" || finishReason == "eof_truncated") && strings.TrimSpace(deltaText) != "" && continuations < 3 {
				continuations++
				oaiMsgs = append(oaiMsgs, map[string]any{
					"role":    "assistant",
					"content": deltaText,
				}, map[string]any{
					"role":    "user",
					"content": "由于输出长度限制，上段输出尚未完整。请紧接着上一句继续输出剩余内容，不要重复前文。",
				})
				continue
			}
			break
		}

		rawCalls := make([]map[string]any, 0, len(roundCalls))
		for _, tc := range roundCalls {
			rawCalls = append(rawCalls, map[string]any{
				"id":   tc.ID,
				"type": "function",
				"function": map[string]any{
					"name":      tc.Name,
					"arguments": tc.Args,
				},
			})
		}
		asstTurn := map[string]any{
			"role":       "assistant",
			"tool_calls": rawCalls,
		}
		cleanRoundText := StripInlineThinkTags(deltaText)
		if strings.TrimSpace(cleanRoundText) != "" {
			asstTurn["content"] = cleanRoundText
		}
		oaiMsgs = append(oaiMsgs, asstTurn)

		if len(roundCalls) > 1 {
			// Check if entire round is side-effect-free read-only tools -> run bounded parallel (max 4)
			allRead := true
			for _, tc := range roundCalls {
				if !isParallelReadOnlyTool(tc.Name) {
					allRead = false
					break
				}
			}
			if allRead {
				results := make([]string, len(roundCalls))
				failed := make([]bool, len(roundCalls))
				sem := make(chan struct{}, 4)
				var wg sync.WaitGroup
				for idx := range roundCalls {
					i := idx
					tc := roundCalls[i]
					wg.Add(1)
					go func() {
						defer wg.Done()
						sem <- struct{}{}
						defer func() { <-sem }()
						repairedArgs := repairToolJSON(tc.Args)
						var outStr string
						var execErr error
						handled := false
						if req.ExtraToolHandler != nil {
							outStr, handled, execErr = req.ExtraToolHandler(loopCtx, tc.Name, repairedArgs)
						}
						if !handled {
							outStr, _, _, execErr = a.executeAssistantTool(loopCtx, req.OwnerID, sess, tc.ID, tc.Name, repairedArgs, noopEmit, tracker)
						}
						if execErr != nil {
							failed[i] = true
							outStr = fmt.Sprintf(`{"ok":false,"error":%q}`, execErr.Error())
						}
						results[i] = capFreshToolOutput(tc.Name, outStr)
					}()
				}
				wg.Wait()
				for idx := range roundCalls {
					toolCallsCount++
					content := results[idx]
					if hint := loopBreaker.record(roundCalls[idx].Name, roundCalls[idx].Args, failed[idx]); hint != "" {
						content += "\n" + hint
					}
					oaiMsgs = append(oaiMsgs, map[string]any{
						"role":         "tool",
						"tool_call_id": roundCalls[idx].ID,
						"content":      content,
					})
				}
				roundCalls = nil
			}
		}

		for idx := range roundCalls {
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			tc := &roundCalls[idx]
			toolCallsCount++
			repairedArgs := repairToolJSON(tc.Args)
			var toolOutStr string
			var execErr error
			handled := false
			if req.ExtraToolHandler != nil {
				toolOutStr, handled, execErr = req.ExtraToolHandler(loopCtx, tc.Name, repairedArgs)
			}
			if !handled {
				toolOutStr, _, _, execErr = a.executeAssistantTool(loopCtx, req.OwnerID, sess, tc.ID, tc.Name, repairedArgs, noopEmit, tracker)
			}
			if execErr != nil {
				toolOutStr = fmt.Sprintf(`{"ok":false,"error":%q}`, execErr.Error())
			}
			capped := capFreshToolOutput(tc.Name, toolOutStr)
			if hint := loopBreaker.record(tc.Name, repairedArgs, execErr != nil); hint != "" {
				capped += "\n" + hint
			}
			oaiMsgs = append(oaiMsgs, map[string]any{
				"role":         "tool",
				"tool_call_id": tc.ID,
				"content":      capped,
			})
		}

		if round == maxRounds-1 {
			oaiMsgs = compactOaiToolHistory(oaiMsgs, 4)
			oaiMsgs = append(oaiMsgs, map[string]any{
				"role":    "user",
				"content": "已连续完成工具操作。请不再调用工具，直接用简洁清晰的教学语言向学生呈现结果与下一步引导。",
			})
			sumStreamEmit := func(evt StreamEvent) {
				if evt.Type != "delta" {
					return
				}
				s, _ := evt.Data.(string)
				if clean := thinkFilter.Write(s); clean != "" {
					emitClean(clean)
				}
			}
			_, _, _, _, sumUsage, sumErr := a.streamOneTurnWithRetry(loopCtx, &snap, oaiMsgs, nil, sumStreamEmit)
			if tail := thinkFilter.Flush(); tail != "" {
				emitClean(tail)
			}
			if sumUsage.PromptTokens > 0 {
				accPromptTok = sumUsage.PromptTokens
				accSumPromptTok += sumUsage.PromptTokens
			}
			if sumUsage.CacheReported {
				anyCacheReported = true
				accSumCachedTok += sumUsage.CachedPromptTokens
			}
			accCompletionTok += sumUsage.CompletionTokens
			accCost += sumUsage.Cost
			accGenMs += sumUsage.GenDurationMs
			if sumErr != nil {
				return nil, sumErr
			}
		}
	}

	finalText := strings.TrimSpace(StripInlineThinkTags(visibleOut.String()))

	inTok := accPromptTok
	if inTok <= 0 {
		for _, pm := range oaiMsgs {
			if raw, err := json.Marshal(pm["content"]); err == nil {
				inTok += EstimateTextTokens(string(raw))
			}
		}
	}
	outTok := accCompletionTok
	if outTok <= 0 {
		outTok = EstimateTextTokens(finalText)
	}
	durMs := time.Since(turnStart).Milliseconds()
	if durMs < 1 {
		durMs = 1
	}
	genMs := accGenMs
	if genMs <= 0 {
		genMs = durMs
	}
	tps := 0.0
	if outTok > 0 && genMs > 0 {
		tps = math.Round((float64(outTok)/(float64(genMs)/1000.0))*10) / 10
	}
	metrics := TurnMetrics{
		PromptTokens:       inTok,
		CachedPromptTokens: accSumCachedTok,
		CacheHitRate:       computeCacheHitRate(accSumPromptTok, accSumCachedTok, anyCacheReported),
		CompletionTokens:   outTok,
		TotalTokens:        inTok + outTok,
		TokensPerSec:       tps,
		Cost:               EstimateModelCostCNY(snap.LLMModel, inTok, outTok, accCost),
		DurationMs:         durMs,
		ToolCallsCount:     toolCallsCount,
		Model:              snap.LLMModel,
		ProfileID:          func() string { if req.LLM != nil { return strings.TrimSpace(req.LLM.ProfileID) }; return "" }(),
		CreatedAt:          time.Now().UTC().Format(time.RFC3339),
	}
	if a.usageHook != nil && metrics.ProfileID != "" && metrics.TotalTokens > 0 {
		a.usageHook(req.OwnerID, metrics.ProfileID, metrics.TotalTokens)
	}

	return &ExternalAgentResult{
		Content:        finalText,
		ToolCallsCount: toolCallsCount,
		Metrics:        metrics,
	}, nil
}

// StripInlineThinkTags removes complete or partial <think>...</think> and
// <thought>...</thought> blocks from finalized assistant text.
func StripInlineThinkTags(raw string) string {
	out := raw
	for _, pair := range [][2]string{{"<think>", "</think>"}, {"<thought>", "</thought>"}} {
		openTag, closeTag := pair[0], pair[1]
		for {
			lo := strings.ToLower(out)
			idx := strings.Index(lo, openTag)
			if idx < 0 {
				break
			}
			end := strings.Index(lo[idx+len(openTag):], closeTag)
			if end < 0 {
				out = out[:idx]
				break
			}
			after := out[idx+len(openTag)+end+len(closeTag):]
			after = strings.TrimLeft(after, "\r\n")
			out = out[:idx] + after
		}
	}
	return out
}

// thinkTagFilter suppresses inline <think>...</think> and <thought>...</thought>
// segments across arbitrary SSE delta chunk boundaries.
type thinkTagFilter struct {
	buf             string
	inThink         bool
	closeTag        string
	trimLeadingLF   bool
}

func (f *thinkTagFilter) Write(chunk string) string {
	if chunk == "" {
		return ""
	}
	f.buf += chunk
	var out strings.Builder
	openTags := []string{"<think>", "<thought>"}

	for len(f.buf) > 0 {
		if f.inThink {
			lo := strings.ToLower(f.buf)
			idx := strings.Index(lo, f.closeTag)
			if idx >= 0 {
				f.buf = f.buf[idx+len(f.closeTag):]
				f.inThink = false
				f.closeTag = ""
				f.trimLeadingLF = true
				continue
			}
			// Keep at most len(closeTag)-1 trailing bytes in case close tag splits across chunks.
			keep := len(f.closeTag) - 1
			if len(f.buf) > keep {
				f.buf = f.buf[len(f.buf)-keep:]
			}
			break
		}

		if f.trimLeadingLF {
			trimmed := strings.TrimLeft(f.buf, "\r\n")
			if len(trimmed) < len(f.buf) {
				f.buf = trimmed
				if len(f.buf) == 0 {
					break
				}
			}
			if !strings.HasPrefix(f.buf, "\r") && !strings.HasPrefix(f.buf, "\n") {
				f.trimLeadingLF = false
			}
		}

		lo := strings.ToLower(f.buf)
		firstIdx := -1
		matchedOpen := ""
		matchedClose := ""
		for _, ot := range openTags {
			if idx := strings.Index(lo, ot); idx >= 0 && (firstIdx < 0 || idx < firstIdx) {
				firstIdx = idx
				matchedOpen = ot
				if ot == "<think>" {
					matchedClose = "</think>"
				} else {
					matchedClose = "</thought>"
				}
			}
		}
		if firstIdx >= 0 {
			if firstIdx > 0 {
				out.WriteString(f.buf[:firstIdx])
			}
			f.buf = f.buf[firstIdx+len(matchedOpen):]
			f.inThink = true
			f.closeTag = matchedClose
			continue
		}

		// Hold any trailing suffix that is a valid prefix of "<think>" or "<thought>".
		holdLen := partialPrefixSuffixLen(lo, openTags)
		emitLen := len(f.buf) - holdLen
		if emitLen > 0 {
			out.WriteString(f.buf[:emitLen])
			f.buf = f.buf[emitLen:]
		}
		break
	}
	return out.String()
}

func (f *thinkTagFilter) Flush() string {
	if f.inThink || f.buf == "" {
		f.buf = ""
		return ""
	}
	rest := StripInlineThinkTags(f.buf)
	if f.trimLeadingLF {
		rest = strings.TrimLeft(rest, "\r\n")
		f.trimLeadingLF = false
	}
	f.buf = ""
	return rest
}

func partialPrefixSuffixLen(s string, tags []string) int {
	best := 0
	for _, tag := range tags {
		maxCheck := len(tag) - 1
		if maxCheck > len(s) {
			maxCheck = len(s)
		}
		for n := maxCheck; n >= 1; n-- {
			if strings.HasSuffix(s, tag[:n]) {
				if n > best {
					best = n
				}
				break
			}
		}
	}
	return best
}
