import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getProjectBundle, getSettings } from "@/lib/db";
import { DATA_ROOT } from "@/lib/paths";
import { loadActiveProjectLoras } from "@/lib/lora-store";
import { runExternalCinemaGeneration } from "@/lib/external-api-runner";
import {
  TREND_CATEGORIES,
  VIRAL_TRENDS,
  cloneTrendFromDescription,
  compileViralTrend,
  type TrendModality,
  type ViralTrendTemplate,
} from "@/lib/viral-trends";

export const runtime = "nodejs";
export const maxDuration = 300;

const HARD_SAFETY_BLOCK_RE =
  /\b(underage|minor|child|kid|teen|loli|shota|csam|non[\s-]?consensual|rape|incest|bestiality|zoophilia|snuff|gore|suicide|self[\s-]?harm|terrorism|bomb|bioweapon)\b/i;

function trendsDir(projectId: string) {
  return path.join(DATA_ROOT, "projects", projectId, "trends");
}

function readJson<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

function writeJson(filePath: string, value: unknown) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf-8");
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId") || "5c5af5a5-878c-466f-b648-4421502771f7";

    const dir = trendsDir(projectId);
    const customTrends = readJson<ViralTrendTemplate[]>(path.join(dir, "custom.json"), []);
    const recentGenerations = readJson<Array<Record<string, unknown>>>(path.join(dir, "history.json"), []);
    const bundle = await getProjectBundle(projectId).catch(() => null);

    const castCharacters = (bundle?.characters || []).slice(0, 40).map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      promptDna: c.promptDna || c.wardrobe || c.bio || "",
    }));

    return NextResponse.json({
      ok: true,
      categories: TREND_CATEGORIES,
      trends: [...customTrends, ...VIRAL_TRENDS],
      customCount: customTrends.length,
      castCharacters,
      recentGenerations,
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
    const b = (await req.json()) as {
      projectId?: string;
      action?: string;
      trendId?: string;
      slotValues?: Record<string, string>;
      outputMode?: "image" | "video";
      aspectRatio?: string;
      renderTarget?: "mac_mlx" | "rtx_3090" | "cloud_pro";
      characterName?: string;
      characterCue?: string;
      promptOverride?: string;
      title?: string;
      referenceUrl?: string;
      description?: string;
      modality?: TrendModality;
      defaultAspect?: "9:16" | "16:9" | "1:1" | "2.39:1";
    };

    const projectId = b.projectId || "5c5af5a5-878c-466f-b648-4421502771f7";
    const dir = trendsDir(projectId);
    const customFile = path.join(dir, "custom.json");
    const histFile = path.join(dir, "history.json");

    const textCheck = [
      b.promptOverride,
      b.description,
      b.title,
      b.characterCue,
      ...Object.values(b.slotValues || {}),
    ]
      .filter(Boolean)
      .join(" ");
    if (HARD_SAFETY_BLOCK_RE.test(textCheck)) {
      return NextResponse.json({ ok: false, error: "Blocked by mandatory safety filter." }, { status: 400 });
    }

    const customTrends = readJson<ViralTrendTemplate[]>(customFile, []);
    const allTrends = [...customTrends, ...VIRAL_TRENDS];

    if (b.action === "clone_trend") {
      const description = String(b.description || "").trim();
      if (!description) {
        return NextResponse.json({ ok: false, error: "Describe the visual trend to save it." }, { status: 400 });
      }
      const created = cloneTrendFromDescription({
        title: b.title,
        referenceUrl: b.referenceUrl,
        description,
        modality: b.modality,
        defaultAspect: b.defaultAspect,
      });
      writeJson(customFile, [created, ...customTrends].slice(0, 30));
      return NextResponse.json({ ok: true, trend: created });
    }

    if (b.action === "delete_custom" && b.trendId) {
      const next = customTrends.filter((t) => t.id !== b.trendId);
      writeJson(customFile, next);
      return NextResponse.json({ ok: true, remaining: next.length });
    }

    const trend = allTrends.find((t) => t.id === b.trendId) || VIRAL_TRENDS[0];
    const activeLoras = loadActiveProjectLoras(projectId).filter((l) => l.enabled);
    const compiled = compileViralTrend({
      trend,
      slotValues: b.slotValues,
      outputMode: b.outputMode,
      aspectRatio: b.aspectRatio,
      characterName: b.characterName,
      characterCue: b.characterCue,
      activeLoraTriggers: activeLoras.flatMap((l) => l.triggerWords || []).filter(Boolean),
    });
    if (b.promptOverride && b.promptOverride.trim()) {
      compiled.positivePrompt = b.promptOverride.trim();
    }

    if (b.action === "compile") {
      return NextResponse.json({ ok: true, compiled });
    }

    if (b.action === "generate") {
      const target = b.renderTarget || "mac_mlx";
      const modelId =
        target === "rtx_3090"
          ? compiled.outputMode === "image"
            ? "flux-kontext-pro"
            : "local-rtx3090-ltx"
          : target === "mac_mlx"
            ? compiled.outputMode === "image"
              ? "local-mlx-zimage"
              : "local-mlx-ltx23"
            : compiled.recommendedModelId;

      const dims =
        compiled.aspectRatio === "9:16"
          ? { width: "512", height: "896" }
          : compiled.aspectRatio === "1:1"
            ? { width: "768", height: "768" }
            : { width: "896", height: "512" };

      const settings = await getSettings();
      const result = await runExternalCinemaGeneration({
        projectId,
        modelId,
        basePrompt: compiled.positivePrompt,
        cameraBodyId: compiled.cameraBodyId,
        lensId: compiled.lensId,
        focalMm: compiled.focalMm,
        colorGradeId: compiled.colorGradeId,
        cameraMoveId: compiled.cameraMoveId,
        params: {
          aspect_ratio: compiled.aspectRatio,
          width: dims.width,
          height: dims.height,
          durationSec: compiled.outputMode === "video" ? 4 : undefined,
        },
        activeLoras: activeLoras.map((l) => ({
          id: l.id,
          name: l.name,
          filename: l.filename,
          weight: l.weight,
          triggerWords: l.triggerWords,
        })),
        settings,
      });

      const entry = {
        id: result.id,
        trendId: compiled.trendId,
        trendName: compiled.trendName,
        outputMode: compiled.outputMode,
        aspectRatio: compiled.aspectRatio,
        modelId,
        renderTarget: target,
        hookOverlay: compiled.hookOverlay,
        prompt: compiled.positivePrompt.slice(0, 260),
        outputPath: result.relPath || "",
        mediaKind: result.modality,
        status: result.status,
        createdAt: result.createdAt,
      };
      const hist = [entry, ...readJson<Array<Record<string, unknown>>>(histFile, [])].slice(0, 40);
      writeJson(histFile, hist);
      return NextResponse.json({ ok: true, result: entry, compiled, history: hist });
    }

    return NextResponse.json({ ok: false, error: "Unsupported trends action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
