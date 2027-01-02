import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { QUALITY, moveName, movesFor, type Character3d, type Quality } from "./characters-3d-options";
import { listCharacters, upsertCharacter } from "./db";
import { runFfmpeg } from "./ffmpeg";
import { DATA_ROOT, getProjectSubdir, resolveMediaPath, toRelativeMediaPath } from "./paths";
import { TripoError, TripoTaskFailed, downloadModel, readTask, startTask, tripoKey, uploadPicture } from "./tripo";

/** A request the page can put right, as opposed to a fault. */
export class CharacterRequestError extends Error {}

/** Each character is a folder characters_3d/c3-<id>/ with character.json, the picture and the models. */
const FILE = "character.json";
const root = (projectId: string) => path.join(DATA_ROOT, "projects", projectId, "characters_3d");
const POLL_MS = process.env.MOVIETIME_TRIPO_API_URL ? 200 : 4000;
const WAIT_MS = 45 * 60_000;

const g = globalThis as unknown as { __movietimeCharacters3d?: Set<string> };
/** Characters this server is working on. */
const running = (g.__movietimeCharacters3d ??= new Set());

const dirOf = (projectId: string, id: string) => {
  if (!/^[\w-]+$/.test(projectId) || !/^c3-[\w-]+$/.test(id)) throw new CharacterRequestError("That character is gone");
  return path.join(root(projectId), id);
};

function read(projectId: string, id: string): Character3d {
  try {
    return JSON.parse(fs.readFileSync(path.join(dirOf(projectId, id), FILE), "utf-8")) as Character3d;
  } catch {
    throw new CharacterRequestError("That character is gone");
  }
}

function write(projectId: string, c: Character3d): void {
  const file = path.join(dirOf(projectId, c.id), FILE);
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(c, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

const update = (projectId: string, id: string, change: Partial<Character3d>) => write(projectId, { ...read(projectId, id), ...change });

/** All characters. Work that was paid for and cut off by a restart is picked up again here. */
export function listCharacters3d(projectId: string): Character3d[] {
  if (!/^[\w-]+$/.test(projectId) || !fs.existsSync(root(projectId))) return [];
  return fs
    .readdirSync(root(projectId))
    .filter((id) => fs.existsSync(path.join(root(projectId), id, FILE)))
    .map((id) => {
      const c = read(projectId, id);
      if (c.status === "working" && !running.has(id)) {
        if (c.job) void run(projectId, id, async () => c.job!);
        else update(projectId, id, { status: "failed", step: null, error: "The studio was restarted before Tripo had the work. Nothing was started." });
        return read(projectId, id);
      }
      return c;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const STEPS = { model: "Tripo is making the model", check: "Checking whether it can move", rig: "Tripo is adding the skeleton", move: "Tripo is adding the movement" };

type Job = NonNullable<Character3d["job"]>;

/** Starts a task, waits for it and saves what it made. A new model goes straight on to the free check. */
async function run(projectId: string, id: string, begin: () => Promise<Job>): Promise<void> {
  running.add(id);
  try {
    let job: Job | null = await begin();
    while (job) {
      update(projectId, id, { status: "working", job, step: STEPS[job.kind], error: null });
      job = await finish(projectId, id, job);
    }
    update(projectId, id, { status: "ready", job: null, step: null });
  } catch (err) {
    // A task that is still going keeps its number, so Try again waits for it and doesn't pay twice.
    const over = err instanceof TripoTaskFailed;
    try {
      const c = read(projectId, id);
      update(projectId, id, { status: "failed", step: null, error: err instanceof Error ? err.message : "Something went wrong", job: over ? null : c.job });
    } catch {
      // The character was deleted meanwhile.
    }
  } finally {
    running.delete(id);
  }
}

async function finish(projectId: string, id: string, job: Job): Promise<Job | null> {
  const until = Date.now() + WAIT_MS;
  let misses = 0;
  let task = null;
  for (;;) {
    try {
      task = await readTask(job.task);
      misses = 0;
    } catch (err) {
      if (err instanceof TripoTaskFailed || ++misses > 5) throw err;
    }
    if (task?.done) break;
    if (Date.now() > until) throw new TripoError("Tripo is taking very long. Try again looks for the result, without paying twice.");
    if (task?.progress) update(projectId, id, { step: `${STEPS[job.kind]}, ${Math.round(task.progress)}%` });
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  const dir = dirOf(projectId, id);
  const save = async (name: string) => {
    const file = path.join(dir, name);
    await downloadModel(task.output.model_url, file);
    return toRelativeMediaPath(file);
  };
  const spent = () => ({ spent: Math.round((read(projectId, id).spent + (task.cost ?? 0)) * 100) / 100 });

  if (job.kind === "model") {
    const model = await save("model.glb");
    update(projectId, id, { model, modelTask: job.task, job: null, ...spent() });
    return { kind: "check", task: await startTask("/animations/rig-check", { input: job.task }) };
  }
  if (job.kind === "check") {
    update(projectId, id, { check: { ok: task.output.riggable === true, type: String(task.output.rig_type || "others") }, ...spent() });
  } else if (job.kind === "rig") {
    const rigged = await save("rigged.glb");
    update(projectId, id, { rigged, rigTask: job.task, ...spent() });
  } else {
    const file = await save(`move-${job.move!.replace(/\W+/g, "-")}.glb`);
    update(projectId, id, { moves: [...read(projectId, id).moves.filter((m) => m.id !== job.move), { id: job.move!, file }], ...spent() });
  }
  return null;
}

/** Answers at once; the page follows the work through the list. */
function begin(projectId: string, id: string, job: () => Promise<Job>): void {
  if (running.has(id)) throw new CharacterRequestError("This character is already being worked on");
  update(projectId, id, { status: "working", step: "Sending it to Tripo", error: null, job: null });
  void run(projectId, id, job);
}

async function needKey(): Promise<void> {
  if (!(await tripoKey())) throw new CharacterRequestError("Add a Tripo API key under Models first");
}

const modelJob = (c: Character3d) => async (): Promise<Job> => {
  // 100,000 faces is the most that Tripo can give a skeleton.
  const shared = { model: QUALITY[c.quality].model, face_limit: 100_000, texture: true, pbr: true, texture_quality: "standard" };
  const task = c.picture
    ? await startTask("/generation/image-to-model", { ...shared, input: await uploadPicture(resolveMediaPath(c.picture)) })
    : await startTask("/generation/text-to-model", { ...shared, prompt: c.prompt });
  return { kind: "model", task };
};

export async function addCharacter3d(
  projectId: string,
  input: { name: string; prompt: string; quality: string; picture: Buffer | string | null }
): Promise<string> {
  await needKey();
  if (!input.name) throw new CharacterRequestError("Give the character a name");
  if (!input.picture && !input.prompt) throw new CharacterRequestError("Add a picture or describe the character");
  const id = `c3-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`;
  const dir = dirOf(projectId, id);
  fs.mkdirSync(dir, { recursive: true });
  let picture: string | null = null;
  if (input.picture) {
    // Made into a plain PNG, which drops anything hidden in the file such as the place it was taken.
    const png = path.join(dir, "picture.png");
    const from = typeof input.picture === "string" ? resolveMediaPath(input.picture) : path.join(dir, "upload");
    try {
      if (typeof input.picture !== "string") fs.writeFileSync(from, input.picture);
      await runFfmpeg(["-y", "-i", from, "-frames:v", "1", "-map_metadata", "-1", "-vf", "scale='min(2048,iw)':'min(2048,ih)':force_original_aspect_ratio=decrease", png]);
      if (typeof input.picture !== "string") fs.rmSync(from, { force: true });
    } catch {
      fs.rmSync(dir, { recursive: true, force: true });
      throw new CharacterRequestError("That picture can't be read. Use a PNG, JPEG or WebP.");
    }
    picture = toRelativeMediaPath(png);
  }
  const quality: Quality = input.quality === "best" ? "best" : "standard";
  const c: Character3d = {
    id, name: input.name, from: picture ? "picture" : "text", prompt: picture ? "" : input.prompt, picture, quality,
    status: "working", step: null, error: null, job: null, modelTask: null, model: null, check: null, rigTask: null, rigged: null,
    moves: [], clips: [], spent: 0, createdAt: new Date().toISOString(),
  };
  write(projectId, c);
  begin(projectId, id, modelJob(c));
  return id;
}

/** Waits again for work Tripo already has, or starts the failed model again. */
export async function retryCharacter3d(projectId: string, id: string): Promise<void> {
  await needKey();
  const c = read(projectId, id);
  if (c.status !== "failed") throw new CharacterRequestError("There is nothing to try again");
  if (c.job) {
    const job = c.job;
    return begin(projectId, id, async () => job);
  }
  if (!c.model) return begin(projectId, id, modelJob(c));
  if (!c.check) return begin(projectId, id, async () => ({ kind: "check", task: await startTask("/animations/rig-check", { input: c.modelTask }) }));
  // A failed skeleton or movement: back to the page, where each has its own button and price.
  update(projectId, id, { status: "ready", error: null });
}

export async function rigCharacter3d(projectId: string, id: string): Promise<void> {
  await needKey();
  const c = read(projectId, id);
  if (!c.modelTask || !c.check?.ok) throw new CharacterRequestError("This model can't get a skeleton");
  if (c.rigged) throw new CharacterRequestError("It already has a skeleton");
  const type = c.check.type;
  begin(projectId, id, async () => ({
    kind: "rig",
    task: await startTask("/animations/rig", { input: c.modelTask, model: type === "biped" ? "v3.0-20260909" : "v2.5-20260210", rig_type: type, out_format: "glb" }),
  }));
}

export async function moveCharacter3d(projectId: string, id: string, move: string): Promise<void> {
  await needKey();
  const c = read(projectId, id);
  if (!c.rigTask || !c.check) throw new CharacterRequestError("Add the skeleton first");
  if (!movesFor(c.check.type).includes(move)) throw new CharacterRequestError("That movement is not in the list");
  if (c.moves.some((m) => m.id === move)) throw new CharacterRequestError(`${moveName(move)} is already there`);
  begin(projectId, id, async () => ({
    kind: "move",
    move,
    task: await startTask("/animations/retarget", { input: c.rigTask, animation: `preset:${move}`, out_format: "glb", animate_in_place: true }),
  }));
}

export function deleteCharacter3d(projectId: string, id: string): void {
  read(projectId, id);
  if (running.has(id)) throw new CharacterRequestError("Wait until Tripo is done with it");
  fs.rmSync(dirOf(projectId, id), { recursive: true, force: true });
}

const isPng = (b: Buffer) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47;
const isJpeg = (b: Buffer) => b.length > 3 && b.readUIntBE(0, 3) === 0xffd8ff;

const VIEWS = ["fullBody", "threeQuarter", "profile"] as const;

/** Makes pictures of the model the reference pictures of someone in the cast. Earlier files stay on disk. */
export async function useAsReference(projectId: string, id: string, castId: string, pictures: Record<string, Buffer>): Promise<void> {
  read(projectId, id);
  const person = (await listCharacters(projectId)).find((c) => c.id === castId);
  if (!person) throw new CharacterRequestError("Choose someone from the cast");
  if (!VIEWS.every((v) => pictures[v] && isPng(pictures[v]))) throw new CharacterRequestError("The pictures could not be read");
  const dir = getProjectSubdir(projectId, "continuity");
  const referenceImages = { ...person.referenceImages };
  for (const view of VIEWS) {
    const file = path.join(dir, `${id}_${view}_${Date.now()}.png`);
    fs.writeFileSync(file, pictures[view]);
    referenceImages[view] = toRelativeMediaPath(file);
  }
  await upsertCharacter({ ...person, referenceImages });
}

export const CLIP_FPS = 24;
const MAX_CLIP_FRAMES = CLIP_FPS * 8;

/** Makes a video of the frames the page drew. */
export async function saveClip(projectId: string, id: string, name: string, frames: Buffer[]): Promise<void> {
  read(projectId, id);
  if (frames.length < 2 || frames.length > MAX_CLIP_FRAMES || !frames.every(isJpeg)) throw new CharacterRequestError("The frames could not be read");
  const dir = dirOf(projectId, id);
  const tmp = fs.mkdtempSync(path.join(dir, "frames-"));
  const file = path.join(dir, `clip-${Date.now().toString(36)}.mp4`);
  try {
    frames.forEach((f, i) => fs.writeFileSync(path.join(tmp, `${String(i).padStart(4, "0")}.jpg`), f));
    await runFfmpeg(["-y", "-framerate", String(CLIP_FPS), "-i", path.join(tmp, "%04d.jpg"), "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p", "-c:v", "libx264", "-crf", "16", file]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  update(projectId, id, { clips: [...read(projectId, id).clips, { name: name.slice(0, 80) || "Clip", file: toRelativeMediaPath(file) }] });
}
