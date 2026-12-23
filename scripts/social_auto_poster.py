#!/usr/bin/env python3
"""
MovieTime Studio — Multi-Platform Social Auto-Poster Bridge (v2.7.0)
Publishes queued Shorts & Lore Posts directly from Cloudflare R2 to:
  - social_gateway (Ayrshare / Upload-Post Unified 1-Key Multi-Platform API: TikTok, IG, X, FB, Pinterest, Bluesky)
  - bluesky_atproto (100% FREE Native Bluesky ATProto API using Handle + App Password)
  - x_api (Direct X API v2 — auto-splits Tweet 1 hook + Tweet 2 UTM link reply!)
  - meta_graph (Direct Meta Graph API — Instagram Reels & Facebook Reels via R2 video URL!)
  - tiktok_api (TikTok Content Posting API v2 — PULL_FROM_URL directly from R2!)
  - pinterest_api (Pinterest API v5 — Video/Image Pin with UTM destination link!)
  - social_webhook (Make.com / n8n / Zapier / Postiz custom webhook)
"""
import argparse
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

UA = "MovieTime-Social-Poster/2.7"


def http_json(url: str, headers: dict, body: dict | None = None, method: str = "POST", timeout: int = 60) -> dict:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    hdrs = {"User-Agent": UA, **headers}
    if data is not None and "Content-Type" not in hdrs:
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw.strip() else {"ok": True}


def post_via_ayrshare(api_key: str, base_url: str, platform: str, caption: str, media_url: str) -> dict:
    plat_map = {
        "tiktok": "tiktok",
        "instagram reels": "instagram",
        "instagram": "instagram",
        "facebook reels": "facebook",
        "facebook": "facebook",
        "x (twitter)": "twitter",
        "x (twitter) thread": "twitter",
        "pinterest": "pinterest",
        "pinterest art pin": "pinterest",
        "bluesky": "bluesky",
    }
    target = plat_map.get(platform.lower().strip(), "tiktok")
    base = (base_url or "https://app.ayrshare.com/api").rstrip("/")
    payload = {"post": caption[:2100], "platforms": [target]}
    if media_url:
        payload["mediaUrls"] = [media_url]
    res = http_json(f"{base}/post", {"Authorization": f"Bearer {api_key}"}, payload)
    post_url = ""
    if isinstance(res.get("postIds"), list) and res["postIds"]:
        post_url = str(res["postIds"][0].get("postUrl") or "")
    return {"ok": True, "provider": "social_gateway", "platform": target, "postUrl": post_url, "raw": res}


def _bsky_facets(text: str) -> list:
    import re
    raw = text.encode("utf-8")
    facets = []
    for m in re.finditer(r"https?://[^\s]+", text):
        b_start = len(text[:m.start()].encode("utf-8"))
        b_end = len(text[:m.end()].encode("utf-8"))
        facets.append({
            "index": {"byteStart": b_start, "byteEnd": b_end},
            "features": [{"$type": "app.bsky.richtext.facet#link", "uri": m.group(0)}],
        })
    for m in re.finditer(r"(?<!\w)#([A-Za-z0-9_]+)", text):
        b_start = len(text[:m.start()].encode("utf-8"))
        b_end = len(text[:m.end()].encode("utf-8"))
        facets.append({
            "index": {"byteStart": b_start, "byteEnd": b_end},
            "features": [{"$type": "app.bsky.richtext.facet#tag", "tag": m.group(1)}],
        })
    return facets


def post_via_bluesky(handle: str, app_password: str, base_url: str, caption: str, link_url: str, media_url: str = "") -> dict:
    import datetime, time
    base = (base_url or "https://bsky.social").rstrip("/")
    sess = http_json(
        f"{base}/xrpc/com.atproto.server.createSession",
        {},
        {"identifier": handle, "password": app_password},
    )
    jwt = sess.get("accessJwt")
    did = sess.get("did")
    real_handle = sess.get("handle") or handle
    if not jwt or not did:
        raise RuntimeError(f"Bluesky auth failed: {sess}")

    text = caption.strip()
    if link_url and link_url not in text and len(text) + len(link_url) + 2 <= 298:
        text = f"{text}\n\n{link_url}"
    text = text[:298]

    record = {
        "$type": "app.bsky.feed.post",
        "text": text,
        "createdAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    facets = _bsky_facets(text)
    if facets:
        record["facets"] = facets

    video_attached = False
    if media_url and media_url.lower().endswith(".mp4"):
        try:
            # 1. Get service auth token for video.bsky.app
            pds_host = urllib.parse.urlparse(sess.get("didDoc", {}).get("service", [{}])[0].get("serviceEndpoint") or base).hostname or "bsky.social"
            sa = http_json(
                f"{base}/xrpc/com.atproto.server.getServiceAuth?aud=did:web:{urllib.parse.quote(pds_host)}&lxm=com.atproto.repo.uploadBlob&exp={int(time.time()) + 1800}",
                {"Authorization": f"Bearer {jwt}"},
                method="GET",
            )
            sa_tok = sa.get("token")
            if sa_tok:
                if os.path.exists(media_url):
                    with open(media_url, "rb") as vf:
                        vbytes = vf.read()
                else:
                    vreq = urllib.request.Request(media_url, headers={"User-Agent": UA})
                    with urllib.request.urlopen(vreq, timeout=60) as vr:
                        vbytes = vr.read()
                if len(vbytes) <= 49 * 1024 * 1024:
                    up_url = f"https://video.bsky.app/xrpc/app.bsky.video.uploadVideo?did={urllib.parse.quote(did)}&name=short.mp4"
                    ureq = urllib.request.Request(
                        up_url,
                        data=vbytes,
                        headers={"User-Agent": UA, "Authorization": f"Bearer {sa_tok}", "Content-Type": "video/mp4"},
                        method="POST",
                    )
                    try:
                        with urllib.request.urlopen(ureq, timeout=120) as ur:
                            job = json.loads(ur.read().decode("utf-8"))
                    except urllib.error.HTTPError as he:
                        body_err = he.read().decode("utf-8", "ignore")
                        job = json.loads(body_err) if body_err.strip().startswith("{") else {}
                    job_id = job.get("jobId") or (job.get("jobStatus") or {}).get("jobId")
                    blob = (job.get("jobStatus") or {}).get("blob") or job.get("blob")
                    if job_id and not blob:
                        for _ in range(30):
                            time.sleep(2)
                            st = http_json(
                                f"https://video.bsky.app/xrpc/app.bsky.video.getJobStatus?jobId={urllib.parse.quote(str(job_id))}",
                                {"Authorization": f"Bearer {sa_tok}"},
                                method="GET",
                            )
                            js = st.get("jobStatus") or st
                            if js.get("blob"):
                                blob = js["blob"]
                                break
                            if js.get("state") == "JOB_STATE_FAILED":
                                break
                    if blob:
                        record["embed"] = {
                            "$type": "app.bsky.embed.video",
                            "video": blob,
                            "aspectRatio": {"width": 9, "height": 16},
                        }
                        video_attached = True
        except Exception:
            video_attached = False

    if not video_attached and link_url:
        ext = {
            "uri": link_url,
            "title": text.splitlines()[0][:100],
            "description": "Chronicles of Arda — Illustrated Series & Interactive Atlas",
        }
        try:
            ireq = urllib.request.Request("https://studio.chroniclesofarda.com/public/media/branding/social/x_header_1500x500.jpg", headers={"User-Agent": UA})
            with urllib.request.urlopen(ireq, timeout=20) as ir:
                ibytes = ir.read()
            breq = urllib.request.Request(
                f"{base}/xrpc/com.atproto.repo.uploadBlob",
                data=ibytes,
                headers={"User-Agent": UA, "Authorization": f"Bearer {jwt}", "Content-Type": "image/jpeg"},
                method="POST",
            )
            with urllib.request.urlopen(breq, timeout=30) as br:
                thumb_blob = json.loads(br.read().decode("utf-8")).get("blob")
            if thumb_blob:
                ext["thumb"] = thumb_blob
        except Exception:
            pass
        record["embed"] = {"$type": "app.bsky.embed.external", "external": ext}

    res = http_json(
        f"{base}/xrpc/com.atproto.repo.createRecord",
        {"Authorization": f"Bearer {jwt}"},
        {"repo": did, "collection": "app.bsky.feed.post", "record": record},
    )
    rkey = str(res.get("uri") or "").split("/")[-1]
    return {
        "ok": True,
        "provider": "bluesky_atproto",
        "videoAttached": video_attached,
        "postUrl": f"https://bsky.app/profile/{real_handle}/post/{rkey}" if rkey else "",
    }


def post_via_x(bearer_or_oauth: str, base_url: str, caption: str, link_url: str) -> dict:
    base = (base_url or "https://api.x.com/2").rstrip("/")
    parts = caption.split("--- REPLY TWEET 2")
    t1_text = parts[0].replace("TWEET 1 (Attach Video — NO LINK):", "").strip()[:275]
    res1 = http_json(f"{base}/tweets", {"Authorization": f"Bearer {bearer_or_oauth}"}, {"text": t1_text})
    tid = (res1.get("data") or {}).get("id")
    if tid and (len(parts) > 1 or link_url):
        t2_text = (parts[1].split("---", 1)[-1].strip() if len(parts) > 1 else f"Watch full series & free Art Book: {link_url}")[:275]
        http_json(
            f"{base}/tweets",
            {"Authorization": f"Bearer {bearer_or_oauth}"},
            {"text": t2_text, "reply": {"in_reply_to_tweet_id": tid}},
        )
    return {"ok": True, "provider": "x_api", "postUrl": f"https://x.com/i/web/status/{tid}" if tid else ""}


def post_via_meta_reels(access_token: str, account_id: str, base_url: str, platform: str, caption: str, video_url: str) -> dict:
    base = (base_url or "https://graph.facebook.com/v21.0").rstrip("/")
    if not account_id:
        raise RuntimeError("Set your Instagram Business Account ID or Facebook Page ID in API Hub -> Default Voice/Avatar/Account ID.")
    if "instagram" in platform.lower():
        c = http_json(
            f"{base}/{account_id}/media",
            {},
            {"media_type": "REELS", "video_url": video_url, "caption": caption[:2100], "is_ai_generated": True, "access_token": access_token},
        )
        cid = c.get("id")
        if not cid:
            raise RuntimeError(f"IG Reels container failed: {c}")
        for _ in range(28):  # Instagram fetches the video first; publishing before it is FINISHED fails
            state = http_json(f"{base}/{cid}?fields=status_code&access_token={urllib.parse.quote(access_token)}", {}, method="GET").get("status_code")
            if state != "IN_PROGRESS":
                break
            time.sleep(5)
        if state != "FINISHED":
            raise RuntimeError(f"Instagram did not finish processing the video (status: {state}).")
        pub = http_json(f"{base}/{account_id}/media_publish", {}, {"creation_id": cid, "access_token": access_token})
        return {"ok": True, "provider": "meta_graph", "postId": pub.get("id", ""), "postUrl": "https://www.instagram.com/"}
    pub = http_json(
        f"{base}/{account_id}/videos",
        {},
        {"file_url": video_url, "description": caption[:2100], "access_token": access_token},
    )
    return {"ok": True, "provider": "meta_graph", "postId": pub.get("id", ""), "postUrl": "https://www.facebook.com/"}


def post_via_tiktok(access_token: str, base_url: str, title: str, video_url: str) -> dict:
    base = (base_url or "https://open.tiktokapis.com/v2").rstrip("/")
    res = http_json(
        f"{base}/post/publish/inbox/video/init/",
        {"Authorization": f"Bearer {access_token}"},
        {"source_info": {"source": "PULL_FROM_URL", "video_url": video_url}},
    )
    return {"ok": True, "provider": "tiktok_api", "publishId": (res.get("data") or {}).get("publish_id", ""), "postUrl": "https://www.tiktok.com/creator-center/content"}


def post_via_pinterest(access_token: str, board_id: str, base_url: str, title: str, caption: str, media_url: str, link_url: str) -> dict:
    base = (base_url or "https://api.pinterest.com/v5").rstrip("/")
    if not board_id:
        boards = http_json(f"{base}/boards?page_size=5", {"Authorization": f"Bearer {access_token}"}, method="GET")
        items = boards.get("items") or []
        if items:
            board_id = str(items[0].get("id") or "")
    if not board_id:
        raise RuntimeError("Create a Pinterest board (or set Board ID in API Hub -> Account/Voice/Avatar ID) first.")
    media_source = (
        {"source_type": "image_url", "url": media_url}
        if media_url.lower().endswith((".jpg", ".jpeg", ".png"))
        else {"source_type": "image_url", "url": "https://studio.chroniclesofarda.com/public/media/branding/social/pinterest_banner_1600x900.jpg"}
    )
    res = http_json(
        f"{base}/pins",
        {"Authorization": f"Bearer {access_token}"},
        {
            "board_id": board_id,
            "title": (title or "Chronicles of Arda")[:98],
            "description": caption[:490],
            "link": link_url or "https://chroniclesofarda.com/links?utm_source=pinterest",
            "media_source": media_source,
        },
        method="POST",
    )
    pid = res.get("id") or ""
    return {"ok": True, "provider": "pinterest_api", "postUrl": f"https://www.pinterest.com/pin/{pid}/" if pid else "https://www.pinterest.com/"}


def post_via_webhook(webhook_url: str, api_key: str, payload: dict) -> dict:
    hdrs = {"Authorization": f"Bearer {api_key}"} if api_key else {}
    res = http_json(webhook_url, hdrs, payload)
    return {"ok": True, "provider": "social_webhook", "postUrl": str(res.get("postUrl") or res.get("url") or "")}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--provider", required=True)
    ap.add_argument("--platform", required=True)
    ap.add_argument("--title", default="")
    ap.add_argument("--caption", required=True)
    ap.add_argument("--hashtags", default="")
    ap.add_argument("--media-url", default="")
    ap.add_argument("--link-url", default="")
    ap.add_argument("--base-url", default="")
    ap.add_argument("--account-id", default="")
    args = ap.parse_args()

    api_key = os.environ.get("SOCIAL_API_KEY", "").strip()
    api_secret = os.environ.get("SOCIAL_API_SECRET", "").strip()
    full_caption = f"{args.caption}\n\n{args.hashtags}".strip() if args.hashtags and args.hashtags not in args.caption else args.caption
    prov = args.provider.strip().lower()

    if prov == "social_gateway":
        out = post_via_ayrshare(api_key, args.base_url, args.platform, full_caption, args.media_url)
    elif prov == "bluesky_atproto":
        out = post_via_bluesky(args.account_id or api_key, api_secret or api_key, args.base_url, full_caption, args.link_url, args.media_url)
    elif prov == "x_api":
        out = post_via_x(api_key, args.base_url, full_caption, args.link_url)
    elif prov == "meta_graph":
        out = post_via_meta_reels(api_key, args.account_id, args.base_url, args.platform, full_caption, args.media_url)
    elif prov == "tiktok_api":
        out = post_via_tiktok(api_key, args.base_url, args.title, args.media_url)
    elif prov == "pinterest_api":
        out = post_via_pinterest(api_key, args.account_id, args.base_url, args.title, full_caption, args.media_url, args.link_url)
    elif prov == "social_webhook":
        out = post_via_webhook(
            args.base_url or api_key,
            api_secret,
            {
                "platform": args.platform,
                "title": args.title,
                "caption": full_caption,
                "hashtags": args.hashtags,
                "mediaUrl": args.media_url,
                "linkUrl": args.link_url,
            },
        )
    else:
        raise RuntimeError(f"Unsupported social provider: {prov}")

    print("SOCIAL_POST_RESULT:" + json.dumps(out), flush=True)


if __name__ == "__main__":
    main()
