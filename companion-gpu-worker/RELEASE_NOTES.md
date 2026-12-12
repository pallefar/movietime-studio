# MovieTime GPU Companion v2.10.17 — Release Notes

- **Accurate Per-File Download Progress, Real Filenames & True ETA (Fixed `99.5% / ETA 0s` Double-Count Bug!)**:
  - Deduplicates `blobs/*.incomplete` against finalized files and stale orphaned `.incomplete` twins from earlier paused attempts so multi-file downloads (like `MiniMax-H3-GGUF`'s 5 files) NEVER double-count bytes or falsely stick at `99.5%` / `ETA 0s` while File 5/5 is still downloading!
  - Maps HuggingFace blob hashes via `?blobs=true` into human-readable per-file progress right in the Download Bar (`File 5/5: qwen3vl_32b_minimax_h3-Q4_K_M.gguf (2.4 / 16.97 GB)`) with accurate remaining GB & ETA.
- **Includes all `v2.10.11`–`v2.10.16` upgrades**:
  - CUDA `torch.Generator("cuda")` fix + Hard No-CPU-Fallback NVIDIA GPU guard.
  - Zero-disruption modular hot-reload + deferred core auto-restart while jobs/downloads run.
  - Native `unsloth/MiniMax-H3-GGUF` (`sd-cli` CUDA 12) Video + Native 32 kHz Stereo Audio engine.
  - Live Cinema Render Monitor (Companion UI + `studio.chroniclesofarda.com`) & Side-by-Side Showdown Compare & Score lab (`/showdown`).
  - Tier 2 T5-XXL RAM offloading on 24 GB GPUs (zero Windows WDDM VRAM spillover!).
