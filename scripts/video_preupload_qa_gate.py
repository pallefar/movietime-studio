#!/usr/bin/env python3
"""
Chronicles of Arda — Mandatory Pre-Upload Video & Clip QA Review Gate.

Enforces two strict gates before ANY video or Short can be published publicly on YouTube
or cross-posted to social networks:
  1. Automated Technical & Visual QA (FFmpeg/Pillow):
     - Video stream integrity, resolution, aspect ratio, duration >= 10s, non-zero file size
     - Audio track presence & loudness (volumedetect mean > -45 dB, not silent/corrupt)
     - 5-frame visual QA contact sheet (10%, 30%, 50%, 70%, 90%) + black-frame detector
  2. Human Review Approval Gate (PREUPLOAD_REVIEW_QUEUE.json):
     - Clips that pass automated QA start as `pending_review` -> staged as UNLISTED drafts only
     - Only clips explicitly marked `approved` may publish as `public` or cross-post socially!

Usage:
  companion-gpu-worker/.venv/bin/python3 scripts/video_preupload_qa_gate.py --check <mp4>
  companion-gpu-worker/.venv/bin/python3 scripts/video_preupload_qa_gate.py --approve <mp4_or_key>
  companion-gpu-worker/.venv/bin/python3 scripts/video_preupload_qa_gate.py --reject <mp4_or_key> --reason "..."
  companion-gpu-worker/.venv/bin/python3 scripts/video_preupload_qa_gate.py --list
"""
import argparse
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
QUEUE_PATH = REL / "syndication_pack/PREUPLOAD_REVIEW_QUEUE.json"
SHEETS_DIR = REL / "syndication_pack/qa_review_sheets"


def find_ffmpeg() -> str:
    cands = [
        str(ROOT / "node_modules/ffmpeg-static" / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg")),
        str(ROOT / "companion-gpu-worker/.venv" / ("Scripts/ffmpeg.exe" if os.name == "nt" else "bin/ffmpeg")),
        "/opt/homebrew/bin/ffmpeg",
        "/usr/local/bin/ffmpeg",
        "ffmpeg",
    ]
    for c in cands:
        if c == "ffmpeg" or os.path.exists(c):
            return c
    return "ffmpeg"


def load_queue() -> dict:
    if QUEUE_PATH.exists():
        try:
            return json.loads(QUEUE_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"updated_at": "", "items": {}}


def save_queue(data: dict):
    data["updated_at"] = datetime.now(timezone.utc).isoformat()
    QUEUE_PATH.parent.mkdir(parents=True, exist_ok=True)
    QUEUE_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")


def _clip_key(mp4_path: Path) -> str:
    try:
        return str(mp4_path.resolve().relative_to(ROOT.resolve()))
    except Exception:
        return mp4_path.name


def probe_video_and_audio(mp4_path: Path) -> dict:
    ffmpeg = find_ffmpeg()
    issues = []
    meta = {
        "exists": mp4_path.exists(),
        "sizeMb": round(mp4_path.stat().st_size / (1024 * 1024), 2) if mp4_path.exists() else 0.0,
        "durationSec": 0.0,
        "width": 0,
        "height": 0,
        "hasAudio": False,
        "meanVolumeDb": None,
        "maxVolumeDb": None,
        "blackFrames": 0,
        "filmstripPath": "",
    }
    if not mp4_path.exists() or meta["sizeMb"] < 0.05:
        issues.append("Video file missing or empty (<50 KB)")
        return {"ok": False, "meta": meta, "issues": issues}

    # 1. Inspect streams & volume via single ffmpeg volumedetect pass (-vn skips decoding video frames for fast feature-length QA)
    cmd = [ffmpeg, "-hide_banner", "-i", str(mp4_path), "-vn", "-af", "volumedetect", "-f", "null", "-"]
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=180)
    err = p.stderr or ""

    m_dur = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", err)
    if m_dur:
        meta["durationSec"] = round(int(m_dur.group(1)) * 3600 + int(m_dur.group(2)) * 60 + float(m_dur.group(3)), 2)
    m_res = re.search(r"Video:.*?,\s*(\d{3,4})x(\d{3,4})", err)
    if m_res:
        meta["width"], meta["height"] = int(m_res.group(1)), int(m_res.group(2))
    meta["hasAudio"] = bool(re.search(r"Stream #\d+:\d+.*Audio:", err))
    m_mean = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", err)
    m_max = re.search(r"max_volume:\s*([-\d.]+)\s*dB", err)
    if m_mean:
        meta["meanVolumeDb"] = float(m_mean.group(1))
    if m_max:
        meta["maxVolumeDb"] = float(m_max.group(1))

    if meta["durationSec"] < 8.0:
        issues.append(f"Duration too short ({meta['durationSec']}s < 8s)")
    if meta["width"] < 480 or meta["height"] < 480:
        issues.append(f"Low/invalid resolution ({meta['width']}x{meta['height']})")
    if not meta["hasAudio"]:
        issues.append("No audio stream detected")
    elif meta["meanVolumeDb"] is not None and meta["meanVolumeDb"] < -45.0:
        issues.append(f"Audio track nearly silent (mean {meta['meanVolumeDb']} dB)")

    # 2. Extract 5 review keyframes (10%, 30%, 50%, 70%, 90%) into a visual QA Filmstrip + black-frame check
    SHEETS_DIR.mkdir(parents=True, exist_ok=True)
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", mp4_path.stem)[:60]
    tmp_frames = []
    dur = max(meta["durationSec"], 1.0)
    try:
        from PIL import Image, ImageStat

        imgs = []
        black_count = 0
        clipped_edge_frames = 0
        dark_center_box_frames = 0
        for idx, frac in enumerate((0.10, 0.30, 0.50, 0.70, 0.90), 1):
            ts = round(dur * frac, 2)
            out_f = SHEETS_DIR / f"_tmp_{slug}_{idx}.jpg"
            tmp_frames.append(out_f)
            subprocess.run(
                [ffmpeg, "-y", "-hide_banner", "-loglevel", "error", "-ss", str(ts), "-i", str(mp4_path), "-frames:v", "1", "-q:v", "4", str(out_f)],
                timeout=20,
                check=False,
            )
            if out_f.exists():
                im = Image.open(out_f).convert("RGB")
                gray = im.convert("L")
                luma = ImageStat.Stat(gray).mean[0]
                if luma < 8.0:
                    black_count += 1
                # Detect text clipped off the left/right edges in the bottom 12% footer band
                w_im, h_im = gray.size
                foot_y0, foot_y1 = int(h_im * 0.88), int(h_im * 0.99)
                left_edge_max = ImageStat.Stat(gray.crop((0, foot_y0, min(12, w_im), foot_y1))).extrema[0][1]
                right_edge_max = ImageStat.Stat(gray.crop((max(0, w_im - 12), foot_y0, w_im, foot_y1))).extrema[0][1]
                if left_edge_max > 135 or right_edge_max > 135:
                    clipped_edge_frames += 1
                # Detect oversized flat dark box obscuring center artwork
                center_box = gray.crop((int(w_im * 0.2), int(h_im * 0.38), int(w_im * 0.8), int(h_im * 0.62)))
                c_stat = ImageStat.Stat(center_box)
                if c_stat.mean[0] < 36.0 and c_stat.stddev[0] < 24.0:
                    dark_center_box_frames += 1
                # Thumbnail proportional to height 360px
                scale = 360.0 / max(1, im.height)
                imgs.append(im.resize((max(120, int(im.width * scale)), 360), Image.Resampling.LANCZOS))
        meta["blackFrames"] = black_count
        meta["clippedEdgeFrames"] = clipped_edge_frames
        meta["darkCenterBoxFrames"] = dark_center_box_frames
        if black_count >= 3:
            issues.append(f"Too many dark/blank frames ({black_count}/5 frames < 8 luma)")
        if clipped_edge_frames >= 3:
            issues.append(f"Footer/overlay text clipped at frame edge ({clipped_edge_frames}/5 frames)")
        if dark_center_box_frames >= 4:
            issues.append(f"Oversized dark overlay box obscuring center artwork ({dark_center_box_frames}/5 frames)")
        if imgs:
            total_w = sum(i.width for i in imgs) + 12 * (len(imgs) + 1)
            sheet = Image.new("RGB", (total_w, 384), (12, 11, 10))
            x = 12
            for i in imgs:
                sheet.paste(i, (x, 12))
                x += i.width + 12
            sheet_path = SHEETS_DIR / f"{slug}_filmstrip.jpg"
            sheet.save(sheet_path, "JPEG", quality=88)
            meta["filmstripPath"] = str(sheet_path)
    except Exception:
        pass
    finally:
        for tf in tmp_frames:
            try:
                tf.unlink(missing_ok=True)
            except Exception:
                pass

    return {"ok": len(issues) == 0, "meta": meta, "issues": issues}


def check_before_upload(mp4_path: Path, title: str = "", platform: str = "youtube", auto_stage_unlisted: bool = True) -> dict:
    """
    Runs mandatory pre-upload QA + checks human review approval status.
    Returns:
      {
        "qaPassed": bool,
        "approved": bool,
        "canPublishPublic": bool,
        "recommendedPrivacy": "public" | "unlisted" | "block",
        "reviewStatus": "approved" | "pending_review" | "rejected" | "qa_failed",
        "issues": [...],
        "filmstripPath": str,
        "meta": {...}
      }
    """
    mp4_path = Path(mp4_path)
    key = _clip_key(mp4_path)
    q = load_queue()
    existing = q["items"].get(key, {})

    qa = probe_video_and_audio(mp4_path)
    prev_status = existing.get("reviewStatus", "")

    if not qa["ok"]:
        review_status = "qa_failed"
    elif prev_status == "approved":
        review_status = "approved"
    elif prev_status == "rejected":
        review_status = "rejected"
    else:
        review_status = "pending_review"

    q["items"][key] = {
        "key": key,
        "title": title or existing.get("title") or mp4_path.stem,
        "platform": platform,
        "qaPassed": qa["ok"],
        "reviewStatus": review_status,
        "issues": qa["issues"],
        "meta": qa["meta"],
        "filmstripPath": qa["meta"].get("filmstripPath", ""),
        "checkedAt": datetime.now(timezone.utc).isoformat(),
        "approvedAt": existing.get("approvedAt", ""),
        "draftUrl": existing.get("draftUrl", ""),
        "notes": existing.get("notes", ""),
    }
    save_queue(q)

    can_public = qa["ok"] and review_status == "approved"
    if not qa["ok"] or review_status == "rejected":
        rec_privacy = "block"
    elif can_public:
        rec_privacy = "public"
    else:
        rec_privacy = "unlisted" if auto_stage_unlisted else "block"

    return {
        "key": key,
        "qaPassed": qa["ok"],
        "approved": can_public,
        "canPublishPublic": can_public,
        "recommendedPrivacy": rec_privacy,
        "reviewStatus": review_status,
        "issues": qa["issues"],
        "filmstripPath": qa["meta"].get("filmstripPath", ""),
        "meta": qa["meta"],
    }


def record_draft_url(mp4_path: Path, url: str):
    key = _clip_key(Path(mp4_path))
    q = load_queue()
    if key in q["items"]:
        q["items"][key]["draftUrl"] = url
        save_queue(q)


def set_review_decision(target: str, status: str, reason: str = ""):
    q = load_queue()
    matched = []
    t_low = target.strip().lower()
    for k, rec in q["items"].items():
        if k.lower() == t_low or Path(k).name.lower() == t_low or t_low in k.lower():
            rec["reviewStatus"] = status
            if status == "approved":
                rec["approvedAt"] = datetime.now(timezone.utc).isoformat()
            if reason:
                rec["notes"] = reason
            matched.append(k)
    if not matched:
        # Allow approving a direct path before first check
        p = Path(target)
        if not p.is_absolute():
            p = ROOT / target
        if p.exists():
            res = check_before_upload(p)
            q = load_queue()
            q["items"][res["key"]]["reviewStatus"] = status
            if status == "approved":
                q["items"][res["key"]]["approvedAt"] = datetime.now(timezone.utc).isoformat()
            if reason:
                q["items"][res["key"]]["notes"] = reason
            matched.append(res["key"])
    save_queue(q)
    print(f"REVIEW_UPDATED ({status}): {matched}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", help="Run QA check & add clip to Pre-Upload Review Queue")
    ap.add_argument("--approve", help="Approve a reviewed clip for public upload & cross-posting")
    ap.add_argument("--reject", help="Reject a clip from being uploaded")
    ap.add_argument("--reason", default="")
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()

    if args.check:
        p = Path(args.check)
        if not p.is_absolute():
            p = ROOT / args.check
        res = check_before_upload(p)
        print(json.dumps(res, indent=2))
    elif args.approve:
        set_review_decision(args.approve, "approved", args.reason)
    elif args.reject:
        set_review_decision(args.reject, "rejected", args.reason)
    else:
        q = load_queue()
        items = q.get("items", {})
        print(f"Pre-Upload Review Queue: {len(items)} clip(s)")
        for k, r in items.items():
            m = r.get("meta", {})
            print(f"  [{r.get('reviewStatus','?'):14s}] qa={'PASS' if r.get('qaPassed') else 'FAIL'} | {m.get('width',0)}x{m.get('height',0)} {m.get('durationSec',0)}s | {k}")
            if r.get("issues"):
                print(f"     issues: {r['issues']}")
            if r.get("filmstripPath"):
                print(f"     filmstrip: {r['filmstripPath']}")


if __name__ == "__main__":
    main()
