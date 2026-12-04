package tools

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"logos-server/internal/audit"
	"logos-server/internal/auth"
	"logos-server/internal/db"
)

type ToolJob struct {
	ID             string  `json:"id"`
	OwnerID        string  `json:"-"`
	ToolID         string  `json:"tool_id"`
	Status         string  `json:"status"` // running | completed | error | canceled
	Filename       string  `json:"filename"`
	Mode           string  `json:"mode"`
	TotalPages     int     `json:"total_pages"`
	ProcessedPages int     `json:"processed_pages"`
	Progress       int     `json:"progress"`
	Stage          string  `json:"stage"`
	Result         *Result `json:"result,omitempty"`
	Error          string  `json:"error,omitempty"`
	CreatedAt      string  `json:"created_at"`
	UpdatedAt      string  `json:"updated_at"`
	FinishedAt     string  `json:"finished_at,omitempty"`
}

// ConvertJobManager executes large file conversions as detached background jobs
// so HTTP disconnects, page reloads, and mobile sleeps never interrupt conversion.
type ConvertJobManager struct {
	store    *db.Store
	registry *Registry
	conv     *DocConverterTool
	audit    *audit.Logger
	onUpdate func(ownerID string, job *ToolJob)

	mu      sync.Mutex
	cancels map[string]context.CancelFunc
}

func NewConvertJobManager(store *db.Store, reg *Registry, conv *DocConverterTool, logger *audit.Logger) *ConvertJobManager {
	mgr := &ConvertJobManager{
		store:    store,
		registry: reg,
		conv:     conv,
		audit:    logger,
		cancels:  make(map[string]context.CancelFunc),
	}
	mgr.markStaleJobsInterrupted()
	return mgr
}

func (m *ConvertJobManager) SetUpdateHook(fn func(ownerID string, job *ToolJob)) {
	m.mu.Lock()
	m.onUpdate = fn
	m.mu.Unlock()
}

func (m *ConvertJobManager) markStaleJobsInterrupted() {
	if m.store == nil || m.store.DB == nil {
		return
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, _ = m.store.DB.Exec(`
		UPDATE tool_jobs
		SET status = 'error', error_msg = '服务端已重启，上一次后台转换任务已终止，可点击重新转换', stage = '已中断', updated_at = ?, finished_at = ?
		WHERE status = 'running'
	`, now, now)
}

func (m *ConvertJobManager) notify(ownerID string, job *ToolJob) {
	m.mu.Lock()
	fn := m.onUpdate
	m.mu.Unlock()
	if fn != nil && job != nil {
		cp := *job
		// Emit light summary over global SSE (omit potentially large result payload)
		cp.Result = nil
		fn(ownerID, &cp)
	}
}

// StartDocConvertJob creates a durable background job bound to parentBgCtx (never request ctx).
func (m *ConvertJobManager) StartDocConvertJob(parentBgCtx context.Context, ownerID, clientIP string, raw json.RawMessage) (*ToolJob, error) {
	if m.conv == nil {
		return nil, fmt.Errorf("doc_convert tool unavailable")
	}
	if m.registry != nil && ownerID != "" {
		if err := m.registry.CheckAndConsumeUsage(ownerID, "doc_convert"); err != nil {
			return nil, err
		}
	}
	var p struct {
		FilePath string `json:"file_path"`
		Filename string `json:"filename"`
		Mode     string `json:"mode"`
	}
	_ = json.Unmarshal(raw, &p)
	fname := filepath.Base(strings.TrimSpace(p.Filename))
	if fname == "" || fname == "." {
		fname = filepath.Base(strings.TrimSpace(p.FilePath))
	}
	if fname == "" || fname == "." {
		fname = "document"
	}
	mode := strings.TrimSpace(p.Mode)
	if mode == "" {
		mode = "auto"
	}

	now := time.Now().UTC().Format(time.RFC3339)
	job := &ToolJob{
		ID:        "job_" + uuid.NewString()[:12],
		OwnerID:   ownerID,
		ToolID:    "doc_convert",
		Status:    "running",
		Filename:  fname,
		Mode:      mode,
		Progress:  0,
		Stage:     "任务已提交，准备解析...",
		CreatedAt: now,
		UpdatedAt: now,
	}

	_, err := m.store.DB.Exec(`
		INSERT INTO tool_jobs (id, owner_id, tool_id, status, filename, mode, total_pages, processed_pages, progress, stage, input_json, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?)
	`, job.ID, ownerID, job.ToolID, job.Status, job.Filename, job.Mode, job.Stage, string(raw), now, now)
	if err != nil {
		return nil, err
	}

	if m.audit != nil {
		m.audit.Log(audit.Entry{
			Level:    audit.LevelInfo,
			Category: "tools",
			UserID:   ownerID,
			Action:   "convert_job_start",
			Summary:  fmt.Sprintf("开始后台转换文件《%s》(mode=%s)", job.Filename, job.Mode),
			Detail:   fmt.Sprintf("job_id=%s", job.ID),
			RemoteIP: clientIP,
		})
	}

	bgBase := parentBgCtx
	if bgBase == nil {
		bgBase = context.Background()
	}
	jobCtx, cancel := context.WithTimeout(bgBase, 60*time.Minute)
	jobCtx = auth.WithUserID(jobCtx, ownerID)

	m.mu.Lock()
	m.cancels[job.ID] = cancel
	m.mu.Unlock()

	m.notify(ownerID, job)

	rawCopy := append([]byte(nil), raw...)
	go m.runJob(jobCtx, cancel, job, rawCopy, clientIP)
	return job, nil
}

func (m *ConvertJobManager) runJob(ctx context.Context, cancel context.CancelFunc, job *ToolJob, raw json.RawMessage, clientIP string) {
	defer cancel()
	defer func() {
		m.mu.Lock()
		delete(m.cancels, job.ID)
		m.mu.Unlock()
	}()

	start := time.Now()
	lastUpdate := time.Time{}

	res, err := m.conv.ExecuteWithProgress(ctx, "user", raw, func(processed, total int, stage string) {
		pct := 0
		if total > 0 {
			pct = (processed * 100) / total
			if pct > 99 && stage != "转换完成" && stage != "PDF 导出完成" {
				pct = 99
			}
		}
		now := time.Now().UTC()
		if !lastUpdate.IsZero() && now.Sub(lastUpdate) < 250*time.Millisecond && stage == job.Stage && processed == job.ProcessedPages {
			return
		}
		lastUpdate = now
		job.ProcessedPages = processed
		job.TotalPages = total
		job.Progress = pct
		job.Stage = stage
		job.UpdatedAt = now.Format(time.RFC3339)

		_, _ = m.store.DB.Exec(`
			UPDATE tool_jobs
			SET total_pages = ?, processed_pages = ?, progress = ?, stage = ?, updated_at = ?
			WHERE id = ? AND status = 'running'
		`, total, processed, pct, stage, job.UpdatedAt, job.ID)
		m.notify(job.OwnerID, job)
	})

	finishedAt := time.Now().UTC().Format(time.RFC3339)
	durMs := int(time.Since(start).Milliseconds())

	if ctx.Err() == context.Canceled {
		job.Status = "canceled"
		job.Stage = "已取消"
		job.Error = "转换任务已取消"
		job.UpdatedAt = finishedAt
		job.FinishedAt = finishedAt
		_, _ = m.store.DB.Exec(`
			UPDATE tool_jobs SET status = 'canceled', stage = ?, error_msg = ?, updated_at = ?, finished_at = ? WHERE id = ?
		`, job.Stage, job.Error, finishedAt, finishedAt, job.ID)
		if m.audit != nil {
			m.audit.Log(audit.Entry{
				Level:    audit.LevelWarn,
				Category: "tools",
				UserID:   job.OwnerID,
				Action:   "convert_job_cancel",
				Summary:  fmt.Sprintf("已取消转换任务《%s》", job.Filename),
				Detail:   fmt.Sprintf("job_id=%s duration_ms=%d", job.ID, durMs),
				RemoteIP: clientIP,
			})
		}
		m.notify(job.OwnerID, job)
		return
	}

	if err != nil {
		job.Status = "error"
		job.Stage = "转换失败"
		job.Error = err.Error()
		job.UpdatedAt = finishedAt
		job.FinishedAt = finishedAt
		_, _ = m.store.DB.Exec(`
			UPDATE tool_jobs SET status = 'error', stage = ?, error_msg = ?, updated_at = ?, finished_at = ? WHERE id = ?
		`, job.Stage, job.Error, finishedAt, finishedAt, job.ID)
		if m.audit != nil {
			m.audit.Log(audit.Entry{
				Level:    audit.LevelError,
				Category: "tools",
				UserID:   job.OwnerID,
				Action:   "convert_job_error",
				Summary:  fmt.Sprintf("后台转换《%s》失败", job.Filename),
				Detail:   fmt.Sprintf("job_id=%s duration_ms=%d err=%s", job.ID, durMs, err.Error()),
				RemoteIP: clientIP,
			})
		}
		m.notify(job.OwnerID, job)
		return
	}

	if res != nil {
		res.ToolID = "doc_convert"
		res.DurationMs = int64(durMs)
	}
	resBytes, _ := json.Marshal(res)
	job.Status = "completed"
	job.Progress = 100
	job.Stage = "转换完成"
	job.Result = res
	job.UpdatedAt = finishedAt
	job.FinishedAt = finishedAt

	_, _ = m.store.DB.Exec(`
		UPDATE tool_jobs
		SET status = 'completed', progress = 100, stage = ?, result_json = ?, updated_at = ?, finished_at = ?
		WHERE id = ?
	`, job.Stage, string(resBytes), finishedAt, finishedAt, job.ID)

	// Record into unified tool execution history cleanly
	if m.store != nil && res != nil {
		_, _ = m.store.DB.Exec(`
			INSERT INTO tool_executions (id, owner_id, caller, session_id, tool_id, input_json, output_json, status, duration_ms, created_at)
			VALUES (?, ?, 'user', '', 'doc_convert', ?, ?, 'ok', ?, ?)
		`, uuid.NewString(), job.OwnerID, string(raw), string(resBytes), durMs, finishedAt)
	}

	if m.audit != nil {
		sum := fmt.Sprintf("后台转换《%s》完成", job.Filename)
		if res != nil && res.Summary != "" {
			sum = res.Summary
		}
		m.audit.Log(audit.Entry{
			Level:    audit.LevelInfo,
			Category: "tools",
			UserID:   job.OwnerID,
			Action:   "convert_job_done",
			Summary:  sum,
			Detail:   fmt.Sprintf("job_id=%s pages=%d duration_ms=%d", job.ID, job.TotalPages, durMs),
			RemoteIP: clientIP,
		})
	}
	m.notify(job.OwnerID, job)
}

func (m *ConvertJobManager) GetJob(ownerID, jobID string) (*ToolJob, error) {
	if m == nil || m.store == nil || m.store.DB == nil {
		return nil, fmt.Errorf("job manager unavailable")
	}
	var j ToolJob
	var resRaw string
	err := m.store.DB.QueryRow(`
		SELECT id, owner_id, tool_id, status, filename, mode, total_pages, processed_pages, progress, stage, result_json, error_msg, created_at, updated_at, finished_at
		FROM tool_jobs
		WHERE id = ? AND owner_id = ?
	`, jobID, ownerID).Scan(
		&j.ID, &j.OwnerID, &j.ToolID, &j.Status, &j.Filename, &j.Mode,
		&j.TotalPages, &j.ProcessedPages, &j.Progress, &j.Stage, &resRaw, &j.Error,
		&j.CreatedAt, &j.UpdatedAt, &j.FinishedAt,
	)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("未找到转换任务")
	}
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(resRaw) != "" {
		var r Result
		if json.Unmarshal([]byte(resRaw), &r) == nil {
			j.Result = &r
		}
	}
	return &j, nil
}

// GetLatestActiveOrRecentJob returns any running job, or if none running, the newest job updated within the last 10 minutes.
func (m *ConvertJobManager) GetLatestActiveOrRecentJob(ownerID string) (*ToolJob, error) {
	if m == nil || m.store == nil || m.store.DB == nil {
		return nil, nil
	}
	var j ToolJob
	var resRaw string
	err := m.store.DB.QueryRow(`
		SELECT id, owner_id, tool_id, status, filename, mode, total_pages, processed_pages, progress, stage, result_json, error_msg, created_at, updated_at, finished_at
		FROM tool_jobs
		WHERE owner_id = ? AND (status = 'running' OR updated_at >= ?)
		ORDER BY CASE WHEN status = 'running' THEN 0 ELSE 1 END ASC, updated_at DESC
		LIMIT 1
	`, ownerID, time.Now().UTC().Add(-10*time.Minute).Format(time.RFC3339)).Scan(
		&j.ID, &j.OwnerID, &j.ToolID, &j.Status, &j.Filename, &j.Mode,
		&j.TotalPages, &j.ProcessedPages, &j.Progress, &j.Stage, &resRaw, &j.Error,
		&j.CreatedAt, &j.UpdatedAt, &j.FinishedAt,
	)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(resRaw) != "" {
		var r Result
		if json.Unmarshal([]byte(resRaw), &r) == nil {
			j.Result = &r
		}
	}
	return &j, nil
}

func (m *ConvertJobManager) CancelJob(ownerID, jobID string) bool {
	if m == nil {
		return false
	}
	if _, err := m.GetJob(ownerID, jobID); err != nil {
		return false
	}
	m.mu.Lock()
	cancel := m.cancels[jobID]
	m.mu.Unlock()
	if cancel != nil {
		cancel()
		return true
	}
	return false
}

func (m *ConvertJobManager) ActiveJobCount() int {
	if m == nil {
		return 0
	}
	m.mu.Lock()
	n := len(m.cancels)
	m.mu.Unlock()
	return n
}
