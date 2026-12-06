package collab

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/social"
)

func seedCollabUser(t *testing.T, store *db.Store, id string) {
	t.Helper()
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := store.DB.Exec(`
		INSERT INTO users (id, username, display_name, email, password_hash, created_at, updated_at)
		VALUES (?, ?, ?, ?, 'x', ?, ?)
	`, id, id, "作者_"+id, id+"@example.com", now, now); err != nil {
		t.Fatalf("seed user failed: %v", err)
	}
}

func TestCollabMultiFriendAndAIParticipation(t *testing.T) {
	tmp := t.TempDir()
	store, err := db.Open(tmp)
	if err != nil {
		t.Fatalf("db.Open failed: %v", err)
	}
	defer store.Close()
	cfg, err := config.Load(tmp)
	if err != nil {
		t.Fatalf("config.Load failed: %v", err)
	}
	cfg.CloudMode = true
	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager failed: %v", err)
	}

	seedCollabUser(t, store, "u_host")
	seedCollabUser(t, store, "u_peer")
	soc := social.NewService(store, nil)
	req, _ := soc.SendRequest("u_host", "u_peer", "coauthor book")
	_ = soc.RespondRequest("u_peer", req.ID, "accept")

	svc := NewService(store, kbMgr, soc, nil)

	det, err := svc.CreateProject("u_host", CreateProjectInput{
		Title:       "分布式系统共创书稿",
		Description: "两位作者及各自 AI 联合撰稿",
		FriendIDs:   []string{"u_peer"},
	})
	if err != nil || len(det.Docs) == 0 || len(det.Members) != 2 {
		t.Fatalf("CreateProject failed: %v, docs=%d, members=%d", err, len(det.Docs), len(det.Members))
	}

	// Peer accepts invitation
	if err := svc.RespondInvite("u_peer", det.Project.ID, true); err != nil {
		t.Fatalf("RespondInvite failed: %v", err)
	}

	// Host acquires lock on first chapter -> Peer direct save must fail cleanly!
	docID := det.Docs[0].ID
	if _, err := svc.AcquireLock("u_host", det.Project.ID, docID); err != nil {
		t.Fatalf("AcquireLock failed: %v", err)
	}
	if _, err := svc.SaveDocDirect("u_peer", det.Project.ID, docID, det.Docs[0].Title, "conflict write", ""); err == nil {
		t.Fatal("expected SaveDocDirect to be blocked while locked by host")
	}
	_ = svc.ReleaseLock("u_host", det.Project.ID, docID)

	// Peer brings their own AI to draft a chapter proposal
	aiSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{
					"message": map[string]any{
						"content": `{"summary":"补充 Raft 共识章节","proposed_content":"# 协同写作大纲\n\n## Raft 算法精解\n\n主节点选举与日志复制规则。","comment":"已完成 Raft 部分初稿。"}`,
					},
				},
			},
		})
	}))
	defer aiSrv.Close()

	effPeer := auth.ResolvedLLM{BaseURL: aiSrv.URL, APIKey: "sk-peer", Model: "peer-deepseek"}
	aiMsg, prop, err := svc.InvokeMemberAI(context.Background(), "u_peer", det.Project.ID, effPeer, "draft_chapter", docID, "请帮我起草 Raft 算法章节")
	if err != nil || aiMsg == nil || prop == nil {
		t.Fatalf("InvokeMemberAI draft_chapter failed: err=%v, msg=%v, prop=%v", err, aiMsg, prop)
	}
	if aiMsg.AIModel != "peer-deepseek" {
		t.Fatalf("expected peer AI attribution, got %s", aiMsg.AIModel)
	}

	// Host reviews and merges peer AI proposal into actual KB document!
	if err := svc.ResolveProposal("u_host", det.Project.ID, prop.ID, "merge"); err != nil {
		t.Fatalf("ResolveProposal merge failed: %v", err)
	}
	updatedDoc, err := kbMgr.GetFor("u_host", docID)
	if err != nil || updatedDoc.Content != prop.ProposedContent {
		t.Fatalf("expected merged KB doc content, got %#v err=%v", updatedDoc, err)
	}

	// Verify ListProjects works without SQLite pool deadlock when projects & members exist
	projsHost, err := svc.ListProjects("u_host")
	if err != nil || len(projsHost) != 1 || projsHost[0].MemberCount != 2 {
		t.Fatalf("ListProjects u_host failed: err=%v, projs=%#v", err, projsHost)
	}
	projsPeer, err := svc.ListProjects("u_peer")
	if err != nil || len(projsPeer) != 1 || projsPeer[0].OwnerUser == nil {
		t.Fatalf("ListProjects u_peer failed: err=%v, projs=%#v", err, projsPeer)
	}
}
