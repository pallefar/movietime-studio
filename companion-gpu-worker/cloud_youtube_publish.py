#!/usr/bin/env python3
"""
Chronicles of Arda — Cross-OS Cloud Studio 1-Click YouTube Publisher (Windows RTX 3090 + macOS)
Invoked by MovieTime GPU Companion v2.10.25+ when claiming a `youtube_publish` job from
https://studio.chroniclesofarda.com (or via Antigravity automation).

Features:
- Works identically on Windows (RTX 3090) and macOS (Apple Silicon) with zero hardcoded paths.
- Uses synced Cloud Studio `youtube_oauth` credentials (YOUTUBE_OAUTH_TOKEN_JSON) OR local `youtube_token.json`.
- Zero mandatory external dependencies: uses `googleapiclient` when installed, or falls back to
  pure Python stdlib OAuth2 refresh + YouTube Data API v3 resumable HTTPS upload!
- Mandatory Pre-Upload QA Gate: verifies video/audio integrity via ffprobe (if installed) and
  downgrades unapproved `public` uploads to `unlisted` unless `approved: true` is set.
"""
import argparse
import json
import os
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

socket.setdefaulttimeout(300)

UA = "MovieTime-Cloud-YouTube-Publisher/2.10.25"

ECOSYSTEM_FOOTER = """

────────────────────────────────────────
⚔️ ENTER THE LIVING WORLD OF ARDA
🗺️ Interactive Tolkien Atlas, 26 Books & Letters: https://chroniclesofarda.com
🗣️ Learn Quenya, Sindarin & Khuzdul (Free Academy): https://chroniclesofarda.com/languages
🎁 Free 17-Page Illustrated Art Book + 1K Giveaway: https://chroniclesofarda.com/giveaway
🛡️ Official Chronicles of Arda Merch & Apparel (ARDA15): https://shop.chroniclesofarda.com/discount/ARDA15
🎙️ Listen on Podcast RSS: https://studio.chroniclesofarda.com/podcast/feed.xml
"""


def download_from_r2(cloud_url: str, token: str, r2_key: str, dest: Path) -> Path:
    import hashlib
    encoded = urllib.parse.quote(r2_key, safe="/")
    req = urllib.request.Request(
        f"{cloud_url.rstrip('/')}/api/r2/object/{encoded}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as resp, open(dest, "wb") as f:
            while True:
                chunk = resp.read(1024 * 1024)
                if not chunk:
                    break
                f.write(chunk)
        return dest
    except urllib.error.HTTPError as he:
        if he.code != 404:
            raise
    # Transparently reassemble chunked R2 uploads (<r2_key>.chunks.json + .partNNN)
    m_enc = urllib.parse.quote(f"{r2_key}.chunks.json", safe="/")
    m_req = urllib.request.Request(
        f"{cloud_url.rstrip('/')}/api/r2/object/{m_enc}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="GET",
    )
    with urllib.request.urlopen(m_req, timeout=60) as mr:
        manifest = json.loads(mr.read().decode("utf-8"))
    parts = manifest.get("parts") or []
    if not parts:
        raise RuntimeError(f"Chunked R2 manifest for {r2_key} has no parts")
    full_sha = hashlib.sha256()
    with open(dest, "wb") as f:
        for part in parts:
            p_enc = urllib.parse.quote(part["key"], safe="/")
            p_req = urllib.request.Request(
                f"{cloud_url.rstrip('/')}/api/r2/object/{p_enc}",
                headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
                method="GET",
            )
            with urllib.request.urlopen(p_req, timeout=300) as pr:
                while True:
                    buf = pr.read(1024 * 1024)
                    if not buf:
                        break
                    full_sha.update(buf)
                    f.write(buf)
    expected = manifest.get("sha256")
    if expected and full_sha.hexdigest() != expected:
        raise RuntimeError(f"SHA-256 mismatch reassembling chunked R2 object {r2_key}")
    return dest


def resolve_youtube_token_data(
    yt_token_file: str,
    cloud_url: str = "",
    worker_token: str = "",
) -> tuple[dict, Path | None]:
    """Load YouTube OAuth authorized_user JSON from env, local disk, or Cloud Studio API Hub."""
    env_json = (os.environ.get("YOUTUBE_OAUTH_TOKEN_JSON") or "").strip()
    if env_json:
        try:
            data = json.loads(env_json)
            if isinstance(data, dict) and (data.get("refresh_token") or data.get("token")):
                return data, None
        except Exception:
            pass

    here = Path(__file__).resolve().parent
    fname = Path(yt_token_file or "youtube_token.json").name
    candidates = [
        here / fname,
        here.parent / fname,
        here / "youtube_token.json",
        here.parent / "youtube_token.json",
        Path.home() / "movietime-studio" / fname,
        Path.home() / "Downloads" / "movie time" / fname,
        Path.home() / "Downloads" / "movie time" / "youtube_token.json",
    ]
    for c in candidates:
        if c.exists() and c.is_file():
            try:
                data = json.loads(c.read_text(encoding="utf-8"))
                if isinstance(data, dict) and (data.get("refresh_token") or data.get("token")):
                    return data, c
            except Exception:
                continue

    if cloud_url and worker_token:
        try:
            req = urllib.request.Request(
                f"{cloud_url.rstrip('/')}/api/workers/provider-creds?provider=youtube_oauth",
                headers={"Authorization": f"Bearer {worker_token}", "User-Agent": UA},
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
                raw = str(payload.get("apiKey") or "").strip()
                if raw:
                    data = json.loads(raw)
                    if isinstance(data, dict) and (data.get("refresh_token") or data.get("token")):
                        return data, None
        except Exception:
            pass

    raise RuntimeError(
        "YouTube OAuth token not found locally or in Cloud Studio API Hub ('youtube_oauth'). "
        "Run `python3 scripts/sync_youtube_keys_and_upload.py --sync-keys-only` on the Mac holding youtube_token.json, "
        "or save it under Cloud Studio -> API Hub -> youtube_oauth."
    )


def verify_media_qa(video_path: Path) -> None:
    """Lightweight pre-upload QA check: ensure non-empty MP4 and valid video+audio streams if ffprobe exists."""
    size = video_path.stat().st_size
    if size < 10_000:
        raise RuntimeError(f"QA Gate failed: downloaded video too small ({size} bytes)")
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        return
    try:
        out = subprocess.check_output(
            [ffprobe, "-v", "error", "-show_entries", "stream=codec_type", "-of", "json", str(video_path)],
            text=True,
            timeout=30,
        )
        streams = json.loads(out).get("streams") or []
        types = {s.get("codec_type") for s in streams}
        if "video" not in types:
            raise RuntimeError("QA Gate failed: video file has no video stream.")
        if "audio" not in types:
            raise RuntimeError("QA Gate failed: video file has no audio stream (silent upload blocked).")
    except RuntimeError:
        raise
    except Exception:
        # Don't fail upload if ffprobe had an environment quirk, only if streams explicitly fail
        pass


def _refresh_access_token_stdlib(token_data: dict) -> str:
    """Refresh Google OAuth2 access token using pure Python stdlib."""
    refresh_token = token_data.get("refresh_token")
    client_id = token_data.get("client_id")
    client_secret = token_data.get("client_secret")
    token_uri = token_data.get("token_uri") or "https://oauth2.googleapis.com/token"
    if refresh_token and client_id and client_secret:
        payload = urllib.parse.urlencode({
            "client_id": client_id,
            "client_secret": client_secret,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        }).encode("utf-8")
        req = urllib.request.Request(
            token_uri,
            data=payload,
            headers={"Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            refreshed = json.loads(resp.read().decode("utf-8"))
            if refreshed.get("access_token"):
                return str(refreshed["access_token"])
    if token_data.get("token"):
        return str(token_data["token"])
    raise RuntimeError("Could not obtain YouTube OAuth2 access token (missing refresh_token/client_id/client_secret).")


def _upload_via_stdlib(
    token_data: dict,
    video_path: Path,
    body: dict,
    thumb_path: Path | None,
    debate_q: str,
    privacy: str,
    captions_path: Path | None = None,
) -> str:
    """Pure-stdlib YouTube Data API v3 resumable upload (works on fresh Windows Python with zero extra pip deps)."""
    access_token = _refresh_access_token_stdlib(token_data)
    file_size = video_path.stat().st_size

    # 1. Initiate resumable upload session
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
    with urllib.request.urlopen(init_req, timeout=60) as resp:
        upload_url = resp.headers.get("Location")
    if not upload_url:
        raise RuntimeError("YouTube resumable upload did not return a Location header.")

    # 2. Stream file in 8MB chunks
    chunk_size = 8 * 1024 * 1024
    vid = ""
    with open(video_path, "rb") as f:
        offset = 0
        while offset < file_size:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            end = offset + len(chunk) - 1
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
            except urllib.error.HTTPError as he:
                if he.code == 308:
                    pass  # Resume incomplete — continue next chunk
                else:
                    err_body = he.read().decode("utf-8", errors="ignore")[:400]
                    raise RuntimeError(f"YouTube upload chunk failed ({he.code}): {err_body}") from he
            offset += len(chunk)

    if not vid:
        raise RuntimeError("YouTube upload finished without returning a video ID.")

    # 3. Optional custom thumbnail
    if thumb_path and thumb_path.exists():
        try:
            mime = "image/png" if thumb_path.suffix.lower() == ".png" else "image/jpeg"
            t_req = urllib.request.Request(
                f"https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId={urllib.parse.quote(vid)}&uploadType=media",
                data=thumb_path.read_bytes(),
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": mime,
                    "User-Agent": UA,
                },
                method="POST",
            )
            urllib.request.urlopen(t_req, timeout=60).read()
        except Exception as te:
            print(f"[Thumbnail warning] {te}", flush=True)

    # 4. Optional English .srt captions track
    if captions_path and captions_path.exists():
        _upload_captions_stdlib(access_token, vid, captions_path)

    # 5. Optional debate starter comment
    if debate_q and privacy in ("public", "unlisted"):
        try:
            comment_body = {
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
            }
            c_req = urllib.request.Request(
                "https://www.googleapis.com/youtube/v3/commentThreads?part=snippet",
                data=json.dumps(comment_body).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json; charset=UTF-8",
                    "User-Agent": UA,
                },
                method="POST",
            )
            urllib.request.urlopen(c_req, timeout=30).read()
        except Exception as ce:
            print(f"[Comment warning] {ce}", flush=True)

    return vid


def _upload_captions_stdlib(access_token: str, video_id: str, srt_path: Path, language: str = "en", name: str = "English") -> None:
    """Upload .srt captions via YouTube Data API v3 multipart/related using pure stdlib."""
    try:
        boundary = "===MovieTimeCaptionBoundary==="
        meta = json.dumps({
            "snippet": {
                "videoId": video_id,
                "language": language,
                "name": name,
                "isDraft": False,
            }
        }).encode("utf-8")
        srt_bytes = srt_path.read_bytes()
        payload = (
            f"--{boundary}\r\n"
            "Content-Type: application/json; charset=UTF-8\r\n\r\n"
        ).encode("utf-8") + meta + (
            f"\r\n--{boundary}\r\n"
            "Content-Type: application/octet-stream\r\n\r\n"
        ).encode("utf-8") + srt_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")
        req = urllib.request.Request(
            "https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet",
            data=payload,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": f"multipart/related; boundary={boundary}",
                "Content-Length": str(len(payload)),
                "User-Agent": UA,
            },
            method="POST",
        )
        urllib.request.urlopen(req, timeout=60).read()
        print(f"[Captions OK] Uploaded {srt_path.name} ({len(srt_bytes)} bytes) -> video {video_id}", flush=True)
    except Exception as ce:
        print(f"[Captions warning] {ce}", flush=True)


def split_tags(description: str) -> tuple[str, list[str]]:
    """A last line "Tags: a, b, c" replaces the channel's default tags and is left out of the description."""
    body, _, last = description.rpartition("\n")
    if not last.lower().startswith("tags:"):
        return description, []
    return body.strip(), [t.strip() for t in last[5:].split(",") if t.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True, help="Path to JSON spec file")
    args = ap.parse_args()

    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    cloud_url = str(spec.get("cloudUrl") or "https://studio.chroniclesofarda.com").rstrip("/")
    token = (os.environ.get("MOVIETIME_WORKER_TOKEN") or os.environ.get("WORKER_API_TOKEN") or "").strip()
    r2_key = str(spec.get("r2Key") or "").strip()
    title = str(spec.get("title") or "Chronicles of Arda").strip()[:100]
    description, own_tags = split_tags(str(spec.get("description") or "").strip())
    privacy = str(spec.get("privacy") or "unlisted").strip().lower()
    if privacy not in ("public", "unlisted", "private"):
        privacy = "unlisted"

    # Mandatory Pre-Upload QA Gate: never publish public without explicit approval flag!
    approved = bool(spec.get("approved", False))
    if privacy == "public" and not approved:
        print("[QA Gate] Unapproved public upload downgraded safely to 'unlisted' pending human QA sign-off.", flush=True)
        privacy = "unlisted"

    debate_q = str(spec.get("debateQuestion") or "").strip()
    thumb_r2_key = str(spec.get("thumbnailR2Key") or "").strip()
    captions_r2_key = str(spec.get("captionsR2Key") or "").strip()
    is_short = bool(spec.get("isShort") or "/shorts/" in r2_key.lower() or "#shorts" in title.lower())
    yt_token_file = Path(str(spec.get("youtubeTokenFile") or "youtube_token.json")).name
    custom_footer = str(spec.get("footerTemplate") or "").strip()
    brand_website = str(spec.get("websiteUrl") or "").strip()

    if not r2_key:
        raise RuntimeError("Missing r2Key in youtube_publish spec")
    if not token:
        raise RuntimeError("Missing MOVIETIME_WORKER_TOKEN / WORKER_API_TOKEN environment variable")

    token_data, _ = resolve_youtube_token_data(yt_token_file, cloud_url=cloud_url, worker_token=token)

    footer_to_use = ("\n\n────────────────────────────────────────\n" + custom_footer) if custom_footer else ECOSYSTEM_FOOTER
    if (brand_website and brand_website.lower() not in description.lower()) or (not brand_website and "chroniclesofarda.com" not in description.lower()):
        description = (description + footer_to_use).strip()
    if is_short and "#shorts" not in title.lower() and "#shorts" not in description.lower():
        description = description + "\n\n#Shorts"
    description = description[:4900]

    tmp_dir = Path(tempfile.mkdtemp(prefix="cloud_yt_pub_"))
    try:
        video_path = download_from_r2(cloud_url, token, r2_key, tmp_dir / "upload.mp4")
        verify_media_qa(video_path)

        thumb_path = None
        if thumb_r2_key:
            try:
                ext = ".png" if thumb_r2_key.lower().endswith(".png") else ".jpg"
                thumb_path = download_from_r2(cloud_url, token, thumb_r2_key, tmp_dir / f"thumb{ext}")
            except Exception as te:
                print(f"[Thumbnail download warning] {te}", flush=True)

        captions_path = None
        if captions_r2_key:
            try:
                captions_path = download_from_r2(cloud_url, token, captions_r2_key, tmp_dir / "subtitles_en.srt")
            except Exception as ce:
                print(f"[Captions download warning] {ce}", flush=True)

        tags = [
            "Tolkien",
            "The Silmarillion",
            "Lord of the Rings",
            "Middle-earth",
            "Chronicles of Arda",
            "First Age",
            "Fantasy Lore",
        ]
        if own_tags:
            tags = own_tags
        if is_short and "Shorts" not in tags:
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
                "containsSyntheticMedia": True,  # every film here is AI-made; this sets YouTube's AI label
            },
        }

        try:
            from google.oauth2.credentials import Credentials
            from googleapiclient.discovery import build
            from googleapiclient.errors import HttpError
            from googleapiclient.http import MediaFileUpload

            creds = Credentials.from_authorized_user_info(token_data)
            yt = build("youtube", "v3", credentials=creds)
            media = MediaFileUpload(str(video_path), mimetype="video/mp4", chunksize=4 * 1024 * 1024, resumable=True)
            req = yt.videos().insert(part="snippet,status", body=body, media_body=media)
            resp = None
            last_pct = -10
            retry = 0
            while resp is None:
                try:
                    st, resp = req.next_chunk(num_retries=3)
                    retry = 0
                    if st:
                        pct = int(st.progress() * 100)
                        if pct >= last_pct + 10 or pct == 100:
                            print(f"    upload {pct}%", flush=True)
                            last_pct = pct
                except (TimeoutError, OSError, HttpError) as ue:
                    if isinstance(ue, HttpError) and ue.resp.status not in (500, 502, 503, 504):
                        raise
                    retry += 1
                    if retry > 10:
                        raise
                    wait = min(30, 2 ** min(retry, 5))
                    print(f"    [RETRY {retry}/10] transient upload error: {ue} (waiting {wait}s)...", flush=True)
                    time.sleep(wait)
            vid = resp["id"]
            if thumb_path and thumb_path.exists():
                try:
                    mime = "image/png" if thumb_path.suffix.lower() == ".png" else "image/jpeg"
                    yt.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(thumb_path), mimetype=mime)).execute()
                except Exception as te:
                    print(f"[Thumbnail warning] {te}", flush=True)
            if captions_path and captions_path.exists():
                try:
                    yt.captions().insert(
                        part="snippet",
                        body={"snippet": {"videoId": vid, "language": "en", "name": "English", "isDraft": False}},
                        media_body=MediaFileUpload(str(captions_path), mimetype="application/octet-stream"),
                    ).execute()
                except Exception as ce:
                    print(f"[Captions warning] {ce}", flush=True)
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
        except ImportError:
            vid = _upload_via_stdlib(token_data, video_path, body, thumb_path, debate_q, privacy, captions_path=captions_path)

        yt_url = f"https://youtube.com/shorts/{vid}" if is_short else f"https://youtu.be/{vid}"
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
