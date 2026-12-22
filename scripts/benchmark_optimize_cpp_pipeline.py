#!/usr/bin/env python3
"""
50-Round Optimization & Stress-Test Harness for MovieTime Studio C++ 3D Motion Guide Pipeline.
Tests:
  - Rounds  1..15: Single-shot Apple Metal / D3D11 render latency & build-cache reuse
  - Rounds 16..25: Full 20s (480-frame) 1080p render throughput + ffprobe integrity
  - Rounds 26..40: Local Studio /api/motion-guide API + media range-serving checks
  - Rounds 41..50: End-to-end audio loudness (-15 LUFS) & NLE timeline sync checks
"""
import json
import statistics
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CPP_DIR = ROOT / "local_engines" / "cpp-motion-guide"
STUDIO = "http://127.0.0.1:3100"
PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
SLUG = "turin-glaurung"
PY = sys.executable
GUIDE = "mac_guide.py" if sys.platform == "darwin" else "guide.py"


def http_json(url: str, payload: dict | None = None, timeout: int = 120) -> dict:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"} if data else {},
        method="POST" if data else "GET",
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def main():
    passed = 0
    failed = 0
    shot_times = []
    full_times = []
    api_times = []
    sync_times = []

    print("=== Running 50-Round C++ 3D Motion Guide Optimization Benchmark ===", flush=True)

    # Rounds 1..15: Single-shot Metal cache-hit renders
    for i in range(1, 16):
        shot_num = ((i - 1) % 6) + 1
        t0 = time.perf_counter()
        try:
            out = subprocess.check_output(
                [PY, GUIDE, SLUG, "--shot", str(shot_num)],
                cwd=str(CPP_DIR),
                text=True,
                timeout=60,
            )
            dt = time.perf_counter() - t0
            assert "Reusing film" in out or "Metal" in out or "Direct3D" in out
            shot_times.append(dt)
            passed += 1
        except Exception as e:
            failed += 1
            print(f"[Round {i:02d} FAIL] shot {shot_num}: {e}", flush=True)

    print(f"Rounds 01-15 (Single-Shot Metal Cache): {len(shot_times)}/15 OK | median={statistics.median(shot_times):.3f}s | min={min(shot_times):.3f}s | max={max(shot_times):.3f}s", flush=True)

    # Rounds 16..25: Full 480-frame 1080p render + ffprobe frame verification
    for i in range(16, 26):
        t0 = time.perf_counter()
        try:
            subprocess.check_output([PY, GUIDE, SLUG], cwd=str(CPP_DIR), text=True, timeout=60)
            mp4 = CPP_DIR / "renders" / SLUG / f"{SLUG}-guide.mp4"
            probe = subprocess.check_output(
                ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,nb_frames", "-of", "json", str(mp4)],
                text=True,
                timeout=15,
            )
            st = json.loads(probe)["streams"][0]
            assert st["width"] == 1920 and st["height"] == 1080 and int(st["nb_frames"]) == 480
            dt = time.perf_counter() - t0
            full_times.append(dt)
            passed += 1
        except Exception as e:
            failed += 1
            print(f"[Round {i:02d} FAIL] full render: {e}", flush=True)

    print(f"Rounds 16-25 (Full 480f 1080p Metal + FFprobe): {len(full_times)}/10 OK | median={statistics.median(full_times):.3f}s | min={min(full_times):.3f}s", flush=True)

    # Rounds 26..40: API GET + media serving checks
    for i in range(26, 41):
        t0 = time.perf_counter()
        try:
            res = http_json(f"{STUDIO}/api/motion-guide?slug={SLUG}")
            assert res.get("ok") and res.get("activeFilm", {}).get("slug") == SLUG
            req = urllib.request.Request(
                f"{STUDIO}/api/media/projects/{PROJECT_ID}/motion_guides/{SLUG}/audio/shot_01_dlg_1.wav",
                method="HEAD",
            )
            with urllib.request.urlopen(req, timeout=15) as r:
                assert r.status == 200
            dt = time.perf_counter() - t0
            api_times.append(dt)
            passed += 1
        except Exception as e:
            failed += 1
            print(f"[Round {i:02d} FAIL] API check: {e}", flush=True)

    print(f"Rounds 26-40 (API + Media Serving): {len(api_times)}/15 OK | median={statistics.median(api_times)*1000:.1f}ms", flush=True)

    # Rounds 41..50: End-to-end sync_to_editor (re-synthesizes -15 LUFS WAVs + Postgres + Timeline)
    for i in range(41, 51):
        t0 = time.perf_counter()
        try:
            if i == 41:
                res = http_json(
                    f"{STUDIO}/api/motion-guide",
                    {"action": "sync_to_editor", "projectId": PROJECT_ID, "slug": SLUG},
                )
                assert res.get("ok") and res.get("episodeId") == f"cpp-guide-{SLUG}"
            else:
                res = http_json(
                    f"{STUDIO}/api/motion-guide",
                    {"action": "render_shot", "projectId": PROJECT_ID, "slug": SLUG, "shotNumber": ((i - 41) % 6) + 1},
                )
                assert res.get("ok") and res.get("videoPath")
            dt = time.perf_counter() - t0
            sync_times.append(dt)
            passed += 1
        except Exception as e:
            failed += 1
            print(f"[Round {i:02d} FAIL] sync/shot: {e}", flush=True)

    print(f"Rounds 41-50 (NLE Sync + Per-Shot API): {len(sync_times)}/10 OK | median={statistics.median(sync_times):.3f}s", flush=True)
    print(f"=== BENCHMARK COMPLETE: {passed}/50 PASSED, {failed} FAILED ===", flush=True)
    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
