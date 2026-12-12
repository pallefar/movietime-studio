#!/usr/bin/env python3
"""
Package Part IV (221 shots, 36 scenes, 132.9 min) into 3 clean YouTube feature films:
  - Part 4A (Scenes 2..12):  The Realms of Beleriand & The Hidden City of Gondolin (~39.4 min)
  - Part 4B (Scenes 13..26): The Curse of Maeglin & The Coming of Men (~57.5 min)
  - Part 4C (Scenes 27..36): Fingolfin vs. Morgoth: The Fall of the High King (~36.7 min)

For each split:
  1. Custom 18s 1080p24 prestige TV intro (matching Parts 1-3 with PART IVA/IVB/IVC)
  2. Smooth 1080p24 MP4 concat (parallel normalized across CPU cores — zero GPU!)
  3. High-CTR Viral 1280x720 Thumbnail (clean + titled YouTube editions)
  4. Synced English .srt subtitles + YouTube chapter timestamps & SEO metadata JSON
  5. 12 Strategy-Tagged Vertical 9:16 Viral Shorts (3 each across S1, S2, S3, S4)
  6. Automatic Pre-Upload QA Gate (--check) for all 3 films + all 12 Shorts!
"""
import argparse
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FFMPEG = str(ROOT / "node_modules/ffmpeg-static" / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg"))
if not os.path.exists(FFMPEG):
    FFMPEG = "ffmpeg"
DATA = ROOT / "data"
REL = DATA / "projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
EP4_ID = "1904f1e1-6ac6-4e69-a01d-86bcc8b980af"

FONT_IMPACT = next((p for p in ["/System/Library/Fonts/Supplemental/Impact.ttf", "C:/Windows/Fonts/impact.ttf"] if os.path.exists(p)), "")
FONT_GEORGIA = next((p for p in ["/System/Library/Fonts/Supplemental/Georgia.ttf", "C:/Windows/Fonts/georgia.ttf"] if os.path.exists(p)), "")
FONT_GEORGIA_B = next((p for p in ["/System/Library/Fonts/Supplemental/Georgia Bold.ttf", "C:/Windows/Fonts/georgiab.ttf"] if os.path.exists(p)), FONT_GEORGIA)


def fnt(sz: int, impact: bool = False, bold: bool = False):
    if impact and os.path.exists(FONT_IMPACT):
        return ImageFont.truetype(FONT_IMPACT, sz)
    p = FONT_GEORGIA_B if bold else FONT_GEORGIA
    return ImageFont.truetype(p, sz) if os.path.exists(p) else ImageFont.load_default()


def draw_stroke(draw, xy, text, font, fill, stroke=(8, 8, 12), sw=10):
    x, y = xy
    draw.text((x + 6, y + 8), text, font=font, fill=(0, 0, 0, 215))
    draw.text((x, y), text, font=font, fill=fill, stroke_width=sw, stroke_fill=stroke)


def fmt_srt(sec: float) -> str:
    ms = int(round((sec % 1) * 1000))
    if ms >= 1000:
        sec += 1
        ms = 0
    s = int(sec)
    return f"{s // 3600:02d}:{(s % 3600) // 60:02d}:{s % 60:02d},{ms:03d}"


def fmt_yt_ts(sec: float) -> str:
    s = max(0, int(sec))
    h, m, r = s // 3600, (s % 3600) // 60, s % 60
    return f"{h}:{m:02d}:{r:02d}" if h > 0 else f"{m:02d}:{r:02d}"


def render_prestige_intro_18s(part_label: str, subtitle: str, bg_img: str, out_mp4: str):
    if os.path.exists(out_mp4) and os.path.getsize(out_mp4) > 500_000:
        return
    im = Image.open(bg_img).convert("RGB")
    scale = max(1920 / im.width, 1080 / im.height)
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.Resampling.LANCZOS)
    im = im.crop(((im.width - 1920) // 2, (im.height - 1080) // 2, (im.width + 1920) // 2, (im.height + 1080) // 2))
    im = Image.alpha_composite(im.convert("RGBA"), Image.new("RGBA", (1920, 1080), (8, 10, 16, 155)))
    d = ImageDraw.Draw(im)
    d.line([(180, 120), (1740, 120)], fill=(200, 162, 83, 180), width=2)
    d.line([(180, 960), (1740, 960)], fill=(200, 162, 83, 180), width=2)
    ey = "CHRONICLES OF ARDA  ·  PRESENTS"
    b = d.textbbox((0, 0), ey, font=fnt(30))
    d.text(((1920 - (b[2] - b[0])) // 2, 310), ey, fill=(232, 201, 122, 255), font=fnt(30))
    t1 = "THE SILMARILLION ILLUSTRATED"
    b = d.textbbox((0, 0), t1, font=fnt(78, bold=True))
    d.text(((1920 - (b[2] - b[0])) // 2, 385), t1, fill=(244, 239, 230, 255), font=fnt(78, bold=True))
    d.line([(680, 505), (1240, 505)], fill=(200, 162, 83, 255), width=3)
    b = d.textbbox((0, 0), part_label, font=fnt(48, bold=True))
    d.text(((1920 - (b[2] - b[0])) // 2, 535), part_label, fill=(232, 201, 122, 255), font=fnt(48, bold=True))
    b = d.textbbox((0, 0), subtitle, font=fnt(38))
    d.text(((1920 - (b[2] - b[0])) // 2, 615), subtitle, fill=(224, 218, 206, 255), font=fnt(38))
    png = out_mp4 + ".png"
    im.convert("RGB").save(png, "PNG")

    p1a_cands = list((REL / "part1a_ainulindale_valaquenta").glob("*.mp4"))
    if p1a_cands:
        cmd = [
            FFMPEG, "-y",
            "-loop", "1", "-t", "18", "-i", png,
            "-ss", "0", "-t", "18", "-i", str(p1a_cands[0]),
            "-vf", "zoompan=z='min(zoom+0.0002,1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=432:s=1920x1080:fps=24,fade=t=in:st=0:d=1.2,fade=t=out:st=16.5:d=1.5,format=yuv420p",
            "-map", "0:v", "-map", "1:a",
            "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            "-t", "18", "-movflags", "+faststart",
            out_mp4,
        ]
    else:
        cmd = [
            FFMPEG, "-y",
            "-loop", "1", "-t", "18", "-i", png,
            "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
            "-vf", "zoompan=z='min(zoom+0.0002,1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=432:s=1920x1080:fps=24,fade=t=in:st=0:d=1.2,fade=t=out:st=16.5:d=1.5,format=yuv420p",
            "-map", "0:v", "-map", "1:a",
            "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            "-t", "18", "-movflags", "+faststart",
            out_mp4,
        ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    os.remove(png)
    print(f"Rendered 18s prestige intro: {out_mp4}", flush=True)


def fetch_ep4_shots():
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
    out = subprocess.check_output(["node", "-e", js, EP4_ID], cwd=str(ROOT), text=True)
    raw = json.loads(out)
    rows = []
    for r in raw:
        vp = str(r["video_path"] or "").lstrip("/")
        sb = str(r["storyboard_image_path"] or "").lstrip("/")
        rows.append({
            "sc": int(r["scene_number"]),
            "heading": str(r["heading"] or ""),
            "sh": int(r["shot_number"]),
            "dur": float(r["duration_sec"] or 0),
            "video": str(DATA / vp) if vp else "",
            "storyboard": str(DATA / sb) if sb else "",
            "dialogue": r["dialogue_json"] if isinstance(r["dialogue_json"], list) else [],
        })
    return rows


def normalize_one_shot(args):
    src_video, out_mp4 = args
    if os.path.exists(out_mp4) and os.path.getsize(out_mp4) > 20_000:
        return out_mp4
    subprocess.run([
        FFMPEG, "-y", "-i", src_video,
        "-vf", "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,format=yuv420p",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        out_mp4,
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return out_mp4


def make_ctr_thumb(bg_path: str, pill: str, pill_col: tuple, l1: str, l2: str, l2_col: tuple, out_jpg: str):
    im = Image.open(bg_path).convert("RGB")
    scale = max(1280 / im.width, 720 / im.height)
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.Resampling.LANCZOS)
    im = im.crop(((im.width - 1280) // 2, (im.height - 720) // 2, (im.width + 1280) // 2, (im.height + 720) // 2))
    im = ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.18)).enhance(1.14).convert("RGBA")
    ov = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y in range(720):
        a = int(195 * max(0, (y - 370) / 350.0) ** 1.15)
        d.line([(0, y), (1280, y)], fill=(8, 8, 14, a))
    im = Image.alpha_composite(im, ov)
    d = ImageDraw.Draw(im)
    pw = 24 * len(pill) + 46
    d.rounded_rectangle([48, 44, 48 + pw, 114], radius=12, fill=(*pill_col, 255))
    ptxt = (12, 12, 16, 255) if sum(pill_col) > 380 else (255, 255, 255, 255)
    d.text((70, 52), pill, font=fnt(44, impact=True), fill=ptxt)
    draw_stroke(d, (48, 460), l1, fnt(114, impact=True), (255, 255, 255), (8, 8, 12), 10)
    draw_stroke(d, (48, 574), l2, fnt(118, impact=True), l2_col, (8, 8, 12), 10)
    im.convert("RGB").save(out_jpg, "JPEG", quality=94)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--thumb-4a", default="")
    ap.add_argument("--thumb-4b", default="")
    ap.add_argument("--thumb-4c", default="")
    ap.add_argument("--workers", type=int, default=6)
    args = ap.parse_args()

    shots = fetch_ep4_shots()
    print(f"Loaded {len(shots)} shots for Part IV", flush=True)

    fallback_4a = str(REL / "shopify_merch_pack/03_mugs_and_deskmats/deskmat_two_trees_4800x2400.jpg")
    fallback_4b = str(REL / "shopify_merch_pack/02_character_apparel_and_posters/melkor_art_only_4500x5400.png")
    fallback_4c = str(REL / "shopify_merch_pack/02_character_apparel_and_posters/fingolfin_art_only_4500x5400.png")

    SPLITS = [
        {
            "key": "part4a_realms_of_beleriand_gondolin",
            "mp4": "The_Silmarillion_Part_4A_Realms_of_Beleriand_and_Gondolin_1080p.mp4",
            "yt_title": "The Realms of Beleriand & The Hidden City of Gondolin | The Silmarillion Illustrated (Part 4A)",
            "label": "PART IVA",
            "subtitle": "OF BELERIAND & THE HIDDEN CITY OF GONDOLIN",
            "sc_min": 2, "sc_max": 12,
            "pill": "PART 4A · FULL FILM", "pill_col": (236, 186, 72),
            "l1": "HIDDEN CITY", "l2": "OF GONDOLIN", "l2_col": (255, 214, 96),
            "thumb_bg": args.thumb_4a if args.thumb_4a and os.path.exists(args.thumb_4a) else fallback_4a,
            "chapters": [
                (2, "Chapter XIV: Of Beleriand and its Realms"),
                (8, "Chapter XV: Of the Noldor in Beleriand — Nargothrond & Gondolin"),
            ],
        },
        {
            "key": "part4b_maeglin_and_coming_of_men",
            "mp4": "The_Silmarillion_Part_4B_Maeglin_and_Coming_of_Men_1080p.mp4",
            "yt_title": "The Curse of Maeglin & The Coming of Men into Beleriand | The Silmarillion Illustrated (Part 4B)",
            "label": "PART IVB",
            "subtitle": "OF MAEGLIN & THE COMING OF MEN INTO THE WEST",
            "sc_min": 13, "sc_max": 26,
            "pill": "PART 4B · FULL FILM", "pill_col": (56, 146, 188),
            "l1": "THE DARK ELF", "l2": "& FIRST MEN", "l2_col": (160, 224, 255),
            "thumb_bg": args.thumb_4b if args.thumb_4b and os.path.exists(args.thumb_4b) else fallback_4b,
            "chapters": [
                (13, "Chapter XVI: Of Maeglin — Eöl, Aredhel & the Secret Shadow"),
                (20, "Chapter XVII: Of the Coming of Men into the West — Bëor, Haleth & Hador"),
            ],
        },
        {
            "key": "part4c_ruin_of_beleriand_fall_of_fingolfin",
            "mp4": "The_Silmarillion_Part_4C_Fingolfin_vs_Morgoth_1080p.mp4",
            "yt_title": "Fingolfin vs. Morgoth: The Ruin of Beleriand & Fall of the High King | The Silmarillion (Part 4C)",
            "label": "PART IVC",
            "subtitle": "THE RUIN OF BELERIAND & THE FALL OF FINGOLFIN",
            "sc_min": 27, "sc_max": 36,
            "pill": "PART 4C · FULL FILM", "pill_col": (218, 48, 36),
            "l1": "FINGOLFIN VS", "l2": "MORGOTH", "l2_col": (255, 198, 66),
            "thumb_bg": args.thumb_4c if args.thumb_4c and os.path.exists(args.thumb_4c) else fallback_4c,
            "chapters": [
                (27, "Chapter XVIII: Of the Ruin of Beleriand — Dagor Bragollach (Battle of Sudden Flame)"),
                (31, "The High King's Ride to the Gates of Angband"),
                (33, "Fingolfin vs. Morgoth: Seven Wounds & the Hammer Grond"),
                (36, "Credits & Epilogue of the High King"),
            ],
        },
    ]

    qa_targets = []

    for sp in SPLITS:
        out_dir = REL / sp["key"]
        out_dir.mkdir(parents=True, exist_ok=True)
        intro_mp4 = str(out_dir / f"intro_{sp['key']}_18s.mp4")
        render_prestige_intro_18s(sp["label"], sp["subtitle"], sp["thumb_bg"], intro_mp4)

        sub_shots = [s for s in shots if sp["sc_min"] <= s["sc"] <= sp["sc_max"] and s["video"] and os.path.exists(s["video"])]
        norm_dir = out_dir / "_norm"
        norm_dir.mkdir(exist_ok=True)

        # Normalize shots in parallel across Mac CPU cores!
        jobs = [(s["video"], str(norm_dir / f"sh_{s['sh']:03d}.mp4")) for s in sub_shots]
        print(f"Normalizing {len(jobs)} shots for {sp['key']} across {args.workers} CPU threads...", flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            list(ex.map(normalize_one_shot, jobs))

        concat_list = [intro_mp4]
        srt_lines = []
        srt_idx = 1
        cur_t = 18.0
        sc_start_times = {}

        for s in sub_shots:
            if s["sc"] not in sc_start_times:
                sc_start_times[s["sc"]] = cur_t
            concat_list.append(str(norm_dir / f"sh_{s['sh']:03d}.mp4"))
            text = " ".join(d.get("text", "").strip() for d in s["dialogue"]).strip()
            if text:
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
                usable = max(1.0, s["dur"] - 0.15)
                t_c = cur_t
                for ci, ftxt in enumerate(formatted):
                    cdur = usable * (len(ftxt.replace("\n", " ")) / tot_c)
                    en_c = cur_t + usable if ci == len(formatted) - 1 else min(cur_t + usable, t_c + cdur)
                    srt_lines.append(f"{srt_idx}\n{fmt_srt(t_c)} --> {fmt_srt(max(t_c + 0.4, en_c - 0.05))}\n{ftxt}\n")
                    srt_idx += 1
                    t_c = en_c
            cur_t += s["dur"]

        cf = out_dir / "concat.txt"
        cf.write_text("\n".join(f"file '{p}'" for p in concat_list), encoding="utf-8")
        final_mp4 = str(out_dir / sp["mp4"])
        subprocess.run([
            FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(cf),
            "-c", "copy", "-movflags", "+faststart", final_mp4,
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        # Clean temp _norm folder to keep Mac SSD super light!
        shutil.rmtree(norm_dir, ignore_errors=True)

        # Save English SRT in root + languages/en/
        lang_en = out_dir / "languages" / "en"
        lang_en.mkdir(parents=True, exist_ok=True)
        (out_dir / "subtitles_en.srt").write_text("\n".join(srt_lines), encoding="utf-8")
        (lang_en / "subtitles.srt").write_text("\n".join(srt_lines), encoding="utf-8")

        # Save clean + titled High-CTR Thumbnails
        shutil.copy2(sp["thumb_bg"], str(out_dir / "thumbnail_clean.jpg"))
        thumb = str(out_dir / "thumbnail_1280x720.jpg")
        make_ctr_thumb(sp["thumb_bg"], sp["pill"], sp["pill_col"], sp["l1"], sp["l2"], sp["l2_col"], thumb)

        # Chapter timestamps + YouTube SEO Metadata
        ch_lines = ["00:00 Prestige Opening Title Sequence"]
        for sc_num, title in sp["chapters"]:
            if sc_num in sc_start_times:
                ch_lines.append(f"{fmt_yt_ts(sc_start_times[sc_num])} {title}")
        meta = {
            "key": sp["key"],
            "title": sp["yt_title"],
            "runtimeMinutes": round(cur_t / 60.0, 2),
            "shots": len(sub_shots),
            "masterMp4": final_mp4,
            "thumbnail": thumb,
            "thumbnailClean": str(out_dir / "thumbnail_clean.jpg"),
            "subtitlesEn": str(out_dir / "subtitles_en.srt"),
            "chapters": ch_lines,
            "description": "\n".join([
                f"{sp['yt_title']} — Full AI-animated illustrated epic with locked canon voice acting.",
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
        (out_dir / "youtube_metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        qa_targets.append(final_mp4)
        print(f"PACKAGED {sp['key']}: {final_mp4} ({cur_t/60:.1f} min, {os.path.getsize(final_mp4)//(1024*1024)} MB)", flush=True)

    # === 12 STRATEGY-TAGGED VIRAL SHORTS FOR PART IV ===
    shorts_dir = REL / "part4_shorts_12"
    shorts_dir.mkdir(parents=True, exist_ok=True)
    p4a = str(REL / "part4a_realms_of_beleriand_gondolin/The_Silmarillion_Part_4A_Realms_of_Beleriand_and_Gondolin_1080p.mp4")
    p4b = str(REL / "part4b_maeglin_and_coming_of_men/The_Silmarillion_Part_4B_Maeglin_and_Coming_of_Men_1080p.mp4")
    p4c = str(REL / "part4c_ruin_of_beleriand_fall_of_fingolfin/The_Silmarillion_Part_4C_Fingolfin_vs_Morgoth_1080p.mp4")

    SHORTS_SPECS = [
        ("01_S2_LoreCorrection_GondolinHiddenValley_4A.mp4", "S2_LoreCorrection", p4a, 1780, "THE SECRET ELVEN CITY", "MORGOTH COULDN'T FIND FOR 400 YEARS"),
        ("02_S2_LoreCorrection_DarkElfEolSword_4B.mp4", "S2_LoreCorrection", p4b, 620, "THE BLACK METEOR SWORD", "FORGED BY THE DARK ELF EÖL"),
        ("03_S2_LoreCorrection_FingolfinWoundedAGod_4C.mp4", "S2_LoreCorrection", p4c, 1480, "THE ONLY ELF WHO", "PERMANENTLY WOUNDED MORGOTH"),
        ("04_S1_CuriosityGap_RealmOfDoriath_4A.mp4", "S1_CuriosityGap", p4a, 340, "WHY BELERIAND WAS", "SUNK BENEATH THE OCEAN"),
        ("05_S1_CuriosityGap_NargothrondCaverns_4A.mp4", "S1_CuriosityGap", p4a, 1420, "THE UNDERGROUND KINGDOM", "CARVED BY FINROD & DWARVES"),
        ("06_S1_CuriosityGap_FirstMortalMen_4B.mp4", "S1_CuriosityGap", p4b, 1860, "THE NIGHT AN ELF KING", "DISCOVERED MORTAL MEN"),
        ("07_S3_SeamlessLoop_MaeglinBetrayalCurse_4B.mp4", "S3_SeamlessLoop", p4b, 1180, "A FATHER'S DYING CURSE", "THAT DOOMED GONDOLIN"),
        ("08_S3_SeamlessLoop_DragonGlaurungFire_4C.mp4", "S3_SeamlessLoop", p4c, 420, "THE BATTLE OF SUDDEN FLAME", "DAGOR BRAGOLLACH UNLEASHED"),
        ("09_S3_SeamlessLoop_FingolfinRidesAlone_4C.mp4", "S3_SeamlessLoop", p4c, 1120, "HE RODE ALONE TO HELL", "MORGOTH'S GUARDS THOUGHT HIM A GOD"),
        ("10_S4_SerializedLore_SevenWoundsOfRingil_4C.mp4", "S4_SerializedLore", p4c, 1620, "SEVEN TIMES HE STRUCK", "THE DARK LORD WITH RINGIL"),
        ("11_S4_SerializedLore_GrondCraterAngband_4C.mp4", "S4_SerializedLore", p4c, 1760, "GROND: THE HAMMER", "OF THE UNDERWORLD"),
        ("12_S4_SerializedLore_ThorondorScarsMorgoth_4C.mp4", "S4_SerializedLore", p4c, 1980, "THE GREAT EAGLE THORONDOR", "SCARS MORGOTH'S FACE FOREVER"),
    ]
    for fn, strat, src_mp4, st, h1, h2 in SHORTS_SPECS:
        out_s = str(shorts_dir / fn)
        if not os.path.exists(out_s):
            ov = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
            d = ImageDraw.Draw(ov)
            d.rectangle([0, 0, 1080, 340], fill=(11, 12, 16, 225))
            d.rectangle([0, 1620, 1080, 1920], fill=(11, 12, 16, 215))
            d.line([(100, 340), (980, 340)], fill=(200, 162, 83, 255), width=4)
            b1 = d.textbbox((0, 0), h1, font=fnt(56, impact=True))
            d.text(((1080 - (b1[2] - b1[0])) // 2, 108), h1, fill=(232, 201, 122, 255), font=fnt(56, impact=True))
            b2 = d.textbbox((0, 0), h2, font=fnt(40, impact=True))
            d.text(((1080 - (b2[2] - b2[0])) // 2, 202), h2, fill=(244, 239, 230, 255), font=fnt(40, impact=True))
            cta = "WATCH FULL PART IV FILM  •  CHRONICLES OF ARDA"
            b3 = d.textbbox((0, 0), cta, font=fnt(30, bold=True))
            d.text(((1080 - (b3[2] - b3[0])) // 2, 1735), cta, fill=(232, 201, 122, 255), font=fnt(30, bold=True))
            ov_png = f"/tmp/p4ov_{fn}.png"
            ov.save(ov_png, "PNG")
            subprocess.run([
                FFMPEG, "-y", "-ss", str(st), "-t", "29", "-i", src_mp4, "-i", ov_png,
                "-filter_complex", "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[bg];[bg][1:v]overlay=0:0[v]",
                "-map", "[v]", "-map", "0:a",
                "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out_s,
            ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            os.remove(ov_png)
            print(f"Rendered Part IV Short [{strat}]: {fn}", flush=True)
        qa_targets.append(out_s)

    # === RUN MANDATORY PRE-UPLOAD QA GATE ON ALL 3 FILMS + 12 SHORTS ===
    qa_script = str(ROOT / "scripts/video_preupload_qa_gate.py")
    py_bin = str(ROOT / "companion-gpu-worker/.venv/bin/python3")
    print(f"\nRunning mandatory Pre-Upload QA Gate on {len(qa_targets)} Part IV deliverables...", flush=True)
    for tgt in qa_targets:
        subprocess.run([py_bin, qa_script, "--check", tgt], check=False)

    print("=== PART IV FULL PACKAGING (4A/4B/4C + 12 SHORTS + QA) COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
