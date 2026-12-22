#!/usr/bin/env python3
"""
Hands-Free Parts VII, VIII & IX Orchestrator for Windows RTX 3090 (Cloud Studio Pull-Queue)
Loops cleanly:
  1. Checks if `mcxv2j4fnpq_apple_silicon_mac_` has upgraded to v2.10.41+; if Part 7/8/9 canon is not yet
     in R2 (`migrations/part{7,8,9}_canon/manifest.json`), queues `sync_canon_to_cloud` (`episodes: [7,8,9]`)
     once per 15 min until all 3 canon bundles are uploaded.
  2. Automatically pulls any newly available `part7_canon`, `part8_canon`, `part9_canon` from Cloud Studio R2
     into local PostgreSQL + `data/` via `scripts/transfer_episode_via_cloud.py`.
  3. Runs `node scripts/cloud_batch_episode.mjs --episodes 7,8,9 --backend nvidia_cuda --max-kf 250 --max-vid 100`
     to feed Windows RTX 3090 continuously, collect finished keyframes & LTX beats from R2, and mux 1080p24 shots
     with locked canon `dlg_*.wav` audio untouched.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
UA = "MovieTime-RTX-Orchestrator/2.10.41"
EPISODE_IDS = {
    7: "f933471d-0802-4142-89aa-75f30f41538b",
    8: "603b44d7-365c-49d0-8bad-c63203f43fd2",
    9: "9cc1a339-aa91-4ba8-87da-ef0b1ab3cbc6",
}


def load_token() -> str:
    tok = (os.environ.get("WORKER_API_TOKEN") or "").strip()
    if tok:
        return tok
    for p in (
        ROOT / "companion-gpu-worker/companion_secrets.json",
        ROOT / "companion-gpu-worker/companion_config.json",
        ROOT / ".env",
    ):
        if not p.exists():
            continue
        txt = p.read_text(encoding="utf-8", errors="ignore")
        if p.suffix == ".json":
            try:
                d = json.loads(txt)
                for k in ("worker_token", "cloud_token", "api_token"):
                    if d.get(k):
                        return str(d[k]).strip()
            except Exception:
                pass
        else:
            m = re.search(r"WORKER_API_TOKEN\s*=\s*['\"]?([A-Za-z0-9_\-\.]{16,})", txt)
            if m:
                return m.group(1).strip()
    raise RuntimeError("WORKER_API_TOKEN not found")


def load_env(token: str) -> dict:
    env = os.environ.copy()
    env["WORKER_API_TOKEN"] = token
    env["STUDIO_CLOUD_URL"] = CLOUD_URL
    env_p = ROOT / ".env"
    if "DATABASE_URL" not in env and env_p.exists():
        for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            if ln.strip().startswith("DATABASE_URL="):
                env["DATABASE_URL"] = ln.split("=", 1)[1].strip().strip('"').strip("'")
                break
    return env


def api_req(path: str, token: str, body: dict | None = None):
    req = urllib.request.Request(
        f"{CLOUD_URL}{path}",
        data=(json.dumps(body).encode("utf-8") if body is not None else None),
        headers={
            "Authorization": f"Bearer {token}",
            "User-Agent": UA,
            **({"Content-Type": "application/json"} if body is not None else {}),
        },
        method=("POST" if body is not None else "GET"),
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def r2_manifest_exists(ep_num: int, token: str) -> bool:
    key = f"projects/{PROJ_ID}/migrations/part{ep_num}_canon/manifest.json"
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/object/{key}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="HEAD",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            return r.status == 200
    except urllib.error.HTTPError as e:
        if e.code == 405:
            try:
                api_req(f"/api/r2/object/{key}", token)
                return True
            except Exception:
                return False
        return False
    except Exception:
        return False


def local_shot_counts(env: dict) -> dict[int, int]:
    js = (
        "const { Pool } = require('pg');"
        "const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });"
        "(async () => {"
        "  const r = await pool.query(\"SELECT e.episode_number, COUNT(s.id)::int AS cnt FROM episodes e LEFT JOIN shots s ON s.episode_id = e.id WHERE e.project_id = $1 AND e.episode_number IN (7,8,9) GROUP BY e.episode_number\", [process.argv[1]]);"
        "  process.stdout.write(JSON.stringify(Object.fromEntries(r.rows.map(x => [x.episode_number, x.cnt]))));"
        "  await pool.end();"
        "})().catch(() => process.exit(1));"
    )
    try:
        out = subprocess.check_output(["node", "-e", js, PROJ_ID], cwd=str(ROOT), env=env, text=True, timeout=20)
        raw = json.loads(out)
        return {int(k): int(v) for k, v in raw.items()}
    except Exception:
        return {7: 0, 8: 0, 9: 0}


def semver_ge(ver: str, target: str) -> bool:
    try:
        a = tuple(int(x) for x in str(ver or "0.0.0").split(".")[:3])
        b = tuple(int(x) for x in str(target).split(".")[:3])
        return a >= b
    except Exception:
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--interval", type=int, default=45)
    ap.add_argument("--backend", default="nvidia_cuda")
    ap.add_argument("--once", action="store_true")
    args = ap.parse_args()

    token = load_token()
    env = load_env(token)
    last_sync_cmd_at = 0.0

    print(f"[Orchestrator] Started Parts 7-9 RTX 3090 orchestrator (backend={args.backend}, interval={args.interval}s)", flush=True)

    while True:
        ts = time.strftime("%H:%M:%S")
        try:
            counts = local_shot_counts(env)
            missing_local = [ep for ep in (7, 8, 9) if counts.get(ep, 0) == 0]
            missing_r2 = []
            for ep in missing_local:
                if r2_manifest_exists(ep, token):
                    print(f"[{ts}] Found part{ep}_canon in R2! Pulling into local Postgres + data/...", flush=True)
                    p = subprocess.run(
                        [sys.executable, str(ROOT / "scripts/transfer_episode_via_cloud.py"), "--episode", str(ep), "--pull"],
                        cwd=str(ROOT), env=env, text=True,
                    )
                    if p.returncode == 0:
                        counts = local_shot_counts(env)
                else:
                    missing_r2.append(ep)

            if missing_r2 and (time.time() - last_sync_cmd_at > 600):
                dash = api_req("/api/dashboard", token)
                for w in dash.get("workers") or []:
                    wid = str(w.get("worker_id") or "")
                    ver = str(w.get("version") or "0.0.0")
                    if wid == "mcxv2j4fnpq_apple_silicon_mac_" and semver_ge(ver, "2.10.41"):
                        res = api_req(
                            "/api/debug/command",
                            token,
                            {"workerId": wid, "command": "sync_canon_to_cloud", "params": {"episodes": missing_r2, "force": False}},
                        )
                        print(f"[{ts}] Queued sync_canon_to_cloud {missing_r2} on {wid} (v{ver}) -> {res.get('commandId')}", flush=True)
                        last_sync_cmd_at = time.time()
                    elif wid == "mcxv2j4fnpq_apple_silicon_mac_":
                        print(f"[{ts}] Waiting for {wid} (v{ver}, busy={w.get('busy')}, job={w.get('active_job')}) to finish current job & restart into v2.10.41 for canon sync {missing_r2}...", flush=True)
                        last_sync_cmd_at = time.time() - 480  # re-check in 2 min

            ready_eps = [ep for ep in (7, 8, 9) if counts.get(ep, 0) > 0]
            if ready_eps:
                ep_str = ",".join(str(e) for e in ready_eps)
                subprocess.run(
                    [
                        "node",
                        str(ROOT / "scripts/cloud_batch_episode.mjs"),
                        "--episodes", ep_str,
                        "--backend", args.backend,
                        "--max-kf", "1500",
                        "--max-vid", "1000",
                        "--skip-characters",
                    ],
                    cwd=str(ROOT), env=env, check=False,
                )
            else:
                print(f"[{ts}] Local DB shot counts Parts 7/8/9 = {counts}; awaiting R2 canon upload from Mac.", flush=True)
        except Exception as e:
            print(f"[{ts}] [Orchestrator WARN] {e}", flush=True)

        if args.once:
            break
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
