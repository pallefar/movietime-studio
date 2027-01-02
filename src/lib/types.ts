export type AspectRatio = "16:9" | "2.39:1" | "9:16";

export type DivisionMode = "one_per_chapter" | "story_arcs" | "single_feature";

export interface SeriesPackaging {
  divisionMode: DivisionMode;
  runtimeMode: "fit_all" | "custom";
  enableThemeIntro: boolean;
  introDurationSec: number;
  introVisualPrompt: string;
  introMusicCue: string;
  enableChapterCutOvers: boolean;
  cutOverDurationSec: number;
  cutOverStyle: string;
  enableThemeOutro: boolean;
  outroDurationSec: number;
  outroVisualPrompt: string;
  outroMusicCue: string;
}

export type StudioStage =
  | "ingest"
  | "bible"
  | "continuity"
  | "generator"
  | "storyboard"
  | "board"
  | "shot_lab"
  | "production"
  | "timeline"
  | "cinema_studio"
  | "showdown"
  | "release"
  | "explainers"
  | "trends"
  | "trend_lab"
  | "video_styles"
  | "characters_3d"
  | "motion_guide"
  | "comfyui"
  | "lora_manager"
  | "help_coach";

export interface VisualStyleGuide {
  cinematography: string;
  colorPalette: string;
  lightingStyle: string;
  lensAndFilm: string;
  directorNotes: string;
}

export interface Project {
  id: string;
  title: string;
  author: string;
  logline: string;
  genre: string;
  aspectRatio: AspectRatio;
  visualStyleGuide: VisualStyleGuide;
  seriesPackaging: SeriesPackaging;
  stage: StudioStage;
  createdAt: string;
  updatedAt: string;
}

export interface Chapter {
  id: string;
  projectId: string;
  chapterIndex: number;
  title: string;
  content: string;
  wordCount: number;
  summary: string;
  keyEntities: string[];
}

export interface Episode {
  id: string;
  projectId: string;
  episodeNumber: number;
  title: string;
  logline: string;
  targetDurationSec: number;
  chapterIds: string[];
  screenplay: string;
  status: "draft" | "approved";
}

export interface VoiceProfile {
  voiceId: string;
  tone: string;
  pace: "slow" | "normal" | "fast";
  pitch: "low" | "medium" | "high";
}

export interface CharacterReferenceSheets {
  front?: string;
  threeQuarter?: string;
  profile?: string;
  expressions?: string;
  fullBody?: string;
  actionPose?: string;
}

export interface CharacterAsset {
  id: string;
  projectId: string;
  name: string;
  role: string;
  bio: string;
  promptDna: string;
  wardrobe: string;
  voiceProfile: VoiceProfile;
  referenceImages: CharacterReferenceSheets;
  locked: boolean;
}

export interface LocationAsset {
  id: string;
  projectId: string;
  name: string;
  description: string;
  promptDna: string;
  lightingMood: string;
  referenceImage?: string;
  locked: boolean;
}

export interface PropAsset {
  id: string;
  projectId: string;
  name: string;
  description: string;
  promptDna: string;
  referenceImage?: string;
  locked: boolean;
}

export interface Scene {
  id: string;
  episodeId: string;
  projectId: string;
  sceneNumber: number;
  heading: string;
  summary: string;
  locationId?: string;
  mood: string;
  musicCue: string;
}

export type ShotType =
  | "Wide"
  | "Medium"
  | "Close-Up"
  | "Extreme Close-Up"
  | "Over-the-Shoulder"
  | "Tracking"
  | "Aerial";

export type CameraMove =
  | "Static"
  | "Slow Pan"
  | "Push In"
  | "Pull Out"
  | "Dolly Track"
  | "Handheld"
  | "Crane";

export interface DialogueLine {
  id: string;
  characterId?: string;
  characterName: string;
  text: string;
  audioPath?: string;
  durationSec?: number;
}

export interface MotionControlConfig {
  cameraPath:
    | "Static Locked"
    | "Slow Push-In"
    | "Slow Pull-Out"
    | "Tracking Left"
    | "Tracking Right"
    | "Orbit Arc"
    | "Crane Ascent"
    | "Handheld Breath"
    | "Whip Pan";
  motionIntensity: number; // 1 (subtle drift) to 10 (epic combat choreography)
  subjectAction:
    | "Subtle Breathing & Gaze"
    | "Walking / Striding"
    | "Dialogue Performance"
    | "Sword / Combat Choreography"
    | "Cinematic Reveal"
    | "Environmental Motion Only";
  lensFocalMm: 24 | 35 | 50 | 85 | 135;
  fps: 24 | 30 | 48;
  seedLock: boolean;
  lipSyncMode: "auto" | "dialogue" | "narrator_offscreen";
  /** Extra visual hold seconds after narration/dialogue ends for actor action/reaction (default 0.5s narration, 1.5s character acting) */
  actionPadSec?: number;
}

export interface ShotKeyframe {
  id: string;
  index: number;
  timeSec: number;
  role: "start" | "mid" | "end";
  prompt: string;
  imagePath?: string;
}

export interface Shot {
  id: string;
  sceneId: string;
  episodeId: string;
  projectId: string;
  shotNumber: number;
  shotType: ShotType;
  cameraMove: CameraMove;
  durationSec: number;
  actionPrompt: string;
  compiledPrompt: string;
  characterIds: string[];
  propIds: string[];
  motionControl?: MotionControlConfig;
  keyframes?: ShotKeyframe[];
  locationId?: string;
  dialogue: DialogueLine[];
  sfxPrompt: string;
  storyboardImagePath?: string;
  videoPath?: string;
  proxyPath?: string;
  status: "pending" | "storyboarded" | "rendering" | "ready" | "failed";
  error?: string;
}

export interface ShotReview {
  shotId: string;
  verdict: "approved" | "retake";
  note: string;
  /** Identifies the take that was judged, so a new render asks for a new verdict. */
  takeSignature: string;
  updatedAt: string;
}

export type TrackType = "video" | "audio" | "subtitle";
export type TrackRole =
  | "main_video"
  | "overlay_video"
  | "dialogue"
  | "sfx"
  | "music"
  | "subtitles";

export interface TimelineTrack {
  id: string;
  name: string;
  type: TrackType;
  role: TrackRole;
  muted: boolean;
  solo: boolean;
  locked: boolean;
  volume: number;
}

export interface ClipColorGrade {
  preset: "none" | "kodak_35mm" | "valinor_gold" | "angband_noir" | "teal_amber";
  exposure: number; // -0.5 to 0.5
  contrast: number; // 0.5 to 1.8
  saturation: number; // 0 to 2
  warmth: number; // -1 to 1
  vignette: boolean;
}

export type TransitionType = "cut" | "fade_black" | "cross_dissolve" | "dip_white";

export interface TimelineMarker {
  id: string;
  timeSec: number;
  label: string;
  color: string;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  type: TrackType;
  name: string;
  mediaPath?: string;
  proxyPath?: string;
  thumbnailPath?: string;
  subtitleText?: string;
  speakerName?: string;
  subtitleX?: number; // 10..90 (% from left, default 50 = centered)
  subtitleY?: number; // 8..96 (% from top, default 93 = bottom TV safe)
  shotId?: string;
  startSec: number;
  durationSec: number;
  trimInSec: number;
  trimOutSec: number;
  sourceDurationSec: number;
  volume: number;
  opacity: number;
  fadeInSec: number;
  fadeOutSec: number;
  transitionIn?: TransitionType;
  transitionOut?: TransitionType;
  colorGrade?: ClipColorGrade;
  speed: number;
  color?: string;
}

export interface TimelineCtaOverlay {
  subscribeEnabled: boolean;
  subscribeLabel: string;
  shopEnabled: boolean;
  shopLabel: string;
  shopUrl: string;
  intervalSec: number; // show 7s overlay every N seconds (default 480s) + at 90s
}

export interface TimelineState {
  episodeId: string;
  fps: number;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  markers?: TimelineMarker[];
  autoDuckMusic?: boolean;
  ctaOverlay?: TimelineCtaOverlay;
}

export interface McpToolInfo {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpServerConfig {
  id: string;
  name: string;
  transport: "stdio" | "http";
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
  enabled: boolean;
  discoveredTools?: McpToolInfo[];
}

export type VivixModelId =
  | "vivix-w1.2"
  | "vivix-w1.2-auto"
  | "vivix-w1.2-fast"
  | "vivix-w1.2-ultrafast";

export type VivixConditioningMode =
  | "auto"
  | "first_last_frame"
  | "first_frame"
  | "multimodal_refs"
  | "seamless_loop"
  | "avatar_a1";

export interface VivixSettings {
  apiKey: string;
  baseUrl: string;
  videoModel: VivixModelId;
  resolution: "720p" | "1080p" | "1440p";
  peMode: "standard" | "enhanced";
  conditioningMode: VivixConditioningMode;
  chainLastFrame: boolean;
  useA1ForDialogue: boolean;
  useRefAudioPacing?: boolean;
  qaAutoRetry?: boolean;
  audioBlendMode: "replace_with_canon" | "duck_native_ambience" | "keep_native";
  fallbackToLocalLtx: boolean;
  maxCreditsPerRun: number;
}

export interface ProviderTarget {
  provider:
    | "mock"
    | "gemini"
    | "mcp"
    | "antigravity"
    | "local_mlx"
    | "local_ltx"
    | "local_h3"
    | "minimax_h3"
    | "fal"
    | "replicate"
    | "openai"
    | "runway"
    | "kling"
    | "luma"
    | "higgsfield"
    | "elevenlabs"
    | "suno"
    | "vivix_w1"
    | "vivix_a1";
  mcpServerId?: string;
  mcpToolName?: string;
}

export interface ExternalApiSettings {
  falApiKey: string;
  replicateApiToken: string;
  openaiApiKey: string;
  runwayApiKey: string;
  klingAccessKey: string;
  klingSecretKey: string;
  lumaApiKey: string;
  higgsfieldApiKey: string;
  higgsfieldApiSecret: string;
  elevenlabsApiKey: string;
  sunoApiKey: string;
  sunoBaseUrl: string;
  civitaiApiKey?: string;
  hfToken?: string;
  deepseekApiKey?: string;
  deepseekBaseUrl?: string;
  deepseekModel?: string;
}

export type AgentJobType =
  | "generate_bible"
  | "generate_continuity"
  | "generate_storyboard"
  | "generate_character_image"
  | "generate_location_image"
  | "generate_prop_image"
  | "generate_storyboard_image"
  | "produce_shot_video"
  | "produce_shot_tts";

export interface AgentJob {
  id: string;
  projectId: string;
  jobType: AgentJobType;
  targetId?: string;
  status: "pending" | "in_progress" | "completed" | "failed";
  prompt: string;
  payload: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioSettings {
  gemini: {
    apiKey: string;
    textModel: string;
    imageModel: string;
    videoModel: string;
    ttsModel: string;
  };
  minimax?: {
    apiKey: string;
    baseUrl: string;
    videoModel: string;
    resolution: "768P" | "1080P" | "2K";
  };
  /** Reads public channel numbers for the Trend Lab. */
  youtube?: { apiKey: string };
  /** Makes 3D characters. Prepaid by the account holder. */
  tripo?: { apiKey: string };
  externalApis?: ExternalApiSettings;
  vivix?: VivixSettings;
  localMedia?: {
    mfluxBin: string;
    mfluxModel: string;
    mfluxQuantize: 4 | 8;
    ltxBin?: string;
    ltxModelRepo?: string;
    h3Bin: string;
    h3ModelDir: string;
  };
  mcpServers: McpServerConfig[];
  capabilityMap: {
    text: ProviderTarget;
    image: ProviderTarget;
    video: ProviderTarget;
    tts: ProviderTarget;
    music?: ProviderTarget;
  };
}

export interface ExportJob {
  id: string;
  episodeId: string;
  projectId: string;
  resolution: "720p" | "1080p" | "4k";
  burnSubtitles: boolean;
  status: "queued" | "rendering" | "completed" | "failed";
  progress: number;
  outputPath?: string;
  srtPath?: string;
  vttPath?: string;
  error?: string;
  createdAt: string;
}

export interface ProjectBundle {
  project: Project;
  chapters: Chapter[];
  episodes: Episode[];
  characters: CharacterAsset[];
  locations: LocationAsset[];
  props: PropAsset[];
  scenes: Scene[];
  shots: Shot[];
  timelines: Record<string, TimelineState>;
  exports: ExportJob[];
  agentJobs: AgentJob[];
}
