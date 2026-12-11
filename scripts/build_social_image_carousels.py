#!/usr/bin/env python3
"""
MovieTime Studio — Cinematic Social Image Carousel Generator (Zero GPU!)
Generates museum-grade 1080x1350 (4:5 portrait — highest organic reach on Instagram, Facebook,
Pinterest, X 4-photo grids, Bluesky galleries & Reddit galleries) illustrated lore & giveaway cards.
"""
import textwrap
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont, ImageOps

ROOT = Path("/Users/te451223/Downloads/movie time")
PLATES = ROOT / "chronicles-of-arda-web/public/images/plates"
IMGS = ROOT / "chronicles-of-arda-web/public/images"
OUT_DIR = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release/syndication_pack/image_carousels/pack1_first_age_giveaway"


def load_font(size: int, serif: bool = True, bold: bool = True) -> ImageFont.FreeTypeFont:
    candidates = (
        [
            "/System/Library/Fonts/Supplemental/Georgia Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Georgia.ttf",
            "/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf",
            "/System/Library/Fonts/Supplemental/Palatino.ttc",
        ]
        if serif
        else [
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/System/Library/Fonts/Helvetica.ttc",
        ]
    )
    for p in candidates:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


def render_slide(bg_path: Path, out_path: Path, eyebrow: str, headline: str, body: str, footer_cta: str, slide_idx: int, total_slides: int):
    W, H = 1080, 1350
    im = Image.open(bg_path).convert("RGB")
    im = ImageOps.fit(im, (W, H), method=Image.Resampling.LANCZOS, centering=(0.5, 0.35))
    im = ImageEnhance.Contrast(im).enhance(1.08)
    im = ImageEnhance.Color(im).enhance(1.06)

    # Rich cinematic vignette + lower/upper readability gradients
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for y in range(H):
        if y < 220:
            a = int(175 * (1 - y / 220.0))
            od.line([(0, y), (W, y)], fill=(8, 7, 6, a))
        elif y > 540:
            t = min(1.0, (y - 540) / 560.0)
            a = int(238 * (t ** 1.15))
            od.line([(0, y), (W, y)], fill=(8, 7, 6, a))

    # Brushed gold museum double border frame
    gold = (226, 190, 120, 210)
    gold_soft = (200, 161, 90, 110)
    od.rectangle([34, 34, W - 34, H - 34], outline=gold, width=3)
    od.rectangle([48, 48, W - 48, H - 48], outline=gold_soft, width=1)

    comp = Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB")
    draw = ImageDraw.Draw(comp)

    f_brand = load_font(24, serif=True, bold=True)
    f_eyebrow = load_font(24, serif=False, bold=True)
    f_head = load_font(62, serif=True, bold=True)
    f_body = load_font(31, serif=False, bold=False)
    f_cta = load_font(27, serif=False, bold=True)
    f_num = load_font(22, serif=False, bold=True)

    # Top brand header + slide indicator
    draw.text((74, 72), "CHRONICLES OF ARDA", font=f_brand, fill=(231, 202, 136))
    slide_lbl = f"{slide_idx} / {total_slides}"
    draw.text((W - 155, 72), slide_lbl, font=f_num, fill=(226, 190, 120))

    # Content block anchored cleanly in lower half
    y_cur = 740
    draw.text((74, y_cur), eyebrow.upper(), font=f_eyebrow, fill=(231, 202, 136))
    y_cur += 44

    for line in textwrap.wrap(headline, width=24):
        draw.text((74, y_cur), line, font=f_head, fill=(248, 243, 232))
        y_cur += 72

    y_cur += 14
    draw.line([(74, y_cur), (310, y_cur)], fill=(200, 161, 90), width=3)
    y_cur += 24

    for para in body.split("\n"):
        for line in textwrap.wrap(para, width=48):
            draw.text((74, y_cur), line, font=f_body, fill=(218, 210, 196))
            y_cur += 40
        y_cur += 8

    # Bottom Gold CTA Pill
    pill_y = H - 142
    draw.rounded_rectangle([72, pill_y, W - 72, pill_y + 72], radius=12, fill=(200, 161, 90))
    draw.text((100, pill_y + 20), footer_cta, font=f_cta, fill=(10, 9, 8))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    comp.save(out_path, "JPEG", quality=93, optimize=True)
    print(f"  [Carousel] {out_path.name} ({W}x{H})", flush=True)


def main():
    slides = [
        (
            PLATES / "iron_crown.jpg",
            OUT_DIR / "slide_01_before_sauron_melkor.jpg",
            "THE FORBIDDEN FIRST AGE · PART 1",
            "BEFORE SAURON... THERE WAS MELKOR",
            "Most Lord of the Rings fans never hear who trained Sauron — the fallen Vala who shattered Middle-earth before the Sun even existed.",
            "SWIPE FOR THE TRUTH  →  @ChroniclesOfArdaTV",
        ),
        (
            PLATES / "angband.jpg",
            OUT_DIR / "slide_02_sauron_was_lieutenant.jpg",
            "THE FIRST DARK LORD",
            "SAURON WAS ONLY HIS LIEUTENANT",
            "Melkor toppled the Two Lamps, poisoned the Two Trees of Valinor, and commanded armies of Balrogs and winged dragons from Angband.",
            "SWIPE: SILMARILS vs ONE RING  →",
        ),
        (
            PLATES / "silmarils.jpg",
            OUT_DIR / "slide_03_silmarils_vs_one_ring.jpg",
            "GREATEST ARTIFACTS IN TOLKIEN",
            "THE SILMARILS > THE ONE RING",
            "Forged by Fëanor from the living light of Valinor itself — jewels so radiant even Morgoth risked an entire war to wear them on his Iron Crown.",
            "SWIPE TO WIN OUR $500+ TOLKIEN VAULT  →",
        ),
        (
            IMGS / "merch_hoodie.jpg",
            OUT_DIR / "slide_04_monthly_giveaway_cta.jpg",
            "MONTHLY $500+ COLLECTOR GIVEAWAY",
            "WIN THE TOLKIEN COLLECTOR VAULT",
            "• Follow + Comment 'ARDA' here (+3 Tickets)\n• Subscribe on YouTube @ChroniclesOfArdaTV (+5)\n• Store Orders unlock +25 to +100 Bonus Tickets!",
            "FREE ART BOOK + ENTRY: chroniclesofarda.com/giveaway",
        ),
    ]
    for i, (bg, out, eye, head, body, cta) in enumerate(slides, 1):
        render_slide(bg, out, eye, head, body, cta, i, len(slides))
    print(f"CAROUSEL_READY: {OUT_DIR}")


if __name__ == "__main__":
    main()
