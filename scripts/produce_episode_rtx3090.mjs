import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import {
  getWorkerDiagnostics,
  parseWorkerTargets,
  renderRemoteBinary as clientRenderRemoteBinary,
} from "./lib/rtx3090_client.mjs";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, "..");
const require = createRequire(path.join(WORKSPACE_ROOT, "package.json"));
const { Pool } = require("pg");

// CLI args (100% backwards-compatible + v2.10.38 multi-worker, two-pass sweep & beat reroll):
//   node scripts/produce_episode_rtx3090.mjs [--episode 6]
//     [--worker http://192.168.1.206:8789 | cloud] [--workers http://127.0.0.1:8789,http://192.168.1.206:8789]
//     [--image-model Tongyi-MAI/Z-Image-Turbo] [--video-model Lightricks/LTX-Video-0.9.7-distilled]
//     [--img-steps 8] [--vid-steps 8] [--width 896] [--height 512] [--fps 24]
//     [--limit 0] [--shot-number 0] [--reroll-beat -1] [--reroll-beats 1,4] [--reroll-kfs 7] [--seed 0]
//     [--batch-size 0] [--all-keyframes-first | --per-scene-batches] [--force]
const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = argv.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < argv.length) return argv[idx + 1];
  return fallback;
}
const hasFlag = (name) => argv.includes(`--${name}`);

const EPISODE_NUM = Number(getArg("episode", "5"));
const RAW_WORKERS = getArg("workers", "") || getArg("worker", process.env.COMPANION_URL || "http://192.168.1.206:8789");
const WORKER_URLS = parseWorkerTargets(RAW_WORKERS);
const EXPLICIT_VIDEO_MODEL = getArg("video-model", "");
const IMAGE_MODEL = getArg("image-model", "Tongyi-MAI/Z-Image-Turbo");
const IMG_STEPS = Number(getArg("img-steps", "8"));
const VID_STEPS = Number(getArg("vid-steps", "8"));
const EXPLICIT_WIDTH = argv.includes("--width") ? Number(getArg("width", "896")) : 0;
const EXPLICIT_HEIGHT = argv.includes("--height") ? Number(getArg("height", "512")) : 0;
const VID_FPS = Number(getArg("fps", "24"));
const LIMIT_SHOTS = Number(getArg("limit", "0")); // 0 = all remaining shots
const ONLY_SHOT_NUM = Number(getArg("shot-number", "0")); // 0 = all
const REROLL_BEAT = Number(getArg("reroll-beat", "-1")); // >=0 (with --shot-number) rerolls ONLY that beat
const REROLL_BEAT_SET = new Set(
  [
    ...(REROLL_BEAT >= 0 ? [REROLL_BEAT] : []),
    ...String(getArg("reroll-beats", ""))
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && Number.isInteger(Number(s)) && Number(s) >= 0)
      .map(Number),
  ]
);
const REROLL_KF_SET = new Set(
  String(getArg("reroll-kfs", ""))
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && Number.isInteger(Number(s)) && Number(s) >= 0)
    .map(Number)
);
const HAS_SURGICAL_REROLL = REROLL_BEAT_SET.size > 0 || REROLL_KF_SET.size > 0;
const EXPLICIT_SEED = argv.includes("--seed") ? Number(getArg("seed", "0")) : null;
const BATCH_SIZE = Math.max(0, Number(getArg("batch-size", "0"))); // 0 = full scene / two-pass sweep
const ALL_KEYFRAMES_FIRST =
  (hasFlag("all-keyframes-first") || (!hasFlag("per-scene-batches") && BATCH_SIZE === 0)) &&
  ONLY_SHOT_NUM === 0 &&
  LIMIT_SHOTS === 0 &&
  !HAS_SURGICAL_REROLL;
const NO_END_FRAME = hasFlag("no-end-frame");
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
const BEATS_ROOT = path.join(VID_DIR, "beats");
const PROXY_DIR = path.join(DATA_DIR, "projects", PROJECT_ID, "proxies");
const SCENE_DIR = path.join(DATA_DIR, "projects", PROJECT_ID, "scenes");
const TMP_SEG_DIR = path.join(VID_DIR, "_rtx3090_segs");
const AI_CUTOFF_MS = Date.parse("2026-12-12T16:38:00Z");

fs.mkdirSync(KF_DIR, { recursive: true });
fs.mkdirSync(VID_DIR, { recursive: true });
fs.mkdirSync(BEATS_ROOT, { recursive: true });
fs.mkdirSync(PROXY_DIR, { recursive: true });
fs.mkdirSync(SCENE_DIR, { recursive: true });
fs.mkdirSync(TMP_SEG_DIR, { recursive: true });

const ERA_GUARDRAIL =
  "authentic First Age medieval forged iron, rough-hewn stone, timber, wool and woven linen, " +
  "photorealistic natural atmospheric cinema photography, completely wordless with " +
  "no glass sash windows, no modern railings, no contemporary clothing, no text, no subtitles, no watermarks";

const CAMERA_PATH_VECTORS = {
  "Static Locked": "Locked tripod framing with subtle atmospheric mist drift and crisp facial continuity",
  "Slow Push-In": "Slow measured rectilinear dolly push-in, subtle depth separation, natural micro-expressions",
  "Slow Pull-Out": "Slow mournful pull-back revealing architectural scale and atmosphere",
  "Tracking Left": "Smooth level steadicam lateral track left alongside figures in motion",
  "Tracking Right": "Smooth level steadicam lateral track right across landscape and stone architecture",
  "Orbit Arc": "Controlled curved orbital arc moving smoothly around central subject with billowing cloaks",
  "Crane Ascent": "Majestic vertical crane rise revealing towering halls and dramatic lighting shafts",
  "Handheld Breath": "Tactile subtle cinema-verite handheld breathing energy amidst smoke and embers",
  "Whip Pan": "Controlled sweeping pan across illuminated battlements toward focal subject",
};

const CAMERA_BEATS = [
  "Wide establishing mythic vista with gentle atmospheric drift and stable architecture",
  "Medium cinematic shot locked on the central characters with subtle natural breathing and wind in cloaks",
  "Intimate close-up framing capturing steady facial expression, glowing eyes, and rich texture",
  "Dramatic low-angle heroic framing with slow drifting volumetric light shafts and mist",
  "Steady side-angle composition showing measured, realistic character posture and glowing ambiance",
  "Atmospheric wide tableau holding steady on the figures and horizon with drifting embers and mist",
];

let cpuTail = Promise.resolve();
function enqueueCpuTask(label, fn) {
  cpuTail = cpuTail
    .then(() => fn())
    .catch((err) => {
      console.warn(`  [Async CPU Warn] ${label}: ${err?.message || err}`);
    });
  return cpuTail;
}

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://movietime:movietime@localhost:5432/movietime",
});

async function assembleSceneMaster(ep, sc) {
  const shRows = await pool.query(
    "SELECT id, shot_number, video_path FROM shots WHERE scene_id = $1 ORDER BY shot_number",
    [sc.id]
  );
  const absPaths = [];
  for (const row of shRows.rows) {
    const abs = row.video_path ? path.join(DATA_DIR, row.video_path) : "";
    if (!abs || !fs.existsSync(abs) || fs.statSync(abs).size <= 50_000) {
      return false;
    }
    absPaths.push(abs);
  }
  if (absPaths.length === 0) return false;

  const sceneFile = `ep${EPISODE_NUM}_scene_${String(sc.scene_number).padStart(2, "0")}.mp4`;
  const outSceneAbs = path.join(SCENE_DIR, sceneFile);
  const outSceneRel = path.relative(WORKSPACE, outSceneAbs);

  if (!FORCE_RERENDER && fs.existsSync(outSceneAbs) && fs.statSync(outSceneAbs).size > 50_000) {
    const sceneMtime = fs.statSync(outSceneAbs).mtimeMs;
    const newestShot = Math.max(...absPaths.map((p) => fs.statSync(p).mtimeMs));
    if (sceneMtime >= newestShot) return true;
  }

  let queuedRemote = false;
  const primaryWorker = WORKER_URLS[0];
  if (primaryWorker && !primaryWorker.startsWith("https://")) {
    try {
      await curlJson(
        `${primaryWorker}/scenes/assemble`,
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
    const tmpOut = `${outSceneAbs}.tmp.${process.pid}.mp4`;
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
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-video_track_timescale", "12288",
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

function cleanPromptText(s) {
  return String(s || "")
    .replace(/THEME\s+(INTRO|OUTRO)[^.,;]*/gi, "Opening mythic vista of First Age Beleriand, ancient silver-leafed forest of Doriath under starlight and rising dawn mist")
    .replace(/THE SILMARILLION ILLUSTRATED[^.,;]*/gi, "")
    .replace(/PART\s+[IVX0-9]+:[^.,;]*/gi, "")
    .replace(/CH(APTER)?\s+[IVX0-9]+(\s*·\s*SEQ\s*\d+\/\d+)?/gi, "")
    .replace(/\b(title card|text overlay|opening title|credits|subtitle|typography|watermark)\b/gi, "")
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
  try {
    const res = await fetch(url, {
      method: payload !== undefined ? "POST" : "GET",
      headers: payload !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: payload !== undefined ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(timeoutSec * 1000),
    });
    if (res.ok) return await res.json();
  } catch {}
  const args = ["--noproxy", "*", "-sS", "--max-time", String(timeoutSec)];
  if (payload !== undefined) {
    args.push("-X", "POST", "-H", "Content-Type: application/json", "-d", JSON.stringify(payload));
  }
  args.push(url);
  const { stdout } = await execFileAsync("curl", args, { maxBuffer: 50 * 1024 * 1024 });
  return JSON.parse(stdout);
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

/**
 * Single-pass broadcast muxer:
 * - Scales/crops & super-res sharpens (`cas=0.28`) directly to 1920x1080 @ 24fps (timescale 12288)
 * - Outputs BOTH 1080p master and 720p NLE proxy in ONE FFmpeg `split=2` + `asplit=2` pass!
 * - Inserts natural 400ms inter-speaker breathing pauses between dialogue lines (read-only on locked dlg_*.wav!)
 */
async function stitchAndMuxShot({ segPaths, wavPaths, targetDur, outVideoAbs, outProxyAbs }) {
  const concatFile = `${outVideoAbs}.concat.${process.pid}.txt`;
  const tmpMaster = `${outVideoAbs}.tmp.${process.pid}.mp4`;
  const tmpProxy = `${outProxyAbs}.tmp.${process.pid}.mp4`;
  fs.writeFileSync(
    concatFile,
    segPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"),
    "utf-8"
  );

  const validWavs = wavPaths.filter((p) => p && fs.existsSync(p));
  const ffArgs = ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", concatFile];

  const videoGraph =
    "[0:v:0]scale=1920:1080:flags=lanczos:force_original_aspect_ratio=increase," +
    "crop=1920:1080,cas=0.28,fps=24,format=yuv420p,split=2[v1080][v720in];" +
    "[v720in]scale=1280:720:flags=bilinear[v720]";

  if (validWavs.length > 0) {
    const subFilters = [];
    const voiceLabels = [];
    validWavs.forEach((w, i) => {
      const idx = i + 1;
      ffArgs.push("-i", w);
      const pausePad = i < validWavs.length - 1 ? ",apad=pad_dur=0.40" : "";
      subFilters.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=in:st=0:d=0.015${pausePad}[v${i}]`);
      voiceLabels.push(`[v${i}]`);
    });
    const concatAudio =
      voiceLabels.length > 1
        ? `${voiceLabels.join("")}concat=n=${voiceLabels.length}:v=0:a=1[vall]`
        : `${voiceLabels[0]}anull[vall]`;
    const audioGraph = [
      ...subFilters,
      concatAudio,
      "[vall]adelay=250|250,apad,asplit=2[a1080][a720]",
    ].join(";");
    ffArgs.push(
      "-filter_complex",
      `${videoGraph};${audioGraph}`,
      "-map", "[v1080]", "-map", "[a1080]",
      "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-video_track_timescale", "12288",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart",
      tmpMaster,
      "-map", "[v720]", "-map", "[a720]",
      "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-g", "12", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "96k", "-movflags", "+faststart",
      tmpProxy
    );
  } else {
    ffArgs.push(
      "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-filter_complex",
      `${videoGraph};[1:a:0]asplit=2[a1080][a720]`,
      "-map", "[v1080]", "-map", "[a1080]",
      "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-video_track_timescale", "12288",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart",
      tmpMaster,
      "-map", "[v720]", "-map", "[a720]",
      "-t", String(targetDur),
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-g", "12", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "96k", "-movflags", "+faststart",
      tmpProxy
    );
  }

  try {
    await execFileAsync(FFMPEG_BIN, ffArgs, { maxBuffer: 50 * 1024 * 1024 });
    fs.renameSync(tmpMaster, outVideoAbs);
    fs.renameSync(tmpProxy, outProxyAbs);
  } finally {
    for (const f of [concatFile, tmpMaster, tmpProxy]) {
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch {}
    }
  }
}

function getWorkerVideoProfile(wInfo) {
  const isMlx = Boolean(wInfo.isMacMlx);
  const videoModel = EXPLICIT_VIDEO_MODEL
    ? (isMlx && EXPLICIT_VIDEO_MODEL.toLowerCase().includes("ltx-video") ? "dgrauet/ltx-2.3-mlx-q4" : EXPLICIT_VIDEO_MODEL)
    : (isMlx ? "dgrauet/ltx-2.3-mlx-q4" : "Lightricks/LTX-Video-0.9.7-distilled");
  const width = EXPLICIT_WIDTH || (isMlx ? 768 : 896);
  const height = EXPLICIT_HEIGHT || (isMlx ? 448 : 512);
  return { videoModel, width, height };
}

async function main() {
  const healthyWorkers = [];
  for (const url of WORKER_URLS) {
    try {
      const diag = await getWorkerDiagnostics(url);
      const isMacMlx = Boolean(diag.isAppleSilicon && (diag.mlxReady || diag.mlxEngines?.ltxMlxBin));
      if (diag.cudaAvailable || isMacMlx) {
        healthyWorkers.push({ url, diag, isMacMlx });
      } else {
        console.warn(`[WARN] Worker ${url} has neither CUDA nor MLX ready (skipping).`);
      }
    } catch (err) {
      console.warn(`[WARN] Could not reach worker ${url}: ${err?.message || err}`);
    }
  }

  if (healthyWorkers.length === 0) {
    throw new Error(`ABORTING: No healthy GPU worker found across [${WORKER_URLS.join(", ")}]`);
  }

  console.log(`=== GPU Episode Producer v2.10.38 (Part ${EPISODE_NUM}) ===`);
  for (const w of healthyWorkers) {
    const prof = getWorkerVideoProfile(w);
    console.log(`Worker: ${w.url} | v${w.diag.version} | backend=${w.isMacMlx ? "Apple Silicon MLX" : `CUDA (${w.diag.cudaVersion})`} | Video=${prof.videoModel} (${prof.width}x${prof.height})`);
  }
  console.log(
    `Sweep Mode: ${
      ALL_KEYFRAMES_FIRST
        ? "Two-Pass Episode Sweep (--all-keyframes-first: ZERO model swaps!)"
        : HAS_SURGICAL_REROLL
          ? `Surgical Reroll (beats=[${[...REROLL_BEAT_SET].join(",")}], kfs=[${[...REROLL_KF_SET].join(",")}])`
          : `Per-Scene Batches (batchSize=${BATCH_SIZE || "scene"})`
    }`
  );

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

  const preparedAll = [];
  const sceneRemainingCount = new Map();

  for (const sc of scRes.rows) {
    if (/CHAPTER CUT-OVER/i.test(sc.heading || "")) continue;
    const shRes = await pool.query("SELECT * FROM shots WHERE scene_id = $1 ORDER BY shot_number", [sc.id]);
    const loc = locMap.get(sc.location_id);

    const pendingShots = [];
    for (const sh of shRes.rows) {
      if (ONLY_SHOT_NUM > 0 && sh.shot_number !== ONLY_SHOT_NUM) continue;
      const vp = sh.video_path ? path.join(DATA_DIR, sh.video_path) : "";
      const alreadyUpgraded =
        !FORCE_RERENDER &&
        !HAS_SURGICAL_REROLL &&
        vp &&
        fs.existsSync(vp) &&
        fs.statSync(vp).mtimeMs >= AI_CUTOFF_MS &&
        fs.statSync(vp).size > 50_000;
      if (alreadyUpgraded) continue;
      pendingShots.push(sh);
      if (LIMIT_SHOTS > 0 && preparedAll.length + pendingShots.length >= LIMIT_SHOTS) break;
    }

    if (pendingShots.length === 0) {
      if (ONLY_SHOT_NUM === 0 && !HAS_SURGICAL_REROLL) {
        enqueueCpuTask(`Scene ${sc.scene_number} assemble`, () => assembleSceneMaster(ep, sc));
      }
      continue;
    }

    sceneRemainingCount.set(sc.id, pendingShots.length);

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
        if (wavPaths.length > 1) sumAudio += (wavPaths.length - 1) * 0.40;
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
        .slice(0, 4)
        .map((c) => `${cleanPromptText(c.prompt_dna)}${c.wardrobe ? `, wearing ${cleanPromptText(c.wardrobe)}` : ""}`)
        .filter(Boolean)
        .join("; ");
      const locContext = loc
        ? `${cleanPromptText(loc.description)}, ${cleanPromptText(loc.lighting_mood)}`
        : "Mythic First Age Middle-earth wilderness";

      const mc = sh.motion_control_json && typeof sh.motion_control_json === "object" ? sh.motion_control_json : {};
      const camVec = mc.cameraPath && CAMERA_PATH_VECTORS[mc.cameraPath] ? CAMERA_PATH_VECTORS[mc.cameraPath] : null;
      const lensMm = Number(mc.lensFocalMm || (sh.shot_type === "Close-Up" ? 85 : sh.shot_type === "Wide" ? 24 : 50));
      const motionIntensity = Number(mc.motionIntensity || 4);

      const stripTextTriggers = (s) =>
        String(s || "")
          .replace(/Cinematic live-action sequence from[^:]*:\s*/gi, "")
          .replace(/["“”][^"“”]{1,260}["“”]/g, " ")
          .replace(/‘[^’]{1,260}’/g, " ")
          .replace(/\b(said|spoke|cried|answered|whispered|saying|replied)\b[^.,;!?]{0,60}/gi, " ")
          .replace(/\s+/g, " ")
          .trim();

      for (let i = 0; i < kfs.length; i++) {
        const rawBeat = stripTextTriggers(cleanPromptText(beats[i] || kfs[i].prompt || sh.action_prompt || sc.heading));
        const fallbackBeat = stripTextTriggers(cleanPromptText(sh.action_prompt || sc.heading));
        const beatText = rawBeat.length >= 12 ? rawBeat : fallbackBeat;
        const angle = camVec || CAMERA_BEATS[(i + sh.shot_number) % CAMERA_BEATS.length];
        const pureVisual = `${lensMm}mm cinema framing, ${angle}. ${locContext.slice(0, 220)}. ${
          charContext ? `${charContext.slice(0, 380)}.` : ""
        }`.trim();
        kfs[i].angle = angle;
        kfs[i].pureVisualPrompt = pureVisual;
        kfs[i].prompt = `${pureVisual}${beatText ? ` ${beatText.slice(0, 150)}.` : ""}`.trim();
      }
      preparedAll.push({ sc, sh, kfs, wavPaths, targetDur, segCount, motionIntensity, lensMm });
    }

    if (LIMIT_SHOTS > 0 && preparedAll.length >= LIMIT_SHOTS) break;
  }

  async function renderMissingKeyframesForItem(item, workerUrl) {
    const { sc, sh, kfs } = item;
    let updatedKf = false;
    for (let i = 0; i < kfs.length; i++) {
      const kf = kfs[i];
      const isTargetKf = REROLL_KF_SET.has(i);
      const hasPng =
        !FORCE_RERENDER &&
        !isTargetKf &&
        kf.imagePath &&
        !String(kf.imagePath).endsWith(".svg") &&
        fs.existsSync(path.join(DATA_DIR, kf.imagePath));
      if (hasPng) continue;

      const fn = `kf_${sh.id}_${i}_rtx_${Date.now()}.png`;
      const outAbs = path.join(KF_DIR, fn);
      const rel = path.join("projects", PROJECT_ID, "keyframes", fn);
      const t0 = Date.now();
      let gpuSec = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const basePrompt = attempt === 0 ? kf.prompt : (kf.pureVisualPrompt || kf.prompt);
        const fullPrompt = `Epic live-action mythic fantasy film still (${item.lensMm}mm anamorphic lens), ${basePrompt} ${ERA_GUARDRAIL}. Strictly wordless pure live-action photography with zero text, no letters, no titles, no signs, no carved runes, no subtitles, no watermarks.`;
        const kfSeed = (42 + sh.shot_number * 100 + i * 13) + attempt * 7919 + (isTargetKf ? 31337 : 0);
        gpuSec = await clientRenderRemoteBinary(
          workerUrl,
          "/render/image",
          {
            prompt: fullPrompt,
            width: 1024,
            height: 576,
            steps: IMG_STEPS,
            seed: kfSeed,
            jobLabel: `Part ${EPISODE_NUM} · Sc${sc.scene_number} Sh${sh.shot_number} · Keyframe ${i + 1}/${kfs.length}${attempt > 0 ? ` (OCR retry ${attempt})` : ""}`,
            model: IMAGE_MODEL,
            syncTarget: "Local Studio (:3100) → Cloud Studio (R2)",
          },
          outAbs,
          300
        );
        if (!fs.existsSync("/tmp/vision_ocr_scan") || !fs.existsSync(outAbs)) break;
        try {
          const ocrRaw = execFileSync("/tmp/vision_ocr_scan", [outAbs], { encoding: "utf8" });
          const ocrHits = JSON.parse(ocrRaw).filter((h) => (h.confidence || 0) >= 0.45 && /[A-Za-z]{3,}/.test(h.text || ""));
          if (ocrHits.length === 0) break;
          console.log(
            `    [KF-OCR-RETRY] Sh${sh.shot_number} kf ${i + 1}/${kfs.length} attempt ${attempt + 1}/3 detected text: ${ocrHits.map((h) => h.text).join(" | ")}`
          );
        } catch {
          break;
        }
      }
      const wallSec = (Date.now() - t0) / 1000;
      totalKfCount++;
      totalKfSec += wallSec;
      kf.imagePath = rel;
      kf.status = "ready";
      updatedKf = true;
      console.log(
        `    [KF] Sh${sh.shot_number} beat ${i + 1}/${kfs.length} OK -> ${wallSec.toFixed(1)}s wall` +
          (gpuSec != null ? ` (${gpuSec.toFixed(1)}s GPU)` : "")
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

  async function renderShotVideosAndMux(item, wInfo) {
    const { sc, sh, kfs, wavPaths, targetDur, segCount, motionIntensity } = item;
    const { videoModel, width, height } = getWorkerVideoProfile(wInfo);
    const segDur = Math.min(4.0, Math.max(3.1, targetDur / segCount + 0.25));
    const shotBeatDir = path.join(BEATS_ROOT, sh.id);
    fs.mkdirSync(shotBeatDir, { recursive: true });
    const segPaths = [];
    const shotT0 = Date.now();

    for (let i = 0; i < segCount; i++) {
      const beatPath = path.join(shotBeatDir, `beat_${i}.mp4`);
      const isTargetReroll = REROLL_BEAT_SET.has(i);
      const beatCached =
        !FORCE_RERENDER &&
        !isTargetReroll &&
        fs.existsSync(beatPath) &&
        fs.statSync(beatPath).size > 20_000 &&
        fs.statSync(beatPath).mtimeMs >= AI_CUTOFF_MS;

      if (beatCached) {
        segPaths.push(beatPath);
        if (HAS_SURGICAL_REROLL) {
          console.log(`    [REUSE] Sh${sh.shot_number} beat ${i + 1}/${segCount} cached (${path.basename(beatPath)})`);
        }
        continue;
      }

      const kf = kfs[Math.min(i, kfs.length - 1)];
      const kfAbs = path.join(DATA_DIR, kf.imagePath);
      const kfB64 = fs.readFileSync(kfAbs).toString("base64");

      let endKfB64 = "";
      if (!NO_END_FRAME && i + 1 < kfs.length && motionIntensity <= 6) {
        const nextKf = kfs[i + 1];
        const nextAbs = nextKf?.imagePath ? path.join(DATA_DIR, nextKf.imagePath) : "";
        if (nextAbs && nextAbs !== kfAbs && fs.existsSync(nextAbs)) {
          endKfB64 = fs.readFileSync(nextAbs).toString("base64");
        }
      }

      const tmpBeatOut = path.join(shotBeatDir, `beat_${i}.tmp.${process.pid}.${Date.now()}.mp4`);
      const seedVal =
        isTargetReroll && EXPLICIT_SEED !== null
          ? EXPLICIT_SEED + i * 17
          : isTargetReroll
            ? ((Date.now() % 90000) + 1000 + i * 31)
            : EXPLICIT_SEED !== null
              ? EXPLICIT_SEED + i * 17
              : 42 + sh.shot_number * 100 + i * 17;

      const beatAngle = kf.angle || "slow cinematic camera push";
      const motionPrompt =
        `${item.lensMm}mm live-action film shot, ${beatAngle}. Subtle slow cinematic camera drift, gentle natural wind in cloaks, hair, mist, and embers, ` +
        `subtle breathing and natural eye movement, characters, faces, and armor remain completely stable and consistent with zero morphing. ` +
        `Completely silent wordless live-action photography, strictly clean frame with no text, no subtitles, no captions, no titles, no letters, no runes, no signs, no watermarks.`;

      const t0 = Date.now();
      const gpuSec = await clientRenderRemoteBinary(
        wInfo.url,
        "/render/video",
        {
          prompt: motionPrompt,
          keyframeBase64: kfB64,
          endKeyframeBase64: endKfB64,
          endKeyframeStrength: 0.80,
          mode: "i2v",
          durationSec: segDur,
          width,
          height,
          fps: VID_FPS,
          steps: VID_STEPS,
          seed: seedVal,
          jobLabel: `Part ${EPISODE_NUM} · Sc${sc.scene_number} Sh${sh.shot_number} · Video Beat ${i + 1}/${segCount}`,
          model: videoModel,
          syncTarget: "Local Studio (:3100) → Cloud Studio (R2)",
        },
        tmpBeatOut,
        600
      );
      fs.renameSync(tmpBeatOut, beatPath);
      const wallSec = (Date.now() - t0) / 1000;
      totalVidSegs++;
      totalVidSec += wallSec;
      segPaths.push(beatPath);
      console.log(
        `    [VID] Sh${sh.shot_number} beat ${i + 1}/${segCount} (${segDur.toFixed(1)}s${endKfB64 ? " · Start→End" : ""}) OK -> ${wallSec.toFixed(1)}s wall` +
          (gpuSec != null ? ` (${gpuSec.toFixed(1)}s GPU)` : "")
      );
    }

    const outVideoRel = path.join("projects", PROJECT_ID, "videos", `shot_${sh.id}.mp4`);
    const outProxyRel = path.join("projects", PROJECT_ID, "proxies", `proxy_${sh.id}.mp4`);
    const outVideoAbs = path.join(DATA_DIR, outVideoRel);
    const outProxyAbs = path.join(DATA_DIR, outProxyRel);
    processedShots++;
    const shotIdx = processedShots;

    enqueueCpuTask(`Shot ${sh.shot_number} 1080p mux`, async () => {
      await stitchAndMuxShot({ segPaths, wavPaths, targetDur, outVideoAbs, outProxyAbs });
      const finalDur = await probeDuration(outVideoAbs);
      await pool.query(
        "UPDATE shots SET video_path = $1, proxy_path = $2, duration_sec = $3, status = 'ready', error = NULL WHERE id = $4",
        [outVideoRel, outProxyRel, Number((finalDur || targetDur).toFixed(2)), sh.id]
      );
      const shotWall = (Date.now() - shotT0) / 1000;
      console.log(
        `  [SHOT OK 1080p] Part ${EPISODE_NUM} Sh${sh.shot_number} (${segCount} beats -> ${finalDur.toFixed(1)}s) muxed in 1 pass (${shotWall.toFixed(1)}s total, done=${shotIdx})`
      );

      const rem = (sceneRemainingCount.get(sc.id) || 1) - 1;
      sceneRemainingCount.set(sc.id, rem);
      if (rem <= 0 && ONLY_SHOT_NUM === 0 && !HAS_SURGICAL_REROLL) {
        await assembleSceneMaster(ep, sc);
      }
    });
  }

  if (preparedAll.length > 0) {
    if (ALL_KEYFRAMES_FIRST) {
      // === PASS 1: Render ALL missing keyframes across entire episode (ONE image model load total!) ===
      console.log(`\n=== PASS 1/2: Episode-Wide Keyframes Sweep (${preparedAll.length} pending shot(s)) ===`);
      let kfCursor = 0;
      await Promise.all(
        healthyWorkers.map(async (wInfo) => {
          while (true) {
            const idx = kfCursor++;
            if (idx >= preparedAll.length) break;
            await renderMissingKeyframesForItem(preparedAll[idx], wInfo.url);
          }
        })
      );

      // === PASS 2: Render ALL video beats with work-stealing multi-GPU queue ===
      console.log(`\n=== PASS 2/2: Episode-Wide Video Sweep across ${healthyWorkers.length} GPU worker(s) ===`);
      let vidCursor = 0;
      await Promise.all(
        healthyWorkers.map(async (wInfo) => {
          while (true) {
            const idx = vidCursor++;
            if (idx >= preparedAll.length) break;
            await renderShotVideosAndMux(preparedAll[idx], wInfo);
          }
        })
      );
    } else {
      // Scene/mini-batch or single-shot / surgical beat reroll mode
      const effBatchSize = BATCH_SIZE > 0 ? BATCH_SIZE : preparedAll.length;
      for (let bStart = 0; bStart < preparedAll.length; bStart += effBatchSize) {
        const batch = preparedAll.slice(bStart, bStart + effBatchSize);
        let kfCursor = 0;
        await Promise.all(
          healthyWorkers.map(async (wInfo) => {
            while (true) {
              const idx = kfCursor++;
              if (idx >= batch.length) break;
              await renderMissingKeyframesForItem(batch[idx], wInfo.url);
            }
          })
        );
        let vidCursor = 0;
        await Promise.all(
          healthyWorkers.map(async (wInfo) => {
            while (true) {
              const idx = vidCursor++;
              if (idx >= batch.length) break;
              await renderShotVideosAndMux(batch[idx], wInfo);
            }
          })
        );
      }
    }
  }

  await cpuTail;
  const totalRunSec = (Date.now() - runT0) / 1000;
  console.log("\n========================================================");
  console.log(`GPU EPISODE PRODUCER SUMMARY v2.10.38 (Part ${EPISODE_NUM})`);
  console.log(`  Workers Active  : ${healthyWorkers.map((w) => w.url).join(", ")}`);
  console.log(`  Shots Completed : ${processedShots}`);
  console.log(`  Keyframes       : ${totalKfCount} (avg ${totalKfCount ? (totalKfSec / totalKfCount).toFixed(1) : 0}s / image)`);
  console.log(`  Video Beats     : ${totalVidSegs} (avg ${totalVidSegs ? (totalVidSec / totalVidSegs).toFixed(1) : 0}s / beat)`);
  console.log(`  Total Wall Time : ${totalRunSec.toFixed(1)}s (${(totalRunSec / 60).toFixed(2)} min)`);
  console.log("========================================================");

  await pool.end();
}

main().catch((e) => {
  console.error("[FATAL]", e);
  process.exit(1);
});
