#!/usr/bin/env python3
"""
Transfer Episode 5 (Part V: Beren & Lúthien) PostgreSQL rows + locked canon `dlg_*.wav`
audio safely through Cloud Studio R2 (chunked <= 45 MB per PUT so it never hits CF 100 MB cap).

Step 1 — Run ONCE on the Mac (or machine holding original Part V Postgres + `data/`):
  WORKER_API_TOKEN=... python3 scripts/transfer_part5_via_cloud.py --push

Step 2 — Run HERE on this Cloud VM (or Windows RTX 3090 PC):
  WORKER_API_TOKEN=... python3 scripts/transfer_part5_via_cloud.py --pull

After `--pull`, this machine has 100% of Part V's scenes, 183 shots, characters, locations,
and locked canon `dlg_*.wav` voices — ready to run `scripts/run_part5_full_pipeline.py`!
"""
import argparse
import io
import json
import os
import subprocess
import sys
import tarfile
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
EP5_ID = "3edf4a79-e072-4768-96a1-07ce1772d199"
DATA_DIR = ROOT / "data"
R2_PREFIX = f"projects/{PROJ_ID}/migrations/part5_canon"
CHUNK_BYTES = 45 * 1024 * 1024
UA = "MovieTime-Part5-Transfer/1.0"


def load_token() -> str:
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
    raise RuntimeError("WORKER_API_TOKEN not set and companion_secrets.json not found.")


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


def export_pg_part5() -> dict:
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
    out = subprocess.check_output(["node", "-e", js, PROJ_ID, EP5_ID], cwd=str(ROOT), text=True)
    return json.loads(out)


def import_pg_part5(bundle: dict):
    js = r"""
    const fs = require('fs');
    const { Pool } = require('pg');
    const b = JSON.parse(fs.readFileSync(0, 'utf-8'));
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
      console.log(`Restored Part V Postgres: ${nLoc} locations, ${nChar} characters, ${nSc} scenes, ${nSh} shots.`);
      await pool.end();
    })().catch((e) => { console.error(e); process.exit(1); });
    """
    subprocess.run(["node", "-e", js], input=json.dumps(bundle), text=True, cwd=str(ROOT), check=True)


def cmd_push(token: str):
    bundle = export_pg_part5()
    shots = bundle.get("shots") or []
    if not shots:
        raise RuntimeError("No Part V shots found in local PostgreSQL!")
    print(f"Exported Part V DB: {len(bundle['scenes'])} scenes, {len(shots)} shots.", flush=True)

    # Collect all locked canon audio paths referenced by Part V shots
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

    print(f"Packing {len(rel_files)} locked canon audio/keyframe files into tar.gz...", flush=True)
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", compresslevel=6) as tf:
        db_bytes = json.dumps(bundle).encode("utf-8")
        ti = tarfile.TarInfo("part5_db.json")
        ti.size = len(db_bytes)
        tf.addfile(ti, io.BytesIO(db_bytes))
        for rel in sorted(rel_files):
            tf.add(str(DATA_DIR / rel), arcname=f"data/{rel}")

    raw = buf.getvalue()
    chunks = []
    for idx in range(0, len(raw), CHUNK_BYTES):
        part = raw[idx : idx + CHUNK_BYTES]
        ckey = f"{R2_PREFIX}/chunk_{len(chunks):03d}.bin"
        put_r2(ckey, part, token)
        chunks.append({"key": ckey, "size": len(part)})
        print(f"  Uploaded {ckey} ({len(part) // (1024*1024)} MB)", flush=True)

    manifest = {
        "episodeId": EP5_ID,
        "shotCount": len(shots),
        "fileCount": len(rel_files),
        "totalBytes": len(raw),
        "chunks": chunks,
    }
    put_r2(f"{R2_PREFIX}/manifest.json", json.dumps(manifest, indent=2).encode("utf-8"), token, "application/json")
    print(f"DONE! Part V canon bundle ({len(raw)//(1024*1024)} MB, {len(chunks)} chunks) pushed to Cloud Studio R2!", flush=True)


def cmd_pull(token: str):
    manifest = json.loads(get_r2(f"{R2_PREFIX}/manifest.json", token).decode("utf-8"))
    print(f"Pulling Part V canon bundle ({manifest['shotCount']} shots, {manifest['fileCount']} files, {len(manifest['chunks'])} chunks)...", flush=True)
    buf = io.BytesIO()
    for ch in manifest["chunks"]:
        data = get_r2(ch["key"], token)
        buf.write(data)
        print(f"  Downloaded {ch['key']} ({len(data)//(1024*1024)} MB)", flush=True)

    buf.seek(0)
    db_bundle = None
    extracted = 0
    with tarfile.open(fileobj=buf, mode="r:gz") as tf:
        for m in tf.getmembers():
            if m.name == "part5_db.json":
                db_bundle = json.loads(tf.extractfile(m).read().decode("utf-8"))
            elif m.name.startswith("data/") and m.isfile():
                rel = m.name[len("data/"):].lstrip("/")
                if ".." in Path(rel).parts:
                    continue
                dest = DATA_DIR / rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(tf.extractfile(m).read())
                extracted += 1
    if not db_bundle:
        raise RuntimeError("part5_db.json missing from archive!")
    import_pg_part5(db_bundle)
    print(f"DONE! Extracted {extracted} canon audio/keyframe files into {DATA_DIR} and hydrated PostgreSQL!", flush=True)


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--push", action="store_true", help="Push Part V Postgres rows + canon dlg_*.wav to Cloud Studio R2")
    g.add_argument("--pull", action="store_true", help="Pull Part V Postgres rows + canon dlg_*.wav from Cloud Studio R2 into this machine")
    args = ap.parse_args()
    tok = load_token()
    if args.push:
        cmd_push(tok)
    else:
        cmd_pull(tok)


if __name__ == "__main__":
    main()
