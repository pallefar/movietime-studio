# MovieTime Studio & Chronicles of Arda — Cross-Machine Continuity Handoff

> **Repository:** **`pallefar/movietime-studio`** (`https://github.com/pallefar/movietime-studio`, branch `main`)
> **Updated:** **2026-12-14 (23:10 CET)**
> Run `git pull origin main`, read this `handoff.md`, and check `docs/blueprints/` for strategic context.

---

## 1. Architecture, Rules & Locked Decisions

1. **Dual-Host Production Fleet (`Mac M5 Max 36 GB` + `Windows RTX 3090 24 GB`):**
   - **Companion App (`v2.10.37`, `companion-gpu-worker/`):**
     - **Mac M5 Max (`http://127.0.0.1:8789`):** Native Apple Silicon MLX via `Tongyi-MAI/Z-Image-Turbo` (`10.7–12.6s` per `1024×576` plate) and persistent warm `mlx_warm_worker.py` (`dgrauet/ltx-2.3-mlx-q4`, resident on 32 GB+ Macs, `--no-audio`, **`50.2s` warm per 3.1s beat vs `69s` cold CLI**).
     - **Windows RTX 3090 (`http://192.168.1.206:8789` / `--worker cloud`):** Pulls `v2.10.37` via `git pull` or `/api/workers/companion-bundle`; handles CUDA `FLUX.1-dev` + `MiniMax-H3-GGUF` + `LTX-Video-0.9.7-distilled` (`31–33s` warm per beat).
     - **Async CPU Per-Scene Video Assembly (`v2.10.37`, Mac + Windows):** Companion `POST /scenes/assemble` + `scripts/produce_episode_rtx3090.mjs` (`--batch-size 0` full-scene sweep by default) stitch finished shots asynchronously on CPU (`ThreadPoolExecutor`) with **0 GB VRAM impact**, building `data/projects/5c5af5a5-878c-466f-b648-4421502771f7/scenes/ep{N}_scene_{XX}.mp4` immediately after each scene completes while the GPU stays busy on the next scene.
2. **Animated Book Series Canon Rule (*The Silmarillion Illustrated*, Parts 1–9):**
   - Strictly preserve locked canon narrator/character dialogue (`dlg_*.wav` untouched).
   - Series characters remain isolated to the book series (explainer/avatar characters live separately).
3. **Explainers & Non-Book Videos:**
   - Stills: `black-forest-labs/FLUX.1-dev` (`1280×720`) | Motion: `unsloth/MiniMax-H3-GGUF` (`Q4_K`, RTX 3090) | Audio: Mandatory dual-track sidechain-ducked broadcast mix (`stream 0:a:0` master, `0:a:1` narration, `0:a:2` SFX).
4. **Public Repo Security Rule (`https://github.com/pallefar/movietime-studio` is PUBLIC):**
   - **NEVER commit** `companion_config.json`, `companion_secrets.json`, `youtube_token.json`, `client_secret*.json`, `.env*`, `.dev.vars`, or any API keys/tokens.

---

## 2. Live Infrastructure

| Service | Live URL / Identifier | Location in Repo |
|---|---|---|
| **GitHub Monorepo** | `https://github.com/pallefar/movietime-studio` (`main`) | Root |
| **Production Website** | `https://chroniclesofarda.com` (CF Worker `chronicles-of-arda`, D1 `chronicles-of-arda-db`) | `chronicles-of-arda-web/` |
| **Cloud Studio** | `https://studio.chroniclesofarda.com` (CF Worker `movietime-studio-cloud`, D1 `movietime-studio-db`, R2 `movietime-studio-media`, `youtube_oauth` synced) | `studio-cloud/` |
| **Shopify Merch Store** | `https://shop.chroniclesofarda.com` (`15% OFF` code `ARDA15`) | Linked across site + descriptions |
| **Local MovieTime Studio** | `http://127.0.0.1:3100` (Next.js + Postgres `movietime`, Project `5c5af5a5-878c-466f-b648-4421502771f7`, never kill port `3100`) | `src/` |
| **Companion App** | **`v2.10.37`** (Warm Apple MLX `mlx_warm_worker.py` + Async CPU `/scenes/assemble` + Debug Hub + Auto-Start Local Studio + Always-In-Sync) | `companion-gpu-worker/` |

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
- **Part VI — *Túrin Turambar — The Children of Húrin* (Full Canonical `100.1-min` Edition, `153` shots, `150/153` locked `dlg_*.wav` audio):**
  - **Actively rendering on Mac M5 Max (`http://127.0.0.1:8789`, `v2.10.37` Warm MLX + `--batch-size 0` Async Scene CPU Assembly).** Scene 1 + early Scene 3 shots complete; resumes cleanly with zero lost progress across restarts.

### B. Explainers + *Children of Húrin* 12-Min Visual Summary (`10/10` LIVE PUBLIC + Syndicated)
- **Explainer 1 (*Morgoth: Sauron's Master*):** https://youtu.be/L0cgsva3dyw · Short: https://youtube.com/shorts/j7IhONh56S8 *(Deep Lore Playlist `PLXs1P-8SUDP8`)*
- **Explainer 2 (*7 Ancient Beings Older Than Sauron*):** https://youtu.be/WDzWglZf7aI · Short: https://youtube.com/shorts/lIwYZNbnqN0 *(`PLXs1P-8SUDP8`)*
- **Explainer 3 (*Untold 8,000-Year Life of Galadriel*):** https://youtu.be/z0isUVqBGqI · Short: https://youtube.com/shorts/6P-M1Iaan0I *(`PLXs1P-8SUDP8`)*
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
# Sync latest repo & Companion v2.10.37
git pull origin main

# Run / resume Part VI (full-scene batches + async CPU per-scene master videos)
# On Mac M5 Max (Warm MLX):
NO_PROXY=127.0.0.1,localhost node scripts/produce_episode_rtx3090.mjs --episode 6 --worker http://127.0.0.1:8789 --video-model dgrauet/ltx-2.3-mlx-q4 --width 768 --height 448 --batch-size 0

# On Windows RTX 3090 (CUDA LTX-Video-0.9.7-distilled):
node scripts/produce_episode_rtx3090.mjs --episode 6 --worker http://127.0.0.1:8789 --batch-size 0

# Sync all live ecosystem links & storyboard QA to Cloud Studio
env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy local_engines/kokoro-venv/bin/python3 scripts/sync_ecosystem_to_cloud.py
```

---

## 5. Open Follow-Up Backlog

1. **Part VI Canonical `100.1-min` Trilogy Packaging & Upload:** Once Part VI finishes on Mac M5 Max (`+ Windows RTX 3090` if split), package into Part 6A / 6B / 6C (all scene masters will already be stitched under `data/projects/.../scenes/`) and publish publicly to YouTube (`PLZKDzNUQJEVY`).
2. **Bluesky Verification (`@chroniclesofardatv.bsky.social`):** Click the 1-time email verification link sent to `karsten.haldan@gmail.com` to unlock Bluesky ATProto auto-posting.
3. **Production Website Refresh (`chronicles-of-arda-web/`):** Sync `src/lib/content.ts` with Part 5A/5B/5C + Explainers + Children of Húrin 12-Min links and run `wrangler deploy`.
