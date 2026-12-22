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


def _detect_mime(path: Path) -> tuple[str, str]:
    head = path.read_bytes()[:32]
    if head[:4] == b"\x89PNG":
        return "image/png", ".png"
    if head[:3] == b"\xff\xd8\xff":
        return "image/jpeg", ".jpg"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp", ".webp"
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "audio/wav", ".wav"
    if head[:3] == b"ID3" or (len(head) >= 2 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0):
        return "audio/mpeg", ".mp3"
    if head[:4] == b"OggS":
        return "audio/ogg", ".ogg"
    if head[4:8] == b"ftyp":
        brand = head[8:12].decode("ascii", errors="ignore").lower()
        if brand.startswith("m4a"):
            return "audio/mp4", ".m4a"
        if brand.startswith("qt"):
            return "video/quicktime", ".mov"
        return "video/mp4", ".mp4"
    ext = path.suffix.lower()
    return {
        ".png": ("image/png", ".png"),
        ".jpg": ("image/jpeg", ".jpg"),
        ".jpeg": ("image/jpeg", ".jpg"),
        ".webp": ("image/webp", ".webp"),
        ".wav": ("audio/wav", ".wav"),
        ".mp3": ("audio/mpeg", ".mp3"),
    }.get(ext, ("application/octet-stream", ext or ".bin"))


def _vivix_upload(api_key: str, base_url: str, file_path: Path, kind: str) -> str:
    import uuid

    raw = file_path.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    cache_path = Path(__file__).resolve().parent.parent / "data" / ".vivix_upload_cache.json"
    cache = {}
    if cache_path.exists():
        try:
            cache = json.loads(cache_path.read_text(encoding="utf-8"))
        except Exception:
            cache = {}
    ck = f"{base_url}:{kind}:{sha}"
    if ck in cache and cache[ck].get("url"):
        return str(cache[ck]["url"])

    mime, ext = _detect_mime(file_path)
    endpoint = {"image": "/v1/files/images", "audio": "/v1/files/audios", "video": "/v1/files/videos"}[kind]
    boundary = f"----VivixBridge{uuid.uuid4().hex}"
    fname = f"{file_path.stem}{ext}"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{fname}"\r\n'
        f"Content-Type: {mime}\r\n\r\n"
    ).encode("utf-8") + raw + f"\r\n--{boundary}--\r\n".encode("utf-8")

    req = urllib.request.Request(
        f"{base_url}{endpoint}",
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "User-Agent": UA,
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        res = json.loads(resp.read().decode("utf-8"))
    if res.get("code") != 0 or not (res.get("data") or {}).get("url"):
        raise RuntimeError(f"Vivix {endpoint} upload failed: {res}")
    url = str(res["data"]["url"])
    try:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache[ck] = {"url": url, "fileId": res["data"].get("file_id"), "uploadedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
        cache_path.write_text(json.dumps(cache, indent=2), encoding="utf-8")
    except Exception:
        pass
    return url


def run_vivix_direct(
    api_key: str,
    base_url: str,
    model_name: str,
    prompt: str,
    keyframe_path: Path,
    duration: int,
    out_mp4: Path,
    last_image_path: Path | None = None,
    ref_image_paths: list[Path] | None = None,
    ref_audio_paths: list[Path] | None = None,
    ref_video_paths: list[Path] | None = None,
    loop_mode: bool = False,
    resolution: str = "1080p",
    aspect_ratio: str = "16:9",
    pe_mode: str = "enhanced",
    seed: int | None = None,
) -> Path:
    base = (base_url or "https://api.vivix.ai").rstrip("/")
    hdrs = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    dur = max(5, min(15, int(duration)))

    job: dict = {
        "prompt": prompt[:1900],
        "duration": dur,
        "aspect_ratio": aspect_ratio or "16:9",
        "resolution": resolution or "1080p",
        "output_format": "mp4",
    }

    # Vivix rule (20004): never combine first_frame_image/last_frame_image with ref_*
    if ref_image_paths or ref_audio_paths or ref_video_paths:
        if ref_image_paths:
            job["ref_images"] = [{"url": _vivix_upload(api_key, base, p, "image")} for p in ref_image_paths[:8]]
        if ref_audio_paths:
            job["ref_audios"] = [{"url": _vivix_upload(api_key, base, p, "audio")} for p in ref_audio_paths[:4]]
        if ref_video_paths:
            job["ref_videos"] = [{"url": _vivix_upload(api_key, base, p, "video")} for p in ref_video_paths[:4]]
    else:
        first_url = _vivix_upload(api_key, base, keyframe_path, "image")
        job["first_frame_image"] = first_url
        if loop_mode:
            job["last_frame_image"] = first_url
        elif last_image_path and last_image_path.exists():
            job["last_frame_image"] = _vivix_upload(api_key, base, last_image_path, "image")

    payload: dict = {
        "model": (model_name or "vivix-w1.2").strip(),
        "pe_mode": pe_mode or "enhanced",
        "jobs": [job],
    }
    if seed is not None:
        payload["seed"] = max(0, min(2147483647, int(seed)))

    sub = http_json(f"{base}/v1/videos/jobs", hdrs, payload, method="POST", timeout=60)
    if sub.get("code") != 0:
        raise RuntimeError(f"Vivix W1.2 submit failed: {sub}")
    results = (sub.get("data") or {}).get("results") or []
    job_id = results[0].get("job_id") if results else None
    if not job_id:
        raise RuntimeError(f"Vivix W1.2 returned no job_id: {sub}")

    t0 = time.time()
    while time.time() - t0 < 600:
        time.sleep(4)
        st = http_json(f"{base}/v1/videos/jobs/{job_id}", hdrs, method="GET", timeout=30)
        d = st.get("data") or {}
        status = str(d.get("status") or "").lower()
        if status == "succeeded" and d.get("video_url"):
            return download_file(d["video_url"], out_mp4)
        if status == "failed":
            raise RuntimeError(f"Vivix W1.2 job {job_id} failed: {d.get('error') or st}")
    raise RuntimeError(f"Vivix W1.2 job {job_id} timed out")


def run_vivix_a1(
    api_key: str,
    base_url: str,
    prompt: str,
    keyframe_path: Path,
    audio_path: Path,
    out_mp4: Path,
    aspect_ratio: str = "16:9",
) -> Path:
    import subprocess

    base = (base_url or "https://api.vivix.ai").rstrip("/")
    hdrs = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    frame_url = _vivix_upload(api_key, base, keyframe_path, "image")
    audio_url = _vivix_upload(api_key, base, audio_path, "audio")
    sub = http_json(
        f"{base}/v1/videos/generations",
        hdrs,
        {
            "model": "vivix-a1",
            "prompt": prompt[:1800],
            "first_frame_image": frame_url,
            "audio": audio_url,
            "resolution": "720p",
            "video_ratio": aspect_ratio or "16:9",
        },
        method="POST",
        timeout=60,
    )
    d = sub.get("data") or {}
    if sub.get("code") != 0 or d.get("error_code", 0) != 0 or not d.get("video_id"):
        raise RuntimeError(f"Vivix A1 submit failed: {sub}")
    vid_id = d["video_id"]

    t0 = time.time()
    while time.time() - t0 < 600:
        time.sleep(4.5)
        st = http_json(f"{base}/v1/videos/generations/{vid_id}", hdrs, method="GET", timeout=30)
        items = (st.get("data") or {}).get("items") or []
        if not items:
            continue
        it = items[0]
        status = str(it.get("status") or "").lower()
        if status == "succeeded" and it.get("playback_url"):
            purl = str(it["playback_url"])
            if ".m3u8" in purl:
                subprocess.run(
                    ["ffmpeg", "-y", "-i", purl, "-c", "copy", "-bsf:a", "aac_adtstoasc", "-movflags", "+faststart", str(out_mp4)],
                    check=True,
                )
                return out_mp4
            return download_file(purl, out_mp4)
        if status in ("failed", "timeout"):
            raise RuntimeError(f"Vivix A1 {vid_id} {status}: {it.get('watch_error') or it}")
    raise RuntimeError(f"Vivix A1 {vid_id} timed out")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--provider", required=True)
    ap.add_argument("--keyframe", required=True)
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default="")
    ap.add_argument("--base-url", default="")
    ap.add_argument("--duration", type=int, default=5)
    ap.add_argument("--last-image", default="", help="Optional closing frame for Vivix W1.2 first+last interpolation")
    ap.add_argument("--ref-images", default="", help="Comma-separated reference image paths for Vivix W1.2 multimodal_refs mode")
    ap.add_argument("--ref-audios", default="", help="Comma-separated reference audio paths (<=15s each) for Vivix W1.2")
    ap.add_argument("--ref-videos", default="", help="Comma-separated reference video paths (<=15s each) for Vivix W1.2")
    ap.add_argument("--loop", action="store_true", help="Pin first_frame_image === last_frame_image for seamless infinite loop")
    ap.add_argument("--audio", default="", help="Driving WAV/MP3 path for Vivix A1 lip-sync avatar mode")
    ap.add_argument("--resolution", default="1080p", help="720p | 1080p | 1440p (Vivix W1.2)")
    ap.add_argument("--aspect-ratio", default="16:9", help="16:9 | 9:16 | 1:1 | 4:3 | 3:4")
    ap.add_argument("--pe-mode", default="enhanced", help="standard | enhanced (Vivix W1.2)")
    ap.add_argument("--seed", type=int, default=None)
    args = ap.parse_args()

    api_key = os.environ.get("BRIDGE_API_KEY", "").strip() or os.environ.get("VIVIX_API_KEY", "").strip()
    api_secret = os.environ.get("BRIDGE_API_SECRET", "").strip()
    if not api_key:
        raise RuntimeError(f"No API key configured for {args.provider} — add it in Cloud Studio -> API Hub & Mix-Match!")

    kf_path = Path(args.keyframe)
    img_b64 = base64.b64encode(kf_path.read_bytes()).decode("ascii")
    out_mp4 = Path(args.out)
    prov = args.provider.strip().lower()

    if prov in ("vivix_direct", "vivix_w1", "vivix"):
        refs = [Path(p.strip()) for p in args.ref_images.split(",") if p.strip() and Path(p.strip()).exists()]
        ref_auds = [Path(p.strip()) for p in args.ref_audios.split(",") if p.strip() and Path(p.strip()).exists()]
        ref_vids = [Path(p.strip()) for p in args.ref_videos.split(",") if p.strip() and Path(p.strip()).exists()]
        last_img = Path(args.last_image) if args.last_image and Path(args.last_image).exists() else None
        run_vivix_direct(
            api_key,
            args.base_url,
            args.model,
            args.prompt,
            kf_path,
            args.duration,
            out_mp4,
            last_image_path=last_img,
            ref_image_paths=refs or None,
            ref_audio_paths=ref_auds or None,
            ref_video_paths=ref_vids or None,
            loop_mode=bool(args.loop),
            resolution=args.resolution,
            aspect_ratio=args.aspect_ratio,
            pe_mode=args.pe_mode,
            seed=args.seed,
        )
    elif prov == "vivix_a1":
        if not args.audio or not Path(args.audio).exists():
            raise RuntimeError("vivix_a1 requires --audio <path_to_wav_or_mp3>")
        run_vivix_a1(api_key, args.base_url, args.prompt, kf_path, Path(args.audio), out_mp4, aspect_ratio=args.aspect_ratio)
    elif prov in ("fal_kling", "fal_seedance", "fal_veo", "fal_gateway"):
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
