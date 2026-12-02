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
    return {
        "total_pages": total_pages,
        "selected_indices": selected_indices,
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


def convert_image(
    file_path: Path,
    mode: str = "auto",
    assets_dir: Path | None = None,
    assets_url_prefix: str = "/artifacts/",
) -> dict[str, Any]:
    start = time.perf_counter()
    mode = (mode or "auto").lower()
    extracted_figures: list[dict[str, Any]] = []

    if mode == "formula":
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

    if mode == "fast_ocr":
        try:
            ocr = _get_rapid_ocr()
            result, _ = ocr(str(file_path))
            lines = [item[1] for item in (result or []) if len(item) >= 2]
            md = "\n\n".join(lines)
            engine_fast = "RapidOCR (ONNX)"
        except Exception:
            tess = shutil.which("tesseract")
            md = ""
            engine_fast = "Tesseract Fallback"
            if tess:
                try:
                    md = (subprocess.run([tess, str(file_path), "stdout", "-l", "chi_sim+eng"], capture_output=True, text=True, timeout=20).stdout or "").strip()
                except Exception:
                    md = ""
        return {
            "markdown": md,
            "equations": [],
            "extracted_figures": [],
            "engine_used": engine_fast,
            "pages": 1,
            "elapsed_ms": int((time.perf_counter() - start) * 1000),
        }

    # Default: Pix2Text page/text_formula recognition (free Mathpix alternative), with RapidOCR fallback
    try:
        p2t = _get_pix2text()
        try:
            md = p2t.recognize_page(str(file_path))
            if hasattr(md, "to_markdown"):
                with tempfile.TemporaryDirectory() as tmpd:
                    md_str = md.to_markdown(tmpd)
                    if not md_str:
                        md_files = list(Path(tmpd).glob("*.md"))
                        md_str = md_files[0].read_text(encoding="utf-8") if md_files else ""
                    md = md_str
            engine = "Pix2Text (Layout + OCR + LaTeX)"
        except Exception:
            out = p2t.recognize(str(file_path), file_type="text_formula", return_text=True)
            md = str(out)
            engine = "Pix2Text (Text+Formula)"
    except Exception:
        try:
            ocr = _get_rapid_ocr()
            result, _ = ocr(str(file_path))
            lines = [item[1] for item in (result or []) if len(item) >= 2]
            md = "\n\n".join(lines)
            engine = "RapidOCR (ONNX Fallback)"
        except Exception:
            if mode == "fast_ocr":
                md = ""
                engine = "OCR Fallback"
            else:
                # Try tesseract CLI if installed on Linux/Windows, else rely cleanly on diagram extraction
                tess = shutil.which("tesseract")
                if tess:
                    try:
                        out_t = subprocess.run([tess, str(file_path), "stdout", "-l", "chi_sim+eng"], capture_output=True, text=True, timeout=20)
                        md = (out_t.stdout or "").strip()
                        engine = "Tesseract OCR Fallback"
                    except Exception:
                        md = ""
                        engine = "Figure Analyzer"
                else:
                    md = ""
                    engine = "Figure Analyzer"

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
        "engine_used": engine,
        "pages": 1,
        "elapsed_ms": int((time.perf_counter() - start) * 1000),
    }


def _page_needs_ocr(page) -> bool:
    text = (page.get_text("text") or "").strip()
    images = page.get_images(full=True)
    # Scanned page or mostly image-based page
    if len(text) < 40 and len(images) > 0:
        return True
    if len(text) < 15:
        return True
    # Garbled math glyph replacement chars often appear when PDF fonts lack ToUnicode
    if text.count("\ufffd") >= 3:
        return True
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
) -> dict[str, Any]:
    start = time.perf_counter()
    mode = (mode or "auto").lower()
    import pymupdf as fitz
    try:
        import pymupdf4llm
    except Exception:
        pymupdf4llm = None

    with fitz.open(str(file_path)) as doc:
        total_pages = len(doc)
        if page_indices is not None:
            selected_indices = [int(i) for i in page_indices if 0 <= int(i) < total_pages]
        else:
            selected_indices = _parse_page_range(page_range, total_pages, max_pages=max_pages)

        if mode == "fast":
            if pymupdf4llm is not None:
                try:
                    md = pymupdf4llm.to_markdown(str(file_path), pages=selected_indices)
                    engine_name = "PyMuPDF4LLM (Fast Text)"
                except Exception:
                    md = _pdf_pages_fallback_md(doc, selected_indices)
                    engine_name = "PyMuPDF (Fast Text Fallback)"
            else:
                md = _pdf_pages_fallback_md(doc, selected_indices)
                engine_name = "PyMuPDF (Fast Text Fallback)"
            md = _normalize_latex_markdown(md)
            extracted_figures: list[dict[str, Any]] = []
            seen_xrefs: set[int] = set()
            for idx in selected_indices:
                page = doc[idx]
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
                    md += "\n\n" + "\n\n".join(page_figs)
            return {
                "markdown": md,
                "equations": _extract_equations(md),
                "extracted_figures": extracted_figures,
                "engine_used": engine_name,
                "pages": total_pages,
                "selected_pages": [i + 1 for i in selected_indices],
                "elapsed_ms": int((time.perf_counter() - start) * 1000),
            }

        p2t = None
        sections: list[str] = []
        ocr_pages = 0
        extracted_figures = []
        seen_xrefs = set()

        with tempfile.TemporaryDirectory() as tmpd:
            for idx in selected_indices:
                page = doc[idx]
                use_ocr = mode == "ocr_all" or _page_needs_ocr(page)
                page_md = ""
                if use_ocr:
                    try:
                        if p2t is None:
                            p2t = _get_pix2text()
                        pix = page.get_pixmap(dpi=180)
                        img_path = Path(tmpd) / f"page_{idx + 1}.png"
                        pix.save(str(img_path))
                        pix = None
                        res = convert_image(img_path, mode="auto", assets_dir=assets_dir, assets_url_prefix=assets_url_prefix)
                        page_md = res["markdown"]
                        extracted_figures.extend(res.get("extracted_figures") or [])
                        ocr_pages += 1
                    except Exception:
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
        f"Pix2Text OCR ({ocr_pages}/{sel_cnt} pages)"
        if ocr_pages == sel_cnt and sel_cnt > 0
        else (
            f"PyMuPDF4LLM + Pix2Text Hybrid ({ocr_pages}/{sel_cnt} OCR pages)"
            if ocr_pages > 0
            else "PyMuPDF4LLM"
        )
    )
    return {
        "markdown": combined,
        "equations": _extract_equations(combined),
        "extracted_figures": extracted_figures,
        "engine_used": engine_desc,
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
) -> dict[str, Any]:
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")

    adir = Path(assets_dir) if assets_dir else None
    ext = path.suffix.lower()
    if ext in IMAGE_EXTS:
        return convert_image(path, mode=mode, assets_dir=adir, assets_url_prefix=assets_url_prefix)
    if ext == ".pdf":
        return convert_pdf(
            path,
            mode=mode,
            max_pages=max_pages,
            page_range=page_range,
            assets_dir=adir,
            assets_url_prefix=assets_url_prefix,
            page_indices=page_indices,
        )
    if ext == ".docx":
        return convert_docx(path, mode=mode, assets_dir=adir, assets_url_prefix=assets_url_prefix)
    if ext == ".doc":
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
