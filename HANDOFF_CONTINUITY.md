# MovieTime Studio & Chronicles of Arda — Cross-Machine Continuity Handoff

> **For any new AI chat on another computer (Windows RTX 3090 PC or another Mac):**
> Read this file first, run `git pull origin main`, and review `docs/blueprints/` for full strategic context. Everything below reflects the live verified state as of **2026-12-12 (14:35 CET)**.

---

## 1. Non-Negotiable Rules & Locked Decisions

1. **ALL Image & Video Generation Runs Exclusively on the Windows RTX 3090 (`24 GB` VRAM):**
   - **Never** download heavy image/video model weights onto the Mac laptop (disk space is kept clean on Mac; Mac only runs lightweight orchestration, Kokoro TTS, and FFmpeg assembly if needed).
   - **RTX 3090 GPU Companion (`v2.10.19`):**
     - From another machine on the LAN: `http://192.168.1.206:8789`
     - Directly on the Windows RTX 3090 PC: `http://127.0.0.1:8789` (pass `--worker http://127.0.0.1:8789` or set `COMPANION_URL=http://127.0.0.1:8789`)
   - **Verified Ready Models on RTX 3090 (`6/17` installed on ~`491 GB` free SSD):**
     - `black-forest-labs/FLUX.1-dev` (12B FP8 — **`33.8–36.2s` warm** per `1280×720` plate)
     - `unsloth/MiniMax-H3-GGUF` (`Q4_K` Video + Native 32 kHz Stereo Audio via CUDA 12 `sd-cli.exe` — **`154.8s` warm** per `4.5s` `832×480` clip)
     - `Tongyi-MAI/Z-Image-Turbo` (**`5.1s` warm** per `1024×576` keyframe)
     - `Lightricks/LTX-Video-0.9.7-distilled` (13B FP8 — **`31.2–33.2s` warm** per `4.5–5.0s` `768×512` clip)
     - `THUDM/CogVideoX-5b-I2V` & `THUDM/CogVideoX-5b` *(Note: exclude `"cogvideo"` from FP8 layerwise casting in a future Companion release if reused, as CogVideoX-5b is only 10 GB BF16 and produces noise under `float8_e4m3fn`.)*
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

## 2. Live Infrastructure & Repositories

| Service | Live URL / Identifier | Location in This Repo |
|---|---|---|
| **GitHub Monorepo** | `https://github.com/pallefar/movietime-studio` (`main`) | Root |
| **Production Website** | `https://chroniclesofarda.com` (CF Worker `chronicles-of-arda`, D1 `chronicles-of-arda-db`) | `chronicles-of-arda-web/` |
| **Cloud Studio** | `https://studio.chroniclesofarda.com` (CF Worker `movietime-studio-cloud`, D1 `movietime-studio-db`, R2 `movietime-studio-media`) | `studio-cloud/` |
| **Showdown Compare & Score** | `https://studio.chroniclesofarda.com/showdown` (includes Mac M5 Max vs RTX 3090 benchmark + completed run `rtx3090_flux_3model_1797072806293`) | `studio-cloud/` + `docs/release_packs/showdown_report.json` |
| **Shopify Merch Store** | `https://shop.chroniclesofarda.com` (`15% OFF` discount code `ARDA15`) | Linked across site + descriptions |
| **Local MovieTime Studio** | `http://127.0.0.1:3100` (Next.js + Postgres `movietime`, Project `5c5af5a5-878c-466f-b648-4421502771f7`) | `src/` |
| **GPU Companion App** | `v2.10.19` (GitHub Release `companion-v2.10.19` — FP8 Turbo, native H3 CUDA 12, Live Render Monitor, Zero-Disruption Hot-Reload, Debug Hub) | `companion-gpu-worker/` |

### Verified Hardware Speed Benchmark (RTX 3090 vs Mac M5 Max)
- **Keyframes (`Z-Image-Turbo`):** RTX 3090 `5.1–5.5s` vs Mac M5 Max `11.4s` (**`2.09×` faster**)
- **Series Video (`LTX-Video-0.9.7` 13B FP8 vs `LTX-2.3 MLX Q4`):** RTX 3090 `8.37s / 1s video` (`31–33s`/clip) vs Mac M5 Max `16.0s / 1s video` (**`1.91×` faster**)
- **Explainer Stills (`FLUX.1-dev` 12B FP8 `1280×720`):** RTX 3090 **`33.8–36.2s` warm**
- **Explainer Video+Audio (`MiniMax-H3-GGUF` Q4_K `832×480` 4.5s):** RTX 3090 **`154.8s` warm**

---

## 3. Exact Production Status (Snapshot: 2026-12-12 14:35 CET)

### A. *The Silmarillion Illustrated* (Animated Book Series)
- **Parts 1–3:** Published & syndicated across YouTube (`@ChroniclesOfArdaTV`) and social networks.
- **Part IV (*The Realms of Beleriand & The Fall of Fingolfin*, Episode `1904f1e1-6ac6-4e69-a01d-86bcc8b980af`):**
  - **100% RENDERED (`221 / 221` AI-motion shots, `36` scenes, `132.9 min`) & 100% PACKAGED (`15 / 15` QA PASSED!):**
    - **Part 4A (`39.4 min`, `1,341 MB`):** *The Realms of Beleriand & The Hidden City of Gondolin* (Chapters XIV–XV)
    - **Part 4B (`57.5 min`, `1,698 MB`):** *The Curse of Maeglin & The Coming of Men into Beleriand* (Chapters XVI–XVII)
    - **Part 4C (`36.7 min`, `1,115 MB`):** *Fingolfin vs. Morgoth: The Ruin of Beleriand & Fall of the High King* (Chapter XVIII)
    - **12 Strategy-Tagged Vertical 9:16 Shorts** (`part4_shorts_12/`, 3 each across `S1–S4`) + synced English `.srt` subtitles + 18s prestige intros + bespoke 16:9 viral thumbnails (copies saved in `docs/release_packs/part4/`).
  - **Next Action for Part IV:** Awaiting Karsten's review/approval to stage as Unlisted drafts or publish Public + announce across all social platforms!
- **Part V (*Beren & Lúthien and The Tears Unnumbered*, Episode `3edf4a79-e072-4768-96a1-07ce1772d199`):**
  - **`29 / 183` AI-motion shots complete** (synced to Cloud Studio R2 via continuous daemon). Actively advancing via `scripts/rtx3090_parallel_orchestrator.mjs`.

### B. Three × 22-Minute Viral Growth Explainers (`FLUX.1-dev` + `MiniMax-H3-GGUF` Q4_K + Dual-Track Audio)
All 3 complete 60-beat (~3,000-word) scripts live in `scripts/explainers/` and viral thumbnails live in `docs/release_packs/explainers_h3/`:

| # | Script Blueprint | Spoken Runtime (Track 1 Kokoro) | FLUX.1-dev Plates (RTX 3090) | MiniMax-H3 Q4_K Hero Clips |
|---|---|---|---|---|
| **1** | `scripts/explainers/01_morgoth_saurons_master.json` (*Morgoth: Sauron's Master*) | **`22.34 min`** (`60/60` DONE) | `9 / 60` *(actively rendering)* | `0 / 24` *(queued after FLUX)* |
| **2** | `scripts/explainers/02_beings_older_than_sauron.json` (*7 Ancient Beings Older Than Sauron*) | **`22.22 min`** (`60/60` DONE) | `8 / 60` *(actively rendering)* | `0 / 24` *(queued after FLUX)* |
| **3** | `scripts/explainers/03_untold_life_of_galadriel.json` (*Untold 8,000-Year Life of Galadriel*) | **`22.54 min`** (`60/60` DONE) | `4 / 60` *(actively rendering)* | `0 / 24` *(queued after FLUX)* |

---

## 4. Portable Commands to Continue on ANY Machine

All production scripts are now cross-platform (no hardcoded Mac paths; auto-detects Windows `ffmpeg.exe` / `.venv/Scripts/python.exe` and respects `--worker` or `COMPANION_URL`):

```bash
# 1. Sync latest code & docs
git pull origin main

# 2. Run ALL 3 Explainers + Part V in parallel warm batches on RTX 3090:
#    - From Mac / another LAN computer:
node scripts/rtx3090_parallel_orchestrator.mjs --worker http://192.168.1.206:8789
#    - Directly on the Windows RTX 3090 desktop (localhost, zero LAN overhead!):
node scripts/rtx3090_parallel_orchestrator.mjs --worker http://127.0.0.1:8789

# 3. Run ONLY the 3 Explainers (audio -> FLUX.1-dev -> MiniMax-H3 Q4_K -> 3-track 1080p MP4):
node scripts/produce_h3_explainers.mjs --worker http://127.0.0.1:8789

# 4. Run ONLY Part V (or Part VI+) on RTX 3090:
node scripts/produce_episode_rtx3090.mjs --episode 5 --worker http://127.0.0.1:8789 --batch-size 3

# 5. Run Pre-Upload QA Gate on any finished MP4:
python scripts/video_preupload_qa_gate.py --check <path/to/video.mp4>
```

> **Note on Transferring In-Progress Media Between Computers:**
> - **Part V & Local Studio assets:** Synced automatically to Cloud Studio R2 (`https://studio.chroniclesofarda.com`) via `scripts/sync_studio_to_cloud.py`.
> - **Explainers (`exports/explainers_h3/`):** The 180 Kokoro narration WAVs + already-rendered FLUX PNGs live on the Mac (`exports/explainers_h3/`). If continuing Explainers from a brand-new machine without copying `exports/explainers_h3/`, running `produce_h3_explainers.mjs` regenerates Track 1 Kokoro WAVs in ~4 minutes and renders all FLUX + H3 assets straight on the RTX 3090. (Or copy `exports/explainers_h3/` over LAN to skip re-rendering the beats already done!)

---

## 5. Strategy Blueprints Included in `docs/blueprints/`

Every approved strategy, growth playbook, giveaway/summit blueprint, and architecture doc from our sessions is committed in `docs/blueprints/`:
- `docs/blueprints/masterplan_1m_subs_and_cinema_empire.md` — 1M Subscriber & Cinema Empire Masterplan
- `docs/blueprints/system_upgrade_and_quality_ladder_blueprint.md` — Quality Ladder, Multi-Channel Architecture, API Mix-Match (Kling, Seedance 2.5, ElevenLabs, HeyGen)
- `docs/blueprints/high_end_giveaways_and_summit_blueprint.md` — Gamified Monthly Collector Giveaways & Arda Lore Summit
- `docs/blueprints/arda_lore_summit_creator_outreach_kit.md` — Creator Outreach Templates & Partner Tracking
- `docs/blueprints/channel_promotion_and_paid_growth_playbook.md` — Multi-Network Syndication & Paid Growth Playbook
- `docs/blueprints/social_engagement_follow_comment_giveaway_playbook.md` — Follow/Comment Growth Tactics
- `docs/blueprints/silmarillion_explainer_rtx3090_benchmark.md` — RTX 3090 Benchmark Plan
- `docs/CLOUDFLARE_ONLINE_STUDIO_ARCHITECTURE.md` & `docs/MEDIA_EMPIRE_DEPLOY_BLUEPRINT.md`

---

## 6. Open Follow-Up Backlog (Ready for Next Chat)

1. **Review & Publish Part 4A / 4B / 4C + 12 Part IV Shorts** (all 15 QA-passed on Mac; upload via `upload_part3_youtube.py` pattern → announce across X, Instagram, Facebook, Bluesky, TikTok, Pinterest with direct YouTube links).
2. **Complete Parallel RTX 3090 Run** — finish all 180 `FLUX.1-dev` plates + 72 `MiniMax-H3 Q4_K` hero clips + 3-track 1080p assembly & QA for the 3 × 22-min Explainers + finish remaining Part V shots (`154` remaining).
3. **TikTok Handle Rename (CAPTCHA-gated):** Once Karsten renames `@karstenhaldan` → `@chroniclesofardatv` in TikTok Settings, flip the website TikTok links in `chronicles-of-arda-web/` and redeploy.
4. **Companion `v2.10.20` Minor Polish:** Exclude `"cogvideo"` from `float8_e4m3fn` layerwise casting in `companion-gpu-worker/companion_worker.py` (keep FP8 on `flux` and `ltx` only).

---

## 7. Copy-Paste Prompt to Continue on Another Computer

```text
Read HANDOFF_CONTINUITY.md and check git log -n 5. We are continuing Chronicles of Arda / MovieTime Studio from this machine. All image and video generation must run on the Windows RTX 3090 (never download models onto the Mac). Check what is currently running / ready and let's continue from the Open Follow-Up Backlog!
```
