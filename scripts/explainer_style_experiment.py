#!/usr/bin/env python3
"""
Chronicles of Arda — A/B/C/D Explainer Style Experiment Tracker & Publisher.

Tracks local QA + render performance across the 4 pure-code explainer styles
(`arda-war-map-3d`, `arda-noir-dossier`, `arda-cosmic-scale`, `arda-storybook-cutout`),
uploads approved pilots cleanly to YouTube Shorts with uniform metadata/hashtags,
and scores live YouTube engagement to determine which visual style performs best.

Usage:
  local_engines/kokoro-venv/bin/python3 scripts/explainer_style_experiment.py --record
  local_engines/kokoro-venv/bin/python3 scripts/explainer_style_experiment.py --upload --approved --privacy public
  local_engines/kokoro-venv/bin/python3 scripts/explainer_style_experiment.py --score
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from ecosystem_links import SHORTS_FOOTER  # noqa: E402
from video_preupload_qa_gate import check_before_upload  # noqa: E402

REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
EXP_DIR = REL / "explainer_experiments"
LEDGER_F = REL / "explainer_style_experiments.json"
TOKEN_F = ROOT / "youtube_token.json"

STYLES_META = [
    {
        "id": "arda-war-map-3d",
        "label": "3D Tactical War Map",
        "inspiration": "Epic History / BazBattles",
        "hookTitle": "How Morgoth Broke the 400-Year Siege in ONE Night #Shorts #Tolkien #TheSilmarillion",
        "summary": "Dagor Bragollach — Battle of Sudden Flame in 3D relief: how Thangorodrim's fire rivers shattered Beleriand's northern siege.",
    },
    {
        "id": "arda-noir-dossier",
        "label": "Dark Investigative Noir Dossier",
        "inspiration": "LEMMiNO / Fern",
        "hookTitle": "Why Sauron NEVER Found the Two Blue Wizards #Shorts #Tolkien #LordOfTheRings",
        "summary": "An archival lore dossier examining Tolkien Letter #211 vs his late revision on Alatar & Pallando's hidden Eastern rebellion.",
    },
    {
        "id": "arda-cosmic-scale",
        "label": "Flat-Vector Exponential Scale",
        "inspiration": "Kurzgesagt / MetaBallStudios",
        "hookTitle": "How Big Was Ancalagon Compared to Smaug? (Exact Scale) #Shorts #Tolkien #Dragons",
        "summary": "From 1.8m Knight and 6m Balrog to 60m Smaug, 120m Glaurung, and Ancalagon the Black crushing the Peaks of Thangorodrim.",
    },
    {
        "id": "arda-storybook-cutout",
        "label": "Illuminated Paper-Cut Fable",
        "inspiration": "TED-Ed / Vox Editorial",
        "hookTitle": "How One Song Created Middle-earth (And Melkor Scarred It) #Shorts #TheSilmarillion #Tolkien",
        "summary": "Ainulindalë told in layered paper-cut depth: harmonic waves of the Ainur splintered by Melkor's discord into Eä and the Two Trees.",
    },
]


def load_ledger() -> dict:
    if LEDGER_F.exists():
        return json.loads(LEDGER_F.read_text(encoding="utf-8"))
    return {"updatedAt": "", "styles": {}}


def save_ledger(data: dict):
    data["updatedAt"] = datetime.now(timezone.utc).isoformat()
    LEDGER_F.parent.mkdir(parents=True, exist_ok=True)
    LEDGER_F.write_text(json.dumps(data, indent=2), encoding="utf-8")


def cmd_record():
    ledger = load_ledger()
    rows = []
    for sm in STYLES_META:
        sid = sm["id"]
        rf = EXP_DIR / sid / "render_report_shorts_9x16.json"
        if not rf.exists():
            print(f"[SKIP] No 9:16 render report yet for {sid} ({rf})")
            continue
        rep = json.loads(rf.read_text(encoding="utf-8"))
        cur = ledger["styles"].get(sid, {})
        meta = rep.get("meta") or {}
        entry = {
            **cur,
            **sm,
            "mp4Path": rep["mp4Path"],
            "srtPath": rep.get("srtPath", ""),
            "filmstripPath": rep.get("filmstripPath", ""),
            "poster16x9Path": rep.get("poster16x9Path", ""),
            "durationSec": rep.get("durationSec"),
            "renderSec": rep.get("renderSec"),
            "sizeMb": meta.get("sizeMb"),
            "meanVolumeDb": meta.get("meanVolumeDb"),
            "maxVolumeDb": meta.get("maxVolumeDb"),
            "blackFrames": meta.get("blackFrames"),
            "readcheckPassed": rep.get("readcheckPassed"),
            "qaPassed": rep.get("qaPassed"),
        }
        ledger["styles"][sid] = entry
        rows.append(entry)
    save_ledger(ledger)
    print("\n=== EXPLAINER STYLE EXPERIMENT LEDGER RECORDED ===")
    for r in rows:
        print(
            f"  {r['id']:22s} | {r['label']:32s} | render={r['renderSec']}s | "
            f"{r['sizeMb']} MB | dur={r['durationSec']}s | vol={r['meanVolumeDb']} dB | QA={r['qaPassed']}"
        )
    print(f"Saved -> {LEDGER_F}")


def build_yt():
    if not TOKEN_F.exists():
        raise FileNotFoundError(f"Missing YouTube OAuth token at {TOKEN_F}")
    # NEVER pass scopes=[...] override to from_authorized_user_file
    creds = Credentials.from_authorized_user_file(str(TOKEN_F))
    if not creds.valid and creds.refresh_token:
        creds.refresh(Request())
        TOKEN_F.write_text(creds.to_json(), encoding="utf-8")
    return build("youtube", "v3", credentials=creds)


def cmd_upload(privacy: str, approved: bool):
    if not approved:
        print("BLOCKED BY QA GATE: Run --record, visually verify filmstrips, and pass --approved.", file=sys.stderr)
        sys.exit(2)
    ledger = load_ledger()
    yt = build_yt()

    for sm in STYLES_META:
        sid = sm["id"]
        entry = ledger["styles"].get(sid)
        if not entry:
            print(f"[SKIP] Run --record first for {sid}")
            continue
        if entry.get("youtubeId"):
            print(f"Already uploaded [{sid}]: https://youtube.com/shorts/{entry['youtubeId']}")
            continue

        mp4 = Path(entry["mp4Path"])
        if not mp4.exists():
            print(f"[SKIP] Missing MP4 for {sid}: {mp4}")
            continue

        gate = check_before_upload(mp4, title=sm["hookTitle"], platform="youtube")
        eff_privacy = privacy
        if eff_privacy == "public" and not gate.get("canPublishPublic"):
            print(f"[QA GATE] {sid} not explicitly approved in QA queue -> uploading unlisted.")
            eff_privacy = "unlisted"

        desc = (
            f"{sm['summary']}\n\n"
            f"Visual Experiment Style: {sm['label']} ({sm['inspiration']})\n"
            f"{SHORTS_FOOTER}\n"
            "#Shorts #TheSilmarillion #Tolkien #TolkienLore #MiddleEarth #ChroniclesOfArda"
        )
        media = MediaFileUpload(str(mp4), mimetype="video/mp4", chunksize=2 * 1024 * 1024, resumable=True)
        req = yt.videos().insert(
            part="snippet,status",
            body={
                "snippet": {
                    "title": sm["hookTitle"][:100],
                    "description": desc[:4950],
                    "tags": ["Shorts", "The Silmarillion", "Tolkien", "Tolkien Lore", "Middle-earth", sm["label"], "Chronicles of Arda"],
                    "categoryId": "27",
                    "defaultLanguage": "en-GB",
                    "defaultAudioLanguage": "en-GB",
                },
                "status": {"privacyStatus": eff_privacy, "selfDeclaredMadeForKids": False},
            },
            media_body=media,
        )
        resp = None
        while resp is None:
            _, resp = req.next_chunk()
        vid = resp["id"]
        entry["youtubeId"] = vid
        entry["youtubeUrl"] = f"https://youtube.com/shorts/{vid}"
        entry["privacy"] = eff_privacy
        entry["uploadedAt"] = datetime.now(timezone.utc).isoformat()
        ledger["styles"][sid] = entry
        save_ledger(ledger)
        print(f"UPLOADED [{sid}] ({eff_privacy}): https://youtube.com/shorts/{vid}", flush=True)


def cmd_score():
    ledger = load_ledger()
    uploaded = [(sid, e) for sid, e in ledger.get("styles", {}).items() if e.get("youtubeId")]
    if not uploaded:
        print("No uploaded explainer style Shorts found yet in ledger.")
        return

    yt = build_yt()
    ids = ",".join(e["youtubeId"] for _, e in uploaded)
    resp = yt.videos().list(part="snippet,statistics", id=ids).execute()
    by_id = {it["id"]: it for it in resp.get("items", [])}

    ranked = []
    for sid, e in uploaded:
        it = by_id.get(e["youtubeId"], {})
        st = it.get("statistics", {})
        views = int(st.get("viewCount", 0) or 0)
        likes = int(st.get("likeCount", 0) or 0)
        comments = int(st.get("commentCount", 0) or 0)
        eng_rate = round(((likes + comments * 2) / max(1, views)) * 100.0, 2)
        score = views + likes * 10 + comments * 25
        e["metrics"] = {"views": views, "likes": likes, "comments": comments, "engagementRatePct": eng_rate, "compositeScore": score}
        ledger["styles"][sid] = e
        ranked.append((score, sid, e))

    save_ledger(ledger)
    ranked.sort(reverse=True, key=lambda x: x[0])
    print("\n=== CHRONICLES OF ARDA EXPLAINER STYLE LEADERBOARD ===")
    for pos, (sc, sid, e) in enumerate(ranked, 1):
        m = e["metrics"]
        print(
            f"  #{pos} {sid:22s} | views={m['views']:5d} | likes={m['likes']:4d} | comments={m['comments']:3d} "
            f"| eng={m['engagementRatePct']:5.2f}% | score={sc} | https://youtube.com/shorts/{e['youtubeId']}"
        )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--record", action="store_true", help="Record local QA & render stats into experiment ledger")
    ap.add_argument("--upload", action="store_true", help="Upload QA-approved experiment Shorts to YouTube")
    ap.add_argument("--approved", action="store_true", help="Human sign-off after inspecting filmstrips")
    ap.add_argument("--privacy", choices=["public", "unlisted", "private"], default="unlisted")
    ap.add_argument("--score", action="store_true", help="Fetch live YouTube analytics & rank best-performing style")
    args = ap.parse_args()

    if args.record:
        cmd_record()
    if args.upload:
        cmd_upload(args.privacy, args.approved)
    if args.score:
        cmd_score()
    if not (args.record or args.upload or args.score):
        ap.print_help()


if __name__ == "__main__":
    main()
