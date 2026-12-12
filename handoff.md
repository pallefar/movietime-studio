# MovieTime Studio & Chronicles of Arda — Cross-Machine Continuity Handoff

> **Repository:** **`pallefar/movietime-studio`** (`https://github.com/pallefar/movietime-studio`, branch `main`)
> **For any new AI chat on another computer (Windows RTX 3090 PC or another Mac):**
> Run `git pull origin main`, read this `handoff.md`, and check `docs/blueprints/` for full strategic context. Everything below reflects the live verified state as of **2026-12-12 (16:02 CET)** — **Mac orchestrator is STOPPED so the Windows RTX 3090 (`v2.10.20`) is 100% free and dedicated to the Windows PC!**

---

## 1. Non-Negotiable Rules & Locked Decisions

1. **ALL Image & Video Generation Runs Exclusively on the Windows RTX 3090 (`24 GB` VRAM):**
   - **Never** download heavy image/video model weights onto the Mac laptop (Mac disk stays clean — only lightweight orchestration, Kokoro TTS, and FFmpeg assembly if needed).
   - **RTX 3090 GPU Companion (`v2.10.21` — VERIFIED LIVE on Windows RTX 3090 + Mac! Fixes LTX-0.9.7 distilled character morphing/vanishing via `LTXConditionPipeline` + official distilled `timesteps` + `image_cond_noise_scale=0.0` + `decode_timestep=0.05` + `20.4 / 63.1 GB` steady RAM!):**
     - From another machine on LAN: `http://192.168.1.206:8789`
     - Directly on the Windows RTX 3090 PC: `http://127.0.0.1:8789` (pass `--worker http://127.0.0.1:8789` or set `COMPANION_URL=http://127.0.0.1:8789`)
     - From ANY cloud machine via HTTPS Cloud Relay: `--worker cloud` (with `WORKER_API_TOKEN`)
   - **Verified Ready Models on RTX 3090 (`6/17` installed on ~`492 GB` free SSD):**
     - `black-forest-labs/FLUX.1-dev` (12B FP8 — **`33.8–36.2s` warm** per `1280×720` plate)
     - `unsloth/MiniMax-H3-GGUF` (`Q4_K` Video + Native 32 kHz Stereo Audio via CUDA 12 `sd-cli.exe` — **`154.8s` warm** per `4.5s` `832×480` clip)
     - `Tongyi-MAI/Z-Image-Turbo` (**`5.1–5.3s` warm** per `1024×576` keyframe)
     - `Lightricks/LTX-Video-0.9.7-distilled` (13B FP8 — **`31.2–33.2s` warm** per `4.5–5.0s` `768×512` clip)
     - `THUDM/CogVideoX-5b-I2V` & `THUDM/CogVideoX-5b` *(now cleanly excluded from FP8 casting in `v2.10.20` so it stays clean BF16)*
2. **Animated Book Series Canon Rule (*The Silmarillion Illustrated*, Parts 1–9):**
   - **Strictly preserve the locked canon narrator/character voices** (`dlg_*.wav` untouched!).
   - Keep the fast `Z-Image-Turbo` + `LTX-Video-0.9.7-distilled` pipeline for series episodes.
   - Keep book series characters isolated to the series (new explainer/avatar characters live separately).
3. **All Non-Book Videos (Explainers, Lore Deep-Dives, Viral Shorts, Trailers):**
   - **Images:** `black-forest-labs/FLUX.1-dev` (`1280×720`, wordless pure photography/concept painting)
   - **Video:** `unsloth/MiniMax-H3-GGUF` (`Q4_K` on RTX 3090 — crowned winner of the 3-model Showdown!)
   - **MANDATORY Dual-Track Auto-Ducked Audio Mastering** (implemented in `src/lib/ffmpeg.ts` `mixNarrationOverNativeVideo()` AND `scripts/produce_h3_explainers.mjs`):
     - **Stream `0:a:0` (Default Broadcast Master):** Track 1 Narration (`-15 LUFS`) driving an **`8:1` sidechain compressor** (`threshold=0.015`, `attack=15ms`, `release=350ms`) over Track 2 H3 SFX + `-5 dB` speech-pocket EQ carve at `2.2 kHz` + `alimiter=limit=0.92` — guarantees H3 SFX NEVER drown out narration.
     - **Stream `0:a:1` + standalone `track1_narration.wav`:** Isolated **Track 1 — Clean Narration Only** (`-15 LUFS`).
     - **Stream `0:a:2` + standalone `track2_h3_sfx.wav`:** Isolated **Track 2 — Capped H3 SFX & Ambience Only** (`-31 LUFS`, `alimiter=limit=0.18`).
4. **Mandatory Pre-Upload QA Gate:**
   - **Never publish any video or Short publicly without review!**
   - Always run `scripts/video_preupload_qa_gate.py --check <mp4>` (verifies video/audio streams, volume levels, black frames, and builds 5-frame visual filmstrips), present for human approval, and only publish after explicit sign-off.
5. **Public Repo Security Rule (`https://github.com/pallefar/movietime-studio` is PUBLIC):**
   - **NEVER commit** `companion_config.json`, `companion_secrets.json`, `youtube_token.json`, `client_secret*.json`, `.env*`, `.dev.vars`, or any API keys/passwords.

---

## 2. Live Infrastructure & Companion Version

| Service | Live URL / Identifier | Location in This Repo |
|---|---|---|
| **GitHub Monorepo** | `https://github.com/pallefar/movietime-studio` (`main`) | Root |
| **Production Website** | `https://chroniclesofarda.com` (CF Worker `chronicles-of-arda`, D1 `chronicles-of-arda-db`) | `chronicles-of-arda-web/` |
| **Cloud Studio** | `https://studio.chroniclesofarda.com` (CF Worker `movietime-studio-cloud`, D1 `movietime-studio-db`, R2 `movietime-studio-media`) | `studio-cloud/` |
| **Showdown Compare & Score** | `https://studio.chroniclesofarda.com/showdown` (includes Mac M5 Max vs RTX 3090 benchmark + completed run `rtx3090_flux_3model_1797072806293`) | `studio-cloud/` + `docs/release_packs/showdown_report.json` |
| **Shopify Merch Store** | `https://shop.chroniclesofarda.com` (`15% OFF` discount code `ARDA15`) | Linked across site + descriptions |
| **Local MovieTime Studio** | `http://127.0.0.1:3100` (Next.js + Postgres `movietime`, Project `5c5af5a5-878c-466f-b648-4421502771f7`) | `src/` |
| **GPU Companion App** | **`v2.10.20`** (GitHub Release `companion-v2.10.20` — strips `accelerate` CPU-offload hooks on swap to eliminate 64 GB RAM crash, locks `diffusers` import, OOM auto-evict, FP8 Turbo, native H3 CUDA 12, Live Render Monitor, Zero-Disruption Hot-Reload) | `companion-gpu-worker/` |

### Verified Hardware Speed Benchmark (RTX 3090 vs Mac M5 Max)
- **Keyframes (`Z-Image-Turbo`):** RTX 3090 `5.1–5.5s` vs Mac M5 Max `11.4s` (**`2.09×` faster**)
- **Series Video (`LTX-Video-0.9.7` 13B FP8 vs `LTX-2.3 MLX Q4`):** RTX 3090 `8.37s / 1s video` (`31–33s`/clip) vs Mac M5 Max `16.0s / 1s video` (**`1.91×` faster**)
- **Explainer Stills (`FLUX.1-dev` 12B FP8 `1280×720`):** RTX 3090 **`33.8–36.2s` warm**
- **Explainer Video+Audio (`MiniMax-H3-GGUF` Q4_K `832×480` 4.5s):** RTX 3090 **`154.8s` warm**

---

## 3. Exact Production & Publishing Status (Snapshot: 2026-12-12 15:40 CET)

### A. *The Silmarillion Illustrated* (Animated Book Series)
- **Parts 1–3:** Published & syndicated on YouTube (`@ChroniclesOfArdaTV`, Playlist `PLZKDzNUQJEVY`).
- **Part IV (*The Realms of Beleriand & The Fall of Fingolfin*, `221/221` shots, `132.9 min`) — 100% PUBLISHED PUBLIC ON YOUTUBE + SYNDICATED!**
  - **Part 4A (`39.4 min`) — *Hidden City of Gondolin & Beleriand*:** https://youtu.be/jPDPye9BqSo (thumbnail + English SRT + Series Playlist `PLZKDzNUQJEVY`)
  - **Part 4B (`57.5 min`) — *Curse of Maeglin & Coming of Men*:** https://youtu.be/r8ZqjwglGn4 (thumbnail + English SRT + Series Playlist `PLZKDzNUQJEVY`)
  - **Part 4C (`36.7 min`) — *Fingolfin vs. Morgoth: Fall of the High King*:** https://youtu.be/ltoD0B0b1UU (thumbnail + English SRT + Series Playlist `PLZKDzNUQJEVY`)
  - **Part IV YouTube Shorts (`3 / 12` LIVE PUBLIC today, remaining `9` approved & queued in `shorts_experiment_manifest.json` for daily cadence):**
    - `Fingolfin vs. Morgoth` (4C): https://youtube.com/shorts/1aie5qKV4Kc
    - `Hidden City of Gondolin` (4A): https://youtube.com/shorts/4wtEkSWtSNU
    - `Dark Elf Eöl's Black Sword` (4B): https://youtube.com/shorts/zO7LVY-eeAo
  - **Part IV Cross-Platform Social Posts (LIVE & VERIFIED):**
    - **X (`@ChroniclesArda`):** Video launch post https://x.com/ChroniclesArda/status/2131750102889120200 + 3-Thumbnail Giveaway/Merch reply https://x.com/ChroniclesArda/status/2131750261508997253
    - **Instagram (`@chroniclesofardatv`):** Fingolfin Reel https://www.instagram.com/chroniclesofardatv/reel/Dg2eJsfBhwV/ + 3-Slide Part IV Carousel https://www.instagram.com/chroniclesofardatv/p/Dg2eUVNCHsl/
    - **Facebook (`ChroniclesOfArdaTV` Page):** 3-Image Gallery https://www.facebook.com/ChroniclesOfArdaTV/posts/122101833303577172 + Fingolfin Reel https://www.facebook.com/reel/1476128713987888
    - **Pinterest (`@chroniclesofardatv`, Board: *The Silmarillion Animated Series*):**
      - Part 4C Pin: https://pl.pinterest.com/pin/661677370301295439/
      - Part 4A Pin: https://pl.pinterest.com/pin/661677370301295533/
      - Part 4B Pin: https://pl.pinterest.com/pin/661677370301295682/
    - **TikTok (`@chroniclesofardatv` — handle already renamed!):** Fingolfin Short uploaded & filled in TikTok Studio, paused at slider CAPTCHA (complete slider manually in browser to publish).
    - **Bluesky (`@chroniclesofardatv.bsky.social`):** Needs 1-click email verification on `karsten.haldan@gmail.com` before publishing first post.
- **Part V (*Beren & Lúthien and The Tears Unnumbered*, Episode `3edf4a79-e072-4768-96a1-07ce1772d199`):**
  - **`38 / 183` AI-motion shots complete** (synced continuously to Cloud Studio R2). Mac orchestrator stopped — ready to resume exclusively from the Windows RTX 3090 PC (`v2.10.20`, `29.4 / 63.1 GB` steady RAM).

### B. Three × 22-Minute Viral Growth Explainers (`FLUX.1-dev` + `MiniMax-H3-GGUF` Q4_K + Dual-Track Audio)
All 3 complete 60-beat (~3,000-word) scripts live in `scripts/explainers/` and viral thumbnails live in `docs/release_packs/explainers_h3/`:

| # | Script Blueprint | Track 1 Kokoro Narration | FLUX.1-dev Plates (RTX 3090) | MiniMax-H3 Q4_K Hero Clips |
|---|---|---|---|---|
| **1** | `scripts/explainers/01_morgoth_saurons_master.json` (*Morgoth: Sauron's Master*) | **`22.34 min`** (`60/60` DONE) | **`25 / 60`** *(paused on Mac for PC takeover)* | `0 / 24` *(queued after FLUX)* |
| **2** | `scripts/explainers/02_beings_older_than_sauron.json` (*7 Ancient Beings Older Than Sauron*) | **`22.22 min`** (`60/60` DONE) | **`24 / 60`** *(paused on Mac for PC takeover)* | `0 / 24` *(queued after FLUX)* |
| **3** | `scripts/explainers/03_untold_life_of_galadriel.json` (*Untold 8,000-Year Life of Galadriel*) | **`22.54 min`** (`60/60` DONE) | **`24 / 60`** *(paused on Mac for PC takeover)* | `0 / 24` *(queued after FLUX)* |

---

## 4. Complete Index of Upload, Packaging, Social & Sync Scripts in Repo (`scripts/`)

Every upload, syndication, packaging, QA, and sync script is tracked in git:
- **RTX 3090 Production & Orchestration (Cross-OS macOS + Linux + Windows, Direct LAN OR Cloud Relay):**
  - `scripts/rtx3090_parallel_orchestrator.mjs` — Warm-batch parallel scheduler for Part V + all 3 Explainers (supports direct `--worker http://127.0.0.1:8789` / LAN OR `--worker cloud` HTTPS Cloud Studio Relay)
  - `scripts/lib/rtx3090_client.mjs` — Unified RTX 3090 client (direct Companion HTTP or `studio.chroniclesofarda.com` job queue + R2 streaming)
  - `scripts/produce_h3_explainers.mjs` — End-to-end 3-track dual-audio Explainer pipeline (Kokoro → RTX 3090 `FLUX.1-dev` → RTX 3090 `MiniMax-H3 Q4_K` → 1080p Broadcast Master + Track 1 & Track 2 WAVs)
  - `scripts/produce_episode_rtx3090.mjs` — Animated Book Series producer (locked canon voices + `Z-Image-Turbo` + `LTX-Video-0.9.7`)
- **Packaging & Pre-Upload QA:**
  - `scripts/package_part5.py` / `scripts/package_part4.py` / `scripts/package_part3.py` — Parallel CPU packager into Part A/B/C films + 18s prestige intros + `.srt` + thumbnails + 12 viral Shorts + automatic QA gate
  - `scripts/video_preupload_qa_gate.py` — Mandatory technical & 5-frame visual filmstrip QA + human approval queue
  - `scripts/vision_qa_gate.py` & `scripts/run_qa_audit_episode.py`
- **YouTube Upload & Growth:**
  - `scripts/upload_part5_youtube.py` / `scripts/upload_part4_youtube.py` / `scripts/upload_part3_youtube.py` / `scripts/upload_part2_youtube.py` — Resumable 4 MB chunk public uploaders with auto-retry, thumbnails, English `.srt`, and playlist insertion (`upload_part5_youtube.py` enforces `--approved` QA sign-off)
  - `scripts/upload_shorts_batch.py` — Daily strategy-weighted A/B/C/D Shorts uploader (QA-gated)
  - `scripts/cloud_youtube_publish.py`, `scripts/youtube_upload.py`, `scripts/youtube_shorts_crosspost.py`, `scripts/youtube_growth_analyzer.py`, `scripts/daily_1k_growth_runner.py`
- **Multi-Platform Social Cross-Posting & Cloud Sync:**
  - `scripts/social_auto_poster.py` — Native API / Gateway poster for Bluesky ATProto, X API v2, Meta Graph (IG/FB Reels), TikTok API v2, Pinterest API v5, Ayrshare & Webhooks
  - `scripts/social_profile_sync.py`, `scripts/social_repurpose_engine.py`, `scripts/build_social_image_carousels.py`, `scripts/build_episode_promo_posters.py`
  - `scripts/sync_studio_to_cloud.py` — Continuous Local Studio ↔ Cloud Studio R2 sync daemon
  - `scripts/sync_ecosystem_to_cloud.py` & `scripts/sync_youtube_ecosystem_links.py` — Cast Vault, live YouTube uploads, website/Shopify links sync

---

## 5. Portable Commands to Continue on ANY Machine

```bash
# 1. Sync latest code & docs
git pull origin main

# 2. Run ALL 3 Explainers + Part V in parallel warm batches on RTX 3090:
#    - Directly on the Windows RTX 3090 desktop (localhost, zero LAN overhead!):
node scripts/rtx3090_parallel_orchestrator.mjs --worker http://127.0.0.1:8789
#    - From Mac / another LAN computer:
node scripts/rtx3090_parallel_orchestrator.mjs --worker http://192.168.1.206:8789
#    - From ANY remote cloud VM / outside LAN via Cloud Studio HTTPS Relay (requires WORKER_API_TOKEN):
WORKER_API_TOKEN=... node scripts/rtx3090_parallel_orchestrator.mjs --worker cloud

# 3. Run ONLY the 3 Explainers on RTX 3090:
node scripts/produce_h3_explainers.mjs --worker http://127.0.0.1:8789

# 4. Run ONLY Part V (or Part VI+) on RTX 3090:
node scripts/produce_episode_rtx3090.mjs --episode 5 --worker http://127.0.0.1:8789 --batch-size 4

# 5. Package & upload Part V once 183/183 shots finish (QA-gated!):
python3 scripts/package_part5.py
python3 scripts/upload_part5_youtube.py --approved --privacy public

# 6. Upload next batch of Part IV Shorts (remaining 9/12 approved in manifest):
python scripts/upload_shorts_batch.py --part part4 --limit 4 --privacy public --prioritize S2_LoreCorrection
```

---

## 6. Open Follow-Up Backlog (Ready for Next Chat)

1. **Finish Parallel RTX 3090 Run (`v2.10.20`):** Complete remaining `107 / 180` `FLUX.1-dev` plates → `72` `MiniMax-H3-GGUF Q4_K` hero clips → 3-track 1080p assembly & QA for the 3 × 22-min Explainers + remaining `145 / 183` Part V shots. *(Note: `exports/explainers_h3/` on the Mac holds the 73 FLUX plates + 180 WAVs already rendered; either copy that folder over LAN to the Windows PC or let `produce_h3_explainers.mjs` regenerate cleanly on `http://127.0.0.1:8789`. Update Companion on Windows RTX 3090 if using Cloud Relay video jobs so `modelOverride` is forwarded.)*
2. **Finish 2 Quick Manual Social Clicks:**
   - Complete the TikTok slider CAPTCHA in browser to finalize posting the Part 4C Fingolfin Short on `@chroniclesofardatv` (+ optionally post Part 4A Gondolin Short).
   - Click the Bluesky email verification link sent to `karsten.haldan@gmail.com` for `@chroniclesofardatv.bsky.social` to enable Bluesky posting & ATProto automation.
3. **Redeploy Website (`chronicles-of-arda-web`):** All TikTok links are already `@chroniclesofardatv`, and Parts 4A/4B/4C (`jPDPye9BqSo`, `r8ZqjwglGn4`, `ltoD0B0b1UU`) + Part V teasers are now wired in `src/lib/content.ts` & thumbnails copied to `public/images/part4{a,b,c}.jpg` — run `wrangler deploy` in `chronicles-of-arda-web/` to push live to `chroniclesofarda.com`.
4. **Daily Shorts Cadence:** Publish remaining `9 / 12` approved Part IV Shorts on YouTube (`2–4/day` via `upload_shorts_batch.py --part part4`) and wire native YouTube Studio Related Video links to Part 4A / 4B / 4C.

---

## 7. Copy-Paste Prompt to Continue on Another Computer

```text
Read handoff.md and check git log -n 5. We are continuing Chronicles of Arda / MovieTime Studio from this machine. All image and video generation must run on the Windows RTX 3090 (Companion v2.10.20, never download models onto the Mac). Check what is currently running / ready and let's continue from the Open Follow-Up Backlog!
```
