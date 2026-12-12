import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const WORKER_URL = (process.argv[2] || "http://192.168.1.206:8789").replace(/\/+$/, "");
const WORKSPACE = "/Users/te451223/Downloads/movie time";
const FFMPEG_BIN = [
  path.join(WORKSPACE, "node_modules", "ffmpeg-static", "ffmpeg"),
  path.join(WORKSPACE, "local_engines", "ltx-2-mlx", ".venv", "bin", "ffmpeg"),
  "ffmpeg",
].find((p) => p === "ffmpeg" || fs.existsSync(p));
const OUT_DIR = path.join(WORKSPACE, "exports", "rtx3090_showdown");
const KF_DIR = path.join(OUT_DIR, "keyframes_flux_dev");
fs.mkdirSync(KF_DIR, { recursive: true });

// Viral Teaser Concept: "The Night Beren & Lúthien Stole a Silmaril From Morgoth's Iron Crown"
// 4 cinematic shots (~20 seconds total):
//   - Master Keyframes generated ONCE on black-forest-labs/FLUX.1-dev (1280x720, 28 steps)
//   - Animated across ALL 3 RTX 3090 Video Models using the EXACT same 4 master keyframes!
const SHOTS = [
  {
    id: 1,
    slug: "01_doriath_starlight",
    title: "The Starlit Glade of Doriath",
    imagePrompt:
      "Epic live-action mythic fantasy film still, wide cinematic shot of a lone weathered ranger in dark forest cloak standing at the edge of an ancient silver-barked forest glade under silver starlight, an ethereal dark-haired elven maiden in a flowing midnight-blue gown dancing amid glowing white niphredil blossoms and drifting silver mist, volumetric moonlight beams, photorealistic 65mm cinematography, completely wordless pure photography with zero text or watermarks.",
    videoPrompt:
      "Slow cinematic dolly-in through drifting silver mist as the elven maiden turns gracefully in flowing midnight-blue silk beneath ancient silver-barked trees, glowing white petals rising gently into volumetric starlight, subtle natural camera motion, haunting elven harp melody and soft night wind rustling leaves.",
    narration:
      "In the silver twilight of Doriath, a mortal wanderer beheld Lúthien dancing beneath the stars — and swore a vow that shook the Dark Lord's throne.",
  },
  {
    id: 2,
    slug: "02_gates_of_angband",
    title: "The Iron Gates of Angband",
    imagePrompt:
      "Epic live-action dark fantasy film still, colossal jagged obsidian fortress gates carved into the base of three towering volcanic mountain peaks belching ash and crimson embers into a stormy twilight sky, two small hooded figures slipping across a bridge of black basalt over glowing molten lava fissures, dramatic chiaroscuro rim lighting, photorealistic IMAX cinematography, completely wordless pure photography with zero text or watermarks.",
    videoPrompt:
      "Sweeping dramatic low-angle tracking shot approaching the colossal iron gates of Angband as glowing embers and thick volcanic smoke drift upward across molten lava reflections, two cloaked figures advancing silently toward the shadow, deep thunderous subterranean rumble and roaring furnace winds.",
    narration:
      "Through ash and shadow they crossed the blackened threshold of Angband, descending beneath the smoking peaks of Thangorodrim.",
  },
  {
    id: 3,
    slug: "03_iron_crown_silmarils",
    title: "The Iron Crown of Morgoth",
    imagePrompt:
      "Epic live-action dark fantasy film still, close medium shot inside an immense subterranean basalt throne hall lit by red furnace glow, a massive jagged black iron crown resting on a dark stone dais with three blindingly radiant diamond-like Silmaril jewels forged into its front, pure incandescent starlight and golden prismatic fire reflecting off dark wet obsidian stone and swirling ash, photorealistic cinematography, completely wordless pure photography with zero text or watermarks.",
    videoPrompt:
      "Slow reverent orbital camera push toward the colossal jagged black iron crown as the three Silmarils pulse with living incandescent starlight and shimmering prismatic flares, drifting embers and wisps of dark smoke floating across the cavernous hall, deep ominous bass drone laced with crystalline celestial chimes.",
    narration:
      "There in the abyss blazed the Iron Crown — bearing the three Silmarils, burning with the untarnished light of the lost Two Trees.",
  },
  {
    id: 4,
    slug: "04_theft_of_silmaril",
    title: "The Theft of the Silmaril",
    imagePrompt:
      "Epic live-action mythic fantasy film still, dramatic close-up of a scarred mortal hand lifting a single radiant incandescent Silmaril crystal gem aloft in darkness, blinding pure white-gold starlight bursting between fingers and illuminating swirling volcanic ash and ancient carved iron in the blurred background, hyper-detailed skin texture and lens bloom, photorealistic 65mm cinematography, completely wordless pure photography with zero text or watermarks.",
    videoPrompt:
      "Intimate heroic slow-motion push-in as the hand raises the blazing Silmaril jewel aloft, radiant beams of living starlight flaring brilliantly through swirling embers and shadow, shimmering golden light sweeping across the frame, triumphant soaring orchestral swell and shimmering crystal resonance.",
    narration:
      "With a broken blade and a song that lulled darkness itself to sleep, they pried living starlight from Morgoth's crown.",
  },
];

const VIDEO_ENGINES = [
  {
    key: "ltx_distilled",
    label: "LTX-Video 0.9.7 Distilled",
    model: "Lightricks/LTX-Video-0.9.7-distilled",
    width: 768,
    height: 512,
    fps: 24,
    durationSec: 5.0,
    steps: 8,
    guidanceScale: 1.0,
    hasNativeAudio: false,
  },
  {
    key: "cogvideox_5b_i2v",
    label: "CogVideoX-5b I2V",
    model: "THUDM/CogVideoX-5b-I2V",
    width: 720,
    height: 480,
    fps: 8,
    durationSec: 5.0,
    steps: 24,
    guidanceScale: 6.0,
    hasNativeAudio: false,
  },
  {
    key: "minimax_h3_gguf",
    label: "MiniMax-H3 Q4_K GGUF (Video+Audio)",
    model: "unsloth/MiniMax-H3-GGUF",
    width: 864,
    height: 480,
    fps: 24,
    durationSec: 4.5,
    steps: 8,
    guidanceScale: 1.0,
    hasNativeAudio: true,
  },
];

async function curlJson(url, timeoutSec = 15) {
  const { stdout } = await execFileAsync("curl", ["--noproxy", "*", "-sS", "--max-time", String(timeoutSec), url]);
  return JSON.parse(stdout);
}

async function renderRemoteBinary(endpoint, payload, outAbsPath, timeoutSec = 1800) {
  const payloadFile = `${outAbsPath}.req.json`;
  const hdrFile = `${outAbsPath}.hdr.txt`;
  fs.writeFileSync(payloadFile, JSON.stringify(payload), "utf-8");
  try {
    const { stdout } = await execFileAsync(
      "curl",
      [
        "--noproxy", "*",
        "-sS",
        "--max-time", String(timeoutSec),
        "-D", hdrFile,
        "-o", outAbsPath,
        "-w", "%{http_code}",
        "-X", "POST",
        "-H", "Content-Type: application/json",
        "--data-binary", `@${payloadFile}`,
        `${WORKER_URL}${endpoint}`,
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const httpCode = Number(stdout.trim());
    if (httpCode < 200 || httpCode >= 300) {
      const errBody = fs.existsSync(outAbsPath) ? fs.readFileSync(outAbsPath, "utf-8").slice(0, 600) : "";
      if (fs.existsSync(outAbsPath)) fs.unlinkSync(outAbsPath);
      throw new Error(`HTTP ${httpCode} from ${endpoint}: ${errBody}`);
    }
    const hdr = fs.existsSync(hdrFile) ? fs.readFileSync(hdrFile, "utf-8") : "";
    const m = hdr.match(/x-render-seconds:\s*([0-9.]+)/i);
    return m ? Number(m[1]) : null;
  } finally {
    for (const f of [payloadFile, hdrFile]) {
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch {}
    }
  }
}

async function generateKokoroNarrationWav(text, outWav) {
  if (fs.existsSync(outWav) && fs.statSync(outWav).size > 2000) return outWav;
  const pyBin = path.join(WORKSPACE, "local_engines", "kokoro-venv", "bin", "python3");
  const script = `
import soundfile as sf
from kokoro_onnx import Kokoro
import os
base = "${path.join(WORKSPACE, "local_engines", "kokoro-models").replace(/\\/g, "/")}"
k = Kokoro(os.path.join(base, "kokoro-v1.0.onnx"), os.path.join(base, "voices-v1.0.bin"))
samples, sr = k.create(${JSON.stringify(text)}, voice="bm_george", speed=0.95, lang="en-gb")
sf.write(${JSON.stringify(outWav)}, samples, sr)
`;
  await execFileAsync(pyBin, ["-c", script], { maxBuffer: 10 * 1024 * 1024 });
  return outWav;
}

async function normalizeClip(inMp4, outMp4, labelText, durSec, hasAudio, wavPath) {
  const safeLbl = labelText.replace(/[:'\\]/g, " ");
  const vf = `scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24,drawbox=x=20:y=20:w=540:h=44:color=black@0.62:t=fill,drawtext=text='${safeLbl}':fontcolor=white:fontsize=22:x=34:y=32`;
  const args = ["-y", "-i", inMp4];
  if (wavPath && fs.existsSync(wavPath)) {
    args.push("-i", wavPath);
    if (hasAudio) {
      // Mix native H3 ambient stereo audio (35%) underneath crisp Kokoro narration (100%)!
      args.push(
        "-filter_complex",
        "[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.35[nat];[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay=150|150[vo];[nat][vo]amix=inputs=2:duration=longest:normalize=0[aout]",
        "-map", "0:v:0", "-map", "[aout]"
      );
    } else {
      args.push(
        "-filter_complex",
        "[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay=150|150,apad[aout]",
        "-map", "0:v:0", "-map", "[aout]"
      );
    }
  } else if (hasAudio) {
    args.push("-map", "0:v:0", "-map", "0:a:0");
  } else {
    args.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000", "-map", "0:v:0", "-map", "1:a:0");
  }
  args.push(
    "-t", String(durSec),
    "-vf", vf,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k",
    "-movflags", "+faststart",
    outMp4
  );
  await execFileAsync(FFMPEG_BIN, args, { maxBuffer: 25 * 1024 * 1024 });
}

async function main() {
  const diag = await curlJson(`${WORKER_URL}/diagnostics`);
  console.log("=== RTX 3090 FLUX.1-dev + 3-VIDEO-MODEL CINEMA SHOWDOWN ===");
  console.log(`Worker: ${WORKER_URL} | v${diag.version} | torch=${diag.torchVersion} | cuda=${diag.cudaAvailable}`);
  if (!diag.cudaAvailable) throw new Error("RTX 3090 CUDA not available!");

  const prevReportPath = path.join(OUT_DIR, "showdown_report.json");
  const prevReport = fs.existsSync(prevReportPath) ? JSON.parse(fs.readFileSync(prevReportPath, "utf-8")) : null;

  const report = {
    startedAt: new Date().toISOString(),
    workerVersion: diag.version,
    torchVersion: diag.torchVersion,
    keyframes: [],
    engines: {},
  };

  // STEP 1: Render 4 Master Keyframes ONCE using black-forest-labs/FLUX.1-dev (1280x720)!
  console.log("\n--- PHASE 1: Rendering 4 Master Keyframes ONCE with FLUX.1-dev (1280x720, 28 steps) ---");
  for (const shot of SHOTS) {
    const kfPath = path.join(KF_DIR, `${shot.slug}.png`);
    const wavPath = path.join(OUT_DIR, `${shot.slug}_narr.wav`);
    try {
      await generateKokoroNarrationWav(shot.narration, wavPath);
    } catch (e) {
      console.warn(`  [Narrator Warn] ${e.message}`);
    }

    if (fs.existsSync(kfPath) && fs.statSync(kfPath).size > 50_000) {
      const prevKf = (prevReport?.keyframes || []).find((x) => x.shot === shot.id);
      console.log(`  [FLUX.1-dev] Reusing cached master keyframe ${shot.slug}.png (${prevKf?.wallSec || "?"}s)`);
      report.keyframes.push({ shot: shot.id, title: shot.title, path: kfPath, wallSec: prevKf?.wallSec || null, rtxSec: prevKf?.rtxSec || null, cached: true });
      continue;
    }
    const t0 = Date.now();
    const rtxSec = await renderRemoteBinary(
      "/render/image",
      {
        prompt: shot.imagePrompt,
        width: 1280,
        height: 720,
        steps: 28,
        guidanceScale: 3.5,
        seed: 700 + shot.id * 19,
        jobLabel: `Showdown · FLUX.1-dev KF ${shot.id}/4 (${shot.title})`,
        model: "black-forest-labs/FLUX.1-dev",
        syncTarget: "Showdown Master Keyframes → All 3 Video Engines",
      },
      kfPath,
      600
    );
    const wallSec = Number(((Date.now() - t0) / 1000).toFixed(1));
    console.log(`  [FLUX.1-dev] Shot ${shot.id}/4 (${shot.title}) OK -> ${wallSec}s wall (${rtxSec}s RTX)`);
    report.keyframes.push({ shot: shot.id, title: shot.title, path: kfPath, wallSec, rtxSec });
  }

  // STEP 2: Animate the EXACT SAME 4 FLUX.1-dev keyframes on EACH of the 3 RTX 3090 Video Models!
  const masterCuts = [];
  for (const eng of VIDEO_ENGINES) {
    console.log(`\n--- PHASE 2 (${eng.label}): Animating all 4 FLUX.1-dev keyframes with ${eng.model} ---`);
    const engDir = path.join(OUT_DIR, eng.key);
    fs.mkdirSync(engDir, { recursive: true });
    const engStats = { model: eng.model, label: eng.label, shots: [], totalWallSec: 0, error: null };
    const normClips = [];

    try {
      for (const shot of SHOTS) {
        const kfPath = path.join(KF_DIR, `${shot.slug}.png`);
        const kfB64 = fs.readFileSync(kfPath).toString("base64");
        const rawMp4 = path.join(engDir, `${shot.slug}_raw.mp4`);
        const normMp4 = path.join(engDir, `${shot.slug}_norm.mp4`);
        const wavPath = path.join(OUT_DIR, `${shot.slug}_narr.wav`);

        const t0 = Date.now();
        let wallSec = 0;
        let rtxSec = null;
        const prevShot = (prevReport?.engines?.[eng.key]?.shots || []).find((x) => x.shot === shot.id);
        if (fs.existsSync(rawMp4) && fs.statSync(rawMp4).size > 50_000 && fs.existsSync(normMp4) && fs.statSync(normMp4).size > 50_000) {
          wallSec = Number(prevShot?.wallSec || 0);
          rtxSec = prevShot?.rtxSec ?? null;
          console.log(`  [${eng.label}] Reusing cached Shot ${shot.id}/4 (${wallSec}s)`);
        } else {
          rtxSec = await renderRemoteBinary(
            "/render/video",
            {
              prompt: shot.videoPrompt,
              keyframeBase64: kfB64,
              mode: "i2v",
              durationSec: eng.durationSec,
              width: eng.width,
              height: eng.height,
              fps: eng.fps,
              steps: eng.steps,
              guidanceScale: eng.guidanceScale,
              seed: 900 + shot.id * 23,
              jobLabel: `Showdown · ${eng.label} · Shot ${shot.id}/4`,
              model: eng.model,
              syncTarget: `Showdown Cut (${eng.key}) → Local Studio + Cloud R2`,
            },
            rawMp4,
            1800
          );
          wallSec = Number(((Date.now() - t0) / 1000).toFixed(1));
          console.log(`  [${eng.label}] Shot ${shot.id}/4 (${shot.title}) OK -> ${wallSec}s wall (${rtxSec}s RTX)`);
          await normalizeClip(
            rawMp4,
            normMp4,
            `${eng.label}  |  Shot ${shot.id}: ${shot.title} (${wallSec}s)`,
            4.5,
            eng.hasNativeAudio,
            wavPath
          );
        }
        engStats.totalWallSec = Number((engStats.totalWallSec + wallSec).toFixed(1));
        engStats.shots.push({ shot: shot.id, title: shot.title, wallSec, rtxSec });
        normClips.push(normMp4);
      }

      // Stitch full 4-shot ~18s reel for this model!
      const listFile = path.join(engDir, "concat.txt");
      fs.writeFileSync(listFile, normClips.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"));
      const fullCut = path.join(OUT_DIR, `showdown_${eng.key}.mp4`);
      await execFileAsync(FFMPEG_BIN, [
        "-y", "-f", "concat", "-safe", "0", "-i", listFile,
        "-c", "copy", "-movflags", "+faststart",
        fullCut,
      ]);
      engStats.outputMp4 = fullCut;
      masterCuts.push({ key: eng.key, label: eng.label, mp4: fullCut });
      console.log(`  [REEL READY] ${fullCut} (total render: ${engStats.totalWallSec}s)`);
    } catch (err) {
      engStats.error = err.message;
      console.error(`  [ENGINE ERR] ${eng.label}: ${err.message}`);
    }
    report.engines[eng.key] = engStats;
  }

  // STEP 3: Build a 3-Way Comparison Reel (stacked or sequential A/B/C showcase) if >=2 engines succeeded!
  if (masterCuts.length >= 2) {
    const compOut = path.join(OUT_DIR, "showdown_3way_comparison.mp4");
    const args = ["-y"];
    for (const c of masterCuts) args.push("-i", c.mp4);
    if (masterCuts.length === 3) {
      // 1920x1080 3-way split showcase (top-left LTX, top-right CogVideoX, bottom-center MiniMax-H3!)
      args.push(
        "-filter_complex",
        "[0:v]scale=960:540,fps=24[v0];[1:v]scale=960:540,fps=24[v1];[2:v]scale=960:540,fps=24,pad=1920:540:480:0:0x0b0c10[bot];[v0][v1]hstack=inputs=2[top];[top][bot]vstack=inputs=2[vout]",
        "-map", "[vout]", "-map", "2:a:0",
        "-t", "18",
        "-shortest",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
        compOut
      );
    } else {
      args.push(
        "-filter_complex",
        "[0:v]scale=960:540[v0];[1:v]scale=960:540[v1];[v0][v1]hstack=inputs=2[vout]",
        "-map", "[vout]", "-map", "0:a:0",
        "-shortest",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
        compOut
      );
    }
    await execFileAsync(FFMPEG_BIN, args, { maxBuffer: 30 * 1024 * 1024 });
    report.comparisonMp4 = compOut;
    console.log(`\n[3-WAY COMPARISON READY] ${compOut}`);
  }

  report.finishedAt = new Date().toISOString();
  const reportPath = path.join(OUT_DIR, "showdown_report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  // STEP 4: Upload all keyframes, per-shot videos, full reels & comparison video to Cloud Studio R2
  // and register the run at https://studio.chroniclesofarda.com/showdown for interactive Side-by-Side Compare & Score!
  let cloudTok = "";
  for (const p of [
    path.join(WORKSPACE, "companion-gpu-worker", "companion_secrets.json"),
    path.join(WORKSPACE, "companion-gpu-worker", "companion_config.json"),
  ]) {
    if (fs.existsSync(p)) {
      try {
        const d = JSON.parse(fs.readFileSync(p, "utf-8"));
        cloudTok = cloudTok || d.worker_token || d.sync_token || "";
      } catch {}
    }
  }
  const runId = prevReport?.runId || "rtx3090_flux_3model_1797072806293";
  report.runId = runId;
  const cloudBase = "https://studio.chroniclesofarda.com";
  async function uploadToR2(localAbs, r2Key, contentType) {
    if (!cloudTok || !localAbs || !fs.existsSync(localAbs)) return "";
    const { stdout } = await execFileAsync(
      "curl",
      [
        "-sS", "--max-time", "300", "-w", "%{http_code}", "-o", "/dev/null",
        "-X", "PUT",
        "-H", `Authorization: Bearer ${cloudTok}`,
        "-H", `X-Worker-Token: ${cloudTok}`,
        "-H", "User-Agent: MovieTimeStudioSync/2.10",
        "-H", `Content-Type: ${contentType}`,
        "--data-binary", `@${localAbs}`,
        `${cloudBase}/api/r2/upload?key=${encodeURIComponent(r2Key)}&title=${encodeURIComponent(path.basename(localAbs))}`,
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    return Number(stdout.trim()) >= 200 && Number(stdout.trim()) < 300 ? r2Key : "";
  }

  if (cloudTok) {
    console.log("\n--- PHASE 3: Publishing Side-by-Side Showdown to Cloud Studio R2 (/showdown) ---");
    const cloudKfs = [];
    for (const shot of SHOTS) {
      const kfPath = path.join(KF_DIR, `${shot.slug}.png`);
      const kInfo = report.keyframes.find((x) => x.shot === shot.id) || {};
      const r2Key = await uploadToR2(kfPath, `showdowns/${runId}/kf_${shot.slug}.png`, "image/png");
      cloudKfs.push({
        shot: shot.id,
        title: shot.title,
        narration: shot.narration,
        wallSec: kInfo.wallSec || null,
        url: r2Key,
      });
    }
    const cloudEngines = {};
    for (const eng of VIDEO_ENGINES) {
      const st = report.engines[eng.key] || {};
      const engDir = path.join(OUT_DIR, eng.key);
      const cloudShots = [];
      for (const shot of SHOTS) {
        const sInfo = (st.shots || []).find((x) => x.shot === shot.id) || {};
        const normMp4 = path.join(engDir, `${shot.slug}_norm.mp4`);
        const r2Key = fs.existsSync(normMp4)
          ? await uploadToR2(normMp4, `showdowns/${runId}/${eng.key}_${shot.slug}.mp4`, "video/mp4")
          : "";
        cloudShots.push({ shot: shot.id, title: shot.title, wallSec: sInfo.wallSec || null, url: r2Key });
      }
      const reelKey = st.outputMp4
        ? await uploadToR2(st.outputMp4, `showdowns/${runId}/reel_${eng.key}.mp4`, "video/mp4")
        : "";
      cloudEngines[eng.key] = {
        label: eng.label,
        model: eng.model,
        hasNativeAudio: eng.hasNativeAudio,
        totalWallSec: st.totalWallSec || 0,
        error: st.error || null,
        outputUrl: reelKey,
        shots: cloudShots,
      };
    }
    const compKey = report.comparisonMp4
      ? await uploadToR2(report.comparisonMp4, `showdowns/${runId}/comparison_3way.mp4`, "video/mp4")
      : "";
    const sdPayload = {
      id: runId,
      title: "RTX 3090 3-Model Showdown: Beren & Lúthien — Theft of the Silmaril",
      concept: "4 master 1280x720 keyframes generated ONCE on FLUX.1-dev and animated identically across LTX-Video-0.9.7-distilled, CogVideoX-5b-I2V, and MiniMax-H3 Q4_K GGUF (Video + Native 32kHz Stereo Audio).",
      imageModel: "black-forest-labs/FLUX.1-dev",
      keyframes: cloudKfs,
      engines: cloudEngines,
      comparisonUrl: compKey,
    };
    const { stdout: regOut } = await execFileAsync("curl", [
      "-sS", "--max-time", "30", "-X", "POST",
      "-H", `Authorization: Bearer ${cloudTok}`,
      "-H", `X-Worker-Token: ${cloudTok}`,
      "-H", "User-Agent: MovieTimeStudioSync/2.10",
      "-H", "Content-Type: application/json",
      "-d", JSON.stringify(sdPayload),
      `${cloudBase}/api/showdowns`,
    ]);
    console.log("  [CLOUD SHOWDOWN PUBLISHED]", regOut.trim());
    report.cloudShowdownUrl = `${cloudBase}/showdown`;
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  }

  console.log(`\n=== SHOWDOWN COMPLETE! Open https://studio.chroniclesofarda.com/showdown to Compare & Score Side-by-Side! ===`);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error("[FATAL]", e);
  process.exit(1);
});
