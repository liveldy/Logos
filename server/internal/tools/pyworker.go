package tools

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os/exec"
	"sync"
	"time"

	"logos-server/internal/config"
)

// PyWorker manages a persistent local Python HTTP worker subprocess for OCR and Python-based scientific diagrams.
type PyWorker struct {
	mu      sync.Mutex
	cfg     *config.Config
	cmd     *exec.Cmd
	baseURL string
	client  *http.Client
}

func NewPyWorker(cfg *config.Config) *PyWorker {
	snap := cfg.Snapshot()
	return &PyWorker{
		cfg:     cfg,
		baseURL: fmt.Sprintf("http://127.0.0.1:%d", snap.WorkerPort),
		client: &http.Client{
			Timeout: 600 * time.Second,
		},
	}
}

func (w *PyWorker) BaseURL() string {
	return w.baseURL
}

func (w *PyWorker) SetBaseURL(rawURL string) {
	w.baseURL = rawURL
}

func (w *PyWorker) Healthy(ctx context.Context) bool {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, w.baseURL+"/health", nil)
	if err != nil {
		return false
	}
	c := &http.Client{Timeout: 2 * time.Second}
	resp, err := c.Do(req)
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode == http.StatusOK
}

func (w *PyWorker) EnsureStarted(ctx context.Context) error {
	if w.Healthy(ctx) {
		return nil
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	if w.Healthy(ctx) {
		return nil
	}

	snap := w.cfg.Snapshot()
	if snap.PythonExe == "" || snap.WorkerScript == "" {
		return fmt.Errorf("Python worker runtime not configured (python=%q, script=%q)", snap.PythonExe, snap.WorkerScript)
	}

	if w.cmd != nil && w.cmd.Process != nil {
		_ = w.cmd.Process.Kill()
		w.cmd = nil
	}

	cmd := exec.Command(snap.PythonExe, snap.WorkerScript, "serve", "--host", "127.0.0.1", "--port", fmt.Sprintf("%d", snap.WorkerPort))
	hideWindow(cmd)
	// Silence stdout/stderr into discard or buffer; let Go own lifecycle cleanly
	var errBuf bytes.Buffer
	cmd.Stderr = &errBuf
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("failed to start python worker: %w", err)
	}
	w.cmd = cmd

	// Wait up to 8s for /health
	deadline := time.Now().Add(8 * time.Second)
	for time.Now().Before(deadline) {
		if w.Healthy(ctx) {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(150 * time.Millisecond):
		}
	}
	return fmt.Errorf("python worker did not become healthy in time: %s", errBuf.String())
}

func (w *PyWorker) PostJSON(ctx context.Context, path string, payload any) (map[string]any, error) {
	if err := w.EnsureStarted(ctx); err != nil {
		return nil, err
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, w.baseURL+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := w.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	var out map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("invalid worker response: %s", string(raw))
	}
	if ok, _ := out["ok"].(bool); !ok {
		errMsg, _ := out["error"].(string)
		if errMsg == "" {
			errMsg = string(raw)
		}
		return nil, fmt.Errorf("worker error: %s", errMsg)
	}
	return out, nil
}

func (w *PyWorker) Close() {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.cmd != nil && w.cmd.Process != nil {
		_ = w.cmd.Process.Kill()
		_, _ = w.cmd.Process.Wait()
		w.cmd = nil
	}
}
