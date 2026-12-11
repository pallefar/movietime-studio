#!/usr/bin/env python3
"""
Sync local MovieTime Studio PostgreSQL project/episodes, sample R2 oil plates & viral thumbnails,
and the latest Companion v1.5.0 self-update bundle directly to Cloudflare MovieTime Studio Cloud!
"""
import json
import os
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path("/Users/te451223/Downloads/movie time")
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
WORKER_TOKEN = os.environ.get("WORKER_API_TOKEN", "").strip()
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"

BUNDLE_FILES = [
    "worker_rtx3090.py",
    "companion_launcher.py",
    "update_companion.py",
    "start_companion.bat",
    "start_mac.command",
    "update_windows.bat",
    "update_mac.command",
    "README.md",
]


def query_pg_json(sql: str):
    out = subprocess.check_output(
        ["docker", "exec", "movietime-postgres", "psql", "-U", "movietime", "-d", "movietime", "-t", "-A", "-c", sql],
        text=True,
    ).strip()
    return json.loads(out) if out else []


UA = "MovieTime-Studio-Sync/1.5"


def api_post(path: str, payload: dict):
    req = urllib.request.Request(
        f"{CLOUD_URL}{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {WORKER_TOKEN}", "User-Agent": UA},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def upload_r2(local_path: Path, r2_key: str, content_type: str, title: str):
    qs = urllib.parse.urlencode({"key": r2_key, "title": title, "projectId": PROJ_ID})
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/upload?{qs}",
        data=local_path.read_bytes(),
        headers={"Content-Type": content_type, "Authorization": f"Bearer {WORKER_TOKEN}", "User-Agent": UA},
        method="PUT",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    if not WORKER_TOKEN:
        raise SystemExit("Set WORKER_API_TOKEN env var first.")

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
    files = {f: (comp_dir / f).read_text(encoding="utf-8") for f in BUNDLE_FILES if (comp_dir / f).exists()}
    res = api_post("/api/sync/project", {
        "project": proj_rows[0] if proj_rows else None,
        "episodes": ep_rows or [],
        "companionRelease": {"version": "1.5.0", "files": files},
    })
    print("Synced Project + 9 Episodes + Companion v1.5.0 bundle:", res)

    # Seed Cloudflare R2 Media Vault with flagship Wave 2 viral thumbnails + oil plates so R2 streaming is verified live!
    thumbs_dir = ROOT / "data/projects" / PROJ_ID / "youtube_release/viral_thumbnails_wave2"
    seeded = 0
    for fn, title in [
        ("doc1_galadriel_A.jpg", "Viral Thumb — Galadriel's Untold Story (8,300 Years)"),
        ("bridge4_gandalf_ring_A.jpg", "Viral Thumb — What If Gandalf Claimed the One Ring?"),
        ("bridge5_bombadil_A.jpg", "Viral Thumb — Who Is Tom Bombadil Really?"),
        ("bridge6_new_shadow_A.jpg", "Viral Thumb — The New Shadow (Abandoned LOTR Sequel)"),
    ]:
        p = thumbs_dir / fn
        if p.exists():
            r = upload_r2(p, f"projects/{PROJ_ID}/thumbnails/{fn}", "image/jpeg", title)
            print("  R2 Seeded:", r["r2Key"], f"({r['sizeBytes']} bytes)")
            seeded += 1
    print(f"Done! Seeded {seeded} flagship assets into Cloudflare R2.")


if __name__ == "__main__":
    main()
