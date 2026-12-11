#!/usr/bin/env python3
"""
MovieTime Studio — Batch Episode Keyframe QA Gate Auditor (Zero GPU, <5s for 200+ keyframes!)
Runs `vision_qa_gate.py` across every keyframe in a project/episode to catch dark, washed-out,
blurry, or flat-contrast frames BEFORE spending 10 minutes of GPU rendering on each shot.
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path("/Users/te451223/Downloads/movie time")
sys.path.insert(0, str(ROOT / "scripts"))
from vision_qa_gate import evaluate_frame  # noqa: E402

PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
KF_DIR = ROOT / "data/projects" / PROJ_ID / "keyframes"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=80, help="Newest N keyframes to audit")
    ap.add_argument("--min-score", type=float, default=7.0)
    ap.add_argument("--vision", action="store_true", help="Also run Gemini Vision critique if GEMINI_API_KEY is set")
    args = ap.parse_args()

    if not KF_DIR.exists():
        print(json.dumps({"ok": False, "error": f"Missing {KF_DIR}"}))
        sys.exit(1)

    frames = sorted(
        [p for p in KF_DIR.glob("*.png") if p.stat().st_size > 1000],
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )[: args.limit]

    passed = 0
    flagged: list[dict] = []
    scores: list[float] = []
    for p in frames:
        res = evaluate_frame(p, min_score=args.min_score, use_vision=args.vision)
        scores.append(res["score"])
        if res["pass"]:
            passed += 1
        else:
            flagged.append({
                "file": p.name,
                "score": res["score"],
                "issues": res["metrics"]["issues"],
                "meanLuma": res["metrics"]["meanLuma"],
                "sharpnessVar": res["metrics"]["sharpnessVar"],
            })

    avg = round(sum(scores) / max(1, len(scores)), 2)
    report = {
        "ok": True,
        "auditedCount": len(frames),
        "passedCount": passed,
        "flaggedCount": len(flagged),
        "passRatePct": round((passed / max(1, len(frames))) * 100, 1),
        "averageScore": avg,
        "flagged": flagged[:20],
    }
    out_p = ROOT / "data/projects" / PROJ_ID / "youtube_release" / "KEYFRAME_QA_AUDIT.json"
    out_p.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
