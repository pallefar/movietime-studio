#!/usr/bin/env python3
"""
Parallel Multi-Variant Cinema Showdown Runner for `turin-glaurung`:
  1. MacBook M5 Max (Local Companion :8789):
     - Variant 2: C++ Native 3D Depth V2V (`ctrl=0.70` + 35mm Cinema Optics Prompt + Character Refs)
     - Variant 3: Pure I2V Keyframe (`LTX-2.3 Distilled`, no ControlNet)
  2. Windows RTX 3090 (`nvidia_cuda` via Cloud Studio /api/jobs, in parallel!):
     - Variant 4: RTX 3090 `FLUX.1-dev` + `LTX-Video-0.9.7-distilled` (FP8)
     - Variant 5: RTX 3090 `FLUX.1-dev` + `MiniMax-H3-GGUF` (Q4_K Video + Native 32kHz SFX)
"""
import base64
import json
import os
import subprocess
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
SLUG = "turin-glaurung"
OUT_DIR = ROOT / "data" / "projects" / PROJECT_ID / "motion_guides" / SLUG
CHAR_DIR = ROOT / "data" / "projects" / PROJECT_ID / "characters" / "part6_evolution"
KF_DIR = OUT_DIR / "ai_keyframes"
VID_DIR = OUT_DIR / "ai_videos"
COMPANION_URL = "http://127.0.0.1:8789"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
TOKEN = os.environ.get("WORKER_API_TOKEN", "").strip()
if not TOKEN:
    sec = ROOT / "companion-gpu-worker" / "companion_secrets.json"
    if sec.exists():
        TOKEN = json.loads(sec.read_text(encoding="utf-8")).get("worker_token", "")

CINEMA_OPTICS_PROMPT = (
    "35mm anamorphic cinema lens, shallow depth of field, slightly underexposed twilight, subtle shadow grain. "
    "Low camera pushes smoothly forward behind tall warrior Túrin Turambar in scarred matte charcoal-black armor "
    "and gilded Dragon-helm as he strides across the cracked stone bridge of Nargothrond drawing his black iron sword "
    "Gurthang. Heavy wool cloak lags naturally behind each step; warm orange firelight from the burning granite gates "
    "rims cold chipped steel; embers arc through drifting volcanic ash. No greybox polygons, no flat plastic, no text."
)


def build_shot1_depth_clip() -> str:
    depth_full = OUT_DIR / "turin-glaurung-depth.mp4"
    out = VID_DIR / "shot_01_cpp_depth.mp4"
    if not depth_full.exists():
        return ""
    if not out.exists() or out.stat().st_size < 10_000:
        VID_DIR.mkdir(parents=True, exist_ok=True)
        subprocess.check_call([
            "ffmpeg", "-y", "-i", str(depth_full),
            "-t", "3.50",
            "-vf", "scale=896:512:force_original_aspect_ratio=increase,crop=896:512,fps=24,format=yuv420p",
            "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "16",
            str(out),
        ])
    return str(out)


def render_local_variant(out_mp4: Path, label: str, prompt: str, control_video: str | None, ctrl_strength: float, ref_imgs: list[str], seed: int):
    if out_mp4.exists() and out_mp4.stat().st_size > 50_000:
        print(f"[SKIP] {out_mp4.name} already exists ({out_mp4.stat().st_size // 1024} KB)", flush=True)
        return
    kf = KF_DIR / "shot_01_kf.png"
    kf_b64 = base64.b64encode(kf.read_bytes()).decode("ascii")
    payload = {
        "prompt": prompt,
        "keyframeBase64": kf_b64,
        "mode": "i2v",
        "durationSec": 3.38,
        "width": 896,
        "height": 512,
        "fps": 24,
        "steps": 20,
        "seed": seed,
        "jobLabel": label,
        "model": "dgrauet/ltx-2.3-mlx-q4",
        "syncTarget": "Local Studio (:3100) · Showdown Lab",
        "controlVideoPath": control_video,
        "controlStrength": ctrl_strength,
        "referenceImagePaths": ref_imgs if control_video else [],
    }
    req = urllib.request.Request(
        f"{COMPANION_URL}/render/video",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    t0 = time.perf_counter()
    print(f"[Mac M5 Max] Rendering {label} ...", flush=True)
    with urllib.request.urlopen(req, timeout=1800) as resp:
        data = resp.read()
    out_mp4.write_bytes(data)
    print(f"[OK] {out_mp4.name} ({len(data)//1024} KB in {time.perf_counter()-t0:.1f}s)", flush=True)


def dispatch_rtx3090_showdown_variants():
    if not TOKEN:
        print("[WARN] No WORKER_API_TOKEN — skipping Windows RTX 3090 cloud dispatch.", flush=True)
        return
    jobs = [
        {
            "label": "Showdown · Túrin & Glaurung Shot 1 · RTX 3090 FLUX + LTX-0.9.7 FP8",
            "imageModel": "black-forest-labs/FLUX.1-dev",
            "videoModel": "Lightricks/LTX-Video-0.9.7-distilled",
            "width": 1024,
            "height": 576,
        },
        {
            "label": "Showdown · Túrin & Glaurung Shot 1 · RTX 3090 FLUX + MiniMax-H3 Q4_K (Video+Audio)",
            "imageModel": "black-forest-labs/FLUX.1-dev",
            "videoModel": "unsloth/MiniMax-H3-GGUF",
            "width": 832,
            "height": 480,
        },
    ]
    for j in jobs:
        payload = {
            "projectId": PROJECT_ID,
            "episodeId": f"cpp-guide-{SLUG}",
            "jobType": "ab_video_combo",
            "targetBackend": "nvidia_cuda",
            "priority": 36,
            "label": j["label"],
            "prompt": CINEMA_OPTICS_PROMPT,
            "params": {
                "imageModel": j["imageModel"],
                "videoModel": j["videoModel"],
                "mode": "image_to_video",
                "width": j["width"],
                "height": j["height"],
                "durationSec": 4.0,
                "seed": 1001,
            },
        }
        req = urllib.request.Request(
            f"{CLOUD_URL}/api/jobs",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {TOKEN}",
                "Content-Type": "application/json",
                "User-Agent": "MovieTime-Showdown/2.10.29",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                r = json.loads(resp.read().decode("utf-8"))
                print(f"[RTX 3090 Dispatched] {j['label']} -> job={r.get('id')}", flush=True)
        except Exception as e:
            print(f"[WARN] RTX 3090 dispatch note ({j['label']}): {e}", flush=True)


def main():
    # 1. Dispatch parallel RTX 3090 Showdown jobs immediately so Windows renders while Mac renders!
    dispatch_rtx3090_showdown_variants()

    # 2. Render Mac M5 Max Showdown variants (Native 3D Depth V2V @ 0.70 + Pure I2V)
    depth_clip = build_shot1_depth_clip()
    ref_imgs = [
        str(CHAR_DIR / "turin_turambar_mormegil_black_sword.png"),
        str(CHAR_DIR / "glaurung_father_of_dragons.png"),
        str(CHAR_DIR / "nargothrond_burning_bridge.png"),
    ]
    ref_imgs = [p for p in ref_imgs if os.path.exists(p) and os.path.getsize(p) > 10_000]

    render_local_variant(
        VID_DIR / "shot_01_depth_v2v.mp4",
        "Showdown Variant 2 · Shot 1 Native Depth V2V (ctrl 0.70)",
        CINEMA_OPTICS_PROMPT,
        depth_clip or None,
        0.70,
        ref_imgs,
        seed=1001,
    )
    render_local_variant(
        VID_DIR / "shot_01_pure_i2v.mp4",
        "Showdown Variant 3 · Shot 1 Pure I2V (No ControlNet)",
        CINEMA_OPTICS_PROMPT,
        None,
        0.0,
        [],
        seed=1001,
    )
    print("=== ALL LOCAL SHOWDOWN VARIANTS COMPLETE! ===", flush=True)


if __name__ == "__main__":
    main()
