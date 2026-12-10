#!/usr/bin/env python3
"""
Uploads the 3 A/B-test Viral Shorts for Part 1A & Part 1B as Unlisted via YouTube Data API v3,
with high-CTR titles, viral #Shorts tags, and direct links back to Part 1A (tN6g2emuL1U) & Part 1B (H4-16R375VQ).
Run after midnight PT YouTube API quota reset:
  local_engines/kokoro-venv/bin/python scripts/upload_shorts_part1.py
"""
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

ROOT = Path("/Users/te451223/Downloads/movie time")
TOKEN_FILE = ROOT / "youtube_token.json"
SHORTS_DIR = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release/part1_shorts"
SCOPES = [
    "https://www.googleapis.com/auth/youtube.force-ssl",
    "https://www.googleapis.com/auth/youtube.upload",
]

SHORTS = [
    {
        "file": "Short_1A_FullBleed_MusicOfCreation_Part1A.mp4",
        "title": "How Tolkien's God Sang the Universe Into Existence #Shorts #Tolkien #TheSilmarillion",
        "description": (
            "Before the Sun, the Moon, or Middle-earth existed, Ilúvatar sang Arda into being.\n\n"
            "▶️ WATCH THE FULL 47-MIN ILLUSTRATED FILM (Part 1A — Ainulindalë & Valaquenta):\n"
            "https://youtu.be/tN6g2emuL1U\n\n"
            "🎧 Available with British Male & Ethereal Female narrators + 13 languages!\n"
            "#Shorts #TheSilmarillion #Tolkien #LordOfTheRings #MiddleEarth #TolkienLore #Fantasy"
        ),
        "tags": ["Shorts", "The Silmarillion", "Tolkien", "Tolkien lore", "Lord of the Rings", "Middle-earth", "Ainulindale", "Iluvatar", "Rings of Power"],
        "target_video": "tN6g2emuL1U",
    },
    {
        "file": "Short_2B_CinemaFramed_TheValar_Part1A.mp4",
        "title": "Before Sauron... There Was Melkor (The First Dark Lord) #Shorts #Tolkien #LOTR",
        "description": (
            "Sauron was only a servant. Meet Melkor (Morgoth) and the Valar who shaped Middle-earth.\n\n"
            "▶️ WATCH THE FULL 47-MIN ILLUSTRATED FILM (Part 1A — Ainulindalë & Valaquenta):\n"
            "https://youtu.be/tN6g2emuL1U\n\n"
            "🎧 Switch narrators & 15 languages in Settings → Audio track!\n"
            "#Shorts #Morgoth #Melkor #Sauron #TheSilmarillion #Tolkien #LordOfTheRings #MiddleEarth"
        ),
        "tags": ["Shorts", "Morgoth", "Melkor", "Sauron", "The Silmarillion", "Tolkien", "Lord of the Rings", "Valar", "Middle-earth", "Rings of Power"],
        "target_video": "tN6g2emuL1U",
    },
    {
        "file": "Short_3C_FullBleed_OriginOfDwarves_Part1B.mp4",
        "title": "Why Were the Dwarves Created in Secret? #Shorts #Tolkien #TheSilmarillion",
        "description": (
            "Aulë couldn't wait for the Elves — so he forged the Seven Fathers of the Dwarves beneath the mountains in secret.\n\n"
            "▶️ WATCH THE FULL 38-MIN ILLUSTRATED FILM (Part 1B — Of the Beginning of Days):\n"
            "https://youtu.be/H4-16R375VQ\n\n"
            "🎧 Watch with British Male or Ethereal Female narrator + 13 languages!\n"
            "#Shorts #Dwarves #TheSilmarillion #Tolkien #LordOfTheRings #MiddleEarth #TolkienLore"
        ),
        "tags": ["Shorts", "Dwarves origin", "Aule", "The Silmarillion", "Tolkien", "Lord of the Rings", "Middle-earth", "Two Trees of Valinor", "Rings of Power"],
        "target_video": "H4-16R375VQ",
    },
]


def main():
    creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)
    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        TOKEN_FILE.write_text(creds.to_json(), encoding="utf-8")
    yt = build("youtube", "v3", credentials=creds)

    for sh in SHORTS:
        p = SHORTS_DIR / sh["file"]
        if not p.exists():
            print("Missing:", p)
            continue
        body = {
            "snippet": {
                "title": sh["title"][:100],
                "description": sh["description"],
                "tags": sh["tags"],
                "categoryId": "24",
                "defaultLanguage": "en-GB",
                "defaultAudioLanguage": "en-GB",
            },
            "status": {
                "privacyStatus": "unlisted",
                "selfDeclaredMadeForKids": False,
            },
        }
        media = MediaFileUpload(str(p), mimetype="video/mp4", resumable=True)
        resp = yt.videos().insert(part="snippet,status", body=body, media_body=media).execute()
        print(f"Uploaded Short: {sh['file']} -> https://youtube.com/shorts/{resp['id']} (link Related Video -> {sh['target_video']})", flush=True)


if __name__ == "__main__":
    main()
