package social

import (
	"testing"
	"time"

	"logos-server/internal/db"
)

func seedTestUsers(t *testing.T, store *db.Store, ids ...string) {
	t.Helper()
	now := time.Now().UTC().Format(time.RFC3339)
	for _, id := range ids {
		if _, err := store.DB.Exec(`
			INSERT INTO users (id, username, display_name, email, password_hash, created_at, updated_at)
			VALUES (?, ?, ?, ?, 'x', ?, ?)
		`, id, id+"_user", "用户_"+id, id+"@example.com", now, now); err != nil {
			t.Fatalf("seed user %s failed: %v", id, err)
		}
	}
}

func TestFriendsLifecycle(t *testing.T) {
	store, err := db.Open(t.TempDir())
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer store.Close()

	seedTestUsers(t, store, "u_alice", "u_bob", "u_carol")

	var notified []string
	svc := NewService(store, func(evt string, users []string, _ map[string]any) {
		notified = append(notified, evt)
	})

	// Lookup by exact ID
	found, _, err := svc.LookupUser("u_alice", "u_bob")
	if err != nil || found.ID != "u_bob" {
		t.Fatalf("LookupUser failed: %v, found=%#v", err, found)
	}

	// Self-request rejected
	if _, err := svc.SendRequest("u_alice", "u_alice", "hi"); err == nil {
		t.Fatal("expected error for self friend request")
	}

	// Alice -> Bob
	req, err := svc.SendRequest("u_alice", "u_bob", "一起学习写作吧")
	if err != nil || req.Status != "pending" {
		t.Fatalf("SendRequest failed: %v, req=%#v", err, req)
	}

	ovBob, err := svc.GetOverview("u_bob")
	if err != nil || ovBob.PendingCount != 1 || len(ovBob.IncomingRequests) != 1 {
		t.Fatalf("unexpected Bob overview: %#v, err=%v", ovBob, err)
	}

	if err := svc.RespondRequest("u_bob", req.ID, "accept"); err != nil {
		t.Fatalf("RespondRequest accept failed: %v", err)
	}
	if !svc.AreFriends("u_alice", "u_bob") || !svc.AreFriends("u_bob", "u_alice") {
		t.Fatal("expected symmetric friendship after accept")
	}

	if err := svc.UpdateRemark("u_alice", "u_bob", "搭档阿博"); err != nil {
		t.Fatalf("UpdateRemark failed: %v", err)
	}
	ovAlice, _ := svc.GetOverview("u_alice")
	if len(ovAlice.Friends) != 1 || ovAlice.Friends[0].Remark != "搭档阿博" {
		t.Fatalf("unexpected Alice friends: %#v", ovAlice.Friends)
	}

	// Reciprocal pending auto-accept test (Alice -> Carol, then Carol -> Alice)
	if _, err := svc.SendRequest("u_alice", "u_carol", "hi"); err != nil {
		t.Fatalf("Alice->Carol failed: %v", err)
	}
	recReq, err := svc.SendRequest("u_carol", "u_alice", "hi back")
	if err != nil || recReq.Status != "accepted" || !svc.AreFriends("u_alice", "u_carol") {
		t.Fatalf("reciprocal auto-accept failed: %v req=%#v", err, recReq)
	}

	// Remove friend
	if err := svc.RemoveFriend("u_alice", "u_bob"); err != nil {
		t.Fatalf("RemoveFriend failed: %v", err)
	}
	if svc.AreFriends("u_alice", "u_bob") {
		t.Fatal("expected friendship removed")
	}
	if len(notified) == 0 {
		t.Fatal("expected SSE notifications to be emitted")
	}
}
