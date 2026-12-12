import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const WORKSPACE = "/Users/te451223/Downloads/movie time";
const FFMPEG_BIN = [
  path.join(WORKSPACE, "node_modules", "ffmpeg-static", "ffmpeg"),
  path.join(WORKSPACE, "local_engines", "ltx-2-mlx", ".venv", "bin", "ffmpeg"),
  "ffmpeg",
].find((p) => p === "ffmpeg" || fs.existsSync(p));
const KOKORO_PY = path.join(WORKSPACE, "local_engines", "kokoro-venv", "bin", "python3");
const KOKORO_DIR = path.join(WORKSPACE, "local_engines", "kokoro-models");
const MFLUX_GEN = "/Users/te451223/.local/bin/mflux-generate";
const SD_CLI_MAC = path.join(WORKSPACE, "local_engines", "sd-cpp-mac", "sd-cli");
const HF_CACHE_ROOT = path.join(process.env.HOME || "/Users/te451223", ".cache", "huggingface", "hub");
const EXPORTS_ROOT = path.join(WORKSPACE, "exports", "explainers_h3");

const argv = process.argv.slice(2);
function getArg(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : fallback;
}
const hasFlag = (name) => argv.includes(`--${name}`);

const SCRIPTS_ARG = getArg("scripts", "01_morgoth_saurons_master,02_beings_older_than_sauron,03_untold_life_of_galadriel");
const FLUX_MODEL = getArg("flux-model", "dhairyashil/FLUX.1-dev-mflux-4bit");
const FLUX_STEPS = Number(getArg("flux-steps", "14"));
const H3_STEPS = Number(getArg("h3-steps", "8"));
const H3_WIDTH = Number(getArg("h3-width", "832"));
const H3_HEIGHT = Number(getArg("h3-height", "480"));
const H3_FRAMES = Number(getArg("h3-frames", "96")); // 4.0s @ 24fps (sweet spot for Mac Metal 4 30GB working set)
const ALL_H3 = hasFlag("all-h3");
const ONLY_PHASE = getArg("phase", "all"); // all | audio | flux | h3 | assemble
const BEAT_LIMIT = Number(getArg("limit-beats", "0"));

function safeEnv() {
  const env = { ...process.env, PYTHONUNBUFFERED: "1" };
  for (const k of ["SSL_CERT_FILE", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE"]) {
    if (env[k] && !fs.existsSync(env[k])) delete env[k];
  }
  return env;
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

async function hasAudioStream(absPath) {
  try {
    await execFileAsync(FFMPEG_BIN, ["-i", absPath], { maxBuffer: 5 * 1024 * 1024 });
    return false;
  } catch (err) {
    const out = String(err?.stderr || err?.stdout || "");
    return /Audio:\s*\w+/i.test(out);
  }
}

function findMacH3Weights() {
  const repoDir = path.join(HF_CACHE_ROOT, "models--unsloth--MiniMax-H3-GGUF");
  const snapRoot = path.join(repoDir, "snapshots");
  const roots = [];
  if (fs.existsSync(snapRoot)) {
    const snaps = fs.readdirSync(snapRoot)
      .map((n) => path.join(snapRoot, n))
      .filter((p) => fs.statSync(p).isDirectory())
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    roots.push(...snaps);
  }
  roots.push(repoDir);

  const found = {};
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === "blobs" && Object.keys(found).length > 0) continue;
        walk(full);
      } else {
        const nm = ent.name.toLowerCase();
        if (nm.endsWith(".incomplete")) continue;
        if (nm.includes("fl2va") && nm.endsWith(".gguf") && !found.diffusion) found.diffusion = fs.realpathSync(full);
        else if (nm.includes("qwen3vl") && nm.endsWith(".gguf") && !found.llm) found.llm = fs.realpathSync(full);
        else if (nm.includes("video_vae") && nm.endsWith(".safetensors") && !found.vae) found.vae = fs.realpathSync(full);
        else if (nm.includes("audio_vae") && nm.endsWith(".safetensors") && !found.audioVae) found.audioVae = fs.realpathSync(full);
      }
    }
  }
  for (const r of roots) {
    walk(r);
    if (found.diffusion && found.llm && found.vae && found.audioVae) break;
  }
  return found;
}

function formatTs(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function escapeDrawtext(s) {
  return String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\u2019")
    .replace(/%/g, "\\%")
    .replace(/\n/g, " ");
}

async function generateKokoroBatch(beats, beatsDir, voice, speed) {
  const todo = [];
  for (const b of beats) {
    const wav = path.join(beatsDir, `b${String(b.beatIndex).padStart(3, "0")}_narr.wav`);
    if (!fs.existsSync(wav) || fs.statSync(wav).size < 2000) {
      todo.push({ idx: b.beatIndex, text: b.narration, out: wav });
    }
  }
  if (todo.length === 0) return;
  const manifestPath = path.join(beatsDir, "_kokoro_batch.json");
  fs.writeFileSync(manifestPath, JSON.stringify({ voice, speed, items: todo }), "utf-8");
  const pyCode = `
import json, os, sys, soundfile as sf
sys.path.insert(0, ${JSON.stringify(path.join(WORKSPACE, "local_engines"))})
try:
    from kokoro_tts import clean_text
except Exception:
    clean_text = lambda s: s
from kokoro_onnx import Kokoro
cfg = json.load(open(${JSON.stringify(manifestPath)}))
k = Kokoro(${JSON.stringify(path.join(KOKORO_DIR, "kokoro-v1.0.onnx"))}, ${JSON.stringify(path.join(KOKORO_DIR, "voices-v1.0.bin"))})
for it in cfg["items"]:
    spoken = clean_text(it["text"])
    samples, sr = k.create(spoken, voice=cfg["voice"], speed=float(cfg["speed"]), lang="en-gb")
    sf.write(it["out"], samples, sr)
    print(f"  [TTS] Beat {it['idx']:03d} -> {len(samples)/sr:.1f}s", flush=True)
`;
  await execFileAsync(KOKORO_PY, ["-c", pyCode], { env: safeEnv(), maxBuffer: 25 * 1024 * 1024 });
  try { fs.unlinkSync(manifestPath); } catch {}
}

function runMfluxFlux(prompt, outPng, seed) {
  return new Promise((resolve, reject) => {
    const args = [
      "--model", FLUX_MODEL,
      "--base-model", "dev",
      "--low-ram",
      "--mlx-cache-limit-gb", "14",
      "--width", "1280",
      "--height", "720",
      "--steps", String(FLUX_STEPS),
      "--guidance", "3.5",
      "--seed", String(seed),
      "--prompt", prompt,
      "--output", outPng,
    ];
    const child = spawn(MFLUX_GEN, args, { env: safeEnv() });
    let stderr = "";
    child.stderr.on("data", (d) => { stderr = (stderr + d.toString()).slice(-800); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0 && fs.existsSync(outPng) && fs.statSync(outPng).size > 20_000) resolve();
      else reject(new Error(`mflux FLUX.1-dev exit ${code}: ${stderr.trim()}`));
    });
  });
}

async function runMacH3Video({ weights, prompt, initImg, outMp4, seed, label }) {
  const tmpDir = fs.mkdtempSync(path.join(EXPORTS_ROOT, "_h3tmp_"));
  const resizedKf = path.join(tmpDir, "init.png");
  const rawAvi = path.join(tmpDir, "out.avi");
  try {
    await execFileAsync(FFMPEG_BIN, [
      "-y", "-i", initImg,
      "-vf", `scale=${H3_WIDTH}:${H3_HEIGHT}:force_original_aspect_ratio=increase,crop=${H3_WIDTH}:${H3_HEIGHT}`,
      resizedKf,
    ]);

    const cmd = [
      "-M", "vid_gen",
      "--diffusion-model", weights.diffusion,
      "--llm", weights.llm,
      "--vae", weights.vae,
      "--audio-vae", weights.audioVae,
      "-p", String(prompt).slice(0, 1500),
      "-i", resizedKf,
      "--cfg-scale", "1.0",
      "--steps", String(H3_STEPS),
      "-W", String(H3_WIDTH),
      "-H", String(H3_HEIGHT),
      "--fps", "24",
      "--video-frames", String(H3_FRAMES),
      "--seed", String(seed),
      "--rng", "cpu",
      "--backend", "te=cpu",
      "--offload-to-cpu",
      "--diffusion-fa",
      "-o", rawAvi,
      "-v",
    ];

    await new Promise((resolve, reject) => {
      const child = spawn(SD_CLI_MAC, cmd, {
        env: { ...safeEnv(), DYLD_LIBRARY_PATH: path.dirname(SD_CLI_MAC) },
      });
      let tail = "";
      child.stdout.on("data", (d) => { tail = (tail + d.toString()).slice(-1200); });
      child.stderr.on("data", (d) => { tail = (tail + d.toString()).slice(-1200); });
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`sd-cli H3 (${label}) exit ${code}: ${tail.trim()}`));
      });
    });

    let produced = fs.existsSync(rawAvi) ? rawAvi : "";
    if (!produced) {
      const cands = fs.readdirSync(tmpDir)
        .filter((f) => /\.(avi|webm|mp4|mkv)$/i.test(f))
        .map((f) => path.join(tmpDir, f));
      if (cands.length) produced = cands[0];
    }
    if (!produced || fs.statSync(produced).size < 2048) {
      throw new Error(`sd-cli H3 produced no output for ${label}`);
    }

    await execFileAsync(FFMPEG_BIN, [
      "-y", "-i", produced,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
      "-movflags", "+faststart",
      outMp4,
    ], { maxBuffer: 25 * 1024 * 1024 });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function buildBeatVisualAndSfx({ beat, beatDur, fluxPng, h3Mp4, outVisMp4, outSfxWav, isChapterStart }) {
  const frames = Math.max(24, Math.round(beatDur * 24));
  // Gentle distinct Ken Burns motion per beat for crisp 1080p documentary feel
  const kbVariants = [
    `zoompan=z='min(zoom+0.00055,1.14)':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=24`,
    `zoompan=z='if(lte(zoom,1.0),1.12,max(1.0,zoom-0.00055))':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=24`,
    `zoompan=z='1.10':d=${frames}:x='(iw-iw/zoom)*on/${frames}':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=24`,
    `zoompan=z='1.10':d=${frames}:x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=24`,
  ];
  const kb = kbVariants[beat.beatIndex % kbVariants.length];
  const chFont = fs.existsSync("/System/Library/Fonts/Supplemental/Georgia.ttf")
    ? "fontfile=/System/Library/Fonts/Supplemental/Georgia.ttf:"
    : "";
  const chOverlay = isChapterStart
    ? `,drawbox=x=0:y=890:w=1920:h=110:color=black@0.58:enable='between(t,0.4,5.2)':t=fill,drawtext=${chFont}text='CHAPTER ${beat.chapter}  ·  ${escapeDrawtext(beat.chapterTitle).toUpperCase()}':fontcolor=0xE2BE78:fontsize=34:x=(w-text_w)/2:y=928:enable='between(t,0.4,5.2)'`
    : "";

  const hasH3 = Boolean(h3Mp4 && fs.existsSync(h3Mp4) && fs.statSync(h3Mp4).size > 20_000);
  if (hasH3) {
    const h3Dur = Math.max(3.5, await probeDuration(h3Mp4));
    // Play H3 living cinema clip cleanly at 0.85x dreamy cinema speed (~4.7s) then dissolve smoothly into crisp 1080p FLUX plate!
    const h3PlayDur = Math.min(beatDur, Number((h3Dur * 1.15).toFixed(2)));
    const tailDur = Math.max(0.5, Number((beatDur - h3PlayDur + 0.6).toFixed(2)));
    const tailFrames = Math.max(24, Math.round(tailDur * 24));
    const tailKb = `zoompan=z='min(zoom+0.00045,1.10)':d=${tailFrames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1920x1080:fps=24`;
    const xfadeOffset = Math.max(0.2, Number((h3PlayDur - 0.6).toFixed(2)));

    if (beatDur <= h3PlayDur + 0.4) {
      await execFileAsync(FFMPEG_BIN, [
        "-y", "-i", h3Mp4,
        "-vf", `setpts=1.15*PTS,scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,vignette=PI/5${chOverlay}`,
        "-an", "-t", String(beatDur),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
        outVisMp4,
      ], { maxBuffer: 25 * 1024 * 1024 });
    } else {
      await execFileAsync(FFMPEG_BIN, [
        "-y", "-i", h3Mp4, "-i", fluxPng,
        "-filter_complex",
        `[0:v]setpts=1.15*PTS,scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,format=yuv420p,tpad=stop_mode=clone:stop_duration=0.3[v0];` +
        `[1:v]scale=2560:1440,${tailKb},format=yuv420p[v1];` +
        `[v0][v1]xfade=transition=fade:duration=0.6:offset=${xfadeOffset},vignette=PI/5${chOverlay}[vout]`,
        "-map", "[vout]", "-an", "-t", String(beatDur),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
        outVisMp4,
      ], { maxBuffer: 30 * 1024 * 1024 });
    }

    // Track 2 (SFX Stem for this beat): extract H3 native stereo audio, strictly cap loudness to -31 LUFS,
    // carve 2.2kHz speech pocket, hard-limit peaks, fade smoothly & pad with whisper-quiet ambient bed!
    const h3HasAud = await hasAudioStream(h3Mp4);
    if (h3HasAud) {
      await execFileAsync(FFMPEG_BIN, [
        "-y", "-i", h3Mp4,
        "-f", "lavfi", "-i", `anoisesrc=color=brown:amplitude=0.003:r=48000:d=${beatDur}`,
        "-filter_complex",
        `[0:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=55,lowpass=f=9000,equalizer=f=2200:t=q:w=1.2:g=-5,loudnorm=I=-31:TP=-12:LRA=11,volume=0.52,afade=t=in:st=0:d=0.4,afade=t=out:st=${Math.max(0.5, h3Dur - 0.8).toFixed(2)}:d=0.8,apad=whole_dur=${beatDur}[h3s];` +
        `[1:a]aformat=channel_layouts=stereo,lowpass=f=320,volume=0.35[amb];` +
        `[h3s][amb]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.18[sfxout]`,
        "-map", "[sfxout]", "-t", String(beatDur),
        "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
        outSfxWav,
      ], { maxBuffer: 20 * 1024 * 1024 });
    } else {
      await execFileAsync(FFMPEG_BIN, [
        "-y", "-f", "lavfi", "-i", `anoisesrc=color=brown:amplitude=0.0025:r=48000:d=${beatDur}`,
        "-af", "aformat=channel_layouts=stereo,lowpass=f=300,volume=0.35",
        "-t", String(beatDur), "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
        outSfxWav,
      ]);
    }
  } else {
    // Crisp 1080p FLUX.1-dev animated documentary plate + whisper-quiet atmospheric bed on Track 2
    await execFileAsync(FFMPEG_BIN, [
      "-y", "-i", fluxPng,
      "-vf", `scale=2560:1440,${kb},vignette=PI/5${chOverlay}`,
      "-an", "-t", String(beatDur),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
      outVisMp4,
    ], { maxBuffer: 25 * 1024 * 1024 });

    await execFileAsync(FFMPEG_BIN, [
      "-y", "-f", "lavfi", "-i", `anoisesrc=color=brown:amplitude=0.0025:r=48000:d=${beatDur}`,
      "-af", "aformat=channel_layouts=stereo,lowpass=f=300,volume=0.35",
      "-t", String(beatDur), "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
      outSfxWav,
    ]);
  }
}

async function produceOneExplainer(slug) {
  const scriptPath = path.join(WORKSPACE, "scripts", "explainers", `${slug}.json`);
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Script blueprint missing: ${scriptPath}`);
  }
  const spec = JSON.parse(fs.readFileSync(scriptPath, "utf-8"));
  const beats = BEAT_LIMIT > 0 ? spec.beats.slice(0, BEAT_LIMIT) : spec.beats;

  const outDir = path.join(EXPORTS_ROOT, spec.slug);
  const beatsDir = path.join(outDir, "beats");
  fs.mkdirSync(beatsDir, { recursive: true });

  console.log(`\n=================================================================`);
  console.log(`EXPLAINER: ${spec.title}`);
  console.log(`  Beats: ${beats.length} | Hero H3 Clips: ${ALL_H3 ? beats.length : beats.filter((b) => b.heroH3).length} | Output: ${outDir}`);
  console.log(`=================================================================`);

  // PHASE 1: Generate all Kokoro Narration WAVs (Track 1)
  if (ONLY_PHASE === "all" || ONLY_PHASE === "audio") {
    console.log(`\n[Phase 1/4] Generating Kokoro Narration Track 1 (${beats.length} beats)...`);
    await generateKokoroBatch(beats, beatsDir, spec.voice || "bm_george", spec.voiceSpeed || 0.94);
  }

  // Probe durations & compute exact YouTube chapter timestamps!
  const beatDurs = [];
  const chapterTimestamps = [];
  let cursor = 0;
  let lastCh = -1;
  for (const b of beats) {
    const wav = path.join(beatsDir, `b${String(b.beatIndex).padStart(3, "0")}_narr.wav`);
    const d = fs.existsSync(wav) ? await probeDuration(wav) : 18.0;
    const beatDur = Number((d + 0.65).toFixed(2));
    if (b.chapter !== lastCh) {
      chapterTimestamps.push(`${formatTs(cursor)} ${b.chapterTitle}`);
      lastCh = b.chapter;
    }
    beatDurs.push({ beat: b, wav, dur: beatDur, startSec: cursor });
    cursor += beatDur;
  }
  console.log(`  [Audio Ready] Total narrated runtime: ${(cursor / 60).toFixed(2)} min (${beats.length} beats)`);

  // PHASE 2: Render all bespoke FLUX.1-dev (1280x720) master plates on Apple M5 Max!
  if (ONLY_PHASE === "all" || ONLY_PHASE === "flux") {
    console.log(`\n[Phase 2/4] Rendering FLUX.1-dev (1280x720) master plates on Mac M5 Max (${FLUX_MODEL})...`);
    for (const item of beatDurs) {
      const b = item.beat;
      const outPng = path.join(beatsDir, `b${String(b.beatIndex).padStart(3, "0")}_flux.png`);
      if (fs.existsSync(outPng) && fs.statSync(outPng).size > 20_000) continue;
      const t0 = Date.now();
      await runMfluxFlux(b.fluxPrompt, outPng, 1000 + b.beatIndex * 31);
      console.log(`  [FLUX] ${spec.slug} Beat ${b.beatIndex}/${beats.length} OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }
  }

  // PHASE 3: Render MiniMax-H3-GGUF (Video + Native 32kHz Stereo Audio) Hero Beats on Mac M5 Max Metal 4!
  if (ONLY_PHASE === "all" || ONLY_PHASE === "h3") {
    const h3Targets = beatDurs.filter((x) => ALL_H3 || x.beat.heroH3);
    const weights = findMacH3Weights();
    if (!weights.diffusion || !weights.llm || !weights.vae || !weights.audioVae) {
      console.log(`  [H3 Wait] Waiting for Mac MiniMax-H3-GGUF download to finish (missing: ${["diffusion","llm","vae","audioVae"].filter(k=>!weights[k]).join(",")})...`);
      for (let w = 0; w < 180; w++) {
        await new Promise((r) => setTimeout(r, 15000));
        const chk = findMacH3Weights();
        if (chk.diffusion && chk.llm && chk.vae && chk.audioVae) {
          Object.assign(weights, chk);
          break;
        }
      }
    }
    if (weights.diffusion && weights.llm && weights.vae && weights.audioVae) {
      console.log(`\n[Phase 3/4] Rendering ${h3Targets.length} MiniMax-H3-GGUF Hero Video+Audio beats on Mac M5 Max Metal 4...`);
      for (let idx = 0; idx < h3Targets.length; idx++) {
        const b = h3Targets[idx].beat;
        const fluxPng = path.join(beatsDir, `b${String(b.beatIndex).padStart(3, "0")}_flux.png`);
        const h3Mp4 = path.join(beatsDir, `b${String(b.beatIndex).padStart(3, "0")}_h3_raw.mp4`);
        if (fs.existsSync(h3Mp4) && fs.statSync(h3Mp4).size > 30_000) continue;
        const t0 = Date.now();
        try {
          await runMacH3Video({
            weights,
            prompt: b.h3MotionPrompt,
            initImg: fluxPng,
            outMp4: h3Mp4,
            seed: 5000 + b.beatIndex * 19,
            label: `${spec.slug} B${b.beatIndex}`,
          });
          console.log(`  [H3 Metal 4] ${spec.slug} Hero ${idx + 1}/${h3Targets.length} (Beat ${b.beatIndex}) OK (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
        } catch (err) {
          console.error(`  [H3 Warn] Beat ${b.beatIndex} fell back to FLUX plate: ${err.message.slice(0, 200)}`);
        }
      }
    } else {
      console.warn("  [H3 Warn] MiniMax-H3 weights unavailable after wait — continuing with FLUX plates.");
    }
  }

  // PHASE 4: Assemble Dual-Audio-Track 1080p Broadcast Master + Separate Stems!
  if (ONLY_PHASE === "all" || ONLY_PHASE === "assemble") {
    console.log(`\n[Phase 4/4] Assembling 1080p Dual-Audio-Track Master (${(cursor / 60).toFixed(1)} min) with Auto-Ducked H3 SFX...`);
    const visList = [];
    const narrList = [];
    const sfxList = [];
    let seenCh = -1;

    for (const item of beatDurs) {
      const b = item.beat;
      const pad = String(b.beatIndex).padStart(3, "0");
      const fluxPng = path.join(beatsDir, `b${pad}_flux.png`);
      const h3Mp4 = path.join(beatsDir, `b${pad}_h3_raw.mp4`);
      const visMp4 = path.join(beatsDir, `b${pad}_vis.mp4`);
      const sfxWav = path.join(beatsDir, `b${pad}_sfx.wav`);
      const narrPadWav = path.join(beatsDir, `b${pad}_narr_pad.wav`);
      const isChStart = b.chapter !== seenCh;
      seenCh = b.chapter;

      if (!fs.existsSync(visMp4) || !fs.existsSync(sfxWav)) {
        await buildBeatVisualAndSfx({
          beat: b,
          beatDur: item.dur,
          fluxPng,
          h3Mp4: (ALL_H3 || b.heroH3) ? h3Mp4 : null,
          outVisMp4: visMp4,
          outSfxWav: sfxWav,
          isChapterStart: isChStart,
        });
      }
      if (!fs.existsSync(narrPadWav)) {
        await execFileAsync(FFMPEG_BIN, [
          "-y", "-i", item.wav,
          "-af", `aresample=48000,aformat=channel_layouts=stereo,adelay=200|200,apad=whole_dur=${item.dur}`,
          "-t", String(item.dur), "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
          narrPadWav,
        ]);
      }
      visList.push(visMp4);
      narrList.push(narrPadWav);
      sfxList.push(sfxWav);
    }

    const visConcat = path.join(outDir, "_vis_concat.txt");
    const narrConcat = path.join(outDir, "_narr_concat.txt");
    const sfxConcat = path.join(outDir, "_sfx_concat.txt");
    fs.writeFileSync(visConcat, visList.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"));
    fs.writeFileSync(narrConcat, narrList.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"));
    fs.writeFileSync(sfxConcat, sfxList.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"));

    const silentVideo = path.join(outDir, "_video_silent.mp4");
    const track1Wav = path.join(outDir, "track1_narration.wav");
    const track2Wav = path.join(outDir, "track2_h3_sfx.wav");
    const finalMp4 = path.join(outDir, `${spec.slug}_20min_master.mp4`);

    // 1. Concat silent 1080p video
    await execFileAsync(FFMPEG_BIN, ["-y", "-f", "concat", "-safe", "0", "-i", visConcat, "-c", "copy", silentVideo], { maxBuffer: 25 * 1024 * 1024 });

    // 2. Build isolated Track 1 (Clean Narration Master normalized to -15 LUFS!)
    await execFileAsync(FFMPEG_BIN, [
      "-y", "-f", "concat", "-safe", "0", "-i", narrConcat,
      "-af", "highpass=f=80,loudnorm=I=-15:TP=-1.5:LRA=9",
      "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
      track1Wav,
    ], { maxBuffer: 25 * 1024 * 1024 });

    // 3. Build isolated Track 2 (Capped MiniMax-H3 SFX + Ambient Bed strictly capped to -31 LUFS!)
    await execFileAsync(FFMPEG_BIN, [
      "-y", "-f", "concat", "-safe", "0", "-i", sfxConcat,
      "-af", "highpass=f=50,equalizer=f=2200:t=q:w=1.2:g=-4,loudnorm=I=-31:TP=-12:LRA=11,alimiter=limit=0.18",
      "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2",
      track2Wav,
    ], { maxBuffer: 25 * 1024 * 1024 });

    // 4. Final Multi-Track Broadcast Master MP4:
    //    Stream 0:a:0 (Default) = Broadcast Master (Track 1 Narration + Sidechain-Ducked Track 2 H3 SFX!)
    //    Stream 0:a:1           = Track 1: Clean Narration Only
    //    Stream 0:a:2           = Track 2: H3 Ambient SFX Only (Capped -31 LUFS)
    await execFileAsync(FFMPEG_BIN, [
      "-y",
      "-i", silentVideo,
      "-i", track1Wav,
      "-i", track2Wav,
      "-filter_complex",
      `[1:a]asplit=3[vo_mix][vo_key][vo_stem];` +
      `[2:a]asplit=2[sfx_in][sfx_stem];` +
      `[sfx_in][vo_key]sidechaincompress=threshold=0.015:ratio=8:attack=15:release=350:makeup=1[sfx_duck];` +
      `[vo_mix][sfx_duck]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.92[master_a]`,
      "-map", "0:v:0",
      "-map", "[master_a]",
      "-map", "[vo_stem]",
      "-map", "[sfx_stem]",
      "-c:v", "copy",
      "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
      "-metadata:s:a:0", "title=Broadcast Master (Narration + Ducked H3 SFX)",
      "-metadata:s:a:1", "title=Track 1: Clean Narration Only",
      "-metadata:s:a:2", "title=Track 2: H3 SFX & Ambience Only (Capped)",
      "-disposition:a:0", "default",
      "-disposition:a:1", "0",
      "-disposition:a:2", "0",
      "-movflags", "+faststart",
      finalMp4,
    ], { maxBuffer: 40 * 1024 * 1024 });

    try { fs.unlinkSync(silentVideo); } catch {}

    // Write YouTube-ready metadata & chapter timestamps
    const ytMeta = {
      slug: spec.slug,
      title: spec.youtubeTitle || spec.title,
      runtimeMinutes: Number((cursor / 60).toFixed(2)),
      chapters: chapterTimestamps,
      masterMp4: finalMp4,
      track1NarrationWav: track1Wav,
      track2H3SfxWav: track2Wav,
      description: [
        spec.hookSummary || spec.title,
        "",
        "🗺️ Explore the Interactive Tolkien Universe, Timeline & 26 Books: https://chroniclesofarda.com",
        "🗣️ Free 8-Language Elvish Academy (Quenya, Sindarin, Khuzdul): https://chroniclesofarda.com/languages",
        "🎁 Free 17-Page Art Book + Monthly Collector Giveaway: https://chroniclesofarda.com/giveaway",
        "🛡️ Official Arda Merch Store (15% OFF with code ARDA15): https://shop.chroniclesofarda.com",
        "",
        "CHAPTERS:",
        ...chapterTimestamps,
      ].join("\n"),
    };
    fs.writeFileSync(path.join(outDir, "youtube_metadata.json"), JSON.stringify(ytMeta, null, 2));
    console.log(`\n✅ COMPLETE: ${finalMp4} (${(cursor / 60).toFixed(2)} min | 3 audio tracks + separate Track 1 & Track 2 WAVs!)`);
  }
}

async function main() {
  fs.mkdirSync(EXPORTS_ROOT, { recursive: true });
  const slugs = SCRIPTS_ARG.split(",").map((s) => s.trim()).filter(Boolean);
  for (const slug of slugs) {
    await produceOneExplainer(slug);
  }
  console.log("\n=== ALL EXPLAINERS COMPLETE! ===");
}

main().catch((e) => {
  console.error("[FATAL]", e);
  process.exit(1);
});
