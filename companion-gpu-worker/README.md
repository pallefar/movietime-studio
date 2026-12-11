# MovieTime GPU Companion v1.4.0 (Windows RTX 3090 + macOS Apple Silicon)

Turn your **Windows NVIDIA RTX 3090 desktop** and your **MacBook Pro (Apple Silicon M1–M5 Max)** into dedicated zero-cost GPU render nodes for MovieTime Studio — locally over LAN today, or connected to your online Cloudflare Studio (`studio.chroniclesofarda.com`) from anywhere!

## Quick Start

### Windows (NVIDIA RTX 3090 / CUDA)
1. Double-click **`start_companion.bat`**
2. Browser opens automatically at `http://localhost:8787` showing live setup progress, RTX 3090 VRAM/temp telemetry, and MovieTime Studio connection.
3. Click **Analyze & Optimize PC** to auto-pick your fastest NVMe drive and 3-tier VRAM/RAM/SSD offload settings.

### macOS (Apple Silicon M1–M5 Max / Metal & MLX)
1. Double-click **`start_mac.command`** (first time: right-click → **Open** if macOS Gatekeeper asks, or run `./start_mac.command` in Terminal).
2. Automatically detects Apple Silicon Unified Memory, Metal (MPS), and native MLX engines (`mflux-generate-z-image-turbo`, `ltx-2-mlx`) without installing CUDA.
3. Opens live Companion Dashboard at `http://localhost:8787`.

## 1-Click Direct Updates (No Re-Downloading Releases!)
Whenever MovieTime Studio & Companion get upgraded, update in **one click**:
- **Inside the Web UI (`http://localhost:8787`):** Click **Check & Update** — updates safely and restarts the Companion automatically while preserving your `companion_config.json`, `.venv`, and downloaded models!
- **Windows Double-Click:** Run **`update_windows.bat`**
- **macOS Double-Click:** Run **`update_mac.command`**
- **CLI:** `python3 update_companion.py --apply`

**How Auto-Update Works (Even With a Private Repo):**
1. If running inside a `git` clone → runs `git pull --ff-only origin main`.
2. If running standalone from a ZIP → syncs files directly from your connected MovieTime Studio (`/api/workers/companion-bundle`) with **zero GitHub token required**.
3. Fallback → GitHub Releases API (via `gh` CLI or optional `github_token` in `companion_config.json`).

## Ready for Online Cloud Studio (`studio.chroniclesofarda.com`)
Enter either a LAN URL (`http://192.168.x.x:3100`) OR an HTTPS Cloud Studio URL (`https://studio.chroniclesofarda.com`) + optional Worker Token in the dashboard — no router port forwarding needed!
