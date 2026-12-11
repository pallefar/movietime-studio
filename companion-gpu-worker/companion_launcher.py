#!/usr/bin/env python3
"""
MovieTime GPU Companion v1.6.0 — Cross-Platform Bulletproof UI Launcher
Fixes every startup snag on macOS Apple Silicon & Windows RTX 3090:
  - Auto-selects a free port (prefers 8789, scans 8789..8820 — avoids Docker's port 8787!)
  - Waits for HTTP 200 OK before opening the browser (never hits ERR_CONNECTION_REFUSED!)
  - Logs full startup diagnostics to companion_startup.log
  - Fast-paths Apple Silicon Mac when native MLX engines (mflux / ltx-2-mlx) are installed (<10s!)
  - Installs full PyTorch CUDA 12.4 + Diffusers on Windows NVIDIA GPUs with live progress UI
  - Restart-aware loop (exit code 42) for seamless 1-click self-updates!
"""
import http.server
import json
import os
import platform
import shutil
import socket
import socketserver
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).parent.resolve()
VENV_DIR = ROOT / ".venv"
LOG_FILE = ROOT / "companion_startup.log"
IS_WIN = os.name == "nt"
IS_MAC = platform.system() == "Darwin"
IS_APPLE_SILICON = IS_MAC and platform.machine().lower() in ("arm64", "aarch64")
VENV_PY = VENV_DIR / ("Scripts/python.exe" if IS_WIN else "bin/python")
DEPS_MARKER = VENV_DIR / (".deps_installed_mac_v5" if IS_MAC else ".deps_installed_win_v5")

EXTRA_AI_PACKAGES = [
    "fastapi", "uvicorn", "pydantic", "pillow", "psutil", "numpy",
    "huggingface_hub", "hf-transfer", "safetensors", "diffusers", "transformers", "accelerate",
    "peft", "timm", "tiktoken", "sentencepiece", "protobuf", "einops", "ftfy", "scipy",
    "imageio[ffmpeg]", "imageio-ffmpeg", "static-ffmpeg", "av", "opencv-python-headless",
    "soundfile", "onnxruntime",
]

OPTIONAL_MODEL_PACKAGES = [
    ("kokoro_onnx", "kokoro-onnx"),
    ("faster_whisper", "faster-whisper"),
    ("librosa", "librosa"),
    ("pydub", "pydub"),
    ("vocos", "vocos"),
    ("f5_tts", "f5-tts"),
]


def ensure_ffmpeg_shim():
    """Ensure FFmpeg binary is available inside .venv/Scripts (Windows) or .venv/bin (macOS) so `ffmpeg` always works on PATH."""
    if not VENV_PY.exists():
        return
    exe_name = "ffmpeg.exe" if IS_WIN else "ffmpeg"
    target = VENV_PY.parent / exe_name
    if target.exists() or shutil.which("ffmpeg"):
        return
    try:
        code = (
            "import shutil, os, pathlib, sys; "
            "exe = ''; "
            "try:\n"
            "  import static_ffmpeg; static_ffmpeg.add_paths(); exe = shutil.which('ffmpeg') or ''\n"
            "except Exception: pass\n"
            "if not exe:\n"
            "  try:\n"
            "    import imageio_ffmpeg; exe = imageio_ffmpeg.get_ffmpeg_exe() or ''\n"
            "  except Exception: pass\n"
            "print(exe)"
        )
        ff = subprocess.check_output([str(VENV_PY), "-c", code], text=True, timeout=25).strip()
        if ff and Path(ff).exists():
            shutil.copy2(ff, target)
            if not IS_WIN:
                os.chmod(target, 0o755)
            log(f"Auto-configured bundled FFmpeg binary at {target}")
            return
    except Exception as e:
        log(f"[WARN] Bundled FFmpeg shim check note: {e}")
    # Fallback to system package manager only if bundled binary wasn't resolved
    if IS_WIN and shutil.which("winget"):
        try:
            log("Installing FFmpeg via winget (Gyan.FFmpeg)...")
            subprocess.call(["winget", "install", "-e", "--id", "Gyan.FFmpeg", "--accept-source-agreements", "--accept-package-agreements"], timeout=180)
        except Exception:
            pass
    elif IS_MAC and shutil.which("brew"):
        try:
            log("Installing FFmpeg via Homebrew...")
            subprocess.call(["brew", "install", "ffmpeg"], timeout=180)
        except Exception:
            pass


def ensure_missing_runtime_packages():
    """Fast self-healing check on every launch & update — installs FFmpeg + ALL missing model packages without touching CUDA PyTorch!"""
    if not VENV_PY.exists():
        return
    check_map = (
        {
            "fastapi": "fastapi", "uvicorn": "uvicorn", "PIL": "pillow", "psutil": "psutil",
            "huggingface_hub": "huggingface_hub", "hf_transfer": "hf-transfer", "numpy": "numpy",
            "tiktoken": "tiktoken", "sentencepiece": "sentencepiece", "google.protobuf": "protobuf",
            "imageio": "imageio[ffmpeg]", "imageio_ffmpeg": "imageio-ffmpeg", "static_ffmpeg": "static-ffmpeg",
            "av": "av", "soundfile": "soundfile", "scipy": "scipy", "onnxruntime": "onnxruntime",
        }
        if MAC_NATIVE_MLX
        else {
            "fastapi": "fastapi", "uvicorn": "uvicorn", "PIL": "pillow", "psutil": "psutil", "numpy": "numpy",
            "huggingface_hub": "huggingface_hub", "hf_transfer": "hf-transfer", "safetensors": "safetensors",
            "diffusers": "diffusers", "transformers": "transformers", "accelerate": "accelerate",
            "peft": "peft", "timm": "timm", "tiktoken": "tiktoken", "sentencepiece": "sentencepiece",
            "google.protobuf": "protobuf", "einops": "einops", "ftfy": "ftfy", "scipy": "scipy",
            "imageio": "imageio[ffmpeg]", "imageio_ffmpeg": "imageio-ffmpeg", "static_ffmpeg": "static-ffmpeg",
            "av": "av", "cv2": "opencv-python-headless", "soundfile": "soundfile", "onnxruntime": "onnxruntime",
        }
    )
    code = (
        "import importlib.util, json; "
        f"m = {json.dumps(check_map)}; "
        "print(json.dumps([pip for mod, pip in m.items() if importlib.util.find_spec(mod) is None]))"
    )
    try:
        out = subprocess.check_output([str(VENV_PY), "-c", code], text=True, timeout=25).strip()
        missing = json.loads(out) if out else []
        if missing:
            log(f"Installing missing core runtime & FFmpeg packages ({', '.join(missing)})...")
            try:
                run_streamed([str(VENV_PY), "-m", "pip", "install", *missing])
            except Exception as be:
                log(f"[WARN] Batch install had an issue ({be}) — installing remaining packages individually...")
                for p in missing:
                    try:
                        run_streamed([str(VENV_PY), "-m", "pip", "install", p])
                    except Exception as pe:
                        log(f"[WARN] Could not install {p}: {pe}")
            log("Core runtime packages check complete!")

        # Resiliently install supportive voice/audio model packages (Kokoro, Whisper, F5-TTS, Vocos)
        opt_specs = OPTIONAL_MODEL_PACKAGES[:2] if MAC_NATIVE_MLX else OPTIONAL_MODEL_PACKAGES
        opt_code = (
            "import importlib.util, json; "
            f"m = {json.dumps(dict(opt_specs))}; "
            "print(json.dumps([pip for mod, pip in m.items() if importlib.util.find_spec(mod) is None]))"
        )
        opt_out = subprocess.check_output([str(VENV_PY), "-c", opt_code], text=True, timeout=25).strip()
        opt_missing = json.loads(opt_out) if opt_out else []
        for p in opt_missing:
            try:
                log(f"Installing supportive model package: {p} ...")
                cmd = [str(VENV_PY), "-m", "pip", "install", "--upgrade-strategy", "only-if-needed", p] if (p == "f5-tts" and IS_WIN) else [str(VENV_PY), "-m", "pip", "install", p]
                run_streamed(cmd)
            except Exception as oe:
                log(f"[WARN] Optional model package {p} skipped: {oe}")

        ensure_ffmpeg_shim()
    except Exception as e:
        log(f"[WARN] Could not auto-verify runtime packages: {e}")


def find_open_port(preferred: int = 8789) -> int:
    for p in range(preferred, preferred + 40):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("0.0.0.0", p))
                return p
            except OSError:
                continue
    return preferred


PORT = find_open_port(int(os.environ.get("COMPANION_PORT", "8789")))

PLATFORM_LABEL = (
    "macOS Apple Silicon (Metal / MLX)"
    if IS_APPLE_SILICON
    else ("macOS Intel" if IS_MAC else "Windows / Linux NVIDIA CUDA")
)


def has_native_mac_mlx() -> bool:
    if not IS_APPLE_SILICON:
        return False
    workspace = ROOT.parent
    return (
        os.path.exists(str(Path.home() / ".local/bin/mflux-generate-z-image-turbo"))
        or os.path.exists(str(workspace / "local_engines/ltx-2-mlx/.venv/bin/ltx-2-mlx"))
        or bool(shutil.which("mflux-generate-z-image-turbo"))
    )


MAC_NATIVE_MLX = has_native_mac_mlx()

INSTALL_STATE = {
    "phase": "initializing",
    "platform": PLATFORM_LABEL,
    "port": PORT,
    "percent": 5,
    "steps": [
        {"id": "venv", "label": "Create isolated Python virtual environment (.venv)", "status": "pending"},
        {
            "id": "torch",
            "label": (
                "Detected native Apple Silicon MLX engines (fast setup!)"
                if MAC_NATIVE_MLX
                else (
                    "Install PyTorch for Apple Silicon Metal (MPS)"
                    if IS_MAC
                    else "Install PyTorch with NVIDIA CUDA 12.4 support (~2.5 GB)"
                )
            ),
            "status": "pending",
        },
        {"id": "deps", "label": "Install Companion UI server (FastAPI, Uvicorn, Pillow, psutil)", "status": "pending"},
        {"id": "launch", "label": f"Start {PLATFORM_LABEL} Worker on http://127.0.0.1:{PORT}", "status": "pending"},
    ],
    "logs": [],
    "error": None,
    "done": False,
}

SERVER_REF = {"httpd": None}


def log(msg: str):
    ts = time.strftime("%H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line, flush=True)
    try:
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass
    INSTALL_STATE["logs"].append(line)
    if len(INSTALL_STATE["logs"]) > 250:
        INSTALL_STATE["logs"] = INSTALL_STATE["logs"][-250:]


def set_step(step_id: str, status: str, percent: int):
    for s in INSTALL_STATE["steps"]:
        if s["id"] == step_id:
            s["status"] = status
    INSTALL_STATE["percent"] = percent


def open_browser_when_ready(url: str, check_path: str = "/install-status", timeout_sec: float = 25.0):
    def _wait():
        t0 = time.time()
        while time.time() - t0 < timeout_sec:
            try:
                with urllib.request.urlopen(f"{url}{check_path}", timeout=1.5) as resp:
                    if resp.status == 200:
                        webbrowser.open(url)
                        return
            except Exception:
                time.sleep(0.35)
    threading.Thread(target=_wait, daemon=True).start()


def run_streamed(cmd: list[str]):
    log(f"$ {' '.join(cmd)}")
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )
    assert proc.stdout is not None
    for line in proc.stdout:
        clean = line.rstrip()
        if clean:
            log(clean)
    code = proc.wait()
    if code != 0:
        raise RuntimeError(f"Command exited with code {code}: {' '.join(cmd[:4])}")


def installer_thread():
    try:
        # Step 1: venv
        set_step("venv", "running", 15)
        INSTALL_STATE["phase"] = "Creating Python virtual environment..."
        if not VENV_PY.exists():
            run_streamed([sys.executable, "-m", "venv", str(VENV_DIR)])
        else:
            log("Virtual environment already exists — reusing .venv")
        set_step("venv", "done", 30)

        if not DEPS_MARKER.exists():
            # Step 2: GPU Backend
            set_step("torch", "running", 40)
            run_streamed([str(VENV_PY), "-m", "pip", "install", "--upgrade", "pip"])
            if MAC_NATIVE_MLX:
                INSTALL_STATE["phase"] = "Native Apple Silicon MLX engines found — skipping heavy CUDA/Torch download!"
                log("Detected local mflux / ltx-2-mlx — fast-pathing Companion UI startup!")
                set_step("torch", "done", 70)
                set_step("deps", "running", 78)
                INSTALL_STATE["phase"] = "Installing Companion UI, FFmpeg & supportive model packages..."
                run_streamed([
                    str(VENV_PY), "-m", "pip", "install",
                    "fastapi", "uvicorn", "pydantic", "pillow", "psutil", "numpy", "huggingface_hub",
                    "hf-transfer", "tiktoken", "sentencepiece", "protobuf",
                    "imageio[ffmpeg]", "imageio-ffmpeg", "static-ffmpeg", "av", "soundfile", "scipy", "onnxruntime",
                ])
                ensure_ffmpeg_shim()
            elif IS_MAC:
                INSTALL_STATE["phase"] = "Installing PyTorch for Apple Silicon Metal (MPS)..."
                run_streamed([str(VENV_PY), "-m", "pip", "install", "torch", "torchvision"])
                set_step("torch", "done", 70)
                set_step("deps", "running", 78)
                INSTALL_STATE["phase"] = "Installing FastAPI, Diffusers, Transformers, tiktoken & video tools..."
                run_streamed([str(VENV_PY), "-m", "pip", "install", *EXTRA_AI_PACKAGES])
            else:
                # Only install PyTorch CUDA if torch is not already installed in .venv!
                has_torch = subprocess.call([str(VENV_PY), "-c", "import torch; assert torch.cuda.is_available()"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) == 0
                if not has_torch:
                    INSTALL_STATE["phase"] = "Downloading & installing PyTorch CUDA 12.4 (2–4 min on first run)..."
                    run_streamed([
                        str(VENV_PY), "-m", "pip", "install",
                        "torch", "torchvision",
                        "--index-url", "https://download.pytorch.org/whl/cu124",
                    ])
                else:
                    log("PyTorch CUDA already installed in .venv — reusing!")
                set_step("torch", "done", 70)
                set_step("deps", "running", 78)
                INSTALL_STATE["phase"] = "Installing Diffusers, Transformers, FFmpeg & all supportive model packages..."
                run_streamed([str(VENV_PY), "-m", "pip", "install", *EXTRA_AI_PACKAGES])
                ensure_ffmpeg_shim()

            DEPS_MARKER.write_text("ok", encoding="utf-8")
            set_step("deps", "done", 92)
        else:
            log("Base dependencies installed — verifying FFmpeg & any new model supportive packages...")
            set_step("torch", "done", 70)
            set_step("deps", "running", 82)
            ensure_missing_runtime_packages()
            set_step("deps", "done", 92)

        # Step 4: Hand off port to worker_rtx3090.py
        set_step("launch", "running", 98)
        INSTALL_STATE["phase"] = f"Starting MovieTime GPU Companion on http://127.0.0.1:{PORT}..."
        log(f"Setup complete! Handing off http://127.0.0.1:{PORT} to MovieTime GPU Companion...")
        INSTALL_STATE["done"] = True
        time.sleep(1.2)
        if SERVER_REF["httpd"] is not None:
            SERVER_REF["httpd"].shutdown()
    except Exception as e:
        INSTALL_STATE["error"] = str(e)
        INSTALL_STATE["phase"] = "Installation encountered an error"
        log(f"ERROR: {e}")


INSTALLER_HTML = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>MovieTime GPU Companion — Setup</title>
<style>
  body {{ font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; background:#F6F5F1; color:#161614; margin:0; padding:32px; }}
  .card {{ max-width:740px; margin:0 auto; background:#FFFFFF; border:1px solid #E5E2DA; border-radius:16px; padding:28px; box-shadow:0 8px 30px rgba(0,0,0,0.04); }}
  h1 {{ font-size:20px; margin:0 0 6px; }}
  .sub {{ font-size:13px; color:#6B6960; margin-bottom:20px; }}
  .bar-wrap {{ height:10px; background:#EDEAE2; border-radius:999px; overflow:hidden; margin-bottom:18px; }}
  .bar {{ height:100%; background:#C84B31; width:5%; transition:width 0.4s ease; }}
  .steps {{ display:flex; flex-direction:column; gap:10px; margin-bottom:20px; }}
  .step {{ display:flex; align-items:center; justify-content:space-between; padding:10px 14px; border-radius:10px; border:1px solid #E5E2DA; background:#FAF9F6; font-size:13px; }}
  .badge {{ font-size:11px; font-weight:700; padding:3px 9px; border-radius:999px; text-transform:uppercase; }}
  .pending {{ background:#ECE9E1; color:#6B6960; }}
  .running {{ background:#FDF2F0; color:#C84B31; }}
  .done {{ background:#DCFCE7; color:#15803D; }}
  .logs {{ background:#161614; color:#E7E5DF; font-family:ui-monospace,Consolas,monospace; font-size:11.5px; line-height:1.5; height:240px; overflow-y:auto; padding:14px; border-radius:10px; white-space:pre-wrap; }}
  .err {{ margin-top:14px; padding:12px; border-radius:10px; background:#FDF2F0; border:1px solid #E7B7AE; color:#9E2A1C; font-size:13px; display:none; }}
</style>
</head>
<body>
  <div class="card">
    <h1>MovieTime GPU Companion — Installing ({PLATFORM_LABEL})</h1>
    <div class="sub" id="phase">Preparing GPU worker on port {PORT}...</div>
    <div class="bar-wrap"><div class="bar" id="bar"></div></div>
    <div class="steps" id="steps"></div>
    <div class="logs" id="logs">Waiting for installer output...</div>
    <div class="err" id="err"></div>
  </div>
<script>
async function poll() {{
  try {{
    const r = await fetch('/install-status', {{ cache: 'no-store' }});
    if (!r.ok) {{
      setTimeout(() => location.reload(), 1200);
      return;
    }}
    const d = await r.json();
    document.getElementById('phase').textContent = d.phase;
    document.getElementById('bar').style.width = d.percent + '%';
    document.getElementById('steps').innerHTML = d.steps.map(s =>
      `<div class="step"><span>${{s.label}}</span><span class="badge ${{s.status}}">${{s.status}}</span></div>`
    ).join('');
    const box = document.getElementById('logs');
    box.textContent = d.logs.join('\\n') || 'Starting...';
    box.scrollTop = box.scrollHeight;
    if (d.error) {{
      const e = document.getElementById('err');
      e.style.display = 'block';
      e.textContent = d.error;
    }}
    if (d.done) {{
      document.getElementById('phase').textContent = 'Install complete! Opening live Companion dashboard...';
      setTimeout(() => location.reload(), 1800);
    }}
  }} catch {{
    setTimeout(() => location.reload(), 1200);
  }}
}}
poll();
setInterval(poll, 1000);
</script>
</body>
</html>
"""


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def do_GET(self):
        if self.path == "/install-status":
            body = json.dumps(INSTALL_STATE).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            body = INSTALLER_HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)


def launch_worker(open_ui: bool = True):
    """Launch worker in a crash-proof & update-aware loop so crashes or updates auto-restart and resume downloads!"""
    first = True
    crash_times: list[float] = []
    while True:
        if open_ui and first:
            open_browser_when_ready(f"http://127.0.0.1:{PORT}", "/health", timeout_sec=35.0)
            first = False
        cmd = [str(VENV_PY), str(ROOT / "worker_rtx3090.py"), "--port", str(PORT)]
        log(f"Launching worker on http://127.0.0.1:{PORT} ...")
        code = subprocess.call(cmd)
        if code == 42:
            log("[Launcher] Companion updated — restarting cleanly (active downloads will auto-resume)...")
            crash_times.clear()
            time.sleep(1.0)
            continue
        if code == 0:
            log("[Launcher] Worker stopped cleanly.")
            break
        # Unexpected crash (CUDA OOM, driver TDR, network crash, etc.) — auto-restart with crash-loop protection!
        now = time.time()
        crash_times = [t for t in crash_times if now - t < 60.0]
        crash_times.append(now)
        if len(crash_times) >= 5:
            log(f"[Launcher] Worker exited with code {code} 5 times within 60s — halting auto-restart. Check {LOG_FILE}")
            break
        wait_s = min(15.0, 2.5 * len(crash_times))
        log(f"[Launcher] Worker crashed with exit code {code} — auto-restarting in {wait_s:.1f}s (interrupted downloads will resume automatically)...")
        time.sleep(wait_s)


def find_running_companion_port(preferred: int = 8789) -> int | None:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for p in range(preferred, preferred + 15):
        try:
            with opener.open(f"http://127.0.0.1:{p}/health", timeout=0.6) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                    if data.get("ok") and data.get("workerName"):
                        return p
        except Exception:
            continue
    return None


def main():
    no_browser = "--no-browser" in sys.argv
    force_new = "--force-new" in sys.argv
    if not force_new:
        running_port = find_running_companion_port(int(os.environ.get("COMPANION_PORT", "8789")))
        if running_port:
            url = f"http://127.0.0.1:{running_port}"
            log(f"MovieTime GPU Companion is already running at {url} — opening Dashboard UI!")
            if not no_browser:
                webbrowser.open(url)
            return
    if DEPS_MARKER.exists() and VENV_PY.exists():
        ensure_missing_runtime_packages()
        launch_worker(open_ui=not no_browser)
        return

    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("0.0.0.0", PORT), Handler)
    SERVER_REF["httpd"] = httpd
    threading.Thread(target=installer_thread, daemon=True).start()
    if not no_browser:
        open_browser_when_ready(f"http://127.0.0.1:{PORT}", "/install-status", timeout_sec=15.0)
    log(f"Installer UI live at http://127.0.0.1:{PORT} ({PLATFORM_LABEL})")
    httpd.serve_forever()
    httpd.server_close()

    if INSTALL_STATE["done"] and VENV_PY.exists():
        launch_worker(open_ui=False)


if __name__ == "__main__":
    main()
