# MovieTime GPU Companion v2.10.16 — Release Notes

- **Fixed `Expected a 'cuda' device type for generator but found 'cpu'` + Hard No-CPU-Fallback CUDA Guard**:
  - Switched seed generators on CUDA pipelines (`LTX-Video-0.9.7-distilled`, `CogVideoX-5b-I2V`, `FLUX.1-dev`, `Z-Image-Turbo`) from `torch.Generator("cpu")` to `torch.Generator("cuda")` (with automatic fallback only if a legacy pipeline explicitly demands a CPU generator), eliminating the `LTXImageToVideoPipeline` post-denoise crash!
  - Added a strict **No-CPU-Fallback Guard** (`active_torch_device(require_gpu=True)`): on Windows machines with an NVIDIA GPU, Companion will NEVER silently fall back to CPU rendering, and logs the active CUDA GPU (`NVIDIA GeForce RTX 3090`) on every live denoising step!
- **Includes all `v2.10.11`–`v2.10.15` upgrades**:
  - Zero-disruption modular hot-reload + deferred core auto-restart while jobs/downloads run.
  - Native `unsloth/MiniMax-H3-GGUF` (`sd-cli` CUDA 12) Video + Native 32 kHz Stereo Audio engine.
  - Live Cinema Render Monitor (Companion UI + `studio.chroniclesofarda.com`) & Side-by-Side Showdown Compare & Score page (`/showdown`).
  - Tier 2 T5-XXL RAM offloading on 24 GB GPUs (eliminating the 34-min Windows WDDM Shared GPU Memory spillover!).
