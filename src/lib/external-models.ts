export type ExternalProviderId =
  | "fal"
  | "replicate"
  | "gemini"
  | "openai"
  | "runway"
  | "kling"
  | "luma"
  | "higgsfield"
  | "minimax"
  | "elevenlabs"
  | "suno"
  | "local_mlx"
  | "local_rtx"
  | "local_edge_tts";

export type ModelModality = "video" | "image" | "music" | "voice" | "lipsync";

export type ParamInputKind =
  | "slider"
  | "number"
  | "select"
  | "toggle"
  | "text"
  | "textarea"
  | "image_ref"
  | "multi_image_ref"
  | "audio_ref"
  | "video_ref";

export interface ModelParamSpec {
  key: string;
  label: string;
  kind: ParamInputKind;
  description: string;
  default: string | number | boolean | string[];
  min?: number;
  max?: number;
  step?: number;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  group?: "core" | "camera" | "continuity" | "audio" | "advanced";
}

export interface ExternalModelSpec {
  id: string;
  name: string;
  vendor: string;
  modality: ModelModality;
  provider: ExternalProviderId;
  fallbackProvider?: ExternalProviderId;
  endpointId: string;
  directEndpointId?: string;
  tagline: string;
  badge: string;
  costEstimate: string;
  supportsAudio?: boolean;
  supportsBookendFrames?: boolean;
  maxReferenceImages?: number;
  params: ModelParamSpec[];
}

export interface CameraBodySpec {
  id: string;
  label: string;
  promptSnippet: string;
}

export interface LensFamilySpec {
  id: string;
  label: string;
  promptSnippet: string;
}

export interface CameraMovePreset {
  id: string;
  name: string;
  category: "Action" | "Narrative" | "Hero" | "Aerial";
  description: string;
  promptCue: string;
  higgsfieldToken: string;
}

export interface ColorGradeSpec {
  id: string;
  label: string;
  promptSnippet: string;
}

export interface WorkflowRecipe {
  id: string;
  name: string;
  sourcePlatform: string;
  tagline: string;
  description: string;
  format: string;
  imageModelId: string;
  videoModelId: string;
  musicModelId: string;
  voiceModelId: string;
  defaultCameraBody: string;
  defaultLens: string;
  defaultFocalMm: string;
  defaultAperture: string;
  defaultGrade: string;
  defaultMoveId: string;
  samplePrompt: string;
  negativePrompt: string;
  defaultParams: Record<string, string | number | boolean | string[]>;
  captionStyle: "cinema" | "viral_yellow" | "tolkien_gold" | "bold_box";
  controlWeight: number;
  cfg: number;
}

export const CAMERA_BODIES: CameraBodySpec[] = [
  { id: "arri_alexa_65", label: "ARRI Alexa 65 IMAX", promptSnippet: "shot on ARRI Alexa 65 large-format 65mm digital cinema camera, extraordinary tonal latitude" },
  { id: "panavision_35mm", label: "Panavision 35mm Film", promptSnippet: "shot on Panavision Millennium XL2 35mm celluloid film, authentic silver halide grain and halation" },
  { id: "red_v_raptor", label: "RED V-Raptor 8K VV", promptSnippet: "shot on RED V-Raptor 8K VV digital cinema camera, razor-crisp micro-contrast" },
  { id: "sony_venice_2", label: "Sony VENICE 2", promptSnippet: "shot on Sony VENICE 2 full-frame cinema camera, clean dual-base ISO low-light shadows" },
  { id: "bolex_16mm", label: "Bolex 16mm Vintage", promptSnippet: "shot on vintage 16mm Kodak Vision3 celluloid film, organic texture and warm halation" },
  { id: "dv_camcorder", label: "90s DV Handcam", promptSnippet: "shot on authentic 1990s MiniDV handcam with raw handheld immediacy" },
];

export const LENS_FAMILIES: LensFamilySpec[] = [
  { id: "anamorphic", label: "Panavision C-Series Anamorphic", promptSnippet: "2.39:1 anamorphic glass, oval bokeh, subtle amber streak flares" },
  { id: "cooke_s4", label: "Cooke S4/i Warm Spherical", promptSnippet: "Cooke S4/i spherical prime lens, sculpted warm skin tones" },
  { id: "zeiss_master", label: "Zeiss Master Prime", promptSnippet: "Zeiss Master Prime optical glass, clinical sharpness with smooth roll-off" },
  { id: "vintage_helios", label: "Vintage Coated Swirl Glass", promptSnippet: "vintage modified cinema glass with expressive edge vignette and atmospheric flare" },
  { id: "macro_probe", label: "Laowa 24mm Probe Lens", promptSnippet: "macro cinema probe lens inches from foreground texture with deep perspective" },
];

export const FOCAL_LENGTHS: Array<{ id: string; label: string; promptSnippet: string }> = [
  { id: "14mm", label: "14mm Ultra-Wide", promptSnippet: "14mm ultra-wide lens exaggerating monumental architectural scale" },
  { id: "24mm", label: "24mm Wide Cinema", promptSnippet: "24mm wide-angle cinema framing with deep spatial context" },
  { id: "35mm", label: "35mm Classic Director", promptSnippet: "35mm cinema lens balancing environment and human presence" },
  { id: "50mm", label: "50mm Natural Human Eye", promptSnippet: "50mm prime lens with natural distortion-free framing" },
  { id: "85mm", label: "85mm Heroic Portrait", promptSnippet: "85mm telephoto portrait prime compressing fiery background bokeh" },
  { id: "135mm", label: "135mm Epic Telephoto", promptSnippet: "135mm telephoto lens isolating distant figure against roaring atmosphere" },
];

export const APERTURES: Array<{ id: string; label: string; promptSnippet: string }> = [
  { id: "f1_4", label: "f/1.4 Razor Shallow DOF", promptSnippet: "wide open at T/1.4 with creamy shallow depth of field" },
  { id: "f2_0", label: "f/2.0 Cinema Standard", promptSnippet: "at T/2.0 with crisp subject isolation and atmospheric foreground blur" },
  { id: "f4_0", label: "f/4.0 Ensemble Focus", promptSnippet: "at T/4.0 keeping subject and mid-ground architecture sharp" },
  { id: "f8_0", label: "f/8.0 Deep Vista", promptSnippet: "at T/8.0 deep focus capturing landscape to horizon" },
];

export const COLOR_GRADES: ColorGradeSpec[] = [
  { id: "chiaroscuro_amber", label: "Chiaroscuro Twilight & Ember", promptSnippet: "Alan Lee & Peter Jackson chiaroscuro twilight slate blue shadows vs molten firelight amber highlights" },
  { id: "kodak_2383", label: "Kodak 2383 Print LUT", promptSnippet: "rich Kodak 2383 theatrical film print contrast, deep blacks, warm highlight rolloff" },
  { id: "bleach_bypass", label: "Bleach Bypass Brutalism", promptSnippet: "gritty silver-retention bleach bypass look, desaturated slate iron with piercing highlights" },
  { id: "valinor_gold", label: "Gilded Mythic Gold", promptSnippet: "luminous golden-hour chiaroscuro, warm honey-gold rim light and velvet shadows" },
  { id: "neon_noir", label: "Cyber Noir Teal & Crimson", promptSnippet: "moody rain-slicked neon teal highlights against deep velvet crimson shadows" },
];

export const HIGGSFIELD_CAMERA_MOVES: CameraMovePreset[] = [
  { id: "dolly_push", name: "Slow Dolly Push-In", category: "Narrative", description: "Smooth weighted track inward toward subject emotion.", promptCue: "smooth weighted dolly push-in locking eyes with subject", higgsfieldToken: "DOLLY_IN" },
  { id: "dolly_pull", name: "Tragic Dolly Pullback", category: "Narrative", description: "Reveals overwhelming scale as camera retreats.", promptCue: "slow solemn dolly pullback revealing towering environmental scale", higgsfieldToken: "DOLLY_OUT" },
  { id: "crash_zoom_in", name: "Higgsfield Crash Zoom", category: "Action", description: "Snap high-velocity zoom straight into focal beat.", promptCue: "explosive optical crash zoom snapping onto focal target", higgsfieldToken: "CRASH_ZOOM_IN" },
  { id: "crash_zoom_out", name: "Reverse Crash Reveal", category: "Action", description: "Rapid pull revealing sudden threat behind subject.", promptCue: "sudden snap crash zoom-out revealing danger across the frame", higgsfieldToken: "CRASH_ZOOM_OUT" },
  { id: "bullet_time", name: "360 Bullet-Time Orbit", category: "Action", description: "Frozen mid-air spark/action peak while rig sweeps.", promptCue: "high-speed 180-degree bullet-time orbit freezing airborne sparks around leaping warrior", higgsfieldToken: "BULLET_TIME" },
  { id: "snorricam", name: "Snorricam Chest Mount", category: "Action", description: "Subject locked center while world whips violently.", promptCue: "body-mounted Snorricam rig keeping warrior chest locked while ground rushes past", higgsfieldToken: "SNORRICAM" },
  { id: "fpv_dive", name: "FPV Gorge Dive", category: "Aerial", description: "Aggressive banked dive sweeping past stonework & flames.", promptCue: "high-speed banking FPV aerial dive plunging past jagged cliffs and fire", higgsfieldToken: "FPV_DRONE" },
  { id: "jib_crane_up", name: "Technocrane Tower Rise", category: "Aerial", description: "Sweep from bridge stone up over colossal skyline.", promptCue: "sweeping 50-foot Technocrane boom ascending smoothly above burning fortress", higgsfieldToken: "CRANE_UP" },
  { id: "jib_crane_down", name: "Grand Pedestal Drop", category: "Aerial", description: "Descend from sky smoke down to eye-level duel.", promptCue: "majestic descending boom from smoky twilight sky down to bridge flagstones", higgsfieldToken: "CRANE_DOWN" },
  { id: "low_tracking", name: "Low-Angle Hero Steadicam", category: "Hero", description: "Boots-high tracking pace beside striding armored figure.", promptCue: "low-angle stabilized Steadicam gliding beside striding boots and billowing cloak", higgsfieldToken: "STEADICAM_LOW" },
  { id: "orbit_360", name: "360 Confrontation Orbit", category: "Hero", description: "Revolves smoothly around two facing antagonists.", promptCue: "continuous circular Steadicam orbit circling hero and colossus", higgsfieldToken: "ORBIT_LEFT" },
  { id: "arc_reveal", name: "Over-Shoulder Arc Reveal", category: "Hero", description: "Swings past foreground shoulder to reveal adversary.", promptCue: "arcing over-the-shoulder Steadicam swing revealing looming threat ahead", higgsfieldToken: "ARC_RIGHT" },
  { id: "whip_pan", name: "Kinetic Whip Pan Cut", category: "Action", description: "High-speed horizontal snap transferring momentum.", promptCue: "rapid kinetic whip pan snapping cleanly from attacker to impact point", higgsfieldToken: "WHIP_PAN" },
  { id: "handheld_combat", name: "Handheld Combat Tremor", category: "Action", description: "Visceral close-quarters battle weight & impact shake.", promptCue: "visceral handheld cinema camera with authentic heavy impact recoil", higgsfieldToken: "HANDHELD_ACTION" },
  { id: "dolly_zoom", name: "Vertigo Dolly Zoom", category: "Narrative", description: "Push in while zooming wide — hypnotic dread.", promptCue: "dizzying Hitchcock vertigo dolly-zoom compressing background flames behind frozen face", higgsfieldToken: "DOLLY_ZOOM" },
  { id: "dutch_tilt", name: "Dutch Roll Escalation", category: "Narrative", description: "Subtle 8-degree horizon tilt amplifying unease.", promptCue: "ominous slow creeping push-in with subtle 8-degree Dutch roll", higgsfieldToken: "DUTCH_ANGLE" },
  { id: "lateral_truck", name: "Lateral Parallax Truck", category: "Hero", description: "Pure side-scrolling track showcasing layers of smoke.", promptCue: "crisp lateral tracking truck gliding across ruined pillars and deep ash parallax", higgsfieldToken: "TRUCK_LEFT" },
  { id: "rack_focus", name: "Deep-to-Shallow Rack Focus", category: "Narrative", description: "Pull focus cleanly from foreground steel edge to eyes.", promptCue: "locked tripod frame shifting razor focus from foreground sword steel to fiery eyes", higgsfieldToken: "RACK_FOCUS" },
  { id: "macro_eye", name: "Extreme Pupil Macro", category: "Narrative", description: "Push into glowing iris reflection & scale texture.", promptCue: "hypnotic slow macro push-in resolving molten fire reflections inside reptilian iris", higgsfieldToken: "MACRO_EYE" },
  { id: "robo_arm", name: "Bolt Robot Arm Speed-Ramp", category: "Action", description: "Precision high-speed curved swing then slow-mo hover.", promptCue: "precision motion-control robot arm speed-ramping cleanly into slow-motion sparks", higgsfieldToken: "ROBO_ARM" },
  { id: "static_tripod", name: "Monolithic Static Lock", category: "Narrative", description: "Zero camera shake; all drama from lighting & actors.", promptCue: "rock-solid locked cinema tripod letting flame flicker and breath carry tension", higgsfieldToken: "STATIC" },
  { id: "worm_eye", name: "Colossus Worm-Eye Tilt", category: "Hero", description: "Ground-hugging upward tilt making creature massive.", promptCue: "ultra-low worm-eye tilt upward exaggerating towering dragon scale against sky", higgsfieldToken: "TILT_UP" },
  { id: "bird_eye", name: "God's-Eye Top-Down", category: "Aerial", description: "90-degree overhead shot reading tactical choreography.", promptCue: "vertical overhead top-down camera reading bridge geometry and circling combat", higgsfieldToken: "OVERHEAD" },
  { id: "hyperlapse_ash", name: "Cinematic Ember Push", category: "Aerial", description: "Steady atmospheric glide through dense drifting embers.", promptCue: "gliding volumetric push through layered foreground embers and billowing smoke", higgsfieldToken: "VOLUMETRIC_GLIDE" },
];

export const EXTERNAL_MODELS: ExternalModelSpec[] = [
  // ==================== VIDEO (14) ====================
  {
    id: "higgsfield-cinema-4",
    name: "Higgsfield Cinema Studio 4.0",
    vendor: "Higgsfield AI",
    modality: "video",
    provider: "higgsfield",
    fallbackProvider: "fal",
    endpointId: "v1/generations/cinema-studio",
    directEndpointId: "v1/generations/cinema-studio",
    tagline: "Virtual cinema rig with optical glass, aperture, camera moves, Soul ID lock & native sound",
    badge: "Cinema Rig · Soul ID",
    costEstimate: "$0.10–$0.35 / clip",
    supportsAudio: true,
    supportsBookendFrames: true,
    maxReferenceImages: 8,
    params: [
      { key: "duration_sec", label: "Duration (sec)", kind: "select", description: "Clip runtime", default: "5", options: [{ value: "5", label: "5s" }, { value: "10", label: "10s" }, { value: "15", label: "15s (Cinema 4)" }, { value: "30", label: "30s Long Take" }], group: "core" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Frame geometry", default: "16:9", options: [{ value: "16:9", label: "16:9 Widescreen" }, { value: "2.39:1", label: "2.39:1 Anamorphic" }, { value: "9:16", label: "9:16 Shorts/Reels" }, { value: "1:1", label: "1:1 Square" }], group: "core" },
      { key: "resolution", label: "Resolution", kind: "select", description: "Master render size", default: "1080p", options: [{ value: "720p", label: "720p Fast" }, { value: "1080p", label: "1080p Cinema" }, { value: "4k", label: "4K Upscaled" }], group: "core" },
      { key: "physics_strength", label: "Physics & Inertia Weight", kind: "slider", description: "Controls real cloth, spark gravity, and collision mass", default: 0.85, min: 0.1, max: 1.0, step: 0.05, group: "camera" },
      { key: "include_audio", label: "Native Synchronized Audio", kind: "toggle", description: "Generate ambient SFX, footsteps & room acoustics", default: true, group: "audio" },
      { key: "soul_id", label: "Soul ID Token (Optional)", kind: "text", description: "Saved Higgsfield Soul ID for facial identity persistence", default: "", placeholder: "soul_turin_dor_lomin", group: "continuity" },
      { key: "start_frame_url", label: "Start Keyframe (Optional)", kind: "image_ref", description: "Lock exact opening frame from project assets", default: "", group: "continuity" },
      { key: "end_frame_url", label: "End Frame Bookend (Optional)", kind: "image_ref", description: "Bridge trajectory cleanly to target ending composition", default: "", group: "continuity" },
      { key: "seed", label: "Seed (-1 = Random)", kind: "number", description: "Deterministic generation seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "veo-3-1",
    name: "Google Veo 3.1 (Standard)",
    vendor: "Google DeepMind",
    modality: "video",
    provider: "fal",
    fallbackProvider: "gemini",
    endpointId: "fal-ai/veo3.1/image-to-video",
    directEndpointId: "veo-3.1-generate-preview",
    tagline: "Industry benchmark physics, spoken dialogue + SFX audio sync & start/end frame morphing",
    badge: "Physics + Audio",
    costEstimate: "$0.40 / sec (with audio)",
    supportsAudio: true,
    supportsBookendFrames: true,
    maxReferenceImages: 3,
    params: [
      { key: "duration", label: "Duration", kind: "select", description: "Veo 3.1 output duration", default: "6s", options: [{ value: "4s", label: "4s" }, { value: "6s", label: "6s" }, { value: "8s", label: "8s" }], group: "core" },
      { key: "resolution", label: "Resolution", kind: "select", description: "Output resolution", default: "1080p", options: [{ value: "720p", label: "720p" }, { value: "1080p", label: "1080p Full HD" }, { value: "4k", label: "4K UHD" }], group: "core" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Frame proportions", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "9:16", label: "9:16 Vertical" }], group: "core" },
      { key: "generate_audio", label: "Generate Synchronized Audio", kind: "toggle", description: "Synthesize speech, Foley, and room ambience in-pass", default: true, group: "audio" },
      { key: "enhance_prompt", label: "Auto Prompt Expansion", kind: "toggle", description: "Let Veo expand optical & motion nuance", default: false, group: "advanced" },
      { key: "first_frame_url", label: "First Frame (I2V)", kind: "image_ref", description: "Opening keyframe anchor", default: "", group: "continuity" },
      { key: "last_frame_url", label: "Last Frame (Bridge)", kind: "image_ref", description: "Closing target frame for bookended transitions", default: "", group: "continuity" },
      { key: "reference_images", label: "Reference Images (Up to 3)", kind: "multi_image_ref", description: "Character/location references for multi-shot consistency", default: [], group: "continuity" },
      { key: "negative_prompt", label: "Negative Prompt", kind: "text", description: "Artifacts or traits to suppress", default: "wings, blurry, morphing faces, text overlays, watermark", group: "advanced" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: 2001, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "veo-3-1-fast",
    name: "Google Veo 3.1 Fast",
    vendor: "Google DeepMind",
    modality: "video",
    provider: "fal",
    fallbackProvider: "gemini",
    endpointId: "fal-ai/veo3.1/fast/image-to-video",
    directEndpointId: "veo-3.1-fast-generate-preview",
    tagline: "Rapid iteration Veo 3.1 variant with audio synthesis at lower latency & cost",
    badge: "Fast Iteration",
    costEstimate: "$0.15 / sec",
    supportsAudio: true,
    params: [
      { key: "duration", label: "Duration", kind: "select", description: "Clip length", default: "6s", options: [{ value: "4s", label: "4s" }, { value: "6s", label: "6s" }, { value: "8s", label: "8s" }], group: "core" },
      { key: "resolution", label: "Resolution", kind: "select", description: "Output resolution", default: "720p", options: [{ value: "720p", label: "720p" }, { value: "1080p", label: "1080p" }], group: "core" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Frame ratio", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "9:16", label: "9:16" }], group: "core" },
      { key: "generate_audio", label: "Generate Native Audio", kind: "toggle", description: "Include synthesized sound & dialogue", default: true, group: "audio" },
      { key: "first_frame_url", label: "Start Keyframe", kind: "image_ref", description: "Optional start frame", default: "", group: "continuity" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "seedance-2-5-pro",
    name: "ByteDance Seedance 2.5 Pro",
    vendor: "ByteDance",
    modality: "video",
    provider: "fal",
    endpointId: "bytedance/seedance-2.5/us/text-to-video",
    tagline: "Multi-shot director model with 4K option, multi-image/video references & spatial camera lock",
    badge: "Multi-Ref · 4K",
    costEstimate: "$0.18–$0.45 / clip",
    supportsAudio: true,
    maxReferenceImages: 9,
    params: [
      { key: "resolution", label: "Resolution", kind: "select", description: "Render tier", default: "1080p", options: [{ value: "480p", label: "480p Draft" }, { value: "720p", label: "720p HD" }, { value: "1080p", label: "1080p Pro" }, { value: "4k", label: "4K Master" }], group: "core" },
      { key: "duration", label: "Duration (sec)", kind: "select", description: "Take length", default: "5", options: [{ value: "5", label: "5s" }, { value: "10", label: "10s" }, { value: "15", label: "15s Extended" }], group: "core" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Frame geometry", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "21:9", label: "21:9 Scope" }, { value: "9:16", label: "9:16" }, { value: "1:1", label: "1:1" }], group: "core" },
      { key: "camera_fixed", label: "Lock Camera Rig", kind: "toggle", description: "Freeze tripod position unless prompt overrides", default: false, group: "camera" },
      { key: "include_audio", label: "Synchronized Audio", kind: "toggle", description: "Native ambient SFX & Foley", default: true, group: "audio" },
      { key: "reference_image_urls", label: "Reference Images", kind: "multi_image_ref", description: "Character/wardrobe/set lock images", default: [], group: "continuity" },
      { key: "reference_video_url", label: "Motion Guide Video (Optional)", kind: "video_ref", description: "C++ 3D motion/depth video conditioning", default: "", group: "continuity" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "kling-2-6-master",
    name: "Kling 2.6 / 2.1 Master",
    vendor: "Kuaishou",
    modality: "video",
    provider: "fal",
    fallbackProvider: "kling",
    endpointId: "fal-ai/kling-video/v2.1/pro/image-to-video",
    directEndpointId: "v1/videos/image2video",
    tagline: "Fluid athletic sword/combat dynamics, start-tail interpolation & 6-axis camera vectors",
    badge: "Action & Martial Arts",
    costEstimate: "$0.095 / sec",
    supportsBookendFrames: true,
    params: [
      { key: "duration", label: "Duration", kind: "select", description: "Clip duration", default: "5", options: [{ value: "5", label: "5s" }, { value: "10", label: "10s" }], group: "core" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Output aspect ratio", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "9:16", label: "9:16" }, { value: "1:1", label: "1:1" }], group: "core" },
      { key: "cfg_scale", label: "Prompt Adherence (CFG)", kind: "slider", description: "Higher follows prompt strictly; lower allows organic motion", default: 0.55, min: 0.1, max: 1.0, step: 0.05, group: "advanced" },
      { key: "image_url", label: "Start Keyframe", kind: "image_ref", description: "Opening plate image", default: "", group: "continuity" },
      { key: "tail_image_url", label: "Tail Keyframe (Optional)", kind: "image_ref", description: "End keyframe target for seamless cut bridges", default: "", group: "continuity" },
      { key: "negative_prompt", label: "Negative Prompt", kind: "text", description: "Unwanted artifacts", default: "blurry, morphing, distorted anatomy, text, watermark", group: "advanced" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "kling-elements",
    name: "Kling Elements (Multi-Character Lock)",
    vendor: "Kuaishou",
    modality: "video",
    provider: "fal",
    endpointId: "fal-ai/kling-video/v1.6/pro/elements",
    tagline: "Combine character + monster + set Element images inside a single choreographed shot",
    badge: "Character Continuity",
    costEstimate: "$0.48 / 5s clip",
    maxReferenceImages: 4,
    params: [
      { key: "duration", label: "Duration", kind: "select", description: "Clip length", default: "5", options: [{ value: "5", label: "5s" }, { value: "10", label: "10s" }], group: "core" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Frame ratio", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "9:16", label: "9:16" }, { value: "1:1", label: "1:1" }], group: "core" },
      { key: "cfg_scale", label: "CFG Scale", kind: "slider", description: "Prompt fidelity", default: 0.5, min: 0.1, max: 1.0, step: 0.05, group: "advanced" },
      { key: "input_image_urls", label: "Elements Images (2–4)", kind: "multi_image_ref", description: "Reference character sheets, dragon plate & set", default: [], group: "continuity" },
      { key: "negative_prompt", label: "Negative Prompt", kind: "text", description: "Exclusions", default: "wings, blurry, distorted limbs, text", group: "advanced" },
    ],
  },
  {
    id: "runway-gen4-5",
    name: "Runway Gen-4.5 / Gen-4 Turbo",
    vendor: "Runway",
    modality: "video",
    provider: "runway",
    fallbackProvider: "fal",
    endpointId: "v1/image_to_video",
    directEndpointId: "v1/image_to_video",
    tagline: "Crisp live-action cinema pacing, Act-One performance & Aleph video-to-video restyle",
    badge: "Live-Action Director",
    costEstimate: "$0.05–$0.12 / sec",
    params: [
      { key: "model", label: "Runway Model Variant", kind: "select", description: "Engine selection", default: "gen4_turbo", options: [{ value: "gen4_turbo", label: "Gen-4 Turbo (Fast Cinema)" }, { value: "gen4_aleph", label: "Gen-4 Aleph (V2V Edit)" }], group: "core" },
      { key: "duration", label: "Duration (sec)", kind: "select", description: "Take length", default: "5", options: [{ value: "5", label: "5s" }, { value: "10", label: "10s" }], group: "core" },
      { key: "ratio", label: "Aspect Ratio", kind: "select", description: "Frame pixel ratio", default: "1280:720", options: [{ value: "1280:720", label: "1280:720 (16:9)" }, { value: "720:1280", label: "720:1280 (9:16)" }, { value: "1584:672", label: "1584:672 (Anamorphic)" }], group: "core" },
      { key: "promptImage", label: "Base Image (Required for I2V)", kind: "image_ref", description: "Primary scene keyframe", default: "", group: "continuity" },
      { key: "motion_score", label: "Motion Dynamic (1–10)", kind: "slider", description: "Kinetic displacement energy", default: 6, min: 1, max: 10, step: 1, group: "camera" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "sora-2-pro",
    name: "OpenAI Sora 2 Pro",
    vendor: "OpenAI",
    modality: "video",
    provider: "openai",
    endpointId: "videos",
    directEndpointId: "videos",
    tagline: "OpenAI flagship world-model video synthesis with remix ID & keyframe reference",
    badge: "World Simulator",
    costEstimate: "$0.10–$0.50 / sec",
    supportsAudio: true,
    params: [
      { key: "model", label: "Sora Variant", kind: "select", description: "Standard or Pro quality", default: "sora-2", options: [{ value: "sora-2", label: "sora-2" }, { value: "sora-2-pro", label: "sora-2-pro (Master)" }], group: "core" },
      { key: "seconds", label: "Duration", kind: "select", description: "Clip duration", default: "8", options: [{ value: "4", label: "4s" }, { value: "8", label: "8s" }, { value: "12", label: "12s" }], group: "core" },
      { key: "size", label: "Resolution Size", kind: "select", description: "Exact pixel dimensions", default: "1280x720", options: [{ value: "1280x720", label: "1280x720 (16:9)" }, { value: "720x1280", label: "720x1280 (9:16)" }, { value: "1792x1024", label: "1792x1024 (Pro Wide)" }], group: "core" },
      { key: "input_reference", label: "Reference Image", kind: "image_ref", description: "Optional visual opening plate", default: "", group: "continuity" },
      { key: "remix_video_id", label: "Remix Video ID (Optional)", kind: "text", description: "Existing Sora video ID for surgical remix", default: "", placeholder: "vid_...", group: "advanced" },
    ],
  },
  {
    id: "minimax-hailuo-h3",
    name: "MiniMax Hailuo H3 (Cloud)",
    vendor: "MiniMax",
    modality: "video",
    provider: "fal",
    fallbackProvider: "minimax",
    endpointId: "minimax/h3/image-to-video",
    directEndpointId: "v1/video_generation",
    tagline: "Cohesive atmospheric cinematography, bookend framing & native sound design",
    badge: "Atmosphere + Bookend",
    costEstimate: "$0.08 / sec",
    supportsAudio: true,
    supportsBookendFrames: true,
    params: [
      { key: "duration", label: "Duration", kind: "select", description: "Clip duration", default: "6", options: [{ value: "6", label: "6s" }, { value: "10", label: "10s" }], group: "core" },
      { key: "resolution", label: "Resolution", kind: "select", description: "Output resolution", default: "1080P", options: [{ value: "768P", label: "768P Standard" }, { value: "1080P", label: "1080P Cinema" }], group: "core" },
      { key: "prompt_optimizer", label: "Director Prompt Optimizer", kind: "toggle", description: "Auto-expand camera motion cues", default: true, group: "advanced" },
      { key: "image_url", label: "Start Keyframe", kind: "image_ref", description: "Opening keyframe", default: "", group: "continuity" },
      { key: "end_image_url", label: "End Frame Bookend", kind: "image_ref", description: "Target closing keyframe", default: "", group: "continuity" },
    ],
  },
  {
    id: "luma-ray-3",
    name: "Luma Ray 3 (Dream Machine)",
    vendor: "Luma AI",
    modality: "video",
    provider: "luma",
    fallbackProvider: "fal",
    endpointId: "dream-machine/v1/generations",
    directEndpointId: "dream-machine/v1/generations",
    tagline: "HDR-grade lighting, seamless loopable motion, and start/end keyframe morphs",
    badge: "HDR Lighting",
    costEstimate: "$0.20 / clip",
    supportsBookendFrames: true,
    params: [
      { key: "duration", label: "Duration", kind: "select", description: "Clip duration", default: "5s", options: [{ value: "5s", label: "5s" }, { value: "9s", label: "9s" }], group: "core" },
      { key: "resolution", label: "Resolution", kind: "select", description: "Quality tier", default: "1080p", options: [{ value: "540p", label: "540p" }, { value: "720p", label: "720p" }, { value: "1080p", label: "1080p HDR" }], group: "core" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Frame ratio", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "21:9", label: "21:9" }, { value: "9:16", label: "9:16" }], group: "core" },
      { key: "loop", label: "Seamless Loop", kind: "toggle", description: "Match final frame smoothly to first frame", default: false, group: "camera" },
      { key: "frame0_url", label: "Start Frame (frame0)", kind: "image_ref", description: "Opening keyframe", default: "", group: "continuity" },
      { key: "frame1_url", label: "End Frame (frame1)", kind: "image_ref", description: "Closing keyframe", default: "", group: "continuity" },
    ],
  },
  {
    id: "wan-2-6-pro",
    name: "Wan 2.5 / 2.6 Pro",
    vendor: "Alibaba Tongyi",
    modality: "video",
    provider: "fal",
    fallbackProvider: "replicate",
    endpointId: "fal-ai/wan-25-preview/image-to-video",
    tagline: "Open-weights powerhouse for crisp 24fps dark-fantasy lighting & strong prompt control",
    badge: "Stylized Realism",
    costEstimate: "$0.05 / sec",
    params: [
      { key: "resolution", label: "Resolution", kind: "select", description: "Frame tier", default: "1080p", options: [{ value: "480p", label: "480p" }, { value: "720p", label: "720p" }, { value: "1080p", label: "1080p" }], group: "core" },
      { key: "duration", label: "Duration (sec)", kind: "select", description: "Take length", default: "5", options: [{ value: "5", label: "5s" }, { value: "10", label: "10s" }], group: "core" },
      { key: "guidance_scale", label: "Guidance Scale", kind: "slider", description: "Prompt adherence strength", default: 5.0, min: 1.0, max: 10.0, step: 0.5, group: "advanced" },
      { key: "enable_prompt_expansion", label: "Prompt Expansion", kind: "toggle", description: "Enrich shot motion & lighting details", default: true, group: "advanced" },
      { key: "image_url", label: "Start Keyframe", kind: "image_ref", description: "Base still plate", default: "", group: "continuity" },
      { key: "negative_prompt", label: "Negative Prompt", kind: "text", description: "Disallowed concepts", default: "wings, blurry, low quality, distortion, watermark", group: "advanced" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "local-mlx-ltx23",
    name: "Local Apple M5 Max · LTX-2.3 MLX ($0)",
    vendor: "Mac Companion Native",
    modality: "video",
    provider: "local_mlx",
    endpointId: "/render/video",
    tagline: "Zero-cost native Apple Silicon MLX video + 48kHz stereo scene sound + C++ control",
    badge: "$0 Local · Audio",
    costEstimate: "$0.00 (Mac GPU)",
    supportsAudio: true,
    params: [
      { key: "durationSec", label: "Duration (sec)", kind: "slider", description: "Clip duration (2–8s)", default: 4.0, min: 2.0, max: 8.0, step: 0.5, group: "core" },
      { key: "width", label: "Width", kind: "select", description: "Render width", default: "896", options: [{ value: "768", label: "768px Fast" }, { value: "896", label: "896px Cinema" }, { value: "1024", label: "1024px Hi-Res" }], group: "core" },
      { key: "height", label: "Height", kind: "select", description: "Render height", default: "512", options: [{ value: "448", label: "448px" }, { value: "512", label: "512px" }, { value: "576", label: "576px" }], group: "core" },
      { key: "steps", label: "Diffusion Steps", kind: "slider", description: "Higher = crisper texture", default: 20, min: 8, max: 32, step: 2, group: "advanced" },
      { key: "controlStrength", label: "C++ Depth/Canny Lock", kind: "slider", description: "0 = Pure I2V, 0.70 = C++ Depth lock", default: 0.0, min: 0.0, max: 1.0, step: 0.05, group: "continuity" },
      { key: "controlVideoPath", label: "C++ Guide Video (Optional)", kind: "video_ref", description: "Optional C++ depth/shaded video pass", default: "", group: "continuity" },
      { key: "image_url", label: "Keyframe Plate", kind: "image_ref", description: "Opening keyframe image", default: "", group: "continuity" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: 2001, min: 0, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "local-rtx3090-ltx",
    name: "Windows RTX 3090 24GB · LTX / H3 ($0)",
    vendor: "Fleet Cloud Queue",
    modality: "video",
    provider: "local_rtx",
    endpointId: "/api/jobs",
    tagline: "Dispatch straight to your 24GB RTX 3090 desktop worker over Cloud Studio R2",
    badge: "$0 Fleet · 24GB",
    costEstimate: "$0.00 (RTX 3090)",
    params: [
      { key: "model", label: "CUDA Engine", kind: "select", description: "RTX 3090 video weights", default: "Lightricks/LTX-Video-0.9.7-distilled", options: [{ value: "Lightricks/LTX-Video-0.9.7-distilled", label: "LTX-Video 0.9.7 Distilled FP8" }, { value: "unsloth/MiniMax-H3-GGUF", label: "MiniMax-H3 Q4_K GGUF" }], group: "core" },
      { key: "durationSec", label: "Duration (sec)", kind: "slider", description: "Clip runtime", default: 4.0, min: 2.0, max: 6.0, step: 0.5, group: "core" },
      { key: "width", label: "Width", kind: "select", description: "Frame width", default: "896", options: [{ value: "832", label: "832px" }, { value: "896", label: "896px" }, { value: "1024", label: "1024px" }], group: "core" },
      { key: "height", label: "Height", kind: "select", description: "Frame height", default: "512", options: [{ value: "480", label: "480px" }, { value: "512", label: "512px" }, { value: "576", label: "576px" }], group: "core" },
      { key: "steps", label: "Steps", kind: "slider", description: "Sampling steps", default: 8, min: 6, max: 24, step: 2, group: "advanced" },
      { key: "image_url", label: "Start Keyframe", kind: "image_ref", description: "Opening keyframe uploaded to R2", default: "", group: "continuity" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: 2001, min: 0, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "replicate-custom-video",
    name: "Replicate Any Video Checkpoint",
    vendor: "Replicate",
    modality: "video",
    provider: "replicate",
    endpointId: "wan-video/wan-2.1-i2v-480p",
    tagline: "Run any public or private Cog checkpoint on Replicate by owner/model slug",
    badge: "50k+ Models",
    costEstimate: "Pay-per-GPU-sec",
    params: [
      { key: "model_slug", label: "Replicate Model Slug", kind: "text", description: "Exact owner/model identifier on Replicate", default: "wan-video/wan-2.1-i2v-480p", placeholder: "owner/model-name", group: "core" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Target frame ratio", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "9:16", label: "9:16" }, { value: "1:1", label: "1:1" }], group: "core" },
      { key: "image_url", label: "Input Image (Optional)", kind: "image_ref", description: "Opening plate image", default: "", group: "continuity" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },

  // ==================== IMAGE (8) ====================
  {
    id: "flux-kontext-pro",
    name: "FLUX.1 Kontext Pro",
    vendor: "Black Forest Labs",
    modality: "image",
    provider: "fal",
    endpointId: "fal-ai/flux-pro/kontext",
    tagline: "Instruction-based restyling, relighting, and surgical character consistency from a reference",
    badge: "Identity Edit",
    costEstimate: "$0.04 / image",
    params: [
      { key: "image_url", label: "Base Character / Scene Image", kind: "image_ref", description: "Reference plate to keep identity while changing pose/angle", default: "", group: "continuity" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Output frame ratio", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "21:9", label: "21:9" }, { value: "9:16", label: "9:16" }, { value: "1:1", label: "1:1" }], group: "core" },
      { key: "guidance_scale", label: "Guidance Scale", kind: "slider", description: "Strictness to edit instruction", default: 3.5, min: 1.0, max: 10.0, step: 0.5, group: "advanced" },
      { key: "output_format", label: "Format", kind: "select", description: "Image file encoding", default: "png", options: [{ value: "png", label: "PNG Lossless" }, { value: "jpeg", label: "JPEG" }], group: "advanced" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "flux-kontext-multi",
    name: "FLUX.1 Kontext Multi-Ref",
    vendor: "Black Forest Labs",
    modality: "image",
    provider: "fal",
    endpointId: "fal-ai/flux-pro/kontext/multi",
    tagline: "Compose Character + Creature + Background plates together into one cohesive shot keyframe",
    badge: "Multi-Ref Compose",
    costEstimate: "$0.06 / image",
    maxReferenceImages: 4,
    params: [
      { key: "image_urls", label: "Reference Plates (2–4)", kind: "multi_image_ref", description: "Combine hero + dragon + set plates into a single frame", default: [], group: "continuity" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Frame ratio", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "21:9", label: "21:9" }, { value: "9:16", label: "9:16" }], group: "core" },
      { key: "guidance_scale", label: "Guidance Scale", kind: "slider", description: "Composition strictness", default: 3.5, min: 1.0, max: 10.0, step: 0.5, group: "advanced" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "imagen-4-ultra",
    name: "Google Imagen 4 Ultra",
    vendor: "Google DeepMind",
    modality: "image",
    provider: "fal",
    fallbackProvider: "gemini",
    endpointId: "fal-ai/imagen4/preview/ultra",
    directEndpointId: "imagen-3.0-generate-002",
    tagline: "Museum-grade photorealistic textures, chiaroscuro metallurgy & 2K cinema plates",
    badge: "2K Photoreal",
    costEstimate: "$0.06 / image",
    params: [
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Frame ratio", default: "16:9", options: [{ value: "16:9", label: "16:9" }, { value: "4:3", label: "4:3" }, { value: "9:16", label: "9:16" }, { value: "1:1", label: "1:1" }], group: "core" },
      { key: "resolution", label: "Resolution", kind: "select", description: "1K or 2K plate", default: "2K", options: [{ value: "1K", label: "1K" }, { value: "2K", label: "2K Ultra" }], group: "core" },
      { key: "negative_prompt", label: "Negative Prompt", kind: "text", description: "Traits to avoid", default: "text, watermark, blurry, modern artifacts", group: "advanced" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "seedream-4",
    name: "ByteDance Seedream 4.0",
    vendor: "ByteDance",
    modality: "image",
    provider: "fal",
    endpointId: "fal-ai/bytedance/seedream/v4/text-to-image",
    tagline: "Ultra-fast multi-reference plate & anime/painterly cinema keyframe generator",
    badge: "Fast 2K Art",
    costEstimate: "$0.03 / image",
    params: [
      { key: "image_size", label: "Canvas Size", kind: "select", description: "Pixel size preset", default: "landscape_16_9", options: [{ value: "landscape_16_9", label: "16:9 Landscape" }, { value: "portrait_16_9", label: "9:16 Vertical" }, { value: "square_hd", label: "1:1 Square HD" }], group: "core" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "ideogram-v3",
    name: "Ideogram v3 (Titles & Posters)",
    vendor: "Ideogram",
    modality: "image",
    provider: "fal",
    endpointId: "fal-ai/ideogram/v3",
    tagline: "Best-in-class YouTube thumbnails, title cards & legible calligraphic lettering",
    badge: "Thumbnail King",
    costEstimate: "$0.06 / image",
    params: [
      { key: "rendering_speed", label: "Quality Speed", kind: "select", description: "Render quality tier", default: "QUALITY", options: [{ value: "TURBO", label: "TURBO" }, { value: "BALANCED", label: "BALANCED" }, { value: "QUALITY", label: "QUALITY" }], group: "core" },
      { key: "style", label: "Visual Style", kind: "select", description: "Ideogram art mode", default: "REALISTIC", options: [{ value: "AUTO", label: "AUTO" }, { value: "REALISTIC", label: "REALISTIC" }, { value: "DESIGN", label: "DESIGN / Poster" }, { value: "GENERAL", label: "GENERAL" }], group: "core" },
      { key: "aspect_ratio", label: "Aspect Ratio", kind: "select", description: "Poster ratio", default: "16:9", options: [{ value: "16:9", label: "16:9 YouTube" }, { value: "9:16", label: "9:16 Cover" }, { value: "1:1", label: "1:1" }], group: "core" },
      { key: "magic_prompt", label: "Magic Prompt", kind: "select", description: "Prompt enhancement", default: "OFF", options: [{ value: "OFF", label: "OFF (Exact)" }, { value: "AUTO", label: "AUTO" }, { value: "ON", label: "ON" }], group: "advanced" },
      { key: "negative_prompt", label: "Negative Prompt", kind: "text", description: "Avoid items", default: "typos, blurry letters, cluttered text", group: "advanced" },
    ],
  },
  {
    id: "recraft-v3",
    name: "Recraft v3 (Brand Palette & Maps)",
    vendor: "Recraft",
    modality: "image",
    provider: "fal",
    endpointId: "fal-ai/recraft/v3/text-to-image",
    tagline: "Studio illustrations, heraldic crests, Tolkien parchment maps & exact hex locking",
    badge: "Brand & Vector",
    costEstimate: "$0.04 / image",
    params: [
      { key: "style", label: "Recraft Style", kind: "select", description: "Visual rendering engine", default: "realistic_image", options: [{ value: "realistic_image", label: "Realistic Cinema" }, { value: "digital_illustration", label: "Book Illustration" }, { value: "studio_portrait", label: "Studio Portrait" }, { value: "vector_illustration", label: "Vector Crest / Map" }], group: "core" },
      { key: "image_size", label: "Canvas Size", kind: "select", description: "Pixel size preset", default: "landscape_16_9", options: [{ value: "landscape_16_9", label: "16:9 Landscape" }, { value: "portrait_16_9", label: "9:16 Vertical" }, { value: "square_hd", label: "1:1 Square" }], group: "core" },
    ],
  },
  {
    id: "openai-gpt-image-1",
    name: "OpenAI GPT Image 1",
    vendor: "OpenAI",
    modality: "image",
    provider: "openai",
    endpointId: "images/generations",
    directEndpointId: "images/generations",
    tagline: "High instruction compliance for multi-subject blocking & transparent prop cutouts",
    badge: "Alpha Cutouts",
    costEstimate: "$0.04–$0.16 / image",
    params: [
      { key: "size", label: "Dimensions", kind: "select", description: "Image dimensions", default: "1536x1024", options: [{ value: "1536x1024", label: "1536x1024 Landscape" }, { value: "1024x1536", label: "1024x1536 Vertical" }, { value: "1024x1024", label: "1024x1024 Square" }], group: "core" },
      { key: "quality", label: "Quality Tier", kind: "select", description: "Render quality", default: "high", options: [{ value: "low", label: "Low (Fast)" }, { value: "medium", label: "Medium" }, { value: "high", label: "High Master" }], group: "core" },
      { key: "background", label: "Background", kind: "select", description: "Opaque or transparent alpha PNG", default: "opaque", options: [{ value: "opaque", label: "Opaque" }, { value: "transparent", label: "Transparent PNG" }], group: "advanced" },
    ],
  },
  {
    id: "local-mlx-zimage",
    name: "Local Apple M5 Max · Z-Image-Turbo Q4 ($0)",
    vendor: "Mac Companion Native",
    modality: "image",
    provider: "local_mlx",
    endpointId: "/render/image",
    tagline: "Zero-cost ~8s photorealistic 16:9 keyframes directly on your MacBook M5 Max",
    badge: "$0 Local · ~8s",
    costEstimate: "$0.00 (Mac MLX)",
    params: [
      { key: "width", label: "Width", kind: "select", description: "Output pixel width", default: "896", options: [{ value: "896", label: "896px Fast" }, { value: "1024", label: "1024px Cinema" }, { value: "1280", label: "1280px Hi-Res" }], group: "core" },
      { key: "height", label: "Height", kind: "select", description: "Output pixel height", default: "512", options: [{ value: "512", label: "512px" }, { value: "576", label: "576px" }, { value: "720", label: "720px" }], group: "core" },
      { key: "steps", label: "Turbo Steps", kind: "slider", description: "Sampling steps (8 optimal)", default: 8, min: 4, max: 16, step: 1, group: "advanced" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: 2001, min: 0, max: 2147483647, step: 1, group: "advanced" },
    ],
  },

  // ==================== MUSIC & SCORE (5) ====================
  {
    id: "google-lyria-3-5",
    name: "Google Lyria 2 / 3.5 Film Score",
    vendor: "Google DeepMind",
    modality: "music",
    provider: "fal",
    endpointId: "fal-ai/lyria2",
    tagline: "Orchestral cinema motifs, timestamps, BPM & visual-mood-guided instrumental scores",
    badge: "Film Score · Instrumental",
    costEstimate: "$0.10 / track",
    params: [
      { key: "duration", label: "Duration (sec)", kind: "select", description: "Target score length", default: "60", options: [{ value: "30", label: "30s" }, { value: "60", label: "60s Scene Score" }, { value: "120", label: "120s Theme" }], group: "core" },
      { key: "bpm", label: "Tempo (BPM)", kind: "slider", description: "Beats per minute", default: 84, min: 45, max: 180, step: 2, group: "audio" },
      { key: "musical_key", label: "Musical Key", kind: "select", description: "Root scale & mood", default: "D minor", options: [{ value: "D minor", label: "D Minor (Tragic Epic)" }, { value: "C minor", label: "C Minor (Dark Heroic)" }, { value: "A minor", label: "A Minor (Melancholic)" }, { value: "E minor", label: "E Minor (Tense)" }], group: "audio" },
      { key: "negative_prompt", label: "Exclude Instruments", kind: "text", description: "Instruments or genres to exclude", default: "pop vocals, modern trap drums, electronic synths", group: "advanced" },
      { key: "seed", label: "Seed", kind: "number", description: "Deterministic seed", default: -1, min: -1, max: 2147483647, step: 1, group: "advanced" },
    ],
  },
  {
    id: "suno-v5",
    name: "Suno v4.5 / v5 Song & Theme",
    vendor: "Suno",
    modality: "music",
    provider: "suno",
    endpointId: "api/v1/generate",
    directEndpointId: "api/v1/generate",
    tagline: "Full vocal ballads, Elven choirs & structured verse/chorus epic series themes",
    badge: "Choir & Full Song",
    costEstimate: "$0.04 / song",
    params: [
      { key: "style_tags", label: "Style & Instrumentation Tags", kind: "text", description: "Genre, instruments, choir mood", default: "dark orchestral fantasy choir, deep cellos, French horns, Nordic lament, epic film trailer", group: "core" },
      { key: "make_instrumental", label: "Instrumental Only (No Lyrics)", kind: "toggle", description: "Pure score vs sung ballad", default: true, group: "audio" },
      { key: "lyrics", label: "Custom Lyrics / Choir Stanza", kind: "textarea", description: "Structured [Verse] / [Chorus] lyrics if vocal", default: "", placeholder: "[Chorus]\nDark lies the shadow over Narog's stone...", group: "core" },
      { key: "vocal_gender", label: "Vocal Timbre", kind: "select", description: "Soloist gender when vocal enabled", default: "f", options: [{ value: "f", label: "Female Ethereal Soprano" }, { value: "m", label: "Male Deep Baritone" }], group: "audio" },
    ],
  },
  {
    id: "elevenlabs-music-sfx",
    name: "ElevenLabs Sound Effects & Score",
    vendor: "ElevenLabs",
    modality: "music",
    provider: "elevenlabs",
    endpointId: "v1/sound-generation",
    directEndpointId: "v1/sound-generation",
    tagline: "Cinema-grade steel sword clangs, roaring dragon fire, footsteps & atmospheric SFX",
    badge: "Cinema Foley SFX",
    costEstimate: "$0.02 / cue",
    params: [
      { key: "duration_seconds", label: "Duration (sec)", kind: "slider", description: "Foley cue duration (1–22s)", default: 8, min: 1, max: 22, step: 1, group: "core" },
      { key: "prompt_influence", label: "Prompt Strictness", kind: "slider", description: "How strictly to follow acoustic description", default: 0.55, min: 0.1, max: 1.0, step: 0.05, group: "advanced" },
    ],
  },
  {
    id: "minimax-music-2",
    name: "MiniMax Music 2.0",
    vendor: "MiniMax",
    modality: "music",
    provider: "fal",
    endpointId: "fal-ai/minimax-music",
    tagline: "Clean mastered soundtracks & themed vocal tracks with 44.1kHz stereo fidelity",
    badge: "High Fidelity Mix",
    costEstimate: "$0.05 / track",
    params: [
      { key: "lyrics_prompt", label: "Lyric / Structure Cue", kind: "textarea", description: "Musical phrasing or instrumental tags", default: "[Instrumental Intro]\nDark sweeping cello ostinato with war drums", group: "core" },
      { key: "reference_audio_url", label: "Style Reference Audio (Optional)", kind: "audio_ref", description: "Optional motif audio match", default: "", group: "continuity" },
    ],
  },
  {
    id: "stable-audio-2-5",
    name: "Stable Audio 2.5",
    vendor: "Stability AI",
    modality: "music",
    provider: "fal",
    endpointId: "fal-ai/stable-audio-25/text-to-audio",
    tagline: "Up to 3-minute stereo ambient beds, tension drones & evolving cinema soundscapes",
    badge: "3-Min Stems",
    costEstimate: "$0.05 / track",
    params: [
      { key: "seconds_total", label: "Length (seconds)", kind: "slider", description: "Exact stem duration (5–180s)", default: 60, min: 5, max: 180, step: 5, group: "core" },
      { key: "num_inference_steps", label: "Quality Steps", kind: "slider", description: "Sampling iterations", default: 50, min: 20, max: 100, step: 10, group: "advanced" },
      { key: "cfg_scale", label: "CFG Scale", kind: "slider", description: "Prompt fidelity", default: 7.0, min: 1.0, max: 12.0, step: 0.5, group: "advanced" },
    ],
  },

  // ==================== VOICE & LIP-SYNC (4) ====================
  {
    id: "elevenlabs-v3",
    name: "ElevenLabs Eleven v3 (Acting & Emotion)",
    vendor: "ElevenLabs",
    modality: "voice",
    provider: "elevenlabs",
    fallbackProvider: "fal",
    endpointId: "v1/text-to-speech",
    directEndpointId: "v1/text-to-speech",
    tagline: "Expressive theater voice acting, whispering, roaring & character voice consistency",
    badge: "Theater Acting v3",
    costEstimate: "~$0.03 / 100 chars",
    params: [
      { key: "voice_id", label: "Voice Actor ID", kind: "select", description: "Built-in character actor or paste custom ElevenLabs Voice ID", default: "JBFqnCBsd6RMkjVDRZzb", options: [{ value: "JBFqnCBsd6RMkjVDRZzb", label: "George (British Epic Narrator)" }, { value: "onwK4e9ZLuTAKqWW03F9", label: "Daniel (Deep Authoritative)" }, { value: "VR6AewLTigWG4xSOukaG", label: "Arnold (Booming Dragon / Villain)" }, { value: "EXAVITQu4vr4xnSDxMaL", label: "Sarah (Clear Heroine)" }, { value: "pNInz6obpgDQGcFmaJgB", label: "Adam (Fierce Warrior)" }], group: "core" },
      { key: "stability", label: "Emotional Stability", kind: "slider", description: "Lower = more dramatic range; higher = steady narration", default: 0.42, min: 0.0, max: 1.0, step: 0.05, group: "audio" },
      { key: "similarity_boost", label: "Identity Similarity", kind: "slider", description: "Voice timbre lock strength", default: 0.78, min: 0.0, max: 1.0, step: 0.05, group: "audio" },
      { key: "style", label: "Expressive Acting Exaggeration", kind: "slider", description: "Boost dramatic theater inflection", default: 0.45, min: 0.0, max: 1.0, step: 0.05, group: "audio" },
      { key: "speed", label: "Speaking Speed", kind: "slider", description: "Delivery pace multiplier", default: 1.0, min: 0.7, max: 1.2, step: 0.05, group: "audio" },
      { key: "use_speaker_boost", label: "Speaker Clarity Boost", kind: "toggle", description: "Enhance vocal presence in noisy SFX mixes", default: true, group: "advanced" },
    ],
  },
  {
    id: "openai-gpt4o-tts",
    name: "OpenAI gpt-4o-mini-tts (Directed Acting)",
    vendor: "OpenAI",
    modality: "voice",
    provider: "openai",
    endpointId: "audio/speech",
    directEndpointId: "audio/speech",
    tagline: "Natural voice controlled directly by an acting instruction (tone, whisper, dread, urgency)",
    badge: "Director Cues",
    costEstimate: "$0.015 / min",
    params: [
      { key: "voice", label: "Actor Voice", kind: "select", description: "OpenAI neural voice cast", default: "onyx", options: [{ value: "onyx", label: "Onyx (Deep Hero / Dragon)" }, { value: "fable", label: "Fable (Storyteller)" }, { value: "echo", label: "Echo (Young Warrior)" }, { value: "nova", label: "Nova (Expressive Heroine)" }, { value: "ballad", label: "Ballad (Lyrical Elf)" }, { value: "ash", label: "Ash (Gravelly Mentor)" }], group: "core" },
      { key: "instructions", label: "Voice Acting Direction", kind: "text", description: "Tell the actor HOW to deliver the line", default: "Speak with ancient Tolkien tragic gravitas, deep chest resonance, lingering menacing pauses.", group: "audio" },
      { key: "speed", label: "Speed", kind: "slider", description: "Pace multiplier", default: 0.98, min: 0.5, max: 1.8, step: 0.05, group: "audio" },
    ],
  },
  {
    id: "sync-lipsync-2",
    name: "Sync Labs Lipsync 2.0 (V2V Lip Match)",
    vendor: "Sync / fal.ai",
    modality: "lipsync",
    provider: "fal",
    endpointId: "fal-ai/sync-lipsync/v2",
    tagline: "Re-animate any character mouth & jaw smoothly to match your exact recorded/synthesized dialogue WAV",
    badge: "Frame-Exact Lip Sync",
    costEstimate: "$0.08 / clip",
    params: [
      { key: "video_url", label: "Source Character Video", kind: "video_ref", description: "Rendered MP4 clip of speaking character", default: "", group: "continuity" },
      { key: "audio_url", label: "Dialogue Audio Track", kind: "audio_ref", description: "Exact speech WAV/MP3 to lock mouth shape onto", default: "", group: "audio" },
      { key: "sync_mode", label: "Duration Sync Mode", kind: "select", description: "How to handle video/audio length differences", default: "cut_off", options: [{ value: "cut_off", label: "Cut Off cleanly" }, { value: "loop", label: "Loop video softly" }, { value: "bounce", label: "Bounce ping-pong" }, { value: "silence", label: "Pad silence" }], group: "advanced" },
    ],
  },
  {
    id: "local-neural-edge-tts",
    name: "Local Neural Cinema Voice + 48kHz DSP ($0)",
    vendor: "Companion edge-tts + FFmpeg",
    modality: "voice",
    provider: "local_edge_tts",
    endpointId: "local_edge_tts",
    tagline: "Rich Microsoft Neural actors + safe 48kHz Dragon pitch/hall-reverb FX for $0",
    badge: "$0 Local · Role DSP",
    costEstimate: "$0.00 (Free)",
    params: [
      { key: "voice", label: "Neural Voice Actor", kind: "select", description: "High-fidelity neural voice", default: "en-GB-ThomasNeural", options: [{ value: "en-GB-ThomasNeural", label: "Thomas (UK Epic Narrator)" }, { value: "en-US-ChristopherNeural", label: "Christopher (Deep Dragon / Villain)" }, { value: "en-GB-RyanNeural", label: "Ryan (Heroic Túrin)" }, { value: "en-GB-SoniaNeural", label: "Sonia (Finduilas / Elven Maiden)" }, { value: "en-US-AndrewMultilingualNeural", label: "Andrew (Warm Documentary)" }], group: "core" },
      { key: "role_dsp", label: "Cinema Acoustic DSP Preset", kind: "select", description: "Room acoustic + pitch processing", default: "narrator", options: [{ value: "narrator", label: "Broadcast Narrator (-14.5 LUFS)" }, { value: "dragon", label: "Deep Reverberant Dragon (0.80× Pitch)" }, { value: "hero", label: "Heroic Stone-Bridge Presence" }, { value: "elf", label: "Distant Courtyard Echo" }, { value: "clean", label: "Clean Neutral" }], group: "audio" },
      { key: "rate", label: "Speech Rate Offset", kind: "select", description: "Speaking cadence", default: "+0%", options: [{ value: "-10%", label: "-10% Measured" }, { value: "+0%", label: "Normal" }, { value: "+6%", label: "+6% Urgent" }, { value: "+12%", label: "+12% Intense" }], group: "audio" },
    ],
  },
];

export const INDUSTRY_WORKFLOW_RECIPES: WorkflowRecipe[] = [
  {
    id: "recipe-higgsfield-cinema-4",
    name: "Higgsfield Cinema Studio 4.0 · Dark Epic",
    sourcePlatform: "Higgsfield Cinema Studio 4.0",
    tagline: "ARRI Alexa 65 + Panavision Anamorphic + Soul Cast + Native Physics Audio",
    description: "Reproduces Higgsfield's flagship Hollywood pipeline: virtual cinema camera body/lens optics, Soul ID character continuity, gravity-aware spark/cloth physics, and native scene foley.",
    format: "feature_movie_scene",
    imageModelId: "flux-kontext-pro",
    videoModelId: "higgsfield-cinema-4",
    musicModelId: "google-lyria-3-5",
    voiceModelId: "elevenlabs-v3",
    defaultCameraBody: "arri_alexa_65",
    defaultLens: "anamorphic",
    defaultFocalMm: "35mm",
    defaultAperture: "f2_0",
    defaultGrade: "chiaroscuro_amber",
    defaultMoveId: "dolly_push",
    samplePrompt: "Warrior Túrin Turambar wearing the gilded winged Dragon-helm strides forward across the shattered smoke-choked granite bridge of Nargothrond raising cold black sword Gurthang as dragon flames glow inside the gothic archway ahead.",
    negativePrompt: "wings, blurry, morphing faces, modern objects, cranes, neon signs, text overlays, watermark",
    defaultParams: { duration_sec: "5", aspect_ratio: "16:9", resolution: "1080p", physics_strength: 0.9, include_audio: true },
    captionStyle: "tolkien_gold",
    controlWeight: 0.85,
    cfg: 3.5,
  },
  {
    id: "recipe-kling-elements-action",
    name: "Kling Elements · Multi-Actor Sword Choreography",
    sourcePlatform: "Kuaishou Kling 2.6 / Elements",
    tagline: "Lock 2–4 Character + Monster reference sheets + high-velocity athletic clash",
    description: "Built for fast-paced duels, leaping strikes, and bookended start-to-end transitions without character morphing.",
    format: "feature_movie_scene",
    imageModelId: "flux-kontext-multi",
    videoModelId: "kling-elements",
    musicModelId: "elevenlabs-music-sfx",
    voiceModelId: "elevenlabs-v3",
    defaultCameraBody: "panavision_35mm",
    defaultLens: "cooke_s4",
    defaultFocalMm: "35mm",
    defaultAperture: "f2_0",
    defaultGrade: "kodak_2383",
    defaultMoveId: "bullet_time",
    samplePrompt: "Black-armored warrior leaps over fallen marble column slashing his dark sword against colossal bronze-scaled dragon foreclaw as white-hot sparks shower through swirling embers.",
    negativePrompt: "wings on dragon, fuzzy faces, extra swords, flat CGI, text, watermark",
    defaultParams: { duration: "5", aspect_ratio: "16:9", cfg_scale: 0.6 },
    captionStyle: "cinema",
    controlWeight: 0.85,
    cfg: 4.0,
  },
  {
    id: "recipe-veo31-dialogue-sync",
    name: "Google Veo 3.1 + LipSync · Spoken Cinema Performance",
    sourcePlatform: "Google Veo 3.1 + Sync Labs",
    tagline: "85mm telephoto close-up + native physics audio + exact dialogue lip-sync",
    description: "Ideal for dramatic dialogue exchanges where facial micro-expressions, spoken cadence, and room acoustics must align frame-for-frame.",
    format: "series_episode",
    imageModelId: "imagen-4-ultra",
    videoModelId: "veo-3-1",
    musicModelId: "google-lyria-3-5",
    voiceModelId: "elevenlabs-v3",
    defaultCameraBody: "sony_venice_2",
    defaultLens: "zeiss_master",
    defaultFocalMm: "85mm",
    defaultAperture: "f1_4",
    defaultGrade: "valinor_gold",
    defaultMoveId: "macro_eye",
    samplePrompt: "Extreme 85mm intimate close-up between stunned young warrior beneath gilded winged helm and towering molten-gold reptilian dragon eye flaring in smoky firelight.",
    negativePrompt: "robotic jaw, distorted teeth, blurry irises, watermark, subtitles",
    defaultParams: { duration: "6s", resolution: "1080p", aspect_ratio: "16:9", generate_audio: true },
    captionStyle: "tolkien_gold",
    controlWeight: 0.8,
    cfg: 3.5,
  },
  {
    id: "recipe-seedance-25-multishot",
    name: "Seedance 2.5 Pro · 15s Continuous Multi-Beat Sequence",
    sourcePlatform: "ByteDance Seedance 2.5",
    tagline: "Multi-reference continuity + 4K upscale + single-take establishing sweep",
    description: "Uses Seedance 2.5's multi-reference conditioning (up to 9 refs) and extended 15s takes for sweeping establishing shots and continuous world-building.",
    format: "feature_movie_scene",
    imageModelId: "seedream-4",
    videoModelId: "seedance-2-5-pro",
    musicModelId: "stable-audio-2-5",
    voiceModelId: "local-neural-edge-tts",
    defaultCameraBody: "arri_alexa_65",
    defaultLens: "anamorphic",
    defaultFocalMm: "24mm",
    defaultAperture: "f4_0",
    defaultGrade: "chiaroscuro_amber",
    defaultMoveId: "jib_crane_up",
    samplePrompt: "Sweeping continuous aerial pullback over misty River Narog gorge at twilight revealing tiny motionless armored figure beneath colossal coiled wingless bronze dragon before burning fortress arches.",
    negativePrompt: "modern buildings, cranes, cars, powerlines, text, watermark",
    defaultParams: { resolution: "1080p", duration: "10", aspect_ratio: "16:9", include_audio: true },
    captionStyle: "cinema",
    controlWeight: 0.85,
    cfg: 3.5,
  },
  {
    id: "recipe-runway-lyria-trailer",
    name: "Runway Gen-4.5 + ElevenLabs v3 + Lyria · Trailer Engine",
    sourcePlatform: "Runway Gen-4 + ElevenLabs + Lyria",
    tagline: "Dynamic speed-ramped cuts + dramatic narrator acting + D-minor orchestral brass",
    description: "Combines Runway Gen-4 Turbo motion energy with Lyria orchestral stems and ElevenLabs v3 trailer narration for high-CTR YouTube channel trailers.",
    format: "explainer_sequence",
    imageModelId: "ideogram-v3",
    videoModelId: "runway-gen4-5",
    musicModelId: "google-lyria-3-5",
    voiceModelId: "elevenlabs-v3",
    defaultCameraBody: "red_v_raptor",
    defaultLens: "anamorphic",
    defaultFocalMm: "35mm",
    defaultAperture: "f2_0",
    defaultGrade: "bleach_bypass",
    defaultMoveId: "whip_pan",
    samplePrompt: "Dramatic slow-motion steel draw sparking orange firelight across wet dark stone bridge as storm clouds boil overhead.",
    negativePrompt: "blurry text, low-res artifacts, flat illumination",
    defaultParams: { model: "gen4_turbo", duration: "5", ratio: "1280:720", motion_score: 8 },
    captionStyle: "bold_box",
    controlWeight: 0.8,
    cfg: 3.5,
  },
  {
    id: "recipe-viral-shorts-crash-zoom",
    name: "Viral 9:16 Crash-Zoom Short (Higgsfield DoP Style)",
    sourcePlatform: "Higgsfield Action Shorts",
    tagline: "9:16 vertical + Snorricam / Crash-Zoom hook + bold retention captions",
    description: "Designed to maximize 3-second swipe stop rate on YouTube Shorts and Reels using high-energy optical crash zooms and sharp rim lighting.",
    format: "viral_short",
    imageModelId: "ideogram-v3",
    videoModelId: "higgsfield-cinema-4",
    musicModelId: "suno-v5",
    voiceModelId: "openai-gpt4o-tts",
    defaultCameraBody: "red_v_raptor",
    defaultLens: "zeiss_master",
    defaultFocalMm: "24mm",
    defaultAperture: "f2_0",
    defaultGrade: "neon_noir",
    defaultMoveId: "crash_zoom_in",
    samplePrompt: "Explosive 9:16 vertical close-up pushing at high velocity straight onto armored hero raising black steel blade against blinding dragon breath.",
    negativePrompt: "black pillarbox bars, static framing, blurry face, watermark",
    defaultParams: { duration_sec: "5", aspect_ratio: "9:16", resolution: "1080p", physics_strength: 0.95, include_audio: true },
    captionStyle: "viral_yellow",
    controlWeight: 0.9,
    cfg: 3.5,
  },
  {
    id: "recipe-local-hybrid-free",
    name: "Zero-Cost Dual-GPU Hybrid (Mac M5 Max + RTX 3090)",
    sourcePlatform: "MovieTime Local Hybrid ($0)",
    tagline: "Z-Image-Turbo Q4 + LTX-2.3 MLX (Mac) vs RTX 3090 + Neural Edge-TTS + C++ 3D",
    description: "Full $0/clip in-house studio powerhouse combining Apple Silicon native MLX, Windows RTX 3090 cloud queue, C++ 3D motion guides, and Microsoft Neural TTS.",
    format: "feature_movie_scene",
    imageModelId: "local-mlx-zimage",
    videoModelId: "local-mlx-ltx23",
    musicModelId: "local-neural-edge-tts",
    voiceModelId: "local-neural-edge-tts",
    defaultCameraBody: "panavision_35mm",
    defaultLens: "anamorphic",
    defaultFocalMm: "35mm",
    defaultAperture: "f2_0",
    defaultGrade: "chiaroscuro_amber",
    defaultMoveId: "low_tracking",
    samplePrompt: "35mm anamorphic live-action dark fantasy cinema shot on shattered stone bridge of Nargothrond, charcoal-armored hero with gilded winged helm facing ancient bronze-gold dragon through fire embers.",
    negativePrompt: "greybox shapes, modern cranes, text, watermark, blurry",
    defaultParams: { durationSec: 4.0, width: "896", height: "512", steps: 20, controlStrength: 0.0 },
    captionStyle: "tolkien_gold",
    controlWeight: 0.85,
    cfg: 3.5,
  },
  {
    id: "recipe-ravnir-music-video",
    name: "RAVNIR · Epic Viking Battle Music Video",
    sourcePlatform: "RAVNIR / Higgsfield Music Video",
    tagline: "Suno v5 Nordic war drums + Higgsfield ARRI 65 cuts snapped to beat drops",
    description: "Signature @RavnirMusic pipeline: combines thunderous tribal percussion & tagelharpa anthems with moody blizzard warrior shots on verses and crash-zoom / bullet-time intensity on drops.",
    format: "music_video_ravnir",
    imageModelId: "flux-kontext-pro",
    videoModelId: "higgsfield-cinema-4",
    musicModelId: "suno-v5",
    voiceModelId: "local-neural-edge-tts",
    defaultCameraBody: "arri_alexa_65",
    defaultLens: "anamorphic",
    defaultFocalMm: "35mm",
    defaultAperture: "f2_0",
    defaultGrade: "chiaroscuro_amber",
    defaultMoveId: "low_tracking",
    samplePrompt: "Lone scarred Viking berserker in thick dark wolf-pelt armor striding through raging sleet across black basalt sea cliffs, torchlit shield wall gleaming through freezing fog behind him.",
    negativePrompt: "modern pop clothes, neon bright pastel, sunglasses, smiling selfie, text, watermark",
    defaultParams: { duration_sec: "5", aspect_ratio: "16:9", resolution: "1080p", physics_strength: 0.9, include_audio: true },
    captionStyle: "cinema",
    controlWeight: 0.85,
    cfg: 3.5,
  },
  {
    id: "recipe-ambient-world-loop",
    name: "Seamless Fantasy Ambient World Loop",
    sourcePlatform: "Ambient Channels (Luma Loop + Stable Audio)",
    tagline: "Loopable glowing hearth / misty fjord plates + 180s continuous stereo ambience",
    description: "Generates serene seamless visual loops paired with uninterrupted fireplace/rain/strings beds engineered for 1–3 hour study & sleep YouTube streams.",
    format: "ambient_loop",
    imageModelId: "recraft-v3",
    videoModelId: "luma-ray-3",
    musicModelId: "stable-audio-2-5",
    voiceModelId: "local-neural-edge-tts",
    defaultCameraBody: "sony_venice_2",
    defaultLens: "cooke_s4",
    defaultFocalMm: "35mm",
    defaultAperture: "f4_0",
    defaultGrade: "kodak_2383",
    defaultMoveId: "static_tripod",
    samplePrompt: "Stone mountain citadel library window at twilight as soft snow drifts past glowing amber leaded glass lanterns overlooking ancient misty fjords.",
    negativePrompt: "harsh strobe, rapid cuts, modern objects, text, watermark",
    defaultParams: { duration: "5s", resolution: "1080p", aspect_ratio: "16:9", loop: true },
    captionStyle: "cinema",
    controlWeight: 0.8,
    cfg: 3.5,
  },
  {
    id: "recipe-kinetic-lyric-anthem",
    name: "Dark Folklore Kinetic Lyric Anthem",
    sourcePlatform: "AI Record Label (Seedance 2.5 + Suno v5)",
    tagline: "Backlit dark-fantasy performance loops with lower-third negative space for lyrics",
    description: "Pairs vocal Suno v5 original songs with moody, clean-foreground Seedance 2.5 / Hailuo visuals built for synchronized Video Editor lyric subtitles.",
    format: "lyric_video",
    imageModelId: "seedream-4",
    videoModelId: "seedance-2-5-pro",
    musicModelId: "suno-v5",
    voiceModelId: "elevenlabs-v3",
    defaultCameraBody: "panavision_35mm",
    defaultLens: "zeiss_master",
    defaultFocalMm: "50mm",
    defaultAperture: "f2_0",
    defaultGrade: "valinor_gold",
    defaultMoveId: "dolly_push",
    samplePrompt: "Atmospheric silhouette of hooded bard standing before towering embers under night aurora sky, clean dark obsidian foreground leaving crisp negative space for lyric titles.",
    negativePrompt: "cluttered busy bottom frame, ugly distorted text, watermarks",
    defaultParams: { resolution: "1080p", duration: "10", aspect_ratio: "16:9", include_audio: false },
    captionStyle: "tolkien_gold",
    controlWeight: 0.8,
    cfg: 3.5,
  },
];

export function findExternalModel(modelId: string): ExternalModelSpec {
  return EXTERNAL_MODELS.find((m) => m.id === modelId) || EXTERNAL_MODELS[0];
}

export interface ActiveLoraPayloadItem {
  name: string;
  weight: number;
  clipWeight?: number;
  triggerWords?: string[];
  injectTriggers?: boolean;
  localPath?: string;
  remoteUrl?: string;
  baseModel?: string;
  filename?: string;
}

export interface CompileCinemaInput {
  modelId: string;
  basePrompt: string;
  cameraBodyId?: string;
  lensId?: string;
  focalMm?: string;
  apertureId?: string;
  colorGradeId?: string;
  cameraMoveId?: string;
  params?: Record<string, unknown>;
  activeLoras?: ActiveLoraPayloadItem[];
}

export function compileCinemaPayload(input: CompileCinemaInput): {
  model: ExternalModelSpec;
  compiledPrompt: string;
  endpointUrl: string;
  requestBody: Record<string, unknown>;
} {
  const model = findExternalModel(input.modelId);
  const body = CAMERA_BODIES.find((c) => c.id === input.cameraBodyId);
  const lens = LENS_FAMILIES.find((l) => l.id === input.lensId);
  const focal = FOCAL_LENGTHS.find((f) => f.id === input.focalMm);
  const ap = APERTURES.find((a) => a.id === input.apertureId);
  const grade = COLOR_GRADES.find((g) => g.id === input.colorGradeId);
  const move = HIGGSFIELD_CAMERA_MOVES.find((m) => m.id === input.cameraMoveId);

  const opticsChunks =
    model.modality === "video" || model.modality === "image"
      ? [
          move?.promptCue,
          focal?.promptSnippet,
          lens?.promptSnippet,
          body?.promptSnippet,
          ap?.promptSnippet,
          grade?.promptSnippet,
        ].filter(Boolean)
      : [];

  const loraTriggers: string[] = [];
  const baseLower = input.basePrompt.toLowerCase();
  for (const l of input.activeLoras || []) {
    if (l.injectTriggers === false) continue;
    for (const tw of l.triggerWords || []) {
      const clean = tw.trim();
      if (clean && !baseLower.includes(clean.toLowerCase()) && !loraTriggers.includes(clean)) {
        loraTriggers.push(clean);
      }
    }
  }

  const compiledPrompt = [input.basePrompt.trim(), ...loraTriggers, ...opticsChunks]
    .filter(Boolean)
    .join(", ");

  const mergedParams: Record<string, unknown> = {};
  for (const p of model.params) {
    const v = input.params?.[p.key] ?? p.default;
    if (v !== "" && v !== undefined && !(Array.isArray(v) && v.length === 0)) {
      if (!(p.key === "seed" && Number(v) < 0)) {
        mergedParams[p.key] = v;
      }
    }
  }

  const activeLorasList = (input.activeLoras || []).filter((l) => Boolean(l.name || l.localPath || l.remoteUrl));
  const loraPayloadFields: Record<string, unknown> = activeLorasList.length
    ? model.provider === "fal"
      ? {
          loras: activeLorasList.map((l) => ({
            path: l.remoteUrl || l.localPath || l.filename || l.name,
            scale: l.weight,
          })),
        }
      : model.provider === "local_mlx"
        ? {
            loras: activeLorasList.map((l) => ({
              path: l.localPath || l.remoteUrl || l.filename || l.name,
              scale: l.weight,
              name: l.name,
            })),
          }
        : {
            active_loras: activeLorasList.map((l) => ({
              name: l.name,
              weight: l.weight,
              base_model: l.baseModel || "Flux.1 D",
              triggers: l.triggerWords || [],
            })),
          }
    : {};

  const requestBody: Record<string, unknown> =
    model.modality === "voice"
      ? {
          text: compiledPrompt,
          ...mergedParams,
        }
      : {
          prompt: compiledPrompt,
          ...(move && model.id === "higgsfield-cinema-4"
            ? {
                camera_motion: move.higgsfieldToken,
                camera_body: body?.id || "arri_alexa_65",
                lens_type: lens?.id || "anamorphic",
                focal_length_mm: focal?.id || "35mm",
                aperture: ap?.id || "f2_0",
                color_grade: grade?.id || "chiaroscuro_amber",
              }
            : {}),
          ...mergedParams,
          ...loraPayloadFields,
        };

  let endpointUrl = model.endpointId;
  if (model.provider === "fal") endpointUrl = `https://queue.fal.run/${model.endpointId}`;
  else if (model.provider === "replicate") endpointUrl = `https://api.replicate.com/v1/models/${String(mergedParams.model_slug || model.endpointId)}/predictions`;
  else if (model.provider === "openai") endpointUrl = `https://api.openai.com/v1/${model.endpointId}`;
  else if (model.provider === "elevenlabs") endpointUrl = `https://api.elevenlabs.io/${model.endpointId}`;
  else if (model.provider === "runway") endpointUrl = `https://api.dev.runwayml.com/${model.endpointId}`;
  else if (model.provider === "luma") endpointUrl = `https://api.lumalabs.ai/${model.endpointId}`;
  else if (model.provider === "higgsfield") endpointUrl = `https://platform.higgsfield.ai/${model.endpointId}`;
  else if (model.provider === "suno") endpointUrl = `https://api.sunoapi.org/${model.endpointId}`;

  return {
    model,
    compiledPrompt,
    endpointUrl,
    requestBody,
  };
}
