# MovieTime GPU Companion — Release Notes

## v2.10.42 — Cloud-Verified Auto Storage Cleanup Across All Nodes
- **Cloud-Verified Local Storage Cleanup (`cloud_storage_cleanup.py` + `scripts/cleanup_cloud_synced_local.py`):** Verifies deliverables byte-for-byte on Cloud Studio R2 (direct `HEAD` or chunked `.chunks.json` + first/last chunk verification) before cleaning local completed masters, intermediates, Vivix pilot renders, and Ep <= 6 shot caches — while strictly protecting active episodes (`Ep >= 7`), `characters/`, and unverified `audio/`.
- **Bounded Rolling `generated_outputs/` Archive & Auto-Prune:** Automatically bounds `companion-gpu-worker/generated_outputs/` to the latest 16 previews (`<= 250 MB`), runs cloud-verified cleanup automatically after cloud sync on boot + every 6h (or whenever SSD free < 80 GB), adds 1-click **Clean Cloud-Backed Files** in Companion UI (`POST /storage/cleanup-cloud-synced`), and supports remote fleet cleanup via `cleanup_cloud_synced` / `sync_studio_to_cloud(cleanup=true)`.

## v2.10.41 — Parts VII–IX Always-In-Sync Canon Transfer & Universal RTX Batch Pipeline
- **Parts VII, VIII & IX Canon Auto-Sync (`worker_rtx3090.py`):** Extends Always-In-Sync `_sync_local_part5_canon_to_cloud_r2()` and the `sync_canon_to_cloud` debug command (`params.episodes`) to upload Parts VII, VIII, and IX Postgres scenes/shots + locked canon `dlg_*.wav` audio to Cloud Studio R2 (`migrations/part7_canon`, `part8_canon`, `part9_canon`) so the Windows RTX 3090 can render the final trilogy immediately.
- **Universal Episode Transfer & RTX Cloud Feeder:** Adds `scripts/transfer_episode_via_cloud.py` (`--episode 5..9` / `--all-remaining --pull|--push`) and `scripts/cloud_batch_episode.mjs` (`--episodes 7,8,9 --backend nvidia_cuda --watch`) with v2.10.40 zero-text keyframe prompts, wordless pure-motion LTX I2V prompts, persistent beat caching, and 400ms inter-speaker 1080p24 muxing.

## v2.10.40 — Dynamic Available-RAM Swap Guard & 540s Warm MLX Watchdog
- **Dynamic Available-RAM Swap Guard (`_get_available_ram_gb`):** Automatically switches Apple MLX `ltx-2.3` to memory-safe streaming (`--low-ram` / `low_ram_streaming=True`) whenever free + reclaimable host RAM drops below `18 GB` (preventing macOS swap thrashing alongside desktop apps) and switches back to fast resident mode whenever `>= 18 GB` is free.
- **540s Warm MLX Watchdog + Long-Render `curl` Path:** Raises `_MlxWarmManager` deadline from `300s → 540s` for heavy Start→End dual-frame conditioning and bypasses Node `undici`'s hardcoded 300s `headersTimeout` on video requests via `curl --noproxy "*"` in `rtx3090_client.mjs`.

## v2.10.39 — Warm MLX Watchdog Timeout & Periodic Metal Recycle
- **Warm MLX 300s Deadline Watchdog & 25-Beat Recycle (`worker_rtx3090.py`):** Adds a non-blocking `select()` timeout around `mlx_warm_worker.py` reads so stalled Metal calls self-recover instead of hanging `RENDER_LOCK`, plus clean worker recycles every 25 beats to prevent long-run Metal buffer fragmentation.
- **Resilient Producer Backoff (`rtx3090_client.mjs`):** Retries `HTTP 429` (`Worker is currently busy`) / `HTTP 503` cleanly with 10s waits and handles transient 500s without aborting overnight episode runs.

## v2.10.38 — Warm MLX Image Daemon, Start→End Frame Continuity & Off-Lock CUDA Throughput
- **Persistent Warm Apple Silicon Image Worker (`mflux_warm_worker.py` + `/render/images-batch`):** Eliminates cold `mflux` Python/safetensors reloads between keyframes (`~11s → ~4s`/plate) with automatic CLI fallback, and keeps warm LTX + `mflux` co-resident on 48 GB+ Macs.
- **Start→End Frame Conditioning (`endKeyframeBase64`):** Both `mlx_warm_worker.py` (dual `ImageConditioningInput.guide`) and CUDA `LTXConditionPipeline` support smooth start-to-end keyframe guidance across multi-beat shots to eliminate mid-shot jump cuts and character drift.
- **CUDA Allocator Retention & Async Archive I/O (`_ARCHIVE_IO_POOL`):** Removes redundant per-beat `torch.cuda.empty_cache()` stalls between warm beats and offloads disk output writes onto background threads so `RENDER_LOCK` releases immediately.
- **Upgraded Temporal & Vision QA Gates:** Detects flash/strobe frame spikes, end-frame Laplacian blur collapse, and center-band text artifacts automatically before saving.

## v2.10.37 — Warm Apple MLX Engine & Async CPU Per-Scene Video Assembly
- **Persistent Warm Apple Silicon MLX Worker (`mlx_warm_worker.py`):** Eliminates cold Python startup and model weight reload overhead between video segments, skips redundant audio generation (`--no-audio`), and automatically disables `--low-ram` disk streaming on 32 GB+ Macs while keeping `low_memory=True` below 48 GB for macOS Jetsam safety.
- **Async CPU Per-Scene Video Assembly (`/scenes/assemble`, Mac + Windows RTX 3090):** Background CPU `ThreadPoolExecutor` + FFmpeg concat builds complete `ep{N}_scene_{XX}.mp4` scene masters asynchronously as each scene finishes with zero GPU/VRAM stall.

## v2.10.35 — Apple Silicon MLX Non-Clobber Temp Dir Fix
- **Fixed 0-Byte MLX Outputs on macOS (`/render/image` & `/render/video`):** Replaced `tempfile.NamedTemporaryFile` (which pre-created empty 0-byte files and caused `mflux-generate-z-image-turbo` / `ltx-2-mlx` to write `_1` copies or leave the target path empty) with isolated `tempfile.mkdtemp()` directories and non-existent target filenames, added size validation (`> 10 KB`) plus `node_modules/ffmpeg-static/ffmpeg` fallback for audio stripping.

## v2.10.26 — Auto-Start Local MovieTime Studio & Continuous Cloud Sync
- **Auto-Start Local Studio (`:3100` + Embedded `/studio`):** Companion automatically ensures Local MovieTime Studio (`http://127.0.0.1:3100`) is running on every host with the Next.js repo installed (both Windows and macOS), and keeps Embedded Studio (`http://127.0.0.1:8789/studio`) live on lightweight GPU nodes — synced 100% to `https://studio.chroniclesofarda.com`.
- **Continuous Studio-to-Cloud Sync:** `always_in_sync_loop()` now runs both `scripts/sync_studio_to_cloud.py` (metadata + R2 media) and multi-episode Canon + YouTube OAuth sync (`Part V` + `Part VI`) on boot and every 15 minutes, plus remote `start_local_studio` and `sync_studio_to_cloud` fleet commands.

## v2.10.25 — Parallel Saga (RTX=Part V, Mac=Part VI), Windows Publishing & Character Evolution
- **Parallel Saga Episode Coordination (`RTX = Part V`, `Mac = Part VI`):** Added 1-click **Parallel Saga** preset and `episode_runner` role across Cloud Studio, Local Studio (`/fleet`), and Companion (`/studio`). Apple Silicon Mac runs Part VI natively using already-cached MLX (`Z-Image-Turbo` + `dgrauet/ltx-2.3-mlx-q4`) while heavy CUDA weights (`FLUX.1-dev`, `MiniMax-H3`, `LTX-Video-CUDA`) remain strictly blocked from Mac.
- **Cross-OS Windows RTX 3090 YouTube Uploads & Profile Sync:** Bundled cross-OS `cloud_youtube_publish.py` (with pure-stdlib OAuth2 + resumable upload fallback and Mandatory Pre-Upload QA Gate) and wired automatic `youtube_oauth` credential sync in `always_in_sync_loop()` so Windows RTX 3090 can upload YouTube videos and sync social profiles directly via Antigravity / Cloud Studio.
- **Multi-Episode Always-In-Sync (`Part V` + `Part VI`):** Automatically mirrors both Part V (`part5_canon`) and Part VI (`part6_canon`) PostgreSQL rows and locked canon audio/keyframes to Cloud Studio R2.
- **Automated Episode Character Evolution Pipeline:** Added `character_evolution` job support and `scripts/ensure_episode_characters.py` so both computers automatically generate new or visually evolved character portraits into versioned `part{N}_evolution` collections (never overwriting locked `series_canon` originals).

## v2.10.24 — Visual Multi-Computer Fleet Assignment Wizard
- **Synced Visual Workload Assignment Wizard (`/studio` + `/fleet/routing`):** Visually assign which computer (Windows RTX 3090 vs. Apple M5 Max vs. Auto Dual-GPU) runs each workload (Explainers, Part V Keyframes, Part V LTX Video, Character Portraits, Canon Sync) with 1-click presets (*Dual-GPU Turbo Split*, *Explainers Sprint*, *Part V Blitz*, *RTX 3090 Solo*), synced in real time with Cloud Studio D1 and Local MovieTime Studio (`/fleet`).

## v2.10.23 — Fleet Coordinator, Embedded Local Studio & Anti-Sleep Engine
- **OS Sleep Guard (`PowerWakeGuard`):** Prevents Windows (`SetThreadExecutionState`) and macOS (`caffeinate -i -s`) idle sleep while GPU jobs are active so overnight queues never stall. Includes `install_windows_always_on.bat` for Windows Task Scheduler + AC sleep disable + crash-recovery watchdog.
- **Multi-Companion Fleet Coordination (`fleet_coordinator.py` + `/fleet/*`):** Live peer discovery across Mac M5 Max & Windows RTX 3090 with automatic Dual-GPU role split (`image_specialist` on Mac for `Z-Image-Turbo` keyframes, `video_specialist` on RTX 3090 for `MiniMax-H3` & `LTX-Video`), hard Mac heavy-model safety guard, and 1-click cross-node remote commands (`apply_update`, `sync_canon_to_cloud`, `set_role`, `reclaim_stale`, `reprioritize`).
- **Embedded Local MovieTime Studio Console (`/studio`):** Built-in zero-split-brain Studio & Fleet Command Center inside every Companion app (reads local Postgres/files when present with instant Cloud Studio D1/R2 fallback, 1-click job dispatch, QA filmstrip viewer, and Local `:3100` Start/Stop host control).
- **Temporal Anti-Morphing Video QA Gate:** Automatically measures inter-frame motion energy (`YAVG` delta) & black-frame luma after every video render and performs 1 automatic retry with shifted seed if a clip is frozen or morphing.
- **Resilient Cloud HTTP + VRAM Hygiene:** Exponential backoff retries on Cloud Studio R2 uploads/downloads & completions, pre/post-render VRAM cleanup + CUDA OOM auto-recovery retry, and suppression of false remote LAN Local Studio error banners when Cloud Relay is healthy.

## v2.10.22 — Always-In-Sync Auto-Uploader
- Added `always_in_sync_loop()` to automatically mirror local Part V PostgreSQL rows + locked canon `dlg_*.wav` audio to Cloud Studio R2 on boot and every 15 minutes.

## v2.10.21 — LTX-Video Anti-Morphing Fix
- Switched LTX-Video I2V to `LTXConditionPipeline` + `LTXVideoCondition(frame_index=0)`, official distilled timesteps, `image_cond_noise_scale=0.0`, and `4.0s` segment coherence cap.
