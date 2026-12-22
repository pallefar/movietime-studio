#!/usr/bin/env python3
"""
Hydrate already-completed Cloud Studio R2 renders (Z-Image-Turbo keyframes & LTX beats)
into local data/ and PostgreSQL so cloud_batch_episode.mjs resumes with zero wasted GPU work.

Queries /api/gallery per-scene (avoiding the 400-row cap), maps each render label
(`Part {ep} · Sc{sc} Sh{sh} · KF|LTX {idx}/{total}`) to local shot IDs, downloads in parallel,
and updates shots.keyframes_json + _part{ep}_cloud_queue_manifest.json.
"""
import argparse
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
PROJ_DIR = DATA / "projects" / PROJ_ID
KF_DIR = PROJ_DIR / "keyframes"
BEATS_DIR = PROJ_DIR / "videos" / "beats"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
UA = "MovieTime-Hydrate-R2/2.10.42"

EPISODE_IDS = {
    7: "f933471d-0802-4142-89aa-75f30f41538b",
    8: "603b44d7-365c-49d0-8bad-c63203f43fd2",
    9: "9cc1a339-aa91-4ba8-87da-ef0b1ab3cbc6",
}

LABEL_RE = re.compile(
    r"Part\s+(\d+)\s*·\s*Sc(\d+)\s+Sh(\d+)\s*·\s*(KF|LTX)\s+(\d+)/(\d+)",
    re.IGNORECASE,
)


def parse_scenes(spec: str) -> set[int] | None:
    if not spec:
        return None
    out = set()
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            a, b = part.split("-", 1)
            out.update(range(int(a), int(b) + 1))
        else:
            out.add(int(part))
    return out


def fetch_db_shots(ep_id: str) -> list[dict]:
    js = r"""
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      const r = await pool.query(`
        SELECT sc.scene_number, sc.heading, sh.id, sh.shot_number, sh.keyframes_json, sh.storyboard_image_path
        FROM shots sh JOIN scenes sc ON sc.id = sh.scene_id
        WHERE sh.episode_id = $1
        ORDER BY sc.scene_number, sh.shot_number
      `, [process.argv[1]]);
      process.stdout.write(JSON.stringify(r.rows));
      await pool.end();
    })();
    """
    out = subprocess.check_output(["node", "-e", js, ep_id], cwd=str(ROOT), text=True)
    return json.loads(out)


def update_db_keyframes(updates: list[dict]):
    if not updates:
        return
    js = r"""
    const fs = require('fs');
    const { Pool } = require('pg');
    const updates = JSON.parse(fs.readFileSync(0, 'utf-8'));
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      for (const u of updates) {
        await pool.query(
          "UPDATE shots SET keyframes_json = $1::jsonb, storyboard_image_path = $2 WHERE id = $3",
          [JSON.stringify(u.kfs), u.firstImg, u.id]
        );
      }
      await pool.end();
    })().catch((e) => { console.error(e); process.exit(1); });
    """
    subprocess.run(["node", "-e", js], input=json.dumps(updates), text=True, cwd=str(ROOT), check=True)


def api_gallery(token: str, category: str, sub: str, q: str) -> list[dict]:
    params = {"category": category, "q": q, "limit": "400"}
    if sub:
        params["sub"] = sub
    url = f"{CLOUD_URL}/api/gallery?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return data.get("items") or []


def download_r2(token: str, r2_key: str, dest: Path, min_bytes: int) -> bool:
    if dest.exists() and dest.stat().st_size >= min_bytes:
        return True
    dest.parent.mkdir(parents=True, exist_ok=True)
    url = f"{CLOUD_URL}/api/r2/object/{urllib.parse.quote(r2_key, safe='/')}"
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "User-Agent": UA})
            with urllib.request.urlopen(req, timeout=120) as resp:
                buf = resp.read()
            if len(buf) < min_bytes:
                return False
            tmp = dest.with_suffix(dest.suffix + ".tmp")
            tmp.write_bytes(buf)
            os.replace(tmp, dest)
            return True
        except Exception:
            if attempt == 3:
                return False
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", type=int, required=True, choices=list(EPISODE_IDS.keys()))
    ap.add_argument("--kind", choices=["kf", "vid", "both"], default="both")
    ap.add_argument("--scenes", default="", help="Optional scene ranges e.g. 11-15,17-23")
    ap.add_argument("--workers", type=int, default=16)
    args = ap.parse_args()

    token = (os.environ.get("WORKER_API_TOKEN") or "").strip()
    if not token:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        try:
            import transfer_episode_via_cloud as tevc
            token = tevc.load_token()
        except Exception:
            token = ""
    if not token:
        print("ERROR: WORKER_API_TOKEN required", file=sys.stderr)
        sys.exit(1)

    ep = args.episode
    ep_id = EPISODE_IDS[ep]
    scene_filter = parse_scenes(args.scenes)
    shots = fetch_db_shots(ep_id)
    shot_map = {}
    scenes_present = set()
    for row in shots:
        sc = int(row["scene_number"])
        sh = int(row["shot_number"])
        if scene_filter is not None and sc not in scene_filter:
            continue
        shot_map[(sc, sh)] = row
        scenes_present.add(sc)

    print(f"[Hydrate Part {ep}] Target scenes={sorted(scenes_present)} ({len(shot_map)} shots), kind={args.kind}", flush=True)

    KF_DIR.mkdir(parents=True, exist_ok=True)
    BEATS_DIR.mkdir(parents=True, exist_ok=True)

    manifest_p = PROJ_DIR / f"_part{ep}_cloud_queue_manifest.json"
    manifest = json.loads(manifest_p.read_text(encoding="utf-8")) if manifest_p.exists() else {"kfJobs": {}, "vidJobs": {}, "wavDurCache": {}}
    manifest.setdefault("kfJobs", {})
    manifest.setdefault("vidJobs", {})
    manifest.setdefault("wavDurCache", {})

    kf_found = {}   # (sc, sh, idx0) -> (r2_key, job_id, label, total)
    vid_found = {}  # (sc, sh, idx0) -> (r2_key, job_id, label, total)

    for sc in sorted(scenes_present):
        q_str = f"Part {ep} · Sc{sc} "
        if args.kind in ("kf", "both"):
            for it in api_gallery(token, "assets", "", q_str):
                title = str(it.get("title") or "")
                r2_key = str(it.get("r2_key") or "")
                m = LABEL_RE.search(title)
                if not m or int(m.group(1)) != ep or int(m.group(2)) != sc or m.group(4).upper() != "KF":
                    continue
                if "/cloud_renders/" not in r2_key or not r2_key.endswith(".png"):
                    continue
                sh_num = int(m.group(3))
                idx0 = int(m.group(5)) - 1
                total = int(m.group(6))
                if (sc, sh_num) in shot_map and (sc, sh_num, idx0) not in kf_found:
                    job_id = Path(r2_key).stem
                    kf_found[(sc, sh_num, idx0)] = (r2_key, job_id, title, total)

        if args.kind in ("vid", "both"):
            for it in api_gallery(token, "labs", "raw_beats", q_str):
                title = str(it.get("title") or "")
                r2_key = str(it.get("r2_key") or "")
                m = LABEL_RE.search(title)
                if not m or int(m.group(1)) != ep or int(m.group(2)) != sc or m.group(4).upper() != "LTX":
                    continue
                if "/cloud_renders/" not in r2_key or not r2_key.endswith(".mp4"):
                    continue
                sh_num = int(m.group(3))
                idx0 = int(m.group(5)) - 1
                total = int(m.group(6))
                if (sc, sh_num) in shot_map and (sc, sh_num, idx0) not in vid_found:
                    job_id = Path(r2_key).stem
                    vid_found[(sc, sh_num, idx0)] = (r2_key, job_id, title, total)

    print(f"[Hydrate Part {ep}] Discovered in R2: {len(kf_found)} KFs, {len(vid_found)} LTX beats", flush=True)

    # Download KFs in parallel
    kf_tasks = []
    for (sc, sh_num, idx0), (r2_key, job_id, title, total) in sorted(kf_found.items()):
        shot_id = shot_map[(sc, sh_num)]["id"]
        fn = f"kf_ep{ep}_{shot_id}_{idx0}_rtx.png"
        dest = KF_DIR / fn
        rel = f"projects/{PROJ_ID}/keyframes/{fn}"
        kf_tasks.append((sc, sh_num, idx0, shot_id, r2_key, job_id, title, total, dest, rel))

    kf_ok = 0
    if kf_tasks:
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            futs = {ex.submit(download_r2, token, t[4], t[8], 15_000): t for t in kf_tasks}
            for fut in concurrent.futures.as_completed(futs):
                t = futs[fut]
                if fut.result():
                    kf_ok += 1
                    sc, sh_num, idx0, shot_id, r2_key, job_id, title, total, dest, rel = t
                    manifest["kfJobs"][f"{shot_id}:kf:{idx0}"] = {
                        "jobId": job_id,
                        "outAbs": str(dest),
                        "relPath": rel,
                        "label": title,
                        "done": True,
                    }
        print(f"[Hydrate Part {ep}] Downloaded/verified {kf_ok}/{len(kf_tasks)} KFs", flush=True)

        # Update Postgres keyframes_json for hydrated shots
        by_shot = {}
        for t in kf_tasks:
            sc, sh_num, idx0, shot_id, r2_key, job_id, title, total, dest, rel = t
            if dest.exists() and dest.stat().st_size >= 15_000:
                by_shot.setdefault((sc, sh_num), {})[idx0] = (rel, total)

        db_updates = []
        for (sc, sh_num), idx_map in by_shot.items():
            row = shot_map[(sc, sh_num)]
            shot_id = row["id"]
            kfs = list(row["keyframes_json"] or []) if isinstance(row["keyframes_json"], list) else []
            max_need = max(max(idx_map.keys()) + 1, max(v[1] for v in idx_map.values()))
            while len(kfs) < max_need:
                kfs.append({"id": f"kf_{shot_id}_{len(kfs)}", "prompt": "", "imagePath": "", "status": "pending"})
            for idx0, (rel, _) in idx_map.items():
                kfs[idx0]["imagePath"] = rel
                kfs[idx0]["status"] = "ready"
            first_img = kfs[0].get("imagePath") or row.get("storyboard_image_path") or ""
            db_updates.append({"id": shot_id, "kfs": kfs, "firstImg": first_img})
        update_db_keyframes(db_updates)
        print(f"[Hydrate Part {ep}] Updated keyframes_json in Postgres for {len(db_updates)} shots", flush=True)

    # Download LTX beats in parallel
    vid_tasks = []
    for (sc, sh_num, idx0), (r2_key, job_id, title, total) in sorted(vid_found.items()):
        shot_id = shot_map[(sc, sh_num)]["id"]
        dest = BEATS_DIR / shot_id / f"beat_{idx0}.mp4"
        vid_tasks.append((sc, sh_num, idx0, shot_id, r2_key, job_id, title, total, dest))

    vid_ok = 0
    if vid_tasks:
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            futs = {ex.submit(download_r2, token, t[4], t[8], 25_000): t for t in vid_tasks}
            done_i = 0
            for fut in concurrent.futures.as_completed(futs):
                done_i += 1
                t = futs[fut]
                if fut.result():
                    vid_ok += 1
                    sc, sh_num, idx0, shot_id, r2_key, job_id, title, total, dest = t
                    manifest["vidJobs"][f"{shot_id}:vid:{idx0}"] = {
                        "jobId": job_id,
                        "outAbs": str(dest),
                        "label": title,
                        "done": True,
                    }
                if done_i % 100 == 0 or done_i == len(vid_tasks):
                    print(f"  [Part {ep} LTX] {done_i}/{len(vid_tasks)} processed ({vid_ok} ok)...", flush=True)

    manifest_p.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"[Hydrate Part {ep}] COMPLETE! Saved manifest {manifest_p.name} (KFs={kf_ok}, LTX={vid_ok}).", flush=True)


if __name__ == "__main__":
    main()
