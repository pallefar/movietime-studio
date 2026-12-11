#!/usr/bin/env python3
"""
Chronicles of Arda — Multi-Platform Syndication Engine & Live Cloudflare R2 Podcast Publisher (Zero GPU!)
Turns every rendered film & viral Short into 9 distribution surfaces with $0 recurring hosting cost:
  1. Spotify / Apple / Amazon / Pocket Casts Podcasts via live Cloudflare R2 RSS:
     https://studio.chroniclesofarda.com/podcast/feed.xml  ($0 egress!)
  2. TikTok (EN / ES / PT-BR 9:16 viral cuts + hooks + hashtags)
  3. Instagram Reels (EN / ES / PT-BR + Giveaway & Art Book CTA)
  4. Facebook Reels (Fantasy community engagement captions)
  5. X / Twitter (High-CTR Tolkien lore threads + media hooks)
  6. Pinterest (Museum-grade First Age oil art pins -> chroniclesofarda.com & shop.chroniclesofarda.com)
  7. Optional Postiz / Buffer / Make.com Webhook Auto-Publisher (set SYNDICATION_WEBHOOK_URL)

All live states & direct links sync directly to https://studio.chroniclesofarda.com (Podcast & 9-Platform tab).
"""
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = Path("/Users/te451223/Downloads/movie time")
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
REL = ROOT / "data/projects" / PROJ_ID / "youtube_release"
POD_DIR = REL / "podcast_feed"
SYND_DIR = REL / "syndication_pack"
PLATES_DIR = ROOT / "chronicles-of-arda-web/public/images/plates"
GLOBAL_SHORTS = REL / "global_shorts_kit"
EXPLAINERS = REL / "explainers"

FFMPEG = str(ROOT / "node_modules/ffmpeg-static/ffmpeg")
if not os.path.exists(FFMPEG):
    FFMPEG = "ffmpeg"
FFPROBE = str(ROOT / "node_modules/ffprobe-static/bin/darwin/arm64/ffprobe")
if not os.path.exists(FFPROBE):
    FFPROBE = "ffprobe"

CLOUD_URL = os.environ.get("MOVIETIME_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
UA = "MovieTime-Studio-Syndicator/1.0"
CRED_CANDIDATES = [
    Path("/Users/te451223/.gemini/antigravity/brain/2b860132-05c0-44b2-9b19-49bc5c07a39c/scratch/studio_cloud_credentials.txt"),
    ROOT / ".studio_cloud_credentials.txt",
]


def load_worker_token() -> str:
    tok = os.environ.get("MOVIETIME_WORKER_TOKEN", "").strip()
    if tok:
        return tok
    for p in CRED_CANDIDATES:
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                if line.startswith("WORKER_API_TOKEN="):
                    return line.split("=", 1)[1].strip()
    raise RuntimeError("Missing WORKER_API_TOKEN (set MOVIETIME_WORKER_TOKEN env var).")


def probe_dur(path: Path) -> float:
    out = subprocess.check_output(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    ).strip()
    return float(out)


def load_font(size: int, style: str = "bold") -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    paths = {
        "bold": "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
        "italic": "/System/Library/Fonts/Supplemental/Georgia Italic.ttf",
        "regular": "/System/Library/Fonts/Supplemental/Georgia.ttf",
    }
    p = paths.get(style, paths["bold"])
    return ImageFont.truetype(p, size) if os.path.exists(p) else ImageFont.load_default()


def build_podcast_cover(out_jpg: Path) -> Path:
    """Create a centered, museum-grade 1600x1600 Apple/Spotify Podcasts cover using the Two Trees Valinor oil plate."""
    POD_DIR.mkdir(parents=True, exist_ok=True)
    src = PLATES_DIR / "valinor.jpg"
    sz = 1600
    if src.exists():
        im = Image.open(src).convert("RGB")
        # Center-crop square
        w, h = im.size
        side = min(w, h)
        left = (w - side) // 2
        top = (h - side) // 2
        im = im.crop((left, top, left + side, top + side)).resize((sz, sz), Image.Resampling.LANCZOS)
        im = ImageEnhance.Contrast(im).enhance(1.12)
    else:
        im = Image.new("RGB", (sz, sz), (14, 12, 10))

    im = im.convert("RGBA")
    # Smooth obsidian vignette at top & bottom for high-contrast legible title at 100px thumbnail size
    grad = Image.new("RGBA", (sz, sz), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for y in range(sz):
        if y < 380:
            a = int(205 * (1.0 - y / 380.0) ** 1.35)
            gd.line([(0, y), (sz, y)], fill=(9, 8, 6, a))
        elif y > 960:
            t = (y - 960) / (sz - 960)
            a = int(242 * (t ** 1.15))
            gd.line([(0, y), (sz, y)], fill=(9, 8, 6, a))
    im = Image.alpha_composite(im, grad)

    d = ImageDraw.Draw(im)
    gold = (212, 173, 98, 255)
    gold_hi = (242, 214, 146, 255)
    parchment = (244, 236, 222, 255)

    # Double filigree museum frame
    d.rectangle([42, 42, sz - 42, sz - 42], outline=gold, width=4)
    d.rectangle([58, 58, sz - 58, sz - 58], outline=(212, 173, 98, 125), width=2)

    # Top Eyebrow
    f_eyebrow = load_font(36, "bold")
    eye = "J.R.R. TOLKIEN'S LEGENDARIUM · AUDIO CHRONICLE"
    eb = d.textbbox((0, 0), eye, font=f_eyebrow)
    d.text(((sz - (eb[2] - eb[0])) // 2, 105), eye, fill=gold_hi, font=f_eyebrow)

    # Main Title (centered, bold, unmistakable even on tiny mobile podcast apps!)
    f_title = load_font(128, "bold")
    t1 = "CHRONICLES"
    t2 = "OF ARDA"
    b1 = d.textbbox((0, 0), t1, font=f_title)
    b2 = d.textbbox((0, 0), t2, font=f_title)
    # Soft drop shadow
    d.text(((sz - (b1[2] - b1[0])) // 2 + 4, 1074), t1, fill=(0, 0, 0, 220), font=f_title)
    d.text(((sz - (b1[2] - b1[0])) // 2, 1070), t1, fill=gold_hi, font=f_title)
    d.text(((sz - (b2[2] - b2[0])) // 2 + 4, 1204), t2, fill=(0, 0, 0, 220), font=f_title)
    d.text(((sz - (b2[2] - b2[0])) // 2, 1200), t2, fill=parchment, font=f_title)

    # Gold divider & subtitle
    d.line([(360, 1368), (sz - 360, 1368)], fill=gold, width=3)
    f_sub = load_font(40, "italic")
    sub = "The Silmarillion · First Age Lore · Original Orchestral Score"
    sb = d.textbbox((0, 0), sub, font=f_sub)
    d.text(((sz - (sb[2] - sb[0])) // 2, 1402), sub, fill=gold_hi, font=f_sub)

    f_url = load_font(30, "bold")
    u = "CHRONICLESOFARDA.COM"
    ub = d.textbbox((0, 0), u, font=f_url)
    d.text(((sz - (ub[2] - ub[0])) // 2, 1482), u, fill=(210, 198, 178, 230), font=f_url)

    im.convert("RGB").save(out_jpg, "JPEG", quality=92, optimize=True)
    return out_jpg


def extract_podcast_mp3(src_mp4: Path, out_mp3: Path) -> Path:
    """Extract crisp -14 LUFS 128kbps stereo MP3 (<90 MB even for 70-min films) using pure CPU."""
    if out_mp3.exists() and out_mp3.stat().st_size > 200_000:
        return out_mp3
    print(f"  [Audio] Extracting -14 LUFS podcast MP3: {out_mp3.name} ...", flush=True)
    subprocess.run(
        [
            "nice", "-n", "10",
            FFMPEG, "-y", "-v", "error",
            "-i", str(src_mp4),
            "-vn",
            "-af", "loudnorm=I=-14:TP=-1.0:LRA=11",
            "-c:a", "libmp3lame",
            "-b:a", "128k",
            "-ar", "44100",
            "-ac", "2",
            str(out_mp3),
        ],
        check=True,
    )
    return out_mp3


def upload_to_r2(local_path: Path, r2_key: str, content_type: str, token: str, title: str):
    size = local_path.stat().st_size
    if size > 96 * 1024 * 1024:
        raise ValueError(f"{local_path.name} is {size/1e6:.1f} MB (>96MB Cloudflare single-PUT cap)")
    qs = urllib.parse.urlencode({"key": r2_key, "title": title})
    url = f"{CLOUD_URL}/api/r2/upload?{qs}"
    data = local_path.read_bytes()
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": content_type,
            "User-Agent": UA,
        },
        method="PUT",
    )
    with urllib.request.urlopen(req, timeout=240) as resp:
        return json.loads(resp.read().decode("utf-8"))


def cloud_post(path: str, payload: dict, token: str) -> dict:
    req = urllib.request.Request(
        f"{CLOUD_URL}{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": UA,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


PODCAST_CATALOG = [
    {
        "ep": 1,
        "slug": "ep01_part1a_ainulindale_valaquenta",
        "title": "Ep. 1 — The Music of the Ainur & The Valar (The Silmarillion Part 1A)",
        "src_mp4": REL / "part1a_ainulindale_valaquenta/The_Silmarillion_Part_1A_Ainulindale_and_Valaquenta_1080p.mp4",
        "mp3": POD_DIR / "ep01_part1a_ainulindale_valaquenta.mp3",
        "youtubeUrl": "https://youtu.be/tN6g2emuL1U",
        "description": "Before the Sun, Moon, or Middle-earth existed, Eru Ilúvatar sang the universe into being — until Melkor wove discord into the Music of Creation. Full cinematic audio chronicle with original Valinor orchestral score.",
    },
    {
        "ep": 2,
        "slug": "ep02_part1b_beginning_of_days",
        "title": "Ep. 2 — The Two Lamps, The Two Trees & The Creation of the Dwarves (Part 1B)",
        "src_mp4": REL / "part1b_beginning_of_days/The_Silmarillion_Part_1B_Of_the_Beginning_of_Days_1080p.mp4",
        "mp3": POD_DIR / "ep02_part1b_beginning_of_days.mp3",
        "youtubeUrl": "https://youtu.be/H4-16R375VQ",
        "description": "Melkor shatters the Two Lamps of Middle-earth, Yavanna sings the golden and silver Two Trees of Valinor into bloom, and Aulë secretly carves the Seven Fathers of the Dwarves beneath the mountains.",
    },
    {
        "ep": 3,
        "slug": "ep03_part2a_awakening_of_the_elves",
        "title": "Ep. 3 — The Awakening of the Elves & The Chaining of Melkor (Part 2A)",
        "src_mp4": REL / "part2a_awakening_of_the_elves/The_Silmarillion_Part_2A_Awakening_of_the_Elves_1080p.mp4",
        "mp3": POD_DIR / "ep03_part2a_awakening_of_the_elves.mp3",
        "youtubeUrl": "https://youtu.be/S6q94Q2rZ2s",
        "description": "Beneath the starlit waters of Cuiviénen, the Firstborn Children of Ilúvatar awaken — triggering the War of the Powers, the chaining of Melkor in Utumno, and the Great Journey west toward Valinor.",
    },
    {
        "ep": 4,
        "slug": "ep04_part2b_feanor_and_the_silmarils",
        "title": "Ep. 4 — Fëanor, The Silmarils & The Darkening of Valinor (Part 2B)",
        "src_mp4": REL / "part2b_feanor_and_the_silmarils/The_Silmarillion_Part_2B_Feanor_and_the_Silmarils_1080p.mp4",
        "mp3": POD_DIR / "ep04_part2b_feanor_and_the_silmarils.mp3",
        "youtubeUrl": "https://youtu.be/NFRji8Hzvq4",
        "description": "Fëanor captures the unstained light of the Two Trees inside three sacred jewels greater than the One Ring — before Morgoth and the primordial void-spider Ungoliant extinguish Valinor in endless night.",
    },
    {
        "ep": 5,
        "slug": "ep05_part3a_flight_of_the_noldor",
        "title": "Ep. 5 — The Oath of Fëanor, The First Kinslaying & The Helcaraxë (Part 3A)",
        "src_mp4": REL / "part3a_flight_of_the_noldor/The_Silmarillion_Part_3A_Flight_of_the_Noldor_1080p.mp4",
        "mp3": POD_DIR / "ep05_part3a_flight_of_the_noldor.mp3",
        "youtubeUrl": "https://youtu.be/J90DeyDUs5Q",
        "description": "Fëanor swears a terrible Oath in the name of Ilúvatar, leads the First Kinslaying at Alqualondë, burns the swan-ships at Losgar, and leaves Fingolfin and Galadriel to cross the screaming sea-ice of the Helcaraxë.",
    },
    {
        "ep": 6,
        "slug": "ep06_part3b_sindar_sun_moon_men",
        "title": "Ep. 6 — The Girdle of Melian, Birth of the Sun & Moon, and Awakening of Men (Part 3B)",
        "src_mp4": REL / "part3b_sindar_sun_moon_men/The_Silmarillion_Part_3B_Sun_Moon_and_Men_1080p.mp4",
        "mp3": POD_DIR / "ep06_part3b_sindar_sun_moon_men.mp3",
        "youtubeUrl": "https://youtu.be/T0e-s4cX5u8",
        "description": "From the last surviving silver flower and golden fruit of the Two Trees, the Valar forge the Moon and Sun — heralding the first sunrise of Middle-earth and the awakening of mortal Men in Hildórien.",
    },
    {
        "ep": 7,
        "slug": "ep07_part3c_return_of_the_noldor",
        "title": "Ep. 7 — Fëanor vs. The Balrogs & The Siege of Angband (Part 3C)",
        "src_mp4": REL / "part3c_return_of_the_noldor/The_Silmarillion_Part_3C_Return_of_the_Noldor_1080p.mp4",
        "mp3": POD_DIR / "ep07_part3c_return_of_the_noldor.mp3",
        "youtubeUrl": "https://youtu.be/ofrKNpKxs6M",
        "description": "Fëanor fights Gothmog and the Balrogs beneath the smoking peaks of Thangorodrim, Fingon dares the cliffs of Angband to rescue Maedhros, and the four-hundred-year Siege of Angband begins.",
    },
    {
        "ep": 8,
        "slug": "ep08_gandalf_one_ring_letter_246",
        "title": "Ep. 8 — What If Gandalf Claimed the One Ring? (Tolkien's Terrifying Letter #246)",
        "src_mp4": EXPLAINERS / "bridge4_gandalf_one_ring.mp4",
        "mp3": POD_DIR / "ep08_gandalf_one_ring_letter_246.mp3",
        "youtubeUrl": "https://youtu.be/YGY_2sVEaoU",
        "description": "In Letter #246, J.R.R. Tolkien revealed that Ring-Lord Gandalf would have been far worse than Sauron — a righteous tyrant who would have made good itself seem detestable.",
    },
    {
        "ep": 9,
        "slug": "ep09_galadriel_complete_history",
        "title": "Ep. 9 — The Complete 8,300-Year History of Galadriel: Valinor to Lothlórien",
        "src_mp4": EXPLAINERS / "doc1_galadriel_complete_history.mp4",
        "mp3": POD_DIR / "ep09_galadriel_complete_history.mp3",
        "youtubeUrl": "https://youtu.be/AWxWq-Bu0I4",
        "description": "From walking beneath the Two Trees and refusing Fëanor three times to studying under Melian the Maia and passing the final Ring test — Galadriel's complete untold chronicle.",
    },
    {
        "ep": 10,
        "slug": "ep10_tom_bombadil_tolkien_letters",
        "title": "Ep. 10 — Who Is Tom Bombadil Really? Every Clue in Tolkien's Letters",
        "src_mp4": EXPLAINERS / "bridge5_tom_bombadil.mp4",
        "mp3": POD_DIR / "ep10_tom_bombadil_tolkien_letters.mp3",
        "youtubeUrl": "https://chroniclesofarda.com",
        "description": "Gandalf trembles before the One Ring and Galadriel fears it — yet Tom Bombadil laughs and makes it vanish. We dissect Tolkien's Letters #144 and #153 to uncover Arda's deepest enigma.",
    },
    {
        "ep": 11,
        "slug": "ep11_the_new_shadow_dark_sequel",
        "title": "Ep. 11 — The New Shadow: The Dark Sequel to Lord of the Rings Tolkien Abandoned",
        "src_mp4": EXPLAINERS / "bridge6_new_shadow_sequel.mp4",
        "mp3": POD_DIR / "ep11_the_new_shadow_dark_sequel.mp3",
        "youtubeUrl": "https://chroniclesofarda.com",
        "description": "105 years after Sauron's fall, Tolkien began a chilling Fourth Age sequel filled with Gondor youth cults and a conspiracy called the Dark Tree — then stopped after 13 pages forever.",
    },
]


def build_syndication_items() -> list[dict]:
    items: list[dict] = []

    # 1. Cross-platform Short-Form (TikTok, Instagram Reels, Facebook Reels) across EN, ES, PT-BR
    gmanifest = GLOBAL_SHORTS / "GLOBAL_SHORTS_POSTING_MANIFEST.json"
    short_entries = json.loads(gmanifest.read_text(encoding="utf-8")) if gmanifest.exists() else []
    for s in short_entries:
        lang = s.get("lang", "en")
        slug = s.get("slug", "")
        title = s.get("title", slug)
        if lang == "es":
            cta = "📖 Libro de Arte GRATIS (17 págs) + Academia Élfica en chroniclesofarda.com/giveaway"
            tags = "#Tolkien #ElSeñorDeLosAnillos #ElSilmarillion #LoreTolkien #Fantasia"
        elif lang == "pt":
            cta = "📖 Livro de Arte GRÁTIS (17 págs) + Academia Élfica em chroniclesofarda.com/giveaway"
            tags = "#Tolkien #OSenhorDosAneis #OSilmarillion #LoreTolkien #Fantasia"
        else:
            cta = "🎁 FREE 17-Page Art Book & 1K Merch Giveaway: chroniclesofarda.com/giveaway | 🗣️ Learn Elvish Free: chroniclesofarda.com/languages"
            tags = "#LordOfTheRings #TheSilmarillion #TolkienLore #LOTR #FantasyLore #MiddleEarth"

        rel_r2 = f"release/global_shorts_kit/{lang}/{slug}.mp4"
        for plat in ("TikTok", "Instagram Reels", "Facebook Reels"):
            items.append({
                "platform": plat,
                "lang": lang,
                "title": f"[{lang.upper()}] {title}",
                "caption": f"{title}\n\n{cta}",
                "hashtags": tags,
                "r2Key": rel_r2,
                "status": "ready",
            })

    # 2. X / Twitter Viral Lore Threads (driving clicks to YouTube + chroniclesofarda.com)
    x_threads = [
        {
            "title": "Thread: Why Tolkien Said Gandalf With the One Ring Would Be WORSE Than Sauron (Letter #246)",
            "caption": "1/ Almost every LOTR fan thinks Gandalf with the One Ring would just become another fiery Dark Lord like Sauron.\n\nIn Letter #246 (1963), J.R.R. Tolkien revealed the terrifying truth — Ring-Lord Gandalf would have been FAR WORSE.\n\nA quick thread 🧵👇\n\nFull illustrated documentary: https://youtu.be/YGY_2sVEaoU\nInteractive Tolkien Atlas & Free Art Book: https://chroniclesofarda.com",
            "hashtags": "#LordOfTheRings #Tolkien #Gandalf #TheSilmarillion",
            "r2Key": "release/viral_thumbnails_wave2/bridge4_gandalf_ring_A.jpg",
        },
        {
            "title": "Thread: Why Galadriel Refused Fëanor 3 Times — Then Gave Gimli 3 Golden Hairs 7,000 Years Later",
            "caption": "1/ When Gimli asked Galadriel for a single strand of hair in Lothlórien, the Elves gasped in silence.\n\nWhy? Because 7,000 years earlier, the greatest Elf who ever lived begged her 3 times — and she said NO.\n\nWatch Galadriel's full 8,300-year chronicle: https://youtu.be/AWxWq-Bu0I4\nFree Art Book & Giveaway: https://chroniclesofarda.com/giveaway",
            "hashtags": "#Galadriel #LOTR #TheSilmarillion #TolkienLore",
            "r2Key": "release/viral_thumbnails_wave2/doc1_galadriel_A.jpg",
        },
        {
            "title": "Thread: The Abandoned LOTR Sequel ('The New Shadow') Tolkien Stopped After 13 Pages",
            "caption": "1/ Did you know J.R.R. Tolkien actually started writing a direct sequel to The Lord of the Rings set 105 years after Sauron fell?\n\nGondor's youth were joining secret 'Dark Tree' orc-cults — and Tolkien found it too bleak to finish.\n\nExplore the full First-to-Fourth Age Atlas: https://chroniclesofarda.com",
            "hashtags": "#TheNewShadow #LordOfTheRings #Tolkien #MiddleEarth",
            "r2Key": "release/viral_thumbnails_wave2/bridge6_new_shadow_A.jpg",
        },
    ]
    for th in x_threads:
        items.append({"platform": "X (Twitter) Thread", "lang": "en", "status": "ready", **th})

    # 3. Pinterest Museum Art Pins (high evergreen search traffic to chroniclesofarda.com & shop.chroniclesofarda.com)
    pin_plates = [
        ("valinor", "The Two Trees of Valinor — Laurelin & Telperion Illustrated Lore Plate", "https://chroniclesofarda.com/atlas"),
        ("silmarils", "The Three Silmarils of Fëanor — First Age Tolkien Art & Merch", "https://shop.chroniclesofarda.com"),
        ("helcaraxe", "Crossing the Helcaraxë — Galadriel & Fingolfin's March Across the Grinding Ice", "https://chroniclesofarda.com/atlas"),
        ("doriath", "The Enchanted Forest of Doriath & Girdle of Melian — Interactive Map", "https://chroniclesofarda.com/atlas"),
        ("gondolin", "The Hidden City of Gondolin — Complete First Age Lore & Free Art Book", "https://chroniclesofarda.com/giveaway"),
        ("vingilot", "Eärendil's Star-Ship Vingilot — Learn Real Quenya & Sindarin Elvish Free", "https://chroniclesofarda.com/languages"),
    ]
    for stem, title, dest in pin_plates:
        items.append({
            "platform": "Pinterest Art Pin",
            "lang": "en",
            "title": title,
            "caption": f"{title}\n\nExplore the interactive Tolkien Atlas, 8-Language Elvish Academy, and download our FREE 17-page Illustrated Art Book: {dest}",
            "hashtags": "#TolkienArt #TheSilmarillion #MiddleEarth #FantasyArt #LordOfTheRings",
            "r2Key": f"website/plates/{stem}.jpg",
            "status": "ready",
            "externalUrl": dest,
        })

    return items


def main():
    token = load_worker_token()
    SYND_DIR.mkdir(parents=True, exist_ok=True)
    POD_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Build & Upload Museum-Grade Podcast Cover -> R2 podcast/cover.jpg
    cover_jpg = POD_DIR / "podcast_cover_v2_1600x1600.jpg"
    build_podcast_cover(cover_jpg)
    print(f"[1/4] Uploading Podcast Cover ({cover_jpg.stat().st_size // 1024} KB) -> R2 podcast/cover.jpg ...", flush=True)
    upload_to_r2(cover_jpg, "podcast/cover.jpg", "image/jpeg", token, "Chronicles of Arda Podcast Cover")

    # 2. Extract, Upload & Register All Podcast Episodes in Cloud R2 + D1
    print(f"[2/4] Processing {len(PODCAST_CATALOG)} Podcast Episodes (-14 LUFS 128kbps MP3 -> Cloudflare R2) ...", flush=True)
    published_eps = []
    for ep in PODCAST_CATALOG:
        mp3_path: Path = ep["mp3"]
        src_mp4: Path = ep["src_mp4"]
        if not mp3_path.exists():
            if not src_mp4.exists():
                print(f"  [Skip] Missing source for {ep['slug']}: {src_mp4}", flush=True)
                continue
            extract_podcast_mp3(src_mp4, mp3_path)

        dur_sec = probe_dur(mp3_path)
        size_bytes = mp3_path.stat().st_size
        r2_key = f"podcast/{mp3_path.name}"
        print(f"  -> Uploading Ep {ep['ep']:02d} ({size_bytes/1e6:.1f} MB, {dur_sec/60:.1f} min) -> {r2_key}", flush=True)
        upload_to_r2(mp3_path, r2_key, "audio/mpeg", token, ep["title"])

        cloud_post(
            "/api/podcast/episodes",
            {
                "slug": ep["slug"],
                "episodeNumber": ep["ep"],
                "title": ep["title"],
                "description": ep["description"],
                "r2Key": r2_key,
                "sizeBytes": size_bytes,
                "durationSec": round(dur_sec, 1),
                "youtubeUrl": ep["youtubeUrl"],
            },
            token,
        )
        published_eps.append({
            "episode": ep["ep"],
            "slug": ep["slug"],
            "title": ep["title"],
            "durationMin": round(dur_sec / 60.0, 1),
            "sizeMB": round(size_bytes / 1e6, 2),
            "publicAudioUrl": f"{CLOUD_URL}/podcast/audio/{urllib.parse.quote(mp3_path.name)}",
        })

    # 3. Build & Push 9-Platform Syndication Pack -> Cloud Studio D1 + Local Playbook
    synd_items = build_syndication_items()
    print(f"[3/4] Queueing {len(synd_items)} multi-platform posts (TikTok, IG, FB, X, Pinterest) to Cloud Studio ...", flush=True)
    # Chunk in batches of 25
    for i in range(0, len(synd_items), 25):
        cloud_post("/api/syndication/queue", {"items": synd_items[i : i + 25]}, token)

    # Optional Postiz / Buffer / Make.com Webhook auto-push
    webhook = os.environ.get("SYNDICATION_WEBHOOK_URL") or os.environ.get("POSTIZ_WEBHOOK_URL")
    webhook_sent = False
    if webhook:
        try:
            wreq = urllib.request.Request(
                webhook,
                data=json.dumps({"feedUrl": f"{CLOUD_URL}/podcast/feed.xml", "episodes": published_eps, "queue": synd_items}).encode("utf-8"),
                headers={"Content-Type": "application/json", "User-Agent": UA},
                method="POST",
            )
            with urllib.request.urlopen(wreq, timeout=30) as wr:
                webhook_sent = wr.status < 300
        except Exception as e:
            print(f"  [Webhook warning] {e}", flush=True)

    # 4. Save Ready-to-Use Local Syndication Manifest & Human Playbook
    pack_json = SYND_DIR / "SYNDICATION_PACK.json"
    pack_json.write_text(
        json.dumps(
            {
                "podcastFeedUrl": f"{CLOUD_URL}/podcast/feed.xml",
                "podcastCoverUrl": f"{CLOUD_URL}/podcast/cover.jpg",
                "episodeCount": len(published_eps),
                "episodes": published_eps,
                "syndicationQueueCount": len(synd_items),
                "webhookDispatched": webhook_sent,
                "queue": synd_items,
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    md_lines = [
        "# Chronicles of Arda — Live 9-Platform Syndication & Podcast Feed",
        "",
        f"- **Live Spotify & Apple Podcasts RSS Feed ($0 Cloudflare R2 Egress):** `{CLOUD_URL}/podcast/feed.xml`",
        f"- **Podcast Cover Art (1600x1600):** `{CLOUD_URL}/podcast/cover.jpg`",
        f"- **Episodes Live in RSS:** **{len(published_eps)}** (Full Parts I–III + Wave 2 Bridges & Galadriel Documentary)",
        f"- **Cross-Platform Posts Ready in Cloud Studio:** **{len(synd_items)}** (TikTok, Instagram Reels, Facebook Reels, X Threads, Pinterest Art Pins)",
        "",
        "## One-Time 60-Second Podcast Directory Submissions",
        f"1. **Spotify for Creators:** https://creators.spotify.com → *Find an existing show* → paste `{CLOUD_URL}/podcast/feed.xml`",
        f"2. **Apple Podcasts Connect:** https://podcastsconnect.apple.com → *+ New Show → Add with RSS Feed* → paste `{CLOUD_URL}/podcast/feed.xml`",
        f"3. **Amazon Music / Audible:** https://podcasters.amazon.com → paste `{CLOUD_URL}/podcast/feed.xml`",
        "",
        "Once submitted, every future episode you run through `scripts/syndicate_all_platforms.py` appears on Spotify, Apple & Amazon automatically within minutes!",
        "",
        "## Live Podcast Episodes",
        "| Ep | Title | Length | Size | Public Audio Stream |",
        "|---|---|---|---|---|",
    ]
    for e in published_eps:
        md_lines.append(f"| {e['episode']:02d} | {e['title']} | {e['durationMin']} min | {e['sizeMB']} MB | [MP3]({e['publicAudioUrl']}) |")
    (SYND_DIR / "SYNDICATION_PLAYBOOK.md").write_text("\n".join(md_lines) + "\n", encoding="utf-8")

    print(f"[4/4] COMPLETE! Live RSS: {CLOUD_URL}/podcast/feed.xml ({len(published_eps)} episodes, {len(synd_items)} queued posts)", flush=True)


if __name__ == "__main__":
    main()
