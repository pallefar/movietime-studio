# MovieTime GPU Companion v2.10.19 — Release Notes

- **Fixed `MiniMax-H3-GGUF` Cache Helper (`get_hf_repo_cache_dir`)**: Fixed the `NameError` in `_find_minimax_h3_gguf_files` so `unsloth/MiniMax-H3-GGUF` resolves its 4 Q4_K GGUF/VAE weights cleanly and renders Video + Native 32 kHz Stereo Audio via `stable-diffusion.cpp` CUDA 12 on RTX 3090!
- **Includes all `v2.10.18` upgrades**: FP8 layerwise casting VRAM Turbo (`LTX-Video-0.9.7-distilled` 13B at `33s/clip`, `FLUX.1-dev` 12B at `46s/image`, `CogVideoX-5b-I2V` at `191s/clip`), Live Cinema Render Monitor, zero-disruption modular hot-reload, and Side-by-Side Showdown Lab (`/showdown`).
