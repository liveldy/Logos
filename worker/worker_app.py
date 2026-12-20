"""
Local Python Worker Daemon & CLI for 知明 Logos.
Runs on 127.0.0.1:<port> as a multi-threaded HTTP microservice managed by the Go backend,
keeping Pix2Text / RapidOCR / RapidLaTeXOCR ONNX models warm in memory for high concurrency.
"""

from __future__ import annotations

import argparse
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from calculator_engine import eval_calculator
from diagram_worker import render_mathplot_py, render_schemdraw
from doc_converter import convert_document, get_pdf_info
from image_diagram import convert_image_to_diagram


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


class WorkerHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args):
        # Quiet concise logs
        sys.stderr.write(f"[logos-worker] {format % args}\n")

    def _send_json(self, code: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        if self.path == "/health":
            self._send_json(200, {"status": "ok", "service": "logos-python-worker"})
            return
        if self.path == "/engines_status":
            import importlib.util

            mods = {}
            for name, pkg in (
                ("pymupdf", "pymupdf"),
                ("pymupdf4llm", "pymupdf4llm"),
                ("rapidocr", "rapidocr_onnxruntime"),
                ("pix2text", "pix2text"),
                ("rapid_latex_ocr", "rapid_latex_ocr"),
                ("docx", "docx"),
                ("pptx", "pptx"),
                ("openpyxl", "openpyxl"),
                ("xlrd", "xlrd"),
                ("olefile", "olefile"),
                ("markitdown", "markitdown"),
                ("cv2", "cv2"),
                ("matplotlib", "matplotlib"),
                ("sympy", "sympy"),
                ("schemdraw", "schemdraw"),
            ):
                mods[name] = importlib.util.find_spec(pkg) is not None
            self._send_json(200, {"ok": True, "modules": mods})
            return
        self._send_json(404, {"error": "not found"})

    def do_POST(self):
        try:
            data = self._read_json()
            if self.path == "/pdf_info":
                file_path = data.get("file_path", "")
                max_pages = int(data.get("max_pages", 120))
                page_range = str(data.get("page_range", "") or "")
                info = get_pdf_info(file_path, max_pages=max_pages, page_range=page_range)
                self._send_json(200, {"ok": True, **info})
                return

            if self.path == "/convert":
                file_path = data.get("file_path", "")
                mode = data.get("mode", "auto")
                max_pages = int(data.get("max_pages", 120))
                page_range = str(data.get("page_range", "") or "")
                assets_dir = data.get("assets_dir") or None
                assets_url_prefix = str(data.get("assets_url_prefix", "/artifacts/") or "/artifacts/")
                page_indices = data.get("page_indices")
                engine_flags = data.get("engine_flags") or None
                res = convert_document(
                    file_path,
                    mode=mode,
                    max_pages=max_pages,
                    page_range=page_range,
                    assets_dir=assets_dir,
                    assets_url_prefix=assets_url_prefix,
                    page_indices=page_indices,
                    engine_flags=engine_flags,
                )
                self._send_json(200, {"ok": True, **res})
                return

            if self.path == "/pdf_toc_pages":
                import pymupdf as fitz

                pdf_path = str(data.get("pdf_path", ""))
                markers = data.get("markers") or []
                doc = fitz.open(pdf_path)
                found: dict[str, int] = {}
                for page_idx in range(len(doc)):
                    text = doc[page_idx].get_text("text") or ""
                    for mk in markers:
                        if mk not in found and mk in text:
                            found[mk] = page_idx + 1
                self._send_json(200, {"ok": True, "pages": found, "total_pages": len(doc)})
                return

            if self.path == "/diagram":
                engine = data.get("engine", "schemdraw")
                code = data.get("code", "")
                theme = data.get("theme", "light")
                if engine == "schemdraw":
                    svg = render_schemdraw(code, theme=theme)
                elif engine in ("mathplot_py", "sympy", "matplotlib"):
                    svg = render_mathplot_py(code, theme=theme)
                else:
                    raise ValueError(f"Unsupported python diagram engine: {engine}")
                self._send_json(200, {"ok": True, "svg": svg, "engine": engine})
                return

            if self.path == "/image_to_diagram":
                file_path = str(data.get("file_path", "") or "")
                target_engine = str(data.get("target_engine", "auto") or "auto")
                hints = str(data.get("hints", "") or "")
                res = convert_image_to_diagram(file_path, target_engine=target_engine, hints=hints)
                self._send_json(200, {"ok": True, **res})
                return

            if self.path == "/calculator/eval":
                res = eval_calculator(data)
                self._send_json(200, {"ok": True, **res})
                return

            if self.path == "/handwriting_ocr":
                import base64
                import tempfile
                import os
                from doc_converter import _get_rapid_ocr, _get_pix2text

                raw_url = str(data.get("image_data_url", "") or "").strip()
                mode = str(data.get("mode", "auto") or "auto").strip().lower()
                if "," in raw_url:
                    raw_url = raw_url.split(",", 1)[1]
                img_bytes = base64.b64decode(raw_url)
                tf = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
                tmp_path = tf.name
                tf.write(img_bytes)
                tf.close()
                try:
                    text_out = ""
                    kind = "text"
                    if mode == "formula":
                        p2t = _get_pix2text()
                        if p2t is not None:
                            mf = p2t.recognize_formula(tmp_path)
                            text_out = str(mf or "").strip()
                            kind = "formula"
                    elif mode == "text":
                        ocr = _get_rapid_ocr()
                        if ocr is not None:
                            res_ocr, _ = ocr(tmp_path)
                            if res_ocr:
                                text_out = " ".join(str(item[1]).strip() for item in res_ocr if len(item) >= 2 and str(item[1]).strip())
                            kind = "text"
                    else:
                        # auto: try Pix2Text mixed text+formula first, then fall back to RapidOCR
                        p2t = _get_pix2text()
                        if p2t is not None:
                            try:
                                out_mixed = p2t.recognize_text_formula(tmp_path, resized_shape=608, return_text=True)
                                text_out = str(out_mixed or "").strip()
                                kind = "formula" if ("$" in text_out or "\\" in text_out) else "text"
                            except Exception:
                                text_out = ""
                        if not text_out:
                            ocr = _get_rapid_ocr()
                            if ocr is not None:
                                res_ocr, _ = ocr(tmp_path)
                                if res_ocr:
                                    text_out = " ".join(str(item[1]).strip() for item in res_ocr if len(item) >= 2 and str(item[1]).strip())
                                kind = "text"
                    self._send_json(200, {"ok": True, "text": text_out, "kind": kind})
                finally:
                    try:
                        os.remove(tmp_path)
                    except OSError:
                        pass
                return

            self._send_json(404, {"error": "unknown endpoint"})
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})


def main():
    parser = argparse.ArgumentParser(description="Logos Python Open-Source Worker")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_srv = sub.add_parser("serve", help="Run persistent HTTP worker")
    p_srv.add_argument("--host", default="127.0.0.1")
    p_srv.add_argument("--port", type=int, default=8781)

    p_conv = sub.add_parser("convert", help="Convert document once")
    p_conv.add_argument("--file", required=True)
    p_conv.add_argument("--mode", default="auto")
    p_conv.add_argument("--max-pages", type=int, default=30)
    p_conv.add_argument("--page-range", default="")

    p_diag = sub.add_parser("diagram", help="Render diagram once")
    p_diag.add_argument("--engine", required=True)
    p_diag.add_argument("--code-file", required=True)
    p_diag.add_argument("--theme", default="light")

    args = parser.parse_args()
    if args.cmd == "serve":
        import threading

        def _prewarm_ocr():
            try:
                from doc_converter import _get_rapid_ocr

                _get_rapid_ocr()
            except Exception:
                pass

        threading.Thread(target=_prewarm_ocr, daemon=True).start()
        srv = ReusableThreadingHTTPServer((args.host, args.port), WorkerHandler)
        sys.stderr.write(f"[logos-worker] listening on http://{args.host}:{args.port}\n")
        srv.serve_forever()
    elif args.cmd == "convert":
        res = convert_document(args.file, mode=args.mode, max_pages=args.max_pages, page_range=args.page_range)
        print(json.dumps({"ok": True, **res}, ensure_ascii=False))
    elif args.cmd == "diagram":
        code = Path(args.code_file).read_text(encoding="utf-8")
        if args.engine == "schemdraw":
            svg = render_schemdraw(code, theme=args.theme)
        else:
            svg = render_mathplot_py(code, theme=args.theme)
        print(json.dumps({"ok": True, "svg": svg}, ensure_ascii=False))


if __name__ == "__main__":
    main()
