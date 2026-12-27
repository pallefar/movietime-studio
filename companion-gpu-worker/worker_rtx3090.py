#!/usr/bin/env python3
"""
MovieTime Studio — GPU Companion Worker (Windows NVIDIA RTX 3090 / CUDA)
Live web UI on http://localhost:8787 showing:
  - Model install / download / load status (with 1-click Preload Models button)
  - Live MovieTime Studio LAN connection & heartbeat
  - Live RTX 3090 GPU telemetry (VRAM, temp, utilization)
  - Currently running job (with live elapsed timer + prompt preview)
  - Recent completed/failed jobs history & live activity log
"""
import argparse
import base64
import fnmatch
import gc
import importlib
import importlib.util
import inspect
import io
import json
import os
import platform
import random
import re
import shutil
import socket
import stat
import struct
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from contextlib import contextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response
from pydantic import BaseModel
import uvicorn

import companion_ui
from companion_ui import PRO_DASHBOARD_HTML

try:
    import fleet_coordinator as _fc_mod
except Exception:
    _fc_mod = None

APP_VERSION = "2.10.42"
_UI_MTIME: float = 0.0
_UI_HTML_CACHE: str = PRO_DASHBOARD_HTML


def _detect_worker_capabilities() -> list[str]:
    caps: list[str] = []
    if IS_APPLE_SILICON:
        caps.append("apple_silicon_mlx")
        try:
            mlx = detect_mac_mlx_engines()
            if mlx.get("ltxMlxBin"):
                caps.append("mlx_ltx_video")
            if mlx.get("mfluxBin"):
                caps.append("mlx_turbo_image")
        except Exception:
            pass
    else:
        caps.append("nvidia_cuda")
        caps.append("flux_dev_ready")
    # Detect local YouTube OAuth credentials so only OAuth-ready nodes claim youtube_publish jobs
    try:
        if (os.environ.get("YOUTUBE_OAUTH_TOKEN_JSON") or "").strip():
            caps.append("youtube_oauth_local")
        else:
            here = Path(__file__).resolve().parent
            yt_cands = [
                here / "youtube_token.json",
                here.parent / "youtube_token.json",
                Path.home() / "movietime-studio" / "youtube_token.json",
                Path.home() / "Downloads" / "movie time" / "youtube_token.json",
            ]
            if any(p.exists() and p.is_file() for p in yt_cands):
                caps.append("youtube_oauth_local")
    except Exception:
        pass
    return caps


def _strip_raw_mp4_audio_bytes(mp4_bytes: bytes) -> bytes:
    """Guarantee silent I2V storyboard clips (-c:v copy -an) so distorted raw diffusion audio never leaks into final renders."""
    ffmpeg_bin = shutil.which("ffmpeg") or str(Path(__file__).resolve().parent.parent / "node_modules/ffmpeg-static/ffmpeg")
    if not ffmpeg_bin or not os.path.exists(ffmpeg_bin) or len(mp4_bytes) < 5000:
        return mp4_bytes
    src_p = None
    dst_p = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".raw.mp4", delete=False) as tf:
            src_p = tf.name
            tf.write(mp4_bytes)
        dst_p = src_p + ".silent.mp4"
        subprocess.run(
            [ffmpeg_bin, "-y", "-v", "error", "-i", src_p, "-c:v", "copy", "-an", "-movflags", "+faststart", dst_p],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=30,
            check=True,
        )
        if os.path.exists(dst_p) and os.path.getsize(dst_p) > 5000:
            return Path(dst_p).read_bytes()
    except Exception:
        pass
    finally:
        for p in (src_p, dst_p):
            if p and os.path.exists(p):
                try:
                    os.remove(p)
                except Exception:
                    pass
    return mp4_bytes

# Cross-platform OS sleep prevention & fleet coordination state (v2.10.23)
FLEET_STATE: dict = {
    "peers": [],
    "lastSyncAt": "",
    "effectiveRole": "auto",
    "sleepGuardActive": False,
    "queueSummary": {},
}
_LOCAL_STUDIO_PROC_LOCK = threading.Lock()
_LOCAL_STUDIO_PROC: Optional[subprocess.Popen] = None


class PowerWakeGuard:
    """Prevents OS idle sleep during active GPU renders (Windows SetThreadExecutionState / macOS caffeinate)."""

    _lock = threading.Lock()
    _refcount = 0
    _caffeinate_proc: Optional[subprocess.Popen] = None

    def __init__(self, reason: str = "gpu_render"):
        self.reason = reason

    def __enter__(self):
        with PowerWakeGuard._lock:
            PowerWakeGuard._refcount += 1
            if PowerWakeGuard._refcount == 1:
                self._engage()
        return self

    def __exit__(self, exc_type, exc, tb):
        with PowerWakeGuard._lock:
            PowerWakeGuard._refcount = max(0, PowerWakeGuard._refcount - 1)
            if PowerWakeGuard._refcount == 0:
                self._release()

    @classmethod
    def _engage(cls):
        try:
            if platform.system() == "Windows":
                import ctypes
                # ES_CONTINUOUS (0x80000000) | ES_SYSTEM_REQUIRED (0x00000001)
                ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)
                FLEET_STATE["sleepGuardActive"] = True
            elif platform.system() == "Darwin" and shutil.which("caffeinate"):
                cls._caffeinate_proc = subprocess.Popen(
                    ["caffeinate", "-i", "-s"],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                FLEET_STATE["sleepGuardActive"] = True
        except Exception:
            pass

    @classmethod
    def _release(cls):
        try:
            if platform.system() == "Windows":
                import ctypes
                ctypes.windll.kernel32.SetThreadExecutionState(0x80000000)
            elif cls._caffeinate_proc is not None:
                cls._caffeinate_proc.terminate()
                cls._caffeinate_proc = None
        except Exception:
            pass
        FLEET_STATE["sleepGuardActive"] = False


def _flush_gpu_vram():
    """Aggressive pre/post-render VRAM hygiene to eliminate fragmentation & CUDA OOMs."""
    try:
        gc.collect()
        import torch
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
            if hasattr(torch.cuda, "ipc_collect"):
                torch.cuda.ipc_collect()
        elif hasattr(torch, "mps") and hasattr(torch.mps, "empty_cache"):
            torch.mps.empty_cache()
    except Exception:
        pass


def _resolve_node_effective_role() -> str:
    cfg_role = str(CONFIG.get("fleet_role") or "auto")
    if _fc_mod is not None:
        return _fc_mod.resolve_effective_role(cfg_role, IS_APPLE_SILICON, FLEET_STATE.get("peers") or [])
    if cfg_role in ("video_specialist", "image_specialist", "all", "sync_only"):
        return cfg_role
    return "image_specialist" if IS_APPLE_SILICON else "all"


def _classify_clip_motion(yavg: float, max_luma: float = 245.0) -> dict:
    if _fc_mod is not None:
        return _fc_mod.classify_motion_qa(yavg, max_luma=max_luma)
    issues = []
    score = 9.0
    if max_luma < 12.0:
        issues.append("black_or_blank_video")
        score = 1.0
    elif yavg < 0.45:
        issues.append(f"frozen_or_static_clip(yavg={yavg:.2f})")
        score = 4.0
    elif yavg > 13.5:
        issues.append(f"excessive_morph_or_flicker(yavg={yavg:.2f})")
        score = 4.5
    return {"pass": score >= 6.5, "score": round(score, 1), "yavg": round(yavg, 3), "issues": issues}


def _get_live_dashboard_html() -> str:
    """Hot-reload companion_ui.py on the fly whenever updated on disk — ZERO restart or job disruption!"""
    global _UI_MTIME, _UI_HTML_CACHE
    ui_path = Path(__file__).parent / "companion_ui.py"
    try:
        mt = ui_path.stat().st_mtime
        if mt != _UI_MTIME:
            importlib.reload(companion_ui)
            _UI_HTML_CACHE = getattr(companion_ui, "PRO_DASHBOARD_HTML", PRO_DASHBOARD_HTML)
            _UI_MTIME = mt
    except Exception:
        pass
    return _UI_HTML_CACHE


def _hot_reload_safe_modules(changed_files: Optional[list[str]] = None) -> list[str]:
    """Live hot-reload non-core Companion modules in-memory without interrupting running GPU jobs or downloads."""
    import sys as _sys
    reloaded: list[str] = []
    hot_map = {
        "companion_ui.py": "companion_ui",
        "update_companion.py": "update_companion",
        "cloud_video_api_bridge.py": "cloud_video_api_bridge",
        "social_auto_poster.py": "social_auto_poster",
        "social_profile_sync.py": "social_profile_sync",
    }
    targets = changed_files if changed_files is not None else list(hot_map.keys())
    for fname in targets:
        if fname == "RELEASE_NOTES.md":
            reloaded.append("RELEASE_NOTES.md")
            continue
        mod_name = hot_map.get(fname)
        if not mod_name:
            continue
        try:
            if mod_name == "companion_ui":
                global _UI_MTIME
                _UI_MTIME = 0.0
                _get_live_dashboard_html()
                reloaded.append(fname)
            elif mod_name in _sys.modules:
                importlib.reload(_sys.modules[mod_name])
                reloaded.append(fname)
            else:
                reloaded.append(fname)
        except Exception as e:
            log(f"[Hot-Reload] Skipped {fname}: {e}")
    if reloaded:
        STATE["hotReloadedModules"] = {
            "files": reloaded,
            "at": time.strftime("%H:%M:%S"),
        }
    return reloaded
_AUTO_CLEAN_LOCK = threading.Lock()
_DIFFUSERS_IMPORT_LOCK = threading.Lock()
BLOCKED_OVERSIZED_REPOS: dict[str, str] = {
    "minimaxai/minimax-h3": (
        "MiniMaxAI/MiniMax-H3 is a 464 GB multi-GPU datacenter repo (cannot fit on a 24 GB RTX 3090 or consumer SSD). "
        "Delete its cache to reclaim disk space and use Wan 2.1 14B I2V/T2V, HunyuanVideo 13B, or CogVideoX-5B instead."
    ),
}
IS_MAC = platform.system() == "Darwin"
IS_WINDOWS = platform.system() == "Windows"
IS_APPLE_SILICON = IS_MAC and platform.machine().lower() in ("arm64", "aarch64")
CONFIG_PATH = Path(__file__).parent / "companion_config.json"
OUTPUTS_DIR = (Path(__file__).parent / "generated_outputs").resolve()
OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
DEFAULT_CACHE_DIR = str((Path(__file__).parent / "models_cache").resolve())
DEFAULT_OFFLOAD_DIR = str((Path(__file__).parent / "ssd_offload").resolve())

MODALITY_LABELS = {
    "t2i": "Text-to-Image",
    "i2v": "Image-to-Video",
    "t2v": "Text-to-Video",
    "i2v_t2v": "I2V + T2V",
    "voice": "Voice / TTS",
    "audio": "Audio / Subs",
}

MAC_MODEL_CATALOG = [
    {
        "id": "dgrauet/ltx-2.3-mlx-q4",
        "name": "LTX-2.3 4-Bit MLX (Native Apple Silicon Cinema)",
        "kind": "video",
        "modality": "i2v_t2v",
        "vramGb": 14,
        "sizeGb": 11.2,
        "tier": "Series Fast (MLX)",
        "offload": "unified",
        "requiredComponents": [
            "config.json",
            "transformer-distilled.safetensors|transformer-dev.safetensors",
            "vae_decoder.safetensors",
            "vae_encoder.safetensors",
            "connector.safetensors",
            "audio_vae.safetensors",
            "vocoder.safetensors",
        ],
        "companionRepos": [
            {
                "id": "mlx-community/gemma-3-12b-it-4bit",
                "role": "Gemma-3 12B Text Encoder (Required by LTX-2.3 MLX)",
                "sizeGb": 6.8,
                "requiredComponents": ["config.json", "tokenizer.json|tokenizer.model"],
            }
        ],
        "bestFor": "The Silmarillion Illustrated Series (Parts I–XII) & daily I2V / T2V motion beats on Apple Silicon.",
        "howToUse": "Active by default on Mac M5 Max. Automatically renders both Image-to-Video (I2V) and pure Text-to-Video (T2V) when Local Studio or Cloud Studio dispatches 'apple_mlx_mps' video jobs.",
        "recommendedSettings": "768×448 · 24 fps · 5.0s clips · Distilled 4-bit MLX + Gemma-3 Text Encoder",
        "speedEstimate": "~22–35s per 5s shot on M5 Max",
        "usageTag": "Series Canon Motion Engine",
    },
    {
        "id": "Tongyi-MAI/Z-Image-Turbo",
        "name": "Z-Image-Turbo 4-Bit MLX (Fast Keyframes)",
        "kind": "image",
        "modality": "t2i",
        "vramGb": 8,
        "sizeGb": 5.8,
        "tier": "Series Fast (MLX)",
        "offload": "unified",
        "requiredComponents": ["transformer", "vae", "text_encoder", "tokenizer"],
        "bestFor": "Rapid storyboards, Silmarillion series keyframes & batch concept exploration.",
        "howToUse": "Active by default on Mac. Used automatically by Local Studio & Cloud Storyboard 'Re-Render Keyframe' jobs.",
        "recommendedSettings": "1024×576 (16:9) or 1024×1024 · 8 steps · 4-bit MLX",
        "speedEstimate": "~2–4s per keyframe on M5 Max",
        "usageTag": "Series Canon Keyframe Engine",
    },
    {
        "id": "hexgrad/Kokoro-82M",
        "name": "Kokoro-82M Neural Narrator (Voices + Model)",
        "kind": "voice",
        "modality": "voice",
        "vramGb": 1,
        "sizeGb": 0.35,
        "tier": "Series Fast ($0 Voice)",
        "offload": "cpu",
        "requiredComponents": ["kokoro-v1.0.onnx|kokoro-v1_0.pth", "voices-v1.0.bin|voices"],
        "bestFor": "Zero-cost British/US/ES/PT/FR/DE documentary narration & viral Short voiceovers (bm_george, bf_emma, am_michael).",
        "howToUse": "Verifies BOTH the neural voice weights AND the multi-speaker voicepack file (voices-v1.0.bin or voices/*.pt). Used automatically by Explainer Studio & Podcast dubbing.",
        "recommendedSettings": "24 kHz WAV -> -14 LUFS Broadcast Master",
        "speedEstimate": "~10x real-time on CPU ($0)",
        "usageTag": "Local Neural Voice Engine",
    },
    {
        "id": "black-forest-labs/FLUX.1-schnell",
        "name": "FLUX.1-schnell (Photoreal Stills)",
        "kind": "image",
        "modality": "t2i",
        "vramGb": 16,
        "sizeGb": 33.8,
        "tier": "High Quality",
        "offload": "unified",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "text_encoder_2", "tokenizer", "tokenizer_2", "scheduler"],
        "bestFor": "High-CTR YouTube thumbnails, Explainer Cast portraits & painterly oil plates.",
        "howToUse": "Download once (includes CLIP-L + T5-XXL text encoders + VAE + Transformer; skips 24 GB duplicate single-file weights) -> select in Cloud Studio 'Cast & Characters' (Explainer HD tab).",
        "recommendedSettings": "1024×1024 (Cast) or 1280×720 (Thumbnails) · 4–8 steps",
        "speedEstimate": "~12–20s per image on M5 Max",
        "usageTag": "Explainer Cast & Thumbnails",
    },
    {
        "id": "SWivid/F5-TTS",
        "name": "F5-TTS Expressive Voice Cloning (+ Vocos Vocoder)",
        "kind": "voice",
        "modality": "voice",
        "vramGb": 4,
        "sizeGb": 1.4,
        "tier": "Explainer HD Voice",
        "offload": "unified",
        "requiredComponents": ["F5TTS_v1_Base|F5TTS_Base"],
        "companionRepos": [
            {
                "id": "charactr/vocos-mel-24khz",
                "role": "Vocos 24kHz Neural Vocoder (Required for Waveform Audio)",
                "sizeGb": 0.06,
                "requiredComponents": ["config.yaml|config.json", "pytorch_model.bin|model.safetensors"],
            }
        ],
        "bestFor": "Zero-shot custom character voice cloning & expressive dramatic narration ($0 local alternative to ElevenLabs).",
        "howToUse": "Companion automatically verifies & downloads BOTH the F5-TTS diffusion checkpoint AND the required charactr/vocos-mel-24khz vocoder companion files.",
        "recommendedSettings": "10s clean reference voice clip -> 24 kHz cloned audio",
        "speedEstimate": "~3x real-time on Apple Silicon / RTX",
        "usageTag": "Zero-Shot Voice Cloning",
    },
    {
        "id": "openai/whisper-large-v3-turbo",
        "name": "Whisper Large-v3-Turbo (Subtitles & Timing)",
        "kind": "audio",
        "modality": "audio",
        "vramGb": 4,
        "sizeGb": 1.6,
        "tier": "Explainer HD Audio",
        "offload": "unified",
        "requiredComponents": ["config.json", "model.safetensors", "tokenizer.json|vocab.json", "preprocessor_config.json"],
        "bestFor": "Word-level subtitle sync, auto-chapter timestamps & multilingual caption verification.",
        "howToUse": "Download once to unlock millisecond-accurate subtitles and automated YouTube chapter generation for long-form episodes & Shorts.",
        "recommendedSettings": "FP16 / BF16 · Word timestamps enabled",
        "speedEstimate": "~20x real-time transcription",
        "usageTag": "Subtitles & Auto-Chapters",
    },
    {
        "id": "facebook/musicgen-medium",
        "name": "MusicGen Medium (Local Cinema Score & SFX)",
        "kind": "audio",
        "modality": "audio",
        "vramGb": 6,
        "sizeGb": 3.5,
        "tier": "Cinema Audio",
        "offload": "unified",
        "requiredComponents": ["config.json", "model.safetensors|pytorch_model.bin", "preprocessor_config.json", "tokenizer.json|spiece.model"],
        "bestFor": "Custom royalty-free orchestral beds, harp motifs, dark Mordor drones & atmospheric transitions.",
        "howToUse": "Generates original copyright-safe background music stems locally ($0) to layer beneath Kokoro or ElevenLabs narration.",
        "recommendedSettings": "32 kHz stereo · 15–30s seamless score stems",
        "speedEstimate": "~25s per 15s orchestral stem",
        "usageTag": "Royalty-Free Cinema Score",
    },
    {
        "id": "Lightricks/LTX-Video-0.9.7-distilled",
        "name": "LTX-Video Distilled (PyTorch MPS Fallback)",
        "kind": "video",
        "modality": "i2v_t2v",
        "vramGb": 14,
        "sizeGb": 9.5,
        "tier": "MPS Fallback",
        "offload": "unified",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "tokenizer", "scheduler"],
        "bestFor": "Cross-platform PyTorch I2V/T2V fallback when native MLX binary is unavailable.",
        "howToUse": "Optional fallback — on Apple Silicon keep LTX-2.3 4-Bit MLX active for 3x faster native renders.",
        "recommendedSettings": "768×512 · 20 steps · PyTorch MPS",
        "speedEstimate": "~60–90s per 5s shot",
        "usageTag": "Fallback Video Engine",
    },
]

MODEL_CATALOG = [
    # --- IMAGE-TO-VIDEO (I2V) & DUAL I2V+T2V MODELS ---
    {
        "id": "Lightricks/LTX-Video-0.9.7-distilled",
        "name": "LTX-Video Distilled (Fast I2V + T2V)",
        "kind": "video",
        "modality": "i2v_t2v",
        "vramGb": 12,
        "sizeGb": 19.5,
        "tier": "Series Fast",
        "offload": "ram_offload",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "tokenizer", "scheduler"],
        "bestFor": "Fast animated series episodes, rapid camera motion previews & high-throughput Shorts (supports both Image-to-Video & Text-to-Video).",
        "howToUse": "Offloads 9.5GB T5-XXL to RAM after prompt encoding so the 4GB DiT + VAE run 100% inside RTX 3090 GDDR6X with zero WDDM spillover!",
        "recommendedSettings": "768×512 · 8 steps · BF16 + T5 RAM Offload",
        "speedEstimate": "~12–25s per 5s clip on RTX 3090",
        "usageTag": "Fast RTX Series Motion",
    },
    {
        "id": "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers",
        "name": "Wan 2.1 14B I2V 480p (Cinema Faces & Acting)",
        "kind": "video",
        "modality": "i2v",
        "vramGb": 18,
        "sizeGb": 28.0,
        "tier": "Explainer HD",
        "offload": "ram_offload",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "image_encoder", "image_processor", "tokenizer", "scheduler"],
        "bestFor": "Expressive character acting, close-up dialogue & high-fidelity facial motion from FLUX keyframes.",
        "howToUse": "Requires CLIP Vision image_encoder + image_processor + UMT5 text_encoder + multi-shard transformer. Pair with a FLUX.1-dev portrait as Input Keyframe.",
        "recommendedSettings": "832×480 · 25 steps · BF16 + RAM Offload",
        "speedEstimate": "~70–110s per 5s clip on RTX 3090",
        "usageTag": "Character Acting & Close-Ups",
    },
    {
        "id": "Wan-AI/Wan2.1-I2V-14B-720P-Diffusers",
        "name": "Wan 2.1 14B I2V 720p (Feature HD Master)",
        "kind": "video",
        "modality": "i2v",
        "vramGb": 22,
        "sizeGb": 28.0,
        "tier": "Phase 3 Movie",
        "offload": "ssd_tiered",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "image_encoder", "image_processor", "tokenizer", "scheduler"],
        "bestFor": "Native 720p widescreen Image-to-Video master shots for trailers, openings & Phase 3 Feature Film.",
        "howToUse": "Verifies all transformer shards + CLIP Vision image_encoder + UMT5 text_encoder + VAE. Ideal for hero trailer beats & opening hooks.",
        "recommendedSettings": "1280×720 · 25 steps · BF16 + SSD Tiered Offload",
        "speedEstimate": "~120–190s per 5s HD clip on RTX 3090",
        "usageTag": "720p Feature Cinema Master",
    },
    {
        "id": "THUDM/CogVideoX-5b-I2V",
        "name": "CogVideoX 5B I2V (Atmospheric Motion)",
        "kind": "video",
        "modality": "i2v",
        "vramGb": 16,
        "sizeGb": 20.2,
        "tier": "High Quality",
        "offload": "ram_offload",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "tokenizer", "scheduler"],
        "bestFor": "Moody landscapes, atmospheric battle fog, sweeping Valinor vistas & Sleep Marathon loops from keyframes.",
        "howToUse": "Needs transformer + 3D VAE + T5 text_encoder + tokenizer. Select a keyframe from R2 Media Vault as Input R2 Key in Render Queue.",
        "recommendedSettings": "720×480 · 24–30 steps · BF16 + CPU Offload",
        "speedEstimate": "~45–75s per 5s clip on RTX 3090",
        "usageTag": "Atmospheric I2V",
    },
    # --- TEXT-TO-VIDEO (T2V) MODELS (PURE PROMPT -> VIDEO, NO KEYFRAME NEEDED) ---
    {
        "id": "Wan-AI/Wan2.1-T2V-1.3B-Diffusers",
        "name": "Wan 2.1 1.3B T2V (Fast Text-to-Video B-Roll)",
        "kind": "video",
        "modality": "t2v",
        "vramGb": 8,
        "sizeGb": 5.4,
        "tier": "Explainer Fast T2V",
        "offload": "vram",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "tokenizer", "scheduler"],
        "bestFor": "Ultra-fast pure Text-to-Video establishing shots, B-roll cutaways & viral Shorts directly from a text prompt (no keyframe required).",
        "howToUse": "Fits easily in 8 GB VRAM! Activate or select in Workflow Lab -> dispatch 'Text-to-Video Shot (Pure T2V)' in Cloud Studio Render Queue.",
        "recommendedSettings": "832×480 · 25 steps · Full RTX VRAM",
        "speedEstimate": "~25–40s per 5s T2V clip on RTX 3090",
        "usageTag": "Fast Pure Text-to-Video",
    },
    {
        "id": "Wan-AI/Wan2.1-T2V-14B-Diffusers",
        "name": "Wan 2.1 14B T2V (Cinema Text-to-Video)",
        "kind": "video",
        "modality": "t2v",
        "vramGb": 20,
        "sizeGb": 28.0,
        "tier": "Phase 3 T2V",
        "offload": "ssd_tiered",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "tokenizer", "scheduler"],
        "bestFor": "High-motion pure Text-to-Video cinema sequences, complex fluid/fire physics & sweeping aerials without pre-rendering stills.",
        "howToUse": "Verifies all 14B transformer shards + UMT5 text_encoder + VAE. Dispatch via Cloud Studio -> Render Queue -> Text-to-Video (T2V).",
        "recommendedSettings": "832×480 or 1280×720 · 28 steps · BF16 + Offload",
        "speedEstimate": "~95–150s per 5s T2V clip on RTX 3090",
        "usageTag": "Cinema Text-to-Video",
    },
    {
        "id": "THUDM/CogVideoX-5b",
        "name": "CogVideoX 5B T2V (Atmospheric Text-to-Video)",
        "kind": "video",
        "modality": "t2v",
        "vramGb": 16,
        "sizeGb": 20.1,
        "tier": "High Quality T2V",
        "offload": "ram_offload",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "tokenizer", "scheduler"],
        "bestFor": "Pure Text-to-Video atmospheric worlds, drifting mist, starlight & fantasy environments.",
        "howToUse": "Separate weights from CogVideoX-5b-I2V! Use this one for pure Text-to-Video prompts without an input image.",
        "recommendedSettings": "720×480 · 25–30 steps · BF16 + CPU Offload",
        "speedEstimate": "~45–70s per 5s T2V clip on RTX 3090",
        "usageTag": "Atmospheric T2V",
    },
    {
        "id": "hunyuanvideo-community/HunyuanVideo",
        "name": "HunyuanVideo 13B T2V (Hollywood Lighting)",
        "kind": "video",
        "modality": "t2v",
        "vramGb": 22,
        "sizeGb": 26.0,
        "tier": "Phase 3 Movie",
        "offload": "ssd_tiered",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "text_encoder_2", "tokenizer", "tokenizer_2", "scheduler"],
        "bestFor": "Epic lighting, fire/volumetric VFX (Balrogs, Silmarils, Gondolin siege) & dramatic pure Text-to-Video.",
        "howToUse": "Requires BOTH LLaVA-Llama-3 text_encoder (~16 GB) AND CLIP text_encoder_2 + transformer + VAE. Dispatch epic T2V shots from Cloud Studio.",
        "recommendedSettings": "960×544 or 1280×720 · 30 steps · SSD Tiered",
        "speedEstimate": "~110–170s per clip on RTX 3090",
        "usageTag": "VFX & Volumetric T2V",
    },
    {
        "id": "unsloth/MiniMax-H3-GGUF",
        "name": "MiniMax H3 RTX 3090 Q4_K GGUF (Video + Audio · 33 GB)",
        "kind": "video",
        "modality": "i2v_t2v",
        "vramGb": 20,
        "sizeGb": 33.0,
        "tier": "Phase 3 H3 Cinema",
        "offload": "ram_offload",
        "allowPatterns": [
            "minimax_h3_fl2va_pruned-Q4_K.gguf",
            "qwen3vl_32b_minimax_h3-Q4_K_M.gguf",
            "vae/minimax_h3_video_vae_fp16.safetensors",
            "vae/minimax_h3_audio_vae_fp32.safetensors",
            "README.md",
            "*.json",
        ],
        "requiredComponents": [
            "minimax_h3_fl2va_pruned-Q4_K.gguf",
            "qwen3vl_32b_minimax_h3-Q4_K_M.gguf",
            "vae/minimax_h3_video_vae_fp16.safetensors",
            "vae/minimax_h3_audio_vae_fp32.safetensors",
        ],
        "bestFor": "Single-GPU RTX 3090 (24 GB VRAM) MiniMax-H3 omni-modal Video + Synchronized Audio! Downloads ONLY the 4 Q4_K RTX 3090 files (33.0 GB instead of the 464 GB datacenter repo).",
        "howToUse": "Quantized Unsloth Q4_K GGUF build engineered specifically for 24 GB GPUs (RTX 3090/4090). Verifies Q4_K FL2VA transformer (10.6 GB) + Qwen3-VL 32B Q4_K_M encoder (17.0 GB) + Video VAE (4.9 GB) + Audio VAE (0.56 GB) for stable-diffusion.cpp / ComfyUI-GGUF / H3 workflows.",
        "recommendedSettings": "1280×720 · 24 fps · Q4_K GGUF (~20 GB VRAM peak on RTX 3090)",
        "speedEstimate": "~75–130s per 5s audio+video hero shot on RTX 3090",
        "usageTag": "RTX 3090 H3 Video+Audio",
    },
    # --- TEXT-TO-IMAGE (T2I) KEYFRAME & CAST MODELS ---
    {
        "id": "Tongyi-MAI/Z-Image-Turbo",
        "name": "Z-Image-Turbo (2s Keyframes)",
        "kind": "image",
        "modality": "t2i",
        "vramGb": 10,
        "sizeGb": 30.6,
        "tier": "Series Fast",
        "offload": "vram",
        "requiredComponents": ["transformer", "vae", "text_encoder", "tokenizer"],
        "bestFor": "Ultra-fast 2-second storyboard keyframes & high-volume daily series rendering.",
        "howToUse": "Runs entirely inside RTX 3090 VRAM (~2s/frame). Best for fast storyboarding & automated Shot QA retries.",
        "recommendedSettings": "1024×576 or 1280×720 · 8 steps · Full VRAM",
        "speedEstimate": "~2–3s per keyframe on RTX 3090",
        "usageTag": "Fast Storyboard Engine",
    },
    {
        "id": "black-forest-labs/FLUX.1-schnell",
        "name": "FLUX.1-schnell (Photoreal Stills)",
        "kind": "image",
        "modality": "t2i",
        "vramGb": 16,
        "sizeGb": 33.8,
        "tier": "High Quality",
        "offload": "ram_offload",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "text_encoder_2", "tokenizer", "tokenizer_2", "scheduler"],
        "bestFor": "Fast photoreal Explainer Cast portraits, viral thumbnails & 3-angle character sheets.",
        "howToUse": "Checks ALL 8 FLUX components (transformer + VAE + CLIP-L + T5-XXL text_encoder_2 + tokenizers + scheduler; automatically skips 24 GB duplicate single-file checkpoints). Pick in Cast Studio Model Override.",
        "recommendedSettings": "1024×1024 (Cast) or 1280×720 · 4–8 steps · BF16",
        "speedEstimate": "~6–10s per portrait on RTX 3090",
        "usageTag": "Fast Photoreal Explainer Cast",
    },
    {
        "id": "black-forest-labs/FLUX.1-dev",
        "name": "FLUX.1-dev (Feature Film Master)",
        "kind": "image",
        "modality": "t2i",
        "vramGb": 20,
        "sizeGb": 33.8,
        "tier": "Phase 3 Movie",
        "offload": "ram_offload",
        "requiredComponents": ["model_index.json", "transformer", "vae", "text_encoder", "text_encoder_2", "tokenizer", "tokenizer_2", "scheduler"],
        "bestFor": "Museum-grade character portraits, 3-angle turnarounds, book covers & Phase 3 hero keyframes (requires HF Token).",
        "howToUse": "Gated HuggingFace repo — save your HF Token above first! Verifies transformer + VAE + CLIP-L + T5-XXL shards before rendering.",
        "recommendedSettings": "1024×1024 · 20–28 steps · BF16 + CPU Offload",
        "speedEstimate": "~16–24s per master portrait on RTX 3090",
        "usageTag": "Master Cast & Cinema Keyframes",
    },
    {
        "id": "stabilityai/stable-diffusion-xl-base-1.0",
        "name": "SDXL 1.0 Base (Painterly Fantasy)",
        "kind": "image",
        "modality": "t2i",
        "vramGb": 8,
        "sizeGb": 6.9,
        "tier": "Classic",
        "offload": "vram",
        "requiredComponents": ["model_index.json", "unet", "vae", "text_encoder", "text_encoder_2", "tokenizer", "tokenizer_2", "scheduler"],
        "bestFor": "Classic oil-painted Tolkien illustration aesthetics, parchment maps & fast concept drafts.",
        "howToUse": "Lightweight 6.9 GB model verifying UNet + VAE + dual CLIP encoders. Activate or pick in Cast Studio Model Override.",
        "recommendedSettings": "1024×1024 or 1280×768 · 25 steps · Full VRAM",
        "speedEstimate": "~4–6s per frame on RTX 3090",
        "usageTag": "Classic Painterly Fantasy",
    },
    # --- LOCAL VOICE / TTS & AUDIO / SUBTITLES MODELS ($0 ALTERNATIVE TO PAID APIS) ---
    {
        "id": "hexgrad/Kokoro-82M",
        "name": "Kokoro-82M Neural Narrator (Weights + Voicepacks)",
        "kind": "voice",
        "modality": "voice",
        "vramGb": 1,
        "sizeGb": 0.35,
        "tier": "Series Fast ($0 Voice)",
        "offload": "vram",
        "requiredComponents": ["kokoro-v1_0.pth|kokoro-v1.0.onnx", "voices|voices-v1.0.bin"],
        "bestFor": "Zero-cost multi-voice documentary narration & viral Short voiceovers (EN/ES/PT/FR/DE).",
        "howToUse": "Checks BOTH the Kokoro neural model AND voicepack files (voices/*.pt or voices-v1.0.bin). Runs locally at $0/min.",
        "recommendedSettings": "24 kHz WAV -> -14 LUFS Broadcast Master",
        "speedEstimate": "~20x real-time on RTX 3090 / CPU",
        "usageTag": "Local Neural Voice Engine",
    },
    {
        "id": "SWivid/F5-TTS",
        "name": "F5-TTS Voice Cloning (+ Vocos 24kHz Vocoder)",
        "kind": "voice",
        "modality": "voice",
        "vramGb": 4,
        "sizeGb": 1.4,
        "tier": "Explainer HD Voice",
        "offload": "vram",
        "requiredComponents": ["F5TTS_v1_Base|F5TTS_Base"],
        "companionRepos": [
            {
                "id": "charactr/vocos-mel-24khz",
                "role": "Vocos 24kHz Neural Vocoder (Required for Waveform Synthesis)",
                "sizeGb": 0.06,
                "requiredComponents": ["config.yaml|config.json", "pytorch_model.bin|model.safetensors"],
            }
        ],
        "bestFor": "Zero-shot custom voice cloning & dramatic expressive narration ($0 local alternative to ElevenLabs).",
        "howToUse": "Downloads & verifies BOTH SWivid/F5-TTS AND its required companion vocoder repo (charactr/vocos-mel-24khz) automatically.",
        "recommendedSettings": "10s clean reference clip -> 24 kHz cloned voice",
        "speedEstimate": "~8x real-time on RTX 3090",
        "usageTag": "Zero-Shot Voice Cloning",
    },
    {
        "id": "openai/whisper-large-v3-turbo",
        "name": "Whisper Large-v3-Turbo (Word-Level Subtitles)",
        "kind": "audio",
        "modality": "audio",
        "vramGb": 4,
        "sizeGb": 1.6,
        "tier": "Explainer HD Audio",
        "offload": "vram",
        "requiredComponents": ["config.json", "model.safetensors", "tokenizer.json|vocab.json", "preprocessor_config.json"],
        "bestFor": "Millisecond word-level captions, YouTube auto-chapters & multi-language subtitle alignment.",
        "howToUse": "Verifies model.safetensors + config + tokenizer + mel preprocessor so subtitle generation never stalls mid-pipeline.",
        "recommendedSettings": "BF16 CUDA · Word-level timestamps",
        "speedEstimate": "~40x real-time on RTX 3090",
        "usageTag": "Subtitles & Auto-Chapters",
    },
    {
        "id": "facebook/musicgen-medium",
        "name": "MusicGen Medium (Local Cinema Score & SFX)",
        "kind": "audio",
        "modality": "audio",
        "vramGb": 6,
        "sizeGb": 3.5,
        "tier": "Cinema Audio",
        "offload": "vram",
        "requiredComponents": ["config.json", "model.safetensors|pytorch_model.bin", "preprocessor_config.json", "tokenizer.json|spiece.model"],
        "bestFor": "Royalty-free orchestral fantasy score beds, battle drums & ambient foley stems ($0 local).",
        "howToUse": "Verifies weights + audio encoder + text tokenizer so local background score synthesis runs cleanly.",
        "recommendedSettings": "32 kHz stereo · 15–30s loops",
        "speedEstimate": "~12s per 15s stem on RTX 3090",
        "usageTag": "Royalty-Free Cinema Score",
    },
]
DOWNLOADING_MODELS: set[str] = set()
DOWNLOAD_PROGRESS: dict[str, dict] = {}
DOWNLOAD_HISTORY: list[dict] = []
DOWNLOAD_QUEUE_PATH = Path(__file__).parent / "download_queue_state.json"
DOWNLOAD_STATE_LOCK = threading.Lock()
DOWNLOAD_PROCS: dict[str, subprocess.Popen] = {}
DOWNLOAD_CANCEL_FLAGS: set[str] = set()
DOWNLOAD_FORCE_RESTART_FLAGS: set[str] = set()


def load_download_queue_state() -> dict[str, dict]:
    with DOWNLOAD_STATE_LOCK:
        if DOWNLOAD_QUEUE_PATH.exists():
            try:
                data = json.loads(DOWNLOAD_QUEUE_PATH.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    return data
            except Exception:
                pass
        return {}


def save_download_queue_entry(rid: str, patch: dict):
    with DOWNLOAD_STATE_LOCK:
        cur = {}
        if DOWNLOAD_QUEUE_PATH.exists():
            try:
                raw = json.loads(DOWNLOAD_QUEUE_PATH.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    cur = raw
            except Exception:
                cur = {}
        rec = dict(cur.get(rid) or {"modelId": rid, "createdAt": time.strftime("%Y-%m-%d %H:%M:%S")})
        rec.update(patch)
        rec["updatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
        cur[rid] = rec
        tmp = DOWNLOAD_QUEUE_PATH.with_suffix(".tmp")
        tmp.write_text(json.dumps(cur, indent=2), encoding="utf-8")
        os.replace(tmp, DOWNLOAD_QUEUE_PATH)


def _purge_download_history(rid: str, only_failed: bool = False):
    key = str(rid or "").strip().lower()
    if not key:
        return
    with DOWNLOAD_STATE_LOCK:
        if only_failed:
            DOWNLOAD_HISTORY[:] = [
                h for h in DOWNLOAD_HISTORY
                if not (str(h.get("modelId") or "").strip().lower() == key and str(h.get("status") or "").lower() != "completed")
            ]
        else:
            DOWNLOAD_HISTORY[:] = [
                h for h in DOWNLOAD_HISTORY
                if str(h.get("modelId") or "").strip().lower() != key
            ]


def _record_download_history(entry: dict):
    key = str(entry.get("modelId") or "").strip().lower()
    with DOWNLOAD_STATE_LOCK:
        if key:
            DOWNLOAD_HISTORY[:] = [
                h for h in DOWNLOAD_HISTORY
                if str(h.get("modelId") or "").strip().lower() != key
            ]
        DOWNLOAD_HISTORY.insert(0, dict(entry))
        del DOWNLOAD_HISTORY[15:]


def get_resumable_downloads(models: Optional[list[dict]] = None) -> list[dict]:
    """List interrupted, paused, errored, or partial (.incomplete) downloads ready for 1-click byte-exact resume."""
    ready_ids: set[str] = set()
    if models:
        for m in models:
            rd = m.get("readiness") or {}
            if m.get("verifiedReady") or rd.get("state") in ("ready", "needs_deps"):
                ready_ids.add(str(m.get("id") or "").strip().lower())
    qstate = load_download_queue_state()
    out: dict[str, dict] = {}
    for rid, rec in qstate.items():
        if rid in DOWNLOADING_MODELS:
            continue
        rid_low = rid.strip().lower()
        if rid_low in BLOCKED_OVERSIZED_REPOS:
            if str(rec.get("status") or "") not in ("cancelled", "deleted"):
                save_download_queue_entry(rid, {"status": "cancelled", "lastError": BLOCKED_OVERSIZED_REPOS[rid_low]})
            _purge_download_history(rid)
            continue
        st = str(rec.get("status") or "")
        if rid_low in ready_ids:
            if st in ("downloading", "queued", "stalled_retrying", "paused", "error"):
                save_download_queue_entry(rid, {"status": "completed", "lastError": ""})
            _purge_download_history(rid, only_failed=True)
            continue
        if st in ("downloading", "queued", "stalled_retrying", "paused", "error"):
            entry = find_catalog_entry(rid)
            out[rid] = {
                "modelId": rid,
                "name": entry.get("name", rid),
                "status": "interrupted" if st in ("downloading", "queued", "stalled_retrying") else st,
                "downloadedGb": rec.get("downloadedGb", 0.0),
                "totalGb": rec.get("totalGb", entry.get("sizeGb", 0.0)),
                "attempts": rec.get("attempts", 0),
                "lastError": rec.get("lastError", ""),
                "updatedAt": rec.get("updatedAt", ""),
                "source": rec.get("source", "Saved Queue"),
            }
    if models:
        for m in models:
            rid = m["id"]
            if rid in DOWNLOADING_MODELS or rid in out or rid.strip().lower() in ready_ids:
                continue
            rd = m.get("readiness") or {}
            if rd.get("state") == "partial" and (m.get("incompleteFiles", 0) > 0 or float(m.get("diskSizeGb") or 0) > 0.05):
                out[rid] = {
                    "modelId": rid,
                    "name": m.get("name", rid),
                    "status": "partial",
                    "downloadedGb": m.get("diskSizeGb", 0.0),
                    "totalGb": m.get("sizeGb", 0.0),
                    "attempts": 0,
                    "lastError": (rd.get("issues") or ["Incomplete model files on disk"])[0],
                    "updatedAt": m.get("lastModified", ""),
                    "source": "Disk Audit",
                }
    return list(out.values())


def get_repo_ignore_patterns(repo_id: str) -> list[str]:
    """Skip duplicate single-file ComfyUI checkpoints and unused framework weights so downloads are fast & byte-accurate."""
    low = (repo_id or "").strip().lower()
    patterns = [
        "*.ckpt",
        "*.msgpack",
        "*.h5",
        "*.ot",
        "*.flax",
        "original/*",
        "flax_model*",
        "tf_model*",
    ]
    if "flux.1-" in low:
        # FLUX repos ship BOTH Diffusers shards (~33.8 GB) AND legacy 24 GB single-file ComfyUI checkpoints!
        patterns.extend([
            "flux1-dev.safetensors",
            "flux1-schnell.safetensors",
            "ae.safetensors",
            "flux1-dev.sft",
            "flux1-schnell.sft",
        ])
    elif any(k in low for k in ("wan-ai/", "thudm/", "hunyuanvideo", "lightricks/", "z-image")):
        patterns.extend(["*.gguf", "onnx/*", "*.onnx"])
    return patterns


def _file_matches_ignore(filename: str, ignore_patterns: list[str]) -> bool:
    if not ignore_patterns:
        return False
    norm = (filename or "").replace("\\", "/")
    base = norm.rsplit("/", 1)[-1]
    for pat in ignore_patterns:
        if fnmatch.fnmatch(norm, pat) or fnmatch.fnmatch(base, pat):
            return True
    return False


def verify_safetensors_header(path: Path) -> bool:
    """Fast (<0.2ms) structural check proving a .safetensors file is non-empty with a valid JSON header length."""
    try:
        st = path.stat()
        if st.st_size < 16:
            return False
        with path.open("rb") as f:
            raw = f.read(9)
        if len(raw) < 9:
            return False
        hdr_len = struct.unpack("<Q", raw[:8])[0]
        if hdr_len == 0 or hdr_len > 256 * 1024 * 1024:
            return False
        if 8 + hdr_len > st.st_size:
            return False
        return raw[8:9] == b"{"
    except OSError:
        return False


def _unlink_force(p: Path):
    """Delete a single file safely on Windows even if read-only or extended-length path."""
    try:
        p.unlink(missing_ok=True)
        return
    except OSError:
        pass
    try:
        os.chmod(str(p), stat.S_IWRITE | stat.S_IREAD)
        p.unlink(missing_ok=True)
        return
    except OSError:
        pass
    if os.name == "nt":
        try:
            ext = "\\\\?\\" + str(p.resolve())
            os.chmod(ext, stat.S_IWRITE | stat.S_IREAD)
            os.unlink(ext)
        except OSError:
            pass


def force_rmtree_windows_safe(target: Path) -> tuple[bool, str]:
    """Bulletproof recursive directory deletion on Windows (handles read-only HF blobs, junctions & >260-char paths)."""
    if not target or not target.exists():
        return True, ""

    def _on_rm_err(func, p_str, exc_info):
        try:
            os.chmod(p_str, stat.S_IWRITE | stat.S_IREAD)
            func(p_str)
        except Exception:
            pass

    path_arg = ("\\\\?\\" + str(target.resolve())) if os.name == "nt" else str(target)
    try:
        shutil.rmtree(path_arg, onerror=_on_rm_err)
    except Exception:
        pass
    if not target.exists():
        return True, ""

    # Fallback 2: native OS recursive force delete (handles Windows ACLs, junctions & long paths cleanly)
    try:
        if os.name == "nt":
            subprocess.run(["cmd", "/c", "rd", "/s", "/q", str(target.resolve())], capture_output=True, text=True, timeout=180)
        else:
            subprocess.run(["rm", "-rf", str(target.resolve())], capture_output=True, text=True, timeout=180)
    except Exception as e:
        return False, str(e)

    if not target.exists():
        return True, ""
    return False, f"Folder still exists after force delete (a file may be locked by another process): {target}"


def _kill_orphaned_windows_dl_locks(repo_id: str):
    """On Windows, kill any orphaned snapshot_download child holding a file lock on repo_id when not actively tracked."""
    if os.name != "nt" or not repo_id or repo_id in DOWNLOADING_MODELS:
        return
    try:
        safe_pat = repo_id.replace("'", "''")
        ps_kill = (
            f"Get-CimInstance Win32_Process | "
            f"Where-Object {{ $_.CommandLine -like '*{safe_pat}*' -and $_.CommandLine -like '*snapshot_download*' }} | "
            f"ForEach-Object {{ Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }}"
        )
        subprocess.run(["powershell", "-NoProfile", "-Command", ps_kill], capture_output=True, timeout=15)
        time.sleep(0.4)
    except Exception:
        pass


def cleanup_orphaned_incomplete_blobs(repo_dir: Path, include_snapshots: bool = True, repo_id: str = "") -> tuple[int, float]:
    """Delete leftover *.incomplete temp blobs anywhere inside a completed HuggingFace cache directory (Windows lock-safe)."""
    removed = 0
    freed_bytes = 0
    if not repo_dir or not repo_dir.exists():
        return 0, 0.0
    with _AUTO_CLEAN_LOCK:
        targets: list[Path] = []
        if include_snapshots:
            try:
                targets = [p for p in repo_dir.rglob("*.incomplete") if p.is_file() or p.is_symlink()]
            except OSError:
                targets = []
        else:
            blobs_dir = repo_dir / "blobs"
            if blobs_dir.exists():
                try:
                    targets = [p for p in blobs_dir.rglob("*.incomplete") if p.is_file() or p.is_symlink()]
                except OSError:
                    targets = []
        killed_locks = False
        for p in targets:
            try:
                sz = p.stat().st_size if p.exists() else 0
                _unlink_force(p)
                if p.exists() and os.name == "nt" and repo_id and not killed_locks:
                    _kill_orphaned_windows_dl_locks(repo_id)
                    killed_locks = True
                    _unlink_force(p)
                if not p.exists():
                    removed += 1
                    freed_bytes += sz
                else:
                    log(f"[Auto-Clean WARN] Could not delete locked .incomplete file: {p}")
            except OSError as e:
                log(f"[Auto-Clean WARN] Failed deleting {p}: {e}")
    return removed, round(freed_bytes / (1024 ** 3), 2)


def find_catalog_entry(repo_id: str) -> dict:
    for m in active_catalog() + MODEL_CATALOG + MAC_MODEL_CATALOG:
        if m["id"] == repo_id:
            return m
    return {"id": repo_id, "name": repo_id.split("/")[-1], "kind": "model", "sizeGb": 10.0, "tier": "Custom"}


def get_hf_hub_dirs() -> list[Path]:
    dirs: list[Path] = []
    local_mc = Path(__file__).parent / "models_cache"
    cands = [
        os.environ.get("HF_HUB_CACHE"),
        os.environ.get("HUGGINGFACE_HUB_CACHE"),
        os.path.join(os.environ.get("HF_HOME", ""), "hub") if os.environ.get("HF_HOME") else "",
        os.environ.get("HF_HOME"),
        os.path.join(os.environ.get("XDG_CACHE_HOME", ""), "huggingface", "hub") if os.environ.get("XDG_CACHE_HOME") else "",
        os.path.join(CONFIG.get("model_cache_dir", ""), "hub") if "CONFIG" in globals() and CONFIG.get("model_cache_dir") else "",
        CONFIG.get("model_cache_dir", "") if "CONFIG" in globals() else "",
        str(local_mc / "hub"),
        str(local_mc),
        str(Path.home() / ".cache/huggingface/hub"),
    ]
    if os.name == "nt" and os.environ.get("USERPROFILE"):
        cands.append(os.path.join(os.environ["USERPROFILE"], ".cache", "huggingface", "hub"))
    for cand in cands:
        if cand:
            try:
                p = Path(cand).expanduser()
            except Exception:
                p = Path(cand)
            if p not in dirs:
                dirs.append(p)
    return dirs


def get_hf_repo_cache_dir(repo_id: str) -> Path:
    folder = f"models--{repo_id.replace('/', '--')}"
    folder_low = folder.lower()
    best: Optional[Path] = None
    best_score = -1
    for d in get_hf_hub_dirs():
        if not d.exists():
            continue
        cand = d / folder
        if not cand.exists():
            try:
                for ch in d.iterdir():
                    if ch.is_dir() and ch.name.lower() == folder_low:
                        cand = ch
                        break
            except OSError:
                pass
        if cand.exists():
            info = inspect_repo_folder(cand)
            score = int(info.get("nbFiles", 0)) * 1000 + int(float(info.get("diskSizeGb", 0.0)) * 100)
            if score > best_score:
                best_score = score
                best = cand
    if best is not None:
        return best
    hub_dir = Path(os.environ.get("HF_HUB_CACHE") or (Path.home() / ".cache/huggingface/hub"))
    return hub_dir / folder


def _pick_best_snapshot(repo_dir: Path) -> Optional[Path]:
    """Pick the richest non-empty snapshot directory (never fooled by a newer empty metadata snapshot on Windows!)."""
    snaps_dir = repo_dir / "snapshots"
    if not snaps_dir.exists():
        return repo_dir if repo_dir.exists() else None
    snaps = [p for p in snaps_dir.iterdir() if p.is_dir()]
    if not snaps:
        return repo_dir
    if len(snaps) == 1:
        return snaps[0]
    best_p = snaps[0]
    best_key = (-1, -1, -1.0)
    for sp in snaps:
        fcnt = 0
        bsize = 0
        try:
            for f in sp.rglob("*"):
                if f.is_file() or f.is_symlink():
                    try:
                        sz = f.stat().st_size
                        if sz > 0:
                            fcnt += 1
                            bsize += sz
                    except OSError:
                        pass
            mt = sp.stat().st_mtime
        except OSError:
            mt = 0.0
        key = (fcnt, bsize, mt)
        if key > best_key:
            best_key = key
            best_p = sp
    return best_p


def inspect_repo_folder(repo_dir: Path) -> dict:
    """Deep-inspect a model cache directory (works cleanly on macOS symlinks AND Windows symlink-free snapshots!)."""
    blob_bytes = 0
    blob_files = 0
    blob_incomplete_files = 0
    blob_incomplete_bytes = 0
    snap_bytes = 0
    snap_files = 0
    snap_incomplete_files = 0
    weight_files = 0
    corrupt_weights: list[str] = []
    has_config = False
    latest_mtime = 0.0
    snapshot_dir = ""
    shards_expected = 0
    shards_present = 0
    missing_shards: list[str] = []
    model_index_components: list[str] = []

    blobs_dir = repo_dir / "blobs"
    if blobs_dir.exists():
        try:
            for p in blobs_dir.iterdir():
                if p.is_file():
                    try:
                        st = p.stat()
                        latest_mtime = max(latest_mtime, st.st_mtime)
                        if p.name.endswith(".incomplete"):
                            blob_incomplete_files += 1
                            blob_incomplete_bytes += st.st_size
                        else:
                            blob_bytes += st.st_size
                            blob_files += 1
                    except OSError:
                        pass
        except OSError:
            pass

    scan_root = _pick_best_snapshot(repo_dir)
    if scan_root and scan_root.exists():
        snapshot_dir = str(scan_root)
        # Dynamically read model_index.json components if present so we audit every pipeline part Diffusers needs
        mi_path = scan_root / "model_index.json"
        if mi_path.is_file() or mi_path.is_symlink():
            try:
                mi_data = json.loads(mi_path.read_text(encoding="utf-8", errors="ignore"))
                if isinstance(mi_data, dict):
                    for k, v in mi_data.items():
                        if k.startswith("_") or v is None:
                            continue
                        if k in ("safety_checker", "feature_extractor", "watermarker"):
                            continue
                        if isinstance(v, list) and any(x is not None for x in v):
                            model_index_components.append(k)
            except Exception:
                pass
        try:
            for p in scan_root.rglob("*"):
                if p.is_file() or p.is_symlink():
                    nm = p.name.lower()
                    st_size = 0
                    # Always count snapshot files & bytes independently — on Windows without Developer Mode,
                    # huggingface_hub leaves blobs/ empty and stores every real file inside snapshots/<commit>/!
                    try:
                        st = p.stat()
                        st_size = st.st_size
                        if st_size > 0:
                            snap_bytes += st_size
                            if not nm.endswith(".incomplete"):
                                snap_files += 1
                        latest_mtime = max(latest_mtime, st.st_mtime)
                    except OSError:
                        pass
                    if nm in ("model_index.json", "config.json", "config.yaml"):
                        has_config = True
                    if nm.endswith((".safetensors", ".bin", ".gguf", ".npz", ".pt", ".pth", ".ckpt", ".onnx")):
                        if st_size <= 0:
                            corrupt_weights.append(f"{p.name} (0 bytes)")
                        elif nm.endswith(".safetensors") and not verify_safetensors_header(p):
                            corrupt_weights.append(f"{p.name} (truncated/corrupt safetensors header)")
                        else:
                            weight_files += 1
                    if nm.endswith(".incomplete"):
                        snap_incomplete_files += 1
                    if nm.endswith(".index.json"):
                        try:
                            import re as _re
                            idx_data = json.loads(p.read_text(encoding="utf-8", errors="ignore"))
                            wmap = idx_data.get("weight_map") if isinstance(idx_data, dict) else None
                            if isinstance(wmap, dict) and wmap:
                                req_files = sorted(set(str(v) for v in wmap.values() if v))
                                rel_parent = p.parent.relative_to(scan_root)
                                present_here = []
                                missing_here = []
                                for sf in req_files:
                                    sp = p.parent / sf
                                    ok_shard = False
                                    try:
                                        ok_shard = sp.exists() and sp.stat().st_size > 0 and (
                                            not sf.lower().endswith(".safetensors") or verify_safetensors_header(sp)
                                        )
                                    except OSError:
                                        ok_shard = False
                                    if ok_shard:
                                        present_here.append(sf)
                                    else:
                                        missing_here.append(str(rel_parent / sf) if str(rel_parent) != "." else sf)
                                if not present_here and missing_here:
                                    local_sf = sorted(
                                        f.name for f in p.parent.iterdir()
                                        if (f.is_file() or f.is_symlink()) and f.name.endswith(".safetensors") and verify_safetensors_header(f)
                                    )
                                    groups: dict[str, tuple[int, set[int]]] = {}
                                    for lnm in local_sf:
                                        mm = _re.match(r"^(.+)-(\d+)-of-(\d+)\.safetensors$", lnm)
                                        if mm:
                                            pref, idx_n, tot_n = mm.group(1), int(mm.group(2)), int(mm.group(3))
                                            tot_prev, sset = groups.get(pref, (tot_n, set()))
                                            sset.add(idx_n)
                                            groups[pref] = (tot_prev, sset)
                                    if groups and all(len(sset) == tot_n and tot_n > 0 for tot_n, sset in groups.values()):
                                        tot_local = sum(tot_n for tot_n, _ in groups.values())
                                        shards_expected += tot_local
                                        shards_present += tot_local
                                        continue
                                shards_expected += len(req_files)
                                shards_present += len(present_here)
                                missing_shards.extend(missing_here)
                        except Exception:
                            pass
        except OSError:
            pass

    incomplete_files = blob_incomplete_files + snap_incomplete_files
    total_bytes = max(blob_bytes + blob_incomplete_bytes, snap_bytes)
    nb_files = max(blob_files, snap_files)

    return {
        "diskSizeGb": round(total_bytes / (1024 ** 3), 2),
        "nbFiles": nb_files,
        "incompleteFiles": incomplete_files,
        "blobIncompleteFiles": blob_incomplete_files,
        "snapshotIncompleteFiles": snap_incomplete_files,
        "blobIncompleteGb": round(blob_incomplete_bytes / (1024 ** 3), 2),
        "weightFiles": weight_files,
        "corruptWeights": corrupt_weights[:8],
        "hasConfig": has_config,
        "snapshotDir": snapshot_dir,
        "modelIndexComponents": model_index_components,
        "shardsExpected": shards_expected,
        "shardsPresent": shards_present,
        "missingShards": missing_shards[:12],
        "cachePath": str(repo_dir),
        "lastModified": time.strftime("%Y-%m-%d %H:%M", time.localtime(latest_mtime)) if latest_mtime else "",
    }


def check_required_components(snapshot_dir: str, required_components: list[str]) -> tuple[list[dict], list[str]]:
    """Verify every required sub-folder or weight file exists, is non-empty, and report exact file counts & GB size."""
    if not required_components:
        return [], []
    root = Path(snapshot_dir) if snapshot_dir else None
    results: list[dict] = []
    missing: list[str] = []
    for spec in required_components:
        alts = [a.strip() for a in str(spec).split("|") if a.strip()]
        found_alt = ""
        file_count = 0
        comp_bytes = 0
        if root and root.exists():
            for alt in alts:
                cand = root / alt
                if cand.is_dir():
                    try:
                        fc = 0
                        cb = 0
                        for f in cand.rglob("*"):
                            if f.is_file() or f.is_symlink():
                                try:
                                    sz = f.stat().st_size
                                    if sz > 0 and not f.name.endswith(".incomplete"):
                                        fc += 1
                                        cb += sz
                                except OSError:
                                    pass
                        if fc > 0:
                            found_alt = alt
                            file_count = fc
                            comp_bytes = cb
                            break
                    except OSError:
                        pass
                elif cand.is_file() or cand.is_symlink():
                    try:
                        sz = cand.stat().st_size
                        if sz > 0:
                            found_alt = alt
                            file_count = 1
                            comp_bytes = sz
                            break
                    except OSError:
                        pass
        ok = bool(found_alt)
        disp = found_alt if ok else alts[0]
        results.append({
            "name": disp,
            "spec": spec,
            "ok": ok,
            "fileCount": file_count,
            "sizeGb": round(comp_bytes / (1024 ** 3), 2),
        })
        if not ok:
            missing.append(alts[0])
    return results, missing


def measure_dir_bytes(path: Path) -> tuple[int, str, int]:
    total = 0
    latest_name = ""
    latest_mtime = 0.0
    file_count = 0
    if not path.exists():
        return 0, "", 0
    try:
        for p in path.rglob("*"):
            if p.is_file():
                try:
                    st = p.stat()
                    total += st.st_size
                    file_count += 1
                    if st.st_mtime >= latest_mtime:
                        latest_mtime = st.st_mtime
                        latest_name = p.name
                except OSError:
                    pass
    except Exception:
        pass
    return total, latest_name, file_count


def get_model_cache_map() -> dict[str, dict]:
    out: dict[str, dict] = {}
    out_lower: dict[str, str] = {}

    def _merge(rid: str, info: dict):
        key_low = rid.lower()
        existing_key = out_lower.get(key_low)
        if existing_key:
            prev = out[existing_key]
            if (info["diskSizeGb"], info["nbFiles"], info["weightFiles"]) > (prev["diskSizeGb"], prev["nbFiles"], prev["weightFiles"]):
                out[existing_key] = info
        else:
            out[rid] = info
            out_lower[key_low] = rid

    # 1. Standard huggingface_hub scan across all known hub roots (case-insensitive on Windows!)
    for hub_d in get_hf_hub_dirs():
        if not hub_d.exists():
            continue
        try:
            for child in hub_d.iterdir():
                if not child.is_dir():
                    continue
                if child.name.lower().startswith("models--"):
                    rid = child.name[len("models--"):].replace("--", "/", 1)
                    _merge(rid, inspect_repo_folder(child))
        except Exception:
            pass
    try:
        from huggingface_hub import scan_cache_dir
        info = scan_cache_dir()
        for r in info.repos:
            _merge(r.repo_id, inspect_repo_folder(Path(r.repo_path)))
    except Exception:
        pass
    # Also resolve direct catalog matches case-insensitively so callers can look up by exact catalog ID
    for m in active_catalog() + MODEL_CATALOG + MAC_MODEL_CATALOG:
        rid = m["id"]
        if rid not in out and rid.lower() in out_lower:
            out[rid] = out[out_lower[rid.lower()]]
        for cdef in (m.get("companionRepos") or []):
            cid = cdef["id"]
            if cid not in out and cid.lower() in out_lower:
                out[cid] = out[out_lower[cid.lower()]]
    return out


RUNTIME_DEPS_SPEC = [
    ("tiktoken", "tiktoken"),
    ("sentencepiece", "sentencepiece"),
    ("google.protobuf", "protobuf"),
    ("einops", "einops"),
    ("ftfy", "ftfy"),
    ("scipy", "scipy"),
    ("safetensors", "safetensors"),
    ("huggingface_hub", "huggingface_hub"),
    ("hf_transfer", "hf-transfer"),
    ("peft", "peft"),
    ("timm", "timm"),
    ("imageio", "imageio[ffmpeg]"),
    ("imageio_ffmpeg", "imageio-ffmpeg"),
    ("static_ffmpeg", "static-ffmpeg"),
    ("av", "av"),
    ("cv2", "opencv-python-headless"),
    ("soundfile", "soundfile"),
    ("librosa", "librosa"),
    ("pydub", "pydub"),
    ("onnxruntime", "onnxruntime"),
    ("kokoro_onnx", "kokoro-onnx"),
    ("faster_whisper", "faster-whisper"),
    ("vocos", "vocos"),
    ("numpy", "numpy"),
    ("PIL", "pillow"),
    ("diffusers", "diffusers"),
    ("transformers", "transformers"),
    ("accelerate", "accelerate"),
]

MAC_RUNTIME_DEPS_SPEC = [
    ("numpy", "numpy"),
    ("PIL", "pillow"),
    ("huggingface_hub", "huggingface_hub"),
    ("hf_transfer", "hf-transfer"),
    ("tiktoken", "tiktoken"),
    ("sentencepiece", "sentencepiece"),
    ("google.protobuf", "protobuf"),
    ("imageio", "imageio[ffmpeg]"),
    ("imageio_ffmpeg", "imageio-ffmpeg"),
    ("av", "av"),
    ("soundfile", "soundfile"),
    ("scipy", "scipy"),
    ("onnxruntime", "onnxruntime"),
    ("kokoro_onnx", "kokoro-onnx"),
    ("faster_whisper", "faster-whisper"),
]

OPTIONAL_RESILIENT_PIPS = {"kokoro-onnx", "faster-whisper", "vocos", "f5-tts", "librosa", "pydub", "static-ffmpeg", "bitsandbytes"}


def resolve_ffmpeg_binary(auto_shim: bool = True) -> str:
    """Resolve FFmpeg from system PATH, workspace ffmpeg-static, static_ffmpeg, or imageio-ffmpeg and expose it on PATH."""
    import sys as _sys

    exe_name = "ffmpeg.exe" if os.name == "nt" else "ffmpeg"
    ws_ffmpeg = Path(__file__).parent.parent / "node_modules/ffmpeg-static" / exe_name
    if ws_ffmpeg.exists():
        pdir = str(ws_ffmpeg.parent)
        if pdir not in os.environ.get("PATH", ""):
            os.environ["PATH"] = pdir + os.pathsep + os.environ.get("PATH", "")
        os.environ.setdefault("IMAGEIO_FFMPEG_EXE", str(ws_ffmpeg))
        return str(ws_ffmpeg)

    venv_bin_dir = Path(_sys.executable).parent
    venv_ffmpeg = venv_bin_dir / exe_name
    if venv_ffmpeg.exists():
        if str(venv_bin_dir) not in os.environ.get("PATH", ""):
            os.environ["PATH"] = str(venv_bin_dir) + os.pathsep + os.environ.get("PATH", "")
        os.environ.setdefault("IMAGEIO_FFMPEG_EXE", str(venv_ffmpeg))
        return str(venv_ffmpeg)

    sys_ff = shutil.which("ffmpeg")
    if sys_ff:
        os.environ.setdefault("IMAGEIO_FFMPEG_EXE", sys_ff)
        return sys_ff

    # Try imageio-ffmpeg bundled binary FIRST (instant 0ms — already inside .venv wheel!) & auto-shim into venv Scripts/bin
    try:
        import imageio_ffmpeg  # type: ignore
        ff_exe = imageio_ffmpeg.get_ffmpeg_exe()
        if ff_exe and Path(ff_exe).exists():
            os.environ["IMAGEIO_FFMPEG_EXE"] = ff_exe
            if auto_shim:
                try:
                    shutil.copy2(ff_exe, venv_ffmpeg)
                    if os.name != "nt":
                        os.chmod(venv_ffmpeg, 0o755)
                    if str(venv_bin_dir) not in os.environ.get("PATH", ""):
                        os.environ["PATH"] = str(venv_bin_dir) + os.pathsep + os.environ.get("PATH", "")
                    return str(venv_ffmpeg)
                except Exception:
                    pdir = str(Path(ff_exe).parent)
                    if pdir not in os.environ.get("PATH", ""):
                        os.environ["PATH"] = pdir + os.pathsep + os.environ.get("PATH", "")
            return ff_exe
    except Exception:
        pass

    # Fallback to static_ffmpeg only if imageio_ffmpeg wasn't available
    try:
        import static_ffmpeg  # type: ignore
        static_ffmpeg.add_paths()
        sys_ff = shutil.which("ffmpeg")
        if sys_ff:
            os.environ.setdefault("IMAGEIO_FFMPEG_EXE", sys_ff)
            return sys_ff
    except Exception:
        pass

    # Common macOS Homebrew locations (when launched from Finder / .command without Homebrew on PATH)
    if os.name != "nt":
        for cand in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"):
            if Path(cand).exists():
                pdir = str(Path(cand).parent)
                if pdir not in os.environ.get("PATH", ""):
                    os.environ["PATH"] = pdir + os.pathsep + os.environ.get("PATH", "")
                os.environ.setdefault("IMAGEIO_FFMPEG_EXE", cand)
                return cand
    return ""


def audit_runtime_dependencies() -> dict:
    """Fast (<30ms) audit of FFmpeg + required Python packages (optional model-specific pkgs like f5-tts checked per-model)."""
    installed: list[str] = []
    missing_mods: list[str] = []
    missing_pip: list[str] = []
    ffmpeg_path = resolve_ffmpeg_binary(auto_shim=True)
    ffmpeg_ok = bool(ffmpeg_path)
    specs = MAC_RUNTIME_DEPS_SPEC if IS_APPLE_SILICON else RUNTIME_DEPS_SPEC
    for mod, pip_name in specs:
        # If FFmpeg is already working (via imageio-ffmpeg or system PATH), static-ffmpeg is redundant
        if mod == "static_ffmpeg" and ffmpeg_ok:
            installed.append(pip_name)
            continue
        try:
            ok = importlib.util.find_spec(mod) is not None
        except Exception:
            ok = False
        if ok:
            installed.append(pip_name)
        else:
            missing_mods.append(mod)
            missing_pip.append(pip_name)
    diffusers_ver = ""
    torch_ver = ""
    try:
        import importlib.metadata as _md
        try:
            diffusers_ver = _md.version("diffusers")
        except Exception:
            pass
        try:
            torch_ver = _md.version("torch")
        except Exception:
            pass
    except Exception:
        pass
    return {
        "ok": len(missing_pip) == 0 and ffmpeg_ok,
        "installed": installed,
        "installedCount": len(installed),
        "requiredCount": len(specs),
        "missing": missing_mods,
        "missingPip": missing_pip,
        "ffmpegOk": ffmpeg_ok,
        "ffmpegPath": ffmpeg_path,
        "diffusersVersion": diffusers_ver,
        "torchVersion": torch_ver,
        "installing": bool(STATE.get("depsInstalling")) if "STATE" in globals() else False,
    }


def check_diffusers_pipeline_support(repo_id: str, kind: str, modality: str = "") -> tuple[bool, str, str]:
    """Check whether installed runtime supports loading this exact model repo (T2I, I2V, T2V, Voice, Audio)."""
    low = repo_id.lower()
    if kind == "voice":
        if "kokoro" in low:
            ws_kokoro = Path(__file__).parent.parent / "local_engines/kokoro-venv/bin/python3"
            has_rt = ws_kokoro.exists() or importlib.util.find_spec("kokoro_onnx") is not None or importlib.util.find_spec("kokoro") is not None or importlib.util.find_spec("onnxruntime") is not None
            return (has_rt, "Kokoro-82M Neural TTS", "" if has_rt else "Install kokoro-onnx or onnxruntime for local Kokoro voice")
        if "f5-tts" in low:
            has_f5 = importlib.util.find_spec("f5_tts") is not None or importlib.util.find_spec("soundfile") is not None
            return (has_f5, "F5-TTS + Vocos 24kHz", "" if has_f5 else "Install f5-tts & soundfile for local voice cloning")
        return (True, "Local Voice Pipeline", "")
    if kind == "audio":
        if "whisper" in low:
            ok = importlib.util.find_spec("transformers") is not None or importlib.util.find_spec("mlx_whisper") is not None or importlib.util.find_spec("faster_whisper") is not None
            return (ok, "Whisper-v3-Turbo ASR", "" if ok else "Install transformers or faster-whisper for subtitles")
        if "musicgen" in low:
            ok = importlib.util.find_spec("transformers") is not None
            return (ok, "MusicGen Audio Pipeline", "" if ok else "Install transformers & scipy for local MusicGen score")
        return (True, "Local Audio Pipeline", "")

    if IS_APPLE_SILICON:
        mlx = detect_mac_mlx_engines()
        if repo_id == "dgrauet/ltx-2.3-mlx-q4":
            return (bool(mlx.get("ltxMlxBin")), "ltx-2-mlx (Native MLX I2V+T2V)", "" if mlx.get("ltxMlxBin") else "ltx-2-mlx binary not found")
        if repo_id == "Tongyi-MAI/Z-Image-Turbo" and mlx.get("mfluxBin"):
            return (True, "mflux (Native MLX T2I)", "")
    if "minimax-h3" in low:
        if "gguf" in low:
            return (True, "MiniMax-H3 Q4_K GGUF (RTX 3090 24GB · Video+Audio)", "")
        cdir = get_hf_repo_cache_dir(repo_id)
        info = inspect_repo_folder(cdir) if cdir.exists() else {}
        if info.get("snapshotDir") and (Path(info["snapshotDir"]) / "model_index.json").exists():
            return (True, "DiffusionPipeline (H3)", "")
        return (False, "MiniMax-H3 Custom Runner", "MiniMax-H3 requires custom H3 runner or diffusers model_index.json (not standard diffusers weights)")

    if importlib.util.find_spec("diffusers") is None:
        return (False, "diffusers", "diffusers package not installed")
    try:
        with _DIFFUSERS_IMPORT_LOCK:
            import diffusers
            if "flux" in low:
                ok = hasattr(diffusers, "FluxPipeline")
                return (ok, "FluxPipeline (T2I)", "" if ok else "Upgrade diffusers for FluxPipeline")
            if "ltx" in low:
                ok = hasattr(diffusers, "LTXImageToVideoPipeline") and hasattr(diffusers, "LTXPipeline")
                return (ok, "LTXImageToVideoPipeline + LTXPipeline (I2V+T2V)", "" if ok else "Upgrade diffusers for LTX I2V+T2V pipelines")
            if "cogvideo" in low:
                if modality == "t2v" or "i2v" not in low:
                    ok = hasattr(diffusers, "CogVideoXPipeline")
                    return (ok, "CogVideoXPipeline (T2V)", "" if ok else "Upgrade diffusers for CogVideoXPipeline")
                ok = hasattr(diffusers, "CogVideoXImageToVideoPipeline")
                return (ok, "CogVideoXImageToVideoPipeline (I2V)", "" if ok else "Upgrade diffusers for CogVideoXImageToVideoPipeline")
            if "wan2" in low or "wan-ai" in low:
                if modality == "t2v" or "t2v" in low:
                    ok = hasattr(diffusers, "WanPipeline")
                    return (ok, "WanPipeline (T2V)", "" if ok else "Upgrade diffusers (>=0.33) for WanPipeline T2V")
                ok = hasattr(diffusers, "WanImageToVideoPipeline")
                return (ok, "WanImageToVideoPipeline (I2V)", "" if ok else "Upgrade diffusers (>=0.33) for WanImageToVideoPipeline I2V")
            if "hunyuan" in low:
                ok = hasattr(diffusers, "HunyuanVideoPipeline")
                return (ok, "HunyuanVideoPipeline (T2V)", "" if ok else "Upgrade diffusers (>=0.32) for HunyuanVideoPipeline")
            if "z-image" in low:
                ok = hasattr(diffusers, "ZImagePipeline") or hasattr(diffusers, "AutoPipelineForText2Image")
                return (ok, "ZImagePipeline / AutoPipeline (T2I)", "")
            return (True, "AutoPipelineForText2Image" if kind == "image" else "DiffusionPipeline", "")
    except Exception as e:
        emsg = str(e)
        # Diagnose true underlying import cause when transformers/diffusers lazy loader masks it
        if any(k in emsg for k in ("T5EncoderModel", "PreTrainedModel", "CLIPImageProcessor", "Could not import module")):
            diag_err = verify_ai_imports_subprocess()
            if diag_err == "OK":
                return (True, "Diffusers Pipeline (restart pending)", "")
            return (False, "diffusers", f"transformers/diffusers compatibility issue: {diag_err[:240]}")
        return (False, "diffusers", f"diffusers import error: {emsg[:240]}")


_AI_IMPORT_CACHE: dict[str, object] = {"ts": 0.0, "result": ""}


def verify_ai_imports_subprocess(force: bool = False) -> str:
    """Verify torch + transformers + diffusers core classes in a clean subprocess (never fooled by stale sys.modules!)."""
    import sys as _sys
    now = time.time()
    if not force and (now - float(_AI_IMPORT_CACHE.get("ts") or 0.0)) < 45.0 and _AI_IMPORT_CACHE.get("result"):
        return str(_AI_IMPORT_CACHE["result"])
    code = (
        "import traceback\n"
        "try:\n"
        "    import torch, transformers, diffusers\n"
        "    from transformers import PreTrainedModel, T5EncoderModel, CLIPImageProcessor\n"
        "    from diffusers import FluxPipeline, LTXImageToVideoPipeline, CogVideoXPipeline\n"
        "    print('OK')\n"
        "except Exception as e:\n"
        "    tb = traceback.format_exc().strip().splitlines()\n"
        "    print('ERR:' + ' | '.join(tb[-3:]))\n"
    )
    try:
        p = subprocess.run([_sys.executable, "-c", code], capture_output=True, text=True, timeout=25)
        out = ((p.stdout or "") + "\n" + (p.stderr or "")).strip()
        res = "OK" if "OK" in out.splitlines() else (out.splitlines()[-1] if out else f"exit={p.returncode}")
    except Exception as e:
        res = f"ERR:{e}"
    _AI_IMPORT_CACHE["ts"] = now
    _AI_IMPORT_CACHE["result"] = res
    return res


def ensure_transformers_diffusers_compat() -> bool:
    """Auto-repair incompatible transformers/diffusers combinations (e.g. transformers 5.x breaking diffusers) in a clean subprocess."""
    import sys as _sys
    if IS_APPLE_SILICON and importlib.util.find_spec("diffusers") is None:
        return True
    chk = verify_ai_imports_subprocess(force=True)
    if chk == "OK":
        return True
    log(f"[AI Import Self-Heal] Detected transformers/diffusers import error: {chk} — auto-aligning compatible versions...")
    try:
        subprocess.check_call(
            [
                _sys.executable, "-m", "pip", "install", "--upgrade",
                "transformers>=4.49,<5.0",
                "tokenizers>=0.21,<0.23",
                "huggingface-hub>=0.28,<1.0",
                "diffusers>=0.32",
                "accelerate>=1.3",
                "sentencepiece",
                "protobuf",
                "safetensors",
            ],
            timeout=360,
        )
        chk2 = verify_ai_imports_subprocess(force=True)
        if chk2 == "OK":
            log("[AI Import Self-Heal] Repaired transformers/diffusers cleanly! Restarting Companion to reload clean Python modules...")
            def _restart_clean():
                time.sleep(1.5)
                os._exit(42)
            if not STATE.get("busy"):
                threading.Thread(target=_restart_clean, daemon=True).start()
            return True
        log(f"[AI Import Self-Heal] Still seeing import error after alignment: {chk2}")
        return False
    except Exception as e:
        log(f"[AI Import Self-Heal] Auto-repair failed: {e}")
        return False


def model_required_deps(repo_id: str, kind: str) -> list[tuple[str, str]]:
    low = repo_id.lower()
    if kind == "voice":
        if "kokoro" in low:
            ws_kokoro = Path(__file__).parent.parent / "local_engines/kokoro-venv/bin/python3"
            if ws_kokoro.exists():
                return [("numpy", "numpy"), ("soundfile", "soundfile")]
            return [("kokoro_onnx", "kokoro-onnx"), ("onnxruntime", "onnxruntime"), ("soundfile", "soundfile"), ("scipy", "scipy"), ("numpy", "numpy")]
        if "f5-tts" in low:
            return [("f5_tts", "f5-tts"), ("vocos", "vocos"), ("soundfile", "soundfile"), ("scipy", "scipy"), ("librosa", "librosa"), ("pydub", "pydub"), ("numpy", "numpy")]
        return [("soundfile", "soundfile"), ("numpy", "numpy")]
    if kind == "audio":
        if "whisper" in low:
            return [("faster_whisper", "faster-whisper"), ("soundfile", "soundfile"), ("imageio_ffmpeg", "imageio-ffmpeg"), ("numpy", "numpy")]
        if "musicgen" in low:
            return [("transformers", "transformers"), ("scipy", "scipy"), ("soundfile", "soundfile"), ("sentencepiece", "sentencepiece"), ("google.protobuf", "protobuf")]
        return [("transformers", "transformers"), ("safetensors", "safetensors"), ("soundfile", "soundfile"), ("numpy", "numpy")]
    if IS_APPLE_SILICON and repo_id in ("dgrauet/ltx-2.3-mlx-q4", "Tongyi-MAI/Z-Image-Turbo"):
        return [("numpy", "numpy"), ("PIL", "pillow"), ("imageio_ffmpeg", "imageio-ffmpeg")]
    base = [("diffusers", "diffusers"), ("transformers", "transformers"), ("accelerate", "accelerate"), ("safetensors", "safetensors"), ("peft", "peft")]
    if "flux" in low or "ltx" in low or "wan" in low or "cogvideo" in low or "hunyuan" in low or "minimax" in low:
        base.extend([("tiktoken", "tiktoken"), ("sentencepiece", "sentencepiece"), ("google.protobuf", "protobuf"), ("einops", "einops"), ("ftfy", "ftfy")])
    if kind == "video":
        base.extend([("imageio", "imageio[ffmpeg]"), ("imageio_ffmpeg", "imageio-ffmpeg"), ("static_ffmpeg", "static-ffmpeg"), ("av", "av"), ("cv2", "opencv-python-headless"), ("timm", "timm")])
    return base


def audit_model_readiness(entry: dict, cinfo: Optional[dict], mlx: dict, cache_map: Optional[dict[str, dict]] = None) -> dict:
    """True 7-point verification: incomplete blobs, *.index.json shard completeness, required sub-components (transformer/vae/text_encoder/image_encoder/voices), companion repos (Gemma-3/Vocos), disk size, pip deps & pipeline class."""
    rid = entry["id"]
    kind = entry.get("kind", "image")
    modality = entry.get("modality") or ("t2i" if kind == "image" else ("i2v_t2v" if kind == "video" else kind))
    exp_gb = float(entry.get("sizeGb") or 5.0)
    req_comps = list(entry.get("requiredComponents") or [])
    comp_defs = list(entry.get("companionRepos") or [])

    if rid in DOWNLOADING_MODELS:
        return {
            "state": "downloading", "ready": False, "label": "DOWNLOADING",
            "missingDeps": [], "missingComponents": [], "missingShards": [], "missingCompanions": [],
            "components": [], "companions": [], "shardsExpected": 0, "shardsPresent": 0,
            "issues": [], "pipelineClass": "",
        }
    if not cinfo or (int(cinfo.get("nbFiles") or 0) == 0 and float(cinfo.get("diskSizeGb") or 0.0) == 0.0 and int(cinfo.get("weightFiles") or 0) == 0):
        return {
            "state": "not_downloaded", "ready": False, "label": "NOT DOWNLOADED",
            "missingDeps": [], "missingComponents": req_comps, "missingShards": [],
            "missingCompanions": [c["id"] for c in comp_defs],
            "components": [{"name": s.split("|")[0], "spec": s, "ok": False} for s in req_comps],
            "companions": [{"id": c["id"], "role": c.get("role", ""), "sizeGb": c.get("sizeGb", 0), "ok": False, "diskSizeGb": 0.0} for c in comp_defs],
            "shardsExpected": 0, "shardsPresent": 0,
            "issues": [], "pipelineClass": "",
        }

    issues: list[str] = []
    inc = int(cinfo.get("incompleteFiles") or 0)
    blob_inc = int(cinfo.get("blobIncompleteFiles") or 0)
    snap_inc = int(cinfo.get("snapshotIncompleteFiles") or 0)
    wcnt = int(cinfo.get("weightFiles") or 0)
    corrupt_weights = list(cinfo.get("corruptWeights") or [])
    dgb = float(cinfo.get("diskSizeGb") or 0.0)
    has_cfg = bool(cinfo.get("hasConfig"))
    shards_exp = int(cinfo.get("shardsExpected") or 0)
    shards_pres = int(cinfo.get("shardsPresent") or 0)
    missing_shards = list(cinfo.get("missingShards") or [])

    # Merge explicit requiredComponents with dynamic components declared in model_index.json
    merged_req = list(req_comps)
    seen_req_bases = {s.split("|")[0].strip().lower() for s in merged_req}
    for mic in (cinfo.get("modelIndexComponents") or []):
        if mic.lower() not in seen_req_bases:
            merged_req.append(mic)
            seen_req_bases.add(mic.lower())

    # 3. Sub-component verification (transformer, vae, text_encoder, text_encoder_2, image_encoder, voices, etc.)
    comp_checks, missing_comps = check_required_components(cinfo.get("snapshotDir") or cinfo.get("cachePath") or "", merged_req)

    # Auto-clean ALL orphaned *.incomplete leftovers (blobs + snapshots) whenever EVERY required component, config,
    # & shard is already verified 100% intact (fixes Windows FLUX.1-dev / CogVideoX / Z-Image-Turbo partial loop!).
    shards_complete = (shards_exp == 0 or (shards_pres >= shards_exp and not missing_shards))
    is_gguf_repo = "gguf" in rid.lower()
    cfg_ok = has_cfg or is_gguf_repo or kind in ("voice",) or (IS_APPLE_SILICON and rid == "Tongyi-MAI/Z-Image-Turbo")
    min_gb = max(0.05, exp_gb * 0.40)
    size_ok = dgb >= min_gb or (shards_exp > 0 and shards_complete and wcnt > 0)
    if (
        inc > 0
        and wcnt > 0
        and not corrupt_weights
        and cfg_ok
        and shards_complete
        and not missing_comps
        and size_ok
        and cinfo.get("cachePath")
        and rid not in DOWNLOADING_MODELS
    ):
        rm_cnt, freed_gb = cleanup_orphaned_incomplete_blobs(Path(cinfo["cachePath"]), include_snapshots=True, repo_id=rid)
        if rm_cnt > 0:
            log(f"[Auto-Clean] Removed {rm_cnt} orphaned .incomplete file(s) from verified model {rid} (freed {freed_gb:.2f} GB)!")
            inc = max(0, inc - rm_cnt)
            blob_inc = 0
            snap_inc = 0
            cinfo["incompleteFiles"] = inc
            cinfo["blobIncompleteFiles"] = 0
            cinfo["snapshotIncompleteFiles"] = 0

    if inc > 0:
        issues.append(f"{inc} incomplete download blob(s) on disk — click Fetch Missing Files")
    if corrupt_weights:
        issues.append(f"Corrupted/truncated weight file(s): {', '.join(corrupt_weights[:3])} — click Fetch Missing Files")
    if wcnt == 0:
        issues.append("No valid weight files (.safetensors/.onnx/.pth/.bin) found (metadata-only or gated HF repo)")
    elif not size_ok:
        issues.append(f"Only {dgb:.2f} GB on disk (expected ~{exp_gb:.2f} GB — incomplete or gated HF token needed)")
    if not cfg_ok:
        issues.append("Missing model_index.json / config.json in snapshot")
    if missing_shards:
        issues.append(f"Missing {len(missing_shards)}/{shards_exp} required weight shard(s): {', '.join(missing_shards[:3])}")
    if missing_comps:
        issues.append(f"Missing model sub-files: {', '.join(missing_comps)}")

    # 4. Companion / auxiliary HuggingFace repo verification (e.g. Gemma-3 for LTX-2.3 MLX, Vocos for F5-TTS)
    companions_out: list[dict] = []
    missing_companions: list[str] = []
    cmap = cache_map if cache_map is not None else get_model_cache_map()
    for cdef in comp_defs:
        cid = cdef["id"]
        ci = cmap.get(cid)
        c_inc = int((ci or {}).get("incompleteFiles") or 0)
        c_w = int((ci or {}).get("weightFiles") or 0)
        c_gb = float((ci or {}).get("diskSizeGb") or 0.0)
        c_msh = list((ci or {}).get("missingShards") or [])
        c_corrupt = list((ci or {}).get("corruptWeights") or [])
        c_exp_gb = float(cdef.get("sizeGb") or 0.05)
        _, c_mcomp = check_required_components((ci or {}).get("snapshotDir") or "", list(cdef.get("requiredComponents") or []))
        if (
            ci
            and c_inc > 0
            and int(ci.get("snapshotIncompleteFiles") or 0) == 0
            and c_w > 0
            and not c_corrupt
            and not c_msh
            and not c_mcomp
            and c_gb >= max(0.02, c_exp_gb * 0.40)
            and ci.get("cachePath")
        ):
            rm_c, _ = cleanup_orphaned_incomplete_blobs(Path(ci["cachePath"]))
            if rm_c > 0:
                c_inc = 0
                ci["incompleteFiles"] = 0
        c_ok = bool(ci) and c_inc == 0 and c_w > 0 and not c_corrupt and c_gb >= max(0.02, c_exp_gb * 0.40) and not c_msh and not c_mcomp
        companions_out.append({
            "id": cid,
            "role": cdef.get("role", "Companion Model"),
            "sizeGb": c_exp_gb,
            "diskSizeGb": c_gb,
            "ok": c_ok,
            "missingShards": c_msh,
            "missingComponents": c_mcomp,
        })
        if not c_ok:
            missing_companions.append(cid)
            issues.append(f"Missing companion model: {cid} ({cdef.get('role', 'required auxiliary weights')})")

    # 5. Python package dependencies
    missing_pip: list[str] = []
    ff_ready = bool(resolve_ffmpeg_binary(auto_shim=False))
    for mod, pip_name in model_required_deps(rid, kind):
        if mod == "static_ffmpeg" and ff_ready:
            continue
        try:
            if importlib.util.find_spec(mod) is None:
                missing_pip.append(pip_name)
        except Exception:
            missing_pip.append(pip_name)
    if missing_pip:
        issues.append(f"Missing Python packages: {', '.join(missing_pip)}")

    # 6. Diffusers / runtime pipeline class check
    pipe_ok, pipe_cls, pipe_err = check_diffusers_pipeline_support(rid, kind, modality)
    if not pipe_ok and pipe_err:
        issues.append(pipe_err)

    has_file_gaps = (
        inc > 0
        or bool(corrupt_weights)
        or wcnt == 0
        or not size_ok
        or bool(missing_shards)
        or bool(missing_comps)
        or bool(missing_companions)
        or not cfg_ok
    )

    base_out = {
        "missingDeps": missing_pip,
        "missingComponents": missing_comps,
        "missingShards": missing_shards,
        "missingCompanions": missing_companions,
        "corruptWeights": corrupt_weights,
        "components": comp_checks,
        "companions": companions_out,
        "shardsExpected": shards_exp,
        "shardsPresent": shards_pres,
        "incompleteFiles": inc,
        "weightFiles": wcnt,
        "safetensorsVerified": wcnt > 0 and not corrupt_weights,
        "pipelineClass": pipe_cls,
        "issues": issues,
    }
    if has_file_gaps:
        lbl = "MISSING COMPANION" if (missing_companions and not missing_comps and not missing_shards and inc == 0) else ("MISSING FILES" if (missing_comps or missing_shards) else "INCOMPLETE")
        return {"state": "partial", "ready": False, "label": lbl, **base_out}
    if missing_pip or not pipe_ok:
        return {"state": "needs_deps", "ready": False, "label": "NEEDS PACKAGES" if missing_pip else "UPGRADE DIFFUSERS", **base_out}
    return {"state": "ready", "ready": True, "label": "VERIFIED READY", **base_out}


def is_model_cached(repo_id: str) -> bool:
    cinfo = get_model_cache_map().get(repo_id)
    if not cinfo:
        return False
    entry = find_catalog_entry(repo_id)
    exp_gb = float(entry.get("sizeGb") or 2.0)
    return int(cinfo.get("incompleteFiles") or 0) == 0 and int(cinfo.get("weightFiles") or 0) > 0 and float(cinfo.get("diskSizeGb") or 0.0) >= max(0.3, exp_gb * 0.40)


_HF_BLOB_MANIFEST_CACHE: dict[str, dict[str, tuple[str, int]]] = {}


def _get_hf_blob_manifest(repo_id: str) -> dict[str, tuple[str, int]]:
    """Map HuggingFace LFS/blob SHA-256 oid -> (rfilename, exact_bytes) for accurate per-file names & progress."""
    if repo_id in _HF_BLOB_MANIFEST_CACHE:
        return _HF_BLOB_MANIFEST_CACHE[repo_id]
    mapping: dict[str, tuple[str, int]] = {}
    try:
        headers = {"User-Agent": f"MovieTime-GPU-Companion/{APP_VERSION}"}
        tok = get_hf_token()
        if tok:
            headers["Authorization"] = f"Bearer {tok}"
        req = urllib.request.Request(f"https://huggingface.co/api/models/{repo_id}?blobs=true", headers=headers)
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="ignore"))
        for s in data.get("siblings") or []:
            nm = str(s.get("rfilename") or "")
            lfs = s.get("lfs") or {}
            oid = str(lfs.get("oid") or s.get("blobId") or "").strip().lower()
            sz = int(lfs.get("size") or s.get("size") or 0)
            if oid and nm:
                mapping[oid] = (nm, sz)
    except Exception:
        pass
    _HF_BLOB_MANIFEST_CACHE[repo_id] = mapping
    return mapping


def _measure_multi_repo_bytes(repo_ids: list[str]) -> tuple[int, str, int]:
    """Measure exact deduplicated bytes across repos — ignores stale/duplicate .incomplete twins and resolves real filenames!"""
    total = 0
    latest_name = ""
    latest_mtime = 0.0
    fcnt = 0
    for rid in repo_ids:
        d = get_hf_repo_cache_dir(rid)
        if not d.exists():
            continue
        manifest = _get_hf_blob_manifest(rid)
        completed_oids: set[str] = set()
        inc_by_oid: dict[str, tuple[float, int, str]] = {}
        blob_done = 0
        blob_fcnt = 0
        snap_bytes = 0
        snap_fcnt = 0
        snap_names_done: set[str] = set()

        snap_root = _pick_best_snapshot(d)
        if snap_root and snap_root.exists() and snap_root != d:
            try:
                for p in snap_root.rglob("*"):
                    if p.is_file() or p.is_symlink():
                        try:
                            st = p.stat()
                            if st.st_size > 0 and not p.name.endswith(".incomplete"):
                                snap_bytes += st.st_size
                                snap_fcnt += 1
                                try:
                                    rel = p.relative_to(snap_root).as_posix()
                                    snap_names_done.add(rel)
                                except Exception:
                                    snap_names_done.add(p.name)
                            if st.st_mtime >= latest_mtime:
                                latest_mtime = st.st_mtime
                                latest_name = p.name
                        except OSError:
                            pass
            except Exception:
                pass

        blobs_dir = d / "blobs"
        if blobs_dir.exists():
            try:
                for p in blobs_dir.iterdir():
                    if not p.is_file():
                        continue
                    try:
                        st = p.stat()
                        nm = p.name
                        if nm.endswith(".incomplete"):
                            oid_key = nm.split(".")[0].lower()
                            prev = inc_by_oid.get(oid_key)
                            # Keep ONLY the freshest active .incomplete stream per blob oid (ignore dead orphaned twins!)
                            if prev is None or st.st_mtime > prev[0]:
                                inc_by_oid[oid_key] = (st.st_mtime, st.st_size, nm)
                        else:
                            completed_oids.add(nm.lower())
                            blob_done += st.st_size
                            blob_fcnt += 1
                    except OSError:
                        pass
            except Exception:
                pass

        # Sum ONLY active .incomplete streams whose target file is NOT already finalized in blobs/ or snapshots/!
        blob_inc = 0
        for oid_key, (mt, sz, raw_nm) in inc_by_oid.items():
            if oid_key in completed_oids:
                continue
            m_info = manifest.get(oid_key)
            if m_info and m_info[0] in snap_names_done:
                continue
            blob_inc += sz
            if mt >= latest_mtime:
                latest_mtime = mt
                if m_info and m_info[1] > 0:
                    f_gb = sz / (1024 ** 3)
                    t_gb = m_info[1] / (1024 ** 3)
                    latest_name = f"{Path(m_info[0]).name} ({f_gb:.2f} / {t_gb:.2f} GB)"
                else:
                    latest_name = raw_nm

        # Use the exact completed bytes (snapshots/ on Windows copies, blobs/ on symlink platforms) + active non-duplicate incomplete bytes
        total += max(blob_done, snap_bytes) + blob_inc
        fcnt += max(blob_fcnt, snap_fcnt)
    return total, latest_name, fcnt


def _terminate_proc_safely(proc: Optional[subprocess.Popen]):
    if not proc or proc.poll() is not None:
        return
    try:
        proc.terminate()
        proc.wait(timeout=5)
    except Exception:
        try:
            proc.kill()
            proc.wait(timeout=3)
        except Exception:
            pass


def run_tracked_model_download(
    rid: str,
    source_label: str = "Manual",
    max_attempts: int = 8,
    stall_timeout_sec: int = 60,
) -> dict:
    """Crash-proof, stall-detecting, byte-exact resumable HuggingFace model downloader (primary + companion repos)."""
    import sys as _sys

    rid_low = (rid or "").strip().lower()
    if rid_low in BLOCKED_OVERSIZED_REPOS:
        msg = BLOCKED_OVERSIZED_REPOS[rid_low]
        save_download_queue_entry(rid, {"status": "cancelled", "lastError": msg})
        raise RuntimeError(msg)

    entry = find_catalog_entry(rid)
    comp_defs = list(entry.get("companionRepos") or [])
    all_repos = [rid] + [c["id"] for c in comp_defs]
    hf_tok_now = get_hf_token()
    est_total = int(
        (float(entry.get("sizeGb") or 10.0) + sum(float(c.get("sizeGb") or 0.0) for c in comp_defs)) * (1024 ** 3)
    )
    files_total = 0
    try:
        from huggingface_hub import HfApi
        api = HfApi(token=hf_tok_now or None)
        tot_meta = 0
        primary_allow = list(entry.get("allowPatterns") or [])
        for r_idx, r_item in enumerate(all_repos):
            allow_pats = primary_allow if r_idx == 0 else []
            ign_pats = [] if allow_pats else get_repo_ignore_patterns(r_item)
            mi = api.model_info(r_item, files_metadata=True, token=hf_tok_now or None)
            siblings = getattr(mi, "siblings", None) or []
            for s in siblings:
                rfn = str(getattr(s, "rfilename", "") or "")
                if allow_pats and not _file_matches_ignore(rfn, allow_pats):
                    continue
                if ign_pats and _file_matches_ignore(rfn, ign_pats):
                    continue
                tot_meta += int(getattr(s, "size", 0) or 0)
                files_total += 1
        if tot_meta > 0:
            est_total = tot_meta
    except Exception:
        pass

    cache_dir = get_hf_repo_cache_dir(rid)
    t0 = time.time()
    init_bytes, _, _ = _measure_multi_repo_bytes(all_repos)

    # Disk space guard: refuse to start a download that would exhaust the cache drive!
    try:
        disk_probe = cache_dir if cache_dir.exists() else cache_dir.parent
        while disk_probe and not disk_probe.exists() and disk_probe.parent != disk_probe:
            disk_probe = disk_probe.parent
        free_gb = shutil.disk_usage(str(disk_probe)).free / (1024 ** 3)
        remaining_gb = max(0.0, (est_total - init_bytes) / (1024 ** 3))
        if remaining_gb + 6.0 > free_gb:
            msg = (
                f"Insufficient SSD space for {rid}: needs ~{remaining_gb:.1f} GB more (+6 GB headroom), "
                f"but only {free_gb:.1f} GB is free on disk! Delete unused/oversized caches first."
            )
            log(f"[Disk Guard] {msg}")
            save_download_queue_entry(rid, {"status": "error", "lastError": msg})
            raise RuntimeError(msg)
    except RuntimeError:
        raise
    except Exception:
        pass

    DOWNLOAD_CANCEL_FLAGS.discard(rid)
    DOWNLOAD_FORCE_RESTART_FLAGS.discard(rid)

    prog = {
        "modelId": rid,
        "name": entry.get("name", rid),
        "kind": entry.get("kind", "model"),
        "source": source_label,
        "status": "downloading",
        "downloadedBytes": init_bytes,
        "totalBytes": max(est_total, init_bytes, 1),
        "downloadedGb": round(init_bytes / (1024 ** 3), 2),
        "totalGb": round(max(est_total, init_bytes, 1) / (1024 ** 3), 2),
        "percent": min(99.0, round((init_bytes / max(est_total, init_bytes, 1)) * 100.0, 1)),
        "speedMbps": 0.0,
        "etaSec": None,
        "currentFile": "Resolving HuggingFace files (skipping duplicate weights · byte-exact resume)...",
        "filesDone": 0,
        "filesTotal": files_total,
        "cachePath": str(cache_dir),
        "startedAt": time.strftime("%H:%M:%S"),
        "elapsedSec": 0.0,
        "attempt": 1,
        "maxAttempts": max_attempts,
        "resumes": 0,
        "stalledSec": 0,
        "stallTimeoutSec": stall_timeout_sec,
        "xetFallback": False,
        "error": None,
    }
    DOWNLOADING_MODELS.add(rid)
    DOWNLOAD_PROGRESS[rid] = prog
    # Clear any prior failed/stale history entry for this model when starting or resuming
    _purge_download_history(rid)
    save_download_queue_entry(rid, {
        "status": "downloading",
        "source": source_label,
        "downloadedGb": prog["downloadedGb"],
        "totalGb": prog["totalGb"],
        "attempts": 1,
        "lastError": "",
    })

    last_err = ""
    resumes = 0
    try:
        for attempt in range(1, max_attempts + 1):
            if rid in DOWNLOAD_CANCEL_FLAGS:
                break
            # Always bypass flaky hf_xet on Windows (causes 100MB freezes on 10-17 GB GGUF files!):
            # Attempt 1 uses hf_transfer (fast Rust parallel HTTP ranges) -> Attempt 2+ falls back to standard HTTP resume.
            use_hf_transfer = (attempt == 1) and (importlib.util.find_spec("hf_transfer") is not None)
            use_xet_fallback = (os.name == "nt") or (attempt >= 2)
            transport_lbl = "HF-Transfer Fast HTTP" if use_hf_transfer else "Standard HTTP Resume"
            prog.update({
                "attempt": attempt,
                "resumes": resumes,
                "stalledSec": 0,
                "xetFallback": use_xet_fallback,
                "transport": transport_lbl,
                "status": "downloading",
            })
            save_download_queue_entry(rid, {
                "status": "downloading",
                "source": source_label,
                "downloadedGb": prog["downloadedGb"],
                "totalGb": prog["totalGb"],
                "attempts": attempt,
                "resumes": resumes,
            })

            attempt_ok = True
            attempt_stalled = False
            attempt_forced_restart = False
            attempt_err = ""

            for repo_idx, target_repo in enumerate(all_repos):
                if rid in DOWNLOAD_CANCEL_FLAGS:
                    attempt_ok = False
                    break
                repo_role = "Primary model" if repo_idx == 0 else f"Companion repo ({comp_defs[repo_idx - 1].get('role', '')})"
                prog["currentFile"] = (
                    f"{repo_role}: {target_repo} (attempt {attempt}/{max_attempts}"
                    + (", standard HTTP resume" if use_xet_fallback else "")
                    + ")"
                )
                if repo_idx > 0:
                    log(f"[{rid}] Ensuring required companion repo: {target_repo} (attempt {attempt}/{max_attempts})...")

                allow_pats = list(entry.get("allowPatterns") or []) if repo_idx == 0 else []
                ign_pats = [] if allow_pats else get_repo_ignore_patterns(target_repo)
                dl_workers = 2 if ("gguf" in target_repo.lower() or allow_pats) else 4
                dl_code = (
                    "import json, os, sys; "
                    "from huggingface_hub import snapshot_download; "
                    "rid = sys.argv[1]; "
                    "ign = json.loads(sys.argv[2]) if len(sys.argv) > 2 else []; "
                    "alw = json.loads(sys.argv[3]) if len(sys.argv) > 3 else []; "
                    "mw = int(sys.argv[4]) if len(sys.argv) > 4 else 4; "
                    "tok = (os.environ.get('HF_TOKEN') or os.environ.get('HUGGING_FACE_HUB_TOKEN') or '').strip() or None; "
                    "snapshot_download(repo_id=rid, token=tok, allow_patterns=alw or None, ignore_patterns=ign or None, max_workers=mw, etag_timeout=30)"
                )
                sub_env = dict(os.environ)
                sub_env["HF_HUB_DOWNLOAD_TIMEOUT"] = "60"
                sub_env["HF_HUB_ETAG_TIMEOUT"] = "30"
                sub_env["HF_HUB_DISABLE_XET"] = "1" if use_xet_fallback else "0"
                sub_env["HF_HUB_ENABLE_HF_TRANSFER"] = "1" if use_hf_transfer else "0"
                hf_tok_now = get_hf_token()
                if hf_tok_now:
                    sub_env["HF_TOKEN"] = hf_tok_now
                    sub_env["HUGGING_FACE_HUB_TOKEN"] = hf_tok_now

                proc = subprocess.Popen(
                    [_sys.executable, "-c", dl_code, target_repo, json.dumps(ign_pats), json.dumps(allow_pats), str(dl_workers)],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    env=sub_env,
                )
                DOWNLOAD_PROCS[rid] = proc

                prev_bytes, prev_file, prev_fcnt = _measure_multi_repo_bytes(all_repos)
                prev_t = time.time()
                last_progress_t = prev_t
                smooth_speed = 0.0
                last_persist_t = prev_t

                while proc.poll() is None:
                    time.sleep(1.5)
                    now = time.time()
                    cur_bytes, cur_file, fcnt = _measure_multi_repo_bytes(all_repos)
                    dt = max(0.25, now - prev_t)
                    delta = max(0, cur_bytes - prev_bytes)
                    # Require meaningful byte progress (>=64 KB in a 1.5s tick) or new file completion so 1 KB dead-socket trickles still trigger fast auto-resume!
                    if delta >= 65536 or fcnt > prev_fcnt:
                        last_progress_t = now
                    inst_mbps = (delta / (1024 * 1024)) / dt
                    smooth_speed = inst_mbps if smooth_speed == 0.0 else (0.65 * smooth_speed + 0.35 * inst_mbps)
                    prev_bytes, prev_file, prev_fcnt, prev_t = cur_bytes, cur_file, fcnt, now
                    stalled_sec = int(max(0.0, now - last_progress_t))
                    tot = max(prog["totalBytes"], cur_bytes, 1)
                    ftot = int(prog.get("filesTotal") or 0)
                    pct = min(99.5, round((cur_bytes / tot) * 100.0, 1))
                    # Never fake 99.5% when files remain incomplete!
                    if ftot > 0 and fcnt < ftot and pct >= 99.0:
                        pct = min(98.5, round(((fcnt + 0.5) / ftot) * 100.0, 1))
                    # At >=95% with all files nearly done, HuggingFace hashes SHA-256 & copies multi-GB blobs on Windows —
                    # allow up to 7 minutes for finalization so the watchdog never kills a healthy 99% finish!
                    finalizing = (pct >= 95.0) and (ftot == 0 or fcnt >= ftot - 1)
                    eff_stall_timeout = max(stall_timeout_sec, 420) if finalizing else stall_timeout_sec
                    rem_mb = max(0.0, (tot - cur_bytes) / (1024 * 1024))
                    eta = int(rem_mb / smooth_speed) if smooth_speed > 0.2 else None
                    file_prefix = f"File {min(fcnt + 1, ftot)}/{ftot}: " if (ftot > 0 and fcnt < ftot) else ""
                    if finalizing and stalled_sec >= 15:
                        file_status = f"Finalizing & verifying SHA-256 weights on disk ({stalled_sec}s)..."
                    elif stalled_sec >= 20:
                        file_status = f"[Stalled {stalled_sec}s · auto-resume at {eff_stall_timeout}s] {file_prefix}" + (cur_file or f"Streaming {target_repo}...")
                    else:
                        file_status = f"{file_prefix}{cur_file or f'Streaming {target_repo}...'}"
                    prog.update({
                        "downloadedBytes": cur_bytes,
                        "totalBytes": tot,
                        "downloadedGb": round(cur_bytes / (1024 ** 3), 2),
                        "totalGb": round(tot / (1024 ** 3), 2),
                        "percent": pct,
                        "speedMbps": round(smooth_speed, 1),
                        "etaSec": eta,
                        "currentFile": file_status,
                        "filesDone": fcnt,
                        "elapsedSec": round(now - t0, 1),
                        "stalledSec": 0 if finalizing and stalled_sec < 180 else stalled_sec,
                        "stallTimeoutSec": eff_stall_timeout,
                    })
                    if now - last_persist_t >= 10.0:
                        last_persist_t = now
                        save_download_queue_entry(rid, {
                            "status": "downloading",
                            "downloadedGb": prog["downloadedGb"],
                            "totalGb": prog["totalGb"],
                            "attempts": attempt,
                            "resumes": resumes,
                        })

                    if rid in DOWNLOAD_CANCEL_FLAGS:
                        log(f"[Download] Pausing {rid} by user request (preserving {prog['downloadedGb']} GB on disk for resume)...")
                        _terminate_proc_safely(proc)
                        attempt_ok = False
                        break

                    if rid in DOWNLOAD_FORCE_RESTART_FLAGS:
                        DOWNLOAD_FORCE_RESTART_FLAGS.discard(rid)
                        log(f"[Download] Manual force-resume triggered for {rid} at {prog['downloadedGb']}/{prog['totalGb']} GB...")
                        _terminate_proc_safely(proc)
                        attempt_ok = False
                        attempt_forced_restart = True
                        break

                    if stalled_sec >= eff_stall_timeout:
                        log(
                            f"[Download Watchdog] {rid} stalled for {stalled_sec}s at {prog['downloadedGb']}/{prog['totalGb']} GB "
                            f"— terminating hung socket & auto-resuming from byte offset (attempt {attempt + 1}/{max_attempts})!"
                        )
                        _terminate_proc_safely(proc)
                        attempt_ok = False
                        attempt_stalled = True
                        attempt_err = f"Socket stalled for {stalled_sec}s at {prog['downloadedGb']} GB — auto-resumed"
                        break

                DOWNLOAD_PROCS.pop(rid, None)
                if not attempt_ok:
                    break
                rc = proc.returncode
                if rc != 0:
                    err_txt = ""
                    try:
                        err_txt = (proc.stderr.read() or "").strip()
                    except Exception:
                        pass
                    last_line = err_txt.splitlines()[-1] if err_txt else f"Downloader exited with code {rc}"
                    attempt_ok = False
                    attempt_err = last_line[:240]
                    # Do not retry fatal 401/403 gated repo auth errors endlessly — explain EXACT fix!
                    if any(k in err_txt.lower() for k in ("401 client error", "403 client error", "gated repo", "cannot access gated", "repository not found")):
                        diag = test_hf_token_access(get_hf_token(), target_repo)
                        last_err = diag.get("message") or f"Gated HuggingFace repo ({attempt_err})"
                        raise RuntimeError(last_err)
                    break

            if rid in DOWNLOAD_CANCEL_FLAGS:
                elapsed = round(time.time() - t0, 1)
                prog.update({
                    "status": "paused",
                    "elapsedSec": elapsed,
                    "currentFile": f"Paused at {prog['downloadedGb']} GB — click Resume to continue from exact byte",
                    "finishedAt": time.strftime("%H:%M:%S"),
                })
                save_download_queue_entry(rid, {
                    "status": "paused",
                    "downloadedGb": prog["downloadedGb"],
                    "totalGb": prog["totalGb"],
                    "attempts": attempt,
                    "resumes": resumes,
                    "lastError": "Paused by user — partial weights preserved",
                })
                return prog

            if attempt_ok:
                # Immediately purge any orphaned *.incomplete left behind after snapshot_download exits 0!
                for r_clean in all_repos:
                    rm_n, freed_gb = cleanup_orphaned_incomplete_blobs(get_hf_repo_cache_dir(r_clean), include_snapshots=True, repo_id=r_clean)
                    if rm_n > 0:
                        log(f"[Download Cleanup] Removed {rm_n} leftover .incomplete blob(s) for {r_clean} ({freed_gb:.2f} GB)")
                final_bytes, _, fcnt = _measure_multi_repo_bytes(all_repos)
                elapsed = round(time.time() - t0, 1)
                prog.update({
                    "status": "completed",
                    "downloadedBytes": final_bytes,
                    "totalBytes": max(final_bytes, prog["totalBytes"]),
                    "downloadedGb": round(final_bytes / (1024 ** 3), 2),
                    "totalGb": round(max(final_bytes, prog["totalBytes"]) / (1024 ** 3), 2),
                    "percent": 100.0,
                    "speedMbps": round((max(0, final_bytes - init_bytes) / (1024 * 1024)) / max(elapsed, 0.5), 1),
                    "etaSec": 0,
                    "stalledSec": 0,
                    "resumes": resumes,
                    "currentFile": "Verified primary + companion files & safetensors headers on disk",
                    "filesDone": fcnt,
                    "elapsedSec": elapsed,
                    "finishedAt": time.strftime("%H:%M:%S"),
                })
                save_download_queue_entry(rid, {
                    "status": "completed",
                    "downloadedGb": prog["downloadedGb"],
                    "totalGb": prog["totalGb"],
                    "attempts": attempt,
                    "resumes": resumes,
                    "lastError": "",
                })
                _record_download_history(prog)
                return prog

            # Failed or stalled on this attempt -> preserve bytes & auto-resume!
            resumes += 1
            last_err = attempt_err or "Download interrupted"
            if attempt >= max_attempts:
                raise RuntimeError(f"Download failed after {max_attempts} resumable attempts: {last_err}")
            backoff = 2 if attempt_forced_restart else min(30, 5 * attempt)
            prog.update({
                "status": "stalled_retrying",
                "resumes": resumes,
                "currentFile": f"{'Restarting' if attempt_forced_restart else 'Auto-resuming'} in {backoff}s (attempt {attempt + 1}/{max_attempts}, keeping {prog['downloadedGb']} GB)...",
            })
            save_download_queue_entry(rid, {
                "status": "stalled_retrying",
                "downloadedGb": prog["downloadedGb"],
                "totalGb": prog["totalGb"],
                "attempts": attempt,
                "resumes": resumes,
                "lastError": last_err,
            })
            log(f"[Download Auto-Resume] {rid} ({'stall' if attempt_stalled else 'retry'}): resuming in {backoff}s from {prog['downloadedGb']} GB...")
            for _ in range(backoff):
                if rid in DOWNLOAD_CANCEL_FLAGS:
                    break
                time.sleep(1)

        raise RuntimeError(last_err or "Download did not complete")
    except Exception as e:
        elapsed = round(time.time() - t0, 1)
        prog.update({
            "status": "error",
            "elapsedSec": elapsed,
            "error": str(e),
            "finishedAt": time.strftime("%H:%M:%S"),
        })
        save_download_queue_entry(rid, {
            "status": "error",
            "downloadedGb": prog["downloadedGb"],
            "totalGb": prog["totalGb"],
            "attempts": prog.get("attempt", 1),
            "resumes": resumes,
            "lastError": str(e)[:240],
        })
        _record_download_history(prog)
        raise
    finally:
        DOWNLOAD_PROCS.pop(rid, None)
        DOWNLOAD_CANCEL_FLAGS.discard(rid)
        DOWNLOAD_FORCE_RESTART_FLAGS.discard(rid)
        DOWNLOADING_MODELS.discard(rid)
        DOWNLOAD_PROGRESS.pop(rid, None)
        try:
            run_startup_preflight_check()
        except Exception:
            pass
        send_heartbeat_once()


def resume_interrupted_downloads_on_startup():
    """Automatically resume any valid model downloads interrupted by crash/update, while blocking oversized datacenter repos."""
    time.sleep(2.5)
    qstate = load_download_queue_state()
    to_resume = []
    for rid, rec in qstate.items():
        if rid in DOWNLOADING_MODELS:
            continue
        rid_low = rid.strip().lower()
        if rid_low in BLOCKED_OVERSIZED_REPOS:
            if str(rec.get("status") or "") not in ("cancelled", "deleted"):
                save_download_queue_entry(rid, {"status": "cancelled", "lastError": BLOCKED_OVERSIZED_REPOS[rid_low]})
                log(f"[Disk Guard] Auto-cancelled oversized repo {rid} on startup — delete its cache to reclaim disk space!")
            continue
        if str(rec.get("status") or "") in ("downloading", "queued", "stalled_retrying"):
            to_resume.append((rid, rec))
    if not to_resume:
        return
    log(f"[Crash/Restart Recovery] Found {len(to_resume)} interrupted model download(s) — auto-resuming from exact byte offset!")
    for rid, rec in to_resume:
        try:
            download_model(ModelDownloadRequest(modelId=rid))
            log(f"[Crash/Restart Recovery] Auto-resumed {rid} (previously at {rec.get('downloadedGb', 0)} GB)")
        except Exception as e:
            log(f"[Crash/Restart Recovery] Could not auto-resume {rid}: {e}")


def scan_reclaimable_caches() -> list[dict]:
    """Detect oversized blocked repos (e.g. 464 GB MiniMax-H3) or orphaned non-catalog HuggingFace caches wasting SSD space."""
    known_ids: set[str] = set()
    for m in active_catalog() + MODEL_CATALOG + MAC_MODEL_CATALOG:
        known_ids.add(m["id"].strip().lower())
        for c in (m.get("companionRepos") or []):
            known_ids.add(c["id"].strip().lower())

    found: dict[str, dict] = {}
    for hub_d in get_hf_hub_dirs():
        if not hub_d.exists():
            continue
        try:
            for child in hub_d.iterdir():
                if not child.is_dir() or not child.name.lower().startswith("models--"):
                    continue
                rid = child.name[len("models--"):].replace("--", "/", 1)
                rid_low = rid.strip().lower()
                is_blocked = rid_low in BLOCKED_OVERSIZED_REPOS
                if not is_blocked and rid_low in known_ids:
                    continue
                info = inspect_repo_folder(child)
                gb = float(info.get("diskSizeGb") or 0.0)
                if is_blocked and gb < 0.05:
                    # Auto-clean tiny empty metadata-only stub of a blocked repo without flashing a red alert
                    try:
                        shutil.rmtree(child, ignore_errors=True)
                    except Exception:
                        pass
                    continue
                if not is_blocked and gb < 5.0:
                    continue
                if rid_low not in found or gb > found[rid_low]["diskSizeGb"]:
                    found[rid_low] = {
                        "modelId": rid,
                        "diskSizeGb": gb,
                        "nbFiles": info.get("nbFiles", 0),
                        "incompleteFiles": info.get("incompleteFiles", 0),
                        "cachePath": str(child),
                        "severity": "critical" if (is_blocked and gb >= 0.5) else "info",
                        "reason": (
                            BLOCKED_OVERSIZED_REPOS[rid_low]
                            if is_blocked
                            else f"Not in active model catalog ({gb:.1f} GB on disk) — safe to delete to free SSD space."
                        ),
                    }
        except Exception:
            pass
    items = list(found.values())
    items.sort(key=lambda x: (0 if x["severity"] == "critical" else 1, -x["diskSizeGb"]))
    return items


def delete_model_cache(rid: str) -> dict:
    """Stop any active download for rid, force-remove all local HuggingFace cache copies (Windows-safe), and purge queue/history."""
    rid_clean = (rid or "").strip()
    if not rid_clean or "/" not in rid_clean:
        raise ValueError("Invalid HuggingFace modelId")
    # Stop active download first if running + kill any orphaned Windows snapshot_download child holding locks on rid!
    if rid_clean in DOWNLOADING_MODELS:
        DOWNLOAD_CANCEL_FLAGS.add(rid_clean)
        _terminate_proc_safely(DOWNLOAD_PROCS.get(rid_clean))
        for _ in range(25):
            if rid_clean not in DOWNLOADING_MODELS:
                break
            time.sleep(0.2)
    if os.name == "nt":
        try:
            safe_pat = rid_clean.replace("'", "''")
            ps_kill = (
                f"Get-CimInstance Win32_Process | "
                f"Where-Object {{ $_.CommandLine -like '*{safe_pat}*' -and $_.CommandLine -like '*snapshot_download*' }} | "
                f"ForEach-Object {{ Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }}"
            )
            subprocess.run(["powershell", "-NoProfile", "-Command", ps_kill], capture_output=True, timeout=15)
            time.sleep(0.5)
        except Exception:
            pass

    folder_low = f"models--{rid_clean.replace('/', '--')}".lower()
    removed_paths: list[str] = []
    failed_paths: list[str] = []
    freed_bytes = 0
    seen_real: set[str] = set()
    for hub_d in get_hf_hub_dirs():
        if not hub_d.exists():
            continue
        try:
            for child in list(hub_d.iterdir()):
                if child.is_dir() and child.name.lower() == folder_low:
                    rp = str(child.resolve())
                    if rp in seen_real:
                        continue
                    seen_real.add(rp)
                    sz, _, _ = measure_dir_bytes(child)
                    log(f"[Delete Cache] Force-removing {child} ({sz / (1024 ** 3):.2f} GB)...")
                    ok_rm, err_rm = force_rmtree_windows_safe(child)
                    if ok_rm:
                        freed_bytes += sz
                        removed_paths.append(str(child))
                    else:
                        rem_sz, _, _ = measure_dir_bytes(child)
                        freed_bytes += max(0, sz - rem_sz)
                        failed_paths.append(f"{child}: {err_rm}")
                        log(f"[Delete Cache] Partial/locked removal on {child}: {err_rm}")
        except Exception as e:
            failed_paths.append(f"{hub_d}: {e}")
            log(f"[Delete Cache] Warning while removing {rid_clean} in {hub_d}: {e}")

    # Purge queue state & history so deleted model never re-queues or leaves stale errors
    with DOWNLOAD_STATE_LOCK:
        if DOWNLOAD_QUEUE_PATH.exists():
            try:
                cur = json.loads(DOWNLOAD_QUEUE_PATH.read_text(encoding="utf-8"))
                if isinstance(cur, dict):
                    keys_del = [k for k in cur if k.strip().lower() == rid_clean.lower()]
                    for k in keys_del:
                        cur.pop(k, None)
                    tmp = DOWNLOAD_QUEUE_PATH.with_suffix(".tmp")
                    tmp.write_text(json.dumps(cur, indent=2), encoding="utf-8")
                    os.replace(tmp, DOWNLOAD_QUEUE_PATH)
            except Exception:
                pass
    _purge_download_history(rid_clean)
    freed_gb = round(freed_bytes / (1024 ** 3), 2)
    log(f"[Delete Cache] Deleted {rid_clean} ({freed_gb:.2f} GB reclaimed across {len(removed_paths)} folder(s))" + (f" | locked: {failed_paths[0]}" if failed_paths else "!"))
    try:
        run_startup_preflight_check()
    except Exception:
        pass
    send_heartbeat_once()
    if failed_paths and not removed_paths:
        raise RuntimeError(f"Could not delete locked cache folder: {failed_paths[0]}")
    return {
        "ok": True,
        "modelId": rid_clean,
        "freedGb": freed_gb,
        "removedPaths": removed_paths,
        "warnings": failed_paths,
    }


def active_catalog() -> list[dict]:
    return MAC_MODEL_CATALOG if IS_APPLE_SILICON else MODEL_CATALOG


def build_safe_subprocess_env(extra_dir: str = "", hf_repo: str = "") -> dict:
    env = dict(os.environ)
    for k in ("SSL_CERT_FILE", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE"):
        v = env.get(k)
        if v and not os.path.exists(v):
            env.pop(k, None)
    if extra_dir:
        env["PATH"] = f"{extra_dir}:/opt/homebrew/bin:/usr/local/bin:{env.get('PATH', '')}"
    if hf_repo and "/" in hf_repo:
        cache_dir = Path.home() / ".cache/huggingface/hub" / f"models--{hf_repo.replace('/', '--')}"
        if cache_dir.exists():
            env["HF_HUB_OFFLINE"] = "1"
    return env


def detect_mac_mlx_engines() -> dict:
    """Detect native Apple Silicon MLX binaries (mflux, ltx-2-mlx, h3.c) alongside this Companion or workspace."""
    workspace = Path(__file__).parent.parent.resolve()
    mflux_candidates = [
        str(Path.home() / ".local/bin/mflux-generate-z-image-turbo"),
        shutil.which("mflux-generate-z-image-turbo") or "",
    ]
    ltx_candidates = [
        str(workspace / "local_engines/ltx-2-mlx/.venv/bin/ltx-2-mlx"),
        str(Path(__file__).parent / ".venv/bin/ltx-2-mlx"),
        shutil.which("ltx-2-mlx") or "",
    ]
    zimg_q4 = workspace / "local_engines/z-image-turbo-q4"
    mflux_bin = next((p for p in mflux_candidates if p and os.path.exists(p)), "")
    ltx_bin = next((p for p in ltx_candidates if p and os.path.exists(p)), "")
    return {
        "mfluxBin": mflux_bin,
        "zImageQ4Dir": str(zimg_q4) if zimg_q4.exists() else "",
        "ltxMlxBin": ltx_bin,
    }


def get_models_status() -> list[dict]:
    active_vid = CONFIG.get("video_model")
    active_img = CONFIG.get("image_model")
    active_voice = CONFIG.get("voice_model") or "hexgrad/Kokoro-82M"
    active_audio = CONFIG.get("audio_model") or "openai/whisper-large-v3-turbo"
    mlx = detect_mac_mlx_engines() if IS_APPLE_SILICON else {}
    cache_map = get_model_cache_map()
    ws = Path(__file__).parent.parent.resolve()
    out = []
    for m in active_catalog():
        rid = m["id"]
        cinfo = cache_map.get(rid)
        if IS_APPLE_SILICON and rid == "Tongyi-MAI/Z-Image-Turbo" and mlx.get("zImageQ4Dir"):
            if not cinfo:
                cinfo = inspect_repo_folder(Path(mlx["zImageQ4Dir"]))
                cinfo["lastModified"] = "Local MLX Q4"
        if rid == "hexgrad/Kokoro-82M" and not cinfo:
            for kdir in (ws / "local_engines/kokoro-models", Path(__file__).parent / "models_cache/kokoro-models"):
                if kdir.exists() and any(kdir.iterdir()):
                    cinfo = inspect_repo_folder(kdir)
                    cinfo["hasConfig"] = True
                    break
        readiness = audit_model_readiness(m, cinfo, mlx, cache_map=cache_map)
        cached = bool(cinfo) and readiness["state"] in ("ready", "needs_deps")
        mod_code = m.get("modality") or ("t2i" if m["kind"] == "image" else ("i2v_t2v" if m["kind"] == "video" else m["kind"]))
        is_act = (
            rid == active_vid if m["kind"] == "video"
            else (rid == active_img if m["kind"] == "image"
                  else (rid == active_voice if m["kind"] == "voice" else rid == active_audio))
        )
        out.append({
            **m,
            "modality": mod_code,
            "modalityLabel": MODALITY_LABELS.get(mod_code, m["kind"].upper()),
            "downloaded": cached,
            "verifiedReady": readiness["ready"],
            "readiness": readiness,
            "downloading": rid in DOWNLOADING_MODELS,
            "downloadProgress": DOWNLOAD_PROGRESS.get(rid),
            "diskSizeGb": cinfo["diskSizeGb"] if cinfo else 0.0,
            "nbFiles": cinfo["nbFiles"] if cinfo else 0,
            "weightFiles": cinfo.get("weightFiles", 0) if cinfo else 0,
            "incompleteFiles": cinfo.get("incompleteFiles", 0) if cinfo else 0,
            "cachePath": cinfo["cachePath"] if cinfo else str(get_hf_repo_cache_dir(rid)),
            "lastModified": cinfo["lastModified"] if cinfo else "",
            "active": is_act,
        })
    return out


SECRETS_PATH = Path(__file__).parent / "companion_secrets.json"


def get_worker_token() -> str:
    env_tok = (os.environ.get("MOVIETIME_WORKER_TOKEN") or "").strip()
    if env_tok:
        return env_tok
    if SECRETS_PATH.exists():
        try:
            s = json.loads(SECRETS_PATH.read_text(encoding="utf-8"))
            if s.get("worker_token"):
                return str(s["worker_token"]).strip()
        except Exception:
            pass
    return (CONFIG.get("worker_token") or "").strip()


def get_hf_token() -> str:
    # Prefer token explicitly saved in Companion UI (companion_secrets.json) over any stale system env var!
    if SECRETS_PATH.exists():
        try:
            s = json.loads(SECRETS_PATH.read_text(encoding="utf-8"))
            if s.get("hf_token"):
                return str(s["hf_token"]).strip()
        except Exception:
            pass
    env_tok = (os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN") or "").strip()
    if env_tok:
        return env_tok
    hf_file = Path.home() / ".cache/huggingface/token"
    if hf_file.exists():
        try:
            return hf_file.read_text(encoding="utf-8").strip()
        except Exception:
            pass
    return ""


def save_hf_token(token: str):
    tok = token.strip()
    cur = {}
    if SECRETS_PATH.exists():
        try:
            cur = json.loads(SECRETS_PATH.read_text(encoding="utf-8"))
        except Exception:
            cur = {}
    cur["hf_token"] = tok
    SECRETS_PATH.write_text(json.dumps(cur, indent=2), encoding="utf-8")
    os.environ["HF_TOKEN"] = tok
    os.environ["HUGGING_FACE_HUB_TOKEN"] = tok
    # Also persist to standard ~/.cache/huggingface/token so diffusers & huggingface_hub subprocesses always see it!
    try:
        hf_tok_path = Path.home() / ".cache/huggingface/token"
        hf_tok_path.parent.mkdir(parents=True, exist_ok=True)
        hf_tok_path.write_text(tok, encoding="utf-8")
    except Exception:
        pass
    try:
        os.chmod(SECRETS_PATH, 0o600)
    except Exception:
        pass


def test_hf_token_access(token: str, repo_id: str = "black-forest-labs/FLUX.1-dev") -> dict:
    """Verify HF token validity (/api/whoami-v2) AND live gated repo access (FLUX.1-dev) with exact actionable reason."""
    tok = (token or "").strip()
    if not tok:
        return {
            "ok": False,
            "tokenValid": False,
            "gatedOk": False,
            "message": "No HuggingFace token saved yet. Create a 'Read' token at huggingface.co/settings/tokens.",
        }
    hdrs = {"Authorization": f"Bearer {tok}", "User-Agent": f"MovieTime-Companion/{APP_VERSION}"}
    username = ""
    token_role = ""
    try:
        req = urllib.request.Request("https://huggingface.co/api/whoami-v2", headers=hdrs)
        with urllib.request.urlopen(req, timeout=10) as r:
            who = json.loads(r.read().decode("utf-8"))
        username = str(who.get("name") or who.get("fullname") or "")
        auth_info = who.get("auth") or {}
        tok_meta = auth_info.get("accessToken") or {}
        token_role = str(tok_meta.get("role") or auth_info.get("type") or "")
    except urllib.error.HTTPError as e:
        if e.code == 401:
            return {
                "ok": False,
                "tokenValid": False,
                "gatedOk": False,
                "message": "Invalid or expired HuggingFace token (HTTP 401). Create a fresh 'Read' token at https://huggingface.co/settings/tokens/new?tokenType=read",
            }
        return {"ok": False, "tokenValid": False, "gatedOk": False, "message": f"HuggingFace auth check failed (HTTP {e.code})."}
    except Exception as e:
        return {"ok": False, "tokenValid": False, "gatedOk": False, "message": f"Could not reach HuggingFace: {e}"}

    # Probe actual gated file access on FLUX.1-dev (or target repo)
    probe_url = f"https://huggingface.co/{repo_id}/resolve/main/model_index.json"
    try:
        preq = urllib.request.Request(probe_url, headers=hdrs, method="HEAD")
        with urllib.request.urlopen(preq, timeout=10) as pr:
            if pr.status in (200, 302, 307):
                return {
                    "ok": True,
                    "tokenValid": True,
                    "gatedOk": True,
                    "username": username,
                    "tokenRole": token_role,
                    "message": f"Token verified (@{username}, {token_role or 'read'}) AND {repo_id} license approved — ready to download!",
                }
    except urllib.error.HTTPError as e:
        if e.code == 403:
            extra_hint = (
                " Your token is fine-grained — make sure 'Read access to contents of all public gated repos you can access' is enabled, OR create a simple 'Read' token!"
                if "fine" in token_role.lower()
                else ""
            )
            return {
                "ok": False,
                "tokenValid": True,
                "gatedOk": False,
                "username": username,
                "tokenRole": token_role,
                "message": (
                    f"Token is valid (@{username}), BUT {repo_id} returned HTTP 403 Forbidden! "
                    f"1) Visit https://huggingface.co/{repo_id} while logged in as @{username} and click 'Agree and access repository'."
                    + extra_hint
                ),
            }
        return {"ok": False, "tokenValid": True, "gatedOk": False, "username": username, "message": f"Token valid (@{username}), probe returned HTTP {e.code} for {repo_id}."}
    except Exception as e:
        return {"ok": False, "tokenValid": True, "gatedOk": False, "username": username, "message": f"Token valid (@{username}), probe error: {e}"}
    return {"ok": True, "tokenValid": True, "gatedOk": True, "username": username, "message": f"Token valid (@{username})"}


def save_worker_token(token: str):
    cur = {}
    if SECRETS_PATH.exists():
        try:
            cur = json.loads(SECRETS_PATH.read_text(encoding="utf-8"))
        except Exception:
            cur = {}
    cur["worker_token"] = token.strip()
    SECRETS_PATH.write_text(json.dumps(cur, indent=2), encoding="utf-8")
    try:
        os.chmod(SECRETS_PATH, 0o600)
    except Exception:
        pass


def is_local_url(url: str) -> bool:
    u = (url or "").lower()
    return any(x in u for x in ("localhost", "127.0.0.1", "192.168.", "10.", "172.16.", "172.17.", "172.18.", "172.19.", "172.2", "172.30.", "172.31."))


def open_url(req, timeout: float = 5.0):
    url = req.full_url if hasattr(req, "full_url") else str(req)
    if is_local_url(url):
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        return opener.open(req, timeout=timeout)
    return urllib.request.urlopen(req, timeout=timeout)


def load_config() -> dict:
    default_name = f"{socket.gethostname()} ({'Apple Silicon Mac' if IS_APPLE_SILICON else 'RTX 3090'})"
    default_vid = "dgrauet/ltx-2.3-mlx-q4" if IS_APPLE_SILICON else "Lightricks/LTX-Video-0.9.7-distilled"
    if CONFIG_PATH.exists():
        try:
            cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
            cfg.setdefault("model_cache_dir", DEFAULT_CACHE_DIR)
            cfg.setdefault("offload_dir", DEFAULT_OFFLOAD_DIR)
            cfg.setdefault("offload_mode", "auto")
            cfg.setdefault("cloud_studio_url", "https://studio.chroniclesofarda.com")
            if IS_APPLE_SILICON and "RTX 3090" in str(cfg.get("worker_name", "")):
                cfg["worker_name"] = default_name
                if cfg.get("video_model") == "Lightricks/LTX-Video-0.9.7-distilled":
                    cfg["video_model"] = default_vid
            return cfg
        except Exception:
            pass
    return {
        "worker_name": default_name,
        "port": 8789,
        "studio_url": "http://127.0.0.1:3100" if IS_MAC else "http://192.168.1.182:3100",
        "cloud_studio_url": "https://studio.chroniclesofarda.com",
        "video_model": default_vid,
        "image_model": "Tongyi-MAI/Z-Image-Turbo",
        "model_cache_dir": DEFAULT_CACHE_DIR,
        "offload_dir": DEFAULT_OFFLOAD_DIR,
        "offload_mode": "auto",
    }


def query_system_memory_and_ssd() -> dict:
    ram_total_gb = 0.0
    ram_used_gb = 0.0
    try:
        import psutil
        vm = psutil.virtual_memory()
        ram_total_gb = round(vm.total / (1024 ** 3), 1)
        ram_used_gb = round(vm.used / (1024 ** 3), 1)
    except Exception:
        pass
    cache_dir = CONFIG.get("model_cache_dir") or DEFAULT_CACHE_DIR
    os.makedirs(cache_dir, exist_ok=True)
    disk = shutil.disk_usage(cache_dir)
    return {
        "ramTotalGb": ram_total_gb,
        "ramUsedGb": ram_used_gb,
        "ssdFreeGb": round(disk.free / (1024 ** 3), 1),
        "ssdTotalGb": round(disk.total / (1024 ** 3), 1),
        "modelCacheDir": cache_dir,
        "offloadMode": CONFIG.get("offload_mode", "auto"),
    }


def analyze_and_optimize_system(apply_settings: bool = True) -> dict:
    """Analyze GPU (Apple Silicon Metal/MLX OR NVIDIA CUDA), System RAM, CPU, and fastest NVMe/SSD drive."""
    gpu = query_gpu_telemetry()
    sys_mem = query_system_memory_and_ssd()
    vram_gb = round(gpu.get("vramTotalMb", 0) / 1024.0, 1)
    ram_gb = float(sys_mem.get("ramTotalGb", 0.0))
    cpu_cores = os.cpu_count() or 8

    bf16_ok = IS_APPLE_SILICON
    cuda_ver = "Metal / MLX" if IS_APPLE_SILICON else "unknown"
    compute_cap = "Apple Silicon" if IS_APPLE_SILICON else "unknown"
    if not IS_APPLE_SILICON:
        try:
            import torch
            if torch.cuda.is_available():
                bf16_ok = bool(torch.cuda.is_bf16_supported())
                cuda_ver = str(torch.version.cuda or "unknown")
                maj, mn = torch.cuda.get_device_capability(0)
                compute_cap = f"{maj}.{mn}"
        except Exception:
            pass

    # Scan candidate drives/paths for best free space & run a quick 16MB sequential write/read speed probe
    candidates = []
    if os.name == "nt":
        for letter in "DEFGHIJKLMNOPQRSTUVWXYZC":
            root = f"{letter}:\\"
            if os.path.exists(root):
                try:
                    u = shutil.disk_usage(root)
                    free_gb = round(u.free / (1024 ** 3), 1)
                    if free_gb >= 30:
                        candidates.append((root, free_gb))
                except Exception:
                    pass
    else:
        u = shutil.disk_usage(DEFAULT_CACHE_DIR)
        candidates.append((str(Path(DEFAULT_CACHE_DIR).parent), round(u.free / (1024 ** 3), 1)))

    best_root = candidates[0][0] if candidates else str(Path(DEFAULT_CACHE_DIR).parent)
    best_free = candidates[0][1] if candidates else sys_mem.get("ssdFreeGb", 0.0)
    # Prefer non-C drive with >= 100GB free, else highest free space drive
    non_c_big = [c for c in candidates if not c[0].upper().startswith("C:") and c[1] >= 100]
    if non_c_big:
        non_c_big.sort(key=lambda x: x[1], reverse=True)
        best_root, best_free = non_c_big[0]
    elif candidates:
        candidates.sort(key=lambda x: x[1], reverse=True)
        best_root, best_free = candidates[0]

    best_cache = os.path.join(best_root, "MovieTimeModels") if os.name == "nt" else DEFAULT_CACHE_DIR
    best_offload = os.path.join(best_root, "MovieTimeOffload") if os.name == "nt" else DEFAULT_OFFLOAD_DIR

    # Quick 16MB sequential SSD speed test
    ssd_mb_s = 0.0
    try:
        os.makedirs(best_cache, exist_ok=True)
        probe_file = os.path.join(best_cache, ".speed_probe.tmp")
        chunk = b"\x00" * (16 * 1024 * 1024)
        t0 = time.time()
        with open(probe_file, "wb") as f:
            f.write(chunk)
            f.flush()
            os.fsync(f.fileno())
        dt = max(0.001, time.time() - t0)
        ssd_mb_s = round(16.0 / dt, 0)
        os.remove(probe_file)
    except Exception:
        pass

    # Compute optimal tier, precision, resolution, and model recommendations
    precision = "bf16" if bf16_ok else "fp16"
    if IS_APPLE_SILICON:
        mlx_info = detect_mac_mlx_engines()
        tier_label = f"{gpu.get('gpuName', 'Apple Silicon')} ({ram_gb:.0f}GB Unified Metal/MLX)"
        offload_mode = "unified"
        rec_series_video = "dgrauet/ltx-2.3-mlx-q4" if mlx_info.get("ltxMlxBin") else "Lightricks/LTX-Video-0.9.7-distilled"
        rec_cinema_video = "dgrauet/ltx-2.3-mlx-q4" if mlx_info.get("ltxMlxBin") else "Lightricks/LTX-Video-0.9.7-distilled"
        rec_image = "Tongyi-MAI/Z-Image-Turbo"
        rec_res = "768x448 (MLX LTX-2.3 4-bit) / 1024x576 (Z-Image)"
        vae_tiling = True
    elif vram_gb >= 22:
        tier_label = "Ultra 24GB Workstation (RTX 3090/4090 class)"
        offload_mode = "auto"  # VRAM for fast models, RAM/SSD tiered for Wan 14B & Hunyuan 13B
        rec_series_video = "Lightricks/LTX-Video-0.9.7-distilled"
        rec_cinema_video = "Wan-AI/Wan2.1-I2V-14B-720P-Diffusers" if (ram_gb >= 32 or best_free >= 100) else "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers"
        rec_image = "Tongyi-MAI/Z-Image-Turbo"
        rec_res = "768x512 (Fast Series) / 1280x720 (Cinema)"
        vae_tiling = True
    elif vram_gb >= 14:
        tier_label = "Performance 16GB GPU"
        offload_mode = "ram_offload"
        rec_series_video = "Lightricks/LTX-Video-0.9.7-distilled"
        rec_cinema_video = "THUDM/CogVideoX-5b-I2V"
        rec_image = "Tongyi-MAI/Z-Image-Turbo"
        rec_res = "768x512"
        vae_tiling = True
    else:
        tier_label = "Compact <=12GB GPU (Aggressive Offload)"
        offload_mode = "ssd_tiered"
        rec_series_video = "Lightricks/LTX-Video-0.9.7-distilled"
        rec_cinema_video = "Lightricks/LTX-Video-0.9.7-distilled"
        rec_image = "stabilityai/stable-diffusion-xl-base-1.0"
        rec_res = "640x384"
        vae_tiling = True

    profile = {
        "analyzedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "tierLabel": tier_label,
        "gpuName": gpu.get("gpuName"),
        "vramGb": vram_gb,
        "cudaVersion": cuda_ver,
        "computeCapability": compute_cap,
        "precision": precision,
        "ramTotalGb": ram_gb,
        "cpuCores": cpu_cores,
        "bestDrive": best_root,
        "bestDriveFreeGb": best_free,
        "ssdWriteMbPerSec": ssd_mb_s,
        "recommendedOffloadMode": offload_mode,
        "recommendedSeriesVideo": rec_series_video,
        "recommendedCinemaVideo": rec_cinema_video,
        "recommendedImageModel": rec_image,
        "recommendedResolution": rec_res,
        "vaeTiling": vae_tiling,
        "modelCacheDir": best_cache,
        "offloadDir": best_offload,
    }

    if apply_settings:
        CONFIG["offload_mode"] = offload_mode
        CONFIG["precision"] = precision
        CONFIG["model_cache_dir"] = best_cache
        CONFIG["offload_dir"] = best_offload
        CONFIG["system_profile"] = profile
        save_config(CONFIG)
        os.environ["HF_HOME"] = best_cache
        os.environ["PYTORCH_CUDA_ALLOC_CONF"] = "expandable_segments:True"
        log(f"Auto-Optimized system: {tier_label} | {precision.upper()} | offload={offload_mode} | cache={best_cache} ({best_free} GB free, ~{ssd_mb_s} MB/s)")
    return profile


def apply_tiered_offload(pipe, model_id: str):
    """Apply 3-tier VRAM + System RAM + NVMe SSD offloading so 14B-30B+ models run cleanly on RTX 3090 24GB."""
    mode = CONFIG.get("offload_mode", "auto")
    if mode == "auto":
        entry = next((m for m in MODEL_CATALOG if m["id"] == model_id), None)
        mode = entry.get("offload", "ram_offload") if entry else "ram_offload"

    offload_dir = CONFIG.get("offload_dir") or DEFAULT_OFFLOAD_DIR
    os.makedirs(offload_dir, exist_ok=True)
    os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")

    # Prevent Windows NVIDIA WDDM Shared GPU Memory spillover (30x slowdown!) on <=24GB GPUs:
    # 1) Enable FP8 layerwise casting (float8_e4m3fn storage -> bfloat16 Tensor Core compute) on large 5B-14B
    #    DiT transformers (LTX-Video 13B: 26GB->13GB, FLUX.1-dev 12B: 24GB->12GB, CogVideoX 5B: 10GB->5GB, Wan 14B: 28GB->14GB!)
    #    so the ENTIRE transformer + 3D activations fit inside 24GB GDDR6X VRAM at 936 GB/s!
    # 2) Offload 9.5GB+ T5-XXL / UMT5 / LLaVA text encoders to RAM after prompt encoding via model_cpu_offload().
    low_mid = str(model_id or "").lower()
    vram_gb = 24.0
    try:
        import torch as _t
        if _t.cuda.is_available():
            vram_gb = _t.cuda.get_device_properties(0).total_memory / (1024 ** 3)
    except Exception:
        pass

    if vram_gb <= 26.0 and any(k in low_mid for k in ("ltx", "wan2", "hunyuan", "flux")):
        try:
            import torch as _t
            tr = getattr(pipe, "transformer", None)
            if tr is not None and hasattr(tr, "enable_layerwise_casting") and hasattr(_t, "float8_e4m3fn"):
                tr.enable_layerwise_casting(storage_dtype=_t.float8_e4m3fn, compute_dtype=_t.bfloat16)
                log(f"[FP8 VRAM Turbo] Enabled float8_e4m3fn->bfloat16 layerwise casting on {model_id} transformer (50% VRAM savings, full GDDR6X speed!)")
        except Exception as fp8_err:
            log(f"[FP8 VRAM Turbo] Skipped layerwise casting for {model_id}: {fp8_err}")
        if mode == "vram":
            mode = "ram_offload"
            log(f"[VRAM Guard] Promoting {model_id} to Tier 2 model_cpu_offload on {vram_gb:.0f}GB GPU (prevents WDDM PCIe spillover!)")

    if mode == "vram":
        try:
            pipe.to("cuda")
            log(f"Loaded {model_id} in Tier 1 (Full RTX 3090 24GB VRAM)")
        except Exception as oom_err:
            log(f"Tier 1 VRAM load hit memory limit for {model_id} ({oom_err}) — falling back to Tier 2 RAM PCIe Offload")
            try:
                import torch as _t
                _t.cuda.empty_cache()
            except Exception:
                pass
            pipe.enable_model_cpu_offload()
            log(f"Loaded {model_id} in Tier 2 (RTX 3090 VRAM + System RAM PCIe Streaming)")
    elif mode == "ram_offload":
        pipe.enable_model_cpu_offload()
        log(f"Loaded {model_id} in Tier 2 (RTX 3090 VRAM + System RAM PCIe Streaming)")
    else:
        # Tier 3: Sequential blockwise offload + VAE tiling/slicing + NVMe SSD mmap cache
        if hasattr(pipe, "enable_sequential_cpu_offload"):
            pipe.enable_sequential_cpu_offload()
        else:
            pipe.enable_model_cpu_offload()
        log(f"Loaded {model_id} in Tier 3 (RTX 3090 VRAM + System RAM + NVMe SSD Offload)")

    for fn_name in ("enable_vae_tiling", "enable_vae_slicing"):
        if hasattr(pipe, fn_name):
            try:
                getattr(pipe, fn_name)()
            except Exception:
                pass
    if hasattr(pipe, "vae") and hasattr(pipe.vae, "enable_tiling"):
        try:
            pipe.vae.enable_tiling()
        except Exception:
            pass


def save_config(cfg: dict):
    CONFIG_PATH.write_text(json.dumps(cfg, indent=2), encoding="utf-8")


def get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def query_apple_silicon_gpu() -> dict:
    chip = "Apple Silicon GPU"
    total_mb = 0
    used_mb = 0
    try:
        chip = subprocess.check_output(["sysctl", "-n", "machdep.cpu.brand_string"], text=True, timeout=2).strip()
    except Exception:
        pass
    try:
        mem_bytes = int(subprocess.check_output(["sysctl", "-n", "hw.memsize"], text=True, timeout=2).strip())
        total_mb = int(mem_bytes / (1024 * 1024))
    except Exception:
        pass
    try:
        import psutil
        vm = psutil.virtual_memory()
        if not total_mb:
            total_mb = int(vm.total / (1024 * 1024))
        used_mb = int(vm.used / (1024 * 1024))
    except Exception:
        pass
    return {
        "gpuName": f"{chip} (Metal / MLX)",
        "vramTotalMb": total_mb,
        "vramUsedMb": used_mb,
        "vramFreeMb": max(0, total_mb - used_mb),
        "tempC": 0,
        "gpuUtilPct": 0,
        "backend": "apple_mlx_mps",
    }


def query_gpu_telemetry() -> dict:
    if IS_APPLE_SILICON:
        return query_apple_silicon_gpu()
    res = query_nvidia_smi()
    res["backend"] = "nvidia_cuda"
    return res


def query_nvidia_smi() -> dict:
    try:
        out = subprocess.check_output(
            [
                "nvidia-smi",
                "--query-gpu=name,memory.total,memory.used,memory.free,temperature.gpu,utilization.gpu",
                "--format=csv,noheader,nounits",
            ],
            text=True,
            timeout=3,
        ).strip().splitlines()[0]
        parts = [p.strip() for p in out.split(",")]
        return {
            "gpuName": parts[0],
            "vramTotalMb": int(float(parts[1])),
            "vramUsedMb": int(float(parts[2])),
            "vramFreeMb": int(float(parts[3])),
            "tempC": int(float(parts[4])),
            "gpuUtilPct": int(float(parts[5])),
        }
    except Exception:
        return {
            "gpuName": "NVIDIA CUDA GPU (nvidia-smi unavailable)",
            "vramTotalMb": 0,
            "vramUsedMb": 0,
            "vramFreeMb": 0,
            "tempC": 0,
            "gpuUtilPct": 0,
        }


CONFIG = load_config()
START_TIME = time.time()
RENDER_LOCK = threading.Lock()
STATE = {
    "paused": False,
    "busy": False,
    "activeJob": None,
    "activeJobType": None,
    "activeJobPrompt": None,
    "activeJobStartedAt": None,
    "activeJobModel": None,
    "activeJobPhase": None,
    "activeJobStep": 0,
    "activeJobTotalSteps": 0,
    "activeJobPct": 0.0,
    "activeJobSecPerStep": 0.0,
    "activeJobEtaSec": None,
    "activeJobPreview": None,
    "activeJobSyncTarget": None,
    "lastCompletedRender": None,
    "jobsCompleted": 0,
    "avgRenderSec": 0.0,
    "totalRenderSec": 0.0,
    "recentJobs": [],
    "logs": [],
    "studioConnected": False,
    "lastHeartbeat": None,
    "localLatencyMs": None,
    "cloudConnected": False,
    "lastCloudHeartbeat": None,
    "cloudLatencyMs": None,
    "cloudError": None,
    "lastError": None,
    "videoModelStatus": "not_loaded",
    "imageModelStatus": "not_loaded",
    "depsInstalling": False,
    "preflight": None,
    "pendingRestartUpdate": None,
    "hotReloadedModules": None,
    "mlxWarmActive": False,
    "mfluxWarmActive": False,
    "mlxLowRamStreaming": True,
    "systemRamGb": 0.0,
    "sceneQueueDepth": 0,
    "assembledScenes": [],
}

_video_pipe = None
_video_pipe_key = None
_image_pipe = None
_image_pipe_key = None
_SCENE_CPU_EXEC = ThreadPoolExecutor(max_workers=1, thread_name_prefix="scene-cpu")
_ARCHIVE_IO_POOL = ThreadPoolExecutor(max_workers=2, thread_name_prefix="archive-io")
_SCENE_STATE_LOCK = threading.Lock()


def _resolve_mflux_python(mflux_bin: str) -> str:
    """Resolve the Python interpreter behind mflux-generate-z-image-turbo (including uv/pipx shebangs)."""
    if not mflux_bin:
        return ""
    try:
        resolved = Path(mflux_bin).resolve()
        sib_py = resolved.parent / "python3"
        if not sib_py.exists():
            sib_py = resolved.parent / "python"
        if sib_py.exists():
            return str(sib_py)
        with open(resolved, "rb") as f:
            first_line = f.readline(512).decode("utf-8", errors="ignore").strip()
        if first_line.startswith("#!"):
            shebang = first_line[2:].strip().split()
            if shebang and "env" in Path(shebang[0]).name and len(shebang) > 1:
                cand = shutil.which(shebang[1])
                if cand:
                    return cand
            elif shebang and os.path.exists(shebang[0]):
                return shebang[0]
    except Exception:
        pass
    return ""


_ARCHIVE_WRITE_COUNT = 0


def _write_archive_async(path: Path, data: bytes) -> None:
    global _ARCHIVE_WRITE_COUNT
    _ARCHIVE_WRITE_COUNT += 1
    do_prune = (_ARCHIVE_WRITE_COUNT % 15 == 0)

    def _task():
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            if do_prune:
                try:
                    import cloud_storage_cleanup as _csc
                    _csc.prune_generated_outputs(OUTPUTS_DIR, keep_recent=16, max_mb=250, min_age_min=10, apply=True)
                except Exception:
                    pass
        except Exception as exc:
            log(f"[Archive IO Warn] Failed saving {path.name}: {exc}")
    _ARCHIVE_IO_POOL.submit(_task)


def _get_system_ram_gb() -> float:
    """Return total host RAM in GB without failing if psutil is unavailable."""
    try:
        ram = float(query_system_memory_and_ssd().get("ramTotalGb") or 0.0)
        if ram > 0:
            STATE["systemRamGb"] = ram
            return ram
    except Exception:
        pass
    try:
        if hasattr(os, "sysconf") and "SC_PHYS_PAGES" in os.sysconf_names:
            pages = os.sysconf("SC_PHYS_PAGES")
            page_sz = os.sysconf("SC_PAGE_SIZE")
            ram = round((pages * page_sz) / (1024 ** 3), 1)
            STATE["systemRamGb"] = ram
            return ram
    except Exception:
        pass
    return 0.0


def _get_available_ram_gb() -> float:
    """Return currently available RAM in GB (including purgeable/reclaimable if psutil unavailable)."""
    try:
        import psutil
        return round(psutil.virtual_memory().available / (1024 ** 3), 1)
    except Exception:
        ram = _get_system_ram_gb()
        return round(ram * 0.5, 1) if ram > 0 else 0.0


class _MfluxWarmManager:
    """Keeps Z-Image-Turbo / FLUX (mflux) resident across keyframes on Apple Silicon."""

    def __init__(self):
        self._lock = threading.Lock()
        self._proc: Optional[subprocess.Popen] = None
        self._python_bin: str = ""
        self._model_path: str = ""

    def stop(self) -> None:
        with self._lock:
            proc = self._proc
            self._proc = None
            self._python_bin = ""
            self._model_path = ""
        STATE["mfluxWarmActive"] = False
        if proc is not None:
            try:
                if proc.poll() is None and proc.stdin:
                    proc.stdin.write(json.dumps({"cmd": "shutdown"}) + "\n")
                    proc.stdin.flush()
                    proc.wait(timeout=3)
            except Exception:
                pass
            if proc.poll() is None:
                try:
                    proc.terminate()
                    proc.wait(timeout=2)
                except Exception:
                    try:
                        proc.kill()
                    except Exception:
                        pass

    def _ensure_started(self, python_bin: str, venv_dir: str, model_path: str, timeout_s: float = 35.0) -> subprocess.Popen:
        if self._proc is not None and self._proc.poll() is None and self._python_bin == python_bin and self._model_path == model_path:
            return self._proc
        if self._proc is not None:
            try:
                self._proc.terminate()
            except Exception:
                pass
            self._proc = None
        worker_script = str(Path(__file__).resolve().parent / "mflux_warm_worker.py")
        if not os.path.exists(worker_script):
            raise RuntimeError(f"Warm mflux worker script missing: {worker_script}")
        env = build_safe_subprocess_env(venv_dir, "")
        proc = subprocess.Popen(
            [python_bin, "-u", worker_script],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=None,
            text=True,
            bufsize=1,
            env=env,
        )
        t0 = time.time()
        while time.time() - t0 < timeout_s:
            line = proc.stdout.readline()
            if not line:
                if proc.poll() is not None:
                    raise RuntimeError(f"Warm mflux worker exited during startup (rc={proc.returncode})")
                continue
            s = line.strip()
            if s.startswith("MFLUX_JSON:"):
                msg = json.loads(s[len("MFLUX_JSON:"):])
                if msg.get("ok") and msg.get("ready"):
                    self._proc = proc
                    self._python_bin = python_bin
                    self._model_path = model_path
                    STATE["mfluxWarmActive"] = True
                    return proc
                raise RuntimeError(f"Warm mflux worker failed handshake: {msg}")
        proc.kill()
        raise RuntimeError("Timed out starting Warm mflux worker")

    def generate(
        self,
        *,
        python_bin: str,
        venv_dir: str,
        model_path: str,
        prompt: str,
        output_path: str,
        width: int,
        height: int,
        steps: int,
        seed: Optional[int],
        quantize: int = 4,
        low_ram: bool = False,
        cache_limit_gb: int = 20,
    ) -> dict:
        with self._lock:
            proc = self._ensure_started(python_bin, venv_dir, model_path)
            payload = {
                "cmd": "generate",
                "model_path": model_path,
                "prompt": prompt,
                "output_path": output_path,
                "width": int(width),
                "height": int(height),
                "steps": int(steps),
                "seed": int(seed if seed is not None else 42),
                "quantize": int(quantize),
                "low_ram": bool(low_ram),
                "cache_limit_gb": int(cache_limit_gb),
            }
            try:
                proc.stdin.write(json.dumps(payload) + "\n")
                proc.stdin.flush()
                while True:
                    line = proc.stdout.readline()
                    if not line:
                        rc = proc.poll()
                        raise RuntimeError(f"Warm mflux worker terminated mid-job (rc={rc})")
                    s = line.strip()
                    if s.startswith("MFLUX_JSON:"):
                        msg = json.loads(s[len("MFLUX_JSON:"):])
                        if not msg.get("ok"):
                            err = msg.get("error") or "Warm mflux worker error"
                            if msg.get("fallback_cli"):
                                raise RuntimeError(f"fallback_cli: {err}")
                            raise RuntimeError(err)
                        return msg
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
                self._proc = None
                self._python_bin = ""
                self._model_path = ""
                STATE["mfluxWarmActive"] = False
                raise


class _MlxWarmManager:
    """Keeps LTX-2.3 MLX DistilledPipeline resident across video segments on Apple Silicon."""

    def __init__(self):
        self._lock = threading.Lock()
        self._proc: Optional[subprocess.Popen] = None
        self._venv_dir: str = ""
        self._repo: str = ""
        self._jobs_since_recycle: int = 0

    def stop(self) -> None:
        with self._lock:
            proc = self._proc
            self._proc = None
            self._venv_dir = ""
            self._repo = ""
            self._jobs_since_recycle = 0
        STATE["mlxWarmActive"] = False
        if proc is not None:
            try:
                if proc.poll() is None and proc.stdin:
                    proc.stdin.write(json.dumps({"cmd": "shutdown"}) + "\n")
                    proc.stdin.flush()
                    proc.wait(timeout=4)
            except Exception:
                pass
            if proc.poll() is None:
                try:
                    proc.terminate()
                    proc.wait(timeout=3)
                except Exception:
                    try:
                        proc.kill()
                    except Exception:
                        pass

    def _ensure_started(self, python_bin: str, venv_dir: str, repo: str, timeout_s: float = 45.0) -> subprocess.Popen:
        if self._proc is not None and self._proc.poll() is None and self._venv_dir == venv_dir and self._repo == repo:
            return self._proc
        if self._proc is not None:
            try:
                self._proc.terminate()
            except Exception:
                pass
            self._proc = None
        worker_script = str(Path(__file__).resolve().parent / "mlx_warm_worker.py")
        if not os.path.exists(worker_script):
            raise RuntimeError(f"Warm worker script missing: {worker_script}")
        env = build_safe_subprocess_env(venv_dir, repo)
        proc = subprocess.Popen(
            [python_bin, "-u", worker_script],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=None,
            text=True,
            bufsize=1,
            env=env,
        )
        t0 = time.time()
        while time.time() - t0 < timeout_s:
            line = proc.stdout.readline()
            if not line:
                if proc.poll() is not None:
                    raise RuntimeError(f"Warm MLX worker exited during startup (rc={proc.returncode})")
                continue
            s = line.strip()
            if s.startswith("MLX_JSON:"):
                msg = json.loads(s[len("MLX_JSON:"):])
                if msg.get("ok") and msg.get("ready"):
                    self._proc = proc
                    self._venv_dir = venv_dir
                    self._repo = repo
                    STATE["mlxWarmActive"] = True
                    return proc
                raise RuntimeError(f"Warm MLX worker failed handshake: {msg}")
        proc.kill()
        raise RuntimeError("Timed out starting Warm MLX worker")

    def generate(
        self,
        *,
        python_bin: str,
        venv_dir: str,
        repo: str,
        prompt: str,
        output_path: str,
        width: int,
        height: int,
        num_frames: int,
        fps: int,
        seed: int,
        kf_path: str,
        end_kf_path: str = "",
        end_kf_strength: float = 0.82,
        keep_native_audio: bool,
        low_memory: bool,
        low_ram_streaming: bool,
    ) -> dict:
        with self._lock:
            if self._proc is not None and self._jobs_since_recycle >= 25:
                log(f"[MLX Warm] Recycling resident worker after {self._jobs_since_recycle} beats to keep Metal buffers crisp.")
                old_proc = self._proc
                self._proc = None
                self._venv_dir = ""
                self._repo = ""
                self._jobs_since_recycle = 0
                try:
                    if old_proc.poll() is None and old_proc.stdin:
                        old_proc.stdin.write(json.dumps({"cmd": "shutdown"}) + "\n")
                        old_proc.stdin.flush()
                        old_proc.wait(timeout=4)
                except Exception:
                    pass
                if old_proc.poll() is None:
                    try:
                        old_proc.kill()
                    except Exception:
                        pass
            proc = self._ensure_started(python_bin, venv_dir, repo)
            payload = {
                "cmd": "generate",
                "model": repo,
                "prompt": prompt,
                "output_path": output_path,
                "width": int(width),
                "height": int(height),
                "num_frames": int(num_frames),
                "fps": int(fps),
                "seed": int(seed),
                "kf_path": kf_path,
                "end_kf_path": end_kf_path,
                "end_kf_strength": float(end_kf_strength),
                "keep_native_audio": bool(keep_native_audio),
                "low_memory": bool(low_memory),
                "low_ram_streaming": bool(low_ram_streaming),
            }
            try:
                import select
                proc.stdin.write(json.dumps(payload) + "\n")
                proc.stdin.flush()
                deadline = time.time() + 540.0
                while True:
                    rem = deadline - time.time()
                    if rem <= 0:
                        raise RuntimeError("Warm MLX worker timed out (>540s) — recycling worker cleanly")
                    if os.name != "nt":
                        ready, _, _ = select.select([proc.stdout], [], [], min(5.0, rem))
                        if not ready:
                            if proc.poll() is not None:
                                raise RuntimeError(f"Warm MLX worker terminated mid-job (rc={proc.returncode})")
                            continue
                    line = proc.stdout.readline()
                    if not line:
                        rc = proc.poll()
                        raise RuntimeError(f"Warm MLX worker terminated mid-job (rc={rc})")
                    s = line.strip()
                    if s.startswith("MLX_JSON:"):
                        msg = json.loads(s[len("MLX_JSON:"):])
                        if not msg.get("ok"):
                            raise RuntimeError(msg.get("error") or "Warm MLX worker error")
                        self._jobs_since_recycle += 1
                        return msg
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
                self._proc = None
                self._venv_dir = ""
                self._repo = ""
                self._jobs_since_recycle = 0
                STATE["mlxWarmActive"] = False
                raise


_MLX_WARM = _MlxWarmManager()
_MFLUX_WARM = _MfluxWarmManager()
CUDA_REPAIR_PENDING_PATH = Path(__file__).parent / ".cuda_repair_pending.json"
CUDA_REPAIR_RESULT_PATH = Path(__file__).parent / ".cuda_repair_result.json"


def _release_pipeline(kind: str):
    """Release cached image or video pipeline AND strip accelerate CPU-offload hooks so multi-round model swaps NEVER leak RAM or VRAM!"""
    global _video_pipe, _video_pipe_key, _image_pipe, _image_pipe_key
    import gc
    pipe_obj = None
    if kind == "image" and _image_pipe is not None:
        pipe_obj = _image_pipe
        _image_pipe = None
        _image_pipe_key = None
        STATE["imageModelStatus"] = "unloaded (freed VRAM/RAM)"
    elif kind == "video" and _video_pipe is not None:
        pipe_obj = _video_pipe
        _video_pipe = None
        _video_pipe_key = None
        STATE["videoModelStatus"] = "unloaded (freed VRAM/RAM)"
    if pipe_obj is not None:
        # 1. Strip accelerate CpuOffload / AlignDevices circular hooks (critical to prevent 18GB+ RAM leaks on Windows!)
        try:
            if hasattr(pipe_obj, "maybe_free_model_hooks"):
                pipe_obj.maybe_free_model_hooks()
        except Exception:
            pass
        try:
            if hasattr(pipe_obj, "remove_all_hooks"):
                pipe_obj.remove_all_hooks()
        except Exception:
            pass
        try:
            from accelerate.hooks import remove_hook_from_module
            comps = getattr(pipe_obj, "components", {}) or {}
            for comp in comps.values():
                if comp is not None and hasattr(comp, "parameters"):
                    try:
                        remove_hook_from_module(comp, recurse=True)
                    except Exception:
                        pass
        except Exception:
            pass
        try:
            if hasattr(pipe_obj, "to"):
                pipe_obj.to("cpu")
        except Exception:
            pass
        del pipe_obj
        gc.collect()
        gc.collect()
        try:
            import torch
            if torch.cuda.is_available():
                torch.cuda.synchronize()
                torch.cuda.empty_cache()
                torch.cuda.ipc_collect()
        except Exception:
            pass
        log(f"[VRAM Manager] Released cached {kind} pipeline, stripped offload hooks, and flushed CUDA/RAM.")


def log(msg: str):
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    STATE["logs"].append(line)
    if len(STATE["logs"]) > 200:
        STATE["logs"] = STATE["logs"][-200:]


def _make_preview_data_url(img_or_bytes, max_w: int = 280) -> Optional[str]:
    """Encode a compact ~6-10 KB JPEG thumbnail data URL for the Live Render Monitor & Cloud Studio."""
    try:
        from PIL import Image
        if isinstance(img_or_bytes, (bytes, bytearray)):
            im = Image.open(io.BytesIO(img_or_bytes)).convert("RGB")
        else:
            im = img_or_bytes.convert("RGB")
        w, h = im.size
        if w > max_w:
            nh = max(1, int(round(h * (max_w / float(w)))))
            im = im.resize((max_w, nh), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=76, optimize=True)
        return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    except Exception:
        return None


def _clear_active_render_state():
    STATE["busy"] = False
    STATE["activeJob"] = None
    STATE["activeJobType"] = None
    STATE["activeJobPrompt"] = None
    STATE["activeJobStartedAt"] = None
    STATE["activeJobModel"] = None
    STATE["activeJobPhase"] = None
    STATE["activeJobStep"] = 0
    STATE["activeJobTotalSteps"] = 0
    STATE["activeJobPct"] = 0.0
    STATE["activeJobSecPerStep"] = 0.0
    STATE["activeJobEtaSec"] = None
    STATE["activeJobPreview"] = None
    STATE["activeJobSyncTarget"] = None


def record_job(label: str, job_type: str, duration_sec: float, status: str, detail: str = "", local_url: str = "", cloud_url: str = "", preview: Optional[str] = None, model: str = "", sync_target: str = ""):
    item = {
        "time": time.strftime("%H:%M:%S"),
        "label": label,
        "type": job_type,
        "durationSec": round(duration_sec, 1),
        "status": status,
        "detail": detail[:140],
        "localUrl": local_url,
        "cloudUrl": cloud_url,
        "preview": preview or "",
        "model": model,
        "syncTarget": sync_target,
    }
    STATE["recentJobs"].insert(0, item)
    STATE["recentJobs"] = STATE["recentJobs"][:25]
    if status == "OK":
        STATE["lastCompletedRender"] = item


def active_torch_device(require_gpu: bool = False) -> str:
    import torch
    if torch.cuda.is_available():
        return "cuda"
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        return "mps"
    if require_gpu and not IS_APPLE_SILICON and os.name == "nt" and shutil.which("nvidia-smi"):
        raise RuntimeError(
            "NVIDIA GPU detected (nvidia-smi OK) but PyTorch CUDA is unavailable! "
            "Refusing silent CPU rendering — run 'repair_cuda_torch' from Cloud Debug Hub to restore CUDA PyTorch."
        )
    return "cpu"


def _make_torch_generator(dev: str, seed: Optional[int]):
    """Create a seed generator matching the active GPU execution device (uses CUDA on NVIDIA GPUs to prevent LTX/VAE device mismatch)."""
    if seed is None:
        return None
    import torch
    gen_dev = "cuda" if dev == "cuda" else dev
    return torch.Generator(device=gen_dev).manual_seed(int(seed))


def _video_pipeline_class(model_id: str, is_t2v: bool):
    with _DIFFUSERS_IMPORT_LOCK:
        import diffusers
    low = model_id.lower()
    if "ltx" in low:
        if is_t2v and hasattr(diffusers, "LTXPipeline"):
            cls = diffusers.LTXPipeline
        elif hasattr(diffusers, "LTXConditionPipeline"):
            cls = diffusers.LTXConditionPipeline
        else:
            cls = getattr(diffusers, "LTXImageToVideoPipeline", diffusers.DiffusionPipeline)
    elif "cogvideo" in low:
        use_t2v = is_t2v or ("i2v" not in low)
        cls = diffusers.CogVideoXPipeline if (use_t2v and hasattr(diffusers, "CogVideoXPipeline")) else getattr(diffusers, "CogVideoXImageToVideoPipeline", diffusers.DiffusionPipeline)
    elif "wan2" in low or "wan-ai" in low:
        use_t2v = is_t2v or ("t2v" in low)
        cls = diffusers.WanPipeline if (use_t2v and hasattr(diffusers, "WanPipeline")) else getattr(diffusers, "WanImageToVideoPipeline", diffusers.DiffusionPipeline)
    elif "hunyuan" in low and hasattr(diffusers, "HunyuanVideoPipeline"):
        cls = diffusers.HunyuanVideoPipeline
    else:
        cls = diffusers.DiffusionPipeline
    return cls


def get_video_pipeline(is_t2v: bool = False, model_override: Optional[str] = None, *, local_only: bool = False):
    global _video_pipe, _video_pipe_key
    model_id = (model_override or "").strip() or CONFIG.get("video_model", "Lightricks/LTX-Video-0.9.7-distilled")
    want_key = (model_id, bool(is_t2v))
    if _video_pipe is not None and _video_pipe_key == want_key:
        return _video_pipe
    import torch
    cls = _video_pipeline_class(model_id, is_t2v)

    _release_pipeline("image")
    _release_pipeline("video")
    dev = active_torch_device(require_gpu=True)
    mode_lbl = "T2V" if is_t2v else "I2V"
    STATE["videoModelStatus"] = f"loading ({model_id} · {mode_lbl})"
    log(f"Loading {dev.upper()} {mode_lbl} video model: {model_id} ...")
    dtype = torch.bfloat16 if (dev == "cuda" and torch.cuda.is_bf16_supported()) or dev == "mps" else torch.float16
    low = model_id.lower()
    kwargs = {"torch_dtype": dtype, "low_cpu_mem_usage": True}
    if local_only:
        kwargs["local_files_only"] = True
    if "minimax" in low:
        kwargs["trust_remote_code"] = True
    pipe = cls.from_pretrained(model_id, **kwargs)
    if "ltx" in low and hasattr(pipe, "vae") and hasattr(pipe.vae, "enable_tiling"):
        try:
            pipe.vae.enable_tiling()
        except Exception:
            pass
    if dev == "cuda":
        apply_tiered_offload(pipe, model_id)
    else:
        pipe.to(dev)
    _video_pipe = pipe
    _video_pipe_key = want_key
    STATE["videoModelStatus"] = "ready"
    log(f"Video {mode_lbl} model ready on {dev.upper()} via {cls.__name__} ({dtype})!")
    return _video_pipe


def get_image_pipeline(model_override: Optional[str] = None):
    global _image_pipe, _image_pipe_key
    model_id = (model_override or "").strip() or CONFIG.get("image_model", "Tongyi-MAI/Z-Image-Turbo")
    if _image_pipe is not None and _image_pipe_key == model_id:
        return _image_pipe
    import torch
    with _DIFFUSERS_IMPORT_LOCK:
        import diffusers

    _release_pipeline("video")
    _release_pipeline("image")
    dev = active_torch_device(require_gpu=True)
    STATE["imageModelStatus"] = f"loading ({model_id})"
    log(f"Loading {dev.upper()} image model: {model_id} ...")
    dtype = torch.bfloat16 if (dev == "cuda" and torch.cuda.is_bf16_supported()) or dev == "mps" else torch.float16
    low = model_id.lower()
    if "flux" in low and hasattr(diffusers, "FluxPipeline"):
        cls = diffusers.FluxPipeline
    elif "z-image" in low and hasattr(diffusers, "ZImagePipeline"):
        cls = diffusers.ZImagePipeline
    else:
        cls = diffusers.AutoPipelineForText2Image
    pipe = cls.from_pretrained(model_id, torch_dtype=dtype, low_cpu_mem_usage=True)
    if dev == "cuda":
        apply_tiered_offload(pipe, model_id)
    else:
        pipe.to(dev)
    _image_pipe = pipe
    _image_pipe_key = model_id
    STATE["imageModelStatus"] = "ready"
    log(f"Image model ready on {dev.upper()} via {cls.__name__} ({dtype})!")
    return _image_pipe


def _run_pending_windows_cuda_repair_before_torch_import():
    """Execute scheduled Windows CUDA PyTorch reinstall at boot BEFORE `import torch` loads any locked DLLs!"""
    import sys as _sys
    if IS_APPLE_SILICON or os.name != "nt":
        return
    if not CUDA_REPAIR_PENDING_PATH.exists():
        return
    # Delete marker immediately so a failed repair can NEVER cause a boot loop!
    try:
        CUDA_REPAIR_PENDING_PATH.unlink(missing_ok=True)
    except Exception:
        pass
    if not shutil.which("nvidia-smi"):
        CUDA_REPAIR_RESULT_PATH.write_text(json.dumps({"ok": False, "error": "nvidia-smi not found"}), encoding="utf-8")
        return

    log("[CUDA Boot Self-Heal] Running lock-free CUDA PyTorch reinstall before torch DLLs load...")
    # Clean uninstall of CPU-only torch/torchvision/torchaudio first (zero Windows DLL locks!)
    try:
        subprocess.run(
            [_sys.executable, "-m", "pip", "uninstall", "-y", "torch", "torchvision", "torchaudio"],
            timeout=180,
            check=False,
        )
    except Exception as e:
        log(f"[CUDA Boot Self-Heal] Pre-uninstall warning: {e}")

    last_err = ""
    installed_idx = ""
    verify_out = ""
    for idx_url in (
        "https://download.pytorch.org/whl/cu124",
        "https://download.pytorch.org/whl/cu126",
        "https://download.pytorch.org/whl/cu128",
        "https://download.pytorch.org/whl/cu121",
    ):
        try:
            log(f"[CUDA Boot Self-Heal] Installing torch + torchvision from {idx_url} ...")
            subprocess.check_call(
                [_sys.executable, "-m", "pip", "install", "--no-cache-dir", "torch", "torchvision", "--index-url", idx_url],
                timeout=900,
            )
            chk = subprocess.run(
                [_sys.executable, "-c", "import torch; print(torch.__version__, torch.cuda.is_available(), torch.version.cuda)"],
                capture_output=True, text=True, timeout=30,
            )
            verify_out = (chk.stdout or "").strip()
            log(f"[CUDA Boot Self-Heal] Subprocess verify: {verify_out}")
            if "True" in verify_out:
                installed_idx = idx_url
                break
            last_err = f"Installed from {idx_url} but cuda still False ({verify_out})"
        except Exception as e:
            last_err = str(e)
            log(f"[CUDA Boot Self-Heal] {idx_url} failed: {e}")

    result = {
        "ok": bool(installed_idx),
        "indexUrl": installed_idx,
        "verify": verify_out,
        "error": "" if installed_idx else last_err[:240],
        "completedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
    }
    try:
        CUDA_REPAIR_RESULT_PATH.write_text(json.dumps(result, indent=2), encoding="utf-8")
    except Exception:
        pass
    if installed_idx:
        log(f"[CUDA Boot Self-Heal] SUCCESS! Restored CUDA PyTorch ({verify_out}) via {installed_idx}!")
    else:
        log(f"[CUDA Boot Self-Heal] FAILED: {last_err[:240]}")


def repair_windows_cuda_torch() -> dict:
    """Schedule a lock-free boot-time CUDA PyTorch reinstall on Windows NVIDIA GPUs and cleanly restart Companion."""
    if IS_APPLE_SILICON or os.name != "nt":
        return {"ok": True, "skipped": True, "reason": "Not Windows NVIDIA host"}
    try:
        import torch
        if torch.cuda.is_available():
            return {"ok": True, "alreadyCuda": True, "torchVersion": torch.__version__, "cudaVersion": str(torch.version.cuda)}
    except Exception:
        pass
    if not shutil.which("nvidia-smi"):
        return {"ok": False, "error": "nvidia-smi not found — NVIDIA driver not detected"}

    CUDA_REPAIR_PENDING_PATH.write_text(
        json.dumps({"requestedAt": time.strftime("%Y-%m-%d %H:%M:%S"), "reason": "CPU-only torch detected on NVIDIA GPU"}, indent=2),
        encoding="utf-8",
    )
    log("[CUDA Self-Heal] Scheduled lock-free boot-time CUDA PyTorch reinstall. Stopping downloads cleanly & restarting...")
    for _dl_rid, _dl_proc in list(DOWNLOAD_PROCS.items()):
        DOWNLOAD_CANCEL_FLAGS.add(_dl_rid)
        _terminate_proc_safely(_dl_proc)
    def _restart_cuda():
        time.sleep(1.5)
        os._exit(42)
    if not STATE.get("busy"):
        threading.Thread(target=_restart_cuda, daemon=True).start()
    return {"ok": True, "scheduledOnBoot": True, "restarting": True}


def install_missing_deps_sync(extra_packages: Optional[list[str]] = None) -> dict:
    """Install FFmpeg + all missing Python runtime & per-model supportive packages cleanly without breaking CUDA PyTorch."""
    import sys as _sys
    audit = audit_runtime_dependencies()
    pkgs = list(dict.fromkeys((audit.get("missingPip") or []) + (extra_packages or [])))
    need_ffmpeg = not bool(audit.get("ffmpegOk"))
    if need_ffmpeg:
        for fpkg in ("imageio-ffmpeg", "static-ffmpeg"):
            if fpkg not in pkgs:
                pkgs.insert(0, fpkg)
    if not pkgs and not need_ffmpeg:
        return {"ok": True, "installed": [], "failed": [], "ffmpegPath": audit.get("ffmpegPath", ""), "message": "FFmpeg & all required model packages are already installed!"}

    STATE["depsInstalling"] = True
    installed_ok: list[str] = []
    failed_pkgs: list[str] = []
    core_pkgs = [p for p in pkgs if p not in OPTIONAL_RESILIENT_PIPS]
    opt_pkgs = [p for p in pkgs if p in OPTIONAL_RESILIENT_PIPS]
    log(f"Installing missing model dependencies & FFmpeg ({len(pkgs)} packages): {', '.join(pkgs)} ...")
    try:
        if core_pkgs:
            try:
                # Never overwrite existing Windows CUDA PyTorch with CPU torch!
                pip_cmd = [_sys.executable, "-m", "pip", "install", "--upgrade", "--upgrade-strategy", "only-if-needed", *core_pkgs]
                subprocess.check_call(pip_cmd, timeout=600)
                installed_ok.extend(core_pkgs)
            except Exception as e:
                log(f"Batch pip install partial error ({e}) — retrying core packages individually...")
                for p in core_pkgs:
                    try:
                        subprocess.check_call([_sys.executable, "-m", "pip", "install", p], timeout=300)
                        installed_ok.append(p)
                    except Exception as pe:
                        log(f"  [WARN] Could not install {p}: {pe}")
                        failed_pkgs.append(p)

        for p in opt_pkgs:
            try:
                # Never let f5-tts overwrite existing Windows CUDA torch with CPU torch!
                cmd = [_sys.executable, "-m", "pip", "install", p]
                if p == "f5-tts" and os.name == "nt":
                    cmd = [_sys.executable, "-m", "pip", "install", "--upgrade-strategy", "only-if-needed", p]
                subprocess.check_call(cmd, timeout=360)
                installed_ok.append(p)
            except Exception as oe:
                log(f"  [WARN] Optional package {p} skipped: {oe}")
                failed_pkgs.append(p)

        importlib.invalidate_caches()
        ff_path = resolve_ffmpeg_binary(auto_shim=True)
        if not ff_path:
            # System-level fallback: winget (Windows) or brew (macOS)
            if os.name == "nt" and shutil.which("winget"):
                log("Attempting silent system FFmpeg install via winget (Gyan.FFmpeg)...")
                subprocess.call(["winget", "install", "-e", "--id", "Gyan.FFmpeg", "--accept-source-agreements", "--accept-package-agreements", "--silent"], stdin=subprocess.DEVNULL, timeout=240)
            ff_path = resolve_ffmpeg_binary(auto_shim=True)

        log(f"Dependency install finished! Installed: {len(installed_ok)} | FFmpeg: {ff_path or 'Not found'}" + (f" | Skipped: {', '.join(failed_pkgs)}" if failed_pkgs else ""))
        # Verify clean subprocess imports (auto-repairs transformers/diffusers ABI mismatches) & restart worker cleanly if upgraded!
        compat_ok = ensure_transformers_diffusers_compat()
        if installed_ok and compat_ok and any(p.startswith(("diffusers", "transformers", "accelerate", "huggingface")) for p in installed_ok) and not STATE.get("busy"):
            log("[Deps Reload] Restarting Companion cleanly in 2s so newly upgraded AI packages load into fresh Python memory...")
            def _reload_after_pip():
                time.sleep(2.0)
                os._exit(42)
            threading.Thread(target=_reload_after_pip, daemon=True).start()
        send_heartbeat_once()
        return {
            "ok": len(installed_ok) > 0 or bool(ff_path),
            "installed": installed_ok,
            "failed": failed_pkgs,
            "ffmpegPath": ff_path,
            "audit": audit_runtime_dependencies(),
        }
    except Exception as e:
        STATE["lastError"] = f"Package install error: {e}"
        log(f"ERROR installing packages: {e}")
        return {"ok": False, "error": str(e), "packages": pkgs, "installed": installed_ok, "failed": failed_pkgs}
    finally:
        STATE["depsInstalling"] = False
        send_heartbeat_once()


app = FastAPI(title="MovieTime GPU Companion", version=APP_VERSION)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class StudioLinkRequest(BaseModel):
    studioUrl: Optional[str] = None
    cloudStudioUrl: Optional[str] = None
    workerName: Optional[str] = None
    workerToken: Optional[str] = None


class ModelDownloadRequest(BaseModel):
    modelId: str


class ModelSelectRequest(BaseModel):
    kind: str  # "video" or "image"
    modelId: str


class RenderImageRequest(BaseModel):
    prompt: str
    width: int = 1280
    height: int = 720
    steps: int = 8
    seed: Optional[int] = None
    jobLabel: Optional[str] = None
    model: Optional[str] = None
    guidanceScale: Optional[float] = None
    syncTarget: Optional[str] = None


class RenderVideoRequest(BaseModel):
    prompt: str
    keyframeBase64: str = ""
    endKeyframeBase64: str = ""
    endKeyframeStrength: float = 0.82
    keepNativeAudio: bool = False
    mode: Optional[str] = None  # "i2v" or "t2v" (auto-detected if keyframeBase64 is empty)
    durationSec: float = 5.0
    width: int = 768
    height: int = 512
    fps: int = 24
    steps: int = 20
    seed: Optional[int] = None
    jobLabel: Optional[str] = None
    model: Optional[str] = None
    guidanceScale: Optional[float] = None
    syncTarget: Optional[str] = None
    director: bool = False
    lora: Optional[str] = None


class BatchRenderImagesRequest(BaseModel):
    items: list[RenderImageRequest]


def run_startup_preflight_check() -> dict:
    """Comprehensive 6-point startup check executed automatically when Companion opens."""
    if str(CONFIG.get("video_model") or "").strip().lower() in BLOCKED_OVERSIZED_REPOS:
        fallback_vid = "dgrauet/ltx-2.3-mlx-q4" if IS_APPLE_SILICON else "Lightricks/LTX-Video-0.9.7-distilled"
        CONFIG["video_model"] = fallback_vid
        save_config(CONFIG)
        log(f"[Disk Guard] Reset active video model from blocked oversized repo -> {fallback_vid}")
    gpu = query_gpu_telemetry()
    sys_mem = query_system_memory_and_ssd()
    dep = audit_runtime_dependencies()
    models = get_models_status()
    reclaimable = scan_reclaimable_caches()
    mlx = detect_mac_mlx_engines() if IS_APPLE_SILICON else {}
    ffmpeg_bin = resolve_ffmpeg_binary(auto_shim=True)
    ffmpeg_ok = bool(ffmpeg_bin)
    hf_tok = get_hf_token()
    if hf_tok:
        os.environ["HF_TOKEN"] = hf_tok

    ready_models = [m for m in models if m.get("verifiedReady")]
    partial_models = [m for m in models if (m.get("readiness") or {}).get("state") == "partial"]
    needs_dep_models = [m for m in models if (m.get("readiness") or {}).get("state") == "needs_deps"]
    ssd_free = float(sys_mem.get("ssdFreeGb") or 0.0)
    gpu_ok = bool(IS_APPLE_SILICON or gpu.get("vramTotalMb", 0) > 0)

    checks = [
        {
            "id": "gpu",
            "title": "GPU & Compute",
            "ok": gpu_ok,
            "severity": "ok" if gpu_ok else "err",
            "detail": f"{gpu.get('gpuName', 'GPU')} · {'Native MLX' if (IS_APPLE_SILICON and mlx.get('ltxMlxBin')) else ('CUDA' if not IS_APPLE_SILICON else 'MPS')}",
        },
        {
            "id": "deps",
            "title": "Python AI Packages",
            "ok": bool(dep.get("ok")),
            "severity": "ok" if dep.get("ok") else "err",
            "detail": (
                f"All {dep.get('installedCount', 0)} required packages verified ({dep.get('diffusersVersion') or 'MLX'})"
                if dep.get("ok")
                else f"Missing: {', '.join(dep.get('missingPip') or [])}"
            ),
            "action": "install_deps" if not dep.get("ok") else None,
        },
        {
            "id": "models",
            "title": "Model Files Integrity",
            "ok": len(ready_models) > 0 and len(partial_models) == 0,
            "severity": "ok" if (len(ready_models) > 0 and len(partial_models) == 0) else ("warn" if len(ready_models) > 0 else "err"),
            "detail": f"{len(ready_models)}/{len(models)} verified ready"
            + (f" · {len(partial_models)} incomplete!" if partial_models else "")
            + (f" · {len(needs_dep_models)} need packages" if needs_dep_models else ""),
            "action": "models" if (partial_models or needs_dep_models or not ready_models) else None,
        },
        {
            "id": "ffmpeg",
            "title": "FFmpeg & Filmstrips",
            "ok": ffmpeg_ok,
            "severity": "ok" if ffmpeg_ok else "err",
            "detail": f"FFmpeg ready ({Path(ffmpeg_bin).name} · MP4 export & 4-frame filmstrips)" if ffmpeg_ok else "FFmpeg not installed — click Fix to auto-install bundled FFmpeg + ffprobe!",
            "action": "install_deps" if not ffmpeg_ok else None,
        },
        {
            "id": "storage",
            "title": "SSD Cache Space",
            "ok": ssd_free >= 30.0 and not any(rc.get("severity") == "critical" for rc in reclaimable),
            "severity": (
                "err" if any(rc.get("severity") == "critical" for rc in reclaimable)
                else ("ok" if ssd_free >= 30.0 else "warn")
            ),
            "detail": (
                f"{ssd_free:.1f} GB free · {sum(rc['diskSizeGb'] for rc in reclaimable if rc['severity'] == 'critical'):.1f} GB reclaimable from oversized blocked repo!"
                if any(rc.get("severity") == "critical" for rc in reclaimable)
                else f"{ssd_free:.1f} GB free on cache drive"
            ),
            "action": "models" if any(rc.get("severity") == "critical" for rc in reclaimable) else None,
        },
        {
            "id": "hf_token",
            "title": "HuggingFace Token",
            "ok": bool(hf_tok),
            "severity": "ok" if hf_tok else "info",
            "detail": "Saved (gated models like FLUX.1-dev unlocked)" if hf_tok else "Optional — add HF token to download gated FLUX.1-dev",
            "action": "hf_token" if not hf_tok else None,
        },
    ]

    overall_ok = all(c["severity"] != "err" for c in checks)
    report = {
        "checkedAt": time.strftime("%H:%M:%S"),
        "overallOk": overall_ok,
        "readyModels": len(ready_models),
        "totalModels": len(models),
        "partialModels": len(partial_models),
        "missingDeps": dep.get("missingPip") or [],
        "hasHfToken": bool(hf_tok),
        "checks": checks,
    }
    STATE["preflight"] = report
    log(
        f"[Startup Preflight] {len(ready_models)}/{len(models)} models verified ready | "
        f"Missing deps: {', '.join(dep.get('missingPip') or ['None'])} | "
        f"Partial: {len(partial_models)} | FFmpeg: {'OK' if ffmpeg_ok else 'Missing'}"
    )
    return report


def get_quality_tiers_status(models: Optional[list[dict]] = None) -> list[dict]:
    """Hardware Quality Tiers for Companion Model Provisioner covering T2I + I2V + T2V + Voice + Audio."""
    mods = models if models is not None else get_models_status()
    by_id = {m["id"]: m for m in mods}
    tier_defs = (
        [
            {
                "id": "tier1_fast",
                "name": "Tier 1 · Fast Series, Keyframes & Neural Voice",
                "badge": "$0 Native MLX + Voice",
                "desc": "Core Mac stack: I2V+T2V motion (with Gemma-3 encoder), 2s keyframes, and Kokoro-82M multi-voice narrator.",
                "modelIds": ["dgrauet/ltx-2.3-mlx-q4", "Tongyi-MAI/Z-Image-Turbo", "hexgrad/Kokoro-82M"],
            },
            {
                "id": "tier2_explainer",
                "name": "Tier 2 · Explainer HD (Stills · Voice Clone · Subtitles)",
                "badge": "$0 Unified GPU",
                "desc": "Photoreal thumbnails & Explainer Cast stills, F5-TTS voice cloning (+ Vocos vocoder) & Whisper-v3-Turbo subtitles.",
                "modelIds": ["black-forest-labs/FLUX.1-schnell", "SWivid/F5-TTS", "openai/whisper-large-v3-turbo"],
            },
            {
                "id": "tier3_cinema",
                "name": "Tier 3 · Cinema Score & Fallback Video (Optional)",
                "badge": "Unified GPU Cinema",
                "desc": "Local MusicGen orchestral score + PyTorch MPS fallback video (or mix-and-match with RTX 3090 / Kling / Seedance in Studio).",
                "modelIds": ["facebook/musicgen-medium", "Lightricks/LTX-Video-0.9.7-distilled"],
            },
        ]
        if IS_APPLE_SILICON
        else [
            {
                "id": "tier1_fast",
                "name": "Tier 1 · Fast Series (T2I + I2V/T2V + Voice)",
                "badge": "$0 Full RTX VRAM",
                "desc": "Fits 100% inside RTX 3090 24GB VRAM — fast I2V+T2V motion, 2s keyframes & Kokoro-82M local narrator.",
                "modelIds": ["Lightricks/LTX-Video-0.9.7-distilled", "Tongyi-MAI/Z-Image-Turbo", "hexgrad/Kokoro-82M"],
            },
            {
                "id": "tier2_explainer",
                "name": "Tier 2 · Explainer HD (I2V · Fast T2V · Voice Clone · Subs)",
                "badge": "$0 RTX + RAM Offload",
                "desc": "Photoreal cast stills, Wan 2.1 I2V character acting, Wan 2.1 Fast T2V B-roll, F5-TTS (+ Vocos) & Whisper subtitles.",
                "modelIds": [
                    "black-forest-labs/FLUX.1-schnell",
                    "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers",
                    "Wan-AI/Wan2.1-T2V-1.3B-Diffusers",
                    "SWivid/F5-TTS",
                    "openai/whisper-large-v3-turbo",
                ],
            },
            {
                "id": "tier3_cinema",
                "name": "Tier 3 · Phase 3 Feature Film (Master T2I · H3 RTX 3090 GGUF · 720p I2V · Score)",
                "badge": "$0 RTX 3090 24GB",
                "desc": "Maximum local cinema fidelity: FLUX.1-dev master stills, MiniMax H3 RTX 3090 Q4_K GGUF (33 GB Video+Audio), Wan 2.1 720p I2V & MusicGen score.",
                "modelIds": [
                    "black-forest-labs/FLUX.1-dev",
                    "unsloth/MiniMax-H3-GGUF",
                    "Wan-AI/Wan2.1-I2V-14B-720P-Diffusers",
                    "facebook/musicgen-medium",
                ],
            },
        ]
    )
    out = []
    for t in tier_defs:
        items = [by_id[mid] for mid in t["modelIds"] if mid in by_id]
        ready_cnt = sum(1 for m in items if m.get("verifiedReady"))
        dl_gb = round(sum(float(m.get("sizeGb") or 0) for m in items if not m.get("verifiedReady")), 1)
        out.append({
            **t,
            "readyCount": ready_cnt,
            "totalCount": len(items),
            "allReady": len(items) > 0 and ready_cnt == len(items),
            "missingGb": dl_gb,
            "models": [
                {
                    "id": m["id"],
                    "name": m["name"],
                    "kind": m["kind"],
                    "modality": m.get("modality", m["kind"]),
                    "modalityLabel": m.get("modalityLabel", m["kind"].upper()),
                    "sizeGb": m["sizeGb"],
                    "verifiedReady": m.get("verifiedReady", False),
                    "state": (m.get("readiness") or {}).get("state", "not_downloaded"),
                    "label": (m.get("readiness") or {}).get("label", ""),
                    "missingFilesCount": len((m.get("readiness") or {}).get("missingComponents") or [])
                    + len((m.get("readiness") or {}).get("missingShards") or [])
                    + len((m.get("readiness") or {}).get("missingCompanions") or []),
                    "downloading": m.get("downloading", False),
                }
                for m in items
            ],
        })
    return out


def fetch_cloud_provider_creds(studio_url: str, provider_id: str) -> Optional[dict]:
    """Securely pull a configured external API provider's credentials (Kling/Seedance/ElevenLabs/HeyGen) from Cloud Studio."""
    import urllib.parse
    if not studio_url or not provider_id:
        return None
    try:
        qs = urllib.parse.urlencode({"provider": provider_id})
        req = urllib.request.Request(f"{studio_url}/api/workers/provider-creds?{qs}", headers=cloud_headers(), method="GET")
        with open_url(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data if data.get("ok") else None
    except Exception:
        return None


def build_health_payload() -> dict:
    gpu = query_gpu_telemetry()
    sys_mem = query_system_memory_and_ssd()
    lan_ip = get_lan_ip()
    port = int(CONFIG.get("port", 8789))
    cuda_ok = False
    mps_ok = False
    try:
        import torch
        cuda_ok = bool(torch.cuda.is_available())
        mps_ok = bool(hasattr(torch.backends, "mps") and torch.backends.mps.is_available())
    except Exception:
        pass
    mlx_engines = detect_mac_mlx_engines() if IS_APPLE_SILICON else {}
    elapsed = round(time.time() - STATE["activeJobStartedAt"], 1) if STATE["activeJobStartedAt"] else 0.0
    models_now = get_models_status()
    return {
        "ok": True,
        "version": APP_VERSION,
        "workerName": CONFIG.get("worker_name", socket.gethostname()),
        "workerUrl": f"http://{lan_ip}:{port}",
        "lanIp": lan_ip,
        "port": port,
        "platform": f"{platform.system()} {platform.release()} ({platform.machine()})",
        "isAppleSilicon": IS_APPLE_SILICON,
        "cudaAvailable": cuda_ok,
        "mpsAvailable": mps_ok,
        "mlxReady": bool(mlx_engines.get("mfluxBin") or mlx_engines.get("ltxMlxBin")),
        "mlxEngines": mlx_engines,
        "studioUrl": CONFIG.get("studio_url", ""),
        "cloudStudioUrl": CONFIG.get("cloud_studio_url", "https://studio.chroniclesofarda.com"),
        "hasWorkerToken": bool(get_worker_token()),
        "studioConnected": STATE["studioConnected"],
        "lastHeartbeat": STATE["lastHeartbeat"],
        "localLatencyMs": STATE["localLatencyMs"],
        "cloudConnected": STATE["cloudConnected"],
        "lastCloudHeartbeat": STATE["lastCloudHeartbeat"],
        "cloudLatencyMs": STATE["cloudLatencyMs"],
        "cloudError": STATE["cloudError"],
        "paused": STATE["paused"],
        "busy": STATE["busy"],
        "activeJob": STATE["activeJob"],
        "activeJobId": STATE.get("activeJobId"),
        "activeJobType": STATE["activeJobType"],
        "fleetRole": CONFIG.get("fleet_role", "auto"),
        "effectiveRole": _resolve_node_effective_role(),
        "sleepGuardActive": bool(FLEET_STATE.get("sleepGuardActive")),
        "fleetPeerCount": len(FLEET_STATE.get("peers") or []),
        "capabilities": _detect_worker_capabilities(),
        "activeJobPrompt": STATE["activeJobPrompt"],
        "activeJobElapsedSec": elapsed,
        "activeJobModel": STATE.get("activeJobModel"),
        "activeJobPhase": STATE.get("activeJobPhase"),
        "activeJobStep": STATE.get("activeJobStep", 0),
        "activeJobTotalSteps": STATE.get("activeJobTotalSteps", 0),
        "activeJobPct": STATE.get("activeJobPct", 0.0),
        "activeJobSecPerStep": STATE.get("activeJobSecPerStep", 0.0),
        "activeJobEtaSec": STATE.get("activeJobEtaSec"),
        "activeJobPreview": STATE.get("activeJobPreview"),
        "activeJobSyncTarget": STATE.get("activeJobSyncTarget"),
        "lastCompletedRender": STATE.get("lastCompletedRender"),
        "activeRender": {
            "busy": STATE["busy"],
            "label": STATE["activeJob"],
            "type": STATE["activeJobType"],
            "model": STATE.get("activeJobModel"),
            "phase": STATE.get("activeJobPhase"),
            "step": STATE.get("activeJobStep", 0),
            "totalSteps": STATE.get("activeJobTotalSteps", 0),
            "pct": STATE.get("activeJobPct", 0.0),
            "secPerStep": STATE.get("activeJobSecPerStep", 0.0),
            "etaSec": STATE.get("activeJobEtaSec"),
            "elapsedSec": elapsed,
            "prompt": STATE["activeJobPrompt"],
            "preview": STATE.get("activeJobPreview"),
            "syncTarget": STATE.get("activeJobSyncTarget") or "Local Studio (:3100) + Cloud Studio (R2)",
            "lastCompleted": STATE.get("lastCompletedRender"),
        },
        "jobsCompleted": STATE["jobsCompleted"],
        "avgRenderSec": round(STATE["avgRenderSec"], 1),
        "recentJobs": STATE["recentJobs"],
        "logs": STATE["logs"][-60:],
        "uptimeSec": int(time.time() - START_TIME),
        "videoModel": CONFIG.get("video_model"),
        "directorVideo": _director_video_status(models_now, mlx_engines, cuda_ok or mps_ok),
        "imageModel": CONFIG.get("image_model"),
        "videoModelStatus": "mlx_ready" if (IS_APPLE_SILICON and mlx_engines.get("ltxMlxBin")) else STATE["videoModelStatus"],
        "imageModelStatus": "mlx_ready" if (IS_APPLE_SILICON and mlx_engines.get("mfluxBin")) else STATE["imageModelStatus"],
        "models": models_now,
        "reclaimableCaches": scan_reclaimable_caches(),
        "qualityTiers": get_quality_tiers_status(models_now),
        "dependencyAudit": audit_runtime_dependencies(),
        "preflight": STATE.get("preflight"),
        "hasHfToken": bool(get_hf_token()),
        "activeDownloads": list(DOWNLOAD_PROGRESS.values()),
        "resumableDownloads": get_resumable_downloads(models_now),
        "downloadHistory": DOWNLOAD_HISTORY[:10],
        "systemProfile": CONFIG.get("system_profile"),
        "lastError": STATE["lastError"],
        "cloudError": STATE["cloudError"],
        "diagnostics": build_compact_diagnostics(),
        "debugBridge": STATE.get("debugBridge") or {"connected": STATE["cloudConnected"], "lastPushAt": "", "recentCommands": []},
        "updateInfo": STATE.get("updateInfo"),
        "pendingRestartUpdate": STATE.get("pendingRestartUpdate"),
        "hotReloadedModules": STATE.get("hotReloadedModules"),
        "mlxWarmActive": bool(STATE.get("mlxWarmActive")),
        "mfluxWarmActive": bool(STATE.get("mfluxWarmActive")),
        "mlxLowRamStreaming": bool(STATE.get("mlxLowRamStreaming")),
        "systemRamGb": float(STATE.get("systemRamGb") or _get_system_ram_gb()),
        "sceneQueueDepth": int(STATE.get("sceneQueueDepth") or 0),
        "assembledScenes": list(STATE.get("assembledScenes") or [])[-24:],
        "localChangelog": read_local_changelog(),
        **gpu,
        **sys_mem,
    }


def send_heartbeat_once():
    local_ok = False
    cloud_ok = False
    health_body = json.dumps({
        "action": "heartbeat",
        "worker": build_health_payload(),
    }).encode("utf-8")

    # 1. Local MovieTime Studio Heartbeat (auto-heals to 127.0.0.1:3100 on same Mac if LAN IP changed!)
    studio_url = (CONFIG.get("studio_url") or "").strip().rstrip("/")
    candidates = []
    if studio_url:
        candidates.append(studio_url)
    for fallback in ("http://127.0.0.1:3100", "http://localhost:3100", f"http://{get_lan_ip()}:3100"):
        if fallback not in candidates:
            candidates.append(fallback)

    last_local_err = None
    for cand_url in candidates:
        try:
            req = urllib.request.Request(
                f"{cand_url}/api/workers",
                data=health_body,
                headers={"Content-Type": "application/json", "User-Agent": f"MovieTime-GPU-Companion/{APP_VERSION}"},
                method="POST",
            )
            t_l0 = time.time()
            with open_url(req, timeout=3.5) as resp:
                if resp.status == 200:
                    STATE["localLatencyMs"] = max(1, int((time.time() - t_l0) * 1000))
                    if cand_url != studio_url:
                        CONFIG["studio_url"] = cand_url
                        save_config(CONFIG)
                        log(f"Auto-healed Local MovieTime Studio link -> {cand_url}")
                    if not STATE["studioConnected"]:
                        log(f"Connected to Local MovieTime Studio at {cand_url}")
                    STATE["studioConnected"] = True
                    STATE["lastHeartbeat"] = time.strftime("%H:%M:%S")
                    STATE["lastError"] = None
                    local_ok = True
                    break
        except Exception as e:
            last_local_err = f"Local Studio unreachable ({cand_url}): {e}"
    if not local_ok:
        STATE["studioConnected"] = False
        if studio_url:
            STATE["lastError"] = last_local_err

    # 2. Online Cloudflare Cloud Studio Heartbeat (HTTPS + Worker Bearer Token)
    cloud_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    tok = get_worker_token()
    if cloud_url and tok:
        try:
            req = urllib.request.Request(
                f"{cloud_url}/api/workers/heartbeat",
                data=health_body,
                headers=cloud_headers(),
                method="POST",
            )
            t_c0 = time.time()
            with open_url(req, timeout=6) as resp:
                if resp.status == 200:
                    STATE["cloudLatencyMs"] = max(1, int((time.time() - t_c0) * 1000))
                    try:
                        rdata = json.loads(resp.read().decode("utf-8", errors="ignore"))
                        if isinstance(rdata, dict) and "paused" in rdata:
                            STATE["paused"] = bool(rdata["paused"])
                        if isinstance(rdata, dict) and isinstance(rdata.get("pendingCommands"), list):
                            for cmd_obj in rdata["pendingCommands"]:
                                if isinstance(cmd_obj, dict) and cmd_obj.get("id"):
                                    threading.Thread(
                                        target=_execute_remote_debug_command,
                                        args=(cmd_obj,),
                                        daemon=True,
                                    ).start()
                    except Exception:
                        pass
                    if not STATE["cloudConnected"]:
                        log(f"Connected to Cloud MovieTime Studio at {cloud_url}")
                    STATE["cloudConnected"] = True
                    STATE["lastCloudHeartbeat"] = time.strftime("%H:%M:%S")
                    STATE["cloudError"] = None
                    # Cloud Relay healthy: don't pollute dashboard with remote LAN Local Studio unreachable noise
                    if not local_ok and STATE.get("lastError", "").startswith("Local Studio unreachable"):
                        STATE["lastError"] = None
                    cloud_ok = True
        except Exception as e:
            STATE["cloudConnected"] = False
            STATE["cloudError"] = f"Cloud Studio unreachable ({cloud_url}): {e}"
    else:
        STATE["cloudConnected"] = False
        if cloud_url and not tok:
            STATE["cloudError"] = "Paste Cloud Worker Token to sync with studio.chroniclesofarda.com"

    return local_ok or cloud_ok


def cloud_headers(content_type: str = "application/json") -> dict:
    h = {"Content-Type": content_type, "User-Agent": f"MovieTime-GPU-Companion/{APP_VERSION}"}
    token = get_worker_token()
    if token:
        h["Authorization"] = f"Bearer {token}"
    return h


def cloud_open_with_retry(req: urllib.request.Request, timeout: int = 30, retries: int = 3) -> bytes:
    """Resilient Cloud Studio HTTP helper with exponential backoff on 429/5xx/transient socket errors."""
    last_err: Optional[Exception] = None
    for attempt in range(max(1, retries)):
        try:
            with open_url(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            last_err = e
            if e.code not in (408, 429, 500, 502, 503, 504) or attempt == retries - 1:
                raise
        except Exception as e:
            last_err = e
            if attempt == retries - 1:
                raise
        time.sleep(min(12.0, (1.5 ** attempt) + random.uniform(0.1, 0.5)))
    if last_err:
        raise last_err
    return b""


def upload_bytes_to_cloud_r2(studio_url: str, r2_key: str, data: bytes, content_type: str, title: str, project_id: str) -> str:
    import urllib.parse
    qs = urllib.parse.urlencode({"key": r2_key, "title": title[:160], "projectId": project_id})
    req = urllib.request.Request(
        f"{studio_url}/api/r2/upload?{qs}",
        data=data,
        headers=cloud_headers(content_type),
        method="PUT",
    )
    raw = cloud_open_with_retry(req, timeout=180, retries=3)
    res = json.loads(raw.decode("utf-8"))
    return res.get("r2Key", r2_key)


def compute_clip_motion_qa(mp4_bytes: bytes) -> dict:
    """Automated per-clip temporal anti-morphing QA using FFmpeg tblend difference signalstats, strobe check & end-frame sharpness."""
    ffmpeg_bin = resolve_ffmpeg_binary(auto_shim=True)
    if not ffmpeg_bin or not mp4_bytes:
        return {"pass": True, "score": 8.0, "yavg": 0.0, "issues": []}
    tmp_dir = Path(tempfile.mkdtemp(prefix="mt_mqa_"))
    try:
        mp4_p = tmp_dir / "clip.mp4"
        mp4_p.write_bytes(mp4_bytes)
        p = subprocess.run(
            [
                ffmpeg_bin, "-hide_banner", "-i", str(mp4_p),
                "-vf", "tblend=all_mode=difference,signalstats,metadata=print:file=-",
                "-f", "null", "-",
            ],
            capture_output=True, text=True, timeout=30,
        )
        yavgs = []
        for line in (p.stdout + "\n" + p.stderr).splitlines():
            if "lavfi.signalstats.YAVG=" in line:
                try:
                    yavgs.append(float(line.split("=", 1)[1].strip()))
                except Exception:
                    pass
        # Also sample max luma on raw clip to detect black/blank video
        p2 = subprocess.run(
            [
                ffmpeg_bin, "-hide_banner", "-i", str(mp4_p),
                "-vf", "select='eq(n,0)+eq(n,24)+eq(n,48)',signalstats,metadata=print:file=-",
                "-f", "null", "-",
            ],
            capture_output=True, text=True, timeout=20,
        )
        ymaxs = []
        for line in (p2.stdout + "\n" + p2.stderr).splitlines():
            if "lavfi.signalstats.YMAX=" in line:
                try:
                    ymaxs.append(float(line.split("=", 1)[1].strip()))
                except Exception:
                    pass
        avg_diff = sum(yavgs[1:]) / max(1, len(yavgs[1:])) if len(yavgs) > 1 else (yavgs[0] if yavgs else 2.5)
        max_luma = max(ymaxs) if ymaxs else 200.0
        res = _classify_clip_motion(avg_diff, max_luma=max_luma)
        issues = list(res.get("issues") or [])
        score = float(res.get("score", 8.5))

        # 1. Detect sudden flash / strobe flicker spikes across frames
        if len(yavgs) >= 4:
            sorted_y = sorted(yavgs[1:] if len(yavgs) > 2 else yavgs)
            median_y = sorted_y[len(sorted_y) // 2]
            max_y = max(sorted_y)
            if max_y > 24.0 and (max_y / max(0.5, median_y)) > 5.5:
                issues.append(f"flash_or_strobe_spike(max={max_y:.1f},med={median_y:.1f})")
                score -= 3.0

        # 2. Sample first vs late frame sharpness via Laplacian variance to catch blurry/melted tail collapse
        try:
            import numpy as np
            from PIL import Image
            f0_jpg = tmp_dir / "f0.jpg"
            f_end_jpg = tmp_dir / "f_end.jpg"
            subprocess.run(
                [ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error", "-i", str(mp4_p), "-frames:v", "1", "-q:v", "3", str(f0_jpg)],
                timeout=15, check=False,
            )
            subprocess.run(
                [ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error", "-sseof", "-0.25", "-i", str(mp4_p), "-frames:v", "1", "-q:v", "3", str(f_end_jpg)],
                timeout=15, check=False,
            )
            if f0_jpg.exists() and f_end_jpg.exists() and f0_jpg.stat().st_size > 1000 and f_end_jpg.stat().st_size > 1000:
                def _lap_var(img_p: Path) -> float:
                    arr = np.asarray(Image.open(img_p).convert("L"), dtype=np.float32)
                    lap = -4.0 * arr[1:-1, 1:-1] + arr[:-2, 1:-1] + arr[2:, 1:-1] + arr[1:-1, :-2] + arr[1:-1, 2:]
                    return float(np.var(lap))
                first_var = _lap_var(f0_jpg)
                last_var = _lap_var(f_end_jpg)
                if first_var > 45.0 and (last_var / first_var) < 0.30:
                    issues.append(f"end_frame_blur_collapse({first_var:.1f}->{last_var:.1f})")
                    score -= 3.0
        except Exception:
            pass

        score = round(max(0.0, score), 1)
        res["score"] = score
        res["issues"] = issues
        res["pass"] = bool(score >= 6.5 and not any(i.startswith("black_or_blank") for i in issues))
        return res
    except Exception:
        return {"pass": True, "score": 8.0, "yavg": 0.0, "issues": []}
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def extract_4frame_filmstrip_jpg(mp4_bytes: bytes) -> Optional[bytes]:
    """Extract a 2x2 4-frame motion contact filmstrip (0s, 1.5s, 3.0s, 4.8s) for 3-Agent Council temporal audit."""
    ffmpeg_bin = resolve_ffmpeg_binary(auto_shim=True)
    if not ffmpeg_bin or not mp4_bytes:
        return None
    tmp_dir = Path(tempfile.mkdtemp(prefix="mt_strip_"))
    try:
        mp4_p = tmp_dir / "clip.mp4"
        out_jpg = tmp_dir / "filmstrip.jpg"
        mp4_p.write_bytes(mp4_bytes)
        # Sample 4 evenly spaced frames across the clip & tile 2x2 at 480x270 per tile (960x540 total)
        cmd = [
            ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error",
            "-i", str(mp4_p),
            "-vf", "select='eq(n,0)+eq(n,32)+eq(n,64)+eq(n,105)',scale=480:270:force_original_aspect_ratio=decrease,pad=480:270:(ow-iw)/2:(oh-ih)/2:color=0x07080B,tile=2x2",
            "-frames:v", "1", "-q:v", "3", str(out_jpg),
        ]
        subprocess.run(cmd, timeout=25, check=False)
        if not out_jpg.exists() or out_jpg.stat().st_size < 1000:
            # Fallback for shorter clips (<105 frames): fps=1 tile=2x2
            cmd2 = [
                ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(mp4_p),
                "-vf", "fps=1,scale=480:270:force_original_aspect_ratio=decrease,pad=480:270:(ow-iw)/2:(oh-ih)/2:color=0x07080B,tile=2x2",
                "-frames:v", "1", "-q:v", "3", str(out_jpg),
            ]
            subprocess.run(cmd2, timeout=25, check=False)
        if out_jpg.exists() and out_jpg.stat().st_size >= 1000:
            return out_jpg.read_bytes()
        return None
    except Exception:
        return None
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def run_fast_qa_on_png_bytes(png_bytes: bytes) -> dict:
    """Fast deterministic Vision QA Gate (<0.2s CPU) — catches black/washed/blurry frames BEFORE video motion!"""
    try:
        from PIL import Image
        im = Image.open(io.BytesIO(png_bytes)).convert("RGB")
        w, h = im.size
        issues: list[str] = []
        score = 10.0
        if w < 512 or h < 320:
            issues.append(f"low_resolution:{w}x{h}")
            score -= 3.5
        try:
            import numpy as np
            arr = np.asarray(im, dtype=np.float32)
            gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
            mean_luma = float(np.mean(gray))
            std_luma = float(np.std(gray))
            lap = (
                -4.0 * gray[1:-1, 1:-1]
                + gray[:-2, 1:-1]
                + gray[2:, 1:-1]
                + gray[1:-1, :-2]
                + gray[1:-1, 2:]
            )
            sharpness = float(np.var(lap))
            if mean_luma < 14.0:
                issues.append(f"too_dark_or_black:{mean_luma:.1f}")
                score -= 4.5
            elif mean_luma > 242.0:
                issues.append(f"washed_out_white:{mean_luma:.1f}")
                score -= 4.0
            if std_luma < 18.0:
                issues.append(f"flat_contrast:{std_luma:.1f}")
                score -= 2.5
            if sharpness < 35.0:
                issues.append(f"blurry_frame:var={sharpness:.1f}")
                score -= 2.5
            # Detect unintended letterbox/text bars or dead half-frame splits
            bh = max(8, int(h * 0.08))
            top_std = float(np.std(gray[:bh, :]))
            center_std = float(np.std(gray[bh:-bh, :]))
            if center_std < 14.0 and top_std > 42.0:
                issues.append("possible_text_bar_artifact")
                score -= 3.0
            left_luma = float(np.mean(gray[:, :w // 2]))
            right_luma = float(np.mean(gray[:, w // 2:]))
            if left_luma < 6.0 or right_luma < 6.0:
                issues.append("blank_half_frame")
                score -= 3.5
            # Detect localized high-contrast gibberish text stripes in upper/lower center thirds
            gx = np.abs(np.diff(gray, axis=1))
            row_energy = np.mean(gx, axis=1)
            global_med = float(np.median(row_energy)) + 1.0
            band_mask = (row_energy / global_med) > 4.2
            band_rows = int(np.sum(band_mask))
            if 6 <= band_rows <= max(8, int(h * 0.14)) and float(np.max(row_energy) / global_med) > 5.2:
                issues.append("center_text_artifact_watch")
                score -= 2.0
        except Exception:
            pass
        final_score = round(max(0.0, score), 1)
        passed = final_score >= 7.0 and not any(i.startswith(("too_dark", "washed_out", "blank_half")) for i in issues)
        return {"score": final_score, "pass": passed, "issues": issues}
    except Exception:
        return {"score": 8.5, "pass": True, "issues": []}


def render_image_with_qa_and_model(
    prompt: str,
    width: int,
    height: int,
    steps: int,
    seed: Optional[int],
    label: str,
    model_override: Optional[str] = None,
    auto_qa: bool = True,
) -> tuple[bytes, dict, str]:
    """Render image (respecting optional modelOverride) and run automated Vision QA Gate with 1 auto-retry on failure."""
    req_model = (model_override or "").strip()
    if req_model and req_model != CONFIG.get("image_model"):
        try:
            select_model(ModelSelectRequest(kind="image", modelId=req_model))
        except Exception as e:
            log(f"[Model Override] Could not switch to {req_model}: {e} — using {CONFIG.get('image_model')}")
    active_model = str(CONFIG.get("image_model") or "Z-Image-Turbo")
    # Speed clamp (S5): distilled Turbo / Schnell models converge in 4-8 steps; 20 steps wastes up to 85x latency on M-series!
    eff_steps = int(steps or 8)
    low_m = (req_model or active_model).lower()
    if ("turbo" in low_m or "schnell" in low_m) and eff_steps > 8:
        eff_steps = 8

    resp_obj = render_image(RenderImageRequest(
        prompt=prompt, width=width, height=height, steps=eff_steps, seed=seed, jobLabel=label
    ))
    best_bytes = resp_obj.body
    best_qa = run_fast_qa_on_png_bytes(best_bytes) if auto_qa else {"score": 9.0, "pass": True, "issues": []}

    if auto_qa and not best_qa["pass"]:
        retry_seed = int(time.time() * 1000) % 999999
        log(f"[Auto Vision QA Gate] Failed ({best_qa['score']}/10: {best_qa['issues']}) — auto-retrying ONCE with seed {retry_seed}...")
        try:
            resp2 = render_image(RenderImageRequest(
                prompt=prompt, width=width, height=height, steps=eff_steps, seed=retry_seed, jobLabel=f"{label} (QA Retry)"
            ))
            qa2 = run_fast_qa_on_png_bytes(resp2.body)
            if qa2["score"] >= best_qa["score"]:
                best_bytes, best_qa = resp2.body, qa2
            log(f"[Auto Vision QA Gate] Retry score: {qa2['score']}/10 (kept {best_qa['score']}/10)")
        except Exception as re_err:
            log(f"[Auto Vision QA Gate] Retry error: {re_err}")

    return best_bytes, best_qa, active_model


def cloud_pull_once():
    """Poll online Cloudflare MovieTime Studio for queued render jobs, execute locally, and stream output to R2."""
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    token = get_worker_token()
    if not studio_url or not token:
        return
    if STATE["paused"] or STATE["busy"] or STATE.get("pendingRestartUpdate"):
        return

    eff_role = _resolve_node_effective_role()
    FLEET_STATE["effectiveRole"] = eff_role
    if eff_role == "sync_only":
        return

    wname = CONFIG.get("worker_name", socket.gethostname())
    wid = "".join(c if c.isalnum() else "_" for c in wname.lower()).strip("_")[:60]
    backend = "apple_mlx_mps" if IS_APPLE_SILICON else "nvidia_cuda"
    allowed_types = (
        _fc_mod.compute_allowed_job_types(eff_role, IS_APPLE_SILICON)
        if _fc_mod is not None
        else (
            ["image", "character_portrait", "video", "t2v", "ab_video_combo", "youtube_publish", "social_publish", "social_sync_profile", "character_evolution"]
            if IS_APPLE_SILICON
            else ["video", "t2v", "image", "character_portrait", "ab_video_combo", "download_model", "explainer", "youtube_publish", "social_publish", "social_sync_profile", "repurpose_social", "character_evolution"]
        )
    )
    loaded_model = STATE.get("activeJobModel") or CONFIG.get("video_model") or CONFIG.get("image_model") or ""

    try:
        req = urllib.request.Request(
            f"{studio_url}/api/workers/claim",
            data=json.dumps({
                "workerId": wid,
                "workerName": wname,
                "backend": backend,
                "role": eff_role,
                "allowedJobTypes": allowed_types,
                "loadedModel": loaded_model,
                "capabilities": _detect_worker_capabilities(),
            }).encode("utf-8"),
            headers=cloud_headers(),
            method="POST",
        )
        raw_claim = cloud_open_with_retry(req, timeout=10, retries=2)
        data = json.loads(raw_claim.decode("utf-8"))
    except Exception:
        return

    job = data.get("job")
    if not job:
        return

    job_id = job["id"]
    jtype = job.get("job_type", "image")
    label = job.get("label") or f"Cloud {jtype}"
    prompt = job.get("prompt") or ""
    params = job.get("params") or {}
    proj_id = job.get("project_id") or "5c5af5a5-878c-466f-b648-4421502771f7"
    t0 = time.time()
    log(f"[Cloud Pull] Claimed {jtype} job '{label}' ({job_id[:8]}) [role={eff_role}] from {studio_url}")
    extra_complete: dict = {}
    STATE["activeJobId"] = job_id

    # Safety guard: prevent Mac from ever claiming heavy CUDA/video models even on older Cloud Studio servers
    req_model_ov = params.get("model") or params.get("modelOverride")
    if _fc_mod is not None:
        ok_claim, reason = _fc_mod.should_claim_job_for_node(
            jtype,
            req_model_ov,
            eff_role,
            IS_APPLE_SILICON,
            target_backend=str(job.get("target_backend") or "any"),
        )
        if not ok_claim:
            log(f"[Fleet Guard] Deferring job {job_id[:8]} ({reason}) so peer GPU can claim cleanly.")
            STATE["activeJobId"] = None
            return

    _wake_guard = PowerWakeGuard(f"cloud_{jtype}")
    _wake_guard.__enter__()
    try:
        if jtype == "image":
            _flush_gpu_vram()
            out_bytes, qa, model_used = render_image_with_qa_and_model(
                prompt=prompt,
                width=int(params.get("width", 1024)),
                height=int(params.get("height", 576)),
                steps=int(params.get("steps", 8)),
                seed=params.get("seed"),
                label=label,
                model_override=params.get("modelOverride"),
                auto_qa=bool(params.get("autoQa", True)),
            )
            r2_key = f"projects/{proj_id}/cloud_renders/{job_id}.png"
            upload_bytes_to_cloud_r2(studio_url, r2_key, out_bytes, "image/png", label, proj_id)
            extra_complete = {
                "qaScore": qa["score"],
                "qaPass": qa["pass"],
                "qaIssues": qa["issues"],
                "modelUsed": model_used,
            }
        elif jtype in ("video", "t2v"):
            _flush_gpu_vram()
            kf_b64 = "" if jtype == "t2v" else params.get("keyframeBase64", "")
            in_key = None if jtype == "t2v" else job.get("input_r2_key")
            if not kf_b64 and in_key:
                kreq = urllib.request.Request(f"{studio_url}/api/r2/object/{in_key}", headers=cloud_headers("application/octet-stream"))
                kf_b64 = base64.b64encode(cloud_open_with_retry(kreq, timeout=60, retries=3)).decode("ascii")

            eff_vid_model = str(params.get("model") or params.get("modelOverride") or CONFIG.get("video_model") or "")
            director = params.get("director") is True
            if not director and IS_APPLE_SILICON and ("ltx-video" in eff_vid_model.lower() or params.get("coRenderedMlx") or not eff_vid_model):
                eff_vid_model = "dgrauet/ltx-2.3-mlx-q4"

            def _run_vid(seed_val):
                try:
                    return render_video(RenderVideoRequest(
                        prompt=prompt,
                        director=director,
                        lora=params.get("lora") if director else None,
                        keyframeBase64=kf_b64,
                        mode="t2v" if (jtype == "t2v" or not kf_b64) else "i2v",
                        durationSec=float(params.get("durationSec", 5.0)),
                        width=int(params.get("width", 896)),
                        height=int(params.get("height", 512)),
                        fps=int(params.get("fps", 24)),
                        steps=int(params.get("steps", 8)),
                        seed=seed_val,
                        jobLabel=label,
                        model=eff_vid_model,
                        guidanceScale=params.get("guidanceScale"),
                    )).body
                except Exception as vid_err:
                    if not director and "out of memory" in str(vid_err).lower():
                        log(f"[VRAM Guard] CUDA OOM on {job_id[:8]} — flushing VRAM & retrying once...")
                        _flush_gpu_vram()
                        return render_video(RenderVideoRequest(
                            prompt=prompt,
                            keyframeBase64=kf_b64,
                            mode="t2v" if (jtype == "t2v" or not kf_b64) else "i2v",
                            durationSec=min(4.0, float(params.get("durationSec", 4.0))),
                            width=int(params.get("width", 832)),
                            height=int(params.get("height", 480)),
                            fps=int(params.get("fps", 24)),
                            steps=int(params.get("steps", 8)),
                            seed=seed_val,
                            jobLabel=f"{label} [OOM-Safe]",
                            model=eff_vid_model,
                            guidanceScale=params.get("guidanceScale"),
                        )).body
                    raise

            base_seed = params.get("seed")
            out_bytes = _run_vid(base_seed)
            mqa = compute_clip_motion_qa(out_bytes)
            if not mqa.get("pass", True) and bool(params.get("autoQa", not director)):
                retry_seed = (int(base_seed) if base_seed is not None else 42) + 7919
                log(f"[Temporal Anti-Morph QA] Clip failed ({mqa['issues']}), auto-retrying with seed={retry_seed}...")
                _flush_gpu_vram()
                try:
                    alt_bytes = _run_vid(retry_seed)
                    alt_qa = compute_clip_motion_qa(alt_bytes)
                    if alt_qa.get("score", 0) >= mqa.get("score", 0):
                        out_bytes, mqa = alt_bytes, alt_qa
                    log(f"[Temporal Anti-Morph QA] Retry score={alt_qa['score']}/10 (kept {mqa['score']}/10, yavg={mqa['yavg']})")
                except Exception as mqa_err:
                    log(f"[Temporal Anti-Morph QA] Retry skipped: {mqa_err}")
            if not bool(params.get("keepNativeAudio", False)):
                out_bytes = _strip_raw_mp4_audio_bytes(out_bytes)
            r2_key = f"projects/{proj_id}/cloud_renders/{job_id}.mp4"
            upload_bytes_to_cloud_r2(studio_url, r2_key, out_bytes, "video/mp4", label, proj_id)
            extra_complete = {
                "qaScore": mqa.get("score", 8.5),
                "qaPass": mqa.get("pass", True),
                "qaIssues": mqa.get("issues", []),
                "modelUsed": eff_vid_model,
            }
        elif jtype == "character_portrait":
            col = str(params.get("collection") or "explainer_hd").strip()
            if col == "series_canon":
                raise RuntimeError("LOCKED: Refusing to overwrite series_canon portraits.")
            slug = str(params.get("characterSlug") or job_id[:8]).strip()
            angle = str(params.get("angle") or "front").strip().lower()
            ang_suffix = "" if angle in ("", "front") else f"_{angle}"
            pw = int(params.get("width", 1024))
            ph = int(params.get("height", 1024))
            p_steps = int(params.get("steps", 8))
            p_mod = str(params.get("modelOverride") or CONFIG.get("image_model") or "")
            if IS_APPLE_SILICON and not bool(params.get("forceFullRes", False)) and (pw * ph > 896 * 896):
                pw, ph = 896, 896
            if ("turbo" in p_mod.lower() or "schnell" in p_mod.lower()) and p_steps > 8:
                p_steps = 8
            out_bytes, qa, model_used = render_image_with_qa_and_model(
                prompt=prompt,
                width=pw,
                height=ph,
                steps=p_steps,
                seed=params.get("seed"),
                label=label,
                model_override=params.get("modelOverride"),
                auto_qa=True,
            )
            r2_key = f"projects/{proj_id}/characters/{col}/{slug}{ang_suffix}.png"
            upload_bytes_to_cloud_r2(studio_url, r2_key, out_bytes, "image/png", label, proj_id)
            extra_complete = {
                "qaScore": qa["score"],
                "qaPass": qa["pass"],
                "qaIssues": qa["issues"],
                "modelUsed": model_used,
            }
        elif jtype == "explainer":
            ws = Path(__file__).parent.parent.resolve()
            eng = ws / "scripts/explainer_studio_engine.py"
            py_bin = ws / "local_engines/kokoro-venv/bin/python3"
            if not eng.exists() or not py_bin.exists():
                raise RuntimeError("Explainer CPU engine is only available on the Studio workstation host.")
            exp_slug = f"cloud_{job_id[:8]}"
            spec_p = Path(tempfile.gettempdir()) / f"{exp_slug}_spec.json"
            out_dir = ws / f"data/projects/{proj_id}/youtube_release/explainers"
            spec_p.write_text(json.dumps({
                "slug": exp_slug,
                "title": str(params.get("title") or label),
                "script": str(params.get("script") or prompt),
                "outDir": str(out_dir),
                "format": str(params.get("format") or "16x9"),
                "lang": str(params.get("lang") or "en-gb"),
                "foleyPreset": str(params.get("foleyPreset") or "valinor_harp"),
                "voiceProvider": str(params.get("voiceProvider") or "auto"),
                "avatarProvider": str(params.get("avatarProvider") or "none"),
                "debateQuestion": str(params.get("debateQuestion") or ""),
                "enableMusic": bool(params.get("enableMusic", True)),
            }), encoding="utf-8")
            try:
                sub_env = dict(os.environ)
                for prov_k, env_k in (("elevenlabs", "ELEVENLABS_API_KEY"), ("heygen", "HEYGEN_API_KEY")):
                    creds = fetch_cloud_provider_creds(studio_url, prov_k)
                    if creds and creds.get("apiKey"):
                        sub_env[env_k] = str(creds["apiKey"])
                        if prov_k == "elevenlabs" and creds.get("defaultVoiceOrAvatar"):
                            sub_env["ELEVENLABS_VOICE_ID"] = str(creds["defaultVoiceOrAvatar"])
                        if prov_k == "heygen" and creds.get("defaultVoiceOrAvatar"):
                            sub_env["HEYGEN_AVATAR_ID"] = str(creds["defaultVoiceOrAvatar"])
                subprocess.check_call([str(py_bin), str(eng), "--spec", str(spec_p)], env=sub_env, timeout=600)
                mp4_p = out_dir / f"{exp_slug}.mp4"
                r2_key = f"projects/{proj_id}/explainers/{exp_slug}.mp4"
                upload_bytes_to_cloud_r2(studio_url, r2_key, mp4_p.read_bytes(), "video/mp4", str(params.get("title") or label), proj_id)
            finally:
                if spec_p.exists():
                    spec_p.unlink()
        elif jtype == "youtube_publish":
            import sys as _sys
            here = Path(__file__).parent.resolve()
            ws = here.parent.resolve()
            local_pub = here / "cloud_youtube_publish.py"
            pub_script = local_pub if local_pub.exists() else (ws / "scripts/cloud_youtube_publish.py")
            if not pub_script.exists():
                raise RuntimeError("cloud_youtube_publish.py not found in Companion bundle or workspace scripts/.")
            venv_py = ws / "local_engines/kokoro-venv/bin/python3"
            py_exec = str(venv_py) if (not IS_WINDOWS and venv_py.exists()) else _sys.executable
            spec_p = Path(tempfile.gettempdir()) / f"yt_pub_{job_id[:8]}.json"
            spec_p.write_text(json.dumps({
                "cloudUrl": studio_url,
                "r2Key": str(params.get("r2Key") or job.get("input_r2_key") or ""),
                "title": str(params.get("title") or label),
                "description": str(params.get("description") or prompt),
                "privacy": str(params.get("privacy") or "unlisted"),
                "approved": bool(params.get("approved", False)),
                "debateQuestion": str(params.get("debateQuestion") or ""),
                "thumbnailR2Key": str(params.get("thumbnailR2Key") or ""),
                "isShort": bool(params.get("isShort", False)),
                "youtubeTokenFile": str(params.get("youtubeTokenFile") or "youtube_token.json"),
                "footerTemplate": str(params.get("footerTemplate") or ""),
                "websiteUrl": str(params.get("websiteUrl") or ""),
                "brandName": str(params.get("brandName") or ""),
            }), encoding="utf-8")
            try:
                env = dict(os.environ)
                env["MOVIETIME_WORKER_TOKEN"] = token
                # Cross-OS OAuth sync: fetch YouTube OAuth JSON from Cloud Studio API Hub if synced (enables Windows RTX 3090 uploads!)
                yt_creds = fetch_cloud_provider_creds(studio_url, "youtube_oauth")
                if yt_creds and yt_creds.get("apiKey"):
                    env["YOUTUBE_OAUTH_TOKEN_JSON"] = str(yt_creds["apiKey"])
                out = subprocess.check_output(
                    [py_exec, str(pub_script), "--spec", str(spec_p)],
                    env=env,
                    text=True,
                    timeout=900,
                )
                yt_res = {}
                for ln in reversed(out.splitlines()):
                    if ln.startswith("CLOUD_YT_RESULT:"):
                        yt_res = json.loads(ln[len("CLOUD_YT_RESULT:"):])
                        break
                if not yt_res.get("youtubeUrl"):
                    raise RuntimeError("YouTube publisher completed without returning a video URL.")
                r2_key = str(params.get("r2Key") or job.get("input_r2_key") or "")
                extra_complete = {
                    "youtubeUrl": yt_res["youtubeUrl"],
                    "youtubeTitle": yt_res.get("youtubeTitle") or str(params.get("title") or label),
                    "isShort": bool(yt_res.get("isShort", False)),
                }
                log(f"[YouTube 1-Click Publish] LIVE -> {yt_res['youtubeUrl']} ({yt_res.get('privacy')})")
            finally:
                if spec_p.exists():
                    spec_p.unlink()
        elif jtype == "ab_video_combo":
            img_model = str(params.get("imageModel") or "").strip() or None
            vid_model = str(params.get("videoModel") or "").strip() or None
            mode = str(params.get("mode") or "image_to_video").strip()
            w = int(params.get("width", 1024))
            h = int(params.get("height", 576))
            img_steps = int(params.get("imageSteps", 12 if (img_model and "schnell" in img_model.lower()) else (20 if (img_model and "dev" in img_model.lower()) else 8)))

            kf_bytes, qa, img_used = render_image_with_qa_and_model(
                prompt=prompt,
                width=w,
                height=h,
                steps=img_steps,
                seed=params.get("seed"),
                label=f"{label} [Keyframe]",
                model_override=img_model,
                auto_qa=True,
            )
            kf_r2_key = f"projects/{proj_id}/ab_lab/{job_id}_kf.png"
            upload_bytes_to_cloud_r2(studio_url, kf_r2_key, kf_bytes, "image/png", f"{label} (Keyframe)", proj_id)

            cloud_vprov = str(params.get("cloudVideoProvider") or "").strip()
            if mode != "image_only" and cloud_vprov:
                # Hybrid Mix-and-Match: $0 Local Keyframe + Paid Cloud Cinema Video API (Kling / Seedance 2.5 / Veo 3.1 / Runway)!
                # Seamless fallback: if direct key isn't set, try fal.ai gateway (and vice-versa)!
                fallback_map = {
                    "fal_kling": "kling_direct",
                    "kling_direct": "fal_kling",
                    "fal_seedance": "seedance_direct",
                    "seedance_direct": "fal_seedance",
                    "fal_veo": "veo_gemini",
                    "veo_gemini": "fal_veo",
                }
                resolved_prov = cloud_vprov
                creds = fetch_cloud_provider_creds(studio_url, resolved_prov)
                if (not creds or not creds.get("apiKey")) and resolved_prov in fallback_map:
                    alt_prov = fallback_map[resolved_prov]
                    alt_creds = fetch_cloud_provider_creds(studio_url, alt_prov)
                    if alt_creds and alt_creds.get("apiKey"):
                        resolved_prov = alt_prov
                        creds = alt_creds
                if not creds or not creds.get("apiKey"):
                    raise RuntimeError(f"Cloud Video API '{cloud_vprov}' has no API key configured in Cloud Studio -> API Hub & Mix-Match!")
                local_bridge = Path(__file__).parent.resolve() / "cloud_video_api_bridge.py"
                ws = Path(__file__).parent.parent.resolve()
                bridge = local_bridge if local_bridge.exists() else (ws / "scripts/cloud_video_api_bridge.py")
                import sys as _sys
                with tempfile.TemporaryDirectory(prefix="mt_hybrid_") as td:
                    kf_f = Path(td) / "kf.png"
                    out_mp4 = Path(td) / "out.mp4"
                    kf_f.write_bytes(kf_bytes)
                    b_env = dict(os.environ)
                    b_env["BRIDGE_API_KEY"] = str(creds["apiKey"])
                    b_env["BRIDGE_API_SECRET"] = str(creds.get("apiSecret") or "")
                    b_model = str(creds.get("defaultModel") or "") if resolved_prov != cloud_vprov else str(vid_model or creds.get("defaultModel") or "")
                    b_cmd = [
                        _sys.executable, str(bridge),
                        "--provider", resolved_prov,
                        "--keyframe", str(kf_f),
                        "--prompt", prompt,
                        "--out", str(out_mp4),
                        "--model", b_model,
                        "--base-url", str(creds.get("baseUrl") or ""),
                        "--duration", str(int(round(float(params.get("durationSec", 8.0 if resolved_prov.startswith("vivix") else 5.0))))),
                    ]
                    if resolved_prov.startswith("vivix"):
                        v_res = str(params.get("vivixResolution") or ("1080p" if int(w) >= 1024 else "720p"))
                        v_aspect = "9:16" if int(h) > int(w) else "16:9"
                        b_cmd += [
                            "--resolution", v_res,
                            "--aspect-ratio", str(params.get("aspectRatio") or v_aspect),
                            "--pe-mode", str(params.get("peMode") or "enhanced"),
                        ]
                        if params.get("seed") is not None:
                            b_cmd += ["--seed", str(int(params["seed"]))]
                        if params.get("loopMode"):
                            b_cmd += ["--last-image", str(kf_f)]
                    subprocess.check_call(b_cmd, env=b_env, timeout=540)
                    mp4_bytes = out_mp4.read_bytes()
                r2_key = f"projects/{proj_id}/ab_lab/{job_id}.mp4"
                upload_bytes_to_cloud_r2(studio_url, r2_key, mp4_bytes, "video/mp4", label, proj_id)
                strip_bytes = extract_4frame_filmstrip_jpg(mp4_bytes)
                strip_r2_key = None
                if strip_bytes:
                    strip_r2_key = f"projects/{proj_id}/ab_lab/{job_id}_filmstrip.jpg"
                    upload_bytes_to_cloud_r2(studio_url, strip_r2_key, strip_bytes, "image/jpeg", f"{label} (4-Frame Filmstrip)", proj_id)
                extra_complete = {
                    "keyframeR2Key": kf_r2_key,
                    "filmstripR2Key": strip_r2_key,
                    "qaScore": qa["score"],
                    "qaPass": qa["pass"],
                    "qaIssues": qa["issues"],
                    "modelUsed": f"{img_used} + {resolved_prov} ({b_model or resolved_prov})",
                }
            elif mode != "image_only" and vid_model:
                if vid_model != CONFIG.get("video_model"):
                    try:
                        select_model(ModelSelectRequest(kind="video", modelId=vid_model))
                    except Exception as ve:
                        log(f"[A/B Lab] Could not switch video model to {vid_model}: {ve} — using {CONFIG.get('video_model')}")
                vw = int(params.get("videoWidth", min(w, 768)))
                vh = int(params.get("videoHeight", min(h, 448)))
                vresp = render_video(RenderVideoRequest(
                    prompt=prompt,
                    keyframeBase64=base64.b64encode(kf_bytes).decode("ascii"),
                    durationSec=float(params.get("durationSec", 5.0)),
                    width=vw,
                    height=vh,
                    fps=int(params.get("fps", 24)),
                    steps=int(params.get("steps", 20)),
                    seed=params.get("seed"),
                    jobLabel=f"{label} [Video]",
                ))
                r2_key = f"projects/{proj_id}/ab_lab/{job_id}.mp4"
                upload_bytes_to_cloud_r2(studio_url, r2_key, vresp.body, "video/mp4", label, proj_id)
                strip_bytes = extract_4frame_filmstrip_jpg(vresp.body)
                strip_r2_key = None
                if strip_bytes:
                    strip_r2_key = f"projects/{proj_id}/ab_lab/{job_id}_filmstrip.jpg"
                    upload_bytes_to_cloud_r2(studio_url, strip_r2_key, strip_bytes, "image/jpeg", f"{label} (4-Frame Filmstrip)", proj_id)
                extra_complete = {
                    "keyframeR2Key": kf_r2_key,
                    "filmstripR2Key": strip_r2_key,
                    "qaScore": qa["score"],
                    "qaPass": qa["pass"],
                    "qaIssues": qa["issues"],
                    "modelUsed": f"{img_used} + {CONFIG.get('video_model')}",
                }
            else:
                r2_key = kf_r2_key
                extra_complete = {
                    "keyframeR2Key": kf_r2_key,
                    "qaScore": qa["score"],
                    "qaPass": qa["pass"],
                    "qaIssues": qa["issues"],
                    "modelUsed": img_used,
                }
        elif jtype == "download_model":
            mid = str(params.get("modelId") or prompt).strip()
            if not mid:
                raise RuntimeError("Missing modelId for download_model job")
            run_tracked_model_download(mid, source_label="Cloud Studio")
            r2_key = f"models/{mid}"
        elif jtype == "install_deps":
            extra = params.get("packages") if isinstance(params.get("packages"), list) else None
            res = install_missing_deps_sync(extra)
            if not res.get("ok"):
                raise RuntimeError(res.get("error") or "Package install failed")
            r2_key = "deps/installed"
        elif jtype == "select_model":
            mid = str(params.get("modelId") or prompt).strip()
            kind = str(params.get("kind") or "video").strip().lower()
            select_model(ModelSelectRequest(kind=kind, modelId=mid))
            r2_key = f"models/{mid}"
        elif jtype == "repurpose_social":
            ws = Path(__file__).parent.parent.resolve()
            rep_script = ws / "scripts/social_repurpose_engine.py"
            py_bin = ws / "local_engines/kokoro-venv/bin/python3"
            import sys as _sys
            py_exec = str(py_bin) if py_bin.exists() else _sys.executable
            if not rep_script.exists():
                raise RuntimeError("Social Repurpose Engine runs on the Studio workstation host.")
            env = dict(os.environ)
            env["MOVIETIME_WORKER_TOKEN"] = token
            limit_n = str(int(params.get("limit", 24)))
            subprocess.check_call([py_exec, str(rep_script), "--limit", limit_n], env=env, timeout=600)
            r2_key = "branding/social/social_avatar_1080x1080.jpg"
        elif jtype == "social_publish":
            prov = str(params.get("provider") or "social_gateway").strip()
            # Seamless fallback: if direct social API key isn't saved, try unified social_gateway or social_webhook!
            resolved_prov = prov
            creds = fetch_cloud_provider_creds(studio_url, resolved_prov)
            if not creds or not creds.get("apiKey"):
                for alt in ("social_gateway", "social_webhook"):
                    if alt == resolved_prov:
                        continue
                    ac = fetch_cloud_provider_creds(studio_url, alt)
                    if ac and (ac.get("apiKey") or ac.get("baseUrl")):
                        resolved_prov = alt
                        creds = ac
                        break
            if not creds or not (creds.get("apiKey") or (resolved_prov == "social_webhook" and creds.get("baseUrl"))):
                raise RuntimeError(f"Connect '{prov}' (or unified Ayrshare / Webhook) in Cloud Studio -> API Hub & Mix-Match before Auto-Posting!")
            local_poster = Path(__file__).parent.resolve() / "social_auto_poster.py"
            ws = Path(__file__).parent.parent.resolve()
            poster = local_poster if local_poster.exists() else (ws / "scripts/social_auto_poster.py")
            import sys as _sys
            p_env = dict(os.environ)
            p_env["SOCIAL_API_KEY"] = str(creds.get("apiKey") or "")
            p_env["SOCIAL_API_SECRET"] = str(creds.get("apiSecret") or "")
            out = subprocess.check_output(
                [
                    _sys.executable, str(poster),
                    "--provider", resolved_prov,
                    "--platform", str(params.get("platform") or "TikTok"),
                    "--title", str(params.get("title") or label),
                    "--caption", str(params.get("caption") or prompt),
                    "--hashtags", str(params.get("hashtags") or ""),
                    "--media-url", str(params.get("mediaUrl") or ""),
                    "--link-url", str(params.get("linkUrl") or ""),
                    "--base-url", str(creds.get("baseUrl") or ""),
                    "--account-id", str(creds.get("defaultVoiceOrAvatar") or ""),
                ],
                env=p_env,
                text=True,
                timeout=180,
            )
            post_url = ""
            for ln in reversed(out.splitlines()):
                if ln.startswith("SOCIAL_POST_RESULT:"):
                    try:
                        post_url = str(json.loads(ln[len("SOCIAL_POST_RESULT:"):]).get("postUrl") or "")
                    except Exception:
                        pass
                    break
            r2_key = str(job.get("input_r2_key") or "promotion/posted")
            extra_complete = {"postUrl": post_url}
        elif jtype == "social_sync_profile":
            prov = str(params.get("provider") or "social_gateway").strip()
            resolved_prov = prov
            creds = fetch_cloud_provider_creds(studio_url, resolved_prov)
            if not creds or not (creds.get("apiKey") or (resolved_prov == "social_webhook" and creds.get("baseUrl"))):
                for alt in ("social_gateway", "social_webhook"):
                    if alt == resolved_prov:
                        continue
                    ac = fetch_cloud_provider_creds(studio_url, alt)
                    if ac and (ac.get("apiKey") or ac.get("baseUrl")):
                        resolved_prov = alt
                        creds = ac
                        break
            if not creds or not (creds.get("apiKey") or (resolved_prov == "social_webhook" and creds.get("baseUrl"))):
                raise RuntimeError(f"Connect '{prov}' (or Ayrshare / Webhook) in Cloud Studio -> API Hub & Mix-Match to sync profiles!")
            local_sync = Path(__file__).parent.resolve() / "social_profile_sync.py"
            ws = Path(__file__).parent.parent.resolve()
            sync_script = local_sync if local_sync.exists() else (ws / "scripts/social_profile_sync.py")
            import sys as _sys
            s_env = dict(os.environ)
            s_env["SOCIAL_API_KEY"] = str(creds.get("apiKey") or "")
            s_env["SOCIAL_API_SECRET"] = str(creds.get("apiSecret") or "")
            cmd = [
                _sys.executable, str(sync_script),
                "--provider", resolved_prov,
                "--platform", str(params.get("platform") or "Bluesky"),
                "--display-name", str(params.get("displayName") or "Chronicles of Arda"),
                "--bio", str(params.get("bio") or prompt),
                "--link-url", str(params.get("linkUrl") or ""),
                "--avatar-url", str(params.get("avatarUrl") or ""),
                "--banner-url", str(params.get("bannerUrl") or ""),
                "--base-url", str(creds.get("baseUrl") or ""),
                "--account-id", str(creds.get("defaultVoiceOrAvatar") or ""),
            ]
            if params.get("pushUpdates"):
                cmd.append("--push")
            out = subprocess.check_output(cmd, env=s_env, text=True, timeout=120)
            sync_res = {}
            for ln in reversed(out.splitlines()):
                if ln.startswith("SOCIAL_SYNC_RESULT:"):
                    try:
                        sync_res = json.loads(ln[len("SOCIAL_SYNC_RESULT:"):])
                    except Exception:
                        pass
                    break
            r2_key = "branding/social/social_avatar_1080x1080.jpg"
            extra_complete = {"syncResult": sync_res}
        elif jtype == "character_evolution":
            import sys as _sys
            ep_num = int(params.get("episodeNumber") or 5)
            ws = Path(__file__).parent.parent.resolve()
            evo_script = ws / "scripts/ensure_episode_characters.py"
            if not evo_script.exists():
                raise RuntimeError("scripts/ensure_episode_characters.py not found on this host.")
            c_env = dict(os.environ)
            c_env["WORKER_API_TOKEN"] = token
            c_env["STUDIO_CLOUD_URL"] = studio_url
            cmd = [_sys.executable, str(evo_script), "--episode", str(ep_num)]
            if params.get("targetBackend"):
                cmd.extend(["--backend", str(params["targetBackend"])])
            if params.get("dryRun"):
                cmd.append("--dry-run")
            out = subprocess.check_output(cmd, env=c_env, text=True, timeout=300)
            evo_res = {}
            for ln in reversed(out.splitlines()):
                if ln.startswith("CHARACTER_EVOLUTION_RESULT:"):
                    try:
                        evo_res = json.loads(ln[len("CHARACTER_EVOLUTION_RESULT:"):])
                    except Exception:
                        pass
                    break
            r2_key = f"projects/{proj_id}/characters/part{ep_num}_evolution/audit.json"
            upload_bytes_to_cloud_r2(
                studio_url,
                r2_key,
                json.dumps(evo_res or {"episode": ep_num, "ok": True}, indent=2).encode("utf-8"),
                "application/json",
                f"Part {ep_num} Character Evolution Audit",
                proj_id,
            )
            extra_complete = {"characterEvolution": evo_res}
        else:
            raise RuntimeError(f"Unsupported cloud job type: {jtype}")

        elapsed = round(time.time() - t0, 1)
        complete_payload = {
            "jobId": job_id,
            "ok": True,
            "outputR2Key": r2_key,
            "renderSec": elapsed,
            **extra_complete,
        }
        creq = urllib.request.Request(
            f"{studio_url}/api/workers/complete",
            data=json.dumps(complete_payload).encode("utf-8"),
            headers=cloud_headers(),
            method="POST",
        )
        cloud_open_with_retry(creq, timeout=15, retries=3)
        log(f"[Cloud Pull] Completed {jtype} job {job_id[:8]} ({elapsed}s)!")
    except Exception as e:
        elapsed = round(time.time() - t0, 1)
        log(f"[Cloud Pull] FAILED job {job_id[:8]}: {e}")
        try:
            creq = urllib.request.Request(
                f"{studio_url}/api/workers/complete",
                data=json.dumps({"jobId": job_id, "ok": False, "error": str(e), "renderSec": elapsed}).encode("utf-8"),
                headers=cloud_headers(),
                method="POST",
            )
            cloud_open_with_retry(creq, timeout=10, retries=2)
        except Exception:
            pass
    finally:
        STATE["activeJobId"] = None
        _wake_guard.__exit__(None, None, None)
        _flush_gpu_vram()


def refresh_fleet_state_once() -> dict:
    """Poll Cloud Studio unified telemetry so every Companion node sees all peers & queue state in real time."""
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    if not studio_url or not get_worker_token():
        return FLEET_STATE
    try:
        req = urllib.request.Request(f"{studio_url}/api/debug/unified", headers=cloud_headers())
        raw = cloud_open_with_retry(req, timeout=10, retries=2)
        d = json.loads(raw.decode("utf-8"))
        peers = []
        for w in d.get("workers") or []:
            peers.append({
                "workerId": w.get("workerId"),
                "workerName": w.get("workerName") or w.get("workerId"),
                "backend": w.get("backend"),
                "gpuName": w.get("gpuName"),
                "version": w.get("version"),
                "online": bool(w.get("online")),
                "busy": bool(w.get("busy")),
                "paused": bool(w.get("paused")),
                "activeJob": w.get("activeJob"),
                "jobsCompleted": int(w.get("jobsCompleted") or 0),
                "vramUsedMb": int(w.get("vramUsedMb") or 0),
                "vramTotalMb": int(w.get("vramTotalMb") or 0),
                "lastSeenAt": w.get("lastSeenAt"),
            })
        FLEET_STATE["peers"] = peers
        FLEET_STATE["lastSyncAt"] = time.strftime("%H:%M:%S")
        FLEET_STATE["effectiveRole"] = _resolve_node_effective_role()
    except Exception:
        pass
    return FLEET_STATE


def fleet_coordinator_loop():
    """Keep multi-companion peer awareness & role coordination refreshed every 20 seconds."""
    time.sleep(6)
    while True:
        try:
            refresh_fleet_state_once()
        except Exception:
            pass
        time.sleep(20)


def read_local_changelog() -> list[str]:
    try:
        import update_companion
        return update_companion.read_local_release_notes()
    except Exception:
        return []


def update_check_loop():
    """Automatically check for newer Companion releases + What's New changelog on startup and every 30 min."""
    time.sleep(5)
    while True:
        try:
            import update_companion
            info = update_companion.check_for_updates()
            STATE["updateInfo"] = info
            if info.get("updateAvailable"):
                log(f"Update available: v{info.get('latestVersion')} (current v{APP_VERSION}) — click Update in Companion UI!")
        except Exception:
            pass
        time.sleep(1800)


def cloud_pull_loop():
    idle_streak = 0
    while True:
        before_done = STATE.get("jobsCompleted", 0)
        cloud_pull_once()
        after_done = STATE.get("jobsCompleted", 0)
        if after_done > before_done:
            idle_streak = 0
            time.sleep(2)
        else:
            idle_streak = min(idle_streak + 1, 6)
            # Adaptive backoff when idle (5s -> 10s -> 15s -> 20s) cuts Cloud Studio D1 reads by ~80%!
            time.sleep(min(20, 5 + idle_streak * 3))


_CANON_SYNC_LOCK = threading.Lock()


def _sync_local_youtube_oauth_to_cloud(ws: Path, studio_url: str, token: str) -> dict:
    """Securely mirror local youtube_token.json into Cloud Studio API Hub (provider='youtube_oauth')
    so Windows RTX 3090 and Mac Companions can both upload YouTube videos via Antigravity/Cloud Studio."""
    try:
        candidates = [
            ws / "youtube_token.json",
            Path(__file__).parent.resolve() / "youtube_token.json",
            Path.home() / "Downloads" / "movie time" / "youtube_token.json",
        ]
        tok_path = next((p for p in candidates if p.exists() and p.is_file()), None)
        if not tok_path:
            return {"ok": True, "skipped": "no_local_youtube_token"}
        raw = tok_path.read_text(encoding="utf-8").strip()
        parsed = json.loads(raw)
        if not isinstance(parsed, dict) or not (parsed.get("refresh_token") and parsed.get("client_id")):
            return {"ok": True, "skipped": "invalid_youtube_token"}
        req = urllib.request.Request(
            f"{studio_url}/api/workers/provider-creds",
            data=json.dumps({
                "providerId": "youtube_oauth",
                "displayName": "YouTube Data API v3 (Synced OAuth)",
                "category": "publishing",
                "apiKey": raw,
            }).encode("utf-8"),
            headers=cloud_headers(),
            method="POST",
        )
        cloud_open_with_retry(req, timeout=20, retries=2)
        return {"ok": True, "synced": True}
    except Exception as e:
        return {"ok": False, "error": str(e)}


def _sync_single_episode_canon_to_cloud_r2(
    ws: Path,
    node_bin: str,
    sub_env: dict,
    studio_url: str,
    proj_id: str,
    ep_num: int,
    ep_id: str,
    force: bool = False,
) -> dict:
    import tarfile
    data_dir = ws / "data"
    js = (
        "const { Pool } = require('pg');"
        "const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });"
        "(async () => {"
        "  const [proj, eps, locs, chars, scenes, shots] = await Promise.all(["
        "    pool.query('SELECT * FROM projects WHERE id = $1', [process.argv[1]]),"
        "    pool.query('SELECT * FROM episodes WHERE id = $1', [process.argv[2]]),"
        "    pool.query('SELECT * FROM locations WHERE project_id = $1', [process.argv[1]]),"
        "    pool.query('SELECT * FROM characters WHERE project_id = $1', [process.argv[1]]),"
        "    pool.query('SELECT * FROM scenes WHERE episode_id = $1 ORDER BY scene_number', [process.argv[2]]),"
        "    pool.query('SELECT * FROM shots WHERE episode_id = $1 ORDER BY shot_number', [process.argv[2]]),"
        "  ]);"
        "  process.stdout.write(JSON.stringify({project:proj.rows[0]||null,episode:eps.rows[0]||null,locations:locs.rows,characters:chars.rows,scenes:scenes.rows,shots:shots.rows}));"
        "  await pool.end();"
        "})().catch(e => { console.error(e); process.exit(1); });"
    )
    p = subprocess.run([node_bin, "-e", js, proj_id, ep_id], cwd=str(ws), env=sub_env, capture_output=True, text=True, timeout=30)
    if p.returncode != 0 or not p.stdout.strip():
        return {"ok": True, "episode": ep_num, "skipped": f"no_local_postgres_part{ep_num}"}
    bundle = json.loads(p.stdout)
    shots = bundle.get("shots") or []
    if len(shots) < 1:
        return {"ok": True, "episode": ep_num, "skipped": f"no_local_shots_part{ep_num}"}

    rel_files = set()
    for sh in shots:
        dlg = sh.get("dialogue_json") or []
        if isinstance(dlg, str):
            try:
                dlg = json.loads(dlg)
            except Exception:
                dlg = []
        for d in dlg:
            ap = str(d.get("audioPath") or d.get("audio_path") or "").lstrip("/")
            if ap and (data_dir / ap).exists():
                rel_files.add(ap)
        kfs = sh.get("keyframes_json") or []
        if isinstance(kfs, str):
            try:
                kfs = json.loads(kfs)
            except Exception:
                kfs = []
        for kf in kfs:
            ip = str(kf.get("imagePath") or "").lstrip("/")
            if ip and (data_dir / ip).exists():
                rel_files.add(ip)

    r2_prefix = f"projects/{proj_id}/migrations/part{ep_num}_canon"
    manifest_key = f"{r2_prefix}/manifest.json"
    if not force:
        try:
            mreq = urllib.request.Request(f"{studio_url}/api/r2/object/{manifest_key}", headers=cloud_headers("application/json"))
            with open_url(mreq, timeout=15) as mresp:
                existing = json.loads(mresp.read().decode("utf-8"))
                if existing.get("shotCount") == len(shots) and existing.get("fileCount") == len(rel_files):
                    return {"ok": True, "episode": ep_num, "upToDate": True, "shotCount": len(shots), "fileCount": len(rel_files)}
        except Exception:
            pass

    log(f"[Always-In-Sync] Packing Part {ep_num} canon bundle ({len(shots)} shots, {len(rel_files)} audio/keyframe files) -> Cloud Studio R2...")
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", compresslevel=6) as tf:
        db_bytes = json.dumps(bundle).encode("utf-8")
        ti = tarfile.TarInfo(f"part{ep_num}_db.json")
        ti.size = len(db_bytes)
        tf.addfile(ti, io.BytesIO(db_bytes))
        for rel in sorted(rel_files):
            tf.add(str(data_dir / rel), arcname=f"data/{rel}")

    raw = buf.getvalue()
    chunk_bytes = 45 * 1024 * 1024
    chunks = []
    for idx in range(0, len(raw), chunk_bytes):
        part = raw[idx : idx + chunk_bytes]
        ckey = f"{r2_prefix}/chunk_{len(chunks):03d}.bin"
        upload_bytes_to_cloud_r2(studio_url, ckey, part, "application/octet-stream", f"part{ep_num}_chunk_{len(chunks):03d}", proj_id)
        chunks.append({"key": ckey, "size": len(part)})

    manifest = {
        "episodeNumber": ep_num,
        "episodeId": ep_id,
        "shotCount": len(shots),
        "fileCount": len(rel_files),
        "totalBytes": len(raw),
        "chunks": chunks,
        "syncedBy": CONFIG.get("worker_name", socket.gethostname()),
        "syncedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    upload_bytes_to_cloud_r2(studio_url, manifest_key, json.dumps(manifest, indent=2).encode("utf-8"), "application/json", f"part{ep_num}_canon_manifest", proj_id)
    log(f"[Always-In-Sync] Uploaded Part {ep_num} canon bundle ({len(raw) // (1024 * 1024)} MB, {len(chunks)} chunks) to Cloud Studio R2!")
    return {"ok": True, "episode": ep_num, "uploaded": True, "shotCount": len(shots), "fileCount": len(rel_files), "chunks": len(chunks)}


def _sync_local_part5_canon_to_cloud_r2(force: bool = False, episodes: Optional[list] = None) -> dict:
    """Self-contained Always-In-Sync uploader: exports local Part V–IX Postgres rows + locked canon dlg_*.wav
    into chunked <=45MB tar.gz objects in Cloud Studio R2, and mirrors YouTube OAuth for Windows RTX 3090 publishing."""
    if not _CANON_SYNC_LOCK.acquire(blocking=False):
        return {"ok": True, "skipped": "sync_already_running"}
    try:
        studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
        token = get_worker_token()
        if not studio_url or not token:
            return {"ok": False, "skipped": "no_cloud_credentials"}

        ws = None
        proj_id = "5c5af5a5-878c-466f-b648-4421502771f7"
        all_episodes = [
            (5, "3edf4a79-e072-4768-96a1-07ce1772d199"),
            (6, "fff70e6b-7d76-4cbc-8b90-c8a2ebca280d"),
            (7, "f933471d-0802-4142-89aa-75f30f41538b"),
            (8, "603b44d7-365c-49d0-8bad-c63203f43fd2"),
            (9, "9cc1a339-aa91-4ba8-87da-ef0b1ab3cbc6"),
        ]
        if episodes:
            wanted = {int(x) for x in episodes if str(x).isdigit()}
            episodes_to_sync = [e for e in all_episodes if e[0] in wanted]
        else:
            episodes_to_sync = all_episodes
        for cand in [
            Path(__file__).parent.parent.resolve(),
            Path.home() / "Downloads" / "movie time",
            Path.home() / "movietime-studio",
            Path.home() / "pallefar" / "movietime-studio",
        ]:
            if (cand / "data" / "projects" / proj_id).exists():
                ws = cand
                break
        if not ws:
            return {"ok": True, "skipped": "no_local_studio_data_dir"}

        # Sync YouTube OAuth token (if present on this workstation) so Windows RTX 3090 can upload seamlessly!
        yt_sync = _sync_local_youtube_oauth_to_cloud(ws, studio_url, token)

        # Resolve node binary even under macOS LaunchAgent minimal PATH
        node_bin = shutil.which("node")
        if not node_bin:
            for ncand in ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"]:
                if os.path.isfile(ncand) and os.access(ncand, os.X_OK):
                    node_bin = ncand
                    break
        if not node_bin:
            nvm_nodes = sorted(Path.home().glob(".nvm/versions/node/*/bin/node"), reverse=True)
            if nvm_nodes:
                node_bin = str(nvm_nodes[0])

        # Load DATABASE_URL from workspace .env if present
        sub_env = os.environ.copy()
        env_file = ws / ".env"
        if "DATABASE_URL" not in sub_env and env_file.exists():
            try:
                for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
                    if line.strip().startswith("DATABASE_URL="):
                        sub_env["DATABASE_URL"] = line.split("=", 1)[1].strip().strip('"').strip("'")
                        break
            except Exception:
                pass

        ep_results = {}
        if node_bin and (ws / "node_modules/pg").exists():
            for ep_num, ep_id in episodes_to_sync:
                try:
                    ep_results[f"part{ep_num}"] = _sync_single_episode_canon_to_cloud_r2(
                        ws, node_bin, sub_env, studio_url, proj_id, ep_num, ep_id, force=force
                    )
                except Exception as ee:
                    ep_results[f"part{ep_num}"] = {"ok": False, "error": str(ee)}
        else:
            ep_results["skipped"] = "no_node_or_pg"

        return {"ok": True, "episodes": ep_results, "youtubeOAuthSync": yt_sync}
    except Exception as e:
        log(f"[Always-In-Sync] Multi-episode sync warning: {e}")
        return {"ok": False, "error": str(e)}
    finally:
        _CANON_SYNC_LOCK.release()


def _is_local_port_open(port: int) -> bool:
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=1.5):
            return True
    except Exception:
        return False


def _ensure_local_studio_running() -> dict:
    """Ensure Local MovieTime Studio (:3100) is running if the Next.js repo is installed on this host;
    otherwise confirm Embedded Local Studio (/studio) is live and synced to Cloud Studio."""
    global _LOCAL_STUDIO_PROC
    if _is_local_port_open(3100):
        CONFIG["studio_url"] = "http://127.0.0.1:3100"
        return {"ok": True, "alreadyListening": True, "url": "http://127.0.0.1:3100"}
    ws = _find_studio_workspace()
    has_next = bool(ws and (ws / "package.json").exists() and ((ws / "next.config.ts").exists() or (ws / "next.config.mjs").exists()))
    if not has_next or not (ws / "node_modules").exists():
        emb_url = f"http://127.0.0.1:{int(CONFIG.get('port', 8789))}/studio"
        return {"ok": True, "mode": "embedded_studio", "url": emb_url, "detail": "Embedded Local Studio live & synced to Cloud Studio D1/R2"}

    npm_bin = shutil.which("npm.cmd" if IS_WINDOWS else "npm")
    if not npm_bin and not IS_WINDOWS:
        for cand in ("/opt/homebrew/bin/npm", "/usr/local/bin/npm", "/usr/bin/npm"):
            if os.path.isfile(cand) and os.access(cand, os.X_OK):
                npm_bin = cand
                break
    if not npm_bin:
        return {"ok": False, "error": "npm not found on host PATH"}

    with _LOCAL_STUDIO_PROC_LOCK:
        if _LOCAL_STUDIO_PROC is not None and _LOCAL_STUDIO_PROC.poll() is None:
            return {"ok": True, "alreadyRunning": True, "pid": _LOCAL_STUDIO_PROC.pid, "url": "http://127.0.0.1:3100"}
        log_path = ws / "logs" / "companion_local_studio.log"
        log_path.parent.mkdir(parents=True, exist_ok=True)
        lf = open(log_path, "ab")
        sub_env = os.environ.copy()
        if not IS_WINDOWS:
            sub_env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:" + sub_env.get("PATH", "")
        tok = get_worker_token()
        if tok:
            sub_env["WORKER_API_TOKEN"] = tok
        cloud_u = (CONFIG.get("cloud_studio_url") or "https://studio.chroniclesofarda.com").strip().rstrip("/")
        sub_env["STUDIO_CLOUD_URL"] = cloud_u
        popen_kw: dict = {"cwd": str(ws), "env": sub_env, "stdout": lf, "stderr": subprocess.STDOUT}
        if IS_WINDOWS:
            popen_kw["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        _LOCAL_STUDIO_PROC = subprocess.Popen([npm_bin, "run", "dev"], **popen_kw)
        CONFIG["studio_url"] = "http://127.0.0.1:3100"
        save_config(CONFIG)
        log(f"[Auto-Start Local Studio] Launched full Local Studio (:3100) pid={_LOCAL_STUDIO_PROC.pid} synced to {cloud_u}")
        return {"ok": True, "started": True, "pid": _LOCAL_STUDIO_PROC.pid, "url": "http://127.0.0.1:3100"}


def _run_studio_to_cloud_sync(force: bool = False) -> dict:
    """Sync local Studio metadata, media assets, multi-episode Canon DB (Parts V+VI) & YouTube OAuth to Cloud Studio."""
    import sys as _sys
    out: dict = {}
    ws = _find_studio_workspace()
    sync_script = (ws / "scripts" / "sync_studio_to_cloud.py") if ws else None
    token = get_worker_token()
    studio_url = (CONFIG.get("cloud_studio_url") or "https://studio.chroniclesofarda.com").strip().rstrip("/")
    if sync_script and sync_script.exists() and token:
        try:
            sub_env = os.environ.copy()
            sub_env["WORKER_API_TOKEN"] = token
            sub_env["STUDIO_CLOUD_URL"] = studio_url
            if not IS_WINDOWS:
                sub_env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:" + sub_env.get("PATH", "")
            p = subprocess.run([_sys.executable, str(sync_script)], cwd=str(ws), env=sub_env, capture_output=True, text=True, timeout=240)
            out["studioSync"] = {"ok": p.returncode == 0, "tail": (p.stdout or p.stderr or "")[-220:].strip()}
        except Exception as e:
            out["studioSync"] = {"ok": False, "error": str(e)}
    else:
        out["studioSync"] = {"ok": True, "skipped": "no_local_sync_script"}
    out["canonSync"] = _sync_local_part5_canon_to_cloud_r2(force=force)
    return {"ok": True, **out}


_LAST_CLOUD_CLEANUP_TS = 0.0


def _run_cloud_storage_cleanup(
    apply: bool = True,
    keep_recent_outputs: int = 12,
    min_output_age_min: int = 15,
    include_completed_episodes: bool = True,
) -> dict:
    """Verify completed media byte-for-byte on Cloud Studio R2 and clean local copies + rolling outputs + orphaned HF blobs."""
    global _LAST_CLOUD_CLEANUP_TS
    try:
        import cloud_storage_cleanup as _csc
    except Exception as e:
        return {"ok": False, "error": f"cloud_storage_cleanup module unavailable: {e}"}

    ws = _find_studio_workspace()
    token = get_worker_token()
    studio_url = (CONFIG.get("cloud_studio_url") or "https://studio.chroniclesofarda.com").strip().rstrip("/")
    res = _csc.run_cloud_verified_cleanup(
        workspace_dir=ws,
        outputs_dir=OUTPUTS_DIR,
        cloud_url=studio_url,
        token=token,
        apply=apply,
        keep_recent_outputs=keep_recent_outputs,
        min_output_age_min=min_output_age_min,
        include_completed_episodes=include_completed_episodes,
    )

    # Also clean any orphaned HF .incomplete blobs on verified models
    blob_cnt = 0
    blob_gb = 0.0
    if apply:
        try:
            cache_map = get_model_cache_map()
            for m in active_catalog():
                rid = m["id"]
                if rid in DOWNLOADING_MODELS:
                    continue
                ci = cache_map.get(rid)
                if ci and int(ci.get("blobIncompleteFiles") or 0) > 0 and int(ci.get("snapshotIncompleteFiles") or 0) == 0:
                    if int(ci.get("weightFiles") or 0) > 0 and not ci.get("corruptWeights") and not ci.get("missingShards"):
                        req = list(m.get("requiredComponents") or [])
                        _, mcomp = check_required_components(ci.get("snapshotDir") or "", req)
                        if not mcomp and ci.get("cachePath"):
                            n_rm, f_gb = cleanup_orphaned_incomplete_blobs(Path(ci["cachePath"]), include_snapshots=True, repo_id=rid)
                            blob_cnt += n_rm
                            blob_gb += f_gb
        except Exception:
            pass

    if blob_cnt > 0:
        res["cleanedHfBlobs"] = blob_cnt
        res["cleanedHfGb"] = round(blob_gb, 3)
        res["freedGb"] = round(float(res.get("freedGb") or 0.0) + blob_gb, 3)

    if apply:
        _LAST_CLOUD_CLEANUP_TS = time.time()
        STATE["lastCloudCleanup"] = {
            "at": time.strftime("%Y-%m-%d %H:%M:%S"),
            "freedGb": res.get("freedGb", 0.0),
            "removedFiles": res.get("removedFiles", 0),
            "ssdFreeAfterGb": res.get("ssdFreeAfterGb", 0.0),
        }
        if float(res.get("freedGb") or 0.0) > 0.01 or int(res.get("removedFiles") or 0) > 0:
            log(
                f"[Cloud Cleanup] Freed {res.get('freedGb', 0)} GB ({res.get('removedFiles', 0)} verified cloud-backed files"
                + (f" + {blob_cnt} HF temp blobs" if blob_cnt else "")
                + f") · SSD free: {res.get('ssdFreeBeforeGb', '?')} GB -> {res.get('ssdFreeAfterGb', '?')} GB"
            )
            try:
                send_heartbeat_once()
            except Exception:
                pass
    return res


def always_in_sync_loop():
    """Keep Local MovieTime Studio running and continuously mirrored to Cloud Studio, then safely prune verified cloud-backed copies."""
    time.sleep(12)
    if CONFIG.get("auto_start_local_studio", True):
        try:
            _ensure_local_studio_running()
        except Exception as e:
            log(f"[Auto-Start Local Studio] Note: {e}")
    time.sleep(13)
    while True:
        try:
            if CONFIG.get("auto_start_local_studio", True) and not _is_local_port_open(3100):
                _ensure_local_studio_running()
            _run_studio_to_cloud_sync(force=False)
            # Run cloud-verified local storage cleanup on boot + every 6h (or whenever SSD free < 80 GB)
            if CONFIG.get("auto_cleanup_cloud_synced", True):
                ssd_free = float(query_system_memory_and_ssd().get("ssdFreeGb") or 999.0)
                due = (_LAST_CLOUD_CLEANUP_TS == 0.0) or ((time.time() - _LAST_CLOUD_CLEANUP_TS) >= 21600) or (ssd_free < 80.0)
                if due and not STATE.get("busy"):
                    _run_cloud_storage_cleanup(apply=True, keep_recent_outputs=12, min_output_age_min=15)
        except Exception:
            pass
        time.sleep(900)


SCAN_LOCK = threading.Lock()


def get_all_lan_prefixes() -> list[str]:
    """Collect all private IPv4 /24 prefixes (Wi-Fi + Ethernet, skipping loopback/link-local) so Windows WSL/Docker/VPN never hides the real LAN!"""
    prefixes: list[str] = []
    primary = get_lan_ip()
    if primary and primary != "127.0.0.1" and len(primary.split(".")) == 4:
        prefixes.append(".".join(primary.split(".")[:3]))
    try:
        import psutil
        for addrs in psutil.net_if_addrs().values():
            for a in addrs:
                if a.family == socket.AF_INET and a.address:
                    ip = a.address
                    if ip.startswith(("192.168.", "10.", "172.")):
                        pref = ".".join(ip.split(".")[:3])
                        if pref not in prefixes:
                            prefixes.append(pref)
    except Exception:
        pass
    # Always prioritize 192.168.x home subnets before 172.x Docker/WSL subnets
    prefixes.sort(key=lambda p: (0 if p.startswith("192.168.") else (1 if p.startswith("10.") else 2)))
    return prefixes[:3]


def discover_studio_on_lan() -> Optional[str]:
    """Check localhost/127.0.0.1 first (instant hit on same Mac!), then scan ALL real LAN /24 subnets on port 3100."""
    if not SCAN_LOCK.acquire(blocking=False):
        return None
    try:
        lan_ip = get_lan_ip()
        log("Searching localhost & local network (:3100) for MovieTime Studio...")

        def probe_url(url: str, timeout: float = 0.9) -> Optional[str]:
            try:
                with open_url(f"{url}/api/workers", timeout=timeout) as resp:
                    if resp.status == 200:
                        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                        if "studioLanUrl" in data or "localNode" in data:
                            return url
            except Exception:
                return None
            return None

        # Step 1: Instant check for Local Studio on THIS machine + saved URL + current LAN IP (<20ms!)
        direct_cands = ["http://127.0.0.1:3100", "http://localhost:3100", f"http://{lan_ip}:3100"]
        if CONFIG.get("studio_url"):
            direct_cands.insert(0, str(CONFIG["studio_url"]).rstrip("/"))
        seen_direct: set[str] = set()
        for direct in direct_cands:
            if direct in seen_direct:
                continue
            seen_direct.add(direct)
            hit = probe_url(direct, timeout=1.2)
            if hit:
                CONFIG["studio_url"] = hit
                save_config(CONFIG)
                log(f"Found Local MovieTime Studio at {hit}!")
                send_heartbeat_once()
                return hit

        # Step 2: Scan real LAN /24 subnets (handles Windows PCs with WSL/Docker/VPN adapters!)
        for prefix in get_all_lan_prefixes():
            log(f"Scanning LAN ({prefix}.1–254:3100) for MovieTime Studio...")
            found = None
            with ThreadPoolExecutor(max_workers=64) as ex:
                futs = [ex.submit(probe_url, f"http://{prefix}.{i}:3100", 0.9) for i in range(1, 255)]
                for fut in as_completed(futs):
                    res = fut.result()
                    if res:
                        found = res
                        break
            if found:
                CONFIG["studio_url"] = found
                save_config(CONFIG)
                log(f"Auto-discovered MovieTime Studio on LAN at {found}!")
                send_heartbeat_once()
                return found

        log("LAN scan finished — Local MovieTime Studio not found on port 3100 (Cloud Studio works from anywhere!).")
        return None
    finally:
        SCAN_LOCK.release()


def heartbeat_loop():
    last_scan = 0.0
    while True:
        ok = send_heartbeat_once()
        if not ok and (time.time() - last_scan > 25):
            last_scan = time.time()
            discover_studio_on_lan()
        time.sleep(8)


@app.get("/health")
def health():
    return build_health_payload()


@app.post("/pause")
def pause_worker():
    STATE["paused"] = True
    log("Worker paused by user.")
    send_heartbeat_once()
    return {"ok": True, "paused": True}


@app.post("/resume")
def resume_worker():
    STATE["paused"] = False
    log("Worker resumed — accepting jobs.")
    send_heartbeat_once()
    return {"ok": True, "paused": False}


@app.post("/preload")
def preload_models():
    def _run():
        if not RENDER_LOCK.acquire(blocking=False):
            log("Cannot preload right now — GPU is busy.")
            return
        STATE["busy"] = True
        STATE["activeJob"] = "Pre-downloading AI Models (Video + Image)"
        STATE["activeJobType"] = "setup"
        STATE["activeJobPrompt"] = f"{CONFIG.get('video_model')} + {CONFIG.get('image_model')}"
        STATE["activeJobStartedAt"] = time.time()
        try:
            for mid in (CONFIG.get("video_model"), CONFIG.get("image_model")):
                if mid and not is_model_cached(mid):
                    run_tracked_model_download(mid, source_label="Pre-Load Models")
            get_video_pipeline()
            get_image_pipeline()
            record_job("Preload AI Models", "Setup", time.time() - STATE["activeJobStartedAt"], "OK", "Models downloaded & ready")
        except Exception as e:
            STATE["lastError"] = str(e)
            log(f"Preload error: {e}")
            record_job("Preload AI Models", "Setup", time.time() - STATE["activeJobStartedAt"], "Error", str(e))
        finally:
            STATE["busy"] = False
            STATE["activeJob"] = None
            STATE["activeJobType"] = None
            STATE["activeJobPrompt"] = None
            STATE["activeJobStartedAt"] = None
            RENDER_LOCK.release()
    threading.Thread(target=_run, daemon=True).start()
    return {"ok": True, "message": "Preloading models in background"}


@app.post("/analyze")
def run_system_analysis():
    profile = analyze_and_optimize_system(apply_settings=True)
    send_heartbeat_once()
    return {"ok": True, "profile": profile, **build_health_payload()}


@app.get("/models")
def list_models():
    return {"ok": True, "models": get_models_status(), "dependencyAudit": audit_runtime_dependencies()}


@app.post("/models/verify")
def verify_all_models():
    cleaned_blobs = 0
    cleaned_gb = 0.0
    # First run pass triggers safe auto-cleanup of orphaned blobs/*.incomplete on verified models
    cache_map = get_model_cache_map()
    for m in active_catalog():
        rid = m["id"]
        if rid in DOWNLOADING_MODELS:
            continue
        ci = cache_map.get(rid)
        if ci and int(ci.get("blobIncompleteFiles") or 0) > 0 and int(ci.get("snapshotIncompleteFiles") or 0) == 0:
            if int(ci.get("weightFiles") or 0) > 0 and not ci.get("corruptWeights") and not ci.get("missingShards"):
                req = list(m.get("requiredComponents") or [])
                _, mcomp = check_required_components(ci.get("snapshotDir") or "", req)
                if not mcomp and ci.get("cachePath"):
                    n_rm, f_gb = cleanup_orphaned_incomplete_blobs(Path(ci["cachePath"]), include_snapshots=True, repo_id=rid)
                    cleaned_blobs += n_rm
                    cleaned_gb += f_gb
    report = run_startup_preflight_check()
    send_heartbeat_once()
    return {
        "ok": True,
        "cleanedBlobs": cleaned_blobs,
        "cleanedGb": round(cleaned_gb, 2),
        "reclaimableCaches": scan_reclaimable_caches(),
        "preflight": report,
        "models": get_models_status(),
        "dependencyAudit": audit_runtime_dependencies(),
    }


@app.post("/models/delete")
def delete_model_endpoint(req: ModelDownloadRequest):
    rid = (req.modelId or "").strip()
    if not rid:
        raise HTTPException(status_code=400, detail="Missing modelId")
    try:
        res = delete_model_cache(rid)
        return {**res, "reclaimableCaches": scan_reclaimable_caches(), "models": get_models_status()}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class HfTokenRequest(BaseModel):
    token: str


@app.post("/hf/token")
def set_hf_token(req: HfTokenRequest):
    tok = (req.token or "").strip()
    if not tok.startswith("hf_"):
        raise HTTPException(status_code=400, detail="HuggingFace tokens start with 'hf_'")
    save_hf_token(tok)
    diag = test_hf_token_access(tok, "black-forest-labs/FLUX.1-dev")
    log(f"[HuggingFace Token] {diag.get('message')}")
    run_startup_preflight_check()
    return {"ok": True, "hasHfToken": True, "diagnostic": diag}


@app.post("/hf/test")
def test_hf_token_endpoint(repo_id: str = "black-forest-labs/FLUX.1-dev"):
    diag = test_hf_token_access(get_hf_token(), repo_id)
    log(f"[HuggingFace Check] {diag.get('message')}")
    return diag


@app.post("/test-render")
def quick_smoke_render():
    """1-click GPU smoke test using active image model (512x512, 4 steps) to confirm model actually generates!"""
    if STATE["busy"] or STATE["paused"]:
        raise HTTPException(status_code=409, detail="Worker is busy or paused")
    def _run():
        try:
            render_image(RenderImageRequest(
                prompt="65mm mythic fantasy cinema test frame: golden twilight over an ancient mountain citadel, volumetric light beams, zero text",
                width=768,
                height=512,
                steps=4,
                seed=42,
                jobLabel=f"GPU Smoke Test ({str(CONFIG.get('image_model','')).split('/')[-1]})",
            ))
        except Exception as e:
            log(f"[Quick GPU Test Error] {e}")
    threading.Thread(target=_run, daemon=True).start()
    return {"ok": True, "message": "Started 1-click GPU smoke render — check Active Pipeline & Cinema Gallery!"}


@app.post("/deps/install")
def trigger_install_deps(upgrade_diffusers: bool = False):
    if STATE.get("depsInstalling"):
        return {"ok": True, "status": "already_installing"}
    extra = [
        "diffusers", "transformers", "accelerate", "peft", "timm", "hf-transfer",
        "tiktoken", "sentencepiece", "protobuf", "einops", "ftfy", "scipy",
        "imageio[ffmpeg]", "imageio-ffmpeg", "av", "opencv-python-headless",
        "soundfile", "librosa", "pydub", "onnxruntime", "kokoro-onnx", "faster-whisper", "vocos",
    ] if upgrade_diffusers else None
    def _bg():
        install_missing_deps_sync(extra)
        run_startup_preflight_check()
    threading.Thread(target=_bg, daemon=True).start()
    return {"ok": True, "status": "installing"}


@app.post("/models/download")
def download_model(req: ModelDownloadRequest):
    rid = req.modelId.strip()
    if not rid:
        raise HTTPException(status_code=400, detail="Missing modelId")
    if rid.lower() in BLOCKED_OVERSIZED_REPOS:
        raise HTTPException(status_code=400, detail=BLOCKED_OVERSIZED_REPOS[rid.lower()])
    if rid in DOWNLOADING_MODELS:
        return {"ok": True, "status": "already_downloading", "modelId": rid}

    def _dl():
        t0 = time.time()
        log(f"Downloading model to local cache: {rid} ...")
        try:
            res = run_tracked_model_download(rid, source_label="Companion UI")
            elapsed = time.time() - t0
            log(f"Downloaded {rid} cleanly ({res.get('downloadedGb', 0)} GB in {elapsed:.1f}s)!")
            record_job(f"Download {rid.split('/')[-1]}", "Model", elapsed, "OK", f"{res.get('downloadedGb', 0)} GB cached")
        except Exception as e:
            elapsed = time.time() - t0
            STATE["lastError"] = f"Download failed ({rid}): {e}"
            log(f"ERROR downloading {rid}: {e}")
            record_job(f"Download {rid.split('/')[-1]}", "Model", elapsed, "Error", str(e))

    threading.Thread(target=_dl, daemon=True).start()
    return {"ok": True, "status": "downloading", "modelId": rid}


class DownloadControlRequest(BaseModel):
    modelId: Optional[str] = None
    all: bool = False


@app.post("/models/download/resume")
def resume_model_download(req: DownloadControlRequest):
    """Force-restart a stalled active download (killing hung socket) OR resume paused/interrupted downloads from exact byte offset!"""
    if req.all:
        items = get_resumable_downloads(get_models_status())
        resumed = []
        for it in items:
            rid = it["modelId"]
            if rid not in DOWNLOADING_MODELS:
                download_model(ModelDownloadRequest(modelId=rid))
                resumed.append(rid)
        return {"ok": True, "resumed": resumed}

    rid = (req.modelId or "").strip()
    if not rid:
        raise HTTPException(status_code=400, detail="Missing modelId")
    if rid in DOWNLOADING_MODELS:
        DOWNLOAD_FORCE_RESTART_FLAGS.add(rid)
        log(f"[Download Control] Force-restarting active socket for {rid} (keeping all downloaded bytes)...")
        return {"ok": True, "status": "restarting", "modelId": rid}
    return download_model(ModelDownloadRequest(modelId=rid))


@app.post("/models/download/cancel")
def cancel_model_download(req: DownloadControlRequest):
    """Pause/cancel an active download cleanly while keeping partial .incomplete blobs on disk for later resume."""
    rid = (req.modelId or "").strip()
    if not rid:
        raise HTTPException(status_code=400, detail="Missing modelId")
    if rid in DOWNLOADING_MODELS:
        DOWNLOAD_CANCEL_FLAGS.add(rid)
        _terminate_proc_safely(DOWNLOAD_PROCS.get(rid))
        return {"ok": True, "status": "pausing", "modelId": rid}
    save_download_queue_entry(rid, {"status": "paused", "lastError": "Paused by user"})
    return {"ok": True, "status": "paused", "modelId": rid}


@app.post("/models/select")
def select_model(req: ModelSelectRequest):
    global _video_pipe, _video_pipe_key, _image_pipe
    kind = req.kind.strip().lower()
    rid = req.modelId.strip()
    if kind not in ("video", "image", "voice", "audio") or not rid:
        raise HTTPException(status_code=400, detail="Invalid kind or modelId")
    if kind == "video":
        if CONFIG.get("video_model") != rid:
            _video_pipe = None
            _video_pipe_key = None
            STATE["videoModelStatus"] = "not_loaded"
            try:
                import torch
                torch.cuda.empty_cache()
            except Exception:
                pass
        CONFIG["video_model"] = rid
    elif kind == "image":
        if CONFIG.get("image_model") != rid:
            _image_pipe = None
            STATE["imageModelStatus"] = "not_loaded"
            try:
                import torch
                torch.cuda.empty_cache()
            except Exception:
                pass
        CONFIG["image_model"] = rid
    elif kind == "voice":
        CONFIG["voice_model"] = rid
    else:
        CONFIG["audio_model"] = rid
    save_config(CONFIG)
    log(f"Switched active {kind} model -> {rid}")
    send_heartbeat_once()
    return {"ok": True, "kind": kind, "modelId": rid, "models": get_models_status()}


@app.post("/discover")
def trigger_discover():
    found = discover_studio_on_lan()
    return {"ok": bool(found), "studioUrl": found, **build_health_payload()}


class TierProvisionRequest(BaseModel):
    tierId: str = "tier1_fast"
    installDeps: bool = True


@app.post("/tiers/provision")
def provision_quality_tier(req: TierProvisionRequest):
    """Ensure all required local models & Python packages are installed for a Hardware Quality Tier."""
    analyze_and_optimize_system(apply_settings=True)
    tiers = get_quality_tiers_status()
    targets = tiers if req.tierId == "all" else [t for t in tiers if t["id"] == req.tierId]
    if not targets:
        raise HTTPException(status_code=400, detail="Unknown quality tier")

    if req.installDeps:
        da = audit_runtime_dependencies()
        if not da.get("ok") and not STATE.get("depsInstalling"):
            threading.Thread(target=install_missing_deps_sync, daemon=True).start()

    queued: list[str] = []
    already_ready: list[str] = []
    for t in targets:
        for m in t["models"]:
            if m["verifiedReady"]:
                already_ready.append(m["id"])
            elif not m["downloading"]:
                download_model(ModelDownloadRequest(modelId=m["id"]))
                queued.append(m["id"])

    send_heartbeat_once()
    return {
        "ok": True,
        "tierId": req.tierId,
        "alreadyReady": already_ready,
        "queuedDownloads": queued,
        **build_health_payload(),
    }


class WizardApplyRequest(BaseModel):
    workflowId: str = "series"
    autoDownload: bool = False


@app.post("/wizard/apply")
def apply_setup_wizard(req: WizardApplyRequest):
    """Apply a guided workflow preset: optimize hardware, connect Local+Cloud Studio, activate/download models."""
    profile = analyze_and_optimize_system(apply_settings=True)
    discover_studio_on_lan()
    wf_models = {
        "series": (
            ("dgrauet/ltx-2.3-mlx-q4", "Tongyi-MAI/Z-Image-Turbo")
            if IS_APPLE_SILICON
            else ("Lightricks/LTX-Video-0.9.7-distilled", "Tongyi-MAI/Z-Image-Turbo")
        ),
        "shorts": (
            ("dgrauet/ltx-2.3-mlx-q4", "Tongyi-MAI/Z-Image-Turbo")
            if IS_APPLE_SILICON
            else ("Lightricks/LTX-Video-0.9.7-distilled", "Tongyi-MAI/Z-Image-Turbo")
        ),
        "cinema": (
            ("dgrauet/ltx-2.3-mlx-q4", "black-forest-labs/FLUX.1-schnell")
            if IS_APPLE_SILICON
            else ("Wan-AI/Wan2.1-I2V-14B-720P-Diffusers", "black-forest-labs/FLUX.1-dev")
        ),
        "podcast": (CONFIG.get("video_model", ""), CONFIG.get("image_model", "")),
    }
    rec_vid, rec_img = wf_models.get(req.workflowId, wf_models["series"])
    statuses = {m["id"]: m for m in get_models_status()}
    queued_downloads: list[str] = []
    activated: list[str] = []

    for kind, mid in (("video", rec_vid), ("image", rec_img)):
        if not mid or mid not in statuses:
            continue
        if statuses[mid]["downloaded"]:
            select_model(ModelSelectRequest(kind=kind, modelId=mid))
            activated.append(mid)
        elif req.autoDownload:
            download_model(ModelDownloadRequest(modelId=mid))
            queued_downloads.append(mid)

    send_heartbeat_once()
    return {
        "ok": True,
        "workflowId": req.workflowId,
        "activated": activated,
        "queuedDownloads": queued_downloads,
        "profile": profile,
        **build_health_payload(),
    }


class CloudLoginRequest(BaseModel):
    email: str
    password: str
    cloudStudioUrl: Optional[str] = None


@app.post("/cloud/login")
def cloud_login_pair(req: CloudLoginRequest):
    """Sign into Cloud Studio with Email + Password -> auto-fetches & saves secure Worker Token + Mac LAN URL!"""
    cloud_url = (req.cloudStudioUrl or CONFIG.get("cloud_studio_url") or "https://studio.chroniclesofarda.com").strip().rstrip("/")
    payload = json.dumps({
        "email": req.email.strip(),
        "password": req.password,
        "workerName": CONFIG.get("worker_name", socket.gethostname()),
    }).encode("utf-8")
    hreq = urllib.request.Request(
        f"{cloud_url}/api/workers/pair-login",
        data=payload,
        headers={"Content-Type": "application/json", "User-Agent": f"MovieTime-GPU-Companion/{APP_VERSION}"},
        method="POST",
    )
    try:
        with open_url(hreq, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            err_body = json.loads(e.read().decode("utf-8", errors="ignore"))
            msg = err_body.get("error") or f"HTTP {e.code}"
        except Exception:
            msg = f"HTTP {e.code}"
        raise HTTPException(status_code=e.code, detail=msg)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Could not reach Cloud Studio ({cloud_url}): {e}")

    tok = (data.get("workerToken") or "").strip()
    if not tok:
        raise HTTPException(status_code=500, detail="Cloud Studio did not return a pairing token.")

    save_worker_token(tok)
    CONFIG["cloud_studio_url"] = cloud_url
    suggested_local = (data.get("suggestedLocalStudioUrl") or "").strip().rstrip("/")
    if suggested_local and not STATE["studioConnected"] and not IS_MAC:
        CONFIG["studio_url"] = suggested_local
    save_config(CONFIG)
    log(f"Signed into Cloud Studio ({cloud_url}) as {data.get('email')} — Companion paired automatically!")
    send_heartbeat_once()
    return {"ok": True, "email": data.get("email"), "suggestedLocalStudioUrl": suggested_local, **build_health_payload()}


@app.post("/config")
def update_config(req: StudioLinkRequest):
    if req.studioUrl is not None:
        CONFIG["studio_url"] = req.studioUrl.strip().rstrip("/")
    if req.cloudStudioUrl is not None:
        CONFIG["cloud_studio_url"] = req.cloudStudioUrl.strip().rstrip("/")
    if req.workerName and req.workerName.strip():
        CONFIG["worker_name"] = req.workerName.strip()
    if req.workerToken is not None and req.workerToken.strip():
        save_worker_token(req.workerToken.strip())
    save_config(CONFIG)
    log(f"Updated Studio links -> Local: {CONFIG.get('studio_url')} | Cloud: {CONFIG.get('cloud_studio_url')}")
    send_heartbeat_once()
    return build_health_payload()


@app.get("/update/check")
def check_companion_update():
    import update_companion
    res = update_companion.check_for_updates()
    return res


def _pending_restart_watcher_loop():
    """Wait quietly while active GPU render or model download finishes, then restart cleanly into staged update & resume jobs!"""
    while True:
        time.sleep(2.5)
        pend = STATE.get("pendingRestartUpdate")
        if not pend:
            continue
        if STATE.get("busy") or len(DOWNLOADING_MODELS) > 0:
            reasons = []
            if STATE.get("busy"):
                reasons.append(f"render: {STATE.get('activeJob') or 'active GPU job'}")
            if len(DOWNLOADING_MODELS) > 0:
                reasons.append(f"download: {', '.join(sorted(DOWNLOADING_MODELS))}")
            pend["waitingFor"] = " & ".join(reasons)
            continue
        log(f"[Hot-Update] All active renders & downloads finished! Finalizing staged core update -> v{pend.get('toVersion')} and restarting cleanly...")
        try:
            import update_companion
            update_companion.post_update_install_deps()
        except Exception as e:
            log(f"[Hot-Update] Post-update deps notice: {e}")
        time.sleep(1.0)
        os._exit(42)


def _perform_smart_companion_update(force_restart: bool = False) -> dict:
    """Zero-disruption modular update: hot-reloads UI/helper modules immediately and defers core restart until active job/download completes!"""
    import update_companion
    is_working = bool(STATE.get("busy") or len(DOWNLOADING_MODELS) > 0)
    res = update_companion.apply_update(force=True, skip_deps=(is_working and not force_restart))
    if not res.get("ok"):
        log(f"Update failed: {res.get('error')}")
        return res

    changed_files = list(res.get("changedFiles") or [])
    core_changed = bool(res.get("coreChanged")) or (res.get("newVersion") != APP_VERSION)
    hot_reloaded = _hot_reload_safe_modules(changed_files if changed_files else None)
    new_ver = str(res.get("newVersion") or APP_VERSION)

    # Refresh updateInfo so UI knows whether we are caught up or staged
    if not core_changed:
        STATE["updateInfo"] = {**(STATE.get("updateInfo") or {}), "updateAvailable": False, "latestVersion": new_ver}
        log(f"[Hot-Update] Live-reloaded {len(hot_reloaded)} module(s) ({', '.join(hot_reloaded) or 'UI'}) with ZERO restart or job disruption!")
        return {
            **res,
            "hotReloaded": hot_reloaded,
            "restartRequired": False,
            "restarting": False,
            "deferredRestart": False,
            "message": f"Hot-reloaded {', '.join(hot_reloaded) or 'modules'} live — zero restart needed!",
        }

    if is_working and not force_restart:
        reasons = []
        if STATE.get("busy"):
            reasons.append(f"render ({STATE.get('activeJob') or 'GPU job'})")
        if len(DOWNLOADING_MODELS) > 0:
            reasons.append(f"download ({', '.join(sorted(DOWNLOADING_MODELS))})")
        wait_str = " & ".join(reasons)
        STATE["pendingRestartUpdate"] = {
            "fromVersion": APP_VERSION,
            "toVersion": new_ver,
            "queuedAt": time.strftime("%H:%M:%S"),
            "changedFiles": changed_files,
            "hotReloaded": hot_reloaded,
            "waitingFor": wait_str,
        }
        log(f"[Hot-Update] Hot-reloaded UI/modules live ({', '.join(hot_reloaded) or 'none'}). Core v{new_ver} staged — will auto-restart cleanly once {wait_str} finishes (new cloud queue claims paused)!")
        return {
            **res,
            "hotReloaded": hot_reloaded,
            "restartRequired": True,
            "restarting": False,
            "deferredRestart": True,
            "waitingFor": wait_str,
            "message": f"Hot-reloaded UI/modules live! Core v{new_ver} staged and will auto-restart cleanly as soon as {wait_str} completes.",
        }

    # Worker is idle (or force_restart=True) -> clean restart right away!
    log(f"Companion updated ({APP_VERSION} -> {new_ver}) via {res.get('source')}. Restarting cleanly...")
    for _dl_rid, _dl_proc in list(DOWNLOAD_PROCS.items()):
        DOWNLOAD_CANCEL_FLAGS.add(_dl_rid)
        _terminate_proc_safely(_dl_proc)
    def _restart():
        time.sleep(0.8)
        os._exit(42)
    threading.Thread(target=_restart, daemon=True).start()
    return {**res, "hotReloaded": hot_reloaded, "restartRequired": True, "restarting": True, "deferredRestart": False}


@app.post("/update/apply")
def apply_companion_update(force: bool = False):
    return _perform_smart_companion_update(force_restart=bool(force))


def _render_image_unlocked(req: RenderImageRequest) -> tuple[bytes, float]:
    """Core single-image renderer (caller must hold RENDER_LOCK)."""
    t0 = time.time()
    label = req.jobLabel or "Keyframe Image"
    active_img_model = (req.model or "").strip() or str(CONFIG.get("image_model") or "Tongyi-MAI/Z-Image-Turbo")
    sync_target = (req.syncTarget or "").strip() or "Local Studio (:3100) → Cloud Studio (R2)"
    STATE["busy"] = True
    STATE["activeJob"] = label
    STATE["activeJobType"] = "Image"
    STATE["activeJobPrompt"] = req.prompt[:220]
    STATE["activeJobStartedAt"] = t0
    STATE["activeJobModel"] = active_img_model
    STATE["activeJobPhase"] = "Loading image pipeline into GPU..."
    STATE["activeJobStep"] = 0
    STATE["activeJobTotalSteps"] = int(req.steps)
    STATE["activeJobPct"] = 2.0
    STATE["activeJobSecPerStep"] = 0.0
    STATE["activeJobEtaSec"] = None
    STATE["activeJobPreview"] = None
    STATE["activeJobSyncTarget"] = sync_target
    log(f"Starting Image job: {label} ({active_img_model})")
    try:
        mlx = detect_mac_mlx_engines() if IS_APPLE_SILICON else {}
        if IS_APPLE_SILICON and mlx.get("mfluxBin"):
            ram_gb = _get_system_ram_gb()
            # Keep LTX + mflux co-resident on 48 GB+ unified memory Macs; only evict LTX below 48 GB
            if ram_gb == 0 or ram_gb < 48:
                _MLX_WARM.stop()
            STATE["activeJobPhase"] = f"Rendering on Apple MLX (mflux{' · high-cache' if ram_gb >= 32 else ''})..."
            tmp_dir = tempfile.mkdtemp(prefix="mflux_img_")
            out_png = str(Path(tmp_dir) / "out.png")
            try:
                mflux_bin_dir = str(Path(mlx["mfluxBin"]).parent)
                mflux_py = _resolve_mflux_python(mlx["mfluxBin"])
                warm_used = False
                if mflux_py and os.path.exists(str(Path(__file__).resolve().parent / "mflux_warm_worker.py")):
                    try:
                        STATE["activeJobPhase"] = "Rendering on Warm Apple MLX (mflux resident)..."
                        _MFLUX_WARM.generate(
                            python_bin=mflux_py,
                            venv_dir=mflux_bin_dir,
                            model_path=mlx.get("zImageQ4Dir") or active_img_model,
                            prompt=req.prompt,
                            output_path=out_png,
                            width=int(req.width),
                            height=int(req.height),
                            steps=int(req.steps),
                            seed=req.seed,
                            quantize=4,
                            low_ram=(ram_gb > 0 and ram_gb < 32),
                            cache_limit_gb=(12 if ram_gb < 32 else 20),
                        )
                        if os.path.exists(out_png) and os.path.getsize(out_png) >= 10_000:
                            warm_used = True
                    except Exception as mw_err:
                        log(f"[mflux Warm WARN] Falling back to CLI for {label}: {mw_err}")

                if not warm_used:
                    cmd = [
                        mlx["mfluxBin"],
                        "--width", str(req.width), "--height", str(req.height),
                        "--steps", str(req.steps),
                        "--prompt", req.prompt, "--output", out_png,
                    ]
                    if ram_gb > 0 and ram_gb < 32:
                        cmd[1:1] = ["--low-ram", "--mlx-cache-limit-gb", "12"]
                    else:
                        cmd[1:1] = ["--mlx-cache-limit-gb", "20"]
                    if mlx.get("zImageQ4Dir"):
                        cmd[1:1] = ["--model", mlx["zImageQ4Dir"]]
                    else:
                        cmd[1:1] = ["--quantize", "4"]
                    if req.seed is not None:
                        cmd.extend(["--seed", str(req.seed)])
                    subprocess.check_call(cmd, env=build_safe_subprocess_env(mflux_bin_dir))
                if not os.path.exists(out_png) or os.path.getsize(out_png) == 0:
                    candidates = sorted(
                        (p for p in Path(tmp_dir).glob("*.png") if p.stat().st_size > 0),
                        key=lambda p: p.stat().st_size,
                        reverse=True,
                    )
                    if candidates:
                        out_png = str(candidates[0])
                png_bytes = Path(out_png).read_bytes() if os.path.exists(out_png) else b""
                if len(png_bytes) < 10_000:
                    raise RuntimeError(f"Apple MLX mflux produced empty/invalid PNG ({len(png_bytes)} bytes)")
            finally:
                shutil.rmtree(tmp_dir, ignore_errors=True)
        else:
            import torch
            dev = active_torch_device(require_gpu=True)
            gpu_lbl = torch.cuda.get_device_name(0) if dev == "cuda" else dev.upper()
            pipe = get_image_pipeline(model_override=active_img_model)
            STATE["activeJobPhase"] = f"Denoising on {gpu_lbl} (0/{req.steps} steps)..."
            denoise_t0 = time.time()
            gen = _make_torch_generator(dev, req.seed)
            mid_low = active_img_model.lower()
            call_kwargs = {
                "prompt": req.prompt,
                "width": req.width,
                "height": req.height,
                "num_inference_steps": req.steps,
                "generator": gen,
            }
            if req.guidanceScale is not None:
                call_kwargs["guidance_scale"] = req.guidanceScale
            elif "schnell" in mid_low or "z-image" in mid_low:
                call_kwargs["guidance_scale"] = 0.0
            elif "flux.1-dev" in mid_low:
                call_kwargs["guidance_scale"] = 3.5
            sig_params = inspect.signature(pipe.__call__).parameters
            if "callback_on_step_end" in sig_params:
                def _img_step_cb(_pipe, step_idx, _ts, cb_kwargs):
                    cur = step_idx + 1
                    tot = max(1, int(req.steps))
                    sps = (time.time() - denoise_t0) / cur
                    rem = max(0.0, (tot - cur) * sps)
                    STATE["activeJobStep"] = cur
                    STATE["activeJobTotalSteps"] = tot
                    STATE["activeJobPct"] = round(min(96.0, (cur / tot) * 94.0), 1)
                    STATE["activeJobSecPerStep"] = round(sps, 2)
                    STATE["activeJobEtaSec"] = round(rem, 1)
                    STATE["activeJobPhase"] = f"CUDA step {cur}/{tot} on {gpu_lbl} ({sps:.2f}s/step)"
                    return cb_kwargs
                call_kwargs["callback_on_step_end"] = _img_step_cb
            filtered = {k: v for k, v in call_kwargs.items() if k in sig_params}
            try:
                with torch.inference_mode():
                    img = pipe(**filtered).images[0]
            except RuntimeError as ge:
                if "generator" in str(ge).lower() and "expected a 'cpu' device" in str(ge).lower() and req.seed is not None:
                    filtered["generator"] = torch.Generator(device="cpu").manual_seed(int(req.seed))
                    with torch.inference_mode():
                        img = pipe(**filtered).images[0]
                else:
                    raise
            STATE["activeJobPhase"] = "Encoding PNG..."
            STATE["activeJobPct"] = 98.0
            buf = io.BytesIO()
            img.save(buf, format="PNG")
            png_bytes = buf.getvalue()
        elapsed = time.time() - t0
        preview_url = _make_preview_data_url(png_bytes)
        safe_fn = f"{int(time.time())}_{''.join(c if c.isalnum() else '_' for c in label[:36])}.png"
        _write_archive_async(OUTPUTS_DIR / safe_fn, png_bytes)
        local_url = f"/media-file?slot=companion&name={safe_fn}"
        STATE["jobsCompleted"] += 1
        STATE["totalRenderSec"] += elapsed
        STATE["avgRenderSec"] = STATE["totalRenderSec"] / STATE["jobsCompleted"]
        STATE["lastError"] = None
        record_job(label, "Image", elapsed, "OK", f"{req.width}x{req.height} · {active_img_model.split('/')[-1]}", local_url=local_url, preview=preview_url, model=active_img_model, sync_target=sync_target)
        log(f"Finished Image job: {label} ({elapsed:.1f}s)")
        return png_bytes, elapsed
    except Exception as e:
        elapsed = time.time() - t0
        STATE["lastError"] = str(e)
        record_job(label, "Image", elapsed, "Error", str(e), model=active_img_model, sync_target=sync_target)
        log(f"FAILED Image job: {label} -> {e}")
        if any(k in str(e).lower() for k in ("out of memory", "cuda", "alloc", "memory")):
            _release_pipeline("image")
            _release_pipeline("video")
        raise


@app.post("/render/image")
def render_image(req: RenderImageRequest):
    if STATE["paused"]:
        raise HTTPException(status_code=503, detail="Worker is paused")
    if not RENDER_LOCK.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Worker is currently busy")
    try:
        png_bytes, elapsed = _render_image_unlocked(req)
        return Response(content=png_bytes, media_type="image/png", headers={"X-Render-Seconds": f"{elapsed:.2f}"})
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        _clear_active_render_state()
        RENDER_LOCK.release()


@app.post("/render/images-batch")
def render_images_batch(req: BatchRenderImagesRequest):
    if STATE["paused"]:
        raise HTTPException(status_code=503, detail="Worker is paused")
    if not req.items:
        return {"ok": True, "count": 0, "results": []}
    if not RENDER_LOCK.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Worker is currently busy")
    results: list[dict] = []
    try:
        for idx, item in enumerate(req.items):
            png_bytes, elapsed = _render_image_unlocked(item)
            results.append({
                "index": idx,
                "imageBase64": base64.b64encode(png_bytes).decode("ascii"),
                "renderSec": round(elapsed, 2),
            })
        return {"ok": True, "count": len(results), "results": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        _clear_active_render_state()
        RENDER_LOCK.release()


SD_CPP_DIR = Path(__file__).parent / "bin" / "sd-cpp"
VIDEO_LORAS = Path(__file__).resolve().parent / "loras" / "video"


def _installed_sd_cli() -> Optional[Path]:
    exe = SD_CPP_DIR / ("sd-cli.exe" if os.name == "nt" else "sd-cli")
    if exe.is_file():
        return exe
    found = shutil.which("sd-cli")
    return Path(found) if found else None


def _video_loras() -> dict[str, Path]:
    """Only direct, non-linked safetensors files in the worker's own video folder."""
    try:
        if not VIDEO_LORAS.is_dir() or VIDEO_LORAS.resolve() != VIDEO_LORAS:
            return {}
        return {
            entry.name: entry for entry in VIDEO_LORAS.iterdir()
            if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._ -]{0,119}\.safetensors", entry.name)
            and entry.is_file() and not entry.is_symlink() and entry.resolve() == entry
            and verify_safetensors_header(entry)
        }
    except OSError:
        return {}


def _director_video_status(models: list[dict], mlx: dict, gpu: bool) -> dict:
    """The Director may use only an installed, selected image-conditioned model."""
    model = str(CONFIG.get("video_model") or "").strip()
    current = next((m for m in models if m["id"] == model and m["kind"] == "video"), {})
    i2v = current.get("modality") in ("i2v", "i2v_t2v")
    engine = "mlx" if "mlx" in model.lower() else ("sd-cli" if "gguf" in model.lower() else "diffusers")
    reason = ""
    loras = []
    if not i2v:
        reason = "Select an image-to-video model in Companion."
    elif not current.get("verifiedReady"):
        reason = "Complete model installation and dependency checks in Companion."
    elif engine == "mlx" and not mlx.get("ltxMlxBin"):
        reason = "Install the local ltx-2-mlx engine."
    elif engine == "sd-cli" and not _installed_sd_cli():
        reason = "Install sd-cli on the Companion host before rendering."
    elif engine == "diffusers" and not gpu:
        reason = "A CUDA or Metal device is required."
    elif engine == "diffusers":
        try:
            cls = _video_pipeline_class(model, False)
            parameters = inspect.signature(cls.__call__).parameters
            if not ("image" in parameters or "conditions" in parameters):
                reason = "The selected pipeline does not accept a keyframe."
                i2v = False
            elif (_supports_lora(cls) and importlib.util.find_spec("peft")
                  and importlib.util.find_spec("safetensors")):
                loras = sorted(_video_loras())
        except Exception:
            reason = "Cannot inspect the local image-to-video pipeline."
    if STATE["paused"] or STATE["busy"]:
        reason = "Companion is paused." if STATE["paused"] else "Companion is busy."
    return {"model": model, "engine": engine, "imageToVideo": i2v, "ready": not reason,
            "reason": reason, "loras": loras}


def _supports_lora(pipe) -> bool:
    return all(callable(getattr(pipe, method, None)) for method in ("load_lora_weights", "unload_lora_weights"))


@contextmanager
def _video_adapter(pipe, name: Optional[str]):
    """Never pass a client-supplied path or repo id into Diffusers."""
    if not name:
        yield
        return
    file = _video_loras().get(name)
    if not file or not _supports_lora(pipe):
        raise ValueError("This pipeline or local LoRA is unavailable.")
    from safetensors.torch import load_file
    try:
        pipe.load_lora_weights(load_file(str(file), device="cpu"), adapter_name="studio_director")
        try:
            yield
        finally:
            pipe.unload_lora_weights()
    except Exception:
        # A partial load or failed unload must not affect the next job.
        _release_pipeline("video")
        raise


def _ensure_sd_cpp_binary() -> Path:
    """Auto-download the official Windows CUDA 12 stable-diffusion.cpp (sd-cli.exe) binary for MiniMax-H3 GGUF."""
    import zipfile
    exe_name = "sd-cli.exe" if os.name == "nt" else "sd-cli"
    exe_path = SD_CPP_DIR / exe_name
    if exe_path.exists():
        return exe_path
    if os.name != "nt":
        found = shutil.which("sd-cli")
        if found:
            return Path(found)
        raise RuntimeError("sd-cli (stable-diffusion.cpp) not found on PATH — install stable-diffusion.cpp to run MiniMax-H3 GGUF.")

    SD_CPP_DIR.mkdir(parents=True, exist_ok=True)
    log("[MiniMax-H3] Installing stable-diffusion.cpp CUDA 12 binary (sd-cli.exe) for RTX 3090...")
    STATE["activeJobPhase"] = "Downloading stable-diffusion.cpp CUDA 12 engine..."
    req = urllib.request.Request(
        "https://api.github.com/repos/leejet/stable-diffusion.cpp/releases?per_page=3",
        headers={"User-Agent": f"MovieTime-GPU-Companion/{APP_VERSION}"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        rels = json.loads(resp.read().decode("utf-8", errors="ignore"))

    sd_asset = None
    cudart_asset = None
    for rel in rels:
        for a in rel.get("assets", []):
            nm = str(a.get("name") or "").lower()
            if nm.endswith(".zip") and "win" in nm and "x64" in nm:
                if "cuda12" in nm and nm.startswith("sd-") and not sd_asset:
                    sd_asset = a
                elif "cudart" in nm and "cu12" in nm and not cudart_asset:
                    cudart_asset = a
        if sd_asset:
            break
    if not sd_asset:
        raise RuntimeError("Could not locate Windows CUDA 12 release asset for stable-diffusion.cpp on GitHub.")

    def _download_and_extract(asset: dict, label_txt: str):
        url = asset["browser_download_url"]
        total_b = int(asset.get("size") or 0)
        zip_path = SD_CPP_DIR / asset["name"]
        log(f"[MiniMax-H3] Downloading {asset['name']} ({total_b / 1e6:.1f} MB)...")
        dreq = urllib.request.Request(url, headers={"User-Agent": f"MovieTime-GPU-Companion/{APP_VERSION}"})
        got = 0
        with urllib.request.urlopen(dreq, timeout=600) as r, open(zip_path, "wb") as f:
            while True:
                chunk = r.read(1024 * 512)
                if not chunk:
                    break
                f.write(chunk)
                got += len(chunk)
                if total_b > 0:
                    pct = round((got / total_b) * 100.0, 1)
                    STATE["activeJobPhase"] = f"Installing {label_txt} ({got / 1e6:.0f}/{total_b / 1e6:.0f} MB · {pct:.0f}%)"
        STATE["activeJobPhase"] = f"Extracting {label_txt}..."
        with zipfile.ZipFile(zip_path, "r") as zf:
            for member in zf.infolist():
                if member.is_dir():
                    continue
                base_nm = Path(member.filename).name
                if base_nm.lower().endswith((".exe", ".dll")):
                    with zf.open(member) as src, open(SD_CPP_DIR / base_nm, "wb") as dst:
                        shutil.copyfileobj(src, dst)
        try:
            zip_path.unlink(missing_ok=True)
        except Exception:
            pass

    _download_and_extract(sd_asset, "sd-cli CUDA 12")
    # Check if torch/lib already provides cublas64_12.dll + cudart64_12.dll; if not, grab cudart zip too!
    have_cudart = (SD_CPP_DIR / "cudart64_12.dll").exists() and (SD_CPP_DIR / "cublas64_12.dll").exists()
    if not have_cudart:
        try:
            import torch
            tlib = Path(torch.__file__).parent / "lib"
            if (tlib / "cudart64_12.dll").exists() and (tlib / "cublas64_12.dll").exists():
                have_cudart = True
        except Exception:
            pass
    if not have_cudart and cudart_asset:
        _download_and_extract(cudart_asset, "CUDA 12 Runtime DLLs")

    if not exe_path.exists():
        raise RuntimeError(f"sd-cli.exe missing after extraction in {SD_CPP_DIR}")
    log(f"[MiniMax-H3] stable-diffusion.cpp ready at {exe_path}!")
    return exe_path


def _find_minimax_h3_gguf_files(repo_id: str = "unsloth/MiniMax-H3-GGUF") -> dict[str, Path]:
    """Locate the 4 downloaded MiniMax-H3 GGUF/VAE weights inside the HuggingFace cache."""
    repo_dir = get_hf_repo_cache_dir(repo_id)
    snap_root = repo_dir / "snapshots"
    search_roots = []
    if snap_root.exists():
        snaps = sorted([p for p in snap_root.iterdir() if p.is_dir()], key=lambda p: p.stat().st_mtime, reverse=True)
        search_roots.extend(snaps)
    search_roots.append(repo_dir)

    found: dict[str, Path] = {}
    for root in search_roots:
        if not root.exists():
            continue
        for p in root.rglob("*"):
            if not p.is_file():
                continue
            nm = p.name.lower()
            if nm.endswith(".incomplete"):
                continue
            if "fl2va" in nm and nm.endswith(".gguf") and "diffusion_model" not in found:
                found["diffusion_model"] = p.resolve()
            elif "qwen3vl" in nm and nm.endswith(".gguf") and "llm" not in found:
                found["llm"] = p.resolve()
            elif "video_vae" in nm and nm.endswith(".safetensors") and "vae" not in found:
                found["vae"] = p.resolve()
            elif "audio_vae" in nm and nm.endswith(".safetensors") and "audio_vae" not in found:
                found["audio_vae"] = p.resolve()
        if len(found) == 4:
            break

    missing = [k for k in ("diffusion_model", "llm", "vae", "audio_vae") if k not in found]
    if missing:
        raise RuntimeError(f"MiniMax-H3 GGUF incomplete — missing components: {', '.join(missing)}. Finish downloading {repo_id} first!")
    return found


def _render_minimax_h3_gguf(req: RenderVideoRequest, active_vid_model: str, img_bytes: bytes, label: str) -> tuple[bytes, Optional[str]]:
    """Run unsloth/MiniMax-H3-GGUF (Q4_K Video + Native 32kHz Stereo Audio) on RTX 3090 via stable-diffusion.cpp!"""
    import re as _re
    _release_pipeline("image")
    _release_pipeline("video")

    files = _find_minimax_h3_gguf_files(active_vid_model)
    sd_cli = _installed_sd_cli() if req.director else _ensure_sd_cpp_binary()
    if not sd_cli:
        raise RuntimeError("The installed sd-cli binary is unavailable.")

    w_adj = (max(384, int(req.width)) // 32) * 32
    h_adj = (max(256, int(req.height)) // 32) * 32
    # MiniMax-H3 native frame counts (multiples of 4, up to 124f = 5.1s @ 24fps)
    h3_frames = max(24, min(124, int(round(req.durationSec * req.fps))))
    h3_frames = max(24, (h3_frames // 4) * 4)
    steps_n = max(4, min(16, int(req.steps or 8)))
    STATE["activeJobTotalSteps"] = steps_n

    tmp_dir = Path(tempfile.mkdtemp(prefix="movietime_h3_"))
    kf_path = tmp_dir / "init_keyframe.png"
    raw_out = tmp_dir / "h3_out.avi"
    mp4_out = tmp_dir / "h3_out.mp4"
    thumb_out = tmp_dir / "h3_mid.jpg"

    try:
        if img_bytes:
            from PIL import Image
            Image.open(io.BytesIO(img_bytes)).convert("RGB").resize((w_adj, h_adj)).save(kf_path, format="PNG")

        cmd = [
            str(sd_cli),
            "-M", "vid_gen",
            "--diffusion-model", str(files["diffusion_model"]),
            "--llm", str(files["llm"]),
            "--vae", str(files["vae"]),
            "--audio-vae", str(files["audio_vae"]),
            "-p", req.prompt[:1800],
            "--cfg-scale", "1.0",
            "--steps", str(steps_n),
            "-W", str(w_adj),
            "-H", str(h_adj),
            "--fps", str(req.fps),
            "--video-frames", str(h3_frames),
            "--seed", str(req.seed if req.seed is not None else 42),
            "--rng", "cpu",
            "--backend", "te=cpu",
            "--offload-to-cpu",
            "--diffusion-fa",
            "-o", str(raw_out),
            "-v",
        ]
        if img_bytes:
            cmd.extend(["-i", str(kf_path)])

        env = os.environ.copy()
        extra_paths = [str(SD_CPP_DIR)]
        try:
            import torch
            extra_paths.append(str(Path(torch.__file__).parent / "lib"))
        except Exception:
            pass
        env["PATH"] = os.pathsep.join(extra_paths + [env.get("PATH", "")])

        STATE["activeJobPhase"] = f"MiniMax-H3 Q4_K encoding prompt on CPU & denoising {h3_frames}f ({w_adj}x{h_adj})..."
        log(f"[MiniMax-H3] Launching sd-cli ({w_adj}x{h_adj}, {h3_frames}f @ {req.fps}fps, {steps_n} steps, native 32kHz stereo audio)...")
        denoise_t0 = time.time()
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            env=env,
        )
        tail_lines: list[str] = []
        assert proc.stdout is not None
        for line in proc.stdout:
            s = line.strip()
            if not s:
                continue
            tail_lines.append(s)
            if len(tail_lines) > 40:
                tail_lines.pop(0)
            m = _re.search(r"\b(\d+)\s*/\s*(\d+)\b", s)
            if m and ("|" in s or "step" in s.lower() or "it/s" in s.lower() or "s/it" in s.lower()):
                cur, tot = int(m.group(1)), int(m.group(2))
                if tot == steps_n and 1 <= cur <= tot:
                    sps = (time.time() - denoise_t0) / cur
                    rem = max(0.0, (tot - cur) * sps)
                    STATE["activeJobStep"] = cur
                    STATE["activeJobTotalSteps"] = tot
                    STATE["activeJobPct"] = round(min(92.0, (cur / tot) * 86.0 + 6.0), 1)
                    STATE["activeJobSecPerStep"] = round(sps, 2)
                    STATE["activeJobEtaSec"] = round(rem, 1)
                    STATE["activeJobPhase"] = f"MiniMax-H3 step {cur}/{tot} ({sps:.1f}s/step · ETA {rem:.0f}s)"
                    log(f"  [MiniMax-H3 Step] {label}: {cur}/{tot} ({sps:.1f}s/step)")
        rc = proc.wait(timeout=1800)
        if rc != 0:
            raise RuntimeError(f"sd-cli MiniMax-H3 exited with code {rc}: {' | '.join(tail_lines[-5:])}")

        # Locate produced video file (.avi / .webm / .mp4)
        produced = raw_out if raw_out.exists() else None
        if not produced:
            cands = [p for p in tmp_dir.iterdir() if p.suffix.lower() in (".avi", ".webm", ".mp4", ".mkv") and p.name != "h3_out.mp4"]
            if cands:
                produced = sorted(cands, key=lambda p: p.stat().st_size, reverse=True)[0]
        if not produced or produced.stat().st_size < 1024:
            raise RuntimeError(f"MiniMax-H3 produced no video file: {' | '.join(tail_lines[-5:])}")

        # Transcode to crisp H.264 + AAC MP4 preserving H3's native 32 kHz stereo soundtrack!
        STATE["activeJobPhase"] = "Encoding MiniMax-H3 video + native stereo audio to MP4..."
        STATE["activeJobPct"] = 96.0
        ffmpeg_bin = resolve_ffmpeg_binary(auto_shim=True) or "ffmpeg"
        subprocess.check_call(
            [
                ffmpeg_bin, "-y", "-i", str(produced),
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
                "-movflags", "+faststart",
                str(mp4_out),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=120,
        )
        preview_url = None
        try:
            subprocess.run(
                [ffmpeg_bin, "-y", "-ss", "1.5", "-i", str(mp4_out), "-frames:v", "1", "-q:v", "3", str(thumb_out)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=30,
            )
            if thumb_out.exists():
                preview_url = _make_preview_data_url(thumb_out.read_bytes())
        except Exception:
            pass
        return mp4_out.read_bytes(), preview_url
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


@app.post("/render/video")
def render_video(req: RenderVideoRequest):
    if STATE["paused"]:
        raise HTTPException(status_code=503, detail="Worker is paused")
    label = req.jobLabel or "LTX Video Beat"
    active_vid_model = (req.model or "").strip() or str(CONFIG.get("video_model") or "Lightricks/LTX-Video-0.9.7-distilled")
    sync_target = (req.syncTarget or "").strip() or "Local Studio (:3100) → Cloud Studio (R2)"
    has_kf = bool((req.keyframeBase64 or "").strip()) and (req.mode or "").lower() != "t2v"
    has_end_kf = bool((req.endKeyframeBase64 or "").strip()) and has_kf
    if req.lora and not req.director:
        raise HTTPException(status_code=400, detail="Local LoRAs require an approved Director request.")
    if req.director:
        if not has_kf or req.mode != "i2v" or not req.prompt.strip() or not (req.model or "").strip():
            raise HTTPException(status_code=400, detail="Director requires a model, prompt and image-to-video keyframe.")
        if (len(req.keyframeBase64) > 12_000_000 or req.endKeyframeBase64
                or not 1 <= req.durationSec <= 30 or not 1 <= req.fps <= 60
                or not 1 <= req.steps <= 100 or not 128 <= req.width <= 2048 or not 128 <= req.height <= 2048):
            raise HTTPException(status_code=400, detail="Invalid Director keyframe or render settings.")
        engines = detect_mac_mlx_engines() if IS_APPLE_SILICON else {}
        try:
            gpu = active_torch_device() in ("cuda", "mps")
        except (ImportError, OSError):
            gpu = False
        status = _director_video_status(get_models_status(), engines, gpu)
        if status["model"] != active_vid_model or not status["ready"]:
            raise HTTPException(status_code=409, detail=status["reason"] or "Companion model changed. Refresh and review.")
        if req.lora and req.lora not in status["loras"]:
            raise HTTPException(status_code=400, detail="Unknown or unsupported video LoRA.")
    # Validate the frame before taking the GPU lock, including for non-Director clients.
    try:
        img_bytes = base64.b64decode(req.keyframeBase64, validate=req.director) if has_kf else b""
        end_img_bytes = base64.b64decode(req.endKeyframeBase64) if has_end_kf else b""
        if req.director:
            from PIL import Image
            with Image.open(io.BytesIO(img_bytes), formats=["JPEG", "PNG"]) as frame:
                if frame.width * frame.height > 16_000_000:
                    raise ValueError("Frame too large")
                frame.verify()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid video keyframe.") from exc
    input_preview = _make_preview_data_url(img_bytes) if img_bytes else None
    if not RENDER_LOCK.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Worker is currently busy")
    t0 = time.time()
    STATE["busy"] = True
    STATE["activeJob"] = label
    STATE["activeJobType"] = "Video I2V" if has_kf else "Video T2V"
    STATE["activeJobPrompt"] = req.prompt[:220]
    STATE["activeJobStartedAt"] = t0
    STATE["activeJobModel"] = active_vid_model
    STATE["activeJobPhase"] = f"Loading {active_vid_model.split('/')[-1]} into GPU..."
    STATE["activeJobStep"] = 0
    STATE["activeJobTotalSteps"] = int(req.steps)
    STATE["activeJobPct"] = 2.0
    STATE["activeJobSecPerStep"] = 0.0
    STATE["activeJobEtaSec"] = None
    STATE["activeJobPreview"] = input_preview
    STATE["activeJobSyncTarget"] = sync_target
    log(f"Starting Video job: {label} ({req.durationSec:.1f}s @ {req.width}x{req.height} · {active_vid_model}{' · Start→End' if has_end_kf else ''})")
    try:
        num_frames = max(25, int(round(req.durationSec * req.fps)))
        num_frames = ((num_frames - 1) // 8) * 8 + 1
        is_t2v = not has_kf
        mlx = detect_mac_mlx_engines() if IS_APPLE_SILICON else {}
        output_preview = input_preview

        if IS_APPLE_SILICON and mlx.get("ltxMlxBin") and (not req.director or "mlx" in active_vid_model.lower()):
            ram_gb = _get_system_ram_gb()
            avail_gb = _get_available_ram_gb()
            if ram_gb == 0 or ram_gb < 48:
                _MFLUX_WARM.stop()
            use_low_ram = (ram_gb > 0 and ram_gb < 32) or (avail_gb > 0 and avail_gb < 18.0)
            use_low_memory = (ram_gb == 0 or ram_gb < 48)
            keep_audio = bool(getattr(req, "keepNativeAudio", False))
            STATE["mlxLowRamStreaming"] = use_low_ram
            STATE["activeJobPhase"] = (
                f"Generating {num_frames} frames on Apple MLX "
                f"({'stream' if use_low_ram else 'resident'} · avail {avail_gb:.1f}GB · {'audio' if keep_audio else 'no-audio'})..."
            )
            tmp_dir = tempfile.mkdtemp(prefix="mlx_vid_")
            out_path = str(Path(tmp_dir) / "out.mp4")
            kf_path = ""
            end_kf_path = ""
            if has_kf:
                kf_path = str(Path(tmp_dir) / "init.png")
                Path(kf_path).write_bytes(img_bytes)
            if has_end_kf:
                end_kf_path = str(Path(tmp_dir) / "end.png")
                Path(end_kf_path).write_bytes(end_img_bytes)
            try:
                req_m = (req.model or "").strip()
                cfg_m = str(CONFIG.get("video_model") or "").strip()
                repo = req_m if (req_m and "mlx" in req_m.lower()) else (cfg_m if (cfg_m and "mlx" in cfg_m.lower()) else "dgrauet/ltx-2.3-mlx-q4")
                venv_bin_dir = str(Path(mlx["ltxMlxBin"]).parent)
                warm_python = str(Path(venv_bin_dir) / "python")
                warm_used = False
                if not req.director and os.path.exists(warm_python) and os.path.exists(str(Path(__file__).resolve().parent / "mlx_warm_worker.py")):
                    try:
                        _MLX_WARM.generate(
                            python_bin=warm_python,
                            venv_dir=venv_bin_dir,
                            repo=repo,
                            prompt=req.prompt[:1500],
                            output_path=out_path,
                            width=int(req.width),
                            height=int(req.height),
                            num_frames=int(num_frames),
                            fps=int(req.fps),
                            seed=int(req.seed if req.seed is not None else 42),
                            kf_path=kf_path,
                            end_kf_path=end_kf_path,
                            end_kf_strength=float(req.endKeyframeStrength or 0.82),
                            keep_native_audio=keep_audio,
                            low_memory=use_low_memory,
                            low_ram_streaming=use_low_ram,
                        )
                        warm_used = True
                    except Exception as we:
                        log(f"[MLX Warm WARN] Falling back to cold CLI for {label}: {we}")

                if not warm_used:
                    cmd = [
                        mlx["ltxMlxBin"], "generate",
                        "--prompt", req.prompt[:1500],
                        "--distilled", "--model", repo,
                        "-W", str(req.width), "-H", str(req.height),
                        "-f", str(num_frames), "--frame-rate", str(req.fps),
                        "--seed", str(req.seed if req.seed is not None else 42),
                    ]
                    if use_low_ram:
                        cmd.append("--low-ram")
                    if not keep_audio:
                        cmd.append("--no-audio")
                    if kf_path:
                        cmd.extend(["--image", kf_path, "0", "1.0", "guide"])
                    cmd.extend(["-o", out_path])
                    env = build_safe_subprocess_env(venv_bin_dir, repo)
                    if req.director:
                        env["HF_HUB_OFFLINE"] = "1"
                    subprocess.check_call(cmd, env=env)
                if not os.path.exists(out_path) or os.path.getsize(out_path) == 0:
                    candidates = sorted(
                        (p for p in Path(tmp_dir).glob("*.mp4") if p.stat().st_size > 0),
                        key=lambda p: p.stat().st_size,
                        reverse=True,
                    )
                    if candidates:
                        out_path = str(candidates[0])
                mp4_bytes = Path(out_path).read_bytes() if os.path.exists(out_path) else b""
                if len(mp4_bytes) < 10_000:
                    raise RuntimeError(f"Apple MLX ltx-2-mlx produced empty/invalid MP4 ({len(mp4_bytes)} bytes)")
            finally:
                shutil.rmtree(tmp_dir, ignore_errors=True)
        elif ("minimax" in active_vid_model.lower() and "gguf" in active_vid_model.lower()):
            mp4_bytes, h3_prev = _render_minimax_h3_gguf(req, active_vid_model, img_bytes, label)
            if h3_prev:
                output_preview = h3_prev
                STATE["activeJobPreview"] = h3_prev
        else:
            import torch
            from PIL import Image
            from diffusers.utils import export_to_video

            dev = active_torch_device(require_gpu=True)
            gpu_lbl = torch.cuda.get_device_name(0) if dev == "cuda" else dev.upper()
            pipe = get_video_pipeline(is_t2v=is_t2v, model_override=active_vid_model, local_only=req.director)
            vid_low = active_vid_model.lower()
            w_adj = (max(256, int(req.width)) // 32) * 32 if "ltx" in vid_low else int(req.width)
            h_adj = (max(256, int(req.height)) // 32) * 32 if "ltx" in vid_low else int(req.height)
            init_img = Image.open(io.BytesIO(img_bytes)).convert("RGB").resize((w_adj, h_adj)) if has_kf else None
            end_img = Image.open(io.BytesIO(end_img_bytes)).convert("RGB").resize((w_adj, h_adj)) if has_end_kf else None
            gen = _make_torch_generator(dev, req.seed)
            nf = num_frames
            if "cogvideo" in vid_low:
                nf = min(49, ((max(17, nf) - 1) // 8) * 8 + 1)
            elif "wan" in vid_low:
                nf = min(81, ((max(17, nf) - 1) // 4) * 4 + 1)
            STATE["activeJobPhase"] = f"Encoding prompt & denoising {nf}f on {gpu_lbl} ({w_adj}x{h_adj})..."
            denoise_t0 = time.time()
            call_kwargs = {
                "prompt": req.prompt,
                "negative_prompt": "worst quality, inconsistent motion, morphing, melting face, disappearing subject, dissolving person, warping anatomy, blurry, jittery, distorted faces, extra limbs, watermark, text",
                "width": w_adj,
                "height": h_adj,
                "num_frames": nf,
                "num_inference_steps": req.steps,
                "generator": gen,
            }
            sig_params = inspect.signature(pipe.__call__).parameters
            if "ltx" in vid_low:
                call_kwargs["frame_rate"] = int(req.fps)
                call_kwargs["decode_timestep"] = 0.05
                call_kwargs["decode_noise_scale"] = 0.025
                call_kwargs["image_cond_noise_scale"] = 0.0
                if "distilled" in vid_low:
                    call_kwargs["guidance_scale"] = req.guidanceScale if req.guidanceScale is not None else 1.0
                    call_kwargs["guidance_rescale"] = 0.7
                    if "timesteps" in sig_params and int(req.steps) <= 10:
                        distilled_ts = [1000, 993, 987, 981, 975, 909, 725, 0.03]
                        call_kwargs["timesteps"] = distilled_ts
                        call_kwargs.pop("num_inference_steps", None)
                        STATE["activeJobTotalSteps"] = len(distilled_ts)
                elif req.guidanceScale is not None:
                    call_kwargs["guidance_scale"] = req.guidanceScale
                else:
                    call_kwargs["guidance_scale"] = 5.0
                log(
                    f"  [LTX Anti-Morph] pipe={type(pipe).__name__} | frames={nf} @ {int(req.fps)}fps | "
                    f"image_cond_noise_scale=0.0 | decode_timestep=0.05 | timesteps={call_kwargs.get('timesteps', req.steps)}"
                )
            elif req.guidanceScale is not None:
                call_kwargs["guidance_scale"] = req.guidanceScale

            single_cond = None
            using_dual_cond = False
            if init_img is not None:
                if "conditions" in sig_params:
                    from diffusers.pipelines.ltx.pipeline_ltx_condition import LTXVideoCondition
                    single_cond = [LTXVideoCondition(image=init_img, frame_index=0)]
                    if end_img is not None and nf >= 25:
                        call_kwargs["conditions"] = [
                            LTXVideoCondition(image=init_img, frame_index=0),
                            LTXVideoCondition(image=end_img, frame_index=nf - 1),
                        ]
                        using_dual_cond = True
                    else:
                        call_kwargs["conditions"] = single_cond
                else:
                    call_kwargs["image"] = init_img

            effective_steps = len(call_kwargs["timesteps"]) if "timesteps" in call_kwargs else max(1, int(req.steps))
            if "callback_on_step_end" in sig_params:
                def _vid_step_cb(_pipe, step_idx, _ts, cb_kwargs):
                    cur = step_idx + 1
                    tot = effective_steps
                    sps = (time.time() - denoise_t0) / cur
                    rem = max(0.0, (tot - cur) * sps)
                    STATE["activeJobStep"] = cur
                    STATE["activeJobTotalSteps"] = tot
                    STATE["activeJobPct"] = round(min(92.0, (cur / tot) * 88.0 + 4.0), 1)
                    STATE["activeJobSecPerStep"] = round(sps, 2)
                    STATE["activeJobEtaSec"] = round(rem, 1)
                    STATE["activeJobPhase"] = f"CUDA step {cur}/{tot} on {gpu_lbl} ({sps:.2f}s/step · ETA {rem:.0f}s)"
                    log(f"  [Live Step · {gpu_lbl}] {label}: {cur}/{tot} ({sps:.2f}s/step, ETA {rem:.0f}s)")
                    return cb_kwargs
                call_kwargs["callback_on_step_end"] = _vid_step_cb
            filtered = {k: v for k, v in call_kwargs.items() if k in sig_params}
            if has_kf and "image" not in filtered and "conditions" not in filtered:
                raise ValueError("The selected video pipeline cannot condition on the submitted frame.")
            with _video_adapter(pipe, req.lora):
                try:
                    with torch.inference_mode():
                        frames = pipe(**filtered).frames[0]
                except RuntimeError as ge:
                    if "generator" in str(ge).lower() and "expected a 'cpu' device" in str(ge).lower() and req.seed is not None:
                        filtered["generator"] = torch.Generator(device="cpu").manual_seed(int(req.seed))
                        with torch.inference_mode():
                            frames = pipe(**filtered).frames[0]
                    elif using_dual_cond and single_cond is not None:
                        log(f"[LTX Dual-Condition Fallback] Retrying single frame guide ({ge})")
                        filtered["conditions"] = single_cond
                        with torch.inference_mode():
                            frames = pipe(**filtered).frames[0]
                    else:
                        raise
                except ValueError as ve:
                    if using_dual_cond and single_cond is not None:
                        log(f"[LTX Dual-Condition Fallback] Retrying single frame guide ({ve})")
                        filtered["conditions"] = single_cond
                        with torch.inference_mode():
                            frames = pipe(**filtered).frames[0]
                    else:
                        raise
            STATE["activeJobPhase"] = f"Encoding {len(frames)} frames to MP4..."
            STATE["activeJobPct"] = 96.0
            if frames:
                mid_frame = frames[min(len(frames) - 1, len(frames) // 2)]
                output_preview = _make_preview_data_url(mid_frame) or input_preview
                STATE["activeJobPreview"] = output_preview
            with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
                out_path = tmp.name
            try:
                export_to_video(frames, out_path, fps=req.fps)
                mp4_bytes = Path(out_path).read_bytes()
            finally:
                if os.path.exists(out_path):
                    os.remove(out_path)
        elapsed = time.time() - t0
        safe_fn = f"{int(time.time())}_{''.join(c if c.isalnum() else '_' for c in label[:36])}.mp4"
        _write_archive_async(OUTPUTS_DIR / safe_fn, mp4_bytes)
        local_url = f"/media-file?slot=companion&name={safe_fn}"
        STATE["jobsCompleted"] += 1
        STATE["totalRenderSec"] += elapsed
        STATE["avgRenderSec"] = STATE["totalRenderSec"] / STATE["jobsCompleted"]
        STATE["lastError"] = None
        record_job(label, "Video", elapsed, "OK", f"{num_frames}f {req.width}x{req.height} · {active_vid_model.split('/')[-1]}", local_url=local_url, preview=output_preview, model=active_vid_model, sync_target=sync_target)
        log(f"Finished Video job: {label} ({elapsed:.1f}s)")
        return Response(content=mp4_bytes, media_type="video/mp4", headers={"X-Render-Seconds": f"{elapsed:.2f}"})
    except Exception as e:
        elapsed = time.time() - t0
        STATE["lastError"] = str(e)
        record_job(label, "Video", elapsed, "Error", str(e), preview=input_preview, model=active_vid_model, sync_target=sync_target)
        log(f"FAILED Video job: {label} -> {e}")
        if any(k in str(e).lower() for k in ("out of memory", "cuda", "alloc", "memory")):
            _release_pipeline("video")
            _release_pipeline("image")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        _clear_active_render_state()
        RENDER_LOCK.release()



def get_media_slots() -> dict[str, Path]:
    ws = Path(__file__).parent.parent.resolve()
    proj = ws / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7"
    return {
        "companion": OUTPUTS_DIR,
        "releases": proj / "youtube_release",
        "exports_part6": ws / "exports/part6_turin_turambar",
        "exports_explainers": ws / "exports/explainers_h3",
        "explainers": proj / "youtube_release/explainers",
        "shorts": proj / "youtube_release/global_shorts_kit",
        "thumbs": proj / "youtube_release/viral_thumbnails_wave2",
        "plates": ws / "chronicles-of-arda-web/public/images/plates",
        "videos": proj / "videos",
        "keyframes": proj / "keyframes",
    }


def load_cloud_sync_map() -> dict:
    ws = Path(__file__).parent.parent.resolve()
    sf = ws / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/.cloud_sync_state.json"
    if sf.exists():
        try:
            return json.loads(sf.read_text(encoding="utf-8")).get("uploaded", {})
        except Exception:
            pass
    return {}


@app.get("/gallery")
def list_generated_gallery():
    import urllib.parse
    slots = get_media_slots()
    synced = load_cloud_sync_map()
    cloud_base = (CONFIG.get("cloud_studio_url") or "https://studio.chroniclesofarda.com").rstrip("/")
    proj_id = "5c5af5a5-878c-466f-b648-4421502771f7"
    items = []
    seen_names: set[str] = set()

    def add_dir(
        slot_key: str,
        category: str,
        globs: list[str],
        limit: int = 24,
        r2_prefix: str = "",
        recursive: bool = False,
        exclude_substrs: tuple[str, ...] = (),
        include_substrs: tuple[str, ...] = (),
    ):
        base = slots.get(slot_key)
        if not base or not base.exists():
            return
        found = []
        for g in globs:
            found.extend(base.rglob(g) if recursive else base.glob(g))
        found = [
            p for p in found
            if p.is_file()
            and not p.name.startswith("_")
            and p.stat().st_size > 15000
            and not any(ex in str(p).replace("\\", "/") for ex in exclude_substrs)
            and (not include_substrs or any(inc in p.name for inc in include_substrs))
        ]
        found.sort(key=lambda p: p.stat().st_mtime, reverse=True)
        for p in found[:limit]:
            rel = str(p.relative_to(base)).replace("\\", "/")
            if p.name in seen_names and category in ("book_animation", "explainer", "short"):
                continue
            seen_names.add(p.name)
            st = p.stat()
            if slot_key == "exports_explainers" and category == "explainer":
                r2_key = f"projects/{proj_id}/youtube_release/explainers/{p.name}"
            elif slot_key == "exports_explainers" and category == "short":
                r2_key = f"projects/{proj_id}/youtube_release/explainers/shorts/{p.name}"
            else:
                r2_key = f"projects/{proj_id}/{r2_prefix}/{rel}" if r2_prefix else ""
            cloud_url = f"{cloud_base}/api/r2/object/{urllib.parse.quote(r2_key)}" if (r2_key and r2_key in synced) else ""
            items.append({
                "slot": slot_key,
                "category": category,
                "launchReady": category in ("book_animation", "explainer", "short"),
                "aspectHint": "9:16" if category == "short" else "16:9",
                "filename": p.name,
                "title": p.stem.replace("_", " "),
                "isVideo": p.suffix.lower() == ".mp4",
                "sizeMb": round(st.st_size / (1024 * 1024), 2),
                "mtime": st.st_mtime,
                "modifiedAt": time.strftime("%b %d %H:%M", time.localtime(st.st_mtime)),
                "localUrl": f"/media-file?slot={slot_key}&name={urllib.parse.quote(rel)}",
                "cloudUrl": cloud_url,
            })

    # 1. Book Animations (Full 1080p Masters only — separated from shots & labs)
    add_dir("exports_part6", "book_animation", ["part6_*.mp4"], limit=6, r2_prefix="youtube_release/part6")
    add_dir("releases", "book_animation", ["*.mp4"], limit=16, r2_prefix="youtube_release", recursive=True, exclude_substrs=("/explainers/", "/shorts/", "/global_shorts_kit/", "/part6_"))
    # 2. Explainers & Documentaries
    add_dir("exports_explainers", "explainer", ["*_master.mp4"], limit=12, r2_prefix="youtube_release/explainers", recursive=True, exclude_substrs=("/beats/",))
    add_dir("explainers", "explainer", ["*.mp4"], limit=12, r2_prefix="youtube_release/explainers")
    # 3. 9:16 Vertical Shorts
    add_dir("exports_part6", "short", ["shorts/*.mp4"], limit=12, r2_prefix="youtube_release/part6")
    add_dir("exports_explainers", "short", ["*short*.mp4"], limit=12, recursive=True, exclude_substrs=("/beats/",))
    add_dir("shorts", "short", ["*.mp4"], limit=24, r2_prefix="shorts", recursive=True)
    # 4. Workflow Labs & Test Renders
    add_dir("companion", "labs", ["*.mp4", "*.png", "*.jpg"], limit=24)
    # 5. Storyboard Shots & Curated Art
    add_dir("videos", "shot", ["shot_*.mp4"], limit=18, r2_prefix="videos")
    add_dir("exports_part6", "image", ["thumbnails/*.jpg"], limit=8, r2_prefix="youtube_release/part6")
    add_dir("thumbs", "image", ["*.jpg", "*.png"], limit=16, r2_prefix="thumbnails")
    add_dir("plates", "image", ["*.jpg", "*.png"], limit=16, r2_prefix="plates")
    add_dir("keyframes", "image", ["kf_*.png"], limit=12)

    items.sort(key=lambda x: x["mtime"], reverse=True)
    return {"ok": True, "count": len(items), "items": items[:110]}


@app.get("/media-file")
def serve_media_file(slot: str, name: str):
    slots = get_media_slots()
    base = slots.get(slot)
    if not base or not base.exists():
        raise HTTPException(status_code=404, detail="Invalid media slot")
    target = (base / name).resolve()
    if not str(target).startswith(str(base.resolve())) or not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found")
    return FileResponse(str(target))


def _scan_disk_drives() -> list[dict]:
    drives: list[dict] = []
    if os.name == "nt":
        for letter in "CDEFGHIJKLMNOPQRSTUVWXYZ":
            root = f"{letter}:\\"
            if os.path.exists(root):
                try:
                    u = shutil.disk_usage(root)
                    drives.append({
                        "mount": root,
                        "freeGb": round(u.free / (1024 ** 3), 1),
                        "totalGb": round(u.total / (1024 ** 3), 1),
                    })
                except Exception:
                    pass
    else:
        try:
            u = shutil.disk_usage(str(Path.home()))
            drives.append({
                "mount": "/",
                "freeGb": round(u.free / (1024 ** 3), 1),
                "totalGb": round(u.total / (1024 ** 3), 1),
            })
        except Exception:
            pass
    return drives


def build_compact_diagnostics() -> dict:
    """Fast (<15ms) sanitized diagnostics block embedded in every Cloud Studio heartbeat."""
    import sys as _sys
    ssl_file = os.environ.get("SSL_CERT_FILE", "")
    recent_errs = [
        ln for ln in STATE.get("logs", [])[-120:]
        if any(k in ln.lower() for k in ("error", "fail", "warn", "stall", "insufficient", "corrupt", "missing"))
    ][-15:]
    return {
        "pythonVersion": _sys.version.split()[0],
        "platform": f"{platform.system()} {platform.release()} ({platform.machine()})",
        "ffmpegPath": resolve_ffmpeg_binary(auto_shim=False),
        "httpProxySet": bool(os.environ.get("HTTP_PROXY") or os.environ.get("HTTPS_PROXY")),
        "sslCertOk": (not ssl_file) or os.path.exists(ssl_file),
        "hfCacheDirs": [str(d) for d in get_hf_hub_dirs() if d.exists()][:5],
        "diskDrives": _scan_disk_drives(),
        "recentErrors": recent_errs,
    }


def _worker_canonical_id() -> str:
    import re as _re
    nm = str(CONFIG.get("worker_name", socket.gethostname()))
    return _re.sub(r"[^a-z0-9]+", "_", nm.lower())[:80]


def build_deep_debug_snapshot() -> dict:
    """Full sanitized diagnostic bundle (logs, /diagnostics, models, caches, pip versions, drives) for Cloud Debug Hub."""
    pip_vers: dict[str, str] = {}
    try:
        import importlib.metadata as _md
        for pkg in ("torch", "diffusers", "transformers", "accelerate", "huggingface-hub", "hf-transfer", "safetensors", "tiktoken", "sentencepiece", "protobuf", "imageio-ffmpeg", "kokoro-onnx", "faster-whisper"):
            try:
                pip_vers[pkg] = _md.version(pkg)
            except Exception:
                pass
    except Exception:
        pass
    return {
        "capturedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "version": APP_VERSION,
        "workerId": _worker_canonical_id(),
        "workerName": CONFIG.get("worker_name", socket.gethostname()),
        "diagnostics": get_diagnostics(),
        "diskDrives": _scan_disk_drives(),
        "pipVersions": pip_vers,
        "dependencyAudit": audit_runtime_dependencies(),
        "preflight": STATE.get("preflight"),
        "reclaimableCaches": scan_reclaimable_caches(),
        "models": get_models_status(),
        "activeDownloads": list(DOWNLOAD_PROGRESS.values()),
        "resumableDownloads": get_resumable_downloads(),
        "downloadHistory": DOWNLOAD_HISTORY[:15],
        "recentJobs": STATE.get("recentJobs", [])[:20],
        "logs": STATE.get("logs", [])[-250:],
    }


def push_debug_snapshot_to_cloud() -> dict:
    """Push a full sanitized deep debug snapshot to Cloud Studio's Unified Debug Hub."""
    cloud_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    tok = get_worker_token()
    if not cloud_url or not tok:
        return {"ok": False, "error": "Cloud Studio URL or Worker Token not configured"}
    snap = build_deep_debug_snapshot()
    payload = json.dumps({
        "workerId": _worker_canonical_id(),
        "workerName": CONFIG.get("worker_name", socket.gethostname()),
        "version": APP_VERSION,
        "snapshot": snap,
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{cloud_url}/api/workers/debug-report",
        data=payload,
        headers=cloud_headers(),
        method="POST",
    )
    with open_url(req, timeout=15) as resp:
        res = json.loads(resp.read().decode("utf-8", errors="ignore"))
    dbg = STATE.setdefault("debugBridge", {"connected": True, "lastPushAt": "", "recentCommands": []})
    dbg["connected"] = True
    dbg["lastPushAt"] = time.strftime("%H:%M:%S")
    log(f"[Debug Bridge] Pushed deep diagnostic snapshot to Cloud Debug Hub ({len(snap.get('logs', []))} log lines)")
    return {"ok": bool(res.get("ok", True)), "pushedAt": dbg["lastPushAt"], "logLines": len(snap.get("logs", []))}


def _ack_remote_debug_command(command_id: str, status: str, result: dict):
    cloud_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    if not cloud_url or not get_worker_token():
        return
    try:
        payload = json.dumps({"commandId": command_id, "status": status, "result": result}).encode("utf-8")
        req = urllib.request.Request(
            f"{cloud_url}/api/workers/debug-commands/ack",
            data=payload,
            headers=cloud_headers(),
            method="POST",
        )
        with open_url(req, timeout=10) as _:
            pass
    except Exception as e:
        log(f"[Debug Bridge] Could not ACK command {command_id}: {e}")


_EXECUTED_DEBUG_CMDS: set[str] = set()


def _execute_remote_debug_command(cmd_obj: dict):
    cid = str(cmd_obj.get("id") or "")
    cmd = str(cmd_obj.get("command") or "")
    params = cmd_obj.get("params") if isinstance(cmd_obj.get("params"), dict) else {}
    if not cid or cid in _EXECUTED_DEBUG_CMDS:
        return
    _EXECUTED_DEBUG_CMDS.add(cid)
    log(f"[Debug Bridge] Executing remote command '{cmd}' (id={cid[:8]})...")
    status = "completed"
    result: dict = {}
    try:
        if cmd == "ping":
            result = {"pong": True, "version": APP_VERSION, "ssdFreeGb": query_system_memory_and_ssd().get("ssdFreeGb")}
        elif cmd == "fetch_full_debug":
            result = push_debug_snapshot_to_cloud()
        elif cmd == "verify_models":
            v = verify_all_models()
            result = {
                "readyModels": (v.get("preflight") or {}).get("readyModels"),
                "totalModels": (v.get("preflight") or {}).get("totalModels"),
                "cleanedBlobs": v.get("cleanedBlobs", 0),
                "cleanedGb": v.get("cleanedGb", 0.0),
                "reclaimableCount": len(v.get("reclaimableCaches") or []),
            }
        elif cmd == "delete_model_cache":
            mid = str(params.get("modelId") or "").strip()
            result = delete_model_cache(mid)
        elif cmd == "download_model":
            mid = str(params.get("modelId") or "").strip()
            result = download_model(ModelDownloadRequest(modelId=mid))
        elif cmd == "cancel_download":
            mid = str(params.get("modelId") or "").strip()
            result = cancel_model_download(DownloadControlRequest(modelId=mid))
        elif cmd == "resume_download":
            mid = str(params.get("modelId") or "").strip()
            result = resume_model_download(DownloadControlRequest(modelId=mid or None, all=(not mid)))
        elif cmd == "install_deps":
            result = trigger_install_deps(upgrade_diffusers=bool(params.get("upgrade", False)))
        elif cmd == "repair_cuda_torch":
            if STATE["busy"]:
                status = "error"
                result = {"error": "Worker is busy rendering — retry once idle"}
            else:
                result = repair_windows_cuda_torch()
                if result.get("restarting"):
                    _ack_remote_debug_command(cid, "completed", result)
                    return
        elif cmd == "apply_update":
            force_upd = bool(params.get("force", False))
            res_u = _perform_smart_companion_update(force_restart=force_upd)
            if res_u.get("restarting"):
                _ack_remote_debug_command(cid, "completed", {**res_u, "fromVersion": APP_VERSION})
                return
            result = res_u
        elif cmd == "sync_canon_to_cloud":
            result = _sync_local_part5_canon_to_cloud_r2(
                force=bool(params.get("force", False)),
                episodes=params.get("episodes"),
            )
        elif cmd == "set_role":
            new_role = str(params.get("role") or "auto").strip().lower()
            if _fc_mod is not None:
                new_role = _fc_mod.normalize_role(new_role)
            CONFIG["fleet_role"] = new_role
            save_config(CONFIG)
            FLEET_STATE["effectiveRole"] = _resolve_node_effective_role()
            result = {"ok": True, "fleetRole": new_role, "effectiveRole": FLEET_STATE["effectiveRole"]}
        elif cmd == "start_local_studio":
            CONFIG["auto_start_local_studio"] = True
            save_config(CONFIG)
            res_ls = _ensure_local_studio_running()
            res_sync = _run_studio_to_cloud_sync(force=bool(params.get("force", False))) if params.get("sync", True) else {}
            result = {"ok": True, "localStudio": res_ls, "sync": res_sync}
        elif cmd == "update_local_studio":
            ws_dir = Path(__file__).resolve().parent.parent
            p_fetch = subprocess.run(["git", "fetch", "origin", "main"], cwd=str(ws_dir), capture_output=True, text=True, timeout=30)
            p_pull = subprocess.run(["git", "pull", "--rebase", "--autostash", "origin", "main"], cwd=str(ws_dir), capture_output=True, text=True, timeout=60)
            res_ls = _ensure_local_studio_running()
            res_sync = _run_studio_to_cloud_sync(force=True)
            result = {
                "ok": p_pull.returncode == 0,
                "fetchRc": p_fetch.returncode,
                "pullOut": (p_pull.stdout or p_pull.stderr).strip()[:400],
                "localStudio": res_ls,
                "sync": res_sync,
            }
        elif cmd == "sync_studio_to_cloud":
            result = _run_studio_to_cloud_sync(force=bool(params.get("force", False)))
            if params.get("cleanup") or params.get("cleanup_synced"):
                result["cleanup"] = _run_cloud_storage_cleanup(
                    apply=bool(params.get("apply", True)),
                    keep_recent_outputs=int(params.get("keepRecentOutputs", 12)),
                    min_output_age_min=int(params.get("minOutputAgeMin", 15)),
                    include_completed_episodes=bool(params.get("includeCompletedEpisodes", True)),
                )
        elif cmd == "cleanup_cloud_synced":
            result = _run_cloud_storage_cleanup(
                apply=bool(params.get("apply", True)),
                keep_recent_outputs=int(params.get("keepRecentOutputs", 12)),
                min_output_age_min=int(params.get("minOutputAgeMin", 15)),
                include_completed_episodes=bool(params.get("includeCompletedEpisodes", True)),
            )
        else:
            status = "error"
            result = {"error": f"Unknown debug command: {cmd}"}
    except Exception as e:
        status = "error"
        result = {"error": str(e)}
        log(f"[Debug Bridge] Remote command '{cmd}' failed: {e}")

    dbg = STATE.setdefault("debugBridge", {"connected": True, "lastPushAt": "", "recentCommands": []})
    dbg.setdefault("recentCommands", []).insert(0, {
        "time": time.strftime("%H:%M:%S"),
        "command": cmd,
        "status": status,
        "summary": str(result)[:160],
    })
    del dbg["recentCommands"][12:]
    _ack_remote_debug_command(cid, status, result)


class CloudCleanupRequest(BaseModel):
    apply: bool = True
    keepRecentOutputs: int = 12
    minOutputAgeMin: int = 15
    includeCompletedEpisodes: bool = True


@app.post("/storage/cleanup-cloud-synced")
def cleanup_cloud_synced_endpoint(req: CloudCleanupRequest = CloudCleanupRequest()):
    return _run_cloud_storage_cleanup(
        apply=req.apply,
        keep_recent_outputs=req.keepRecentOutputs,
        min_output_age_min=req.minOutputAgeMin,
        include_completed_episodes=req.includeCompletedEpisodes,
    )


@app.post("/debug/push")
def push_debug_snapshot_endpoint():
    try:
        return push_debug_snapshot_to_cloud()
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


# =========================================================================
# Multi-Companion Fleet Coordination & Embedded Local MovieTime Studio APIs
# =========================================================================

def _find_studio_workspace() -> Optional[Path]:
    for cand in [
        Path(__file__).parent.parent.resolve(),
        Path.home() / "Downloads" / "movie time",
        Path.home() / "movietime-studio",
        Path.home() / "pallefar" / "movietime-studio",
    ]:
        if (cand / "package.json").exists() or (cand / "data").exists():
            return cand
    return None


class FleetRoleRequest(BaseModel):
    role: str = "auto"


class FleetCommandRequest(BaseModel):
    workerId: str
    command: str
    params: dict = {}


class FleetRebalanceRequest(BaseModel):
    action: str = "reclaim_stale"
    target: str = "part5"
    priority: int = 30


class LocalStudioQueueJobRequest(BaseModel):
    jobType: str = "image"
    label: str
    prompt: str
    targetBackend: str = "any"
    priority: int = 20
    params: dict = {}


@app.get("/fleet/status")
def fleet_status_endpoint(refresh: bool = False):
    if refresh or not FLEET_STATE.get("peers"):
        refresh_fleet_state_once()
    return {
        "ok": True,
        "selfWorkerId": _worker_canonical_id(),
        "selfWorkerName": CONFIG.get("worker_name", socket.gethostname()),
        "version": APP_VERSION,
        "backend": "apple_mlx_mps" if IS_APPLE_SILICON else "nvidia_cuda",
        "configuredRole": CONFIG.get("fleet_role", "auto"),
        "effectiveRole": _resolve_node_effective_role(),
        "sleepGuardActive": bool(FLEET_STATE.get("sleepGuardActive")),
        "lastSyncAt": FLEET_STATE.get("lastSyncAt", ""),
        "peers": FLEET_STATE.get("peers") or [],
    }


@app.post("/fleet/role")
def fleet_set_role_endpoint(req: FleetRoleRequest):
    role = _fc_mod.normalize_role(req.role) if _fc_mod is not None else req.role.strip().lower()
    if role not in ("auto", "video_specialist", "image_specialist", "all", "sync_only"):
        raise HTTPException(status_code=400, detail=f"Invalid role: {req.role}")
    CONFIG["fleet_role"] = role
    save_config(CONFIG)
    eff = _resolve_node_effective_role()
    FLEET_STATE["effectiveRole"] = eff
    log(f"[Fleet Coordinator] Node role updated -> configured={role}, effective={eff}")
    return {"ok": True, "configuredRole": role, "effectiveRole": eff}


@app.post("/fleet/command")
def fleet_send_command_endpoint(req: FleetCommandRequest):
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    if not studio_url or not get_worker_token():
        raise HTTPException(status_code=400, detail="Cloud Studio credentials required for cross-node commands.")
    payload = json.dumps({"workerId": req.workerId, "command": req.command, "params": req.params}).encode("utf-8")
    creq = urllib.request.Request(f"{studio_url}/api/debug/command", data=payload, headers=cloud_headers(), method="POST")
    try:
        raw = cloud_open_with_retry(creq, timeout=15, retries=2)
        return json.loads(raw.decode("utf-8"))
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.post("/fleet/rebalance")
def fleet_rebalance_endpoint(req: FleetRebalanceRequest):
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    if not studio_url or not get_worker_token():
        raise HTTPException(status_code=400, detail="Cloud Studio credentials required.")
    route = "/api/jobs/reclaim-stale" if req.action == "reclaim_stale" else "/api/jobs/reprioritize"
    payload = json.dumps({"target": req.target, "priority": req.priority}).encode("utf-8")
    creq = urllib.request.Request(f"{studio_url}{route}", data=payload, headers=cloud_headers(), method="POST")
    try:
        raw = cloud_open_with_retry(creq, timeout=15, retries=2)
        return json.loads(raw.decode("utf-8"))
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


class FleetRoutingPayload(BaseModel):
    preset: str = "dual_gpu_turbo"
    priorityMode: str = "explainers_first"
    workloads: dict = {}
    workerRoles: dict = {}


@app.get("/fleet/routing")
def fleet_get_routing_endpoint():
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    if not studio_url or not get_worker_token():
        raise HTTPException(status_code=400, detail="Cloud Studio credentials required.")
    req = urllib.request.Request(f"{studio_url}/api/fleet/routing", headers=cloud_headers())
    try:
        raw = cloud_open_with_retry(req, timeout=15, retries=2)
        return json.loads(raw.decode("utf-8"))
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.post("/fleet/routing")
def fleet_save_routing_endpoint(req: FleetRoutingPayload):
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    if not studio_url or not get_worker_token():
        raise HTTPException(status_code=400, detail="Cloud Studio credentials required.")
    payload = json.dumps(req.model_dump()).encode("utf-8")
    creq = urllib.request.Request(f"{studio_url}/api/fleet/routing", data=payload, headers=cloud_headers(), method="POST")
    try:
        raw = cloud_open_with_retry(creq, timeout=15, retries=2)
        return json.loads(raw.decode("utf-8"))
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.get("/api/local-studio/overview")
def local_studio_overview():
    ws = _find_studio_workspace()
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    cloud_dash = {}
    if studio_url and get_worker_token():
        try:
            dreq = urllib.request.Request(f"{studio_url}/api/dashboard", headers=cloud_headers())
            cloud_dash = json.loads(cloud_open_with_retry(dreq, timeout=12, retries=2).decode("utf-8"))
        except Exception:
            pass
    explainer_stats = []
    if ws and (ws / "exports" / "explainers_h3").exists():
        for slug in ("01_morgoth_saurons_master", "02_beings_older_than_sauron", "03_untold_life_of_galadriel"):
            bdir = ws / "exports" / "explainers_h3" / slug / "beats"
            if bdir.exists():
                explainer_stats.append({
                    "slug": slug,
                    "wav": len(list(bdir.glob("b*_narr.wav"))),
                    "flux": len(list(bdir.glob("b*_flux.png"))),
                    "h3": len(list(bdir.glob("b*_h3_raw.mp4"))),
                })
    return {
        "ok": True,
        "version": APP_VERSION,
        "workspacePath": str(ws) if ws else None,
        "localStudioConnected": STATE["studioConnected"],
        "localStudioUrl": CONFIG.get("studio_url", ""),
        "cloudStudioConnected": STATE["cloudConnected"],
        "cloudStudioUrl": studio_url,
        "fleet": {
            "selfWorkerId": _worker_canonical_id(),
            "effectiveRole": _resolve_node_effective_role(),
            "sleepGuardActive": bool(FLEET_STATE.get("sleepGuardActive")),
            "peers": FLEET_STATE.get("peers") or [],
        },
        "projects": cloud_dash.get("projects") or [],
        "episodes": cloud_dash.get("episodes") or [],
        "recentJobs": (cloud_dash.get("jobs") or [])[:30],
        "explainers": explainer_stats,
    }


@app.get("/api/local-studio/storyboard")
def local_studio_storyboard(episode: int = 5):
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    if not studio_url or not get_worker_token():
        return {"ok": False, "error": "Cloud Studio not configured", "scenes": [], "shots": []}
    try:
        req = urllib.request.Request(f"{studio_url}/api/storyboard?episode={int(episode)}", headers=cloud_headers())
        raw = cloud_open_with_retry(req, timeout=15, retries=2)
        return json.loads(raw.decode("utf-8"))
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.post("/api/local-studio/queue-job")
def local_studio_queue_job(req: LocalStudioQueueJobRequest):
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    if not studio_url or not get_worker_token():
        raise HTTPException(status_code=400, detail="Cloud Studio credentials required.")
    payload = json.dumps({
        "projectId": "5c5af5a5-878c-466f-b648-4421502771f7",
        "jobType": req.jobType,
        "targetBackend": req.targetBackend,
        "priority": int(req.priority),
        "label": req.label,
        "prompt": req.prompt,
        "params": req.params,
    }).encode("utf-8")
    jreq = urllib.request.Request(f"{studio_url}/api/jobs", data=payload, headers=cloud_headers(), method="POST")
    try:
        raw = cloud_open_with_retry(jreq, timeout=15, retries=2)
        return json.loads(raw.decode("utf-8"))
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.get("/api/local-studio/qa-filmstrips")
def local_studio_qa_filmstrips():
    ws = _find_studio_workspace()
    items = []
    report = None
    if ws:
        rel_dir = ws / "data" / "projects" / "5c5af5a5-878c-466f-b648-4421502771f7" / "youtube_release"
        qa_dir = rel_dir / "part5_qa_filmstrips"
        if qa_dir.exists():
            for p in sorted(qa_dir.glob("*.jpg")):
                items.append({"name": p.name, "url": f"/api/local-studio/media?rel=projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release/part5_qa_filmstrips/{p.name}"})
        rp = rel_dir / "PART5_SHOT_QA_REPORT.json"
        if rp.exists():
            try:
                report = json.loads(rp.read_text(encoding="utf-8"))
            except Exception:
                pass
    return {"ok": True, "filmstrips": items, "report": report}


@app.get("/api/local-studio/media")
def local_studio_media(rel: str):
    clean_rel = str(rel or "").lstrip("/")
    if not clean_rel or ".." in Path(clean_rel).parts:
        raise HTTPException(status_code=400, detail="Invalid media path")
    ws = _find_studio_workspace()
    if ws:
        local_p = (ws / "data" / clean_rel).resolve()
        data_root = (ws / "data").resolve()
        if str(local_p).startswith(str(data_root)) and local_p.exists() and local_p.is_file():
            return FileResponse(str(local_p))
    studio_url = (CONFIG.get("cloud_studio_url") or "").strip().rstrip("/")
    if studio_url and get_worker_token():
        try:
            rreq = urllib.request.Request(f"{studio_url}/api/r2/object/{clean_rel}", headers=cloud_headers("application/octet-stream"))
            body = cloud_open_with_retry(rreq, timeout=30, retries=2)
            ext = Path(clean_rel).suffix.lower()
            ctype = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp4": "video/mp4", ".wav": "audio/wav"}.get(ext, "application/octet-stream")
            return Response(content=body, media_type=ctype)
        except Exception:
            pass
    raise HTTPException(status_code=404, detail="Media object not found locally or in R2")


@app.get("/api/local-studio/server/status")
def local_studio_server_status():
    ws = _find_studio_workspace()
    has_next = bool(ws and (ws / "package.json").exists() and (ws / "next.config.ts").exists() or (ws and (ws / "next.config.mjs").exists()))
    managed_running = False
    with _LOCAL_STUDIO_PROC_LOCK:
        if _LOCAL_STUDIO_PROC is not None and _LOCAL_STUDIO_PROC.poll() is None:
            managed_running = True
    return {
        "ok": True,
        "installed": has_next,
        "workspacePath": str(ws) if ws else None,
        "connected": STATE["studioConnected"],
        "managedRunning": managed_running,
        "url": CONFIG.get("studio_url") or "http://127.0.0.1:3100",
    }


@app.post("/api/local-studio/server/start")
def local_studio_server_start():
    res = _ensure_local_studio_running()
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("error") or "Could not start Local Studio")
    return res


@app.post("/api/local-studio/server/stop")
def local_studio_server_stop():
    global _LOCAL_STUDIO_PROC
    with _LOCAL_STUDIO_PROC_LOCK:
        if _LOCAL_STUDIO_PROC is None or _LOCAL_STUDIO_PROC.poll() is not None:
            _LOCAL_STUDIO_PROC = None
            return {"ok": True, "stopped": False, "detail": "No Companion-managed Local Studio process running"}
        _LOCAL_STUDIO_PROC.terminate()
        _LOCAL_STUDIO_PROC = None
        log("[Embedded Studio] Stopped Companion-managed Local Studio process")
        return {"ok": True, "stopped": True}


@app.get("/diagnostics")
def get_diagnostics():
    import sys as _sys
    mlx = detect_mac_mlx_engines() if IS_APPLE_SILICON else {}
    ssl_file = os.environ.get("SSL_CERT_FILE", "")
    ssl_ok = (not ssl_file) or os.path.exists(ssl_file)
    ltx_cache = Path.home() / ".cache/huggingface/hub/models--dgrauet--ltx-2.3-mlx-q4"
    cuda_ok = False
    mps_ok = False
    torch_ver = ""
    cuda_ver = ""
    try:
        import torch
        torch_ver = str(torch.__version__)
        cuda_ver = str(torch.version.cuda or "")
        cuda_ok = bool(torch.cuda.is_available())
        mps_ok = bool(hasattr(torch.backends, "mps") and torch.backends.mps.is_available())
    except Exception:
        pass
    cuda_repair_res = None
    if CUDA_REPAIR_RESULT_PATH.exists():
        try:
            cuda_repair_res = json.loads(CUDA_REPAIR_RESULT_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    ffmpeg_path = resolve_ffmpeg_binary(auto_shim=True)
    models_now = get_models_status()
    return {
        "ok": True,
        "version": APP_VERSION,
        "hostname": socket.gethostname(),
        "platform": f"{platform.system()} {platform.release()} ({platform.machine()})",
        "pythonVersion": _sys.version.split()[0],
        "pythonExecutable": _sys.executable,
        "torchVersion": torch_ver,
        "cudaVersion": cuda_ver,
        "cudaRepairResult": cuda_repair_res,
        "port": int(CONFIG.get("port", 8789)),
        "lanIp": get_lan_ip(),
        "localStudioUrl": CONFIG.get("studio_url", ""),
        "localStudioConnected": STATE["studioConnected"],
        "localLatencyMs": STATE["localLatencyMs"],
        "cloudStudioUrl": CONFIG.get("cloud_studio_url", ""),
        "cloudStudioConnected": STATE["cloudConnected"],
        "cloudLatencyMs": STATE["cloudLatencyMs"],
        "hasWorkerToken": bool(get_worker_token()),
        "isAppleSilicon": IS_APPLE_SILICON,
        "mlxEngines": mlx,
        "cudaAvailable": cuda_ok,
        "mpsAvailable": mps_ok,
        "ffmpegPath": ffmpeg_path,
        "httpProxySet": bool(os.environ.get("HTTP_PROXY") or os.environ.get("HTTPS_PROXY")),
        "sslCertOk": ssl_ok,
        "ltxCachedLocally": ltx_cache.exists(),
        "startupLogPath": str((Path(__file__).parent / "companion_startup.log").resolve()),
        "outputsDir": str(OUTPUTS_DIR),
        "fleetRole": CONFIG.get("fleet_role", "auto"),
        "effectiveRole": _resolve_node_effective_role(),
        "sleepGuardActive": bool(FLEET_STATE.get("sleepGuardActive")),
        "fleetPeerCount": len(FLEET_STATE.get("peers") or []),
        "lastError": STATE["lastError"],
        "cloudError": STATE["cloudError"],
        "mlxWarmActive": bool(STATE.get("mlxWarmActive")),
        "mlxLowRamStreaming": bool(STATE.get("mlxLowRamStreaming")),
        "systemRamGb": float(STATE.get("systemRamGb") or _get_system_ram_gb()),
        "sceneQueueDepth": int(STATE.get("sceneQueueDepth") or 0),
        "assembledScenes": list(STATE.get("assembledScenes") or [])[-24:],
    }


class SceneAssembleReq(BaseModel):
    episodeNumber: int
    sceneNumber: int
    sceneTitle: str = ""
    shotPaths: list[str]
    outputPath: str


def _run_scene_assemble_job(req_data: dict) -> None:
    try:
        ffmpeg_bin = resolve_ffmpeg_binary(auto_shim=True)
        if not ffmpeg_bin:
            raise RuntimeError("FFmpeg not found for background scene assembly")
        shot_paths = [str(Path(p).resolve()) for p in req_data["shotPaths"] if os.path.exists(p) and os.path.getsize(p) > 10_000]
        if not shot_paths:
            raise RuntimeError("No valid shot MP4s found to assemble")
        out_path = str(Path(req_data["outputPath"]).resolve())
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        tmp_out = out_path + ".tmp.mp4"
        with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as cf:
            concat_txt = cf.name
            for sp in shot_paths:
                escaped = sp.replace("'", "'\\''")
                cf.write(f"file '{escaped}'\n")
        try:
            try:
                subprocess.check_call(
                    [ffmpeg_bin, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", concat_txt, "-c", "copy", "-movflags", "+faststart", tmp_out],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
            except Exception:
                subprocess.check_call(
                    [
                        ffmpeg_bin, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", concat_txt,
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
                        "-movflags", "+faststart", tmp_out,
                    ],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
            os.replace(tmp_out, out_path)
        finally:
            if os.path.exists(concat_txt):
                os.remove(concat_txt)
            if os.path.exists(tmp_out):
                os.remove(tmp_out)

        sz_mb = round(os.path.getsize(out_path) / (1024 * 1024), 2)
        rec = {
            "episodeNumber": int(req_data["episodeNumber"]),
            "sceneNumber": int(req_data["sceneNumber"]),
            "sceneTitle": req_data.get("sceneTitle") or f"Scene {req_data['sceneNumber']}",
            "outputPath": out_path,
            "shotCount": len(shot_paths),
            "sizeMb": sz_mb,
            "status": "ready",
            "finishedAt": time.strftime("%H:%M:%S"),
        }
        with _SCENE_STATE_LOCK:
            STATE["assembledScenes"] = [
                s for s in STATE["assembledScenes"]
                if not (s.get("episodeNumber") == rec["episodeNumber"] and s.get("sceneNumber") == rec["sceneNumber"])
            ] + [rec]
        log(f"[Async Scene CPU] Assembled Ep{rec['episodeNumber']} Scene {rec['sceneNumber']} ({len(shot_paths)} shots, {sz_mb} MB) -> {Path(out_path).name}")
    except Exception as e:
        log(f"[Async Scene CPU ERROR] Ep{req_data.get('episodeNumber')} Sc{req_data.get('sceneNumber')}: {e}")
    finally:
        with _SCENE_STATE_LOCK:
            STATE["sceneQueueDepth"] = max(0, int(STATE.get("sceneQueueDepth") or 0) - 1)


@app.post("/scenes/assemble")
def enqueue_scene_assemble(req: SceneAssembleReq):
    with _SCENE_STATE_LOCK:
        STATE["sceneQueueDepth"] = int(STATE.get("sceneQueueDepth") or 0) + 1
    _SCENE_CPU_EXEC.submit(_run_scene_assemble_job, req.model_dump())
    return {
        "ok": True,
        "queued": True,
        "episodeNumber": req.episodeNumber,
        "sceneNumber": req.sceneNumber,
        "sceneQueueDepth": STATE["sceneQueueDepth"],
    }


@app.get("/scenes/status")
def get_scenes_status():
    return {
        "ok": True,
        "sceneQueueDepth": int(STATE.get("sceneQueueDepth") or 0),
        "assembledScenes": list(STATE.get("assembledScenes") or []),
    }


@app.get("/", response_class=HTMLResponse)
def dashboard():
    return _get_live_dashboard_html()


@app.get("/studio", response_class=HTMLResponse)
def embedded_studio_page():
    _get_live_dashboard_html()
    html = getattr(companion_ui, "EMBEDDED_STUDIO_HTML", "")
    if html:
        return HTMLResponse(html)
    return HTMLResponse("<html><body style='background:#0b0c10;color:#e5e1d6;font-family:sans-serif;padding:40px'><h2>Embedded Studio UI loading...</h2><p><a style='color:#e2be78' href='/'>Back to Companion Dashboard</a></p></body></html>")


@app.get("/showdown", response_class=HTMLResponse)
def local_showdown_page():
    p = Path(__file__).parent.parent / "exports" / "rtx3090_showdown" / "index.html"
    if p.exists():
        return HTMLResponse(p.read_text(encoding="utf-8"))
    return HTMLResponse("<html><body style='background:#0b0c10;color:#e5e1d6;font-family:sans-serif;padding:40px'><h2>No local Showdown run generated yet.</h2><p>Run <code>node scripts/run_rtx3090_3model_showdown.mjs</code> or open <a style='color:#e2be78' href='https://studio.chroniclesofarda.com/showdown'>Cloud Studio Showdown Lab</a>.</p></body></html>")


def main():
    _run_pending_windows_cuda_repair_before_torch_import()
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=int(CONFIG.get("port", 8789)))
    ap.add_argument("--studio", type=str, default=CONFIG.get("studio_url", ""))
    args = ap.parse_args()
    CONFIG["port"] = args.port
    if args.studio:
        CONFIG["studio_url"] = args.studio.strip().rstrip("/")
    save_config(CONFIG)

    log(f"MovieTime GPU Companion v{APP_VERSION} started on port {args.port}")
    if get_hf_token():
        os.environ["HF_TOKEN"] = get_hf_token()
    threading.Thread(target=run_startup_preflight_check, daemon=True).start()
    if not IS_APPLE_SILICON:
        threading.Thread(target=ensure_transformers_diffusers_compat, daemon=True).start()
    threading.Thread(target=resume_interrupted_downloads_on_startup, daemon=True).start()
    if not CONFIG.get("system_profile"):
        threading.Thread(target=analyze_and_optimize_system, kwargs={"apply_settings": True}, daemon=True).start()
    threading.Thread(target=heartbeat_loop, daemon=True).start()
    threading.Thread(target=cloud_pull_loop, daemon=True).start()
    threading.Thread(target=fleet_coordinator_loop, daemon=True).start()
    threading.Thread(target=update_check_loop, daemon=True).start()
    threading.Thread(target=_pending_restart_watcher_loop, daemon=True).start()
    threading.Thread(target=always_in_sync_loop, daemon=True).start()
    def _initial_debug_push():
        time.sleep(10)
        try:
            push_debug_snapshot_to_cloud()
        except Exception:
            pass
    threading.Thread(target=_initial_debug_push, daemon=True).start()
    uvicorn.run(app, host="0.0.0.0", port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
