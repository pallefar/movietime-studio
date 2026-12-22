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
import urllib.error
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
    "sync_youtube_keys_and_upload.py",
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
    env_p = ROOT / ".env"
    if env_p.exists():
        for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            if ln.strip().startswith("WORKER_API_TOKEN="):
                v = ln.split("=", 1)[1].strip().strip('"').strip("'")
                if v:
                    return v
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
    # Try Docker movietime-postgres first, then native local psql / DATABASE_URL fallback
    cmds = [
        ["docker", "exec", "movietime-postgres", "psql", "-U", "movietime", "-d", "movietime", "-t", "-A", "-c", sql],
    ]
    db_url = os.environ.get("DATABASE_URL", "").strip()
    if db_url:
        cmds.append(["psql", db_url, "-t", "-A", "-c", sql])
    cmds.append(["psql", "-U", "movietime", "-d", "movietime", "-t", "-A", "-c", sql])
    last_err = None
    for cmd in cmds:
        try:
            out = subprocess.check_output(cmd, text=True, stderr=subprocess.DEVNULL).strip()
            return json.loads(out) if out else []
        except Exception as e:
            last_err = e
    raise RuntimeError(f"PostgreSQL query failed across docker/psql: {last_err}")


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


def upload_r2_file(local_path: Path, r2_key: str, content_type: str, title: str, token: str, project_id: str = PROJ_ID) -> bool:
    size = local_path.stat().st_size
    if size == 0:
        return False
    if size <= 45 * 1024 * 1024:
        qs = urllib.parse.urlencode({"key": r2_key, "title": title[:160], "projectId": project_id})
        req = urllib.request.Request(
            f"{CLOUD_URL}/api/r2/upload?{qs}",
            data=local_path.read_bytes(),
            headers={"Content-Type": content_type, "Authorization": f"Bearer {token}", "User-Agent": UA},
            method="PUT",
        )
        with urllib.request.urlopen(req, timeout=180) as resp:
            res = json.loads(resp.read().decode("utf-8"))
            return bool(res.get("ok"))

    # Large files (>45MB): verify if exact byte size is already present in R2 (direct or chunked manifest)
    try:
        encoded_k = urllib.parse.quote(r2_key, safe="/")
        chk_req = urllib.request.Request(
            f"{CLOUD_URL}/api/r2/object/{encoded_k}",
            headers={"Authorization": f"Bearer {token}", "User-Agent": UA, "Range": "bytes=0-0"},
            method="GET",
        )
        with urllib.request.urlopen(chk_req, timeout=20) as chk_resp:
            cr = chk_resp.headers.get("Content-Range") or ""
            if "/" in cr and cr.split("/")[-1].isdigit() and int(cr.split("/")[-1]) == size:
                return True
    except Exception:
        pass

    try:
        encoded_m = urllib.parse.quote(f"{r2_key}.chunks.json", safe="/")
        m_req = urllib.request.Request(
            f"{CLOUD_URL}/api/r2/object/{encoded_m}",
            headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
            method="GET",
        )
        with urllib.request.urlopen(m_req, timeout=20) as mr:
            m_info = json.loads(mr.read().decode("utf-8"))
            if int(m_info.get("sizeBytes") or 0) == size and m_info.get("parts"):
                return True
    except Exception:
        pass

    # Try R2 Native Multipart first; if endpoint is unavailable (404), seamlessly fall back to 75 MiB chunked PUTs + .chunks.json!
    use_chunked_fallback = False
    upload_id = None
    try:
        created = api_post("/api/r2/multipart/create", {"key": r2_key, "contentType": content_type}, token)
        upload_id = created.get("uploadId")
    except urllib.error.HTTPError as he:
        if he.code == 404:
            use_chunked_fallback = True
        else:
            raise

    if use_chunked_fallback:
        import hashlib
        chunk_bytes = 75 * 1024 * 1024
        total_parts = (size + chunk_bytes - 1) // chunk_bytes
        chunk_meta = []
        full_sha = hashlib.sha256()
        with local_path.open("rb") as f:
            for idx in range(total_parts):
                data = f.read(chunk_bytes)
                if not data:
                    break
                full_sha.update(data)
                part_sha = hashlib.sha256(data).hexdigest()
                part_key = f"{r2_key}.part{idx:03d}"
                qs = urllib.parse.urlencode({"key": part_key, "title": f"{title[:120]} [part {idx+1}/{total_parts}]", "projectId": project_id})
                for attempt in range(3):
                    try:
                        preq = urllib.request.Request(
                            f"{CLOUD_URL}/api/r2/upload?{qs}",
                            data=data,
                            headers={"Content-Type": "application/octet-stream", "Authorization": f"Bearer {token}", "User-Agent": UA},
                            method="PUT",
                        )
                        with urllib.request.urlopen(preq, timeout=240) as pr:
                            pres = json.loads(pr.read().decode("utf-8"))
                            if not pres.get("ok"):
                                raise RuntimeError(f"Chunk upload failed: {pres}")
                        break
                    except Exception:
                        if attempt == 2:
                            raise
                chunk_meta.append({"key": part_key, "sizeBytes": len(data), "sha256": part_sha})
                print(f"  [R2 Chunk] {local_path.name}: part {idx+1}/{total_parts} ({len(data)/(1024*1024):.1f} MB)", flush=True)
        manifest_bytes = json.dumps({
            "schema": "r2_chunked_v1",
            "key": r2_key,
            "contentType": content_type,
            "sizeBytes": size,
            "sha256": full_sha.hexdigest(),
            "parts": chunk_meta,
        }, indent=2).encode("utf-8")
        mqs = urllib.parse.urlencode({"key": f"{r2_key}.chunks.json", "title": f"{title[:140]} (Chunked Manifest)", "projectId": project_id})
        mreq = urllib.request.Request(
            f"{CLOUD_URL}/api/r2/upload?{mqs}",
            data=manifest_bytes,
            headers={"Content-Type": "application/json; charset=utf-8", "Authorization": f"Bearer {token}", "User-Agent": UA},
            method="PUT",
        )
        with urllib.request.urlopen(mreq, timeout=60) as mr:
            mres = json.loads(mr.read().decode("utf-8"))
            return bool(mres.get("ok"))

    if not upload_id:
        return False
    chunk_bytes = 40 * 1024 * 1024
    total_parts = (size + chunk_bytes - 1) // chunk_bytes
    parts = []
    with local_path.open("rb") as f:
        for part_num in range(1, total_parts + 1):
            chunk = f.read(chunk_bytes)
            if not chunk:
                break
            q = urllib.parse.urlencode({"key": r2_key, "uploadId": upload_id, "partNumber": str(part_num)})
            for attempt in range(3):
                try:
                    preq = urllib.request.Request(
                        f"{CLOUD_URL}/api/r2/multipart/part?{q}",
                        data=chunk,
                        headers={"Content-Type": "application/octet-stream", "Authorization": f"Bearer {token}", "User-Agent": UA},
                        method="PUT",
                    )
                    with urllib.request.urlopen(preq, timeout=180) as pr:
                        pres = json.loads(pr.read().decode("utf-8"))
                    parts.append({"partNumber": pres["partNumber"], "etag": pres["etag"]})
                    break
                except Exception:
                    if attempt == 2:
                        raise
    res = api_post(
        "/api/r2/multipart/complete",
        {
            "key": r2_key,
            "uploadId": upload_id,
            "parts": parts,
            "contentType": content_type,
            "title": title[:160],
            "projectId": project_id,
        },
        token,
    )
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
        ".vtt": "text/vtt; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".py": "text/x-python; charset=utf-8",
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
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    disk = load_state()
    merged = {**disk, **st}
    merged["uploaded"] = {**(disk.get("uploaded") or {}), **(st.get("uploaded") or {})}
    tmp = STATE_FILE.with_suffix(f".tmp.{os.getpid()}")
    tmp.write_text(json.dumps(merged, indent=2), encoding="utf-8")
    os.replace(tmp, STATE_FILE)


def sync_youtube_oauth_if_present(token: str, ts: str):
    """Auto-sync local youtube_token.json into Cloud Studio API Hub (youtube_oauth) so every machine can upload."""
    candidates = [
        ROOT / "youtube_token.json",
        ROOT / "companion-gpu-worker/youtube_token.json",
        Path.home() / "movietime-studio/youtube_token.json",
        Path.home() / "Downloads/movie time/youtube_token.json",
    ]
    for c in candidates:
        if c.exists() and c.is_file() and c.stat().st_size > 100:
            try:
                raw = c.read_text(encoding="utf-8").strip()
                parsed = json.loads(raw)
                if isinstance(parsed, dict) and (parsed.get("refresh_token") or parsed.get("token")):
                    api_post(
                        "/api/workers/provider-creds",
                        {
                            "providerId": "youtube_oauth",
                            "displayName": "YouTube Data API v3 (Synced OAuth)",
                            "category": "social",
                            "apiKey": raw,
                        },
                        token,
                    )
                    print(f"[{ts}] Synced YouTube OAuth ({c.name}) -> Cloud Studio API Hub (youtube_oauth)!", flush=True)
                    return
            except Exception as e:
                print(f"[{ts}] YouTube OAuth sync note ({c}): {e}", flush=True)


def sync_once(token: str, max_uploads_per_pass: int = 35):
    ts = time.strftime("%H:%M:%S")
    # 0. Auto-sync YouTube OAuth credentials if present on this install
    sync_youtube_oauth_if_present(token, ts)

    # 1. Sync ALL PostgreSQL Cinema Projects & their full Series Production Matrix (all Episodes) + Companion Bundle
    all_projects = query_pg_json("""
        SELECT json_agg(t) FROM (
          SELECT p.id, p.title, p.author, p.logline, p.aspect_ratio AS "aspectRatio", p.stage,
            (SELECT count(*) FROM episodes e WHERE e.project_id = p.id) AS "episodeCount",
            (SELECT count(*) FROM characters c WHERE c.project_id = p.id) AS "castCount",
            (SELECT count(*) FROM shots s WHERE s.project_id = p.id AND s.status = 'ready') AS "readyShots",
            (SELECT count(*) FROM shots s WHERE s.project_id = p.id) AS "totalShots"
          FROM projects p ORDER BY p.created_at ASC
        ) t;
    """) or []

    comp_dir = ROOT / "companion-gpu-worker"
    comp_ver = read_companion_version()
    cloud_comp_ver = "0.0.0"
    try:
        cb = api_get("/api/workers/companion-bundle", token)
        cloud_comp_ver = str(cb.get("version") or "0.0.0")
    except Exception:
        pass

    bundle_attached = False
    for proj in all_projects:
        pid = proj["id"]
        ep_rows = query_pg_json(f"""
            SELECT json_agg(t) FROM (
              SELECT e.id, e.project_id AS "projectId", e.episode_number AS "episodeNumber",
                e.title, e.logline, e.status,
                (SELECT count(*) FROM shots s JOIN scenes sc ON sc.id = s.scene_id WHERE sc.episode_id = e.id AND s.status = 'ready') AS "readyShots",
                (SELECT count(*) FROM shots s JOIN scenes sc ON sc.id = s.scene_id WHERE sc.episode_id = e.id) AS "totalShots"
              FROM episodes e WHERE e.project_id = '{pid}' ORDER BY e.episode_number
            ) t;
        """) or []
        sync_payload = {"project": proj, "episodes": ep_rows}
        if not bundle_attached and parse_semver(comp_ver) >= parse_semver(cloud_comp_ver):
            files = {f: (comp_dir / f).read_text(encoding="utf-8") for f in BUNDLE_FILES if (comp_dir / f).exists()}
            sync_payload["companionRelease"] = {"version": comp_ver, "files": files}
            bundle_attached = True
        api_post("/api/sync/project", sync_payload, token)
        print(
            f"[{ts}] Synced Project '{proj.get('title')}' ({len(ep_rows)} eps | {proj.get('readyShots', 0)}/{proj.get('totalShots', 0)} ready shots)",
            flush=True,
        )

    # 2. Collect prioritized local assets across ALL local projects to sync incrementally to Cloudflare R2
    candidates: list[tuple[Path, str, str, str]] = []
    projects_root = ROOT / "data/projects"
    project_dirs = sorted(p for p in projects_root.iterdir() if p.is_dir()) if projects_root.exists() else [PROJ_DIR]

    for pdir in project_dirs:
        pid = pdir.name
        # A. Explainers & Full Masters (supports >95MB via R2 Multipart!)
        for rel_sub, r2_sub, label_pfx in (
            ("youtube_release/explainers", "explainers", "Explainer"),
            ("youtube_release", "youtube_release", "Release Master"),
        ):
            d = pdir / rel_sub
            if d.exists():
                for p in sorted(d.glob("*.mp4")):
                    if not p.name.startswith("_") and ".tmp." not in p.name:
                        candidates.append((p, f"projects/{pid}/{r2_sub}/{p.name}", f"{label_pfx} — {p.stem.replace('_', ' ')}", pid))

        # B. Viral Thumbnails
        for sub in ("viral_thumbnails_wave2", "viral_thumbnails", "road_to_1k_subs"):
            d = pdir / "youtube_release" / sub
            if d.exists():
                for p in sorted(d.glob("*.jpg")):
                    candidates.append((p, f"projects/{pid}/thumbnails/{p.name}", f"Thumbnail — {p.stem.replace('_', ' ')}", pid))

        # C. Character Continuity Portraits
        cont_dir = pdir / "continuity"
        if cont_dir.exists():
            for p in sorted(list(cont_dir.glob("char_*.jpg")) + list(cont_dir.glob("char_*.png"))):
                candidates.append((p, f"projects/{pid}/continuity/{p.name}", f"Cast Portrait — {p.stem[:32]}", pid))

        # D. Global EN/ES/PT Viral Shorts
        gs_dir = pdir / "youtube_release/global_shorts_kit"
        if gs_dir.exists():
            for p in sorted(gs_dir.rglob("*.mp4")):
                if ".tmp." in p.name:
                    continue
                lang = p.parent.name
                candidates.append((p, f"projects/{pid}/shorts/{lang}/{p.name}", f"Short [{lang.upper()}] — {p.stem.replace('_', ' ')}", pid))

        # E. All Rendered Shot MP4s (most recently modified first, skipping in-progress .tmp. files)
        vid_dir = pdir / "videos"
        if vid_dir.exists():
            for p in sorted(vid_dir.glob("shot_*.mp4"), key=lambda x: x.stat().st_mtime, reverse=True):
                if ".tmp." in p.name or "_seg_" in p.name:
                    continue
                candidates.append((p, f"projects/{pid}/videos/{p.name}", f"Shot Clip — {p.stem[:24]}", pid))

        # F. All Locked Canon Dialogue WAVs
        aud_dir = pdir / "audio"
        if aud_dir.exists():
            for p in sorted(aud_dir.glob("dlg_*.wav"), key=lambda x: x.stat().st_mtime, reverse=True):
                candidates.append((p, f"projects/{pid}/audio/{p.name}", f"Canon Audio — {p.stem[:32]}", pid))

    # G. 13 Pure Oil Plates
    plates = ROOT / "chronicles-of-arda-web/public/images/plates"
    if plates.exists():
        for p in sorted(plates.glob("*.jpg")):
            candidates.append((p, f"projects/{PROJ_ID}/plates/{p.name}", f"Oil Plate — {p.stem.replace('_', ' ').title()}", PROJ_ID))

    # H. H3 Explainers — Launch Masters, Metadata, 9:16 Shorts, High-CTR Thumbnails & Beats
    h3_root = ROOT / "exports/explainers_h3"
    if h3_root.exists():
        for sub, r2_sub, lbl in (
            ("shorts", "youtube_release/explainers/shorts", "Explainer Short"),
            ("thumbnails", "youtube_release/explainers/thumbnails", "Explainer Thumbnail"),
        ):
            sd = h3_root / sub
            if sd.exists():
                for p in sorted(list(sd.glob("*.mp4")) + list(sd.glob("*.jpg")) + list(sd.glob("*.json"))):
                    if ".tmp." not in p.name:
                        candidates.append((p, f"projects/{PROJ_ID}/{r2_sub}/{p.name}", f"{lbl} — {p.stem.replace('_', ' ')}", PROJ_ID))
        for slug_dir in sorted(p for p in h3_root.iterdir() if p.is_dir() and p.name not in ("shorts", "thumbnails", "qa_strips")):
            for mp4 in sorted(slug_dir.glob("*_master.mp4")):
                if ".tmp." not in mp4.name:
                    candidates.append((mp4, f"projects/{PROJ_ID}/youtube_release/explainers/{mp4.name}", f"Explainer Master — {slug_dir.name}", PROJ_ID))
            meta_p = slug_dir / "youtube_metadata.json"
            if meta_p.exists():
                candidates.append((meta_p, f"projects/{PROJ_ID}/youtube_release/explainers/{slug_dir.name}/youtube_metadata.json", f"Explainer Metadata — {slug_dir.name}", PROJ_ID))
            beats_dir = slug_dir / "beats"
            if beats_dir.exists():
                for p in sorted(list(beats_dir.glob("b*_flux.png")) + list(beats_dir.glob("b*_narr.wav")) + list(beats_dir.glob("b*_h3_raw.mp4"))):
                    candidates.append((p, f"projects/{PROJ_ID}/explainers_h3/{slug_dir.name}/beats/{p.name}", f"Explainer {slug_dir.name} — {p.name}", PROJ_ID))

    # I. Part V & Part VI Masters, Subtitles, Metadata, 9:16 Shorts & High-CTR Thumbnails
    for ep_dir_name, r2_ep, ep_lbl in (
        ("part6_turin_turambar", "youtube_release/part6", "Part VI"),
        ("part5_beren_luthien", "youtube_release/part5", "Part V"),
    ):
        ep_root = ROOT / "exports" / ep_dir_name
        if not ep_root.exists():
            continue
        for p in sorted(list(ep_root.glob("*.mp4")) + list(ep_root.glob("*.srt")) + list(ep_root.glob("youtube_metadata.json"))):
            if ".tmp." not in p.name and not p.name.startswith("_"):
                candidates.append((p, f"projects/{PROJ_ID}/{r2_ep}/{p.name}", f"{ep_lbl} — {p.name}", PROJ_ID))
        for sub, r2_sub, lbl in (
            ("shorts", f"{r2_ep}/shorts", f"{ep_lbl} Short"),
            ("thumbnails", f"{r2_ep}/thumbnails", f"{ep_lbl} Thumbnail"),
        ):
            sd = ep_root / sub
            if sd.exists():
                for p in sorted(list(sd.glob("*.mp4")) + list(sd.glob("*.jpg")) + list(sd.glob("*.png"))):
                    if ".tmp." not in p.name:
                        candidates.append((p, f"projects/{PROJ_ID}/{r2_sub}/{p.name}", f"{lbl} — {p.stem.replace('_', ' ')}", PROJ_ID))

    # I2. All Part I-VI Packaged Deliverables (part1a..part6c, part1_shorts*..part6_shorts_12), Explainer Experiments & Scene Masters
    rel_root = PROJ_DIR / "youtube_release"
    i2_small: list[tuple[Path, str, str, str]] = []
    i2_films: list[tuple[Path, str, str, str]] = []
    i2_scenes: list[tuple[Path, str, str, str]] = []
    if rel_root.exists():
        for sd in sorted(d for d in rel_root.glob("part*") if d.is_dir()):
            tag = sd.name.split("_", 1)[0].upper()
            if "short" in sd.name:
                for p in sorted(list(sd.glob("*.mp4")) + list(sd.glob("*.jpg")) + list(sd.glob("*.png")) + list(sd.glob("*.json"))):
                    if ".tmp." not in p.name and not p.name.startswith("_"):
                        i2_small.append((p, f"projects/{PROJ_ID}/youtube_release/{sd.name}/{p.name}", f"{tag} Short — {p.stem.replace('_', ' ')}", PROJ_ID))
            else:
                for p in sorted(list(sd.glob("*.srt")) + list(sd.glob("*.vtt")) + list(sd.glob("*.jpg")) + list(sd.glob("*.png")) + list(sd.glob("*.json"))):
                    if ".tmp." not in p.name and not p.name.startswith("_"):
                        i2_small.append((p, f"projects/{PROJ_ID}/youtube_release/{sd.name}/{p.name}", f"{tag} — {p.name}", PROJ_ID))
                for p in sorted(sd.glob("*.mp4")):
                    if ".tmp." in p.name or p.name.startswith("_"):
                        continue
                    item = (p, f"projects/{PROJ_ID}/youtube_release/{sd.name}/{p.name}", f"{tag} — {p.name}", PROJ_ID)
                    if p.name.startswith("intro_"):
                        i2_small.append(item)
                    else:
                        i2_films.append(item)

        exp_dir = rel_root / "explainer_experiments"
        if exp_dir.exists():
            showcase_p = exp_dir / "showcase.html"
            if showcase_p.exists():
                i2_small.append((showcase_p, f"projects/{PROJ_ID}/youtube_release/explainer_experiments/showcase.html", "Explainer Experiments — showcase.html", PROJ_ID))
            for style_dir in sorted(d for d in exp_dir.iterdir() if d.is_dir()):
                for p in sorted(list(style_dir.glob("*.json")) + list(style_dir.glob("*.jpg")) + list(style_dir.glob("*.png")) + list(style_dir.glob("*.mp4"))):
                    if ".tmp." not in p.name and not p.name.startswith("_"):
                        i2_small.append((p, f"projects/{PROJ_ID}/youtube_release/explainer_experiments/{style_dir.name}/{p.name}", f"Explainer Style ({style_dir.name}) — {p.name}", PROJ_ID))

    scenes_dir = PROJ_DIR / "scenes"
    if scenes_dir.exists():
        for p in sorted(scenes_dir.glob("ep*_scene_*.mp4")):
            if ".tmp." not in p.name and not p.name.startswith("_"):
                i2_scenes.append((p, f"projects/{PROJ_ID}/scenes/{p.name}", f"Scene Master — {p.stem}", PROJ_ID))

    i2_films.sort(key=lambda item: item[0].stat().st_size)
    candidates.extend(i2_small + i2_films + i2_scenes)

    # J. Cloud Launch Bundle Scripts (so any Mac/Windows machine can pull directly from Cloud Studio R2!)
    for script_rel, r2_name, title in (
        ("scripts/sync_youtube_keys_and_upload.py", "sync_youtube_keys_and_upload.py", "Cloud Launch Kit — Key Sync & Direct Uploader"),
        ("scripts/cloud_youtube_publish.py", "cloud_youtube_publish.py", "Cloud Launch Kit — YouTube Publisher"),
    ):
        sp = ROOT / script_rel
        if sp.exists():
            candidates.append((sp, f"projects/{PROJ_ID}/launch_bundle/{r2_name}", title, PROJ_ID))

    state = load_state()
    uploaded_map = state.setdefault("uploaded", {})
    now_ts = time.time()
    sent = 0
    for local_p, r2_key, title, pid in candidates:
        if sent >= max_uploads_per_pass:
            break
        if ".tmp." in local_p.name:
            continue
        try:
            st = local_p.stat()
        except OSError:
            continue
        # Guard against uploading mid-write or 0-byte MP4s while FFmpeg is still encoding
        if st.st_size == 0:
            continue
        if local_p.suffix.lower() == ".mp4" and (st.st_size < 50_000 or (now_ts - st.st_mtime) < 12):
            continue
        sig = f"{st.st_size}:{int(st.st_mtime)}"
        if uploaded_map.get(r2_key) == sig:
            continue
        try:
            ok = upload_r2_file(local_p, r2_key, guess_mime(local_p), title, token, project_id=pid)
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
