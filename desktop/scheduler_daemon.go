package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/robfig/cron/v3"
	wailsrt "github.com/wailsapp/wails/v2/pkg/runtime"
)

type daemonTask struct {
	ID              string `json:"id"`
	Title           string `json:"title"`
	Description     string `json:"description"`
	Enabled         bool   `json:"enabled"`
	TriggerType     string `json:"trigger_type"`
	ScheduleMode    string `json:"schedule_mode"`
	CronExpr        string `json:"cron_expr"`
	RunAt           string `json:"run_at"`
	TimeOfDay       string `json:"time_of_day"`
	Weekdays        []int  `json:"weekdays"`
	IntervalMinutes int    `json:"interval_minutes"`
	Timezone        string `json:"timezone"`
	NotifyEnabled   bool   `json:"notify_enabled"`
	NotifyTitle     string `json:"notify_title"`
	NotifyBody      string `json:"notify_body"`
	SoundEnabled    bool   `json:"sound_enabled"`
	Ringtone        string `json:"ringtone"`
	NextRunAt       string `json:"next_run_at"`
}

type daemonState struct {
	Stopped   bool         `json:"stopped"`
	ServerURL string       `json:"server_url"`
	AuthToken string       `json:"auth_token"`
	Tasks     []daemonTask `json:"tasks"`
	UpdatedAt string       `json:"updated_at"`
}

type daemonControl struct {
	PID   int    `json:"pid"`
	Port  int    `json:"port"`
	Nonce string `json:"nonce"`
}

type daemonLog struct {
	ID            string `json:"id"`
	TaskID        string `json:"task_id"`
	TaskTitle     string `json:"task_title"`
	TriggerSource string `json:"trigger_source"`
	OccurrenceKey string `json:"occurrence_key,omitempty"`
	Status        string `json:"status"`
	Summary       string `json:"summary"`
	OutputText    string `json:"output_text"`
	ErrorText     string `json:"error_text"`
	DurationMs    int64  `json:"duration_ms"`
	ExecutedBy    string `json:"executed_by"`
	TriggeredAt   string `json:"triggered_at"`
	FinishedAt    string `json:"finished_at"`
}

var daemonCronParser = cron.NewParser(cron.Minute | cron.Hour | cron.Dom | cron.Month | cron.Dow | cron.Descriptor)

func schedulerDataDir() string {
	base, err := os.UserConfigDir()
	if err != nil || base == "" {
		base = os.TempDir()
	}
	dir := filepath.Join(base, editionAppDataFolder)
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

func schedulerStatePath() string { return filepath.Join(schedulerDataDir(), "scheduler-state.json") }
func schedulerLogsPath() string  { return filepath.Join(schedulerDataDir(), "scheduler-logs.json") }
func schedulerCtlPath() string   { return filepath.Join(schedulerDataDir(), "scheduler-daemon-ctl.json") }

func hasSchedulerDaemonArg(args []string) bool {
	for _, a := range args {
		if a == "--scheduler-daemon" {
			return true
		}
	}
	return false
}

func loadDaemonState() daemonState {
	var st daemonState
	raw, err := os.ReadFile(schedulerStatePath())
	if err == nil {
		_ = json.Unmarshal(raw, &st)
	}
	return st
}

func saveDaemonState(st daemonState) error {
	st.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	raw, err := json.MarshalIndent(st, "", "  ")
	if err != nil {
		return err
	}
	tmp := schedulerStatePath() + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, schedulerStatePath())
}

func appendDaemonLog(entry daemonLog) {
	raw, err := os.ReadFile(schedulerLogsPath())
	var logs []daemonLog
	if err == nil {
		_ = json.Unmarshal(raw, &logs)
	}
	for _, l := range logs {
		if entry.OccurrenceKey != "" && l.OccurrenceKey == entry.OccurrenceKey {
			return
		}
	}
	logs = append([]daemonLog{entry}, logs...)
	if len(logs) > 150 {
		logs = logs[:150]
	}
	if enc, err := json.MarshalIndent(logs, "", "  "); err == nil {
		_ = os.WriteFile(schedulerLogsPath(), enc, 0o600)
	}
}

func pingRunningDaemon(timeout time.Duration) (daemonControl, bool) {
	raw, err := os.ReadFile(schedulerCtlPath())
	if err != nil {
		return daemonControl{}, false
	}
	var ctl daemonControl
	if err := json.Unmarshal(raw, &ctl); err != nil || ctl.Port <= 0 || ctl.Nonce == "" {
		return ctl, false
	}
	cli := &http.Client{Timeout: timeout}
	req, _ := http.NewRequest(http.MethodPost, fmt.Sprintf("http://127.0.0.1:%d/ping", ctl.Port), nil)
	req.Header.Set("X-Daemon-Nonce", ctl.Nonce)
	resp, err := cli.Do(req)
	if err != nil {
		return ctl, false
	}
	_ = resp.Body.Close()
	return ctl, resp.StatusCode == 200
}

func notifyDaemonReload() {
	ctl, alive := pingRunningDaemon(1200 * time.Millisecond)
	if !alive {
		return
	}
	cli := &http.Client{Timeout: 1200 * time.Millisecond}
	req, _ := http.NewRequest(http.MethodPost, fmt.Sprintf("http://127.0.0.1:%d/reload", ctl.Port), nil)
	req.Header.Set("X-Daemon-Nonce", ctl.Nonce)
	if resp, err := cli.Do(req); err == nil {
		_ = resp.Body.Close()
	}
}

func ensureSchedulerDaemonIfNeeded() {
	st := loadDaemonState()
	if st.Stopped {
		return
	}
	hasActive := len(st.Tasks) > 0 || (!isPortableEdition && st.AuthToken != "" && st.ServerURL != "")
	if !hasActive {
		return
	}
	if _, alive := pingRunningDaemon(900 * time.Millisecond); alive {
		notifyDaemonReload()
		return
	}
	_ = spawnDetachedSchedulerDaemon()
}

func shutdownSchedulerDaemon() {
	st := loadDaemonState()
	st.Stopped = true
	_ = saveDaemonState(st)

	raw, err := os.ReadFile(schedulerCtlPath())
	if err != nil {
		return
	}
	var ctl daemonControl
	if err := json.Unmarshal(raw, &ctl); err != nil {
		return
	}
	sent := false
	if ctl.Port > 0 && ctl.Nonce != "" {
		cli := &http.Client{Timeout: 1500 * time.Millisecond}
		req, _ := http.NewRequest(http.MethodPost, fmt.Sprintf("http://127.0.0.1:%d/shutdown", ctl.Port), nil)
		req.Header.Set("X-Daemon-Nonce", ctl.Nonce)
		if resp, err := cli.Do(req); err == nil {
			_ = resp.Body.Close()
			sent = resp.StatusCode == 200
		}
	}
	if !sent && ctl.PID > 0 {
		terminateProcessByPID(ctl.PID)
	}
	_ = os.Remove(schedulerCtlPath())
}

func computeDaemonNextRun(t daemonTask, after time.Time) string {
	if !t.Enabled || t.TriggerType == "event" {
		return ""
	}
	if t.ScheduleMode == "once" {
		return ""
	}
	if t.ScheduleMode == "interval" {
		iv := t.IntervalMinutes
		if iv < 1 {
			iv = 1
		}
		return after.UTC().Truncate(time.Minute).Add(time.Duration(iv) * time.Minute).Format(time.RFC3339)
	}
	loc := time.Local
	if tz := strings.TrimSpace(t.Timezone); tz != "" {
		if l, err := time.LoadLocation(tz); err == nil {
			loc = l
		} else if strings.EqualFold(tz, "Asia/Shanghai") {
			loc = time.FixedZone("Asia/Shanghai", 8*3600)
		}
	}
	expr := strings.TrimSpace(t.CronExpr)
	if expr == "" {
		h, m := 9, 0
		if parts := strings.Split(strings.TrimSpace(t.TimeOfDay), ":"); len(parts) >= 2 {
			if hh, e1 := strconv.Atoi(parts[0]); e1 == nil {
				h = hh
			}
			if mm, e2 := strconv.Atoi(parts[1]); e2 == nil {
				m = mm
			}
		}
		expr = fmt.Sprintf("%d %d * * *", m, h)
	}
	sched, err := daemonCronParser.Parse(expr)
	if err != nil {
		return ""
	}
	next := sched.Next(after.In(loc))
	if next.IsZero() {
		return ""
	}
	return next.UTC().Format(time.RFC3339)
}

func runSchedulerDaemonMain() {
	handle, ok := acquireDaemonMutex()
	if !ok {
		return
	}
	defer releaseDaemonMutex(handle)

	nonceBytes := make([]byte, 16)
	_, _ = rand.Read(nonceBytes)
	nonce := hex.EncodeToString(nonceBytes)

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return
	}
	tcpAddr, _ := ln.Addr().(*net.TCPAddr)
	ctl := daemonControl{
		PID:   os.Getpid(),
		Port:  tcpAddr.Port,
		Nonce: nonce,
	}
	if enc, err := json.Marshal(ctl); err == nil {
		_ = os.WriteFile(schedulerCtlPath(), enc, 0o600)
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var (
		stateMu  sync.Mutex
		curState = loadDaemonState()
		seenMu   sync.Mutex
		seenOcc  = map[string]struct{}{}
	)
	reloadCh := make(chan struct{}, 4)
	triggerReload := func() {
		select {
		case reloadCh <- struct{}{}:
		default:
		}
	}

	mux := http.NewServeMux()
	mux.HandleFunc("POST /ping", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Daemon-Nonce") != nonce {
			w.WriteHeader(403)
			return
		}
		w.WriteHeader(200)
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	mux.HandleFunc("POST /reload", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Daemon-Nonce") != nonce {
			w.WriteHeader(403)
			return
		}
		st := loadDaemonState()
		stateMu.Lock()
		curState = st
		stateMu.Unlock()
		if st.Stopped {
			w.WriteHeader(200)
			cancel()
			return
		}
		triggerReload()
		w.WriteHeader(200)
	})
	mux.HandleFunc("POST /shutdown", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Daemon-Nonce") != nonce {
			w.WriteHeader(403)
			return
		}
		w.WriteHeader(200)
		_, _ = w.Write([]byte(`{"ok":true}`))
		go func() {
			time.Sleep(60 * time.Millisecond)
			cancel()
		}()
	})

	httpSrv := &http.Server{Handler: mux}
	go func() { _ = httpSrv.Serve(ln) }()
	defer func() {
		_ = httpSrv.Close()
		_ = os.Remove(schedulerCtlPath())
	}()

	claimServerOcc := func(serverURL, token, taskID, occKey, summary string) bool {
		if isPortableEdition || serverURL == "" || token == "" {
			return true
		}
		body, _ := json.Marshal(map[string]any{
			"task_id":        taskID,
			"occurrence_key": occKey,
			"executed_by":    "desktop_daemon",
			"summary":        summary,
			"status":         "success",
		})
		cli := &http.Client{Timeout: 6 * time.Second}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(serverURL, "/")+"/api/scheduler/claim", bytes.NewReader(body))
		if err != nil {
			return true
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+token)
		resp, err := cli.Do(req)
		if err != nil {
			return true // offline fallback still alerts locally
		}
		defer resp.Body.Close()
		var out struct {
			Claimed bool `json:"claimed"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&out); err == nil {
			return out.Claimed
		}
		return true
	}

	markAndAlert := func(occKey, taskID, title, body, source string, soundEnabled bool, ringtone string) {
		seenMu.Lock()
		if occKey != "" {
			if _, dup := seenOcc[occKey]; dup {
				seenMu.Unlock()
				return
			}
			seenOcc[occKey] = struct{}{}
		}
		seenMu.Unlock()

		pushHeadlessDesktopNotification(title, body)
		if soundEnabled && ringtone != "silent" {
			playDesktopRingtone(ringtone)
		}
		now := time.Now().UTC().Format(time.RFC3339)
		appendDaemonLog(daemonLog{
			ID:            "dlog_" + strconv.FormatInt(time.Now().UnixNano(), 36),
			TaskID:        taskID,
			TaskTitle:     title,
			TriggerSource: source,
			OccurrenceKey: occKey,
			Status:        "success",
			Summary:       body,
			ExecutedBy:    "desktop_daemon",
			TriggeredAt:   now,
			FinishedAt:    now,
		})
	}

	// Online SSE listener for server-pushed scheduler_alert events (works even when tray & window are closed!)
	go func() {
		for ctx.Err() == nil {
			stateMu.Lock()
			sURL := strings.TrimRight(curState.ServerURL, "/")
			tok := curState.AuthToken
			stopped := curState.Stopped
			stateMu.Unlock()
			if stopped {
				return
			}
			if isPortableEdition || sURL == "" || tok == "" {
				select {
				case <-ctx.Done():
					return
				case <-reloadCh:
				case <-time.After(6 * time.Second):
				}
				continue
			}

			sseReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, sURL+"/api/events?token="+url.QueryEscape(tok), nil)
			sseReq.Header.Set("Accept", "text/event-stream")
			sseCli := &http.Client{Timeout: 0}
			resp, err := sseCli.Do(sseReq)
			if err != nil || resp.StatusCode >= 400 {
				if resp != nil {
					_ = resp.Body.Close()
				}
				select {
				case <-ctx.Done():
					return
				case <-reloadCh:
				case <-time.After(6 * time.Second):
				}
				continue
			}
			reader := bufio.NewReader(resp.Body)
			for ctx.Err() == nil {
				line, rErr := reader.ReadString('\n')
				if rErr != nil {
					if rErr != io.EOF {
						break
					}
					break
				}
				line = strings.TrimSpace(line)
				if !strings.HasPrefix(line, "data:") {
					continue
				}
				raw := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
				if raw == "" || raw == "[DONE]" {
					continue
				}
				var env struct {
					Type string         `json:"type"`
					Data map[string]any `json:"data"`
				}
				if json.Unmarshal([]byte(raw), &env) != nil {
					continue
				}
				if env.Type == "scheduler_alert" && env.Data != nil {
					title, _ := env.Data["title"].(string)
					if title == "" {
						title, _ = env.Data["task_title"].(string)
					}
					body, _ := env.Data["body"].(string)
					taskID, _ := env.Data["task_id"].(string)
					logID, _ := env.Data["log_id"].(string)
					ringtone, _ := env.Data["ringtone"].(string)
					soundOn, okS := env.Data["sound_enabled"].(bool)
					if !okS {
						soundOn = true
					}
					markAndAlert("sse:"+logID, taskID, title, body, "server_sse", soundOn, ringtone)
				}
			}
			_ = resp.Body.Close()
		}
	}()

	// Local time evaluation tick every 15 seconds (covers offline, Portable Edition, and fallback!)
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			st := loadDaemonState()
			stateMu.Lock()
			curState = st
			stateMu.Unlock()
			if st.Stopped {
				return
			}
			now := time.Now().UTC()
			changed := false
			for i := range st.Tasks {
				t := &st.Tasks[i]
				if !t.Enabled || t.TriggerType == "event" || strings.TrimSpace(t.NextRunAt) == "" {
					continue
				}
				dueAt, pErr := time.Parse(time.RFC3339, t.NextRunAt)
				if pErr != nil || dueAt.After(now) {
					continue
				}
				occKey := t.ID + "@" + t.NextRunAt
				title := strings.TrimSpace(t.NotifyTitle)
				if title == "" {
					title = t.Title
				}
				body := strings.TrimSpace(t.NotifyBody)
				if body == "" {
					body = t.Description
				}
				if body == "" {
					body = "定时任务到达设定时间"
				}
				nextRun := computeDaemonNextRun(*t, now)
				if t.ScheduleMode == "once" {
					t.Enabled = false
					t.NextRunAt = ""
				} else {
					t.NextRunAt = nextRun
				}
				changed = true

				if t.NotifyEnabled {
					if claimServerOcc(st.ServerURL, st.AuthToken, t.ID, occKey, body) {
						markAndAlert(occKey, t.ID, title, body, "time", t.SoundEnabled, t.Ringtone)
					}
				}
			}
			if changed {
				_ = saveDaemonState(st)
			}
		}
	}
}

func (a *App) SyncDesktopSchedulerTasks(tasksJSON, serverURL, authToken string) error {
	var tasks []daemonTask
	if strings.TrimSpace(tasksJSON) != "" {
		if err := json.Unmarshal([]byte(tasksJSON), &tasks); err != nil {
			return err
		}
	}
	st := daemonState{
		Stopped:   false,
		ServerURL: strings.TrimSpace(serverURL),
		AuthToken: strings.TrimSpace(authToken),
		Tasks:     tasks,
	}
	if err := saveDaemonState(st); err != nil {
		return err
	}
	if len(tasks) > 0 || (!isPortableEdition && st.AuthToken != "" && st.ServerURL != "") {
		ensureSchedulerDaemonIfNeeded()
	} else {
		notifyDaemonReload()
	}
	return nil
}

func (a *App) GetDesktopSchedulerLogs() string {
	raw, err := os.ReadFile(schedulerLogsPath())
	if err != nil {
		return "[]"
	}
	return string(raw)
}

func (a *App) TestDesktopAlert(title, body, ringtone string) {
	if strings.TrimSpace(title) != "" || strings.TrimSpace(body) != "" {
		_ = a.SendDesktopNotification(title, body)
	}
	if strings.TrimSpace(ringtone) != "" && ringtone != "silent" {
		playDesktopRingtone(ringtone)
	}
}

func (a *App) CompleteShutdownProgram() {
	shutdownSchedulerDaemon()
	a.forceShutdownDesktopWindow()
	if a.ctx != nil {
		go func(ctx context.Context) {
			time.Sleep(80 * time.Millisecond)
			wailsrt.Quit(ctx)
		}(a.ctx)
	}
}
