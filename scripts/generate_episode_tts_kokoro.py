#!/usr/bin/env python3
"""
Studio Kokoro ONNX Multi-Voice Narration & Character Dialogue Synthesizer (Parts 7, 8, 9)
Uses `local_engines/kokoro-venv/bin/python3` + `kokoro-v1.0.onnx` + `voices-v1.0.bin` (pure CPU, 0 GPU VRAM).
Strictly preserves any existing `dlg_*.wav` canon files untouched!
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
DATA_DIR = ROOT / "data"
AUDIO_DIR = DATA_DIR / "projects" / PROJ_ID / "audio"
MODEL_PATH = ROOT / "local_engines/kokoro-models/kokoro-v1.0.onnx"
VOICES_PATH = ROOT / "local_engines/kokoro-models/voices-v1.0.bin"

EPISODE_IDS = {
    7: "f933471d-0802-4142-89aa-75f30f41538b",
    8: "603b44d7-365c-49d0-8bad-c63203f43fd2",
    9: "9cc1a339-aa91-4ba8-87da-ef0b1ab3cbc6",
}

FEMALE_NAMES = (
    "idril", "elwing", "melian", "lúthien", "luthien", "galadriel",
    "tar-míriel", "míriel", "miriel", "varda", "yavanna", "nienor", "morwen",
)
DARK_NAMES = ("morgoth", "melkor", "sauron", "annatar", "maeglin", "ar-pharazôn", "pharazon", "gothmog", "ancalagon")
ELDER_NAMES = ("ulmo", "manwë", "manwe", "mandos", "thingol", "turgon", "amandil", "círdan", "cirdan", "gandalf", "saruman", "elendil", "húrin", "hurin")


def pick_voice(speaker: str) -> tuple[str, float]:
    s = (speaker or "Narrator").strip().lower()
    if s == "narrator" or not s:
        return ("bm_george", 0.94)
    if any(n in s for n in FEMALE_NAMES):
        return ("bf_emma", 0.93)
    if any(n in s for n in DARK_NAMES):
        return ("bm_lewis", 0.87)
    if any(n in s for n in ELDER_NAMES):
        return ("bm_daniel", 0.90)
    return ("bm_fable", 0.94)


def load_db_env() -> dict:
    env = os.environ.copy()
    if "DATABASE_URL" not in env:
        ep = ROOT / ".env"
        if ep.exists():
            for ln in ep.read_text(encoding="utf-8", errors="ignore").splitlines():
                if ln.strip().startswith("DATABASE_URL="):
                    env["DATABASE_URL"] = ln.split("=", 1)[1].strip().strip('"').strip("'")
                    break
    return env


def fetch_episode_shots(ep_id: str, env: dict) -> list[dict]:
    js = (
        "const { Pool } = require('pg');"
        "const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });"
        "(async () => {"
        "  const r = await pool.query('SELECT id, shot_number, dialogue_json, duration_sec FROM shots WHERE episode_id = $1 ORDER BY shot_number', [process.argv[1]]);"
        "  process.stdout.write(JSON.stringify(r.rows));"
        "  await pool.end();"
        "})().catch(e => { console.error(e); process.exit(1); });"
    )
    out = subprocess.check_output(["node", "-e", js, ep_id], cwd=str(ROOT), env=env, text=True)
    return json.loads(out)


def save_shot_dialogue(updates: list[dict], env: dict):
    if not updates:
        return
    js = r"""
    const fs = require('fs');
    const { Pool } = require('pg');
    const rows = JSON.parse(fs.readFileSync(0, 'utf-8'));
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      for (const r of rows) {
        await pool.query('UPDATE shots SET dialogue_json = $1::jsonb, duration_sec = $2 WHERE id = $3', [JSON.stringify(r.dialogue), r.durationSec, r.id]);
      }
      await pool.end();
    })().catch(e => { console.error(e); process.exit(1); });
    """
    subprocess.run(["node", "-e", js], input=json.dumps(updates), text=True, cwd=str(ROOT), env=env, check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episodes", default="7,8,9")
    args = ap.parse_args()
    eps = [int(x.strip()) for x in args.episodes.split(",") if x.strip().isdigit() and int(x.strip()) in EPISODE_IDS]
    if not eps:
        raise SystemExit("No valid episodes specified (use 7,8,9)")

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    env = load_db_env()
    kokoro = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
    print(f"[Kokoro TTS] Loaded model ({MODEL_PATH.name}). Processing episodes {eps}...", flush=True)

    for ep in eps:
        shots = fetch_episode_shots(EPISODE_IDS[ep], env)
        if not shots:
            print(f"[Part {ep}] 0 shots in DB — skipping.", flush=True)
            continue
        updates = []
        created = 0
        skipped = 0
        for sh in shots:
            dlg = sh.get("dialogue_json") or []
            if isinstance(dlg, str):
                try:
                    dlg = json.loads(dlg)
                except Exception:
                    dlg = []
            if not dlg:
                continue
            changed = False
            sum_dur = 0.0
            has_char = False
            for idx, line in enumerate(dlg):
                txt = str(line.get("text") or "").strip()
                if not txt:
                    continue
                speaker = str(line.get("characterName") or "Narrator").strip()
                if speaker.lower() != "narrator":
                    has_char = True
                rel_path = str(line.get("audioPath") or "").lstrip("/")
                if not rel_path:
                    rel_path = f"projects/{PROJ_ID}/audio/dlg_ep{ep}_{sh['id']}_{idx}.wav"
                abs_path = DATA_DIR / rel_path
                if abs_path.exists() and abs_path.stat().st_size > 8000:
                    info = sf.info(str(abs_path))
                    dur = round(float(info.duration), 2)
                    if line.get("audioPath") != rel_path or line.get("durationSec") != dur:
                        line["audioPath"] = rel_path
                        line["durationSec"] = dur
                        changed = True
                    sum_dur += dur + 0.40
                    skipped += 1
                    continue

                voice, speed = pick_voice(speaker)
                samples, sr = kokoro.create(txt, voice=voice, speed=speed, lang="en-gb")
                samples = np.asarray(samples, dtype=np.float32)
                peak = float(np.max(np.abs(samples))) if len(samples) else 0.0
                if peak > 1e-4:
                    samples = (samples / peak) * 0.88
                abs_path.parent.mkdir(parents=True, exist_ok=True)
                sf.write(str(abs_path), samples, sr, subtype="PCM_16")
                dur = round(len(samples) / float(sr), 2)
                line["audioPath"] = rel_path
                line["durationSec"] = dur
                sum_dur += dur + 0.40
                changed = True
                created += 1

            if changed:
                target_dur = round(max(4.5, sum_dur + (1.5 if has_char else 0.5)), 2)
                updates.append({"id": sh["id"], "dialogue": dlg, "durationSec": target_dur})
                if len(updates) >= 15:
                    save_shot_dialogue(updates, env)
                    updates.clear()
                    print(f"  [Part {ep}] Synthesized {created} lines (reused {skipped})...", flush=True)

        if updates:
            save_shot_dialogue(updates, env)
        print(f"[Part {ep}] DONE Kokoro TTS: created={created}, reused={skipped} across {len(shots)} shots.", flush=True)


if __name__ == "__main__":
    main()
