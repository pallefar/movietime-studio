#!/usr/bin/env python3
"""
Package full canonical Part IX (*Of the Rings of Power & The Third Age*,
Episode 9cc1a339-aa91-4ba8-87da-ef0b1ab3cbc6) into 3 feature-length YouTube films (Series Finale Trilogy):
  - Part 9A: Forging the Rings of Power & Realms in Exile (Sc03–Sc07, 40 shots)
  - Part 9B: The Last Alliance, Isildur's Bane & The Third Age (Sc08–Sc11, 32 shots)
  - Part 9C: The Istari, War of the Ring & The Grey Havens — Series Finale (Sc12–Sc16, 34 shots)

Preserves all locked canon dlg_*.wav dialogue audio, reuses Part V's -14 LUFS +
sidechain orchestral score mastering, renders 18s prestige intros, generates high-CTR
1280x720 thumbnails, synced English .srt subtitles, chapter timestamps, 12 strategy-tagged
vertical 9:16 Shorts (4 per film), and runs the Pre-Upload QA Gate on every deliverable.
"""
import argparse
import concurrent.futures
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import package_part5 as p5
import package_part6 as p6

ROOT = p5.ROOT
FFMPEG = p5.FFMPEG
FFPROBE = p5.FFPROBE
DATA = p5.DATA
REL = p5.REL
EP9_ID = "9cc1a339-aa91-4ba8-87da-ef0b1ab3cbc6"


def fetch_ep9_shots():
    """Fetch all non-cutover shots for Episode 9 ordered by scene and shot number."""
    js = r"""
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      const r = await pool.query(`
        SELECT s.scene_number, s.heading, sh.shot_number, COALESCE(sh.duration_sec, 0) AS duration_sec,
               COALESCE(sh.video_path, '') AS video_path, COALESCE(sh.storyboard_image_path, '') AS storyboard_image_path,
               COALESCE(sh.dialogue_json, '[]'::jsonb) AS dialogue_json,
               COALESCE(sh.keyframes_json, '[]'::jsonb) AS keyframes_json
        FROM shots sh
        JOIN scenes s ON s.id = sh.scene_id
        WHERE sh.episode_id = $1
        ORDER BY s.scene_number, sh.shot_number
      `, [process.argv[1]]);
      process.stdout.write(JSON.stringify(r.rows));
      await pool.end();
    })();
    """
    env = os.environ.copy()
    env_p = ROOT / ".env"
    if "DATABASE_URL" not in env and env_p.exists():
        for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            if ln.strip().startswith("DATABASE_URL="):
                env["DATABASE_URL"] = ln.split("=", 1)[1].strip().strip('"').strip("'")
                break
    out = subprocess.check_output(["node", "-e", js, EP9_ID], cwd=str(ROOT), env=env, text=True)
    raw = json.loads(out)
    rows = []
    for r in raw:
        heading = str(r["heading"] or "")
        if "CHAPTER CUT-OVER" in heading.upper():
            continue
        vp = str(r["video_path"] or "").lstrip("/")
        sb = str(r["storyboard_image_path"] or "").lstrip("/")
        kfs = r["keyframes_json"] if isinstance(r["keyframes_json"], list) else []
        if not sb and kfs:
            for kf in kfs:
                ip = str((kf or {}).get("imagePath") or "").lstrip("/")
                if ip and (DATA / ip).exists():
                    sb = ip
                    break
        rows.append({
            "sc": int(r["scene_number"]),
            "heading": heading,
            "sh": int(r["shot_number"]),
            "dur": float(r["duration_sec"] or 0),
            "video": str(DATA / vp) if vp else "",
            "storyboard": str(DATA / sb) if sb else "",
            "dialogue": r["dialogue_json"] if isinstance(r["dialogue_json"], list) else [],
        })
    return rows


def is_shot_ready(s: dict) -> bool:
    vp = s["video"]
    return bool(vp and os.path.exists(vp) and os.path.getsize(vp) > 50_000)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["9a", "9b", "9c", "all"], default="all")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--force", action="store_true", help="Re-package and overwrite existing outputs")
    ap.add_argument("--no-score", action="store_true", help="Disable orchestral/foley bed layering")
    ap.add_argument("--skip-shorts", action="store_true", help="Skip 9:16 vertical Shorts rendering")
    ap.add_argument("--thumb-9a", default="")
    ap.add_argument("--thumb-9b", default="")
    ap.add_argument("--thumb-9c", default="")
    args = ap.parse_args()

    shots = fetch_ep9_shots()
    print(f"Loaded {len(shots)} shots for Part IX (excluding CHAPTER CUT-OVER)", flush=True)
    if not shots:
        print("ERROR: No shots found for Part IX in PostgreSQL.", file=sys.stderr)
        sys.exit(1)

    plates = ROOT / "chronicles-of-arda-web/public/images/plates"
    fallback_9a = p5.pick_fallback_image(
        [s for s in shots if 3 <= s["sc"] <= 7], 0.35, str(plates / "silmarils.jpg")
    )
    fallback_9b = p5.pick_fallback_image(
        [s for s in shots if 8 <= s["sc"] <= 11], 0.45, str(plates / "ringil.jpg")
    )
    fallback_9c = p5.pick_fallback_image(
        [s for s in shots if 12 <= s["sc"] <= 16], 0.70, str(plates / "valinor.jpg")
    )

    SPLITS = [
        {
            "tag": "9a",
            "key": "part9a_forging_rings_of_power_realms_in_exile",
            "mp4": "The_Silmarillion_Part_9A_Forging_of_the_Rings_One_Ring_1080p.mp4",
            "yt_title": "Forging the Rings of Power, Annatar & The One Ring | The Silmarillion Illustrated (Part 9A)",
            "label": "PART IXA",
            "subtitle": "OF THE RINGS OF POWER — ANNATAR, CELEBRIMBOR, THE ONE RING & REALMS IN EXILE",
            "sc_min": 3, "sc_max": 7,
            "score_preset": "rain_hearth",
            "pill": "PART 9A · FULL FILM", "pill_col": (236, 186, 72),
            "l1": "THE RINGS", "l2": "OF POWER", "l2_col": (255, 214, 96),
            "thumb_bg": args.thumb_9a if args.thumb_9a and os.path.exists(args.thumb_9a) else fallback_9a,
            "chapters": [
                (3, "Sauron Returns in Fair Form — Eregion, Celebrimbor & The Elven-Smiths"),
                (4, "Annatar's Deception — Forging the Great Rings & The One Ring in Orodruin"),
                (5, "The Three Elven Rings Hidden, Sack of Eregion & Founding of Rivendell"),
                (6, "The Nine Ringwraiths, Fall of Númenor & Elendil's Realms of Arnor and Gondor"),
                (7, "Minas Anor, Minas Ithil & The Seven Palantíri of the Dúnedain"),
            ],
        },
        {
            "tag": "9b",
            "key": "part9b_last_alliance_isildur_shadow_of_third_age",
            "mp4": "The_Silmarillion_Part_9B_Last_Alliance_Isildur_Third_Age_1080p.mp4",
            "yt_title": "The Last Alliance, Fall of Sauron & Isildur's Bane | The Silmarillion Illustrated (Part 9B)",
            "label": "PART IXB",
            "subtitle": "THE LAST ALLIANCE OF ELVES & MEN — BARAD-DÛR, ISILDUR & THE THIRD AGE",
            "sc_min": 8, "sc_max": 11,
            "score_preset": "battle_wind",
            "pill": "PART 9B · FULL FILM", "pill_col": (218, 62, 38),
            "l1": "THE LAST", "l2": "ALLIANCE", "l2_col": (255, 198, 72),
            "thumb_bg": args.thumb_9b if args.thumb_9b and os.path.exists(args.thumb_9b) else fallback_9b,
            "chapters": [
                (8, "Sauron Strikes Minas Ithil — The Last Alliance of Elves and Men"),
                (9, "Siege of Barad-dûr, Fall of Gil-galad & Elendil, Isildur & Gladden Fields"),
                (10, "The Dwindling of Arnor & The Long Watch Upon Mordor"),
                (11, "The Stewards of Gondor, Keepers of the Three Rings & The Grey Havens"),
            ],
        },
        {
            "tag": "9c",
            "key": "part9c_istari_war_of_the_ring_grey_havens_finale",
            "mp4": "The_Silmarillion_Part_9C_War_of_the_Ring_Grey_Havens_Finale_1080p.mp4",
            "yt_title": "The Istari, War of the Ring & The Grey Havens | The Silmarillion Illustrated (Part 9C · SERIES FINALE)",
            "label": "PART IXC · FINALE",
            "subtitle": "THE WIZARDS, THE WAR OF THE RING & THE LAST SHIP TO VALINOR",
            "sc_min": 12, "sc_max": 16,
            "score_preset": "valinor_harp",
            "pill": "SERIES FINALE · 9C", "pill_col": (98, 168, 255),
            "l1": "THE THIRD AGE", "l2": "SERIES FINALE", "l2_col": (182, 224, 255),
            "thumb_bg": args.thumb_9c if args.thumb_9c and os.path.exists(args.thumb_9c) else fallback_9c,
            "chapters": [
                (12, "The Five Wizards (Istari) Arrive — Gandalf, Saruman, Radagast & Dol Guldur"),
                (13, "The White Council & Saruman's Secret Desire for the One Ring"),
                (14, "The Ring Found by Halflings, Dol Guldur Driven Out & Sauron Returns"),
                (15, "The War of the Ring — Frodo at Mount Doom & Return of King Aragorn"),
                (16, "The Last Ship Sails From the Grey Havens — End of The Silmarillion"),
            ],
        },
    ]

    selected = [sp for sp in SPLITS if args.only in ("all", sp["tag"])]
    score_beds = None
    qa_targets = []
    split_durations = {}

    for sp in selected:
        all_split_shots = [s for s in shots if sp["sc_min"] <= s["sc"] <= sp["sc_max"]]
        ready_shots = [s for s in all_split_shots if is_shot_ready(s)]
        if not all_split_shots or len(ready_shots) < len(all_split_shots):
            print(
                f"[WAIT] {sp['key']}: {len(ready_shots)}/{len(all_split_shots)} shots ready (Sc{sp['sc_min']}..Sc{sp['sc_max']}) — skipping until render completes.",
                flush=True,
            )
            continue

        out_dir = REL / sp["key"]
        out_dir.mkdir(parents=True, exist_ok=True)
        final_mp4 = str(out_dir / sp["mp4"])
        meta_path = out_dir / "youtube_metadata.json"
        if (
            not args.force
            and os.path.exists(final_mp4)
            and os.path.getsize(final_mp4) > 50_000_000
            and meta_path.exists()
            and (out_dir / "subtitles_en.srt").exists()
            and (out_dir / "thumbnail_1280x720.jpg").exists()
        ):
            try:
                m_prev = json.loads(meta_path.read_text(encoding="utf-8"))
                split_durations[sp["key"]] = float(m_prev.get("runtimeMinutes") or 20.0) * 60.0
                split_durations[sp["tag"]] = split_durations[sp["key"]]
            except Exception:
                split_durations[sp["key"]] = 1200.0
                split_durations[sp["tag"]] = 1200.0
            qa_targets.append(final_mp4)
            print(f"SKIP ALREADY PACKAGED {sp['key']}: {final_mp4} ({os.path.getsize(final_mp4)//(1024*1024)} MB)", flush=True)
            continue

        if score_beds is None:
            score_beds = {} if args.no_score else p5.ensure_score_beds()
            print(f"Orchestral score beds ready: {list(score_beds.keys())}", flush=True)

        intro_mp4 = str(out_dir / f"intro_{sp['key']}_18s.mp4")
        p5.render_prestige_intro_18s(sp["label"], sp["subtitle"], sp["thumb_bg"], intro_mp4)

        norm_dir = out_dir / "_norm"
        norm_dir.mkdir(exist_ok=True)

        bed_wav = score_beds.get(sp.get("score_preset", "valinor_harp"), "")
        jobs = [(s["video"], str(norm_dir / f"sh_{s['sh']:03d}.mp4"), bed_wav) for s in ready_shots]
        print(
            f"Normalizing + mastering audio (-14 LUFS + {sp.get('score_preset')}) for {len(jobs)} Part {sp['tag'].upper()} shots across {args.workers} CPU threads...",
            flush=True,
        )
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            list(ex.map(p5.normalize_one_shot, jobs))

        concat_list = [intro_mp4]
        srt_lines = []
        srt_idx = 1
        cur_t = 18.0
        sc_start_times = {}

        for s in ready_shots:
            if s["sc"] not in sc_start_times:
                sc_start_times[s["sc"]] = cur_t
            concat_list.append(str(norm_dir / f"sh_{s['sh']:03d}.mp4"))
            new_lines, srt_idx = p6.build_srt_chunks(s["dialogue"], cur_t, s["dur"], srt_idx)
            srt_lines.extend(new_lines)
            cur_t += s["dur"]

        cf = out_dir / "concat.txt"
        cf.write_text("\n".join("file '{}'".format(str(p).replace("\\", "/")) for p in concat_list), encoding="utf-8")
        subprocess.run([
            FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(cf),
            "-c", "copy", "-movflags", "+faststart", final_mp4,
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(norm_dir, ignore_errors=True)

        lang_en = out_dir / "languages" / "en"
        lang_en.mkdir(parents=True, exist_ok=True)
        (out_dir / "subtitles_en.srt").write_text("\n".join(srt_lines), encoding="utf-8")
        (lang_en / "subtitles.srt").write_text("\n".join(srt_lines), encoding="utf-8")

        shutil.copy2(sp["thumb_bg"], str(out_dir / "thumbnail_clean.jpg"))
        thumb = str(out_dir / "thumbnail_1280x720.jpg")
        p5.make_ctr_thumb(sp["thumb_bg"], sp["pill"], sp["pill_col"], sp["l1"], sp["l2"], sp["l2_col"], thumb)

        ch_lines = ["00:00 Prestige Opening Title Sequence"]
        for sc_num, title in sp["chapters"]:
            if sc_num in sc_start_times:
                ch_lines.append(f"{p5.fmt_yt_ts(sc_start_times[sc_num])} {title}")
        meta = {
            "key": sp["key"],
            "title": sp["yt_title"],
            "runtimeMinutes": round(cur_t / 60.0, 2),
            "shots": len(ready_shots),
            "masterMp4": final_mp4,
            "thumbnail": thumb,
            "thumbnailClean": str(out_dir / "thumbnail_clean.jpg"),
            "subtitlesEn": str(out_dir / "subtitles_en.srt"),
            "chapters": ch_lines,
            "description": "\n".join([
                f"{sp['yt_title']} — Full AI-animated illustrated canonical edition with locked canon voice acting.",
                "",
                "🗺️ Interactive Tolkien Lore, Timeline & 26 Books: https://chroniclesofarda.com",
                "🗣️ Free 8-Language Elvish Academy (Quenya, Sindarin, Khuzdul): https://chroniclesofarda.com/languages",
                "🎁 Free 17-Page Art Book + Monthly Collector Giveaway: https://chroniclesofarda.com/giveaway",
                "🛡️ Official Arda Merch Store (15% OFF code ARDA15): https://shop.chroniclesofarda.com",
                "",
                "CHAPTERS:",
                *ch_lines,
            ]),
        }
        meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
        qa_targets.append(final_mp4)
        split_durations[sp["key"]] = cur_t
        split_durations[sp["tag"]] = cur_t
        print(f"PACKAGED {sp['key']}: {final_mp4} ({cur_t/60:.1f} min, {os.path.getsize(final_mp4)//(1024*1024)} MB)", flush=True)

    # === 12 STRATEGY-TAGGED VERTICAL 9:16 VIRAL SHORTS FOR PART IX ===
    if not args.skip_shorts:
        shorts_dir = REL / "part9_shorts_12"
        shorts_dir.mkdir(parents=True, exist_ok=True)
        p9a = str(REL / "part9a_forging_rings_of_power_realms_in_exile/The_Silmarillion_Part_9A_Forging_of_the_Rings_One_Ring_1080p.mp4")
        p9b = str(REL / "part9b_last_alliance_isildur_shadow_of_third_age/The_Silmarillion_Part_9B_Last_Alliance_Isildur_Third_Age_1080p.mp4")
        p9c = str(REL / "part9c_istari_war_of_the_ring_grey_havens_finale/The_Silmarillion_Part_9C_War_of_the_Ring_Grey_Havens_Finale_1080p.mp4")

        real_durs = {
            k: p6.probe_dur(p, split_durations.get(k, 1200.0))
            for k, p in (("9a", p9a), ("9b", p9b), ("9c", p9c))
            if os.path.exists(p)
        }

        def pct_ts(tag: str, frac: float) -> int:
            dur = real_durs.get(tag, 1200.0)
            return max(20, int(min(dur - 38, dur * frac)))

        SHORTS_SPECS = [
            ("01_S2_LoreCorrection_AnnatarDeceivesCelebrimbor_9A.mp4", "9a", "S2_LoreCorrection", p9a, 0.24, "SAURON WALKED INTO EREGION", "AS A FAIR LORD OF GIFTS"),
            ("02_S1_CuriosityGap_TheThreeElvenRingsHidden_9A.mp4", "9a", "S1_CuriosityGap", p9a, 0.46, "THE THREE ELVEN RINGS SAURON", "NEVER TOUCHED OR FOUND"),
            ("03_S3_SeamlessLoop_NineMortalMenBecomeNazgul_9A.mp4", "9a", "S3_SeamlessLoop", p9a, 0.68, "HOW NINE GREAT HUMAN KINGS", "BECAME THE UNDYING NAZGÛL"),
            ("04_S4_SerializedLore_SevenPalantiriOfNumenor_9A.mp4", "9a", "S4_SerializedLore", p9a, 0.86, "THE SEVEN SEEING-STONES", "BROUGHT OUT OF FALLEN NÚMENOR"),
            ("05_S1_CuriosityGap_LastAllianceMarchesOnMordor_9B.mp4", "9b", "S1_CuriosityGap", p9b, 0.16, "THE GREATEST ARMY SINCE THE", "FIRST AGE MARCHED ON MORDOR"),
            ("06_S2_LoreCorrection_GilGaladElendilVsSauron_9B.mp4", "9b", "S2_LoreCorrection", p9b, 0.36, "WHO ACTUALLY DEFEATED SAURON", "ON THE SLOPES OF MOUNT DOOM"),
            ("07_S3_SeamlessLoop_IsildurGladdenFieldsAmbush_9B.mp4", "9b", "S3_SeamlessLoop", p9b, 0.52, "THE EXACT MOMENT THE ONE RING", "BETRAYED ISILDUR TO HIS DEATH"),
            ("08_S4_SerializedLore_ThreeBearersOfElvenRings_9B.mp4", "9b", "S4_SerializedLore", p9b, 0.85, "THE THREE SECRET KEEPERS", "OF THE ELVEN RINGS OF POWER"),
            ("09_S1_CuriosityGap_FiveWizardsSentFromValinor_9C.mp4", "9c", "S1_CuriosityGap", p9c, 0.14, "WHY THE VALAR SENT FIVE", "WIZARDS DISGUISED AS OLD MEN"),
            ("10_S2_LoreCorrection_SarumanBetraysWhiteCouncil_9C.mp4", "9c", "S2_LoreCorrection", p9c, 0.42, "SARUMAN HUNTED THE ONE RING", "DECADE BEFORE FRODO WAS BORN"),
            ("11_S3_SeamlessLoop_MountDoomDestructionOfRing_9C.mp4", "9c", "S3_SeamlessLoop", p9c, 0.78, "THE ONE RING UNMADE WHERE", "SAURON FORGED IT IN FIRE"),
            ("12_S4_SerializedLore_LastShipGreyHavensFinale_9C.mp4", "9c", "S4_SerializedLore", p9c, 0.93, "THE LAST SHIP SAILED WEST", "AND THE SILMARILLION ENDED"),
        ]

        active_specs = [sp for sp in SHORTS_SPECS if (args.only in ("all", sp[1])) and os.path.exists(sp[3])]

        def render_one_short(spec):
            fn, tag, strat, src_mp4, frac, h1, h2 = spec
            st = pct_ts(tag, frac)
            out_s = str(shorts_dir / fn)
            if args.force or not os.path.exists(out_s) or os.path.getsize(out_s) < 500_000:
                ov = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
                d = ImageDraw.Draw(ov)
                d.rectangle([0, 0, 1080, 340], fill=(11, 12, 16, 255))
                d.rectangle([0, 1620, 1080, 1920], fill=(11, 12, 16, 255))
                d.line([(100, 340), (980, 340)], fill=(200, 162, 83, 255), width=4)
                d.line([(100, 1620), (980, 1620)], fill=(200, 162, 83, 255), width=3)
                b1 = d.textbbox((0, 0), h1, font=p5.fnt(52, impact=True))
                d.text(((1080 - (b1[2] - b1[0])) // 2, 108), h1, fill=(232, 201, 122, 255), font=p5.fnt(52, impact=True))
                b2 = d.textbbox((0, 0), h2, font=p5.fnt(38, impact=True))
                d.text(((1080 - (b2[2] - b2[0])) // 2, 202), h2, fill=(244, 239, 230, 255), font=p5.fnt(38, impact=True))
                cta = "WATCH FULL SERIES FINALE  •  CHRONICLES OF ARDA"
                b3 = d.textbbox((0, 0), cta, font=p5.fnt(30, bold=True))
                d.text(((1080 - (b3[2] - b3[0])) // 2, 1735), cta, fill=(232, 201, 122, 255), font=p5.fnt(30, bold=True))
                ov_png = os.path.join(tempfile.gettempdir(), f"p9ov_{fn}.png")
                tmp_s = out_s + ".tmp.mp4"
                ov.save(ov_png, "PNG")
                try:
                    subprocess.run([
                        FFMPEG, "-y", "-ss", str(st), "-t", "29", "-i", src_mp4, "-i", ov_png,
                        "-filter_complex", "[0:v]scale=1080:1280:force_original_aspect_ratio=increase,crop=1080:1280:(iw-1080)/2:0,pad=1080:1920:0:340:#0b0c10[bg];[bg][1:v]overlay=0:0[v]",
                        "-map", "[v]", "-map", "0:a",
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", tmp_s,
                    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                    os.replace(tmp_s, out_s)
                finally:
                    if os.path.exists(ov_png):
                        os.remove(ov_png)
                    if os.path.exists(tmp_s):
                        os.remove(tmp_s)
                print(f"Rendered Part IX Short [{strat}]: {fn}", flush=True)
            return out_s

        if active_specs:
            with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
                for res in ex.map(render_one_short, active_specs):
                    if res:
                        qa_targets.append(res)

    if qa_targets:
        qa_script = str(ROOT / "scripts/video_preupload_qa_gate.py")
        if os.path.exists(qa_script):
            print(f"\nRunning mandatory Pre-Upload QA Gate on {len(qa_targets)} Part IX deliverable(s)...", flush=True)
            for tgt in qa_targets:
                subprocess.run([sys.executable, qa_script, "--check", tgt], check=False)

    print("=== PART IX PACKAGING COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
