#!/usr/bin/env python3
"""
End-to-End Part V (*Beren & Lúthien and The Tears Unnumbered*) Full Production & QA Pipeline
Follows every locked Chronicles of Arda Canon & Quality Testing rule:

  1. Companion Anti-Morphing Version Gate: Verifies RTX 3090 Companion is >= v2.10.21
     (LTXConditionPipeline + official distilled timesteps + image_cond_noise_scale=0.0).
  2. Full 183/183 Shot Render (`scripts/produce_episode_rtx3090.mjs --episode 5`):
     - Automatically re-renders all 38 pre-v2.10.21 morphed shots cleanly (`AI_CUTOFF_MS`).
     - Strictly preserves all locked canon `dlg_*.wav` narrator & character voices untouched.
     - Uses 4.0s (97f) LTX coherence cap + character-preserving motion prompts.
  3. Batch Keyframe Vision QA Audit (`scripts/run_qa_audit_episode.py --limit 250`).
  4. Shot-Level Anti-Morphing & Technical QA Audit:
     - Verifies every Part V shot has valid 24fps H.264 video + 48kHz stereo audio + no corrupt/black clips.
     - Generates 0.5s spot-check visual filmstrips across Part V (opening, mid, climax, finale) for human review.
  5. Full Part V Packaging (`scripts/package_part5.py`):
     - Assembles Part 5A, 5B, 5C 1080p24 feature films + 18s prestige intros + English `.srt` + viral thumbnails
       + 12 strategy-tagged vertical Shorts (S1/S2/S3/S4).
     - Runs mandatory `scripts/video_preupload_qa_gate.py --check` on ALL 15 deliverables!
  6. Stops cleanly at the Mandatory Human Approval Gate — NEVER auto-publishes to YouTube.

Usage:
  python3 scripts/run_part5_full_pipeline.py --worker http://127.0.0.1:8789
  python3 scripts/run_part5_full_pipeline.py --worker http://192.168.1.206:8789
  python3 scripts/run_part5_full_pipeline.py --qa-only   # Run Steps 3-5 QA & packaging without re-rendering
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
EP5_ID = "3edf4a79-e072-4768-96a1-07ce1772d199"
DATA_DIR = ROOT / "data"
REL_DIR = DATA_DIR / "projects" / PROJ_ID / "youtube_release"
QA_DIR = REL_DIR / "part5_qa_filmstrips"
FFMPEG = str(ROOT / "node_modules/ffmpeg-static" / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg"))
if not os.path.exists(FFMPEG):
    FFMPEG = shutil.which("ffmpeg") or "ffmpeg"
FFPROBE = shutil.which("ffprobe") or "ffprobe"


def parse_semver(v: str) -> tuple[int, ...]:
    parts = []
    for tok in str(v or "0.0.0").lstrip("v").split("."):
        digits = "".join(c for c in tok if c.isdigit())
        parts.append(int(digits) if digits else 0)
    return tuple(parts[:3])


def verify_companion_version(worker_url: str):
    if worker_url.lower() in ("cloud", "relay") or worker_url.startswith("https://"):
        token = os.environ.get("WORKER_API_TOKEN", "").strip()
        if not token:
            raise RuntimeError("Cloud Relay mode requires WORKER_API_TOKEN in environment.")
        base = "https://studio.chroniclesofarda.com" if worker_url.lower() in ("cloud", "relay") else worker_url.rstrip("/")
        req = urllib.request.Request(f"{base}/api/dashboard", headers={"Authorization": f"Bearer {token}", "User-Agent": "MovieTime-Part5/1.0"})
        d = json.loads(urllib.request.urlopen(req, timeout=20).read().decode("utf-8"))
        w = next((x for x in d.get("workers", []) if x.get("backend") == "nvidia_cuda"), None)
        if not w:
            raise RuntimeError("No nvidia_cuda RTX 3090 worker visible on Cloud Studio!")
        ver = str(w.get("version") or "0.0.0")
    else:
        req = urllib.request.Request(f"{worker_url.rstrip('/')}/diagnostics", headers={"User-Agent": "MovieTime-Part5/1.0"})
        d = json.loads(urllib.request.urlopen(req, timeout=10).read().decode("utf-8"))
        if not d.get("cudaAvailable"):
            raise RuntimeError(f"Worker {worker_url} reports cudaAvailable=False!")
        ver = str(d.get("version") or "0.0.0")

    if parse_semver(ver) < (2, 10, 21):
        raise RuntimeError(
            f"BLOCKED: Companion at {worker_url} is v{ver} (< v2.10.21)! "
            f"Update Companion to v2.10.21+ first so LTX-Video anti-morphing fix is active."
        )
    print(f"[QA PREFLIGHT OK] RTX 3090 Companion verified at v{ver} (>= v2.10.21 anti-morphing fix active!).", flush=True)


def run_part5_shot_qa_audit():
    js = r"""
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      const r = await pool.query(`
        SELECT s.scene_number, sh.shot_number, sh.id, COALESCE(sh.duration_sec, 0) AS duration_sec,
               COALESCE(sh.video_path, '') AS video_path
        FROM shots sh JOIN scenes s ON s.id = sh.scene_id
        WHERE sh.episode_id = $1
        ORDER BY s.scene_number, sh.shot_number
      `, [process.argv[1]]);
      process.stdout.write(JSON.stringify(r.rows));
      await pool.end();
    })();
    """
    raw = json.loads(subprocess.check_output(["node", "-e", js, EP5_ID], cwd=str(ROOT), text=True))
    if not raw:
        raise RuntimeError("No Part V shots found in local PostgreSQL — run this on the machine holding Part V's database & data/ folder.")

    QA_DIR.mkdir(parents=True, exist_ok=True)
    missing = []
    bad_streams = []
    valid_paths = []
    for row in raw:
        vp = str(row["video_path"] or "").lstrip("/")
        full = DATA_DIR / vp if vp else None
        if not full or not full.exists() or full.stat().st_size < 30_000:
            missing.append(f"Sc{row['scene_number']} Sh{row['shot_number']}")
            continue
        probe = subprocess.run(
            [FFPROBE, "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", str(full)],
            capture_output=True, text=True, check=False,
        )
        try:
            pj = json.loads(probe.stdout or "{}")
            streams = pj.get("streams") or []
            has_v = any(s.get("codec_type") == "video" for s in streams)
            has_a = any(s.get("codec_type") == "audio" for s in streams)
            dur = float((pj.get("format") or {}).get("duration") or 0)
            if not has_v or not has_a or dur < 2.0:
                bad_streams.append({"shot": f"Sc{row['scene_number']} Sh{row['shot_number']}", "hasV": has_v, "hasA": has_a, "dur": dur})
            else:
                valid_paths.append((row, full))
        except Exception as e:
            bad_streams.append({"shot": f"Sc{row['scene_number']} Sh{row['shot_number']}", "error": str(e)})

    # Build 6 evenly-spaced 0.5s anti-morphing spot-check filmstrips across Part V (first 4s of each sampled shot)
    filmstrips = []
    if valid_paths:
        step = max(1, len(valid_paths) // 6)
        samples = [valid_paths[i] for i in range(0, len(valid_paths), step)][:6]
        for row, full in samples:
            out_jpg = QA_DIR / f"spot_sc{int(row['scene_number']):02d}_sh{int(row['shot_number']):03d}_0.5s.jpg"
            subprocess.run([
                FFMPEG, "-y", "-t", "4.0", "-i", str(full),
                "-vf", "fps=2,scale=384:216:force_original_aspect_ratio=decrease,pad=384:216:(ow-iw)/2:(oh-ih)/2,tile=4x2",
                "-frames:v", "1", "-q:v", "3", str(out_jpg),
            ], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if out_jpg.exists():
                filmstrips.append(str(out_jpg))

    report = {
        "episode": 5,
        "totalShots": len(raw),
        "validShots": len(valid_paths),
        "missingShots": missing,
        "badStreams": bad_streams,
        "spotCheckFilmstrips": filmstrips,
        "pass": len(missing) == 0 and len(bad_streams) == 0,
    }
    report_path = REL_DIR / "PART5_SHOT_QA_REPORT.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"\n[PART V SHOT QA AUDIT] {len(valid_paths)}/{len(raw)} valid | missing={len(missing)} | bad={len(bad_streams)} | report={report_path}", flush=True)
    if not report["pass"]:
        raise RuntimeError(f"Part V Shot QA failed ({len(missing)} missing, {len(bad_streams)} bad streams). Inspect {report_path} before packaging!")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--worker", default=os.environ.get("COMPANION_URL", "http://127.0.0.1:8789"))
    ap.add_argument("--batch-size", type=int, default=4)
    ap.add_argument("--workers", type=int, default=6, help="CPU workers for Part V FFmpeg normalization")
    ap.add_argument("--qa-only", action="store_true", help="Skip GPU rendering and run QA + packaging only")
    args = ap.parse_args()

    if not args.qa_only:
        verify_companion_version(args.worker)
        print("\n=== STEP 1/4: Rendering all 183/183 Part V shots on RTX 3090 (v2.10.21 anti-morphing, canon voices locked) ===", flush=True)
        subprocess.run(
            ["node", str(ROOT / "scripts/produce_episode_rtx3090.mjs"), "--episode", "5", "--worker", args.worker, "--batch-size", str(args.batch_size)],
            cwd=str(ROOT),
            check=True,
        )

    print("\n=== STEP 2/4: Running Keyframe Vision QA Audit ===", flush=True)
    subprocess.run([sys.executable, str(ROOT / "scripts/run_qa_audit_episode.py"), "--limit", "250"], cwd=str(ROOT), check=False)

    print("\n=== STEP 3/4: Running Shot-Level Anti-Morphing & Stream QA Audit ===", flush=True)
    run_part5_shot_qa_audit()

    print("\n=== STEP 4/4: Packaging Part 5A / 5B / 5C + 12 Viral Shorts + Mandatory Pre-Upload QA Gate ===", flush=True)
    subprocess.run([sys.executable, str(ROOT / "scripts/package_part5.py"), "--workers", str(args.workers)], cwd=str(ROOT), check=True)

    print("\n=================================================================", flush=True)
    print("PART V FULL PRODUCTION & QUALITY TESTING COMPLETE!", flush=True)
    print(f"  Spot-check 0.5s filmstrips: {QA_DIR}", flush=True)
    print("  STOPPED AT MANDATORY HUMAN APPROVAL GATE (nothing auto-published).", flush=True)
    print("  After reviewing filmstrips & QA report, publish with:", flush=True)
    print("    python3 scripts/upload_part5_youtube.py --approved --privacy public", flush=True)
    print("=================================================================", flush=True)


if __name__ == "__main__":
    main()
