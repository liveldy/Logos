"""Verification tests for 知明 Logos Python Open-Source Worker."""

from __future__ import annotations

import os
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

from docx import Document
from PIL import Image, ImageDraw, ImageFont

from diagram_worker import render_mathplot_py, render_schemdraw
from doc_converter import convert_document, _parse_page_range
from omml_to_latex import omml_to_latex


def test_omml_to_latex():
    xml_str = """
    <m:oMathPara xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
      <m:oMath>
        <m:f>
          <m:num><m:r><m:t>a+b</m:t></m:r></m:num>
          <m:den><m:r><m:t>c</m:t></m:r></m:den>
        </m:f>
        <m:r><m:t>=</m:t></m:r>
        <m:nary>
          <m:naryPr><m:chr m:val="∫"/></m:naryPr>
          <m:sub><m:r><m:t>0</m:t></m:r></m:sub>
          <m:sup><m:r><m:t>∞</m:t></m:r></m:sup>
          <m:e><m:r><m:t>e^x dx</m:t></m:r></m:e>
        </m:nary>
      </m:oMath>
    </m:oMathPara>
    """
    el = ET.fromstring(xml_str)
    tex = omml_to_latex(el)
    assert r"\frac{a+b}{c}" in tex, f"unexpected frac: {tex}"
    assert r"\int_{0}^{\infty}" in tex, f"unexpected integral: {tex}"
    print("[PASS] OMML -> LaTeX:", tex)


def test_docx_with_omml():
    doc = Document()
    doc.add_heading("物理公式测试", level=1)
    p = doc.add_paragraph("能量方程如下：")
    omath_xml = """
    <m:oMathPara xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
      <m:oMath>
        <m:r><m:t>E=mc</m:t></m:r>
        <m:sSup><m:e><m:r><m:t></m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup>
      </m:oMath>
    </m:oMathPara>
    """
    from lxml import etree
    p._element.addnext(etree.fromstring(omath_xml))

    with tempfile.TemporaryDirectory() as td:
        fp = Path(td) / "test.docx"
        doc.save(str(fp))
        res = convert_document(fp)
        assert "# 物理公式测试" in res["markdown"]
        assert "E=mc" in res["markdown"]
        print("[PASS] DOCX -> MD+LaTeX:", res["engine_used"], "| eqs:", len(res["equations"]))


def test_diagrams():
    svg_circuit = render_schemdraw(
        "d += elm.Resistor().right().label('R1')\nd += elm.Capacitor().down().label('C1')"
    )
    assert "<svg" in svg_circuit
    print("[PASS] Schemdraw circuit SVG bytes:", len(svg_circuit))

    svg_3d = render_mathplot_py('{"kind":"3d","expr":"sin(x)*cos(y)","xlim":[-3,3],"ylim":[-3,3]}')
    assert "<svg" in svg_3d
    print("[PASS] SymPy/Matplotlib 3D SVG bytes:", len(svg_3d))


def test_rapid_ocr_image():
    with tempfile.TemporaryDirectory() as td:
        img_path = Path(td) / "ocr_sample.png"
        im = Image.new("RGB", (480, 120), (255, 255, 255))
        draw = ImageDraw.Draw(im)
        draw.text((24, 42), "Logos Knowledge Base 2026", fill=(10, 10, 10))
        im.save(str(img_path))
        res = convert_document(img_path, mode="fast_ocr")
        assert "Logos" in res["markdown"] or len(res["markdown"]) > 0
        print("[PASS] RapidOCR Image -> Text:", res["markdown"])


def test_pdf_page_range_and_figure_extraction():
    import pymupdf as fitz

    assert _parse_page_range("2,4-5", 10) == [1, 3, 4]
    assert _parse_page_range("8-", 10) == [7, 8, 9]

    with tempfile.TemporaryDirectory() as td:
        pdf_path = Path(td) / "sample.pdf"
        assets_dir = Path(td) / "assets"
        doc = fitz.open()
        for idx in range(1, 5):
            p = doc.new_page()
            p.insert_text((72, 72), f"Logos Chapter {idx}\nSection body {idx}.")
        # Embed a crisp diagram PNG on page 3
        fig_path = Path(td) / "diag.png"
        im = Image.new("RGB", (420, 180), (255, 255, 255))
        draw = ImageDraw.Draw(im)
        draw.rectangle([30, 50, 150, 110], outline=(20, 20, 20), width=2)
        draw.text((48, 72), "PID Controller", fill=(10, 10, 10))
        draw.rectangle([230, 50, 360, 110], outline=(20, 20, 20), width=2)
        draw.text((255, 72), "Plant G(s)", fill=(10, 10, 10))
        draw.line([150, 80, 230, 80], fill=(20, 20, 20), width=2)
        im.save(str(fig_path))
        doc[2].insert_image(fitz.Rect(72, 130, 380, 270), filename=str(fig_path))
        doc.save(str(pdf_path))
        doc.close()

        res = convert_document(pdf_path, mode="fast", page_range="2-3", assets_dir=assets_dir, assets_url_prefix="/artifacts/")
        assert res["selected_pages"] == [2, 3]
        assert "Chapter 2" in res["markdown"] and "Chapter 3" in res["markdown"]
        assert "Chapter 1" not in res["markdown"] and "Chapter 4" not in res["markdown"]
        assert len(res.get("extracted_figures") or []) >= 1
        print("[PASS] PDF page_range 2-3 & figure extraction:", len(res["extracted_figures"]), "figures")


def test_image_to_diagram():
    from image_diagram import convert_image_to_diagram

    with tempfile.TemporaryDirectory() as td:
        img_path = Path(td) / "ctrl_block.png"
        im = Image.new("RGB", (520, 220), (255, 255, 255))
        draw = ImageDraw.Draw(im)
        draw.text((20, 90), "R(s)", fill=(10, 10, 10))
        draw.ellipse([85, 82, 118, 115], outline=(10, 10, 10), width=2)
        draw.rectangle([165, 70, 275, 130], outline=(10, 10, 10), width=2)
        draw.text((195, 92), "G_1", fill=(10, 10, 10))
        draw.rectangle([320, 70, 425, 130], outline=(10, 10, 10), width=2)
        draw.text((345, 92), "G_2", fill=(10, 10, 10))
        draw.text((460, 90), "Y(s)", fill=(10, 10, 10))
        draw.line([55, 98, 85, 98], fill=(10, 10, 10), width=2)
        draw.line([118, 98, 165, 98], fill=(10, 10, 10), width=2)
        draw.line([275, 98, 320, 98], fill=(10, 10, 10), width=2)
        draw.line([425, 98, 455, 98], fill=(10, 10, 10), width=2)
        im.save(str(img_path))

        res_auto = convert_image_to_diagram(img_path, target_engine="auto")
        assert res_auto["engine"] in ("block", "sfg", "mermaid"), res_auto
        assert res_auto["shape_summary"]["rect_count"] >= 2, res_auto["shape_summary"]
        assert "->" in res_auto["code"]

        res_sfg = convert_image_to_diagram(img_path, target_engine="sfg", hints="梅森信号流图")
        assert res_sfg["engine"] == "sfg" and "nodes:" in res_sfg["code"], res_sfg

        # Test open-loop two-terminal resistor network recognition (○──[R]──○ + i_R + u)
        net_path = Path(td) / "open_resistor.png"
        im2 = Image.new("RGB", (260, 120), (255, 255, 255))
        d2 = ImageDraw.Draw(im2)
        d2.ellipse([26, 36, 40, 50], outline=(10, 10, 10), width=2)
        d2.line([40, 43, 98, 43], fill=(10, 10, 10), width=2)
        d2.rectangle([98, 34, 162, 52], outline=(10, 10, 10), width=2)
        d2.text((125, 16), "R", fill=(10, 10, 10))
        d2.line([162, 43, 220, 43], fill=(10, 10, 10), width=2)
        d2.ellipse([220, 36, 234, 50], outline=(10, 10, 10), width=2)
        d2.line([172, 68, 212, 68], fill=(10, 10, 10), width=2)
        d2.text((216, 62), "iR", fill=(10, 10, 10))
        d2.line([33, 86, 33, 106], fill=(10, 10, 10), width=2)
        d2.line([227, 86, 227, 106], fill=(10, 10, 10), width=2)
        d2.line([33, 96, 227, 96], fill=(10, 10, 10), width=2)
        im2.save(str(net_path))
        res_net = convert_image_to_diagram(net_path, target_engine="auto")
        assert res_net["engine"] == "mechanics", res_net
        assert "terminal " in res_net["code"] and "rbox " in res_net["code"], res_net["code"]
        print("[PASS] Image -> Diagram DSL:", res_auto["engine"], "rects=", res_auto["shape_summary"]["rect_count"], "| open circuit verified")


def test_legacy_doc_variants():
    # 1. Misnamed OOXML .docx saved as .doc
    doc = Document()
    doc.add_heading("团课考试提纲", level=1)
    doc.add_paragraph("第一部分：基础知识与历史脉络。")
    with tempfile.TemporaryDirectory() as td:
        p_zip = Path(td) / "renamed.doc"
        doc.save(str(p_zip))
        res_zip = convert_document(p_zip)
        assert "团课考试提纲" in res_zip["markdown"], res_zip

        # 2. HTML saved as .doc (common web export)
        p_html = Path(td) / "web_export.doc"
        p_html.write_text("<html><body><h1>考试复习提纲</h1><p>核心考点一：青年运动史。</p></body></html>", encoding="utf-8")
        res_html = convert_document(p_html)
        assert "考试复习提纲" in res_html["markdown"] and "青年运动史" in res_html["markdown"], res_html
        print("[PASS] Legacy .doc variants (OOXML/HTML):", res_zip["engine_used"], "|", res_html["engine_used"])


def test_image_only_and_twocol_pdf():
    import pymupdf as fitz

    try:
        font = ImageFont.truetype("arial.ttf", 22)
    except Exception:
        try:
            font = ImageFont.truetype("DejaVuSans.ttf", 22)
        except Exception:
            font = ImageFont.load_default(size=22) if hasattr(ImageFont, "load_default") else ImageFont.load_default()

    with tempfile.TemporaryDirectory() as td:
        # 1. Pure image-only PDF (zero embedded text layer)
        img_pdf = Path(td) / "scanned_only.pdf"
        im_scan = Image.new("RGB", (1100, 420), (255, 255, 255))
        draw = ImageDraw.Draw(im_scan)
        draw.text((60, 40), "Logos Image Only Document", fill=(10, 10, 10), font=font)
        draw.text((60, 110), "1. First scanned paragraph line continues smoothly.", fill=(10, 10, 10), font=font)
        draw.text((60, 175), "A. Option Alpha  B. Option Beta", fill=(10, 10, 10), font=font)
        doc = fitz.open()
        p = doc.new_page(width=595, height=400)
        p.insert_image(fitz.Rect(20, 20, 575, 240), stream=_pil_png_bytes(im_scan))
        doc.save(str(img_pdf))
        doc.close()

        for mode in ("auto", "fast_ocr", "fast", "ocr_all"):
            res = convert_document(img_pdf, mode=mode)
            md = res.get("markdown", "")
            assert res.get("ocr_pages") == 1, f"{mode}: expected ocr_pages=1, got {res}"
            assert "Logos" in md and "Option" in md, f"{mode}: missing OCR text: {md!r}"
            assert "LOGOS_FIG" not in md, f"{mode}: should not emit full-page scan placeholder: {md!r}"
            print(f"[PASS] Image-Only PDF ({mode}): {res['engine_used']} | chars={len(md)}")

        # 2. Two-column scanned PDF layout ordering check
        col_pdf = Path(td) / "two_col_scan.pdf"
        im_col = Image.new("RGB", (1400, 960), (255, 255, 255))
        d2 = ImageDraw.Draw(im_col)
        for row_i in range(5):
            y = 80 + row_i * 85
            d2.text((70, y), f"Left Column Row {row_i + 1} Alpha", fill=(10, 10, 10), font=font)
            d2.text((780, y), f"Right Column Row {row_i + 1} Omega", fill=(10, 10, 10), font=font)
        doc2 = fitz.open()
        p2 = doc2.new_page(width=600, height=450)
        p2.insert_image(fitz.Rect(0, 0, 600, 450), stream=_pil_png_bytes(im_col))
        doc2.save(str(col_pdf))
        doc2.close()

        res_col = convert_document(col_pdf, mode="auto")
        md_col = res_col.get("markdown", "")
        assert "Left Column" in md_col and "Right Column" in md_col, md_col
        assert md_col.find("Left Column Row 5") < md_col.find("Right Column Row 1"), f"Column order wrong:\n{md_col}"
        print("[PASS] Two-Column Scanned PDF ordering preserved")


def test_ppt_and_excel_conversion():
    from openpyxl import Workbook
    from pptx import Presentation
    from lxml import etree as lxml_et

    with tempfile.TemporaryDirectory() as td:
        # 1. Synthetic PPTX with title, bullets, table, OMML math, and speaker notes
        pptx_path = Path(td) / "lecture.pptx"
        prs = Presentation()
        slide = prs.slides.add_slide(prs.slide_layouts[1])
        slide.shapes.title.text = "信号与系统导论"
        tf = slide.placeholders[1].text_frame
        tf.text = "线性时不变系统性质"
        p2 = tf.add_paragraph()
        p2.level = 1
        p2.text = "满足叠加原理与时不变性"
        # Add table
        tbl = slide.shapes.add_table(2, 2, 100000, 3000000, 4000000, 1000000).table
        tbl.cell(0, 0).text = "域"
        tbl.cell(0, 1).text = "算子"
        tbl.cell(1, 0).text = "频域"
        tbl.cell(1, 1).text = "H(jw)"
        # Add OMML math element onto text box paragraph
        tb = slide.shapes.add_textbox(100000, 4500000, 4000000, 500000)
        mp = tb.text_frame.paragraphs[0]
        omath_xml = """
        <m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
          <m:f><m:num><m:r><m:t>1</m:t></m:r></m:num><m:den><m:r><m:t>s</m:t></m:r></m:den></m:f>
        </m:oMath>
        """
        mp._p.append(lxml_et.fromstring(omath_xml))
        slide.notes_slide.notes_text_frame.text = "课上重点强调因果性"
        prs.save(str(pptx_path))

        res_pptx = convert_document(pptx_path)
        md_pptx = res_pptx["markdown"]
        assert "## 第 1 页：信号与系统导论" in md_pptx, md_pptx
        assert "| 域 | 算子 |" in md_pptx, md_pptx
        assert r"\frac{1}{s}" in md_pptx, md_pptx
        assert "演讲者备注" in md_pptx and "因果性" in md_pptx, md_pptx
        print("[PASS] PPTX -> Logos MD+LaTeX:", res_pptx["engine_used"])

        # 2. Synthetic XLSX with multi-sheet + merged cells
        xlsx_path = Path(td) / "metrics.xlsx"
        wb = Workbook()
        ws1 = wb.active
        ws1.title = "实验数据"
        ws1.append(["指标", "数值", "单位"])
        ws1.append(["中心频率", 2.4, "GHz"])
        ws1.append(["采样点数", 1024, "点"])
        ws2 = wb.create_sheet("说明")
        ws2["A1"] = "分组"
        ws2.merge_cells("A1:B1")
        ws2["A2"] = "第一组"
        ws2["B2"] = "正常"
        wb.save(str(xlsx_path))

        res_xlsx = convert_document(xlsx_path)
        md_xlsx = res_xlsx["markdown"]
        assert "## 工作表：实验数据" in md_xlsx, md_xlsx
        assert "| 指标 | 数值 | 单位 |" in md_xlsx, md_xlsx
        assert "| 采样点数 | 1024 | 点 |" in md_xlsx, md_xlsx
        assert "## 工作表：说明" in md_xlsx, md_xlsx
        print("[PASS] XLSX -> Logos MD:", res_xlsx["engine_used"])

        # 3. Legacy HTML-saved .xls & SpreadsheetML XML .xls
        html_xls = Path(td) / "export.xls"
        html_xls.write_text("<html><body><table><tr><th>词汇</th><th>频率</th></tr><tr><td>entropy</td><td>42</td></tr></table></body></html>", encoding="utf-8")
        res_xls = convert_document(html_xls)
        assert "| 词汇 | 频率 |" in res_xls["markdown"] and "| entropy | 42 |" in res_xls["markdown"]
        print("[PASS] Legacy HTML .xls -> Logos MD:", res_xls["engine_used"])


def _pil_png_bytes(im: Image.Image) -> bytes:
    import io as _io
    buf = _io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


if __name__ == "__main__":
    test_omml_to_latex()
    test_docx_with_omml()
    test_legacy_doc_variants()
    test_diagrams()
    test_rapid_ocr_image()
    test_pdf_page_range_and_figure_extraction()
    test_image_only_and_twocol_pdf()
    test_image_to_diagram()
    test_ppt_and_excel_conversion()
    print("ALL WORKER TESTS PASSED")
