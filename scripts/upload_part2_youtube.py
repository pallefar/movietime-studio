#!/usr/bin/env python3
"""
Uploads Part 2A & Part 2B (Unlisted) to Chronicles of Arda via YouTube Data API v3:
  - 1080p24 MP4s (each opening with its own 18s prestige TV series intro!)
  - 1280x720 custom thumbnails
  - Full Tolkien SEO descriptions, exact chapters, tags, & 14 localized Titles/Descriptions
  - Adds both to 'The Silmarillion — Complete Illustrated Series' & 'The Silmarils & The Flight of the Noldor'
  - Uploads English .srt captions
  - Updates release_manifest.json so MovieTime Studio's 08 Release Hub shows Part 2A & 2B immediately!
"""
import json
import time
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload

ROOT = Path("/Users/te451223/Downloads/movie time")
TOKEN_FILE = ROOT / "youtube_token.json"
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
DIR_2A = REL / "part2a_awakening_of_the_elves"
DIR_2B = REL / "part2b_feanor_and_the_silmarils"
MANIFEST = REL / "release_manifest.json"

SCOPES = [
    "https://www.googleapis.com/auth/youtube.force-ssl",
    "https://www.googleapis.com/auth/youtube.upload",
]

LOCS_2A = {
    "en-IE": {"title": "The Silmarillion Illustrated — Part 2A: The Awakening of the Elves & Eldamar (Ethereal Female)", "description": "Experience Part 2A of J.R.R. Tolkien's The Silmarillion narrated by our Ethereal Female Narrator."},
    "es": {"title": "El Silmarillion Ilustrado — Parte 2A: El Despertar de los Elfos, Thingol y Eldamar", "description": "El despertar de los Elfos en Cuiviénen, la cautividad de Melkor, Thingol y Melian, y el viaje a Eldamar."},
    "fr": {"title": "Le Silmarillion Illustré — Partie 2A : L'Éveil des Elfes, Thingol & Eldamar", "description": "L'éveil des Elfes à Cuiviénen, la captivité de Melkor, Thingol et Melian, et le voyage vers Eldamar."},
    "de": {"title": "Das Silmarillion Illustriert — Teil 2A: Das Erwachen der Elben, Thingol & Eldamar", "description": "Das Erwachen der Elben an Cuiviénen, Melkors Gefangenschaft, Thingol und Melian sowie die Reise nach Eldamar."},
    "pt-BR": {"title": "O Silmarillion Ilustrado — Parte 2A: O Despertar dos Elfos, Thingol e Eldamar", "description": "O despertar dos Elfos em Cuiviénen, o cativeiro de Melkor, Thingol e Melian, e a jornada para Eldamar."},
    "it": {"title": "Il Silmarillion Illustrato — Parte 2A: Il Risveglio degli Elfi, Thingol e Eldamar", "description": "Il risveglio degli Elfi a Cuiviénen, la prigionia di Melkor, Thingol e Melian, e il viaggio verso Eldamar."},
    "ja": {"title": "シルマリルの物語 イラスト版 — パート2A：エルフの目覚め、シンゴルとエルダマール", "description": "クイヴィエーネンでのエルフの目覚め、メルコルの捕縛、シンゴルとメリアン、そしてエルダマールへの旅。"},
    "zh-Hans": {"title": "精灵宝钻 插画电影版 — 第2A集：精灵的苏醒、辛葛与艾尔达玛", "description": "精灵在库维因恩湖畔苏醒、米尔寇被囚、辛葛与美丽安的相遇，以及精灵前往艾尔达玛的旅程。"},
    "hi": {"title": "द सिल्मारिलियन इलस्ट्रेटेड — भाग 2A: एल्व्स का जागरण, थिंगोल और एल्डामार", "description": "कुइविएनेन में एल्व्स का जागरण, मेल्कोर की कैद, थिंगोल और मेलियन, और एल्डामार की यात्रा।"},
    "ko": {"title": "실마릴리온 일러스트 — 파트 2A: 요정들의 깨어남, 싱골과 엘다마르", "description": "쿠이비에넨에서의 요정들의 깨어남, 멜코르의 포박, 싱골과 멜리안, 그리고 엘다마르로의 여정."},
    "ru": {"title": "Сильмариллион Иллюстрированный — Часть 2A: Пробуждение Эльфов, Тингол и Эльдамар", "description": "Пробуждение эльфов у Куивиэнен, пленение Мелькора, Тингол и Мелиан, и путь в Эльдамар."},
    "ar": {"title": "السيلماريليون المصوّر — الجزء 2A: يقظة الإلف، ثينغول وإلدامار", "description": "يقظة الإلف عند كويفيينين، أسر ملكور، ثينغول وميليان، والرحلة إلى إلدامار."},
    "pl": {"title": "Silmarillion Ilustrowany — Część 2A: Przebudzenie Elfów, Thingol i Eldamar", "description": "Przebudzenie Elfów nad Cuiviénen, uwięzienie Melkora, Thingol i Melian oraz podróż do Eldamaru."},
    "nl": {"title": "De Silmarillion Geïllustreerd — Deel 2A: Het Ontwaken van de Elfen, Thingol & Eldamar", "description": "Het ontwaken van de Elfen bij Cuiviénen, de gevangenschap van Melkor, Thingol en Melian en de reis naar Eldamar."},
}

LOCS_2B = {
    "en-IE": {"title": "The Silmarillion — Part 2B: Fëanor, The Silmarils & Valinor (Ethereal Female)", "description": "Experience Part 2B of J.R.R. Tolkien's The Silmarillion narrated by our Ethereal Female Narrator."},
    "es": {"title": "El Silmarillion Ilustrado — Parte 2B: Fëanor, Los Silmarils y el Oscurecimiento de Valinor", "description": "La liberación de Melkor, la forja de los tres Silmarils por Fëanor y la destrucción de los Dos Árboles de Valinor por Ungoliant."},
    "fr": {"title": "Le Silmarillion Illustré — Partie 2B : Fëanor, Les Silmarils & l'Obscurcissement de Valinor", "description": "La libération de Melkor, la forge des trois Silmarils par Fëanor et la destruction des Deux Arbres de Valinor par Ungoliant."},
    "de": {"title": "Das Silmarillion Illustriert — Teil 2B: Fëanor, Die Silmaril & Die Verdunkelung Valinors", "description": "Melkors Befreiung, Fëanors Schmieden der drei Silmaril und die Zerstörung der Zwei Bäume Valinors durch Ungoliant."},
    "pt-BR": {"title": "O Silmarillion Ilustrado — Parte 2B: Fëanor, As Silmarils e o Escurecimento de Valinor", "description": "A libertação de Melkor, a forja das três Silmarils por Fëanor e a destruição das Duas Árvores de Valinor por Ungoliant."},
    "it": {"title": "Il Silmarillion Illustrato — Parte 2B: Fëanor, I Silmaril e l'Oscuramento di Valinor", "description": "La liberazione di Melkor, la forgiatura dei tre Silmaril da parte di Fëanor e la distruzione dei Due Alberi di Valinor."},
    "ja": {"title": "シルマリルの物語 イラスト版 — パート2B：フェアノール、シルマリルとヴァリノールの暗黒", "description": "メルコルの解放、フェアノールによる三つのシルマリルの創造、そしてウンゴリアントによる二本の木の破壊。"},
    "zh-Hans": {"title": "精灵宝钻 插画电影版 — 第2B集：费艾诺、精灵宝钻与维林诺的蒙尘", "description": "米尔寇获释、费艾诺铸造三颗精灵宝钻，以及昂哥立安摧毁维林诺双圣树。"},
    "hi": {"title": "द सिल्मारिलियन इलस्ट्रेटेड — भाग 2B: फियानोर, सिल्मारिल्स और वालिनोर का अंधकार", "description": "मेल्कोर की रिहाई, फियानोर द्वारा तीन सिल्मारिल्स का निर्माण और उंगोलिएंट द्वारा वालिनोर के दो वृक्षों का विनाश।"},
    "ko": {"title": "실마릴리온 일러스트 — 파트 2B: 페아노르, 실마릴과 발리노르의 암흑", "description": "멜코르의 석방, 페아노르의 세 실마릴 제작, 그리고 웅골리안트에 의한 발리노르 두 나무의 파괴."},
    "ru": {"title": "Сильмариллион Иллюстрированный — Часть 2B: Феанор, Сильмариллы и Затмение Валинора", "description": "Освобождение Мелькора, создание трёх Сильмариллов Феанором и гибель Двух Древ Валинора от Унголиант."},
    "ar": {"title": "السيلماريليون المصوّر — الجزء 2B: فيانور، السيلماريل وإظلام فالينور", "description": "إطلاق سراح ملكور، صياغة فيانور لجواهر السيلماريل الثلاث، وتدمير شجرتي فالينور على يد أونغوليانت."},
    "pl": {"title": "Silmarillion Ilustrowany — Część 2B: Fëanor, Silmarile i Zaciemnienie Valinoru", "description": "Uwolnienie Melkora, wykucie trzech Silmarili przez Fëanora oraz zniszczenie Dwóch Drzew Valinoru przez Ungoliantę."},
    "nl": {"title": "De Silmarillion Geïllustreerd — Deel 2B: Fëanor, De Silmarillen & De Verduistering van Valinor", "description": "De vrijlating van Melkor, het smeden van de drie Silmarillen door Fëanor en de vernietiging van de Twee Bomen van Valinor."},
}

DESC_2A = """Beneath the newly kindled stars beside the waters of Cuiviénen, the Firstborn Children of Ilúvatar — the Elves — awake! The Valar ride to war to shatter Utumno and chain Melkor in the Halls of Mandos, while Thingol meets Melian in the enchanted woods of Beleriand and the Great Journey carries the Eldar across the sea to Eldamar.

🎧 CHOOSE YOUR NARRATOR & LANGUAGE:
Click ⚙️ Settings → Audio track / CC for alternate narrators and translated subtitles!

⏱️ CHAPTERS:
00:00 Opening Title Sequence — Chronicles of Arda (Part 2A)
00:18 Chapter V: Of the Coming of the Elves & The Captivity of Melkor
05:18 The Awakening at Cuiviénen & Oromë's Discovery
15:18 The Siege of Utumno & The Chaining of Melkor
25:58 Chapter VI: Of Thingol and Melian
30:13 Chapter VII: Of Eldamar and the Princes of the Eldalië
34:50 Tirion Upon Túna & The White Ships of Alqualondë

◀️ WATCH PART 1B (The Two Trees of Valinor): https://youtu.be/H4-16R375VQ

---
Based on the legendarium of J.R.R. Tolkien. Independent illustrated fan adaptation.
#TheSilmarillion #Tolkien #Elves #Cuivienen #Thingol #Melian #Valinor #MiddleEarth #LordOfTheRings"""

DESC_2B = """After three ages in the Halls of Mandos, Melkor feigns repentance and walks free in Valinor — sowing poison among the Noldor just as Fëanor, mightiest of Elven craftsmen, captures the living light of the Two Trees inside three immortal jewels: the Silmarils. Then Melkor allies with the monstrous spider Ungoliant to plunge Valinor into eternal darkness.

🎧 CHOOSE YOUR NARRATOR & LANGUAGE:
Click ⚙️ Settings → Audio track / CC for alternate narrators and translated subtitles!

⏱️ CHAPTERS:
00:00 Opening Title Sequence — Chronicles of Arda (Part 2B)
00:18 Chapter VIII: Of Fëanor and the Unchaining of Melkor
05:50 Melkor's Lies & The Rivalry of Fëanor and Fingolfin
11:50 Chapter IX: Of the Silmarils and the Unrest of the Noldor
16:10 The Forging of the Three Silmarils
21:00 The Exile to Formenos
29:50 Chapter X: Of the Darkening of Valinor
35:15 Melkor & Ungoliant Destroy the Two Trees

---
Based on the legendarium of J.R.R. Tolkien. Independent illustrated fan adaptation.
#TheSilmarillion #Feanor #Silmarils #Ungoliant #Morgoth #Valinor #Tolkien #MiddleEarth #LordOfTheRings"""

TAGS_2A = ["The Silmarillion", "Awakening of the Elves", "Cuivienen", "Thingol and Melian", "Eldamar", "Captivity of Melkor", "Tolkien", "J.R.R. Tolkien", "Tolkien lore", "Middle-earth", "Lord of the Rings", "Valinor", "First Age", "illustrated audiobook"]
TAGS_2B = ["The Silmarillion", "Feanor", "Silmarils", "Darkening of Valinor", "Ungoliant", "Melkor", "Morgoth", "Fingolfin", "Two Trees of Valinor", "Tolkien", "J.R.R. Tolkien", "Tolkien lore", "Middle-earth", "Lord of the Rings", "First Age", "illustrated audiobook"]


def get_yt():
    creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)
    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        TOKEN_FILE.write_text(creds.to_json(), encoding="utf-8")
    return build("youtube", "v3", credentials=creds)


def upload_one(yt, mp4: Path, thumb: Path, srt: Path, title: str, desc: str, tags: list[str], locs: dict, playlist_ids: list[str]) -> str:
    print(f"\n=== UPLOADING {mp4.name} ({mp4.stat().st_size / (1024*1024):.1f} MB) ===", flush=True)
    body = {
        "snippet": {
            "title": title[:100],
            "description": desc,
            "tags": tags,
            "categoryId": "24",
            "defaultLanguage": "en-GB",
            "defaultAudioLanguage": "en-GB",
        },
        "status": {"privacyStatus": "unlisted", "selfDeclaredMadeForKids": False},
        "localizations": locs,
    }
    media = MediaFileUpload(str(mp4), mimetype="video/mp4", chunksize=16 * 1024 * 1024, resumable=True)
    req = yt.videos().insert(part="snippet,status,localizations", body=body, media_body=media)
    resp, last_pct, t0 = None, -1, time.time()
    while resp is None:
        status, resp = req.next_chunk()
        if status:
            pct = int(status.progress() * 100)
            if pct != last_pct and (pct % 10 == 0 or pct == 100):
                print(f"  [UPLOAD] {pct}% ({time.time() - t0:.0f}s)", flush=True)
                last_pct = pct
    vid_id = resp["id"]
    print(f"  [DONE] Video ID: {vid_id} -> https://youtu.be/{vid_id}", flush=True)

    for pid in playlist_ids:
        try:
            yt.playlistItems().insert(
                part="snippet",
                body={"snippet": {"playlistId": pid, "resourceId": {"kind": "youtube#video", "videoId": vid_id}}},
            ).execute()
            print(f"  [PLAYLIST] Added to {pid}", flush=True)
        except HttpError as e:
            print(f"  [PLAYLIST WARN] {pid}: {e.reason}", flush=True)

    if thumb.exists():
        try:
            yt.thumbnails().set(videoId=vid_id, media_body=MediaFileUpload(str(thumb), mimetype="image/jpeg")).execute()
            print(f"  [THUMB] Set {thumb.name}", flush=True)
        except HttpError as e:
            print(f"  [THUMB WARN] {e.reason}", flush=True)

    if srt.exists():
        try:
            yt.captions().insert(
                part="snippet",
                body={"snippet": {"videoId": vid_id, "language": "en-GB", "name": "English (UK)", "isDraft": False}},
                media_body=MediaFileUpload(str(srt), mimetype="application/octet-stream", resumable=True),
            ).execute()
            print("  [CC] Uploaded English (UK) .srt", flush=True)
        except HttpError as e:
            print(f"  [CC WARN] {e.reason}", flush=True)
    return vid_id


def main():
    yt = get_yt()
    pls = yt.playlists().list(part="snippet", mine=True, maxResults=50).execute().get("items", [])
    pl_series = next((p["id"] for p in pls if "complete illustrated series" in p["snippet"]["title"].lower()), None)
    pl_silm = next((p["id"] for p in pls if "silmarils" in p["snippet"]["title"].lower()), None)
    pl_ids = [p for p in (pl_series, pl_silm) if p]

    id_2a = "-5O4ggfSyQU"
    id_2b = upload_one(
        yt,
        DIR_2B / "The_Silmarillion_Part_2B_Feanor_and_the_Silmarils_1080p.mp4",
        DIR_2B / "thumbnail_1280x720.jpg",
        DIR_2B / "The_Silmarillion_Part_2B_English.srt",
        "The Silmarillion Illustrated — Part 2B: Fëanor, The Silmarils & The Darkening of Valinor",
        DESC_2B + f"\n\n◀️ WATCH PART 2A (Awakening of the Elves): https://youtu.be/{id_2a}",
        TAGS_2B, LOCS_2B, pl_ids,
    )

    # Update release_manifest.json for MovieTime Studio 08 Release Hub
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {"channel": {}, "videos": {}}
    manifest.setdefault("videos", {})["part2a_awakening_of_the_elves"] = {
        "title": "Part 2A: Awakening of the Elves, Thingol & Eldamar (47:47)",
        "youtubeVideoId": id_2a,
    }
    manifest["videos"]["part2b_feanor_and_the_silmarils"] = {
        "title": "Part 2B: Fëanor, The Silmarils & Darkening of Valinor (43:03)",
        "youtubeVideoId": id_2b,
    }
    MANIFEST.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\nALL PART II YOUTUBE UPLOADS & RELEASE HUB MANIFEST UPDATED! 2A={id_2a} | 2B={id_2b}", flush=True)


if __name__ == "__main__":
    main()
