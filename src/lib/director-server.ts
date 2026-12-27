import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { ensureSchema } from "./db";
import {
  applyEdits,
  sky,
  type DirectorShot,
  type SceneNode,
  type Take,
} from "./director";

export const directorDB = ensureSchema;
export async function recordTake(
  projectId: string,
  episodeId: string,
  take: Take,
) {
  const db = await directorDB();
  await db.query(
    "INSERT INTO director_takes(id,episode_id,project_id,take) VALUES($1,$2,$3,$4)",
    [take.id, episodeId, projectId, take],
  );
}
export async function buildWorld(
  s: Pick<DirectorShot, "set" | "actors" | "prop" | "seed">,
): Promise<SceneNode[]> {
  const { stdout } = await promisify(execFile)(
    path.resolve("node_modules/.bin/studio-world"),
    [s.set, String(s.actors), s.prop, String(s.seed)],
    { timeout: 8000, maxBuffer: 4 * 1024 * 1024 },
  );
  return JSON.parse(stdout).objects;
}
export async function toScene(s: DirectorShot, n: number) {
  return {
    name: "Shot " + n,
    duration: s.duration,
    objects: applyEdits(await buildWorld(s), s.adjustments),
    camera: s.camera,
    endCamera: s.endCamera,
    sky: sky[s.lighting],
    action: s.action,
    prop: s.prop,
  };
}

export async function savedDirection(shotId: string): Promise<DirectorShot | undefined> {
  const db = await directorDB();
  const result = await db.query<{shot: DirectorShot}>(
    "SELECT shot FROM director_revisions WHERE shot_id=$1 ORDER BY revision DESC LIMIT 1",
    [shotId],
  );
  return result.rows[0]?.shot;
}

export async function isAdultShot(shotId: string): Promise<boolean> {
  return (await savedDirection(shotId))?.adult === true;
}
