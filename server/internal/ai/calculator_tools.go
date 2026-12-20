package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"logos-server/internal/tools"
)

func calculatorAssistantToolsDef() []map[string]any {
	return []map[string]any{
		{
			"type": "function",
			"function": map[string]any{
				"name":        "calculator_eval",
				"description": "【高优先级节省 Token 工具】使用真实科学计算与 SymPy 符号代数引擎进行精确计算。进行复杂算术/大数高精度运算、符号导数 (diff)、不定/定积分 (integrate)、极限 (limit)、泰勒展开 (taylor)、方程/方程组求解 (solve)、常微分方程 (ode)、拉普拉斯变换 (laplace/inv_laplace)、化简/因式分解 (simplify/factor/expand/apart)、矩阵运算与特征值分解 (matrix: det/inv/transpose/rank/rref/eigen/lu/qr/mul/solve) 或统计分析与回归 (stats) 时，必须优先调用此工具获得准确结果及 LaTeX 表达式，禁止心算！",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"op"},
					"properties": map[string]any{
						"op": map[string]any{
							"type":        "string",
							"enum":        []string{"eval", "diff", "integrate", "limit", "sum", "prod", "taylor", "solve", "ode", "laplace", "inv_laplace", "simplify", "factor", "expand", "apart", "trigsimp", "matrix", "stats"},
							"description": "计算类型（支持统一 eval 表达式内直接调用物理单位、常数符号、微积分/矩阵/统计函数）",
						},
						"expr":        map[string]any{"type": "string", "description": "数学表达式、物理单位运算（如 120 km/h -> m/s、m_e * c^2 -> MeV）、微积分/矩阵函数或方程"},
						"variable":    map[string]any{"type": "string", "description": "自变量符号，默认 x"},
						"vars":        map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "多元方程组未知数列表，如 [\"x\",\"y\"]"},
						"equations":   map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "方程组列表"},
						"point":       map[string]any{"type": "string", "description": "极限点 / 展开中心 / 求导估值点（支持 oo, -oo, pi）"},
						"direction":   map[string]any{"type": "string", "enum": []string{"+-", "+", "-"}},
						"lower":       map[string]any{"type": "string", "description": "定积分/求和/连乘下限"},
						"upper":       map[string]any{"type": "string", "description": "定积分/求和/连乘上限"},
						"order":       map[string]any{"type": "integer", "description": "求导阶数或泰勒展开阶数"},
						"precision":   map[string]any{"type": "integer", "description": "高精度小数位数（6..100，默认 20）"},
						"angle_unit":  map[string]any{"type": "string", "enum": []string{"rad", "deg", "grad"}, "description": "三角函数角度单位"},
						"target_unit": map[string]any{"type": "string", "description": "指定结果输出单位（如 m/s、kWh、MeV、degC）或进制（hex/bin/oct）"},
						"unit_mode":   map[string]any{"type": "string", "enum": []string{"common", "si", "raw"}, "description": "未指定 target_unit 时的单位输出策略，默认 common（常用单位）"},
						"show_steps":  map[string]any{"type": "boolean", "description": "是否返回分步 LaTeX 计算过程（steps），默认 false"},
						"matrix_op": map[string]any{"type": "string", "enum": []string{"det", "inv", "transpose", "rank", "trace", "rref", "eigen", "lu", "qr", "add", "sub", "mul", "solve"}},
						"matrix_a":  map[string]any{"type": "array", "items": map[string]any{"type": "array", "items": map[string]any{"type": "string"}}, "description": "矩阵 A（二维字符串数组支持符号或分数如 1/2）"},
						"matrix_b":  map[string]any{"type": "array", "items": map[string]any{"type": "array", "items": map[string]any{"type": "string"}}, "description": "可选矩阵 B 或线性系统右端项 b"},
						"data_x":    map[string]any{"type": "array", "items": map[string]any{"type": "number"}, "description": "统计分析 X 数据列"},
						"data_y":    map[string]any{"type": "array", "items": map[string]any{"type": "number"}, "description": "可选统计回归 Y 数据列"},
					},
				},
			},
		},
		{
			"type": "function",
			"function": map[string]any{
				"name":        "calculator_to_plot",
				"description": "将科学计算器得到的数学函数/对比表达式（1D y=f(x) 或 2D z=f(x,y)）或统计回归结果直接联动发送给科学绘图引擎（mathplot / plot3d / vega-lite）渲染图像并返回代码块。",
				"parameters": map[string]any{
					"type":     "object",
					"required": []string{"engine", "code"},
					"properties": map[string]any{
						"engine": map[string]any{"type": "string", "enum": []string{"mathplot", "plot3d", "vega-lite"}},
						"title":  map[string]any{"type": "string", "description": "图表标题"},
						"code":   map[string]any{"type": "string", "description": "科学绘图源码（由 calculator_eval 的 plot_hint 或拟合方程生成）"},
					},
				},
			},
		},
	}
}

func (a *Assistant) executeCalculatorTool(ctx context.Context, ownerID, name, argsJSON string, emit func(StreamEvent)) (string, *tools.Result, error) {
	wb, hasWB := WorkbenchToolsFromContext(ctx)
	if !hasWB {
		wb = a.resolveWorkbenchForRequest(ownerID, nil)
	}
	if !wb.Calculator {
		return "", nil, fmt.Errorf("当前尚未在「工作台」安装「科学计算器」，请先安装 calculator 后再计算")
	}

	if name == "calculator_to_plot" {
		var p struct {
			Engine string `json:"engine"`
			Title  string `json:"title"`
			Code   string `json:"code"`
		}
		if err := json.Unmarshal([]byte(argsJSON), &p); err != nil {
			return "", nil, err
		}
		eng := strings.TrimSpace(p.Engine)
		if eng == "" {
			eng = "mathplot"
		}
		diagArgs, _ := json.Marshal(map[string]any{
			"engine": eng,
			"code":   p.Code,
			"title":  p.Title,
		})
		res, err := a.registry.Execute(ctx, "assistant", "", "diagram_render", diagArgs)
		if err != nil {
			return "", nil, err
		}
		if emit != nil {
			emit(StreamEvent{Type: "calculator_command", Data: map[string]any{
				"action": "plot",
				"engine": eng,
				"title":  p.Title,
				"code":   p.Code,
			}})
		}
		b, _ := json.Marshal(res)
		return string(b), res, nil
	}

	var payload tools.CalculatorPayload
	if err := json.Unmarshal([]byte(argsJSON), &payload); err != nil {
		return "", nil, err
	}
	py := a.pyWorker
	out, err := tools.EvaluateCalculator(ctx, py, payload)
	if err != nil {
		return "", nil, err
	}
	b, _ := json.Marshal(out)
	sumText := fmt.Sprintf("%v", out["result"])
	if len([]rune(sumText)) > 80 {
		sumText = string([]rune(sumText)[:80]) + "…"
	}
	mdSnip := ""
	if ltx, _ := out["latex"].(string); ltx != "" {
		mdSnip = fmt.Sprintf("$$%s$$", ltx)
	}
	return string(b), &tools.Result{
		OK:              true,
		ToolID:          name,
		Summary:         fmt.Sprintf("科学计算 (%s): %s", payload.Op, sumText),
		MarkdownSnippet: mdSnip,
		Data:            out,
	}, nil
}
