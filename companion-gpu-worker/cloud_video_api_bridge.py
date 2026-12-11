#!/usr/bin/env python3
"""
MovieTime Studio — Hybrid Cloud Cinema Video API Bridge (Mix & Match Engine)
Takes a $0 locally rendered keyframe (e.g. RTX 3090 FLUX.1-dev) and animates it via:
  - fal_kling      (fal.ai -> Kling 2.1 Pro I2V)
  - fal_seedance   (fal.ai -> ByteDance Seedance 2.5 / 1.5 Pro I2V)
  - fal_veo        (fal.ai -> Google Veo 3.1 I2V)
  - kling_direct   (Direct Kling AI API with HS256 JWT auth)
  - seedance_direct(Direct BytePlus Ark / Volcengine Seedance 2.5 API)
  - runway         (Runway Gen-4 Turbo I2V API)
  - veo_gemini     (Google Gemini Veo 3.1 predictLongRunning API)
Downloads the generated MP4 cleanly to --out so Companion uploads MP4 + 4-Frame Filmstrip to R2!
"""
import argparse
import base64
import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

UA = "MovieTime-Cloud-Video-Bridge/2.5"


def http_json(url: str, headers: dict, body: dict | None = None, method: str = "GET", timeout: int = 60) -> dict:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    hdrs = {"User-Agent": UA, **headers}
    if data is not None and "Content-Type" not in hdrs:
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_file(url: str, dest: Path, headers: dict | None = None) -> Path:
    req = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=240) as resp, open(dest, "wb") as f:
        while True:
            chunk = resp.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)
    return dest


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def make_kling_jwt(access_key: str, secret_key: str) -> str:
    now = int(time.time())
    hdr = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    pay = b64url(json.dumps({"iss": access_key, "exp": now + 1800, "nbf": now - 5}, separators=(",", ":")).encode())
    sig = b64url(hmac.new(secret_key.encode("utf-8"), f"{hdr}.{pay}".encode("ascii"), hashlib.sha256).digest())
    return f"{hdr}.{pay}.{sig}"


def run_fal_i2v(api_key: str, model_slug: str, prompt: str, img_b64: str, duration: int, out_mp4: Path) -> Path:
    hdrs = {"Authorization": f"Key {api_key}", "Content-Type": "application/json"}
    data_uri = f"data:image/png;base64,{img_b64}"
    payload = {
        "prompt": prompt[:1800],
        "image_url": data_uri,
        "duration": "5" if duration <= 6 else "10",
    }
    sub = http_json(f"https://queue.fal.run/{model_slug.lstrip('/')}", hdrs, payload, method="POST", timeout=60)
    status_url = sub.get("status_url")
    resp_url = sub.get("response_url")
    if not status_url or not resp_url:
        video_url = (sub.get("video") or {}).get("url")
        if video_url:
            return download_file(video_url, out_mp4)
        raise RuntimeError(f"fal.ai unexpected response: {sub}")

    t0 = time.time()
    while time.time() - t0 < 480:
        st = http_json(status_url, hdrs, method="GET", timeout=30)
        state = str(st.get("status") or "").upper()
        if state == "COMPLETED":
            res = http_json(resp_url, hdrs, method="GET", timeout=30)
            vurl = (res.get("video") or {}).get("url") or res.get("video_url")
            if not vurl:
                raise RuntimeError(f"fal.ai completed without video URL: {res}")
            return download_file(vurl, out_mp4)
        if state in ("FAILED", "CANCELLED"):
            raise RuntimeError(f"fal.ai job {state}: {st}")
        time.sleep(5)
    raise RuntimeError("fal.ai video generation timed out after 8 minutes")


def run_kling_direct(access_key: str, secret_key: str, base_url: str, model_name: str, prompt: str, img_b64: str, duration: int, out_mp4: Path) -> Path:
    jwt = make_kling_jwt(access_key, secret_key)
    hdrs = {"Authorization": f"Bearer {jwt}", "Content-Type": "application/json"}
    base = (base_url or "https://api.klingai.com").rstrip("/")
    sub = http_json(
        f"{base}/v1/videos/image2video",
        hdrs,
        {
            "model_name": model_name or "kling-v2-1-master",
            "mode": "pro",
            "duration": "5" if duration <= 6 else "10",
            "image": img_b64,
            "prompt": prompt[:1800],
        },
        method="POST",
    )
    task_id = ((sub.get("data") or {}).get("task_id")) or sub.get("task_id")
    if not task_id:
        raise RuntimeError(f"Kling direct submit failed: {sub}")

    t0 = time.time()
    while time.time() - t0 < 480:
        st = http_json(f"{base}/v1/videos/image2video/{task_id}", hdrs, method="GET")
        d = st.get("data") or {}
        status = str(d.get("task_status") or "").lower()
        if status == "succeed":
            vids = (d.get("task_result") or {}).get("videos") or []
            if vids and vids[0].get("url"):
                return download_file(vids[0]["url"], out_mp4)
            raise RuntimeError(f"Kling succeeded without video URL: {st}")
        if status == "failed":
            raise RuntimeError(f"Kling failed: {d.get('task_status_msg') or st}")
        time.sleep(6)
    raise RuntimeError("Kling direct job timed out")


def run_seedance_direct(api_key: str, base_url: str, model_name: str, prompt: str, img_b64: str, duration: int, out_mp4: Path) -> Path:
    hdrs = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    base = (base_url or "https://ark.ap-southeast.bytepluses.com/api/v3").rstrip("/")
    sub = http_json(
        f"{base}/contents/generations/tasks",
        hdrs,
        {
            "model": model_name or "seedance-2-5-pro",
            "content": [
                {"type": "text", "text": f"{prompt[:1800]} --dur {5 if duration <= 6 else 10}"},
                {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{img_b64}"}},
            ],
        },
        method="POST",
    )
    tid = sub.get("id") or (sub.get("data") or {}).get("id")
    if not tid:
        raise RuntimeError(f"Seedance direct submit failed: {sub}")

    t0 = time.time()
    while time.time() - t0 < 480:
        st = http_json(f"{base}/contents/generations/tasks/{tid}", hdrs, method="GET")
        status = str(st.get("status") or "").lower()
        if status in ("succeeded", "completed"):
            vurl = (st.get("content") or {}).get("video_url") or st.get("video_url")
            if vurl:
                return download_file(vurl, out_mp4)
            raise RuntimeError(f"Seedance completed without video_url: {st}")
        if status in ("failed", "cancelled", "expired"):
            raise RuntimeError(f"Seedance task {status}: {st}")
        time.sleep(6)
    raise RuntimeError("Seedance direct job timed out")


def run_runway_i2v(api_key: str, base_url: str, model_name: str, prompt: str, img_b64: str, duration: int, out_mp4: Path) -> Path:
    hdrs = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-Runway-Version": "2024-11-06",
    }
    base = (base_url or "https://api.dev.runwayml.com/v1").rstrip("/")
    sub = http_json(
        f"{base}/image_to_video",
        hdrs,
        {
            "model": model_name or "gen4_turbo",
            "promptImage": f"data:image/png;base64,{img_b64}",
            "promptText": prompt[:950],
            "duration": 5 if duration <= 6 else 10,
            "ratio": "1280:720",
        },
        method="POST",
    )
    tid = sub.get("id")
    if not tid:
        raise RuntimeError(f"Runway submit failed: {sub}")

    t0 = time.time()
    while time.time() - t0 < 480:
        st = http_json(f"{base}/tasks/{tid}", hdrs, method="GET")
        status = str(st.get("status") or "").upper()
        if status == "SUCCEEDED":
            outs = st.get("output") or []
            if outs:
                return download_file(outs[0], out_mp4)
            raise RuntimeError(f"Runway succeeded without output URL: {st}")
        if status in ("FAILED", "CANCELLED"):
            raise RuntimeError(f"Runway task {status}: {st}")
        time.sleep(5)
    raise RuntimeError("Runway job timed out")


def run_veo_gemini(api_key: str, base_url: str, model_name: str, prompt: str, img_b64: str, duration: int, out_mp4: Path) -> Path:
    base = (base_url or "https://generativelanguage.googleapis.com/v1beta").rstrip("/")
    model = (model_name or "veo-3.1-generate-preview").strip()
    hdrs = {"x-goog-api-key": api_key, "Content-Type": "application/json"}
    sub = http_json(
        f"{base}/models/{model}:predictLongRunning",
        hdrs,
        {
            "instances": [
                {
                    "prompt": prompt[:1800],
                    "image": {"bytesBase64Encoded": img_b64, "mimeType": "image/png"},
                }
            ],
            "parameters": {
                "aspectRatio": "16:9",
                "durationSeconds": 6 if duration <= 6 else 8,
            },
        },
        method="POST",
    )
    op_name = sub.get("name")
    if not op_name:
        raise RuntimeError(f"Veo Gemini submit failed: {sub}")

    t0 = time.time()
    while time.time() - t0 < 480:
        st = http_json(f"{base}/{op_name.lstrip('/')}", hdrs, method="GET")
        if st.get("done"):
            if st.get("error"):
                raise RuntimeError(f"Veo Gemini failed: {st['error']}")
            resp = st.get("response") or {}
            samples = (
                (resp.get("generateVideoResponse") or {}).get("generatedSamples")
                or resp.get("generatedSamples")
                or []
            )
            if samples:
                vuri = (samples[0].get("video") or {}).get("uri")
                if vuri:
                    return download_file(vuri, out_mp4, headers={"x-goog-api-key": api_key})
            raise RuntimeError(f"Veo Gemini completed without video URI: {st}")
        time.sleep(6)
    raise RuntimeError("Veo Gemini job timed out")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--provider", required=True)
    ap.add_argument("--keyframe", required=True)
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default="")
    ap.add_argument("--base-url", default="")
    ap.add_argument("--duration", type=int, default=5)
    args = ap.parse_args()

    api_key = os.environ.get("BRIDGE_API_KEY", "").strip()
    api_secret = os.environ.get("BRIDGE_API_SECRET", "").strip()
    if not api_key:
        raise RuntimeError(f"No API key configured for {args.provider} — add it in Cloud Studio -> API Hub & Mix-Match!")

    img_b64 = base64.b64encode(Path(args.keyframe).read_bytes()).decode("ascii")
    out_mp4 = Path(args.out)
    prov = args.provider.strip().lower()

    if prov in ("fal_kling", "fal_seedance", "fal_veo", "fal_gateway"):
        default_slugs = {
            "fal_kling": "fal-ai/kling-video/v2.1/pro/image-to-video",
            "fal_seedance": "fal-ai/bytedance/seedance/v1/pro/image-to-video",
            "fal_veo": "fal-ai/veo3/image-to-video",
            "fal_gateway": "fal-ai/kling-video/v2.1/pro/image-to-video",
        }
        run_fal_i2v(api_key, args.model or default_slugs[prov], args.prompt, img_b64, args.duration, out_mp4)
    elif prov == "kling_direct":
        run_kling_direct(api_key, api_secret, args.base_url, args.model, args.prompt, img_b64, args.duration, out_mp4)
    elif prov == "seedance_direct":
        run_seedance_direct(api_key, args.base_url, args.model, args.prompt, img_b64, args.duration, out_mp4)
    elif prov == "veo_gemini":
        run_veo_gemini(api_key, args.base_url, args.model, args.prompt, img_b64, args.duration, out_mp4)
    elif prov == "runway":
        run_runway_i2v(api_key, args.base_url, args.model, args.prompt, img_b64, args.duration, out_mp4)
    else:
        raise RuntimeError(f"Unsupported cloud video provider: {prov}")

    print(json.dumps({"ok": True, "provider": prov, "out": str(out_mp4), "sizeBytes": out_mp4.stat().st_size}), flush=True)


if __name__ == "__main__":
    main()
