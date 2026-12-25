import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { getFfmpegBin } from "./ffmpeg";
import { runTool } from "./local-tools";
import { filmDir, getFilmView, updateFilm } from "./shot-lab";
import { cameraWords } from "./world/camera";
import { ACTIONS, AROUNDS, FPS, KINDS, MOVES, OUTFITS, SKIES, SURFACES, clipFrames, type World } from "./world/types";

/** The film's 3D set, kept next to its other files. */
const WORLD_FILE = "world.json";
const MODEL_FILE = /^Model_[a-z0-9-]+\.glb$/;

const num = (lo: number, hi: number) => z.number().finite().min(lo).max(hi);
const point = z.tuple([num(-2000, 2000), num(-200, 2000), num(-2000, 2000)]);
const id = z.string().regex(/^[\w-]{1,60}$/);
const moves = ["custom", ...Object.keys(MOVES)] as [string, ...string[]];

const worldSchema = z.object({
  version: z.literal(1),
  name: z.string().max(120),
  ground: z.enum(SURFACES),
  around: z.enum(AROUNDS).optional(),
  light: z.object({ mood: z.enum(SKIES), azimuth: num(-720, 720), haze: num(0, 1), exposure: num(0.1, 5) }),
  items: z
    .array(
      z.object({
        id,
        kind: z.enum(KINDS),
        name: z.string().trim().min(1).max(60),
        at: point,
        size: z.tuple([num(0.01, 1000), num(0.01, 500), num(0.01, 1000)]),
        yaw: num(-3600, 3600),
        surface: z.enum(SURFACES),
        color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(),
        outfit: z.enum(OUTFITS).optional(),
        file: z.string().regex(MODEL_FILE).nullish(),
      })
    )
    .max(150)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length, "Two items have the same id"),
  shots: z.record(
    z.string().regex(/^\d{1,3}$/),
    z.object({
      camera: z.object({
        keys: z
          .array(z.object({ t: num(0, 1), position: point, target: point, lens: num(8, 400) }))
          .min(1)
          .max(24)
          .refine((keys) => keys.every((k, i) => i === 0 || k.t > keys[i - 1].t), "Camera keys have to be in order of time"),
        ease: z.enum(["smooth", "linear"]),
        handheld: num(0, 1),
        fstop: num(0.7, 32),
        subject: id.nullable(),
        link: z.enum(["none", "watch", "travel"]),
        move: z.enum(moves),
      }),
      cast: z.record(id, z.object({
          from: point,
          to: point,
          yaw: num(-3600, 3600),
          action: z.enum(ACTIONS),
          via: z.array(point).max(12).optional(),
          start: num(0, 1).optional(),
          end: num(0, 1).optional(),
          then: z.enum(ACTIONS).optional(),
          look: id.nullish(),
          carry: id.nullish(),
          giveTo: id.nullish(),
        })),
    })
  ),
});

export function parseWorld(input: unknown): World {
  const read = worldSchema.safeParse(input);
  if (read.success) return read.data as World;
  const issue = read.error.issues[0];
  throw new Error(`The set could not be saved: ${issue.path.join(".")} ${issue.message}`);
}

export function readWorld(projectId: string, slug: string): World | null {
  const dir = filmDir(projectId, slug);
  const file = dir && path.join(dir, WORLD_FILE);
  return file && fs.existsSync(file) ? parseWorld(JSON.parse(fs.readFileSync(file, "utf-8"))) : null;
}

export function saveWorld(projectId: string, slug: string, input: unknown): World {
  const dir = filmDir(projectId, slug);
  if (!dir) throw new Error("Film not found");
  const world = parseWorld(input);
  const tmp = path.join(dir, `_${WORLD_FILE}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(world, null, 1));
  fs.renameSync(tmp, path.join(dir, WORLD_FILE));
  return world;
}

export function saveModel(projectId: string, slug: string, original: string, data: Buffer): string {
  const dir = filmDir(projectId, slug);
  if (!dir) throw new Error("Film not found");
  if (data.subarray(0, 4).toString("latin1") !== "glTF") throw new Error("Choose a 3D model saved as .glb");
  const base = path.basename(original).replace(/\.glb$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "model";
  let file = `Model_${base}.glb`;
  for (let i = 2; fs.existsSync(path.join(dir, file)); i++) file = `Model_${base}-${i}.glb`;
  fs.writeFileSync(path.join(dir, file), data);
  return file;
}

async function encode(folder: string, ext: string, out: string, sound: string | null = null) {
  const res = await runTool(
    getFfmpegBin(),
    ["-v", "error", "-y", "-framerate", String(FPS), "-i", path.join(folder, `%04d.${ext}`), ...(sound ? ["-i", sound, "-c:a", "aac", "-b:a", "192k", "-shortest"] : []), "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709,setsar=1,format=yuv420p", "-c:v", "libx264", "-crf", "12", "-preset", "medium", "-movflags", "+faststart", out],
    5 * 60_000
  );
  if (res.code !== 0) throw new Error("The layout video could not be written");
}

/**
 * Saves a filmed camera as the shot's 3D layout, depth guide and optional still. A layout that came from
 * somewhere else is set aside under a name that starts with "_", not replaced.
 */
export async function saveLayout(projectId: string, slug: string, n: number, frames: { layout: Buffer[]; depth: Buffer[]; still: Buffer | null; mix: Buffer | null; effects: Buffer | null }): Promise<void> {
  const dir = filmDir(projectId, slug);
  const shot = getFilmView(projectId, slug)?.shots.find((s) => s.n === n);
  const staging = readWorld(projectId, slug)?.shots[n];
  if (!dir || !shot) throw new Error("Shot not found");
  if (!staging) throw new Error("Save the camera of this shot first");
  const expected = clipFrames(shot.seconds);
  if (frames.layout.length !== expected || frames.depth.length !== expected) throw new Error(`This shot needs ${expected} frames. Film the camera again.`);
  for (const s of [frames.mix, frames.effects]) if (s && s.subarray(0, 4).toString("latin1") !== "RIFF") throw new Error("The sound did not arrive in one piece. Film the shot again.");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "shot-lab-world-"));
  try {
    for (const [name, ext] of [["layout", "jpg"], ["depth", "png"]] as const) {
      fs.mkdirSync(path.join(work, name));
      frames[name].forEach((b, i) => fs.writeFileSync(path.join(work, name, `${String(i).padStart(4, "0")}.${ext}`), b));
    }
    const mix = frames.mix ? path.join(work, "mix.wav") : null;
    if (mix) fs.writeFileSync(mix, frames.mix!);
    await Promise.all([encode(path.join(work, "layout"), "jpg", path.join(work, "layout.mp4"), mix), encode(path.join(work, "depth"), "png", path.join(work, "depth.mp4"))]);
    const mine = new RegExp(`^(Layout|Depth|LayoutStill|Sound)_s0*${n}\\.`, "i");
    for (const old of fs.readdirSync(dir).filter((f) => mine.test(f))) {
      if (shot.fromWorld) fs.rmSync(path.join(dir, old));
      else fs.renameSync(path.join(dir, old), path.join(dir, `_before-3d-${Date.now()}_${old}`));
    }
    fs.copyFileSync(path.join(work, "layout.mp4"), path.join(dir, `Layout_s${n}.mp4`));
    fs.copyFileSync(path.join(work, "depth.mp4"), path.join(dir, `Depth_s${n}.mp4`));
    if (frames.still) fs.writeFileSync(path.join(dir, `LayoutStill_s${n}.png`), frames.still);
    // Without the voices, because the finished film records those again over the whole cut.
    if (frames.effects) fs.writeFileSync(path.join(dir, `Sound_s${n}.wav`), frames.effects);
    updateFilm(projectId, slug, (film) => {
      const saved = film.shots.find((s) => s.n === n);
      if (saved) Object.assign(saved, { fromWorld: true, camera: cameraWords(staging) });
    });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
