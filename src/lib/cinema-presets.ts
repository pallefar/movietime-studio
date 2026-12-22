export interface HiggsfieldCameraPreset {
  id: string;
  name: string;
  category: string;
  focalMm: number;
  intensity: number;
  vector: string;
  prompt: string;
}

export interface LocalModelBenchmark {
  id: string;
  name: string;
  kind: "image" | "video";
  backend: "nvidia_cuda" | "apple_mlx_mps" | "any";
  vramGb: number;
  avgSec: number;
  cloudEquivalentUsd: number;
  bestFor: string;
}

export const ERA_GUARDRAIL_SUFFIX =
  "authentic First Age forged iron, rough stone, timber, wool and woven linen, " +
  "photorealistic natural atmospheric cinema photography, completely wordless with " +
  "no glass sash windows, no modern railings, no contemporary clothing, no text, no subtitles, no watermarks";

export const HIGGSFIELD_CAMERA_PRESETS: HiggsfieldCameraPreset[] = [
  { id: "slow_push_in", name: "Slow Push-In", category: "Dialogue & Drama", focalMm: 50, intensity: 4, vector: "Steady rectilinear push", prompt: "Slow measured rectilinear dolly push-in, 50mm anamorphic lens, subtle depth separation, natural micro-expressions" },
  { id: "anamorphic_dolly_zoom", name: "Anamorphic Dolly Zoom", category: "Tension & Dread", focalMm: 35, intensity: 6, vector: "Vertigo counter-zoom reveal", prompt: "Dramatic 35mm anamorphic dolly-zoom tension shift locking subject sharp while background subtly compresses" },
  { id: "fpv_raven_dive", name: "FPV Raven Dive", category: "Epic Vista", focalMm: 16, intensity: 8, vector: "Sweeping aerial descent", prompt: "Sweeping 16mm wide aerial descent gliding smoothly through mist over ancient mountain fortress arches" },
  { id: "hero_low_push", name: "Hero Low-Angle Push", category: "Heroic Action", focalMm: 24, intensity: 6, vector: "Low heroic upward push", prompt: "Low-angle heroic 24mm push elevating armored silhouette against stormy volumetric light shafts" },
  { id: "orbit_arc_360", name: "360° Climax Orbit", category: "Duel & Confrontation", focalMm: 35, intensity: 7, vector: "Curved steadicam arc", prompt: "Controlled curved orbital arc moving smoothly around central combatants with billowing cloaks and rising sparks" },
  { id: "cathedral_crane_up", name: "Cathedral Crane Ascent", category: "Scale Reveal", focalMm: 24, intensity: 5, vector: "Vertical crane reveal", prompt: "Majestic vertical crane rise revealing towering underground Elven stone halls lit by golden hanging lamps" },
  { id: "intimate_85mm_dof", name: "85mm Shallow-DOF", category: "Character Soul", focalMm: 85, intensity: 3, vector: "Locked intimate portrait", prompt: "Locked-off 85mm telephoto cinema portrait with creamy background bokeh, gentle breathing and eye glint" },
  { id: "handheld_battle", name: "Handheld Clash", category: "War & Siege", focalMm: 35, intensity: 8, vector: "Tactile combat energy", prompt: "Tactile subtle handheld combat energy tracking steel clash amidst drifting battle smoke and ash" },
  { id: "ember_parallax_25d", name: "2.5D Ember Tableau", category: "Tier-3 Fast (<2s)", focalMm: 24, intensity: 2, vector: "Crisp 1080p parallax", prompt: "Monumental wide painted-cinema tableau with slow parallax drift and warm rising embers, zero warping" },
  { id: "slow_pull_out", name: "Tragic Pull-Out", category: "Isolation & Doom", focalMm: 35, intensity: 4, vector: "Slow widening retreat", prompt: "Slow mournful pull-back revealing lone figure dwarfed inside vast snow-swept northern ruins" },
  { id: "torchlit_over_shoulder", name: "Torchlit Over-Shoulder", category: "Council & Oath", focalMm: 50, intensity: 4, vector: "Warm dialogue push", prompt: "Over-the-shoulder 50mm dialogue framing bathed in warm wavering torchlight and crisp eye contact" },
  { id: "starlight_crown_reveal", name: "Silmaril Starlight", category: "Mythic Wonder", focalMm: 50, intensity: 4, vector: "Halo luminous push", prompt: "Poetic slow push into pure starlight halo reflecting on hammered silver armor and serene eyes" },
];

export const LOCAL_MODEL_BENCHMARKS: LocalModelBenchmark[] = [
  { id: "Tongyi-MAI/Z-Image-Turbo", name: "Z-Image-Turbo (8-Step)", kind: "image", backend: "any", vramGb: 10, avgSec: 6.4, cloudEquivalentUsd: 0.04, bestFor: "Fast 1024×576 keyframes & Mac M5 / RTX Co-Render" },
  { id: "black-forest-labs/FLUX.1-dev", name: "FLUX.1-dev Master (20-Step)", kind: "image", backend: "nvidia_cuda", vramGb: 20, avgSec: 38.1, cloudEquivalentUsd: 0.05, bestFor: "1280×720 Hero plates & Explainer scenes" },
  { id: "Lightricks/LTX-Video-0.9.7-distilled", name: "LTX-Video 0.9.7 Distilled", kind: "video", backend: "nvidia_cuda", vramGb: 16, avgSec: 36.2, cloudEquivalentUsd: 0.35, bestFor: "High-throughput 896×512 RTX 3090 I2V" },
  { id: "dgrauet/ltx-2.3-mlx-q4", name: "LTX-2.3 MLX Q4 Native", kind: "video", backend: "apple_mlx_mps", vramGb: 24, avgSec: 68.1, cloudEquivalentUsd: 0.35, bestFor: "Silent Mac M5 Max co-rendered video beats" },
  { id: "unsloth/MiniMax-H3-GGUF", name: "MiniMax-H3 Q4_K GGUF Hero", kind: "video", backend: "nvidia_cuda", vramGb: 22, avgSec: 164.1, cloudEquivalentUsd: 0.45, bestFor: "Hero character drama & creature close-ups" },
];

export const PRODUCTION_PROFILES = [
  { id: "cinema_hybrid", name: "Tiered Cinema Hybrid (3.3× Faster)", summary: "25% FLUX+H3 Hero · 50% Dual-GPU LTX · 25% 1080p 2.5D", estHours: 2.77, savingsUsd: 52.4 },
  { id: "dual_gpu_fast", name: "Dual-GPU Co-Render Turbo", summary: "Z-Image-Turbo + CUDA LTX 0.9.7 & Apple LTX 2.3 Parallel", estHours: 2.1, savingsUsd: 48.0 },
  { id: "mlx_native", name: "Apple Silicon MLX Solo", summary: "100% MacBook M5 Max Z-Image + LTX-2.3 MLX + 2.5D", estHours: 3.8, savingsUsd: 46.5 },
  { id: "flux_h3_master", name: "Master Explainer Flagship", summary: "1280×720 FLUX.1-dev + MiniMax-H3 Q4_K GGUF", estHours: 5.4, savingsUsd: 64.0 },
] as const;

export function compileCinemaShotPrompt(opts: {
  subject: string;
  cameraPresetId: string;
  focalMm?: number;
  intensity?: number;
  characterDna?: string;
  eraGuardrail?: boolean;
}): string {
  const preset = HIGGSFIELD_CAMERA_PRESETS.find((p) => p.id === opts.cameraPresetId) || HIGGSFIELD_CAMERA_PRESETS[0];
  const focal = Math.max(14, Math.min(135, opts.focalMm || preset.focalMm));
  const intensity = Math.max(1, Math.min(10, opts.intensity || preset.intensity));
  const safeTone = intensity <= 6
    ? "rock-steady anatomy, smooth natural micro-motion, zero morphing"
    : "controlled kinetic action, crisp silhouette preservation, <=3.5s beat cap";
  const parts = [
    `Epic live-action mythic fantasy cinema shot (${focal}mm anamorphic lens, motion intensity ${intensity}/10).`,
    `${preset.prompt}.`,
    opts.subject.trim(),
  ];
  if (opts.characterDna?.trim()) {
    parts.push(`Locked Character Continuity: ${opts.characterDna.trim()}.`);
  }
  parts.push(safeTone + ".");
  if (opts.eraGuardrail !== false) {
    parts.push(ERA_GUARDRAIL_SUFFIX + ".");
  }
  return parts.filter(Boolean).join(" ");
}
