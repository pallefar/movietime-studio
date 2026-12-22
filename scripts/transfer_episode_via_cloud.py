#!/usr/bin/env python3
"""
Universal Episode Canon Transfer via Cloud Studio R2 (Parts 5–9)
Exports or restores any episode's PostgreSQL rows + locked canon `dlg_*.wav` audio + keyframes
safely through Cloud Studio R2 (chunked <= 45 MB per PUT so it never hits Cloudflare's 100 MB cap).

Examples:
  # Push Parts 7, 8, 9 canon from the Mac holding original Postgres + data/:
  python3 scripts/transfer_episode_via_cloud.py --all-remaining --push

  # Pull Part 7 (or Parts 7, 8, 9) into this Cloud VM or Windows RTX 3090 PC:
  python3 scripts/transfer_episode_via_cloud.py --episode 7 --pull
  python3 scripts/transfer_episode_via_cloud.py --all-remaining --pull
"""
import argparse
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
DATA_DIR = ROOT / "data"
CHUNK_BYTES = 45 * 1024 * 1024
UA = "MovieTime-Episode-Transfer/2.10"

EPISODE_IDS = {
    5: "3edf4a79-e072-4768-96a1-07ce1772d199",
    6: "fff70e6b-7d76-4cbc-8b90-c8a2ebca280d",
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
    raise RuntimeError("WORKER_API_TOKEN not set and no companion token config found.")


def load_db_env() -> dict:
    env = os.environ.copy()
    if "DATABASE_URL" not in env:
        env_p = ROOT / ".env"
        if env_p.exists():
            for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
                if ln.strip().startswith("DATABASE_URL="):
                    env["DATABASE_URL"] = ln.split("=", 1)[1].strip().strip('"').strip("'")
                    break
    return env


def put_r2(key: str, data: bytes, token: str, content_type: str = "application/octet-stream"):
    qs = urllib.parse.urlencode({"key": key, "projectId": PROJ_ID, "title": key.split("/")[-1]})
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/upload?{qs}",
        data=data,
        headers={"Authorization": f"Bearer {token}", "Content-Type": content_type, "User-Agent": UA},
        method="PUT",
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        return json.loads(resp.read().decode("utf-8"))


def get_r2(key: str, token: str) -> bytes:
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/object/{key}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        return resp.read()


def export_pg_episode(ep_id: str) -> dict:
    js = r"""
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      const [proj, eps, locs, chars, scenes, shots] = await Promise.all([
        pool.query("SELECT * FROM projects WHERE id = $1", [process.argv[1]]),
        pool.query("SELECT * FROM episodes WHERE id = $1", [process.argv[2]]),
        pool.query("SELECT * FROM locations WHERE project_id = $1", [process.argv[1]]),
        pool.query("SELECT * FROM characters WHERE project_id = $1", [process.argv[1]]),
        pool.query("SELECT * FROM scenes WHERE episode_id = $1 ORDER BY scene_number", [process.argv[2]]),
        pool.query("SELECT * FROM shots WHERE episode_id = $1 ORDER BY shot_number", [process.argv[2]]),
      ]);
      process.stdout.write(JSON.stringify({
        project: proj.rows[0] || null,
        episode: eps.rows[0] || null,
        locations: locs.rows,
        characters: chars.rows,
        scenes: scenes.rows,
        shots: shots.rows,
      }));
      await pool.end();
    })();
    """
    out = subprocess.check_output(["node", "-e", js, PROJ_ID, ep_id], cwd=str(ROOT), env=load_db_env(), text=True)
    return json.loads(out)


def import_pg_episode(ep_num: int, bundle: dict):
    js = r"""
    const fs = require('fs');
    const { Pool } = require('pg');
    const b = JSON.parse(fs.readFileSync(0, 'utf-8'));
    const epNum = process.argv[1];
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });

    async function upsertTable(table, rows, conflictCol = 'id') {
      if (!rows || !rows.length) return 0;
      const colsRes = await pool.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1",
        [table]
      );
      const validCols = new Set(colsRes.rows.map((r) => r.column_name));
      let count = 0;
      for (const row of rows) {
        if (!row) continue;
        const keys = Object.keys(row).filter((k) => validCols.has(k));
        const vals = keys.map((k) => {
          const v = row[k];
          return (v !== null && typeof v === 'object' && !(v instanceof Date)) ? JSON.stringify(v) : v;
        });
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
        const updates = keys.filter((k) => k !== conflictCol).map((k) => `"${k}" = EXCLUDED."${k}"`).join(', ');
        const sql = `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(', ')}) VALUES (${placeholders}) ON CONFLICT ("${conflictCol}") DO UPDATE SET ${updates}`;
        await pool.query(sql, vals);
        count++;
      }
      return count;
    }

    (async () => {
      if (b.project) await upsertTable('projects', [b.project]);
      if (b.episode) await upsertTable('episodes', [b.episode]);
      const nLoc = await upsertTable('locations', b.locations || []);
      const nChar = await upsertTable('characters', b.characters || []);
      const nSc = await upsertTable('scenes', b.scenes || []);
      const nSh = await upsertTable('shots', b.shots || []);
      console.log(`Restored Part ${epNum} Postgres: ${nLoc} locations, ${nChar} characters, ${nSc} scenes, ${nSh} shots.`);
      await pool.end();
    })().catch((e) => { console.error(e); process.exit(1); });
    """
    subprocess.run(["node", "-e", js, str(ep_num)], input=json.dumps(bundle), text=True, cwd=str(ROOT), env=load_db_env(), check=True)


def cmd_push(ep_num: int, token: str):
    ep_id = EPISODE_IDS[ep_num]
    r2_prefix = f"projects/{PROJ_ID}/migrations/part{ep_num}_canon"
    bundle = export_pg_episode(ep_id)
    shots = bundle.get("shots") or []
    if not shots:
        raise RuntimeError(f"No Part {ep_num} shots found in local PostgreSQL!")
    print(f"[Part {ep_num}] Exported DB: {len(bundle['scenes'])} scenes, {len(shots)} shots.", flush=True)

    rel_files = set()
    for sh in shots:
        dlg = sh.get("dialogue_json") or []
        if isinstance(dlg, str):
            try:
                dlg = json.loads(dlg)
            except Exception:
                dlg = []
        for d in dlg:
            ap = str(d.get("audioPath") or d.get("audio_path") or "").lstrip("/")
            if ap and (DATA_DIR / ap).exists():
                rel_files.add(ap)
        kfs = sh.get("keyframes_json") or []
        if isinstance(kfs, str):
            try:
                kfs = json.loads(kfs)
            except Exception:
                kfs = []
        for kf in kfs:
            ip = str(kf.get("imagePath") or "").lstrip("/")
            if ip and (DATA_DIR / ip).exists():
                rel_files.add(ip)

    print(f"[Part {ep_num}] Packing {len(rel_files)} canon audio/keyframe files into tar.gz...", flush=True)
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", compresslevel=6) as tf:
        db_bytes = json.dumps(bundle).encode("utf-8")
        ti = tarfile.TarInfo(f"part{ep_num}_db.json")
        ti.size = len(db_bytes)
        tf.addfile(ti, io.BytesIO(db_bytes))
        for rel in sorted(rel_files):
            tf.add(str(DATA_DIR / rel), arcname=f"data/{rel}")

    raw = buf.getvalue()
    chunks = []
    for idx in range(0, len(raw), CHUNK_BYTES):
        part = raw[idx : idx + CHUNK_BYTES]
        ckey = f"{r2_prefix}/chunk_{len(chunks):03d}.bin"
        put_r2(ckey, part, token)
        chunks.append({"key": ckey, "size": len(part)})
        print(f"  Uploaded {ckey} ({len(part) // (1024 * 1024)} MB)", flush=True)

    manifest = {
        "episodeNumber": ep_num,
        "episodeId": ep_id,
        "shotCount": len(shots),
        "fileCount": len(rel_files),
        "totalBytes": len(raw),
        "chunks": chunks,
    }
    put_r2(f"{r2_prefix}/manifest.json", json.dumps(manifest, indent=2).encode("utf-8"), token, "application/json")
    print(f"[Part {ep_num}] DONE! Pushed {len(raw) // (1024 * 1024)} MB ({len(chunks)} chunks) to Cloud Studio R2.", flush=True)


def cmd_pull(ep_num: int, token: str) -> bool:
    r2_prefix = f"projects/{PROJ_ID}/migrations/part{ep_num}_canon"
    try:
        manifest = json.loads(get_r2(f"{r2_prefix}/manifest.json", token).decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            print(f"[Part {ep_num}] Not found in Cloud Studio R2 yet ({r2_prefix}/manifest.json -> 404).", flush=True)
            return False
        raise
    print(
        f"[Part {ep_num}] Pulling canon bundle ({manifest.get('shotCount')} shots, "
        f"{manifest.get('fileCount')} files, {len(manifest.get('chunks', []))} chunks)...",
        flush=True,
    )
    buf = io.BytesIO()
    for ch in manifest["chunks"]:
        data = get_r2(ch["key"], token)
        buf.write(data)
        print(f"  Downloaded {ch['key']} ({len(data) // (1024 * 1024)} MB)", flush=True)

    buf.seek(0)
    db_bundle = None
    extracted = 0
    expected_json = f"part{ep_num}_db.json"
    with tarfile.open(fileobj=buf, mode="r:gz") as tf:
        for m in tf.getmembers():
            if m.name == expected_json or (m.name.endswith("_db.json") and "/" not in m.name):
                db_bundle = json.loads(tf.extractfile(m).read().decode("utf-8"))
            elif m.name.startswith("data/") and m.isfile():
                rel = m.name[len("data/") :].lstrip("/")
                if ".." in Path(rel).parts:
                    continue
                dest = DATA_DIR / rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(tf.extractfile(m).read())
                extracted += 1
    if not db_bundle:
        raise RuntimeError(f"{expected_json} missing from archive!")
    import_pg_episode(ep_num, db_bundle)
    print(f"[Part {ep_num}] DONE! Extracted {extracted} locked canon files into {DATA_DIR} and hydrated PostgreSQL.", flush=True)
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", type=int, choices=list(EPISODE_IDS.keys()), default=0)
    ap.add_argument("--all-remaining", action="store_true", help="Transfer Parts 7, 8, and 9")
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--push", action="store_true")
    g.add_argument("--pull", action="store_true")
    args = ap.parse_args()
    episodes = [7, 8, 9] if args.all_remaining else ([args.episode] if args.episode else [])
    if not episodes:
        ap.error("Specify --episode 5..9 or --all-remaining")
    tok = load_token()
    ok_any = False
    for ep in episodes:
        if args.push:
            cmd_push(ep, tok)
            ok_any = True
        else:
            if cmd_pull(ep, tok):
                ok_any = True
    if not ok_any and args.pull:
        sys.exit(2)


if __name__ == "__main__":
    main()
