import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { StudioSettings } from "../types";
import type { ImageGenRequest, MediaGenResult, VideoGenRequest } from "./types";

const execFileAsync = promisify(execFile);

/**
 * Builds a clean env for local Python MLX runners (`mflux`, `ltx-2-mlx`):
 * - Removes stale/deleted temporary `SSL_CERT_FILE` / `REQUESTS_CA_BUNDLE` paths
 *   that long-running daemons inherit after OS temp cleanup (prevents httpx FileNotFoundError).
 * - Sets `HF_HUB_OFFLINE=1` automatically whenever the HuggingFace model repo
 *   is already present in `~/.cache/huggingface/hub/` so local renders never depend on network/SSL.
 */
function buildSafeLocalEnv(extraPathDir?: string, hfModelRepo?: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of ["SSL_CERT_FILE", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE"]) {
    const val = env[key];
    if (val && !fs.existsSync(val)) {
      delete env[key];
    }
  }
  if (extraPathDir) {
    env.PATH = `${extraPathDir}:/opt/homebrew/bin:/usr/local/bin:${env.PATH || ""}`;
  }
  if (hfModelRepo && hfModelRepo.includes("/")) {
    const cacheDir = path.join(
      os.homedir(),
      ".cache",
      "huggingface",
      "hub",
      `models--${hfModelRepo.replace(/\//g, "--")}`
    );
    if (fs.existsSync(cacheDir)) {
      env.HF_HUB_OFFLINE = "1";
    }
  }
  return env;
}

const PREQUANT_Z_IMAGE_Q4_DIR =
  "/Users/te451223/Downloads/movie time/local_engines/z-image-turbo-q4";

/**
 * Resolves the exact mflux CLI executable & whether `--model` is accepted.
 * mflux v0.16+ splits Z-Image-Turbo into `mflux-generate-z-image-turbo`
 * (dedicated CLI) while FLUX.1 models (`schnell`, `dev`) use `mflux-generate`.
 * If a pre-quantized 4-bit directory exists on disk, uses `--path` to cut peak RAM
 * from ~25 GB down to ~7 GB and speed up renders 5–10x on 36 GB Apple Silicon.
 */
export function resolveMfluxCommand(mfluxBin: string, model: string): {
  bin: string;
  includeModelFlag: boolean;
  prequantPath?: string;
} {
  const base = (mfluxBin || "mflux-generate").trim();
  const dir = base.includes(path.sep) ? path.dirname(base) : "";
  const joinBin = (name: string) => (dir ? path.join(dir, name) : name);

  if (model === "z-image-turbo") {
    const hasPrequant =
      fs.existsSync(PREQUANT_Z_IMAGE_Q4_DIR) &&
      fs.existsSync(path.join(PREQUANT_Z_IMAGE_Q4_DIR, "transformer"));
    return {
      bin: joinBin("mflux-generate-z-image-turbo"),
      includeModelFlag: false,
      prequantPath: hasPrequant ? PREQUANT_Z_IMAGE_Q4_DIR : undefined,
    };
  }
  if (model === "z-image") {
    return { bin: joinBin("mflux-generate-z-image"), includeModelFlag: false };
  }
  if (model.startsWith("flux2")) {
    return { bin: joinBin("mflux-generate-flux2"), includeModelFlag: true };
  }
  return { bin: base, includeModelFlag: true };
}

/**
 * Generates photorealistic 65mm character turnarounds & scene keyframes locally
 * on Apple Silicon (M5 Max) using `mflux` (Apple MLX, $0/image).
 */
export async function localMlxGenerateImage(
  settings: StudioSettings,
  req: ImageGenRequest
): Promise<MediaGenResult> {
  const cfg = settings.localMedia || {
    mfluxBin: "mflux-generate",
    mfluxModel: "z-image-turbo",
    mfluxQuantize: 4 as const,
    h3Bin: "h3",
    h3ModelDir: "",
  };

  const outPath = req.outputAbsPath.replace(/\.svg$/i, ".png");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const width = req.aspectRatio === "9:16" ? 576 : 1024;
  const height =
    req.aspectRatio === "9:16" ? 1024 : req.aspectRatio === "2.39:1" ? 448 : 576;

  const model = cfg.mfluxModel || "z-image-turbo";
  const steps =
    model === "dev" ? "20" : model.includes("turbo") ? "8" : "4";
  const { bin, includeModelFlag, prequantPath } = resolveMfluxCommand(
    cfg.mfluxBin,
    model
  );
  const args: string[] = [];
  if (prequantPath) {
    args.push("--model", prequantPath, "--low-ram", "--mlx-cache-limit-gb", "12");
  } else {
    if (includeModelFlag) {
      args.push("--model", model);
    }
    args.push(
      "--quantize",
      String(cfg.mfluxQuantize || 4),
      "--low-ram",
      "--mlx-cache-limit-gb",
      "12"
    );
  }
  args.push(
    "--width",
    String(width),
    "--height",
    String(height),
    "--steps",
    steps,
    "--prompt",
    req.prompt,
    "--output",
    outPath
  );

  // Condition on existing front portrait / reference plate for Flux img2img models
  const supportsImg2Img = !model.includes("z-image");
  const refImg = supportsImg2Img
    ? (req.referenceImageAbsPaths || []).find(
        (p) => p && fs.existsSync(p) && /\.(jpe?g|png|webp)$/i.test(p)
      )
    : undefined;
  if (refImg) {
    args.push("--image-path", refImg, "--image-strength", "0.45");
  }

  try {
    await execFileAsync(bin, args, {
      env: buildSafeLocalEnv(path.dirname(bin)),
      maxBuffer: 20 * 1024 * 1024,
      timeout: 300_000,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Local MLX (mflux) failed. Ensure mflux is installed (pipx install mflux or uv tool install mflux) and binary path "${bin}" is valid. Details: ${msg.slice(0, 260)}`
    );
  }

  if (!fs.existsSync(outPath)) {
    throw new Error(`mflux-generate exited without writing ${outPath}`);
  }

  return {
    absPath: outPath,
    providerUsed: `local_mlx:${cfg.mfluxModel || "schnell"}`,
  };
}

/**
 * Generates moving-character cinema video + synced audio locally on Apple Silicon
 * via native Metal MiniMax H3 (`antirez/h3.c` with `--ssd-streaming`, $0/sec).
 */
export async function localH3GenerateVideo(
  settings: StudioSettings,
  req: VideoGenRequest
): Promise<MediaGenResult> {
  const cfg = settings.localMedia || {
    mfluxBin: "/Users/te451223/.local/bin/mflux-generate",
    mfluxModel: "schnell",
    mfluxQuantize: 4 as const,
    h3Bin: "/Users/te451223/Downloads/movie time/local_engines/h3c/h3",
    h3ModelDir: "/Users/te451223/Downloads/movie time/local_engines/MiniMax-H3",
  };

  if (!cfg.h3Bin?.trim() || !fs.existsSync(cfg.h3Bin.trim())) {
    throw new Error(
      `Local H3 Metal binary not found at "${cfg.h3Bin}". Set the compiled h3 path in MCP & Models.`
    );
  }
  if (!cfg.h3ModelDir?.trim() || !fs.existsSync(cfg.h3ModelDir.trim())) {
    throw new Error(
      `MiniMax-H3 model weights directory not found at "${cfg.h3ModelDir}". Download the MiniMax-H3 Hugging Face snapshot into that folder (e.g. hf download MiniMaxAI/MiniMax-H3 --local-dir "${cfg.h3ModelDir}").`
    );
  }

  fs.mkdirSync(path.dirname(req.outputAbsPath), { recursive: true });
  const dur = Math.max(2, Math.min(8, Math.round(req.durationSec || 5)));

  const args = [
    "-d",
    cfg.h3ModelDir.trim(),
    "-p",
    req.prompt.slice(0, 1800),
    "-o",
    req.outputAbsPath,
    "--width",
    "864",
    "--height",
    "480",
    "--seconds",
    String(dur),
    "--steps",
    "20",
    "--layers",
    "45",
    "--reuse",
    "2",
    "--ssd-streaming",
  ];

  const validKeyframes = (req.keyframeImageAbsPaths || []).filter(
    (p) => p && fs.existsSync(p) && /\.(jpe?g|png|webp)$/i.test(p)
  );
  const validRefs = (req.referenceImageAbsPaths || []).filter(
    (p) => p && fs.existsSync(p) && /\.(jpe?g|png|webp)$/i.test(p)
  );

  // Use first/last-frame anchoring when 2+ keyframes exist; otherwise ordered Ref2VA character/world references
  if (validKeyframes.length >= 2) {
    args.push("--first-frame", validKeyframes[0]);
    args.push("--last-frame", validKeyframes[validKeyframes.length - 1]);
  } else if (validKeyframes.length === 1) {
    args.push("--first-frame", validKeyframes[0]);
  } else if (validRefs.length > 0) {
    for (const ref of validRefs.slice(0, 3)) {
      args.push("--ref-image", ref);
    }
  }

  try {
    await execFileAsync(cfg.h3Bin.trim(), args, {
      maxBuffer: 20 * 1024 * 1024,
      timeout: 1_800_000, // up to 30 min for local 36GB Metal H3 renders
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Local H3 Metal engine failed ("${cfg.h3Bin}"). Details: ${msg.slice(0, 300)}`
    );
  }

  if (!fs.existsSync(req.outputAbsPath)) {
    throw new Error(`Local H3 exited without writing ${req.outputAbsPath}`);
  }

  return {
    absPath: req.outputAbsPath,
    providerUsed: "local_h3:metal-ssd-streaming",
    durationSec: dur,
  };
}

/**
 * Generates moving-character cinema video + synchronized native audio locally
 * on Apple Silicon (M5 Max 36 GB) via LTX-2.3 4-bit MLX (`mlx-video`).
 * For shots longer than 7s, automatically renders sequential keyframe-anchored
 * segments (`--image kf[i] --end-image kf[i+1]`) and stitches them seamlessly
 * to match the full spoken narration / dialogue duration with zero cutoffs.
 */
export async function localLtxGenerateVideo(
  settings: StudioSettings,
  req: VideoGenRequest
): Promise<MediaGenResult> {
  const ltxBin =
    settings.localMedia?.ltxBin?.trim() ||
    "/Users/te451223/Downloads/movie time/local_engines/ltx-2-mlx/.venv/bin/ltx-2-mlx";
  const modelRepo =
    settings.localMedia?.ltxModelRepo?.trim() || "dgrauet/ltx-2.3-mlx-q4";

  if (!fs.existsSync(ltxBin)) {
    throw new Error(
      `Local LTX-2.3 MLX binary not found at "${ltxBin}". Install dgrauet/ltx-2-mlx into local_engines/ltx-2-mlx.`
    );
  }

  fs.mkdirSync(path.dirname(req.outputAbsPath), { recursive: true });
  const fps = 24;
  const targetDur = Math.max(2, Number(req.durationSec || 5));
  const width = req.aspectRatio === "9:16" ? 448 : 768;
  const height = req.aspectRatio === "9:16" ? 768 : 448;

  const cleanPrompt = req.prompt
    .replace(/\b(crane|dolly|gimbal|steadicam|camera|tripod|rig)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 1600);

  const validKeyframes = (req.keyframeImageAbsPaths || []).filter(
    (p) => p && fs.existsSync(p) && /\.(jpe?g|png|webp)$/i.test(p)
  );
  const validRefs = (req.referenceImageAbsPaths || []).filter(
    (p) => p && fs.existsSync(p) && /\.(jpe?g|png|webp)$/i.test(p)
  );
  const fallbackStart =
    validKeyframes[0] ||
    (req.storyboardImageAbsPath &&
    fs.existsSync(req.storyboardImageAbsPath) &&
    /\.(jpe?g|png|webp)$/i.test(req.storyboardImageAbsPath)
      ? req.storyboardImageAbsPath
      : validRefs[0]);

  const SEGMENT_ANGLES = [
    "Wide establishing shot, slow forward push-in revealing the full scale of the world and light",
    "Medium tracking shot gliding smoothly around the main subject with rich atmospheric parallax",
    "Intimate close-up framing capturing subtle facial expressions, glowing highlights, and flowing motion",
    "Dramatic low-angle heroic perspective with surging energy, drifting mist, and shifting shadows",
    "Sweeping lateral vista moving smoothly across the unfolding mythic action",
    "Slow atmospheric pull-back revealing the grand horizon and emotional aftermath",
  ];

  const runSegment = async (opts: {
    segOut: string;
    segDur: number;
    startImg?: string;
    endImg?: string;
    seed: number;
    segmentPrompt?: string;
  }) => {
    const clampedDur = Math.max(2, Math.min(7, opts.segDur));
    // LTX-2 requires num_frames = 8 * k + 1 (e.g. 49=2s, 73=3s, 97=4s, 121=5s, 145=6s)
    const k = Math.max(4, Math.min(20, Math.round((clampedDur * fps - 1) / 8)));
    const numFrames = k * 8 + 1;
    const activePrompt = (opts.segmentPrompt || cleanPrompt)
      .replace(/\b(crane|dolly|gimbal|steadicam|camera|tripod|rig)\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim()
      .slice(0, 1600);
    const args = [
      "generate",
      "--prompt",
      activePrompt,
      "--distilled",
      "--model",
      modelRepo,
      "--low-ram",
      "-W",
      String(width),
      "-H",
      String(height),
      "-f",
      String(numFrames),
      "--frame-rate",
      String(fps),
      "--seed",
      String(opts.seed),
      "-o",
      opts.segOut,
    ];
    if (opts.startImg && fs.existsSync(opts.startImg)) {
      args.push("--image", opts.startImg, "0", "1.0", "guide");
    }
    if (opts.endImg && opts.endImg !== opts.startImg && fs.existsSync(opts.endImg)) {
      args.push("--image", opts.endImg, "last", "1.0", "guide");
    }
    const ltxEnv = buildSafeLocalEnv(path.dirname(ltxBin), modelRepo);
    await execFileAsync(ltxBin, args, {
      env: ltxEnv,
      maxBuffer: 20 * 1024 * 1024,
      timeout: 1_800_000,
    });
    if (!fs.existsSync(opts.segOut)) {
      throw new Error(`Local LTX-2.3 exited without writing ${opts.segOut}`);
    }
    return numFrames / fps;
  };

  // Single-segment fast path for shots <= 7s
  if (targetDur <= 7) {
    const actualDur = await runSegment({
      segOut: req.outputAbsPath,
      segDur: targetDur,
      startImg: fallbackStart,
      endImg:
        validKeyframes.length >= 2
          ? validKeyframes[validKeyframes.length - 1]
          : undefined,
      seed: 42 + (req.shotIndex || 1),
    });
    return {
      absPath: req.outputAbsPath,
      providerUsed: `local_ltx:${modelRepo}`,
      durationSec: Number(actualDur.toFixed(2)),
    };
  }

  // Multi-segment keyframe-anchored stitching for long narrated/dialogue shots (> 7s)
  const segCount = Math.max(2, Math.ceil(targetDur / 6));
  const segDur = targetDur / segCount;
  const segPaths: string[] = [];
  const tmpDir = path.join(path.dirname(req.outputAbsPath), "_ltx_segs");
  fs.mkdirSync(tmpDir, { recursive: true });
  let prevLastFrame: string | undefined;

  try {
    for (let i = 0; i < segCount; i++) {
      const segOut = path.join(
        tmpDir,
        `${path.basename(req.outputAbsPath, ".mp4")}_seg_${i}.mp4`
      );
      const startImg = validKeyframes[i] || prevLastFrame || fallbackStart;
      const endImg = validKeyframes[i + 1];
      const kfBeat = (req.keyframePrompts?.[i] || "").trim();
      const angleCue = SEGMENT_ANGLES[(i + (req.shotIndex || 0)) % SEGMENT_ANGLES.length];
      const segmentPrompt = kfBeat
        ? `${angleCue}. ${kfBeat}. ${cleanPrompt.slice(0, 900)}`
        : `${angleCue}. Beat ${i + 1} of ${segCount} (continuous cinematic progression, distinct framing from previous beat). ${cleanPrompt.slice(0, 1100)}`;
      await runSegment({
        segOut,
        segDur,
        startImg,
        endImg,
        seed: 42 + (req.shotIndex || 1) * 100 + i * 17,
        segmentPrompt,
      });
      segPaths.push(segOut);

      // Extract last frame for seamless continuity into next segment if no keyframe[i+1]
      const tailFrame = path.join(
        tmpDir,
        `${path.basename(req.outputAbsPath, ".mp4")}_tail_${i}.png`
      );
      const ffmpegBin = path.join(path.dirname(ltxBin), "ffmpeg");
      try {
        await execFileAsync(
          fs.existsSync(ffmpegBin) ? ffmpegBin : "ffmpeg",
          ["-y", "-sseof", "-0.1", "-i", segOut, "-frames:v", "1", tailFrame],
          { maxBuffer: 10 * 1024 * 1024 }
        );
        if (fs.existsSync(tailFrame)) prevLastFrame = tailFrame;
      } catch {
        // optional continuity frame
      }
    }

    // Stitch all segments cleanly with normalized video + audio streams
    const listFile = path.join(
      tmpDir,
      `${path.basename(req.outputAbsPath, ".mp4")}_concat.txt`
    );
    fs.writeFileSync(
      listFile,
      segPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n")
    );
    const ffmpegBin = path.join(path.dirname(ltxBin), "ffmpeg");
    await execFileAsync(
      fs.existsSync(ffmpegBin) ? ffmpegBin : "ffmpeg",
      [
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        listFile,
        "-t",
        String(targetDur),
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-b:a",
        "192k",
        req.outputAbsPath,
      ],
      { maxBuffer: 20 * 1024 * 1024 }
    );
  } finally {
    for (const p of segPaths) {
      try {
        fs.unlinkSync(p);
      } catch {
        // ignore
      }
    }
  }

  return {
    absPath: req.outputAbsPath,
    providerUsed: `local_ltx:${modelRepo}`,
    durationSec: Number(targetDur.toFixed(2)),
  };
}
