import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";
import {
  bulkPatchShots,
  getProject,
  getShot,
  listEpisodes,
} from "@/lib/db";
import { DATA_ROOT, toRelativeMediaPath } from "@/lib/paths";
import type { MotionControlConfig, Shot } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);
const WORKSPACE_ROOT = path.resolve(DATA_ROOT, "..");

function resolveFfmpegBin(): string {
  const candidates = [
    path.join(WORKSPACE_ROOT, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
    path.join(WORKSPACE_ROOT, "local_engines", "ltx-2-mlx", ".venv", "bin", "ffmpeg"),
    "ffmpeg",
  ];
  return candidates.find((p) => p === "ffmpeg" || fs.existsSync(p)) || "ffmpeg";
}

function listBeatFiles(projectId: string, shotId: string) {
  const beatDir = path.join(DATA_ROOT, "projects", projectId, "videos", "beats", shotId);
  if (!fs.existsSync(beatDir)) return [];
  const entries = fs
    .readdirSync(beatDir)
    .filter((n) => /^beat_\d+\.mp4$/i.test(n))
    .map((n) => {
      const m = n.match(/^beat_(\d+)\.mp4$/i);
      const abs = path.join(beatDir, n);
      const st = fs.statSync(abs);
      return {
        index: Number(m?.[1] || 0),
        filename: n,
        relPath: toRelativeMediaPath(abs),
        sizeKb: Math.round(st.size / 1024),
        updatedAt: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => a.index - b.index);
  return entries;
}

async function ensureFilmstrip(projectId: string, shot: Shot): Promise<string | null> {
  const srcRel = shot.proxyPath || shot.videoPath;
  if (!srcRel) return null;
  const srcAbs = path.join(DATA_ROOT, srcRel);
  if (!fs.existsSync(srcAbs)) return null;

  const beatDir = path.join(DATA_ROOT, "projects", projectId, "videos", "beats", shot.id);
  fs.mkdirSync(beatDir, { recursive: true });
  const stripAbs = path.join(beatDir, "filmstrip.jpg");

  const srcMtime = fs.statSync(srcAbs).mtimeMs;
  if (fs.existsSync(stripAbs) && fs.statSync(stripAbs).size > 2000 && fs.statSync(stripAbs).mtimeMs >= srcMtime) {
    return toRelativeMediaPath(stripAbs);
  }

  const ffmpeg = resolveFfmpegBin();
  const tmpAbs = `${stripAbs}.tmp.${process.pid}.jpg`;
  try {
    await execFileAsync(
      ffmpeg,
      [
        "-y", "-hide_banner", "-loglevel", "error",
        "-i", srcAbs,
        "-vf", "fps=1,scale=480:270:force_original_aspect_ratio=decrease,pad=480:270:(ow-iw)/2:(oh-ih)/2:color=0x07080B,tile=2x2",
        "-frames:v", "1", "-q:v", "3",
        tmpAbs,
      ],
      { timeout: 20_000 }
    );
    if (fs.existsSync(tmpAbs) && fs.statSync(tmpAbs).size > 1500) {
      fs.renameSync(tmpAbs, stripAbs);
      return toRelativeMediaPath(stripAbs);
    }
  } catch {
    try {
      if (fs.existsSync(tmpAbs)) fs.unlinkSync(tmpAbs);
    } catch {}
  }
  return null;
}

async function detectReachableLocalWorker(preferred?: string): Promise<string | null> {
  const candidates = [
    preferred,
    process.env.COMPANION_URL,
    "http://127.0.0.1:8789",
    "http://192.168.1.206:8789",
  ].filter((u): u is string => Boolean(u && u.trim()));

  for (const url of candidates) {
    try {
      const res = await fetch(`${url.replace(/\/+$/, "")}/health`, {
        signal: AbortSignal.timeout(2500),
        cache: "no-store",
      });
      if (res.ok) {
        const j = (await res.json()) as { ok?: boolean };
        if (j.ok) return url.replace(/\/+$/, "");
      }
    } catch {}
  }
  return null;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await context.params;
  const url = new URL(req.url);
  const shotId = url.searchParams.get("shotId");
  if (!shotId) {
    return NextResponse.json({ error: "shotId query parameter is required" }, { status: 400 });
  }

  const shot = await getShot(shotId);
  if (!shot || shot.projectId !== projectId) {
    return NextResponse.json({ error: "Shot not found" }, { status: 404 });
  }

  const beats = listBeatFiles(projectId, shotId);
  const filmstripPath = await ensureFilmstrip(projectId, shot);

  return NextResponse.json({
    ok: true,
    shot,
    beats,
    filmstripPath,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await context.params;
  const project = await getProject(projectId);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: "reroll_beat" | "bulk_patch";
    shotId?: string;
    beatIndex?: number;
    seed?: number;
    workerUrl?: string;
    shotIds?: string[];
    patch?: {
      shotType?: Shot["shotType"];
      cameraMove?: Shot["cameraMove"];
      status?: Shot["status"];
      motionControl?: Partial<MotionControlConfig>;
    };
  };

  if (body.action === "bulk_patch") {
    const shotIds = Array.isArray(body.shotIds) ? body.shotIds.filter(Boolean) : [];
    if (shotIds.length === 0) {
      return NextResponse.json({ error: "shotIds must be a non-empty array" }, { status: 400 });
    }
    const updatedShots = await bulkPatchShots(projectId, shotIds, body.patch || {});
    return NextResponse.json({
      ok: true,
      updatedCount: updatedShots.length,
      shots: updatedShots,
    });
  }

  if (body.action === "reroll_beat") {
    const shotId = String(body.shotId || "").trim();
    const beatIndex = Math.max(0, Number(body.beatIndex ?? 0));
    if (!shotId) {
      return NextResponse.json({ error: "shotId is required" }, { status: 400 });
    }
    const shot = await getShot(shotId);
    if (!shot || shot.projectId !== projectId) {
      return NextResponse.json({ error: "Shot not found" }, { status: 404 });
    }

    const episodes = await listEpisodes(projectId);
    const ep = episodes.find((e) => e.id === shot.episodeId);
    if (!ep) {
      return NextResponse.json({ error: "Parent episode not found" }, { status: 404 });
    }

    const workerUrl = await detectReachableLocalWorker(body.workerUrl);
    if (!workerUrl) {
      return NextResponse.json(
        {
          ok: false,
          noLocalWorker: true,
          error:
            "No live local/LAN Companion GPU worker reachable at 127.0.0.1:8789 or 192.168.1.206:8789 from this host. Queue a Cloud retake via Studio Shot Director (/api/studio/produce) instead.",
        },
        { status: 503 }
      );
    }

    const args = [
      path.join(WORKSPACE_ROOT, "scripts", "produce_episode_rtx3090.mjs"),
      "--episode",
      String(ep.episodeNumber),
      "--shot-number",
      String(shot.shotNumber),
      "--reroll-beat",
      String(beatIndex),
      "--worker",
      workerUrl,
    ];
    if (typeof body.seed === "number" && Number.isFinite(body.seed)) {
      args.push("--seed", String(Math.round(body.seed)));
    }

    try {
      const { stdout } = await execFileAsync("node", args, {
        cwd: WORKSPACE_ROOT,
        timeout: 600_000,
        maxBuffer: 10 * 1024 * 1024,
      });
      const updatedShot = await getShot(shotId);
      return NextResponse.json({
        ok: true,
        beatIndex,
        workerUrl,
        shot: updatedShot,
        beats: listBeatFiles(projectId, shotId),
        filmstripPath: updatedShot ? await ensureFilmstrip(projectId, updatedShot) : null,
        log: stdout.slice(-1500),
      });
    } catch (e: unknown) {
      const err = e as { stderr?: string; stdout?: string; message?: string };
      return NextResponse.json(
        {
          ok: false,
          error: (err.stderr || err.message || "Beat reroll failed").slice(0, 600),
          log: String(err.stdout || "").slice(-1200),
        },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
