#!/usr/bin/env python3
"""
Chronicles of Arda — Zero-GPU Explainer Documentary, Viral Bridge & Multi-Language Engine
Powers BOTH MovieTime Studio (/api/projects/[id]/explainers) AND Sprint 1 batch production.

Features (100% CPU — ZERO Mac GPU contention with LTX-2/Z-Image renders):
  - English neural narration via local Kokoro-82M ONNX (bm_george, bf_emma, bm_daniel)
  - Global neural narration (ES, ES-MX, PT-BR, FR, DE, HI) via edge-tts
  - 3-Layer Audio Immersion: -16 LUFS narration + original Valinor orchestral score bed (-19dB)
  - Visual Craft: splices real 1080p rendered cinema footage + pure oil plates (Ken Burns pan/zoom)
    + illuminated parchment Tolkien Letter quote cards + crisp chapter lower-thirds
  - Auto-generated crisp 2-line TV .srt subtitles (max 42 chars/line, max 2 lines)
  - Auto-generated YouTube SEO metadata JSON wired to chroniclesofarda.com & shop.chroniclesofarda.com
"""
import argparse
import asyncio
import json
import math
import os
import re
import subprocess
import sys
import textwrap
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = Path("/Users/te451223/Downloads/movie time")
sys.path.insert(0, str(ROOT / "scripts"))
try:
    from ecosystem_links import (
        GIVEAWAY_URL,
        LANGUAGES_URL,
        SHOP_URL,
        SITE_URL,
        attach_ecosystem_footer,
    )
except Exception:
    SITE_URL = "https://chroniclesofarda.com"
    SHOP_URL = "https://shop.chroniclesofarda.com"
    GIVEAWAY_URL = "https://chroniclesofarda.com/giveaway"
    LANGUAGES_URL = "https://chroniclesofarda.com/languages"

    def attach_ecosystem_footer(description: str, is_short: bool = False) -> str:
        return description


FFMPEG = str(ROOT / "node_modules/ffmpeg-static/ffmpeg")
if not os.path.exists(FFMPEG):
    FFMPEG = "ffmpeg"
FFPROBE = str(ROOT / "node_modules/ffprobe-static/bin/darwin/arm64/ffprobe")
if not os.path.exists(FFPROBE):
    FFPROBE = "ffprobe"

KOKORO_PY = str(ROOT / "local_engines/kokoro-venv/bin/python3")
KOKORO_SCRIPT = str(ROOT / "local_engines/kokoro_tts.py")
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
REL_ROOT = ROOT / "data/projects" / PROJ_ID / "youtube_release"
MUSIC_DIR = REL_ROOT / "translations/_shared_music"
PLATES_DIR = ROOT / "chronicles-of-arda-web/public/images/plates"

FONT_GEORGIA_B = "/System/Library/Fonts/Supplemental/Georgia Bold.ttf"
FONT_GEORGIA_I = "/System/Library/Fonts/Supplemental/Georgia Italic.ttf"
FONT_GEORGIA = "/System/Library/Fonts/Supplemental/Georgia.ttf"
FONT_IMPACT = "/System/Library/Fonts/Supplemental/Impact.ttf"
FONT_ARIAL_B = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"

LANG_VOICE_MAP = {
    "en-gb": ("kokoro", "bm_george", "en-gb"),
    "en-gb-female": ("kokoro", "bf_emma", "en-gb"),
    "en-us": ("kokoro", "am_michael", "en-us"),
    "es-es": ("edge", "es-ES-AlvaroNeural", "es-ES"),
    "es-mx": ("edge", "es-MX-JorgeNeural", "es-MX"),
    "pt-br": ("edge", "pt-BR-AntonioNeural", "pt-BR"),
    "fr-fr": ("edge", "fr-FR-HenriNeural", "fr-FR"),
    "de-de": ("edge", "de-DE-ConradNeural", "de-DE"),
    "hi-in": ("edge", "hi-IN-MadhurNeural", "hi-IN"),
}


def load_font(size: int, style: str = "regular") -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    path_map = {
        "bold": FONT_GEORGIA_B,
        "italic": FONT_GEORGIA_I,
        "impact": FONT_IMPACT,
        "sans": FONT_ARIAL_B,
        "regular": FONT_GEORGIA,
    }
    p = path_map.get(style, FONT_GEORGIA)
    if os.path.exists(p):
        return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def probe_dur(path: str) -> float:
    out = subprocess.check_output(
        [
            FFPROBE,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            path,
        ],
        text=True,
    ).strip()
    return float(out)


def fmt_srt_time(sec: float) -> str:
    ms = max(0, int(round(sec * 1000)))
    hh = ms // 3_600_000
    mm = (ms % 3_600_000) // 60_000
    ss = (ms % 60_000) // 1000
    rem = ms % 1000
    return f"{hh:02d}:{mm:02d}:{ss:02d},{rem:03d}"


def build_two_line_chunks(text: str, max_chars: int = 40) -> list[str]:
    """Split text into clean 1-2 line subtitle blocks (max 40 chars/line) so captions never crowd the frame."""
    sentences = [s.strip() for s in re.split(r"(?<=[.!?…])\s+", text.strip()) if s.strip()]
    blocks: list[str] = []
    for sent in sentences:
        lines = textwrap.wrap(sent, width=max_chars)
        for i in range(0, len(lines), 2):
            pair = lines[i : i + 2]
            blocks.append("\n".join(pair))
    return blocks or [text.strip()[:80]]


async def _edge_tts_save(text: str, voice: str, out_mp3: str, rate: str = "+2%"):
    import edge_tts

    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate)
    await comm.save(out_mp3)


def synthesize_elevenlabs(text: str, out_wav: str, voice_id: str, api_key: str):
    import urllib.request
    vid = (voice_id or "JBFqnCBsd6RMkjVDRZzb").strip()  # Default: ElevenLabs "George" (Warm British Chronicler)
    payload = json.dumps({
        "text": text,
        "model_id": "eleven_multilingual_v2",
        "voice_settings": {"stability": 0.48, "similarity_boost": 0.78, "style": 0.35, "use_speaker_boost": True},
    }).encode("utf-8")
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{vid}",
        data=payload,
        headers={
            "xi-api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
        },
        method="POST",
    )
    tmp_mp3 = out_wav.replace(".wav", "_el.mp3")
    with urllib.request.urlopen(req, timeout=90) as resp:
        Path(tmp_mp3).write_bytes(resp.read())
    subprocess.run([FFMPEG, "-y", "-v", "error", "-i", tmp_mp3, "-ar", "48000", "-ac", "2", out_wav], check=True)
    if os.path.exists(tmp_mp3):
        os.remove(tmp_mp3)


def generate_heygen_avatar_clip(text: str, out_mp4: str, avatar_id: str, voice_id: str, api_key: str) -> bool:
    """Generate a talking AI Presenter video via HeyGen API v2 and download MP4."""
    import time as _t
    import urllib.request

    payload = json.dumps({
        "video_inputs": [
            {
                "character": {"type": "avatar", "avatar_id": avatar_id or "josh_lite3_20230714", "avatar_style": "normal"},
                "voice": {"type": "text", "input_text": text[:1500], "voice_id": voice_id or "1bd001e7e50f421d891986aad5158bc8"},
                "background": {"type": "color", "value": "#0B0A08"},
            }
        ],
        "dimension": {"width": 720, "height": 720},
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.heygen.com/v2/video/generate",
        data=payload,
        headers={"X-Api-Key": api_key, "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        res = json.loads(resp.read().decode("utf-8"))
    video_id = (res.get("data") or {}).get("video_id")
    if not video_id:
        return False
    # Poll up to 4 min for HeyGen render completion
    for _ in range(48):
        _t.sleep(5)
        sreq = urllib.request.Request(
            f"https://api.heygen.com/v1/video_status.get?video_id={video_id}",
            headers={"X-Api-Key": api_key},
        )
        with urllib.request.urlopen(sreq, timeout=20) as sresp:
            st = json.loads(sresp.read().decode("utf-8")).get("data") or {}
        if st.get("status") == "completed" and st.get("video_url"):
            with urllib.request.urlopen(st["video_url"], timeout=120) as vresp:
                Path(out_mp4).write_bytes(vresp.read())
            return True
        if st.get("status") == "failed":
            return False
    return False


def synthesize_voice(
    text: str,
    out_wav: str,
    lang: str = "en-gb",
    voice_override: str | None = None,
    speed: float = 0.98,
    voice_provider: str = "auto",
    elevenlabs_api_key: str | None = None,
):
    if os.path.exists(out_wav) and os.path.getsize(out_wav) > 4000:
        return

    el_key = (elevenlabs_api_key or os.environ.get("ELEVENLABS_API_KEY") or "").strip()
    if voice_provider == "elevenlabs" and el_key:
        synthesize_elevenlabs(text, out_wav, voice_override or "JBFqnCBsd6RMkjVDRZzb", el_key)
        return

    engine, default_voice, kokoro_lang = LANG_VOICE_MAP.get(lang.lower(), ("kokoro", "bm_george", "en-gb"))
    voice = voice_override or default_voice

    # Map MovieTime Studio legacy voice names
    if voice == "Orus":
        voice = "bm_george"
    elif voice == "Aoede":
        voice = "bf_emma"

    if engine == "kokoro" and lang.lower().startswith("en"):
        subprocess.run(
            [
                KOKORO_PY,
                KOKORO_SCRIPT,
                "--text",
                text,
                "--voice",
                voice,
                "--lang",
                kokoro_lang,
                "--speed",
                str(speed),
                "--out",
                out_wav,
            ],
            check=True,
        )
    else:
        tmp_mp3 = out_wav.replace(".wav", ".mp3")
        rate_pct = int(round((speed - 1.0) * 100))
        rate_str = f"{rate_pct:+d}%"
        asyncio.run(_edge_tts_save(text, voice, tmp_mp3, rate=rate_str))
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", "-i", tmp_mp3, "-ar", "48000", "-ac", "2", out_wav],
            check=True,
        )
        if os.path.exists(tmp_mp3):
            os.remove(tmp_mp3)


def build_music_bed(target_dur: float, out_wav: str):
    """Crossfade-loop our 100% original Valinor orchestral stems to exact target duration."""
    if os.path.exists(out_wav) and os.path.getsize(out_wav) > 4000:
        return
    stems = sorted([str(p) for p in MUSIC_DIR.glob("*.wav") if p.stat().st_size > 200_000])
    if not stems:
        # Pure soft ambient silence fallback if stems absent
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", "-f", "lavfi", "-i", f"anullsrc=r=48000:cl=stereo:d={target_dur:.2f}", out_wav],
            check=True,
        )
        return
    # Prefer the lush longer stems (shot_000.wav & shot_149.wav)
    ordered = sorted(stems, key=lambda p: os.path.getsize(p), reverse=True)
    primary = ordered[0]
    subprocess.run(
        [
            FFMPEG,
            "-y",
            "-v",
            "error",
            "-stream_loop",
            "-1",
            "-i",
            primary,
            "-t",
            f"{target_dur:.2f}",
            "-af",
            f"lowpass=f=3400,volume=0.14,afade=t=in:st=0:d=2.2,afade=t=out:st={max(0.5, target_dur - 2.5):.2f}:d=2.5",
            "-ar",
            "48000",
            "-ac",
            "2",
            out_wav,
        ],
        check=True,
    )


def render_overlay_png(
    w: int,
    h: int,
    chapter_label: str,
    headline: str,
    subline: str,
    quote_text: str | None,
    quote_source: str | None,
    cta_badge: str | None,
    out_png: str,
):
    """Create museum-grade Tolkien Folio editorial overlay (aged obsidian + gold filigree, zero clutter)."""
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    gold = (200, 161, 90, 255)
    gold_hi = (231, 202, 136, 255)
    parchment = (241, 233, 218, 255)
    muted = (196, 184, 162, 235)
    obsidian_bar = (11, 10, 8, 212)

    if w > h:
        # 16:9 Cinema Documentary Framing
        # Subtle top vignette + chapter badge
        if chapter_label:
            f_ch = load_font(24, "bold")
            tb = d.textbbox((0, 0), chapter_label.upper(), font=f_ch)
            bw = (tb[2] - tb[0]) + 42
            d.rounded_rectangle([54, 42, 54 + bw, 92], radius=6, fill=(13, 11, 9, 224), outline=gold, width=2)
            d.text((75, 53), chapter_label.upper(), fill=gold_hi, font=f_ch)

        if cta_badge:
            f_cta = load_font(23, "sans")
            tb = d.textbbox((0, 0), cta_badge.upper(), font=f_cta)
            cw = (tb[2] - tb[0]) + 44
            d.rounded_rectangle([w - 54 - cw, 42, w - 54, 92], radius=8, fill=(182, 39, 32, 240), outline=(245, 214, 152, 200), width=2)
            d.text((w - 54 - cw + 22, 54), cta_badge.upper(), fill=(255, 255, 255, 255), font=f_cta)

        # Illuminated Tolkien Letter Quote Ribbon (compact floating obsidian-gold card leaving upper cinema unobstructed!)
        if quote_text:
            f_q = load_font(34, "italic")
            wrapped = textwrap.wrap(f'"{quote_text}"', width=62)[:5]
            line_h = 46
            box_h = len(wrapped) * line_h + (84 if quote_source else 48)
            qy1 = h - 188
            qy0 = max(140, qy1 - box_h)
            qx0, qx1 = 190, w - 190
            d.rounded_rectangle([qx0, qy0, qx1, qy1], radius=12, fill=(11, 10, 8, 218), outline=gold, width=2)
            d.rounded_rectangle([qx0 + 10, qy0 + 10, qx1 - 10, qy1 - 10], radius=8, outline=(200, 161, 90, 115), width=1)
            cy = qy0 + 24
            for ln in wrapped:
                lb = d.textbbox((0, 0), ln, font=f_q)
                lw = lb[2] - lb[0]
                d.text(((w - lw) // 2, cy), ln, fill=parchment, font=f_q)
                cy += line_h
            if quote_source:
                f_src = load_font(22, "bold")
                sb = d.textbbox((0, 0), f"— {quote_source}", font=f_src)
                sw = sb[2] - sb[0]
                d.text(((w - sw) // 2, cy + 10), f"— {quote_source}", fill=gold_hi, font=f_src)

        # Lower Editorial Banner (leaving clean vertical space for YouTube player & subtitles)
        if headline or subline:
            d.rectangle([0, h - 156, w, h], fill=obsidian_bar)
            d.line([(54, h - 156), (w - 54, h - 156)], fill=gold, width=2)
            if subline:
                d.text((58, h - 134), subline.upper(), fill=gold_hi, font=load_font(21, "bold"))
            if headline:
                d.text((58, h - 98), headline, fill=parchment, font=load_font(42, "bold"))
            # Subtle website watermark bottom-right
            wm = "chroniclesofarda.com"
            f_wm = load_font(20, "regular")
            wb = d.textbbox((0, 0), wm, font=f_wm)
            d.text((w - 58 - (wb[2] - wb[0]), h - 54), wm, fill=muted, font=f_wm)
    else:
        # 9:16 Vertical Viral Short Framing (YouTube Shorts / TikTok / IG Reels safe zones!)
        d.rectangle([0, 0, w, 340], fill=(11, 10, 8, 226))
        d.line([(72, 340), (w - 72, 340)], fill=gold, width=3)
        d.rectangle([0, h - 295, w, h], fill=(11, 10, 8, 224))
        d.line([(72, h - 295), (w - 72, h - 295)], fill=gold, width=2)

        if chapter_label:
            f_b = load_font(34, "impact")
            bb = d.textbbox((0, 0), chapter_label.upper(), font=f_b)
            bw = bb[2] - bb[0]
            d.rounded_rectangle([(w - bw) // 2 - 28, 56, (w + bw) // 2 + 28, 114], radius=10, fill=(196, 40, 32, 250))
            d.text(((w - bw) // 2, 65), chapter_label.upper(), fill=(255, 255, 255, 255), font=f_b)

        if headline:
            f_h = load_font(54, "impact")
            hl_lines = textwrap.wrap(headline.upper(), width=24)[:2]
            hy = 138 if len(hl_lines) == 2 else 166
            for ln in hl_lines:
                hb = d.textbbox((0, 0), ln, font=f_h)
                d.text(((w - (hb[2] - hb[0])) // 2, hy), ln, fill=gold_hi, font=f_h)
                hy += 64

        if subline:
            f_s = load_font(34, "bold")
            sb = d.textbbox((0, 0), subline, font=f_s)
            d.text(((w - (sb[2] - sb[0])) // 2, 276), subline, fill=parchment, font=f_s)

        if quote_text:
            qy0, qy1 = 560, 1260
            d.rounded_rectangle([64, qy0, w - 64, qy1], radius=16, fill=(13, 11, 9, 224), outline=gold, width=3)
            f_q = load_font(44, "italic")
            qlines = textwrap.wrap(f'"{quote_text}"', width=30)[:8]
            cy = qy0 + 70
            for ln in qlines:
                lb = d.textbbox((0, 0), ln, font=f_q)
                d.text(((w - (lb[2] - lb[0])) // 2, cy), ln, fill=parchment, font=f_q)
                cy += 64
            if quote_source:
                f_src = load_font(30, "bold")
                sb = d.textbbox((0, 0), f"— {quote_source}", font=f_src)
                d.text(((w - (sb[2] - sb[0])) // 2, cy + 20), f"— {quote_source}", fill=gold_hi, font=f_src)

        cta_txt = (cta_badge or "CHRONICLESOFARDA.COM · FREE ART BOOK").replace("▼", "").strip()
        f_cta = load_font(32, "bold")
        cb = d.textbbox((0, 0), cta_txt, font=f_cta)
        d.text(((w - (cb[2] - cb[0])) // 2, h - 220), cta_txt, fill=gold_hi, font=f_cta)

    im.save(out_png, "PNG")


def discover_default_sources() -> list[dict[str, Any]]:
    """Collect all ready rendered long-form episodes (Parts I-III) + pure oil paintings."""
    sources: list[dict[str, Any]] = []
    folders = [
        ("part1a", "part1a_ainulindale_valaquenta"),
        ("part1b", "part1b_beginning_of_days"),
        ("part2a", "part2a_awakening_of_the_elves"),
        ("part2b", "part2b_feanor_and_the_silmarils"),
        ("part3a", "part3a_flight_of_the_noldor"),
        ("part3b", "part3b_sindar_sun_moon_men"),
        ("part3c", "part3c_return_of_the_noldor"),
    ]
    for tag, folder in folders:
        pdir = REL_ROOT / folder
        if not pdir.exists():
            continue
        mp4s = [p for p in pdir.glob("*.mp4") if "intro" not in p.name.lower()]
        if mp4s:
            try:
                dur = probe_dur(str(mp4s[0]))
            except Exception:
                dur = 1200.0
            sources.append({"tag": tag, "type": "video", "path": str(mp4s[0]), "duration": dur})
    if PLATES_DIR.exists():
        for jpg in sorted(PLATES_DIR.glob("*.jpg")):
            sources.append({"tag": f"plate_{jpg.stem}", "type": "image", "path": str(jpg), "duration": 60.0})
    return sources


def make_visual_chunk(
    src_path: str,
    src_type: str,
    src_start: float,
    dur: float,
    w: int,
    h: int,
    out_mp4: str,
    zoom_dir: int = 1,
):
    """Render a crisp 1080p24 visual B-roll segment from either a rendered cinema MP4 or a pure oil painting."""
    if src_type == "image":
        frames = max(24, int(round(dur * 24)))
        # Subtle documentary Ken Burns zoom (1.0 -> 1.10 or 1.10 -> 1.0)
        z_expr = f"min(zoom+0.0005,1.10)" if zoom_dir > 0 else f"if(eq(on,1),1.10,max(zoom-0.0005,1.0))"
        vf = (
            f"scale={int(w * 1.25)}:{int(h * 1.25)}:force_original_aspect_ratio=increase,"
            f"crop={int(w * 1.25)}:{int(h * 1.25)},"
            f"zoompan=z='{z_expr}':d={frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={w}x{h}:fps=24,"
            f"format=yuv420p"
        )
        subprocess.run(
            [
                FFMPEG,
                "-y",
                "-v",
                "error",
                "-loop",
                "1",
                "-i",
                src_path,
                "-vf",
                vf,
                "-t",
                f"{dur:.2f}",
                "-an",
                "-c:v",
                "libx264",
                "-preset",
                "fast",
                "-crf",
                "20",
                "-pix_fmt",
                "yuv420p",
                out_mp4,
            ],
            check=True,
        )
    else:
        vf = f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},fps=24,format=yuv420p"
        subprocess.run(
            [
                FFMPEG,
                "-y",
                "-v",
                "error",
                "-ss",
                f"{max(0.0, src_start):.2f}",
                "-t",
                f"{dur:.2f}",
                "-i",
                src_path,
                "-vf",
                vf,
                "-an",
                "-c:v",
                "libx264",
                "-preset",
                "fast",
                "-crf",
                "20",
                "-pix_fmt",
                "yuv420p",
                out_mp4,
            ],
            check=True,
        )


def build_explainer(spec: dict[str, Any]) -> dict[str, Any]:
    title = spec["title"].strip()
    slug = spec.get("slug") or re.sub(r"[^a-z0-9]+", "_", title.lower()).strip("_")[:64]
    out_dir = Path(spec.get("outDir") or (REL_ROOT / "explainers"))
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir = out_dir / f"_tmp_{slug}"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    fmt = spec.get("format", "16x9")
    w, h = (1080, 1920) if fmt == "9x16" else (1920, 1080)
    lang = spec.get("lang", "en-gb")
    voice = spec.get("voice")
    voice_provider = spec.get("voiceProvider", "auto")
    elevenlabs_key = spec.get("elevenlabsApiKey") or os.environ.get("ELEVENLABS_API_KEY")
    avatar_provider = spec.get("avatarProvider", "none")  # none | heygen | local_portrait
    avatar_id = spec.get("avatarId") or "josh_lite3_20230714"
    avatar_layout = spec.get("avatarLayout") or "pip_circle"
    heygen_key = spec.get("heygenApiKey") or os.environ.get("HEYGEN_API_KEY")
    speed = float(spec.get("speed", 0.98 if fmt == "16x9" else 1.05))
    enable_music = bool(spec.get("enableMusic", True))
    foley_preset = (spec.get("foleyPreset") or ("valinor_harp" if enable_music else "none")).strip().lower()

    # Resolve source media pool
    default_sources = discover_default_sources()
    by_tag = {s["tag"]: s for s in default_sources}
    custom_clips = spec.get("sourceClips") or []
    clip_pool = [
        {"tag": f"clip_{i}", "type": "image" if str(p).lower().endswith((".jpg", ".jpeg", ".png", ".webp")) else "video", "path": str(p), "duration": 20.0}
        for i, p in enumerate(custom_clips)
        if os.path.exists(str(p))
    ]
    if not clip_pool:
        clip_pool = [s for s in default_sources if s["type"] == "video"] or default_sources

    segments = spec.get("segments") or []
    if not segments and spec.get("script"):
        # Auto-chunk freeform script into crisp documentary chapters
        paras = [p.strip() for p in re.split(r"\n\s*\n+", spec["script"].strip()) if p.strip()]
        if not paras:
            paras = [spec["script"].strip()]
        for idx, para in enumerate(paras):
            segments.append(
                {
                    "chapterLabel": f"CHAPTER {idx + 1}" if fmt == "16x9" else title[:28].upper(),
                    "headline": title if idx == 0 else f"{title[:46]} — Part {idx + 1}",
                    "subline": "CHRONICLES OF ARDA · LORE DOCUMENTARY" if fmt == "16x9" else "TOLKIEN LEGENDARIUM",
                    "narration": para,
                    "ctaBadge": "FREE ART BOOK & 1K GIVEAWAY" if idx == len(paras) - 1 else None,
                }
            )

    rendered_parts: list[str] = []
    srt_entries: list[str] = []
    srt_idx = 1
    timeline_cursor = 0.0
    cut_interval = 9.0 if fmt == "16x9" else 6.0

    for seg_i, seg in enumerate(segments):
        narration = seg["narration"].strip()
        wav_path = str(tmp_dir / f"seg_{seg_i:02d}_voice.wav")
        synthesize_voice(
            narration,
            wav_path,
            lang=lang,
            voice_override=voice,
            speed=speed,
            voice_provider=voice_provider,
            elevenlabs_api_key=elevenlabs_key,
        )
        voice_dur = probe_dur(wav_path)
        seg_dur = voice_dur + 0.55

        # Optional AI Avatar Presenter clip (HeyGen API v2 or local gold-framed Chronicler medallion PiP)
        avatar_clip = None
        if avatar_provider == "heygen" and heygen_key:
            hg_mp4 = str(tmp_dir / f"seg_{seg_i:02d}_heygen.mp4")
            try:
                if generate_heygen_avatar_clip(narration, hg_mp4, avatar_id, voice or "", heygen_key):
                    avatar_clip = hg_mp4
            except Exception as e:
                print(f"[HeyGen fallback] seg {seg_i}: {e}", flush=True)
        elif avatar_provider == "local_portrait":
            # Zero-cost local Chronicler circular PiP presenter medallion using pure oil plate / character portrait
            portrait_cand = next(
                (p for p in [PLATES_DIR / "valinor.jpg", PLATES_DIR / "tirion.jpg"] if p.exists()),
                None,
            )
            if portrait_cand:
                avatar_clip = str(portrait_cand)

        # Build crisp 2-line .srt timings proportional to character counts in this segment
        chunks = build_two_line_chunks(narration, max_chars=40 if fmt == "16x9" else 28)
        total_chars = max(1, sum(len(c) for c in chunks))
        local_t = timeline_cursor + 0.15
        for ch in chunks:
            ch_dur = max(1.1, (len(ch) / total_chars) * max(0.8, voice_dur - 0.25))
            start_t = local_t
            end_t = min(timeline_cursor + seg_dur - 0.1, start_t + ch_dur)
            if end_t <= start_t:
                end_t = start_t + 0.8
            srt_entries.append(f"{srt_idx}\n{fmt_srt_time(start_t)} --> {fmt_srt_time(end_t)}\n{ch}\n")
            srt_idx += 1
            local_t = end_t + 0.04

        # Pick visual sub-cuts (every 6-9s so pacing feels alive & documentary-grade!)
        sub_clips: list[str] = []
        remaining = seg_dur
        sub_i = 0
        preferred_tag = seg.get("sourceTag")
        preferred_start = float(seg.get("srcStart", 45 + (seg_i * 67) % 600))

        while remaining > 0.15:
            piece_dur = min(cut_interval, remaining)
            if remaining - piece_dur < 2.2:
                piece_dur = remaining
            if sub_i == 0 and preferred_tag and preferred_tag in by_tag:
                src = by_tag[preferred_tag]
            elif sub_i == 1 and seg.get("plateTag") and f"plate_{seg['plateTag']}" in by_tag:
                src = by_tag[f"plate_{seg['plateTag']}"]
            else:
                src = clip_pool[(seg_i * 3 + sub_i) % len(clip_pool)]

            src_dur = float(src.get("duration") or 120.0)
            if src["type"] == "video":
                base_start = preferred_start if (sub_i == 0 and preferred_tag) else (30.0 + ((seg_i * 93 + sub_i * 41) % max(30, int(src_dur - piece_dur - 40))))
                src_start = min(max(20.0, base_start), max(0.0, src_dur - piece_dur - 15.0))
            else:
                src_start = 0.0

            sub_mp4 = str(tmp_dir / f"seg_{seg_i:02d}_sub_{sub_i:02d}.mp4")
            make_visual_chunk(
                src["path"],
                src["type"],
                src_start,
                piece_dur,
                w,
                h,
                sub_mp4,
                zoom_dir=1 if (seg_i + sub_i) % 2 == 0 else -1,
            )
            sub_clips.append(sub_mp4)
            remaining -= piece_dur
            sub_i += 1

        # Concatenate visual sub-clips for this segment
        seg_bg = str(tmp_dir / f"seg_{seg_i:02d}_bg.mp4")
        if len(sub_clips) == 1:
            seg_bg = sub_clips[0]
        else:
            sub_list = str(tmp_dir / f"seg_{seg_i:02d}_subs.txt")
            Path(sub_list).write_text("\n".join(f"file '{p}'" for p in sub_clips))
            subprocess.run(
                [FFMPEG, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", sub_list, "-c", "copy", seg_bg],
                check=True,
            )

        # Render museum-grade editorial overlay (headline, lower-third, optional Tolkien Letter quote card)
        ov_png = str(tmp_dir / f"seg_{seg_i:02d}_ov.png")
        render_overlay_png(
            w,
            h,
            seg.get("chapterLabel", ""),
            seg.get("headline", ""),
            seg.get("subline", ""),
            seg.get("quoteText"),
            seg.get("quoteSource"),
            seg.get("ctaBadge"),
            ov_png,
        )

        # Composite segment video + optional AI Avatar Presenter PiP + normalized narration
        seg_out = str(tmp_dir / f"seg_{seg_i:02d}_final.mp4")
        fade_out_st = max(0.2, seg_dur - 0.35)
        if avatar_clip and os.path.exists(avatar_clip):
            pip_sz = 270 if w > h else 240
            pip_x = w - pip_sz - 48
            pip_y = h - pip_sz - 185 if w > h else h - pip_sz - 330
            if avatar_layout == "split_host" and w > h:
                vf = (
                    f"[0:v]scale={w // 2}:{h}:force_original_aspect_ratio=increase,crop={w // 2}:{h}[left];"
                    f"[3:v]scale={w // 2}:{h}:force_original_aspect_ratio=increase,crop={w // 2}:{h}[right];"
                    f"[left][right]hstack=inputs=2[comp];"
                    f"[comp][2:v]overlay=0:0,fade=t=in:st=0:d=0.35,fade=t=out:st={fade_out_st:.2f}:d=0.35[v]"
                )
            else:
                vf = (
                    f"[0:v][2:v]overlay=0:0[base];"
                    f"[3:v]scale={pip_sz}:{pip_sz}:force_original_aspect_ratio=increase,crop={pip_sz}:{pip_sz},format=rgba,"
                    f"geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(pow(X-{pip_sz/2},2)+pow(Y-{pip_sz/2},2),pow({pip_sz/2 - 4},2)),255,0)'[pip];"
                    f"[base][pip]overlay={pip_x}:{pip_y},fade=t=in:st=0:d=0.35,fade=t=out:st={fade_out_st:.2f}:d=0.35[v]"
                )
            av_in = ["-loop", "1", "-i", avatar_clip] if avatar_clip.lower().endswith((".jpg", ".jpeg", ".png")) else ["-stream_loop", "-1", "-i", avatar_clip]
            cmd = [FFMPEG, "-y", "-v", "error", "-i", seg_bg, "-i", wav_path, "-i", ov_png, *av_in]
        else:
            vf = f"[0:v][2:v]overlay=0:0,fade=t=in:st=0:d=0.35,fade=t=out:st={fade_out_st:.2f}:d=0.35[v]"
            cmd = [FFMPEG, "-y", "-v", "error", "-i", seg_bg, "-i", wav_path, "-i", ov_png]

        subprocess.run(
            cmd + [
                "-filter_complex",
                vf,
                "-map",
                "[v]",
                "-map",
                "1:a",
                "-af",
                "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-c:v",
                "libx264",
                "-preset",
                "fast",
                "-crf",
                "19",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-ar",
                "48000",
                "-ac",
                "2",
                "-t",
                f"{seg_dur:.2f}",
                seg_out,
            ],
            check=True,
        )
        rendered_parts.append(seg_out)
        timeline_cursor += seg_dur

    # Concatenate all segments
    concat_txt = str(tmp_dir / "all_segs.txt")
    Path(concat_txt).write_text("\n".join(f"file '{p}'" for p in rendered_parts))
    raw_mp4 = str(tmp_dir / f"{slug}_raw.mp4")
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", concat_txt, "-c", "copy", raw_mp4],
        check=True,
    )

    total_dur = probe_dur(raw_mp4)
    out_mp4 = str(out_dir / f"{slug}.mp4")

    # Mix 3-Layer Cinema Broadcast Audio (Narration + Original Valinor Orchestral Bed + Procedural Foley with True Sidechain Ducking & -14 LUFS!)
    if enable_music or (foley_preset and foley_preset != "none"):
        voice_full_wav = str(tmp_dir / "voice_full.wav")
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", "-i", raw_mp4, "-vn", "-ar", "48000", "-ac", "2", voice_full_wav],
            check=True,
        )
        bed_wav = None
        if enable_music:
            bed_wav = str(tmp_dir / "music_bed.wav")
            build_music_bed(total_dur + 0.5, bed_wav)
        foley_wav = None
        if foley_preset in ("rain_hearth", "valinor_harp", "battle_wind"):
            try:
                from cinema_audio_master import generate_foley_bed, master_cinema_audio

                foley_wav = str(tmp_dir / f"foley_{foley_preset}.wav")
                generate_foley_bed(foley_preset, total_dur + 0.5, foley_wav)
                mastered_wav = str(tmp_dir / "cinema_master_14lufs.wav")
                master_cinema_audio(voice_full_wav, bed_wav, foley_wav, mastered_wav)
                subprocess.run(
                    [
                        FFMPEG, "-y", "-v", "error",
                        "-i", raw_mp4, "-i", mastered_wav,
                        "-map", "0:v:0", "-map", "1:a:0",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                        "-movflags", "+faststart", out_mp4,
                    ],
                    check=True,
                )
            except Exception as e:
                print(f"[CinemaAudio fallback] {e}", flush=True)
                foley_wav = None

        if not os.path.exists(out_mp4) or os.path.getsize(out_mp4) < 10_000:
            if bed_wav:
                subprocess.run(
                    [
                        FFMPEG, "-y", "-v", "error",
                        "-i", raw_mp4, "-i", bed_wav,
                        "-filter_complex",
                        "[0:a]volume=1.0[vo];[1:a]volume=0.85[bed];[vo][bed]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.0:LRA=9,alimiter=limit=0.95[aout]",
                        "-map", "0:v:0", "-map", "[aout]",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                        "-movflags", "+faststart", out_mp4,
                    ],
                    check=True,
                )
            else:
                subprocess.run(
                    [FFMPEG, "-y", "-v", "error", "-i", raw_mp4, "-c", "copy", "-movflags", "+faststart", out_mp4],
                    check=True,
                )
    else:
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", "-i", raw_mp4, "-c", "copy", "-movflags", "+faststart", out_mp4],
            check=True,
        )

    # Write crisp 2-line .srt subtitles
    out_srt = str(out_dir / f"{slug}.srt")
    Path(out_srt).write_text("\n".join(srt_entries), encoding="utf-8")

    # Write YouTube SEO metadata JSON wired to chroniclesofarda.com ecosystem
    debate_q = spec.get("debateQuestion") or "What is your favorite First Age moment in Tolkien's Legendarium? Tell us in the comments!"
    base_desc = spec.get("description") or f"{title}\n\nExplore the complete illustrated Legendarium and J.R.R. Tolkien's letters with Chronicles of Arda."
    full_desc = attach_ecosystem_footer(base_desc, is_short=(fmt == "9x16"))
    pinned_comment = (
        f"⚔️ DEBATE IN THE COMMENTS: {debate_q}\n\n"
        f"🎁 Enter our 1,000-Subscriber Merch Giveaway (win Heavyweight Hoodies & Starlight Jewelry + instant FREE 17-Page Art Book): {GIVEAWAY_URL}\n"
        f"🗣️ Learn real Quenya, Sindarin, Khuzdul & Black Speech free: {LANGUAGES_URL}\n"
        f"🛍️ Official Store: {SHOP_URL}"
    )
    meta = {
        "slug": slug,
        "title": title,
        "lang": lang,
        "format": fmt,
        "durationSec": round(total_dur, 1),
        "mp4Path": out_mp4,
        "srtPath": out_srt,
        "description": full_desc,
        "pinnedComment": pinned_comment,
        "tags": spec.get("tags") or ["Tolkien", "Lord of the Rings", "The Silmarillion", "Tolkien Lore", "Middle-earth"],
    }
    out_meta = str(out_dir / f"{slug}_youtube_metadata.json")
    Path(out_meta).write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")

    # Clean up temporary segment artifacts
    if not spec.get("keepTmp"):
        import shutil

        shutil.rmtree(tmp_dir, ignore_errors=True)

    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True, help="Path to JSON spec file")
    args = ap.parse_args()
    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    res = build_explainer(spec)
    print(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
