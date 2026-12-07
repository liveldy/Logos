package main

import (
	"bufio"
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

const maxSeenDesktopAlerts = 512

type desktopNotifyPrefs struct {
	NotifyEnabled        bool
	AssistantDoneEnabled bool
	FriendMsgEnabled     bool
	BgEnabled            bool
	ServerURL            string
	AuthToken            string
}

type desktopNotifySSE struct {
	mu       sync.Mutex
	prefs    desktopNotifyPrefs
	cancel   context.CancelFunc
	connKey  string
	seenList []string
	seenSet  map[string]struct{}
}

func (a *App) ensureNotifySSE() *desktopNotifySSE {
	a.notifyMu.Lock()
	defer a.notifyMu.Unlock()
	if a.notifySSE == nil {
		a.notifySSE = &desktopNotifySSE{
			seenSet: make(map[string]struct{}),
		}
	}
	return a.notifySSE
}

func (a *App) stopNotifySSE() {
	a.notifyMu.Lock()
	mgr := a.notifySSE
	a.notifyMu.Unlock()
	if mgr == nil {
		return
	}
	mgr.mu.Lock()
	cancel := mgr.cancel
	mgr.cancel = nil
	mgr.connKey = ""
	mgr.mu.Unlock()
	if cancel != nil {
		cancel()
	}
}

// PushDesktopAlertIfUnseen sends a Windows/Desktop notification once per non-empty alertID.
func (a *App) PushDesktopAlertIfUnseen(alertID, title, body string) bool {
	mgr := a.ensureNotifySSE()
	id := strings.TrimSpace(alertID)
	if id != "" {
		mgr.mu.Lock()
		if _, exists := mgr.seenSet[id]; exists {
			mgr.mu.Unlock()
			return false
		}
		if mgr.seenSet == nil {
			mgr.seenSet = make(map[string]struct{})
		}
		mgr.seenSet[id] = struct{}{}
		mgr.seenList = append(mgr.seenList, id)
		if len(mgr.seenList) > maxSeenDesktopAlerts {
			evict := mgr.seenList[0]
			mgr.seenList = mgr.seenList[1:]
			delete(mgr.seenSet, evict)
		}
		mgr.mu.Unlock()
	}
	return a.SendDesktopNotification(title, body)
}

// SyncDesktopNotifySession keeps a native Go SSE listener aligned with the signed-in user session
// and notification preferences so hidden/background alerts deliver even when WebView2 sleeps.
func (a *App) SyncDesktopNotifySession(notifyEnabled, assistantDoneEnabled, friendMsgEnabled, bgEnabled bool, serverURL, authToken string) {
	if isPortableEdition {
		return
	}
	mgr := a.ensureNotifySSE()
	baseURL := strings.TrimRight(strings.TrimSpace(serverURL), "/")
	token := strings.TrimSpace(authToken)

	mgr.mu.Lock()
	mgr.prefs = desktopNotifyPrefs{
		NotifyEnabled:        notifyEnabled,
		AssistantDoneEnabled: assistantDoneEnabled,
		FriendMsgEnabled:     friendMsgEnabled,
		BgEnabled:            bgEnabled,
		ServerURL:            baseURL,
		AuthToken:            token,
	}

	if !notifyEnabled || baseURL == "" || token == "" {
		cancel := mgr.cancel
		mgr.cancel = nil
		mgr.connKey = ""
		mgr.mu.Unlock()
		if cancel != nil {
			cancel()
		}
		return
	}

	nextKey := baseURL + "\n" + token
	if mgr.connKey == nextKey && mgr.cancel != nil {
		mgr.mu.Unlock()
		return
	}
	prevCancel := mgr.cancel
	rootCtx := a.ctx
	if rootCtx == nil {
		rootCtx = context.Background()
	}
	sseCtx, cancel := context.WithCancel(rootCtx)
	mgr.cancel = cancel
	mgr.connKey = nextKey
	mgr.mu.Unlock()

	if prevCancel != nil {
		prevCancel()
	}
	go a.runDesktopNotifySSELoop(sseCtx, baseURL, token)
}

func (a *App) runDesktopNotifySSELoop(ctx context.Context, baseURL, token string) {
	streamURL := baseURL + "/api/events?token=" + url.QueryEscape(token)
	client := &http.Client{}
	backoff := 2 * time.Second

	for {
		if ctx.Err() != nil {
			return
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, streamURL, nil)
		if err != nil {
			return
		}
		req.Header.Set("Accept", "text/event-stream")
		req.Header.Set("Cache-Control", "no-cache")

		resp, err := client.Do(req)
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			select {
			case <-ctx.Done():
				return
			case <-time.After(backoff):
			}
			if backoff < 15*time.Second {
				backoff += 3 * time.Second
			}
			continue
		}

		if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
			resp.Body.Close()
			return
		}

		backoff = 2 * time.Second
		scanner := bufio.NewScanner(resp.Body)
		scanner.Buffer(make([]byte, 0, 16*1024), 512*1024)
		var dataLines []string
		for scanner.Scan() {
			line := scanner.Text()
			if line == "" {
				if len(dataLines) > 0 {
					a.handleDesktopSSEPayload(strings.Join(dataLines, "\n"))
					dataLines = nil
				}
				continue
			}
			if strings.HasPrefix(line, ":") {
				continue
			}
			if strings.HasPrefix(line, "data:") {
				dataLines = append(dataLines, strings.TrimSpace(strings.TrimPrefix(line, "data:")))
			}
		}
		if len(dataLines) > 0 {
			a.handleDesktopSSEPayload(strings.Join(dataLines, "\n"))
		}
		resp.Body.Close()

		select {
		case <-ctx.Done():
			return
		case <-time.After(backoff):
		}
	}
}

func (a *App) handleDesktopSSEPayload(raw string) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return
	}
	var env struct {
		Type string `json:"type"`
		Data struct {
			Notification *struct {
				ID    string `json:"id"`
				Kind  string `json:"kind"`
				Title string `json:"title"`
				Body  string `json:"body"`
			} `json:"notification"`
		} `json:"data"`
	}
	if err := json.Unmarshal([]byte(raw), &env); err != nil {
		return
	}
	if env.Type != "notification" || env.Data.Notification == nil {
		return
	}
	notif := env.Data.Notification

	mgr := a.ensureNotifySSE()
	mgr.mu.Lock()
	prefs := mgr.prefs
	mgr.mu.Unlock()

	if !prefs.NotifyEnabled {
		return
	}
	inBackground := a.IsWindowBackgroundOrUnfocused()
	switch notif.Kind {
	case "assistant_done":
		if !prefs.AssistantDoneEnabled || !inBackground {
			return
		}
	case "friend_message", "friend_request", "friend_accepted":
		if !prefs.FriendMsgEnabled || !inBackground {
			return
		}
	default:
		if !inBackground {
			return
		}
	}

	title := strings.TrimSpace(notif.Title)
	if title == "" {
		title = "知明 Logos 通知"
	}
	alertID := strings.TrimSpace(notif.ID)
	if alertID != "" {
		alertID = "notif:" + alertID
	}
	_ = a.PushDesktopAlertIfUnseen(alertID, title, strings.TrimSpace(notif.Body))
}
