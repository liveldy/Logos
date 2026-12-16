package tools

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"net/url"
	"strings"

	"logos-server/internal/auth"

	"golang.org/x/net/html"
)

func buildCustomSearchURL(tpl, query string) (string, error) {
	raw := strings.TrimSpace(tpl)
	if raw == "" {
		return "", fmt.Errorf("自定义搜索引擎 URL 模板为空")
	}
	esc := url.QueryEscape(query)
	var finalURL string
	if strings.Contains(raw, "{query}") {
		finalURL = strings.ReplaceAll(raw, "{query}", esc)
	} else if strings.Contains(raw, "%s") {
		finalURL = strings.ReplaceAll(raw, "%s", esc)
	} else {
		sep := "?"
		if strings.Contains(raw, "?") {
			sep = "&"
		}
		finalURL = raw + sep + "q=" + esc
	}
	u, err := url.Parse(finalURL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return "", fmt.Errorf("仅支持合法的 http/https 检索地址: %s", finalURL)
	}
	return finalURL, nil
}

func resolveCustomMetaEngines(cfg *auth.MetaSearchConfig, preset string, explicit []string) ([]string, int) {
	if len(explicit) > 0 {
		return explicit, 0
	}
	if cfg == nil {
		return nil, 0
	}
	lp := strings.ToLower(strings.TrimSpace(preset))
	for _, pr := range cfg.Presets {
		if strings.ToLower(strings.TrimSpace(pr.ID)) == lp || (lp != "" && strings.EqualFold(strings.TrimSpace(pr.Name), strings.TrimSpace(preset))) {
			if len(pr.Engines) > 0 {
				return append([]string(nil), pr.Engines...), pr.Limit
			}
		}
	}
	return nil, 0
}

func findCustomEngineSpec(cfg *auth.MetaSearchConfig, engineID string) *auth.MetaSearchEngineSpec {
	if cfg == nil {
		return nil
	}
	nid := strings.ToLower(strings.TrimSpace(engineID))
	for i := range cfg.CustomEngines {
		if strings.ToLower(strings.TrimSpace(cfg.CustomEngines[i].ID)) == nid {
			return &cfg.CustomEngines[i]
		}
	}
	return nil
}

func (t *MetaSearchTool) queryCustomEngine(ctx context.Context, spec auth.MetaSearchEngineSpec, query string) ([]SearchResult, error) {
	switch strings.ToLower(strings.TrimSpace(spec.Kind)) {
	case "builtin":
		switch spec.ID {
		case "searxng":
			return t.searchSearXNG(ctx, query)
		case "bing":
			return t.searchBing(ctx, query)
		case "baidu":
			return t.searchBaidu(ctx, query)
		case "sogou":
			return t.searchSogou(ctx, query)
		case "wikipedia":
			return t.searchWikipedia(ctx, query)
		case "github":
			return t.searchGitHub(ctx, query)
		case "openalex":
			return t.searchOpenAlex(ctx, query)
		case "arxiv":
			return t.searchArxiv(ctx, query)
		default:
			if strings.TrimSpace(spec.URLTemplate) != "" {
				return t.searchCustomHTML(ctx, spec.URLTemplate, query)
			}
			return nil, fmt.Errorf("未知内建引擎: %s", spec.ID)
		}
	case "searxng":
		base := strings.TrimSpace(spec.URLTemplate)
		if base == "" {
			return t.searchSearXNG(ctx, query)
		}
		searchURL, err := buildCustomSearchURL(strings.TrimRight(base, "/")+"/search?q={query}&format=json", query)
		if err != nil {
			return nil, err
		}
		if strings.Contains(base, "{query}") {
			searchURL, err = buildCustomSearchURL(base, query)
			if err != nil {
				return nil, err
			}
		}
		body, code, err := t.fetch(ctx, searchURL, map[string]string{"User-Agent": "LogosAssistant/1.0"})
		if err != nil {
			return nil, err
		}
		if code != 200 {
			return nil, fmt.Errorf("%s HTTP %d", spec.Name, code)
		}
		var payload struct {
			Results []struct {
				Title   string `json:"title"`
				URL     string `json:"url"`
				Content string `json:"content"`
			} `json:"results"`
		}
		if err := json.Unmarshal(body, &payload); err != nil {
			return nil, err
		}
		var out []SearchResult
		for _, r := range payload.Results {
			if strings.TrimSpace(r.URL) == "" {
				continue
			}
			out = append(out, SearchResult{
				Title:   strings.TrimSpace(r.Title),
				URL:     strings.TrimSpace(r.URL),
				Snippet: trimRunes(stripHTMLTags(r.Content), 220),
			})
			if len(out) >= 12 {
				break
			}
		}
		return out, nil
	case "rss":
		return t.searchCustomRSS(ctx, spec.URLTemplate, query)
	case "json_api":
		return t.searchCustomJSON(ctx, spec, query)
	default:
		return t.searchCustomHTML(ctx, spec.URLTemplate, query)
	}
}

func (t *MetaSearchTool) searchCustomHTML(ctx context.Context, tpl, query string) ([]SearchResult, error) {
	u, err := buildCustomSearchURL(tpl, query)
	if err != nil {
		return nil, err
	}
	body, code, err := t.fetch(ctx, u, map[string]string{"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) LogosSearch/1.0"})
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("自定义检索 HTTP %d", code)
	}
	parsedBase, _ := url.Parse(u)
	doc, err := html.Parse(strings.NewReader(string(body)))
	if err != nil {
		return nil, err
	}
	var out []SearchResult
	seenURL := map[string]bool{}
	walkHTML(doc, func(n *html.Node) {
		if len(out) >= 12 {
			return
		}
		if n.Type == html.ElementNode && n.Data == "a" {
			href := strings.TrimSpace(attr(n, "href"))
			if href == "" || strings.HasPrefix(href, "#") || strings.HasPrefix(strings.ToLower(href), "javascript:") {
				return
			}
			if parsedBase != nil {
				if ref, pErr := url.Parse(href); pErr == nil {
					href = parsedBase.ResolveReference(ref).String()
				}
			}
			if !strings.HasPrefix(href, "http://") && !strings.HasPrefix(href, "https://") {
				return
			}
			title := strings.Join(strings.Fields(nodeText(n)), " ")
			if len([]rune(title)) < 4 || seenURL[href] {
				return
			}
			// Skip navigation links with identical host root path
			if uHref, err := url.Parse(href); err == nil && (uHref.Path == "" || uHref.Path == "/") && uHref.RawQuery == "" {
				return
			}
			seenURL[href] = true
			snip := ""
			if n.Parent != nil {
				snip = trimRunes(strings.TrimSpace(strings.TrimPrefix(nodeText(n.Parent), title)), 200)
			}
			out = append(out, SearchResult{
				Title:   trimRunes(title, 120),
				URL:     href,
				Snippet: snip,
			})
		}
	})
	return out, nil
}

func (t *MetaSearchTool) searchCustomRSS(ctx context.Context, tpl, query string) ([]SearchResult, error) {
	u, err := buildCustomSearchURL(tpl, query)
	if err != nil {
		return nil, err
	}
	body, code, err := t.fetch(ctx, u, map[string]string{"User-Agent": "LogosAssistant/1.0"})
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("RSS HTTP %d", code)
	}
	var rss struct {
		Channel struct {
			Items []struct {
				Title       string `xml:"title"`
				Link        string `xml:"link"`
				Description string `xml:"description"`
			} `xml:"item"`
		} `xml:"channel"`
		Entries []struct {
			Title string `xml:"title"`
			Link  struct {
				Href string `xml:"href,attr"`
			} `xml:"link"`
			ID      string `xml:"id"`
			Summary string `xml:"summary"`
		} `xml:"entry"`
	}
	if err := xml.Unmarshal(body, &rss); err != nil {
		return nil, err
	}
	var out []SearchResult
	for _, it := range rss.Channel.Items {
		if strings.TrimSpace(it.Link) == "" || strings.TrimSpace(it.Title) == "" {
			continue
		}
		out = append(out, SearchResult{
			Title:   strings.TrimSpace(it.Title),
			URL:     strings.TrimSpace(it.Link),
			Snippet: trimRunes(stripHTMLTags(it.Description), 220),
		})
		if len(out) >= 12 {
			return out, nil
		}
	}
	for _, e := range rss.Entries {
		link := strings.TrimSpace(e.Link.Href)
		if link == "" {
			link = strings.TrimSpace(e.ID)
		}
		if link == "" || strings.TrimSpace(e.Title) == "" {
			continue
		}
		out = append(out, SearchResult{
			Title:   strings.TrimSpace(e.Title),
			URL:     link,
			Snippet: trimRunes(stripHTMLTags(e.Summary), 220),
		})
		if len(out) >= 12 {
			break
		}
	}
	return out, nil
}

func extractJSONValue(obj any, dottedPath string) any {
	cur := obj
	for _, part := range strings.Split(strings.TrimSpace(dottedPath), ".") {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		m, ok := cur.(map[string]any)
		if !ok {
			return nil
		}
		cur = m[part]
	}
	return cur
}

func pickJSONStringField(m map[string]any, candidates ...string) string {
	for _, c := range candidates {
		c = strings.TrimSpace(c)
		if c == "" {
			continue
		}
		if v := extractJSONValue(m, c); v != nil {
			if s, ok := v.(string); ok && strings.TrimSpace(s) != "" {
				return strings.TrimSpace(s)
			}
		}
	}
	return ""
}

func (t *MetaSearchTool) searchCustomJSON(ctx context.Context, spec auth.MetaSearchEngineSpec, query string) ([]SearchResult, error) {
	u, err := buildCustomSearchURL(spec.URLTemplate, query)
	if err != nil {
		return nil, err
	}
	body, code, err := t.fetch(ctx, u, map[string]string{"User-Agent": "LogosAssistant/1.0", "Accept": "application/json"})
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("%s HTTP %d", spec.Name, code)
	}
	var root any
	if err := json.Unmarshal(body, &root); err != nil {
		return nil, err
	}
	var arr []any
	if spec.JSONResultsPath != "" {
		if v, ok := extractJSONValue(root, spec.JSONResultsPath).([]any); ok {
			arr = v
		}
	}
	if arr == nil {
		if direct, ok := root.([]any); ok {
			arr = direct
		} else {
			for _, fallback := range []string{"results", "items", "data", "data.results", "data.items", "message.items"} {
				if v, ok := extractJSONValue(root, fallback).([]any); ok {
					arr = v
					break
				}
			}
		}
	}
	var out []SearchResult
	for _, rawItem := range arr {
		m, ok := rawItem.(map[string]any)
		if !ok {
			continue
		}
		title := pickJSONStringField(m, spec.JSONTitleField, "title", "name", "full_name")
		href := pickJSONStringField(m, spec.JSONURLField, "url", "html_url", "link", "id")
		snip := pickJSONStringField(m, spec.JSONSnippetField, "snippet", "description", "content", "abstract", "summary")
		if title == "" && href == "" {
			continue
		}
		out = append(out, SearchResult{
			Title:   trimRunes(firstMetaString(title, href), 140),
			URL:     href,
			Snippet: trimRunes(stripHTMLTags(snip), 220),
		})
		if len(out) >= 12 {
			break
		}
	}
	return out, nil
}

func firstMetaString(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}
