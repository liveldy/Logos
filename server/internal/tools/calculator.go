package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"strconv"
	"strings"

	"github.com/dop251/goja"
)

type CalculatorPayload struct {
	Op         string      `json:"op"`                  // eval | diff | integrate | limit | sum | prod | taylor | solve | ode | laplace | inv_laplace | simplify | factor | expand | apart | trigsimp | matrix | stats
	Expr       string      `json:"expr,omitempty"`
	Variable   string      `json:"variable,omitempty"`
	Variables  []string    `json:"vars,omitempty"`
	Equations  []string    `json:"equations,omitempty"`
	Point      string      `json:"point,omitempty"`
	Direction  string      `json:"direction,omitempty"`
	Lower      string      `json:"lower,omitempty"`
	Upper      string      `json:"upper,omitempty"`
	Order      int         `json:"order,omitempty"`
	Precision  int         `json:"precision,omitempty"`
	AngleUnit  string      `json:"angle_unit,omitempty"`
	TargetUnit string      `json:"target_unit,omitempty"`
	UnitMode   string      `json:"unit_mode,omitempty"`
	ShowSteps  bool        `json:"show_steps,omitempty"`
	MatrixOp   string      `json:"matrix_op,omitempty"`
	MatrixA    [][]string  `json:"matrix_a,omitempty"`
	MatrixB    [][]string  `json:"matrix_b,omitempty"`
	DataX      []float64   `json:"data_x,omitempty"`
	DataY      []float64   `json:"data_y,omitempty"`
}

// EvaluateCalculator executes high-precision & symbolic CAS computations via SymPy worker,
// gracefully falling back to sandboxed Goja/Go math evaluation for pure numeric expressions & stats.
func EvaluateCalculator(ctx context.Context, py *PyWorker, p CalculatorPayload) (map[string]any, error) {
	if py != nil {
		rawBytes, _ := json.Marshal(p)
		var m map[string]any
		_ = json.Unmarshal(rawBytes, &m)
		if out, err := py.PostJSON(ctx, "/calculator/eval", m); err == nil {
			out["engine"] = "sympy"
			return out, nil
		}
	}

	op := strings.ToLower(strings.TrimSpace(p.Op))
	if op == "" {
		op = "eval"
	}

	if op == "stats" && len(p.DataX) > 0 {
		n := len(p.DataX)
		var sum float64
		minV, maxV := p.DataX[0], p.DataX[0]
		for _, v := range p.DataX {
			sum += v
			if v < minV {
				minV = v
			}
			if v > maxV {
				maxV = v
			}
		}
		mean := sum / float64(n)
		var ss float64
		for _, v := range p.DataX {
			d := v - mean
			ss += d * d
		}
		std := 0.0
		if n > 1 {
			std = math.Sqrt(ss / float64(n-1))
		}
		return map[string]any{
			"ok":           true,
			"engine":       "go_math",
			"count":        n,
			"sum":          sum,
			"mean":         mean,
			"min":          minV,
			"max":          maxV,
			"stdev_sample": std,
			"result":       fmt.Sprintf("mean=%.6g, std=%.6g", mean, std),
		}, nil
	}

	if op == "eval" && strings.TrimSpace(p.Expr) != "" {
		vm := goja.New()
		vm.SetMaxCallStackSize(256)
		// Bind common scientific globals safely
		_, _ = vm.RunString(`
			const sin = Math.sin, cos = Math.cos, tan = Math.tan,
			      asin = Math.asin, acos = Math.acos, atan = Math.atan, atan2 = Math.atan2,
			      sinh = Math.sinh, cosh = Math.cosh, tanh = Math.tanh,
			      sqrt = Math.sqrt, cbrt = Math.cbrt, abs = Math.abs,
			      exp = Math.exp, ln = Math.log, log = Math.log10, log10 = Math.log10, log2 = Math.log2,
			      pow = Math.pow, floor = Math.floor, ceil = Math.ceil, round = Math.round,
			      pi = Math.PI, PI = Math.PI, e = Math.E, E = Math.E;
			function factorial(n){ let r=1; for(let i=2;i<=n;i++) r*=i; return r; }
		`)
		normExpr := strings.ReplaceAll(strings.TrimSpace(p.Expr), "^", "**")
		val, err := vm.RunString(normExpr)
		if err != nil {
			return nil, fmt.Errorf("计算器表达式解析失败（Python SymPy 离线且 JS 引擎无法执行 %q）: %w", p.Expr, err)
		}
		numStr := strings.TrimSpace(val.String())
		if f, err := strconv.ParseFloat(numStr, 64); err == nil && !math.IsNaN(f) && !math.IsInf(f, 0) {
			numStr = strconv.FormatFloat(f, 'g', 15, 64)
		}
		return map[string]any{
			"ok":      true,
			"engine":  "goja_math",
			"result":  numStr,
			"numeric": numStr,
			"latex":   numStr,
		}, nil
	}

	return nil, fmt.Errorf("符号计算操作 %q 需要 SymPy Worker 环境或客户端计算器引擎", op)
}
