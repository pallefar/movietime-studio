#!/usr/bin/env python3
"""
Continuous Local <-> Cloudflare MovieTime Studio Sync Engine (Zero GPU!)
Keeps your laptop PostgreSQL + generated renders 100% synced to:
  - Cloudflare D1 (`movietime-studio-db`) via https://studio.chroniclesofarda.com
  - Cloudflare R2 (`movietime-studio-media`, $0 egress!)

Syncs incrementally (tracks mtime + size in .cloud_sync_state.json so files upload ONLY ONCE):
  1. Project + all 9 Episodes (live ready_shots / total_shots updated every 60s)
  2. Latest Companion bundle (for 1-click Mac & Windows remote updates)
  3. All 13 Pure Oil Plates + Character Continuity Portraits + Viral Thumbnails
  4. All Wave 2 Explainers & Mainstream LOTR Bridges MP4s + Global EN/ES/PT Shorts
  5. Newly completed Episode Shot MP4s (batched cleanly so upload bandwidth stays smooth!)

Usage:
  python3 scripts/sync_studio_to_cloud.py          # One full pass
  python3 scripts/sync_studio_to_cloud.py --watch  # Continuous sync daemon (every 60s)
"""
import argparse
import json
import os
import re
import subprocess
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
PROJ_DIR = ROOT / "data/projects" / PROJ_ID
STATE_FILE = PROJ_DIR / ".cloud_sync_state.json"
UA = "MovieTime-Studio-Sync/1.6"

BUNDLE_FILES = [
    "worker_rtx3090.py",
    "companion_ui.py",
    "companion_launcher.py",
    "fleet_coordinator.py",
    "install_windows_always_on.bat",
    "cloud_video_api_bridge.py",
    "cloud_youtube_publish.py",
    "social_auto_poster.py",
    "social_profile_sync.py",
    "update_companion.py",
    "start_companion.bat",
    "start_mac.command",
    "update_windows.bat",
    "update_mac.command",
    "RELEASE_NOTES.md",
    "README.md",
]


def load_worker_token() -> str:
    tok = os.environ.get("WORKER_API_TOKEN", "").strip()
    if tok:
        return tok
    sec = ROOT / "companion-gpu-worker/companion_secrets.json"
    if sec.exists():
        try:
            d = json.loads(sec.read_text(encoding="utf-8"))
            if d.get("worker_token"):
                return str(d["worker_token"]).strip()
        except Exception:
            pass
    cred = Path("/Users/te451223/.gemini/antigravity/brain/2b860132-05c0-44b2-9b19-49bc5c07a39c/scratch/studio_cloud_credentials.txt")
    if cred.exists():
        for ln in cred.read_text().splitlines():
            if ln.startswith("WORKER_API_TOKEN="):
                return ln.split("=", 1)[1].strip()
    return ""


def parse_semver(v: str) -> tuple[int, ...]:
    out = []
    for tok in str(v or "0.0.0").lstrip("v").split("."):
        digits = "".join(c for c in tok if c.isdigit())
        out.append(int(digits) if digits else 0)
    return tuple(out[:3])


def read_companion_version() -> str:
    wf = ROOT / "companion-gpu-worker/worker_rtx3090.py"
    if wf.exists():
        m = re.search(r'^APP_VERSION\s*=\s*["\']([^"\']+)["\']', wf.read_text(encoding="utf-8", errors="ignore"), re.M)
        if m:
            return m.group(1)
    return "1.6.0"


def query_pg_json(sql: str):
    out = subprocess.check_output(
        ["docker", "exec", "movietime-postgres", "psql", "-U", "movietime", "-d", "movietime", "-t", "-A", "-c", sql],
        text=True,
    ).strip()
    return json.loads(out) if out else []


def api_get(path: str, token: str):
    req = urllib.request.Request(
        f"{CLOUD_URL}{path}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8"))


def api_post(path: str, payload: dict, token: str):
    req = urllib.request.Request(
        f"{CLOUD_URL}{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}", "User-Agent": UA},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8"))


def upload_r2_file(local_path: Path, r2_key: str, content_type: str, title: str, token: str) -> bool:
    size = local_path.stat().st_size
    if size == 0 or size > 95 * 1024 * 1024:
        # Cloudflare Workers single-request upload limit is 100MB on Free/Standard plans
        return False
    qs = urllib.parse.urlencode({"key": r2_key, "title": title[:160], "projectId": PROJ_ID})
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/upload?{qs}",
        data=local_path.read_bytes(),
        headers={"Content-Type": content_type, "Authorization": f"Bearer {token}", "User-Agent": UA},
        method="PUT",
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        return bool(res.get("ok"))


def guess_mime(p: Path) -> str:
    ext = p.suffix.lower()
    return {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".mp4": "video/mp4",
        ".srt": "text/plain; charset=utf-8",
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
    }.get(ext, "application/octet-stream")


def load_state() -> dict:
    if STATE_FILE.exists():
        try:
            return json.loads(STATE_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"uploaded": {}}


def save_state(st: dict):
    STATE_FILE.write_text(json.dumps(st, indent=2), encoding="utf-8")


def sync_once(token: str, max_uploads_per_pass: int = 35):
    ts = time.strftime("%H:%M:%S")
    # 1. Sync PostgreSQL Project + all 9 Episodes + Companion Bundle
    proj_rows = query_pg_json(f"""
        SELECT json_agg(t) FROM (
          SELECT p.id, p.title, p.author, p.logline, p.aspect_ratio AS "aspectRatio", p.stage,
            (SELECT count(*) FROM episodes e WHERE e.project_id = p.id) AS "episodeCount",
            (SELECT count(*) FROM characters c WHERE c.project_id = p.id) AS "castCount",
            (SELECT count(*) FROM shots s WHERE s.project_id = p.id AND s.status = 'ready') AS "readyShots",
            (SELECT count(*) FROM shots s WHERE s.project_id = p.id) AS "totalShots"
          FROM projects p WHERE p.id = '{PROJ_ID}'
        ) t;
    """)
    ep_rows = query_pg_json(f"""
        SELECT json_agg(t) FROM (
          SELECT e.id, e.project_id AS "projectId", e.episode_number AS "episodeNumber",
            e.title, e.logline, e.status,
            (SELECT count(*) FROM shots s JOIN scenes sc ON sc.id = s.scene_id WHERE sc.episode_id = e.id AND s.status = 'ready') AS "readyShots",
            (SELECT count(*) FROM shots s JOIN scenes sc ON sc.id = s.scene_id WHERE sc.episode_id = e.id) AS "totalShots"
          FROM episodes e WHERE e.project_id = '{PROJ_ID}' ORDER BY e.episode_number
        ) t;
    """)

    comp_dir = ROOT / "companion-gpu-worker"
    comp_ver = read_companion_version()
    cloud_comp_ver = "0.0.0"
    try:
        cb = api_get("/api/workers/companion-bundle", token)
        cloud_comp_ver = str(cb.get("version") or "0.0.0")
    except Exception:
        pass

    sync_payload = {
        "project": proj_rows[0] if proj_rows else None,
        "episodes": ep_rows or [],
    }
    if parse_semver(comp_ver) >= parse_semver(cloud_comp_ver):
        files = {f: (comp_dir / f).read_text(encoding="utf-8") for f in BUNDLE_FILES if (comp_dir / f).exists()}
        sync_payload["companionRelease"] = {"version": comp_ver, "files": files}
    else:
        print(f"[{ts}] Skipping companion bundle upload (local v{comp_ver} < cloud v{cloud_comp_ver} — never downgrade!)", flush=True)

    api_post("/api/sync/project", sync_payload, token)
    ready_cnt = proj_rows[0]["readyShots"] if proj_rows else 0
    total_cnt = proj_rows[0]["totalShots"] if proj_rows else 0
    print(f"[{ts}] Metadata synced -> {ready_cnt}/{total_cnt} ready shots | Companion v{comp_ver}", flush=True)

    # 2. Collect prioritized local assets to sync incrementally to Cloudflare R2
    candidates: list[tuple[Path, str, str]] = []

    # A. Wave 2 Explainers & Mainstream Bridges (<95MB MP4s + .srt)
    exp_dir = PROJ_DIR / "youtube_release/explainers"
    if exp_dir.exists():
        for p in sorted(exp_dir.glob("*.mp4")):
            if not p.name.startswith("_"):
                candidates.append((p, f"projects/{PROJ_ID}/explainers/{p.name}", f"Explainer — {p.stem.replace('_', ' ')}"))

    # B. Wave 2 & Wave 1 Viral Thumbnails
    for sub in ("viral_thumbnails_wave2", "viral_thumbnails", "road_to_1k_subs"):
        d = PROJ_DIR / "youtube_release" / sub
        if d.exists():
            for p in sorted(d.glob("*.jpg")):
                candidates.append((p, f"projects/{PROJ_ID}/thumbnails/{p.name}", f"Thumbnail — {p.stem.replace('_', ' ')}"))

    # C. 13 Pure Oil Plates
    plates = ROOT / "chronicles-of-arda-web/public/images/plates"
    if plates.exists():
        for p in sorted(plates.glob("*.jpg")):
            candidates.append((p, f"projects/{PROJ_ID}/plates/{p.name}", f"Oil Plate — {p.stem.replace('_', ' ').title()}"))

    # D. Character Continuity Portraits (jpg/png)
    cont_dir = PROJ_DIR / "continuity"
    if cont_dir.exists():
        for p in sorted(list(cont_dir.glob("char_*.jpg")) + list(cont_dir.glob("char_*.png"))):
            candidates.append((p, f"projects/{PROJ_ID}/continuity/{p.name}", f"Cast Portrait — {p.stem[:32]}"))

    # E. Global EN/ES/PT Viral Shorts
    gs_dir = PROJ_DIR / "youtube_release/global_shorts_kit"
    if gs_dir.exists():
        for p in sorted(gs_dir.rglob("*.mp4")):
            lang = p.parent.name
            candidates.append((p, f"projects/{PROJ_ID}/shorts/{lang}/{p.name}", f"Short [{lang.upper()}] — {p.stem.replace('_', ' ')}"))

    # F. Latest Rendered Shot MP4s (most recently modified first)
    vid_dir = PROJ_DIR / "videos"
    if vid_dir.exists():
        shots = sorted([p for p in vid_dir.glob("shot_*.mp4")], key=lambda x: x.stat().st_mtime, reverse=True)
        for p in shots[:120]:
            candidates.append((p, f"projects/{PROJ_ID}/videos/{p.name}", f"Shot Clip — {p.stem[:24]}"))

    # G. Locked Canon Dialogue WAVs (keeps Mac, Windows PC & Cloud VM 100% synced for Parts 1-9!)
    aud_dir = PROJ_DIR / "audio"
    if aud_dir.exists():
        for p in sorted(aud_dir.glob("dlg_*.wav"), key=lambda x: x.stat().st_mtime, reverse=True)[:150]:
            candidates.append((p, f"projects/{PROJ_ID}/audio/{p.name}", f"Canon Audio — {p.stem[:32]}"))

    # H. H3 Explainer Beats & Masters (exports/explainers_h3/)
    h3_root = ROOT / "exports/explainers_h3"
    if h3_root.exists():
        for slug_dir in sorted(p for p in h3_root.iterdir() if p.is_dir()):
            beats_dir = slug_dir / "beats"
            if beats_dir.exists():
                for p in sorted(list(beats_dir.glob("b*_flux.png")) + list(beats_dir.glob("b*_narr.wav")) + list(beats_dir.glob("b*_h3_raw.mp4"))):
                    candidates.append((p, f"projects/{PROJ_ID}/explainers_h3/{slug_dir.name}/beats/{p.name}", f"Explainer {slug_dir.name} — {p.name}"))

    state = load_state()
    uploaded_map = state.setdefault("uploaded", {})
    sent = 0
    for local_p, r2_key, title in candidates:
        if sent >= max_uploads_per_pass:
            break
        try:
            st = local_p.stat()
        except OSError:
            continue
        sig = f"{st.st_size}:{int(st.st_mtime)}"
        if uploaded_map.get(r2_key) == sig:
            continue
        if st.st_size > 95 * 1024 * 1024:
            continue
        try:
            ok = upload_r2_file(local_p, r2_key, guess_mime(local_p), title, token)
            if ok:
                uploaded_map[r2_key] = sig
                save_state(state)
                sent += 1
                print(f"  [R2 SYNC {sent}] {r2_key} ({st.st_size / (1024*1024):.2f} MB)", flush=True)
        except Exception as e:
            print(f"  [R2 WARN] {r2_key}: {e}", flush=True)

    print(f"[{time.strftime('%H:%M:%S')}] Pass complete: {sent} new file(s) synced to R2 (total tracked: {len(uploaded_map)}).", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--watch", action="store_true", help="Run continuously every 60s to keep local and cloud synced")
    ap.add_argument("--interval", type=int, default=60)
    ap.add_argument("--batch", type=int, default=25)
    args = ap.parse_args()

    token = load_worker_token()
    if not token:
        raise SystemExit("WORKER_API_TOKEN not set and scratch credentials not found.")

    if not args.watch:
        sync_once(token, max_uploads_per_pass=args.batch)
        return

    print(f"=== Continuous Local <-> Cloud Sync Daemon active -> {CLOUD_URL} (every {args.interval}s) ===", flush=True)
    while True:
        try:
            sync_once(token, max_uploads_per_pass=args.batch)
        except Exception as e:
            print(f"[SYNC ERR] {e}", flush=True)
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
