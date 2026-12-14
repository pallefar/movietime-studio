import { execFile } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import {
  getWorkerDiagnostics,
  normalizeWorkerTarget,
  renderRemoteBinary as clientRenderRemoteBinary,
} from "./lib/rtx3090_client.mjs";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, "..");
const require = createRequire(path.join(WORKSPACE_ROOT, "package.json"));
const { Pool } = require("pg");

// CLI args:
//   node scripts/produce_episode_rtx3090.mjs [--episode 5] [--worker http://192.168.1.206:8789 | cloud]
//     [--image-model Tongyi-MAI/Z-Image-Turbo] [--video-model Lightricks/LTX-Video-0.9.7-distilled]
//     [--img-steps 8] [--vid-steps 8] [--width 768] [--height 512] [--fps 24]
//     [--limit 2] [--shot-number 3] [--force]
const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = argv.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < argv.length) return argv[idx + 1];
  return fallback;
}
const hasFlag = (name) => argv.includes(`--${name}`);

const EPISODE_NUM = Number(getArg("episode", "5"));
const WORKER_URL = normalizeWorkerTarget(getArg("worker", process.env.COMPANION_URL || "http://192.168.1.206:8789"));
const IMAGE_MODEL = getArg("image-model", "Tongyi-MAI/Z-Image-Turbo");
const VIDEO_MODEL = getArg("video-model", "Lightricks/LTX-Video-0.9.7-distilled");
const IMG_STEPS = Number(getArg("img-steps", "8"));
const VID_STEPS = Number(getArg("vid-steps", "8"));
const VID_WIDTH = Number(getArg("width", "896"));
const VID_HEIGHT = Number(getArg("height", "512"));
const VID_FPS = Number(getArg("fps", "24"));
const LIMIT_SHOTS = Number(getArg("limit", "0")); // 0 = all remaining shots
const ONLY_SHOT_NUM = Number(getArg("shot-number", "0")); // 0 = all
const BATCH_SIZE = Math.max(0, Number(getArg("batch-size", "0"))); // 0 = full scene sweep (minimal model swaps)
const FORCE_RERENDER = hasFlag("force");

const PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7";
const WORKSPACE = WORKSPACE_ROOT;
const FFMPEG_BIN = [
  path.join(WORKSPACE, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
  path.join(WORKSPACE, "local_engines", "ltx-2-mlx", ".venv", "bin", "ffmpeg"),
  "ffmpeg",
].find((p) => p === "ffmpeg" || fs.existsSync(p));
const DATA_DIR = path.join(WORKSPACE, "data");
const KF_DIR = path.join(DATA_DIR, "projects", PROJECT_ID, "keyframes");
const VID_DIR = path.join(DATA_DIR, "projects", PROJECT_ID, "videos");
const PROXY_DIR = path.join(DATA_DIR, "projects", PROJECT_ID, "proxies");
const SCENE_DIR = path.join(DATA_DIR, "projects", PROJECT_ID, "scenes");
const TMP_SEG_DIR = path.join(VID_DIR, "_rtx3090_segs");
const AI_CUTOFF_MS = Date.parse("2026-12-12T16:38:00Z"); // Re-render all pre-v2.10.21 morphed Part V shots automatically!

fs.mkdirSync(KF_DIR, { recursive: true });
fs.mkdirSync(VID_DIR, { recursive: true });
fs.mkdirSync(PROXY_DIR, { recursive: true });
fs.mkdirSync(SCENE_DIR, { recursive: true });
fs.mkdirSync(TMP_SEG_DIR, { recursive: true });

let cpuTail = Promise.resolve();
function enqueueCpuTask(label, fn) {
  cpuTail = cpuTail
    .then(() => fn())
    .catch((err) => {
      console.warn(`  [Async CPU Warn] ${label}: ${err?.message || err}`);
    });
  return cpuTail;
}

async function assembleSceneMaster(ep, sc) {
  const shRows = await pool.query(
    "SELECT id, shot_number, video_path FROM shots WHERE scene_id = $1 ORDER BY shot_number",
    [sc.id]
  );
  const absPaths = [];
  for (const row of shRows.rows) {
    const abs = row.video_path ? path.join(DATA_DIR, row.video_path) : "";
    if (!abs || !fs.existsSync(abs) || fs.statSync(abs).size <= 50_000) {
      return false; // Scene not 100% finished yet
    }
    absPaths.push(abs);
  }
  if (absPaths.length === 0) return false;

  const sceneFile = `ep${EPISODE_NUM}_scene_${String(sc.scene_number).padStart(2, "0")}.mp4`;
  const outSceneAbs = path.join(SCENE_DIR, sceneFile);
  const outSceneRel = path.relative(WORKSPACE, outSceneAbs);

  // Skip if scene master is already newer than all constituent shot files
  if (!FORCE_RERENDER && fs.existsSync(outSceneAbs) && fs.statSync(outSceneAbs).size > 50_000) {
    const sceneMtime = fs.statSync(outSceneAbs).mtimeMs;
    const newestShot = Math.max(...absPaths.map((p) => fs.statSync(p).mtimeMs));
    if (sceneMtime >= newestShot) return true;
  }

  let queuedRemote = false;
  if (!WORKER_URL.startsWith("cloud://")) {
    try {
      await curlJson(
        `${WORKER_URL}/scenes/assemble`,
        {
          episodeNumber: EPISODE_NUM,
          sceneNumber: sc.scene_number,
          sceneTitle: sc.heading || `Scene ${sc.scene_number}`,
          shotPaths: absPaths,
          outputPath: outSceneAbs,
        },
        30
      );
      queuedRemote = true;
      console.log(`  [Scene CPU Queued] Part ${EPISODE_NUM} Scene ${sc.scene_number} (${absPaths.length} shots) -> ${outSceneRel}`);
    } catch {}
  }
  if (!queuedRemote) {
    const listPath = path.join(TMP_SEG_DIR, `scene_${sc.id}_concat.txt`);
    fs.writeFileSync(listPath, absPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
    const tmpOut = `${outSceneAbs}.tmp.mp4`;
    try {
      try {
        await execFileAsync(
          FFMPEG_BIN,
          ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", "-movflags", "+faststart", tmpOut],
          { maxBuffer: 25 * 1024 * 1024 }
        );
      } catch {
        await execFileAsync(
          FFMPEG_BIN,
          [
            "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", listPath,
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
            "-movflags", "+faststart", tmpOut,
          ],
          { maxBuffer: 25 * 1024 * 1024 }
        );
      }
      fs.renameSync(tmpOut, outSceneAbs);
      const mb = (fs.statSync(outSceneAbs).size / (1024 * 1024)).toFixed(2);
      console.log(`  [SCENE READY] Part ${EPISODE_NUM} Scene ${sc.scene_number} (${absPaths.length} shots) -> ${outSceneRel} (${mb} MB)`);
    } finally {
      try { if (fs.existsSync(listPath)) fs.unlinkSync(listPath); } catch {}
      try { if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut); } catch {}
    }
  }

  try {
    await curlJson(`http://localhost:3100/api/projects/${PROJECT_ID}/timeline`, {
      action: "auto_assemble",
      episodeId: ep.id,
    }, 120);
  } catch {}
  return true;
}

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://movietime:movietime@localhost:5432/movietime",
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

async function curlJson(url, payload, timeoutSec = 60) {
  const args = ["--noproxy", "*", "-sS", "--max-time", String(timeoutSec)];
  if (payload !== undefined) {
    args.push("-X", "POST", "-H", "Content-Type: application/json", "-d", JSON.stringify(payload));
  }
  args.push(url);
  const { stdout } = await execFileAsync("curl", args, { maxBuffer: 50 * 1024 * 1024 });
  return JSON.parse(stdout);
}

async function renderRemoteBinary(endpoint, payload, outAbsPath, timeoutSec = 900) {
  return await clientRenderRemoteBinary(WORKER_URL, endpoint, payload, outAbsPath, timeoutSec);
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

async function stitchAndMuxShot({ segPaths, wavPaths, targetDur, outVideoAbs, outProxyAbs }) {
  const concatFile = `${outVideoAbs}.concat.txt`;
  fs.writeFileSync(
    concatFile,
    segPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"),
    "utf-8"
  );

  const validWavs = wavPaths.filter((p) => p && fs.existsSync(p));
  const ffArgs = ["-y", "-f", "concat", "-safe", "0", "-i", concatFile];

  if (validWavs.length > 0) {
    const subFilters = [];
    const voiceLabels = [];
    validWavs.forEach((w, i) => {
      const idx = i + 1;
      ffArgs.push("-i", w);
      subFilters.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo[v${i}]`);
      voiceLabels.push(`[v${i}]`);
    });
    const concatAudio =
      voiceLabels.length > 1
        ? `${voiceLabels.join("")}concat=n=${voiceLabels.length}:v=0:a=1[vall]`
        : `${voiceLabels[0]}anull[vall]`;
    const filter = [
      ...subFilters,
      concatAudio,
      `[vall]adelay=250|250,apad[aout]`,
    ].join(";");
    ffArgs.push(
      "-filter_complex", filter,
      "-map", "0:v:0",
      "-map", "[aout]",
      "-t", String(targetDur),
      "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
      "-movflags", "+faststart",
      outVideoAbs
    );
  } else {
    ffArgs.push(
      "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-map", "0:v:0",
      "-map", "1:a:0",
      "-t", String(targetDur),
      "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
      "-movflags", "+faststart",
      outVideoAbs
    );
  }

  try {
    await execFileAsync(FFMPEG_BIN, ffArgs, { maxBuffer: 25 * 1024 * 1024 });
  } finally {
    try { if (fs.existsSync(concatFile)) fs.unlinkSync(concatFile); } catch {}
  }

  // Generate NLE proxy matching MovieTime Studio's generateProxyClip()
  await execFileAsync(FFMPEG_BIN, [
    "-y", "-i", outVideoAbs,
    "-vf", "scale='min(1280,iw)':-2",
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-g", "12", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "96k",
    "-movflags", "+faststart",
    outProxyAbs,
  ], { maxBuffer: 25 * 1024 * 1024 });
}

async function main() {
  // 1. Preflight check: verify RTX 3090 worker is online with CUDA enabled!
  const diag = await getWorkerDiagnostics(WORKER_URL);
  const isMacMlx = Boolean(diag.isAppleSilicon && (diag.mlxReady || diag.mlxEngines?.ltxMlxBin));
  console.log(`=== GPU Episode Producer (Part ${EPISODE_NUM}) ===`);
  console.log(`Worker: ${WORKER_URL} | v${diag.version} | backend=${isMacMlx ? "Apple Silicon MLX" : `CUDA (${diag.cudaVersion})`} | torch=${diag.torchVersion}`);
  console.log(`Models: Image=${IMAGE_MODEL} (${IMG_STEPS} steps) | Video=${VIDEO_MODEL} (${VID_STEPS} steps, ${VID_WIDTH}x${VID_HEIGHT} @ ${VID_FPS}fps)`);
  if (!diag.cudaAvailable && !isMacMlx) {
    throw new Error(`ABORTING: Worker at ${WORKER_URL} has neither CUDA nor Apple Silicon MLX ready (torch=${diag.torchVersion})!`);
  }

  const epRes = await pool.query(
    "SELECT id, episode_number, title FROM episodes WHERE project_id = $1 AND episode_number = $2",
    [PROJECT_ID, EPISODE_NUM]
  );
  if (epRes.rows.length === 0) throw new Error(`Episode ${EPISODE_NUM} not found!`);
  const ep = epRes.rows[0];
  console.log(`Episode: ${ep.title} (${ep.id})\n`);

  const [locRes, charRes, scRes] = await Promise.all([
    pool.query("SELECT id, name, description, lighting_mood FROM locations WHERE project_id = $1", [PROJECT_ID]),
    pool.query("SELECT id, name, prompt_dna, wardrobe FROM characters WHERE project_id = $1", [PROJECT_ID]),
    pool.query("SELECT id, scene_number, heading, location_id FROM scenes WHERE episode_id = $1 ORDER BY scene_number", [ep.id]),
  ]);
  const locMap = new Map(locRes.rows.map((r) => [r.id, r]));
  const charMap = new Map(charRes.rows.map((r) => [r.id, r]));

  let processedShots = 0;
  let totalKfCount = 0;
  let totalKfSec = 0;
  let totalVidSegs = 0;
  let totalVidSec = 0;
  const runT0 = Date.now();

  for (const sc of scRes.rows) {
    if (/CHAPTER CUT-OVER/i.test(sc.heading || "")) continue;
    const shRes = await pool.query("SELECT * FROM shots WHERE scene_id = $1 ORDER BY shot_number", [sc.id]);
    const loc = locMap.get(sc.location_id);

    // Filter pending shots in this scene
    const pendingShots = [];
    for (const sh of shRes.rows) {
      if (ONLY_SHOT_NUM > 0 && sh.shot_number !== ONLY_SHOT_NUM) continue;
      const vp = sh.video_path ? path.join(DATA_DIR, sh.video_path) : "";
      const alreadyUpgraded =
        !FORCE_RERENDER &&
        vp &&
        fs.existsSync(vp) &&
        fs.statSync(vp).mtimeMs >= AI_CUTOFF_MS &&
        fs.statSync(vp).size > 50_000;
      if (alreadyUpgraded) continue;
      pendingShots.push(sh);
      if (LIMIT_SHOTS > 0 && processedShots + pendingShots.length >= LIMIT_SHOTS) break;
    }
    if (pendingShots.length === 0) {
      if (ONLY_SHOT_NUM === 0) {
        enqueueCpuTask(`Scene ${sc.scene_number} assemble`, () => assembleSceneMaster(ep, sc));
      }
      continue;
    }

    console.log(`\n=== Scene ${sc.scene_number}: ${sc.heading} (${pendingShots.length} shot(s)) ===`);

    // Prepare per-shot beat prompts & target durations
    const prepared = [];
    for (const sh of pendingShots) {
      const kfs = Array.isArray(sh.keyframes_json) ? sh.keyframes_json : [];
      const dlg = Array.isArray(sh.dialogue_json) ? sh.dialogue_json : [];
      const wavPaths = dlg
        .map((d) => (d.audioPath ? path.join(DATA_DIR, d.audioPath) : ""))
        .filter((p) => p && fs.existsSync(p));

      let targetDur = Number(sh.duration_sec || 6);
      if (wavPaths.length > 0) {
        let sumAudio = 0;
        for (const w of wavPaths) sumAudio += (await probeDuration(w)) + 0.25;
        const hasChar = dlg.some((d) => d.characterName && d.characterName !== "Narrator");
        targetDur = Number((sumAudio + (hasChar ? 1.5 : 0.5)).toFixed(2));
      }
      const segCount = targetDur <= 5.2 ? 1 : Math.max(2, Math.ceil(targetDur / 4.7));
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

      for (let i = 0; i < kfs.length; i++) {
        const beatText = cleanPromptText(beats[i] || kfs[i].prompt || sh.action_prompt || sc.heading);
        const angle = CAMERA_BEATS[(i + sh.shot_number) % CAMERA_BEATS.length];
        kfs[i].prompt = `${angle}. Illustrating: ${beatText.slice(0, 260)}. Setting: ${locContext.slice(0, 220)}. ${
          charContext ? `Subjects: ${charContext.slice(0, 260)}.` : ""
        }`;
      }
      prepared.push({ sh, kfs, wavPaths, targetDur, segCount });
    }

    // Process scene shots in batches (0 = whole scene in one sweep to eliminate GPU model swap overhead!)
    const effBatchSize = BATCH_SIZE > 0 ? BATCH_SIZE : prepared.length;
    for (let bStart = 0; bStart < prepared.length; bStart += effBatchSize) {
      const batch = prepared.slice(bStart, bStart + effBatchSize);

      // PHASE A: Render missing keyframes for this mini-batch on RTX 3090 (ZERO model swaps!)
      console.log(`  [Phase A] Rendering keyframes for batch ${Math.floor(bStart / effBatchSize) + 1} (${batch.length} shot(s)) on RTX 3090 (${IMAGE_MODEL})...`);
      for (const item of batch) {
        const { sh, kfs } = item;
        let updatedKf = false;
        for (let i = 0; i < kfs.length; i++) {
          const kf = kfs[i];
          const hasPng =
            !FORCE_RERENDER &&
            kf.imagePath &&
            !String(kf.imagePath).endsWith(".svg") &&
            fs.existsSync(path.join(DATA_DIR, kf.imagePath));
          if (hasPng) continue;

          const fullPrompt = `Epic live-action mythic fantasy film still, ${kf.prompt} Photorealistic natural lighting, rich cinematic textures, completely wordless pure photography with no text, no letters, no titles, no captions, and no watermarks.`;
          const fn = `kf_${sh.id}_${i}_rtx_${Date.now()}.png`;
          const outAbs = path.join(KF_DIR, fn);
          const rel = path.join("projects", PROJECT_ID, "keyframes", fn);
          const t0 = Date.now();
          const gpuSec = await renderRemoteBinary(
            "/render/image",
            {
              prompt: fullPrompt,
              width: 1024,
              height: 576,
              steps: IMG_STEPS,
              seed: 42 + sh.shot_number * 100 + i * 13,
              jobLabel: `Part ${EPISODE_NUM} · Sc${sc.scene_number} Sh${sh.shot_number} · Keyframe ${i + 1}/${kfs.length}`,
              model: IMAGE_MODEL,
              syncTarget: "Local Studio (:3100) → Cloud Studio (R2)",
            },
            outAbs,
            300
          );
          const wallSec = (Date.now() - t0) / 1000;
          totalKfCount++;
          totalKfSec += wallSec;
          kf.imagePath = rel;
          kf.status = "ready";
          updatedKf = true;
          console.log(
            `    [KF] Sh${sh.shot_number} beat ${i + 1}/${kfs.length} OK -> ${wallSec.toFixed(1)}s wall` +
              (gpuSec != null ? ` (${gpuSec.toFixed(1)}s RTX)` : "")
          );
        }
        if (updatedKf) {
          const firstImg = kfs[0]?.imagePath || sh.storyboard_image_path;
          await pool.query(
            "UPDATE shots SET keyframes_json = $1::jsonb, storyboard_image_path = $2 WHERE id = $3",
            [JSON.stringify(kfs), firstImg, sh.id]
          );
        }
      }

      // PHASE B: Render all I2V video beats for this mini-batch on RTX 3090 (ZERO model swaps!)
      console.log(`  [Phase B] Rendering AI video motion for batch ${Math.floor(bStart / effBatchSize) + 1} on RTX 3090 (${VIDEO_MODEL})...`);
      for (const item of batch) {
        const { sh, kfs, wavPaths, targetDur, segCount } = item;
        // Cap segments to <=4.0s (97 frames @ 24fps) — LTX-Video 0.9.7 temporal coherence sweet spot (prevents character drift/morphing!)
        const segDur = Math.min(4.0, Math.max(3.1, targetDur / segCount + 0.25));
        const segPaths = [];
        const shotT0 = Date.now();
        let gpuSegsOk = false;

        try {
          for (let i = 0; i < segCount; i++) {
            const kf = kfs[Math.min(i, kfs.length - 1)];
            const kfAbs = path.join(DATA_DIR, kf.imagePath);
            const kfB64 = fs.readFileSync(kfAbs).toString("base64");
            const segOut = path.join(TMP_SEG_DIR, `ep${EPISODE_NUM}_sh${sh.shot_number}_${sh.id}_seg${i}_${Date.now()}.mp4`);
            const motionPrompt = `Subtle slow cinematic camera drift, gentle wind in cloaks and hair, soft flickering starlight and drifting mist, characters remain completely stable and consistent with natural micro-expressions. ${kf.prompt}`;
            const t0 = Date.now();
            const gpuSec = await renderRemoteBinary(
              "/render/video",
              {
                prompt: motionPrompt,
                keyframeBase64: kfB64,
                mode: "i2v",
                durationSec: segDur,
                width: VID_WIDTH,
                height: VID_HEIGHT,
                fps: VID_FPS,
                steps: VID_STEPS,
                seed: 42 + sh.shot_number * 100 + i * 17,
                jobLabel: `Part ${EPISODE_NUM} · Sc${sc.scene_number} Sh${sh.shot_number} · Video Beat ${i + 1}/${segCount}`,
                model: VIDEO_MODEL,
                syncTarget: "Local Studio (:3100) → Cloud Studio (R2)",
              },
              segOut,
              600
            );
            const wallSec = (Date.now() - t0) / 1000;
            totalVidSegs++;
            totalVidSec += wallSec;
            segPaths.push(segOut);
            console.log(
              `    [VID] Sh${sh.shot_number} seg ${i + 1}/${segCount} (${segDur.toFixed(1)}s clip) OK -> ${wallSec.toFixed(1)}s wall` +
                (gpuSec != null ? ` (${gpuSec.toFixed(1)}s RTX)` : "")
            );
          }

          gpuSegsOk = true;
          const jobSegs = [...segPaths];
          const jobWavs = [...wavPaths];
          const outVideoRel = path.join("projects", PROJECT_ID, "videos", `shot_${sh.id}.mp4`);
          const outProxyRel = path.join("projects", PROJECT_ID, "proxies", `proxy_${sh.id}.mp4`);
          const outVideoAbs = path.join(DATA_DIR, outVideoRel);
          const outProxyAbs = path.join(DATA_DIR, outProxyRel);
          processedShots++;
          const shotIdx = processedShots;
          enqueueCpuTask(`Shot ${sh.shot_number} stitch`, async () => {
            try {
              await stitchAndMuxShot({ segPaths: jobSegs, wavPaths: jobWavs, targetDur, outVideoAbs, outProxyAbs });
              const finalDur = await probeDuration(outVideoAbs);
              await pool.query(
                "UPDATE shots SET video_path = $1, proxy_path = $2, duration_sec = $3, status = 'ready', error = NULL WHERE id = $4",
                [outVideoRel, outProxyRel, Number((finalDur || targetDur).toFixed(2)), sh.id]
              );
              const shotWall = (Date.now() - shotT0) / 1000;
              console.log(
                `  [SHOT OK] Part ${EPISODE_NUM} Sh${sh.shot_number} (${segCount} segs -> ${finalDur.toFixed(1)}s video) stitched async (${shotWall.toFixed(1)}s total, done=${shotIdx})`
              );
            } finally {
              for (const p of jobSegs) {
                try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
              }
            }
          });
        } finally {
          if (!gpuSegsOk) {
            for (const p of segPaths) {
              try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
            }
          }
        }
      }
    }

    if (ONLY_SHOT_NUM === 0) {
      enqueueCpuTask(`Scene ${sc.scene_number} master`, () => assembleSceneMaster(ep, sc));
    }

    if (LIMIT_SHOTS > 0 && processedShots >= LIMIT_SHOTS) break;
  }

  await cpuTail;
  const totalRunSec = (Date.now() - runT0) / 1000;
  console.log("\n========================================================");
  console.log(`RTX 3090 BENCHMARK / RUN SUMMARY (Part ${EPISODE_NUM})`);
  console.log(`  Shots Completed : ${processedShots}`);
  console.log(`  Keyframes       : ${totalKfCount} (avg ${totalKfCount ? (totalKfSec / totalKfCount).toFixed(1) : 0}s / image)`);
  console.log(`  Video Segments  : ${totalVidSegs} (avg ${totalVidSegs ? (totalVidSec / totalVidSegs).toFixed(1) : 0}s / ~5s clip)`);
  console.log(`  Total Wall Time : ${totalRunSec.toFixed(1)}s (${(totalRunSec / 60).toFixed(2)} min)`);
  console.log("========================================================");

  await pool.end();
}

main().catch((e) => {
  console.error("[FATAL]", e);
  process.exit(1);
});
