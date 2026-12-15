#!/usr/bin/env python3
"""
Package full canonical Part VI (*Túrin Turambar — The Children of Húrin*,
Episode fff70e6b-7d76-4cbc-8b90-c8a2ebca280d) into 3 feature-length YouTube films:
  - Part 6A: Túrin in Doriath, Amon Rûdh & Beleg Strongbow (Sc03–Sc09, 56 shots)
  - Part 6B: The Black Sword of Nargothrond & Fall to Glaurung (Sc10–Sc15, 48 shots)
  - Part 6C: Nienor Níniel, Slaying of Glaurung & Fate of Gurthang (Sc16–Sc21, 46 shots)

Preserves all locked canon dlg_*.wav dialogue audio, reuses Part V's -14 LUFS +
sidechain orchestral score mastering, renders 18s prestige intros, generates CTR
thumbnails, English .srt subtitles, chapter timestamps, up to 12 strategy-tagged
vertical Shorts (4 per split), and runs the Pre-Upload QA Gate on every deliverable.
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

ROOT = p5.ROOT
FFMPEG = p5.FFMPEG
FFPROBE = p5.FFPROBE
DATA = p5.DATA
REL = p5.REL
EP6_ID = "fff70e6b-7d76-4cbc-8b90-c8a2ebca280d"
AI_CUTOFF_TS = 1797093480.0  # 2026-12-12T16:38:00Z


def fetch_ep6_shots():
    """Fetch all non-cutover shots for Episode 6 ordered by scene and shot number."""
    js = r"""
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      const r = await pool.query(`
        SELECT s.scene_number, s.heading, sh.shot_number, COALESCE(sh.duration_sec, 0) AS duration_sec,
               COALESCE(sh.video_path, '') AS video_path, COALESCE(sh.storyboard_image_path, '') AS storyboard_image_path,
               COALESCE(sh.dialogue_json, '[]'::jsonb) AS dialogue_json
        FROM shots sh
        JOIN scenes s ON s.id = sh.scene_id
        WHERE sh.episode_id = $1
        ORDER BY s.scene_number, sh.shot_number
      `, [process.argv[1]]);
      process.stdout.write(JSON.stringify(r.rows));
      await pool.end();
    })();
    """
    out = subprocess.check_output(["node", "-e", js, EP6_ID], cwd=str(ROOT), text=True)
    raw = json.loads(out)
    rows = []
    for r in raw:
        heading = str(r["heading"] or "")
        if "CHAPTER CUT-OVER" in heading.upper():
            continue
        vp = str(r["video_path"] or "").lstrip("/")
        sb = str(r["storyboard_image_path"] or "").lstrip("/")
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


def build_srt_chunks(dialogue, start_t: float, shot_dur: float, start_idx: int) -> tuple[list[str], int]:
    """Split shot dialogue into synced 1–2 line SRT captions."""
    text = " ".join(d.get("text", "").strip() for d in dialogue).strip()
    if not text:
        return [], start_idx
    words = re.sub(r"\s+", " ", text).strip().split(" ")
    chunks, cur, cur_len = [], [], 0
    for w in words:
        add = len(w) + (1 if cur else 0)
        if cur and cur_len + add > 76:
            chunks.append(" ".join(cur))
            cur, cur_len = [w], len(w)
        else:
            cur.append(w)
            cur_len += add
            if cur_len >= 36 and re.search(r"[.!?;:]$", w):
                chunks.append(" ".join(cur))
                cur, cur_len = [], 0
    if cur:
        chunks.append(" ".join(cur))
    formatted = []
    for ch in chunks:
        if len(ch) <= 42:
            formatted.append(ch)
        else:
            mid = len(ch) // 2
            split_at = ch.rfind(" ", 0, mid + 8)
            if split_at < 10:
                split_at = ch.find(" ", mid)
            formatted.append((ch[:split_at].strip() + "\n" + ch[split_at + 1:].strip()) if split_at > 0 else ch)
    tot_c = sum(len(c.replace("\n", " ")) for c in formatted) or 1
    usable = max(1.0, shot_dur - 0.15)
    t_c = start_t
    srt_lines = []
    idx = start_idx
    for ci, ftxt in enumerate(formatted):
        cdur = usable * (len(ftxt.replace("\n", " ")) / tot_c)
        en_c = start_t + usable if ci == len(formatted) - 1 else min(start_t + usable, t_c + cdur)
        srt_lines.append(f"{idx}\n{p5.fmt_srt(t_c)} --> {p5.fmt_srt(max(t_c + 0.4, en_c - 0.05))}\n{ftxt}\n")
        idx += 1
        t_c = en_c
    return srt_lines, idx


def probe_dur(mp4_path: str, fallback: float) -> float:
    """Return actual media duration in seconds via ffprobe or ffmpeg stderr fallback."""
    try:
        out = subprocess.check_output(
            [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", mp4_path],
            text=True,
            timeout=15,
        ).strip()
        v = float(out)
        if v > 40:
            return v
    except Exception:
        pass
    try:
        res = subprocess.run(
            [FFMPEG, "-i", mp4_path],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=15,
        )
        m = re.search(r"Duration:\s*(\d+):(\d+):([\d.]+)", res.stderr or "")
        if m:
            v = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
            if v > 40:
                return v
    except Exception:
        pass
    return fallback


def is_shot_fresh(s: dict) -> bool:
    vp = s["video"]
    return bool(
        vp
        and os.path.exists(vp)
        and os.path.getsize(vp) > 50_000
        and os.path.getmtime(vp) >= AI_CUTOFF_TS
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["6a", "6b", "6c", "all"], default="all")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--force", action="store_true", help="Re-package and overwrite existing outputs")
    ap.add_argument("--no-score", action="store_true", help="Disable orchestral/foley bed layering")
    ap.add_argument("--skip-shorts", action="store_true", help="Skip 9:16 vertical Shorts rendering")
    ap.add_argument("--thumb-6a", default="")
    ap.add_argument("--thumb-6b", default="")
    ap.add_argument("--thumb-6c", default="")
    args = ap.parse_args()

    shots = fetch_ep6_shots()
    print(f"Loaded {len(shots)} shots for Part VI (excluding CHAPTER CUT-OVER)", flush=True)
    if not shots:
        print("ERROR: No shots found for Part VI in PostgreSQL.", file=sys.stderr)
        sys.exit(1)

    plates = ROOT / "chronicles-of-arda-web/public/images/plates"
    fallback_6a = p5.pick_fallback_image(
        [s for s in shots if 3 <= s["sc"] <= 9], 0.4, str(plates / "doriath.jpg")
    )
    fallback_6b = p5.pick_fallback_image(
        [s for s in shots if 10 <= s["sc"] <= 15], 0.5, str(plates / "nargothrond.jpg")
    )
    fallback_6c = p5.pick_fallback_image(
        [s for s in shots if 16 <= s["sc"] <= 21], 0.5, str(plates / "angband.jpg")
    )

    SPLITS = [
        {
            "tag": "6a",
            "key": "part6a_doriath_amon_rudh_beleg",
            "mp4": "The_Silmarillion_Part_6A_Turin_Doriath_Amon_Rudh_1080p.mp4",
            "yt_title": "Túrin in Doriath, Amon Rûdh & Beleg Strongbow | The Silmarillion Illustrated (Part 6A)",
            "label": "PART VIA",
            "subtitle": "OF TÚRIN TURAMBAR — DORIATH, AMON RÛDH & BELEG",
            "sc_min": 3, "sc_max": 9,
            "score_preset": "rain_hearth",
            "pill": "PART 6A · FULL FILM", "pill_col": (236, 186, 72),
            "l1": "TÚRIN &", "l2": "BELEG STRONGBOW", "l2_col": (255, 214, 96),
            "thumb_bg": args.thumb_6a if args.thumb_6a and os.path.exists(args.thumb_6a) else fallback_6a,
            "chapters": [
                (3, "Chapter XXI: Childhood of Túrin & Dor-lómin"),
                (4, "Doriath, King Thingol & The Exile of Túrin"),
                (5, "Beleg Strongbow & The Outlaws of Amon Rûdh"),
                (6, "Mîm the Petty-Dwarf & Bar-en-Danwedh"),
                (8, "The Two Captains & The Betrayal of Mîm"),
            ],
        },
        {
            "tag": "6b",
            "key": "part6b_black_sword_fall_of_nargothrond",
            "mp4": "The_Silmarillion_Part_6B_Black_Sword_Fall_of_Nargothrond_1080p.mp4",
            "yt_title": "The Black Sword of Nargothrond & Fall to Glaurung | The Silmarillion Illustrated (Part 6B)",
            "label": "PART VIB",
            "subtitle": "THE MORMEGIL, ANGLACHEL & THE SACK OF NARGOTHROND",
            "sc_min": 10, "sc_max": 15,
            "score_preset": "battle_wind",
            "pill": "PART 6B · FULL FILM", "pill_col": (132, 76, 188),
            "l1": "THE BLACK SWORD", "l2": "OF NARGOTHROND", "l2_col": (224, 186, 255),
            "thumb_bg": args.thumb_6b if args.thumb_6b and os.path.exists(args.thumb_6b) else fallback_6b,
            "chapters": [
                (10, "The Death of Beleg & The Black Blade Anglachel"),
                (11, "Gwindor Leads Túrin to Nargothrond — The Mormegil"),
                (12, "Morgoth's Host & The Bridge of Narog"),
                (13, "The Sack of Nargothrond & Glaurung's Dragon-Spell"),
                (15, "Túrin's Grief & The Search for Morwen and Nienor"),
            ],
        },
        {
            "tag": "6c",
            "key": "part6c_nienor_slaying_of_glaurung_gurthang",
            "mp4": "The_Silmarillion_Part_6C_Slaying_of_Glaurung_Gurthang_1080p.mp4",
            "yt_title": "Nienor Níniel, Slaying of Glaurung & Fate of Gurthang | The Silmarillion Illustrated (Part 6C)",
            "label": "PART VIC",
            "subtitle": "NIENOR NÍNIEL, CABED-EN-ARAS & THE STONE OF THE HAPLESS",
            "sc_min": 16, "sc_max": 21,
            "score_preset": "battle_wind",
            "pill": "PART 6C · FULL FILM", "pill_col": (218, 48, 36),
            "l1": "TÚRIN VS", "l2": "GLAURUNG THE DRAGON", "l2_col": (255, 198, 66),
            "thumb_bg": args.thumb_6c if args.thumb_6c and os.path.exists(args.thumb_6c) else fallback_6c,
            "chapters": [
                (16, "Morwen & Nienor on Amon Ethir — Glaurung's Mist"),
                (17, "Nienor Níniel Crosses the Teiglin Into Brethil"),
                (18, "Glaurung Marches Upon Brethil & Cabed-en-Aras"),
                (19, "Gurthang Cleaves the Father of Dragons"),
                (20, "The Doom of Nienor & The Stone of the Hapless"),
            ],
        },
    ]

    selected = [sp for sp in SPLITS if args.only in ("all", sp["tag"])]
    score_beds = None
    qa_targets = []
    split_durations = {}

    for sp in selected:
        all_split_shots = [s for s in shots if sp["sc_min"] <= s["sc"] <= sp["sc_max"]]
        ready_shots = [s for s in all_split_shots if is_shot_fresh(s)]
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
                split_durations[sp["key"]] = float(m_prev.get("runtimeMinutes") or 27.0) * 60.0
                split_durations[sp["tag"]] = split_durations[sp["key"]]
            except Exception:
                split_durations[sp["key"]] = 1620.0
                split_durations[sp["tag"]] = 1620.0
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
            new_lines, srt_idx = build_srt_chunks(s["dialogue"], cur_t, s["dur"], srt_idx)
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
                "🎁 Free 17-Page Art Book + Monthly Collector Giveaway: https://chroniclesofarda.com/giveaways",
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

    # === STRATEGY-TAGGED VIRAL SHORTS FOR PART VI (RENDERED WHENEVER SOURCE ACT EXISTS) ===
    if not args.skip_shorts:
        shorts_dir = REL / "part6_shorts_12"
        shorts_dir.mkdir(parents=True, exist_ok=True)
        p6a = str(REL / "part6a_doriath_amon_rudh_beleg/The_Silmarillion_Part_6A_Turin_Doriath_Amon_Rudh_1080p.mp4")
        p6b = str(REL / "part6b_black_sword_fall_of_nargothrond/The_Silmarillion_Part_6B_Black_Sword_Fall_of_Nargothrond_1080p.mp4")
        p6c = str(REL / "part6c_nienor_slaying_of_glaurung_gurthang/The_Silmarillion_Part_6C_Slaying_of_Glaurung_Gurthang_1080p.mp4")

        real_durs = {
            k: probe_dur(p, split_durations.get(k, 1600.0))
            for k, p in (
                ("6a", p6a),
                ("6b", p6b),
                ("6c", p6c),
            )
            if os.path.exists(p)
        }

        def pct_ts(tag: str, frac: float) -> int:
            dur = real_durs.get(tag, 1500.0)
            return max(20, int(min(dur - 38, dur * frac)))

        SHORTS_SPECS = [
            ("01_S2_LoreCorrection_MorgothCurseOfHurin_6A.mp4", "6a", "S2_LoreCorrection", p6a, 0.14, "MORGOTH'S DARKEST CURSE", "WAS NEVER UPON ONE MAN ALONE"),
            ("02_S1_CuriosityGap_HelmOfHadorDoriath_6A.mp4", "6a", "S1_CuriosityGap", p6a, 0.34, "THE DRAGON-HELM THAT", "TERRIFIED THE ORCS OF ANGBAND"),
            ("03_S3_SeamlessLoop_BelegStrongbowOutlaws_6A.mp4", "6a", "S3_SeamlessLoop", p6a, 0.62, "THE GREATEST ELF ARCHER", "SOUGHT HIS FRIEND IN THE WILDS"),
            ("04_S4_SerializedLore_MimBetrayalAmonRudh_6A.mp4", "6a", "S4_SerializedLore", p6a, 0.86, "THE PETTY-DWARF'S CURSE", "AT BAR-EN-DANWEDH"),
            ("05_S2_LoreCorrection_BlackBladeAnglachel_6B.mp4", "6b", "S2_LoreCorrection", p6b, 0.18, "THE SENTIENT SWORD THAT", "DRANK ITS OWN MASTER'S BLOOD"),
            ("06_S1_CuriosityGap_TurinSlaysBelegByMistake_6B.mp4", "6b", "S1_CuriosityGap", p6b, 0.32, "TOLKIEN'S MOST TRAGIC", "MISTAKE IN THE DARK OF NIGHT"),
            ("07_S3_SeamlessLoop_FallOfNargothrondBridge_6B.mp4", "6b", "S3_SeamlessLoop", p6b, 0.66, "ONE STONE BRIDGE SEALED", "THE DOOM OF NARGOTHROND"),
            ("08_S4_SerializedLore_SpellOfGlaurung_6B.mp4", "6b", "S4_SerializedLore", p6b, 0.84, "NO FIRE COULD EQUAL", "THE DRAGON-SPELL OF GLAURUNG"),
            ("09_S1_CuriosityGap_GlaurungErasesNienor_6C.mp4", "6c", "S1_CuriosityGap", p6c, 0.18, "CURSED WITH SILENCE", "BY THE FATHER OF DRAGONS"),
            ("10_S3_SeamlessLoop_CabedEnArasLeap_6C.mp4", "6c", "S3_SeamlessLoop", p6c, 0.56, "BENEATH CABED-EN-ARAS", "THE BLACK BLADE STRUCK UP"),
            ("11_S2_LoreCorrection_GurthangSpeaksBeforeDeath_6C.mp4", "6c", "S2_LoreCorrection", p6c, 0.80, "THE ONLY SWORD IN ARDA", "THAT SPOKE BACK TO ITS WIELDER"),
            ("12_S4_SerializedLore_StoneOfTheHapless_6C.mp4", "6c", "S4_SerializedLore", p6c, 0.92, "TWO NAMES CARVED UPON", "THE STONE OF THE HAPLESS"),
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
                b1 = d.textbbox((0, 0), h1, font=p5.fnt(56, impact=True))
                d.text(((1080 - (b1[2] - b1[0])) // 2, 108), h1, fill=(232, 201, 122, 255), font=p5.fnt(56, impact=True))
                b2 = d.textbbox((0, 0), h2, font=p5.fnt(40, impact=True))
                d.text(((1080 - (b2[2] - b2[0])) // 2, 202), h2, fill=(244, 239, 230, 255), font=p5.fnt(40, impact=True))
                cta = "WATCH FULL PART VI FILM  •  CHRONICLES OF ARDA"
                b3 = d.textbbox((0, 0), cta, font=p5.fnt(30, bold=True))
                d.text(((1080 - (b3[2] - b3[0])) // 2, 1735), cta, fill=(232, 201, 122, 255), font=p5.fnt(30, bold=True))
                ov_png = os.path.join(tempfile.gettempdir(), f"p6ov_{fn}.png")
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
                print(f"Rendered Part VI Short [{strat}]: {fn}", flush=True)
            return out_s

        if active_specs:
            with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
                for res in ex.map(render_one_short, active_specs):
                    if res:
                        qa_targets.append(res)

    if qa_targets:
        qa_script = str(ROOT / "scripts/video_preupload_qa_gate.py")
        py_cands = [
            str(ROOT / "companion-gpu-worker/.venv/bin/python3"),
            str(ROOT / "companion-gpu-worker/.venv/Scripts/python.exe"),
            sys.executable,
        ]
        py_bin = next((p for p in py_cands if os.path.exists(p)), sys.executable)
        print(f"\nRunning mandatory Pre-Upload QA Gate on {len(qa_targets)} Part VI deliverable(s)...", flush=True)
        for tgt in qa_targets:
            subprocess.run([py_bin, qa_script, "--check", tgt], check=False)

    print("=== PART VI PACKAGING COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
