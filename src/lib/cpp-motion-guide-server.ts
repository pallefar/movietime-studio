import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { v4 as uuidv4 } from "uuid";
import {
  clearEpisodeScenes,
  getProjectBundle,
  listEpisodes,
  saveTimeline,
  upsertEpisode,
  upsertScene,
  upsertShot,
} from "./db";
import {
  compileMotionGuidedPrompt,
  computeShotTimings,
  type CppMotionGuideProject,
  type CppShotSpec,
} from "./cpp-motion-guide";
import { DATA_ROOT } from "./paths";
import { assembleEpisodeTimeline } from "./timeline-utils";
import type { CameraMove, DialogueLine, Shot, ShotType } from "./types";

const execFileAsync = promisify(execFile);

export const WORKSPACE_ROOT = path.resolve(DATA_ROOT, "..");
export const CPP_ENGINE_DIR = path.join(WORKSPACE_ROOT, "local_engines", "cpp-motion-guide");
export const CPP_FILMS_DIR = path.join(CPP_ENGINE_DIR, "films");
export const CPP_RENDERS_DIR = path.join(CPP_ENGINE_DIR, "renders");

const IS_MAC = process.platform === "darwin";
const IS_WIN = process.platform === "win32";

function getPythonBin(): string {
  const candidates = IS_WIN
    ? ["python", "python3"]
    : [
        "/opt/homebrew/bin/python3",
        "/usr/local/bin/python3",
        "/usr/bin/python3",
        "python3",
      ];
  for (const c of candidates) {
    if (c.includes("/") && fs.existsSync(c)) return c;
  }
  return IS_WIN ? "python" : "python3";
}

function getGuideScript(): string {
  return IS_MAC ? "mac_guide.py" : "guide.py";
}

function buildExecEnv(): NodeJS.ProcessEnv {
  const extraPath = IS_WIN
    ? ""
    : "/opt/homebrew/bin:/usr/local/bin:/Users/karstenhome/.local/bin:";
  return {
    ...process.env,
    PATH: `${extraPath}${process.env.PATH || ""}`,
  };
}

export function sanitizeSlug(raw: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  if (!clean || !/^[a-z0-9]/.test(clean)) {
    throw new Error("Film slug must start with a lowercase letter or digit (a-z, 0-9, -, _).");
  }
  return clean;
}

export async function checkCppToolchain(): Promise<{
  ok: boolean;
  platform: string;
  renderer: string;
  details: string;
}> {
  if (!fs.existsSync(CPP_ENGINE_DIR)) {
    return {
      ok: false,
      platform: process.platform,
      renderer: "missing",
      details: `Engine directory not found at ${CPP_ENGINE_DIR}`,
    };
  }
  try {
    const py = getPythonBin();
    const args = IS_MAC ? ["mac_guide.py", "--check"] : ["doctor.py"];
    const { stdout, stderr } = await execFileAsync(py, args, {
      cwd: CPP_ENGINE_DIR,
      env: buildExecEnv(),
      timeout: 30_000,
    });
    const out = `${stdout}\n${stderr}`.trim();
    const renderer = out.toLowerCase().includes("metal")
      ? "Metal (Apple Silicon GPU)"
      : out.toLowerCase().includes("direct3d") || out.toLowerCase().includes("d3d11")
        ? "Direct3D 11 GPU"
        : "CPU";
    return { ok: true, platform: process.platform, renderer, details: out };
  } catch (err) {
    return {
      ok: false,
      platform: process.platform,
      renderer: "unavailable",
      details: err instanceof Error ? err.message : String(err),
    };
  }
}

export function loadCppFilm(slug: string): CppMotionGuideProject | null {
  const safe = sanitizeSlug(slug);
  const dir = path.join(CPP_FILMS_DIR, safe);
  const cppPath = path.join(dir, "film.cpp");
  const metaPath = path.join(dir, "project.json");
  if (!fs.existsSync(cppPath)) return null;
  const cppCode = fs.readFileSync(cppPath, "utf-8");

  if (fs.existsSync(metaPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as CppMotionGuideProject;
      return { ...parsed, slug: safe, cppCode };
    } catch {
      // fall through to default metadata
    }
  }

  return {
    slug: safe,
    title: safe.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    subtitle: "C++ 3D Motion Guide Film",
    bookSource: "Starter Scene",
    idea: `C++ 3D motion guide scene (${safe}).`,
    locationWeather: "Studio greybox environment",
    subjectsScale: "Standard metric scale (1 unit = 1 metre)",
    fps: 24,
    targetDurationSec: 4,
    targetEngine: "happywan_higgsfield",
    colorKey: "Primary subjects in warm tones, set in slate blue, ground in neutral sand.",
    continuityRules: "Keep scale, horizon, and screen direction locked across every cut.",
    visualStyle: "Cinematic 16:9 live-action or painterly Tolkien oil illustration, natural lighting.",
    audioDesign: "Atmospheric soundscape matching each beat.",
    exclusions: "No greybox shapes, no marker colours, no text overlays or black bars.",
    consistencyCheck: "Preserve character identity, screen position, and exact cut timings from @video1.",
    shots: [
      {
        shotNumber: 1,
        name: "Shot 1",
        frames: 48,
        lensMm: 35,
        cameraPosition: "Eye level",
        cameraMove: "Tracking",
        action: "Blocking action from film.cpp",
        viewerLearns: "Establishes scene geometry and motion.",
        dialogue: [],
      },
    ],
    references: [],
    cppCode,
    updatedAt: new Date().toISOString(),
  };
}

export function listCppFilms(): CppMotionGuideProject[] {
  if (!fs.existsSync(CPP_FILMS_DIR)) return [];
  const entries = fs.readdirSync(CPP_FILMS_DIR, { withFileTypes: true });
  const list: CppMotionGuideProject[] = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    try {
      const film = loadCppFilm(e.name);
      if (film) list.push(film);
    } catch {
      // skip invalid folder
    }
  }
  return list.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
}

export function saveCppFilm(project: CppMotionGuideProject): CppMotionGuideProject {
  const safe = sanitizeSlug(project.slug);
  const dir = path.join(CPP_FILMS_DIR, safe);
  fs.mkdirSync(dir, { recursive: true });
  const updated: CppMotionGuideProject = {
    ...project,
    slug: safe,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, "film.cpp"), updated.cppCode, "utf-8");
  const metaToSave = { ...updated };
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(metaToSave, null, 2), "utf-8");
  return updated;
}

function getProjectMotionGuideDir(projectId: string, slug: string): {
  absDir: string;
  relDir: string;
} {
  const relDir = path.posix.join("projects", projectId, "motion_guides", slug);
  const absDir = path.join(DATA_ROOT, "projects", projectId, "motion_guides", slug);
  fs.mkdirSync(absDir, { recursive: true });
  return { absDir, relDir };
}

function parseRenderSummary(stdout: string): { renderer: string; exportSec: number; totalFrames: number } {
  // e.g. "Metal / Apple M5 Max | 480 frames | 1.920 s from launch to MP4 | /path/to/mp4"
  const m = stdout.match(/([^|\n]+?)\s*\|\s*(\d+)\s+frames\s*\|\s*([\d.]+)\s*s\s+from launch to MP4/i);
  if (m) {
    return {
      renderer: m[1].trim(),
      totalFrames: Number(m[2]),
      exportSec: Number(m[3]),
    };
  }
  return { renderer: IS_MAC ? "Metal" : "Direct3D 11", exportSec: 0, totalFrames: 0 };
}

export async function renderCppFilm(
  projectId: string,
  slug: string,
  opts?: { includeWireframe?: boolean; includePerShot?: boolean }
): Promise<{ project: CppMotionGuideProject; log: string }> {
  const safe = sanitizeSlug(slug);
  const film = loadCppFilm(safe);
  if (!film) throw new Error(`C++ film '${safe}' not found.`);

  const py = getPythonBin();
  const script = getGuideScript();
  const { absDir, relDir } = getProjectMotionGuideDir(projectId, safe);

  // 1. Render full shaded 1080p MP4
  const { stdout, stderr } = await execFileAsync(py, [script, safe], {
    cwd: CPP_ENGINE_DIR,
    env: buildExecEnv(),
    timeout: 180_000,
  });
  const logs: string[] = [stdout.trim(), stderr.trim()].filter(Boolean);
  const summary = parseRenderSummary(stdout);

  const srcFull = path.join(CPP_RENDERS_DIR, safe, `${safe}-guide.mp4`);
  if (!fs.existsSync(srcFull)) {
    throw new Error(`Expected render output missing at ${srcFull}. Output:\n${logs.join("\n")}`);
  }
  const dstFull = path.join(absDir, `${safe}-guide.mp4`);
  fs.copyFileSync(srcFull, dstFull);
  const fullVideoPath = path.posix.join(relDir, `${safe}-guide.mp4`);

  // 2. Optional wireframe pass
  let wireVideoPath: string | undefined;
  if (opts?.includeWireframe) {
    try {
      const wRes = await execFileAsync(py, [script, safe, "--pass", "wire"], {
        cwd: CPP_ENGINE_DIR,
        env: buildExecEnv(),
        timeout: 180_000,
      });
      logs.push(wRes.stdout.trim());
      const srcWire = path.join(CPP_RENDERS_DIR, safe, `${safe}-wire.mp4`);
      if (fs.existsSync(srcWire)) {
        fs.copyFileSync(srcWire, path.join(absDir, `${safe}-wire.mp4`));
        wireVideoPath = path.posix.join(relDir, `${safe}-wire.mp4`);
      }
    } catch (e) {
      logs.push(`[WARN] Wireframe pass skipped: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // 3. Render individual per-shot clips in parallel (3x faster!) so Video Editor has exact editable cuts
  const updatedShots: CppShotSpec[] = [...film.shots];
  if (opts?.includePerShot !== false && updatedShots.length > 0) {
    const shotResults = await Promise.all(
      updatedShots.map(async (sh, i) => {
        const shotNum = i + 1;
        const sRes = await execFileAsync(py, [script, safe, "--shot", String(shotNum)], {
          cwd: CPP_ENGINE_DIR,
          env: buildExecEnv(),
          timeout: 90_000,
        });
        const candidates = [
          path.join(CPP_RENDERS_DIR, safe, `${safe}-guide-shot${String(shotNum).padStart(2, "0")}.mp4`),
          path.join(CPP_RENDERS_DIR, safe, `${safe}-guide-shot${shotNum}.mp4`),
          path.join(CPP_RENDERS_DIR, safe, `${safe}-shot-${String(shotNum).padStart(2, "0")}.mp4`),
          path.join(CPP_RENDERS_DIR, safe, `${safe}-shot-${shotNum}.mp4`),
        ];
        const found = candidates.find((p) => fs.existsSync(p));
        let videoPath = sh.videoPath;
        if (found) {
          const destName = `shot_${String(shotNum).padStart(2, "0")}.mp4`;
          fs.copyFileSync(found, path.join(absDir, destName));
          videoPath = path.posix.join(relDir, destName);
        }
        return { i, videoPath, stdout: sRes.stdout.trim() };
      })
    );
    for (const r of shotResults) {
      logs.push(r.stdout);
      updatedShots[r.i] = { ...updatedShots[r.i], videoPath: r.videoPath };
    }
  }

  const fps = film.fps || 24;
  const totalFrames = summary.totalFrames || updatedShots.reduce((a, s) => a + s.frames, 0);
  const updated: CppMotionGuideProject = saveCppFilm({
    ...film,
    shots: updatedShots,
    lastRender: {
      renderer: summary.renderer,
      exportSec: summary.exportSec,
      totalFrames,
      fps,
      durationSec: Number((totalFrames / fps).toFixed(3)),
      fullVideoPath,
      wireVideoPath,
      renderedAt: new Date().toISOString(),
    },
  });

  return { project: updated, log: logs.join("\n") };
}

export async function renderSingleCppShot(
  projectId: string,
  slug: string,
  shotNumber: number
): Promise<{ project: CppMotionGuideProject; videoPath: string; log: string }> {
  const safe = sanitizeSlug(slug);
  const film = loadCppFilm(safe);
  if (!film) throw new Error(`C++ film '${safe}' not found.`);

  const py = getPythonBin();
  const script = getGuideScript();
  const { absDir, relDir } = getProjectMotionGuideDir(projectId, safe);

  const { stdout, stderr } = await execFileAsync(
    py,
    [script, safe, "--shot", String(shotNumber)],
    { cwd: CPP_ENGINE_DIR, env: buildExecEnv(), timeout: 90_000 }
  );

  const candidates = [
    path.join(CPP_RENDERS_DIR, safe, `${safe}-guide-shot${String(shotNumber).padStart(2, "0")}.mp4`),
    path.join(CPP_RENDERS_DIR, safe, `${safe}-guide-shot${shotNumber}.mp4`),
    path.join(CPP_RENDERS_DIR, safe, `${safe}-shot-${String(shotNumber).padStart(2, "0")}.mp4`),
    path.join(CPP_RENDERS_DIR, safe, `${safe}-shot-${shotNumber}.mp4`),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error(`Shot ${shotNumber} MP4 not found after render. Output:\n${stdout}\n${stderr}`);
  }

  const destName = `shot_${String(shotNumber).padStart(2, "0")}.mp4`;
  fs.copyFileSync(found, path.join(absDir, destName));
  const videoPath = path.posix.join(relDir, destName);

  const updatedShots = film.shots.map((s) =>
    s.shotNumber === shotNumber ? { ...s, videoPath } : s
  );
  const updated = saveCppFilm({ ...film, shots: updatedShots });
  return { project: updated, videoPath, log: `${stdout}\n${stderr}`.trim() };
}

async function synthesizeDialogueWav(
  text: string,
  speaker: string,
  role: "narrator" | "character",
  outWavAbs: string,
  voiceHint?: string
): Promise<number> {
  const cleanText = text.trim();
  if (!cleanText) return 0;

  // Gentle pronunciation hints strictly for TTS synthesis (preserves Tolkien UI spelling)
  const ttsText = cleanText
    .replace(/\bTúrin\b/g, "Toorin")
    .replace(/\bHúrin\b/g, "Hoorin")
    .replace(/\bGlaurung\b/g, "Glowrung");

  const low = speaker.toLowerCase();
  const isDarkDragon =
    low.includes("morgoth") ||
    low.includes("glaurung") ||
    low.includes("sauron") ||
    low.includes("dragon");
  const isFemaleElf =
    low.includes("lúthien") ||
    low.includes("luthien") ||
    low.includes("morwen") ||
    low.includes("finduilas") ||
    low.includes("nienor") ||
    low.includes("galadriel");

  const edgeTtsBin = path.join(
    WORKSPACE_ROOT,
    "companion-gpu-worker",
    ".venv",
    IS_WIN ? "Scripts" : "bin",
    IS_WIN ? "edge-tts.exe" : "edge-tts"
  );

  // 1. Primary: Microsoft Neural TTS via companion venv edge-tts (rich distinct cinema voices)
  if (fs.existsSync(edgeTtsBin)) {
    let neuralVoice = "en-GB-RyanNeural";
    let neuralRate = "+4%";
    let neuralPitch = "-2Hz";
    let dspFilter = "equalizer=f=2400:t=q:w=1.3:g=2.5,aecho=0.9:0.9:26:0.16,loudnorm=I=-15:TP=-1.5:LRA=11";

    if (voiceHint && voiceHint.includes("Neural")) {
      neuralVoice = voiceHint;
    } else if (role === "narrator") {
      neuralVoice = "en-GB-ThomasNeural";
      neuralRate = "-4%";
      neuralPitch = "-3Hz";
      dspFilter = "equalizer=f=130:t=q:w=1.2:g=2.5,loudnorm=I=-15:TP=-1.5:LRA=11";
    } else if (isDarkDragon) {
      neuralVoice = "en-US-ChristopherNeural";
      neuralRate = "-14%";
      neuralPitch = "-14Hz";
      dspFilter =
        "aresample=48000,asetrate=48000*0.80,aresample=48000,atempo=1.22,lowshelf=g=7:f=110,highshelf=g=-2:f=4500,aecho=0.85:0.88:55|105:0.38|0.22,loudnorm=I=-14.5:TP=-1.5:LRA=11";
    } else if (isFemaleElf) {
      neuralVoice = "en-GB-SoniaNeural";
      neuralRate = "+0%";
      neuralPitch = "+2Hz";
      dspFilter = "highpass=f=200,lowpass=f=5200,aecho=0.82:0.86:85|170:0.40|0.24,loudnorm=I=-15.5:TP=-1.5:LRA=11";
    }

    const tmpMp3 = `${outWavAbs}.edge.mp3`;
    try {
      await execFileAsync(
        edgeTtsBin,
        [
          "--voice",
          neuralVoice,
          `--rate=${neuralRate}`,
          `--pitch=${neuralPitch}`,
          "--text",
          ttsText,
          "--write-media",
          tmpMp3,
        ],
        { env: buildExecEnv(), timeout: 30_000 }
      );
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-i",
          tmpMp3,
          "-af",
          dspFilter,
          "-ar",
          "48000",
          "-ac",
          "2",
          "-c:a",
          "pcm_s16le",
          outWavAbs,
        ],
        { env: buildExecEnv(), timeout: 30_000 }
      );
      fs.rmSync(tmpMp3, { force: true });
      const { stdout } = await execFileAsync(
        "ffprobe",
        ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", outWavAbs],
        { env: buildExecEnv(), timeout: 10_000 }
      );
      const dur = Number.parseFloat(stdout.trim());
      return Number.isFinite(dur) && dur > 0 ? Number(dur.toFixed(2)) : 2.0;
    } catch {
      fs.rmSync(tmpMp3, { force: true });
    }
  }

  // 2. Offline Fallback: macOS `say` (installed voices + safe 48kHz resample before asetrate) or Windows SAPI
  let voice = voiceHint && !voiceHint.includes("Neural") ? voiceHint : "Daniel";
  if (!voiceHint || voiceHint.includes("Neural")) {
    if (role === "narrator") voice = "Daniel";
    else if (isDarkDragon) voice = "Reed (English (UK))";
    else if (isFemaleElf) voice = "Moira (English (Ireland))";
    else voice = "Daniel";
  }

  const tmpAiff = `${outWavAbs}.aiff`;
  try {
    if (IS_MAC) {
      const rate = role === "narrator" ? "185" : isDarkDragon ? "158" : "195";
      try {
        await execFileAsync("say", ["-v", voice, "-r", rate, "-o", tmpAiff, ttsText], {
          env: buildExecEnv(),
          timeout: 30_000,
        });
      } catch {
        await execFileAsync("say", ["-r", rate, "-o", tmpAiff, ttsText], {
          env: buildExecEnv(),
          timeout: 30_000,
        });
      }
      const fallbackAf = isDarkDragon
        ? "aresample=48000,asetrate=48000*0.80,aresample=48000,atempo=1.22,lowshelf=g=7:f=110,aecho=0.85:0.88:55|105:0.38|0.22,loudnorm=I=-14.5:TP=-1.5:LRA=11"
        : "loudnorm=I=-15:TP=-1.5:LRA=11";
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-i",
          tmpAiff,
          "-af",
          fallbackAf,
          "-ar",
          "48000",
          "-ac",
          "2",
          "-c:a",
          "pcm_s16le",
          outWavAbs,
        ],
        { env: buildExecEnv(), timeout: 30_000 }
      );
      fs.rmSync(tmpAiff, { force: true });

      const { stdout } = await execFileAsync(
        "ffprobe",
        ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", outWavAbs],
        { env: buildExecEnv(), timeout: 10_000 }
      );
      const dur = Number.parseFloat(stdout.trim());
      return Number.isFinite(dur) && dur > 0 ? Number(dur.toFixed(2)) : 2.0;
    } else if (IS_WIN) {
      // Native Windows PowerShell SAPI SpeechSynthesizer -> 44.1kHz stereo WAV via ffmpeg
      const safeText = cleanText.replace(/'/g, "''");
      const rawWav = `${outWavAbs}.raw.wav`;
      const psCmd = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = 1; $s.SetOutputToWaveFile('${rawWav.replace(/'/g, "''")}'); $s.Speak('${safeText}'); $s.Dispose();`;
      await execFileAsync("powershell", ["-NoProfile", "-Command", psCmd], {
        env: buildExecEnv(),
        timeout: 30_000,
      });
      await execFileAsync(
        "ffmpeg",
        ["-y", "-i", rawWav, "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", outWavAbs],
        { env: buildExecEnv(), timeout: 30_000 }
      );
      fs.rmSync(rawWav, { force: true });
      const { stdout } = await execFileAsync(
        "ffprobe",
        ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", outWavAbs],
        { env: buildExecEnv(), timeout: 10_000 }
      );
      const dur = Number.parseFloat(stdout.trim());
      return Number.isFinite(dur) && dur > 0 ? Number(dur.toFixed(2)) : 2.0;
    }
  } catch {
    fs.rmSync(tmpAiff, { force: true });
  }
  return 0;
}

function inferShotType(lensMm: number): ShotType {
  if (lensMm >= 85) return "Close-Up";
  if (lensMm >= 50) return "Medium";
  if (lensMm <= 24) return "Wide";
  return "Tracking";
}

function inferCameraMove(move: string): CameraMove {
  const low = move.toLowerCase();
  if (low.includes("lock") || low.includes("still") || low.includes("static")) return "Static";
  if (low.includes("pull")) return "Pull Out";
  if (low.includes("push") || low.includes("creep")) return "Push In";
  if (low.includes("crane") || low.includes("rise") || low.includes("tilt")) return "Crane";
  if (low.includes("hand")) return "Handheld";
  if (low.includes("pan")) return "Slow Pan";
  return "Dolly Track";
}

/**
 * Syncs a rendered C++ 3D Motion Guide + synthesized narration/dialogue directly
 * into a MovieTime Studio Episode + Pro NLE Timeline so the user can watch, scrub,
 * and edit the 20s C++ blocking + audio in 07 Timeline before generating final AI video!
 */
export async function syncCppFilmToVideoEditor(
  projectId: string,
  slug: string
): Promise<{
  project: CppMotionGuideProject;
  episodeId: string;
  bundle: Awaited<ReturnType<typeof getProjectBundle>>;
}> {
  const safe = sanitizeSlug(slug);
  let film = loadCppFilm(safe);
  if (!film) throw new Error(`C++ film '${safe}' not found.`);

  // Ensure per-shot MP4s exist
  const needsRender = !film.lastRender?.fullVideoPath || film.shots.some((s) => !s.videoPath);
  if (needsRender) {
    const rendered = await renderCppFilm(projectId, safe, { includePerShot: true });
    film = rendered.project;
  }

  const { absDir, relDir } = getProjectMotionGuideDir(projectId, safe);
  const audioDirAbs = path.join(absDir, "audio");
  fs.mkdirSync(audioDirAbs, { recursive: true });

  const existingEps = await listEpisodes(projectId);
  const episodeId = film.linkedEpisodeId || `cpp-guide-${safe}`;
  const existingEp = existingEps.find((e) => e.id === episodeId);
  const nextEpNum = existingEp
    ? existingEp.episodeNumber
    : Math.max(90, ...existingEps.map((e) => e.episodeNumber + 1));

  const fps = film.fps || 24;
  const timed = computeShotTimings(film.shots, fps);
  const totalSec = Number((timed.reduce((a, s) => a + s.frames, 0) / fps).toFixed(2));
  const fullCompiledPrompt = compileMotionGuidedPrompt(film);

  await upsertEpisode({
    id: episodeId,
    projectId,
    episodeNumber: nextEpNum,
    title: `C++ Motion Guide · ${film.title}`,
    logline: film.idea,
    targetDurationSec: Math.round(totalSec),
    chapterIds: [],
    screenplay: fullCompiledPrompt,
    status: "draft",
  });

  await clearEpisodeScenes(episodeId);

  const sceneId = `cpp-scene-${safe}-01`;
  await upsertScene({
    id: sceneId,
    episodeId,
    projectId,
    sceneNumber: 1,
    heading: `${film.title} — C++ 3D Motion Guide (${totalSec}s @ ${fps}fps)`,
    summary: film.idea,
    mood: film.locationWeather,
    musicCue: film.audioDesign,
  });

  const dbShots: Shot[] = [];
  const updatedCppShots: CppShotSpec[] = [];

  for (const sh of timed) {
    const dlgLines: DialogueLine[] = [];
    const updatedCueList = [];

    for (let di = 0; di < sh.dialogue.length; di++) {
      const cue = sh.dialogue[di];
      const wavName = `shot_${String(sh.shotNumber).padStart(2, "0")}_dlg_${di + 1}.wav`;
      const wavAbs = path.join(audioDirAbs, wavName);
      const wavRel = path.posix.join(relDir, "audio", wavName);

      const durSec = await synthesizeDialogueWav(
        cue.text,
        cue.speaker,
        cue.role,
        wavAbs,
        cue.voiceHint
      );

      const hasWav = fs.existsSync(wavAbs) && fs.statSync(wavAbs).size > 100;
      dlgLines.push({
        id: cue.id || uuidv4(),
        characterName: cue.speaker,
        text: cue.text,
        audioPath: hasWav ? wavRel : undefined,
        durationSec: hasWav ? durSec : undefined,
      });
      updatedCueList.push({
        ...cue,
        audioPath: hasWav ? wavRel : cue.audioPath,
        durationSec: hasWav ? durSec : cue.durationSec,
      });
    }

    const shotObj: Shot = {
      id: `cpp-shot-${safe}-${String(sh.shotNumber).padStart(2, "0")}`,
      sceneId,
      episodeId,
      projectId,
      shotNumber: sh.shotNumber,
      shotType: inferShotType(sh.lensMm),
      cameraMove: inferCameraMove(sh.cameraMove),
      durationSec: sh.durationSec,
      actionPrompt: `[C++ 3D MOTION GUIDE · ${sh.name} · ${sh.lensMm}mm] ${sh.action}`,
      compiledPrompt: `${sh.action} (${sh.lensMm}mm, ${sh.cameraMove}). ${film.visualStyle}`,
      characterIds: [],
      propIds: [],
      motionControl: {
        cameraPath: "Tracking Right",
        motionIntensity: 7,
        subjectAction: sh.dialogue.length > 0 ? "Dialogue Performance" : "Sword / Combat Choreography",
        lensFocalMm: sh.lensMm >= 85 ? 85 : sh.lensMm >= 50 ? 50 : sh.lensMm <= 24 ? 24 : 35,
        fps: 24,
        seedLock: true,
        lipSyncMode: sh.dialogue.some((d) => d.role === "character") ? "dialogue" : "narrator_offscreen",
      },
      dialogue: dlgLines,
      sfxPrompt: sh.sfxCue || film.audioDesign,
      videoPath: sh.videoPath || film.lastRender?.fullVideoPath,
      proxyPath: sh.videoPath || film.lastRender?.fullVideoPath,
      status: "ready",
    };

    await upsertShot(shotObj);
    dbShots.push(shotObj);
    updatedCppShots.push({
      ...sh,
      dialogue: updatedCueList,
    });
  }

  // Assemble Pro NLE Timeline with clean hard cuts matching the C++ 24fps guide
  const timeline = assembleEpisodeTimeline(episodeId, dbShots);
  timeline.fps = fps;
  timeline.clips = timeline.clips.map((c) =>
    c.type === "video"
      ? {
          ...c,
          transitionIn: undefined,
          transitionOut: undefined,
          fadeInSec: 0,
          fadeOutSec: 0,
          color: "#7c3aed",
        }
      : c
  );
  await saveTimeline(projectId, timeline);

  const savedFilm = saveCppFilm({
    ...film,
    linkedEpisodeId: episodeId,
    shots: updatedCppShots,
  });

  const bundle = await getProjectBundle(projectId);
  return { project: savedFilm, episodeId, bundle };
}

/**
 * Stitches multiple C++ 3D Motion Guide scenes in order into a single Full Movie / Series Episode
 * in MovieTime Studio's Pro NLE Video Editor (07 Timeline).
 */
export async function stitchCppScenesToVideoEditor(
  projectId: string,
  slugs: string[],
  sequenceTitle: string
): Promise<{
  episodeId: string;
  totalShots: number;
  totalDurationSec: number;
  bundle: Awaited<ReturnType<typeof getProjectBundle>>;
}> {
  if (!slugs.length) throw new Error("Select at least one C++ scene to stitch.");
  const cleanSlugs = slugs.map(sanitizeSlug);
  const seqKey = cleanSlugs.join("_").slice(0, 40);
  const episodeId = `cpp-seq-${seqKey}`;

  const existingEps = await listEpisodes(projectId);
  const existingEp = existingEps.find((e) => e.id === episodeId);
  const nextEpNum = existingEp
    ? existingEp.episodeNumber
    : Math.max(95, ...existingEps.map((e) => e.episodeNumber + 1));

  const allDbShots: Shot[] = [];
  const screenplayParts: string[] = [];
  let runningShotNum = 1;
  let totalSec = 0;

  await upsertEpisode({
    id: episodeId,
    projectId,
    episodeNumber: nextEpNum,
    title: sequenceTitle.trim() || `C++ Motion Sequence (${cleanSlugs.length} Scenes)`,
    logline: `Multi-scene C++ 3D Motion Guide sequence combining: ${cleanSlugs.join(", ")}`,
    targetDurationSec: 60,
    chapterIds: [],
    screenplay: "",
    status: "draft",
  });
  await clearEpisodeScenes(episodeId);

  for (let si = 0; si < cleanSlugs.length; si++) {
    const slug = cleanSlugs[si];
    let film = loadCppFilm(slug);
    if (!film) continue;
    if (!film.lastRender?.fullVideoPath || film.shots.some((s) => !s.videoPath)) {
      const rendered = await renderCppFilm(projectId, slug, { includePerShot: true });
      film = rendered.project;
    }

    const { absDir, relDir } = getProjectMotionGuideDir(projectId, slug);
    const audioDirAbs = path.join(absDir, "audio");
    fs.mkdirSync(audioDirAbs, { recursive: true });

    const sceneId = `cpp-seq-scene-${seqKey}-${String(si + 1).padStart(2, "0")}`;
    const fps = film.fps || 24;
    const timed = computeShotTimings(film.shots, fps);
    screenplayParts.push(`=== SCENE ${si + 1}: ${film.title} ===\n${compileMotionGuidedPrompt(film)}`);

    await upsertScene({
      id: sceneId,
      episodeId,
      projectId,
      sceneNumber: si + 1,
      heading: `Scene ${si + 1} · ${film.title}`,
      summary: film.idea,
      mood: film.locationWeather,
      musicCue: film.audioDesign,
    });

    for (const sh of timed) {
      const dlgLines: DialogueLine[] = [];
      for (let di = 0; di < sh.dialogue.length; di++) {
        const cue = sh.dialogue[di];
        const wavName = `shot_${String(sh.shotNumber).padStart(2, "0")}_dlg_${di + 1}.wav`;
        const wavAbs = path.join(audioDirAbs, wavName);
        const wavRel = path.posix.join(relDir, "audio", wavName);
        let durSec = cue.durationSec || 0;
        if (!fs.existsSync(wavAbs)) {
          durSec = await synthesizeDialogueWav(cue.text, cue.speaker, cue.role, wavAbs, cue.voiceHint);
        }
        const hasWav = fs.existsSync(wavAbs) && fs.statSync(wavAbs).size > 100;
        dlgLines.push({
          id: cue.id || uuidv4(),
          characterName: cue.speaker,
          text: cue.text,
          audioPath: hasWav ? wavRel : undefined,
          durationSec: hasWav ? durSec || 2.0 : undefined,
        });
      }

      const shotObj: Shot = {
        id: `cpp-seq-shot-${seqKey}-${String(runningShotNum).padStart(3, "0")}`,
        sceneId,
        episodeId,
        projectId,
        shotNumber: runningShotNum++,
        shotType: inferShotType(sh.lensMm),
        cameraMove: inferCameraMove(sh.cameraMove),
        durationSec: sh.durationSec,
        actionPrompt: `[Scene ${si + 1} · ${sh.name} · ${sh.lensMm}mm] ${sh.action}`,
        compiledPrompt: `${sh.action} (${sh.lensMm}mm, ${sh.cameraMove}). ${film.visualStyle}`,
        characterIds: [],
        propIds: [],
        dialogue: dlgLines,
        sfxPrompt: sh.sfxCue || film.audioDesign,
        videoPath: sh.videoPath || film.lastRender?.fullVideoPath,
        proxyPath: sh.videoPath || film.lastRender?.fullVideoPath,
        status: "ready",
      };
      await upsertShot(shotObj);
      allDbShots.push(shotObj);
      totalSec += sh.durationSec;
    }
  }

  await upsertEpisode({
    id: episodeId,
    projectId,
    episodeNumber: nextEpNum,
    title: sequenceTitle.trim() || `C++ Motion Sequence (${cleanSlugs.length} Scenes)`,
    logline: `Multi-scene C++ 3D Motion Guide sequence (${Math.round(totalSec)}s, ${allDbShots.length} shots)`,
    targetDurationSec: Math.round(totalSec),
    chapterIds: [],
    screenplay: screenplayParts.join("\n\n"),
    status: "draft",
  });

  const timeline = assembleEpisodeTimeline(episodeId, allDbShots);
  timeline.fps = 24;
  timeline.clips = timeline.clips.map((c) =>
    c.type === "video"
      ? { ...c, transitionIn: undefined, transitionOut: undefined, fadeInSec: 0, fadeOutSec: 0, color: "#7c3aed" }
      : c
  );
  await saveTimeline(projectId, timeline);

  const bundle = await getProjectBundle(projectId);
  return {
    episodeId,
    totalShots: allDbShots.length,
    totalDurationSec: Number(totalSec.toFixed(2)),
    bundle,
  };
}
