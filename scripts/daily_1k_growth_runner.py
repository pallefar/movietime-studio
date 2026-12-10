#!/usr/bin/env python3
"""
Road to 1,000 Subscribers — Daily Automated Growth Runner
Publishes 1 Mainstream LOTR Bridge Video + 2 Serialized Cliffhanger Shorts (Days 1..5)
+ 2 Winning S2_LoreCorrection Shorts from Part III per daily YouTube API quota cycle,
and prints a live Road-to-1K Subscriber & Format Performance Scorecard.
"""
import json
import sys
from pathlib import Path
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

ROOT = Path("/Users/te451223/Downloads/movie time")
sys.path.insert(0, str(ROOT / "scripts"))
from ecosystem_links import LONG_FORM_FOOTER, SHORTS_FOOTER  # noqa: E402
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
R1K = REL / "road_to_1k_subs"
STATE_F = R1K / "published_1k_wave.json"
state = json.loads(STATE_F.read_text()) if STATE_F.exists() else {}

creds = Credentials.from_authorized_user_file(str(ROOT / "youtube_token.json"))
yt = build("youtube", "v3", credentials=creds)

SUB_CTA = LONG_FORM_FOOTER
SHORT_CTA = SHORTS_FOOTER

BRIDGES = [
    ("bridge1_gandalf", "Bridge1_GandalfSecretOrigin_1080p.mp4", "Bridge1_thumb.jpg",
     "Where Did Gandalf Actually Come From? (The Secret Origin of Olórin)",
     "Gandalf is older than the Sun and Moon. Discover his true origin as the angelic Maia Olórin in Valinor before he ever sailed to Middle-earth.\n\n▶️ WATCH PART 1A (AINULINDALË & VALAQUENTA): https://youtu.be/tN6g2emuL1U" + SUB_CTA + "#Gandalf #LordOfTheRings #TheSilmarillion #TolkienLore #Olorin",
     ["Gandalf", "Olorin", "Lord of the Rings", "The Silmarillion", "Tolkien lore", "Maiar", "Valinor"]),
    ("bridge2_galadriel", "Bridge2_Galadriel8000Years_1080p.mp4", "Bridge2_thumb.jpg",
     "Why Galadriel Was Already 8,000 Years Old in Lord of the Rings",
     "Before the Sun or Moon existed, Galadriel walked beneath the Two Trees of Valinor, refused Fëanor three times, and crossed the Grinding Ice into Middle-earth.\n\n▶️ WATCH PART 3A (FLIGHT OF THE NOLDOR): https://youtu.be/J90DeyDUs5Q" + SUB_CTA + "#Galadriel #LordOfTheRings #TheSilmarillion #TolkienLore #Feanor",
     ["Galadriel", "Lord of the Rings", "The Silmarillion", "Feanor", "Two Trees", "Tolkien lore"]),
    ("bridge3_balrog", "Bridge3_BalrogFallenAngel_1080p.mp4", "Bridge3_thumb.jpg",
     "Why the Balrog in Moria Was Actually a Fallen Angel (Silmarillion Lore)",
     "Durin's Bane wasn't a mindless monster — Balrogs were Valaraukar, angelic Maiar of fire corrupted by Morgoth before the dawn of time.\n\n▶️ WATCH PART 3C (FËANOR VS THE BALROGS): https://youtu.be/ofrKNpKxs6M" + SUB_CTA + "#Balrog #LordOfTheRings #TheSilmarillion #TolkienLore #Gandalf #Morgoth",
     ["Balrog", "Durin's Bane", "Gandalf", "Lord of the Rings", "The Silmarillion", "Morgoth", "Gothmog"]),
]

DAY_SHORTS = [
    ("day01", "Day01_MusicOfCreation.mp4", "tN6g2emuL1U", "The Entire Silmarillion in 60s — Day 1: How God Sang the Universe #Shorts #Tolkien"),
    ("day02", "Day02_MelkorRebellion.mp4", "tN6g2emuL1U", "The Entire Silmarillion in 60s — Day 2: Before Sauron, Melkor Rebelled #Shorts #Tolkien"),
    ("day03", "Day03_TwoLampsFall.mp4", "H4-16R375VQ", "The Entire Silmarillion in 60s — Day 3: The Fall of the Two Lamps #Shorts #Tolkien"),
    ("day04", "Day04_TwoTreesAndDwarves.mp4", "H4-16R375VQ", "The Entire Silmarillion in 60s — Day 4: The Two Trees & Forbidden Dwarves #Shorts #Tolkien"),
    ("day05", "Day05_FeanorAndSilmarils.mp4", "NFRji8Hzvq4", "The Entire Silmarillion in 60s — Day 5: Greater Than the One Ring #Shorts #Tolkien"),
]

# 1. Print live Road-to-1K Scorecard
ch = yt.channels().list(part="statistics", mine=True).execute()["items"][0]["statistics"]
print(f"=== ROAD TO 1,000 SUBSCRIBERS SCORECARD: {ch.get('subscriberCount','0')} / 1,000 SUBS | {ch.get('videoCount','0')} VIDEOS ===", flush=True)

# 2. Publish next 1 un-published Bridge Video
for key, mp4_fn, thumb_fn, title, desc, tags in BRIDGES:
    if key in state or not (R1K / mp4_fn).exists():
        continue
    resp = yt.videos().insert(
        part="snippet,status",
        body={
            "snippet": {"title": title[:100], "description": desc, "tags": tags, "categoryId": "24", "defaultLanguage": "en-GB", "defaultAudioLanguage": "en-GB"},
            "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": False},
        },
        media_body=MediaFileUpload(str(R1K / mp4_fn), mimetype="video/mp4", resumable=True),
    ).execute()
    vid = resp["id"]
    state[key] = vid
    STATE_F.write_text(json.dumps(state, indent=2))
    print(f"PUBLISHED BRIDGE [{key}]: https://youtu.be/{vid}", flush=True)
    if (R1K / thumb_fn).exists():
        yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(R1K / thumb_fn), mimetype="image/jpeg")).execute()
    break

# 3. Publish next 2 Serialized Cliffhanger Shorts
sent_days = 0
for key, mp4_fn, target_vid, title in DAY_SHORTS:
    if sent_days >= 2:
        break
    if key in state or not (R1K / mp4_fn).exists():
        continue
    desc = f"▶️ WATCH THE FULL ILLUSTRATED FILM: https://youtu.be/{target_vid}" + SHORT_CTA + "\n#Shorts #TheSilmarillion #Tolkien #LordOfTheRings #TolkienLore"
    resp = yt.videos().insert(
        part="snippet,status",
        body={
            "snippet": {"title": title[:100], "description": desc, "tags": ["Shorts", "The Silmarillion", "Tolkien", "Lord of the Rings", "SerializedLore"], "categoryId": "24", "defaultLanguage": "en-GB", "defaultAudioLanguage": "en-GB"},
            "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": False},
        },
        media_body=MediaFileUpload(str(R1K / mp4_fn), mimetype="video/mp4", resumable=True),
    ).execute()
    vid = resp["id"]
    state[key] = {"videoId": vid, "target": target_vid}
    STATE_F.write_text(json.dumps(state, indent=2))
    print(f"PUBLISHED SERIALIZED SHORT [{key}]: https://youtube.com/shorts/{vid} (Related -> {target_vid})", flush=True)
    sent_days += 1
