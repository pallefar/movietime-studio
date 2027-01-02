import fs from "node:fs";
import type { Opening, Shape } from "./trend-ad-formats";
import path from "node:path";
import { getProject, listCharacters, listScenes, listShots } from "./db";
import { DATA_ROOT, resolveMediaPath } from "./paths";

/**
 * A film in the Shot Lab is one folder under motion_guides/. Its media are plain files named
 * "<version>_s<shot>_<take>.png|mp4", so work made by a script or by hand shows up next to the
 * studio's own takes. shot-lab.json keeps the words, the choices and how each studio take was made.
 */
const FILM_FILE = "shot-lab.json";
const SHOT_FILE = /^(.+?)_s0*(\d{1,3})(?:_(.+))?\.(png|jpe?g|webp|mp4)$/i;
const SHEET_FILE = /^sheet_(.+)\.(png|jpe?g|webp)$/i;
const MUSIC_FILE = /^music_.+\.(mp3|wav|m4a|aac|flac)$/i;
/** "Film_v3.mp4", or for an ad "Film_v3_A_square.mp4". */
const FINISHED_FILE = /^film_v0*(\d+)(?:_([abc]))?(?:_(vertical|square|wide))?\.mp4$/i;
export const MAX_SHOTS = 40;

/** The shots of one finished version. */
export const shotsFor = <T extends Pick<LabShot, "opening">>(shots: T[], opening: Opening | null | undefined): T[] =>
  shots.filter((s) => !s.opening || s.opening === opening);

export type SpeakerId = "narrator" | "hero" | "creature" | "woman";

export interface LabShot {
  n: number;
  title: string;
  seconds: number;
  /** What the still picture shows. */
  scene: string;
  /** What moves during the shot, people first, then the camera. */
  action: string;
  /** How closely a clip follows the 3D layout, 0 to 1. */
  control: number;
  /** File name of the clip used in the film. */
  pick: string | null;
  note: string;
  /** Verdicts on the film's checklist for the chosen clip. They are cleared when another clip is chosen. */
  checks: Record<string, "ok" | "wrong">;
  /** The layout that was looked at and approved, as "<file>:<time changed>", so a new layout needs a new OK. */
  layoutSeen?: string | null;
  /** An ad has several openings. A finished version uses one of them, and all shots without a letter. */
  opening?: Opening;
}

export interface LabLine {
  id: string;
  shot: number;
  /** Seconds after the start of the shot. */
  at: number;
  speaker: SpeakerId;
  text: string;
}

export interface LabSheet {
  file: string;
  name: string;
  /** What to take from the sheet, such as "the man's helm, armour and cloak". */
  apply: string;
}

export interface TakeRecord {
  kind: "paint" | "sheet" | "retouch" | "photo" | "clip";
  source: string | null;
  sheet: string | null;
  layout: string | null;
  depth: string | null;
  control: number | null;
  seed: number;
  prompt: string;
  /** A brightness problem found in a clip, such as a fade to black. */
  warning?: string | null;
  renderSec: number;
  madeAt: string;
}

export interface LabFilm {
  title: string;
  width: number;
  height: number;
  /** Added to every prompt, so all shots share one look. */
  look: string;
  shots: LabShot[];
  sheets: LabSheet[];
  /** What has to be right in every shot, such as "the dragon has no wings". */
  mustHave: string[];
  lines: LabLine[];
  music: string | null;
  clipSound: boolean;
  takes: Record<string, TakeRecord>;
  /** Only in ads: a label shown all the way through, and text over the last shot. Either can be empty. */
  ad?: { label: string; endText: string };
}

export interface LabTake {
  file: string;
  path: string;
  version: string;
  kind: "frame" | "clip";
  updatedAt: number;
  record: TakeRecord | null;
}

export interface LabShotView extends LabShot {
  layout: string | null;
  depth: string | null;
  layoutStamp: number;
  layoutOk: boolean;
  takes: LabTake[];
}

export interface LabFilmView extends Omit<LabFilm, "shots" | "takes" | "sheets"> {
  slug: string;
  shots: LabShotView[];
  sheets: Array<LabSheet & { path: string }>;
  musicFiles: string[];
  finished: Array<{ file: string; path: string; updatedAt: number; opening: Opening | null; shape: Shape | null }>;
}

/** The studio's own voice names for women (see KOKORO_VOICE_MAP in ffmpeg.ts). */
const FEMALE_VOICES = new Set(["Aoede", "Kore", "Puck"]);

const DEFAULT_LOOK =
  "Photoreal live-action film, natural light, real materials, 35mm lens, fine film grain.";

const labRoot = (projectId: string) => path.join(DATA_ROOT, "projects", projectId, "motion_guides");

function listFiles(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith("_") && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

const isVideo = (file: string) => /\.mp4$/i.test(file);

function parseShotFile(file: string) {
  const m = file.match(SHOT_FILE);
  if (!m) return null;
  const role = /depth/i.test(m[1]) ? "depth" : /layout|clay|previz/i.test(m[1]) ? "layout" : "take";
  return { role, version: m[1].replace(/_/g, " "), shot: Number(m[2]) } as const;
}

export interface FilmSummary {
  slug: string;
  title: string;
  shots: number;
}

export function listFilms(projectId: string): FilmSummary[] {
  let dirs: string[] = [];
  try {
    dirs = fs
      .readdirSync(labRoot(projectId), { withFileTypes: true })
      .filter((e) => e.isDirectory() && !/^[._]/.test(e.name))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
  return dirs.flatMap((slug) => {
    const film = readFilm(projectId, slug);
    return film ? [{ slug, title: film.title, shots: film.shots.length }] : [];
  });
}

/** The folder of a film. The slug has to match an existing folder, so a request can't reach outside the project. */
export function filmDir(projectId: string, slug: string): string | null {
  if (!/^[^/\\.][^/\\]*$/.test(slug) || !/^[\w-]+$/.test(projectId)) return null;
  const dir = path.join(labRoot(projectId), slug);
  return fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() ? dir : null;
}

export function newShot(n: number, over: Partial<LabShot> = {}): LabShot {
  return { n, title: "", seconds: 3.5, scene: "", action: "", control: 0.55, pick: null, note: "", checks: {}, ...over };
}

export function readFilm(projectId: string, slug: string): LabFilm | null {
  const dir = filmDir(projectId, slug);
  if (!dir) return null;
  const file = path.join(dir, FILM_FILE);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf-8")) as LabFilm;

  // A folder made outside the lab: build the film from its file names.
  const numbers = new Set<number>();
  for (const f of listFiles(dir)) {
    const parsed = parseShotFile(f);
    if (parsed && parsed.shot >= 1 && parsed.shot <= MAX_SHOTS) numbers.add(parsed.shot);
  }
  if (numbers.size === 0) return null;
  return {
    title: slug.replace(/[-_]+/g, " "),
    width: 576,
    height: 1024,
    look: DEFAULT_LOOK,
    shots: [...numbers].sort((a, b) => a - b).map((n) => newShot(n)),
    sheets: [],
    mustHave: [],
    lines: [],
    music: null,
    clipSound: true,
    takes: {},
  };
}

/** Reads, changes and writes the film in one step, so an edit and a finishing render can't undo each other. */
export function updateFilm(projectId: string, slug: string, change: (film: LabFilm) => void): LabFilm {
  const film = readFilm(projectId, slug);
  const dir = filmDir(projectId, slug);
  if (!film || !dir) throw new Error("Film not found");
  change(film);
  const tmp = path.join(dir, `_${FILM_FILE}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(film, null, 2));
  fs.renameSync(tmp, path.join(dir, FILM_FILE));
  return film;
}

/** Groups each version. Studio takes run in the order they were made; other files show the frame before its clip. */
function byVersion(a: LabTake, b: LabTake): number {
  if (a.version !== b.version) return a.version.localeCompare(b.version);
  if (!a.record && !b.record && a.kind !== b.kind) return a.kind === "frame" ? -1 : 1;
  return a.updatedAt - b.updatedAt;
}

export const layoutKey = (layout: string, stamp: number) => `${path.posix.basename(layout)}:${Math.round(stamp)}`;

export function getFilmView(projectId: string, slug: string): LabFilmView | null {
  const film = readFilm(projectId, slug);
  const dir = filmDir(projectId, slug);
  if (!film || !dir) return null;
  const { takes: records, ...rest } = film;
  const rel = (file: string) => path.posix.join("projects", projectId, "motion_guides", slug, file);
  const stamp = (file: string) => fs.statSync(path.join(dir, file), { throwIfNoEntry: false })?.mtimeMs ?? 0;
  const files = listFiles(dir);
  const shotFiles = files.flatMap((file) => {
    const parsed = parseShotFile(file);
    return parsed ? [{ file, ...parsed }] : [];
  });
  /** A moving layout is worth more than a still one, because it can guide the clip. */
  const guide = (role: "layout" | "depth", n: number) => {
    const found = shotFiles.filter((f) => f.role === role && f.shot === n);
    const uploaded = found.filter((f) => /^(layout|depth)_s/i.test(f.file));
    const from = uploaded.length > 0 ? uploaded : found;
    return (from.find((f) => isVideo(f.file)) ?? from[0])?.file ?? null;
  };
  const sheetFiles = files.filter((f) => SHEET_FILE.test(f));
  return {
    ...rest,
    slug,
    shots: film.shots.map((shot): LabShotView => {
      const takes = shotFiles
        .filter((f) => f.role === "take" && f.shot === shot.n)
        .map((f): LabTake => ({
          file: f.file,
          path: rel(f.file),
          version: f.version,
          kind: isVideo(f.file) ? "clip" : "frame",
          updatedAt: stamp(f.file),
          record: records[f.file] ?? null,
        }))
        .sort(byVersion);
      const layout = guide("layout", shot.n);
      const depth = guide("depth", shot.n);
      const layoutStamp = layout ? stamp(layout) : 0;
      return {
        ...shot,
        pick: takes.some((t) => t.file === shot.pick) ? shot.pick : null,
        layout: layout && rel(layout),
        depth: depth && rel(depth),
        layoutStamp,
        layoutOk: Boolean(layout) && shot.layoutSeen === layoutKey(layout!, layoutStamp),
        takes,
      };
    }),
    sheets: sheetFiles.map((file) => {
      const saved = film.sheets.find((s) => s.file === file);
      const name = file.match(SHEET_FILE)![1].replace(/_/g, " ");
      return { file, name: saved?.name || name, apply: saved?.apply || "", path: rel(file) };
    }),
    music: film.music && files.includes(film.music) ? film.music : null,
    musicFiles: files.filter((f) => MUSIC_FILE.test(f)),
    finished: files
      .filter((f) => FINISHED_FILE.test(f))
      .map((file) => {
        const [, , opening, shape] = file.match(FINISHED_FILE)!;
        return { file, path: rel(file), updatedAt: stamp(file), opening: (opening?.toUpperCase() as Opening) ?? null, shape: (shape?.toLowerCase() as Shape) ?? null };
      })
      .sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/** Starts an empty film, or one filled in from a storyboard scene. */
export async function createFilm(
  projectId: string,
  opts: {
    title: string;
    shots: number;
    vertical?: boolean;
    sceneId?: string;
    /** A shot list made elsewhere, such as in the Trend Lab. */
    plan?: { shots: Array<Partial<LabShot>>; lines: LabLine[]; look?: string };
  }
): Promise<string> {
  const project = await getProject(projectId);
  if (!project) throw new Error("Project not found");
  const base = slugify(opts.title);
  if (!base) throw new Error("Give the film a name");

  let shots = Array.from({ length: Math.min(MAX_SHOTS, Math.max(1, opts.shots)) }, (_, i) => newShot(i + 1));
  let lines: LabLine[] = [];
  let look = DEFAULT_LOOK;
  let portraits: Array<{ from: string; sheet: LabSheet }> = [];
  if (opts.plan) {
    shots = opts.plan.shots.slice(0, MAX_SHOTS).map((s, i) => newShot(i + 1, s));
    lines = opts.plan.lines;
    look = opts.plan.look || DEFAULT_LOOK;
  } else if (opts.sceneId) {
    const [scenes, allShots, cast] = await Promise.all([
      listScenes(projectId),
      listShots(projectId),
      listCharacters(projectId),
    ]);
    if (!scenes.some((s) => s.id === opts.sceneId)) throw new Error("Scene not found");
    const sceneShots = allShots
      .filter((s) => s.sceneId === opts.sceneId)
      .sort((a, b) => a.shotNumber - b.shotNumber)
      .slice(0, MAX_SHOTS);
    if (sceneShots.length === 0) throw new Error("This scene has no shots yet. Break it down in Storyboard first.");
    shots = sceneShots.map((s, i) =>
      newShot(i + 1, {
        title: `${s.shotType}, ${s.cameraMove.toLowerCase()}`,
        seconds: Math.min(8, Math.max(2, Math.round(s.durationSec * 2) / 2)),
        scene: s.actionPrompt,
        action: s.actionPrompt,
      })
    );
    const women = new Set(cast.filter((c) => FEMALE_VOICES.has(c.voiceProfile?.voiceId)).map((c) => c.id));
    lines = sceneShots.flatMap((s, i) =>
      s.dialogue
        .filter((d) => d.text.trim())
        .map((d, j): LabLine => ({
          id: `l${i + 1}-${j + 1}`,
          shot: i + 1,
          at: Math.min(0.3 + j * 2, Math.max(0, s.durationSec - 1)),
          speaker: !d.characterId ? "narrator" : women.has(d.characterId) ? "woman" : "hero",
          text: d.text.trim(),
        }))
    );
    const inScene = new Set(sceneShots.flatMap((s) => s.characterIds));
    portraits = cast
      .filter((c) => inScene.has(c.id))
      .flatMap((c) => {
        const r = c.referenceImages || {};
        const from = [r.fullBody, r.front, r.threeQuarter].find(
          (p) => p && /\.(png|jpe?g|webp)$/i.test(p) && fs.existsSync(resolveMediaPath(p))
        );
        if (!from) return [];
        const file = `Sheet_${slugify(c.name)}${path.extname(from).toLowerCase()}`;
        return [{ from, sheet: { file, name: c.name, apply: c.wardrobe ? `${c.name}: ${c.wardrobe}` : "" } }];
      });
    const guide = project.visualStyleGuide;
    look = [guide?.lightingStyle, guide?.colorPalette, guide?.lensAndFilm, DEFAULT_LOOK].filter(Boolean).join(" ");
  }

  const vertical = opts.vertical ?? project.aspectRatio === "9:16";
  const film: LabFilm = {
    title: opts.title.trim().slice(0, 120),
    width: vertical ? 576 : 1024,
    height: vertical ? 1024 : 576,
    look,
    shots,
    sheets: portraits.map((p) => p.sheet),
    mustHave: [],
    lines,
    music: null,
    clipSound: true,
    takes: {},
  };
  const root = labRoot(projectId);
  let slug = base;
  for (let i = 2; fs.existsSync(path.join(root, slug)); i++) slug = `${base}-${i}`;
  fs.mkdirSync(path.join(root, slug), { recursive: true });
  for (const p of portraits) fs.copyFileSync(resolveMediaPath(p.from), path.join(root, slug, p.sheet.file));
  fs.writeFileSync(path.join(root, slug, FILM_FILE), JSON.stringify(film, null, 2));
  return slug;
}

/** Saves an uploaded file under the name the lab looks for. Returns the file name. */
export function saveUpload(
  projectId: string,
  slug: string,
  target: { slot: "layout" | "depth" | "frame" | "clip" | "sheet" | "music"; shot?: number; name?: string },
  original: string,
  data: Buffer
): string {
  const dir = filmDir(projectId, slug);
  if (!dir) throw new Error("Film not found");
  const ext = path.extname(original).toLowerCase();
  const picture = /^\.(png|jpe?g|webp)$/.test(ext);
  const video = ext === ".mp4";
  const allowed = {
    layout: picture || video,
    depth: video,
    frame: picture,
    clip: video,
    sheet: picture,
    music: /^\.(mp3|wav|m4a|aac|flac)$/.test(ext),
  }[target.slot];
  if (!allowed) throw new Error("That file type doesn't fit here");
  const label = slugify((target.name || path.basename(original, ext)).replace(/^(sheet|music)[_-]/i, "")) || "file";
  const file =
    target.slot === "sheet"
      ? `Sheet_${label}${ext}`
      : target.slot === "music"
        ? `Music_${label}${ext}`
        : target.slot === "layout" || target.slot === "depth"
          ? `${target.slot === "layout" ? "Layout" : "Depth"}_s${target.shot}${ext}`
          : nextTakeFile(dir, "Upload", target.shot!, ext.slice(1));
  fs.writeFileSync(path.join(dir, file), data);
  return file;
}

/** A free file name for a sheet, so a reference taken from a shot never replaces an existing sheet. */
export function nextSheetFile(dir: string, name: string): string {
  const base = slugify(name) || "reference";
  const used = listFiles(dir).map((f) => f.replace(/\.\w+$/, "").toLowerCase());
  let label = base;
  for (let i = 2; used.includes(`sheet_${label}`); i++) label = `${base}-${i}`;
  return `Sheet_${label}.png`;
}

export function nextTakeFile(dir: string, version: string, shot: number, ext: string): string {
  for (let i = 1; ; i++) {
    const stem = `${version}_s${shot}_t${i}`;
    if (!listFiles(dir).some((f) => f.startsWith(`${stem}.`))) return `${stem}.${ext}`;
  }
}

export function nextFilmFile(dir: string, parts: Array<string | null | undefined> = []): string {
  const used = listFiles(dir).map((f) => Number(f.match(FINISHED_FILE)?.[1] ?? 0));
  return `${[`Film_v${Math.max(0, ...used) + 1}`, ...parts.filter(Boolean)].join("_")}.mp4`;
}
