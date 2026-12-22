#!/usr/bin/env python3
"""
Resumable pure-stdlib uploader for canonical Part VII Trilogy (Part 7A, Part 7B, Part 7C) +
12 strategy-tagged Part VII Shorts to YouTube with custom thumbnails, English SRT captions,
chapters, Series Playlist (PLZKDzNUQJEVY), Hour-1 pinned debate comments, and graceful
quota-limit saving. Automatically fetches YouTube OAuth from Cloud Studio API Hub or local disk.

Usage:
  python3 scripts/upload_part7_youtube.py --approved --privacy public
"""
import argparse
import json
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cloud_youtube_publish as cyp
import sync_studio_to_cloud as ssc
from ecosystem_links import (
    LONG_FORM_FOOTER,
    PLAYLIST_URL,
    SERIES_LINKS,
    SHORTS_FOOTER,
    build_pinned_comment,
)

socket.setdefaulttimeout(300)

ROOT = Path(__file__).resolve().parent.parent
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
STATE_F = REL / "part7_uploaded_state.json"
SERIES_PL = "PLZKDzNUQJEVY"
CHANNEL_ID = "UCB-Sf1fANygNpee57LJLX5g"
UA = "MovieTime-Part7-YouTube-Uploader/2.10.42"

ECOSYSTEM_BLOCK = SERIES_LINKS + LONG_FORM_FOOTER


def load_meta(folder_name: str) -> dict:
    mf = REL / folder_name / "youtube_metadata.json"
    if not mf.exists():
        return {}
    return json.loads(mf.read_text(encoding="utf-8"))


def format_chapters(meta: dict) -> str:
    ch = meta.get("chapters", [])
    return ("\n\nCHAPTERS:\n" + "\n".join(ch)) if ch else ""


def is_quota_error(status_code: int, body_text: str) -> bool:
    if status_code != 403:
        return False
    msg = (body_text or "").lower()
    return "quotaexceeded" in msg or "uploadlimitexceeded" in msg


class QuotaExceededError(RuntimeError):
    pass


def resumable_upload_stdlib(
    access_token: str,
    mp4: Path,
    title: str,
    desc: str,
    tags: list[str],
    privacy: str,
    label: str,
) -> str:
    cyp.verify_media_qa(mp4)
    file_size = mp4.stat().st_size
    size_mb = file_size // (1024 * 1024)
    print(f"\nUploading [{label}] ({size_mb} MB, privacy={privacy}): {title[:90]}", flush=True)

    body = {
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
    }

    init_req = urllib.request.Request(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Length": str(file_size),
            "X-Upload-Content-Type": "video/mp4",
            "User-Agent": UA,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(init_req, timeout=60) as resp:
            upload_url = resp.headers.get("Location")
    except urllib.error.HTTPError as he:
        err_txt = he.read().decode("utf-8", errors="ignore")[:500]
        if is_quota_error(he.code, err_txt):
            raise QuotaExceededError(err_txt) from he
        raise RuntimeError(f"YouTube init failed ({he.code}): {err_txt}") from he

    if not upload_url:
        raise RuntimeError("YouTube resumable upload did not return a Location header.")

    chunk_size = 8 * 1024 * 1024
    vid = ""
    last_pct = -10
    with open(mp4, "rb") as f:
        offset = 0
        while offset < file_size:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            end = offset + len(chunk) - 1
            for attempt in range(6):
                put_req = urllib.request.Request(
                    upload_url,
                    data=chunk,
                    headers={
                        "Authorization": f"Bearer {access_token}",
                        "Content-Length": str(len(chunk)),
                        "Content-Type": "video/mp4",
                        "Content-Range": f"bytes {offset}-{end}/{file_size}",
                        "User-Agent": UA,
                    },
                    method="PUT",
                )
                try:
                    with urllib.request.urlopen(put_req, timeout=300) as put_resp:
                        resp_data = json.loads(put_resp.read().decode("utf-8"))
                        vid = str(resp_data.get("id") or "")
                    break
                except urllib.error.HTTPError as he:
                    if he.code == 308:
                        break
                    err_txt = he.read().decode("utf-8", errors="ignore")[:400]
                    if is_quota_error(he.code, err_txt):
                        raise QuotaExceededError(err_txt) from he
                    if he.code in (500, 502, 503, 504) and attempt < 5:
                        time.sleep(min(30, 2 ** (attempt + 1)))
                        continue
                    raise RuntimeError(f"Chunk upload failed ({he.code}): {err_txt}") from he
                except (TimeoutError, OSError) as oe:
                    if attempt < 5:
                        print(f"  [RETRY {attempt+1}/5] {label} network error: {oe}", flush=True)
                        time.sleep(min(30, 2 ** (attempt + 1)))
                        continue
                    raise
            offset += len(chunk)
            pct = int(min(100, (offset / file_size) * 100))
            if pct >= last_pct + 15 or pct == 100:
                print(f"  {label} upload {pct}%", flush=True)
                last_pct = pct

    if not vid:
        raise RuntimeError(f"YouTube upload for {label} finished without returning a video ID.")
    return vid


def post_upload_extras_stdlib(
    access_token: str,
    vid: str,
    label: str,
    thumb: Path | None = None,
    srt: Path | None = None,
    add_playlist: bool = True,
    comment_text: str = "",
):
    if thumb and thumb.exists():
        try:
            mime = "image/png" if thumb.suffix.lower() == ".png" else "image/jpeg"
            t_req = urllib.request.Request(
                f"https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId={urllib.parse.quote(vid)}&uploadType=media",
                data=thumb.read_bytes(),
                headers={"Authorization": f"Bearer {access_token}", "Content-Type": mime, "User-Agent": UA},
                method="POST",
            )
            urllib.request.urlopen(t_req, timeout=60).read()
            print(f"  -> Custom thumbnail set for {label}", flush=True)
        except Exception as te:
            print(f"  [WARN] Thumbnail for {label}: {te}", flush=True)

    if srt and srt.exists():
        cyp._upload_captions_stdlib(access_token, vid, srt, language="en", name="English")

    if add_playlist:
        try:
            p_body = {"snippet": {"playlistId": SERIES_PL, "resourceId": {"kind": "youtube#video", "videoId": vid}}}
            p_req = urllib.request.Request(
                "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet",
                data=json.dumps(p_body).encode("utf-8"),
                headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json; charset=UTF-8", "User-Agent": UA},
                method="POST",
            )
            urllib.request.urlopen(p_req, timeout=30).read()
            print(f"  -> Added {label} to Series Playlist {SERIES_PL}", flush=True)
        except Exception as pe:
            print(f"  [WARN] Playlist for {label}: {pe}", flush=True)

    if comment_text:
        try:
            c_body = {
                "snippet": {
                    "channelId": CHANNEL_ID,
                    "videoId": vid,
                    "topLevelComment": {"snippet": {"textOriginal": comment_text}},
                }
            }
            c_req = urllib.request.Request(
                "https://www.googleapis.com/youtube/v3/commentThreads?part=snippet",
                data=json.dumps(c_body).encode("utf-8"),
                headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json; charset=UTF-8", "User-Agent": UA},
                method="POST",
            )
            urllib.request.urlopen(c_req, timeout=30).read()
            print(f"  -> Posted Hour-1 debate comment for {label}", flush=True)
        except Exception as cme:
            print(f"  [WARN] Comment for {label}: {cme}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--approved", action="store_true", help="Confirm QA review passed for public upload.")
    ap.add_argument("--privacy", default="public", choices=["public", "unlisted", "private"])
    ap.add_argument("--only", default="all", help="all, features, shorts, part7a, part7b, part7c")
    args = ap.parse_args()

    if not args.approved:
        print("BLOCKED BY MANDATORY QA GATE: Re-run with --approved after Pre-Upload QA verification.", file=sys.stderr)
        sys.exit(2)

    worker_tok = ssc.load_worker_token()
    yt_data, _ = cyp.resolve_youtube_token_data("youtube_token.json", ssc.CLOUD_URL, worker_tok)
    access_token = cyp._refresh_access_token_stdlib(yt_data)
    token_ts = time.time()

    def fresh_token() -> str:
        nonlocal access_token, token_ts
        if time.time() - token_ts > 2400:
            access_token = cyp._refresh_access_token_stdlib(yt_data)
            token_ts = time.time()
        return access_token

    state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}

    m7a = load_meta("part7a_ruin_of_doriath_nauglamir_thingol")
    m7b = load_meta("part7b_tuor_and_fall_of_gondolin")
    m7c = load_meta("part7c_voyage_of_earendil_war_of_wrath")

    PARTS = [
        (
            "part7a",
            REL / "part7a_ruin_of_doriath_nauglamir_thingol/The_Silmarillion_Part_7A_Ruin_of_Doriath_Nauglamir_1080p.mp4",
            REL / "part7a_ruin_of_doriath_nauglamir_thingol/thumbnail_1280x720.jpg",
            REL / "part7a_ruin_of_doriath_nauglamir_thingol/subtitles_en.srt",
            m7a.get("title") or "The Ruin of Doriath, Húrin & The Nauglamír | The Silmarillion Illustrated (Part 7A)",
            "Released from Angband by Morgoth's darkest malice, Húrin brings the cursed Dwarven necklace Nauglamír from the ruins of Nargothrond to King Thingol's throne in Menegroth — sparking the wrath of the Dwarves of Nogrod, the Sack of Doriath, Beren's final battle at Sarn Athrad, and the Second Kinslaying."
            + "\n\n" + ECOSYSTEM_BLOCK
            + format_chapters(m7a)
            + "\n\n#TheSilmarillion #RuinOfDoriath #Nauglamir #KingThingol #Hurin #BerenAndLuthien #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Ruin of Doriath", "Nauglamir", "King Thingol", "Hurin", "Beren and Luthien", "Dior", "Menegroth", "Second Kinslaying", "Tolkien lore", "Chronicles of Arda"],
            ("Was King Thingol's pride over the Nauglamír — or Morgoth's release of Húrin — the true cause of Doriath's ruin?", "part7a"),
        ),
        (
            "part7b",
            REL / "part7b_tuor_and_fall_of_gondolin/The_Silmarillion_Part_7B_Fall_of_Gondolin_Glorfindel_1080p.mp4",
            REL / "part7b_tuor_and_fall_of_gondolin/thumbnail_1280x720.jpg",
            REL / "part7b_tuor_and_fall_of_gondolin/subtitles_en.srt",
            m7b.get("title") or "Tuor & The Fall of Gondolin — Dragons, Balrogs & Glorfindel | The Silmarillion Illustrated (Part 7B)",
            "Guided by Ulmo Lord of Waters to the Seven Gates of the Hidden City, mortal hero Tuor weds Idril Celebrindal inside gleaming Gondolin — until Maeglin's bitter betrayal delivers King Turgon's realm to Morgoth's legions of Balrogs, Fire-drakes, and Orcs, culminating in Glorfindel's legendary duel atop Cristhorn."
            + "\n\n" + ECOSYSTEM_BLOCK
            + format_chapters(m7b)
            + "\n\n#TheSilmarillion #FallOfGondolin #Gondolin #Tuor #Glorfindel #Balrog #Maeglin #Turgon #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Fall of Gondolin", "Gondolin", "Tuor", "Idril", "Glorfindel", "Balrog", "Maeglin", "Turgon", "Ulmo", "Tolkien lore", "Chronicles of Arda"],
            ("Should King Turgon have obeyed Ulmo's warning and abandoned Gondolin — or was Gondolin's last stand the salvation of Eärendil?", "part7b"),
        ),
        (
            "part7c",
            REL / "part7c_voyage_of_earendil_war_of_wrath/The_Silmarillion_Part_7C_Earendil_War_of_Wrath_1080p.mp4",
            REL / "part7c_voyage_of_earendil_war_of_wrath/thumbnail_1280x720.jpg",
            REL / "part7c_voyage_of_earendil_war_of_wrath/subtitles_en.srt",
            m7c.get("title") or "Voyage of Eärendil & The War of Wrath — Ancalagon vs. Vingilot | The Silmarillion Illustrated (Part 7C)",
            "The cataclysmic finale of Tolkien's First Age: Eärendil the Mariner sails the swan-ship Vingilot with the Silmaril blazing upon his brow to plead before the Valar in Valinor, unleashing the Host of the West in the War of Wrath — where Eärendil slays Ancalagon the Black over Thangorodrim and Morgoth is thrust forever through the Door of Night."
            + "\n\n" + ECOSYSTEM_BLOCK
            + format_chapters(m7c)
            + "\n\n#TheSilmarillion #WarOfWrath #Earendil #AncalagonTheBlack #Morgoth #Silmarils #Valinor #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "War of Wrath", "Earendil", "Vingilot", "Ancalagon the Black", "Morgoth", "Door of Night", "Maedhros", "Maglor", "Silmarils", "Tolkien lore", "Chronicles of Arda"],
            ("Was Eärendil's voyage to Valinor the greatest heroic deed in all of Tolkien's legendarium — and did Maedhros & Maglor earn mercy at the end?", "part7c"),
        ),
    ]

    if args.only in ("all", "features", "part7a", "part7b", "part7c"):
        for key, mp4, thumb, srt, title, desc, tags, (debate_q, slug) in PARTS:
            if args.only in ("part7a", "part7b", "part7c") and args.only != key:
                continue
            if key in state:
                print(f"Already uploaded [{key}]: https://youtu.be/{state[key]}", flush=True)
                continue
            if not mp4.exists():
                print(f"[SKIP] Missing feature MP4 for {key}: {mp4}", flush=True)
                continue
            try:
                tok = fresh_token()
                vid = resumable_upload_stdlib(tok, mp4, title, desc, tags, args.privacy, key)
                state[key] = vid
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                print(f"PUBLISHED FEATURE [{key}] ({args.privacy}): https://youtu.be/{vid}", flush=True)
                post_upload_extras_stdlib(
                    tok,
                    vid,
                    key,
                    thumb=thumb,
                    srt=srt,
                    add_playlist=True,
                    comment_text=build_pinned_comment(debate_q, slug, PLAYLIST_URL),
                )
            except QuotaExceededError as qe:
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                print(f"\n[QUOTA] Hit YouTube daily quota during [{key}]: {qe}", flush=True)
                print(json.dumps({"uploaded": state, "quotaStoppedAt": key}, indent=2), flush=True)
                return

    SHORTS_ORDER = [
        # S2_LoreCorrection
        ("short_01", "part7a", "01_S2_LoreCorrection_WhyMorgothFreedHurin_7A.mp4", "Why Morgoth Freed Húrin Was His Cruelest Trap in Arda"),
        ("short_06", "part7b", "06_S2_LoreCorrection_MaeglinBetraysGondolin_7B.mp4", "Morgoth Never Found Gondolin Until One Elf Sold It"),
        ("short_10", "part7c", "10_S2_LoreCorrection_AncalagonTheBlackSize_7C.mp4", "Ancalagon the Black Shattered Three Volcanic Peaks When He Fell"),
        # S1_CuriosityGap
        ("short_02", "part7a", "02_S1_CuriosityGap_NauglamirCursedNecklace_7A.mp4", "The Cursed Dwarven Jewel That Destroyed an Entire Elven Kingdom"),
        ("short_05", "part7b", "05_S1_CuriosityGap_UlmoSpeaksToTuor_7B.mp4", "The Sea-God Ulmo Rose From the Waves Before a Mortal Man"),
        ("short_09", "part7c", "09_S1_CuriosityGap_EarendilSailsToValinor_7C.mp4", "The First Mortal to Ever Set Foot Upon the Undying Lands"),
        # S3_SeamlessLoop
        ("short_03", "part7a", "03_S3_SeamlessLoop_SlayingOfKingThingol_7A.mp4", "Inside the Deep Halls of Menegroth King Thingol Met His Doom"),
        ("short_07", "part7b", "07_S3_SeamlessLoop_DragonsAndBalrogsGondolin_7B.mp4", "Fire-Drakes and Balrogs Stormed the Hidden City of Gondolin"),
        ("short_11", "part7c", "11_S3_SeamlessLoop_FateOfLastTwoSilmarils_7C.mp4", "Where the Last Two Silmarils Still Burn Until World's End"),
        # S4_SerializedLore
        ("short_04", "part7a", "04_S4_SerializedLore_BerenReturnsAtSarnAthrad_7A.mp4", "Beren Returned One Last Time for the Silmaril at Sarn Athrad"),
        ("short_08", "part7b", "08_S4_SerializedLore_GlorfindelVsBalrog_7B.mp4", "Glorfindel Fought a Balrog Long Before Gandalf Ever Did"),
        ("short_12", "part7c", "12_S4_SerializedLore_MorgothDoorOfNight_7C.mp4", "Morgoth Was Not Killed — He Was Cast Beyond the World"),
    ]

    shorts_dir = REL / "part7_shorts_12"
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
                "#Shorts #TheSilmarillion #FallOfGondolin #WarOfWrath #Tolkien #MiddleEarth"
            )
            tags = ["Shorts", "The Silmarillion", "Fall of Gondolin", "War of Wrath", "Earendil", "Ancalagon", "Glorfindel", "Tolkien", "Chronicles of Arda"]
            try:
                vid = resumable_upload_stdlib(fresh_token(), mp4, title, desc, tags, args.privacy, skey)
                state[skey] = vid
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                uploaded_shorts += 1
                print(f"PUBLISHED SHORT [{skey}] ({args.privacy}): https://youtube.com/shorts/{vid}", flush=True)
            except QuotaExceededError as qe:
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                rem = [s[0] for s in SHORTS_ORDER if s[0] not in state]
                print(
                    f"\n[QUOTA] YouTube daily upload quota reached after uploading {uploaded_shorts} Part VII Short(s). "
                    f"{len(rem)} Short(s) remaining ({rem}); state saved cleanly for auto-resume.",
                    flush=True,
                )
                print(json.dumps({"uploaded": state, "remainingShorts": rem}, indent=2), flush=True)
                return

    rem = [s[0] for s in SHORTS_ORDER if s[0] not in state]
    print("\n=== PART VII YOUTUBE UPLOAD SUMMARY ===", flush=True)
    print(json.dumps({"uploaded": state, "remainingShorts": rem}, indent=2), flush=True)


if __name__ == "__main__":
    main()
