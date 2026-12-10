#!/usr/bin/env python3
"""
Package Part III (207 shots, 123.2 min) into 3 clean ~40-44 min YouTube films:
  - Part 3A (Scenes 2..11): The Oath of Fëanor & The First Kinslaying (42.3 min)
  - Part 3B (Scenes 12..25): How the Sun, Moon & Mortal Men Were Born (44.0 min)
  - Part 3C (Scenes 26..35): The Death of Fëanor & The Return of the Noldor (37.6 min)

For each split:
  1. Custom 18s 1080p24 prestige TV intro (matching Parts 1-2 with PART IIIA/IIIB/IIIC)
  2. Smooth 1080p24 MP4 concat with canonical gold-serif chapter cards intact
  3. High-CTR Viral 1280x720 Thumbnail (mobile-readable Impact stroke typography)
  4. English .srt subtitles synced directly from Postgres dialogue + shot durations
  5. 12 Strategy-Tagged Vertical 9:16 Viral Shorts (3 each across S1, S2, S3, S4)
"""
import json
import os
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = Path("/Users/te451223/Downloads/movie time")
FFMPEG = str(ROOT / "node_modules/ffmpeg-static/ffmpeg")
DATA = ROOT / "data"
REL = DATA / "projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
EP3_ID = "36849e28-8e85-47ac-9959-d621c49dc565"

FONT_IMPACT = "/System/Library/Fonts/Supplemental/Impact.ttf"
FONT_GEORGIA = "/System/Library/Fonts/Supplemental/Georgia.ttf"
FONT_GEORGIA_B = "/System/Library/Fonts/Supplemental/Georgia Bold.ttf"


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
    s = int(sec)
    return f"{s // 3600:02d}:{(s % 3600) // 60:02d}:{s % 60:02d},{ms:03d}"


def render_prestige_intro_18s(part_label: str, subtitle: str, bg_img: str, out_mp4: str):
    if os.path.exists(out_mp4) and os.path.getsize(out_mp4) > 500_000:
        return
    # Build 1920x1080 prestige title plate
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

    # Reuse our Part 1A 18s prestige orchestral theme audio if present, else warm chord
    p1a_mp4 = list((REL / "part1a_ainulindale_valaquenta").glob("*.mp4"))[0]
    cmd = [
        FFMPEG, "-y",
        "-loop", "1", "-t", "18", "-i", png,
        "-ss", "0", "-t", "18", "-i", str(p1a_mp4),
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


def fetch_ep3_shots():
    q = f"""
    SELECT s.scene_number, sh.shot_number, sh.duration_sec, sh.video_path, COALESCE(sh.storyboard_image_path,''),
           COALESCE(sh.dialogue_json::text, '[]')
    FROM shots sh
    JOIN scenes s ON s.id = sh.scene_id
    WHERE sh.episode_id = '{EP3_ID}'
    ORDER BY s.scene_number, sh.shot_number;
    """
    out = subprocess.check_output(
        ["docker", "exec", "movietime-postgres", "psql", "-U", "movietime", "-d", "movietime", "-t", "-A", "-F", "\t", "-c", q],
        text=True,
    )
    rows = []
    for line in out.splitlines():
        if not line.strip():
            continue
        sc, sh, dur, vp, sb, dlg = line.split("\t", 5)
        rows.append({
            "sc": int(sc),
            "sh": int(sh),
            "dur": float(dur),
            "video": str(DATA / vp.lstrip("/")),
            "storyboard": str(DATA / sb.lstrip("/")) if sb else "",
            "dialogue": json.loads(dlg),
        })
    return rows


def make_ctr_thumb(bg_path: str, pill: str, pill_col: tuple, l1: str, l2: str, l2_col: tuple, out_jpg: str):
    im = Image.open(bg_path).convert("RGB")
    scale = max(1280 / im.width, 720 / im.height)
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.Resampling.LANCZOS)
    im = im.crop(((im.width - 1280) // 2, (im.height - 720) // 2, (im.width + 1280) // 2, (im.height + 720) // 2))
    im = ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.26)).enhance(1.22).convert("RGBA")
    ov = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y in range(720):
        a = int(205 * max(0, (y - 350) / 370.0) ** 1.15)
        d.line([(0, y), (1280, y)], fill=(8, 8, 14, a))
    im = Image.alpha_composite(im, ov)
    d = ImageDraw.Draw(im)
    pw = 24 * len(pill) + 46
    d.rounded_rectangle([48, 44, 48 + pw, 114], radius=12, fill=(*pill_col, 255))
    ptxt = (12, 12, 16, 255) if sum(pill_col) > 380 else (255, 255, 255, 255)
    d.text((70, 52), pill, font=fnt(44, impact=True), fill=ptxt)
    draw_stroke(d, (48, 456), l1, fnt(122, impact=True), (255, 255, 255), (8, 8, 12), 10)
    draw_stroke(d, (48, 574), l2, fnt(126, impact=True), l2_col, (8, 8, 12), 10)
    im.convert("RGB").save(out_jpg, "JPEG", quality=93)


def main():
    shots = fetch_ep3_shots()
    print(f"Loaded {len(shots)} shots for Part III", flush=True)

    SPLITS = [
        {
            "key": "part3a_flight_of_the_noldor",
            "mp4": "The_Silmarillion_Part_3A_Flight_of_the_Noldor_1080p.mp4",
            "label": "PART IIIA",
            "subtitle": "OF THE FLIGHT OF THE NOLDOR",
            "sc_min": 2, "sc_max": 11,
            "pill": "PART 3A · FULL FILM", "pill_col": (218, 48, 36),
            "l1": "THE OATH", "l2": "OF FËANOR", "l2_col": (255, 198, 66),
            "thumb_bg": str(REL / "shopify_merch_pack/02_character_apparel_and_posters/feanor_art_only_4500x5400.png"),
        },
        {
            "key": "part3b_sindar_sun_moon_men",
            "mp4": "The_Silmarillion_Part_3B_Sun_Moon_and_Men_1080p.mp4",
            "label": "PART IIIB",
            "subtitle": "THE SINDAR, THE SUN & MOON, AND MEN",
            "sc_min": 12, "sc_max": 25,
            "pill": "PART 3B · FULL FILM", "pill_col": (236, 186, 72),
            "l1": "BIRTH OF", "l2": "SUN & MOON", "l2_col": (255, 214, 96),
            "thumb_bg": str(REL / "shopify_merch_pack/03_mugs_and_deskmats/deskmat_two_trees_4800x2400.jpg"),
        },
        {
            "key": "part3c_return_of_the_noldor",
            "mp4": "The_Silmarillion_Part_3C_Return_of_the_Noldor_1080p.mp4",
            "label": "PART IIIC",
            "subtitle": "OF THE RETURN OF THE NOLDOR",
            "sc_min": 26, "sc_max": 35,
            "pill": "PART 3C · FULL FILM", "pill_col": (218, 48, 36),
            "l1": "FËANOR", "l2": "FALLS", "l2_col": (255, 118, 72),
            "thumb_bg": str(REL / "shopify_merch_pack/02_character_apparel_and_posters/fingolfin_art_only_4500x5400.png"),
        },
    ]

    for sp in SPLITS:
        out_dir = REL / sp["key"]
        out_dir.mkdir(parents=True, exist_ok=True)
        intro_mp4 = str(out_dir / f"intro_{sp['key']}_18s.mp4")
        render_prestige_intro_18s(sp["label"], sp["subtitle"], sp["thumb_bg"], intro_mp4)

        sub_shots = [s for s in shots if sp["sc_min"] <= s["sc"] <= sp["sc_max"] and os.path.exists(s["video"])]
        norm_dir = out_dir / "_norm"
        norm_dir.mkdir(exist_ok=True)

        # Normalize concat inputs cleanly (1920x1080 24fps yuv420p + 48kHz stereo AAC) so concat is 100% glitch-free
        concat_list = [intro_mp4]
        srt_lines = []
        srt_idx = 1
        cur_t = 18.0
        for s in sub_shots:
            nmp4 = str(norm_dir / f"sh_{s['sh']:03d}.mp4")
            if not os.path.exists(nmp4):
                subprocess.run([
                    FFMPEG, "-y", "-i", s["video"],
                    "-vf", "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,format=yuv420p",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                    nmp4,
                ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            concat_list.append(nmp4)
            text = " ".join(d.get("text", "").strip() for d in s["dialogue"]).strip()
            if text:
                # Chunk into crisp 1-2 line TV subtitle cues (<= 42 chars/line, ~3.5-4.5s each)
                import re
                words = re.sub(r"\s+", " ", text).strip().split(" ")
                chunks, cur, cur_len = [], [], 0
                for w in words:
                    add = len(w) + (1 if cur else 0)
                    if cur and cur_len + add > 76:
                        chunks.append(" ".join(cur)); cur, cur_len = [w], len(w)
                    else:
                        cur.append(w); cur_len += add
                        if cur_len >= 36 and re.search(r"[.!?;:]$", w):
                            chunks.append(" ".join(cur)); cur, cur_len = [], 0
                if cur:
                    chunks.append(" ".join(cur))
                formatted = []
                for ch in chunks:
                    if len(ch) <= 42:
                        formatted.append(ch)
                    else:
                        mid = len(ch) // 2
                        sp = ch.rfind(" ", 0, mid + 8)
                        if sp < 10: sp = ch.find(" ", mid)
                        formatted.append((ch[:sp].strip() + "\n" + ch[sp + 1:].strip()) if sp > 0 else ch)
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
        subprocess.run([FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(cf), "-c", "copy", "-movflags", "+faststart", final_mp4],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        # Save English SRT in root + languages/en/
        lang_en = out_dir / "languages" / "en"
        lang_en.mkdir(parents=True, exist_ok=True)
        (out_dir / "subtitles_en.srt").write_text("\n".join(srt_lines), encoding="utf-8")
        (lang_en / "subtitles.srt").write_text("\n".join(srt_lines), encoding="utf-8")

        # High-CTR Viral Thumbnail
        thumb = str(out_dir / "thumbnail_1280x720.jpg")
        make_ctr_thumb(sp["thumb_bg"], sp["pill"], sp["pill_col"], sp["l1"], sp["l2"], sp["l2_col"], thumb)
        print(f"PACKAGED {sp['key']}: {final_mp4} ({cur_t/60:.1f} min, {os.path.getsize(final_mp4)//(1024*1024)} MB)", flush=True)

    # === 12 STRATEGY-TAGGED VIRAL SHORTS FOR PART III ===
    shorts_dir = REL / "part3_shorts_12"
    shorts_dir.mkdir(parents=True, exist_ok=True)
    p3a = str(REL / "part3a_flight_of_the_noldor/The_Silmarillion_Part_3A_Flight_of_the_Noldor_1080p.mp4")
    p3b = str(REL / "part3b_sindar_sun_moon_men/The_Silmarillion_Part_3B_Sun_Moon_and_Men_1080p.mp4")
    p3c = str(REL / "part3c_return_of_the_noldor/The_Silmarillion_Part_3C_Return_of_the_Noldor_1080p.mp4")

    SHORTS_SPECS = [
        ("01_S2_LoreCorrection_OathOfFeanor_3A.mp4", "S2_LoreCorrection", p3a, 160, "THE OATH THAT DOOMED", "THE ENTIRE ELVEN RACE"),
        ("02_S2_LoreCorrection_FirstKinslaying_3A.mp4", "S2_LoreCorrection", p3a, 980, "ELVES KILLED ELVES", "AT ALQUALONDË"),
        ("03_S2_LoreCorrection_SunMoonWereFruits_3B.mp4", "S2_LoreCorrection", p3b, 1480, "THE SUN AND MOON", "WERE BORN FROM DEAD TREES"),
        ("04_S1_CuriosityGap_BurningOfTheShips_3A.mp4", "S1_CuriosityGap", p3a, 1820, "WHY FËANOR BURNED", "THE WHITE SHIPS AT LOSGAR"),
        ("05_S1_CuriosityGap_GrindingIce_3A.mp4", "S1_CuriosityGap", p3a, 2120, "THE DEADLIEST MARCH", "ACROSS THE HELCARAXË"),
        ("06_S1_CuriosityGap_AwakeningOfMen_3B.mp4", "S1_CuriosityGap", p3b, 2260, "THE FIRST MORNING", "MORTAL MEN OPENED THEIR EYES"),
        ("07_S3_SeamlessLoop_DoomOfMandos_3A.mp4", "S3_SeamlessLoop", p3a, 1420, "THE PROPHECY OF", "THE DOOM OF MANDOS"),
        ("08_S3_SeamlessLoop_GirdleOfMelian_3B.mp4", "S3_SeamlessLoop", p3b, 420, "THE ENCHANTED FOREST", "MORGOTH COULD NEVER ENTER"),
        ("09_S3_SeamlessLoop_BattleUnderStars_3C.mp4", "S3_SeamlessLoop", p3c, 520, "THE BATTLE UNDER", "THE STARS (DAGOR-NUIN-GILIATH)"),
        ("10_S4_SerializedLore_FeanorVsBalrogs_3C.mp4", "S4_SerializedLore", p3c, 840, "FËANOR'S LAST STAND", "AGAINST GOTHMOG & BALROGS"),
        ("11_S4_SerializedLore_MaedhrosChained_3C.mp4", "S4_SerializedLore", p3c, 1340, "CHAINED TO THANGORODRIM", "THE RESCUE OF MAEDHROS"),
        ("12_S4_SerializedLore_SiegeOfAngband_3C.mp4", "S4_SerializedLore", p3c, 1880, "400 YEARS OF WAR", "THE SIEGE OF ANGBAND BEGINS"),
    ]
    for fn, strat, src_mp4, st, h1, h2 in SHORTS_SPECS:
        out_s = str(shorts_dir / fn)
        if os.path.exists(out_s):
            continue
        ov = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        d.rectangle([0, 0, 1080, 340], fill=(11, 12, 16, 225))
        d.rectangle([0, 1620, 1080, 1920], fill=(11, 12, 16, 215))
        d.line([(100, 340), (980, 340)], fill=(200, 162, 83, 255), width=4)
        b1 = d.textbbox((0, 0), h1, font=fnt(58, impact=True))
        d.text(((1080 - (b1[2] - b1[0])) // 2, 110), h1, fill=(232, 201, 122, 255), font=fnt(58, impact=True))
        b2 = d.textbbox((0, 0), h2, font=fnt(44, impact=True))
        d.text(((1080 - (b2[2] - b2[0])) // 2, 205), h2, fill=(244, 239, 230, 255), font=fnt(44, impact=True))
        cta = "WATCH FULL PART III FILM ▼"
        b3 = d.textbbox((0, 0), cta, font=fnt(36, bold=True))
        d.text(((1080 - (b3[2] - b3[0])) // 2, 1730), cta, fill=(232, 201, 122, 255), font=fnt(36, bold=True))
        ov_png = f"/tmp/p3ov_{fn}.png"
        ov.save(ov_png, "PNG")
        subprocess.run([
            FFMPEG, "-y", "-ss", str(st), "-t", "29", "-i", src_mp4, "-i", ov_png,
            "-filter_complex", "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[bg];[bg][1:v]overlay=0:0[v]",
            "-map", "[v]", "-map", "0:a",
            "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out_s
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.remove(ov_png)
        print(f"Rendered Part III Short [{strat}]: {fn}", flush=True)
    print("=== PART III FULL PACKAGING & 12 VIRAL SHORTS COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
