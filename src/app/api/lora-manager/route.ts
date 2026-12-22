import path from "node:path";
import { NextResponse } from "next/server";
import { getSettings } from "@/lib/db";
import {
  CURATED_LORA_PACKS,
  MODEL_REPOSITORIES,
  type ActiveLoraEntry,
  type ModelAssetCategory,
  type ModelHubSource,
  type NsfwFilterMode,
} from "@/lib/lora-registry";
import {
  COMFY_MODELS_ROOT,
  deleteInstalledModel,
  inspectHuggingFaceFiles,
  listDownloads,
  listInstalledModels,
  loadActiveProjectLoras,
  LORA_LIBRARY_ROOT,
  saveActiveProjectLoras,
  searchCivitaiModels,
  searchComfyUiManagerModels,
  searchHuggingFaceModels,
  searchOpenModelDb,
  startBackgroundModelDownload,
  updateInstalledMetadata,
} from "@/lib/lora-store";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId") || "default";
    const settings = await getSettings();
    const civitaiKey = (settings.externalApis?.civitaiApiKey || process.env.CIVITAI_API_KEY || "").trim();
    const hfToken = (settings.externalApis?.hfToken || process.env.HF_TOKEN || "").trim();

    return NextResponse.json({
      ok: true,
      repositories: MODEL_REPOSITORIES,
      curatedPacks: CURATED_LORA_PACKS,
      installed: listInstalledModels(),
      activeStack: loadActiveProjectLoras(projectId),
      downloads: listDownloads(),
      keyStatus: {
        civitaiConfigured: Boolean(civitaiKey),
        hfConfigured: Boolean(hfToken),
      },
      storagePaths: {
        libraryRoot: LORA_LIBRARY_ROOT,
        comfyModelsRoot: COMFY_MODELS_ROOT,
        comfyPresent: Boolean(COMFY_MODELS_ROOT && path.isAbsolute(COMFY_MODELS_ROOT)),
      },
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
      action:
        | "search"
        | "inspect_hf_files"
        | "download"
        | "save_stack"
        | "add_custom_remote"
        | "update_metadata"
        | "delete_installed";
      projectId?: string;
      source?: ModelHubSource;
      query?: string;
      modelType?: string;
      baseModel?: string;
      sort?: string;
      nsfwFilter?: NsfwFilterMode;
      ageVerified18Plus?: boolean;
      limit?: number;
      cursor?: string;
      repoId?: string;
      downloadUrl?: string;
      fileName?: string;
      name?: string;
      category?: ModelAssetCategory;
      triggerWords?: string[];
      nsfw?: boolean;
      nsfwLevel?: number;
      sourceUrl?: string;
      previewUrl?: string;
      sha256?: string;
      stack?: ActiveLoraEntry[];
      id?: string;
      defaultWeight?: number;
      notes?: string;
      remoteRef?: string;
    };

    const projectId = body.projectId || "default";
    const settings = await getSettings();
    const civitaiApiKey = (settings.externalApis?.civitaiApiKey || process.env.CIVITAI_API_KEY || "").trim();
    const hfToken = (settings.externalApis?.hfToken || process.env.HF_TOKEN || "").trim();

    if (body.action === "search") {
      const source: ModelHubSource = body.source || "civitai";
      const ageVerified = body.ageVerified18Plus === true;
      const requestedNsfw: NsfwFilterMode = body.nsfwFilter || "sfw";
      const effectiveNsfwFilter: NsfwFilterMode = ageVerified ? requestedNsfw : "sfw";

      if (source === "civitai") {
        const res = await searchCivitaiModels({
          query: body.query,
          modelType: body.modelType || "LORA",
          baseModel: body.baseModel || "ALL",
          sort: body.sort || "Most Downloaded",
          nsfwFilter: effectiveNsfwFilter,
          ageVerified18Plus: ageVerified,
          limit: body.limit || 24,
          cursor: body.cursor,
          civitaiApiKey,
        });
        return NextResponse.json({
          ok: true,
          source: "civitai",
          effectiveNsfwFilter: res.effectiveNsfwFilter,
          items: res.items,
          nextCursor: res.nextCursor,
        });
      }

      if (source === "huggingface") {
        let items = await searchHuggingFaceModels({
          query: body.query,
          modelType: body.modelType || "LORA",
          baseModel: body.baseModel || "ALL",
          limit: body.limit || 24,
          hfToken,
        });
        if (effectiveNsfwFilter === "sfw") {
          items = items.filter((i) => !i.nsfw);
        } else if (effectiveNsfwFilter === "nsfw_only") {
          items = items.filter((i) => i.nsfw);
        }
        return NextResponse.json({
          ok: true,
          source: "huggingface",
          effectiveNsfwFilter,
          items,
          nextCursor: null,
        });
      }

      if (source === "comfyui_manager") {
        const items = await searchComfyUiManagerModels({
          query: body.query,
          modelType: body.modelType || "ALL",
          baseModel: body.baseModel || "ALL",
          limit: body.limit || 24,
        });
        return NextResponse.json({
          ok: true,
          source: "comfyui_manager",
          effectiveNsfwFilter,
          items,
          nextCursor: null,
        });
      }

      if (source === "openmodeldb") {
        const items = await searchOpenModelDb({
          query: body.query,
          limit: body.limit || 24,
        });
        return NextResponse.json({
          ok: true,
          source: "openmodeldb",
          effectiveNsfwFilter,
          items,
          nextCursor: null,
        });
      }

      return NextResponse.json({ ok: false, error: `Unknown repository source '${source}'` }, { status: 400 });
    }

    if (body.action === "inspect_hf_files") {
      if (!body.repoId) {
        return NextResponse.json({ ok: false, error: "repoId is required" }, { status: 400 });
      }
      const files = await inspectHuggingFaceFiles(body.repoId, hfToken);
      return NextResponse.json({ ok: true, repoId: body.repoId, files });
    }

    if (body.action === "download") {
      if (!body.downloadUrl) {
        return NextResponse.json({ ok: false, error: "downloadUrl is required" }, { status: 400 });
      }
      const dl = startBackgroundModelDownload({
        name: body.name || body.fileName || "Custom Model",
        downloadUrl: body.downloadUrl,
        fileName: body.fileName || "model.safetensors",
        category: body.category || "lora",
        baseModel: body.baseModel || "Flux.1 D",
        triggerWords: body.triggerWords || [],
        nsfw: Boolean(body.nsfw),
        nsfwLevel: Number(body.nsfwLevel ?? (body.nsfw ? 8 : 1)),
        source: body.source || "civitai",
        sourceUrl: body.sourceUrl,
        previewUrl: body.previewUrl,
        sha256: body.sha256,
        civitaiApiKey,
        hfToken,
      });
      return NextResponse.json({ ok: true, download: dl, downloads: listDownloads() });
    }

    if (body.action === "save_stack") {
      const saved = saveActiveProjectLoras(projectId, Array.isArray(body.stack) ? body.stack : []);
      return NextResponse.json({ ok: true, activeStack: saved });
    }

    if (body.action === "add_custom_remote") {
      const ref = (body.remoteRef || body.downloadUrl || "").trim();
      if (!ref) {
        return NextResponse.json({ ok: false, error: "Provide a HuggingFace repo ID (org/lora) or HTTPS .safetensors URL." }, { status: 400 });
      }
      const cur = loadActiveProjectLoras(projectId);
      const entry: ActiveLoraEntry = {
        id: `custom_${Date.now()}`,
        name: body.name?.trim() || ref.split("/").slice(-1)[0] || "Custom LoRA",
        filename: body.fileName || ref.split("/").slice(-1)[0] || "custom_lora.safetensors",
        category: body.category || "lora",
        baseModel: body.baseModel || "Flux.1 D",
        weight: Number(body.defaultWeight ?? 0.85),
        clipWeight: Number(body.defaultWeight ?? 0.85),
        triggerWords: Array.isArray(body.triggerWords) ? body.triggerWords : [],
        enabled: true,
        injectTriggers: true,
        nsfw: Boolean(body.nsfw),
        remoteUrl: ref,
        source: "custom",
      };
      const next = saveActiveProjectLoras(projectId, [entry, ...cur.filter((x) => x.remoteUrl !== ref)]);
      return NextResponse.json({ ok: true, activeStack: next, entry });
    }

    if (body.action === "update_metadata" && body.id) {
      const updated = updateInstalledMetadata(body.id, {
        name: body.name,
        baseModel: body.baseModel,
        triggerWords: body.triggerWords,
        defaultWeight: body.defaultWeight,
        nsfw: body.nsfw,
        notes: body.notes,
      });
      if (!updated) {
        return NextResponse.json({ ok: false, error: "Installed model not found" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, installed: listInstalledModels(), updated });
    }

    if (body.action === "delete_installed" && body.id) {
      const deleted = deleteInstalledModel(body.id);
      if (!deleted) {
        return NextResponse.json({ ok: false, error: "Installed model not found" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, installed: listInstalledModels() });
    }

    return NextResponse.json({ ok: false, error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
