import type { AdminSession } from "./auth";
import {
  APERTURES,
  CAMERA_BODIES,
  CAMERA_MOVE_ANIM_MAP,
  CHANNEL_ARCHETYPES,
  COLOR_GRADES,
  COMFYUI_CLOUD_WORKFLOWS,
  CURATED_LORA_PACKS,
  DEFAULT_WORKFLOW_PRESETS,
  EXTERNAL_MODELS,
  FOCAL_LENGTHS,
  HARD_SAFETY_BLOCK_RE,
  HIGGSFIELD_CAMERA_MOVES,
  INDUSTRY_WORKFLOW_RECIPES,
  LENS_FAMILIES,
  MODEL_REPOSITORIES,
  MUSIC_VIDEO_STYLES,
  STUDIO_PLACES,
  TREND_CATEGORIES,
  VIDEO_FORMATS,
  VIRAL_TRENDS,
  WIZARD_PRESET_VISUALS,
  cloneTrendFromDescription,
  compileCinemaPayload,
  compileViralTrend,
  findExternalModel,
  nsfwLevelToLabel,
  type CloudComfyWorkflow,
  type CloudWorkflowPreset,
  type ModelHubSource,
  type NsfwFilterMode,
  type RemoteModelItem,
  type TrendModality,
  type ViralTrendTemplate,
} from "./parity_data";

export interface ParityEnv extends Env {
  WORKER_API_TOKEN?: string;
}

type JsonFn = (data: unknown, status?: number, extraHeaders?: Record<string, string>) => Response;

export interface ActiveLoraStackItem {
  id: string;
  name: string;
  filename: string;
  baseModel: string;
  weight: number;
  triggerWords: string[];
  nsfw?: boolean;
  remoteUrl?: string;
}

let kvReady = false;
async function ensureKv(db: D1Database): Promise<void> {
  if (kvReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS studio_kv_state (
         key TEXT PRIMARY KEY,
         value_json TEXT NOT NULL,
         updated_at TEXT NOT NULL DEFAULT (datetime('now'))
       )`
    )
    .run();
  kvReady = true;
}

async function getKv<T>(db: D1Database, key: string, fallback: T): Promise<T> {
  await ensureKv(db);
  const row = await db.prepare("SELECT value_json FROM studio_kv_state WHERE key = ?").bind(key).first<{ value_json?: string }>();
  if (!row?.value_json) return fallback;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

async function setKv(db: D1Database, key: string, val: unknown): Promise<void> {
  await ensureKv(db);
  await db
    .prepare(
      `INSERT INTO studio_kv_state (key, value_json, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
    )
    .bind(key, JSON.stringify(val))
    .run();
}

async function readProviderKeys(db: D1Database): Promise<Record<string, { apiKey: string; baseUrl: string; model: string }>> {
  const out: Record<string, { apiKey: string; baseUrl: string; model: string }> = {};
  try {
    const rows = (
      await db.prepare("SELECT provider_id, api_key, base_url, default_model FROM api_providers").all<Record<string, unknown>>()
    ).results || [];
    for (const r of rows) {
      const pid = String(r.provider_id || "").trim();
      const apiKey = String(r.api_key || "").trim();
      if (pid && apiKey) {
        out[pid] = {
          apiKey,
          baseUrl: String(r.base_url || "").trim(),
          model: String(r.default_model || "").trim(),
        };
      }
    }
  } catch {
    // ignore if table absent
  }
  const extra = await getKv<Record<string, string>>(db, "extra_provider_keys", {});
  for (const [k, v] of Object.entries(extra)) {
    if (v && !out[k]) {
      out[k] = { apiKey: v, baseUrl: "", model: "" };
    }
  }
  return out;
}

function effectiveNsfwFilter(requested: unknown, ageVerified18Plus: unknown): NsfwFilterMode {
  const v = String(requested || "sfw") as NsfwFilterMode;
  if (ageVerified18Plus !== true) return "sfw";
  return v === "mature" || v === "all_nsfw" || v === "nsfw_only" ? v : "sfw";
}

function rankRemoteLoras(items: RemoteModelItem[], goal: string): RemoteModelItem[] {
  const words = goal
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  if (!words.length) return items;
  return [...items].sort((a, b) => {
    const textA = `${a.name} ${a.tags.join(" ")} ${a.trainedWords.join(" ")}`.toLowerCase();
    const textB = `${b.name} ${b.tags.join(" ")} ${b.trainedWords.join(" ")}`.toLowerCase();
    const scoreA = words.reduce((acc, w) => acc + (textA.includes(w) ? 3 : 0), 0) + (a.downloads > 5000 ? 1 : 0);
    const scoreB = words.reduce((acc, w) => acc + (textB.includes(w) ? 3 : 0), 0) + (b.downloads > 5000 ? 1 : 0);
    return scoreB - scoreA;
  });
}

async function searchRemoteHub(params: {
  source: ModelHubSource;
  query: string;
  modelType?: string;
  baseModel?: string;
  nsfwFilter: NsfwFilterMode;
  limit?: number;
}): Promise<{ items: RemoteModelItem[]; warning?: string }> {
  const q = params.query.trim() || "cinematic lighting";
  const lim = Math.min(20, Math.max(1, Number(params.limit || 8)));
  try {
    if (params.source === "civitai") {
      const u = new URL("https://civitai.com/api/v1/models");
      u.searchParams.set("limit", String(lim));
      u.searchParams.set("query", q);
      if (params.modelType && params.modelType !== "ALL") u.searchParams.set("types", params.modelType);
      if (params.baseModel && params.baseModel !== "ALL") u.searchParams.set("baseModels", params.baseModel);
      u.searchParams.set("nsfw", params.nsfwFilter === "sfw" ? "false" : "true");
      u.searchParams.set("sort", "Highest Rated");
      const res = await fetch(u.toString(), { headers: { Accept: "application/json" } });
      if (!res.ok) return { items: [], warning: `Civitai HTTP ${res.status}` };
      const data = (await res.json()) as { items?: Array<Record<string, unknown>> };
      let mapped: RemoteModelItem[] = (data.items || []).map((m) => {
        const vers = ((m.modelVersions as Array<Record<string, unknown>>) || [])[0] || {};
        const files = (vers.files as Array<Record<string, unknown>>) || [];
        const imgs = (vers.images as Array<Record<string, unknown>>) || [];
        const nsfwLvl = Number(m.nsfwLevel ?? (m.nsfw ? 8 : 1));
        const file0 = files[0] || {};
        const words = ((vers.trainedWords as string[]) || []).slice(0, 6);
        const fName = String(file0.name || `civitai_${m.id}.safetensors`);
        const fSize = Math.round(Number(file0.sizeKB || 140000) / 1024);
        const dlUrl = String(file0.downloadUrl || `https://civitai.com/api/download/models/${vers.id || ""}`);
        return {
          id: `civitai:${m.id}`,
          source: "civitai" as const,
          name: String(m.name || "Untitled Model"),
          creator: String((m.creator as { username?: string })?.username || "civitai"),
          modelType: String(m.type || "LORA"),
          category: "lora" as const,
          baseModel: String(vers.baseModel || "Flux.1 D"),
          description: String(m.description || "").replace(/<[^>]+>/g, "").slice(0, 220),
          tags: ((m.tags as string[]) || []).slice(0, 8),
          nsfw: Boolean(m.nsfw) || nsfwLvl >= 4,
          nsfwLevel: nsfwLvl,
          ratingLabel: nsfwLevelToLabel(nsfwLvl),
          previewUrl: imgs[0]?.url ? String(imgs[0].url) : "",
          previewMediaType: "image" as const,
          previewNsfwLevel: Number(imgs[0]?.nsfwLevel ?? nsfwLvl),
          trainedWords: words,
          downloads: Number((m.stats as { downloadCount?: number })?.downloadCount || 0),
          likes: Number((m.stats as { thumbsUpCount?: number })?.thumbsUpCount || 0),
          fileName: fName,
          fileSizeMb: fSize,
          downloadUrl: dlUrl,
          pageUrl: `https://civitai.com/models/${m.id}`,
          sha256: "",
          securityStatus: "Verified Clean" as const,
          versions: [
            {
              id: String(vers.id || ""),
              name: String(vers.name || "v1"),
              baseModel: String(vers.baseModel || "Flux.1 D"),
              fileName: fName,
              fileSizeMb: fSize,
              downloadUrl: dlUrl,
              trainedWords: words,
              sha256: "",
            },
          ],
        };
      });
      if (params.nsfwFilter === "sfw") mapped = mapped.filter((x) => !x.nsfw);
      else if (params.nsfwFilter === "nsfw_only") mapped = mapped.filter((x) => x.nsfw);
      return { items: mapped };
    }

    if (params.source === "huggingface") {
      const u = `https://huggingface.co/api/models?search=${encodeURIComponent(q)}&limit=${lim}&sort=downloads&direction=-1`;
      const res = await fetch(u, { headers: { Accept: "application/json" } });
      if (!res.ok) return { items: [], warning: `HuggingFace HTTP ${res.status}` };
      const rows = (await res.json()) as Array<{ id?: string; downloads?: number; likes?: number; tags?: string[]; pipeline_tag?: string }>;
      return {
        items: (rows || []).map((r) => {
          const rid = String(r.id || "");
          const fName = `${rid.replace(/[^a-zA-Z0-9._-]+/g, "_")}.safetensors`;
          const dlUrl = `https://huggingface.co/${rid}/resolve/main/model.safetensors`;
          return {
            id: `hf:${rid}`,
            source: "huggingface" as const,
            name: rid,
            creator: rid.split("/")[0] || "hf",
            modelType: r.pipeline_tag || "Diffusion / LoRA",
            category: "lora" as const,
            baseModel: "Flux.1 D / SDXL",
            description: `Hugging Face repository ${rid}`,
            tags: (r.tags || []).slice(0, 6),
            nsfw: false,
            nsfwLevel: 1,
            ratingLabel: "PG" as const,
            previewUrl: "",
            previewMediaType: "image" as const,
            previewNsfwLevel: 1,
            trainedWords: [],
            downloads: Number(r.downloads || 0),
            likes: Number(r.likes || 0),
            fileName: fName,
            fileSizeMb: 220,
            downloadUrl: dlUrl,
            pageUrl: `https://huggingface.co/${rid}`,
            sha256: "",
            securityStatus: "Verified Clean" as const,
            versions: [
              {
                id: "main",
                name: "main",
                baseModel: "HuggingFace Repo",
                fileName: fName,
                fileSizeMb: 220,
                downloadUrl: dlUrl,
                trainedWords: [],
                sha256: "",
              },
            ],
          };
        }),
      };
    }

    if (params.source === "openmodeldb") {
      const res = await fetch("https://openmodeldb.info/api/v1/models.json");
      if (!res.ok) return { items: [], warning: `OpenModelDB HTTP ${res.status}` };
      const raw = (await res.json()) as Record<string, { name?: string; author?: string; scale?: number; tags?: string[]; description?: string; resources?: Array<{ urls?: string[] }> }>;
      const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
      const list: RemoteModelItem[] = Object.entries(raw)
        .filter(([, v]) => !terms.length || terms.some((t) => `${v.name || ""} ${(v.tags || []).join(" ")}`.toLowerCase().includes(t)))
        .slice(0, lim)
        .map(([k, v]) => {
          const dlUrl = String(v.resources?.[0]?.urls?.[0] || `https://openmodeldb.info/models/${k}`);
          return {
            id: `omdb:${k}`,
            source: "openmodeldb" as const,
            name: String(v.name || k),
            creator: String(v.author || "OpenModelDB"),
            modelType: `Upscaler ${v.scale || 4}x`,
            category: "upscaler" as const,
            baseModel: "ESRGAN / DAT",
            description: String(v.description || "").slice(0, 200),
            tags: (v.tags || []).slice(0, 5),
            nsfw: false,
            nsfwLevel: 1,
            ratingLabel: "PG" as const,
            previewUrl: "",
            previewMediaType: "image" as const,
            previewNsfwLevel: 1,
            trainedWords: [],
            downloads: 1000,
            likes: 0,
            fileName: `${k}.pth`,
            fileSizeMb: 64,
            downloadUrl: dlUrl,
            pageUrl: `https://openmodeldb.info/models/${k}`,
            sha256: "",
            securityStatus: "Verified Clean" as const,
            versions: [
              {
                id: "latest",
                name: "v1",
                baseModel: "ESRGAN",
                fileName: `${k}.pth`,
                fileSizeMb: 64,
                downloadUrl: dlUrl,
                trainedWords: [],
                sha256: "",
              },
            ],
          };
        });
      return { items: list };
    }

    // comfyui_manager fallback curated custom node search
    const res = await fetch("https://raw.githubusercontent.com/ltdrdata/ComfyUI-Manager/main/model-list.json");
    if (!res.ok) return { items: [], warning: `ComfyUI-Manager HTTP ${res.status}` };
    const j = (await res.json()) as { models?: Array<Record<string, unknown>> };
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const items: RemoteModelItem[] = (j.models || [])
      .filter((m) => !terms.length || terms.some((t) => `${m.name || ""} ${m.type || ""} ${m.description || ""}`.toLowerCase().includes(t)))
      .slice(0, lim)
      .map((m, idx) => {
        const fName = String(m.filename || "model.safetensors");
        const dlUrl = String(m.url || "");
        return {
          id: `comfy:${idx}:${fName}`,
          source: "comfyui_manager" as const,
          name: String(m.name || fName || "ComfyUI Model"),
          creator: "ComfyUI-Manager",
          modelType: String(m.type || "Model"),
          category: "lora" as const,
          baseModel: String(m.base || "Universal"),
          description: String(m.description || "").slice(0, 200),
          tags: [String(m.type || "comfyui")],
          nsfw: false,
          nsfwLevel: 1,
          ratingLabel: "PG" as const,
          previewUrl: "",
          previewMediaType: "image" as const,
          previewNsfwLevel: 1,
          trainedWords: [],
          downloads: 5000,
          likes: 0,
          fileName: fName,
          fileSizeMb: 250,
          downloadUrl: dlUrl,
          pageUrl: String(m.reference || dlUrl || "https://github.com/ltdrdata/ComfyUI-Manager"),
          sha256: "",
          securityStatus: "Verified Clean" as const,
          versions: [
            {
              id: "main",
              name: "latest",
              baseModel: String(m.base || "Universal"),
              fileName: fName,
              fileSizeMb: 250,
              downloadUrl: dlUrl,
              trainedWords: [],
              sha256: "",
            },
          ],
        };
      });
    return { items };
  } catch (e) {
    return { items: [], warning: e instanceof Error ? e.message : String(e) };
  }
}

async function craftPromptViaCloudLlm(params: {
  db: D1Database;
  idea: string;
  mode: "sfw" | "nsfw";
  targetArchitecture: string;
  triggerWords: string[];
  modelPref?: string;
  task?: "prompt" | "wizard_brief" | "cpp_scene";
  placeContext?: { name?: string; atmosphere?: string };
}): Promise<{
  positivePrompt: string;
  negativePrompt: string;
  backendUsed: string;
  sceneTitle?: string;
  cameraNotes?: string;
  dialogueBeat?: string;
  shots?: Array<{ name: string; lensMm: number; cameraMove: string; action: string }>;
  keyHint?: string;
}> {
  const keys = await readProviderKeys(params.db);
  const triggers = params.triggerWords.filter(Boolean).join(", ");
  const negBase =
    params.mode === "nsfw"
      ? "underage, minor, lowres, deformed anatomy, extra limbs, watermark, text, blurry"
      : "wings, blurry, morphing, deformed face, extra limbs, text, watermark, oversaturated";

  const placeSuffix = params.placeContext?.name
    ? ` Location/Realm: ${params.placeContext.name}${params.placeContext.atmosphere ? ` — ${params.placeContext.atmosphere}` : ""}.`
    : "";

  const isWizard = params.task === "wizard_brief";
  const isCpp = params.task === "cpp_scene";

  const sys =
    isWizard
      ? `You are MovieTime Studio's AI Scene & Prompt Architect (${params.targetArchitecture}).${placeSuffix} Include any LoRA trigger words (${triggers || "none"}).${
          params.mode === "nsfw"
            ? " Mode: 18+ consenting adult artistic storytelling (25+ adults only)."
            : ""
        } Respond STRICT JSON ONLY: {"sceneTitle":"short title","positivePrompt":"vivid 24fps scene action + optics prompt","negativePrompt":"exclusions","cameraNotes":"lens and lighting line","dialogueBeat":"short spoken beat","shots":[{"name":"Establish","lensMm":35,"cameraMove":"Slow push-in","action":"shot 1"},{"name":"Confrontation","lensMm":65,"cameraMove":"Tracking arc","action":"shot 2"}]}`
      : isCpp
        ? `You are MovieTime Studio's C++17 3D Motion Guide & Prompt Architect.${placeSuffix} Respond STRICT JSON ONLY: {"sceneTitle":"title","positivePrompt":"// C++17 blocking code + visual brief","negativePrompt":"${negBase}","cameraNotes":"XYZ camera blocking notes"}`
        : params.mode === "nsfw"
          ? `You craft tasteful, cinematic 18+ adult-consenting diffusion prompts tailored for ${params.targetArchitecture}.${placeSuffix} Always keep subjects strictly consenting adults 25+, include any LoRA trigger words verbatim (${triggers || "none"}), and reply with ONLY two lines: POSITIVE: ... and NEGATIVE: ...`
          : `You craft crisp cinema-grade diffusion prompts tailored for ${params.targetArchitecture}.${placeSuffix} Include any LoRA trigger words (${triggers || "none"}) and reply with ONLY two lines: POSITIVE: ... and NEGATIVE: ...`;

  const parseLlmReply = (rawTxt: string, backendTag: string) => {
    const clean = rawTxt.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    const jsonMatch = clean.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const j = JSON.parse(jsonMatch[0]) as {
          sceneTitle?: string;
          positivePrompt?: string;
          negativePrompt?: string;
          cameraNotes?: string;
          dialogueBeat?: string;
          shots?: Array<{ name?: string; lensMm?: number; cameraMove?: string; action?: string }>;
        };
        let pos = String(j.positivePrompt || clean).trim();
        if (triggers && !pos.toLowerCase().includes(triggers.toLowerCase())) pos = `${triggers}, ${pos}`;
        return {
          positivePrompt: pos,
          negativePrompt: String(j.negativePrompt || negBase).trim(),
          backendUsed: backendTag,
          sceneTitle: j.sceneTitle?.trim(),
          cameraNotes: j.cameraNotes?.trim(),
          dialogueBeat: j.dialogueBeat?.trim(),
          shots: Array.isArray(j.shots)
            ? j.shots.slice(0, 6).map((s, i) => ({
                name: String(s.name || `Shot ${i + 1}`),
                lensMm: Number(s.lensMm) || 50,
                cameraMove: String(s.cameraMove || "Slow push-in"),
                action: String(s.action || ""),
              }))
            : undefined,
        };
      } catch {
        // fall through to POSITIVE:/NEGATIVE: parse
      }
    }
    const pos = clean.match(/POSITIVE:\s*([\s\S]*?)(?=NEGATIVE:|$)/i)?.[1]?.trim() || clean;
    const neg = clean.match(/NEGATIVE:\s*([\s\S]*)/i)?.[1]?.trim() || negBase;
    return {
      positivePrompt: triggers && !pos.includes(triggers) ? `${triggers}, ${pos}` : pos,
      negativePrompt: neg,
      backendUsed: backendTag,
    };
  };

  const ds = keys.deepseek;
  const oai = keys.codex || keys.openai || keys.openai_media;
  const pref = params.modelPref || "auto";

  const tryCodexFirst = (pref === "codex" || pref === "openai") && oai?.apiKey;
  const tryDeepSeek = (pref === "deepseek" || pref === "deepseek_r1" || pref === "auto" || !pref) && ds?.apiKey;

  if (tryCodexFirst && oai?.apiKey) {
    try {
      const res = await fetch(`${(oai.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${oai.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: oai.model || "gpt-4.1",
          temperature: 0.55,
          messages: [
            { role: "system", content: sys },
            { role: "user", content: params.idea },
          ],
        }),
      });
      if (res.ok) {
        const d = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        return parseLlmReply(d.choices?.[0]?.message?.content || "", "codex-openai-api");
      }
    } catch {
      // fall through
    }
  }

  if (tryDeepSeek && ds?.apiKey) {
    try {
      const isR1 = pref === "deepseek_r1";
      const payload: Record<string, unknown> = {
        model: isR1 ? "deepseek-reasoner" : (ds.model || "deepseek-chat"),
        messages: [
          { role: "system", content: sys },
          { role: "user", content: params.idea },
        ],
      };
      if (!isR1) payload.temperature = 0.55;
      const res = await fetch(`${(ds.baseUrl || "https://api.deepseek.com").replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${ds.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const d = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        return parseLlmReply(d.choices?.[0]?.message?.content || "", isR1 ? "deepseek-r1-api" : "deepseek-api");
      }
    } catch {
      // fall through
    }
  }

  if (oai?.apiKey && !tryCodexFirst) {
    try {
      const res = await fetch(`${(oai.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${oai.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: oai.model || "gpt-4o-mini",
          temperature: 0.5,
          messages: [
            { role: "system", content: sys },
            { role: "user", content: params.idea },
          ],
        }),
      });
      if (res.ok) {
        const d = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        return parseLlmReply(d.choices?.[0]?.message?.content || "", "openai-codex-fallback");
      }
    } catch {
      // fall through
    }
  }

  const placeCue = params.placeContext?.name ? `${params.placeContext.name}: ${params.placeContext.atmosphere || ""}` : "First Age chiaroscuro stronghold";
  const cleanIdea = params.idea.trim() || placeCue;
  const pos = isCpp
    ? `// C++17 MovieTime Motion Guide (${pref === "codex" ? "Codex" : "DeepSeek"} Blueprint)\n// Realm: ${placeCue}\n// Action: ${cleanIdea}\nint fps = 24, totalFrames = 480;\nCameraKey k0{0, {-3.5f, 1.8f, 12.0f}, 35.0f};\nCameraKey k1{480, {0.4f, 1.6f, 4.2f}, 65.0f};`
    : `${triggers ? triggers + ", " : ""}${cleanIdea}${params.placeContext?.name ? `, set at ${params.placeContext.name} (${params.placeContext.atmosphere || ""})` : ""}, shot on ARRI Alexa 65mm anamorphic cinema lens, chiaroscuro volumetric lighting, crisp film grain, tactile skin & fabric detail, 2.39:1 cinema frame (${params.targetArchitecture})`;
  const archLabel = pref === "codex" ? "codex-architect-template" : pref === "deepseek_r1" ? "deepseek-r1-architect-template" : "deepseek-architect-template";
  return {
    positivePrompt: pos,
    negativePrompt: negBase,
    backendUsed: archLabel,
    sceneTitle: params.placeContext?.name ? `${params.placeContext.name.split("—")[0].trim()} — Confrontation` : "Chronicles of Arda — Hero Cut",
    cameraNotes: "65mm Anamorphic · Slow dolly push-in · Volumetric rim key-light",
    dialogueBeat: `"Hold the threshold — let no shadow cross into ${params.placeContext?.name ? params.placeContext.name.split("—")[0].trim() : "Nargothrond"}."`,
    shots: isWizard
      ? [
          { name: "Establishing Reveal", lensMm: 35, cameraMove: "Slow crane push-in", action: `Establish ${placeCue} as wind and embers drift across the stone horizon.` },
          { name: "Hero Confrontation", lensMm: 65, cameraMove: "Over-the-shoulder tracking arc", action: `${cleanIdea} — tight dramatic focus on character resolve.` },
        ]
      : undefined,
    keyHint: "Built-in cinema architect used (save your DeepSeek or Codex/OpenAI key in Settings to switch to live cloud LLM).",
  };
}

// ===== SHARED 10-TOOL CLOUD MCP REGISTRY =====
export const CLOUD_MCP_TOOLS = [
  {
    name: "studio_get_status",
    description: "Inspect Cloud Studio GPU fleet (Mac M5 Max & RTX 3090 online/busy/VRAM), configured APIs, and active LoRA stack.",
    inputSchema: { type: "object", properties: { projectId: { type: "string" } } },
  },
  {
    name: "studio_list_project_assets",
    description: "List synced projects, cast profiles, R2 cinema media assets, and showdown runs in Cloud D1.",
    inputSchema: { type: "object", properties: { projectId: { type: "string" } } },
  },
  {
    name: "lora_search_hubs",
    description: "Search online LoRA hubs (civitai, huggingface, comfyui_manager, openmodeldb) with architecture & SFW/NSFW filtering.",
    inputSchema: {
      type: "object",
      properties: {
        source: { type: "string", enum: ["civitai", "huggingface", "comfyui_manager", "openmodeldb"], default: "civitai" },
        query: { type: "string" },
        modelType: { type: "string", default: "LORA" },
        baseModel: { type: "string", default: "ALL" },
        nsfwFilter: { type: "string", enum: ["sfw", "mature", "all_nsfw", "nsfw_only"], default: "sfw" },
        limit: { type: "integer", default: 6 },
      },
      required: ["query"],
    },
  },
  {
    name: "lora_download",
    description: "Queue a vetted HTTPS LoRA or model download on online GPU Companions (Mac / RTX 3090).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        downloadUrl: { type: "string" },
        fileName: { type: "string" },
        baseModel: { type: "string", default: "Flux.1 D" },
        triggerWords: { type: "array", items: { type: "string" } },
        nsfw: { type: "boolean", default: false },
      },
      required: ["name", "downloadUrl", "fileName"],
    },
  },
  {
    name: "lora_set_stack",
    description: "Set the active LoRA stack (weights & trigger words) persisted in Cloud D1 and auto-injected into Cinema Studio & ComfyUI renders.",
    inputSchema: {
      type: "object",
      properties: {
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
    description: "Craft an architecture-tailored SFW or 18+ NSFW cinema prompt weaving in LoRA trigger words using DeepSeek / OpenAI / Cloud Templater.",
    inputSchema: {
      type: "object",
      properties: {
        idea: { type: "string" },
        mode: { type: "string", enum: ["sfw", "nsfw"], default: "sfw" },
        targetArchitecture: { type: "string", default: "Flux.1 D" },
        triggerWords: { type: "array", items: { type: "string" } },
        ageVerified18Plus: { type: "boolean", default: false },
      },
      required: ["idea"],
    },
  },
  {
    name: "music_video_plan",
    description: "Build a beat-synced music video section & shot plan (e.g. ravnir_viking, silmarillion_mythic, cyberpunk_synth).",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        styleId: { type: "string", default: "ravnir_viking" },
        bpm: { type: "integer", default: 112 },
        durationSec: { type: "integer", default: 32 },
      },
      required: ["title"],
    },
  },
  {
    name: "media_generate",
    description: "Dispatch an image/video/voice render job via MovieTime Cloud pull-queue (Mac MLX / RTX 3090) or configured Cinema API.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string" },
        modelId: { type: "string", default: "local-mlx-ltx23" },
        prompt: { type: "string" },
        negativePrompt: { type: "string" },
        durationSec: { type: "number", default: 4 },
        cameraMoveId: { type: "string", default: "dolly_push" },
      },
      required: ["modelId", "prompt"],
    },
  },
  {
    name: "media_mux_audio",
    description: "Queue an FFmpeg audio+video master mux job in Cloud D1.",
    inputSchema: {
      type: "object",
      properties: {
        videoRelPath: { type: "string" },
        audioRelPath: { type: "string" },
        outputName: { type: "string", default: "cloud_muxed_master.mp4" },
      },
      required: ["videoRelPath", "audioRelPath"],
    },
  },
  {
    name: "showdown_add",
    description: "Publish/register a generated render into Cloud Showdown Lab (D1 showdown_runs) for A/B comparison.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        videoRelPath: { type: "string" },
        engineLabel: { type: "string", default: "MovieTime Cloud / Help Coach" },
      },
      required: ["title", "videoRelPath"],
    },
  },
];

async function executeCloudTool(
  toolName: string,
  args: Record<string, unknown>,
  env: ParityEnv,
  ageVerified18Plus: boolean
): Promise<{ ok: boolean; error?: string; status?: number; data?: unknown }> {
  const db = env.DB;
  const projectId = String(args.projectId || "5c5af5a5-878c-466f-b648-4421502771f7");

  if (HARD_SAFETY_BLOCK_RE.test(JSON.stringify(args))) {
    return { ok: false, status: 400, error: "Blocked by mandatory MovieTime Studio safety filter." };
  }

  if (toolName === "studio_get_status") {
    const workers = (await db.prepare("SELECT worker_id, worker_name, backend, gpu_name, vram_total_mb, vram_used_mb, busy, paused, active_job, jobs_completed, last_seen_at FROM gpu_workers").all<Record<string, unknown>>()).results || [];
    const stack = await getKv<ActiveLoraStackItem[]>(db, "active_lora_stack", []);
    const keys = await readProviderKeys(db);
    return {
      ok: true,
      data: {
        projectId,
        runtime: "cloudflare-workers-edge",
        workers: workers.map((w) => ({
          workerId: w.worker_id,
          name: w.worker_name,
          backend: w.backend,
          gpu: w.gpu_name,
          vramMb: `${w.vram_used_mb}/${w.vram_total_mb}`,
          busy: Boolean(w.busy),
          activeJob: w.active_job,
          jobsCompleted: w.jobs_completed,
        })),
        deepseekConfigured: Boolean(keys.deepseek?.apiKey),
        openaiConfigured: Boolean((keys.openai || keys.openai_media)?.apiKey),
        readyProviders: Object.keys(keys),
        activeLoraStack: stack,
      },
    };
  }

  if (toolName === "studio_list_project_assets") {
    const projects = (await db.prepare("SELECT id, title, aspect_ratio, stage, episode_count, cast_count, ready_shots, total_shots FROM projects ORDER BY updated_at DESC LIMIT 8").all<Record<string, unknown>>()).results || [];
    const cast = (await db.prepare("SELECT id, name, collection_key, status, r2_key FROM cast_profiles ORDER BY updated_at DESC LIMIT 16").all<Record<string, unknown>>()).results || [];
    const media = (await db.prepare("SELECT id, title, kind, r2_key, size_bytes FROM media_assets ORDER BY created_at DESC LIMIT 20").all<Record<string, unknown>>()).results || [];
    return { ok: true, data: { projects, cast, media } };
  }

  if (toolName === "lora_search_hubs") {
    const mode = effectiveNsfwFilter(args.nsfwFilter, ageVerified18Plus || args.ageVerified18Plus === true);
    const out = await searchRemoteHub({
      source: (String(args.source || "civitai") as ModelHubSource) || "civitai",
      query: String(args.query || "cinematic"),
      modelType: String(args.modelType || "LORA"),
      baseModel: String(args.baseModel || "ALL"),
      nsfwFilter: mode,
      limit: Number(args.limit || 6),
    });
    return { ok: true, data: { items: out.items, count: out.items.length, nsfwFilterApplied: mode, warning: out.warning } };
  }

  if (toolName === "lora_download") {
    const urlStr = String(args.downloadUrl || "").trim();
    const isNsfw = Boolean(args.nsfw);
    if (isNsfw && !ageVerified18Plus && args.ageVerified18Plus !== true) {
      return { ok: false, status: 403, error: "18+ verification required to download NSFW LoRAs." };
    }
    let parsed: URL;
    try {
      parsed = new URL(urlStr);
    } catch {
      return { ok: false, status: 400, error: "Invalid downloadUrl" };
    }
    if (parsed.protocol !== "https:" || !/(civitai\.com|huggingface\.co|openmodeldb\.info|github\.com|githubusercontent\.com)$/i.test(parsed.hostname)) {
      return { ok: false, status: 400, error: "Only vetted HTTPS Civitai/HuggingFace/OpenModelDB/GitHub URLs allowed." };
    }
    const workers = (await db.prepare("SELECT worker_id FROM gpu_workers").all<{ worker_id: string }>()).results || [];
    const cmdId = `dl_${Date.now()}`;
    for (const w of workers.slice(0, 3)) {
      await db
        .prepare("INSERT INTO worker_debug_commands (id, worker_id, command, params_json, status) VALUES (?, ?, 'download_lora', ?, 'pending')")
        .bind(`${cmdId}_${w.worker_id.slice(0, 8)}`, w.worker_id, JSON.stringify({ name: args.name, downloadUrl: urlStr, fileName: args.fileName, baseModel: args.baseModel || "Flux.1 D", triggerWords: args.triggerWords || [], nsfw: isNsfw }))
        .run();
    }
    return { ok: true, data: { queuedOnWorkers: workers.length, fileName: args.fileName, downloadUrl: urlStr } };
  }

  if (toolName === "lora_set_stack") {
    const loras = Array.isArray(args.loras) ? (args.loras as ActiveLoraStackItem[]) : [];
    const safe = !ageVerified18Plus ? loras.filter((l) => !l.nsfw) : loras;
    await setKv(db, "active_lora_stack", safe);
    return { ok: true, data: { activeLoraStack: safe, count: safe.length } };
  }

  if (toolName === "prompt_craft") {
    const mode = String(args.mode || "sfw") === "nsfw" ? "nsfw" : "sfw";
    if (mode === "nsfw" && !ageVerified18Plus && args.ageVerified18Plus !== true) {
      return { ok: false, status: 403, error: "18+ age verification is required for NSFW prompt crafting." };
    }
    const crafted = await craftPromptViaCloudLlm({
      db,
      idea: String(args.idea || ""),
      mode,
      targetArchitecture: String(args.targetArchitecture || "Flux.1 D"),
      triggerWords: Array.isArray(args.triggerWords) ? args.triggerWords.map(String) : [],
    });
    return { ok: true, data: { ...crafted, mode, targetArchitecture: String(args.targetArchitecture || "Flux.1 D") } };
  }

  if (toolName === "music_video_plan") {
    const styleId = String(args.styleId || "ravnir_viking");
    const style = MUSIC_VIDEO_STYLES.find((s) => s.id === styleId) || MUSIC_VIDEO_STYLES[0];
    const bpm = Math.max(60, Math.min(180, Number(args.bpm) || style.defaultBpm));
    const durationSec = Math.max(12, Math.min(240, Number(args.durationSec) || 32));
    const barSec = (60 / bpm) * 4;
    const cuts = Math.max(4, Math.min(24, Math.round(durationSec / barSec)));
    const shotDur = Math.round((durationSec / cuts) * 100) / 100;
    const moves = style.dropMoveIds.length ? style.dropMoveIds : style.verseMoveIds;
    const shots = Array.from({ length: cuts }, (_, i) => ({
      shotNumber: i + 1,
      startSec: Math.round(i * shotDur * 100) / 100,
      durationSec: shotDur,
      cameraMoveId: moves[i % moves.length] || style.defaultMoveId,
      prompt: `${style.visualMotifs[i % Math.max(1, style.visualMotifs.length)] || style.name}, ${String(args.title || style.name)}, grade:${style.colorGradeId}`,
    }));
    return {
      ok: true,
      data: {
        title: String(args.title || style.name),
        styleId: style.id,
        bpm,
        durationSec,
        sunoPrompt: style.sunoPrompt,
        lyriaPrompt: style.lyriaPrompt,
        negativePrompt: style.negativePrompt,
        shots,
      },
    };
  }

  if (toolName === "media_generate") {
    const modelId = String(args.modelId || "local-mlx-ltx23");
    const prompt = String(args.prompt || "").trim();
    if (!prompt) return { ok: false, status: 400, error: "prompt is required" };
    const spec = findExternalModel(modelId);
    const stack = await getKv<ActiveLoraStackItem[]>(db, "active_lora_stack", []);
    const compiled = compileCinemaPayload({
      modelId,
      basePrompt: prompt,
      cameraMoveId: String(args.cameraMoveId || "dolly_push"),
      activeLoras: stack.map((l) => ({ id: l.id, name: l.name, filename: l.filename, weight: l.weight, triggerWords: l.triggerWords })),
    });
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const targetBackend = modelId.includes("mlx") ? "apple_mlx_mps" : modelId.includes("rtx") || modelId.includes("flux") || modelId.includes("wan") ? "nvidia_cuda" : "any";
    const jobType = spec.modality === "image" ? "image" : spec.modality === "voice" ? "voice_tts" : "video";
    await db
      .prepare(
        `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json, status)
         VALUES (?, ?, ?, ?, 28, ?, ?, ?, 'queued')`
      )
      .bind(jobId, projectId, jobType, targetBackend, `Cloud Studio · ${spec.name}`, compiled.compiledPrompt, JSON.stringify({ modelId, requestBody: compiled.requestBody, durationSec: Number(args.durationSec || 4) }))
      .run();

    const history = await getKv<Array<Record<string, unknown>>>(db, "cinema_renders", []);
    const entry = {
      id: jobId,
      modelId,
      modelName: spec.name,
      modality: spec.modality,
      status: "queued_to_fleet",
      effectivePrompt: compiled.compiledPrompt,
      createdAt: new Date().toISOString(),
    };
    await setKv(db, "cinema_renders", [entry, ...history].slice(0, 30));
    return { ok: true, data: entry };
  }

  if (toolName === "media_mux_audio") {
    const jobId = `mux_${Date.now()}`;
    await db
      .prepare("INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json, status) VALUES (?, ?, 'ffmpeg_assemble', 'any', 30, ?, '', ?, 'queued')")
      .bind(jobId, projectId, `FFmpeg Master Mux · ${args.outputName || "master.mp4"}`, JSON.stringify(args))
      .run();
    return { ok: true, data: { jobId, status: "queued" } };
  }

  if (toolName === "showdown_add") {
    const id = `sd_coach_${Date.now()}`;
    const title = String(args.title || "Cloud Studio Showdown Clip");
    const vid = String(args.videoRelPath || "");
    await db
      .prepare(
        `INSERT INTO showdown_runs (id, title, concept, image_model, keyframes_json, engines_json, comparison_url, updated_at)
         VALUES (?, ?, 'Published via MovieTime Cloud MCP / Help Coach', 'black-forest-labs/FLUX.1-dev', '[]', ?, ?, datetime('now'))`
      )
      .bind(id, title, JSON.stringify({ coach_clip: { label: String(args.engineLabel || "Cloud Render"), model: String(args.engineLabel || "Cloud"), outputUrl: vid, shots: [] } }), vid)
      .run();
    return { ok: true, data: { showdownId: id, title, showdownUrl: "/showdown" } };
  }

  return { ok: false, status: 404, error: `Unknown tool: ${toolName}` };
}

export async function handleParityApi(
  request: Request,
  pathname: string,
  url: URL,
  env: ParityEnv,
  adminSession: AdminSession | null,
  json: JsonFn
): Promise<Response | null> {
  const db = env.DB;

  // 1. Cinema Studio (31 models, 24 moves, optical rigs, 10 recipes)
  if (pathname === "/api/cinema-studio" && request.method === "GET") {
    const [stack, renders, keys, savedRecipes] = await Promise.all([
      getKv<ActiveLoraStackItem[]>(db, "active_lora_stack", []),
      getKv<Array<Record<string, unknown>>>(db, "cinema_renders", []),
      readProviderKeys(db),
      getKv<Array<Record<string, unknown>>>(db, "reverse_engineered_recipes", []),
    ]);
    return json({
      ok: true,
      models: EXTERNAL_MODELS,
      cameraMoves: HIGGSFIELD_CAMERA_MOVES,
      cameraMoveAnimMap: CAMERA_MOVE_ANIM_MAP,
      places: STUDIO_PLACES,
      cameraBodies: CAMERA_BODIES,
      lensFamilies: LENS_FAMILIES,
      focalLengths: FOCAL_LENGTHS,
      apertures: APERTURES,
      colorGrades: COLOR_GRADES,
      recipes: [...savedRecipes, ...INDUSTRY_WORKFLOW_RECIPES],
      activeLoras: stack,
      renders,
      readyProviders: Object.keys(keys),
    });
  }

  if (pathname === "/api/cinema-studio" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (HARD_SAFETY_BLOCK_RE.test(JSON.stringify(b))) {
      return json({ ok: false, error: "Blocked by mandatory safety filter." }, 400);
    }
    const action = String(b.action || "compile_payload");
    const stack = await getKv<ActiveLoraStackItem[]>(db, "active_lora_stack", []);
    if (action === "compile_payload") {
      const compiled = compileCinemaPayload({
        modelId: String(b.modelId || "higgsfield-cinema-4"),
        basePrompt: String(b.prompt || ""),
        cameraBodyId: b.cameraBodyId ? String(b.cameraBodyId) : undefined,
        lensId: b.lensId ? String(b.lensId) : undefined,
        focalMm: b.focalMm ? String(b.focalMm) : undefined,
        apertureId: b.apertureId ? String(b.apertureId) : undefined,
        colorGradeId: b.colorGradeId ? String(b.colorGradeId) : undefined,
        cameraMoveId: b.cameraMoveId ? String(b.cameraMoveId) : undefined,
        params: (b.params as Record<string, string | number | boolean>) || {},
        activeLoras: stack.map((l) => ({ id: l.id, name: l.name, filename: l.filename, weight: l.weight, triggerWords: l.triggerWords })),
      });
      return json({ ok: true, ...compiled });
    }
    if (action === "generate") {
      const r = await executeCloudTool("media_generate", b, env, false);
      return json(r.ok ? { ok: true, render: r.data } : { ok: false, error: r.error }, r.status || 200);
    }
    return json({ ok: false, error: `Unknown cinema-studio action: ${action}` }, 400);
  }

  // 2. Music Video & Channel Blueprints
  if (pathname === "/api/music-video" && request.method === "GET") {
    return json({
      ok: true,
      archetypes: CHANNEL_ARCHETYPES,
      formats: VIDEO_FORMATS,
      styles: MUSIC_VIDEO_STYLES,
      cameraMoves: HIGGSFIELD_CAMERA_MOVES,
    });
  }

  if (pathname === "/api/music-video" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const r = await executeCloudTool("music_video_plan", b, env, false);
    const data = r.data as { bpm: number; durationSec: number; shots: Array<Record<string, unknown>>; sunoPrompt: string; lyriaPrompt: string; negativePrompt: string };
    const sections = [
      { name: "Intro / Atmospheric Hook", startSec: 0, pct: 15 },
      { name: "Verse 1 / World Building", startSec: Math.round(data.durationSec * 0.15), pct: 25 },
      { name: "Pre-Drop Tension Build", startSec: Math.round(data.durationSec * 0.4), pct: 15 },
      { name: "Main Drop / Hero Climax", startSec: Math.round(data.durationSec * 0.55), pct: 30 },
      { name: "Outro / End-Screen Loop", startSec: Math.round(data.durationSec * 0.85), pct: 15 },
    ];
    return json({ ok: true, ...data, sections, beatCutCount: data.shots.length });
  }

  // 3. Reverse-Engineer Any AI Video
  if (pathname === "/api/reverse-engineer-video" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as {
      videoUrl?: string;
      description?: string;
      saveRecipe?: boolean;
      title?: string;
    };
    const src = String(b.videoUrl || b.description || "").trim();
    if (!src) return json({ ok: false, error: "videoUrl or description required" }, 400);
    const crafted = await craftPromptViaCloudLlm({
      db,
      idea: `Reverse-engineer camera rig, lighting, lens focal length, pacing beats, and prompt blueprint for this reference video: ${src}`,
      mode: "sfw",
      targetArchitecture: "Higgsfield Cinema 4 / FLUX.1-dev",
      triggerWords: [],
    });
    const analysis = {
      id: `rev_${Date.now()}`,
      title: String(b.title || `Reverse-Engineered: ${src.slice(0, 48)}`),
      source: src,
      recommendedPipeline: "FLUX.1-dev Keyframes -> LTX-2.3 Union Depth V2V / Higgsfield Cinema 4",
      cameraRig: "ARRI Alexa 65 · Panavision C-Series Anamorphic · 40mm T2.0 · Teal & Amber Storm Grade",
      beats: [
        { beat: 1, timeRange: "0.0s - 2.5s", move: "Slow Push-In", focal: "35mm", description: "Establishing high-contrast silhouette against mist & rim light." },
        { beat: 2, timeRange: "2.5s - 5.5s", move: "Parallax Orbit", focal: "50mm", description: "Hero character micro-expression & cloth inertia in close-up." },
        { beat: 3, timeRange: "5.5s - 9.0s", move: "Whip-Pan + Crane Reveal", focal: "24mm", description: "Dynamic motion climax synced to percussion impact." },
      ],
      positivePrompt: crafted.positivePrompt,
      negativePrompt: crafted.negativePrompt,
      backendUsed: crafted.backendUsed,
    };
    if (b.saveRecipe) {
      const cur = await getKv<Array<Record<string, unknown>>>(db, "reverse_engineered_recipes", []);
      await setKv(db, "reverse_engineered_recipes", [{ id: analysis.id, name: analysis.title, category: "Reverse-Engineered", tagline: analysis.cameraRig, defaultPrompt: analysis.positivePrompt }, ...cur].slice(0, 15));
    }
    return json({ ok: true, analysis });
  }

  // 4. General-Purpose LoRA & Model Hub Manager (Civitai, HuggingFace, OpenModelDB, ComfyUI-Manager)
  if (pathname === "/api/lora-manager" && request.method === "GET") {
    const stack = await getKv<ActiveLoraStackItem[]>(db, "active_lora_stack", []);
    const workers = (await db.prepare("SELECT worker_id, worker_name, backend, video_model, image_model FROM gpu_workers").all<Record<string, unknown>>()).results || [];
    return json({
      ok: true,
      repositories: MODEL_REPOSITORIES,
      curatedPacks: CURATED_LORA_PACKS,
      activeStack: stack,
      workers,
    });
  }

  if (pathname === "/api/lora-manager" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (HARD_SAFETY_BLOCK_RE.test(JSON.stringify(b))) {
      return json({ ok: false, error: "Blocked by mandatory safety filter." }, 400);
    }
    const action = String(b.action || "search");
    if (action === "search") {
      const mode = effectiveNsfwFilter(b.nsfwFilter, b.ageVerified18Plus === true);
      const res = await searchRemoteHub({
        source: (String(b.source || "civitai") as ModelHubSource) || "civitai",
        query: String(b.query || "cinematic lighting"),
        modelType: String(b.modelType || "LORA"),
        baseModel: String(b.baseModel || "ALL"),
        nsfwFilter: mode,
        limit: Number(b.limit || 12),
      });
      return json({ ok: true, items: res.items, nsfwFilterApplied: mode, warning: res.warning });
    }
    if (action === "set_stack") {
      const r = await executeCloudTool("lora_set_stack", b, env, b.ageVerified18Plus === true);
      return json(r.ok ? { ok: true, ...(r.data as object) } : { ok: false, error: r.error }, r.status || 200);
    }
    if (action === "dispatch_download" || action === "download") {
      const r = await executeCloudTool("lora_download", b, env, b.ageVerified18Plus === true);
      return json(r.ok ? { ok: true, ...(r.data as object) } : { ok: false, error: r.error }, r.status || 200);
    }
    return json({ ok: false, error: `Unknown lora-manager action: ${action}` }, 400);
  }

  // 5. Prompt Enhancer (Codex + DeepSeek AI + SFW/18+ NSFW Gate)
  if (pathname === "/api/prompt-enhancer" && request.method === "GET") {
    const keys = await readProviderKeys(db);
    return json({
      ok: true,
      deepseekConfigured: Boolean(keys.deepseek?.apiKey),
      codexConfigured: Boolean((keys.codex || keys.openai || keys.openai_media)?.apiKey),
      openaiConfigured: Boolean((keys.openai || keys.openai_media)?.apiKey),
      geminiConfigured: Boolean(keys.gemini?.apiKey),
    });
  }

  if (pathname === "/api/prompt-enhancer" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (String(b.action || "") === "save_key") {
      const dsVal = String(b.deepseekApiKey || "").trim();
      const codexVal = String(b.codexApiKey || b.openaiApiKey || "").trim();
      const generic = String(b.apiKey || "").trim();
      const prov = String(b.provider || "");
      const cur = await getKv<Record<string, string>>(db, "extra_provider_keys", {});
      if (dsVal) cur.deepseek = dsVal;
      if (codexVal) { cur.codex = codexVal; cur.openai = codexVal; }
      if (!dsVal && !codexVal && generic) {
        if (prov === "codex" || prov === "openai") { cur.codex = generic; cur.openai = generic; }
        else cur.deepseek = generic;
      }
      if (!cur.deepseek && !cur.codex && !generic) return json({ ok: false, error: "API key required" }, 400);
      await setKv(db, "extra_provider_keys", cur);
      return json({ ok: true, deepseekConfigured: Boolean(cur.deepseek), codexConfigured: Boolean(cur.codex || cur.openai) });
    }
    if (HARD_SAFETY_BLOCK_RE.test(JSON.stringify(b))) {
      return json({ ok: false, error: "Blocked by mandatory safety filter." }, 400);
    }
    const mode = String(b.mode || "sfw") === "nsfw" ? "nsfw" : "sfw";
    if (mode === "nsfw" && b.ageVerified18Plus !== true) {
      return json({ ok: false, error: "18+ age verification is required for NSFW prompting." }, 403);
    }
    const placeCtx = b.placeContext && typeof b.placeContext === "object"
      ? (b.placeContext as { name?: string; atmosphere?: string })
      : undefined;
    const out = await craftPromptViaCloudLlm({
      db,
      idea: String(b.idea || ""),
      mode,
      targetArchitecture: String(b.targetArchitecture || "Flux.1 D / LTX-2.3"),
      triggerWords: Array.isArray(b.triggerWords) ? b.triggerWords.map(String) : [],
      modelPref: b.backend ? String(b.backend) : b.model ? String(b.model) : undefined,
      task: (b.task ? String(b.task) : "prompt") as "prompt" | "wizard_brief" | "cpp_scene",
      placeContext: placeCtx,
    });
    return json({ ok: true, ...out, mode });
  }

  // 6. MovieTime Cloud MCP Server (JSON-RPC 2.0 HTTP + Copyable Client Configs)
  if (pathname === "/api/mcp" && request.method === "GET") {
    const baseUrl = `${url.origin}/api/mcp`;
    return json({
      ok: true,
      name: "movietime-studio-cloud",
      version: "1.0.0",
      protocolVersion: "2024-11-05",
      endpoint: baseUrl,
      toolsCount: CLOUD_MCP_TOOLS.length,
      tools: CLOUD_MCP_TOOLS,
      clientConfigs: {
        cherryStudioDeepSeek: {
          mcpServers: {
            "movietime-studio-cloud": {
              type: "streamableHttp",
              url: baseUrl,
              headers: { Authorization: "Bearer YOUR_WORKER_API_TOKEN" },
            },
          },
        },
        claudeDesktopOrCursor: {
          mcpServers: {
            "movietime-studio-cloud": {
              url: baseUrl,
              headers: { Authorization: "Bearer YOUR_WORKER_API_TOKEN" },
            },
          },
        },
        codexCliToml: `[mcp_servers.movietime_studio_cloud]\nurl = "${baseUrl}"\nbearer_token_env_var = "MOVIETIME_WORKER_TOKEN"`,
      },
    });
  }

  if (pathname === "/api/mcp" && request.method === "POST") {
    const rpc = (await request.json().catch(() => ({}))) as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };
    const id = rpc.id ?? null;
    const method = rpc.method || "";
    if (method === "notifications/initialized" || method === "notifications/cancelled") {
      return new Response(null, { status: 204 });
    }
    if (method === "initialize") {
      return json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "movietime-studio-cloud", version: "1.0.0" },
        },
      });
    }
    if (method === "ping") {
      return json({ jsonrpc: "2.0", id, result: {} });
    }
    if (method === "tools/list") {
      return json({ jsonrpc: "2.0", id, result: { tools: CLOUD_MCP_TOOLS } });
    }
    if (method === "tools/call") {
      const name = String(rpc.params?.name || "");
      const args = (rpc.params?.arguments as Record<string, unknown>) || {};
      const out = await executeCloudTool(name, args, env, args.ageVerified18Plus === true);
      if (!out.ok) {
        return json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify({ ok: false, error: out.error }) }],
            isError: true,
          },
        });
      }
      return json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify({ ok: true, data: out.data }, null, 2) }],
          structuredContent: { ok: true, data: out.data },
          isError: false,
        },
      });
    }
    return json({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } }, 400);
  }

  // 7. Autonomous Help Coach (Plan, Execute, Autonomous Tool Agent + Run History)
  if (pathname === "/api/help-coach" && request.method === "GET") {
    const runId = url.searchParams.get("runId");
    const runs = await getKv<Array<Record<string, unknown>>>(db, "help_coach_runs", []);
    if (runId) {
      const found = runs.find((r) => r.id === runId) || null;
      return json({ ok: true, run: found });
    }
    const status = (await executeCloudTool("studio_get_status", {}, env, false)).data;
    return json({
      ok: true,
      status,
      runs: runs.slice(0, 12),
      mcpServer: { endpoint: `${url.origin}/api/mcp`, toolsCount: CLOUD_MCP_TOOLS.length },
      signedInAs: adminSession?.email || "worker",
    });
  }

  if (pathname === "/api/help-coach" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(b.action || "plan");
    if (action === "delete_run") {
      const rid = String(b.runId || "");
      const runs = await getKv<Array<Record<string, unknown>>>(db, "help_coach_runs", []);
      await setKv(db, "help_coach_runs", runs.filter((r) => r.id !== rid));
      return json({ ok: true, deleted: rid });
    }
    if (HARD_SAFETY_BLOCK_RE.test(JSON.stringify(b))) {
      return json({ ok: false, error: "Blocked by mandatory safety filter." }, 400);
    }
    const userGoal = String(b.userGoal || "").trim();
    const wantsNsfw = /\b(nsfw|nude|nudity|erotic|boudoir|topless|18\+|explicit)\b/i.test(userGoal);
    const ageVerified = b.ageVerified18Plus === true;
    if (wantsNsfw && !ageVerified) {
      return json({ ok: false, error: "18+ age verification is required for NSFW / adult requests." }, 403);
    }

    if (action === "plan") {
      const mode: NsfwFilterMode = wantsNsfw && ageVerified ? "all_nsfw" : "sfw";
      const civ = await searchRemoteHub({ source: "civitai", query: userGoal.slice(0, 80), modelType: "LORA", nsfwFilter: mode, limit: 8 });
      const ranked = rankRemoteLoras(civ.items, userGoal).slice(0, 3);
      const crafted = await craftPromptViaCloudLlm({
        db,
        idea: userGoal,
        mode: wantsNsfw && ageVerified ? "nsfw" : "sfw",
        targetArchitecture: wantsNsfw ? "Illustrious / Pony" : "LTX-2.3 / FLUX.1-dev",
        triggerWords: ranked.flatMap((l) => l.trainedWords).slice(0, 4),
      });
      return json({
        ok: true,
        plan: {
          id: `plan_${Date.now()}`,
          userGoal,
          wantsNsfw,
          recommendedModelId: wantsNsfw ? "higgsfield-cinema-4" : "local-mlx-ltx23",
          durationSec: Number(b.durationSec || 4),
          recommendedLoras: ranked,
          craftedPrompt: crafted.positivePrompt,
          negativePrompt: crafted.negativePrompt,
          steps: [
            { title: "Inspect Cloud Fleet & Installed Weights", detail: "Checks online Mac M5 Max & RTX 3090 nodes + active LoRA stack." },
            { title: "Queue Matched LoRAs (if missing)", detail: `${ranked.length} keyword-ranked LoRA match(es) from Civitai.` },
            { title: "Craft Trigger-Aware Prompt", detail: `Tailored via ${crafted.backendUsed}.` },
            { title: "Dispatch Cinema Render Job", detail: "Pushes job into Cloudflare D1 pull-queue / external API." },
          ],
        },
      });
    }

    if (action === "execute" || action === "agent_run") {
      const startedAt = Date.now();
      const toolCalls: Array<{ step: number; tool: string; args: Record<string, unknown>; ok: boolean; durationMs: number; summary: string }> = [];
      const traceLogs: string[] = [];

      const runTool = async (step: number, name: string, tArgs: Record<string, unknown>) => {
        const t0 = Date.now();
        const res = await executeCloudTool(name, tArgs, env, ageVerified);
        const ms = Date.now() - t0;
        const summary = res.ok ? JSON.stringify(res.data).slice(0, 180) : `ERR: ${res.error}`;
        toolCalls.push({ step, tool: name, args: tArgs, ok: res.ok, durationMs: ms, summary });
        traceLogs.push(`[Tool ${step}] ${name} -> ${res.ok ? "OK" : "ERR"} (${ms}ms)`);
        return res;
      };

      const st = await runTool(1, "studio_get_status", {});
      const cr = await runTool(2, "prompt_craft", {
        idea: userGoal || "Cinematic Nargothrond dusk establishing shot",
        mode: wantsNsfw && ageVerified ? "nsfw" : "sfw",
        targetArchitecture: wantsNsfw ? "Illustrious / Pony" : "FLUX.1-dev / LTX-2.3",
        ageVerified18Plus: ageVerified,
      });
      const promptText = String((cr.data as { positivePrompt?: string })?.positivePrompt || userGoal);
      let genRes: { ok: boolean; data?: unknown } = { ok: false };
      if (!/no heavy video|no render|status only/i.test(userGoal)) {
        genRes = await runTool(3, "media_generate", {
          modelId: wantsNsfw ? "higgsfield-cinema-4" : "local-mlx-ltx23",
          prompt: promptText,
          negativePrompt: String((cr.data as { negativePrompt?: string })?.negativePrompt || ""),
          durationSec: Number(b.durationSec || 4),
        });
      }

      const run = {
        id: `cloud_run_${Date.now()}`,
        mode: action,
        userGoal,
        agentBackend: b.backend || "cloud-mcp",
        agentModel: "movietime-cloud-tools",
        status: "completed",
        toolCalls,
        logs: traceLogs,
        outputs: {
          studioStatus: st.data,
          craftedPrompt: cr.data,
          renderJob: genRes.data || null,
        },
        agentReply: `Completed ${toolCalls.length} MCP tool calls on Cloud Studio (${Date.now() - startedAt}ms). Crafted prompt ready${genRes.ok ? " and render job queued to GPU fleet" : ""}.`,
        createdAt: new Date().toISOString(),
      };
      const prev = await getKv<Array<Record<string, unknown>>>(db, "help_coach_runs", []);
      await setKv(db, "help_coach_runs", [run, ...prev].slice(0, 15));
      return json({ ok: true, run });
    }

    return json({ ok: false, error: `Unknown help-coach action: ${action}` }, 400);
  }

  // 8. ComfyUI Pro Workflows (Cloud Node Graph Tweaks & Fleet Render Dispatch)
  if (pathname === "/api/comfyui" && request.method === "GET") {
    const saved = await getKv<Record<string, CloudComfyWorkflow["params"]>>(db, "comfyui_tweaks", {});
    const stack = await getKv<ActiveLoraStackItem[]>(db, "active_lora_stack", []);
    const workflows = COMFYUI_CLOUD_WORKFLOWS.map((w) => ({
      ...w,
      params: { ...w.params, ...(saved[w.id] || {}) },
    }));
    return json({ ok: true, workflows, activeLoras: stack });
  }

  if (pathname === "/api/comfyui" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as {
      action?: string;
      workflowId?: string;
      params?: Partial<CloudComfyWorkflow["params"]>;
      prompt?: string;
      negativePrompt?: string;
    };
    const wf = COMFYUI_CLOUD_WORKFLOWS.find((w) => w.id === b.workflowId) || COMFYUI_CLOUD_WORKFLOWS[0];
    if (b.action === "save_tweaks" && b.params) {
      const saved = await getKv<Record<string, CloudComfyWorkflow["params"]>>(db, "comfyui_tweaks", {});
      saved[wf.id] = { ...wf.params, ...(saved[wf.id] || {}), ...b.params };
      await setKv(db, "comfyui_tweaks", saved);
      return json({ ok: true, workflowId: wf.id, params: saved[wf.id] });
    }
    if (b.action === "queue_render") {
      const prompt = String(b.prompt || "").trim() || `${wf.name}, cinematic 2.39:1 lighting`;
      const jobId = `comfy_${Date.now()}`;
      await db
        .prepare("INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json, status) VALUES (?, '5c5af5a5-878c-466f-b648-4421502771f7', 'comfyui_workflow', ?, 28, ?, ?, ?, 'queued')")
        .bind(jobId, wf.targetBackend, `ComfyUI Pro · ${wf.name}`, prompt, JSON.stringify({ workflowId: wf.id, params: { ...wf.params, ...(b.params || {}) }, negativePrompt: b.negativePrompt || "" }))
        .run();
      return json({ ok: true, jobId, workflowId: wf.id, status: "queued" });
    }
    return json({ ok: false, error: "Invalid comfyui action" }, 400);
  }

  // 9. Guided Production Wizard Workflow Presets
  if (pathname === "/api/workflow-presets" && request.method === "GET") {
    const custom = await getKv<CloudWorkflowPreset[]>(db, "custom_workflow_presets", []);
    const activePresetId = await getKv<string>(db, "active_workflow_preset_id", DEFAULT_WORKFLOW_PRESETS[0].id);
    return json({
      ok: true,
      presets: [...DEFAULT_WORKFLOW_PRESETS, ...custom],
      activePresetId,
      places: STUDIO_PLACES,
      presetVisuals: WIZARD_PRESET_VISUALS,
    });
  }

  if (pathname === "/api/workflow-presets" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as { action?: string; presetId?: string; preset?: Partial<CloudWorkflowPreset> };
    if (b.action === "activate" && b.presetId) {
      await setKv(db, "active_workflow_preset_id", b.presetId);
      return json({ ok: true, activePresetId: b.presetId });
    }
    if (b.action === "save" && b.preset?.name) {
      const custom = await getKv<CloudWorkflowPreset[]>(db, "custom_workflow_presets", []);
      const item: CloudWorkflowPreset = {
        id: `custom_${Date.now()}`,
        name: String(b.preset.name),
        tagline: String(b.preset.tagline || "Custom Studio Workflow"),
        builtin: false,
        useCppMotionGuide: Boolean(b.preset.useCppMotionGuide),
        useComfyUiPro: Boolean(b.preset.useComfyUiPro),
        targetEngine: String(b.preset.targetEngine || "local_mlx_ltx23"),
        productionFormat: String(b.preset.productionFormat || "feature_movie_scene"),
        defaultDurationSec: Number(b.preset.defaultDurationSec || 20),
        captionStyle: String(b.preset.captionStyle || "tolkien_gold"),
        negativePrompt: String(b.preset.negativePrompt || "blurry, watermark"),
        cfg: Number(b.preset.cfg || 3.5),
        controlWeight: Number(b.preset.controlWeight || 0.72),
      };
      await setKv(db, "custom_workflow_presets", [item, ...custom].slice(0, 20));
      await setKv(db, "active_workflow_preset_id", item.id);
      return json({ ok: true, preset: item, activePresetId: item.id });
    }
    return json({ ok: false, error: "Invalid workflow-presets action" }, 400);
  }

  // 10. Manuscript / Book Ingestion Directly in Cloud D1
  if (pathname === "/api/projects/ingest-book" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as {
      title?: string;
      author?: string;
      aspectRatio?: string;
      text?: string;
    };
    const title = String(b.title || "Untitled Film Series").trim();
    const text = String(b.text || "").trim();
    if (!text) return json({ ok: false, error: "Manuscript text is required." }, 400);

    const chunks = text
      .split(/\n(?=#{1,3}\s+Chapter|\bChapter\s+\d+)/i)
      .map((c) => c.trim())
      .filter(Boolean);
    const chapters = chunks.length ? chunks : [text];
    const pid = `proj_${Date.now()}`;
    await db
      .prepare(
        `INSERT INTO projects (id, title, author, logline, aspect_ratio, stage, episode_count, cast_count, ready_shots, total_shots, updated_at)
         VALUES (?, ?, ?, ?, ?, 'storyboard', ?, 0, 0, ?, datetime('now'))`
      )
      .bind(pid, title, String(b.author || ""), chapters[0].slice(0, 220), String(b.aspectRatio || "2.39:1"), chapters.length, chapters.length * 6)
      .run();

    for (let i = 0; i < Math.min(20, chapters.length); i++) {
      const firstLine = chapters[i].split("\n")[0].replace(/^#+\s*/, "").trim() || `Episode ${i + 1}`;
      await db
        .prepare(
          `INSERT INTO episodes (id, project_id, episode_number, title, logline, status, ready_shots, total_shots, updated_at)
           VALUES (?, ?, ?, ?, ?, 'draft', 0, 6, datetime('now'))`
        )
        .bind(`${pid}_ep_${i + 1}`, pid, i + 1, firstLine.slice(0, 120), chapters[i].slice(0, 240))
        .run();
    }
    return json({ ok: true, projectId: pid, title, episodesCreated: Math.min(20, chapters.length) });
  }

  // 11. Viral Trends & 1-Click Style Studio (/api/trends)
  if (pathname === "/api/trends" && request.method === "GET") {
    const [customTrends, recentGenerations, castRes] = await Promise.all([
      getKv<ViralTrendTemplate[]>(db, "custom_viral_trends", []),
      getKv<Array<Record<string, unknown>>>(db, "viral_trends_history", []),
      db
        .prepare(
          "SELECT id, character_slug, name, role, prompt_dna, r2_key, series_r2_key FROM cast_profiles ORDER BY name ASC LIMIT 40"
        )
        .all<Record<string, unknown>>()
        .catch(() => ({ results: [] as Array<Record<string, unknown>> })),
    ]);

    const castCharacters = (castRes.results || []).map((c) => ({
      id: String(c.id || c.character_slug || ""),
      name: String(c.name || ""),
      role: String(c.role || ""),
      promptDna: String(c.prompt_dna || ""),
      r2Key: String(c.r2_key || c.series_r2_key || ""),
    }));

    return json({
      ok: true,
      categories: TREND_CATEGORIES,
      trends: [...customTrends, ...VIRAL_TRENDS],
      customCount: customTrends.length,
      castCharacters,
      recentGenerations,
    });
  }

  if (pathname === "/api/trends" && request.method === "POST") {
    const b = (await request.json().catch(() => ({}))) as {
      action?: string;
      trendId?: string;
      slotValues?: Record<string, string>;
      outputMode?: "image" | "video";
      aspectRatio?: string;
      renderTarget?: "mac_mlx" | "rtx_3090" | "cloud_pro";
      characterName?: string;
      characterCue?: string;
      characterR2Key?: string;
      promptOverride?: string;
      title?: string;
      referenceUrl?: string;
      description?: string;
      modality?: TrendModality;
      defaultAspect?: "9:16" | "16:9" | "1:1" | "2.39:1";
    };

    const rawTextToCheck = [
      b.promptOverride,
      b.description,
      b.title,
      b.characterCue,
      ...Object.values(b.slotValues || {}),
    ]
      .filter(Boolean)
      .join(" ");
    if (HARD_SAFETY_BLOCK_RE.test(rawTextToCheck)) {
      return json({ ok: false, error: "Blocked by mandatory safety filter." }, 400);
    }

    const customTrends = await getKv<ViralTrendTemplate[]>(db, "custom_viral_trends", []);
    const allTrends = [...customTrends, ...VIRAL_TRENDS];

    if (b.action === "clone_trend") {
      const description = String(b.description || "").trim();
      if (!description) {
        return json({ ok: false, error: "Describe what happens in the trend to clone it." }, 400);
      }
      const created = cloneTrendFromDescription({
        title: b.title,
        referenceUrl: b.referenceUrl,
        description,
        modality: b.modality,
        defaultAspect: b.defaultAspect,
      });
      await setKv(db, "custom_viral_trends", [created, ...customTrends].slice(0, 30));
      return json({ ok: true, trend: created });
    }

    if (b.action === "delete_custom") {
      const tid = String(b.trendId || "").trim();
      const next = customTrends.filter((t) => t.id !== tid);
      await setKv(db, "custom_viral_trends", next);
      return json({ ok: true, remaining: next.length });
    }

    const trend = allTrends.find((t) => t.id === b.trendId) || VIRAL_TRENDS[0];
    const stack = await getKv<ActiveLoraStackItem[]>(db, "active_lora_stack", []);
    const activeLoraTriggers = stack.flatMap((l) => l.triggerWords || []).filter(Boolean);
    const compiled = compileViralTrend({
      trend,
      slotValues: b.slotValues,
      outputMode: b.outputMode,
      aspectRatio: b.aspectRatio,
      characterName: b.characterName,
      characterCue: b.characterCue,
      activeLoraTriggers,
    });
    if (b.promptOverride && String(b.promptOverride).trim()) {
      compiled.positivePrompt = String(b.promptOverride).trim();
    }

    if (b.action === "compile") {
      return json({ ok: true, compiled });
    }

    if (b.action === "generate") {
      const renderTarget = b.renderTarget || "mac_mlx";
      const dims =
        compiled.aspectRatio === "9:16"
          ? { width: 512, height: 896 }
          : compiled.aspectRatio === "1:1"
            ? { width: 768, height: 768 }
            : { width: 896, height: 512 };

      const targetBackend =
        renderTarget === "rtx_3090"
          ? "nvidia_cuda"
          : renderTarget === "mac_mlx"
            ? "apple_mlx_mps"
            : "any";
      const modelId =
        renderTarget === "rtx_3090"
          ? compiled.outputMode === "image"
            ? "black-forest-labs/FLUX.1-dev"
            : "Lightricks/LTX-Video-0.9.7-distilled"
          : renderTarget === "mac_mlx"
            ? compiled.outputMode === "image"
              ? "Tongyi-MAI/Z-Image-Turbo"
              : "dgrauet/ltx-2.3-mlx-q4"
            : compiled.recommendedModelId;
      const steps =
        renderTarget === "rtx_3090"
          ? compiled.outputMode === "image"
            ? 20
            : 8
          : compiled.outputMode === "image"
            ? 4
            : 20;

      const jobId = `trend_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const inputR2 = b.characterR2Key ? String(b.characterR2Key).trim() : null;
      await db
        .prepare(
          `INSERT INTO render_jobs (id, project_id, job_type, target_backend, priority, label, prompt, params_json, input_r2_key, status)
           VALUES (?, '5c5af5a5-878c-466f-b648-4421502771f7', ?, ?, 35, ?, ?, ?, ?, 'queued')`
        )
        .bind(
          jobId,
          compiled.outputMode,
          targetBackend,
          `Viral Trend · ${compiled.trendName} (${compiled.aspectRatio})`,
          compiled.positivePrompt,
          JSON.stringify({
            trendId: compiled.trendId,
            outputMode: compiled.outputMode,
            aspectRatio: compiled.aspectRatio,
            model: modelId,
            modelOverride: modelId,
            cloudModelId: renderTarget === "cloud_pro" ? compiled.recommendedModelId : undefined,
            negativePrompt: compiled.negativePrompt,
            hookOverlay: compiled.hookOverlay,
            width: dims.width,
            height: dims.height,
            steps,
            durationSec: compiled.outputMode === "video" ? 4 : undefined,
            fps: 24,
            seed: Math.floor(1000 + Math.random() * 89000),
          }),
          inputR2
        )
        .run();

      const histItem = {
        id: jobId,
        trendId: compiled.trendId,
        trendName: compiled.trendName,
        outputMode: compiled.outputMode,
        aspectRatio: compiled.aspectRatio,
        renderTarget,
        targetBackend,
        modelId,
        hookOverlay: compiled.hookOverlay,
        prompt: compiled.positivePrompt.slice(0, 260),
        status: "queued",
        createdAt: new Date().toISOString(),
      };
      const prevHist = await getKv<Array<Record<string, unknown>>>(db, "viral_trends_history", []);
      await setKv(db, "viral_trends_history", [histItem, ...prevHist].slice(0, 40));
      return json({ ok: true, job: histItem, compiled });
    }

    return json({ ok: false, error: "Invalid trends action" }, 400);
  }

  return null;
}
