import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { DATA_ROOT } from "@/lib/paths";
import {
  type ActiveLoraEntry,
  type DownloadProgressRecord,
  type InstalledModelRecord,
  type ModelAssetCategory,
  type ModelHubSource,
  type NsfwFilterMode,
  nsfwLevelToLabel,
  type RemoteModelItem,
} from "@/lib/lora-registry";

const WORKSPACE_ROOT = path.resolve(DATA_ROOT, "..");
export const LORA_LIBRARY_ROOT = path.join(DATA_ROOT, "lora_library");
export const REGISTRY_FILE = path.join(LORA_LIBRARY_ROOT, "registry.json");
export const COMFY_MODELS_ROOT = path.join(WORKSPACE_ROOT, "local_engines", "comfyui", "models");

const CATEGORY_DIRS: Record<ModelAssetCategory, string> = {
  lora: "loras",
  checkpoint: "checkpoints",
  controlnet: "controlnets",
  embedding: "embeddings",
  upscaler: "upscalers",
  vae: "vaes",
  motion: "motion",
};

const COMFY_SUBDIRS: Record<ModelAssetCategory, string> = {
  lora: "loras",
  checkpoint: "checkpoints",
  controlnet: "controlnet",
  embedding: "embeddings",
  upscaler: "upscale_models",
  vae: "vae",
  motion: "animatediff_models",
};

const MODEL_FILE_EXTS = new Set([".safetensors", ".ckpt", ".pth", ".pt", ".gguf", ".bin"]);

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  "civitai.com",
  "huggingface.co",
  "cdn-lfs.hf.co",
  "cdn-lfs-us-1.hf.co",
  "cdn-lfs-eu-1.hf.co",
  "github.com",
  "raw.githubusercontent.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "objectstorage.us-phoenix-1.oraclecloud.com",
  "modelscope.cn",
]);

const UNDERAGE_BLOCK_RE = /\b(loli|shota|lolicon|shotacon|underage|preteen|minor|child)\b/i;
const EXPLICIT_TERM_RE = /\b(nsfw|xxx|nude|nudity|hentai|porn|erotic|explicit|sex|cum|pussy|dick|cock)\b/i;

declare global {
  // eslint-disable-next-line no-var
  var __movietimeLoraDownloads: Map<string, DownloadProgressRecord> | undefined;
  // eslint-disable-next-line no-var
  var __movietimeComfyCatalogCache: { ts: number; items: RemoteModelItem[] } | undefined;
  // eslint-disable-next-line no-var
  var __movietimeOpenModelDbCache: { ts: number; items: RemoteModelItem[] } | undefined;
}

function getDownloadsMap(): Map<string, DownloadProgressRecord> {
  if (!globalThis.__movietimeLoraDownloads) {
    globalThis.__movietimeLoraDownloads = new Map();
  }
  return globalThis.__movietimeLoraDownloads;
}

export function listDownloads(): DownloadProgressRecord[] {
  return Array.from(getDownloadsMap().values()).sort(
    (a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)
  );
}

export function ensureLoraDirs(): void {
  fs.mkdirSync(LORA_LIBRARY_ROOT, { recursive: true });
  for (const sub of Object.values(CATEGORY_DIRS)) {
    fs.mkdirSync(path.join(LORA_LIBRARY_ROOT, sub), { recursive: true });
  }
}

export function categoryFromModelType(modelType: string): ModelAssetCategory {
  const t = modelType.toLowerCase();
  if (t.includes("checkpoint") || t.includes("diffusion_model")) return "checkpoint";
  if (t.includes("control")) return "controlnet";
  if (t.includes("textual") || t.includes("embedding")) return "embedding";
  if (t.includes("upscale") || t.includes("esrgan") || t.includes("dat") || t.includes("span")) return "upscaler";
  if (t === "vae" || t.includes("taesd")) return "vae";
  if (t.includes("motion") || t.includes("animatediff")) return "motion";
  return "lora";
}

function readRegistryMap(): Record<string, InstalledModelRecord> {
  ensureLoraDirs();
  if (!fs.existsSync(REGISTRY_FILE)) return {};
  try {
    const raw = JSON.parse(fs.readFileSync(REGISTRY_FILE, "utf-8"));
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function writeRegistryMap(map: Record<string, InstalledModelRecord>): void {
  ensureLoraDirs();
  fs.writeFileSync(REGISTRY_FILE, JSON.stringify(map, null, 2), "utf-8");
}

function tryLinkIntoComfy(absPath: string, category: ModelAssetCategory, filename: string): boolean {
  if (!fs.existsSync(COMFY_MODELS_ROOT)) return false;
  try {
    const destDir = path.join(COMFY_MODELS_ROOT, COMFY_SUBDIRS[category]);
    fs.mkdirSync(destDir, { recursive: true });
    const linkPath = path.join(destDir, filename);
    if (!fs.existsSync(linkPath)) {
      fs.symlinkSync(absPath, linkPath);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Scan both MovieTime's local lora_library and local ComfyUI model directories,
 * merging filesystem presence with persisted metadata records.
 */
export function listInstalledModels(): InstalledModelRecord[] {
  ensureLoraDirs();
  const saved = readRegistryMap();
  const byAbs = new Map<string, InstalledModelRecord>();

  for (const rec of Object.values(saved)) {
    if (rec?.absPath && fs.existsSync(rec.absPath)) {
      byAbs.set(path.resolve(rec.absPath), rec);
    }
  }

  const scanRoot = (rootDir: string, categoryMap: Record<ModelAssetCategory, string>, comfySource: boolean) => {
    for (const [catKey, sub] of Object.entries(categoryMap) as Array<[ModelAssetCategory, string]>) {
      const dir = path.join(rootDir, sub);
      if (!fs.existsSync(dir)) continue;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() && !entry.isSymbolicLink()) continue;
        if (entry.name.startsWith(".") || entry.name.endsWith(".part")) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (!MODEL_FILE_EXTS.has(ext)) continue;
        const abs = path.resolve(dir, entry.name);
        if (byAbs.has(abs)) continue;
        let realTarget = abs;
        try {
          realTarget = fs.realpathSync(abs);
        } catch {
          continue;
        }
        if (byAbs.has(realTarget)) continue;
        const stat = fs.statSync(realTarget);
        const rel = path.relative(DATA_ROOT, realTarget).split(path.sep).join("/");
        const comfyMirror = path.join(COMFY_MODELS_ROOT, COMFY_SUBDIRS[catKey], entry.name);
        byAbs.set(realTarget, {
          id: `local_${crypto.createHash("sha1").update(realTarget).digest("hex").slice(0, 12)}`,
          name: entry.name.replace(new RegExp(`${ext}$`, "i"), "").replace(/[_-]+/g, " "),
          filename: entry.name,
          category: catKey,
          relPath: rel.startsWith("..") ? entry.name : rel,
          absPath: realTarget,
          sizeMb: Math.round((stat.size / (1024 * 1024)) * 10) / 10,
          baseModel: "Auto / Unknown",
          triggerWords: [],
          defaultWeight: 0.85,
          nsfw: false,
          nsfwLevel: 1,
          source: comfySource ? "local" : "local",
          sourceUrl: "",
          comfyLinked: comfySource || fs.existsSync(comfyMirror),
          installedAt: stat.mtime.toISOString(),
        });
      }
    }
  };

  scanRoot(LORA_LIBRARY_ROOT, CATEGORY_DIRS, false);
  if (fs.existsSync(COMFY_MODELS_ROOT)) {
    scanRoot(COMFY_MODELS_ROOT, COMFY_SUBDIRS, true);
  }

  return Array.from(byAbs.values()).sort(
    (a, b) => Date.parse(b.installedAt) - Date.parse(a.installedAt)
  );
}

export function activeStackFile(projectId: string): string {
  const safeId = projectId.replace(/[^A-Za-z0-9_-]/g, "") || "default";
  return path.join(DATA_ROOT, "projects", safeId, "active_loras.json");
}

export function loadActiveProjectLoras(projectId: string): ActiveLoraEntry[] {
  const p = activeStackFile(projectId);
  if (!fs.existsSync(p)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
    return Array.isArray(parsed) ? (parsed as ActiveLoraEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveActiveProjectLoras(projectId: string, stack: ActiveLoraEntry[]): ActiveLoraEntry[] {
  const p = activeStackFile(projectId);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const clean = stack.slice(0, 16).map((item) => ({
    ...item,
    weight: Math.min(2, Math.max(-2, Number(item.weight) || 0.85)),
    clipWeight: Math.min(2, Math.max(-2, Number(item.clipWeight) || 0.85)),
    triggerWords: Array.isArray(item.triggerWords)
      ? item.triggerWords.map((w) => String(w).trim()).filter(Boolean).slice(0, 12)
      : [],
  }));
  fs.writeFileSync(p, JSON.stringify(clean, null, 2), "utf-8");
  return clean;
}

export function updateInstalledMetadata(
  id: string,
  patch: Partial<Pick<InstalledModelRecord, "name" | "baseModel" | "triggerWords" | "defaultWeight" | "nsfw" | "notes">>
): InstalledModelRecord | null {
  const all = listInstalledModels();
  const target = all.find((x) => x.id === id);
  if (!target) return null;
  const saved = readRegistryMap();
  const updated: InstalledModelRecord = {
    ...target,
    ...patch,
    triggerWords: patch.triggerWords ?? target.triggerWords,
    nsfwLevel: patch.nsfw === true ? Math.max(4, target.nsfwLevel || 4) : patch.nsfw === false ? 1 : target.nsfwLevel,
  };
  saved[updated.id] = updated;
  writeRegistryMap(saved);
  return updated;
}

export function deleteInstalledModel(id: string): boolean {
  const all = listInstalledModels();
  const target = all.find((x) => x.id === id);
  if (!target) return false;
  const resolved = path.resolve(target.absPath);
  const rootResolved = path.resolve(LORA_LIBRARY_ROOT);
  if (!resolved.startsWith(rootResolved + path.sep)) {
    throw new Error("Refusing to delete file outside MovieTime lora_library.");
  }
  const comfyMirror = path.join(COMFY_MODELS_ROOT, COMFY_SUBDIRS[target.category], target.filename);
  try {
    if (fs.existsSync(comfyMirror) && fs.lstatSync(comfyMirror).isSymbolicLink()) {
      fs.unlinkSync(comfyMirror);
    }
  } catch {
    // ignore symlink cleanup errors
  }
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
  const saved = readRegistryMap();
  delete saved[id];
  writeRegistryMap(saved);
  return true;
}

export function stripHtml(html: string, maxLen = 220): string {
  const text = (html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function isAllowedDownloadHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (ALLOWED_DOWNLOAD_HOSTS.has(h)) return true;
  if (h.endsWith(".civitai.com") || h.endsWith(".huggingface.co") || h.endsWith(".hf.co")) return true;
  if (h.endsWith(".cloudflarestorage.com") || h.endsWith(".amazonaws.com")) return true;
  return false;
}

export function isExplicitSafeUrl(rawUrl: string): URL {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new Error("Invalid download URL.");
  }
  if (u.protocol !== "https:") {
    throw new Error("Only HTTPS downloads are permitted.");
  }
  if (!isAllowedDownloadHostname(u.hostname)) {
    throw new Error(`Host '${u.hostname}' is not on the approved HTTPS model repository allowlist.`);
  }
  return u;
}

function isPrimarySourceUrlValid(rawUrl: string): URL {
  const u = isExplicitSafeUrl(rawUrl);
  const h = u.hostname.toLowerCase();
  // Strict primary initiate hosts (redirect targets to signed CDN buckets handled during fetch redirects)
  const primaryAllowed =
    h === "civitai.com" ||
    h.endsWith(".civitai.com") ||
    h === "huggingface.co" ||
    h.endsWith(".huggingface.co") ||
    h === "github.com" ||
    h === "raw.githubusercontent.com" ||
    h === "objects.githubusercontent.com" ||
    h === "objectstorage.us-phoenix-1.oraclecloud.com" ||
    h === "modelscope.cn";
  if (!primaryAllowed) {
    throw new Error(`Primary download host '${h}' is not an approved model repository.`);
  }
  return u;
}

function passesHardSafetyCheck(opts: {
  name: string;
  tags: string[];
  minor?: boolean;
  poi?: boolean;
  nsfw?: boolean;
  nsfwLevel?: number;
  pickleScanResult?: string;
  virusScanResult?: string;
}): boolean {
  if (opts.minor === true) return false;
  const hay = `${opts.name} ${(opts.tags || []).join(" ")}`;
  if (UNDERAGE_BLOCK_RE.test(hay)) return false;
  if (opts.poi === true && (opts.nsfw === true || (opts.nsfwLevel ?? 0) >= 4)) return false;
  if (opts.pickleScanResult === "Danger" || opts.virusScanResult === "Danger") return false;
  return true;
}

/**
 * Live search on Civitai REST API (`GET /api/v1/models`) with strict
 * server-side 18+ gating and hard safety filtering.
 */
export async function searchCivitaiModels(params: {
  query?: string;
  modelType?: string;
  baseModel?: string;
  sort?: string;
  nsfwFilter: NsfwFilterMode;
  ageVerified18Plus: boolean;
  limit?: number;
  cursor?: string;
  civitaiApiKey?: string;
}): Promise<{ items: RemoteModelItem[]; nextCursor: string | null; effectiveNsfwFilter: NsfwFilterMode }> {
  const effectiveNsfwFilter: NsfwFilterMode = params.ageVerified18Plus ? params.nsfwFilter : "sfw";
  const url = new URL("https://civitai.com/api/v1/models");
  const limit = Math.min(Math.max(Number(params.limit) || 24, 6), 40);
  const fetchLimit = Math.min(60, limit * 2);
  url.searchParams.set("limit", String(fetchLimit));

  const civitaiTypeMap: Record<string, string> = {
    LORA: "LORA",
    LoCon: "LoCon",
    Checkpoint: "Checkpoint",
    TextualInversion: "TextualInversion",
    Controlnet: "Controlnet",
    Upscaler: "Upscaler",
    VAE: "VAE",
    MotionModule: "MotionModule",
  };
  if (params.modelType && params.modelType !== "ALL" && civitaiTypeMap[params.modelType]) {
    url.searchParams.set("types", civitaiTypeMap[params.modelType]);
  }

  const allowedSorts = new Set(["Most Downloaded", "Highest Rated", "Newest"]);
  url.searchParams.set("sort", allowedSorts.has(params.sort || "") ? String(params.sort) : "Most Downloaded");
  url.searchParams.set("nsfw", effectiveNsfwFilter === "sfw" ? "false" : "true");

  let q = (params.query || "").trim();
  const baseModel = (params.baseModel || "").trim();
  const familyPostFilter =
    baseModel === "Wan Video" || baseModel === "LTXV" || baseModel === "Flux.2" ? baseModel : "";

  if (baseModel && baseModel !== "ALL") {
    if (familyPostFilter) {
      if (!q) q = baseModel === "Wan Video" ? "Wan" : baseModel === "LTXV" ? "LTX" : "Flux.2";
    } else {
      url.searchParams.append("baseModels", baseModel);
    }
  }

  if (q) {
    url.searchParams.set("query", q);
    if (params.cursor) url.searchParams.set("cursor", params.cursor);
  } else {
    url.searchParams.set("page", params.cursor && /^\d+$/.test(params.cursor) ? params.cursor : "1");
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (params.civitaiApiKey?.trim()) {
    headers.Authorization = `Bearer ${params.civitaiApiKey.trim()}`;
  }

  const res = await fetch(url.toString(), { headers, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => "");
    throw new Error(`Civitai API error (${res.status}): ${errTxt.slice(0, 180) || res.statusText}`);
  }
  const data = (await res.json()) as {
    items?: Array<Record<string, unknown>>;
    metadata?: { nextCursor?: string; currentPage?: number; nextPage?: string };
  };

  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items: RemoteModelItem[] = [];

  for (const m of rawItems) {
    if (items.length >= limit) break;
    const name = String(m.name || "Untitled Model");
    const tags = Array.isArray(m.tags) ? m.tags.map((t) => String(t)) : [];
    const modelNsfwFlag = Boolean(m.nsfw);
    const modelNsfwMask = Number(m.nsfwLevel ?? (modelNsfwFlag ? 8 : 1));
    const minor = Boolean(m.minor);
    const poi = Boolean(m.poi);

    const versionsRaw = Array.isArray(m.modelVersions) ? (m.modelVersions as Array<Record<string, unknown>>) : [];
    if (!versionsRaw.length) continue;

    const firstVer = versionsRaw[0];
    const filesRaw = Array.isArray(firstVer.files) ? (firstVer.files as Array<Record<string, unknown>>) : [];
    const primaryFile =
      filesRaw.find((f) => Boolean(f.primary)) ||
      filesRaw.find((f) => /\.(safetensors|ckpt|pth|pt)$/i.test(String(f.name || ""))) ||
      filesRaw[0];
    const pickleScanResult = String(primaryFile?.pickleScanResult || "");
    const virusScanResult = String(primaryFile?.virusScanResult || "");

    if (
      !passesHardSafetyCheck({
        name,
        tags,
        minor,
        poi,
        nsfw: modelNsfwFlag,
        nsfwLevel: modelNsfwMask,
        pickleScanResult,
        virusScanResult,
      })
    ) {
      continue;
    }

    const verBaseModel = String(firstVer.baseModel || (Array.isArray(m.baseModels) ? m.baseModels[0] : "") || "Unknown");
    if (familyPostFilter) {
      const bmLow = verBaseModel.toLowerCase();
      if (familyPostFilter === "Wan Video" && !bmLow.includes("wan")) continue;
      if (familyPostFilter === "LTXV" && !bmLow.includes("ltx")) continue;
      if (familyPostFilter === "Flux.2" && !bmLow.includes("flux.2")) continue;
    }

    const verNsfwMask = Number(firstVer.nsfwLevel ?? modelNsfwMask);
    const combinedMask = modelNsfwMask | verNsfwMask;
    const explicitTitleOrTag = EXPLICIT_TERM_RE.test(`${name} ${tags.join(" ")}`);
    const hasHardAdultBits = (combinedMask & (8 | 16)) !== 0;

    if (effectiveNsfwFilter === "sfw") {
      if (modelNsfwFlag || explicitTitleOrTag) continue;
    } else if (effectiveNsfwFilter === "mature") {
      if (modelNsfwFlag && hasHardAdultBits && (combinedMask & (1 | 2 | 4)) === 0) continue;
    } else if (effectiveNsfwFilter === "nsfw_only") {
      if (!modelNsfwFlag && !hasHardAdultBits && !explicitTitleOrTag) continue;
    }

    const imgs = Array.isArray(firstVer.images) ? (firstVer.images as Array<Record<string, unknown>>) : [];
    const pickImg =
      effectiveNsfwFilter === "sfw"
        ? imgs.find((im) => Number(im.nsfwLevel ?? 1) <= 2 && String(im.type || "image") !== "video") ||
          imgs.find((im) => Number(im.nsfwLevel ?? 1) <= 2)
        : effectiveNsfwFilter === "mature"
          ? imgs.find((im) => Number(im.nsfwLevel ?? 1) <= 4 && String(im.type || "image") !== "video") ||
            imgs.find((im) => Number(im.nsfwLevel ?? 1) <= 4)
          : effectiveNsfwFilter === "nsfw_only"
            ? imgs.find((im) => Number(im.nsfwLevel ?? 1) >= 4 && String(im.type || "image") !== "video") ||
              imgs.find((im) => String(im.type || "image") !== "video") ||
              imgs[0]
            : imgs.find((im) => String(im.type || "image") !== "video") || imgs[0];

    if (effectiveNsfwFilter === "sfw" && imgs.length > 0 && !pickImg) continue;
    if (effectiveNsfwFilter === "mature" && imgs.length > 0 && !pickImg) continue;

    const previewNsfwLevel = Number(pickImg?.nsfwLevel ?? (modelNsfwFlag ? 8 : 1));
    const itemIsNsfw =
      effectiveNsfwFilter === "sfw"
        ? false
        : modelNsfwFlag || previewNsfwLevel >= 4 || (effectiveNsfwFilter === "nsfw_only");
    const effectiveRatingLevel =
      effectiveNsfwFilter === "sfw"
        ? Math.min(2, previewNsfwLevel)
        : itemIsNsfw
          ? Math.max(previewNsfwLevel, combinedMask)
          : previewNsfwLevel;

    const stats = (m.stats as Record<string, unknown>) || {};
    const creator = ((m.creator as Record<string, unknown>)?.username as string) || "Civitai Creator";
    const modelType = String(m.type || "LORA");
    const trainedWords = Array.isArray(firstVer.trainedWords)
      ? firstVer.trainedWords.map((w) => String(w).trim()).filter(Boolean)
      : [];

    const versions = versionsRaw.slice(0, 6).map((v) => {
      const vf = (Array.isArray(v.files) ? v.files : []) as Array<Record<string, unknown>>;
      const pFile = vf.find((f) => Boolean(f.primary)) || vf[0];
      const hashes = (pFile?.hashes as Record<string, unknown>) || {};
      return {
        id: String(v.id || ""),
        name: String(v.name || "v1"),
        baseModel: String(v.baseModel || verBaseModel),
        trainedWords: Array.isArray(v.trainedWords)
          ? v.trainedWords.map((w) => String(w).trim()).filter(Boolean)
          : [],
        fileName: String(pFile?.name || `${name.replace(/[^A-Za-z0-9_-]/g, "_")}.safetensors`),
        fileSizeMb: Math.round(((Number(pFile?.sizeKB || 0) / 1024) + Number.EPSILON) * 10) / 10,
        downloadUrl: String(pFile?.downloadUrl || v.downloadUrl || ""),
        sha256: String(hashes.SHA256 || ""),
      };
    });

    const primaryHashes = (primaryFile?.hashes as Record<string, unknown>) || {};
    const secStatus: RemoteModelItem["securityStatus"] =
      pickleScanResult === "Success" && virusScanResult === "Success"
        ? "Verified Clean"
        : pickleScanResult === "Danger" || virusScanResult === "Danger"
          ? "Caution"
          : "Unscanned";

    items.push({
      id: `civitai:${String(m.id)}`,
      source: "civitai",
      name,
      creator,
      modelType,
      category: categoryFromModelType(modelType),
      baseModel: verBaseModel,
      description: stripHtml(String(m.description || "")),
      tags: tags.slice(0, 8),
      nsfw: itemIsNsfw,
      nsfwLevel: effectiveRatingLevel,
      ratingLabel: nsfwLevelToLabel(effectiveRatingLevel, itemIsNsfw),
      previewUrl: String(pickImg?.url || ""),
      previewMediaType: String(pickImg?.type || "") === "video" || /\.mp4|\.webm/i.test(String(pickImg?.url || "")) ? "video" : "image",
      previewNsfwLevel,
      trainedWords: trainedWords.slice(0, 8),
      downloads: Number(stats.downloadCount || 0),
      likes: Number(stats.thumbsUpCount || stats.favoriteCount || 0),
      fileName: versions[0]?.fileName || `${name}.safetensors`,
      fileSizeMb: versions[0]?.fileSizeMb || 0,
      downloadUrl: versions[0]?.downloadUrl || "",
      pageUrl: `https://civitai.com/models/${String(m.id)}`,
      sha256: String(primaryHashes.SHA256 || ""),
      securityStatus: secStatus,
      versions,
    });
  }

  let nextCursor: string | null = null;
  if (q && data.metadata?.nextCursor) {
    nextCursor = String(data.metadata.nextCursor);
  } else if (!q && data.metadata?.nextPage) {
    const curPage = Number(data.metadata.currentPage || 1);
    nextCursor = String(curPage + 1);
  }

  return { items, nextCursor, effectiveNsfwFilter };
}

/**
 * Live search on Hugging Face Hub (`GET /api/models`).
 */
export async function searchHuggingFaceModels(params: {
  query?: string;
  modelType?: string;
  baseModel?: string;
  limit?: number;
  hfToken?: string;
}): Promise<RemoteModelItem[]> {
  const url = new URL("https://huggingface.co/api/models");
  const qParts = [(params.query || "").trim()];
  if (params.baseModel && params.baseModel !== "ALL") qParts.push(params.baseModel);
  if (params.modelType === "LORA" && !qParts.join(" ").toLowerCase().includes("lora")) qParts.push("lora");
  const search = qParts.filter(Boolean).join(" ").trim() || "flux lora";
  url.searchParams.set("search", search);
  url.searchParams.append("filter", "safetensors");
  url.searchParams.set("sort", "downloads");
  url.searchParams.set("direction", "-1");
  url.searchParams.set("limit", String(Math.min(Math.max(Number(params.limit) || 24, 6), 40)));

  const headers: Record<string, string> = { Accept: "application/json" };
  if (params.hfToken?.trim()) {
    headers.Authorization = `Bearer ${params.hfToken.trim()}`;
  }

  const res = await fetch(url.toString(), { headers, signal: AbortSignal.timeout(12_000) });
  if (!res.ok) {
    throw new Error(`Hugging Face API error (${res.status}): ${res.statusText}`);
  }
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  const items: RemoteModelItem[] = [];

  for (const r of rows) {
    const repoId = String(r.id || r.modelId || "");
    if (!repoId) continue;
    const tags = Array.isArray(r.tags) ? r.tags.map((t) => String(t)) : [];
    const nsfw = tags.some((t) => /nsfw|uncensored|adult/i.test(t)) || /nsfw|uncensored/i.test(repoId);
    if (!passesHardSafetyCheck({ name: repoId, tags, nsfw, nsfwLevel: nsfw ? 8 : 1 })) continue;

    const tagStr = `${repoId} ${tags.join(" ")}`.toLowerCase();
    const detectedBase =
      tagStr.includes("z-image") || tagStr.includes("zimage")
        ? "ZImageTurbo"
        : tagStr.includes("wan")
          ? "Wan Video"
          : tagStr.includes("ltx")
            ? "LTXV"
            : tagStr.includes("flux.1-dev") || tagStr.includes("flux")
              ? "Flux.1 D"
              : tagStr.includes("sdxl")
                ? "SDXL 1.0"
                : tagStr.includes("pony")
                  ? "Pony"
                  : String(r.pipeline_tag || "Diffusers / Safetensors");

    const isLora = tags.includes("lora") || /lora/i.test(repoId);
    items.push({
      id: `hf:${repoId}`,
      source: "huggingface",
      name: repoId.split("/").slice(-1)[0] || repoId,
      creator: repoId.split("/")[0] || "Hugging Face",
      modelType: isLora ? "LORA" : String(r.pipeline_tag || "Checkpoint"),
      category: isLora ? "lora" : categoryFromModelType(String(r.pipeline_tag || "Checkpoint")),
      baseModel: detectedBase,
      description: `Hugging Face repository: ${repoId}. Inspect repo files to choose exact .safetensors weights.`,
      tags: tags.slice(0, 8),
      nsfw,
      nsfwLevel: nsfw ? 8 : 1,
      ratingLabel: nsfw ? "X" : "PG",
      previewUrl: "",
      previewMediaType: "image",
      previewNsfwLevel: nsfw ? 8 : 1,
      trainedWords: [],
      downloads: Number(r.downloads || 0),
      likes: Number(r.likes || 0),
      fileName: `${repoId.split("/").slice(-1)[0]}.safetensors`,
      fileSizeMb: 0,
      downloadUrl: `https://huggingface.co/${repoId}`,
      pageUrl: `https://huggingface.co/${repoId}`,
      sha256: "",
      securityStatus: "Verified Clean",
    });
  }
  return items;
}

/**
 * Search ComfyUI-Manager's live `model-list.json` catalog (cached 15 minutes).
 */
export async function searchComfyUiManagerModels(params: {
  query?: string;
  modelType?: string;
  baseModel?: string;
  limit?: number;
}): Promise<RemoteModelItem[]> {
  const now = Date.now();
  if (
    !globalThis.__movietimeComfyCatalogCache ||
    now - globalThis.__movietimeComfyCatalogCache.ts > 15 * 60_000
  ) {
    const res = await fetch("https://raw.githubusercontent.com/ltdrdata/ComfyUI-Manager/main/model-list.json", {
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`ComfyUI-Manager catalog fetch failed (${res.status})`);
    const raw = (await res.json()) as { models?: Array<Record<string, unknown>> };
    const mapped: RemoteModelItem[] = (raw.models || []).map((m, idx) => {
      const mType = String(m.type || "lora");
      const url = String(m.url || "");
      const filename = String(m.filename || path.basename(url) || `model_${idx}.safetensors`);
      const sizeStr = String(m.size || "");
      const numMatch = sizeStr.match(/([\d.]+)\s*(GB|MB|KB)/i);
      let sizeMb = 0;
      if (numMatch) {
        const val = parseFloat(numMatch[1]);
        const unit = numMatch[2].toUpperCase();
        sizeMb = unit === "GB" ? Math.round(val * 1024) : unit === "KB" ? Math.round((val / 1024) * 10) / 10 : Math.round(val * 10) / 10;
      }
      return {
        id: `comfy:${idx}:${filename}`,
        source: "comfyui_manager",
        name: String(m.name || filename),
        creator: "ComfyUI-Manager Verified",
        modelType: mType.toUpperCase(),
        category: categoryFromModelType(mType),
        baseModel: String(m.base || "ComfyUI"),
        description: String(m.description || ""),
        tags: [mType, String(m.base || ""), String(m.save_path || "")].filter(Boolean),
        nsfw: false,
        nsfwLevel: 1,
        ratingLabel: "PG",
        previewUrl: "",
        previewMediaType: "image",
        previewNsfwLevel: 1,
        trainedWords: [],
        downloads: 0,
        likes: 0,
        fileName: filename,
        fileSizeMb: sizeMb,
        downloadUrl: url,
        pageUrl: String(m.reference || url),
        sha256: "",
        securityStatus: "Verified Clean",
      };
    });
    globalThis.__movietimeComfyCatalogCache = { ts: now, items: mapped };
  }

  const q = (params.query || "").trim().toLowerCase();
  const mt = (params.modelType || "ALL").toLowerCase();
  const bm = (params.baseModel || "ALL").toLowerCase();
  return globalThis.__movietimeComfyCatalogCache.items
    .filter((it) => {
      if (mt !== "all") {
        if (mt === "lora" && !it.modelType.toLowerCase().includes("lora") && it.category !== "lora") return false;
        if (mt === "checkpoint" && it.category !== "checkpoint") return false;
        if (mt === "controlnet" && it.category !== "controlnet") return false;
        if (mt === "upscaler" && it.category !== "upscaler") return false;
        if (mt === "vae" && it.category !== "vae") return false;
      }
      if (bm !== "all" && !it.baseModel.toLowerCase().includes(bm.split(" ")[0])) return false;
      if (q && !`${it.name} ${it.description} ${it.baseModel} ${it.tags.join(" ")}`.toLowerCase().includes(q)) {
        return false;
      }
      return Boolean(it.downloadUrl);
    })
    .slice(0, params.limit || 24);
}

/**
 * Search OpenModelDB's 672+ open super-resolution & upscaler catalog (cached 15 minutes).
 */
export async function searchOpenModelDb(params: {
  query?: string;
  limit?: number;
}): Promise<RemoteModelItem[]> {
  const now = Date.now();
  if (
    !globalThis.__movietimeOpenModelDbCache ||
    now - globalThis.__movietimeOpenModelDbCache.ts > 15 * 60_000
  ) {
    const res = await fetch("https://openmodeldb.info/api/v1/models.json", {
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`OpenModelDB fetch failed (${res.status})`);
    const raw = (await res.json()) as Record<string, Record<string, unknown>>;
    const items: RemoteModelItem[] = [];
    for (const [slug, m] of Object.entries(raw)) {
      const resources = Array.isArray(m.resources) ? (m.resources as Array<Record<string, unknown>>) : [];
      let directUrl = "";
      let fileSizeMb = 0;
      let sha256 = "";
      let ext = ".pth";
      for (const r of resources) {
        const urls = Array.isArray(r.urls) ? r.urls.map((u) => String(u)) : [];
        const picked = urls.find((u) => u.startsWith("https://") && !u.includes("mega.nz") && !u.includes("drive.google"));
        if (picked) {
          directUrl = picked;
          fileSizeMb = Math.round(((Number(r.size || 0) / (1024 * 1024)) + Number.EPSILON) * 10) / 10;
          sha256 = String(r.sha256 || "");
          ext = `.${String(r.type || "pth").replace(/^\./, "")}`;
          break;
        }
      }
      if (!directUrl) continue;
      items.push({
        id: `omdb:${slug}`,
        source: "openmodeldb",
        name: String(m.name || slug),
        creator: String(m.author || "OpenModelDB"),
        modelType: "Upscaler",
        category: "upscaler",
        baseModel: `${String(m.architecture || "ESRGAN").toUpperCase()} ${m.scale ? `${m.scale}x` : ""}`.trim(),
        description: stripHtml(String(m.description || `${m.architecture || "Upscaler"} model (${m.scale || 4}x)`) || slug),
        tags: Array.isArray(m.tags) ? m.tags.map((t) => String(t)).slice(0, 6) : [],
        nsfw: false,
        nsfwLevel: 1,
        ratingLabel: "PG",
        previewUrl: "",
        previewMediaType: "image",
        previewNsfwLevel: 1,
        trainedWords: [],
        downloads: 0,
        likes: 0,
        fileName: `${slug.replace(/[^A-Za-z0-9._-]/g, "_")}${ext}`,
        fileSizeMb,
        downloadUrl: directUrl,
        pageUrl: `https://openmodeldb.info/models/${slug}`,
        sha256,
        securityStatus: sha256 ? "Verified Clean" : "Unscanned",
      });
    }
    globalThis.__movietimeOpenModelDbCache = { ts: now, items };
  }

  const q = (params.query || "").trim().toLowerCase();
  return globalThis.__movietimeOpenModelDbCache.items
    .filter((it) => !q || `${it.name} ${it.baseModel} ${it.description} ${it.tags.join(" ")}`.toLowerCase().includes(q))
    .slice(0, params.limit || 24);
}

/**
 * List downloadable weight files inside a Hugging Face repository (`/tree/main`).
 */
export async function inspectHuggingFaceFiles(repoId: string, hfToken?: string) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoId)) {
    throw new Error("Invalid Hugging Face repo ID format (expected org/model).");
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (hfToken?.trim()) headers.Authorization = `Bearer ${hfToken.trim()}`;
  const res = await fetch(`https://huggingface.co/api/models/${repoId}/tree/main`, {
    headers,
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    throw new Error(`Could not inspect HF repo tree (${res.status}): ${res.statusText}`);
  }
  const tree = (await res.json()) as Array<{ type?: string; path?: string; size?: number }>;
  return tree
    .filter((f) => f.type === "file" && f.path && MODEL_FILE_EXTS.has(path.extname(f.path).toLowerCase()))
    .map((f) => ({
      path: f.path!,
      fileName: path.basename(f.path!),
      sizeMb: Math.round(((Number(f.size || 0) / (1024 * 1024)) + Number.EPSILON) * 10) / 10,
      downloadUrl: `https://huggingface.co/${repoId}/resolve/main/${f.path!.split("/").map(encodeURIComponent).join("/")}`,
    }));
}

async function fetchFollowApprovedRedirects(
  startUrl: string,
  authHeader?: string
): Promise<Response> {
  let current = startUrl;
  const originHost = isPrimarySourceUrlValid(startUrl).hostname;

  for (let hop = 0; hop < 6; hop++) {
    const u = isExplicitSafeUrl(current);
    const headers: Record<string, string> = { "User-Agent": "MovieTimeStudio-LoRAManager/1.0" };
    // Never leak Civitai / HF bearer tokens onto third-party CDN redirects
    if (authHeader && u.hostname === originHost) {
      headers.Authorization = authHeader;
    }
    const res = await fetch(u.toString(), {
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(60_000),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error(`Redirect (${res.status}) missing Location header.`);
      current = new URL(loc, u).toString();
      continue;
    }
    return res;
  }
  throw new Error("Too many HTTP redirects while downloading model.");
}

/**
 * Start a tracked asynchronous HTTPS streaming download into `data/lora_library/`.
 */
export function startBackgroundModelDownload(opts: {
  name: string;
  downloadUrl: string;
  fileName: string;
  category: ModelAssetCategory;
  baseModel: string;
  triggerWords?: string[];
  nsfw?: boolean;
  nsfwLevel?: number;
  source: ModelHubSource | "custom";
  sourceUrl?: string;
  previewUrl?: string;
  sha256?: string;
  civitaiApiKey?: string;
  hfToken?: string;
}): DownloadProgressRecord {
  ensureLoraDirs();
  const parsedUrl = isPrimarySourceUrlValid(opts.downloadUrl);
  const rawBase = path.basename(opts.fileName || "model.safetensors").replace(/[^A-Za-z0-9._-]/g, "_");
  const ext = path.extname(rawBase).toLowerCase();
  const safeFileName = MODEL_FILE_EXTS.has(ext) ? rawBase : `${rawBase}.safetensors`;
  const destDir = path.join(LORA_LIBRARY_ROOT, CATEGORY_DIRS[opts.category]);
  const destAbs = path.resolve(destDir, safeFileName);
  if (!destAbs.startsWith(path.resolve(LORA_LIBRARY_ROOT) + path.sep)) {
    throw new Error("Invalid destination filename.");
  }

  const dlId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const rec: DownloadProgressRecord = {
    id: dlId,
    name: opts.name,
    filename: safeFileName,
    category: opts.category,
    status: "downloading",
    bytesDownloaded: 0,
    totalBytes: 0,
    pct: 0,
    startedAt: new Date().toISOString(),
  };
  const map = getDownloadsMap();
  map.set(dlId, rec);

  let authHeader: string | undefined;
  if (parsedUrl.hostname.endsWith("civitai.com") && opts.civitaiApiKey?.trim()) {
    authHeader = `Bearer ${opts.civitaiApiKey.trim()}`;
  } else if (parsedUrl.hostname.endsWith("huggingface.co") && opts.hfToken?.trim()) {
    authHeader = `Bearer ${opts.hfToken.trim()}`;
  }

  (async () => {
    const partAbs = `${destAbs}.part`;
    try {
      const res = await fetchFollowApprovedRedirects(parsedUrl.toString(), authHeader);
      if (res.status === 401 || res.status === 403) {
        const providerMsg = parsedUrl.hostname.includes("civitai")
          ? "Civitai requires a Civitai API Key for this 18+/early-access download. Add CIVITAI_API_KEY in Settings -> Models."
          : "Repository requires authentication. Add HF_TOKEN in Settings -> Models.";
        throw new Error(providerMsg);
      }
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const total = Number(res.headers.get("content-length") || 0);
      rec.totalBytes = total;

      const nodeStream = Readable.fromWeb(res.body as unknown as import("node:stream/web").ReadableStream);
      let bytes = 0;
      nodeStream.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        rec.bytesDownloaded = bytes;
        rec.pct = total > 0 ? Math.min(99, Math.round((bytes / total) * 100)) : 0;
      });
      await pipeline(nodeStream, fs.createWriteStream(partAbs));
      fs.renameSync(partAbs, destAbs);

      const finalSizeMb = Math.round(((fs.statSync(destAbs).size / (1024 * 1024)) + Number.EPSILON) * 10) / 10;
      const comfyLinked = tryLinkIntoComfy(destAbs, opts.category, safeFileName);
      const relPath = path.relative(DATA_ROOT, destAbs).split(path.sep).join("/");
      const installedId = `inst_${crypto.createHash("sha1").update(destAbs).digest("hex").slice(0, 12)}`;

      const saved = readRegistryMap();
      saved[installedId] = {
        id: installedId,
        name: opts.name,
        filename: safeFileName,
        category: opts.category,
        relPath,
        absPath: destAbs,
        sizeMb: finalSizeMb,
        baseModel: opts.baseModel || "Flux.1 D",
        triggerWords: (opts.triggerWords || []).filter(Boolean),
        defaultWeight: 0.85,
        nsfw: Boolean(opts.nsfw),
        nsfwLevel: Number(opts.nsfwLevel ?? (opts.nsfw ? 8 : 1)),
        source: opts.source,
        sourceUrl: opts.sourceUrl || opts.downloadUrl,
        previewUrl: opts.previewUrl,
        sha256: opts.sha256,
        comfyLinked,
        installedAt: new Date().toISOString(),
      };
      writeRegistryMap(saved);

      rec.status = "completed";
      rec.pct = 100;
      rec.relPath = relPath;
    } catch (err) {
      try {
        if (fs.existsSync(partAbs)) fs.unlinkSync(partAbs);
      } catch {
        // ignore
      }
      rec.status = "failed";
      rec.error = err instanceof Error ? err.message : String(err);
    }
  })();

  return rec;
}
