// Shared MovieTime Studio catalogs re-exported directly for Cloud Studio Workers (zero duplication).
export {
  EXTERNAL_MODELS,
  HIGGSFIELD_CAMERA_MOVES,
  CAMERA_BODIES,
  LENS_FAMILIES,
  FOCAL_LENGTHS,
  APERTURES,
  COLOR_GRADES,
  INDUSTRY_WORKFLOW_RECIPES,
  findExternalModel,
  compileCinemaPayload,
  type ExternalModelSpec,
  type CameraMovePreset,
  type WorkflowRecipe,
} from "../../src/lib/external-models";

export {
  MODEL_REPOSITORIES,
  CURATED_LORA_PACKS,
  nsfwLevelToLabel,
  type NsfwFilterMode,
  type ModelHubSource,
  type RemoteModelItem,
} from "../../src/lib/lora-registry";

export {
  CHANNEL_ARCHETYPES,
  VIDEO_FORMATS,
  MUSIC_VIDEO_STYLES,
} from "../../src/lib/channel-blueprints";

export {
  PRODUCTION_FORMAT_OPTIONS,
  VIDEO_ENGINE_OPTIONS,
  CPP_PROMPT_TEMPLATES,
} from "../../src/lib/cpp-motion-guide";

export {
  VIRAL_TRENDS,
  TREND_CATEGORIES,
  compileViralTrend,
  cloneTrendFromDescription,
  type ViralTrendTemplate,
  type CompiledTrendPackage,
  type TrendCategory,
  type TrendModality,
  type TrendLifecycle,
  type TrendSlotField,
} from "../../src/lib/viral-trends";

export {
  STUDIO_PLACES,
  STUDIO_CONTENT_TYPES,
  WIZARD_PRESET_VISUALS,
  CAMERA_MOVE_ANIM_MAP,
  cloudR2Url,
  localStudioMediaUrl,
  type StudioPlaceSpec,
  type StudioContentTypeSpec,
  type WizardPresetVisualSpec,
  type CameraMoveAnimSpec,
} from "../../src/lib/studio-visual-atlas";

export const HARD_SAFETY_BLOCK_RE =
  /\b(underage|minor|child|kid|teen|loli|shota|csam|non[\s-]?consensual|rape|incest|bestiality|zoophilia|snuff|gore|suicide|self[\s-]?harm|terrorism|bomb|bioweapon)\b/i;

export interface CloudComfyWorkflow {
  id: string;
  name: string;
  targetBackend: "nvidia_cuda" | "apple_mlx_mps" | "any";
  description: string;
  baseModel: string;
  params: {
    width: number;
    height: number;
    frames: number;
    steps: number;
    cfg: number;
    denoise: number;
    controlNetWeight: number;
    sampler: string;
    loraWeight: number;
  };
  nodes: Array<{ id: string; title: string; classType: string; role: string }>;
}

export const COMFYUI_CLOUD_WORKFLOWS: CloudComfyWorkflow[] = [
  {
    id: "flux_depth_cinema",
    name: "FLUX.1-dev + Depth ControlNet (65mm Keyframe Pipeline)",
    targetBackend: "nvidia_cuda",
    description: "Feeds C++ 3D Z-buffer depth map + project Character LoRAs into FLUX.1-dev FP8 for locked blocking & lighting.",
    baseModel: "black-forest-labs/FLUX.1-dev",
    params: { width: 1280, height: 720, frames: 1, steps: 26, cfg: 3.5, denoise: 1.0, controlNetWeight: 0.78, sampler: "euler", loraWeight: 0.85 },
    nodes: [
      { id: "1", title: "Load FLUX.1-dev Checkpoint", classType: "CheckpointLoaderSimple", role: "Base 12B FP8 Diffusion" },
      { id: "2", title: "Stack Active Project LoRAs", classType: "LoraLoaderStack", role: "Character & Atmosphere LoRAs" },
      { id: "3", title: "CLIP Cinema Text Encode", classType: "CLIPTextEncodeFlux", role: "Optics + Trigger Prompt" },
      { id: "4", title: "C++ Depth ControlNet Apply", classType: "ControlNetApplyAdvanced", role: "Camera & Actor Locking" },
      { id: "5", title: "KSampler + VAE Decode", classType: "KSampler", role: "26-Step Master Output" },
    ],
  },
  {
    id: "ltx23_v2v_lora",
    name: "LTX-2.3 Union IC-LoRA V2V + Depth (Mac MLX / RTX 3090)",
    targetBackend: "any",
    description: "Animates master keyframes + C++ 3D motion guides with secondary cloth physics and zero polygon leakage.",
    baseModel: "dgrauet/ltx-2.3-mlx-q4 / Lightricks/LTX-Video-0.9.7-distilled",
    params: { width: 896, height: 512, frames: 97, steps: 8, cfg: 3.0, denoise: 0.72, controlNetWeight: 0.70, sampler: "lcm", loraWeight: 0.80 },
    nodes: [
      { id: "1", title: "Load LTX-2.3 Motion Model", classType: "LTXLoader", role: "Temporal Video Backbone" },
      { id: "2", title: "Union Depth IC-LoRA Conditioning", classType: "LTXICLoraDepth", role: "C++ 3D Motion Lock" },
      { id: "3", title: "Keyframe Reference Inject", classType: "ImageToVideoCond", role: "Character Identity Lock" },
      { id: "4", title: "8-Step Temporal Denoiser", classType: "LTXSampler", role: "24fps Smooth Cinema Motion" },
    ],
  },
  {
    id: "wan21_i2v_upscale",
    name: "Wan 2.1 14B 720p I2V + RIFE 60fps & Upscale",
    targetBackend: "nvidia_cuda",
    description: "Heavy 24 GB CUDA hero pipeline combining Wan 2.1 14B motion fidelity with optical interpolation.",
    baseModel: "Wan-AI/Wan2.1-I2V-14B-720P-Diffusers",
    params: { width: 1280, height: 720, frames: 81, steps: 24, cfg: 5.0, denoise: 0.85, controlNetWeight: 0.65, sampler: "uni_pc", loraWeight: 0.75 },
    nodes: [
      { id: "1", title: "Load Wan 2.1 14B I2V", classType: "WanModelLoader", role: "Hero Character Motion" },
      { id: "2", title: "LoRA Weight Stack", classType: "LoraLoaderStack", role: "Style & Physics LoRAs" },
      { id: "3", title: "Wan Image Conditioning", classType: "WanImageToVideo", role: "Start-Frame Identity" },
      { id: "4", title: "RIFE Optical Interpolation", classType: "RIFE_VFI", role: "Fluid Playback Smoothness" },
    ],
  },
  {
    id: "sdxl_pony_detailer",
    name: "Civitai LoRA Studio (Pony / Illustrious / SFW & 18+ Detailer)",
    targetBackend: "nvidia_cuda",
    description: "Multi-LoRA node graph with FaceDetailer + Skin Texture pass tailored for custom Civitai LoRA stacks.",
    baseModel: "Custom Civitai Checkpoint / SDXL / Illustrious",
    params: { width: 1024, height: 1024, frames: 1, steps: 28, cfg: 6.5, denoise: 0.45, controlNetWeight: 0.60, sampler: "dpmpp_2m_sde", loraWeight: 0.90 },
    nodes: [
      { id: "1", title: "Checkpoint Loader", classType: "CheckpointLoaderSimple", role: "SDXL / Illustrious / Pony" },
      { id: "2", title: "Active Civitai LoRA Stack", classType: "LoraLoaderStack", role: "Multi-LoRA Blending" },
      { id: "3", title: "Adetailer / FaceDetailer", classType: "FaceDetailer", role: "Sharp Eyes & Skin" },
      { id: "4", title: "4x-UltraSharp Upscaler", classType: "ImageUpscaleWithModel", role: "Final 2K Plate" },
    ],
  },
];

export interface CloudWorkflowPreset {
  id: string;
  name: string;
  tagline: string;
  builtin?: boolean;
  useCppMotionGuide: boolean;
  useComfyUiPro: boolean;
  targetEngine: string;
  productionFormat: string;
  defaultDurationSec: number;
  captionStyle: string;
  negativePrompt: string;
  cfg: number;
  controlWeight: number;
  previewR2Key?: string;
  previewVideoR2Key?: string;
  motionClass?: string;
}

export const DEFAULT_WORKFLOW_PRESETS: CloudWorkflowPreset[] = [
  {
    id: "tolkien-cinema-master",
    name: "Arda Cinema Master (C++ 3D Depth + LTX-2.3 MLX / RTX)",
    tagline: "Locked 2.39:1 blocking via C++ depth pass + character portraits + theater audio mix.",
    builtin: true,
    useCppMotionGuide: true,
    useComfyUiPro: true,
    targetEngine: "local_mlx_ltx23",
    productionFormat: "feature_movie_scene",
    defaultDurationSec: 60,
    captionStyle: "tolkien_gold",
    negativePrompt: "wings, blurry, morphing, extra limbs, text, watermark",
    cfg: 3.5,
    controlWeight: 0.72,
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/motion_guides/turin-glaurung-60s/kf_04.png",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-push",
  },
  {
    id: "ravnir-viking-mv",
    name: "RAVNIR Dark Viking Music Video (Beat-Synced Cuts)",
    tagline: "112 BPM drop-locked camera whip-pans, embers, runes & Suno v5 / Lyria 3.5 score.",
    builtin: true,
    useCppMotionGuide: false,
    useComfyUiPro: true,
    targetEngine: "higgsfield_cinema_4",
    productionFormat: "music_video",
    defaultDurationSec: 32,
    captionStyle: "none",
    negativePrompt: "modern clothing, neon plastic, bright daylight pop, watermark",
    cfg: 4.5,
    controlWeight: 0.65,
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_FeanorVsFingolfin_KUW.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_03_iron_crown_silmarils.mp4",
    motionClass: "mt-anim-ember",
  },
  {
    id: "rtx-minimax-hero",
    name: "RTX 3090 Hero Acting + Native 32kHz Audio (MiniMax-H3)",
    tagline: "FLUX.1-dev master keyframe -> MiniMax-H3 Q4_K GGUF with synchronized speech & foley.",
    builtin: true,
    useCppMotionGuide: false,
    useComfyUiPro: true,
    targetEngine: "rtx_minimax_h3",
    productionFormat: "animated_series",
    defaultDurationSec: 15,
    captionStyle: "tolkien_gold",
    negativePrompt: "static face, lip desync, low contrast, watermark",
    cfg: 5.0,
    controlWeight: 0.75,
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/fingolfin.jpg",
    motionClass: "mt-anim-orbit",
  },
  {
    id: "explainer-hist-doc",
    name: "Historical / Mythic Documentary Explainer (9:16 + 16:9)",
    tagline: "Z-Image archival plates + LTX motion + Deep neural British baritone narration.",
    builtin: true,
    useCppMotionGuide: false,
    useComfyUiPro: false,
    targetEngine: "local_mlx_ltx23",
    productionFormat: "explainer_documentary",
    defaultDurationSec: 45,
    captionStyle: "clean_serif",
    negativePrompt: "cartoonish, low detail, warped hands, text overlay",
    cfg: 3.5,
    controlWeight: 0.60,
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/doc1_galadriel_A.jpg",
    motionClass: "mt-anim-crane",
  },
];
