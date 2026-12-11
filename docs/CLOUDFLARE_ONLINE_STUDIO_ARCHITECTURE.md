# MovieTime Studio Online Architecture (Cloudflare + R2 + Local Mac & Windows GPU Workers)

**Goal:** Run the **entire MovieTime Studio web control plane online** (e.g., `https://studio.chroniclesofarda.com`) accessible from anywhere (phone, office, laptop), store 100% of keyframes, shots, voice tracks, and rendered episodes in **Cloudflare R2** (S3-compatible, **$0 egress fees**), and let your **Mac M5 Max laptop** and **Windows RTX 3090 desktop** act purely as **zero-cost GPU & FFmpeg render workers**.

---

## 1. Is Cloudflare a Great Option? — YES (Best Cost & Speed Stack)

| Component | AWS Equivalent | Cloudflare Stack (Recommended) | Monthly Cost at Our Scale |
| :--- | :--- | :--- | :--- |
| **Media & Render Bucket** (Keyframes, MP4 shots, WAVs, Exports) | AWS S3 ($0.023/GB + **$0.09/GB egress!**) | **Cloudflare R2** (S3-compatible API + **$0.00 egress forever!**) | **$0/mo** first 10 GB, then **$0.015/GB/mo** (~$1.50/mo for 100 GB of 1080p episodes!) |
| **Studio Web App & API** (`studio.chroniclesofarda.com`) | EC2 / ECS / Vercel Pro ($20–$40/mo) | **Cloudflare Workers (OpenNext / Next.js)** on existing `chroniclesofarda.com` zone | **$0–$5/mo** (Workers Paid $5/mo unlocks huge CPU limits + Durable Objects) |
| **Studio Database** (Projects, Bible, Cast, Shots, Job Queue) | RDS Postgres ($25–$60/mo) | **Cloudflare D1 SQLite** (built-in) OR **Neon Postgres (Free Tier) + Cloudflare Hyperdrive** | **$0/mo** |
| **Private Studio Security** (Only YOU can open Studio!) | Custom Auth / Cognito | **Cloudflare Zero Trust Access** (Google / Email OTP login at the edge) | **$0/mo** (free up to 50 users) |
| **GPU Rendering & FFmpeg Assembly** | Cloud A100/H100 ($2–$4/hr!) | **Your Mac M5 Max + Windows RTX 3090 Companions** (Outbound Pull-Queue!) | **$0 GPU cost** (electricity only!) |

> **Why Cloudflare R2 crushes AWS S3 for video studios:** When your online NLE timeline previews 220 HD shots in your browser AND both your Mac and Windows desktop pull/push 1080p clips, AWS S3 egress fees quickly hit $30–$100+/mo. **Cloudflare R2 charges $0.00 for all downloads/streaming**, and uses standard AWS S3 SDK (`@aws-sdk/client-s3`) presigned URLs so workers upload gigabytes straight to R2 without passing video bytes through a Cloudflare Worker!

---

## 2. How the Hybrid Cloud-Control + Local-GPU Architecture Works (Zero Port Forwarding!)

```mermaid
flowchart LR
  U["You (Phone / Office / Laptop)<br/>https://studio.chroniclesofarda.com<br/>Protected by Cloudflare Access"] --> CF["Cloudflare Workers<br/>MovieTime Studio Control Plane<br/>(Next.js + D1/Neon DB + Job Queue)"]
  CF <-->|Presigned S3 URLs<br/>$0 Egress| R2["Cloudflare R2 Bucket<br/>movietime-studio-media<br/>Keyframes · Shots · Audio · Exports"]
  MAC["MacBook Pro M5 Max Companion<br/>(MLX Z-Image · LTX-2.3 · Kokoro · FFmpeg)<br/>Outbound HTTPS Poll"] -->|1. Claim next job| CF
  WIN["Windows Desktop RTX 3090 Companion<br/>(CUDA LTX · Wan 2.1 · FLUX · H3)<br/>Outbound HTTPS Poll"] -->|1. Claim next job| CF
  MAC <-->|2. Direct PUT/GET<br/>Presigned R2 URL| R2
  WIN <-->|2. Direct PUT/GET<br/>Presigned R2 URL| R2
```

### Why Outbound Pull-Queue Beats Incoming Connections
1. **Zero router port-forwarding & zero VPN:** Today, local Studio pushes `POST http://192.168.x.x:8787/render/video` over home Wi-Fi. Once Studio is online at `studio.chroniclesofarda.com`, your home firewall blocks incoming connections — so instead, **each Companion makes outbound HTTPS polling requests** (`POST https://studio.chroniclesofarda.com/api/workers/claim` with `Authorization: Bearer <WORKER_TOKEN>`).
2. **Automatic Load Balancing Across Laptop + Desktop:**
   - Queue 221 shots of Part V from your phone!
   - Windows RTX 3090 grabs Shot 1, Mac M5 Max grabs Shot 2, Windows grabs Shot 3... **both machines chew through the episode simultaneously at 2×–3× speed!**
   - If you close your MacBook lid to drive somewhere, the job leases expire cleanly after 10 min and your Windows RTX 3090 automatically picks up the rest!
3. **FFmpeg & Kokoro Assembly Also Runs on Your Workers:**
   - Cloudflare Workers (V8 isolates) don't run native `ffmpeg` binaries — which is actually ideal! When you click **Export Episode** or **Render Explainer** online, Studio queues an `assemble_episode` or `render_explainer` job, your Mac or Windows Companion downloads the shot MP4s from R2 (at **$0 egress**!), runs FFmpeg + Kokoro/Edge-TTS locally in seconds, and uploads the finished 1080p MP4 + `.srt` back to R2!

---

## 3. Exact 4-Step Migration Plan (Zero Downtime When Ready!)

1. **Create Cloudflare R2 Bucket (`movietime-studio-media`):**
   - Generate an R2 S3 API token + bind R2 to a custom media subdomain (or signed R2 URLs via `@aws-sdk/s3-request-presigner`).
   - Add a tiny storage adapter (`src/lib/storage.ts`) so `saveMedia()` / `mediaUrl()` transparently supports either `local` disk OR `r2` bucket (`STORAGE_DRIVER=r2`).
2. **Add Pull-Queue Job Table (`render_jobs`) + Worker Auth Token:**
   - Add `/api/workers/claim` (returns next pending `image`, `video`, `tts`, or `ffmpeg_assemble` job + presigned R2 GET/PUT URLs) and `/api/workers/complete` (marks shot `ready` with its R2 key!).
   - Companion v1.4.0 already has `worker_token` and HTTPS `studio_url` support built in — adding the 40-line pull-loop makes BOTH Mac and Windows workers cloud-native immediately!
3. **Deploy MovieTime Studio to `https://studio.chroniclesofarda.com`:**
   - Deploy via `@opennextjs/cloudflare` (already using your active Cloudflare account `chroniclesofarda.com`) connected to Neon Postgres via Cloudflare Hyperdrive (keeps 100% of our existing Postgres SQL schema with zero rewrite!).
   - Put **Cloudflare Zero Trust Access** in front of `studio.chroniclesofarda.com` (bypassing `/api/workers/*` which uses `Bearer <WORKER_TOKEN>`) so ONLY your email can open the UI.
4. **Sync Existing Local Media to R2 (One Command):**
   - `rclone copy "data/projects" r2:movietime-studio-media/projects` — uploads Parts I–IV keyframes, continuity sheets & clips once, and from that moment forward your entire Studio lives in the cloud!
