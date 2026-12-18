#!/usr/bin/env python3
"""
Hands-Free Part VII Completion, Packaging, Cloud Studio R2 Sync & YouTube Publisher Daemon.
Monitors PostgreSQL until Part 7A (Sc03-09), Part 7B (Sc11-15), and Part 7C (Sc17-23)
have 100% of shots muxed by rtx_final_parts_orchestrator.py, then immediately:
  1. Packages each ready act (7A -> 7B -> 7C) + its 4 vertical 9:16 Shorts via package_part7.py
     (-14 LUFS + orchestral bed, 18s prestige intro, CTR thumbnail, English SRT, QA Gate).
  2. Syncs each packaged deliverable to Cloud Studio R2 via sync_studio_to_cloud.py.
  3. Uploads Part 7A, 7B, 7C + all 12 Shorts to YouTube (Chronicles of Arda, public,
     custom thumbnails, SRT captions, Series Playlist PLZKDzNUQJEVY, Hour-1 pinned comments)
     via upload_part7_youtube.py.
  4. Updates scripts/ecosystem_links.py with the published Part 7A/7B/7C YouTube URLs and
     writes a final status JSON to youtube_release/part7_publish_summary.json.
"""
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
REL = DATA / "projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
EP7_ID = "f933471d-0802-4142-89aa-75f30f41538b"
STATE_F = REL / "part7_uploaded_state.json"
SUMMARY_F = REL / "part7_publish_summary.json"

ACTS = [
    ("7a", "part7a", 3, 9, "part7a_ruin_of_doriath_nauglamir_thingol", "The_Silmarillion_Part_7A_Ruin_of_Doriath_Nauglamir_1080p.mp4"),
    ("7b", "part7b", 11, 15, "part7b_tuor_and_fall_of_gondolin", "The_Silmarillion_Part_7B_Fall_of_Gondolin_Glorfindel_1080p.mp4"),
    ("7c", "part7c", 17, 23, "part7c_voyage_of_earendil_war_of_wrath", "The_Silmarillion_Part_7C_Earendil_War_of_Wrath_1080p.mp4"),
]


def load_env() -> dict:
    env = os.environ.copy()
    env_p = ROOT / ".env"
    if env_p.exists():
        for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            ln = ln.strip()
            if not ln or ln.startswith("#") or "=" not in ln:
                continue
            k, v = ln.split("=", 1)
            k = k.strip()
            if k and k not in env:
                env[k] = v.strip().strip('"').strip("'")
    return env


def act_shot_progress(env: dict) -> dict:
    js = r"""
    const fs = require('fs'), path = require('path'), { Pool } = require('pg');
    const DATA = path.join(process.cwd(), 'data');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      const r = await pool.query(`
        SELECT sc.scene_number AS sc, sc.heading, sh.video_path
        FROM shots sh JOIN scenes sc ON sc.id = sh.scene_id
        WHERE sh.episode_id = $1
      `, [process.argv[1]]);
      await pool.end();
      const out = { '7a': [0, 0], '7b': [0, 0], '7c': [0, 0] };
      for (const row of r.rows) {
        if (String(row.heading || '').toUpperCase().includes('CHAPTER CUT-OVER')) continue;
        const sc = Number(row.sc);
        const tag = (sc >= 3 && sc <= 9) ? '7a' : (sc >= 11 && sc <= 15) ? '7b' : (sc >= 17 && sc <= 23) ? '7c' : null;
        if (!tag) continue;
        out[tag][1]++;
        const rel = String(row.video_path || '').replace(/^\/+/, '');
        if (rel) {
          try {
            if (fs.statSync(path.join(DATA, rel)).size > 50000) out[tag][0]++;
          } catch {}
        }
      }
      process.stdout.write(JSON.stringify(out));
    })();
    """
    raw = subprocess.check_output(["node", "-e", js, EP7_ID], cwd=str(ROOT), env=env, text=True, timeout=25)
    return json.loads(raw)


def update_ecosystem_links_with_part7(state: dict):
    eco_p = ROOT / "scripts/ecosystem_links.py"
    if not eco_p.exists():
        return
    txt = eco_p.read_text(encoding="utf-8")
    additions = []
    if state.get("part7a") and "Part 7A (" not in txt:
        additions.append(f"• Part 7A (Ruin of Doriath & The Nauglamír): https://youtu.be/{state['part7a']}")
    if state.get("part7b") and "Part 7B (" not in txt:
        additions.append(f"• Part 7B (Tuor & The Fall of Gondolin): https://youtu.be/{state['part7b']}")
    if state.get("part7c") and "Part 7C (" not in txt:
        additions.append(f"• Part 7C (Voyage of Eärendil & War of Wrath): https://youtu.be/{state['part7c']}")
    if not additions:
        return
    anchor = "• 3-Hour Sleep & Study Edition:"
    if anchor in txt:
        txt = txt.replace(anchor, "\n".join(additions) + "\n" + anchor, 1)
        eco_p.write_text(txt, encoding="utf-8")
        print(f"[Part7 Finisher] Updated scripts/ecosystem_links.py with {len(additions)} Part VII YouTube link(s)!", flush=True)


def main():
    env = load_env()
    print("=== Part VII Hands-Free Packaging, R2 Sync & YouTube Publisher Started ===", flush=True)

    while True:
        ts = time.strftime("%H:%M:%S")
        prog = act_shot_progress(env)
        state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
        print(f"[{ts}] Part VII mux progress: 7A={prog['7a'][0]}/{prog['7a'][1]} | 7B={prog['7b'][0]}/{prog['7b'][1]} | 7C={prog['7c'][0]}/{prog['7c'][1]} | YT uploaded={len(state)}", flush=True)

        did_work = False
        # Avoid colliding with an already-running package_part7.py instance
        chk_pkg = subprocess.run(["pgrep", "-f", "scripts/package_part7.py"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if chk_pkg.returncode == 0:
            time.sleep(15)
            continue

        for tag, yt_key, sc_min, sc_max, folder, mp4_name in ACTS:
            ready, total = prog[tag]
            if total == 0 or ready < total:
                continue
            final_mp4 = REL / folder / mp4_name
            if not final_mp4.exists() or final_mp4.stat().st_size < 50_000_000:
                print(f"[{ts}] Packaging Part {tag.upper()} + its 4 Shorts...", flush=True)
                subprocess.run(
                    [sys.executable, "-u", str(ROOT / "scripts/package_part7.py"), "--only", tag, "--workers", "2"],
                    cwd=str(ROOT), env=env, check=False,
                )
                did_work = True

            if final_mp4.exists() and final_mp4.stat().st_size >= 50_000_000 and yt_key not in state:
                print(f"[{ts}] Uploading Part {tag.upper()} feature film to YouTube (public)...", flush=True)
                subprocess.run(
                    [sys.executable, "-u", str(ROOT / "scripts/upload_part7_youtube.py"), "--approved", "--privacy", "public", "--only", yt_key],
                    cwd=str(ROOT), env=env, check=False,
                )
                state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
                update_ecosystem_links_with_part7(state)
                did_work = True

        # Check if all 3 acts are packaged -> upload all 12 Shorts + sync everything to Cloud Studio R2!
        all_acts_ready = all(prog[t][1] > 0 and prog[t][0] >= prog[t][1] for t, *_ in ACTS)
        all_mp4s_built = all((REL / f / m).exists() and (REL / f / m).stat().st_size >= 50_000_000 for _, _, _, _, f, m in ACTS)

        if all_acts_ready and all_mp4s_built:
            # Ensure all 12 Shorts are rendered
            shorts_dir = REL / "part7_shorts_12"
            short_count = len(list(shorts_dir.glob("*.mp4"))) if shorts_dir.exists() else 0
            if short_count < 12:
                print(f"[{ts}] Ensuring all 12 Part VII Shorts are rendered ({short_count}/12)...", flush=True)
                subprocess.run(
                    [sys.executable, "-u", str(ROOT / "scripts/package_part7.py"), "--only", "all", "--workers", "2"],
                    cwd=str(ROOT), env=env, check=False,
                )

            # Sync all Part VII release files to Cloud Studio R2
            print(f"[{ts}] Syncing Part VII Trilogy + 12 Shorts to Cloud Studio R2...", flush=True)
            subprocess.run(
                [sys.executable, "-u", str(ROOT / "scripts/sync_studio_to_cloud.py"), "--batch", "60"],
                cwd=str(ROOT), env=env, check=False,
            )

            # Upload all remaining features & Shorts to YouTube (resumes gracefully on quota!)
            state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
            if len(state) < 15:
                print(f"[{ts}] Uploading Part VII remaining features & Shorts to YouTube ({len(state)}/15 done)...", flush=True)
                subprocess.run(
                    [sys.executable, "-u", str(ROOT / "scripts/upload_part7_youtube.py"), "--approved", "--privacy", "public", "--only", "all"],
                    cwd=str(ROOT), env=env, check=False,
                )
                state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
                update_ecosystem_links_with_part7(state)

            summary = {
                "completedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "muxProgress": prog,
                "uploadedCount": len(state),
                "uploaded": state,
                "remainingShorts": [f"short_{i:02d}" for i in range(1, 13) if f"short_{i:02d}" not in state],
            }
            SUMMARY_F.write_text(json.dumps(summary, indent=2), encoding="utf-8")
            print(f"[{ts}] === PART VII FULL PACKAGING + R2 SYNC + YOUTUBE PUBLISH COMPLETE ({len(state)}/15 uploaded) ===", flush=True)
            break

        if not did_work:
            time.sleep(45)


if __name__ == "__main__":
    main()
