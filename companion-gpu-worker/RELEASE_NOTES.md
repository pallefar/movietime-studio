# MovieTime GPU Companion — Release Notes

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
