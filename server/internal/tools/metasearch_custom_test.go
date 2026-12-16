package tools

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"logos-server/internal/auth"
)

func TestMetaSearchCustomEnginesAndPresets(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/json":
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"data": map[string]any{
					"rows": []map[string]any{
						{"name": "Custom JSON Paper", "link": "https://example.org/paper/1", "desc": "Quantum simulation notes"},
					},
				},
			})
		case "/rss":
			w.Header().Set("Content-Type", "application/xml")
			_, _ = w.Write([]byte(`<rss><channel><item><title>Custom RSS Feed</title><link>https://example.org/rss/1</link><description>Latest archive</description></item></channel></rss>`))
		default:
			w.Header().Set("Content-Type", "text/html")
			_, _ = w.Write([]byte(`<html><body><div><a href="https://example.org/docs/guide">Custom HTML Docs</a><span>Full handbook snippet</span></div></body></html>`))
		}
	}))
	defer srv.Close()

	prefs := map[string]any{
		"metasearch": map[string]any{
			"enabled_engines": []any{"my_json", "my_rss", "my_html"},
			"default_preset":  "my_combo",
			"default_limit":   10,
			"custom_engines": []any{
				map[string]any{
					"id":                "my_json",
					"name":              "JSON 学术源",
					"kind":              "json_api",
					"url_template":      srv.URL + "/json?q={query}",
					"enabled":           true,
					"json_results_path": "data.rows",
					"json_title_field":  "name",
					"json_url_field":    "link",
					"json_snippet_field": "desc",
				},
				map[string]any{
					"id":           "my_rss",
					"name":         "RSS 订阅源",
					"kind":         "rss",
					"url_template": srv.URL + "/rss?q={query}",
					"enabled":      true,
				},
				map[string]any{
					"id":           "my_html",
					"name":         "HTML 文档源",
					"kind":         "html_generic",
					"url_template": srv.URL + "/html?q={query}",
					"enabled":      true,
				},
			},
			"presets": []any{
				map[string]any{
					"id":      "my_combo",
					"name":    "个人全自定义组合",
					"engines": []any{"my_json", "my_rss", "my_html"},
					"limit":   5,
				},
			},
		},
	}

	cfg := auth.ParseMetaSearchMap(prefs, "")
	if cfg.DefaultPreset != "my_combo" || len(cfg.CustomEngines) != 3 || len(cfg.Presets) != 1 {
		t.Fatalf("unexpected parsed custom metasearch config: %#v", cfg)
	}

	tool := NewMetaSearchTool(nil)
	ctx := auth.WithMetaSearchConfig(context.Background(), cfg)
	res, err := tool.Execute(ctx, "test", json.RawMessage(`{"query":"quantum"}`))
	if err != nil {
		t.Fatalf("MetaSearchTool Execute failed: %v", err)
	}
	if !res.OK {
		t.Fatalf("expected OK result, got %#v", res)
	}
	resultsSlice, _ := res.Data["results"].([]SearchResult)
	if len(resultsSlice) != 3 {
		t.Fatalf("expected 3 merged results from custom json/rss/html engines, got %d (%#v)", len(resultsSlice), resultsSlice)
	}
}
