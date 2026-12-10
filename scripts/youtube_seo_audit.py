#!/usr/bin/env python3
"""
Upgrades SEO metadata across Chronicles of Arda via YouTube Data API v3:
  1. Cross-links Part 1A <-> Part 1B with live youtu.be URLs
  2. Maximizes high-intent Tolkien SEO tags (~480/500 chars) on Part 1A & Part 1B
  3. Upgrades all 14 localized descriptions on Part 1A & Part 1B with full translated chapters,
     narrator-switcher instructions, cross-links, and localized hashtags
  4. Creates the full 6-playlist Tolkien channel architecture & adds Part 1A/1B to relevant playlists
  5. Audits channel, playlists, videos, captions, and local audio tracks
"""
import argparse
import json
import sys
from pathlib import Path

from deep_translator import GoogleTranslator
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

ROOT = Path("/Users/te451223/Downloads/movie time")
TOKEN_FILE = ROOT / "youtube_token.json"
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
SCOPES = [
    "https://www.googleapis.com/auth/youtube.force-ssl",
    "https://www.googleapis.com/auth/youtube.upload",
]

LANG_META = [
    ("en-IE", None, "English (Ethereal Female)"),
    ("es", "es", "Spanish"),
    ("fr", "fr", "French"),
    ("de", "de", "German"),
    ("pt-BR", "pt", "Portuguese"),
    ("it", "it", "Italian"),
    ("ja", "ja", "Japanese"),
    ("zh-Hans", "zh-CN", "Chinese"),
    ("hi", "hi", "Hindi"),
    ("ko", "ko", "Korean"),
    ("ru", "ru", "Russian"),
    ("ar", "ar", "Arabic"),
    ("pl", "pl", "Polish"),
    ("nl", "nl", "Dutch"),
]

TAGS_1A = [
    "The Silmarillion", "The Silmarillion explained", "The Silmarillion audiobook",
    "Ainulindale", "Valaquenta", "J.R.R. Tolkien", "Tolkien lore",
    "Middle-earth lore", "Lord of the Rings lore", "Rings of Power lore",
    "Creation of Arda", "Iluvatar", "Eru Iluvatar", "Melkor", "Morgoth",
    "The Valar", "The Maiar", "Valinor", "First Age Middle-earth",
    "Sauron origin", "Balrogs origin", "illustrated audiobook", "Tolkien",
]

TAGS_1B = [
    "The Silmarillion", "The Silmarillion explained", "The Silmarillion audiobook",
    "Of the Beginning of Days", "Two Trees of Valinor", "Laurelin and Telperion",
    "Aule and Yavanna", "Origin of the Dwarves", "Origin of the Ents",
    "J.R.R. Tolkien", "Tolkien lore", "Middle-earth lore", "Lord of the Rings lore",
    "Rings of Power lore", "Two Lamps of Arda", "Valinor", "Melkor", "Morgoth",
    "Tulkas", "First Age Middle-earth", "illustrated audiobook", "Tolkien",
]

EXTRA_PLAYLISTS = [
    (
        "The Creation of Arda & The Valar",
        "From the Music of the Ainur (Ainulindalë) and the Valaquenta to the Two Lamps, the Two Trees of Valinor, and the creation of the Dwarves and Ents.",
    ),
    (
        "The Silmarils & The Flight of the Noldor",
        "The Awakening of the Elves, Fëanor's forging of the Silmarils, the Darkening of Valinor, the Oath of Fëanor, and the Crossing of the Helcaraxë.",
    ),
    (
        "The Three Great Tales of the First Age",
        "Beren & Lúthien, The Children of Húrin (Túrin Turambar), and The Fall of Gondolin — Tolkien's three greatest tragic legends.",
    ),
    (
        "The Second Age: Númenor & The Rings of Power",
        "Akallabêth (The Downfall of Númenor), Sauron's deception of Celebrimbor, the forging of the Rings of Power, and the Last Alliance.",
    ),
    (
        "Deep Lore: Characters, Relics & Maps of Middle-earth",
        "Focused visual lore profiles on the Valar, Maiar, Noldor kings, legendary blades (Ringil, Gurthang), the Silmarils, and the realms of Beleriand.",
    ),
]


def get_yt():
    creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)
    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        TOKEN_FILE.write_text(creds.to_json(), encoding="utf-8")
    return build("youtube", "v3", credentials=creds)


def desc_1a(id_1b: str) -> str:
    return f"""Before the Sun, the Moon, or Middle-earth existed, there was Eru, the One, who in Arda is called Ilúvatar.

Experience the opening chapters of J.R.R. Tolkien's The Silmarillion as a full illustrated cinema chronicle — from the Music of the Ainur and the Discord of Melkor to the Valaquenta's complete account of the Valar, Maiar, and the Enemies of Arda (Morgoth, Sauron, and the Balrogs).

🎧 CHOOSE YOUR NARRATOR & LANGUAGE:
Click ⚙️ Settings → Audio track to switch between our British Male Chronicler, Ethereal Female Narrator, and 13 translated languages — with matching subtitles under CC!

⏱️ CHAPTERS:
00:00 Opening Title Sequence — Chronicles of Arda
00:18 Chapter I: Ainulindalë — The Music of the Ainur
05:00 The Great Theme & The Discord of Melkor
10:02 The Second & Third Themes of Ilúvatar
15:10 The Vision of Arda Unveiled
19:59 "Eä! Let These Things Be!" — The Descent into the World
24:28 Chapter II: Valaquenta — Account of the Valar and Maiar
24:32 The Lords & Queens of the Valar (Manwë, Varda, Ulmo, Aulë, Yavanna)
34:32 The Fëanturi, Oromë & Tulkas
39:39 The Maiar — Servants of the Valar
44:37 Of the Enemies — Melkor, Sauron & The Balrogs

▶️ CONTINUE TO PART 1B (Of the Beginning of Days & The Two Trees of Valinor):
https://youtu.be/{id_1b}

---
Based on the legendarium of J.R.R. Tolkien. Independent illustrated fan adaptation created with custom artwork, original orchestral music, and neural narration.
#TheSilmarillion #Tolkien #MiddleEarth #Ainulindale #Valaquenta #LordOfTheRings #TolkienLore"""


def desc_1b(id_1a: str) -> str:
    return f"""The Valar shape the First Age of Arda: raising the Two Lamps of Illuin and Ormal, surviving Melkor's shattering of the Spring of Arda, and awakening the radiant Two Trees of Valinor — Laurelin and Telperion — before Aulë secretly crafts the Fathers of the Dwarves beneath the mountains and Yavanna calls forth the Ents.

🎧 CHOOSE YOUR NARRATOR & LANGUAGE:
Click ⚙️ Settings → Audio track to switch between our British Male Chronicler, Ethereal Female Narrator, and 13 translated languages — with matching subtitles under CC!

⏱️ CHAPTERS:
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

◀️ WATCH PART 1A (Ainulindalë & Valaquenta):
https://youtu.be/{id_1a}

---
Based on the legendarium of J.R.R. Tolkien. Independent illustrated fan adaptation created with custom artwork, original orchestral music, and neural narration.
#TheSilmarillion #Tolkien #TwoTreesOfValinor #Valinor #Dwarves #Ents #LordOfTheRings #MiddleEarth"""


def build_localized_descriptions(base_desc: str, existing_locs: dict) -> dict:
    locs = dict(existing_locs or {})
    for bcp47, gt_code, name in LANG_META:
        cur = locs.get(bcp47, {})
        title = cur.get("title", "")
        if not title:
            continue
        if gt_code is None:
            locs[bcp47] = {"title": title, "description": base_desc}
            continue
        try:
            tr = GoogleTranslator(source="en", target=gt_code).translate(base_desc)
            if tr and len(tr) > 100:
                # Keep under YouTube's 5000 char description cap
                locs[bcp47] = {"title": title[:100], "description": tr[:4900]}
                print(f"    [LOC] Translated full SEO description + chapters -> {bcp47} ({len(tr)} chars)", flush=True)
        except Exception as e:
            print(f"    [LOC WARN] {bcp47}: {e}", flush=True)
    return locs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--part1a", default="tN6g2emuL1U")
    ap.add_argument("--part1b", required=True)
    args = ap.parse_args()

    yt = get_yt()
    id_1a, id_1b = args.part1a, args.part1b

    # 1. Fetch existing video details + localizations
    v_res = yt.videos().list(part="snippet,status,localizations", id=f"{id_1a},{id_1b}").execute()
    by_id = {it["id"]: it for it in v_res.get("items", [])}

    # 2. Update Part 1A with cross-link, full SEO tags, and full translated chapters/descriptions
    if id_1a in by_id:
        print(f"\n=== UPGRADING SEO & 14 LOCALIZED DESCRIPTIONS FOR PART 1A ({id_1a}) ===", flush=True)
        v1a = by_id[id_1a]
        sn = v1a["snippet"]
        d1a = desc_1a(id_1b)
        sn["description"] = d1a
        sn["tags"] = TAGS_1A
        sn["defaultLanguage"] = "en-GB"
        sn["defaultAudioLanguage"] = "en-GB"
        locs_1a = build_localized_descriptions(d1a, v1a.get("localizations"))
        yt.videos().update(
            part="snippet,localizations",
            body={"id": id_1a, "snippet": sn, "localizations": locs_1a},
        ).execute()
        print("  Part 1A SEO + 14 localized descriptions updated!", flush=True)

    # 3. Update Part 1B with cross-link, full SEO tags, and full translated chapters/descriptions
    if id_1b in by_id:
        print(f"\n=== UPGRADING SEO & 14 LOCALIZED DESCRIPTIONS FOR PART 1B ({id_1b}) ===", flush=True)
        v1b = by_id[id_1b]
        sn = v1b["snippet"]
        d1b = desc_1b(id_1a)
        sn["description"] = d1b
        sn["tags"] = TAGS_1B
        sn["defaultLanguage"] = "en-GB"
        sn["defaultAudioLanguage"] = "en-GB"
        locs_1b = build_localized_descriptions(d1b, v1b.get("localizations"))
        yt.videos().update(
            part="snippet,localizations",
            body={"id": id_1b, "snippet": sn, "localizations": locs_1b},
        ).execute()
        print("  Part 1B SEO + 14 localized descriptions updated!", flush=True)

    # 4. Ensure all 6 Tolkien playlists exist & add Part 1A + 1B to Creation of Arda playlist
    print("\n=== CREATING COMPLETE TOLKIEN PLAYLIST ARCHITECTURE ===", flush=True)
    existing_pls = yt.playlists().list(part="snippet", mine=True, maxResults=50).execute().get("items", [])
    pl_by_title = {p["snippet"]["title"].lower(): p["id"] for p in existing_pls}
    creation_pl_id = None
    for title, desc in EXTRA_PLAYLISTS:
        if title.lower() in pl_by_title:
            pid = pl_by_title[title.lower()]
            print(f"  [PL] Exists: {title} ({pid})", flush=True)
        else:
            created = yt.playlists().insert(
                part="snippet,status",
                body={
                    "snippet": {"title": title, "description": desc},
                    "status": {"privacyStatus": "public"},
                },
            ).execute()
            pid = created["id"]
            print(f"  [PL] Created: {title} ({pid})", flush=True)
        if "creation of arda" in title.lower():
            creation_pl_id = pid

    if creation_pl_id:
        cur_items = yt.playlistItems().list(part="snippet", playlistId=creation_pl_id, maxResults=25).execute().get("items", [])
        cur_vids = {it["snippet"]["resourceId"]["videoId"] for it in cur_items}
        for vid in (id_1a, id_1b):
            if vid not in cur_vids:
                yt.playlistItems().insert(
                    part="snippet",
                    body={"snippet": {"playlistId": creation_pl_id, "resourceId": {"kind": "youtube#video", "videoId": vid}}},
                ).execute()
                print(f"  [PL] Added {vid} to 'The Creation of Arda & The Valar'", flush=True)

    # 5. Final Audit Summary
    print("\n=== FINAL CHANNEL AUDIT ===", flush=True)
    for label, vid in [("Part 1A", id_1a), ("Part 1B", id_1b)]:
        caps = yt.captions().list(part="snippet", videoId=vid).execute().get("items", [])
        vinfo = yt.videos().list(part="snippet,status,localizations", id=vid).execute()["items"][0]
        print(
            f"  {label} ({vid}): privacy={vinfo['status']['privacyStatus']} | "
            f"tags={len(vinfo['snippet'].get('tags', []))} | "
            f"localizations={len(vinfo.get('localizations', {}))} | "
            f"captions={len(caps)}",
            flush=True,
        )

    # Verify local audio tracks on disk
    aud_1a = len(list((REL / "part1a_ainulindale_valaquenta/languages").glob("*/audio.m4a")))
    aud_1b = len(list((REL / "part1b_beginning_of_days/languages").glob("*/audio.m4a")))
    print(f"  Local synced alternate audio tracks on disk: Part 1A = {aud_1a}/14 (+en-uk in MP4), Part 1B = {aud_1b}/14 (+en-uk in MP4)", flush=True)
    print("SEO & CHANNEL AUDIT COMPLETE!", flush=True)


if __name__ == "__main__":
    main()
