#!/usr/bin/env python3
"""
Resumable uploader for canonical Part VI Trilogy (Part 6A, Part 6B, Part 6C) +
12 strategy-tagged Part VI Shorts to YouTube with custom thumbnails, English SRT
captions, chapters, Series Playlist (PLZKDzNUQJEVY), Hour-1 pinned debate comments,
and graceful quota-limit saving.

Usage:
  env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy -u ALL_PROXY -u all_proxy \
    local_engines/kokoro-venv/bin/python3 scripts/upload_part6_youtube.py --approved --privacy public
"""
import argparse
import json
import socket
import sys
import time
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ecosystem_links import (  # noqa: E402
    LONG_FORM_FOOTER,
    PLAYLIST_URL,
    SERIES_LINKS,
    SHORTS_FOOTER,
    build_pinned_comment,
)

socket.setdefaulttimeout(300)

ROOT = Path(__file__).resolve().parent.parent
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
STATE_F = REL / "part6_uploaded_state.json"
SERIES_PL = "PLZKDzNUQJEVY"
CHANNEL_ID = "UCB-Sf1fANygNpee57LJLX5g"

ECOSYSTEM_BLOCK = SERIES_LINKS + LONG_FORM_FOOTER


def load_meta(folder_name: str) -> dict:
    mf = REL / folder_name / "youtube_metadata.json"
    if not mf.exists():
        return {}
    return json.loads(mf.read_text(encoding="utf-8"))


def format_chapters(meta: dict) -> str:
    ch = meta.get("chapters", [])
    return ("\n\nCHAPTERS:\n" + "\n".join(ch)) if ch else ""


def is_quota_error(err: HttpError) -> bool:
    if getattr(err, "resp", None) and err.resp.status != 403:
        return False
    msg = str(err).lower()
    return "quotaexceeded" in msg or "uploadlimitexceeded" in msg


def resumable_upload(
    yt,
    mp4: Path,
    title: str,
    desc: str,
    tags: list[str],
    privacy: str,
    label: str,
) -> str:
    size_mb = mp4.stat().st_size // (1024 * 1024)
    print(f"\nUploading [{label}] ({size_mb} MB, privacy={privacy}): {title[:90]}", flush=True)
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
                "privacyStatus": privacy,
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
                if pct >= last_pct + 10 or pct == 100:
                    print(f"  {label} upload {pct}%", flush=True)
                    last_pct = pct
        except (TimeoutError, OSError, HttpError) as e:
            if isinstance(e, HttpError):
                if is_quota_error(e):
                    raise
                if e.resp.status not in (500, 502, 503, 504):
                    raise
            retry += 1
            if retry > 8:
                raise
            wait = min(30, 2 ** retry)
            print(f"  [RETRY {retry}/8] transient error on {label}: {e} (waiting {wait}s)...", flush=True)
            time.sleep(wait)
    return resp["id"]


def post_upload_extras(
    yt,
    vid: str,
    label: str,
    thumb: Path | None = None,
    srt: Path | None = None,
    add_playlist: bool = True,
    comment_text: str = "",
):
    if thumb and thumb.exists():
        try:
            yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(thumb), mimetype="image/jpeg")).execute()
            print(f"  -> Custom thumbnail set for {label}", flush=True)
        except Exception as te:
            print(f"  [WARN] Thumbnail for {label}: {te}", flush=True)

    if srt and srt.exists():
        try:
            yt.captions().insert(
                part="snippet",
                body={"snippet": {"videoId": vid, "language": "en", "name": "English", "isDraft": False}},
                media_body=MediaFileUpload(str(srt), mimetype="application/octet-stream", resumable=False),
            ).execute()
            print(f"  -> English SRT captions uploaded for {label}", flush=True)
        except Exception as ce:
            print(f"  [WARN] Captions for {label}: {ce}", flush=True)

    if add_playlist:
        try:
            yt.playlistItems().insert(
                part="snippet",
                body={"snippet": {"playlistId": SERIES_PL, "resourceId": {"kind": "youtube#video", "videoId": vid}}},
            ).execute()
            print(f"  -> Added {label} to Series Playlist {SERIES_PL}", flush=True)
        except Exception as pe:
            print(f"  [WARN] Playlist for {label}: {pe}", flush=True)

    if comment_text:
        try:
            yt.commentThreads().insert(
                part="snippet",
                body={
                    "snippet": {
                        "channelId": CHANNEL_ID,
                        "videoId": vid,
                        "topLevelComment": {"snippet": {"textOriginal": comment_text}},
                    }
                },
            ).execute()
            print(f"  -> Posted Hour-1 debate comment for {label}", flush=True)
        except Exception as cme:
            print(f"  [WARN] Comment for {label}: {cme}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--approved", action="store_true", help="Confirm human QA filmstrip, OCR & audio review passed.")
    ap.add_argument("--privacy", default="public", choices=["public", "unlisted", "private"])
    ap.add_argument("--only", default="all", help="all, features, shorts, part6a, part6b, part6c")
    args = ap.parse_args()

    if not args.approved:
        print(
            "BLOCKED BY MANDATORY QA GATE: Run video_preupload_qa_gate.py --approve first "
            "and re-run with --approved.",
            file=sys.stderr,
        )
        sys.exit(2)

    token_path = ROOT / "youtube_token.json"
    if not token_path.exists():
        print(f"ERROR: Missing YouTube OAuth token at {token_path}", file=sys.stderr)
        sys.exit(1)

    state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}
    # NEVER pass scopes=[...] override to Credentials.from_authorized_user_file
    creds = Credentials.from_authorized_user_file(str(token_path))
    if not creds.valid and creds.refresh_token:
        creds.refresh(Request())
        token_path.write_text(creds.to_json(), encoding="utf-8")
    yt = build("youtube", "v3", credentials=creds)

    m6a = load_meta("part6a_doriath_amon_rudh_beleg")
    m6b = load_meta("part6b_black_sword_fall_of_nargothrond")
    m6c = load_meta("part6c_nienor_slaying_of_glaurung_gurthang")

    PARTS = [
        (
            "part6a",
            REL / "part6a_doriath_amon_rudh_beleg/The_Silmarillion_Part_6A_Turin_Doriath_Amon_Rudh_1080p.mp4",
            REL / "part6a_doriath_amon_rudh_beleg/thumbnail_1280x720.jpg",
            REL / "part6a_doriath_amon_rudh_beleg/subtitles_en.srt",
            m6a.get("title") or "Túrin in Doriath, Amon Rûdh & Beleg Strongbow | The Silmarillion Illustrated (Part 6A)",
            "Follow Húrin's cursed son Túrin Turambar from frost-bound Dor-lómin into King Thingol's hidden woodland realm of Doriath — wearing the Dragon-helm of Hador beside Beleg Strongbow before pride drives him into the outlaw wilds of Amon Rûdh and the betrayal of Mîm the Petty-Dwarf."
            + "\n\n" + ECOSYSTEM_BLOCK
            + format_chapters(m6a)
            + "\n\n#TheSilmarillion #ChildrenOfHurin #TurinTurambar #BelegStrongbow #Doriath #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Children of Hurin", "Turin Turambar", "Beleg Strongbow", "Doriath", "King Thingol", "Amon Rudh", "Mim", "Dragon-helm of Hador", "Tolkien lore", "Chronicles of Arda"],
            ("Could Thingol have spared Túrin — or was Morgoth's doom already sealed the day Saeros fell?", "part6a"),
        ),
        (
            "part6b",
            REL / "part6b_black_sword_fall_of_nargothrond/The_Silmarillion_Part_6B_Black_Sword_Fall_of_Nargothrond_1080p.mp4",
            REL / "part6b_black_sword_fall_of_nargothrond/thumbnail_1280x720.jpg",
            REL / "part6b_black_sword_fall_of_nargothrond/subtitles_en.srt",
            m6b.get("title") or "The Black Sword of Nargothrond & Fall to Glaurung | The Silmarillion Illustrated (Part 6B)",
            "Witness the tragedy of Anglachel and Beleg's death in the haunted pine-darkness of Taur-nu-Fuin, Túrin's rise as Mormegil — the Black Sword of Nargothrond — and the catastrophic stone bridge across the River Narog where Glaurung the Father of Dragons lays waste to Finrod's underground realm."
            + "\n\n" + ECOSYSTEM_BLOCK
            + format_chapters(m6b)
            + "\n\n#TheSilmarillion #ChildrenOfHurin #Nargothrond #Glaurung #Mormegil #Anglachel #TurinTurambar #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Nargothrond", "Glaurung", "Turin Turambar", "Mormegil", "Anglachel", "Gurthang", "Finduilas", "Orodreth", "Tolkien lore", "Chronicles of Arda"],
            ("Did Túrin's pride in building the bridge over Narog doom Nargothrond more than Glaurung himself?", "part6b"),
        ),
        (
            "part6c",
            REL / "part6c_nienor_slaying_of_glaurung_gurthang/The_Silmarillion_Part_6C_Slaying_of_Glaurung_Gurthang_1080p.mp4",
            REL / "part6c_nienor_slaying_of_glaurung_gurthang/thumbnail_1280x720.jpg",
            REL / "part6c_nienor_slaying_of_glaurung_gurthang/subtitles_en.srt",
            m6c.get("title") or "Nienor Níniel, Slaying of Glaurung & Fate of Gurthang | The Silmarillion Illustrated (Part 6C)",
            "The devastating climax of the Children of Húrin: Nienor enchanted into silence by Glaurung beneath Amon Ethir, Turambar's deadly leap beneath the gorge of Cabed-en-Aras to drive Gurthang through the Dragon's belly, the shattering truth spoken with Glaurung's dying breath, and the sentient Black Blade's final words."
            + "\n\n" + ECOSYSTEM_BLOCK
            + format_chapters(m6c)
            + "\n\n#TheSilmarillion #ChildrenOfHurin #Glaurung #Nienor #Gurthang #TurinTurambar #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Children of Hurin", "Glaurung", "Nienor Niniel", "Gurthang", "Cabed-en-Aras", "Brethil", "Brandir", "Turin Turambar", "Tolkien lore", "Chronicles of Arda"],
            ("Is The Children of Húrin Tolkien's darkest tragedy — and was Gurthang right when it spoke to Túrin?", "part6c"),
        ),
    ]

    # Phase A: Upload feature films first
    if args.only in ("all", "features", "part6a", "part6b", "part6c"):
        for key, mp4, thumb, srt, title, desc, tags, (debate_q, slug) in PARTS:
            if args.only in ("part6a", "part6b", "part6c") and args.only != key:
                continue
            if key in state:
                print(f"Already uploaded [{key}]: https://youtu.be/{state[key]}", flush=True)
                continue
            if not mp4.exists():
                print(f"[SKIP] Missing feature MP4 for {key}: {mp4}", flush=True)
                continue
            try:
                vid = resumable_upload(yt, mp4, title, desc, tags, args.privacy, key)
                state[key] = vid
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                print(f"PUBLISHED FEATURE [{key}] ({args.privacy}): https://youtu.be/{vid}", flush=True)
                post_upload_extras(
                    yt,
                    vid,
                    key,
                    thumb=thumb,
                    srt=srt,
                    add_playlist=True,
                    comment_text=build_pinned_comment(debate_q, slug, PLAYLIST_URL),
                )
            except HttpError as e:
                if is_quota_error(e):
                    STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                    print(f"\n[QUOTA] Hit YouTube daily quota during [{key}]. Saved state cleanly.", flush=True)
                    print(json.dumps({"uploaded": state, "quotaStoppedAt": key}, indent=2), flush=True)
                    return
                raise

    # Phase B: Part VI Shorts in strategy priority order: S2 -> S1 -> S3 -> S4
    SHORTS_ORDER = [
        # S2_LoreCorrection
        ("short_01", "part6a", "01_S2_LoreCorrection_MorgothCurseOfHurin_6A.mp4", "Morgoth's Darkest Curse Was Never Upon One Man Alone"),
        ("short_05", "part6b", "05_S2_LoreCorrection_BlackBladeAnglachel_6B.mp4", "The Sentient Black Sword That Drank Its Master's Blood"),
        ("short_11", "part6c", "11_S2_LoreCorrection_GurthangSpeaksBeforeDeath_6C.mp4", "The Only Sword in Arda That Spoke Back to Its Wielder"),
        # S1_CuriosityGap
        ("short_02", "part6a", "02_S1_CuriosityGap_HelmOfHadorDoriath_6A.mp4", "The Dragon-Helm That Terrified the Orcs of Angband"),
        ("short_06", "part6b", "06_S1_CuriosityGap_TurinSlaysBelegByMistake_6B.mp4", "Tolkien's Most Tragic Mistake in the Dark of Night"),
        ("short_09", "part6c", "09_S1_CuriosityGap_GlaurungErasesNienor_6C.mp4", "Cursed With Silence by Glaurung Father of Dragons"),
        # S3_SeamlessLoop
        ("short_03", "part6a", "03_S3_SeamlessLoop_BelegStrongbowOutlaws_6A.mp4", "Why Beleg Strongbow Followed Túrin Into the Wilds"),
        ("short_07", "part6b", "07_S3_SeamlessLoop_FallOfNargothrondBridge_6B.mp4", "One Stone Bridge Sealed the Doom of Nargothrond"),
        ("short_10", "part6c", "10_S3_SeamlessLoop_CabedEnArasLeap_6C.mp4", "Beneath Cabed-en-Aras the Black Blade Struck Up"),
        # S4_SerializedLore
        ("short_04", "part6a", "04_S4_SerializedLore_MimBetrayalAmonRudh_6A.mp4", "The Petty-Dwarf's Curse at Bar-en-Danwedh"),
        ("short_08", "part6b", "08_S4_SerializedLore_SpellOfGlaurung_6B.mp4", "No Fire Could Equal the Dragon-Spell of Glaurung"),
        ("short_12", "part6c", "12_S4_SerializedLore_StoneOfTheHapless_6C.mp4", "Two Names Carved Upon the Stone of the Hapless"),
    ]

    shorts_dir = REL / "part6_shorts_12"
    uploaded_shorts = 0
    if args.only in ("all", "shorts"):
        for skey, parent_key, fname, hook_title in SHORTS_ORDER:
            if skey in state:
                continue
            mp4 = shorts_dir / fname
            if not mp4.exists():
                print(f"[SKIP] Missing Short {fname}", flush=True)
                continue
            parent_vid = state.get(parent_key, "")
            parent_line = f"🎬 Watch the full canonical chapter ({parent_key.upper()}): https://youtu.be/{parent_vid}\n" if parent_vid else ""
            title = f"{hook_title} #Shorts #Tolkien #TheSilmarillion"[:100]
            desc = (
                f"{hook_title}\n\n"
                f"{parent_line}"
                f"{SHORTS_FOOTER}\n"
                "#Shorts #TheSilmarillion #ChildrenOfHurin #Tolkien #MiddleEarth"
            )
            tags = ["Shorts", "The Silmarillion", "Children of Hurin", "Turin Turambar", "Tolkien", "Glaurung", "Chronicles of Arda"]
            try:
                vid = resumable_upload(yt, mp4, title, desc, tags, args.privacy, skey)
                state[skey] = vid
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                uploaded_shorts += 1
                print(f"PUBLISHED SHORT [{skey}] ({args.privacy}): https://youtube.com/shorts/{vid}", flush=True)
            except HttpError as e:
                if is_quota_error(e):
                    STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                    rem = [s[0] for s in SHORTS_ORDER if s[0] not in state]
                    print(
                        f"\n[QUOTA] YouTube daily upload quota reached after uploading {uploaded_shorts} Part VI Short(s) this run. "
                        f"{len(rem)} Short(s) remaining ({rem}); state saved cleanly for auto-resume after quota reset.",
                        flush=True,
                    )
                    print(json.dumps({"uploaded": state, "remainingShorts": rem}, indent=2), flush=True)
                    return
                raise

    rem = [s[0] for s in SHORTS_ORDER if s[0] not in state]
    print("\n=== PART VI YOUTUBE UPLOAD SUMMARY ===", flush=True)
    print(json.dumps({"uploaded": state, "remainingShorts": rem}, indent=2), flush=True)


if __name__ == "__main__":
    main()
