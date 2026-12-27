import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type {
  AspectRatio,
  MotionControlConfig,
  StudioSettings,
  VivixConditioningMode,
  VivixModelId,
  VivixSettings,
} from "../types";
import type { MediaGenResult, VideoGenRequest } from "./types";

import { composeDirectorPrompt, isHeavyActionShot, planVivixSegments } from "./vivix-plan";
export { composeDirectorPrompt, isHeavyActionShot, planVivixSegments };

const execFileAsync = promisify(execFile);

const DEFAULT_BASE_URL = "https://api.vivix.ai";
const UA = "MovieTime-Studio-Vivix/2.11";
const UPLOAD_CACHE_PATH = path.join(process.cwd(), "data", ".vivix_upload_cache.json");

export interface VivixBalanceInfo {
  workspaceId?: string;
  wCredits: number;
  aCredits: number;
  wUsdApprox: number;
  aUsdApprox: number;
}

export interface VivixStatusInfo {
  ok: boolean;
  models: Array<{ name: string; tag?: string }>;
  balance: VivixBalanceInfo;
  message: string;
}

export interface VivixCostEstimate {
  model: string;
  resolution: string;
  totalDurationSec: number;
  segments: number[];
  mode:
    | "avatar_a1"
    | "first_last_frame"
    | "first_frame"
    | "seamless_loop"
    | "multimodal_refs"
    | "text_only";
  baseUsd: number;
  refUsd: number;
  totalUsd: number;
  totalCredits: number;
  ledger: "W" | "A";
}

// Official W1.2 base rates (USD / generated second) from docs.vivix.ai/video-generation/w-video-generation
const W12_RATE_USD_PER_SEC: Record<VivixModelId, Record<"720p" | "1080p" | "1440p", number>> = {
  "vivix-w1.2": { "720p": 0.005, "1080p": 0.01, "1440p": 0.015 },
  "vivix-w1.2-auto": { "720p": 0.009, "1080p": 0.019, "1440p": 0.0285 },
  "vivix-w1.2-fast": { "720p": 0.016, "1080p": 0.03, "1440p": 0.045 },
  "vivix-w1.2-ultrafast": { "720p": 0.028, "1080p": 0.04, "1440p": 0.06 },
};

const CREDIT_USD = 0.003;

/**
 * Magic-byte MIME sniffer. Vivix /v1/files/* rejects uploads with 20008 if the
 * declared Content-Type does not match actual leading bytes of the file.
 */
export function detectRealMimeType(absPath: string): {
  mime: string;
  ext: string;
  kind: "image" | "audio" | "video";
} {
  const fd = fs.openSync(absPath, "r");
  const head = Buffer.alloc(32);
  try {
    fs.readSync(fd, head, 0, 32, 0);
  } finally {
    fs.closeSync(fd);
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) {
    return { mime: "image/png", ext: ".png", kind: "image" };
  }
  // JPEG: FF D8 FF
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return { mime: "image/jpeg", ext: ".jpg", kind: "image" };
  }
  // RIFF -> WEBP or WAV
  if (head.subarray(0, 4).toString("ascii") === "RIFF") {
    const fourcc = head.subarray(8, 12).toString("ascii");
    if (fourcc === "WEBP") return { mime: "image/webp", ext: ".webp", kind: "image" };
    if (fourcc === "WAVE") return { mime: "audio/wav", ext: ".wav", kind: "audio" };
  }
  // MP3: ID3 or frame sync FF FB / FF F3 / FF F2
  if (
    head.subarray(0, 3).toString("ascii") === "ID3" ||
    (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)
  ) {
    return { mime: "audio/mpeg", ext: ".mp3", kind: "audio" };
  }
  // OGG
  if (head.subarray(0, 4).toString("ascii") === "OggS") {
    return { mime: "audio/ogg", ext: ".ogg", kind: "audio" };
  }
  // ISO BMFF (ftyp -> mp4 / mov / m4a / heic)
  if (head.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = head.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand.startsWith("heic") || brand.startsWith("mif1") || brand.startsWith("heix")) {
      return { mime: "image/heic", ext: ".heic", kind: "image" };
    }
    if (brand.startsWith("m4a")) {
      return { mime: "audio/mp4", ext: ".m4a", kind: "audio" };
    }
    if (brand.startsWith("qt")) {
      return { mime: "video/quicktime", ext: ".mov", kind: "video" };
    }
    return { mime: "video/mp4", ext: ".mp4", kind: "video" };
  }
  // EBML (WebM)
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
    const ext = path.extname(absPath).toLowerCase();
    return ext === ".weba"
      ? { mime: "audio/webm", ext: ".webm", kind: "audio" }
      : { mime: "video/webm", ext: ".webm", kind: "video" };
  }

  // Fallback by extension
  const ext = path.extname(absPath).toLowerCase();
  if (ext === ".png") return { mime: "image/png", ext: ".png", kind: "image" };
  if (ext === ".webp") return { mime: "image/webp", ext: ".webp", kind: "image" };
  if (ext === ".jpg" || ext === ".jpeg") return { mime: "image/jpeg", ext: ".jpg", kind: "image" };
  if (ext === ".wav") return { mime: "audio/wav", ext: ".wav", kind: "audio" };
  if (ext === ".mp3") return { mime: "audio/mpeg", ext: ".mp3", kind: "audio" };
  return { mime: "video/mp4", ext: ".mp4", kind: "video" };
}

function loadUploadCache(): Record<string, { url: string; fileId?: string; uploadedAt: string }> {
  try {
    if (fs.existsSync(UPLOAD_CACHE_PATH)) {
      return JSON.parse(fs.readFileSync(UPLOAD_CACHE_PATH, "utf-8"));
    }
  } catch {
    // ignore corrupt cache
  }
  return {};
}

function saveUploadCache(
  cache: Record<string, { url: string; fileId?: string; uploadedAt: string }>
): void {
  try {
    fs.mkdirSync(path.dirname(UPLOAD_CACHE_PATH), { recursive: true });
    fs.writeFileSync(UPLOAD_CACHE_PATH, JSON.stringify(cache, null, 2), "utf-8");
  } catch {
    // non-fatal
  }
}

export class VivixApiError extends Error {
  code: number;
  httpStatus: number;
  requestId?: string;
  traceId?: string;
  retryAfterSec?: number;

  constructor(
    message: string,
    opts: {
      code?: number;
      httpStatus?: number;
      requestId?: string;
      traceId?: string;
      retryAfterSec?: number;
    } = {}
  ) {
    super(message);
    this.name = "VivixApiError";
    this.code = opts.code ?? 0;
    this.httpStatus = opts.httpStatus ?? 500;
    this.requestId = opts.requestId;
    this.traceId = opts.traceId;
    this.retryAfterSec = opts.retryAfterSec;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function vivixFetchJson<T>(
  baseUrl: string,
  apiKey: string,
  endpoint: string,
  init: RequestInit = {},
  maxRetries = 4
): Promise<T> {
  const url = `${baseUrl.replace(/\/+$/, "")}${endpoint}`;
  let attempt = 0;

  while (true) {
    attempt++;
    let res: Response;
    try {
      res = await fetch(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "User-Agent": UA,
          ...(init.headers || {}),
        },
      });
    } catch (netErr) {
      if (attempt <= maxRetries) {
        const waitSec = Math.min(20, 2 ** attempt + Math.random() * 2);
        await sleep(waitSec * 1000);
        continue;
      }
      throw netErr;
    }
    const requestId = res.headers.get("x-request-id") || undefined;
    const traceId = res.headers.get("x-trace-id") || undefined;
    const retryAfterHdr = res.headers.get("retry-after");
    const retryAfterSec = retryAfterHdr ? Number(retryAfterHdr) || undefined : undefined;

    const rawText = await res.text();
    let parsed: { code?: number; message?: string; data?: T } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { code: res.status, message: rawText.slice(0, 240) };
    }

    const code = typeof parsed.code === "number" ? parsed.code : res.ok ? 0 : res.status;
    if (res.ok && code === 0) {
      return parsed.data as T;
    }

    // Retryable rate-limit, concurrency, capacity, or transient 5xx codes
    const retryable =
      res.status === 429 ||
      res.status >= 500 ||
      code === 10008 ||
      code === 30006 ||
      code === 30008 ||
      code === 50001 ||
      code === 50003;

    if (retryable && attempt <= maxRetries) {
      const waitSec = retryAfterSec ?? Math.min(30, 2 ** attempt + Math.random() * 2);
      await sleep(waitSec * 1000);
      continue;
    }

    const traceInfo = [requestId && `req=${requestId}`, traceId && `trace=${traceId}`]
      .filter(Boolean)
      .join(" ");
    throw new VivixApiError(
      `Vivix API error (code=${code}, http=${res.status}): ${parsed.message || res.statusText}${
        traceInfo ? ` [${traceInfo}]` : ""
      }`,
      { code, httpStatus: res.status, requestId, traceId, retryAfterSec }
    );
  }
}

export async function fetchVivixStatus(
  apiKey: string,
  baseUrl = DEFAULT_BASE_URL
): Promise<VivixStatusInfo> {
  const [modelsData, balData] = await Promise.all([
    vivixFetchJson<{ models?: Array<{ name: string; tag?: string }> }>(
      baseUrl,
      apiKey,
      "/v1/models",
      { method: "GET" }
    ),
    vivixFetchJson<{
      workspace_id?: string;
      balances?: Array<{ scope?: string; available?: number }>;
    }>(baseUrl, apiKey, "/v1/balance", { method: "GET" }),
  ]);

  const models = modelsData?.models || [];
  const balances = balData?.balances || [];
  const wCredits = Number(balances.find((b) => b.scope === "W")?.available || 0);
  const aCredits = Number(balances.find((b) => b.scope === "A")?.available || 0);

  return {
    ok: true,
    models,
    balance: {
      workspaceId: balData?.workspace_id,
      wCredits,
      aCredits,
      wUsdApprox: Number((wCredits * CREDIT_USD).toFixed(2)),
      aUsdApprox: Number((aCredits * CREDIT_USD).toFixed(2)),
    },
    message: `Connected (${models.length} models · ${wCredits.toLocaleString()} W credits ~$${(
      wCredits * CREDIT_USD
    ).toFixed(2)} · ${aCredits.toLocaleString()} A credits)`,
  };
}

/**
 * Uploads an image, audio, or video file to Vivix workspace CDN with SHA-256 caching
 * and strict magic-byte MIME declaration (preventing 20008 upload errors).
 */
export async function uploadVivixMedia(
  absPath: string,
  apiKey: string,
  baseUrl = DEFAULT_BASE_URL,
  forcedKind?: "image" | "audio" | "video"
): Promise<string> {
  const bytes = fs.readFileSync(absPath);
  const sha = crypto.createHash("sha256").update(bytes).digest("hex");
  const det = detectRealMimeType(absPath);
  const kind = forcedKind || det.kind;
  const cacheKey = `${baseUrl}:${kind}:${sha}`;

  const cache = loadUploadCache();
  if (cache[cacheKey]?.url) {
    return cache[cacheKey].url;
  }

  const endpoint =
    kind === "image"
      ? "/v1/files/images"
      : kind === "audio"
      ? "/v1/files/audios"
      : "/v1/files/videos";

  const form = new FormData();
  const blob = new Blob([bytes], { type: det.mime });
  const safeName = `${path.basename(absPath, path.extname(absPath))}${det.ext}`;
  form.append("file", blob, safeName);

  const data = await vivixFetchJson<{ file_id?: string; url?: string }>(
    baseUrl,
    apiKey,
    endpoint,
    {
      method: "POST",
      body: form,
    }
  );

  if (!data?.url) {
    throw new Error(`Vivix file upload (${endpoint}) succeeded without returning data.url.`);
  }

  cache[cacheKey] = {
    url: data.url,
    fileId: data.file_id,
    uploadedAt: new Date().toISOString(),
  };
  saveUploadCache(cache);
  return data.url;
}

export function mapAspectRatio(aspectRatio: AspectRatio): "16:9" | "9:16" {
  return aspectRatio === "9:16" ? "9:16" : "16:9";
}

/**
 * Estimates exact W or A credit cost before submission.
 */
export function estimateVivixShotCost(params: {
  model: VivixModelId;
  resolution: "720p" | "1080p" | "1440p";
  durationSec: number;
  mode: VivixCostEstimate["mode"];
  refImageCount?: number;
  refAudioSec?: number;
  refVideoSec?: number;
  heavyAction?: boolean;
}): VivixCostEstimate {
  if (params.mode === "avatar_a1") {
    const dur = Math.max(3, Math.ceil(params.durationSec));
    const estCredits = Math.ceil(dur * 5);
    return {
      model: "vivix-a1",
      resolution: "720p",
      totalDurationSec: dur,
      segments: [dur],
      mode: "avatar_a1",
      baseUsd: Number((estCredits * CREDIT_USD).toFixed(4)),
      refUsd: 0,
      totalUsd: Number((estCredits * CREDIT_USD).toFixed(4)),
      totalCredits: estCredits,
      ledger: "A",
    };
  }

  const segments = planVivixSegments(params.durationSec, {
    heavyAction: params.heavyAction,
  });
  const totalDurationSec = segments.reduce((a, b) => a + b, 0);
  const rate =
    W12_RATE_USD_PER_SEC[params.model]?.[params.resolution] ??
    W12_RATE_USD_PER_SEC["vivix-w1.2"]["1080p"];
  const baseUsd = totalDurationSec * rate;

  let refUsdPerSeg = 0;
  if (params.mode === "multimodal_refs") {
    const nImg = Math.min(8, Math.max(0, params.refImageCount || 0));
    if (nImg > 0) {
      refUsdPerSeg += 0.015 + Math.max(0, nImg - 5) * 0.015;
    }
    const audSec = Math.min(20, Math.max(0, params.refAudioSec || 0));
    if (audSec > 0) {
      refUsdPerSeg += Math.ceil(audSec / 5) * 0.003;
    }
    const vidSec = Math.min(20, Math.max(0, params.refVideoSec || 0));
    if (vidSec > 0) {
      const vidRate =
        params.resolution === "1440p" ? 0.12 : params.resolution === "1080p" ? 0.09 : 0.06;
      refUsdPerSeg += vidSec * vidRate;
    }
  }
  const refUsd = refUsdPerSeg * segments.length;
  const totalUsd = baseUsd + refUsd;

  return {
    model: params.model,
    resolution: params.resolution,
    totalDurationSec,
    segments,
    mode: params.mode,
    baseUsd: Number(baseUsd.toFixed(4)),
    refUsd: Number(refUsd.toFixed(4)),
    totalUsd: Number(totalUsd.toFixed(4)),
    totalCredits: Number((totalUsd / CREDIT_USD).toFixed(1)),
    ledger: "W",
  };
}

function cleanPromptText(s: string): string {
  return String(s || "")
    .replace(/\[HERO MOTION\]/gi, "")
    .replace(
      /\b(title card|text overlay|opening title|credits|subtitle|watermark|typography|caption|lettering)\b/gi,
      ""
    )
    // Strip vague mood buzzwords that Vivix W1.2 docs warn add no observable visual direction
    .replace(/\b(epic masterpiece|cinematic masterpiece|ultra-detailed masterpiece|breathtakingly beautiful|atmospheric masterpiece|stunningly gorgeous|8k uhd|4k hdr)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Formats a prompt strictly following Vivix W1.2 official documentation best practices:
 *   1. Observable wording (who, starting pose, First / Then / Finally action, visible ending)
 *   2. Explicit "One continuous shot" unless allowMultiShot is set (prevents unrequested cuts!)
 *   3. For first_last_frame: lean transition-only path (never redundantly restate both images!)
 *   4. For multimodal_refs: explicit numbered role bindings ("Image 1 defines character only...")
 *   5. Camera path separated cleanly from subject motion + concrete soundscape cue
 */
export function composeVivixPrompt(opts: {
  basePrompt: string;
  motionControl?: MotionControlConfig;
  cameraMove?: string;
  mode: VivixCostEstimate["mode"];
  refImageCount?: number;
  refAudioCount?: number;
  refVideoCount?: number;
  segmentIndex?: number;
  segmentCount?: number;
  isAnamorphic?: boolean;
  allowMultiShot?: boolean;
}): string {
  const clean = cleanPromptText(opts.basePrompt);
  const cam = opts.motionControl?.cameraPath || opts.cameraMove || "Slow Push-In";
  const action = opts.motionControl?.subjectAction || "Subtle Breathing & Gaze";
  const lens = opts.motionControl?.lensFocalMm
    ? `${opts.motionControl.lensFocalMm}mm lens`
    : "anamorphic cinema lens";
  const framing = opts.isAnamorphic ? "Widescreen 2.39:1 framing. " : "";
  const shotRule = opts.allowMultiShot
    ? "Coordinated multi-shot sequence with motivated editorial cuts between angles."
    : "One continuous shot with no cuts.";

  const parts: string[] = [];
  if (opts.mode === "seamless_loop") {
    parts.push(
      `One continuous shot with no cuts, forming a seamless loop that starts from and returns smoothly to the exact opening pose, framing, and lighting: ${clean.slice(0, 650)}.`
    );
    parts.push(
      `First subtle wind stirs cloaks, hair, and drifting mist; then the subject holds natural breathing and gaze; finally every element settles cleanly back into the exact initial frame. Camera holds rock-steady.`
    );
  } else if (opts.mode === "first_last_frame") {
    // Vivix official rule: do NOT retell both images — describe ONLY the motion path & transition!
    parts.push(
      `${shotRule} Transition smoothly from the opening frame and settle naturally into the closing frame's pose and composition: ${clean.slice(0, 480)}.`
    );
    parts.push(
      `Subject motion: ${action.toLowerCase()}, preserving exact faces, hands, clothing, and lighting continuity between both frames. Camera executes a measured ${cam.toLowerCase()} (${lens}) and slows cleanly onto the final framing.`
    );
  } else if (opts.mode === "first_frame") {
    parts.push(
      `${shotRule} Beginning directly from the opening frame, ${clean.slice(0, 950)}.`
    );
    parts.push(
      `Subject performs ${action.toLowerCase()} with natural physical weight and a clear resting end pose. Camera moves independently with a steady ${cam.toLowerCase()} (${lens}). Preserve character likeness, wardrobe, and environment unchanged.`
    );
  } else if (
    opts.mode === "multimodal_refs" &&
    ((opts.refImageCount || 0) > 0 || (opts.refAudioCount || 0) > 0 || (opts.refVideoCount || 0) > 0)
  ) {
    const bindings: string[] = [];
    const nImg = opts.refImageCount || 0;
    if (nImg === 1) {
      bindings.push(
        "Image 1 defines the primary character's face, hair, and wardrobe only; place them naturally into the described scene."
      );
    } else if (nImg > 1) {
      bindings.push(
        `Image 1 defines the primary character's face and wardrobe only; Images 2-${nImg} define supporting characters, architecture, and color palette only; keep all designs consistent and ignore reference backgrounds.`
      );
    }
    if ((opts.refAudioCount || 0) > 0) {
      bindings.push(
        "Match the emotional tempo and ambient mood of Audio 1; do not copy unrelated spoken words from the recording."
      );
    }
    if ((opts.refVideoCount || 0) > 0) {
      bindings.push(
        "Follow the camera movement and blocking rhythm of Video 1 while adapting the subject and environment to the prompt."
      );
    }
    parts.push(`${bindings.join(" ")} ${shotRule} ${framing}${clean.slice(0, 950)}.`);
    parts.push(
      `Camera moves smoothly (${cam.toLowerCase()}, ${lens}) separately from the subject's ${action.toLowerCase()}.`
    );
  } else {
    parts.push(`${shotRule} ${framing}${clean.slice(0, 1050)}.`);
    parts.push(
      `Camera: steady ${cam.toLowerCase()} (${lens}). Subject action: ${action.toLowerCase()}, finishing on a clear composed end pose.`
    );
  }

  parts.push(
    "Natural unretouched skin texture, realistic fabric and mist inertia, 65mm film grain. Sound: subtle natural environmental ambience only, no background music, no spoken voiceover. No on-screen text, no captions, no subtitles, no watermarks."
  );

  if (opts.segmentCount && opts.segmentCount > 1) {
    parts.push(`Sequence beat ${(opts.segmentIndex || 0) + 1} of ${opts.segmentCount}.`);
  }

  return parts.join(" ").slice(0, 1950);
}

async function probeDurationSec(filePath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ]);
    return Math.max(0, parseFloat(stdout.trim()) || 0);
  } catch {
    return 0;
  }
}

async function directorMotionDuration(file: string): Promise<number> {
  const { stdout } = await execFileAsync(process.env.FFPROBE_PATH || "ffprobe", [
    "-v", "error", "-protocol_whitelist", "file", "-f", "mov", "-select_streams", "V:0",
    "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", file,
  ], { timeout: 15000 });
  const media = JSON.parse(stdout);
  const stream = media.streams?.[0];
  const duration = Number(media.format?.duration);
  if (
    stream?.codec_type !== "video" || !(stream.width > 0 && stream.height > 0) ||
    !Number.isFinite(duration) || duration <= 0
  ) {
    throw new Error("The selected motion guide must be a readable MP4 video.");
  }
  return duration;
}

/**
 * Enforces Vivix W1.2 reference media caps (max 15s per file, max 20s combined)
 * by trimming any reference audio/video cleanly so uploads never fail with 20004.
 */
async function prepareTrimmedMediaRefs(
  paths: string[],
  kind: "audio" | "video",
  tmpDir: string,
  requireMotion = false
): Promise<string[]> {
  const out: string[] = [];
  let remaining = 19.5;
  for (let i = 0; i < Math.min(4, paths.length) && remaining >= 2.0; i++) {
    const src = paths[i];
    if (!src || !fs.existsSync(src)) continue;
    const dur = requireMotion ? await directorMotionDuration(src) : await probeDurationSec(src);
    const maxAllowed = Math.min(14.5, remaining);
    if (dur > 0 && dur <= maxAllowed) {
      out.push(src);
      remaining -= dur;
    } else {
      const ext = kind === "audio" ? ".wav" : ".mp4";
      const trimmed = path.join(tmpDir, `ref_${kind}_${i}${ext}`);
      const args =
        kind === "audio"
          ? ["-y", "-i", src, "-t", maxAllowed.toFixed(2), "-ar", "48000", "-ac", "2", trimmed]
          : [
              "-y",
              "-i",
              src,
              "-t",
              maxAllowed.toFixed(2),
              "-c:v",
              "libx264",
              "-preset",
              "ultrafast",
              "-crf",
              "23",
              "-c:a",
              "aac",
              trimmed,
            ];
      await execFileAsync("ffmpeg", args);
      if (requireMotion && Math.abs((await directorMotionDuration(trimmed)) - maxAllowed) > 0.12) {
        throw new Error("The motion guide could not be trimmed to the requested length.");
      }
      out.push(trimmed);
      remaining -= maxAllowed;
    }
  }
  return out;
}

/**
 * Fast post-render Visual QA gate: checks valid video stream, minimum duration,
 * black-frame collapse (blackdetect), AND dimmed-take brightness collapse (YAVG < 22)
 * reported by Vivix W1.2 API users — so bad takes auto-reroll on a shifted seed.
 */
export async function verifyVivixClipQuality(
  mp4Path: string,
  expectedDurSec: number
): Promise<{ ok: boolean; reason?: string; durationSec: number; meanLuma?: number }> {
  if (!fs.existsSync(mp4Path) || fs.statSync(mp4Path).size < 25_000) {
    return { ok: false, reason: "output file missing or too small", durationSec: 0 };
  }
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height:format=duration",
      "-of",
      "json",
      mp4Path,
    ]);
    const info = JSON.parse(stdout || "{}") as {
      streams?: Array<{ width?: number; height?: number }>;
      format?: { duration?: string };
    };
    const st = info.streams?.[0];
    const dur = parseFloat(info.format?.duration || "0") || 0;
    if (!st?.width || !st?.height) {
      return { ok: false, reason: "no valid video stream", durationSec: dur };
    }
    if (dur < Math.max(2.0, expectedDurSec * 0.5)) {
      return {
        ok: false,
        reason: `truncated duration (${dur.toFixed(1)}s vs expected ${expectedDurSec}s)`,
        durationSec: dur,
      };
    }

    // Check black-frame collapse + dimmed-take mean luma across sampled frames
    const { stderr } = await execFileAsync("ffmpeg", [
      "-i",
      mp4Path,
      "-vf",
      "blackdetect=d=1.5:pix_th=0.08,fps=1,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
      "-an",
      "-f",
      "null",
      "-",
    ]).catch((e: { stderr?: string }) => ({ stderr: e?.stderr || "" }));

    let blackTotal = 0;
    for (const m of String(stderr || "").matchAll(/black_duration:([0-9.]+)/g)) {
      blackTotal += parseFloat(m[1]) || 0;
    }
    if (dur > 0 && blackTotal / dur > 0.75) {
      return {
        ok: false,
        reason: `black-frame collapse (${Math.round((blackTotal / dur) * 100)}% black)`,
        durationSec: dur,
      };
    }

    const yvals: number[] = [];
    for (const m of String(stderr || "").matchAll(/YAVG=([0-9.]+)/g)) {
      const v = parseFloat(m[1]);
      if (Number.isFinite(v)) yvals.push(v);
    }
    const meanLuma =
      yvals.length > 0 ? yvals.reduce((a, b) => a + b, 0) / yvals.length : undefined;
    if (meanLuma !== undefined && meanLuma < 20) {
      return {
        ok: false,
        reason: `dimmed take detected (mean luma YAVG=${meanLuma.toFixed(1)} < 20)`,
        durationSec: dur,
        meanLuma,
      };
    }

    return { ok: true, durationSec: dur, meanLuma };
  } catch (e) {
    return {
      ok: false,
      reason: `ffprobe failed: ${e instanceof Error ? e.message : String(e)}`,
      durationSec: 0,
    };
  }
}

async function extractLastFramePng(videoPath: string, outPngPath: string): Promise<string> {
  await execFileAsync("ffmpeg", [
    "-y",
    "-sseof",
    "-0.12",
    "-i",
    videoPath,
    "-frames:v",
    "1",
    "-q:v",
    "2",
    outPngPath,
  ]);
  if (!fs.existsSync(outPngPath) || fs.statSync(outPngPath).size < 2000) {
    throw new Error(`Failed to extract last frame PNG from ${videoPath}`);
  }
  return outPngPath;
}

/**
 * Normalizes an image to Vivix A1's documented exact target frame size
 * (1280x672 landscape or 672x1280 portrait) so Vivix never compresses or crops faces unpredictably.
 */
async function prepareA1FirstFrame(
  srcImagePath: string,
  aspectRatio: "16:9" | "9:16",
  tmpDir: string,
  tag = "root"
): Promise<string> {
  const w = aspectRatio === "9:16" ? 672 : 1280;
  const h = aspectRatio === "9:16" ? 1280 : 672;
  const outPng = path.join(tmpDir, `a1_frame_${tag}_${w}x${h}.png`);
  await execFileAsync("ffmpeg", [
    "-y",
    "-i",
    srcImagePath,
    "-vf",
    `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`,
    "-frames:v",
    "1",
    outPng,
  ]);
  return outPng;
}

async function downloadVideoUrl(url: string, destMp4: string): Promise<void> {
  fs.mkdirSync(path.dirname(destMp4), { recursive: true });
  if (/\.m3u8(\?|$)/i.test(url)) {
    // Vivix A1 sometimes returns HLS playback_url (.m3u8); remux losslessly into MP4
    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      url,
      "-c",
      "copy",
      "-bsf:a",
      "aac_adtstoasc",
      "-movflags",
      "+faststart",
      destMp4,
    ]);
    return;
  }
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) {
    throw new Error(`Failed to download Vivix video (${res.status}): ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destMp4, buf);
}

async function concatMp4Segments(segmentPaths: string[], outMp4: string): Promise<void> {
  if (segmentPaths.length === 1) {
    fs.mkdirSync(path.dirname(outMp4), { recursive: true });
    fs.copyFileSync(segmentPaths[0], outMp4);
    return;
  }
  const tmpList = `${outMp4}.vivix_concat.txt`;
  const lines = segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(tmpList, lines.join("\n") + "\n", "utf-8");
  try {
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      tmpList,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-r",
      "24",
      "-c:a",
      "aac",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      outMp4,
    ]);
  } finally {
    try {
      fs.unlinkSync(tmpList);
    } catch {
      // ignore
    }
  }
}

async function submitAndPollW12Job(opts: {
  baseUrl: string;
  apiKey: string;
  model: VivixModelId;
  peMode: "standard" | "enhanced";
  seed?: number;
  job: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<{ jobId: string; videoUrl: string; durationSec: number }> {
  const payload: Record<string, unknown> = {
    model: opts.model,
    pe_mode: opts.peMode,
    jobs: [opts.job],
  };
  if (typeof opts.seed === "number" && Number.isFinite(opts.seed)) {
    payload.seed = Math.max(0, Math.min(2147483647, Math.floor(opts.seed)));
  }

  const sub = await vivixFetchJson<{
    results?: Array<{ job_id?: string; status?: string }>;
  }>(opts.baseUrl, opts.apiKey, "/v1/videos/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const jobId = sub?.results?.[0]?.job_id;
  if (!jobId) {
    throw new Error(`Vivix W1.2 submission returned no job_id: ${JSON.stringify(sub)}`);
  }

  const deadline = Date.now() + (opts.timeoutMs ?? 600_000);
  while (Date.now() < deadline) {
    await sleep(4000);
    const st = await vivixFetchJson<{
      job_id?: string;
      status?: string;
      video_url?: string;
      duration?: number;
      error?: { code?: string; message?: string } | null;
    }>(opts.baseUrl, opts.apiKey, `/v1/videos/jobs/${encodeURIComponent(jobId)}`, {
      method: "GET",
    });

    if (st?.status === "succeeded" && st.video_url) {
      return {
        jobId,
        videoUrl: st.video_url,
        durationSec: Number(st.duration || opts.job.duration || 8),
      };
    }
    if (st?.status === "failed") {
      throw new VivixApiError(
        `Vivix W1.2 job ${jobId} failed (${st.error?.code || "unknown"}): ${
          st.error?.message || "generation failed"
        }`,
        { code: st.error?.code === "content_rejected" ? 30001 : 50001 }
      );
    }
  }
  throw new Error(`Vivix W1.2 job ${jobId} timed out after polling.`);
}

export async function pollW12JobsBatch(opts: {
  baseUrl: string;
  apiKey: string;
  jobIds: string[];
  timeoutMs?: number;
}): Promise<Map<string, { videoUrl: string; durationSec: number }>> {
  const pending = new Set(opts.jobIds);
  const completed = new Map<string, { videoUrl: string; durationSec: number }>();
  const deadline = Date.now() + (opts.timeoutMs ?? 600_000);

  while (pending.size > 0 && Date.now() < deadline) {
    await sleep(4500);
    const ids = Array.from(pending);
    const data = await vivixFetchJson<{
      items?: Array<{
        job_id?: string;
        status?: string;
        video_url?: string;
        duration?: number;
        error?: { code?: string; message?: string } | null;
      }>;
    }>(opts.baseUrl, opts.apiKey, "/v1/videos/jobs/batch-get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ job_ids: ids }),
    });

    for (const item of data?.items || []) {
      const id = item.job_id || "";
      if (!id || !pending.has(id)) continue;
      if (item.status === "succeeded" && item.video_url) {
        completed.set(id, {
          videoUrl: item.video_url,
          durationSec: Number(item.duration || 8),
        });
        pending.delete(id);
      } else if (item.status === "failed") {
        throw new VivixApiError(
          `Vivix W1.2 batch job ${id} failed (${item.error?.code || "unknown"}): ${
            item.error?.message || "failed"
          }`,
          { code: item.error?.code === "content_rejected" ? 30001 : 50001 }
        );
      }
    }
  }

  if (pending.size > 0) {
    throw new Error(`Vivix W1.2 batch timed out with ${pending.size} job(s) still running.`);
  }
  return completed;
}

/**
 * Generates lip-synced full-body speaking character video using Vivix-A1
 * (POST /v1/videos/generations), supporting multi-segment audio-driven performance
 * AND per-speaker portrait switching (segments[].first_frame_image) directly synced
 * to our locked canon dialogue WAV tracks (uses separate A-credits!).
 */
async function generateVivixA1AvatarVideo(
  cfg: VivixSettings,
  req: VideoGenRequest,
  firstFrameAbs: string,
  audioPaths: string[]
): Promise<MediaGenResult> {
  const apiKey = cfg.apiKey.trim() || process.env.VIVIX_API_KEY?.trim() || "";
  const baseUrl = (cfg.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const aspect = mapAspectRatio(req.aspectRatio);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vivix_a1_"));

  try {
    const normFrame = await prepareA1FirstFrame(firstFrameAbs, aspect, tmpDir, "root");
    const frameUrl = await uploadVivixMedia(normFrame, apiKey, baseUrl, "image");
    const audioSlice = audioPaths.slice(0, 10);
    const audioUrls = await Promise.all(
      audioSlice.map((p) => uploadVivixMedia(p, apiKey, baseUrl, "audio"))
    );

    // Upload optional per-speaker locked portraits for multi-character dialogue scenes!
    const speakerUrls: Array<string | undefined> = [];
    const speakerFrames = req.speakerFrameAbsPaths || [];
    for (let i = 0; i < audioSlice.length; i++) {
      const sp = speakerFrames[i];
      if (sp && fs.existsSync(sp) && sp !== firstFrameAbs) {
        const spNorm = await prepareA1FirstFrame(sp, aspect, tmpDir, `sp${i}`);
        speakerUrls.push(await uploadVivixMedia(spNorm, apiKey, baseUrl, "image"));
      } else {
        speakerUrls.push(undefined);
      }
    }

    const perfPrompt = composeVivixPrompt({
      basePrompt: req.prompt,
      motionControl: req.motionControl,
      cameraMove: req.cameraMove,
      mode: "first_frame",
      isAnamorphic: req.aspectRatio === "2.39:1",
    });

    const body: Record<string, unknown> = {
      model: "vivix-a1",
      first_frame_image: frameUrl,
      resolution: "720p",
      video_ratio: aspect,
    };

    if (audioUrls.length === 1 && !speakerUrls[0]) {
      body.prompt = perfPrompt;
      body.audio = audioUrls[0];
    } else {
      // Multi-segment A1 performance with per-speaker portrait switching & 400ms listening pauses
      const segments: Array<Record<string, unknown>> = [];
      audioUrls.forEach((aUrl, idx) => {
        if (idx > 0) {
          const pauseSeg: Record<string, unknown> = {
            mode: "a2v",
            prompt:
              "The character pauses briefly, listening attentively with subtle breathing and expressive gaze.",
            duration_ms: 400,
          };
          if (speakerUrls[idx]) pauseSeg.first_frame_image = speakerUrls[idx];
          segments.push(pauseSeg);
        }
        const speakSeg: Record<string, unknown> = {
          mode: "a2v",
          prompt: perfPrompt,
          audio_url: aUrl,
        };
        if (speakerUrls[idx]) speakSeg.first_frame_image = speakerUrls[idx];
        segments.push(speakSeg);
      });
      body.segments = segments.slice(0, 20);
    }

    const sub = await vivixFetchJson<{
      video_id?: string;
      error_code?: number;
      message?: string;
    }>(baseUrl, apiKey, "/v1/videos/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if ((sub?.error_code && sub.error_code !== 0) || !sub?.video_id) {
      throw new VivixApiError(
        `Vivix A1 submit business error (${sub?.error_code}): ${sub?.message || "unknown"}`,
        { code: sub?.error_code || 50001 }
      );
    }

    const videoId = sub.video_id;
    const deadline = Date.now() + 600_000;
    while (Date.now() < deadline) {
      await sleep(4500);
      const st = await vivixFetchJson<{
        items?: Array<{
          video_id?: string;
          status?: string;
          playback_url?: string;
          watch_error?: string;
          video_duration_ms?: number;
        }>;
      }>(baseUrl, apiKey, `/v1/videos/generations/${encodeURIComponent(videoId)}`, {
        method: "GET",
      });
      const item = st?.items?.[0];
      if (!item) continue;
      if (item.status === "succeeded" && item.playback_url) {
        await downloadVideoUrl(item.playback_url, req.outputAbsPath);
        return {
          absPath: req.outputAbsPath,
          providerUsed: "vivix_a1:vivix-a1",
          durationSec: item.video_duration_ms
            ? Number((item.video_duration_ms / 1000).toFixed(2))
            : req.durationSec,
        };
      }
      if (item.status === "failed" || item.status === "timeout") {
        throw new VivixApiError(
          `Vivix A1 task ${videoId} ${item.status}: ${item.watch_error || "unknown error"}`,
          { code: 50001 }
        );
      }
    }
    throw new Error(`Vivix A1 task ${videoId} timed out.`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Smart Vivix W1.2 + A1 Cinema Video Generator.
 * Supports:
 *   - Vivix-A1 multi-speaker audio-driven lip-sync (A-credits)
 *   - Vivix-W1.2 seamless loops (first_frame_image === last_frame_image, $0 ref fee)
 *   - Vivix-W1.2 first + last keyframe interpolation ($0 ref fee)
 *   - Vivix-W1.2 continuous last-frame chaining across >15s segments
 *   - Vivix-W1.2 multimodal references (ref_images + ref_audios + ref_videos w/ auto-trim)
 *   - Automated ffprobe + blackdetect QA verification with 1 seed-shifted auto-retry
 */
export async function vivixGenerateVideo(
  settings: StudioSettings,
  req: VideoGenRequest,
  opts: { forceA1?: boolean } = {}
): Promise<MediaGenResult> {
  const cfg: VivixSettings = {
    apiKey: settings.vivix?.apiKey || process.env.VIVIX_API_KEY || "",
    baseUrl: settings.vivix?.baseUrl || DEFAULT_BASE_URL,
    videoModel: settings.vivix?.videoModel || "vivix-w1.2",
    resolution: settings.vivix?.resolution || "1080p",
    peMode: settings.vivix?.peMode || "enhanced",
    conditioningMode: settings.vivix?.conditioningMode || "auto",
    chainLastFrame: settings.vivix?.chainLastFrame ?? true,
    useA1ForDialogue: settings.vivix?.useA1ForDialogue ?? true,
    useRefAudioPacing: settings.vivix?.useRefAudioPacing ?? false,
    qaAutoRetry: settings.vivix?.qaAutoRetry ?? true,
    audioBlendMode: settings.vivix?.audioBlendMode || "replace_with_canon",
    fallbackToLocalLtx: settings.vivix?.fallbackToLocalLtx ?? true,
    maxCreditsPerRun: settings.vivix?.maxCreditsPerRun ?? 5000,
  };

  const apiKey = cfg.apiKey.trim();
  if (!apiKey) {
    throw new Error(
      "Vivix API key is not configured. Add VIVIX_API_KEY in .env or MCP & Models -> Vivix W1.2 + A1 Cinema API."
    );
  }
  const baseUrl = cfg.baseUrl.replace(/\/+$/, "");

  const rasterRe = /\.(jpe?g|png|webp|heic)$/i;
  const keyframes = (req.keyframeImageAbsPaths || []).filter(
    (p) => p && fs.existsSync(p) && rasterRe.test(p)
  );
  const storyboardImg =
    req.storyboardImageAbsPath &&
    fs.existsSync(req.storyboardImageAbsPath) &&
    rasterRe.test(req.storyboardImageAbsPath)
      ? req.storyboardImageAbsPath
      : undefined;
  const refImages = (req.referenceImageAbsPaths || []).filter(
    (p) => p && fs.existsSync(p) && rasterRe.test(p)
  );
  const refAudiosRaw = (req.referenceAudioAbsPaths || []).filter(
    (p) => p && fs.existsSync(p)
  );
  const refVideosRaw = (req.referenceVideoAbsPaths || []).filter(
    (p) => p && fs.existsSync(p)
  );
  const audioPaths = (req.dialogueAudioAbsPaths || []).filter(
    (p) => p && fs.existsSync(p)
  );
  const primarySeedFrame = keyframes[0] || storyboardImg || refImages[0];

  const director = req.directorReferences;
  const directorPrompt = director === undefined ? undefined : composeDirectorPrompt(req.prompt, director);
  if (director) {
    // Filtering missing references or using a fallback mode would change the approved take.
    const images = director.portraitCount + 1;
    const videos = director.motion ? 1 : 0;
    if (
      opts.forceA1 || req.loopMode || cfg.conditioningMode !== "multimodal_refs" ||
      keyframes.length || refAudiosRaw.length || audioPaths.length ||
      req.referenceImageAbsPaths?.length !== images || refImages.length !== images ||
      (req.referenceVideoAbsPaths?.length ?? 0) !== videos || refVideosRaw.length !== videos ||
      (req.storyboardImageAbsPath !== undefined && req.storyboardImageAbsPath !== refImages.at(-1)) ||
      [...refImages, ...refVideosRaw].some((file) => {
        const stat = fs.lstatSync(file);
        return !stat.isFile() || !stat.size;
      })
    ) {
      throw new Error("The selected Director references are incomplete or inconsistent.");
    }
  }

  // Flow 1: Vivix-A1 Lip-Synced Character Performance (separate A-credit ledger!)
  const wantsA1 =
    opts.forceA1 ||
    cfg.conditioningMode === "avatar_a1" ||
    (cfg.conditioningMode === "auto" &&
      cfg.useA1ForDialogue &&
      req.motionControl?.lipSyncMode === "dialogue" &&
      audioPaths.length > 0);

  if (wantsA1 && primarySeedFrame && audioPaths.length > 0) {
    return generateVivixA1AvatarVideo(cfg, req, primarySeedFrame, audioPaths);
  }

  // Flow 2: Vivix-W1.2 Multi-Beat Cinematic Generation (5..15s per clip; 6..8s for dense combat)
  const heavyAction = isHeavyActionShot(req.prompt, req.motionControl);
  const segments = planVivixSegments(req.durationSec, { heavyAction });
  const aspect = mapAspectRatio(req.aspectRatio);
  const seedBase =
    req.motionControl?.seedLock && typeof req.shotIndex === "number"
      ? 100_000 + req.shotIndex * 97
      : undefined;

  let mode: VivixConditioningMode = req.loopMode ? "seamless_loop" : cfg.conditioningMode;
  if (mode === "auto" || mode === "avatar_a1") {
    if (refVideosRaw.length > 0 || (cfg.useRefAudioPacing && refAudiosRaw.length > 0)) {
      mode = "multimodal_refs";
    } else if (keyframes.length >= 2) {
      mode = "first_last_frame"; // $0 ref fee + smooth KF[i] -> KF[i+1] interpolation
    } else if (primarySeedFrame) {
      mode = "first_frame"; // $0 ref fee + exact frame anchor (+ optional last-frame chaining!)
    } else if (refImages.length > 0) {
      mode = "multimodal_refs"; // Up to 5 char/location plates -> direct consistency
    } else {
      mode = "first_frame";
    }
  }

  const runSingleW12SegmentWithQa = async (
    jobPayload: Record<string, unknown>,
    expectedDur: number,
    seedVal: number | undefined,
    outFile: string
  ): Promise<void> => {
    const maxAttempts = cfg.qaAutoRetry ? 2 : 1;
    let lastReason = "";
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const attemptSeed =
        seedVal !== undefined ? seedVal + attempt * 777 : attempt > 0 ? 777_777 : undefined;
      const res = await submitAndPollW12Job({
        baseUrl,
        apiKey,
        model: cfg.videoModel,
        peMode: cfg.peMode,
        seed: attemptSeed,
        job: jobPayload,
      });
      await downloadVideoUrl(res.videoUrl, outFile);
      const qa = await verifyVivixClipQuality(outFile, expectedDur);
      if (qa.ok) return;
      lastReason = qa.reason || "QA failed";
    }
    if (!fs.existsSync(outFile)) {
      throw new Error(`Vivix W1.2 QA failed after retries: ${lastReason}`);
    }
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vivix_w12_"));
  try {
    const segMp4Paths: string[] = [];

    // CASE 0: Seamless Infinite Loop (first_frame_image === last_frame_image, $0 ref fee!)
    if (mode === "seamless_loop" && primarySeedFrame) {
      const loopUrl = await uploadVivixMedia(primarySeedFrame, apiKey, baseUrl, "image");
      const dur = segments[0];
      const jobPayload: Record<string, unknown> = {
        prompt: composeVivixPrompt({
          basePrompt: req.prompt,
          motionControl: req.motionControl,
          cameraMove: req.cameraMove,
          mode: "seamless_loop",
          isAnamorphic: req.aspectRatio === "2.39:1",
        }),
        duration: dur,
        aspect_ratio: aspect,
        resolution: cfg.resolution,
        output_format: "mp4",
        first_frame_image: loopUrl,
        last_frame_image: loopUrl,
      };
      const segOut = path.join(tmpDir, "seg_loop.mp4");
      await runSingleW12SegmentWithQa(jobPayload, dur, seedBase, segOut);
      segMp4Paths.push(segOut);
      await concatMp4Segments(segMp4Paths, req.outputAbsPath);
      return {
        absPath: req.outputAbsPath,
        providerUsed: `vivix_w1:${cfg.videoModel}:${cfg.resolution}:seamless_loop`,
        durationSec: dur,
      };
    }

    // CASE A: Sequential Last-Frame Chaining for >15s unbroken continuous shots
    const shouldChainSequentially =
      segments.length > 1 &&
      cfg.chainLastFrame &&
      mode !== "multimodal_refs" &&
      keyframes.length < segments.length + 1;

    if (shouldChainSequentially) {
      let currentStartFrameAbs = primarySeedFrame;
      for (let i = 0; i < segments.length; i++) {
        const dur = segments[i];
        const isLastSeg = i === segments.length - 1;
        const endKfAbs =
          isLastSeg && keyframes.length >= 2 ? keyframes[keyframes.length - 1] : undefined;

        const firstUrl = currentStartFrameAbs
          ? await uploadVivixMedia(currentStartFrameAbs, apiKey, baseUrl, "image")
          : undefined;
        const lastUrl = endKfAbs
          ? await uploadVivixMedia(endKfAbs, apiKey, baseUrl, "image")
          : undefined;

        const segMode: VivixCostEstimate["mode"] =
          firstUrl && lastUrl
            ? "first_last_frame"
            : firstUrl
            ? "first_frame"
            : "text_only";

        const beatPrompt =
          (req.keyframePrompts && req.keyframePrompts[i]) || req.prompt;
        const prompt = composeVivixPrompt({
          basePrompt: beatPrompt,
          motionControl: req.motionControl,
          cameraMove: req.cameraMove,
          mode: segMode,
          segmentIndex: i,
          segmentCount: segments.length,
          isAnamorphic: req.aspectRatio === "2.39:1",
        });

        const jobPayload: Record<string, unknown> = {
          prompt,
          duration: dur,
          aspect_ratio: aspect,
          resolution: cfg.resolution,
          output_format: "mp4",
        };
        if (firstUrl) jobPayload.first_frame_image = firstUrl;
        if (lastUrl) jobPayload.last_frame_image = lastUrl;

        const segOut = path.join(tmpDir, `seg_${String(i).padStart(2, "0")}.mp4`);
        await runSingleW12SegmentWithQa(
          jobPayload,
          dur,
          seedBase !== undefined ? seedBase + i : undefined,
          segOut
        );
        segMp4Paths.push(segOut);

        if (!isLastSeg) {
          const nextStartPng = path.join(tmpDir, `chain_end_${i}.png`);
          currentStartFrameAbs = await extractLastFramePng(segOut, nextStartPng);
        }
      }
    } else {
      // CASE B: Parallel submission + single-call batch-get polling!
      // Prepare motion first. A failed guide must not leak portraits to an upload or
      // silently turn an approved video-guided shot into a billable still-only job.
      const trimmedVideos =
        mode === "multimodal_refs" && refVideosRaw.length > 0
          ? await prepareTrimmedMediaRefs(refVideosRaw, "video", tmpDir, director?.motion)
          : [];
      if (director?.motion && trimmedVideos.length !== 1) {
        throw new Error("The selected Director motion guide is unavailable.");
      }
      const uploadedRefUrls =
        mode === "multimodal_refs"
          ? await Promise.all(
              refImages.slice(0, 5).map((p) => uploadVivixMedia(p, apiKey, baseUrl, "image"))
            )
          : [];

      // Optional audio-pacing & video-motion references (auto-trimmed to <=14.5s each / <=20s total)
      const audioCandidates =
        mode === "multimodal_refs"
          ? refAudiosRaw.length > 0
            ? refAudiosRaw
            : cfg.useRefAudioPacing
            ? audioPaths
            : []
          : [];
      const trimmedAudios =
        audioCandidates.length > 0
          ? await prepareTrimmedMediaRefs(audioCandidates, "audio", tmpDir)
          : [];
      const uploadedRefAudioUrls = await Promise.all(
        trimmedAudios.map((p) => uploadVivixMedia(p, apiKey, baseUrl, "audio"))
      );

      const uploadedRefVideoUrls = await Promise.all(
        trimmedVideos.map((p) => uploadVivixMedia(p, apiKey, baseUrl, "video"))
      );

      const uploadedKfUrls =
        mode !== "multimodal_refs" && keyframes.length > 0
          ? await Promise.all(keyframes.map((p) => uploadVivixMedia(p, apiKey, baseUrl, "image")))
          : primarySeedFrame && mode !== "multimodal_refs"
          ? [await uploadVivixMedia(primarySeedFrame, apiKey, baseUrl, "image")]
          : [];

      const submittedIds: string[] = [];
      const submittedPayloads: Array<{ job: Record<string, unknown>; dur: number; seed?: number }> = [];

      for (let i = 0; i < segments.length; i++) {
        const dur = segments[i];
        const beatPrompt =
          (req.keyframePrompts && req.keyframePrompts[i]) || req.prompt;
        const jobPayload: Record<string, unknown> = {
          duration: dur,
          aspect_ratio: aspect,
          resolution: cfg.resolution,
          output_format: "mp4",
        };

        let segMode: VivixCostEstimate["mode"] = "text_only";
        if (
          mode === "multimodal_refs" &&
          (uploadedRefUrls.length > 0 ||
            uploadedRefAudioUrls.length > 0 ||
            uploadedRefVideoUrls.length > 0)
        ) {
          segMode = "multimodal_refs";
          if (uploadedRefUrls.length > 0) {
            jobPayload.ref_images = uploadedRefUrls.map((url) => ({ url }));
          }
          if (uploadedRefAudioUrls.length > 0) {
            jobPayload.ref_audios = uploadedRefAudioUrls.map((url) => ({ url }));
          }
          if (uploadedRefVideoUrls.length > 0) {
            jobPayload.ref_videos = uploadedRefVideoUrls.map((url) => ({ url }));
          }
        } else if (mode === "first_last_frame" && uploadedKfUrls.length >= 2) {
          segMode = "first_last_frame";
          const startIdx = Math.min(i, uploadedKfUrls.length - 2);
          const endIdx = Math.min(startIdx + 1, uploadedKfUrls.length - 1);
          jobPayload.first_frame_image = uploadedKfUrls[startIdx];
          jobPayload.last_frame_image = uploadedKfUrls[endIdx];
        } else if (uploadedKfUrls.length > 0) {
          segMode = "first_frame";
          jobPayload.first_frame_image =
            uploadedKfUrls[Math.min(i, uploadedKfUrls.length - 1)];
        }

        jobPayload.prompt = directorPrompt ?? composeVivixPrompt({
          basePrompt: beatPrompt,
          motionControl: req.motionControl,
          cameraMove: req.cameraMove,
          mode: segMode,
          refImageCount: uploadedRefUrls.length,
          refAudioCount: uploadedRefAudioUrls.length,
          refVideoCount: uploadedRefVideoUrls.length,
          segmentIndex: i,
          segmentCount: segments.length,
          isAnamorphic: req.aspectRatio === "2.39:1",
        });

        const segSeed = seedBase !== undefined ? seedBase + i : undefined;
        const payload: Record<string, unknown> = {
          model: cfg.videoModel,
          pe_mode: cfg.peMode,
          jobs: [jobPayload],
        };
        if (segSeed !== undefined) payload.seed = segSeed;

        const sub = await vivixFetchJson<{
          results?: Array<{ job_id?: string }>;
        }>(baseUrl, apiKey, "/v1/videos/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const jid = sub?.results?.[0]?.job_id;
        if (!jid) {
          throw new Error(`Vivix W1.2 segment ${i} returned no job_id.`);
        }
        submittedIds.push(jid);
        submittedPayloads.push({ job: jobPayload, dur, seed: segSeed });
      }

      const results = await pollW12JobsBatch({
        baseUrl,
        apiKey,
        jobIds: submittedIds,
      });

      for (let i = 0; i < submittedIds.length; i++) {
        const res = results.get(submittedIds[i]);
        if (!res?.videoUrl) {
          throw new Error(`Vivix W1.2 batch missing videoUrl for ${submittedIds[i]}`);
        }
        const segOut = path.join(tmpDir, `seg_${String(i).padStart(2, "0")}.mp4`);
        await downloadVideoUrl(res.videoUrl, segOut);
        const qa = await verifyVivixClipQuality(segOut, submittedPayloads[i].dur);
        if (!qa.ok && cfg.qaAutoRetry) {
          await runSingleW12SegmentWithQa(
            submittedPayloads[i].job,
            submittedPayloads[i].dur,
            (submittedPayloads[i].seed ?? 1000) + 777,
            segOut
          );
        }
        segMp4Paths.push(segOut);
      }
    }

    await concatMp4Segments(segMp4Paths, req.outputAbsPath);
    return {
      absPath: req.outputAbsPath,
      providerUsed: `vivix_w1:${cfg.videoModel}:${cfg.resolution}:${mode}`,
      durationSec: segments.reduce((a, b) => a + b, 0),
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
