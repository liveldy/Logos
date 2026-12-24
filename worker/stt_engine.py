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

# Disable HuggingFace Xet CAS bridge which fails on some VPS networks with misleading LocalEntryNotFoundError.
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("HF_HUB_ENABLE_HF_TRANSFER", "0")

_MODEL_LOCK = threading.Lock()
_FW_CACHE: dict[str, Any] = {}
_FUNASR_CACHE: dict[str, Any] = {}

from speaker_diarization import get_diarization_status, identify_speaker

SUPPORTED_FW_MODELS = ("tiny", "base", "small", "medium", "large-v3-turbo")


def _hf_cache_root() -> Path:
    custom = (os.environ.get("LOGOS_WHISPER_CACHE_DIR") or "").strip()
    if custom:
        return Path(custom)
    hf_home = (os.environ.get("HF_HOME") or "").strip()
    if hf_home:
        return Path(hf_home) / "hub"
    xdg = (os.environ.get("XDG_CACHE_HOME") or "").strip()
    if xdg:
        return Path(xdg) / "huggingface" / "hub"
    return Path.home() / ".cache" / "huggingface" / "hub"


def _list_cached_fw_models() -> list[str]:
    root = _hf_cache_root()
    cached: list[str] = []
    if not root.is_dir():
        return cached
    for sz in SUPPORTED_FW_MODELS:
        repo_dir = root / f"models--Systran--faster-whisper-{sz}" / "snapshots"
        if not repo_dir.is_dir():
            continue
        for snap in repo_dir.iterdir():
            if (snap / "model.bin").is_file() and (snap / "model.bin").stat().st_size > 1_000_000:
                cached.append(sz)
                break
    return cached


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
    cached_disk = _list_cached_fw_models() if has_fw else []
    default_model = (
        os.environ.get("LOGOS_WHISPER_MODEL", "").strip()
        or ("small" if "small" in cached_disk else ("base" if "base" in cached_disk else (cached_disk[0] if cached_disk else "small")))
    ) if has_fw else ("paraformer-zh" if has_funasr else "")
    return {
        "ok": True,
        "available": bool(engines),
        "engine": default_engine,
        "available_engines": engines,
        "default_model": default_model,
        "models": list(SUPPORTED_FW_MODELS) if has_fw else (["paraformer-zh", "SenseVoiceSmall"] if has_funasr else []),
        "ffmpeg": has_ffmpeg,
        "cached_models": sorted(set(list(_FW_CACHE.keys()) + list(_FUNASR_CACHE.keys()) + cached_disk)),
        "diarization": get_diarization_status(),
    }


def _try_load_fw(size: str, device: str, compute_type: str, model_dir: str | None, *, local_only: bool):
    from faster_whisper import WhisperModel
    cpu_threads = max(2, min(8, os.cpu_count() or 4))
    return WhisperModel(
        size,
        device=device,
        compute_type=compute_type,
        cpu_threads=cpu_threads,
        download_root=model_dir,
        local_files_only=local_only,
    )


def _get_faster_whisper_model(model_size: str):
    size = (model_size or os.environ.get("LOGOS_WHISPER_MODEL", "small")).strip()
    if size not in SUPPORTED_FW_MODELS:
        size = "small"
    device = os.environ.get("LOGOS_WHISPER_DEVICE", "cpu").strip() or "cpu"
    compute_type = os.environ.get("LOGOS_WHISPER_COMPUTE_TYPE", "int8").strip() or "int8"
    model_dir = os.environ.get("LOGOS_WHISPER_CACHE_DIR") or None
    cache_key = f"fw:{size}:{device}:{compute_type}"

    with _MODEL_LOCK:
        mdl = _FW_CACHE.get(cache_key)
        if mdl is not None:
            return mdl, size

        # 1. Fast path: load directly from local HuggingFace cache (zero network)
        try:
            mdl = _try_load_fw(size, device, compute_type, model_dir, local_only=True)
            _FW_CACHE[cache_key] = mdl
            return mdl, size
        except Exception:
            pass

        # 2. Download via standard HTTPS (Xet disabled) — official Hub first, then hf-mirror fallback
        os.environ["HF_HUB_DISABLE_XET"] = "1"
        os.environ["HF_HUB_ENABLE_HF_TRANSFER"] = "0"
        orig_ep = os.environ.get("HF_ENDPOINT")
        last_err: Exception | None = None
        endpoints = [orig_ep] if orig_ep else [None, "https://hf-mirror.com"]
        if orig_ep and "hf-mirror.com" not in orig_ep:
            endpoints.append("https://hf-mirror.com")

        for ep in endpoints:
            try:
                if ep:
                    os.environ["HF_ENDPOINT"] = ep
                else:
                    os.environ.pop("HF_ENDPOINT", None)
                from huggingface_hub import snapshot_download
                snapshot_download(
                    repo_id=f"Systran/faster-whisper-{size}",
                    allow_patterns=["*.json", "*.txt", "*.bin"],
                    cache_dir=model_dir,
                    max_workers=2,
                )
                mdl = _try_load_fw(size, device, compute_type, model_dir, local_only=True)
                _FW_CACHE[cache_key] = mdl
                return mdl, size
            except Exception as exc:
                last_err = exc
            finally:
                if orig_ep:
                    os.environ["HF_ENDPOINT"] = orig_ep
                else:
                    os.environ.pop("HF_ENDPOINT", None)

        # 3. Graceful fallback to any already-cached local Whisper model instead of failing
        for fb in ("base", "small", "tiny", "medium", "large-v3-turbo"):
            if fb == size:
                continue
            try:
                mdl = _try_load_fw(fb, device, compute_type, model_dir, local_only=True)
                _FW_CACHE[f"fw:{fb}:{device}:{compute_type}"] = mdl
                return mdl, fb
            except Exception:
                continue

        raise RuntimeError(
            f"本地未缓存 Whisper 模型「{size}」，且自动下载失败（{last_err}）。可切换为「云端 Whisper」或检查服务器网络。"
        )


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


def _decode_audio_to_f32_16k(audio_path: str):
    """Decodes WAV via stdlib `wave` or any media format via `ffmpeg` into 16kHz mono float32 ndarray.
    Bypasses PyAV version mismatches (e.g. PyAV 19 removing `metadata_errors` expected by faster-whisper 1.2.1).
    """
    import subprocess
    import numpy as np

    ext = Path(audio_path).suffix.lower()
    if ext == ".wav":
        try:
            import wave
            with wave.open(audio_path, "rb") as wf:
                ch = wf.getnchannels()
                sw = wf.getsampwidth()
                sr = wf.getframerate()
                raw = wf.readframes(wf.getnframes())
            if sw == 2 and sr == 16000 and ch >= 1 and raw:
                arr = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
                if ch > 1:
                    arr = arr.reshape(-1, ch).mean(axis=1)
                return arr
        except Exception:
            pass

    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        try:
            proc = subprocess.run(
                [ffmpeg_bin, "-nostdin", "-threads", "0", "-i", audio_path, "-f", "f32le", "-ac", "1", "-acodec", "pcm_f32le", "-ar", "16000", "-"],
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                timeout=90,
                check=False,
            )
            if proc.returncode == 0 and proc.stdout:
                return np.frombuffer(proc.stdout, dtype=np.float32)
        except Exception:
            pass
    return audio_path


def _transcribe_with_faster_whisper(
    audio_path: str,
    language: str,
    model_size: str,
    *,
    fast_live: bool = False,
    session_id: str = "",
    enable_diarization: bool = False,
) -> dict[str, Any]:
    model, used_model = _get_faster_whisper_model(model_size)
    lang = None if (not language or language.lower() == "auto") else language.strip().lower()
    audio_input = _decode_audio_to_f32_16k(audio_path)

    spk_info: dict[str, Any] = {}
    if enable_diarization and session_id and not isinstance(audio_input, str):
        try:
            spk_info = identify_speaker(audio_input, session_id)
        except Exception:
            spk_info = {}

    if fast_live:
        segments_iter, info = model.transcribe(
            audio_input,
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
            audio_input,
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
    out: dict[str, Any] = {
        "ok": True,
        "engine": f"faster-whisper ({used_model})",
        "text": full_text,
        "language": getattr(info, "language", "") or (lang or ""),
        "duration": round(float(getattr(info, "duration", 0.0) or 0.0), 2),
        "segments": segments,
    }
    if spk_info:
        out.update(spk_info)
    return out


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
    session_id = str(data.get("session_id") or "").strip()
    enable_diarization = bool(data.get("enable_diarization", fast_live and bool(session_id)))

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
            return 200, _transcribe_with_faster_whisper(
                file_path, language, model_size,
                fast_live=fast_live, session_id=session_id, enable_diarization=enable_diarization,
            )

        if "faster-whisper" in engines:
            return 200, _transcribe_with_faster_whisper(
                file_path, language, model_size,
                fast_live=fast_live, session_id=session_id, enable_diarization=enable_diarization,
            )
        return 200, _transcribe_with_funasr(file_path, model_size or "paraformer-zh")
    except Exception as exc:
        return 500, {"ok": False, "error": f"语音转写失败：{exc}"}
    finally:
        if tmp_path:
            try:
                os.remove(tmp_path)
            except OSError:
                pass
