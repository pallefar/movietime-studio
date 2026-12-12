#!/usr/bin/env python3
"""Upload and publish Part 4A, 4B, 4C publicly to YouTube with viral thumbnails, English SRT captions, chapters, and Series Playlist links."""
import json
import socket
import time
from pathlib import Path
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload

socket.setdefaulttimeout(300)

ROOT = Path(__file__).resolve().parent.parent
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
STATE_F = REL / "part4_uploaded_state.json"
state = json.loads(STATE_F.read_text()) if STATE_F.exists() else {}

creds = Credentials.from_authorized_user_file(str(ROOT / "youtube_token.json"))
yt = build("youtube", "v3", credentials=creds)

SERIES_PL = "PLZKDzNUQJEVY"

SERIES_LINKS = """🎬 WATCH THE COMPLETE ILLUSTRATED SERIES:
• Part 1A (Creation of Arda): https://youtu.be/tN6g2emuL1U
• Part 1B (The Two Trees & Dwarves): https://youtu.be/H4-16R375VQ
• Part 2A (Awakening of the Elves): https://youtu.be/-5O4ggfSyQU
• Part 2B (Fëanor & The Silmarils): https://youtu.be/NFRji8Hzvq4
• Part 3A (Oath of Fëanor & First Kinslaying): https://youtu.be/J90DeyDUs5Q
• Part 3B (Sun, Moon & Mortal Men): https://youtu.be/QU69sfNdflQ
• Part 3C (Death of Fëanor & Return of the Noldor): https://youtu.be/ofrKNpKxs6M
• 3-Hour Sleep & Study Edition: https://youtu.be/LuJ-OlYzOlI

🗺️ Interactive Tolkien Lore, Timeline & 26 Books: https://chroniclesofarda.com
🗣️ Free 8-Language Elvish Academy (Quenya, Sindarin, Khuzdul): https://chroniclesofarda.com/languages
🎁 Free 17-Page Art Book + Monthly Collector Giveaway: https://chroniclesofarda.com/giveaway
🛡️ Official Chronicles of Arda Merch (15% OFF code ARDA15): https://shop.chroniclesofarda.com"""


def load_chapters(folder_name: str) -> str:
    mf = REL / folder_name / "youtube_metadata.json"
    if not mf.exists():
        return ""
    ch = json.loads(mf.read_text()).get("chapters", [])
    return ("\n\nCHAPTERS:\n" + "\n".join(ch)) if ch else ""


PARTS = [
    (
        "part4a",
        REL / "part4a_realms_of_beleriand_gondolin/The_Silmarillion_Part_4A_Realms_of_Beleriand_and_Gondolin_1080p.mp4",
        REL / "part4a_realms_of_beleriand_gondolin/thumbnail_1280x720.jpg",
        REL / "part4a_realms_of_beleriand_gondolin/subtitles_en.srt",
        "The Realms of Beleriand & The Hidden City of Gondolin (The Silmarillion Illustrated · Part 4A)",
        "Journey across the grand Elven kingdoms of First Age Beleriand — Doriath, the subterranean caverns of Nargothrond carved by Finrod Felagund, and Turgon's secret white citadel of Gondolin hidden behind the Encircling Mountains for four hundred years."
        + "\n\n" + SERIES_LINKS
        + load_chapters("part4a_realms_of_beleriand_gondolin")
        + "\n\n#TheSilmarillion #Gondolin #Beleriand #Nargothrond #TolkienLore #LordOfTheRings #MiddleEarth #ChroniclesOfArda",
        ["The Silmarillion", "Gondolin", "Beleriand", "Nargothrond", "Turgon", "Finrod Felagund", "Doriath", "Tolkien lore", "Lord of the Rings", "Chronicles of Arda"],
    ),
    (
        "part4b",
        REL / "part4b_maeglin_and_coming_of_men/The_Silmarillion_Part_4B_Maeglin_and_Coming_of_Men_1080p.mp4",
        REL / "part4b_maeglin_and_coming_of_men/thumbnail_1280x720.jpg",
        REL / "part4b_maeglin_and_coming_of_men/subtitles_en.srt",
        "The Curse of Maeglin & The Coming of Men into Beleriand (The Silmarillion Illustrated · Part 4B)",
        "Discover the tragic fate of Aredhel and the Dark Elf Eöl in Nan Elmoth, the forging of the black meteoric blade Anglachel, Eöl's dying curse upon Maeglin, and the night Finrod Felagund first heard Mortal Men singing around their campfires in Ossiriand."
        + "\n\n" + SERIES_LINKS
        + load_chapters("part4b_maeglin_and_coming_of_men")
        + "\n\n#TheSilmarillion #Maeglin #DarkElf #ComingOfMen #Finrod #Gondolin #TolkienLore #LordOfTheRings #ChroniclesOfArda",
        ["The Silmarillion", "Maeglin", "Eol the Dark Elf", "Aredhel", "Coming of Men", "House of Beor", "House of Hador", "Finrod", "Tolkien lore", "Lord of the Rings", "Chronicles of Arda"],
    ),
    (
        "part4c",
        REL / "part4c_ruin_of_beleriand_fall_of_fingolfin/The_Silmarillion_Part_4C_Fingolfin_vs_Morgoth_1080p.mp4",
        REL / "part4c_ruin_of_beleriand_fall_of_fingolfin/thumbnail_1280x720.jpg",
        REL / "part4c_ruin_of_beleriand_fall_of_fingolfin/subtitles_en.srt",
        "Fingolfin vs. Morgoth: The Fall of the High King (The Silmarillion Illustrated · Part 4C)",
        "The 400-year Siege of Angband shatters in rivers of fire during the Dagor Bragollach (Battle of Sudden Flame) — and High King Fingolfin rides alone to the iron gates of Angband to challenge the Dark Lord Morgoth in single combat with Ringil against Grond."
        + "\n\n" + SERIES_LINKS
        + load_chapters("part4c_ruin_of_beleriand_fall_of_fingolfin")
        + "\n\n#TheSilmarillion #Fingolfin #Morgoth #DagorBragollach #Grond #Ringil #TolkienLore #LordOfTheRings #ChroniclesOfArda",
        ["The Silmarillion", "Fingolfin vs Morgoth", "Fingolfin", "Morgoth", "Dagor Bragollach", "Grond", "Ringil", "Thorondor", "Tolkien lore", "Lord of the Rings", "Chronicles of Arda"],
    ),
]

for key, mp4, thumb, srt, title, desc, tags in PARTS:
    if key in state:
        print(f"Already published {key}: https://youtu.be/{state[key]}", flush=True)
        continue
    try:
        print(f"\nUploading [{key}] ({mp4.stat().st_size // (1024*1024)} MB): {title}", flush=True)
        media = MediaFileUpload(str(mp4), mimetype="video/mp4", chunksize=4 * 1024 * 1024, resumable=True)
        req = yt.videos().insert(
            part="snippet,status",
            body={
                "snippet": {
                    "title": title[:100],
                    "description": desc,
                    "tags": tags,
                    "categoryId": "24",
                    "defaultLanguage": "en-GB",
                    "defaultAudioLanguage": "en-GB",
                },
                "status": {
                    "privacyStatus": "public",
                    "selfDeclaredMadeForKids": False,
                },
            },
            media_body=media,
        )
        resp = None
        last_pct = -5
        retry = 0
        while resp is None:
            try:
                st, resp = req.next_chunk(num_retries=3)
                retry = 0
                if st:
                    pct = int(st.progress() * 100)
                    if pct >= last_pct + 5 or pct == 100:
                        print(f"  {key} upload {pct}%", flush=True)
                        last_pct = pct
            except (TimeoutError, OSError, HttpError) as e:
                if isinstance(e, HttpError) and e.resp.status not in (500, 502, 503, 504):
                    raise
                retry += 1
                if retry > 8:
                    raise
                wait = min(30, 2 ** retry)
                print(f"  [RETRY {retry}/8] transient error on {key}: {e} (waiting {wait}s)...", flush=True)
                time.sleep(wait)
        vid = resp["id"]
        state[key] = vid
        STATE_F.write_text(json.dumps(state, indent=2))
        print(f"✅ PUBLISHED PUBLIC [{key}]: https://youtu.be/{vid}", flush=True)

        yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(thumb), mimetype="image/jpeg")).execute()
        print(f"  -> Custom viral thumbnail set for {key}", flush=True)

        try:
            yt.captions().insert(
                part="snippet",
                body={"snippet": {"videoId": vid, "language": "en", "name": "English", "isDraft": False}},
                media_body=MediaFileUpload(str(srt), mimetype="application/octet-stream", resumable=False),
            ).execute()
            print(f"  -> English SRT captions uploaded for {key}", flush=True)
        except Exception as ce:
            print(f"  [WARN] Captions for {key}: {ce}", flush=True)

        try:
            yt.playlistItems().insert(
                part="snippet",
                body={"snippet": {"playlistId": SERIES_PL, "resourceId": {"kind": "youtube#video", "videoId": vid}}},
            ).execute()
            print(f"  -> Added {key} to Series Playlist {SERIES_PL}", flush=True)
        except Exception as pe:
            print(f"  [WARN] Playlist for {key}: {pe}", flush=True)

    except Exception as e:
        print(f"ERROR on [{key}]: {e}", flush=True)
        break

print("\n=== PART 4 UPLOAD COMPLETE ===", flush=True)
print(json.dumps(state, indent=2), flush=True)
