#!/usr/bin/env python3
"""
Render a cinema-grade 4.0-second 1080p24 gold-serif canonical Chapter Cut-Over card
(and matching 1920x1080 PNG keyframe) using PIL + FFmpeg, matching the 18s prestige TV intro.
Zero AI text hallucination — crisp typography every single time.

Usage:
  python3 scripts/render_chapter_card.py \
      --label "CHAPTER IX" \
      --title "OF THE FLIGHT OF THE NOLDOR" \
      --subtitle "QUENTA SILMARILLION" \
      --out-mp4 /path/to/shot.mp4 \
      --out-png /path/to/keyframe.png
"""
import argparse
import os
import subprocess
import sys
import textwrap
from PIL import Image, ImageDraw, ImageFont

FFMPEG = os.path.abspath("node_modules/ffmpeg-static/ffmpeg")
if not os.path.exists(FFMPEG):
    FFMPEG = "ffmpeg"

FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Cinzel-Regular.ttf",
    "/System/Library/Fonts/Supplemental/Georgia.ttf",
    "/System/Library/Fonts/Supplemental/Times New Roman.ttf",
    "/System/Library/Fonts/NewYork.ttf",
    "/System/Library/Fonts/Palatino.ttc",
]
FONT_BOLD_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
    "/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf",
    "/System/Library/Fonts/Palatino.ttc",
]


def load_font(size: int, bold: bool = False):
    for path in (FONT_BOLD_CANDIDATES if bold else FONT_CANDIDATES) + FONT_CANDIDATES:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    return ImageFont.load_default()


def render_card_png(label: str, title: str, subtitle: str, out_png: str):
    W, H = 1920, 1080
    img = Image.new("RGB", (W, H), (10, 11, 15))
    draw = ImageDraw.Draw(img)

    # Subtle radial warm-obsidian glow in center
    cx, cy = W // 2, H // 2
    for r in range(720, 0, -12):
        frac = 1.0 - (r / 720.0)
        red = int(10 + 18 * (frac ** 2))
        grn = int(11 + 14 * (frac ** 2))
        blu = int(15 + 10 * (frac ** 2))
        draw.ellipse((cx - r * 1.45, cy - r * 0.85, cx + r * 1.45, cy + r * 0.85), fill=(red, grn, blu))

    gold_bright = (232, 201, 122)
    gold_soft = (186, 156, 88)
    cream = (242, 236, 222)
    rule_col = (145, 118, 62)

    # Subtle cinematic letterbox frame hairlines
    draw.line([(160, 120), (W - 160, 120)], fill=(58, 49, 30), width=1)
    draw.line([(160, H - 120), (W - 160, H - 120)], fill=(58, 49, 30), width=1)

    font_sub = load_font(28, bold=False)
    font_label = load_font(44, bold=True)
    font_title = load_font(74, bold=False)

    # Top book/section eyebrow
    if subtitle:
        sub_text = "  ".join(list(subtitle.upper()))
        bbox = draw.textbbox((0, 0), sub_text, font=font_sub)
        tw = bbox[2] - bbox[0]
        draw.text(((W - tw) // 2, 330), sub_text, fill=gold_soft, font=font_sub)

    # Chapter label (e.g., CHAPTER IX)
    lbl_text = " ".join(list(label.upper())) if len(label) <= 14 else label.upper()
    bbox = draw.textbbox((0, 0), lbl_text, font=font_label)
    tw = bbox[2] - bbox[0]
    draw.text(((W - tw) // 2, 395), lbl_text, fill=gold_bright, font=font_label)

    # Ornamental gold divider with center diamond
    rule_y = 478
    draw.line([(cx - 260, rule_y), (cx - 18, rule_y)], fill=rule_col, width=2)
    draw.line([(cx + 18, rule_y), (cx + 260, rule_y)], fill=rule_col, width=2)
    draw.polygon([(cx, rule_y - 7), (cx + 7, rule_y), (cx, rule_y + 7), (cx - 7, rule_y)], fill=gold_bright)

    # Chapter title (wrapped cleanly to max 2 lines)
    wrapped = textwrap.wrap(title.upper(), width=30)
    if len(wrapped) > 2:
        font_title = load_font(60, bold=False)
        wrapped = textwrap.wrap(title.upper(), width=38)

    y_start = 528 if len(wrapped) == 1 else 512
    line_h = 88 if len(wrapped) <= 2 else 74
    for i, line in enumerate(wrapped):
        bbox = draw.textbbox((0, 0), line, font=font_title)
        tw = bbox[2] - bbox[0]
        draw.text(((W - tw) // 2, y_start + i * line_h), line, fill=cream, font=font_title)

    # Bottom series signature
    sig_font = load_font(22, bold=False)
    sig_text = "THE SILMARILLION ILLUSTRATED  ·  CHRONICLES OF ARDA"
    bbox = draw.textbbox((0, 0), sig_text, font=sig_font)
    tw = bbox[2] - bbox[0]
    draw.text(((W - tw) // 2, H - 170), sig_text, fill=(130, 114, 80), font=sig_font)

    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    img.save(out_png, "PNG")


def render_card_mp4(png_path: str, out_mp4: str, duration: float = 4.0):
    os.makedirs(os.path.dirname(os.path.abspath(out_mp4)), exist_ok=True)
    # Slow subtle 1.00 -> 1.03 zoom + smooth 0.6s fade in/out + warm low orchestral drone chord (D2 + A2 + F#3)
    frames = int(round(duration * 24))
    vf = (
        f"scale=1920:1080,"
        f"zoompan=z='min(zoom+0.00035,1.035)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1920x1080:fps=24,"
        f"fade=t=in:st=0:d=0.6,fade=t=out:st={duration - 0.6:.2f}:d=0.6,format=yuv420p"
    )
    af = (
        f"aevalsrc=0.10*sin(2*PI*73.42*t)+0.07*sin(2*PI*110.0*t)+0.04*sin(2*PI*146.83*t)+0.025*sin(2*PI*220.0*t)"
        f":s=48000:d={duration:.2f},"
        f"lowpass=f=600,afade=t=in:st=0:d=0.8,afade=t=out:st={duration - 0.9:.2f}:d=0.9,volume=0.75"
    )
    cmd = [
        FFMPEG, "-y",
        "-loop", "1", "-i", png_path,
        "-f", "lavfi", "-i", af,
        "-t", f"{duration:.2f}",
        "-vf", vf,
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart",
        out_mp4,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(res.stderr, file=sys.stderr)
        sys.exit(res.returncode)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--label", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--subtitle", default="QUENTA SILMARILLION")
    ap.add_argument("--duration", type=float, default=4.0)
    ap.add_argument("--out-png", required=True)
    ap.add_argument("--out-mp4", required=True)
    args = ap.parse_args()

    render_card_png(args.label, args.title, args.subtitle, args.out_png)
    render_card_mp4(args.out_png, args.out_mp4, args.duration)
    print(f"Rendered canonical chapter card: {args.label} — {args.title} -> {args.out_mp4}")


if __name__ == "__main__":
    main()
