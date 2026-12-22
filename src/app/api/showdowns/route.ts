import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { NextResponse } from "next/server";
import { DATA_ROOT } from "@/lib/paths";

export const runtime = "nodejs";

export interface ShowdownVariant {
  id: string;
  label: string;
  workflow: string;
  engine: string;
  controlMode: string;
  videoPath?: string;
  notes: string;
  score: number;
}

export interface ShowdownRun {
  id: string;
  title: string;
  sceneSlug: string;
  description: string;
  winnerVariantId?: string;
  variants: ShowdownVariant[];
  createdAt: string;
}

function defaultShowdowns(projectId: string): ShowdownRun[] {
  const base = `projects/${projectId}/motion_guides/turin-glaurung`;
  const checkRel = (rel: string) =>
    fs.existsSync(path.join(DATA_ROOT, rel)) && fs.statSync(path.join(DATA_ROOT, rel)).size > 5000
      ? rel
      : undefined;

  const base60 = `projects/${projectId}/motion_guides/turin-glaurung-60s`;
  return [
    {
      id: "showdown-turin-glaurung-60s",
      title: "Túrin & Glaurung (60s Full Movie Scene) · Mac M5 Max vs. Windows RTX 3090 vs. C++ 3D",
      sceneSlug: "turin-glaurung-60s",
      description:
        "Full 60-second 3-Act movie scene (15 shots, 1,440 frames @ 24fps) with theater voice acting (Narrator, deep dragon Glaurung, Túrin, Finduilas) + roaring fire/wind/orchestral drone + sword-clash SFX auto-ducked to -15 LUFS.",
      variants: [
        {
          id: "s60-mac-mlx",
          label: "Variant A · MacBook M5 Max (Z-Image Q4 + LTX-2.3 MLX)",
          workflow: "15 Pure Photorealistic Keyframes + 15 LTX-2.3 Pure I2V + 60s Cinema Audio",
          engine: "Apple M5 Max (Native MLX)",
          controlMode: "60s 1080p 24fps + -15 LUFS Theater Mix",
          videoPath: checkRel(`${base60}/turin-glaurung-60s-mac-master.mp4`),
          notes: "Zero-cost local Apple Silicon M5 Max 60s cinema master with voice + dragon FX + SFX.",
          score: 9,
        },
        {
          id: "s60-win-rtx3090",
          label: "Variant B · Windows RTX 3090 (LTX-Video 0.9.7 Distilled)",
          workflow: "15 High-Detail Plates + 15 LTX-Video 0.9.7 I2V Shots (Synced from Windows via Cloud R2)",
          engine: "NVIDIA RTX 3090 24GB CUDA",
          controlMode: "60s 1080p 24fps + -15 LUFS Theater Mix",
          videoPath: checkRel(`${base60}/turin-glaurung-60s-rtx3090-master.mp4`),
          notes: "Synced automatically from your Windows RTX 3090 desktop via Cloud Studio R2.",
          score: 9,
        },
        {
          id: "s60-cpp-shaded",
          label: "Variant C · C++ 3D Cinema Rigs Previz (60s Shaded)",
          workflow: "C++17 rigs.hpp (1,440 frames @ 24fps)",
          engine: "Apple M5 Max Metal",
          controlMode: "Shaded 1080p 24fps Camera Guide",
          videoPath: checkRel(`${base60}/turin-glaurung-60s-guide.mp4`),
          notes: "Full 3-Act 15-shot C++ 3D camera blocking & pacing master.",
          score: 8,
        },
        {
          id: "s60-cpp-depth",
          label: "Variant D · C++ Native 3D Z-Buffer Depth Pass (60s)",
          workflow: "preview.metal --pass depth (1,440 frames)",
          engine: "Apple M5 Max Metal",
          controlMode: "Linear 3D Depth Map",
          videoPath: checkRel(`${base60}/turin-glaurung-60s-depth.mp4`),
          notes: "Clean 3D Z-buffer depth map for ComfyUI ControlNet Depth & multi-engine workflows.",
          score: 8,
        },
      ],
      createdAt: "2026-12-14T09:35:00.000Z",
    },
    {
      id: "showdown-turin-glaurung-full",
      title: "Túrin & Glaurung (20s) · C++ 3D Guides vs. AI V2V Cinema",
      sceneSlug: "turin-glaurung",
      description:
        "Compare the upgraded articulated C++ 3D Shaded guide, Native 3D Z-Buffer Depth pass, Wireframe pass, and the AI-rendered V2V / MLX variants side-by-side.",
      variants: [
        {
          id: "var-cpp-v2-shaded",
          label: "Variant A · C++ 3D Cinema Rigs (Shaded v2)",
          workflow: "C++17 rigs.hpp + Handheld Cam + Impact Shake",
          engine: "Apple M5 Max Metal (4.4s)",
          controlMode: "Shaded 1080p 24fps",
          videoPath: checkRel(`${base}/turin-glaurung-guide-v2.mp4`) || checkRel(`${base}/turin-glaurung-guide.mp4`),
          notes: "Articulated elbows/knees, flowing cloak, 5-segment wingless Glaurung, ember storm.",
          score: 8,
        },
        {
          id: "var-cpp-depth",
          label: "Variant B · C++ Native 3D Z-Buffer Depth Pass",
          workflow: "preview.metal --pass depth (Zero Polygon Leakage)",
          engine: "Apple M5 Max Metal (2.6s)",
          controlMode: "Linear 3D Depth Map",
          videoPath: checkRel(`${base}/turin-glaurung-depth.mp4`),
          notes: "Clean 3D foreground/background separation for LTX-2.3 Union IC-LoRA & ComfyUI ControlNet Depth.",
          score: 9,
        },
        {
          id: "var-cpp-wire",
          label: "Variant C · C++ Wireframe Control Pass",
          workflow: "preview.metal --pass wire",
          engine: "Apple M5 Max Metal",
          controlMode: "Geometric Wireframe",
          videoPath: checkRel(`${base}/turin-glaurung-wire.mp4`),
          notes: "Crisp architectural & silhouette lines for Canny/Lineart ControlNet testing.",
          score: 7,
        },
        {
          id: "var-ai-final",
          label: "Variant D · Apple MLX C++ V2V (LTX-2.3 Union IC-LoRA)",
          workflow: "Z-Image-Turbo Q4 + C++ Canny V2V + Character Portraits",
          engine: "dgrauet/ltx-2.3-mlx-q4 + Union IC-LoRA",
          controlMode: "Canny V2V (0.85) + 3 Char Refs",
          videoPath:
            checkRel(`${base}/turin-glaurung-final-ai-20s.mp4`) ||
            checkRel(`${base}/ai_videos/shot_01_ai.mp4`),
          notes: "Full AI-rendered cinema output from Companion v2.10.29 on MacBook M5 Max.",
          score: 9,
        },
      ],
      createdAt: "2026-12-14T08:40:00.000Z",
    },
    {
      id: "showdown-shot1-v2v-compare",
      title: "Shot 1 (Bridge of Nargothrond) · Canny V2V vs. Depth V2V vs. Pure I2V",
      sceneSlug: "turin-glaurung",
      description:
        "Head-to-head single-shot workflow comparison on Shot 1 (81f @ 24fps) to pick the most realistic cinema V2V pipeline and save as a reusable Studio Preset.",
      variants: [
        {
          id: "s1-cpp-guide",
          label: "Control · C++ 3D Shot 1 Previz",
          workflow: "C++ Metal Shot 1 (28mm low push-in)",
          engine: "Apple Metal",
          controlMode: "Ground-Truth Camera Guide",
          videoPath: checkRel(`${base}/shot_01.mp4`),
          notes: "Exact 28mm camera path and stride blocking.",
          score: 8,
        },
        {
          id: "s1-canny-v2v",
          label: "Variant 1 · C++ Canny V2V (ctrl 0.85)",
          workflow: "LTX-2.3 Union IC-LoRA + Canny + Character Refs",
          engine: "Apple MLX (dgrauet/ltx-2.3-mlx-q4)",
          controlMode: "Canny V2V (0.85)",
          videoPath: checkRel(`${base}/ai_videos/shot_01_ai.mp4`),
          notes: "High structural lock via Canny edge map + Túrin/Glaurung/Nargothrond portraits.",
          score: 8,
        },
        {
          id: "s1-depth-v2v",
          label: "Variant 2 · C++ Depth V2V + Cinema Optics (ctrl 0.70)",
          workflow: "LTX-2.3 Union IC-LoRA + Native 3D Depth + 35mm Optics Prompt",
          engine: "Apple MLX (dgrauet/ltx-2.3-mlx-q4)",
          controlMode: "Native Depth V2V (0.70)",
          videoPath: checkRel(`${base}/ai_videos/shot_01_depth_v2v.mp4`),
          notes: "Organic secondary motion, cloth inertia, zero greybox polygon leakage.",
          score: 9,
        },
        {
          id: "s1-pure-i2v",
          label: "Variant 3 · Pure I2V Keyframe (No ControlNet)",
          workflow: "LTX-2.3 Distilled I2V from Z-Image-Turbo Keyframe",
          engine: "Apple MLX (dgrauet/ltx-2.3-mlx-q4)",
          controlMode: "Keyframe I2V Only",
          videoPath: checkRel(`${base}/ai_videos/shot_01_pure_i2v.mp4`),
          notes: "Maximum creative freedom from keyframe without C++ motion lock.",
          score: 7,
        },
      ],
      createdAt: "2026-12-14T08:42:00.000Z",
    },
  ];
}

function showdownsFile(projectId: string) {
  return path.join(DATA_ROOT, "projects", projectId, "showdowns.json");
}

function loadShowdowns(projectId: string): ShowdownRun[] {
  const defaults = defaultShowdowns(projectId);
  const p = showdownsFile(projectId);
  if (!fs.existsSync(p)) return defaults;
  try {
    const saved = JSON.parse(fs.readFileSync(p, "utf-8")) as ShowdownRun[];
    // Merge fresh videoPaths for default IDs while preserving user scores/winners & custom runs
    const byId = new Map(saved.map((r) => [r.id, r]));
    const mergedDefaults = defaults.map((def) => {
      const prev = byId.get(def.id);
      if (!prev) return def;
      return {
        ...def,
        winnerVariantId: prev.winnerVariantId,
        variants: def.variants.map((dv) => {
          const pv = prev.variants.find((x) => x.id === dv.id);
          return { ...dv, score: pv?.score ?? dv.score, videoPath: dv.videoPath || pv?.videoPath };
        }),
      };
    });
    const customOnly = saved.filter((r) => !defaults.some((d) => d.id === r.id));
    return [...mergedDefaults, ...customOnly];
  } catch {
    return defaults;
  }
}

export interface RtxSyncSummary {
  synced: number;
  completed?: number;
  claimed?: number;
  queued?: number;
  failed?: number;
  total: number;
  masterReady: boolean;
  hasDispatchedJobs?: boolean;
}

function getLocalRtxSyncSummary(projectId: string): RtxSyncSummary {
  const dir60 = path.join(DATA_ROOT, "projects", projectId, "motion_guides", "turin-glaurung-60s");
  const vidDir = path.join(dir60, "rtx3090_videos");
  const masterPath = path.join(dir60, "turin-glaurung-60s-rtx3090-master.mp4");
  const jobsPath = path.join(dir60, "rtx3090_60s_video_jobs.json");
  let synced = 0;
  if (fs.existsSync(vidDir)) {
    for (let s = 1; s <= 15; s++) {
      const p = path.join(vidDir, `shot_${String(s).padStart(2, "0")}_rtx3090.mp4`);
      if (fs.existsSync(p) && fs.statSync(p).size > 50_000) {
        synced++;
      }
    }
  }
  const masterReady = fs.existsSync(masterPath) && fs.statSync(masterPath).size > 500_000;
  return {
    synced,
    total: 15,
    masterReady,
    hasDispatchedJobs: fs.existsSync(jobsPath),
  };
}

export interface ProjectVideoItem {
  label: string;
  relPath: string;
  sizeMb: number;
}

function listProjectVideos(projectId: string): ProjectVideoItem[] {
  const results: ProjectVideoItem[] = [];
  const roots = ["motion_guides", "youtube_release", "exports"];
  const walk = (absDir: string, depth: number) => {
    if (depth > 3 || !fs.existsSync(absDir)) return;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
      const full = path.join(absDir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile() && /\.(mp4|mov|webm)$/i.test(entry.name)) {
        const size = fs.statSync(full).size;
        if (size < 20_000) continue;
        const relPath = path.relative(DATA_ROOT, full).split(path.sep).join("/");
        const shortFolder = path.basename(path.dirname(full));
        results.push({
          label: `${shortFolder}/${entry.name} (${(size / (1024 * 1024)).toFixed(1)} MB)`,
          relPath,
          sizeMb: Number((size / (1024 * 1024)).toFixed(1)),
        });
      }
    }
  };
  for (const sub of roots) {
    walk(path.join(DATA_ROOT, "projects", projectId, sub), 0);
  }
  return results
    .sort((a, b) => {
      const aMaster = /master|final|explainer/i.test(a.relPath) ? 0 : 1;
      const bMaster = /master|final|explainer/i.test(b.relPath) ? 0 : 1;
      return aMaster - bMaster || b.sizeMb - a.sizeMb;
    })
    .slice(0, 60);
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId") || "5c5af5a5-878c-466f-b648-4421502771f7";
  const includeMedia = searchParams.get("includeMedia") === "1";
  return NextResponse.json({
    ok: true,
    showdowns: loadShowdowns(projectId),
    rtxSync: getLocalRtxSyncSummary(projectId),
    ...(includeMedia ? { availableVideos: listProjectVideos(projectId) } : {}),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "sync_windows" | "save" | "delete";
      projectId?: string;
      run?: ShowdownRun;
      runId?: string;
    };
    const projectId = body.projectId || "5c5af5a5-878c-466f-b648-4421502771f7";

    if (body.action === "sync_windows") {
      const scriptPath = path.resolve(process.cwd(), "scripts", "render_turin_glaurung_60s_showdown.py");
      const stdout = execFileSync("python3", [scriptPath, "--sync-windows-only"], {
        cwd: process.cwd(),
        timeout: 120_000,
        encoding: "utf-8",
      });
      let rtxSync = getLocalRtxSyncSummary(projectId);
      const match = stdout.match(/SYNC_JSON:(\{.*\})/);
      if (match) {
        try {
          rtxSync = { ...rtxSync, ...(JSON.parse(match[1]) as RtxSyncSummary) };
        } catch {
          // ignore malformed line and keep local fallback
        }
      }
      return NextResponse.json({
        ok: true,
        showdowns: loadShowdowns(projectId),
        rtxSync,
      });
    }

    if (body.action === "delete" && body.runId) {
      const defaults = defaultShowdowns(projectId);
      if (defaults.some((d) => d.id === body.runId)) {
        return NextResponse.json({ ok: false, error: "Built-in showdowns cannot be deleted" }, { status: 400 });
      }
      const next = loadShowdowns(projectId).filter((r) => r.id !== body.runId);
      const p = showdownsFile(projectId);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, JSON.stringify(next, null, 2), "utf-8");
      return NextResponse.json({ ok: true, showdowns: next, rtxSync: getLocalRtxSyncSummary(projectId) });
    }

    if (!body.run) {
      return NextResponse.json({ ok: false, error: "Missing showdown run payload" }, { status: 400 });
    }

    const list = loadShowdowns(projectId);
    const next = list.some((r) => r.id === body.run!.id)
      ? list.map((r) => (r.id === body.run!.id ? body.run! : r))
      : [body.run, ...list];
    const p = showdownsFile(projectId);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(next, null, 2), "utf-8");
    return NextResponse.json({
      ok: true,
      showdowns: next,
      rtxSync: getLocalRtxSyncSummary(projectId),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
