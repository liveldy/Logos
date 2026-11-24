package tools

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"time"

	"logos-server/internal/auth"
	"logos-server/internal/config"
)

type QuizTool struct {
	cfg    *config.Config
	client *http.Client
}

func NewQuizTool(cfg *config.Config) *QuizTool {
	return &QuizTool{
		cfg:    cfg,
		client: &http.Client{Timeout: 60 * time.Second},
	}
}

func (t *QuizTool) ID() string   { return "quiz_engine" }
func (t *QuizTool) Name() string { return "Markdown Quiz & AI Essay Grading Tool" }
func (t *QuizTool) ZhName() string {
	return "测验工具 (Markdown 试题 / AI 论述批改)"
}
func (t *QuizTool) Category() string { return "quiz" }
func (t *QuizTool) Description() string {
	return "Markdown 测验引擎：支持将 Markdown+LaTeX 文本解析为交互测验（单选 [单选]、多选 [多选]、判断 [判断]、填空 [填空]、论述 [论述]），并在提交作答后核对答案、展示参考解析；对论述题调用 AI 实时对比标准答案与解析进行评分与点评。"
}

func (t *QuizTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"mode": map[string]any{
				"type":        "string",
				"enum":        []string{"parse", "grade"},
				"default":     "parse",
				"description": "parse=解析 Markdown 试题结构; grade=核对答案、展示解析并对论述题由 AI 实时对比解析批改",
			},
			"markdown_content": map[string]any{
				"type":        "string",
				"description": "Markdown + LaTeX 试题原文（支持 ## 1. [单选]/[多选]/[填空]/[论述] 格式及 > 答案: / > 解析:）",
			},
			"answers": map[string]any{
				"type":        "object",
				"description": "学生作答映射，键为题号（如 \"1\", \"2\"）或题目 id，值为作答内容",
			},
			"llm": map[string]any{
				"type": "object",
				"properties": map[string]any{
					"base_url": map[string]any{"type": "string"},
					"api_key":  map[string]any{"type": "string"},
					"model":    map[string]any{"type": "string"},
				},
			},
		},
	}
}

type QuizOption struct {
	Key  string `json:"key"`
	Text string `json:"text"`
}

type QuizQuestion struct {
	ID          string       `json:"id"`
	Index       int          `json:"index"`
	Type        string       `json:"type"` // single | multiple | judge | blank | essay
	TypeLabel   string       `json:"type_label"`
	Prompt      string       `json:"prompt"`
	Options     []QuizOption `json:"options"`
	Answer      string       `json:"answer"`
	Explanation string       `json:"explanation"`
	Points      float64      `json:"points"`
}

type QuizGradeItem struct {
	ID          string  `json:"id"`
	Index       int     `json:"index"`
	Type        string  `json:"type"`
	UserAnswer  string  `json:"user_answer"`
	RefAnswer   string  `json:"ref_answer"`
	Explanation string  `json:"explanation"`
	Score       float64 `json:"score"`
	MaxScore    float64 `json:"max_score"`
	Verdict     string  `json:"verdict"` // correct | partial | wrong
	AIFeedback  string  `json:"ai_feedback,omitempty"`
}

type quizParams struct {
	Mode            string            `json:"mode"`
	MarkdownContent string            `json:"markdown_content"`
	Answers         map[string]string `json:"answers"`
	LLM             *struct {
		BaseURL string `json:"base_url"`
		APIKey  string `json:"api_key"`
		Model   string `json:"model"`
	} `json:"llm"`
}

func (t *QuizTool) Execute(ctx context.Context, caller string, raw json.RawMessage) (*Result, error) {
	var p quizParams
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, fmt.Errorf("invalid quiz parameters: %w", err)
	}
	mode := strings.ToLower(strings.TrimSpace(p.Mode))
	if mode == "" {
		mode = "parse"
	}
	if strings.TrimSpace(p.MarkdownContent) == "" {
		return nil, fmt.Errorf("markdown_content 不能为空")
	}

	title, questions := ParseMarkdownQuiz(p.MarkdownContent)
	if len(questions) == 0 {
		return nil, fmt.Errorf("未能从 Markdown 文本中解析出试题，请使用如 `## 1. [单选] 题干` 格式")
	}

	if mode == "parse" {
		return &Result{
			OK:              true,
			Summary:         fmt.Sprintf("已解析测验《%s》，共 %d 道试题", title, len(questions)),
			MarkdownSnippet: p.MarkdownContent,
			Data: map[string]any{
				"title":     title,
				"questions": questions,
			},
		}, nil
	}

	// Grade all questions
	snap := t.cfg.Snapshot()
	if ctxLLM, ok := auth.ResolvedLLMFromContext(ctx); ok {
		if ctxLLM.BaseURL != "" {
			snap.LLMBaseURL = ctxLLM.BaseURL
		}
		if ctxLLM.APIKey != "" {
			snap.LLMAPIKey = ctxLLM.APIKey
		}
		if ctxLLM.Model != "" {
			snap.LLMModel = ctxLLM.Model
		}
	}
	if p.LLM != nil {
		if u := strings.TrimRight(strings.TrimSpace(p.LLM.BaseURL), "/"); u != "" {
			snap.LLMBaseURL = u
		}
		if k := strings.TrimSpace(p.LLM.APIKey); k != "" && !strings.Contains(k, "****") {
			snap.LLMAPIKey = k
		}
		if m := strings.TrimSpace(p.LLM.Model); m != "" {
			snap.LLMModel = m
		}
	}

	var totalScore, maxScore float64
	results := make([]QuizGradeItem, 0, len(questions))

	for _, q := range questions {
		userAns := strings.TrimSpace(p.Answers[q.ID])
		if userAns == "" {
			userAns = strings.TrimSpace(p.Answers[fmt.Sprintf("%d", q.Index)])
		}
		maxScore += q.Points

		item := QuizGradeItem{
			ID:          q.ID,
			Index:       q.Index,
			Type:        q.Type,
			UserAnswer:  userAns,
			RefAnswer:   q.Answer,
			Explanation: q.Explanation,
			MaxScore:    q.Points,
		}

		switch q.Type {
		case "single", "judge":
			uNorm := normalizeChoiceKey(userAns)
			rNorm := normalizeChoiceKey(q.Answer)
			if uNorm != "" && uNorm == rNorm {
				item.Score = q.Points
				item.Verdict = "correct"
			} else {
				item.Verdict = "wrong"
			}
		case "multiple":
			uSet := normalizeMultiKeys(userAns)
			rSet := normalizeMultiKeys(q.Answer)
			if len(uSet) > 0 && uSet == rSet {
				item.Score = q.Points
				item.Verdict = "correct"
			} else if len(uSet) > 0 && subsetMatchCount(uSet, rSet) > 0 && onlySubset(uSet, rSet) {
				item.Score = q.Points * 0.5
				item.Verdict = "partial"
			} else {
				item.Verdict = "wrong"
			}
		case "blank":
			if matchBlankAnswer(userAns, q.Answer) {
				item.Score = q.Points
				item.Verdict = "correct"
			} else {
				item.Verdict = "wrong"
			}
		case "essay":
			score, verdict, feedback := t.gradeEssayWithAI(ctx, &snap, q, userAns)
			item.Score = score
			item.Verdict = verdict
			item.AIFeedback = feedback
		}

		totalScore += item.Score
		results = append(results, item)
	}

	overallEval := t.generateOverallEvaluation(ctx, &snap, title, totalScore, maxScore, results)

	return &Result{
		OK:      true,
		Summary: fmt.Sprintf("批改完成：得分 %.1f / %.1f（共 %d 题）", totalScore, maxScore, len(results)),
		Data: map[string]any{
			"title":              title,
			"total_score":        totalScore,
			"max_score":          maxScore,
			"items":              results,
			"overall_evaluation": overallEval,
		},
	}, nil
}

var (
	reQuizHeading = regexp.MustCompile(`^(?:#{1,4}\s*)?(?:第?\s*(\d+)\s*[题\.、\)]|(\d+)\s*[\.、\)])\s*(?:\[([^\]]+)\]|【([^】]+)】)?\s*(.*)$`)
	reQuizTypeTag = regexp.MustCompile(`^(?:\[([^\]]+)\]|【([^】]+)】)\s*(.*)$`)
	reQuizOpt     = regexp.MustCompile(`^(?:[-*+]\s*)?([A-H])[\.、\):]\s*(.+)$`)
	reQuizAns     = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:参考)?答案(?:\*\*)?\s*[:：]\s*(.+)$`)
	reQuizExp     = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:详细)?解析(?:\*\*)?\s*[:：]\s*(.+)$`)
)

func ParseMarkdownQuiz(md string) (string, []QuizQuestion) {
	title := "Markdown 测验"
	lines := strings.Split(strings.ReplaceAll(md, "\r\n", "\n"), "\n")

	var questions []QuizQuestion
	var cur *QuizQuestion
	section := "prompt" // prompt | ans | exp
	inCode := false

	flush := func() {
		if cur == nil {
			return
		}
		cur.Prompt = strings.TrimSpace(cur.Prompt)
		cur.Answer = strings.TrimSpace(cur.Answer)
		cur.Explanation = strings.TrimSpace(cur.Explanation)
		if cur.Type == "" {
			cur.Type = inferQuestionType(*cur)
		}
		cur.TypeLabel = typeLabel(cur.Type)
		if cur.Points <= 0 {
			if cur.Type == "essay" {
				cur.Points = 20
			} else {
				cur.Points = 10
			}
		}
		questions = append(questions, *cur)
		cur = nil
	}

	for _, rawLine := range lines {
		trim := strings.TrimSpace(rawLine)
		if strings.HasPrefix(trim, "```") {
			inCode = !inCode
			if cur != nil {
				appendSection(cur, section, rawLine)
			}
			continue
		}
		if inCode {
			if cur != nil {
				appendSection(cur, section, rawLine)
			}
			continue
		}

		if cur == nil && strings.HasPrefix(trim, "# ") {
			title = strings.TrimSpace(strings.TrimPrefix(trim, "# "))
			continue
		}

		if m := reQuizHeading.FindStringSubmatch(trim); len(m) == 6 {
			// Verify it's a numbered question heading (either started with # or ends with ?/type/etc.)
			numStr := m[1]
			if numStr == "" {
				numStr = m[2]
			}
			tag := m[3]
			if tag == "" {
				tag = m[4]
			}
			body := m[5]
			if tag == "" {
				if tm := reQuizTypeTag.FindStringSubmatch(body); len(tm) == 4 {
					tag = tm[1]
					if tag == "" {
						tag = tm[2]
					}
					body = tm[3]
				}
			}
			isHeading := strings.HasPrefix(trim, "#") || tag != "" || strings.HasPrefix(trim, "第")
			if isHeading {
				flush()
				idx := len(questions) + 1
				fmt.Sscanf(numStr, "%d", &idx)
				cur = &QuizQuestion{
					ID:     fmt.Sprintf("q%d", len(questions)+1),
					Index:  idx,
					Type:   normalizeQuizType(tag),
					Prompt: body,
				}
				section = "prompt"
				continue
			}
		}

		if cur == nil {
			continue
		}

		if m := reQuizAns.FindStringSubmatch(trim); len(m) == 2 {
			cur.Answer = m[1]
			section = "ans"
			continue
		}
		if m := reQuizExp.FindStringSubmatch(trim); len(m) == 2 {
			cur.Explanation = m[1]
			section = "exp"
			continue
		}
		if section == "prompt" {
			if m := reQuizOpt.FindStringSubmatch(trim); len(m) == 3 {
				cur.Options = append(cur.Options, QuizOption{Key: strings.ToUpper(m[1]), Text: strings.TrimSpace(m[2])})
				continue
			}
		}

		if trim == "" {
			if section == "prompt" && cur.Prompt != "" {
				cur.Prompt += "\n"
			}
			continue
		}
		cleanLine := strings.TrimPrefix(rawLine, "> ")
		cleanLine = strings.TrimPrefix(cleanLine, ">")
		appendSection(cur, section, cleanLine)
	}
	flush()
	return title, questions
}

func appendSection(q *QuizQuestion, section, line string) {
	switch section {
	case "prompt":
		if q.Prompt != "" {
			q.Prompt += "\n"
		}
		q.Prompt += line
	case "ans":
		if q.Answer != "" {
			q.Answer += "\n"
		}
		q.Answer += strings.TrimSpace(line)
	case "exp":
		if q.Explanation != "" {
			q.Explanation += "\n"
		}
		q.Explanation += line
	}
}

func normalizeQuizType(tag string) string {
	t := strings.ToLower(strings.TrimSpace(tag))
	switch {
	case strings.Contains(t, "单选") || t == "single" || t == "choice":
		return "single"
	case strings.Contains(t, "多选") || t == "multiple" || t == "multi":
		return "multiple"
	case strings.Contains(t, "判断") || t == "judge" || t == "bool":
		return "judge"
	case strings.Contains(t, "填空") || t == "blank" || t == "fill":
		return "blank"
	case strings.Contains(t, "论述") || strings.Contains(t, "简答") || strings.Contains(t, "计算") || t == "essay":
		return "essay"
	default:
		return ""
	}
}

func inferQuestionType(q QuizQuestion) string {
	if len(q.Options) > 0 {
		if len(normalizeMultiKeys(q.Answer)) > 1 {
			return "multiple"
		}
		return "single"
	}
	if strings.Contains(q.Prompt, "___") || (q.Answer != "" && len([]rune(q.Answer)) < 60 && !strings.Contains(q.Answer, "\n")) {
		return "blank"
	}
	return "essay"
}

func typeLabel(t string) string {
	switch t {
	case "single":
		return "单选题"
	case "multiple":
		return "多选题"
	case "judge":
		return "判断题"
	case "blank":
		return "填空题"
	default:
		return "论述题"
	}
}

func normalizeChoiceKey(s string) string {
	s = strings.ToUpper(strings.TrimSpace(s))
	if s == "对" || s == "正确" || s == "TRUE" || s == "T" || s == "√" {
		return "A"
	}
	if s == "错" || s == "错误" || s == "FALSE" || s == "F" || s == "×" {
		return "B"
	}
	for _, ch := range s {
		if ch >= 'A' && ch <= 'H' {
			return string(ch)
		}
	}
	return s
}

func normalizeMultiKeys(s string) string {
	seen := map[rune]bool{}
	var keys []string
	for _, ch := range strings.ToUpper(s) {
		if ch >= 'A' && ch <= 'H' && !seen[ch] {
			seen[ch] = true
			keys = append(keys, string(ch))
		}
	}
	sort.Strings(keys)
	return strings.Join(keys, ",")
}

func onlySubset(userCSV, refCSV string) bool {
	ref := map[string]bool{}
	for _, k := range strings.Split(refCSV, ",") {
		ref[k] = true
	}
	for _, k := range strings.Split(userCSV, ",") {
		if k != "" && !ref[k] {
			return false
		}
	}
	return true
}

func subsetMatchCount(userCSV, refCSV string) int {
	ref := map[string]bool{}
	for _, k := range strings.Split(refCSV, ",") {
		ref[k] = true
	}
	n := 0
	for _, k := range strings.Split(userCSV, ",") {
		if ref[k] {
			n++
		}
	}
	return n
}

func normalizeMathAnswer(s string) string {
	s = strings.TrimSpace(s)
	s = strings.Trim(s, "$")
	s = strings.ReplaceAll(s, " ", "")
	s = strings.ReplaceAll(s, "\\mathrm{", "{")
	s = strings.ToLower(s)
	return s
}

func matchBlankAnswer(userAns, refAns string) bool {
	uNorm := normalizeMathAnswer(userAns)
	if uNorm == "" {
		return false
	}
	for _, variant := range strings.Split(refAns, "|") {
		if normalizeMathAnswer(variant) == uNorm {
			return true
		}
	}
	return false
}

func (t *QuizTool) gradeEssayWithAI(ctx context.Context, snap *config.Config, q QuizQuestion, userAns string) (float64, string, string) {
	if strings.TrimSpace(userAns) == "" {
		return 0, "wrong", "未填写论述内容。"
	}
	canCallAI := snap.LLMAPIKey != "" || strings.Contains(snap.LLMBaseURL, "127.0.0.1") || strings.Contains(snap.LLMBaseURL, "localhost")
	if canCallAI && snap.LLMBaseURL != "" {
		prompt := fmt.Sprintf(`你是一位严谨的理工科学术阅卷助手。请严格对照【参考答案】与【评分解析】实时批改【用户作答】，并输出 JSON（不要 Markdown 代码块外壳）：
{"score": 数字(0到%.0f), "verdict": "correct"|"partial"|"wrong", "feedback": "简洁指出得分点、遗漏点及改进建议"}

【题目】：%s
【参考答案】：%s
【评分解析】：%s
【用户作答】：%s`, q.Points, q.Prompt, q.Answer, q.Explanation, userAns)

		body, _ := json.Marshal(map[string]any{
			"model":       snap.LLMModel,
			"temperature": 0.1,
			"messages": []map[string]string{
				{"role": "user", "content": prompt},
			},
		})
		endpoint := strings.TrimRight(snap.LLMBaseURL, "/") + "/chat/completions"
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
		if err == nil {
			req.Header.Set("Content-Type", "application/json")
			if snap.LLMAPIKey != "" {
				req.Header.Set("Authorization", "Bearer "+snap.LLMAPIKey)
			}
			if resp, rErr := t.client.Do(req); rErr == nil {
				defer resp.Body.Close()
				if resp.StatusCode < 400 {
					rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 65536))
					var oai struct {
						Choices []struct {
							Message struct {
								Content string `json:"content"`
							} `json:"message"`
						} `json:"choices"`
					}
					if json.Unmarshal(rawResp, &oai) == nil && len(oai.Choices) > 0 {
						txt := strings.TrimSpace(oai.Choices[0].Message.Content)
						if idx := strings.Index(txt, "{"); idx >= 0 {
							if end := strings.LastIndex(txt, "}"); end > idx {
								txt = txt[idx : end+1]
							}
						}
						var parsed struct {
							Score    float64 `json:"score"`
							Verdict  string  `json:"verdict"`
							Feedback string  `json:"feedback"`
						}
						if json.Unmarshal([]byte(txt), &parsed) == nil && parsed.Feedback != "" {
							if parsed.Score < 0 {
								parsed.Score = 0
							}
							if parsed.Score > q.Points {
								parsed.Score = q.Points
							}
							v := parsed.Verdict
							if v != "correct" && v != "partial" && v != "wrong" {
								if parsed.Score >= q.Points*0.8 {
									v = "correct"
								} else if parsed.Score > 0 {
									v = "partial"
								} else {
									v = "wrong"
								}
							}
							return parsed.Score, v, parsed.Feedback
						}
					}
				}
			}
		}
	}

	// Offline keyword/token overlap fallback when AI key is unavailable
	refText := q.Answer + " " + q.Explanation
	uLow := strings.ToLower(userAns)
	hits := 0
	total := 0
	for _, tk := range regexp.MustCompile(`[\p{Han}]{2,4}|[A-Za-z0-9_]{2,}`).FindAllString(refText, 24) {
		total++
		if strings.Contains(uLow, strings.ToLower(tk)) {
			hits++
		}
	}
	ratio := 0.0
	if total > 0 {
		ratio = float64(hits) / float64(total)
	}
	score := float64(int(ratio*q.Points+0.5))
	verdict := "partial"
	if ratio >= 0.65 {
		verdict = "correct"
		score = q.Points
	} else if ratio < 0.2 {
		verdict = "wrong"
	}
	return score, verdict, fmt.Sprintf("（离线关键词对照：命中约 %d/%d 个要点，配置 AI 模型 Key 后可启用实时逐句对比解析批改）", hits, total)
}

func (t *QuizTool) generateOverallEvaluation(ctx context.Context, snap *config.Config, title string, totalScore, maxScore float64, items []QuizGradeItem) string {
	pct := 0.0
	if maxScore > 0 {
		pct = (totalScore / maxScore) * 100
	}
	canCallAI := snap.LLMAPIKey != "" || strings.Contains(snap.LLMBaseURL, "127.0.0.1") || strings.Contains(snap.LLMBaseURL, "localhost")
	if canCallAI && snap.LLMBaseURL != "" {
		var sb strings.Builder
		sb.WriteString(fmt.Sprintf("试卷：《%s》，总分：%.1f / %.1f（%.1f%%）。\n逐题结果：\n", title, totalScore, maxScore, pct))
		for _, it := range items {
			sb.WriteString(fmt.Sprintf("- 第%d题 [%s] 得分 %.1f/%.1f (%s) | 学生作答：%s | 参考答案：%s\n",
				it.Index, it.Type, it.Score, it.MaxScore, it.Verdict, it.UserAnswer, it.RefAnswer))
		}
		prompt := "请作为教学导师，根据以下测验成绩与逐题作答情况，给出一段结构清晰、客观鼓励且具有针对性的中文【综合学习评价与后续复习建议】（约 120~240 字，不要输出 JSON，直接输出 Markdown 段落或要点）：\n\n" + sb.String()
		body, _ := json.Marshal(map[string]any{
			"model":       snap.LLMModel,
			"temperature": 0.3,
			"messages": []map[string]string{
				{"role": "user", "content": prompt},
			},
		})
		endpoint := strings.TrimRight(snap.LLMBaseURL, "/") + "/chat/completions"
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
		if err == nil {
			req.Header.Set("Content-Type", "application/json")
			if snap.LLMAPIKey != "" {
				req.Header.Set("Authorization", "Bearer "+snap.LLMAPIKey)
			}
			if resp, rErr := t.client.Do(req); rErr == nil {
				defer resp.Body.Close()
				if resp.StatusCode < 400 {
					rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 65536))
					var oai struct {
						Choices []struct {
							Message struct {
								Content string `json:"content"`
							} `json:"message"`
						} `json:"choices"`
					}
					if json.Unmarshal(rawResp, &oai) == nil && len(oai.Choices) > 0 {
						if txt := strings.TrimSpace(oai.Choices[0].Message.Content); txt != "" {
							return txt
						}
					}
				}
			}
		}
	}

	correctCnt, partialCnt, wrongCnt := 0, 0, 0
	var weakNums []string
	for _, it := range items {
		switch it.Verdict {
		case "correct":
			correctCnt++
		case "partial":
			partialCnt++
			weakNums = append(weakNums, fmt.Sprintf("第%d题", it.Index))
		default:
			wrongCnt++
			weakNums = append(weakNums, fmt.Sprintf("第%d题", it.Index))
		}
	}
	eval := fmt.Sprintf("本次测验共 %d 题，综合得分 **%.1f / %.1f**（正确率 **%.1f%%**；全对 %d 题，部分得分 %d 题，待巩固 %d 题）。",
		len(items), totalScore, maxScore, pct, correctCnt, partialCnt, wrongCnt)
	if len(weakNums) > 0 {
		eval += fmt.Sprintf("建议重点复盘 **%s** 的公式推导与核心概念解析。", strings.Join(weakNums, "、"))
	} else {
		eval += "全部题目表现优秀，知识掌握扎实，可进一步拓展综合应用题。"
	}
	return eval
}
