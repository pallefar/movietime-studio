#!/usr/bin/env python3
"""
Chronicles of Arda — 30-Minute Production Status, Auto-Collector & Post-Part Shorts Daemon
Tracks all 3 active productions + both GPU computers every 30 minutes:
  1. 3 x 22-Min Explainers (FLUX.1-dev + MiniMax-H3 Q4_K) -> auto-triggers 9:16 Shorts after completion
  2. Part V (Beren & Lúthien — Windows RTX 3090) -> collects keyframes/videos + auto-triggers Part V 9:16 Shorts
  3. Part VI (Túrin Turambar — Apple Silicon Mac M5 Max MLX) -> tracks portraits/sync + auto-triggers Part VI 9:16 Shorts

Writes live status report to:
  data/projects/5c5af5a5-878c-466f-b648-4421502771f7/live_30m_status.md
and mirrors it to Cloud Studio R2 so both Studio UI and Antigravity always have the freshest snapshot.
Never auto-publishes public YouTube videos without QA gate & explicit human approval!
"""
import argparse
import json
import os
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parent.parent
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
PROJ_DIR = WORKSPACE / "data/projects" / PROJ_ID
STATUS_MD = PROJ_DIR / "live_30m_status.md"
STATE_JSON = PROJ_DIR / "_shorts_trigger_state.json"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
UA = "MovieTime-30m-Monitor/2.10.26"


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


def api_json(path: str, token: str, method: str = "GET", body: dict | None = None) -> dict:
    req = urllib.request.Request(
        f"{CLOUD_URL}{path}",
        data=json.dumps(body).encode("utf-8") if body is not None else None,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": UA,
        },
        method=method,
    )
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def upload_r2_text(r2_key: str, text: str, token: str) -> None:
    encoded = urllib.parse.quote(r2_key, safe="/")
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/upload?key={encoded}&projectId={PROJ_ID}&label=live_30m_status",
        data=text.encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "text/markdown; charset=utf-8",
            "User-Agent": UA,
        },
        method="PUT",
    )
    try:
        urllib.request.urlopen(req, timeout=20).read()
    except Exception:
        pass


def load_state() -> dict:
    if STATE_JSON.exists():
        try:
            return json.loads(STATE_JSON.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"explainerShortsDone": False, "part5ShortsDone": False, "part6ShortsDone": False}


def save_state(st: dict) -> None:
    STATE_JSON.parent.mkdir(parents=True, exist_ok=True)
    STATE_JSON.write_text(json.dumps(st, indent=2), encoding="utf-8")


def run_pass(token: str, collect: bool = True) -> str:
    now_utc = time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())
    env = os.environ.copy()
    env["WORKER_API_TOKEN"] = token
    env["STUDIO_CLOUD_URL"] = CLOUD_URL

    # 1. Reclaim any stale jobs (>15 min lease or offline node)
    try:
        api_json("/api/jobs/reclaim-stale", token, "POST", {})
    except Exception:
        pass

    # 2. Collect newly finished Part V renders & Explainers cleanly (keeps GPUs fed!)
    collect_notes: list[str] = []
    if collect:
        for script_name, extra in (
            ("scripts/cloud_batch_explainers.mjs", ["--collect-only"]),
            ("scripts/cloud_batch_part5.mjs", ["--skip-characters", "--max-kf", "400", "--max-vid", "80"]),
        ):
            sp = WORKSPACE / script_name
            if sp.exists():
                try:
                    p = subprocess.run(
                        ["node", str(sp), *extra],
                        cwd=str(WORKSPACE),
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=180,
                    )
                    tail = [ln.strip() for ln in (p.stdout or "").splitlines() if ln.strip()][-3:]
                    collect_notes.append(f"{script_name}: {' | '.join(tail) or f'rc={p.returncode}'}")
                except Exception as e:
                    collect_notes.append(f"{script_name}: warn={e}")

    # 3. Query live Cloud Studio telemetry
    summary = api_json("/api/fleet/summary", token)
    routing = api_json("/api/fleet/routing", token)
    totals = summary.get("totals") or {}
    breakdown = routing.get("queueBreakdown") or []
    workers = routing.get("workers") or []

    def count_b(status: str, jtype: str, backend: str | None = None, prio: int | None = None) -> int:
        c = 0
        for r in breakdown:
            if r.get("status") != status:
                continue
            if r.get("job_type") != jtype:
                continue
            if backend and r.get("target_backend") != backend:
                continue
            if prio is not None and int(r.get("priority") or 0) != prio:
                continue
            c += int(r.get("cnt") or 0)
        return c

    h3_done = count_b("completed", "video", "nvidia_cuda", 25) + count_b("completed", "video", "nvidia_cuda", 28)
    h3_q = count_b("queued", "video", "nvidia_cuda", 25) + count_b("queued", "video", "nvidia_cuda", 28)
    p5_kf_done = count_b("completed", "image", "nvidia_cuda", 26) + count_b("completed", "image", "nvidia_cuda", 20)
    p5_kf_q = count_b("queued", "image", "nvidia_cuda", 26) + count_b("queued", "image", "nvidia_cuda", 20)
    p5_vid_done = count_b("completed", "video", "nvidia_cuda", 22) + count_b("completed", "video", "nvidia_cuda", 15)
    p5_vid_q = count_b("queued", "video", "nvidia_cuda", 22) + count_b("queued", "video", "nvidia_cuda", 15)
    p5_char_done = count_b("completed", "character_portrait", "nvidia_cuda")
    p6_char_done = count_b("completed", "character_portrait", "apple_mlx_mps")
    p6_char_q = count_b("queued", "character_portrait", "apple_mlx_mps")
    p6_kf_done = count_b("completed", "image", "apple_mlx_mps")
    p6_kf_q = count_b("queued", "image", "apple_mlx_mps")
    p6_vid_done = count_b("completed", "video", "apple_mlx_mps")
    p6_vid_q = count_b("queued", "video", "apple_mlx_mps")

    # 4. Automatic Post-Part 9:16 Shorts Trigger (strictly generates Shorts locally & syncs; NEVER auto-publishes public!)
    st = load_state()
    shorts_notes: list[str] = []
    rep_script = WORKSPACE / "scripts/social_repurpose_engine.py"

    if h3_q == 0 and h3_done >= 72 and not st.get("explainerShortsDone"):
        shorts_notes.append("All 3 Explainers MiniMax-H3 clips COMPLETE -> ready for final 22-min assembly + 9:16 Explainer Shorts extraction!")
        if rep_script.exists():
            try:
                subprocess.run(["python3", str(rep_script), "--limit", "12"], cwd=str(WORKSPACE), env=env, timeout=300, check=True)
                st["explainerShortsDone"] = True
                save_state(st)
                shorts_notes.append("Triggered social_repurpose_engine.py for Explainer 9:16 Shorts (QA-gated, unlisted/local only).")
            except Exception as e:
                shorts_notes.append(f"Explainer Shorts trigger note: {e}")

    if p5_kf_q == 0 and p5_vid_q == 0 and p5_vid_done >= 1200 and not st.get("part5ShortsDone"):
        shorts_notes.append("Part V batch COMPLETE -> triggering Part V 9:16 Shorts generation (QA-gated)!")
        if rep_script.exists():
            try:
                subprocess.run(["python3", str(rep_script), "--limit", "18"], cwd=str(WORKSPACE), env=env, timeout=300, check=True)
                st["part5ShortsDone"] = True
                save_state(st)
            except Exception as e:
                shorts_notes.append(f"Part V Shorts trigger note: {e}")

    if p6_vid_done > 0 and p6_vid_q == 0 and p6_kf_q == 0 and not st.get("part6ShortsDone"):
        shorts_notes.append("Part VI batch COMPLETE -> triggering Part VI 9:16 Shorts generation (QA-gated)!")
        if rep_script.exists():
            try:
                subprocess.run(["python3", str(rep_script), "--limit", "18"], cwd=str(WORKSPACE), env=env, timeout=300, check=True)
                st["part6ShortsDone"] = True
                save_state(st)
            except Exception as e:
                shorts_notes.append(f"Part VI Shorts trigger note: {e}")

    lines = [
        f"# Chronicles of Arda — 30-Minute Live Production Update ({now_utc})",
        "",
        f"**Cloud Queue Totals:** Completed `{totals.get('completed', 0)}` · Queued `{totals.get('queued', 0)}` · Claimed `{totals.get('claimed', 0)}` · Failed `{totals.get('failed', 0)}`",
        "",
        "## Live GPU Fleet",
    ]
    for w in workers:
        if w.get("online") or w.get("workerId") in ("windows_desktop_rtx_3090_", "macbook_m5_max_apple_silicon_mac_"):
            state_lbl = "ONLINE" if w.get("online") else "OFFLINE"
            lines.append(
                f"- **{w.get('workerId')}** (`v{w.get('version')}`, {state_lbl}, role=`{w.get('effectiveRole')}`, sleepGuard=`{w.get('sleepGuardActive')}`): active=`{w.get('activeJob') or 'Idle'}` (done={w.get('jobsCompleted')})"
            )

    lines.extend([
        "",
        "## 1. 3 × 22-Minute Explainers (`FLUX.1-dev` + `MiniMax-H3 Q4_K`)",
        f"- Kokoro WAV: `180/180` · FLUX Plates: `180/180` · **MiniMax-H3 Hero Clips:** `{h3_done}` completed, `{h3_q}` queued",
        f"- Post-Explainer 9:16 Shorts: `{'Generated' if st.get('explainerShortsDone') else 'Queued to auto-generate once all H3 clips finish'}`",
        "",
        "## 2. Part V — *Beren & Lúthien* (Windows RTX 3090)",
        f"- Character Evolution (`part5_evolution`): `{p5_char_done}` completed · Keyframes: `{p5_kf_done}` done / `{p5_kf_q}` queued · LTX Anti-Morphing Video: `{p5_vid_done}` done / `{p5_vid_q}` queued",
        f"- Post-Part V 9:16 Shorts: `{'Generated' if st.get('part5ShortsDone') else 'Auto-triggers after Part V video completion (QA-gated)'}`",
        "",
        "## 3. Part VI — *Túrin Turambar / Children of Húrin* (MacBook M5 Max MLX)",
        f"- Character Evolution (`part6_evolution`): `{p6_char_done}` completed / `{p6_char_q}` queued · Keyframes: `{p6_kf_done}` done / `{p6_kf_q}` queued · MLX Video: `{p6_vid_done}` done / `{p6_vid_q}` queued",
        f"- Post-Part VI 9:16 Shorts: `{'Generated' if st.get('part6ShortsDone') else 'Auto-triggers after Part VI video completion (QA-gated)'}`",
    ])
    if shorts_notes:
        lines.extend(["", "## Shorts Pipeline Events", *[f"- {n}" for n in shorts_notes]])
    if collect_notes:
        lines.extend(["", "## Collector Log", *[f"- `{n}`" for n in collect_notes]])

    report = "\n".join(lines) + "\n"
    STATUS_MD.parent.mkdir(parents=True, exist_ok=True)
    STATUS_MD.write_text(report, encoding="utf-8")
    upload_r2_text(f"projects/{PROJ_ID}/live_30m_status.md", report, token)
    return report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--once", action="store_true", help="Run a single status & collection pass")
    ap.add_argument("--interval", type=int, default=1800, help="Seconds between passes (default: 1800 = 30 min)")
    ap.add_argument("--no-collect", action="store_true", help="Skip downloading R2 assets")
    args = ap.parse_args()

    token = load_token()
    if not token:
        raise SystemExit("ERROR: WORKER_API_TOKEN missing.")

    if args.once:
        print(run_pass(token, collect=not args.no_collect), flush=True)
        return

    print(f"=== 30-Minute Production Monitor & Post-Part Shorts Daemon started (interval={args.interval}s) ===", flush=True)
    while True:
        try:
            rep = run_pass(token, collect=not args.no_collect)
            print(rep, flush=True)
        except Exception as e:
            print(f"[Monitor WARN] {e}", flush=True)
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
