#!/usr/bin/env python3
"""
Chronicles of Arda — Cloud Studio 1-Click YouTube Publisher
Invoked by MovieTime GPU Companion v2.2.0 when claiming a `youtube_publish` job from
https://studio.chroniclesofarda.com. Downloads the selected R2 video (or uses a synced local copy),
uploads directly to @ChroniclesOfArdaTV via YouTube Data API v3, applies custom thumbnail &
posts an engagement debate comment if provided, and prints `CLOUD_YT_RESULT:{...}` to stdout.
"""
import argparse
import json
import os
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

ROOT = Path("/Users/te451223/Downloads/movie time")
UA = "MovieTime-Cloud-YouTube-Publisher/2.2"

ECOSYSTEM_FOOTER = """

────────────────────────────────────────
⚔️ ENTER THE LIVING WORLD OF ARDA
🗺️ Interactive Tolkien Atlas, 26 Books & Letters: https://chroniclesofarda.com
🗣️ Learn Quenya, Sindarin & Khuzdul (Free Academy): https://chroniclesofarda.com/languages
🎁 Free 17-Page Illustrated Art Book + 1K Giveaway: https://chroniclesofarda.com/giveaway
🛡️ Official Chronicles of Arda Merch & Apparel: https://shop.chroniclesofarda.com
🎙️ Listen on Podcast RSS: https://studio.chroniclesofarda.com/podcast/feed.xml
"""


def download_from_r2(cloud_url: str, token: str, r2_key: str, dest: Path) -> Path:
    encoded = urllib.parse.quote(r2_key, safe="/")
    req = urllib.request.Request(
        f"{cloud_url.rstrip('/')}/api/r2/object/{encoded}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=300) as resp, open(dest, "wb") as f:
        while True:
            chunk = resp.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)
    return dest


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True, help="Path to JSON spec file")
    args = ap.parse_args()

    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    cloud_url = str(spec.get("cloudUrl") or "https://studio.chroniclesofarda.com").rstrip("/")
    token = os.environ.get("MOVIETIME_WORKER_TOKEN", "").strip()
    r2_key = str(spec.get("r2Key") or "").strip()
    title = str(spec.get("title") or "Chronicles of Arda").strip()[:100]
    description = str(spec.get("description") or "").strip()
    privacy = str(spec.get("privacy") or "unlisted").strip().lower()
    if privacy not in ("public", "unlisted", "private"):
        privacy = "unlisted"
    debate_q = str(spec.get("debateQuestion") or "").strip()
    thumb_r2_key = str(spec.get("thumbnailR2Key") or "").strip()
    is_short = bool(spec.get("isShort") or "/shorts/" in r2_key.lower() or "#shorts" in title.lower())
    yt_token_file = Path(str(spec.get("youtubeTokenFile") or "youtube_token.json")).name
    custom_footer = str(spec.get("footerTemplate") or "").strip()
    brand_website = str(spec.get("websiteUrl") or "").strip()

    if not r2_key:
        raise RuntimeError("Missing r2Key in youtube_publish spec")
    if not token:
        raise RuntimeError("Missing MOVIETIME_WORKER_TOKEN environment variable")

    yt_token_path = ROOT / yt_token_file
    if not yt_token_path.exists():
        yt_token_path = ROOT / "youtube_token.json"
    if not yt_token_path.exists():
        raise RuntimeError(f"YouTube OAuth token not found at {yt_token_path}")

    footer_to_use = ("\n\n────────────────────────────────────────\n" + custom_footer) if custom_footer else ECOSYSTEM_FOOTER
    if (brand_website and brand_website.lower() not in description.lower()) or (not brand_website and "chroniclesofarda.com" not in description.lower()):
        description = (description + footer_to_use).strip()
    if is_short and "#shorts" not in title.lower() and "#shorts" not in description.lower():
        description = description + "\n\n#Shorts"
    description = description[:4900]

    tmp_dir = Path(tempfile.mkdtemp(prefix="cloud_yt_pub_"))
    try:
        video_path = download_from_r2(cloud_url, token, r2_key, tmp_dir / "upload.mp4")
        if video_path.stat().st_size < 10_000:
            raise RuntimeError(f"Downloaded video too small ({video_path.stat().st_size} bytes)")

        creds = Credentials.from_authorized_user_file(str(yt_token_path))
        yt = build("youtube", "v3", credentials=creds)

        tags = [
            "Tolkien",
            "The Silmarillion",
            "Lord of the Rings",
            "Middle-earth",
            "Chronicles of Arda",
            "First Age",
            "Fantasy Lore",
        ]
        if is_short:
            tags.append("Shorts")

        body = {
            "snippet": {
                "title": title,
                "description": description,
                "tags": tags,
                "categoryId": "24",  # Entertainment
                "defaultLanguage": "en",
            },
            "status": {
                "privacyStatus": privacy,
                "selfDeclaredMadeForKids": False,
            },
        }

        media = MediaFileUpload(str(video_path), mimetype="video/mp4", chunksize=4 * 1024 * 1024, resumable=True)
        req = yt.videos().insert(part="snippet,status", body=body, media_body=media)
        resp = None
        while resp is None:
            _, resp = req.next_chunk()

        vid = resp["id"]
        yt_url = f"https://youtube.com/shorts/{vid}" if is_short else f"https://youtu.be/{vid}"

        # Optional custom thumbnail
        if thumb_r2_key:
            try:
                ext = ".png" if thumb_r2_key.lower().endswith(".png") else ".jpg"
                thumb_path = download_from_r2(cloud_url, token, thumb_r2_key, tmp_dir / f"thumb{ext}")
                mime = "image/png" if ext == ".png" else "image/jpeg"
                yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(thumb_path), mimetype=mime)).execute()
            except Exception as te:
                print(f"[Thumbnail warning] {te}", flush=True)

        # Optional debate starter comment (only works once video is public/unlisted)
        if debate_q and privacy in ("public", "unlisted"):
            try:
                yt.commentThreads().insert(
                    part="snippet",
                    body={
                        "snippet": {
                            "videoId": vid,
                            "topLevelComment": {
                                "snippet": {
                                    "textOriginal": (
                                        f"{debate_q}\n\n"
                                        "Claim our FREE 17-Page Illustrated Art Book & enter the 1K Sub Merch Giveaway -> "
                                        "https://chroniclesofarda.com/giveaway"
                                    )
                                }
                            },
                        }
                    },
                ).execute()
            except Exception as ce:
                print(f"[Comment warning] {ce}", flush=True)

        result = {
            "ok": True,
            "videoId": vid,
            "youtubeUrl": yt_url,
            "youtubeTitle": title,
            "privacy": privacy,
            "isShort": is_short,
        }
        print("CLOUD_YT_RESULT:" + json.dumps(result), flush=True)
    finally:
        for p in tmp_dir.glob("*"):
            try:
                p.unlink()
            except Exception:
                pass
        try:
            tmp_dir.rmdir()
        except Exception:
            pass


if __name__ == "__main__":
    main()
