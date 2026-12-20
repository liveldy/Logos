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
                import base64
                import os
                import tempfile

                file_path = str(data.get("file_path", "") or "")
                raw_url = str(data.get("image_data_url", "") or "").strip()
                target_engine = str(data.get("target_engine", "auto") or "auto")
                hints = str(data.get("hints", "") or "")
                tmp_path = ""
                try:
                    if not file_path and raw_url:
                        b64 = raw_url.split(",", 1)[1] if "," in raw_url else raw_url
                        tf = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
                        tmp_path = tf.name
                        tf.write(base64.b64decode(b64))
                        tf.close()
                        file_path = tmp_path
                    res = convert_image_to_diagram(file_path, target_engine=target_engine, hints=hints)
                    self._send_json(200, {"ok": True, **res})
                finally:
                    if tmp_path:
                        try:
                            os.remove(tmp_path)
                        except OSError:
                            pass
                return

            if self.path == "/calculator/eval":
                res = eval_calculator(data)
                self._send_json(200, {"ok": True, **res})
                return

            if self.path == "/handwriting_ocr":
                import base64
                import tempfile
                import os
                import doc_converter

                def _safe_p2t():
                    try:
                        return doc_converter._get_pix2text()
                    except Exception:
                        return None

                def _safe_rapid_latex():
                    try:
                        return doc_converter._get_rapid_latex()
                    except Exception:
                        return None

                def _safe_rapid_ocr():
                    try:
                        return doc_converter._get_rapid_ocr()
                    except Exception:
                        return None

                def _run_rapid_ocr(img_p: str) -> str:
                    ocr = _safe_rapid_ocr()
                    if ocr is None:
                        return ""
                    res_ocr, _ = ocr(img_p)
                    if not res_ocr:
                        return ""
                    return " ".join(
                        str(item[1]).strip()
                        for item in res_ocr
                        if len(item) >= 2 and str(item[1]).strip()
                    )

                def _run_rapid_latex(img_p: str) -> str:
                    ltx = _safe_rapid_latex()
                    if ltx is None:
                        return ""
                    out_ltx = ltx(img_p)
                    if isinstance(out_ltx, (tuple, list)) and len(out_ltx) >= 1:
                        return str(out_ltx[0] or "").strip()
                    return str(out_ltx or "").strip()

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
                        p2t = _safe_p2t()
                        if p2t is not None:
                            try:
                                mf = p2t.recognize_formula(tmp_path)
                                text_out = str(mf or "").strip()
                                kind = "formula"
                            except Exception:
                                text_out = ""
                        if not text_out:
                            text_out = _run_rapid_latex(tmp_path)
                            if text_out:
                                kind = "formula"
                        if not text_out:
                            text_out = _run_rapid_ocr(tmp_path)
                            kind = "text"
                    elif mode == "text":
                        text_out = _run_rapid_ocr(tmp_path)
                        kind = "text"
                        if not text_out:
                            p2t = _safe_p2t()
                            if p2t is not None:
                                try:
                                    text_out = str(p2t.recognize_text_formula(tmp_path, resized_shape=608, return_text=True) or "").strip()
                                    kind = "text"
                                except Exception:
                                    text_out = ""
                    else:
                        # auto / document / code / diagram local fallback:
                        # try Pix2Text mixed text+formula if available; otherwise RapidOCR ONLY
                        # (do NOT run RapidLaTeXOCR blindly on text, which hallucinates formulas over words!).
                        p2t = _safe_p2t()
                        if p2t is not None:
                            try:
                                out_mixed = p2t.recognize_text_formula(tmp_path, resized_shape=608, return_text=True)
                                text_out = str(out_mixed or "").strip()
                                kind = "mixed" if ("\n" in text_out) else ("formula" if ("$" in text_out or "\\" in text_out) else "text")
                            except Exception:
                                text_out = ""
                        if not text_out:
                            ocr = _safe_rapid_ocr()
                            if ocr is not None:
                                res_ocr, _ = ocr(tmp_path)
                                if res_ocr:
                                    # Sort detected boxes top-to-bottom into natural lines
                                    items = []
                                    for item in res_ocr:
                                        if len(item) >= 2 and str(item[1]).strip():
                                            box = item[0]
                                            y_mid = sum(pt[1] for pt in box) / max(1, len(box)) if isinstance(box, (list, tuple)) else 0
                                            x_left = min(pt[0] for pt in box) if isinstance(box, (list, tuple)) else 0
                                            items.append((y_mid, x_left, str(item[1]).strip()))
                                    items.sort(key=lambda t: (round(t[0] / 24), t[1]))
                                    lines = []
                                    cur_line = []
                                    cur_y = None
                                    for y_mid, _, txt in items:
                                        if cur_y is None or abs(y_mid - cur_y) <= 22:
                                            cur_line.append(txt)
                                            cur_y = y_mid if cur_y is None else (cur_y + y_mid) / 2
                                        else:
                                            lines.append(" ".join(cur_line))
                                            cur_line = [txt]
                                            cur_y = y_mid
                                    if cur_line:
                                        lines.append(" ".join(cur_line))
                                    text_out = "\n".join(lines).strip()
                            kind = "code" if mode == "code" else "text"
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
