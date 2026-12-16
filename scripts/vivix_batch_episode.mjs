#!/usr/bin/env node
/**
 * MovieTime Studio — Vivix W1.2 + A1 Smart Cinema Episode Runner & Flow Planner
 *
 * Implements 5 optimized Vivix flows per docs.vivix.ai:
 *   1. A1-LipSync        : Character dialogue shots (non-Narrator speaking) -> Vivix-A1 multi-segment a2v
 *                          driven by locked canon dlg_*.wav (spends separate A-credits ledger!)
 *   2. W1.2-FirstLastKF  : Shots with >=2 rendered keyframes -> first_frame_image + last_frame_image ($0 ref fee!)
 *   3. W1.2-ChainFrame   : >15s shots with 1 anchor keyframe -> extracts exact terminal PNG frame of seg k
 *                          to anchor seg k+1 as first_frame_image (unbroken 30-45s continuous camera!)
 *   4. W1.2-Multimodal   : Shots without pre-rendered keyframes -> passes up to 5 locked character/location
 *                          plates via ref_images with explicit index binding ("Image 1 defines...")
 *   5. Native 9:16 Shorts: Pass --aspect 9:16 to generate true vertical framing natively in Vivix W1.2
 *
 * Usage:
 *   # Step 1: Safe pre-flight cost & flow plan (spends 0 credits!)
 *   node scripts/vivix_batch_episode.mjs --episode 8 --dry-run
 *
 *   # Step 2: Pilot test on 2 shots first
 *   node scripts/vivix_batch_episode.mjs --episode 8 --shots 1-2 --res 1080p --model vivix-w1.2
 *
 *   # Step 3: Full episode run with credit guardrail
 *   node scripts/vivix_batch_episode.mjs --episode 8 --res 1080p --model vivix-w1.2 --max-credits 8000
 */
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import pg from "pg";

const execFileAsync = promisify(execFile);
const { Pool } = pg;

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DATA_DIR = path.join(ROOT, "data");
const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const PROJ_DIR = path.join(DATA_DIR, "projects", PROJECT_ID);
const CACHE_PATH = path.join(DATA_DIR, ".vivix_upload_cache.json");
const UA = "MovieTime-Vivix-FlowRunner/2.11";
const CREDIT_USD = 0.003;

const RATES = {
  "vivix-w1.2": { "720p": 0.005, "1080p": 0.01, "1440p": 0.015 },
  "vivix-w1.2-auto": { "720p": 0.009, "1080p": 0.019, "1440p": 0.0285 },
  "vivix-w1.2-fast": { "720p": 0.016, "1080p": 0.03, "1440p": 0.045 },
  "vivix-w1.2-ultrafast": { "720p": 0.028, "1080p": 0.04, "1440p": 0.06 },
};

function loadDotEnv() {
  const envPath = path.join(ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const idx = trimmed.indexOf("=");
    const k = trimmed.slice(0, idx).trim();
    const v = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}
loadDotEnv();

const FLOW_PRESETS = {
  silmarillion_canon_hybrid: {
    desc: "Canon Cinema Hybrid (1080p First+Last KF · $0 ref fee · Locked Canon Audio)",
    model: "vivix-w1.2", res: "1080p", aspect: "16:9", mode: "first_last_frame", peMode: "enhanced", audioMode: "replace", maxCredits: 5000,
  },
  silmarillion_budget_720p: {
    desc: "Full-Episode Economy Cinema (720p -> 1080p Lanczos · Fits 10k W Balance)",
    model: "vivix-w1.2", res: "720p", aspect: "16:9", mode: "auto", peMode: "enhanced", audioMode: "replace", maxCredits: 7000,
  },
  viral_shorts_9x16_loop: {
    desc: "Native 9:16 Vertical Shorts & Seamless Loops (1080p · Ducked Native Ambience)",
    model: "vivix-w1.2", res: "1080p", aspect: "9:16", mode: "seamless_loop", peMode: "enhanced", audioMode: "duck", maxCredits: 2000,
  },
  dialogue_lipsync_a1: {
    desc: "Multi-Speaker Lip-Sync Character Drama (Vivix-A1 · Separate 9k A-Credits)",
    model: "vivix-w1.2", res: "720p", aspect: "16:9", mode: "avatar_a1", peMode: "enhanced", audioMode: "keep", maxCredits: 3000,
  },
  fast_storyboard_multimodal: {
    desc: "Direct Cast-Ref Flow (Skip Local Keyframes · Up to 5 Locked Portraits)",
    model: "vivix-w1.2", res: "1080p", aspect: "16:9", mode: "multimodal_refs", peMode: "enhanced", audioMode: "replace", maxCredits: 4000,
  },
  hero_2k_showcase: {
    desc: "Hero 2K Cinema & Trailer Showcase (Native 1440p 2K · Ducked Spatial Ambience)",
    model: "vivix-w1.2", res: "1440p", aspect: "16:9", mode: "first_last_frame", peMode: "enhanced", audioMode: "duck", maxCredits: 3000,
  },
};

function parseArgs() {
  const args = process.argv.slice(2);
  if (args.includes("--list-flows")) {
    console.log("\n=== Recommended Vivix W1.2 + A1 Production Flows ===");
    for (const [id, p] of Object.entries(FLOW_PRESETS)) {
      console.log(`  --flow ${id.padEnd(28)} | ${p.model} @ ${p.res} (${p.aspect}) | mode=${p.mode} | ${p.desc}`);
    }
    console.log("");
    process.exit(0);
  }
  const get = (flag, def = "") => {
    const i = args.indexOf(flag);
    return i >= 0 && args[i + 1] ? args[i + 1] : def;
  };
  const flowId = get("--flow", "");
  const preset = flowId ? FLOW_PRESETS[flowId] : null;
  if (flowId && !preset) {
    throw new Error(`Unknown --flow "${flowId}". Valid flows: ${Object.keys(FLOW_PRESETS).join(", ")}`);
  }
  return {
    flowId: flowId || "custom",
    episode: Number(get("--episode", "7")),
    shotsSpec: get("--shots", ""),
    model: get("--model", preset?.model || "vivix-w1.2"),
    res: get("--res", preset?.res || "1080p"),
    aspect: get("--aspect", preset?.aspect || "16:9"),
    peMode: get("--pe", preset?.peMode || "enhanced"),
    mode: get("--mode", preset?.mode || "auto"),
    audioMode: get("--audio-mode", preset?.audioMode || "replace"),
    useA1: !args.includes("--no-a1"),
    chainLastFrame: !args.includes("--no-chain"),
    maxCredits: Number(get("--max-credits", String(preset?.maxCredits || 5000))),
    concurrency: Math.max(1, Math.min(8, Number(get("--concurrency", "3")))),
    dryRun: args.includes("--dry-run"),
    force: args.includes("--force"),
    baseUrl: (process.env.VIVIX_BASE_URL || "https://api.vivix.ai").replace(/\/+$/, ""),
    apiKey: (process.env.VIVIX_API_KEY || "").trim(),
  };
}

function parseShotRange(spec) {
  if (!spec) return null;
  const set = new Set();
  for (const part of spec.split(",")) {
    const p = part.trim();
    if (p.includes("-")) {
      const [a, b] = p.split("-").map(Number);
      for (let x = a; x <= b; x++) set.add(x);
    } else if (p) {
      set.add(Number(p));
    }
  }
  return set;
}

function isHeavyAction(text) {
  return /\b(battle|clash|swordfight|charging army|siege|dragon attack|balrog|storm of arrows|duel|horde|armies collide)\b/i.test(text || "");
}

function planSegments(totalSec, heavyAction = false) {
  const maxSeg = heavyAction ? 8 : 15;
  const clamped = Math.max(5, Math.ceil(totalSec));
  if (clamped <= maxSeg) return [clamped];
  const count = Math.ceil(clamped / maxSeg);
  const base = Math.floor(clamped / count);
  const rem = clamped - base * count;
  return Array.from({ length: count }, (_, i) =>
    Math.max(5, Math.min(maxSeg, base + (i < rem ? 1 : 0)))
  );
}

function detectMime(absPath) {
  const fd = fs.openSync(absPath, "r");
  const h = Buffer.alloc(32);
  try { fs.readSync(fd, h, 0, 32, 0); } finally { fs.closeSync(fd); }
  if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) return { mime: "image/png", ext: ".png", kind: "image" };
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return { mime: "image/jpeg", ext: ".jpg", kind: "image" };
  if (h.subarray(0, 4).toString("ascii") === "RIFF") {
    const f = h.subarray(8, 12).toString("ascii");
    if (f === "WEBP") return { mime: "image/webp", ext: ".webp", kind: "image" };
    if (f === "WAVE") return { mime: "audio/wav", ext: ".wav", kind: "audio" };
  }
  if (h.subarray(0, 3).toString("ascii") === "ID3" || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0)) return { mime: "audio/mpeg", ext: ".mp3", kind: "audio" };
  return { mime: "video/mp4", ext: ".mp4", kind: "video" };
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function vivixJson(cfg, endpoint, opts = {}, retries = 4) {
  const url = `${cfg.baseUrl}${endpoint}`;
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        ...opts,
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          "User-Agent": UA,
          ...(opts.headers || {}),
        },
      });
    } catch (netErr) {
      if (attempt <= retries) {
        await sleep(Math.min(20, 2 ** attempt) * 1000);
        continue;
      }
      throw netErr;
    }
    const text = await res.text();
    let j = {};
    try { j = JSON.parse(text); } catch { j = { code: res.status, message: text.slice(0, 200) }; }
    const code = typeof j.code === "number" ? j.code : res.ok ? 0 : res.status;
    if (res.ok && code === 0) return j.data;
    const retryable = res.status === 429 || res.status >= 500 || [10008, 30006, 30008, 50001, 50003].includes(code);
    if (retryable && attempt <= retries) {
      const ra = Number(res.headers.get("retry-after") || 0);
      await sleep((ra > 0 ? ra : Math.min(30, 2 ** attempt)) * 1000);
      continue;
    }
    throw new Error(`Vivix ${endpoint} failed (http=${res.status}, code=${code}): ${j.message || res.statusText}`);
  }
}

let uploadCache = fs.existsSync(CACHE_PATH) ? JSON.parse(fs.readFileSync(CACHE_PATH, "utf-8")) : {};
function saveCache() {
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(uploadCache, null, 2), "utf-8");
}

async function uploadMedia(cfg, absPath, forcedKind) {
  const raw = fs.readFileSync(absPath);
  const sha = crypto.createHash("sha256").update(raw).digest("hex");
  const det = detectMime(absPath);
  const kind = forcedKind || det.kind;
  const key = `${cfg.baseUrl}:${kind}:${sha}`;
  if (uploadCache[key]?.url) return uploadCache[key].url;

  const ep = kind === "image" ? "/v1/files/images" : kind === "audio" ? "/v1/files/audios" : "/v1/files/videos";
  const form = new FormData();
  form.append("file", new Blob([raw], { type: det.mime }), `${path.basename(absPath, path.extname(absPath))}${det.ext}`);
  const data = await vivixJson(cfg, ep, { method: "POST", body: form });
  if (!data?.url) throw new Error(`Vivix upload ${ep} returned no url`);
  uploadCache[key] = { url: data.url, fileId: data.file_id, uploadedAt: new Date().toISOString() };
  saveCache();
  return data.url;
}

async function getAudioDuration(wavPath) {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1", wavPath,
    ]);
    return Math.max(0.5, parseFloat(stdout.trim()) || 4);
  } catch {
    return 4;
  }
}

async function extractLastFrame(mp4Path, outPng) {
  await execFileAsync("ffmpeg", ["-y", "-sseof", "-0.12", "-i", mp4Path, "-frames:v", "1", "-q:v", "2", outPng]);
  return outPng;
}

async function downloadMedia(url, outMp4) {
  fs.mkdirSync(path.dirname(outMp4), { recursive: true });
  if (/\.m3u8(\?|$)/i.test(url)) {
    await execFileAsync("ffmpeg", ["-y", "-i", url, "-c", "copy", "-bsf:a", "aac_adtstoasc", "-movflags", "+faststart", outMp4]);
    return;
  }
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`Download failed HTTP ${r.status}`);
  fs.writeFileSync(outMp4, Buffer.from(await r.arrayBuffer()));
}

function cleanText(s) {
  return String(s || "")
    .replace(/\[HERO MOTION\]/gi, "")
    .replace(/\b(title card|text overlay|opening title|credits|subtitle|watermark|typography|caption|lettering)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function classifyShot(cfg, sh, kfsOnDisk, refPlates, wavPaths, targetDur) {
  const dlg = Array.isArray(sh.dialogue_json) ? sh.dialogue_json : [];
  const hasCharacterSpeaking = dlg.some((d) => d.characterName && d.characterName !== "Narrator");
  const isCloseOrMed = /close|medium|over-the-shoulder/i.test(sh.shot_type || "");

  // Decide optimal flow
  let flow = cfg.mode;
  if (flow === "auto") {
    if (cfg.useA1 && hasCharacterSpeaking && isCloseOrMed && wavPaths.length > 0 && (kfsOnDisk[0] || refPlates[0])) {
      flow = "avatar_a1";
    } else if (kfsOnDisk.length >= 2) {
      flow = "first_last_frame";
    } else if (kfsOnDisk.length === 1) {
      flow = targetDur > 15 && cfg.chainLastFrame ? "chain_last_frame" : "first_frame";
    } else if (refPlates.length > 0) {
      flow = "multimodal_refs";
    } else {
      flow = "text_only";
    }
  }

  const heavy = isHeavyAction(`${sh.action_prompt || ""} ${sh.compiled_prompt || ""}`);
  const segs = flow === "avatar_a1" ? [Math.ceil(targetDur)] : planSegments(targetDur, heavy);
  const totalSec = segs.reduce((a, b) => a + b, 0);

  if (flow === "avatar_a1") {
    const estA = Math.ceil(totalSec * 5);
    return { flow, segs, totalSec, ledger: "A", credits: estA, usd: estA * CREDIT_USD };
  }

  const rate = (RATES[cfg.model] || RATES["vivix-w1.2"])[cfg.res] || 0.01;
  const baseUsd = totalSec * rate;
  const refUsd = flow === "multimodal_refs" ? 0.015 * segs.length : 0;
  const usd = baseUsd + refUsd;
  return { flow, segs, totalSec, ledger: "W", credits: Number((usd / CREDIT_USD).toFixed(1)), usd };
}

async function muxFinalShot(segMp4s, wavPaths, outVideo, outProxy, targetDur, audioMode) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vivix_mux_"));
  try {
    const concatTxt = path.join(tmpDir, "concat.txt");
    fs.writeFileSync(concatTxt, segMp4s.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n") + "\n");

    const args = ["-y", "-f", "concat", "-safe", "0", "-i", concatTxt];
    const hasWavs = wavPaths.length > 0 && audioMode !== "keep";

    if (hasWavs) {
      const subF = [];
      const labels = [];
      wavPaths.forEach((w, i) => {
        args.push("-i", w);
        const idx = i + 1;
        subF.push(
          i > 0
            ? `[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=400|400[v${i}]`
            : `[${idx}:a]aresample=48000,aformat=channel_layouts=stereo[v${i}]`
        );
        labels.push(`[v${i}]`);
      });
      const concatAud = labels.length > 1 ? `${labels.join("")}concat=n=${labels.length}:v=0:a=1[vall]` : `${labels[0]}anull[vall]`;
      const vFilter = `[0:v]scale=1920:1080:flags=lanczos:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,split=2[v1080][v720in];[v720in]scale='min(1280,iw)':-2[v720]`;
      const aFilter =
        audioMode === "duck"
          ? `${concatAud};[vall]adelay=250|250,highpass=f=80,loudnorm=I=-15:TP=-1.5:LRA=9,asplit=2[vo_mix][vo_key];[0:a]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-31:TP=-6:LRA=11,volume=0.45[sfx_in];[sfx_in][vo_key]sidechaincompress=threshold=0.015:ratio=8:attack=15:release=350:makeup=1[sfx_duck];[vo_mix][sfx_duck]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.92,apad,asplit=2[a1080][a720]`
          : `${concatAud};[vall]adelay=250|250,highpass=f=80,loudnorm=I=-15:TP=-1.5:LRA=9,alimiter=limit=0.92,apad,asplit=2[a1080][a720]`;

      args.push(
        "-filter_complex", `${vFilter};${subF.join(";")};${aFilter}`,
        "-map", "[v1080]", "-map", "[a1080]", "-t", String(targetDur),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart", outVideo,
        "-map", "[v720]", "-map", "[a720]", "-t", String(targetDur),
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-g", "12", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", outProxy
      );
    } else {
      args.push(
        "-filter_complex",
        `[0:v]scale=1920:1080:flags=lanczos:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,split=2[v1080][v720in];[v720in]scale='min(1280,iw)':-2[v720]`,
        "-map", "[v1080]", "-map", "0:a?", "-t", String(targetDur),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart", outVideo,
        "-map", "[v720]", "-map", "0:a?", "-t", String(targetDur),
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-g", "12", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", outProxy
      );
    }

    fs.mkdirSync(path.dirname(outVideo), { recursive: true });
    fs.mkdirSync(path.dirname(outProxy), { recursive: true });
    await execFileAsync("ffmpeg", args);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runShotVivix(cfg, sh, sc, loc, chars, kfsOnDisk, refPlates, wavPaths, targetDur, plan) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `vivix_sh_${sh.shot_number}_`));
  try {
    const segMp4s = [];
    const baseDesc = cleanText(sh.action_prompt || sh.compiled_prompt || sc.heading);
    const locDesc = loc ? cleanText(`${loc.name}: ${loc.description}, ${loc.lighting_mood}`) : "";

    if (plan.flow === "avatar_a1") {
      const seed = kfsOnDisk[0] || refPlates[0];
      const w = cfg.aspect === "9:16" ? 672 : 1280;
      const h = cfg.aspect === "9:16" ? 1280 : 672;
      const normImg = path.join(tmpDir, "a1_first.png");
      await execFileAsync("ffmpeg", ["-y", "-i", seed, "-vf", `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`, "-frames:v", "1", normImg]);
      const frameUrl = await uploadMedia(cfg, normImg, "image");
      const audUrls = await Promise.all(wavPaths.slice(0, 10).map((p) => uploadMedia(cfg, p, "audio")));

      const prompt = `One continuous cinematic character performance: ${baseDesc.slice(0, 600)}. Natural lip sync, subtle breathing, expressive eyes, steady mythic lighting, zero on-screen text.`;
      const body = {
        model: "vivix-a1",
        first_frame_image: frameUrl,
        resolution: "720p",
        video_ratio: cfg.aspect,
      };
      if (audUrls.length === 1) {
        body.prompt = prompt;
        body.audio = audUrls[0];
      } else {
        const segments = [];
        audUrls.forEach((aUrl, i) => {
          if (i > 0) segments.push({ mode: "a2v", prompt: "The character listens intently with calm breathing.", duration_ms: 400 });
          segments.push({ mode: "a2v", prompt, audio_url: aUrl });
        });
        body.segments = segments.slice(0, 20);
      }

      const sub = await vivixJson(cfg, "/v1/videos/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const vidId = sub?.video_id;
      if (!vidId) throw new Error(`Vivix A1 submit returned no video_id: ${JSON.stringify(sub)}`);
      let purl = "";
      for (let i = 0; i < 140; i++) {
        await sleep(4500);
        const st = await vivixJson(cfg, `/v1/videos/generations/${encodeURIComponent(vidId)}`, { method: "GET" });
        const it = st?.items?.[0];
        if (!it) continue;
        if (it.status === "succeeded" && it.playback_url) { purl = it.playback_url; break; }
        if (it.status === "failed" || it.status === "timeout") throw new Error(`A1 failed: ${it.watch_error}`);
      }
      if (!purl) throw new Error("Vivix A1 timed out");
      const outSeg = path.join(tmpDir, "a1.mp4");
      await downloadMedia(purl, outSeg);
      segMp4s.push(outSeg);
      // Keep A1 lip-synced audio!
      const outVideo = path.join(PROJ_DIR, "videos", `shot_${sh.id}.mp4`);
      const outProxy = path.join(PROJ_DIR, "proxies", `proxy_${sh.id}.mp4`);
      await muxFinalShot(segMp4s, wavPaths, outVideo, outProxy, targetDur, "keep");
      return { outVideo, outProxy };
    }

    // W1.2 flows (5..15s segments)
    const shouldChain = plan.flow === "chain_last_frame" || (plan.segs.length > 1 && cfg.chainLastFrame && plan.flow !== "multimodal_refs" && kfsOnDisk.length < plan.segs.length + 1);
    if (shouldChain) {
      let curStart = kfsOnDisk[0] || refPlates[0] || null;
      for (let i = 0; i < plan.segs.length; i++) {
        const dur = plan.segs[i];
        const isLast = i === plan.segs.length - 1;
        const endKf = isLast && kfsOnDisk.length >= 2 ? kfsOnDisk[kfsOnDisk.length - 1] : null;
        const firstUrl = curStart ? await uploadMedia(cfg, curStart, "image") : null;
        const lastUrl = endKf ? await uploadMedia(cfg, endKf, "image") : null;
        const prompt = `One continuous shot${lastUrl ? " moving smoothly from the opening frame to land on the closing frame" : ""}: ${baseDesc.slice(0, 700)}. ${locDesc.slice(0, 300)}. Steady ${sh.camera_move || "slow push-in"} camera, 65mm film grain, rock-steady faces and wardrobe, zero text, no subtitles, no jump cuts. Beat ${i + 1}/${plan.segs.length}.`;
        const job = { prompt, duration: dur, aspect_ratio: cfg.aspect, resolution: cfg.res, output_format: "mp4" };
        if (firstUrl) job.first_frame_image = firstUrl;
        if (lastUrl) job.last_frame_image = lastUrl;

        const sub = await vivixJson(cfg, "/v1/videos/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: cfg.model, pe_mode: cfg.peMode, seed: 200000 + sh.shot_number * 31 + i, jobs: [job] }),
        });
        const jid = sub?.results?.[0]?.job_id;
        if (!jid) throw new Error(`Vivix W1.2 returned no job_id`);
        let vurl = "";
        for (let p = 0; p < 150; p++) {
          await sleep(4000);
          const st = await vivixJson(cfg, `/v1/videos/jobs/${encodeURIComponent(jid)}`, { method: "GET" });
          if (st?.status === "succeeded" && st.video_url) { vurl = st.video_url; break; }
          if (st?.status === "failed") throw new Error(`W1.2 ${jid} failed: ${JSON.stringify(st.error)}`);
        }
        if (!vurl) throw new Error(`W1.2 ${jid} timed out`);
        const segOut = path.join(tmpDir, `seg_${i}.mp4`);
        await downloadMedia(vurl, segOut);
        segMp4s.push(segOut);
        if (!isLast) {
          curStart = await extractLastFrame(segOut, path.join(tmpDir, `end_${i}.png`));
        }
      }
    } else {
      // Parallel batch submit + single batch-get poll!
      const refUrls = plan.flow === "multimodal_refs"
        ? await Promise.all(refPlates.slice(0, 5).map((p) => uploadMedia(cfg, p, "image")))
        : [];
      const kfUrls = plan.flow !== "multimodal_refs"
        ? await Promise.all(kfsOnDisk.map((p) => uploadMedia(cfg, p, "image")))
        : [];

      const jobIds = [];
      for (let i = 0; i < plan.segs.length; i++) {
        const dur = plan.segs[i];
        const job = { duration: dur, aspect_ratio: cfg.aspect, resolution: cfg.res, output_format: "mp4" };
        let prefix = "One continuous cinematic shot: ";
        if (plan.flow === "seamless_loop" && (kfUrls[0] || refUrls[0])) {
          const loopUrl = kfUrls[0] || refUrls[0];
          job.first_frame_image = loopUrl;
          job.last_frame_image = loopUrl;
          prefix = "One continuous seamless infinite loop starting from and returning smoothly to the exact opening frame, pose, and lighting: ";
        } else if (plan.flow === "multimodal_refs" && refUrls.length > 0) {
          job.ref_images = refUrls.map((url) => ({ url }));
          prefix =
            refUrls.length === 1
              ? "Image 1 defines the primary character appearance and style; keep unchanged. One continuous shot: "
              : `Image 1 defines the primary character; Images 2-${refUrls.length} define supporting figures and setting architecture; preserve all designs consistently. One continuous shot: `;
        } else if (plan.flow === "first_last_frame" && kfUrls.length >= 2) {
          const sIdx = Math.min(i, kfUrls.length - 2);
          const eIdx = Math.min(sIdx + 1, kfUrls.length - 1);
          job.first_frame_image = kfUrls[sIdx];
          job.last_frame_image = kfUrls[eIdx];
          prefix = "One continuous shot transitioning seamlessly from opening frame to closing frame: ";
        } else if (kfUrls.length > 0) {
          job.first_frame_image = kfUrls[Math.min(i, kfUrls.length - 1)];
          prefix = "One continuous shot starting from the opening frame: ";
        }
        job.prompt = `${prefix}${baseDesc.slice(0, 700)}. ${locDesc.slice(0, 300)}. Steady ${sh.camera_move || "slow push-in"} camera, 65mm film look, rock-steady anatomy, no on-screen text, no captions, no jump cuts. Beat ${i + 1}/${plan.segs.length}.`;

        const sub = await vivixJson(cfg, "/v1/videos/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: cfg.model, pe_mode: cfg.peMode, seed: 200000 + sh.shot_number * 31 + i, jobs: [job] }),
        });
        jobIds.push(sub?.results?.[0]?.job_id);
      }

      const pending = new Set(jobIds);
      const urlMap = new Map();
      for (let p = 0; p < 150 && pending.size > 0; p++) {
        await sleep(4500);
        const batch = await vivixJson(cfg, "/v1/videos/jobs/batch-get", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ job_ids: Array.from(pending) }),
        });
        for (const it of batch?.items || []) {
          if (it.status === "succeeded" && it.video_url) {
            urlMap.set(it.job_id, it.video_url);
            pending.delete(it.job_id);
          } else if (it.status === "failed") {
            throw new Error(`W1.2 batch job ${it.job_id} failed: ${JSON.stringify(it.error)}`);
          }
        }
      }
      if (pending.size > 0) throw new Error(`Batch timed out with ${pending.size} pending`);
      for (let i = 0; i < jobIds.length; i++) {
        const segOut = path.join(tmpDir, `seg_${i}.mp4`);
        await downloadMedia(urlMap.get(jobIds[i]), segOut);
        segMp4s.push(segOut);
      }
    }

    const outVideo = path.join(PROJ_DIR, "videos", `shot_${sh.id}.mp4`);
    const outProxy = path.join(PROJ_DIR, "proxies", `proxy_${sh.id}.mp4`);
    await muxFinalShot(segMp4s, wavPaths, outVideo, outProxy, targetDur, cfg.audioMode);
    return { outVideo, outProxy };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  const cfg = parseArgs();
  if (!cfg.apiKey) throw new Error("VIVIX_API_KEY missing in environment / .env");

  const [balData, modelsData] = await Promise.all([
    vivixJson(cfg, "/v1/balance", { method: "GET" }),
    vivixJson(cfg, "/v1/models", { method: "GET" }),
  ]);
  const wAvail = Number((balData?.balances || []).find((b) => b.scope === "W")?.available || 0);
  const aAvail = Number((balData?.balances || []).find((b) => b.scope === "A")?.available || 0);
  console.log(`\n[Vivix Account] Models=${(modelsData?.models || []).length} | W-Credits=${wAvail.toLocaleString()} (~$${(wAvail * CREDIT_USD).toFixed(2)}) | A-Credits=${aAvail.toLocaleString()}`);

  const pool = new Pool({ connectionString: process.env.DATABASE_URL || "postgresql://movietime:movietime@localhost:5432/movietime" });
  try {
    const epRes = await pool.query(
      "SELECT id, episode_number, title FROM episodes WHERE project_id = $1 AND episode_number = $2",
      [PROJECT_ID, cfg.episode]
    );
    const ep = epRes.rows[0];
    if (!ep) throw new Error(`Episode ${cfg.episode} not found`);

    const [scRes, shRes, locRes, chRes] = await Promise.all([
      pool.query("SELECT * FROM scenes WHERE episode_id = $1 ORDER BY scene_number ASC", [ep.id]),
      pool.query("SELECT * FROM shots WHERE episode_id = $1 ORDER BY shot_number ASC", [ep.id]),
      pool.query("SELECT * FROM locations WHERE project_id = $1", [PROJECT_ID]),
      pool.query("SELECT * FROM characters WHERE project_id = $1", [PROJECT_ID]),
    ]);

    const scMap = new Map(scRes.rows.map((s) => [s.id, s]));
    const locMap = new Map(locRes.rows.map((l) => [l.id, l]));
    const chMap = new Map(chRes.rows.map((c) => [c.id, c]));
    const shotFilter = parseShotRange(cfg.shotsSpec);

    // Index all local character portrait PNG/JPGs across series_canon & part*_evolution so shots
    // without keyframes still lock real character reference plates automatically
    const localCharPlates = [];
    const charsRoot = path.join(PROJ_DIR, "characters");
    if (fs.existsSync(charsRoot)) {
      const walkChars = (dir) => {
        for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, ent.name);
          if (ent.isDirectory()) walkChars(full);
          else if (/\.(png|jpe?g|webp)$/i.test(ent.name)) {
            localCharPlates.push({ file: full, stem: ent.name.toLowerCase().replace(/[^a-z0-9]+/g, " ") });
          }
        }
      };
      walkChars(charsRoot);
    }

    const planned = [];
    const flowCounts = {};
    let totalWCr = 0;
    let totalACr = 0;
    let totalVivixClips = 0;
    let totalLtxBeatsEquiv = 0;
    let totalDurSec = 0;

    for (const sh of shRes.rows) {
      const sc = scMap.get(sh.scene_id);
      if (!sc || /CHAPTER CUT-OVER/i.test(sc.heading || "")) continue;
      if (shotFilter && !shotFilter.has(sh.shot_number)) continue;

      const dlg = Array.isArray(sh.dialogue_json) ? sh.dialogue_json : [];
      const wavPaths = dlg
        .map((d) => (d.audioPath ? path.join(DATA_DIR, String(d.audioPath).replace(/^\/+/, "")) : ""))
        .filter((p) => p && fs.existsSync(p));

      let targetDur = Number(sh.duration_sec || 8);
      if (wavPaths.length > 0) {
        let sum = 0;
        for (const w of wavPaths) sum += (await getAudioDuration(w)) + 0.4;
        const hasChar = dlg.some((d) => d.characterName && d.characterName !== "Narrator");
        targetDur = Number((sum + (hasChar ? 1.5 : 0.5)).toFixed(2));
      }

      const kfsOnDisk = (Array.isArray(sh.keyframes_json) ? sh.keyframes_json : [])
        .map((k) => (k.imagePath ? path.join(DATA_DIR, String(k.imagePath).replace(/^\/+/, "")) : ""))
        .filter((p) => p && fs.existsSync(p) && /\.(png|jpe?g|webp)$/i.test(p));

      const chIds = Array.isArray(sh.character_ids_json) ? sh.character_ids_json : [];
      const loc = locMap.get(sc.location_id);
      const refPlates = [];
      const addRef = (abs) => {
        if (abs && fs.existsSync(abs) && !refPlates.includes(abs)) refPlates.push(abs);
      };
      for (const cid of chIds) {
        const ch = chMap.get(cid);
        const refs = ch?.reference_images_json || {};
        const p = refs.front || refs.threeQuarter || refs.fullBody;
        if (p) addRef(path.join(DATA_DIR, String(p).replace(/^\/+/, "")));
        if (ch?.name) {
          const firstTok = ch.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/)[0];
          if (firstTok && firstTok.length >= 4) {
            const hit = localCharPlates.find((lp) => lp.stem.includes(firstTok));
            if (hit) addRef(hit.file);
          }
        }
      }
      // Also match mentioned characters in action_prompt / dialogue against local evolution plates
      if (refPlates.length < 3 && localCharPlates.length > 0) {
        const haystack = `${sh.action_prompt || ""} ${dlg.map((d) => d.text || "").join(" ")}`
          .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        for (const lp of localCharPlates) {
          const keyTok = lp.stem.trim().split(" ")[0];
          if (keyTok && keyTok.length >= 4 && haystack.includes(keyTok)) {
            addRef(lp.file);
            if (refPlates.length >= 4) break;
          }
        }
      }
      if (loc?.reference_image) {
        addRef(path.join(DATA_DIR, String(loc.reference_image).replace(/^\/+/, "")));
      }

      const plan = classifyShot(cfg, sh, kfsOnDisk, refPlates, wavPaths, targetDur);
      flowCounts[plan.flow] = (flowCounts[plan.flow] || 0) + 1;
      if (plan.ledger === "W") totalWCr += plan.credits;
      else totalACr += plan.credits;
      totalVivixClips += plan.segs.length;
      totalLtxBeatsEquiv += targetDur <= 5.2 ? 1 : Math.max(2, Math.ceil(targetDur / 4.7));
      totalDurSec += targetDur;

      planned.push({ sh, sc, loc, kfsOnDisk, refPlates, wavPaths, targetDur, plan });
    }

    console.log(`\n=== Vivix W1.2 + A1 Flow Plan: Part ${ep.episode_number} — ${ep.title} ===`);
    console.log(`Shots selected : ${planned.length} (${(totalDurSec / 60).toFixed(1)} min) | Model: ${cfg.model} @ ${cfg.res} (${cfg.aspect}) | pe_mode: ${cfg.peMode}`);
    console.log(`Flow breakdown : ${JSON.stringify(flowCounts)}`);
    console.log(`Cut reduction  : ${totalVivixClips} Vivix clips (5-15s) vs ~${totalLtxBeatsEquiv} LTX 4s beats (${(totalLtxBeatsEquiv / Math.max(1, totalVivixClips)).toFixed(1)}x fewer cuts!)`);
    console.log(`Est. W-Credits : ${totalWCr.toFixed(1)} (~$${(totalWCr * CREDIT_USD).toFixed(2)}) | Available: ${wAvail.toLocaleString()} W ${totalWCr <= wAvail ? "[OK]" : "[EXCEEDS BALANCE]"}`);
    console.log(`Est. A-Credits : ${totalACr.toFixed(1)} (~$${(totalACr * CREDIT_USD).toFixed(2)}) | Available: ${aAvail.toLocaleString()} A ${totalACr <= aAvail ? "[OK]" : "[EXCEEDS BALANCE]"}`);

    if (cfg.dryRun) {
      console.log("\n[Dry-Run] No credits spent. Pass without --dry-run (or add --shots 1-2 for a pilot) to render.\n");
      return;
    }

    if (totalWCr + totalACr > cfg.maxCredits) {
      throw new Error(`Estimated credits (${(totalWCr + totalACr).toFixed(1)}) exceed --max-credits ${cfg.maxCredits}. Use --shots or raise --max-credits.`);
    }

    let spentCr = 0;
    for (const item of planned) {
      console.log(`\n[Render] Part ${cfg.episode} Sc${item.sc.scene_number} Sh${item.sh.shot_number} | flow=${item.plan.flow} | segs=${JSON.stringify(item.plan.segs)}s | est=${item.plan.credits} ${item.plan.ledger}-cr`);
      const { outVideo, outProxy } = await runShotVivix(
        cfg, item.sh, item.sc, item.loc, chMap, item.kfsOnDisk, item.refPlates, item.wavPaths, item.targetDur, item.plan
      );
      spentCr += item.plan.credits;
      const relVid = path.relative(DATA_DIR, outVideo).replace(/\\/g, "/");
      const relProxy = path.relative(DATA_DIR, outProxy).replace(/\\/g, "/");
      await pool.query(
        "UPDATE shots SET video_path = $1, proxy_path = $2, status = 'ready', duration_sec = $3 WHERE id = $4",
        [relVid, relProxy, item.targetDur, item.sh.id]
      );
      console.log(`  [OK] Muxed 1080p24 + 720p proxy -> ${relVid} (cumulative est ~${spentCr.toFixed(1)} cr)`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error("[Vivix FlowRunner ERROR]", e.message || e);
  process.exit(1);
});
