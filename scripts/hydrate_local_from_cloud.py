#!/usr/bin/env python3
"""
Hydrate a fresh Local MovieTime Studio PostgreSQL database from Cloud Studio (studio.chroniclesofarda.com).

Pulls project metadata, all 9 episodes, and cast profiles via Bearer WORKER_API_TOKEN
so a new machine (or cloud devbox) immediately mirrors the Chronicles of Arda workspace.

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
UA = "MovieTime-Studio-Hydrate/1.0"


def fetch_dashboard(token: str) -> dict:
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/dashboard",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def upsert_into_postgres(dash: dict):
    js = r"""
    const fs = require('fs');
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
      console.log(`Hydrated ${projects.length} project(s) and ${episodes.length} episode(s) into local PostgreSQL.`);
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
        print("ERROR: Set WORKER_API_TOKEN in the environment before running hydrate_local_from_cloud.py.", file=sys.stderr)
        sys.exit(1)
    dash = fetch_dashboard(token)
    upsert_into_postgres(dash)
    workers = dash.get("workers") or []
    print(f"Cloud workers visible: {len(workers)}")
    for w in workers:
        print(f"  - {w.get('worker_name') or w.get('worker_id')} ({w.get('backend')}, v{w.get('version')}, last_seen={w.get('last_seen_at')})")


if __name__ == "__main__":
    main()
