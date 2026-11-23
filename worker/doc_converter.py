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


def convert_image(file_path: Path, mode: str = "auto") -> dict[str, Any]:
    start = time.perf_counter()
    mode = (mode or "auto").lower()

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
        ocr = _get_rapid_ocr()
        result, _ = ocr(str(file_path))
        lines = [item[1] for item in (result or []) if len(item) >= 2]
        md = "\n\n".join(lines)
        return {
            "markdown": md,
            "equations": [],
            "engine_used": "RapidOCR (ONNX)",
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
        ocr = _get_rapid_ocr()
        result, _ = ocr(str(file_path))
        lines = [item[1] for item in (result or []) if len(item) >= 2]
        md = "\n\n".join(lines)
        engine = "RapidOCR (ONNX Fallback)"

    md = _normalize_latex_markdown(str(md))
    return {
        "markdown": md,
        "equations": _extract_equations(md),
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


def convert_pdf(file_path: Path, mode: str = "auto", max_pages: int = 30) -> dict[str, Any]:
    start = time.perf_counter()
    mode = (mode or "auto").lower()
    import pymupdf as fitz
    import pymupdf4llm

    doc = fitz.open(str(file_path))
    total_pages = len(doc)
    limit = min(total_pages, max_pages) if max_pages > 0 else total_pages

    if mode == "fast":
        md = pymupdf4llm.to_markdown(str(file_path), pages=list(range(limit)))
        md = _normalize_latex_markdown(md)
        return {
            "markdown": md,
            "equations": _extract_equations(md),
            "engine_used": "PyMuPDF4LLM (Fast Text)",
            "pages": total_pages,
            "elapsed_ms": int((time.perf_counter() - start) * 1000),
        }

    p2t = None
    sections: list[str] = []
    ocr_pages = 0

    with tempfile.TemporaryDirectory() as tmpd:
        for idx in range(limit):
            page = doc[idx]
            use_ocr = mode == "ocr_all" or _page_needs_ocr(page)
            if use_ocr:
                if p2t is None:
                    p2t = _get_pix2text()
                pix = page.get_pixmap(dpi=200)
                img_path = Path(tmpd) / f"page_{idx + 1}.png"
                pix.save(str(img_path))
                res = convert_image(img_path, mode="auto")
                page_md = res["markdown"]
                ocr_pages += 1
            else:
                page_md = pymupdf4llm.to_markdown(str(file_path), pages=[idx])
            page_md = _normalize_latex_markdown(page_md)
            if total_pages > 1:
                sections.append(f"<!-- Page {idx + 1} -->\n{page_md}")
            else:
                sections.append(page_md)

    combined = "\n\n---\n\n".join(s for s in sections if s.strip())
    if limit < total_pages:
        combined += f"\n\n> *[已截取前 {limit} / {total_pages} 页进行转换]*"

    engine_desc = (
        f"Pix2Text OCR ({ocr_pages}/{limit} pages)"
        if ocr_pages == limit
        else (
            f"PyMuPDF4LLM + Pix2Text Hybrid ({ocr_pages}/{limit} OCR pages)"
            if ocr_pages > 0
            else "PyMuPDF4LLM"
        )
    )
    return {
        "markdown": combined,
        "equations": _extract_equations(combined),
        "engine_used": engine_desc,
        "pages": total_pages,
        "elapsed_ms": int((time.perf_counter() - start) * 1000),
    }


def _para_to_markdown(p_el: ET.Element, p_style: str) -> str:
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


def convert_docx(file_path: Path, mode: str = "auto") -> dict[str, Any]:
    start = time.perf_counter()
    from docx import Document

    doc = Document(str(file_path))
    blocks: list[str] = []

    # Map paragraph XML elements to styles
    para_styles = {p._element: (p.style.name if p.style else "") for p in doc.paragraphs}

    body = doc.element.body
    for child in body:
        if child.tag == f"{W_NS}p":
            style = para_styles.get(child, "")
            md_line = _para_to_markdown(child, style)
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
                        pm = _para_to_markdown(p, "")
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
        "engine_used": engine,
        "pages": 1,
        "elapsed_ms": int((time.perf_counter() - start) * 1000),
    }


def convert_doc_legacy(file_path: Path, mode: str = "auto") -> dict[str, Any]:
    """Convert legacy .doc -> .docx via LibreOffice or Windows Word/WPS COM, then parse."""
    with tempfile.TemporaryDirectory() as tmpd:
        tmp_out = Path(tmpd)
        docx_path = tmp_out / (file_path.stem + ".docx")

        # 1. Try LibreOffice headless if available
        soffice = shutil.which("soffice") or shutil.which("libreoffice")
        kw = {"creationflags": 0x08000000} if os.name == "nt" else {}
        if soffice:
            subprocess.run(
                [soffice, "--headless", "--convert-to", "docx", "--outdir", str(tmp_out), str(file_path)],
                check=False,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=45,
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
            res = convert_docx(docx_path, mode=mode)
            res["engine_used"] = "COM/SOffice -> " + res["engine_used"]
            return res

    # 3. Last resort fallback: MarkItDown / readable strings
    try:
        from markitdown import MarkItDown

        res = MarkItDown().convert(str(file_path))
        md = _normalize_latex_markdown(res.text_content or "")
        return {
            "markdown": md,
            "equations": _extract_equations(md),
            "engine_used": "MarkItDown (.doc fallback)",
            "pages": 1,
            "elapsed_ms": 0,
        }
    except Exception as exc:
        raise RuntimeError(
            "无法转换旧版 .doc 二进制文件：请安装 Microsoft Word / WPS / LibreOffice，或先另存为 .docx。"
        ) from exc


def convert_document(file_path: str | Path, mode: str = "auto", max_pages: int = 30) -> dict[str, Any]:
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")

    ext = path.suffix.lower()
    if ext in IMAGE_EXTS:
        return convert_image(path, mode=mode)
    if ext == ".pdf":
        return convert_pdf(path, mode=mode, max_pages=max_pages)
    if ext == ".docx":
        return convert_docx(path, mode=mode)
    if ext == ".doc":
        return convert_doc_legacy(path, mode=mode)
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
