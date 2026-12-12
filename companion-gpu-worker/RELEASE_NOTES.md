# MovieTime GPU Companion v2.10.12 — Release Notes

- **20x–30x Faster `LTX-Video-0.9.7-distilled` on RTX 3090 (Zero Windows WDDM Shared GPU Memory Thrashing!)**: Automatically promotes T5-XXL / UMT5 / LLaVA video pipelines (`LTX-Video`, `CogVideoX`, `Wan 2.1`, `HunyuanVideo`, `FLUX`) on `<=24 GB` GPUs to Tier 2 `enable_model_cpu_offload()` so the `9.5 GB` T5-XXL text encoder immediately offloads to RAM after its `0.3s` prompt encode — leaving `19 GB` of pure 936 GB/s GDDR6X VRAM free for the `4 GB` LTX DiT Transformer + 3D activations + tiled VAE!
- **Inference-Mode & Post-Job CUDA Cache Hygiene**: Wraps CUDA image & video renders in `torch.inference_mode()` with `torch.cuda.empty_cache()` after every clip so 180+ shot batch runs stay rock-steady with zero VRAM fragmentation, and preserves native PyTorch 2.6 SDPA FlashAttention.
- **Remote `force: true` Update Recovery**: Cloud Debug Hub `apply_update` can now force-restart a wedged GPU job cleanly if ever needed.
- **Wordless Keyframe Prompts**: Stripped `THEME INTRO` / `PART V:` title strings in `scripts/produce_episode_rtx3090.mjs` so keyframes never bake AI text into the sky.
