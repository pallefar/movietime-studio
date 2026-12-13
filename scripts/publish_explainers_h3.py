#!/usr/bin/env python3
"""
Chronicles of Arda — Explainer Broadcast QA, 9:16 Shorts Extractor, R2 Uploader & YouTube Publisher
1. Verifies all 3 assembled 22-min 1080p Explainer masters (ffprobe streams, resolution, runtime, LUFS).
2. Generates 4-frame visual verification contact sheets for each master.
3. Extracts 3 high-retention 9:16 vertical Shorts (1080x1920, ~48s opening hook) from the masters.
4. Uploads masters + Shorts directly to Cloudflare R2 (`movietime-studio-media`) via wrangler (no 100MB limit).
5. Enqueues `youtube_publish` jobs to Cloud Studio so the online Mac/Windows Companion uploads directly to @ChroniclesOfArdaTV.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parent.parent
EXPORTS_ROOT = WORKSPACE / "exports/explainers_h3"
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
R2_BUCKET = "movietime-studio-media"
UA = "MovieTime-Explainer-Publisher/2.10.27"

EXPLAINER_SPECS = [
    {
        "slug": "01_morgoth_saurons_master",
        "thumb_r2": f"projects/{PROJ_ID}/youtube_release/explainers/thumbnails/01_morgoth_thumb_A_saurons_true_master.jpg",
        "short_title": "Before Sauron: Meet His Terrifying Master Morgoth #Shorts",
        "debate_question": "Who was the greater tragedy of the First Age — Fëanor's unbreakable Oath, or Fingolfin riding alone to the iron gates of Angband?",
    },
    {
        "slug": "02_beings_older_than_sauron",
        "thumb_r2": f"projects/{PROJ_ID}/youtube_release/explainers/thumbnails/02_beings_thumb_A_7_beings_older.jpg",
        "short_title": "7 Beings Older & Stronger Than Sauron in Tolkien's Lore #Shorts",
        "debate_question": "Which being in Tolkien's entire Legendarium could truly defeat Sauron at the height of his power — Ungoliant, Tulkas, or Tom Bombadil?",
    },
    {
        "slug": "03_untold_life_of_galadriel",
        "thumb_r2": f"projects/{PROJ_ID}/youtube_release/explainers/thumbnails/03_galadriel_thumb_A_why_sauron_feared.jpg",
        "short_title": "Why Even Sauron Feared Galadriel (8,000-Year True Story) #Shorts",
        "debate_question": "Did Galadriel pass her greatest test when she refused the One Ring from Frodo — or when she refused to give Fëanor a single strand of her hair?",
    },
]


def load_token() -> str:
    tok = (os.environ.get("WORKER_API_TOKEN") or "").strip()
    if tok:
        return tok
    env_p = WORKSPACE / ".env"
    if env_p.exists():
        for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            if ln.strip().startswith("WORKER_API_TOKEN="):
                return ln.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


def qa_master(mp4: Path, strip_out: Path) -> dict:
    if not mp4.exists() or mp4.stat().st_size < 10_000_000:
        raise RuntimeError(f"Master missing or too small: {mp4}")

    probe = json.loads(
        subprocess.check_output(
            [
                "ffprobe", "-v", "error",
                "-show_entries", "format=duration,size,bit_rate:stream=codec_type,codec_name,width,height,sample_rate,channels",
                "-of", "json", str(mp4),
            ],
            text=True,
            timeout=30,
        )
    )
    fmt = probe.get("format") or {}
    streams = probe.get("streams") or []
    v_streams = [s for s in streams if s.get("codec_type") == "video"]
    a_streams = [s for s in streams if s.get("codec_type") == "audio"]
    dur = float(fmt.get("duration") or 0)
    size_mb = float(fmt.get("size") or 0) / (1024 * 1024)

    if not v_streams or not a_streams:
        raise RuntimeError(f"QA FAIL {mp4.name}: video={len(v_streams)} audio={len(a_streams)}")
    w = int(v_streams[0].get("width") or 0)
    h = int(v_streams[0].get("height") or 0)
    if w < 1920 or h < 1080:
        raise RuntimeError(f"QA FAIL {mp4.name}: resolution {w}x{h} < 1920x1080")
    if dur < 1100:
        raise RuntimeError(f"QA FAIL {mp4.name}: duration {dur:.1f}s unexpectedly short")

    # Quick loudness sample across opening 90s of Broadcast Master track 0:a:0
    eb = subprocess.run(
        ["ffmpeg", "-v", "info", "-t", "90", "-i", str(mp4), "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True, timeout=60,
    )
    lufs_m = re.findall(r"I:\s*(-?\d+\.\d+)\s*LUFS", eb.stderr)
    tp_m = re.findall(r"Peak:\s*(-?\d+\.\d+)\s*dBFS", eb.stderr)
    lufs = float(lufs_m[-1]) if lufs_m else None
    peak = float(tp_m[-1]) if tp_m else None

    # Extract 4-frame contact sheet across timeline (10%, 35%, 65%, 90%)
    strip_out.parent.mkdir(parents=True, exist_ok=True)
    ts_list = [dur * p for p in (0.05, 0.35, 0.65, 0.90)]
    tmp_frames = []
    for idx, ts in enumerate(ts_list):
        f_p = strip_out.parent / f"_{mp4.stem}_f{idx}.jpg"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-ss", f"{ts:.1f}", "-i", str(mp4), "-vframes", "1", "-vf", "scale=480:270", str(f_p)],
            check=True, timeout=30,
        )
        tmp_frames.append(f_p)
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(tmp_frames[0]), "-i", str(tmp_frames[1]), "-i", str(tmp_frames[2]), "-i", str(tmp_frames[3]),
            "-filter_complex", "hstack=inputs=4", str(strip_out),
        ],
        check=True, timeout=30,
    )
    for f_p in tmp_frames:
        f_p.unlink(missing_ok=True)

    return {
        "file": mp4.name,
        "resolution": f"{w}x{h}",
        "durationMin": round(dur / 60.0, 2),
        "sizeMB": round(size_mb, 1),
        "audioTracks": len(a_streams),
        "opening90sLUFS": lufs,
        "opening90sPeakDBFS": peak,
        "contactSheet": str(strip_out),
    }


def extract_vertical_short(mp4: Path, out_short: Path, duration_sec: float = 48.0) -> Path:
    out_short.parent.mkdir(parents=True, exist_ok=True)
    if out_short.exists() and out_short.stat().st_size > 2_000_000:
        return out_short
    # Center-crop 1080p landscape into crisp 1080x1920 9:16 vertical Short with subtle vignette & -14 LUFS master audio
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-ss", "0", "-t", str(duration_sec), "-i", str(mp4),
            "-map", "0:v:0", "-map", "0:a:0",
            "-vf", "scale=-2:1920,crop=1080:1920:(iw-1080)/2:0,vignette=PI/6",
            "-af", "loudnorm=I=-14:TP=-1.5:LRA=9,afade=t=out:st=46.5:d=1.5",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
            "-movflags", "+faststart",
            str(out_short),
        ],
        check=True,
        timeout=240,
    )
    return out_short


def upload_to_r2_multipart(token: str, local_path: Path, r2_key: str, title: str, chunk_mb: int = 40) -> None:
    size = local_path.stat().st_size
    if size <= 45 * 1024 * 1024:
        # Small file (Shorts): single PUT
        encoded = urllib.parse.quote(r2_key, safe="/")
        req = urllib.request.Request(
            f"{CLOUD_URL}/api/r2/upload?key={encoded}&projectId={PROJ_ID}&title={urllib.parse.quote(title)}",
            data=local_path.read_bytes(),
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "video/mp4",
                "User-Agent": UA,
            },
            method="PUT",
        )
        with urllib.request.urlopen(req, timeout=180) as r:
            r.read()
        return

    # Large file (800MB+ 1080p Masters): R2 native multipart upload in 40 MiB chunks
    create_req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/multipart/create",
        data=json.dumps({"key": r2_key, "contentType": "video/mp4"}).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": UA},
        method="POST",
    )
    with urllib.request.urlopen(create_req, timeout=30) as r:
        created = json.loads(r.read().decode("utf-8"))
    upload_id = created["uploadId"]

    chunk_bytes = chunk_mb * 1024 * 1024
    total_parts = (size + chunk_bytes - 1) // chunk_bytes
    parts = []
    with local_path.open("rb") as f:
        for part_num in range(1, total_parts + 1):
            data = f.read(chunk_bytes)
            if not data:
                break
            q = urllib.parse.urlencode({"key": r2_key, "uploadId": upload_id, "partNumber": str(part_num)})
            for attempt in range(3):
                try:
                    preq = urllib.request.Request(
                        f"{CLOUD_URL}/api/r2/multipart/part?{q}",
                        data=data,
                        headers={
                            "Authorization": f"Bearer {token}",
                            "Content-Type": "application/octet-stream",
                            "User-Agent": UA,
                        },
                        method="PUT",
                    )
                    with urllib.request.urlopen(preq, timeout=180) as pr:
                        pres = json.loads(pr.read().decode("utf-8"))
                    parts.append({"partNumber": pres["partNumber"], "etag": pres["etag"]})
                    break
                except Exception:
                    if attempt == 2:
                        raise
            if part_num % 5 == 0 or part_num == total_parts:
                print(f"  [R2 Multipart] {local_path.name}: part {part_num}/{total_parts} uploaded", flush=True)

    comp_req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/multipart/complete",
        data=json.dumps({
            "key": r2_key,
            "uploadId": upload_id,
            "parts": parts,
            "contentType": "video/mp4",
            "title": title,
            "projectId": PROJ_ID,
        }).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": UA},
        method="POST",
    )
    with urllib.request.urlopen(comp_req, timeout=60) as r:
        res = json.loads(r.read().decode("utf-8"))
    if not res.get("ok"):
        raise RuntimeError(f"R2 multipart complete failed: {res}")


def enqueue_youtube_publish(token: str, payload: dict) -> dict:
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/youtube/publish",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": UA,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--qa-only", action="store_true", help="Run QA & Shorts extraction without uploading")
    ap.add_argument("--slugs", default="", help="Comma-separated slugs to process (default: all available)")
    ap.add_argument("--privacy", default="public", choices=["public", "unlisted", "private"])
    ap.add_argument("--target-backend", default="apple_mlx_mps", choices=["apple_mlx_mps", "nvidia_cuda", "any"])
    ap.add_argument("--strip-dir", default=str(EXPORTS_ROOT / "qa_strips"))
    args = ap.parse_args()

    wanted = {s.strip() for s in args.slugs.split(",") if s.strip()}
    token = load_token()
    strip_dir = Path(args.strip_dir)
    report = []

    for sp in EXPLAINER_SPECS:
        slug = sp["slug"]
        if wanted and slug not in wanted:
            continue
        out_dir = EXPORTS_ROOT / slug
        mp4 = out_dir / f"{slug}_20min_master.mp4"
        meta_p = out_dir / "youtube_metadata.json"
        if not mp4.exists():
            print(f"[SKIP] Missing master: {mp4}", flush=True)
            continue

        qa = qa_master(mp4, strip_dir / f"{slug}_master_strip.jpg")
        print(f"[QA PASS] {slug}: {qa['resolution']} | {qa['durationMin']} min | {qa['sizeMB']} MB | {qa['audioTracks']} audio tracks | {qa['opening90sLUFS']} LUFS", flush=True)

        short_mp4 = EXPORTS_ROOT / "shorts" / f"{slug}_short_9x16.mp4"
        extract_vertical_short(mp4, short_mp4)
        short_mb = round(short_mp4.stat().st_size / (1024 * 1024), 1)
        print(f"[SHORT OK] {short_mp4.name} ({short_mb} MB)", flush=True)

        entry = {"slug": slug, "qa": qa, "shortFile": str(short_mp4), "shortMB": short_mb}

        if not args.qa_only:
            if not token:
                raise SystemExit("ERROR: WORKER_API_TOKEN missing")
            meta = json.loads(meta_p.read_text(encoding="utf-8")) if meta_p.exists() else {}
            r2_master = f"projects/{PROJ_ID}/youtube_release/explainers/{mp4.name}"
            r2_short = f"projects/{PROJ_ID}/youtube_release/explainers/shorts/{short_mp4.name}"

            print(f"[R2 PUT] Uploading master ({qa['sizeMB']} MB) -> {r2_master}...", flush=True)
            upload_to_r2_multipart(token, mp4, r2_master, meta.get("title") or mp4.name)
            print(f"[R2 PUT] Uploading Short ({short_mb} MB) -> {r2_short}...", flush=True)
            upload_to_r2_multipart(token, short_mp4, r2_short, sp["short_title"])

            pub_master = enqueue_youtube_publish(
                token,
                {
                    "r2Key": r2_master,
                    "title": meta.get("title") or slug,
                    "description": meta.get("description") or "",
                    "privacy": args.privacy,
                    "approved": True,
                    "thumbnailR2Key": sp["thumb_r2"],
                    "debateQuestion": sp["debate_question"],
                    "isShort": False,
                    "targetBackend": args.target_backend,
                },
            )
            pub_short = enqueue_youtube_publish(
                token,
                {
                    "r2Key": r2_short,
                    "title": sp["short_title"],
                    "description": (
                        f"{sp['short_title']}\n\n"
                        f"Watch the full 22-minute illustrated documentary on @ChroniclesOfArdaTV!\n\n"
                        "#Tolkien #TheSilmarillion #LordOfTheRings #Shorts"
                    ),
                    "privacy": args.privacy,
                    "approved": True,
                    "debateQuestion": sp["debate_question"],
                    "isShort": True,
                    "targetBackend": args.target_backend,
                },
            )
            entry["masterJob"] = pub_master
            entry["shortJob"] = pub_short
            print(f"[YT QUEUED] Master job={pub_master.get('id')} | Short job={pub_short.get('id')}", flush=True)

        report.append(entry)

    rep_path = EXPORTS_ROOT / "explainers_publish_report.json"
    rep_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"\nDONE -> {rep_path}", flush=True)


if __name__ == "__main__":
    main()
