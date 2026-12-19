#!/usr/bin/env python3
"""
Package full canonical Part VIII (*Akallabêth — The Downfall of Númenor*,
Episode 603b44d7-365c-49d0-8bad-c63203f43fd2) into 3 feature-length YouTube films:
  - Part 8A: The Rise of Númenor & The Ban of the Valar (Sc03–Sc08, 48 shots)
  - Part 8B: Ar-Pharazôn, Captive Sauron & The Burning of Nimloth (Sc09–Sc13, 40 shots)
  - Part 8C: The Great Armament & The Drowning of Númenor (Sc14–Sc18, 38 shots)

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
EP8_ID = "603b44d7-365c-49d0-8bad-c63203f43fd2"


def fetch_ep8_shots():
    """Fetch all non-cutover shots for Episode 8 ordered by scene and shot number."""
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
    out = subprocess.check_output(["node", "-e", js, EP8_ID], cwd=str(ROOT), env=env, text=True)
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
    ap.add_argument("--only", choices=["8a", "8b", "8c", "all"], default="all")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--force", action="store_true", help="Re-package and overwrite existing outputs")
    ap.add_argument("--no-score", action="store_true", help="Disable orchestral/foley bed layering")
    ap.add_argument("--skip-shorts", action="store_true", help="Skip 9:16 vertical Shorts rendering")
    ap.add_argument("--thumb-8a", default="")
    ap.add_argument("--thumb-8b", default="")
    ap.add_argument("--thumb-8c", default="")
    args = ap.parse_args()

    shots = fetch_ep8_shots()
    print(f"Loaded {len(shots)} shots for Part VIII (excluding CHAPTER CUT-OVER)", flush=True)
    if not shots:
        print("ERROR: No shots found for Part VIII in PostgreSQL.", file=sys.stderr)
        sys.exit(1)

    plates = ROOT / "chronicles-of-arda-web/public/images/plates"
    fallback_8a = p5.pick_fallback_image(
        [s for s in shots if 3 <= s["sc"] <= 8], 0.35, str(plates / "numenor.jpg")
    )
    fallback_8b = p5.pick_fallback_image(
        [s for s in shots if 9 <= s["sc"] <= 13], 0.55, str(plates / "iron_crown.jpg")
    )
    fallback_8c = p5.pick_fallback_image(
        [s for s in shots if 14 <= s["sc"] <= 18], 0.60, str(plates / "numenor.jpg")
    )

    SPLITS = [
        {
            "tag": "8a",
            "key": "part8a_rise_of_numenor_ban_of_the_valar",
            "mp4": "The_Silmarillion_Part_8A_Rise_of_Numenor_Ban_of_Valar_1080p.mp4",
            "yt_title": "The Rise of Númenor & The Ban of the Valar | Akallabêth Illustrated (Part 8A)",
            "label": "PART VIIIA",
            "subtitle": "AKALLABÊTH — THE GIFT OF ELENNA, ELROS & THE BAN OF THE VALAR",
            "sc_min": 3, "sc_max": 8,
            "score_preset": "valinor_harp",
            "pill": "PART 8A · FULL FILM", "pill_col": (236, 186, 72),
            "l1": "THE RISE OF", "l2": "NÚMENOR", "l2_col": (255, 214, 96),
            "thumb_bg": args.thumb_8a if args.thumb_8a and os.path.exists(args.thumb_8a) else fallback_8a,
            "chapters": [
                (3, "The Gift of Elenna — The Star-Isle Raised From the Sea"),
                (4, "Eönwë's Teaching, Elros Tar-Minyatur & The Meneltarma"),
                (5, "The White Tree Nimloth, Armenelos & The Ban of the Valar"),
                (6, "The Mariners of Númenor & The First Shadow of Mortality"),
                (7, "Messengers of Manwë — The Gift of Ilúvatar & The Doom of Men"),
                (8, "The Pride of the Kings & The Shadow of Sauron in Middle-earth"),
            ],
        },
        {
            "tag": "8b",
            "key": "part8b_ar_pharazon_sauron_temple_of_melkor",
            "mp4": "The_Silmarillion_Part_8B_ArPharazon_Captive_Sauron_Nimloth_1080p.mp4",
            "yt_title": "Ar-Pharazôn, Captive Sauron & The Temple of Morgoth | Akallabêth Illustrated (Part 8B)",
            "label": "PART VIIIB",
            "subtitle": "AKALLABÊTH — AR-PHARAZÔN, SAURON'S DECEPTION & THE BURNING OF NIMLOTH",
            "sc_min": 9, "sc_max": 13,
            "score_preset": "rain_hearth",
            "pill": "PART 8B · FULL FILM", "pill_col": (218, 62, 38),
            "l1": "SAURON IN", "l2": "NÚMENOR", "l2_col": (255, 198, 72),
            "thumb_bg": args.thumb_8b if args.thumb_8b and os.path.exists(args.thumb_8b) else fallback_8b,
            "chapters": [
                (9, "The Sceptre Divided — Gimilkhâd, Tar-Palantir & The Faithful"),
                (10, "Ar-Pharazôn Seizes the Throne, Queen Tar-Míriel & Umbar"),
                (11, "Sauron Humbles Himself & Enters Númenor in Chains"),
                (12, "Sauron's Poisoned Counsel & Isildur Saves the Fruit of Nimloth"),
                (13, "The Temple of Melkor & The Persecution of the Faithful"),
            ],
        },
        {
            "tag": "8c",
            "key": "part8c_great_armament_drowning_of_numenor",
            "mp4": "The_Silmarillion_Part_8C_Downfall_of_Numenor_Elendil_1080p.mp4",
            "yt_title": "The Great Armament & The Drowning of Númenor | Akallabêth Illustrated (Part 8C)",
            "label": "PART VIIIC",
            "subtitle": "AKALLABÊTH — THE GREAT ARMAMENT, ILÚVATAR'S WRATH & ELENDIL'S ESCAPE",
            "sc_min": 14, "sc_max": 18,
            "score_preset": "battle_wind",
            "pill": "PART 8C · FINALE", "pill_col": (98, 168, 255),
            "l1": "THE DOWNFALL", "l2": "OF NÚMENOR", "l2_col": (182, 224, 255),
            "thumb_bg": args.thumb_8c if args.thumb_8c and os.path.exists(args.thumb_8c) else fallback_8c,
            "chapters": [
                (14, "Amandil's Last Voyage to Valinor & Elendil's Secret Ships"),
                (15, "The Great Armament Forged & The Eagles of Manwë Over Meneltarma"),
                (16, "Ar-Pharazôn Sets Foot on Aman — Ilúvatar Breaks and Bends the World"),
                (17, "The Great Wave Drowns Númenor — Sauron Flees & Elendil Escapes"),
                (18, "The Straight Road Lost & The Drowned Summit of Meneltarma"),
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

    # === 12 STRATEGY-TAGGED VERTICAL 9:16 VIRAL SHORTS FOR PART VIII ===
    if not args.skip_shorts:
        shorts_dir = REL / "part8_shorts_12"
        shorts_dir.mkdir(parents=True, exist_ok=True)
        p8a = str(REL / "part8a_rise_of_numenor_ban_of_the_valar/The_Silmarillion_Part_8A_Rise_of_Numenor_Ban_of_Valar_1080p.mp4")
        p8b = str(REL / "part8b_ar_pharazon_sauron_temple_of_melkor/The_Silmarillion_Part_8B_ArPharazon_Captive_Sauron_Nimloth_1080p.mp4")
        p8c = str(REL / "part8c_great_armament_drowning_of_numenor/The_Silmarillion_Part_8C_Downfall_of_Numenor_Elendil_1080p.mp4")

        real_durs = {
            k: p6.probe_dur(p, split_durations.get(k, 1500.0))
            for k, p in (("8a", p8a), ("8b", p8b), ("8c", p8c))
            if os.path.exists(p)
        }

        def pct_ts(tag: str, frac: float) -> int:
            dur = real_durs.get(tag, 1500.0)
            return max(20, int(min(dur - 38, dur * frac)))

        SHORTS_SPECS = [
            ("01_S2_LoreCorrection_WhyElrosChoseMortality_8A.mp4", "8a", "S2_LoreCorrection", p8a, 0.22, "ELROND'S TWIN BROTHER CHOSE", "TO DIE AS A MORTAL KING"),
            ("02_S1_CuriosityGap_BanOfTheValarNumenor_8A.mp4", "8a", "S1_CuriosityGap", p8a, 0.45, "THE ONE FORBIDDEN HORIZON", "NO NÚMENÓREAN COULD SAIL"),
            ("03_S3_SeamlessLoop_GiftOfMenDeathIluvatar_8A.mp4", "8a", "S3_SeamlessLoop", p8a, 0.72, "WHY EVEN THE ELVES ENVIED", "THE MORTAL GIFT OF MEN"),
            ("04_S4_SerializedLore_ShadowFallsOnNumenor_8A.mp4", "8a", "S4_SerializedLore", p8a, 0.88, "THE GREATEST HUMAN EMPIRE", "BEGAN TO FEAR DEATH ITSELF"),
            ("05_S1_CuriosityGap_SauronSurrendersToArPharazon_8B.mp4", "8b", "S1_CuriosityGap", p8b, 0.42, "SAURON KNELT IN CHAINS", "TO DESTROY NÚMENOR FROM WITHIN"),
            ("06_S2_LoreCorrection_IsildurStealsNimlothFruit_8B.mp4", "8b", "S2_LoreCorrection", p8b, 0.66, "BEFORE THE ONE RING, ISILDUR", "RISKS HIS LIFE FOR ONE FRUIT"),
            ("07_S3_SeamlessLoop_TempleOfMorgothArmenelos_8B.mp4", "8b", "S3_SeamlessLoop", p8b, 0.82, "SAURON BUILT A TEMPLE OF FIRE", "TO WORSHIP MORGOTH IN NÚMENOR"),
            ("08_S4_SerializedLore_QueenTarMirielUsurped_8B.mp4", "8b", "S4_SerializedLore", p8b, 0.26, "THE RIGHTFUL QUEEN OF NÚMENOR", "WHOSE CROWN WAS STOLEN"),
            ("09_S1_CuriosityGap_AmandilSailsWestAlone_8C.mp4", "8c", "S1_CuriosityGap", p8c, 0.14, "ELENDIL'S FATHER SAILED WEST", "AND NEVER RETURNED"),
            ("10_S2_LoreCorrection_IluvatarBendsTheFlatWorld_8C.mp4", "8c", "S2_LoreCorrection", p8c, 0.56, "GOD HIMSELF STEPPED IN AND", "BENT MIDDLE-EARTH INTO A SPHERE"),
            ("11_S3_SeamlessLoop_SauronLosesFairFormForever_8C.mp4", "8c", "S3_SeamlessLoop", p8c, 0.76, "THE EXACT MOMENT SAURON LOST", "HIS FAIR FORM FOREVER"),
            ("12_S4_SerializedLore_ElendilNineShipsGondorArnor_8C.mp4", "8c", "S4_SerializedLore", p8c, 0.88, "NINE SHIPS SURVIVED THE WAVE", "AND FOUNDED GONDOR AND ARNOR"),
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
                cta = "WATCH FULL PART VIII FILM  •  CHRONICLES OF ARDA"
                b3 = d.textbbox((0, 0), cta, font=p5.fnt(30, bold=True))
                d.text(((1080 - (b3[2] - b3[0])) // 2, 1735), cta, fill=(232, 201, 122, 255), font=p5.fnt(30, bold=True))
                ov_png = os.path.join(tempfile.gettempdir(), f"p8ov_{fn}.png")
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
                print(f"Rendered Part VIII Short [{strat}]: {fn}", flush=True)
            return out_s

        if active_specs:
            with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
                for res in ex.map(render_one_short, active_specs):
                    if res:
                        qa_targets.append(res)

    if qa_targets:
        qa_script = str(ROOT / "scripts/video_preupload_qa_gate.py")
        if os.path.exists(qa_script):
            print(f"\nRunning mandatory Pre-Upload QA Gate on {len(qa_targets)} Part VIII deliverable(s)...", flush=True)
            for tgt in qa_targets:
                subprocess.run([sys.executable, qa_script, "--check", tgt], check=False)

    print("=== PART VIII PACKAGING COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
