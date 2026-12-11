#!/usr/bin/env python3
"""
Chronicles of Arda — YouTube Shorts Cross-Platform Ledger, Bluesky Video Auto-Poster & YT Giveaway Commenter.
Maps every published YouTube Short on @ChroniclesOfArdaTV to its exact local 9:16 MP4 on disk,
tracks cross-posting across all 7 platforms, posts native 9:16 videos to Bluesky via ATProto,
and adds high-converting Giveaway + Subscribe comments to top-viewed YouTube Shorts.
"""
import argparse
import json
import os
import re
import sqlite3
import subprocess
import sys
import time
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

BASE_REL = os.path.join(
    ROOT,
    "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release",
)
LEDGER_PATH = os.path.join(BASE_REL, "syndication_pack/SHORTS_CROSSPOST_LEDGER.json")

# Authoritative catalog of our vertical 9:16 YouTube Shorts mapped to local MP4s + tailored engagement hooks
KNOWN_SHORTS_MAP = [
    {
        "key": "before_sauron_melkor",
        "yt_ids": ["vQYriAOios0", "GFkbEj2vGAc"],
        "mp4": "part1_shorts_12/04_S2_LoreCorrection_BeforeSauron_1A.mp4",
        "title": "Before Sauron... There Was Melkor (The First Dark Lord)",
        "debate": "COMMENT 'MELKOR' or 'SAURON' — who was Tolkien's true greatest villain?",
        "episode_slug": "part1a",
        "already_posted": ["bluesky", "tiktok", "instagram", "facebook", "x", "pinterest", "reddit"],
    },
    {
        "key": "forbidden_dwarves",
        "yt_ids": ["lmLGDy1EcpA", "BWZd4wBYZkU"],
        "mp4": "part1_shorts_12/05_S2_LoreCorrection_ForbiddenDwarves_1B.mp4",
        "title": "THE DWARVES WERE NEVER SUPPOSED TO EXIST (Aulë's Secret Rebellion)",
        "debate": "COMMENT 'DWARVES' or 'ELVES' — which First Age race had the better origin?",
        "episode_slug": "part1b",
        "already_posted": ["bluesky", "tiktok", "instagram", "facebook", "x", "pinterest"],
    },
    {
        "key": "gandalf_one_ring",
        "yt_ids": ["eQc2iMJKkHc"],
        "mp4": "global_shorts_kit/en/en_short01_gandalf_ring.mp4",
        "title": "Why Gandalf With the One Ring Would Be WORSE Than Sauron",
        "debate": "COMMENT 'GANDALF' or 'SAURON' — who would be the more terrifying Dark Lord?",
        "episode_slug": "part1a",
        "already_posted": [],
    },
    {
        "key": "first_age_quiz_3q",
        "yt_ids": ["wwOGJilf9Cg"],
        "mp4": "style_experiments/StyleD_QuizShort_3FirstAgeQuestions_9x16.mp4",
        "title": "Only 1% of Tolkien Fans Know All 3 First Age Questions!",
        "debate": "COMMENT your score (0/3, 1/3, 2/3, or 3/3) — no cheating!",
        "episode_slug": "part1a",
        "already_posted": [],
    },
    {
        "key": "fall_of_two_lamps",
        "yt_ids": ["gtO1j2TbJv4"],
        "mp4": "road_to_1k_subs/Day03_TwoLampsFall.mp4",
        "title": "The Fall of the Two Lamps — How Melkor Shattered Arda",
        "debate": "Did you know Middle-earth had TWO GIANT LAMPS before the Sun & Moon? Comment YES or NO!",
        "episode_slug": "part1b",
        "already_posted": [],
    },
    {
        "key": "melkor_chained",
        "yt_ids": ["GLZ5B2Y1Sh0"],
        "mp4": "part2_shorts_12/04_S2_LoreCorrection_MelkorChained_2A.mp4",
        "title": "The Time the Gods Chained Morgoth for Three Ages",
        "debate": "Should Manwë have NEVER freed Melkor from Mandos? Comment YES or NO!",
        "episode_slug": "part2a",
        "already_posted": [],
    },
    {
        "key": "oath_of_feanor",
        "yt_ids": ["HiRKOyqcV8U"],
        "mp4": "part3_shorts_12/01_S2_LoreCorrection_OathOfFeanor_3A.mp4",
        "title": "The Oath That Doomed the Entire Elven Race",
        "debate": "Was Fëanor a tragic hero or a cursed villain? Comment HERO or VILLAIN!",
        "episode_slug": "part3a",
        "already_posted": [],
    },
    {
        "key": "music_of_creation",
        "yt_ids": ["1z95YElWia4", "OWWwAyjgaG8", "M6HVRZODhhs"],
        "mp4": "part1_shorts_12/01_S1_CuriosityGap_MusicOfCreation_1A.mp4",
        "title": "How Tolkien's God Sang the Universe Into Existence",
        "debate": "Did you know Middle-earth was literally SUNG into existence? Comment 1–10 for Tolkien's creation myth!",
        "episode_slug": "part1a",
        "already_posted": [],
    },
    {
        "key": "why_ents_exist",
        "yt_ids": ["pg7IUyRoP1g"],
        "mp4": "part1_shorts_12/06_S2_LoreCorrection_WhyEntsExist_1B.mp4",
        "title": "Why the Ents Were Created to Guard the Forests",
        "debate": "Team Treebeard & Ents 🌳 or Team Dwarves ⚒️? Drop your side below!",
        "episode_slug": "part1b",
        "already_posted": [],
    },
    {
        "key": "first_kinslaying",
        "yt_ids": ["S5Tg_zXlmHU"],
        "mp4": "part3_shorts_12/02_S2_LoreCorrection_FirstKinslaying_3A.mp4",
        "title": "The Day Elves Killed Elves at Alqualondë (The First Kinslaying)",
        "debate": "Could the Noldor ever be forgiven after Alqualondë? Comment YES or NO!",
        "episode_slug": "part3a",
        "already_posted": [],
    },
    {
        "key": "feanor_silmarils_vs_ring",
        "yt_ids": ["J6wTJQIK5Q4", "sNPnezRPg2g", "QHywJmfiPAc"],
        "mp4": "road_to_1k_subs/Day05_FeanorAndSilmarils.mp4",
        "title": "Greater Than the One Ring: Fëanor & The Three Silmarils",
        "debate": "Which artifact is more legendary: the SILMARILS or the ONE RING? Comment below!",
        "episode_slug": "part2b",
        "already_posted": [],
    },
    {
        "key": "melkor_rebellion",
        "yt_ids": ["AER3CFcxcL4", "5IcFar_4DNI"],
        "mp4": "road_to_1k_subs/Day02_MelkorRebellion.mp4",
        "title": "Before Sauron: How Melkor Rebelled Against Creation",
        "debate": "Who is the most iconic villain in all of fantasy? Comment below!",
        "episode_slug": "part1a",
        "already_posted": [],
    },
    {
        "key": "flame_imperishable",
        "yt_ids": ["eOZ-2MXzf50"],
        "mp4": "part1_shorts_12/07_S3_SeamlessLoop_FlameImperishable_1A.mp4",
        "title": "The Voice of Ilúvatar & The Secret Fire (Flame Imperishable)",
        "debate": "Did you know Gandalf's 'Servant of the Secret Fire' line refers directly to THIS? Comment YES or NO!",
        "episode_slug": "part1a",
        "already_posted": [],
    },
    {
        "key": "two_trees_and_dwarves",
        "yt_ids": ["wuIAnuQMnpI"],
        "mp4": "road_to_1k_subs/Day04_TwoTreesAndDwarves.mp4",
        "title": "The Two Trees of Valinor & The Awakening of the Dwarves",
        "debate": "Gold (Laurelin) or Silver (Telperion) — which Tree of Valinor is your favorite?",
        "episode_slug": "part1b",
        "already_posted": [],
    },
    {
        "key": "third_theme_broke_melkor",
        "yt_ids": ["_y3Yc02AQOY"],
        "mp4": "part1_shorts_12/02_S1_CuriosityGap_ThirdTheme_1A.mp4",
        "title": "The Secret Third Theme That Broke Melkor",
        "debate": "What is your favorite passage in The Silmarillion? Comment below!",
        "episode_slug": "part1a",
        "already_posted": [],
    },
    {
        "key": "ungoliant_darkness",
        "yt_ids": ["avsNGhDxL0M"],
        "mp4": "part2_shorts_12/03_S1_CuriosityGap_UngoliantDarkness_2B.mp4",
        "title": "Ungoliant: The Void Spider That Terrified Even Morgoth",
        "debate": "Could ANY creature in Middle-earth beat Ungoliant 1v1? Comment your pick!",
        "episode_slug": "part2b",
        "already_posted": [],
    },
    {
        "key": "elves_awake",
        "yt_ids": ["OQvrrDkTb2c"],
        "mp4": "part2_shorts_12/01_S1_CuriosityGap_ElvesAwake_2A.mp4",
        "title": "The First Time the Elves Opened Their Eyes Beneath the Stars",
        "debate": "Noldor, Vanyar, or Teleri — which Elven kindred would you join?",
        "episode_slug": "part2a",
        "already_posted": [],
    },
    {
        "key": "tom_bombadil_ring_unpub",
        "yt_ids": ["ZWZb2W5n-ZM"],
        "mp4": "global_shorts_kit/en/en_short04_tom_bombadil_ring.mp4",
        "title": "Why the One Ring Had ZERO Power Over Tom Bombadil",
        "debate": "Who do YOU think Tom Bombadil truly is? Drop your best Tolkien theory below!",
        "episode_slug": "part1a",
        "already_posted": [],
    },
    {
        "key": "elvish_01_elen_sila",
        "yt_ids": ["OYVpzTyeuds"],
        "mp4": "viral_templates_elvish_shorts/elvish01_elen_sila_quenya.mp4",
        "title": "What 'Elen Síla Lúmenn' Omentielvo' ACTUALLY Means in Real Elvish",
        "debate": "Can you pronounce 'Elen síla lúmenn' omentielvo' on the first try? Practice free at chroniclesofarda.com/languages!",
        "episode_slug": "languages",
        "already_posted": [],
    },
    {
        "key": "elvish_02_aure_entuluva",
        "yt_ids": ["lYGwPPPxjwE"],
        "mp4": "viral_templates_elvish_shorts/elvish02_aure_entuluva_hurin.mp4",
        "title": "The Most Badass Elvish Battle Cry Tolkien Ever Wrote: 'Aurë Entuluva!'",
        "debate": "Is Húrin's 70-troll last stand the greatest moment in fantasy literature? Comment YES or NO!",
        "episode_slug": "languages",
        "already_posted": [],
    },
    {
        "key": "elvish_03_elbereth",
        "yt_ids": ["qpvWeYcv89E"],
        "mp4": "viral_templates_elvish_shorts/elvish03_elbereth_gilthoniel.mp4",
        "title": "Why the Nazgûl Literally Fled From These 3 Elvish Words ('A Elbereth Gilthoniel')",
        "debate": "Did you know Elbereth is Varda, Queen of the Stars who terrified Morgoth? Comment YES or NO!",
        "episode_slug": "languages",
        "already_posted": [],
    },
    {
        "key": "elvish_04_baruk_khazad",
        "yt_ids": ["pBT2XEf2Bik"],
        "mp4": "viral_templates_elvish_shorts/elvish04_baruk_khazad_dwarvish.mp4",
        "title": "The Secret Dwarvish War Cry No Outsider Was Allowed to Learn ('Baruk Khazâd!')",
        "debate": "Should the Dwarves have shared Khuzdul with the Elves? Comment YES or NO!",
        "episode_slug": "languages",
        "already_posted": [],
    },
    {
        "key": "elvish_05_mellon",
        "yt_ids": ["w70mEAG-JMA"],
        "mp4": "viral_templates_elvish_shorts/elvish05_mellon_moria_riddle.mp4",
        "title": "Why 'Mellon' Wasn't Even a Password — The Sindarin Secret of Moria",
        "debate": "Did you know Celebrimbor carved the Doors of Durin during the Golden Age of Elf-Dwarf friendship?",
        "episode_slug": "languages",
        "already_posted": [],
    },
]


def load_ledger() -> dict:
    if os.path.exists(LEDGER_PATH):
        with open(LEDGER_PATH) as f:
            return json.load(f)
    return {"updated_at": "", "shorts": {}}


def save_ledger(data: dict):
    data["updated_at"] = datetime.now(timezone.utc).isoformat()
    os.makedirs(os.path.dirname(LEDGER_PATH), exist_ok=True)
    with open(LEDGER_PATH, "w") as f:
        json.dump(data, f, indent=2)


def sync_ledger() -> dict:
    ledger = load_ledger()
    shorts = ledger.setdefault("shorts", {})
    for item in KNOWN_SHORTS_MAP:
        k = item["key"]
        mp4_abs = os.path.join(BASE_REL, item["mp4"])
        exists = os.path.exists(mp4_abs)
        cur = shorts.get(k, {})
        posted = dict(cur.get("posted", {}))
        for p in item.get("already_posted", []):
            posted.setdefault(p, {"status": "live", "url": "prior_wave"})
        shorts[k] = {
            "key": k,
            "yt_ids": item["yt_ids"],
            "mp4_rel": item["mp4"],
            "mp4_exists": exists,
            "mp4_mb": round(os.path.getsize(mp4_abs) / (1024 * 1024), 2) if exists else 0,
            "title": item["title"],
            "debate": item["debate"],
            "episode_slug": item["episode_slug"],
            "posted": posted,
        }
    save_ledger(ledger)
    return ledger


def get_bluesky_creds():
    # Pull live Bluesky ATProto credentials directly from Cloud Studio D1 (never printed or logged)
    cmd = [
        "npx", "wrangler", "d1", "execute", "movietime-studio-db", "--remote", "--json",
        "--command",
        "SELECT api_key, api_secret, default_voice_or_avatar, base_url FROM api_providers WHERE provider_id = 'bluesky_atproto' LIMIT 1;",
    ]
    out = subprocess.check_output(cmd, cwd=os.path.join(ROOT, "studio-cloud"), stderr=subprocess.DEVNULL).decode()
    rows = json.loads(out)[0]["results"]
    if not rows:
        raise RuntimeError("No bluesky_atproto credentials found in Cloud Studio D1")
    r = rows[0]
    handle = (r.get("default_voice_or_avatar") or r.get("api_key") or "chroniclesofardatv.bsky.social").strip()
    app_pw = (r.get("api_secret") or r.get("api_key") or "").strip()
    base_url = (r.get("base_url") or "https://bsky.social").strip()
    if not app_pw:
        raise RuntimeError("Bluesky app password empty in D1")
    return handle, app_pw, base_url


def post_bluesky_batch(limit: int, require_review: bool = True):
    from social_auto_poster import post_via_bluesky
    from video_preupload_qa_gate import check_before_upload

    ledger = sync_ledger()
    handle, app_pw, base_url = get_bluesky_creds()
    posted_count = 0

    for item in KNOWN_SHORTS_MAP:
        if posted_count >= limit:
            break
        k = item["key"]
        entry = ledger["shorts"][k]
        if "bluesky" in entry.get("posted", {}):
            continue
        if not entry["mp4_exists"]:
            print(f"SKIP {k}: MP4 missing")
            continue
        mp4_abs = os.path.join(BASE_REL, entry["mp4_rel"])
        if require_review:
            gate = check_before_upload(mp4_abs, title=entry["title"], platform="bluesky", auto_stage_unlisted=False)
            if not gate["canPublishPublic"]:
                print(f"HOLD [{k}] awaiting human review ({gate['reviewStatus']}) | QA sheet: {gate['filmstripPath']}")
                continue
        ep_slug = entry["episode_slug"]
        link = f"https://chroniclesofarda.com/go/bsky/{ep_slug}"
        caption = (
            f"⚔️ {entry['title']}\n\n"
            f"{entry['debate']}\n\n"
            f"▶ Full Episode + 🎁 $500+ Giveaway: {link}\n"
            f"#Tolkien #Silmarillion #LOTR"
        )
        print(f"Uploading native video to Bluesky [{k}] ({entry['mp4_mb']}MB)...")
        res = post_via_bluesky(handle, app_pw, base_url, caption, link, media_url=mp4_abs)
        entry.setdefault("posted", {})["bluesky"] = {
            "status": "live",
            "url": res.get("postUrl", ""),
            "videoAttached": bool(res.get("videoAttached")),
            "posted_at": datetime.now(timezone.utc).isoformat(),
        }
        save_ledger(ledger)
        print(f"  BSKY_SHORT_LIVE [{k}] video={res.get('videoAttached')} -> {res.get('postUrl')}")
        posted_count += 1
        time.sleep(2)
    print(f"BLUESKY_SHORTS_POSTED: {posted_count}")


def comment_top_youtube_shorts(limit: int = 12):
    from google.oauth2.credentials import Credentials
    from google.auth.transport.requests import Request
    from googleapiclient.discovery import build

    token_path = os.path.join(ROOT, "youtube_token.json")
    creds = Credentials.from_authorized_user_file(token_path)
    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        with open(token_path, "w") as f:
            f.write(creds.to_json())
    yt = build("youtube", "v3", credentials=creds)

    ch = yt.channels().list(part="id,contentDetails", mine=True).execute()["items"][0]
    my_ch_id = ch["id"]
    uploads_pl = ch["contentDetails"]["relatedPlaylists"]["uploads"]

    vids = []
    tok = None
    while True:
        r = yt.playlistItems().list(part="contentDetails", playlistId=uploads_pl, maxResults=50, pageToken=tok).execute()
        vids.extend([it["contentDetails"]["videoId"] for it in r.get("items", [])])
        tok = r.get("nextPageToken")
        if not tok:
            break

    def parse_dur(iso):
        m = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", iso or "")
        if not m:
            return 0
        return int(m.group(1) or 0) * 3600 + int(m.group(2) or 0) * 60 + int(m.group(3) or 0)

    shorts = []
    for i in range(0, len(vids), 50):
        resp = yt.videos().list(part="snippet,contentDetails,statistics,status", id=",".join(vids[i:i+50])).execute()
        for it in resp.get("items", []):
            dur = parse_dur(it["contentDetails"].get("duration"))
            if dur <= 180 and it["status"].get("privacyStatus") == "public":
                shorts.append({
                    "id": it["id"],
                    "title": it["snippet"]["title"],
                    "views": int(it["statistics"].get("viewCount", 0)),
                })

    shorts.sort(key=lambda x: -x["views"])
    added = 0
    for s in shorts[:limit]:
        vid = s["id"]
        # Check if channel already commented with giveaway CTA
        try:
            threads = yt.commentThreads().list(part="snippet", videoId=vid, maxResults=20).execute().get("items", [])
        except Exception as e:
            print(f"  Skip {vid} comments check error: {e}")
            continue
        has_giveaway_comment = False
        for th in threads:
            top = th["snippet"]["topLevelComment"]["snippet"]
            if top.get("authorChannelId", {}).get("value") == my_ch_id and "giveaway" in (top.get("textOriginal") or "").lower():
                has_giveaway_comment = True
                break
        if has_giveaway_comment:
            print(f"  OK {vid} ({s['views']} views) already has Giveaway CTA comment")
            continue
        text = (
            "🎁 MONTHLY $500+ TOLKIEN COLLECTOR GIVEAWAY + FREE 17-PAGE FIRST AGE ART BOOK!\n"
            "1️⃣ Subscribe to @ChroniclesOfArdaTV (+5 tickets)\n"
            "2️⃣ Reply to this comment with your favorite Middle-earth character (+4 tickets)\n"
            "3️⃣ Claim your FREE Illustrated Art Book & multiply your tickets here 👉 https://chroniclesofarda.com/go/yt/giveaway\n\n"
            "🗺️ Explore our interactive Arda Map, 8-Language Elvish Academy & All 7 Full Animated Episodes 👉 https://chroniclesofarda.com/go/yt"
        )
        try:
            yt.commentThreads().insert(
                part="snippet",
                body={
                    "snippet": {
                        "videoId": vid,
                        "topLevelComment": {"snippet": {"textOriginal": text}},
                    }
                },
            ).execute()
            print(f"  YT_COMMENT_ADDED {vid} ({s['views']} views) | {s['title'][:52]}")
            added += 1
            time.sleep(0.6)
        except Exception as e:
            print(f"  ERR commenting on {vid}: {e}")
    print(f"YT_GIVEAWAY_COMMENTS_ADDED: {added}")


def mark_posted(key: str, platform: str, url: str):
    ledger = sync_ledger()
    if key not in ledger["shorts"]:
        raise SystemExit(f"Unknown key: {key}")
    ledger["shorts"][key].setdefault("posted", {})[platform] = {
        "status": "live",
        "url": url,
        "posted_at": datetime.now(timezone.utc).isoformat(),
    }
    save_ledger(ledger)
    print(f"MARKED {key} on {platform} -> {url}")


def print_summary():
    ledger = sync_ledger()
    plats = ["bluesky", "tiktok", "instagram", "facebook", "x", "pinterest", "reddit"]
    print(f"Shorts in ledger: {len(ledger['shorts'])}")
    for k, s in ledger["shorts"].items():
        done = [p for p in plats if p in s.get("posted", {})]
        print(f"  {k:26s} | mp4={'OK' if s['mp4_exists'] else 'NO'} ({s['mp4_mb']:4.1f}MB) | {len(done)}/7 {done}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--summary", action="store_true")
    ap.add_argument("--post-bluesky", type=int, default=0)
    ap.add_argument("--comment-yt", type=int, default=0)
    ap.add_argument("--mark", nargs=3, metavar=("KEY", "PLATFORM", "URL"))
    args = ap.parse_args()
    if args.mark:
        mark_posted(*args.mark)
    if args.post_bluesky > 0:
        post_bluesky_batch(args.post_bluesky)
    if args.comment_yt > 0:
        comment_top_youtube_shorts(args.comment_yt)
    if args.summary or not (args.mark or args.post_bluesky or args.comment_yt):
        print_summary()
