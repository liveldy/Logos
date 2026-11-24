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

    rects: list[dict[str, Any]] = []
    circle_cands: list[dict[str, Any]] = []
    polygons: list[list[tuple[float, float]]] = []

    for cnt in contours:
        area = float(cv2.contourArea(cnt))
        if area < 120.0:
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

        if len(approx) == 4 and 18 <= bw <= w * 0.65 and 16 <= bh <= h * 0.65:
            rect_fill = area / max(1.0, float(bw * bh))
            if rect_fill >= 0.70 and 0.2 <= aspect <= 8.0:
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
                        }
                    )
                continue

        if circularity >= 0.70 and 0.68 <= aspect <= 1.45 and 10 <= bw <= min_dim * 0.8:
            rad = round((bw + bh) / 4.0, 1)
            cx = round(x + bw / 2.0, 1)
            cy = round(y + bh / 2.0, 1)
            if not any(_dist((cx, cy), (c["cx"], c["cy"])) < max(12.0, rad * 0.5) for c in circle_cands):
                circle_cands.append({"cx": cx, "cy": cy, "r": rad})
            continue

        if 3 <= len(approx) <= 6 and area >= 500.0:
            pts = [(round(float(p[0]), 1), round(float(p[1]), 1)) for p in np.asarray(approx).reshape(-1, 2)]
            polygons.append(pts)

    # HoughCircles pass captures crisp thin-stroke summing junctions & SFG nodes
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
            if not any(_dist((cx, cy), (c["cx"], c["cy"])) < max(14.0, rad * 0.7) for c in circle_cands):
                circle_cands.append({"cx": round(cx, 1), "cy": round(cy, 1), "r": round(rad, 1)})

    # HoughLinesP detects straight wires, axes, arrows
    edges = cv2.Canny(gray_light, 60, 160, apertureSize=3)
    raw_lines = cv2.HoughLinesP(
        edges,
        rho=1,
        theta=math.pi / 180.0,
        threshold=36,
        minLineLength=max(18, int(min_dim * 0.06)),
        maxLineGap=8,
    )
    lines: list[dict[str, Any]] = []
    horiz_axes = 0
    vert_axes = 0
    if raw_lines is not None:
        for seg in np.asarray(raw_lines).reshape(-1, 4)[:160]:
            x1, y1, x2, y2 = float(seg[0]), float(seg[1]), float(seg[2]), float(seg[3])
            length = math.hypot(x2 - x1, y2 - y1)
            dx, dy = abs(x2 - x1), abs(y2 - y1)
            if length >= w * 0.42 and dy <= 6.0:
                horiz_axes += 1
            if length >= h * 0.42 and dx <= 6.0:
                vert_axes += 1
            lines.append(
                {
                    "x1": round(x1, 1),
                    "y1": round(y1, 1),
                    "x2": round(x2, 1),
                    "y2": round(y2, 1),
                    "len": round(length, 1),
                }
            )

    return {
        "width": w,
        "height": h,
        "rects": rects,
        "circles": circle_cands,
        "lines": lines[:80],
        "polygons": polygons[:12],
        "axes": {"horizontal": horiz_axes > 0, "vertical": vert_axes > 0},
    }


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


def _classify_engine(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any], target_engine: str, hints: str) -> str:
    req = (target_engine or "auto").strip().lower()
    valid_targets = {
        "sfg", "block", "mechanics", "circuit", "geometry",
        "mathplot", "mermaid", "d2", "wavedrom", "vega-lite",
    }
    if req in valid_targets:
        return req

    hint_low = (hints or "").lower()
    if any(k in hint_low for k in ("信号流", "sfg", "梅森", "mason")):
        return "sfg"
    if any(k in hint_low for k in ("方框图", "控制框图", "block")):
        return "block"
    if any(k in hint_low for k in ("电路", "运放", "rlc", "circuit")):
        return "circuit"
    if any(k in hint_low for k in ("力学", "弹簧", "阻尼", "机电", "mechanics")):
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
    circuit_tokens = len(re.findall(r"(Ω|μF|uF|mH|kΩ|V_?(?:in|out|cc|dd|s)|GND|运放|电压|电流|\b[RLC]_?\d\b)", joined, re.I))
    mech_tokens = len(re.findall(r"(F\(t\)|y\(t\)|x\(t\)|阻尼|弹簧|质量块|F_em|惯量)", joined))
    math_tokens = bool(re.search(r"(y\s*=|f\(x\)\s*=|sin|cos|tan|exp|log)", low))

    if (axes["horizontal"] and axes["vertical"] and num_ticks >= 3) or (math_tokens and num_ticks >= 3):
        return "mathplot"
    if circuit_tokens >= 2:
        return "circuit"
    if mech_tokens >= 2 or (mech_tokens >= 1 and len(rects) >= 1 and any(b["text"] in ("m", "k", "f", "c", "M", "J") for b in ocr_boxes)):
        return "mechanics"
    if ctrl_tokens >= 2:
        # Distinguish Signal Flow Graph (nodes / circles without rectangular transfer boxes) vs Block Diagram (rectangles + summing junctions)
        if len(rects) == 0 or (len(small_circles) >= 3 and len(rects) <= 1):
            return "sfg"
        return "block"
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


def _synthesize_circuit(ocr_boxes: list[dict[str, Any]], shapes: dict[str, Any]) -> str:
    joined = " ".join(b["text"] for b in ocr_boxes)
    labels = [b["text"] for b in sorted(ocr_boxes, key=lambda b: b["cx"])]
    is_opamp = bool(re.search(r"(运放|opamp|R_?f\b|V_?out)", joined, re.I))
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

    src = next((l for l in labels if re.search(r"V|U|E|电源", l)), "V_s")
    r_lbl = next((l for l in labels if re.search(r"^R|Ω", l)), "R")
    l_lbl = next((l for l in labels if re.search(r"^L|mH", l)), "L")
    c_lbl = next((l for l in labels if re.search(r"^C|μF|uF", l)), "C")
    has_l = any(re.search(r"^L|mH", l) for l in labels)
    lines = [
        "title: 电子电路原理图（图像识别生成）",
        f"ac_source (60,120) : {src}",
        "wire (60,105) -> (60,60)",
        f"resistor (60,60) -> (150,60) : {r_lbl}",
    ]
    if has_l:
        lines.append(f"inductor (150,60) -> (245,60) : {l_lbl}")
        lines.append(f"capacitor (245,60) -> (245,180) : {c_lbl}")
        end_x = 245
    else:
        lines.append(f"capacitor (150,60) -> (245,60) : {c_lbl}")
        lines.append("wire (245,60) -> (245,180)")
        end_x = 245
    lines.extend(
        [
            "wire (60,135) -> (60,180)",
            f"wire (60,180) -> ({end_x},180)",
            "earth (150,180)",
        ]
    )
    return "\n".join(lines)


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


def convert_image_to_diagram(
    image_path: str | Path,
    target_engine: str = "auto",
    hints: str = "",
) -> dict[str, Any]:
    """
    Analyze a scientific/engineering figure and return synthesized Logos DSL code
    alongside detected OCR boxes and geometric primitives.
    """
    from PIL import Image
    import numpy as np
    import tempfile

    src_path = Path(image_path).expanduser().resolve()
    if not src_path.exists():
        raise FileNotFoundError(f"图像文件不存在: {src_path}")

    with Image.open(src_path) as im:
        rgb = im.convert("RGB")
        orig_w, orig_h = rgb.size
        scale = 1.0
        ocr_input = src_path
        tmp_up: Path | None = None
        if min(orig_w, orig_h) < 420:
            scale = 2.0
            up = rgb.resize((int(orig_w * scale), int(orig_h * scale)), Image.Resampling.BICUBIC)
            tf = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
            tmp_up = Path(tf.name)
            tf.close()
            up.save(tmp_up)
            ocr_input = tmp_up
        rgb_arr = np.asarray(rgb)

    try:
        ocr_boxes = _extract_ocr_boxes(ocr_input, scale_back=scale)
    finally:
        if tmp_up and tmp_up.exists():
            try:
                tmp_up.unlink()
            except Exception:
                pass

    shapes = _detect_primitives(rgb_arr)
    free_ocr = _match_text_to_shapes(ocr_boxes, shapes)
    engine = _classify_engine(ocr_boxes, shapes, target_engine, hints)

    if engine == "sfg":
        code = _synthesize_sfg(ocr_boxes, shapes, free_ocr)
    elif engine == "block":
        code = _synthesize_block(ocr_boxes, shapes, free_ocr)
    elif engine == "circuit":
        code = _synthesize_circuit(ocr_boxes, shapes)
    elif engine == "mechanics":
        code = _synthesize_mechanics(ocr_boxes, shapes)
    elif engine == "geometry":
        code = _synthesize_geometry(ocr_boxes, shapes)
    elif engine == "mathplot":
        code = _synthesize_mathplot(ocr_boxes)
    elif engine == "d2":
        code = _synthesize_flowchart(ocr_boxes, shapes, "d2")
    elif engine == "wavedrom":
        signals = [b["text"] for b in ocr_boxes[:5]] or ["CLK", "DATA"]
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

    # Confidence / diagram likelihood check
    lum = rgb_arr.mean(axis=2)
    uniform_canvas = max(float((lum > 225).mean()), float((lum < 45).mean())) >= 0.45
    shape_hits = len(shapes["rects"]) + len(shapes["circles"]) + (len(shapes["lines"]) // 3)
    is_diag = bool(
        (target_engine and target_engine.lower() not in ("", "auto"))
        or (uniform_canvas and (shape_hits >= 2 or len(ocr_boxes) >= 2))
    )
    conf = min(0.95, round(0.42 + 0.08 * min(4, shape_hits) + 0.05 * min(5, len(ocr_boxes)), 2))

    return {
        "engine": engine,
        "code": code,
        "title": f"图像转 {engine.upper()} 绘图",
        "ocr_text": " ".join(b["text"] for b in ocr_boxes),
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
    }
