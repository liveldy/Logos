"""
Online speaker diarization / voiceprint identification for Logos Bystander (旁听者).

Uses mature open-source GitHub stack:
  - Primary: k2-fsa/sherpa-onnx SpeakerEmbeddingExtractor
    with Alibaba 3D-Speaker ERes2Net-base ONNX (Apache-2.0, zh-CN & multilingual,
    ~39MB, zero HuggingFace token required, ~25ms/chunk on CPU).
  - Fallback: lightweight numpy log-mel/spectral acoustic profile ONLY if the
    ONNX model file is missing locally (e.g. dev/unit-test environments).
"""

from __future__ import annotations

import os
import threading
import time
from pathlib import Path
from typing import Any

import numpy as np

DEFAULT_MODEL_PATHS = (
    "/opt/logos/models/speaker/3dspeaker_eres2net_base.onnx",
    str(Path(__file__).resolve().parent / "models" / "3dspeaker_eres2net_base.onnx"),
)

# Distinct non-yellow, non-brown, non-violet crisp role colors (UI maps color_idx directly)
SPEAKER_PALETTE_COUNT = 6

_EXTRACTOR_LOCK = threading.Lock()
_EXTRACTOR: Any = None
_EXTRACTOR_TRIED = False
_EXTRACTOR_ENGINE = "none"

_SESSIONS_LOCK = threading.Lock()
_SESSIONS: dict[str, dict[str, Any]] = {}
_SESSION_TTL_SEC = 7200.0


def _find_model_path() -> str:
    env_p = (os.environ.get("LOGOS_SPEAKER_MODEL") or "").strip()
    if env_p and os.path.isfile(env_p):
        return env_p
    for cand in DEFAULT_MODEL_PATHS:
        if os.path.isfile(cand) and os.path.getsize(cand) > 1_000_000:
            return cand
    return ""


def get_diarization_status() -> dict[str, Any]:
    model_path = _find_model_path()
    has_sherpa = False
    try:
        import importlib.util
        has_sherpa = importlib.util.find_spec("sherpa_onnx") is not None
    except Exception:
        has_sherpa = False
    available = bool(has_sherpa and model_path)
    return {
        "available": available,
        "engine": "sherpa-onnx (3dspeaker-eres2net)" if available else "acoustic-fallback",
        "model_path": model_path if available else "",
    }


def _get_extractor():
    global _EXTRACTOR, _EXTRACTOR_TRIED, _EXTRACTOR_ENGINE
    if _EXTRACTOR_TRIED:
        return _EXTRACTOR, _EXTRACTOR_ENGINE
    with _EXTRACTOR_LOCK:
        if _EXTRACTOR_TRIED:
            return _EXTRACTOR, _EXTRACTOR_ENGINE
        _EXTRACTOR_TRIED = True
        model_path = _find_model_path()
        if not model_path:
            _EXTRACTOR_ENGINE = "acoustic-fallback"
            return None, _EXTRACTOR_ENGINE
        try:
            import sherpa_onnx
            cfg = sherpa_onnx.SpeakerEmbeddingExtractorConfig(
                model=model_path,
                num_threads=2,
                provider="cpu",
            )
            _EXTRACTOR = sherpa_onnx.SpeakerEmbeddingExtractor(cfg)
            _EXTRACTOR_ENGINE = "sherpa-onnx (3dspeaker-eres2net)"
        except Exception:
            _EXTRACTOR = None
            _EXTRACTOR_ENGINE = "acoustic-fallback"
    return _EXTRACTOR, _EXTRACTOR_ENGINE


def _l2_normalize(vec: np.ndarray) -> np.ndarray:
    norm = float(np.linalg.norm(vec))
    if norm <= 1e-8 or not np.isfinite(norm):
        return vec
    return vec / norm


def _fallback_acoustic_embedding(audio: np.ndarray, sample_rate: int = 16000) -> np.ndarray:
    """Lightweight numpy spectral-band + pitch-proxy embedding when ONNX model is unavailable."""
    arr = np.asarray(audio, dtype=np.float32).flatten()
    if arr.size < 400:
        return np.zeros(24, dtype=np.float32)
    # Remove near-silence frames
    frame_len = 512
    hop = 256
    frames = []
    for start in range(0, arr.size - frame_len + 1, hop):
        fr = arr[start:start + frame_len]
        if float(np.sqrt(np.mean(fr * fr))) > 0.008:
            frames.append(fr * np.hanning(frame_len).astype(np.float32))
    if not frames:
        return np.zeros(24, dtype=np.float32)
    mat = np.stack(frames, axis=0)
    spec = np.abs(np.fft.rfft(mat, axis=1))
    power = np.mean(spec * spec, axis=0) + 1e-10
    # Log-spaced 24 bands spanning ~80Hz..7600Hz
    freqs = np.fft.rfftfreq(frame_len, d=1.0 / sample_rate)
    edges = np.geomspace(80.0, min(7600.0, sample_rate * 0.48), 25)
    feats = np.zeros(24, dtype=np.float32)
    for i in range(24):
        mask = (freqs >= edges[i]) & (freqs < edges[i + 1])
        if np.any(mask):
            feats[i] = float(np.log(np.mean(power[mask]) + 1e-10))
    feats -= float(np.mean(feats))
    return _l2_normalize(feats)


def extract_embedding(audio_f32_16k: np.ndarray, sample_rate: int = 16000) -> tuple[np.ndarray | None, str]:
    arr = np.asarray(audio_f32_16k, dtype=np.float32).flatten()
    if arr.size < int(sample_rate * 0.45):
        return None, "too-short"
    # Skip near-silent chunks
    rms = float(np.sqrt(np.mean(arr * arr)))
    if rms < 0.005:
        return None, "silent"

    ext, engine = _get_extractor()
    if ext is not None:
        try:
            stream = ext.create_stream()
            stream.accept_waveform(sample_rate, arr.tolist())
            stream.input_finished()
            raw = ext.compute(stream)
            emb = _l2_normalize(np.asarray(raw, dtype=np.float32))
            if emb.size > 0 and np.isfinite(emb).all():
                return emb, engine
        except Exception:
            pass

    return _l2_normalize(_fallback_acoustic_embedding(arr, sample_rate)), "acoustic-fallback"


def reset_speaker_session(session_id: str) -> None:
    sid = (session_id or "").strip()
    if not sid:
        return
    with _SESSIONS_LOCK:
        _SESSIONS.pop(sid, None)


def identify_speaker(
    audio_f32_16k: np.ndarray,
    session_id: str,
    *,
    sample_rate: int = 16000,
    max_speakers: int = 8,
) -> dict[str, Any]:
    """
    Assigns a consistent speaker role ID/label/color for a streaming audio chunk
    within `session_id` using cosine similarity against running EMA voiceprint centroids.
    """
    sid = (session_id or "default").strip()[:64] or "default"
    # Focus on the most recent 3.0s so a speaker switch inside a rolling buffer is caught fast!
    arr = np.asarray(audio_f32_16k, dtype=np.float32).flatten()
    tail_max = int(sample_rate * 3.0)
    if arr.size > tail_max:
        arr = arr[-tail_max:]

    emb, engine = extract_embedding(arr, sample_rate)
    now = time.time()

    with _SESSIONS_LOCK:
        # Opportunistic TTL cleanup
        stale = [k for k, v in _SESSIONS.items() if now - v.get("updated", 0.0) > _SESSION_TTL_SEC]
        for k in stale:
            _SESSIONS.pop(k, None)

        sess = _SESSIONS.setdefault(
            sid,
            {
                "updated": now,
                "speakers": [],  # list of {"id": str, "label": str, "color_idx": int, "emb": np.ndarray, "count": int}
                "last_id": "",
            },
        )
        sess["updated"] = now

        if emb is None:
            last_id = sess["last_id"]
            if last_id:
                for sp in sess["speakers"]:
                    if sp["id"] == last_id:
                        return {
                            "speaker_id": sp["id"],
                            "speaker_label": sp["label"],
                            "speaker_color_idx": sp["color_idx"],
                            "speaker_changed": False,
                            "speaker_similarity": 1.0,
                            "diarization_engine": engine,
                        }
            return {
                "speaker_id": "spk_1",
                "speaker_label": "角色 1",
                "speaker_color_idx": 0,
                "speaker_changed": False,
                "speaker_similarity": 0.0,
                "diarization_engine": engine,
            }

        threshold = 0.50 if engine.startswith("sherpa-onnx") else 0.80
        speakers = sess["speakers"]
        best_idx = -1
        best_sim = -1.0
        for i, sp in enumerate(speakers):
            if sp["emb"].shape != emb.shape:
                continue
            sim = float(np.dot(sp["emb"], emb))
            if sim > best_sim:
                best_sim = sim
                best_idx = i

        prev_id = sess["last_id"]
        if best_idx >= 0 and (best_sim >= threshold or len(speakers) >= max_speakers):
            sp = speakers[best_idx]
            # EMA centroid refinement keeps voiceprint sharp across long meetings
            alpha = 0.25 if best_sim >= threshold + 0.08 else 0.12
            sp["emb"] = _l2_normalize((1.0 - alpha) * sp["emb"] + alpha * emb)
            sp["count"] += 1
            chosen = sp
        else:
            idx = len(speakers) + 1
            chosen = {
                "id": f"spk_{idx}",
                "label": f"角色 {idx}",
                "color_idx": (idx - 1) % SPEAKER_PALETTE_COUNT,
                "emb": emb,
                "count": 1,
            }
            speakers.append(chosen)
            best_sim = 1.0

        changed = bool(prev_id and prev_id != chosen["id"])
        sess["last_id"] = chosen["id"]
        return {
            "speaker_id": chosen["id"],
            "speaker_label": chosen["label"],
            "speaker_color_idx": chosen["color_idx"],
            "speaker_changed": changed,
            "speaker_similarity": round(best_sim, 3),
            "diarization_engine": engine,
        }
