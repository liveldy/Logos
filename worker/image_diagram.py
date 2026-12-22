"""
OpenCV + RapidOCR Image-to-Scientific-Diagram DSL Converter for Logos.

Analyzes raster diagrams (signal flow graphs, control block diagrams, electrical circuits,
mechanics/electromechanical schematics, Euclidean geometry, 2D plots, D2/Mermaid flowcharts)
using OpenCV contour/circle/line detection paired with RapidOCR spatial text boxes to emit
valid Logos `diagram_render` DSL plus full structured spatial metadata for AI refinement.
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any


def _get_ocr_engine():
    from doc_converter import _get_rapid_ocr

    return _get_rapid_ocr()


def _dist(a: tuple[float, float], b: tuple[float, float]) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _clean_label(raw: str) -> str:
    txt = re.sub(r"\s+", " ", (raw or "").strip())
    return txt


def _safe_id(prefix: str, idx: int, label: str = "") -> str:
    cleaned = re.sub(r"[^A-Za-z0-9_]", "", label or "")
    if cleaned and cleaned[0].isalpha() and len(cleaned) <= 10:
        return f"{prefix}_{idx}_{cleaned}"
    return f"{prefix}{idx}"


def _extract_ocr_boxes(img_path: Path, scale_back: float = 1.0) -> list[dict[str, Any]]:
    boxes: list[dict[str, Any]] = []
    try:
        ocr = _get_ocr_engine()
        result, _ = ocr(str(img_path))
        for item in result or []:
            if len(item) >= 2 and isinstance(item[0], (list, tuple)):
                pts = item[0]
                xs = [float(p[0]) / scale_back for p in pts]
                ys = [float(p[1]) / scale_back for p in pts]
                txt = _clean_label(str(item[1]))
                conf = float(item[2]) if len(item) > 2 and isinstance(item[2], (int, float)) else 0.9
                if txt:
                    boxes.append(
                        {
                            "text": txt,
                            "cx": round(sum(xs) / max(1, len(xs)), 1),
                            "cy": round(sum(ys) / max(1, len(ys)), 1),
                            "x1": round(min(xs), 1),
                            "y1": round(min(ys), 1),
                            "x2": round(max(xs), 1),
                            "y2": round(max(ys), 1),
                            "conf": round(conf, 3),
                        }
                    )
    except Exception:
        pass
    return boxes


def _detect_primitives(rgb_arr) -> dict[str, Any]:
    import cv2
    import numpy as np

    h, w = rgb_arr.shape[:2]
    gray = cv2.cvtColor(rgb_arr, cv2.COLOR_RGB2GRAY)

    # Normalize dark-background images so foreground lines/shapes are always white on black in binary mask
    if float(gray.mean()) < 115.0:
        inv_gray = gray
        gray_light = 255 - gray
    else:
        gray_light = gray
        inv_gray = 255 - gray

    _, bw_otsu = cv2.threshold(inv_gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    adapt = cv2.adaptiveThreshold(
        gray_light, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 25, 10
    )
    fg = cv2.bitwise_or(bw_otsu, adapt)
    # Remove tiny noise speckles
    kernel_clean = np.ones((2, 2), np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, kernel_clean)

    contours, _ = cv2.findContours(fg, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    min_dim = float(min(w, h))

    fg_dil = cv2.dilate(fg, np.ones((3, 3), np.uint8))

    def _ring_stats(cx: float, cy: float, rad: float) -> tuple[float, float]:
        if rad < 3.0:
            return 0.0, 1.0
        rim_hits = 0
        samples = 24
        for k in range(samples):
            ang = 2.0 * math.pi * k / samples
            px = int(round(cx + rad * math.cos(ang)))
            py = int(round(cy + rad * math.sin(ang)))
            if 0 <= px < w and 0 <= py < h and fg_dil[py, px] > 0:
                rim_hits += 1
        inner_r = max(1, int(rad * 0.34))
        ix1, ix2 = max(0, int(cx - inner_r)), min(w, int(cx + inner_r + 1))
        iy1, iy2 = max(0, int(cy - inner_r)), min(h, int(cy + inner_r + 1))
        patch = fg[iy1:iy2, ix1:ix2]
        inner_ratio = float((patch > 0).mean()) if patch.size > 0 else 0.0
        return rim_hits / samples, inner_ratio

    rects: list[dict[str, Any]] = []
    circle_cands: list[dict[str, Any]] = []
    polygons: list[list[tuple[float, float]]] = []

    for cnt in contours:
        area = float(cv2.contourArea(cnt))
        if area < 90.0:
            continue
        x, y, bw, bh = cv2.boundingRect(cnt)
        # Skip outer border frame covering almost whole canvas
        if bw > w * 0.88 and bh > h * 0.88:
            continue

        peri = float(cv2.arcLength(cnt, True))
        if peri <= 0:
            continue
        approx = cv2.approxPolyDP(cnt, 0.03 * peri, True)
        circularity = 4.0 * math.pi * area / (peri * peri)
        aspect = bw / max(1.0, float(bh))

        if len(approx) == 4 and 16 <= bw <= w * 0.65 and 12 <= bh <= h * 0.65:
            rect_fill = area / max(1.0, float(bw * bh))
            if rect_fill >= 0.68 and 0.18 <= aspect <= 8.0:
                dup = any(
                    abs(r["cx"] - (x + bw / 2.0)) < 12 and abs(r["cy"] - (y + bh / 2.0)) < 12
                    for r in rects
                )
                if not dup:
                    rects.append(
                        {
                            "x": int(x),
                            "y": int(y),
                            "w": int(bw),
                            "h": int(bh),
                            "cx": round(x + bw / 2.0, 1),
                            "cy": round(y + bh / 2.0, 1),
                            "aspect": round(aspect, 2),
                        }
                    )
                continue

        if circularity >= 0.68 and 0.68 <= aspect <= 1.45 and 8 <= bw <= min_dim * 0.85:
            rad = round((bw + bh) / 4.0, 1)
            cx = round(x + bw / 2.0, 1)
            cy = round(y + bh / 2.0, 1)
            rim_cov, inner_ratio = _ring_stats(cx, cy, rad)
            if rim_cov >= 0.70 and not any(_dist((cx, cy), (c["cx"], c["cy"])) < max(12.0, rad * 0.5) for c in circle_cands):
                circle_cands.append({"cx": cx, "cy": cy, "r": rad, "rim_cov": round(rim_cov, 2), "inner_ratio": round(inner_ratio, 2)})
            continue

        if 3 <= len(approx) <= 6 and area >= 400.0:
            pts = [(round(float(p[0]), 1), round(float(p[1]), 1)) for p in np.asarray(approx).reshape(-1, 2)]
            polygons.append(pts)

    # HoughCircles pass captures crisp thin-stroke summing junctions, SFG nodes, & open circuit terminals
    blurred = cv2.GaussianBlur(gray_light, (5, 5), 1.0)
    h_circles = cv2.HoughCircles(
        blurred,
        cv2.HOUGH_GRADIENT,
        dp=1.2,
        minDist=max(14.0, min_dim * 0.045),
        param1=90,
        param2=24,
        minRadius=4,
        maxRadius=max(18, int(min_dim * 0.25)),
    )
    if h_circles is not None:
        for det in np.asarray(h_circles).reshape(-1, 3):
            cx, cy, rad = float(det[0]), float(det[1]), float(det[2])
            rim_cov, inner_ratio = _ring_stats(cx, cy, rad)
            if rim_cov < 0.74:
                continue
            if not any(_dist((cx, cy), (c["cx"], c["cy"])) < max(14.0, rad * 0.7) for c in circle_cands):
                circle_cands.append({"cx": round(cx, 1), "cy": round(cy, 1), "r": round(rad, 1), "rim_cov": round(rim_cov, 2), "inner_ratio": round(inner_ratio, 2)})

    # HoughLinesP detects straight wires, axes, arrows, & ticks
    edges = cv2.Canny(gray_light, 60, 160, apertureSize=3)
    raw_lines = cv2.HoughLinesP(
        edges,
        rho=1,
        theta=math.pi / 180.0,
        threshold=28,
        minLineLength=max(14, int(min_dim * 0.045)),
        maxLineGap=8,
    )
    lines: list[dict[str, Any]] = []
    horiz_axes = 0
    vert_axes = 0

    def _tip_ink(tx: float, ty: float, ux: float, uy: float) -> float:
        # Measure perpendicular stroke flare slightly back from endpoint (excluding shaft radius |d|<=2)
        px, py = -uy, ux
        hits = 0
        for back in (6.0, 9.0, 12.0):
            cx, cy = tx - ux * back, ty - uy * back
            for d in range(-8, 9):
                if abs(d) <= 2:
                    continue
                sx, sy = int(round(cx + px * d)), int(round(cy + py * d))
                if 0 <= sx < w and 0 <= sy < h and fg[sy, sx] > 0:
                    hits += 1
        return float(hits)

    if raw_lines is not None:
        for seg in np.asarray(raw_lines).reshape(-1, 4)[:180]:
            x1, y1, x2, y2 = float(seg[0]), float(seg[1]), float(seg[2]), float(seg[3])
            length = math.hypot(x2 - x1, y2 - y1)
            dx, dy = abs(x2 - x1), abs(y2 - y1)
            if length >= w * 0.42 and dy <= 6.0:
                horiz_axes += 1
            if length >= h * 0.42 and dx <= 6.0:
                vert_axes += 1
            ux, uy = (x2 - x1) / max(1e-6, length), (y2 - y1) / max(1e-6, length)
            lines.append(
                {
                    "x1": round(x1, 1),
                    "y1": round(y1, 1),
                    "x2": round(x2, 1),
                    "y2": round(y2, 1),
                    "len": round(length, 1),
                    "tip_start": _tip_ink(x1, y1, -ux, -uy),
                    "tip_end": _tip_ink(x2, y2, ux, uy),
                }
            )

    # Annotate rects with collinear axis wire hints (distinguishes inline IEC resistors from boxes)
    for r in rects:
        has_h = any(
            abs(l["y1"] - l["y2"]) <= 6.0
            and r["y"] - 8 <= (l["y1"] + l["y2"]) / 2.0 <= r["y"] + r["h"] + 8
            and (max(l["x1"], l["x2"]) <= r["x"] + 18 or min(l["x1"], l["x2"]) >= r["x"] + r["w"] - 18)
            for l in lines
        )
        has_v = any(
            abs(l["x1"] - l["x2"]) <= 6.0
            and r["x"] - 8 <= (l["x1"] + l["x2"]) / 2.0 <= r["x"] + r["w"] + 8
            and (max(l["y1"], l["y2"]) <= r["y"] + 18 or min(l["y1"], l["y2"]) >= r["y"] + r["h"] - 18)
            for l in lines
        )
        r["has_axis_wires"] = "h" if has_h else ("v" if has_v else "")

    return {
        "width": w,
        "height": h,
        "rects": rects,
        "circles": circle_cands,
        "lines": lines[:120],
        "polygons": polygons[:12],
        "axes": {"horizontal": horiz_axes > 0, "vertical": vert_axes > 0},
    }


def _clean_ocr_and_shapes(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any]) -> list[dict[str, Any]]:
    rects = shapes["rects"]
    circles = shapes["circles"]
    cleaned_ocr: list[dict[str, Any]] = []
    for ob in ocr_boxes:
        txt = ob["text"].strip()
        # Drop single-character glyph artifacts caused by OCR misreading empty resistor rectangles or arrow dashes
        if txt in ("口", "日", "一", "—", "-", "|", "｜"):
            in_rect = any(
                r["x"] - 18 <= ob["cx"] <= r["x"] + r["w"] + 18 and r["y"] - 18 <= ob["cy"] <= r["y"] + r["h"] + 18
                for r in rects
            )
            if in_rect or txt in ("口", "—", "-"):
                continue
        cleaned_ocr.append(ob)

    # Remove tiny phantom circles formed inside characters like 'R', 'B', 'P', '8', '0'
    valid_circles: list[dict[str, Any]] = []
    for c in circles:
        inside_text_loop = False
        for ob in cleaned_ocr:
            if (ob["x1"] - 4 <= c["cx"] <= ob["x2"] + 4) and (ob["y1"] - 4 <= c["cy"] <= ob["y2"] + 4):
                ob_h = max(1.0, ob["y2"] - ob["y1"])
                if c["r"] * 2.0 <= ob_h * 1.15 and len(ob["text"]) <= 3 and not re.match(r"^[VAΩW]$", ob["text"]):
                    inside_text_loop = True
                    break
        if not inside_text_loop:
            valid_circles.append(c)
    shapes["circles"] = valid_circles
    return cleaned_ocr


def _point_to_seg_dist(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    dx, dy = x2 - x1, y2 - y1
    len2 = dx * dx + dy * dy
    if len2 <= 1e-6:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / len2))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def _match_text_to_shapes(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any]):
    rects = shapes["rects"]
    circles = shapes["circles"]
    used_ocr: set[int] = set()

    for r in rects:
        inside: list[str] = []
        for idx, ob in enumerate(ocr_boxes):
            if (r["x"] - 8 <= ob["cx"] <= r["x"] + r["w"] + 8) and (r["y"] - 8 <= ob["cy"] <= r["y"] + r["h"] + 8):
                inside.append(ob["text"])
                used_ocr.add(idx)
        r["label"] = " ".join(inside).strip()

    for c in circles:
        near: list[str] = []
        for idx, ob in enumerate(ocr_boxes):
            if idx in used_ocr:
                continue
            if _dist((c["cx"], c["cy"]), (ob["cx"], ob["cy"])) <= max(18.0, c["r"] * 1.4):
                near.append(ob["text"])
                used_ocr.add(idx)
        c["label"] = " ".join(near).strip()

    free_ocr = [ob for idx, ob in enumerate(ocr_boxes) if idx not in used_ocr]
    return free_ocr


def _is_circuit_domain(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any], hints: str) -> bool:
    hint_low = (hints or "").lower()
    if any(k in hint_low for k in ("电路", "运放", "rlc", "circuit")):
        return True
    if any(k in hint_low for k in ("力学", "弹簧", "阻尼", "机电", "mechanics")):
        return False
    joined = " ".join(b["text"] for b in ocr_boxes)
    min_dim = float(min(shapes["width"], shapes["height"]))
    small_circles = [c for c in shapes["circles"] if c["r"] <= max(28.0, min_dim * 0.08)]
    ctrl_tokens = len(re.findall(r"([RXYCUE]\(s\)|[GH]_?\d|PID|反馈|控制器|执行机构|被控对象)", joined))
    circuit_tokens = len(
        re.findall(
            r"(Ω|kΩ|MΩ|μF|uF|pF|mH|μH|mA|kV|V_?(?:in|out|cc|dd|s|o|ab)|[UuIi]_?[RCLE0-9]+|\b[RLCZ]\b|\b[RLCZ]_?\d\b|GND|运放|opamp|电阻|电感|电容|二端网络|端口|电压|电流)",
            joined,
        )
    )
    mech_tokens = len(re.findall(r"(F\(t\)|y\(t\)|x\(t\)|阻尼|弹簧|质量块|F_em|惯量)", joined))
    inline_resistors = [r for r in shapes["rects"] if r.get("has_axis_wires")]
    hollow_terminals = [c for c in small_circles if c.get("inner_ratio", 0.0) < 0.65]
    if mech_tokens >= 1 and circuit_tokens == 0 and len(inline_resistors) == 0:
        return False
    return (
        circuit_tokens >= 1
        or (len(inline_resistors) >= 1 and len(hollow_terminals) >= 1 and ctrl_tokens == 0)
        or (len(hollow_terminals) >= 2 and len(shapes["rects"]) <= 2 and len(shapes["lines"]) >= 2 and ctrl_tokens == 0)
    )


def _classify_engine(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any], target_engine: str, hints: str) -> str:
    req = (target_engine or "auto").strip().lower()
    if req == "circuit":
        req = "mechanics"
    valid_targets = {
        "sfg", "block", "mechanics", "chemistry", "geometry",
        "mathplot", "mermaid", "d2", "wavedrom", "vega-lite",
    }
    if req in valid_targets:
        return req

    hint_low = (hints or "").lower()
    if any(k in hint_low for k in ("信号流", "sfg", "梅森", "mason")):
        return "sfg"
    if any(k in hint_low for k in ("方框图", "控制框图", "block")):
        return "block"
    if any(k in hint_low for k in ("化学", "烧杯", "试管", "烧瓶", "滴定", "冷凝", "酒精灯", "chemistry")):
        return "chemistry"
    if any(k in hint_low for k in ("电路", "运放", "rlc", "circuit", "力学", "弹簧", "阻尼", "机电", "mechanics")):
        return "mechanics"
    if any(k in hint_low for k in ("几何", "三角形", "geometry")):
        return "geometry"
    if any(k in hint_low for k in ("函数", "图像", "曲线", "mathplot", "坐标")):
        return "mathplot"
    if "d2" in hint_low.split():
        return "d2"
    if any(k in hint_low for k in ("流程图", "时序图", "状态机", "mermaid")):
        return "mermaid"

    joined = " ".join(b["text"] for b in ocr_boxes)
    low = joined.lower()
    rects = shapes["rects"]
    circles = shapes["circles"]
    axes = shapes["axes"]
    min_dim = float(min(shapes["width"], shapes["height"]))

    small_circles = [c for c in circles if c["r"] <= max(28.0, min_dim * 0.08)]
    large_circles = [c for c in circles if c["r"] > max(32.0, min_dim * 0.09)]
    num_ticks = sum(1 for b in ocr_boxes if re.match(r"^-?\d+(\.\d+)?$", b["text"]))
    single_pts = sum(1 for b in ocr_boxes if re.match(r"^[A-Z][0-9']*$", b["text"]))

    ctrl_tokens = len(re.findall(r"([RXYCUE]\(s\)|[GH]_?\d|PID|反馈|控制器|执行机构|被控对象)", joined))
    chem_tokens = len(
        re.findall(
            r"(H2O|CO2|O2|HCl|NaOH|KMnO4|CaCO3|H2SO4|mL|mol/L|烧杯|试管|烧瓶|滴定|冷凝|酒精灯|铁架台|集气瓶)",
            joined,
        )
    )
    circuit_tokens = len(
        re.findall(
            r"(Ω|kΩ|MΩ|μF|uF|pF|mH|μH|mA|kV|V_?(?:in|out|cc|dd|s|o|ab)|[UuIi]_?[RCLE0-9]+|\b[RLCZ]\b|\b[RLCZ]_?\d\b|GND|运放|opamp|电阻|电感|电容|二端网络|端口|电压|电流)",
            joined,
        )
    )
    mech_tokens = len(re.findall(r"(F\(t\)|y\(t\)|x\(t\)|阻尼|弹簧|质量块|F_em|惯量)", joined))
    math_tokens = bool(re.search(r"(y\s*=|f\(x\)\s*=|sin|cos|tan|exp|log)", low))

    inline_resistors = [r for r in rects if r.get("has_axis_wires")]
    hollow_terminals = [c for c in small_circles if c.get("inner_ratio", 0.0) < 0.65]

    if (axes["horizontal"] and axes["vertical"] and num_ticks >= 3) or (math_tokens and num_ticks >= 3):
        return "mathplot"
    if chem_tokens >= 2:
        return "chemistry"
    if ctrl_tokens >= 2:
        # Distinguish Signal Flow Graph (nodes / circles without rectangular transfer boxes) vs Block Diagram
        if len(rects) == 0 or (len(small_circles) >= 3 and len(rects) <= 1):
            return "sfg"
        return "block"
    if circuit_tokens >= 2 or (len(inline_resistors) >= 1 and len(hollow_terminals) >= 1 and ctrl_tokens == 0):
        return "mechanics"
    if len(hollow_terminals) >= 2 and len(rects) <= 2 and len(shapes["lines"]) >= 2 and ctrl_tokens == 0:
        return "mechanics"
    if mech_tokens >= 2 or (mech_tokens >= 1 and len(rects) >= 1 and any(b["text"] in ("m", "k", "f", "c", "M", "J") for b in ocr_boxes)):
        return "mechanics"
    if len(small_circles) >= 4 and len(rects) == 0:
        return "sfg"
    if len(rects) >= 2 and len(small_circles) >= 1:
        return "block"
    if (len(large_circles) >= 1 or len(shapes["polygons"]) >= 1) and single_pts >= 2 and len(rects) == 0:
        return "geometry"
    if len(rects) >= 2 or len(ocr_boxes) >= 2:
        return "mermaid"
    return "mermaid"


def _synthesize_sfg(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any], free_ocr: list[dict[str, Any]]) -> str:
    w, h = shapes["width"], shapes["height"]
    circles = sorted(shapes["circles"], key=lambda c: c["cx"])
    # Filter plausible baseline nodes (clustered around median Y)
    if len(circles) >= 2:
        ys = sorted(c["cy"] for c in circles)
        base_y = ys[len(ys) // 2]
        line_nodes = [c for c in circles if abs(c["cy"] - base_y) <= max(28.0, h * 0.14)]
    else:
        base_y = h * 0.5
        line_nodes = []

    node_positions: list[tuple[str, float, float]] = []
    if len(line_nodes) >= 2:
        for idx, c in enumerate(line_nodes):
            lbl = _clean_label(c.get("label", ""))
            if idx == 0 and any(re.match(r"^[RCX]\(s\)$", b["text"], re.I) for b in free_ocr if b["cx"] <= c["cx"] + 30):
                left_io = [b for b in free_ocr if b["cx"] <= c["cx"] + 30 and re.match(r"^[RCX]\(s\)$", b["text"], re.I)]
                lbl = left_io[0]["text"]
            elif idx == len(line_nodes) - 1 and any(re.match(r"^[YC]\(s\)$", b["text"], re.I) for b in free_ocr if b["cx"] >= c["cx"] - 30):
                right_io = [b for b in free_ocr if b["cx"] >= c["cx"] - 30 and re.match(r"^[YC]\(s\)$", b["text"], re.I)]
                lbl = right_io[-1]["text"]
            if not lbl or len(lbl) > 10:
                if idx == 0:
                    lbl = "R(s)"
                elif idx == len(line_nodes) - 1:
                    lbl = "Y(s)"
                else:
                    lbl = f"x{idx}"
            node_positions.append((lbl, c["cx"], c["cy"]))
    else:
        # Fallback: infer from ordered OCR tokens
        io_start = next((b["text"] for b in ocr_boxes if re.match(r"^[RUX]\(s\)$", b["text"])), "R(s)")
        io_end = next((b["text"] for b in ocr_boxes if re.match(r"^[YC]\(s\)$", b["text"])), "Y(s)")
        gains = [b for b in ocr_boxes if re.match(r"^[-+]?[GH]_?\d+$|^[GH]\d+$", b["text"])]
        gains.sort(key=lambda b: b["cx"])
        n_mid = max(1, min(6, len(gains)))
        names = [io_start] + [f"x{i+1}" for i in range(n_mid)] + [io_end]
        for i, name in enumerate(names):
            px = w * (0.1 + 0.8 * i / max(1, len(names) - 1))
            node_positions.append((name, px, base_y))

    # Deduplicate names while preserving order
    seen_names: set[str] = set()
    uniq_nodes: list[tuple[str, float, float]] = []
    for i, (name, nx, ny) in enumerate(node_positions):
        nm = name.replace(":", "_").replace("->", "_")
        if nm in seen_names:
            nm = f"x{i}"
        seen_names.add(nm)
        uniq_nodes.append((nm, nx, ny))

    lines = ["title: 信号流图（图像识别生成）", "nodes: " + ", ".join(n[0] for n in uniq_nodes)]
    tol_y = max(24.0, h * 0.12)
    near_baseline = [b for b in free_ocr if abs(b["cy"] - base_y) <= tol_y and not re.match(r"^[RXYCU]\(s\)$", b["text"])]
    top_labels = [b for b in free_ocr if b["cy"] < base_y - tol_y]
    bot_labels = [b for b in free_ocr if b["cy"] > base_y + tol_y]

    for i in range(len(uniq_nodes) - 1):
        n1, x1, _ = uniq_nodes[i]
        n2, x2, _ = uniq_nodes[i + 1]
        mid_x = (x1 + x2) / 2.0
        cand = min(near_baseline, key=lambda b: abs(b["cx"] - mid_x), default=None)
        gain = cand["text"] if cand and abs(cand["cx"] - mid_x) <= max(45.0, abs(x2 - x1) * 0.65) else "1"
        if cand and gain == cand["text"]:
            near_baseline.remove(cand)
        lines.append(f"{n1} -> {n2}: {gain}")

    def nearest_node_idx(px: float) -> int:
        return min(range(len(uniq_nodes)), key=lambda i: abs(uniq_nodes[i][1] - px))

    for lb in top_labels[:4]:
        if len(uniq_nodes) >= 3:
            ci = nearest_node_idx(lb["cx"])
            i1 = max(0, ci - 1)
            i2 = min(len(uniq_nodes) - 1, i1 + 2 if i1 + 2 < len(uniq_nodes) else len(uniq_nodes) - 1)
            if i1 != i2:
                lines.append(f"{uniq_nodes[i1][0]} -> {uniq_nodes[i2][0]}: {lb['text']} | top")

    for lb in bot_labels[:4]:
        if len(uniq_nodes) >= 3:
            lbl_txt = lb["text"]
            if not lbl_txt.startswith("-") and re.search(r"H", lbl_txt):
                lbl_txt = "-" + lbl_txt
            ci = nearest_node_idx(lb["cx"])
            i1 = max(1, min(len(uniq_nodes) - 1, ci + 1))
            i2 = max(0, ci - 1)
            if i1 != i2:
                lines.append(f"{uniq_nodes[i1][0]} -> {uniq_nodes[i2][0]}: {lbl_txt} | bottom")

    return "\n".join(lines)


def _synthesize_block(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any], free_ocr: list[dict[str, Any]]) -> str:
    w, h = shapes["width"], shapes["height"]
    rects = shapes["rects"]
    circles = [c for c in shapes["circles"] if c["r"] <= max(28.0, min(w, h) * 0.08)]

    items: list[dict[str, Any]] = []
    for i, r in enumerate(rects):
        lbl = r.get("label") or f"G_{i+1}"
        items.append({"id": _safe_id("b", i + 1, lbl), "kind": "box", "label": lbl, "cx": r["cx"], "cy": r["cy"]})
    for i, c in enumerate(circles):
        items.append({"id": f"sum{i+1}", "kind": "sum", "label": "", "cx": c["cx"], "cy": c["cy"]})

    # Add explicit R(s) / Y(s) IO labels from free_ocr
    for ob in free_ocr:
        if re.match(r"^[RUX]\(s\)$", ob["text"], re.I):
            items.append({"id": "r_in", "kind": "io", "label": ob["text"], "cx": ob["cx"], "cy": ob["cy"]})
        elif re.match(r"^[YC]\(s\)$", ob["text"], re.I):
            items.append({"id": "y_out", "kind": "io", "label": ob["text"], "cx": ob["cx"], "cy": ob["cy"]})

    if not items:
        # Build clean chain from OCR labels when rectangles weren't crisp
        valid = [b for b in ocr_boxes if len(b["text"]) <= 18 and not re.match(r"^[+-]$", b["text"])]
        valid.sort(key=lambda b: (round(b["cy"] / max(30.0, h * 0.2)), b["cx"]))
        for i, ob in enumerate(valid[:10]):
            kind = "io" if re.match(r"^[RXYCU]\(s\)$", ob["text"]) else "box"
            items.append({"id": _safe_id("n", i + 1, ob["text"]), "kind": kind, "label": ob["text"], "cx": ob["cx"], "cy": ob["cy"]})

    if not items:
        return "title: 控制工程方框图\nr: io R(s) @(0,0)\nsum1: sum @(1,0)\ng1: box G(s) @(2,0)\ny: io Y(s) @(3,0)\nr -> sum1 | +\nsum1 -> g1\ng1 -> y\ng1 -> sum1 | -"

    # Quantize spatial (cx, cy) onto grid columns & rows with collision resolution
    ys = sorted(it["cy"] for it in items)
    row_centers: list[float] = []
    row_tol = max(28.0, h * 0.14)
    for yv in ys:
        if not row_centers or abs(yv - row_centers[-1]) > row_tol:
            row_centers.append(yv)

    for it in items:
        it["row"] = min(range(len(row_centers)), key=lambda ri: abs(row_centers[ri] - it["cy"]))

    xs_sorted = sorted(items, key=lambda it: it["cx"])
    col_step = max(48.0, w / max(5.0, float(len(items) + 1)))
    min_x = xs_sorted[0]["cx"]
    occupied: set[tuple[float, int]] = set()
    for it in xs_sorted:
        c_val = round((it["cx"] - min_x) / col_step * 2.0) / 2.0
        while (c_val, it["row"]) in occupied:
            c_val = round(c_val + 0.8, 1)
        occupied.add((c_val, it["row"]))
        it["col"] = c_val

    lines = ["title: 控制工程方框图（图像识别生成）"]
    for it in sorted(items, key=lambda x: (x["row"], x["col"])):
        if it["kind"] == "sum":
            lines.append(f"{it['id']}: sum @({it['col']},{it['row']})")
        elif it["kind"] == "io":
            lines.append(f"{it['id']}: io {it['label']} @({it['col']},{it['row']})")
        else:
            lines.append(f"{it['id']}: box {it['label']} @({it['col']},{it['row']})")

    # Connect main-row nodes left-to-right; attach branch-row feedback/feedforward blocks
    row_counts: dict[int, int] = {}
    for it in items:
        row_counts[it["row"]] = row_counts.get(it["row"], 0) + 1
    main_row = max(row_counts, key=lambda k: row_counts[k])

    main_items = sorted([it for it in items if it["row"] == main_row], key=lambda x: x["col"])
    for i in range(len(main_items) - 1):
        u, v = main_items[i], main_items[i + 1]
        if v["kind"] == "sum":
            lines.append(f"{u['id']} -> {v['id']} | +")
        else:
            lines.append(f"{u['id']} -> {v['id']}")

    branch_items = [it for it in items if it["row"] != main_row]
    sums = [it for it in main_items if it["kind"] == "sum"]
    for bi in branch_items:
        # Connect to closest summing junction or downstream/upstream main nodes
        if bi["row"] > main_row and sums:
            target_sum = min(sums, key=lambda s: abs(s["cx"] - bi["cx"]))
            src = max(
                [m for m in main_items if m["cx"] >= bi["cx"] and m["kind"] != "io"],
                key=lambda m: -abs(m["cx"] - bi["cx"]),
                default=main_items[-1],
            )
            if src["id"] != bi["id"]:
                lines.append(f"{src['id']} -> {bi['id']}")
            lines.append(f"{bi['id']} -> {target_sum['id']} | -")
        elif len(main_items) >= 2:
            left_m = min(main_items, key=lambda m: abs(m["cx"] - (bi["cx"] - 40)))
            right_m = min(main_items, key=lambda m: abs(m["cx"] - (bi["cx"] + 40)))
            if left_m["id"] != right_m["id"]:
                lines.append(f"{left_m['id']} -> {bi['id']}")
                lines.append(f"{bi['id']} -> {right_m['id']}" + (" | +" if right_m["kind"] == "sum" else ""))

    return "\n".join(lines)


def _norm_circuit_label(raw: str, is_current: bool = False) -> str:
    txt = _clean_label(raw)
    if not txt:
        return ""
    if is_current and re.match(r"^I([A-Z0-9])$", txt):
        return f"i_{txt[1]}"
    m = re.match(r"^([iIuUvVRrLCZ])([A-Za-z0-9])$", txt)
    if m and txt not in ("IC", "DC", "AC"):
        return f"{m.group(1)}_{m.group(2)}"
    return txt


def _merge_collinear_segments(segs: list[dict[str, Any]], tol: float = 10.0) -> list[dict[str, Any]]:
    horiz = [s for s in segs if abs(s["y1"] - s["y2"]) <= 6.0]
    vert = [s for s in segs if abs(s["x1"] - s["x2"]) <= 6.0 and abs(s["y1"] - s["y2"]) > 6.0]
    diag = [s for s in segs if abs(s["y1"] - s["y2"]) > 6.0 and abs(s["x1"] - s["x2"]) > 6.0]
    merged: list[dict[str, Any]] = []

    # Merge horizontal bands
    horiz_norm = []
    for s in horiz:
        x1, x2 = min(s["x1"], s["x2"]), max(s["x1"], s["x2"])
        ts, te = (s.get("tip_start", 0.0), s.get("tip_end", 0.0)) if s["x1"] <= s["x2"] else (s.get("tip_end", 0.0), s.get("tip_start", 0.0))
        horiz_norm.append({"x1": x1, "x2": x2, "y": (s["y1"] + s["y2"]) / 2.0, "tip_start": ts, "tip_end": te})
    horiz_norm.sort(key=lambda s: (s["y"], s["x1"]))
    h_groups: list[dict[str, Any]] = []
    for s in horiz_norm:
        matched = False
        for g in h_groups:
            if abs(g["y"] - s["y"]) <= tol and s["x1"] <= g["x2"] + 28.0 and s["x2"] >= g["x1"] - 28.0:
                if s["x1"] < g["x1"]:
                    g["x1"] = s["x1"]
                    g["tip_start"] = max(g["tip_start"], s["tip_start"])
                if s["x2"] > g["x2"]:
                    g["x2"] = s["x2"]
                    g["tip_end"] = max(g["tip_end"], s["tip_end"])
                g["y"] = (g["y"] + s["y"]) / 2.0
                matched = True
                break
        if not matched:
            h_groups.append(dict(s))
    for g in h_groups:
        merged.append({"x1": g["x1"], "y1": g["y"], "x2": g["x2"], "y2": g["y"], "orient": "h", "len": g["x2"] - g["x1"], "tip_start": g["tip_start"], "tip_end": g["tip_end"]})

    # Merge vertical bands
    vert_norm = []
    for s in vert:
        y1, y2 = min(s["y1"], s["y2"]), max(s["y1"], s["y2"])
        ts, te = (s.get("tip_start", 0.0), s.get("tip_end", 0.0)) if s["y1"] <= s["y2"] else (s.get("tip_end", 0.0), s.get("tip_start", 0.0))
        vert_norm.append({"x": (s["x1"] + s["x2"]) / 2.0, "y1": y1, "y2": y2, "tip_start": ts, "tip_end": te})
    vert_norm.sort(key=lambda s: (s["x"], s["y1"]))
    v_groups: list[dict[str, Any]] = []
    for s in vert_norm:
        matched = False
        for g in v_groups:
            if abs(g["x"] - s["x"]) <= tol and s["y1"] <= g["y2"] + 28.0 and s["y2"] >= g["y1"] - 28.0:
                if s["y1"] < g["y1"]:
                    g["y1"] = s["y1"]
                    g["tip_start"] = max(g["tip_start"], s["tip_start"])
                if s["y2"] > g["y2"]:
                    g["y2"] = s["y2"]
                    g["tip_end"] = max(g["tip_end"], s["tip_end"])
                g["x"] = (g["x"] + s["x"]) / 2.0
                matched = True
                break
        if not matched:
            v_groups.append(dict(s))
    for g in v_groups:
        merged.append({"x1": g["x"], "y1": g["y1"], "x2": g["x"], "y2": g["y2"], "orient": "v", "len": g["y2"] - g["y1"], "tip_start": g["tip_start"], "tip_end": g["tip_end"]})

    for s in diag[:20]:
        merged.append({**s, "orient": "d"})
    return merged


def _synthesize_circuit(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any]) -> str:
    joined = " ".join(b["text"] for b in ocr_boxes)
    labels = [b["text"] for b in sorted(ocr_boxes, key=lambda b: b["cx"])]
    w = max(1.0, float(shapes["width"]))
    h = max(1.0, float(shapes["height"]))

    # Fast path for explicit Op-Amp schematic
    is_opamp = bool(re.search(r"(运放|opamp|R_?f\b|V_?out)", joined, re.I)) and (
        len(shapes["polygons"]) >= 1 or any(re.search(r"(运放|opamp|R_?f)", b["text"], re.I) for b in ocr_boxes)
    )
    if is_opamp:
        vin = next((l for l in labels if re.search(r"V_?in|U_?i", l, re.I)), "V_in")
        vout = next((l for l in labels if re.search(r"V_?out|U_?o", l, re.I)), "V_out")
        r_labels = [l for l in labels if re.match(r"R", l, re.I)]
        r1 = r_labels[0] if len(r_labels) > 0 else "R_1"
        rf = r_labels[1] if len(r_labels) > 1 else "R_f"
        return "\n".join(
            [
                "title: 运算放大器电路（图像识别生成）",
                f"node (45,92) : {vin}",
                f"resistor (45,92) -> (135,92) : {r1}",
                "node (135,92)",
                "wire (135,92) -> (165,92)",
                "wire (135,92) -> (135,42)",
                f"resistor (135,42) -> (240,42) : {rf}",
                "wire (240,42) -> (240,105)",
                "opamp (193,105)",
                "wire (145,120) -> (145,165)",
                "earth (145,165)",
                "wire (221,105) -> (275,105)",
                f"node (275,105) : {vout}",
            ]
        )

    # Free-form geometry-driven circuit/network reconstruction (open terminals, two-ports, multi-branch, closed loops)
    scale = min(400.0 / w, 260.0 / h)
    if w * scale < 280.0:
        scale = 340.0 / w
    ox, oy = 40.0, 44.0

    def tx(x: float) -> float:
        return round(x * scale + ox, 1)

    def ty(y: float) -> float:
        return round(y * scale + oy, 1)

    rects = list(shapes["rects"])
    circles = list(shapes["circles"])

    # Drop Hough line fragments forming the 4 edges of detected rectangles
    raw_wires: list[dict[str, Any]] = []
    for l in shapes["lines"]:
        mx, my = (l["x1"] + l["x2"]) / 2.0, (l["y1"] + l["y2"]) / 2.0
        on_rect_edge = False
        for r in rects:
            in_rx = r["x"] - 10 <= l["x1"] <= r["x"] + r["w"] + 10 and r["x"] - 10 <= l["x2"] <= r["x"] + r["w"] + 10
            in_ry = r["y"] - 10 <= l["y1"] <= r["y"] + r["h"] + 10 and r["y"] - 10 <= l["y2"] <= r["y"] + r["h"] + 10
            if in_rx and in_ry and abs(my - r["cy"]) > 4.0:
                on_rect_edge = True
                break
        if not on_rect_edge:
            raw_wires.append(l)

    wires = _merge_collinear_segments(raw_wires, tol=max(10.0, min(w, h) * 0.05))
    used_ocr: set[int] = set()
    used_wire_idx: set[int] = set()
    out_lines: list[str] = ["title: 电路网络原理图（图像识别生成）"]

    # 1. Process hollow open terminals vs solid junctions vs sources/meters
    term_pts: list[tuple[float, float]] = []
    for c in circles:
        cx, cy, rad = c["cx"], c["cy"], c["r"]
        # Drop floating tiny circles (such as letter loops in 'R'/'P'/'O') disconnected from all wires/rects
        if raw_wires or rects:
            min_wire_d = min(
                (_point_to_seg_dist(cx, cy, l["x1"], l["y1"], l["x2"], l["y2"]) for l in raw_wires),
                default=9999.0,
            )
            min_rect_d = min(
                (max(0.0, r["x"] - cx, cx - (r["x"] + r["w"]), r["y"] - cy, cy - (r["y"] + r["h"])) for r in rects),
                default=9999.0,
            )
            if rad <= 16.0 and min(min_wire_d, min_rect_d) > max(20.0, rad * 1.9):
                continue
        if rad <= max(20.0, min(w, h) * 0.095) and c.get("inner_ratio", 0.0) < 0.65:
            lbl = ""
            # Only bind short port labels sitting adjacent to terminal (e.g. '1', "1'", 'a', 'b', '+', '-')
            best_i = min(
                (i for i, ob in enumerate(ocr_boxes) if i not in used_ocr and _dist((cx, cy), (ob["cx"], ob["cy"])) <= max(24.0, rad * 2.2) and len(ob["text"]) <= 3 and not re.match(r"^[RCLZ]$", ob["text"])),
                key=lambda i: _dist((cx, cy), (ocr_boxes[i]["cx"], ocr_boxes[i]["cy"])),
                default=-1,
            )
            if best_i >= 0:
                lbl = _norm_circuit_label(ocr_boxes[best_i]["text"])
                used_ocr.add(best_i)
            out_lines.append(f"terminal ({tx(cx)},{ty(cy)})" + (f" : {lbl}" if lbl else ""))
            term_pts.append((cx, cy))
        elif rad <= 10.0 and c.get("inner_ratio", 0.0) >= 0.58:
            out_lines.append(f"node ({tx(cx)},{ty(cy)})")
            term_pts.append((cx, cy))
        else:
            near = [
                (i, ob) for i, ob in enumerate(ocr_boxes)
                if i not in used_ocr and _dist((cx, cy), (ob["cx"], ob["cy"])) <= max(36.0, rad * 2.2)
            ]
            if not near and rad <= max(24.0, min(w, h) * 0.12):
                out_lines.append(f"terminal ({tx(cx)},{ty(cy)})")
                term_pts.append((cx, cy))
                continue
            near_txt = " ".join(ob["text"] for _, ob in near)
            for i, _ in near:
                used_ocr.add(i)
            lbl = _norm_circuit_label(near[0][1]["text"]) if near else "V_s"
            if re.search(r"^I|↑|↓|A", near_txt):
                cmd = "meter" if near_txt.strip() == "A" else "current"
                out_lines.append(f"{cmd} ({tx(cx)},{ty(cy)}) : {lbl}")
            elif re.search(r"~|AC|sin", near_txt, re.I):
                out_lines.append(f"ac_source ({tx(cx)},{ty(cy)}) : {lbl}")
            elif near_txt.strip() == "V":
                out_lines.append(f"meter ({tx(cx)},{ty(cy)}) : V")
            else:
                out_lines.append(f"voltage ({tx(cx)},{ty(cy)}) : {lbl}")
            term_pts.append((cx, cy))

    # 2. Process rectangles -> inline IEC resistor boxes (rbox) or general multi-port network blocks
    for r in rects:
        best_i = min(
            (i for i, ob in enumerate(ocr_boxes) if i not in used_ocr and _dist((r["cx"], r["cy"]), (ob["cx"], ob["cy"])) <= max(46.0, r["w"] * 1.1, r["h"] * 2.5) and len(ob["text"]) <= 14),
            key=lambda i: _dist((r["cx"], r["cy"]), (ocr_boxes[i]["cx"], ocr_boxes[i]["cy"])),
            default=-1,
        )
        lbl = ""
        if best_i >= 0:
            lbl = _norm_circuit_label(ocr_boxes[best_i]["text"])
            used_ocr.add(best_i)
        is_res_like = bool(r.get("has_axis_wires")) or bool(re.match(r"^[RZ]|Ω", lbl))
        if is_res_like:
            if not lbl:
                lbl = "R"
            if r["w"] >= r["h"]:
                # Collect collinear horizontal wires touching this resistor on the left/right
                wy = r["cy"]
                sx, ex = float(r["x"] - 28), float(r["x"] + r["w"] + 28)
                for wi, ws in enumerate(wires):
                    if wi in used_wire_idx or ws["orient"] != "h":
                        continue
                    if abs(ws["y1"] - wy) <= max(12.0, r["h"] * 0.85):
                        if ws["x2"] <= r["cx"] + r["w"] * 0.6 and ws["x1"] < sx + 10:
                            sx = min(sx, ws["x1"])
                            used_wire_idx.add(wi)
                        elif ws["x1"] >= r["cx"] - r["w"] * 0.6 and ws["x2"] > ex - 10:
                            ex = max(ex, ws["x2"])
                            used_wire_idx.add(wi)
                # Snap span ends cleanly to nearby terminals
                for tc_x, tc_y in term_pts:
                    if abs(tc_y - wy) <= 14.0:
                        if tc_x < r["cx"] and abs(sx - tc_x) <= 22.0:
                            sx = tc_x + 4.5 / scale
                        elif tc_x > r["cx"] and abs(ex - tc_x) <= 22.0:
                            ex = tc_x - 4.5 / scale
                out_lines.append(f"rbox ({tx(sx)},{ty(wy)}) -> ({tx(ex)},{ty(wy)}) : {lbl}")
            else:
                wx = r["cx"]
                sy, ey = float(r["y"] - 28), float(r["y"] + r["h"] + 28)
                for wi, ws in enumerate(wires):
                    if wi in used_wire_idx or ws["orient"] != "v":
                        continue
                    if abs(ws["x1"] - wx) <= max(12.0, r["w"] * 0.85):
                        if ws["y2"] <= r["cy"] + r["h"] * 0.6:
                            sy = min(sy, ws["y1"])
                            used_wire_idx.add(wi)
                        elif ws["y1"] >= r["cy"] - r["h"] * 0.6:
                            ey = max(ey, ws["y2"])
                            used_wire_idx.add(wi)
                out_lines.append(f"rbox ({tx(wx)},{ty(sy)}) -> ({tx(wx)},{ty(ey)}) : {lbl}")
        else:
            mw = max(56.0, round(r["w"] * scale, 1))
            mh = max(34.0, round(r["h"] * scale, 1))
            out_lines.append(f"network ({tx(r['cx'])},{ty(r['cy'])}) {mw:.0f} {mh:.0f}" + (f" : {lbl or 'N'}"))

    # 3. Classify remaining straight lines into voltage reference bars (vbar), current arrows (iarrow), or plain wires
    for wi, ws in enumerate(wires):
        if wi in used_wire_idx:
            continue
        x1, y1, x2, y2 = ws["x1"], ws["y1"], ws["x2"], ws["y2"]
        mx, my = (x1 + x2) / 2.0, (y1 + y2) / 2.0

        # Check if vertical end ticks flank this horizontal bar (voltage reference bar |<-- u -->| )
        flank_ticks: list[int] = []
        tick_tol = max(44.0, w * 0.11)
        if ws["orient"] == "h" and ws["len"] >= w * 0.22:
            for ti, ts in enumerate(wires):
                if ti == wi or ti in used_wire_idx or ts["orient"] != "v":
                    continue
                if ts["y1"] - 12 <= my <= ts["y2"] + 12 and ts["len"] <= h * 0.45:
                    if abs(ts["x1"] - x1) <= tick_tol or abs(ts["x1"] - x2) <= tick_tol:
                        flank_ticks.append(ti)

        # Find nearest unused OCR label to this line segment
        near_i = min(
            (
                i for i, ob in enumerate(ocr_boxes)
                if i not in used_ocr and (
                    (x1 - 50 <= ob["cx"] <= x2 + 50 and abs(ob["cy"] - my) <= max(30.0, h * 0.20))
                    or _dist((x2, y2), (ob["cx"], ob["cy"])) <= max(40.0, w * 0.16)
                )
            ),
            key=lambda i: min(_dist((mx, my), (ocr_boxes[i]["cx"], ocr_boxes[i]["cy"])), _dist((x2, y2), (ocr_boxes[i]["cx"], ocr_boxes[i]["cy"]))),
            default=-1,
        )
        near_txt = ocr_boxes[near_i]["text"] if near_i >= 0 else ""

        if len(flank_ticks) >= 2 or (near_i >= 0 and re.match(r"^[uUvV](_?[A-Za-z0-9]+)?$", near_txt)):
            used_wire_idx.add(wi)
            for ti in flank_ticks:
                used_wire_idx.add(ti)
            if flank_ticks:
                txs = [wires[ti]["x1"] for ti in flank_ticks]
                x1, x2 = min(txs), max(txs)
            v_lbl = _norm_circuit_label(near_txt) if near_i >= 0 else "u"
            if near_i >= 0:
                used_ocr.add(near_i)
            out_lines.append(f"vbar ({tx(x1)},{ty(y1)}) -> ({tx(x2)},{ty(y2)}) : {v_lbl}")
            continue

        # Isolated branch current arrow near current OCR OR unconnected short horizontal segment
        touches_term = any(_dist((x1, y1), tp) <= 22.0 or _dist((x2, y2), tp) <= 22.0 for tp in term_pts)
        touches_rect = any(
            r["x"] - 22.0 <= x <= r["x"] + r["w"] + 22.0 and r["y"] - 22.0 <= y <= r["y"] + r["h"] + 22.0
            for r in rects for (x, y) in ((x1, y1), (x2, y2))
        )
        is_curr_ocr = near_i >= 0 and bool(re.match(r"^[iI](_?[A-Za-z0-9]+)?$", near_txt))
        if is_curr_ocr or (not touches_term and not touches_rect and ws["orient"] == "h" and ws["len"] <= w * 0.35):
            used_wire_idx.add(wi)
            if near_i >= 0:
                used_ocr.add(near_i)
            i_lbl = _norm_circuit_label(near_txt, is_current=True) if near_i >= 0 else "i"
            # Orient arrow direction using detected arrowhead ink asymmetry or OCR text side
            ax1, ay1, ax2, ay2 = x1, y1, x2, y2
            if ws.get("tip_start", 0) > ws.get("tip_end", 0) + 1.5:
                ax1, ay1, ax2, ay2 = x2, y2, x1, y1
            elif near_i >= 0 and ocr_boxes[near_i]["cx"] < x1 - 4:
                ax1, ay1, ax2, ay2 = x2, y2, x1, y1
            out_lines.append(f"iarrow ({tx(ax1)},{ty(ay1)}) -> ({tx(ax2)},{ty(ay2)}) : {i_lbl}")
            continue

        used_wire_idx.add(wi)
        out_lines.append(f"wire ({tx(x1)},{ty(y1)}) -> ({tx(x2)},{ty(y2)})")

    # 4. Place any remaining OCR labels at their exact spatial locations
    for i, ob in enumerate(ocr_boxes):
        if i in used_ocr or len(ob["text"]) > 20:
            continue
        out_lines.append(f"label ({tx(ob['cx'])},{ty(ob['cy'])}) : {_norm_circuit_label(ob['text'])}")

    if len(out_lines) <= 1:
        return "\n".join(
            [
                "title: 电子电路原理图（图像识别生成）",
                "terminal (60,80)",
                "rbox (65,80) -> (275,80) : R",
                "terminal (280,80)",
            ]
        )
    return "\n".join(out_lines)


def _synthesize_mechanics(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any]) -> str:
    joined = " ".join(b["text"] for b in ocr_boxes)
    is_hybrid = bool(re.search(r"(U_?a|R_?a|L_?a|F_?em|Bli)", joined, re.I))
    m_lbl = next((b["text"] for b in ocr_boxes if re.match(r"^[mM](/[jJ])?$|^M$|^J$", b["text"])), "m")
    k_lbl = next((b["text"] for b in ocr_boxes if b["text"] in ("k", "K", "k1", "k2")), "k")
    f_lbl = next((b["text"] for b in ocr_boxes if b["text"] in ("f", "c", "b", "c_1")), "f")
    force_lbl = next((b["text"] for b in ocr_boxes if re.search(r"F\(", b["text"])), "F(t)")
    disp_lbl = next((b["text"] for b in ocr_boxes if re.search(r"[xy]\(t\)", b["text"])), "y(t)")

    if is_hybrid:
        return "\n".join(
            [
                "title: 机电耦合混合系统（图像识别生成）",
                "voltage (70,135) : U_a(t)",
                "wire (70,120) -> (70,65)",
                "resistor (70,65) -> (160,65) : R_a",
                "inductor (160,65) -> (245,65) : L_a",
                "wire (245,65) -> (245,115)",
                f"mass (245,138) 70 44 : {m_lbl}",
                "wire (245,160) -> (245,210)",
                "wire (70,150) -> (70,210)",
                "wire (70,210) -> (245,210)",
                "wire (280,138) -> (330,138)",
                f"spring (330,138) -> (415,138) : {k_lbl}",
                f"damper (330,185) -> (415,185) : {f_lbl}",
                "wire (330,138) -> (330,185)",
                "wire (415,120) -> (415,205)",
                "ground (395,205) -> (435,205)",
                "arrow (255,96) -> (325,96) : F_em",
            ]
        )

    return "\n".join(
        [
            "title: 力学结构示意图（图像识别生成）",
            "ceiling (80,40) -> (240,40)",
            f"spring (160,40) -> (160,115) : {k_lbl}",
            f"arrow (106,58) -> (106,105) : {force_lbl}",
            f"mass (160,138) 84 44 : {m_lbl}",
            f"damper (160,160) -> (160,248) : {f_lbl}",
            f"disp (228,148) -> (228,205) : {disp_lbl}",
            "ground (80,248) -> (240,248)",
        ]
    )


def _synthesize_geometry(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any]) -> str:
    w = max(1.0, float(shapes["width"]))
    h = max(1.0, float(shapes["height"]))
    sx = 340.0 / w
    sy = 240.0 / h

    pt_boxes = [b for b in ocr_boxes if re.match(r"^[A-Z][0-9']*$", b["text"])]
    lines = ["title: 欧氏几何作图（图像识别生成）", "grid 360 260"]
    pts_added: list[str] = []

    if shapes["polygons"]:
        poly = shapes["polygons"][0]
        for idx, (vx, vy) in enumerate(poly[:6]):
            gx, gy = round(vx * sx + 10, 1), round(vy * sy + 10, 1)
            nearest = min(pt_boxes, key=lambda b: _dist((b["cx"], b["cy"]), (vx, vy)), default=None)
            if nearest and _dist((nearest["cx"], nearest["cy"]), (vx, vy)) <= max(35.0, min(w, h) * 0.16):
                name = nearest["text"]
                pt_boxes.remove(nearest)
            else:
                name = chr(65 + idx)
            if name in pts_added:
                name = f"P{idx+1}"
            pts_added.append(name)
            lines.append(f"point {name} ({gx:.0f},{gy:.0f}) : {name}")
        if len(pts_added) == 3:
            lines.append(f"triangle {pts_added[0]} {pts_added[1]} {pts_added[2]}")
        else:
            for i in range(len(pts_added)):
                lines.append(f"segment {pts_added[i]} -> {pts_added[(i+1)%len(pts_added)]}")
    elif len(pt_boxes) >= 2:
        for b in pt_boxes[:6]:
            gx, gy = round(b["cx"] * sx + 10, 1), round(b["cy"] * sy + 10, 1)
            pts_added.append(b["text"])
            lines.append(f"point {b['text']} ({gx:.0f},{gy:.0f}) : {b['text']}")
        if len(pts_added) == 3:
            lines.append(f"triangle {pts_added[0]} {pts_added[1]} {pts_added[2]}")
        elif len(pts_added) >= 2:
            for i in range(len(pts_added) - 1):
                lines.append(f"segment {pts_added[i]} -> {pts_added[i+1]}")

    for idx, c in enumerate(shapes["circles"][:3]):
        if c["r"] >= min(w, h) * 0.08:
            gx, gy = round(c["cx"] * sx + 10, 1), round(c["cy"] * sy + 10, 1)
            gr = round(c["r"] * (sx + sy) / 2.0, 1)
            lbl = c.get("label") or f"O{idx+1}"
            lines.append(f"circle ({gx:.0f},{gy:.0f}) {gr:.0f} : {lbl}")

    if len(lines) <= 2:
        lines.extend(
            [
                "point A (60,200) : A",
                "point B (290,200) : B",
                "point C (150,60) : C",
                "triangle A B C",
            ]
        )
    return "\n".join(lines)


def _synthesize_mathplot(ocr_boxes: list[dict[str, Any]]) -> str:
    joined = " ".join(b["text"] for b in ocr_boxes)
    m = re.search(r"(?:y|f\(x\))\s*=\s*([^\n,;]+)", joined, re.I)
    fn = m.group(1).strip() if m else "sin(x)"
    # Normalize unicode math symbols for function-plot
    fn = fn.replace("·", "*").replace("×", "*").replace("−", "-")
    nums = []
    for b in ocr_boxes:
        if re.match(r"^-?\d+(?:\.\d+)?$", b["text"]):
            try:
                nums.append(float(b["text"]))
            except ValueError:
                pass
    xdom = [-6, 6]
    if len(nums) >= 2:
        lo, hi = min(nums), max(nums)
        if lo < hi:
            xdom = [round(lo, 2), round(hi, 2)]
    return json.dumps(
        {
            "title": f"y = {fn}",
            "xDomain": xdom,
            "yDomain": [-4, 4],
            "data": [{"fn": fn}],
        },
        ensure_ascii=False,
        indent=2,
    )


def _synthesize_flowchart(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any], engine: str) -> str:
    rects = shapes["rects"]
    items: list[tuple[str, float, float]] = []
    for r in rects:
        if r.get("label"):
            items.append((r["label"], r["cx"], r["cy"]))
    if len(items) < 2:
        items = [(b["text"], b["cx"], b["cy"]) for b in ocr_boxes if len(b["text"]) <= 32]
    if not items:
        items = [("输入", 80.0, 120.0), ("处理", 200.0, 120.0), ("输出", 320.0, 120.0)]

    w, h = shapes["width"], shapes["height"]
    row_h = max(36.0, h * 0.16)
    items.sort(key=lambda it: (round(it[2] / row_h), it[1]))
    horizontal = w >= h * 1.15

    if engine == "d2":
        lines = [f"direction: {'right' if horizontal else 'down'}"]
        ids: list[str] = []
        for idx, (lbl, _, _) in enumerate(items[:14]):
            nid = f"n{idx+1}"
            ids.append(nid)
            lines.append(f"{nid}: {lbl.replace(':', ' ')}")
        for i in range(len(ids) - 1):
            lines.append(f"{ids[i]} -> {ids[i+1]}")
        return "\n".join(lines)

    # Mermaid flowchart with safe quoted node labels
    lines = [f"flowchart {'LR' if horizontal else 'TD'}"]
    ids = []
    for idx, (lbl, _, _) in enumerate(items[:14]):
        nid = f"N{idx+1}"
        ids.append(nid)
        safe = lbl.replace('"', "'")
        lines.append(f'    {nid}["{safe}"]')
    for i in range(len(ids) - 1):
        lines.append(f"    {ids[i]} --> {ids[i+1]}")
    return "\n".join(lines)


def _has_real_transparency(im) -> bool:
    if im.mode not in ("RGBA", "LA") and "transparency" not in im.info:
        return False
    rgba = im.convert("RGBA")
    alpha = rgba.getchannel("A")
    lo, _ = alpha.getextrema()
    return lo < 245


def _load_rgb_on_white(im):
    from PIL import Image

    if _has_real_transparency(im):
        rgba = im.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        return Image.alpha_composite(bg, rgba).convert("RGB")
    return im.convert("RGB")


def _compute_image_metrics(rgb_arr, ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any], orig_w: int, orig_h: int) -> dict[str, Any]:
    """Compute lightweight CV metrics to distinguish crisp vector/technical diagrams from photos, text screenshots, QR codes, etc."""
    import cv2
    import numpy as np

    h, w = rgb_arr.shape[:2]
    # Downsample large images for fast, consistent feature statistics
    max_side = 512
    if max(w, h) > max_side:
        scale_ds = max_side / float(max(w, h))
        ds = cv2.resize(rgb_arr, (max(1, int(w * scale_ds)), max(1, int(h * scale_ds))), interpolation=cv2.INTER_AREA)
    else:
        ds = rgb_arr
    ds_f = ds.astype(np.float32)
    dh, dw = ds.shape[:2]

    # Luminance & canvas uniformity (fraction of near-white or near-black background)
    lum = ds_f.mean(axis=2)
    white_ratio = float((lum > 225.0).mean())
    black_ratio = float((lum < 45.0).mean())
    uniform_bg_ratio = max(white_ratio, black_ratio)
    is_dark_bg = black_ratio > white_ratio
    bg_mask = (lum < 45.0) if is_dark_bg else (lum > 225.0)
    fg_mask = ~bg_mask
    fg_ratio = float(fg_mask.mean())

    # HSV saturation & Hasler-Susstrunk colorfulness
    hsv = cv2.cvtColor(ds, cv2.COLOR_RGB2HSV)
    sat = hsv[:, :, 1].astype(np.float32) / 255.0
    sat_high_ratio = float((sat > 0.28).mean())
    sat_fg_ratio = float((sat[fg_mask] > 0.28).mean()) if np.any(fg_mask) else 0.0

    rg = ds_f[:, :, 0] - ds_f[:, :, 1]
    yb = 0.5 * (ds_f[:, :, 0] + ds_f[:, :, 1]) - ds_f[:, :, 2]
    colorfulness = float(
        math.hypot(float(np.std(rg)), float(np.std(yb)))
        + 0.3 * math.hypot(float(np.mean(rg)), float(np.mean(yb)))
    )

    # Quantized palette diversity (16x16x16 = 4096 bins) — photos/gradients/heatmaps explode in occupied bins
    q = (ds // 16).astype(np.int32)
    codes = (q[:, :, 0] << 8) | (q[:, :, 1] << 4) | q[:, :, 2]
    unique_bins = int(np.unique(codes).size)
    fg_codes = codes[fg_mask]
    fg_unique_bins = int(np.unique(fg_codes).size) if fg_codes.size > 0 else 0

    # Continuous-tone / smooth shading ratio (pixels neither near-bg nor crisp dark/light ink nor flat color)
    gray_ds = cv2.cvtColor(ds, cv2.COLOR_RGB2GRAY).astype(np.float32)
    mid_tone_ratio = float(((gray_ds > 55.0) & (gray_ds < 205.0)).mean())
    gx = cv2.Sobel(gray_ds, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray_ds, cv2.CV_32F, 0, 1, ksize=3)
    grad_mag = np.hypot(gx, gy)
    # Natural images have broad medium-strength gradients; vector diagrams have mostly 0 or sharp edges
    soft_grad_ratio = float(((grad_mag > 12.0) & (grad_mag < 95.0)).mean())
    soft_grad_fg_ratio = float(((grad_mag[fg_mask] > 12.0) & (grad_mag[fg_mask] < 95.0)).mean()) if np.any(fg_mask) else 0.0

    # Color entropy (luminance 32-bin histogram)
    hist, _ = np.histogram(gray_ds, bins=32, range=(0, 256))
    probs = hist[hist > 0].astype(np.float64) / max(1.0, float(gray_ds.size))
    lum_entropy = float(-np.sum(probs * np.log2(probs)))

    # High-frequency alternating B/W transition density (catches QR codes / barcodes at any module width)
    bw = (gray_ds < 140.0).astype(np.uint8)
    h_trans = float((bw[:, 1:] != bw[:, :-1]).mean()) if dw > 1 else 0.0
    v_trans = float((bw[1:, :] != bw[:-1, :]).mean()) if dh > 1 else 0.0
    bw_trans_avg = 0.5 * (h_trans + v_trans)
    row_trans_avg = float((bw[:, 1:] != bw[:, :-1]).sum(axis=1).mean()) if dw > 1 else 0.0
    col_trans_avg = float((bw[1:, :] != bw[:-1, :]).sum(axis=0).mean()) if dh > 1 else 0.0
    max_axis_trans = max(row_trans_avg, col_trans_avg)
    is_qr_detected = False
    try:
        qr_det = cv2.QRCodeDetector()
        ok_qr, pts_qr = qr_det.detect(cv2.cvtColor(rgb_arr, cv2.COLOR_RGB2GRAY))
        is_qr_detected = bool(ok_qr and pts_qr is not None)
    except Exception:
        is_qr_detected = False

    # OCR text density metrics (catches dense text screenshots, tables, book pages, slides)
    total_chars = sum(len(re.sub(r"\s+", "", b["text"])) for b in ocr_boxes)
    ocr_box_count = len(ocr_boxes)
    ocr_area_sum = 0.0
    long_line_boxes = 0
    for b in ocr_boxes:
        bw_box = max(0.0, float(b["x2"]) - float(b["x1"]))
        bh_box = max(0.0, float(b["y2"]) - float(b["y1"]))
        ocr_area_sum += bw_box * bh_box
        if len(b["text"].strip()) >= 22:
            long_line_boxes += 1
    ocr_area_ratio = ocr_area_sum / max(1.0, float(shapes["width"] * shapes["height"]))
    avg_ocr_len = (total_chars / float(ocr_box_count)) if ocr_box_count > 0 else 0.0

    # Aspect ratio
    aspect = float(orig_w) / max(1.0, float(orig_h))

    return {
        "orig_w": orig_w,
        "orig_h": orig_h,
        "aspect": round(aspect, 3),
        "uniform_bg_ratio": round(uniform_bg_ratio, 3),
        "fg_ratio": round(fg_ratio, 3),
        "sat_high_ratio": round(sat_high_ratio, 3),
        "sat_fg_ratio": round(sat_fg_ratio, 3),
        "colorfulness": round(colorfulness, 2),
        "unique_bins": unique_bins,
        "fg_unique_bins": fg_unique_bins,
        "mid_tone_ratio": round(mid_tone_ratio, 3),
        "soft_grad_ratio": round(soft_grad_ratio, 3),
        "soft_grad_fg_ratio": round(soft_grad_fg_ratio, 3),
        "lum_entropy": round(lum_entropy, 3),
        "bw_trans_avg": round(bw_trans_avg, 3),
        "max_axis_trans": round(max_axis_trans, 2),
        "is_qr_detected": is_qr_detected,
        "total_chars": total_chars,
        "ocr_box_count": ocr_box_count,
        "long_line_boxes": long_line_boxes,
        "ocr_area_ratio": round(ocr_area_ratio, 3),
        "avg_ocr_len": round(avg_ocr_len, 2),
    }


def _evaluate_diagram_suitability(
    rgb_arr,
    ocr_boxes: list[dict[str, Any]],
    shapes: dict[str, Any],
    engine: str,
    orig_w: int,
    orig_h: int,
    used_template_fallback: bool,
    domain_evidence: dict[str, Any],
) -> dict[str, Any]:
    """
    Determine whether an image is genuinely suitable to be converted into Logos vector/DSL diagram code.
    Returns {suitable, confidence, skip_reason, metrics}.
    When unsuitable, document conversion MUST preserve the original image verbatim.
    """
    m = _compute_image_metrics(rgb_arr, ocr_boxes, shapes, orig_w, orig_h)
    rects = shapes["rects"]
    circles = shapes["circles"]
    lines = shapes["lines"]
    polygons = shapes["polygons"]
    axes = shapes["axes"]
    min_dim = float(min(shapes["width"], shapes["height"]))
    small_circles = [c for c in circles if c["r"] <= max(28.0, min_dim * 0.08)]
    large_circles = [c for c in circles if c["r"] > max(32.0, min_dim * 0.09)]
    shape_hits = len(rects) + len(circles) + (len(lines) // 3)

    def _reject(reason: str, conf: float = 0.20) -> dict[str, Any]:
        return {"suitable": False, "confidence": round(conf, 2), "skip_reason": reason, "metrics": m}

    # 1. Size & aspect ratio guardrails (tiny icons, decorative dividers, wide banners)
    if orig_w < 90 or orig_h < 70:
        return _reject("too_small", 0.10)
    if m["aspect"] > 5.5 or m["aspect"] < 0.18:
        return _reject("extreme_aspect_ratio", 0.12)

    # 2. Blank or over-inked solid block
    if m["fg_ratio"] < 0.005:
        return _reject("blank_or_sparse", 0.08)
    if m["fg_ratio"] > 0.72 and m["uniform_bg_ratio"] < 0.28:
        return _reject("non_uniform_background", 0.12)

    # 3. Natural photographs / shaded illustrations / medical scans / microscopy / heatmaps
    if m["uniform_bg_ratio"] < 0.48:
        return _reject("photo_or_non_uniform_bg", 0.15)
    if m["colorfulness"] >= 46.0 and m["fg_unique_bins"] >= 48:
        return _reject("color_rich_image_or_photo", 0.16)
    if m["unique_bins"] >= 95 and m["soft_grad_ratio"] >= 0.10:
        return _reject("continuous_tone_photo_or_render", 0.15)
    if m["fg_unique_bins"] >= 110:
        return _reject("complex_color_palette", 0.18)
    # Grayscale or cutout photo on a pure white/black background (e.g. X-ray, organ photo, product shot, shaded 3D render)
    if m["fg_ratio"] >= 0.08 and m["soft_grad_fg_ratio"] >= 0.48 and m["unique_bins"] >= 28:
        return _reject("shaded_illustration_or_cutout_photo", 0.18)
    if m["mid_tone_ratio"] >= 0.28 and m["lum_entropy"] >= 3.2 and shape_hits < 4:
        return _reject("high_midtone_photo_or_scan", 0.18)
    if m["sat_fg_ratio"] >= 0.60 and m["fg_unique_bins"] >= 35 and shape_hits < 3:
        return _reject("colorful_illustration_or_artwork", 0.20)

    # 4. QR code / barcode / dense texture guard (scale-invariant)
    if m.get("is_qr_detected"):
        return _reject("barcode_qr_or_dense_texture", 0.08)
    if m["bw_trans_avg"] >= 0.085 and m["ocr_box_count"] <= 2:
        return _reject("barcode_qr_or_dense_texture", 0.12)
    if m["bw_trans_avg"] >= 0.14:
        return _reject("barcode_qr_or_dense_texture", 0.10)
    if m["fg_ratio"] >= 0.18 and m.get("max_axis_trans", 0.0) >= 8.0 and m["ocr_box_count"] <= 2:
        return _reject("barcode_qr_or_dense_texture", 0.12)
    if m["fg_ratio"] >= 0.22 and len(rects) >= 10 and m["ocr_box_count"] == 0:
        return _reject("barcode_qr_or_dense_texture", 0.14)

    # 5. Dense prose / slide / document / table screenshot guard
    if m["long_line_boxes"] >= 2 and shape_hits < 4:
        return _reject("dense_text_screenshot", 0.18)
    if m["total_chars"] >= 110 and len(rects) < 3 and not domain_evidence.get("has_explicit_ctrl_or_circuit"):
        return _reject("dense_text_screenshot", 0.20)
    if m["ocr_box_count"] >= 8 and m["avg_ocr_len"] >= 16 and len(rects) < 3:
        return _reject("text_document_or_table", 0.22)
    if m["ocr_area_ratio"] >= 0.24 and len(rects) <= 1 and len(small_circles) <= 1 and not axes.get("horizontal"):
        return _reject("text_heavy_image", 0.22)

    # 6. Never replace a real figure with a hardcoded placeholder/template DSL
    if used_template_fallback:
        return _reject("template_fallback_only", 0.25)

    # 7. Per-engine positive structural verification (must genuinely match Logos DSL semantics)
    score = 0.40
    if m["uniform_bg_ratio"] >= 0.72:
        score += 0.14
    elif m["uniform_bg_ratio"] >= 0.56:
        score += 0.08
    if m["unique_bins"] <= 24:
        score += 0.10
    elif m["unique_bins"] <= 55:
        score += 0.04

    if engine == "sfg":
        has_struct = (domain_evidence.get("ctrl_tokens", 0) >= 2 and (len(small_circles) >= 2 or len(lines) >= 2)) or len(small_circles) >= 4
        if not has_struct:
            return _reject("insufficient_sfg_structure", 0.30)
        score += 0.22 + min(0.10, 0.03 * len(small_circles))
    elif engine == "block":
        has_struct = (
            (len(rects) >= 2 and (len(small_circles) >= 1 or domain_evidence.get("ctrl_tokens", 0) >= 1 or len(lines) >= 2))
            or (len(rects) >= 1 and len(small_circles) >= 1 and domain_evidence.get("ctrl_tokens", 0) >= 2)
        )
        if not has_struct:
            return _reject("insufficient_block_structure", 0.30)
        score += 0.22 + min(0.10, 0.03 * len(rects))
    elif engine == "mechanics":
        if not domain_evidence.get("is_circuit_real"):
            return _reject("specialized_mechanics_not_supported", 0.28)
        has_circuit = (
            (len(domain_evidence.get("inline_resistors", [])) >= 1 and len(domain_evidence.get("hollow_terminals", [])) >= 1)
            or (len(domain_evidence.get("hollow_terminals", [])) >= 2 and len(lines) >= 2)
            or (domain_evidence.get("circuit_tokens", 0) >= 2 and (len(rects) >= 1 or len(circles) >= 1) and len(lines) >= 2)
            or bool(domain_evidence.get("is_opamp"))
        )
        if not has_circuit:
            return _reject("insufficient_circuit_structure", 0.30)
        score += 0.24
    elif engine == "geometry":
        has_geom = (len(polygons) >= 1 or len(large_circles) >= 1) and domain_evidence.get("single_pts", 0) >= 2
        if not has_geom:
            return _reject("insufficient_geometry_structure", 0.28)
        score += 0.22
    elif engine == "mathplot":
        has_plot = bool(axes.get("horizontal") and axes.get("vertical") and domain_evidence.get("has_explicit_math_expr"))
        if not has_plot:
            return _reject("mathplot_missing_explicit_equation", 0.30)
        score += 0.24
    elif engine in ("mermaid", "d2"):
        # Require genuinely drawn boxes with text labels inside — never turn bare OCR lines into a flowchart
        labeled_rects = [r for r in rects if r.get("label")]
        if len(labeled_rects) < 2 or len(lines) < 1:
            return _reject("insufficient_flowchart_boxes", 0.26)
        if len(labeled_rects) < 3 and len(lines) < 2:
            return _reject("insufficient_flowchart_edges", 0.34)
        score += 0.20 + min(0.10, 0.03 * len(labeled_rects))
    elif engine == "chemistry":
        # Chemistry synthesis currently uses a fixed apparatus template — preserve original textbook figures!
        return _reject("specialized_chemistry_not_supported", 0.24)
    else:
        return _reject("unsupported_auto_engine", 0.25)

    # Penalize images with many loose unmatched OCR words (often complex infographics/annotated photos)
    if m["ocr_box_count"] >= 14 and len(rects) <= 2 and engine in ("mermaid", "d2", "block"):
        score -= 0.16

    final_conf = round(max(0.05, min(0.96, score)), 2)
    if final_conf < 0.62:
        return _reject("low_diagram_confidence", final_conf)
    return {"suitable": True, "confidence": final_conf, "skip_reason": "", "metrics": m}


def convert_image_to_diagram(
    image_path: str | Path,
    target_engine: str = "auto",
    hints: str = "",
) -> dict[str, Any]:
    """
    Analyze a scientific/engineering figure and return synthesized Logos DSL code
    alongside detected OCR boxes, geometric primitives, and suitability judgment.
    """
    from PIL import Image, ImageOps
    import numpy as np
    import tempfile

    src_path = Path(image_path).expanduser().resolve()
    if not src_path.exists():
        raise FileNotFoundError(f"图像文件不存在: {src_path}")

    with Image.open(src_path) as im:
        rgb = _load_rgb_on_white(im)
        orig_w, orig_h = rgb.size
        scale = 1.0
        pad = 20
        work_img = rgb
        if max(orig_w, orig_h) < 420 or min(orig_w, orig_h) < 220:
            scale = min(4.0, max(2.0, 440.0 / max(1, max(orig_w, orig_h))))
            work_img = rgb.resize((int(orig_w * scale), int(orig_h * scale)), Image.Resampling.BICUBIC)
        orig_rgb_arr = np.asarray(rgb)
        work_img = ImageOps.expand(work_img, border=pad, fill=(255, 255, 255))
        tf = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
        tmp_up = Path(tf.name)
        tf.close()
        work_img.save(tmp_up)
        rgb_arr = np.asarray(work_img)

    try:
        ocr_boxes = _extract_ocr_boxes(tmp_up, scale_back=1.0)
    finally:
        if tmp_up and tmp_up.exists():
            try:
                tmp_up.unlink()
            except Exception:
                pass

    shapes = _detect_primitives(rgb_arr)
    ocr_boxes = _clean_ocr_and_shapes(ocr_boxes, shapes)
    free_ocr = _match_text_to_shapes(ocr_boxes, shapes)
    engine = _classify_engine(ocr_boxes, shapes, target_engine, hints)

    joined_text = " ".join(b["text"] for b in ocr_boxes)
    min_dim = float(min(shapes["width"], shapes["height"]))
    small_circles = [c for c in shapes["circles"] if c["r"] <= max(28.0, min_dim * 0.08)]
    ctrl_tokens = len(re.findall(r"([RXYCUE]\(s\)|[GH]_?\d|PID|反馈|控制器|执行机构|被控对象)", joined_text))
    circuit_tokens = len(
        re.findall(
            r"(Ω|kΩ|MΩ|μF|uF|pF|mH|μH|mA|kV|V_?(?:in|out|cc|dd|s|o|ab)|[UuIi]_?[RCLE0-9]+|\b[RLCZ]\b|\b[RLCZ]_?\d\b|GND|运放|opamp|电阻|电感|电容|二端网络|端口|电压|电流)",
            joined_text,
        )
    )
    single_pts = sum(1 for b in ocr_boxes if re.match(r"^[A-Z][0-9']*$", b["text"]))
    inline_resistors = [r for r in shapes["rects"] if r.get("has_axis_wires")]
    hollow_terminals = [c for c in small_circles if c.get("inner_ratio", 0.0) < 0.65]
    has_explicit_math_expr = bool(re.search(r"(?:y|f\(x\))\s*=\s*[^\n,;]+", joined_text, re.I))
    is_opamp = bool(re.search(r"(运放|opamp|R_?f\b|V_?out)", joined_text, re.I)) and (
        len(shapes["polygons"]) >= 1 or any(re.search(r"(运放|opamp|R_?f)", b["text"], re.I) for b in ocr_boxes)
    )

    used_template_fallback = False
    is_circuit_real = False

    if engine == "sfg":
        code = _synthesize_sfg(ocr_boxes, shapes, free_ocr)
    elif engine == "block":
        code = _synthesize_block(ocr_boxes, shapes, free_ocr)
        if "r: io R(s) @(0,0)\nsum1: sum @(1,0)\ng1: box G(s) @(2,0)" in code:
            used_template_fallback = True
    elif engine == "mechanics":
        req_low = (target_engine or "").strip().lower()
        if req_low == "circuit" or _is_circuit_domain(ocr_boxes, shapes, hints):
            is_circuit_real = True
            code = _synthesize_circuit(ocr_boxes, shapes)
            if "rbox (65,80) -> (275,80) : R\nterminal (280,80)" in code:
                used_template_fallback = True
        else:
            code = _synthesize_mechanics(ocr_boxes, shapes)
            used_template_fallback = True
    elif engine == "chemistry":
        used_template_fallback = True
        eq_hint = " + ".join(b["text"] for b in ocr_boxes[:4] if len(b["text"]) <= 18) or "2KMnO4 ==[Δ]== K2MnO4 + MnO2 + O2↑"
        code = "\n".join([
            "title: 化学实验装置草图",
            "stand (95,180) 80 210",
            "clamp (95,110) -> (145,115)",
            "test_tube (170,115) 24 92 : 反应物 | tilt=-75,solid",
            "burner (195,185) 52 62 : 酒精灯 | flame",
            "tube (128,104), (110,98), (110,160), (265,160), (295,215)",
            "water_bath (315,210) 140 72 : 水槽 | liquid=70,color=clear",
            "gas_jar (315,165) 54 84 : 气体 | invert,gas",
            f"chem_eq (230,275) : {eq_hint}",
        ])
    elif engine == "geometry":
        code = _synthesize_geometry(ocr_boxes, shapes)
        if "point A (60,200) : A\npoint B (290,200) : B\npoint C (150,60) : C" in code:
            used_template_fallback = True
    elif engine == "mathplot":
        code = _synthesize_mathplot(ocr_boxes)
        if not has_explicit_math_expr:
            used_template_fallback = True
    elif engine == "d2":
        code = _synthesize_flowchart(ocr_boxes, shapes, "d2")
        if "n1: 输入\nn2: 处理\nn3: 输出" in code:
            used_template_fallback = True
    elif engine == "wavedrom":
        signals = [b["text"] for b in ocr_boxes[:5]] or ["CLK", "DATA"]
        used_template_fallback = not bool(ocr_boxes)
        code = json.dumps(
            {
                "signal": [
                    {"name": s[:12], "wave": "p......" if i == 0 else "01.010."}
                    for i, s in enumerate(signals)
                ]
            },
            ensure_ascii=False,
            indent=2,
        )
    elif engine == "vega-lite":
        used_template_fallback = True
        code = json.dumps(
            {
                "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
                "title": "图像提取图表",
                "mark": "bar",
                "data": {"values": [{"x": b["text"][:10], "y": idx + 1} for idx, b in enumerate(ocr_boxes[:6] or [{"text": "A"}])]},
                "encoding": {
                    "x": {"field": "x", "type": "nominal"},
                    "y": {"field": "y", "type": "quantitative"},
                },
            },
            ensure_ascii=False,
            indent=2,
        )
    else:
        engine = "mermaid"
        code = _synthesize_flowchart(ocr_boxes, shapes, "mermaid")
        if 'N1["输入"]' in code and 'N3["输出"]' in code:
            used_template_fallback = True

    explicit_target = bool(target_engine and target_engine.lower() not in ("", "auto"))
    domain_evidence = {
        "ctrl_tokens": ctrl_tokens,
        "circuit_tokens": circuit_tokens,
        "single_pts": single_pts,
        "inline_resistors": inline_resistors,
        "hollow_terminals": hollow_terminals,
        "has_explicit_math_expr": has_explicit_math_expr,
        "has_explicit_ctrl_or_circuit": ctrl_tokens >= 2 or circuit_tokens >= 2 or (len(inline_resistors) >= 1 and len(hollow_terminals) >= 1),
        "is_circuit_real": is_circuit_real,
        "is_opamp": is_opamp,
    }
    suitability = _evaluate_diagram_suitability(
        orig_rgb_arr, ocr_boxes, shapes, engine, orig_w, orig_h, used_template_fallback, domain_evidence
    )
    diag_suitable = bool(suitability["suitable"])
    is_diag = True if explicit_target else diag_suitable
    conf = float(suitability["confidence"])
    skip_reason = "" if diag_suitable else str(suitability["skip_reason"])

    return {
        "engine": engine,
        "code": code,
        "title": f"图像转 {engine.upper()} 绘图",
        "ocr_text": joined_text,
        "ocr_boxes": ocr_boxes[:40],
        "shape_summary": {
            "width": shapes["width"],
            "height": shapes["height"],
            "rect_count": len(shapes["rects"]),
            "circle_count": len(shapes["circles"]),
            "line_count": len(shapes["lines"]),
            "rects": shapes["rects"][:20],
            "circles": shapes["circles"][:20],
            "axes": shapes["axes"],
            "polygon_count": len(shapes["polygons"]),
        },
        "confidence": conf,
        "is_diagram": is_diag,
        "diagram_suitable": diag_suitable,
        "diagram_skip_reason": skip_reason,
        "image_decision": "convert_diagram" if is_diag else "preserve_original",
    }
