#!/usr/bin/env node
/**
 * 24/7 Cloud Studio Batch Queue Feeder, Collector & Canon-Audio Muxer for Part V
 * (*Beren & Lúthien and The Tears Unnumbered*, Episode 5 — 183 shots)
 *
 * Uses priority tiers on Cloudflare D1 (`ORDER BY priority DESC, created_at ASC`) so the
 * Windows RTX 3090 Companion (v2.10.22+) NEVER thrashes models and runs 24/7 with zero idle gaps:
 *   - priority 25 : Explainers (FLUX.1-dev -> MiniMax-H3 Q4_K)
 *   - priority 20 : Part V Keyframes (Tongyi-MAI/Z-Image-Turbo, 1024x576, 8 steps)
 *   - priority 15 : Part V Videos (Lightricks/LTX-Video-0.9.7-distilled, v2.10.22 anti-morphing, <=4.0s cap)
 *
 * Strictly preserves all 179 locked canon `dlg_*.wav` narrator & character voices untouched!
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
const EPISODE_NUM = 5;
const EP5_ID = "3edf4a79-e072-4768-96a1-07ce1772d199";
const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");
const TOKEN = (process.env.WORKER_API_TOKEN || "").trim();

const DATA_DIR = path.join(WORKSPACE, "data");
const PROJ_DIR = path.join(DATA_DIR, "projects", PROJECT_ID);
const KF_DIR = path.join(PROJ_DIR, "keyframes");
const VID_DIR = path.join(PROJ_DIR, "videos");
const PROXY_DIR = path.join(PROJ_DIR, "proxies");
const SEG_DIR = path.join(VID_DIR, "_rtx3090_segs");
const MANIFEST_PATH = path.join(PROJ_DIR, "_part5_cloud_queue_manifest.json");
const AI_CUTOFF_MS = Date.parse("2026-12-12T16:38:00Z");

const FFMPEG_BIN = [
  path.join(WORKSPACE, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
  "ffmpeg",
].find((p) => p === "ffmpeg" || fs.existsSync(p));

const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : fallback;
}
const MAX_KF_ENQUEUE = Number(getArg("max-kf", "600"));
const MAX_VID_ENQUEUE = Number(getArg("max-vid", "120"));
const IMAGE_MODEL = getArg("image-model", "Tongyi-MAI/Z-Image-Turbo");
const VIDEO_MODEL = getArg("video-model", "Lightricks/LTX-Video-0.9.7-distilled");

if (!TOKEN) {
  console.error("ERROR: WORKER_API_TOKEN is required.");
  process.exit(1);
}

for (const d of [KF_DIR, VID_DIR, PROXY_DIR, SEG_DIR]) fs.mkdirSync(d, { recursive: true });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://movietime:movietime@localhost:5432/movietime",
});

const CAMERA_BEATS = [
  "Wide establishing mythic vista with gentle atmospheric drift and stable architecture",
  "Medium cinematic shot locked on the central characters with subtle natural breathing and wind in cloaks",
  "Intimate close-up framing capturing steady facial expression, glowing eyes, and rich texture",
  "Dramatic low-angle heroic framing with slow drifting volumetric light shafts and mist",
  "Steady side-angle composition showing measured, realistic character posture and glowing ambiance",
  "Atmospheric wide tableau holding steady on the figures and horizon with drifting embers and mist",
];

function cleanPromptText(s) {
  return String(s || "")
    .replace(/\b(crane|dolly|gimbal|steadicam|camera|tripod|rig|35mm|65mm|anamorphic)\b/gi, "")
    .replace(/THEME\s+(INTRO|OUTRO)[^.,;]*/gi, "Opening mythic vista of First Age Beleriand, ancient silver-leafed forest of Doriath under starlight and rising dawn mist")
    .replace(/THE SILMARILLION ILLUSTRATED[^.,;]*/gi, "")
    .replace(/PART\s+[IVX0-9]+:[^.,;]*/gi, "")
    .replace(/CH(APTER)?\s+[IVX0-9]+(\s*·\s*SEQ\s*\d+\/\d+)?/gi, "")
    .replace(/\b(title card|text overlay|opening title|credits|subtitle|typography)\b/gi, "")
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

function loadManifest() {
  if (fs.existsSync(MANIFEST_PATH)) {
    try { return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8")); } catch {}
  }
  return { kfJobs: {}, vidJobs: {} };
}

function saveManifest(m) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(m, null, 2), "utf-8");
}

async function apiJson(route, opts = {}) {
  const res = await fetch(`${CLOUD_URL}${route}`, {
    method: opts.method || "GET",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "User-Agent": "MovieTime-Part5-Batch/2.10.22",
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
    headers: { Authorization: `Bearer ${TOKEN}`, "User-Agent": "MovieTime-Part5-Batch/2.10.22" },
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
      "User-Agent": "MovieTime-Part5-Batch/2.10.22",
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

const HERO_KEYWORDS = /\b(silmaril|iron crown|morgoth|sauron|finrod|carcharoth|huan|nirnaeth|tears unnumbered|luthien|lúthien|beren|angband|tol-in-gaurhoth)\b/i;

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

async function stitchAndMuxShot({ segPaths, wavPaths, targetDur, outVideoAbs, outProxyAbs }) {
  const concatFile = `${outVideoAbs}.concat.txt`;
  const tmpVideoAbs = `${outVideoAbs}.tmp.${process.pid}.mp4`;
  const tmpProxyAbs = `${outProxyAbs}.tmp.${process.pid}.mp4`;
  fs.writeFileSync(concatFile, segPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"), "utf-8");
  const validWavs = wavPaths.filter((p) => p && fs.existsSync(p));
  const ffArgs = ["-y", "-f", "concat", "-safe", "0", "-i", concatFile];
  // Cinema 1080p Lanczos upscale + cas=0.30 + simultaneous 720p proxy in ONE FFmpeg pass (S8: halves CPU encode overhead)
  const vSplitFilter = "[0:v]scale=1920:1080:flags=lanczos:force_original_aspect_ratio=increase,crop=1920:1080,cas=0.30,fps=24,split=2[v1080][v720in];[v720in]scale='min(1280,iw)':-2[v720]";

  if (validWavs.length > 0) {
    const subFilters = [];
    const voiceLabels = [];
    validWavs.forEach((w, i) => {
      ffArgs.push("-i", w);
      subFilters.push(`[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo[v${i}]`);
      voiceLabels.push(`[v${i}]`);
    });
    const concatAudio =
      voiceLabels.length > 1
        ? `${voiceLabels.join("")}concat=n=${voiceLabels.length}:v=0:a=1[vall]`
        : `${voiceLabels[0]}anull[vall]`;
    ffArgs.push(
      "-filter_complex", [vSplitFilter, ...subFilters, concatAudio, "[vall]adelay=250|250,apad,asplit=2[a1080][a720]"].join(";"),
      "-map", "[v1080]", "-map", "[a1080]", "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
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

async function fetchBatchJobStatuses(jobIds) {
  const out = {};
  for (let i = 0; i < jobIds.length; i += 250) {
    const chunk = jobIds.slice(i, i + 250);
    if (!chunk.length) continue;
    try {
      const res = await apiJson("/api/jobs/batch-status", {
        method: "POST",
        body: { jobIds: chunk },
      });
      Object.assign(out, res?.statuses || {});
    } catch {}
  }
  return out;
}

async function main() {
  const lockPath = path.join(PROJ_DIR, "_part5_cloud_batch.lock");
  if (fs.existsSync(lockPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(lockPath, "utf-8"));
      const prevPid = Number(prev?.pid || 0);
      const ageMs = Date.now() - Number(prev?.startedAt || 0);
      if (prevPid && prevPid !== process.pid && ageMs < 45 * 60_000) {
        process.kill(prevPid, 0);
        console.log(`[Lock] cloud_batch_part5.mjs already running (PID ${prevPid}); skipping overlapping pass.`);
        await pool.end();
        return;
      }
    } catch {}
  }
  fs.mkdirSync(PROJ_DIR, { recursive: true });
  fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, startedAt: Date.now() }), "utf-8");

  try {
  const tStart = Date.now();
  const manifest = loadManifest();
  manifest.wavDurCache = manifest.wavDurCache || {};
  const wavDurCache = manifest.wavDurCache;

  const getWavDurCached = async (absPath) => {
    try {
      const st = fs.statSync(absPath);
      const cacheKey = `${absPath}:${Math.round(st.mtimeMs)}`;
      if (typeof wavDurCache[cacheKey] === "number" && wavDurCache[cacheKey] > 0) {
        return wavDurCache[cacheKey];
      }
      const d = await probeDuration(absPath);
      wavDurCache[cacheKey] = d;
      return d;
    } catch {
      return 0;
    }
  };

  // 0. Ensure Part V new & evolved character portraits exist (never overwrites locked series_canon!)
  if (!argv.includes("--skip-characters") && (!manifest.characterEvolutionChecked || argv.includes("--check-characters"))) {
    const evoScript = path.join(WORKSPACE, "scripts", "ensure_episode_characters.py");
    if (fs.existsSync(evoScript)) {
      try {
        const py = process.platform === "win32" ? "python" : "python3";
        const { stdout } = await execFileAsync(py, [evoScript, "--episode", "5", "--backend", "nvidia_cuda"], {
          cwd: WORKSPACE,
          env: { ...process.env, WORKER_API_TOKEN: TOKEN, STUDIO_CLOUD_URL: CLOUD_URL },
          timeout: 120_000,
        });
        const ln = stdout.split(/\r?\n/).reverse().find((l) => l.startsWith("CHARACTER_EVOLUTION_RESULT:"));
        if (ln) {
          const evo = JSON.parse(ln.slice("CHARACTER_EVOLUTION_RESULT:".length));
          console.log(`[Part V · Character Evolution] Ready=${evo.alreadyReadyCount}/${evo.totalPlanned}, Enqueued=${evo.enqueuedCount} -> ${evo.targetBackend}`);
          manifest.characterEvolutionChecked = new Date().toISOString();
          saveManifest(manifest);
        }
      } catch (e) {
        console.warn(`[Part V · Character Evolution] Warning: ${e.message}`);
      }
    }
  }

  const [locRes, charRes, scRes, allShotsRes] = await Promise.all([
    pool.query("SELECT id, name, description, lighting_mood FROM locations WHERE project_id = $1", [PROJECT_ID]),
    pool.query("SELECT id, name, prompt_dna, wardrobe FROM characters WHERE project_id = $1", [PROJECT_ID]),
    pool.query("SELECT id, scene_number, heading, location_id FROM scenes WHERE episode_id = $1 ORDER BY scene_number", [EP5_ID]),
    pool.query("SELECT * FROM shots WHERE episode_id = $1 ORDER BY shot_number", [EP5_ID]),
  ]);
  const locMap = new Map(locRes.rows.map((r) => [r.id, r]));
  const charMap = new Map(charRes.rows.map((r) => [r.id, r]));
  const shotsByScene = new Map();
  for (const row of allShotsRes.rows) {
    const list = shotsByScene.get(row.scene_id) || [];
    list.push(row);
    shotsByScene.set(row.scene_id, list);
  }

  // 1. Bulk D1 job-status pre-filter -> download ONLY completed keyframes & videos from R2 (eliminates hundreds of 404 roundtrips!)
  let collectedKf = 0, collectedVid = 0;
  const pendingKfEntries = Object.entries(manifest.kfJobs).filter(([, e]) => !e.done);
  const pendingVidEntries = Object.entries(manifest.vidJobs).filter(([, e]) => !e.done);

  for (const [, entry] of pendingKfEntries) {
    if (fs.existsSync(entry.outAbs) && fs.statSync(entry.outAbs).size > 15_000) entry.done = true;
  }
  for (const [, entry] of pendingVidEntries) {
    if (fs.existsSync(entry.outAbs) && fs.statSync(entry.outAbs).size > 25_000) entry.done = true;
  }

  const allPendingIds = [
    ...pendingKfEntries.filter(([, e]) => !e.done).map(([, e]) => e.jobId),
    ...pendingVidEntries.filter(([, e]) => !e.done).map(([, e]) => e.jobId),
  ].filter(Boolean);
  const statusMap = allPendingIds.length > 0 ? await fetchBatchJobStatuses(allPendingIds) : {};

  const downloadKfList = pendingKfEntries.filter(([, e]) => {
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

  const downloadVidList = pendingVidEntries.filter(([, e]) => {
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

  // 2. Scan all active Part V shots, update Postgres for collected KFs, queue 4-way parallel muxing & list pending jobs
  const missingKfs = [];
  const missingVids = [];
  const muxTasks = [];
  let totalShots = 0, shotsDone = 0, muxedNow = 0, kfReadyCount = 0, kfTotalCount = 0, vidReadyCount = 0, vidTotalCount = 0;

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

      // Fast-path skip completed muxed shots BEFORE probing WAV durations (S2)!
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
        for (const w of wavPaths) sumAudio += (await getWavDurCached(w)) + 0.25;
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
        .slice(0, 2)
        .map((c) => `${c.name}: ${cleanPromptText(c.prompt_dna)}`)
        .join("; ");
      const locContext = loc
        ? `${loc.name} (${cleanPromptText(loc.description)}, ${cleanPromptText(loc.lighting_mood)})`
        : "Mythic First Age Middle-earth realm";

      let kfDirty = false;
      for (let i = 0; i < segCount; i++) {
        kfTotalCount++;
        const beatText = cleanPromptText(beats[i] || kfs[i].prompt || sh.action_prompt || sc.heading);
        const angle = CAMERA_BEATS[(i + sh.shot_number) % CAMERA_BEATS.length];
        kfs[i].prompt = `${angle}. Illustrating: ${beatText.slice(0, 260)}. Setting: ${locContext.slice(0, 220)}. ${
          charContext ? `Subjects: ${charContext.slice(0, 260)}.` : ""
        }`;

        const kKey = `${sh.id}:kf:${i}`;
        const existingRel = kfs[i].imagePath ? String(kfs[i].imagePath).replace(/^\/+/, "") : "";
        const existingAbs = existingRel ? path.join(DATA_DIR, existingRel) : "";
        const manifestEntry = manifest.kfJobs[kKey];

        if (existingAbs && !existingRel.endsWith(".svg") && fs.existsSync(existingAbs) && fs.statSync(existingAbs).size > 15_000) {
          kfReadyCount++;
        } else if (manifestEntry && manifestEntry.done && fs.existsSync(manifestEntry.outAbs)) {
          kfs[i].imagePath = manifestEntry.relPath;
          kfs[i].status = "ready";
          kfDirty = true;
          kfReadyCount++;
        } else if (!manifestEntry) {
          const fn = `kf_${sh.id}_${i}_rtx.png`;
          const isHeroBeat = i === 0 && HERO_KEYWORDS.test(`${sc.heading} ${beatText}`);
          missingKfs.push({
            kKey, sh, sc, beatIdx: i, segCount, isHeroBeat,
            prompt: kfs[i].prompt,
            outAbs: path.join(KF_DIR, fn),
            relPath: path.join("projects", PROJECT_ID, "keyframes", fn),
          });
        }
      }

      if (kfDirty) {
        const firstImg = kfs[0]?.imagePath || sh.storyboard_image_path;
        await pool.query(
          "UPDATE shots SET keyframes_json = $1::jsonb, storyboard_image_path = $2 WHERE id = $3",
          [JSON.stringify(kfs), firstImg, sh.id]
        );
      }

      const readySegPaths = [];
      for (let i = 0; i < segCount; i++) {
        vidTotalCount++;
        const vKey = `${sh.id}:vid:${i}`;
        const segOut = path.join(SEG_DIR, `ep${EPISODE_NUM}_sh${sh.shot_number}_${sh.id}_seg${i}.mp4`);
        if (fs.existsSync(segOut) && fs.statSync(segOut).size > 25_000) {
          vidReadyCount++;
          readySegPaths.push(segOut);
        } else {
          const kfRel = kfs[i]?.imagePath ? String(kfs[i].imagePath).replace(/^\/+/, "") : "";
          const kfAbs = kfRel ? path.join(DATA_DIR, kfRel) : "";
          if (kfAbs && !kfRel.endsWith(".svg") && fs.existsSync(kfAbs) && !manifest.vidJobs[vKey]) {
            const isHeroBeat = i === 0 && HERO_KEYWORDS.test(`${sc.heading} ${kfs[i].prompt}`);
            missingVids.push({
              vKey, sh, sc, segIdx: i, segCount, segDur, isHeroBeat,
              kfAbs,
              prompt: `Subtle slow cinematic camera drift, gentle wind in cloaks and hair, soft flickering starlight and drifting mist, authentic First Age Tolkien world with no modern structures, characters remain completely stable with natural micro-expressions. ${kfs[i].prompt}`,
              outAbs: segOut,
            });
          }
        }
      }

      if (readySegPaths.length === segCount && !argv.includes("--skip-mux")) {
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

  // Run CPU-adaptive parallel single-pass 1080p+720p FFmpeg muxing!
  if (muxTasks.length > 0) {
    const muxConcurrency = Math.max(2, Math.min(4, os.cpus().length));
    console.log(`[FastMux] Encoding ${muxTasks.length} ready Part V shots across ${muxConcurrency} parallel FFmpeg workers...`);
    await runPool(muxTasks, muxConcurrency, async (t) => {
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
      console.log(`  [MUXED-1080P] Part 5 Sc${t.sc.scene_number} Sh${t.sh.shot_number} (${t.segCount} segs -> ${finalDur.toFixed(1)}s w/ locked canon audio)`);
    });
  }

  // 3. Enqueue Part V Keyframes (Dual-GPU Split + First-Age Era Guardrails)
  const useHeroFlux = argv.includes("--hero-flux");
  const useHeroH3 = argv.includes("--hero-h3");
  let enqueuedKf = 0;
  for (const item of missingKfs.slice(0, MAX_KF_ENQUEUE)) {
    const fullPrompt = `Epic live-action mythic fantasy film still, ${item.prompt} Authentic First Age medieval stone, timber, wool and ironwork, photorealistic natural lighting, completely wordless pure photography with no glass sash windows, no modern architecture, no text, no letters, no titles, and no watermarks.`;
    const promoteFlux = useHeroFlux && item.isHeroBeat;
    const modelId = promoteFlux ? "black-forest-labs/FLUX.1-dev" : IMAGE_MODEL;
    const label = `Part 5 · Sc${item.sc.scene_number} Sh${item.sh.shot_number} · KF ${item.beatIdx + 1}/${item.segCount}${promoteFlux ? " [HERO-FLUX]" : ""}`;
    const res = await apiJson("/api/jobs", {
      method: "POST",
      body: {
        projectId: PROJECT_ID,
        jobType: "image",
        targetBackend: promoteFlux ? "nvidia_cuda" : "any",
        priority: 20,
        label,
        prompt: fullPrompt,
        params: {
          width: promoteFlux ? 1280 : 1024,
          height: promoteFlux ? 720 : 576,
          steps: promoteFlux ? 20 : 8,
          seed: 42 + item.sh.shot_number * 100 + item.beatIdx * 13,
          modelOverride: modelId,
          autoQa: true,
        },
      },
    });
    manifest.kfJobs[item.kKey] = { jobId: res.id, outAbs: item.outAbs, relPath: item.relPath, label, done: false };
    enqueuedKf++;
  }

  // 4. Enqueue Part V Native 16:9 (896x512) Anti-Morphing Video Clips:
  //    Standard LTX -> targetBackend:'any' so RTX 3090 (LTX-0.9.7-distilled) & Mac M5 Max (ltx-2.3-mlx-q4) co-render in parallel!
  let enqueuedVid = 0;
  for (const item of missingVids.slice(0, MAX_VID_ENQUEUE)) {
    const r2InKey = `projects/${PROJECT_ID}/cloud_inputs/p5_sh${item.sh.shot_number}_seg${item.segIdx}_${crypto.randomUUID().slice(0, 8)}.png`;
    await uploadR2(r2InKey, item.kfAbs, "image/png", `Part5 Sh${item.sh.shot_number} seg${item.segIdx}`);
    const promoteH3 = useHeroH3 && item.isHeroBeat;
    const vModel = promoteH3 ? "unsloth/MiniMax-H3-GGUF" : VIDEO_MODEL;
    const label = `Part 5 · Sc${item.sc.scene_number} Sh${item.sh.shot_number} · ${promoteH3 ? "H3-HERO" : "LTX"} ${item.segIdx + 1}/${item.segCount}`;
    const res = await apiJson("/api/jobs", {
      method: "POST",
      body: {
        projectId: PROJECT_ID,
        jobType: "video",
        targetBackend: promoteH3 ? "nvidia_cuda" : "any",
        priority: 15,
        label,
        prompt: item.prompt.slice(0, 1500),
        inputR2Key: r2InKey,
        params: {
          durationSec: item.segDur,
          width: promoteH3 ? 832 : 896,
          height: promoteH3 ? 480 : 512,
          fps: 24,
          steps: 8,
          seed: 42 + item.sh.shot_number * 100 + item.segIdx * 17,
          model: vModel,
          modelOverride: vModel,
          allowMlxCoRender: !promoteH3,
          autoQa: true,
        },
      },
    });
    manifest.vidJobs[item.vKey] = { jobId: res.id, outAbs: item.outAbs, label, done: false };
    enqueuedVid++;
  }

  saveManifest(manifest);

  const wallSec = ((Date.now() - tStart) / 1000).toFixed(1);
  console.log(`\n=== PART V 24/7 CLOUD STUDIO STATUS (${wallSec}s parallel scan) ===`);
  console.log(`  Shots Muxed (1080p v2.10.23) : ${shotsDone}/${totalShots} (muxedThisPass=${muxedNow})`);
  console.log(`  Beat Keyframes (Dual-GPU)    : ${kfReadyCount}/${kfTotalCount} ready | collected=${collectedKf} | enqueuedNow=${enqueuedKf} | queuedTotal=${Object.values(manifest.kfJobs).filter(x => !x.done).length}`);
  console.log(`  Anti-Morph Video (896x512)   : ${vidReadyCount}/${vidTotalCount} ready | collected=${collectedVid} | enqueuedNow=${enqueuedVid} | queuedTotal=${Object.values(manifest.vidJobs).filter(x => !x.done).length}`);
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
