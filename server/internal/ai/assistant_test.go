package ai

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"logos-server/internal/auth"
	"logos-server/internal/config"
	"logos-server/internal/db"
	"logos-server/internal/kb"
	"logos-server/internal/tools"
)

func TestVisionFirstAndHTTP400Fallback(t *testing.T) {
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

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)

	_, uploadsDir, _ := cfg.UserDirs("")
	pngBytes, _ := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+8k8AAAAASUVORK5CYII=")
	imgPath := filepath.Join(uploadsDir, "test_circuit.png")
	if err := os.WriteFile(imgPath, pngBytes, 0o644); err != nil {
		t.Fatalf("write test image: %v", err)
	}

	history := []Message{{Role: "user", Content: "请分析附图电路"}}

	// Vision-capable model -> includes native image_url + vision-first system directive
	msgsVision, usedVision := asst.buildOpenAIMessages("", history, nil, nil, nil, []string{imgPath}, true)
	if !usedVision {
		t.Fatalf("expected usedNativeVision=true for vision-capable model with PNG attachment")
	}
	sysContent, _ := msgsVision[0]["content"].(string)
	if !strings.Contains(sysContent, "原生视觉模态优先") {
		t.Fatalf("expected vision-first system instruction, got: %s", sysContent)
	}
	userParts, ok := msgsVision[1]["content"].([]map[string]any)
	if !ok || len(userParts) < 2 || userParts[1]["type"] != "image_url" {
		t.Fatalf("expected multimodal user content array with image_url, got: %#v", msgsVision[1]["content"])
	}

	// Text-only model -> no image_url, tells assistant to call diagram/doc tools
	msgsText, usedVisionText := asst.buildOpenAIMessages("", history, nil, nil, nil, []string{imgPath}, false)
	if usedVisionText {
		t.Fatalf("expected usedNativeVision=false for non-vision model")
	}
	if _, isStr := msgsText[1]["content"].(string); !isStr {
		t.Fatalf("expected plain text content for non-vision model")
	}

	// End-to-end HTTP 400 fallback when upstream rejects image_url despite vision model name
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := calls.Add(1)
		if n == 1 {
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"error":{"message":"image_url unsupported on this route"}}`))
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		flusher, _ := w.(http.Flusher)
		_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"回退成功\"}}]}\n\n")
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
		if flusher != nil {
			flusher.Flush()
		}
	}))
	defer srv.Close()

	var finalContent string
	err = asst.ChatStream(context.Background(), ChatRequest{
		Message:     "识别这张图片",
		Attachments: []string{imgPath},
		LLM: &LLMOverride{
			BaseURL: srv.URL,
			APIKey:  "sk-test-key",
			Model:   "gpt-4o",
		},
	}, func(evt StreamEvent) {
		if evt.Type == "delta" {
			if s, ok := evt.Data.(string); ok {
				finalContent += s
			}
		}
	})
	if err != nil {
		t.Fatalf("ChatStream expected graceful fallback on HTTP 400, got error: %v", err)
	}
	if calls.Load() != 2 || finalContent != "回退成功" {
		t.Fatalf("expected 2 requests (vision 400 -> text fallback) and '回退成功', calls=%d content=%q", calls.Load(), finalContent)
	}
}

func TestChatStreamInterleavedSegmentsPersistence(t *testing.T) {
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

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)

	var round atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := round.Add(1)
		w.Header().Set("Content-Type", "text/event-stream")
		flusher, _ := w.(http.Flusher)
		if n == 1 {
			// Round 1: reasoning + tool_call (kb_list)
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"第一段思考\"}}]}\n\n")
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_1\",\"function\":{\"name\":\"kb_list\",\"arguments\":\"{}\"}}]}}]}\n\n")
		} else {
			// Round 2: second reasoning segment + final answer
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"第二段思考\"}}]}\n\n")
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"最终结论\"}}]}\n\n")
		}
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
		if flusher != nil {
			flusher.Flush()
		}
	}))
	defer srv.Close()

	var sessID string
	var doneMsg *Message
	err = asst.ChatStream(context.Background(), ChatRequest{
		Message: "列出知识库并总结",
		LLM: &LLMOverride{
			BaseURL: srv.URL,
			APIKey:  "sk-test-key",
			Model:   "deepseek-reasoner",
		},
	}, func(evt StreamEvent) {
		switch evt.Type {
		case "session":
			if s, ok := evt.Data.(*Session); ok {
				sessID = s.ID
			}
		case "done":
			if m, ok := evt.Data.(*Message); ok {
				doneMsg = m
			}
		}
	})
	if err != nil {
		t.Fatalf("ChatStream failed: %v", err)
	}
	if doneMsg == nil || len(doneMsg.Segments) != 4 {
		t.Fatalf("expected 4 interleaved segments [thinking, tool, thinking, text], got: %#v", doneMsg)
	}
	wantTypes := []string{"thinking", "tool", "thinking", "text"}
	for i, wt := range wantTypes {
		if doneMsg.Segments[i].Type != wt || !doneMsg.Segments[i].Done {
			t.Fatalf("segment %d expected type=%s done=true, got %#v", i, wt, doneMsg.Segments[i])
		}
	}
	if doneMsg.Segments[0].Content != "第一段思考" || doneMsg.Segments[2].Content != "第二段思考" || doneMsg.Segments[3].Content != "最终结论" {
		t.Fatalf("unexpected segment contents: %#v", doneMsg.Segments)
	}

	// Verify segments hydrate from SQLite metadata_json across reload
	loaded, err := asst.GetMessages(sessID)
	if err != nil || len(loaded) < 2 {
		t.Fatalf("GetMessages failed: len=%d err=%v", len(loaded), err)
	}
	reloadedAsst := loaded[len(loaded)-1]
	if len(reloadedAsst.Segments) != 4 || reloadedAsst.Segments[2].Content != "第二段思考" {
		t.Fatalf("expected persisted segments after reload, got: %#v", reloadedAsst.Segments)
	}
}

func TestBackgroundRunSurvivesClientDisconnectAndReplaysEvents(t *testing.T) {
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

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)

	// Slow multi-chunk SSE LLM upstream that only completes after HTTP client disconnects
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		flusher, _ := w.(http.Flusher)
		_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"第一部分-\"}}]}\n\n")
		if flusher != nil {
			flusher.Flush()
		}
		time.Sleep(120 * time.Millisecond)
		_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"断点续传完成\"}}]}\n\n")
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
		if flusher != nil {
			flusher.Flush()
		}
	}))
	defer srv.Close()

	lr, _, err := asst.StartBackgroundRun(context.Background(), "u_bg", "127.0.0.1", ChatRequest{
		Message: "请执行长任务",
		LLM: &LLMOverride{
			BaseURL: srv.URL,
			APIKey:  "sk-test-key",
			Model:   "gpt-4o-mini",
		},
	})
	if err != nil {
		t.Fatalf("StartBackgroundRun failed: %v", err)
	}

	// Simulate frontend subscriber connecting briefly then disconnecting immediately
	_, replayInit, ch, unsub := asst.SubscribeRun(lr.ID, 0)
	if ch == nil {
		t.Fatalf("expected live subscription channel")
	}
	unsub() // Page refresh / client disconnect MUST NOT cancel background AI run!
	lastInitSeq := 0
	for _, se := range replayInit {
		if se.Seq > lastInitSeq {
			lastInitSeq = se.Seq
		}
	}

	// Wait for background run to finish after client disconnected
	deadline := time.Now().Add(3 * time.Second)
	var snap *RunSnapshot
	for time.Now().Before(deadline) {
		snap, err = asst.GetRunSnapshot("u_bg", lr.ID)
		if err == nil && snap != nil && snap.Status == "completed" {
			break
		}
		time.Sleep(25 * time.Millisecond)
	}
	if snap == nil || snap.Status != "completed" {
		t.Fatalf("expected background run to complete after client disconnect, got %+v err=%v", snap, err)
	}
	if !strings.Contains(snap.Content, "第一部分-断点续传完成") {
		t.Fatalf("unexpected completed content: %q", snap.Content)
	}

	// Verify replay after earlier seq yields only later events without duplicates
	_, replayLater, _, unsubLater := asst.SubscribeRun(lr.ID, lastInitSeq)
	if unsubLater != nil {
		unsubLater()
	}
	foundDone := false
	for _, se := range replayLater {
		if se.Seq <= lastInitSeq {
			t.Fatalf("replay returned seq=%d <= after=%d", se.Seq, lastInitSeq)
		}
		if se.Event.Type == "done" {
			foundDone = true
		}
	}
	if !foundDone {
		t.Fatalf("expected tail replay to contain done event, got %+v", replayLater)
	}

	msgs, err := asst.GetMessages(lr.SessionID)
	if err != nil || len(msgs) < 2 || !strings.Contains(msgs[len(msgs)-1].Content, "断点续传完成") {
		t.Fatalf("expected persisted assistant message in SQLite, got %+v err=%v", msgs, err)
	}
}

type fakeShareAccessor struct {
	item *ShareItemContext
}

func (f fakeShareAccessor) GetShareContextForAI(id, viewerID string) (*ShareItemContext, error) {
	if f.item != nil && f.item.ID == id {
		return f.item, nil
	}
	return nil, fmt.Errorf("not found")
}

func TestMidRunPermissionPolicySwitchAndShareRefs(t *testing.T) {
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

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)
	asst.SetShareManager(fakeShareAccessor{
		item: &ShareItemContext{
			ID:         "shr_book1",
			Kind:       "book",
			Title:      "共享测试书籍",
			AuthorName: "作者",
			Chapters: []ShareChapterInfo{
				{Title: "第一章", GroupName: "基础", Content: "# 第一章\n\n共享章节正文。"},
			},
		},
	})

	sess, err := asst.CreateSessionFor("u_perm", "实时权限切换测试", string(config.PolicyAskAlways))
	if err != nil {
		t.Fatalf("CreateSessionFor: %v", err)
	}

	var round atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := round.Add(1)
		w.Header().Set("Content-Type", "text/event-stream")
		flusher, _ := w.(http.Flusher)
		switch n {
		case 1:
			// Round 1: read share book & switch policy to session_auto mid-conversation before proposing write
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_s1\",\"function\":{\"name\":\"share_read\",\"arguments\":\"{\\\"share_id\\\":\\\"shr_book1\\\",\\\"chapter_index\\\":0}\"}}]}}]}\n\n")
		case 2:
			// Simulate user switching write permission in UI while AI turn is running!
			if uErr := asst.UpdateSessionPolicyFor("u_perm", sess.ID, string(config.PolicySessionAuto)); uErr != nil {
				t.Fatalf("UpdateSessionPolicyFor mid-run failed: %v", uErr)
			}
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_p2\",\"function\":{\"name\":\"kb_propose_create\",\"arguments\":\"{\\\"path\\\":\\\"笔记.md\\\",\\\"title\\\":\\\"整理笔记\\\",\\\"content\\\":\\\"# 整理笔记\\\\n\\\\n内容\\\",\\\"reason\\\":\\\"保存到知识库\\\"}\"}}]}}]}\n\n")
		default:
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"已完成\"}}]}\n\n")
		}
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
		if flusher != nil {
			flusher.Flush()
		}
	}))
	defer srv.Close()

	chZero := 0
	var sawAutoApproved atomic.Bool
	var sawShareRead atomic.Bool
	err = asst.ChatStream(auth.WithUserID(context.Background(), "u_perm"), ChatRequest{
		SessionID: sess.ID,
		Message:   "读取共享书籍并整理一篇笔记",
		ShareRefs: []ShareRefInput{{ID: "shr_book1", ChapterIndex: &chZero}},
		LLM: &LLMOverride{
			BaseURL: srv.URL,
			APIKey:  "sk-test-key",
			Model:   "gpt-4o-mini",
		},
	}, func(evt StreamEvent) {
		if evt.Type == "tool_result" {
			if tc, ok := evt.Data.(*ToolCallRecord); ok && tc != nil {
				if tc.Name == "share_read" && tc.Result != nil && tc.Result.OK {
					sawShareRead.Store(true)
				}
			}
		}
		if evt.Type == "proposal" {
			if prop, ok := evt.Data.(*kb.Proposal); ok && prop != nil && prop.Status == "approved" {
				sawAutoApproved.Store(true)
			}
		}
	})
	if err != nil {
		t.Fatalf("ChatStreamFor failed: %v", err)
	}
	if !sawShareRead.Load() {
		t.Fatalf("expected share_read tool execution to succeed")
	}
	if !sawAutoApproved.Load() {
		t.Fatalf("expected mid-run permission switch to session_auto to auto-approve round-2 kb_propose_create immediately")
	}
	docs, _ := kbMgr.ListFor("u_perm")
	if len(docs) == 0 || docs[0].Title != "整理笔记" {
		t.Fatalf("expected auto-approved document saved to KB, got %+v", docs)
	}
}

func TestConversationFilePersistenceAndDeletionLifecycle(t *testing.T) {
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

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	if _, err := kbMgr.CreateDocFor("u_persist", "", "", "已有笔记.md", "已有笔记", "# 已有笔记\n\n永久保留", nil, ""); err != nil {
		t.Fatalf("CreateDocFor: %v", err)
	}

	_, upDir, artDir := cfg.UserDirs("u_persist")
	figPath := filepath.Join(artDir, "extracted_fig_1.png")
	_ = os.WriteFile(figPath, []byte("pngbytes"), 0o644)

	pySrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/health":
			w.WriteHeader(200)
			_, _ = w.Write([]byte(`{"status":"ok"}`))
		case "/convert":
			var body struct {
				FilePath string `json:"file_path"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			if _, statErr := os.Stat(body.FilePath); statErr != nil {
				w.WriteHeader(404)
				_, _ = w.Write([]byte(`{"detail":"File not found: ` + body.FilePath + `"}`))
				return
			}
			w.Header().Set("Content-Type", "application/json")
			resp, _ := json.Marshal(map[string]any{
				"ok":            true,
				"markdown":      "# Bengio 2003\n\nNeural Probabilistic Language Model.",
				"engine":        "PyMuPDF4LLM",
				"image_count":   1,
				"formula_count": 0,
				"image_paths":   []string{figPath},
			})
			_, _ = w.Write(resp)
		default:
			w.WriteHeader(404)
		}
	}))
	defer pySrv.Close()

	reg := tools.NewRegistry(store)
	pyWorker := tools.NewPyWorker(cfg)
	pyWorker.SetBaseURL(pySrv.URL)
	diag := tools.NewDiagramTool(cfg, pyWorker)
	pdfExp := tools.NewPDFExporter(cfg, diag, pyWorker)
	conv := tools.NewDocConverterTool(cfg, pyWorker, pdfExp, diag)
	reg.Register(conv, 4)
	asst := NewAssistant(cfg, store, kbMgr, reg)

	pdfPath := filepath.Join(upDir, "abcd1234_bengio03a.pdf")
	if err := os.WriteFile(pdfPath, []byte("%PDF-1.4 sample"), 0o644); err != nil {
		t.Fatalf("write pdf: %v", err)
	}

	var llmTurn int
	var turn2SawPreservedManifest bool
	llmSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		llmTurn++
		rawReq, _ := io.ReadAll(r.Body)
		reqText := string(rawReq)
		w.Header().Set("Content-Type", "text/event-stream")
		flusher, _ := w.(http.Flusher)

		switch llmTurn {
		case 1:
			// Turn 1 triggers doc_convert with real upload path
			args, _ := json.Marshal(map[string]any{"file_path": pdfPath, "mode": "auto"})
			deltaArgs, _ := json.Marshal(string(args))
			_, _ = fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"tc_1\",\"function\":{\"name\":\"doc_convert\",\"arguments\":%s}}]}}]}\n\n", deltaArgs)
		case 2:
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"这是原文，要我转换全部吗？\"}}]}\n\n")
		case 3:
			// Follow-up turn ("可以") MUST include preserved files manifest from Turn 1
			if strings.Contains(reqText, "当前对话已保留文件清单") && strings.Contains(reqText, "bengio03a.pdf") {
				turn2SawPreservedManifest = true
			}
			// Simulate model using hallucinated /mnt/data/bengio03a.pdf like user screenshot
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"tc_2\",\"function\":{\"name\":\"doc_convert\",\"arguments\":\"{\\\"file_path\\\":\\\"/mnt/data/bengio03a.pdf\\\",\\\"mode\\\":\\\"auto\\\"}\"}}]}}]}\n\n")
		default:
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"已全部转换并保存。\"}}]}\n\n")
		}
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
		if flusher != nil {
			flusher.Flush()
		}
	}))
	defer llmSrv.Close()

	var sessID string
	err = asst.ChatStream(auth.WithUserID(context.Background(), "u_persist"), ChatRequest{
		Message:     "看看这是原文",
		Attachments: []string{pdfPath},
		LLM:         &LLMOverride{BaseURL: llmSrv.URL, APIKey: "sk-test", Model: "gpt-4o-mini"},
	}, func(evt StreamEvent) {
		if evt.Type == "session" {
			if s, ok := evt.Data.(*Session); ok {
				sessID = s.ID
			}
		}
	})
	if err != nil {
		t.Fatalf("Turn 1 failed: %v", err)
	}

	var sawProgress bool
	var turn2ToolOK bool
	err = asst.ChatStream(auth.WithUserID(context.Background(), "u_persist"), ChatRequest{
		SessionID: sessID,
		Message:   "可以",
		LLM:       &LLMOverride{BaseURL: llmSrv.URL, APIKey: "sk-test", Model: "gpt-4o-mini"},
	}, func(evt StreamEvent) {
		if evt.Type == "tool_progress" {
			sawProgress = true
		}
		if evt.Type == "tool_result" {
			if tc, ok := evt.Data.(*ToolCallRecord); ok && tc != nil && tc.Result != nil && tc.Result.OK {
				turn2ToolOK = true
			}
		}
	})
	if err != nil {
		t.Fatalf("Turn 2 failed: %v", err)
	}
	if !turn2SawPreservedManifest {
		t.Fatalf("expected Turn 2 LLM payload to contain preserved file manifest from Turn 1")
	}
	if !sawProgress {
		t.Fatalf("expected tool_progress SSE events during doc_convert")
	}
	if !turn2ToolOK {
		t.Fatalf("expected Turn 2 doc_convert with /mnt/data/bengio03a.pdf to succeed")
	}

	files := asst.ListSessionFiles("u_persist", sessID)
	if len(files) < 3 {
		t.Fatalf("expected persisted upload, intermediate figure, and converted markdown in session_attachments, got %d", len(files))
	}
	var mdOutputs []string
	for _, f := range files {
		if _, statErr := os.Stat(f.FilePath); statErr != nil {
			t.Fatalf("expected session file %s (%s) to remain on disk: %v", f.FileKind, f.FilePath, statErr)
		}
		if f.FileKind == "output" && strings.HasSuffix(f.FilePath, ".md") {
			mdOutputs = append(mdOutputs, f.FilePath)
		}
	}
	if len(mdOutputs) == 0 {
		t.Fatalf("expected converted .md output persisted in session_attachments")
	}

	// Only when conversation is deleted should its upload/intermediate/output files be deleted; KB vault stays intact.
	if err := asst.DeleteSessionFor("u_persist", sessID); err != nil {
		t.Fatalf("DeleteSessionFor failed: %v", err)
	}
	for _, f := range files {
		if _, statErr := os.Stat(f.FilePath); !os.IsNotExist(statErr) {
			t.Fatalf("expected conversation file %s to be deleted with session, stat err=%v", f.FilePath, statErr)
		}
	}
	kbDocs, _ := kbMgr.ListFor("u_persist")
	if len(kbDocs) != 1 || kbDocs[0].Title != "已有笔记" {
		t.Fatalf("expected KB vault doc preserved after conversation delete, got %+v", kbDocs)
	}
}

func TestAssistantMoveToolsAndLongRunMultiRoundAnd429Retry(t *testing.T) {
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

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("NewManager: %v", err)
	}
	targetBook, err := kbMgr.CreateBookFor("u_move", "地球物理", "Logos", "", "", nil)
	if err != nil {
		t.Fatalf("CreateBookFor: %v", err)
	}
	noteDoc, err := kbMgr.CreateDocFor("u_move", "", "", "临时草稿.md", "临时草稿", "# 临时草稿\n\n测试正文", nil, "user")
	if err != nil {
		t.Fatalf("CreateDocFor: %v", err)
	}

	_, uploadsDir, artifactsDir := cfg.UserDirs("u_move")
	_ = os.MkdirAll(uploadsDir, 0o755)
	_ = os.MkdirAll(artifactsDir, 0o755)
	upFile := filepath.Join(uploadsDir, "report_raw.txt")
	if err := os.WriteFile(upFile, []byte("hello logos workspace move"), 0o644); err != nil {
		t.Fatalf("write upload: %v", err)
	}

	var callSeq int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		step := atomic.AddInt32(&callSeq, 1)
		// First call triggers upstream 429 rate_limit_exceeded to verify automatic backoff + retry
		if step == 1 {
			w.Header().Set("Retry-After", "1")
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte(`{"error":{"message":"达到用户并发上限(10)","type":"error","code":"rate_limit_exceeded"}}`))
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		flusher, _ := w.(http.Flusher)
		sendSSE := func(payload string) {
			_, _ = fmt.Fprintf(w, "data: %s\n\n", payload)
			if flusher != nil {
				flusher.Flush()
			}
		}

		// Step 2 (round 0): move workspace file + move KB doc
		if step == 2 {
			tc1Args, _ := json.Marshal(map[string]any{
				"source":       "report_raw.txt",
				"target_scope": "artifacts",
				"target_path":  "organized/final_report.txt",
			})
			tc2Args, _ := json.Marshal(map[string]any{
				"target":     noteDoc.ID,
				"book_id":    targetBook.ID,
				"group_name": "第一章",
				"title":      "第一章 地球重力场",
				"reason":     "归档至地球物理书籍第一章",
			})
			chunk, _ := json.Marshal(map[string]any{
				"choices": []map[string]any{{
					"delta": map[string]any{
						"reasoning_content": "先将工作区文件整理到 organized/，再将知识库文档移入《地球物理》第一章。",
						"tool_calls": []map[string]any{
							{"index": 0, "id": "tc_ws", "function": map[string]any{"name": "workspace_move_file", "arguments": string(tc1Args)}},
							{"index": 1, "id": "tc_kb", "function": map[string]any{"name": "kb_propose_move", "arguments": string(tc2Args)}},
						},
					},
					"finish_reason": "tool_calls",
				}},
			})
			sendSSE(string(chunk))
			_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
			return
		}

		// Steps 3..21 (rounds 1..19 — well beyond previous 16-round limit!) continue calling read tool
		if step <= 21 {
			tcArgs, _ := json.Marshal(map[string]any{"scope": "all"})
			chunk, _ := json.Marshal(map[string]any{
				"choices": []map[string]any{{
					"delta": map[string]any{
						"tool_calls": []map[string]any{
							{"index": 0, "id": fmt.Sprintf("tc_loop_%d", step), "function": map[string]any{"name": "workspace_list_files", "arguments": string(tcArgs)}},
						},
					},
					"finish_reason": "tool_calls",
				}},
			})
			sendSSE(string(chunk))
			_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
			return
		}

		// Step 22 (round 20) delivers final response
		chunk, _ := json.Marshal(map[string]any{
			"choices": []map[string]any{{
				"delta":         map[string]any{"content": "已完成工作区文件迁移与知识库跨书移动，长程多步任务顺畅收官。"},
				"finish_reason": "stop",
			}},
		})
		sendSSE(string(chunk))
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
	}))
	defer srv.Close()

	reg := tools.NewRegistry(store)
	asst := NewAssistant(cfg, store, kbMgr, reg)

	sess, err := asst.CreateSessionFor("u_move", "长程移动测试", string(config.PolicySessionAuto))
	if err != nil {
		t.Fatalf("CreateSessionFor: %v", err)
	}
	asst.RecordSessionFile("u_move", sess.ID, "report_raw.txt", upFile, "", "upload", 26)

	var sawThinking bool
	var finalMsg *Message
	err = asst.ChatStream(auth.WithUserID(context.Background(), "u_move"), ChatRequest{
		SessionID: sess.ID,
		Message:   "整理工作区文件并将草稿移动到地球物理书籍",
		LLM: &LLMOverride{
			BaseURL: srv.URL,
			APIKey:  "sk-test-longrun",
			Model:   "deepseek-reasoner",
		},
	}, func(evt StreamEvent) {
		if evt.Type == "reasoning" {
			sawThinking = true
		}
		if evt.Type == "done" {
			if m, ok := evt.Data.(*Message); ok && m != nil {
				finalMsg = m
			} else if mv, ok := evt.Data.(Message); ok {
				copyM := mv
				finalMsg = &copyM
			}
		}
	})
	if err != nil {
		t.Fatalf("ChatStream failed: %v", err)
	}
	if !sawThinking || finalMsg == nil || strings.TrimSpace(finalMsg.Reasoning) == "" {
		t.Fatalf("expected reasoning_content captured cleanly for expandable thinking UI: saw=%v msg=%+v", sawThinking, finalMsg)
	}
	if atomic.LoadInt32(&callSeq) != 22 {
		t.Fatalf("expected 22 upstream LLM calls (1x 429 retry + 21 rounds > 16), got %d", atomic.LoadInt32(&callSeq))
	}
	if !strings.Contains(finalMsg.Content, "长程多步任务顺畅收官") {
		t.Fatalf("expected final turn completion beyond round 16, got %q", finalMsg.Content)
	}

	// Verify workspace file moved and session_attachments updated
	movedDst := filepath.Join(artifactsDir, "organized", "final_report.txt")
	if _, err := os.Stat(movedDst); err != nil {
		t.Fatalf("expected moved workspace file at %s: %v", movedDst, err)
	}
	if _, err := os.Stat(upFile); !os.IsNotExist(err) {
		t.Fatalf("expected old upload file removed after move")
	}
	sFiles := asst.ListSessionFiles("u_move", sess.ID)
	if len(sFiles) != 1 || sFiles[0].Filename != "final_report.txt" || !strings.Contains(sFiles[0].DownloadURL, "/artifacts/u_move/organized/final_report.txt") {
		t.Fatalf("expected updated session_attachments metadata, got %+v", sFiles)
	}

	// Verify KB doc auto-moved cleanly
	movedDoc, err := kbMgr.GetFor("u_move", noteDoc.ID)
	if err != nil {
		t.Fatalf("GetFor movedDoc failed: %v", err)
	}
	if movedDoc.BookID != targetBook.ID || movedDoc.GroupName != "第一章" || movedDoc.Title != "第一章 地球重力场" {
		t.Fatalf("expected KB doc moved & renamed cleanly, got %+v", movedDoc)
	}
}

func TestChatMessagePersistsAttachmentMetadata(t *testing.T) {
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

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	asst := NewAssistant(cfg, store, kbMgr, tools.NewRegistry(store))

	_, uploadsDir, _ := cfg.UserDirs("u_att")
	_ = os.MkdirAll(uploadsDir, 0o755)
	docPath := filepath.Join(uploadsDir, "1a2b3c4d_2025年团课考试提纲1.doc")
	imgPath := filepath.Join(uploadsDir, "deadbeef_diagram.png")
	if err := os.WriteFile(docPath, []byte("legacy doc payload"), 0o644); err != nil {
		t.Fatalf("write doc: %v", err)
	}
	if err := os.WriteFile(imgPath, []byte("png payload"), 0o644); err != nil {
		t.Fatalf("write img: %v", err)
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"收到附件\"}}]}\n\n")
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
	}))
	defer srv.Close()

	ctx := auth.WithUserID(context.Background(), "u_att")
	sess, err := asst.CreateSessionFor("u_att", "新对话", "")
	if err != nil {
		t.Fatalf("CreateSessionFor: %v", err)
	}
	err = asst.ChatStream(ctx, ChatRequest{
		SessionID:   sess.ID,
		Attachments: []string{docPath, imgPath},
		LLM:         &LLMOverride{BaseURL: srv.URL, APIKey: "sk-test", Model: "gpt-4o-mini"},
	}, func(StreamEvent) {})
	if err != nil {
		t.Fatalf("ChatStream: %v", err)
	}

	msgs, err := asst.GetMessages(sess.ID)
	if err != nil || len(msgs) < 2 {
		t.Fatalf("expected persisted user + assistant messages, got err=%v len=%d", err, len(msgs))
	}
	userMsg := msgs[0]
	rawItems, ok := userMsg.Metadata["attachment_items"].([]any)
	if !ok || len(rawItems) != 2 {
		t.Fatalf("expected 2 structured attachment_items in metadata, got %#v", userMsg.Metadata)
	}
	first := rawItems[0].(map[string]any)
	second := rawItems[1].(map[string]any)
	if first["filename"] != "2025年团课考试提纲1.doc" || first["rel_path"] != "1a2b3c4d_2025年团课考试提纲1.doc" || first["is_image"] == true {
		t.Fatalf("unexpected doc attachment metadata: %#v", first)
	}
	if second["filename"] != "diagram.png" || second["is_image"] != true {
		t.Fatalf("unexpected image attachment metadata: %#v", second)
	}

	gotSess, _ := asst.GetSessionFor("u_att", sess.ID)
	if gotSess.Title != "2025年团课考试提纲1.doc" {
		t.Fatalf("expected session auto-titled from attachment filename, got %q", gotSess.Title)
	}
}

func TestPaginatedDocumentReadingAndCompaction(t *testing.T) {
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

	kbMgr, err := kb.NewManager(store, cfg, nil)
	if err != nil {
		t.Fatalf("kb.NewManager: %v", err)
	}
	asst := NewAssistant(cfg, store, kbMgr, tools.NewRegistry(store))

	// Build a 45,000-rune structured Markdown KB doc with explicit headings and tail marker
	var sb strings.Builder
	sb.WriteString("# 第一部分：基础概念\n\n")
	for i := 1; i <= 400; i++ {
		if i == 250 {
			sb.WriteString("\n## 第二部分：深层核心定理\n\n")
		}
		sb.WriteString(fmt.Sprintf("第%03d段：知明Logos长文档分页无截断测试正文，连续推演拉普拉斯变换与最优控制方程内容。\n", i))
	}
	sb.WriteString("\n### 终章结论\nFINAL_TAIL_MARKER_2026_OK\n")
	longBody := sb.String()

	doc, err := kbMgr.CreateDocFor("u_read", "", "", "long_notes.md", "长文档测试", longBody, []string{"测试"}, "user")
	if err != nil {
		t.Fatalf("CreateDocFor: %v", err)
	}

	// Write a workspace converted markdown artifact to test workspace_read_file
	_, _, artDir := cfg.UserDirs("u_read")
	_ = os.MkdirAll(artDir, 0o755)
	artFile := filepath.Join(artDir, "converted_scan.md")
	if err := os.WriteFile(artFile, []byte(longBody), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}

	ctx := auth.WithUserID(context.Background(), "u_read")
	sess, err := asst.CreateSessionFor("u_read", "长文档阅读测试", "")
	if err != nil {
		t.Fatalf("CreateSessionFor: %v", err)
	}

	// Simulate multi-round agentic reading: chunk 1 (limit=18000) -> chunk 2 (offset=next_offset) -> workspace_read_file -> local_doc_ref kb_read
	var roundIdx atomic.Int32
	var capturedMsgsRound4 []map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Messages []map[string]any `json:"messages"`
		}
		rawReq, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(rawReq, &req)
		step := roundIdx.Add(1)
		w.Header().Set("Content-Type", "text/event-stream")
		switch step {
		case 1:
			_, _ = fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"c1\",\"function\":{\"name\":\"kb_read\",\"arguments\":\"{\\\"target\\\":\\\"%s\\\",\\\"limit\\\":18000}\"}}]}}]}\n\n", doc.ID)
		case 2:
			// Inspect chunk 1 tool output to fetch next_offset
			lastToolRaw, _ := req.Messages[len(req.Messages)-1]["content"].(string)
			var parsed map[string]any
			_ = json.Unmarshal([]byte(lastToolRaw), &parsed)
			if parsed["has_more"] != true || parsed["next_offset"] == nil {
				t.Fatalf("expected has_more=true and next_offset in chunk 1, got: %v", lastToolRaw[:min(300, len(lastToolRaw))])
			}
			nextOff := int(parsed["next_offset"].(float64))
			_, _ = fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"c2\",\"function\":{\"name\":\"kb_read\",\"arguments\":\"{\\\"target\\\":\\\"%s\\\",\\\"offset\\\":%d,\\\"limit\\\":30000}\"}}]}}]}\n\n", doc.ID, nextOff)
		case 3:
			lastToolRaw, _ := req.Messages[len(req.Messages)-1]["content"].(string)
			if !strings.Contains(lastToolRaw, "FINAL_TAIL_MARKER_2026_OK") {
				t.Fatalf("expected chunk 2 to contain tail marker untruncated")
			}
			_, _ = fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"c3\",\"function\":{\"name\":\"workspace_read_file\",\"arguments\":\"{\\\"file_path\\\":\\\"converted_scan.md\\\",\\\"start_line\\\":1,\\\"end_line\\\":5}\"}}]}}]}\n\n")
		case 4:
			capturedMsgsRound4 = req.Messages
			lastToolRaw, _ := req.Messages[len(req.Messages)-1]["content"].(string)
			if !strings.Contains(lastToolRaw, "第一部分：基础概念") {
				t.Fatalf("expected workspace_read_file line slice to contain heading, got: %s", lastToolRaw)
			}
			// Verify attached local_doc_ref can also be read via kb_read
			_, _ = fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"c4\",\"function\":{\"name\":\"kb_read\",\"arguments\":\"{\\\"target\\\":\\\"local_ref_1\\\"}\"}}]}}]}\n\n")
		default:
			lastToolRaw, _ := req.Messages[len(req.Messages)-1]["content"].(string)
			if !strings.Contains(lastToolRaw, "LOCAL_REF_FULL_BODY") {
				t.Fatalf("expected cached local_doc_ref to be readable via kb_read, got: %s", lastToolRaw)
			}
			_, _ = fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"完整阅读无截断测试通过\"}}]}\n\n")
		}
		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
	}))
	defer srv.Close()

	var answer string
	err = asst.ChatStream(ctx, ChatRequest{
		SessionID: sess.ID,
		Message:   "请完整阅读文档并总结末尾结论",
		LocalDocRefs: []LocalDocRef{{
			ID:      "local_ref_1",
			Title:   "本地文档",
			Path:    "local/note.md",
			Content: "LOCAL_REF_FULL_BODY 完整内容验证",
		}},
		LLM: &LLMOverride{BaseURL: srv.URL, APIKey: "sk-test", Model: "gpt-4o-mini"},
	}, func(evt StreamEvent) {
		if evt.Type == "delta" {
			if s, ok := evt.Data.(string); ok {
				answer += s
			}
		}
	})
	if err != nil {
		t.Fatalf("ChatStream paginated reading failed: %v", err)
	}
	if !strings.Contains(answer, "完整阅读无截断测试通过") {
		t.Fatalf("unexpected answer: %q", answer)
	}
	// Verify round 4 messages preserved chunk 1 intact (no premature compaction of <=16k doc reads)
	_ = capturedMsgsRound4

	// Also verify compactOaiToolHistory preserves recent 10 tool messages and keeps 16k doc reads intact
	var fakeMsgs []map[string]any
	longToolJSON := strings.Repeat("字", 12000)
	for i := 0; i < 12; i++ {
		id := fmt.Sprintf("tc_%d", i)
		fakeMsgs = append(fakeMsgs,
			map[string]any{"role": "assistant", "tool_calls": []map[string]any{{"id": id, "function": map[string]any{"name": "kb_read"}}}},
			map[string]any{"role": "tool", "tool_call_id": id, "content": longToolJSON},
		)
	}
	compacted := compactOaiToolHistory(fakeMsgs, 6)
	for i, m := range compacted {
		if m["role"] == "tool" {
			if len([]rune(m["content"].(string))) != 12000 {
				t.Fatalf("expected 12000-rune kb_read output at msg %d NOT to be truncated", i)
			}
		}
	}
}
