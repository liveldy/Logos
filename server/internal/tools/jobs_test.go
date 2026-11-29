package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"logos-server/internal/audit"
	"logos-server/internal/config"
	"logos-server/internal/db"
)

func TestChunkedPDFConvertJobProgressAndCancellation(t *testing.T) {
	tmpDir := t.TempDir()
	t.Setenv("LOGOS_DATA_DIR", tmpDir)

	cfg, err := config.Load(tmpDir)
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	store, err := db.Open(tmpDir)
	if err != nil {
		t.Fatalf("db.Open: %v", err)
	}
	defer store.Close()

	_, uploadsDir, _ := cfg.UserDirs("u1")
	pdfPath := filepath.Join(uploadsDir, "large_book.pdf")
	if err := os.WriteFile(pdfPath, []byte("%PDF-1.4\n%mock\n"), 0o644); err != nil {
		t.Fatalf("write mock pdf: %v", err)
	}

	var batchSizes []int
	var mu sync.Mutex
	var delayPerBatch atomic.Int64

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/health":
			_, _ = w.Write([]byte(`{"ok":true}`))
		case "/pdf_info":
			idx := make([]int, 25)
			for i := range idx {
				idx[i] = i
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ok":               true,
				"total_pages":      25,
				"selected_indices": idx,
			})
		case "/convert":
			var req struct {
				PageIndices []int `json:"page_indices"`
			}
			_ = json.NewDecoder(r.Body).Decode(&req)
			mu.Lock()
			batchSizes = append(batchSizes, len(req.PageIndices))
			mu.Unlock()
			if d := delayPerBatch.Load(); d > 0 {
				time.Sleep(time.Duration(d) * time.Millisecond)
			}
			first := 0
			last := 0
			if len(req.PageIndices) > 0 {
				first = req.PageIndices[0] + 1
				last = req.PageIndices[len(req.PageIndices)-1] + 1
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"ok":             true,
				"markdown":       fmt.Sprintf("## Pages %d-%d\n", first, last),
				"engine_used":    "PyMuPDF4LLM Batched",
				"selected_pages": req.PageIndices,
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	pyWorker := NewPyWorker(cfg)
	pyWorker.baseURL = srv.URL

	reg := NewRegistry(store)
	docConv := NewDocConverterTool(cfg, pyWorker, nil, nil)
	logger := audit.NewLogger(store)
	mgr := NewConvertJobManager(store, reg, docConv, logger)

	var seenCompleted atomic.Bool
	mgr.SetUpdateHook(func(ownerID string, job *ToolJob) {
		if ownerID == "u1" && job != nil && job.Status == "completed" && job.Progress == 100 {
			seenCompleted.Store(true)
		}
	})

	// 1. Multi-batch completion (25 pages -> 10, 10, 5 batches)
	raw, _ := json.Marshal(map[string]any{
		"file_path":        pdfPath,
		"filename":         "large_book.pdf",
		"mode":             "auto",
		"convert_diagrams": false,
	})
	job, err := mgr.StartDocConvertJob(context.Background(), "u1", "127.0.0.1", raw)
	if err != nil {
		t.Fatalf("StartDocConvertJob failed: %v", err)
	}

	deadline := time.Now().Add(4 * time.Second)
	var doneJob *ToolJob
	var lastJob *ToolJob
	for time.Now().Before(deadline) {
		j, gErr := mgr.GetJob("u1", job.ID)
		if gErr == nil {
			lastJob = j
			if j.Status == "completed" {
				doneJob = j
				break
			}
			if j.Status == "error" || j.Status == "canceled" {
				t.Fatalf("unexpected terminal status %q: err=%q job=%+v", j.Status, j.Error, j)
			}
		}
		time.Sleep(20 * time.Millisecond)
	}
	if doneJob == nil || doneJob.Result == nil {
		t.Fatalf("expected completed batched convert job with result, got %+v (lastJob=%+v)", doneJob, lastJob)
	}
	if !seenCompleted.Load() {
		t.Fatalf("expected completion progress hook callback")
	}
	mu.Lock()
	gotBatches := append([]int(nil), batchSizes...)
	mu.Unlock()
	if len(gotBatches) != 3 || gotBatches[0] != 10 || gotBatches[1] != 10 || gotBatches[2] != 5 {
		t.Fatalf("expected 3 chunks [10 10 5] for 25 pages, got %v", gotBatches)
	}
	for _, want := range []string{"Pages 1-10", "Pages 11-20", "Pages 21-25"} {
		if !strings.Contains(doneJob.Result.MarkdownSnippet, want) {
			t.Fatalf("expected merged snippet to contain %q, got: %s", want, doneJob.Result.MarkdownSnippet)
		}
	}

	// Owner isolation: u2 cannot read u1's job or active job
	if _, err := mgr.GetJob("u2", job.ID); err == nil {
		t.Fatalf("expected error reading another owner's job")
	}
	if activeOther, err := mgr.GetLatestActiveOrRecentJob("u2"); err != nil || activeOther != nil {
		t.Fatalf("expected no active job for u2, got %+v err=%v", activeOther, err)
	}

	// 2. Cancellation during slow chunked conversion
	delayPerBatch.Store(120)
	job2, err := mgr.StartDocConvertJob(context.Background(), "u1", "127.0.0.1", raw)
	if err != nil {
		t.Fatalf("StartDocConvertJob 2 failed: %v", err)
	}
	time.Sleep(60 * time.Millisecond)
	if !mgr.CancelJob("u1", job2.ID) {
		t.Fatalf("expected CancelJob to succeed")
	}

	cancelDeadline := time.Now().Add(3 * time.Second)
	var canceledJob *ToolJob
	for time.Now().Before(cancelDeadline) {
		j, gErr := mgr.GetJob("u1", job2.ID)
		if gErr == nil && j.Status == "canceled" {
			canceledJob = j
			break
		}
		time.Sleep(20 * time.Millisecond)
	}
	if canceledJob == nil {
		t.Fatalf("expected job2 status to become canceled")
	}
}
