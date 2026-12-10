import fs from "node:fs";
import path from "node:path";

export const DATA_ROOT = path.resolve(process.cwd(), "data");
export const DB_PATH = path.join(DATA_ROOT, "movietime.db");
export const PROJECTS_ROOT = path.join(DATA_ROOT, "projects");

export function ensureDataDirs(): void {
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  fs.mkdirSync(PROJECTS_ROOT, { recursive: true });
}

export function getProjectDir(projectId: string): string {
  const dir = path.join(PROJECTS_ROOT, projectId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getProjectSubdir(
  projectId: string,
  subdir: "books" | "continuity" | "storyboards" | "videos" | "proxies" | "audio" | "exports"
): string {
  const dir = path.join(getProjectDir(projectId), subdir);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function toRelativeMediaPath(absPath: string): string {
  return path.relative(DATA_ROOT, absPath).split(path.sep).join("/");
}

export function resolveMediaPath(relPath: string): string {
  const normalized = relPath.replace(/^\/+/, "");
  const resolved = path.resolve(DATA_ROOT, normalized);
  if (!resolved.startsWith(DATA_ROOT)) {
    throw new Error("Invalid media path traversal attempt");
  }
  return resolved;
}

export function mediaUrl(relPath?: string): string | undefined {
  if (!relPath) return undefined;
  return `/api/media/${relPath.split("/").map(encodeURIComponent).join("/")}`;
}
