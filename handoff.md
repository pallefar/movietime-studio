# MovieTime Studio & Chronicles of Arda — Cross-Machine Continuity Handoff

> **Repository:** **`pallefar/movietime-studio`** (`https://github.com/pallefar/movietime-studio`, branch `main`)
> **Updated:** **2026-12-16 (10:20 UTC)**
> Run `git pull origin main`, read this `handoff.md`, and check `docs/blueprints/` for strategic context.

---

## 1. Architecture, Rules & Locked Decisions

1. **Dual-Host Production Fleet (`Mac M5 Max 36 GB` + `Windows RTX 3090 24 GB`):**
   - **Companion App (`v2.10.40`, `companion-gpu-worker/`):**
     - **Mac M5 Max (`http://127.0.0.1:8789`):** Native Apple Silicon MLX via persistent warm `mflux_warm_worker.py` (`Tongyi-MAI/Z-Image-Turbo` + `/render/images-batch`) and persistent warm `mlx_warm_worker.py` (`dgrauet/ltx-2.3-mlx-q4` with dual Start→End keyframe conditioning `endKeyframeBase64`, `--no-audio`, dynamic `<18 GB` available-RAM streaming fallback).
     - **Windows RTX 3090 (`http://192.168.1.206:8789` / `--worker cloud`):** Pulls `v2.10.40` via `git pull` or `/api/workers/companion-bundle`; handles CUDA `FLUX.1-dev` + `MiniMax-H3-GGUF` + `LTX-Video-0.9.7-distilled` with off-lock async archive I/O and warm cache retention.
     - **Multi-Worker Parallel Render, Zero-Text Pipeline & Surgical Beat/KF Reroll (`scripts/produce_episode_rtx3090.mjs`):** Supports `--workers` work-stealing across Mac + Windows, `--all-keyframes-first`, persistent per-beat cache (`videos/beats/<shotId>/beat_<i>.mp4`) + `--reroll-beats` / `--reroll-kfs`, nameplate-free/quote-free keyframe prompts with Vision OCR retry, pure-motion wordless I2V `motionPrompt` (zero character/place names or narration), `400ms` inter-speaker dialogue pauses, single-pass `1080p24` + `720p` proxy muxing, and async CPU `/scenes/assemble`.
     - **Studio Platform (`v2.10.38`):** PostgreSQL composite indexes + `?slim=1` bundle (`73%` smaller, `4.5x` faster warm), `?returnEntityOnly=1` optimistic `PATCH`, keyboard-driven `<DirectorDailiesModal />`, Beats & 4-Frame Filmstrip Inspector, 10 stereo orchestral/foley presets (`scripts/cinema_audio_master.py`), universal `scripts/package_episode.py` (`Parts 1–9+`), 5-Workspace Local + Cloud UI, and Cinema Dark/Light theme.
2. **Animated Book Series Canon Rule (*The Silmarillion Illustrated*, Parts 1–9):**
   - Strictly preserve locked canon narrator/character dialogue (`dlg_*.wav` untouched).
   - Series characters remain isolated to the book series (explainer/avatar characters live separately).
3. **Explainers & Non-Book Videos:**
   - Stills: `black-forest-labs/FLUX.1-dev` (`1280×720`) | Motion: `unsloth/MiniMax-H3-GGUF` (`Q4_K`, RTX 3090) | Audio: Mandatory dual-track sidechain-ducked broadcast mix (`stream 0:a:0` master, `0:a:1` narration, `0:a:2` SFX).
4. **Public Repo Security Rule (`https://github.com/pallefar/movietime-studio` is PUBLIC):**
   - **NEVER commit** `companion_config.json`, `companion_secrets.json`, `youtube_token.json`, `client_secret*.json`, `.env*`, `.dev.vars`, or any API keys/tokens.

5. **Control Room & Production Board (Local Studio):**
   - `/control-room` shows Colab units and running GPUs (with a confirmed stop), the Claude / Antigravity / Codex CLIs, render computers, Cloud Studio, local tools and a call sheet. Server code: `src/lib/colab.ts`, `src/lib/studio-status.ts`.
   - Project stage `board` lists every scene and shot of a Part with its next step (`src/lib/production-board.ts`). Director Dailies verdicts are stored in `shot_reviews` and lapse when the take file changes. `scene_layouts` links a scene to a folder in `motion_guides/`; clips named like `Blender_layout_s3.mp4` show on shot 3 of that scene.
   - Media cleared from a computer after upload still counts as present, using `.cloud_sync_state.json`.
6. **Shot Lab (Local Studio):**
   - `?stage=shot_lab` takes each shot from 3D layout to painted frame to clip, shows every version side by side, and finishes the film (voices, captions, music, -14 LUFS).
   - A film is a folder in `data/projects/<id>/motion_guides/<film>/`. Files named `<version>_s<shot>[_<take>].png|mp4` show up on their own, so scripts can publish there. Special names: `*layout*_s1.mp4`, `Depth_s1.mp4`, `Sheet_<name>.png`, `Music_<name>.mp3`. Words, choices and how each studio take was made are in `shot-lab.json`.
   - Painting starts from the layout alone, then applies one sheet per pass, because several sheets at once moved people out of position. A clip follows the depth guide when there is one.
   - The photo pass (Z-Image, 20 steps, 15 percent change, or 35 for close-ups) makes a painted frame look filmed, and comes last before the clip. New clips are checked for fades to black, and a film has one checklist that every chosen clip is marked against.
   - A shot with a 3D layout has to be approved (first, middle and last picture) before it is painted, and a new layout needs a new OK. Painting makes three tries by default. The painted frame can be laid over the layout to check that poses match. A crop of any frame can become a sheet for other shots. Each clip gets a strip of ten stills.
   - On a Mac, a clip waits until about 16 GB of memory is free and names the biggest apps; "Start anyway" skips the wait. A clip that starts with over 10 GB swapped says it will be slow. The memory guard runs in its own process, so a hanging web server cannot hold it up.
   - Renders run one at a time, wait for other renders on the same computer, and stop when memory runs out. The lab never downloads models: it looks in `MOVIETIME_KLEIN_DIR`, `local_engines/klein-q8` or `data/*/models/klein-q8` (and `zimage-q4` beside it), and in `HF_HUB_CACHE` for LTX-2.3, Gemma 3 and the control add-on.
7. **Trend Lab (Local Studio):**
   - `?stage=trend_lab` takes a short video apart and turns its rhythm into our own Shot Lab film. Each video is a folder in `data/projects/<id>/trend_lab/<recipe>/` with `recipe.json`, the source file and one strip of stills per shot.
   - `src/lib/video-measure.ts` measures cuts, tempo and loudness without AI. The cut limits were set on our own Shorts, where the true cuts are known from `scripts/shorts/styles.py`. Slow fades between shots can be missed.
   - Gemini (API key, `gemini-3.8-flash`, or set `TREND_LAB_GEMINI_MODEL`) watches the video with sound, and is the only reader for YouTube links. The Claude CLI looks at stills. Nothing is downloaded from any site; other platforms need the file.
   - What could not be read stays null and is listed under `missing`. Never add default values there.
   - After a video is described, the same model scores seven parts from 0 to 10 and suggests fixes (`reviewVideo`). Parts, weights and the total live in `src/lib/trend-lab-score.ts`. A part that could not be judged stays null and is left out of the total, and there is no total when under half the weight was judged. Sound is never scored from stills. "Score our film" studies the newest finished Shot Lab film the same way.
   - **AI ads** (tab "AI ads", `src/lib/trend-ads.ts`): a brief, up to 3 product photos and one of four formats (`trend-ad-formats.ts`) become one Shot Lab film. Shots 1 to 3 are openings A, B and C (`LabShot.opening`), the rest is the shared body. "Finish the film" takes an opening and a shape, and names the file `Film_v3_A_square.mp4`. `LabFilm.ad` holds the AI label and the text over the last shot, both drawn by ffmpeg. The writer may state only the one claim in the brief, and no customers or reviews.
   - **Channels** (tab "Channels", `src/lib/channel-study.ts`, folders `trend_lab/ch-*/`): reads a channel's newest uploads through the YouTube Data API (key in the settings or `YOUTUBE_API_KEY`, else the `youtube_token.json` sign-in), or a CSV export for Instagram, Facebook and TikTok. `channel-stats.ts` compares each short video with the 20 published nearest to it, so an old video is not measured against a channel's present size. All counting is code. AI only sorts titles into kinds. Say "goes together with views", never "causes". Tests can point `MOVIETIME_YOUTUBE_API_URL` at a stand-in.
8. **Video Styles (Local Studio):**
   - `?stage=video_styles` makes videos in 210 looks from four MIT-licensed GitHub style packs (`src/lib/video-styles.json`, built by `scripts/build_video_styles.py` from clones at fixed commits). A pack is downloaded only when asked for, into `local_engines/video-styles/<pack>-<commit>/`.
   - `src/lib/style-agent.ts` runs the signed-in Claude Code CLI as an agent that follows the pack, in Claude's own sandbox: it writes only in the video's `work` folder, reaches only the hosts in `HOSTS`, never sees the studio's keys, and doesn't start without a working sandbox. Keep those limits, since packs are other people's work.
   - `src/lib/style-videos.ts`: plan and preview first, the whole video only after a yes on the page. Folders are `data/projects/<id>/style_videos/sv-*/`. Styles of kind `clips` need video models, so their plan becomes a Shot Lab film. Kind `art` uses painted pictures in the original pack and is drawn in code here.
   - Left out: `lemo-opuscar` (its styles are non-commercial), OpenMontage (AGPL), `vox-director` (paid service).
9. **3D Characters (Local Studio):**
   - `?stage=characters_3d` makes a character from a picture, a cast member or a description with Tripo3D's prepaid API (`src/lib/tripo.ts`, key in the settings or `TRIPO_API_KEY`). Every paid step has its own button with the price on it; list prices are in `src/lib/characters-3d-options.ts`. Tests can point `MOVIETIME_TRIPO_API_URL` at a stand-in.
   - `src/lib/characters-3d.ts` keeps the number of the running task on disk, so a restart or a failed download looks for the paid result again and doesn't order it twice. Files are in `data/projects/<id>/characters_3d/c3-*/`.
   - The page draws reference pictures for the cast and clips in the browser (`ModelStage.tsx`, Google's model-viewer).
10. **Inside the Movie Studio Mac app:** `?app=1` hides the studio's own menus (`.studio-chrome`) and uses the dark theme, until that window closes.
   - **Templates** (tab "Templates", `src/lib/trend-templates.ts`): eight starters, five with the real cuts of our own Shorts, and any studied video saved as a template. A template keeps lengths, roles, framing and camera moves, and how the original did. It works in "Make ours" and as the rhythm of an ad. Starters are not proven on a channel yet, and the page says so.
   - "Make ours" sends the writer only lengths, roles, framing and camera moves, never the original's subjects or words.

---

## 2. Live Infrastructure

| Service | Live URL / Identifier | Location in Repo |
|---|---|---|
| **GitHub Monorepo** | `https://github.com/pallefar/movietime-studio` (`main`) | Root |
| **Production Website** | `https://chroniclesofarda.com` (CF Worker `chronicles-of-arda`, D1 `chronicles-of-arda-db`) | `chronicles-of-arda-web/` |
| **Cloud Studio** | `https://studio.chroniclesofarda.com` (CF Worker `movietime-studio-cloud`, D1 `movietime-studio-db`, R2 `movietime-studio-media`, `youtube_oauth` synced) | `studio-cloud/` |
| **Shopify Merch Store** | `https://shop.chroniclesofarda.com` (`15% OFF` code `ARDA15`) | Linked across site + descriptions |
| **Local MovieTime Studio** | `http://127.0.0.1:3100` (Next.js + Postgres `movietime`, Project `5c5af5a5-878c-466f-b648-4421502771f7`, never kill port `3100`) | `src/` |
| **Companion App** | **`v2.10.40`** (Warm `mflux` + Warm MLX Start→End + Dynamic RAM Guard + Multi-Worker `--workers` + Async CPU `/scenes/assemble` + Debug Hub) | `companion-gpu-worker/` |

---

## 3. Verified Live Content & Social Syndication

### A. *The Silmarillion Illustrated* (Animated Series — Playlist `PLZKDzNUQJEVY`)
- **Parts 1–3:** Live on YouTube (`@ChroniclesOfArdaTV`, Playlist `PLZKDzNUQJEVY`).
- **Part IV Trilogy (`100%` LIVE PUBLIC + Syndicated):**
  - **Part 4A (Gondolin, `39.4m`):** https://youtu.be/jPDPye9BqSo · Short: https://youtube.com/shorts/4wtEkSWtSNU
  - **Part 4B (Maeglin & Men, `57.5m`):** https://youtu.be/r8ZqjwglGn4 · Short: https://youtube.com/shorts/zO7LVY-eeAo
  - **Part 4C (Fingolfin vs Morgoth, `36.7m`):** https://youtu.be/ltoD0B0b1UU · Short: https://youtube.com/shorts/1aie5qKV4Kc
- **Part V Trilogy + All 12 Shorts (`15/15` LIVE PUBLIC + Playlist `PLZKDzNUQJEVY` + `100%` Syndicated):**
  - **Part 5A — *Beren & Lúthien: The Enchanted Forest & Quest of the Silmaril*:** https://youtu.be/lWfAHZZ_LIY
  - **Part 5B — *Sauron vs. Finrod & Lúthien Before Morgoth's Throne*:** https://youtu.be/_h6BHNOO7lk
  - **Part 5C — *Nírnaeth Arnoediad: The Battle of Unnumbered Tears*:** https://youtu.be/3y6PQiePLx4
  - **12 Part V Shorts (ALL PUBLIC):** `C84YKWVwS2c`, `zGJ8Hi8_Ra0`, `KX_3LgXUiLY`, `zDY0zb1IUZY`, `Gp-WVR4_uY4`, `I5jZYXvSl4k`, `_zpDLsJUXw8`, `RjSyX8KacGg`, `1z8fBs8FXFA`, `yNMJXNWe-1k`, `ZaveMM9QFgc`, `3BpH-9MEdWk`
  - **Part V Socials (HOST-VERIFIED LIVE):**
    - **X (`@ChroniclesArda`):** https://x.com/ChroniclesArda/status/2132593111452844432
    - **Instagram (`@chroniclesofardatv`):** Reel https://www.instagram.com/chroniclesofardatv/reel/Dg8dX4spYkP/ · 3-Slide Carousel https://www.instagram.com/chroniclesofardatv/p/Dg8drtjCITt/
    - **TikTok (`@chroniclesofardatv`):** https://www.tiktok.com/@chroniclesofardatv/video/7719282087898991894
    - **Facebook (`ChroniclesOfArdaTV`):** 3-Photo Post https://www.facebook.com/ChroniclesOfArdaTV/posts/122104084341577172 · Reel https://www.facebook.com/reel/1843525656896318
    - **Pinterest (`@chroniclesofardatv`):** Part 5A Pin https://pl.pinterest.com/pin/661677370301337937/ · Part 5B Pin https://pl.pinterest.com/pin/661677370301337943/ · Part 5C Pin https://pl.pinterest.com/pin/661677370301337955/
- **Part VI — *Túrin Turambar — The Children of Húrin* (`15/15` LIVE PUBLIC ON YOUTUBE + `PLZKDzNUQJEVY` + Syndicated):**
  - **Part 6A (`Sc03–Sc09`, `56` shots, `-16.4 dB` mean):** https://youtu.be/1_2ViEDWM0g · Custom thumbnail, English `.srt`, Hour-1 debate comment.
  - **Part 6B (`Sc10–Sc15`, `48` shots, `-16.5 dB` mean):** https://youtu.be/nU2_45hulUs · Custom thumbnail, English `.srt`, Hour-1 debate comment.
  - **Part 6C (`Sc16–Sc21`, `46` shots, `-16.4 dB` mean):** https://youtu.be/ExSCfwOYBLE · Custom thumbnail, English `.srt`, Hour-1 debate comment.
  - **12 Part VI Shorts (ALL PUBLIC):** `ZWeIPQ0kxEo`, `rNrJ6rioGsY`, `vZyFFHTme-c`, `_CUpVhjOjhA`, `Ua-ej3CxpiU`, `YCeIBdGodus`, `GSk1KQZsDHw`, `G1u-SRUreDM`, `ADnRmpE0H8s`, `UDE3nPJRWuw`, `ugE9hHI6gCM`, `rWGT_-wCN7g`
  - **Part VI Socials (HOST-VERIFIED LIVE):**
    - **X (`@ChroniclesArda`):** https://x.com/ChroniclesArda/status/2133057293365240115
    - **Instagram (`@chroniclesofardatv`):** Reel https://www.instagram.com/chroniclesofardatv/reel/Dg_xDUMhe5X/ · 3-Slide Carousel https://www.instagram.com/chroniclesofardatv/p/Dg_wxShiP9a/
    - **Facebook (`ChroniclesOfArdaTV`):** 3-Photo Post https://www.facebook.com/ChroniclesOfArdaTV/posts/pfbid0iubTDtjAHj7kBRXV9L1UVrYm8ZPFbKQupczo5HBRhzgkobgw5KRaNUevDmr5THSul
    - **Pinterest (`@chroniclesofardatv`):** Pins https://pl.pinterest.com/pin/661677370301360115/, https://pl.pinterest.com/pin/661677370301360148/, https://pl.pinterest.com/pin/661677370301360149/
    - **TikTok (`@chroniclesofardatv`):** `01_S2_LoreCorrection_MorgothCurseOfHurin_6A.mp4` uploaded 100% with caption filled (`tiktok.com/tiktokstudio/upload`), awaiting manual CAPTCHA verification click in browser pane.

### B. Explainers + *Children of Húrin* 12-Min Visual Summary (`10/10` LIVE PUBLIC + Syndicated)
- **Explainer 1 (*Morgoth: Sauron's Master*):** https://youtu.be/L0cgsva3dyw · Short: https://youtube.com/shorts/j7IhONh56S8 *(Deep Lore Playlist `PLXs1P-8SUDP8`)*
- **Explainer 2 (*7 Ancient Beings Older Than Sauron*):** https://youtu.be/WDzWglZf7aI · Short: https://youtube.com/shorts/lIwYZNbnqN0 *(`PLXs1P-8SUDP8`)*
- **Explainer 3 (*Untold 8,000-Year Life of Galadriel*):** https://youtu.be/z0isUVqBGqI · Short: https://youtube.com/shorts/6P-M1Iaan0I *(`PLXs1P-8SUDP8`)*
- **Tom Bombadil Documentary (Audio-Boosted `-16.1 dB` mean, `-1.2 dB` max):** https://youtu.be/Jk752IYkGPs *(`PLXs1P-8SUDP8`)*
- ***The Children of Húrin in 12 Minutes (Illustrated Visual Summary)*:** https://youtu.be/F6YDMHlzUsk *(Playlists: `PLSMU2NKkRIeE` Three Great Tales + `PLXs1P-8SUDP8` Deep Lore)* · Shorts: `NB2j25-I7ug`, `B490fZbj5ig`, `pLedHveSvE8`
- **Explainers + Children of Húrin Socials (HOST-VERIFIED LIVE):**
  - **X (`@ChroniclesArda`):** `2132581177647333881`, `2132581471860687287`, `2132581853546869122`
  - **Instagram (`@chroniclesofardatv`):** Morgoth Reel `Dg8YSPoBy8m` · Túrin Reel `Dg8YeCYsyhP` · 4-Slide Carousel `Dg8aVgPiAyj`
  - **TikTok (`@chroniclesofardatv`):** Morgoth Short `7719282369877871894` · Children of Húrin Short `7719282527923621123`
  - **Facebook (`ChroniclesOfArdaTV`):** 4-Photo Gallery `122104070613577172` · Morgoth Reel `1146454151509854`
  - **Pinterest (`@chroniclesofardatv`):** Pins `661677370301337543`, `661677370301337560`, `661677370301337565`, `661677370301337578`

---

## 4. Portable Commands (Mac & Windows RTX 3090)

```bash
# Sync latest repo & Companion v2.10.38
git pull origin main

# Run / resume Part VI (two-pass all-keyframes-first + async CPU per-scene master videos)
# On Mac M5 Max (Warm mflux + Warm MLX):
NO_PROXY=127.0.0.1,localhost node scripts/produce_episode_rtx3090.mjs --episode 6 --worker http://127.0.0.1:8789 --video-model dgrauet/ltx-2.3-mlx-q4 --width 768 --height 448 --all-keyframes-first --batch-size 0

# Dual-host work-stealing (Mac + Windows RTX 3090 together):
NO_PROXY=127.0.0.1,localhost,192.168.1.206 node scripts/produce_episode_rtx3090.mjs --episode 6 --workers http://127.0.0.1:8789,http://192.168.1.206:8789 --all-keyframes-first --batch-size 0

# Sync all live ecosystem links & storyboard QA to Cloud Studio
env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy local_engines/kokoro-venv/bin/python3 scripts/sync_ecosystem_to_cloud.py
```

---

## 5. Open Follow-Up Backlog

1. **Explainer Video Engine — Waves 1 & 2 (8 Photorealistic Hybrid Styles LIVE ON YOUTUBE SHORTS):**
   - **Hybrid Pipeline:** Upgraded all 8 styles (`explainer-styles/*/media/beat1..4.jpg` 65mm photorealistic plates + `dgrauet/ltx-2.3-mlx-q4` I2V clips generated on Mac M5 Max via `scripts/generate_explainer_clips.mjs` + transparent alpha HUD overlays composited in FFmpeg via `scripts/render_arda_explainer.mjs`), keeping `doorlessai/explainer-video` in gitignored `local_engines/explainer-video/`.
   - **Wave 1 (4 Styles, Dual-Aspect `9:16` + `16:9` QA Passed):**
     - `arda-war-map-3d` (*Dagor Bragollach* aerial highlands, lava surges, Glaurung + tactical telemetry) — `26.69s`, `9:16=28.42 MB` / `16:9=33.16 MB`, `-16.9 dB`, **LIVE v2 Short:** https://youtube.com/shorts/Kcww1fMtmAA
     - `arda-noir-dossier` (*Two Blue Wizards* chiaroscuro archive, Rhûn steppes, basalt sanctuary, torchlit gorge + dossier strips) — `32.81s`, `9:16=23.93 MB` / `16:9=29.17 MB`, `-16.7 dB`, **LIVE v2 Short:** https://youtube.com/shorts/xEvfraWaYvs
     - `arda-cosmic-scale` (*Ancalagon the Black* photorealistic Balrog, Smaug, Glaurung, Ancalagon + live log-scale ruler) — `31.68s`, `9:16=31.7 MB` / `16:9=36.81 MB`, `-16.7 dB`, **LIVE v2 Short:** https://youtube.com/shorts/VhxwYtowCGk
     - `arda-storybook-cutout` (*Ainulindalë* JWST nebula, cloud choir, fire/ice cataclysm, Two Trees + harmonic ribbon) — `31.03s`, `9:16=33.61 MB` / `16:9=41.86 MB`, `-16.7 dB`, **LIVE v2 Short:** https://youtube.com/shorts/toMDDYiJS2w
   - **Wave 2 (4 Additional Styles, Dual-Aspect `9:16` + `16:9` QA Passed):**
     - `arda-corkboard-mystery` (*Annatar & Forging of the Rings* Eregion workshop, molten gold ring mold, Mount Doom anvil, glowing sapphire ring + pinned evidence timeline) — `27.74s`, `9:16=21.59 MB` / `16:9=21.51 MB`, `-16.7 dB`, **LIVE Short:** https://youtube.com/shorts/ozvxx6mymnE
     - `arda-siege-cutaway` (*Hidden Kingdom of Gondolin* aerial valley fortress, carved stone Seven Gates, Great Eagles, Northern Pass magma breach + defense callouts) — `30.12s`, `9:16=25.63 MB` / `16:9=37.56 MB`, `-17.0 dB`, **LIVE Short:** https://youtube.com/shorts/yCBeNBfWQhU
     - `arda-quiz-countdown` (*True Death of Saruman* Orthanc storm tower, Shire hobbit-holes, spectral overlay, mist blowout + live 3s poll bar & book reveal) — `27.82s`, `9:16=14.43 MB` / `16:9=15.17 MB`, `-17.1 dB`, **LIVE Short:** https://youtube.com/shorts/_IU6FVR0-iM
     - `arda-stat-race-empire` (*Greatest Empires of Arda Power Race* Elven phalanx, Númenórean armada, Akallabêth wave cataclysm, Minas Tirith + animated leaderboard race) — `26.78s`, `9:16=21.45 MB` / `16:9=23.61 MB`, `-17.1 dB`, **LIVE Short:** https://youtube.com/shorts/J9fbt81ISKE
   - **Replaced Flat v1 Shorts (Deleted on YouTube & Archived in Ledger):** `EjerL4OCfPU`, `jL_aRI0B5wM`, `f90yhFFD_Go`, `h4wrIq_Acvw`.
   - **Experiment & Showcase Tooling:** `scripts/explainer_style_experiment.py` (`--delete-old`, `--privatize-old`, `--record` building side-by-side `showcase.html` at `data/projects/5c5af5a5-878c-466f-b648-4421502771f7/youtube_release/explainer_experiments/showcase.html`, `--upload --approved --privacy public|unlisted`, `--score`).
   - **Full Parts I–VI Cloud Sync:** `scripts/sync_ecosystem_to_cloud.py` now syncs all `1,455` storyboard shots across Parts I–IX (with R2 thumbnails) into Cloud Studio D1; `scripts/sync_studio_to_cloud.py` now backfills all `part1a..part6c` packaged masters/subtitles/thumbnails, `part1_shorts*..part6_shorts_12`, `scenes/ep6_scene_*.mp4`, and `youtube_release/explainer_experiments/` into Cloudflare R2 with atomic disk-merging `.cloud_sync_state.json` persistence.
   - **Next Action:** Monitor 48–72h retention/CTR via `local_engines/kokoro-venv/bin/python3 scripts/explainer_style_experiment.py --score` (and optionally cross-post Wave 1 & 2 Shorts to X/IG/FB/Pinterest/TikTok), then scale the winning style(s) into full 10–20 minute `16:9` channel explainers.
2. **Cloudflare Production Deploys (LIVE `2026-12-16`):**
   - **`studio.chroniclesofarda.com` (`movietime-studio-cloud`):** Deployed Version `d825a4d3-3ae7-43a4-bd89-47d9189bff29` (5-Workspace filter bar).
   - **`chroniclesofarda.com` (`chronicles-of-arda`):** Exported (`build:cf`, `37/37` pages, `87` updated assets) and deployed Version `32fbf435-456d-473c-aca3-db41d5a32eaf` with live Part 6A/6B/6C Trilogy cards + thumbnails, boosted Tom Bombadil documentary (`Jk752IYkGPs`), `/giveaways` → `/giveaway` `301` redirect (`run_worker_first`), and email-only giveaway entry (optional `@handle`).
3. **TikTok Part VI Short CAPTCHA & Bluesky Email Verification (Manual One-Click Actions Remaining):** Clear the one-time bot-check CAPTCHA on TikTok Studio (`@chroniclesofardatv`, Short already 100% uploaded & captioned) and click the verification link in `karsten.haldan@gmail.com` for Bluesky.
