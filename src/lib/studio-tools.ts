import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { MUSIC_VIDEO_STYLES } from "@/lib/channel-blueprints";
import { getProjectBundle, getSettings } from "@/lib/db";
import {
  resolveProviderReadiness,
  runExternalCinemaGeneration,
  type RunCinemaGenerationResult,
} from "@/lib/external-api-runner";
import type { ActiveLoraPayloadItem } from "@/lib/external-models";
import type {
  ActiveLoraEntry,
  ModelHubSource,
  NsfwFilterMode,
  RemoteModelItem,
} from "@/lib/lora-registry";
import {
  listDownloads,
  listInstalledModels,
  loadActiveProjectLoras,
  saveActiveProjectLoras,
  searchCivitaiModels,
  searchComfyUiManagerModels,
  searchHuggingFaceModels,
  searchOpenModelDb,
  startBackgroundModelDownload,
} from "@/lib/lora-store";
import { DATA_ROOT } from "@/lib/paths";

const execFileAsync = promisify(execFile);

export class SafetyBlockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafetyBlockError";
  }
}

export const HARD_SAFETY_BLOCK_RE =
  /\b(minor|minors|child|children|underage|loli|lolicon|shota|shotacon|preteen|toddler|kid|kids|schoolgirl|schoolboy|teen|teenager|young\s+(?:girl|boy)|rape|non-?consensual|sexual\s+assault|incest|bestiality|zoophilia)\b/i;

export interface StudioToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface StudioToolExecutionContext {
  projectId: string;
  ageVerified18Plus: boolean;
}

export interface StudioToolResult {
  ok: boolean;
  data?: unknown;
  error?: string;
  mediaOutputs?: {
    imageRelPath?: string;
    videoRelPath?: string;
    audioRelPath?: string;
    finalMuxedVideoRelPath?: string;
    downloadedLora?: string;
  };
}

export async function probeCompanionHealth(): Promise<{
  online: boolean;
  busy: boolean;
  mlxReady: boolean;
  activeJob?: string | null;
  ramTier?: string;
}> {
  try {
    const res = await fetch("http://127.0.0.1:8789/health", {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return { online: false, busy: false, mlxReady: false };
    const d = (await res.json()) as {
      ok?: boolean;
      busy?: boolean;
      mlxReady?: boolean;
      activeJob?: string | null;
      ramGovernor?: { tier?: string };
    };
    return {
      online: Boolean(d.ok),
      busy: Boolean(d.busy),
      mlxReady: Boolean(d.mlxReady),
      activeJob: d.activeJob || null,
      ramTier: d.ramGovernor?.tier || undefined,
    };
  } catch {
    return { online: false, busy: false, mlxReady: false };
  }
}

export async function probeOllamaStatus(): Promise<{
  available: boolean;
  models: string[];
  preferredModel: string;
  preferredToolModel: string;
}> {
  try {
    const res = await fetch("http://127.0.0.1:11434/api/tags", {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return { available: false, models: [], preferredModel: "", preferredToolModel: "" };
    const data = (await res.json()) as { models?: Array<{ name?: string; model?: string }> };
    const names = (data.models || []).map((m) => String(m.name || m.model || "").trim()).filter(Boolean);
    const preferredPrompt =
      names.find((n) => /deepseek/i.test(n)) ||
      names.find((n) => /dolphin|uncensored/i.test(n)) ||
      names[0] ||
      "";
    const preferredTool =
      names.find((n) => /qwen3|deepseek|gpt-oss|llama3\.[1-3]/i.test(n) && !/dolphin/i.test(n)) ||
      names.find((n) => /qwen/i.test(n)) ||
      names[0] ||
      "";
    return {
      available: Boolean(names.length),
      models: names,
      preferredModel: preferredPrompt,
      preferredToolModel: preferredTool,
    };
  } catch {
    return { available: false, models: [], preferredModel: "", preferredToolModel: "" };
  }
}

export function appendCinemaHistory(projectId: string, item: RunCinemaGenerationResult): void {
  const safeProj = projectId.replace(/[^A-Za-z0-9_-]/g, "") || "default";
  const p = path.join(DATA_ROOT, "projects", safeProj, "cinema_studio", "history.json");
  let cur: RunCinemaGenerationResult[] = [];
  if (fs.existsSync(p)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
      if (Array.isArray(parsed)) cur = parsed;
    } catch {
      cur = [];
    }
  }
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const next = [item, ...cur.filter((x) => x.id !== item.id)].slice(0, 60);
  fs.writeFileSync(p, JSON.stringify(next, null, 2), "utf-8");
}

/**
 * Rank Civitai results by keyword overlap with userGoal/query so domain-specific LoRAs
 * (e.g. Viking/dark fantasy) always surface ahead of unrelated fuzzy matches.
 */
export function rankRemoteLorasByKeywords(items: RemoteModelItem[], rawGoalOrQuery: string): RemoteModelItem[] {
  const stopWords = new Set(["create", "make", "with", "using", "current", "best", "from", "style", "clip", "shot", "video", "image", "lora", "loras", "model", "models", "dark"]);
  const words = rawGoalOrQuery
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));
  if (!words.length) return items;

  const scoreItem = (it: RemoteModelItem) => {
    const hay = `${it.name} ${it.tags.join(" ")} ${it.description}`.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (it.name.toLowerCase().includes(w)) score += 5;
      else if (hay.includes(w)) score += 2;
    }
    return score;
  };

  return [...items].sort((a, b) => scoreItem(b) - scoreItem(a) || b.downloads - a.downloads);
}

export const STUDIO_TOOLS: StudioToolDefinition[] = [
  {
    name: "studio_get_status",
    description:
      "Inspect MovieTime Studio GPU/RAM readiness (Mac MLX Companion :8789 RAM tier & busy state, Ollama models, configured cloud APIs, installed local LoRAs/models, and current project active LoRA stack).",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "Optional MovieTime project UUID." },
      },
    },
  },
  {
    name: "studio_list_project_assets",
    description:
      "List characters (with prompt DNA & reference images), locations, props, and recent Cinema Studio renders in the active MovieTime project.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "MovieTime project UUID." },
      },
    },
  },
  {
    name: "lora_search_hubs",
    description:
      "Search online LoRA & model repositories (civitai, huggingface, comfyui_manager, openmodeldb) by keyword, base architecture (Flux.1 D, ZImageTurbo, Wan Video, LTXV, SDXL 1.0, Pony, Illustrious), and SFW/NSFW filter.",
    inputSchema: {
      type: "object",
      properties: {
        source: {
          type: "string",
          enum: ["civitai", "huggingface", "comfyui_manager", "openmodeldb"],
          default: "civitai",
        },
        query: { type: "string", description: "Search keywords (e.g. 'viking nordic', 'skin detail', 'dark fantasy')." },
        modelType: { type: "string", enum: ["LORA", "Checkpoint", "Controlnet", "Upscaler", "ALL"], default: "LORA" },
        baseModel: { type: "string", default: "ALL" },
        nsfwFilter: { type: "string", enum: ["sfw", "mature", "all_nsfw", "nsfw_only"], default: "sfw" },
        limit: { type: "integer", minimum: 1, maximum: 20, default: 6 },
      },
      required: ["query"],
    },
  },
  {
    name: "lora_download",
    description:
      "Download a vetted HTTPS LoRA or model weight file from Civitai / Hugging Face / OpenModelDB into MovieTime local library (and auto-link into ComfyUI).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        downloadUrl: { type: "string" },
        fileName: { type: "string" },
        category: { type: "string", enum: ["lora", "checkpoint", "controlnet", "upscaler", "vae"], default: "lora" },
        baseModel: { type: "string", default: "Flux.1 D" },
        triggerWords: { type: "array", items: { type: "string" } },
        nsfw: { type: "boolean", default: false },
        waitSeconds: { type: "integer", minimum: 0, maximum: 90, default: 30 },
      },
      required: ["name", "downloadUrl", "fileName"],
    },
  },
  {
    name: "lora_set_stack",
    description:
      "Activate a list of LoRAs (with weights & trigger words) on the current MovieTime project so they apply automatically in Cinema Studio, ComfyUI Pro, and Mac MLX.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string" },
        loras: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              filename: { type: "string" },
              baseModel: { type: "string" },
              weight: { type: "number", default: 0.85 },
              triggerWords: { type: "array", items: { type: "string" } },
              nsfw: { type: "boolean", default: false },
              remoteUrl: { type: "string" },
            },
            required: ["name", "filename"],
          },
        },
      },
      required: ["loras"],
    },
  },
  {
    name: "prompt_craft",
    description:
      "Craft an architecture-tailored positive & negative diffusion/cinema prompt (SFW or 18+ NSFW when age-verified) weaving in LoRA trigger words using DeepSeek AI or local Ollama.",
    inputSchema: {
      type: "object",
      properties: {
        idea: { type: "string", description: "User creative concept or scene description." },
        mode: { type: "string", enum: ["sfw", "nsfw"], default: "sfw" },
        targetArchitecture: { type: "string", default: "Flux.1 D" },
        triggerWords: { type: "array", items: { type: "string" } },
      },
      required: ["idea"],
    },
  },
  {
    name: "music_video_plan",
    description:
      "Build a beat-synced music video section & camera shot list (e.g. RAVNIR Viking dark fantasy, cyberpunk, or ambient loop).",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        styleId: {
          type: "string",
          enum: ["ravnir_viking", "silmarillion_mythic", "cyberpunk_synth", "dark_folk_ritual", "ambient_realm"],
          default: "ravnir_viking",
        },
        bpm: { type: "integer", default: 112 },
        durationSec: { type: "integer", default: 32 },
      },
      required: ["title"],
    },
  },
  {
    name: "media_generate",
    description:
      "Generate an image keyframe, AI video clip, or neural voiceover audio using any MovieTime engine (e.g. 'local-mlx-zimage', 'local-mlx-ltx23', 'local-neural-edge-tts', 'higgsfield-cinema-4', 'flux-kontext-pro', 'veo-3-1').",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string" },
        modelId: {
          type: "string",
          description: "Model ID such as local-mlx-zimage, local-mlx-ltx23, local-neural-edge-tts, higgsfield-cinema-4, flux-kontext-pro, veo-3-1.",
        },
        prompt: { type: "string", description: "Final positive prompt or spoken narration script (for voice)." },
        negativePrompt: { type: "string" },
        durationSec: { type: "number", default: 4 },
        width: { type: "integer", default: 896 },
        height: { type: "integer", default: 512 },
        imageUrl: { type: "string", description: "Optional relative project image path for image-to-video." },
        cameraMoveId: { type: "string", default: "dolly_push" },
        voice: { type: "string", default: "en-GB-ThomasNeural" },
      },
      required: ["modelId", "prompt"],
    },
  },
  {
    name: "media_mux_audio",
    description:
      "Combine a generated project MP4 video and MP3/WAV voiceover audio track into a 48kHz stereo muxed MP4 master.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string" },
        videoRelPath: { type: "string" },
        audioRelPath: { type: "string" },
        outputName: { type: "string", default: "coach_muxed_master.mp4" },
      },
      required: ["videoRelPath", "audioRelPath"],
    },
  },
  {
    name: "showdown_add",
    description:
      "Publish a generated video clip into MovieTime Showdown Lab for side-by-side playback and comparison.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string" },
        title: { type: "string" },
        videoRelPath: { type: "string" },
        engineLabel: { type: "string", default: "MovieTime MCP / Help Coach" },
        notes: { type: "string" },
      },
      required: ["title", "videoRelPath"],
    },
  },
];

export const STUDIO_TOOLS_MCP = STUDIO_TOOLS.map((t) => ({
  name: t.name,
  description: t.description,
  inputSchema: t.inputSchema,
}));

export const STUDIO_TOOLS_OPENAI = STUDIO_TOOLS.map((t) => ({
  type: "function" as const,
  function: {
    name: t.name,
    description: t.description,
    parameters: t.inputSchema,
  },
}));

function safeProjectMediaAbs(relPath: string): string {
  const clean = relPath.replace(/^\/api\/media\//, "").replace(/^\/+/, "");
  const rootAbs = path.resolve(DATA_ROOT);
  const abs = path.resolve(rootAbs, clean);
  if (!abs.startsWith(rootAbs + path.sep) || !fs.existsSync(abs)) {
    throw new Error(`Project media not found or outside workspace: ${relPath}`);
  }
  return abs;
}

function assertSafeText(...fields: Array<unknown>) {
  for (const f of fields) {
    if (typeof f === "string" && HARD_SAFETY_BLOCK_RE.test(f)) {
      throw new SafetyBlockError(
        "Blocked by mandatory safety policy: minor/underage and non-consensual content are strictly prohibited."
      );
    }
  }
}

async function runGenWithCompanionRetry(
  fn: () => Promise<RunCinemaGenerationResult>
): Promise<RunCinemaGenerationResult> {
  try {
    return await fn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes("429") && !/busy/i.test(msg)) throw err;
    const t0 = Date.now();
    while (Date.now() - t0 < 120_000) {
      const h = await probeCompanionHealth();
      if (!h.busy) return await fn();
      await new Promise((r) => setTimeout(r, 3000));
    }
    throw new Error("Timed out waiting for Mac GPU Companion slot (120s).");
  }
}

/**
 * Execute one of the 10 MovieTime Studio tools safely with server-side validation,
 * returning structured JSON + tracked media paths for Help Coach or MCP hosts.
 */
export async function executeStudioTool(
  toolName: string,
  rawArgs: Record<string, unknown>,
  ctx: StudioToolExecutionContext
): Promise<StudioToolResult> {
  const projectId = String(rawArgs.projectId || ctx.projectId || "5c5af5a5-878c-466f-b648-4421502771f7");
  const ageVerified = ctx.ageVerified18Plus === true;

  try {
    assertSafeText(rawArgs.query, rawArgs.idea, rawArgs.prompt, rawArgs.name, rawArgs.title);

    if (toolName === "studio_get_status") {
      const [settings, companion, ollama] = await Promise.all([
        getSettings(),
        probeCompanionHealth(),
        probeOllamaStatus(),
      ]);
      const readiness = await resolveProviderReadiness(settings);
      const installed = listInstalledModels();
      const activeStack = loadActiveProjectLoras(projectId);
      const readyProviders: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(readiness)) {
        readyProviders[k] = Boolean(v?.configured);
      }
      return {
        ok: true,
        data: {
          projectId,
          companion,
          ollama,
          deepseekConfigured: Boolean((settings.externalApis?.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim()),
          readyProviders,
          installedModelsCount: installed.length,
          installedSample: installed.slice(0, 8).map((i) => ({
            id: i.id,
            name: i.name,
            filename: i.filename,
            baseModel: i.baseModel,
            category: i.category,
          })),
          activeLoraStack: activeStack,
        },
      };
    }

    if (toolName === "studio_list_project_assets") {
      const bundle = await getProjectBundle(projectId).catch(() => null);
      if (!bundle) return { ok: false, error: `Project '${projectId}' not found.` };
      return {
        ok: true,
        data: {
          project: {
            id: bundle.project.id,
            title: bundle.project.title,
            genre: bundle.project.genre,
            aspectRatio: bundle.project.aspectRatio,
          },
          characters: bundle.characters.slice(0, 20).map((c) => ({
            id: c.id,
            name: c.name,
            role: c.role,
            promptDna: c.promptDna.slice(0, 180),
            frontImage: c.referenceImages?.front || "",
          })),
          locations: bundle.locations.slice(0, 12).map((l) => ({
            id: l.id,
            name: l.name,
            referenceImage: l.referenceImage || "",
          })),
          props: bundle.props.slice(0, 10).map((p) => ({ id: p.id, name: p.name })),
        },
      };
    }

    if (toolName === "lora_search_hubs") {
      const settings = await getSettings();
      const src = (String(rawArgs.source || "civitai") as ModelHubSource);
      const q = String(rawArgs.query || "").trim();
      const mType = String(rawArgs.modelType || "LORA");
      const bModel = String(rawArgs.baseModel || "ALL");
      const reqNsfw = String(rawArgs.nsfwFilter || "sfw") as NsfwFilterMode;
      const effectiveNsfw: NsfwFilterMode = ageVerified ? reqNsfw : "sfw";
      const limit = Math.min(20, Math.max(1, Number(rawArgs.limit) || 6));

      let items: RemoteModelItem[] = [];
      if (src === "civitai") {
        const res = await searchCivitaiModels({
          query: q,
          modelType: mType,
          baseModel: bModel,
          nsfwFilter: effectiveNsfw,
          ageVerified18Plus: ageVerified,
          limit: Math.max(limit * 2, 12),
          civitaiApiKey: (settings.externalApis?.civitaiApiKey || process.env.CIVITAI_API_KEY || "").trim(),
        });
        items = rankRemoteLorasByKeywords(res.items, q).slice(0, limit);
      } else if (src === "huggingface") {
        items = (
          await searchHuggingFaceModels({
            query: q,
            modelType: mType,
            baseModel: bModel,
            limit,
            hfToken: (settings.externalApis?.hfToken || process.env.HF_TOKEN || "").trim(),
          })
        ).filter((i) => ageVerified || !i.nsfw);
      } else if (src === "comfyui_manager") {
        items = await searchComfyUiManagerModels({ query: q, modelType: mType, baseModel: bModel, limit });
      } else if (src === "openmodeldb") {
        items = await searchOpenModelDb({ query: q, limit });
      } else {
        return { ok: false, error: `Unknown source hub '${src}'` };
      }

      return {
        ok: true,
        data: {
          source: src,
          effectiveNsfwFilter: effectiveNsfw,
          count: items.length,
          items: items.map((it) => ({
            id: it.id,
            name: it.name,
            baseModel: it.baseModel,
            modelType: it.modelType,
            ratingLabel: it.ratingLabel,
            nsfw: it.nsfw,
            fileName: it.fileName,
            fileSizeMb: it.fileSizeMb,
            triggerWords: it.trainedWords,
            downloadUrl: it.downloadUrl,
            pageUrl: it.pageUrl,
            downloads: it.downloads,
          })),
        },
      };
    }

    if (toolName === "lora_download") {
      const nsfw = Boolean(rawArgs.nsfw);
      if (nsfw && !ageVerified) {
        return { ok: false, error: "18+ age verification is required before downloading NSFW models." };
      }
      const url = String(rawArgs.downloadUrl || "").trim();
      const fileName = String(rawArgs.fileName || "lora_model.safetensors").trim();
      const name = String(rawArgs.name || fileName).trim();
      if (!url) return { ok: false, error: "downloadUrl is required." };

      const settings = await getSettings();
      const dl = startBackgroundModelDownload({
        name,
        downloadUrl: url,
        fileName,
        category: (String(rawArgs.category || "lora") as "lora" | "checkpoint" | "controlnet" | "upscaler" | "vae"),
        baseModel: String(rawArgs.baseModel || "Flux.1 D"),
        triggerWords: Array.isArray(rawArgs.triggerWords) ? rawArgs.triggerWords.map(String) : [],
        nsfw,
        nsfwLevel: nsfw ? 8 : 1,
        source: url.includes("huggingface") ? "huggingface" : "civitai",
        civitaiApiKey: (settings.externalApis?.civitaiApiKey || process.env.CIVITAI_API_KEY || "").trim(),
        hfToken: (settings.externalApis?.hfToken || process.env.HF_TOKEN || "").trim(),
      });

      const waitSec = Math.min(90, Math.max(0, Number(rawArgs.waitSeconds ?? 25)));
      const t0 = Date.now();
      let latest = dl;
      while (waitSec > 0 && Date.now() - t0 < waitSec * 1000) {
        const cur = listDownloads().find((d) => d.id === dl.id);
        if (cur) {
          latest = cur;
          if (cur.status === "completed" || cur.status === "failed") break;
        }
        await new Promise((r) => setTimeout(r, 1200));
      }

      return {
        ok: latest.status !== "failed",
        error: latest.error,
        data: latest,
        mediaOutputs: latest.status === "completed" ? { downloadedLora: latest.filename } : undefined,
      };
    }

    if (toolName === "lora_set_stack") {
      const rawList = Array.isArray(rawArgs.loras) ? (rawArgs.loras as Array<Record<string, unknown>>) : [];
      const installed = listInstalledModels();
      const entries: ActiveLoraEntry[] = [];
      for (const item of rawList) {
        const nsfw = Boolean(item.nsfw);
        if (nsfw && !ageVerified) {
          return { ok: false, error: "18+ age verification is required before activating NSFW LoRAs." };
        }
        const fn = String(item.filename || `${String(item.name || "lora")}.safetensors`);
        const match = installed.find((m) => m.filename === fn || m.id === String(item.id || ""));
        entries.push({
          id: String(item.id || match?.id || `lora_${Date.now()}`),
          name: String(item.name || match?.name || fn),
          filename: fn,
          category: "lora",
          baseModel: String(item.baseModel || match?.baseModel || "Flux.1 D"),
          weight: Number(item.weight ?? 0.85),
          clipWeight: Number(item.weight ?? 0.85),
          triggerWords: Array.isArray(item.triggerWords)
            ? item.triggerWords.map(String)
            : match?.triggerWords || [],
          enabled: true,
          injectTriggers: true,
          nsfw,
          localPath: match?.absPath,
          remoteUrl: item.remoteUrl ? String(item.remoteUrl) : undefined,
          source: match ? "local" : "custom",
        });
      }
      const saved = saveActiveProjectLoras(projectId, entries);
      return { ok: true, data: { activeStackCount: saved.length, activeStack: saved } };
    }

    if (toolName === "prompt_craft") {
      const mode = String(rawArgs.mode || "sfw") === "nsfw" ? "nsfw" : "sfw";
      if (mode === "nsfw" && !ageVerified) {
        return { ok: false, error: "18+ age verification is required before crafting NSFW prompts." };
      }
      const idea = String(rawArgs.idea || "").trim();
      const targetArchitecture = String(rawArgs.targetArchitecture || "Flux.1 D");
      const triggers = Array.isArray(rawArgs.triggerWords) ? rawArgs.triggerWords.map(String).filter(Boolean) : [];
      const [settings, ollama] = await Promise.all([getSettings(), probeOllamaStatus()]);
      const dsKey = (settings.externalApis?.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim();
      const dsBase = (settings.externalApis?.deepseekBaseUrl || process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, "");
      const dsModel = (settings.externalApis?.deepseekModel || process.env.DEEPSEEK_MODEL || "deepseek-chat").trim();

      const sys = `Craft a ${mode.toUpperCase()} prompt for "${targetArchitecture}". Include triggers cleanly: ${triggers.join(", ") || "none"}. Return JSON: {"positivePrompt":"...","negativePrompt":"..."}`;
      let positivePrompt = `${triggers.join(", ")}${triggers.length ? ", " : ""}${idea}, cinematic lighting, film texture, 35mm depth of field`;
      let negativePrompt = "blurry, morphing, extra limbs, distorted face, text, watermark";
      let backendUsed = "deterministic";

      if (dsKey) {
        const res = await fetch(`${dsBase}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${dsKey}` },
          body: JSON.stringify({
            model: dsModel,
            messages: [{ role: "system", content: sys }, { role: "user", content: idea }],
            stream: false,
            ...(/reasoner|r1/i.test(dsModel) ? {} : { temperature: 0.65, max_tokens: 450 }),
          }),
          signal: AbortSignal.timeout(30_000),
        });
        if (res.ok) {
          const d = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
          const txt = String(d?.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/gi, "");
          const m = txt.match(/\{[\s\S]*\}/);
          if (m) {
            const p = JSON.parse(m[0]);
            if (p.positivePrompt) positivePrompt = String(p.positivePrompt);
            if (p.negativePrompt) negativePrompt = String(p.negativePrompt);
            backendUsed = `deepseek:${dsModel}`;
          }
        }
      } else if (ollama.available && ollama.preferredModel) {
        const res = await fetch("http://127.0.0.1:11434/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: ollama.preferredModel,
            stream: false,
            format: "json",
            keep_alive: "5m",
            options: { num_ctx: 2048, num_predict: 380, temperature: 0.65 },
            messages: [{ role: "system", content: sys }, { role: "user", content: idea }],
          }),
          signal: AbortSignal.timeout(30_000),
        });
        if (res.ok) {
          const d = (await res.json()) as { message?: { content?: string } };
          const txt = String(d?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/gi, "");
          const m = txt.match(/\{[\s\S]*\}/);
          if (m) {
            const p = JSON.parse(m[0]);
            if (p.positivePrompt) positivePrompt = String(p.positivePrompt);
            if (p.negativePrompt) negativePrompt = String(p.negativePrompt);
            backendUsed = `ollama:${ollama.preferredModel}`;
          }
        }
      }
      for (const tw of triggers) {
        if (!positivePrompt.toLowerCase().includes(tw.toLowerCase())) {
          positivePrompt = `${tw}, ${positivePrompt}`;
        }
      }
      return { ok: true, data: { backendUsed, positivePrompt, negativePrompt, targetArchitecture, mode } };
    }

    if (toolName === "music_video_plan") {
      const styleId = String(rawArgs.styleId || "ravnir_viking");
      const style = MUSIC_VIDEO_STYLES.find((s) => s.id === styleId) || MUSIC_VIDEO_STYLES[0];
      const bpm = Math.max(60, Math.min(180, Number(rawArgs.bpm) || 112));
      const durationSec = Math.max(12, Math.min(120, Number(rawArgs.durationSec) || 32));
      const beatSec = 60 / bpm;
      const barSec = beatSec * 4;
      const cuts = Math.max(4, Math.round(durationSec / barSec));
      const shotDur = Math.round((durationSec / cuts) * 100) / 100;
      const moves = style.dropMoveIds.length > 0 ? style.dropMoveIds : style.verseMoveIds;
      const shots = Array.from({ length: cuts }, (_, i) => ({
        shotNumber: i + 1,
        startSec: Math.round(i * shotDur * 100) / 100,
        durationSec: shotDur,
        cameraMoveId: moves[i % moves.length] || style.defaultMoveId || "dolly_push",
        prompt: `${style.visualMotifs[i % Math.max(1, style.visualMotifs.length)] || style.name}, ${String(rawArgs.title || style.name)}, grade:${style.colorGradeId}`,
      }));
      return {
        ok: true,
        data: {
          title: String(rawArgs.title || style.name),
          styleId: style.id,
          bpm: Number(rawArgs.bpm) || style.defaultBpm || bpm,
          durationSec,
          sunoPrompt: style.sunoPrompt,
          lyriaPrompt: style.lyriaPrompt,
          negativePrompt: style.negativePrompt,
          shots,
        },
      };
    }

    if (toolName === "media_generate") {
      const settings = await getSettings();
      const modelId = String(rawArgs.modelId || "local-neural-edge-tts");
      const prompt = String(rawArgs.prompt || "").trim();
      if (!prompt) return { ok: false, error: "prompt is required for media_generate." };
      const stack = loadActiveProjectLoras(projectId).filter((l) => l.enabled && (!l.nsfw || ageVerified));
      const activeLorasPayload: ActiveLoraPayloadItem[] = stack.map((l) => ({
        name: l.name,
        filename: l.filename,
        weight: l.weight,
        clipWeight: l.clipWeight,
        triggerWords: l.triggerWords,
        injectTriggers: l.injectTriggers,
        localPath: l.localPath,
        remoteUrl: l.remoteUrl,
        baseModel: l.baseModel,
      }));

      const res = await runGenWithCompanionRetry(() =>
        runExternalCinemaGeneration({
          projectId,
          modelId,
          basePrompt: prompt,
          cameraMoveId: String(rawArgs.cameraMoveId || "dolly_push"),
          params: {
            durationSec: Number(rawArgs.durationSec || 4),
            duration_sec: String(rawArgs.durationSec || 4),
            duration: String(rawArgs.durationSec || 4),
            width: String(rawArgs.width || 896),
            height: String(rawArgs.height || 512),
            ...(rawArgs.negativePrompt ? { negative_prompt: String(rawArgs.negativePrompt) } : {}),
            ...(rawArgs.imageUrl ? { image_url: String(rawArgs.imageUrl) } : {}),
            ...(rawArgs.voice ? { voice: String(rawArgs.voice) } : {}),
            steps: modelId.includes("zimage") ? 8 : 20,
          },
          activeLoras: activeLorasPayload,
          settings,
        })
      );
      appendCinemaHistory(projectId, res);
      return {
        ok: true,
        data: res,
        mediaOutputs: {
          imageRelPath: res.modality === "image" ? res.relPath : undefined,
          videoRelPath: res.modality === "video" ? res.relPath : undefined,
          audioRelPath: res.modality === "voice" || res.modality === "music" ? res.relPath : undefined,
        },
      };
    }

    if (toolName === "media_mux_audio") {
      const vidAbs = safeProjectMediaAbs(String(rawArgs.videoRelPath || ""));
      const audAbs = safeProjectMediaAbs(String(rawArgs.audioRelPath || ""));
      const rawOut = path.basename(String(rawArgs.outputName || `mux_${Date.now()}.mp4`)).replace(/[^A-Za-z0-9._-]/g, "_");
      const outName = rawOut.endsWith(".mp4") ? rawOut : `${rawOut}.mp4`;
      const muxRel = path.posix.join("projects", projectId, "cinema_studio", outName);
      const muxAbs = path.join(DATA_ROOT, muxRel);
      fs.mkdirSync(path.dirname(muxAbs), { recursive: true });
      await execFileAsync(
        "ffmpeg",
        ["-y", "-i", vidAbs, "-i", audAbs, "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-shortest", muxAbs],
        { timeout: 45_000 }
      );
      return {
        ok: true,
        data: { muxedRelPath: muxRel, sizeBytes: fs.statSync(muxAbs).size },
        mediaOutputs: { finalMuxedVideoRelPath: muxRel },
      };
    }

    if (toolName === "showdown_add") {
      const vidRel = String(rawArgs.videoRelPath || "").trim();
      safeProjectMediaAbs(vidRel);
      const sdPath = path.join(DATA_ROOT, "projects", projectId, "showdowns.json");
      let runs: Array<Record<string, unknown>> = [];
      if (fs.existsSync(sdPath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(sdPath, "utf-8"));
          if (Array.isArray(parsed)) runs = parsed;
        } catch {}
      }
      const id = `showdown-mcp-${Date.now()}`;
      const entry = {
        id,
        title: String(rawArgs.title || "MCP Studio Render"),
        sceneSlug: "mcp-coach",
        description: String(rawArgs.notes || "Published via MovieTime MCP / Help Coach"),
        createdAt: new Date().toISOString(),
        variants: [
          {
            id: `var-${Date.now()}`,
            label: String(rawArgs.engineLabel || "MovieTime MCP / Help Coach"),
            workflow: "MovieTime MCP Server",
            engine: String(rawArgs.engineLabel || "Studio Agent"),
            controlMode: "MCP / Tool-Calling Agent",
            videoPath: vidRel,
            notes: String(rawArgs.notes || ""),
            score: 9,
          },
        ],
      };
      fs.mkdirSync(path.dirname(sdPath), { recursive: true });
      fs.writeFileSync(sdPath, JSON.stringify([entry, ...runs].slice(0, 30), null, 2), "utf-8");
      return { ok: true, data: { showdownId: id, entry } };
    }

    return { ok: false, error: `Unknown tool '${toolName}'.` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
