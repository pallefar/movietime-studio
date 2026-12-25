import { createHash } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSettings } from "./db";
import { getFfmpegBin, getFfprobeBin, probeMedia } from "./ffmpeg";
import { findTool, runTool } from "./local-tools";
import { modelSnapshot, savedModel, savedZImage } from "./model-cache";
import { DATA_ROOT, resolveMediaPath } from "./paths";
import {
  filmDir,
  getFilmView,
  nextFilmFile,
  nextTakeFile,
  updateFilm,
  type LabFilmView,
  type LabLine,
  type LabShotView,
  type SpeakerId,
  type TakeRecord,
} from "./shot-lab";
import { FPS, clipFrames } from "./world/types";

export type LabJobRequest =
  | { kind: "paint"; shot: number }
  | { kind: "sheet"; shot: number; source: string; sheet: string }
  | { kind: "retouch"; shot: number; source: string; instruction: string }
  | { kind: "photo"; shot: number; source: string; strong?: boolean }
  | { kind: "clip"; shot: number; source: string }
  | { kind: "finish" };

export interface LabJob {
  id: string;
  projectId: string;
  slug: string;
  request: LabJobRequest;
  label: string;
  status: "queued" | "waiting" | "running" | "done" | "failed" | "cancelled";
  detail: string;
  progress: number;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  output: string | null;
  /** Waiting for free memory, which the person can choose to skip. */
  waitsForMemory: boolean;
  /** Something to know while it renders, such as that it will be slow. */
  note: string;
  skipMemoryCheck: boolean;
}

export interface EngineState {
  ready: boolean;
  detail: string;
}

export interface LabEngines {
  painter: EngineState;
  photo: EngineState;
  animator: EngineState;
  guide: EngineState;
  /** Turns a shot filmed in the 3D set into a finished clip. */
  render: EngineState;
  voices: EngineState;
}

interface Store {
  jobs: LabJob[];
  child: ChildProcess | null;
  pumping: boolean;
}

const g = globalThis as unknown as { __movietimeShotLab?: Store };
const store = (g.__movietimeShotLab ??= { jobs: [], child: null, pumping: false });

const JOB_LIMIT_MS = 40 * 60_000;
const ROOT = path.resolve(DATA_ROOT, "..");
const VENV_BIN = path.join(ROOT, "companion-gpu-worker", ".venv", process.platform === "win32" ? "Scripts" : "bin");

const LTX_REPO = "dgrauet/ltx-2.3-mlx-q4";
const LTX25_REPOS = ["dgrauet/ltx-2.5-mlx-q8", "dgrauet/ltx-2.5-mlx-q4"];
const RENDER_REPO = "Lightricks/LTX-2.5-22b-IC-LoRA-Layout-To-Render";
const TEXT_ENCODER_REPO = "mlx-community/gemma-3-12b-it-4bit";
const CONTROL_REPO = "Lightricks/LTX-2.3-22b-IC-LoRA-Union-Control";

// --- Finding the engines -------------------------------------------------------------------------

interface Engines {
  edit: string | null;
  draw: string | null;
  klein: string | null;
  zTurbo: string | null;
  zModel: string | null;
  ltx: string | null;
  ltxModel: string | null;
  textEncoder: string | null;
  control: string | null;
  /** LTX-2.5 with the add-on that turns a filmed 3D set into a finished shot. */
  ltx25: string | null;
  render: string | null;
  edgeTts: string | null;
}

async function findEngines(): Promise<Engines> {
  const media = (await getSettings()).localMedia;
  const mfluxDir = media?.mfluxBin?.includes(path.sep) ? path.dirname(media.mfluxBin) : "";
  const beside = (name: string) => (mfluxDir ? [path.join(mfluxDir, name)] : []);
  const addOn = (repo: string) => {
    const dir = modelSnapshot(repo);
    const file = dir && fs.readdirSync(dir).find((f) => f.endsWith(".safetensors"));
    return dir && file ? path.join(dir, file) : null;
  };
  return {
    edit: findTool("mflux-generate-flux2-edit", beside("mflux-generate-flux2-edit")),
    draw: findTool("mflux-generate-flux2", beside("mflux-generate-flux2")),
    klein: savedModel(["klein-q8"], process.env.MOVIETIME_KLEIN_DIR),
    zTurbo: findTool("mflux-generate-z-image-turbo", beside("mflux-generate-z-image-turbo")),
    zModel: savedZImage(),
    ltx: findTool("ltx-2-mlx", [
      ...(media?.ltxBin ? [media.ltxBin] : []),
      path.join(ROOT, "local_engines", "ltx-2-mlx", ".venv", "bin", "ltx-2-mlx"),
    ]),
    ltxModel: modelSnapshot(media?.ltxModelRepo || LTX_REPO),
    textEncoder: modelSnapshot(TEXT_ENCODER_REPO),
    control: addOn(CONTROL_REPO),
    // A download that stopped halfway has no main model in it.
    ltx25: LTX25_REPOS.map(modelSnapshot).find((dir) => dir && fs.existsSync(path.join(dir, "transformer-distilled.safetensors"))) ?? null,
    render: addOn(RENDER_REPO),
    edgeTts: findTool("edge-tts", [
      path.join(VENV_BIN, process.platform === "win32" ? "edge-tts.exe" : "edge-tts"),
      path.join(ROOT, "local_engines", "kokoro-venv", "bin", "edge-tts"),
    ]),
  };
}

const state = (missing: Array<[unknown, string]>, ok: string): EngineState => {
  const names = missing.filter(([found]) => !found).map(([, name]) => name);
  return names.length === 0 ? { ready: true, detail: ok } : { ready: false, detail: `Missing on this computer: ${names.join(", ")}` };
};

export async function getEngines(): Promise<LabEngines> {
  const e = await findEngines();
  return {
    painter: state([[e.edit && e.draw, "mflux with FLUX.2"], [e.klein, "the FLUX.2 klein model"]], "FLUX.2 klein 4B, on this computer"),
    photo: state([[e.zTurbo, "mflux with Z-Image Turbo"], [e.zModel, "the Z-Image Turbo model"]], "Z-Image Turbo, on this computer"),
    animator: state(
      [[e.ltx, "ltx-2-mlx"], [e.ltxModel, "the LTX-2.3 model"], [e.textEncoder, "the Gemma 3 text model"]],
      "LTX-2.3, on this computer"
    ),
    guide: state([[e.control, "the LTX depth control add-on"]], "Clips can follow a depth guide"),
    render: state(
      [[e.ltx, "ltx-2-mlx"], [e.ltx25, "the LTX-2.5 model"], [e.render, "the Layout to Render add-on"]],
      "LTX-2.5 Layout to Render, on this computer"
    ),
    voices: e.edgeTts
      ? { ready: true, detail: "Microsoft neural voices. The spoken words are sent to Microsoft." }
      : { ready: false, detail: "edge-tts is missing, so lines appear as captions only" },
  };
}

// --- Prompts -------------------------------------------------------------------------------------

const sentence = (text: string) => {
  const t = text.trim().replace(/\s+/g, " ");
  return !t || /[.!?]$/.test(t) ? t : `${t}.`;
};
const join = (...parts: string[]) => parts.map(sentence).filter(Boolean).join(" ");

const KEEP_FRAME = "Keep the camera, framing, positions, poses and sizes of image 1 exactly.";

export function paintPrompt(film: Pick<LabFilmView, "look">, shot: Pick<LabShotView, "scene" | "fromWorld">, hasLayout: boolean): string {
  return hasLayout
    ? join(
        (shot.fromWorld
          ? "Turn this 3D render into a photoreal live-action film frame with real people, real cloth and real materials. Keep the direction and colour of the light. "
          : "Restyle this grey 3D layout as a photoreal live-action film frame. Only change materials, textures and lighting. ") +
          "Every object and figure stays exactly where it is, at the same size, in the same pose, with the same outline and the same camera.",
        shot.scene,
        film.look,
        "No text"
      )
    : join(shot.scene, film.look, "No text");
}

export function sheetPrompt(film: Pick<LabFilmView, "look">, apply: string): string {
  return join(KEEP_FRAME, `Match image 2 for ${apply.trim()}`, "Do not copy the background or layout of image 2", film.look, "No text");
}

export function retouchPrompt(film: Pick<LabFilmView, "look">, instruction: string): string {
  return join(KEEP_FRAME, instruction, film.look, "No text");
}

/** The share of the picture kept in a photo pass. The strong one suits close-ups; in wide shots it can invent things. */
const PHOTO_KEEP = { light: 0.85, strong: 0.65 };

export function photoPrompt(film: Pick<LabFilmView, "look">, shot: Pick<LabShotView, "scene">): string {
  return join(
    "Unretouched production still from a big-budget live-action film, shot on 35mm anamorphic film with real actors and real locations",
    shot.scene,
    "Natural human skin with pores, worn metal, heavy woven cloth, weathered natural rock, soft falloff, realistic colours",
    film.look,
    "No text"
  );
}

export function clipPrompt(film: Pick<LabFilmView, "look">, shot: Pick<LabShotView, "action" | "camera">): string {
  // Words about the camera that the person wrote win over the ones from the 3D set.
  return join(shot.action, /\bcamera\b/i.test(shot.action) ? "" : (shot.camera ?? ""), film.look);
}

// --- Queue ---------------------------------------------------------------------------------------

const ACTIVE = new Set<LabJob["status"]>(["queued", "waiting", "running"]);

export function listJobs(projectId: string, slug: string): LabJob[] {
  const mine = store.jobs.filter((j) => j.projectId === projectId && j.slug === slug);
  return [...mine.filter((j) => ACTIVE.has(j.status)), ...mine.filter((j) => !ACTIVE.has(j.status)).slice(-8).reverse()];
}

/** Renders for other films share the queue, because this computer fits one model at a time. */
export const jobsAhead = (projectId: string, slug: string) =>
  store.jobs.filter((j) => ACTIVE.has(j.status) && !(j.projectId === projectId && j.slug === slug)).length;

/** A shot filmed in the 3D set goes to LTX-2.5 Layout to Render when it is here, because it was made for that. */
const rendersLayout = (engines: LabEngines, shot?: Pick<LabShotView, "fromWorld" | "layout">) =>
  Boolean(engines.render.ready && shot?.fromWorld && shot.layout);

export class LabRequestError extends Error {}

function checkRequest(film: LabFilmView, req: LabJobRequest): string {
  if (req.kind === "finish") {
    const open = film.shots.filter((s) => !s.pick).map((s) => s.n);
    if (open.length > 0) throw new LabRequestError(`Choose a clip for shot ${open.join(", ")} first`);
    return "Finish the film";
  }
  const shot = film.shots.find((s) => s.n === req.shot);
  if (!shot) throw new LabRequestError("Shot not found");
  if (req.kind === "paint") {
    if (!shot.scene.trim()) throw new LabRequestError(`Describe the picture of shot ${shot.n} first`);
    if (shot.layout && !shot.layoutOk) throw new LabRequestError(`Check the 3D layout of shot ${shot.n} and approve it first`);
    return `Shot ${shot.n}: paint a frame`;
  }
  if (!shot.takes.some((t) => t.kind === "frame" && t.file === req.source)) throw new LabRequestError("Choose a frame first");
  if (req.kind === "sheet") {
    const sheet = film.sheets.find((s) => s.file === req.sheet);
    if (!sheet) throw new LabRequestError("Sheet not found");
    if (!sheet.apply.trim()) throw new LabRequestError(`Say what to take from the ${sheet.name} sheet first`);
    return `Shot ${shot.n}: match ${sheet.name}`;
  }
  if (req.kind === "retouch") {
    if (!req.instruction.trim()) throw new LabRequestError("Say what to change first");
    return `Shot ${shot.n}: touch up a frame`;
  }
  if (req.kind === "photo") {
    if (!shot.scene.trim()) throw new LabRequestError(`Describe the picture of shot ${shot.n} first`);
    return `Shot ${shot.n}: photo pass`;
  }
  if (!shot.action.trim()) throw new LabRequestError(`Describe the movement of shot ${shot.n} first`);
  return `Shot ${shot.n}: make a clip`;
}

export async function addJob(projectId: string, slug: string, request: LabJobRequest): Promise<LabJob> {
  const film = getFilmView(projectId, slug);
  if (!film) throw new LabRequestError("Film not found");
  const label = checkRequest(film, request);
  const engines = await getEngines();
  const needs = request.kind === "clip" ? (rendersLayout(engines, film.shots.find((s) => s.n === request.shot)) ? engines.render : engines.animator) : request.kind === "finish" ? null : request.kind === "photo" ? engines.photo : engines.painter;
  if (needs && !needs.ready) throw new LabRequestError(needs.detail);
  const job: LabJob = {
    id: crypto.randomUUID(),
    projectId,
    slug,
    request,
    label,
    status: "queued",
    detail: "",
    progress: 0,
    createdAt: Date.now(),
    startedAt: null,
    finishedAt: null,
    output: null,
    waitsForMemory: false,
    note: "",
    skipMemoryCheck: false,
  };
  store.jobs.push(job);
  const finished = store.jobs.filter((j) => !ACTIVE.has(j.status));
  if (finished.length > 100) store.jobs.splice(0, store.jobs.length, ...finished.slice(-50), ...store.jobs.filter((j) => ACTIVE.has(j.status)));
  void pump();
  return job;
}

export function cancelJob(projectId: string, id: string): boolean {
  const job = store.jobs.find((j) => j.id === id && j.projectId === projectId);
  if (!job || !ACTIVE.has(job.status)) return false;
  const wasRunning = job.status === "running";
  job.status = "cancelled";
  job.finishedAt = Date.now();
  if (wasRunning) stopChild();
  return true;
}

/** Starts a render that is waiting for free memory. The memory guard still watches it. */
export function skipMemoryCheck(projectId: string, id: string): boolean {
  const job = store.jobs.find((j) => j.id === id && j.projectId === projectId);
  if (!job?.waitsForMemory) return false;
  job.skipMemoryCheck = true;
  return true;
}

function stopChild() {
  const pid = store.child?.pid;
  if (!pid) return;
  try {
    // The tools start helpers of their own, so stop the whole group this job started.
    process.kill(-pid, "SIGTERM");
  } catch {
    store.child?.kill("SIGTERM");
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Another program is rendering with the same engines, for example a script or the production queue. */
async function machineBusy(): Promise<boolean> {
  if (process.platform === "win32") return false;
  const ps = await runTool("/bin/ps", ["-axo", "command="], 5000);
  return ps.stdout.split("\n").some((l) => /(?:^|\/)(?:mflux-generate[\w-]*|ltx-2-mlx)\s+\S/.test(l));
}

/** What a clip needs free before it starts, measured on a 36 GB Mac. */
const CLIP_NEEDS_GB = 16;

/** Adds up memory per program from "ps -axo rss=,comm=", biggest first. Helpers count towards their app. */
export function biggestApps(ps: string, count = 3): string {
  const totals = new Map<string, number>();
  for (const line of ps.split("\n")) {
    const m = line.trim().match(/^(\d+)\s+(.+)$/);
    if (!m) continue;
    const name = /Virtualization\.VirtualMachine|qemu-system|com\.docker/i.test(m[2])
      ? "a virtual machine such as Docker"
      : (m[2].match(/\/([^/]+)\.app\//)?.[1] ?? path.posix.basename(m[2]));
    totals.set(name, (totals.get(name) ?? 0) + Number(m[1]) / 1024 / 1024);
  }
  return [...totals]
    .filter(([, gb]) => gb >= 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([name, gb]) => `${name} ${Math.round(gb)} GB`)
    .join(", ");
}

/** With 8 GB on disk a three-second clip took under 4 minutes, and with 12 GB nearly 13. */
const SLOW_SWAP_GB = 10;

const listApps = async () => biggestApps((await runTool("/bin/ps", ["-axo", "rss=,comm="], 5000)).stdout);

async function memoryShortage(job: LabJob): Promise<string | null> {
  if (job.request.kind !== "clip" || job.skipMemoryCheck) return null;
  const now = await memoryUse();
  if (!now) return null;
  const freeGb = (os.totalmem() / 1024 ** 3) * (now.freePct / 100);
  if (freeGb >= CLIP_NEEDS_GB) return null;
  const apps = await listApps();
  return `Waiting for memory: a clip needs about ${CLIP_NEEDS_GB} GB and ${Math.floor(freeGb)} GB is free.${apps ? ` Using the most: ${apps}.` : ""}`;
}

async function pump() {
  if (store.pumping) return;
  store.pumping = true;
  try {
    for (;;) {
      const job = store.jobs.find((j) => j.status === "queued");
      if (!job) return;
      if (job.request.kind !== "finish") {
        let later = false;
        for (;;) {
          const busy = await machineBusy();
          const shortage = busy ? null : await memoryShortage(job);
          const why = busy ? "Another render is using this computer" : shortage;
          if (!why || !ACTIVE.has(job.status)) break;
          // Painting needs less memory, so it doesn't have to wait behind a clip.
          const lighter = shortage ? store.jobs.findIndex((j) => j.status === "queued" && j !== job && j.request.kind !== "clip") : -1;
          if (lighter >= 0) {
            store.jobs.splice(store.jobs.indexOf(job), 0, ...store.jobs.splice(lighter, 1));
            job.status = "queued";
            later = true;
            break;
          }
          job.status = "waiting";
          job.waitsForMemory = Boolean(shortage);
          job.detail = why;
          await sleep(5000);
          if (!ACTIVE.has(job.status)) break;
        }
        job.waitsForMemory = false;
        if (later) continue;
        if (!ACTIVE.has(job.status)) continue;
      }
      job.status = "running";
      job.detail = "Starting";
      job.startedAt = Date.now();
      try {
        job.output = await runJob(job);
        if (job.status === "running") {
          job.status = "done";
          job.progress = 100;
        }
      } catch (err) {
        if (job.status === "running") {
          job.status = "failed";
          job.detail = err instanceof Error ? err.message : String(err);
        }
      }
      job.finishedAt = Date.now();
    }
  } finally {
    store.pumping = false;
  }
}

// --- Running one tool ----------------------------------------------------------------------------

async function memoryUse(): Promise<{ swapMb: number; freePct: number } | null> {
  if (process.platform !== "darwin") return null;
  const [swap, pressure] = await Promise.all([
    runTool("/usr/sbin/sysctl", ["-n", "vm.swapusage"], 3000),
    runTool("/usr/bin/memory_pressure", [], 5000),
  ]);
  const used = swap.stdout.match(/used = ([\d.]+)M/);
  const free = pressure.stdout.match(/free percentage: (\d+)%/);
  return used && free ? { swapMb: Number(used[1]), freePct: Number(free[1]) } : null;
}

/**
 * Watches a render from a process of its own, because the web server can hang when memory is short.
 * It says why before it stops the render, and ends by itself when the render is gone.
 */
export const MEMORY_GUARD = `
const { execFileSync } = require("node:child_process");
const [pid, swapBefore] = process.argv.slice(1).map(Number);
const read = (bin, args, find) => Number(execFileSync(bin, args, { encoding: "utf8", timeout: 20000, stdio: ["ignore", "pipe", "ignore"] }).match(find)[1]);
let low = 0;
setInterval(() => {
  try { process.kill(pid, 0); } catch { process.exit(0); }
  let swap, free;
  try {
    swap = read("/usr/sbin/sysctl", ["-n", "vm.swapusage"], /used = ([\\d.]+)M/);
    free = read("/usr/bin/memory_pressure", [], /free percentage: (\\d+)%/);
  } catch { return; }
  low = free < 8 ? low + 1 : 0;
  const grown = swap - swapBefore;
  if (grown <= 12000 && low < 4) return;
  require("node:fs").writeSync(1, low >= 4 ? "only " + free + "% was free" : Math.round(grown / 1000) + " GB more had moved to disk");
  try { process.kill(-pid, "SIGTERM"); } catch {}
  process.exit(0);
}, 3000);
`;

/** Runs one render, follows its progress, and stops it before it can push the computer out of memory. */
async function runRender(job: LabJob, bin: string, args: string[]): Promise<void> {
  const env: NodeJS.ProcessEnv = { ...process.env, HF_HUB_OFFLINE: "1", NO_COLOR: "1" };
  // The video tool calls ffmpeg and ffprobe by name.
  env.PATH = [path.dirname(bin), path.dirname(getFfmpegBin()), path.dirname(getFfprobeBin()), VENV_BIN, "/opt/homebrew/bin", "/usr/local/bin", env.PATH]
    .filter(Boolean)
    .join(path.delimiter);
  const before = await memoryUse();
  if (job.request.kind === "clip" && before && before.swapMb > SLOW_SWAP_GB * 1024) {
    const apps = await listApps();
    job.note = `This clip can take 10 minutes or more, because ${Math.round(before.swapMb / 1024)} GB of memory has already moved to disk.${apps ? ` Using the most: ${apps}.` : ""}`;
  }
  if (job.status !== "running") throw new Error("Cancelled");

  await new Promise<void>((resolve, reject) => {
    const child = spawn(bin, args, { env, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"] });
    store.child = child;
    let tail = "";
    let stopped = "";
    const stop = (why: string) => {
      stopped = why;
      stopChild();
    };
    const read = (chunk: Buffer) => {
      tail = (tail + chunk.toString()).slice(-4000);
      const lines = chunk.toString().split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean);
      for (const line of lines) {
        const pct = line.match(/(\d{1,3})%\|/);
        if (pct) job.progress = Math.min(95, Number(pct[1]));
        const stage = line.match(/^\[(?!.*tiling)([^\]]{3,60})\]/);
        if (stage) job.detail = stage[1];
        else if (pct) job.detail = "Rendering";
      }
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    const guard = before && child.pid ? spawn(process.execPath, ["-e", MEMORY_GUARD, String(child.pid), String(before.swapMb)], { stdio: ["ignore", "pipe", "ignore"] }) : null;
    guard?.on("error", (err) => console.error("The memory guard could not start", err));
    guard?.stdout.on("data", (chunk: Buffer) => {
      stopped ||= `Stopped because the computer was running out of memory (${chunk.toString()}). Close other apps and try again.`;
    });
    const limit = setTimeout(() => stop("Stopped after 40 minutes without finishing"), JOB_LIMIT_MS);
    const end = (err?: Error) => {
      guard?.kill();
      clearTimeout(limit);
      store.child = null;
      if (err) reject(err);
      else resolve();
    };
    child.on("error", (err) => end(err));
    child.on("close", async (code) => {
      // The guard writes its reason just before it stops the render, so let that arrive.
      if (code !== 0 && guard && !stopped) await sleep(300);
      if (stopped) return end(new Error(stopped));
      if (code === 0) return end();
      const last = tail.split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean).pop() || "";
      end(new Error(`${path.basename(bin)} stopped with an error: ${last.slice(0, 300)}`));
    });
  });
}

async function ffmpeg(job: LabJob, args: string[], cwd?: string): Promise<void> {
  if (job.status !== "running") throw new Error("Cancelled");
  const res = await runTool(getFfmpegBin(), ["-v", "error", "-y", ...args], 15 * 60_000, cwd);
  if (res.code !== 0) throw new Error(`The video step failed: ${res.stderr.trim().split("\n").pop()?.slice(0, 300) || "no message"}`);
  if (job.status !== "running") throw new Error("Cancelled");
}

// --- The jobs ------------------------------------------------------------------------------------

async function runJob(job: LabJob): Promise<string> {
  const film = getFilmView(job.projectId, job.slug);
  const dir = filmDir(job.projectId, job.slug);
  if (!film || !dir) throw new Error("Film not found");
  // Words and choices may have changed while the job was waiting.
  checkRequest(film, job.request);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "shot-lab-"));
  try {
    return job.request.kind === "finish"
      ? await finishFilm(job, film, dir, work)
      : await renderTake(job, job.request, film, dir, work);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Average brightness of each frame, 0 to 255. */
async function frameBrightness(file: string): Promise<number[]> {
  const res = await runTool(
    getFfmpegBin(),
    ["-v", "error", "-i", file, "-vf", "scale=64:64,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-an", "-f", "null", "-"],
    60_000
  );
  return [...res.stdout.matchAll(/YAVG=([\d.]+)/g)].map((m) => Number(m[1]));
}

/** Video models sometimes fade a shot to black or white halfway, which is easy to miss in a small preview. */
async function brightnessWarning(file: string): Promise<string | null> {
  const levels = await frameBrightness(file);
  if (levels.length < 12) return null;
  const start = levels.slice(0, 6).reduce((a, b) => a + b, 0) / 6;
  const dark = levels.findIndex((l) => l < start * 0.5 || (l < 20 && start >= 28));
  const bright = levels.findIndex((l) => l > 215 && start < 170);
  const at = (i: number) => (i / FPS).toFixed(1);
  if (dark >= 0) return `Goes dark at ${at(dark)} s`;
  if (bright >= 0) return `Burns out at ${at(bright)} s`;
  return null;
}

async function renderTake(
  job: LabJob,
  req: Exclude<LabJobRequest, { kind: "finish" }>,
  film: LabFilmView,
  dir: string,
  work: string
): Promise<string> {
  const engines = await findEngines();
  const shot = film.shots.find((s) => s.n === req.shot)!;
  const seed = Math.floor(Math.random() * 1_000_000);
  const { width, height } = film;
  const fit = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1`;
  const made: Pick<TakeRecord, "source" | "sheet" | "layout" | "depth" | "control"> = {
    source: "source" in req ? req.source : null,
    sheet: req.kind === "sheet" ? req.sheet : null,
    layout: req.kind === "paint" ? shot.layout : null,
    depth: null,
    control: null,
  };
  let prompt: string;
  let bin: string;
  let args: string[];
  const ext = req.kind === "clip" ? "mp4" : "png";
  const out = path.join(work, `out.${ext}`);

  if (req.kind === "clip") {
    prompt = clipPrompt(film, shot);
    const frames = clipFrames(shot.seconds);
    const common = ["--model", engines.ltxModel!, "--gemma", engines.textEncoder!, "--low-ram"];
    const size = ["-H", String(height), "-W", String(width), "-f", String(frames), "--frame-rate", String(FPS)];
    const image = ["--image", path.join(dir, req.source), "0", "1.0"];
    if (rendersLayout(await getEngines(), shot)) {
      job.detail = "Preparing the filmed set";
      const guide = path.join(work, "layout.mp4");
      await ffmpeg(job, [
        "-i", resolveMediaPath(shot.layout!),
        "-vf", `fps=${FPS},${fit},tpad=stop=-1:stop_mode=clone,format=yuv420p`,
        "-frames:v", String(frames), "-an", "-c:v", "libx264", "-crf", "12", guide,
      ]);
      made.layout = shot.layout;
      args = [
        "ic-lora", "--model", engines.ltx25!, "--low-ram", "--lora", engines.render!, "1.0", "--stage-2-ic-lora",
        "--video-conditioning", guide, "1.0",
        // The model card puts the painted first frame just before the clip starts.
        "--image", path.join(dir, req.source), "-1", "1.0", ...size,
      ];
    } else if (shot.depth && engines.control) {
      job.detail = "Preparing the depth guide";
      const guide = path.join(work, "depth.mp4");
      await ffmpeg(job, [
        "-i", resolveMediaPath(shot.depth),
        // Hold the last frame, because the guide has to be as long as the clip.
        "-vf", `fps=${FPS},${fit},tpad=stop=-1:stop_mode=clone,format=yuv420p`,
        "-frames:v", String(frames), "-an", "-c:v", "libx264", "-crf", "12", guide,
      ]);
      made.depth = shot.depth;
      made.control = shot.control;
      args = ["ic-lora", ...common, "--lora", engines.control, "1.0", "--video-conditioning", guide, String(shot.control), ...image, ...size];
    } else {
      args = ["generate", "--distilled", ...common, ...image, ...size];
    }
    bin = engines.ltx!;
    args.push("--seed", String(seed), "-p", prompt, "-o", out);
  } else if (req.kind === "photo") {
    prompt = photoPrompt(film, shot);
    bin = engines.zTurbo!;
    args = [
      "--model", engines.zModel!, "--base-model", "z-image-turbo", "--mlx-cache-limit-gb", "4", "--vae-tiling",
      "--image-path", path.join(dir, req.source), "--image-strength", String(req.strong ? PHOTO_KEEP.strong : PHOTO_KEEP.light),
      "--prompt", prompt, "--steps", "20", "--seed", String(seed), "--width", String(width), "--height", String(height), "--output", out,
    ];
  } else {
    const images: string[] = [];
    if (req.kind === "paint") {
      if (shot.layout) {
        const first = path.join(work, "layout.png");
        await ffmpeg(job, ["-i", resolveMediaPath(shot.layoutStill ?? shot.layout), "-vf", fit, "-frames:v", "1", first]);
        images.push(first);
      }
      prompt = paintPrompt(film, shot, images.length > 0);
    } else if (req.kind === "sheet") {
      images.push(path.join(dir, req.source), path.join(dir, req.sheet));
      prompt = sheetPrompt(film, film.sheets.find((s) => s.file === req.sheet)!.apply);
    } else {
      images.push(path.join(dir, req.source));
      prompt = retouchPrompt(film, req.instruction);
    }
    bin = images.length > 0 ? engines.edit! : engines.draw!;
    args = ["--model", engines.klein!, "--base-model", "flux2-klein-4b", "--mlx-cache-limit-gb", "4", "--vae-tiling"];
    if (images.length > 0) args.push("--image-paths", ...images);
    args.push("--prompt", prompt, "--steps", "4", "--seed", String(seed), "--width", String(width), "--height", String(height), "--output", out);
  }

  job.detail = "Loading the model";
  const started = Date.now();
  await runRender(job, bin, args);
  if (job.status !== "running") throw new Error("Cancelled");
  if (!fs.existsSync(out) || fs.statSync(out).size === 0) throw new Error("The render finished without a file");

  const warning = req.kind === "clip" ? await brightnessWarning(out) : null;
  const file = nextTakeFile(dir, "Studio", shot.n, ext);
  fs.copyFileSync(out, path.join(dir, file));
  updateFilm(job.projectId, job.slug, (f) => {
    f.takes[file] = {
      kind: req.kind,
      ...made,
      seed,
      prompt,
      warning,
      renderSec: Math.round((Date.now() - started) / 1000),
      madeAt: new Date().toISOString(),
    };
    const saved = f.shots.find((s) => s.n === shot.n);
    if (req.kind === "clip" && saved && !saved.pick && !warning) saved.pick = file;
  });
  return file;
}

// --- Finishing -----------------------------------------------------------------------------------

export const SPEAKERS: Record<SpeakerId, { label: string; voice: string; rate: string; sound: string }> = {
  narrator: { label: "Narrator", voice: "en-GB-ThomasNeural", rate: "-4%", sound: "equalizer=f=140:t=q:w=1.2:g=2" },
  hero: { label: "Man", voice: "en-GB-RyanNeural", rate: "+4%", sound: "equalizer=f=2600:t=q:w=1.2:g=2,aecho=0.9:0.85:28:0.14" },
  woman: { label: "Woman", voice: "en-GB-SoniaNeural", rate: "+0%", sound: "equalizer=f=3000:t=q:w=1.2:g=1" },
  creature: {
    label: "Creature",
    voice: "en-US-ChristopherNeural",
    rate: "-14%",
    sound: "aresample=48000,asetrate=48000*0.80,aresample=48000,atempo=1.18,bass=g=6:f=120,aecho=0.85:0.8:60|110:0.35|0.2",
  },
};

const assTime = (sec: number) => {
  const cs = Math.max(0, Math.round(sec * 100));
  const two = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(cs / 360000)}:${two(Math.floor(cs / 6000) % 60)}:${two(Math.floor(cs / 100) % 60)}.${two(cs % 100)}`;
};

/** Captions sit above the title and left of the buttons that Shorts and Reels draw over a vertical film. */
export function captionFile(width: number, height: number, lines: Array<{ start: number; end: number; text: string }>): string {
  const tall = height > width;
  const size = Math.round(width * (tall ? 0.072 : 0.036));
  const margins = tall
    ? [Math.round(width * 0.06), Math.round(width * 0.14), Math.round(height * 0.21)]
    : [Math.round(width * 0.12), Math.round(width * 0.12), Math.round(height * 0.07)];
  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    "WrapStyle: 0",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV",
    `Style: Line,Georgia,${size},&H00E8F8FF,&H14000000,&H00000000,-1,1,${Math.max(2, Math.round(width / 260))},0,2,${margins.join(",")}`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Text",
    // Braces and backslashes are formatting codes in this file format.
    ...lines.map((l) => `Dialogue: 0,${assTime(l.start)},${assTime(l.end)},Line,${l.text.replace(/[{}\\]/g, "").replace(/\s+/g, " ")}`),
    "",
  ].join("\n");
}

/** Records a line in a speaker's voice, as a clean 48 kHz file. */
async function recordLine(edgeTts: string, line: Pick<LabLine, "speaker" | "text">, out: string, convert: (args: string[]) => Promise<unknown>): Promise<void> {
  const who = SPEAKERS[line.speaker] ?? SPEAKERS.narrator;
  const raw = `${out}.raw.mp3`;
  try {
    const res = await runTool(edgeTts, ["--voice", who.voice, `--rate=${who.rate}`, "--text", line.text, "--write-media", raw], 45_000);
    if (res.code !== 0 || !fs.existsSync(raw) || fs.statSync(raw).size === 0) {
      throw new Error(`The voice for "${line.text.slice(0, 40)}" could not be made. Check the internet connection and try again.`);
    }
    const trim = "silenceremove=start_periods=1:start_threshold=-45dB";
    await convert(["-i", raw, "-af", `aresample=48000,${who.sound},${trim},areverse,${trim},areverse,loudnorm=I=-16:TP=-2:LRA=9`, "-ar", "48000", "-ac", "2", out]);
  } finally {
    fs.rmSync(raw, { force: true });
  }
}

/** One line of the film as sound, for listening in the 3D set. Recorded once, then kept until the words change. */
export async function lineSound(projectId: string, slug: string, lineId: string): Promise<Buffer> {
  const dir = filmDir(projectId, slug);
  const line = getFilmView(projectId, slug)?.lines.find((l) => l.id === lineId);
  if (!dir || !line?.text.trim()) throw new Error("Line not found");
  const key = createHash("sha256").update(JSON.stringify([SPEAKERS[line.speaker], line.text])).digest("hex").slice(0, 16);
  const file = path.join(dir, `_voice_${key}.wav`);
  if (!fs.existsSync(file)) {
    const { edgeTts } = await findEngines();
    if (!edgeTts) throw new Error("edge-tts is missing on this computer, so lines can't be spoken");
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "shot-lab-voice-"));
    try {
      const made = path.join(work, "line.wav");
      await recordLine(edgeTts, line, made, async (args) => {
        const res = await runTool(getFfmpegBin(), ["-v", "error", "-y", ...args], 45_000);
        if (res.code !== 0) throw new Error("The voice could not be prepared");
      });
      fs.copyFileSync(made, file);
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  }
  return fs.readFileSync(file);
}

async function finishFilm(job: LabJob, film: LabFilmView, dir: string, work: string): Promise<string> {
  const tall = film.height > film.width;
  const [w, h] = tall ? [1080, 1920] : [1920, 1080];
  const starts = new Map<number, number>();
  let total = 0;
  for (const s of film.shots) {
    starts.set(s.n, total);
    total += Math.round(s.seconds * FPS) / FPS;
  }

  const speech: Array<LabLine & { file: string | null; start: number; end: number }> = [];
  const placed = film.lines
    .filter((l) => l.text.trim() && starts.has(l.shot))
    .map((l) => ({ ...l, start: starts.get(l.shot)! + l.at }))
    .filter((l) => l.start < total - 0.3)
    .sort((a, b) => a.start - b.start);
  const { edgeTts } = await findEngines();
  for (const [i, line] of placed.entries()) {
    job.detail = `Recording line ${i + 1} of ${placed.length}`;
    job.progress = Math.round((i / placed.length) * 30);
    const room = Math.max(0.5, (placed[i + 1]?.start ?? total) - line.start - 0.1);
    let file: string | null = null;
    let length = 0;
    if (edgeTts) {
      file = path.join(work, `line${i}.wav`);
      await recordLine(edgeTts, line, file, (args) => ffmpeg(job, args));
      length = (await probeMedia(file)).durationSec;
      if (length > room) {
        if (length / room > 1.25) throw new Error(`"${line.text.slice(0, 40)}" is too long for its place. Shorten it, or start it earlier.`);
        const quick = path.join(work, `line${i}q.wav`);
        await ffmpeg(job, ["-i", file, "-af", `atempo=${(length / room).toFixed(4)}`, quick]);
        file = quick;
        length = room;
      }
    }
    speech.push({ ...line, file, end: Math.min(total, line.start + Math.min(room, Math.max(length + 0.25, 1.6))) });
  }

  job.detail = "Joining the shots";
  job.progress = 35;
  const args: string[] = [];
  const graph: string[] = [];
  const pairs: string[] = [];
  let input = 0;
  for (const [i, s] of film.shots.entries()) {
    const clip = path.join(dir, s.pick!);
    const frames = Math.round(s.seconds * FPS);
    const sec = frames / FPS;
    args.push("-i", clip);
    graph.push(
      `[${input}:v]fps=${FPS},scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},setsar=1,` +
        `tpad=stop=-1:stop_mode=clone,trim=end_frame=${frames},setpts=PTS-STARTPTS,format=yuv420p[v${i}]`
    );
    // The sound of the 3D set was made from the same steps and places as the picture, so it goes before the clip's own.
    const staged = film.clipSound && s.stageSound ? path.join(dir, s.stageSound) : null;
    const heard = staged ? ++input : input;
    if (staged) args.push("-i", staged);
    graph.push(
      staged || (film.clipSound && (await probeMedia(clip)).hasAudio)
        ? `[${heard}:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=end=${sec},afade=t=in:d=0.04,afade=t=out:st=${(sec - 0.08).toFixed(3)}:d=0.08,asetpts=PTS-STARTPTS[a${i}]`
        : `anullsrc=r=48000:cl=stereo,atrim=end=${sec}[a${i}]`
    );
    pairs.push(`[v${i}][a${i}]`);
    input++;
  }
  graph.push(`${pairs.join("")}concat=n=${film.shots.length}:v=1:a=1[cut][own]`);
  fs.writeFileSync(path.join(work, "captions.ass"), captionFile(w, h, speech));
  graph.push(`[cut]fps=${FPS},${speech.length > 0 ? "ass=captions.ass," : ""}fade=t=out:st=${Math.max(0, total - 0.4).toFixed(3)}:d=0.4[video]`);

  const beds = ["[bed0]"];
  graph.push("[own]volume=0.5[bed0]");
  if (film.music) {
    args.push("-stream_loop", "-1", "-i", path.join(dir, film.music));
    graph.push(`[${input}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=end=${total},loudnorm=I=-22:TP=-4:LRA=9,aresample=48000[bed1]`);
    beds.push("[bed1]");
    input++;
  }
  graph.push(`${beds.join("")}amix=inputs=${beds.length}:duration=first:normalize=0[bed]`);
  const voices = speech.filter((l) => l.file);
  let mix = "[bed]";
  if (voices.length > 0) {
    voices.forEach((l, i) => {
      args.push("-i", l.file!);
      graph.push(`[${input}:a]adelay=${Math.round(l.start * 1000)}:all=1,apad,atrim=end=${total}[p${i}]`);
      input++;
    });
    graph.push(`${voices.map((_, i) => `[p${i}]`).join("")}amix=inputs=${voices.length}:duration=first:normalize=0,asplit=2[say][key]`);
    // Music and clip sound step back while someone speaks.
    graph.push("[bed][key]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=300[under]");
    graph.push("[under][say]amix=inputs=2:duration=first:normalize=0[all]");
    mix = "[all]";
  }
  const silent = voices.length === 0 && !film.music && !film.clipSound;
  graph.push(`${mix}${silent ? "anull" : `afade=t=out:st=${Math.max(0, total - 0.5).toFixed(3)}:d=0.5,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000`}[audio]`);

  job.detail = "Mixing sound and writing the film";
  job.progress = 50;
  await ffmpeg(
    job,
    [
      ...args, "-filter_complex", graph.join(";"), "-map", "[video]", "-map", "[audio]", "-t", String(total),
      "-c:v", "libx264", "-crf", "16", "-preset", "medium", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "film.mp4",
    ],
    work
  );
  const file = nextFilmFile(dir);
  fs.copyFileSync(path.join(work, "film.mp4"), path.join(dir, file));
  return file;
}
