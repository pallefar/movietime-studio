import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import { DATA_ROOT } from "@/lib/paths";
import {
  HIGGSFIELD_CAMERA_PRESETS,
  LOCAL_MODEL_BENCHMARKS,
  PRODUCTION_PROFILES,
  compileCinemaShotPrompt,
} from "@/lib/cinema-presets";

export const runtime = "nodejs";
const execFileAsync = promisify(execFile);

const WORKSPACE_ROOT = path.resolve(DATA_ROOT, "..");
const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");

function resolveWorkerToken(): string {
  const envTok = (process.env.WORKER_API_TOKEN || "").trim();
  if (envTok) return envTok;
  try {
    const envPath = path.join(WORKSPACE_ROOT, ".env");
    if (fs.existsSync(envPath)) {
      for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
        const t = line.trim();
        if (t.startsWith("WORKER_API_TOKEN=")) {
          const v = t.slice("WORKER_API_TOKEN=".length).trim().replace(/^["']|["']$/g, "");
          if (v) return v;
        }
      }
    }
  } catch {}
  try {
    const secPath = path.join(WORKSPACE_ROOT, "companion-gpu-worker", "companion_secrets.json");
    if (fs.existsSync(secPath)) {
      const parsed = JSON.parse(fs.readFileSync(secPath, "utf-8")) as { worker_token?: string };
      if (parsed.worker_token) return String(parsed.worker_token).trim();
    }
  } catch {}
  return "";
}

export async function GET() {
  const token = resolveWorkerToken();
  let workers: Array<Record<string, unknown>> = [];
  let queueStats: Record<string, unknown> = {};
  if (token) {
    try {
      const res = await fetch(`${CLOUD_URL}/api/dashboard`, {
        headers: { Authorization: `Bearer ${token}`, "User-Agent": "MovieTime-LocalStudio/2.10.34" },
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { workers?: Array<Record<string, unknown>>; queueStats?: Record<string, unknown> };
        workers = (data.workers || []).map((w) => ({
          workerId: w.worker_id,
          workerName: w.worker_name,
          backend: w.backend,
          version: w.version,
          busy: Boolean(w.busy),
          lastSeenAt: w.last_seen_at,
          vramTotalMb: w.vram_total_mb,
          ramTotalGb: w.ram_total_gb,
          activeLabel: (w.activeRender as Record<string, unknown> | undefined)?.label || w.active_job || null,
        }));
        queueStats = data.queueStats || {};
      }
    } catch {}
  }

  return NextResponse.json({
    ok: true,
    cameraPresets: HIGGSFIELD_CAMERA_PRESETS,
    profiles: PRODUCTION_PROFILES,
    models: LOCAL_MODEL_BENCHMARKS,
    workers,
    queueStats,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    mode?: "shot_preview" | "episode_plan" | "episode_batch" | "enable_dual_gpu" | "package_plan" | "package_episode";
    prompt?: string;
    cameraPreset?: string;
    focalMm?: number;
    motionIntensity?: number;
    profile?: string;
    jobType?: "image" | "video" | "t2v";
    episodeNumber?: number;
    splits?: "auto" | "1" | "2" | "3";
    shorts?: number;
    score?: string;
    characterNames?: string[];
    voiceMode?: string;
    scorePreset?: string;
    eraGuardrail?: boolean;
  };

  const token = resolveWorkerToken();

  if (body.mode === "package_plan" || body.mode === "package_episode") {
    const ep = Math.max(1, Math.min(20, Number(body.episodeNumber || 6)));
    const splits = String(body.splits || "auto");
    const score = String(body.score || "auto");
    const shorts = typeof body.shorts === "number" ? String(body.shorts) : "-1";
    const pyBin = [
      path.join(WORKSPACE_ROOT, "local_engines/kokoro-venv/bin/python3"),
      "python3",
    ].find((p) => p === "python3" || fs.existsSync(p)) || "python3";

    const dryArgs = [
      path.join(WORKSPACE_ROOT, "scripts", "package_episode.py"),
      "--episode", String(ep),
      "--splits", splits,
      "--score", score,
      "--shorts", shorts,
      "--dry-run",
    ];
    const { stdout } = await execFileAsync(pyBin, dryArgs, { cwd: WORKSPACE_ROOT, timeout: 15_000 });
    const plan = JSON.parse(stdout) as Record<string, unknown>;

    if (body.mode === "package_plan") {
      return NextResponse.json(plan);
    }

    const logDir = path.join(WORKSPACE_ROOT, "exports", "logs");
    fs.mkdirSync(logDir, { recursive: true });
    const logPath = path.join(logDir, `package_ep${ep}_${Date.now()}.log`);
    const outFd = fs.openSync(logPath, "a");
    const fullArgs = dryArgs.filter((a) => a !== "--dry-run");
    fullArgs.push("--check");
    const child = spawn(pyBin, fullArgs, {
      cwd: WORKSPACE_ROOT,
      detached: true,
      stdio: ["ignore", outFd, outFd],
    });
    child.unref();
    fs.closeSync(outFd);

    return NextResponse.json({
      ok: true,
      started: true,
      pid: child.pid,
      logPath: path.relative(WORKSPACE_ROOT, logPath),
      plan,
      message: `Started universal packaging for Part ${ep} (${plan.readyShots}/${plan.totalShots} shots ready · ${Array.isArray(plan.splits) ? plan.splits.length : 1} split(s)).`,
    });
  }

  if (body.mode === "enable_dual_gpu") {
    if (!token) {
      return NextResponse.json({ ok: false, error: "WORKER_API_TOKEN missing" }, { status: 400 });
    }
    const r = await fetch(`${CLOUD_URL}/api/jobs/enable-dual-gpu`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: "{}",
    });
    const d = await r.json();
    return NextResponse.json(d, { status: r.status });
  }

  if (body.mode === "episode_plan") {
    const ep = Math.max(5, Math.min(9, Number(body.episodeNumber || 7)));
    const prof = String(body.profile || "cinema_hybrid");
    const voiceMode = String(body.voiceMode || "multi_cast");
    const scorePreset = String(body.scorePreset || "auto");
    const { stdout } = await execFileAsync(
      "python3",
      [
        path.join(WORKSPACE_ROOT, "scripts", "produce_content.py"),
        "--episode", String(ep),
        "--profile", prof,
        "--voice-mode", voiceMode,
        "--score-preset", scorePreset,
        "--dry-run",
      ],
      { cwd: WORKSPACE_ROOT, timeout: 15_000 }
    );
    return NextResponse.json(JSON.parse(stdout));
  }

  const compiledPrompt = compileCinemaShotPrompt({
    subject: body.prompt || "Mythic First Age fortress courtyard in drifting twilight mist",
    cameraPresetId: body.cameraPreset || "slow_push_in",
    focalMm: body.focalMm,
    intensity: body.motionIntensity,
    characterDna: Array.isArray(body.characterNames) && body.characterNames.length
      ? body.characterNames.join(", ")
      : undefined,
    eraGuardrail: body.eraGuardrail !== false,
  });

  if (!token) {
    return NextResponse.json({
      ok: true,
      offlinePreviewOnly: true,
      projectId,
      compiledPrompt,
      message: "Connect WORKER_API_TOKEN to dispatch directly to your Cloud GPU Fleet.",
    });
  }

  const r = await fetch(`${CLOUD_URL}/api/studio/produce`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      ...body,
      mode: body.mode || "shot_preview",
      prompt: compiledPrompt,
    }),
  });
  const d = await r.json();
  return NextResponse.json({ ...d, compiledPrompt }, { status: r.status });
}
