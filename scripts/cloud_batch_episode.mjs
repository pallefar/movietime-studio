#!/usr/bin/env node
/**
 * Universal 24/7 Cloud Studio Batch Queue Feeder, Collector & Canon-Audio Muxer (Parts 5–9)
 * Designed for Windows RTX 3090 (`--backend nvidia_cuda`) or Dual-GPU (`--backend any`).
 *
 * Upgraded with v2.10.40–41 quality standards:
 *   - Character Evolution Gate (`ensure_episode_characters.py`) -> never touches `series_canon`
 *   - Zero-text nameplate/quote-free Keyframes (`Tongyi-MAI/Z-Image-Turbo`, 1024x576, 8 steps, autoQa=true)
 *   - Wordless pure-motion I2V prompts (`Lightricks/LTX-Video-0.9.7-distilled`, 896x512, <=4.0s anti-morphing cap)
 *   - Persistent per-beat cache (`data/projects/.../videos/beats/<shotId>/beat_<i>.mp4`) for surgical rerolls
 *   - 400ms natural inter-speaker dialogue pauses + single-pass 1080p24 (`cas=0.28`, timescale `12288`) + 720p proxy muxing
 *   - Strictly preserves every locked canon `dlg_*.wav` narrator & character voice file untouched!
 *
 * Examples:
 *   node scripts/cloud_batch_episode.mjs --episode 7 --backend nvidia_cuda --max-kf 300 --max-vid 120
 *   node scripts/cloud_batch_episode.mjs --episodes 7,8,9 --backend nvidia_cuda --watch --interval 45
 */
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(__dirname, "..");
const require = createRequire(path.join(WORKSPACE, "package.json"));
const { Pool } = require("pg");

const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const EPISODE_IDS = {
  5: "3edf4a79-e072-4768-96a1-07ce1772d199",
  6: "fff70e6b-7d76-4cbc-8b90-c8a2ebca280d",
  7: "f933471d-0802-4142-89aa-75f30f41538b",
  8: "603b44d7-365c-49d0-8bad-c63203f43fd2",
  9: "9cc1a339-aa91-4ba8-87da-ef0b1ab3cbc6",
};

const ERA_SETTINGS = {
  5: "First Age Beleriand medieval stone, timber, wool and ironwork",
  6: "First Age Beleriand ancient woodland, misty highlands, weathered stone and forged steel",
  7: "First Age Beleriand white marble citadels, Encircling Mountains, ancient starlit halls and volcanic warfields",
  8: "Second Age Númenor grand coastal marble architecture, cedar-and-gold sea-ships, ancient Mediterranean-style stone harbors",
  9: "Second and Third Age Middle-earth mithril forges of Eregion, autumn pine valleys, obsidian towers and volcanic slopes",
};

const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");

function loadToken() {
  const envTok = (process.env.WORKER_API_TOKEN || "").trim();
  if (envTok) return envTok;
  for (const rel of ["companion-gpu-worker/companion_secrets.json", "companion-gpu-worker/companion_config.json", ".env"]) {
    const p = path.join(WORKSPACE, rel);
    if (!fs.existsSync(p)) continue;
    const txt = fs.readFileSync(p, "utf-8");
    if (p.endsWith(".json")) {
      try {
        const d = JSON.parse(txt);
        const t = d.worker_token || d.cloud_token || d.api_token;
        if (t) return String(t).trim();
      } catch {}
    } else {
      const m = txt.match(/WORKER_API_TOKEN\s*=\s*['"]?([A-Za-z0-9_\-.]{16,})/);
      if (m) return m[1].trim();
    }
  }
  return "";
}

const TOKEN = loadToken();
const DATA_DIR = path.join(WORKSPACE, "data");
const PROJ_DIR = path.join(DATA_DIR, "projects", PROJECT_ID);
const KF_DIR = path.join(PROJ_DIR, "keyframes");
const VID_DIR = path.join(PROJ_DIR, "videos");
const BEATS_ROOT = path.join(VID_DIR, "beats");
const PROXY_DIR = path.join(PROJ_DIR, "proxies");

const FFMPEG_BIN = [
  path.join(WORKSPACE, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
  "ffmpeg",
].find((p) => p === "ffmpeg" || fs.existsSync(p));

const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : fallback;
}

const epListRaw = getArg("episodes", "") || getArg("episode", "7");
const EPISODES = epListRaw
  .split(",")
  .map((x) => Number(x.trim()))
  .filter((n) => EPISODE_IDS[n]);

if (EPISODES.length === 0) {
  console.error("ERROR: Pass --episode 7|8|9 or --episodes 7,8,9");
  process.exit(1);
}

const TARGET_BACKEND = getArg("backend", "nvidia_cuda");
const MAX_KF_ENQUEUE = Number(getArg("max-kf", "250"));
const MAX_VID_ENQUEUE = Number(getArg("max-vid", "100"));
const MAX_MUX_PER_PASS = Number(getArg("max-mux", "0"));
const IMAGE_MODEL = getArg("image-model", "Tongyi-MAI/Z-Image-Turbo");
const VIDEO_MODEL = getArg("video-model", "Lightricks/LTX-Video-0.9.7-distilled");
const WATCH_MODE = argv.includes("--watch");
const WATCH_INTERVAL_SEC = Math.max(15, Number(getArg("interval", "45")));
const DRY_RUN = argv.includes("--dry-run");
const SKIP_CHARACTERS = argv.includes("--skip-characters");
const AI_CUTOFF_MS = Date.parse(getArg("cutoff", "2026-12-16T00:00:00Z"));

if (!TOKEN && !DRY_RUN) {
  console.error("ERROR: WORKER_API_TOKEN is required.");
  process.exit(1);
}

for (const d of [KF_DIR, VID_DIR, BEATS_ROOT, PROXY_DIR]) fs.mkdirSync(d, { recursive: true });

function loadDbUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.join(WORKSPACE, ".env");
  if (fs.existsSync(envPath)) {
    const m = fs.readFileSync(envPath, "utf-8").match(/^DATABASE_URL=(.+)$/m);
    if (m) return m[1].trim().replace(/^['"]|['"]$/g, "");
  }
  return "postgresql://movietime:movietime@localhost:5432/movietime";
}

const pool = new Pool({ connectionString: loadDbUrl() });

const CAMERA_BEATS = [
  "Wide establishing mythic vista with balanced natural horizon and steady architecture",
  "Medium cinematic frame focused on central figures in authentic period attire and natural expression",
  "Intimate close-up portrait capturing quiet emotion, natural lighting on face, and woven fabric texture",
  "Dramatic low-angle heroic framing with volumetric shafts of sunlight cutting through mist",
  "Side-angle composition showing measured posture, atmospheric depth, and dramatic rim light",
  "Atmospheric wide tableau holding steady on figures and distant peaks under drifting clouds",
];

// Wordless pure-motion I2V prompts (v2.10.40): zero character/place names or narration text!
const WORDLESS_MOTION_BEATS = [
  "Subtle slow push-in motion, gentle wind rippling cloaks and hair, soft drifting atmospheric mist and light rays, characters hold natural steady breathing with subtle gaze, rock-steady anatomy, zero morphing.",
  "Gentle slow lateral camera drift across the scene, wind stirring foliage and banners, flickering torchlight or drifting embers in the air, calm realistic posture, zero face distortion.",
  "Intimate steady cinematic close-up motion, subtle breathing and micro-expression, soft shifting light across eyes and fabric, drifting dust motes, rock-steady facial geometry.",
  "Slow ascending atmospheric sweep, drifting clouds and rising mist over ancient stone, rippling water or floating ash, natural continuous motion, crisp silhouette preservation.",
  "Measured side-angle tracking drift, gentle cloth sway in breeze, shifting volumetric shadows and distant haze, steady natural human proportions.",
  "Calm wide tableau with subtle rolling fog, swaying distant trees, drifting sparks and serene atmospheric depth, completely stable framing.",
];

function cleanVisualPrompt(s) {
  return String(s || "")
    .replace(/["'“”‘’«»]/g, "")
    .replace(/\[HERO MOTION\]/gi, "")
    .replace(/\b(crane|dolly|gimbal|steadicam|camera|tripod|rig|35mm|65mm|anamorphic)\b/gi, "")
    .replace(/THEME\s+(INTRO|OUTRO)[^.,;]*/gi, "Opening mythic vista of ancient stone citadel and starlit valleys under rising dawn mist")
    .replace(/THE SILMARILLION ILLUSTRATED[^.,;]*/gi, "")
    .replace(/PART\s+[IVX0-9]+:[^.,;]*/gi, "")
    .replace(/CH(APTER)?\s+[IVX0-9]+(\s*·\s*SEQ\s*\d+\/\d+)?/gi, "")
    .replace(/\b(title card|text overlay|opening title|credits|subtitle|typography|nameplate|banner text|inscription|runes|caption|lettering|scroll text)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function splitNarrationIntoBeats(text, count) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean || count <= 1) return [clean];
  const sentences = clean.split(/(?<=[.!?;])\s+/).filter(Boolean);
  if (sentences.length >= count) {
    const out = [];
    const per = sentences.length / count;
    for (let i = 0; i < count; i++) {
      const start = Math.floor(i * per);
      const end = i === count - 1 ? sentences.length : Math.floor((i + 1) * per);
      out.push(sentences.slice(start, Math.max(start + 1, end)).join(" "));
    }
    return out;
  }
  const words = clean.split(" ");
  const out = [];
  const per = words.length / count;
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * per);
    const end = i === count - 1 ? words.length : Math.floor((i + 1) * per);
    out.push(words.slice(start, Math.max(start + 1, end)).join(" "));
  }
  return out;
}

function manifestPathFor(epNum) {
  return path.join(PROJ_DIR, `_part${epNum}_cloud_queue_manifest.json`);
}

function loadManifest(epNum) {
  const mp = manifestPathFor(epNum);
  if (fs.existsSync(mp)) {
    try { return JSON.parse(fs.readFileSync(mp, "utf-8")); } catch {}
  }
  return { kfJobs: {}, vidJobs: {}, wavDurCache: {} };
}

function saveManifest(epNum, m) {
  fs.writeFileSync(manifestPathFor(epNum), JSON.stringify(m, null, 2), "utf-8");
}

async function apiJson(route, opts = {}) {
  const res = await fetch(`${CLOUD_URL}${route}`, {
    method: opts.method || "GET",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "User-Agent": "MovieTime-Episode-Batch/2.10.41",
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = { raw: text.slice(0, 300) }; }
  if (!res.ok) throw new Error(`HTTP ${res.status} ${route}: ${parsed?.error || text.slice(0, 200)}`);
  return parsed;
}

async function tryDownloadR2(r2Key, outPath, minSize = 15_000) {
  const res = await fetch(`${CLOUD_URL}/api/r2/object/${r2Key}`, {
    headers: { Authorization: `Bearer ${TOKEN}`, "User-Agent": "MovieTime-Episode-Batch/2.10.41" },
  });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`R2 download HTTP ${res.status} for ${r2Key}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < minSize) return false;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  return true;
}

async function uploadR2(r2Key, filePath, contentType, title) {
  const qs = new URLSearchParams({ key: r2Key, projectId: PROJECT_ID, title });
  const res = await fetch(`${CLOUD_URL}/api/r2/upload?${qs.toString()}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": contentType,
      "User-Agent": "MovieTime-Episode-Batch/2.10.41",
    },
    body: fs.readFileSync(filePath),
  });
  if (!res.ok) throw new Error(`R2 upload HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return await res.json();
}

async function probeDuration(absPath) {
  try {
    await execFileAsync(FFMPEG_BIN, ["-i", absPath], { maxBuffer: 5 * 1024 * 1024 });
    return 0;
  } catch (err) {
    const out = String(err?.stderr || err?.stdout || "");
    const m = out.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (!m) return 0;
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + parseFloat(m[3]);
  }
}

async function runPool(items, concurrency, workerFn) {
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, async () => {
    while (idx < items.length) {
      const cur = items[idx++];
      await workerFn(cur);
    }
  });
  await Promise.all(workers);
}

async function fetchBatchJobStatuses(jobIds) {
  const out = {};
  for (let i = 0; i < jobIds.length; i += 250) {
    const chunk = jobIds.slice(i, i + 250);
    if (!chunk.length) continue;
    try {
      const res = await apiJson("/api/jobs/batch-status", { method: "POST", body: { jobIds: chunk } });
      Object.assign(out, res?.statuses || {});
    } catch {}
  }
  return out;
}

async function stitchAndMuxShot({ segPaths, wavPaths, targetDur, outVideoAbs, outProxyAbs }) {
  const concatFile = `${outVideoAbs}.concat.txt`;
  const tmpVideoAbs = `${outVideoAbs}.tmp.${process.pid}.mp4`;
  const tmpProxyAbs = `${outProxyAbs}.tmp.${process.pid}.mp4`;
  fs.writeFileSync(concatFile, segPaths.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"), "utf-8");
  const validWavs = wavPaths.filter((p) => p && fs.existsSync(p));
  const ffArgs = ["-y", "-f", "concat", "-safe", "0", "-i", concatFile];
  const vSplitFilter =
    "[0:v]scale=1920:1080:flags=lanczos:force_original_aspect_ratio=increase,crop=1920:1080,cas=0.28,fps=24,split=2[v1080][v720in];[v720in]scale='min(1280,iw)':-2[v720]";

  if (validWavs.length > 0) {
    const subFilters = [];
    const voiceLabels = [];
    validWavs.forEach((w, i) => {
      ffArgs.push("-i", w);
      const padTail = i < validWavs.length - 1 ? ",apad=pad_dur=0.40" : "";
      subFilters.push(`[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo${padTail}[v${i}]`);
      voiceLabels.push(`[v${i}]`);
    });
    const concatAudio =
      voiceLabels.length > 1
        ? `${voiceLabels.join("")}concat=n=${voiceLabels.length}:v=0:a=1[vall]`
        : `${voiceLabels[0]}anull[vall]`;
    ffArgs.push(
      "-filter_complex",
      [vSplitFilter, ...subFilters, concatAudio, "[vall]adelay=250|250,apad,asplit=2[a1080][a720]"].join(";"),
      "-map", "[v1080]", "-map", "[a1080]", "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
      "-video_track_timescale", "12288",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart", tmpVideoAbs,
      "-map", "[v720]", "-map", "[a720]", "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-g", "12", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", tmpProxyAbs
    );
  } else {
    ffArgs.push(
      "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-filter_complex", `${vSplitFilter};[1:a]asplit=2[a1080][a720]`,
      "-map", "[v1080]", "-map", "[a1080]", "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
      "-video_track_timescale", "12288",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart", tmpVideoAbs,
      "-map", "[v720]", "-map", "[a720]", "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-g", "12", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", tmpProxyAbs
    );
  }
  try {
    await execFileAsync(FFMPEG_BIN, ffArgs, { maxBuffer: 25 * 1024 * 1024 });
    fs.renameSync(tmpVideoAbs, outVideoAbs);
    fs.renameSync(tmpProxyAbs, outProxyAbs);
  } finally {
    try { if (fs.existsSync(concatFile)) fs.unlinkSync(concatFile); } catch {}
    try { if (fs.existsSync(tmpVideoAbs)) fs.unlinkSync(tmpVideoAbs); } catch {}
    try { if (fs.existsSync(tmpProxyAbs)) fs.unlinkSync(tmpProxyAbs); } catch {}
  }
}

async function processEpisode(epNum, basePriorityOffset = 0) {
  const epId = EPISODE_IDS[epNum];
  const manifest = loadManifest(epNum);
  manifest.wavDurCache = manifest.wavDurCache || {};
  const wavDurCache = manifest.wavDurCache;

  const getWavDurCached = async (absPath) => {
    try {
      const st = fs.statSync(absPath);
      const cacheKey = `${absPath}:${Math.round(st.mtimeMs)}`;
      if (typeof wavDurCache[cacheKey] === "number" && wavDurCache[cacheKey] > 0) return wavDurCache[cacheKey];
      const d = await probeDuration(absPath);
      wavDurCache[cacheKey] = d;
      return d;
    } catch {
      return 0;
    }
  };

  // Step 0: Character evolution check (idempotent, never touches locked series_canon)
  if (!SKIP_CHARACTERS && !manifest.characterEvolutionChecked && !DRY_RUN) {
    const evoScript = path.join(WORKSPACE, "scripts", "ensure_episode_characters.py");
    if (fs.existsSync(evoScript)) {
      try {
        const py = process.platform === "win32" ? "python" : "python3";
        const { stdout } = await execFileAsync(py, [evoScript, "--episode", String(epNum), "--backend", TARGET_BACKEND], {
          cwd: WORKSPACE,
          env: { ...process.env, WORKER_API_TOKEN: TOKEN, STUDIO_CLOUD_URL: CLOUD_URL },
          timeout: 120_000,
        });
        const ln = stdout.split(/\r?\n/).reverse().find((l) => l.startsWith("CHARACTER_EVOLUTION_RESULT:"));
        if (ln) {
          const evo = JSON.parse(ln.slice("CHARACTER_EVOLUTION_RESULT:".length));
          console.log(`[Part ${epNum} · Character Evolution] Ready=${evo.alreadyReadyCount}/${evo.totalPlanned}, Enqueued=${evo.enqueuedCount} -> ${TARGET_BACKEND}`);
          manifest.characterEvolutionChecked = new Date().toISOString();
          saveManifest(epNum, manifest);
        }
      } catch (e) {
        console.warn(`[Part ${epNum} · Character Evolution] Warning: ${e.message}`);
      }
    }
  }

  const [locRes, charRes, scRes, allShotsRes] = await Promise.all([
    pool.query("SELECT id, name, description, lighting_mood FROM locations WHERE project_id = $1", [PROJECT_ID]),
    pool.query("SELECT id, name, prompt_dna, wardrobe FROM characters WHERE project_id = $1", [PROJECT_ID]),
    pool.query("SELECT id, scene_number, heading, location_id FROM scenes WHERE episode_id = $1 ORDER BY scene_number", [epId]),
    pool.query("SELECT * FROM shots WHERE episode_id = $1 ORDER BY shot_number", [epId]),
  ]);

  if (!allShotsRes.rows.length) {
    console.log(`[Part ${epNum}] 0 shots in local PostgreSQL yet — waiting for part${epNum}_canon pull from Cloud Studio R2.`);
    return { epNum, totalShots: 0, shotsDone: 0, enqueuedKf: 0, enqueuedVid: 0, pendingCloud: 0 };
  }

  const locMap = new Map(locRes.rows.map((r) => [r.id, r]));
  const charMap = new Map(charRes.rows.map((r) => [r.id, r]));
  const shotsByScene = new Map();
  for (const row of allShotsRes.rows) {
    const list = shotsByScene.get(row.scene_id) || [];
    list.push(row);
    shotsByScene.set(row.scene_id, list);
  }

  // Step 1: Collect completed KFs & videos from R2 (pre-filtered by batch D1 status!)
  let collectedKf = 0;
  let collectedVid = 0;
  const pendingKfEntries = Object.entries(manifest.kfJobs || {}).filter(([, e]) => !e.done);
  const pendingVidEntries = Object.entries(manifest.vidJobs || {}).filter(([, e]) => !e.done);

  for (const [, entry] of pendingKfEntries) {
    if (entry.outAbs && fs.existsSync(entry.outAbs) && fs.statSync(entry.outAbs).size > 15_000) entry.done = true;
  }
  for (const [, entry] of pendingVidEntries) {
    if (entry.outAbs && fs.existsSync(entry.outAbs) && fs.statSync(entry.outAbs).size > 25_000) entry.done = true;
  }

  if (!DRY_RUN) {
    const allPendingIds = [
      ...pendingKfEntries.filter(([, e]) => !e.done).map(([, e]) => e.jobId),
      ...pendingVidEntries.filter(([, e]) => !e.done).map(([, e]) => e.jobId),
    ].filter(Boolean);
    const statusMap = allPendingIds.length > 0 ? await fetchBatchJobStatuses(allPendingIds) : {};

    // Clear failed/cancelled jobs so they auto-requeue cleanly
    for (const [k, entry] of pendingKfEntries) {
      const st = statusMap[entry.jobId]?.status;
      if (st === "failed" || st === "cancelled") {
        delete manifest.kfJobs[k];
      }
    }
    for (const [k, entry] of pendingVidEntries) {
      const st = statusMap[entry.jobId]?.status;
      if (st === "failed" || st === "cancelled") {
        delete manifest.vidJobs[k];
      }
    }

    const downloadKfList = Object.entries(manifest.kfJobs || {}).filter(([, e]) => {
      if (e.done) return false;
      const st = statusMap[e.jobId]?.status;
      return !st || st === "completed";
    });
    await runPool(downloadKfList, 20, async ([, entry]) => {
      const r2Key = `projects/${PROJECT_ID}/cloud_renders/${entry.jobId}.png`;
      try {
        if (await tryDownloadR2(r2Key, entry.outAbs, 15_000)) {
          entry.done = true;
          collectedKf++;
        }
      } catch {}
    });

    const downloadVidList = Object.entries(manifest.vidJobs || {}).filter(([, e]) => {
      if (e.done) return false;
      const st = statusMap[e.jobId]?.status;
      return !st || st === "completed";
    });
    await runPool(downloadVidList, 20, async ([, entry]) => {
      const r2Key = `projects/${PROJECT_ID}/cloud_renders/${entry.jobId}.mp4`;
      try {
        if (await tryDownloadR2(r2Key, entry.outAbs, 25_000)) {
          entry.done = true;
          collectedVid++;
        }
      } catch {}
    });
  }

  // Step 2: Scan all shots, build missing KF / video / mux lists
  const missingKfs = [];
  const missingVids = [];
  const muxTasks = [];
  let totalShots = 0;
  let shotsDone = 0;
  let muxedNow = 0;
  let kfReadyCount = 0;
  let kfTotalCount = 0;
  let vidReadyCount = 0;
  let vidTotalCount = 0;
  const eraSetting = ERA_SETTINGS[epNum] || ERA_SETTINGS[7];

  for (const sc of scRes.rows) {
    if (/CHAPTER CUT-OVER/i.test(sc.heading || "")) continue;
    const sceneShots = shotsByScene.get(sc.id) || [];
    const loc = locMap.get(sc.location_id);

    for (const sh of sceneShots) {
      totalShots++;
      const kfs = Array.isArray(sh.keyframes_json) ? sh.keyframes_json : [];
      const dlg = Array.isArray(sh.dialogue_json) ? sh.dialogue_json : [];
      const wavPaths = dlg
        .map((d) => (d.audioPath ? path.join(DATA_DIR, String(d.audioPath).replace(/^\/+/, "")) : ""))
        .filter((p) => p && fs.existsSync(p));

      const vpRel = sh.video_path ? String(sh.video_path).replace(/^\/+/, "") : "";
      const vpAbs = vpRel ? path.join(DATA_DIR, vpRel) : "";
      const shotAlreadyDone =
        vpAbs && fs.existsSync(vpAbs) && fs.statSync(vpAbs).mtimeMs >= AI_CUTOFF_MS && fs.statSync(vpAbs).size > 50_000;
      if (shotAlreadyDone) {
        const fastSegCount = Math.max(1, kfs.length);
        kfReadyCount += fastSegCount;
        kfTotalCount += fastSegCount;
        vidReadyCount += fastSegCount;
        vidTotalCount += fastSegCount;
        shotsDone++;
        continue;
      }

      let targetDur = Number(sh.duration_sec || 6);
      if (wavPaths.length > 0) {
        let sumAudio = 0;
        for (const w of wavPaths) sumAudio += (await getWavDurCached(w)) + 0.4;
        const hasChar = dlg.some((d) => d.characterName && d.characterName !== "Narrator");
        targetDur = Number((sumAudio + (hasChar ? 1.5 : 0.5)).toFixed(2));
      }
      const segCount = targetDur <= 5.2 ? 1 : Math.max(2, Math.ceil(targetDur / 4.7));
      const segDur = Math.min(4.0, Math.max(3.1, targetDur / segCount + 0.25));

      while (kfs.length < Math.max(1, segCount)) {
        kfs.push({ id: `kf_${sh.id}_${kfs.length}`, prompt: "", imagePath: "", status: "pending" });
      }

      const fullText = dlg.map((d) => d.text || "").join(" ");
      const beats = splitNarrationIntoBeats(fullText || sh.action_prompt || sc.heading, kfs.length);
      const chIds = Array.isArray(sh.character_ids_json) ? sh.character_ids_json : [];
      const charContext = chIds
        .map((id) => charMap.get(id))
        .filter(Boolean)
        .slice(0, 3)
        .map((c) => cleanVisualPrompt(c.prompt_dna || c.wardrobe || ""))
        .filter(Boolean)
        .join("; ");
      const locContext = loc
        ? `${cleanVisualPrompt(loc.description)}, ${cleanVisualPrompt(loc.lighting_mood)}`
        : eraSetting;

      let kfDirty = false;
      for (let i = 0; i < segCount; i++) {
        kfTotalCount++;
        const beatText = cleanVisualPrompt(beats[i] || kfs[i].prompt || sh.action_prompt || sc.heading);
        const angle = CAMERA_BEATS[(i + sh.shot_number) % CAMERA_BEATS.length];
        kfs[i].prompt = `${angle}. ${beatText.slice(0, 260)}. Setting: ${locContext.slice(0, 200)}. ${
          charContext ? `Figures: ${charContext.slice(0, 240)}.` : ""
        }`;

        const kKey = `${sh.id}:kf:${i}`;
        const existingRel = kfs[i].imagePath ? String(kfs[i].imagePath).replace(/^\/+/, "") : "";
        const existingAbs = existingRel ? path.join(DATA_DIR, existingRel) : "";
        const manifestEntry = manifest.kfJobs[kKey];

        if (
          existingAbs &&
          existingRel.endsWith("_rtx.png") &&
          fs.existsSync(existingAbs) &&
          fs.statSync(existingAbs).size > 15_000
        ) {
          kfReadyCount++;
        } else if (manifestEntry && manifestEntry.done && fs.existsSync(manifestEntry.outAbs)) {
          kfs[i].imagePath = manifestEntry.relPath;
          kfs[i].status = "ready";
          kfDirty = true;
          kfReadyCount++;
        } else if (!manifestEntry) {
          const fn = `kf_ep${epNum}_${sh.id}_${i}_rtx.png`;
          missingKfs.push({
            kKey, sh, sc, beatIdx: i, segCount,
            prompt: kfs[i].prompt,
            outAbs: path.join(KF_DIR, fn),
            relPath: path.join("projects", PROJECT_ID, "keyframes", fn),
          });
        }
      }

      if (kfDirty && !DRY_RUN) {
        const firstImg = kfs[0]?.imagePath || sh.storyboard_image_path;
        await pool.query(
          "UPDATE shots SET keyframes_json = $1::jsonb, storyboard_image_path = $2 WHERE id = $3",
          [JSON.stringify(kfs), firstImg, sh.id]
        );
      }

      const shotBeatDir = path.join(BEATS_ROOT, sh.id);
      const readySegPaths = [];
      for (let i = 0; i < segCount; i++) {
        vidTotalCount++;
        const vKey = `${sh.id}:vid:${i}`;
        const segOut = path.join(shotBeatDir, `beat_${i}.mp4`);
        if (fs.existsSync(segOut) && fs.statSync(segOut).size > 25_000) {
          vidReadyCount++;
          readySegPaths.push(segOut);
        } else {
          const kfRel = kfs[i]?.imagePath ? String(kfs[i].imagePath).replace(/^\/+/, "") : "";
          const kfAbs = kfRel ? path.join(DATA_DIR, kfRel) : "";
          if (
            kfAbs &&
            kfRel.endsWith("_rtx.png") &&
            fs.existsSync(kfAbs) &&
            !manifest.vidJobs[vKey]
          ) {
            const motionPrompt = WORDLESS_MOTION_BEATS[(i + sh.shot_number) % WORDLESS_MOTION_BEATS.length];
            missingVids.push({
              vKey, sh, sc, segIdx: i, segCount, segDur,
              kfAbs,
              prompt: motionPrompt,
              outAbs: segOut,
            });
          }
        }
      }

      if (readySegPaths.length === segCount && !argv.includes("--skip-mux") && !DRY_RUN) {
        const outVideoRel = path.join("projects", PROJECT_ID, "videos", `shot_${sh.id}.mp4`);
        const outProxyRel = path.join("projects", PROJECT_ID, "proxies", `proxy_${sh.id}.mp4`);
        muxTasks.push({
          sh, sc, segCount, readySegPaths, wavPaths, targetDur,
          outVideoRel, outProxyRel,
          outVideoAbs: path.join(DATA_DIR, outVideoRel),
          outProxyAbs: path.join(DATA_DIR, outProxyRel),
        });
      }
    }
  }

  // Step 3: Parallel 1080p24 + 720p proxy FFmpeg muxing
  const muxBatch = MAX_MUX_PER_PASS > 0 ? muxTasks.slice(0, MAX_MUX_PER_PASS) : muxTasks;
  if (muxBatch.length > 0) {
    const muxConcurrency = Math.max(2, Math.min(4, os.cpus().length));
    console.log(`[Part ${epNum} · FastMux] Encoding ${muxBatch.length}/${muxTasks.length} ready shots across ${muxConcurrency} FFmpeg workers...`);
    await runPool(muxBatch, muxConcurrency, async (t) => {
      await stitchAndMuxShot({
        segPaths: t.readySegPaths,
        wavPaths: t.wavPaths,
        targetDur: t.targetDur,
        outVideoAbs: t.outVideoAbs,
        outProxyAbs: t.outProxyAbs,
      });
      const finalDur = await probeDuration(t.outVideoAbs);
      await pool.query(
        "UPDATE shots SET video_path = $1, proxy_path = $2, duration_sec = $3, status = 'ready', error = NULL WHERE id = $4",
        [t.outVideoRel, t.outProxyRel, Number((finalDur || t.targetDur).toFixed(2)), t.sh.id]
      );
      shotsDone++;
      muxedNow++;
      console.log(`  [MUXED-1080P] Part ${epNum} Sc${t.sc.scene_number} Sh${t.sh.shot_number} (${t.segCount} beats -> ${finalDur.toFixed(1)}s w/ locked canon audio)`);
    });
  }

  // Step 4: Enqueue Keyframes in 10-way parallel with incremental atomic manifest saves (higher priority than videos!)
  const inFlightKf = Object.values(manifest.kfJobs || {}).filter((x) => !x.done).length;
  const kfSlots = Math.max(0, MAX_KF_ENQUEUE - inFlightKf);
  let enqueuedKf = 0;
  const kfBatch = missingKfs.slice(0, kfSlots);
  if (DRY_RUN) {
    enqueuedKf = kfBatch.length;
  } else if (kfBatch.length > 0) {
    await runPool(kfBatch, 10, async (item) => {
      const fullPrompt = `Epic live-action mythic fantasy film still, ${item.prompt} Authentic ${eraSetting}, photorealistic natural lighting, completely wordless pure photography with zero text, zero letters, zero runes, zero banners, zero watermarks, and zero modern architecture.`;
      const label = `Part ${epNum} · Sc${item.sc.scene_number} Sh${item.sh.shot_number} · KF ${item.beatIdx + 1}/${item.segCount}`;
      const res = await apiJson("/api/jobs", {
        method: "POST",
        body: {
          projectId: PROJECT_ID,
          episodeId: epId,
          shotId: item.sh.id,
          jobType: "image",
          targetBackend: TARGET_BACKEND,
          priority: 36 - basePriorityOffset,
          label,
          prompt: fullPrompt,
          params: {
            width: 1024,
            height: 576,
            steps: 8,
            seed: 100 * epNum + item.sh.shot_number * 100 + item.beatIdx * 13,
            modelOverride: IMAGE_MODEL,
            autoQa: true,
          },
        },
      });
      manifest.kfJobs[item.kKey] = { jobId: res.id, outAbs: item.outAbs, relPath: item.relPath, label, done: false };
      enqueuedKf++;
      if (enqueuedKf % 25 === 0) saveManifest(epNum, manifest);
    });
    saveManifest(epNum, manifest);
  }

  // Step 5: Enqueue Anti-Morphing Wordless LTX Videos (priority just below same-part KFs, strictly above later parts!)
  const inFlightVid = Object.values(manifest.vidJobs || {}).filter((x) => !x.done).length;
  const vidSlots = Math.max(0, MAX_VID_ENQUEUE - inFlightVid);
  let enqueuedVid = 0;
  const vidBatch = missingVids.slice(0, vidSlots);
  if (DRY_RUN) {
    enqueuedVid = vidBatch.length;
  } else if (vidBatch.length > 0) {
    await runPool(vidBatch, 8, async (item) => {
      const label = `Part ${epNum} · Sc${item.sc.scene_number} Sh${item.sh.shot_number} · LTX ${item.segIdx + 1}/${item.segCount}`;
      const r2InKey = `projects/${PROJECT_ID}/cloud_inputs/p${epNum}_sh${item.sh.shot_number}_seg${item.segIdx}_${crypto.randomUUID().slice(0, 8)}.png`;
      await uploadR2(r2InKey, item.kfAbs, "image/png", `Part${epNum} Sh${item.sh.shot_number} seg${item.segIdx}`);
      const res = await apiJson("/api/jobs", {
        method: "POST",
        body: {
          projectId: PROJECT_ID,
          episodeId: epId,
          shotId: item.sh.id,
          jobType: "video",
          targetBackend: TARGET_BACKEND,
          priority: 35 - basePriorityOffset,
          label,
          prompt: item.prompt,
          inputR2Key: r2InKey,
          params: {
            durationSec: item.segDur,
            width: 896,
            height: 512,
            fps: 24,
            steps: 8,
            seed: 100 * epNum + item.sh.shot_number * 100 + item.segIdx * 17,
            model: VIDEO_MODEL,
            modelOverride: VIDEO_MODEL,
            allowMlxCoRender: TARGET_BACKEND === "any",
            autoQa: true,
          },
        },
      });
      manifest.vidJobs[item.vKey] = { jobId: res.id, outAbs: item.outAbs, label, done: false };
      enqueuedVid++;
      if (enqueuedVid % 20 === 0) saveManifest(epNum, manifest);
    });
    saveManifest(epNum, manifest);
  }

  if (!DRY_RUN) saveManifest(epNum, manifest);

  const pendingCloud =
    Object.values(manifest.kfJobs || {}).filter((x) => !x.done).length +
    Object.values(manifest.vidJobs || {}).filter((x) => !x.done).length;

  console.log(
    `[Part ${epNum} · ${TARGET_BACKEND}] Shots=${shotsDone}/${totalShots} (muxedNow=${muxedNow}) | ` +
    `KFs=${kfReadyCount}/${kfTotalCount} (+${collectedKf} down, +${enqueuedKf} enq) | ` +
    `LTX=${vidReadyCount}/${vidTotalCount} (+${collectedVid} down, +${enqueuedVid} enq) | inFlight=${pendingCloud}`
  );
  return { epNum, totalShots, shotsDone, enqueuedKf, enqueuedVid, pendingCloud };
}

async function runPass() {
  const queueAllKfs = argv.includes("--all-kfs");
  for (let i = 0; i < EPISODES.length; i++) {
    const epNum = EPISODES[i];
    const res = await processEpisode(epNum, i * 4);
    if (!queueAllKfs && res.totalShots > 0 && res.shotsDone < res.totalShots && res.pendingCloud >= 40) {
      break;
    }
  }
}

async function main() {
  const lockPath = path.join(PROJ_DIR, `_episodes_${EPISODES.join("_")}_cloud_batch.lock`);
  if (fs.existsSync(lockPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(lockPath, "utf-8"));
      const prevPid = Number(prev?.pid || 0);
      const ageMs = Date.now() - Number(prev?.startedAt || 0);
      if (prevPid && prevPid !== process.pid && ageMs < 6 * 3600_000) {
        process.kill(prevPid, 0);
        console.log(`[Lock] cloud_batch_episode.mjs already running (PID ${prevPid}); exiting.`);
        await pool.end();
        return;
      }
    } catch {}
  }
  fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, startedAt: Date.now(), episodes: EPISODES }), "utf-8");

  try {
    do {
      try {
        await runPass();
      } catch (err) {
        console.error(`[Pass Error] ${err.message}`);
      }
      if (WATCH_MODE) {
        await new Promise((r) => setTimeout(r, WATCH_INTERVAL_SEC * 1000));
      }
    } while (WATCH_MODE);
  } finally {
    try {
      const cur = JSON.parse(fs.readFileSync(lockPath, "utf-8"));
      if (Number(cur?.pid) === process.pid) fs.unlinkSync(lockPath);
    } catch {}
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[FATAL]", err);
  process.exit(1);
});
