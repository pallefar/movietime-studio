#!/usr/bin/env python3
"""
Package Part V (*Beren & Lúthien and The Tears Unnumbered*, Episode 3edf4a79-e072-4768-96a1-07ce1772d199)
into 3 clean YouTube feature films (cross-OS macOS / Linux / Windows):
  - Part 5A: Beren & Lúthien — The Enchanted Forest & Quest of the Silmaril
  - Part 5B: Tol-in-Gaurhoth — Sauron, Huan & The Throne of Morgoth
  - Part 5C: Nírnaeth Arnoediad — The Battle of Unnumbered Tears

For each split:
  1. Custom 18s 1080p24 prestige TV intro (matching Parts 1–4 with PART VA/VB/VC)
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
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FFMPEG = str(ROOT / "node_modules/ffmpeg-static" / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg"))
if not os.path.exists(FFMPEG):
    FFMPEG = shutil.which("ffmpeg") or "ffmpeg"
DATA = ROOT / "data"
REL = DATA / "projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
EP5_ID = "3edf4a79-e072-4768-96a1-07ce1772d199"

FONT_IMPACT = next(
    (
        p
        for p in [
            "/System/Library/Fonts/Supplemental/Impact.ttf",
            "C:/Windows/Fonts/impact.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        ]
        if os.path.exists(p)
    ),
    "",
)
FONT_GEORGIA = next(
    (
        p
        for p in [
            "/System/Library/Fonts/Supplemental/Georgia.ttf",
            "C:/Windows/Fonts/georgia.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
        ]
        if os.path.exists(p)
    ),
    "",
)
FONT_GEORGIA_B = next(
    (
        p
        for p in [
            "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
            "C:/Windows/Fonts/georgiab.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
        ]
        if os.path.exists(p)
    ),
    FONT_GEORGIA,
)


def fnt(sz: int, impact: bool = False, bold: bool = False):
    if impact and FONT_IMPACT and os.path.exists(FONT_IMPACT):
        return ImageFont.truetype(FONT_IMPACT, sz)
    p = FONT_GEORGIA_B if bold else FONT_GEORGIA
    return ImageFont.truetype(p, sz) if p and os.path.exists(p) else ImageFont.load_default()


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


def fetch_ep5_shots():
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
    out = subprocess.check_output(["node", "-e", js, EP5_ID], cwd=str(ROOT), text=True)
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


def ensure_score_beds() -> dict[str, str]:
    bed_dir = ROOT / "exports" / "audio_beds_cache"
    bed_dir.mkdir(parents=True, exist_ok=True)
    py_cands = [
        str(ROOT / "local_engines/kokoro-venv/bin/python3"),
        str(ROOT / "companion-gpu-worker/.venv/bin/python3"),
        sys.executable,
    ]
    py_bin = next((p for p in py_cands if os.path.exists(p)), sys.executable)
    beds = {}
    for preset in ("valinor_harp", "battle_wind", "rain_hearth"):
        out_wav = bed_dir / f"bed_{preset}.wav"
        if not out_wav.exists() or out_wav.stat().st_size < 50_000:
            subprocess.run(
                [py_bin, str(ROOT / "scripts/cinema_audio_master.py"), "--preset", preset, "--duration", "48", "--out", str(out_wav)],
                check=False,
            )
        if out_wav.exists() and out_wav.stat().st_size >= 50_000:
            beds[preset] = str(out_wav)
    return beds


FFPROBE = shutil.which("ffprobe") or "ffprobe"


def _is_matching_1080p24_h264(video_path: str) -> bool:
    try:
        out = subprocess.check_output(
            [
                FFPROBE, "-v", "error", "-select_streams", "v:0",
                "-show_entries", "stream=codec_name,width,height,r_frame_rate,pix_fmt,time_base",
                "-of", "json", video_path,
            ],
            text=True,
            timeout=15,
        )
        st = (json.loads(out).get("streams") or [{}])[0]
        return (
            st.get("codec_name") == "h264"
            and int(st.get("width") or 0) == 1920
            and int(st.get("height") or 0) == 1080
            and st.get("pix_fmt") == "yuv420p"
            and st.get("r_frame_rate") == "24/1"
            and st.get("time_base") == "1/12288"
        )
    except Exception:
        return False


def normalize_one_shot(args):
    src_video, out_mp4, bed_wav = args
    if os.path.exists(out_mp4) and os.path.getsize(out_mp4) > 20_000:
        return out_mp4
    tmp_mp4 = out_mp4 + ".tmp.mp4"
    fast_copy = _is_matching_1080p24_h264(src_video)
    vf = "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,format=yuv420p"
    v_args = (
        ["-c:v", "copy", "-video_track_timescale", "12288"]
        if fast_copy
        else ["-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-video_track_timescale", "12288"]
    )
    if bed_wav and os.path.exists(bed_wav):
        fc = (
            "[0:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=85,equalizer=f=3200:t=q:w=1.4:g=2.0,asplit=2[vo_mix][vo_key];"
            "[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.34[bed];"
            "[bed][vo_key]sidechaincompress=threshold=0.018:ratio=5.0:attack=20:release=350:makeup=1[bed_duck];"
            "[vo_mix][bed_duck]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.2:LRA=9,alimiter=limit=0.94[aout]"
        )
        cmd = [
            FFMPEG, "-y", "-i", src_video, "-stream_loop", "-1", "-i", bed_wav,
            "-filter_complex", fc, "-map", "0:v:0", "-map", "[aout]",
            *v_args,
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            "-shortest", tmp_mp4,
        ]
    else:
        cmd = [
            FFMPEG, "-y", "-i", src_video,
            *v_args,
            "-af", "loudnorm=I=-14:TP=-1.2:LRA=9,alimiter=limit=0.94",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            tmp_mp4,
        ]
    try:
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.replace(tmp_mp4, out_mp4)
    finally:
        if os.path.exists(tmp_mp4):
            try:
                os.remove(tmp_mp4)
            except OSError:
                pass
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


def pick_fallback_image(shots, idx_fraction: float, fallback_plate: str) -> str:
    valid_sbs = [s["storyboard"] for s in shots if s["storyboard"] and os.path.exists(s["storyboard"])]
    if valid_sbs:
        return valid_sbs[min(len(valid_sbs) - 1, max(0, int(len(valid_sbs) * idx_fraction)))]
    return fallback_plate


def compute_scene_splits(shots):
    """Partition Episode 5's scenes evenly into 3 narrative acts (5A, 5B, 5C) based on cumulative duration."""
    scene_nums = sorted({s["sc"] for s in shots if s["sc"] > 0})
    if not scene_nums:
        raise RuntimeError("No scenes found for Part V in PostgreSQL!")
    scene_dur = {}
    for s in shots:
        scene_dur[s["sc"]] = scene_dur.get(s["sc"], 0.0) + max(s["dur"], 4.5)
    total = sum(scene_dur.values()) or 1.0
    t1, t2 = total / 3.0, (2.0 * total) / 3.0

    acc = 0.0
    c1, c2 = scene_nums[len(scene_nums) // 3], scene_nums[(2 * len(scene_nums)) // 3]
    found_c1 = False
    for sc in scene_nums:
        acc += scene_dur[sc]
        if not found_c1 and acc >= t1:
            c1 = sc
            found_c1 = True
        elif acc >= t2:
            c2 = sc
            break
    c1 = max(scene_nums[0], min(c1, scene_nums[-2] if len(scene_nums) >= 3 else scene_nums[0]))
    c2 = max(c1 + 1, min(c2, scene_nums[-1] - 1 if len(scene_nums) >= 3 else scene_nums[-1]))
    return (scene_nums[0], c1), (c1 + 1, c2), (c2 + 1, scene_nums[-1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--thumb-5a", default="")
    ap.add_argument("--thumb-5b", default="")
    ap.add_argument("--thumb-5c", default="")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--no-score", action="store_true", help="Disable orchestral/foley bed layering")
    args = ap.parse_args()

    score_beds = {} if args.no_score else ensure_score_beds()
    print(f"Orchestral score beds ready: {list(score_beds.keys())}", flush=True)

    shots = fetch_ep5_shots()
    print(f"Loaded {len(shots)} shots for Part V", flush=True)
    if not shots:
        print("ERROR: No shots found for Part V in PostgreSQL. Verify DATABASE_URL and Episode 5 ID.", file=sys.stderr)
        sys.exit(1)

    (a_min, a_max), (b_min, b_max), (c_min, c_max) = compute_scene_splits(shots)
    print(f"Scene splits -> 5A: {a_min}..{a_max} | 5B: {b_min}..{b_max} | 5C: {c_min}..{c_max}", flush=True)

    plates = ROOT / "chronicles-of-arda-web/public/images/plates"
    fallback_5a = pick_fallback_image(shots, 0.15, str(plates / "doriath.jpg"))
    fallback_5b = pick_fallback_image(shots, 0.50, str(plates / "angband.jpg"))
    fallback_5c = pick_fallback_image(shots, 0.85, str(plates / "iron_crown.jpg"))

    SPLITS = [
        {
            "key": "part5a_beren_and_luthien_quest",
            "mp4": "The_Silmarillion_Part_5A_Beren_and_Luthien_Quest_1080p.mp4",
            "yt_title": "Beren & Lúthien: The Enchanted Forest & Quest of the Silmaril | The Silmarillion (Part 5A)",
            "label": "PART VA",
            "subtitle": "OF BEREN AND LÚTHIEN — THE QUEST OF THE SILMARIL",
            "sc_min": a_min, "sc_max": a_max,
            "score_preset": "valinor_harp",
            "pill": "PART 5A · FULL FILM", "pill_col": (236, 186, 72),
            "l1": "BEREN &", "l2": "LÚTHIEN", "l2_col": (255, 214, 96),
            "thumb_bg": args.thumb_5a if args.thumb_5a and os.path.exists(args.thumb_5a) else fallback_5a,
            "chapters": [
                (a_min, "Chapter XIX: Of Beren and Lúthien — The Forest of Neldoreth"),
                ((a_min + a_max) // 2, "King Thingol's Impossible Bride-Price: A Silmaril from Morgoth"),
            ],
        },
        {
            "key": "part5b_sauron_and_throne_of_morgoth",
            "mp4": "The_Silmarillion_Part_5B_Sauron_and_Throne_of_Morgoth_1080p.mp4",
            "yt_title": "Sauron vs. Finrod & Lúthien Before Morgoth's Throne | The Silmarillion Illustrated (Part 5B)",
            "label": "PART VB",
            "subtitle": "TOL-IN-GAURHOTH, HUAN & THE IRON CROWN OF ANGBAND",
            "sc_min": b_min, "sc_max": b_max,
            "score_preset": "battle_wind",
            "pill": "PART 5B · FULL FILM", "pill_col": (132, 76, 188),
            "l1": "LÚTHIEN VS", "l2": "SAURON & MORGOTH", "l2_col": (224, 186, 255),
            "thumb_bg": args.thumb_5b if args.thumb_5b and os.path.exists(args.thumb_5b) else fallback_5b,
            "chapters": [
                (b_min, "Songs of Power: Finrod Felagund vs. Sauron at Tol-in-Gaurhoth"),
                ((b_min + b_max) // 2, "Huan the Hound of Valinor & The Descent into Angband"),
            ],
        },
        {
            "key": "part5c_nirnaeth_arnoediad_unnumbered_tears",
            "mp4": "The_Silmarillion_Part_5C_Battle_of_Unnumbered_Tears_1080p.mp4",
            "yt_title": "Nírnaeth Arnoediad: The Battle of Unnumbered Tears | The Silmarillion Illustrated (Part 5C)",
            "label": "PART VC",
            "subtitle": "OF THE FIFTH BATTLE: NÍRNAETH ARNOEDIAD",
            "sc_min": c_min, "sc_max": c_max,
            "score_preset": "battle_wind",
            "pill": "PART 5C · FULL FILM", "pill_col": (218, 48, 36),
            "l1": "UNNUMBERED", "l2": "TEARS", "l2_col": (255, 198, 66),
            "thumb_bg": args.thumb_5c if args.thumb_5c and os.path.exists(args.thumb_5c) else fallback_5c,
            "chapters": [
                (c_min, "Chapter XX: Of Fifth Battle — The Union of Maedhros"),
                ((c_min + c_max) // 2, "Fingon, Gothmog & Húrin's Last Stand: Day Shall Come Again!"),
            ],
        },
    ]

    qa_targets = []
    split_durations = {}

    for sp in SPLITS:
        out_dir = REL / sp["key"]
        out_dir.mkdir(parents=True, exist_ok=True)
        final_mp4 = str(out_dir / sp["mp4"])
        meta_path = out_dir / "youtube_metadata.json"
        if (
            os.path.exists(final_mp4)
            and os.path.getsize(final_mp4) > 50_000_000
            and meta_path.exists()
            and (out_dir / "subtitles_en.srt").exists()
            and (out_dir / "thumbnail_1280x720.jpg").exists()
        ):
            try:
                m_prev = json.loads(meta_path.read_text(encoding="utf-8"))
                split_durations[sp["key"]] = float(m_prev.get("runtimeMinutes") or 28.0) * 60.0
            except Exception:
                split_durations[sp["key"]] = 1800.0
            qa_targets.append(final_mp4)
            print(f"SKIP ALREADY PACKAGED {sp['key']}: {final_mp4} ({os.path.getsize(final_mp4)//(1024*1024)} MB)", flush=True)
            continue

        intro_mp4 = str(out_dir / f"intro_{sp['key']}_18s.mp4")
        render_prestige_intro_18s(sp["label"], sp["subtitle"], sp["thumb_bg"], intro_mp4)

        sub_shots = [s for s in shots if sp["sc_min"] <= s["sc"] <= sp["sc_max"] and s["video"] and os.path.exists(s["video"])]
        if not sub_shots:
            print(f"[WARN] No rendered video files found for {sp['key']} — skipping split!", flush=True)
            continue

        norm_dir = out_dir / "_norm"
        norm_dir.mkdir(exist_ok=True)

        bed_wav = score_beds.get(sp.get("score_preset", "valinor_harp"), "")
        jobs = [(s["video"], str(norm_dir / f"sh_{s['sh']:03d}.mp4"), bed_wav) for s in sub_shots]
        print(f"Normalizing + mastering audio (-14 LUFS + {sp.get('score_preset')}) for {len(jobs)} shots across {args.workers} CPU threads...", flush=True)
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

        shutil.rmtree(norm_dir, ignore_errors=True)

        lang_en = out_dir / "languages" / "en"
        lang_en.mkdir(parents=True, exist_ok=True)
        (out_dir / "subtitles_en.srt").write_text("\n".join(srt_lines), encoding="utf-8")
        (lang_en / "subtitles.srt").write_text("\n".join(srt_lines), encoding="utf-8")

        shutil.copy2(sp["thumb_bg"], str(out_dir / "thumbnail_clean.jpg"))
        thumb = str(out_dir / "thumbnail_1280x720.jpg")
        make_ctr_thumb(sp["thumb_bg"], sp["pill"], sp["pill_col"], sp["l1"], sp["l2"], sp["l2_col"], thumb)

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
        split_durations[sp["key"]] = cur_t
        print(f"PACKAGED {sp['key']}: {final_mp4} ({cur_t/60:.1f} min, {os.path.getsize(final_mp4)//(1024*1024)} MB)", flush=True)

    # === 12 STRATEGY-TAGGED VIRAL SHORTS FOR PART V ===
    shorts_dir = REL / "part5_shorts_12"
    shorts_dir.mkdir(parents=True, exist_ok=True)
    p5a = str(REL / "part5a_beren_and_luthien_quest/The_Silmarillion_Part_5A_Beren_and_Luthien_Quest_1080p.mp4")
    p5b = str(REL / "part5b_sauron_and_throne_of_morgoth/The_Silmarillion_Part_5B_Sauron_and_Throne_of_Morgoth_1080p.mp4")
    p5c = str(REL / "part5c_nirnaeth_arnoediad_unnumbered_tears/The_Silmarillion_Part_5C_Battle_of_Unnumbered_Tears_1080p.mp4")

    def probe_dur(mp4_path: str, fallback: float) -> float:
        try:
            out = subprocess.check_output(
                [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", mp4_path],
                text=True,
                timeout=15,
            ).strip()
            v = float(out)
            return v if v > 40 else fallback
        except Exception:
            return fallback

    real_durs = {
        "part5a_beren_and_luthien_quest": probe_dur(p5a, split_durations.get("part5a_beren_and_luthien_quest", 1500.0)),
        "part5b_sauron_and_throne_of_morgoth": probe_dur(p5b, split_durations.get("part5b_sauron_and_throne_of_morgoth", 1300.0)),
        "part5c_nirnaeth_arnoediad_unnumbered_tears": probe_dur(p5c, split_durations.get("part5c_nirnaeth_arnoediad_unnumbered_tears", 1300.0)),
    }

    def pct_ts(key: str, frac: float) -> int:
        dur = real_durs.get(key, 1200.0)
        return max(20, int(min(dur - 38, dur * frac)))

    SHORTS_SPECS = [
        ("01_S2_LoreCorrection_BerenLuthienGravestone_5A.mp4", "S2_LoreCorrection", p5a, pct_ts("part5a_beren_and_luthien_quest", 0.20), "WHY TOLKIEN CARVED", "BEREN & LÚTHIEN ON HIS OWN GRAVE"),
        ("02_S2_LoreCorrection_SauronDefeatedByDog_5B.mp4", "S2_LoreCorrection", p5b, pct_ts("part5b_sauron_and_throne_of_morgoth", 0.45), "THE TIME SAURON LOST", "TO A GIANT HOUND FROM VALINOR"),
        ("03_S2_LoreCorrection_LuthienPutMorgothToSleep_5B.mp4", "S2_LoreCorrection", p5b, pct_ts("part5b_sauron_and_throne_of_morgoth", 0.78), "THE ONLY BEING WHO", "SANG MORGOTH HIMSELF TO SLEEP"),
        ("04_S1_CuriosityGap_FinrodRingOfBarahir_5A.mp4", "S1_CuriosityGap", p5a, pct_ts("part5a_beren_and_luthien_quest", 0.65), "THE RING OLDER THAN", "THE ONE RING — ARAGORN'S HEIRLOOM"),
        ("05_S1_CuriosityGap_FinrodVsSauronSong_5B.mp4", "S1_CuriosityGap", p5b, pct_ts("part5b_sauron_and_throne_of_morgoth", 0.22), "THE DEADLIEST MAGIC DUEL", "IN TOLKIEN WAS FOUGHT WITH SONGS"),
        ("06_S1_CuriosityGap_CarcharothSilmarilWolf_5B.mp4", "S1_CuriosityGap", p5b, pct_ts("part5b_sauron_and_throne_of_morgoth", 0.90), "THE DEMON WOLF THAT", "SWALLOWED A SILMARIL WHOLE"),
        ("07_S3_SeamlessLoop_ThingolImpossibleBridePrice_5A.mp4", "S3_SeamlessLoop", p5a, pct_ts("part5a_beren_and_luthien_quest", 0.48), "STEAL A JEWEL FROM", "THE DEVIL'S IRON CROWN"),
        ("08_S3_SeamlessLoop_LuthienShattersSauronTower_5B.mp4", "S3_SeamlessLoop", p5b, pct_ts("part5b_sauron_and_throne_of_morgoth", 0.58), "ONE WORD FROM LÚTHIEN", "SHATTERED SAURON'S FORTRESS"),
        ("09_S3_SeamlessLoop_EasterlingBetrayal_5C.mp4", "S3_SeamlessLoop", p5c, pct_ts("part5c_nirnaeth_arnoediad_unnumbered_tears", 0.42), "THE BETRAYAL THAT", "SHATTERED THE ELVEN ALLIANCE"),
        ("10_S4_SerializedLore_GothmogSlaysFingon_5C.mp4", "S4_SerializedLore", p5c, pct_ts("part5c_nirnaeth_arnoediad_unnumbered_tears", 0.62), "LORD OF BALROGS VS", "HIGH KING FINGON OF THE NOLDOR"),
        ("11_S4_SerializedLore_DwarvesVsGlaurung_5C.mp4", "S4_SerializedLore", p5c, pct_ts("part5c_nirnaeth_arnoediad_unnumbered_tears", 0.74), "ONLY THE DWARVES STOOD", "AGAINST DRAGON FIRE"),
        ("12_S4_SerializedLore_HurinSeventyTrolls_5C.mp4", "S4_SerializedLore", p5c, pct_ts("part5c_nirnaeth_arnoediad_unnumbered_tears", 0.88), "SEVENTY TROLLS SLAIN", "DAY SHALL COME AGAIN!"),
    ]
    def render_one_short(spec):
        fn, strat, src_mp4, st, h1, h2 = spec
        if not os.path.exists(src_mp4):
            return None
        out_s = str(shorts_dir / fn)
        if not os.path.exists(out_s) or os.path.getsize(out_s) < 500_000:
            ov = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
            d = ImageDraw.Draw(ov)
            d.rectangle([0, 0, 1080, 340], fill=(11, 12, 16, 225))
            d.rectangle([0, 1620, 1080, 1920], fill=(11, 12, 16, 215))
            d.line([(100, 340), (980, 340)], fill=(200, 162, 83, 255), width=4)
            b1 = d.textbbox((0, 0), h1, font=fnt(56, impact=True))
            d.text(((1080 - (b1[2] - b1[0])) // 2, 108), h1, fill=(232, 201, 122, 255), font=fnt(56, impact=True))
            b2 = d.textbbox((0, 0), h2, font=fnt(40, impact=True))
            d.text(((1080 - (b2[2] - b2[0])) // 2, 202), h2, fill=(244, 239, 230, 255), font=fnt(40, impact=True))
            cta = "WATCH FULL PART V FILM  •  CHRONICLES OF ARDA"
            b3 = d.textbbox((0, 0), cta, font=fnt(30, bold=True))
            d.text(((1080 - (b3[2] - b3[0])) // 2, 1735), cta, fill=(232, 201, 122, 255), font=fnt(30, bold=True))
            ov_png = os.path.join(tempfile.gettempdir(), f"p5ov_{fn}.png")
            tmp_s = out_s + ".tmp.mp4"
            ov.save(ov_png, "PNG")
            try:
                subprocess.run([
                    FFMPEG, "-y", "-ss", str(st), "-t", "29", "-i", src_mp4, "-i", ov_png,
                    "-filter_complex", "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[bg];[bg][1:v]overlay=0:0[v]",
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
            print(f"Rendered Part V Short [{strat}]: {fn}", flush=True)
        return out_s

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        for res in ex.map(render_one_short, SHORTS_SPECS):
            if res:
                qa_targets.append(res)

    # === RUN MANDATORY PRE-UPLOAD QA GATE ON ALL 3 FILMS + 12 SHORTS ===
    qa_script = str(ROOT / "scripts/video_preupload_qa_gate.py")
    py_cands = [
        str(ROOT / "companion-gpu-worker/.venv/bin/python3"),
        str(ROOT / "companion-gpu-worker/.venv/Scripts/python.exe"),
        sys.executable,
    ]
    py_bin = next((p for p in py_cands if os.path.exists(p)), sys.executable)
    print(f"\nRunning mandatory Pre-Upload QA Gate on {len(qa_targets)} Part V deliverables...", flush=True)
    for tgt in qa_targets:
        subprocess.run([py_bin, qa_script, "--check", tgt], check=False)

    print("=== PART V FULL PACKAGING (5A/5B/5C + 12 SHORTS + QA) COMPLETE ===", flush=True)


if __name__ == "__main__":
    main()
