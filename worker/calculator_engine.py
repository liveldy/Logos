"""
SymPy-powered High-Precision & Symbolic CAS Engine for 知明 Logos Scientific Calculator.
Safely evaluates symbolic calculus, limits, series, equations, systems, ODEs, transforms,
matrix linear algebra, statistical regressions, and high-precision arithmetic using SymPy.
"""

from __future__ import annotations

import json
import math
import re
import statistics
from typing import Any

import sympy as sp
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)

TRANSFORMATIONS = standard_transformations + (
    implicit_multiplication_application,
    convert_xor,
)

_SAFE_LOCAL_DICT: dict[str, Any] = {
    "x": sp.Symbol("x"),
    "y": sp.Symbol("y"),
    "z": sp.Symbol("z"),
    "t": sp.Symbol("t"),
    "n": sp.Symbol("n", integer=True),
    "k": sp.Symbol("k", integer=True),
    "s": sp.Symbol("s"),
    "pi": sp.pi,
    "e": sp.E,
    "E": sp.E,
    "I": sp.I,
    "i": sp.I,
    "oo": sp.oo,
    "inf": sp.oo,
    "sin": sp.sin,
    "cos": sp.cos,
    "tan": sp.tan,
    "cot": sp.cot,
    "sec": sp.sec,
    "csc": sp.csc,
    "asin": sp.asin,
    "acos": sp.acos,
    "atan": sp.atan,
    "atan2": sp.atan2,
    "sinh": sp.sinh,
    "cosh": sp.cosh,
    "tanh": sp.tanh,
    "asinh": sp.asinh,
    "acosh": sp.acosh,
    "atanh": sp.atanh,
    "sqrt": sp.sqrt,
    "cbrt": sp.cbrt,
    "exp": sp.exp,
    "ln": sp.log,
    "log": sp.log,
    "log10": lambda v: sp.log(v, 10),
    "log2": lambda v: sp.log(v, 2),
    "abs": sp.Abs,
    "Abs": sp.Abs,
    "sign": sp.sign,
    "floor": sp.floor,
    "ceiling": sp.ceiling,
    "ceil": sp.ceiling,
    "factorial": sp.factorial,
    "gamma": sp.gamma,
    "binomial": sp.binomial,
    "gcd": sp.gcd,
    "lcm": sp.lcm,
    "Sum": sp.Sum,
    "Product": sp.Product,
    "Integral": sp.Integral,
    "Derivative": sp.Derivative,
    "Eq": sp.Eq,
    "Function": sp.Function,
    "Heaviside": sp.Heaviside,
    "DiracDelta": sp.DiracDelta,
}


def _safe_parse(expr_str: str, extra_locals: dict[str, Any] | None = None) -> sp.Expr:
    text = str(expr_str or "").strip()
    if not text:
        raise ValueError("表达式不能为空")
    if "__" in text or "import " in text or "lambda " in text:
        raise ValueError("不允许包含受限关键字")
    loc = dict(_SAFE_LOCAL_DICT)
    if extra_locals:
        loc.update(extra_locals)
    # Normalize unicode symbols
    text = text.replace("×", "*").replace("÷", "/").replace("−", "-").replace("π", "pi").replace("√", "sqrt")
    if "=" in text and not any(op in text for op in ("==", "!=", "<=", ">=")):
        lhs_s, rhs_s = text.split("=", 1)
        lhs = parse_expr(lhs_s.strip(), local_dict=loc, transformations=TRANSFORMATIONS)
        rhs = parse_expr(rhs_s.strip(), local_dict=loc, transformations=TRANSFORMATIONS)
        return sp.Eq(lhs, rhs)
    return parse_expr(text, local_dict=loc, transformations=TRANSFORMATIONS)


def _format_sym(expr_obj: Any, prec: int = 16) -> dict[str, Any]:
    s_exact = str(expr_obj)
    try:
        ltx = sp.latex(expr_obj)
    except Exception:
        ltx = s_exact
    numeric = ""
    try:
        if hasattr(expr_obj, "free_symbols") and len(expr_obj.free_symbols) == 0:
            val = expr_obj.evalf(prec)
            numeric = str(val)
    except Exception:
        numeric = ""
    return {
        "result": s_exact,
        "latex": ltx,
        "numeric": numeric,
    }


def _sympy_expr_to_plot(expr_obj: Any) -> str:
    s = str(expr_obj).replace("**", "^")
    s = re.sub(r"\bAbs\(", "abs(", s)
    s = re.sub(r"\bE\b", "e", s)
    return s


def _make_mathplot_hint(
    title: str,
    curves: list[dict[str, Any]],
    x_domain: tuple[float, float] = (-8.0, 8.0),
    caption: str = "",
    points: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    spec: dict[str, Any] = {
        "title": title,
        "xDomain": [x_domain[0], x_domain[1]],
        "grid": True,
        "data": curves,
    }
    if caption:
        spec["caption"] = caption
    if points:
        spec["points"] = points
    return {
        "engine": "mathplot",
        "title": title,
        "code": json.dumps(spec, ensure_ascii=False, indent=2),
    }


def _make_plot3d_hint(
    title: str,
    expr_str: str,
    xlim: tuple[float, float] = (-4.0, 4.0),
    ylim: tuple[float, float] = (-4.0, 4.0),
) -> dict[str, Any]:
    spec = {
        "kind": "3d",
        "title": title,
        "expr": expr_str,
        "xlim": [xlim[0], xlim[1]],
        "ylim": [ylim[0], ylim[1]],
    }
    return {
        "engine": "plot3d",
        "title": title,
        "code": json.dumps(spec, ensure_ascii=False, indent=2),
    }


def _build_plot_hint(op: str, expr_obj: Any, expr_raw: str, variable: str) -> dict[str, Any] | None:
    try:
        if not hasattr(expr_obj, "free_symbols"):
            return None
        syms = sorted([str(s) for s in expr_obj.free_symbols])
        if syms == ["x"] or (variable == "x" and len(syms) <= 1):
            expr_clean = _sympy_expr_to_plot(expr_obj)
            return _make_mathplot_hint(
                title=f"y = {expr_clean}",
                curves=[{"fn": expr_clean, "color": "#0284c7"}],
                x_domain=(-10.0, 10.0),
                caption=f"y = {expr_clean}",
            )
        if set(syms) == {"x", "y"}:
            expr_clean = _sympy_expr_to_plot(expr_obj)
            return _make_plot3d_hint(title=f"z = {expr_clean}", expr_str=expr_clean)
    except Exception:
        return None
    return None


def eval_calculator(payload: dict[str, Any]) -> dict[str, Any]:
    op = str(payload.get("op", "eval") or "eval").strip().lower()
    expr_raw = str(payload.get("expr", "") or "").strip()
    variable = str(payload.get("variable", "x") or "x").strip() or "x"
    prec = int(payload.get("precision", 20) or 20)
    prec = max(6, min(prec, 100))
    var_sym = sp.Symbol(variable)
    extra = {variable: var_sym}

    if op == "eval":
        ex = _safe_parse(expr_raw, extra)
        info = _format_sym(ex, prec)
        try:
            sim = sp.simplify(ex)
            info["simplified"] = str(sim)
            info["latex"] = sp.latex(sim)
        except Exception:
            pass
        hint = _build_plot_hint(op, ex, expr_raw, variable)
        if hint:
            info["plot_hint"] = hint
        return info

    if op in ("simplify", "factor", "expand", "apart", "trigsimp"):
        ex = _safe_parse(expr_raw, extra)
        fn_map = {
            "simplify": sp.simplify,
            "factor": sp.factor,
            "expand": sp.expand,
            "apart": sp.apart,
            "trigsimp": sp.trigsimp,
        }
        res_obj = fn_map[op](ex)
        info = _format_sym(res_obj, prec)
        hint = _build_plot_hint(op, res_obj, str(res_obj), variable)
        if hint:
            info["plot_hint"] = hint
        return info

    if op == "diff":
        ex = _safe_parse(expr_raw, extra)
        order = max(1, min(int(payload.get("order", 1) or 1), 10))
        res_obj = sp.simplify(sp.diff(ex, var_sym, order))
        info = _format_sym(res_obj, prec)
        at_pt = str(payload.get("point", "") or "").strip()
        if at_pt:
            pt_expr = _safe_parse(at_pt, extra)
            val = res_obj.subs(var_sym, pt_expr)
            info["at_point"] = _format_sym(val, prec)
        # Plot both f(x) and f'(x) together if univariate
        if [str(s) for s in ex.free_symbols] == [variable] and variable == "x":
            f1 = _sympy_expr_to_plot(ex)
            f2 = _sympy_expr_to_plot(res_obj)
            info["plot_hint"] = _make_mathplot_hint(
                title=f"f(x) vs f'({order})(x)",
                curves=[
                    {"fn": f1, "color": "#0284c7"},
                    {"fn": f2, "color": "#ef4444"},
                ],
                x_domain=(-8.0, 8.0),
                caption=f"f(x) = {f1}（蓝）与 {order} 阶导数（红）",
            )
        return info

    if op == "integrate":
        ex = _safe_parse(expr_raw, extra)
        low_s = str(payload.get("lower", "") or "").strip()
        up_s = str(payload.get("upper", "") or "").strip()
        if low_s and up_s:
            low_v = _safe_parse(low_s, extra)
            up_v = _safe_parse(up_s, extra)
            res_obj = sp.integrate(ex, (var_sym, low_v, up_v))
            info = _format_sym(res_obj, prec)
            try:
                info["numeric"] = str(sp.N(res_obj, prec))
            except Exception:
                pass
            if [str(s) for s in ex.free_symbols] <= [variable] and variable == "x":
                f_str = _sympy_expr_to_plot(ex)
                info["plot_hint"] = _make_mathplot_hint(
                    title=f"定积分 [{low_s}, {up_s}]",
                    curves=[{"fn": f_str, "color": "#0284c7"}],
                    x_domain=(-8.0, 8.0),
                    caption=f"∫ ({f_str}) dx [{low_s} .. {up_s}]",
                )
            return info
        res_obj = sp.integrate(ex, var_sym)
        info = _format_sym(res_obj, prec)
        info["latex"] = f"{info['latex']} + C"
        hint = _build_plot_hint(op, ex, expr_raw, variable)
        if hint:
            info["plot_hint"] = hint
        return info

    if op == "limit":
        ex = _safe_parse(expr_raw, extra)
        pt_s = str(payload.get("point", "0") or "0").strip()
        dir_s = str(payload.get("direction", "+-") or "+-").strip()
        pt_v = _safe_parse(pt_s, extra)
        res_obj = sp.limit(ex, var_sym, pt_v, dir="+" if dir_s == "+" else "-" if dir_s == "-" else "+-")
        info = _format_sym(res_obj, prec)
        hint = _build_plot_hint(op, ex, expr_raw, variable)
        if hint:
            info["plot_hint"] = hint
        return info

    if op == "taylor":
        ex = _safe_parse(expr_raw, extra)
        pt_s = str(payload.get("point", "0") or "0").strip()
        order = max(1, min(int(payload.get("order", 6) or 6), 16))
        pt_v = _safe_parse(pt_s, extra)
        res_obj = sp.series(ex, var_sym, pt_v, order + 1).removeO()
        info = _format_sym(res_obj, prec)
        if [str(s) for s in ex.free_symbols] <= [variable] and variable == "x":
            f1 = _sympy_expr_to_plot(ex)
            f2 = _sympy_expr_to_plot(res_obj)
            info["plot_hint"] = _make_mathplot_hint(
                title=f"Taylor 展开 (阶={order})",
                curves=[
                    {"fn": f1, "color": "#0284c7"},
                    {"fn": f2, "color": "#10b981"},
                ],
                x_domain=(-5.0, 5.0),
                caption=f"原函数（蓝）与 {order} 阶泰勒逼近（绿）",
            )
        return info

    if op == "solve":
        eqs_raw = payload.get("equations") or []
        if isinstance(eqs_raw, list) and len(eqs_raw) > 0:
            parsed_eqs = [_safe_parse(str(q), extra) for q in eqs_raw if str(q).strip()]
        else:
            raw_parts = [s.strip() for s in expr_raw.split(";") if s.strip()]
            parsed_eqs = [_safe_parse(s, extra) for s in raw_parts]
        vars_raw = payload.get("vars") or []
        if isinstance(vars_raw, list) and len(vars_raw) > 0:
            syms = [sp.Symbol(str(v).strip()) for v in vars_raw if str(v).strip()]
        else:
            sym_set = set()
            for q in parsed_eqs:
                sym_set.update(q.free_symbols)
            syms = sorted(sym_set, key=lambda s: s.name) or [var_sym]
        sol = sp.solve(parsed_eqs if len(parsed_eqs) > 1 else parsed_eqs[0], syms if len(syms) > 1 else syms[0])
        return {
            "result": str(sol),
            "latex": sp.latex(sol),
            "numeric": str(sp.N(sol, prec)) if sol else "",
        }

    if op == "ode":
        # Format like: y''(x) + 4*y(x) = cos(2*x)  or Derivative(y(x), x, 2) + y(x) = 0
        norm = expr_raw.replace("y''(x)", "Derivative(y(x), x, 2)").replace("y'(x)", "Derivative(y(x), x)")
        norm = norm.replace("y''", "Derivative(y(x), x, 2)").replace("y'", "Derivative(y(x), x)")
        if "y(" not in norm and "y" in norm:
            # careful replace standalone y if user wrote y' + 2*y = 0
            import re
            norm = re.sub(r"\by\b", "y(x)", norm)
        y_fn = sp.Function("y")
        loc = dict(_SAFE_LOCAL_DICT)
        loc["y"] = y_fn
        if "=" in norm and "==" not in norm:
            lhs_s, rhs_s = norm.split("=", 1)
            eq = sp.Eq(
                parse_expr(lhs_s, local_dict=loc, transformations=TRANSFORMATIONS),
                parse_expr(rhs_s, local_dict=loc, transformations=TRANSFORMATIONS),
            )
        else:
            eq = parse_expr(norm, local_dict=loc, transformations=TRANSFORMATIONS)
        sol = sp.dsolve(eq, y_fn(var_sym))
        return {
            "result": str(sol),
            "latex": sp.latex(sol),
            "numeric": "",
        }

    if op in ("laplace", "inv_laplace"):
        t_sym = sp.Symbol("t", positive=True)
        s_sym = sp.Symbol("s")
        loc = dict(_SAFE_LOCAL_DICT)
        loc["t"] = t_sym
        loc["s"] = s_sym
        ex = _safe_parse(expr_raw, loc)
        if op == "laplace":
            res_obj = sp.laplace_transform(ex, t_sym, s_sym, noconds=True)
        else:
            res_obj = sp.inverse_laplace_transform(ex, s_sym, t_sym)
        return _format_sym(res_obj, prec)

    if op == "matrix":
        sub = str(payload.get("matrix_op", "det") or "det").strip().lower()
        raw_a = payload.get("matrix_a") or [[1, 0], [0, 1]]
        raw_b = payload.get("matrix_b")
        mat_a = sp.Matrix([[_safe_parse(str(c)) for c in row] for row in raw_a])
        mat_b = sp.Matrix([[_safe_parse(str(c)) for c in row] for row in raw_b]) if raw_b else None

        if sub == "det":
            return _format_sym(mat_a.det(), prec)
        if sub == "inv":
            return _format_sym(mat_a.inv(), prec)
        if sub == "transpose":
            return _format_sym(mat_a.T, prec)
        if sub == "rank":
            return _format_sym(sp.Integer(mat_a.rank()), prec)
        if sub == "trace":
            return _format_sym(mat_a.trace(), prec)
        if sub == "rref":
            rref_m, pivots = mat_a.rref()
            return {
                "result": f"{rref_m} (pivots={pivots})",
                "latex": sp.latex(rref_m),
                "pivots": list(pivots),
            }
        if sub == "eigen":
            evs = mat_a.eigenvals()
            vecs = mat_a.eigenvects()
            return {
                "result": f"特征值: {evs}",
                "latex": sp.latex(evs),
                "eigenvectors_latex": sp.latex(vecs),
            }
        if sub == "lu":
            L, U, perm = mat_a.LUdecomposition()
            return {
                "result": f"L = {L}\nU = {U}",
                "latex": rf"L = {sp.latex(L)},\quad U = {sp.latex(U)}",
            }
        if sub == "qr":
            Q, R = mat_a.QRdecomposition()
            return {
                "result": f"Q = {Q}\nR = {R}",
                "latex": rf"Q = {sp.latex(Q)},\quad R = {sp.latex(R)}",
            }
        if sub in ("add", "sub", "mul", "solve") and mat_b is not None:
            if sub == "add":
                return _format_sym(mat_a + mat_b, prec)
            if sub == "sub":
                return _format_sym(mat_a - mat_b, prec)
            if sub == "mul":
                return _format_sym(mat_a * mat_b, prec)
            if sub == "solve":
                sol = mat_a.LUsolve(mat_b)
                return _format_sym(sol, prec)
        raise ValueError(f"不支持的矩阵运算: {sub}")

    if op == "stats":
        xs = [float(v) for v in (payload.get("data_x") or [])]
        ys = [float(v) for v in (payload.get("data_y") or [])]
        if len(xs) == 0:
            raise ValueError("统计数据 X 不能为空")
        xs_sorted = sorted(xs)
        n = len(xs)
        mean_x = statistics.fmean(xs)
        median_x = statistics.median(xs)
        stdev_x = statistics.stdev(xs) if n > 1 else 0.0
        var_x = stdev_x ** 2
        pstdev_x = statistics.pstdev(xs)
        q25 = xs_sorted[int(0.25 * (n - 1))]
        q75 = xs_sorted[int(0.75 * (n - 1))]
        res: dict[str, Any] = {
            "count": n,
            "sum": sum(xs),
            "mean": round(mean_x, 8),
            "median": round(median_x, 8),
            "min": xs_sorted[0],
            "max": xs_sorted[-1],
            "stdev_sample": round(stdev_x, 8),
            "stdev_pop": round(pstdev_x, 8),
            "variance": round(var_x, 8),
            "q1": q25,
            "q3": q75,
            "iqr": round(q75 - q25, 8),
        }
        if len(ys) == n and n >= 2:
            mean_y = statistics.fmean(ys)
            sxx = sum((x - mean_x) ** 2 for x in xs)
            sxy = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))
            syy = sum((y - mean_y) ** 2 for y in ys)
            slope = sxy / sxx if sxx > 0 else 0.0
            intercept = mean_y - slope * mean_x
            r = sxy / math.sqrt(sxx * syy) if sxx > 0 and syy > 0 else 0.0
            res["regression"] = {
                "slope": round(slope, 8),
                "intercept": round(intercept, 8),
                "r": round(r, 8),
                "r2": round(r * r, 8),
                "equation": f"y = {slope:.6g}x {'+' if intercept >= 0 else '-'} {abs(intercept):.6g}",
            }
            xmin, xmax = min(xs), max(xs)
            pad = (xmax - xmin) * 0.15 or 2.0
            pts = [{"x": float(x_v), "y": float(y_v), "color": "#ef4444"} for x_v, y_v in zip(xs, ys)]
            res["plot_hint"] = _make_mathplot_hint(
                title=res["regression"]["equation"],
                curves=[{"fn": f"{slope:.8g}*x + ({intercept:.8g})", "color": "#0284c7"}],
                x_domain=(xmin - pad, xmax + pad),
                caption=f"线性回归 {res['regression']['equation']} (R²={res['regression']['r2']:.4f})",
                points=pts,
            )
        else:
            vals_json = ", ".join(f'{{"index": {i + 1}, "value": {v}}}' for i, v in enumerate(xs))
            res["plot_hint"] = {
                "engine": "vega-lite",
                "title": "数据分布直方/柱状图",
                "code": f'{{"$schema":"https://vega.github.io/schema/vega-lite/v5.json","title":"统计数据分布 (n={n}, mean={res["mean"]})","data":{{"values":[{vals_json}]}},"mark":"bar","encoding":{{"x":{{"field":"index","type":"ordinal","title":"序号"}},"y":{{"field":"value","type":"quantitative","title":"数值"}}}}}}',
            }
        res["result"] = res.get("regression", {}).get("equation") or f"mean={res['mean']}, std={res['stdev_sample']}"
        return res

    raise ValueError(f"不支持的计算操作: {op}")
