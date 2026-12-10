#!/usr/bin/env python3
"""
Official YouTube Data API v3 Uploader for Chronicles of Arda (MovieTime Studio).
Automates:
  - Resumable 1080p MP4 uploads (Unlisted by default)
  - Main 1280x720 thumbnail uploads
  - Playlist assignment
  - 14+ localized Titles & Descriptions
  - All 15 .srt subtitle track uploads per video

Usage:
  local_engines/kokoro-venv/bin/python scripts/youtube_upload.py sync-part1a
  local_engines/kokoro-venv/bin/python scripts/youtube_upload.py upload-part1b
  local_engines/kokoro-venv/bin/python scripts/youtube_upload.py all-part1
"""
import argparse
import json
import os
import sys
import time
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload

ROOT = Path("/Users/te451223/Downloads/movie time")
SECRETS_FILE = ROOT / "youtube_client_secrets.json"
TOKEN_FILE = ROOT / "youtube_token.json"
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
DIR_1A = REL / "part1a_ainulindale_valaquenta"
DIR_1B = REL / "part1b_beginning_of_days"
PART1A_VIDEO_ID = "tN6g2emuL1U"

SCOPES = [
    "https://www.googleapis.com/auth/youtube.force-ssl",
    "https://www.googleapis.com/auth/youtube.upload",
]

# Folder code -> (YouTube BCP-47 caption/localization language code, Caption display name)
CAPTION_LANGS = [
    ("en-uk", "en-GB", "English (UK)"),
    ("en-ie", "en-IE", "English (Ethereal Female)"),
    ("es", "es", "Español"),
    ("fr", "fr", "Français"),
    ("de", "de", "Deutsch"),
    ("pt", "pt-BR", "Português (Brasil)"),
    ("it", "it", "Italiano"),
    ("ja", "ja", "日本語"),
    ("zh", "zh-Hans", "中文（简体）"),
    ("hi", "hi", "हिन्दी"),
    ("ko", "ko", "한국어"),
    ("ru", "ru", "Русский"),
    ("ar", "ar", "العربية"),
    ("pl", "pl", "Polski"),
    ("nl", "nl", "Nederlands"),
]

PART1B_LOCALIZATIONS = {
    "en-IE": {
        "title": "The Silmarillion Illustrated — Part 1B: Of the Beginning of Days (Ethereal Female Narrator)",
        "description": "Experience J.R.R. Tolkien's The Silmarillion (Of the Beginning of Days & Aulë and Yavanna) narrated by our Ethereal Female Narrator. Switch narrators under Settings → Audio track.",
    },
    "es": {
        "title": "El Silmarillion Ilustrado — Parte 1B: Del Principio de los Días y los Dos Árboles de Valinor",
        "description": "Los Valar dan forma a la Primera Edad de Arda: las Dos Lámparas, el nacimiento de los Dos Árboles de Valinor (Laurelin y Telperion) y la creación secreta de los Enanos por Aulë.",
    },
    "fr": {
        "title": "Le Silmarillion Illustré — Partie 1B : Au Commencement des Jours et les Deux Arbres de Valinor",
        "description": "Les Valar façonnent le Premier Âge d'Arda : les Deux Lampes, l'éveil des Deux Arbres de Valinor (Laurelin et Telperion) et la création secrète des Nains par Aulë.",
    },
    "de": {
        "title": "Das Silmarillion Illustriert — Teil 1B: Vom Anfang der Tage & Die Zwei Bäume von Valinor",
        "description": "Die Valar formen das Erste Zeitalter Ardas: die Zwei Lampen, das Erblühen der Zwei Bäume von Valinor (Laurelin und Telperion) und Aulës geheime Erschaffung der Zwerge.",
    },
    "pt-BR": {
        "title": "O Silmarillion Ilustrado — Parte 1B: Do Princípio dos Dias e as Duas Árvores de Valinor",
        "description": "Os Valar moldam a Primeira Era de Arda: as Duas Lâmpadas, o despertar das Duas Árvores de Valinor (Laurelin e Telperion) e a criação secreta dos Anões por Aulë.",
    },
    "it": {
        "title": "Il Silmarillion Illustrato — Parte 1B: Dell'Inizio dei Giorni e i Due Alberi di Valinor",
        "description": "I Valar plasmano la Prima Era di Arda: le Due Lampade, il risveglio dei Due Alberi di Valinor (Laurelin e Telperion) e la creazione segreta dei Nani da parte di Aulë.",
    },
    "ja": {
        "title": "シルマリルの物語 イラスト版 — パート1B：日々の始まりとヴァリノールの二本の木",
        "description": "ヴァラールがアルダの第一紀を形作る——二つの灯火、黄金の木ラウレリンと白銀の木テルペリオンの誕生、そしてアウレによるドワーフの創造。",
    },
    "zh-Hans": {
        "title": "精灵宝钻 插画电影版 — 第1B集：创世之初与维林诺双圣树",
        "description": "维拉塑造阿尔达第一纪元：两盏巨灯、维林诺双圣树（劳瑞林与泰尔佩瑞安）的诞生，以及奥力秘密创造矮人一族。",
    },
    "hi": {
        "title": "द सिल्मारिलियन इलस्ट्रेटेड — भाग 1B: दिनों की शुरुआत और वालिनोर के दो वृक्ष",
        "description": "वालार आर्दा के प्रथम युग को आकार देते हैं: दो महादीप, वालिनोर के दो वृक्ष (लॉरेलिन और टेल्पेरियन) और औले द्वारा बौनों की रचना।",
    },
    "ko": {
        "title": "실마릴리온 일러스트 — 파트 1B: 태초의 날들과 발리노르의 두 나무",
        "description": "발라들이 아르다의 제1시대를 빚어냅니다. 두 등불, 발리노르의 황금과 은빛 두 나무(라우렐린과 텔페리온), 그리고 아울레의 난쟁이 창조.",
    },
    "ru": {
        "title": "Сильмариллион Иллюстрированный — Часть 1B: О Начале Дней и Два Древа Валинора",
        "description": "Валар созидают Первую Эпоху Арды: Два Светильника, рождение Двух Древ Валинора (Лаурелин и Тельперион) и тайное сотворение гномов Аулэ.",
    },
    "ar": {
        "title": "السيلماريليون المصوّر — الجزء 1B: بداية الأيام وشجرتا فالينور",
        "description": "يشكّل الفالار العصر الأول لأردا: المصباحان العظيمان، ميلاد شجرتي فالينور (لوريلين وتلبيريون)، وخلق الأقزام السري على يد أولي.",
    },
    "pl": {
        "title": "Silmarillion Ilustrowany — Część 1B: O Początku Dni i Dwa Drzewa Valinoru",
        "description": "Valarowie kształtują Pierwszą Erę Ardy: Dwie Latarnie, narodziny Dwóch Drzew Valinoru (Laurelin i Telperion) oraz tajemne stworzenie krasnoludów przez Aulëgo.",
    },
    "nl": {
        "title": "De Silmarillion Geïllustreerd — Deel 1B: Het Begin der Dagen & De Twee Bomen van Valinor",
        "description": "De Valar vormen het Eerste Tijdperk van Arda: de Twee Lampen, de geboorte van de Twee Bomen van Valinor (Laurelin en Telperion) en Aulë's geheime schepping van de Dwergen.",
    },
}

PART1B_TITLE = "The Silmarillion Illustrated — Part 1B: Of the Beginning of Days & The Two Trees of Valinor"
PART1B_DESCRIPTION = """The Valar shape the First Age of Arda: raising the Two Lamps of Illuin and Ormal, surviving Melkor's shattering of the Spring of Arda, and awakening the radiant Two Trees of Valinor — Laurelin and Telperion — before Aulë secretly crafts the Fathers of the Dwarves beneath the mountains.

CHOOSE YOUR NARRATOR:
Click Settings → Audio track to switch between our British Male Chronicler and Ethereal Female Narrator (plus translated captions & audio tracks)!

CHAPTERS:
00:00 Opening Title Sequence — Chronicles of Arda (Part 1B)
00:18 Chapter III: Of the Beginning of Days
00:21 The First War & The Coming of Tulkas
04:43 The Two Lamps & The Spring of Arda
09:15 The Fall of the Lamps & The Founding of Valinor
13:47 The Singing of the Two Trees — Telperion & Laurelin
18:10 The Reckoning of Time & The Darkening of Middle-earth
25:05 Chapter IV: Of Aulë and Yavanna
25:09 The Secret Creation of the Dwarves
29:58 Ilúvatar's Mercy & The Sleep Beneath the Stone
34:20 Yavanna's Prayer & The Shepherds of the Trees (The Ents)
37:36 Closing Credits — Part I

WATCH PART 1A (Ainulindalë & Valaquenta): https://youtu.be/tN6g2emuL1U

---
Based on the legendarium of J.R.R. Tolkien. Independent illustrated fan adaptation created with custom artwork, original orchestral music, and neural narration.
#TheSilmarillion #Tolkien #TwoTreesOfValinor #Valinor #Dwarves #Ents #MiddleEarth"""

PART1B_TAGS = [
    "The Silmarillion", "Tolkien", "J.R.R. Tolkien", "Middle-earth",
    "Two Trees of Valinor", "Valinor", "Aule and Yavanna", "Dwarves",
    "Ents", "Morgoth", "Melkor", "First Age", "Tolkien Lore", "illustrated audiobook",
]


def get_youtube_service():
    creds = None
    if TOKEN_FILE.exists():
        creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            if not SECRETS_FILE.exists():
                sys.exit(f"Missing {SECRETS_FILE}")
            flow = InstalledAppFlow.from_client_secrets_file(str(SECRETS_FILE), SCOPES)
            print("\n>>> Opening browser for Google OAuth — please select 'Chronicles of Arda' and click Allow! <<<\n", flush=True)
            creds = flow.run_local_server(port=0, prompt="select_account")
        TOKEN_FILE.write_text(creds.to_json(), encoding="utf-8")
        os.chmod(TOKEN_FILE, 0o600)
    yt = build("youtube", "v3", credentials=creds)
    ch = yt.channels().list(part="snippet", mine=True).execute()
    items = ch.get("items", [])
    if items:
        sn = items[0]["snippet"]
        print(f"Authenticated as YouTube Channel: {sn['title']} (id={items[0]['id']})", flush=True)
    return yt


def upload_thumbnail(yt, video_id: str, thumb_path: Path):
    if not thumb_path.exists():
        print(f"  [WARN] Missing thumbnail {thumb_path}", flush=True)
        return
    try:
        yt.thumbnails().set(
            videoId=video_id,
            media_body=MediaFileUpload(str(thumb_path), mimetype="image/jpeg"),
        ).execute()
        print(f"  [THUMB] Uploaded {thumb_path.name} to {video_id}", flush=True)
    except HttpError as e:
        print(f"  [THUMB WARN] Could not set thumbnail via API (new channels may need phone verification for custom thumbnails): {e.reason}", flush=True)


def upload_all_captions(yt, video_id: str, video_dir: Path):
    existing = yt.captions().list(part="snippet", videoId=video_id).execute()
    existing_langs = {
        (item["snippet"]["language"], item["snippet"].get("trackKind", ""))
        for item in existing.get("items", [])
    }
    print(f"  Existing captions on {video_id}: {len(existing_langs)}", flush=True)

    uploaded = 0
    for folder_code, bcp47, display_name in CAPTION_LANGS:
        srt_path = video_dir / "languages" / folder_code / "subtitles.srt"
        if not srt_path.exists():
            continue
        if (bcp47, "standard") in existing_langs:
            print(f"  [CC] Skipping {bcp47} (already exists)", flush=True)
            continue
        try:
            body = {
                "snippet": {
                    "videoId": video_id,
                    "language": bcp47,
                    "name": display_name,
                    "isDraft": False,
                }
            }
            media = MediaFileUpload(str(srt_path), mimetype="application/octet-stream", resumable=True)
            yt.captions().insert(part="snippet", body=body, media_body=media).execute()
            uploaded += 1
            print(f"  [CC] Uploaded {bcp47} ({display_name})", flush=True)
        except HttpError as e:
            print(f"  [CC WARN] {bcp47}: {e.reason}", flush=True)
    print(f"  Captions complete: {uploaded} new .srt tracks uploaded to {video_id}.", flush=True)


def find_or_create_playlist(yt, title: str) -> str | None:
    res = yt.playlists().list(part="snippet", mine=True, maxResults=50).execute()
    for it in res.get("items", []):
        if title.lower() in it["snippet"]["title"].lower():
            return it["id"]
    return None


def sync_part1a(yt):
    print(f"\n=== SYNCING PART 1A ({PART1A_VIDEO_ID}) ===", flush=True)
    upload_thumbnail(yt, PART1A_VIDEO_ID, DIR_1A / "languages/en-uk/thumbnail_1280x720.jpg")
    upload_all_captions(yt, PART1A_VIDEO_ID, DIR_1A)


def upload_part1b(yt):
    print("\n=== UPLOADING PART 1B (UNLISTED) ===", flush=True)
    mp4 = DIR_1B / "The_Silmarillion_Part_1B_Of_the_Beginning_of_Days_1080p.mp4"
    body = {
        "snippet": {
            "title": PART1B_TITLE,
            "description": PART1B_DESCRIPTION,
            "tags": PART1B_TAGS,
            "categoryId": "24",  # Entertainment
            "defaultLanguage": "en-GB",
            "defaultAudioLanguage": "en-GB",
        },
        "status": {
            "privacyStatus": "unlisted",
            "selfDeclaredMadeForKids": False,
        },
        "localizations": PART1B_LOCALIZATIONS,
    }
    media = MediaFileUpload(
        str(mp4),
        mimetype="video/mp4",
        chunksize=16 * 1024 * 1024,  # 16 MB resumable chunks
        resumable=True,
    )
    req = yt.videos().insert(part="snippet,status,localizations", body=body, media_body=media)
    resp = None
    last_pct = -1
    t0 = time.time()
    while resp is None:
        status, resp = req.next_chunk()
        if status:
            pct = int(status.progress() * 100)
            if pct != last_pct and (pct % 5 == 0 or pct == 100):
                print(f"  [UPLOAD 1B] {pct}% ({time.time() - t0:.0f}s)", flush=True)
                last_pct = pct

    vid_id = resp["id"]
    print(f"  [UPLOAD 1B] COMPLETE! Video ID: {vid_id} -> https://youtu.be/{vid_id}", flush=True)

    # Add to flagship playlist
    pl_id = find_or_create_playlist(yt, "The Silmarillion")
    if pl_id:
        yt.playlistItems().insert(
            part="snippet",
            body={
                "snippet": {
                    "playlistId": pl_id,
                    "resourceId": {"kind": "youtube#video", "videoId": vid_id},
                }
            },
        ).execute()
        print(f"  [PLAYLIST] Added {vid_id} to playlist {pl_id}", flush=True)

    # Thumbnail & all 15 .srt captions
    upload_thumbnail(yt, vid_id, DIR_1B / "languages/en-uk/thumbnail_1280x720.jpg")
    upload_all_captions(yt, vid_id, DIR_1B)
    return vid_id


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("action", choices=["auth", "sync-part1a", "upload-part1b", "all-part1"])
    args = ap.parse_args()
    yt = get_youtube_service()
    if args.action == "sync-part1a":
        sync_part1a(yt)
    elif args.action == "upload-part1b":
        upload_part1b(yt)
    elif args.action == "all-part1":
        sync_part1a(yt)
        upload_part1b(yt)


if __name__ == "__main__":
    main()
