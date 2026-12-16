package tools

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"sync"
	"time"

	"golang.org/x/net/html"

	"logos-server/internal/auth"
	"logos-server/internal/config"
)

type MetaSearchTool struct {
	cfg    *config.Config
	client *http.Client
}

func NewMetaSearchTool(cfg *config.Config) *MetaSearchTool {
	return &MetaSearchTool{
		cfg: cfg,
		client: &http.Client{
			Timeout: 8 * time.Second,
		},
	}
}

func (t *MetaSearchTool) ID() string   { return "meta_search" }
func (t *MetaSearchTool) Name() string { return "Meta-Search Aggregator" }
func (t *MetaSearchTool) ZhName() string {
	return "聚合搜索引擎"
}
func (t *MetaSearchTool) Category() string { return "search" }
func (t *MetaSearchTool) Description() string {
	return "高并发聚合搜索引擎：并行检索并利用 RRF 算法融合排重 SearXNG、Bing、百度、搜狗、Wikipedia（中/英）、GitHub、OpenAlex 学术论文与 arXiv 的搜索结果，返回结构化摘要与引用链接。"
}

func (t *MetaSearchTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"required": []string{"query"},
		"properties": map[string]any{
			"query": map[string]any{
				"type":        "string",
				"description": "检索关键词或学术问题",
			},
			"preset": map[string]any{
				"type":        "string",
				"enum":        []string{"all", "web", "academic", "code"},
				"default":     "all",
				"description": "搜索聚合分组：all(全引擎)、web(通用网页)、academic(论文百科)、code(开源代码)",
			},
			"engines": map[string]any{
				"type":        "array",
				"items":       map[string]any{"type": "string"},
				"description": "可选指定引擎列表：searxng, bing, baidu, sogou, wikipedia, github, openalex, arxiv",
			},
			"limit": map[string]any{
				"type":        "integer",
				"default":     12,
				"description": "返回合并后的最大结果条数",
			},
		},
	}
}

type SearchResult struct {
	Title   string   `json:"title"`
	URL     string   `json:"url"`
	Snippet string   `json:"snippet"`
	Engines []string `json:"engines"`
	Score   float64  `json:"score"`
	Source  string   `json:"source,omitempty"`
}

type EngineStatus struct {
	Engine     string `json:"engine"`
	Count      int    `json:"count"`
	DurationMs int64  `json:"duration_ms"`
	Error      string `json:"error,omitempty"`
}

type searchParams struct {
	Query   string   `json:"query"`
	Preset  string   `json:"preset"`
	Engines []string `json:"engines"`
	Limit   int      `json:"limit"`
}

func (t *MetaSearchTool) Execute(ctx context.Context, caller string, raw json.RawMessage) (*Result, error) {
	var p searchParams
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("invalid search params: %w", err)
	}
	q := strings.TrimSpace(p.Query)
	if q == "" {
		return nil, fmt.Errorf("query 不能为空")
	}
	userCfg, hasCfg := auth.MetaSearchConfigFromContext(ctx)
	var cfgPtr *auth.MetaSearchConfig
	if hasCfg {
		cfgPtr = &userCfg
	}
	if strings.TrimSpace(p.Preset) == "" && hasCfg && strings.TrimSpace(userCfg.DefaultPreset) != "" {
		p.Preset = strings.TrimSpace(userCfg.DefaultPreset)
	}
	engines, presetLimit := resolveCustomMetaEngines(cfgPtr, p.Preset, p.Engines)
	if len(engines) == 0 {
		engines = t.resolveEngines(p.Preset, p.Engines, cfgPtr)
	}
	if p.Limit <= 0 {
		if presetLimit > 0 {
			p.Limit = presetLimit
		} else if hasCfg && userCfg.DefaultLimit > 0 {
			p.Limit = userCfg.DefaultLimit
		}
	}
	if p.Limit <= 0 || p.Limit > 50 {
		p.Limit = 12
	}
	if hasCfg && len(p.Engines) == 0 && len(userCfg.EnabledEngines) > 0 {
		allowed := make(map[string]bool, len(userCfg.EnabledEngines))
		for _, e := range userCfg.EnabledEngines {
			norm := strings.ToLower(strings.TrimSpace(e))
			if norm != "" {
				allowed[norm] = true
			}
		}
		var filtered []string
		for _, e := range engines {
			if allowed[strings.ToLower(strings.TrimSpace(e))] {
				filtered = append(filtered, e)
			}
		}
		if len(filtered) > 0 {
			engines = filtered
		} else {
			engines = append([]string(nil), userCfg.EnabledEngines...)
		}
	}
	type engineOut struct {
		engine  string
		results []SearchResult
		durMs   int64
		err     error
	}

	ch := make(chan engineOut, len(engines))
	var wg sync.WaitGroup
	for _, eng := range engines {
		wg.Add(1)
		go func(e string) {
			defer wg.Done()
			eCtx, cancel := context.WithTimeout(ctx, 7*time.Second)
			defer cancel()
			s := time.Now()
			res, err := t.queryEngine(eCtx, e, q)
			ch <- engineOut{
				engine:  e,
				results: res,
				durMs:   time.Since(s).Milliseconds(),
				err:     err,
			}
		}(eng)
	}
	wg.Wait()
	close(ch)

	// Reciprocal Rank Fusion (RRF) across all engines
	type mergedEntry struct {
		item   SearchResult
		engSet map[string]bool
	}
	merged := make(map[string]*mergedEntry)
	statuses := make([]EngineStatus, 0, len(engines))

	weights := map[string]float64{
		"searxng":   1.3,
		"bing":      1.15,
		"baidu":     1.1,
		"sogou":     0.95,
		"wikipedia": 1.15,
		"openalex":  1.2,
		"github":    1.15,
		"arxiv":     1.1,
	}

	for eo := range ch {
		st := EngineStatus{Engine: eo.engine, Count: len(eo.results), DurationMs: eo.durMs}
		if eo.err != nil {
			st.Error = eo.err.Error()
		}
		statuses = append(statuses, st)

		w := weights[eo.engine]
		if w == 0 {
			w = 1.0
		}
		for rank, r := range eo.results {
			canon := canonicalURL(r.URL)
			if canon == "" {
				continue
			}
			rrf := w / float64(40+rank)
			ex, ok := merged[canon]
			if !ok {
				merged[canon] = &mergedEntry{
					item: SearchResult{
						Title:   r.Title,
						URL:     r.URL,
						Snippet: r.Snippet,
						Engines: []string{eo.engine},
						Score:   rrf,
						Source:  r.Source,
					},
					engSet: map[string]bool{eo.engine: true},
				}
			} else {
				ex.item.Score += rrf
				if !ex.engSet[eo.engine] {
					ex.engSet[eo.engine] = true
					ex.item.Engines = append(ex.item.Engines, eo.engine)
				}
				if len(r.Snippet) > len(ex.item.Snippet) {
					ex.item.Snippet = r.Snippet
				}
			}
		}
	}

	list := make([]SearchResult, 0, len(merged))
	for _, m := range merged {
		sort.Strings(m.item.Engines)
		list = append(list, m.item)
	}
	sort.Slice(list, func(i, j int) bool {
		return list[i].Score > list[j].Score
	})
	if len(list) > p.Limit {
		list = list[:p.Limit]
	}

	sort.Slice(statuses, func(i, j int) bool {
		return statuses[i].Engine < statuses[j].Engine
	})

	var md strings.Builder
	md.WriteString(fmt.Sprintf("### 聚合搜索结果：`%s`（共 %d 条）\n\n", q, len(list)))
	for i, r := range list {
		engTag := strings.Join(r.Engines, ", ")
		md.WriteString(fmt.Sprintf("%d. **[%s](%s)** `%s`\n", i+1, escapeMDLink(r.Title), r.URL, engTag))
		if r.Snippet != "" {
			md.WriteString(fmt.Sprintf("   > %s\n", strings.ReplaceAll(r.Snippet, "\n", " ")))
		}
		md.WriteByte('\n')
	}

	summary := fmt.Sprintf("聚合 %d 个引擎，共去重融合 %d 条结果", len(statuses), len(list))
	return &Result{
		OK:              true,
		Summary:         summary,
		MarkdownSnippet: md.String(),
		Data: map[string]any{
			"query":   q,
			"results": list,
			"engines": statuses,
		},
	}, nil
}

func (t *MetaSearchTool) resolveEngines(preset string, explicit []string, cfg *auth.MetaSearchConfig) []string {
	if len(explicit) > 0 {
		return explicit
	}
	if picked, _ := resolveCustomMetaEngines(cfg, preset, explicit); len(picked) > 0 {
		return picked
	}
	if cfg != nil && len(cfg.CustomEngines) > 0 {
		switch strings.ToLower(preset) {
		case "web":
			return []string{"searxng", "bing", "baidu", "sogou", "wikipedia"}
		case "academic":
			return []string{"openalex", "wikipedia", "arxiv", "bing", "searxng"}
		case "code":
			return []string{"github", "bing", "searxng", "wikipedia"}
		default:
			var active []string
			for _, ce := range cfg.CustomEngines {
				if ce.Enabled {
					active = append(active, ce.ID)
				}
			}
			if len(active) > 0 {
				return active
			}
		}
	}
	switch strings.ToLower(preset) {
	case "web":
		return []string{"searxng", "bing", "baidu", "sogou", "wikipedia"}
	case "academic":
		return []string{"openalex", "wikipedia", "arxiv", "bing", "searxng"}
	case "code":
		return []string{"github", "bing", "searxng", "wikipedia"}
	default:
		return []string{"searxng", "bing", "baidu", "wikipedia", "github", "openalex"}
	}
}

func (t *MetaSearchTool) queryEngine(ctx context.Context, engine, query string) ([]SearchResult, error) {
	if userCfg, ok := auth.MetaSearchConfigFromContext(ctx); ok {
		if spec := findCustomEngineSpec(&userCfg, engine); spec != nil {
			return t.queryCustomEngine(ctx, *spec, query)
		}
	}
	switch engine {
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
		return nil, fmt.Errorf("unknown engine %s", engine)
	}
}

func (t *MetaSearchTool) fetch(ctx context.Context, rawURL string, headers map[string]string) ([]byte, int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36")
	req.Header.Set("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := t.client.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	return body, resp.StatusCode, err
}

func (t *MetaSearchTool) searchSearXNG(ctx context.Context, query string) ([]SearchResult, error) {
	base := t.cfg.Snapshot().SearXNGURL
	if userCfg, ok := auth.MetaSearchConfigFromContext(ctx); ok && strings.TrimSpace(userCfg.SearXNGURL) != "" {
		base = strings.TrimRight(strings.TrimSpace(userCfg.SearXNGURL), "/")
	}
	if base == "" {
		return nil, fmt.Errorf("searxng_url not configured")
	}
	u := fmt.Sprintf("%s/search?q=%s&format=json&language=zh-CN", strings.TrimRight(base, "/"), url.QueryEscape(query))
	body, code, err := t.fetch(ctx, u, map[string]string{"Accept": "application/json"})
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("SearXNG HTTP %d", code)
	}
	var payload struct {
		Results []struct {
			Title   string  `json:"title"`
			URL     string  `json:"url"`
			Content string  `json:"content"`
			Engine  string  `json:"engine"`
			Score   float64 `json:"score"`
		} `json:"results"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, err
	}
	out := make([]SearchResult, 0, len(payload.Results))
	for _, r := range payload.Results {
		if r.URL == "" || r.Title == "" {
			continue
		}
		out = append(out, SearchResult{
			Title:   strings.TrimSpace(r.Title),
			URL:     r.URL,
			Snippet: strings.TrimSpace(r.Content),
			Source:  "SearXNG:" + r.Engine,
		})
	}
	return out, nil
}

func (t *MetaSearchTool) searchBing(ctx context.Context, query string) ([]SearchResult, error) {
	u := "https://cn.bing.com/search?q=" + url.QueryEscape(query)
	body, code, err := t.fetch(ctx, u, nil)
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("Bing HTTP %d", code)
	}
	doc, err := html.Parse(strings.NewReader(string(body)))
	if err != nil {
		return nil, err
	}
	var out []SearchResult
	walkHTML(doc, func(n *html.Node) {
		if n.Type == html.ElementNode && n.Data == "li" && hasClass(n, "b_algo") {
			a := findFirst(n, func(c *html.Node) bool { return c.Type == html.ElementNode && c.Data == "a" && attr(c, "href") != "" })
			if a == nil {
				return
			}
			href := attr(a, "href")
			title := strings.TrimSpace(nodeText(a))
			if title == "" || !strings.HasPrefix(href, "http") {
				return
			}
			snipNode := findFirst(n, func(c *html.Node) bool {
				return c.Type == html.ElementNode && (hasClass(c, "b_caption") || c.Data == "p")
			})
			snip := ""
			if snipNode != nil {
				snip = strings.TrimSpace(nodeText(snipNode))
			}
			out = append(out, SearchResult{Title: title, URL: href, Snippet: trimRunes(snip, 220)})
		}
	})
	return out, nil
}

func (t *MetaSearchTool) searchBaidu(ctx context.Context, query string) ([]SearchResult, error) {
	u := "https://www.baidu.com/s?wd=" + url.QueryEscape(query)
	body, code, err := t.fetch(ctx, u, nil)
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("Baidu HTTP %d", code)
	}
	doc, err := html.Parse(strings.NewReader(string(body)))
	if err != nil {
		return nil, err
	}
	var out []SearchResult
	walkHTML(doc, func(n *html.Node) {
		if n.Type == html.ElementNode && n.Data == "div" && (hasClass(n, "result") || hasClass(n, "c-container")) {
			h3 := findFirst(n, func(c *html.Node) bool { return c.Type == html.ElementNode && c.Data == "h3" })
			if h3 == nil {
				return
			}
			a := findFirst(h3, func(c *html.Node) bool { return c.Type == html.ElementNode && c.Data == "a" })
			if a == nil {
				return
			}
			href := attr(a, "href")
			title := strings.TrimSpace(nodeText(a))
			if title == "" || href == "" {
				return
			}
			snip := strings.TrimSpace(nodeText(n))
			snip = strings.TrimPrefix(snip, title)
			out = append(out, SearchResult{Title: title, URL: href, Snippet: trimRunes(strings.TrimSpace(snip), 220)})
		}
	})
	if len(out) > 10 {
		out = out[:10]
	}
	return out, nil
}

func (t *MetaSearchTool) searchSogou(ctx context.Context, query string) ([]SearchResult, error) {
	u := "https://www.sogou.com/web?query=" + url.QueryEscape(query)
	body, code, err := t.fetch(ctx, u, nil)
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("Sogou HTTP %d", code)
	}
	doc, err := html.Parse(strings.NewReader(string(body)))
	if err != nil {
		return nil, err
	}
	var out []SearchResult
	walkHTML(doc, func(n *html.Node) {
		if n.Type == html.ElementNode && n.Data == "div" && (hasClass(n, "vrwrap") || hasClass(n, "rb")) {
			h3 := findFirst(n, func(c *html.Node) bool { return c.Type == html.ElementNode && c.Data == "h3" })
			if h3 == nil {
				return
			}
			a := findFirst(h3, func(c *html.Node) bool { return c.Type == html.ElementNode && c.Data == "a" })
			if a == nil {
				return
			}
			href := attr(a, "href")
			if strings.HasPrefix(href, "/") {
				href = "https://www.sogou.com" + href
			}
			title := strings.TrimSpace(nodeText(a))
			if title == "" || !strings.HasPrefix(href, "http") {
				return
			}
			snip := strings.TrimSpace(strings.TrimPrefix(nodeText(n), title))
			out = append(out, SearchResult{Title: title, URL: href, Snippet: trimRunes(snip, 220)})
		}
	})
	if len(out) > 10 {
		out = out[:10]
	}
	return out, nil
}

func (t *MetaSearchTool) searchWikipedia(ctx context.Context, query string) ([]SearchResult, error) {
	lang := "en"
	for _, r := range query {
		if r >= 0x4E00 && r <= 0x9FFF {
			lang = "zh"
			break
		}
	}
	u := fmt.Sprintf("https://%s.wikipedia.org/w/api.php?action=query&list=search&srsearch=%s&srlimit=5&format=json&utf8=1", lang, url.QueryEscape(query))
	body, code, err := t.fetch(ctx, u, map[string]string{"User-Agent": "LogosAssistant/1.0"})
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("Wikipedia HTTP %d", code)
	}
	var payload struct {
		Query struct {
			Search []struct {
				Title   string `json:"title"`
				Snippet string `json:"snippet"`
			} `json:"search"`
		} `json:"query"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, err
	}
	var out []SearchResult
	for _, item := range payload.Query.Search {
		pageURL := fmt.Sprintf("https://%s.wikipedia.org/wiki/%s", lang, url.PathEscape(strings.ReplaceAll(item.Title, " ", "_")))
		cleanSnip := stripHTMLTags(item.Snippet)
		out = append(out, SearchResult{
			Title:   item.Title + " - Wikipedia",
			URL:     pageURL,
			Snippet: cleanSnip,
		})
	}
	return out, nil
}

func (t *MetaSearchTool) searchGitHub(ctx context.Context, query string) ([]SearchResult, error) {
	u := "https://api.github.com/search/repositories?q=" + url.QueryEscape(query) + "&sort=stars&order=desc&per_page=6"
	body, code, err := t.fetch(ctx, u, map[string]string{
		"User-Agent": "LogosAssistant/1.0",
		"Accept":     "application/vnd.github+json",
	})
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("GitHub HTTP %d", code)
	}
	var payload struct {
		Items []struct {
			FullName    string `json:"full_name"`
			HTMLURL     string `json:"html_url"`
			Description string `json:"description"`
			Stars       int    `json:"stargazers_count"`
			Language    string `json:"language"`
		} `json:"items"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, err
	}
	var out []SearchResult
	for _, item := range payload.Items {
		snip := fmt.Sprintf("★ %d | %s — %s", item.Stars, item.Language, item.Description)
		out = append(out, SearchResult{
			Title:   item.FullName,
			URL:     item.HTMLURL,
			Snippet: strings.TrimSpace(snip),
		})
	}
	return out, nil
}

func (t *MetaSearchTool) searchOpenAlex(ctx context.Context, query string) ([]SearchResult, error) {
	u := "https://api.openalex.org/works?search=" + url.QueryEscape(query) + "&per-page=6&sort=cited_by_count:desc"
	body, code, err := t.fetch(ctx, u, map[string]string{"User-Agent": "LogosAssistant/1.0"})
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("OpenAlex HTTP %d", code)
	}
	var payload struct {
		Results []struct {
			Title           string `json:"title"`
			DOI             string `json:"doi"`
			ID              string `json:"id"`
			PublicationYear int    `json:"publication_year"`
			CitedByCount    int    `json:"cited_by_count"`
			OpenAccess      struct {
				OAURL string `json:"oa_url"`
			} `json:"open_access"`
		} `json:"results"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, err
	}
	var out []SearchResult
	for _, r := range payload.Results {
		target := r.OpenAccess.OAURL
		if target == "" {
			target = r.DOI
		}
		if target == "" {
			target = r.ID
		}
		if r.Title == "" || target == "" {
			continue
		}
		out = append(out, SearchResult{
			Title:   r.Title,
			URL:     target,
			Snippet: fmt.Sprintf("学术论文 (%d) · 被引 %d 次 · %s", r.PublicationYear, r.CitedByCount, r.DOI),
		})
	}
	return out, nil
}

func (t *MetaSearchTool) searchArxiv(ctx context.Context, query string) ([]SearchResult, error) {
	u := "https://export.arxiv.org/api/query?search_query=all:" + url.QueryEscape(query) + "&max_results=5"
	body, code, err := t.fetch(ctx, u, map[string]string{"User-Agent": "LogosAssistant/1.0"})
	if err != nil {
		return nil, err
	}
	if code != 200 {
		return nil, fmt.Errorf("arXiv HTTP %d", code)
	}
	var feed struct {
		Entries []struct {
			Title   string `xml:"title"`
			ID      string `xml:"id"`
			Summary string `xml:"summary"`
		} `xml:"entry"`
	}
	if err := xml.Unmarshal(body, &feed); err != nil {
		return nil, err
	}
	var out []SearchResult
	for _, e := range feed.Entries {
		out = append(out, SearchResult{
			Title:   strings.Join(strings.Fields(e.Title), " "),
			URL:     strings.TrimSpace(e.ID),
			Snippet: trimRunes(strings.Join(strings.Fields(e.Summary), " "), 220),
		})
	}
	return out, nil
}

func canonicalURL(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" {
		return strings.TrimSpace(raw)
	}
	host := strings.ToLower(strings.TrimPrefix(u.Host, "www."))
	p := strings.TrimRight(u.Path, "/")
	return host + p + "?" + u.RawQuery
}

func escapeMDLink(s string) string {
	s = strings.ReplaceAll(s, "[", "(")
	s = strings.ReplaceAll(s, "]", ")")
	return s
}

func trimRunes(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max]) + "…"
}

func walkHTML(n *html.Node, fn func(*html.Node)) {
	fn(n)
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		walkHTML(c, fn)
	}
}

func findFirst(n *html.Node, pred func(*html.Node) bool) *html.Node {
	if pred(n) {
		return n
	}
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		if found := findFirst(c, pred); found != nil {
			return found
		}
	}
	return nil
}

func attr(n *html.Node, key string) string {
	for _, a := range n.Attr {
		if a.Key == key {
			return a.Val
		}
	}
	return ""
}

func hasClass(n *html.Node, cls string) bool {
	for _, f := range strings.Fields(attr(n, "class")) {
		if f == cls {
			return true
		}
	}
	return false
}

func nodeText(n *html.Node) string {
	if n.Type == html.TextNode {
		return n.Data
	}
	if n.Type == html.ElementNode && (n.Data == "script" || n.Data == "style") {
		return ""
	}
	var b strings.Builder
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		t := nodeText(c)
		if t != "" {
			if b.Len() > 0 {
				b.WriteByte(' ')
			}
			b.WriteString(t)
		}
	}
	return strings.Join(strings.Fields(b.String()), " ")
}

func stripHTMLTags(raw string) string {
	doc, err := html.Parse(strings.NewReader(raw))
	if err != nil {
		return raw
	}
	return nodeText(doc)
}
