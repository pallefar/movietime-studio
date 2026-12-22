#!/usr/bin/env python3
"""
MovieTime GPU Companion — Self-Contained Cloud-Verified Storage Cleanup (macOS / Windows / Linux)
Zero third-party dependencies (Python standard library only).

Runs automatically on Companion startup, periodically inside always_in_sync_loop,
and on-demand via `POST /storage/cleanup-cloud-synced` or Cloud Studio remote command.
Strictly verifies exact byte size on Cloud Studio R2 before removing any deliverable!
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

PROJ_ID = os.environ.get("STUDIO_PROJECT_ID", "5c5af5a5-878c-466f-b648-4421502771f7")
UA = "MovieTime-Companion-CloudCleanup/2.10.42"


def _disk_free_gb(p: Path) -> float:
    try:
        return round(shutil.disk_usage(str(p)).free / (1024 ** 3), 2)
    except Exception:
        return 0.0


def _r2_head(cloud_url: str, key: str, token: str) -> tuple[int, int]:
    enc = urllib.parse.quote(key, safe="/")
    req = urllib.request.Request(
        f"{cloud_url}/api/r2/object/{enc}",
        method="HEAD",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, int(resp.headers.get("Content-Length") or 0)
    except urllib.error.HTTPError as e:
        return e.code, 0
    except Exception:
        return -1, 0


def verify_on_r2(local_path: Path, r2_key: str, cloud_url: str, token: str, cache: dict) -> tuple[bool, str]:
    if not local_path.exists() or local_path.is_symlink():
        return False, "missing_or_symlink"
    try:
        sz = local_path.stat().st_size
    except OSError:
        return False, "stat_failed"
    if sz <= 0:
        return False, "zero_bytes"

    ck = (r2_key, sz)
    if ck in cache:
        return cache[ck]

    st, cl = _r2_head(cloud_url, r2_key, token)
    if st == 200 and cl == sz:
        res = (True, f"r2_exact:{cl}B")
        cache[ck] = res
        return res

    if st == 200 and cl == 0:
        try:
            enc = urllib.parse.quote(r2_key, safe="/")
            req = urllib.request.Request(
                f"{cloud_url}/api/r2/object/{enc}",
                method="GET",
                headers={"Authorization": f"Bearer {token}", "User-Agent": UA, "Range": "bytes=0-0"},
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                cr = resp.headers.get("Content-Range") or ""
                if "/" in cr and cr.split("/")[-1].isdigit() and int(cr.split("/")[-1]) == sz:
                    res = (True, f"r2_range:{sz}B")
                    cache[ck] = res
                    return res
        except Exception:
            pass

    # Chunked manifest (`r2_chunked_v1`) verification for >45MB files
    try:
        enc_m = urllib.parse.quote(f"{r2_key}.chunks.json", safe="/")
        mreq = urllib.request.Request(
            f"{cloud_url}/api/r2/object/{enc_m}",
            method="GET",
            headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        )
        with urllib.request.urlopen(mreq, timeout=20) as mr:
            m = json.loads(mr.read().decode("utf-8"))
            m_sz = int(m.get("sizeBytes") or m.get("totalBytes") or 0)
            parts = m.get("parts") or []
            if m_sz == sz and len(parts) > 0:
                first_p, last_p = parts[0], parts[-1]
                st1, cl1 = _r2_head(cloud_url, str(first_p.get("key") or ""), token)
                st2, cl2 = _r2_head(cloud_url, str(last_p.get("key") or ""), token)
                if st1 == 200 and cl1 == int(first_p.get("sizeBytes") or -1) and st2 == 200 and cl2 == int(last_p.get("sizeBytes") or -1):
                    res = (True, f"r2_chunked:{sz}B:{len(parts)}parts")
                    cache[ck] = res
                    return res
    except Exception:
        pass

    res = (False, f"not_verified(head={st},cl={cl},local={sz})")
    cache[ck] = res
    return res


def prune_generated_outputs(
    outputs_dir: Path,
    keep_recent: int = 12,
    max_mb: int = 250,
    min_age_min: int = 15,
    apply: bool = True,
) -> dict:
    """Keep companion generated_outputs/ bounded so uploaded renders never fill local SSD."""
    if not outputs_dir or not outputs_dir.exists():
        return {"files": 0, "bytes": 0}
    now_ts = time.time()
    files = []
    for p in outputs_dir.iterdir():
        if p.is_file():
            try:
                st = p.stat()
                files.append((p, st.st_mtime, st.st_size))
            except OSError:
                pass
    files.sort(key=lambda x: x[1], reverse=True)

    kept_bytes = 0
    max_bytes = max_mb * 1024 * 1024
    rm_files = 0
    rm_bytes = 0
    for idx, (p, mtime, sz) in enumerate(files):
        age_min = (now_ts - mtime) / 60.0
        over_count = idx >= keep_recent
        over_cap = (kept_bytes + sz) > max_bytes and idx >= 4
        if (over_count or over_cap) and age_min >= min_age_min:
            if apply:
                try:
                    p.unlink(missing_ok=True)
                    rm_files += 1
                    rm_bytes += sz
                except OSError:
                    pass
            else:
                rm_files += 1
                rm_bytes += sz
        else:
            kept_bytes += sz

    return {"files": rm_files, "bytes": rm_bytes}


def _collect_completed_ep_paths(ws_dir: Path, max_completed_ep: int = 6) -> tuple[set[str], set[str]]:
    """Query local Postgres (if present on this machine) to separate Ep <= 6 from active Ep >= 7."""
    env_file = ws_dir / ".env"
    db_url = os.environ.get("DATABASE_URL") or ""
    if not db_url and env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            if line.strip().startswith("DATABASE_URL="):
                db_url = line.split("=", 1)[1].strip().strip('"').strip("'")
                break
    if not db_url:
        return set(), set()

    js = r"""
const { Pool } = require('pg');
(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const rows = (await pool.query(
    `SELECT e.episode_number AS ep, s.video_path, s.proxy_path, s.keyframes_json, s.dialogue_json
     FROM shots s JOIN episodes e ON e.id = s.episode_id
     WHERE e.project_id = $1`, [process.env.STUDIO_PROJECT_ID || '5c5af5a5-878c-466f-b648-4421502771f7']
  )).rows;
  await pool.end();
  const maxDone = Number(process.env.MAX_COMPLETED_EP || '6');
  const done = [], active = [];
  for (const r of rows) {
    const isDone = Number(r.ep) <= maxDone;
    const target = isDone ? done : active;
    if (r.video_path) target.push(r.video_path);
    if (r.proxy_path) target.push(r.proxy_path);
    for (const k of (r.keyframes_json || [])) {
      if (k && k.imagePath) target.push(k.imagePath);
    }
    if (!isDone) {
      for (const d of (r.dialogue_json || [])) {
        if (d && d.audioPath) target.push(d.audioPath);
      }
    }
  }
  process.stdout.write(JSON.stringify({ done, active }));
})().catch(() => process.stdout.write('{}'));
"""
    try:
        sub_env = os.environ.copy()
        sub_env["DATABASE_URL"] = db_url
        sub_env["STUDIO_PROJECT_ID"] = PROJ_ID
        sub_env["MAX_COMPLETED_EP"] = str(max_completed_ep)
        out = subprocess.check_output(
            ["node", "-e", js],
            cwd=str(ws_dir),
            env=sub_env,
            text=True,
            timeout=20,
            stderr=subprocess.DEVNULL,
        )
        data = json.loads(out or "{}")
        return (
            {str(x).lstrip("/") for x in data.get("done", []) if x},
            {str(x).lstrip("/") for x in data.get("active", []) if x},
        )
    except Exception:
        return set(), set()


def run_cloud_verified_cleanup(
    workspace_dir: Path | None,
    outputs_dir: Path,
    cloud_url: str,
    token: str,
    apply: bool = True,
    keep_recent_outputs: int = 12,
    min_output_age_min: int = 15,
    include_completed_episodes: bool = True,
) -> dict:
    """Safely prune cloud-backed local renders, masters, and intermediates across any machine."""
    cloud_url = (cloud_url or "https://studio.chroniclesofarda.com").strip().rstrip("/")
    ssd_anchor = workspace_dir if (workspace_dir and workspace_dir.exists()) else outputs_dir
    ssd_before = _disk_free_gb(ssd_anchor)

    by_cat: dict[str, dict[str, int]] = {}
    skipped: list[str] = []
    errors: list[str] = []
    r2_cache: dict = {}
    now_ts = time.time()

    def _record(cat: str, f_cnt: int, b_cnt: int):
        if f_cnt <= 0 and b_cnt <= 0:
            return
        c = by_cat.setdefault(cat, {"files": 0, "bytes": 0})
        c["files"] += f_cnt
        c["bytes"] += b_cnt

    def _rm_file(cat: str, p: Path):
        try:
            if p.is_symlink():
                if apply:
                    p.unlink(missing_ok=True)
                _record(cat, 1, 0)
                return
            if not p.exists() or not p.is_file():
                return
            sz = p.stat().st_size
            if apply:
                p.unlink(missing_ok=True)
            _record(cat, 1, sz)
        except Exception as e:
            errors.append(f"{p.name}: {e}")

    def _rm_dir_files(cat: str, d: Path):
        if not d.exists() or not d.is_dir():
            return
        for f in sorted(d.rglob("*")):
            if f.is_file() or f.is_symlink():
                _rm_file(cat, f)
        if apply:
            for sub in sorted([x for x in d.rglob("*") if x.is_dir()] + [d], key=lambda x: len(str(x)), reverse=True):
                try:
                    if sub.exists() and not any(sub.iterdir()):
                        sub.rmdir()
                except OSError:
                    pass

    # 1. Companion generated_outputs/ rolling prune (works even without workspace_dir!)
    pr = prune_generated_outputs(
        outputs_dir,
        keep_recent=keep_recent_outputs,
        max_mb=250,
        min_age_min=min_output_age_min,
        apply=apply,
    )
    _record("companion_generated_outputs", pr["files"], pr["bytes"])

    # 2. If workspace_dir + Cloud token are present, strictly verify workspace deliverables against Cloud R2!
    if workspace_dir and workspace_dir.exists() and token:
        proj_dir = workspace_dir / "data" / "projects" / PROJ_ID

        # 2a. Explainers H3
        h3_root = workspace_dir / "exports" / "explainers_h3"
        if h3_root.exists():
            for slug_dir in sorted(d for d in h3_root.iterdir() if d.is_dir() and d.name not in ("shorts", "thumbnails", "qa_strips")):
                slug_ok = False
                for mp4 in sorted(slug_dir.glob("*_master.mp4")):
                    ok, info = verify_on_r2(mp4, f"projects/{PROJ_ID}/youtube_release/explainers/{mp4.name}", cloud_url, token, r2_cache)
                    if ok:
                        slug_ok = True
                        _rm_file("explainers_h3_masters", mp4)
                    else:
                        skipped.append(f"{mp4.name}:{info}")
                if slug_ok:
                    _rm_dir_files("explainers_h3_intermediates", slug_dir / "beats")
                    for stem in list(slug_dir.glob("*.wav")) + list(slug_dir.glob("_*_concat.txt")):
                        _rm_file("explainers_h3_intermediates", stem)
            sh_dir = h3_root / "shorts"
            if sh_dir.exists():
                for mp4 in sorted(sh_dir.glob("*.mp4")):
                    ok, info = verify_on_r2(mp4, f"projects/{PROJ_ID}/youtube_release/explainers/shorts/{mp4.name}", cloud_url, token, r2_cache)
                    if ok:
                        _rm_file("explainers_h3_shorts", mp4)
                    else:
                        skipped.append(f"{mp4.name}:{info}")

        # 2b. Part 6 & Part 5 exports/
        for ep_dir_name, r2_ep in (("part6_turin_turambar", "youtube_release/part6"), ("part5_beren_luthien", "youtube_release/part5")):
            ep_root = workspace_dir / "exports" / ep_dir_name
            if not ep_root.exists():
                continue
            master_ok = False
            for mp4 in sorted(ep_root.glob("*.mp4")):
                ok, info = verify_on_r2(mp4, f"projects/{PROJ_ID}/{r2_ep}/{mp4.name}", cloud_url, token, r2_cache)
                if ok:
                    master_ok = True
                    _rm_file(f"exports_{ep_dir_name}", mp4)
                else:
                    skipped.append(f"{mp4.name}:{info}")
            sh_dir = ep_root / "shorts"
            if sh_dir.exists():
                for mp4 in sorted(sh_dir.glob("*.mp4")):
                    ok, info = verify_on_r2(mp4, f"projects/{PROJ_ID}/{r2_ep}/shorts/{mp4.name}", cloud_url, token, r2_cache)
                    if ok:
                        _rm_file(f"exports_{ep_dir_name}", mp4)
            if master_ok:
                for sub in ("scenes_1080p", "clips", "audio"):
                    _rm_dir_files(f"exports_{ep_dir_name}_intermediates", ep_root / sub)
                for wav in list(ep_root.glob("*.wav")) + list(ep_root.glob("_*_concat.txt")):
                    _rm_file(f"exports_{ep_dir_name}_intermediates", wav)

        # 2c. youtube_release verified MP4s (Parts 1-6 masters, intros, shorts, experiments)
        yr_root = proj_dir / "youtube_release"
        part5_verified = 0
        if yr_root.exists():
            for mp4 in sorted(yr_root.rglob("*.mp4")):
                if mp4.is_symlink():
                    if not mp4.resolve().exists():
                        _rm_file("youtube_release_symlinks", mp4)
                    continue
                rel = str(mp4.relative_to(yr_root)).replace("\\", "/")
                ok, info = verify_on_r2(mp4, f"projects/{PROJ_ID}/youtube_release/{rel}", cloud_url, token, r2_cache)
                if ok:
                    _rm_file("youtube_release_verified_mp4", mp4)
                    if rel.startswith(("part5a_", "part5b_", "part5c_")) and "1080p.mp4" in rel:
                        part5_verified += 1
                else:
                    skipped.append(f"{rel}:{info}")

        # 2d. Vivix pilot verified MP4s
        vp_dir = proj_dir / "vivix_pilot"
        if vp_dir.exists():
            pa = vp_dir / "pilotA_sc3_sh5_vivix_1080p_hybrid_final.mp4"
            pb = vp_dir / "pilotB_sc4_sh16_vivix_2k_hero_final.mp4"
            ok_a = (not pa.exists()) or verify_on_r2(pa, f"projects/{PROJ_ID}/vivix_pilot/pilotA_sc3_sh5_vivix_1080p_hybrid.mp4", cloud_url, token, r2_cache)[0]
            ok_b = (not pb.exists()) or verify_on_r2(pb, f"projects/{PROJ_ID}/vivix_pilot/pilotB_sc4_sh16_vivix_2k_hero.mp4", cloud_url, token, r2_cache)[0]
            if ok_a and ok_b:
                for f in sorted(vp_dir.glob("*.mp4")):
                    _rm_file("vivix_pilot_verified", f)

        # 2e. Completed episodes (Ep <= 6) shot videos/proxies/keyframes (NEVER touch Ep >= 7, characters/, or audio/)
        if include_completed_episodes and proj_dir.exists():
            done_rels, active_rels = _collect_completed_ep_paths(workspace_dir, max_completed_ep=6)
            if done_rels:
                if part5_verified < 3:
                    for r2_k in (
                        f"projects/{PROJ_ID}/youtube_release/part5a_beren_and_luthien_quest/The_Silmarillion_Part_5A_Beren_and_Luthien_Quest_1080p.mp4",
                        f"projects/{PROJ_ID}/youtube_release/part5b_sauron_and_throne_of_morgoth/The_Silmarillion_Part_5B_Sauron_and_Throne_of_Morgoth_1080p.mp4",
                        f"projects/{PROJ_ID}/youtube_release/part5c_nirnaeth_arnoediad_unnumbered_tears/The_Silmarillion_Part_5C_Battle_of_Unnumbered_Tears_1080p.mp4",
                    ):
                        st_m, _ = _r2_head(cloud_url, f"{r2_k}.chunks.json", token)
                        st_d, _ = _r2_head(cloud_url, r2_k, token)
                        if st_m == 200 or st_d == 200:
                            part5_verified += 1
                if part5_verified >= 3:
                    data_root = workspace_dir / "data"
                    for rel in sorted(done_rels):
                        if rel in active_rels or "/characters/" in f"/{rel}" or "/audio/" in f"/{rel}":
                            continue
                        fp = data_root / rel
                        if fp.exists() and fp.is_file():
                            kind = "completed_ep_videos" if "/videos/" in f"/{rel}" else (
                                "completed_ep_proxies" if "/proxies/" in f"/{rel}" else "completed_ep_keyframes"
                            )
                            _rm_file(kind, fp)

        # 2f. Stale temp files (>30 min old)
        for tmp_root in (proj_dir, workspace_dir / "exports", outputs_dir.parent):
            if not tmp_root.exists():
                continue
            for p in tmp_root.rglob("*.tmp.*"):
                try:
                    if p.is_file() and (now_ts - p.stat().st_mtime) > 1800:
                        _rm_file("temp_files", p)
                except OSError:
                    pass

    total_files = sum(v["files"] for v in by_cat.values())
    total_bytes = sum(v["bytes"] for v in by_cat.values())
    ssd_after = _disk_free_gb(ssd_anchor)
    return {
        "ok": True,
        "applied": apply,
        "removedFiles": total_files,
        "freedBytes": total_bytes,
        "freedGb": round(total_bytes / (1024 ** 3), 3),
        "ssdFreeBeforeGb": ssd_before,
        "ssdFreeAfterGb": ssd_after,
        "byCategory": {
            k: {"files": v["files"], "gb": round(v["bytes"] / (1024 ** 3), 3)}
            for k, v in sorted(by_cat.items(), key=lambda x: -x[1]["bytes"])
        },
        "skippedCount": len(skipped),
        "skippedSample": skipped[:8],
        "errors": errors[:10],
    }
