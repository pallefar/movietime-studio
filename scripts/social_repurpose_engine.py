#!/usr/bin/env python3
"""
MovieTime Studio — Multi-Platform Social Repurpose Engine & Brand Kit Builder (Zero GPU!)
Reuses ALL already-rendered Shorts & videos (Parts I-III, Elvish Academy, Global EN/ES/PT-BR)
to generate:
  1. Branded Social Profile Kits (1080x1080 Avatar, 1500x500 X Header, 1640x924 FB Cover, 1600x900 Pinterest Banner)
     uploaded cleanly to Cloudflare R2 (`branding/social/...`).
  2. Platform-native, watermark-free MP4 uploads to Cloudflare R2 (`promotion/shorts/...`) for our top proven Shorts.
  3. Platform-tailored captions, hashtags, X 2-Tweet Video Threads (zero link in Tweet 1!), and UTM tracking links
     across TikTok, Instagram Reels, X (Twitter), Facebook Reels, Pinterest Idea Pins & Bluesky.
  4. A 30-day bulk-import CSV (`SOCIAL_30DAY_SCHEDULE.csv`) compatible with Buffer / Metricool / Publer / Postiz
     AND live sync into MovieTime Studio Cloud D1 (`syndication_queue`).
"""
import argparse
import csv
import datetime
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image, ImageEnhance, ImageOps

ROOT = Path("/Users/te451223/Downloads/movie time")
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
REL = ROOT / "data/projects" / PROJ_ID / "youtube_release"
SYND_DIR = REL / "syndication_pack"
BRAND_KIT_DIR = SYND_DIR / "brand_kit"
STATE_FILE = SYND_DIR / ".repurpose_uploaded_r2.json"

CLOUD_URL = os.environ.get("MOVIETIME_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
UA = "MovieTime-Social-Repurpose/2.7"
CRED_CANDIDATES = [
    Path("/Users/te451223/.gemini/antigravity/brain/2b860132-05c0-44b2-9b19-49bc5c07a39c/scratch/studio_cloud_credentials.txt"),
    ROOT / "companion-gpu-worker/companion_secrets.json",
    ROOT / ".studio_cloud_credentials.txt",
]

# Proven high-retention & high-CTR winners prioritized for Day 1-14 launch + Spark/Meta Ads!
PRIORITY_KEYWORDS = [
    "beforesauron", "gandalf", "galadriel", "balrog", "aure_entuluva",
    "oathoffeanor", "firstkinslaying", "feanorvsring", "feanorvsbalrogs",
    "bombadil", "new_shadow", "forbiddendwarves", "whyentsexist",
    "melkorchained", "sunmoonwerefruits", "elen_sila", "mellon_moria",
    "burningoftheships", "grindingice", "doomofmandos", "siegeofangband",
]


def load_worker_token() -> str:
    tok = (os.environ.get("MOVIETIME_WORKER_TOKEN") or os.environ.get("WORKER_API_TOKEN") or "").strip()
    if tok:
        return tok
    for p in CRED_CANDIDATES:
        if not p.exists():
            continue
        if p.suffix == ".json":
            try:
                d = json.loads(p.read_text(encoding="utf-8"))
                if d.get("worker_token"):
                    return str(d["worker_token"]).strip()
            except Exception:
                pass
        else:
            for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
                if line.startswith("WORKER_API_TOKEN="):
                    return line.split("=", 1)[1].strip()
    raise RuntimeError("Missing WORKER_API_TOKEN (set MOVIETIME_WORKER_TOKEN env var).")


def upload_to_r2(local_path: Path, r2_key: str, content_type: str, token: str, title: str, uploaded_state: dict) -> bool:
    size = local_path.stat().st_size
    sig = f"{size}:{int(local_path.stat().st_mtime)}"
    if uploaded_state.get(r2_key) == sig:
        return False
    if size > 95 * 1024 * 1024:
        print(f"  [Skip >95MB] {local_path.name} ({size/1e6:.1f} MB)", flush=True)
        return False
    qs = urllib.parse.urlencode({"key": r2_key, "title": title[:120]})
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/upload?{qs}",
        data=local_path.read_bytes(),
        headers={"Authorization": f"Bearer {token}", "Content-Type": content_type, "User-Agent": UA},
        method="PUT",
    )
    with urllib.request.urlopen(req, timeout=240) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        if res.get("ok"):
            uploaded_state[r2_key] = sig
            return True
    return False


def cloud_post(path: str, payload: dict, token: str) -> dict:
    req = urllib.request.Request(
        f"{CLOUD_URL}{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": UA},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def build_brand_kit(token: str, uploaded_state: dict) -> dict:
    """Generate exact platform-native profile avatars & banners from Chronicles of Arda master art."""
    BRAND_KIT_DIR.mkdir(parents=True, exist_ok=True)
    src_avatar = REL / "channel_package/channel_avatar_800x800.jpg"
    src_banner = REL / "channel_package/channel_banner_2560x1440.jpg"
    fallback_plate = ROOT / "chronicles-of-arda-web/public/images/plates/valinor.jpg"

    av_src = src_avatar if src_avatar.exists() else fallback_plate
    bn_src = src_banner if src_banner.exists() else fallback_plate

    specs = [
        ("social_avatar_1080x1080.jpg", av_src, (1080, 1080), "Chronicles of Arda Social Avatar (1080x1080)"),
        ("x_header_1500x500.jpg", bn_src, (1500, 500), "Chronicles of Arda X/Twitter Header (1500x500)"),
        ("fb_cover_1640x924.jpg", bn_src, (1640, 924), "Chronicles of Arda Facebook Cover (1640x924)"),
        ("pinterest_banner_1600x900.jpg", bn_src, (1600, 900), "Chronicles of Arda Pinterest Banner (1600x900)"),
    ]
    out_keys = {}
    for fname, src, size, title in specs:
        dest = BRAND_KIT_DIR / fname
        if src.exists():
            im = Image.open(src).convert("RGB")
            im = ImageOps.fit(im, size, method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
            im = ImageEnhance.Contrast(im).enhance(1.06)
            im.save(dest, "JPEG", quality=92, optimize=True)
            r2_key = f"branding/social/{fname}"
            upload_to_r2(dest, r2_key, "image/jpeg", token, title, uploaded_state)
            out_keys[fname] = r2_key
            print(f"  [Brand Kit] {fname} ({size[0]}x{size[1]}) -> R2 {r2_key}", flush=True)
    return out_keys


def humanize_short_title(stem: str, folder: str) -> tuple[str, str, str]:
    """Turn a Short filename into a scroll-stopping hook title, lang, and topic slug."""
    s = stem
    lang = "en"
    if s.startswith("es_") or "/es/" in folder:
        lang = "es"
        s = re.sub(r"^es_short\d+_", "", s)
    elif s.startswith("pt_") or "/pt/" in folder:
        lang = "pt"
        s = re.sub(r"^pt_short\d+_", "", s)
    elif s.startswith("en_"):
        s = re.sub(r"^en_short\d+_", "", s)

    s = re.sub(r"^\d+_(S\d+_[A-Za-z]+)_", "", s)
    s = re.sub(r"_(1A|1B|2A|2B|3A|3B|3C)$", "", s)
    s = re.sub(r"^elvish\d+_", "Elvish Word: ", s)
    # Split CamelCase & underscores
    words = re.sub(r"([a-z])([A-Z])", r"\1 \2", s).replace("_", " ").strip()
    words = re.sub(r"\s+", " ", words)

    custom_hooks = {
        "before sauron": "Before Sauron... There Was Melkor (The First Dark Lord of Middle-earth)",
        "gandalf ring": "Why Tolkien Said Gandalf With the One Ring Would Be WORSE Than Sauron",
        "galadriel 3 hairs": "Why Galadriel Refused Fëanor 3 Times — Then Gave Gimli 3 Golden Hairs",
        "balrog fallen angel": "A Balrog Is NOT a Demon — It's a Fallen Angel (The Terrifying Tolkien Truth)",
        "tom bombadil ring": "Why the One Ring Had ZERO Power Over Tom Bombadil (Tolkien's Hidden Clue)",
        "new shadow sequel": "The Dark Sequel to Lord of the Rings Tolkien Abandoned After 13 Pages",
        "oath of feanor": "The Single Oath That Doomed Every Elf in the First Age of Middle-earth",
        "first kinslaying": "The First Kinslaying: The Darkest Moment Tolkien Ever Wrote",
        "sun moon were fruits": "Before the Sun & Moon Existed, Middle-earth Was Lit by Two Glowing Trees",
        "feanor vs ring": "Fëanor's Silmarils Made Sauron's One Ring Look Like a Toy",
        "feanor vs balrogs": "One Elf Fought an Entire Army of Balrogs Alone — Fëanor's Final Stand",
        "forbidden dwarves": "Why the Dwarves Were Created in Secret (And Nearly Destroyed on Day 1)",
        "why ents exist": "Why Treebeard and the Ents Were Really Created in Tolkien's Lore",
        "melkor chained": "The Day the Valar Chained the First Dark Lord Beneath the Earth",
        "burning of the ships": "Why Fëanor Burned the Swan-Ships and Betrayed Galadriel at the Sea-Ice",
        "grinding ice": "How Galadriel Survived the Helcaraxë — The Deadliest March in Middle-earth",
        "aure entuluva": "Real Quenya Elvish: Why 'Aure Entuluva!' Is Tolkien's Coldest Battle Cry",
        "elen sila": "Speak Real Quenya Elvish: 'Elen síla lúmenn' omentielvo' Explained",
        "mellon moria": "The Hidden Sindarin Elvish Trick Behind 'Speak Friend and Enter'",
        "baruk khazad": "Real Dwarvish Battle Cry: What 'Baruk Khazâd!' Actually Means",
    }
    low = words.lower()
    for k, v in custom_hooks.items():
        if k in low:
            if lang == "es":
                return f"[ES] {v}", lang, re.sub(r"[^a-z0-9]+", "_", stem.lower()).strip("_")
            if lang == "pt":
                return f"[PT-BR] {v}", lang, re.sub(r"[^a-z0-9]+", "_", stem.lower()).strip("_")
            return v, lang, re.sub(r"[^a-z0-9]+", "_", stem.lower()).strip("_")
    title = words.title() if words.islower() else words
    return f"{title} — Untold Tolkien First Age Lore", lang, re.sub(r"[^a-z0-9]+", "_", stem.lower()).strip("_")


def priority_rank(path: Path) -> int:
    low = path.name.lower()
    for idx, kw in enumerate(PRIORITY_KEYWORDS):
        if kw in low:
            return idx
    if "elvish" in low:
        return 25
    if "global_shorts_kit/en" in str(path):
        return 30
    return 50


def discover_existing_shorts(limit: int = 36) -> list[Path]:
    folders = [
        REL / "global_shorts_kit/en",
        REL / "viral_templates_elvish_shorts",
        REL / "part1_shorts_12",
        REL / "part2_shorts_12",
        REL / "part3_shorts_12",
        REL / "global_shorts_kit/es",
        REL / "global_shorts_kit/pt",
    ]
    found: list[Path] = []
    seen = set()
    for d in folders:
        if not d.exists():
            continue
        for mp4 in sorted(d.glob("*.mp4")):
            if mp4.name not in seen and mp4.stat().st_size > 200_000:
                seen.add(mp4.name)
                found.append(mp4)
    found.sort(key=lambda p: (priority_rank(p), p.name))
    return found[:limit]


def pick_debate_hook(title: str, slug: str) -> str:
    """Return a high-velocity binary Tolkien comment-debate prompt tailored to the video topic."""
    low = f"{title} {slug}".lower()
    if "sauron" in low or "melkor" in low or "morgoth" in low:
        return '👇 COMMENT "MELKOR" or "SAURON" — who was Tolkien\'s true greatest villain?'
    if "feanor" in low or "silmaril" in low or "kinslaying" in low or "ships" in low:
        return '👇 COMMENT "SILMARILS" or "ONE RING" — and did Fëanor do nothing wrong? Debate below!'
    if "gandalf" in low or "balrog" in low or "maiar" in low:
        return '👇 COMMENT "GANDALF" or "BALROG" — who was the mightier Maia in Middle-earth?'
    if "galadriel" in low or "helcaraxe" in low or "gimli" in low:
        return '👇 COMMENT "GALADRIEL" or "FËANOR" — whose side were you on in the First Age?'
    if "bombadil" in low:
        return '👇 COMMENT your theory: WHO or WHAT is Tom Bombadil really?'
    if "dwarv" in low or "ent" in low or "treebeard" in low:
        return '👇 COMMENT "DWARVES", "ELVES", or "ENTS" — which First Age race is your favorite?'
    if "elvish" in low or "quenya" in low or "sindarin" in low or "mellon" in low:
        return '👇 COMMENT "ELVISH" if you want more real Quenya & Sindarin phrases (or drop a word to translate!)'
    if "shelob" in low or "ungoliant" in low:
        return '👇 COMMENT "UNGOLIANT" or "MORGOTH" — who would have won without the Balrogs?'
    return '👇 COMMENT "ARDA" for our FREE 17-Page Art Book — and tell us which First Age legend to animate next!'


def build_platform_posts(short_records: list[dict]) -> list[dict]:
    """Generate algorithm-safe Follow + Comment-Debate + Monthly $500+ Giveaway + YouTube Subscribe posts across all 7 networks."""
    posts: list[dict] = []
    start_day = datetime.date.today()

    for idx, rec in enumerate(short_records):
        title = rec["title"]
        lang = rec["lang"]
        slug = rec["slug"]
        r2_key = rec["r2Key"]
        debate = pick_debate_hook(title, slug)
        short_slug = re.sub(r"[^a-z0-9]+", "-", slug)[:32].strip("-") or "giveaway"
        day_offset = idx // 2
        sched_date = (start_day + datetime.timedelta(days=day_offset)).isoformat()
        slot_time = "17:00 UTC" if (idx % 2 == 0) else "21:30 UTC"

        if lang == "es":
            tt_tags = "#Tolkien #ElSeñorDeLosAnillos #ElSilmarillion #LoreTolkien #Fantasia #ChroniclesOfArda"
            tt_cta = (
                "👇 COMENTA tu opinión + SIGUE esta cuenta (+3 boletos en nuestro Sorteo Mensual Tolkien de $500+!)\n"
                "🎁 Suscríbete en YouTube @ChroniclesOfArdaTV (+5 boletos) y descarga el Libro de Arte GRATIS -> chroniclesofarda.com/go/tt/giveaway"
            )
        elif lang == "pt":
            tt_tags = "#Tolkien #OSenhorDosAneis #OSilmarillion #LoreTolkien #Fantasia #ChroniclesOfArda"
            tt_cta = (
                "👇 COMENTE sua opinião + SIGA esta conta (+3 tickets no Sorteio Mensal Tolkien de $500+!)\n"
                "🎁 Inscreva-se no YouTube @ChroniclesOfArdaTV (+5 tickets) e baixe o Art Book GRÁTIS -> chroniclesofarda.com/go/tt/giveaway"
            )
        else:
            tt_tags = "#LordOfTheRings #TheSilmarillion #TolkienLore #LOTR #MiddleEarth #ChroniclesOfArda"
            tt_cta = (
                f"{debate}\n\n"
                "🎁 Follow + Comment HERE = +3 TICKETS in our Monthly $500+ Tolkien Collector's Giveaway!\n"
                "⚔️ Subscribe on YouTube (@ChroniclesOfArdaTV) for +5 more tickets + FREE 17-Page Art Book 👉 chroniclesofarda.com/go/tt/giveaway"
            )

        # 1. TikTok (EN / ES / PT-BR)
        posts.append({
            "platform": "TikTok",
            "lang": lang,
            "title": f"[Day {day_offset + 1:02d}] {title}",
            "caption": f"{title}\n\n{tt_cta}",
            "hashtags": tt_tags,
            "r2Key": r2_key,
            "externalUrl": f"https://chroniclesofarda.com/go/tt/giveaway",
            "scheduledFor": f"{sched_date} {slot_time}",
            "status": "ready",
        })

        # 2. Instagram Reels (Algorithm-safe: debate + follow CTA in body; link via bio/First Comment!)
        ig_cta = (
            f"{debate}\n\n"
            "👉 Follow @chroniclesofardatv for daily illustrated First Age lore!\n"
            "🎁 Every comment & follow = +3 TICKETS into our Monthly $500+ Tolkien Collector's Giveaway + FREE 17-Page Art Book (link in bio: chroniclesofarda.com/go/ig)!\n\n"
            "--- PINNED FIRST COMMENT ---\n"
            "⚔️ Watch the FULL illustrated Silmarillion series on YouTube 👉 chroniclesofarda.com/go/ig/yt\n"
            "🎁 Lock your Monthly $500+ Giveaway tickets (+25 to +100 Store Multiplier!) 👉 chroniclesofarda.com/go/ig/giveaway"
        )
        posts.append({
            "platform": "Instagram Reels",
            "lang": lang,
            "title": f"[Day {day_offset + 1:02d}] {title}",
            "caption": f"{title}\n\nSave this Reel for your next Middle-earth rewatch ✨\n{ig_cta}",
            "hashtags": f"{tt_tags} #FantasyArt #BookTok #Tolkien",
            "r2Key": r2_key,
            "externalUrl": f"https://chroniclesofarda.com/go/ig/giveaway",
            "scheduledFor": f"{sched_date} {slot_time}",
            "status": "ready",
        })

        # English-only high-velocity text/search/community platforms for top 18 Shorts
        if lang == "en" and idx < 18:
            # 3. X (Twitter) — Native 2-Tweet Video Thread (ZERO links in Tweet 1 for max reach!)
            x_giveaway = f"https://chroniclesofarda.com/go/x/giveaway"
            x_yt = f"https://chroniclesofarda.com/go/x/yt"
            posts.append({
                "platform": "X (Twitter)",
                "lang": "en",
                "title": f"[Day {day_offset + 1:02d}] {title}",
                "caption": (
                    f"TWEET 1 (Attach Video — NO LINK): {title}\n\n"
                    f"{debate}\n\n"
                    "🎁 Reply + Follow = +3 TICKETS into our Monthly $500+ Tolkien Collector's Giveaway! ⚔️🔥\n\n"
                    f"--- REPLY TWEET 2 (Paste Tracked Links Here) ---\n"
                    f"⚔️ Watch the full illustrated Silmarillion series on YouTube (+5 Giveaway tickets): {x_yt}\n"
                    f"🎁 Grab our FREE 17-Page Art Book & lock your Monthly $500+ Vault tickets: {x_giveaway}"
                ),
                "hashtags": "#LordOfTheRings #Tolkien #TheSilmarillion #ChroniclesOfArda",
                "r2Key": r2_key,
                "externalUrl": x_giveaway,
                "scheduledFor": f"{sched_date} {slot_time}",
                "status": "ready",
            })

            # 4. Facebook Reels (Algorithm-safe: Debate + Follow in Reel body; links in First Comment!)
            fb_giveaway = "https://chroniclesofarda.com/go/fb/giveaway"
            fb_yt = "https://chroniclesofarda.com/go/fb/yt"
            posts.append({
                "platform": "Facebook Reels",
                "lang": "en",
                "title": f"[Day {day_offset + 1:02d}] {title}",
                "caption": (
                    f"{title}\n\n{debate}\n\n"
                    "🎁 Every comment & page follow = +3 TICKETS into our Monthly $500+ Tolkien Collector's Giveaway!\n"
                    "👉 Follow Chronicles of Arda for daily illustrated First Age cinema!\n\n"
                    f"--- FIRST COMMENT ---\n"
                    f"⚔️ Watch the FULL animated Silmarillion series on YouTube (+5 tickets): {fb_yt}\n"
                    f"🎁 FREE 17-Page Art Book & Monthly $500+ Collector Giveaway: {fb_giveaway}"
                ),
                "hashtags": "#LordOfTheRings #Tolkien #TheSilmarillion #MiddleEarth #FantasyBooks #ChroniclesOfArda",
                "r2Key": r2_key,
                "externalUrl": fb_giveaway,
                "scheduledFor": f"{sched_date} {slot_time}",
                "status": "ready",
            })

            # 5. Pinterest Video Pin (Evergreen search traffic -> Giveaway + Art Book!)
            pin_url = f"https://chroniclesofarda.com/go/pin/{short_slug}"
            posts.append({
                "platform": "Pinterest",
                "lang": "en",
                "title": title[:98],
                "caption": (
                    f"{title} — Illustrated First Age Tolkien lore from Chronicles of Arda. "
                    f"{debate} Click through to enter our Monthly $500+ Tolkien Collector's Giveaway, watch the full YouTube series & grab our FREE 17-Page Art Book!"
                ),
                "hashtags": "#TolkienArt #TheSilmarillion #MiddleEarth #LordOfTheRings #FantasyAesthetic",
                "r2Key": r2_key,
                "externalUrl": pin_url,
                "scheduledFor": f"{sched_date} {slot_time}",
                "status": "ready",
            })

            # 6. Bluesky (100% Free Native API Auto-Posting!)
            bsky_url = f"https://chroniclesofarda.com/go/bsky/{short_slug}"
            posts.append({
                "platform": "Bluesky",
                "lang": "en",
                "title": f"[Day {day_offset + 1:02d}] {title}",
                "caption": (
                    f"{title}\n\n{debate}\n\n"
                    f"🎁 Follow + Reply (+3 tickets) into our Monthly $500+ Tolkien Giveaway & Free Art Book 👇\n{bsky_url}"
                ),
                "hashtags": "#Tolkien #LordOfTheRings #TheSilmarillion #ChroniclesOfArda",
                "r2Key": r2_key,
                "externalUrl": bsky_url,
                "scheduledFor": f"{sched_date} {slot_time}",
                "status": "ready",
            })

            # 7. Reddit (r/ChroniclesOfArdaTV discussion post!)
            rd_url = f"https://chroniclesofarda.com/go/rd/{short_slug}"
            posts.append({
                "platform": "Reddit",
                "lang": "en",
                "title": f"{title} — What's your take, r/ChroniclesOfArdaTV?",
                "caption": (
                    f"{debate}\n\n"
                    f"⚔️ Watch the full illustrated Silmarillion series on YouTube: https://chroniclesofarda.com/go/rd/yt\n"
                    f"🎁 Comment + join r/ChroniclesOfArdaTV (+3 tickets) for our Monthly $500+ Collector's Giveaway & Free 17-Page Art Book: {rd_url}"
                ),
                "hashtags": "#Tolkien #Silmarillion #ChroniclesOfArda",
                "r2Key": r2_key,
                "externalUrl": rd_url,
                "scheduledFor": f"{sched_date} {slot_time}",
                "status": "ready",
            })

    return posts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=24, help="Max existing Shorts to upload & repurpose")
    ap.add_argument("--skip-r2", action="store_true", help="Build CSV/manifest without uploading MP4s")
    args = ap.parse_args()

    SYND_DIR.mkdir(parents=True, exist_ok=True)
    uploaded_state = {}
    if STATE_FILE.exists():
        try:
            uploaded_state = json.loads(STATE_FILE.read_text(encoding="utf-8"))
        except Exception:
            uploaded_state = {}

    token = load_worker_token()
    print("[1/4] Building & uploading Social Profile Brand Kit (Avatar + X/FB/Pinterest Banners)...", flush=True)
    brand_keys = build_brand_kit(token, uploaded_state)

    shorts = discover_existing_shorts(limit=args.limit)
    print(f"[2/4] Discovered {len(shorts)} top existing viral Shorts — syncing watermark-free MP4s to Cloudflare R2...", flush=True)
    short_records = []
    new_uploads = 0
    for mp4 in shorts:
        title, lang, slug = humanize_short_title(mp4.stem, str(mp4.parent))
        r2_key = f"promotion/shorts/{lang}/{slug}.mp4"
        if not args.skip_r2:
            if upload_to_r2(mp4, r2_key, "video/mp4", token, title, uploaded_state):
                new_uploads += 1
                print(f"  [R2 Uploaded] {mp4.name} -> {r2_key}", flush=True)
        short_records.append({
            "localPath": str(mp4),
            "filename": mp4.name,
            "slug": slug,
            "lang": lang,
            "title": title,
            "r2Key": r2_key,
            "publicUrl": f"{CLOUD_URL}/api/r2/object/{urllib.parse.quote(r2_key)}",
            "sizeMb": round(mp4.stat().st_size / 1e6, 2),
        })

    STATE_FILE.write_text(json.dumps(uploaded_state, indent=2), encoding="utf-8")

    posts = build_platform_posts(short_records)
    print(f"[3/4] Generated {len(posts)} ready-to-publish posts across 6 social platforms — syncing to Cloud Studio D1...", flush=True)
    for i in range(0, len(posts), 25):
        cloud_post("/api/syndication/queue", {"items": posts[i : i + 25]}, token)

    # Export Buffer / Metricool / Postiz / Publer compatible 30-day CSV + JSON pack
    csv_path = SYND_DIR / "SOCIAL_30DAY_SCHEDULE.csv"
    with open(csv_path, "w", newline="", encoding="utf-8") as cf:
        w = csv.writer(cf)
        w.writerow(["Scheduled_UTC", "Platform", "Language", "Title", "Caption", "Hashtags", "UTM_Link", "R2_Video_URL"])
        for p in posts:
            w.writerow([
                p.get("scheduledFor", ""),
                p["platform"],
                p["lang"],
                p["title"],
                p["caption"],
                p["hashtags"],
                p.get("externalUrl", ""),
                f"{CLOUD_URL}/api/r2/object/{urllib.parse.quote(p['r2Key'])}",
            ])

    summary = {
        "ok": True,
        "generatedAt": datetime.datetime.utcnow().isoformat() + "Z",
        "brandKit": brand_keys,
        "shortsRepurposed": len(short_records),
        "newR2Uploads": new_uploads,
        "postsQueued": len(posts),
        "csvPath": str(csv_path),
        "platforms": sorted(set(p["platform"] for p in posts)),
    }
    (SYND_DIR / "SOCIAL_REPURPOSE_SUMMARY.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"[4/4] COMPLETE! {len(short_records)} Shorts repurposed ({new_uploads} newly uploaded to R2) -> {len(posts)} social posts queued & CSV saved to {csv_path}", flush=True)
    print("SOCIAL_REPURPOSE_RESULT:" + json.dumps(summary), flush=True)


if __name__ == "__main__":
    main()
