package tools

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"regexp"
	"sort"
	"strconv"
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
	return "Markdown 测验引擎：支持单选 [单选]、多选 [多选]、判断 [判断]、填空 [填空]、论述 [论述]、连线 [连线]（支持多对多/非1对1）、M选N [M选N]（N个空位从M个待选池选择）、排序 [排序] 八大题型，支持自定义题分与总分调配、全页测验与分题实时批改，并对论述题调用 AI 实时批改。"
}

func (t *QuizTool) ParametersSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"mode": map[string]any{
				"type":        "string",
				"enum":        []string{"parse", "grade", "grade_one"},
				"default":     "parse",
				"description": "parse=解析 Markdown 试题结构; grade=整卷批改与AI总评; grade_one=分题测验单题实时批改",
			},
			"markdown_content": map[string]any{
				"type":        "string",
				"description": "Markdown + LaTeX 试题原文（支持 > 总分: XX、> 判断标志: √/× 与 ## 1. [题型 · XX分] 题干 格式）",
			},
			"question_id": map[string]any{
				"type":        "string",
				"description": "当 mode=grade_one 时指定待批改的题目 id 或题号",
			},
			"answers": map[string]any{
				"type":        "object",
				"description": "学生作答映射，键为题目 id 或题号（如 \"q1\" 或 \"1\"），值为作答文本或 JSON 串",
			},
			"judge_true_label": map[string]any{
				"type":        "string",
				"description": "可选：判断题自定义“真/正确”标志（如 √、T、Y、对、True 等）",
			},
			"judge_false_label": map[string]any{
				"type":        "string",
				"description": "可选：判断题自定义“假/错误”标志（如 ×、F、N、错、False 等）",
			},
			"total_points": map[string]any{
				"type":        "number",
				"description": "可选：目标试卷总分，未单独覆盖分值的题目将按比例或默认权重调整",
			},
			"point_overrides": map[string]any{
				"type":        "object",
				"description": "可选：逐题分值覆盖映射，键为题目 id 或题号，值为分值",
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

type QuizMatchItem struct {
	Key  string `json:"key"`
	Text string `json:"text"`
}

type QuizQuestion struct {
	ID              string          `json:"id"`
	Index           int             `json:"index"`
	Type            string          `json:"type"` // single | multiple | judge | blank | essay | matching | m_choose_n | ordering
	TypeLabel       string          `json:"type_label"`
	Prompt          string          `json:"prompt"`
	Options         []QuizOption    `json:"options"`
	LeftItems       []QuizMatchItem `json:"left_items,omitempty"`
	RightItems      []QuizMatchItem `json:"right_items,omitempty"`
	SlotCount       int             `json:"slot_count,omitempty"`
	Slots           []string        `json:"slots,omitempty"`
	JudgeTrueLabel  string          `json:"judge_true_label,omitempty"`
	JudgeFalseLabel string          `json:"judge_false_label,omitempty"`
	Answer          string          `json:"answer"`
	Explanation     string          `json:"explanation"`
	Points          float64         `json:"points"`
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
	Mode            string             `json:"mode"`
	MarkdownContent string             `json:"markdown_content"`
	QuestionID      string             `json:"question_id"`
	Answers         map[string]string  `json:"answers"`
	JudgeTrueLabel  string             `json:"judge_true_label"`
	JudgeFalseLabel string             `json:"judge_false_label"`
	TotalPoints     float64            `json:"total_points"`
	PointOverrides  map[string]float64 `json:"point_overrides"`
	LLM             *struct {
		BaseURL string `json:"base_url"`
		APIKey  string `json:"api_key"`
		Model   string `json:"model"`
	} `json:"llm"`
}

func (t *QuizTool) resolveLLMSnap(ctx context.Context, p *quizParams) config.Config {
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
	if p != nil && p.LLM != nil {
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
	return snap
}

func applyQuestionPointOverrides(questions []QuizQuestion, overrides map[string]float64, targetTotal float64) float64 {
	if len(overrides) > 0 {
		for i := range questions {
			q := &questions[i]
			if v, ok := overrides[q.ID]; ok && v > 0 {
				q.Points = math.Round(v*10) / 10
			} else if v, ok := overrides[fmt.Sprintf("%d", q.Index)]; ok && v > 0 {
				q.Points = math.Round(v*10) / 10
			}
		}
	}
	var currentSum float64
	for _, q := range questions {
		currentSum += q.Points
	}
	if targetTotal > 0 && currentSum > 0 && math.Abs(currentSum-targetTotal) > 0.05 {
		ratio := targetTotal / currentSum
		running := 0.0
		for i := range questions {
			if i == len(questions)-1 {
				rem := math.Round((targetTotal-running)*10) / 10
				if rem > 0 {
					questions[i].Points = rem
				}
			} else {
				scaled := math.Round(questions[i].Points*ratio*10) / 10
				if scaled <= 0 {
					scaled = 0.5
				}
				questions[i].Points = scaled
				running += scaled
			}
		}
		currentSum = 0
		for _, q := range questions {
			currentSum += q.Points
		}
	}
	return math.Round(currentSum*10) / 10
}

func (t *QuizTool) gradeSingleQuestion(ctx context.Context, snap *config.Config, q QuizQuestion, userAns, customTrue, customFalse string) QuizGradeItem {
	tLabel := strings.TrimSpace(customTrue)
	if tLabel == "" {
		tLabel = q.JudgeTrueLabel
	}
	fLabel := strings.TrimSpace(customFalse)
	if fLabel == "" {
		fLabel = q.JudgeFalseLabel
	}
	refDisplay := q.Answer
	if q.Type == "judge" && tLabel != "" && fLabel != "" {
		if pol := normalizeJudgePolarity(q.Answer, tLabel, fLabel, q.Options); pol == "true" {
			refDisplay = tLabel
		} else if pol == "false" {
			refDisplay = fLabel
		}
	}
	item := QuizGradeItem{
		ID:          q.ID,
		Index:       q.Index,
		Type:        q.Type,
		UserAnswer:  userAns,
		RefAnswer:   refDisplay,
		Explanation: q.Explanation,
		MaxScore:    q.Points,
		Verdict:     "wrong",
	}

	switch q.Type {
	case "single":
		uNorm := normalizeChoiceKey(userAns)
		rNorm := normalizeChoiceKey(q.Answer)
		if uNorm != "" && uNorm == rNorm {
			item.Score = q.Points
			item.Verdict = "correct"
		}
	case "judge":
		uPol := normalizeJudgePolarity(userAns, tLabel, fLabel, q.Options)
		rPol := normalizeJudgePolarity(q.Answer, tLabel, fLabel, q.Options)
		if uPol != "" && rPol != "" {
			if uPol == rPol {
				item.Score = q.Points
				item.Verdict = "correct"
			}
		} else {
			uNorm := normalizeChoiceKey(userAns)
			rNorm := normalizeChoiceKey(q.Answer)
			if uNorm != "" && uNorm == rNorm {
				item.Score = q.Points
				item.Verdict = "correct"
			}
		}
	case "multiple":
		uSet := normalizeMultiKeys(userAns)
		rSet := normalizeMultiKeys(q.Answer)
		if len(uSet) > 0 && uSet == rSet {
			item.Score = q.Points
			item.Verdict = "correct"
		} else if len(uSet) > 0 && subsetMatchCount(uSet, rSet) > 0 && onlySubset(uSet, rSet) {
			item.Score = roundHalfScore(q.Points * 0.5)
			item.Verdict = "partial"
		}
	case "blank":
		if matchBlankAnswer(userAns, q.Answer) {
			item.Score = q.Points
			item.Verdict = "correct"
		}
	case "matching":
		item.Score, item.Verdict = gradeMatchingAnswer(userAns, q.Answer, q.LeftItems, q.Points)
	case "m_choose_n":
		item.Score, item.Verdict = gradeMChooseNAnswer(userAns, q.Answer, q.SlotCount, q.Points)
	case "ordering":
		item.Score, item.Verdict = gradeOrderingAnswer(userAns, q.Answer, q.Points)
	case "essay":
		score, verdict, feedback := t.gradeEssayWithAI(ctx, snap, q, userAns)
		item.Score = score
		item.Verdict = verdict
		item.AIFeedback = feedback
	}
	return item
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

	title, declaredTotal, defaultTrue, defaultFalse, questions := ParseMarkdownQuizFull(p.MarkdownContent)
	if len(questions) == 0 {
		return nil, fmt.Errorf("未能从 Markdown 文本中解析出试题，请使用如 `## 1. [单选] 题干` 格式")
	}

	customTrue := strings.TrimSpace(p.JudgeTrueLabel)
	customFalse := strings.TrimSpace(p.JudgeFalseLabel)
	if customTrue != "" && customFalse != "" {
		defaultTrue, defaultFalse = customTrue, customFalse
		for i := range questions {
			if questions[i].Type == "judge" {
				questions[i].JudgeTrueLabel = customTrue
				questions[i].JudgeFalseLabel = customFalse
				if len(questions[i].Options) == 0 || isAutoGeneratedJudgeOptions(questions[i].Options) {
					questions[i].Options = buildJudgeOptions(customTrue, customFalse)
				}
			}
		}
	}

	targetTotal := p.TotalPoints
	if targetTotal <= 0 && len(p.PointOverrides) == 0 && declaredTotal > 0 {
		targetTotal = declaredTotal
	}
	effectiveTotal := applyQuestionPointOverrides(questions, p.PointOverrides, targetTotal)

	if mode == "parse" {
		return &Result{
			OK:              true,
			Summary:         fmt.Sprintf("已解析测验《%s》，共 %d 道试题（总分 %.1f 分）", title, len(questions), effectiveTotal),
			MarkdownSnippet: p.MarkdownContent,
			Data: map[string]any{
				"title":             title,
				"total_points":      effectiveTotal,
				"judge_true_label":  defaultTrue,
				"judge_false_label": defaultFalse,
				"questions":         questions,
			},
		}, nil
	}

	snap := t.resolveLLMSnap(ctx, &p)

	if mode == "grade_one" {
		targetKey := strings.TrimSpace(p.QuestionID)
		var targetQ *QuizQuestion
		for i := range questions {
			if questions[i].ID == targetKey || fmt.Sprintf("%d", questions[i].Index) == targetKey {
				targetQ = &questions[i]
				break
			}
		}
		if targetQ == nil {
			return nil, fmt.Errorf("未找到指定题目: %s", targetKey)
		}
		userAns := strings.TrimSpace(p.Answers[targetQ.ID])
		if userAns == "" {
			userAns = strings.TrimSpace(p.Answers[fmt.Sprintf("%d", targetQ.Index)])
		}
		item := t.gradeSingleQuestion(ctx, &snap, *targetQ, userAns, customTrue, customFalse)
		return &Result{
			OK:      true,
			Summary: fmt.Sprintf("第 %d 题批改完成：得分 %.1f / %.1f", item.Index, item.Score, item.MaxScore),
			Data: map[string]any{
				"title":        title,
				"total_points": effectiveTotal,
				"item":         item,
			},
		}, nil
	}

	// Grade full paper
	var totalScore, maxScore float64
	results := make([]QuizGradeItem, 0, len(questions))
	for _, q := range questions {
		userAns := strings.TrimSpace(p.Answers[q.ID])
		if userAns == "" {
			userAns = strings.TrimSpace(p.Answers[fmt.Sprintf("%d", q.Index)])
		}
		maxScore += q.Points
		item := t.gradeSingleQuestion(ctx, &snap, q, userAns, customTrue, customFalse)
		totalScore += item.Score
		results = append(results, item)
	}
	totalScore = math.Round(totalScore*10) / 10
	maxScore = math.Round(maxScore*10) / 10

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
	reQuizHeading     = regexp.MustCompile(`^(?:#{1,4}\s*)?(?:第?\s*(\d+)\s*[题\.、\)]|(\d+)\s*[\.、\)])\s*(?:\[([^\]]+)\]|【([^】]+)】)?\s*(.*)$`)
	reQuizTypeTag     = regexp.MustCompile(`^(?:\[([^\]]+)\]|【([^】]+)】)\s*(.*)$`)
	reQuizTagPoints   = regexp.MustCompile(`(\d+(?:\.\d+)?)\s*分`)
	reQuizHeadSuffixP = regexp.MustCompile(`[（(]\s*(\d+(?:\.\d+)?)\s*分\s*[)）]\s*$`)
	reQuizOpt         = regexp.MustCompile(`^(?:[-*+]\s*)?([A-Z])[\.、\):：]\s*(.+)$`)
	reQuizJudgeOpt    = regexp.MustCompile(`^(?:[-*+]\s*)?(√|×|✓|✗|✔|✘|对|错|是|否|正确|错误|True|False|TRUE|FALSE|Yes|No|YES|NO|T|F|Y|N)(?:[\.、\):：]\s*(.*))?$`)
	reQuizLeftOpt     = regexp.MustCompile(`^(?:[-*+]\s*)?(L\d+|左\d+)[\.、\):：]\s*(.+)$`)
	reQuizRightOpt    = regexp.MustCompile(`^(?:[-*+]\s*)?(R\d+|右\d+)[\.、\):：]\s*(.+)$`)
	reQuizSlotMeta    = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:空位(?:数)?|slots?)(?:\*\*)?\s*[:：]\s*(.+)$`)
	reQuizPointsMeta  = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:分值|本题分值|points?)(?:\*\*)?\s*[:：]\s*(\d+(?:\.\d+)?)\s*分?\s*$`)
	reQuizTotalMeta   = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:总分|满分|total(?:\s*points?)?)(?:\*\*)?\s*[:：]\s*(\d+(?:\.\d+)?)\s*分?\s*$`)
	reQuizJudgeMeta   = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:判断标志|判断符号|判断题标志|judge[_\s]*(?:marks?|labels?|style))(?:\*\*)?\s*[:：]\s*(.+)$`)
	reQuizLeftSec     = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:左侧|左栏|Left)(?:\*\*)?\s*[:：]?\s*$`)
	reQuizRightSec    = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:右侧|右栏|Right)(?:\*\*)?\s*[:：]?\s*$`)
	reQuizAns         = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:参考)?答案(?:\*\*)?\s*[:：]\s*(.+)$`)
	reQuizExp         = regexp.MustCompile(`^(?:>\s*)?(?:\*\*)?(?:详细)?解析(?:\*\*)?\s*[:：]\s*(.+)$`)
	reQuizSlotRef     = regexp.MustCompile(`\[(\d+)\]|___+`)
)

func parseJudgeMarkerPair(raw string) (string, string) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", ""
	}
	low := strings.ToLower(s)
	switch {
	case low == "√/×" || low == "√ / ×" || low == "check" || low == "hook" || low == "对勾叉":
		return "√", "×"
	case low == "t/f" || low == "t / f" || low == "tf":
		return "T", "F"
	case low == "y/n" || low == "y / n" || low == "yn":
		return "Y", "N"
	case low == "true/false" || low == "true / false":
		return "True", "False"
	case low == "yes/no" || low == "yes / no":
		return "Yes", "No"
	case s == "对/错" || s == "对 / 错" || s == "对错":
		return "对", "错"
	case s == "正确/错误" || s == "正确 / 错误":
		return "正确", "错误"
	case s == "是/否" || s == "是 / 否":
		return "是", "否"
	}
	parts := strings.FieldsFunc(s, func(r rune) bool {
		return r == '/' || r == '|' || r == '｜' || r == ',' || r == '，' || r == ';' || r == '；' || r == ' '
	})
	var clean []string
	for _, pt := range parts {
		if c := strings.TrimSpace(pt); c != "" {
			clean = append(clean, c)
		}
	}
	if len(clean) >= 2 {
		return clean[0], clean[1]
	}
	return "", ""
}

func inferJudgeMarkersFromText(ans string, opts []QuizOption) (string, string) {
	if len(opts) >= 2 {
		k0 := strings.TrimSpace(opts[0].Key)
		k1 := strings.TrimSpace(opts[1].Key)
		if normalizeJudgePolarity(k0, "", "", nil) == "true" && normalizeJudgePolarity(k1, "", "", nil) == "false" {
			return k0, k1
		}
		t0 := strings.TrimSpace(opts[0].Text)
		t1 := strings.TrimSpace(opts[1].Text)
		if normalizeJudgePolarity(t0, "", "", nil) == "true" && normalizeJudgePolarity(t1, "", "", nil) == "false" {
			return t0, t1
		}
	}
	a := strings.TrimSpace(ans)
	al := strings.ToUpper(a)
	switch {
	case a == "T" || a == "F" || al == "T" || al == "F":
		return "T", "F"
	case a == "Y" || a == "N" || al == "Y" || al == "N":
		return "Y", "N"
	case a == "对" || a == "错":
		return "对", "错"
	case a == "正确" || a == "错误":
		return "正确", "错误"
	case a == "是" || a == "否":
		return "是", "否"
	case al == "TRUE" || al == "FALSE":
		return "True", "False"
	case al == "YES" || al == "NO":
		return "Yes", "No"
	case a == "✓" || a == "✗":
		return "✓", "✗"
	case a == "✔" || a == "✘":
		return "✔", "✘"
	default:
		return "√", "×"
	}
}

func buildJudgeOptions(trueLabel, falseLabel string) []QuizOption {
	tl := strings.TrimSpace(trueLabel)
	fl := strings.TrimSpace(falseLabel)
	if tl == "" {
		tl = "√"
	}
	if fl == "" {
		fl = "×"
	}
	desc := func(lbl string, isTrue bool) string {
		switch strings.ToLower(lbl) {
		case "正确", "错误", "对", "错", "是", "否", "true", "false", "yes", "no":
			return lbl
		default:
			if isTrue {
				return "正确"
			}
			return "错误"
		}
	}
	return []QuizOption{
		{Key: tl, Text: desc(tl, true)},
		{Key: fl, Text: desc(fl, false)},
	}
}

func isAutoGeneratedJudgeOptions(opts []QuizOption) bool {
	if len(opts) != 2 {
		return false
	}
	return normalizeJudgePolarity(opts[0].Key, "", "", opts) == "true" &&
		normalizeJudgePolarity(opts[1].Key, "", "", opts) == "false"
}

func ParseMarkdownQuiz(md string) (string, []QuizQuestion) {
	title, totalPts, qs := ParseMarkdownQuizWithMeta(md)
	if totalPts > 0 && len(qs) > 0 {
		applyQuestionPointOverrides(qs, nil, totalPts)
	}
	return title, qs
}

func ParseMarkdownQuizWithMeta(md string) (string, float64, []QuizQuestion) {
	title, declaredTotal, _, _, qs := ParseMarkdownQuizFull(md)
	return title, declaredTotal, qs
}

func ParseMarkdownQuizFull(md string) (string, float64, string, string, []QuizQuestion) {
	title := "Markdown 测验"
	var declaredTotal float64
	defaultTrueLabel := "√"
	defaultFalseLabel := "×"
	hasDocJudgeMeta := false
	lines := strings.Split(strings.ReplaceAll(md, "\r\n", "\n"), "\n")

	var questions []QuizQuestion
	var cur *QuizQuestion
	section := "prompt" // prompt | left | right | ans | exp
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
		if cur.Type == "judge" {
			tLbl := strings.TrimSpace(cur.JudgeTrueLabel)
			fLbl := strings.TrimSpace(cur.JudgeFalseLabel)
			if tLbl == "" || fLbl == "" {
				if hasDocJudgeMeta {
					tLbl, fLbl = defaultTrueLabel, defaultFalseLabel
				} else {
					tLbl, fLbl = inferJudgeMarkersFromText(cur.Answer, cur.Options)
				}
			}
			cur.JudgeTrueLabel = tLbl
			cur.JudgeFalseLabel = fLbl
			if len(cur.Options) == 0 {
				cur.Options = buildJudgeOptions(tLbl, fLbl)
			}
		}
		if cur.Type == "m_choose_n" {
			refSeq := parseSequenceKeys(cur.Answer)
			markerCount := len(reQuizSlotRef.FindAllString(cur.Prompt, -1))
			if cur.SlotCount <= 0 {
				if markerCount > 0 {
					cur.SlotCount = markerCount
				} else if len(cur.Slots) > 0 {
					cur.SlotCount = len(cur.Slots)
				} else if len(refSeq) > 0 {
					cur.SlotCount = len(refSeq)
				} else {
					cur.SlotCount = 2
				}
			}
			if len(cur.Slots) < cur.SlotCount {
				for len(cur.Slots) < cur.SlotCount {
					cur.Slots = append(cur.Slots, fmt.Sprintf("空位 %d", len(cur.Slots)+1))
				}
			}
		}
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

		if cur == nil {
			if strings.HasPrefix(trim, "# ") {
				title = strings.TrimSpace(strings.TrimPrefix(trim, "# "))
				continue
			}
			if tm := reQuizTotalMeta.FindStringSubmatch(trim); len(tm) == 2 {
				if v, err := strconv.ParseFloat(tm[1], 64); err == nil && v > 0 {
					declaredTotal = v
				}
				continue
			}
			if jm := reQuizJudgeMeta.FindStringSubmatch(trim); len(jm) == 2 {
				if tl, fl := parseJudgeMarkerPair(jm[1]); tl != "" && fl != "" {
					defaultTrueLabel, defaultFalseLabel = tl, fl
					hasDocJudgeMeta = true
				}
				continue
			}
		}

		if m := reQuizHeading.FindStringSubmatch(trim); len(m) == 6 {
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

				var explicitPts float64
				var qTrueLbl, qFalseLbl string
				if tag != "" {
					if pm := reQuizTagPoints.FindStringSubmatch(tag); len(pm) == 2 {
						explicitPts, _ = strconv.ParseFloat(pm[1], 64)
					}
					for _, seg := range strings.FieldsFunc(tag, func(r rune) bool { return r == '·' || r == '|' || r == '｜' || r == ';' || r == '；' }) {
						if tl, fl := parseJudgeMarkerPair(seg); tl != "" && fl != "" {
							qTrueLbl, qFalseLbl = tl, fl
							break
						}
					}
				}
				if pm2 := reQuizHeadSuffixP.FindStringSubmatch(body); len(pm2) == 2 {
					if explicitPts <= 0 {
						explicitPts, _ = strconv.ParseFloat(pm2[1], 64)
					}
					body = strings.TrimSpace(reQuizHeadSuffixP.ReplaceAllString(body, ""))
				}

				cur = &QuizQuestion{
					ID:              fmt.Sprintf("q%d", len(questions)+1),
					Index:           idx,
					Type:            normalizeQuizType(tag),
					Prompt:          body,
					JudgeTrueLabel:  qTrueLbl,
					JudgeFalseLabel: qFalseLbl,
					Points:          explicitPts,
				}
				section = "prompt"
				continue
			}
		}

		if cur == nil {
			continue
		}

		if pm := reQuizPointsMeta.FindStringSubmatch(trim); len(pm) == 2 {
			if v, err := strconv.ParseFloat(pm[1], 64); err == nil && v > 0 {
				cur.Points = v
			}
			continue
		}
		if jm := reQuizJudgeMeta.FindStringSubmatch(trim); len(jm) == 2 {
			if tl, fl := parseJudgeMarkerPair(jm[1]); tl != "" && fl != "" {
				cur.JudgeTrueLabel = tl
				cur.JudgeFalseLabel = fl
			}
			continue
		}
		if sm := reQuizSlotMeta.FindStringSubmatch(trim); len(sm) == 2 {
			rawSlots := strings.TrimSpace(sm[1])
			if nVal, err := strconv.Atoi(rawSlots); err == nil && nVal > 0 {
				cur.SlotCount = nVal
			} else {
				parts := strings.FieldsFunc(rawSlots, func(r rune) bool { return r == '|' || r == '｜' || r == ';' || r == '；' })
				var labels []string
				for _, pt := range parts {
					if c := strings.TrimSpace(pt); c != "" {
						labels = append(labels, c)
					}
				}
				if len(labels) > 0 {
					cur.Slots = labels
					cur.SlotCount = len(labels)
				}
			}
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

		if section == "prompt" || section == "left" || section == "right" {
			if reQuizLeftSec.MatchString(trim) {
				section = "left"
				continue
			}
			if reQuizRightSec.MatchString(trim) {
				section = "right"
				continue
			}
			if lm := reQuizLeftOpt.FindStringSubmatch(trim); len(lm) == 3 {
				key := normalizeMatchKey(lm[1], true)
				cur.LeftItems = append(cur.LeftItems, QuizMatchItem{Key: key, Text: strings.TrimSpace(lm[2])})
				continue
			}
			if rm := reQuizRightOpt.FindStringSubmatch(trim); len(rm) == 3 {
				key := normalizeMatchKey(rm[1], false)
				cur.RightItems = append(cur.RightItems, QuizMatchItem{Key: key, Text: strings.TrimSpace(rm[2])})
				continue
			}
			if section == "left" && trim != "" {
				if om := reQuizOpt.FindStringSubmatch(trim); len(om) == 3 {
					cur.LeftItems = append(cur.LeftItems, QuizMatchItem{Key: om[1], Text: strings.TrimSpace(om[2])})
					continue
				}
				if numM := regexp.MustCompile(`^(?:[-*+]\s*)?(\d+)[\.、\):：]\s*(.+)$`).FindStringSubmatch(trim); len(numM) == 3 {
					cur.LeftItems = append(cur.LeftItems, QuizMatchItem{Key: "L" + numM[1], Text: strings.TrimSpace(numM[2])})
					continue
				}
			}
			if section == "right" && trim != "" {
				if om := reQuizOpt.FindStringSubmatch(trim); len(om) == 3 {
					cur.RightItems = append(cur.RightItems, QuizMatchItem{Key: om[1], Text: strings.TrimSpace(om[2])})
					continue
				}
				if numM := regexp.MustCompile(`^(?:[-*+]\s*)?(\d+)[\.、\):：]\s*(.+)$`).FindStringSubmatch(trim); len(numM) == 3 {
					cur.RightItems = append(cur.RightItems, QuizMatchItem{Key: "R" + numM[1], Text: strings.TrimSpace(numM[2])})
					continue
				}
			}
			if om := reQuizOpt.FindStringSubmatch(trim); len(om) == 3 {
				if cur.Type == "matching" && len(cur.LeftItems) > 0 {
					cur.RightItems = append(cur.RightItems, QuizMatchItem{Key: strings.ToUpper(om[1]), Text: strings.TrimSpace(om[2])})
				} else {
					cur.Options = append(cur.Options, QuizOption{Key: strings.ToUpper(om[1]), Text: strings.TrimSpace(om[2])})
				}
				continue
			}
			if cur.Type == "judge" || cur.Type == "" {
				if jom := reQuizJudgeOpt.FindStringSubmatch(trim); len(jom) == 3 {
					k := strings.TrimSpace(jom[1])
					txt := strings.TrimSpace(jom[2])
					if txt == "" {
						txt = k
					}
					cur.Options = append(cur.Options, QuizOption{Key: k, Text: txt})
					continue
				}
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
	return title, declaredTotal, defaultTrueLabel, defaultFalseLabel, questions
}

func normalizeMatchKey(raw string, isLeft bool) string {
	s := strings.ToUpper(strings.TrimSpace(raw))
	s = strings.ReplaceAll(s, "左", "L")
	s = strings.ReplaceAll(s, "右", "R")
	if isLeft && !strings.HasPrefix(s, "L") {
		if _, err := strconv.Atoi(s); err == nil {
			return "L" + s
		}
	}
	if !isLeft && !strings.HasPrefix(s, "R") {
		if _, err := strconv.Atoi(s); err == nil {
			return "R" + s
		}
	}
	return s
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
	case strings.Contains(t, "连线") || strings.Contains(t, "配对") || strings.Contains(t, "matching"):
		return "matching"
	case strings.Contains(t, "m选n") || strings.Contains(t, "选词") || strings.Contains(t, "m_choose_n") || strings.Contains(t, "选择填空"):
		return "m_choose_n"
	case strings.Contains(t, "排序") || strings.Contains(t, "order"):
		return "ordering"
	case strings.Contains(t, "单选") || strings.Contains(t, "single") || strings.Contains(t, "choice"):
		return "single"
	case strings.Contains(t, "多选") || strings.Contains(t, "multiple") || strings.Contains(t, "multi"):
		return "multiple"
	case strings.Contains(t, "判断") || strings.Contains(t, "judge") || strings.Contains(t, "bool"):
		return "judge"
	case strings.Contains(t, "填空") || strings.Contains(t, "blank") || strings.Contains(t, "fill"):
		return "blank"
	case strings.Contains(t, "论述") || strings.Contains(t, "简答") || strings.Contains(t, "计算") || strings.Contains(t, "essay"):
		return "essay"
	default:
		return ""
	}
}

func inferQuestionType(q QuizQuestion) string {
	if len(q.LeftItems) > 0 && len(q.RightItems) > 0 {
		return "matching"
	}
	if strings.Contains(q.Answer, "->") && strings.ContainsAny(q.Answer, ";；") {
		return "matching"
	}
	if len(q.Options) == 2 && isAutoGeneratedJudgeOptions(q.Options) {
		return "judge"
	}
	if len(q.Options) > 0 {
		if q.SlotCount > 0 || len(reQuizSlotRef.FindAllString(q.Prompt, -1)) >= 2 {
			return "m_choose_n"
		}
		if len(normalizeMultiKeys(q.Answer)) > 1 {
			return "multiple"
		}
		return "single"
	}
	if !strings.Contains(q.Prompt, "___") && normalizeJudgePolarity(q.Answer, q.JudgeTrueLabel, q.JudgeFalseLabel, nil) != "" {
		return "judge"
	}
	if strings.Contains(q.Prompt, "___") || (q.Answer != "" && len([]rune(q.Answer)) < 60 && !strings.Contains(q.Answer, "\n")) {
		return "blank"
	}
	return "essay"
}

func normalizeJudgePolarity(raw, trueLabel, falseLabel string, opts []QuizOption) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	tl := strings.TrimSpace(trueLabel)
	fl := strings.TrimSpace(falseLabel)
	if tl != "" && strings.EqualFold(s, tl) {
		return "true"
	}
	if fl != "" && strings.EqualFold(s, fl) {
		return "false"
	}
	up := strings.ToUpper(s)
	switch up {
	case "√", "✓", "✔", "☑", "✅", "对", "正确", "是", "真", "T", "TRUE", "Y", "YES", "1":
		return "true"
	case "×", "✗", "✘", "❌", "错", "错误", "否", "假", "F", "FALSE", "N", "NO", "0":
		return "false"
	}
	for idx, o := range opts {
		if strings.EqualFold(strings.TrimSpace(o.Key), s) {
			if p := normalizeJudgePolarity(o.Text, tl, fl, nil); p != "" {
				return p
			}
			if idx == 0 && len(opts) == 2 {
				return "true"
			}
			if idx == 1 && len(opts) == 2 {
				return "false"
			}
		}
	}
	return ""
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
	case "matching":
		return "连线题"
	case "m_choose_n":
		return "M选N题"
	case "ordering":
		return "排序题"
	default:
		return "论述题"
	}
}

func normalizeChoiceKey(s string) string {
	s = strings.ToUpper(strings.TrimSpace(s))
	if s == "对" || s == "正确" || s == "TRUE" || s == "T" || s == "√" || s == "✓" || s == "✔" || s == "Y" || s == "YES" || s == "是" {
		return "A"
	}
	if s == "错" || s == "错误" || s == "FALSE" || s == "F" || s == "×" || s == "✗" || s == "✘" || s == "N" || s == "NO" || s == "否" {
		return "B"
	}
	for _, ch := range s {
		if ch >= 'A' && ch <= 'Z' {
			return string(ch)
		}
	}
	return s
}

func normalizeMultiKeys(s string) string {
	seen := map[rune]bool{}
	var keys []string
	for _, ch := range strings.ToUpper(s) {
		if ch >= 'A' && ch <= 'Z' && !seen[ch] {
			seen[ch] = true
			keys = append(keys, string(ch))
		}
	}
	sort.Strings(keys)
	return strings.Join(keys, ",")
}

func parseSequenceKeys(raw string) []string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil
	}
	if strings.HasPrefix(trimmed, "[") {
		var arr []string
		if json.Unmarshal([]byte(trimmed), &arr) == nil {
			out := make([]string, 0, len(arr))
			for _, a := range arr {
				c := strings.ToUpper(strings.TrimSpace(a))
				if c != "" {
					out = append(out, c)
				}
			}
			return out
		}
	}
	cleaned := strings.NewReplacer("->", ",", "=>", ",", "→", ",", "，", ",", ";", ",", "；", ",", "|", ",", " ", ",").Replace(strings.ToUpper(trimmed))
	var out []string
	for _, part := range strings.Split(cleaned, ",") {
		p := strings.TrimSpace(part)
		if p != "" {
			out = append(out, p)
		}
	}
	return out
}

func parseMatchingAnswerMap(raw string) map[string]map[string]bool {
	out := map[string]map[string]bool{}
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return out
	}
	addEdge := func(lKey, rKey string) {
		lk := normalizeMatchKey(lKey, true)
		rk := strings.ToUpper(strings.TrimSpace(rKey))
		rk = strings.ReplaceAll(rk, "右", "R")
		if lk == "" || rk == "" {
			return
		}
		if out[lk] == nil {
			out[lk] = map[string]bool{}
		}
		out[lk][rk] = true
	}

	if strings.HasPrefix(trimmed, "{") {
		var mp map[string][]string
		if json.Unmarshal([]byte(trimmed), &mp) == nil {
			for k, vals := range mp {
				for _, v := range vals {
					addEdge(k, v)
				}
			}
			return out
		}
		var mpSingle map[string]string
		if json.Unmarshal([]byte(trimmed), &mpSingle) == nil {
			for k, v := range mpSingle {
				for _, part := range strings.Split(v, ",") {
					addEdge(k, part)
				}
			}
			return out
		}
	}

	clauses := strings.FieldsFunc(trimmed, func(r rune) bool { return r == ';' || r == '；' || r == '\n' })
	for _, cl := range clauses {
		cl = strings.TrimSpace(cl)
		if cl == "" {
			continue
		}
		var lhs, rhs string
		for _, sep := range []string{"->", "=>", "→", ":", "："} {
			if idx := strings.Index(cl, sep); idx >= 0 {
				lhs = strings.TrimSpace(cl[:idx])
				rhs = strings.TrimSpace(cl[idx+len(sep):])
				break
			}
		}
		if lhs == "" || rhs == "" {
			continue
		}
		for _, rPart := range strings.FieldsFunc(rhs, func(r rune) bool { return r == ',' || r == '，' || r == ' ' || r == '/' }) {
			addEdge(lhs, rPart)
		}
	}
	return out
}

func equalStringSet(a, b map[string]bool) bool {
	if len(a) != len(b) {
		return false
	}
	for k := range a {
		if !b[k] {
			return false
		}
	}
	return true
}

func roundHalfScore(v float64) float64 {
	return math.Round(v*2) / 2
}

func gradeMatchingAnswer(userAns, refAns string, leftItems []QuizMatchItem, points float64) (float64, string) {
	uMap := parseMatchingAnswerMap(userAns)
	rMap := parseMatchingAnswerMap(refAns)
	if len(rMap) == 0 && len(leftItems) == 0 {
		return 0, "wrong"
	}
	keys := make([]string, 0)
	seen := map[string]bool{}
	for _, li := range leftItems {
		if !seen[li.Key] {
			seen[li.Key] = true
			keys = append(keys, li.Key)
		}
	}
	for lk := range rMap {
		if !seen[lk] {
			seen[lk] = true
			keys = append(keys, lk)
		}
	}
	if len(keys) == 0 || len(uMap) == 0 {
		return 0, "wrong"
	}

	matched := 0
	positiveMatched := 0
	for _, lk := range keys {
		if equalStringSet(uMap[lk], rMap[lk]) {
			matched++
			if len(rMap[lk]) > 0 {
				positiveMatched++
			}
		}
	}
	if matched == len(keys) {
		return points, "correct"
	}
	if positiveMatched > 0 {
		return roundHalfScore(points * float64(matched) / float64(len(keys))), "partial"
	}
	return 0, "wrong"
}

func gradeMChooseNAnswer(userAns, refAns string, slotCount int, points float64) (float64, string) {
	uSeq := parseSequenceKeys(userAns)
	rSeq := parseSequenceKeys(refAns)
	n := len(rSeq)
	if n == 0 {
		n = slotCount
	}
	if n <= 0 || len(uSeq) == 0 {
		return 0, "wrong"
	}
	matched := 0
	for i := 0; i < n && i < len(uSeq) && i < len(rSeq); i++ {
		if uSeq[i] != "" && uSeq[i] == rSeq[i] {
			matched++
		}
	}
	if matched == n && len(uSeq) == n {
		return points, "correct"
	}
	if matched > 0 {
		return roundHalfScore(points * float64(matched) / float64(n)), "partial"
	}
	return 0, "wrong"
}

func gradeOrderingAnswer(userAns, refAns string, points float64) (float64, string) {
	uSeq := parseSequenceKeys(userAns)
	rSeq := parseSequenceKeys(refAns)
	if len(rSeq) == 0 || len(uSeq) == 0 {
		return 0, "wrong"
	}
	matched := 0
	for i := 0; i < len(rSeq) && i < len(uSeq); i++ {
		if uSeq[i] == rSeq[i] {
			matched++
		}
	}
	if matched == len(rSeq) && len(uSeq) == len(rSeq) {
		return points, "correct"
	}
	if matched > 0 {
		return roundHalfScore(points * float64(matched) / float64(len(rSeq))), "partial"
	}
	return 0, "wrong"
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
		_, rawResp, err := DoLLMJSONWithRetry(ctx, t.client, snap.LLMBaseURL, snap.LLMAPIKey, 65536, func(c context.Context) (*http.Request, error) {
			r, rErr := http.NewRequestWithContext(c, http.MethodPost, endpoint, bytes.NewReader(body))
			if rErr != nil {
				return nil, rErr
			}
			r.Header.Set("Content-Type", "application/json")
			if snap.LLMAPIKey != "" {
				r.Header.Set("Authorization", "Bearer "+snap.LLMAPIKey)
			}
			return r, nil
		})
		if err == nil && len(rawResp) > 0 {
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
	score := float64(int(ratio*q.Points + 0.5))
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
		_, rawResp, err := DoLLMJSONWithRetry(ctx, t.client, snap.LLMBaseURL, snap.LLMAPIKey, 65536, func(c context.Context) (*http.Request, error) {
			r, rErr := http.NewRequestWithContext(c, http.MethodPost, endpoint, bytes.NewReader(body))
			if rErr != nil {
				return nil, rErr
			}
			r.Header.Set("Content-Type", "application/json")
			if snap.LLMAPIKey != "" {
				r.Header.Set("Authorization", "Bearer "+snap.LLMAPIKey)
			}
			return r, nil
		})
		if err == nil && len(rawResp) > 0 {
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
