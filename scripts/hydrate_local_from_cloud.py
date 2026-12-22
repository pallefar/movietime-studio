#!/usr/bin/env python3
"""
Hydrate a fresh or active Local MovieTime Studio PostgreSQL database from Cloud Studio (studio.chroniclesofarda.com).

Pulls project metadata, all episodes, non-locked cast profiles (never overwriting `locked = TRUE` characters),
and Launch Kit `uploaded_ledger.json` via Bearer WORKER_API_TOKEN.

Usage:
  WORKER_API_TOKEN=... python3 scripts/hydrate_local_from_cloud.py
"""
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
UA = "MovieTime-Studio-Hydrate/2.10.38"


def fetch_json(url: str, token: str) -> dict:
    req = urllib.request.Request(
        url,
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_launch_ledger(token: str):
    ledger_url = f"{CLOUD_URL}/api/r2/object/projects/{PROJ_ID}/launch_bundle/uploaded_ledger.json"
    local_ledger = ROOT / "data/projects" / PROJ_ID / "youtube_release/uploaded_ledger.json"
    try:
        cloud_data = fetch_json(ledger_url, token)
        if not isinstance(cloud_data, dict):
            return
        local_ledger.parent.mkdir(parents=True, exist_ok=True)
        existing = {}
        if local_ledger.exists():
            try:
                existing = json.loads(local_ledger.read_text(encoding="utf-8"))
            except Exception:
                existing = {}
        merged_uploaded = {
            **(existing.get("uploaded") if isinstance(existing.get("uploaded"), dict) else {}),
            **(cloud_data.get("uploaded") if isinstance(cloud_data.get("uploaded"), dict) else {}),
        }
        if merged_uploaded:
            merged = {**existing, **cloud_data, "uploaded": merged_uploaded}
            local_ledger.write_text(json.dumps(merged, indent=2), encoding="utf-8")
            print(f"Synced launch uploaded_ledger.json ({len(merged_uploaded)} published entries).")
    except Exception as exc:
        print(f"Notice: Could not sync launch_bundle/uploaded_ledger.json ({exc}).")


def upsert_into_postgres(dash: dict):
    js = r"""
    const fs = require('fs');
    const crypto = require('crypto');
    const { Pool } = require('pg');
    const data = JSON.parse(fs.readFileSync(0, 'utf-8'));
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });

    (async () => {
      const projects = data.projects || [];
      for (const p of projects) {
        await pool.query(
          `INSERT INTO projects (id, title, author, logline, aspect_ratio, stage)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title,
             author = EXCLUDED.author,
             logline = EXCLUDED.logline,
             aspect_ratio = EXCLUDED.aspect_ratio,
             stage = EXCLUDED.stage,
             updated_at = NOW()`,
          [p.id, p.title || 'Chronicles of Arda', p.author || 'J.R.R. Tolkien', p.logline || '', p.aspect_ratio || '16:9', p.stage || 'production']
        );
      }
      const episodes = data.episodes || [];
      for (const e of episodes) {
        await pool.query(
          `INSERT INTO episodes (id, project_id, episode_number, title, logline, status)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title,
             logline = EXCLUDED.logline,
             status = EXCLUDED.status`,
          [e.id, e.project_id, Number(e.episode_number || 1), e.title || '', e.logline || '', e.status || 'draft']
        );
      }

      const castProfiles = data.castProfiles || [];
      let castUpdated = 0;
      for (const c of castProfiles) {
        const name = String(c.name || '').trim();
        if (!name) continue;
        const pid = String(c.project_id || '5c5af5a5-878c-466f-b648-4421502771f7');
        const existing = await pool.query(
          'SELECT id, locked FROM characters WHERE project_id = $1 AND LOWER(name) = LOWER($2) LIMIT 1',
          [pid, name]
        );
        if (existing.rows.length > 0) {
          if (existing.rows[0].locked) continue;
          await pool.query(
            `UPDATE characters
             SET role = COALESCE(NULLIF($2, ''), role),
                 bio = COALESCE(NULLIF($3, ''), bio),
                 prompt_dna = COALESCE(NULLIF($4, ''), prompt_dna),
                 wardrobe = COALESCE(NULLIF($5, ''), wardrobe)
             WHERE id = $1`,
            [existing.rows[0].id, c.role || '', c.bio || '', c.prompt_dna || '', c.wardrobe || '']
          );
          castUpdated++;
        } else {
          const cid = c.id || crypto.randomUUID();
          await pool.query(
            `INSERT INTO characters (id, project_id, name, role, bio, prompt_dna, wardrobe, locked)
             VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)
             ON CONFLICT (id) DO NOTHING`,
            [cid, pid, name, c.role || 'Supporting', c.bio || '', c.prompt_dna || '', c.wardrobe || '']
          );
          castUpdated++;
        }
      }

      console.log(`Hydrated ${projects.length} project(s), ${episodes.length} episode(s), and ${castUpdated} unlocked cast profile(s) into local PostgreSQL.`);
      await pool.end();
    })().catch((err) => {
      console.error(err);
      process.exit(1);
    });
    """
    subprocess.run(["node", "-e", js], input=json.dumps(dash), text=True, cwd=str(ROOT), check=True)


def main():
    token = os.environ.get("WORKER_API_TOKEN", "").strip()
    if not token:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        try:
            import transfer_episode_via_cloud as tevc
            token = tevc.load_token()
        except Exception:
            token = ""
    if not token:
        print("ERROR: Set WORKER_API_TOKEN in the environment before running hydrate_local_from_cloud.py.", file=sys.stderr)
        sys.exit(1)
    dash = fetch_json(f"{CLOUD_URL}/api/dashboard", token)
    upsert_into_postgres(dash)
    download_launch_ledger(token)
    workers = dash.get("workers") or []
    print(f"Cloud workers visible: {len(workers)}")
    for w in workers:
        print(f"  - {w.get('worker_name') or w.get('worker_id')} ({w.get('backend')}, v{w.get('version')}, last_seen={w.get('last_seen_at')})")


if __name__ == "__main__":
    main()
