import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { saveCppFilm } from "@/lib/cpp-motion-guide-server";
import type { CppMotionGuideProject, CppShotSpec } from "@/lib/cpp-motion-guide";
import { getSettings } from "@/lib/db";
import { DATA_ROOT } from "@/lib/paths";
import type { WorkflowPreset } from "@/app/api/workflow-presets/route";

export const runtime = "nodejs";
export const maxDuration = 180;

const execFileAsync = promisify(execFile);
const IS_WIN = process.platform === "win32";

export interface ReverseEngineeredShot {
  shotNumber: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  lensMm: number;
  cameraMoveId: string;
  cameraMoveName: string;
  subjectAction: string;
  imagePrompt: string;
  videoPrompt: string;
  sfxPrompt: string;
}

export interface ReverseEngineeredBlueprint {
  id: string;
  title: string;
  sourceKind: "project_video" | "url" | "upload";
  sourceLabel: string;
  sourceRelPath?: string;
  contactSheetRelPath: string;
  paletteHexes: string[];
  telemetry: {
    width: number;
    height: number;
    aspectRatio: string;
    fps: number;
    durationSec: number;
    videoCodec: string;
    hasAudio: boolean;
    audioCodec?: string;
    audioSampleRate?: number;
    meanVolumeDb: number;
    maxVolumeDb: number;
    shotCount: number;
    avgShotDurationSec: number;
    pacingStyle: string;
  };
  platformFingerprint: {
    likelyEngine: string;
    lightingStyle: string;
    colorMood: string;
    cameraLanguage: string;
    analysisMode: "vision_llm" | "telemetry_deterministic";
  };
  optics: {
    cameraBodyId: string;
    lensId: string;
    focalMm: string;
    apertureId: string;
    colorGradeId: string;
    primaryMoveId: string;
  };
  recommendedStack: {
    imageModelId: string;
    videoModelId: string;
    musicModelId: string;
    voiceModelId: string;
    controlWeight: number;
    cfg: number;
    negativePrompt: string;
  };
  masterPrompt: string;
  audioBlueprint: {
    musicPrompt: string;
    voicePrompt: string;
    sfxPrompt: string;
  };
  shots: ReverseEngineeredShot[];
  comfyWorkflowJson: Record<string, unknown>;
  createdAt: string;
}

function buildExecEnv(): NodeJS.ProcessEnv {
  const localBin = path.join(os.homedir(), ".local", "bin");
  const extra = IS_WIN ? "" : `/opt/homebrew/bin:/usr/local/bin:${localBin}:`;
  return { ...process.env, PATH: `${extra}${process.env.PATH || ""}` };
}

function findYtDlpBin(): string | null {
  for (const c of ["/opt/homebrew/bin/yt-dlp", "/usr/local/bin/yt-dlp", path.join(os.homedir(), ".local", "bin", "yt-dlp")]) {
    if (fs.existsSync(c)) return c;
  }
  try {
    const out = execFileSync(IS_WIN ? "where" : "which", ["yt-dlp"], { env: buildExecEnv(), timeout: 2000, encoding: "utf-8" })
      .split(/\r?\n/)[0]
      ?.trim();
    if (out && fs.existsSync(out)) return out;
  } catch {
    // ignore
  }
  return null;
}

function blueprintsFile(projectId: string) {
  return path.join(DATA_ROOT, "projects", projectId, "reverse_engineered", "blueprints.json");
}

function loadBlueprints(projectId: string): ReverseEngineeredBlueprint[] {
  const p = blueprintsFile(projectId);
  if (!fs.existsSync(p)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBlueprints(projectId: string, items: ReverseEngineeredBlueprint[]) {
  const p = blueprintsFile(projectId);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(items.slice(0, 30), null, 2), "utf-8");
}

function listProjectVideos(projectId: string): Array<{ label: string; relPath: string; sizeMb: number }> {
  const out: Array<{ label: string; relPath: string; sizeMb: number }> = [];
  for (const sub of ["motion_guides", "cinema_studio", "youtube_release", "explainers", "exports"]) {
    const dir = path.join(DATA_ROOT, "projects", projectId, sub);
    if (!fs.existsSync(dir)) continue;
    const walk = (cur: string, depth: number) => {
      if (depth > 3 || out.length > 80) return;
      for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
        if (e.name.startsWith(".") || e.name.startsWith("_")) continue;
        const full = path.join(cur, e.name);
        if (e.isDirectory()) walk(full, depth + 1);
        else if (e.isFile() && /\.(mp4|mov|webm)$/i.test(e.name)) {
          const sz = fs.statSync(full).size;
          if (sz < 25_000) continue;
          const rel = path.relative(DATA_ROOT, full).split(path.sep).join("/");
          out.push({
            label: `${sub}/${path.basename(cur)}/${e.name} (${(sz / 1_048_576).toFixed(1)} MB)`,
            relPath: rel,
            sizeMb: Number((sz / 1_048_576).toFixed(1)),
          });
        }
      }
    };
    walk(dir, 0);
  }
  return out.sort((a, b) => {
    const am = /master|final/i.test(a.relPath) ? 0 : 1;
    const bm = /master|final/i.test(b.relPath) ? 0 : 1;
    return am - bm || b.sizeMb - a.sizeMb;
  });
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function computeAspectRatio(w: number, h: number): string {
  if (!w || !h) return "16:9";
  if (h > w && Math.abs(w / h - 9 / 16) < 0.08) return "9:16";
  if (Math.abs(w / h - 2.39) < 0.15) return "2.39:1";
  if (Math.abs(w / h - 16 / 9) < 0.08) return "16:9";
  const d = gcd(w, h);
  return `${Math.round(w / d)}:${Math.round(h / d)}`;
}

async function probeTelemetryAndShots(videoAbs: string, contactSheetAbs: string) {
  const { stdout } = await execFileAsync(
    "ffprobe",
    ["-v", "error", "-show_format", "-show_streams", "-of", "json", videoAbs],
    { env: buildExecEnv(), timeout: 20_000 }
  );
  const info = JSON.parse(stdout);
  const vStream = (info.streams || []).find((s: { codec_type?: string }) => s.codec_type === "video") || {};
  const aStream = (info.streams || []).find((s: { codec_type?: string }) => s.codec_type === "audio");
  const width = Number(vStream.width || 1920);
  const height = Number(vStream.height || 1080);
  const durationSec = Math.max(1.0, Number(info.format?.duration || vStream.duration || 5.0));
  const fpsRaw = String(vStream.r_frame_rate || "24/1");
  const [fNum, fDen] = fpsRaw.split("/").map((x) => Number(x) || 1);
  const fps = Math.max(12, Math.round(fNum / fDen));

  // Volumedetect (Audio stats)
  let meanVolumeDb = -60.0;
  let maxVolumeDb = -60.0;
  if (aStream) {
    try {
      const { stderr } = await execFileAsync(
        "ffmpeg",
        ["-v", "info", "-i", videoAbs, "-vn", "-af", "volumedetect", "-f", "null", "-"],
        { env: buildExecEnv(), timeout: 25_000 }
      );
      const mMean = stderr.match(/mean_volume:\s*(-?[\d.]+)\s*dB/);
      const mMax = stderr.match(/max_volume:\s*(-?[\d.]+)\s*dB/);
      if (mMean) meanVolumeDb = Number(mMean[1]);
      if (mMax) maxVolumeDb = Number(mMax[1]);
    } catch {
      // ignore
    }
  }

  // Extract 12-frame 4x3 contact sheet (without drawtext)
  const fpsVal = Math.max(0.02, 12 / Math.max(durationSec, 1)).toFixed(4);
  const filter12 = `fps=${fpsVal},scale=360:216:force_original_aspect_ratio=decrease,pad=360:216:(ow-iw)/2:(oh-ih)/2,tile=4x3`;
  await execFileAsync(
    "ffmpeg",
    ["-y", "-i", videoAbs, "-vf", filter12, "-frames:v", "1", "-q:v", "3", contactSheetAbs],
    { env: buildExecEnv(), timeout: 35_000 }
  );

  // Extract 5 dominant color swatches directly from contact sheet RGB pixels
  let paletteHexes = ["#1E242D", "#C84B31", "#D89A3C", "#464D58", "#E6DFD3"];
  try {
    const { stdout: rgbBuf } = await execFileAsync(
      "ffmpeg",
      ["-v", "error", "-i", contactSheetAbs, "-vf", "scale=5:1:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
      { env: buildExecEnv(), encoding: "buffer" as unknown as "utf-8", timeout: 10_000 }
    );
    const buf = rgbBuf as unknown as Buffer;
    if (buf.length >= 15) {
      paletteHexes = [];
      for (let i = 0; i < 5; i++) {
        const r = buf[i * 3].toString(16).padStart(2, "0").toUpperCase();
        const g = buf[i * 3 + 1].toString(16).padStart(2, "0").toUpperCase();
        const b = buf[i * 3 + 2].toString(16).padStart(2, "0").toUpperCase();
        paletteHexes.push(`#${r}${g}${b}`);
      }
    }
  } catch {
    // keep defaults
  }

  // Detect scene cuts cleanly via FFmpeg scene filter
  const cutTimes: number[] = [0];
  try {
    const { stderr } = await execFileAsync(
      "ffmpeg",
      ["-i", videoAbs, "-vf", "select='gt(scene,0.28)',showinfo", "-f", "null", "-"],
      { env: buildExecEnv(), timeout: 35_000, maxBuffer: 4 * 1024 * 1024 }
    );
    const re = /pts_time:([\d.]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(stderr)) !== null) {
      const ts = Number(m[1]);
      if (Number.isFinite(ts) && ts - cutTimes[cutTimes.length - 1] >= 1.2 && durationSec - ts >= 1.0) {
        cutTimes.push(Number(ts.toFixed(2)));
        if (cutTimes.length >= 24) break;
      }
    }
  } catch {
    // fallback if short or single take
  }

  // If fewer than 2 cuts on a >7s video, divide into 3.5s director beats
  if (cutTimes.length === 1 && durationSec > 7.5) {
    const step = Number((durationSec / Math.min(8, Math.max(2, Math.round(durationSec / 3.5)))).toFixed(2));
    for (let t = step; t < durationSec - 1.0; t += step) {
      cutTimes.push(Number(t.toFixed(2)));
    }
  }

  const boundaries: Array<{ startSec: number; endSec: number; durationSec: number }> = [];
  for (let i = 0; i < cutTimes.length; i++) {
    const st = cutTimes[i];
    const en = i + 1 < cutTimes.length ? cutTimes[i + 1] : Number(durationSec.toFixed(2));
    boundaries.push({
      startSec: st,
      endSec: en,
      durationSec: Number(Math.max(0.5, en - st).toFixed(2)),
    });
  }

  const avgShotDurationSec = Number((durationSec / Math.max(1, boundaries.length)).toFixed(2));
  const aspectRatio = computeAspectRatio(width, height);
  const pacingStyle =
    avgShotDurationSec < 2.2
      ? "Rapid Viral / Trailer Hook Cuts"
      : avgShotDurationSec < 4.5
        ? "Kinetic Cinema Action Sequence"
        : "Atmospheric Long-Take Contemplation";

  return {
    telemetry: {
      width,
      height,
      aspectRatio,
      fps,
      durationSec: Number(durationSec.toFixed(2)),
      videoCodec: String(vStream.codec_name || "h264"),
      hasAudio: Boolean(aStream),
      audioCodec: aStream?.codec_name ? String(aStream.codec_name) : undefined,
      audioSampleRate: aStream?.sample_rate ? Number(aStream.sample_rate) : undefined,
      meanVolumeDb: Number(meanVolumeDb.toFixed(1)),
      maxVolumeDb: Number(maxVolumeDb.toFixed(1)),
      shotCount: boundaries.length,
      avgShotDurationSec,
      pacingStyle,
    },
    boundaries,
    paletteHexes,
  };
}

function buildComfyWorkflowFromBlueprint(
  width: number,
  height: number,
  masterPrompt: string,
  negativePrompt: string,
  cfg: number
): Record<string, unknown> {
  return {
    "1": {
      class_type: "CheckpointLoaderSimple",
      inputs: { ckpt_name: "ltx-video-2b-v0.9.7-distilled.safetensors" },
    },
    "2": {
      class_type: "CLIPTextEncode",
      inputs: { text: masterPrompt, clip: ["1", 1] },
    },
    "3": {
      class_type: "CLIPTextEncode",
      inputs: { text: negativePrompt, clip: ["1", 1] },
    },
    "4": {
      class_type: "EmptyLTXVLatentVideo",
      inputs: { width: Math.min(1280, width), height: Math.min(720, height), length: 97, batch_size: 1 },
    },
    "5": {
      class_type: "KSampler",
      inputs: {
        seed: 2026,
        steps: 20,
        cfg,
        sampler_name: "euler",
        scheduler: "simple",
        denoise: 1.0,
        model: ["1", 0],
        positive: ["2", 0],
        negative: ["3", 0],
        latent_image: ["4", 0],
      },
    },
    "6": {
      class_type: "SaveAnimatedWEBP",
      inputs: { filename_prefix: "movietime_reconstructed", fps: 24, lossless: false, quality: 92, images: ["5", 0] },
    },
  };
}

async function tryVisionEnrichment(
  contactSheetAbs: string,
  telemetrySummary: string,
  userNotes: string
): Promise<Partial<{
  likelyEngine: string;
  lightingStyle: string;
  colorMood: string;
  cameraLanguage: string;
  masterPrompt: string;
  musicPrompt: string;
  voicePrompt: string;
  sfxPrompt: string;
  shotCues: Array<{ shotNumber: number; lensMm?: number; cameraMoveId?: string; subjectAction?: string; imagePrompt?: string; videoPrompt?: string }>;
}> | null> {
  const settings = await getSettings();
  const gemKey = (settings.gemini?.apiKey || process.env.GEMINI_API_KEY || "").trim();
  const openaiKey = (settings.externalApis?.openaiApiKey || process.env.OPENAI_API_KEY || "").trim();
  if (!gemKey && !openaiKey) return null;

  const sysPrompt = `You are an elite AI Video Forensic Director inspecting a 12-frame 4x3 contact sheet extracted from an AI video.\nTelemetry: ${telemetrySummary}\nDirector notes: ${userNotes || "None"}\nReturn strictly valid JSON (no markdown fences) with keys: likelyEngine, lightingStyle, colorMood, cameraLanguage, masterPrompt, musicPrompt, voicePrompt, sfxPrompt, shotCues (array of {shotNumber, lensMm, cameraMoveId, subjectAction, imagePrompt, videoPrompt}).`;

  const imgB64 = fs.readFileSync(contactSheetAbs).toString("base64");
  try {
    if (gemKey) {
      const ai = new GoogleGenAI({ apiKey: gemKey });
      const res = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          {
            role: "user",
            parts: [
              { text: sysPrompt },
              { inlineData: { mimeType: "image/jpeg", data: imgB64 } },
            ],
          },
        ],
      });
      const txt = (res.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/, "");
      return JSON.parse(txt);
    }
    if (openaiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: sysPrompt },
                { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imgB64}` } },
              ],
            },
          ],
          max_tokens: 1400,
        }),
        signal: AbortSignal.timeout(35_000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const txt = (data.choices?.[0]?.message?.content || "").trim().replace(/^```json\s*/i, "").replace(/```$/, "");
      return JSON.parse(txt);
    }
  } catch {
    return null;
  }
  return null;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId") || "5c5af5a5-878c-466f-b648-4421502771f7";
    return NextResponse.json({
      ok: true,
      blueprints: loadBlueprints(projectId),
      projectVideos: listProjectVideos(projectId),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let action = "analyze";
    let projectId = "5c5af5a5-878c-466f-b648-4421502771f7";
    let videoUrl = "";
    let projectMediaPath = "";
    let title = "";
    let userNotes = "";
    let blueprintId = "";
    let uploadedFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      action = String(form.get("action") || "analyze");
      projectId = String(form.get("projectId") || projectId);
      title = String(form.get("title") || "");
      userNotes = String(form.get("notes") || "");
      const f = form.get("file");
      if (f && typeof f === "object" && "arrayBuffer" in f) {
        uploadedFile = f as File;
      }
    } else {
      const body = (await req.json()) as {
        action?: string;
        projectId?: string;
        videoUrl?: string;
        projectMediaPath?: string;
        title?: string;
        notes?: string;
        blueprintId?: string;
      };
      action = body.action || "analyze";
      projectId = body.projectId || projectId;
      videoUrl = (body.videoUrl || "").trim();
      projectMediaPath = (body.projectMediaPath || "").trim();
      title = (body.title || "").trim();
      userNotes = (body.notes || "").trim();
      blueprintId = (body.blueprintId || "").trim();
    }

    const revDir = path.join(DATA_ROOT, "projects", projectId, "reverse_engineered");
    fs.mkdirSync(revDir, { recursive: true });

    if (action === "delete" && blueprintId) {
      const next = loadBlueprints(projectId).filter((b) => b.id !== blueprintId);
      saveBlueprints(projectId, next);
      return NextResponse.json({ ok: true, blueprints: next });
    }

    if (action === "export_cpp_film" && blueprintId) {
      const bp = loadBlueprints(projectId).find((b) => b.id === blueprintId);
      if (!bp) return NextResponse.json({ ok: false, error: "Blueprint not found" }, { status: 404 });
      const slug = `rev-${bp.id.slice(0, 12)}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
      let cursor = 0;
      let frameCursor = 0;
      const shots: CppShotSpec[] = bp.shots.map((sh) => {
        const frames = Math.max(24, Math.round(sh.durationSec * bp.telemetry.fps));
        const stSec = cursor;
        const enSec = Number((stSec + sh.durationSec).toFixed(2));
        const stFrame = frameCursor;
        const enFrame = stFrame + frames;
        cursor = enSec;
        frameCursor = enFrame;
        return {
          shotNumber: sh.shotNumber,
          name: `Beat ${sh.shotNumber} · ${sh.cameraMoveName}`,
          frames,
          lensMm: sh.lensMm,
          cameraPosition: `${sh.lensMm}mm cinema rig`,
          cameraMove: sh.cameraMoveName,
          action: sh.videoPrompt,
          viewerLearns: sh.subjectAction,
          sfxCue: sh.sfxPrompt,
          dialogue: [],
          startFrame: stFrame,
          endFrame: enFrame,
          startSec: stSec,
          endSec: enSec,
          durationSec: sh.durationSec,
        };
      });

      const shotCases = shots
        .map(
          (s, idx) =>
            `    ${idx === 0 ? "if" : "} else if"} (t.shot == ${idx}) {\n` +
            `        double zPush = mix(${(4.5 + idx * 0.4).toFixed(1)}, ${(2.2 + idx * 0.3).toFixed(1)}, t.u);\n` +
            `        s.camera({mix(-3.2, 2.4, t.u), ${idx % 2 === 0 ? "1.6" : "2.1"}, zPush}, {0.0, 1.5, 0.0}, ${s.lensMm});`
        )
        .join("\n");

      const cppCode = `#include "film.hpp"

// Auto-reconstructed from ${bp.title}
void stage(Scene& s, Beat& t) {
    s.high = {38, 42, 54};
    s.low  = {142, 86, 56};
    s.sun  = {0.72, 0.55, 0.35};
    s.farFog = 60.0;

    s.group = SET;
    s.box({}, {0, -0.5, 0}, {32, 1.0, 6.0}, 0x3b404c);
    s.group = LEAD;
    s.ball({}, {mix(-1.8, 0.8, t.u), 1.4, 0.0}, {0.45, 1.4, 0.35}, 0xd4a644, {}, 12);

${shotCases}
    }
}

const Film film{${bp.telemetry.fps}, {
${shots.map((s) => `    {"Beat_${s.shotNumber}", ${s.frames}, stage},`).join("\n")}
}};
`;
      const film: CppMotionGuideProject = {
        slug,
        title: `Reconstructed · ${bp.title}`,
        subtitle: `Reverse-engineered (${bp.telemetry.shotCount} beats · ${bp.telemetry.durationSec}s @ ${bp.telemetry.fps}fps)`,
        bookSource: bp.sourceLabel,
        idea: bp.masterPrompt,
        locationWeather: `${bp.platformFingerprint.lightingStyle}, ${bp.platformFingerprint.colorMood}`,
        subjectsScale: "Canonical 1.85m lead proportion matched to reconstructed camera path",
        fps: bp.telemetry.fps,
        targetDurationSec: Math.round(bp.telemetry.durationSec),
        targetEngine: bp.recommendedStack.videoModelId.includes("higgsfield")
          ? "happywan_higgsfield"
          : bp.recommendedStack.videoModelId.includes("rtx3090")
            ? "rtx3090_ltx"
            : "local_mlx_ltx23",
        colorKey: bp.paletteHexes.join(" / "),
        continuityRules: bp.platformFingerprint.cameraLanguage,
        visualStyle: `${bp.platformFingerprint.lightingStyle}, ${bp.platformFingerprint.colorMood}`,
        audioDesign: `${bp.audioBlueprint.musicPrompt}. ${bp.audioBlueprint.sfxPrompt}`,
        exclusions: bp.recommendedStack.negativePrompt,
        consistencyCheck: `Matches reconstructed ${bp.telemetry.shotCount}-shot pacing (ASL ${bp.telemetry.avgShotDurationSec}s).`,
        shots,
        references: [],
        cppCode,
        updatedAt: new Date().toISOString(),
        linkedEpisodeId: `cpp-guide-${slug}`,
      };
      const saved = saveCppFilm(film);
      return NextResponse.json({ ok: true, film: saved, slug: saved.slug });
    }

    if (action === "save_as_preset" && blueprintId) {
      const bp = loadBlueprints(projectId).find((b) => b.id === blueprintId);
      if (!bp) return NextResponse.json({ ok: false, error: "Blueprint not found" }, { status: 404 });
      const preset: WorkflowPreset = {
        id: `preset-rev-${Date.now()}`,
        name: `Reconstructed · ${bp.title.slice(0, 42)}`,
        tagline: `${bp.platformFingerprint.likelyEngine} · ${bp.telemetry.aspectRatio} · ASL ${bp.telemetry.avgShotDurationSec}s`,
        builtin: false,
        useCppMotionGuide: true,
        useComfyUiPro: true,
        comfyWorkflowId: "cpp_v2v_ltx23_union",
        targetEngine: bp.recommendedStack.videoModelId,
        productionFormat: bp.telemetry.aspectRatio === "9:16" ? "viral_short" : "feature_movie_scene",
        defaultDurationSec: Math.max(5, Math.min(60, Math.round(bp.telemetry.durationSec))),
        captionStyle: bp.telemetry.aspectRatio === "9:16" ? "viral_yellow" : "cinema",
        negativePrompt: bp.recommendedStack.negativePrompt,
        cfg: bp.recommendedStack.cfg,
        controlWeight: bp.recommendedStack.controlWeight,
        createdAt: new Date().toISOString(),
      };
      const presetsFile = path.join(DATA_ROOT, "workflow_presets.json");
      const activeFile = path.join(DATA_ROOT, "active_workflow_preset.json");
      let existing: WorkflowPreset[] = [];
      if (fs.existsSync(presetsFile)) {
        try {
          existing = JSON.parse(fs.readFileSync(presetsFile, "utf-8")) as WorkflowPreset[];
        } catch {
          existing = [];
        }
      }
      fs.writeFileSync(presetsFile, JSON.stringify([preset, ...(Array.isArray(existing) ? existing : [])], null, 2), "utf-8");
      fs.writeFileSync(activeFile, JSON.stringify({ activePresetId: preset.id, updatedAt: new Date().toISOString() }, null, 2), "utf-8");
      return NextResponse.json({ ok: true, preset });
    }

    // ==================== ANALYZE VIDEO ====================
    const id = `bp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let videoAbs = "";
    let sourceKind: ReverseEngineeredBlueprint["sourceKind"] = "project_video";
    let sourceLabel = "";
    let sourceRelPath: string | undefined;

    if (uploadedFile) {
      sourceKind = "upload";
      sourceLabel = uploadedFile.name || "uploaded_video.mp4";
      const safeExt = path.extname(sourceLabel).toLowerCase();
      const ext = [".mp4", ".mov", ".webm"].includes(safeExt) ? safeExt : ".mp4";
      const destRel = path.posix.join("projects", projectId, "reverse_engineered", `${id}_src${ext}`);
      videoAbs = path.join(DATA_ROOT, destRel);
      const buf = Buffer.from(await uploadedFile.arrayBuffer());
      fs.writeFileSync(videoAbs, buf);
      sourceRelPath = destRel;
    } else if (videoUrl) {
      sourceKind = "url";
      sourceLabel = videoUrl;
      const destRel = path.posix.join("projects", projectId, "reverse_engineered", `${id}_src.mp4`);
      videoAbs = path.join(DATA_ROOT, destRel);
      const ytdlp = findYtDlpBin();
      let fetched = false;
      if (ytdlp && !/\.(mp4|mov|webm)(\?|$)/i.test(videoUrl)) {
        try {
          await execFileAsync(
            ytdlp,
            [
              "-f", "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b",
              "--merge-output-format", "mp4",
              "--max-filesize", "80M",
              "--no-playlist",
              "-o", videoAbs,
              videoUrl,
            ],
            { env: buildExecEnv(), timeout: 50_000 }
          );
          if (fs.existsSync(videoAbs) && fs.statSync(videoAbs).size > 10_000) fetched = true;
        } catch {
          fetched = false;
        }
      }
      if (!fetched) {
        const res = await fetch(videoUrl, { signal: AbortSignal.timeout(45_000) });
        if (!res.ok) throw new Error(`Unable to fetch video URL (${res.status} ${res.statusText}).`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 10_000) throw new Error("URL did not return a valid video payload.");
        fs.writeFileSync(videoAbs, buf);
      }
      sourceRelPath = destRel;
    } else if (projectMediaPath) {
      sourceKind = "project_video";
      const clean = projectMediaPath.replace(/^\/api\/media\//, "").replace(/^\/+/, "");
      const rootAbs = path.resolve(DATA_ROOT);
      const candidate = path.resolve(rootAbs, clean);
      if (!candidate.startsWith(rootAbs + path.sep) || !fs.existsSync(candidate)) {
        return NextResponse.json({ ok: false, error: `Video not found: ${projectMediaPath}` }, { status: 404 });
      }
      videoAbs = candidate;
      sourceRelPath = clean;
      sourceLabel = path.basename(candidate);
    } else {
      return NextResponse.json(
        { ok: false, error: "Provide a project video, video URL, or uploaded MP4/MOV/WEBM file." },
        { status: 400 }
      );
    }

    const contactSheetRel = path.posix.join("projects", projectId, "reverse_engineered", `${id}_contact_sheet.jpg`);
    const contactSheetAbs = path.join(DATA_ROOT, contactSheetRel);
    const { telemetry, boundaries, paletteHexes } = await probeTelemetryAndShots(videoAbs, contactSheetAbs);

    const telemetrySummary = `${telemetry.width}x${telemetry.height} (${telemetry.aspectRatio}), ${telemetry.fps}fps, ${telemetry.durationSec}s, ${telemetry.shotCount} shots (ASL ${telemetry.avgShotDurationSec}s), audio=${telemetry.hasAudio ? `${telemetry.audioCodec} ${telemetry.meanVolumeDb}dB` : "silent"}`;
    const vision = await tryVisionEnrichment(contactSheetAbs, telemetrySummary, userNotes);

    const isVertical = telemetry.aspectRatio === "9:16";
    const defaultMoveSequence = ["dolly_push", "low_tracking", "kling_arc", "handheld_combat", "macro_eye", "jib_crane_up"];
    const shots: ReverseEngineeredShot[] = boundaries.map((b, i) => {
      const vc = vision?.shotCues?.find((x) => Number(x.shotNumber) === i + 1);
      const moveId = vc?.cameraMoveId || (isVertical && i === 0 ? "crash_zoom_in" : defaultMoveSequence[i % defaultMoveSequence.length] === "kling_arc" ? "arc_reveal" : defaultMoveSequence[i % defaultMoveSequence.length]);
      const lensMm = Number(vc?.lensMm || (i === 0 ? 28 : i % 3 === 1 ? 50 : i % 3 === 2 ? 85 : 35));
      return {
        shotNumber: i + 1,
        startSec: b.startSec,
        endSec: b.endSec,
        durationSec: b.durationSec,
        lensMm,
        cameraMoveId: moveId,
        cameraMoveName: moveId.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        subjectAction: vc?.subjectAction || (i === 0 ? "Atmospheric establishing reveal & motion hook" : i % 2 === 1 ? "Character performance & dramatic reaction" : "Kinetic spatial advance & lighting shift"),
        imagePrompt:
          vc?.imagePrompt ||
          `${lensMm}mm anamorphic cinema frame (${paletteHexes.slice(0, 3).join(", ")}), chiaroscuro rim light, shallow depth of field, fine 35mm grain, beat ${i + 1} (${b.durationSec}s)`,
        videoPrompt:
          vc?.videoPrompt ||
          `${lensMm}mm stabilized cinema movement (${moveId.replace(/_/g, " ")}) over ${b.durationSec}s with organic atmospheric drift and authentic physics weight`,
        sfxPrompt: telemetry.hasAudio ? "Rich ambient environmental room tone + weighted Foley synchronized to motion beat" : "Crisp cinema wind, subtle orchestral bass swell, weighted impact Foley",
      };
    });

    const masterPrompt =
      vision?.masterPrompt ||
      `${telemetry.aspectRatio} cinematic AI production (${telemetry.pacingStyle}) graded with palette ${paletteHexes.join(" ")}, shot on ARRI Alexa 65 / 35mm Anamorphic glass with weighted multi-beat choreography${userNotes ? ` — ${userNotes}` : ""}`;

    const blueprint: ReverseEngineeredBlueprint = {
      id,
      title: title || sourceLabel.replace(/\.\w+$/, "").slice(0, 48) || "Reconstructed AI Video",
      sourceKind,
      sourceLabel,
      sourceRelPath,
      contactSheetRelPath: contactSheetRel,
      paletteHexes,
      telemetry,
      platformFingerprint: {
        likelyEngine:
          vision?.likelyEngine ||
          (telemetry.hasAudio && telemetry.durationSec >= 15
            ? "Hybrid Multi-Shot Master (Higgsfield / Veo 3.1 / LTX-2.3 Audio-Video)"
            : isVertical
              ? "Higgsfield Crash-Zoom / Viral Short Pipeline"
              : "High-Detail I2V Cinema Model (Kling 2.6 / Seedance 2.5 / LTX)"),
        lightingStyle: vision?.lightingStyle || "Chiaroscuro directional key with sculpted rim highlights",
        colorMood: vision?.colorMood || `Palette anchored by ${paletteHexes[0]} shadow & ${paletteHexes[1]} key accent`,
        cameraLanguage: vision?.cameraLanguage || `${telemetry.shotCount} distinct cuts · ${telemetry.avgShotDurationSec}s Avg Shot Length (${telemetry.pacingStyle})`,
        analysisMode: vision ? "vision_llm" : "telemetry_deterministic",
      },
      optics: {
        cameraBodyId: isVertical ? "red_v_raptor" : "arri_alexa_65",
        lensId: "anamorphic",
        focalMm: isVertical ? "24mm" : "35mm",
        apertureId: "f2_0",
        colorGradeId: isVertical ? "neon_noir" : "chiaroscuro_amber",
        primaryMoveId: shots[0]?.cameraMoveId || "dolly_push",
      },
      recommendedStack: {
        imageModelId: "flux-kontext-pro",
        videoModelId: isVertical ? "higgsfield-cinema-4" : telemetry.hasAudio ? "veo-3-1" : "kling-2-6-master",
        musicModelId: "google-lyria-3-5",
        voiceModelId: telemetry.hasAudio ? "elevenlabs-v3" : "local-neural-edge-tts",
        controlWeight: 0.85,
        cfg: 3.5,
        negativePrompt: "blurry, morphing, distorted limbs, text overlays, watermark, modern cranes, plastic skin",
      },
      masterPrompt,
      audioBlueprint: {
        musicPrompt: vision?.musicPrompt || `84 BPM D minor cinematic orchestral score rising gently across ${telemetry.shotCount} visual beats`,
        voicePrompt: vision?.voicePrompt || "Warm authoritative British narrator paired with expressive reverberant character acting at -15 LUFS",
        sfxPrompt: vision?.sfxPrompt || (telemetry.hasAudio ? `Reconstruct ${telemetry.meanVolumeDb} dB stereo scene bed + frame-locked motion Foley` : "Layered atmospheric wind, cloth movement, and impact transients"),
      },
      shots,
      comfyWorkflowJson: buildComfyWorkflowFromBlueprint(
        telemetry.width,
        telemetry.height,
        masterPrompt,
        "blurry, morphing, distorted faces, text overlays, watermark",
        3.5
      ),
      createdAt: new Date().toISOString(),
    };

    const next = [blueprint, ...loadBlueprints(projectId)];
    saveBlueprints(projectId, next);
    return NextResponse.json({ ok: true, blueprint, blueprints: next });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
