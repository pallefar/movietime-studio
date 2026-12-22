#!/usr/bin/env python3
"""
Package full canonical Part VII (*The Ruin of Doriath, Fall of Gondolin & War of Wrath*,
Episode f933471d-0802-4142-89aa-75f30f41538b) into 3 feature-length YouTube films:
  - Part 7A: Of the Ruin of Doriath — Húrin, The Nauglamír & Fall of Thingol (Sc03–Sc09, 52 shots)
  - Part 7B: Of Tuor and the Fall of Gondolin — Dragons, Balrogs & Glorfindel (Sc11–Sc15, 40 shots)
  - Part 7C: Of the Voyage of Eärendil & The War of Wrath — Ancalagon & Morgoth's Fall (Sc17–Sc23, 49 shots)

Preserves all locked canon dlg_*.wav dialogue audio, reuses Part V's -14 LUFS +
sidechain orchestral score mastering, renders 18s prestige intros, generates high-CTR
1280x720 thumbnails, synced English .srt subtitles, chapter timestamps, 12 strategy-tagged
vertical 9:16 Shorts (4 per film), and runs the Pre-Upload QA Gate on every deliverable.
"""
import argparse
import concurrent.futures
import json
import os
import re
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
EP7_ID = "f933471d-0802-4142-89aa-75f30f41538b"


def fetch_ep7_shots():
    """Fetch all non-cutover shots for Episode 7 ordered by scene and shot number."""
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
    out = subprocess.check_output(["node", "-e", js, EP7_ID], cwd=str(ROOT), env=env, text=True)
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
    ap.add_argument("--only", choices=["7a", "7b", "7c", "all"], default="all")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--force", action="store_true", help="Re-package and overwrite existing outputs")
    ap.add_argument("--no-score", action="store_true", help="Disable orchestral/foley bed layering")
    ap.add_argument("--skip-shorts", action="store_true", help="Skip 9:16 vertical Shorts rendering")
    ap.add_argument("--thumb-7a", default="")
    ap.add_argument("--thumb-7b", default="")
    ap.add_argument("--thumb-7c", default="")
    args = ap.parse_args()

    shots = fetch_ep7_shots()
    print(f"Loaded {len(shots)} shots for Part VII (excluding CHAPTER CUT-OVER)", flush=True)
    if not shots:
        print("ERROR: No shots found for Part VII in PostgreSQL.", file=sys.stderr)
        sys.exit(1)

    plates = ROOT / "chronicles-of-arda-web/public/images/plates"
    fallback_7a = p5.pick_fallback_image(
        [s for s in shots if 3 <= s["sc"] <= 9], 0.45, str(plates / "doriath.jpg")
    )
    fallback_7b = p5.pick_fallback_image(
        [s for s in shots if 11 <= s["sc"] <= 15], 0.65, str(plates / "gondolin.jpg")
    )
    fallback_7c = p5.pick_fallback_image(
        [s for s in shots if 17 <= s["sc"] <= 23], 0.55, str(plates / "vingilot.jpg")
    )

    SPLITS = [
        {
            "tag": "7a",
            "key": "part7a_ruin_of_doriath_nauglamir_thingol",
            "mp4": "The_Silmarillion_Part_7A_Ruin_of_Doriath_Nauglamir_1080p.mp4",
            "yt_title": "The Ruin of Doriath, Húrin & The Nauglamír | The Silmarillion Illustrated (Part 7A)",
            "label": "PART VIIA",
            "subtitle": "OF THE RUIN OF DORIATH — HÚRIN, KING THINGOL & THE NAUGLAMÍR",
            "sc_min": 3, "sc_max": 9,
            "score_preset": "rain_hearth",
            "pill": "PART 7A · FULL FILM", "pill_col": (236, 186, 72),
            "l1": "THE RUIN", "l2": "OF DORIATH", "l2_col": (255, 214, 96),
            "thumb_bg": args.thumb_7a if args.thumb_7a and os.path.exists(args.thumb_7a) else fallback_7a,
            "chapters": [
                (3, "Chapter XXII: Húrin Freed by Morgoth & The Shadow on Gondolin"),
                (4, "The Grief of Húrin & The Ruins of Nargothrond"),
                (5, "The Nauglamír Cast Before King Thingol in Menegroth"),
                (6, "The End of Húrin & The Dwarf-Smiths of Nogrod"),
                (7, "The Slaying of Thingol & The Sack of Doriath"),
                (8, "Beren, Lúthien & The Ambush at Sarn Athrad"),
                (9, "Dior's Heir & The Second Kinslaying"),
            ],
        },
        {
            "tag": "7b",
            "key": "part7b_tuor_and_fall_of_gondolin",
            "mp4": "The_Silmarillion_Part_7B_Fall_of_Gondolin_Glorfindel_1080p.mp4",
            "yt_title": "Tuor & The Fall of Gondolin — Dragons, Balrogs & Glorfindel | The Silmarillion Illustrated (Part 7B)",
            "label": "PART VIIB",
            "subtitle": "OF TUOR AND THE FALL OF GONDOLIN — MAEGLIN, BALROGS & GLORFINDEL",
            "sc_min": 11, "sc_max": 15,
            "score_preset": "battle_wind",
            "pill": "PART 7B · FULL FILM", "pill_col": (218, 62, 38),
            "l1": "THE FALL OF", "l2": "GONDOLIN", "l2_col": (255, 198, 72),
            "thumb_bg": args.thumb_7b if args.thumb_7b and os.path.exists(args.thumb_7b) else fallback_7b,
            "chapters": [
                (11, "Chapter XXIII: Ulmo's Summons to Tuor & The Seven Gates"),
                (12, "The Hidden City of Gondolin Upon Amon Gwareth"),
                (13, "Tuor & Idril Celebrindal — The Betrayal of Maeglin"),
                (14, "Morgoth's Assault — Fire-Drakes, Balrogs & Turgon's Tower"),
                (15, "Glorfindel vs. The Balrog & The Escape to Sirion"),
            ],
        },
        {
            "tag": "7c",
            "key": "part7c_voyage_of_earendil_war_of_wrath",
            "mp4": "The_Silmarillion_Part_7C_Earendil_War_of_Wrath_1080p.mp4",
            "yt_title": "Voyage of Eärendil & The War of Wrath — Ancalagon vs. Vingilot | The Silmarillion Illustrated (Part 7C)",
            "label": "PART VIIC",
            "subtitle": "OF THE VOYAGE OF EÄRENDIL, THE WAR OF WRATH & THE FALL OF MORGOTH",
            "sc_min": 17, "sc_max": 23,
            "score_preset": "valinor_harp",
            "pill": "PART 7C · FINALE", "pill_col": (98, 168, 255),
            "l1": "THE WAR", "l2": "OF WRATH", "l2_col": (182, 224, 255),
            "thumb_bg": args.thumb_7c if args.thumb_7c and os.path.exists(args.thumb_7c) else fallback_7c,
            "chapters": [
                (17, "Chapter XXIV: Vingilot Built & The Third Kinslaying at Sirion"),
                (18, "The Silmaril Bound Upon Eärendil's Brow — The Shadowy Seas"),
                (19, "Hail Eärendil, Brightest of Stars — Plea Before the Valar"),
                (20, "The Star of Eärendil Rises & The Host of Valinor Marches"),
                (21, "The War of Wrath — Ancalagon the Black Slain Over Thangorodrim"),
                (22, "Maedhros, Maglor & The Fate of the Last Two Silmarils"),
                (23, "Morgoth Cast Through the Door of Night — End of the First Age"),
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
                split_durations[sp["key"]] = float(m_prev.get("runtimeMinutes") or 26.0) * 60.0
                split_durations[sp["tag"]] = split_durations[sp["key"]]
            except Exception:
                split_durations[sp["key"]] = 1560.0
                split_durations[sp["tag"]] = 1560.0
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
        cf.write_text("\n".join(f"file '{p}'" for p in concat_list), encoding="utf-8")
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

    # === 12 STRATEGY-TAGGED VERTICAL 9:16 VIRAL SHORTS FOR PART VII ===
    if not args.skip_shorts:
        shorts_dir = REL / "part7_shorts_12"
        shorts_dir.mkdir(parents=True, exist_ok=True)
        p7a = str(REL / "part7a_ruin_of_doriath_nauglamir_thingol/The_Silmarillion_Part_7A_Ruin_of_Doriath_Nauglamir_1080p.mp4")
        p7b = str(REL / "part7b_tuor_and_fall_of_gondolin/The_Silmarillion_Part_7B_Fall_of_Gondolin_Glorfindel_1080p.mp4")
        p7c = str(REL / "part7c_voyage_of_earendil_war_of_wrath/The_Silmarillion_Part_7C_Earendil_War_of_Wrath_1080p.mp4")

        real_durs = {
            k: p6.probe_dur(p, split_durations.get(k, 1500.0))
            for k, p in (("7a", p7a), ("7b", p7b), ("7c", p7c))
            if os.path.exists(p)
        }

        def pct_ts(tag: str, frac: float) -> int:
            dur = real_durs.get(tag, 1500.0)
            return max(20, int(min(dur - 38, dur * frac)))

        SHORTS_SPECS = [
            ("01_S2_LoreCorrection_WhyMorgothFreedHurin_7A.mp4", "7a", "S2_LoreCorrection", p7a, 0.14, "WHY MORGOTH FREED HÚRIN", "WAS HIS CRUELEST TRAP"),
            ("02_S1_CuriosityGap_NauglamirCursedNecklace_7A.mp4", "7a", "S1_CuriosityGap", p7a, 0.42, "THE JEWEL THAT DESTROYED", "AN ENTIRE ELVEN KINGDOM"),
            ("03_S3_SeamlessLoop_SlayingOfKingThingol_7A.mp4", "7a", "S3_SeamlessLoop", p7a, 0.68, "IN THE DEEP HALLS OF MENEGROTH", "KING THINGOL MET HIS DOOM"),
            ("04_S4_SerializedLore_BerenReturnsAtSarnAthrad_7A.mp4", "7a", "S4_SerializedLore", p7a, 0.86, "BEREN RETURNED ONE LAST TIME", "FOR THE SILMARIL AT SARN ATHRAD"),
            ("05_S1_CuriosityGap_UlmoSpeaksToTuor_7B.mp4", "7b", "S1_CuriosityGap", p7b, 0.14, "THE SEA-GOD ULMO ROSE", "BEFORE A MORTAL MAN"),
            ("06_S2_LoreCorrection_MaeglinBetraysGondolin_7B.mp4", "7b", "S2_LoreCorrection", p7b, 0.48, "MORGOTH NEVER FOUND GONDOLIN", "UNTIL ONE ELF SOLD IT"),
            ("07_S3_SeamlessLoop_DragonsAndBalrogsGondolin_7B.mp4", "7b", "S3_SeamlessLoop", p7b, 0.72, "FIRE-DRAKES AND BALROGS", "STORMED THE HIDDEN CITY"),
            ("08_S4_SerializedLore_GlorfindelVsBalrog_7B.mp4", "7b", "S4_SerializedLore", p7b, 0.88, "GLORFINDEL FOUGHT A BALROG", "LONG BEFORE GANDALF EVER DID"),
            ("09_S1_CuriosityGap_EarendilSailsToValinor_7C.mp4", "7c", "S1_CuriosityGap", p7c, 0.28, "THE FIRST MORTAL TO SET FOOT", "UPON THE UNDYING LANDS"),
            ("10_S2_LoreCorrection_AncalagonTheBlackSize_7C.mp4", "7c", "S2_LoreCorrection", p7c, 0.64, "ANCALAGON SHATTERED THREE", "VOLCANIC PEAKS WHEN HE FELL"),
            ("11_S3_SeamlessLoop_FateOfLastTwoSilmarils_7C.mp4", "7c", "S3_SeamlessLoop", p7c, 0.82, "WHERE THE LAST TWO SILMARILS", "STILL BURN UNTIL WORLD'S END"),
            ("12_S4_SerializedLore_MorgothDoorOfNight_7C.mp4", "7c", "S4_SerializedLore", p7c, 0.93, "MORGOTH WAS NOT KILLED —", "HE WAS CAST BEYOND THE WORLD"),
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
                cta = "WATCH FULL PART VII FILM  •  CHRONICLES OF ARDA"
                b3 = d.textbbox((0, 0), cta, font=p5.fnt(30, bold=True))
                d.text(((1080 - (b3[2] - b3[0])) // 2, 1735), cta, fill=(232, 201, 122, 255), font=p5.fnt(30, bold=True))
                ov_png = os.path.join(tempfile.gettempdir(), f"p7ov_{fn}.png")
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
                print(f"Rendered Part VII Short [{strat}]: {fn}", flush=True)
            return out_s

        if active_specs:
            with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
                for res in ex.map(render_one_short, active_specs):
                    if res:
                        qa_targets.append(res)

    if qa_targets:
        qa_script = str(ROOT / "scripts/video_preupload_qa_gate.py")
        if os.path.exists(qa_script):
            print(f"\nRunning mandatory Pre-Upload QA Gate on {len(qa_targets)} Part VII deliverable(s)...", flush=True)
            for tgt in qa_targets:
                subprocess.run([sys.executable, qa_script, "--check", tgt], check=False)

    print("=== PART VII PACKAGING COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
