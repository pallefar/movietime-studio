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
import html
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
    {
        "id": "arda-corkboard-mystery",
        "label": "Forensic Conspiracy Corkboard",
        "inspiration": "MagnatesMedia / Primal Space",
        "hookTitle": "How Sauron Tricked the Elves Into Forging the Rings of Power #Shorts #LordOfTheRings #Tolkien",
        "summary": "The Annatar Con reconstructed on a Second Age evidence board: 300 years of Ring-craft, a hidden backdoor in Mount Doom, and the Elves' last-second escape.",
    },
    {
        "id": "arda-siege-cutaway",
        "label": "Fortress Siege Cutaway Audit",
        "inspiration": "SandRhoman History / History in 3D",
        "hookTitle": "Why Gondolin Survived 400 Years — And the ONE Flaw That Doomed It #Shorts #TheSilmarillion",
        "summary": "Architectural audit of Gondolin's three concentric defenses—Encircling Peaks, Seven Gates, Great Eagles—and Maeglin's fatal betrayal.",
    },
    {
        "id": "arda-quiz-countdown",
        "label": "3-Second Quiz & Quote Highlighter",
        "inspiration": "Viral Retention Quiz / Book Highlighter",
        "hookTitle": "Only 1% of LOTR Fans Know Who REALLY Killed Saruman #Shorts #LordOfTheRings #Tolkien",
        "summary": "Book vs. Movie lore check: forget Orthanc's spiked wheel—in Tolkien's book, Gríma Wormtongue slew Saruman on Frodo's own doorstep.",
    },
    {
        "id": "arda-stat-race-empire",
        "label": "Animated Empire Power Bar Race",
        "inspiration": "DataIsBeautiful / Cottereau",
        "hookTitle": "The True Power Ranking of Middle-earth's Greatest Empires #Shorts #Tolkien #MiddleEarth",
        "summary": "From First Age Angband & the Noldor to Second Age Númenor and Third Age Gondor—why the Third Age was a mere shadow of ancient titans.",
    },
]


def load_ledger() -> dict:
    if LEDGER_F.exists():
        return json.loads(LEDGER_F.read_text(encoding="utf-8"))
    return {"updatedAt": "", "styles": {}}


def write_showcase_html(data: dict) -> Path:
    """Write a self-contained dark-themed HTML comparison page for all 9:16 and 16:9 samples."""
    styles = data.get("styles", {})
    cards = []
    for sm in STYLES_META:
        sid = sm["id"]
        e = styles.get(sid)
        if not e:
            continue
        yt_url = e.get("youtubeUrl", "")
        metrics = e.get("metrics") or {}
        if yt_url:
            yt_badge = (
                f'<a class="yt-badge live" href="{html.escape(yt_url)}" target="_blank" rel="noopener">'
                f'▶ Live on YouTube Shorts ({e.get("privacy", "public")})'
                f'</a>'
            )
        else:
            yt_badge = '<span class="yt-badge pending">Pending Upload (Local QA Passed)</span>'

        metrics_row = ""
        if metrics:
            metrics_row = (
                f'<div class="metrics-bar">'
                f'<span>Views: <b>{metrics.get("views", 0)}</b></span>'
                f'<span>Likes: <b>{metrics.get("likes", 0)}</b></span>'
                f'<span>Comments: <b>{metrics.get("comments", 0)}</b></span>'
                f'<span>Engagement: <b>{metrics.get("engagementRatePct", 0)}%</b></span>'
                f'<span>Score: <b>{metrics.get("compositeScore", 0)}</b></span>'
                f'</div>'
            )

        cards.append(f"""
        <article class="style-card">
          <header class="card-head">
            <div>
              <div class="eyebrow">{html.escape(sid)} · {html.escape(sm["inspiration"])}</div>
              <h2>{html.escape(sm["label"])}</h2>
              <p class="summary">{html.escape(sm["summary"])}</p>
            </div>
            <div class="badges">{yt_badge}</div>
          </header>
          {metrics_row}
          <div class="players-grid">
            <div class="player-box">
              <div class="player-label">9:16 YouTube Shorts (1080×1920)</div>
              <video controls preload="metadata" class="v-portrait" poster="./{sid}/{sid}_shorts_9x16_poster.webp">
                <source src="./{sid}/{sid}_shorts_9x16.mp4" type="video/mp4" />
              </video>
              <div class="stats">
                <span>Dur: <b>{e.get("durationSec", "?")}s</b></span>
                <span>Size: <b>{e.get("sizeMb", "?")} MB</b></span>
                <span>Render: <b>{e.get("renderSec", "?")}s</b></span>
                <span>Vol: <b>{e.get("meanVolumeDb", "?")} dB</b></span>
                <span>QA: <b class="ok">{"PASS" if e.get("qaPassed") else "FAIL"}</b></span>
              </div>
            </div>
            <div class="player-box">
              <div class="player-label">16:9 Widescreen Preview (1920×1080)</div>
              <video controls preload="metadata" class="v-landscape" poster="./{sid}/{sid}_landscape_16x9_poster.webp">
                <source src="./{sid}/{sid}_landscape_16x9.mp4" type="video/mp4" />
              </video>
              <div class="stats">
                <span>Dur: <b>{e.get("durationSec", "?")}s</b></span>
                <span>Size: <b>{e.get("landscapeSizeMb", "?")} MB</b></span>
                <span>Render: <b>{e.get("landscapeRenderSec", "?")}s</b></span>
                <span>Vol: <b>{e.get("landscapeMeanVolumeDb", "?")} dB</b></span>
                <span>QA: <b class="ok">{"PASS" if e.get("landscapeQaPassed") else "FAIL"}</b></span>
              </div>
            </div>
          </div>
        </article>""")

    out_html = EXP_DIR / "showcase.html"
    out_html.parent.mkdir(parents=True, exist_ok=True)
    doc = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Chronicles of Arda — 4-Style Explainer Side-by-Side Showcase</title>
  <style>
    :root {{ color-scheme: dark; --bg:#090b10; --card:#111520; --line:#232a3b; --gold:#e5b94c; --text:#eef2f8; --muted:#9aa6bc; --ok:#34d399; }}
    * {{ box-sizing: border-box; }}
    body {{ margin:0; padding:32px 24px 64px; background:var(--bg); color:var(--text); font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; }}
    .wrap {{ max-width:1360px; margin:0 auto; }}
    .page-head {{ display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-end; gap:16px; border-bottom:1px solid var(--line); padding-bottom:20px; margin-bottom:28px; }}
    h1 {{ margin:0 0 6px; font-size:28px; letter-spacing:-0.02em; }}
    .sub {{ margin:0; color:var(--muted); }}
    .updated {{ font-size:12px; color:var(--muted); font-family:ui-monospace,monospace; }}
    .grid {{ display:grid; gap:24px; }}
    .style-card {{ background:var(--card); border:1px solid var(--line); border-radius:14px; padding:22px; }}
    .card-head {{ display:flex; flex-wrap:wrap; justify-content:space-between; gap:14px; margin-bottom:16px; }}
    .eyebrow {{ font:700 12px/1 ui-monospace,monospace; text-transform:uppercase; letter-spacing:.08em; color:var(--gold); margin-bottom:6px; }}
    h2 {{ margin:0 0 6px; font-size:22px; }}
    .summary {{ margin:0; color:var(--muted); max-width:78ch; }}
    .yt-badge {{ display:inline-block; padding:8px 14px; border-radius:999px; font-size:13px; font-weight:600; text-decoration:none; }}
    .yt-badge.live {{ background:rgba(220,38,38,.18); color:#fca5a5; border:1px solid rgba(239,68,68,.45); }}
    .yt-badge.pending {{ background:rgba(148,163,184,.12); color:var(--muted); border:1px solid var(--line); }}
    .metrics-bar {{ display:flex; flex-wrap:wrap; gap:18px; padding:10px 14px; margin-bottom:16px; background:#0b0e16; border:1px solid var(--line); border-radius:10px; font-size:13px; color:var(--muted); }}
    .metrics-bar b {{ color:var(--text); }}
    .players-grid {{ display:grid; grid-template-columns:minmax(260px, 340px) minmax(0, 1fr); gap:20px; align-items:start; }}
    @media (max-width: 900px) {{ .players-grid {{ grid-template-columns:1fr; }} }}
    .player-box {{ background:#0b0e16; border:1px solid var(--line); border-radius:12px; padding:14px; }}
    .player-label {{ font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); margin-bottom:10px; }}
    video {{ display:block; width:100%; border-radius:8px; background:#000; }}
    .v-portrait {{ aspect-ratio:9/16; max-height:540px; object-fit:contain; }}
    .v-landscape {{ aspect-ratio:16/9; }}
    .stats {{ display:flex; flex-wrap:wrap; gap:12px; margin-top:10px; font-size:12px; color:var(--muted); }}
    .stats b {{ color:var(--text); }}
    .stats .ok {{ color:var(--ok); }}
  </style>
</head>
<body>
  <div class="wrap">
    <header class="page-head">
      <div>
        <h1>Chronicles of Arda — Explainer Style A/B/C/D Showcase</h1>
        <p class="sub">Photorealistic 65mm + LTX-2.3 MLX hybrid cinema explainers with transparent motion-graphics HUD &amp; -14 LUFS orchestral audio.</p>
      </div>
      <div class="updated">Updated {html.escape(data.get("updatedAt", ""))}</div>
    </header>
    <section class="grid">
      {"".join(cards)}
    </section>
  </div>
</body>
</html>"""
    out_html.write_text(doc, encoding="utf-8")
    return out_html


def save_ledger(data: dict):
    data["updatedAt"] = datetime.now(timezone.utc).isoformat()
    LEDGER_F.parent.mkdir(parents=True, exist_ok=True)
    LEDGER_F.write_text(json.dumps(data, indent=2), encoding="utf-8")
    write_showcase_html(data)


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
        lf = EXP_DIR / sid / "render_report_landscape_16x9.json"
        if lf.exists():
            lrep = json.loads(lf.read_text(encoding="utf-8"))
            lmeta = lrep.get("meta") or {}
            entry.update({
                "landscapeMp4Path": lrep["mp4Path"],
                "landscapePosterPath": lrep.get("posterPath", ""),
                "landscapeFilmstripPath": lrep.get("filmstripPath", ""),
                "landscapeSizeMb": lmeta.get("sizeMb"),
                "landscapeRenderSec": lrep.get("renderSec"),
                "landscapeMeanVolumeDb": lmeta.get("meanVolumeDb"),
                "landscapeQaPassed": lrep.get("qaPassed"),
            })
        ledger["styles"][sid] = entry
        rows.append(entry)
    save_ledger(ledger)
    print("\n=== EXPLAINER STYLE EXPERIMENT LEDGER RECORDED ===")
    for r in rows:
        print(
            f"  {r['id']:22s} | 9:16={r['sizeMb']}MB (QA={r['qaPassed']}) | "
            f"16:9={r.get('landscapeSizeMb', '?')}MB (QA={r.get('landscapeQaPassed', '?')}) | "
            f"dur={r['durationSec']}s | vol={r['meanVolumeDb']} dB"
        )
    print(f"Saved -> {LEDGER_F}")
    print(f"Showcase -> {EXP_DIR / 'showcase.html'}")


def build_yt():
    if not TOKEN_F.exists():
        raise FileNotFoundError(f"Missing YouTube OAuth token at {TOKEN_F}")
    # NEVER pass scopes=[...] override to from_authorized_user_file
    creds = Credentials.from_authorized_user_file(str(TOKEN_F))
    if not creds.valid and creds.refresh_token:
        creds.refresh(Request())
        TOKEN_F.write_text(creds.to_json(), encoding="utf-8")
    return build("youtube", "v3", credentials=creds)


def _archive_previous_uploads(delete_remote: bool):
    ledger = load_ledger()
    yt = build_yt()
    changed = 0
    for sm in STYLES_META:
        sid = sm["id"]
        entry = ledger.get("styles", {}).get(sid)
        if not entry or not entry.get("youtubeId"):
            continue
        old_id = entry["youtubeId"]
        final_status = "private"
        if delete_remote:
            try:
                yt.videos().delete(id=old_id).execute()
                final_status = "deleted"
                print(f"DELETED_OLD [{sid}]: https://youtube.com/shorts/{old_id}", flush=True)
            except Exception as e:
                print(f"WARN deleting {sid} ({old_id}): {e} — falling back to private", flush=True)
                try:
                    yt.videos().update(
                        part="status",
                        body={"id": old_id, "status": {"privacyStatus": "private", "selfDeclaredMadeForKids": False}},
                    ).execute()
                    print(f"PRIVATIZED_OLD [{sid}]: https://youtube.com/shorts/{old_id} -> private", flush=True)
                except Exception as e2:
                    print(f"WARN privatizing {sid} ({old_id}): {e2}", flush=True)
        else:
            try:
                yt.videos().update(
                    part="status",
                    body={"id": old_id, "status": {"privacyStatus": "private", "selfDeclaredMadeForKids": False}},
                ).execute()
                print(f"PRIVATIZED_OLD [{sid}]: https://youtube.com/shorts/{old_id} -> private", flush=True)
            except Exception as e:
                print(f"WARN privatizing {sid} ({old_id}): {e}", flush=True)
        prev = entry.setdefault("previousUploads", [])
        prev.append({
            "youtubeId": old_id,
            "youtubeUrl": entry.get("youtubeUrl", f"https://youtube.com/shorts/{old_id}"),
            "status": final_status,
            "privacy": final_status,
            "uploadedAt": entry.get("uploadedAt", ""),
            "metrics": entry.get("metrics"),
            "archivedAt": datetime.now(timezone.utc).isoformat(),
        })
        for k in ("youtubeId", "youtubeUrl", "privacy", "uploadedAt", "metrics"):
            entry.pop(k, None)
        ledger["styles"][sid] = entry
        changed += 1
    if changed:
        save_ledger(ledger)
    label = "Deleted" if delete_remote else "Privatized"
    print(f"{label} & archived {changed} previous upload(s).")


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
    ap.add_argument("--delete-old", action="store_true", help="Delete previous experiment Shorts from YouTube and archive IDs for fresh v2 uploads")
    ap.add_argument("--privatize-old", action="store_true", help="Set previous experiment Shorts private and archive IDs for fresh v2 uploads")
    ap.add_argument("--upload", action="store_true", help="Upload QA-approved experiment Shorts to YouTube")
    ap.add_argument("--approved", action="store_true", help="Human sign-off after inspecting filmstrips")
    ap.add_argument("--privacy", choices=["public", "unlisted", "private"], default="unlisted")
    ap.add_argument("--score", action="store_true", help="Fetch live YouTube analytics & rank best-performing style")
    args = ap.parse_args()

    if args.delete_old:
        _archive_previous_uploads(delete_remote=True)
    elif args.privatize_old:
        _archive_previous_uploads(delete_remote=False)
    if args.record:
        cmd_record()
    if args.upload:
        cmd_upload(args.privacy, args.approved)
    if args.score:
        cmd_score()
    if not (args.delete_old or args.privatize_old or args.record or args.upload or args.score):
        ap.print_help()


if __name__ == "__main__":
    main()
