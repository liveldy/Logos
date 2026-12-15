package tools

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
)

var (
	googleTranslateEndpoint = "https://translate.googleapis.com/translate_a/single"
	myMemoryEndpoint        = "https://api.mymemory.translated.net/get"
	dictionaryAPIEndpoint   = "https://api.dictionaryapi.dev/api/v2/entries/en/"
	youdaoPronounceEndpoint = "https://dict.youdao.com/dictvoice"

	linguisticsHTTPClient = &http.Client{Timeout: 25 * time.Second}
	ipaCache              sync.Map // map[string]phoneticCacheEntry
	pronounceCache        sync.Map // map[string]pronounceCacheEntry
)

type phoneticCacheEntry struct {
	ipa      string
	audioURL string
	pos      string
}

type pronounceCacheEntry struct {
	data        []byte
	contentType string
	expiresAt   time.Time
}

type TranslatePair struct {
	Source string `json:"source"`
	Target string `json:"target"`
}

type LLMTargetOverride struct {
	ProfileID     string `json:"profile_id,omitempty"`
	Provider      string `json:"provider,omitempty"`
	BaseURL       string `json:"base_url,omitempty"`
	APIKey        string `json:"api_key,omitempty"`
	Model         string `json:"model,omitempty"`
	ThinkingLevel string `json:"thinking_level,omitempty"`
}

type TranslateInput struct {
	Text          string               `json:"text"`
	Mode          string               `json:"mode"`        // "free" | "ai"
	Engine        string               `json:"engine"`      // "auto" | "google" | "mymemory" | "ai"
	SourceLang    string               `json:"source_lang"` // "auto", "zh-CN", "en", "ja", ...
	TargetLang    string               `json:"target_lang"` // "zh-CN", "en", ...
	Context       string               `json:"context"`
	LLM           *LLMTargetOverride `json:"llm,omitempty"`
	BaseURL       string               `json:"-"`
	APIKey        string               `json:"-"`
	Model         string               `json:"-"`
	ThinkingLevel string               `json:"-"`
}

type TranslateResult struct {
	TranslatedText string          `json:"translated_text"`
	Pairs          []TranslatePair `json:"pairs"`
	DetectedLang   string          `json:"detected_lang"`
	TargetLang     string          `json:"target_lang"`
	EngineUsed     string          `json:"engine_used"`
	Mode           string          `json:"mode"`
}

type PhoneticItem struct {
	Word     string `json:"word"`
	IPA      string `json:"ipa"`
	POS      string `json:"pos,omitempty"`
	AudioURL string `json:"audio_url,omitempty"`
}

type PhoneticLookupInput struct {
	Words         []string             `json:"words"`
	Text          string               `json:"text"`
	Lang          string               `json:"lang"`
	Mode          string               `json:"mode"` // "dict" | "ai"
	LLM           *LLMTargetOverride `json:"llm,omitempty"`
	BaseURL       string               `json:"-"`
	APIKey        string               `json:"-"`
	Model         string               `json:"-"`
	ThinkingLevel string               `json:"-"`
}

type PhoneticLookupResult struct {
	IPAMap     map[string]string `json:"ipa_map"`
	Items      []PhoneticItem    `json:"items"`
	EngineUsed string            `json:"engine_used"`
}

type TTSInput struct {
	Text    string  `json:"text"`
	Voice   string  `json:"voice"`
	Speed   float64 `json:"speed"`
	Model   string  `json:"model"`
	BaseURL string  `json:"-"`
	APIKey  string  `json:"-"`
}

var (
	reHanChars      = regexp.MustCompile(`[\p{Han}]`)
	reEnglishTokens = regexp.MustCompile(`[A-Za-z][A-Za-z'-]{1,40}`)
)

func DetectPrimaryLanguage(text string) string {
	hanCount := len(reHanChars.FindAllString(text, -1))
	latinCount := 0
	for _, r := range text {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') {
			latinCount++
		}
	}
	if hanCount >= 3 && hanCount*2 >= latinCount {
		return "zh-CN"
	}
	if latinCount > hanCount*2 {
		return "en"
	}
	if hanCount > 0 {
		return "zh-CN"
	}
	return "en"
}

func normalizeTargetLang(src, target string) string {
	t := strings.TrimSpace(target)
	if t == "" || strings.EqualFold(t, "auto") {
		if strings.HasPrefix(strings.ToLower(DetectPrimaryLanguage(src)), "zh") {
			return "en"
		}
		return "zh-CN"
	}
	switch strings.ToLower(t) {
	case "zh", "zh-hans", "zh_cn", "chinese":
		return "zh-CN"
	case "zh-tw", "zh-hant":
		return "zh-TW"
	case "english":
		return "en"
	default:
		return t
	}
}

func normalizeSourceLang(srcLang string) string {
	s := strings.TrimSpace(srcLang)
	if s == "" || strings.EqualFold(s, "auto") {
		return "auto"
	}
	return s
}

func myMemoryLangCode(code string) string {
	switch strings.ToLower(strings.TrimSpace(code)) {
	case "auto", "":
		return "Autodetect"
	case "zh-cn", "zh_cn", "zh":
		return "zh-CN"
	case "zh-tw", "zh_tw":
		return "zh-TW"
	default:
		return code
	}
}

// TranslateText translates Markdown/plain text via free machine translation or configured AI LLM,
// preserving fenced code blocks intact and returning line/paragraph pairs for bilingual/bubble views.
func TranslateText(ctx context.Context, in TranslateInput) (*TranslateResult, error) {
	raw := strings.ReplaceAll(in.Text, "\r\n", "\n")
	if strings.TrimSpace(raw) == "" {
		return nil, fmt.Errorf("待翻译文本不能为空")
	}
	mode := strings.ToLower(strings.TrimSpace(in.Mode))
	if mode == "" {
		mode = "free"
	}
	if strings.EqualFold(strings.TrimSpace(in.Engine), "ai") {
		mode = "ai"
	}
	sourceLang := normalizeSourceLang(in.SourceLang)
	targetLang := normalizeTargetLang(raw, in.TargetLang)
	detected := sourceLang
	if detected == "auto" {
		detected = DetectPrimaryLanguage(raw)
	}

	if mode == "ai" {
		if strings.TrimSpace(in.BaseURL) == "" || strings.TrimSpace(in.APIKey) == "" {
			return nil, fmt.Errorf("使用 AI 翻译需要先配置可用模型与 API Key（可在设置或改用免费机翻）")
		}
		return translateWithLLM(ctx, raw, sourceLang, targetLang, detected, in)
	}

	lines := strings.Split(raw, "\n")
	outLines := make([]string, len(lines))
	copy(outLines, lines)
	pairs := make([]TranslatePair, 0, len(lines))

	type lineRef struct {
		idx  int
		text string
	}
	var pending []lineRef
	inCodeFence := false
	for i, line := range lines {
		trim := strings.TrimSpace(line)
		if strings.HasPrefix(trim, "```") || strings.HasPrefix(trim, "~~~") {
			inCodeFence = !inCodeFence
			continue
		}
		if inCodeFence || trim == "" || isPureSyntaxLine(trim) {
			continue
		}
		pending = append(pending, lineRef{idx: i, text: line})
	}

	if len(pending) == 0 {
		return &TranslateResult{
			TranslatedText: raw,
			Pairs:          []TranslatePair{},
			DetectedLang:   detected,
			TargetLang:     targetLang,
			EngineUsed:     "passthrough",
			Mode:           "free",
		}, nil
	}

	engineUsed := ""
	// Group lines into <= 1200-char batches using sentinel separator to keep line granularity cleanly
	const batchSep = "\n§§LOGOS_LINE§§\n"
	i := 0
	for i < len(pending) {
		var batch []lineRef
		charSum := 0
		for i < len(pending) {
			cand := pending[i]
			addLen := len(cand.text) + len(batchSep)
			if len(batch) > 0 && charSum+addLen > 1200 {
				break
			}
			batch = append(batch, cand)
			charSum += addLen
			i++
		}

		// Translate batch chunk; if a line has multiple lines in Google response we align neatly
		joined := make([]string, len(batch))
		for k, b := range batch {
			joined[k] = b.text
		}
		var translatedParts []string
		var used string
		if len(batch) == 1 {
			tr, det, eng, err := callFreeTranslateProviders(ctx, batch[0].text, sourceLang, targetLang, in.Engine)
			if err != nil {
				return nil, err
			}
			if det != "" && sourceLang == "auto" {
				detected = det
			}
			used = eng
			translatedParts = []string{tr}
		} else {
			payload := strings.Join(joined, batchSep)
			tr, det, eng, err := callFreeTranslateProviders(ctx, payload, sourceLang, targetLang, in.Engine)
			if err != nil {
				return nil, err
			}
			if det != "" && sourceLang == "auto" {
				detected = det
			}
			used = eng
			split := splitBatchTranslations(tr, len(batch))
			if len(split) == len(batch) {
				translatedParts = split
			} else {
				// Fallback per-line inside this small batch so alignment never shifts
				translatedParts = make([]string, len(batch))
				for k, b := range batch {
					singleTr, _, sEng, sErr := callFreeTranslateProviders(ctx, b.text, sourceLang, targetLang, in.Engine)
					if sErr != nil {
						return nil, sErr
					}
					used = sEng
					translatedParts[k] = singleTr
				}
			}
		}
		if engineUsed == "" {
			engineUsed = used
		}
		for k, b := range batch {
			trText := strings.TrimSpace(translatedParts[k])
			if trText == "" {
				trText = b.text
			}
			outLines[b.idx] = preserveLineIndent(b.text, trText)
			pairs = append(pairs, TranslatePair{
				Source: strings.TrimSpace(b.text),
				Target: trText,
			})
		}
	}

	return &TranslateResult{
		TranslatedText: strings.Join(outLines, "\n"),
		Pairs:          pairs,
		DetectedLang:   detected,
		TargetLang:     targetLang,
		EngineUsed:     engineUsed,
		Mode:           "free",
	}, nil
}

func isPureSyntaxLine(trim string) bool {
	if trim == "---" || trim == "***" || trim == "___" {
		return true
	}
	if strings.HasPrefix(trim, "|") && strings.Contains(trim, "---") && !reHanChars.MatchString(trim) && !reEnglishTokens.MatchString(trim) {
		return true
	}
	if strings.HasPrefix(trim, "![") && strings.HasSuffix(trim, ")") && !strings.Contains(trim, " ") {
		return true
	}
	return false
}

func preserveLineIndent(orig, translated string) string {
	idx := 0
	for idx < len(orig) && (orig[idx] == ' ' || orig[idx] == '\t') {
		idx++
	}
	return orig[:idx] + strings.TrimSpace(translated)
}

func splitBatchTranslations(translated string, expected int) []string {
	cleaned := strings.ReplaceAll(translated, "§§ LOGOS_LINE §§", "§§LOGOS_LINE§§")
	cleaned = strings.ReplaceAll(cleaned, "§ § LOGOS_LINE § §", "§§LOGOS_LINE§§")
	rawParts := strings.Split(cleaned, "§§LOGOS_LINE§§")
	if len(rawParts) != expected {
		return nil
	}
	for i := range rawParts {
		rawParts[i] = strings.TrimSpace(rawParts[i])
	}
	return rawParts
}

func callFreeTranslateProviders(ctx context.Context, text, srcLang, dstLang, preferred string) (string, string, string, error) {
	pref := strings.ToLower(strings.TrimSpace(preferred))
	if pref == "mymemory" {
		tr, eng, err := callMyMemoryTranslate(ctx, text, srcLang, dstLang)
		if err == nil {
			return tr, "", eng, nil
		}
		trG, detG, engG, errG := callGoogleFreeTranslate(ctx, text, srcLang, dstLang)
		if errG == nil {
			return trG, detG, engG, nil
		}
		return "", "", "", fmt.Errorf("免费翻译请求失败: %v / %v", err, errG)
	}
	tr, det, eng, err := callGoogleFreeTranslate(ctx, text, srcLang, dstLang)
	if err == nil {
		return tr, det, eng, nil
	}
	trM, engM, errM := callMyMemoryTranslate(ctx, text, srcLang, dstLang)
	if errM == nil {
		return trM, "", engM, nil
	}
	return "", "", "", fmt.Errorf("免费翻译服务暂时不可用，请稍后重试或切换为 AI 翻译: %v", err)
}

func callGoogleFreeTranslate(ctx context.Context, text, srcLang, dstLang string) (string, string, string, error) {
	u, err := url.Parse(googleTranslateEndpoint)
	if err != nil {
		return "", "", "", err
	}
	q := u.Query()
	q.Set("client", "gtx")
	q.Set("sl", srcLang)
	q.Set("tl", dstLang)
	q.Set("dt", "t")
	q.Set("q", text)
	u.RawQuery = q.Encode()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return "", "", "", err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 Logos-Translator/1.6")
	resp, err := linguisticsHTTPClient.Do(req)
	if err != nil {
		return "", "", "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return "", "", "", err
	}
	if resp.StatusCode >= 400 {
		return "", "", "", fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	var root []any
	if err := json.Unmarshal(body, &root); err != nil || len(root) == 0 {
		return "", "", "", fmt.Errorf("invalid translate payload")
	}
	segs, ok := root[0].([]any)
	if !ok {
		return "", "", "", fmt.Errorf("missing segments")
	}
	var sb strings.Builder
	for _, s := range segs {
		arr, ok := s.([]any)
		if ok && len(arr) > 0 {
			if piece, ok := arr[0].(string); ok {
				sb.WriteString(piece)
			}
		}
	}
	det := ""
	if len(root) > 2 {
		if d, ok := root[2].(string); ok {
			det = d
		}
	}
	out := strings.TrimSpace(sb.String())
	if out == "" {
		return "", "", "", fmt.Errorf("empty translation")
	}
	return out, det, "google-free", nil
}

func callMyMemoryTranslate(ctx context.Context, text, srcLang, dstLang string) (string, string, error) {
	if len([]rune(text)) > 480 {
		// MyMemory query limit per call ~500 chars; caller slices or uses google first
		return "", "", fmt.Errorf("text exceeds mymemory limit")
	}
	sl := myMemoryLangCode(srcLang)
	if sl == "Autodetect" {
		sl = myMemoryLangCode(DetectPrimaryLanguage(text))
	}
	tl := myMemoryLangCode(dstLang)
	u, err := url.Parse(myMemoryEndpoint)
	if err != nil {
		return "", "", err
	}
	q := u.Query()
	q.Set("q", text)
	q.Set("langpair", sl+"|"+tl)
	u.RawQuery = q.Encode()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return "", "", err
	}
	resp, err := linguisticsHTTPClient.Do(req)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", "", err
	}
	var parsed struct {
		ResponseStatus int `json:"responseStatus"`
		ResponseData   struct {
			TranslatedText string `json:"translatedText"`
		} `json:"responseData"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return "", "", err
	}
	out := strings.TrimSpace(parsed.ResponseData.TranslatedText)
	if out == "" || parsed.ResponseStatus >= 400 {
		return "", "", fmt.Errorf("mymemory status %d", parsed.ResponseStatus)
	}
	return out, "mymemory-free", nil
}

func translateWithLLM(ctx context.Context, text, sourceLang, targetLang, detected string, in TranslateInput) (*TranslateResult, error) {
	lines := strings.Split(text, "\n")
	var pairsSource []string
	inCode := false
	for _, line := range lines {
		trim := strings.TrimSpace(line)
		if strings.HasPrefix(trim, "```") || strings.HasPrefix(trim, "~~~") {
			inCode = !inCode
			continue
		}
		if inCode || trim == "" || isPureSyntaxLine(trim) {
			continue
		}
		pairsSource = append(pairsSource, trim)
	}

	targetName := targetLang
	if strings.HasPrefix(strings.ToLower(targetLang), "zh") {
		targetName = "简体中文"
	} else if strings.EqualFold(targetLang, "en") {
		targetName = "English"
	} else if strings.EqualFold(targetLang, "ja") {
		targetName = "日本語"
	}

	sysPrompt := "你是精准专业的学术与技术文档翻译助手。保持原有 Markdown 标题层级、列表符号、加粗斜体与 LaTeX 公式（如 $...$ / $$...$$）与代码块原封不动。只输出严格 JSON：{\"detected_lang\":\"...\",\"translated_text\":\"完整保留原换行的译文\",\"pairs\":[{\"source\":\"原文行\",\"target\":\"译文行\"}]}"
	userPrompt := fmt.Sprintf("源语言：%s，目标语言：%s（%s）。", sourceLang, targetLang, targetName)
	if strings.TrimSpace(in.Context) != "" {
		userPrompt += "\n上下文：" + strings.TrimSpace(in.Context)
	}
	userPrompt += "\n请逐行/逐段准确翻译以下内容（pairs 数组长度尽量与非空正文行数一致）：\n\n" + text

	reqBody := map[string]any{
		"model": in.Model,
		"messages": []map[string]string{
			{"role": "system", "content": sysPrompt},
			{"role": "user", "content": userPrompt},
		},
		"temperature": 0.2,
	}
	status, rawResp, err := DoLLMChatJSON(ctx, linguisticsHTTPClient, in.BaseURL, in.APIKey, in.ThinkingLevel, 4<<20, reqBody)
	if err != nil || status >= 400 {
		return nil, fmt.Errorf("AI 翻译调用失败: %v", err)
	}
	var completion struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(rawResp, &completion); err != nil || len(completion.Choices) == 0 {
		return nil, fmt.Errorf("AI 翻译响应解析失败")
	}
	content := strings.TrimSpace(completion.Choices[0].Message.Content)
	jsonRaw := extractJSONPayload(content)
	var parsed struct {
		DetectedLang   string          `json:"detected_lang"`
		TranslatedText string          `json:"translated_text"`
		Pairs          []TranslatePair `json:"pairs"`
	}
	if err := json.Unmarshal([]byte(jsonRaw), &parsed); err != nil || strings.TrimSpace(parsed.TranslatedText) == "" {
		// Graceful plain-text fallback
		plain := strings.TrimSpace(content)
		trLines := strings.Split(strings.ReplaceAll(plain, "\r\n", "\n"), "\n")
		var cleanTr []string
		for _, l := range trLines {
			if strings.TrimSpace(l) != "" {
				cleanTr = append(cleanTr, strings.TrimSpace(l))
			}
		}
		pairs := make([]TranslatePair, 0, len(pairsSource))
		for idx, src := range pairsSource {
			tgt := ""
			if idx < len(cleanTr) {
				tgt = cleanTr[idx]
			}
			if tgt != "" {
				pairs = append(pairs, TranslatePair{Source: src, Target: tgt})
			}
		}
		return &TranslateResult{
			TranslatedText: plain,
			Pairs:          pairs,
			DetectedLang:   detected,
			TargetLang:     targetLang,
			EngineUsed:     "ai:" + in.Model,
			Mode:           "ai",
		}, nil
	}
	det := strings.TrimSpace(parsed.DetectedLang)
	if det == "" {
		det = detected
	}
	return &TranslateResult{
		TranslatedText: parsed.TranslatedText,
		Pairs:          parsed.Pairs,
		DetectedLang:   det,
		TargetLang:     targetLang,
		EngineUsed:     "ai:" + in.Model,
		Mode:           "ai",
	}, nil
}

// LookupPhonetics resolves IPA phonetics via cached/open dictionaryapi.dev and optional AI fallback for OOV/multi-lang terms.
func LookupPhonetics(ctx context.Context, in PhoneticLookupInput) (*PhoneticLookupResult, error) {
	words := make([]string, 0, len(in.Words)+16)
	seen := make(map[string]struct{})
	addWord := func(w string) {
		norm := strings.ToLower(strings.Trim(strings.TrimSpace(w), ".,!?;:\"'()[]{}"))
		if len(norm) < 2 || len(norm) > 42 {
			return
		}
		if _, ok := seen[norm]; ok {
			return
		}
		seen[norm] = struct{}{}
		words = append(words, norm)
	}
	for _, w := range in.Words {
		addWord(w)
	}
	if len(words) == 0 && strings.TrimSpace(in.Text) != "" {
		for _, w := range reEnglishTokens.FindAllString(in.Text, -1) {
			addWord(w)
			if len(words) >= 60 {
				break
			}
		}
	}

	ipaMap := make(map[string]string, len(words))
	items := make([]PhoneticItem, 0, len(words))
	var missing []string

	for _, w := range words {
		if v, ok := ipaCache.Load(w); ok {
			ent := v.(phoneticCacheEntry)
			if ent.ipa != "" {
				ipaMap[w] = ent.ipa
				items = append(items, PhoneticItem{Word: w, IPA: ent.ipa, POS: ent.pos, AudioURL: ent.audioURL})
				continue
			}
		}
		missing = append(missing, w)
	}

	if len(missing) > 0 {
		var mu sync.Mutex
		var wg sync.WaitGroup
		sem := make(chan struct{}, 6)
		var oov []string

		for _, w := range missing {
			wg.Add(1)
			go func(word string) {
				defer wg.Done()
				sem <- struct{}{}
				defer func() { <-sem }()
				ipa, pos, audio := fetchDictionaryAPIWord(ctx, word)
				mu.Lock()
				defer mu.Unlock()
				if ipa != "" {
					ipaCache.Store(word, phoneticCacheEntry{ipa: ipa, pos: pos, audioURL: audio})
					ipaMap[word] = ipa
					items = append(items, PhoneticItem{Word: word, IPA: ipa, POS: pos, AudioURL: audio})
				} else {
					oov = append(oov, word)
				}
			}(w)
		}
		wg.Wait()

		if len(oov) > 0 && in.Mode == "ai" && in.BaseURL != "" && in.APIKey != "" {
			if len(oov) > 40 {
				oov = oov[:40]
			}
			aiMap := lookupPhoneticsWithLLM(ctx, oov, in)
			for w, ipa := range aiMap {
				ipaCache.Store(w, phoneticCacheEntry{ipa: ipa})
				ipaMap[w] = ipa
				items = append(items, PhoneticItem{Word: w, IPA: ipa})
			}
		}
	}

	return &PhoneticLookupResult{
		IPAMap:     ipaMap,
		Items:      items,
		EngineUsed: "dictionaryapi+ipa-cache",
	}, nil
}

func fetchDictionaryAPIWord(ctx context.Context, word string) (string, string, string) {
	cCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cCtx, http.MethodGet, dictionaryAPIEndpoint+url.PathEscape(word), nil)
	if err != nil {
		return "", "", ""
	}
	resp, err := linguisticsHTTPClient.Do(req)
	if err != nil {
		return "", "", ""
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return "", "", ""
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 512<<10))
	if err != nil {
		return "", "", ""
	}
	var entries []struct {
		Phonetic  string `json:"phonetic"`
		Phonetics []struct {
			Text  string `json:"text"`
			Audio string `json:"audio"`
		} `json:"phonetics"`
		Meanings []struct {
			PartOfSpeech string `json:"partOfSpeech"`
		} `json:"meanings"`
	}
	if err := json.Unmarshal(body, &entries); err != nil || len(entries) == 0 {
		return "", "", ""
	}
	ipa := strings.TrimSpace(entries[0].Phonetic)
	audio := ""
	pos := ""
	for _, ph := range entries[0].Phonetics {
		if ipa == "" && strings.TrimSpace(ph.Text) != "" {
			ipa = strings.TrimSpace(ph.Text)
		}
		if audio == "" && strings.TrimSpace(ph.Audio) != "" {
			audio = strings.TrimSpace(ph.Audio)
		}
	}
	if len(entries[0].Meanings) > 0 {
		pos = strings.TrimSpace(entries[0].Meanings[0].PartOfSpeech)
	}
	return ipa, pos, audio
}

func lookupPhoneticsWithLLM(ctx context.Context, words []string, in PhoneticLookupInput) map[string]string {
	out := make(map[string]string)
	reqBody := map[string]any{
		"model": in.Model,
		"messages": []map[string]string{
			{"role": "system", "content": "输出严格的 JSON 对象，键为输入单词小写，值为标准国际音标 IPA（格式如 \"/.../\"），不要任何额外解释。"},
			{"role": "user", "content": "Words: " + strings.Join(words, ", ")},
		},
		"temperature": 0.1,
	}
	status, rawResp, err := DoLLMChatJSON(ctx, linguisticsHTTPClient, in.BaseURL, in.APIKey, in.ThinkingLevel, 512<<10, reqBody)
	if err != nil || status >= 400 {
		return out
	}
	var completion struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if json.Unmarshal(rawResp, &completion) != nil || len(completion.Choices) == 0 {
		return out
	}
	_ = json.Unmarshal([]byte(extractJSONPayload(completion.Choices[0].Message.Content)), &out)
	return out
}

// SynthesizeTTS invokes an OpenAI-compatible /audio/speech endpoint when user chooses AI neural voice synthesis.
func SynthesizeTTS(ctx context.Context, in TTSInput) ([]byte, string, error) {
	text := strings.TrimSpace(in.Text)
	if text == "" {
		return nil, "", fmt.Errorf("朗读内容不能为空")
	}
	if len([]rune(text)) > 4000 {
		runes := []rune(text)
		text = string(runes[:4000])
	}
	if strings.TrimSpace(in.BaseURL) == "" || strings.TrimSpace(in.APIKey) == "" {
		return nil, "", fmt.Errorf("未配置云端 AI 语音接口")
	}
	voice := strings.TrimSpace(in.Voice)
	if voice == "" {
		voice = "alloy"
	}
	model := strings.TrimSpace(in.Model)
	if model == "" {
		model = "tts-1"
	}
	speed := in.Speed
	if speed < 0.25 || speed > 4.0 {
		speed = 1.0
	}
	payload := map[string]any{
		"model":           model,
		"input":           text,
		"voice":           voice,
		"speed":           speed,
		"response_format": "mp3",
	}
	rawBody, _ := json.Marshal(payload)
	endpoint := strings.TrimRight(in.BaseURL, "/") + "/audio/speech"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(rawBody))
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+in.APIKey)
	resp, err := linguisticsHTTPClient.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	if err != nil {
		return nil, "", err
	}
	if resp.StatusCode >= 400 {
		return nil, "", fmt.Errorf("云端语音接口暂不支持 /audio/speech（HTTP %d）", resp.StatusCode)
	}
	ct := resp.Header.Get("Content-Type")
	if ct == "" {
		ct = "audio/mpeg"
	}
	return data, ct, nil
}

func containsCJKRunes(s string) bool {
	for _, r := range s {
		if r >= 0x4E00 && r <= 0x9FFF {
			return true
		}
	}
	return false
}

// FetchPronunciationAudio retrieves and caches short vocabulary/phrase pronunciation audio (MP3)
// so mobile browsers and Android WebView always have reliable audio playback even without system TTS.
func FetchPronunciationAudio(ctx context.Context, word, accent string) ([]byte, string, error) {
	clean := strings.TrimSpace(word)
	if clean == "" {
		return nil, "", fmt.Errorf("词汇不能为空")
	}
	if len([]rune(clean)) > 120 {
		clean = string([]rune(clean)[:120])
	}
	mode := "2" // US accent by default
	lowAccent := strings.ToLower(strings.TrimSpace(accent))
	if containsCJKRunes(clean) {
		mode = "zh"
	} else if lowAccent == "uk" || lowAccent == "1" || lowAccent == "en-gb" {
		mode = "1"
	}

	cacheKey := strings.ToLower(clean) + "|" + mode
	now := time.Now()
	if raw, ok := pronounceCache.Load(cacheKey); ok {
		if ent, ok := raw.(pronounceCacheEntry); ok && now.Before(ent.expiresAt) && len(ent.data) > 0 {
			return ent.data, ent.contentType, nil
		}
		pronounceCache.Delete(cacheKey)
	}

	q := url.Values{}
	q.Set("audio", clean)
	if mode == "zh" {
		q.Set("le", "zh")
	} else {
		q.Set("type", mode)
	}
	reqURL := strings.TrimRight(youdaoPronounceEndpoint, "?") + "?" + q.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, reqURL, nil)
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36")
	req.Header.Set("Accept", "audio/mpeg, audio/*, */*")

	c := &http.Client{Timeout: 8 * time.Second}
	resp, err := c.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, "", fmt.Errorf("发音服务返回 HTTP %d", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return nil, "", err
	}
	if len(data) < 128 {
		return nil, "", fmt.Errorf("发音音频内容无效")
	}
	ct := strings.TrimSpace(resp.Header.Get("Content-Type"))
	if ct == "" || !strings.HasPrefix(strings.ToLower(ct), "audio/") {
		ct = "audio/mpeg"
	}

	// Keep in-memory cache bounded without dedicated GC churn
	count := 0
	pronounceCache.Range(func(_, _ any) bool {
		count++
		return count <= 512
	})
	if count > 512 {
		pronounceCache.Clear()
	}
	pronounceCache.Store(cacheKey, pronounceCacheEntry{
		data:        data,
		contentType: ct,
		expiresAt:   now.Add(24 * time.Hour),
	})
	return data, ct, nil
}

func extractJSONPayload(raw string) string {
	s := strings.TrimSpace(raw)
	if strings.HasPrefix(s, "```") {
		if idx := strings.Index(s, "\n"); idx >= 0 {
			s = s[idx+1:]
		}
		if end := strings.LastIndex(s, "```"); end >= 0 {
			s = s[:end]
		}
	}
	s = strings.TrimSpace(s)
	if first := strings.IndexByte(s, '{'); first >= 0 {
		if last := strings.LastIndexByte(s, '}'); last > first {
			return s[first : last+1]
		}
	}
	return s
}
