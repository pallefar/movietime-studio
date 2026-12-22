#!/usr/bin/env python3
"""
MovieTime Studio — Bi-Directional Social Profile Sync & Updater (v2.9.0)
Connects MovieTime Studio to your social profiles so you can BOTH:
  - PULL live follower counts, handle & status directly into Cloud Studio (`social_profiles`)
  - PUSH Brand Kit updates (Display Name, Bio, Link-in-Bio, Avatar & Banner) from Cloud Studio -> Social Platforms!
Supports:
  - bluesky_atproto (Full Read + Write: Display Name, Bio, Avatar 1080px, Banner 1500x500 + Live Followers — 100% FREE!)
  - social_gateway  (Ayrshare Unified 1-Key: pulls connected platforms & follower analytics across TikTok/IG/X/FB/Pinterest/Bluesky)
  - x_api           (X API v2: pulls live username, bio & public_metrics.followers_count)
  - meta_graph      (Meta Graph API: pulls IG Business & FB Page followers + updates FB Page about/website)
  - tiktok_api      (TikTok API v2: pulls live display_name & follower_count)
  - pinterest_api   (Pinterest API v5: pulls live username & follower_count)
  - social_webhook  (Make.com / n8n / Postiz webhook: pushes profile_sync event with avatar/banner/bio/link)
"""
import argparse
import json
import os
import urllib.error
import urllib.parse
import urllib.request

UA = "MovieTime-Social-Sync/2.9"


def http_json(url: str, headers: dict, body: dict | None = None, method: str = "GET", timeout: int = 30) -> dict:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    hdrs = {"User-Agent": UA, **headers}
    if data is not None and "Content-Type" not in hdrs:
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw.strip() else {"ok": True}


def download_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=45) as resp:
        return resp.read()


def sync_bluesky(handle: str, app_password: str, base_url: str, display_name: str, bio: str, link_url: str, avatar_url: str, banner_url: str, push_updates: bool) -> dict:
    base = (base_url or "https://bsky.social").rstrip("/")
    sess = http_json(f"{base}/xrpc/com.atproto.server.createSession", {}, {"identifier": handle, "password": app_password}, method="POST")
    jwt = sess.get("accessJwt")
    did = sess.get("did")
    real_handle = sess.get("handle") or handle
    if not jwt or not did:
        raise RuntimeError(f"Bluesky login failed: {sess}")
    auth = {"Authorization": f"Bearer {jwt}"}

    # 1. Pull live profile stats
    prof = http_json(f"{base}/xrpc/app.bsky.actor.getProfile?actor={urllib.parse.quote(did)}", auth, method="GET")
    followers = int(prof.get("followersCount") or 0)
    updated_fields = []

    if push_updates:
        # Read existing profile record if any
        existing = {}
        try:
            rec_res = http_json(
                f"{base}/xrpc/com.atproto.repo.getRecord?repo={urllib.parse.quote(did)}&collection=app.bsky.actor.profile&rkey=self",
                auth,
                method="GET",
            )
            existing = dict(rec_res.get("value") or {})
        except Exception:
            existing = {}

        existing["$type"] = "app.bsky.actor.profile"
        if display_name:
            existing["displayName"] = display_name[:64]
            updated_fields.append("displayName")
        full_bio = bio.strip()
        if link_url and link_url not in full_bio and len(full_bio) + len(link_url) + 2 <= 256:
            full_bio = f"{full_bio}\n{link_url}"
        if full_bio:
            existing["description"] = full_bio[:256]
            updated_fields.append("bio")

        def upload_blob(img_url: str) -> dict | None:
            if not img_url:
                return None
            raw = download_bytes(img_url)
            req = urllib.request.Request(
                f"{base}/xrpc/com.atproto.repo.uploadBlob",
                data=raw,
                headers={"User-Agent": UA, "Authorization": f"Bearer {jwt}", "Content-Type": "image/jpeg"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=45) as resp:
                return json.loads(resp.read().decode("utf-8")).get("blob")

        if avatar_url:
            blob = upload_blob(avatar_url)
            if blob:
                existing["avatar"] = blob
                updated_fields.append("avatar")
        if banner_url:
            blob = upload_blob(banner_url)
            if blob:
                existing["banner"] = blob
                updated_fields.append("banner")

        http_json(
            f"{base}/xrpc/com.atproto.repo.putRecord",
            auth,
            {"repo": did, "collection": "app.bsky.actor.profile", "rkey": "self", "record": existing},
            method="POST",
        )

    return {
        "ok": True,
        "provider": "bluesky_atproto",
        "handle": f"@{real_handle}",
        "profileUrl": f"https://bsky.app/profile/{real_handle}",
        "followers": followers,
        "status": "api_connected",
        "updatedFields": updated_fields,
    }


def sync_x(bearer: str, base_url: str) -> dict:
    base = (base_url or "https://api.x.com/2").rstrip("/")
    res = http_json(f"{base}/users/me?user.fields=public_metrics,description,username", {"Authorization": f"Bearer {bearer}"}, method="GET")
    u = res.get("data") or {}
    uname = u.get("username") or ""
    metrics = u.get("public_metrics") or {}
    return {
        "ok": True,
        "provider": "x_api",
        "handle": f"@{uname}" if uname else "",
        "profileUrl": f"https://x.com/{uname}" if uname else "",
        "followers": int(metrics.get("followers_count") or 0),
        "status": "api_connected",
        "updatedFields": ["followers", "handle"],
    }


def sync_meta(token: str, account_id: str, base_url: str, platform: str, bio: str, link_url: str, push_updates: bool) -> dict:
    base = (base_url or "https://graph.facebook.com/v21.0").rstrip("/")
    target = account_id or "me"
    updated_fields = ["followers"]
    if "instagram" in platform.lower():
        res = http_json(f"{base}/{target}?fields=username,followers_count&access_token={urllib.parse.quote(token)}", {}, method="GET")
        uname = res.get("username") or ""
        return {
            "ok": True,
            "provider": "meta_graph",
            "handle": f"@{uname}" if uname else "",
            "profileUrl": f"https://www.instagram.com/{uname}/" if uname else "",
            "followers": int(res.get("followers_count") or 0),
            "status": "api_connected",
            "updatedFields": updated_fields,
        }
    res = http_json(f"{base}/{target}?fields=name,fan_count,followers_count,link&access_token={urllib.parse.quote(token)}", {}, method="GET")
    if push_updates and account_id and (bio or link_url):
        patch = {"access_token": token}
        if bio:
            patch["about"] = bio[:250]
            updated_fields.append("about")
        if link_url:
            patch["website"] = link_url
            updated_fields.append("website")
        try:
            http_json(f"{base}/{account_id}", {}, patch, method="POST")
        except Exception:
            pass
    return {
        "ok": True,
        "provider": "meta_graph",
        "handle": res.get("name") or "",
        "profileUrl": res.get("link") or "",
        "followers": int(res.get("followers_count") or res.get("fan_count") or 0),
        "status": "api_connected",
        "updatedFields": updated_fields,
    }


def sync_tiktok(token: str, base_url: str) -> dict:
    base = (base_url or "https://open.tiktokapis.com/v2").rstrip("/")
    res = http_json(f"{base}/user/info/?fields=display_name,username,follower_count,profile_deep_link", {"Authorization": f"Bearer {token}"}, method="GET")
    u = (res.get("data") or {}).get("user") or {}
    uname = u.get("username") or u.get("display_name") or ""
    return {
        "ok": True,
        "provider": "tiktok_api",
        "handle": f"@{uname.lstrip('@')}" if uname else "",
        "profileUrl": u.get("profile_deep_link") or (f"https://www.tiktok.com/@{uname.lstrip('@')}" if uname else ""),
        "followers": int(u.get("follower_count") or 0),
        "status": "api_connected",
        "updatedFields": ["followers", "handle"],
    }


def sync_pinterest(token: str, base_url: str) -> dict:
    base = (base_url or "https://api.pinterest.com/v5").rstrip("/")
    res = http_json(f"{base}/user_account", {"Authorization": f"Bearer {token}"}, method="GET")
    uname = res.get("username") or ""
    return {
        "ok": True,
        "provider": "pinterest_api",
        "handle": f"@{uname}" if uname else "",
        "profileUrl": f"https://www.pinterest.com/{uname}/" if uname else "",
        "followers": int(res.get("follower_count") or 0),
        "status": "api_connected",
        "updatedFields": ["followers", "handle"],
    }


def sync_ayrshare(api_key: str, base_url: str, platform: str) -> dict:
    base = (base_url or "https://app.ayrshare.com/api").rstrip("/")
    res = http_json(f"{base}/user", {"Authorization": f"Bearer {api_key}"}, method="GET")
    active = [str(p).lower() for p in (res.get("activeSocialAccounts") or [])]
    plat_key = "twitter" if "x " in platform.lower() else platform.lower().split()[0]
    connected = plat_key in active or any(plat_key in a for a in active)
    return {
        "ok": True,
        "provider": "social_gateway",
        "status": "api_connected" if connected else "setup_ready",
        "connectedPlatforms": active,
        "updatedFields": ["connectionStatus"],
    }


def sync_webhook(webhook_url: str, api_key: str, payload: dict) -> dict:
    hdrs = {"Authorization": f"Bearer {api_key}"} if api_key else {}
    res = http_json(webhook_url, hdrs, payload, method="POST")
    return {
        "ok": True,
        "provider": "social_webhook",
        "status": "api_connected",
        "followers": int(res.get("followers") or 0),
        "updatedFields": ["webhookPushed"],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--provider", required=True)
    ap.add_argument("--platform", required=True)
    ap.add_argument("--display-name", default="Chronicles of Arda")
    ap.add_argument("--bio", default="")
    ap.add_argument("--link-url", default="")
    ap.add_argument("--avatar-url", default="")
    ap.add_argument("--banner-url", default="")
    ap.add_argument("--base-url", default="")
    ap.add_argument("--account-id", default="")
    ap.add_argument("--push", action="store_true")
    args = ap.parse_args()

    api_key = os.environ.get("SOCIAL_API_KEY", "").strip()
    api_secret = os.environ.get("SOCIAL_API_SECRET", "").strip()
    prov = args.provider.strip().lower()

    if prov == "bluesky_atproto":
        out = sync_bluesky(args.account_id or api_key, api_secret or api_key, args.base_url, args.display_name, args.bio, args.link_url, args.avatar_url, args.banner_url, args.push)
    elif prov == "x_api":
        out = sync_x(api_key, args.base_url)
    elif prov == "meta_graph":
        out = sync_meta(api_key, args.account_id, args.base_url, args.platform, args.bio, args.link_url, args.push)
    elif prov == "tiktok_api":
        out = sync_tiktok(api_key, args.base_url)
    elif prov == "pinterest_api":
        out = sync_pinterest(api_key, args.base_url)
    elif prov == "social_gateway":
        out = sync_ayrshare(api_key, args.base_url, args.platform)
    elif prov == "social_webhook":
        out = sync_webhook(
            args.base_url or api_key,
            api_secret,
            {
                "event": "profile_sync",
                "platform": args.platform,
                "displayName": args.display_name,
                "bio": args.bio,
                "linkUrl": args.link_url,
                "avatarUrl": args.avatar_url,
                "bannerUrl": args.banner_url,
                "push": args.push,
            },
        )
    else:
        raise RuntimeError(f"Unsupported social sync provider: {prov}")

    print("SOCIAL_SYNC_RESULT:" + json.dumps(out), flush=True)


if __name__ == "__main__":
    main()
