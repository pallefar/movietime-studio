#!/usr/bin/env python3
"""
MovieTime GPU Companion — Cross-Platform Zero-Dependency UI Launcher
Supports BOTH:
  - Windows NVIDIA RTX 3090 / CUDA (installs PyTorch CUDA 12.4 + Diffusers)
  - macOS Apple Silicon M1–M5 Max (installs PyTorch MPS + MLX-compatible tooling)

Opens the Companion UI immediately on http://localhost:8787 using ONLY Python's
standard library, streams live installation progress, and hands port 8787 over
to worker_rtx3090.py.
"""
import http.server
import json
import os
import platform
import socketserver
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

ROOT = Path(__file__).parent.resolve()
VENV_DIR = ROOT / ".venv"
IS_WIN = os.name == "nt"
IS_MAC = platform.system() == "Darwin"
IS_APPLE_SILICON = IS_MAC and platform.machine().lower() in ("arm64", "aarch64")
VENV_PY = VENV_DIR / ("Scripts/python.exe" if IS_WIN else "bin/python")
DEPS_MARKER = VENV_DIR / (".deps_installed_mac_v2" if IS_MAC else ".deps_installed_v1")
PORT = int(os.environ.get("COMPANION_PORT", "8787"))

PLATFORM_LABEL = (
    "macOS Apple Silicon (Metal / MLX)"
    if IS_APPLE_SILICON
    else ("macOS Intel" if IS_MAC else "Windows / Linux NVIDIA CUDA")
)

INSTALL_STATE = {
    "phase": "initializing",
    "platform": PLATFORM_LABEL,
    "percent": 5,
    "steps": [
        {"id": "venv", "label": "Create isolated Python virtual environment (.venv)", "status": "pending"},
        {
            "id": "torch",
            "label": (
                "Install PyTorch for Apple Silicon Metal (MPS)"
                if IS_MAC
                else "Install PyTorch with NVIDIA CUDA 12.4 support (~2.5 GB)"
            ),
            "status": "pending",
        },
        {"id": "deps", "label": "Install FastAPI, Diffusers, Transformers & FFmpeg bridge", "status": "pending"},
        {"id": "launch", "label": f"Start {PLATFORM_LABEL} Worker & connect to MovieTime Studio", "status": "pending"},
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
    INSTALL_STATE["logs"].append(line)
    if len(INSTALL_STATE["logs"]) > 250:
        INSTALL_STATE["logs"] = INSTALL_STATE["logs"][-250:]


def set_step(step_id: str, status: str, percent: int):
    for s in INSTALL_STATE["steps"]:
        if s["id"] == step_id:
            s["status"] = status
    INSTALL_STATE["percent"] = percent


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
        set_step("venv", "running", 12)
        INSTALL_STATE["phase"] = "Creating Python virtual environment..."
        if not VENV_PY.exists():
            run_streamed([sys.executable, "-m", "venv", str(VENV_DIR)])
        else:
            log("Virtual environment already exists — reusing .venv")
        set_step("venv", "done", 25)

        if not DEPS_MARKER.exists():
            # Step 2: PyTorch (MPS on Mac, CUDA 12.4 on Windows/Linux)
            set_step("torch", "running", 35)
            run_streamed([str(VENV_PY), "-m", "pip", "install", "--upgrade", "pip"])
            if IS_MAC:
                INSTALL_STATE["phase"] = "Installing PyTorch with Apple Silicon Metal (MPS) support..."
                run_streamed([str(VENV_PY), "-m", "pip", "install", "torch", "torchvision"])
            else:
                INSTALL_STATE["phase"] = "Downloading & installing PyTorch CUDA 12.4 (2–4 min on first run)..."
                run_streamed([
                    str(VENV_PY), "-m", "pip", "install",
                    "torch", "torchvision",
                    "--index-url", "https://download.pytorch.org/whl/cu124",
                ])
            set_step("torch", "done", 70)

            # Step 3: Diffusers & FastAPI
            set_step("deps", "running", 78)
            INSTALL_STATE["phase"] = "Installing FastAPI, Diffusers, Transformers & video tools..."
            pkgs = [
                "fastapi", "uvicorn", "pydantic", "pillow", "psutil",
                "diffusers", "transformers", "accelerate", "sentencepiece",
                "huggingface_hub", "imageio[ffmpeg]",
            ]
            run_streamed([str(VENV_PY), "-m", "pip", "install", *pkgs])
            DEPS_MARKER.write_text("ok", encoding="utf-8")
            set_step("deps", "done", 92)
        else:
            log("Dependencies already installed — skipping pip.")
            set_step("torch", "done", 70)
            set_step("deps", "done", 92)

        # Step 4: Hand off port 8787 to worker_rtx3090.py
        set_step("launch", "running", 98)
        INSTALL_STATE["phase"] = "Starting MovieTime GPU Companion Worker..."
        log(f"Setup complete! Handing off http://localhost:{PORT} to MovieTime GPU Companion...")
        INSTALL_STATE["done"] = True
        time.sleep(1.5)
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
    <div class="sub" id="phase">Preparing GPU worker...</div>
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
      document.getElementById('phase').textContent = 'Install complete! Launching live GPU Companion dashboard...';
      setTimeout(() => location.reload(), 2000);
    }}
  }} catch {{
    setTimeout(() => location.reload(), 1500);
  }}
}}
poll();
setInterval(poll, 1200);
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


def launch_worker():
    """Launch worker in a restart-aware loop so 1-click self-updates restart seamlessly."""
    while True:
        cmd = [str(VENV_PY), str(ROOT / "worker_rtx3090.py"), "--port", str(PORT)]
        code = subprocess.call(cmd)
        # Exit code 42 signals intentional self-update restart!
        if code == 42:
            print("[Launcher] Companion updated — restarting cleanly...", flush=True)
            time.sleep(1.0)
            continue
        break


def main():
    if DEPS_MARKER.exists() and VENV_PY.exists():
        webbrowser.open(f"http://localhost:{PORT}")
        launch_worker()
        return

    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("0.0.0.0", PORT), Handler)
    SERVER_REF["httpd"] = httpd
    threading.Thread(target=installer_thread, daemon=True).start()
    webbrowser.open(f"http://localhost:{PORT}")
    print(f"Installer UI live at http://localhost:{PORT} ({PLATFORM_LABEL})", flush=True)
    httpd.serve_forever()
    httpd.server_close()

    if INSTALL_STATE["done"] and VENV_PY.exists():
        launch_worker()


if __name__ == "__main__":
    main()
