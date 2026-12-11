#!/usr/bin/env python3
"""
Uploads strategy-tagged Shorts from shorts_experiment_manifest.json in clean daily batches
(default 4 Shorts per run — 1 from each of the 4 strategies S1/S2/S3/S4 so you get clean
side-by-side A/B/C/D analytics without spamming YouTube's Shorts shelf or exceeding API quota!).

Usage:
  local_engines/kokoro-venv/bin/python scripts/upload_shorts_batch.py --part part1 --limit 4 --privacy public
"""
import argparse
import json
import sys
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

ROOT = Path("/Users/te451223/Downloads/movie time")
sys.path.insert(0, str(ROOT / "scripts"))
from ecosystem_links import SHORTS_FOOTER  # noqa: E402
REL = ROOT / "data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release"
MANIFEST = REL / "shorts_experiment_manifest.json"
STATE_FILE = REL / "shorts_uploaded_state.json"
TOKEN = ROOT / "youtube_token.json"
SCOPES = ["https://www.googleapis.com/auth/youtube.force-ssl", "https://www.googleapis.com/auth/youtube.upload"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--part", default="all", help="part1, part2, part3, part4, ... or all")
    ap.add_argument("--limit", type=int, default=4)
    ap.add_argument("--privacy", choices=["unlisted", "public"], default="unlisted")
    ap.add_argument("--prioritize", default="S2_LoreCorrection", help="Winning strategy to double-weight while continuing A/B tests")
    args = ap.parse_args()

    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    state = json.loads(STATE_FILE.read_text(encoding="utf-8")) if STATE_FILE.exists() else {}

    # Double-weight winning strategy (e.g. S2_LoreCorrection) while rotating remaining strategies for ongoing A/B testing
    all_strats = ["S1_CuriosityGap", "S2_LoreCorrection", "S3_SeamlessLoop", "S4_SerializedLore"]
    order = [args.prioritize] + [s for s in all_strats if s != args.prioritize] if args.prioritize in all_strats else all_strats
    by_s = {s: [] for s in all_strats}
    parts = list(data.keys()) if args.part == "all" else [args.part]
    for p in parts:
        folder = REL / f"{p}_shorts_12"
        for sp in data[p]:
            if sp["id"] in state:
                continue
            by_s.setdefault(sp["strategy"], []).append((folder, sp))

    candidates = []
    # Pattern per 4-Short batch: 2 from winning strategy + 2 rotating test strategies
    while any(by_s.values()):
        for _ in range(2):
            if by_s[order[0]]:
                candidates.append(by_s[order[0]].pop(0))
        for st in order[1:]:
            if by_s[st]:
                candidates.append(by_s[st].pop(0))

    batch = candidates[: args.limit]
    if not batch:
        print("All Shorts in selected part(s) have already been uploaded!")
        return

    creds = Credentials.from_authorized_user_file(str(TOKEN), SCOPES)
    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        TOKEN.write_text(creds.to_json(), encoding="utf-8")
    yt = build("youtube", "v3", credentials=creds)

    from video_preupload_qa_gate import check_before_upload, record_draft_url

    for folder, sp in batch:
        mp4 = folder / sp["file"]
        if not mp4.exists():
            continue
        title = f"{sp['hook'].replace(chr(10), ' ')} #Shorts #Tolkien #TheSilmarillion"[:100]
        gate = check_before_upload(mp4, title=title, platform="youtube")
        if gate["recommendedPrivacy"] == "block":
            print(f"BLOCKED BY PRE-UPLOAD QA GATE [{sp['strategy']}] {sp['file']}: {gate['issues']}", flush=True)
            continue
        effective_privacy = "public" if (args.privacy == "public" and gate["canPublishPublic"]) else "unlisted"
        desc = (
            f"▶️ WATCH THE FULL ILLUSTRATED FILM:\nhttps://youtu.be/{sp['target']}\n"
            f"🎧 Available in 15 languages on Chronicles of Arda!"
            f"{SHORTS_FOOTER}\n"
            f"#Shorts #TheSilmarillion #Tolkien #LordOfTheRings #MiddleEarth #TolkienLore"
        )
        resp = yt.videos().insert(
            part="snippet,status",
            body={
                "snippet": {
                    "title": title,
                    "description": desc,
                    "tags": ["Shorts", "The Silmarillion", "Tolkien", "Lord of the Rings", "Middle-earth", "Tolkien lore", sp["strategy"]],
                    "categoryId": "24",
                    "defaultLanguage": "en-GB",
                    "defaultAudioLanguage": "en-GB",
                },
                "status": {"privacyStatus": effective_privacy, "embeddable": True, "selfDeclaredMadeForKids": False},
            },
            media_body=MediaFileUpload(str(mp4), mimetype="video/mp4", resumable=True),
        ).execute()
        vid = resp["id"]
        state[sp["id"]] = {"videoId": vid, "strategy": sp["strategy"], "target": sp["target"], "file": sp["file"], "privacy": effective_privacy, "reviewStatus": gate["reviewStatus"]}
        STATE_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")
        if effective_privacy != "public":
            record_draft_url(mp4, f"https://youtube.com/shorts/{vid}")
            print(f"STAGED FOR REVIEW (UNLISTED) [{sp['strategy']}] {sp['file']} -> https://youtube.com/shorts/{vid} | QA sheet: {gate['filmstripPath']}", flush=True)
        else:
            print(f"Uploaded (APPROVED PUBLIC) [{sp['strategy']}] {sp['file']} -> https://youtube.com/shorts/{vid} (Related -> {sp['target']})", flush=True)


if __name__ == "__main__":
    main()
