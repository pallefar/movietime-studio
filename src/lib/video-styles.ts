import fs from "node:fs";
import path from "node:path";
import packs from "./video-styles.json";
import { findTool, runTool } from "./local-tools";

/**
 * Style packs are public GitHub projects that teach an AI agent to make one kind of video. The studio keeps a list of them
 * (src/lib/video-styles.json, made by scripts/build_video_styles.py) and downloads a pack only when someone asks for it,
 * always at the exact version in the list.
 */
export interface VideoStyle {
  id: string;
  name: string;
  about: string;
  group: string;
  /** "clips" becomes a Shot Lab film. "code" is drawn in code. "art" too, but its samples also use pictures from an image model. */
  kind: "clips" | "code" | "art";
  preview: string | null;
}

export interface StylePack {
  id: string;
  name: string;
  repo: string;
  commit: string;
  licence: string;
  /** Folder of the skill inside the pack. */
  skill: string;
  megabytes: number;
  /** Folders that only hold the pack's own gallery. */
  skip: string[];
  /** Folder with a package-lock.json. */
  lock: string | null;
  npm: string[];
  styles: VideoStyle[];
}

export const PACKS = packs as StylePack[];

export class StyleRequestError extends Error {}

const ROOT = path.resolve(process.cwd(), "local_engines", "video-styles");
const READY = ".studio-ready";
export const packDir = (pack: StylePack) => path.join(ROOT, `${pack.id}-${pack.commit.slice(0, 10)}`);
export const isInstalled = (pack: StylePack) => fs.existsSync(path.join(packDir(pack), READY));

export function findStyle(packId: string, styleId: string): { pack: StylePack; style: VideoStyle } {
  const pack = PACKS.find((p) => p.id === packId);
  const style = pack?.styles.find((s) => s.id === styleId);
  if (!pack || !style) throw new StyleRequestError("That style is not in the list");
  return { pack, style };
}

const g = globalThis as unknown as { __movietimeStylePacks?: Map<string, { error: string | null }> };
/** Downloads going on, and the ones that failed since the studio started. */
const downloads = (g.__movietimeStylePacks ??= new Map());

export function packViews() {
  return PACKS.map(({ id, name, repo, commit, licence, megabytes, styles }, i) => {
    const job = downloads.get(id);
    const state = isInstalled(PACKS[i]) ? "ready" : job && !job.error ? "downloading" : "missing";
    return { id, name, repo, commit, licence, megabytes, styles, state, error: state === "missing" ? (job?.error ?? null) : null };
  });
}

async function must(tool: string, args: string[], cwd: string, what: string, minutes = 20) {
  const bin = findTool(tool);
  if (!bin) throw new Error(`${tool} is not installed on this computer`);
  const r = await runTool(bin, args, minutes * 60_000, cwd);
  if (r.code !== 0) throw new Error(`${what} failed: ${r.timedOut ? "it took too long" : (r.stderr || r.stdout).trim().slice(-300) || "no reason given"}`);
  return r.stdout.trim();
}

async function download(pack: StylePack): Promise<void> {
  const dir = packDir(pack);
  const tmp = `${dir}.partial`;
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const git = (args: string[], what: string) => must("git", args, tmp, what);
  await git(["init", "-q"], "Starting the download");
  await git(["remote", "add", "origin", `https://github.com/${pack.repo}.git`], "Starting the download");
  await git(["sparse-checkout", "set", "--no-cone", "/*", ...pack.skip.map((p) => `!/${p}/`)], "Starting the download");
  await git(["fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", pack.commit], "The download");
  await git(["checkout", "-q", "--detach", pack.commit], "The download");
  if ((await git(["rev-parse", "HEAD"], "The check")) !== pack.commit) throw new Error("The download is not the expected version");
  // Packages come without their install scripts, so nothing of theirs runs at this point.
  const quiet = ["--ignore-scripts", "--no-audit", "--no-fund"];
  if (pack.lock) await must("npm", ["ci", ...quiet], path.join(tmp, pack.lock), "Installing the pack's tools");
  if (pack.npm.length > 0) await must("npm", ["install", "--no-save", ...quiet, ...pack.npm], tmp, "Installing the pack's tools");
  if (pack.npm.some((n) => n.startsWith("playwright@"))) {
    await must("node", [path.join(tmp, "node_modules", "playwright", "cli.js"), "install", "chromium"], tmp, "Installing the browser that draws the pictures");
  }
  fs.writeFileSync(path.join(tmp, READY), new Date().toISOString());
  fs.rmSync(dir, { recursive: true, force: true });
  fs.renameSync(tmp, dir);
}

export function installPack(packId: string): void {
  const pack = PACKS.find((p) => p.id === packId);
  if (!pack) throw new StyleRequestError("That style pack is not in the list");
  const job = downloads.get(pack.id);
  if (isInstalled(pack) || (job && !job.error)) return;
  downloads.set(pack.id, { error: null });
  void download(pack)
    .then(() => downloads.delete(pack.id))
    .catch((err) => downloads.set(pack.id, { error: err instanceof Error ? err.message : "The download failed" }));
}
