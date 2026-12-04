"""
Open-source Document -> Markdown + LaTeX Converter Engine for 知明 Logos.
Integrates:
  - Pix2Text (breezedeus/Pix2Text): Mixed Chinese/English OCR + LaTeX Math + Table + Layout
  - RapidOCR + RapidLaTeXOCR (RapidAI): Fast ONNX text OCR & single-formula LaTeX OCR
  - PyMuPDF4LLM (pymupdf/pymupdf4llm): Layout-aware PDF -> Markdown + smart Pix2Text page fallback
  - python-docx + OMML2LaTeX + MarkItDown (microsoft/markitdown): Word DOC/DOCX -> Markdown + LaTeX
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any
import uuid

# Ensure HuggingFace models download reliably when Pix2Text initializes
if not os.environ.get("HF_ENDPOINT"):
    os.environ["HF_ENDPOINT"] = "https://hf-mirror.com"

from omml_to_latex import omml_to_latex

_MODEL_LOCK = threading.Lock()
_P2T_INSTANCE = None
_RAPID_OCR = None
_RAPID_LATEX = None

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}
W_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
M_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/math}"


def _cleanup_broken_p2t_dir():
    appdata = os.environ.get("APPDATA")
    if appdata:
        tr = Path(appdata) / "pix2text" / "1.1" / "table-rec"
        if tr.exists() and not (tr / "config.json").exists():
            shutil.rmtree(tr, ignore_errors=True)


def _get_pix2text():
    global _P2T_INSTANCE
    with _MODEL_LOCK:
        if _P2T_INSTANCE is None:
            from pix2text import Pix2Text

            _cleanup_broken_p2t_dir()
            try:
                _P2T_INSTANCE = Pix2Text.from_config()
            except Exception:
                _cleanup_broken_p2t_dir()
                _P2T_INSTANCE = Pix2Text.from_config(enable_table=False)
        return _P2T_INSTANCE


def _get_rapid_ocr():
    global _RAPID_OCR
    with _MODEL_LOCK:
        if _RAPID_OCR is None:
            from rapidocr_onnxruntime import RapidOCR

            _RAPID_OCR = RapidOCR()
        return _RAPID_OCR


def _get_rapid_latex():
    global _RAPID_LATEX
    with _MODEL_LOCK:
        if _RAPID_LATEX is None:
            from rapid_latex_ocr import LaTeXOCR

            _RAPID_LATEX = LaTeXOCR()
        return _RAPID_LATEX


def _extract_equations(md_text: str) -> list[str]:
    eqs: list[str] = []
    for m in re.finditer(r"\$\$([\s\S]+?)\$\$", md_text):
        val = m.group(1).strip()
        if val:
            eqs.append(val)
    cleaned = re.sub(r"\$\$[\s\S]+?\$\$", "", md_text)
    for m in re.finditer(r"(?<!\\)\$([^\n$]+?)(?<!\\)\$", cleaned):
        val = m.group(1).strip()
        if val:
            eqs.append(val)
    return eqs


def _normalize_latex_markdown(text: str) -> str:
    # Normalize \[...\] and \(...\) into standard $$...$$ and $...$ for KaTeX/Markdown compatibility
    text = re.sub(r"\\\[([\s\S]*?)\\\]", lambda m: f"\n$$\n{m.group(1).strip()}\n$$\n", text)
    text = re.sub(r"\\\((.*?)\\\)", lambda m: f"${m.group(1).strip()}$", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _parse_page_range(page_range: str | None, total_pages: int, max_pages: int = 120) -> list[int]:
    """Parse 1-based page range string like '1-5,8,10-' into 0-based page indices."""
    if total_pages <= 0:
        return []
    raw = (page_range or "").strip()
    if not raw:
        limit = min(total_pages, max_pages) if max_pages > 0 else total_pages
        return list(range(limit))

    cap = total_pages
    selected: list[int] = []
    seen: set[int] = set()
    for part in re.split(r"[,，\s;]+", raw):
        part = part.strip()
        if not part:
            continue
        m_range = re.match(r"^(\d*)\s*[-~到至]\s*(\d*)$", part)
        if m_range:
            s_str, e_str = m_range.group(1), m_range.group(2)
            start_p = int(s_str) if s_str else 1
            end_p = int(e_str) if e_str else total_pages
            if end_p < start_p:
                start_p, end_p = end_p, start_p
            for p in range(max(1, start_p), min(total_pages, end_p) + 1):
                idx = p - 1
                if idx not in seen:
                    seen.add(idx)
                    selected.append(idx)
                    if len(selected) >= cap:
                        return selected
            continue
        if part.isdigit():
            p = int(part)
            if 1 <= p <= total_pages:
                idx = p - 1
                if idx not in seen:
                    seen.add(idx)
                    selected.append(idx)
                    if len(selected) >= cap:
                        return selected
    if not selected:
        limit = min(total_pages, max_pages) if max_pages > 0 else total_pages
        return list(range(limit))
    return selected


def get_pdf_info(
    file_path: str | Path,
    max_pages: int = 120,
    page_range: str = "",
) -> dict[str, Any]:
    import pymupdf as fitz

    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")
    with fitz.open(str(path)) as doc:
        total_pages = len(doc)
        selected_indices = _parse_page_range(page_range, total_pages, max_pages=max_pages)
        scanned_pages = sum(1 for idx in selected_indices if 0 <= idx < total_pages and _page_needs_ocr(doc[idx]))
    return {
        "total_pages": total_pages,
        "selected_indices": selected_indices,
        "scanned_pages": scanned_pages,
    }


def _analyze_figure_to_diagram(img_path: Path) -> dict[str, Any]:
    """
    Analyze an extracted figure via the shared OpenCV + RapidOCR image-to-diagram engine
    to decide whether it depicts a scientific/engineering diagram and synthesize draft DSL.
    """
    info: dict[str, Any] = {
        "ocr_text": "",
        "is_diagram": False,
        "suggested_engine": "",
        "draft_dsl": "",
    }
    try:
        from PIL import Image
        from image_diagram import convert_image_to_diagram

        with Image.open(img_path) as im:
            w, h = im.size
            if w < 70 or h < 70:
                return info

        conv = convert_image_to_diagram(img_path, target_engine="auto")
        info["ocr_text"] = conv.get("ocr_text", "")
        info["is_diagram"] = bool(conv.get("is_diagram"))
        if info["is_diagram"] and conv.get("code"):
            info["suggested_engine"] = str(conv.get("engine", ""))
            info["draft_dsl"] = str(conv.get("code", ""))
    except Exception:
        pass
    return info


def _save_and_record_figure(
    raw_bytes: bytes,
    ext: str,
    assets_dir: Path | None,
    assets_url_prefix: str,
) -> dict[str, Any] | None:
    if not raw_bytes or len(raw_bytes) < 600:
        return None
    ext = (ext or "png").lower().lstrip(".")
    if ext not in {"png", "jpg", "jpeg", "webp", "bmp"}:
        ext = "png"
    fig_id = uuid.uuid4().hex[:10]
    fname = f"fig_{fig_id}.{ext}"

    target_dir = assets_dir
    if target_dir is None:
        target_dir = Path(tempfile.gettempdir()) / "logos_figures"
    target_dir.mkdir(parents=True, exist_ok=True)
    img_path = target_dir / fname

    try:
        from PIL import Image
        import io as _io

        with Image.open(_io.BytesIO(raw_bytes)) as im:
            w, h = im.size
            if w < 70 or h < 70:
                return None
            if im.mode not in {"RGB", "RGBA"}:
                im = im.convert("RGB")
            im.save(img_path)
    except Exception:
        img_path.write_bytes(raw_bytes)

    analysis = _analyze_figure_to_diagram(img_path)
    url = assets_url_prefix.rstrip("/") + "/" + fname if assets_dir else ""
    return {
        "id": fig_id,
        "placeholder": f"<!--LOGOS_FIG:{fig_id}-->",
        "image_path": str(img_path),
        "image_url": url,
        **analysis,
    }


_NEW_BLOCK_RE = re.compile(
    r"^(?:#{1,6}\s|\d{1,3}[\.、\)）]\s*|[（\(]?[一二三四五六七八九十百]+[、\.\)）]|[A-H][\.、\)）](?=[^\dA-Za-z]|$|\s)|[•·▪\-\*]\s+|第[一二三四五六七八九十百\d]+[章节讲篇条]|【)"
)
_CJK_END_RE = re.compile(r"[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]$")
_CJK_START_RE = re.compile(r"^[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]")
_ASCII_ALNUM_END_RE = re.compile(r"[A-Za-z0-9]$")
_ASCII_ALNUM_START_RE = re.compile(r"^[A-Za-z0-9]")


def _run_rapidocr(img_input, use_cls: bool = False):
    ocr = _get_rapid_ocr()
    try:
        res, _ = ocr(img_input, use_cls=use_cls, box_thresh=0.42, unclip_ratio=1.7, text_score=0.40)
        return res or []
    except TypeError:
        res, _ = ocr(img_input)
        return res or []
    except Exception:
        res, _ = ocr(img_input)
        return res or []


def _smart_join_inline(left: str, right: str, gap: float, ref_h: float) -> str:
    left = left.rstrip()
    right = right.lstrip()
    if not left:
        return right
    if not right:
        return left
    if gap > max(2.2 * ref_h, 24.0):
        return f"{left}  {right}"
    if _CJK_END_RE.search(left) and _CJK_START_RE.search(right):
        if gap > 0.75 * ref_h:
            return f"{left} {right}"
        return f"{left}{right}"
    if gap > 0.28 * ref_h or (_ASCII_ALNUM_END_RE.search(left) and _ASCII_ALNUM_START_RE.search(right)):
        return f"{left} {right}"
    if re.search(r"[.,;:!?)]$", left) and _ASCII_ALNUM_START_RE.search(right):
        return f"{left} {right}"
    return f"{left}{right}"


def _join_wrapped_lines(prev_text: str, next_text: str) -> str:
    prev_text = prev_text.rstrip()
    next_text = next_text.lstrip()
    if not prev_text:
        return next_text
    if not next_text:
        return prev_text
    if prev_text.endswith("-") and len(prev_text) >= 2 and prev_text[-2].isascii() and next_text[0].isascii():
        return prev_text[:-1] + next_text
    if (_CJK_END_RE.search(prev_text) and _CJK_START_RE.search(next_text)) or (
        re.search(r"[，。；：？！、（）【】《》“”]$", prev_text)
    ):
        return prev_text + next_text
    if _ASCII_ALNUM_END_RE.search(prev_text) or _ASCII_ALNUM_START_RE.search(next_text):
        return f"{prev_text} {next_text}"
    return prev_text + next_text


def _ocr_rows_to_markdown(boxes: list[dict[str, Any]], col_w: float, median_h: float) -> str:
    if not boxes:
        return ""
    col_x0 = min(b["x0"] for b in boxes)
    col_x1 = max(b["x1"] for b in boxes)
    ordered = sorted(boxes, key=lambda b: (b["yc"], b["x0"]))
    rows: list[list[dict[str, Any]]] = []
    for b in ordered:
        if rows:
            last_row = rows[-1]
            row_yc = sum(it["yc"] for it in last_row) / len(last_row)
            row_h = max(min(it["h"] for it in last_row), 8.0)
            if abs(b["yc"] - row_yc) <= max(6.0, 0.48 * min(row_h, b["h"])):
                last_row.append(b)
                continue
        rows.append([b])

    row_objs: list[dict[str, Any]] = []
    for r in rows:
        r.sort(key=lambda it: it["x0"])
        avg_h = sum(it["h"] for it in r) / len(r)
        text = r[0]["text"]
        for i in range(1, len(r)):
            gap = r[i]["x0"] - r[i - 1]["x1"]
            text = _smart_join_inline(text, r[i]["text"], gap, avg_h)
        text = text.strip()
        if not text:
            continue
        r_x0 = r[0]["x0"]
        r_x1 = r[-1]["x1"]
        is_heading = (
            avg_h >= 1.38 * median_h
            and len(text) <= 45
            and not _NEW_BLOCK_RE.match(text)
            and abs(((r_x0 + r_x1) / 2.0) - (col_x0 + col_x1) / 2.0) < 0.28 * max(col_w, 100.0)
        )
        if is_heading and not text.startswith("#"):
            level = "#" if avg_h >= 1.60 * median_h and r[0]["y0"] < 0.25 * max(b["y1"] for b in boxes) else "##"
            text = f"{level} {text}"
        row_objs.append({
            "x0": r_x0,
            "x1": r_x1,
            "y0": min(it["y0"] for it in r),
            "y1": max(it["y1"] for it in r),
            "h": avg_h,
            "text": text,
            "heading": is_heading,
        })

    if not row_objs:
        return ""

    blocks: list[str] = []
    cur = row_objs[0]["text"]
    prev = row_objs[0]
    for ro in row_objs[1:]:
        vgap = ro["y0"] - prev["y1"]
        is_indented = (ro["x0"] - col_x0) > max(1.35 * median_h, 18.0) and (prev["x0"] - col_x0) <= 1.1 * median_h
        prev_short_terminal = (
            prev["x1"] < col_x1 - max(2.2 * median_h, 28.0)
            and bool(re.search(r"[。？！：.!?:”\"）)】]$", prev["text"]))
        )
        should_break = (
            prev["heading"]
            or ro["heading"]
            or vgap > max(7.0, 0.80 * median_h)
            or bool(_NEW_BLOCK_RE.match(ro["text"]))
            or is_indented
            or prev_short_terminal
        )
        if should_break:
            blocks.append(cur.strip())
            cur = ro["text"]
        else:
            cur = _join_wrapped_lines(cur, ro["text"])
        prev = ro
    if cur.strip():
        blocks.append(cur.strip())
    return "\n\n".join(blocks)


def _ocr_boxes_to_markdown(raw_result: list[Any], page_w: float, page_h: float) -> str:
    boxes: list[dict[str, Any]] = []
    for item in raw_result or []:
        if not item or len(item) < 2:
            continue
        pts, txt = item[0], str(item[1] or "").strip()
        if not txt:
            continue
        try:
            score = float(item[2]) if len(item) >= 3 and item[2] is not None else 1.0
        except Exception:
            score = 1.0
        if score < 0.28 and len(txt) <= 1:
            continue
        xs = [float(p[0]) for p in pts]
        ys = [float(p[1]) for p in pts]
        x0, x1 = min(xs), max(xs)
        y0, y1 = min(ys), max(ys)
        h = max(y1 - y0, 4.0)
        boxes.append({
            "x0": x0, "y0": y0, "x1": x1, "y1": y1,
            "h": h, "xc": (x0 + x1) / 2.0, "yc": (y0 + y1) / 2.0,
            "text": txt,
        })
    if not boxes:
        return ""
    hs = sorted(b["h"] for b in boxes)
    median_h = hs[len(hs) // 2]

    # Detect two-column layout cleanly when enough boxes fall on both sides of a central gutter
    best_split = None
    if len(boxes) >= 10 and page_w > 0:
        best_score = None
        for frac in range(44, 57):
            sx = page_w * (frac / 100.0)
            crossing = [b for b in boxes if b["x0"] < sx - 0.015 * page_w and b["x1"] > sx + 0.015 * page_w]
            body_crossing = [b for b in crossing if 0.12 * page_h < b["yc"] < 0.90 * page_h]
            if len(body_crossing) > 1:
                continue
            left_cnt = sum(1 for b in boxes if b["xc"] <= sx and b not in body_crossing)
            right_cnt = sum(1 for b in boxes if b["xc"] > sx and b not in body_crossing)
            left_chars = sum(len(b["text"]) for b in boxes if b["xc"] <= sx and b not in body_crossing)
            right_chars = sum(len(b["text"]) for b in boxes if b["xc"] > sx and b not in body_crossing)
            if left_cnt >= 4 and right_cnt >= 4 and left_chars >= 18 and right_chars >= 18:
                cand_score = (len(body_crossing), abs(frac - 50))
                if best_score is None or cand_score < best_score:
                    best_score = cand_score
                    best_split = sx

    if best_split is None:
        return _ocr_rows_to_markdown(boxes, page_w or max(b["x1"] for b in boxes), median_h)

    col_top_limit = page_h
    left_only = [b for b in boxes if b["x1"] <= best_split + 0.02 * page_w]
    right_only = [b for b in boxes if b["x0"] >= best_split - 0.02 * page_w]
    if left_only and right_only:
        col_top_limit = min(min(b["y0"] for b in left_only), min(b["y0"] for b in right_only))
    spanning = [b for b in boxes if b not in left_only and b not in right_only]
    headers = [b for b in spanning if b["yc"] <= col_top_limit + median_h]
    footers = [b for b in spanning if b["yc"] > col_top_limit + median_h]

    sections: list[str] = []
    for region, w_ref in ((headers, page_w), (left_only, best_split), (right_only, page_w - best_split), (footers, page_w)):
        md_part = _ocr_rows_to_markdown(region, w_ref, median_h)
        if md_part.strip():
            sections.append(md_part.strip())
    return "\n\n".join(sections)


def _ocr_pdf_page_to_markdown(page, dpi: int = 180) -> str:
    import numpy as np
    import pymupdf as fitz

    rect = page.rect
    max_dim_pts = max(float(rect.width or 0), float(rect.height or 0), 1.0)
    effective_dpi = dpi
    if (max_dim_pts * (dpi / 72.0)) > 2600:
        effective_dpi = max(96, int(2600.0 * 72.0 / max_dim_pts))
    pix = page.get_pixmap(dpi=effective_dpi, colorspace=fitz.csRGB, alpha=False)
    try:
        arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
        bgr = np.ascontiguousarray(arr[:, :, ::-1])
        raw = _run_rapidocr(bgr, use_cls=False)
        return _ocr_boxes_to_markdown(raw, float(pix.width), float(pix.height))
    finally:
        pix = None


def _ocr_image_to_markdown(file_path: Path, use_cls: bool = True) -> str:
    from PIL import Image
    import numpy as np

    with Image.open(file_path) as im:
        if im.mode != "RGB":
            im = im.convert("RGB")
        w, h = im.size
        arr = np.array(im, dtype=np.uint8)
    bgr = np.ascontiguousarray(arr[:, :, ::-1])
    raw = _run_rapidocr(bgr, use_cls=use_cls)
    return _ocr_boxes_to_markdown(raw, float(w), float(h))


def _has_meaningful_ocr_text(md: str) -> bool:
    cleaned = re.sub(r"<!--LOGOS_FIG:[^>]+-->", "", md or "")
    cleaned = re.sub(r"\s+", "", cleaned)
    return len(cleaned) >= 12


def convert_image(
    file_path: Path,
    mode: str = "auto",
    assets_dir: Path | None = None,
    assets_url_prefix: str = "/artifacts/",
    engine_flags: dict[str, bool] | None = None,
) -> dict[str, Any]:
    start = time.perf_counter()
    mode = (mode or "auto").lower()
    flags = engine_flags or {}
    allow_p2t = flags.get("pix2text", True)
    allow_rapid = flags.get("rapidocr", True)
    allow_latex = flags.get("rapid_latex_ocr", True)
    extracted_figures: list[dict[str, Any]] = []

    if mode == "formula":
        if allow_latex:
            try:
                latex_ocr = _get_rapid_latex()
                res, elapse = latex_ocr(str(file_path))
                latex = (res or "").strip()
                md = f"$$\n{latex}\n$$" if latex else ""
                return {
                    "markdown": md,
                    "equations": [latex] if latex else [],
                    "engine_used": "RapidLaTeXOCR (ONNX)",
                    "pages": 1,
                    "elapsed_ms": int((time.perf_counter() - start) * 1000),
                }
            except Exception:
                pass
        if not allow_p2t:
            raise RuntimeError("RapidLaTeXOCR 与 Pix2Text 公式引擎均已停用或不可用")
        p2t = _get_pix2text()
        out = p2t.recognize(str(file_path), file_type="formula")
        latex = str(out).strip()
        md = f"$$\n{latex}\n$$" if latex else ""
        return {
            "markdown": md,
            "equations": [latex] if latex else [],
            "engine_used": "Pix2Text (Formula Mode)",
            "pages": 1,
            "elapsed_ms": int((time.perf_counter() - start) * 1000),
        }

    if mode == "fast_ocr" or not allow_p2t:
        if not allow_rapid and mode == "fast_ocr":
            raise RuntimeError("RapidOCR 引擎已被管理员在 Holos 停用")
        try:
            md = _ocr_image_to_markdown(file_path, use_cls=True)
            engine_fast = "RapidOCR Layout Engine (ONNX)"
        except Exception:
            tess = shutil.which("tesseract")
            md = ""
            engine_fast = "Tesseract Fallback"
            if tess:
                try:
                    md = (subprocess.run([tess, str(file_path), "stdout", "-l", "chi_sim+eng"], capture_output=True, text=True, timeout=20).stdout or "").strip()
                except Exception:
                    md = ""
        md = _normalize_latex_markdown(str(md))
        return {
            "markdown": md,
            "equations": _extract_equations(md),
            "extracted_figures": [],
            "engine_used": engine_fast,
            "pages": 1,
            "elapsed_ms": int((time.perf_counter() - start) * 1000),
        }

    # Default / auto: RapidOCR layout OCR first if Pix2Text is unavailable or yields insufficient text
    md = ""
    engine = ""
    if mode == "auto":
        try:
            p2t = _get_pix2text()
            try:
                raw_p2t = p2t.recognize_page(str(file_path))
                if hasattr(raw_p2t, "to_markdown"):
                    with tempfile.TemporaryDirectory() as tmpd:
                        md_str = raw_p2t.to_markdown(tmpd)
                        if not md_str:
                            md_files = list(Path(tmpd).glob("*.md"))
                            md_str = md_files[0].read_text(encoding="utf-8") if md_files else ""
                        md = str(md_str or "")
                else:
                    md = str(raw_p2t or "")
                engine = "Pix2Text (Layout + OCR + LaTeX)"
            except Exception:
                out = p2t.recognize(str(file_path), file_type="text_formula", return_text=True)
                md = str(out or "")
                engine = "Pix2Text (Text+Formula)"
        except Exception:
            md = ""

    if not _has_meaningful_ocr_text(md):
        try:
            ocr_md = _ocr_image_to_markdown(file_path, use_cls=True)
            if _has_meaningful_ocr_text(ocr_md) or not md.strip():
                md = ocr_md
                engine = "RapidOCR Layout Engine (ONNX)"
        except Exception:
            tess = shutil.which("tesseract")
            if tess:
                try:
                    out_t = subprocess.run([tess, str(file_path), "stdout", "-l", "chi_sim+eng"], capture_output=True, text=True, timeout=20)
                    md = (out_t.stdout or "").strip()
                    engine = "Tesseract OCR Fallback"
                except Exception:
                    engine = engine or "Figure Analyzer"
            else:
                engine = engine or "Figure Analyzer"

    md = _normalize_latex_markdown(str(md))
    # Also inspect if the uploaded image itself is primarily a diagram so Go doc_convert can link diagram_render
    if mode in ("auto", "diagram"):
        try:
            fig = _save_and_record_figure(file_path.read_bytes(), file_path.suffix, assets_dir, assets_url_prefix)
            if fig and fig.get("is_diagram") and fig.get("draft_dsl"):
                extracted_figures.append(fig)
                if len(md.strip()) < 160 or mode == "diagram":
                    md = (md + "\n\n" + fig["placeholder"]).strip()
        except Exception:
            pass
    return {
        "markdown": md,
        "equations": _extract_equations(md),
        "extracted_figures": extracted_figures,
        "engine_used": engine or "RapidOCR Layout Engine (ONNX)",
        "pages": 1,
        "elapsed_ms": int((time.perf_counter() - start) * 1000),
    }


def _page_needs_ocr(page) -> bool:
    text = (page.get_text("text") or "").strip()
    images = page.get_images(full=True)
    # Garbled math glyph replacement chars often appear when PDF fonts lack ToUnicode
    if text.count("\ufffd") >= 3:
        return True
    # Virtually no extractable text -> treat as scanned/image page
    if len(text) < 15:
        return True
    # Sparse header/watermark text (< 50 chars) paired with a page-covering scan image (>= 35% page area)
    if len(text) < 50 and len(images) > 0:
        page_area = max(float(page.rect.width or 0) * float(page.rect.height or 0), 1.0)
        for info in images:
            try:
                for rect in page.get_image_rects(info[0]):
                    if (float(rect.width) * float(rect.height)) / page_area >= 0.35:
                        return True
            except Exception:
                pass
    return False


def _pdf_pages_fallback_md(doc, page_indices: list[int]) -> str:
    chunks: list[str] = []
    for idx in page_indices:
        if 0 <= idx < len(doc):
            txt = (doc[idx].get_text("text") or "").strip()
            if txt:
                chunks.append(txt)
    return "\n\n".join(chunks)


def convert_pdf(
    file_path: Path,
    mode: str = "auto",
    max_pages: int = 120,
    page_range: str = "",
    assets_dir: Path | None = None,
    assets_url_prefix: str = "/artifacts/",
    page_indices: list[int] | None = None,
    engine_flags: dict[str, bool] | None = None,
) -> dict[str, Any]:
    start = time.perf_counter()
    mode = (mode or "auto").lower()
    flags = engine_flags or {}
    allow_4llm = flags.get("pymupdf4llm", True)
    allow_rapid = flags.get("rapidocr", True)
    import pymupdf as fitz
    try:
        import pymupdf4llm
    except Exception:
        pymupdf4llm = None
    if not allow_4llm:
        pymupdf4llm = None

    with fitz.open(str(file_path)) as doc:
        total_pages = len(doc)
        if page_indices is not None:
            selected_indices = [int(i) for i in page_indices if 0 <= int(i) < total_pages]
        else:
            selected_indices = _parse_page_range(page_range, total_pages, max_pages=max_pages)

        sections: list[str] = []
        ocr_pages = 0
        extracted_figures = []
        seen_xrefs = set()
        ocr_dpi = 200 if mode == "ocr_all" else (165 if mode == "fast_ocr" else 180)

        for idx in selected_indices:
            page = doc[idx]
            is_scan_page = _page_needs_ocr(page)
            use_ocr = (mode in ("ocr_all", "fast_ocr") or is_scan_page) and allow_rapid
            page_md = ""
            if use_ocr:
                try:
                    page_md = _ocr_pdf_page_to_markdown(page, dpi=ocr_dpi)
                    if page_md.strip():
                        ocr_pages += 1
                except Exception:
                    page_md = ""
                if not page_md.strip():
                    page_md = _pdf_pages_fallback_md(doc, [idx])
            else:
                if pymupdf4llm is not None:
                    try:
                        page_md = pymupdf4llm.to_markdown(str(file_path), pages=[idx])
                    except Exception:
                        page_md = _pdf_pages_fallback_md(doc, [idx])
                else:
                    page_md = _pdf_pages_fallback_md(doc, [idx])

                page_figs: list[str] = []
                for img_info in page.get_images(full=True):
                    xref = img_info[0]
                    if xref in seen_xrefs:
                        continue
                    seen_xrefs.add(xref)
                    try:
                        extracted = doc.extract_image(xref)
                        fig = _save_and_record_figure(
                            extracted.get("image", b""),
                            extracted.get("ext", "png"),
                            assets_dir,
                            assets_url_prefix,
                        )
                        if fig:
                            extracted_figures.append(fig)
                            page_figs.append(fig["placeholder"])
                    except Exception:
                        pass
                if page_figs:
                    page_md = (page_md + "\n\n" + "\n\n".join(page_figs)).strip()

            page_md = _normalize_latex_markdown(page_md)
            if total_pages > 1:
                sections.append(f"<!-- Page {idx + 1} -->\n{page_md}")
            else:
                sections.append(page_md)

    combined = "\n\n---\n\n".join(s for s in sections if s.strip())
    if page_indices is None and len(selected_indices) < total_pages and not page_range.strip():
        combined += f"\n\n> *[已截取前 {len(selected_indices)} / {total_pages} 页进行转换]*"

    sel_cnt = len(selected_indices)
    engine_desc = (
        f"RapidOCR Layout Engine ({ocr_pages}/{sel_cnt} OCR pages)"
        if ocr_pages == sel_cnt and sel_cnt > 0
        else (
            f"PyMuPDF4LLM + RapidOCR Hybrid ({ocr_pages}/{sel_cnt} OCR pages)"
            if ocr_pages > 0
            else "PyMuPDF4LLM"
        )
    )
    return {
        "markdown": combined,
        "equations": _extract_equations(combined),
        "extracted_figures": extracted_figures,
        "engine_used": engine_desc,
        "ocr_pages": ocr_pages,
        "pages": total_pages,
        "selected_pages": [i + 1 for i in selected_indices],
        "elapsed_ms": int((time.perf_counter() - start) * 1000),
    }


A_NS = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
R_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
V_NS = "{urn:schemas-microsoft-com:vml}"


def _extract_docx_run_images(
    run_el: ET.Element,
    doc,
    assets_dir: Path | None,
    assets_url_prefix: str,
    extracted_figures: list[dict[str, Any]],
) -> list[str]:
    placeholders: list[str] = []
    rids: list[str] = []
    for blip in run_el.findall(f".//{A_NS}blip"):
        rid = blip.attrib.get(f"{R_NS}embed")
        if rid:
            rids.append(rid)
    for vim in run_el.findall(f".//{V_NS}imagedata"):
        rid = vim.attrib.get(f"{R_NS}id")
        if rid:
            rids.append(rid)
    for rid in rids:
        part = doc.part.related_parts.get(rid)
        if part is None:
            continue
        blob = getattr(part, "blob", b"")
        partname = str(getattr(part, "partname", "img.png"))
        ext = Path(partname).suffix or ".png"
        fig = _save_and_record_figure(blob, ext, assets_dir, assets_url_prefix)
        if fig:
            extracted_figures.append(fig)
            placeholders.append(fig["placeholder"])
    return placeholders


def _para_to_markdown(
    p_el: ET.Element,
    p_style: str,
    doc=None,
    assets_dir: Path | None = None,
    assets_url_prefix: str = "/artifacts/",
    extracted_figures: list[dict[str, Any]] | None = None,
) -> str:
    parts: list[str] = []
    for child in p_el:
        tag = child.tag
        if tag == f"{M_NS}oMathPara":
            tex = omml_to_latex(child)
            if tex:
                parts.append(f"\n$$\n{tex}\n$$\n")
        elif tag == f"{M_NS}oMath":
            tex = omml_to_latex(child)
            if tex:
                parts.append(f"${tex}$")
        elif tag == f"{W_NS}r":
            rpr = child.find(f"{W_NS}rPr")
            is_bold = rpr is not None and rpr.find(f"{W_NS}b") is not None
            is_italic = rpr is not None and rpr.find(f"{W_NS}i") is not None
            texts = [t.text or "" for t in child.findall(f"{W_NS}t")]
            txt = "".join(texts)
            if txt:
                if is_bold and is_italic:
                    txt = f"***{txt}***"
                elif is_bold:
                    txt = f"**{txt}**"
                elif is_italic:
                    txt = f"*{txt}*"
                parts.append(txt)
            if doc is not None and extracted_figures is not None:
                phs = _extract_docx_run_images(child, doc, assets_dir, assets_url_prefix, extracted_figures)
                for ph in phs:
                    parts.append(f"\n\n{ph}\n\n")
        elif tag == f"{W_NS}hyperlink":
            link_texts = [t.text or "" for t in child.findall(f".//{W_NS}t")]
            parts.append("".join(link_texts))

    line = "".join(parts).strip()
    if not line:
        return ""

    # Detect Heading 1..6 or Chinese 标题 1..6
    m = re.search(r"(?:Heading|heading|标题)\s*(\d)", p_style or "")
    if m and not line.startswith("$$"):
        lvl = min(max(int(m.group(1)), 1), 6)
        return f"{'#' * lvl} {line}"
    if p_style in ("Title", "标题"):
        return f"# {line}"
    if p_style in ("Subtitle", "副标题"):
        return f"## {line}"

    # List detection
    ppr = p_el.find(f"{W_NS}pPr")
    if ppr is not None and ppr.find(f"{W_NS}numPr") is not None:
        return f"- {line}"

    return line


def convert_docx(
    file_path: Path,
    mode: str = "auto",
    assets_dir: Path | None = None,
    assets_url_prefix: str = "/artifacts/",
) -> dict[str, Any]:
    start = time.perf_counter()
    from docx import Document

    doc = Document(str(file_path))
    blocks: list[str] = []
    extracted_figures: list[dict[str, Any]] = []

    # Map paragraph XML elements to styles
    para_styles = {p._element: (p.style.name if p.style else "") for p in doc.paragraphs}

    body = doc.element.body
    for child in body:
        if child.tag == f"{W_NS}p":
            style = para_styles.get(child, "")
            md_line = _para_to_markdown(
                child,
                style,
                doc=doc,
                assets_dir=assets_dir,
                assets_url_prefix=assets_url_prefix,
                extracted_figures=extracted_figures,
            )
            if md_line:
                blocks.append(md_line)
        elif child.tag == f"{M_NS}oMathPara":
            tex = omml_to_latex(child)
            if tex:
                blocks.append(f"$$\n{tex}\n$$")
        elif child.tag == f"{M_NS}oMath":
            tex = omml_to_latex(child)
            if tex:
                blocks.append(f"$$\n{tex}\n$$")
        elif child.tag == f"{W_NS}tbl":
            rows_md: list[list[str]] = []
            for tr in child.findall(f"{W_NS}tr"):
                row_cells: list[str] = []
                for tc in tr.findall(f"{W_NS}tc"):
                    cell_parts = []
                    for p in tc.findall(f"{W_NS}p"):
                        pm = _para_to_markdown(
                            p,
                            "",
                            doc=doc,
                            assets_dir=assets_dir,
                            assets_url_prefix=assets_url_prefix,
                            extracted_figures=extracted_figures,
                        )
                        if pm:
                            cell_parts.append(pm.replace("\n", " "))
                    row_cells.append(" ".join(cell_parts).replace("|", r"\|"))
                if row_cells:
                    rows_md.append(row_cells)
            if rows_md:
                ncols = max(len(r) for r in rows_md)
                norm = [r + [""] * (ncols - len(r)) for r in rows_md]
                header = "| " + " | ".join(norm[0]) + " |"
                sep = "| " + " | ".join(["---"] * ncols) + " |"
                body_rows = ["| " + " | ".join(r) + " |" for r in norm[1:]]
                blocks.append("\n".join([header, sep, *body_rows]))

    md = _normalize_latex_markdown("\n\n".join(blocks))
    engine = "python-docx + OMML2LaTeX"

    # Fallback / supplement with MarkItDown if document had virtually no parsed paragraphs
    if not md.strip():
        try:
            from markitdown import MarkItDown

            res = MarkItDown().convert(str(file_path))
            md = _normalize_latex_markdown(res.text_content or "")
            engine = "Microsoft MarkItDown"
        except Exception:
            pass

    return {
        "markdown": md,
        "equations": _extract_equations(md),
        "extracted_figures": extracted_figures,
        "engine_used": engine,
        "pages": 1,
        "elapsed_ms": int((time.perf_counter() - start) * 1000),
    }


def _format_legacy_doc_text(raw: str) -> str:
    """Normalize Word 97-2003 extracted text (table cells, line breaks, control codes) into Markdown."""
    if not raw:
        return ""
    # Strip Word field instruction spans (\x13 ... \x14 display \x15) keeping display text
    cleaned = re.sub(r"\x13[^\x14\x15]*\x14([^\x15]*)\x15", r"\1", raw)
    cleaned = re.sub(r"\x13[^\x15]*\x15", "", cleaned)
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n").replace("\x0b", "\n").replace("\x0c", "\n\n")
    lines: list[str] = []
    for line in cleaned.split("\n"):
        if "\x07" in line:
            cells = [re.sub(r"[\x00-\x1f]+", " ", c).strip() for c in line.split("\x07")]
            cells = [c for c in cells if c]
            if cells:
                lines.append(" | ".join(cells))
            continue
        clean_line = re.sub(r"[\x00-\x08\x0e-\x1f]+", "", line).strip()
        lines.append(clean_line)
    # Collapse excessive blank lines while keeping paragraph separation
    joined = re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()
    return _normalize_latex_markdown(joined)


def _extract_html_or_mht_doc(raw_bytes: bytes) -> str:
    """Convert HTML or MHTML documents saved with a .doc extension cleanly to Markdown."""
    head_ascii = raw_bytes[:512].decode("ascii", errors="ignore").lower()
    html_text = ""
    if "mime-version:" in head_ascii or "content-type: multipart" in head_ascii:
        import email

        msg = email.message_from_bytes(raw_bytes)
        parts = msg.walk() if msg.is_multipart() else [msg]
        for part in parts:
            ctype = (part.get_content_type() or "").lower()
            if ctype in ("text/html", "application/xhtml+xml"):
                payload = part.get_payload(decode=True) or b""
                charset = part.get_content_charset() or "utf-8"
                html_text = payload.decode(charset, errors="replace")
                break
    if not html_text:
        for enc in ("utf-8", "utf-16", "gb18030", "latin1"):
            try:
                html_text = raw_bytes.decode(enc)
                break
            except Exception:
                continue
    if not html_text:
        return ""
    try:
        from bs4 import BeautifulSoup
        from markdownify import markdownify as md_convert

        soup = BeautifulSoup(html_text, "html.parser")
        for tag in soup(["script", "style", "xml", "head"]):
            tag.decompose()
        body = soup.body or soup
        md = md_convert(str(body), heading_style="ATX")
        return _normalize_latex_markdown(md)
    except Exception:
        text = re.sub(r"<[^>]+>", " ", html_text)
        return _normalize_latex_markdown(re.sub(r"\s+", " ", text).strip())


def convert_doc_legacy(
    file_path: Path,
    mode: str = "auto",
    assets_dir: Path | None = None,
    assets_url_prefix: str = "/artifacts/",
) -> dict[str, Any]:
    """Convert legacy .doc -> Markdown+LaTeX via OOXML/HTML sniff, LibreOffice, COM, antiword, or legacy-doc."""
    start = time.perf_counter()
    raw_bytes = file_path.read_bytes()
    head_l = raw_bytes[:512].lstrip()
    head_ascii = head_l.decode("ascii", errors="ignore").lower()

    # 0a. Misnamed .docx (ZIP magic header) saved with .doc extension
    if head_l.startswith(b"PK\x03\x04"):
        res = convert_docx(file_path, mode=mode, assets_dir=assets_dir, assets_url_prefix=assets_url_prefix)
        res["engine_used"] = "OOXML (.doc extension) -> " + res["engine_used"]
        return res

    # 0b. HTML / MHTML saved with .doc extension (common in web/WPS exports)
    if (
        head_ascii.startswith("<html")
        or head_ascii.startswith("<!doctype")
        or "mime-version:" in head_ascii
        or "xmlns:w=\"urn:schemas-microsoft-com:office:word\"" in head_ascii
    ):
        md_html = _extract_html_or_mht_doc(raw_bytes)
        if md_html.strip():
            return {
                "markdown": md_html,
                "equations": _extract_equations(md_html),
                "extracted_figures": [],
                "engine_used": "HTML/MHTML (.doc export)",
                "pages": max(1, (len(md_html) + 1799) // 1800),
                "elapsed_ms": int((time.perf_counter() - start) * 1000),
            }

    with tempfile.TemporaryDirectory() as tmpd:
        tmp_out = Path(tmpd)
        profile_dir = tmp_out / "lo_profile"
        docx_path = tmp_out / (file_path.stem + ".docx")

        # 1. Try LibreOffice headless with an isolated profile directory (concurrency-safe)
        soffice = shutil.which("soffice") or shutil.which("libreoffice")
        kw = {"creationflags": 0x08000000} if os.name == "nt" else {}
        if soffice:
            subprocess.run(
                [
                    soffice,
                    "--headless",
                    f"-env:UserInstallation={profile_dir.as_uri()}",
                    "--convert-to",
                    "docx",
                    "--outdir",
                    str(tmp_out),
                    str(file_path),
                ],
                check=False,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=60,
                **kw,
            )

        # 2. On Windows, try Word / WPS COM automation via PowerShell
        if not docx_path.exists() and os.name == "nt":
            ps_script = f"""
$src = '{str(file_path).replace("'", "''")}'
$dst = '{str(docx_path).replace("'", "''")}'
foreach ($prog in @('Word.Application', 'KWPS.Application', 'WPS.Application')) {{
  try {{
    $app = New-Object -ComObject $prog
    $app.Visible = $false
    $doc = $app.Documents.Open($src, $false, $true)
    $doc.SaveAs2([ref]$dst, [ref]16)
    $doc.Close($false)
    $app.Quit()
    break
  }} catch {{}}
}}
"""
            subprocess.run(
                ["powershell", "-NoProfile", "-Command", ps_script],
                check=False,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=45,
                **kw,
            )

        if docx_path.exists():
            res = convert_docx(docx_path, mode=mode, assets_dir=assets_dir, assets_url_prefix=assets_url_prefix)
            res["engine_used"] = "LibreOffice/COM -> " + res["engine_used"]
            return res

    # 3. Try antiword CLI if installed
    antiword_bin = shutil.which("antiword")
    if antiword_bin:
        try:
            proc = subprocess.run(
                [antiword_bin, "-w", "0", str(file_path)],
                check=False,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=30,
                **({"creationflags": 0x08000000} if os.name == "nt" else {}),
            )
            if proc.returncode == 0 and proc.stdout:
                md_anti = _format_legacy_doc_text(proc.stdout.decode("utf-8", errors="replace"))
                if md_anti.strip():
                    return {
                        "markdown": md_anti,
                        "equations": _extract_equations(md_anti),
                        "extracted_figures": [],
                        "engine_used": "antiword (.doc)",
                        "pages": max(1, (len(md_anti) + 1799) // 1800),
                        "elapsed_ms": int((time.perf_counter() - start) * 1000),
                    }
        except Exception:
            pass

    # 4. Pure-Python open-source fallback: legacy-doc (Word 97-2003 CFBF PieceTable parser)
    try:
        from legacy_doc import extract_text as legacy_extract_text

        ext_res = legacy_extract_text(raw_bytes)
        md_legacy = _format_legacy_doc_text(ext_res.text or "")
        if md_legacy.strip():
            return {
                "markdown": md_legacy,
                "equations": _extract_equations(md_legacy),
                "extracted_figures": [],
                "engine_used": "legacy-doc (Pure-Python Word 97-2003)",
                "pages": max(1, (len(md_legacy) + 1799) // 1800),
                "elapsed_ms": int((time.perf_counter() - start) * 1000),
            }
    except Exception:
        pass

    # 5. Last resort fallback: MarkItDown (e.g. RTF or text-like variants)
    try:
        from markitdown import MarkItDown

        res = MarkItDown().convert(str(file_path))
        md = _normalize_latex_markdown(res.text_content or "")
        if md.strip():
            return {
                "markdown": md,
                "equations": _extract_equations(md),
                "extracted_figures": [],
                "engine_used": "MarkItDown (.doc fallback)",
                "pages": max(1, (len(md) + 1799) // 1800),
                "elapsed_ms": int((time.perf_counter() - start) * 1000),
            }
    except Exception:
        pass

    raise RuntimeError(
        "无法解析该旧版 .doc 文件：请确认文件未损坏、未加密，或先另存为 .docx 后重试。"
    )


def convert_document(
    file_path: str | Path,
    mode: str = "auto",
    max_pages: int = 120,
    page_range: str = "",
    assets_dir: str | Path | None = None,
    assets_url_prefix: str = "/artifacts/",
    page_indices: list[int] | None = None,
    engine_flags: dict[str, bool] | None = None,
) -> dict[str, Any]:
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")

    flags = engine_flags or {}
    adir = Path(assets_dir) if assets_dir else None
    ext = path.suffix.lower()
    if ext in IMAGE_EXTS:
        return convert_image(path, mode=mode, assets_dir=adir, assets_url_prefix=assets_url_prefix, engine_flags=flags)
    if ext == ".pdf":
        return convert_pdf(
            path,
            mode=mode,
            max_pages=max_pages,
            page_range=page_range,
            assets_dir=adir,
            assets_url_prefix=assets_url_prefix,
            page_indices=page_indices,
            engine_flags=flags,
        )
    if ext == ".docx":
        if not flags.get("docx_omml", True):
            raise RuntimeError("Word OMML 解析引擎已被管理员在 Holos 停用")
        return convert_docx(path, mode=mode, assets_dir=adir, assets_url_prefix=assets_url_prefix)
    if ext == ".doc":
        if not flags.get("libreoffice_doc", True):
            raise RuntimeError("LibreOffice/.doc 解析引擎已被管理员在 Holos 停用")
        return convert_doc_legacy(path, mode=mode, assets_dir=adir, assets_url_prefix=assets_url_prefix)
    if ext in {".md", ".markdown", ".txt", ".tex"}:
        text = path.read_text(encoding="utf-8", errors="replace")
        md = _normalize_latex_markdown(text)
        return {
            "markdown": md,
            "equations": _extract_equations(md),
            "engine_used": "Direct UTF-8 Reader",
            "pages": 1,
            "elapsed_ms": 1,
        }

    # Try Microsoft MarkItDown for other formats (pptx, xlsx, html, etc.)
    from markitdown import MarkItDown

    start = time.perf_counter()
    res = MarkItDown().convert(str(path))
    md = _normalize_latex_markdown(res.text_content or "")
    return {
        "markdown": md,
        "equations": _extract_equations(md),
        "engine_used": "Microsoft MarkItDown",
        "pages": 1,
        "elapsed_ms": int((time.perf_counter() - start) * 1000),
    }
