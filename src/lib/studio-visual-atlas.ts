export interface StudioPlaceSpec {
  id: string;
  name: string;
  era: string;
  tagline: string;
  r2Key: string;
  videoR2Key?: string;
  motionClass: string;
  recommendedLens: string;
  colorGradeId: string;
  atmospherePrompt: string;
  accentHex: string;
}

export interface StudioContentTypeSpec {
  id: string;
  name: string;
  badge: string;
  aspect: string;
  tagline: string;
  r2Key: string;
  videoR2Key?: string;
  motionClass: string;
  hudKind?: "eq" | "sheen" | "split" | "hud" | "pulse";
  localStage: string;
  cloudTab: string;
  openWizard?: boolean;
  accentHex: string;
}

export interface WizardPresetVisualSpec {
  r2Key: string;
  videoR2Key?: string;
  motionClass: string;
  hudLabel: string;
}

export interface CameraMoveAnimSpec {
  motionClass: string;
  hudLabel: string;
  samplePlaceId: string;
}

export const STUDIO_PLACES: StudioPlaceSpec[] = [
  {
    id: "gondolin",
    name: "Gondolin — Hidden Marble Citadel",
    era: "First Age · Beleriand",
    tagline: "Seven-gated white marble city ringed by the Encircling Mountains.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/gondolin.jpg",
    motionClass: "mt-anim-crane",
    recommendedLens: "35mm Anamorphic",
    colorGradeId: "valinor_gold",
    atmospherePrompt: "White alabaster towers and terraced fountains catching dawn mist beneath eagle-guarded peaks of Gondolin.",
    accentHex: "#D97706",
  },
  {
    id: "nargothrond",
    name: "Nargothrond — Burning Stone Bridge",
    era: "First Age · River Narog",
    tagline: "Subterranean dwarven bridge arched across roaring gorge waters and dragon fire.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/nargothrond.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-push",
    recommendedLens: "50mm Cooke S4",
    colorGradeId: "chiaroscuro_amber",
    atmospherePrompt: "Granite carved stone bridge spanning dark echoing rapids while crimson torchlight and dragon-smoke billow from the deep gates of Nargothrond.",
    accentHex: "#C24127",
  },
  {
    id: "angband",
    name: "Angband — Iron Gates & Volcanic Ash",
    era: "First Age · Thangorodrim",
    tagline: "Colossal iron fortification beneath smoking volcanic spires and slag-choked plains.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/angband.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-ember",
    recommendedLens: "24mm Wide Anamorphic",
    colorGradeId: "bleach_bypass",
    atmospherePrompt: "Towering soot-stained iron Bastion of Angband under swirling ash clouds and deep furnace glow from Thangorodrim.",
    accentHex: "#B91C1C",
  },
  {
    id: "doriath",
    name: "Doriath — Starlit Enchanted Forest",
    era: "First Age · Menegroth",
    tagline: "Ancient beechwoods veiled in the Girdle of Melian under silver-blue starlight.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/doriath.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_01_doriath_starlight.mp4",
    motionClass: "mt-anim-pan",
    recommendedLens: "35mm Vintage Anamorphic",
    colorGradeId: "kodak_2383",
    atmospherePrompt: "Moonlit silver-leaved beech glades of Doriath with floating forest mist, soft teal shadows, and warm starlight beams.",
    accentHex: "#15803D",
  },
  {
    id: "numenor",
    name: "Númenor — Golden Island Harbor",
    era: "Second Age · Armenelos",
    tagline: "Sun-drenched imperial colonnades, white-sailed ships, and coastal marble stairs.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/numenor.jpg",
    motionClass: "mt-anim-pan",
    recommendedLens: "50mm Large Format",
    colorGradeId: "valinor_gold",
    atmospherePrompt: "Sweeping golden harbor of Númenor at sunset with limestone sea-walls, moored swan-prowed galleys, and salt spray.",
    accentHex: "#B45309",
  },
  {
    id: "helcaraxe",
    name: "Helcaraxë — Grinding Glacial Ice",
    era: "Elder Days · Northern Sea",
    tagline: "Treacherous jagged ice-floes, biting blue frost winds, and starlit abyssal cliffs.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/helcaraxe.jpg",
    motionClass: "mt-anim-orbit",
    recommendedLens: "28mm Zeiss Master",
    colorGradeId: "cyber_teal_crimson",
    atmospherePrompt: "Towering translucent blue sea-ice ridges of the Helcaraxë shrouded in freezing gale spindrift and cold pale dawn light.",
    accentHex: "#0284C7",
  },
  {
    id: "valinor_silmarils",
    name: "Valinor — Sanctum of the Silmarils",
    era: "Timeless · Undying Lands",
    tagline: "Three living jewels of unmarred light resting inside obsidian-and-gold reliquaries.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/silmarils.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_03_iron_crown_silmarils.mp4",
    motionClass: "mt-anim-sheen",
    recommendedLens: "85mm Portrait Prime",
    colorGradeId: "valinor_gold",
    atmospherePrompt: "Luminous crystal Silmarils radiating pure liquid silver-gold light across a carved Valinor marble sanctuary.",
    accentHex: "#D97706",
  },
  {
    id: "iron_crown",
    name: "Throne of the Iron Crown",
    era: "First Age · Utmost Hall",
    tagline: "Vaulted obsidian throne room lit by volcanic fissures and iron braziers.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/iron_crown.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_04_theft_of_silmaril.mp4",
    motionClass: "mt-anim-push",
    recommendedLens: "24mm Anamorphic",
    colorGradeId: "bleach_bypass",
    atmospherePrompt: "Cavernous iron hall dominated by a jagged iron crown gleaming faintly in crimson hearth-shadow and rising sparks.",
    accentHex: "#9333EA",
  },
  {
    id: "gates_of_duel",
    name: "Ringil — Starlit Duel Arena",
    era: "First Age · Challenge at Dawn",
    tagline: "Cinder-strewn basalt battleground where sapphire blade light clashes against darkness.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/ringil.jpg",
    motionClass: "mt-anim-orbit",
    recommendedLens: "65mm Cooke S4",
    colorGradeId: "chiaroscuro_amber",
    atmospherePrompt: "Ash-churned duel arena lit by cold ice-blue sword-glint and burning obsidian cracks under storm clouds.",
    accentHex: "#2563EB",
  },
];

export const STUDIO_CONTENT_TYPES: StudioContentTypeSpec[] = [
  {
    id: "feature_movie_scene",
    name: "Feature Movie Scene (C++ 3D + V2V)",
    badge: "C++ 3D + V2V Cinema",
    aspect: "2.39:1",
    tagline: "Deterministic C++ 3D blocking, depth passes & V2V transformation on dual GPUs.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/motion_guides/turin-glaurung-60s/kf_04.png",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-push",
    hudKind: "hud",
    localStage: "motion_guide",
    cloudTab: "motion_guide",
    openWizard: true,
    accentHex: "#C24127",
  },
  {
    id: "animated_series",
    name: "Book-to-Series Episodes",
    badge: "2.39:1 Book-to-Series",
    aspect: "16:9",
    tagline: "Multi-chapter script breakdown, locked Character Canon & 180+ shot storyboards.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/doriath.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_01_doriath_starlight.mp4",
    motionClass: "mt-anim-pan",
    localStage: "storyboard",
    cloudTab: "storyboard",
    accentHex: "#15803D",
  },
  {
    id: "music_video",
    name: "AI Music Video (112 BPM Beat-Sync)",
    badge: "112 BPM Beat-Synced",
    aspect: "16:9",
    tagline: "RAVNIR-style Viking & dark fantasy tracks cut to musical drops with Suno v5 & Lyria.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_FeanorVsFingolfin_KUW.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_03_iron_crown_silmarils.mp4",
    motionClass: "mt-anim-ember",
    hudKind: "eq",
    localStage: "cinema_studio",
    cloudTab: "cinema_studio",
    accentHex: "#D97706",
  },
  {
    id: "explainer_doc",
    name: "Mythic Explainer & Documentary",
    badge: "22-Min Lore & Foley",
    aspect: "16:9",
    tagline: "Rich illustrated chapters, Kokoro/ElevenLabs narration & -14 LUFS orchestral ducking.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/doc1_galadriel_A.jpg",
    motionClass: "mt-anim-crane",
    localStage: "explainers",
    cloudTab: "explainers",
    accentHex: "#8A5E10",
  },
  {
    id: "viral_short_9x16",
    name: "Viral 9:16 Hook Shorts & Reels",
    badge: "9:16 Hook Short",
    aspect: "9:16",
    tagline: "3-second visual hooks, safe-zone captions & high-retention vertical motion edits.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_Morgoth_yaS.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_04_theft_of_silmaril.mp4",
    motionClass: "mt-anim-snap",
    localStage: "trends",
    cloudTab: "trends",
    accentHex: "#EC4899",
  },
  {
    id: "viral_trends_remix",
    name: "Viral Trends 1-Click Style Studio",
    badge: "18 Viral Style Remixes",
    aspect: "9:16",
    tagline: "Action Figure Blister Packs, Ghibli Stills, Bullet-Time & Earth-Zoom remixes.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/galadriel.jpg",
    motionClass: "mt-anim-sheen",
    hudKind: "sheen",
    localStage: "trends",
    cloudTab: "trends",
    accentHex: "#9333EA",
  },
  {
    id: "ab_showdown_lab",
    name: "Dual-GPU A/B Showdown Lab",
    badge: "Mac M5 Max vs RTX 3090",
    aspect: "16:9",
    tagline: "Side-by-side synced video & audio playback comparing MLX, Wan 2.1, LTX & MiniMax-H3.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/motion_guides/turin-glaurung-60s/kf_08.png",
    motionClass: "mt-anim-pan",
    hudKind: "split",
    localStage: "showdown",
    cloudTab: "showdown_embed",
    accentHex: "#0284C7",
  },
  {
    id: "sleep_ambient_loop",
    name: "3h Ambient World & Sleep Marathons",
    badge: "3h Seamless World Loop",
    aspect: "16:9",
    tagline: "Long-play rain, starlight & hearth atmosphere loops engineered for watch-time.",
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_SleepMarathon_LuJ.jpg",
    motionClass: "mt-anim-crane",
    hudKind: "pulse",
    localStage: "cinema_studio",
    cloudTab: "cinema_studio",
    accentHex: "#0D9488",
  },
];

export const WIZARD_PRESET_VISUALS: Record<string, WizardPresetVisualSpec> = {
  "preset-epic-cpp-ltx23-v2v": {
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/motion_guides/turin-glaurung-60s/kf_04.png",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-push",
    hudLabel: "C++ 3D DEPTH -> LTX V2V",
  },
  "preset-canon-comfy-pulid": {
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/glaurung.jpg",
    motionClass: "mt-anim-orbit",
    hudLabel: "PULID + CANON GUARD",
  },
  "preset-viral-short-20s": {
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_Morgoth_yaS.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_04_theft_of_silmaril.mp4",
    motionClass: "mt-anim-snap",
    hudLabel: "9:16 VIRAL HOOK",
  },
  "preset-rtx3090-h3-explainer": {
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/doc1_galadriel_A.jpg",
    motionClass: "mt-anim-crane",
    hudLabel: "FLUX + H3 + -14 LUFS",
  },
  "tolkien-cinema-master": {
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/motion_guides/turin-glaurung-60s/kf_04.png",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-push",
    hudLabel: "C++ 3D MASTER + V2V",
  },
  "ravnir-viking-mv": {
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_FeanorVsFingolfin_KUW.jpg",
    videoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_03_iron_crown_silmarils.mp4",
    motionClass: "mt-anim-ember",
    hudLabel: "112 BPM MUSIC VIDEO",
  },
  "rtx-minimax-hero": {
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/fingolfin.jpg",
    motionClass: "mt-anim-orbit",
    hudLabel: "RTX 3090 HERO AUDIO",
  },
  "explainer-hist-doc": {
    r2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/bridge4_gandalf_ring_A.jpg",
    motionClass: "mt-anim-pan",
    hudLabel: "NARRATED DOCUMENTARY",
  },
};

export const CAMERA_MOVE_ANIM_MAP: Record<string, CameraMoveAnimSpec> = {
  dolly_push: { motionClass: "mt-anim-push", hudLabel: "SLOW DOLLY PUSH-IN", samplePlaceId: "nargothrond" },
  slow_dolly_pull: { motionClass: "mt-anim-crane", hudLabel: "DOLLY PULL REVEAL", samplePlaceId: "gondolin" },
  dolly_pull: { motionClass: "mt-anim-crane", hudLabel: "RUNWAY DOLLY PULL", samplePlaceId: "numenor" },
  bullet_time: { motionClass: "mt-anim-orbit", hudLabel: "360° BULLET-TIME ORBIT", samplePlaceId: "gates_of_duel" },
  arc_reveal: { motionClass: "mt-anim-orbit", hudLabel: "ORBITAL ARC REVEAL", samplePlaceId: "valinor_silmarils" },
  cosmic_earth_zoom: { motionClass: "mt-anim-earthzoom", hudLabel: "COSMIC HYPER-ZOOM", samplePlaceId: "angband" },
  fpv_dive: { motionClass: "mt-anim-fpv", hudLabel: "FPV GAP DIVE", samplePlaceId: "helcaraxe" },
  crash_zoom_in: { motionClass: "mt-anim-snap", hudLabel: "CRASH ZOOM SNAP", samplePlaceId: "iron_crown" },
  handheld_combat: { motionClass: "mt-anim-snap", hudLabel: "HANDHELD COMBAT", samplePlaceId: "angband" },
  pov_handheld: { motionClass: "mt-anim-pan", hudLabel: "FIRST-PERSON POV", samplePlaceId: "nargothrond" },
  jib_crane_up: { motionClass: "mt-anim-crane", hudLabel: "JIB CRANE RISE", samplePlaceId: "gondolin" },
  low_tracking: { motionClass: "mt-anim-pan", hudLabel: "LOW TRACKING GLIDE", samplePlaceId: "doriath" },
  static_tripod: { motionClass: "mt-anim-sheen", hudLabel: "LOCKED TRIPOD FRAME", samplePlaceId: "valinor_silmarils" },
};

export function cloudR2Url(r2Key?: string): string {
  if (!r2Key) return "";
  return `/api/r2/object/${encodeURI(r2Key)}`;
}

export function localStudioMediaUrl(r2Key?: string): string {
  if (!r2Key) return "";
  return `/api/media/${r2Key.split("/").map(encodeURIComponent).join("/")}`;
}
