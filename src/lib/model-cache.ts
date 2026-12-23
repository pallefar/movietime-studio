import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DATA_ROOT } from "./paths";

const ROOT = path.resolve(DATA_ROOT, "..");

const list = (dir: string): string[] => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};

/** Home folders on other drives of this Mac, such as an older account whose downloads can still be read. */
function otherHomes(): string[] {
  if (process.platform !== "darwin") return [];
  return list("/Volumes").flatMap((v) => list(path.join("/Volumes", v, "Users")).map((u) => path.join("/Volumes", v, "Users", u)));
}

/** Hugging Face download folders, the usual one first. */
function modelHubs(): string[] {
  const dirs = [
    process.env.HF_HUB_CACHE,
    process.env.HF_HOME && path.join(process.env.HF_HOME, "hub"),
    ...[os.homedir(), ...otherHomes()].map((home) => path.join(home, ".cache", "huggingface", "hub")),
  ].filter((d): d is string => Boolean(d));
  return [...new Set(dirs)];
}

/** The newest download of a Hugging Face model on this computer, or null. Never downloads. */
export function modelSnapshot(repo: string): string | null {
  for (const hub of modelHubs()) {
    const dir = path.join(hub, `models--${repo.replace(/\//g, "--")}`);
    const found = list(path.join(dir, "snapshots"))
      .map((name) => path.join(dir, "snapshots", name))
      .filter((p) => list(p).length > 0)
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    if (found[0]) return found[0];
  }
  return null;
}

/** The download folder that holds a model, for tools that look the model up by name. */
export function hubOf(snapshot: string): string {
  return path.resolve(snapshot, "..", "..", "..");
}

/** A compressed copy of an image model, wherever the studio or a pilot saved it. */
export function savedModel(names: string[], override?: string): string | null {
  const places = [override, ...names.map((n) => path.join(ROOT, "local_engines", n))];
  for (const dir of list(DATA_ROOT)) for (const n of names) places.push(path.join(DATA_ROOT, dir, "models", n));
  return places.find((p) => p && fs.existsSync(path.join(p, "transformer"))) ?? null;
}

export const savedZImage = () => savedModel(["z-image-turbo-q4", "zimage-q4"]);

/** Blender in the usual Applications folder, or in one on another drive. */
export function blenderPaths(): string[] {
  const app = "Applications/Blender.app/Contents/MacOS/Blender";
  if (process.platform !== "darwin") return [];
  return [path.join("/", app), ...list("/Volumes").map((v) => path.join("/Volumes", v, app))];
}
