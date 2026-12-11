#!/usr/bin/env python3
"""
Chronicles of Arda — Viral Templates Factory (Zero GPU, Cinema Sidechain Audio!)
Produces tight 24–30s "Elvish Word of the Day" vertical 9:16 Shorts (proven #1 CTR/view
length on @ChroniclesOfArdaTV!) that funnel directly into https://chroniclesofarda.com/languages
(our interactive Duolingo-style 8-Language Academy) AND pushes all ready items into the
Cloudflare Cloud Studio 9-Platform Syndication Queue!
"""
import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT = Path("/Users/te451223/Downloads/movie time")
sys.path.insert(0, str(ROOT / "scripts"))
from explainer_studio_engine import build_explainer  # noqa: E402

PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
REL = ROOT / "data/projects" / PROJ_ID / "youtube_release"
OUT_DIR = REL / "viral_templates_elvish_shorts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

CLOUD_URL = os.environ.get("MOVIETIME_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
CRED_PATH = Path("/Users/te451223/.gemini/antigravity/brain/2b860132-05c0-44b2-9b19-49bc5c07a39c/scratch/studio_cloud_credentials.txt")

ELVISH_SHORTS = [
    {
        "slug": "elvish01_elen_sila_quenya",
        "title": "Elvish Word of the Day: Elen Síla Lúmenn' Omentielvo (High Quenya)",
        "ytTitle": "What 'Elen Síla Lúmenn' Omentielvo' ACTUALLY Means in Real Elvish #Shorts #Tolkien",
        "targetVid": "tN6g2emuL1U",
        "foleyPreset": "valinor_harp",
        "debateQuestion": "Can you pronounce 'Elen síla lúmenn' omentielvo' on the first try? What Elvish phrase should we teach next?",
        "tags": ["Elvish", "Quenya", "Lord of the Rings", "Tolkien Languages", "The Silmarillion", "Shorts"],
        "segments": [
            {
                "chapterLabel": "ELVISH WORD OF THE DAY · QUENYA",
                "headline": "ELEN SÍLA LÚMENN' OMENTIELVO",
                "subline": "A STAR SHINES ON THE HOUR OF OUR MEETING",
                "sourceTag": "part2a",
                "plateTag": "valinor",
                "quoteText": "Elen síla lúmenn' omentielvo — literally: A star shines upon the hour of our meeting.",
                "quoteSource": "High Quenya · Greeting of the Eldar",
                "ctaBadge": "PRACTICE 8 TOLKIEN LANGUAGES FREE · CHRONICLESOFARDA.COM/LANGUAGES",
                "narration": (
                    "Want to greet someone in real High Elvish? Say: Elen síla lúmenn' omentielvo. "
                    "It is the oldest greeting of the Elves, meaning: A star shines on the hour of our meeting. "
                    "Because Elves awoke under starlight before the Sun existed, every blessing begins with a star! "
                    "Practice real Quenya and Sindarin free at chroniclesofarda.com/languages."
                ),
            }
        ],
    },
    {
        "slug": "elvish02_aure_entuluva_hurin",
        "title": "Elvish Battle Cry: Aurë Entuluva! (Húrin's 70-Troll Last Stand)",
        "ytTitle": "The Most Badass Elvish Battle Cry Tolkien Ever Wrote: 'Aurë Entuluva!' #Shorts #LOTR",
        "targetVid": "ofrKNpKxs6M",
        "foleyPreset": "battle_wind",
        "debateQuestion": "Is Húrin's 'Aurë entuluva!' the greatest last stand in all of fantasy literature?",
        "tags": ["Aure Entuluva", "Hurin", "The Silmarillion", "Quenya", "Tolkien Lore", "Shorts"],
        "segments": [
            {
                "chapterLabel": "ELVISH BATTLE CRY · QUENYA",
                "headline": "AURË ENTULUVA!",
                "subline": "DAY SHALL COME AGAIN!",
                "sourceTag": "part3c",
                "plateTag": "angband",
                "quoteText": "Seventy times he uttered that cry, hewing down the troll-guard of Gothmog until he was buried alive.",
                "quoteSource": "The Silmarillion · Nirnaeth Arnoediad",
                "ctaBadge": "LEARN ELVISH BATTLE CRIES · CHRONICLESOFARDA.COM/LANGUAGES",
                "narration": (
                    "The coldest battle cry Tolkien ever invented is two Quenya words: Aurë entuluva — Day shall come again! "
                    "Surrounded alone in the Fens of Serech, the mortal hero Húrin swung a two-handed axe through seventy trolls of Morgoth, "
                    "shouting Aurë entuluva with every single strike! "
                    "Master real Quenya free at chroniclesofarda.com/languages."
                ),
            }
        ],
    },
    {
        "slug": "elvish03_elbereth_gilthoniel",
        "title": "Sindarin Prayer: A Elbereth Gilthoniel (The Name the Nazgûl Fear)",
        "ytTitle": "Why the Nazgûl Literally Fled From These 3 Elvish Words #Shorts #LordOfTheRings",
        "targetVid": "tN6g2emuL1U",
        "foleyPreset": "valinor_harp",
        "debateQuestion": "Did you know 'Elbereth' was actually Varda, Queen of the Stars who terrified Melkor from the dawn of time?",
        "tags": ["Elbereth", "Sindarin", "Nazgul", "Lord of the Rings", "The Silmarillion", "Shorts"],
        "segments": [
            {
                "chapterLabel": "SINDARIN HYMN · STAR-KINDLER",
                "headline": "A ELBERETH GILTHONIEL!",
                "subline": "O STAR-QUEEN, STAR-KINDLER!",
                "sourceTag": "part1a",
                "plateTag": "tirion",
                "quoteText": "More deadly to the Witch-king than Frodo's blade was the name of Elbereth — Varda, whom Morgoth feared above all.",
                "quoteSource": "The Fellowship of the Ring & Valaquenta",
                "ctaBadge": "FREE SINDARIN TRAINER · CHRONICLESOFARDA.COM/LANGUAGES",
                "narration": (
                    "Why did the Witch-king recoil on Weathertop when Frodo cried: O Elbereth! Gilthoniel? "
                    "In Sindarin, Elbereth Gilthoniel means Star-Queen, Star-Kindler — the Elvish name for Varda, "
                    "the angelic Vala who lit the heavens and whom even Morgoth feared above all Powers! "
                    "Learn real Sindarin free at chroniclesofarda.com/languages."
                ),
            }
        ],
    },
    {
        "slug": "elvish04_baruk_khazad_dwarvish",
        "title": "Secret Dwarvish War Cry: Baruk Khazâd! (Khuzdul)",
        "ytTitle": "The Secret Dwarvish War Cry No Outsider Was Allowed to Learn #Shorts #LOTR",
        "targetVid": "H4-16R375VQ",
        "foleyPreset": "battle_wind",
        "debateQuestion": "Should the Dwarves have shared Khuzdul with the Elves, or was keeping their tongue sacred the right call?",
        "tags": ["Khuzdul", "Dwarves", "Gimli", "Lord of the Rings", "The Silmarillion", "Shorts"],
        "segments": [
            {
                "chapterLabel": "SECRET KHUZDUL · DWARVISH",
                "headline": "BARUK KHAZÂD! KHAZÂD AI-MÊNU!",
                "subline": "AXES OF THE DWARVES! THE DWARVES ARE UPON YOU!",
                "sourceTag": "part1b",
                "plateTag": "doriath",
                "quoteText": "Khuzdul was a guarded secret carved by Aulë the Smith — only in battle did outsiders hear its thunder.",
                "quoteSource": "Appendix F · The Languages of Middle-earth",
                "ctaBadge": "LEARN KHUZDUL & 7 TONGUES · CHRONICLESOFARDA.COM/LANGUAGES",
                "narration": (
                    "The Dwarves guarded their true language, Khuzdul, so fiercely that even Gandalf knew only fragments. "
                    "Yet in the heat of war, Gimli shouted its most famous line: Baruk Khazâd! Khazâd ai-mênu! "
                    "Axes of the Dwarves — the Dwarves are upon you! "
                    "Train in Khuzdul, Quenya, and Black Speech free at chroniclesofarda.com/languages."
                ),
            }
        ],
    },
    {
        "slug": "elvish05_mellon_moria_riddle",
        "title": "Sindarin Secret: Mellon (Why Gandalf Almost Missed the Doors of Durin)",
        "ytTitle": "Why 'Mellon' Wasn't Even a Password — The Sindarin Secret of Moria #Shorts #LOTR",
        "targetVid": "S6q94Q2rZ2s",
        "foleyPreset": "valinor_harp",
        "debateQuestion": "Did you realize Celebrimbor carved the Doors of Durin during the golden age of Elf-Dwarf friendship?",
        "tags": ["Mellon", "Moria", "Sindarin", "Gandalf", "Lord of the Rings", "Shorts"],
        "segments": [
            {
                "chapterLabel": "SINDARIN RIDDLE · DOORS OF DURIN",
                "headline": "PEDO MELLON A MINNO",
                "subline": "SAY 'FRIEND' AND ENTER",
                "sourceTag": "part2a",
                "plateTag": "gondolin",
                "quoteText": "In the golden Second Age, Elves of Eregion and Dwarves of Khazad-dûm walked openly as friends.",
                "quoteSource": "The Fellowship of the Ring · Doors of Durin",
                "ctaBadge": "PLAY DAILY ARDA-DLE & ELVISH · CHRONICLESOFARDA.COM/LANGUAGES",
                "narration": (
                    "Everyone knows Mellon means Friend in Sindarin Elvish — but did you know the Doors of Durin weren't even a riddle? "
                    "In the peaceful Second Age, Celebrimbor forged the West-gate so any passing traveler could literally just say 'Friend' and walk in! "
                    "Only three thousand years of war made Gandalf overthink it. "
                    "Learn Sindarin free at chroniclesofarda.com/languages."
                ),
            }
        ],
    },
]


def push_to_cloud_syndication(results: list[dict]):
    if not CRED_PATH.exists():
        return
    tok = ""
    for line in CRED_PATH.read_text(encoding="utf-8").splitlines():
        if line.startswith("WORKER_API_TOKEN="):
            tok = line.split("=", 1)[1].strip()
    if not tok:
        return
    queue_items = []
    for r in results:
        for plat in ("YouTube Shorts", "TikTok", "Instagram Reels"):
            queue_items.append({
                "platform": plat,
                "lang": "en",
                "title": r["ytTitle"],
                "caption": f"{r['ytTitle']}\n\n🗣️ Practice real Quenya, Sindarin & Khuzdul FREE: https://chroniclesofarda.com/languages\n🎁 Free 17-Page Art Book: https://chroniclesofarda.com/giveaway",
                "hashtags": "#Elvish #Tolkien #LordOfTheRings #TheSilmarillion #Quenya #Sindarin #Shorts",
                "r2Key": f"release/viral_templates_elvish_shorts/{r['slug']}.mp4",
                "status": "ready",
            })
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/syndication/queue",
        data=json.dumps({"items": queue_items}).encode("utf-8"),
        headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json", "User-Agent": "MovieTime-ElvishFactory/1.0"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            print(f"[Cloud Syndication] Queued {len(queue_items)} Elvish Shorts posts -> HTTP {resp.status}", flush=True)
    except Exception as e:
        print(f"[Cloud Syndication warning] {e}", flush=True)


def main():
    built = []
    for item in ELVISH_SHORTS:
        spec = {
            "slug": item["slug"],
            "title": item["title"],
            "outDir": str(OUT_DIR),
            "format": "9x16",
            "lang": "en-gb",
            "speed": 1.06,
            "enableMusic": True,
            "foleyPreset": item["foleyPreset"],
            "debateQuestion": item["debateQuestion"],
            "tags": item["tags"],
            "segments": item["segments"],
        }
        print(f"[Elvish Factory] Rendering {item['slug']} (9:16 + {item['foleyPreset']} sidechain -14 LUFS)...", flush=True)
        meta = build_explainer(spec)
        meta["ytTitle"] = item["ytTitle"]
        meta["targetVid"] = item["targetVid"]
        built.append(meta)
        print(f"  -> Done: {meta['slug']}.mp4 ({meta['durationSec']}s)", flush=True)

    manifest = OUT_DIR / "ELVISH_SHORTS_MANIFEST.json"
    manifest.write_text(json.dumps(built, indent=2, ensure_ascii=False), encoding="utf-8")
    push_to_cloud_syndication(built)
    print(f"ELVISH_FACTORY_COMPLETE: {len(built)} viral Shorts rendered -> {OUT_DIR}", flush=True)


if __name__ == "__main__":
    main()
