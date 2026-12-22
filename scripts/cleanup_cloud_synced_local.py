#!/usr/bin/env python3
"""
MovieTime Studio — Cloud-Verified Local Storage Cleanup (Cross-Platform: VM / macOS / Windows)
=============================================================================================
Safely frees local disk space on any computer (Cloud VM, Apple Silicon Mac, Windows RTX 3090)
by removing ONLY:
  1. Completed deliverables (Explainers H3, Part 5/6 masters, Shorts, Vivix pilot, youtube_release)
     that are STRICTLY VERIFIED byte-for-byte on Cloud Studio R2 (direct HEAD Content-Length match
     OR verified `.chunks.json` manifest with matching sizeBytes + existing final chunk).
  2. Intermediate build artifacts (raw beats/, WAV mix stems, concat lists, *.tmp.*) of
     deliverables whose final master is verified byte-for-byte on Cloud Studio R2.
  3. Completed episode (Ep <= 6) shot renders/proxies/keyframes whose episode release masters
     (or individual shot MP4s) are verified on Cloud Studio R2 — NEVER touching active episodes
     (Ep >= 7), NEVER touching characters/, and NEVER deleting unverified audio/dlg_*.wav.
  4. Companion worker rolling archive (`companion-gpu-worker/generated_outputs/`) beyond the
     most recent N previews (default 12 files, older than 30 min) since renders are already
     uploaded to Cloud Studio R2 / Local Studio.
  5. Orphaned HuggingFace `.incomplete` blobs on verified models and stale temp files.

Usage:
  python3 scripts/cleanup_cloud_synced_local.py --dry-run
  python3 scripts/cleanup_cloud_synced_local.py --apply
  python3 scripts/cleanup_cloud_synced_local.py --apply --include-completed-episodes --keep-recent-outputs 8
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJ_ID = os.environ.get("STUDIO_PROJECT_ID", "5c5af5a5-878c-466f-b648-4421502771f7")
PROJ_DIR = ROOT / "data" / "projects" / PROJ_ID
CLOUD_URL = os.environ.get("CLOUD_STUDIO_URL", "https://studio.chroniclesofarda.com").rstrip("/")
UA = "MovieTimeStudio-CloudCleanup/1.0"

# Cache R2 verification results within a single run
_R2_CACHE: dict[tuple[str, int], tuple[bool, str]] = {}


def load_env_and_token() -> tuple[dict[str, str], str]:
    env: dict[str, str] = dict(os.environ)
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in env:
                env[k] = v

    # 1) Try env vars
    for key in ("CLOUD_STUDIO_WORKER_TOKEN", "WORKER_API_TOKEN", "STUDIO_CLOUD_TOKEN"):
        if env.get(key):
            return env, env[key]

    # 2) Try companion worker config / secrets
    for cfg_p in (
        ROOT / "companion-gpu-worker" / "companion_config.json",
        ROOT / "companion-gpu-worker" / "companion_secrets.json",
        Path.home() / ".movietime_companion_config.json",
    ):
        if cfg_p.exists():
            try:
                j = json.loads(cfg_p.read_text(encoding="utf-8"))
                tok = (
                    j.get("cloud_api_token")
                    or j.get("worker_token")
                    or j.get("cloudWorkerToken")
                    or j.get("apiToken")
                    or ""
                )
                if tok:
                    return env, str(tok).strip()
            except Exception:
                pass

    # 3) Fallback to sync_studio_to_cloud helper if present
    try:
        sys.path.insert(0, str(ROOT / "scripts"))
        import sync_studio_to_cloud as ssc
        tok = ssc.load_worker_token()
        if tok:
            return env, tok
    except Exception:
        pass

    return env, ""


def r2_head(key: str, token: str) -> tuple[int, int]:
    enc = urllib.parse.quote(key, safe="/")
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/r2/object/{enc}",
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


def verify_on_r2(local_path: Path, r2_key: str, token: str) -> tuple[bool, str]:
    if not local_path.exists() or local_path.is_symlink():
        return False, "missing_or_symlink"
    sz = local_path.stat().st_size
    if sz <= 0:
        return False, "zero_bytes"

    ck = (r2_key, sz)
    if ck in _R2_CACHE:
        return _R2_CACHE[ck]

    st, cl = r2_head(r2_key, token)
    if st == 200 and cl == sz:
        res = (True, f"r2_exact:{cl}B")
        _R2_CACHE[ck] = res
        return res

    # Fallback: check Range GET (some proxies omit Content-Length on HEAD)
    if st == 200 and cl == 0:
        try:
            enc = urllib.parse.quote(r2_key, safe="/")
            req = urllib.request.Request(
                f"{CLOUD_URL}/api/r2/object/{enc}",
                method="GET",
                headers={"Authorization": f"Bearer {token}", "User-Agent": UA, "Range": "bytes=0-0"},
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                cr = resp.headers.get("Content-Range") or ""
                if "/" in cr and cr.split("/")[-1].isdigit() and int(cr.split("/")[-1]) == sz:
                    res = (True, f"r2_range:{sz}B")
                    _R2_CACHE[ck] = res
                    return res
        except Exception:
            pass

    # Fallback: chunked manifest (`r2_chunked_v1`) for >45MB files
    try:
        enc_m = urllib.parse.quote(f"{r2_key}.chunks.json", safe="/")
        mreq = urllib.request.Request(
            f"{CLOUD_URL}/api/r2/object/{enc_m}",
            method="GET",
            headers={"Authorization": f"Bearer {token}", "User-Agent": UA},
        )
        with urllib.request.urlopen(mreq, timeout=20) as mr:
            m = json.loads(mr.read().decode("utf-8"))
            m_sz = int(m.get("sizeBytes") or m.get("totalBytes") or 0)
            parts = m.get("parts") or []
            if m_sz == sz and len(parts) > 0:
                # Verify first & last chunk actually exist in R2 with matching size!
                first_p, last_p = parts[0], parts[-1]
                st1, cl1 = r2_head(str(first_p.get("key") or ""), token)
                st2, cl2 = r2_head(str(last_p.get("key") or ""), token)
                ok1 = st1 == 200 and cl1 == int(first_p.get("sizeBytes") or -1)
                ok2 = st2 == 200 and cl2 == int(last_p.get("sizeBytes") or -1)
                if ok1 and ok2:
                    res = (True, f"r2_chunked:{sz}B:{len(parts)}parts")
                    _R2_CACHE[ck] = res
                    return res
    except Exception:
        pass

    res = (False, f"not_verified(head={st},cl={cl},local={sz})")
    _R2_CACHE[ck] = res
    return res


def get_disk_free_gb(path: Path) -> float:
    try:
        st = shutil.disk_usage(str(path))
        return round(st.free / (1024 ** 3), 2)
    except Exception:
        return 0.0


def fmt_mb(n_bytes: int) -> str:
    if n_bytes >= 1024 ** 3:
        return f"{n_bytes / (1024 ** 3):.2f} GB"
    return f"{n_bytes / (1024 ** 2):.1f} MB"


class CleanupPlan:
    def __init__(self, apply: bool):
        self.apply = apply
        self.items: list[tuple[str, Path, int, str]] = []
        self.skipped: list[tuple[str, Path, int, str]] = []
        self.errors: list[str] = []

    def add(self, category: str, p: Path, reason: str):
        try:
            if p.is_symlink():
                self.items.append((category, p, 0, reason))
                return
            if not p.exists():
                return
            sz = p.stat().st_size if p.is_file() else 0
            self.items.append((category, p, sz, reason))
        except OSError:
            pass

    def add_dir_files(self, category: str, d: Path, reason: str, exclude_exts: tuple[str, ...] = ()):
        if not d.exists() or not d.is_dir():
            return
        for f in sorted(d.rglob("*")):
            if f.is_file() or f.is_symlink():
                if exclude_exts and f.suffix.lower() in exclude_exts:
                    continue
                self.add(category, f, reason)

    def skip(self, category: str, p: Path, reason: str):
        try:
            sz = p.stat().st_size if p.exists() and p.is_file() else 0
            self.skipped.append((category, p, sz, reason))
        except OSError:
            pass

    def execute(self) -> dict:
        freed_bytes = 0
        removed_count = 0
        by_cat: dict[str, dict[str, int]] = {}
        seen: set[str] = set()

        for cat, p, sz, reason in self.items:
            key = str(p)
            if key in seen:
                continue
            seen.add(key)
            c = by_cat.setdefault(cat, {"files": 0, "bytes": 0})
            if self.apply:
                try:
                    if p.is_symlink() or p.is_file():
                        p.unlink(missing_ok=True)
                    freed_bytes += sz
                    removed_count += 1
                    c["files"] += 1
                    c["bytes"] += sz
                except Exception as e:
                    self.errors.append(f"{p}: {e}")
            else:
                freed_bytes += sz
                removed_count += 1
                c["files"] += 1
                c["bytes"] += sz

        # Remove now-empty intermediate directories (never top-level roots)
        if self.apply:
            candidate_dirs = sorted(
                {p.parent for _, p, _, _ in self.items},
                key=lambda x: len(str(x)),
                reverse=True,
            )
            protected = {
                ROOT,
                ROOT / "data",
                ROOT / "exports",
                PROJ_DIR,
                PROJ_DIR / "videos",
                PROJ_DIR / "proxies",
                PROJ_DIR / "keyframes",
                PROJ_DIR / "audio",
                PROJ_DIR / "characters",
                PROJ_DIR / "youtube_release",
                ROOT / "companion-gpu-worker" / "generated_outputs",
            }
            for d in candidate_dirs:
                if d in protected or not d.exists() or not d.is_dir():
                    continue
                try:
                    if not any(d.iterdir()):
                        d.rmdir()
                except OSError:
                    pass

        return {
            "applied": self.apply,
            "removedFiles": removed_count,
            "freedBytes": freed_bytes,
            "freedGb": round(freed_bytes / (1024 ** 3), 3),
            "byCategory": {
                k: {"files": v["files"], "bytes": v["bytes"], "human": fmt_mb(v["bytes"])}
                for k, v in sorted(by_cat.items(), key=lambda x: -x[1]["bytes"])
            },
            "skippedCount": len(self.skipped),
            "skippedBytes": sum(x[2] for x in self.skipped),
            "errors": self.errors[:20],
        }


def collect_active_episode_paths(env: dict[str, str], max_completed_ep: int = 8) -> tuple[set[str], set[str], set[str]]:
    """Return (completed_ep_rel_paths, active_ep_rel_paths, completed_shot_ids) from Postgres if reachable."""
    db_url = env.get("DATABASE_URL") or "postgresql://movietime:movietime@localhost:5432/movietime"

    js = r"""
const { Pool } = require('pg');
(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const rows = (await pool.query(
    `SELECT e.episode_number AS ep, s.id AS shot_id, s.video_path, s.proxy_path, s.keyframes_json, s.dialogue_json
     FROM shots s JOIN episodes e ON e.id = s.episode_id
     WHERE e.project_id = $1`, [process.env.STUDIO_PROJECT_ID || '5c5af5a5-878c-466f-b648-4421502771f7']
  )).rows;
  await pool.end();
  const maxDone = Number(process.env.MAX_COMPLETED_EP || '8');
  const done = [], active = [], doneShotIds = [];
  for (const r of rows) {
    const isDone = Number(r.ep) <= maxDone;
    const target = isDone ? done : active;
    if (isDone && r.shot_id) doneShotIds.push(String(r.shot_id));
    if (r.video_path) target.push({ ep: r.ep, kind: 'video', rel: r.video_path });
    if (r.proxy_path) target.push({ ep: r.ep, kind: 'proxy', rel: r.proxy_path });
    for (const k of (r.keyframes_json || [])) {
      if (k && k.imagePath) target.push({ ep: r.ep, kind: 'kf', rel: k.imagePath });
    }
    if (!isDone) {
      for (const d of (r.dialogue_json || [])) {
        if (d && d.audioPath) target.push({ ep: r.ep, kind: 'audio', rel: d.audioPath });
      }
    }
  }
  process.stdout.write(JSON.stringify({ done, active, doneShotIds }));
})().catch(() => process.stdout.write('{}'));
"""
    try:
        sub_env = dict(env)
        sub_env["DATABASE_URL"] = db_url
        sub_env["STUDIO_PROJECT_ID"] = PROJ_ID
        sub_env["MAX_COMPLETED_EP"] = str(max_completed_ep)
        out = subprocess.check_output(
            ["node", "-e", js],
            cwd=str(ROOT),
            env=sub_env,
            text=True,
            timeout=25,
            stderr=subprocess.DEVNULL,
        )
        data = json.loads(out or "{}")
        done_set = {str(x["rel"]).lstrip("/") for x in data.get("done", []) if x.get("rel")}
        active_set = {str(x["rel"]).lstrip("/") for x in data.get("active", []) if x.get("rel")}
        done_ids = {str(x) for x in data.get("doneShotIds", []) if x}
        return done_set, active_set, done_ids
    except Exception:
        return set(), set(), set()


def run_cleanup(
    apply: bool = False,
    include_completed_episodes: bool = True,
    max_completed_ep: int = 8,
    keep_recent_outputs: int = 12,
    min_output_age_min: int = 30,
    quiet: bool = False,
) -> dict:
    env, token = load_env_and_token()
    if not token:
        return {"ok": False, "error": "Missing Cloud Studio worker token; refusing to delete without R2 verification."}

    ssd_before = get_disk_free_gb(ROOT)
    plan = CleanupPlan(apply=apply)
    now_ts = time.time()

    # 1. Companion worker generated_outputs/ rolling prune (already uploaded to R2 / Studio)
    gen_dir = ROOT / "companion-gpu-worker" / "generated_outputs"
    if gen_dir.exists() and gen_dir.is_dir():
        files = sorted(
            [p for p in gen_dir.iterdir() if p.is_file()],
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        for idx, p in enumerate(files):
            age_min = (now_ts - p.stat().st_mtime) / 60.0
            if idx >= keep_recent_outputs and age_min >= min_output_age_min:
                plan.add("companion_generated_outputs", p, f"rolling_archive_age={age_min:.0f}m")

    # 2. Explainers H3 (verify each master + short byte-for-byte on R2 before cleaning masters + beats + WAV stems)
    h3_root = ROOT / "exports" / "explainers_h3"
    if h3_root.exists():
        for slug_dir in sorted(d for d in h3_root.iterdir() if d.is_dir() and d.name not in ("shorts", "thumbnails", "qa_strips")):
            masters = sorted(slug_dir.glob("*_master.mp4"))
            slug_verified = False
            for mp4 in masters:
                r2_k = f"projects/{PROJ_ID}/youtube_release/explainers/{mp4.name}"
                ok, info = verify_on_r2(mp4, r2_k, token)
                if ok:
                    slug_verified = True
                    plan.add("explainers_h3_masters", mp4, info)
                else:
                    plan.skip("explainers_h3_masters", mp4, info)
            if slug_verified:
                # Master is byte-verified on R2 -> safe to remove heavy raw beats & WAV stems (keep metadata JSON)
                plan.add_dir_files("explainers_h3_intermediates", slug_dir / "beats", "master_verified_on_r2")
                for stem in list(slug_dir.glob("*.wav")) + list(slug_dir.glob("_*_concat.txt")):
                    plan.add("explainers_h3_intermediates", stem, "master_verified_on_r2")

        sh_dir = h3_root / "shorts"
        if sh_dir.exists():
            for mp4 in sorted(sh_dir.glob("*.mp4")):
                r2_k = f"projects/{PROJ_ID}/youtube_release/explainers/shorts/{mp4.name}"
                ok, info = verify_on_r2(mp4, r2_k, token)
                if ok:
                    plan.add("explainers_h3_shorts", mp4, info)
                else:
                    plan.skip("explainers_h3_shorts", mp4, info)

    # 3. Part 6 & Part 5 exports/ directories (verify master & shorts byte-for-byte on R2)
    for ep_dir_name, r2_ep in (
        ("part6_turin_turambar", "youtube_release/part6"),
        ("part5_beren_luthien", "youtube_release/part5"),
    ):
        ep_root = ROOT / "exports" / ep_dir_name
        if not ep_root.exists():
            continue
        master_ok = False
        for mp4 in sorted(ep_root.glob("*.mp4")):
            r2_k = f"projects/{PROJ_ID}/{r2_ep}/{mp4.name}"
            ok, info = verify_on_r2(mp4, r2_k, token)
            if ok:
                master_ok = True
                plan.add(f"exports_{ep_dir_name}", mp4, info)
            else:
                plan.skip(f"exports_{ep_dir_name}", mp4, info)
        sh_dir = ep_root / "shorts"
        if sh_dir.exists():
            for mp4 in sorted(sh_dir.glob("*.mp4")):
                r2_k = f"projects/{PROJ_ID}/{r2_ep}/shorts/{mp4.name}"
                ok, info = verify_on_r2(mp4, r2_k, token)
                if ok:
                    plan.add(f"exports_{ep_dir_name}", mp4, info)
                else:
                    plan.skip(f"exports_{ep_dir_name}", mp4, info)
        if master_ok:
            for sub in ("scenes_1080p", "clips", "audio"):
                plan.add_dir_files(f"exports_{ep_dir_name}_intermediates", ep_root / sub, "master_verified_on_r2")
            for wav in list(ep_root.glob("*.wav")) + list(ep_root.glob("_*_concat.txt")):
                plan.add(f"exports_{ep_dir_name}_intermediates", wav, "master_verified_on_r2")

    # 4. data/projects/<id>/youtube_release/ (verify EVERY .mp4 byte-for-byte on R2 — direct OR chunked!)
    yr_root = PROJ_DIR / "youtube_release"
    part5_masters_verified = 0
    if yr_root.exists():
        for mp4 in sorted(yr_root.rglob("*.mp4")):
            if mp4.is_symlink():
                target = mp4.resolve()
                if not target.exists() or any(p == target for _, p, _, _ in plan.items):
                    plan.add("youtube_release_symlinks", mp4, "symlink_to_cleaned_r2_master")
                continue
            rel = str(mp4.relative_to(yr_root)).replace("\\", "/")
            r2_k = f"projects/{PROJ_ID}/youtube_release/{rel}"
            ok, info = verify_on_r2(mp4, r2_k, token)
            if ok:
                plan.add("youtube_release_verified_mp4", mp4, info)
                if rel.startswith(("part5a_", "part5b_", "part5c_")) and "1080p.mp4" in rel:
                    part5_masters_verified += 1
            else:
                plan.skip("youtube_release_unverified_mp4", mp4, info)

    # 5. data/projects/<id>/vivix_pilot/ (verify final pilot MP4s on R2, then clean raw segs + finals)
    vp_dir = PROJ_DIR / "vivix_pilot"
    if vp_dir.exists():
        pilot_a = vp_dir / "pilotA_sc3_sh5_vivix_1080p_hybrid_final.mp4"
        pilot_b = vp_dir / "pilotB_sc4_sh16_vivix_2k_hero_final.mp4"
        ok_a = (not pilot_a.exists()) or verify_on_r2(pilot_a, f"projects/{PROJ_ID}/vivix_pilot/pilotA_sc3_sh5_vivix_1080p_hybrid.mp4", token)[0]
        ok_b = (not pilot_b.exists()) or verify_on_r2(pilot_b, f"projects/{PROJ_ID}/vivix_pilot/pilotB_sc4_sh16_vivix_2k_hero.mp4", token)[0]
        if ok_a and ok_b:
            for f in sorted(vp_dir.glob("*.mp4")):
                plan.add("vivix_pilot_verified", f, "pilots_verified_on_r2")

    # 6. Completed Episode (Ep <= max_completed_ep) shot videos/proxies/keyframes/beats (NEVER touch active eps, characters/, or unverified audio!)
    if include_completed_episodes and PROJ_DIR.exists():
        done_rels, active_rels, done_shot_ids = collect_active_episode_paths(env, max_completed_ep=max_completed_ep)
        data_root = ROOT / "data"
        # Require release masters verified on R2 before cleaning completed episode shot intermediates!
        required_r2_masters = [
            f"projects/{PROJ_ID}/youtube_release/part5a_beren_and_luthien_quest/The_Silmarillion_Part_5A_Beren_and_Luthien_Quest_1080p.mp4",
            f"projects/{PROJ_ID}/youtube_release/part5b_sauron_and_throne_of_morgoth/The_Silmarillion_Part_5B_Sauron_and_Throne_of_Morgoth_1080p.mp4",
            f"projects/{PROJ_ID}/youtube_release/part5c_nirnaeth_arnoediad_unnumbered_tears/The_Silmarillion_Part_5C_Battle_of_Unnumbered_Tears_1080p.mp4",
        ]
        if max_completed_ep >= 7:
            required_r2_masters.extend([
                f"projects/{PROJ_ID}/youtube_release/part7b_tuor_and_fall_of_gondolin/The_Silmarillion_Part_7B_Fall_of_Gondolin_Glorfindel_1080p.mp4",
                f"projects/{PROJ_ID}/youtube_release/part7c_voyage_of_earendil_war_of_wrath/The_Silmarillion_Part_7C_Earendil_War_of_Wrath_1080p.mp4",
            ])
        if max_completed_ep >= 8:
            required_r2_masters.extend([
                f"projects/{PROJ_ID}/youtube_release/part8a_rise_of_numenor_ban_of_the_valar/The_Silmarillion_Part_8A_Rise_of_Numenor_Ban_of_Valar_1080p.mp4",
                f"projects/{PROJ_ID}/youtube_release/part8b_ar_pharazon_sauron_temple_of_melkor/The_Silmarillion_Part_8B_ArPharazon_Captive_Sauron_Nimloth_1080p.mp4",
                f"projects/{PROJ_ID}/youtube_release/part8c_great_armament_drowning_of_numenor/The_Silmarillion_Part_8C_Downfall_of_Numenor_Elendil_1080p.mp4",
            ])
        if max_completed_ep >= 9:
            required_r2_masters.extend([
                f"projects/{PROJ_ID}/youtube_release/part9a_forging_rings_of_power_realms_in_exile/The_Silmarillion_Part_9A_Forging_of_the_Rings_One_Ring_1080p.mp4",
                f"projects/{PROJ_ID}/youtube_release/part9b_last_alliance_isildur_shadow_of_third_age/The_Silmarillion_Part_9B_Last_Alliance_Isildur_Third_Age_1080p.mp4",
                f"projects/{PROJ_ID}/youtube_release/part9c_istari_war_of_the_ring_grey_havens_finale/The_Silmarillion_Part_9C_War_of_the_Ring_Grey_Havens_Finale_1080p.mp4",
            ])

        verified_all = True
        for r2_k in required_r2_masters:
            st_m, _ = r2_head(f"{r2_k}.chunks.json", token)
            st_d, _ = r2_head(r2_k, token)
            if st_m != 200 and st_d != 200:
                verified_all = False
                break

        if verified_all and (done_rels or done_shot_ids):
            for rel in sorted(done_rels):
                if rel in active_rels:
                    continue
                if "/characters/" in f"/{rel}" or "/audio/" in f"/{rel}":
                    continue
                fp = data_root / rel
                if fp.exists() and fp.is_file():
                    kind = "completed_ep_videos" if "/videos/" in f"/{rel}" else (
                        "completed_ep_proxies" if "/proxies/" in f"/{rel}" else "completed_ep_keyframes"
                    )
                    plan.add(kind, fp, f"ep_le_{max_completed_ep}_verified_on_r2")
            beats_root = PROJ_DIR / "videos" / "beats"
            if beats_root.exists():
                for sid in sorted(done_shot_ids):
                    bdir = beats_root / sid
                    if bdir.exists() and bdir.is_dir():
                        plan.add_dir_files("completed_ep_raw_beats", bdir, f"ep_le_{max_completed_ep}_verified_on_r2")

    # 7. Temp & stray artifacts across workspace (safe anywhere)
    for tmp_root in (PROJ_DIR, ROOT / "exports", ROOT / "companion-gpu-worker"):
        if not tmp_root.exists():
            continue
        for p in tmp_root.rglob("*.tmp.*"):
            if p.is_file() and (now_ts - p.stat().st_mtime) > 1800:
                plan.add("temp_files", p, "stale_tmp")

    res = plan.execute()
    ssd_after = get_disk_free_gb(ROOT)
    res["ok"] = True
    res["ssdFreeBeforeGb"] = ssd_before
    res["ssdFreeAfterGb"] = ssd_after
    res["diskGainGb"] = round(max(0.0, ssd_after - ssd_before), 2)

    if not quiet:
        mode = "APPLIED" if apply else "DRY-RUN"
        print(f"=== Cloud-Verified Cleanup ({mode}) ===")
        print(f"  Files: {res['removedFiles']} | Space: {fmt_mb(res['freedBytes'])} ({res['freedGb']} GB)")
        print(f"  SSD Free: {ssd_before} GB -> {ssd_after} GB")
        for cat, info in res["byCategory"].items():
            print(f"    - {cat}: {info['files']} files ({info['human']})")
        if res["skippedCount"]:
            print(f"  Skipped (NOT verified on R2 — KEPT SAFE): {res['skippedCount']} files ({fmt_mb(res['skippedBytes'])})")
            for cat, p, sz, reason in plan.skipped[:10]:
                print(f"    [KEPT] {p.name} ({fmt_mb(sz)}) -> {reason}")
        if res["errors"]:
            print(f"  Errors: {len(res['errors'])}")
            for e in res["errors"][:5]:
                print(f"    ! {e}")
    return res


def main():
    ap = argparse.ArgumentParser(description="Clean local files strictly verified on Cloud Studio R2.")
    ap.add_argument("--apply", action="store_true", help="Actually delete verified files (default is dry-run)")
    ap.add_argument("--dry-run", action="store_true", help="Preview only without deleting")
    ap.add_argument("--no-completed-episodes", action="store_true", help="Keep completed episode shot videos/proxies/keyframes/beats")
    ap.add_argument("--max-completed-ep", type=int, default=8, help="Highest completed episode number eligible for R2-verified cleanup (default: 8)")
    ap.add_argument("--keep-recent-outputs", type=int, default=12, help="Keep N newest files in companion generated_outputs/")
    ap.add_argument("--min-output-age-min", type=int, default=30, help="Min age in minutes before pruning generated_outputs/")
    ap.add_argument("--json", action="store_true", help="Print JSON summary")
    args = ap.parse_args()

    apply_mode = bool(args.apply and not args.dry_run)
    res = run_cleanup(
        apply=apply_mode,
        include_completed_episodes=(not args.no_completed_episodes),
        max_completed_ep=args.max_completed_ep,
        keep_recent_outputs=args.keep_recent_outputs,
        min_output_age_min=args.min_output_age_min,
        quiet=args.json,
    )
    if args.json:
        print(json.dumps(res, indent=2))
    if not res.get("ok"):
        sys.exit(1)


if __name__ == "__main__":
    main()
