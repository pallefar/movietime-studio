import fs from "node:fs";
import path from "node:path";
import { DATA_ROOT } from "./paths";
import type { Review } from "./trend-lab-score";
import type { VideoMeasure } from "./video-measure";

/**
 * The Trend Lab keeps one folder per studied video under trend_lab/. recipe.json holds what was measured and
 * what an AI model saw. Anything that could not be read stays null and is listed in `missing`, never filled in.
 */
export const ROLES = ["hook", "setup", "build", "turn", "reveal", "proof", "offer", "call_to_action", "ending", "other"] as const;
export const TECHNIQUES = [
  "image_to_video",
  "text_to_video",
  "start_end_frames",
  "video_to_video",
  "talking_avatar",
  "3d_guided",
  "still_with_camera_move",
  "real_footage",
  "motion_graphics",
  "unclear",
] as const;
export type Role = (typeof ROLES)[number];
export type Technique = (typeof TECHNIQUES)[number];
export type Confidence = "low" | "medium" | "high";

export interface ShotReading {
  role: Role | null;
  framing: string | null;
  camera: string | null;
  subject: string | null;
  action: string | null;
  onScreenText: string | null;
  speech: string | null;
  technique: Technique | null;
}

export interface RecipeShot {
  n: number;
  start: number;
  end: number;
  /** Picture with the start, middle and end of the shot. Null for a link, because nothing is downloaded. */
  strip: string | null;
  seen: ShotReading | null;
  /** In a template: what the shot is for. */
  job?: string;
}

export interface Reading {
  engine: EngineId;
  /** Whether the model could hear the sound. */
  heard: boolean;
  summary: string | null;
  hook: string | null;
  hookWhy: string | null;
  structure: string | null;
  captions: string | null;
  music: string | null;
  voice: string | null;
  method: Array<{ technique: Technique; confidence: Confidence; reason: string }>;
  madeWithAi: { verdict: "yes" | "partly" | "no" | "unsure"; reason: string } | null;
}

export type EngineId = "gemini" | "claude";

export interface OurVersion {
  id: string;
  title: string;
  idea: string;
  status: "working" | "ready" | "failed";
  error: string | null;
  /** The film's folder in the Shot Lab. */
  film: string | null;
  /** True when an AI model wrote the shots; otherwise only the timing was carried over. */
  written: boolean;
  /** Measured from the newest finished film. */
  finished: { file: string; cuts: number[]; durationSec: number; tempoBpm: number | null } | null;
  createdAt: string;
}

/** How a video did in its channel. `times` compares its views with the channel's other short videos of that time. */
export interface ChannelResult {
  channel: string;
  views: number;
  times: number;
}

export interface Recipe {
  id: string;
  title: string;
  /** `ours` marks a film we made, which keeps its own name. `film` says which finished file, as "<film>/<file>". */
  source: { kind: "file" | "youtube" | "template"; label: string; url: string | null; file: string | null; ours?: boolean; film?: string; result?: ChannelResult };
  status: "working" | "ready" | "failed";
  step: string;
  error: string | null;
  /** Null for a link: shot times then come from the AI model and are estimates. */
  measured: VideoMeasure | null;
  shape: "vertical" | "wide" | "square" | null;
  shots: RecipeShot[];
  reading: Reading | null;
  /** Missing in recipes made before scoring existed. */
  review?: Review | null;
  missing: string[];
  ours: OurVersion[];
  createdAt: string;
}

const RECIPE_FILE = "recipe.json";
const root = (projectId: string) => path.join(DATA_ROOT, "projects", projectId, "trend_lab");

/** The folder of a recipe. Both ids are checked, so a request can't reach outside the project. */
export function recipeDir(projectId: string, id: string): string | null {
  if (!/^[\w-]+$/.test(projectId) || !/^[\w-]+$/.test(id)) return null;
  return path.join(root(projectId), id);
}

export const recipeMedia = (projectId: string, id: string, file: string) =>
  path.posix.join("projects", projectId, "trend_lab", id, file);

export function readRecipe(projectId: string, id: string): Recipe | null {
  const dir = recipeDir(projectId, id);
  const file = dir && path.join(dir, RECIPE_FILE);
  if (!file || !fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf-8")) as Recipe;
}

export function writeRecipe(projectId: string, recipe: Recipe): void {
  const dir = recipeDir(projectId, recipe.id);
  if (!dir) throw new Error("Recipe not found");
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `_${RECIPE_FILE}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(recipe, null, 2));
  fs.renameSync(tmp, path.join(dir, RECIPE_FILE));
}

/** Reads, changes and writes in one step. Does nothing when the recipe was deleted in the meantime. */
export function updateRecipe(projectId: string, id: string, change: (recipe: Recipe) => void): void {
  const recipe = readRecipe(projectId, id);
  if (!recipe) return;
  change(recipe);
  writeRecipe(projectId, recipe);
}

export function listRecipes(projectId: string, kind: "video" | "template" = "video"): Recipe[] {
  if (!/^[\w-]+$/.test(projectId)) return [];
  let ids: string[] = [];
  try {
    ids = fs.readdirSync(root(projectId), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return [];
  }
  return ids
    .flatMap((id) => readRecipe(projectId, id) ?? [])
    .filter((r) => (r.source.kind === "template") === (kind === "template"))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function deleteRecipe(projectId: string, id: string): void {
  const dir = recipeDir(projectId, id);
  if (dir && readRecipe(projectId, id)) fs.rmSync(dir, { recursive: true, force: true });
}

export type LinkCheck = { kind: "youtube"; url: string } | { kind: "other"; site: string } | { kind: "invalid" };

/** Only public YouTube links can be watched directly. Every other site needs the video as a file. */
export function checkLink(raw: string): LinkCheck {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { kind: "invalid" };
  }
  if (!/^https?:$/.test(url.protocol)) return { kind: "invalid" };
  const host = url.hostname.replace(/^(www|m|music|vm|vt|web)\./, "");
  if (host === "youtube.com" || host === "youtu.be") {
    const id = host === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v") || url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? { kind: "youtube", url: `https://www.youtube.com/watch?v=${id}` } : { kind: "invalid" };
  }
  const names: Record<string, string> = { "tiktok.com": "TikTok", "instagram.com": "Instagram", "facebook.com": "Facebook", "fb.watch": "Facebook" };
  return { kind: "other", site: names[host] ?? host };
}

/** Turns measured cuts into numbered shots. */
export function shotsFromCuts(cuts: number[], durationSec: number): RecipeShot[] {
  const starts = [0, ...cuts];
  return starts.map((start, i) => ({ n: i + 1, start, end: starts[i + 1] ?? durationSec, strip: null, seen: null }));
}

export interface PlannedShot {
  seconds: number;
  from: RecipeShot;
}

/** The Shot Lab makes clips of up to 8 seconds, so a longer shot becomes several that follow on. */
export function planShots(shots: RecipeShot[], max: number): PlannedShot[] {
  return shots
    .flatMap((from) => {
      const length = Math.max(0.25, from.end - from.start);
      const parts = Math.ceil(length / 8);
      return Array.from({ length: parts }, () => ({ seconds: Number((length / parts).toFixed(2)), from }));
    })
    .slice(0, max);
}
