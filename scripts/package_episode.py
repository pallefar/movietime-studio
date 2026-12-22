#!/usr/bin/env python3
"""
Chronicles of Arda — Universal Parameterized Episode Packager (Parts 1–9+, Cross-OS macOS / Linux / Windows)
Replaces per-part packaging boilerplate with one config-free DB-driven packager:
  - Auto-splits long feature episodes into balanced A/B/C acts at scene boundaries (>=55m trilogy, 38-55m two-part, <38m single master)
  - Scene-adaptive 10-stem orchestral/foley bed matching via cinema_audio_master.py
  - Lossless -c:v copy for matching 1080p24 H.264 shots (with CPU normalization fallback)
  - True -14 LUFS EBU R128 broadcast sidechain ducking + 18s 1080p24 Prestige Intro
  - Synced .srt subtitles + High-CTR 1280x720 thumbnails + ffprobe-clamped 9:16 vertical Shorts + youtube_metadata.json
  - Instant JSON --dry-run split & score preview for UI wizards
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
sys.path.insert(0, str(ROOT / "scripts"))
import cinema_audio_master as cam  # noqa: E402

FFMPEG = str(ROOT / "node_modules/ffmpeg-static" / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg"))
if not os.path.exists(FFMPEG):
    FFMPEG = shutil.which("ffmpeg") or "ffmpeg"
FFPROBE = shutil.which("ffprobe") or "ffprobe"
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
DATA = ROOT / "data"
REL = DATA / f"projects/{PROJ_ID}/youtube_release"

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

ROMAN = {1: "I", 2: "II", 3: "III", 4: "IV", 5: "V", 6: "VI", 7: "VII", 8: "VIII", 9: "IX"}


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


def slugify(txt: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", txt.lower()).strip("_")
    return s[:48] or "episode"


def fetch_episode_data(episode_num: int) -> dict:
    js = r"""
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://movietime:movietime@localhost:5432/movietime' });
    (async () => {
      const epNum = Number(process.argv[1]);
      const projId = process.argv[2];
      const epRes = await pool.query(
        'SELECT id, episode_number, title, logline, target_duration_sec FROM episodes WHERE project_id = $1 AND episode_number = $2 LIMIT 1',
        [projId, epNum]
      );
      if (!epRes.rows.length) {
        process.stdout.write(JSON.stringify({ ok: false, error: `Episode ${epNum} not found` }));
        await pool.end();
        return;
      }
      const ep = epRes.rows[0];
      const shRes = await pool.query(`
        SELECT s.id AS scene_id, s.scene_number, COALESCE(s.heading, '') AS heading, COALESCE(s.mood, '') AS mood,
               sh.id AS shot_id, sh.shot_number, COALESCE(sh.duration_sec, 5) AS duration_sec,
               COALESCE(sh.action_prompt, '') AS action_prompt,
               COALESCE(sh.video_path, '') AS video_path,
               COALESCE(sh.storyboard_image_path, '') AS storyboard_image_path,
               COALESCE(sh.dialogue_json, '[]'::jsonb) AS dialogue_json,
               COALESCE(sh.status, 'pending') AS status
        FROM shots sh
        JOIN scenes s ON s.id = sh.scene_id
        WHERE sh.episode_id = $1
        ORDER BY s.scene_number ASC, sh.shot_number ASC
      `, [ep.id]);
      process.stdout.write(JSON.stringify({ ok: true, episode: ep, shots: shRes.rows }));
      await pool.end();
    })().catch((e) => {
      console.error(e);
      process.exit(1);
    });
    """
    out = subprocess.check_output(["node", "-e", js, str(episode_num), PROJ_ID], cwd=str(ROOT), text=True)
    return json.loads(out)


def compute_dynamic_splits(shots: list[dict], requested_splits: str, ep_num: int, ep_title: str, score_arg: str) -> list[dict]:
    valid_shots = [s for s in shots if int(s["scene_number"]) > 0 and "CHAPTER CUT-OVER" not in str(s.get("heading") or "").upper()]
    if not valid_shots:
        valid_shots = shots
    scene_nums = sorted({int(s["scene_number"]) for s in valid_shots})
    if not scene_nums:
        return []

    scene_dur: dict[int, float] = {}
    scene_text: dict[int, list[str]] = {}
    scene_headings: dict[int, str] = {}
    for s in valid_shots:
        sc = int(s["scene_number"])
        scene_dur[sc] = scene_dur.get(sc, 0.0) + max(float(s.get("duration_sec") or 5.0), 4.0)
        scene_headings.setdefault(sc, str(s.get("heading") or f"Scene {sc}"))
        dlg_txt = " ".join(str(d.get("text") or "") for d in (s.get("dialogue_json") or []))
        scene_text.setdefault(sc, []).append(f"{s.get('heading', '')} {s.get('mood', '')} {s.get('action_prompt', '')} {dlg_txt}")

    total_sec = sum(scene_dur.values())
    total_min = total_sec / 60.0

    if requested_splits == "auto":
        n_splits = 3 if (total_min >= 55.0 and len(scene_nums) >= 3) else (2 if (total_min >= 38.0 and len(scene_nums) >= 2) else 1)
    else:
        n_splits = max(1, min(len(scene_nums), int(requested_splits)))

    # Partition scene_nums into n_splits balanced cumulative-duration buckets
    buckets: list[list[int]] = []
    target_per_split = total_sec / n_splits
    cur_bucket: list[int] = []
    acc = 0.0
    for idx, sc in enumerate(scene_nums):
        cur_bucket.append(sc)
        acc += scene_dur[sc]
        remaining_scenes = len(scene_nums) - 1 - idx
        remaining_buckets_needed = n_splits - len(buckets) - 1
        if remaining_buckets_needed > 0 and acc >= target_per_split and remaining_scenes >= remaining_buckets_needed:
            buckets.append(cur_bucket)
            cur_bucket = []
            acc = 0.0
    if cur_bucket:
        buckets.append(cur_bucket)

    letters = ["A", "B", "C"]
    ep_slug = slugify(ep_title)
    roman = ROMAN.get(ep_num, str(ep_num))
    split_specs = []
    for b_idx, sc_list in enumerate(buckets):
        sc_min, sc_max = sc_list[0], sc_list[-1]
        act_shots = [s for s in valid_shots if sc_min <= int(s["scene_number"]) <= sc_max]
        act_sec = sum(scene_dur[sc] for sc in sc_list)
        combined_text = " ".join(" ".join(scene_text.get(sc, [])) for sc in sc_list[:8])
        if score_arg == "none":
            stem = "none"
        elif score_arg != "auto":
            stem = score_arg
        else:
            stem = cam.match_scene_audio_preset(combined_text, "valinor_harp" if b_idx == 0 else "battle_wind")

        suffix = letters[b_idx] if n_splits > 1 else ""
        part_tag = f"part{ep_num}{suffix.lower()}"
        key = f"{part_tag}_{ep_slug}" if n_splits == 1 else f"{part_tag}_{slugify(scene_headings.get(sc_min, ep_title))}"
        part_label = f"PART {roman}{suffix}"
        first_head = re.sub(r"^(EXT\.|INT\.|CHAPTER CUT-OVER:)\s*", "", scene_headings.get(sc_min, ep_title)).strip()[:64]
        split_specs.append({
            "key": key,
            "mp4": f"The_Silmarillion_{part_label.replace(' ', '_')}_{slugify(first_head)}_1080p.mp4",
            "yt_title": f"{ep_title} ({part_label}) | The Silmarillion Illustrated",
            "label": part_label,
            "subtitle": first_head.upper() or ep_title.upper(),
            "sc_min": sc_min,
            "sc_max": sc_max,
            "scenes": sc_list,
            "shot_count": len(act_shots),
            "ready_count": sum(1 for s in act_shots if s.get("video_path") and os.path.exists(DATA / str(s["video_path"]).lstrip("/"))),
            "est_minutes": round(act_sec / 60.0, 2),
            "score_preset": stem,
            "chapters": [(sc, scene_headings.get(sc, f"Scene {sc}")) for sc in (sc_min, sc_list[len(sc_list) // 2])],
        })
    return split_specs


def ensure_score_beds(presets: set[str]) -> dict[str, str]:
    bed_dir = ROOT / "exports" / "audio_beds_cache"
    bed_dir.mkdir(parents=True, exist_ok=True)
    beds: dict[str, str] = {}
    for preset in sorted(presets):
        if not preset or preset == "none":
            continue
        out_wav = bed_dir / f"bed_{preset}.wav"
        if not out_wav.exists() or out_wav.stat().st_size < 50_000:
            cam.generate_foley_bed(preset, 60.0, str(out_wav))
        if out_wav.exists() and out_wav.stat().st_size >= 50_000:
            beds[preset] = str(out_wav)
    return beds


def _is_matching_1080p24_h264(video_path: str) -> bool:
    try:
        out = subprocess.check_output(
            [FFPROBE, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height,r_frame_rate,pix_fmt,time_base", "-of", "json", video_path],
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
    b = d.textbbox((0, 0), subtitle[:58], font=fnt(36))
    d.text(((1920 - (b[2] - b[0])) // 2, 615), subtitle[:58], fill=(224, 218, 206, 255), font=fnt(36))
    png = out_mp4 + ".png"
    im.convert("RGB").save(png, "PNG")
    cmd = [
        FFMPEG, "-y", "-loop", "1", "-t", "18", "-i", png,
        "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
        "-vf", "zoompan=z='min(zoom+0.0002,1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=432:s=1920x1080:fps=24,fade=t=in:st=0:d=1.2,fade=t=out:st=16.5:d=1.5,format=yuv420p",
        "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        "-video_track_timescale", "12288", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-t", "18", "-movflags", "+faststart",
        out_mp4,
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if os.path.exists(png):
        os.remove(png)


def make_ctr_thumb(bg_path: str, pill: str, l1: str, l2: str, out_jpg: str):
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
    pw = max(260, 24 * len(pill) + 46)
    d.rounded_rectangle([48, 44, 48 + pw, 114], radius=12, fill=(236, 186, 72, 255))
    d.text((70, 52), pill, font=fnt(44, impact=True), fill=(12, 12, 16, 255))
    draw_stroke(d, (48, 460), l1[:22], fnt(104, impact=True), (255, 255, 255), (8, 8, 12), 10)
    draw_stroke(d, (48, 574), l2[:24], fnt(108, impact=True), (255, 214, 96), (8, 8, 12), 10)
    im.convert("RGB").save(out_jpg, "JPEG", quality=94)


def normalize_one_shot(args):
    src_video, out_mp4, bed_wav = args
    if os.path.exists(out_mp4) and os.path.getsize(out_mp4) > 20_000:
        return out_mp4
    tmp_mp4 = out_mp4 + ".tmp.mp4"
    fast_copy = _is_matching_1080p24_h264(src_video)
    vf = "scale=1920:1080:flags=lanczos:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,format=yuv420p"
    v_args = (
        ["-c:v", "copy", "-video_track_timescale", "12288"]
        if fast_copy
        else ["-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-video_track_timescale", "12288"]
    )
    if bed_wav and os.path.exists(bed_wav):
        fc = (
            "[0:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=85,equalizer=f=3200:t=q:w=1.4:g=2.0,asplit=2[vo_mix][vo_key];"
            "[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.34[bed];"
            "[bed][vo_key]sidechaincompress=threshold=0.018:ratio=5.0:attack=20:release=350:makeup=1[bed_duck];"
            "[vo_mix][bed_duck]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.2:LRA=9,alimiter=limit=0.94[aout]"
        )
        cmd = [FFMPEG, "-y", "-i", src_video, "-stream_loop", "-1", "-i", bed_wav, "-filter_complex", fc, "-map", "0:v:0", "-map", "[aout]", *v_args, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-shortest", tmp_mp4]
    else:
        cmd = [FFMPEG, "-y", "-i", src_video, *v_args, "-af", "loudnorm=I=-14:TP=-1.2:LRA=9,alimiter=limit=0.94", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", tmp_mp4]
    try:
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.replace(tmp_mp4, out_mp4)
    finally:
        if os.path.exists(tmp_mp4):
            os.remove(tmp_mp4)
    return out_mp4


def main():
    ap = argparse.ArgumentParser(description="Universal Parameterized Episode Packager (Parts 1-9+)")
    ap.add_argument("--episode", type=int, required=True, help="Episode / Part number (1..9)")
    ap.add_argument("--splits", default="auto", choices=["auto", "1", "2", "3"])
    ap.add_argument("--shorts", type=int, default=-1, help="Number of 9:16 vertical Shorts (-1 = auto)")
    ap.add_argument("--score", default="auto", help="auto | none | <cinema_audio_master preset>")
    ap.add_argument("--workers", type=int, default=max(2, min(6, os.cpu_count() or 4)))
    ap.add_argument("--dry-run", action="store_true", help="Output JSON split & audio stem plan without rendering")
    ap.add_argument("--check", action="store_true", help="Run Pre-Upload QA Gate on existing packaged outputs")
    args = ap.parse_args()

    ep_data = fetch_episode_data(args.episode)
    if not ep_data.get("ok"):
        print(json.dumps(ep_data), file=sys.stderr)
        sys.exit(1)

    ep = ep_data["episode"]
    shots = ep_data["shots"]
    splits = compute_dynamic_splits(shots, args.splits, int(ep["episode_number"]), str(ep["title"]), args.score)
    shorts_planned = args.shorts if args.shorts >= 0 else (12 if len(splits) == 3 else (6 if len(splits) == 2 else 4))
    ready_shots = sum(
        1
        for s in shots
        if s.get("video_path") and os.path.exists(DATA / str(s["video_path"]).lstrip("/"))
    )
    est_min = round(sum(sp["est_minutes"] for sp in splits), 2)
    stems_used = sorted({sp["score_preset"] for sp in splits if sp["score_preset"] != "none"})

    plan_payload = {
        "ok": True,
        "episodeNumber": int(ep["episode_number"]),
        "episodeId": ep["id"],
        "title": ep["title"],
        "readyShots": ready_shots,
        "totalShots": len(shots),
        "estimatedMinutes": est_min,
        "splits": [
            {
                "key": sp["key"],
                "label": sp["label"],
                "sceneRange": [sp["sc_min"], sp["sc_max"]],
                "shotCount": sp["shot_count"],
                "readyCount": sp["ready_count"],
                "estMinutes": sp["est_minutes"],
                "scoreStem": sp["score_preset"],
                "mp4": sp["mp4"],
            }
            for sp in splits
        ],
        "shortsPlanned": shorts_planned,
        "scoreStemsUsed": stems_used,
    }

    if args.dry_run:
        print(json.dumps(plan_payload, indent=2))
        return

    score_beds = {} if args.score == "none" else ensure_score_beds(set(stems_used))
    plates_dir = ROOT / "chronicles-of-arda-web/public/images/plates"
    fallback_bg = next((str(p) for p in plates_dir.glob("*.jpg")), "")
    qa_targets: list[str] = []

    for sp in splits:
        out_dir = REL / sp["key"]
        out_dir.mkdir(parents=True, exist_ok=True)
        sub_shots = [
            s
            for s in shots
            if sp["sc_min"] <= int(s["scene_number"]) <= sp["sc_max"]
            and s.get("video_path")
            and os.path.exists(DATA / str(s["video_path"]).lstrip("/"))
        ]
        if not sub_shots:
            print(f"[WARN] No rendered shot files for {sp['key']} — skipping.", flush=True)
            continue

        bg_cands = [str(DATA / str(s["storyboard_image_path"]).lstrip("/")) for s in sub_shots if s.get("storyboard_image_path") and os.path.exists(DATA / str(s["storyboard_image_path"]).lstrip("/"))]
        thumb_bg = bg_cands[len(bg_cands) // 2] if bg_cands else fallback_bg

        intro_mp4 = str(out_dir / f"intro_{sp['key']}_18s.mp4")
        if thumb_bg:
            render_prestige_intro_18s(sp["label"], sp["subtitle"], thumb_bg, intro_mp4)

        norm_dir = out_dir / "_norm"
        norm_dir.mkdir(exist_ok=True)
        bed_wav = score_beds.get(sp["score_preset"], "")
        jobs = [(str(DATA / str(s["video_path"]).lstrip("/")), str(norm_dir / f"sh_{int(s['shot_number']):03d}.mp4"), bed_wav) for s in sub_shots]
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            list(ex.map(normalize_one_shot, jobs))

        concat_list = ([intro_mp4] if os.path.exists(intro_mp4) else []) + [j[1] for j in jobs]
        cur_t = 18.0 if os.path.exists(intro_mp4) else 0.0
        srt_lines = []
        srt_idx = 1
        sc_start_times: dict[int, float] = {}
        for s in sub_shots:
            sc_n = int(s["scene_number"])
            if sc_n not in sc_start_times:
                sc_start_times[sc_n] = cur_t
            dur = max(2.0, float(s.get("duration_sec") or 5.0))
            text = " ".join(str(d.get("text") or "").strip() for d in (s.get("dialogue_json") or [])).strip()
            if text:
                srt_lines.append(f"{srt_idx}\n{fmt_srt(cur_t)} --> {fmt_srt(cur_t + max(1.0, dur - 0.15))}\n{text[:180]}\n")
                srt_idx += 1
            cur_t += dur

        cf = out_dir / "concat.txt"
        cf.write_text("\n".join(f"file '{p}'" for p in concat_list), encoding="utf-8")
        final_mp4 = str(out_dir / sp["mp4"])
        subprocess.run([FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(cf), "-c", "copy", "-movflags", "+faststart", final_mp4], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(norm_dir, ignore_errors=True)
        (out_dir / "subtitles_en.srt").write_text("\n".join(srt_lines), encoding="utf-8")

        thumb = str(out_dir / "thumbnail_1280x720.jpg")
        if thumb_bg:
            shutil.copy2(thumb_bg, str(out_dir / "thumbnail_clean.jpg"))
            words = re.sub(r"[^A-Za-z0-9 &'-]", "", str(ep["title"]).upper()).split()
            l1 = " ".join(words[:2]) or sp["label"]
            l2 = " ".join(words[2:4]) or "CHRONICLES"
            make_ctr_thumb(thumb_bg, f"{sp['label']} · FULL FILM", l1, l2, thumb)

        ch_lines = ["00:00 Prestige Opening Title Sequence"]
        for sc_num, title in sp["chapters"]:
            if sc_num in sc_start_times:
                ch_lines.append(f"{fmt_yt_ts(sc_start_times[sc_num])} {title}")
        meta = {
            "key": sp["key"],
            "episodeNumber": int(ep["episode_number"]),
            "title": sp["yt_title"],
            "runtimeMinutes": round(cur_t / 60.0, 2),
            "shots": len(sub_shots),
            "scoreStem": sp["score_preset"],
            "masterMp4": final_mp4,
            "thumbnail": thumb if os.path.exists(thumb) else "",
            "subtitlesEn": str(out_dir / "subtitles_en.srt"),
            "chapters": ch_lines,
        }
        (out_dir / "youtube_metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        qa_targets.append(final_mp4)
        print(f"PACKAGED {sp['key']}: {final_mp4} ({cur_t/60:.1f}m)", flush=True)

    # Render requested 9:16 Shorts clamped against ffprobe durations
    if shorts_planned > 0 and qa_targets:
        shorts_dir = REL / f"part{args.episode}_shorts_{shorts_planned}"
        shorts_dir.mkdir(parents=True, exist_ok=True)
        for i in range(shorts_planned):
            src_mp4 = qa_targets[i % len(qa_targets)]
            try:
                dur_str = subprocess.check_output(
                    [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", src_mp4],
                    text=True,
                    timeout=15,
                ).strip()
                real_dur = float(dur_str)
            except Exception:
                real_dur = 600.0
            frac = 0.15 + 0.72 * ((i + 0.5) / shorts_planned)
            st = max(18, int(min(max(20.0, real_dur - 36.0), real_dur * frac)))
            out_s = str(shorts_dir / f"{i+1:02d}_part{args.episode}_short.mp4")
            if not os.path.exists(out_s) or os.path.getsize(out_s) < 500_000:
                tmp_s = out_s + ".tmp.mp4"
                subprocess.run([
                    FFMPEG, "-y", "-ss", str(st), "-t", "29", "-i", src_mp4,
                    "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,format=yuv420p",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", tmp_s,
                ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                os.replace(tmp_s, out_s)
            qa_targets.append(out_s)

    if args.check:
        qa_script = str(ROOT / "scripts/video_preupload_qa_gate.py")
        if os.path.exists(qa_script):
            for tgt in qa_targets:
                subprocess.run([sys.executable, qa_script, "--check", tgt], check=False)


if __name__ == "__main__":
    main()
