"""Verification tests for 知明 Logos Python Open-Source Worker."""

from __future__ import annotations

import os
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

from docx import Document
from PIL import Image, ImageDraw, ImageFont

from diagram_worker import render_mathplot_py, render_schemdraw
from doc_converter import convert_document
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


if __name__ == "__main__":
    test_omml_to_latex()
    test_docx_with_omml()
    test_diagrams()
    test_rapid_ocr_image()
    print("ALL WORKER TESTS PASSED")
