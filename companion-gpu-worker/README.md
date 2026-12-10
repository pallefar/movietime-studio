# MovieTime GPU Companion (Windows RTX 3090)

Turn your Windows RTX 3090 desktop into an auto-discovered LAN render node for **MovieTime Studio** running on your Mac.

## Zero-Config Setup (2 Steps on Windows)
1. Copy this `companion-gpu-worker` folder onto your Windows PC (e.g. `C:\MovieTime-Companion\`).
2. Double-click **`start_companion.bat`**.

That's it!
- **Instant Live UI (`http://localhost:8787`)**: Opens immediately and streams step-by-step installation progress (Python `.venv` → PyTorch CUDA 12.4 → FastAPI & Diffusers → Launch).
- **Automatic Two-Way LAN Discovery**: As soon as the worker starts, it automatically scans your local Wi-Fi/Ethernet network for **MovieTime Studio** on port `3100`, pairs itself, and lights up green in both apps — zero IP typing needed!
- You can also click **Scan LAN** inside MovieTime Studio's top-bar **GPU Render Nodes** menu (or **Scan Network** inside the Companion UI) at any time.
