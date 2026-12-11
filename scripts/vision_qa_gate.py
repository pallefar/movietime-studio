#!/usr/bin/env python3
"""
MovieTime Studio — Automated Keyframe & Shot QA Gate (Zero GPU!)
Runs fast deterministic quality checks ($0, <0.2s/frame) + optional Vision-LLM (Gemini Flash)
critique BEFORE spending 10 minutes of GPU video rendering on a bad keyframe!

Checks:
  1. File integrity, resolution & aspect ratio sanity
  2. Black / washed-out frame detection (mean luma bounds)
  3. Blur / soft-focus detection (Laplacian edge variance)
  4. Color richness & contrast check
  5. Optional Gemini Vision-LLM critique (if GEMINI_API_KEY set) checking anatomy, text artifacts & style consistency
"""
import argparse
import base64
import json
import os
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image


def local_image_metrics(img_path: Path) -> dict:
    im = Image.open(img_path).convert("RGB")
    w, h = im.size
    arr = np.asarray(im, dtype=np.float32)
    gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

    mean_luma = float(np.mean(gray))
    std_luma = float(np.std(gray))

    # Fast discrete 2D Laplacian edge sharpness variance (pure numpy, no OpenCV needed!)
    lap = (
        -4.0 * gray[1:-1, 1:-1]
        + gray[:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, :-2]
        + gray[1:-1, 2:]
    )
    sharpness = float(np.var(lap))

    # Saturation proxy
    mx = np.max(arr, axis=2)
    mn = np.min(arr, axis=2)
    sat = float(np.mean((mx - mn) / (mx + 1e-5)))

    issues: list[str] = []
    score = 10.0
    if w < 512 or h < 320:
        issues.append(f"low_resolution:{w}x{h}")
        score -= 3.5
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

    return {
        "width": w,
        "height": h,
        "meanLuma": round(mean_luma, 1),
        "contrastStd": round(std_luma, 1),
        "sharpnessVar": round(sharpness, 1),
        "saturation": round(sat, 3),
        "localScore": round(max(0.0, score), 1),
        "issues": issues,
    }


def gemini_vision_critique(img_path: Path, prompt_hint: str, api_key: str) -> dict | None:
    b64 = base64.b64encode(img_path.read_bytes()).decode("ascii")
    mime = "image/png" if img_path.suffix.lower() == ".png" else "image/jpeg"
    q = (
        "You are a ruthless film cinematographer QA gate for a high-budget fantasy epic. "
        f"Expected scene: {prompt_hint[:300] or 'Epic mythic fantasy cinema frame'}. "
        'Reply ONLY as compact JSON: {"score": 1-10, "pass": true/false, "issues": ["..."]}. '
        "Fail (<7.5) if there is garbled text/watermarks, malformed hands/faces, modern objects, or blurry artifacts."
    )
    payload = json.dumps({
        "contents": [{"parts": [{"text": q}, {"inline_data": {"mime_type": mime, "data": b64}}]}],
        "generationConfig": {"response_mime_type": "application/json", "temperature": 0.1},
    }).encode("utf-8")
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        txt = data["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(txt)
    except Exception:
        return None


def evaluate_frame(img_path: Path, prompt_hint: str = "", min_score: float = 7.0, use_vision: bool = False) -> dict:
    local = local_image_metrics(img_path)
    final_score = local["localScore"]
    vision = None
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if use_vision and api_key and local["localScore"] >= 5.0:
        vision = gemini_vision_critique(img_path, prompt_hint, api_key)
        if vision and isinstance(vision.get("score"), (int, float)):
            final_score = round((local["localScore"] * 0.35) + (float(vision["score"]) * 0.65), 1)
            local["issues"].extend(vision.get("issues") or [])

    passed = final_score >= min_score and not any(i.startswith(("too_dark", "washed_out")) for i in local["issues"])
    return {
        "ok": True,
        "path": str(img_path),
        "pass": passed,
        "score": final_score,
        "metrics": local,
        "visionCritique": vision,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image", help="Path to PNG/JPG keyframe to audit")
    ap.add_argument("--prompt", default="")
    ap.add_argument("--min-score", type=float, default=7.0)
    ap.add_argument("--vision", action="store_true", help="Also invoke Gemini Flash Vision if GEMINI_API_KEY is set")
    args = ap.parse_args()
    res = evaluate_frame(Path(args.image), args.prompt, args.min_score, args.vision)
    print(json.dumps(res, indent=2))
    sys.exit(0 if res["pass"] else 2)


if __name__ == "__main__":
    main()
