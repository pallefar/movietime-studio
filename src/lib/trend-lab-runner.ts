import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveMediaPath } from "./paths";
import { MAX_SHOTS, createFilm, getFilmView, type LabLine, type LabShot } from "./shot-lab";
import {
  planShots,
  readRecipe,
  recipeDir,
  recipeMedia,
  shotsFromCuts,
  updateRecipe,
  writeRecipe,
  type ChannelResult,
  type EngineId,
  type OurVersion,
  type Recipe,
} from "./trend-lab";
import type { Purpose } from "./trend-lab-score";
import { draftPrompt, getReaders, reviewVideo, watchVideo, writeDraft, type Media } from "./trend-lab-reader";
import { measureVideo, shotStrip, stackStrips } from "./video-measure";

const MAX_SECONDS = 300;
/** More shots than this are measured, but not shown to an AI model that looks at stills. */
const MAX_STILL_SHOTS = 80;
const ROWS = 4;

const g = globalThis as unknown as { __movietimeTrendLab?: Set<string> };
/** Work going on in this server. A recipe that says "working" but isn't in here was cut off by a restart. */
const running = (g.__movietimeTrendLab ??= new Set());

export const isRunning = (key: string) => running.has(key);

export class TrendRequestError extends Error {}

export const message = (err: unknown) => (err instanceof Error && err.message) || "Something went wrong";

export function background(key: string, work: () => Promise<void>, failed: (error: string) => void) {
  if (running.has(key)) throw new TrendRequestError("This is already being worked on");
  running.add(key);
  void work()
    .catch((err) => failed(message(err)))
    .finally(() => running.delete(key));
}

export const STOPPED = "The studio was restarted before this finished. Try again.";

/** The recipe as it is now, with work that a restart cut off shown as failed. */
export function currentRecipe(projectId: string, recipe: Recipe): Recipe {
  return {
    ...recipe,
    ...(recipe.status === "working" && !running.has(recipe.id) ? { status: "failed" as const, error: STOPPED } : {}),
    ours: recipe.ours.map((o) => (o.status === "working" && !running.has(o.id) ? { ...o, status: "failed" as const, error: STOPPED } : o)),
  };
}

export async function pickEngine(wanted: string | null, needsGemini: boolean): Promise<EngineId | null> {
  const ready = (await getReaders()).filter((r) => r.ready && (!needsGemini || r.id === "gemini")).map((r) => r.id);
  return ready.find((id) => id === wanted) ?? ready[0] ?? null;
}

// --- Taking a video apart ------------------------------------------------------------------------

/** Gets the video or, for a model that only sees pictures, its stills ready, and clears them up afterwards. */
async function withMedia<T>(recipe: Recipe, dir: string, engine: EngineId, use: (media: Media) => Promise<T>): Promise<T> {
  const video = recipe.source.file && path.join(dir, recipe.source.file);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "trend-lab-"));
  try {
    const sheets: string[] = [];
    if (engine === "claude") {
      const strips = recipe.shots.slice(0, MAX_STILL_SHOTS).flatMap((s) => (s.strip ? [resolveMediaPath(s.strip)] : []));
      if (strips.length === 0) throw new Error("There are no stills for Claude to look at");
      for (let i = 0; i < strips.length; i += ROWS) {
        const out = path.join(work, `sheet-${i}.jpg`);
        await stackStrips(strips.slice(i, i + ROWS), out);
        sheets.push(out);
      }
    }
    return await use({ video: video || null, sheets });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

interface Task {
  engine: EngineId | null;
  purpose: Purpose;
  /** Keep the description there is, and only score again. */
  scoreOnly?: boolean;
}

async function takeApart(projectId: string, id: string, { engine, purpose, scoreOnly }: Task): Promise<void> {
  const dir = recipeDir(projectId, id)!;
  const step = (text: string) => updateRecipe(projectId, id, (r) => void (r.step = text));
  const recipe = readRecipe(projectId, id)!;
  const video = recipe.source.file && path.join(dir, recipe.source.file);

  if (video && !recipe.measured) {
    step("Measuring the cuts and the sound");
    const measured = await measureVideo(video);
    if (measured.durationSec > MAX_SECONDS) throw new Error("This video is over 5 minutes. Cut out the part you want to study and add that.");
    const shots = shotsFromCuts(measured.cuts, measured.durationSec);
    step("Taking stills from every shot");
    for (let i = 0; i < shots.length; i += 4) {
      await Promise.all(
        shots.slice(i, i + 4).map(async (s) => {
          const file = `shot-${String(s.n).padStart(3, "0")}.jpg`;
          await shotStrip(video, s.start, s.end, path.join(dir, file));
          s.strip = recipeMedia(projectId, id, file);
        })
      );
    }
    const ratio = measured.width / measured.height;
    updateRecipe(projectId, id, (r) => {
      r.measured = measured;
      r.shots = shots;
      r.shape = ratio > 1.1 ? "wide" : ratio < 0.9 ? "vertical" : "square";
    });
  }

  if (engine && !scoreOnly) {
    step(engine === "gemini" ? "Gemini is watching the video" : "Claude is looking at the stills");
    const now = readRecipe(projectId, id);
    if (!now) return;
    try {
      const seen = await withMedia(now, dir, engine, (media) => watchVideo(now, engine, media));
      updateRecipe(projectId, id, (r) => {
        r.reading = seen.reading;
        r.shots = seen.shots;
        r.shape = r.shape ?? seen.shape;
        if (r.title === r.source.label && !r.source.ours && seen.title) r.title = seen.title;
      });
    } catch (err) {
      // What was measured is still worth keeping.
      if (!now.measured) throw err;
      updateRecipe(projectId, id, (r) => void (r.error = message(err)));
    }
  }

  const described = readRecipe(projectId, id);
  if (engine && described?.reading && !described.error) {
    step(engine === "gemini" ? "Gemini is scoring the video" : "Claude is scoring the video");
    try {
      const review = await withMedia(described, dir, engine, (media) => reviewVideo(described, engine, media, purpose));
      updateRecipe(projectId, id, (r) => void (r.review = review));
    } catch (err) {
      updateRecipe(projectId, id, (r) => void (r.error = `The video could not be scored. ${message(err)}`));
    }
  }
  updateRecipe(projectId, id, (r) => {
    r.status = "ready";
    r.step = "";
    r.missing = whatIsMissing(r);
  });
}

export function whatIsMissing(r: Pick<Recipe, "reading" | "measured" | "shots">): string[] {
  const out: string[] = [];
  if (!r.reading) out.push("No AI model has looked at this video yet, so only the measurements are filled in.");
  else {
    const unread = r.shots.filter((s) => !s.seen).length;
    if (unread > 0) out.push(`${unread} of ${r.shots.length} shots were not described.`);
    if (!r.reading.heard && r.measured?.hasAudio) out.push("Nobody listened to the sound, so speech, voice and music are not described. Gemini can hear it.");
  }
  if (!r.measured) out.push("The shot times are the AI model's estimates, because a link is not downloaded. Add the file for exact cuts.");
  else if (r.measured.hasAudio && r.measured.tempoBpm === null) out.push("No steady beat was found in the sound.");
  return out;
}

function start(projectId: string, id: string, task: Task) {
  background(
    id,
    () => takeApart(projectId, id, task),
    (error) =>
      updateRecipe(projectId, id, (r) => {
        r.status = "failed";
        r.step = "";
        r.error = error;
      })
  );
}

export async function addRecipe(
  projectId: string,
  source: { label: string; url: string | null; ours?: boolean; film?: string; result?: ChannelResult; video?: { ext: string; data: Buffer } },
  wanted: string | null,
  purpose: Purpose
): Promise<string> {
  const engine = wanted === "none" ? null : await pickEngine(wanted, !source.video);
  if (!source.video && !engine) {
    throw new TrendRequestError("Only Gemini can watch a link, and it needs an API key in Settings. Or save the video and add the file.");
  }
  const id = `r-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`;
  const file = source.video ? `source${source.video.ext}` : null;
  writeRecipe(projectId, {
    id,
    title: source.label,
    source: { kind: source.video ? "file" : "youtube", label: source.label, url: source.url, file, ours: source.ours, film: source.film, result: source.result },
    status: "working",
    step: "Starting",
    error: null,
    measured: null,
    shape: null,
    shots: [],
    reading: null,
    missing: [],
    ours: [],
    createdAt: new Date().toISOString(),
  });
  if (source.video) fs.writeFileSync(path.join(recipeDir(projectId, id)!, file!), source.video.data);
  start(projectId, id, { engine, purpose });
  return id;
}

/** Lets an AI model look or score again. Measurements are kept. */
export async function lookAgain(projectId: string, id: string, wanted: string | null, purpose: Purpose, scoreOnly: boolean): Promise<void> {
  const recipe = readRecipe(projectId, id);
  if (!recipe) throw new TrendRequestError("Recipe not found");
  const engine = await pickEngine(wanted, !recipe.source.file);
  if (!engine && (recipe.measured || !recipe.source.file)) throw new TrendRequestError("No AI model is set up on this computer yet");
  if (scoreOnly && !recipe.reading) throw new TrendRequestError("Let an AI model look at this video first");
  if (running.has(id)) throw new TrendRequestError("This is already being worked on");
  updateRecipe(projectId, id, (r) => {
    r.status = "working";
    r.step = "Starting";
    r.error = null;
  });
  start(projectId, id, { engine, purpose, scoreOnly });
}

// --- Making our own ------------------------------------------------------------------------------

export async function makeOurs(projectId: string, id: string, input: { title: string; idea: string; engine: string | null }): Promise<string> {
  const recipe = readRecipe(projectId, id);
  if (!recipe || recipe.shots.length === 0) throw new TrendRequestError("Take the video apart first");
  if (!input.title.trim()) throw new TrendRequestError("Give our version a name");
  if (!input.idea.trim()) throw new TrendRequestError("Say what our version is about");
  const engine = input.engine === "none" ? null : await pickEngine(input.engine, false);
  const version: OurVersion = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    idea: input.idea.trim(),
    status: "working",
    error: null,
    film: null,
    written: Boolean(engine),
    finished: null,
    createdAt: new Date().toISOString(),
  };
  updateRecipe(projectId, id, (r) => void r.ours.unshift(version));
  const change = (fn: (o: OurVersion) => void) =>
    updateRecipe(projectId, id, (r) => {
      const mine = r.ours.find((o) => o.id === version.id);
      if (mine) fn(mine);
    });
  background(
    version.id,
    async () => {
      const plan = planShots(recipe.shots, MAX_SHOTS);
      const draft = engine ? await writeDraft(engine, draftPrompt(recipe, plan, version.idea)) : null;
      const shots = plan.map((p, i): Partial<LabShot> => {
        const ours = draft?.shots.find((s) => s.n === i + 1);
        const was = p.from.seen;
        // Without a written shot list, the title says what kind of shot belongs here.
        const kind = [was?.role?.replace(/_/g, " "), was?.framing, was?.camera].filter(Boolean).join(", ").slice(0, 120);
        return {
          seconds: p.seconds,
          title: ours?.title ?? kind,
          scene: ours?.scene ?? "",
          action: ours?.action ?? "",
        };
      });
      const lines = (draft?.lines ?? []).flatMap((l, i): LabLine[] =>
        l.text && l.shot >= 1 && l.shot <= shots.length ? [{ id: `l${i + 1}`, shot: l.shot, at: 0.1, speaker: "narrator", text: l.text }] : []
      );
      const film = await createFilm(projectId, {
        title: version.title,
        shots: shots.length,
        vertical: recipe.shape !== "wide",
        plan: { shots, lines, look: draft?.look ?? undefined },
      });
      change((o) => {
        o.status = "ready";
        o.film = film;
      });
    },
    (error) =>
      change((o) => {
        o.status = "failed";
        o.error = error;
      })
  );
  return version.id;
}

function newestFilm(projectId: string, id: string, versionId: string) {
  const version = readRecipe(projectId, id)?.ours.find((o) => o.id === versionId);
  const view = version?.film ? getFilmView(projectId, version.film) : null;
  if (!version || !view) throw new TrendRequestError("This film is no longer in the Shot Lab");
  if (!view.finished[0]) throw new TrendRequestError("Finish the film in the Shot Lab first");
  return { title: version.title, file: view.finished[0] };
}

/** Takes our own finished film apart too, so it gets a score and improvements. */
export async function scoreOurs(projectId: string, id: string, versionId: string, wanted: string | null, purpose: Purpose): Promise<string> {
  const { title, file } = newestFilm(projectId, id, versionId);
  const data = fs.readFileSync(resolveMediaPath(file.path));
  return addRecipe(projectId, { label: `${title} (ours)`, url: null, ours: true, video: { ext: ".mp4", data } }, wanted, purpose);
}

/** Measures our newest finished film the same way, so the two rhythms can be laid side by side. */
export async function measureOurs(projectId: string, id: string, versionId: string): Promise<void> {
  const newest = newestFilm(projectId, id, versionId).file;
  const m = await measureVideo(resolveMediaPath(newest.path));
  updateRecipe(projectId, id, (r) => {
    const mine = r.ours.find((o) => o.id === versionId);
    if (mine) mine.finished = { file: newest.file, cuts: m.cuts, durationSec: m.durationSec, tempoBpm: m.tempoBpm };
  });
}
