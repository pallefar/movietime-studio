#!/usr/bin/env python3
"""
Resumable pure-stdlib uploader for canonical Part VIII Trilogy (Part 8A, Part 8B, Part 8C) +
12 strategy-tagged Part VIII Shorts to YouTube with custom thumbnails, English SRT captions,
chapters, Series Playlist (PLZKDzNUQJEVY), Hour-1 pinned debate comments, and graceful
quota-limit saving. Automatically fetches YouTube OAuth from Cloud Studio API Hub or local disk.

Usage:
  python3 scripts/upload_part8_youtube.py --approved --privacy public
"""
import argparse
import json
import socket
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cloud_youtube_publish as cyp
import sync_studio_to_cloud as ssc
import upload_part7_youtube as u7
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
STATE_F = REL / "part8_uploaded_state.json"

ECOSYSTEM_BLOCK = SERIES_LINKS + LONG_FORM_FOOTER


def load_meta(folder_name: str) -> dict:
    mf = REL / folder_name / "youtube_metadata.json"
    if not mf.exists():
        return {}
    return json.loads(mf.read_text(encoding="utf-8"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--approved", action="store_true", help="Confirm QA review passed for public upload.")
    ap.add_argument("--privacy", default="public", choices=["public", "unlisted", "private"])
    ap.add_argument("--only", default="all", help="all, features, shorts, part8a, part8b, part8c")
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

    STATE_F.parent.mkdir(parents=True, exist_ok=True)
    state = json.loads(STATE_F.read_text(encoding="utf-8")) if STATE_F.exists() else {}

    m8a = load_meta("part8a_rise_of_numenor_ban_of_the_valar")
    m8b = load_meta("part8b_ar_pharazon_sauron_temple_of_melkor")
    m8c = load_meta("part8c_great_armament_drowning_of_numenor")

    PARTS = [
        (
            "part8a",
            REL / "part8a_rise_of_numenor_ban_of_the_valar/The_Silmarillion_Part_8A_Rise_of_Numenor_Ban_of_Valar_1080p.mp4",
            REL / "part8a_rise_of_numenor_ban_of_the_valar/thumbnail_1280x720.jpg",
            REL / "part8a_rise_of_numenor_ban_of_the_valar/subtitles_en.srt",
            m8a.get("title") or "The Rise of Númenor & The Ban of the Valar | Akallabêth Illustrated (Part 8A)",
            "After the War of Wrath, the Valar raise the Star-Isle of Elenna from the Great Sea as a reward for the Edain. Under Elros Tar-Minyatur — twin brother of Elrond — Númenor rises to unmatched glory beneath the Meneltarma and the White Tree Nimloth, until the fear of death and envy of Elven immortality draw a shadow across the Kings of the Sea."
            + "\n\n" + ECOSYSTEM_BLOCK
            + u7.format_chapters(m8a)
            + "\n\n#TheSilmarillion #Akallabeth #Numenor #Elros #BanOfTheValar #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Akallabeth", "Numenor", "Elros", "Ban of the Valar", "Meneltarma", "Nimloth", "Dunedain", "Tolkien lore", "Chronicles of Arda"],
            ("Was the Ban of the Valar a merciful safeguard — or did withholding the West inevitably push the Kings of Númenor toward rebellion?", "part8a"),
        ),
        (
            "part8b",
            REL / "part8b_ar_pharazon_sauron_temple_of_melkor/The_Silmarillion_Part_8B_ArPharazon_Captive_Sauron_Nimloth_1080p.mp4",
            REL / "part8b_ar_pharazon_sauron_temple_of_melkor/thumbnail_1280x720.jpg",
            REL / "part8b_ar_pharazon_sauron_temple_of_melkor/subtitles_en.srt",
            m8b.get("title") or "Ar-Pharazôn, Captive Sauron & The Temple of Morgoth | Akallabêth Illustrated (Part 8B)",
            "Usurping the sceptre from rightful Queen Tar-Míriel, Ar-Pharazôn the Golden sails to Umbar and humbles Sauron in chains — unaware he has brought the Dark Lord straight into the heart of Armenelos. From prisoner to High Priest of the Temple of Melkor, Sauron poisons the King's mind, orders the felling of Nimloth (whose last fruit young Isildur daringly rescues), and turns Númenor into an altar of darkness."
            + "\n\n" + ECOSYSTEM_BLOCK
            + u7.format_chapters(m8b)
            + "\n\n#TheSilmarillion #Akallabeth #Sauron #ArPharazon #Isildur #Numenor #Morgoth #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Akallabeth", "Sauron", "Ar-Pharazon", "Queen Tar-Miriel", "Isildur", "White Tree Nimloth", "Temple of Morgoth", "Tolkien lore", "Chronicles of Arda"],
            ("Was Sauron's willing surrender to Ar-Pharazôn at Umbar the single smartest tactical gambit in the entire history of Middle-earth?", "part8b"),
        ),
        (
            "part8c",
            REL / "part8c_great_armament_drowning_of_numenor/The_Silmarillion_Part_8C_Downfall_of_Numenor_Elendil_1080p.mp4",
            REL / "part8c_great_armament_drowning_of_numenor/thumbnail_1280x720.jpg",
            REL / "part8c_great_armament_drowning_of_numenor/subtitles_en.srt",
            m8c.get("title") or "The Great Armament & The Drowning of Númenor | Akallabêth Illustrated (Part 8C)",
            "The cataclysmic climax of Tolkien's Second Age: Amandil sails alone into the West to beg mercy of the Valar while Ar-Pharazôn launches the Great Armament against Valinor. As mortal feet touch the Undying Lands, Manwë calls upon Eru Ilúvatar Himself — breaking and bending the flat world into a sphere, drowning Númenor beneath the Great Wave, stripping Sauron of his fair form forever, and casting Elendil's nine ships to Middle-earth to found Gondor and Arnor."
            + "\n\n" + ECOSYSTEM_BLOCK
            + u7.format_chapters(m8c)
            + "\n\n#TheSilmarillion #Akallabeth #DownfallOfNumenor #Elendil #EruIluvatar #Sauron #Gondor #Arnor #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Akallabeth", "Downfall of Numenor", "Great Armament", "Eru Iluvatar", "Elendil", "Isildur", "Anarion", "Amandil", "Sauron", "Tolkien lore", "Chronicles of Arda"],
            ("Did Amandil's sacrifice save Elendil and the Faithful — and was the bending of the world the most devastating moment in Tolkien's legendarium?", "part8c"),
        ),
    ]

    if args.only in ("all", "features", "part8a", "part8b", "part8c"):
        for key, mp4, thumb, srt, title, desc, tags, (debate_q, slug) in PARTS:
            if args.only in ("part8a", "part8b", "part8c") and args.only != key:
                continue
            if key in state:
                print(f"Already uploaded [{key}]: https://youtu.be/{state[key]}", flush=True)
                continue
            if not mp4.exists():
                print(f"[SKIP] Missing feature MP4 for {key}: {mp4}", flush=True)
                continue
            try:
                tok = fresh_token()
                vid = u7.resumable_upload_stdlib(tok, mp4, title, desc, tags, args.privacy, key)
                state[key] = vid
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                print(f"PUBLISHED FEATURE [{key}] ({args.privacy}): https://youtu.be/{vid}", flush=True)
                u7.post_upload_extras_stdlib(
                    tok,
                    vid,
                    key,
                    thumb=thumb,
                    srt=srt,
                    add_playlist=True,
                    comment_text=build_pinned_comment(debate_q, slug, PLAYLIST_URL),
                )
            except u7.QuotaExceededError as qe:
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                print(f"\n[QUOTA] Hit YouTube daily quota during [{key}]: {qe}", flush=True)
                print(json.dumps({"uploaded": state, "quotaStoppedAt": key}, indent=2), flush=True)
                return

    SHORTS_ORDER = [
        # S2_LoreCorrection
        ("short_01", "part8a", "01_S2_LoreCorrection_WhyElrosChoseMortality_8A.mp4", "Elrond's Twin Brother Chose to Die as a Mortal King"),
        ("short_06", "part8b", "06_S2_LoreCorrection_IsildurStealsNimlothFruit_8B.mp4", "Before the One Ring, Isildur Risked His Life to Save the White Tree"),
        ("short_10", "part8c", "10_S2_LoreCorrection_IluvatarBendsTheFlatWorld_8C.mp4", "Eru Ilúvatar Himself Bent Middle-earth From Flat Into a Sphere"),
        # S1_CuriosityGap
        ("short_02", "part8a", "02_S1_CuriosityGap_BanOfTheValarNumenor_8A.mp4", "The One Forbidden Horizon No Númenórean Was Allowed to Sail"),
        ("short_05", "part8b", "05_S1_CuriosityGap_SauronSurrendersToArPharazon_8B.mp4", "Sauron Knelt in Chains to Destroy Númenor From Within"),
        ("short_09", "part8c", "09_S1_CuriosityGap_AmandilSailsWestAlone_8C.mp4", "Elendil's Father Sailed Into the Forbidden West and Never Returned"),
        # S3_SeamlessLoop
        ("short_03", "part8a", "03_S3_SeamlessLoop_GiftOfMenDeathIluvatar_8A.mp4", "Why Even the Immortal Elves Envied the Mortal Gift of Men"),
        ("short_07", "part8b", "07_S3_SeamlessLoop_TempleOfMorgothArmenelos_8B.mp4", "Sauron Built a Temple of Fire to Worship Morgoth in Númenor"),
        ("short_11", "part8c", "11_S3_SeamlessLoop_SauronLosesFairFormForever_8C.mp4", "The Exact Moment Sauron Lost His Fair Form Forever"),
        # S4_SerializedLore
        ("short_04", "part8a", "04_S4_SerializedLore_ShadowFallsOnNumenor_8A.mp4", "How the Greatest Human Empire in Tolkien Fell to the Fear of Death"),
        ("short_08", "part8b", "08_S4_SerializedLore_QueenTarMirielUsurped_8B.mp4", "The Rightful Queen of Númenor Whose Crown Was Stolen"),
        ("short_12", "part8c", "12_S4_SerializedLore_ElendilNineShipsGondorArnor_8C.mp4", "Nine Ships Survived the Wave and Founded Gondor and Arnor"),
    ]

    shorts_dir = REL / "part8_shorts_12"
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
                "#Shorts #TheSilmarillion #Akallabeth #Numenor #Sauron #Tolkien #MiddleEarth"
            )
            tags = ["Shorts", "The Silmarillion", "Akallabeth", "Numenor", "Sauron", "Ar-Pharazon", "Elendil", "Isildur", "Tolkien", "Chronicles of Arda"]
            try:
                vid = u7.resumable_upload_stdlib(fresh_token(), mp4, title, desc, tags, args.privacy, skey)
                state[skey] = vid
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                uploaded_shorts += 1
                print(f"PUBLISHED SHORT [{skey}] ({args.privacy}): https://youtube.com/shorts/{vid}", flush=True)
            except u7.QuotaExceededError as qe:
                STATE_F.write_text(json.dumps(state, indent=2), encoding="utf-8")
                rem = [s[0] for s in SHORTS_ORDER if s[0] not in state]
                print(
                    f"\n[QUOTA] YouTube daily upload quota reached after uploading {uploaded_shorts} Part VIII Short(s). "
                    f"{len(rem)} Short(s) remaining ({rem}); state saved cleanly for auto-resume.",
                    flush=True,
                )
                print(json.dumps({"uploaded": state, "remainingShorts": rem}, indent=2), flush=True)
                return

    rem = [s[0] for s in SHORTS_ORDER if s[0] not in state]
    print("\n=== PART VIII YOUTUBE UPLOAD SUMMARY ===", flush=True)
    print(json.dumps({"uploaded": state, "remainingShorts": rem}, indent=2), flush=True)


if __name__ == "__main__":
    main()
