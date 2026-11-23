"""
Scientific & Engineering Diagram Worker for 知明 Logos.
Engines:
  1. schemdraw (cdelker/schemdraw): Analog/Digital Electrical Circuits, Logic Gates, Flow/DSP Block Diagrams -> SVG
  2. mathplot_py (SymPy + Matplotlib): 2D/3D Functions, Parametric, Polar, Implicit Equations, Vector Fields, Geometry -> SVG
"""

from __future__ import annotations

import ast
import io
import json
import math
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import sympy as sp

plt.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei", "DejaVu Sans", "Arial"]
plt.rcParams["axes.unicode_minus"] = False

ALLOWED_MATH_NAMES = {
    "x": None,
    "y": None,
    "z": None,
    "t": None,
    "theta": None,
    "r": None,
    "u": None,
    "v": None,
    "sin": np.sin,
    "cos": np.cos,
    "tan": np.tan,
    "arcsin": np.arcsin,
    "arccos": np.arccos,
    "arctan": np.arctan,
    "sinh": np.sinh,
    "cosh": np.cosh,
    "tanh": np.tanh,
    "exp": np.exp,
    "log": np.log,
    "ln": np.log,
    "log10": np.log10,
    "log2": np.log2,
    "sqrt": np.sqrt,
    "abs": np.abs,
    "sign": np.sign,
    "floor": np.floor,
    "ceil": np.ceil,
    "pi": math.pi,
    "e": math.e,
    "np": np,
}


def _safe_eval_expr(expr_str: str, env: dict[str, Any]):
    cleaned = expr_str.strip().replace("^", "**")
    tree = ast.parse(cleaned, mode="eval")
    allowed_nodes = (
        ast.Expression,
        ast.BinOp,
        ast.UnaryOp,
        ast.Call,
        ast.Name,
        ast.Load,
        ast.Constant,
        ast.Add,
        ast.Sub,
        ast.Mult,
        ast.Div,
        ast.Pow,
        ast.Mod,
        ast.USub,
        ast.UAdd,
        ast.Compare,
        ast.Lt,
        ast.LtE,
        ast.Gt,
        ast.GtE,
        ast.Eq,
        ast.Attribute,
    )
    for node in ast.walk(tree):
        if not isinstance(node, allowed_nodes):
            raise ValueError(f"Unsupported syntax in expression: {type(node).__name__}")
        if isinstance(node, ast.Name) and node.id not in ALLOWED_MATH_NAMES and node.id not in env:
            raise ValueError(f"Unknown symbol in math expression: {node.id}")
        if isinstance(node, ast.Attribute) and (not isinstance(node.value, ast.Name) or node.value.id != "np"):
            raise ValueError("Attribute access only permitted on np.*")
    local_env = {**ALLOWED_MATH_NAMES, **env}
    return eval(compile(tree, "<math>", "eval"), {"__builtins__": {}}, local_env)


def _validate_schemdraw_ast(code: str):
    tree = ast.parse(code, mode="exec")
    forbidden = (ast.Import, ast.ImportFrom, ast.Global, ast.Nonlocal)
    for node in ast.walk(tree):
        if isinstance(node, forbidden):
            raise ValueError(f"Forbidden statement in schemdraw script: {type(node).__name__}")
        if isinstance(node, ast.Name) and node.id.startswith("__"):
            raise ValueError(f"Forbidden identifier: {node.id}")
        if isinstance(node, ast.Attribute) and node.attr.startswith("__"):
            raise ValueError(f"Forbidden attribute: {node.attr}")


def render_schemdraw(code: str, theme: str = "light") -> str:
    """Render Schemdraw circuit/block/logic diagram safely to SVG string."""
    import schemdraw
    import schemdraw.elements as elm
    import schemdraw.logic as logic
    import schemdraw.flow as flow
    import schemdraw.dsp as dsp

    _validate_schemdraw_ast(code)

    if theme == "dark":
        schemdraw.theme("dark")
    else:
        schemdraw.theme("default")

    d = schemdraw.Drawing(show=False)
    safe_globals = {
        "__builtins__": {
            "range": range,
            "len": len,
            "int": int,
            "float": float,
            "str": str,
            "min": min,
            "max": max,
            "abs": abs,
            "round": round,
            "enumerate": enumerate,
            "zip": zip,
            "True": True,
            "False": False,
            "None": None,
        },
        "schemdraw": schemdraw,
        "elm": elm,
        "logic": logic,
        "flow": flow,
        "dsp": dsp,
        "math": math,
        "d": d,
    }
    exec(compile(code, "<schemdraw>", "exec"), safe_globals, safe_globals)
    svg_bytes = d.get_imagedata("svg")
    return svg_bytes.decode("utf-8")


def render_mathplot_py(spec_raw: str, theme: str = "light") -> str:
    """Render 2D/3D/Parametric/Polar/Implicit/VectorField/Geometry math plots to SVG."""
    try:
        spec = json.loads(spec_raw)
    except json.JSONDecodeError:
        # Allow simple line-by-line expression input: first line = y=..., optional title
        lines = [ln.strip() for ln in spec_raw.strip().splitlines() if ln.strip() and not ln.strip().startswith("#")]
        spec = {"kind": "2d", "title": "Function Plot", "functions": [{"expr": ln} for ln in lines]}

    kind = str(spec.get("kind", "2d")).lower()
    title = str(spec.get("title", ""))
    xlim = spec.get("xlim", [-6, 6])
    ylim = spec.get("ylim", [-6, 6])

    fg = "#E8EFF4" if theme == "dark" else "#0F1D24"
    bg = "#0A1C26" if theme == "dark" else "#FAF8F2"
    grid_color = "#1C3B4B" if theme == "dark" else "#DCE2E6"
    palette = ["#E7C873", "#38BDF8", "#F97316", "#34D399", "#FB7185", "#A78BFA"]

    fig = plt.figure(figsize=(7.2, 5.0), dpi=140)
    fig.patch.set_facecolor(bg)

    if kind == "3d":
        ax = fig.add_subplot(111, projection="3d")
        ax.set_facecolor(bg)
        expr = spec.get("expr", "sin(sqrt(x**2 + y**2))")
        xs = np.linspace(xlim[0], xlim[1], 70)
        ys = np.linspace(ylim[0], ylim[1], 70)
        X, Y = np.meshgrid(xs, ys)
        Z = _safe_eval_expr(expr, {"x": X, "y": Y})
        ax.plot_surface(X, Y, Z, cmap="cividis" if theme == "dark" else "viridis", edgecolor="none", alpha=0.9)
        ax.set_xlabel("x", color=fg)
        ax.set_ylabel("y", color=fg)
        ax.set_zlabel("z", color=fg)
        ax.tick_params(colors=fg)
        if title:
            ax.set_title(title, color=fg, pad=12)
    elif kind == "polar":
        ax = fig.add_subplot(111, projection="polar")
        ax.set_facecolor(bg)
        t_range = spec.get("t_range", [0, 2 * math.pi])
        theta = np.linspace(float(t_range[0]), float(t_range[1]), 600)
        funcs = spec.get("functions", [{"expr": spec.get("expr", "1 + cos(theta)")}])
        for idx, fn in enumerate(funcs):
            r = _safe_eval_expr(fn["expr"], {"theta": theta, "t": theta})
            ax.plot(theta, r, color=fn.get("color", palette[idx % len(palette)]), linewidth=2.2, label=fn.get("label", fn["expr"]))
        ax.tick_params(colors=fg)
        ax.grid(color=grid_color, linestyle="--", alpha=0.6)
        if any(f.get("label") for f in funcs):
            ax.legend(loc="upper right", facecolor=bg, labelcolor=fg)
        if title:
            ax.set_title(title, color=fg, pad=14)
    else:
        ax = fig.add_subplot(111)
        ax.set_facecolor(bg)
        ax.spines["bottom"].set_color(fg)
        ax.spines["left"].set_color(fg)
        ax.spines["top"].set_color("none")
        ax.spines["right"].set_color("none")
        ax.tick_params(colors=fg)
        ax.grid(True, color=grid_color, linestyle="--", linewidth=0.7, alpha=0.7)

        if kind == "vector_field":
            u_expr = spec.get("u", "-y")
            v_expr = spec.get("v", "x")
            xs = np.linspace(xlim[0], xlim[1], 18)
            ys = np.linspace(ylim[0], ylim[1], 18)
            X, Y = np.meshgrid(xs, ys)
            U = _safe_eval_expr(u_expr, {"x": X, "y": Y})
            V = _safe_eval_expr(v_expr, {"x": X, "y": Y})
            mag = np.hypot(U, V) + 1e-9
            ax.quiver(X, Y, U / mag, V / mag, mag, cmap="plasma", alpha=0.9)
            ax.set_xlim(xlim)
            ax.set_ylim(ylim)
            ax.set_aspect("equal", adjustable="box")
        elif kind == "implicit":
            expr = spec.get("expr", "x**2 + y**2 - 9")
            xs = np.linspace(xlim[0], xlim[1], 320)
            ys = np.linspace(ylim[0], ylim[1], 320)
            X, Y = np.meshgrid(xs, ys)
            Z = _safe_eval_expr(expr, {"x": X, "y": Y})
            ax.contour(X, Y, Z, levels=[0], colors=[palette[0]], linewidths=2.4)
            ax.axhline(0, color=fg, linewidth=0.8, alpha=0.5)
            ax.axvline(0, color=fg, linewidth=0.8, alpha=0.5)
            ax.set_aspect("equal", adjustable="box")
        elif kind == "parametric":
            t_range = spec.get("t_range", [0, 2 * math.pi])
            t = np.linspace(float(t_range[0]), float(t_range[1]), 600)
            curves = spec.get("curves", [{"x": spec.get("x", "cos(t)"), "y": spec.get("y", "sin(t)")}])
            for idx, c in enumerate(curves):
                px = _safe_eval_expr(c["x"], {"t": t})
                py = _safe_eval_expr(c["y"], {"t": t})
                ax.plot(px, py, color=c.get("color", palette[idx % len(palette)]), linewidth=2.2, label=c.get("label", f"({c['x']}, {c['y']})"))
            ax.axhline(0, color=fg, linewidth=0.8, alpha=0.5)
            ax.axvline(0, color=fg, linewidth=0.8, alpha=0.5)
            ax.set_aspect("equal", adjustable="box")
            ax.legend(facecolor=bg, labelcolor=fg)
        else:
            # Standard 2D explicit functions + optional geometry points/segments/circles
            xs = np.linspace(xlim[0], xlim[1], 800)
            for idx, fn in enumerate(spec.get("functions", [])):
                ys = _safe_eval_expr(fn["expr"], {"x": xs})
                ys = np.where(np.abs(ys) > 1e4, np.nan, ys)
                ax.plot(xs, ys, color=fn.get("color", palette[idx % len(palette)]), linewidth=2.2, label=fn.get("label", fn["expr"]))
            for idx, seg in enumerate(spec.get("segments", [])):
                ax.plot([seg[0][0], seg[1][0]], [seg[0][1], seg[1][1]], color=palette[(idx + 1) % len(palette)], linewidth=2.0)
            for circ in spec.get("circles", []):
                c = plt.Circle((circ["cx"], circ["cy"]), circ["r"], fill=False, color=circ.get("color", palette[0]), linewidth=2.0)
                ax.add_patch(c)
            for pt in spec.get("points", []):
                ax.scatter([pt["x"]], [pt["y"]], color=palette[0], s=42, zorder=5)
                if pt.get("label"):
                    ax.annotate(pt["label"], (pt["x"], pt["y"]), textcoords="offset points", xytext=(6, 6), color=fg, fontsize=10)
            ax.axhline(0, color=fg, linewidth=0.8, alpha=0.5)
            ax.axvline(0, color=fg, linewidth=0.8, alpha=0.5)
            ax.set_xlim(xlim)
            ax.set_ylim(ylim)
            if spec.get("equal_aspect"):
                ax.set_aspect("equal", adjustable="box")
            if spec.get("functions"):
                ax.legend(facecolor=bg, labelcolor=fg)

        if title:
            ax.set_title(title, color=fg, pad=10)

    buf = io.StringIO()
    fig.savefig(buf, format="svg", bbox_inches="tight", facecolor=bg)
    plt.close(fig)
    return buf.getvalue()
