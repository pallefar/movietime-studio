import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { saveCppFilm } from "@/lib/cpp-motion-guide-server";
import type { CppMotionGuideProject, CppShotSpec } from "@/lib/cpp-motion-guide";
import {
  CHANNEL_ARCHETYPES,
  MUSIC_VIDEO_STYLES,
  VIDEO_FORMATS,
  type MusicVideoStylePreset,
} from "@/lib/channel-blueprints";
import { HIGGSFIELD_CAMERA_MOVES } from "@/lib/external-models";
import { getProjectBundle, saveTimeline, upsertEpisode } from "@/lib/db";
import { DATA_ROOT } from "@/lib/paths";
import type { TimelineClip, TimelineMarker, TimelineState } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const execFileAsync = promisify(execFile);

export interface MusicSectionSpec {
  name: string;
  energy: "low" | "build" | "drop" | "climax";
  startSec: number;
  endSec: number;
  avgRms: number;
}

export interface MusicVideoShot {
  shotNumber: number;
  sectionName: string;
  energy: "low" | "build" | "drop" | "climax";
  startSec: number;
  endSec: number;
  durationSec: number;
  lensMm: number;
  cameraMoveId: string;
  cameraMoveName: string;
  lyricCue: string;
  imagePrompt: string;
  videoPrompt: string;
}

export interface MusicVideoPlan {
  id: string;
  title: string;
  styleId: string;
  styleName: string;
  sourceKind: "upload" | "project_audio" | "bpm_blueprint";
  audioRelPath?: string;
  durationSec: number;
  bpm: number;
  barSec: number;
  beatSec: number;
  energyCurve: number[];
  sections: MusicSectionSpec[];
  sunoPrompt: string;
  lyriaPrompt: string;
  optics: {
    cameraBodyId: string;
    lensId: string;
    focalMm: string;
    apertureId: string;
    colorGradeId: string;
    aspectRatio: string;
  };
  shots: MusicVideoShot[];
  createdAt: string;
}

function buildExecEnv(): NodeJS.ProcessEnv {
  const localBin = path.join(os.homedir(), ".local", "bin");
  const extra = process.platform === "win32" ? "" : `/opt/homebrew/bin:/usr/local/bin:${localBin}:`;
  return { ...process.env, PATH: `${extra}${process.env.PATH || ""}` };
}

function plansFile(projectId: string) {
  return path.join(DATA_ROOT, "projects", projectId, "music_videos", "plans.json");
}

function loadPlans(projectId: string): MusicVideoPlan[] {
  const p = plansFile(projectId);
  if (!fs.existsSync(p)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePlans(projectId: string, items: MusicVideoPlan[]) {
  const p = plansFile(projectId);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(items.slice(0, 30), null, 2), "utf-8");
}

function listProjectAudioFiles(projectId: string): Array<{ label: string; relPath: string; sizeKb: number }> {
  const out: Array<{ label: string; relPath: string; sizeKb: number }> = [];
  for (const sub of ["music_videos", "cinema_studio", "motion_guides", "audio"]) {
    const dir = path.join(DATA_ROOT, "projects", projectId, sub);
    if (!fs.existsSync(dir)) continue;
    const walk = (cur: string, depth: number) => {
      if (depth > 2 || out.length > 60) return;
      for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
        if (e.name.startsWith(".") || e.name.startsWith("_")) continue;
        const full = path.join(cur, e.name);
        if (e.isDirectory()) walk(full, depth + 1);
        else if (e.isFile() && /\.(mp3|wav|m4a|aac|flac)$/i.test(e.name)) {
          const sz = fs.statSync(full).size;
          if (sz < 8_000) continue;
          const rel = path.relative(DATA_ROOT, full).split(path.sep).join("/");
          out.push({
            label: `${sub}/${e.name} (${Math.round(sz / 1024)} KB)`,
            relPath: rel,
            sizeKb: Math.round(sz / 1024),
          });
        }
      }
    };
    walk(dir, 0);
  }
  return out.sort((a, b) => {
    const am = /master|cinema|music_videos|cinema_studio/i.test(a.relPath) ? 0 : 1;
    const bm = /master|cinema|music_videos|cinema_studio/i.test(b.relPath) ? 0 : 1;
    return am - bm || b.sizeKb - a.sizeKb;
  });
}

async function analyzeAudioPcmEnvelope(audioAbs: string): Promise<{
  durationSec: number;
  estimatedBpm: number;
  rms200ms: number[];
}> {
  const { stdout } = await execFileAsync(
    "ffprobe",
    ["-v", "error", "-show_format", "-of", "json", audioAbs],
    { env: buildExecEnv(), timeout: 15_000 }
  );
  const info = JSON.parse(stdout);
  const durationSec = Math.max(8.0, Number(info.format?.duration || 60.0));

  // Extract 8kHz mono float32 PCM capped at 300s (max ~9.6MB raw PCM)
  const sampleRate = 8000;
  const { stdout: pcmOut } = await execFileAsync(
    "ffmpeg",
    ["-v", "error", "-t", "300", "-i", audioAbs, "-ac", "1", "-ar", String(sampleRate), "-f", "f32le", "-"],
    {
      env: buildExecEnv(),
      encoding: "buffer" as unknown as "utf-8",
      timeout: 30_000,
      maxBuffer: 24 * 1024 * 1024,
    }
  );
  const raw = pcmOut as unknown as Buffer;
  const floats = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
  const winSamples = Math.round(sampleRate * 0.2); // 200ms RMS windows (5 fps)
  const rms200ms: number[] = [];

  for (let off = 0; off + winSamples <= floats.length; off += winSamples) {
    let sumSq = 0;
    for (let j = 0; j < winSamples; j++) {
      const s = floats[off + j];
      sumSq += s * s;
    }
    rms200ms.push(Math.sqrt(sumSq / winSamples));
  }

  // Onset flux BPM estimation (50ms bins for autocorrelation across 68..156 BPM)
  const fineWin = Math.round(sampleRate * 0.05); // 20 Hz onset bins
  const fineEnv: number[] = [];
  for (let off = 0; off + fineWin <= Math.min(floats.length, sampleRate * 90); off += fineWin) {
    let sumSq = 0;
    for (let j = 0; j < fineWin; j++) {
      const s = floats[off + j];
      sumSq += s * s;
    }
    fineEnv.push(Math.sqrt(sumSq / fineWin));
  }
  const onset: number[] = [0];
  for (let i = 1; i < fineEnv.length; i++) {
    onset.push(Math.max(0, fineEnv[i] - fineEnv[i - 1]));
  }

  let bestBpm = 92;
  let bestScore = -1;
  // lag in 50ms bins: 68 BPM -> ~17.6 bins, 156 BPM -> ~7.7 bins (check 8..18)
  for (let bpm = 72; bpm <= 148; bpm += 2) {
    const lag = Math.round((60 / bpm) / 0.05);
    if (lag < 5 || lag >= onset.length) continue;
    let score = 0;
    for (let i = lag; i < onset.length; i++) {
      score += onset[i] * onset[i - lag];
    }
    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  const maxRms = Math.max(0.0001, ...rms200ms);
  const normRms = rms200ms.map((v) => Number((v / maxRms).toFixed(3)));
  return {
    durationSec: Number(durationSec.toFixed(2)),
    estimatedBpm: bestBpm,
    rms200ms: normRms,
  };
}

function downsampleCurve(vals: number[], targetPoints = 56): number[] {
  if (vals.length === 0) return [];
  if (vals.length <= targetPoints) return vals;
  const out: number[] = [];
  const step = vals.length / targetPoints;
  for (let i = 0; i < targetPoints; i++) {
    const a = Math.floor(i * step);
    const b = Math.max(a + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let k = a; k < b; k++) sum += vals[k] || 0;
    out.push(Number((sum / (b - a)).toFixed(3)));
  }
  return out;
}

function buildBeatSyncedShots(
  style: MusicVideoStylePreset,
  durationSec: number,
  bpm: number,
  rms200ms: number[],
  lyricLines: string[]
): { sections: MusicSectionSpec[]; shots: MusicVideoShot[]; barSec: number; beatSec: number } {
  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;

  // Define proportional musical structure snapped nicely to audio duration
  const sectionTemplate: Array<{ name: string; fracStart: number; fracEnd: number; fallbackEnergy: MusicSectionSpec["energy"] }> =
    durationSec <= 40
      ? [
          { name: "Opening Hook", fracStart: 0.0, fracEnd: 0.25, fallbackEnergy: "build" },
          { name: "Main Beat Drop", fracStart: 0.25, fracEnd: 0.8, fallbackEnergy: "drop" },
          { name: "Final Impact Tag", fracStart: 0.8, fracEnd: 1.0, fallbackEnergy: "climax" },
        ]
      : [
          { name: "Atmospheric Intro", fracStart: 0.0, fracEnd: 0.14, fallbackEnergy: "low" },
          { name: "Verse 1", fracStart: 0.14, fracEnd: 0.3, fallbackEnergy: "low" },
          { name: "Pre-Chorus Build", fracStart: 0.3, fracEnd: 0.42, fallbackEnergy: "build" },
          { name: "Chorus Drop 1", fracStart: 0.42, fracEnd: 0.62, fallbackEnergy: "drop" },
          { name: "Bridge / Storm Eye", fracStart: 0.62, fracEnd: 0.74, fallbackEnergy: "build" },
          { name: "Final Climax Drop", fracStart: 0.74, fracEnd: 0.92, fallbackEnergy: "climax" },
          { name: "Solemn Outro", fracStart: 0.92, fracEnd: 1.0, fallbackEnergy: "low" },
        ];

  const globalAvg =
    rms200ms.length > 0 ? rms200ms.reduce((a, b) => a + b, 0) / rms200ms.length : 0.45;

  const sections: MusicSectionSpec[] = sectionTemplate.map((st) => {
    const startSec = Number((st.fracStart * durationSec).toFixed(2));
    const endSec = Number((st.fracEnd * durationSec).toFixed(2));
    let avgRms = st.fallbackEnergy === "drop" || st.fallbackEnergy === "climax" ? 0.78 : st.fallbackEnergy === "build" ? 0.52 : 0.3;
    if (rms200ms.length > 0) {
      const i0 = Math.max(0, Math.floor(startSec / 0.2));
      const i1 = Math.min(rms200ms.length, Math.ceil(endSec / 0.2));
      if (i1 > i0) {
        const slice = rms200ms.slice(i0, i1);
        avgRms = Number((slice.reduce((a, b) => a + b, 0) / slice.length).toFixed(3));
      }
    }
    const energy: MusicSectionSpec["energy"] =
      rms200ms.length > 10
        ? avgRms >= globalAvg * 1.18
          ? st.fallbackEnergy === "climax"
            ? "climax"
            : "drop"
          : avgRms >= globalAvg * 0.92
            ? "build"
            : "low"
        : st.fallbackEnergy;

    return { name: st.name, energy, startSec, endSec, avgRms };
  });

  const shots: MusicVideoShot[] = [];
  let cursor = 0;
  let shotIdx = 0;

  for (const sec of sections) {
    while (cursor < sec.endSec - 0.8 && shotIdx < 48) {
      const isHigh = sec.energy === "drop" || sec.energy === "climax";
      const targetDur = isHigh
        ? Math.max(1.6, Math.min(2.6, Number(barSec.toFixed(2))))
        : Math.max(3.2, Math.min(5.0, Number((barSec * 1.5).toFixed(2))));

      const nextEnd = Math.min(durationSec, Math.min(sec.endSec, cursor + targetDur));
      const actualDur = Number((nextEnd - cursor).toFixed(2));
      if (actualDur < 1.1) break;

      const movePool = isHigh ? style.dropMoveIds : style.verseMoveIds;
      const moveId = movePool[shotIdx % movePool.length] || style.defaultMoveId;
      const moveMeta = HIGGSFIELD_CAMERA_MOVES.find((m) => m.id === moveId);
      const lensMm = isHigh ? (shotIdx % 2 === 0 ? 24 : 85) : shotIdx % 3 === 1 ? 50 : 35;
      const motif = style.visualMotifs[shotIdx % style.visualMotifs.length];
      const lyricCue = lyricLines.length > 0 ? lyricLines[shotIdx % lyricLines.length] : "";

      const imagePrompt = `${lensMm}mm dark cinematic frame, ${motif}, chiaroscuro ember rim lighting, fine 35mm film texture, no text, no watermark`;
      const videoPrompt = `${moveMeta?.promptCue || "dramatic cinema camera motion"}, ${motif}, ${isHigh ? "intense percussive storm motion & swirling sparks synced to beat drop" : "solemn atmospheric smoke drift and subtle wind inertia"}`;

      shots.push({
        shotNumber: shotIdx + 1,
        sectionName: sec.name,
        energy: sec.energy,
        startSec: Number(cursor.toFixed(2)),
        endSec: Number(nextEnd.toFixed(2)),
        durationSec: actualDur,
        lensMm,
        cameraMoveId: moveId,
        cameraMoveName: moveMeta?.name || moveId,
        lyricCue,
        imagePrompt,
        videoPrompt,
      });
      cursor = nextEnd;
      shotIdx++;
    }
    if (cursor < sec.endSec) cursor = sec.endSec;
  }

  return { sections, shots, barSec: Number(barSec.toFixed(3)), beatSec: Number(beatSec.toFixed(3)) };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId") || "5c5af5a5-878c-466f-b648-4421502771f7";
    return NextResponse.json({
      ok: true,
      channelArchetypes: CHANNEL_ARCHETYPES,
      videoTypes: VIDEO_FORMATS,
      musicStyles: MUSIC_VIDEO_STYLES,
      plans: loadPlans(projectId),
      projectAudioFiles: listProjectAudioFiles(projectId),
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
    let action = "analyze_and_plan";
    let projectId = "5c5af5a5-878c-466f-b648-4421502771f7";
    let styleId = "ravnir_viking";
    let title = "";
    let bpmOverride = 0;
    let durationOverride = 60;
    let lyricsText = "";
    let projectAudioPath = "";
    let planId = "";
    let uploadedAudio: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      action = String(form.get("action") || "analyze_and_plan");
      projectId = String(form.get("projectId") || projectId);
      styleId = String(form.get("styleId") || styleId);
      title = String(form.get("title") || "").trim();
      bpmOverride = Number(form.get("bpm") || 0);
      durationOverride = Number(form.get("durationSec") || 60);
      lyricsText = String(form.get("lyrics") || "");
      const f = form.get("file");
      if (f && typeof f === "object" && "arrayBuffer" in f) uploadedAudio = f as File;
    } else {
      const body = (await req.json()) as {
        action?: string;
        projectId?: string;
        styleId?: string;
        title?: string;
        bpm?: number;
        durationSec?: number;
        lyrics?: string;
        projectAudioPath?: string;
        planId?: string;
      };
      action = body.action || "analyze_and_plan";
      projectId = body.projectId || projectId;
      styleId = body.styleId || styleId;
      title = (body.title || "").trim();
      bpmOverride = Number(body.bpm || 0);
      durationOverride = Number(body.durationSec || 60);
      lyricsText = body.lyrics || "";
      projectAudioPath = (body.projectAudioPath || "").trim();
      planId = (body.planId || "").trim();
    }

    const mvDir = path.join(DATA_ROOT, "projects", projectId, "music_videos");
    fs.mkdirSync(mvDir, { recursive: true });

    if (action === "delete" && planId) {
      const next = loadPlans(projectId).filter((p) => p.id !== planId);
      savePlans(projectId, next);
      return NextResponse.json({ ok: true, plans: next });
    }

    if (action === "export_cpp_film" && planId) {
      const plan = loadPlans(projectId).find((p) => p.id === planId);
      if (!plan) return NextResponse.json({ ok: false, error: "Music video plan not found" }, { status: 404 });
      const slug = `mv-${plan.id.slice(0, 12)}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
      let frameCursor = 0;
      const fps = 24;
      const shots: CppShotSpec[] = plan.shots.map((sh) => {
        const frames = Math.max(24, Math.round(sh.durationSec * fps));
        const stF = frameCursor;
        const enF = stF + frames;
        frameCursor = enF;
        return {
          shotNumber: sh.shotNumber,
          name: `${sh.sectionName} · ${sh.cameraMoveName}`,
          frames,
          lensMm: sh.lensMm,
          cameraPosition: `${sh.lensMm}mm (${sh.energy.toUpperCase()} beat)`,
          cameraMove: sh.cameraMoveName,
          action: sh.videoPrompt,
          viewerLearns: sh.lyricCue || sh.sectionName,
          sfxCue: `${plan.bpm} BPM Beat Lock`,
          dialogue: [],
          startFrame: stF,
          endFrame: enF,
          startSec: sh.startSec,
          endSec: sh.endSec,
          durationSec: sh.durationSec,
        };
      });

      const shotCases = shots
        .map(
          (s, idx) =>
            `    ${idx === 0 ? "if" : "} else if"} (t.shot == ${idx}) {\n` +
            `        double pulse = 0.08 * sin(t.seconds * ${(plan.bpm / 60 * 6.283).toFixed(2)});\n` +
            `        s.camera({mix(-3.6, 2.8, t.u), ${idx % 2 === 0 ? "1.6" : "2.4"} + pulse, mix(5.2, 2.4, t.u)}, {0.0, 1.4, 0.0}, ${s.lensMm});`
        )
        .join("\n");

      const cppCode = `#include "film.hpp"

// ${plan.bpm} BPM Beat-Synced Music Video: ${plan.title}
void stage(Scene& s, Beat& t) {
    s.high = {25, 34, 43};
    s.low  = {148, 82, 42};
    s.sun  = {0.72, 0.55, 0.35};
    s.farFog = 60.0;

    s.group = SET;
    s.box({}, {0, -0.5, 0}, {36, 1.0, 8.0}, 0x2a3038);
    s.group = LEAD;
    s.ball({}, {0, 1.45, 0}, {0.5, 1.5, 0.4}, 0xd96a2b, {}, 12);

${shotCases}
    }
}

const Film film{24, {
${shots.map((s) => `    {"Beat_${s.shotNumber}", ${s.frames}, stage},`).join("\n")}
}};
`;
      const film: CppMotionGuideProject = {
        slug,
        title: `MV · ${plan.title}`,
        subtitle: `${plan.styleName} · ${plan.bpm} BPM (${plan.shots.length} beat cuts)`,
        bookSource: plan.audioRelPath || `${plan.bpm} BPM Music Blueprint`,
        idea: plan.sunoPrompt,
        locationWeather: plan.styleName,
        subjectsScale: "Music video warrior silhouette + stormy landscape scale",
        fps: 24,
        targetDurationSec: Math.round(plan.durationSec),
        targetEngine: "happywan_higgsfield",
        colorKey: plan.optics.colorGradeId,
        continuityRules: `Lock hero identity and visual mood across ${plan.shots.length} BPM-aligned beats.`,
        visualStyle: plan.styleName,
        audioDesign: plan.sunoPrompt,
        exclusions: "text overlays, watermark, blurry faces",
        consistencyCheck: `Cut boundaries locked to ${plan.bpm} BPM (${plan.barSec}s bars).`,
        shots,
        references: [],
        cppCode,
        updatedAt: new Date().toISOString(),
        linkedEpisodeId: `cpp-guide-${slug}`,
      };
      const saved = saveCppFilm(film);
      return NextResponse.json({ ok: true, film: saved, slug: saved.slug });
    }

    if (action === "build_timeline" && planId) {
      const plan = loadPlans(projectId).find((p) => p.id === planId);
      if (!plan) return NextResponse.json({ ok: false, error: "Music video plan not found" }, { status: 404 });
      const bundle = await getProjectBundle(projectId);
      const nextEpNum = Math.max(10, (bundle?.episodes?.reduce((m, e) => Math.max(m, e.episodeNumber), 0) || 0) + 1);
      const episodeId = `ep-mv-${plan.id}`;
      await upsertEpisode({
        id: episodeId,
        projectId,
        episodeNumber: nextEpNum,
        title: `MV: ${plan.title}`,
        logline: `${plan.styleName} · ${plan.bpm} BPM · ${plan.shots.length} beat-synced cuts`,
        targetDurationSec: Math.round(plan.durationSec),
        chapterIds: [],
        screenplay: plan.shots.map((s) => `[${s.startSec}s-${s.endSec}s · ${s.sectionName}] ${s.videoPrompt}`).join("\n"),
        status: "approved",
      });

      const markers: TimelineMarker[] = plan.sections.map((sec, idx) => ({
        id: `mkmv_${idx}`,
        timeSec: sec.startSec,
        label: `${sec.name} (${sec.energy.toUpperCase()})`,
        color: sec.energy === "drop" || sec.energy === "climax" ? "#C84B31" : sec.energy === "build" ? "#D89A3C" : "#4A6B82",
      }));

      const clips: TimelineClip[] = [];
      if (plan.audioRelPath) {
        clips.push({
          id: `clip_mv_audio_${plan.id}`,
          trackId: "track_music",
          type: "audio",
          name: `${plan.title} (${plan.bpm} BPM)`,
          mediaPath: plan.audioRelPath,
          startSec: 0,
          durationSec: plan.durationSec,
          trimInSec: 0,
          trimOutSec: plan.durationSec,
          sourceDurationSec: plan.durationSec,
          volume: 1.0,
          opacity: 1,
          fadeInSec: 0.3,
          fadeOutSec: 1.5,
          speed: 1,
          color: "#C84B31",
        });
      }

      for (const sh of plan.shots) {
        if (sh.lyricCue) {
          clips.push({
            id: `clip_mv_sub_${sh.shotNumber}`,
            trackId: "track_subs",
            type: "subtitle",
            name: `Beat #${sh.shotNumber}`,
            subtitleText: sh.lyricCue,
            speakerName: plan.title,
            subtitleX: 50,
            subtitleY: 88,
            startSec: sh.startSec,
            durationSec: sh.durationSec,
            trimInSec: 0,
            trimOutSec: sh.durationSec,
            sourceDurationSec: sh.durationSec,
            volume: 1,
            opacity: 1,
            fadeInSec: 0,
            fadeOutSec: 0,
            speed: 1,
          });
        }
      }

      const timeline: TimelineState = {
        episodeId,
        fps: 24,
        tracks: [
          { id: "track_v1", name: "Main Video (Music Cuts)", type: "video", role: "main_video", muted: false, solo: false, locked: false, volume: 1 },
          { id: "track_music", name: "Music Track", type: "audio", role: "music", muted: false, solo: false, locked: false, volume: 1 },
          { id: "track_sfx", name: "FX Risers & Impacts", type: "audio", role: "sfx", muted: false, solo: false, locked: false, volume: 0.85 },
          { id: "track_subs", name: "Kinetic Lyrics", type: "subtitle", role: "subtitles", muted: false, solo: false, locked: false, volume: 1 },
        ],
        clips,
        markers,
        autoDuckMusic: false,
      };
      await saveTimeline(projectId, timeline);
      return NextResponse.json({ ok: true, episodeId });
    }

    // ==================== ANALYZE & PLAN ====================
    const style = MUSIC_VIDEO_STYLES.find((s) => s.id === styleId) || MUSIC_VIDEO_STYLES[0];
    const id = `mvp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let sourceKind: MusicVideoPlan["sourceKind"] = "bpm_blueprint";
    let audioRelPath: string | undefined;
    let audioAbs = "";

    if (uploadedAudio) {
      sourceKind = "upload";
      const ext = path.extname(uploadedAudio.name || ".mp3").toLowerCase();
      const safeExt = [".mp3", ".wav", ".m4a", ".aac", ".flac"].includes(ext) ? ext : ".mp3";
      audioRelPath = path.posix.join("projects", projectId, "music_videos", `${id}_track${safeExt}`);
      audioAbs = path.join(DATA_ROOT, audioRelPath);
      fs.writeFileSync(audioAbs, Buffer.from(await uploadedAudio.arrayBuffer()));
    } else if (projectAudioPath) {
      const clean = projectAudioPath.replace(/^\/api\/media\//, "").replace(/^\/+/, "");
      const rootAbs = path.resolve(DATA_ROOT);
      const abs = path.resolve(rootAbs, clean);
      if (!abs.startsWith(rootAbs + path.sep) || !fs.existsSync(abs)) {
        return NextResponse.json({ ok: false, error: `Audio file not found: ${projectAudioPath}` }, { status: 404 });
      }
      sourceKind = "project_audio";
      audioRelPath = clean;
      audioAbs = abs;
    }

    let durationSec = Math.max(12, Math.min(300, durationOverride || 60));
    let bpm = bpmOverride > 0 ? Math.max(50, Math.min(180, bpmOverride)) : style.defaultBpm;
    let rms200ms: number[] = [];

    if (audioAbs) {
      const env = await analyzeAudioPcmEnvelope(audioAbs);
      durationSec = env.durationSec;
      if (bpmOverride <= 0) bpm = env.estimatedBpm;
      rms200ms = env.rms200ms;
    } else {
      // Synthetic curved energy profile matching intro -> verse -> drop -> climax -> outro
      const pts = Math.round(durationSec / 0.2);
      for (let i = 0; i < pts; i++) {
        const u = i / Math.max(1, pts);
        const val = u < 0.14 ? 0.28 : u < 0.3 ? 0.4 : u < 0.42 ? 0.65 : u < 0.62 ? 0.88 : u < 0.74 ? 0.52 : u < 0.92 ? 0.96 : 0.3;
        rms200ms.push(Number((val + 0.08 * Math.sin(i * 0.7)).toFixed(3)));
      }
    }

    const lyricLines = lyricsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const { sections, shots, barSec, beatSec } = buildBeatSyncedShots(style, durationSec, bpm, rms200ms, lyricLines);
    const planTitle =
      title ||
      (audioRelPath ? path.basename(audioRelPath).replace(/\.\w+$/, "").slice(0, 48) : `${style.name.split("·")[0].trim()} MV`);

    const plan: MusicVideoPlan = {
      id,
      title: planTitle,
      styleId: style.id,
      styleName: style.name,
      sourceKind,
      audioRelPath,
      durationSec,
      bpm,
      barSec,
      beatSec,
      energyCurve: downsampleCurve(rms200ms, 56),
      sections,
      sunoPrompt: style.sunoPrompt,
      lyriaPrompt: style.lyriaPrompt,
      optics: {
        cameraBodyId: style.cameraBodyId,
        lensId: style.lensId,
        focalMm: style.focalMm,
        apertureId: style.apertureId,
        colorGradeId: style.colorGradeId,
        aspectRatio: style.aspectRatio,
      },
      shots,
      createdAt: new Date().toISOString(),
    };

    const next = [plan, ...loadPlans(projectId)];
    savePlans(projectId, next);
    return NextResponse.json({ ok: true, plan, plans: next });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
