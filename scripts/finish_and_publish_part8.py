#!/usr/bin/env python3
"""
Hands-Free Part VIII (*Akallabêth — The Downfall of Númenor*) Completion,
Packaging, Cloud Studio R2 Sync & YouTube Publisher Daemon.

Loops cleanly until Part 8A (Sc03-08), Part 8B (Sc09-13), and Part 8C (Sc14-18)
are 100% rendered, muxed, packaged, QA-verified, synced to R2, and uploaded to YouTube:
  1. Runs cloud_batch_episode.mjs --episode 8 --backend any to collect finished LTX beats
     from Cloud Studio R2 and mux 1080p24 shots with locked canon dlg_*.wav audio untouched.
  2. Immediately packages each completed act (8A -> 8B -> 8C) + its 4 vertical 9:16 Shorts
     via scripts/package_part8.py (-14 LUFS + orchestral bed, 18s prestige intro, CTR thumb,
     English SRT, mandatory Pre-Upload QA Gate).
  3. Uploads Part 8A, 8B, 8C + all 12 Shorts to YouTube (public, custom thumbnails, SRT,
     Series Playlist PLZKDzNUQJEVY, Hour-1 debate comments) via scripts/upload_part8_youtube.py.
  4. Syncs deliverables to Cloud Studio R2 and updates scripts/ecosystem_links.py.
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
REL = DATA / "projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
EP8_ID = "603b44d7-365c-49d0-8bad-c63203f43fd2"
STATE_F = REL / "part8_uploaded_state.json"
SUMMARY_F = REL / "part8_publish_summary.json"
AI_CUTOFF_MS = 1765843200000  # 2026-12-16T00:00:00Z

ACTS = [
    ("8a", "part8a", 3, 8, "part8a_rise_of_numenor_ban_of_the_valar", "The_Silmarillion_Part_8A_Rise_of_Numenor_Ban_of_Valar_1080p.mp4"),
    ("8b", "part8b", 9, 13, "part8b_ar_pharazon_sauron_temple_of_melkor", "The_Silmarillion_Part_8B_ArPharazon_Captive_Sauron_Nimloth_1080p.mp4"),
    ("8c", "part8c", 14, 18, "part8c_great_armament_drowning_of_numenor", "The_Silmarillion_Part_8C_Downfall_of_Numenor_Elendil_1080p.mp4"),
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
    const CUTOFF = Number(process.argv[2] || 0);
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      const r = await pool.query(`
        SELECT sc.scene_number AS sc, sc.heading, sh.video_path
        FROM shots sh JOIN scenes sc ON sc.id = sh.scene_id
        WHERE sh.episode_id = $1
      `, [process.argv[1]]);
      await pool.end();
      const out = { '8a': [0, 0], '8b': [0, 0], '8c': [0, 0] };
      for (const row of r.rows) {
        if (String(row.heading || '').toUpperCase().includes('CHAPTER CUT-OVER')) continue;
        const sc = Number(row.sc);
        const tag = (sc >= 3 && sc <= 8) ? '8a' : (sc >= 9 && sc <= 13) ? '8b' : (sc >= 14 && sc <= 18) ? '8c' : null;
        if (!tag) continue;
        out[tag][1]++;
        const rel = String(row.video_path || '').replace(/^\/+/, '');
        if (rel) {
          try {
            const st = fs.statSync(path.join(DATA, rel));
            if (st.size > 50000 && st.mtimeMs >= CUTOFF) out[tag][0]++;
          } catch {}
        }
      }
      process.stdout.write(JSON.stringify(out));
    })();
    """
    raw = subprocess.check_output(["node", "-e", js, EP8_ID, str(AI_CUTOFF_MS)], cwd=str(ROOT), env=env, text=True, timeout=25)
    return json.loads(raw)


def update_ecosystem_links_with_part8(state: dict):
    eco_p = ROOT / "scripts/ecosystem_links.py"
    if not eco_p.exists():
        return
    txt = eco_p.read_text(encoding="utf-8")
    additions = []
    if state.get("part8a") and "Part 8A (" not in txt:
        additions.append(f"• Part 8A (Rise of Númenor & Ban of the Valar): https://youtu.be/{state['part8a']}")
    if state.get("part8b") and "Part 8B (" not in txt:
        additions.append(f"• Part 8B (Ar-Pharazôn, Captive Sauron & Nimloth): https://youtu.be/{state['part8b']}")
    if state.get("part8c") and "Part 8C (" not in txt:
        additions.append(f"• Part 8C (Great Armament & Drowning of Númenor): https://youtu.be/{state['part8c']}")
    if not additions:
        return
    anchor = "• 3-Hour Sleep & Study Edition:"
    if anchor in txt:
        txt = txt.replace(anchor, "\n".join(additions) + "\n" + anchor, 1)
        eco_p.write_text(txt, encoding="utf-8")
        print(f"[Part8 Finisher] Updated scripts/ecosystem_links.py with {len(additions)} Part VIII YouTube link(s)!", flush=True)


def main():
    env = load_env()
    print("=== Part VIII Hands-Free Collector, Packager, R2 Sync & YouTube Publisher Started ===", flush=True)
    last_upload_try_at = 0.0

    while True:
        ts = time.strftime("%H:%M:%S")
        prog = act_shot_progress(env)
        all_acts_ready = all(prog[t][1] > 0 and prog[t][0] >= prog[t][1] for t, *_ in ACTS)

        if not all_acts_ready:
            subprocess.run(
                [
                    "node",
                    str(ROOT / "scripts/cloud_batch_episode.mjs"),
                    "--episode", "8",
                    "--backend", "any",
                    "--max-kf", "50",
                    "--max-vid", "1000",
                    "--skip-characters",
                ],
                cwd=str(ROOT), env=env, check=False,
            )
            prog = act_shot_progress(env)
            all_acts_ready = all(prog[t][1] > 0 and prog[t][0] >= prog[t][1] for t, *_ in ACTS)

        state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
        print(
            f"[{ts}] Part VIII mux progress: 8A={prog['8a'][0]}/{prog['8a'][1]} | "
            f"8B={prog['8b'][0]}/{prog['8b'][1]} | 8C={prog['8c'][0]}/{prog['8c'][1]} | YT uploaded={len(state)}/15",
            flush=True,
        )

        did_work = False
        chk_pkg = subprocess.run(["pgrep", "-f", "scripts/package_part8.py"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
                    [sys.executable, "-u", str(ROOT / "scripts/package_part8.py"), "--only", tag, "--workers", "3"],
                    cwd=str(ROOT), env=env, check=False,
                )
                did_work = True

            if final_mp4.exists() and final_mp4.stat().st_size >= 50_000_000 and yt_key not in state:
                if time.time() - last_upload_try_at >= 600:
                    print(f"[{ts}] Uploading Part {tag.upper()} feature film to YouTube (public)...", flush=True)
                    last_upload_try_at = time.time()
                    subprocess.run(
                        [sys.executable, "-u", str(ROOT / "scripts/upload_part8_youtube.py"), "--approved", "--privacy", "public", "--only", yt_key],
                        cwd=str(ROOT), env=env, check=False,
                    )
                    state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
                    if yt_key in state:
                        last_upload_try_at = 0.0
                    update_ecosystem_links_with_part8(state)
                    did_work = True

        all_mp4s_built = all((REL / f / m).exists() and (REL / f / m).stat().st_size >= 50_000_000 for _, _, _, _, f, m in ACTS)
        if all_acts_ready and all_mp4s_built:
            shorts_dir = REL / "part8_shorts_12"
            short_count = len(list(shorts_dir.glob("*.mp4"))) if shorts_dir.exists() else 0
            if short_count < 12:
                print(f"[{ts}] Ensuring all 12 Part VIII Shorts are rendered ({short_count}/12)...", flush=True)
                subprocess.run(
                    [sys.executable, "-u", str(ROOT / "scripts/package_part8.py"), "--only", "all", "--workers", "3"],
                    cwd=str(ROOT), env=env, check=False,
                )

            print(f"[{ts}] Syncing Part VIII Trilogy + 12 Shorts to Cloud Studio R2...", flush=True)
            subprocess.run(
                [sys.executable, "-u", str(ROOT / "scripts/sync_studio_to_cloud.py"), "--batch", "60"],
                cwd=str(ROOT), env=env, check=False,
            )

            state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
            if len(state) < 15 and (time.time() - last_upload_try_at >= 600):
                print(f"[{ts}] Uploading Part VIII remaining features & Shorts to YouTube ({len(state)}/15 done)...", flush=True)
                last_upload_try_at = time.time()
                subprocess.run(
                    [sys.executable, "-u", str(ROOT / "scripts/upload_part8_youtube.py"), "--approved", "--privacy", "public", "--only", "all"],
                    cwd=str(ROOT), env=env, check=False,
                )
                state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
                update_ecosystem_links_with_part8(state)

            summary = {
                "completedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "muxProgress": prog,
                "uploadedCount": len(state),
                "uploaded": state,
                "remainingShorts": [f"short_{i:02d}" for i in range(1, 13) if f"short_{i:02d}" not in state],
            }
            SUMMARY_F.write_text(json.dumps(summary, indent=2), encoding="utf-8")
            if len(state) >= 15:
                print(f"[{ts}] === PART VIII FULL PACKAGING + R2 SYNC + YOUTUBE PUBLISH COMPLETE (15/15 uploaded) ===", flush=True)
                break
            else:
                print(f"[{ts}] Part VIII packaged & synced; {len(state)}/15 uploaded so far (waiting for YouTube daily quota reset to finish remaining Shorts)...", flush=True)

        if not did_work:
            time.sleep(60)


if __name__ == "__main__":
    main()
