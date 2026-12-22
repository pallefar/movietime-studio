import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { GoogleGenAI } from "@google/genai";
import { DATA_ROOT } from "@/lib/paths";
import type { StudioSettings } from "@/lib/types";
import {
  compileCinemaPayload,
  type ActiveLoraPayloadItem,
  type ExternalModelSpec,
  type ExternalProviderId,
} from "@/lib/external-models";

const execFileAsync = promisify(execFile);
const WORKSPACE_ROOT = path.resolve(DATA_ROOT, "..");

export interface ProviderReadinessItem {
  configured: boolean;
  source: string;
}

export async function resolveProviderReadiness(
  settings: StudioSettings
): Promise<Record<ExternalProviderId, ProviderReadinessItem>> {
  const ext = settings.externalApis;
  const has = (val?: string, env?: string) => Boolean((val || env || "").trim());

  let companionHealthy = false;
  try {
    const res = await fetch("http://127.0.0.1:8789/health", {
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) companionHealthy = true;
  } catch {
    companionHealthy = false;
  }

  const edgeBin = path.join(
    WORKSPACE_ROOT,
    "companion-gpu-worker",
    ".venv",
    process.platform === "win32" ? "Scripts" : "bin",
    process.platform === "win32" ? "edge-tts.exe" : "edge-tts"
  );

  const cloudTokenPath = path.join(WORKSPACE_ROOT, "companion-gpu-worker", "companion_secrets.json");
  let hasRtxToken = Boolean((process.env.WORKER_API_TOKEN || "").trim());
  if (!hasRtxToken && fs.existsSync(cloudTokenPath)) {
    try {
      const s = JSON.parse(fs.readFileSync(cloudTokenPath, "utf-8")) as { worker_token?: string };
      hasRtxToken = Boolean(s.worker_token?.trim());
    } catch {
      hasRtxToken = false;
    }
  }

  return {
    fal: { configured: has(ext?.falApiKey, process.env.FAL_KEY), source: "FAL_KEY / Settings" },
    replicate: { configured: has(ext?.replicateApiToken, process.env.REPLICATE_API_TOKEN), source: "REPLICATE_API_TOKEN / Settings" },
    gemini: { configured: has(settings.gemini?.apiKey, process.env.GEMINI_API_KEY), source: "GEMINI_API_KEY / Settings" },
    openai: { configured: has(ext?.openaiApiKey, process.env.OPENAI_API_KEY), source: "OPENAI_API_KEY / Settings" },
    runway: { configured: has(ext?.runwayApiKey, process.env.RUNWAYML_API_SECRET), source: "RUNWAYML_API_SECRET / Settings" },
    kling: { configured: has(ext?.klingAccessKey, process.env.KLING_ACCESS_KEY) && has(ext?.klingSecretKey, process.env.KLING_SECRET_KEY), source: "KLING_ACCESS_KEY / Settings" },
    luma: { configured: has(ext?.lumaApiKey, process.env.LUMAAI_API_KEY), source: "LUMAAI_API_KEY / Settings" },
    higgsfield: { configured: has(ext?.higgsfieldApiKey, process.env.HIGGSFIELD_API_KEY), source: "HIGGSFIELD_API_KEY / Settings" },
    minimax: { configured: has(settings.minimax?.apiKey, process.env.MINIMAX_API_KEY), source: "MINIMAX_API_KEY / Settings" },
    elevenlabs: { configured: has(ext?.elevenlabsApiKey, process.env.ELEVENLABS_API_KEY), source: "ELEVENLABS_API_KEY / Settings" },
    suno: { configured: has(ext?.sunoApiKey, process.env.SUNO_API_KEY), source: "SUNO_API_KEY / Settings" },
    local_mlx: { configured: companionHealthy, source: companionHealthy ? "Companion :8789 Ready" : "Companion :8789 Offline" },
    local_rtx: { configured: hasRtxToken, source: hasRtxToken ? "Cloud Studio Dispatch" : "Worker Token Missing" },
    local_edge_tts: { configured: fs.existsSync(edgeBin), source: fs.existsSync(edgeBin) ? "Companion edge-tts Ready" : "macOS say fallback" },
  };
}

function safeDataPath(relPath: string): string | null {
  const clean = relPath.replace(/^\/api\/media\//, "").replace(/^\/+/, "");
  const rootAbs = path.resolve(DATA_ROOT);
  const abs = path.resolve(rootAbs, clean);
  if (!abs.startsWith(rootAbs + path.sep) || !fs.existsSync(abs)) return null;
  return abs;
}

export function mediaPathToDataUri(relOrUrl: string): string {
  if (!relOrUrl) return "";
  if (/^(https?:|data:)/i.test(relOrUrl)) return relOrUrl;
  const abs = safeDataPath(relOrUrl);
  if (!abs) return relOrUrl;
  const ext = path.extname(abs).toLowerCase();
  const mime =
    ext === ".png"
      ? "image/png"
      : ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : ext === ".webp"
          ? "image/webp"
          : ext === ".wav"
            ? "audio/wav"
            : ext === ".mp3"
              ? "audio/mpeg"
              : ext === ".mp4"
                ? "video/mp4"
                : "application/octet-stream";
  const b64 = fs.readFileSync(abs).toString("base64");
  return `data:${mime};base64,${b64}`;
}

function resolvePayloadMediaUrls(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "string" && (k.includes("url") || k.includes("frame") || k === "promptImage" || k === "input_reference")) {
      out[k] = mediaPathToDataUri(v);
    } else if (Array.isArray(v) && k.includes("image")) {
      out[k] = v.map((item) => (typeof item === "string" ? mediaPathToDataUri(item) : item));
    } else {
      out[k] = v;
    }
  }
  return out;
}

function findMediaUrlInJson(obj: unknown): string | null {
  if (!obj) return null;
  if (typeof obj === "string" && /^https?:\/\//i.test(obj)) return obj;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const hit = findMediaUrlInJson(item);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof obj === "object") {
    const rec = obj as Record<string, unknown>;
    for (const key of ["video", "audio", "audio_file", "image", "url", "output", "outputs", "images"]) {
      if (key in rec) {
        const hit = findMediaUrlInJson(rec[key]);
        if (hit) return hit;
      }
    }
    for (const val of Object.values(rec)) {
      const hit = findMediaUrlInJson(val);
      if (hit) return hit;
    }
  }
  return null;
}

async function downloadToFile(url: string, destAbs: string, headers?: Record<string, string>) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) {
    throw new Error(`Failed downloading output media (${res.status} ${res.statusText})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(destAbs), { recursive: true });
  fs.writeFileSync(destAbs, buf);
  return buf.length;
}

function defaultExtForModality(modality: ExternalModelSpec["modality"]): string {
  if (modality === "image") return ".png";
  if (modality === "music" || modality === "voice") return ".mp3";
  return ".mp4";
}

function signHs256Jwt(accessKey: string, secretKey: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({ iss: accessKey, exp: now + 1800, nbf: now - 5 })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secretKey)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${sig}`;
}

export interface RunCinemaGenerationResult {
  id: string;
  modelId: string;
  modelName: string;
  modality: ExternalModelSpec["modality"];
  providerUsed: string;
  relPath?: string;
  remoteJobId?: string;
  compiledPrompt: string;
  endpointUrl: string;
  status: "completed" | "queued";
  sizeBytes?: number;
  createdAt: string;
}

export async function runExternalCinemaGeneration(opts: {
  projectId: string;
  modelId: string;
  basePrompt: string;
  cameraBodyId?: string;
  lensId?: string;
  focalMm?: string;
  apertureId?: string;
  colorGradeId?: string;
  cameraMoveId?: string;
  params?: Record<string, unknown>;
  activeLoras?: ActiveLoraPayloadItem[];
  settings: StudioSettings;
}): Promise<RunCinemaGenerationResult> {
  const { projectId, settings } = opts;
  const compiled = compileCinemaPayload(opts);
  const { model, compiledPrompt, endpointUrl } = compiled;
  const ext = settings.externalApis;
  const outDir = path.join(DATA_ROOT, "projects", projectId, "cinema_studio");
  fs.mkdirSync(outDir, { recursive: true });

  const id = `cs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const fileExt = defaultExtForModality(model.modality);
  const outName = `${id}_${model.id}${fileExt}`;
  const outAbs = path.join(outDir, outName);
  const outRel = path.posix.join("projects", projectId, "cinema_studio", outName);

  const falKey = (ext?.falApiKey || process.env.FAL_KEY || "").trim();
  const repToken = (ext?.replicateApiToken || process.env.REPLICATE_API_TOKEN || "").trim();
  const openaiKey = (ext?.openaiApiKey || process.env.OPENAI_API_KEY || "").trim();
  const geminiKey = (settings.gemini?.apiKey || process.env.GEMINI_API_KEY || "").trim();
  const elevenKey = (ext?.elevenlabsApiKey || process.env.ELEVENLABS_API_KEY || "").trim();
  const runwayKey = (ext?.runwayApiKey || process.env.RUNWAYML_API_SECRET || "").trim();
  const lumaKey = (ext?.lumaApiKey || process.env.LUMAAI_API_KEY || "").trim();
  const hfKey = (ext?.higgsfieldApiKey || process.env.HIGGSFIELD_API_KEY || "").trim();
  const hfSecret = (ext?.higgsfieldApiSecret || process.env.HIGGSFIELD_API_SECRET || "").trim();
  const klingAk = (ext?.klingAccessKey || process.env.KLING_ACCESS_KEY || "").trim();
  const klingSk = (ext?.klingSecretKey || process.env.KLING_SECRET_KEY || "").trim();
  const sunoKey = (ext?.sunoApiKey || process.env.SUNO_API_KEY || "").trim();
  const sunoBase = (ext?.sunoBaseUrl || process.env.SUNO_BASE_URL || "https://api.sunoapi.org").replace(/\/+$/, "");

  const payload = resolvePayloadMediaUrls(compiled.requestBody);

  // Determine provider: prefer primary if key configured, else fallbackProvider if key configured
  let providerToUse: ExternalProviderId = model.provider;
  const readiness = await resolveProviderReadiness(settings);
  if (!readiness[providerToUse]?.configured && model.fallbackProvider && readiness[model.fallbackProvider]?.configured) {
    providerToUse = model.fallbackProvider;
  }

  // 1. Local Zero-Cost Neural Edge-TTS + 48kHz FFmpeg Cinema DSP
  if (providerToUse === "local_edge_tts") {
    const voice = String(payload.voice || "en-GB-ThomasNeural");
    const roleDsp = String(payload.role_dsp || "narrator");
    const rate = String(payload.rate || "+0%");
    const ttsText = compiledPrompt
      .replace(/\bTúrin\b/g, "Toorin")
      .replace(/\bHúrin\b/g, "Hoorin")
      .replace(/\bGlaurung\b/g, "Glowrung");

    const edgeBin = path.join(
      WORKSPACE_ROOT,
      "companion-gpu-worker",
      ".venv",
      process.platform === "win32" ? "Scripts" : "bin",
      process.platform === "win32" ? "edge-tts.exe" : "edge-tts"
    );
    const tmpRaw = path.join(outDir, `_raw_${id}.${fs.existsSync(edgeBin) ? "mp3" : "aiff"}`);
    if (fs.existsSync(edgeBin)) {
      await execFileAsync(edgeBin, ["--voice", voice, `--rate=${rate}`, "--text", ttsText, "--write-media", tmpRaw], { timeout: 30_000 });
    } else if (process.platform === "darwin") {
      await execFileAsync("say", ["-v", "Daniel", "-o", tmpRaw, ttsText], { timeout: 30_000 });
    } else {
      throw new Error("Neither companion edge-tts nor macOS say is available.");
    }

    let dsp = "loudnorm=I=-15:TP=-1.5:LRA=11";
    if (roleDsp === "dragon") {
      dsp = "aresample=48000,asetrate=48000*0.80,aresample=48000,atempo=1.25,lowshelf=g=7:f=110,highshelf=g=-2:f=4500,aecho=0.85:0.88:55|105:0.38|0.22,loudnorm=I=-14:TP=-1.5:LRA=11";
    } else if (roleDsp === "hero") {
      dsp = "equalizer=f=2400:t=q:w=1.3:g=2.5,aecho=0.9:0.9:26:0.16,loudnorm=I=-14.5:TP=-1.5:LRA=11";
    } else if (roleDsp === "elf") {
      dsp = "highpass=f=200,lowpass=f=5200,aecho=0.82:0.86:85|170:0.40|0.24,loudnorm=I=-15.5:TP=-1.5:LRA=11";
    } else if (roleDsp === "narrator") {
      dsp = "equalizer=f=130:t=q:w=1.2:g=2.5,loudnorm=I=-14.5:TP=-1.5:LRA=11";
    }
    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", tmpRaw, "-af", dsp, "-ar", "48000", "-ac", "2", "-b:a", "192k", outAbs],
      { timeout: 30_000 }
    );
    fs.rmSync(tmpRaw, { force: true });
    return {
      id,
      modelId: model.id,
      modelName: model.name,
      modality: model.modality,
      providerUsed: "local_edge_tts",
      relPath: outRel,
      compiledPrompt,
      endpointUrl,
      status: "completed",
      sizeBytes: fs.statSync(outAbs).size,
      createdAt: new Date().toISOString(),
    };
  }

  // 2. Local Apple Silicon MLX Companion (:8789)
  if (providerToUse === "local_mlx") {
    if (model.modality === "image") {
      const res = await fetch("http://127.0.0.1:8789/render/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: compiledPrompt,
          width: Number(payload.width || 896),
          height: Number(payload.height || 512),
          steps: Number(payload.steps || 8),
          seed: payload.seed !== undefined ? Number(payload.seed) : undefined,
          loras: (opts.activeLoras || []).map((l) => ({
            path: l.localPath || l.remoteUrl || l.filename || l.name,
            scale: l.weight,
            name: l.name,
          })),
          jobLabel: `Cinema Studio · Z-Image`,
          model: "Tongyi-MAI/Z-Image-Turbo",
        }),
        signal: AbortSignal.timeout(300_000),
      });
      if (!res.ok) throw new Error(`Companion image render failed (${res.status}): ${await res.text()}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1000) throw new Error("Companion returned an empty image.");
      fs.writeFileSync(outAbs, buf);
    } else {
      const rawImg = String(opts.params?.image_url || "");
      const imgAbs = rawImg ? safeDataPath(rawImg) : null;
      const keyframeBase64 = imgAbs ? fs.readFileSync(imgAbs).toString("base64") : undefined;
      const ctrlRaw = String(opts.params?.controlVideoPath || "");
      const ctrlAbs = ctrlRaw ? safeDataPath(ctrlRaw) || undefined : undefined;
      const res = await fetch("http://127.0.0.1:8789/render/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: compiledPrompt,
          keyframeBase64,
          mode: keyframeBase64 ? "i2v" : "t2v",
          durationSec: Number(payload.durationSec || 4.0),
          width: Number(payload.width || 896),
          height: Number(payload.height || 512),
          fps: 24,
          steps: Number(payload.steps || 20),
          seed: payload.seed !== undefined ? Number(payload.seed) : undefined,
          controlVideoPath: ctrlAbs || null,
          controlStrength: Number(payload.controlStrength || 0),
          jobLabel: `Cinema Studio · LTX-2.3 MLX`,
          model: "dgrauet/ltx-2.3-mlx-q4",
        }),
        signal: AbortSignal.timeout(900_000),
      });
      if (!res.ok) throw new Error(`Companion video render failed (${res.status}): ${await res.text()}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 10_000) throw new Error("Companion returned an empty video.");
      fs.writeFileSync(outAbs, buf);
    }
    return {
      id,
      modelId: model.id,
      modelName: model.name,
      modality: model.modality,
      providerUsed: "local_mlx",
      relPath: outRel,
      compiledPrompt,
      endpointUrl,
      status: "completed",
      sizeBytes: fs.statSync(outAbs).size,
      createdAt: new Date().toISOString(),
    };
  }

  // 3. Windows RTX 3090 Cloud Queue
  if (providerToUse === "local_rtx") {
    const cloudTokenPath = path.join(WORKSPACE_ROOT, "companion-gpu-worker", "companion_secrets.json");
    let token = (process.env.WORKER_API_TOKEN || "").trim();
    if (!token && fs.existsSync(cloudTokenPath)) {
      const s = JSON.parse(fs.readFileSync(cloudTokenPath, "utf-8")) as { worker_token?: string };
      token = (s.worker_token || "").trim();
    }
    if (!token) throw new Error("Missing WORKER_API_TOKEN / companion_secrets.json for Windows RTX 3090 dispatch.");
    const cloudUrl = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");
    const res = await fetch(`${cloudUrl}/api/jobs`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        episodeId: "cinema-studio",
        jobType: "ab_video_combo",
        targetBackend: "nvidia_cuda",
        priority: 45,
        label: `Cinema Studio · RTX 3090 · ${String(payload.model || "LTX-Video")}`,
        prompt: compiledPrompt,
        params: payload,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`Cloud dispatch failed (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { id?: string };
    return {
      id,
      modelId: model.id,
      modelName: model.name,
      modality: model.modality,
      providerUsed: "local_rtx",
      remoteJobId: data.id,
      compiledPrompt,
      endpointUrl,
      status: "queued",
      createdAt: new Date().toISOString(),
    };
  }

  // 4. fal.ai Unified Queue API (Veo 3.1, Kling, Seedance, FLUX Kontext, Imagen 4, Ideogram, Recraft, Lyria, MiniMax, Sync)
  if (providerToUse === "fal") {
    if (!falKey) {
      throw new Error(`Add your fal.ai API key (FAL_KEY) in Settings -> Models to run ${model.name}.`);
    }
    const falEndpoint = model.endpointId.startsWith("http")
      ? model.endpointId
      : `https://queue.fal.run/${model.endpointId}`;
    const subRes = await fetch(falEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Key ${falKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45_000),
    });
    const subJson = (await subRes.json()) as {
      status_url?: string;
      response_url?: string;
      detail?: unknown;
    };
    if (!subRes.ok || !subJson.status_url || !subJson.response_url) {
      throw new Error(`fal.ai queue error (${subRes.status}): ${JSON.stringify(subJson.detail || subJson)}`);
    }
    const startedAt = Date.now();
    while (Date.now() - startedAt < 240_000) {
      await new Promise((r) => setTimeout(r, 2500));
      const stRes = await fetch(subJson.status_url, {
        headers: { Authorization: `Key ${falKey}` },
      });
      const stJson = (await stRes.json()) as { status?: string; error?: string };
      if (stJson.status === "COMPLETED") break;
      if (stJson.status === "FAILED") {
        throw new Error(`fal.ai job failed: ${stJson.error || "Unknown error"}`);
      }
    }
    const outRes = await fetch(subJson.response_url, {
      headers: { Authorization: `Key ${falKey}` },
    });
    const outJson = await outRes.json();
    const mediaUrl = findMediaUrlInJson(outJson);
    if (!mediaUrl) {
      throw new Error(`fal.ai completed without a media URL: ${JSON.stringify(outJson).slice(0, 300)}`);
    }
    const sizeBytes = await downloadToFile(mediaUrl, outAbs);
    return {
      id,
      modelId: model.id,
      modelName: model.name,
      modality: model.modality,
      providerUsed: "fal",
      relPath: outRel,
      compiledPrompt,
      endpointUrl: falEndpoint,
      status: "completed",
      sizeBytes,
      createdAt: new Date().toISOString(),
    };
  }

  // 5. Replicate Predictions API
  if (providerToUse === "replicate") {
    if (!repToken) throw new Error(`Add your Replicate API Token in Settings -> Models to run ${model.name}.`);
    const slug = String(payload.model_slug || model.endpointId);
    const predUrl = `https://api.replicate.com/v1/models/${slug}/predictions`;
    const predRes = await fetch(predUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${repToken}`,
        "Content-Type": "application/json",
        Prefer: "wait=50",
      },
      body: JSON.stringify({ input: payload }),
      signal: AbortSignal.timeout(60_000),
    });
    let pred = (await predRes.json()) as {
      status?: string;
      output?: unknown;
      error?: string;
      urls?: { get?: string };
    };
    if (!predRes.ok) throw new Error(`Replicate error (${predRes.status}): ${JSON.stringify(pred)}`);
    const startMs = Date.now();
    while (pred.status && !["succeeded", "failed", "canceled"].includes(pred.status) && pred.urls?.get && Date.now() - startMs < 240_000) {
      await new Promise((r) => setTimeout(r, 2500));
      const pRes = await fetch(pred.urls.get, { headers: { Authorization: `Bearer ${repToken}` } });
      pred = (await pRes.json()) as typeof pred;
    }
    if (pred.status !== "succeeded") {
      throw new Error(`Replicate prediction did not succeed: ${pred.error || pred.status}`);
    }
    const mediaUrl = findMediaUrlInJson(pred.output);
    if (!mediaUrl) throw new Error("Replicate finished without an output media URL.");
    const sizeBytes = await downloadToFile(mediaUrl, outAbs);
    return {
      id,
      modelId: model.id,
      modelName: model.name,
      modality: model.modality,
      providerUsed: "replicate",
      relPath: outRel,
      compiledPrompt,
      endpointUrl: predUrl,
      status: "completed",
      sizeBytes,
      createdAt: new Date().toISOString(),
    };
  }

  // 6. ElevenLabs Direct API (TTS v3 & Cinema Sound Generation)
  if (providerToUse === "elevenlabs") {
    if (!elevenKey) throw new Error("Add your ElevenLabs API Key in Settings -> Models to run ElevenLabs.");
    const isSfx = model.id === "elevenlabs-music-sfx";
    const apiUrl = isSfx
      ? "https://api.elevenlabs.io/v1/sound-generation"
      : `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(String(payload.voice_id || "JBFqnCBsd6RMkjVDRZzb"))}`;
    const body = isSfx
      ? {
          text: compiledPrompt,
          duration_seconds: Number(payload.duration_seconds || 8),
          prompt_influence: Number(payload.prompt_influence || 0.55),
        }
      : {
          text: compiledPrompt,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: Number(payload.stability ?? 0.42),
            similarity_boost: Number(payload.similarity_boost ?? 0.78),
            style: Number(payload.style ?? 0.45),
            use_speaker_boost: Boolean(payload.use_speaker_boost ?? true),
            speed: Number(payload.speed ?? 1.0),
          },
        };
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "xi-api-key": elevenKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`ElevenLabs error (${res.status}): ${await res.text()}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(outAbs, buf);
    return {
      id,
      modelId: model.id,
      modelName: model.name,
      modality: model.modality,
      providerUsed: "elevenlabs",
      relPath: outRel,
      compiledPrompt,
      endpointUrl: apiUrl,
      status: "completed",
      sizeBytes: buf.length,
      createdAt: new Date().toISOString(),
    };
  }

  // 7. OpenAI Direct API (GPT Image 1, GPT-4o TTS, Sora 2)
  if (providerToUse === "openai") {
    if (!openaiKey) throw new Error("Add your OpenAI API Key in Settings -> Models to run OpenAI media models.");
    if (model.modality === "voice") {
      const res = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gpt-4o-mini-tts",
          input: compiledPrompt,
          voice: String(payload.voice || "onyx"),
          instructions: String(payload.instructions || ""),
          speed: Number(payload.speed || 1.0),
          response_format: "mp3",
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`OpenAI TTS error (${res.status}): ${await res.text()}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(outAbs, buf);
    } else if (model.modality === "image") {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gpt-image-1",
          prompt: compiledPrompt,
          size: String(payload.size || "1536x1024"),
          quality: String(payload.quality || "high"),
          background: String(payload.background || "opaque"),
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }>; error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message || `OpenAI image error (${res.status})`);
      const b64 = json.data?.[0]?.b64_json;
      const u = json.data?.[0]?.url;
      if (b64) fs.writeFileSync(outAbs, Buffer.from(b64, "base64"));
      else if (u) await downloadToFile(u, outAbs);
      else throw new Error("OpenAI returned neither b64_json nor image URL.");
    } else {
      const res = await fetch("https://api.openai.com/v1/videos", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: String(payload.model || "sora-2"),
          prompt: compiledPrompt,
          size: String(payload.size || "1280x720"),
          seconds: String(payload.seconds || "8"),
        }),
        signal: AbortSignal.timeout(60_000),
      });
      const job = (await res.json()) as { id?: string; error?: { message?: string } };
      if (!res.ok || !job.id) throw new Error(job.error?.message || `OpenAI Sora error (${res.status})`);
      const startMs = Date.now();
      while (Date.now() - startMs < 240_000) {
        await new Promise((r) => setTimeout(r, 4000));
        const stRes = await fetch(`https://api.openai.com/v1/videos/${job.id}`, {
          headers: { Authorization: `Bearer ${openaiKey}` },
        });
        const st = (await stRes.json()) as { status?: string; error?: { message?: string } };
        if (st.status === "completed") break;
        if (st.status === "failed") throw new Error(st.error?.message || "Sora video generation failed");
      }
      await downloadToFile(`https://api.openai.com/v1/videos/${job.id}/content`, outAbs, {
        Authorization: `Bearer ${openaiKey}`,
      });
    }
    return {
      id,
      modelId: model.id,
      modelName: model.name,
      modality: model.modality,
      providerUsed: "openai",
      relPath: outRel,
      compiledPrompt,
      endpointUrl,
      status: "completed",
      sizeBytes: fs.statSync(outAbs).size,
      createdAt: new Date().toISOString(),
    };
  }

  // 8. Google Gemini / Imagen Direct API
  if (providerToUse === "gemini") {
    if (!geminiKey) throw new Error("Add your Gemini API Key in Settings -> Models.");
    const ai = new GoogleGenAI({ apiKey: geminiKey });
    if (model.modality === "image") {
      const resp = await ai.models.generateImages({
        model: model.directEndpointId || "imagen-3.0-generate-002",
        prompt: compiledPrompt,
        config: { numberOfImages: 1, aspectRatio: String(payload.aspect_ratio || "16:9") },
      });
      const b64 = resp.generatedImages?.[0]?.image?.imageBytes;
      if (!b64) throw new Error("Imagen returned no image bytes.");
      fs.writeFileSync(outAbs, Buffer.from(b64, "base64"));
      return {
        id,
        modelId: model.id,
        modelName: model.name,
        modality: model.modality,
        providerUsed: "gemini",
        relPath: outRel,
        compiledPrompt,
        endpointUrl,
        status: "completed",
        sizeBytes: fs.statSync(outAbs).size,
        createdAt: new Date().toISOString(),
      };
    }
    throw new Error("Configure a fal.ai key (FAL_KEY) for Veo 3.1 queue video generation, or select Imagen 4 Ultra / Text.");
  }

  // 9. Direct Runway / Luma / Higgsfield / Kling / Suno HTTP adapters
  if (providerToUse === "runway") {
    if (!runwayKey) throw new Error("Add Runway API Secret in Settings -> Models to run Runway Gen-4.5.");
    const res = await fetch("https://api.dev.runwayml.com/v1/image_to_video", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${runwayKey}`,
        "X-Runway-Version": "2024-11-06",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: String(payload.model || "gen4_turbo"),
        promptImage: String(payload.promptImage || ""),
        promptText: compiledPrompt,
        ratio: String(payload.ratio || "1280:720"),
        duration: Number(payload.duration || 5),
      }),
      signal: AbortSignal.timeout(45_000),
    });
    const task = (await res.json()) as { id?: string; error?: string };
    if (!res.ok || !task.id) throw new Error(`Runway error (${res.status}): ${JSON.stringify(task)}`);
    const t0 = Date.now();
    while (Date.now() - t0 < 240_000) {
      await new Promise((r) => setTimeout(r, 3000));
      const pRes = await fetch(`https://api.dev.runwayml.com/v1/tasks/${task.id}`, {
        headers: { Authorization: `Bearer ${runwayKey}`, "X-Runway-Version": "2024-11-06" },
      });
      const pj = (await pRes.json()) as { status?: string; output?: string[]; failure?: string };
      if (pj.status === "SUCCEEDED" && pj.output?.[0]) {
        const sizeBytes = await downloadToFile(pj.output[0], outAbs);
        return { id, modelId: model.id, modelName: model.name, modality: model.modality, providerUsed: "runway", relPath: outRel, compiledPrompt, endpointUrl, status: "completed", sizeBytes, createdAt: new Date().toISOString() };
      }
      if (pj.status === "FAILED") throw new Error(pj.failure || "Runway task failed");
    }
    throw new Error("Runway task timed out.");
  }

  if (providerToUse === "luma") {
    if (!lumaKey) throw new Error("Add Luma AI API Key in Settings -> Models to run Luma Ray 3.");
    const res = await fetch("https://api.lumalabs.ai/dream-machine/v1/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${lumaKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: compiledPrompt,
        model: "ray-2",
        resolution: String(payload.resolution || "1080p"),
        duration: String(payload.duration || "5s"),
        aspect_ratio: String(payload.aspect_ratio || "16:9"),
        loop: Boolean(payload.loop),
      }),
      signal: AbortSignal.timeout(45_000),
    });
    const gen = (await res.json()) as { id?: string; detail?: unknown };
    if (!res.ok || !gen.id) throw new Error(`Luma error (${res.status}): ${JSON.stringify(gen)}`);
    const t0 = Date.now();
    while (Date.now() - t0 < 240_000) {
      await new Promise((r) => setTimeout(r, 3000));
      const pRes = await fetch(`https://api.lumalabs.ai/dream-machine/v1/generations/${gen.id}`, {
        headers: { Authorization: `Bearer ${lumaKey}` },
      });
      const pj = (await pRes.json()) as { state?: string; assets?: { video?: string }; failure_reason?: string };
      if (pj.state === "completed" && pj.assets?.video) {
        const sizeBytes = await downloadToFile(pj.assets.video, outAbs);
        return { id, modelId: model.id, modelName: model.name, modality: model.modality, providerUsed: "luma", relPath: outRel, compiledPrompt, endpointUrl, status: "completed", sizeBytes, createdAt: new Date().toISOString() };
      }
      if (pj.state === "failed") throw new Error(pj.failure_reason || "Luma generation failed");
    }
    throw new Error("Luma generation timed out.");
  }

  if (providerToUse === "kling") {
    if (!klingAk || !klingSk) throw new Error("Add Kling Access Key & Secret (or FAL_KEY) in Settings -> Models.");
    const jwt = signHs256Jwt(klingAk, klingSk);
    const res = await fetch("https://api-singapore.klingai.com/v1/videos/image2video", {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model_name: "kling-v2-1",
        mode: "pro",
        prompt: compiledPrompt,
        negative_prompt: String(payload.negative_prompt || ""),
        image: String(payload.image_url || ""),
        duration: String(payload.duration || "5"),
        cfg_scale: Number(payload.cfg_scale ?? 0.55),
      }),
      signal: AbortSignal.timeout(45_000),
    });
    const kj = (await res.json()) as { code?: number; message?: string; data?: { task_id?: string } };
    if (!res.ok || !kj.data?.task_id) throw new Error(`Kling error (${res.status}): ${kj.message || JSON.stringify(kj)}`);
    return { id, modelId: model.id, modelName: model.name, modality: model.modality, providerUsed: "kling", remoteJobId: kj.data.task_id, compiledPrompt, endpointUrl, status: "queued", createdAt: new Date().toISOString() };
  }

  if (providerToUse === "higgsfield") {
    if (!hfKey) throw new Error("Add your Higgsfield API Key (HIGGSFIELD_API_KEY) in Settings -> Models to run Higgsfield Cinema Studio 4.0 directly.");
    const headers: Record<string, string> = {
      Authorization: hfSecret ? `Key ${hfKey}:${hfSecret}` : `Bearer ${hfKey}`,
      "Content-Type": "application/json",
    };
    const res = await fetch("https://platform.higgsfield.ai/v1/generations/cinema-studio", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45_000),
    });
    const hj = (await res.json()) as { request_id?: string; id?: string; detail?: unknown };
    if (!res.ok) throw new Error(`Higgsfield API (${res.status}): ${JSON.stringify(hj.detail || hj)}`);
    return {
      id,
      modelId: model.id,
      modelName: model.name,
      modality: model.modality,
      providerUsed: "higgsfield",
      remoteJobId: hj.request_id || hj.id,
      compiledPrompt,
      endpointUrl,
      status: "queued",
      createdAt: new Date().toISOString(),
    };
  }

  if (providerToUse === "suno") {
    if (!sunoKey) throw new Error("Add your Suno API Key in Settings -> Models to generate Suno v5 songs.");
    const res = await fetch(`${sunoBase}/api/v1/generate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sunoKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: String(payload.lyrics || compiledPrompt),
        style: String(payload.style_tags || compiledPrompt),
        title: "MovieTime Cinema Theme",
        customMode: Boolean(payload.lyrics),
        instrumental: Boolean(payload.make_instrumental ?? true),
        model: "V5",
      }),
      signal: AbortSignal.timeout(45_000),
    });
    const sj = (await res.json()) as { data?: { taskId?: string }; msg?: string };
    if (!res.ok) throw new Error(`Suno API (${res.status}): ${sj.msg || JSON.stringify(sj)}`);
    return {
      id,
      modelId: model.id,
      modelName: model.name,
      modality: model.modality,
      providerUsed: "suno",
      remoteJobId: sj.data?.taskId,
      compiledPrompt,
      endpointUrl: `${sunoBase}/api/v1/generate`,
      status: "queued",
      createdAt: new Date().toISOString(),
    };
  }

  throw new Error(`No API key or fallback available for provider '${providerToUse}'. Open Settings -> Models to configure.`);
}
