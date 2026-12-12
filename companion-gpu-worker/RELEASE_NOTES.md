# MovieTime GPU Companion v2.10.20 — Release Notes

- **Fixed Multi-Round Model-Swap RAM/VRAM Leak (`_release_pipeline`)**: Now strips all `accelerate` CPU-offload circular hooks (`maybe_free_model_hooks`, `remove_all_hooks`, `remove_hook_from_module`) and runs double `gc.collect()` + `torch.cuda.synchronize()` + `empty_cache()` whenever swapping between `FLUX.1-dev`, `Z-Image-Turbo`, `LTX-Video-0.9.7`, and `MiniMax-H3-GGUF` — preventing 64 GB Windows RAM exhaustion & crashes during long parallel runs!
- **Fixed Boot-Time `diffusers` Import Race (`_DIFFUSERS_IMPORT_LOCK`)**: Protected `get_image_pipeline()` and `get_video_pipeline()` with the global import lock so render jobs arriving immediately after restart never collide with Startup Preflight (`AutoPipelineForText2Image`).
- **Auto-Recovery on CUDA OOM/Alloc Errors**: Failed jobs automatically evict stale GPU pipelines and flush CUDA caches so the next job recovers cleanly without cascading 500s.
- **Excluded `CogVideoX-5b` from FP8 Layerwise Casting**: Keeps `CogVideoX` in clean BF16 (while preserving FP8 VRAM Turbo on `LTX-Video`, `FLUX.1-dev`, `Wan2`, and `Hunyuan`).
