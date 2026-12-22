import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getProjectBundle, getSettings } from "@/lib/db";
import { DATA_ROOT } from "@/lib/paths";
import {
  APERTURES,
  CAMERA_BODIES,
  COLOR_GRADES,
  compileCinemaPayload,
  EXTERNAL_MODELS,
  FOCAL_LENGTHS,
  HIGGSFIELD_CAMERA_MOVES,
  INDUSTRY_WORKFLOW_RECIPES,
  LENS_FAMILIES,
  type ActiveLoraPayloadItem,
} from "@/lib/external-models";
import {
  resolveProviderReadiness,
  runExternalCinemaGeneration,
  type RunCinemaGenerationResult,
} from "@/lib/external-api-runner";

export const runtime = "nodejs";
export const maxDuration = 300;

function historyFile(projectId: string) {
  return path.join(DATA_ROOT, "projects", projectId, "cinema_studio", "history.json");
}

function loadHistory(projectId: string): RunCinemaGenerationResult[] {
  const p = historyFile(projectId);
  if (!fs.existsSync(p)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(projectId: string, items: RunCinemaGenerationResult[]) {
  const p = historyFile(projectId);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(items.slice(0, 60), null, 2), "utf-8");
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId") || "5c5af5a5-878c-466f-b648-4421502771f7";

    const [settings, bundle] = await Promise.all([
      getSettings(),
      getProjectBundle(projectId).catch(() => null),
    ]);
    const providerReadiness = await resolveProviderReadiness(settings);

    const chars = (bundle?.characters || []).map((c) => ({
      id: c.id,
      kind: "character" as const,
      name: c.name,
      imagePath: c.referenceImages?.front || c.referenceImages?.threeQuarter || c.referenceImages?.fullBody || "",
      promptCue: c.promptDna || c.wardrobe || c.bio || c.name,
    }));
    const locs = (bundle?.locations || []).map((l) => ({
      id: l.id,
      kind: "location" as const,
      name: l.name,
      imagePath: l.referenceImage || "",
      promptCue: l.promptDna || l.description || l.name,
    }));
    const props = (bundle?.props || []).map((pr) => ({
      id: pr.id,
      kind: "prop" as const,
      name: pr.name,
      imagePath: pr.referenceImage || "",
      promptCue: pr.promptDna || pr.description || pr.name,
    }));

    // Also include disk character evolution sheets & 60s keyframes
    const evoDir = path.join(DATA_ROOT, "projects", projectId, "characters", "part6_evolution");
    const diskImages: Array<{ label: string; relPath: string }> = [];
    if (fs.existsSync(evoDir)) {
      for (const fn of fs.readdirSync(evoDir)) {
        if (/\.(png|jpg|jpeg|webp)$/i.test(fn)) {
          diskImages.push({
            label: `Soul Sheet · ${fn.replace(/\.\w+$/, "").replace(/_/g, " ")}`,
            relPath: path.posix.join("projects", projectId, "characters", "part6_evolution", fn),
          });
        }
      }
    }
    const kfDir = path.join(DATA_ROOT, "projects", projectId, "motion_guides", "turin-glaurung-60s", "ai_keyframes");
    if (fs.existsSync(kfDir)) {
      for (const fn of fs.readdirSync(kfDir).sort()) {
        if (/\.(png|jpg)$/i.test(fn)) {
          diskImages.push({
            label: `60s Keyframe · ${fn}`,
            relPath: path.posix.join("projects", projectId, "motion_guides", "turin-glaurung-60s", "ai_keyframes", fn),
          });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      models: EXTERNAL_MODELS,
      cameraBodies: CAMERA_BODIES,
      lensFamilies: LENS_FAMILIES,
      focalLengths: FOCAL_LENGTHS,
      apertures: APERTURES,
      colorGrades: COLOR_GRADES,
      cameraMoves: HIGGSFIELD_CAMERA_MOVES,
      recipes: INDUSTRY_WORKFLOW_RECIPES,
      providerReadiness,
      elements: {
        characters: chars.slice(0, 30),
        locations: locs.slice(0, 20),
        props: props.slice(0, 20),
        diskImages: diskImages.slice(0, 40),
      },
      history: loadHistory(projectId),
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
    const body = (await req.json()) as {
      action: "compile_payload" | "generate" | "delete_render";
      projectId: string;
      modelId?: string;
      basePrompt?: string;
      cameraBodyId?: string;
      lensId?: string;
      focalMm?: string;
      apertureId?: string;
      colorGradeId?: string;
      cameraMoveId?: string;
      params?: Record<string, unknown>;
      activeLoras?: ActiveLoraPayloadItem[];
      renderId?: string;
    };

    const projectId = body.projectId || "5c5af5a5-878c-466f-b648-4421502771f7";

    if (body.action === "compile_payload") {
      const compiled = compileCinemaPayload({
        modelId: body.modelId || "higgsfield-cinema-4",
        basePrompt: body.basePrompt || "",
        cameraBodyId: body.cameraBodyId,
        lensId: body.lensId,
        focalMm: body.focalMm,
        apertureId: body.apertureId,
        colorGradeId: body.colorGradeId,
        cameraMoveId: body.cameraMoveId,
        params: body.params,
        activeLoras: body.activeLoras,
      });
      return NextResponse.json({
        ok: true,
        modelId: compiled.model.id,
        modality: compiled.model.modality,
        provider: compiled.model.provider,
        endpointUrl: compiled.endpointUrl,
        compiledPrompt: compiled.compiledPrompt,
        requestBody: compiled.requestBody,
      });
    }

    if (body.action === "generate") {
      const settings = await getSettings();
      const result = await runExternalCinemaGeneration({
        projectId,
        modelId: body.modelId || "higgsfield-cinema-4",
        basePrompt: body.basePrompt || "",
        cameraBodyId: body.cameraBodyId,
        lensId: body.lensId,
        focalMm: body.focalMm,
        apertureId: body.apertureId,
        colorGradeId: body.colorGradeId,
        cameraMoveId: body.cameraMoveId,
        params: body.params,
        activeLoras: body.activeLoras,
        settings,
      });
      const history = [result, ...loadHistory(projectId).filter((h) => h.id !== result.id)];
      saveHistory(projectId, history);
      return NextResponse.json({ ok: true, result, history });
    }

    if (body.action === "delete_render" && body.renderId) {
      const next = loadHistory(projectId).filter((h) => h.id !== body.renderId);
      saveHistory(projectId, next);
      return NextResponse.json({ ok: true, history: next });
    }

    return NextResponse.json({ ok: false, error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
