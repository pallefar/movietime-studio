#!/usr/bin/env python3
"""Upload Part 3A, 3B, 3C to YouTube with high-CTR titles, viral thumbnails, English SRT captions, and Series Playlist links."""
import json
from pathlib import Path
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

ROOT = Path("/Users/te451223/Downloads/movie time")
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
STATE_F = REL / "part3_uploaded_state.json"
state = json.loads(STATE_F.read_text()) if STATE_F.exists() else {}

creds = Credentials.from_authorized_user_file(str(ROOT / "youtube_token.json"))
yt = build("youtube", "v3", credentials=creds)

SERIES_PL = "PLZKDzNUQJEVY"

PARTS = [
    (
        "part3a",
        REL / "part3a_flight_of_the_noldor/The_Silmarillion_Part_3A_Flight_of_the_Noldor_1080p.mp4",
        REL / "part3a_flight_of_the_noldor/thumbnail_1280x720.jpg",
        REL / "part3a_flight_of_the_noldor/subtitles_en.srt",
        "The Oath of Fëanor & The First Kinslaying of the Elves (The Silmarillion Illustrated · Part 3A)",
        """Witness the darkest turning point of J.R.R. Tolkien's First Age — Fëanor's terrible Oath, the First Kinslaying at Alqualondë, the Doom of Mandos, the Burning of the White Ships at Losgar, and Fingolfin's crossing of the Grinding Ice (Helcaraxë).

🎬 WATCH THE COMPLETE ILLUSTRATED SERIES:
• Part 1A (Creation of Arda): https://youtu.be/tN6g2emuL1U
• Part 1B (The Two Trees & Dwarves): https://youtu.be/H4-16R375VQ
• Part 2A (Awakening of the Elves): https://youtu.be/-5O4ggfSyQU
• Part 2B (Fëanor & The Silmarils): https://youtu.be/NFRji8Hzvq4
• 3-Hour Sleep & Study Edition: https://youtu.be/LuJ-OlYzOlI

🛍️ OFFICIAL CHRONICLES OF ARDA APPAREL & STARLIGHT JEWELRY:
https://shop.chroniclesofarda.com

#TheSilmarillion #Feanor #Kinslaying #TolkienLore #LordOfTheRings #MiddleEarth #ChroniclesOfArda""",
        ["The Silmarillion", "Feanor", "Oath of Feanor", "Kinslaying", "Helcaraxe", "Fingolfin", "Tolkien lore", "Lord of the Rings", "Chronicles of Arda"],
    ),
    (
        "part3b",
        REL / "part3b_sindar_sun_moon_men/The_Silmarillion_Part_3B_Sun_Moon_and_Men_1080p.mp4",
        REL / "part3b_sindar_sun_moon_men/thumbnail_1280x720.jpg",
        REL / "part3b_sindar_sun_moon_men/subtitles_en.srt",
        "How the Sun, Moon & Mortal Men Were Born (The Silmarillion Illustrated · Part 3B)",
        """Explore the hidden realm of Doriath and the Girdle of Melian, the creation of the Sun and Moon from the last glowing fruit and flower of the Two Trees, the Hiding of Valinor, and the first sunrise when Mortal Men awakened in Hildórien.

🎬 WATCH THE COMPLETE ILLUSTRATED SERIES:
• Part 1A: https://youtu.be/tN6g2emuL1U
• Part 1B: https://youtu.be/H4-16R375VQ
• Part 2A: https://youtu.be/-5O4ggfSyQU
• Part 2B: https://youtu.be/NFRji8Hzvq4

🛍️ OFFICIAL CHRONICLES OF ARDA APPAREL & STARLIGHT JEWELRY:
https://shop.chroniclesofarda.com

#TheSilmarillion #SunAndMoon #AwakeningOfMen #Doriath #TolkienLore #LordOfTheRings #ChroniclesOfArda""",
        ["The Silmarillion", "Sun and Moon Tolkien", "Awakening of Men", "Doriath", "Thingol", "Melian", "Tolkien lore", "Lord of the Rings"],
    ),
    (
        "part3c",
        REL / "part3c_return_of_the_noldor/The_Silmarillion_Part_3C_Return_of_the_Noldor_1080p.mp4",
        REL / "part3c_return_of_the_noldor/thumbnail_1280x720.jpg",
        REL / "part3c_return_of_the_noldor/subtitles_en.srt",
        "The Death of Fëanor & The Return of the Noldor (The Silmarillion Illustrated · Part 3C)",
        """The Noldor return in fire and steel to Middle-earth: the Battle-Under-Stars (Dagor-nuin-Giliath), Fëanor's final stand against Gothmog and the Balrogs, Fingon's heroic rescue of Maedhros from Thangorodrim, and the beginning of the 400-year Siege of Angband.

🎬 WATCH THE COMPLETE ILLUSTRATED SERIES:
• Part 1A: https://youtu.be/tN6g2emuL1U
• Part 1B: https://youtu.be/H4-16R375VQ
• Part 2A: https://youtu.be/-5O4ggfSyQU
• Part 2B: https://youtu.be/NFRji8Hzvq4

🛍️ OFFICIAL CHRONICLES OF ARDA APPAREL & STARLIGHT JEWELRY:
https://shop.chroniclesofarda.com

#TheSilmarillion #DeathOfFeanor #Balrogs #Angband #Fingolfin #TolkienLore #LordOfTheRings #ChroniclesOfArda""",
        ["The Silmarillion", "Death of Feanor", "Gothmog", "Balrogs", "Maedhros", "Siege of Angband", "Tolkien lore", "Lord of the Rings"],
    ),
]

for key, mp4, thumb, srt, title, desc, tags in PARTS:
    if key in state:
        print(f"Already uploaded {key}: https://youtu.be/{state[key]}")
        continue
    try:
        media = MediaFileUpload(str(mp4), mimetype="video/mp4", chunksize=32 * 1024 * 1024, resumable=True)
        req = yt.videos().insert(
            part="snippet,status",
            body={
                "snippet": {"title": title[:100], "description": desc, "tags": tags, "categoryId": "24", "defaultLanguage": "en-GB", "defaultAudioLanguage": "en-GB"},
                "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": False},
            },
            media_body=media,
        )
        resp = None
        while resp is None:
            st, resp = req.next_chunk()
            if st:
                print(f"  {key} upload {int(st.progress()*100)}%", flush=True)
        vid = resp["id"]
        state[key] = vid
        STATE_F.write_text(json.dumps(state, indent=2))
        print(f"PUBLISHED [{key}]: https://youtu.be/{vid}", flush=True)
        yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(thumb), mimetype="image/jpeg")).execute()
        yt.captions().insert(
            part="snippet",
            body={"snippet": {"videoId": vid, "language": "en", "name": "English", "isDraft": False}},
            media_body=MediaFileUpload(str(srt), mimetype="application/octet-stream", resumable=False),
        ).execute()
        yt.playlistItems().insert(
            part="snippet",
            body={"snippet": {"playlistId": SERIES_PL, "resourceId": {"kind": "youtube#video", "videoId": vid}}},
        ).execute()
        print(f"  -> Thumbnail + English SRT + Playlist done for {key}!", flush=True)
    except Exception as e:
        print(f"QUOTA/ERROR on [{key}]: {e}", flush=True)
        break
