package tools

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	// DefaultPerKeyLLMConcurrency stays well below typical upstream per-key limits (e.g. 10)
	// so multi-step assistant turns, vision conversion batches, and concurrent sessions never trigger 429 spikes.
	DefaultPerKeyLLMConcurrency = 4
	defaultLLMRetryAttempts     = 5
)

type credentialBucket struct {
	mu            sync.Mutex
	inFlight      int
	limit         int
	cooldownUntil time.Time
	successStreak int
	notify        chan struct{}
}

// LLMRateGate bounds simultaneous in-flight LLM requests per API credential and applies adaptive 429 backoff.
type LLMRateGate struct {
	mu        sync.Mutex
	baseLimit int
	buckets   map[string]*credentialBucket
}

// NewLLMRateGate creates a concurrency gate with the specified per-credential cap.
func NewLLMRateGate(perKeyLimit int) *LLMRateGate {
	if perKeyLimit <= 0 {
		perKeyLimit = DefaultPerKeyLLMConcurrency
	}
	return &LLMRateGate{
		baseLimit: perKeyLimit,
		buckets:   make(map[string]*credentialBucket),
	}
}

var defaultLLMRateGate = NewLLMRateGate(DefaultPerKeyLLMConcurrency)

func DefaultGate() *LLMRateGate {
	return defaultLLMRateGate
}

func credentialKey(baseURL, apiKey string) string {
	normURL := strings.TrimRight(strings.ToLower(strings.TrimSpace(baseURL)), "/")
	normKey := strings.TrimSpace(apiKey)
	sum := sha256.Sum256([]byte(normURL + "|" + normKey))
	return hex.EncodeToString(sum[:16])
}

func (g *LLMRateGate) bucket(baseURL, apiKey string) *credentialBucket {
	k := credentialKey(baseURL, apiKey)
	g.mu.Lock()
	defer g.mu.Unlock()
	b, ok := g.buckets[k]
	if !ok {
		b = &credentialBucket{
			limit:  g.baseLimit,
			notify: make(chan struct{}),
		}
		g.buckets[k] = b
	}
	return b
}

// SetBaseLimit adjusts the ceiling used for new and existing credential buckets (primarily for configuration/tests).
func (g *LLMRateGate) SetBaseLimit(limit int) {
	if limit <= 0 {
		limit = 1
	}
	g.mu.Lock()
	g.baseLimit = limit
	buckets := make([]*credentialBucket, 0, len(g.buckets))
	for _, b := range g.buckets {
		buckets = append(buckets, b)
	}
	g.mu.Unlock()

	for _, b := range buckets {
		b.mu.Lock()
		b.limit = limit
		b.broadcastLocked()
		b.mu.Unlock()
	}
}

func (b *credentialBucket) broadcastLocked() {
	if b.notify != nil {
		close(b.notify)
	}
	b.notify = make(chan struct{})
}

func sleepWithContext(ctx context.Context, d time.Duration) error {
	if d <= 0 {
		return nil
	}
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}

// Acquire blocks until any active 429 cooldown expires and a concurrency slot opens for the given credential.
func (g *LLMRateGate) Acquire(ctx context.Context, baseURL, apiKey string) (func(), error) {
	b := g.bucket(baseURL, apiKey)
	for {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		b.mu.Lock()
		now := time.Now()
		if !b.cooldownUntil.IsZero() && now.Before(b.cooldownUntil) {
			wait := b.cooldownUntil.Sub(now)
			b.mu.Unlock()
			if err := sleepWithContext(ctx, wait); err != nil {
				return nil, err
			}
			continue
		}
		if b.limit < 1 {
			b.limit = 1
		}
		if b.inFlight < b.limit {
			b.inFlight++
			b.mu.Unlock()
			var once sync.Once
			return func() {
				once.Do(func() {
					b.mu.Lock()
					if b.inFlight > 0 {
						b.inFlight--
					}
					b.broadcastLocked()
					b.mu.Unlock()
				})
			}, nil
		}
		ch := b.notify
		b.mu.Unlock()

		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-ch:
		}
	}
}

// NoteRateLimit drops the bucket's concurrency ceiling temporarily and enforces a cooldown deadline.
func (g *LLMRateGate) NoteRateLimit(baseURL, apiKey string, retryAfter time.Duration) {
	b := g.bucket(baseURL, apiKey)
	if retryAfter <= 0 {
		retryAfter = 1500 * time.Millisecond
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.limit > 1 {
		next := b.limit / 2
		if next < 1 {
			next = 1
		}
		b.limit = next
	}
	b.successStreak = 0
	deadline := time.Now().Add(retryAfter)
	if deadline.After(b.cooldownUntil) {
		b.cooldownUntil = deadline
	}
}

// NoteSuccess records a successful request and gradually restores reduced concurrency headroom.
func (g *LLMRateGate) NoteSuccess(baseURL, apiKey string) {
	b := g.bucket(baseURL, apiKey)
	g.mu.Lock()
	maxLimit := g.baseLimit
	g.mu.Unlock()

	b.mu.Lock()
	defer b.mu.Unlock()
	b.successStreak++
	if b.limit < maxLimit && b.successStreak >= 3 {
		b.limit++
		b.successStreak = 0
		b.broadcastLocked()
	}
}

// Stats returns current (inFlight, limit) for observability and tests.
func (g *LLMRateGate) Stats(baseURL, apiKey string) (int, int) {
	b := g.bucket(baseURL, apiKey)
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.inFlight, b.limit
}

// ComputeLLMRetryDelay derives jittered exponential backoff honoring any upstream Retry-After header.
func ComputeLLMRetryDelay(h http.Header, attempt int) time.Duration {
	if h != nil {
		if ra := strings.TrimSpace(h.Get("Retry-After")); ra != "" {
			if secs, err := strconv.Atoi(ra); err == nil && secs > 0 {
				d := time.Duration(secs)*time.Second + time.Duration(100+rand.Intn(350))*time.Millisecond
				if d > 30*time.Second {
					return 30 * time.Second
				}
				return d
			}
			if t, err := http.ParseTime(ra); err == nil {
				if d := time.Until(t); d > 0 {
					if d > 30*time.Second {
						return 30 * time.Second
					}
					return d + 150*time.Millisecond
				}
			}
		}
	}
	if attempt < 0 {
		attempt = 0
	}
	baseMs := 1200 << attempt
	if baseMs > 18000 {
		baseMs = 18000
	}
	jitter := rand.Intn(500)
	return time.Duration(baseMs+jitter) * time.Millisecond
}

func isRetryableLLMStatus(code int) bool {
	return code == http.StatusTooManyRequests ||
		code == http.StatusRequestTimeout ||
		code == http.StatusInternalServerError ||
		code == http.StatusBadGateway ||
		code == http.StatusServiceUnavailable ||
		code == http.StatusGatewayTimeout
}

// DoLLMJSONWithRetry executes a non-streaming LLM request under the per-credential gate with 429/5xx backoff.
func DoLLMJSONWithRetry(
	ctx context.Context,
	client *http.Client,
	baseURL, apiKey string,
	maxBodyBytes int64,
	buildReq func(context.Context) (*http.Request, error),
) (int, []byte, error) {
	if client == nil {
		client = http.DefaultClient
	}
	if maxBodyBytes <= 0 {
		maxBodyBytes = 1024 * 1024
	}
	var lastErr error
	for attempt := 0; attempt < defaultLLMRetryAttempts; attempt++ {
		release, err := defaultLLMRateGate.Acquire(ctx, baseURL, apiKey)
		if err != nil {
			return 0, nil, err
		}
		req, err := buildReq(ctx)
		if err != nil {
			release()
			return 0, nil, err
		}
		resp, err := client.Do(req)
		if err != nil {
			release()
			lastErr = err
			if ctx.Err() != nil || attempt+1 >= defaultLLMRetryAttempts {
				return 0, nil, err
			}
			if sErr := sleepWithContext(ctx, ComputeLLMRetryDelay(nil, attempt)); sErr != nil {
				return 0, nil, sErr
			}
			continue
		}
		raw, rErr := io.ReadAll(io.LimitReader(resp.Body, maxBodyBytes))
		_ = resp.Body.Close()
		release()

		if resp.StatusCode < 400 {
			defaultLLMRateGate.NoteSuccess(baseURL, apiKey)
			return resp.StatusCode, raw, rErr
		}

		msg := strings.TrimSpace(string(raw))
		if len(msg) > 240 {
			msg = msg[:240]
		}
		lastErr = fmt.Errorf("LLM API HTTP %d: %s", resp.StatusCode, msg)

		if isRetryableLLMStatus(resp.StatusCode) && attempt+1 < defaultLLMRetryAttempts && ctx.Err() == nil {
			wait := ComputeLLMRetryDelay(resp.Header, attempt)
			if resp.StatusCode == http.StatusTooManyRequests {
				defaultLLMRateGate.NoteRateLimit(baseURL, apiKey, wait)
			}
			if sErr := sleepWithContext(ctx, wait); sErr != nil {
				return resp.StatusCode, raw, sErr
			}
			continue
		}
		return resp.StatusCode, raw, lastErr
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("LLM API request exhausted retries")
	}
	return 0, nil, lastErr
}

// DoLLMStreamWithRetry opens an SSE/streaming LLM response under the per-credential gate.
// When err == nil, the caller MUST invoke the returned release callback once streaming finishes or closes.
func DoLLMStreamWithRetry(
	ctx context.Context,
	client *http.Client,
	baseURL, apiKey string,
	buildReq func(context.Context) (*http.Request, error),
) (*http.Response, func(), error) {
	if client == nil {
		client = http.DefaultClient
	}
	var lastErr error
	for attempt := 0; attempt < defaultLLMRetryAttempts; attempt++ {
		release, err := defaultLLMRateGate.Acquire(ctx, baseURL, apiKey)
		if err != nil {
			return nil, nil, err
		}
		req, err := buildReq(ctx)
		if err != nil {
			release()
			return nil, nil, err
		}
		resp, err := client.Do(req)
		if err != nil {
			release()
			lastErr = err
			if ctx.Err() != nil || attempt+1 >= defaultLLMRetryAttempts {
				return nil, nil, err
			}
			if sErr := sleepWithContext(ctx, ComputeLLMRetryDelay(nil, attempt)); sErr != nil {
				return nil, nil, sErr
			}
			continue
		}

		if resp.StatusCode < 400 {
			defaultLLMRateGate.NoteSuccess(baseURL, apiKey)
			return resp, release, nil
		}

		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		_ = resp.Body.Close()
		release()

		msg := strings.TrimSpace(string(raw))
		if len(msg) > 280 {
			msg = msg[:280]
		}
		lastErr = fmt.Errorf("LLM API HTTP %d: %s", resp.StatusCode, msg)

		if isRetryableLLMStatus(resp.StatusCode) && attempt+1 < defaultLLMRetryAttempts && ctx.Err() == nil {
			wait := ComputeLLMRetryDelay(resp.Header, attempt)
			if resp.StatusCode == http.StatusTooManyRequests {
				defaultLLMRateGate.NoteRateLimit(baseURL, apiKey, wait)
			}
			if sErr := sleepWithContext(ctx, wait); sErr != nil {
				return nil, nil, sErr
			}
			continue
		}
		return nil, nil, lastErr
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("LLM API stream exhausted retries")
	}
	return nil, nil, lastErr
}

// NormalizeThinkingLevel maps user-facing thinking settings to canonical levels.
func NormalizeThinkingLevel(level string) string {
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

// ApplyThinkingToPayload injects provider-compatible reasoning/thinking parameters when thinkingLevel is explicit.
// Returns true if any thinking parameter was added.
func ApplyThinkingToPayload(body map[string]any, baseURL, model, thinkingLevel string) bool {
	lvl := NormalizeThinkingLevel(thinkingLevel)
	if body == nil || lvl == "" || lvl == "auto" {
		return false
	}
	targetHint := strings.ToLower(strings.TrimSpace(baseURL) + " " + strings.TrimSpace(model))
	isDashScope := strings.Contains(targetHint, "dashscope")
	isBigModel := strings.Contains(targetHint, "bigmodel.cn") || strings.Contains(targetHint, "zhipuai")

	if lvl == "off" {
		if isDashScope {
			body["enable_thinking"] = false
			return true
		}
		if isBigModel {
			body["thinking"] = map[string]any{"type": "disabled"}
			return true
		}
		body["reasoning_effort"] = "none"
		return true
	}

	body["reasoning_effort"] = lvl
	if isDashScope {
		body["enable_thinking"] = true
	} else if isBigModel {
		body["thinking"] = map[string]any{"type": "enabled"}
	}
	return true
}

// StripThinkingFromPayload removes injected thinking/reasoning flags for 400 fallback compatibility.
func StripThinkingFromPayload(body map[string]any) {
	if body == nil {
		return
	}
	delete(body, "reasoning_effort")
	delete(body, "enable_thinking")
	delete(body, "thinking")
}

// DoLLMChatJSON marshals a /chat/completions JSON payload with thinking settings and automatically strips them if rejected with HTTP 400.
func DoLLMChatJSON(
	ctx context.Context,
	client *http.Client,
	baseURL, apiKey, thinkingLevel string,
	maxBodyBytes int64,
	payload map[string]any,
) (int, []byte, error) {
	modelStr, _ := payload["model"].(string)
	appliedThinking := ApplyThinkingToPayload(payload, baseURL, modelStr, thinkingLevel)
	endpoint := strings.TrimRight(strings.TrimSpace(baseURL), "/") + "/chat/completions"

	send := func() (int, []byte, error) {
		rawBody, _ := json.Marshal(payload)
		return DoLLMJSONWithRetry(ctx, client, baseURL, apiKey, maxBodyBytes, func(c context.Context) (*http.Request, error) {
			r, rErr := http.NewRequestWithContext(c, http.MethodPost, endpoint, bytes.NewReader(rawBody))
			if rErr != nil {
				return nil, rErr
			}
			r.Header.Set("Content-Type", "application/json")
			if strings.TrimSpace(apiKey) != "" {
				r.Header.Set("Authorization", "Bearer "+apiKey)
			}
			return r, nil
		})
	}

	status, rawResp, err := send()
	if appliedThinking && (status == http.StatusBadRequest || (err != nil && strings.Contains(err.Error(), "HTTP 400"))) {
		StripThinkingFromPayload(payload)
		return send()
	}
	return status, rawResp, err
}
