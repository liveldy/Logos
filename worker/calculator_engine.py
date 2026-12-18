"""
SymPy-powered Unified High-Precision, Symbolic CAS, Matrix, Units/Constants,
and Step-by-Step Derivation Engine for 知明 Logos Scientific Calculator.
"""

from __future__ import annotations

import json
import math
import re
import statistics
from typing import Any

import sympy as sp
from sympy.integrals import manualintegrate
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)
from sympy.physics import units as u

TRANSFORMATIONS = standard_transformations + (
    implicit_multiplication_application,
    convert_xor,
)


def _split_top_level_args(inner: str) -> list[str]:
    args: list[str] = []
    depth_p = 0
    depth_b = 0
    depth_c = 0
    start = 0
    for idx, ch in enumerate(inner):
        if ch == "(":
            depth_p += 1
        elif ch == ")":
            depth_p = max(0, depth_p - 1)
        elif ch == "[":
            depth_b += 1
        elif ch == "]":
            depth_b = max(0, depth_b - 1)
        elif ch == "{":
            depth_c += 1
        elif ch == "}":
            depth_c = max(0, depth_c - 1)
        elif ch == "," and depth_p == 0 and depth_b == 0 and depth_c == 0:
            args.append(inner[start:idx].strip())
            start = idx + 1
    tail = inner[start:].strip()
    if tail or args:
        args.append(tail)
    return args


def _match_outer_call(expr: str) -> tuple[str, list[str]] | None:
    s = expr.strip()
    m = re.match(r"^([A-Za-z_][A-Za-z0-9_]*)\((.*)\)$", s, re.DOTALL)
    if not m:
        return None
    fn_name = m.group(1)
    open_idx = s.find("(")
    depth = 0
    for i in range(open_idx, len(s)):
        if s[i] == "(":
            depth += 1
        elif s[i] == ")":
            depth -= 1
            if depth == 0:
                if i == len(s) - 1:
                    return fn_name, _split_top_level_args(s[open_idx + 1 : -1])
                return None
    return None


def _build_trig_locals(angle_unit: str) -> dict[str, Any]:
    au = (angle_unit or "rad").strip().lower()
    if au == "deg":
        k = sp.pi / 180
        inv = sp.Integer(180) / sp.pi
        return {
            "sin": lambda v: sp.sin(v * k),
            "cos": lambda v: sp.cos(v * k),
            "tan": lambda v: sp.tan(v * k),
            "cot": lambda v: sp.cot(v * k),
            "sec": lambda v: sp.sec(v * k),
            "csc": lambda v: sp.csc(v * k),
            "asin": lambda v: sp.asin(v) * inv,
            "acos": lambda v: sp.acos(v) * inv,
            "atan": lambda v: sp.atan(v) * inv,
        }
    if au == "grad":
        k = sp.pi / 200
        inv = sp.Integer(200) / sp.pi
        return {
            "sin": lambda v: sp.sin(v * k),
            "cos": lambda v: sp.cos(v * k),
            "tan": lambda v: sp.tan(v * k),
            "cot": lambda v: sp.cot(v * k),
            "sec": lambda v: sp.sec(v * k),
            "csc": lambda v: sp.csc(v * k),
            "asin": lambda v: sp.asin(v) * inv,
            "acos": lambda v: sp.acos(v) * inv,
            "atan": lambda v: sp.atan(v) * inv,
        }
    return {
        "sin": sp.sin,
        "cos": sp.cos,
        "tan": sp.tan,
        "cot": sp.cot,
        "sec": sp.sec,
        "csc": sp.csc,
        "asin": sp.asin,
        "acos": sp.acos,
        "atan": sp.atan,
    }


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
    "phi": sp.GoldenRatio,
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
    "nCr": sp.binomial,
    "nPr": lambda n_v, r_v: sp.factorial(n_v) / sp.factorial(n_v - r_v),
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

# Physical units (SymPy Quantity objects)
_eV_unit = u.Quantity("eV")
_eV_unit.set_global_relative_scale_factor(sp.Rational("1.602176634e-19"), u.joule)
_keV_unit = u.Quantity("keV")
_keV_unit.set_global_relative_scale_factor(sp.Rational("1.602176634e-16"), u.joule)
_MeV_unit = u.Quantity("MeV")
_MeV_unit.set_global_relative_scale_factor(sp.Rational("1.602176634e-13"), u.joule)
_GeV_unit = u.Quantity("GeV")
_GeV_unit.set_global_relative_scale_factor(sp.Rational("1.602176634e-10"), u.joule)

_Wh_unit = u.Quantity("Wh")
_Wh_unit.set_global_relative_scale_factor(sp.Integer(3600), u.joule)
_kWh_unit = u.Quantity("kWh")
_kWh_unit.set_global_relative_scale_factor(sp.Integer(3600000), u.joule)

_cal_unit = u.Quantity("cal")
_cal_unit.set_global_relative_scale_factor(sp.Rational("4.184"), u.joule)
_kcal_unit = u.Quantity("kcal")
_kcal_unit.set_global_relative_scale_factor(sp.Rational("4184"), u.joule)

_tonne_unit = u.Quantity("tonne")
_tonne_unit.set_global_relative_scale_factor(sp.Integer(1000), u.kilogram)

_knot_unit = u.Quantity("knot")
_knot_unit.set_global_relative_scale_factor(sp.Rational("1852") / sp.Integer(3600), u.meter / u.second)

_mmHg_unit = u.Quantity("mmHg")
_mmHg_unit.set_global_relative_scale_factor(sp.Rational("133.322387415"), u.pascal)

_hp_unit = u.Quantity("hp")
_hp_unit.set_global_relative_scale_factor(sp.Rational("745.6998715822702"), u.watt)

_lbf_unit = u.Quantity("lbf")
_lbf_unit.set_global_relative_scale_factor(sp.Rational("4.4482216152605"), u.newton)

_dyn_unit = u.Quantity("dyn")
_dyn_unit.set_global_relative_scale_factor(sp.Rational("1e-5"), u.newton)

_oz_unit = u.Quantity("oz")
_oz_unit.set_global_relative_scale_factor(sp.Rational("1") / sp.Integer(16), u.pound)

_kW_unit = sp.Integer(1000) * u.watt
_MW_unit = sp.Integer(1000000) * u.watt

_bit_unit = u.Quantity("bit")
_byte_unit = u.Quantity("byte")
_byte_unit.set_global_relative_scale_factor(sp.Integer(8), _bit_unit)
_KB_unit = u.Quantity("KB")
_KB_unit.set_global_relative_scale_factor(sp.Integer(8000), _bit_unit)
_MB_unit = u.Quantity("MB")
_MB_unit.set_global_relative_scale_factor(sp.Integer(8000000), _bit_unit)
_GB_unit = u.Quantity("GB")
_GB_unit.set_global_relative_scale_factor(sp.Integer(8000000000), _bit_unit)
_TB_unit = u.Quantity("TB")
_TB_unit.set_global_relative_scale_factor(sp.Integer(8000000000000), _bit_unit)

_UNIT_MAP: dict[str, tuple[Any, str]] = {
    "m": (u.meter, r"\mathrm{m}"),
    "meter": (u.meter, r"\mathrm{m}"),
    "km": (u.kilometer, r"\mathrm{km}"),
    "cm": (u.centimeter, r"\mathrm{cm}"),
    "mm": (u.millimeter, r"\mathrm{mm}"),
    "um": (u.micrometer, r"\mu\mathrm{m}"),
    "nm": (u.nanometer, r"\mathrm{nm}"),
    "inch": (u.inch, r"\mathrm{in}"),
    "ft": (u.foot, r"\mathrm{ft}"),
    "yard": (u.yard, r"\mathrm{yd}"),
    "mile": (u.mile, r"\mathrm{mi}"),
    "kg": (u.kilogram, r"\mathrm{kg}"),
    "g": (u.gram, r"\mathrm{g}"),
    "mg": (u.milligram, r"\mathrm{mg}"),
    "tonne": (_tonne_unit, r"\mathrm{t}"),
    "lb": (u.pound, r"\mathrm{lb}"),
    "oz": (_oz_unit, r"\mathrm{oz}"),
    "s": (u.second, r"\mathrm{s}"),
    "sec": (u.second, r"\mathrm{s}"),
    "ms": (u.millisecond, r"\mathrm{ms}"),
    "us": (u.microsecond, r"\mu\mathrm{s}"),
    "minute": (u.minute, r"\mathrm{min}"),
    "min": (u.minute, r"\mathrm{min}"),
    "hour": (u.hour, r"\mathrm{h}"),
    "h": (u.hour, r"\mathrm{h}"),
    "day": (u.day, r"\mathrm{d}"),
    "week": (sp.Integer(7) * u.day, r"\mathrm{week}"),
    "K": (u.kelvin, r"\mathrm{K}"),
    "J": (u.joule, r"\mathrm{J}"),
    "kJ": (sp.Integer(1000) * u.joule, r"\mathrm{kJ}"),
    "MJ": (sp.Integer(1000000) * u.joule, r"\mathrm{MJ}"),
    "cal": (_cal_unit, r"\mathrm{cal}"),
    "kcal": (_kcal_unit, r"\mathrm{kcal}"),
    "Wh": (_Wh_unit, r"\mathrm{Wh}"),
    "kWh": (_kWh_unit, r"\mathrm{kWh}"),
    "eV": (_eV_unit, r"\mathrm{eV}"),
    "keV": (_keV_unit, r"\mathrm{keV}"),
    "MeV": (_MeV_unit, r"\mathrm{MeV}"),
    "GeV": (_GeV_unit, r"\mathrm{GeV}"),
    "W": (u.watt, r"\mathrm{W}"),
    "kW": (_kW_unit, r"\mathrm{kW}"),
    "MW": (_MW_unit, r"\mathrm{MW}"),
    "hp": (_hp_unit, r"\mathrm{hp}"),
    "Pa": (u.pascal, r"\mathrm{Pa}"),
    "kPa": (sp.Integer(1000) * u.pascal, r"\mathrm{kPa}"),
    "MPa": (sp.Integer(1000000) * u.pascal, r"\mathrm{MPa}"),
    "bar": (u.bar, r"\mathrm{bar}"),
    "atm": (u.atmosphere, r"\mathrm{atm}"),
    "psi": (u.psi, r"\mathrm{psi}"),
    "mmHg": (_mmHg_unit, r"\mathrm{mmHg}"),
    "N": (u.newton, r"\mathrm{N}"),
    "kN": (sp.Integer(1000) * u.newton, r"\mathrm{kN}"),
    "mN": (sp.Rational(1, 1000) * u.newton, r"\mathrm{mN}"),
    "lbf": (_lbf_unit, r"\mathrm{lbf}"),
    "dyn": (_dyn_unit, r"\mathrm{dyn}"),
    "rad": (u.radian, r"\mathrm{rad}"),
    "deg": (u.degree, r"\mathrm{deg}"),
    "L": (u.liter, r"\mathrm{L}"),
    "mL": (u.milliliter, r"\mathrm{mL}"),
    "V": (u.volt, r"\mathrm{V}"),
    "mV": (sp.Rational(1, 1000) * u.volt, r"\mathrm{mV}"),
    "kV": (sp.Integer(1000) * u.volt, r"\mathrm{kV}"),
    "A": (u.ampere, r"\mathrm{A}"),
    "mA": (sp.Rational(1, 1000) * u.ampere, r"\mathrm{mA}"),
    "ohm": (u.ohm, r"\Omega"),
    "F": (u.farad, r"\mathrm{F}"),
    "Hz": (u.hertz, r"\mathrm{Hz}"),
    "kHz": (sp.Integer(1000) * u.hertz, r"\mathrm{kHz}"),
    "MHz": (sp.Integer(1000000) * u.hertz, r"\mathrm{MHz}"),
    "GHz": (sp.Integer(1000000000) * u.hertz, r"\mathrm{GHz}"),
    "knot": (_knot_unit, r"\mathrm{knot}"),
    "bit": (_bit_unit, r"\mathrm{bit}"),
    "byte": (_byte_unit, r"\mathrm{B}"),
    "B": (_byte_unit, r"\mathrm{B}"),
    "KB": (_KB_unit, r"\mathrm{KB}"),
    "MB": (_MB_unit, r"\mathrm{MB}"),
    "GB": (_GB_unit, r"\mathrm{GB}"),
    "TB": (_TB_unit, r"\mathrm{TB}"),
}

_PHYSICAL_CONSTANTS: dict[str, tuple[Any, str, str]] = {
    "c": (sp.Float("299792458") * u.meter / u.second, r"c = 2.99792458\times 10^8\,\mathrm{m/s}", "真空光速 c"),
    "c_0": (sp.Float("299792458") * u.meter / u.second, r"c_0 = 2.99792458\times 10^8\,\mathrm{m/s}", "真空光速 c_0"),
    "h": (sp.Float("6.62607015e-34") * u.joule * u.second, r"h = 6.62607015\times 10^{-34}\,\mathrm{J\cdot s}", "普朗克常数 h"),
    "hbar": (sp.Float("1.054571817e-34") * u.joule * u.second, r"\hbar = 1.054571817\times 10^{-34}\,\mathrm{J\cdot s}", "约化普朗克常数 ħ"),
    "G": (sp.Float("6.67430e-11") * u.meter**3 / (u.kilogram * u.second**2), r"G = 6.67430\times 10^{-11}\,\mathrm{m^3/(kg\cdot s^2)}", "万有引力常数 G"),
    "g_0": (sp.Float("9.80665") * u.meter / u.second**2, r"g_0 = 9.80665\,\mathrm{m/s^2}", "标准重力加速度 g_0"),
    "k_B": (sp.Float("1.380649e-23") * u.joule / u.kelvin, r"k_B = 1.380649\times 10^{-23}\,\mathrm{J/K}", "玻尔兹曼常数 k_B"),
    "kB": (sp.Float("1.380649e-23") * u.joule / u.kelvin, r"k_B = 1.380649\times 10^{-23}\,\mathrm{J/K}", "玻尔兹曼常数 k_B"),
    "N_A": (sp.Float("6.02214076e23") / u.mole, r"N_A = 6.02214076\times 10^{23}\,\mathrm{mol^{-1}}", "阿伏伽德罗常数 N_A"),
    "NA": (sp.Float("6.02214076e23") / u.mole, r"N_A = 6.02214076\times 10^{23}\,\mathrm{mol^{-1}}", "阿伏伽德罗常数 N_A"),
    "R": (sp.Float("8.314462618") * u.joule / (u.mole * u.kelvin), r"R = 8.314462618\,\mathrm{J/(mol\cdot K)}", "摩尔气体常数 R"),
    "e_q": (sp.Float("1.602176634e-19") * u.coulomb, r"e_q = 1.602176634\times 10^{-19}\,\mathrm{C}", "元电荷 e_q"),
    "q_e": (sp.Float("1.602176634e-19") * u.coulomb, r"q_e = 1.602176634\times 10^{-19}\,\mathrm{C}", "元电荷 q_e"),
    "m_e": (sp.Float("9.1093837015e-31") * u.kilogram, r"m_e = 9.1093837015\times 10^{-31}\,\mathrm{kg}", "电子静质量 m_e"),
    "me": (sp.Float("9.1093837015e-31") * u.kilogram, r"m_e = 9.1093837015\times 10^{-31}\,\mathrm{kg}", "电子静质量 m_e"),
    "m_p": (sp.Float("1.67262192369e-27") * u.kilogram, r"m_p = 1.67262192369\times 10^{-27}\,\mathrm{kg}", "质子静质量 m_p"),
    "mp": (sp.Float("1.67262192369e-27") * u.kilogram, r"m_p = 1.67262192369\times 10^{-27}\,\mathrm{kg}", "质子静质量 m_p"),
    "eps_0": (sp.Float("8.8541878128e-12") * u.farad / u.meter, r"\varepsilon_0 = 8.8541878128\times 10^{-12}\,\mathrm{F/m}", "真空介电常数 ε_0"),
    "epsilon_0": (sp.Float("8.8541878128e-12") * u.farad / u.meter, r"\varepsilon_0 = 8.8541878128\times 10^{-12}\,\mathrm{F/m}", "真空介电常数 ε_0"),
    "mu_0": (sp.Float("1.25663706212e-6") * u.newton / (u.ampere**2), r"\mu_0 = 1.25663706212\times 10^{-6}\,\mathrm{N/A^2}", "真空磁导率 μ_0"),
    "sigma_sb": (sp.Float("5.670374419e-8") * u.watt / (u.meter**2 * u.kelvin**4), r"\sigma = 5.670374419\times 10^{-8}\,\mathrm{W/(m^2\cdot K^4)}", "斯特藩-玻尔兹曼常数 σ"),
}


def _safe_parse(expr_str: str, extra_locals: dict[str, Any] | None = None, angle_unit: str = "rad") -> sp.Expr:
    text = str(expr_str or "").strip()
    if not text:
        raise ValueError("表达式不能为空")
    if "__" in text or "import " in text or "lambda " in text:
        raise ValueError("不允许包含受限关键字")
    loc = dict(_SAFE_LOCAL_DICT)
    loc.update(_build_trig_locals(angle_unit))
    if extra_locals:
        loc.update(extra_locals)
    text = text.replace("×", "*").replace("÷", "/").replace("−", "-").replace("π", "pi").replace("√", "sqrt")
    text = re.sub(r"(\d(?:\.\d+)?)\s*%(?!\s*\d)", r"(\1*0.01)", text)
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
        if expr_obj.has(u.Quantity):
            return None
        syms = sorted([str(s) for s in expr_obj.free_symbols])
        if syms == ["x"] or (variable == "x" and len(syms) == 1):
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


def _rule_step_lines(rule: Any, depth: int = 0) -> list[dict[str, str]]:
    if rule is None or depth > 6:
        return []
    steps: list[dict[str, str]] = []
    cls_name = type(rule).__name__
    try:
        integrand_ltx = sp.latex(rule.integrand)
        var_ltx = sp.latex(rule.variable)
    except Exception:
        integrand_ltx = str(getattr(rule, "integrand", ""))
        var_ltx = str(getattr(rule, "variable", "x"))

    if cls_name == "PartsRule":
        steps.append({
            "title": "分部积分法：∫ u dv = uv - ∫ v du",
            "latex": rf"\int {integrand_ltx}\,d{var_ltx},\quad u = {sp.latex(rule.u)},\; dv = {sp.latex(rule.dv)}\,d{var_ltx}",
        })
        steps.extend(_rule_step_lines(getattr(rule, "v_step", None), depth + 1))
        steps.extend(_rule_step_lines(getattr(rule, "second_step", None), depth + 1))
    elif cls_name == "URule":
        steps.append({
            "title": "换元积分法（凑微分）",
            "latex": rf"\text{令 } {sp.latex(rule.u_var)} = {sp.latex(rule.u_func)} \implies \int {integrand_ltx}\,d{var_ltx}",
        })
        steps.extend(_rule_step_lines(getattr(rule, "substep", None), depth + 1))
    elif cls_name == "AddRule":
        steps.append({
            "title": "积分线性可加性拆分",
            "latex": rf"\int \left({integrand_ltx}\right) d{var_ltx} = \sum \int f_i({var_ltx})\,d{var_ltx}",
        })
        for sub in getattr(rule, "substeps", [])[:4]:
            steps.extend(_rule_step_lines(sub, depth + 1))
    elif cls_name == "ConstantTimesRule":
        steps.append({
            "title": "提取常数因子",
            "latex": rf"\int {sp.latex(rule.constant)} \cdot \left({sp.latex(rule.other)}\right) d{var_ltx} = {sp.latex(rule.constant)} \int {sp.latex(rule.other)}\,d{var_ltx}",
        })
        steps.extend(_rule_step_lines(getattr(rule, "substep", None), depth + 1))
    elif cls_name in ("PowerRule", "ExpRule", "SinRule", "CosRule", "ReciprocalRule", "ArctanRule", "TrigRule"):
        steps.append({
            "title": f"应用基本积分公式 ({cls_name})",
            "latex": rf"\int {integrand_ltx}\,d{var_ltx}",
        })
    return steps


def _parse_unit_expr(unit_str: str) -> tuple[Any, str]:
    s = (unit_str or "").strip()
    if not s:
        raise ValueError("目标单位不能为空")
    s_norm = s.replace("·", "*").replace("⋅", "*").replace("²", "^2").replace("³", "^3")
    loc: dict[str, Any] = {k: v[0] for k, v in _UNIT_MAP.items()}
    expr = parse_expr(s_norm, local_dict=loc, transformations=TRANSFORMATIONS)
    return expr, s


def _handle_affine_temp(expr_str: str, target_unit: str) -> tuple[float, str, list[dict[str, str]]] | None:
    m = re.match(r"^\s*([+-]?\d+(?:\.\d+)?)\s*\*?\s*(degC|degF|K)\s*$", expr_str, re.I)
    tu = target_unit.strip()
    if not m or tu.lower() not in ("degc", "degf", "k"):
        return None
    val = float(m.group(1))
    src = m.group(2)
    sl = src.lower()
    tl = tu.lower()
    steps = [{"title": "识别温标输入", "latex": rf"T = {val}\,\mathrm{{{src}}}"}]
    if sl == "degc":
        kelvin = val + 273.15
        if sl != tl:
            steps.append({"title": "转换至热力学开尔文温标", "latex": rf"T_K = {val} + 273.15 = {kelvin:.6g}\,\mathrm{{K}}"})
    elif sl == "degf":
        kelvin = (val - 32.0) * 5.0 / 9.0 + 273.15
        steps.append({"title": "华氏度转开尔文", "latex": rf"T_K = \frac{{({val} - 32)\times 5}}{{9}} + 273.15 = {kelvin:.6g}\,\mathrm{{K}}"})
    else:
        kelvin = val

    if tl == "k":
        out_val, out_u = kelvin, "K"
    elif tl == "degc":
        out_val, out_u = kelvin - 273.15, "degC"
        steps.append({"title": "换算至摄氏温标", "latex": rf"T_C = {kelvin:.6g} - 273.15 = {out_val:.6g}\,^\circ\mathrm{{C}}"})
    else:
        out_val, out_u = (kelvin - 273.15) * 9.0 / 5.0 + 32.0, "degF"
        steps.append({"title": "换算至华氏温标", "latex": rf"T_F = {kelvin - 273.15:.6g}\times\frac{{9}}{{5}} + 32 = {out_val:.6g}\,^\circ\mathrm{{F}}"})
    return round(out_val, 10), out_u, steps


def _pick_common_unit_and_convert(qty: Any, unit_mode: str = "common") -> tuple[Any, str, str]:
    si_base = u.convert_to(qty, [u.meter, u.kilogram, u.second, u.ampere, u.kelvin, u.mole])
    num, unit_part = si_base.as_coeff_Mul()
    if not unit_part.has(u.Quantity):
        val_f = float(si_base.evalf())
        return si_base, str(round(val_f, 12)), ""

    # Determine SI dimension string smoothly
    try:
        mag = abs(float(num.evalf()))
    except Exception:
        mag = 1.0

    candidates: list[tuple[Any, str, str]] = []
    # Match against common physical dimensions cleanly
    unit_sig = sp.simplify(unit_part)
    dim_map: list[tuple[Any, list[tuple[Any, str, str]]]] = [
        (u.meter, [(u.kilometer, "km", r"\mathrm{km}"), (u.meter, "m", r"\mathrm{m}"), (u.centimeter, "cm", r"\mathrm{cm}"), (u.millimeter, "mm", r"\mathrm{mm}"), (u.micrometer, "um", r"\mu\mathrm{m}"), (u.nanometer, "nm", r"\mathrm{nm}")]),
        (u.kilogram, [(_tonne_unit, "tonne", r"\mathrm{t}"), (u.kilogram, "kg", r"\mathrm{kg}"), (u.gram, "g", r"\mathrm{g}"), (u.milligram, "mg", r"\mathrm{mg}")]),
        (u.second, [(u.hour, "h", r"\mathrm{h}"), (u.minute, "min", r"\mathrm{min}"), (u.second, "s", r"\mathrm{s}"), (u.millisecond, "ms", r"\mathrm{ms}")]),
        (u.meter / u.second, [(u.kilometer / u.hour, "km/h", r"\mathrm{km/h}"), (u.meter / u.second, "m/s", r"\mathrm{m/s}")]),
        (u.meter / u.second**2, [(u.meter / u.second**2, "m/s^2", r"\mathrm{m/s^2}")]),
        (u.newton, [(sp.Integer(1000) * u.newton, "kN", r"\mathrm{kN}"), (u.newton, "N", r"\mathrm{N}"), (sp.Rational(1, 1000) * u.newton, "mN", r"\mathrm{mN}")]),
        (u.joule, [(_kWh_unit, "kWh", r"\mathrm{kWh}"), (sp.Integer(1000000) * u.joule, "MJ", r"\mathrm{MJ}"), (sp.Integer(1000) * u.joule, "kJ", r"\mathrm{kJ}"), (u.joule, "J", r"\mathrm{J}"), (_MeV_unit, "MeV", r"\mathrm{MeV}"), (_eV_unit, "eV", r"\mathrm{eV}")]),
        (u.watt, [(_MW_unit, "MW", r"\mathrm{MW}"), (_kW_unit, "kW", r"\mathrm{kW}"), (u.watt, "W", r"\mathrm{W}")]),
        (u.pascal, [(sp.Integer(1000000) * u.pascal, "MPa", r"\mathrm{MPa}"), (sp.Integer(1000) * u.pascal, "kPa", r"\mathrm{kPa}"), (u.pascal, "Pa", r"\mathrm{Pa}")]),
        (u.hertz, [(sp.Integer(1000000000) * u.hertz, "GHz", r"\mathrm{GHz}"), (sp.Integer(1000000) * u.hertz, "MHz", r"\mathrm{MHz}"), (sp.Integer(1000) * u.hertz, "kHz", r"\mathrm{kHz}"), (u.hertz, "Hz", r"\mathrm{Hz}")]),
        (_bit_unit, [(_TB_unit, "TB", r"\mathrm{TB}"), (_GB_unit, "GB", r"\mathrm{GB}"), (_MB_unit, "MB", r"\mathrm{MB}"), (_KB_unit, "KB", r"\mathrm{KB}"), (_byte_unit, "byte", r"\mathrm{B}"), (_bit_unit, "bit", r"\mathrm{bit}")]),
    ]

    if unit_mode == "si":
        candidates = [(ref, str(ref), sp.latex(ref)) for ref, _ in dim_map if u.convert_to(unit_sig, ref).free_symbols == set()]
    else:
        for ref, opts in dim_map:
            try:
                ratio = u.convert_to(unit_sig, ref) / ref
                if not ratio.has(u.Quantity):
                    candidates = opts
                    break
            except Exception:
                continue

    if candidates:
        best = candidates[0]
        if unit_mode == "common":
            for cand in candidates:
                try:
                    conv = u.convert_to(qty, cand[0]) / cand[0]
                    cval = abs(float(conv.evalf()))
                    if 0.1 <= cval < 10000:
                        best = cand
                        break
                    if cval >= 1e-3:
                        best = cand
                except Exception:
                    continue
        else:
            best = candidates[-1]
        conv_num = float((u.convert_to(qty, best[0]) / best[0]).evalf())
        val_fmt = f"{conv_num:.10g}"
        return u.convert_to(qty, best[0]), f"{val_fmt} {best[1]}", rf"{val_fmt}\,\mathrm{{{best[1]}}}"

    # Fallback generic SI string
    s_qty = str(si_base.evalf(12))
    return si_base, s_qty, sp.latex(si_base.evalf(12))


def _evaluate_physical_expression(
    expr_str: str, target_unit: str, unit_mode: str, angle_unit: str, prec: int, show_steps: bool
) -> dict[str, Any] | None:
    if target_unit:
        aff = _handle_affine_temp(expr_str, target_unit)
        if aff:
            val, out_u, st = aff
            u_ltx = r"^\circ\mathrm{C}" if out_u == "degC" else (r"^\circ\mathrm{F}" if out_u == "degF" else r"\mathrm{K}")
            ltx = rf"{val}\,{u_ltx}"
            res = {"result": f"{val} {out_u}", "latex": ltx, "numeric": str(val), "unit": out_u, "engine": "sympy-units"}
            if show_steps:
                res["steps"] = st
            return res

    text = (
        expr_str.replace("×", "*")
        .replace("÷", "/")
        .replace("−", "-")
        .replace("π", "pi")
        .replace("km/h", "km/hour")
        .replace("mph", "mile/hour")
    )
    text = re.sub(r"(\d(?:\.\d+)?)\s*%(?!\s*\d)", r"(\1*0.01)", text)

    # Detect whether expression explicitly references unit identifiers or physical constants AFTER normalization
    tokens = set(re.findall(r"\b[A-Za-z_][A-Za-z0-9_]*\b", text))
    has_units = bool(tokens & set(_UNIT_MAP.keys()))
    has_consts = bool(tokens & set(_PHYSICAL_CONSTANTS.keys()))
    if not has_units and not has_consts and not target_unit:
        return None

    loc: dict[str, Any] = dict(_SAFE_LOCAL_DICT)
    loc.update(_build_trig_locals(angle_unit))
    used_consts: list[str] = []
    for cname, (cval, cltx, cname_zh) in _PHYSICAL_CONSTANTS.items():
        if cname in tokens:
            loc[cname] = cval
            used_consts.append(cltx)
    for uname, (uval, _) in _UNIT_MAP.items():
        if uname in tokens:
            loc[uname] = uval

    parsed = parse_expr(
        text,
        local_dict=loc,
        transformations=TRANSFORMATIONS,
    )
    if not parsed.has(u.Quantity) and not target_unit:
        # Pure dimensionless result from constants cancellation (e.g., hbar/hbar) or pure numbers
        if not has_consts:
            return None

    steps: list[dict[str, str]] = []
    if show_steps:
        steps.append({"title": "解析物理量与数学表达式", "latex": sp.latex(parsed)})
        if used_consts:
            steps.append({"title": "代入 CODATA 物理常数", "latex": r",\quad ".join(used_consts[:4])})

    if target_unit:
        t_u_expr, t_label = _parse_unit_expr(target_unit)
        converted = u.convert_to(parsed, t_u_expr)
        coeff = converted / t_u_expr
        if coeff.has(u.Quantity):
            raise ValueError(f"无法将表达式量纲转换为目标单位: {target_unit}")
        num_val = float(coeff.evalf(prec))
        num_str = f"{num_val:.12g}"
        if show_steps:
            si_mid = u.convert_to(parsed, [u.meter, u.kilogram, u.second, u.ampere, u.kelvin, u.mole, _bit_unit])
            steps.append({"title": "统一化简至国际标准单位 (SI)", "latex": sp.latex(si_mid.evalf(10))})
            steps.append({"title": f"换算至指定输出单位 ({t_label})", "latex": rf"{num_str}\,\mathrm{{{t_label}}}"})
        res: dict[str, Any] = {
            "result": f"{num_str} {t_label}",
            "latex": rf"{num_str}\,\mathrm{{{t_label}}}",
            "numeric": num_str,
            "unit": t_label,
            "engine": "sympy-units",
        }
        if show_steps:
            res["steps"] = steps
        return res

    _, out_text, out_latex = _pick_common_unit_and_convert(parsed, unit_mode)
    if show_steps:
        si_mid = u.convert_to(parsed, [u.meter, u.kilogram, u.second, u.ampere, u.kelvin, u.mole])
        steps.append({"title": "统一量纲并整理为常用单位输出", "latex": rf"{sp.latex(si_mid.evalf(10))} = {out_latex}"})
    res = {
        "result": out_text,
        "latex": out_latex,
        "numeric": out_text.split(" ")[0],
        "unit": out_text.split(" ", 1)[1] if " " in out_text else "",
        "engine": "sympy-units",
    }
    if show_steps:
        res["steps"] = steps
    return res


def _rref_steps_latex(mat: sp.Matrix) -> tuple[sp.Matrix, list[int], list[dict[str, str]]]:
    m = mat.copy()
    rows, cols = m.rows, m.cols
    pivots: list[int] = []
    steps: list[dict[str, str]] = [
        {"title": "写出增广/原始矩阵 A", "latex": sp.latex(m)}
    ]
    r = 0
    for c in range(cols):
        if r >= rows:
            break
        piv = None
        for i in range(r, rows):
            if sp.simplify(m[i, c]) != 0:
                piv = i
                break
        if piv is None:
            continue
        if piv != r:
            m.row_swap(r, piv)
            steps.append({"title": f"交换第 {r+1} 行与第 {piv+1} 行", "latex": sp.latex(m)})
        pv = m[r, c]
        if sp.simplify(pv - 1) != 0:
            m.row_op(r, lambda v, _: sp.simplify(v / pv))
            steps.append({"title": f"第 {r+1} 行除以主元 {sp.latex(pv)} 归一化", "latex": sp.latex(m)})
        changed = False
        for i in range(rows):
            if i == r:
                continue
            fac = m[i, c]
            if sp.simplify(fac) != 0:
                m.row_op(i, lambda v, j, r_idx=r, f=fac: sp.simplify(v - f * m[r_idx, j]))
                changed = True
        if changed:
            steps.append({"title": f"以第 {r+1} 行主元消去第 {c+1} 列其余元素", "latex": sp.latex(m)})
        pivots.append(c)
        r += 1
    return m, pivots, steps


def eval_calculator(payload: dict[str, Any]) -> dict[str, Any]:
    op = str(payload.get("op", "eval") or "eval").strip().lower()
    expr_raw = str(payload.get("expr", "") or "").strip()
    variable = str(payload.get("variable", "x") or "x").strip() or "x"
    angle_unit = str(payload.get("angle_unit", "rad") or "rad").strip().lower()
    target_unit = str(payload.get("target_unit", "") or "").strip()
    unit_mode = str(payload.get("unit_mode", "common") or "common").strip().lower()
    show_steps = bool(payload.get("show_steps", False))
    prec = int(payload.get("precision", 20) or 20)
    prec = max(6, min(prec, 100))
    var_sym = sp.Symbol(variable)
    extra = {variable: var_sym}

    # Support inline `expr -> unit` or `expr in unit` syntax seamlessly
    if op == "eval" and not target_unit:
        if "->" in expr_raw:
            parts = expr_raw.rsplit("->", 1)
            if len(parts) == 2 and parts[1].strip():
                expr_raw = parts[0].strip()
                target_unit = parts[1].strip()
        else:
            m_in = re.match(r"^(.*?)\s+\bin\s+([A-Za-z0-9_/*^\-]+)\s*$", expr_raw)
            if m_in and (m_in.group(2).lower() in ("hex", "bin", "oct", "dec") or m_in.group(2) in _UNIT_MAP or any(u_ch in m_in.group(2) for u_ch in ("/", "^"))):
                expr_raw = m_in.group(1).strip()
                target_unit = m_in.group(2).strip()

    # Unified expression auto-dispatch when op == "eval"
    if op == "eval":
        call = _match_outer_call(expr_raw)
        if call:
            fn, args = call
            fl = fn.lower()
            if fl == "diff" and len(args) >= 1:
                p2 = {
                    "op": "diff",
                    "expr": args[0],
                    "variable": args[1] if len(args) >= 2 and args[1] else "x",
                    "order": int(args[2]) if len(args) >= 3 and args[2].isdigit() else 1,
                    "point": args[3] if len(args) >= 4 else "",
                    "precision": prec,
                    "angle_unit": angle_unit,
                    "show_steps": show_steps,
                }
                return eval_calculator(p2)
            if fl in ("integrate", "int") and len(args) >= 1:
                p2 = {
                    "op": "integrate",
                    "expr": args[0],
                    "variable": args[1] if len(args) >= 2 and args[1] else "x",
                    "lower": args[2] if len(args) >= 3 else "",
                    "upper": args[3] if len(args) >= 4 else "",
                    "precision": prec,
                    "angle_unit": angle_unit,
                    "show_steps": show_steps,
                }
                return eval_calculator(p2)
            if fl in ("limit", "lim") and len(args) >= 1:
                p2 = {
                    "op": "limit",
                    "expr": args[0],
                    "variable": args[1] if len(args) >= 2 and args[1] else "x",
                    "point": args[2] if len(args) >= 3 and args[2] else "0",
                    "direction": args[3] if len(args) >= 4 and args[3] else "+-",
                    "precision": prec,
                    "angle_unit": angle_unit,
                    "show_steps": show_steps,
                }
                return eval_calculator(p2)
            if fl in ("sum", "prod") and len(args) >= 4:
                return eval_calculator({
                    "op": fl,
                    "expr": args[0],
                    "variable": args[1] or "k",
                    "lower": args[2],
                    "upper": args[3],
                    "precision": prec,
                    "angle_unit": angle_unit,
                    "show_steps": show_steps,
                })
            if fl == "taylor" and len(args) >= 1:
                return eval_calculator({
                    "op": "taylor",
                    "expr": args[0],
                    "variable": args[1] if len(args) >= 2 and args[1] else "x",
                    "point": args[2] if len(args) >= 3 and args[2] else "0",
                    "order": int(args[3]) if len(args) >= 4 and args[3].isdigit() else 5,
                    "precision": prec,
                    "angle_unit": angle_unit,
                    "show_steps": show_steps,
                })
            if fl == "solve" and len(args) >= 1:
                return eval_calculator({
                    "op": "solve",
                    "expr": args[0],
                    "variable": args[1] if len(args) >= 2 and args[1] else "x",
                    "precision": prec,
                    "show_steps": show_steps,
                })
            if fl in ("ode", "dsolve") and len(args) >= 1:
                return eval_calculator({
                    "op": "ode",
                    "expr": args[0],
                    "variable": args[1] if len(args) >= 2 and args[1] else "x",
                    "precision": prec,
                    "show_steps": show_steps,
                })
            if fl in ("laplace", "inv_laplace", "ilaplace") and len(args) >= 1:
                mapped = "inv_laplace" if fl in ("inv_laplace", "ilaplace") else "laplace"
                return eval_calculator({
                    "op": mapped,
                    "expr": args[0],
                    "variable": args[1] if len(args) >= 2 and args[1] else ("t" if mapped == "laplace" else "s"),
                    "precision": prec,
                    "show_steps": show_steps,
                })
            if fl in ("simplify", "factor", "expand", "apart", "trigsimp") and len(args) >= 1:
                return eval_calculator({
                    "op": fl,
                    "expr": args[0],
                    "variable": args[1] if len(args) >= 2 and args[1] else "x",
                    "precision": prec,
                    "angle_unit": angle_unit,
                    "show_steps": show_steps,
                })
            if fl in ("det", "inv", "transpose", "t", "rank", "trace", "tr", "rref", "eigen", "eig", "lu", "qr", "linsolve"):
                mop = {"t": "transpose", "tr": "trace", "eig": "eigen", "linsolve": "solve"}.get(fl, fl)
                mat_a = json.loads(args[0])
                mat_b = json.loads(args[1]) if len(args) >= 2 and args[1].strip().startswith("[") else None
                return eval_calculator({
                    "op": "matrix",
                    "matrix_op": mop,
                    "matrix_a": [[str(c) for c in row] for row in mat_a],
                    "matrix_b": [[str(c) for c in row] for row in mat_b] if mat_b else None,
                    "precision": prec,
                    "show_steps": show_steps,
                })
            if fl in ("mean", "median", "std", "var", "stats", "linreg"):
                xs = [float(v) for v in json.loads(args[0])]
                ys = [float(v) for v in json.loads(args[1])] if len(args) >= 2 and args[1].strip().startswith("[") else []
                return eval_calculator({
                    "op": "stats",
                    "data_x": xs,
                    "data_y": ys,
                    "show_steps": show_steps,
                })

            if fl in ("hex", "bin", "oct", "dec") and len(args) >= 1:
                return eval_calculator({
                    "op": "eval",
                    "expr": args[0],
                    "precision": prec,
                    "angle_unit": angle_unit,
                    "target_unit": fl,
                    "show_steps": show_steps,
                })
            if fl in ("fv", "emi", "pv") and len(args) >= 3:
                p_v = float(_safe_parse(args[0], extra, angle_unit).evalf())
                r_raw = args[1].strip()
                r_v = float(_safe_parse(r_raw[:-1], extra, angle_unit).evalf()) / 100.0 if r_raw.endswith("%") else float(_safe_parse(r_raw, extra, angle_unit).evalf())
                if r_v > 0.5 and not r_raw.endswith("%") and float(r_raw) >= 1:
                    r_v = r_v / 100.0
                y_v = float(_safe_parse(args[2], extra, angle_unit).evalf())
                n_v = max(1.0, float(_safe_parse(args[3], extra, angle_unit).evalf())) if len(args) >= 4 and args[3] else 12.0
                if fl == "fv":
                    val_f = p_v * math.pow(1 + r_v / n_v, n_v * y_v)
                    ltx_f = rf"FV = {p_v:.2f}\left(1 + \frac{{{r_v:.4f}}}{{{int(n_v)}}}\right)^{{{int(n_v)}\times {y_v}}} = {val_f:.2f}"
                    st_f = [
                        {"title": "代入复利终值公式 FV = P(1 + r/n)^{nt}", "latex": rf"FV = {p_v:.2f}\left(1 + \frac{{{r_v:.4f}}}{{{int(n_v)}}}\right)^{{{int(n_v) * y_v:.4g}}}"},
                        {"title": "求得复利终值与总收益", "latex": rf"FV = {val_f:.2f},\quad \Delta = {(val_f - p_v):.2f}"},
                    ]
                elif fl == "pv":
                    val_f = p_v / math.pow(1 + r_v / n_v, n_v * y_v)
                    ltx_f = rf"PV = \frac{{{p_v:.2f}}}{{\left(1 + \frac{{{r_v:.4f}}}{{{int(n_v)}}}\right)^{{{int(n_v)}\times {y_v}}}}} = {val_f:.2f}"
                    st_f = [{"title": "现值折现计算", "latex": ltx_f}]
                else:
                    months = max(1, round(y_v * 12))
                    mr = r_v / 12.0
                    val_f = (p_v * mr * math.pow(1 + mr, months)) / (math.pow(1 + mr, months) - 1) if mr > 0 else p_v / months
                    ltx_f = rf"\mathrm{{EMI}} = \frac{{{p_v:.2f}\cdot {mr:.6f}(1+{mr:.6f})^{{{months}}}}}{{(1+{mr:.6f})^{{{months}}}-1}} = {val_f:.2f}"
                    st_f = [
                        {"title": "计算月利率与总还款期数", "latex": rf"r_m = \frac{{{r_v:.4f}}}{{12}} = {mr:.6f},\quad N = {months}"},
                        {"title": "代入等额本息月供公式", "latex": ltx_f},
                    ]
                out_fin: dict[str, Any] = {"result": f"{val_f:.2f}", "latex": ltx_f, "numeric": f"{val_f:.6f}", "engine": "sympy-finance"}
                if show_steps:
                    out_fin["steps"] = st_f
                return out_fin

        # Handle base-N formatting when target_unit is hex/bin/oct/dec BEFORE physical units
        if target_unit.lower() in ("hex", "bin", "oct", "dec"):
            ex = _safe_parse(expr_raw, extra, angle_unit)
            iv = int(round(float(ex.evalf(prec))))
            rad = target_unit.lower()
            if rad == "hex":
                out_s = f"0x{format(iv, 'X')}"
                ltx_s = rf"{iv}_{{10}} = \texttt{{{format(iv, 'X')}}}_{{16}}"
            elif rad == "bin":
                out_s = f"0b{format(iv, 'b')}"
                ltx_s = rf"{iv}_{{10}} = \texttt{{{format(iv, 'b')}}}_{{2}}"
            elif rad == "oct":
                out_s = f"0o{format(iv, 'o')}"
                ltx_s = rf"{iv}_{{10}} = \texttt{{{format(iv, 'o')}}}_{{8}}"
            else:
                out_s = str(iv)
                ltx_s = str(iv)
            out_d: dict[str, Any] = {"result": out_s, "latex": ltx_s, "numeric": str(iv), "engine": "sympy-base"}
            if show_steps:
                out_d["steps"] = [
                    {"title": "十进制整数求值", "latex": rf"{sp.latex(ex)} = {iv}"},
                    {"title": f"转换至目标进制 ({rad.upper()})", "latex": ltx_s},
                ]
            return out_d

        # Try physical unit/constant evaluation next if relevant tokens or target_unit exist
        try:
            u_res = _evaluate_physical_expression(expr_raw, target_unit, unit_mode, angle_unit, prec, show_steps)
            if u_res is not None:
                return u_res
        except Exception as u_err:
            if target_unit:
                raise u_err

        ex = _safe_parse(expr_raw, extra, angle_unit)
        info = _format_sym(ex, prec)
        steps: list[dict[str, str]] = []
        if show_steps:
            try:
                raw_loc = dict(_SAFE_LOCAL_DICT)
                raw_loc.update(extra)
                uneval = parse_expr(
                    expr_raw.replace("×", "*").replace("÷", "/").replace("−", "-").replace("π", "pi").replace("√", "sqrt"),
                    local_dict=raw_loc,
                    transformations=TRANSFORMATIONS,
                    evaluate=False,
                )
                steps.append({"title": "解析原始数学式", "latex": sp.latex(uneval)})
            except Exception:
                steps.append({"title": "解析原始数学式", "latex": sp.latex(ex)})
            if angle_unit in ("deg", "grad") and re.search(r"\b(?:sin|cos|tan|cot|sec|csc|asin|acos|atan)\b", expr_raw):
                unit_lbl = "° (角度 DEG)" if angle_unit == "deg" else "grad (百分度 GRAD)"
                steps.append({
                    "title": f"按 {unit_lbl} 换算为弧度求值",
                    "latex": rf"\theta_{{\text{{rad}}}} = \theta \cdot \frac{{\pi}}{{{180 if angle_unit == 'deg' else 200}}} \implies {sp.latex(ex)}",
                })
        try:
            sim = sp.simplify(ex)
            info["simplified"] = str(sim)
            info["latex"] = sp.latex(sim)
            if show_steps and str(sim) != str(ex):
                steps.append({"title": "代数化简与求值", "latex": sp.latex(sim)})
            if info.get("numeric") and str(sim) != info["numeric"]:
                if show_steps:
                    steps.append({"title": "高精度数值近似", "latex": rf"{sp.latex(sim)} \approx {info['numeric']}"})
        except Exception:
            pass
        if show_steps:
            if not steps:
                steps.append({"title": "计算最终结果", "latex": info.get("latex", str(ex))})
            elif len(steps) == 1:
                steps.append({"title": "求得最终结果", "latex": info.get("latex", str(ex))})
            info["steps"] = steps
        hint = _build_plot_hint(op, ex, expr_raw, variable)
        if hint:
            info["plot_hint"] = hint
        return info

    if op in ("simplify", "factor", "expand", "apart", "trigsimp"):
        ex = _safe_parse(expr_raw, extra, angle_unit)
        fn_map = {
            "simplify": sp.simplify,
            "factor": sp.factor,
            "expand": sp.expand,
            "apart": sp.apart,
            "trigsimp": sp.trigsimp,
        }
        res_obj = fn_map[op](ex)
        info = _format_sym(res_obj, prec)
        if show_steps:
            info["steps"] = [
                {"title": "原表达式", "latex": sp.latex(ex)},
                {"title": f"执行 {op} 符号变换", "latex": rf"{sp.latex(ex)} = {sp.latex(res_obj)}"},
            ]
        hint = _build_plot_hint(op, res_obj, str(res_obj), variable)
        if hint:
            info["plot_hint"] = hint
        return info

    if op == "diff":
        ex = _safe_parse(expr_raw, extra, angle_unit)
        order = max(1, min(int(payload.get("order", 1) or 1), 10))
        steps: list[dict[str, str]] = []
        if show_steps:
            steps.append({
                "title": f"构造 {order} 阶求导表达式",
                "latex": rf"\frac{{d^{order if order > 1 else ''}}}{{d{variable}^{order if order > 1 else ''}}}\left({sp.latex(ex)}\right)" if order > 1 else rf"\frac{{d}}{{d{variable}}}\left({sp.latex(ex)}\right)",
            })
        cur = ex
        for step_k in range(1, order + 1):
            if show_steps and step_k == 1 and isinstance(cur, sp.Mul):
                factors = cur.as_ordered_factors()
                if len(factors) == 2:
                    u_f, v_f = factors
                    steps.append({
                        "title": "应用乘积求导法则 (uv)' = u'v + uv'",
                        "latex": rf"\left({sp.latex(u_f)}\right)'\left({sp.latex(v_f)}\right) + \left({sp.latex(u_f)}\right)\left({sp.latex(v_f)}\right)' = \left({sp.latex(sp.diff(u_f, var_sym))}\right)\left({sp.latex(v_f)}\right) + \left({sp.latex(u_f)}\right)\left({sp.latex(sp.diff(v_f, var_sym))}\right)",
                    })
            cur = sp.simplify(sp.diff(cur, var_sym))
            if show_steps:
                steps.append({"title": f"第 {step_k} 阶导数化简结果", "latex": rf"f^{{({step_k})}}({variable}) = {sp.latex(cur)}"})
        res_obj = cur
        info = _format_sym(res_obj, prec)
        at_pt = str(payload.get("point", "") or "").strip()
        if at_pt:
            pt_expr = _safe_parse(at_pt, extra, angle_unit)
            val = res_obj.subs(var_sym, pt_expr)
            info["at_point"] = _format_sym(val, prec)
            if show_steps:
                steps.append({"title": f"代入点 {variable} = {at_pt}", "latex": rf"f^{{({order})}}({sp.latex(pt_expr)}) = {sp.latex(val)}"})
        if show_steps:
            info["steps"] = steps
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
        ex = _safe_parse(expr_raw, extra, angle_unit)
        low_s = str(payload.get("lower", "") or "").strip()
        up_s = str(payload.get("upper", "") or "").strip()
        steps: list[dict[str, str]] = []
        if show_steps:
            try:
                rule_tree = manualintegrate.integral_steps(ex, var_sym)
                steps.extend(_rule_step_lines(rule_tree)[:8])
            except Exception:
                pass
        indef = sp.integrate(ex, var_sym)
        if low_s and up_s:
            low_v = _safe_parse(low_s, extra, angle_unit)
            up_v = _safe_parse(up_s, extra, angle_unit)
            res_obj = sp.integrate(ex, (var_sym, low_v, up_v))
            info = _format_sym(res_obj, prec)
            try:
                info["numeric"] = str(sp.N(res_obj, prec))
            except Exception:
                pass
            if show_steps:
                steps.append({"title": "求得原函数 F(x)", "latex": rf"F({variable}) = {sp.latex(indef)}"})
                steps.append({
                    "title": "牛顿-莱布尼茨公式代入上下限",
                    "latex": rf"\int_{{{sp.latex(low_v)}}}^{{{sp.latex(up_v)}}} {sp.latex(ex)}\,d{variable} = \left[{sp.latex(indef)}\right]_{{{sp.latex(low_v)}}}^{{{sp.latex(up_v)}}} = {sp.latex(res_obj)}",
                })
                info["steps"] = steps
            if [str(s) for s in ex.free_symbols] <= [variable] and variable == "x":
                f_str = _sympy_expr_to_plot(ex)
                info["plot_hint"] = _make_mathplot_hint(
                    title=f"定积分 [{low_s}, {up_s}]",
                    curves=[{"fn": f_str, "color": "#0284c7"}],
                    x_domain=(-8.0, 8.0),
                    caption=f"∫ ({f_str}) dx [{low_s} .. {up_s}]",
                )
            return info
        res_obj = indef
        info = _format_sym(res_obj, prec)
        info["latex"] = f"{info['latex']} + C"
        if show_steps:
            steps.append({"title": "整理不定积分结论", "latex": rf"\int {sp.latex(ex)}\,d{variable} = {info['latex']}"})
            info["steps"] = steps
        hint = _build_plot_hint(op, ex, expr_raw, variable)
        if hint:
            info["plot_hint"] = hint
        return info

    if op == "limit":
        ex = _safe_parse(expr_raw, extra, angle_unit)
        pt_s = str(payload.get("point", "0") or "0").strip()
        dir_s = str(payload.get("direction", "+-") or "+-").strip()
        pt_v = _safe_parse(pt_s, extra, angle_unit)
        d_arg = "+" if dir_s == "+" else "-" if dir_s == "-" else "+-"
        res_obj = sp.limit(ex, var_sym, pt_v, dir=d_arg)
        info = _format_sym(res_obj, prec)
        if show_steps:
            lim_ltx = rf"\lim_{{{variable} \to {sp.latex(pt_v)}{'+' if d_arg=='+' else '-' if d_arg=='-' else ''}}} {sp.latex(ex)}"
            steps = [{"title": "写出待求极限式", "latex": lim_ltx}]
            try:
                sub_val = ex.subs(var_sym, pt_v)
                steps.append({"title": "试代入趋近点判定极限型式", "latex": rf"\text{{直接代入得 }} {sp.latex(sub_val)}"})
            except Exception:
                pass
            steps.append({"title": "化简求得极限值", "latex": rf"{lim_ltx} = {sp.latex(res_obj)}"})
            info["steps"] = steps
        hint = _build_plot_hint(op, ex, expr_raw, variable)
        if hint:
            info["plot_hint"] = hint
        return info

    if op in ("sum", "prod"):
        ex = _safe_parse(expr_raw, extra, angle_unit)
        low_s = str(payload.get("lower", "1") or "1").strip()
        up_s = str(payload.get("upper", "n") or "n").strip()
        low_v = _safe_parse(low_s, extra, angle_unit)
        up_v = _safe_parse(up_s, extra, angle_unit)
        res_obj = sp.summation(ex, (var_sym, low_v, up_v)) if op == "sum" else sp.product(ex, (var_sym, low_v, up_v))
        res_sim = sp.simplify(res_obj)
        info = _format_sym(res_sim, prec)
        sym_cmd = r"\sum" if op == "sum" else r"\prod"
        if show_steps:
            info["steps"] = [
                {"title": "构造级数/连乘通项", "latex": rf"{sym_cmd}_{{{variable}={sp.latex(low_v)}}}^{{{sp.latex(up_v)}}} {sp.latex(ex)}"},
                {"title": "求封闭和/积结果", "latex": rf"{sym_cmd}_{{{variable}={sp.latex(low_v)}}}^{{{sp.latex(up_v)}}} {sp.latex(ex)} = {sp.latex(res_sim)}"},
            ]
        return info

    if op == "taylor":
        ex = _safe_parse(expr_raw, extra, angle_unit)
        pt_s = str(payload.get("point", "0") or "0").strip()
        order = max(1, min(int(payload.get("order", 6) or 6), 16))
        pt_v = _safe_parse(pt_s, extra, angle_unit)
        res_obj = sp.series(ex, var_sym, pt_v, order + 1).removeO()
        info = _format_sym(res_obj, prec)
        if show_steps:
            steps: list[dict[str, str]] = [
                {
                    "title": f"在 {variable} = {pt_s} 处建立 {order} 阶 Taylor 公式",
                    "latex": rf"f({variable}) \approx \sum_{{k=0}}^{{{order}}} \frac{{f^{{(k)}}({sp.latex(pt_v)})}}{{k!}}({variable} - {sp.latex(pt_v)})^k",
                }
            ]
            d_cur = ex
            for k in range(0, min(order + 1, 5)):
                val_k = sp.simplify(d_cur.subs(var_sym, pt_v))
                steps.append({"title": f"计算第 {k} 阶导数在展开点处的值", "latex": rf"f^{{({k})}}({sp.latex(pt_v)}) = {sp.latex(val_k)}"})
                d_cur = sp.diff(d_cur, var_sym)
            steps.append({"title": "合并各阶多项式得展开式", "latex": sp.latex(res_obj)})
            info["steps"] = steps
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
            parsed_eqs = [_safe_parse(str(q), extra, angle_unit) for q in eqs_raw if str(q).strip()]
        else:
            raw_parts = [s.strip() for s in expr_raw.split(";") if s.strip()]
            parsed_eqs = [_safe_parse(s, extra, angle_unit) for s in raw_parts]
        vars_raw = payload.get("vars") or []
        if isinstance(vars_raw, list) and len(vars_raw) > 0:
            syms = [sp.Symbol(str(v).strip()) for v in vars_raw if str(v).strip()]
        else:
            sym_set = set()
            for q in parsed_eqs:
                sym_set.update(q.free_symbols)
            syms = sorted(sym_set, key=lambda s: s.name) or [var_sym]
        sol = sp.solve(parsed_eqs if len(parsed_eqs) > 1 else parsed_eqs[0], syms if len(syms) > 1 else syms[0])
        res: dict[str, Any] = {
            "result": str(sol),
            "latex": sp.latex(sol),
            "numeric": str(sp.N(sol, prec)) if sol else "",
        }
        if show_steps:
            eq_ltx = r" \quad ".join(sp.latex(q) for q in parsed_eqs)
            res["steps"] = [
                {"title": "列出待求代数方程 / 方程组", "latex": eq_ltx},
                {"title": f"对未知量 {', '.join(str(s) for s in syms)} 消元求根", "latex": rf"\text{{解集: }} {sp.latex(sol)}"},
            ]
        return res

    if op == "ode":
        norm = expr_raw.replace("y''(x)", "Derivative(y(x), x, 2)").replace("y'(x)", "Derivative(y(x), x)")
        norm = norm.replace("y''", "Derivative(y(x), x, 2)").replace("y'", "Derivative(y(x), x)")
        if "y(" not in norm and "y" in norm:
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
        res = {
            "result": str(sol),
            "latex": sp.latex(sol),
            "numeric": "",
        }
        if show_steps:
            res["steps"] = [
                {"title": "标准微分方程形式", "latex": sp.latex(eq)},
                {"title": "求解通解（含任意积分常数 C₁, C₂）", "latex": sp.latex(sol)},
            ]
        return res

    if op in ("laplace", "inv_laplace"):
        t_sym = sp.Symbol("t", positive=True)
        s_sym = sp.Symbol("s")
        loc = dict(_SAFE_LOCAL_DICT)
        loc["t"] = t_sym
        loc["s"] = s_sym
        ex = _safe_parse(expr_raw, loc, angle_unit)
        if op == "laplace":
            res_obj = sp.laplace_transform(ex, t_sym, s_sym, noconds=True)
            title1, ltx1 = "构造拉普拉斯积分变换", rf"\mathcal{{L}}\left\{{{sp.latex(ex)}\right\}}(s) = \int_0^\infty \left({sp.latex(ex)}\right) e^{{-st}}\,dt"
        else:
            res_obj = sp.inverse_laplace_transform(ex, s_sym, t_sym)
            title1, ltx1 = "构造拉普拉斯逆变换", rf"\mathcal{{L}}^{{-1}}\left\{{{sp.latex(ex)}\right\}}(t)"
        info = _format_sym(res_obj, prec)
        if show_steps:
            info["steps"] = [
                {"title": title1, "latex": ltx1},
                {"title": "查表与部分分式逆变结果", "latex": rf"{ltx1} = {info['latex']}"},
            ]
        return info

    if op == "matrix":
        sub = str(payload.get("matrix_op", "det") or "det").strip().lower()
        raw_a = payload.get("matrix_a") or [[1, 0], [0, 1]]
        raw_b = payload.get("matrix_b")
        mat_a = sp.Matrix([[_safe_parse(str(c), extra, angle_unit) for c in row] for row in raw_a])
        mat_b = sp.Matrix([[_safe_parse(str(c), extra, angle_unit) for c in row] for row in raw_b]) if raw_b else None

        if sub == "det":
            out = _format_sym(mat_a.det(), prec)
            if show_steps:
                out["steps"] = [
                    {"title": "输入方阵 A", "latex": rf"A = {sp.latex(mat_a)}"},
                    {"title": "展开计算行列式", "latex": rf"\det(A) = {sp.latex(mat_a.det())}"},
                ]
            return out
        if sub == "inv":
            inv_m = mat_a.inv()
            out = _format_sym(inv_m, prec)
            if show_steps:
                aug = mat_a.row_join(sp.eye(mat_a.rows))
                rref_aug, _, g_steps = _rref_steps_latex(aug)
                g_steps.insert(0, {"title": "构造增广矩阵 [A | I]", "latex": sp.latex(aug)})
                g_steps.append({"title": "右半部分即为逆矩阵 A⁻¹", "latex": rf"A^{{-1}} = {sp.latex(inv_m)}"})
                out["steps"] = g_steps[:8]
            return out
        if sub == "transpose":
            out = _format_sym(mat_a.T, prec)
            if show_steps:
                out["steps"] = [
                    {"title": "矩阵转置定义 (Aᵀ)ᵢⱼ = Aⱼᵢ", "latex": rf"A = {sp.latex(mat_a)} \implies A^{{\mathsf{{T}}}} = {sp.latex(mat_a.T)}"},
                ]
            return out
        if sub == "rank":
            rk = mat_a.rank()
            out = _format_sym(sp.Integer(rk), prec)
            if show_steps:
                _, pivots, g_steps = _rref_steps_latex(mat_a)
                g_steps.append({"title": f"主元列共有 {len(pivots)} 列，矩阵秩为 {rk}", "latex": rf"\operatorname{{rank}}(A) = {rk}"})
                out["steps"] = g_steps[:8]
            return out
        if sub == "trace":
            tr_val = mat_a.trace()
            out = _format_sym(tr_val, prec)
            if show_steps:
                diag_terms = " + ".join(sp.latex(mat_a[i, i]) for i in range(min(mat_a.rows, mat_a.cols)))
                out["steps"] = [
                    {"title": "取主对角线元素相加", "latex": rf"\operatorname{{tr}}(A) = {diag_terms} = {sp.latex(tr_val)}"},
                ]
            return out
        if sub == "rref":
            rref_m, pivots, g_steps = _rref_steps_latex(mat_a)
            res = {
                "result": f"{rref_m} (pivots={pivots})",
                "latex": sp.latex(rref_m),
                "pivots": list(pivots),
            }
            if show_steps:
                res["steps"] = g_steps[:8]
            return res
        if sub == "eigen":
            evs = mat_a.eigenvals()
            vecs = mat_a.eigenvects()
            res = {
                "result": f"特征值: {evs}",
                "latex": sp.latex(evs),
                "eigenvectors_latex": sp.latex(vecs),
            }
            if show_steps:
                lam = sp.Symbol("lambda")
                char_poly = mat_a.charpoly(lam).as_expr()
                res["steps"] = [
                    {"title": "构造特征方程 det(λI - A) = 0", "latex": rf"\det(\lambda I - A) = {sp.latex(char_poly)} = 0"},
                    {"title": "求解特征值与代数重数", "latex": rf"\lambda \in {sp.latex(evs)}"},
                ]
            return res
        if sub == "lu":
            L, U, _ = mat_a.LUdecomposition()
            res = {"result": f"L = {L}\nU = {U}", "latex": rf"L = {sp.latex(L)},\quad U = {sp.latex(U)}"}
            if show_steps:
                res["steps"] = [
                    {"title": "下三角矩阵 L 与上三角矩阵 U 分解 (PA = LU)", "latex": res["latex"]},
                ]
            return res
        if sub == "qr":
            Q, R = mat_a.QRdecomposition()
            res = {"result": f"Q = {Q}\nR = {R}", "latex": rf"Q = {sp.latex(Q)},\quad R = {sp.latex(R)}"}
            if show_steps:
                res["steps"] = [
                    {"title": "Gram-Schmidt 正交化分解 (A = QR)", "latex": res["latex"]},
                ]
            return res
        if sub in ("add", "sub", "mul", "solve") and mat_b is not None:
            if sub == "add":
                out = _format_sym(mat_a + mat_b, prec)
                if show_steps:
                    out["steps"] = [{"title": "矩阵逐元素相加", "latex": rf"{sp.latex(mat_a)} + {sp.latex(mat_b)} = {sp.latex(mat_a + mat_b)}"}]
                return out
            if sub == "sub":
                out = _format_sym(mat_a - mat_b, prec)
                if show_steps:
                    out["steps"] = [{"title": "矩阵逐元素相减", "latex": rf"{sp.latex(mat_a)} - {sp.latex(mat_b)} = {sp.latex(mat_a - mat_b)}"}]
                return out
            if sub == "mul":
                out = _format_sym(mat_a * mat_b, prec)
                if show_steps:
                    out["steps"] = [{"title": "矩阵行乘列内积乘法", "latex": rf"{sp.latex(mat_a)} \cdot {sp.latex(mat_b)} = {sp.latex(mat_a * mat_b)}"}]
                return out
            if sub == "solve":
                sol = mat_a.LUsolve(mat_b)
                out = _format_sym(sol, prec)
                if show_steps:
                    aug = mat_a.row_join(mat_b)
                    _, _, g_steps = _rref_steps_latex(aug)
                    g_steps.append({"title": "回代求得线性方程组解向量 x", "latex": rf"x = {sp.latex(sol)}"})
                    out["steps"] = g_steps[:8]
                return out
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
        steps: list[dict[str, str]] = []
        if show_steps:
            steps.append({"title": "计算样本均值与样本标准差", "latex": rf"\bar{{x}} = \frac{{{sum(xs):.6g}}}{{{n}}} = {res['mean']},\quad s = {res['stdev_sample']}"})
        if len(ys) == n and n >= 2:
            mean_y = statistics.fmean(ys)
            sxx = sum((x - mean_x) ** 2 for x in xs)
            sxy = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))
            syy = sum((y - mean_y) ** 2 for y in ys)
            slope = sxy / sxx if sxx > 0 else 0.0
            intercept = mean_y - slope * mean_x
            r = sxy / math.sqrt(sxx * syy) if sxx > 0 and syy > 0 else 0.0
            r2 = r * r
            res["regression"] = {
                "slope": round(slope, 8),
                "intercept": round(intercept, 8),
                "r": round(r, 8),
                "r2": round(r2, 8),
                "equation": f"y = {slope:.6g}x {'+' if intercept >= 0 else '-'} {abs(intercept):.6g}",
            }
            res["latex"] = rf"\hat{{y}} = {slope:.6g}x {'+' if intercept >= 0 else '-'} {abs(intercept):.6g},\quad R^2 = {r2:.4f}"
            if show_steps:
                steps.append({
                    "title": "最小二乘法线性回归计算",
                    "latex": rf"b = \frac{{S_{{xy}}}}{{S_{{xx}}}} = \frac{{{sxy:.6g}}}{{{sxx:.6g}}} = {slope:.6g},\quad a = \bar{{y}} - b\bar{{x}} = {intercept:.6g}",
                })
                steps.append({"title": "回归方程与拟合优度", "latex": res["latex"]})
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
            res["latex"] = rf"\bar{{x}} = {res['mean']},\; s = {res['stdev_sample']},\; \mathrm{{Med}} = {res['median']},\; n = {n}"
            vals_json = ", ".join(f'{{"index": {i + 1}, "value": {v}}}' for i, v in enumerate(xs))
            res["plot_hint"] = {
                "engine": "vega-lite",
                "title": "数据分布直方/柱状图",
                "code": f'{{"$schema":"https://vega.github.io/schema/vega-lite/v5.json","title":"统计数据分布 (n={n}, mean={res["mean"]})","data":{{"values":[{vals_json}]}},"mark":"bar","encoding":{{"x":{{"field":"index","type":"ordinal","title":"序号"}},"y":{{"field":"value","type":"quantitative","title":"数值"}}}}}}',
            }
        if show_steps:
            res["steps"] = steps
        res["result"] = res.get("regression", {}).get("equation") or f"mean={res['mean']}, std={res['stdev_sample']}"
        return res

    raise ValueError(f"不支持的计算操作: {op}")
