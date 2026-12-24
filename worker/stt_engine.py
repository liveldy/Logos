"""
Speech-to-Text engine adapter for 知明 Logos Recorder.

Reuses mature open-source GitHub STT engines without forcing heavy PyTorch installs:
  1. Primary: SYSTRAN/faster-whisper (CTranslate2 INT8 CPU inference, Silero VAD,
     multilingual timestamps — fast and compact).
  2. Secondary: FunAudioLLM/FunASR (AutoModel / Paraformer / SenseVoice for Chinese ASR).

If neither local engine is installed in the worker venv, returns structured status/error
so the Go backend & UI seamlessly offer OpenAI-compatible Cloud Whisper (/audio/transcriptions)
or real-time browser SpeechRecognition captions.
"""

from __future__ import annotations

import base64
import importlib.util
import os
import shutil
import tempfile
import threading
from pathlib import Path
from typing import Any

_MODEL_LOCK = threading.Lock()
_FW_CACHE: dict[str, Any] = {}
_FUNASR_CACHE: dict[str, Any] = {}

SUPPORTED_FW_MODELS = ("tiny", "base", "small", "medium", "large-v3-turbo")


def get_stt_status() -> dict[str, Any]:
    has_fw = importlib.util.find_spec("faster_whisper") is not None
    has_funasr = importlib.util.find_spec("funasr") is not None
    has_ffmpeg = shutil.which("ffmpeg") is not None
    engines: list[str] = []
    if has_fw:
        engines.append("faster-whisper")
    if has_funasr:
        engines.append("funasr")
    default_engine = engines[0] if engines else ""
    default_model = os.environ.get("LOGOS_WHISPER_MODEL", "small") if has_fw else ("paraformer-zh" if has_funasr else "")
    return {
        "ok": True,
        "available": bool(engines),
        "engine": default_engine,
        "available_engines": engines,
        "default_model": default_model,
        "models": list(SUPPORTED_FW_MODELS) if has_fw else (["paraformer-zh", "SenseVoiceSmall"] if has_funasr else []),
        "ffmpeg": has_ffmpeg,
        "cached_models": sorted(list(_FW_CACHE.keys()) + list(_FUNASR_CACHE.keys())),
    }


def _get_faster_whisper_model(model_size: str):
    from faster_whisper import WhisperModel

    size = (model_size or os.environ.get("LOGOS_WHISPER_MODEL", "small")).strip()
    if size not in SUPPORTED_FW_MODELS:
        size = "small"
    device = os.environ.get("LOGOS_WHISPER_DEVICE", "cpu").strip() or "cpu"
    compute_type = os.environ.get("LOGOS_WHISPER_COMPUTE_TYPE", "int8").strip() or "int8"
    cache_key = f"fw:{size}:{device}:{compute_type}"
    with _MODEL_LOCK:
        mdl = _FW_CACHE.get(cache_key)
        if mdl is None:
            model_dir = os.environ.get("LOGOS_WHISPER_CACHE_DIR") or None
            mdl = WhisperModel(size, device=device, compute_type=compute_type, download_root=model_dir)
            _FW_CACHE[cache_key] = mdl
    return mdl, size


def _get_funasr_model(model_name: str):
    from funasr import AutoModel

    name = (model_name or "paraformer-zh").strip()
    if name not in ("paraformer-zh", "SenseVoiceSmall", "iic/SenseVoiceSmall"):
        name = "paraformer-zh"
    cache_key = f"funasr:{name}"
    with _MODEL_LOCK:
        mdl = _FUNASR_CACHE.get(cache_key)
        if mdl is None:
            mdl = AutoModel(model=name, vad_model="fsmn-vad", punc_model="ct-punc", disable_update=True)
            _FUNASR_CACHE[cache_key] = mdl
    return mdl, name


def _transcribe_with_faster_whisper(
    audio_path: str,
    language: str,
    model_size: str,
    *,
    fast_live: bool = False,
) -> dict[str, Any]:
    model, used_model = _get_faster_whisper_model(model_size)
    lang = None if (not language or language.lower() == "auto") else language.strip().lower()
    if fast_live:
        segments_iter, info = model.transcribe(
            audio_path,
            language=lang,
            beam_size=1,
            best_of=1,
            temperature=0.0,
            vad_filter=False,
            condition_on_previous_text=False,
            without_timestamps=True,
        )
    else:
        segments_iter, info = model.transcribe(
            audio_path,
            language=lang,
            beam_size=5,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 450},
        )
    segments: list[dict[str, Any]] = []
    texts: list[str] = []
    for seg in segments_iter:
        t = (seg.text or "").strip()
        if not t:
            continue
        segments.append({
            "start": round(float(seg.start or 0.0), 2),
            "end": round(float(seg.end or 0.0), 2),
            "text": t,
        })
        texts.append(t)
    full_text = (" " if (lang == "en" and fast_live) else "\n").join(texts).strip()
    return {
        "ok": True,
        "engine": f"faster-whisper ({used_model})",
        "text": full_text,
        "language": getattr(info, "language", "") or (lang or ""),
        "duration": round(float(getattr(info, "duration", 0.0) or 0.0), 2),
        "segments": segments,
    }


def _transcribe_with_funasr(audio_path: str, model_name: str) -> dict[str, Any]:
    model, used_model = _get_funasr_model(model_name)
    res = model.generate(input=audio_path, batch_size_s=120)
    texts: list[str] = []
    segments: list[dict[str, Any]] = []
    for item in res or []:
        if not isinstance(item, dict):
            continue
        t = str(item.get("text") or "").strip()
        if not t:
            continue
        texts.append(t)
        ts = item.get("timestamp") or []
        if isinstance(ts, list) and len(ts) >= 1 and isinstance(ts[0], (list, tuple)) and len(ts[0]) >= 2:
            start_s = float(ts[0][0]) / 1000.0
            end_s = float(ts[-1][1]) / 1000.0
        else:
            start_s = 0.0
            end_s = 0.0
        segments.append({
            "start": round(start_s, 2),
            "end": round(end_s, 2),
            "text": t,
        })
    return {
        "ok": True,
        "engine": f"funasr ({used_model})",
        "text": "\n".join(texts).strip(),
        "language": "zh",
        "duration": round(segments[-1]["end"], 2) if segments else 0.0,
        "segments": segments,
    }


def transcribe_audio_request(data: dict[str, Any], *, fast_live: bool = False) -> tuple[int, dict[str, Any]]:
    status = get_stt_status()
    if not status["available"]:
        return 422, {
            "ok": False,
            "error": "本地语音转写引擎未安装（支持 SYSTRAN/faster-whisper 或 FunAudioLLM/FunASR）。可在工作台切换为「云端 Whisper」或「实时字幕」，或在服务器安装 faster-whisper。",
            "available_engines": [],
        }

    file_path = str(data.get("file_path") or "").strip()
    audio_b64 = str(data.get("audio_base64") or "").strip()
    filename = str(data.get("filename") or "recording.webm").strip()
    language = str(data.get("language") or "auto").strip()
    model_size = str(data.get("model_size") or "").strip()
    req_engine = str(data.get("engine") or "auto").strip().lower()

    tmp_path = ""
    try:
        if not file_path or not os.path.isfile(file_path):
            if not audio_b64:
                return 400, {"ok": False, "error": "缺少音频文件或 audio_base64 数据"}
            if "," in audio_b64:
                audio_b64 = audio_b64.split(",", 1)[1]
            ext = Path(filename).suffix.lower()
            if ext not in (".webm", ".wav", ".mp3", ".m4a", ".ogg", ".flac", ".mp4", ".aac", ".opus"):
                ext = ".webm"
            tf = tempfile.NamedTemporaryFile(suffix=ext, delete=False)
            tmp_path = tf.name
            tf.write(base64.b64decode(audio_b64))
            tf.close()
            file_path = tmp_path

        engines = status["available_engines"]
        if req_engine == "funasr" and "funasr" in engines:
            return 200, _transcribe_with_funasr(file_path, model_size or "paraformer-zh")
        if req_engine == "faster-whisper" and "faster-whisper" in engines:
            return 200, _transcribe_with_faster_whisper(file_path, language, model_size, fast_live=fast_live)

        if "faster-whisper" in engines:
            return 200, _transcribe_with_faster_whisper(file_path, language, model_size, fast_live=fast_live)
        return 200, _transcribe_with_funasr(file_path, model_size or "paraformer-zh")
    except Exception as exc:
        return 500, {"ok": False, "error": f"语音转写失败：{exc}"}
    finally:
        if tmp_path:
            try:
                os.remove(tmp_path)
            except OSError:
                pass
