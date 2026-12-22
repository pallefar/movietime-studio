import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import ffmpegStatic from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";
import { resolveMediaPath } from "./paths";
import type { AspectRatio, TimelineClip, TimelineState } from "./types";

const execFileAsync = promisify(execFile);

export function getFfmpegBin(): string {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  if (ffmpegStatic && fs.existsSync(ffmpegStatic)) {
    return ffmpegStatic;
  }
  if (fs.existsSync("/opt/homebrew/bin/ffmpeg")) return "/opt/homebrew/bin/ffmpeg";
  if (fs.existsSync("/usr/local/bin/ffmpeg")) return "/usr/local/bin/ffmpeg";
  return "ffmpeg";
}

export function getFfprobeBin(): string {
  if (process.env.FFPROBE_PATH && fs.existsSync(process.env.FFPROBE_PATH)) {
    return process.env.FFPROBE_PATH;
  }
  if (ffprobeStatic?.path && fs.existsSync(ffprobeStatic.path)) {
    return ffprobeStatic.path;
  }
  if (fs.existsSync("/opt/homebrew/bin/ffprobe")) return "/opt/homebrew/bin/ffprobe";
  return "ffprobe";
}

export async function runFfmpeg(args: string[]): Promise<void> {
  const bin = getFfmpegBin();
  await execFileAsync(bin, ["-y", ...args], { maxBuffer: 20 * 1024 * 1024 });
}

export async function probeMedia(absPath: string): Promise<{
  durationSec: number;
  width?: number;
  height?: number;
  hasAudio: boolean;
  hasVideo: boolean;
}> {
  const bin = getFfprobeBin();
  const { stdout } = await execFileAsync(bin, [
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    absPath,
  ]);
  const data = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
  };
  const streams = data.streams || [];
  const videoStream = streams.find((s) => s.codec_type === "video");
  const audioStream = streams.find((s) => s.codec_type === "audio");
  return {
    durationSec: Number(data.format?.duration || 0),
    width: videoStream?.width,
    height: videoStream?.height,
    hasAudio: Boolean(audioStream),
    hasVideo: Boolean(videoStream),
  };
}

export function getDimensions(
  aspectRatio: AspectRatio,
  resolution: "720p" | "1080p" | "4k"
): { width: number; height: number } {
  const scale = resolution === "4k" ? 2 : resolution === "1080p" ? 1 : 0.6667;
  if (aspectRatio === "9:16") {
    return {
      width: Math.round((1080 * scale) / 2) * 2,
      height: Math.round((1920 * scale) / 2) * 2,
    };
  }
  if (aspectRatio === "2.39:1") {
    return {
      width: Math.round((1920 * scale) / 2) * 2,
      height: Math.round((804 * scale) / 2) * 2,
    };
  }
  return {
    width: Math.round((1920 * scale) / 2) * 2,
    height: Math.round((1080 * scale) / 2) * 2,
  };
}

/**
 * Mixes offscreen narrator WAV(s) cleanly over a native-audio AI video (e.g. MiniMax H3 / Veo 3)
 * by ducking the video's native ambient sound to 20% and laying crisp speech on top with zero clash.
 */
/**
 * Broadcast dual-track audio mixer for native-audio video engines (MiniMax-H3, LTX-2.3, Veo 3):
 * - Track 1 (Narration): Normalized to -14 LUFS with high-pass cleanup so voice stays crystal clear.
 * - Track 2 (Native SFX): Strictly capped to -30 LUFS, mid-scooped around speech (2.2 kHz),
 *   and sidechain-ducked beneath Track 1 so sound effects NEVER overpower narration!
 * - Writes 3 selectable MP4 audio streams:
 *     0:a:0 (default) = Broadcast Master Mix (Narration + Ducked H3 SFX)
 *     0:a:1           = Track 1 Isolated Narration Stem
 *     0:a:2           = Track 2 Isolated Capped SFX Stem
 */
export async function mixNarrationOverNativeVideo(opts: {
  videoAbsPath: string;
  dialogueWavAbsPaths: string[];
  outputAbsPath: string;
  replaceNativeAudio?: boolean;
}): Promise<void> {
  const validWavs = opts.dialogueWavAbsPaths.filter((p) => fs.existsSync(p));
  if (validWavs.length === 0) return;

  const tmpOut = `${opts.outputAbsPath}.mux.mp4`;
  const args: string[] = ["-i", opts.videoAbsPath];
  const subFilters: string[] = [];
  const voiceLabels: string[] = [];

  validWavs.forEach((wav, i) => {
    const idx = i + 1;
    args.push("-i", wav);
    if (i > 0) {
      subFilters.push(
        `[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=400|400[v${i}]`
      );
    } else {
      subFilters.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo[v${i}]`);
    }
    voiceLabels.push(`[v${i}]`);
  });

  const concatPart =
    voiceLabels.length > 1
      ? `${voiceLabels.join("")}concat=n=${voiceLabels.length}:v=0:a=1[vall]`
      : `${voiceLabels[0]}anull[vall]`;

  if (opts.replaceNativeAudio) {
    const filter = [
      ...subFilters,
      concatPart,
      `[vall]adelay=250|250,highpass=f=80,loudnorm=I=-15:TP=-1.5:LRA=9,alimiter=limit=0.92[aout]`,
    ].join(";");
    args.push(
      "-filter_complex",
      filter,
      "-map", "0:v",
      "-map", "[aout]",
      "-c:v", "copy",
      "-c:a", "aac",
      "-ar", "48000",
      "-ac", "2",
      "-b:a", "192k",
      "-metadata:s:a:0", "title=Locked Canon Dialogue Master",
      "-disposition:a:0", "default",
      "-shortest",
      "-movflags", "+faststart",
      tmpOut
    );
    await runFfmpeg(args);
    fs.renameSync(tmpOut, opts.outputAbsPath);
    return;
  }

  const filter = [
    ...subFilters,
    concatPart,
    // Track 1: Broadcast-leveled crisp narration (-15 LUFS) split for sidechain key + mix + isolated stem
    `[vall]adelay=250|250,highpass=f=80,loudnorm=I=-15:TP=-1.5:LRA=9,asplit=3[vo_mix][vo_key][vo_stem]`,
    // Track 2: Cap native SFX strictly to -31 LUFS, carve 2.2kHz speech pocket, split for ducking + isolated stem
    `[0:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=50,equalizer=f=2200:t=q:w=1.2:g=-4,loudnorm=I=-31:TP=-6:LRA=11,volume=0.55,asplit=2[sfx_in][sfx_stem]`,
    // Sidechain-duck Track 2 by an extra ~10dB whenever narrator speaks!
    `[sfx_in][vo_key]sidechaincompress=threshold=0.015:ratio=8:attack=15:release=350:makeup=1[sfx_duck]`,
    // Master broadcast mix (Track 1 + Ducked Track 2)
    `[vo_mix][sfx_duck]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.92[aout]`,
  ].join(";");

  args.push(
    "-filter_complex",
    filter,
    "-map", "0:v",
    "-map", "[aout]",
    "-map", "[vo_stem]",
    "-map", "[sfx_stem]",
    "-c:v", "copy",
    "-c:a", "aac",
    "-ar", "48000",
    "-ac", "2",
    "-b:a", "192k",
    "-metadata:s:a:0", "title=Broadcast Master (Narration + Ducked SFX)",
    "-metadata:s:a:1", "title=Track 1: Narration Only",
    "-metadata:s:a:2", "title=Track 2: Native Ambient SFX Only (Capped)",
    "-disposition:a:0", "default",
    "-disposition:a:1", "0",
    "-disposition:a:2", "0",
    "-movflags", "+faststart",
    tmpOut
  );

  await runFfmpeg(args);
  fs.renameSync(tmpOut, opts.outputAbsPath);
}

/**
 * Generates a lightweight 720p proxy clip for buttery-smooth NLE timeline scrubbing.
 */
export async function generateProxyClip(
  sourceAbsPath: string,
  proxyAbsPath: string
): Promise<void> {
  fs.mkdirSync(path.dirname(proxyAbsPath), { recursive: true });
  await runFfmpeg([
    "-i",
    sourceAbsPath,
    "-vf",
    "scale='min(1280,iw)':-2",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "28",
    "-g",
    "12",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    "-movflags",
    "+faststart",
    proxyAbsPath,
  ]);
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\u2019")
    .replace(/%/g, "\\%")
    .replace(/\n/g, " ")
    .trim();
}

function getSerifFontPath(): string {
  const candidates = [
    "/System/Library/Fonts/Supplemental/Georgia.ttf",
    "/System/Library/Fonts/NewYork.ttf",
    "/System/Library/Fonts/Times.ttc",
    "/Library/Fonts/Georgia.ttf",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "";
}

/**
 * Generates a real watchable 2.39:1 / 16:9 Hybrid Illustrated Cinema MP4 clip:
 * - If a real PNG/JPG storyboard/character/location image exists, animates it with
 *   smooth FFmpeg Ken Burns camera motion (`zoompan`) + filmic fades.
 * - For [THEME INTRO], [CHAPTER CUT-OVER], and [THEME OUTRO] shots (or when no raster
 *   image is attached yet), renders a crisp serif cinema title card with warm ambient
 *   harmonic chord bed (zero rainbow test bars!).
 */
export async function generateMockVideoClip(opts: {
  outputAbsPath: string;
  durationSec: number;
  aspectRatio: AspectRatio;
  hueShift: number;
  storyboardImageAbsPath?: string;
  referenceImageAbsPaths?: string[];
  dialogueAudioAbsPaths?: string[];
  prompt?: string;
  cameraMove?: string;
}): Promise<void> {
  fs.mkdirSync(path.dirname(opts.outputAbsPath), { recursive: true });
  const { width, height } = getDimensions(opts.aspectRatio, "720p");
  const dur = Math.max(2, Math.min(opts.durationSec, 90));
  const frames = Math.round(dur * 24);
  const prompt = opts.prompt || "";
  const isTitleCard =
    prompt.includes("[THEME INTRO]") ||
    prompt.includes("[CHAPTER CUT-OVER]") ||
    prompt.includes("[THEME OUTRO]");

  // Find best available raster image (JPG/PNG/WEBP) for Ken Burns animation
  const rasterCandidates = [
    opts.storyboardImageAbsPath,
    ...(opts.referenceImageAbsPaths || []),
  ].filter(
    (p): p is string =>
      Boolean(p) &&
      fs.existsSync(p!) &&
      /\.(jpe?g|png|webp)$/i.test(p!)
  );
  const rasterImg = !isTitleCard ? rasterCandidates[0] : undefined;

  // Check if we have real spoken dialogue/narration WAVs to mix directly into the clip
  const validVoiceWavs = (opts.dialogueAudioAbsPaths || []).filter(
    (p) => Boolean(p) && fs.existsSync(p)
  );

  // Subtle low-level ambient bed (very quiet underneath dialogue so there is NO loud hum)
  const baseFreq = isTitleCard ? 110 : 130.81 + ((opts.hueShift % 3) * 16.5);
  const bedGain = validVoiceWavs.length > 0 ? 0.012 : 0.025;
  const audioExpr = `aevalsrc=${bedGain}*(sin(2*PI*${baseFreq}*t)+0.5*sin(2*PI*${(
    baseFreq * 1.5
  ).toFixed(2)}*t)+0.35*sin(2*PI*${(baseFreq * 2).toFixed(2)}*t)):s=48000:d=${dur}`;
  const fadeOutStart = Math.max(0.2, dur - 0.55);

  // Helper: build FFmpeg input + filtergraph for audio (spoken voice over soft bed)
  const buildAudioChain = (bedInputIdx: number): { extraInputs: string[]; filter: string; outLabel: string } => {
    if (validVoiceWavs.length === 0) {
      return {
        extraInputs: [],
        filter: `[${bedInputIdx}:a]afade=t=in:st=0:d=0.4,afade=t=out:st=${fadeOutStart}:d=0.5[a]`,
        outLabel: "[a]",
      };
    }
    const extraInputs: string[] = [];
    const voiceLabels: string[] = [];
    const subFilters: string[] = [];
    validVoiceWavs.forEach((wav, i) => {
      const idx = bedInputIdx + 1 + i;
      extraInputs.push("-i", wav);
      subFilters.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo[v${i}]`);
      voiceLabels.push(`[v${i}]`);
    });
    const concatPart =
      voiceLabels.length > 1
        ? `${voiceLabels.join("")}concat=n=${voiceLabels.length}:v=0:a=1[vall]`
        : `${voiceLabels[0]}anull[vall]`;
    const filter = [
      ...subFilters,
      concatPart,
      `[${bedInputIdx}:a]afade=t=in:st=0:d=0.4,afade=t=out:st=${fadeOutStart}:d=0.5[bed]`,
      `[vall]adelay=300|300,apad=whole_dur=${dur}[vpad]`,
      `[bed][vpad]amix=inputs=2:duration=first:normalize=0[a]`,
    ].join(";");
    return { extraInputs, filter, outLabel: "[a]" };
  };

  if (rasterImg) {
    const move = (opts.cameraMove || "Push In").toLowerCase();
    const zoomStep = (0.14 / Math.max(24, frames)).toFixed(6);
    let zpExpr = `zoompan=z='min(1.0+on*${zoomStep},1.16)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=24`;
    if (move.includes("pull")) {
      zpExpr = `zoompan=z='max(1.16-on*${zoomStep},1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=24`;
    } else if (move.includes("pan") || move.includes("dolly") || move.includes("track")) {
      zpExpr = `zoompan=z='1.12':x='(iw-iw/zoom)*(on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=24`;
    } else if (move.includes("crane") || move.includes("aerial")) {
      zpExpr = `zoompan=z='min(1.0+on*${zoomStep},1.14)':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(1-on/${frames})':d=${frames}:s=${width}x${height}:fps=24`;
    }

    const audioChain = buildAudioChain(1);
    await runFfmpeg([
      "-loop",
      "1",
      "-i",
      rasterImg,
      "-f",
      "lavfi",
      "-i",
      audioExpr,
      ...audioChain.extraInputs,
      "-filter_complex",
      `[0:v]scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase,crop=${
        width * 2
      }:${height * 2},${zpExpr},fade=t=in:st=0:d=0.45,fade=t=out:st=${fadeOutStart}:d=0.45,format=yuv420p[v];${audioChain.filter}`,
      "-map",
      "[v]",
      "-map",
      audioChain.outLabel,
      "-t",
      String(dur),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "21",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      opts.outputAbsPath,
    ]);
    return;
  }

  // Crisp serif cinema title card / atmospheric story slate
  const fontPath = getSerifFontPath();
  const fontOpt = fontPath ? `fontfile='${fontPath}':` : "";

  let headerText = "CINEMA SCENE";
  let mainTitle = "THE SILMARILLION";
  let subLine = prompt.replace(/\[[^\]]+\]/g, "").trim().slice(0, 86);

  if (prompt.includes("[THEME INTRO]")) {
    headerText = "THEME INTRO";
    const m = prompt.match(/"([^"]+)"/);
    mainTitle = m ? m[1] : "THE SILMARILLION";
    subLine = "An Unabridged Mythic Adaptation";
  } else if (prompt.includes("[CHAPTER CUT-OVER]")) {
    headerText = "CHAPTER CUT-OVER";
    const m = prompt.match(/"([^"]+)"/);
    mainTitle = m ? m[1] : "NEXT CHAPTER";
    subLine = "";
  } else if (prompt.includes("[THEME OUTRO]")) {
    headerText = "THEME OUTRO & CREDITS";
    mainTitle = "END OF PART";
    subLine = "Music Reprise · Rolling Credits";
  } else {
    const locM = prompt.match(/\[LOCATION:\s*([^\]]+)\]/);
    const shotM = prompt.match(/Action:\s*([^\n]+)/);
    headerText = locM ? locM[1].toUpperCase() : "SCENE PLATE";
    mainTitle = (shotM ? shotM[1] : prompt).slice(0, 62);
    subLine = (shotM ? shotM[1] : prompt).slice(62, 134);
  }

  const bgColor = isTitleCard ? "#0c0c0e" : "#12151e";
  const vf = [
    `drawbox=x=0:y=0:w=iw:h=ih:color=${bgColor}:t=fill`,
    `drawbox=x=iw*0.1:y=ih*0.44:w=iw*0.8:h=1:color=#c89b54@0.45:t=fill`,
    `drawtext=${fontOpt}text='${escapeDrawtext(
      headerText.slice(0, 48)
    )}':fontcolor=#d4a359:fontsize=18:x=(w-text_w)/2:y=h*0.35`,
    `drawtext=${fontOpt}text='${escapeDrawtext(
      mainTitle.slice(0, 58)
    )}':fontcolor=#f7f5f0:fontsize=${isTitleCard ? 32 : 24}:x=(w-text_w)/2:y=h*0.49`,
    subLine
      ? `drawtext=${fontOpt}text='${escapeDrawtext(
          subLine
        )}':fontcolor=#a8a298:fontsize=16:x=(w-text_w)/2:y=h*0.60`
      : null,
    `fade=t=in:st=0:d=0.55`,
    `fade=t=out:st=${fadeOutStart}:d=0.55`,
    "format=yuv420p",
  ]
    .filter(Boolean)
    .join(",");

  const titleAudioChain = buildAudioChain(1);
  await runFfmpeg([
    "-f",
    "lavfi",
    "-i",
    `color=c=${bgColor}:s=${width}x${height}:r=24:d=${dur}`,
    "-f",
    "lavfi",
    "-i",
    audioExpr,
    ...titleAudioChain.extraInputs,
    "-filter_complex",
    `[0:v]${vf}[v];${titleAudioChain.filter}`,
    "-map",
    "[v]",
    "-map",
    titleAudioChain.outLabel,
    "-t",
    String(dur),
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "21",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-b:a",
    "160k",
    "-movflags",
    "+faststart",
    opts.outputAbsPath,
  ]);
}

const KOKORO_VOICE_MAP: Record<
  string,
  { voice: string; speed: number; lang: string }
> = {
  // Warm British Male Audiobook Chronicler & Mythic Male Voices
  Orus: { voice: "bm_george", speed: 0.87, lang: "en-gb" }, // Narrator, Manwë, Fingolfin, Ilúvatar, Elendil
  Charon: { voice: "bm_lewis", speed: 0.84, lang: "en-gb" }, // Melkor, Ulmo
  Umbriel: { voice: "bm_lewis", speed: 0.86, lang: "en-gb" }, // Ar-Pharazôn, Mandos
  Algenib: { voice: "bm_fable", speed: 0.85, lang: "en-gb" }, // Sauron, Glaurung, Ungoliant
  Zephyr: { voice: "bm_daniel", speed: 0.88, lang: "en-gb" }, // Thingol, Turgon
  Fenrir: { voice: "bm_daniel", speed: 0.90, lang: "en-gb" }, // Fëanor, Maedhros
  Achernar: { voice: "bm_lewis", speed: 0.86, lang: "en-gb" }, // Túrin, Húrin
  Enceladus: { voice: "bm_george", speed: 0.89, lang: "en-gb" }, // Beren, Beleg, Tuor
  Gacrux: { voice: "bm_daniel", speed: 0.90, lang: "en-gb" }, // Eärendil, Fingon, Finrod
  // Ethereal Female Voices
  Aoede: { voice: "bf_isabella", speed: 0.87, lang: "en-gb" }, // Galadriel, Yavanna
  Kore: { voice: "bf_emma", speed: 0.87, lang: "en-gb" }, // Lúthien, Varda
  Puck: { voice: "bf_alice", speed: 0.88, lang: "en-gb" }, // Melian, Elwing
};

const MAC_VOICE_MAP: Record<
  string,
  { voice: string; rate: number; pitchRatio?: number }
> = {
  // Deep / Mythic Male Voices (stately cinema cadence)
  Charon: { voice: "Ralph", rate: 132, pitchRatio: 0.92 }, // Melkor, Ulmo
  Umbriel: { voice: "Ralph", rate: 140, pitchRatio: 0.97 }, // Ar-Pharazôn, Mandos
  Algenib: { voice: "Daniel", rate: 138, pitchRatio: 0.91 }, // Sauron, Glaurung, Ungoliant
  Orus: { voice: "Daniel", rate: 138, pitchRatio: 1.0 }, // Narrator, Manwë, Fingolfin, Ilúvatar, Elendil
  Zephyr: { voice: "Daniel", rate: 144, pitchRatio: 1.05 }, // Thingol, Turgon
  Fenrir: { voice: "Daniel", rate: 152, pitchRatio: 1.02 }, // Fëanor, Maedhros
  Achernar: { voice: "Rishi", rate: 138, pitchRatio: 0.93 }, // Túrin, Húrin
  Enceladus: { voice: "Rishi", rate: 144, pitchRatio: 1.0 }, // Beren, Beleg, Tuor
  Gacrux: { voice: "Fred", rate: 146, pitchRatio: 1.04 }, // Eärendil, Fingon, Finrod
  // Female / Ethereal Voices
  Aoede: { voice: "Karen", rate: 142, pitchRatio: 1.0 }, // Galadriel, Yavanna
  Kore: { voice: "Moira", rate: 140, pitchRatio: 1.02 }, // Lúthien, Varda
  Puck: { voice: "Tessa", rate: 142, pitchRatio: 1.0 }, // Melian, Elwing
};

/**
 * Generates studio-grade neural audiobook/character dialogue using local Kokoro-82M
 * when installed (falling back to macOS `say` voices), mastered to 48 kHz stereo WAV (-16 LUFS).
 */
export async function generateMockVoiceWav(opts: {
  outputAbsPath: string;
  durationSec: number;
  pitchHz?: number;
  text?: string;
  voiceId?: string;
}): Promise<void> {
  fs.mkdirSync(path.dirname(opts.outputAbsPath), { recursive: true });

  if (opts.text?.trim()) {
    const kokoroPy = path.resolve(process.cwd(), "local_engines/kokoro-venv/bin/python");
    const kokoroCli = path.resolve(process.cwd(), "local_engines/kokoro_tts.py");
    const kokoroModel = path.resolve(process.cwd(), "local_engines/kokoro-models/kokoro-v1.0.onnx");
    if (fs.existsSync(kokoroPy) && fs.existsSync(kokoroCli) && fs.existsSync(kokoroModel)) {
      const kPreset = KOKORO_VOICE_MAP[opts.voiceId || "Orus"] || {
        voice: "bm_george",
        speed: 0.87,
        lang: "en-gb",
      };
      const tmpRaw = `${opts.outputAbsPath}.kokoro.wav`;
      try {
        await execFileAsync(kokoroPy, [
          kokoroCli,
          "--voice",
          kPreset.voice,
          "--speed",
          String(kPreset.speed),
          "--lang",
          kPreset.lang,
          "--out",
          tmpRaw,
          "--text",
          opts.text.trim(),
        ], { maxBuffer: 20 * 1024 * 1024 });
        await runFfmpeg([
          "-i",
          tmpRaw,
          "-ar",
          "48000",
          "-ac",
          "2",
          "-af",
          "highpass=f=65,lowshelf=g=2.0:f=170,acompressor=threshold=-20dB:ratio=2.2:attack=15:release=180,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000",
          opts.outputAbsPath,
        ]);
        fs.rmSync(tmpRaw, { force: true });
        return;
      } catch {
        fs.rmSync(tmpRaw, { force: true });
      }
    }
  }

  if (process.platform === "darwin" && opts.text?.trim()) {
    const preset = MAC_VOICE_MAP[opts.voiceId || "Orus"] || {
      voice: "Daniel",
      rate: 138,
      pitchRatio: 1.0,
    };
    const tmpAiff = `${opts.outputAbsPath}.tmp.aiff`;
    try {
      await execFileAsync("say", [
        "-v",
        preset.voice,
        "-r",
        String(preset.rate),
        "-o",
        tmpAiff,
        opts.text.trim(),
      ]);
      const p = preset.pitchRatio ?? 1.0;
      const afChain =
        Math.abs(p - 1.0) > 0.01
          ? `aresample=48000,asetrate=48000*${p},aresample=48000,atempo=${(1 / p).toFixed(
              3
            )},loudnorm=I=-16:TP=-1.5:LRA=11`
          : "loudnorm=I=-16:TP=-1.5:LRA=11";
      await runFfmpeg([
        "-i",
        tmpAiff,
        "-ar",
        "48000",
        "-ac",
        "2",
        "-af",
        afChain,
        opts.outputAbsPath,
      ]);
      fs.rmSync(tmpAiff, { force: true });
      return;
    } catch {
      fs.rmSync(tmpAiff, { force: true });
    }
  }

  const dur = Math.max(1, Math.min(opts.durationSec, 15));
  const baseHz = opts.pitchHz || 190;
  await runFfmpeg([
    "-f",
    "lavfi",
    "-i",
    `aevalsrc=0.14*sin(2*PI*(${baseHz}+24*sin(2*PI*3.2*t))*t)*(0.5+0.5*sin(2*PI*4.5*t)):s=48000:d=${dur}`,
    "-af",
    `afade=t=in:st=0:d=0.08,afade=t=out:st=${Math.max(0.05, dur - 0.12)}:d=0.12`,
    opts.outputAbsPath,
  ]);
}

function formatSrtTime(sec: number): string {
  const s = Math.max(0, sec);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(
    2,
    "0"
  )},${String(ms).padStart(3, "0")}`;
}

function formatVttTime(sec: number): string {
  return formatSrtTime(sec).replace(",", ".");
}

export function generateSrtFromTimeline(timeline: TimelineState): string {
  const subTracks = new Set(
    timeline.tracks.filter((t) => t.type === "subtitle" && !t.muted).map((t) => t.id)
  );
  const subClips = timeline.clips
    .filter((c) => subTracks.has(c.trackId) && c.subtitleText?.trim())
    .sort((a, b) => a.startSec - b.startSec);

  return subClips
    .map((c, idx) => {
      const label = c.speakerName ? `${c.speakerName}: ` : "";
      return `${idx + 1}\n${formatSrtTime(c.startSec)} --> ${formatSrtTime(
        c.startSec + c.durationSec
      )}\n${label}${c.subtitleText!.trim()}\n`;
    })
    .join("\n");
}

export function generateVttFromTimeline(timeline: TimelineState): string {
  const subTracks = new Set(
    timeline.tracks.filter((t) => t.type === "subtitle" && !t.muted).map((t) => t.id)
  );
  const subClips = timeline.clips
    .filter((c) => subTracks.has(c.trackId) && c.subtitleText?.trim())
    .sort((a, b) => a.startSec - b.startSec);

  const body = subClips
    .map((c) => {
      const label = c.speakerName ? `${c.speakerName}: ` : "";
      return `${formatVttTime(c.startSec)} --> ${formatVttTime(
        c.startSec + c.durationSec
      )}\n${label}${c.subtitleText!.trim()}\n`;
    })
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

/**
 * Renders the full multi-track timeline (video concat + multi-track audio mix + optional SRT)
 * into a finished H.264/AAC MP4.
 */
export async function renderTimelineToMp4(opts: {
  timeline: TimelineState;
  aspectRatio: AspectRatio;
  resolution: "720p" | "1080p" | "4k";
  outputAbsPath: string;
  srtAbsPath: string;
  vttAbsPath: string;
  burnSubtitles: boolean;
  onProgress?: (pct: number) => void;
}): Promise<void> {
  const { timeline, aspectRatio, resolution, outputAbsPath, srtAbsPath, vttAbsPath } = opts;
  fs.mkdirSync(path.dirname(outputAbsPath), { recursive: true });

  // Write SRT & VTT
  const srt = generateSrtFromTimeline(timeline);
  const vtt = generateVttFromTimeline(timeline);
  fs.writeFileSync(srtAbsPath, srt, "utf8");
  fs.writeFileSync(vttAbsPath, vtt, "utf8");

  opts.onProgress?.(10);

  const { width, height } = getDimensions(aspectRatio, resolution);
  const trackMap = new Map(timeline.tracks.map((t) => [t.id, t]));
  const hasSoloVideo = timeline.tracks.some((t) => t.type === "video" && t.solo);
  const hasSoloAudio = timeline.tracks.some((t) => t.type === "audio" && t.solo);

  const isTrackActive = (trackId: string, kind: "video" | "audio") => {
    const tr = trackMap.get(trackId);
    if (!tr || tr.muted) return false;
    if (kind === "video" && hasSoloVideo && !tr.solo) return false;
    if (kind === "audio" && hasSoloAudio && !tr.solo) return false;
    return true;
  };

  // Collect primary video clips sorted by startSec
  const videoClips = timeline.clips
    .filter((c) => c.type === "video" && c.mediaPath && isTrackActive(c.trackId, "video"))
    .sort((a, b) => a.startSec - b.startSec);

  if (videoClips.length === 0) {
    throw new Error("No active video clips on the timeline to export.");
  }

  const tempDir = path.join(path.dirname(outputAbsPath), `tmp_${Date.now()}`);
  fs.mkdirSync(tempDir, { recursive: true });

  try {
    // 1. Normalize each video clip (trim, speed, fade, scale/pad) into uniform segments
    const normalizedSegments: string[] = [];
    for (let i = 0; i < videoClips.length; i++) {
      const clip = videoClips[i];
      const srcPath = resolveMediaPath(clip.mediaPath!);
      if (!fs.existsSync(srcPath)) continue;

      const segPath = path.join(tempDir, `seg_${String(i).padStart(4, "0")}.mp4`);
      const vfParts = [
        `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`,
        "fps=24",
      ];
      // Apply real-time color grading from NLE Inspector
      const grade = clip.colorGrade;
      if (grade) {
        const b = Math.max(-0.5, Math.min(0.5, grade.exposure || 0));
        const c = Math.max(0.5, Math.min(1.8, grade.contrast ?? 1));
        const s = Math.max(0, Math.min(2, grade.saturation ?? 1));
        if (b !== 0 || c !== 1 || s !== 1) {
          vfParts.push(`eq=brightness=${b}:contrast=${c}:saturation=${s}`);
        }
        if (grade.warmth && grade.warmth !== 0) {
          const w = Math.max(-0.4, Math.min(0.4, grade.warmth * 0.25));
          vfParts.push(`colorbalance=rm=${w}:bm=${-w}`);
        }
        if (grade.vignette) {
          vfParts.push("vignette=PI/5");
        }
      }
      const inColor = clip.transitionIn === "dip_white" ? ":c=white" : "";
      const outColor = clip.transitionOut === "dip_white" ? ":c=white" : "";
      if (clip.fadeInSec > 0 && clip.transitionIn !== "cut") {
        vfParts.push(`fade=t=in:st=0:d=${clip.fadeInSec}${inColor}`);
      }
      if (
        clip.fadeOutSec > 0 &&
        clip.transitionOut !== "cut" &&
        clip.durationSec > clip.fadeOutSec
      ) {
        vfParts.push(
          `fade=t=out:st=${Math.max(0, clip.durationSec - clip.fadeOutSec)}:d=${clip.fadeOutSec}${outColor}`
        );
      }
      vfParts.push("format=yuv420p");

      const trackVol = trackMap.get(clip.trackId)?.volume ?? 1;
      const effVol = Math.max(0, Math.min(2, clip.volume * trackVol));

      await runFfmpeg([
        "-ss",
        String(Math.max(0, clip.trimInSec)),
        "-t",
        String(Math.max(0.1, clip.durationSec)),
        "-i",
        srcPath,
        "-vf",
        vfParts.join(","),
        "-af",
        `volume=${effVol}`,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-c:a",
        "aac",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-b:a",
        "160k",
        segPath,
      ]);
      normalizedSegments.push(segPath);
      opts.onProgress?.(15 + Math.round(((i + 1) / videoClips.length) * 45));
    }

    if (normalizedSegments.length === 0) {
      throw new Error("None of the video clip files could be found on disk.");
    }

    // 2. Concatenate normalized video segments
    const concatListPath = path.join(tempDir, "concat.txt");
    fs.writeFileSync(
      concatListPath,
      normalizedSegments.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"),
      "utf8"
    );
    const stitchedVideoPath = path.join(tempDir, "stitched.mp4");
    await runFfmpeg([
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatListPath,
      "-c",
      "copy",
      stitchedVideoPath,
    ]);
    opts.onProgress?.(70);

    // 3. Mix additional audio clips (Dialogue, SFX, Music) onto the stitched video
    // Uses chunked mixing (batches of 32 clips) so feature-length 90-min timelines
    // with 200+ dialogue clips never hit macOS open-file limits.
    const audioClips: TimelineClip[] = timeline.clips.filter(
      (c) =>
        c.type === "audio" &&
        c.mediaPath &&
        // Spoken dlg_*.wav lines are already muxed cleanly into each shot MP4;
        // mix only external/music/SFX audio tracks here to prevent voice doubling.
        !path.basename(c.mediaPath).startsWith("dlg_") &&
        isTrackActive(c.trackId, "audio") &&
        fs.existsSync(resolveMediaPath(c.mediaPath))
    );

    if (audioClips.length === 0) {
      await runFfmpeg([
        "-i",
        stitchedVideoPath,
        "-map",
        "0:v",
        "-map",
        "0:a?",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        outputAbsPath,
      ]);
      opts.onProgress?.(100);
      return;
    }

    // Extract base audio track from stitched video first
    let currentMixWav = path.join(tempDir, "mix_base.wav");
    await runFfmpeg([
      "-i",
      stitchedVideoPath,
      "-vn",
      "-ar",
      "48000",
      "-ac",
      "2",
      currentMixWav,
    ]);

    const BATCH_SIZE = 32;
    for (let b = 0; b < audioClips.length; b += BATCH_SIZE) {
      const batch = audioClips.slice(b, b + BATCH_SIZE);
      const nextMixWav = path.join(tempDir, `mix_batch_${b}.wav`);
      const mixArgs: string[] = ["-i", currentMixWav];
      const filterParts: string[] = [];
      const audioLabels: string[] = ["[0:a]"];

      batch.forEach((clip, idx) => {
        const inputIdx = idx + 1;
        mixArgs.push(
          "-ss",
          String(Math.max(0, clip.trimInSec)),
          "-t",
          String(Math.max(0.1, clip.durationSec)),
          "-i",
          resolveMediaPath(clip.mediaPath!)
        );
        const trackVol = trackMap.get(clip.trackId)?.volume ?? 1;
        const effVol = Math.max(0, Math.min(2, clip.volume * trackVol));
        const delayMs = Math.max(0, Math.round(clip.startSec * 1000));
        filterParts.push(
          `[${inputIdx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${effVol},adelay=${delayMs}|${delayMs}[a${inputIdx}]`
        );
        audioLabels.push(`[a${inputIdx}]`);
      });

      filterParts.push(
        `${audioLabels.join("")}amix=inputs=${audioLabels.length}:duration=first:dropout_transition=2:normalize=0[aout]`
      );
      mixArgs.push(
        "-filter_complex",
        filterParts.join(";"),
        "-map",
        "[aout]",
        "-ar",
        "48000",
        "-ac",
        "2",
        nextMixWav
      );
      await runFfmpeg(mixArgs);
      currentMixWav = nextMixWav;
      opts.onProgress?.(
        70 + Math.round(((b + batch.length) / audioClips.length) * 22)
      );
    }

    // Mux final video + fully mixed feature-length audio
    await runFfmpeg([
      "-i",
      stitchedVideoPath,
      "-i",
      currentMixWav,
      "-map",
      "0:v",
      "-map",
      "1:a",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      outputAbsPath,
    ]);
    opts.onProgress?.(100);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
