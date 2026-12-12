#!/usr/bin/env python3
"""
Upload and publish Part 5A, 5B, 5C publicly to YouTube with viral thumbnails,
English SRT captions, chapters, Series Playlist insertion, and mandatory QA approval gate.

Usage:
  python3 scripts/upload_part5_youtube.py --approved --privacy public
  python3 scripts/upload_part5_youtube.py --approved --privacy unlisted
"""
import argparse
import json
import socket
import sys
import time
from pathlib import Path
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ecosystem_links import SERIES_LINKS

socket.setdefaulttimeout(300)

ROOT = Path(__file__).resolve().parent.parent
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
STATE_F = REL / "part5_uploaded_state.json"
SERIES_PL = "PLZKDzNUQJEVY"

ECOSYSTEM_BLOCK = (
    SERIES_LINKS
    + "\n\n🗺️ Interactive Tolkien Lore, Timeline & 26 Books: https://chroniclesofarda.com"
    + "\n🗣️ Free 8-Language Elvish Academy (Quenya, Sindarin, Khuzdul): https://chroniclesofarda.com/languages"
    + "\n🎁 Free 17-Page Art Book + Monthly Collector Giveaway: https://chroniclesofarda.com/giveaway"
    + "\n🛡️ Official Chronicles of Arda Merch (15% OFF code ARDA15): https://shop.chroniclesofarda.com"
)


def load_chapters(folder_name: str) -> str:
    mf = REL / folder_name / "youtube_metadata.json"
    if not mf.exists():
        return ""
    ch = json.loads(mf.read_text(encoding="utf-8")).get("chapters", [])
    return ("\n\nCHAPTERS:\n" + "\n".join(ch)) if ch else ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--approved", action="store_true", help="Confirm human QA filmstrip & audio review passed.")
    ap.add_argument("--privacy", default="public", choices=["public", "unlisted", "private"])
    ap.add_argument("--only", default="", help="Optional single key: part5a, part5b, or part5c")
    args = ap.parse_args()

    if not args.approved:
        print(
            "BLOCKED BY MANDATORY QA GATE: Run `python3 scripts/video_preupload_qa_gate.py --check <mp4>` "
            "and re-run with `--approved` only after explicit human sign-off.",
            file=sys.stderr,
        )
        sys.exit(2)

    token_path = ROOT / "youtube_token.json"
    if not token_path.exists():
        print(f"ERROR: Missing YouTube OAuth token at {token_path}", file=sys.stderr)
        sys.exit(1)

    state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
    creds = Credentials.from_authorized_user_file(str(token_path))
    yt = build("youtube", "v3", credentials=creds)

    PARTS = [
        (
            "part5a",
            REL / "part5a_beren_and_luthien_quest/The_Silmarillion_Part_5A_Beren_and_Luthien_Quest_1080p.mp4",
            REL / "part5a_beren_and_luthien_quest/thumbnail_1280x720.jpg",
            REL / "part5a_beren_and_luthien_quest/subtitles_en.srt",
            "Beren & Lúthien: The Enchanted Forest & Quest of the Silmaril (The Silmarillion · Part 5A)",
            "Enter the enchanted woods of Doriath where the mortal outlaw Beren first beholds Lúthien Tinúviel — and King Thingol demands an impossible bride-price: a single Silmaril pried directly from Morgoth's Iron Crown in Angband."
            + "\n\n" + ECOSYSTEM_BLOCK
            + load_chapters("part5a_beren_and_luthien_quest")
            + "\n\n#TheSilmarillion #BerenAndLuthien #Doriath #Silmarils #TolkienLore #LordOfTheRings #MiddleEarth #ChroniclesOfArda",
            ["The Silmarillion", "Beren and Luthien", "Luthien Tinuviel", "King Thingol", "Melian", "Doriath", "Finrod Felagund", "Tolkien lore", "Lord of the Rings", "Chronicles of Arda"],
        ),
        (
            "part5b",
            REL / "part5b_sauron_and_throne_of_morgoth/The_Silmarillion_Part_5B_Sauron_and_Throne_of_Morgoth_1080p.mp4",
            REL / "part5b_sauron_and_throne_of_morgoth/thumbnail_1280x720.jpg",
            REL / "part5b_sauron_and_throne_of_morgoth/subtitles_en.srt",
            "Sauron vs. Finrod & Lúthien Before Morgoth's Throne (The Silmarillion Illustrated · Part 5B)",
            "Witness the legendary Battle of Songs of Power between King Finrod Felagund and Sauron at Tol-in-Gaurhoth, Huan the Hound of Valinor defeating Sauron in wolf-form, and Lúthien singing Morgoth and his entire court into enchanted sleep to win a Silmaril."
            + "\n\n" + ECOSYSTEM_BLOCK
            + load_chapters("part5b_sauron_and_throne_of_morgoth")
            + "\n\n#TheSilmarillion #BerenAndLuthien #Sauron #Finrod #Huan #Morgoth #Angband #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Sauron", "Finrod vs Sauron", "Huan", "Luthien", "Beren and Luthien", "Morgoth", "Angband", "Carcharoth", "Tolkien lore", "Chronicles of Arda"],
        ),
        (
            "part5c",
            REL / "part5c_nirnaeth_arnoediad_unnumbered_tears/The_Silmarillion_Part_5C_Battle_of_Unnumbered_Tears_1080p.mp4",
            REL / "part5c_nirnaeth_arnoediad_unnumbered_tears/thumbnail_1280x720.jpg",
            REL / "part5c_nirnaeth_arnoediad_unnumbered_tears/subtitles_en.srt",
            "Nírnaeth Arnoediad: The Battle of Unnumbered Tears (The Silmarillion Illustrated · Part 5C)",
            "Inspired by Beren and Lúthien's triumph, Elves, Men, and Dwarves unite in the Union of Maedhros to storm Angband — leading to the most devastating clash of the First Age: Fingon against Gothmog, Azaghâl against Glaurung, and Húrin's immortal last stand."
            + "\n\n" + ECOSYSTEM_BLOCK
            + load_chapters("part5c_nirnaeth_arnoediad_unnumbered_tears")
            + "\n\n#TheSilmarillion #NirnaethArnoediad #BattleOfUnnumberedTears #Hurin #Fingon #Gothmog #Glaurung #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Nirnaeth Arnoediad", "Battle of Unnumbered Tears", "Hurin", "Fingon", "Gothmog", "Glaurung", "Maedhros", "Tolkien lore", "Lord of the Rings", "Chronicles of Arda"],
        ),
    ]

    for key, mp4, thumb, srt, title, desc, tags in PARTS:
        if args.only and args.only != key:
            continue
        if key in state:
            print(f"Already published {key}: https://youtu.be/{state[key]}", flush=True)
            continue
        if not mp4.exists():
            print(f"[SKIP] Missing MP4 for {key}: {mp4}", flush=True)
            continue
        try:
            print(f"\nUploading [{key}] ({mp4.stat().st_size // (1024*1024)} MB, privacy={args.privacy}): {title}", flush=True)
            media = MediaFileUpload(str(mp4), mimetype="video/mp4", chunksize=4 * 1024 * 1024, resumable=True)
            req = yt.videos().insert(
                part="snippet,status",
                body={
                    "snippet": {
                        "title": title[:100],
                        "description": desc[:4950],
                        "tags": tags,
                        "categoryId": "24",
                        "defaultLanguage": "en-GB",
                        "defaultAudioLanguage": "en-GB",
                    },
                    "status": {
                        "privacyStatus": args.privacy,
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
            STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
            print(f"✅ PUBLISHED [{key}] ({args.privacy}): https://youtu.be/{vid}", flush=True)

            if thumb.exists():
                yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(thumb), mimetype="image/jpeg")).execute()
                print(f"  -> Custom viral thumbnail set for {key}", flush=True)

            if srt.exists():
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

    print("\n=== PART 5 UPLOAD COMPLETE ===", flush=True)
    print(json.dumps(state, indent=2), flush=True)


if __name__ == "__main__":
    main()
