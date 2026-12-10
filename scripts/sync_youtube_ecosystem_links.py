#!/usr/bin/env python3
"""
Syncs EVERY published video & Short on @ChroniclesOfArdaTV to include:
- chroniclesofarda.com (Interactive Atlas, Languages, Games, 26 Books & Letters)
- chroniclesofarda.com/giveaway (1,000-Subscriber Merch & Art Book Giveaway)
- chroniclesofarda.com/free-guide (Free 17-Page Art Book)
- shop.chroniclesofarda.com (Official Shopify Subdomain)
Idempotent: safe to re-run whenever new giveaways or pages launch.
"""
import sys
import time
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

ROOT = Path("/Users/te451223/Downloads/movie time")
sys.path.insert(0, str(ROOT / "scripts"))
from ecosystem_links import attach_ecosystem_footer, PINNED_COMMENT_TEMPLATE  # noqa: E402

TOKEN = ROOT / "youtube_token.json"
SCOPES = ["https://www.googleapis.com/auth/youtube.force-ssl"]


def main():
    creds = Credentials.from_authorized_user_file(str(TOKEN), SCOPES)
    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        TOKEN.write_text(creds.to_json(), encoding="utf-8")
    yt = build("youtube", "v3", credentials=creds)

    ch = yt.channels().list(part="contentDetails", mine=True).execute()["items"][0]
    uploads_pl = ch["contentDetails"]["relatedPlaylists"]["uploads"]

    video_ids = []
    next_token = None
    while True:
        res = yt.playlistItems().list(
            part="contentDetails",
            playlistId=uploads_pl,
            maxResults=50,
            pageToken=next_token,
        ).execute()
        for item in res.get("items", []):
            video_ids.append(item["contentDetails"]["videoId"])
        next_token = res.get("nextPageToken")
        if not next_token:
            break

    print(f"Found {len(video_ids)} channel videos to inspect/sync...", flush=True)
    updated = 0
    skipped = 0

    for i in range(0, len(video_ids), 25):
        batch = video_ids[i : i + 25]
        vresp = yt.videos().list(part="snippet,contentDetails,status", id=",".join(batch)).execute()
        for v in vresp.get("items", []):
            vid = v["id"]
            sn = v["snippet"]
            title = sn.get("title", "")
            old_desc = sn.get("description", "")
            is_short = "#shorts" in title.lower() or "#shorts" in old_desc.lower()
            new_desc = attach_ecosystem_footer(old_desc, is_short=is_short)

            if new_desc.strip() == old_desc.strip():
                skipped += 1
                continue

            body = {
                "id": vid,
                "snippet": {
                    "title": title,
                    "description": new_desc,
                    "categoryId": sn.get("categoryId", "24"),
                },
            }
            if sn.get("tags"):
                body["snippet"]["tags"] = sn["tags"]
            if sn.get("defaultLanguage"):
                body["snippet"]["defaultLanguage"] = sn["defaultLanguage"]
            if sn.get("defaultAudioLanguage"):
                body["snippet"]["defaultAudioLanguage"] = sn["defaultAudioLanguage"]

            try:
                yt.videos().update(part="snippet", body=body).execute()
                updated += 1
                print(f"  [UPDATED] {vid} | {'SHORT' if is_short else 'LONG '} | {title[:60]}", flush=True)
                time.sleep(0.25)
            except Exception as exc:
                print(f"  [ERR] {vid}: {exc}", flush=True)

    # Also post Giveaway + Art Book top comment on flagship long-form videos (if not already posted)
    flagships = [
        "tN6g2emuL1U", "H4-16R375VQ", "-5O4ggfSyQU", "NFRji8Hzvq4",
        "J90DeyDUs5Q", "QU69sfNdflQ", "ofrKNpKxs6M", "LuJ-OlYzOlI",
        "miHy96FETiU", "yaSCRJJ5kic",
    ]
    commented = 0
    for vid in flagships:
        try:
            threads = yt.commentThreads().list(part="snippet", videoId=vid, maxResults=20).execute()
            already = any(
                "chroniclesofarda.com/giveaway" in t["snippet"]["topLevelComment"]["snippet"].get("textOriginal", "")
                for t in threads.get("items", [])
            )
            if already:
                continue
            yt.commentThreads().insert(
                part="snippet",
                body={
                    "snippet": {
                        "videoId": vid,
                        "topLevelComment": {"snippet": {"textOriginal": PINNED_COMMENT_TEMPLATE}},
                    }
                },
            ).execute()
            commented += 1
            print(f"  [COMMENT POSTED] {vid}", flush=True)
            time.sleep(0.3)
        except Exception as exc:
            print(f"  [COMMENT SKIP/ERR] {vid}: {exc}", flush=True)

    print(f"DONE! Updated={updated}, AlreadySynced={skipped}, GiveawayCommentsPosted={commented}", flush=True)


if __name__ == "__main__":
    main()
