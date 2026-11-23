"""
Pure-Python Word OMML (Office Math Markup Language) -> LaTeX translator.
Converts <m:oMath> and <m:oMathPara> elements inside .docx XML into valid LaTeX.
"""

from __future__ import annotations

import xml.etree.ElementTree as ET

M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"

UNICODE_TO_LATEX = {
    "α": r"\alpha ",
    "β": r"\beta ",
    "γ": r"\gamma ",
    "δ": r"\delta ",
    "ε": r"\varepsilon ",
    "ϵ": r"\epsilon ",
    "ζ": r"\zeta ",
    "η": r"\eta ",
    "θ": r"\theta ",
    "ϑ": r"\vartheta ",
    "ι": r"\iota ",
    "κ": r"\kappa ",
    "λ": r"\lambda ",
    "μ": r"\mu ",
    "ν": r"\nu ",
    "ξ": r"\xi ",
    "π": r"\pi ",
    "ϖ": r"\varpi ",
    "ρ": r"\rho ",
    "ϱ": r"\varrho ",
    "σ": r"\sigma ",
    "ς": r"\varsigma ",
    "τ": r"\tau ",
    "υ": r"\upsilon ",
    "φ": r"\varphi ",
    "ϕ": r"\phi ",
    "χ": r"\chi ",
    "ψ": r"\psi ",
    "ω": r"\omega ",
    "Γ": r"\Gamma ",
    "Δ": r"\Delta ",
    "Θ": r"\Theta ",
    "Λ": r"\Lambda ",
    "Ξ": r"\Xi ",
    "Π": r"\Pi ",
    "Σ": r"\Sigma ",
    "Υ": r"\Upsilon ",
    "Φ": r"\Phi ",
    "Ψ": r"\Psi ",
    "Ω": r"\Omega ",
    "∞": r"\infty ",
    "∂": r"\partial ",
    "∇": r"\nabla ",
    "∀": r"\forall ",
    "∃": r"\exists ",
    "∈": r"\in ",
    "∉": r"\notin ",
    "⊂": r"\subset ",
    "⊆": r"\subseteq ",
    "⊃": r"\supset ",
    "⊇": r"\supseteq ",
    "∪": r"\cup ",
    "∩": r"\cap ",
    "∅": r"\emptyset ",
    "≤": r"\le ",
    "≥": r"\ge ",
    "≠": r"\ne ",
    "≈": r"\approx ",
    "≡": r"\equiv ",
    "∼": r"\sim ",
    "≃": r"\simeq ",
    "≅": r"\cong ",
    "∝": r"\propto ",
    "×": r"\times ",
    "÷": r"\div ",
    "±": r"\pm ",
    "∓": r"\mp ",
    "·": r"\cdot ",
    "∗": r"\ast ",
    "∘": r"\circ ",
    "⊕": r"\oplus ",
    "⊗": r"\otimes ",
    "⊥": r"\perp ",
    "∥": r"\parallel ",
    "∠": r"\angle ",
    "→": r"\to ",
    "←": r"\leftarrow ",
    "↔": r"\leftrightarrow ",
    "⇒": r"\Rightarrow ",
    "⇐": r"\Leftarrow ",
    "⇔": r"\Leftrightarrow ",
    "↦": r"\mapsto ",
    "∫": r"\int ",
    "∬": r"\iint ",
    "∭": r"\iiint ",
    "∮": r"\oint ",
    "∑": r"\sum ",
    "∏": r"\prod ",
    " coprod ": r"\coprod ",
    "√": r"\sqrt ",
    "…": r"\ldots ",
    "⋯": r"\cdots ",
    "⋮": r"\vdots ",
    "⋱": r"\ddots ",
    "ℝ": r"\mathbb{R}",
    "ℂ": r"\mathbb{C}",
    "ℤ": r"\mathbb{Z}",
    "ℕ": r"\mathbb{N}",
    "ℚ": r"\mathbb{Q}",
    "𝔼": r"\mathbb{E}",
    "ℙ": r"\mathbb{P}",
    "⟨": r"\langle ",
    "⟩": r"\rangle ",
    "‖": r"\|",
    "−": "-",
    "′": "'",
    "″": "''",
    "°": r"^\circ ",
    "ℏ": r"\hbar ",
    "ℓ": r"\ell ",
    "ℜ": r"\Re ",
    "ℑ": r"\Im ",
    "ℵ": r"\aleph ",
    "∧": r"\wedge ",
    "∨": r"\vee ",
    "¬": r"\neg ",
}

ACCENT_MAP = {
    "\u0302": r"\hat",
    "^": r"\hat",
    "\u0303": r"\tilde",
    "~": r"\tilde",
    "\u0304": r"\bar",
    "\u0305": r"\overline",
    "\u20d7": r"\vec",
    "\u02d9": r"\dot",
    "\u0307": r"\dot",
    "\u0308": r"\ddot",
    "\u030c": r"\check",
    "\u0306": r"\breve",
}

NARY_MAP = {
    "∫": r"\int",
    "∬": r"\iint",
    "∭": r"\iiint",
    "∮": r"\oint",
    "∑": r"\sum",
    "∏": r"\prod",
    "∐": r"\coprod",
    "⋃": r"\bigcup",
    "⋂": r"\bigcap",
    "⋁": r"\bigvee",
    "⋀": r"\bigwedge",
}

DELIM_LEFT = {"(": "(", "[": "[", "{": r"\{", "|": "|", "‖": r"\|", "⟨": r"\langle ", "": "."}
DELIM_RIGHT = {")": ")", "]": "]", "}": r"\}", "|": "|", "‖": r"\|", "⟩": r"\rangle ", "": "."}


def _local(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _attr_val(el: ET.Element | None, default: str = "") -> str:
    if el is None:
        return default
    for k, v in el.attrib.items():
        if _local(k) == "val":
            return v
    return default


def _child(el: ET.Element, name: str) -> ET.Element | None:
    for c in el:
        if _local(c.tag) == name:
            return c
    return None


def _children(el: ET.Element, name: str) -> list[ET.Element]:
    return [c for c in el if _local(c.tag) == name]


def _translate_text(text: str) -> str:
    out: list[str] = []
    for ch in text:
        if ch in UNICODE_TO_LATEX:
            out.append(UNICODE_TO_LATEX[ch])
        else:
            out.append(ch)
    return "".join(out)


def _children_tex(el: ET.Element | None) -> str:
    if el is None:
        return ""
    return "".join(omml_element_to_latex(c) for c in el)


def omml_element_to_latex(el: ET.Element) -> str:
    name = _local(el.tag)

    if name in ("oMathPara",):
        parts = [omml_element_to_latex(c).strip() for c in el if _local(c.tag) == "oMath"]
        parts = [p for p in parts if p]
        if len(parts) > 1:
            return r"\begin{aligned} " + r" \\ ".join(parts) + r" \end{aligned}"
        return parts[0] if parts else _children_tex(el)

    if name in ("oMath", "e", "num", "den", "sub", "sup", "deg", "lim", "fName", "box"):
        return _children_tex(el)

    if name == "r":
        rpr = _child(el, "rPr")
        sty = _attr_val(_child(rpr, "sty")) if rpr is not None else ""
        t_el = _child(el, "t")
        txt = _translate_text(t_el.text or "") if t_el is not None else ""
        if not txt:
            return ""
        if sty == "p" and txt.strip().isalpha() and len(txt.strip()) > 1:
            return rf"\mathrm{{{txt.strip()}}}"
        return txt

    if name == "t":
        return _translate_text(el.text or "")

    if name == "f":
        fpr = _child(el, "fPr")
        ftype = _attr_val(_child(fpr, "type")) if fpr is not None else ""
        num = _children_tex(_child(el, "num")).strip()
        den = _children_tex(_child(el, "den")).strip()
        if ftype == "lin":
            return f"{num}/{den}"
        if ftype == "noBar":
            return rf"\binom{{{num}}}{{{den}}}"
        return rf"\frac{{{num}}}{{{den}}}"

    if name == "sSup":
        base = _children_tex(_child(el, "e")).strip()
        sup = _children_tex(_child(el, "sup")).strip()
        if len(base) > 1 and not (base.startswith("{") and base.endswith("}")):
            return rf"{{{base}}}^{{{sup}}}"
        return rf"{base}^{{{sup}}}"

    if name == "sSub":
        base = _children_tex(_child(el, "e")).strip()
        sub = _children_tex(_child(el, "sub")).strip()
        return rf"{base}_{{{sub}}}"

    if name == "sSubSup":
        base = _children_tex(_child(el, "e")).strip()
        sub = _children_tex(_child(el, "sub")).strip()
        sup = _children_tex(_child(el, "sup")).strip()
        return rf"{base}_{{{sub}}}^{{{sup}}}"

    if name == "sPre":
        sub = _children_tex(_child(el, "sub")).strip()
        sup = _children_tex(_child(el, "sup")).strip()
        base = _children_tex(_child(el, "e")).strip()
        return rf"{{}}_{{{sub}}}^{{{sup}}}{base}"

    if name == "rad":
        deg = _children_tex(_child(el, "deg")).strip()
        body = _children_tex(_child(el, "e")).strip()
        if deg:
            return rf"\sqrt[{deg}]{{{body}}}"
        return rf"\sqrt{{{body}}}"

    if name == "nary":
        npr = _child(el, "naryPr")
        chr_val = _attr_val(_child(npr, "chr"), "∫") if npr is not None else "∫"
        op = NARY_MAP.get(chr_val, UNICODE_TO_LATEX.get(chr_val, r"\int").strip())
        sub = _children_tex(_child(el, "sub")).strip()
        sup = _children_tex(_child(el, "sup")).strip()
        body = _children_tex(_child(el, "e")).strip()
        res = op
        if sub:
            res += f"_{{{sub}}}"
        if sup:
            res += f"^{{{sup}}}"
        return f"{res} {body}".strip()

    if name == "d":
        dpr = _child(el, "dPr")
        beg = _attr_val(_child(dpr, "begChr"), "(") if dpr is not None else "("
        end = _attr_val(_child(dpr, "endChr"), ")") if dpr is not None else ")"
        sep = _attr_val(_child(dpr, "sepChr"), "|") if dpr is not None else "|"
        lb = DELIM_LEFT.get(beg, beg)
        rb = DELIM_RIGHT.get(end, end)
        es = [_children_tex(c).strip() for c in _children(el, "e")]
        joined = f" {sep} ".join(es)
        return rf"\left{lb} {joined} \right{rb}"

    if name == "m":
        rows = []
        for mr in _children(el, "mr"):
            cells = [_children_tex(e).strip() for e in _children(mr, "e")]
            rows.append(" & ".join(cells))
        return r"\begin{matrix} " + r" \\ ".join(rows) + r" \end{matrix}"

    if name == "eqArr":
        lines = [_children_tex(e).strip() for e in _children(el, "e")]
        return r"\begin{aligned} " + r" \\ ".join(lines) + r" \end{aligned}"

    if name == "func":
        fname = _children_tex(_child(el, "fName")).strip()
        body = _children_tex(_child(el, "e")).strip()
        known = {"sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "ln", "log", "exp", "lim", "sup", "inf", "max", "min", "det", "gcd", "arg", "deg", "dim", "ker"}
        if fname in known:
            return rf"\{fname} {body}"
        if fname:
            return rf"\operatorname{{{fname}}} {body}"
        return body

    if name == "acc":
        apr = _child(el, "accPr")
        chr_val = _attr_val(_child(apr, "chr"), "\u0302") if apr is not None else "\u0302"
        cmd = ACCENT_MAP.get(chr_val, r"\hat")
        body = _children_tex(_child(el, "e")).strip()
        return rf"{cmd}{{{body}}}"

    if name == "bar":
        bpr = _child(el, "barPr")
        pos = _attr_val(_child(bpr, "pos"), "top") if bpr is not None else "top"
        body = _children_tex(_child(el, "e")).strip()
        if pos == "bot":
            return rf"\underline{{{body}}}"
        return rf"\overline{{{body}}}"

    if name == "limLow":
        base = _children_tex(_child(el, "e")).strip()
        lim = _children_tex(_child(el, "lim")).strip()
        if base in ("lim", r"\lim", "sup", "inf", "max", "min"):
            cmd = base if base.startswith("\\") else "\\" + base
            return rf"{cmd}_{{{lim}}}"
        return rf"\underset{{{lim}}}{{{base}}}"

    if name == "limUpp":
        base = _children_tex(_child(el, "e")).strip()
        lim = _children_tex(_child(el, "lim")).strip()
        return rf"\overset{{{lim}}}{{{base}}}"

    if name == "groupChr":
        gpr = _child(el, "groupChrPr")
        chr_val = _attr_val(_child(gpr, "chr"), "⏟") if gpr is not None else "⏟"
        pos = _attr_val(_child(gpr, "pos"), "bot") if gpr is not None else "bot"
        body = _children_tex(_child(el, "e")).strip()
        if chr_val == "⏞" or pos == "top":
            return rf"\overbrace{{{body}}}"
        return rf"\underbrace{{{body}}}"

    if name == "borderBox":
        return rf"\boxed{{{_children_tex(_child(el, 'e')).strip()}}}"

    # Skip property tags cleanly
    if name.endswith("Pr"):
        return ""

    return _children_tex(el)


def omml_to_latex(el: ET.Element) -> str:
    """Convert an <m:oMath> or <m:oMathPara> element to clean LaTeX."""
    tex = omml_element_to_latex(el)
    return " ".join(tex.split()).strip()
