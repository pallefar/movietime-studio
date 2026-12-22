#!/usr/bin/env python3
"""
MovieTime GPU Companion — Cross-Platform Self-Updater (Windows + macOS Apple Silicon)
Zero external dependencies (Python standard library only).

Update priority (automatic):
  1. Git checkout (`git pull --ff-only origin main`) if inside a movietime-studio git clone
  2. Live MovieTime Studio bundle (`GET <studio_url>/api/workers/companion-bundle`) — works
     with ZERO GitHub tokens on LAN today AND over HTTPS once Studio runs on Cloudflare!
  3. GitHub Releases API (`pallefar/movietime-studio`, uses `gh` CLI or `github_token` if private)

Preserves companion_config.json, .venv/, models_cache/, and ssd_offload/ untouched!
"""
import argparse
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).parent.resolve()
CONFIG_PATH = ROOT / "companion_config.json"
WORKER_FILE = ROOT / "worker_rtx3090.py"
GITHUB_REPO = "pallefar/movietime-studio"

UPDATABLE_FILES = {
    "worker_rtx3090.py",
    "mlx_warm_worker.py",
    "mflux_warm_worker.py",
    "companion_ui.py",
    "companion_launcher.py",
    "fleet_coordinator.py",
    "cloud_video_api_bridge.py",
    "cloud_storage_cleanup.py",
    "cloud_youtube_publish.py",
    "sync_youtube_keys_and_upload.py",
    "social_auto_poster.py",
    "social_profile_sync.py",
    "update_companion.py",
    "start_companion.bat",
    "start_mac.command",
    "update_windows.bat",
    "update_mac.command",
    "RELEASE_NOTES.md",
    "README.md",
}


def parse_changelog_bullets(raw_md: str) -> list[str]:
    bullets: list[str] = []
    for line in (raw_md or "").splitlines():
        s = line.strip()
        if s.startswith(("- ", "* ")):
            clean = re.sub(r"\*\*(.+?)\*\*", r"\1", s[2:].strip())
            clean = clean.replace("`", "")
            if clean:
                bullets.append(clean)
    return bullets[:10]


def read_local_release_notes() -> list[str]:
    p = ROOT / "RELEASE_NOTES.md"
    if p.exists():
        return parse_changelog_bullets(p.read_text(encoding="utf-8", errors="ignore"))
    return []


def load_worker_token(cfg: dict) -> str:
    env_tok = (os.environ.get("MOVIETIME_WORKER_TOKEN") or "").strip()
    if env_tok:
        return env_tok
    sp = ROOT / "companion_secrets.json"
    if sp.exists():
        try:
            s = json.loads(sp.read_text(encoding="utf-8"))
            if s.get("worker_token"):
                return str(s["worker_token"]).strip()
        except Exception:
            pass
    return (cfg.get("worker_token") or "").strip()


def read_local_version() -> str:
    if WORKER_FILE.exists():
        txt = WORKER_FILE.read_text(encoding="utf-8", errors="ignore")
        m = re.search(r'^APP_VERSION\s*=\s*["\']([^"\']+)["\']', txt, re.M)
        if m:
            return m.group(1)
    return "0.0.0"


def version_tuple(v: str) -> tuple[int, ...]:
    nums = re.findall(r"\d+", v or "0")
    return tuple(int(n) for n in nums) if nums else (0,)


def load_config() -> dict:
    if CONFIG_PATH.exists():
        try:
            return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {}


def is_git_checkout() -> bool:
    for parent in [ROOT, ROOT.parent]:
        if (parent / ".git").exists():
            return True
    return False


def git_root() -> Path:
    return ROOT if (ROOT / ".git").exists() else ROOT.parent


def fetch_json(url: str, headers: dict | None = None, timeout: int = 8) -> dict:
    req = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def check_studio_bundle(cfg: dict) -> dict | None:
    token = load_worker_token(cfg)
    urls = []
    for key in ("cloud_studio_url", "studio_url"):
        u = (cfg.get(key) or "").strip().rstrip("/")
        if u and u not in urls:
            urls.append(u)
    if "https://studio.chroniclesofarda.com" not in urls:
        urls.append("https://studio.chroniclesofarda.com")

    headers = {"Accept": "application/json", "User-Agent": "MovieTime-GPU-Companion-Updater/2.0"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    for studio_url in urls:
        try:
            is_local = any(x in studio_url.lower() for x in ("localhost", "127.0.0.1", "192.168.", "10."))
            req = urllib.request.Request(f"{studio_url}/api/workers/companion-bundle", headers=headers)
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({})) if is_local else urllib.request.build_opener()
            with opener.open(req, timeout=6) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            if data.get("ok") and data.get("version"):
                files = data.get("files") or {}
                notes_md = files.get("RELEASE_NOTES.md") or f"Direct sync from MovieTime Studio ({studio_url})"
                return {
                    "source": "cloud_studio" if studio_url.startswith("https://") else "local_studio",
                    "latestVersion": data["version"],
                    "releaseTitle": f"MovieTime GPU Companion v{data['version']}",
                    "releaseUrl": studio_url,
                    "notes": notes_md[:1200],
                    "changelogBullets": parse_changelog_bullets(notes_md),
                    "files": files,
                }
        except Exception:
            continue
    return None


def check_github_release(cfg: dict) -> dict | None:
    # 1. Try gh CLI if logged in (handles private repos effortlessly)
    try:
        out = subprocess.check_output(
            ["gh", "api", f"repos/{GITHUB_REPO}/releases/latest"],
            text=True,
            stderr=subprocess.DEVNULL,
            timeout=8,
        )
        rel = json.loads(out)
        tag = rel.get("tag_name", "")
        body = (rel.get("body") or "").strip()
        return {
            "source": "github_gh",
            "latestVersion": tag.lstrip("companion-v").lstrip("v"),
            "tag": tag,
            "releaseTitle": rel.get("name") or f"Release {tag}",
            "releaseUrl": rel.get("html_url", f"https://github.com/{GITHUB_REPO}/releases"),
            "notes": body[:1600],
            "changelogBullets": parse_changelog_bullets(body),
            "assets": rel.get("assets") or [],
        }
    except Exception:
        pass

    # 2. Try direct GitHub REST API (public or token-authenticated)
    token = (cfg.get("github_token") or os.environ.get("GITHUB_TOKEN") or "").strip()
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "MovieTime-Companion"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        rel = fetch_json(f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest", headers=headers, timeout=8)
        tag = rel.get("tag_name", "")
        body = (rel.get("body") or "").strip()
        return {
            "source": "github_api",
            "latestVersion": tag.lstrip("companion-v").lstrip("v"),
            "tag": tag,
            "releaseTitle": rel.get("name") or f"Release {tag}",
            "releaseUrl": rel.get("html_url", f"https://github.com/{GITHUB_REPO}/releases"),
            "notes": body[:1600],
            "changelogBullets": parse_changelog_bullets(body),
            "assets": rel.get("assets") or [],
        }
    except Exception:
        return None


def check_for_updates() -> dict:
    current = read_local_version()
    cfg = load_config()
    install_mode = "git" if is_git_checkout() else "standalone"

    studio_info = check_studio_bundle(cfg)
    gh_info = check_github_release(cfg)

    chosen = None
    if studio_info and gh_info:
        chosen = studio_info if version_tuple(studio_info["latestVersion"]) >= version_tuple(gh_info["latestVersion"]) else gh_info
    else:
        chosen = studio_info or gh_info

    if not chosen:
        if install_mode == "git":
            return {
                "ok": True,
                "installMode": "git",
                "currentVersion": current,
                "latestVersion": current,
                "updateAvailable": False,
                "source": "git",
                "notes": "Git clone detected — click Update to run git pull origin main.",
            }
        return {
            "ok": False,
            "installMode": install_mode,
            "currentVersion": current,
            "latestVersion": current,
            "updateAvailable": False,
            "error": "Could not reach MovieTime Studio or GitHub Releases. Connect to Studio first or set github_token in companion_config.json.",
        }

    latest = chosen["latestVersion"]
    avail = version_tuple(latest) > version_tuple(current)
    # Prefer rich GitHub release notes when both have the same latest version
    bullets = chosen.get("changelogBullets") or []
    notes = chosen.get("notes", "")
    rel_title = chosen.get("releaseTitle", f"MovieTime GPU Companion v{latest}")
    rel_url = chosen.get("releaseUrl", "")
    if gh_info and version_tuple(gh_info["latestVersion"]) >= version_tuple(latest):
        if gh_info.get("changelogBullets"):
            bullets = gh_info["changelogBullets"]
            notes = gh_info.get("notes", notes)
            rel_title = gh_info.get("releaseTitle", rel_title)
            rel_url = gh_info.get("releaseUrl", rel_url)
    if not bullets:
        bullets = read_local_release_notes()
    return {
        "ok": True,
        "installMode": install_mode,
        "currentVersion": current,
        "latestVersion": latest,
        "updateAvailable": avail,
        "source": chosen["source"],
        "releaseTitle": rel_title,
        "releaseUrl": rel_url,
        "notes": notes,
        "changelogBullets": bullets,
    }


def backup_and_write_files(files_map: dict[str, str]) -> list[str]:
    backup_dir = ROOT / ".backup_prev"
    backup_dir.mkdir(exist_ok=True)
    updated: list[str] = []
    for name, content in files_map.items():
        if name not in UPDATABLE_FILES or "/" in name or "\\" in name:
            continue
        target = ROOT / name
        if target.exists():
            shutil.copy2(target, backup_dir / name)
        target.write_text(content, encoding="utf-8")
        if name.endswith((".command", ".sh", ".py")) and os.name != "nt":
            st = target.stat()
            target.chmod(st.st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        updated.append(name)
    return updated


def post_update_install_deps() -> dict:
    """Ensure FFmpeg + all missing model supportive packages are installed inside .venv right after an update."""
    venv_py = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not venv_py.exists():
        return {"ok": True, "skipped": True, "reason": "No .venv yet (launcher will install on start)"}
    is_mac_arm = (sys.platform == "darwin" and os.uname().machine.lower() in ("arm64", "aarch64")) if hasattr(os, "uname") else False
    core_map = (
        {
            "imageio_ffmpeg": "imageio-ffmpeg", "static_ffmpeg": "static-ffmpeg",
            "hf_transfer": "hf-transfer", "tiktoken": "tiktoken", "sentencepiece": "sentencepiece",
            "google.protobuf": "protobuf", "av": "av", "soundfile": "soundfile", "scipy": "scipy",
            "onnxruntime": "onnxruntime",
        }
        if is_mac_arm
        else {
            "imageio_ffmpeg": "imageio-ffmpeg", "static_ffmpeg": "static-ffmpeg", "imageio": "imageio[ffmpeg]",
            "hf_transfer": "hf-transfer", "peft": "peft", "timm": "timm", "tiktoken": "tiktoken",
            "sentencepiece": "sentencepiece", "google.protobuf": "protobuf", "einops": "einops",
            "ftfy": "ftfy", "scipy": "scipy", "av": "av", "cv2": "opencv-python-headless",
            "soundfile": "soundfile", "onnxruntime": "onnxruntime", "diffusers": "diffusers",
            "transformers": "transformers", "accelerate": "accelerate", "safetensors": "safetensors",
        }
    )
    opt_map = (
        {"kokoro_onnx": "kokoro-onnx", "faster_whisper": "faster-whisper"}
        if is_mac_arm
        else {
            "kokoro_onnx": "kokoro-onnx", "faster_whisper": "faster-whisper",
            "librosa": "librosa", "pydub": "pydub", "vocos": "vocos", "f5_tts": "f5-tts",
        }
    )
    installed: list[str] = []
    try:
        code = f"import importlib.util, json; m={json.dumps(core_map)}; print(json.dumps([p for k,p in m.items() if importlib.util.find_spec(k) is None]))"
        missing = json.loads(subprocess.check_output([str(venv_py), "-c", code], text=True, timeout=25).strip() or "[]")
        if missing:
            try:
                subprocess.check_call([str(venv_py), "-m", "pip", "install", *missing], timeout=420)
                installed.extend(missing)
            except Exception:
                for p in missing:
                    try:
                        subprocess.check_call([str(venv_py), "-m", "pip", "install", p], timeout=240)
                        installed.append(p)
                    except Exception:
                        pass
        ocode = f"import importlib.util, json; m={json.dumps(opt_map)}; print(json.dumps([p for k,p in m.items() if importlib.util.find_spec(k) is None]))"
        opt_missing = json.loads(subprocess.check_output([str(venv_py), "-c", ocode], text=True, timeout=25).strip() or "[]")
        for p in opt_missing:
            try:
                cmd = [str(venv_py), "-m", "pip", "install", "--upgrade-strategy", "only-if-needed", p] if (p == "f5-tts" and os.name == "nt") else [str(venv_py), "-m", "pip", "install", p]
                subprocess.check_call(cmd, timeout=240)
                installed.append(p)
            except Exception:
                pass
        # Shim ffmpeg binary directly into .venv/Scripts/ffmpeg.exe or .venv/bin/ffmpeg
        exe_name = "ffmpeg.exe" if os.name == "nt" else "ffmpeg"
        target_ff = venv_py.parent / exe_name
        if not target_ff.exists():
            ff_code = (
                "import shutil\n"
                "exe = ''\n"
                "try:\n"
                "    import imageio_ffmpeg\n"
                "    exe = imageio_ffmpeg.get_ffmpeg_exe() or ''\n"
                "except Exception:\n"
                "    pass\n"
                "if not exe:\n"
                "    try:\n"
                "        import static_ffmpeg\n"
                "        static_ffmpeg.add_paths()\n"
                "        exe = shutil.which('ffmpeg') or ''\n"
                "    except Exception:\n"
                "        pass\n"
                "print(exe)\n"
            )
            ff = subprocess.check_output([str(venv_py), "-c", ff_code], text=True, timeout=180).strip()
            if ff and Path(ff).exists():
                shutil.copy2(ff, target_ff)
                if os.name != "nt":
                    os.chmod(target_ff, 0o755)
        return {"ok": True, "installedDeps": installed, "ffmpegReady": target_ff.exists() or bool(shutil.which("ffmpeg"))}
    except Exception as e:
        return {"ok": False, "installedDeps": installed, "error": str(e)}


def _snapshot_file_hashes() -> dict[str, str]:
    import hashlib
    hashes: dict[str, str] = {}
    for fname in UPDATABLE_FILES:
        p = ROOT / fname
        if p.exists() and p.is_file():
            try:
                hashes[fname] = hashlib.sha256(p.read_bytes()).hexdigest()
            except Exception:
                pass
    return hashes


def _diff_hashes(before: dict[str, str], after: dict[str, str]) -> list[str]:
    changed = []
    for k in sorted(set(before.keys()) | set(after.keys())):
        if before.get(k) != after.get(k):
            changed.append(k)
    return changed


def apply_update(force: bool = False, skip_deps: bool = False) -> dict:
    current = read_local_version()
    cfg = load_config()
    before_hashes = _snapshot_file_hashes()

    # Strategy 1: Git pull if running inside a git clone
    if is_git_checkout():
        groot = git_root()
        try:
            subprocess.check_call(["git", "-C", str(groot), "fetch", "origin", "main"], timeout=25)
            out = subprocess.check_output(
                ["git", "-C", str(groot), "pull", "--ff-only", "origin", "main"],
                text=True,
                stderr=subprocess.STDOUT,
                timeout=30,
            )
            new_ver = read_local_version()
            changed_files = _diff_hashes(before_hashes, _snapshot_file_hashes())
            deps_res = {"ok": True, "skippedWhileBusy": True} if skip_deps else post_update_install_deps()
            return {
                "ok": True,
                "source": "git",
                "previousVersion": current,
                "newVersion": new_ver,
                "updated": bool(changed_files) or new_ver != current or "Updating" in out,
                "changedFiles": changed_files,
                "coreChanged": "worker_rtx3090.py" in changed_files,
                "deps": deps_res,
                "detail": out.strip()[:400],
            }
        except Exception as e:
            # Fall through to Studio direct bundle if git pull had local edits or no auth
            git_err = str(e)
    else:
        git_err = ""

    # Strategy 2: Direct MovieTime Studio sync (zero GitHub token required!)
    studio_info = check_studio_bundle(cfg)
    if studio_info and studio_info.get("files"):
        if force or version_tuple(studio_info["latestVersion"]) >= version_tuple(current):
            updated_files = backup_and_write_files(studio_info["files"])
            new_ver = read_local_version()
            changed_files = _diff_hashes(before_hashes, _snapshot_file_hashes())
            deps_res = {"ok": True, "skippedWhileBusy": True} if skip_deps else post_update_install_deps()
            return {
                "ok": True,
                "source": "studio",
                "previousVersion": current,
                "newVersion": new_ver,
                "updated": bool(changed_files) or new_ver != current,
                "updatedFiles": updated_files,
                "changedFiles": changed_files,
                "coreChanged": "worker_rtx3090.py" in changed_files,
                "deps": deps_res,
                "detail": f"Synced {len(updated_files)} files ({len(changed_files)} changed) directly from MovieTime Studio ({studio_info['releaseUrl']}).",
            }

    # Strategy 3: GitHub Release ZIP download
    gh_info = check_github_release(cfg)
    if gh_info:
        assets = gh_info.get("assets") or []
        zip_asset = (
            next((a for a in assets if "universal" in a.get("name", "").lower() and a.get("name", "").endswith(".zip")), None)
            or next((a for a in assets if a.get("name", "").endswith(".zip")), None)
        )
        if zip_asset:
            dl_url = zip_asset.get("url") if gh_info["source"] == "github_api" else zip_asset.get("browser_download_url")
            tmp_zip = ROOT / ".update_download.zip"
            try:
                if gh_info["source"] == "github_gh":
                    subprocess.check_call(
                        ["gh", "release", "download", gh_info["tag"], "-R", GITHUB_REPO, "-p", zip_asset["name"], "-O", str(tmp_zip), "--clobber"],
                        timeout=60,
                    )
                    raw = tmp_zip.read_bytes()
                else:
                    token = (cfg.get("github_token") or os.environ.get("GITHUB_TOKEN") or "").strip()
                    headers = {"Accept": "application/octet-stream", "User-Agent": "MovieTime-Companion"}
                    if token:
                        headers["Authorization"] = f"Bearer {token}"
                    req = urllib.request.Request(dl_url, headers=headers)
                    with urllib.request.urlopen(req, timeout=60) as resp:
                        raw = resp.read()
                files_map: dict[str, str] = {}
                with zipfile.ZipFile(io.BytesIO(raw)) as zf:
                    for member in zf.namelist():
                        base = Path(member).name
                        if base in UPDATABLE_FILES and not member.endswith("/"):
                            files_map[base] = zf.read(member).decode("utf-8")
                updated_files = backup_and_write_files(files_map)
                new_ver = read_local_version()
                changed_files = _diff_hashes(before_hashes, _snapshot_file_hashes())
                deps_res = {"ok": True, "skippedWhileBusy": True} if skip_deps else post_update_install_deps()
                return {
                    "ok": True,
                    "source": gh_info["source"],
                    "previousVersion": current,
                    "newVersion": new_ver,
                    "updated": bool(changed_files) or new_ver != current,
                    "updatedFiles": updated_files,
                    "changedFiles": changed_files,
                    "coreChanged": "worker_rtx3090.py" in changed_files,
                    "deps": deps_res,
                    "detail": f"Installed release {gh_info['tag']} ({len(changed_files)} files changed).",
                }
            finally:
                if tmp_zip.exists():
                    tmp_zip.unlink()

    return {
        "ok": False,
        "previousVersion": current,
        "newVersion": current,
        "error": f"Update failed. Ensure MovieTime Studio is reachable or gh/github_token is configured. {git_err}".strip(),
    }


def main():
    ap = argparse.ArgumentParser(description="MovieTime GPU Companion Self-Updater")
    ap.add_argument("--check", action="store_true", help="Check if a newer version is available")
    ap.add_argument("--apply", action="store_true", help="Download and apply the latest update")
    ap.add_argument("--force", action="store_true", help="Force re-sync files even if version matches")
    args = ap.parse_args()

    if args.apply:
        res = apply_update(force=args.force)
    else:
        res = check_for_updates()
    print(json.dumps(res, indent=2))
    sys.exit(0 if res.get("ok") else 1)


if __name__ == "__main__":
    main()
