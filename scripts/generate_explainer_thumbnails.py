#!/usr/bin/env python3
"""
Chronicles of Arda — High-CTR YouTube Explainer Thumbnail Studio (1280x720, 2 A/B Variants per Video)
Generates YouTube-optimized high-contrast 1280x720 JPG thumbnails (<2 MB, bottom-right duration badge safe-zone,
bold 2–4 word mobile-readable hooks, cinematic directional vignette, subtle rim-light grade) from our verified
FLUX.1-dev hero plates, and uploads all 6 A/B thumbnails straight to Cloud Studio R2!
"""
import json
import os
import shutil
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

WORKSPACE = Path(__file__).resolve().parent.parent
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
EXPORTS_ROOT = WORKSPACE / "exports/explainers_h3"
THUMB_OUT = EXPORTS_ROOT / "thumbnails"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
UA = "MovieTime-ThumbStudio/2.10.26"

FONT_BOLD_SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_BOLD_SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"


def load_token() -> str:
    tok = (os.environ.get("WORKER_API_TOKEN") or "").strip()
    if tok:
        return tok
    env_p = WORKSPACE / ".env"
    if env_p.exists():
        for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            if ln.strip().startswith("WORKER_API_TOKEN="):
                return ln.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


def upload_r2(local_path: Path, r2_key: str, label: str, token: str) -> bool:
    if not token:
        return False
    encoded = urllib.parse.quote(r2_key, safe="/")
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/upload?key={encoded}&projectId={PROJ_ID}&label={urllib.parse.quote(label)}",
        data=local_path.read_bytes(),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "image/jpeg",
            "User-Agent": UA,
        },
        method="PUT",
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status == 200


def fit_cover(img: Image.Image, w: int = 1280, h: int = 720) -> Image.Image:
    iw, ih = img.size
    scale = max(w / iw, h / ih)
    nw, nh = int(round(iw * scale)), int(round(ih * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - w) // 2
    top = (nh - h) // 2
    return resized.crop((left, top, left + w, top + h))


def add_directional_vignette(img: Image.Image, side: str = "left", strength: float = 0.78) -> Image.Image:
    w, h = img.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = overlay.load()
    for y in range(h):
        # Soft bottom darkening for legibility
        bot_f = max(0.0, (y - h * 0.52) / (h * 0.48))
        for x in range(w):
            if side == "left":
                side_f = max(0.0, 1.0 - x / (w * 0.62))
            else:
                side_f = max(0.0, (x - w * 0.38) / (w * 0.62))
            a = min(1.0, (side_f ** 1.35) * strength + (bot_f ** 1.6) * 0.42)
            px[x, y] = (8, 7, 6, int(a * 255))
    return Image.alpha_composite(img.convert("RGBA"), overlay)


def draw_glow_text(
    canvas: Image.Image,
    pos: tuple[int, int],
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int, int],
    stroke_fill: tuple[int, int, int, int] = (8, 7, 6, 255),
    stroke_w: int = 7,
    glow_color: tuple[int, int, int, int] = (0, 0, 0, 210),
) -> None:
    glow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    x, y = pos
    gd.text((x + 4, y + 6), text, font=font, fill=glow_color, stroke_width=stroke_w + 6, stroke_fill=glow_color)
    glow = glow.filter(ImageFilter.GaussianBlur(radius=9))
    canvas.alpha_composite(glow)
    d = ImageDraw.Draw(canvas)
    d.text((x, y), text, font=font, fill=fill, stroke_width=stroke_w, stroke_fill=stroke_fill)


def make_thumbnail(spec: dict, out_path: Path) -> None:
    src = Path(spec["source"])
    if spec.get("copy_direct"):
        img = fit_cover(Image.open(src).convert("RGB"), 1280, 720)
        img.save(out_path, "JPEG", quality=93, optimize=True)
        return

    base = fit_cover(Image.open(src).convert("RGB"), 1280, 720)
    # Boost cinematic punch & contrast for mobile YouTube feed pop
    base = ImageEnhance.Contrast(base).enhance(1.16)
    base = ImageEnhance.Color(base).enhance(1.14)
    base = ImageEnhance.Sharpness(base).enhance(1.22)

    canvas = add_directional_vignette(base, side=spec.get("side", "left"), strength=float(spec.get("vignette", 0.80)))
    draw = ImageDraw.Draw(canvas)

    badge_font = ImageFont.truetype(FONT_BOLD_SANS, 28)
    line1_font = ImageFont.truetype(FONT_BOLD_SANS, int(spec.get("size1", 96)))
    line2_font = ImageFont.truetype(FONT_BOLD_SANS, int(spec.get("size2", 104)))

    pad_x = 58
    badge_text = spec["badge"].upper()
    bb = draw.textbbox((0, 0), badge_text, font=badge_font)
    bw, bh = bb[2] - bb[0], bb[3] - bb[1]

    # Top-left pill badge (never collides with bottom-right YouTube timestamp!)
    badge_bg = spec.get("badge_bg", (196, 36, 28, 245))
    badge_fg = spec.get("badge_fg", (255, 250, 240, 255))
    badge_y = int(spec.get("badge_y", 56))
    draw.rounded_rectangle(
        [pad_x, badge_y, pad_x + bw + 36, badge_y + bh + 22],
        radius=10,
        fill=badge_bg,
        outline=(245, 212, 130, 180),
        width=2,
    )
    draw.text((pad_x + 18, badge_y + 9), badge_text, font=badge_font, fill=badge_fg)

    # Massive 2-line YouTube high-CTR hook typography (bottom-left quadrant, safe from bottom-right duration pill)
    y1 = int(spec.get("y1", 425))
    y2 = int(spec.get("y2", 535))
    draw_glow_text(
        canvas,
        (pad_x, y1),
        spec["line1"].upper(),
        line1_font,
        fill=spec.get("color1", (252, 248, 238, 255)),
        stroke_w=8,
    )
    draw_glow_text(
        canvas,
        (pad_x, y2),
        spec["line2"].upper(),
        line2_font,
        fill=spec.get("color2", (246, 198, 72, 255)),
        stroke_w=9,
    )

    # Subtle antique-gold top & bottom cinema edge highlight
    draw.rectangle([0, 0, 1280, 4], fill=(226, 190, 120, 160))
    canvas.convert("RGB").save(out_path, "JPEG", quality=93, optimize=True)


SPECS = [
    {
        "slug": "01_morgoth_saurons_master",
        "variant": "A",
        "filename": "01_morgoth_thumb_A_saurons_true_master.jpg",
        "source": str(WORKSPACE / "chronicles-of-arda-web/public/images/essay_morgoth.jpg"),
        "copy_direct": True,
        "label": "Explainer 01 Morgoth — High-CTR Thumbnail A (Iron Crown)",
    },
    {
        "slug": "01_morgoth_saurons_master",
        "variant": "B",
        "filename": "01_morgoth_thumb_B_worse_than_sauron.jpg",
        "source": str(EXPORTS_ROOT / "01_morgoth_saurons_master/beats/b015_flux.png"),
        "badge": "THE FIRST DARK LORD",
        "badge_bg": (198, 38, 28, 245),
        "line1": "WORSE THAN",
        "line2": "SAURON",
        "size1": 88,
        "size2": 116,
        "y1": 420,
        "y2": 518,
        "color2": (255, 196, 56, 255),
        "label": "Explainer 01 Morgoth — High-CTR Thumbnail B (Thangorodrim)",
    },
    {
        "slug": "02_beings_older_than_sauron",
        "variant": "A",
        "filename": "02_beings_thumb_A_7_beings_older.jpg",
        "source": str(EXPORTS_ROOT / "02_beings_older_than_sauron/beats/b015_flux.png"),
        "badge": "FIRST AGE LORE · 22 MIN",
        "badge_bg": (196, 36, 28, 245),
        "line1": "7 BEINGS OLDER",
        "line2": "THAN SAURON",
        "size1": 84,
        "size2": 100,
        "y1": 438,
        "y2": 536,
        "color2": (255, 204, 68, 255),
        "vignette": 0.72,
        "label": "Explainer 02 7 Beings — High-CTR Thumbnail A (Ancient Silhouettes)",
    },
    {
        "slug": "02_beings_older_than_sauron",
        "variant": "B",
        "filename": "02_beings_thumb_B_even_sauron_feared.jpg",
        "source": str(EXPORTS_ROOT / "02_beings_older_than_sauron/beats/b001_flux.png"),
        "badge": "7 ANCIENT POWERS",
        "badge_bg": (180, 120, 24, 245),
        "badge_fg": (14, 10, 6, 255),
        "line1": "EVEN SAURON",
        "line2": "FEARED THEM",
        "size1": 88,
        "size2": 98,
        "y1": 438,
        "y2": 538,
        "color2": (255, 210, 82, 255),
        "vignette": 0.76,
        "label": "Explainer 02 7 Beings — High-CTR Thumbnail B (Blood Eclipse)",
    },
    {
        "slug": "03_untold_life_of_galadriel",
        "variant": "A",
        "filename": "03_galadriel_thumb_A_why_sauron_feared.jpg",
        "source": str(EXPORTS_ROOT / "03_untold_life_of_galadriel/beats/b005_flux.png"),
        "badge": "8,000 YEARS OF GALADRIEL",
        "badge_bg": (214, 168, 72, 245),
        "badge_fg": (12, 10, 8, 255),
        "line1": "WHY SAURON",
        "line2": "FEARED HER",
        "size1": 86,
        "size2": 100,
        "y1": 432,
        "y2": 532,
        "color2": (255, 214, 96, 255),
        "vignette": 0.82,
        "label": "Explainer 03 Galadriel — High-CTR Thumbnail A (Golden Profile)",
    },
    {
        "slug": "03_untold_life_of_galadriel",
        "variant": "B",
        "filename": "03_galadriel_thumb_B_older_than_sun.jpg",
        "source": str(EXPORTS_ROOT / "03_untold_life_of_galadriel/beats/b001_flux.png"),
        "badge": "THE UNTOLD GALADRIEL",
        "badge_bg": (214, 168, 72, 245),
        "badge_fg": (12, 10, 8, 255),
        "line1": "OLDER THAN",
        "line2": "THE SUN",
        "size1": 86,
        "size2": 112,
        "y1": 424,
        "y2": 524,
        "color2": (255, 216, 100, 255),
        "vignette": 0.80,
        "label": "Explainer 03 Galadriel — High-CTR Thumbnail B (Valinor Spire)",
    },
]


def main():
    THUMB_OUT.mkdir(parents=True, exist_ok=True)
    token = load_token()
    results = []
    for sp in SPECS:
        out_p = THUMB_OUT / sp["filename"]
        make_thumbnail(sp, out_p)
        size_kb = round(out_p.stat().st_size / 1024, 1)
        r2_key = f"projects/{PROJ_ID}/youtube_release/explainers/thumbnails/{sp['filename']}"
        uploaded = False
        try:
            uploaded = upload_r2(out_p, r2_key, sp["label"], token)
        except Exception as e:
            print(f"[R2 WARN] {sp['filename']}: {e}", flush=True)
        results.append({
            "slug": sp["slug"],
            "variant": sp["variant"],
            "file": str(out_p),
            "sizeKb": size_kb,
            "r2Key": r2_key,
            "uploaded": uploaded,
        })
        print(f"[OK] {sp['filename']} ({size_kb} KB) -> R2={uploaded}", flush=True)

    (THUMB_OUT / "manifest.json").write_text(json.dumps({"ok": True, "thumbnails": results}, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
