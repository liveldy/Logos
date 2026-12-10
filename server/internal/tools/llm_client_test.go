package tools

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestLLMRateGate_ConcurrencyCapAnd429AdaptiveRecovery(t *testing.T) {
	gate := NewLLMRateGate(3)
	var cur, peak int32
	var wg sync.WaitGroup

	for i := 0; i < 12; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			rel, err := gate.Acquire(context.Background(), "https://api.example.com/v1", "sk-test-key")
			if err != nil {
				t.Errorf("Acquire failed: %v", err)
				return
			}
			now := atomic.AddInt32(&cur, 1)
			for {
				prev := atomic.LoadInt32(&peak)
				if now <= prev || atomic.CompareAndSwapInt32(&peak, prev, now) {
					break
				}
			}
			time.Sleep(15 * time.Millisecond)
			atomic.AddInt32(&cur, -1)
			rel()
		}()
	}
	wg.Wait()
	if peak > 3 {
		t.Fatalf("expected max concurrency <= 3, saw peak=%d", peak)
	}

	// Rate limit notice should cut limit and enforce cooldown before reopening headroom on successes
	gate.NoteRateLimit("https://api.example.com/v1", "sk-test-key", 60*time.Millisecond)
	_, limAfterRL := gate.Stats("https://api.example.com/v1", "sk-test-key")
	if limAfterRL != 1 {
		t.Fatalf("expected halved concurrency limit=1 after 429 from 3, got %d", limAfterRL)
	}
	start := time.Now()
	rel, err := gate.Acquire(context.Background(), "https://api.example.com/v1", "sk-test-key")
	if err != nil {
		t.Fatalf("Acquire after cooldown failed: %v", err)
	}
	rel()
	if time.Since(start) < 40*time.Millisecond {
		t.Fatalf("expected Acquire to honor rate-limit cooldown, elapsed=%v", time.Since(start))
	}

	for i := 0; i < 6; i++ {
		gate.NoteSuccess("https://api.example.com/v1", "sk-test-key")
	}
	_, restoredLim := gate.Stats("https://api.example.com/v1", "sk-test-key")
	if restoredLim < 3 {
		t.Fatalf("expected limit restored to 3 after successes, got %d", restoredLim)
	}
}

func TestDoLLMJSONAndStream_RetryOnHTTP429(t *testing.T) {
	var attempts int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := atomic.AddInt32(&attempts, 1)
		if n <= 2 {
			w.Header().Set("Retry-After", "1")
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte(`{"error":{"message":"达到用户并发上限(10)","type":"error","code":"rate_limit_exceeded"}}`))
			return
		}
		if r.URL.Path == "/stream" {
			w.Header().Set("Content-Type", "text/event-stream")
			_, _ = w.Write([]byte("data: {\"choices\":[{\"delta\":{\"content\":\"ok\"}}]}\n\ndata: [DONE]\n\n"))
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"ok\":true}"}}]}`))
	}))
	defer srv.Close()

	// Verify JSON helper retries 429 cleanly
	code, raw, err := DoLLMJSONWithRetry(context.Background(), srv.Client(), srv.URL, "sk-429", 65536, func(c context.Context) (*http.Request, error) {
		return http.NewRequestWithContext(c, http.MethodPost, srv.URL+"/json", nil)
	})
	if err != nil || code != 200 || len(raw) == 0 {
		t.Fatalf("expected DoLLMJSONWithRetry to recover from 429, code=%d err=%v raw=%s", code, err, string(raw))
	}
	if atomic.LoadInt32(&attempts) != 3 {
		t.Fatalf("expected 3 attempts, got %d", atomic.LoadInt32(&attempts))
	}

	// Verify Stream helper retries 429 and holds slot until released
	atomic.StoreInt32(&attempts, 0)
	resp, release, err := DoLLMStreamWithRetry(context.Background(), srv.Client(), srv.URL, "sk-429-stream", func(c context.Context) (*http.Request, error) {
		return http.NewRequestWithContext(c, http.MethodPost, srv.URL+"/stream", nil)
	})
	if err != nil {
		t.Fatalf("expected DoLLMStreamWithRetry to recover from 429, err=%v", err)
	}
	inFlight, _ := DefaultGate().Stats(srv.URL, "sk-429-stream")
	if inFlight != 1 {
		t.Fatalf("expected active stream slot held (inFlight=1), got %d", inFlight)
	}
	bodyBytes, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	release()
	if inFlightAfter, _ := DefaultGate().Stats(srv.URL, "sk-429-stream"); inFlightAfter != 0 {
		t.Fatalf("expected stream slot released (inFlight=0), got %d", inFlightAfter)
	}
	if len(bodyBytes) == 0 {
		t.Fatalf("expected non-empty stream payload")
	}
}

func TestDoLLMChatJSON_ThinkingAnd400Fallback(t *testing.T) {
	var calls int32
	var seenEffort string
	var secondHasEffort bool

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := atomic.AddInt32(&calls, 1)
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		if n == 1 {
			seenEffort, _ = body["reasoning_effort"].(string)
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"error":{"message":"Unrecognized request argument supplied: reasoning_effort"}}`))
			return
		}
		_, secondHasEffort = body["reasoning_effort"]
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"ok"}}]}`))
	}))
	defer srv.Close()

	code, raw, err := DoLLMChatJSON(context.Background(), srv.Client(), srv.URL, "sk-think", "high", 65536, map[string]any{
		"model": "gpt-4o-mini",
		"messages": []map[string]string{
			{"role": "user", "content": "hi"},
		},
	})
	if err != nil || code != 200 || !json.Valid(raw) {
		t.Fatalf("expected fallback recovery on HTTP 400, got code=%d err=%v raw=%s", code, err, string(raw))
	}
	if seenEffort != "high" {
		t.Fatalf("expected initial request to carry reasoning_effort=high, got %q", seenEffort)
	}
	if secondHasEffort || atomic.LoadInt32(&calls) != 2 {
		t.Fatalf("expected retry without reasoning_effort, calls=%d secondHasEffort=%v", calls, secondHasEffort)
	}
}
