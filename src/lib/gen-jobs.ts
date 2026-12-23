import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";
import {
  getProject,
  getSettings,
  listCharacters,
  upsertCharacter,
} from "./db";
import { getProjectSubdir, toRelativeMediaPath } from "./paths";
import { produceShotAssets } from "./pipeline";
import { resolveMfluxCommand } from "./providers/local-mlx-provider";
import { routeImageGeneration } from "./providers/router";
import type { CharacterReferenceSheets } from "./types";

export interface LiveGenJob {
  id: string;
  projectId: string;
  slotKey: string; // e.g. "char:<id>:threeQuarter" or "vid:<shotId>"
  kind: "character_angle" | "shot_video";
  targetLabel: string;
  engine: string;
  model: string;
  resolution: string;
  steps: number;
  prompt: string;
  command?: string;
  status: "queued" | "running" | "completed" | "failed";
  phase: string;
  progressPct: number;
  startedAt: number;
  finishedAt?: number;
  recentLogs: string[];
  outputPath?: string;
  error?: string;
}

interface GlobalStore {
  jobs: LiveGenJob[];
  queueAbort: Map<string, boolean>;
}

const g = globalThis as unknown as { __movietimeGenJobs?: GlobalStore };
function store(): GlobalStore {
  if (!g.__movietimeGenJobs) {
    g.__movietimeGenJobs = {
      jobs: [],
      queueAbort: new Map(),
    };
  }
  return g.__movietimeGenJobs;
}

function stripAnsi(s: string): string {
  return s.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, "").replace(/\r/g, "\n");
}

function pushJobLog(job: LiveGenJob, raw: string) {
  const clean = stripAnsi(raw);
  const lines = clean
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    job.recentLogs.push(line);
    if (job.recentLogs.length > 35) {
      job.recentLogs.shift();
    }
    // Parse live progress from mflux / tqdm / h3 output
    const low = line.toLowerCase();
    if (low.includes("download") || low.includes("fetching")) {
      job.phase = "Downloading model weights...";
    } else if (low.includes("quantiz") || low.includes("loading")) {
      job.phase = "Loading & quantizing MLX weights...";
      job.progressPct = Math.max(job.progressPct, 15);
    } else if (low.includes("vae") || low.includes("decod")) {
      job.phase = "Decoding final image...";
      job.progressPct = Math.max(job.progressPct, 90);
    }
    const pctMatch = line.match(/(\d{1,3})%\|/);
    if (pctMatch) {
      const pct = Math.min(98, Math.max(5, Number(pctMatch[1])));
      job.progressPct = pct;
    }
    const stepMatch = line.match(/(\d+)\s*\/\s*(\d+)/);
    if (stepMatch && Number(stepMatch[2]) > 0 && Number(stepMatch[2]) <= 60) {
      const cur = Number(stepMatch[1]);
      const tot = Number(stepMatch[2]);
      job.phase = `Denoising step ${cur}/${tot}`;
      job.progressPct = Math.min(95, Math.round((cur / tot) * 85) + 10);
    }
  }
}

export function listLiveGenJobs(projectId: string): LiveGenJob[] {
  return store()
    .jobs.filter((j) => j.projectId === projectId)
    .slice(0, 40);
}

export function abortProjectGenQueue(projectId: string) {
  store().queueAbort.set(projectId, true);
}

export function startCharacterAngleJob(opts: {
  projectId: string;
  characterId: string;
  angle: keyof CharacterReferenceSheets;
}): LiveGenJob {
  const s = store();
  const slotKey = `char:${opts.characterId}:${opts.angle}`;
  const existing = s.jobs.find(
    (j) =>
      j.projectId === opts.projectId &&
      j.slotKey === slotKey &&
      (j.status === "running" || j.status === "queued")
  );
  if (existing) return existing;

  const job: LiveGenJob = {
    id: uuidv4(),
    projectId: opts.projectId,
    slotKey,
    kind: "character_angle",
    targetLabel: `${opts.angle} turnaround`,
    engine: "local_mlx",
    model: "z-image-turbo",
    resolution: "1024×576",
    steps: 8,
    prompt: "Preparing continuity prompt...",
    status: "running",
    phase: "Initializing...",
    progressPct: 5,
    startedAt: Date.now(),
    recentLogs: [],
  };
  s.jobs.unshift(job);
  if (s.jobs.length > 80) s.jobs.pop();

  void runCharacterAngleJob(job, opts);
  return job;
}

async function runCharacterAngleJob(
  job: LiveGenJob,
  opts: {
    projectId: string;
    characterId: string;
    angle: keyof CharacterReferenceSheets;
  }
) {
  try {
    const [project, settings, chars] = await Promise.all([
      getProject(opts.projectId),
      getSettings(),
      listCharacters(opts.projectId),
    ]);
    const char = chars.find((c) => c.id === opts.characterId);
    if (!project || !char) {
      throw new Error("Project or character not found.");
    }

    job.targetLabel = `${char.name} · ${opts.angle}`;
    const angleDesc: Record<keyof CharacterReferenceSheets, string> = {
      front: "front-facing portrait",
      threeQuarter: "three-quarter (3/4) angle solo portrait",
      profile: "clean 90-degree side profile solo portrait",
      expressions: "2x2 grid of 4 solo close-up expressions of the exact same single character (calm, intense, sorrowful, resolute), no other people",
      fullBody: "wide full-body head-to-toe standing solo portrait showing full costume and boots",
      actionPose: "dynamic solo action pose in dramatic natural lighting",
    };

    // Strip filmmaking equipment words ("crane", "dolly", "camera", "35mm") so MLX never draws film cranes or cameramen
    const cleanStyle = (project.visualStyleGuide.cinematography || "")
      .replace(/\b(crane|dolly|gimbal|steadicam|camera|tripod|rig|35mm|65mm|anamorphic)\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    const prompt = `Epic live-action mythic fantasy film still, ${angleDesc[opts.angle]} of ${char.name}: ${char.promptDna}. Wardrobe: ${char.wardrobe}. ${cleanStyle}. Solo subject in natural in-world Middle-earth setting, no other people in foreground, no modern objects, no equipment, no text or watermarks.`;
    job.prompt = prompt;

    const provider = settings.capabilityMap.image.provider;
    const contDir = getProjectSubdir(opts.projectId, "continuity");
    fs.mkdirSync(contDir, { recursive: true });

    if (provider === "local_mlx") {
      const cfg = settings.localMedia || {
        mfluxBin: "/Users/te451223/.local/bin/mflux-generate",
        mfluxModel: "z-image-turbo",
        mfluxQuantize: 4 as const,
        h3Bin: "/Users/te451223/Downloads/movie time/local_engines/h3c/h3",
        h3ModelDir: "/Users/te451223/Downloads/movie time/local_engines/MiniMax-H3",
      };
      const model = cfg.mfluxModel || "z-image-turbo";
      const steps = model === "dev" ? 20 : model.includes("turbo") ? 8 : 4;
      const outAbs = path.join(
        contDir,
        `char_${char.id}_${opts.angle}_${Date.now()}.png`
      );
      job.engine = `mflux (${cfg.mfluxQuantize || 4}-bit MLX)`;
      job.model = model;
      job.steps = steps;
      job.resolution = "1024×576";

      const { bin, includeModelFlag, prequantPath } = resolveMfluxCommand(
        cfg.mfluxBin,
        model
      );
      const args: string[] = [];
      if (prequantPath) {
        args.push("--model", prequantPath, "--base-model", "z-image-turbo", "--low-ram", "--mlx-cache-limit-gb", "12");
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
        "1024",
        "--height",
        "576",
        "--steps",
        String(steps),
        "--prompt",
        prompt,
        "--output",
        outAbs
      );
      job.command = `${bin}${
        prequantPath
          ? ` --model z-image-turbo-q4 --low-ram --mlx-cache-limit-gb 12`
          : `${includeModelFlag ? ` --model ${model}` : ""} --quantize ${cfg.mfluxQuantize || 4} --low-ram`
      } --width 1024 --height 576 --steps ${steps} ...`;
      job.phase = "Launching Apple MLX Metal engine...";
      pushJobLog(job, `Command: ${job.command}`);

      await new Promise<void>((resolve, reject) => {
        const child = spawn(bin, args, {
          env: { ...process.env, PYTHONUNBUFFERED: "1" },
        });
        child.stdout.on("data", (d: Buffer) => pushJobLog(job, d.toString()));
        child.stderr.on("data", (d: Buffer) => pushJobLog(job, d.toString()));
        child.on("error", (err) => reject(err));
        child.on("close", (code) => {
          if (code === 0 && fs.existsSync(outAbs)) {
            resolve();
          } else {
            reject(
              new Error(
                `mflux exited with code ${code}. Last log: ${
                  job.recentLogs[job.recentLogs.length - 1] || "none"
                }`
              )
            );
          }
        });
      });

      const rel = toRelativeMediaPath(outAbs);
      await upsertCharacter({
        ...char,
        referenceImages: {
          ...char.referenceImages,
          [opts.angle]: rel,
        },
      });
      job.outputPath = rel;
      job.progressPct = 100;
      job.phase = "Saved to Continuity Bible";
      job.status = "completed";
      job.finishedAt = Date.now();
      return;
    }

    // Fallback to configured router (Gemini Imagen / MCP / Mock)
    job.engine = provider;
    job.phase = `Generating via ${provider}...`;
    const outAbs = path.join(
      contDir,
      `char_${char.id}_${opts.angle}_${Date.now()}.png`
    );
    const res = await routeImageGeneration({
      prompt,
      outputAbsPath: outAbs,
      aspectRatio: "16:9",
      label: `${char.name} · ${opts.angle.toUpperCase()}`,
      subtitle: char.promptDna,
    });
    const rel = toRelativeMediaPath(res.absPath);
    await upsertCharacter({
      ...char,
      referenceImages: {
        ...char.referenceImages,
        [opts.angle]: rel,
      },
    });
    job.outputPath = rel;
    job.progressPct = 100;
    job.phase = "Complete";
    job.status = "completed";
    job.finishedAt = Date.now();
  } catch (err) {
    job.status = "failed";
    job.phase = "Failed";
    job.error = err instanceof Error ? err.message : String(err);
    job.finishedAt = Date.now();
    pushJobLog(job, `ERROR: ${job.error}`);
  }
}

export function startMissingAnglesQueueOnServer(projectId: string) {
  const s = store();
  s.queueAbort.set(projectId, false);
  void (async () => {
    const angles: Array<keyof CharacterReferenceSheets> = [
      "front",
      "threeQuarter",
      "profile",
      "expressions",
      "fullBody",
      "actionPose",
    ];
    const chars = await listCharacters(projectId);
    const isRaster = (p?: string) =>
      Boolean(p && /\.(jpe?g|png|webp)$/i.test(p));

    for (const ch of chars) {
      for (const angle of angles) {
        if (s.queueAbort.get(projectId)) return;
        if (isRaster(ch.referenceImages?.[angle])) continue;
        const job = startCharacterAngleJob({
          projectId,
          characterId: ch.id,
          angle,
        });
        // Wait for this job to finish before starting the next so GPU RAM stays clean
        while (job.status === "running" || job.status === "queued") {
          await new Promise((r) => setTimeout(r, 1000));
        }
        if (job.status === "failed") return;
      }
    }
  })();
}

export function startShotVideoJob(opts: {
  projectId: string;
  shotId: string;
  shotNumber: number;
}): LiveGenJob {
  const s = store();
  const slotKey = `vid:${opts.shotId}`;
  const existing = s.jobs.find(
    (j) =>
      j.projectId === opts.projectId &&
      j.slotKey === slotKey &&
      (j.status === "running" || j.status === "queued")
  );
  if (existing) return existing;

  const job: LiveGenJob = {
    id: uuidv4(),
    projectId: opts.projectId,
    slotKey,
    kind: "shot_video",
    targetLabel: `Shot ${opts.shotNumber} Moving Video`,
    engine: "video-router",
    model: "MiniMax-H3",
    resolution: "864×480",
    steps: 20,
    prompt: `Producing Shot ${opts.shotNumber}...`,
    status: "running",
    phase: "Rendering video + syncing audio...",
    progressPct: 15,
    startedAt: Date.now(),
    recentLogs: [`Started video production for Shot ${opts.shotNumber}`],
  };
  s.jobs.unshift(job);

  void (async () => {
    try {
      const finished = await produceShotAssets(opts.projectId, opts.shotId);
      if (finished.status === "failed") {
        throw new Error(finished.error || "Shot production failed");
      }
      job.outputPath = finished.videoPath;
      job.progressPct = 100;
      job.phase = "Video & Audio Ready";
      job.status = "completed";
      job.finishedAt = Date.now();
    } catch (err) {
      job.status = "failed";
      job.phase = "Failed";
      job.error = err instanceof Error ? err.message : String(err);
      job.finishedAt = Date.now();
      pushJobLog(job, `ERROR: ${job.error}`);
    }
  })();

  return job;
}
