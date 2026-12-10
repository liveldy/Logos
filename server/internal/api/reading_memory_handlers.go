package api

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode"

	"logos-server/internal/auth"
	"logos-server/internal/tools"
)

type memoryTombstone struct {
	ID        string `json:"id"`
	DeletedAt string `json:"deleted_at"`
}

func (s *Server) handleGetMemoryDecks(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	store := s.authSvc.Store()
	var totalRows int
	_ = store.DB.QueryRow(`SELECT COUNT(*) FROM memory_decks WHERE user_id = ?`, uid).Scan(&totalRows)

	rows, err := store.DB.Query(`
		SELECT id, deck_json, updated_at, deleted
		FROM memory_decks
		WHERE user_id = ?
		ORDER BY updated_at DESC
	`, uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	defer rows.Close()

	decks := make([]json.RawMessage, 0, 8)
	deleted := make([]memoryTombstone, 0, 4)
	for rows.Next() {
		var id, rawJSON, upd string
		var del int
		if rows.Scan(&id, &rawJSON, &upd, &del) != nil {
			continue
		}
		if del != 0 {
			deleted = append(deleted, memoryTombstone{ID: id, DeletedAt: upd})
			continue
		}
		if json.Valid([]byte(rawJSON)) {
			decks = append(decks, json.RawMessage(rawJSON))
		}
	}
	writeJSON(w, 200, map[string]any{
		"ok":          true,
		"initialized": totalRows > 0,
		"decks":       decks,
		"deleted_ids": deleted,
	})
}

func (s *Server) handlePutMemoryDecks(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Decks      []json.RawMessage `json:"decks"`
		DeletedIDs []memoryTombstone `json:"deleted_ids"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 16<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	store := s.authSvc.Store()
	tx, err := store.DB.BeginTx(r.Context(), nil)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	defer func() { _ = tx.Rollback() }()

	type existingState struct {
		updatedAt string
		deleted   int
	}
	existing := make(map[string]existingState)
	eRows, err := tx.Query(`SELECT id, updated_at, deleted FROM memory_decks WHERE user_id = ?`, uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	for eRows.Next() {
		var id, upd string
		var del int
		if eRows.Scan(&id, &upd, &del) == nil {
			existing[id] = existingState{updatedAt: upd, deleted: del}
		}
	}
	_ = eRows.Close()

	now := time.Now().UTC().Format(time.RFC3339)

	for _, d := range body.DeletedIDs {
		id := strings.TrimSpace(d.ID)
		if id == "" {
			continue
		}
		delAt := strings.TrimSpace(d.DeletedAt)
		if delAt == "" {
			delAt = now
		}
		if cur, has := existing[id]; has && cur.updatedAt > delAt {
			continue
		}
		if _, err := tx.Exec(`
			INSERT INTO memory_decks (id, user_id, title, deck_json, updated_at, deleted, created_at)
			VALUES (?, ?, '', '{}', ?, 1, ?)
			ON CONFLICT(user_id, id) DO UPDATE SET
				title = '',
				deck_json = '{}',
				updated_at = excluded.updated_at,
				deleted = 1
		`, id, uid, delAt, delAt); err != nil {
			writeErr(w, 500, err.Error())
			return
		}
		existing[id] = existingState{updatedAt: delAt, deleted: 1}
	}

	for _, raw := range body.Decks {
		var meta struct {
			ID        string `json:"id"`
			Title     string `json:"title"`
			UpdatedAt string `json:"updatedAt"`
			CreatedAt string `json:"createdAt"`
		}
		if json.Unmarshal(raw, &meta) != nil {
			continue
		}
		id := strings.TrimSpace(meta.ID)
		if id == "" {
			continue
		}
		updAt := strings.TrimSpace(meta.UpdatedAt)
		if updAt == "" {
			updAt = now
		}
		createdAt := strings.TrimSpace(meta.CreatedAt)
		if createdAt == "" {
			createdAt = updAt
		}
		if cur, has := existing[id]; has && cur.updatedAt > updAt {
			continue
		}
		if _, err := tx.Exec(`
			INSERT INTO memory_decks (id, user_id, title, deck_json, updated_at, deleted, created_at)
			VALUES (?, ?, ?, ?, ?, 0, ?)
			ON CONFLICT(user_id, id) DO UPDATE SET
				title = excluded.title,
				deck_json = excluded.deck_json,
				updated_at = excluded.updated_at,
				deleted = 0
		`, id, uid, strings.TrimSpace(meta.Title), string(raw), updAt, createdAt); err != nil {
			writeErr(w, 500, err.Error())
			return
		}
		existing[id] = existingState{updatedAt: updAt, deleted: 0}
	}

	if err := tx.Commit(); err != nil {
		writeErr(w, 500, err.Error())
		return
	}

	outRows, err := store.DB.Query(`
		SELECT id, deck_json, updated_at, deleted
		FROM memory_decks
		WHERE user_id = ?
		ORDER BY updated_at DESC
	`, uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	defer outRows.Close()

	decks := make([]json.RawMessage, 0, len(existing))
	deleted := make([]memoryTombstone, 0, 4)
	for outRows.Next() {
		var id, rawJSON, upd string
		var del int
		if outRows.Scan(&id, &rawJSON, &upd, &del) != nil {
			continue
		}
		if del != 0 {
			deleted = append(deleted, memoryTombstone{ID: id, DeletedAt: upd})
		} else if json.Valid([]byte(rawJSON)) {
			decks = append(decks, json.RawMessage(rawJSON))
		}
	}

	s.publishUsers("memory_updated", []string{uid}, map[string]any{"user_id": uid})
	writeJSON(w, 200, map[string]any{
		"ok":          true,
		"initialized": true,
		"decks":       decks,
		"deleted_ids": deleted,
	})
}

type readingInsightDTO struct {
	TargetType         string  `json:"target_type"`
	TargetID           string  `json:"target_id"`
	ProgressPct        float64 `json:"progress_pct"`
	ReadSeconds        int64   `json:"read_seconds"`
	LastDocID          string  `json:"last_doc_id,omitempty"`
	LastChapterIdx     int     `json:"last_chapter_idx"`
	SummaryWords       int     `json:"summary_words"`
	SummaryEstMinutes  int     `json:"summary_est_minutes"`
	StudyMinutes       int     `json:"study_minutes"`
	StudyNote          string  `json:"study_note,omitempty"`
	StudyGeneratedAt   string  `json:"study_generated_at,omitempty"`
	UpdatedAt          string  `json:"updated_at"`
}

func (s *Server) getReadingInsightRow(uid, targetType, targetID string) (*readingInsightDTO, error) {
	store := s.authSvc.Store()
	var item readingInsightDTO
	err := store.DB.QueryRow(`
		SELECT target_type, target_id, progress_pct, read_seconds, last_doc_id, last_chapter_idx,
		       summary_words, summary_est_minutes, study_minutes, study_note, study_generated_at, updated_at
		FROM reading_insights
		WHERE user_id = ? AND target_type = ? AND target_id = ?
	`, uid, targetType, targetID).Scan(
		&item.TargetType, &item.TargetID, &item.ProgressPct, &item.ReadSeconds,
		&item.LastDocID, &item.LastChapterIdx, &item.SummaryWords, &item.SummaryEstMinutes,
		&item.StudyMinutes, &item.StudyNote, &item.StudyGeneratedAt, &item.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (s *Server) handleListReadingInsights(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	store := s.authSvc.Store()
	rows, err := store.DB.Query(`
		SELECT target_type, target_id, progress_pct, read_seconds, last_doc_id, last_chapter_idx,
		       summary_words, summary_est_minutes, study_minutes, study_note, study_generated_at, updated_at
		FROM reading_insights
		WHERE user_id = ?
		ORDER BY updated_at DESC
	`, uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	defer rows.Close()

	items := make([]readingInsightDTO, 0, 16)
	for rows.Next() {
		var item readingInsightDTO
		if rows.Scan(
			&item.TargetType, &item.TargetID, &item.ProgressPct, &item.ReadSeconds,
			&item.LastDocID, &item.LastChapterIdx, &item.SummaryWords, &item.SummaryEstMinutes,
			&item.StudyMinutes, &item.StudyNote, &item.StudyGeneratedAt, &item.UpdatedAt,
		) == nil {
			items = append(items, item)
		}
	}
	writeJSON(w, 200, map[string]any{"ok": true, "items": items})
}

func (s *Server) handleUpdateReadingProgress(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		TargetType     string   `json:"target_type"`
		TargetID       string   `json:"target_id"`
		ProgressPct    *float64 `json:"progress_pct"`
		DeltaSeconds   int64    `json:"delta_seconds"`
		LastDocID      string   `json:"last_doc_id"`
		LastChapterIdx int      `json:"last_chapter_idx"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 64<<10)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	targetType := strings.ToLower(strings.TrimSpace(body.TargetType))
	targetID := strings.TrimSpace(body.TargetID)
	if (targetType != "doc" && targetType != "book") || targetID == "" {
		writeErr(w, 400, "target_type 与 target_id 无效")
		return
	}
	delta := body.DeltaSeconds
	if delta < 0 {
		delta = 0
	} else if delta > 600 {
		delta = 600
	}
	now := time.Now().UTC().Format(time.RFC3339)
	store := s.authSvc.Store()

	cur, err := s.getReadingInsightRow(uid, targetType, targetID)
	if err != nil && err != sql.ErrNoRows {
		writeErr(w, 500, err.Error())
		return
	}
	nextProgress := 0.0
	if cur != nil {
		nextProgress = cur.ProgressPct
	}
	if body.ProgressPct != nil {
		p := *body.ProgressPct
		if p < 0 {
			p = 0
		} else if p > 100 {
			p = 100
		}
		nextProgress = p
	}
	lastDocID := strings.TrimSpace(body.LastDocID)
	if lastDocID == "" && cur != nil {
		lastDocID = cur.LastDocID
	}
	chIdx := body.LastChapterIdx
	if chIdx < 0 {
		chIdx = 0
	}
	if _, err := store.DB.Exec(`
		INSERT INTO reading_insights (
			user_id, target_type, target_id, progress_pct, read_seconds,
			last_doc_id, last_chapter_idx, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(user_id, target_type, target_id) DO UPDATE SET
			progress_pct = excluded.progress_pct,
			read_seconds = reading_insights.read_seconds + ?,
			last_doc_id = CASE WHEN excluded.last_doc_id <> '' THEN excluded.last_doc_id ELSE reading_insights.last_doc_id END,
			last_chapter_idx = CASE WHEN excluded.last_chapter_idx > 0 THEN excluded.last_chapter_idx ELSE reading_insights.last_chapter_idx END,
			updated_at = excluded.updated_at
	`, uid, targetType, targetID, nextProgress, delta, lastDocID, chIdx, now, delta); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	saved, err := s.getReadingInsightRow(uid, targetType, targetID)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "item": saved})
}

var (
	reCodeFenceStrip = regexp.MustCompile("(?s)```[\\s\\S]*?```")
	reMarkdownSyntax = regexp.MustCompile(`[#*_>\[\]()|` + "`" + `~$-]+`)
)

// CountReadableWords estimates reading volume consistently across docs and books:
// CJK runes count individually + alphanumeric Latin/digit word tokens count as 1 each.
func CountReadableWords(markdown string) int {
	clean := reCodeFenceStrip.ReplaceAllString(markdown, " ")
	clean = reMarkdownSyntax.ReplaceAllString(clean, " ")
	cjk := 0
	words := 0
	inWord := false
	for _, r := range clean {
		if unicode.Is(unicode.Han, r) || unicode.In(r, unicode.Hiragana, unicode.Katakana, unicode.Hangul) {
			cjk++
			if inWord {
				words++
				inWord = false
			}
			continue
		}
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			inWord = true
		} else if inWord {
			words++
			inWord = false
		}
	}
	if inWord {
		words++
	}
	return cjk + words
}

// EstimateReadingMinutesWithWPM converts reading volume into total estimated minutes using custom WPM (default 380).
func EstimateReadingMinutesWithWPM(words, wpm int) int {
	if words <= 0 {
		return 1
	}
	if wpm <= 0 {
		wpm = 380
	} else if wpm < 50 {
		wpm = 50
	} else if wpm > 5000 {
		wpm = 5000
	}
	m := int(math.Ceil(float64(words) / float64(wpm)))
	if m < 1 {
		return 1
	}
	return m
}

// EstimateReadingMinutes converts reading volume into total estimated minutes (~380 units/min).
func EstimateReadingMinutes(words int) int {
	return EstimateReadingMinutesWithWPM(words, 380)
}

func buildExcerptForSummary(title string, chapters []struct {
	Title     string
	GroupName string
	Content   string
}) string {
	const maxTotalRunes = 7000
	var b strings.Builder
	b.WriteString("# ")
	b.WriteString(strings.TrimSpace(title))
	b.WriteString("\n\n")
	if len(chapters) == 1 {
		runes := []rune(chapters[0].Content)
		if len(runes) > maxTotalRunes {
			b.WriteString(string(runes[:maxTotalRunes-300]))
			b.WriteString("\n...\n")
			b.WriteString(string(runes[len(runes)-300:]))
		} else {
			b.WriteString(chapters[0].Content)
		}
		return b.String()
	}
	perChap := maxTotalRunes / max(1, len(chapters))
	if perChap < 220 {
		perChap = 220
	}
	for i, ch := range chapters {
		if len([]rune(b.String())) >= maxTotalRunes {
			b.WriteString(fmt.Sprintf("\n（其余共 %d 章已节选前文代表段落）\n", len(chapters)))
			break
		}
		b.WriteString(fmt.Sprintf("## %d. %s", i+1, strings.TrimSpace(ch.Title)))
		if strings.TrimSpace(ch.GroupName) != "" {
			b.WriteString(" [" + strings.TrimSpace(ch.GroupName) + "]")
		}
		b.WriteString("\n")
		runes := []rune(strings.TrimSpace(ch.Content))
		if len(runes) > perChap {
			b.WriteString(string(runes[:perChap]))
			b.WriteString("...\n\n")
		} else {
			b.WriteString(string(runes))
			b.WriteString("\n\n")
		}
	}
	return b.String()
}

func parseStudyTimeAIResponse(raw string, minMinutes int) (int, string) {
	cleaned := strings.TrimSpace(raw)
	if idx := strings.Index(cleaned, "{"); idx >= 0 {
		if end := strings.LastIndex(cleaned, "}"); end > idx {
			cleaned = cleaned[idx : end+1]
		}
	}
	var parsed struct {
		StudyMinutes int    `json:"study_minutes"`
		Difficulty   string `json:"difficulty"`
		Basis        string `json:"basis"`
	}
	if err := json.Unmarshal([]byte(cleaned), &parsed); err == nil && parsed.StudyMinutes > 0 {
		mins := parsed.StudyMinutes
		if mins < minMinutes {
			mins = minMinutes
		}
		if mins > 10000 {
			mins = 10000
		}
		diff := strings.TrimSpace(parsed.Difficulty)
		basis := strings.TrimSpace(parsed.Basis)
		note := basis
		if diff != "" && basis != "" {
			note = fmt.Sprintf("[%s] %s", diff, basis)
		} else if diff != "" {
			note = fmt.Sprintf("[%s]", diff)
		}
		return mins, note
	}
	return minMinutes, "按文档篇幅与概念密度综合评估"
}

func (s *Server) handleEstimateStudyTime(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	isReg := uid != "" && !strings.HasPrefix(uid, "client_")
	if s.cfg.Snapshot().CloudMode && !isReg && r.Header.Get("X-Client-ID") == "" {
		writeErr(w, 401, auth.ErrUnauthorized.Error())
		return
	}

	var body struct {
		TargetType     string `json:"target_type"`
		TargetID       string `json:"target_id"`
		Storage        string `json:"storage"`
		Title          string `json:"title"`
		Content        string `json:"content"`
		WordsPerMinute int    `json:"words_per_minute"`
		Chapters       []struct {
			Title     string `json:"title"`
			GroupName string `json:"group_name"`
			Content   string `json:"content"`
		} `json:"chapters"`
		Force bool `json:"force"`
		LLM *struct {
			ProfileID     string `json:"profile_id"`
			Provider      string `json:"provider"`
			BaseURL       string `json:"base_url"`
			APIKey        string `json:"api_key"`
			Model         string `json:"model"`
			ThinkingLevel string `json:"thinking_level"`
		} `json:"llm"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 16<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}

	targetType := strings.ToLower(strings.TrimSpace(body.TargetType))
	targetID := strings.TrimSpace(body.TargetID)
	if (targetType != "doc" && targetType != "book") || targetID == "" {
		writeErr(w, 400, "target_type 与 target_id 无效")
		return
	}

	if isReg && !body.Force {
		if existing, err := s.getReadingInsightRow(uid, targetType, targetID); err == nil && existing.StudyMinutes > 0 {
			writeJSON(w, 200, map[string]any{"ok": true, "cached": true, "item": existing})
			return
		}
	}

	type chapText struct {
		Title     string
		GroupName string
		Content   string
	}
	title := strings.TrimSpace(body.Title)
	var chapters []chapText
	totalWords := 0

	if strings.TrimSpace(body.Storage) == "cloud" && isReg && s.kbMgr != nil {
		archPol := s.authSvc.ResolveUserArchivePolicy(uid)
		if targetType == "doc" {
			doc, err := s.kbMgr.GetDocForWithPolicy(uid, targetID, archPol.AllowReadEdit)
			if err != nil {
				writeKBError(w, 404, err)
				return
			}
			if title == "" {
				title = doc.Title
			}
			chapters = append(chapters, chapText{Title: doc.Title, Content: doc.Content})
			totalWords += CountReadableWords(doc.Content)
		} else {
			book, docs, err := s.kbMgr.GetBookDocsOrderedWithPolicy(uid, targetID, archPol.AllowReadEdit)
			if err != nil {
				writeKBError(w, 404, err)
				return
			}
			if title == "" {
				title = book.Title
			}
			for _, d := range docs {
				chapters = append(chapters, chapText{Title: d.Title, GroupName: d.GroupName, Content: d.Content})
				totalWords += CountReadableWords(d.Content)
			}
		}
	} else {
		if targetType == "doc" {
			chapters = append(chapters, chapText{Title: title, Content: body.Content})
			totalWords += CountReadableWords(body.Content)
		} else {
			for _, ch := range body.Chapters {
				chapters = append(chapters, chapText{Title: ch.Title, GroupName: ch.GroupName, Content: ch.Content})
				totalWords += CountReadableWords(ch.Content)
			}
		}
	}

	if len(chapters) == 0 {
		writeErr(w, 400, "暂无正文内容可用于评估学习时间")
		return
	}

	estMinutes := EstimateReadingMinutesWithWPM(totalWords, body.WordsPerMinute)
	var ovProfile, ovP, ovB, ovK, ovM, ovThink string
	if body.LLM != nil {
		ovProfile = body.LLM.ProfileID
		ovP = body.LLM.Provider
		ovB = body.LLM.BaseURL
		ovK = body.LLM.APIKey
		ovM = body.LLM.Model
		ovThink = body.LLM.ThinkingLevel
	}
	eff := s.resolveLLMWithFields(uid, ovProfile, ovP, ovB, ovK, ovM, ovThink)
	if strings.TrimSpace(eff.APIKey) == "" && !strings.EqualFold(eff.Provider, "ollama") {
		writeErr(w, 400, "请先在「设置 → 模型配置」中配置 AI 模型 API Key 后再评估学习时间")
		return
	}

	excerpt := buildExcerptForSummary(title, func() []struct {
		Title     string
		GroupName string
		Content   string
	} {
		out := make([]struct {
			Title     string
			GroupName string
			Content   string
		}, len(chapters))
		for i, c := range chapters {
			out[i] = struct {
				Title     string
				GroupName string
				Content   string
			}{Title: c.Title, GroupName: c.GroupName, Content: c.Content}
		}
		return out
	}())

	kindLabel := "文档"
	if targetType == "book" {
		kindLabel = "书籍"
	}
	prompt := fmt.Sprintf(`请分析以下 Logos %s《%s》（总阅读量 %d 字，章节数 %d，纯浏览时间估计约 %d 分钟），结合内容专业难度、公式/推导/代码密度、图表阅读及理解消化吸收需求，判断完整「学完并掌握」这部分内容所需的学习时间（单位：分钟，通常 >= 纯阅读时间）。
请严格只输出一行合法 JSON（不要 Markdown 代码块，不要多余解释）：
{"study_minutes": <整数>, "difficulty": "<基础|中等|进阶|高阶>", "basis": "<一句话简述评估依据>"}

内容节选如下：
%s`, kindLabel, title, totalWords, len(chapters), estMinutes, excerpt)

	runJSONWithKeepalive(w, r, func() (map[string]any, error) {
		httpClient := &http.Client{Timeout: 90 * time.Second}
		_, rawResp, err := tools.DoLLMChatJSON(r.Context(), httpClient, eff.BaseURL, eff.APIKey, eff.ThinkingLevel, 512<<10, map[string]any{
			"model":       eff.Model,
			"temperature": 0.2,
			"messages": []map[string]string{
				{"role": "system", "content": "你是知明 Logos 学习规划助手，负责根据教材/笔记的深度、公式与代码复杂度科学评估完整学习掌握所需时长，只输出标准 JSON。"},
				{"role": "user", "content": prompt},
			},
		})
		if err != nil {
			return nil, fmt.Errorf("AI 学习时间评估失败：%w", err)
		}
		var oai struct {
			Choices []struct {
				Message struct {
					Content string `json:"content"`
				} `json:"message"`
			} `json:"choices"`
		}
		if err := json.Unmarshal(rawResp, &oai); err != nil || len(oai.Choices) == 0 {
			return nil, fmt.Errorf("AI 返回格式异常，无法解析学习时间")
		}
		studyMinutes, studyNote := parseStudyTimeAIResponse(oai.Choices[0].Message.Content, estMinutes)
		now := time.Now().UTC().Format(time.RFC3339)

		if isReg {
			store := s.authSvc.Store()
			if _, dbErr := store.DB.Exec(`
				INSERT INTO reading_insights (
					user_id, target_type, target_id, summary_words, summary_est_minutes,
					study_minutes, study_note, study_generated_at, updated_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
				ON CONFLICT(user_id, target_type, target_id) DO UPDATE SET
					summary_words = excluded.summary_words,
					summary_est_minutes = excluded.summary_est_minutes,
					study_minutes = excluded.study_minutes,
					study_note = excluded.study_note,
					study_generated_at = excluded.study_generated_at,
					updated_at = excluded.updated_at
			`, uid, targetType, targetID, totalWords, estMinutes, studyMinutes, studyNote, now, now); dbErr != nil {
				return nil, dbErr
			}
			if row, rErr := s.getReadingInsightRow(uid, targetType, targetID); rErr == nil {
				return map[string]any{"ok": true, "cached": false, "item": row}, nil
			}
		}
		return map[string]any{
			"ok":     true,
			"cached": false,
			"item": readingInsightDTO{
				TargetType:        targetType,
				TargetID:          targetID,
				SummaryWords:      totalWords,
				SummaryEstMinutes: estMinutes,
				StudyMinutes:      studyMinutes,
				StudyNote:         studyNote,
				StudyGeneratedAt:  now,
				UpdatedAt:         now,
			},
		}, nil
	})
}

func (s *Server) handleDictionaryLookup(w http.ResponseWriter, r *http.Request) {
	regUID := auth.UserIDFromContext(r.Context())
	var in tools.DictionaryLookupInput
	if r.Method == http.MethodGet {
		in.Word = strings.TrimSpace(r.URL.Query().Get("word"))
		in.Mode = strings.TrimSpace(r.URL.Query().Get("mode"))
		in.Refresh = r.URL.Query().Get("refresh") == "1" || strings.EqualFold(r.URL.Query().Get("refresh"), "true")
	} else {
		if err := json.NewDecoder(io.LimitReader(r.Body, 512<<10)).Decode(&in); err != nil {
			writeErr(w, 400, "参数解析失败: "+err.Error())
			return
		}
	}

	var eff auth.ResolvedLLM
	if in.LLM != nil {
		eff = s.resolveLLMWithFields(regUID, in.LLM.ProfileID, in.LLM.Provider, in.LLM.BaseURL, in.LLM.APIKey, in.LLM.Model, in.LLM.ThinkingLevel)
	} else if regUID != "" {
		eff = s.resolveLLMWithFields(regUID, "", "", "", "", "", "")
	}
	if in.BaseURL == "" {
		in.BaseURL = eff.BaseURL
	}
	if in.APIKey == "" {
		in.APIKey = eff.APIKey
	}
	if in.Model == "" {
		in.Model = eff.Model
	}
	if in.ThinkingLevel == "" {
		in.ThinkingLevel = eff.ThinkingLevel
	}

	res, err := tools.LookupOxfordCollinsDictionary(r.Context(), in)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "result": res})
}
