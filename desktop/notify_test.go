package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

func TestPushDesktopAlertIfUnseenDeduplicates(t *testing.T) {
	app := NewApp()
	var calls []string
	app.notifySender = func(title, body string) bool {
		calls = append(calls, title+"|"+body)
		return true
	}

	if !app.PushDesktopAlertIfUnseen("notif:n1", "T1", "B1") {
		t.Fatal("first push should return true")
	}
	if app.PushDesktopAlertIfUnseen("notif:n1", "T1", "B1") {
		t.Fatal("duplicate push should return false")
	}
	if !app.PushDesktopAlertIfUnseen("notif:n2", "T2", "B2") {
		t.Fatal("distinct alert id should fire")
	}
	if len(calls) != 2 {
		t.Fatalf("expected 2 notification deliveries, got %d (%v)", len(calls), calls)
	}
}

func TestHandleDesktopSSEPayloadRespectsForegroundAndKinds(t *testing.T) {
	app := NewApp()
	var mu sync.Mutex
	var got []string
	app.notifySender = func(title, body string) bool {
		mu.Lock()
		got = append(got, title+":"+body)
		mu.Unlock()
		return true
	}

	isBg := false
	app.bgChecker = func() bool { return isBg }

	mgr := app.ensureNotifySSE()
	mgr.mu.Lock()
	mgr.prefs = desktopNotifyPrefs{
		NotifyEnabled:        true,
		AssistantDoneEnabled: true,
		FriendMsgEnabled:     true,
		BgEnabled:            true,
	}
	mgr.mu.Unlock()

	asstPayload := `{"type":"notification","data":{"notification":{"id":"a1","kind":"assistant_done","title":"助手完成","body":"回答已就绪"}}}`
	app.handleDesktopSSEPayload(asstPayload)
	if len(got) != 0 {
		t.Fatalf("assistant_done in foreground MUST stay silent, got %v", got)
	}

	// Switch to background / tray hidden: notification MUST fire cleanly once.
	isBg = true
	app.handleDesktopSSEPayload(`{"type":"notification","data":{"notification":{"id":"a2","kind":"assistant_done","title":"助手完成","body":"后台回复已就绪"}}}`)
	app.handleDesktopSSEPayload(`{"type":"notification","data":{"notification":{"id":"a2","kind":"assistant_done","title":"助手完成","body":"后台回复已就绪"}}}`)
	if len(got) != 1 || got[0] != "助手完成:后台回复已就绪" {
		t.Fatalf("expected single background assistant_done alert, got %v", got)
	}

	// Disabled friend messages MUST stay silent even in background.
	mgr.mu.Lock()
	mgr.prefs.FriendMsgEnabled = false
	mgr.mu.Unlock()
	app.handleDesktopSSEPayload(`{"type":"notification","data":{"notification":{"id":"f1","kind":"friend_message","title":"好友消息","body":"你好"}}}`)
	if len(got) != 1 {
		t.Fatalf("disabled friend_message should not fire, got %v", got)
	}
}

func TestSyncDesktopNotifySessionReceivesLiveSSE(t *testing.T) {
	if isPortableEdition {
		t.Skip("notifications disabled in portable edition")
	}
	app := NewApp()
	done := make(chan string, 2)
	app.notifySender = func(title, body string) bool {
		done <- title + "|" + body
		return true
	}
	app.bgChecker = func() bool { return true }

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/events" || r.URL.Query().Get("token") != "tok_123" {
			http.Error(w, "unauthorized", 401)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		fl, _ := w.(http.Flusher)
		_, _ = fmt.Fprint(w, "data: {\"type\":\"notification\",\"data\":{\"notification\":{\"id\":\"sse_1\",\"kind\":\"assistant_done\",\"title\":\"后台任务完成\",\"body\":\"请查看结果\"}}}\n\n")
		if fl != nil {
			fl.Flush()
		}
		<-r.Context().Done()
	}))
	defer srv.Close()

	app.SyncDesktopNotifySession(true, true, true, true, srv.URL, "tok_123")
	defer app.stopNotifySSE()

	select {
	case msg := <-done:
		if msg != "后台任务完成|请查看结果" {
			t.Fatalf("unexpected SSE notification: %s", msg)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for background desktop SSE notification")
	}
}
