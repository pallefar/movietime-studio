#!/usr/bin/env python3
"""
Chronicles of Arda — Cloud Key-Sync & Zero-Dependency Direct YouTube Uploader
Runs on macOS, Windows, or Linux with Python 3.10+ (pure stdlib — ZERO pip installs required).

Modes:
  1. Build & sync the Cloud Launch Manifest + Scripts to R2 (from production host):
       python3 scripts/sync_youtube_keys_and_upload.py --build-manifest

  2. On the Mac holding youtube_token.json — copy YouTube OAuth keys securely into Cloud Studio:
       python3 scripts/sync_youtube_keys_and_upload.py --sync-keys-only
     (Once synced to Cloud Studio API Hub `youtube_oauth`, EVERY machine — Cloud Studio,
      MacBook M5 Max, Windows RTX 3090, and remote VM — can upload directly to YouTube!)

  3. Sync keys (if local) AND upload ready deliverables directly from Cloud R2 -> YouTube:
       python3 scripts/sync_youtube_keys_and_upload.py --upload --only all --privacy unlisted
       python3 scripts/sync_youtube_keys_and_upload.py --upload --only explainers --privacy public
       python3 scripts/sync_youtube_keys_and_upload.py --upload --dry-run
       python3 scripts/sync_youtube_keys_and_upload.py --upload --enqueue-cloud
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
MANIFEST_R2_KEY = f"projects/{PROJ_ID}/launch_bundle/manifest.json"
LEDGER_R2_KEY = f"projects/{PROJ_ID}/launch_bundle/uploaded_ledger.json"
UA = "MovieTime-LaunchUploader/2.10.34"

EXPLAINER_LAUNCH_SPECS = [
    {
        "id": "explainer_01_morgoth",
        "slug": "01_morgoth_saurons_master",
        "group": "explainers",
        "master_r2": f"projects/{PROJ_ID}/youtube_release/explainers/01_morgoth_saurons_master_20min_master.mp4",
        "short_r2": f"projects/{PROJ_ID}/youtube_release/explainers/shorts/01_morgoth_saurons_master_short_9x16.mp4",
        "thumb_r2": f"projects/{PROJ_ID}/youtube_release/explainers/thumbnails/01_morgoth_thumb_A_saurons_true_master.jpg",
        "short_title": "Before Sauron: Meet His Terrifying Master Morgoth #Shorts",
        "debate_question": "Who was the greater tragedy of the First Age — Fëanor's unbreakable Oath, or Fingolfin riding alone to the iron gates of Angband?",
    },
    {
        "id": "explainer_02_beings",
        "slug": "02_beings_older_than_sauron",
        "group": "explainers",
        "master_r2": f"projects/{PROJ_ID}/youtube_release/explainers/02_beings_older_than_sauron_20min_master.mp4",
        "short_r2": f"projects/{PROJ_ID}/youtube_release/explainers/shorts/02_beings_older_than_sauron_short_9x16.mp4",
        "thumb_r2": f"projects/{PROJ_ID}/youtube_release/explainers/thumbnails/02_beings_thumb_A_7_beings_older.jpg",
        "short_title": "7 Beings Older & Stronger Than Sauron in Tolkien's Lore #Shorts",
        "debate_question": "Which being in Tolkien's entire Legendarium could truly defeat Sauron at the height of his power — Ungoliant, Tulkas, or Tom Bombadil?",
    },
    {
        "id": "explainer_03_galadriel",
        "slug": "03_untold_life_of_galadriel",
        "group": "explainers",
        "master_r2": f"projects/{PROJ_ID}/youtube_release/explainers/03_untold_life_of_galadriel_20min_master.mp4",
        "short_r2": f"projects/{PROJ_ID}/youtube_release/explainers/shorts/03_untold_life_of_galadriel_short_9x16.mp4",
        "thumb_r2": f"projects/{PROJ_ID}/youtube_release/explainers/thumbnails/03_galadriel_thumb_A_why_sauron_feared.jpg",
        "short_title": "Why Even Sauron Feared Galadriel (8,000-Year True Story) #Shorts",
        "debate_question": "Did Galadriel pass her greatest test when she refused the One Ring from Frodo — or when she refused to give Fëanor a single strand of her hair?",
    },
]

PART6_SHORTS = [
    (
        "part6_short_01",
        "part6_short_01_curse_of_morgoth.mp4",
        "Morgoth's Curse Upon the House of Húrin #Shorts",
        "Was Túrin Turambar's fate truly inescapable under Morgoth's curse, or did his own pride seal his doom?",
    ),
    (
        "part6_short_02",
        "part6_short_02_spell_of_glaurung.mp4",
        "The Dragon-Spell of Glaurung at Nargothrond #Shorts",
        "Who was Tolkien's deadliest dragon — Glaurung the Father of Dragons, or Ancalagon the Black?",
    ),
    (
        "part6_short_03",
        "part6_short_03_slaying_of_glaurung.mp4",
        "How Túrin Slew Glaurung With the Black Blade Gurthang #Shorts",
        "Is The Children of Húrin the greatest tragedy Tolkien ever wrote?",
    ),
]


def load_worker_token(cli_token: str = "") -> str:
    if cli_token.strip():
        return cli_token.strip()
    for env_key in ("WORKER_API_TOKEN", "MOVIETIME_WORKER_TOKEN"):
        v = (os.environ.get(env_key) or "").strip()
        if v:
            return v
    for env_path in (
        ROOT / ".env",
        Path.cwd() / ".env",
        Path.home() / "movietime-studio/.env",
        Path.home() / "Downloads/movie time/.env",
    ):
        if env_path.exists():
            for ln in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
                if ln.strip().startswith("WORKER_API_TOKEN="):
                    val = ln.split("=", 1)[1].strip().strip('"').strip("'")
                    if val:
                        return val
    for sec_path in (
        ROOT / "companion-gpu-worker/companion_secrets.json",
        Path.cwd() / "companion-gpu-worker/companion_secrets.json",
        Path.cwd() / "companion_secrets.json",
        Path.home() / "movietime-studio/companion-gpu-worker/companion_secrets.json",
        Path.home() / "Downloads/movie time/companion-gpu-worker/companion_secrets.json",
    ):
        if sec_path.exists():
            try:
                d = json.loads(sec_path.read_text(encoding="utf-8"))
                tok = str(d.get("worker_token") or d.get("workerToken") or "").strip()
                if tok:
                    return tok
            except Exception:
                pass
    return ""


def r2_put_bytes(cloud_url: str, token: str, r2_key: str, data: bytes, content_type: str, title: str) -> bool:
    qs = urllib.parse.urlencode({"key": r2_key, "title": title[:160], "projectId": PROJ_ID})
    req = urllib.request.Request(
        f"{cloud_url}/api/r2/upload?{qs}",
        data=data,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": content_type,
            "User-Agent": UA,
        },
        method="PUT",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        return bool(res.get("ok"))


def r2_get_json(cloud_url: str, token: str, r2_key: str) -> dict | None:
    encoded = urllib.parse.quote(r2_key, safe="/")
    req = urllib.request.Request(
        f"{cloud_url}/api/r2/object/{encoded}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def r2_exists(cloud_url: str, token: str, r2_key: str) -> tuple[bool, int]:
    encoded = urllib.parse.quote(r2_key, safe="/")
    req = urllib.request.Request(
        f"{cloud_url}/api/r2/object/{encoded}",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA, "Range": "bytes=0-0"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            cr = resp.headers.get("Content-Range") or ""
            total = int(cr.split("/")[-1]) if "/" in cr and cr.split("/")[-1].isdigit() else 0
            return True, total
    except urllib.error.HTTPError:
        pass
    # Check for chunked large-file manifest (<r2_key>.chunks.json)
    m = r2_get_json(cloud_url, token, f"{r2_key}.chunks.json")
    if isinstance(m, dict) and m.get("parts") and int(m.get("sizeBytes") or 0) > 0:
        return True, int(m["sizeBytes"])
    return False, 0


def find_local_youtube_token(explicit_path: str = "") -> Path | None:
    candidates: list[Path] = []
    if explicit_path:
        candidates.append(Path(explicit_path).expanduser())
    here = Path(__file__).resolve().parent
    candidates.extend([
        Path.cwd() / "youtube_token.json",
        here / "youtube_token.json",
        here.parent / "youtube_token.json",
        here.parent / "companion-gpu-worker/youtube_token.json",
        Path.home() / "movietime-studio/youtube_token.json",
        Path.home() / "movietime-studio/companion-gpu-worker/youtube_token.json",
        Path.home() / "Downloads/movie time/youtube_token.json",
        Path.home() / "Downloads/movie time/companion-gpu-worker/youtube_token.json",
        Path.home() / "Desktop/youtube_token.json",
    ])
    for c in candidates:
        if c.exists() and c.is_file() and c.stat().st_size > 80:
            try:
                parsed = json.loads(c.read_text(encoding="utf-8"))
                if isinstance(parsed, dict) and (parsed.get("refresh_token") or parsed.get("token")):
                    return c
            except Exception:
                continue
    return None


def verify_google_oauth_refresh(token_data: dict) -> bool:
    refresh_token = token_data.get("refresh_token")
    client_id = token_data.get("client_id")
    client_secret = token_data.get("client_secret")
    token_uri = token_data.get("token_uri") or "https://oauth2.googleapis.com/token"
    if not (refresh_token and client_id and client_secret):
        return bool(token_data.get("token"))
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
        res = json.loads(resp.read().decode("utf-8"))
        return bool(res.get("access_token"))


def sync_youtube_keys_to_cloud(cloud_url: str, worker_token: str, explicit_token_file: str = "") -> dict:
    tok_path = find_local_youtube_token(explicit_token_file)
    if not tok_path:
        # Check if Cloud Studio already holds youtube_oauth
        try:
            req = urllib.request.Request(
                f"{cloud_url}/api/workers/provider-creds?provider=youtube_oauth",
                headers={"Authorization": f"Bearer {worker_token}", "User-Agent": UA},
                method="GET",
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                if data.get("apiKey"):
                    return {"ok": True, "source": "cloud_existing", "synced": False}
        except urllib.error.HTTPError:
            pass
        raise RuntimeError(
            "No local youtube_token.json found and Cloud Studio API Hub has no 'youtube_oauth' yet. "
            "Run this on the Mac holding youtube_token.json (or pass --token-file /path/to/youtube_token.json)."
        )

    raw = tok_path.read_text(encoding="utf-8").strip()
    parsed = json.loads(raw)
    if not verify_google_oauth_refresh(parsed):
        raise RuntimeError(f"Local {tok_path} failed Google OAuth2 token refresh check.")

    req = urllib.request.Request(
        f"{cloud_url}/api/workers/provider-creds",
        data=json.dumps({
            "providerId": "youtube_oauth",
            "displayName": "YouTube Data API v3 (Synced OAuth)",
            "category": "social",
            "apiKey": raw,
        }).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {worker_token}",
            "Content-Type": "application/json",
            "User-Agent": UA,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        if not res.get("ok"):
            raise RuntimeError(f"Cloud Studio rejected youtube_oauth sync: {res}")
    print(f"[KEYS SYNCED] Verified OAuth refresh & saved youtube_oauth securely to {cloud_url} (from {tok_path.name}).", flush=True)
    return {"ok": True, "source": str(tok_path), "synced": True}


def build_and_sync_manifest(cloud_url: str, worker_token: str) -> dict:
    items: list[dict] = []

    # 1. Explainers (Masters + Shorts + Metadata synced to R2)
    h3_root = ROOT / "exports/explainers_h3"
    for sp in EXPLAINER_LAUNCH_SPECS:
        slug = sp["slug"]
        meta_local = h3_root / slug / "youtube_metadata.json"
        meta = json.loads(meta_local.read_text(encoding="utf-8")) if meta_local.exists() else {}
        if meta_local.exists():
            meta_r2 = f"projects/{PROJ_ID}/youtube_release/explainers/{slug}/youtube_metadata.json"
            r2_put_bytes(cloud_url, worker_token, meta_r2, meta_local.read_bytes(), "application/json; charset=utf-8", f"Explainer Metadata — {slug}")
            print(f"  [R2 PUT] {meta_r2}", flush=True)

        ok_m, sz_m = r2_exists(cloud_url, worker_token, sp["master_r2"])
        items.append({
            "id": sp["id"],
            "group": "explainers",
            "kind": "master",
            "isShort": False,
            "r2Key": sp["master_r2"],
            "r2Ready": ok_m,
            "sizeBytes": sz_m,
            "thumbnailR2Key": sp["thumb_r2"],
            "captionsR2Key": "",
            "title": str(meta.get("title") or slug)[:100],
            "description": str(meta.get("description") or "").strip(),
            "debateQuestion": sp["debate_question"],
        })

        ok_s, sz_s = r2_exists(cloud_url, worker_token, sp["short_r2"])
        items.append({
            "id": f"{sp['id']}_short",
            "group": "explainers",
            "kind": "short",
            "isShort": True,
            "r2Key": sp["short_r2"],
            "r2Ready": ok_s,
            "sizeBytes": sz_s,
            "thumbnailR2Key": "",
            "captionsR2Key": "",
            "title": sp["short_title"][:100],
            "description": (
                f"{sp['short_title']}\n\n"
                "Watch the full 22-minute illustrated documentary on @ChroniclesOfArdaTV!\n\n"
                "#Tolkien #TheSilmarillion #LordOfTheRings #Shorts"
            ),
            "debateQuestion": sp["debate_question"],
        })

    # 2. Part VI — Túrin Turambar (Master + .SRT + 3 Shorts)
    p6_meta_local = ROOT / "exports/part6_turin_turambar/youtube_metadata.json"
    p6_meta = json.loads(p6_meta_local.read_text(encoding="utf-8")) if p6_meta_local.exists() else {}
    p6_master_r2 = f"projects/{PROJ_ID}/youtube_release/part6/part6_turin_turambar_1080p_master.mp4"
    p6_srt_r2 = f"projects/{PROJ_ID}/youtube_release/part6/subtitles_en.srt"
    p6_thumb_r2 = f"projects/{PROJ_ID}/youtube_release/part6/thumbnails/part6_thumb_A_slayer_of_glaurung.jpg"
    ok_p6, sz_p6 = r2_exists(cloud_url, worker_token, p6_master_r2)
    items.append({
        "id": "part6_master",
        "group": "part6",
        "kind": "master",
        "isShort": False,
        "r2Key": p6_master_r2,
        "r2Ready": ok_p6,
        "sizeBytes": sz_p6,
        "thumbnailR2Key": p6_thumb_r2,
        "captionsR2Key": p6_srt_r2,
        "title": str(p6_meta.get("title") or "The Children of Húrin: The Tragedy of Túrin Turambar | The Silmarillion Illustrated (Part VI)")[:100],
        "description": str(p6_meta.get("description") or "").strip(),
        "debateQuestion": "Was Túrin Turambar doomed solely by Morgoth's curse, or by his own tragic pride?",
    })

    for sid, fname, stitle, sdebate in PART6_SHORTS:
        s_r2 = f"projects/{PROJ_ID}/youtube_release/part6/shorts/{fname}"
        ok_ps, sz_ps = r2_exists(cloud_url, worker_token, s_r2)
        items.append({
            "id": sid,
            "group": "part6",
            "kind": "short",
            "isShort": True,
            "r2Key": s_r2,
            "r2Ready": ok_ps,
            "sizeBytes": sz_ps,
            "thumbnailR2Key": "",
            "captionsR2Key": "",
            "title": stitle[:100],
            "description": (
                f"{stitle}\n\n"
                "Watch Part VI — The Children of Húrin full illustrated film on @ChroniclesOfArdaTV!\n\n"
                "#Tolkien #TheSilmarillion #ChildrenOfHurin #Shorts"
            ),
            "debateQuestion": sdebate,
        })

    # 3. Part V Trilogy (5A / 5B / 5C + 12 Shorts) — auto-include every packaged deliverable present on R2
    p5_rel_root = ROOT / f"data/projects/{PROJ_ID}/youtube_release"
    for split_key, mp4_name, debate_q in (
        (
            "part5a_beren_and_luthien_quest",
            "The_Silmarillion_Part_5A_Beren_and_Luthien_Quest_1080p.mp4",
            "Was Beren & Lúthien's love the greatest story Tolkien ever wrote — even above The Lord of the Rings?",
        ),
        (
            "part5b_sauron_and_throne_of_morgoth",
            "The_Silmarillion_Part_5B_Sauron_and_Throne_of_Morgoth_1080p.mp4",
            "Who won the greatest duel in Part 5B — Finrod vs Sauron in song, Huan vs Sauron, or Lúthien singing Morgoth to sleep?",
        ),
        (
            "part5c_nirnaeth_arnoediad_unnumbered_tears",
            "The_Silmarillion_Part_5C_Battle_of_Unnumbered_Tears_1080p.mp4",
            "Could the Union of Maedhros have defeated Morgoth at Nírnaeth Arnoediad without the betrayal of Ulfang?",
        ),
    ):
        r2_m = f"projects/{PROJ_ID}/youtube_release/{split_key}/{mp4_name}"
        ok_m, sz_m = r2_exists(cloud_url, worker_token, r2_m)
        if not ok_m:
            continue
        meta_local = p5_rel_root / split_key / "youtube_metadata.json"
        meta = json.loads(meta_local.read_text(encoding="utf-8")) if meta_local.exists() else {}
        items.append({
            "id": split_key,
            "group": "part5",
            "kind": "master",
            "isShort": False,
            "r2Key": r2_m,
            "r2Ready": True,
            "sizeBytes": sz_m,
            "thumbnailR2Key": f"projects/{PROJ_ID}/youtube_release/{split_key}/thumbnail_1280x720.jpg",
            "captionsR2Key": f"projects/{PROJ_ID}/youtube_release/{split_key}/subtitles_en.srt",
            "title": str(meta.get("title") or split_key)[:100],
            "description": str(meta.get("description") or "").strip(),
            "debateQuestion": debate_q,
        })

    p5_shorts_dir = p5_rel_root / "part5_shorts_12"
    if p5_shorts_dir.exists():
        for sp_mp4 in sorted(p5_shorts_dir.glob("*.mp4")):
            r2_s = f"projects/{PROJ_ID}/youtube_release/part5_shorts_12/{sp_mp4.name}"
            ok_s, sz_s = r2_exists(cloud_url, worker_token, r2_s)
            if not ok_s:
                continue
            pretty = sp_mp4.stem.split("_", 2)[-1].replace("_", " ").strip()
            items.append({
                "id": f"part5_short_{sp_mp4.stem[:2]}",
                "group": "part5",
                "kind": "short",
                "isShort": True,
                "r2Key": r2_s,
                "r2Ready": True,
                "sizeBytes": sz_s,
                "thumbnailR2Key": "",
                "captionsR2Key": "",
                "title": f"{pretty} | The Silmarillion Part V #Shorts"[:100],
                "description": (
                    f"{pretty}\n\n"
                    "Watch the full Part V illustrated film trilogy on @ChroniclesOfArdaTV!\n\n"
                    "#Tolkien #TheSilmarillion #BerenAndLuthien #Shorts"
                ),
                "debateQuestion": "Which moment from Beren & Lúthien or The Battle of Unnumbered Tears hits hardest?",
            })

    manifest = {
        "schemaVersion": "2.10.34",
        "generatedAtUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "cloudUrl": cloud_url,
        "projectId": PROJ_ID,
        "itemCount": len(items),
        "readyCount": sum(1 for x in items if x["r2Ready"]),
        "items": items,
    }

    # Upload manifest + self + cloud_youtube_publish.py to Cloud Studio R2
    r2_put_bytes(
        cloud_url,
        worker_token,
        MANIFEST_R2_KEY,
        json.dumps(manifest, indent=2).encode("utf-8"),
        "application/json; charset=utf-8",
        "Cloud Launch Bundle — Master Upload Manifest",
    )
    print(f"  [R2 PUT] {MANIFEST_R2_KEY} ({manifest['readyCount']}/{manifest['itemCount']} ready)", flush=True)

    for rel, name, lbl in (
        ("scripts/sync_youtube_keys_and_upload.py", "sync_youtube_keys_and_upload.py", "Cloud Launch Bundle — Key Sync & Uploader"),
        ("scripts/cloud_youtube_publish.py", "cloud_youtube_publish.py", "Cloud Launch Bundle — YouTube Publisher"),
    ):
        p = ROOT / rel
        if p.exists():
            r2_put_bytes(cloud_url, worker_token, f"projects/{PROJ_ID}/launch_bundle/{name}", p.read_bytes(), "text/x-python; charset=utf-8", lbl)
            print(f"  [R2 PUT] projects/{PROJ_ID}/launch_bundle/{name}", flush=True)

    return manifest


def ensure_publisher_script(cloud_url: str, worker_token: str) -> Path:
    for cand in (
        Path(__file__).resolve().parent / "cloud_youtube_publish.py",
        ROOT / "scripts/cloud_youtube_publish.py",
        ROOT / "companion-gpu-worker/cloud_youtube_publish.py",
    ):
        if cand.exists():
            return cand
    # Pull directly from Cloud Studio R2 if running standalone!
    encoded = urllib.parse.quote(f"projects/{PROJ_ID}/launch_bundle/cloud_youtube_publish.py", safe="/")
    req = urllib.request.Request(
        f"{cloud_url}/api/r2/object/{encoded}",
        headers={"Authorization": f"Bearer {worker_token}", "User-Agent": UA},
        method="GET",
    )
    tmp_pub = Path(tempfile.gettempdir()) / "cloud_youtube_publish.py"
    with urllib.request.urlopen(req, timeout=45) as resp:
        tmp_pub.write_bytes(resp.read())
    return tmp_pub


def run_uploads(
    cloud_url: str,
    worker_token: str,
    only: str,
    privacy: str,
    dry_run: bool,
    enqueue_cloud: bool,
    force: bool,
) -> None:
    manifest = r2_get_json(cloud_url, worker_token, MANIFEST_R2_KEY)
    if not manifest or not manifest.get("items"):
        raise RuntimeError(f"Launch manifest not found at {MANIFEST_R2_KEY}. Run --build-manifest first.")

    ledger = r2_get_json(cloud_url, worker_token, LEDGER_R2_KEY) or {"uploaded": {}}
    uploaded = ledger.setdefault("uploaded", {})

    wanted_groups = {"explainers", "part6", "part5"} if only == "all" else {g.strip() for g in only.split(",") if g.strip()}
    targets = [
        item for item in manifest["items"]
        if item.get("group") in wanted_groups and item.get("r2Ready")
    ]
    print(f"=== Cloud Launch Kit ({len(targets)} ready deliverable(s) matching '{only}', privacy='{privacy}') ===", flush=True)

    pub_script = None if (dry_run or enqueue_cloud) else ensure_publisher_script(cloud_url, worker_token)
    env = dict(os.environ)
    env["MOVIETIME_WORKER_TOKEN"] = worker_token
    env["WORKER_API_TOKEN"] = worker_token

    for item in targets:
        iid = item["id"]
        if iid in uploaded and not force:
            print(f"  [SKIP ALREADY UPLOADED] {iid} -> {uploaded[iid].get('youtubeUrl')}", flush=True)
            continue

        mb = round(int(item.get("sizeBytes") or 0) / (1024 * 1024), 1)
        print(f"  -> {iid} ({mb} MB) | {item['title']}", flush=True)
        if dry_run:
            continue

        if enqueue_cloud:
            req = urllib.request.Request(
                f"{cloud_url}/api/youtube/publish",
                data=json.dumps({
                    "r2Key": item["r2Key"],
                    "title": item["title"],
                    "description": item["description"],
                    "privacy": privacy,
                    "approved": True,
                    "thumbnailR2Key": item.get("thumbnailR2Key") or "",
                    "captionsR2Key": item.get("captionsR2Key") or "",
                    "debateQuestion": item.get("debateQuestion") or "",
                    "isShort": bool(item.get("isShort")),
                    "targetBackend": "any",
                }).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {worker_token}",
                    "Content-Type": "application/json",
                    "User-Agent": UA,
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                qres = json.loads(resp.read().decode("utf-8"))
            print(f"     [ENQUEUED CLOUD JOB] {qres}", flush=True)
            continue

        spec = {
            "cloudUrl": cloud_url,
            "r2Key": item["r2Key"],
            "title": item["title"],
            "description": item["description"],
            "privacy": privacy,
            "approved": True,
            "thumbnailR2Key": item.get("thumbnailR2Key") or "",
            "captionsR2Key": item.get("captionsR2Key") or "",
            "debateQuestion": item.get("debateQuestion") or "",
            "isShort": bool(item.get("isShort")),
        }
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tf:
            json.dump(spec, tf, indent=2)
            spec_path = tf.name
        try:
            proc = subprocess.Popen(
                [sys.executable, "-u", str(pub_script), "--spec", spec_path],
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )
            lines: list[str] = []
            assert proc.stdout is not None
            for ln in proc.stdout:
                lines.append(ln.rstrip("\n"))
                if not ln.startswith("CLOUD_YT_RESULT:"):
                    print(ln, end="", flush=True)
            rc = proc.wait()
            out = "\n".join(lines)
            if rc != 0:
                if "quotaExceeded" in out or "uploadLimitExceeded" in out:
                    print(f"  [QUOTA REACHED] Daily YouTube API upload limit reached cleanly at {iid}; already-uploaded items are saved in R2 ledger!", flush=True)
                    break
                raise RuntimeError(f"Uploader exited with code {rc} on {iid}:\n{out[-800:]}")
            res_line = next((ln for ln in reversed(lines) if ln.startswith("CLOUD_YT_RESULT:")), "")
            if not res_line:
                raise RuntimeError(f"Uploader output missing CLOUD_YT_RESULT:\n{out[-600:]}")
            res = json.loads(res_line[len("CLOUD_YT_RESULT:"):])
            uploaded[iid] = {
                "videoId": res.get("videoId"),
                "youtubeUrl": res.get("youtubeUrl"),
                "title": res.get("youtubeTitle"),
                "privacy": res.get("privacy"),
                "uploadedAtUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
            r2_put_bytes(
                cloud_url,
                worker_token,
                LEDGER_R2_KEY,
                json.dumps(ledger, indent=2).encode("utf-8"),
                "application/json; charset=utf-8",
                "Cloud Launch Bundle — Uploaded YouTube Ledger",
            )
            print(f"     [UPLOADED] {res.get('youtubeUrl')} ({res.get('privacy')})", flush=True)
        finally:
            try:
                os.unlink(spec_path)
            except OSError:
                pass


def main():
    ap = argparse.ArgumentParser(description="Sync YouTube OAuth keys to Cloud Studio & upload ready R2 deliverables directly to YouTube")
    ap.add_argument("--cloud-url", default=CLOUD_URL)
    ap.add_argument("--worker-token", default="")
    ap.add_argument("--token-file", default="", help="Optional explicit path to youtube_token.json")
    ap.add_argument("--build-manifest", action="store_true", help="Build and push launch_bundle/manifest.json + scripts to Cloud R2")
    ap.add_argument("--sync-keys-only", action="store_true", help="Verify local youtube_token.json and sync securely to Cloud Studio API Hub")
    ap.add_argument("--upload", action="store_true", help="Upload ready deliverables from Cloud R2 -> YouTube (auto-syncs local keys first)")
    ap.add_argument("--only", default="all", help="Comma-separated groups: all, explainers, part6, part5")
    ap.add_argument("--privacy", default="unlisted", choices=["unlisted", "public", "private"])
    ap.add_argument("--enqueue-cloud", action="store_true", help="Enqueue youtube_publish jobs to Cloud Studio instead of uploading inline")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--force", action="store_true", help="Re-upload items even if already listed in uploaded_ledger.json")
    args = ap.parse_args()

    cloud_url = args.cloud_url.rstrip("/")
    worker_token = load_worker_token(args.worker_token)
    if not worker_token:
        raise SystemExit("ERROR: WORKER_API_TOKEN not found. Pass --worker-token or set WORKER_API_TOKEN.")

    if args.build_manifest:
        m = build_and_sync_manifest(cloud_url, worker_token)
        print(f"MANIFEST_OK: {m['readyCount']}/{m['itemCount']} deliverables verified on R2.", flush=True)
        if not args.sync_keys_only and not args.upload:
            return

    if args.sync_keys_only:
        sync_youtube_keys_to_cloud(cloud_url, worker_token, explicit_token_file=args.token_file)
        return

    if args.upload:
        if not args.dry_run:
            sync_youtube_keys_to_cloud(cloud_url, worker_token, explicit_token_file=args.token_file)
        run_uploads(
            cloud_url=cloud_url,
            worker_token=worker_token,
            only=args.only,
            privacy=args.privacy,
            dry_run=args.dry_run,
            enqueue_cloud=args.enqueue_cloud,
            force=args.force,
        )
        return

    ap.print_help()


if __name__ == "__main__":
    main()
