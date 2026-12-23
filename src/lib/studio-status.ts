import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CPP_ENGINE_DIR } from "./cpp-motion-guide-server";
import { CLOUD_STUDIO_URL, resolveWorkerToken } from "./cloud-studio";
import { getSettings, listProjects } from "./db";
import { getFfmpegBin } from "./ffmpeg";
import { findTool, runTool } from "./local-tools";
import { blenderPaths, modelSnapshot, savedZImage } from "./model-cache";
import { DATA_ROOT, PROJECTS_ROOT } from "./paths";
import type { StudioSettings } from "./types";

export type ConnectionState = "ok" | "attention" | "off";

export interface ConnectionItem {
  id: string;
  label: string;
  /** What the studio uses it for. */
  role: string;
  state: ConnectionState;
  summary: string;
  fix?: string;
  /** True when "Test" can send it one short real prompt. */
  testable?: boolean;
}

export interface CloudWorker {
  name: string;
  gpuName: string;
  online: boolean;
  busy: boolean;
  activeJob: string | null;
  lastSeenAt: string;
}

export interface StudioStatus {
  assistants: ConnectionItem[];
  tools: ConnectionItem[];
  cloud: ConnectionItem;
  cloudWorkers: CloudWorker[];
  checkedAt: string;
}

const TEST_PROMPT = "Reply with the single word OK.";

interface AssistantSpec {
  id: string;
  label: string;
  command: string;
  role: string;
  install: string;
  signInCommand: string;
  /** Exits 0 only when signed in. Left out where the tool offers no such command. */
  authArgs?: string[];
  testArgs?: string[];
}

const ASSISTANTS: AssistantSpec[] = [
  {
    id: "claude",
    label: "Claude",
    command: "claude",
    role: "AI Director and video checks",
    install: "Install Claude Code, then run: claude",
    signInCommand: "claude auth login",
    authArgs: ["auth", "status"],
    testArgs: ["-p", TEST_PROMPT, "--no-session-persistence"],
  },
  {
    id: "gemini",
    label: "Gemini (Antigravity)",
    command: "agy",
    role: "AI Director, with your Google plan",
    install: "Install the Antigravity CLI, then run: agy",
    signInCommand: "agy",
    testArgs: ["-p", TEST_PROMPT, "--print-timeout", "80s"],
  },
  {
    id: "chatgpt",
    label: "ChatGPT (Codex)",
    command: "codex",
    role: "AI Director and video checks",
    install: "Install the Codex CLI, then run: codex login",
    signInCommand: "codex login",
    authArgs: ["login", "status"],
    testArgs: ["exec", "--skip-git-repo-check", "--sandbox", "read-only", "--ephemeral", TEST_PROMPT],
  },
  {
    id: "muse",
    label: "Muse",
    command: "muse",
    role: "Muse Video for hero shots, not connected to the studio yet",
    install: "Optional. Needs a Muse Code plan, then run: muse",
    signInCommand: "muse",
  },
];

async function checkAssistant(spec: AssistantSpec): Promise<ConnectionItem> {
  const base = { id: spec.id, label: spec.label, role: spec.role };
  const bin = findTool(spec.command);
  if (!bin) return { ...base, state: "off", summary: "Not installed", fix: spec.install };
  const testable = Boolean(spec.testArgs);
  if (!spec.authArgs) {
    return {
      ...base,
      state: "attention",
      summary: testable ? "Installed. Use Test to check the sign-in" : "Installed. Sign-in not checked",
      testable,
    };
  }
  const auth = await runTool(bin, spec.authArgs, 15_000, os.homedir());
  if (auth.code === 0) return { ...base, state: "ok", summary: "Signed in", testable };
  return auth.timedOut
    ? { ...base, state: "attention", summary: "Installed, but it did not answer in 15 seconds", testable }
    : { ...base, state: "attention", summary: "Installed, not signed in", fix: `In Terminal, run: ${spec.signInCommand}` };
}

/** Sends one short prompt, the only check that also catches a plan or an administrator refusing the account. */
export async function testAssistant(id: string): Promise<{ ok: boolean; message: string } | null> {
  const spec = ASSISTANTS.find((a) => a.id === id);
  if (!spec?.testArgs) return null;
  const bin = findTool(spec.command);
  if (!bin) return { ok: false, message: "Not installed" };
  // An empty folder, so the assistant has no project files or project instructions to act on.
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "studio-test-"));
  try {
    const r = await runTool(bin, spec.testArgs, 90_000, cwd);
    if (r.code === 0 && r.stdout.trim()) return { ok: true, message: "Answered a real prompt just now" };
    if (r.timedOut) return { ok: false, message: "No answer within 90 seconds" };
    const lines = `${r.stdout}\n${r.stderr}`.split("\n").map((l) => l.trim()).filter(Boolean);
    const reason = lines.findLast((l) => /error|denied|not |fail|limit|disabled|require/i.test(l)) || lines.at(-1);
    return { ok: false, message: (reason || "It ended without an answer").slice(0, 240) };
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

async function checkVersion(
  item: Pick<ConnectionItem, "id" | "label" | "role">,
  bin: string | null,
  args: string[],
  pattern: RegExp,
  fix: string
): Promise<ConnectionItem> {
  if (!bin) return { ...item, state: "off", summary: "Not found", fix };
  const r = await runTool(bin, args, 20_000);
  const version = r.stdout.match(pattern)?.[1];
  return r.code === 0
    ? { ...item, state: "ok", summary: version ? `Ready, version ${version}` : "Ready" }
    : { ...item, state: "attention", summary: "Found, but it did not start", fix };
}

async function checkDatabase(): Promise<ConnectionItem> {
  const item = { id: "database", label: "Project database", role: "Scripts, shots and approvals" };
  try {
    const projects = await listProjects();
    return { ...item, state: "ok", summary: `Connected, ${projects.length} project${projects.length === 1 ? "" : "s"}` };
  } catch {
    return { ...item, state: "off", summary: "Not reachable", fix: "Start PostgreSQL, then refresh" };
  }
}

function checkLocalModels(local: StudioSettings["localMedia"]): ConnectionItem[] {
  const image = findTool("mflux-generate", local?.mfluxBin ? [local.mfluxBin] : []);
  const video = Boolean(local?.ltxBin && fs.existsSync(local.ltxBin));
  const repo = local?.ltxModelRepo || "";
  const weights = Boolean(repo && modelSnapshot(repo));
  const imageModel = local?.mfluxModel || "mflux";
  // Only Z-Image has a known set of files to look for; other models are looked up by mflux itself.
  const pictures = imageModel !== "z-image-turbo" || Boolean(savedZImage() || modelSnapshot("Tongyi-MAI/Z-Image-Turbo"));
  return [
    {
      id: "local_image",
      label: "Local image model",
      role: "Shot frames at no cost",
      state: image && pictures ? "ok" : image ? "attention" : "off",
      summary: image && pictures ? `Installed (${imageModel})` : image ? "Installed, but the model files are missing" : "Not found",
      fix: !image
        ? "Set the mflux path in Models & API Keys"
        : pictures
          ? undefined
          : "The first picture will download the model",
    },
    {
      id: "local_video",
      label: "Local video model",
      role: "Shot takes at no cost",
      state: video && weights ? "ok" : video ? "attention" : "off",
      summary: video && weights ? `Installed (${repo})` : video ? "Installed, but the model files are missing" : "Not found",
      fix: video && weights ? undefined : "Set the LTX path and model in Models & API Keys",
    },
  ];
}

function checkCppGuide(): ConnectionItem {
  const found = fs.existsSync(CPP_ENGINE_DIR);
  return {
    id: "cpp_guide",
    label: "C++ motion guide",
    role: "Quick camera and cut tests",
    state: found ? "ok" : "off",
    summary: found ? "Installed" : "Engine folder missing",
    fix: found ? undefined : "Copy the engine into local_engines/cpp-motion-guide",
  };
}

function checkDisk(): ConnectionItem {
  const item = { id: "disk", label: "Disk space", role: "Room for takes and masters" };
  const s = fs.statfsSync(fs.existsSync(DATA_ROOT) ? DATA_ROOT : process.cwd());
  const freeGb = (s.bavail * s.bsize) / 1e9;
  const summary = `${Math.round(freeGb)} GB free`;
  if (freeGb >= 60) return { ...item, state: "ok", summary };
  return { ...item, state: "attention", summary, fix: "Free some space before a long render or a 4K master" };
}

function lastCloudSync(): Date | null {
  let latest = 0;
  try {
    for (const id of fs.readdirSync(PROJECTS_ROOT)) {
      const stat = fs.statSync(path.join(PROJECTS_ROOT, id, ".cloud_sync_state.json"), { throwIfNoEntry: false });
      if (stat) latest = Math.max(latest, stat.mtimeMs);
    }
  } catch {
    // no projects folder yet
  }
  return latest ? new Date(latest) : null;
}

async function checkCloud(): Promise<{ item: ConnectionItem; workers: CloudWorker[] }> {
  const base = { id: "cloud", label: "Cloud Studio", role: "Stores finished media and routes jobs to the GPUs" };
  const synced = lastCloudSync();
  const syncText = synced
    ? `last file sync from this computer ${synced.toISOString().slice(0, 10)}`
    : "no file sync from this computer yet";
  const token = resolveWorkerToken();
  if (!token) {
    return {
      item: { ...base, state: "attention", summary: "Not paired with this computer", fix: "Open Cloud Access on the home page to pair it" },
      workers: [],
    };
  }
  try {
    const res = await fetch(`${CLOUD_STUDIO_URL}/api/fleet/routing`, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "MovieTime-LocalStudio" },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401 || res.status === 403) {
      return {
        item: { ...base, state: "attention", summary: "Reachable, but it refused this computer's key", fix: "Pair this computer again under Cloud Access" },
        workers: [],
      };
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { workers?: Array<Partial<CloudWorker> & { workerName?: string }> };
    const workers = (data.workers || []).map((w) => ({
      name: w.workerName || "GPU computer",
      gpuName: w.gpuName || "",
      online: Boolean(w.online),
      busy: Boolean(w.busy),
      activeJob: w.activeJob || null,
      lastSeenAt: w.lastSeenAt || "",
    }));
    return { item: { ...base, state: "ok", summary: `Connected, ${syncText}` }, workers };
  } catch {
    return {
      item: { ...base, state: "off", summary: `Not reachable right now, ${syncText}`, fix: "Check the internet connection, then refresh" },
      workers: [],
    };
  }
}

async function readStatus(): Promise<StudioStatus> {
  const settings = await getSettings().catch(() => null);
  const [assistants, database, ffmpeg, blender, cloud] = await Promise.all([
    Promise.all(ASSISTANTS.map(checkAssistant)),
    checkDatabase(),
    checkVersion(
      { id: "ffmpeg", label: "FFmpeg", role: "Edits, sound mix and exports" },
      getFfmpegBin(),
      ["-version"],
      /version (\S+)/,
      "Run npm install in the studio folder"
    ),
    checkVersion(
      { id: "blender", label: "Blender", role: "3D sets and camera layout" },
      findTool("blender", blenderPaths()),
      ["--version"],
      /Blender (\S+)/,
      "Install Blender from blender.org"
    ),
    checkCloud(),
  ]);
  return {
    assistants,
    tools: [database, blender, checkCppGuide(), ...checkLocalModels(settings?.localMedia), ffmpeg, checkDisk()],
    cloud: cloud.item,
    cloudWorkers: cloud.workers,
    checkedAt: new Date().toISOString(),
  };
}

let cache: { at: number; value: Promise<StudioStatus> } | null = null;

export function getStudioStatus(fresh = false): Promise<StudioStatus> {
  if (!cache || fresh || Date.now() - cache.at > 60_000) {
    const value = readStatus();
    cache = { at: Date.now(), value };
    value.catch(() => {
      cache = null;
    });
  }
  return cache.value;
}
