package tools

import (
	"encoding/json"
	"testing"

	"logos-server/internal/config"
)

func TestQuizNewTypesAndPointScaling(t *testing.T) {
	md := `# 高等工程测验
> 总分: 100

## 1. [连线 · 15分] 请将左侧系统与右侧特征连线（允许一对多/多对一）
- L1. 线性系统
- L2. 非线性系统
- L3. 时不变系统
- R1. 满足齐次性
- R2. 满足叠加性
- R3. 存在混沌行为
> 答案: L1->R1,R2; L2->R3; L3->R2
> 解析: 线性系统同时满足齐次性与叠加性；时不变同样依赖线性前提下的特性。

## 2. [M选N · 25分] 请依次填入控制回路中的 [1] 检测元件、[2] 控制器 与 [3] 执行器：
- A. 超声波测距仪
- B. 步进电机
- C. 热量表
- D. PID 调节器
- E. 光电编码器
- F. 伺服阀
- G. 滤波器
- H. 电源模块
> 答案: E, D, F
> 解析: 编码器测速检测，PID 运算，伺服阀执行。

## 3. [排序 · 20分] 按控制系统设计流程排序：
- A. 建模辨识
- B. 参数整定
- C. 指标提出
- D. 仿真验证
> 答案: C, A, B, D
> 解析: 先明确指标，再建模、整定、验证。
`

	title, totalPts, qs := ParseMarkdownQuizWithMeta(md)
	if title != "高等工程测验" || totalPts != 100 || len(qs) != 3 {
		t.Fatalf("unexpected parse result: title=%q total=%.1f n=%d", title, totalPts, len(qs))
	}
	if qs[0].Type != "matching" || len(qs[0].LeftItems) != 3 || len(qs[0].RightItems) != 3 || qs[0].Points != 15 {
		t.Fatalf("unexpected matching parse: %+v", qs[0])
	}
	if qs[1].Type != "m_choose_n" || qs[1].SlotCount != 3 || len(qs[1].Options) != 8 || qs[1].Points != 25 {
		t.Fatalf("unexpected m_choose_n parse: %+v", qs[1])
	}
	if qs[2].Type != "ordering" || len(qs[2].Options) != 4 || qs[2].Points != 20 {
		t.Fatalf("unexpected ordering parse: %+v", qs[2])
	}

	qt := NewQuizTool(&config.Config{})

	// Test grade_one on matching (non-1:1 partial match)
	rawOne, _ := json.Marshal(map[string]any{
		"mode":             "grade_one",
		"markdown_content": md,
		"question_id":      "q1",
		"total_points":     100, // scales 15+25+20=60 to 100 -> q1=25, q2=41.7, q3=33.3
		"answers": map[string]string{
			"q1": "L1->R1,R2; L2->R1",
		},
	})
	resOne, err := qt.Execute(t.Context(), "test", rawOne)
	if err != nil {
		t.Fatalf("grade_one failed: %v", err)
	}
	itemRaw, _ := json.Marshal(resOne.Data["item"])
	var item QuizGradeItem
	_ = json.Unmarshal(itemRaw, &item)
	if item.Verdict != "partial" || item.Score <= 0 || item.MaxScore != 25 {
		t.Fatalf("expected partial matching grade with scaled MaxScore=25, got %+v", item)
	}

	// Test full grade with exact answers and custom point overrides
	rawFull, _ := json.Marshal(map[string]any{
		"mode":             "grade",
		"markdown_content": md,
		"point_overrides": map[string]float64{
			"q1": 30,
			"q2": 40,
			"q3": 30,
		},
		"answers": map[string]string{
			"q1": `{"L1":["R2","R1"],"L2":["R3"],"L3":["R2"]}`,
			"q2": "E, D, F",
			"q3": "C -> A -> B -> D",
		},
	})
	resFull, err := qt.Execute(t.Context(), "test", rawFull)
	if err != nil {
		t.Fatalf("full grade failed: %v", err)
	}
	if ts, _ := resFull.Data["total_score"].(float64); ts != 100 {
		t.Fatalf("expected perfect 100 score, got %.1f (%+v)", ts, resFull.Data)
	}
}

func TestQuizJudgeMarkersAndCustomGrading(t *testing.T) {
	md := `# 判断题自定义标志测验
> 总分: 40
> 判断标志: T / F

## 1. [判断 · 10分] 傅里叶变换具有线性性质。
> 答案: T

## 2. [判断 · 10分] 因果系统的冲激响应在 t<0 时可以非零。
> 答案: 错

## 3. [判断 · Y/N · 10分] 香农采样定理要求采样角频率大于最高角频率的两倍。
> 答案: Y

## 4. 负反馈必定使闭环系统稳定。
> 答案: ×
`
	title, totalPts, defT, defF, qs := ParseMarkdownQuizFull(md)
	if title != "判断题自定义标志测验" || totalPts != 40 || defT != "T" || defF != "F" || len(qs) != 4 {
		t.Fatalf("unexpected judge parse meta: title=%q total=%.1f marks=%s/%s len=%d", title, totalPts, defT, defF, len(qs))
	}
	for i, q := range qs {
		if q.Type != "judge" {
			t.Fatalf("question %d expected type=judge, got %q", i+1, q.Type)
		}
		if len(q.Options) != 2 {
			t.Fatalf("question %d expected 2 judge options, got %+v", i+1, q.Options)
		}
	}
	if qs[2].JudgeTrueLabel != "Y" || qs[2].JudgeFalseLabel != "N" {
		t.Fatalf("expected inline tag override Y/N on q3, got %s/%s", qs[2].JudgeTrueLabel, qs[2].JudgeFalseLabel)
	}

	qt := NewQuizTool(&config.Config{})
	// Cross-format user answers (e.g. user selects √/× or Y/N or 对/错 or custom 是/否 against T/F/错/Y/× reference answers)
	rawGrade, _ := json.Marshal(map[string]any{
		"mode":              "grade",
		"markdown_content":  md,
		"judge_true_label":  "是",
		"judge_false_label": "否",
		"answers": map[string]string{
			"q1": "是",
			"q2": "N",
			"q3": "√",
			"q4": "否",
		},
	})
	res, err := qt.Execute(t.Context(), "test", rawGrade)
	if err != nil {
		t.Fatalf("judge grade failed: %v", err)
	}
	if ts, _ := res.Data["total_score"].(float64); ts != 40 {
		t.Fatalf("expected full 40 score across equivalent custom markers, got %.1f (%+v)", ts, res.Data)
	}
	itemsRaw, _ := json.Marshal(res.Data["items"])
	var items []QuizGradeItem
	_ = json.Unmarshal(itemsRaw, &items)
	if len(items) != 4 || items[0].RefAnswer != "是" || items[1].RefAnswer != "否" {
		t.Fatalf("expected ref_answer formatted with active custom markers 是/否, got %+v", items)
	}
}
