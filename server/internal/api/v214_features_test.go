package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"logos-server/internal/toolbox"
	"logos-server/internal/tools"
)

func TestV214DerivedDocExtensionsAndPresets(t *testing.T) {
	cases := []struct {
		in   string
		stem string
		ext  string
	}{
		{"手写笔记.lhw", "手写笔记", ".lhw"},
		{"项目预算.sheet.md", "项目预算", ".sheet.md"},
		{"格言集.quotes.md", "格言集", ".quotes.md"},
		{"商业发票.fdoc.md", "商业发票", ".fdoc.md"},
		{"旧简历.resume.md", "旧简历", ".resume.md"},
		{"日程.plan.md", "日程", ".plan.md"},
		{"普通文档.md", "普通文档", ".md"},
	}
	for _, tc := range cases {
		stem, ext := tools.SplitDerivedDocExt(tc.in)
		if stem != tc.stem || ext != tc.ext {
			t.Fatalf("SplitDerivedDocExt(%q) = (%q, %q), want (%q, %q)", tc.in, stem, ext, tc.stem, tc.ext)
		}
	}

	for _, tpl := range []string{
		tools.ResumeTemplateInvoice,
		tools.ResumeTemplateCertificate,
		tools.ResumeTemplateIDCard,
		tools.ResumeTemplateLetter,
	} {
		dsl := tools.BuildPresetResumeDSL(tpl, nil, "")
		if !strings.Contains(dsl, "@doc type=") {
			t.Fatalf("preset %s missing @doc header: %s", tpl, dsl[:min(len(dsl), 80)])
		}
		spec, err := tools.ParseResumeDSL(dsl)
		if err != nil {
			t.Fatalf("ParseResumeDSL(%s) failed: %v", tpl, err)
		}
		if len(spec.Blocks) == 0 {
			t.Fatalf("preset %s produced 0 blocks", tpl)
		}
	}
}

func TestV214LHWAndToolboxUninstallClearData(t *testing.T) {
	store, authSvc, _, _, _, srv := setupV210TestEnv(t)
	uid := "u_v214_1"
	if _, err := store.DB.Exec(`INSERT INTO users (id, email, username, display_name, password_hash, quota_bytes, created_at, updated_at) VALUES (?, 'v214@example.com', 'v214user', 'V214 Tester', 'x', 67108864, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`, uid); err != nil {
		t.Fatalf("seed user: %v", err)
	}

	// Verify .lhw path preservation (never appends .md)
	doc, err := srv.kbMgr.CreateFor(uid, "", "手写笔记.lhw", "手写笔记", `{"format":"logos-handwriting","version":1,"pages":[]}`, nil, "test")
	if err != nil {
		t.Fatalf("CreateFor .lhw failed: %v", err)
	}
	if !strings.HasSuffix(strings.ToLower(doc.Path), ".lhw") {
		t.Fatalf("expected .lhw path without appended .md, got %q", doc.Path)
	}

	// Verify catalog updates
	cat := toolbox.BuildCatalog("", nil)
	foundQuotes := false
	foundFormatted := false
	for _, it := range cat {
		if it.ID == "sage_quotes" {
			foundQuotes = true
		}
		if it.ID == "resume" {
			if it.Name != "格式化文档" {
				t.Fatalf("expected resume tool renamed to 格式化文档, got %q", it.Name)
			}
			if it.Version != "1.2.0" {
				t.Fatalf("expected resume version 1.2.0, got %q", it.Version)
			}
			foundFormatted = true
		}
	}
	if !foundQuotes || !foundFormatted {
		t.Fatalf("missing expected catalog items: sage_quotes=%v resume=%v", foundQuotes, foundFormatted)
	}

	// Verify uninstall with clear_data=false preserves DB rows, clear_data=true removes them
	tok := authSvc.IssueToken(uid)
	_, err = store.DB.Exec(`INSERT OR REPLACE INTO user_infovaults (owner_id, data_json, updated_at) VALUES (?, '{}', '2026-01-01T00:00:00Z')`, uid)
	if err != nil {
		t.Fatalf("seed user_infovaults: %v", err)
	}

	bodyKeep, _ := json.Marshal(map[string]any{"tool_ids": []string{"infovault"}, "clear_data": false})
	reqKeep := httptest.NewRequest(http.MethodPost, "/api/toolbox/uninstall", bytes.NewReader(bodyKeep))
	reqKeep.Header.Set("Authorization", "Bearer "+tok)
	reqKeep.Header.Set("Content-Type", "application/json")
	recKeep := httptest.NewRecorder()
	srv.Handler().ServeHTTP(recKeep, reqKeep)
	if recKeep.Code != 200 {
		t.Fatalf("uninstall keep status = %d, body = %s", recKeep.Code, recKeep.Body.String())
	}
	var cnt int
	_ = store.DB.QueryRow(`SELECT COUNT(*) FROM user_infovaults WHERE owner_id = ?`, uid).Scan(&cnt)
	if cnt != 1 {
		t.Fatalf("expected user_infovaults preserved on clear_data=false, found %d", cnt)
	}

	bodyClear, _ := json.Marshal(map[string]any{"tool_ids": []string{"infovault"}, "clear_data": true})
	reqClear := httptest.NewRequest(http.MethodPost, "/api/toolbox/uninstall", bytes.NewReader(bodyClear))
	reqClear.Header.Set("Authorization", "Bearer "+tok)
	reqClear.Header.Set("Content-Type", "application/json")
	recClear := httptest.NewRecorder()
	srv.Handler().ServeHTTP(recClear, reqClear)
	if recClear.Code != 200 {
		t.Fatalf("uninstall clear status = %d, body = %s", recClear.Code, recClear.Body.String())
	}
	_ = store.DB.QueryRow(`SELECT COUNT(*) FROM user_infovaults WHERE owner_id = ?`, uid).Scan(&cnt)
	if cnt != 0 {
		t.Fatalf("expected user_infovaults cleared on clear_data=true, found %d", cnt)
	}
}
