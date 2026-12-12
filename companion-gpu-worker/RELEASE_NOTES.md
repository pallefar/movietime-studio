# MovieTime GPU Companion v2.10.22 — Release Notes

- **Always-In-Sync Auto-Sync Engine (`always_in_sync_loop`)**:
  - Companion now automatically detects local Studio PostgreSQL + locked canon `dlg_*.wav` audio on boot (and every 15 minutes) and uploads chunked Part V canon bundles (`migrations/part5_canon/manifest.json` + 45 MB chunks) directly to Cloud Studio R2 with zero manual terminal commands.
  - Added remote `sync_canon_to_cloud` command support over the Cloud Debug Bridge so Mac, Windows RTX 3090, and Cloud VM stay permanently synchronized whenever any machine wakes up.
- **Includes all v2.10.21 Anti-Morphing Fixes**: `LTXConditionPipeline` + `LTXVideoCondition`, official distilled timesteps `[1000, 993, 987, 981, 975, 909, 725, 0.03]`, `image_cond_noise_scale=0.0`, `decode_timestep=0.05`, `decode_noise_scale=0.025`, `guidance_rescale=0.7`, VAE tiling, and Cloud Relay video `modelOverride`.
