package ops

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"logos-server/internal/monitor"
)

type State string

const (
	StateNormal   State = "normal"
	StateDraining State = "draining"
	StateUpdating State = "updating"
)

type Status struct {
	State          State  `json:"state"`
	Message        string `json:"message,omitempty"`
	StartedAt      string `json:"started_at,omitempty"`
	EstimatedSec   int    `json:"estimated_sec,omitempty"`
	UpdatedBy      string `json:"updated_by,omitempty"`
	ActiveAIRuns   int    `json:"active_ai_runs"`
	ActiveToolJobs int    `json:"active_tool_jobs"`
	ServerVersion  string `json:"server_version,omitempty"`
}

// MaintenanceController coordinates pre-update announcements, admission control for new AI/convert jobs,
// active-run draining during server updates, and client recovery notifications.
type MaintenanceController struct {
	mu           sync.RWMutex
	version      string
	state        State
	message      string
	startedAt    string
	estimatedSec int
	updatedBy    string
	activeAIFn   func() int
	activeJobsFn func() int
	onChange     func(Status)
}

func NewMaintenanceController(version string) *MaintenanceController {
	return &MaintenanceController{
		version: version,
		state:   StateNormal,
	}
}

func (m *MaintenanceController) SetCounters(activeAIFn, activeJobsFn func() int) {
	m.mu.Lock()
	m.activeAIFn = activeAIFn
	m.activeJobsFn = activeJobsFn
	m.mu.Unlock()
}

func (m *MaintenanceController) SetOnChange(fn func(Status)) {
	m.mu.Lock()
	m.onChange = fn
	m.mu.Unlock()
}

func (m *MaintenanceController) Snapshot() Status {
	m.mu.RLock()
	st := Status{
		State:         m.state,
		Message:       m.message,
		StartedAt:     m.startedAt,
		EstimatedSec:  m.estimatedSec,
		UpdatedBy:     m.updatedBy,
		ServerVersion: m.version,
	}
	aiFn := m.activeAIFn
	jobsFn := m.activeJobsFn
	m.mu.RUnlock()

	if aiFn != nil {
		st.ActiveAIRuns = aiFn()
	}
	if jobsFn != nil {
		st.ActiveToolJobs = jobsFn()
	}
	return st
}

func (m *MaintenanceController) AcceptsNewAI() (bool, Status) {
	st := m.Snapshot()
	if st.State == StateNormal {
		return true, st
	}
	if strings.TrimSpace(st.Message) == "" {
		st.Message = "服务端正在维护更新，已暂时挂起新 AI 对话与转换任务，请稍候自动恢复"
	}
	return false, st
}

func (m *MaintenanceController) SetState(state State, message string, estimatedSec int, actor string) Status {
	msg := strings.TrimSpace(message)
	if msg == "" {
		switch state {
		case StateDraining:
			msg = "服务器即将进行版本更新：已停止接入新 AI 任务，正在等待进行中的对话与转换任务安全收尾..."
		case StateUpdating:
			msg = "服务器正在更新重启，进行中的任务进度已自动安全挂起保护，预计 15~30 秒内恢复..."
		default:
			msg = ""
		}
	}
	if estimatedSec <= 0 && state != StateNormal {
		estimatedSec = 30
	}
	if state == StateNormal {
		estimatedSec = 0
	}

	m.mu.Lock()
	m.state = state
	m.message = msg
	m.estimatedSec = estimatedSec
	m.updatedBy = strings.TrimSpace(actor)
	if state == StateNormal {
		m.startedAt = ""
	} else if m.startedAt == "" {
		m.startedAt = time.Now().UTC().Format(time.RFC3339)
	}
	cb := m.onChange
	m.mu.Unlock()

	st := m.Snapshot()
	if cb != nil {
		cb(st)
	}
	return st
}

// WaitAndDrain waits for currently active AI runs and background convert jobs to finish cleanly
// up to maxWait before shutdown proceeds.
func (m *MaintenanceController) WaitAndDrain(ctx context.Context, maxWait time.Duration) (int, int) {
	if maxWait <= 0 {
		st := m.Snapshot()
		return st.ActiveAIRuns, st.ActiveToolJobs
	}
	deadline := time.Now().Add(maxWait)
	for {
		st := m.Snapshot()
		if st.ActiveAIRuns == 0 && st.ActiveToolJobs == 0 {
			return 0, 0
		}
		if time.Now().After(deadline) {
			return st.ActiveAIRuns, st.ActiveToolJobs
		}
		select {
		case <-ctx.Done():
			stNow := m.Snapshot()
			return stNow.ActiveAIRuns, stNow.ActiveToolJobs
		case <-time.After(250 * time.Millisecond):
		}
	}
}

func (m *MaintenanceController) BuildHolosPanel() monitor.Panel {
	st := m.Snapshot()
	stateTitle := "正常运行中"
	stateBadge := "正常"
	switch st.State {
	case StateDraining:
		stateTitle = "更新前排空（新任务已暂停）"
		stateBadge = "排空中"
	case StateUpdating:
		stateTitle = "版本更新 / 优雅停服中"
		stateBadge = "更新中"
	}

	sub := fmt.Sprintf("当前版本 v%s · 运行中 AI 任务 %d 个 · 运行中转换任务 %d 个", st.ServerVersion, st.ActiveAIRuns, st.ActiveToolJobs)
	if st.Message != "" {
		sub += " · " + st.Message
	}

	return monitor.Panel{
		ID:          "server_ops",
		Title:       fmt.Sprintf("服务更新与停服控制 (%s)", stateBadge),
		Description: "用于版本更新前的零异常平滑过渡：支持向所有在线客户端发布维护公告、暂停新 AI 对话接入、保护已运行任务安全完成并在重启时断点挂起与自动恢复。",
		Items: []monitor.PanelItem{
			{
				ID:       "maintenance_state",
				Title:    fmt.Sprintf("运行状态：%s", stateTitle),
				Subtitle: sub,
				Status:   stateBadge,
			},
		},
		Actions: []monitor.PanelAction{
			{
				ID:    "refresh_ops_status",
				Label: "刷新运行队列",
				Style: "ghost",
				Scope: "panel",
			},
			{
				ID:           "enter_draining",
				Label:        "发布更新公告并排空 AI",
				Style:        "primary",
				Scope:        "panel",
				InputPrompt:  "输入通知用户的维护说明（留空使用默认提示）：",
				InputDefault: "服务器即将在 1 分钟内升级维护，已暂停发起新 AI 对话，正在运行的任务不受影响",
			},
			{
				ID:           "prepare_update",
				Label:        "进入更新停服状态",
				Style:        "danger",
				Scope:        "panel",
				Confirm:      "确认进入更新停服态吗？系统将通知全站用户准备重连并挂载等待活跃 AI 任务完成。",
				InputPrompt:  "输入更新提示文案（留空使用默认提示）：",
				InputDefault: "服务器正在部署新版本，请稍候约 15 秒，完成后将自动重连恢复",
			},
			{
				ID:      "resume_normal",
				Label:   "恢复正常服务",
				Style:   "primary",
				Scope:   "panel",
				Confirm: "确认解除维护锁定并恢复全站 AI 与文档转换接入吗？",
			},
		},
	}
}
