#!/usr/bin/env python3
"""
Scans rendered Episode shot MP4s using native Apple Vision OCR (VNRecognizeTextRequest)
to detect any burned-in AI subtitle hallucinations or gibberish signage before packaging.
"""
import argparse
import concurrent.futures
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
FFMPEG = str(ROOT / "node_modules/ffmpeg-static/ffmpeg")
if not os.path.exists(FFMPEG):
    FFMPEG = "ffmpeg"

SWIFT_OCR_SRC = r"""
import Foundation
import Vision
import AppKit

struct Hit: Codable {
    let file: String
    let text: String
    let confidence: Float
    let minY: CGFloat
    let maxY: CGFloat
}

var results: [Hit] = []
for path in CommandLine.arguments.dropFirst() {
    guard let img = NSImage(contentsOfFile: path),
          let cgImg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { continue }
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .fast
    req.usesLanguageCorrection = false
    let handler = VNImageRequestHandler(cgImage: cgImg, options: [:])
    try? handler.perform([req])
    for obs in req.results ?? [] {
        guard let cand = obs.topCandidates(1).first else { continue }
        let txt = cand.string.trimmingCharacters(in: .whitespacesAndNewlines)
        if cand.confidence >= 0.35 && txt.count >= 4 {
            let box = obs.boundingBox
            results.append(Hit(file: path, text: txt, confidence: cand.confidence, minY: box.minY, maxY: box.maxY))
        }
    }
}
if let data = try? JSONEncoder().encode(results),
   let out = String(data: data, encoding: .utf8) {
    print(out)
} else {
    print("[]")
}
"""


def ensure_ocr_binary() -> str:
    bin_path = "/tmp/vision_ocr_scan"
    src_path = "/tmp/vision_ocr_scan.swift"
    if os.path.exists(bin_path):
        return bin_path
    Path(src_path).write_text(SWIFT_OCR_SRC, encoding="utf-8")
    subprocess.run(["swiftc", "-O", src_path, "-o", bin_path], check=True)
    return bin_path


def fetch_episode_shots(episode_num: int, sc_min: int, sc_max: int) -> list[dict]:
    js = r"""
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      const r = await pool.query(`
        SELECT sc.scene_number, sc.heading, sh.id AS shot_id, sh.shot_number, COALESCE(sh.video_path,'') AS video_path
        FROM shots sh
        JOIN scenes sc ON sc.id = sh.scene_id
        JOIN episodes ep ON ep.id = sh.episode_id
        WHERE ep.project_id = '5c5af5a5-878c-466f-b648-4421502771f7'
          AND ep.episode_number = $1
          AND sc.scene_number >= $2 AND sc.scene_number <= $3
        ORDER BY sc.scene_number, sh.shot_number
      `, [Number(process.argv[1]), Number(process.argv[2]), Number(process.argv[3])]);
      process.stdout.write(JSON.stringify(r.rows));
      await pool.end();
    })();
    """
    out = subprocess.check_output(["node", "-e", js, str(episode_num), str(sc_min), str(sc_max)], cwd=str(ROOT), text=True)
    rows = []
    for r in json.loads(out):
        if "CHAPTER CUT-OVER" in str(r.get("heading") or "").upper():
            continue
        vp = str(r.get("video_path") or "").lstrip("/")
        if vp:
            rows.append({
                "scene_number": int(r["scene_number"]),
                "shot_number": int(r["shot_number"]),
                "shot_id": r["shot_id"],
                "video_path": str(DATA / vp),
            })
    return rows


def scan_shot(args):
    shot, ocr_bin, step_sec = args
    vp = shot["video_path"]
    if not os.path.exists(vp) or os.path.getsize(vp) < 50_000:
        return None
    with tempfile.TemporaryDirectory(prefix="ocr_sh_") as td:
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", "-i", vp, "-vf", f"fps=1/{step_sec}", "-q:v", "4", f"{td}/f_%03d.jpg"],
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        imgs = sorted(str(p) for p in Path(td).glob("f_*.jpg"))
        if not imgs:
            return None
        raw = subprocess.check_output([ocr_bin, *imgs], text=True).strip() or "[]"
        hits = json.loads(raw)
        if not hits:
            return None
        formatted = []
        for h in hits:
            fname = Path(h["file"]).stem
            try:
                f_idx = int(fname.split("_")[1]) - 1
            except Exception:
                f_idx = 0
            formatted.append({
                "ts": round(f_idx * step_sec, 1),
                "text": h["text"],
                "confidence": round(float(h["confidence"]), 2),
                "minY": round(float(h["minY"]), 3),
                "maxY": round(float(h["maxY"]), 3),
            })
        bottom_only = all(h["maxY"] <= 0.20 for h in formatted)
        return {
            **shot,
            "zone": "bottom_subtitle_strip" if bottom_only else "mid_frame_or_mixed",
            "hits": formatted,
        }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", type=int, default=6)
    ap.add_argument("--sc-min", type=int, default=3)
    ap.add_argument("--sc-max", type=int, default=9)
    ap.add_argument("--step-sec", type=float, default=2.5)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--out", default="")
    args = ap.parse_args()

    ocr_bin = ensure_ocr_binary()
    shots = fetch_episode_shots(args.episode, args.sc_min, args.sc_max)
    print(f"Scanning {len(shots)} shot(s) in Episode {args.episode} (Sc{args.sc_min}..Sc{args.sc_max}) via Apple Vision OCR...", flush=True)

    flagged = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        for res in ex.map(scan_shot, [(s, ocr_bin, args.step_sec) for s in shots]):
            if res:
                flagged.append(res)
                sample = res["hits"][0]["text"][:60]
                print(f"  [TEXT HIT] Sc{res['scene_number']} Sh{res['shot_number']} ({res['zone']}, {len(res['hits'])} hits) e.g. \"{sample}\"", flush=True)

    report = {
        "episode": args.episode,
        "scMin": args.sc_min,
        "scMax": args.sc_max,
        "scannedShots": len(shots),
        "flaggedCount": len(flagged),
        "cleanCount": len(shots) - len(flagged),
        "flaggedShots": flagged,
    }
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"OCR_SCAN_DONE: {len(flagged)}/{len(shots)} flagged ({len(shots) - len(flagged)} completely clean).", flush=True)


if __name__ == "__main__":
    main()
