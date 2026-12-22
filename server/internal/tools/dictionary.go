package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/PuerkitoBio/goquery"
)

var (
	oxfordSearchEndpoint = "https://www.oxfordlearnersdictionaries.com/search/english/?q="
	oxfordBaseOrigin     = "https://www.oxfordlearnersdictionaries.com"
	youdaoDictEndpoint   = "https://dict.youdao.com/jsonapi?q="

	dictHTTPClient = &http.Client{Timeout: 10 * time.Second}
	dictCache      sync.Map // map[string]dictCacheEntry
)

const dictCacheTTL = 12 * time.Hour

type dictCacheEntry struct {
	expiresAt time.Time
	result    *DictionaryLookupResult
}

type DictionaryLookupInput struct {
	Word          string             `json:"word"`
	Refresh       bool               `json:"refresh,omitempty"`
	Mode          string             `json:"mode,omitempty"` // "auto" | "online" | "ai"
	LLM           *LLMTargetOverride `json:"llm,omitempty"`
	BaseURL       string             `json:"-"`
	APIKey        string             `json:"-"`
	Model         string             `json:"-"`
	ThinkingLevel string             `json:"-"`
}

type DictionaryPhonetic struct {
	UKIPA   string `json:"uk_ipa,omitempty"`
	USIPA   string `json:"us_ipa,omitempty"`
	UKAudio string `json:"uk_audio,omitempty"`
	USAudio string `json:"us_audio,omitempty"`
}

type DictionarySummaryPOS struct {
	POS  string `json:"pos"`
	Tran string `json:"tran"`
}

type DictionaryInflection struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

type DictionaryBilingualPair struct {
	EN     string `json:"en"`
	CN     string `json:"cn,omitempty"`
	Source string `json:"source,omitempty"`
}

type OxfordSense struct {
	Number   string                    `json:"number,omitempty"`
	Section  string                    `json:"section,omitempty"`
	CEFR     string                    `json:"cefr,omitempty"`
	Labels   string                    `json:"labels,omitempty"`
	Pattern  string                    `json:"pattern,omitempty"`
	DefEN    string                    `json:"def_en"`
	DefCN    string                    `json:"def_cn,omitempty"`
	Synonyms []string                  `json:"synonyms,omitempty"`
	Examples []DictionaryBilingualPair `json:"examples,omitempty"`
}

type OxfordIdiom struct {
	Idiom    string   `json:"idiom"`
	Labels   string   `json:"labels,omitempty"`
	DefEN    string   `json:"def_en"`
	Examples []string `json:"examples,omitempty"`
}

type OxfordPOSBlock struct {
	Headword     string        `json:"headword,omitempty"`
	POS          string        `json:"pos"`
	CEFR         string        `json:"cefr,omitempty"`
	OxfordLevel  string        `json:"oxford_level,omitempty"`
	UKIPA        string        `json:"uk_ipa,omitempty"`
	USIPA        string        `json:"us_ipa,omitempty"`
	UKAudio      string        `json:"uk_audio,omitempty"`
	USAudio      string        `json:"us_audio,omitempty"`
	Inflections  []string      `json:"inflections,omitempty"`
	Senses       []OxfordSense `json:"senses"`
	Idioms       []OxfordIdiom `json:"idioms,omitempty"`
	PhrasalVerbs []string      `json:"phrasal_verbs,omitempty"`
	WordOrigin   string        `json:"word_origin,omitempty"`
}

type OxfordBilingualSense struct {
	POS      string                    `json:"pos"`
	Detail   string                    `json:"detail_pos,omitempty"`
	Mean     string                    `json:"mean"`
	ExamTags []string                  `json:"exam_tags,omitempty"`
	Examples []DictionaryBilingualPair `json:"examples,omitempty"`
}

type CollinsSense struct {
	Index    int                       `json:"index"`
	POS      string                    `json:"pos,omitempty"`
	POSTips  string                    `json:"pos_tips,omitempty"`
	Register string                    `json:"register,omitempty"`
	DefText  string                    `json:"def_text"`
	Examples []DictionaryBilingualPair `json:"examples,omitempty"`
}

type CollinsEntryGroup struct {
	SuperHeadword string         `json:"super_headword,omitempty"`
	Headword      string         `json:"headword,omitempty"`
	Phonetic      string         `json:"phonetic,omitempty"`
	Senses        []CollinsSense `json:"senses"`
}

type CollinsSection struct {
	StarRating int                 `json:"star_rating,omitempty"`
	Entries    []CollinsEntryGroup `json:"entries"`
}

type DictionaryPhrase struct {
	Phrase string `json:"phrase"`
	Mean   string `json:"mean"`
}

type DictionarySynonymGroup struct {
	POS   string   `json:"pos,omitempty"`
	Tran  string   `json:"tran,omitempty"`
	Words []string `json:"words"`
}

type DictionaryDiscriminateUsage struct {
	Word  string `json:"word"`
	Usage string `json:"usage"`
}

type DictionaryDiscriminateGroup struct {
	Title  string                        `json:"title,omitempty"`
	Usages []DictionaryDiscriminateUsage `json:"usages"`
}

type DictionaryDerivativeWord struct {
	Word string `json:"word"`
	Tran string `json:"tran,omitempty"`
}

type DictionaryDerivativeGroup struct {
	POS   string                     `json:"pos,omitempty"`
	Words []DictionaryDerivativeWord `json:"words"`
}

type DictionaryEtymology struct {
	Source string `json:"source,omitempty"`
	Value  string `json:"value"`
}

type DictionaryWordNetSense struct {
	Def      string   `json:"def"`
	Examples []string `json:"examples,omitempty"`
	Similar  []string `json:"similar,omitempty"`
}

type DictionaryWordNetGroup struct {
	POS    string                   `json:"pos,omitempty"`
	Senses []DictionaryWordNetSense `json:"senses"`
}

type DictionaryChineseCandidate struct {
	Word    string `json:"word"`
	POS     string `json:"pos,omitempty"`
	Explain string `json:"explain,omitempty"`
	Source  string `json:"source,omitempty"`
}

type DictionaryLookupResult struct {
	Word              string                        `json:"word"`
	Query             string                        `json:"query"`
	MatchedCandidates []DictionaryChineseCandidate  `json:"matched_candidates,omitempty"`
	Phonetic          DictionaryPhonetic            `json:"phonetic"`
	SummaryCN       []DictionarySummaryPOS        `json:"summary_cn,omitempty"`
	ExamTags        []string                      `json:"exam_tags,omitempty"`
	Inflections     []DictionaryInflection        `json:"inflections,omitempty"`
	Oxford          []OxfordPOSBlock              `json:"oxford,omitempty"`
	OxfordBilingual []OxfordBilingualSense        `json:"oxford_bilingual,omitempty"`
	Collins         *CollinsSection               `json:"collins,omitempty"`
	Phrases         []DictionaryPhrase            `json:"phrases,omitempty"`
	Synonyms        []DictionarySynonymGroup      `json:"synonyms,omitempty"`
	Discriminate    []DictionaryDiscriminateGroup `json:"discriminate,omitempty"`
	Derivatives     []DictionaryDerivativeGroup   `json:"derivatives,omitempty"`
	Etymology       []DictionaryEtymology         `json:"etymology,omitempty"`
	BilingualSents  []DictionaryBilingualPair     `json:"bilingual_examples,omitempty"`
	WordNetEN       []DictionaryWordNetGroup      `json:"wordnet_en,omitempty"`
	SourcesUsed     []string                      `json:"sources_used"`
	Cached          bool                          `json:"cached,omitempty"`
}

var (
	reSpaces       = regexp.MustCompile(`\s+`)
	reHTMLTags     = regexp.MustCompile(`<[^>]+>`)
	reOxSibling    = regexp.MustCompile(`^/definition/english/([a-z0-9-]+?)(?:_(\d+))?$`)
	reSenseNumPfx  = regexp.MustCompile(`^\d+\s+`)
	reEnglishEntry = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9'’\- ]{0,42}$`)
)

func containsHanRune(s string) bool {
	for _, r := range s {
		if unicode.Is(unicode.Han, r) {
			return true
		}
	}
	return false
}

func cleanDictText(s string) string {
	s = html.UnescapeString(s)
	s = reHTMLTags.ReplaceAllString(s, " ")
	return strings.TrimSpace(reSpaces.ReplaceAllString(s, " "))
}

func cleanDictPreserveSpaces(s string) string {
	s = html.UnescapeString(s)
	s = reHTMLTags.ReplaceAllString(s, "")
	return strings.TrimSpace(reSpaces.ReplaceAllString(s, " "))
}

// LookupOxfordCollinsDictionary fetches comprehensive Oxford Learner's & Collins COBUILD dictionary entries
// plus bilingual/exam/etymology/phrase/synonym/derivative metadata concurrently, with caching and AI fallback.
func LookupOxfordCollinsDictionary(ctx context.Context, in DictionaryLookupInput) (*DictionaryLookupResult, error) {
	raw := strings.TrimSpace(in.Word)
	query := strings.Trim(raw, ".,!?;:\"'()[]{}<>《》【】")
	query = strings.TrimSpace(reSpaces.ReplaceAllString(query, " "))
	if query == "" {
		return nil, fmt.Errorf("请输入要查询的词汇或短语")
	}
	if len([]rune(query)) > 120 {
		return nil, fmt.Errorf("查询词条过长，请控制在 120 字以内")
	}

	cacheKey := strings.ToLower(query)
	useAIMode := strings.EqualFold(strings.TrimSpace(in.Mode), "ai")
	if !in.Refresh && !useAIMode {
		if rawHit, ok := dictCache.Load(cacheKey); ok {
			ent := rawHit.(dictCacheEntry)
			if time.Now().Before(ent.expiresAt) && ent.result != nil {
				cp := *ent.result
				cp.Cached = true
				return &cp, nil
			}
			dictCache.Delete(cacheKey)
		}
	}

	out := &DictionaryLookupResult{
		Word:        query,
		Query:       query,
		SourcesUsed: []string{},
	}

	if useAIMode {
		if strings.TrimSpace(in.BaseURL) == "" || strings.TrimSpace(in.APIKey) == "" {
			return nil, fmt.Errorf("未配置可用的 AI 模型与 API Key，无法执行 AI 词典解析")
		}
		if err := enrichDictionaryWithAI(ctx, query, out, in); err != nil {
			return nil, err
		}
		return out, nil
	}

	var (
		wg          sync.WaitGroup
		oxfordUnits []OxfordPOSBlock
		youdaoData  *youdaoParsedBundle
		lookupWord  = query
		isChineseQ  = containsHanRune(query)
		candidates  []DictionaryChineseCandidate
	)

	// Chinese-to-English reverse lookup: resolve authentic English headword(s) first,
	// then fetch full Oxford Learner's & Collins COBUILD entries for the top match.
	if isChineseQ {
		zhBundle := fetchYoudaoComprehensive(ctx, query)
		if zhBundle != nil {
			candidates = append(candidates, zhBundle.ChineseCandidates...)
		}
		if len(candidates) == 0 {
			trCtx, trCancel := context.WithTimeout(ctx, 3500*time.Millisecond)
			tr, _, _, trErr := callFreeTranslateProviders(trCtx, query, "zh-CN", "en", "google")
			trCancel()
			if trErr == nil {
				for _, part := range strings.FieldsFunc(tr, func(r rune) bool {
					return r == ';' || r == '；' || r == ',' || r == '，' || r == '/' || r == '\n'
				}) {
					cand := strings.TrimSpace(strings.Trim(part, ".,!?;:\"'()[]{}"))
					if reEnglishEntry.MatchString(cand) {
						candidates = appendUniqueChineseCandidate(candidates, DictionaryChineseCandidate{
							Word:    strings.ToLower(cand),
							Explain: query,
							Source:  "翻译反查",
						})
					}
				}
			}
		}
		if len(candidates) > 0 {
			lookupWord = candidates[0].Word
			out.Word = lookupWord
			out.MatchedCandidates = candidates
			out.SourcesUsed = append(out.SourcesUsed, "汉英词典反向检索")
		}
	}

	// 1. Fetch Oxford Learner's Dictionaries (direct HTML + sibling POS homographs)
	if !isChineseQ || lookupWord != query {
		if DetectPrimaryLanguage(lookupWord) == "en" {
			wg.Add(1)
			go func() {
				defer wg.Done()
				oxfordUnits = fetchOxfordEntries(ctx, lookupWord)
			}()
		}

		// 2. Fetch Collins COBUILD + Youdao bilingual/ec/expand_ec/ee/phrs/syno/rel_word/etym
		wg.Add(1)
		go func() {
			defer wg.Done()
			youdaoData = fetchYoudaoComprehensive(ctx, lookupWord)
		}()

		wg.Wait()
	}

	if len(oxfordUnits) > 0 {
		out.Oxford = oxfordUnits
		out.SourcesUsed = append(out.SourcesUsed, "牛津高阶词典 (Oxford Learner's)")
		for _, blk := range oxfordUnits {
			if (out.Word == query || out.Word == lookupWord) && blk.Headword != "" {
				out.Word = blk.Headword
			}
			if out.Phonetic.UKIPA == "" && blk.UKIPA != "" {
				out.Phonetic.UKIPA = blk.UKIPA
			}
			if out.Phonetic.USIPA == "" && blk.USIPA != "" {
				out.Phonetic.USIPA = blk.USIPA
			}
			if out.Phonetic.UKAudio == "" && blk.UKAudio != "" {
				out.Phonetic.UKAudio = blk.UKAudio
			}
			if out.Phonetic.USAudio == "" && blk.USAudio != "" {
				out.Phonetic.USAudio = blk.USAudio
			}
		}
		// Batch-translate top Oxford English sense definitions to Chinese concurrently (fast 2.5s cap)
		enrichOxfordSenseChineseGlosses(ctx, out.Oxford)
	}

	if youdaoData != nil {
		if out.Phonetic.UKIPA == "" && youdaoData.Phonetic.UKIPA != "" {
			out.Phonetic.UKIPA = youdaoData.Phonetic.UKIPA
		}
		if out.Phonetic.USIPA == "" && youdaoData.Phonetic.USIPA != "" {
			out.Phonetic.USIPA = youdaoData.Phonetic.USIPA
		}
		if out.Phonetic.UKAudio == "" && youdaoData.Phonetic.UKAudio != "" {
			out.Phonetic.UKAudio = youdaoData.Phonetic.UKAudio
		}
		if out.Phonetic.USAudio == "" && youdaoData.Phonetic.USAudio != "" {
			out.Phonetic.USAudio = youdaoData.Phonetic.USAudio
		}
		out.SummaryCN = youdaoData.SummaryCN
		out.ExamTags = youdaoData.ExamTags
		out.Inflections = youdaoData.Inflections
		out.OxfordBilingual = youdaoData.OxfordBilingual
		out.Collins = youdaoData.Collins
		out.Phrases = youdaoData.Phrases
		out.Synonyms = youdaoData.Synonyms
		out.Discriminate = youdaoData.Discriminate
		out.Derivatives = youdaoData.Derivatives
		out.Etymology = youdaoData.Etymology
		out.BilingualSents = youdaoData.BilingualSents
		out.WordNetEN = youdaoData.WordNetEN

		if youdaoData.Collins != nil && len(youdaoData.Collins.Entries) > 0 {
			out.SourcesUsed = append(out.SourcesUsed, "柯林斯高阶词典 (Collins COBUILD)")
		}
		if len(youdaoData.OxfordBilingual) > 0 && len(out.Oxford) == 0 {
			out.SourcesUsed = append(out.SourcesUsed, "牛津双语释义")
		}
		if len(youdaoData.SummaryCN) > 0 || len(youdaoData.BilingualSents) > 0 {
			out.SourcesUsed = append(out.SourcesUsed, "英汉权威例句与拓展语料")
		}
	}

	// 3. Fallback to Free Dictionary API if Oxford HTML didn't yield senses
	if len(out.Oxford) == 0 && DetectPrimaryLanguage(lookupWord) == "en" {
		if fb := fetchFreeDictionaryFallback(ctx, lookupWord); len(fb) > 0 {
			out.Oxford = fb
			enrichOxfordSenseChineseGlosses(ctx, out.Oxford)
			for _, blk := range fb {
				if out.Phonetic.UKIPA == "" && blk.UKIPA != "" {
					out.Phonetic.UKIPA = blk.UKIPA
				}
				if out.Phonetic.USIPA == "" && blk.USIPA != "" {
					out.Phonetic.USIPA = blk.USIPA
				}
				if out.Phonetic.USAudio == "" && blk.USAudio != "" {
					out.Phonetic.USAudio = blk.USAudio
				}
			}
			out.SourcesUsed = append(out.SourcesUsed, "Free Dictionary (English)")
		}
	}

	// Ensure standard playable UK/US audio URLs for English headwords when missing
	if DetectPrimaryLanguage(lookupWord) == "en" {
		head := out.Word
		if head == "" || containsHanRune(head) {
			head = lookupWord
		}
		if out.Phonetic.UKAudio == "" {
			out.Phonetic.UKAudio = "https://dict.youdao.com/dictvoice?audio=" + url.QueryEscape(head) + "&type=1"
		}
		if out.Phonetic.USAudio == "" {
			out.Phonetic.USAudio = "https://dict.youdao.com/dictvoice?audio=" + url.QueryEscape(head) + "&type=2"
		}
	}

	// Ensure Chinese candidate list still renders if English detail lookup failed transiently
	if len(out.SummaryCN) == 0 && len(candidates) > 0 {
		for _, c := range candidates {
			if len(out.SummaryCN) >= 4 {
				break
			}
			out.SummaryCN = append(out.SummaryCN, DictionarySummaryPOS{
				POS:  c.POS,
				Tran: c.Word + func() string { if c.Explain != "" { return " · " + c.Explain }; return "" }(),
			})
		}
	}

	// 4. AI fallback if online sources failed cleanly and an LLM key is configured
	hasAnyContent := len(out.Oxford) > 0 ||
		(out.Collins != nil && len(out.Collins.Entries) > 0) ||
		len(out.OxfordBilingual) > 0 ||
		len(out.SummaryCN) > 0 ||
		len(out.WordNetEN) > 0 ||
		len(out.MatchedCandidates) > 0
	if !hasAnyContent {
		if strings.TrimSpace(in.BaseURL) != "" && strings.TrimSpace(in.APIKey) != "" {
			if err := enrichDictionaryWithAI(ctx, query, out, in); err == nil {
				dictCache.Store(cacheKey, dictCacheEntry{expiresAt: time.Now().Add(dictCacheTTL), result: out})
				return out, nil
			}
		}
		return nil, fmt.Errorf("未在牛津/柯林斯词典中找到“%s”的词条，请检查拼写或配置 AI 模型辅助解析", query)
	}

	dictCache.Store(cacheKey, dictCacheEntry{expiresAt: time.Now().Add(dictCacheTTL), result: out})
	return out, nil
}

func fetchOxfordDocument(ctx context.Context, rawURL string) (*goquery.Document, string, error) {
	cCtx, cancel := context.WithTimeout(ctx, 7*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cCtx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")
	req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
	req.Header.Set("Accept-Language", "en-US,en;q=0.9")

	resp, err := dictHTTPClient.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return nil, "", fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	doc, err := goquery.NewDocumentFromReader(io.LimitReader(resp.Body, 2<<20))
	if err != nil {
		return nil, "", err
	}
	finalURL := rawURL
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}
	return doc, finalURL, nil
}

func parseOxfordEntryPage(doc *goquery.Document) (*OxfordPOSBlock, []string) {
	if doc == nil {
		return nil, nil
	}
	entry := doc.Find("div.entry").First()
	if entry.Length() == 0 {
		return nil, nil
	}
	blk := &OxfordPOSBlock{
		Headword: cleanDictText(entry.Find("h1.headword").First().Text()),
		POS:      cleanDictText(entry.Find("span.pos").First().Text()),
	}
	if blk.Headword == "" {
		return nil, nil
	}

	// Symbols / Oxford 3000 / CEFR badges at top level
	entry.Find(".top-g .symbols a, .top-g .symbols span").Each(func(_ int, s *goquery.Selection) {
		cls, _ := s.Attr("class")
		title, _ := s.Attr("title")
		href, _ := s.Attr("href")
		low := strings.ToLower(cls + " " + title + " " + href)
		if strings.Contains(low, "ox3k") || strings.Contains(low, "oxford3000") || strings.Contains(low, "oxford 3000") {
			blk.OxfordLevel = "Oxford 3000"
		} else if strings.Contains(low, "ox5k") || strings.Contains(low, "oxford5000") || strings.Contains(low, "oxford 5000") {
			if blk.OxfordLevel == "" {
				blk.OxfordLevel = "Oxford 5000"
			}
		}
		if cefr := strings.ToUpper(strings.TrimSpace(s.AttrOr("cefr", ""))); cefr != "" && blk.CEFR == "" {
			blk.CEFR = cefr
		}
	})

	// Phonetics UK & US
	entry.Find(".phons_br").First().Find(".phon").First().Each(func(_ int, s *goquery.Selection) {
		blk.UKIPA = cleanDictText(s.Text())
	})
	if mp3, ok := entry.Find(".phons_br .sound.audio_play_button").First().Attr("data-src-mp3"); ok {
		blk.UKAudio = resolveOxfordURL(mp3)
	}
	entry.Find(".phons_n_am").First().Find(".phon").First().Each(func(_ int, s *goquery.Selection) {
		blk.USIPA = cleanDictText(s.Text())
	})
	if mp3, ok := entry.Find(".phons_n_am .sound.audio_play_button").First().Attr("data-src-mp3"); ok {
		blk.USAudio = resolveOxfordURL(mp3)
	}

	// Inflections / Verb forms
	seenInfl := map[string]bool{}
	entry.Find("[unbox=\"verbforms\"] tr, .inflections .inf-g, .verb_forms_table tr").Each(func(_ int, s *goquery.Selection) {
		txt := cleanDictText(s.Text())
		if txt != "" && !seenInfl[txt] && len(blk.Inflections) < 8 {
			seenInfl[txt] = true
			blk.Inflections = append(blk.Inflections, txt)
		}
	})

	// Senses (capture section shortcut headers if present)
	seenDefs := map[string]bool{}
	entry.Find("ol.senses_multiple li.sense, ol.sense_single li.sense").Each(func(idx int, s *goquery.Selection) {
		if len(blk.Senses) >= 25 {
			return
		}
		if s.ParentsFiltered(".idioms").Length() > 0 {
			return
		}
		defEl := s.Find("span.def").First()
		defEN := cleanDictText(defEl.Text())
		if defEN == "" || seenDefs[defEN] {
			return
		}
		seenDefs[defEN] = true

		sense := OxfordSense{
			Number:  fmt.Sprintf("%d", len(blk.Senses)+1),
			CEFR:    strings.ToUpper(strings.TrimSpace(s.AttrOr("cefr", ""))),
			Pattern: cleanDictText(s.ChildrenFiltered("span.cf").First().Text()),
			DefEN:   defEN,
		}
		if sense.CEFR != "" && blk.CEFR == "" {
			blk.CEFR = sense.CEFR
		}
		if shcut := s.ParentsFiltered("span.shcut-g").First().Find("h2.shcut").First().Text(); strings.TrimSpace(shcut) != "" {
			sense.Section = cleanDictText(shcut)
		}
		var labels []string
		for _, sel := range []string{"span.grammar", "span.labels", "span.dis-g"} {
			s.ChildrenFiltered(sel).Each(func(_ int, ls *goquery.Selection) {
				lt := cleanDictText(ls.Text())
				if lt != "" {
					labels = append(labels, lt)
				}
			})
		}
		if len(labels) > 0 {
			sense.Labels = strings.Join(labels, " ")
		}

		// Examples inside sense
		seenEx := map[string]bool{}
		s.Find("ul.examples > li .x").Each(func(_ int, xs *goquery.Selection) {
			if len(sense.Examples) >= 4 {
				return
			}
			exTxt := cleanDictText(xs.Text())
			if exTxt != "" && !seenEx[exTxt] {
				seenEx[exTxt] = true
				sense.Examples = append(sense.Examples, DictionaryBilingualPair{EN: exTxt})
			}
		})

		// Synonyms inline cross-refs
		s.Find(".xrefs[xt=\"syn\"] .xh").Each(func(_ int, xs *goquery.Selection) {
			syn := cleanDictText(xs.Text())
			if syn != "" && len(sense.Synonyms) < 6 {
				sense.Synonyms = append(sense.Synonyms, syn)
			}
		})

		blk.Senses = append(blk.Senses, sense)
	})

	// Idioms
	entry.Find(".idioms .idm-g").Each(func(_ int, g *goquery.Selection) {
		if len(blk.Idioms) >= 12 {
			return
		}
		idm := cleanDictText(g.Find(".idm").First().Text())
		defEN := cleanDictText(g.Find(".def").First().Text())
		if idm == "" && defEN == "" {
			return
		}
		var exs []string
		g.Find(".x").Each(func(_ int, xs *goquery.Selection) {
			if len(exs) >= 2 {
				return
			}
			if t := cleanDictText(xs.Text()); t != "" {
				exs = append(exs, t)
			}
		})
		blk.Idioms = append(blk.Idioms, OxfordIdiom{
			Idiom:    idm,
			Labels:   cleanDictText(g.Find(".labels").First().Text()),
			DefEN:    defEN,
			Examples: exs,
		})
	})

	// Phrasal verbs
	seenPV := map[string]bool{}
	entry.Find(".phrasal_verb_links a").Each(func(_ int, a *goquery.Selection) {
		if len(blk.PhrasalVerbs) >= 20 {
			return
		}
		pv := cleanDictText(a.Text())
		if pv != "" && !seenPV[pv] {
			seenPV[pv] = true
			blk.PhrasalVerbs = append(blk.PhrasalVerbs, pv)
		}
	})

	// Word Origin
	origin := cleanDictText(entry.Find("[unbox=\"wordorigin\"] .body").First().Text())
	if origin != "" {
		blk.WordOrigin = origin
	}

	if len(blk.Senses) == 0 && len(blk.Idioms) == 0 {
		return nil, nil
	}

	// Collect sibling POS homograph links (e.g. /definition/english/set_2, /definition/english/set_3)
	hwSlug := strings.ToLower(strings.ReplaceAll(blk.Headword, " ", "-"))
	var siblingURLs []string
	seenSib := map[string]bool{}
	doc.Find("#relatedentries ul li a").Each(func(_ int, a *goquery.Selection) {
		if len(siblingURLs) >= 3 {
			return
		}
		href, ok := a.Attr("href")
		if !ok || href == "" {
			return
		}
		u, err := url.Parse(href)
		if err != nil {
			return
		}
		m := reOxSibling.FindStringSubmatch(strings.ToLower(u.Path))
		if len(m) != 3 || m[2] == "" {
			return
		}
		if m[1] != hwSlug && m[1] != strings.ToLower(blk.Headword) {
			return
		}
		abs := resolveOxfordURL(u.Path)
		if !seenSib[abs] {
			seenSib[abs] = true
			siblingURLs = append(siblingURLs, abs)
		}
	})

	return blk, siblingURLs
}

func resolveOxfordURL(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	if strings.HasPrefix(raw, "http://") || strings.HasPrefix(raw, "https://") {
		return raw
	}
	if strings.HasPrefix(raw, "//") {
		return "https:" + raw
	}
	if strings.HasPrefix(raw, "/") {
		return strings.TrimRight(oxfordBaseOrigin, "/") + raw
	}
	return strings.TrimRight(oxfordBaseOrigin, "/") + "/" + raw
}

func fetchOxfordEntries(ctx context.Context, query string) []OxfordPOSBlock {
	firstURL := oxfordSearchEndpoint + url.QueryEscape(query)
	doc, finalURL, err := fetchOxfordDocument(ctx, firstURL)
	if err != nil || doc == nil {
		return nil
	}
	firstBlk, sibURLs := parseOxfordEntryPage(doc)
	if firstBlk == nil {
		return nil
	}

	blocks := make([]OxfordPOSBlock, 0, 1+len(sibURLs))
	blocks = append(blocks, *firstBlk)

	// Fetch sibling POS homographs concurrently
	finalBase := strings.SplitN(finalURL, "?", 2)[0]
	var extraURLs []string
	for _, su := range sibURLs {
		if !strings.EqualFold(strings.SplitN(su, "?", 2)[0], finalBase) {
			extraURLs = append(extraURLs, su)
		}
	}
	if len(extraURLs) > 0 {
		results := make([]*OxfordPOSBlock, len(extraURLs))
		var wg sync.WaitGroup
		for i, u := range extraURLs {
			wg.Add(1)
			go func(idx int, target string) {
				defer wg.Done()
				sDoc, _, sErr := fetchOxfordDocument(ctx, target)
				if sErr != nil || sDoc == nil {
					return
				}
				sb, _ := parseOxfordEntryPage(sDoc)
				if sb != nil {
					results[idx] = sb
				}
			}(i, u)
		}
		wg.Wait()

		seenPOS := map[string]bool{strings.ToLower(firstBlk.POS): true}
		for _, rb := range results {
			if rb == nil {
				continue
			}
			key := strings.ToLower(rb.POS)
			if len(rb.Senses) > 0 {
				key += "|" + rb.Senses[0].DefEN
			}
			if !seenPOS[key] {
				seenPOS[key] = true
				blocks = append(blocks, *rb)
			}
		}
	}
	return blocks
}

func enrichOxfordSenseChineseGlosses(ctx context.Context, blocks []OxfordPOSBlock) {
	if len(blocks) == 0 {
		return
	}
	type ref struct {
		bi int
		si int
	}
	var refs []ref
	var texts []string
	for bi := range blocks {
		for si := range blocks[bi].Senses {
			if blocks[bi].Senses[si].DefCN == "" && strings.TrimSpace(blocks[bi].Senses[si].DefEN) != "" {
				refs = append(refs, ref{bi: bi, si: si})
				texts = append(texts, blocks[bi].Senses[si].DefEN)
				if len(texts) >= 12 {
					break
				}
			}
		}
		if len(texts) >= 12 {
			break
		}
	}
	if len(texts) == 0 {
		return
	}

	trCtx, cancel := context.WithTimeout(ctx, 2800*time.Millisecond)
	defer cancel()

	const sep = "\n§§LOGOS_LINE§§\n"
	payload := strings.Join(texts, sep)
	if len(texts) == 1 {
		payload = texts[0]
	}
	tr, _, _, err := callFreeTranslateProviders(trCtx, payload, "en", "zh-CN", "google")
	if err != nil || strings.TrimSpace(tr) == "" {
		return
	}
	if len(texts) == 1 {
		blocks[refs[0].bi].Senses[refs[0].si].DefCN = strings.TrimSpace(tr)
		return
	}
	parts := splitBatchTranslations(tr, len(texts))
	if len(parts) != len(texts) {
		return
	}
	for i, r := range refs {
		if c := strings.TrimSpace(parts[i]); c != "" {
			blocks[r.bi].Senses[r.si].DefCN = c
		}
	}
}

type youdaoParsedBundle struct {
	ChineseCandidates []DictionaryChineseCandidate
	Phonetic          DictionaryPhonetic
	SummaryCN         []DictionarySummaryPOS
	ExamTags        []string
	Inflections     []DictionaryInflection
	OxfordBilingual []OxfordBilingualSense
	Collins         *CollinsSection
	Phrases         []DictionaryPhrase
	Synonyms        []DictionarySynonymGroup
	Discriminate    []DictionaryDiscriminateGroup
	Derivatives     []DictionaryDerivativeGroup
	Etymology       []DictionaryEtymology
	BilingualSents  []DictionaryBilingualPair
	WordNetEN       []DictionaryWordNetGroup
}

func fetchYoudaoComprehensive(ctx context.Context, query string) *youdaoParsedBundle {
	cCtx, cancel := context.WithTimeout(ctx, 7*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cCtx, http.MethodGet, youdaoDictEndpoint+url.QueryEscape(query), nil)
	if err != nil {
		return nil
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36")
	resp, err := dictHTTPClient.Do(req)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return nil
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return nil
	}
	var doc map[string]json.RawMessage
	if json.Unmarshal(raw, &doc) != nil {
		return nil
	}

	b := &youdaoParsedBundle{}
	parseYoudaoCE(doc["ce"], b)
	parseYoudaoWebTrans(doc["web_trans"], b)
	parseYoudaoFanyiFallback(doc["fanyi"], b)
	parseYoudaoEC(doc["ec"], b)
	parseYoudaoExpandEC(doc["expand_ec"], b)
	parseYoudaoCollins(doc["collins"], b)
	parseYoudaoPhrases(doc["phrs"], b)
	parseYoudaoSynonyms(doc["syno"], b)
	parseYoudaoDiscriminate(doc["discriminate"], b)
	parseYoudaoDerivatives(doc["rel_word"], b)
	parseYoudaoEtymology(doc["etym"], b)
	parseYoudaoBilingualSents(doc["blng_sents_part"], doc["auth_sents_part"], b)
	parseYoudaoWordNet(doc["ee"], b)
	return b
}

func appendUniqueChineseCandidate(list []DictionaryChineseCandidate, cand DictionaryChineseCandidate) []DictionaryChineseCandidate {
	w := strings.TrimSpace(cand.Word)
	if w == "" || !reEnglishEntry.MatchString(w) || len(list) >= 12 {
		return list
	}
	low := strings.ToLower(w)
	for i := range list {
		if strings.ToLower(list[i].Word) == low {
			if list[i].POS == "" && cand.POS != "" {
				list[i].POS = cand.POS
			}
			if list[i].Explain == "" && cand.Explain != "" {
				list[i].Explain = cand.Explain
			}
			return list
		}
	}
	cand.Word = w
	return append(list, cand)
}

func parseYoudaoCE(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var ce struct {
		WordRaw json.RawMessage `json:"word"`
	}
	if json.Unmarshal(raw, &ce) != nil {
		return
	}
	type ceWordObj struct {
		Trs []struct {
			Tr []struct {
				L struct {
					Pos string            `json:"pos"`
					I   []json.RawMessage `json:"i"`
				} `json:"l"`
			} `json:"tr"`
		} `json:"trs"`
	}
	var words []ceWordObj
	trimW := strings.TrimSpace(string(ce.WordRaw))
	if strings.HasPrefix(trimW, "[") {
		_ = json.Unmarshal(ce.WordRaw, &words)
	} else if strings.HasPrefix(trimW, "{") {
		var single ceWordObj
		if json.Unmarshal(ce.WordRaw, &single) == nil {
			words = []ceWordObj{single}
		}
	}
	for _, w := range words {
		for _, t := range w.Trs {
			for _, sub := range t.Tr {
				pos := strings.TrimSpace(sub.L.Pos)
				var parts []string
				for _, itemRaw := range sub.L.I {
					trimmed := strings.TrimSpace(string(itemRaw))
					if strings.HasPrefix(trimmed, "\"") {
						var s string
						if json.Unmarshal(itemRaw, &s) == nil {
							s = strings.TrimSpace(s)
							if s != "" && s != " " {
								parts = append(parts, s)
							}
						}
					} else if strings.HasPrefix(trimmed, "{") {
						var obj struct {
							Text   string `json:"#text"`
							Tran   string `json:"#tran"`
							Action string `json:"@action"`
						}
						if json.Unmarshal(itemRaw, &obj) == nil {
							txt := strings.TrimSpace(obj.Text)
							if txt != "" {
								parts = append(parts, txt)
							}
							if obj.Tran != "" && reEnglishEntry.MatchString(txt) {
								b.ChineseCandidates = appendUniqueChineseCandidate(b.ChineseCandidates, DictionaryChineseCandidate{
									Word:    txt,
									POS:     pos,
									Explain: strings.TrimSpace(obj.Tran),
									Source:  "汉英词典",
								})
							}
						}
					}
				}
				joined := strings.TrimSpace(reSpaces.ReplaceAllString(strings.Join(parts, " "), " "))
				if joined != "" && reEnglishEntry.MatchString(joined) {
					b.ChineseCandidates = appendUniqueChineseCandidate(b.ChineseCandidates, DictionaryChineseCandidate{
						Word:   joined,
						POS:    pos,
						Source: "汉英词典",
					})
				}
			}
		}
	}
}

func parseYoudaoWebTrans(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 || len(b.ChineseCandidates) >= 6 {
		return
	}
	var wt struct {
		WebTranslation []struct {
			Key   string `json:"key"`
			Trans []struct {
				Value   string `json:"value"`
				Summary struct {
					Line []string `json:"line"`
				} `json:"summary"`
			} `json:"trans"`
		} `json:"web-translation"`
	}
	if json.Unmarshal(raw, &wt) != nil {
		return
	}
	for _, entry := range wt.WebTranslation {
		for _, tr := range entry.Trans {
			val := strings.TrimSpace(tr.Value)
			if reEnglishEntry.MatchString(val) {
				b.ChineseCandidates = appendUniqueChineseCandidate(b.ChineseCandidates, DictionaryChineseCandidate{
					Word:    val,
					Explain: strings.TrimSpace(entry.Key),
					Source:  "网络释义",
				})
			}
		}
	}
}

func parseYoudaoFanyiFallback(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 || len(b.ChineseCandidates) > 0 {
		return
	}
	var fy struct {
		Tran string `json:"tran"`
	}
	if json.Unmarshal(raw, &fy) != nil {
		return
	}
	val := strings.TrimSpace(strings.Trim(fy.Tran, ".,!?;:\"'"))
	if reEnglishEntry.MatchString(val) {
		b.ChineseCandidates = appendUniqueChineseCandidate(b.ChineseCandidates, DictionaryChineseCandidate{
			Word:   val,
			Source: "翻译反查",
		})
	}
}

func formatIPA(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	if !strings.HasPrefix(s, "/") && !strings.HasPrefix(s, "[") {
		return "/" + s + "/"
	}
	return s
}

func parseYoudaoEC(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var ec struct {
		ExamType []string        `json:"exam_type"`
		WordRaw  json.RawMessage `json:"word"`
	}
	if json.Unmarshal(raw, &ec) != nil {
		return
	}
	for _, t := range ec.ExamType {
		if tt := strings.TrimSpace(t); tt != "" {
			b.ExamTags = append(b.ExamTags, tt)
		}
	}

	type ecWordObj struct {
		UKPhone  string `json:"ukphone"`
		USPhone  string `json:"usphone"`
		UKSpeech string `json:"ukspeech"`
		USSpeech string `json:"usspeech"`
		Wfs      []struct {
			Wf struct {
				Name  string `json:"name"`
				Value string `json:"value"`
			} `json:"wf"`
		} `json:"wfs"`
		Trs []struct {
			POS  string `json:"pos"`
			Tran string `json:"tran"`
			Tr   []struct {
				L struct {
					I []string `json:"i"`
				} `json:"l"`
			} `json:"tr"`
		} `json:"trs"`
	}

	var words []ecWordObj
	trimW := strings.TrimSpace(string(ec.WordRaw))
	if strings.HasPrefix(trimW, "[") {
		_ = json.Unmarshal(ec.WordRaw, &words)
	} else if strings.HasPrefix(trimW, "{") {
		var single ecWordObj
		if json.Unmarshal(ec.WordRaw, &single) == nil {
			words = []ecWordObj{single}
		}
	}

	for _, w := range words {
		if b.Phonetic.UKIPA == "" && strings.TrimSpace(w.UKPhone) != "" {
			b.Phonetic.UKIPA = formatIPA(w.UKPhone)
		}
		if b.Phonetic.USIPA == "" && strings.TrimSpace(w.USPhone) != "" {
			b.Phonetic.USIPA = formatIPA(w.USPhone)
		}
		if b.Phonetic.UKAudio == "" && strings.TrimSpace(w.UKSpeech) != "" {
			b.Phonetic.UKAudio = "https://dict.youdao.com/dictvoice?audio=" + strings.TrimSpace(w.UKSpeech)
		}
		if b.Phonetic.USAudio == "" && strings.TrimSpace(w.USSpeech) != "" {
			b.Phonetic.USAudio = "https://dict.youdao.com/dictvoice?audio=" + strings.TrimSpace(w.USSpeech)
		}
		for _, wf := range w.Wfs {
			if wf.Wf.Name != "" && wf.Wf.Value != "" {
				b.Inflections = append(b.Inflections, DictionaryInflection{
					Name:  strings.TrimSpace(wf.Wf.Name),
					Value: strings.TrimSpace(wf.Wf.Value),
				})
			}
		}
		for _, t := range w.Trs {
			if strings.TrimSpace(t.Tran) != "" {
				b.SummaryCN = append(b.SummaryCN, DictionarySummaryPOS{
					POS:  strings.TrimSpace(t.POS),
					Tran: strings.TrimSpace(t.Tran),
				})
				continue
			}
			for _, sub := range t.Tr {
				for _, line := range sub.L.I {
					line = strings.TrimSpace(line)
					if line == "" {
						continue
					}
					pos := ""
					tran := line
					if sp := strings.Index(line, ". "); sp > 0 && sp <= 10 {
						pos = strings.TrimSpace(line[:sp+1])
						tran = strings.TrimSpace(line[sp+2:])
					}
					b.SummaryCN = append(b.SummaryCN, DictionarySummaryPOS{POS: pos, Tran: tran})
				}
			}
		}
	}
}

func parseYoudaoExpandEC(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var exp struct {
		Word []struct {
			POS       string `json:"pos"`
			TransList []struct {
				Trans   string `json:"trans"`
				Content struct {
					DetailPos string `json:"detailPos"`
					ExamType  []struct {
						EN string `json:"en"`
						ZH string `json:"zh"`
					} `json:"examType"`
					Sents []struct {
						SentOrig  string `json:"sentOrig"`
						SentTrans string `json:"sentTrans"`
						Source    string `json:"source"`
					} `json:"sents"`
				} `json:"content"`
			} `json:"transList"`
		} `json:"word"`
	}
	if json.Unmarshal(raw, &exp) != nil {
		return
	}
	for _, w := range exp.Word {
		for _, tl := range w.TransList {
			mean := cleanDictPreserveSpaces(tl.Trans)
			if mean == "" {
				continue
			}
			var exams []string
			for _, ex := range tl.Content.ExamType {
				label := strings.TrimSpace(ex.ZH)
				if ex.EN != "" && label != "" {
					label = ex.EN + "·" + label
				} else if ex.EN != "" {
					label = ex.EN
				}
				if label != "" {
					exams = append(exams, label)
				}
			}
			var sents []DictionaryBilingualPair
			for _, s := range tl.Content.Sents {
				if len(sents) >= 4 {
					break
				}
				en := cleanDictPreserveSpaces(s.SentOrig)
				cn := cleanDictPreserveSpaces(s.SentTrans)
				if en != "" {
					sents = append(sents, DictionaryBilingualPair{
						EN:     en,
						CN:     cn,
						Source: cleanDictText(s.Source),
					})
				}
			}
			b.OxfordBilingual = append(b.OxfordBilingual, OxfordBilingualSense{
				POS:      strings.TrimSpace(w.POS),
				Detail:   strings.TrimSpace(tl.Content.DetailPos),
				Mean:     mean,
				ExamTags: exams,
				Examples: sents,
			})
		}
	}
}

func parseYoudaoCollins(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var col struct {
		CollinsEntries []struct {
			SuperHeadword string `json:"super_headword"`
			Headword      string `json:"headword"`
			Phonetic      string `json:"phonetic"`
			Star          string `json:"star"`
			Entries       struct {
				Entry []struct {
					TranEntry []struct {
						Registr  string `json:"registr"`
						Tran     string `json:"tran"`
						PosEntry struct {
							POS     string `json:"pos"`
							POSTips string `json:"pos_tips"`
						} `json:"pos_entry"`
						ExamSents struct {
							Sent []struct {
								EngSent string `json:"eng_sent"`
								ChnSent string `json:"chn_sent"`
							} `json:"sent"`
						} `json:"exam_sents"`
					} `json:"tran_entry"`
				} `json:"entry"`
			} `json:"entries"`
		} `json:"collins_entries"`
	}
	if json.Unmarshal(raw, &col) != nil || len(col.CollinsEntries) == 0 {
		return
	}

	section := &CollinsSection{}
	for _, ce := range col.CollinsEntries {
		if starVal, err := strconv.Atoi(strings.TrimSpace(ce.Star)); err == nil && starVal > section.StarRating {
			section.StarRating = starVal
		}
		grp := CollinsEntryGroup{
			SuperHeadword: cleanDictText(ce.SuperHeadword),
			Headword:      cleanDictText(ce.Headword),
			Phonetic:      formatIPA(ce.Phonetic),
		}
		idx := 0
		for _, ent := range ce.Entries.Entry {
			for _, te := range ent.TranEntry {
				defTxt := cleanDictPreserveSpaces(te.Tran)
				if defTxt == "" && len(te.ExamSents.Sent) == 0 {
					continue
				}
				idx++
				var exs []DictionaryBilingualPair
				for _, s := range te.ExamSents.Sent {
					en := cleanDictPreserveSpaces(s.EngSent)
					cn := cleanDictPreserveSpaces(s.ChnSent)
					if en != "" {
						exs = append(exs, DictionaryBilingualPair{EN: en, CN: cn})
					}
				}
				grp.Senses = append(grp.Senses, CollinsSense{
					Index:    idx,
					POS:      strings.TrimSpace(te.PosEntry.POS),
					POSTips:  strings.TrimSpace(te.PosEntry.POSTips),
					Register: strings.TrimSpace(te.Registr),
					DefText:  defTxt,
					Examples: exs,
				})
			}
		}
		if len(grp.Senses) > 0 {
			section.Entries = append(section.Entries, grp)
		}
	}
	if len(section.Entries) > 0 {
		b.Collins = section
	}
}

func parseYoudaoPhrases(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var p struct {
		Phrs []struct {
			Phr struct {
				Headword struct {
					L struct {
						I string `json:"i"`
					} `json:"l"`
				} `json:"headword"`
				Trs []struct {
					Tr struct {
						L struct {
							I string `json:"i"`
						} `json:"l"`
					} `json:"tr"`
				} `json:"trs"`
			} `json:"phr"`
		} `json:"phrs"`
	}
	if json.Unmarshal(raw, &p) != nil {
		return
	}
	for _, it := range p.Phrs {
		if len(b.Phrases) >= 16 {
			break
		}
		hw := cleanDictText(it.Phr.Headword.L.I)
		var means []string
		for _, tr := range it.Phr.Trs {
			if m := cleanDictText(tr.Tr.L.I); m != "" {
				means = append(means, m)
			}
		}
		if hw != "" && len(means) > 0 {
			b.Phrases = append(b.Phrases, DictionaryPhrase{
				Phrase: hw,
				Mean:   strings.Join(means, "；"),
			})
		}
	}
}

func parseYoudaoSynonyms(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var s struct {
		Synos []struct {
			POS  string   `json:"pos"`
			Tran string   `json:"tran"`
			Ws   []string `json:"ws"`
			Syno struct {
				POS  string `json:"pos"`
				Tran string `json:"tran"`
				Ws   []struct {
					W string `json:"w"`
				} `json:"ws"`
			} `json:"syno"`
		} `json:"synos"`
	}
	if json.Unmarshal(raw, &s) != nil {
		return
	}
	for _, it := range s.Synos {
		pos := strings.TrimSpace(it.POS)
		tran := strings.TrimSpace(it.Tran)
		words := make([]string, 0, 8)
		for _, w := range it.Ws {
			if wt := strings.TrimSpace(w); wt != "" {
				words = append(words, wt)
			}
		}
		if len(words) == 0 {
			pos = strings.TrimSpace(it.Syno.POS)
			tran = strings.TrimSpace(it.Syno.Tran)
			for _, w := range it.Syno.Ws {
				if wt := strings.TrimSpace(w.W); wt != "" {
					words = append(words, wt)
				}
			}
		}
		if len(words) > 0 {
			b.Synonyms = append(b.Synonyms, DictionarySynonymGroup{
				POS:   pos,
				Tran:  tran,
				Words: words,
			})
		}
	}
}

func parseYoudaoDiscriminate(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var d struct {
		Data []struct {
			Tran   string `json:"tran"`
			Usages []struct {
				Headword string `json:"headword"`
				Usage    string `json:"usage"`
			} `json:"usages"`
		} `json:"data"`
	}
	if json.Unmarshal(raw, &d) != nil {
		return
	}
	for _, g := range d.Data {
		var usages []DictionaryDiscriminateUsage
		for _, u := range g.Usages {
			if strings.TrimSpace(u.Headword) != "" && strings.TrimSpace(u.Usage) != "" {
				usages = append(usages, DictionaryDiscriminateUsage{
					Word:  strings.TrimSpace(u.Headword),
					Usage: cleanDictText(u.Usage),
				})
			}
		}
		if len(usages) > 0 {
			b.Discriminate = append(b.Discriminate, DictionaryDiscriminateGroup{
				Title:  cleanDictText(g.Tran),
				Usages: usages,
			})
		}
	}
}

func parseYoudaoDerivatives(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var r struct {
		Rels []struct {
			Rel struct {
				POS   string `json:"pos"`
				Words []struct {
					Word string `json:"word"`
					Tran string `json:"tran"`
				} `json:"words"`
			} `json:"rel"`
		} `json:"rels"`
	}
	if json.Unmarshal(raw, &r) != nil {
		return
	}
	for _, it := range r.Rels {
		var words []DictionaryDerivativeWord
		for _, w := range it.Rel.Words {
			if wt := strings.TrimSpace(w.Word); wt != "" {
				words = append(words, DictionaryDerivativeWord{
					Word: wt,
					Tran: cleanDictText(w.Tran),
				})
			}
		}
		if len(words) > 0 {
			b.Derivatives = append(b.Derivatives, DictionaryDerivativeGroup{
				POS:   strings.TrimSpace(it.Rel.POS),
				Words: words,
			})
		}
	}
}

func parseYoudaoEtymology(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var e struct {
		Etyms struct {
			ZH []struct {
				Source string `json:"source"`
				Value  string `json:"value"`
			} `json:"zh"`
			EN []struct {
				Source string `json:"source"`
				Value  string `json:"value"`
			} `json:"en"`
		} `json:"etyms"`
	}
	if json.Unmarshal(raw, &e) != nil {
		return
	}
	for _, item := range e.Etyms.ZH {
		if val := strings.TrimSpace(item.Value); val != "" {
			b.Etymology = append(b.Etymology, DictionaryEtymology{
				Source: strings.TrimSpace(item.Source),
				Value:  val,
			})
		}
	}
	if len(b.Etymology) == 0 {
		for _, item := range e.Etyms.EN {
			if val := cleanDictText(item.Value); val != "" {
				b.Etymology = append(b.Etymology, DictionaryEtymology{
					Source: strings.TrimSpace(item.Source),
					Value:  val,
				})
			}
		}
	}
}

func parseYoudaoBilingualSents(rawBlng, rawAuth json.RawMessage, b *youdaoParsedBundle) {
	seen := map[string]bool{}
	if len(rawBlng) > 0 {
		var bs struct {
			SentencePair []struct {
				Sentence            string `json:"sentence"`
				SentenceTranslation string `json:"sentence-translation"`
				Source              string `json:"source"`
			} `json:"sentence-pair"`
		}
		if json.Unmarshal(rawBlng, &bs) == nil {
			for _, sp := range bs.SentencePair {
				if len(b.BilingualSents) >= 12 {
					break
				}
				en := cleanDictPreserveSpaces(sp.Sentence)
				cn := cleanDictPreserveSpaces(sp.SentenceTranslation)
				if en != "" && !seen[en] {
					seen[en] = true
					b.BilingualSents = append(b.BilingualSents, DictionaryBilingualPair{
						EN:     en,
						CN:     cn,
						Source: cleanDictText(sp.Source),
					})
				}
			}
		}
	}
	if len(b.BilingualSents) < 6 && len(rawAuth) > 0 {
		var as struct {
			Sent []struct {
				Foreign string `json:"foreign"`
				Source  string `json:"source"`
			} `json:"sent"`
		}
		if json.Unmarshal(rawAuth, &as) == nil {
			for _, s := range as.Sent {
				if len(b.BilingualSents) >= 12 {
					break
				}
				en := cleanDictPreserveSpaces(s.Foreign)
				if en != "" && !seen[en] {
					seen[en] = true
					b.BilingualSents = append(b.BilingualSents, DictionaryBilingualPair{
						EN:     en,
						Source: cleanDictText(s.Source),
					})
				}
			}
		}
	}
}

func parseYoudaoWordNet(raw json.RawMessage, b *youdaoParsedBundle) {
	if len(raw) == 0 {
		return
	}
	var ee struct {
		Word struct {
			Trs []struct {
				POS string `json:"pos"`
				Tr  []struct {
					Tran         string   `json:"tran"`
					Examples     []string `json:"examples"`
					SimilarWords []string `json:"similar-words"`
				} `json:"tr"`
			} `json:"trs"`
		} `json:"word"`
	}
	if json.Unmarshal(raw, &ee) != nil {
		return
	}
	for _, g := range ee.Word.Trs {
		var senses []DictionaryWordNetSense
		for _, t := range g.Tr {
			if strings.TrimSpace(t.Tran) != "" {
				senses = append(senses, DictionaryWordNetSense{
					Def:      cleanDictText(t.Tran),
					Examples: t.Examples,
					Similar:  t.SimilarWords,
				})
			}
		}
		if len(senses) > 0 {
			b.WordNetEN = append(b.WordNetEN, DictionaryWordNetGroup{
				POS:    strings.TrimSpace(g.POS),
				Senses: senses,
			})
		}
	}
}

func fetchFreeDictionaryFallback(ctx context.Context, word string) []OxfordPOSBlock {
	cCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cCtx, http.MethodGet, dictionaryAPIEndpoint+url.PathEscape(word), nil)
	if err != nil {
		return nil
	}
	resp, err := dictHTTPClient.Do(req)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return nil
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil
	}
	var entries []struct {
		Word      string `json:"word"`
		Phonetic  string `json:"phonetic"`
		Phonetics []struct {
			Text  string `json:"text"`
			Audio string `json:"audio"`
		} `json:"phonetics"`
		Meanings []struct {
			PartOfSpeech string   `json:"partOfSpeech"`
			Synonyms     []string `json:"synonyms"`
			Definitions  []struct {
				Definition string   `json:"definition"`
				Example    string   `json:"example"`
				Synonyms   []string `json:"synonyms"`
			} `json:"definitions"`
		} `json:"meanings"`
	}
	if json.Unmarshal(raw, &entries) != nil || len(entries) == 0 {
		return nil
	}
	var ukIPA, usIPA, audio string
	for _, ph := range entries[0].Phonetics {
		if audio == "" && strings.TrimSpace(ph.Audio) != "" {
			audio = strings.TrimSpace(ph.Audio)
		}
		txt := formatIPA(ph.Text)
		if strings.Contains(ph.Audio, "-uk") && ukIPA == "" {
			ukIPA = txt
		} else if strings.Contains(ph.Audio, "-us") && usIPA == "" {
			usIPA = txt
		} else if ukIPA == "" && txt != "" {
			ukIPA = txt
		}
	}
	if ukIPA == "" {
		ukIPA = formatIPA(entries[0].Phonetic)
	}
	var out []OxfordPOSBlock
	for _, m := range entries[0].Meanings {
		blk := OxfordPOSBlock{
			Headword: entries[0].Word,
			POS:      m.PartOfSpeech,
			UKIPA:    ukIPA,
			USIPA:    usIPA,
			USAudio:  audio,
		}
		for i, d := range m.Definitions {
			if i >= 12 {
				break
			}
			var ex []DictionaryBilingualPair
			if strings.TrimSpace(d.Example) != "" {
				ex = append(ex, DictionaryBilingualPair{EN: strings.TrimSpace(d.Example)})
			}
			blk.Senses = append(blk.Senses, OxfordSense{
				Number:   fmt.Sprintf("%d", i+1),
				DefEN:    strings.TrimSpace(d.Definition),
				Synonyms: d.Synonyms,
				Examples: ex,
			})
		}
		if len(blk.Senses) > 0 {
			out = append(out, blk)
		}
	}
	return out
}

func enrichDictionaryWithAI(ctx context.Context, query string, out *DictionaryLookupResult, in DictionaryLookupInput) error {
	extraChinese := ""
	if containsHanRune(query) {
		extraChinese = `
注意：用户当前输入的是中文关键字！请先筛选出 3~6 个最贴切、高频的英文对应词汇（写入 matched_candidates 数组，首个作为 word 主词条），然后按牛津高阶英汉双解与柯林斯 COBUILD 体例完整解析主词条。
额外字段："matched_candidates": [{"word": "...", "pos": "v.", "explain": "..."}],`
	}
	prompt := fmt.Sprintf(`请作为权威双语词典专家，参照牛津高阶英汉双解词典（Oxford）与柯林斯高阶（Collins COBUILD）体例，全面解析词汇「%s」。%s
请严格输出一个合法 JSON 对象（不要 Markdown 代码块），字段结构如下：
{
  "word": "%s",
  "phonetic": {"uk_ipa": "/.../", "us_ipa": "/.../"},
  "exam_tags": ["CET6", "IELTS"],
  "summary_cn": [{"pos": "adj.", "tran": "..."}],
  "inflections": [{"name": "比较级", "value": "..."}],
  "oxford": [{
    "headword": "%s",
    "pos": "adjective",
    "cefr": "C1",
    "senses": [{"number": "1", "labels": "[正式]", "def_en": "...", "def_cn": "...", "examples": [{"en": "...", "cn": "..."}]}],
    "idioms": [{"idiom": "...", "def_en": "...", "examples": ["..."]}],
    "word_origin": "..."
  }],
  "collins": {
    "star_rating": 3,
    "entries": [{
      "headword": "%s",
      "senses": [{"index": 1, "pos": "ADJ", "pos_tips": "形容词", "register": "正式", "def_text": "COBUILD 完整英文释义 + 中文释义", "examples": [{"en": "...", "cn": "..."}]}]
    }]
  },
  "phrases": [{"phrase": "...", "mean": "..."}],
  "synonyms": [{"pos": "adj.", "tran": "...", "words": ["..."]}],
  "derivatives": [{"pos": "n.", "words": [{"word": "...", "tran": "..."}]}],
  "etymology": [{"source": "词源解析", "value": "..."}],
  "bilingual_examples": [{"en": "...", "cn": "..."}]
}`, query, extraChinese, query, query, query)

	reqBody := map[string]any{
		"model":       in.Model,
		"temperature": 0.2,
		"messages": []map[string]string{
			{"role": "system", "content": "你是知明 Logos 权威牛津与柯林斯双解词典解析引擎，只输出严格合法的 JSON。"},
			{"role": "user", "content": prompt},
		},
	}
	status, rawResp, err := DoLLMChatJSON(ctx, dictHTTPClient, in.BaseURL, in.APIKey, in.ThinkingLevel, 1<<20, reqBody)
	if err != nil {
		return err
	}
	if status >= 400 {
		return fmt.Errorf("AI 词典解析请求失败 (HTTP %d)", status)
	}
	var completion struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if json.Unmarshal(rawResp, &completion) != nil || len(completion.Choices) == 0 {
		return fmt.Errorf("AI 返回格式异常")
	}
	jsonTxt := extractJSONPayload(completion.Choices[0].Message.Content)
	var parsed DictionaryLookupResult
	if err := json.Unmarshal([]byte(jsonTxt), &parsed); err != nil {
		return fmt.Errorf("解析 AI 词典结果失败: %w", err)
	}
	if parsed.Word != "" {
		out.Word = parsed.Word
	}
	if len(parsed.MatchedCandidates) > 0 {
		out.MatchedCandidates = parsed.MatchedCandidates
	}
	out.Phonetic = parsed.Phonetic
	out.ExamTags = parsed.ExamTags
	out.SummaryCN = parsed.SummaryCN
	out.Inflections = parsed.Inflections
	out.Oxford = parsed.Oxford
	out.Collins = parsed.Collins
	out.Phrases = parsed.Phrases
	out.Synonyms = parsed.Synonyms
	out.Derivatives = parsed.Derivatives
	out.Etymology = parsed.Etymology
	out.BilingualSents = parsed.BilingualSents
	out.SourcesUsed = append(out.SourcesUsed, "AI 权威牛津/柯林斯双解生成 ("+in.Model+")")
	return nil
}
