export type VideoTargetEngine =
  | "happywan_higgsfield"
  | "local_mlx_ltx23"
  | "rtx3090_ltx"
  | "rtx3090_h3"
  | "wan_22"
  | "custom";

export type ProductionFormat =
  | "feature_movie_scene"
  | "series_episode"
  | "explainer_sequence"
  | "viral_short"
  | "trailer";

export type LlmProviderId = "gemini" | "openai" | "openrouter" | "anthropic" | "ollama";

export const PRODUCTION_FORMAT_OPTIONS: Array<{
  id: ProductionFormat;
  label: string;
  defaultDurationSec: number;
  defaultShotCount: number;
  description: string;
}> = [
  {
    id: "feature_movie_scene",
    label: "Feature Movie Scene",
    defaultDurationSec: 45,
    defaultShotCount: 12,
    description: "Multi-beat cinema sequence (30–90s) that can be stitched with other scenes into a full feature film.",
  },
  {
    id: "series_episode",
    label: "Animated Series Episode",
    defaultDurationSec: 30,
    defaultShotCount: 8,
    description: "Book-to-series episode scene with canon continuity, narrator voiceover, and character dialogue.",
  },
  {
    id: "viral_short",
    label: "Viral Short / Reel (15–30s)",
    defaultDurationSec: 20,
    defaultShotCount: 6,
    description: "Fast-paced hook + action + reveal sequence designed for YouTube Shorts, Reels, and TikTok.",
  },
  {
    id: "explainer_sequence",
    label: "Lore Explainer Sequence",
    defaultDurationSec: 35,
    defaultShotCount: 8,
    description: "Narrated visual essay beat with sweeping camera moves and epic scale comparisons.",
  },
  {
    id: "trailer",
    label: "Cinematic Trailer",
    defaultDurationSec: 30,
    defaultShotCount: 10,
    description: "High-impact rapid hard cuts building to a dramatic final reveal.",
  },
];

export interface CppDialogueCue {
  id: string;
  speaker: string;
  role: "narrator" | "character";
  text: string;
  voiceHint?: string;
  audioPath?: string;
  durationSec?: number;
}

export interface CppShotSpec {
  shotNumber: number;
  name: string;
  frames: number;
  lensMm: number;
  cameraPosition: string;
  cameraMove: string;
  action: string;
  viewerLearns: string;
  greyboxNotes?: string;
  dialogue: CppDialogueCue[];
  sfxCue?: string;
  videoPath?: string;
  wireVideoPath?: string;
}

export interface CppReferenceSpec {
  id: string;
  tag: string; // e.g. "@image1"
  kind: "character_sheet" | "creature_sheet" | "location_plate" | "closeup_insert";
  title: string;
  usedInShots: string;
  prompt: string;
  imagePath?: string;
}

export interface CppRenderMetadata {
  renderer: string;
  exportSec: number;
  totalFrames: number;
  fps: number;
  durationSec: number;
  fullVideoPath?: string;
  wireVideoPath?: string;
  renderedAt: string;
}

export interface CppMotionGuideProject {
  slug: string;
  title: string;
  subtitle: string;
  bookSource: string;
  idea: string;
  locationWeather: string;
  subjectsScale: string;
  fps: number;
  targetDurationSec: number;
  productionFormat?: ProductionFormat;
  sequenceGroup?: string; // e.g. "silmarillion-part6" to stitch multiple scenes into a full movie/episode
  sceneOrder?: number;
  targetEngine: VideoTargetEngine;
  colorKey: string;
  continuityRules: string;
  visualStyle: string;
  audioDesign: string;
  exclusions: string;
  consistencyCheck: string;
  shots: CppShotSpec[];
  references: CppReferenceSpec[];
  cppCode: string;
  linkedEpisodeId?: string;
  lastRender?: CppRenderMetadata;
  updatedAt: string;
}

/**
 * Complete Prompt Library from cth9191/cpp-motion-guide (WORKFLOW.md, WHITEOUT.md, PROMPT.txt)
 */
export const CPP_PROMPT_TEMPLATES = {
  shotList: {
    id: "shot_list",
    step: 1,
    title: "Step 1 · Shot List (Whole Frames at 24 fps)",
    source: "WORKFLOW.md / WHITEOUT.md",
    template: `Turn my idea into a shot list. Start with the table and wait before coding.

Idea: [one or two sentences]
Location, time and weather: [setting]
Subjects and their real sizes: [subjects]
Length: [seconds] at 24 fps. Number of shots: [count]

For each shot give the start time, end time, frame count, camera position,
lens in mm, camera movement, action, spoken dialogue/narration, and what the viewer learns.
Time the cuts in whole frames. Check that the total is exact.
Put the camera somewhere a crew could put it. Give large subjects a familiar
object for scale. Flag what the greybox cannot show, such as blowing snow, sparks, or mist.`,
  },
  cppMotionGuide: {
    id: "cpp_motion_guide",
    step: 2,
    title: "Step 2 · C++ 3D Motion Guide Builder (Mac Metal / Windows D3D11)",
    source: "PROMPT.txt",
    template: `Turn my shot list into a silent 1080p motion guide using local_engines/cpp-motion-guide.

Read README.md, films/starter/film.cpp and engine/scene.hpp. Detect my OS.
On Mac, check the tools with python3 mac_guide.py --check and use
python3 mac_guide.py for the commands below. Let it select Metal or CPU.
On Windows, run python doctor.py and use python guide.py.

Use --new with a unique lowercase name. Edit only that new film folder.
Block the action with simple shapes and clear silhouettes. Set each camera
position, lens and move. Keep scale and screen direction consistent.
Use whole frames and check that the shots add up to the requested length.

Run the launcher with the film name and --info. Preview the hardest shot
with --shot N, then render the full film. Inspect the start, middle and end
of each shot and both sides of every cut in the MP4. Fix unclear action and render again.

Return the MP4 path, shot timings, renderer, export time and replay command.
Keep authoring time separate from export time. Stop before any cloud job.`,
  },
  characterSheet: {
    id: "character_sheet",
    step: 3,
    title: "Step 3A · Character / Creature Continuity Sheet",
    source: "WHITEOUT.md",
    template: `Three photos of the same [character or creature] in one wide image.
Left, a full-body front view. Centre, a full [side or back] view at the
same scale. Right, a close view of [detail the audience needs to see].
Match [silhouette], [proportions] and [two identifying marks] in every view.
Use [design reference] for shape and [material reference] for texture.
Light from [source] catches [surface]. [Area] stays in shadow.`,
  },
  locationPlate: {
    id: "location_plate",
    step: 3,
    title: "Step 3B · Location or Close-Up Plate (16:9)",
    source: "WHITEOUT.md",
    template: `A single 16:9 photograph of [subject] at [place and time].
The camera is [height] above [surface] with a [lens] mm lens.
Place [object] on [side of frame]. Leave [area] empty for [action].
[Weather] hides [part of the distance]. [Light source] catches [detail].
[Two visible surface details]. [Colour and exposure].`,
  },
  motionGuidedVideo: {
    id: "motion_guided_video",
    step: 4,
    title: "Step 4 · Motion-Guided Video Prompt (HappyWan / MLX / RTX 3090)",
    source: "WORKFLOW.md / WHITEOUT.md",
    template: `[GOAL]
A [duration] film in [number] shots. [Who is here? What changes? What should the audience discover at the end?]

[REFERENCES]
@video1 sets the cuts, lenses, framing, scale and timing of major events.
Treat the figures as marks for position, size and intent. Give them a
fresh performance between those marks.
[Explain the colours and shapes in the guide.]
@image1 defines [subject, proportions and movement].
@image2 defines [character and costume].
@image3 defines [place, weather and light].

[CONTINUITY]
[Who stays where? What stays the same size? Which way do they move?]

[TIMED SHOTS]
Shot 1 ([start]-[end]s), [lens and camera move]. [What we see first,
what moves, what stays still and what we see at the cut.]

[VISUAL STYLE]
[Light, colour, textures, weather and how weight affects movement.]

[AUDIO]
[Sound cues, narration, and dialogue lines with exact entry times.]

[EXCLUSIONS]
Leave out the guide shapes, marker colours, rigid movement, reference panels and sheet backgrounds.

[MAINTAIN CONSISTENCY]
Check subject identity, screen position and cut timing against @video1 and references.`,
  },
  singleShotRevealFix: {
    id: "single_shot_reveal_fix",
    step: 5,
    title: "Step 5A · Single-Shot Reveal Fix (First & Last Frame)",
    source: "WHITEOUT.md",
    template: `One continuous [duration] shot. Lock the camera and keep [foreground]
fixed. For the first [time], show only [opening image].
Over the next [time], [physical change] reveals [first faint detail],
then [second detail], then [most important detail] last.
Hold the final frame for [time]. Only [small movement] continues.`,
  },
  shorterGuideFix: {
    id: "shorter_guide_fix",
    step: 5,
    title: "Step 5B · Ending / Timing Fix With Shorter C++ Guide",
    source: "WHITEOUT.md",
    template: `One unbroken [duration] wide shot. @image1 sets the view and scale.
@video1 sets the camera path and timing. Keep [large subject] still.
Only [one detail] moves quickly.
At [time] it moves toward [target A]. Hold.
At [time] it flicks toward [target B]. Hold.
At [time] it turns toward [final target]. Hold through the last frame.
The camera [movement] and comes to rest as [final action].`,
  },
} as const;

export const VIDEO_ENGINE_OPTIONS: Array<{
  id: VideoTargetEngine;
  label: string;
  badge: string;
  description: string;
}> = [
  {
    id: "happywan_higgsfield",
    label: "HappyWan (Higgsfield / Multi-Ref)",
    badge: "Motion + Multi-Image",
    description: "Takes @video1 (C++ 3D guide) + @image1..N continuity sheets in one continuous multi-shot pass.",
  },
  {
    id: "local_mlx_ltx23",
    label: "Apple Silicon MLX (LTX-2.3 Q4)",
    badge: "Local Mac M5 Max",
    description: "Zero-cost native MLX shot-by-shot rendering using Z-Image-Turbo plates + C++ camera choreography.",
  },
  {
    id: "rtx3090_ltx",
    label: "Windows RTX 3090 (LTX-Video Distilled)",
    badge: "LAN / Cloud GPU",
    description: "Fast 24GB VRAM shot-by-shot series rendering guided by C++ timing and reference keyframes.",
  },
  {
    id: "rtx3090_h3",
    label: "Windows RTX 3090 (MiniMax-H3 Q4_K)",
    badge: "Cinema + Native Audio",
    description: "High-detail cinema video + native stereo SFX paired with dual-track auto-ducked narration.",
  },
  {
    id: "wan_22",
    label: "Wan 2.2 / Veo / Kling (External)",
    badge: "Flexible Export",
    description: "Exports the exact C++ 1080p MP4 + per-shot cuts + full WHITEOUT-style structured prompt.",
  },
  {
    id: "custom",
    label: "Custom Pipeline",
    badge: "Any Backend",
    description: "Use your own video model or MCP integration with the compiled C++ motion guide and shot manifest.",
  },
];

export function computeShotTimings(shots: CppShotSpec[], fps = 24) {
  let cursor = 0;
  return shots.map((sh) => {
    const startFrame = cursor;
    const endFrame = cursor + sh.frames;
    const startSec = Number((startFrame / fps).toFixed(3));
    const endSec = Number((endFrame / fps).toFixed(3));
    const durationSec = Number((sh.frames / fps).toFixed(3));
    cursor = endFrame;
    return {
      ...sh,
      startFrame,
      endFrame,
      startSec,
      endSec,
      durationSec,
    };
  });
}

export function compileMotionGuidedPrompt(project: CppMotionGuideProject): string {
  const fps = project.fps || 24;
  const timed = computeShotTimings(project.shots, fps);
  const totalFrames = timed.reduce((acc, s) => acc + s.frames, 0);
  const totalSec = (totalFrames / fps).toFixed(2).replace(/\.00$/, "");

  const refLines = project.references
    .map((r) => `${r.tag} (${r.title}) — used in ${r.usedInShots}: ${r.prompt.split("\n")[0]}`)
    .join("\n");

  const shotLines = timed
    .map((sh) => {
      const dlg = sh.dialogue.length
        ? " Dialogue/Narration: " +
          sh.dialogue.map((d) => `${d.speaker} (${d.role}): "${d.text}"`).join(" / ")
        : "";
      const sfx = sh.sfxCue ? ` SFX: ${sh.sfxCue}.` : "";
      return `Shot ${sh.shotNumber} — ${sh.name} (${sh.startSec}s–${sh.endSec}s, ${sh.frames}f), ${sh.lensMm}mm, ${sh.cameraMove} (${sh.cameraPosition}). ${sh.action}${dlg}${sfx}`;
    })
    .join("\n\n");

  return `[GOAL]
A ${totalSec}-second film in ${timed.length} hard-cut shots (${totalFrames} frames at ${fps} fps) adapted from ${project.bookSource}. ${project.idea}

[REFERENCES]
Each reference has one job.

@video1 is the C++ 3D blocking and camera reference (${project.slug}-guide.mp4). Match the cuts and framing exactly. Follow the lenses, camera paths, screen direction, and timing of every beat. Treat the 3D shapes as position, scale, and intent markers. Give the characters natural weight, cloth motion, facial performance, and atmospheric lighting. Keep the greybox materials and simple guide geometry out of the finished picture.

Color Key in @video1:
${project.colorKey}

${refLines || "@image1..N — Attach character continuity sheets and location plates in upload order."}

[CONTINUITY]
${project.continuityRules}

[STAGE 1 | 0–${totalSec}s | ${timed.length} shots, hard cuts where @video1 cuts]
${shotLines}

[VISUAL STYLE]
${project.visualStyle}
Optical & Material Truth: Shot on 35mm anamorphic cinema lens with shallow depth of field, slightly underexposed natural twilight, fine organic film grain in shadows, warm firelight rimming matte chipped iron and dry ash-dusted scales while faces fall into deep chiaroscuro shadow. Heavy fabrics lag naturally with inertia; sparks arc with real gravity; massive creatures turn slowly with immense weight while eye pupils dart fast.

[AUDIO]
${project.audioDesign}

[EXCLUSIONS]
${project.exclusions} No greybox polygons, no flat plastic skin, no rigid robotic motion, no extra cuts, no text or watermarks.

[MAINTAIN CONSISTENCY]
${project.consistencyCheck}`;
}
