#!/usr/bin/env python3
"""
MovieTime Studio — Main Story Episode Promo Poster Builder (Parts 1A through 3C)
Renders museum-grade 1080x1350 illustrated episode posters with direct YouTube watch CTAs.
"""
import textwrap
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont, ImageOps

ROOT = Path("/Users/te451223/Downloads/movie time")
PLATES = ROOT / "chronicles-of-arda-web/public/images/plates"
OUT_DIR = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release/syndication_pack/episode_posters"

EPISODES = [
    {
        "slug": "part1a",
        "file": "ep_01_part1a.jpg",
        "part": "PART 1A",
        "duration": "46:38",
        "youtubeId": "tN6g2emuL1U",
        "title": "Ainulindalë & Valaquenta",
        "subtitle": "The Music of the Ainur & The Lords of the Valar",
        "summary": "Before Sauron or the One Ring, Eru Ilúvatar sang the universe into existence — until Melkor wove the First Discord into the Great Music.",
        "plate": "timeless_halls.jpg",
        "debate": 'Have you ever read Ainulindalë? Comment "MELKOR" or "MANWË" below!',
    },
    {
        "slug": "part1b",
        "file": "ep_02_part1b.jpg",
        "part": "PART 1B",
        "duration": "37:38",
        "youtubeId": "H4-16R375VQ",
        "title": "Of the Beginning of Days",
        "subtitle": "The Two Lamps, Two Trees of Valinor & The Dwarves",
        "summary": "From the shattering of Illuin & Ormal to the golden light of Telperion and Laurelin, Aulë's secret Dwarves, and Yavanna's Ents.",
        "plate": "valinor.jpg",
        "debate": 'Telperion (Silver) or Laurelin (Gold) — which Tree of Valinor would you stand beneath?',
    },
    {
        "slug": "part2a",
        "file": "ep_03_part2a.jpg",
        "part": "PART 2A",
        "duration": "47:38",
        "youtubeId": "-5O4ggfSyQU",
        "title": "The Awakening of the Elves",
        "subtitle": "Cuiviénen, The Chaining of Melkor, Thingol & Eldamar",
        "summary": "The Firstborn open their eyes beneath the starlight of Cuiviénen, the Valar storm Utumno to chain Melkor, and the Eldar sail to Tirion.",
        "plate": "tirion.jpg",
        "debate": 'Noldor, Vanyar, or Teleri — which Elven kindred would you join?',
    },
    {
        "slug": "part2b",
        "file": "ep_04_part2b.jpg",
        "part": "PART 2B",
        "duration": "42:54",
        "youtubeId": "NFRji8Hzvq4",
        "title": "Fëanor, The Silmarils & The Darkening",
        "subtitle": "The Three Jewels, Ungoliant & The Death of the Two Trees",
        "summary": "Melkor walks free in Valinor, Fëanor forges the three imperishable Silmarils, and Ungoliant devours the living light of the world.",
        "plate": "silmarils.jpg",
        "debate": 'Comment "SILMARILS" or "ONE RING" — which was the greater creation in Tolkien?',
    },
    {
        "slug": "part3a",
        "file": "ep_05_part3a.jpg",
        "part": "PART 3A",
        "duration": "42:18",
        "youtubeId": "J90DeyDUs5Q",
        "title": "The Flight of the Noldor",
        "subtitle": "The Oath of Fëanor, Alqualondë & Crossing the Helcaraxë",
        "summary": "Fëanor swears his unbreakable Oath, blood stains the swan-ships of Alqualondë, Mandos pronounces his Doom, and Fingolfin crosses the Grinding Ice.",
        "plate": "helcaraxe.jpg",
        "debate": 'Comment "FËANOR" or "FINGOLFIN" — whose side were you on at the Helcaraxë?',
    },
    {
        "slug": "part3b",
        "file": "ep_06_part3b.jpg",
        "part": "PART 3B",
        "duration": "44:02",
        "youtubeId": "QU69sfNdflQ",
        "title": "The Sindar, Sun, Moon & Awakening of Men",
        "subtitle": "Doriath, The Last Fruit of Laurelin & The First Sunrise",
        "summary": "King Thingol and Melian raise the Girdle of Doriath while Yavanna lifts the Sun and Moon into the sky — awakening mortal Men in the East.",
        "plate": "doriath.jpg",
        "debate": 'Would you live inside Melian\'s hidden realm of Doriath or sail with the Sun & Moon?',
    },
    {
        "slug": "part3c",
        "file": "ep_07_part3c.jpg",
        "part": "PART 3C",
        "duration": "37:44",
        "youtubeId": "ofrKNpKxs6M",
        "title": "The Return of the Noldor to Beleriand",
        "subtitle": "Fëanor's Fall, Maedhros on Thangorodrim & The Siege of Angband",
        "summary": "Balrogs ambush Fëanor before Angband's gates, Fingon rescues Maedhros from Thangorodrim, and the Exiles forge the Great Kingdoms of Beleriand.",
        "plate": "angband.jpg",
        "debate": 'Part IV (The Fall of Fingolfin) is rendering NOW! Comment "READY" if you\'re caught up through Part 3C!',
    },
]


def load_font(size: int, serif: bool = True, bold: bool = True):
    paths = (
        [
            "/System/Library/Fonts/Supplemental/Georgia Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Georgia.ttf",
            "/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf",
        ]
        if serif
        else [
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/System/Library/Fonts/Helvetica.ttc",
        ]
    )
    for p in paths:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def render_poster(ep: dict):
    W, H = 1080, 1350
    bg = PLATES / ep["plate"]
    im = Image.open(bg).convert("RGB")
    im = ImageOps.fit(im, (W, H), method=Image.Resampling.LANCZOS, centering=(0.5, 0.35))
    im = ImageEnhance.Contrast(im).enhance(1.07)
    im = ImageEnhance.Color(im).enhance(1.06)

    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for y in range(H):
        if y < 230:
            od.line([(0, y), (W, y)], fill=(8, 7, 6, int(180 * (1 - y / 230.0))))
        elif y > 520:
            t = min(1.0, (y - 520) / 560.0)
            od.line([(0, y), (W, y)], fill=(8, 7, 6, int(242 * (t ** 1.12))))

    od.rectangle([34, 34, W - 34, H - 34], outline=(226, 190, 120, 215), width=3)
    od.rectangle([48, 48, W - 48, H - 48], outline=(200, 161, 90, 110), width=1)

    comp = Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB")
    draw = ImageDraw.Draw(comp)

    f_top = load_font(23, serif=True, bold=True)
    f_badge = load_font(24, serif=False, bold=True)
    f_title = load_font(58, serif=True, bold=True)
    f_sub = load_font(28, serif=True, bold=False)
    f_body = load_font(29, serif=False, bold=False)
    f_cta = load_font(26, serif=False, bold=True)

    draw.text((74, 72), "THE SILMARILLION ILLUSTRATED", font=f_top, fill=(231, 202, 136))
    draw.text((W - 250, 72), f"{ep['part']}  ·  {ep['duration']}", font=f_badge, fill=(248, 243, 232))

    # Episode Pill
    draw.rounded_rectangle([74, 690, 560, 738], radius=8, fill=(200, 161, 90))
    draw.text((92, 702), f"FULL ANIMATED EPISODE  ·  {ep['part']}  ·  15 LANGS", font=load_font(20, serif=False, bold=True), fill=(10, 9, 8))

    y = 760
    for line in textwrap.wrap(ep["title"], width=26):
        draw.text((74, y), line, font=f_title, fill=(248, 243, 232))
        y += 66
    y += 4
    for line in textwrap.wrap(ep["subtitle"], width=48):
        draw.text((74, y), line, font=f_sub, fill=(231, 202, 136))
        y += 36
    y += 14
    draw.line([(74, y), (310, y)], fill=(200, 161, 90), width=2)
    y += 20
    for line in textwrap.wrap(ep["summary"], width=52):
        draw.text((74, y), line, font=f_body, fill=(214, 206, 192))
        y += 38

    pill_y = H - 142
    draw.rounded_rectangle([72, pill_y, W - 72, pill_y + 72], radius=12, fill=(200, 161, 90))
    draw.text((98, pill_y + 20), f"WATCH FULL {ep['part']} ON YOUTUBE: chroniclesofarda.com/go/yt/{ep['slug']}", font=load_font(22, serif=False, bold=True), fill=(10, 9, 8))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / ep["file"]
    comp.save(out, "JPEG", quality=92, optimize=True)
    print(f"  [Poster] {out.name} ({ep['part']} -> youtu.be/{ep['youtubeId']})", flush=True)


def main():
    for ep in EPISODES:
        render_poster(ep)
    print(f"POSTERS_READY: {OUT_DIR}")


if __name__ == "__main__":
    main()
