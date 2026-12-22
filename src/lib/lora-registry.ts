/**
 * Shared types, repository catalog, curated packs, and helpers for the
 * General-Purpose LoRA & Model Manager (Civitai + Multi-Hub + NSFW controls).
 */

export type NsfwFilterMode = "sfw" | "mature" | "all_nsfw" | "nsfw_only";

export type ModelHubSource =
  | "civitai"
  | "huggingface"
  | "comfyui_manager"
  | "openmodeldb";

export type ModelAssetCategory =
  | "lora"
  | "checkpoint"
  | "controlnet"
  | "embedding"
  | "upscaler"
  | "vae"
  | "motion";

export interface OnlineModelRepo {
  id: string;
  name: string;
  url: string;
  apiSupport: "live_api" | "live_index" | "directory";
  nsfwSupport:
    | "Full (Toggleable)"
    | "Open Weights"
    | "Partial / Moderated"
    | "Neutral (Utility)"
    | "SFW Only";
  strengths: string;
  architectures: string[];
  bestFor: string;
  liveSource?: ModelHubSource;
  notes: string;
}

export interface CuratedLoraPack {
  id: string;
  title: string;
  subtitle: string;
  useCase: string;
  nsfwRequired: boolean;
  source: ModelHubSource;
  query: string;
  modelType: string;
  baseModel: string;
  sort: string;
  nsfwFilter: NsfwFilterMode;
  recommendedWeight: number;
  notes: string;
}

export interface RemoteModelVersion {
  id: string;
  name: string;
  baseModel: string;
  trainedWords: string[];
  fileName: string;
  fileSizeMb: number;
  downloadUrl: string;
  sha256: string;
}

export interface RemoteModelItem {
  id: string;
  source: ModelHubSource;
  name: string;
  creator: string;
  modelType: string;
  category: ModelAssetCategory;
  baseModel: string;
  description: string;
  tags: string[];
  nsfw: boolean;
  nsfwLevel: number;
  ratingLabel: "PG" | "PG-13" | "R" | "X" | "XXX";
  previewUrl: string;
  previewMediaType: "image" | "video";
  previewNsfwLevel: number;
  trainedWords: string[];
  downloads: number;
  likes: number;
  fileName: string;
  fileSizeMb: number;
  downloadUrl: string;
  pageUrl: string;
  sha256: string;
  securityStatus: "Verified Clean" | "Unscanned" | "Caution";
  versions?: RemoteModelVersion[];
}

export interface InstalledModelRecord {
  id: string;
  name: string;
  filename: string;
  category: ModelAssetCategory;
  relPath: string;
  absPath: string;
  sizeMb: number;
  baseModel: string;
  triggerWords: string[];
  defaultWeight: number;
  nsfw: boolean;
  nsfwLevel: number;
  source: ModelHubSource | "local" | "custom";
  sourceUrl: string;
  previewUrl?: string;
  sha256?: string;
  comfyLinked: boolean;
  installedAt: string;
  notes?: string;
}

export interface ActiveLoraEntry {
  id: string;
  name: string;
  filename: string;
  category: ModelAssetCategory;
  baseModel: string;
  weight: number;
  clipWeight: number;
  triggerWords: string[];
  enabled: boolean;
  injectTriggers: boolean;
  nsfw: boolean;
  localPath?: string;
  remoteUrl?: string;
  source: ModelHubSource | "local" | "custom";
}

export interface DownloadProgressRecord {
  id: string;
  name: string;
  filename: string;
  category: ModelAssetCategory;
  status: "queued" | "downloading" | "completed" | "failed";
  bytesDownloaded: number;
  totalBytes: number;
  pct: number;
  error?: string;
  relPath?: string;
  startedAt: string;
}

export function nsfwLevelToLabel(
  level: number,
  nsfw?: boolean
): "PG" | "PG-13" | "R" | "X" | "XXX" {
  if (!nsfw && level <= 1) return "PG";
  if (!nsfw && level <= 2) return "PG-13";
  if ((level & 16) !== 0 || level >= 16) return "XXX";
  if ((level & 8) !== 0 || level >= 8) return "X";
  if ((level & 4) !== 0 || level >= 4) return "R";
  return nsfw ? "R" : level === 2 || level === 3 ? "PG-13" : "PG";
}

export const MODEL_REPOSITORIES: OnlineModelRepo[] = [
  {
    id: "civitai",
    name: "Civitai",
    url: "https://civitai.com",
    apiSupport: "live_api",
    nsfwSupport: "Full (Toggleable)",
    strengths:
      "Largest community LoRA, checkpoint, ControlNet & embedding library with granular PG..XXX rating bitmasks and verified trigger words.",
    architectures: [
      "Flux.1 D",
      "ZImageTurbo",
      "Wan Video",
      "LTXV",
      "SDXL 1.0",
      "Pony",
      "Illustrious",
      "MiniMax H3",
      "SD 1.5",
      "Qwen",
    ],
    bestFor: "General-purpose LoRAs, characters, cinema lighting, styles, video motion & 18+ models",
    liveSource: "civitai",
    notes: "Primary live REST API (`GET /api/v1/models`). Optional API key enables gated/18+ downloads.",
  },
  {
    id: "huggingface",
    name: "Hugging Face Hub",
    url: "https://huggingface.co",
    apiSupport: "live_api",
    nsfwSupport: "Open Weights",
    strengths:
      "Official base model releases, diffusers safetensors, distilled LoRAs, and uncensored community fine-tunes.",
    architectures: ["Flux.1 D", "Wan 2.2", "LTX-2.3", "Z-Image-Turbo", "SDXL 1.0", "Qwen-Image"],
    bestFor: "Official video weights (Wan 2.2, LTX-2.3), MLX-compatible repos & Flux LoRAs",
    liveSource: "huggingface",
    notes: "Live Hub search (`GET /api/models`) + repo tree file inspector (`/tree/main`).",
  },
  {
    id: "comfyui_manager",
    name: "ComfyUI-Manager Model Index",
    url: "https://github.com/ltdrdata/ComfyUI-Manager",
    apiSupport: "live_index",
    nsfwSupport: "Open Weights",
    strengths:
      "Curated 567+ open models index covering LoRAs, checkpoints, ControlNets, IP-Adapters, PuLID, VAEs & Motion LoRAs.",
    architectures: ["FLUX.1", "SDXL", "SD 1.5", "AnimateDiff", "LTXV", "ControlNet"],
    bestFor: "Exact ComfyUI node compatibility & pipeline dependencies (ControlNet, IP-Adapter, PuLID)",
    liveSource: "comfyui_manager",
    notes: "Live JSON catalog synced directly from ComfyUI-Manager `model-list.json`.",
  },
  {
    id: "openmodeldb",
    name: "OpenModelDB",
    url: "https://openmodeldb.info",
    apiSupport: "live_index",
    nsfwSupport: "Neutral (Utility)",
    strengths:
      "Definitive 672+ database of ESRGAN, DAT, SPAN & SwinIR super-resolution upscalers with SHA256 hashes.",
    architectures: ["ESRGAN", "DAT", "SPAN", "RealESRGAN", "SwinIR"],
    bestFor: "4K cinema upscaling, skin/fabric detail restoration & anime line-art cleanups",
    liveSource: "openmodeldb",
    notes: "Live index (`GET /api/v1/models.json`) for ComfyUI upscale nodes.",
  },
  {
    id: "civarchive",
    name: "CivArchive",
    url: "https://civarchive.com",
    apiSupport: "directory",
    nsfwSupport: "Full (Toggleable)",
    strengths:
      "SHA256 hash-indexed archival mirror tracking removed or mirrored checkpoints & LoRAs across hubs.",
    architectures: ["Flux.1 D", "SDXL 1.0", "Pony", "Illustrious", "SD 1.5"],
    bestFor: "Recovering deleted/archived LoRAs & uncensored mirrors via SHA256 lookup",
    notes: "External archive mirror with unrestricted mature archival indexing.",
  },
  {
    id: "tensorart",
    name: "Tensor.Art",
    url: "https://tensor.art",
    apiSupport: "directory",
    nsfwSupport: "Full (Toggleable)",
    strengths:
      "Large online LoRA/checkpoint host & cloud workflow runner with mature content toggles.",
    architectures: ["Flux.1 D", "SDXL 1.0", "Pony", "Illustrious", "SD 1.5"],
    bestFor: "Exclusive creator LoRAs, online test runs & adult artistic fine-tunes",
    notes: "Browse on Tensor.Art and paste `.safetensors` links into MovieTime Custom LoRA.",
  },
  {
    id: "shakker",
    name: "Shakker.ai",
    url: "https://www.shakker.ai",
    apiSupport: "directory",
    nsfwSupport: "Partial / Moderated",
    strengths:
      "High-craft curated Flux.1 & SDXL style LoRAs with TAMS prompt recipes and visual galleries.",
    architectures: ["Flux.1 D", "Flux.1 S", "SDXL 1.0"],
    bestFor: "Clean editorial styles, fantasy concepts & high-fashion lighting LoRAs",
    notes: "Curated Flux/SDXL creator hub (moderate mature art filtering).",
  },
  {
    id: "modelscope",
    name: "ModelScope",
    url: "https://modelscope.cn",
    apiSupport: "directory",
    nsfwSupport: "Open Weights",
    strengths:
      "Alibaba's official open-weight hub for Wan 2.2, Qwen-Image, Z-Image-Turbo & Chinese ecosystem LoRAs.",
    architectures: ["Wan 2.2", "Qwen-Image", "Z-Image-Turbo", "Flux"],
    bestFor: "First-party Wan 2.2 / Z-Image / Qwen base weights & community LoRAs",
    notes: "Open weights hub; download `.safetensors` directly into MovieTime Library.",
  },
  {
    id: "seaart",
    name: "SeaArt AI",
    url: "https://www.seaart.ai",
    apiSupport: "directory",
    nsfwSupport: "Partial / Moderated",
    strengths:
      "Large anime, semi-realistic & fantasy model/LoRA library with community prompt showcases.",
    architectures: ["Flux.1 D", "SDXL 1.0", "Pony", "SD 1.5"],
    bestFor: "Anime character aesthetics, fantasy illustration & stylized LoRAs",
    notes: "Community-curated portal; partial mature art filtering on web gallery.",
  },
  {
    id: "liblibai",
    name: "LiblibAI",
    url: "https://www.liblib.art",
    apiSupport: "directory",
    nsfwSupport: "SFW Only",
    strengths:
      "100,000+ Flux, SDXL & architecture/product photography LoRAs curated by East Asian creators.",
    architectures: ["Flux.1 D", "SDXL 1.0", "Kolors", "Wan Video"],
    bestFor: "Photorealistic lighting, costume design, armor & architectural sets",
    notes: "Strictly SFW catalog under regional moderation.",
  },
];

export const CURATED_LORA_PACKS: CuratedLoraPack[] = [
  {
    id: "pack-dark-fantasy-cinema",
    title: "Epic Dark Fantasy & Chiaroscuro Cinema",
    subtitle: "35mm celluloid grain, moody ember rim lighting, medieval armor & atmospheric fog",
    useCase: "Feature Movies & Book-to-Screen Sagas",
    nsfwRequired: false,
    source: "civitai",
    query: "dark fantasy cinematic lighting",
    modelType: "LORA",
    baseModel: "Flux.1 D",
    sort: "Most Downloaded",
    nsfwFilter: "sfw",
    recommendedWeight: 0.8,
    notes: "Ideal companion to Z-Image-Turbo & Flux Kontext shots in Cinema Studio.",
  },
  {
    id: "pack-ravnir-viking",
    title: "RAVNIR · Viking Warriors & Storm Cliffs",
    subtitle: "Nordic warpaint, fur-trimmed steel armor, storm-swept fjords & runic bonfires",
    useCase: "Beat-Synced Music Videos",
    nsfwRequired: false,
    source: "civitai",
    query: "viking nordic warrior",
    modelType: "LORA",
    baseModel: "ALL",
    sort: "Most Downloaded",
    nsfwFilter: "sfw",
    recommendedWeight: 0.85,
    notes: "Pairs with the RAVNIR Music Video Beat-Sync pipeline and Higgsfield moves.",
  },
  {
    id: "pack-flux-zimage-realism",
    title: "Z-Image-Turbo & Flux Photorealism",
    subtitle: "Skin pores, natural film optics, zero plastic look & micro-detail enhancers",
    useCase: "Photorealistic Portraits & Continuity Sheets",
    nsfwRequired: false,
    source: "civitai",
    query: "realism skin detail",
    modelType: "LORA",
    baseModel: "ZImageTurbo",
    sort: "Most Downloaded",
    nsfwFilter: "sfw",
    recommendedWeight: 0.75,
    notes: "Directly compatible with Apple Silicon MLX Z-Image-Turbo (`mflux --lora`).",
  },
  {
    id: "pack-wan-ltx-motion",
    title: "Wan 2.2 & LTX-2.3 Video Motion LoRAs",
    subtitle: "Camera orbit, fight choreography, cloak physics, fire sparks & fluid motion adapters",
    useCase: "Video-to-Video & Motion Control",
    nsfwRequired: false,
    source: "civitai",
    query: "motion camera",
    modelType: "LORA",
    baseModel: "Wan Video",
    sort: "Most Downloaded",
    nsfwFilter: "sfw",
    recommendedWeight: 0.8,
    notes: "Built for ComfyUI Pro Wan/LTX graphs and RTX 3090 video generation.",
  },
  {
    id: "pack-anime-pony-illustrious",
    title: "Anime & Stylized Series (Pony / Illustrious)",
    subtitle: "High-contrast theatrical anime shading, expressive eyes & clean linework",
    useCase: "Animated Series & Stylized Shorts",
    nsfwRequired: false,
    source: "civitai",
    query: "anime style",
    modelType: "LORA",
    baseModel: "Illustrious",
    sort: "Most Downloaded",
    nsfwFilter: "sfw",
    recommendedWeight: 0.85,
    notes: "Use trigger words in prompt DNA for consistent multi-episode anime look.",
  },
  {
    id: "pack-upscalers-openmodeldb",
    title: "4K Upscalers & Face Restoration (OpenModelDB)",
    subtitle: "4x-UltraSharp, RealESRGAN, skin detail DAT2 & film-grain preserving upscalers",
    useCase: "4K Finishing & Remastering",
    nsfwRequired: false,
    source: "openmodeldb",
    query: "UltraSharp",
    modelType: "Upscaler",
    baseModel: "ALL",
    sort: "Most Downloaded",
    nsfwFilter: "sfw",
    recommendedWeight: 1.0,
    notes: "Drop directly into ComfyUI `models/upscale_models` for 4K mastering.",
  },
  {
    id: "pack-18plus-boudoir-realism",
    title: "18+ Uncensored Anatomy & Boudoir Realism",
    subtitle: "Natural anatomy, chiaroscuro studio boudoir & uncensored Flux / SDXL LoRAs",
    useCase: "18+ Adult Cinema & Uncensored Stills",
    nsfwRequired: true,
    source: "civitai",
    query: "nsfw realistic anatomy",
    modelType: "LORA",
    baseModel: "Flux.1 D",
    sort: "Most Downloaded",
    nsfwFilter: "nsfw_only",
    recommendedWeight: 0.8,
    notes: "Requires 18+ Age Verification. Strictly fictional adult subjects only.",
  },
  {
    id: "pack-18plus-video-pony",
    title: "18+ Adult Video & Pony / Wan Uncensored LoRAs",
    subtitle: "Uncensored Wan Video / LTX / Pony motion and character LoRAs from Civitai",
    useCase: "18+ Uncensored Video Generation",
    nsfwRequired: true,
    source: "civitai",
    query: "nsfw",
    modelType: "LORA",
    baseModel: "Wan Video",
    sort: "Most Downloaded",
    nsfwFilter: "nsfw_only",
    recommendedWeight: 0.85,
    notes: "Requires 18+ Age Verification. Add CIVITAI_API_KEY in Settings if gated files require auth.",
  },
];
