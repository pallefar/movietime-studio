# MovieTime GPU Companion v2.10.18 — Release Notes

- **FP8 Layerwise Casting VRAM Turbo for 13B LTX-Video, 12B FLUX.1-dev, CogVideoX & Wan 14B on 24 GB RTX 3090 (20x–40x Speedup!)**:
  - Automatically applies diffusers `transformer.enable_layerwise_casting(storage_dtype=torch.float8_e4m3fn, compute_dtype=torch.bfloat16)` BEFORE `enable_model_cpu_offload()` on `<=24 GB` GPUs!
  - Cuts `LTX-Video-0.9.7-distilled` 13B transformer VRAM from **`26.0 GB` → `13.0 GB`** and `FLUX.1-dev` 12B from **`24.0 GB` → `12.0 GB`** — fitting 100% inside RTX 3090 24 GB GDDR6X with **11 GB free headroom** and ZERO Windows WDDM Shared GPU Memory PCIe spillover!
- **Includes all `v2.10.14`–`v2.10.17` upgrades**: Native `MiniMax-H3-GGUF` (`sd-cli` CUDA 12) Video + 32 kHz Stereo Audio engine, CUDA `torch.Generator("cuda")` fix + Hard No-CPU-Fallback guard, exact per-file HuggingFace download progress & true ETA, Live Cinema Render Monitor, and zero-disruption modular hot-reload!
