#!/usr/bin/env python3
"""
Resumable pure-stdlib uploader for canonical Part IX Series Finale Trilogy (9A, 9B, 9C) +
12 strategy-tagged Part IX Shorts to YouTube with custom thumbnails, English SRT captions,
chapters, Series Playlist (PLZKDzNUQJEVY), Hour-1 pinned debate comments, and graceful
quota-limit saving. Automatically fetches YouTube OAuth from Cloud Studio API Hub or local disk.

Usage:
  python3 scripts/upload_part9_youtube.py --approved --privacy public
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
STATE_F = REL / "part9_uploaded_state.json"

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
    ap.add_argument("--only", default="all", help="all, features, shorts, part9a, part9b, part9c")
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

    m9a = load_meta("part9a_forging_rings_of_power_realms_in_exile")
    m9b = load_meta("part9b_last_alliance_isildur_shadow_of_third_age")
    m9c = load_meta("part9c_istari_war_of_the_ring_grey_havens_finale")

    PARTS = [
        (
            "part9a",
            REL / "part9a_forging_rings_of_power_realms_in_exile/The_Silmarillion_Part_9A_Forging_of_the_Rings_One_Ring_1080p.mp4",
            REL / "part9a_forging_rings_of_power_realms_in_exile/thumbnail_1280x720.jpg",
            REL / "part9a_forging_rings_of_power_realms_in_exile/subtitles_en.srt",
            m9a.get("title") or "Forging the Rings of Power, Annatar & The One Ring | The Silmarillion Illustrated (Part 9A)",
            "Returning to Middle-earth in fair disguise as Annatar, Lord of Gifts, Sauron seduces Celebrimbor and the Elven-smiths of Eregion into forging the Great Rings of Power — before secretly forging the One Ring in the fires of Mount Doom, sparking the War of the Elves and Sauron, the founding of Rivendell, the rise of the Nine Nazgûl, and Elendil's Realms in Exile of Arnor and Gondor."
            + "\n\n" + ECOSYSTEM_BLOCK
            + u7.format_chapters(m9a)
            + "\n\n#TheSilmarillion #RingsOfPower #Annatar #Celebrimbor #OneRing #Sauron #Rivendell #Gondor #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Rings of Power", "Annatar", "Celebrimbor", "One Ring", "Eregion", "Sauron", "Nazgul", "Rivendell", "Palantiri", "Tolkien lore", "Chronicles of Arda"],
            ("If Celebrimbor had heeded Gil-galad and Galadriel's distrust of Annatar, could Sauron ever have conquered Middle-earth?", "part9a"),
        ),
        (
            "part9b",
            REL / "part9b_last_alliance_isildur_shadow_of_third_age/The_Silmarillion_Part_9B_Last_Alliance_Isildur_Third_Age_1080p.mp4",
            REL / "part9b_last_alliance_isildur_shadow_of_third_age/thumbnail_1280x720.jpg",
            REL / "part9b_last_alliance_isildur_shadow_of_third_age/subtitles_en.srt",
            m9b.get("title") or "The Last Alliance, Fall of Sauron & Isildur's Bane | The Silmarillion Illustrated (Part 9B)",
            "After Sauron assaults Minas Ithil, High King Gil-galad and Elendil the Tall forge the Last Alliance of Elves and Men — marching to the Black Gate and laying seven-year siege to Barad-dûr. On the slopes of Orodruin, Gil-galad and Elendil cast down the Dark Lord at the cost of their lives, Isildur claims the One Ring as weregild before meeting his doom at the Gladden Fields, and the Three Elven Rings endure in secret through the long shadow of the Third Age."
            + "\n\n" + ECOSYSTEM_BLOCK
            + u7.format_chapters(m9b)
            + "\n\n#TheSilmarillion #LastAlliance #GilGalad #Elendil #Isildur #Sauron #BaradDur #ThirdAge #TolkienLore #LordOfTheRings #ChroniclesOfArda",
            ["The Silmarillion", "Last Alliance", "Gil-galad", "Elendil", "Isildur", "Gladden Fields", "Barad-dur", "Three Elven Rings", "Stewards of Gondor", "Tolkien lore", "Chronicles of Arda"],
            ("Could ANY mortal — even Elrond or Aragorn — have willingly cast the One Ring into Mount Doom after the Siege of Barad-dûr?", "part9b"),
        ),
        (
            "part9c",
            REL / "part9c_istari_war_of_the_ring_grey_havens_finale/The_Silmarillion_Part_9C_War_of_the_Ring_Grey_Havens_Finale_1080p.mp4",
            REL / "part9c_istari_war_of_the_ring_grey_havens_finale/thumbnail_1280x720.jpg",
            REL / "part9c_istari_war_of_the_ring_grey_havens_finale/subtitles_en.srt",
            m9c.get("title") or "The Istari, War of the Ring & The Grey Havens | The Silmarillion Illustrated (Part 9C · SERIES FINALE)",
            "The grand series finale of The Silmarillion Illustrated: from the arrival of the Five Wizards (Istari) — Gandalf, Saruman, and Radagast — and the White Council's strike on Dol Guldur, to the discovery of the One Ring by Halflings, the War of the Ring, the unmaking of Sauron in Mount Doom, the coronation of King Elessar (Aragorn), and the final White Ship sailing from the Grey Havens into the Uttermost West as the Elder Days come to their end."
            + "\n\n" + ECOSYSTEM_BLOCK
            + u7.format_chapters(m9c)
            + "\n\n#TheSilmarillion #WarOfTheRing #Istari #Gandalf #Saruman #Aragorn #GreyHavens #LordOfTheRings #TolkienLore #ChroniclesOfArda",
            ["The Silmarillion", "Series Finale", "Istari", "Gandalf", "Saruman", "White Council", "Dol Guldur", "War of the Ring", "Frodo", "Aragorn", "Grey Havens", "Tolkien lore", "Chronicles of Arda"],
            ("Across all 9 Parts of The Silmarillion Illustrated — from Ainulindalë to the Grey Havens — which single moment hit you hardest?", "part9c"),
        ),
    ]

    if args.only in ("all", "features", "part9a", "part9b", "part9c"):
        for key, mp4, thumb, srt, title, desc, tags, (debate_q, slug) in PARTS:
            if args.only in ("part9a", "part9b", "part9c") and args.only != key:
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
        ("short_01", "part9a", "01_S2_LoreCorrection_AnnatarDeceivesCelebrimbor_9A.mp4", "Sauron Walked Into Eregion as a Fair Lord of Gifts"),
        ("short_06", "part9b", "06_S2_LoreCorrection_GilGaladElendilVsSauron_9B.mp4", "Who Actually Defeated Sauron on the Slopes of Mount Doom"),
        ("short_10", "part9c", "10_S2_LoreCorrection_SarumanBetraysWhiteCouncil_9C.mp4", "Saruman Secretly Hunted the One Ring Decades Before Frodo Was Born"),
        # S1_CuriosityGap
        ("short_02", "part9a", "02_S1_CuriosityGap_TheThreeElvenRingsHidden_9A.mp4", "The Three Elven Rings Sauron Never Touched or Found"),
        ("short_05", "part9b", "05_S1_CuriosityGap_LastAllianceMarchesOnMordor_9B.mp4", "The Greatest Army Since the First Age Marched on Mordor"),
        ("short_09", "part9c", "09_S1_CuriosityGap_FiveWizardsSentFromValinor_9C.mp4", "Why the Valar Sent Five Wizards Disguised as Old Men"),
        # S3_SeamlessLoop
        ("short_03", "part9a", "03_S3_SeamlessLoop_NineMortalMenBecomeNazgul_9A.mp4", "How Nine Great Human Kings Became the Undying Nazgûl"),
        ("short_07", "part9b", "07_S3_SeamlessLoop_IsildurGladdenFieldsAmbush_9B.mp4", "The Exact Moment the One Ring Betrayed Isildur to His Death"),
        ("short_11", "part9c", "11_S3_SeamlessLoop_MountDoomDestructionOfRing_9C.mp4", "The One Ring Unmade Where Sauron Forged It in Fire"),
        # S4_SerializedLore
        ("short_04", "part9a", "04_S4_SerializedLore_SevenPalantiriOfNumenor_9A.mp4", "The Seven Seeing-Stones Brought Out of Fallen Númenor"),
        ("short_08", "part9b", "08_S4_SerializedLore_ThreeBearersOfElvenRings_9B.mp4", "The Three Secret Keepers of the Elven Rings of Power"),
        ("short_12", "part9c", "12_S4_SerializedLore_LastShipGreyHavensFinale_9C.mp4", "The Last Ship Sailed West and The Silmarillion Ended"),
    ]

    shorts_dir = REL / "part9_shorts_12"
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
                "#Shorts #TheSilmarillion #RingsOfPower #LordOfTheRings #Sauron #Tolkien #MiddleEarth"
            )
            tags = ["Shorts", "The Silmarillion", "Rings of Power", "Lord of the Rings", "Sauron", "Gandalf", "Isildur", "Tolkien", "Chronicles of Arda"]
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
                    f"\n[QUOTA] YouTube daily upload quota reached after uploading {uploaded_shorts} Part IX Short(s). "
                    f"{len(rem)} Short(s) remaining ({rem}); state saved cleanly for auto-resume.",
                    flush=True,
                )
                print(json.dumps({"uploaded": state, "remainingShorts": rem}, indent=2), flush=True)
                return

    rem = [s[0] for s in SHORTS_ORDER if s[0] not in state]
    print("\n=== PART IX YOUTUBE UPLOAD SUMMARY ===", flush=True)
    print(json.dumps({"uploaded": state, "remainingShorts": rem}, indent=2), flush=True)


if __name__ == "__main__":
    main()
