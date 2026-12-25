#!/usr/bin/env python3
"""Runs on a Colab GPU: painted first frame + grey Blender layout clip -> LTX-2.5 shot.

Start it only through the colab-gpu skill's colab_job.py, which always stops the runtime.

usage: ltx25_layout_colab.py JOB.zip OUT.zip [--minutes 50] [--finish-by 115] [--max-download-minutes 20] [--probe | --setup-only]
JOB.zip holds manifest.json plus the pictures and clips it names:
  {"width": 1088, "height": 1920,
   "weights": [{"role": "transformer", "url": "https://...", "sha256": "...", "size": 123}, ...],
   "shots": [{"id": "s1", "frame": "s1.png", "layout": "clay_s1.mp4", "frames": 81, "seed": 1101, "prompt": "..."}]}
The job runs detached on Colab. If the connection drops, run the same command again on the same runtime to follow it.
Weights are refused unless their SHA-256 matches the manifest. Finished clips are kept if a later shot fails.
--probe measures the download speed on a small part of the first weight and exits; run it on a cheap runtime.
--setup-only installs the engine, proves it starts and exits without downloading weights; it needs no GPU.
"""
import argparse
import hashlib
import json
import os
import re
import shlex
import subprocess
import sys
import threading
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

LTX_COMMIT = "c3a7efb18256cba2d76cc32f5b47811d7c9ad642"
ROLES = {
    "transformer": "--transformer-path",
    "text_encoder": "--text-encoder-path",
    "video_vae": "--video-vae-path",
    "audio_vae": "--audio-vae-path",
    "upscaler": "--spatial-upsampler-path",
    "layout_lora": "--lora",
}
START = time.time()


def say(msg):
    print(f"[{(time.time() - START) / 60:5.1f} min] {msg}", flush=True)


def ram():
    """(total, available) system memory in GB."""
    kb = dict(re.findall(r"^(MemTotal|MemAvailable):\s+(\d+)", Path("/proc/meminfo").read_text(), re.M))
    return int(kb["MemTotal"]) / 1e6, int(kb["MemAvailable"]) / 1e6


def usage():
    total, free = ram()
    text = f"RAM {total - free:.0f} of {total:.0f} GB used"
    try:
        q = subprocess.run(["nvidia-smi", "--query-gpu=memory.used,utilization.gpu", "--format=csv,noheader"], capture_output=True, text=True, timeout=10)
        return f"{text}, GPU {q.stdout.strip()}" if q.returncode == 0 else text
    except (OSError, subprocess.TimeoutExpired):
        return text


def run(cmd, cwd=None):
    """Stream output, and say something every 20 s even when the command is silent: long silences look like a hang
    to the runner and can make a proxy drop the connection. The memory figures show why a load was killed."""
    p = subprocess.Popen(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace")
    done, tail, last = threading.Event(), [], [""]

    def beat():
        while not done.wait(20):
            say(f"{usage()} | {last[0]}")

    threading.Thread(target=beat, daemon=True).start()
    try:
        for line in p.stdout:
            tail = [*tail, line.rstrip()][-60:]
            last[0] = line.strip()[-160:]
        return p.wait(), "\n".join(tail)
    finally:
        done.set()


def follow(folder):
    """Run this script detached with its output in a file, and print that file until it ends. If the connection to
    Colab drops, start the script again with the same arguments: it finds the running job and follows it."""
    log, code, started = folder / "job.log", folder / "job.exit", folder / "job.started"
    if not started.exists():
        started.touch()
        cmd = " ".join(map(shlex.quote, [sys.executable, "-u", os.path.abspath(__file__), *sys.argv[1:], "--worker"]))
        subprocess.Popen(["bash", "-c", f"{cmd} > {shlex.quote(str(log))} 2>&1; echo $? > {shlex.quote(str(code))}"],
                         start_new_session=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        say("the job is already running or finished; following its log from the start")
    at = 0
    while True:
        ended = code.exists() and code.read_text().strip()
        if log.exists():
            with open(log, errors="replace") as f:
                f.seek(at)
                text = f.read()
                at = f.tell()
            if text:
                print(text, end="", flush=True)
        if ended:
            sys.exit(int(ended))
        time.sleep(3)


def speed(url, seconds=25):
    req = urllib.request.Request(url, headers={"User-Agent": "python-download"})
    t, n = time.time(), 0
    with urllib.request.urlopen(req, timeout=60) as r:
        while time.time() - t < seconds and (chunk := r.read(1 << 20)):
            n += len(chunk)
    return n / (time.time() - t) / 1e6


def fetch(weights, folder, limit_minutes):
    folder.mkdir(parents=True, exist_ok=True)
    deadline = time.time() + limit_minutes * 60
    todo = "".join(f"{w['url']}\n  out={w['role']}.safetensors\n" for w in weights)
    (folder / "list.txt").write_text(todo)
    p = subprocess.Popen(["aria2c", "-i", "list.txt", "-j6", "-x8", "-s8", "-k16M", "--file-allocation=none",
                          "--console-log-level=warn", "--summary-interval=0", "--download-result=hide", "-q"], cwd=folder)
    total = sum(w["size"] for w in weights)
    while p.poll() is None:
        time.sleep(20)
        have = sum(f.stat().st_blocks * 512 for f in folder.glob("*.safetensors"))
        say(f"weights {have / 1e9:.1f} of {total / 1e9:.1f} GB")
        if time.time() > deadline:
            p.kill()
            sys.exit(f"download passed its {limit_minutes} minute limit; stopping so it does not use more units")
    if p.returncode:
        sys.exit(f"download failed (aria2c exit {p.returncode}); nothing was rendered")
    # hashed once and side by side: one after the other took almost 10 of the first 14 minutes
    def matches(w):
        with open(folder / f"{w['role']}.safetensors", "rb") as f:
            return hashlib.file_digest(f, "sha256").hexdigest() == w["sha256"]

    with ThreadPoolExecutor(len(weights)) as pool:
        for w, good in zip(weights, pool.map(matches, weights)):
            if not good:
                sys.exit(f"{w['role']}: SHA-256 does not match the manifest; refusing to load it")
    say("all weights downloaded and their checksums match")


def drop_natten(toml):
    """The natten wheel index (whl.natten.org) answers 404, which breaks every uv sync. Without natten the video
    decoder uses Triton. torch stays on 2.13.0, the version the engine's cuDNN override was chosen for."""
    s = toml.read_text()
    for pattern, new in [(r'\nnatten = \[\n.*?\n\]\n', "\n"), (r'\nnatten = \{[^\n]*\}\n', "\n"),
                         (r'\[\[tool\.uv\.index\]\]\nname = "natten"\n(?:[^\n\[]+\n)+', ""), (r'"torch~=2\.7"', '"torch==2.13.0"')]:
        s, n = re.subn(pattern, new, s, flags=re.S)
        if n != 1:
            sys.exit(f"setup failed: {toml.name} changed upstream, no single match for {pattern}")
    toml.write_text(s)


def install(repo):
    """Install the engine and prove it starts, so a broken install stops here and not after the 72 GB download."""
    repo.mkdir(parents=True, exist_ok=True)
    for name, script in [
        ("aria2 and uv", "apt-get -qq update && apt-get -qq install -y aria2 && (command -v uv || pip -q install uv)"),
        ("engine source", f"curl -sSfL https://codeload.github.com/Lightricks/LTX-2/tar.gz/{LTX_COMMIT} | tar xz --strip 1 -C {repo}"),
        ("engine packages", f"cd {repo} && uv --version && uv sync --python 3.12 --package ltx-pipelines"),
        ("engine start", f"cd {repo} && uv run --no-sync python -c 'import sys, torch, torchaudio, torchvision, triton; print(sys.version, torch.__version__, torchaudio.__version__, torchvision.__version__, triton.__version__)'"
                         " && uv run --no-sync python -m ltx_pipelines.ic_lora --help"),
    ]:
        if name == "engine packages":
            drop_natten(repo / "packages/ltx-core/pyproject.toml")
        code, tail = run(["bash", "-o", "pipefail", "-ec", script])
        if code:
            sys.exit(f"setup failed at '{name}' (exit {code}):\n{tail}")
        say(f"{name}: ok")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("job")
    ap.add_argument("out")
    ap.add_argument("--minutes", type=float, default=50, help="start no new shot after this many minutes")
    ap.add_argument("--finish-by", type=float, help="start no shot that would end after this many minutes, going by the slowest one so far")
    ap.add_argument("--max-download-minutes", type=float, default=20)
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--setup-only", action="store_true")
    ap.add_argument("--worker", action="store_true", help=argparse.SUPPRESS)
    a = ap.parse_args()
    base = Path("/content") if Path("/content").is_dir() else Path.cwd()
    if not a.worker:
        follow(base)
    job = base / "job"
    with zipfile.ZipFile(a.job) as z:
        z.extractall(job)
    m = json.loads((job / "manifest.json").read_text())
    weights = m["weights"]
    missing = set(ROLES) - {w["role"] for w in weights}
    if missing:
        sys.exit(f"manifest lacks weights for: {sorted(missing)}")
    for s in m["shots"]:
        if s["frames"] % 8 != 1 or m["width"] % 64 or m["height"] % 64:
            sys.exit(f"{s['id']}: frames must be 8k+1 and the size divisible by 64")

    if a.probe:
        big = max(weights, key=lambda w: w["size"])
        rate = speed(big["url"])
        total = sum(w["size"] for w in weights)
        say(f"one connection: {rate:.0f} MB/s; all weights {total / 1e9:.1f} GB = {total / rate / 6e7:.0f} min at that rate")
        with zipfile.ZipFile(a.out, "w") as z:
            z.writestr("probe.json", json.dumps({"mb_per_s": rate, "total_bytes": total}))
        return

    repo = base / "LTX-2"
    install(repo)
    if a.setup_only:
        with zipfile.ZipFile(a.out, "w") as z:
            z.writestr("setup.json", json.dumps({"ok": True, "minutes": (time.time() - START) / 60}))
        return
    gpu = subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"], capture_output=True, text=True).stdout.strip()
    say(f"GPU: {gpu}; {usage()}")
    vram = int(gpu.split(",")[-1]) / 1024
    code, tail = run([str(repo / ".venv/bin/python"), "-c", "import torch; assert torch.cuda.is_available(); print(torch.ones(2, device='cuda').sum())"])
    if code:
        sys.exit(f"PyTorch cannot use this GPU; stopping before the download:\n{tail}")
    folder = base / "weights"
    fetch(weights, folder, a.max_download_minutes)

    results, clips = [], []

    def save():
        """Write the whole result again after every shot, so a job that is cut off keeps what it finished."""
        part = Path(f"{a.out}.part")
        with zipfile.ZipFile(part, "w", zipfile.ZIP_STORED) as z:
            for c in clips:
                z.write(c, c.name)
            z.writestr("results.json", json.dumps({"gpu": gpu, "minutes": (time.time() - START) / 60, "shots": results}, indent=1))
        os.replace(part, a.out)

    for s in m["shots"]:
        now, slowest = (time.time() - START) / 60, max((r.get("seconds", 0) for r in results), default=0) / 60
        if now > a.minutes or (a.finish_by and now + slowest > a.finish_by):
            say(f"{s['id']}: skipped, out of time")
            results.append({"id": s["id"], "ok": False, "why": "out of time"})
            save()
            continue
        clip = base / f"{s['id']}.mp4"
        cmd = ["uv", "run", "--no-sync", "python", "-m", "ltx_pipelines.ic_lora"]
        for role, flag in ROLES.items():
            cmd += [flag, str(folder / f"{role}.safetensors")] + (["1.0"] if role == "layout_lora" else [])
        cmd += ["--video-conditioning", str(job / s["layout"]), str(s.get("layout_strength", 1.0)), "--stage-2-ic-lora"]
        for path, at in [(s["frame"], -1), *s.get("keyframes", [])]:  # -1: a look still just before the shot, as the LoRA was trained
            cmd += ["--image", str(job / path), str(at), "1.0"]
        cmd += ["--width", str(m["width"]), "--height", str(m["height"]), "--num-frames", str(s["frames"]), "--frame-rate", "24",
                "--seed", str(s["seed"]), "--prompt", s["prompt"], "--output-path", str(clip)]
        # full precision needs roughly 44 GB for the transformer alone
        fp8 = ["--quantization", "fp8-cast"]
        tries = [[]] if vram > 60 else [fp8, [*fp8, "--offload", "cpu"]] if vram > 30 else [[*fp8, "--offload", "disk"]]
        # a small GPU comes with about 53 GB of RAM; keeping the transformer there may have ended a job, so stream it from disk
        for extra in tries:
            t = time.time()
            code, tail = run(cmd + extra, cwd=repo)
            if code == 0 or not ("out of memory" in tail.lower() or code in (-9, 137)):  # 137: killed for system memory
                break
            say(f"{s['id']}: out of memory with {extra}, trying the next setting")
        ok = code == 0 and clip.exists()
        results.append({"id": s["id"], "ok": ok, "seconds": round(time.time() - t), "settings": extra, "why": "" if ok else tail[-3000:]})
        say(f"{s['id']}: {'done' if ok else 'FAILED'} in {time.time() - t:.0f} s")
        if ok:
            clips.append(clip)
        else:
            print(tail[-3000:], flush=True)
        save()
    if not any(r["ok"] for r in results):
        sys.exit("no shot was rendered; results.json holds the errors")


if __name__ == "__main__":
    main()
